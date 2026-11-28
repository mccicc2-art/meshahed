import { test } from "node:test";
import assert from "node:assert/strict";
import { buildCalendarFeed, icsEscape, icsFold } from "./calendarFeed.ts";

const opt = { name: "Loopz", expectedLabel: "حلقة متوقّعة", origin: "https://loopztv.com", stamp: new Date("2026-11-28T12:00:00Z"), timeZone: "Asia/Riyadh" };

test("حدثٌ ليومٍ كامل بـUID ثابت ورابطِ العمل، وأسطرٌ تنتهي بـCRLF", () => {
  const ics = buildCalendarFeed([{ key: "tv-1399", tmdbId: 1399, media: "tv", title: "Severance", date: "2026-12-31" }], opt);
  assert.ok(ics.startsWith("BEGIN:VCALENDAR\r\n"));
  assert.ok(ics.endsWith("END:VCALENDAR\r\n"));
  assert.ok(!/[^\r]\n/.test(ics));
  assert.match(ics, /DTSTART;VALUE=DATE:20261231\r\n/);
  assert.match(ics, /DTEND;VALUE=DATE:20270101\r\n/);
  assert.match(ics, /UID:tv-1399-20261231@loopztv\.com\r\n/);
  assert.match(ics, /URL:https:\/\/loopztv\.com\/show\/1399\r\n/);
  assert.match(ics, /DTSTAMP:20261128T120000Z\r\n/);
});

test("المتوقَّعُ مكتوبٌ في العنوان، والفاصلةُ مهرَّبة", () => {
  const ics = buildCalendarFeed([{ key: "movie-7", tmdbId: 7, media: "movie", title: "Tom, Dick; Harry", date: "2026-12-16", expected: true }], opt);
  assert.match(ics, /SUMMARY:Tom\\, Dick\\; Harry · حلقة متوقّعة/);
  assert.match(ics, /URL:https:\/\/loopztv\.com\/movie\/7/);
  assert.equal(icsEscape("a\\b\nc"), "a\\\\b\\nc");
});

test("الطيُّ عند ٧٥ بايتاً لا يقطع حرفاً عربيّاً", () => {
  const long = `SUMMARY:${"مسلسل".repeat(30)}`;
  const folded = icsFold(long);
  const parts = folded.split("\r\n");
  assert.ok(parts.length > 1);
  for (const [i, p] of parts.entries()) assert.ok(new TextEncoder().encode(p).length <= 75, `line ${i}`);
  assert.equal(parts.map((p, i) => (i ? p.slice(1) : p)).join(""), long);
});

test("بلا مواعيد: تقويمٌ صالحٌ فارغ", () => {
  const ics = buildCalendarFeed([], opt);
  assert.ok(!ics.includes("BEGIN:VEVENT"));
  assert.match(ics, /X-WR-CALNAME:Loopz/);
});
