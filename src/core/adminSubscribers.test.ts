import { test } from "node:test";
import assert from "node:assert/strict";
import {
  agoDaysAr,
  dayMonthAr,
  daysUntil,
  groupSubscribers,
  inDaysAr,
  leftDaysAr,
  planLabel,
  subscriberLine,
  type AdminSubscriber,
} from "./adminSubscribers.ts";

/* 2 ديسمبر 2026 · 8:30 مساءً بتوقيت الرياض */
const NOW = Date.parse("2026-12-02T17:30:00Z");

const row = (o: Partial<AdminSubscriber>): AdminSubscriber => ({
  id: "s1",
  grp: "active",
  why: null,
  user_id: "u1",
  username: "sarah_",
  nickname: "Sarah",
  avatar_url: null,
  plan: "plus",
  product_id: "plus_monthly",
  store: "app_store",
  period_type: "NORMAL",
  period_end: "2026-12-31T04:21:00Z",
  via_partner: false,
  ...o,
});

test("planLabel: المدّةُ من معرّف المنتج، وما لا يُعرف لا يُخمَّن", () => {
  assert.equal(planLabel("plus", "plus_monthly"), "Plus شهريّ");
  assert.equal(planLabel("gold", "gold_yearly"), "Gold سنويّ");
  assert.equal(planLabel("plus", null), "Plus");
  assert.equal(planLabel("plus", "plus_yearly"), "Plus سنويّ");
  assert.equal(planLabel(null, null), "—");
});

test("daysUntil: بأيّام تقويم الرياض لا بأربعٍ وعشرين ساعة", () => {
  assert.equal(daysUntil("2026-12-31T04:21:00Z", NOW), 29);
  /* 11:30 مساءَ اليوم بتوقيت الرياض ما زال «اليوم»، و12:30 بعد منتصف الليل «غداً» */
  assert.equal(daysUntil("2026-12-02T20:30:00Z", NOW), 0);
  assert.equal(daysUntil("2026-12-02T21:30:00Z", NOW), 1);
  assert.equal(daysUntil("2026-11-20T10:00:00Z", NOW), -12);
  assert.equal(daysUntil(null, NOW), null);
  assert.equal(daysUntil("ليس تاريخاً", NOW), null);
});

test("العددُ ومعدودُه", () => {
  assert.equal(inDaysAr(0), "اليوم");
  assert.equal(inDaysAr(1), "غداً");
  assert.equal(inDaysAr(2), "بعد يومين");
  assert.equal(inDaysAr(6), "بعد 6 أيام");
  assert.equal(inDaysAr(29), "بعد 29 يوماً");
  assert.equal(inDaysAr(99), "بعد 99 يوماً");
  assert.equal(inDaysAr(100), "بعد 100 يوم");
  assert.equal(inDaysAr(102), "بعد 102 يوم");
  assert.equal(inDaysAr(105), "بعد 105 أيام");
  assert.equal(inDaysAr(365), "بعد 365 يوماً");
  assert.equal(leftDaysAr(0), "ينتهي اليوم");
  assert.equal(leftDaysAr(1), "بقي يوم");
  assert.equal(leftDaysAr(2), "بقي يومان");
  assert.equal(leftDaysAr(6), "بقي 6 أيام");
  assert.equal(leftDaysAr(11), "بقي 11 يوماً");
  assert.equal(agoDaysAr(0), "اليوم");
  assert.equal(agoDaysAr(-1), "أمس");
  assert.equal(agoDaysAr(-2), "منذ يومين");
  assert.equal(agoDaysAr(-12), "منذ 12 يوماً");
  assert.equal(inDaysAr(null), "");
});

test("dayMonthAr: ميلاديٌّ بأرقامٍ لاتينيّة، والسنةُ حين تختلف وحدَها", () => {
  assert.equal(dayMonthAr("2026-12-31T04:21:00Z", NOW), "31 ديسمبر");
  assert.match(dayMonthAr("2027-12-02T04:21:00Z", NOW), /^2 ديسمبر 2027/);
  /* 11 مساءً بتوقيت غرينتش يومَ 30 = 2 صباحاً يومَ 31 في الرياض */
  assert.equal(dayMonthAr("2026-12-30T23:00:00Z", NOW), "31 ديسمبر");
  assert.equal(dayMonthAr(null, NOW), "—");
});

test("subscriberLine: جملةٌ لكلِّ حال", () => {
  assert.deepEqual(subscriberLine(row({}), NOW), { text: "يتجدّد 31 ديسمبر · App Store", aside: "بعد 29 يوماً" });
  assert.deepEqual(subscriberLine(row({ grp: "attention", why: "cancelled", period_end: "2026-12-08T10:00:00Z" }), NOW), {
    text: "ينتهي 8 ديسمبر · App Store",
    aside: "بقي 6 أيام",
  });
  assert.deepEqual(subscriberLine(row({ grp: "attention", why: "payment", store: "play_store", period_end: "2026-12-04T10:00:00Z" }), NOW), {
    text: "يحاول المتجر تحصيل الدفعة حتى 4 ديسمبر · Google Play",
    aside: "بقي يومان",
  });
  assert.deepEqual(subscriberLine(row({ grp: "ended", period_end: "2026-11-20T10:00:00Z", via_partner: true }), NOW), {
    text: "انتهى 20 نوفمبر · App Store · عن طريق شريك",
    aside: "منذ 12 يوماً",
  });
  assert.deepEqual(subscriberLine(row({ grp: "manual", store: null, product_id: null, period_end: "2026-12-30T10:00:00Z" }), NOW), {
    text: "منحة حتى 30 ديسمبر",
    aside: "بقي 28 يوماً",
  });
  assert.deepEqual(subscriberLine(row({ grp: "manual", store: null, period_end: null }), NOW), { text: "منحة بلا تاريخ انتهاء", aside: "" });
  assert.equal(subscriberLine(row({ period_type: "TRIAL" }), NOW).text, "تنتهي تجربته المجّانيّة 31 ديسمبر · App Store");
  assert.equal(
    subscriberLine(row({ grp: "attention", why: "cancelled", period_type: "TRIAL", period_end: "2026-12-05T10:00:00Z" }), NOW).text,
    "تنتهي تجربته المجّانيّة 5 ديسمبر · App Store",
  );
});

test("groupSubscribers: صنفٌ مجهولٌ يُسقط", () => {
  const g = groupSubscribers([row({}), row({ grp: "manual" }), row({ grp: "sandbox" as never })]);
  assert.equal(g.active.length, 1);
  assert.equal(g.manual.length, 1);
  assert.equal(g.attention.length + g.ended.length, 0);
});
