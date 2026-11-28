import { test } from "node:test";
import assert from "node:assert/strict";
import { openingMonth } from "./calendarOpen.ts";

test("بقي موعدٌ في الشهر الجاري ⇒ الجاري", () => {
  assert.equal(openingMonth(["2026-11-30", "2026-12-16"], "2026-11", "2026-12"), "2026-11");
});

test("لا شيء باقٍ في الجاري وفي التالي موعد ⇒ التالي", () => {
  assert.equal(openingMonth(["2026-12-16", "2026-12-25"], "2026-11", "2026-12"), "2026-12");
});

test("فارغان معاً ⇒ الجاري، والتالي الممنوع لا يُفتح", () => {
  assert.equal(openingMonth([], "2026-11", "2026-12"), "2026-11");
  assert.equal(openingMonth(["2026-12-16"], "2026-11", null), "2026-11");
});
