import { test } from "node:test";
import assert from "node:assert/strict";
import { LONG_BACK, airReadPlan, airedEntries, episodeSpan, watchedKey, type AiredEpisode, type AiredShow } from "./airedEntries.ts";

const FROM = "2026-10-01";

test("ما يُطلب من TMDB: لا شيء لمسلسلٍ آخرُ ما نزل منه قبل النافذة", () => {
  assert.deepEqual(airReadPlan({ last: { season: 3, episode: 8, date: "2026-09-20" }, seasons: [{ season: 3, count: 8, date: "2026-08-01" }] }, FROM), { kind: "none" });
  assert.deepEqual(airReadPlan({ last: null, seasons: [] }, FROM), { kind: "none" });
  /* الحلقاتُ الخاصّة (موسم ٠) لا تُقرأ */
  assert.deepEqual(airReadPlan({ last: { season: 0, episode: 2, date: "2026-11-01" }, seasons: [] }, FROM), { kind: "none" });
});

test("ما يُطلب من TMDB: موسمُ آخرِ حلقة، ومعه السابقُ إن بدأ الموسمُ داخل النافذة", () => {
  assert.deepEqual(airReadPlan({ last: { season: 2, episode: 5, date: "2026-11-20" }, seasons: [{ season: 2, count: 10, date: "2026-09-01" }] }, FROM), { kind: "seasons", seasons: [2] });
  assert.deepEqual(airReadPlan({ last: { season: 2, episode: 2, date: "2026-11-20" }, seasons: [{ season: 2, count: 10, date: "2026-11-13" }] }, FROM), { kind: "seasons", seasons: [2, 1] });
  /* تاريخُ الموسم مجهول ⇒ السابقُ أيضاً، والموسمُ الأوّلُ لا سابقَ له */
  assert.deepEqual(airReadPlan({ last: { season: 4, episode: 1, date: "2026-11-20" }, seasons: [] }, FROM), { kind: "seasons", seasons: [4, 3] });
  assert.deepEqual(airReadPlan({ last: { season: 1, episode: 3, date: "2026-11-20" }, seasons: [{ season: 1, count: 8, date: "2026-11-06" }] }, FROM), { kind: "seasons", seasons: [1] });
});

test("الموسمُ الطويل: الحلقاتُ الأخيرةُ وحدَها", () => {
  const r = airReadPlan({ last: { season: 1, episode: 1180, date: "2026-11-22" }, seasons: [{ season: 1, count: 1200, date: "1996-01-08" }] }, FROM);
  assert.equal(r.kind, "episodes");
  if (r.kind !== "episodes") return;
  assert.equal(r.episodes.length, LONG_BACK);
  assert.equal(r.episodes[0], 1180);
  assert.equal(r.episodes[LONG_BACK - 1], 1180 - LONG_BACK + 1);
  /* لا رقمَ تحت الواحد */
  const s = airReadPlan({ last: { season: 1, episode: 3, date: "2026-11-22" }, seasons: [{ season: 1, count: 70, date: "2026-11-01" }] }, FROM);
  assert.deepEqual(s, { kind: "episodes", season: 1, episodes: [3, 2, 1] });
});

test("رقمُ الحلقة بصيغة لوبز", () => {
  assert.equal(episodeSpan([{ season: 2, episode: 6 }]), "S2 E6");
  assert.equal(episodeSpan([{ season: 1, episode: 3 }, { season: 1, episode: 1 }, { season: 1, episode: 2 }]), "S1 E1–3");
  assert.equal(episodeSpan([{ season: 1, episode: 1 }, { season: 1, episode: 3 }]), "S1 E1, E3");
  assert.equal(episodeSpan([1, 3, 5, 7, 9].map((episode) => ({ season: 1, episode }))), "S1 E1, E3, E5 +2");
  assert.equal(episodeSpan([{ season: 2, episode: 1 }, { season: 1, episode: 10 }]), "S1 E10 – S2 E1");
  assert.equal(episodeSpan([]), "");
});

const shows = new Map<number, AiredShow>([
  [10, { tmdbId: 10, title: "Bravo", posterPath: "/b.jpg" }],
  [20, { tmdbId: 20, title: "Alpha", posterPath: null }],
]);
const ep = (show: number, season: number, episode: number, date: string): AiredEpisode => ({ show, season, episode, date });

test("مدخلٌ لكلِّ مسلسلٍ في يومه، في النافذة وحدها ومن المكتبة وحدها", () => {
  const out = airedEntries(
    [ep(10, 1, 1, "2026-10-03"), ep(10, 1, 2, "2026-10-03"), ep(20, 2, 5, "2026-10-03"), ep(10, 1, 3, "2026-10-10"), ep(30, 1, 1, "2026-10-03"), ep(10, 1, 0, "2026-09-30"), ep(10, 1, 9, "2026-11-01")],
    shows,
    new Set(),
    { from: "2026-10-01", to: "2026-10-31" },
  );
  assert.deepEqual(
    out.map((e) => [e.date, e.title, e.ep]),
    [
      ["2026-10-03", "Alpha", "S2 E5"],
      ["2026-10-03", "Bravo", "S1 E1–2"],
      ["2026-10-10", "Bravo", "S1 E3"],
    ],
  );
  assert.equal(out[1].key, "tv-10");
  assert.equal(out[1].eps, 2);
  assert.equal(out[2].eps, 1);
  assert.equal(out[1].media, "tv");
  assert.equal(out[0].posterPath, null);
});

test("✓ حين شوهدت حلقاتُ اليوم كلُّها لا بعضُها", () => {
  const aired = [ep(10, 1, 1, "2026-10-03"), ep(10, 1, 2, "2026-10-03"), ep(20, 2, 5, "2026-10-04")];
  const some = airedEntries(aired, shows, new Set([watchedKey(10, 1, 1), watchedKey(20, 2, 5)]), { from: FROM, to: "2026-10-31" });
  assert.equal(some.find((e) => e.tmdbId === 10)?.watched, undefined);
  assert.equal(some.find((e) => e.tmdbId === 20)?.watched, true);
  const all = airedEntries(aired, shows, new Set([watchedKey(10, 1, 1), watchedKey(10, 1, 2)]), { from: FROM, to: "2026-10-31" });
  assert.equal(all.find((e) => e.tmdbId === 10)?.watched, true);
});
