import { test } from "node:test";
import assert from "node:assert/strict";
import { profileWithheld } from "./profile.ts";

/* T663 — الحمولةُ الخفيفة: ما يُؤجَّل وما لا يُؤجَّل */
test("طلبٌ بلا part (تطبيقٌ قديم · صفحةُ الويب) لا يُؤجَّل منه شيء", () => {
  assert.deepEqual(profileWithheld(null, false, "overview"), []);
  assert.deepEqual(profileWithheld("rest", false, "overview"), []);
  assert.deepEqual(profileWithheld("anything", false, "overview"), []);
});

test("الحمولةُ الخفيفة تؤجّل النشاطَ والمراجعات حين لا يكون أحدُهما اللوحَ الأوّل", () => {
  assert.deepEqual(profileWithheld("first", false, "overview"), ["activity", "reviews"]);
  assert.deepEqual(profileWithheld("first", false, "favorites"), ["activity", "reviews"]);
  assert.deepEqual(profileWithheld("first", false, undefined), ["activity", "reviews"]);
});

test("اللوحُ الأوّل يُرسل بصفوفه ولو كان النشاطَ أو المراجعات", () => {
  assert.deepEqual(profileWithheld("first", false, "activity"), ["reviews"]);
  assert.deepEqual(profileWithheld("first", false, "reviews"), ["activity"]);
});

test("ملفٌّ مقفلٌ لا يؤجَّل منه شيء — لا ألواحَ فيه أصلاً", () => {
  assert.deepEqual(profileWithheld("first", true, "overview"), []);
});
