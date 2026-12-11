import { test } from "node:test";
import assert from "node:assert/strict";
import { buildFeed, dayHead, groupFeedDays, worksWord, type FeedWire } from "./activityFeed.ts";

const w = (p: Partial<FeedWire>): FeedWire => ({
  at: "2026-12-11T18:00:00.000Z", kind: "rate", media_type: "movie", tmdb_id: 1, title: "X", poster: null, season: null, episode: null,
  rating: 8, feeling: null, review: null, spoiler: false, list_id: null, list_name: null, ...p,
});

test("adjacent adds to one list on one day become one event", () => {
  const ev = buildFeed([
    w({ kind: "list", tmdb_id: 1, list_id: "a", list_name: "سهرة", at: "2026-12-10T19:00:00.000Z" }),
    w({ kind: "list", tmdb_id: 2, list_id: "a", list_name: "سهرة", at: "2026-12-10T18:59:00.000Z" }),
    w({ kind: "list", tmdb_id: 3, list_id: "b", at: "2026-12-10T18:58:00.000Z" }),
    w({ kind: "rate", tmdb_id: 4, at: "2026-12-09T18:00:00.000Z" }),
  ]);
  assert.equal(ev.length, 3);
  assert.equal(ev[0].works.length, 2);
  assert.equal(groupFeedDays(ev).length, 2);
});

test("day heads and counted works", () => {
  assert.equal(dayHead("2026-12-11", "2026-12-11", "ar").label, "اليوم");
  assert.equal(dayHead("2026-12-10", "2026-12-11", "ar").label, "أمس");
  assert.equal(dayHead("2026-12-10", "2026-12-11", "en").label, "Yesterday");
  assert.equal(worksWord(2, "ar"), "عملين");
  assert.equal(worksWord(3, "ar"), "3 أعمال");
  assert.equal(worksWord(12, "ar"), "12 عمل");
});
