import { test } from "node:test";
import assert from "node:assert/strict";
import { parseAwards } from "./omdbAwards.ts";

test("أوسكار فائزٌ مع المجموع", () => {
  assert.deepEqual(parseAwards("Won 3 Oscars. 47 wins & 92 nominations total"), {
    wins: 47,
    nominations: 92,
    top: { award: "oscar", won: 3, nominated: 0 },
  });
});

test("ترشيحُ إيمي دون فوز", () => {
  assert.deepEqual(parseAwards("Nominated for 2 Primetime Emmys. 10 wins & 30 nominations total"), {
    wins: 10,
    nominations: 30,
    top: { award: "emmy", won: 0, nominated: 2 },
  });
});

test("غولدن غلوب مفرد", () => {
  assert.equal(parseAwards("Nominated for 1 Golden Globe. 3 wins & 5 nominations")?.top?.award, "golden_globe");
});

test("بافتا بصيغة الجوائز", () => {
  assert.deepEqual(parseAwards("Won 2 BAFTA Awards. 12 wins & 40 nominations total")?.top, { award: "bafta", won: 2, nominated: 0 });
});

test("بلا جائزةٍ كبرى", () => {
  assert.deepEqual(parseAwards("1 win & 2 nominations"), { wins: 1, nominations: 2, top: null });
  assert.deepEqual(parseAwards("4 nominations"), { wins: 0, nominations: 4, top: null });
});

test("ما لا يُقرأ يختفي", () => {
  assert.equal(parseAwards("N/A"), null);
  assert.equal(parseAwards(""), null);
  assert.equal(parseAwards(null), null);
  assert.equal(parseAwards("Some text"), null);
});
