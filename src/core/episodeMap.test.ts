import { test } from "node:test";
import assert from "node:assert/strict";
import { episodeMapRows, layoutMap, ratingColor } from "./episodeMap.ts";

test("T782/T792: the scale runs red at 1, orange at 5, green at 10 — by the whole number, darkest green from 9.6", () => {
  assert.equal(ratingColor(1).bg, "#9e1f2a");
  assert.equal(ratingColor(5).bg, "#f0952b");
  assert.equal(ratingColor(10).bg, "#0e6a33");
  assert.equal(ratingColor(12).bg, "#0e6a33");
  assert.equal(ratingColor(0).bg, "#9e1f2a");
  /* 8.6 درجةُ ٨ لا ٩؛ 9.5 درجةُ ٩؛ 9.6 القمّة */
  assert.equal(ratingColor(8.6).bg, ratingColor(8).bg);
  assert.equal(ratingColor(9.5).bg, ratingColor(9).bg);
  assert.equal(ratingColor(9.6).bg, ratingColor(10).bg);
  /* ٩ فما فوق حبرٌ أبيض */
  assert.equal(ratingColor(9).ink, "#ffffff");
  assert.equal(ratingColor(8.9).ink, "#0b0b0b");
});

test("T782: map rows skip specials and unaired seasons; a rating beats a missing mark", () => {
  const rows = episodeMapRows(
    [
      { season_number: 0, aired: 3 },
      { season_number: 1, aired: 3 },
      { season_number: 2, aired: 0 },
    ],
    new Set(["1:1"]),
    new Map([["1:3", 9]]),
  );
  assert.equal(rows.length, 1);
  assert.deepEqual(
    rows[0].cells.map((c) => c.state),
    ["watched", "unwatched", "rated"],
  );
  assert.equal(rows[0].cells[2].rating, 9);
});

test("T782: a 1000-episode season is windowed around the ratings, never shrunk to dots", () => {
  const ratings = new Map([["1:900", 8]]);
  const rows = episodeMapRows([{ season_number: 1, aired: 1000 }], new Set(), ratings);
  const l = layoutMap(rows, { width: 900, height: 700, gap: 10, label: 60 });
  assert.equal(l.cut, true);
  assert.ok(l.cellH >= 26);
  assert.ok(l.lines.some((line) => line.cells.some((c) => c.state === "rated")));
  assert.equal(l.lines[0].first, true);
});

test("T782: a short show keeps every line and tall cells", () => {
  const rows = episodeMapRows(
    Array.from({ length: 6 }, (_, i) => ({ season_number: i + 1, aired: 10 })),
    new Set(),
    new Map(),
  );
  const l = layoutMap(rows, { width: 900, height: 700, gap: 10, label: 60 });
  assert.equal(l.cut, false);
  assert.equal(l.lines.length, 6);
  assert.ok(l.cellH <= 92);
});
