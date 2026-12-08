import { test } from "node:test";
import assert from "node:assert/strict";
import { pickWarm, WARM_AGAIN_MS, WARM_MEMORY } from "./titleWarm.ts";

test("أوائلُ القائمة وحدَها، والسقفُ يُحترم", () => {
  const seen = new Map<string, number>();
  const items = [1, 2, 3, 4, 5].map((id) => ({ kind: "tv" as const, id }));
  assert.deepEqual(
    pickWarm(items, "ar", seen, 0, 3).map((x) => x.id),
    [1, 2, 3],
  );
});

test("العملُ لا يُسخَّن مرّتين قبل مهلته، ويعود بعدها", () => {
  const seen = new Map<string, number>();
  const items = [{ kind: "movie" as const, id: 7 }];
  assert.equal(pickWarm(items, "ar", seen, 0, 5).length, 1);
  assert.equal(pickWarm(items, "ar", seen, WARM_AGAIN_MS - 1, 5).length, 0);
  assert.equal(pickWarm(items, "ar", seen, WARM_AGAIN_MS, 5).length, 1);
});

test("اللغةُ والجهةُ جزءٌ من المفتاح — وما لم يُسخَّن بالإنجليزيّة يُسخَّن بها", () => {
  const seen = new Map<string, number>();
  pickWarm([{ kind: "tv", id: 9 }], "ar", seen, 0, 5);
  assert.equal(pickWarm([{ kind: "tv", id: 9 }], "en", seen, 1, 5).length, 1);
  assert.equal(pickWarm([{ kind: "movie", id: 9 }], "ar", seen, 1, 5).length, 1);
});

test("المكرَّرُ في القائمة نفسِها مرّةً، والمعرّفُ الفاسد لا يُطلب", () => {
  const seen = new Map<string, number>();
  const out = pickWarm(
    [
      { kind: "tv", id: 1 },
      { kind: "tv", id: 1 },
      { kind: "tv", id: 0 },
      { kind: "tv", id: 1.5 },
      { kind: "person" as "tv", id: 2 },
      { kind: "movie", id: 3 },
    ],
    "ar",
    seen,
    0,
    5,
  );
  assert.deepEqual(out, [
    { kind: "tv", id: 1 },
    { kind: "movie", id: 3 },
  ]);
});

test("الذاكرةُ مسقوفة — الأقدمُ يخرج", () => {
  const seen = new Map<string, number>();
  const items = Array.from({ length: WARM_MEMORY + 10 }, (_, i) => ({ kind: "tv" as const, id: i + 1 }));
  pickWarm(items, "ar", seen, 0, items.length);
  assert.equal(seen.size, WARM_MEMORY);
  assert.equal(seen.has("ar:tv:1"), false);
  assert.equal(seen.has(`ar:tv:${WARM_MEMORY + 10}`), true);
});
