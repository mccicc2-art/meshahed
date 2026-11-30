import { test } from "node:test";
import assert from "node:assert/strict";
import { ORBIT_RING_MAX, orbitRadius, orbitRingMax, orbitSlots } from "./orbitSlots.ts";

const links = (n: number) => Array.from({ length: n }, (_, i) => `l${i}`);
const kinds = (s: unknown[]) => s.map((x) => (typeof x === "string" ? "L" : (x as { type: string }).type === "more" ? `+${(x as { count: number }).count}` : (x as { type: string }).type[0]));

test("الذهبيّ: خمسُ خاناتٍ على الأقلّ، وفارغةٌ واحدةٌ بعد آخر مربوط", () => {
  assert.deepEqual(kinds(orbitSlots(links(2), { limit: null })), ["L", "L", "e", "e", "e"]);
  assert.deepEqual(kinds(orbitSlots(links(5), { limit: null })), ["L", "L", "L", "L", "L", "e"]);
});

test("التاسعُ يظهر: المدارُ يتّسع حتى إحدى عشرة خانة (أحمد ٣٠ نوفمبر)", () => {
  const nine = orbitSlots(links(9), { limit: null });
  assert.equal(nine.filter((x) => typeof x === "string").length, 9);
  assert.equal(nine.length, 10);
  assert.equal(orbitSlots(links(10), { limit: null }).length, ORBIT_RING_MAX);
});

test("فوق الإحدى عشرة: ستّةٌ ثمّ «+N» ثمّ «+»، ولا «+» حين لا يبقى ما يُربط", () => {
  assert.deepEqual(kinds(orbitSlots(links(11), { limit: null }, 1)), ["L", "L", "L", "L", "L", "L", "+5", "e"]);
  assert.deepEqual(kinds(orbitSlots(links(12), { limit: null }, 0)), ["L", "L", "L", "L", "L", "L", "+6"]);
});

test("المحدود: المقفلُ بعد الحدّ، والرابطُ القديمُ يشغل خانةً من الحدّ", () => {
  assert.deepEqual(kinds(orbitSlots(links(1), { limit: 1 })), ["L", "l", "l", "l", "l"]);
  assert.deepEqual(kinds(orbitSlots(links(2), { limit: 5, pending_legacy: {} })), ["L", "L", "e", "e", "l"]);
  assert.deepEqual(kinds(orbitSlots(links(0), { limit: 5, pending_legacy: { stopped: true } })), ["e", "e", "e", "e", "e"]);
});

test("الذهبيُّ بلا شيءٍ يُضاف لا يكبر بفارغة", () => {
  assert.deepEqual(kinds(orbitSlots(links(6), { limit: null }, 0)), ["L", "L", "L", "L", "L", "L"]);
});

test("نصفُ القطر ثابتٌ حتى ثمانٍ ثمّ يكبر بمسافة الثماني، ولا يتجاوز العرض", () => {
  assert.equal(orbitRadius(5, 112, 200), 112);
  assert.equal(orbitRadius(8, 112, 200), 112);
  const r11 = orbitRadius(11, 112, 200);
  assert.ok(Math.abs(2 * r11 * Math.sin(Math.PI / 11) - 2 * 112 * Math.sin(Math.PI / 8)) < 0.01);
  assert.equal(orbitRadius(11, 112, 140), 140);
  assert.equal(orbitRadius(6, 112, 100), 100);
});

test("الجوّالُ الضيّق يفيض أبكر: لا تتزاحم الشارات", () => {
  assert.equal(orbitRingMax(112, 200, 80), 11);
  assert.equal(orbitRingMax(112, 132, 80), 10);
  assert.deepEqual(kinds(orbitSlots(links(10), { limit: null }, 2, 10)), ["L", "L", "L", "L", "L", "L", "+4", "e"]);
  assert.equal(orbitSlots(links(9), { limit: null }, 2, 10).length, 10);
});
