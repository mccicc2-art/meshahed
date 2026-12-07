import { test } from "node:test";
import assert from "node:assert/strict";
import { contradicted, evidenceScore, genericEpisodeName, partialExtra, pickMatch, runtimeSign, strongEvidence, yearSign, type MatchEvidence } from "./positionMatch.ts";

const ev = (over: Partial<MatchEvidence>): MatchEvidence => ({ rank: 0, exact: false, inLibrary: false, episode: null, runtime: null, year: null, onPlatform: null, altName: null, ...over });

test("ما تعرفه المنصّة: الصالحُ وحدَه، والغائبُ لا مفتاحَ له", () => {
  assert.deepEqual(partialExtra(2640.4, 2019), { runtime: 2640, year: 2019 });
  assert.deepEqual(partialExtra(null, undefined), {});
  assert.deepEqual(partialExtra(20, 1500), {});
  assert.deepEqual(partialExtra(Number.NaN, 2020.5), {});
});

test("المدّة: ربعُ الأطول أو خمسُ دقائق", () => {
  assert.equal(runtimeSign(2700, 2640), "yes");
  assert.equal(runtimeSign(1320, 1500), "yes"); // حلقةٌ قصيرة: خمسُ دقائق
  assert.equal(runtimeSign(7200, 2640), "no"); // فيلمٌ ليس حلقة
  assert.equal(runtimeSign(7200, 5700), "yes");
  assert.equal(runtimeSign(7200, 5000), "no");
  assert.equal(runtimeSign(null, 2640), null);
  assert.equal(runtimeSign(2640, 0), null);
});

test("السنة: تؤكّد بسنةٍ حولها، وتناقض للفيلم وحدَه بعد ثلاث", () => {
  assert.equal(yearSign(2019, 2020, "movie"), "yes");
  assert.equal(yearSign(1994, 2019, "movie"), "no");
  assert.equal(yearSign(2010, 2013, "movie"), null); // سنةُ المهرجان غيرُ سنة العرض
  assert.equal(yearSign(null, 2019, "movie"), null);
  /* OSN+ تكتب سنةَ أقدم موسمٍ عندها: لا تناقض المسلسلَ أبداً */
  assert.equal(yearSign(2015, 2011, "tv"), null);
  assert.equal(yearSign(2011, 2011, "tv"), "yes");
});

test("اسمُ حلقةٍ لا يقول شيئاً ليس دليلاً", () => {
  for (const n of ["episode 5", "ep 12", "الحلقة 3", "الحلقة ٥", "حلقة 10", "7", "chapter 2"]) assert.equal(genericEpisodeName(n), true, n);
  for (const n of ["ozymandias", "episode of the sword", "the one with 5 steaks"]) assert.equal(genericEpisodeName(n), false, n);
});

test("بلا دليلٍ يبقى اختيارُ النظام القائم", () => {
  assert.equal(pickMatch([ev({ rank: 0 }), ev({ rank: 1 }), ev({ rank: 2 })]), 0);
  assert.equal(pickMatch([]), null);
});

test("الدليلُ يرجّح مرشّحاً متأخّراً على اختيار الاسم", () => {
  /* «The Lion King»: الأشهرُ ١٩٩٤، والمنصّةُ تقول ٢٠١٩ */
  assert.equal(pickMatch([ev({ rank: 0, exact: true, year: "no" }), ev({ rank: 1, exact: true, year: "yes", runtime: "yes" })]), 1);
  /* مسلسلان بالاسم نفسِه: في موسم الثاني حلقةٌ بهذا الاسم */
  assert.equal(pickMatch([ev({ rank: 0, exact: true, episode: "yes" }), ev({ rank: 1, exact: true, episode: "name" })]), 1);
  /* ما في مكتبة العضو يغلب الأشهر */
  assert.equal(pickMatch([ev({ rank: 0, exact: true, onPlatform: true }), ev({ rank: 1, inLibrary: true })]), 1);
});

test("اسمٌ غيرُ تامٍّ لا يسقط حين لا يناقضه دليل", () => {
  assert.equal(pickMatch([ev({ rank: 0, exact: false, altName: true, runtime: "yes" })]), 0);
  assert.equal(pickMatch([ev({ rank: 0, exact: false })]), 0);
});

test("المناقَضُ يسقط ولو طابق اسمُه — وكلُّهم مناقَضون ⇒ لا شيء", () => {
  assert.equal(contradicted(ev({ exact: true, episode: "no" })), true);
  /* اختيارُ النظام سقط، والتالي بلا دليلٍ قويّ: ليس «العملَ الآخر» بل نتيجةَ بحثٍ أخرى — يُترك */
  assert.equal(pickMatch([ev({ rank: 0, exact: true, runtime: "no" }), ev({ rank: 1 })]), null);
  assert.equal(pickMatch([ev({ rank: 0, exact: true, episode: "no" }), ev({ rank: 1, exact: true, episode: "yes", onPlatform: true })]), null);
  assert.equal(pickMatch([ev({ rank: 0, exact: true, year: "no" }), ev({ rank: 1, year: "yes" })]), null); // «Harmony and Me» ليس «Harmony»
  assert.equal(pickMatch([ev({ rank: 0, exact: true, runtime: "no" }), ev({ rank: 1, exact: true, year: "yes" })]), 1);
  assert.equal(strongEvidence(ev({ rank: 1, onPlatform: true, altName: true })), false);
  assert.equal(pickMatch([ev({ rank: 0, exact: true, episode: "no" }), ev({ rank: 1, runtime: "no" })]), null);
});

test("التعادلُ لترتيب النظام القائم", () => {
  const a = ev({ rank: 0, exact: true, inLibrary: true });
  const b = ev({ rank: 1, exact: true, inLibrary: true });
  assert.equal(evidenceScore(a), evidenceScore(b));
  assert.equal(pickMatch([b, a]), 1);
});
