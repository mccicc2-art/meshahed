import { test } from "node:test";
import assert from "node:assert/strict";
import {
  HOME_SECTIONS,
  LEGACY_HOME_KEYS,
  LEGACY_UNKNOWN_SECTIONS,
  homeForCaller,
  markHomeCustom,
  mergeHomeSave,
  sanitizeHomePrefs,
  type HomePrefs,
  type HomeSection,
} from "./homePrefs.ts";

/* 🆕 M-27 (المراقب ٣ ديسمبر · T958) — بناءُ 1.14.1 بلا ترويسة `x-loopz-home`: لا يُعطى قسماً لا يعرفه قاموسُه، وحفظُه لا يمحو
   «السينما» ولا يُخفيها للأبد عبر رايةِ `cinemaSeen` */

const withOrder = (order: HomeSection[], extra: Partial<HomePrefs> = {}): HomePrefs => ({ ...sanitizeHomePrefs({ order }), ...extra });

test("legacy keys are the pre-T512 dictionary; everything newer is hidden without a line per section", () => {
  assert.deepEqual(LEGACY_UNKNOWN_SECTIONS, ["cinema"]);
  /* كلُّ مفتاحٍ معروفٍ ما زال في السجلّ — فلا يُخبّأ عن القديمة قسمٌ تعرفه */
  for (const k of LEGACY_HOME_KEYS) assert.ok((HOME_SECTIONS as readonly string[]).includes(k), k);
  assert.ok(!LEGACY_HOME_KEYS.includes("cinema"));
});

test("legacy GET: the order comes without cinema; a modern caller gets it untouched", () => {
  const home = withOrder(["week", "continue", "towatch", "cinema", "friends"]);
  assert.deepEqual(homeForCaller(home, true).order, ["week", "continue", "towatch", "friends"]);
  assert.equal(homeForCaller(home, false), home);
  /* سائرُ الحقول كما هي */
  assert.equal(homeForCaller(home, true).view, home.view);
});

test("legacy save keeps cinema at its place and keeps the stored cinemaSeen", () => {
  const shown = withOrder(["week", "continue", "towatch", "cinema", "friends"], { cinemaSeen: false });
  /* النسخةُ القديمةُ نقلت «أصدقاءك» أوّلاً ولم ترَ السينما */
  const incoming = withOrder(["friends", "week", "continue", "towatch"]);
  const merged = mergeHomeSave(incoming, shown, true, false);
  assert.deepEqual(merged.order, ["friends", "week", "continue", "towatch", "cinema"]);
  assert.equal(merged.cinemaSeen, false);
  /* حفظُ المشترك يرفع الراية (`markHomeCustom`) — والسينما مكتوبةٌ في الترتيب فتبقى بعد القراءة التالية */
  const saved = markHomeCustom(merged, true);
  assert.equal(saved.cinemaSeen, true);
  assert.ok(sanitizeHomePrefs(saved, true).order.includes("cinema"));
  assert.ok(sanitizeHomePrefs(saved, false).order.includes("cinema"));
});

test("legacy save from a subscriber who arranged before T512 gets cinema after To watch, not lost", () => {
  /* المحفوظُ بلا سينما ولا راية: المعروضُ (الفعّالُ للمشترك) يُدرجها بعد «للمشاهدة» */
  const stored = { order: ["continue", "towatch", "shows"], custom: ["order"] };
  const shown = sanitizeHomePrefs(stored, true);
  assert.deepEqual(shown.order, ["continue", "towatch", "cinema", "shows"]);
  const merged = mergeHomeSave(withOrder(["towatch", "continue", "shows"]), shown, true, false);
  assert.deepEqual(merged.order, ["towatch", "cinema", "continue", "shows"]);
  const reread = sanitizeHomePrefs(markHomeCustom(merged, true), true);
  assert.ok(reread.order.includes("cinema"));
});

test("legacy save does not bring back cinema its owner hid", () => {
  const shown = withOrder(["week", "continue", "towatch"], { cinemaSeen: true });
  const merged = mergeHomeSave(withOrder(["continue", "week"]), shown, true, false);
  assert.deepEqual(merged.order, ["continue", "week"]);
  assert.equal(merged.cinemaSeen, true);
});

test("legacy save that sends cinemaSeen explicitly keeps what it sent", () => {
  const shown = withOrder(["week", "cinema"], { cinemaSeen: false });
  const merged = mergeHomeSave(withOrder(["week"], { cinemaSeen: true }), shown, true, true);
  assert.equal(merged.cinemaSeen, true);
  assert.deepEqual(merged.order, ["week", "cinema"]);
});

test("a modern caller's save passes as sent — hiding cinema is its choice", () => {
  const shown = withOrder(["week", "continue", "towatch", "cinema", "friends"]);
  const incoming = withOrder(["week", "continue", "towatch", "friends"], { cinemaSeen: true });
  assert.equal(mergeHomeSave(incoming, shown, false, true), incoming);
});
