import { test } from "node:test";
import assert from "node:assert/strict";
import { retryOnPublicHost, ytEmbedOrigin } from "./trailerHost.ts";

/* 🩺 T814 — الإعادةُ من النطاق العامّ: داخل التطبيق، لرمز الرفض، من الخاصّ، مرّةً واحدة */

test("رفضُ التضمين داخل التطبيق يُعاد مرّةً من النطاق العامّ", () => {
  assert.equal(retryOnPublicHost({ inApp: true, code: 150, host: "private", tried: false }), true);
  assert.equal(retryOnPublicHost({ inApp: true, code: 101, host: "private", tried: false }), true);
});

test("لا إعادة: المتصفّح · رمزٌ آخر · النطاقُ العامّ · جُرّب قبلُ", () => {
  assert.equal(retryOnPublicHost({ inApp: false, code: 150, host: "private", tried: false }), false);
  for (const code of [2, 5, 100, 153, -1]) assert.equal(retryOnPublicHost({ inApp: true, code, host: "private", tried: false }), false);
  assert.equal(retryOnPublicHost({ inApp: true, code: 150, host: "public", tried: false }), false);
  assert.equal(retryOnPublicHost({ inApp: true, code: 150, host: "private", tried: true }), false);
});

test("أصلُ رابط التضمين لكلِّ نطاق", () => {
  assert.equal(ytEmbedOrigin("private"), "https://www.youtube-nocookie.com");
  assert.equal(ytEmbedOrigin("public"), "https://www.youtube.com");
});
