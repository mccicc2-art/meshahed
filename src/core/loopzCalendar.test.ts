import { test } from "node:test";
import assert from "node:assert/strict";
import { buildWindow, fitsMember, itemsForMember, nameFor, newestSeen, rankForMember, stillTrue, type LoopzCalendarRow, type MemberFilter } from "./loopzCalendar.ts";

const row = (o: Partial<LoopzCalendarRow>): LoopzCalendarRow => ({
  date: "2026-12-03",
  kind: "movie",
  tmdb_id: 1,
  tag: "release",
  title_ar: "عربي",
  title_en: "English",
  title_orig: "Original",
  poster_ar: "/ar.jpg",
  poster_en: "/en.jpg",
  genre_ids: [80],
  lang: "fr",
  popularity: 10,
  last_seen: "2026-11-29",
  ...o,
});

const open: MemberFilter = { prefs: { cinema: true, taste: true }, genres: { movie: new Set(), tv: new Set() }, known: new Set(), excludedLangs: [] };

test("المستقبل: عملٌ على حافّة الشعبيّة لا يختفي ليوم، وموعدٌ تأجّل يسقط صفُّه القديم", () => {
  assert.equal(stillTrue({ date: "2026-12-03", last_seen: "2026-11-29" }, "2026-11-29"), true);
  /* غاب عن بناءٍ أو اثنين وما زال في المهلة */
  assert.equal(stillTrue({ date: "2026-12-03", last_seen: "2026-11-25" }, "2026-11-29"), true);
  /* خارج المهلة */
  assert.equal(stillTrue({ date: "2026-12-03", last_seen: "2026-11-20" }, "2026-11-29"), false);
  /* للعمل نفسِه صفٌّ أحدث في يومٍ آخر ⇒ القديمُ نُقل */
  const rows = [row({ date: "2026-12-03", last_seen: "2026-11-27" }), row({ date: "2026-12-10", last_seen: "2026-11-29" })];
  const newest = newestSeen(rows).get("movie-1-release");
  assert.equal(stillTrue(rows[0], "2026-11-29", newest), false);
  assert.equal(stillTrue(rows[1], "2026-11-29", newest), true);
});

test("الماضي يبقى كما عُرف — بمهلة يومه، والمُزاح عنه لا يظهر فيه", () => {
  assert.equal(stillTrue({ date: "2026-11-05", last_seen: "2026-11-06" }, "2026-11-29"), true);
  /* رُئي في المهلة قبل يومه (عملٌ على حافّة الشعبيّة يومَ نزوله) */
  assert.equal(stillTrue({ date: "2026-11-05", last_seen: "2026-11-01" }, "2026-11-29"), true);
  assert.equal(stillTrue({ date: "2026-11-05", last_seen: "2026-10-20" }, "2026-11-29"), false);
  /* أوّلُ بناءٍ بعد يوم العمل (الشهرُ السابقُ يُبنى) يكفي */
  assert.equal(stillTrue({ date: "2026-11-05", last_seen: "2026-11-29" }, "2026-11-29"), true);
});

test("موعدٌ نُقل خارج الأيّام المقروءة يُعرف من قراءة المعرّفات (`seen`)", () => {
  const out = itemsForMember([row({ date: "2026-12-03", last_seen: "2026-11-27" })], {
    latest: "2026-11-29",
    dates: new Set(["2026-12-03"]),
    filter: open,
    perDay: 3,
    cap: 10,
    locale: "ar",
    mode: "loopz",
    seen: [{ kind: "movie", tmdb_id: 1, tag: "release", last_seen: "2026-11-29" }],
  });
  assert.equal(out.length, 0);
});

test("التفضيلات والمكتبة واللغة والأنواع", () => {
  assert.equal(fitsMember(row({ tag: "cinema" }), { ...open, prefs: { cinema: false, taste: true } }), false);
  assert.equal(fitsMember(row({}), { ...open, prefs: { cinema: true, taste: false } }), false);
  assert.equal(fitsMember(row({}), { ...open, known: new Set(["movie-1"]) }), false);
  assert.equal(fitsMember(row({ lang: "hi" }), { ...open, excludedLangs: ["hi"] }), false);
  /* T987 — الهنديُّ لا يُقترح إلّا لمن اختاره في تفضيلاته، في «لذوقك» و«في السينما» */
  assert.equal(fitsMember(row({ lang: "te" }), open), false);
  assert.equal(fitsMember(row({ tag: "cinema", lang: "hi" }), open), false);
  assert.equal(fitsMember(row({ lang: "hi" }), { ...open, indianOk: true }), true);
  assert.equal(fitsMember(row({ genre_ids: [28] }), { ...open, genres: { movie: new Set([80]), tv: new Set() } }), false);
  assert.equal(fitsMember(row({ genre_ids: [80, 28] }), { ...open, genres: { movie: new Set([80]), tv: new Set() } }), true);
  /* السينما لا تُقيَّد بالأنواع: «ما ينزل في السينما» كلُّه */
  assert.equal(fitsMember(row({ tag: "cinema", genre_ids: [28] }), { ...open, genres: { movie: new Set([80]), tv: new Set() } }), true);
  /* بلا ملصقٍ بلغتيه لا يُرسم */
  assert.equal(fitsMember(row({ poster_ar: null, poster_en: null }), open), false);
});

test("عملٌ في المصدرين مرّةً واحدة والسينما أوّلاً، وسقفُ اليوم والمجموع", () => {
  const rows = [
    row({ tmdb_id: 1, tag: "release", date: "2026-12-01", popularity: 99 }),
    row({ tmdb_id: 1, tag: "cinema", date: "2026-12-03" }),
    row({ tmdb_id: 2, date: "2026-12-03", popularity: 50 }),
    row({ tmdb_id: 3, date: "2026-12-03", popularity: 70 }),
    row({ tmdb_id: 4, date: "2026-12-04" }),
  ];
  const out = rankForMember(rows, 2, 10);
  assert.deepEqual(out.map((r) => [r.date, r.tmdb_id, r.tag]), [["2026-12-03", 1, "cinema"], ["2026-12-03", 3, "release"], ["2026-12-04", 4, "release"]]);
  assert.equal(rankForMember(rows, 2, 2).length, 2);
});

test("الأسماءُ بوضع القارئ", () => {
  assert.equal(nameFor(row({ lang: "fr" }), "ar", "loopz"), "English");
  assert.equal(nameFor(row({ lang: "ar", title_orig: "الأصل" }), "en", "loopz"), "الأصل");
  assert.equal(nameFor(row({}), "ar", "original"), "Original");
  assert.equal(nameFor(row({}), "ar", "localized"), "عربي");
  assert.equal(nameFor(row({ title_ar: null }), "ar", "localized"), "English");
  /* «Loopz» بلا اسمٍ إنجليزيّ: باسمه بلغة الواجهة قبل الأصل (كبابِ TMDB) */
  assert.equal(nameFor(row({ title_en: null }), "ar", "loopz"), "عربي");
});

test("القراءةُ كلُّها: الأيّامُ المطلوبة وحدَها والملصقُ بلغة التطبيق", () => {
  const out = itemsForMember([row({ date: "2026-12-03" }), row({ tmdb_id: 2, date: "2026-12-09" })], {
    latest: "2026-11-29",
    dates: new Set(["2026-12-03"]),
    filter: open,
    perDay: 3,
    cap: 10,
    locale: "ar",
    mode: "loopz",
  });
  assert.deepEqual(out, [{ date: "2026-12-03", kind: "movie", id: 1, title: "English", poster_path: "/ar.jpg", tag: "release" }]);
});

test("مدى البناء: من أوّل الشهر السابق إلى آخر المسموح", () => {
  const w = buildWindow("2026-11-29", 3);
  assert.equal(w.from, "2026-10-01");
  assert.equal(w.to, "2027-02-28");
  assert.equal(w.months.length, 5);
  assert.deepEqual(w.months[1], { from: "2026-11-01", to: "2026-11-30" });
});
