import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_PROFILE_PREFS, clampProfileTabs, defaultProfilePrefs, hideNewProfileKeys, restoreLegacyProfilePrefs, kindSectionsOf, orderedProfileTabs, profileLayoutUntouched, sanitizeProfilePrefs, touchesPaidProfilePrefs } from "./profilePrefs.ts";

const shownOf = (p: ReturnType<typeof sanitizeProfilePrefs>) => orderedProfileTabs(p).filter((k) => !p.hiddenTabs.includes(k));

/* T892 — الافتراضيُّ الجديد: أربعةُ تبويباتٍ ظاهرة، و«نظرة عامة» تبدأ بالنشاط و«فنّانون» تحت الأنمي */
test("the new default: overview · series · movies · reviews, the rest hidden", () => {
  assert.deepEqual(DEFAULT_PROFILE_PREFS.order, ["activity", "shows", "movies", "anime", "artists", "ratings", "lists"]);
  assert.deepEqual(shownOf(DEFAULT_PROFILE_PREFS), ["overview", "series", "movies", "reviews"]);
  assert.deepEqual(defaultProfilePrefs(false).hiddenTabs, defaultProfilePrefs(true).hiddenTabs);
});

test("an untouched profile on any old default moves to the new one", () => {
  for (const old of [
    { order: ["shows", "movies", "anime"], hiddenTabs: ["activity", "favorites", "lists"] },
    { order: ["shows", "movies", "anime", "ratings", "artists", "lists"], hiddenTabs: ["lists"], tabOrder: ["overview", "activity", "reviews", "favorites", "lists"] },
    {},
  ]) {
    const p = sanitizeProfilePrefs(old, false);
    assert.deepEqual(p.order, DEFAULT_PROFILE_PREFS.order);
    assert.deepEqual(shownOf(p), ["overview", "series", "movies", "reviews"]);
    assert.equal(profileLayoutUntouched(old), true);
  }
});

/* أحمد: «اي شخص مضبطها بنفسه خلها مثل ما هي» */
test("a hand-arranged profile keeps its tabs and sections; the new tabs stay hidden", () => {
  const mine = { order: ["movies", "shows"], tabOrder: ["reviews", "overview", "activity", "favorites", "lists"], hiddenTabs: ["lists"], custom: ["order", "tabs"] };
  const p = sanitizeProfilePrefs(mine, false);
  assert.deepEqual(p.order, ["movies", "shows"]);
  assert.deepEqual(shownOf(p), ["reviews", "overview", "activity", "favorites"]);
  assert.equal(profileLayoutUntouched(mine), false);
});

test("tabs are clamped to 2–5 visible on save", () => {
  const all = { ...DEFAULT_PROFILE_PREFS, hiddenTabs: [] };
  assert.equal(shownOf(clampProfileTabs(all)).length, 5);
  const none = { ...DEFAULT_PROFILE_PREFS, hiddenTabs: [...DEFAULT_PROFILE_PREFS.tabOrder] };
  assert.deepEqual(shownOf(clampProfileTabs(none)), ["overview", "series"]);
});

/* أحمد: «مجاني للجميع» — الترتيبُ والإخفاءُ ليسا من بلس */
test("tabs, sections and kind sections are free", () => {
  const next = { ...DEFAULT_PROFILE_PREFS, order: ["shows" as const], hiddenTabs: ["reviews" as const], kindSections: { series: ["rest" as const] } };
  assert.equal(touchesPaidProfilePrefs(DEFAULT_PROFILE_PREFS, next), false);
});

test("kind sections: absent means the full default, stored lists are cleaned", () => {
  const p = sanitizeProfilePrefs({ kindSections: { movies: ["genre1", "genre1", "x", "top", "rest"], bogus: ["rest"] } });
  /* T893 — «top» خرج من السجلّ فيسقط من المحفوظ */
  assert.deepEqual(kindSectionsOf(p, "movies"), ["genre1", "rest"]);
  assert.deepEqual(kindSectionsOf(p, "series"), ["favorites", "recent", "genre1", "genre2", "rest"]);
  assert.equal(p.copiedLists, true);
  assert.equal(sanitizeProfilePrefs({ copiedLists: false }).copiedLists, false);
});

test("T892 — نسخةٌ أقدم: تُعطى بلا الجديد، وحفظُها بلا تغيير يعيده كما كان", () => {
  const shown = sanitizeProfilePrefs(null);
  const legacyView = hideNewProfileKeys(shown);
  assert.ok(!legacyView.tabOrder.some((k) => k === "series" || k === "movies" || k === "anime"));
  assert.ok(!legacyView.hiddenTabs.some((k) => k === "series" || k === "movies" || k === "anime"));
  assert.ok(!legacyView.order.includes("activity"));
  /* النسخةُ القديمةُ تعيد ما أخذته كما هو (بلا الحقلين الجديدين) */
  const { kindSections: _k, copiedLists: _c, ...raw } = legacyView;
  void _k;
  void _c;
  const back = restoreLegacyProfilePrefs(raw, sanitizeProfilePrefs(raw), shown);
  assert.deepEqual(back.tabOrder, shown.tabOrder);
  assert.deepEqual([...back.hiddenTabs].sort(), [...shown.hiddenTabs].sort());
  assert.deepEqual(back.order, shown.order);
});
