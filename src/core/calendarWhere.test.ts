import { test } from "node:test";
import assert from "node:assert/strict";
import { genreName, pickWhere, shortProvider } from "./calendarWhere.ts";

test("T776: provider names are shortened the way people say them", () => {
  assert.equal(shortProvider("Disney Plus"), "Disney+");
  assert.equal(shortProvider("Amazon Prime Video"), "Prime Video");
  assert.equal(shortProvider("Shahid VIP"), "Shahid");
  assert.equal(shortProvider("Netflix basic with Ads"), "Netflix");
  assert.equal(shortProvider("Weyyak"), "Weyyak");
  /* اسمُ صالةٍ لا يُكتب أبداً */
  assert.equal(shortProvider("VOX Cinemas"), null);
  assert.equal(shortProvider("Muvi"), null);
  assert.equal(pickWhere({ flatrate: [{ provider_name: "Empire Cinemas" }, { provider_name: "Netflix" }] }, null, false), "Netflix");
});

test("T776: subscription first, then free, then free with ads; never rent or buy", () => {
  assert.equal(pickWhere({ flatrate: [{ provider_name: "Netflix" }], ads: [{ provider_name: "Shahid" }] }, null, false), "Netflix");
  assert.equal(pickWhere({ flatrate: [], ads: [{ provider_name: "Shahid VIP" }] }, null, false), "Shahid");
  assert.equal(pickWhere({ flatrate: [], free: [], ads: [] }, null, false), null);
  assert.equal(pickWhere(null, null, false), null);
});

test("T776: a premiering series names its network only when that streamer works in the region", () => {
  assert.equal(pickWhere(null, [{ name: "Netflix" }], true), "Netflix");
  assert.equal(pickWhere(null, [{ name: "Paramount+" }], true), null);
  assert.equal(pickWhere(null, [{ name: "HBO" }, { name: "Apple TV+" }], true), "Apple TV+");
  /* ليس مسلسلاً يبدأ ⇐ الشبكةُ لا تُقال (عملٌ قديمٌ ربّما انتقل) */
  assert.equal(pickWhere(null, [{ name: "Netflix" }], false), null);
});

test("T776: the genre shown is one of the member's favourites when it can be", () => {
  assert.equal(genreName([18, 80], "movie", new Set([80]), "ar"), "جريمة");
  assert.equal(genreName([18, 80], "movie", new Set(), "ar"), "دراما");
  assert.equal(genreName([10759], "tv", new Set(), "en"), "Action & Adventure");
  assert.equal(genreName([999999], "movie", new Set(), "ar"), null);
  assert.equal(genreName(null, "tv", new Set(), "ar"), null);
});
