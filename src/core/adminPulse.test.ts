import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildPulseGroups,
  decisionsLine,
  judgeAgent,
  judgeCount,
  judgeDaySoFar,
  judgePoints,
  signed,
  tally,
  worstFirst,
  type AdminPulse,
  type Scorecard,
} from "./adminPulse.ts";

/* أرقامُ الإنتاج مساءَ ٧ ديسمبر ٢٠٢٦ */
const PULSE: AdminPulse = {
  at: "2026-12-07T19:01:42Z",
  signups: { today: 37, yday_same: 1, yday: 2 },
  members: { total: 240 },
  active: { today: 64, yday: 19, d7: 60, prev7: 41 },
  errors: { h24: 5, prev24: 0 },
  paid: { now: 1, new_7d: 1, ended_7d: 0 },
};
const row = (key: string, label: string, value: number | null, target: number | null, unit: "%" | "" = "%") => ({ key, label, value, target, unit });
const NOW: Scorecard = {
  at: "2026-12-05T06:23:00Z",
  rows: [
    row("d1", "يعودون في اليوم التالي", 15, 25),
    row("w2", "يعودون في الأسبوع التالي", 15, 15),
    row("person", "يتابعون شخصاً", 22, 40),
    row("wau", "نشطون هذا الأسبوع", 51, 120, ""),
    row("new7", "أعضاء جدد في سبعة أيام", 21, 30, ""),
    row("paid", "اشتراكات المتجر المدفوعة", 1, 15, ""),
  ],
};
const PREV: Scorecard = {
  at: "2026-11-28T06:23:00Z",
  rows: [row("d1", "", 13, 25), row("w2", "", 10, 15), row("person", "", 24, 40), row("new7", "", 15, 30, "")],
};

test("signed: علامةُ الناقص الطباعيّة والفاصلة", () => {
  assert.equal(signed(34), "+34");
  assert.equal(signed(-2), "−2");
  assert.equal(signed(0), "0");
  assert.equal(signed(1200), "+1,200");
});

test("judgeCount: اللونُ للحكم والسهمُ للاتّجاه", () => {
  assert.deepEqual(judgeCount(36, 2), { verdict: "better", arrow: "up", delta: "+34", word: "تحسّن" });
  assert.deepEqual(judgeCount(2, 36), { verdict: "worse", arrow: "down", delta: "−34", word: "ساء" });
  /* الأعطالُ زادت: سهمٌ إلى أعلى وحكمٌ «ساء» */
  assert.deepEqual(judgeCount(4, 0, { lowerIsBetter: true }), { verdict: "worse", arrow: "up", delta: "+4", word: "ساء" });
  assert.deepEqual(judgeCount(0, 4, { lowerIsBetter: true }), { verdict: "better", arrow: "down", delta: "−4", word: "تحسّن" });
  assert.equal(judgeCount(7, 7).verdict, "flat");
  assert.equal(judgeCount(7, 7).word, "بلا تغيّر");
});

test("judgePoints: دون خمس نقاطٍ «شبه ثابت» بسهمه، والخمسُ تغيّر", () => {
  assert.deepEqual(judgePoints(15, 13), { verdict: "flat", arrow: "up", delta: "+2", word: "شبه ثابت" });
  assert.deepEqual(judgePoints(22, 24), { verdict: "flat", arrow: "down", delta: "−2", word: "شبه ثابت" });
  assert.deepEqual(judgePoints(15, 10), { verdict: "better", arrow: "up", delta: "+5", word: "تحسّن" });
  assert.deepEqual(judgePoints(10, 15), { verdict: "worse", arrow: "down", delta: "−5", word: "ساء" });
  assert.equal(judgePoints(15, 15).word, "بلا تغيّر");
  /* الحكمُ على الرقمين كما يُكتبان: 14.6 و10.4 تُرسمان «15% كان 10%» وفرقُهما خمس */
  assert.equal(judgePoints(14.6, 10.4).delta, "+5");
  assert.equal(judgePoints(14.6, 10.4).verdict, "better");
});

test("judgeDaySoFar: لا «ساء» قبل أن ينتهي اليوم", () => {
  assert.deepEqual(judgeDaySoFar(63, 19), { verdict: "better", arrow: "up", delta: "+44", word: "تحسّن" });
  assert.equal(judgeDaySoFar(5, 19).verdict, "pending");
  assert.equal(judgeDaySoFar(5, 19).word, "اليوم لم ينتهِ");
  assert.equal(judgeDaySoFar(19, 19).verdict, "pending");
});

test("buildPulseGroups: المجموعاتُ الثلاث بأرقام الإنتاج", () => {
  const g = buildPulseGroups(PULSE, NOW, PREV);
  assert.deepEqual(g.map((x) => x.key), ["today", "week", "product"]);

  const today = g[0].tiles;
  /* ما ساء يتقدّم */
  assert.equal(today[0].key, "errors");
  assert.equal(today[0].verdict, "worse");
  const neu = today.find((t) => t.key === "new")!;
  assert.equal(neu.value, "37");
  assert.equal(neu.delta, "+36");
  assert.equal(neu.base, "كان 1");
  const total = today.find((t) => t.key === "total")!;
  assert.equal(total.value, "240");
  assert.equal(total.delta, "+37");
  assert.equal(total.word, "زاد");

  const paid = g[1].tiles.find((t) => t.key === "paid")!;
  /* قبل أسبوع = الآن − من اشترك فيه + من انتهى فيه */
  assert.equal(paid.base, "كان 0");
  assert.equal(paid.goal, "الهدف 15");
  assert.equal(paid.pct, 7);
  const wau = g[1].tiles.find((t) => t.key === "wau")!;
  assert.equal(wau.delta, "+19");
  assert.equal(wau.pct, 50);

  const product = g[2].tiles;
  /* `wau` و`paid` لهما نسخةٌ حيّةٌ فوق — لا يُرسمان مرّتين */
  assert.deepEqual(product.map((t) => t.key).sort(), ["d1", "new7", "person", "w2"]);
  const w2 = product.find((t) => t.key === "w2")!;
  assert.equal(w2.verdict, "better");
  assert.equal(w2.goal, "بلغ الهدف");
  assert.equal(w2.pct, 100);
  assert.equal(product.find((t) => t.key === "d1")!.word, "شبه ثابت");
  assert.equal(product.find((t) => t.key === "person")!.value, "22%");
  /* عدٌّ لا نسبة: أيُّ فرقٍ تغيّر */
  assert.equal(product.find((t) => t.key === "new7")!.verdict, "better");
});

test("buildPulseGroups: ما غاب لا يُرسم ولا يُختلق", () => {
  assert.deepEqual(buildPulseGroups(null, null, null), []);
  const onlyScore = buildPulseGroups(null, NOW, null);
  assert.deepEqual(onlyScore.map((x) => x.key), ["product"]);
  assert.equal(onlyScore[0].tiles[0].verdict, "none");
  assert.equal(onlyScore[0].tiles[0].word, "لا قياس سابق");
  /* يومٌ هادئ: لا عضوَ جديداً ⇒ المجموعُ «بلا تغيّر» لا «زاد» */
  const quiet = buildPulseGroups({ ...PULSE, signups: { today: 0, yday_same: 0, yday: 3 } }, null, null);
  assert.equal(quiet[0].tiles.find((t) => t.key === "total")!.word, "بلا تغيّر");
  /* المقارنةُ لم تُقرأ ⇒ صفّا السبت (`wau` · `paid`) يبقيان، فلا يختفي المؤشّرُ كلُّه */
  assert.ok(onlyScore[0].tiles.some((t) => t.key === "wau"));
  /* صفٌّ ناقصٌ من الوكيل (حقلٌ غائبٌ لا `null`): لا «NaN» في قيمةٍ ولا هدفٍ ولا شريط */
  const ragged = buildPulseGroups(null, { at: NOW!.at, rows: [{ key: "x", label: "بلا قيمة" }, { key: "y", label: "بلا هدف", value: 12, unit: "%" }] }, PREV);
  assert.deepEqual(ragged[0].tiles.map((t) => t.key), ["y"]);
  assert.equal(ragged[0].tiles[0].goal, undefined);
  assert.equal(ragged[0].tiles[0].pct, undefined);
  assert.ok(!JSON.stringify(ragged).includes("NaN"));
});

test("tally وworstFirst", () => {
  const g = buildPulseGroups(PULSE, NOW, PREV);
  const t = tally(g);
  assert.equal(t.worse, 1);
  /* المجموعُ وصفٌ لا حكم: لا يُعدّ مرّةً ثانيةً فوق «أعضاء جدد» */
  assert.equal(t.better + t.worse + t.rest, g.flatMap((x) => x.tiles).length - 1);
  const mk = (key: string, verdict: "better" | "worse" | "flat" | "pending" | "none") => ({ ...g[0].tiles[0], key, verdict });
  assert.deepEqual(
    worstFirst([mk("a", "flat"), mk("b", "better"), mk("c", "none"), mk("d", "worse"), mk("e", "better"), mk("f", "pending")]).map((x) => x.key),
    ["d", "b", "e", "a", "f", "c"],
  );
});

test("judgeAgent: إيقاعُ ما رُفع هذا الأسبوع مقابل ما قبله", () => {
  const a = { key: "auditor", name: "مدقّق الأمان والكود", paused: false, waiting: 0, approved: 7, done: 12, done_7d: 9, done_prev_7d: 3, rejected: 0, raised: 19 };
  assert.deepEqual(judgeAgent(a), { verdict: "better", arrow: "up", delta: "+6", word: "تحسّن" });
  assert.equal(judgeAgent({ ...a, done_7d: 0, done_prev_7d: 0 }).verdict, "flat");
  assert.equal(judgeAgent({ ...a, done_7d: 1, done_prev_7d: 4 }).verdict, "worse");
});

test("decisionsLine: العددُ ومعدودُه", () => {
  assert.equal(decisionsLine(0), "لا قرار ينتظرك الآن");
  assert.equal(decisionsLine(1), "قرار واحد ينتظرك");
  assert.equal(decisionsLine(2), "قراران ينتظرانك");
  assert.equal(decisionsLine(3), "3 قرارات تنتظرك");
  assert.equal(decisionsLine(11), "11 قراراً ينتظرك");
  assert.equal(decisionsLine(103), "103 قرارات تنتظرك");
});
