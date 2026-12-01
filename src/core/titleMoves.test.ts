import { test } from "node:test";
import assert from "node:assert/strict";
import { makerMatches, normTitle, pickMoveCandidates, type MoveCandidate } from "./titleMoves.ts";

const c = (id: number, title: string, year: number | null, lang: string | null = "ar", original = title): MoveCandidate => ({
  id,
  title,
  original_title: original,
  year,
  lang,
});

test("Arabic and Latin names normalise the same way the member typed or saw them", () => {
  assert.equal(normTitle("خروج آمن"), normTitle("خروج امن"));
  assert.equal(normTitle("Safe Exit!"), normTitle("safe  exit"));
  assert.equal(normTitle("Amélie"), normTitle("Amelie"));
  assert.equal(normTitle("مدرسة"), normTitle("مدرسه"));
});

test("one candidate with the same name, year and language is picked", () => {
  const got = pickMoveCandidates([c(2, "Safe Exit", 2026, "ar", "خروج آمن")], { names: ["خروج آمن"], year: 2026, lang: "ar" }, 1);
  assert.deepEqual(got.map((x) => x.id), [2]);
});

test("nothing is picked without a known year, a usable name, or when the year or language differs", () => {
  const cands = [c(2, "Safe Exit", 2026)];
  assert.equal(pickMoveCandidates(cands, { names: ["Safe Exit"], year: null, lang: "ar" }, 1).length, 0);
  assert.equal(pickMoveCandidates(cands, { names: ["", "x"], year: 2026, lang: "ar" }, 1).length, 0);
  assert.equal(pickMoveCandidates(cands, { names: ["Safe Exit"], year: 2025, lang: "ar" }, 1).length, 0);
  assert.equal(pickMoveCandidates(cands, { names: ["Safe Exit"], year: 2026, lang: "en" }, 1).length, 0);
});

test("the deleted id itself and duplicates never count; two real matches are returned so the caller refuses", () => {
  const got = pickMoveCandidates([c(1, "Safe Exit", 2026), c(2, "Safe Exit", 2026), c(2, "Safe Exit", 2026), c(3, "Safe Exit", 2026)], { names: ["Safe Exit"], year: 2026, lang: "ar" }, 1);
  assert.deepEqual(got.map((x) => x.id), [2, 3]);
});

test("the stored maker must be among the candidate's makers", () => {
  assert.equal(makerMatches("Mohammed Hammad", ["Mohammed Hammad"]), true);
  assert.equal(makerMatches("Mohammed Hammad", ["Someone Else"]), false);
  assert.equal(makerMatches(null, ["Mohammed Hammad"]), false);
  assert.equal(makerMatches("Mohammed Hammad", null), false);
});
