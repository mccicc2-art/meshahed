import { test } from "node:test";
import assert from "node:assert/strict";
import { isLibraryEcho, touchesLibrary } from "./libraryEcho.ts";

test("كتابةُ المشاهدة والحذف تبدّل المكتبة؛ وإعجابٌ أو متابعةُ شخصٍ لا", () => {
  assert.equal(touchesLibrary(["home", "me:library", "title:tv:1"]), true);
  assert.equal(touchesLibrary(["home", "me:stats"]), true);
  assert.equal(touchesLibrary(["news", "user:me:profile"]), false);
  assert.equal(touchesLibrary([]), false);
});

test("الصدى: ملفّي وقوائمي ونشاطي وتقويمي — لا ملفُّ غيري ولا ما له وسمُه", () => {
  for (const k of ["profile:ahmed", "profile:ahmed:stats", "profile-grades:ahmed", "me:lists", "me:activity", "me:calendar", "list:abc"]) assert.equal(isLibraryEcho(k, "Ahmed"), true, k);
  for (const k of ["profile:khaled", "profile:ahmed2", "profile-grades:khaled", "home", "me:library", "me:rate-queue", "me:ratings", "title:tv:1", 7, undefined]) assert.equal(isLibraryEcho(k, "Ahmed"), false, String(k));
  /* «من أنا» لم تصل بعد: أيُّ ملفٍّ قد يكون ملفّي */
  assert.equal(isLibraryEcho("profile:khaled", null), true);
});
