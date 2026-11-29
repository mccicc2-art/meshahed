import { test } from "node:test";
import assert from "node:assert/strict";
import { EXCERPT_MAX, HIST_MIN, PROFILE_RATINGS_CAP, gradeCountsOf, gradeCursorOf, gradeHistogram, parseGrade, parseGradeCursor, reviewExcerpt, gradeIsLocal, ratingsFloor, reviewsView, splitReviews, toggleGrade } from "./profileReviews.ts";

test("written reviews and star-only ratings split in their given order", () => {
  const rows = [
    { id: 1, rating: 8, review: "فيلم جميل" },
    { id: 2, rating: 8, review: null },
    { id: 3, rating: 10, review: "   " },
    { id: 4, rating: null, review: "رأي بلا نجمة" },
    { id: 5, rating: null, review: null },
  ];
  const { written, ratings } = splitReviews(rows);
  assert.deepEqual(written.map((r) => r.id), [1, 4]);
  assert.deepEqual(ratings.map((r) => r.id), [2, 3]);
});

test("the tab opens on written reviews, or on ratings when there is none written", () => {
  assert.equal(reviewsView(undefined, 5), "written");
  assert.equal(reviewsView(undefined, 0), "ratings");
  assert.equal(reviewsView("ratings", 5), "ratings");
  assert.equal(reviewsView("written", 0), "written");
  assert.equal(reviewsView("junk", 2), "written");
});

test("the activity excerpt folds whitespace and cuts on whole characters", () => {
  assert.equal(reviewExcerpt("  سطر\n\nثانٍ  "), "سطر ثانٍ");
  assert.equal(reviewExcerpt("   "), null);
  assert.equal(reviewExcerpt(null), null);
  const long = "😀".repeat(EXCERPT_MAX + 5);
  const cut = reviewExcerpt(long) ?? "";
  assert.equal(Array.from(cut).length, EXCERPT_MAX + 1);
  assert.ok(cut.endsWith("…"));
});

test("T636 — histogram keeps ten fixed bins, total, one-decimal average and the five-rating floor", () => {
  const h = gradeHistogram([{ grade: 10, n: 3 }, { grade: 7, n: 1 }, { grade: 0, n: 9 }, { grade: 11, n: 9 }]);
  assert.equal(h.bins.length, 10);
  assert.deepEqual(h.bins, [0, 0, 0, 0, 0, 0, 1, 0, 0, 3]);
  assert.equal(h.total, 4);
  assert.equal(h.avg, 9.3);
  assert.equal(h.max, 3);
  assert.equal(h.show, false);
  assert.equal(gradeHistogram([{ grade: 8, n: HIST_MIN }]).show, true);
  assert.deepEqual(gradeHistogram(null), { bins: Array(10).fill(0), total: 0, avg: null, max: 0, show: false });
});

test("T636 — grade from the URL, tap toggles, cursor round-trips and rejects junk", () => {
  assert.equal(parseGrade("8"), 8);
  assert.equal(parseGrade(["10"]), 10);
  for (const bad of ["0", "11", "8.5", "-1", "", "x", null, undefined]) assert.equal(parseGrade(bad as string), null);
  assert.equal(toggleGrade(null, 8), 8);
  assert.equal(toggleGrade(8, 8), null);
  assert.equal(toggleGrade(8, 6), 6);
  const c = gradeCursorOf({ updated_at: "2026-11-29T10:00:00.000Z", tmdb_id: 1399, media_type: "tv" });
  assert.deepEqual(parseGradeCursor(c), { at: "2026-11-29T10:00:00.000Z", id: 1399, type: "tv" });
  for (const bad of ["", "x~1~tv", "2026-11-29T10:00:00Z~a~tv", "2026-11-29T10:00:00Z~1~book", null]) assert.equal(parseGradeCursor(bad), null);
});

test("T645 — local counts read like the server's histogram, and a grade is filtered locally only when its own count is whole", () => {
  const rows = [{ rating: 8 }, { rating: 8 }, { rating: 3 }, { rating: null }, { rating: 10 }, { rating: 0 }];
  assert.deepEqual(gradeCountsOf(rows), [{ grade: 3, n: 1 }, { grade: 8, n: 2 }, { grade: 10, n: 1 }]);
  assert.equal(gradeHistogram(gradeCountsOf(rows)).total, 4);
  const local = gradeCountsOf(rows);
  /* دون السقف وقبل الخادم: كلُّ درجةٍ محلّيّة */
  assert.equal(gradeIsLocal(5, local, null, false, null), true);
  /* الخادمُ درجةً درجة: تعديلُ ٨ إلى ٩ يُبقي المجموعَ ويكسر العمودين */
  assert.equal(gradeIsLocal(8, local, [{ grade: 3, n: 1 }, { grade: 8, n: 2 }, { grade: 10, n: 1 }], false, null), true);
  assert.equal(gradeIsLocal(8, local, [{ grade: 3, n: 1 }, { grade: 8, n: 1 }, { grade: 9, n: 1 }, { grade: 10, n: 1 }], false, null), false);
  /* عند السقف وقبل الخادم: ما فوق أدنى درجةٍ تامٌّ، والدنيا تُطلب */
  assert.equal(ratingsFloor(rows), 3);
  assert.equal(gradeIsLocal(8, local, null, true, 3), true);
  assert.equal(gradeIsLocal(3, local, null, true, 3), false);
  assert.equal(PROFILE_RATINGS_CAP, 200);
});
