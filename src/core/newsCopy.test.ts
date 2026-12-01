import { test } from "node:test";
import assert from "node:assert/strict";
import { checkCopy, daysUntil, factsForModel, isBigNews, newsFacts, newsType } from "./newsCopy.ts";

const NOW = Date.parse("2026-12-01T09:00:00Z");
const ted = newsFacts(
  { kind: "report", tmdb_id: 97546, media_type: "tv", title: "Ted Lasso", data: { event: "renewed", season: 5, source: "Deadline" }, published_at: "2026-11-23T00:00:00Z" },
  { platform: "Apple TV", seasons_aired: 4, followers: 10 },
  NOW,
);
const pitt = newsFacts(
  { kind: "season_date", tmdb_id: 250307, media_type: "tv", title: "The Pitt", data: { date: "2027-01-07", season: 3 }, published_at: "2026-11-26T00:00:00Z" },
  {},
  NOW,
);

test("types: report and status branch by event", () => {
  assert.equal(newsType("report", { event: "canceled" }), "canceled");
  assert.equal(newsType("status", { status: "Ended" }), "ended");
  assert.equal(newsType("date", { from: "2026-11-10", to: "2026-12-15" }), "date_moved");
});

test("facts: days and dates are computed in code, Riyadh time", () => {
  assert.equal(pitt.days_until, 37);
  assert.equal(pitt.date_ar, "7 يناير");
  assert.equal(pitt.weekday_ar, "الخميس");
  assert.equal(ted.loopz_followers, 10);
});

test("a good copy passes", () => {
  const r = checkCopy({ ar: { h: "Apple TV تجدّد «Ted Lasso» لموسمٍ خامس", k: "لا وداع بعد: بحسب Deadline يعود المدرب المتفائل، ويتابعه 10 من أعضاء لوبز." } }, ted);
  assert.deepEqual(r, { ok: true });
  assert.deepEqual(checkCopy({ ar: { h: "«The Pitt» يعود في 7 يناير بموسمه الثالث", k: "الوقت يكفي لتلحق بالموسمين قبل الخميس." } }, pitt), { ok: true });
  assert.deepEqual(
    checkCopy({ ar: { h: "Apple TV تجدّد «Ted Lasso» لموسمٍ خامس", k: "بحسب Deadline يعود المدرب المتفائل." }, en: { h: "Apple TV renews Ted Lasso for a fifth season", k: "Coach Lasso is not done yet, according to Deadline." } }, ted),
    { ok: true },
  );
});

test("an invented number is refused", () => {
  const r = checkCopy({ ar: { h: "Apple TV تجدّد «Ted Lasso» لموسمٍ خامس", k: "بعد 12 حلقة في الموسم الرابع يعود المدرب المتفائل." } }, ted);
  assert.equal(r.ok, false);
});

test("an invented Latin name is refused", () => {
  const r = checkCopy({ ar: { h: "«Ted Lasso» يعود بموسمٍ خامس", k: "وجيسون سوديكيس… بل Jason Sudeikis يعود مدرباً من جديد." } }, ted);
  assert.equal(r.ok, false);
});

test("the headline must name the title", () => {
  assert.equal(checkCopy({ ar: { h: "صفّارة تيد لن تصمت", k: "جدّدت Apple TV المسلسل لموسمٍ خامس بحسب Deadline." } }, ted).ok, false);
});

test("banned phrases and emoji are refused", () => {
  assert.equal(checkCopy({ ar: { h: "عاجل: «Ted Lasso» لموسمٍ خامس", k: "جدّدت Apple TV المسلسل بحسب Deadline." } }, ted).ok, false);
  assert.equal(checkCopy({ ar: { h: "«Ted Lasso» لموسمٍ خامس ⚽", k: "جدّدت Apple TV المسلسل بحسب Deadline." } }, ted).ok, false);
});

test("big news needs three slides", () => {
  assert.equal(isBigNews(ted), true);
  const base = { ar: { h: "Apple TV تجدّد «Ted Lasso» لموسمٍ خامس", k: "لا وداع بعد: بحسب Deadline يعود المدرب المتفائل." } };
  assert.equal(checkCopy(base, ted, true).ok, false);
  const slides = [
    { h: "موسمٌ خامس", k: "لا وداع بعد للمدرب المتفائل." },
    { h: "الخبر", k: "بحسب Deadline، جدّدت Apple TV المسلسل بعد 4 مواسم." },
    { h: "ماذا الآن؟", k: "أضِفه إلى قائمتك لتعرف موعد الموسم الجديد أوّلاً." },
  ];
  assert.deepEqual(checkCopy({ ...base, slides }, ted, true), { ok: true });
});

test("review holes: countdowns are not frozen into the text", () => {
  assert.equal(factsForModel(pitt).days_until, undefined);
  assert.equal(checkCopy({ ar: { h: "«The Pitt» يعود في 7 يناير", k: "تفصلك 37 يوماً عن الموسم الثالث." } }, pitt).ok, false);
  assert.equal(daysUntil("2027-01-07", NOW), 37);
});

test("review holes: spelled numbers, other digits, decimals, months, platforms, partial words, English names", () => {
  const bad = [
    { ar: { h: "«Ted Lasso» لموسمٍ خامس", k: "بعد خمسة عشر حلقة في الموسم الرابع." } },
    { ar: { h: "«Ted Lasso» لموسمٍ خامس", k: "بعد ۱۲ حلقة يعود المدرب بحسب Deadline." } },
    { ar: { h: "«Ted Lasso» لموسمٍ خامس", k: "بتقييم 4.5 يعود المدرب بحسب Deadline." } },
    { ar: { h: "«Ted Lasso» لموسمٍ خامس", k: "يعود في مارس بحسب Deadline." } },
    { ar: { h: "«Ted Lasso» لموسمٍ خامس", k: "يصل إلى نتفليكس بحسب Deadline." } },
    { ar: { h: "«Ted Lasso» لموسمٍ خامس", k: "يعود المدرب بحسب Dead." } },
    { ar: { h: "«Ted Lasso» لموسمٍ خامس", k: "يعود المدرب بحسب Deadline." }, en: { h: "Ted Lasso returns", k: "Jason Sudeikis is back as the coach." } },
    { ar: { h: "«Ted Lasso» لموسمٍ خامس", k: "التفاصيل في https://x.com بحسب Deadline." } },
  ];
  for (const c of bad) assert.equal(checkCopy(c, ted).ok, false, JSON.stringify(c));
});

test("review holes: names match after normalising & and entities; Arabic-only titles skip the English title rule", () => {
  const gg = newsFacts({ kind: "season", tmdb_id: 1, media_type: "tv", title: "Ginny & Georgia", data: { season: 4 }, published_at: "2026-11-26T00:00:00Z" });
  assert.deepEqual(checkCopy({ ar: { h: "تأكّد موسمٌ رابع من «Ginny and Georgia»", k: "الأم وابنتها تعودان لموسمٍ رابع." } }, gg), { ok: true });
  const anbar = newsFacts({ kind: "report", tmdb_id: 2, media_type: "tv", title: "عنبر الموت", data: { event: "canceled", source: "أخبار المسلسلات" }, published_at: "2026-11-29T00:00:00Z" });
  assert.deepEqual(checkCopy({ ar: { h: "أُلغي «عنبر الموت»", k: "بحسب أخبار المسلسلات، لن يكون للمسلسل موسمٌ جديد." }, en: { h: "Series cancelled", k: "The drama will not continue, according to the report." } }, anbar), { ok: true });
});
