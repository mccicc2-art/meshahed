import { test } from "node:test";
import assert from "node:assert/strict";
import { movieStopCard, positionClock, positionMark, positionPct, positionSourceName } from "./watchPosition.ts";
import { parsePositionItems, POSITIONS_MAX } from "./contracts/deviceLinks.ts";

test("ساعةُ الموضع: دقائقُ وثوانٍ، وساعاتٌ حين تبلغها", () => {
  assert.equal(positionClock(1390), "23:10");
  assert.equal(positionClock(125), "2:05");
  assert.equal(positionClock(3725), "1:02:05");
  assert.equal(positionClock(-4), "0:00");
});

test("النسبة: بلا مدّةٍ لا نسبة", () => {
  assert.equal(positionPct({ seconds: 1200, duration: 2400 }), 50);
  assert.equal(positionPct({ seconds: 1200, duration: null }), null);
  assert.equal(positionPct({ seconds: 5000, duration: 2400 }), 100);
});

test("اسمُ المصدر علَمٌ، والمجهولُ كما هو", () => {
  assert.equal(positionSourceName("plex"), "Plex");
  assert.equal(positionSourceName("x"), "x");
});

test("بطاقةُ الفيلم الواقف: نوعُها ومفتاحُها لا يشتبهان ببطاقة عملٍ أو قائمة", () => {
  const card = movieStopCard({ id: 27205, title: "Inception", poster_path: "/p.jpg", backdrop_path: null, position: { seconds: 3725, duration: 8880, source: "plex", at: "2026-12-07T10:00:00Z" } });
  assert.equal(card.type, "movie");
  assert.equal(card.key, "m-27205");
  assert.equal(card.title, "Inception");
  assert.equal(positionPct(card.position), 42);
});

test("T825 — ما يُكتب بعد «وقفت عند»: ساعةُ الدقيق ونسبةُ المقدَّر", () => {
  assert.equal(positionMark({ seconds: 1390, duration: 3000 }), "23:10");
  assert.equal(positionMark({ seconds: 1200, duration: 3000, approx: true }), "40%");
  /* مقدَّرٌ بلا مدّةٍ (لا يُحفظ أصلاً) يُكتب بساعته — لا سطرَ فارغ */
  assert.equal(positionMark({ seconds: 1200, duration: null, approx: true }), "20:00");
});

test("T825 — مواضعُ المنصّة بعد التنقية: ما لا يصحّ يسقط وحدَه", () => {
  const at = "2026-12-07T10:00:00Z";
  const good = { show: "Dark", name: "Secrets", season: 1, episode: 2, share: 0.4, at };
  assert.deepEqual(parsePositionItems([good]), [good]);
  assert.deepEqual(parsePositionItems([{ show: null, name: " Heat ", season: 3, episode: 4, share: 0.5, at }]), [{ show: null, name: "Heat", season: null, episode: null, share: 0.5, at }]);
  /* نسبةٌ خارج (٠، ١) · وقتٌ غيرُ مقروء · حلقةٌ بلا رقم · بلا اسم */
  assert.deepEqual(parsePositionItems([{ ...good, share: 1 }, { ...good, share: 0 }, { ...good, at: "yesterday" }, { ...good, episode: null }, { show: null, name: "", share: 0.4, at }, null, "x"]), []);
  /* ما تعرفه المنصّة عن العمل: الصالحُ وحدَه */
  assert.deepEqual(parsePositionItems([{ ...good, runtime: 2640, year: 2017, stale: true }]), [{ ...good, stale: true, runtime: 2640, year: 2017 }]);
  assert.deepEqual(parsePositionItems([{ ...good, runtime: 5, year: 99 }]), [good]);
  assert.equal(parsePositionItems("x").length, 0);
  assert.equal(parsePositionItems(Array.from({ length: POSITIONS_MAX + 9 }, () => good)).length, POSITIONS_MAX);
});
