import { test } from "node:test";
import assert from "node:assert/strict";
import { nameVariants, rescuePick } from "./importRescue.ts";

test("T848 — the name without what the file added to it", () => {
  assert.deepEqual(nameVariants("Dune (2021)"), [{ name: "Dune", year: 2021 }]);
  assert.deepEqual(nameVariants("The Office - Season 2"), [{ name: "The Office" }]);
  assert.deepEqual(nameVariants("Breaking Bad الموسم 3"), [{ name: "Breaking Bad" }]);
  assert.deepEqual(nameVariants("Dark S02"), [{ name: "Dark" }]);
  assert.deepEqual(nameVariants("Mission: Impossible - Dead Reckoning", 2023), [
    { name: "Mission: Impossible", year: 2023, cut: true },
    { name: "Mission", year: 2023, cut: true },
  ]);
  /* السنةُ قبل الموسم تُنزع أيضاً */
  assert.deepEqual(nameVariants("The Office (2005) - Season 2"), [{ name: "The Office", year: 2005 }]);
  /* رقمٌ ملتصقٌ بالاسم ليس موسماً */
  assert.deepEqual(nameVariants("Iris2"), []);
  /* السنةُ المعطاةُ تغلب سنةَ الاسم */
  assert.deepEqual(nameVariants("Dune [2021]", 1984), [{ name: "Dune", year: 1984 }]);
  /* لا زيادةَ ⇒ لا بديل: الاسمُ الأصليّ جرّبته المطابقةُ القائمة */
  assert.deepEqual(nameVariants("Severance"), []);
  assert.deepEqual(nameVariants("  "), []);
  /* بقيّةٌ أقصرُ من حرفين لا تُبحث */
  assert.deepEqual(nameVariants("X: The Movie"), []);
});

test("T848 — a rescued work needs strong evidence, never a near name alone", () => {
  const lib = new Set<number>();
  /* فيلمٌ بالاسم المنظَّف تماماً وسنتُه تؤكّده ⇒ يُقبل */
  assert.equal(rescuePick([{ id: 1, exact: true, year: 2021 }], { media: "movie", year: 2021, library: lib }), 0);
  /* مطابقٌ بلا سنة ⇒ لا */
  assert.equal(rescuePick([{ id: 1, exact: true, year: 2021 }], { media: "movie", library: lib }), null);
  /* سنةٌ بعيدة تناقض الفيلم ولو كان في المكتبة */
  assert.equal(rescuePick([{ id: 1, exact: true, year: 1984 }], { media: "movie", year: 2021, library: new Set([1]) }), null);
  /* مسلسل: سنتُه لا ترفعه، والمكتبةُ وحدَها تكفي */
  assert.equal(rescuePick([{ id: 7, exact: true, year: 2005 }], { media: "tv", year: 2005, library: lib }), null);
  assert.equal(rescuePick([{ id: 8, exact: false, year: 2005 }, { id: 7, exact: true, year: 2005 }], { media: "tv", library: new Set([7]) }), 1);
  /* المكتبةُ لا تشهد لاسمٍ غيرِ مطابق */
  assert.equal(rescuePick([{ id: 8, exact: false, year: 2005 }], { media: "tv", library: new Set([8]) }), null);
});

test("T848 — a name cut at a subtitle needs both proofs", () => {
  /* «Alien: Romulus» ⇐ «Alien» ١٩٧٩ في مكتبته: لا */
  assert.equal(rescuePick([{ id: 348, exact: true, year: 1979 }], { media: "movie", library: new Set([348]), cut: true }), null);
  /* فيلمٌ مقطوعٌ مطابقٌ وسنتُه تؤكّده: نعم */
  assert.equal(rescuePick([{ id: 9, exact: true, year: 2023 }], { media: "movie", year: 2023, library: new Set(), cut: true }), 0);
  /* مسلسلٌ مقطوعٌ مطابقٌ بلا مكتبة: لا؛ ومعها: نعم، بموقعه في القائمة الأصليّة */
  assert.equal(rescuePick([{ id: 5, exact: true, year: 1977 }], { media: "tv", library: new Set(), cut: true }), null);
  assert.equal(rescuePick([{ id: 4, exact: false, year: null }, { id: 5, exact: true, year: 1977 }], { media: "tv", library: new Set([5]), cut: true }), 1);
});
