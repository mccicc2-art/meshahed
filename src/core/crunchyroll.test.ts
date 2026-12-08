import { test } from "node:test";
import assert from "node:assert/strict";
import { buildCrMyList, buildCrRecords, crCursor, crWatched, mapCrEpisodes, parseCrHistory, parseCrSeries, parseCrWatchlist, showsToMap, type CrMapResult, type CrSeries } from "./crunchyroll.ts";

/* عيّناتٌ بشكل ردود كرانشي رول كما قيست في ٨ ديسمبر (حسابُ خالد) — بلا معرّف حساب */
const ep = (id: string, o: Record<string, unknown>, x: Record<string, unknown>) => ({
  id,
  date_played: "2026-12-08T10:58:55Z",
  playhead: 0,
  fully_watched: false,
  ...x,
  panel: { id, type: "episode", title: `T ${id}`, episode_metadata: { series_id: "GRMG8ZQZR", series_title: "One Piece", season_number: 28, sequence_number: 199, episode_number: 1080, episode_air_date: "2023-10-29T00:00:00+09:00", duration_ms: 1_430_765, ...o } },
});

const HISTORY = {
  total: 100,
  data: [
    ep("E1", {}, { playhead: 183 }),
    ep("E2", { episode_number: 1079, episode_air_date: "2023-10-22T00:00:00+09:00" }, { fully_watched: true, playhead: 1373, date_played: "2023-08-23T14:37:55Z" }),
    ep("M1", { series_id: "GMTE00194450", series_title: "JUJUTSU KAISEN 0", season_number: 1, episode_number: 1, duration_ms: 6_300_000 }, { fully_watched: true, playhead: 6290 }),
    { id: "X", panel: { type: "trailer" } },
  ],
  meta: { next_page: "/content/v2/acc/watch-history?page=2&page_size=100" },
};

test("parseCrHistory: الحلقاتُ وحدَها ورابطُ الصفحة التالية، وردٌّ بلا data «لم يُقرأ»", () => {
  const r = parseCrHistory(HISTORY);
  assert.ok(r);
  assert.equal(r.items.length, 3);
  assert.equal(r.items[0].abs, 1080);
  assert.equal(r.items[0].air, "2023-10-29");
  assert.equal(r.next, "/content/v2/acc/watch-history?page=2&page_size=100");
  assert.equal(parseCrHistory({ error: 1 }), null);
  assert.equal(parseCrHistory({ data: [], meta: { next_page: "https://evil" } })?.next, null);
});

test("parseCrSeries: الفيلمُ بكلمته type:movie", () => {
  const s = parseCrSeries({ data: [{ id: "GMTE00194450", title: "JUJUTSU KAISEN 0", series_launch_year: 2021, keywords: ["movie", "type:movie"], episode_count: 1 }] });
  assert.deepEqual(s, { id: "GMTE00194450", title: "JUJUTSU KAISEN 0", year: 2021, movie: true });
  assert.equal(parseCrSeries({ data: [{ id: "S", title: "One Piece", keywords: ["anime"] }] })?.movie, false);
});

test("crWatched: «اكتملت» أو ٨٠٪ (خالد «١»)", () => {
  assert.equal(crWatched({ done: true, playheadSec: 1, runtimeSec: 100 }), true);
  assert.equal(crWatched({ done: false, playheadSec: 80, runtimeSec: 100 }), true);
  assert.equal(crWatched({ done: false, playheadSec: 79, runtimeSec: 100 }), false);
});

test("mapCrEpisodes: الرقمُ المطلق يُتأكَّد بالتاريخ، والتاريخُ وحده يكفي إن كان واحداً، وغيرُ ذلك سؤال", () => {
  /* TMDB بمواسم مرقّمة من واحد — الحلقةُ الخامسة مطلقاً هي الثانيةُ في الموسم الثاني */
  const seasons = [
    { n: 0, eps: [{ e: 1, air: "2020-01-01" }] },
    { n: 1, eps: [1, 2, 3].map((e) => ({ e, air: `2021-01-0${e}` })) },
    { n: 2, eps: [1, 2, 3].map((e) => ({ e, air: `2021-02-0${e}` })) },
  ];
  const r = mapCrEpisodes(seasons, [
    { id: "a", abs: 5, air: "2021-02-03" },
    { id: "b", abs: 99, air: "2021-01-02" },
    { id: "c", abs: 4, air: "2030-01-01" },
    { id: "d", abs: null, air: null },
  ]);
  assert.deepEqual(r.a, { s: 2, e: 2, sure: true });
  /* التاريخُ يدلّ على حلقةٍ والرقمُ يخالفه ⇒ سؤال (خالد «٢») */
  assert.deepEqual(r.b, { s: 1, e: 2, sure: false });
  assert.deepEqual(r.c, { s: 2, e: 1, sure: false });
  assert.equal(r.d, null);
  /* ترقيمٌ مطلقٌ في TMDB (الموسمُ الثاني يبدأ بالرابعة) */
  const abs = mapCrEpisodes(
    [
      { n: 1, eps: [1, 2, 3].map((e) => ({ e, air: null })) },
      { n: 2, eps: [4, 5].map((e) => ({ e, air: "2022-05-05" })) },
    ],
    [{ id: "x", abs: 5, air: "2022-05-06" }],
  );
  assert.deepEqual(abs.x, { s: 2, e: 5, sure: true });
});

test("buildCrRecords: الفيلمُ باسمه، المؤكَّدةُ تدخل، غيرُ المؤكَّدة سؤال، وما دون ٨٠٪ «بدأته» بموسم TMDB", () => {
  const items = parseCrHistory(HISTORY)?.items ?? [];
  const series = new Map<string, CrSeries>([["GMTE00194450", { id: "GMTE00194450", title: "JUJUTSU KAISEN 0", year: 2021, movie: true }], ["GRMG8ZQZR", { id: "GRMG8ZQZR", title: "One Piece", year: 1999, movie: false }]]);
  const map: CrMapResult = { seriesId: "GRMG8ZQZR", tmdbId: 37854, title: "One Piece", eps: { E1: { s: 21, e: 1080, sure: true }, E2: { s: 21, e: 1079, sure: false } } };
  const b = buildCrRecords(items, series, new Map([["GRMG8ZQZR", map]]), { after: null });
  assert.deepEqual(b.records.find((r) => r.kind === "movie-name"), { kind: "movie-name", name: "JUJUTSU KAISEN 0", at: "2026-12-08T10:58:55.000Z", year: 2021 });
  assert.equal(b.ask.length, 1);
  assert.deepEqual((b.ask[0] as { episodes: unknown[] }).episodes, [{ s: 21, e: 1079, at: "2023-08-23T14:37:55.000Z" }]);
  assert.equal(b.partial.length, 1);
  assert.equal(b.partial[0].season, 21);
  assert.equal(b.partial[0].episode, 1080);
  /* مسلسلٌ لم يُعرف يُذكر باسمه */
  const none = buildCrRecords(items, series, new Map([["GRMG8ZQZR", null]]), {});
  assert.deepEqual(none.unmatched, ["One Piece"]);
  /* ما قبل الحدّ لا يُقرأ */
  assert.equal(buildCrRecords(items, series, new Map(), { after: Date.parse("2026-12-09T00:00:00Z") }).partial.length, 0);
});

test("showsToMap: المسلسلاتُ لا الأفلام، والحلقةُ مرّة", () => {
  const items = parseCrHistory(HISTORY)?.items ?? [];
  const series = new Map<string, CrSeries>([["GMTE00194450", { id: "GMTE00194450", title: "JUJUTSU KAISEN 0", year: 2021, movie: true }]]);
  const s = showsToMap(items, series, null);
  assert.equal(s.length, 1);
  assert.deepEqual(s[0].eps.map((e) => e.id), ["E1", "E2"]);
});

test("قائمةُ المشاهدة: مسلسلُ كلِّ حلقة، والفيلمُ فيلم، وما لم يُعرف يجعل القراءةَ ناقصة", () => {
  const wl = parseCrWatchlist({ total: 2, data: [{ panel: { type: "episode", episode_metadata: { series_id: "A", series_title: "Dragon Ball Super: Super Hero" } } }, { panel: { type: "episode", episode_metadata: { series_id: "B", series_title: "One Piece" } } }] });
  assert.ok(wl);
  const series = new Map<string, CrSeries>([["A", { id: "A", title: "Dragon Ball Super: Super Hero", year: 2022, movie: true }], ["B", { id: "B", title: "One Piece", year: 1999, movie: false }]]);
  const r = buildCrMyList(wl, series);
  assert.deepEqual(r.items.map((i) => i.kind), ["movie", "show"]);
  assert.equal(r.more, false);
  assert.equal(buildCrMyList(wl, new Map()).more, true);
});

test("mapCrEpisodes: عملٌ أسبوعيٌّ مزاحٌ بحلقة — الجارةُ لا تُقبل مؤكَّدة (حدُّ اليوم الواحد)", () => {
  const weekly = [{ n: 1, eps: [1, 2, 3, 4, 5, 6, 7].map((e) => ({ e, air: new Date(Date.UTC(2022, 0, 1 + (e - 1) * 7)).toISOString().slice(0, 10) })) }];
  /* حلقةُ كرانشي رول السادسةُ عُرضت يومَ السابعة في TMDB (حلقةُ تلخيصٍ زائدةٌ هناك) */
  const r = mapCrEpisodes(weekly, [{ id: "w", abs: 6, air: "2022-02-12" }]);
  assert.deepEqual(r.w, { s: 1, e: 7, sure: false });
  /* يومٌ واحدٌ فرقُ المنطقة الزمنيّة يبقى مؤكَّداً */
  assert.deepEqual(mapCrEpisodes(weekly, [{ id: "z", abs: 3, air: "2022-01-16" }]).z, { s: 1, e: 3, sure: true });
});

test("buildCrRecords: مسلسلٌ لم يُقرأ أو مطابقةٌ تعذّرت ⇒ لا «لم نجده»، والحدُّ لا يتجاوزهما", () => {
  const items = parseCrHistory(HISTORY)?.items ?? [];
  const series = new Map<string, CrSeries>([["GRMG8ZQZR", { id: "GRMG8ZQZR", title: "One Piece", year: 1999, movie: false }]]);
  const b = buildCrRecords(items, series, new Map([["GRMG8ZQZR", "error"]]), {});
  assert.deepEqual(b.unmatched, []);
  assert.equal(b.records.length, 0);
  /* الفيلمُ (مسلسلُه لم يُقرأ) والحلقاتُ معلّقة — أقدمُها حدٌّ */
  assert.equal(b.pendingAt, Date.parse("2023-08-23T14:37:55Z"));
  assert.equal(crCursor(b, null), Date.parse("2023-08-23T14:37:55Z") - 1);
  assert.equal(crCursor({ newest: 100, pendingAt: null }, 50), 100);
  assert.equal(crCursor({ newest: 100, pendingAt: null }, 100), null);
});

test("buildCrRecords: إعادةٌ قصيرةٌ لا تمحو مشاهدةً كاملة، وما اكتمل في «recorded»", () => {
  const full = ep("R", {}, { fully_watched: true, playhead: 1400, date_played: "2026-01-01T00:00:00Z" });
  const again = ep("R", {}, { playhead: 120, date_played: "2026-02-01T00:00:00Z" });
  const items = parseCrHistory({ data: [again, full] })?.items ?? [];
  const series = new Map<string, CrSeries>([["GRMG8ZQZR", { id: "GRMG8ZQZR", title: "One Piece", year: 1999, movie: false }]]);
  const map: CrMapResult = { seriesId: "GRMG8ZQZR", tmdbId: 37854, title: "One Piece", eps: { R: { s: 21, e: 1080, sure: true } } };
  const b = buildCrRecords(items, series, new Map([["GRMG8ZQZR", map]]), {});
  assert.equal(b.partial.length, 0);
  assert.deepEqual(b.recorded, ["R"]);
  assert.equal(b.newest, Date.parse("2026-02-01T00:00:00Z"));
});

test("parseCrHistory: «//مضيف» ليس صفحةً تالية", () => {
  assert.equal(parseCrHistory({ data: [], meta: { next_page: "//evil.example/x" } })?.next, null);
});
