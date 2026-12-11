import { test } from "node:test";
import assert from "node:assert/strict";
import { giftUntilPreview, thanksDay, thanksLastDay, thanksText } from "./reportThanks.ts";

test("هديّةُ البلاغ: سبعةُ أيامٍ كاملة بتوقيت الرياض", () => {
  assert.deepEqual(thanksLastDay(Date.parse("2026-12-10T05:00:00Z")), { lastDay: "2026-12-17", until: "2026-12-17T21:00:00.000Z" });
  /* بعد منتصف ليل الرياض وقبل منتصف ليل غرينتش: اليومُ يومُ الرياض */
  assert.equal(thanksLastDay(Date.parse("2026-12-10T22:30:00Z")).lastDay, "2026-12-18");
});

test("نصُّ «مشكلةٌ بهديّةٍ لمجّانيّ» هو نصُّ T903 حرفاً", () => {
  const ar = thanksText("ar", "bug", "new", "18 ديسمبر");
  assert.equal(ar.title, "شكراً لتواصلك مع Loopz");
  assert.equal(ar.body, "حللنا المشكلة التي أرسلتها، وأهديناك 7 أيام من Loopz Plus حتى 18 ديسمبر. أغلق التطبيق وافتحه مرتين ليصلك الإصلاح.");
  const en = thanksText("en", "bug", "new", "18 December");
  assert.equal(en.body, "We fixed the problem you reported, and gave you 7 days of Loopz Plus, until 18 December. Close and reopen the app twice to get the fix.");
});

test("الاقتراحُ بلا هديّة لا يذكر يوماً", () => {
  assert.equal(thanksText("ar", "idea", "none", "").body, "نفّذنا اقتراحك، وصار متاحاً في Loopz. أعد فتح التطبيق لتراه.");
});

test("معاينةُ الهديّة: المشتركُ تُمدَّد مدّتُه، والمجّانيُّ سبعةٌ من اليوم", () => {
  const now = Date.parse("2026-12-11T17:00:00Z");
  assert.deepEqual(giftUntilPreview(now, "2027-01-05T21:00:00.000Z"), { until: "2027-01-12T21:00:00.000Z", gift: "extend" });
  assert.deepEqual(giftUntilPreview(now, "2026-12-01T21:00:00.000Z"), { until: "2026-12-18T21:00:00.000Z", gift: "new" });
  assert.deepEqual(giftUntilPreview(now, null), { until: "2026-12-18T21:00:00.000Z", gift: "new" });
  assert.equal(thanksDay("2026-12-18T21:00:00.000Z", "en"), "18 December");
});
