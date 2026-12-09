import { test } from "node:test";
import assert from "node:assert/strict";
import { activityCaption, activityRail, kindOf, marksOf, recentByKind, topGenres, topRatedOf } from "./profileKinds.ts";

const anime = new Set(["tv-9"]);
const act = (kind: "watch" | "rate" | "review" | "list", media_type: "tv" | "movie", tmdb_id: number, at: string) => ({ kind, media_type, tmdb_id, at });

/* T892 — الأنمي علَمٌ على المسلسل: مسلسلٌ موسومٌ في «أنمي» وحدَه */
test("kindOf splits anime out of series", () => {
  assert.equal(kindOf({ media_type: "tv", tmdb_id: 9 }, anime), "anime");
  assert.equal(kindOf({ media_type: "tv", tmdb_id: 1 }, anime), "series");
  assert.equal(kindOf({ media_type: "movie", tmdb_id: 9 }, anime), "movies");
});

test("recent: watches only, newest first, one row per title", () => {
  const rows = [act("watch", "tv", 1, "2026-12-01"), act("watch", "tv", 1, "2026-12-05"), act("rate", "movie", 2, "2026-12-06"), act("watch", "movie", 2, "2026-12-02"), act("watch", "tv", 9, "2026-12-03")];
  const r = recentByKind(rows, anime);
  assert.deepEqual(r.series.map((x) => x.at), ["2026-12-05"]);
  assert.deepEqual(r.movies.map((x) => x.tmdb_id), [2]);
  assert.deepEqual(r.anime.map((x) => x.tmdb_id), [9]);
});

test("activity rail drops lists and repeats", () => {
  const rows = [act("list", "tv", 1, "2026-12-09"), act("rate", "tv", 1, "2026-12-08"), act("watch", "tv", 1, "2026-12-07"), act("review", "movie", 3, "2026-12-06")];
  assert.deepEqual(activityRail(rows).map((x) => `${x.kind}-${x.tmdb_id}`), ["rate-1", "review-3"]);
});

test("top genres: one primary genre per title, share of titles, ties by name", () => {
  /* 18 دراما · 80 جريمة · 28 أكشن — التصنيفُ الأساسيُّ أوّلُ وسم */
  const items = [{ genres: [80, 18] }, { genres: [18] }, { genres: [18, 28] }, { genres: [28] }, { genres: null }];
  const g = topGenres(items, "en");
  assert.equal(g.length, 2);
  assert.equal(g[0].slug, "drama");
  assert.equal(g[0].count, 2);
  assert.equal(g[0].total, 4);
  assert.equal(g[0].pct, 50);
  /* لا عملَ في صفّين */
  const keys = g.flatMap((x) => x.items);
  assert.equal(new Set(keys).size, keys.length);
  assert.deepEqual(topGenres([{ genres: null }], "ar"), []);
});

test("marks: rating, review, or both — nothing for neither", () => {
  const m = marksOf([
    { media_type: "tv", tmdb_id: 1, rating: 9, review: "great" },
    { media_type: "tv", tmdb_id: 2, rating: 7, review: null },
    { media_type: "movie", tmdb_id: 3, rating: null, review: "  words " },
    { media_type: "movie", tmdb_id: 4, rating: null, review: "  " },
  ]);
  assert.deepEqual(m.get("tv-1"), { rating: 9, review: true });
  assert.deepEqual(m.get("tv-2"), { rating: 7, review: false });
  assert.deepEqual(m.get("movie-3"), { rating: null, review: true });
  assert.equal(m.has("movie-4"), false);
});

test("top rated per kind", () => {
  const rows = [
    { media_type: "tv" as const, tmdb_id: 1, rating: 8 },
    { media_type: "tv" as const, tmdb_id: 9, rating: 10 },
    { media_type: "tv" as const, tmdb_id: 5, rating: 10 },
    { media_type: "movie" as const, tmdb_id: 2, rating: null },
  ];
  assert.deepEqual(topRatedOf(rows, "series", anime).map((r) => r.tmdb_id), [5, 1]);
  assert.deepEqual(topRatedOf(rows, "anime", anime).map((r) => r.tmdb_id), [9]);
  assert.deepEqual(topRatedOf(rows, "movies", anime), []);
});

test("caption: episode for a show, noun and age otherwise", () => {
  const t = { code: "en", diaryEpisode: (s: number, e: number) => `S${s} · E${e}`, profileActWatched: "Watched", profileActRated: "Rated", profileActReviewed: "Reviewed", justNow: "now" } as never;
  const now = new Date().toISOString();
  const base = { media_type: "tv" as const, tmdb_id: 1, at: now, season: 2, episode: 5, list_name: null };
  assert.equal(activityCaption({ ...base, kind: "watch" }, t), "S2 · E5");
  assert.ok(activityCaption({ ...base, kind: "rate" }, t).startsWith("Rated"));
  assert.ok(!activityCaption({ ...base, media_type: "movie", kind: "watch" }, t, true).startsWith("Watched"));
});
