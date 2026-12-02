import { test } from "node:test";
import assert from "node:assert/strict";
import { acceptMatch, normName, parseSearch, parseWork } from "./elcinemaParse.ts";

/* صفحاتٌ مصغّرةٌ بشكل صفحات السينما.كوم (الأجزاءُ التي يقرؤها التحديثُ وحدَها) */
const work = (o: { head: string; id: number; title: string; year: number; rating?: string; minutes?: number; ctas?: string[] }) => `
<html><head><title>${o.head}</title></head><body>
<h1>
  <input type="hidden" id="title-ar" name="title-ar" value= ${o.title} >
  <span class="left notranslate" dir="rtl">${o.title}</span>
  <span class="left"> (${o.year}) </span>
</h1>
<div data-rating="" class="stars-rating-lg" title="التقييم : ${o.rating ?? "0"}"><span class="legend">${o.rating ?? ""}</span></div>
<ul class="list-separator"><li>فيلم</li><li>مصر</li>${o.minutes ? `<li>${o.minutes} دقيقة</li>` : ""}</ul>
${(o.ctas ?? []).map((c) => `<a class="${c}" href="#">x</a>`).join("\n")}
<p>ملاحظة: 999 دقيقة في نقدٍ تحت الصفحة</p>
</body></html>`;

test("a film page gives kind, year, Arabic name, rating, minutes and only its own platforms", () => {
  const html = work({
    head: "فيلم - سيكو سيكو - 2025 مشاهدة اونلاين",
    id: 2091459,
    title: "سيكو سيكو",
    year: 2025,
    rating: "8.2",
    minutes: 121,
    ctas: [
      "button expand cta-watch_now cta-vod-sling_tv-58268984 cta-work-2091459",
      "cta-vod-watchit-58268985 cta-vod-slot-0 cta-work-2091459",
      "cta-vod-youtube-58268951 cta-vod-slot-1 cta-work-1001032",
    ],
  });
  assert.deepEqual(parseWork(html, 2091459), {
    kind: "movie",
    year: 2025,
    titleAr: "سيكو سيكو",
    rating: 8.2,
    minutes: 121,
    platforms: ["sling_tv", "watchit"],
  });
});

test("a series is told by the page title (the h1 and og:type do not say it)", () => {
  const w = parseWork(work({ head: "مسلسل - شارع الأعشى - 2025 مشاهدة", id: 2089855, title: "شارع الأعشى", year: 2025, rating: "5.3", minutes: 45 }), 2089855);
  assert.equal(w.kind, "tv");
  assert.equal(w.minutes, 45);
  assert.equal(w.rating, 5.3);
  assert.deepEqual(w.platforms, []);
});

test("no rating (0) is null, and «slot» is never read as a platform", () => {
  const w = parseWork(work({ head: "فيلم - س - 2020", id: 5, title: "س", year: 2020, ctas: ["cta-vod-slot-0 cta-work-5"] }), 5);
  assert.equal(w.rating, null);
  assert.deepEqual(w.platforms, []);
});

test("search results: work ids in order, each once", () => {
  const html = `<a href="/work/2089855/">a</a><a href="/work/2089855/">b</a><a href="/person/1/">p</a><a href="/work/2097922/">c</a>`;
  assert.deepEqual(parseSearch(html), [2089855, 2097922]);
  assert.deepEqual(parseSearch(html, 1), [2089855]);
});

test("Arabic names compare without hamza, ta marbuta or diacritics", () => {
  assert.equal(normName("الإنس والنمس"), normName("الانس و النمس"));
  assert.equal(normName("ساعة إجابة"), normName("ساعه اجابه"));
  assert.equal(normName("عَلي بابا"), normName("علي بابا"));
});

test("a match needs the same kind, a year within one, and the same name", () => {
  const w = { kind: "tv" as const, year: 2025, titleAr: "شارع الأعشى", rating: 5.3, minutes: 45, platforms: [] };
  assert.equal(acceptMatch(w, { kind: "tv", year: 2025, names: ["شارع الأعشى"] }), true);
  assert.equal(acceptMatch(w, { kind: "tv", year: 2024, names: ["شارع الاعشى"] }), true);
  assert.equal(acceptMatch(w, { kind: "movie", year: 2025, names: ["شارع الأعشى"] }), false);
  assert.equal(acceptMatch(w, { kind: "tv", year: 2022, names: ["شارع الأعشى"] }), false);
  assert.equal(acceptMatch(w, { kind: "tv", year: 2025, names: ["شارع آخر"] }), false);
});

test("a numbered sequel is not the same work; a short subtitle is", () => {
  const w = { kind: "tv" as const, year: 2026, titleAr: "ليل البنفسج", rating: null, minutes: null, platforms: [] };
  assert.equal(acceptMatch(w, { kind: "tv", year: 2026, names: ["ليل البنفسج 2"] }), false);
  const f = { kind: "movie" as const, year: 2018, titleAr: "اطلعولي برة", rating: 5, minutes: 90, platforms: [] };
  assert.equal(acceptMatch(f, { kind: "movie", year: 2018, names: ["اطلعولي"] }), true);
});

test("T702 — a series the site splits into parts matches its first part, never a later one", () => {
  const p1 = { kind: "tv" as const, year: 2010, titleAr: "الكبير أوي ج1", rating: 7, minutes: 30, platforms: [] };
  const p8 = { kind: "tv" as const, year: 2024, titleAr: "الكبير أوي ج8", rating: 7, minutes: 30, platforms: [] };
  assert.equal(acceptMatch(p1, { kind: "tv", year: 2010, names: ["الكبير أوي"] }), true);
  assert.equal(acceptMatch(p8, { kind: "tv", year: 2010, names: ["الكبير أوي"] }), false);
  /* الجزءُ في اسم TMDB لا في صفحة الموقع: لا يُقبل */
  const plain = { kind: "tv" as const, year: 2010, titleAr: "الكبير أوي", rating: 7, minutes: 30, platforms: [] };
  assert.equal(acceptMatch(plain, { kind: "tv", year: 2010, names: ["الكبير أوي ج2"] }), false);
});

test("T702 — a work filed under an English name matches only as the top result with the exact year", () => {
  const w = { kind: "movie" as const, year: 2024, titleAr: "No Other Land", rating: 8, minutes: 95, platforms: [] };
  assert.equal(acceptMatch(w, { kind: "movie", year: 2024, names: ["لا أرض أخرى"] }, 0), true);
  assert.equal(acceptMatch(w, { kind: "movie", year: 2024, names: ["لا أرض أخرى"] }, 1), false);
  assert.equal(acceptMatch(w, { kind: "movie", year: 2023, names: ["لا أرض أخرى"] }, 0), false);
  assert.equal(acceptMatch(w, { kind: "tv", year: 2024, names: ["لا أرض أخرى"] }, 0), false);
});
