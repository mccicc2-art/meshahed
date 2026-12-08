import { test } from "node:test";
import assert from "node:assert/strict";
import { isScreen, platformOfModel, screenOfMark, screenOfPath, totalsOf } from "./screens.ts";

test("التبويباتُ من أوّل وصولٍ لا من التركيب المسبق، وعلاماتُ السرعة الأخرى لا تُعدّ", () => {
  assert.equal(screenOfMark("tab.land", { tab: "home" }), "home");
  assert.equal(screenOfMark("tab.land", { tab: "news" }), "discover");
  assert.equal(screenOfMark("tab.land", { tab: "people" }), "community");
  assert.equal(screenOfMark("tab.land", { tab: "constructor" }), null);
  assert.equal(screenOfMark("tab.land"), null);
  /* التركيبُ المسبق يطلق هذه وحدَه — ليست زيارة */
  assert.equal(screenOfMark("library.open", { pre: 1 }), null);
  assert.equal(screenOfMark("discover.open"), null);
  assert.equal(screenOfMark("home.open"), null);
  assert.equal(screenOfMark("title.open"), "title");
  assert.equal(screenOfMark("calendar.open", { src: "open" }), "calendar");
  assert.equal(screenOfMark("calendar.open", { src: "month" }), null);
  assert.equal(screenOfMark("season.open"), null);
  assert.equal(screenOfMark("title.tap"), null);
  assert.equal(screenOfMark("constructor"), null);
});

test("الطرازُ ← المنصّة", () => {
  assert.equal(platformOfModel("ios"), "ios");
  assert.equal(platformOfModel("iPhone15_2"), "ios");
  assert.equal(platformOfModel("SM-S928B"), "android");
  assert.equal(platformOfModel("?"), "android");
});

test("مسارُ الموقع ← شاشة بأسماء الشريط السفليّ", () => {
  assert.equal(screenOfPath("/"), "home");
  assert.equal(screenOfPath("/?tab=x"), "home");
  assert.equal(screenOfPath("/library/"), "library");
  assert.equal(screenOfPath("/news"), "discover");
  assert.equal(screenOfPath("/discover/trending"), "discover");
  assert.equal(screenOfPath("/people"), "community");
  assert.equal(screenOfPath("/search"), "search");
  assert.equal(screenOfPath("/movie/603"), "title");
  assert.equal(screenOfPath("/show/1399"), "title");
  assert.equal(screenOfPath("/show/1399/season/2"), "title");
  assert.equal(screenOfPath("/u/cin"), "profile");
  assert.equal(screenOfPath("/u/cin/stats"), "stats");
  assert.equal(screenOfPath("/profile"), "profile");
  assert.equal(screenOfPath("/profile/settings"), null);
  assert.equal(screenOfPath("/talk/general/0"), "thread");
  assert.equal(screenOfPath("/admin/command"), null);
  assert.equal(screenOfPath("/login"), null);
  assert.equal(screenOfPath("/privacy"), null);
});

test("المجموعُ لكلِّ شاشة، الأكثرُ أوّلاً، والاسمُ المجهول يُتخطّى", () => {
  const t = totalsOf([
    { screen: "library", platform: "web", n: 4 },
    { screen: "home", platform: "ios", n: 9 },
    { screen: "home", platform: "web", n: 3 },
    { screen: "library", platform: "android", n: 8 },
    { screen: "zzz", platform: "web", n: 99 },
  ]);
  assert.deepEqual(t, [
    { screen: "home", web: 3, app: 9, total: 12 },
    { screen: "library", web: 4, app: 8, total: 12 },
  ]);
  assert.equal(isScreen("zzz"), false);
  assert.equal(isScreen("community"), true);
});
