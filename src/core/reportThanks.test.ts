import { test } from "node:test";
import assert from "node:assert/strict";
import { thanksLastDay } from "./reportThanks.ts";

test("هديّةُ البلاغ: سبعةُ أيامٍ كاملة بتوقيت الرياض", () => {
  assert.deepEqual(thanksLastDay(Date.parse("2026-12-10T05:00:00Z")), { lastDay: "2026-12-17", until: "2026-12-17T21:00:00.000Z" });
  /* بعد منتصف ليل الرياض وقبل منتصف ليل غرينتش: اليومُ يومُ الرياض */
  assert.equal(thanksLastDay(Date.parse("2026-12-10T22:30:00Z")).lastDay, "2026-12-18");
});
