import { test } from "node:test";
import assert from "node:assert/strict";
import { watchedKeysSince } from "./titleMe.ts";

const rows = [
  { season_number: 1, episode_number: 1, watched_at: "2026-11-01T10:00:00+00:00" },
  { season_number: 1, episode_number: 2, watched_at: "2026-12-01T10:00:00.5+00:00" },
  { season_number: 1, episode_number: 3, watched_at: null },
];

test("بلا إعادة: كلُّ الحلقات", () => {
  assert.deepEqual([...watchedKeysSince(rows, null)], ["1:1", "1:2", "1:3"]);
});

test("في الإعادة: ما شوهد من لحظة البدء فصاعداً — والوقتُ المجهولُ خارجها كشرط القاعدة", () => {
  assert.deepEqual([...watchedKeysSince(rows, "2026-12-01T10:00:00.5+00:00")], ["1:2"]);
  assert.deepEqual([...watchedKeysSince(rows, "2026-11-15T00:00:00Z")], ["1:2"]);
});

test("لحظةُ بدءٍ لا تُقرأ لا تُسقط شيئاً", () => {
  assert.equal(watchedKeysSince(rows, "garbage").size, 3);
});
