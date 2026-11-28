import { test } from "node:test";
import assert from "node:assert/strict";
import { dailyLineAr } from "./statsFormat.ts";

/* T620 (س٧٠) — جملةُ المعدّل في صورة التقرير: المعدودُ بصيغه، والواو ملتصقةٌ بالرقم بعدها */
test("daily line in Arabic words, the «و» glued to the number after it", () => {
  assert.deepEqual(dailyLineAr(108), [
    { kind: "ar", text: "في اليوم ساعة و", glue: true },
    { kind: "num", text: "48" },
    { kind: "ar", text: "دقيقة" },
  ]);
  assert.deepEqual(dailyLineAr(47), [
    { kind: "ar", text: "في اليوم" },
    { kind: "num", text: "47" },
    { kind: "ar", text: "دقيقة" },
  ]);
  assert.deepEqual(dailyLineAr(120), [{ kind: "ar", text: "في اليوم ساعتان" }]);
  assert.deepEqual(dailyLineAr(62), [{ kind: "ar", text: "في اليوم ساعة ودقيقتان" }]);
  assert.deepEqual(dailyLineAr(190), [
    { kind: "ar", text: "في اليوم" },
    { kind: "num", text: "3" },
    { kind: "ar", text: "ساعات و", glue: true },
    { kind: "num", text: "10" },
    { kind: "ar", text: "دقائق" },
  ]);
  assert.deepEqual(dailyLineAr(1), [{ kind: "ar", text: "في اليوم دقيقة" }]);
});
