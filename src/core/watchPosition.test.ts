import { test } from "node:test";
import assert from "node:assert/strict";
import { movieStopCard, positionClock, positionPct, positionSourceName } from "./watchPosition.ts";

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
