import { test } from "node:test";
import assert from "node:assert/strict";
import { EMPTY_LISTS_FILTER, lfToggleMany, listsFilterActive, listsFilterCount, listsFilterQs, listsFilterUrlQs, listsFilterFromUrl, parseListsFilter } from "./discover.ts";

/**
 * ====== 🆕 T966 — محاورُ تصفية القوائم المتعدّدة ======
 * الرابطُ عقدٌ بين التطبيق والخادم وروابطِ الويب المحفوظة: القيمةُ الواحدةُ القديمة يجب أن تُقرأ كما كانت.
 */
const from = (qs: string) => {
  const p = new URLSearchParams(qs);
  return parseListsFilter((k) => p.get(k));
};

test("القيمةُ الواحدةُ القديمة تُقرأ كما كانت", () => {
  const q = from("has=tv&g=drama&prog=started&size=m");
  assert.deepEqual(q.has, ["tv"]);
  assert.deepEqual(q.g, ["drama"]);
  assert.deepEqual(q.prog, ["started"]);
  assert.deepEqual(q.size, ["m"]);
});

test("قيمٌ مفصولةٌ بفواصل، والمجهولُ والمكرّرُ يسقطان", () => {
  const q = from("has=tv,movie,tv,cartoon&g=drama,comedy,BAD!");
  assert.deepEqual(q.has, ["tv", "movie"]);
  assert.deepEqual(q.g, ["drama", "comedy"]);
});

test("اختيارُ الخيارات كلِّها يساوي «الكل»", () => {
  assert.deepEqual(from("has=tv,movie,anime").has, []);
  assert.deepEqual(lfToggleMany(["tv", "movie"], "anime", ["tv", "movie", "anime"]), []);
  assert.deepEqual(lfToggleMany(["tv", "movie"], "movie", ["tv", "movie", "anime"]), ["tv"]);
});

test("الذهابُ والإياب: المعاملاتُ ثمّ القراءة", () => {
  const q = { ...EMPTY_LISTS_FILTER, g: ["comedy", "drama"], has: ["tv", "movie"] as ("tv" | "movie")[] };
  assert.deepEqual(from(listsFilterQs(q)), q);
  const p = new URLSearchParams(listsFilterUrlQs(q));
  assert.deepEqual(listsFilterFromUrl((k) => p.get(k)), q);
});

test("الفارغُ غيرُ مفعَّل، والمحورُ المتعدّدُ يُعدّ واحداً", () => {
  assert.equal(listsFilterActive(EMPTY_LISTS_FILTER), false);
  assert.equal(listsFilterQs(EMPTY_LISTS_FILTER), "");
  assert.equal(listsFilterCount({ ...EMPTY_LISTS_FILTER, g: ["comedy", "drama"], sort: "newest" }), 2);
});
