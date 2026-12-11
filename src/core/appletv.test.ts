import { test } from "node:test";
import assert from "node:assert/strict";
import { atvIsFinale, atvLeftSec, atvPrevEpisode, atvShare, atvSyntheticEp, parseAtvCw, parseAtvShow } from "./appletv.ts";
import { atvCwMovies, atvMovieWatched, atvMoviesGone, atvPersonalOnly, atvActiveShows, atvShape, atvShowsToRead, atvState, atvTime, buildAtvRecords, parseAtvPage, type AtvRead } from "./appletv.ts";

/* أشكالُ حلقات المسلسل كما قيست في S0 (٣٠ نوفمبر): رقما الموسم والحلقة والمدّة والتاريخ، و`isWatched` في الخريطة الشخصيّة.
   شكلُ سجلّ التشغيل لم يُقَس — فالحالاتُ هنا ما قد يرد، والقياسُ على الجهاز يقول أيُّها */
const DM = "umc.cmc.dm";
const dmEpisodes = {
  contents: [
    { id: "e1", type: "Episode", title: "Are You Happy in Your Life?", showId: DM, showTitle: "Dark Matter", seasonNumber: 1, episodeNumber: 1, duration: 3300, releaseDate: 1715212800000 },
    { id: "e2", type: "Episode", title: "Trip of a Lifetime", showId: DM, showTitle: "Dark Matter", seasonNumber: 1, episodeNumber: 2, duration: 3000, releaseDate: 1715212800000 },
    { id: "e3", type: "Episode", title: "The Box", showId: DM, showTitle: "Dark Matter", seasonNumber: 1, episodeNumber: 3, duration: 3100, releaseDate: 1715817600000 },
  ],
  personal: { e1: { isWatched: true }, e2: { isWatched: true }, e3: { isWatched: false } },
};
const upNext = {
  contents: [
    { id: "e3", type: "Episode", title: "The Box", showId: DM, showTitle: "Dark Matter", seasonNumber: 1, episodeNumber: 3, duration: 3100, playbackPosition: 55 },
    { id: "m-luck", type: "Movie", title: "Luck", duration: 6300, releaseDate: 1659657600000, playbackPosition: 1200 },
  ],
  personal: {},
};
const history = {
  contents: [
    { id: "m-grey", type: "Movie", title: "Greyhound", duration: 5460, releaseDate: 1594339200000, lastPlayedDate: 1796000000000, playbackPosition: 5450 },
    { id: "m-may", type: "Movie", title: "Mayday", duration: 5700, releaseDate: 1600000000000, lastPlayedDate: 1796000100000, playbackPosition: 30 },
  ],
  personal: {},
};

const read = (): AtvRead => ({ history: parseAtvPage(history), upNext: parseAtvPage(upNext), shows: new Map([[DM, parseAtvPage(dmEpisodes)]]) });
const NOW = Date.UTC(2026, 10, 30, 12);

test("atvTime: seconds, ms and ISO — and nothing outside 2000..2100", () => {
  assert.equal(atvTime(1796000000), 1796000000000);
  assert.equal(atvTime(1796000000000), 1796000000000);
  assert.equal(atvTime("2026-11-30T10:00:00Z"), Date.UTC(2026, 10, 30, 10));
  assert.equal(atvTime(55), null);
  assert.equal(atvTime("soon"), null);
});

test("atvState: isWatched, a percentage, or the 90% rule from position and duration", () => {
  assert.equal(atvState({ isWatched: true }, null).watched, true);
  assert.deepEqual(atvState({ percentWatched: 95 }, null), { watched: true, share: 0.95, at: null });
  const s = atvState({ playbackPosition: 2970 }, 3000);
  assert.equal(s.watched, true);
  assert.equal(Math.round((s.share ?? 0) * 100), 99);
  /* موضعٌ بالميلي ثانية */
  assert.equal(Math.round((atvState({ playbackPosition: 1_500_000 }, 3000).share ?? 0) * 100), 50);
  assert.equal(atvState({ playbackPosition: 30 }, 3000).watched, false);
});

test("parseAtvPage: drops what is not an episode, movie or show, and merges the same id", () => {
  const p = parseAtvPage({
    contents: [
      { id: "x", type: "Channel", title: "Apple TV+" },
      { id: "e3", type: "Episode", title: "The Box", showId: DM },
      { id: "e3", type: "Episode", title: "The Box", seasonNumber: 1, episodeNumber: 3 },
      { id: "s", type: "Show", title: "Dark Matter" },
      { id: "", type: "Movie", title: "x" },
    ],
    personal: { e3: { isWatched: true } },
  });
  assert.equal(p.length, 2);
  const e = p.find((c) => c.id === "e3");
  assert.equal(e?.showId, DM);
  assert.equal(e?.season, 1);
  assert.equal(e?.watched, true);
});

test("first import: watched episodes with the show's year, the finished movie, started items partial", () => {
  const b = buildAtvRecords(read(), { after: null, now: NOW });
  assert.deepEqual(
    b.records.filter((r) => r.kind === "ep-name").map((r) => r.kind === "ep-name" && [r.show, r.s, r.e, r.year]),
    [
      ["Dark Matter", 1, 1, 2024],
      ["Dark Matter", 1, 2, 2024],
    ],
  );
  const movies = b.records.filter((r) => r.kind === "movie-name");
  assert.equal(movies.length, 1);
  assert.equal(movies[0].kind === "movie-name" && movies[0].name, "Greyhound");
  assert.equal(movies[0].kind === "movie-name" && movies[0].year, 2020);
  assert.equal(movies[0].at, new Date(1796000000000).toISOString());
  /* E3 دقيقةٌ إلّا قليلاً ⇒ ليس «بدأته»، وLuck ٢٠ دقيقة ⇒ بدأته، وMayday ٣٠ ثانية ⇒ لا */
  assert.deepEqual(b.partial.map((p) => p.id), ["m-luck"]);
  /* 🆕 T919 — ومعها معرّفاتُها البديلة (المسلسل:الموسم:الحلقة) — اللقطةُ تعرف الحلقةَ بأيِّ معرّف */
  assert.deepEqual([...b.watched].sort(), ["e1", "e2", "m-grey", "umc.cmc.dm:1:1", "umc.cmc.dm:1:2"]);
  /* الحلقةُ بلا وقتٍ يومُها يومُ المزامنة */
  assert.equal(b.records.find((r) => r.kind === "ep-name")?.at, new Date(NOW).toISOString());
});

test("linked without import: no snapshot yet ⇒ only what is dated after the link", () => {
  const b = buildAtvRecords(read(), { after: 1796000050000, known: null, now: NOW });
  assert.equal(b.records.length, 0);
  assert.deepEqual([...b.watched].sort(), ["e1", "e2", "m-grey", "umc.cmc.dm:1:1", "umc.cmc.dm:1:2"]);
});

test("later sync: only what was not watched in the last snapshot", () => {
  const r = read();
  const eps = r.shows.get(DM) ?? [];
  const e3 = eps.find((e) => e.id === "e3");
  if (e3) e3.watched = true;
  const b = buildAtvRecords(r, { after: 1795000000000, known: new Set(["e1", "e2", "m-grey"]), now: NOW });
  assert.deepEqual(b.records.map((x) => x.kind === "ep-name" && x.e), [3]);
});

test("an old dated item missing from the snapshot is not imported", () => {
  const b = buildAtvRecords(read(), { after: 1797000000000, known: new Set(["e1", "e2"]), now: NOW });
  assert.equal(b.records.length, 0);
});

test("an episode without show or numbers is skipped, a duplicate key counted once", () => {
  const b = buildAtvRecords(
    {
      history: parseAtvPage({
        contents: [
          { id: "h1", type: "Episode", title: "Pilot", isWatched: true },
          { id: "h2", type: "Episode", title: "Pilot", showTitle: "Ted Lasso", seasonNumber: 1, episodeNumber: 1, isWatched: true },
          { id: "h3", type: "Episode", title: "Pilot", showTitle: "Ted Lasso", seasonNumber: 1, episodeNumber: 1, isWatched: true },
        ],
      }),
      upNext: [],
      shows: new Map(),
    },
    { now: NOW },
  );
  assert.equal(b.skipped, 1);
  assert.equal(b.records.length, 1);
});

test("shows to read and the shape mark", () => {
  const r = read();
  assert.deepEqual(atvShowsToRead([r.upNext, r.history], ["umc.cmc.ted", DM]), [DM, "umc.cmc.ted"]);
  assert.equal(atvShape(r.history), "m2e0w1p2d2");
  /* حلقةٌ بلا معرّف مسلسلها تأخذ معرّفَ ما طُلب */
  assert.equal(parseAtvPage({ contents: [{ id: "z", type: "Episode", title: "x" }] }, { showId: DM })[0].showId, DM);
});

test("a show read for the first time on a later sync and not being watched now: snapshot only", () => {
  const r = read();
  const quiet = new Set([DM]);
  const b = buildAtvRecords({ ...r, history: [], upNext: [] }, { after: 1795000000000, known: new Set(), quiet, now: NOW });
  assert.equal(b.records.filter((x) => x.kind === "ep-name").length, 0);
  assert.ok(b.watched.includes("e1"));
  assert.deepEqual([...atvActiveShows([r.upNext])], [DM]);
});

test("atvPersonalOnly: keeps what is the member's own from the page's shelves", () => {
  const raw = {
    contents: [
      { id: "umc.a", type: "Show", title: "Store promo" },
      { id: "umc.b", type: "Episode", title: "Next up", showId: DM, seasonNumber: 1, episodeNumber: 3 },
      { id: "umc.c", type: "Movie", title: "Half seen", duration: 6000 },
      { id: "umc.d", type: "Movie", title: "Done" },
    ],
    personal: { "umc.b": { inUpNext: true }, "umc.c": { playbackPosition: 1200 }, "umc.d": { isWatched: true } },
  };
  assert.deepEqual(parseAtvPage(atvPersonalOnly(raw)).map((c) => c.id), ["umc.b", "umc.c", "umc.d"]);
});

test("movies: one that left Up Next is checked on its own page, recorded only when the page says watched", () => {
  const upNext = parseAtvPage({ contents: [{ id: "umc.m1", type: "Movie", title: "Greyhound", releaseDate: 1594339200000 }], personal: {} });
  const prev = atvCwMovies(upNext);
  assert.deepEqual(prev, [{ id: "umc.m1", title: "Greyhound", year: 2020, share: null }]);
  assert.deepEqual(atvMoviesGone(prev, upNext), []);
  assert.deepEqual(atvMoviesGone(prev, []).map((m) => m.id), ["umc.m1"]);
  assert.equal(atvMovieWatched({ contents: [{ id: "umc.m1", type: "Movie", title: "Greyhound" }], personal: {} }, prev[0]), null);
  const w = atvMovieWatched({ contents: [], personal: { "umc.m1": { isWatched: true } } }, prev[0]);
  assert.equal(w?.watched, true);
  assert.equal(w?.title, "Greyhound");
  assert.equal(w?.year, 2020);
});

/* ====== 🆕 T919 — القراءةُ من بيانات الخادم المضمّنة (أشكالٌ مقيسة في متصفّح أحمد ١١ ديسمبر بحساب خالد) ====== */

/* الرفُّ كما قُلّم: Dark Matter عند S1E3 لم تبدأ («باقٍ ٥٠ دقيقة» من ٤٩:٣٦) · Ted Lasso عند S1E3 · فيلمٌ أُضيف ولم يبدأ · فيلمٌ بدأ */
const cwRaw = {
  src: "col",
  cw: [
    { id: "cw-dm", k: "Episode", t: "Dark Matter", sh: "Dark Matter", sid: "umc.cmc.dm", s: 1, e: 3, et: "The Box", d: 2976, y: 2024, p: 0, left: 3000 },
    { id: "cw-tl", k: "Episode", t: "Ted Lasso", sh: "Ted Lasso", sid: "umc.cmc.tl", s: 2, e: 1, et: "Goodbye Earl", d: 1823, y: 2021, p: 0.42, left: null },
    { id: "cw-gorge", k: "Movie", t: "The Gorge", d: 7680, y: 2025, p: 0, left: 7680 },
    { id: "cw-luck", k: "Movie", t: "Luck", d: 6300, y: 2022, p: null, left: 1800 },
    { id: "cw-x", k: "Show", t: "Not an item" },
  ],
};

test("T919: «باقٍ…» بالثواني، ولغةٌ أخرى لا تُخمَّن", () => {
  assert.equal(atvLeftSec("Dark Matter, The Box, S1, E3, 50 min left"), 3000);
  assert.equal(atvLeftSec("The Gorge, 2 hr 8 min left"), 7680);
  assert.equal(atvLeftSec("The Gorge, 2 hr left"), 7200);
  assert.equal(atvLeftSec("متبقٍ ٥٠ دقيقة"), null);
  assert.equal(atvLeftSec(null), null);
});

test("T919: ما شوهد — progress نسبةً أو مئويّة، وإلّا «باقٍ» والمدّة، ودقيقتا تقريبِ العرض ليستا بدءاً", () => {
  assert.equal(atvShare(0.42, 1800, null), 0.42);
  assert.equal(atvShare(42, 1800, null), 0.42);
  assert.equal(atvShare(0, 2976, 3000), 0);
  assert.equal(atvShare(null, 6300, 1800), 4500 / 6300);
  assert.equal(atvShare(null, null, null), null);
});

test("T919: الرفُّ ⇐ حلقاتٌ بمسلسلها وأفلام، وما ليس حلقةً ولا فيلماً يسقط", () => {
  const list = parseAtvCw(cwRaw);
  assert.equal(list.length, 4);
  const dm = list.find((c) => c.id === "cw-dm");
  assert.deepEqual([dm?.type, dm?.showTitle, dm?.season, dm?.episode, dm?.title, dm?.share, dm?.watched], ["episode", "Dark Matter", 1, 3, "The Box", 0, false]);
  const luck = list.find((c) => c.id === "cw-luck");
  assert.equal(luck?.type, "movie");
  assert.ok((luck?.share ?? 0) > 0.7);
  assert.equal(parseAtvCw({}).length, 0);
});

test("T919: الحلقةُ التي قبل التالية — وأوّلُ الموسم يأخذ آخرَ سابقه بعدده، ولا تخمينَ بلا عدد", () => {
  const seasons = new Map([[1, 10], [2, 12]]);
  assert.deepEqual(atvPrevEpisode(1, 3, seasons), { s: 1, e: 2 });
  assert.deepEqual(atvPrevEpisode(2, 1, seasons), { s: 1, e: 10 });
  assert.equal(atvPrevEpisode(1, 1, seasons), null);
  assert.equal(atvPrevEpisode(3, 1, new Map()), null);
  assert.equal(atvPrevEpisode(0, 4, seasons), null);
});

test("T919: الخاتمةُ آخرُ حلقةٍ في آخر موسم", () => {
  const seasons = new Map([[1, 10], [2, 12]]);
  assert.equal(atvIsFinale(2, 12, seasons), true);
  assert.equal(atvIsFinale(1, 10, seasons), false);
  assert.equal(atvIsFinale(2, 11, seasons), false);
  assert.equal(atvIsFinale(2, 12, new Map()), false);
});

test("T919: صفحةُ المسلسل ⇐ «شوهد» من الخادم وعددُ حلقات المواسم", () => {
  const sh = parseAtvShow({
    sid: "umc.cmc.tl",
    title: "Ted Lasso",
    seasons: [{ n: 1, c: 10 }, { n: 2, c: 12 }, { n: null, c: 3 }],
    eps: [
      { id: "t1", s: 1, e: 1, t: "Pilot", d: 1980, w: true, p: 0, y: 2020 },
      { id: "t2", s: 1, e: 2, t: "Biscuits", d: 1860, w: true, p: 0, y: 2020 },
      { id: "t3", s: 1, e: 3, t: "Trent Crimm", d: 1800, w: false, p: 0, y: 2020 },
    ],
  });
  assert.ok(sh);
  assert.deepEqual([...sh.seasons], [[1, 10], [2, 12]]);
  assert.deepEqual(sh.eps.map((e) => e.watched), [true, true, false]);
  assert.equal(sh.eps[0].showTitle, "Ted Lasso");
  assert.equal(parseAtvShow({}), null);
});

test("T919: الحلقةُ المستنتجة تُسجَّل مرّةً — معرّفُها الثابت في اللقطة يمنع إعادتها", () => {
  const syn = atvSyntheticEp("umc.cmc.dm", "Dark Matter", 1, 2);
  const read: AtvRead = { history: [], upNext: parseAtvCw(cwRaw), shows: new Map([["umc.cmc.dm", [syn]]]) };
  const first = buildAtvRecords(read, { after: null });
  const eps = first.records.filter((r) => r.kind === "ep-name");
  assert.equal(eps.length, 1);
  assert.deepEqual(eps.map((r) => (r.kind === "ep-name" ? [r.show, r.s, r.e] : null)), [["Dark Matter", 1, 2]]);
  const again = buildAtvRecords(read, { after: Date.now() - 60_000, known: new Set(first.watched) });
  assert.equal(again.records.length, 0);
  /* ما بدأه ولم يكمله: Ted Lasso S2E1 عند ٤٢٪ وفيلمُ Luck — لا الحلقةُ التي لم تبدأ ولا الفيلمُ المضاف */
  assert.deepEqual(first.partial.map((p) => p.id).sort(), ["cw-luck", "cw-tl"]);
});

test("T919 (المراجعة): «2 hrs 8 min left» ساعتان وثماني دقائق لا ثماني دقائق", () => {
  assert.equal(atvLeftSec("Luck, 2 hrs 8 min left"), 7680);
  assert.equal(atvLeftSec("Luck, 1 hr 30 mins left"), 5400);
  /* المدّةُ و«باقٍ» تسبقان progress الذي لم يُعرف مقياسُه */
  assert.equal(atvShare(1, 6000, 6000), 0);
});

test("T919 (المراجعة): الحلقةُ نفسُها بمعرّفٍ مستنتَجٍ ثمّ بمعرّف صفحة المسلسل لا تُسجَّل مرّتين", () => {
  const syn = atvSyntheticEp("umc.cmc.tl", "Ted Lasso", 1, 2);
  const first = buildAtvRecords({ history: [], upNext: [], shows: new Map([["umc.cmc.tl", [syn]]]) }, { after: null });
  assert.equal(first.records.length, 1);
  const real = { ...syn, id: "umc.cmr.tl.e2" };
  const later = buildAtvRecords({ history: [], upNext: [], shows: new Map([["umc.cmc.tl", [real]]]) }, { after: Date.now() - 60_000, known: new Set(first.watched) });
  assert.equal(later.records.length, 0);
});
