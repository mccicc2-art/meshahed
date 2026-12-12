import { test } from "node:test";
import assert from "node:assert/strict";
import { buildLines, counted, episodesWord, filmsWord, groupMonths, keepLine, monthLabel, monthTotals, subLine, type DiaryWire } from "./diary.ts";

const w = (p: Partial<DiaryWire>): DiaryWire => ({
  at: "2026-12-11T18:00:00.000Z", media_type: "tv", tmdb_id: 1, title: "X", poster: null, season: 1, episode: 1, runtime: 40,
  rating: null, feeling: null, reviewed: false, fav: false, rewatch: false, anime: false, ...p,
});

test("episodes of one show on one day merge into one line; opinion from the newest rated one", () => {
  const lines = buildLines([
    w({ episode: 5, at: "2026-12-11T19:00:00.000Z" }),
    w({ episode: 4, at: "2026-12-11T18:00:00.000Z", rating: 9, feeling: "wow", reviewed: true }),
    w({ media_type: "movie", tmdb_id: 2, season: null, episode: null, at: "2026-12-10T18:00:00.000Z", rating: 8 }),
  ]);
  assert.equal(lines.length, 2);
  assert.deepEqual(lines[0].eps.map((e) => e.e), [5, 4]);
  assert.equal(lines[0].rating, 9);
  assert.equal(lines[0].feeling, "wow");
  assert.equal(lines[0].reviewed, true);
  assert.equal(lines[0].runtime, 80);
  assert.equal(subLine(lines[0], "ar"), "الموسم 1 · الحلقتان 4 و5");
  assert.equal(subLine(lines[1], "ar"), "فيلم");
});

test("sub line wording", () => {
  const [one] = buildLines([w({ episode: 3 })]);
  assert.equal(subLine(one, "ar"), "الموسم 1 · الحلقة 3");
  assert.equal(subLine(one, "en"), "S1 · E3");
  const [run] = buildLines([1, 2, 3, 4, 5].map((e) => w({ episode: e })));
  assert.equal(subLine(run, "ar"), "الموسم 1 · الحلقات \u20661–5\u2069");
  const [gap] = buildLines([1, 3, 7].map((e) => w({ episode: e })));
  assert.equal(subLine(gap, "ar"), "الموسم 1 · 3 حلقات");
});

test("counted nouns without tanween", () => {
  assert.equal(episodesWord(1, "ar"), "حلقة واحدة");
  assert.equal(episodesWord(2, "ar"), "حلقتان");
  assert.equal(episodesWord(7, "ar"), "7 حلقات");
  assert.equal(episodesWord(23, "ar"), "23 حلقة");
  assert.equal(episodesWord(103, "ar"), "103 حلقات");
  assert.equal(filmsWord(2, "ar"), "فيلمان");
  assert.equal(counted(1, "en", "", "", "", "", ["film", "films"]), "1 film");
});

test("filters and month totals", () => {
  const lines = buildLines([
    w({ episode: 1, rating: 7 }),
    w({ tmdb_id: 3, anime: true, rewatch: true }),
    w({ media_type: "movie", tmdb_id: 2, season: null, episode: null, at: "2026-11-02T10:00:00.000Z" }),
  ]);
  assert.equal(lines.filter((l) => keepLine(l, { type: "tv", only: [] })).length, 1);
  assert.equal(lines.filter((l) => keepLine(l, { type: "anime", only: [] })).length, 1);
  assert.equal(lines.filter((l) => keepLine(l, { type: "all", only: ["rated"] })).length, 1);
  assert.equal(lines.filter((l) => keepLine(l, { type: "all", only: ["rewatch"] })).length, 1);
  const months = groupMonths(lines);
  assert.equal(months.length, 2);
  assert.equal(monthTotals(months[0], "ar"), "حلقتان");
  assert.equal(monthTotals(months[1], "ar"), "فيلم واحد");
});

test("filter before merge keeps only matching episodes", async () => {
  const { keepWire } = await import("./diary.ts");
  const rows = [w({ episode: 5 }), w({ episode: 4, rating: 9 })];
  const [l] = buildLines(rows.filter((r) => keepWire(r, { type: "all", only: ["rated"] })));
  assert.equal(subLine(l, "ar"), "الموسم 1 · الحلقة 4");
});

test("T962 month label: year only for another year", () => {
  assert.equal(monthLabel("2026-11", "ar", 2026), "نوفمبر");
  assert.equal(monthLabel("2025-12", "ar", 2026), "ديسمبر 2025");
  assert.equal(monthLabel("2026-11", "en", 2026), "November");
});
