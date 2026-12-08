import { test } from "node:test";
import assert from "node:assert/strict";
import { dedupeMyList, myListKey, myListRecord } from "./mylist.ts";
import { buildNetflixMyList, parseNetflixMyListCache, parseNetflixTitles, titlesRequest, unescapeJsLiteral } from "./netflix.ts";

/* كاشُ الصفحة بشكله المقيس (٨ ديسمبر، ملفُّ KHLD): صفُّ «قائمتي» ومعه صفٌّ آخر، والأعمالُ بمراجعها */
function cache(name: string, track: number, more = false): string {
  const data = {
    'PinotCarouselSection:{"id":"a"}': {
      __typename: "PinotCarouselSection",
      displayString: "المقدمات التي شاهدتها",
      loggingData: { trackId: 273524249 },
      entities: { edges: [{ node: { __ref: "T:standardBoxshot_Video:70155590_x" } }], pageInfo: { hasNextPage: false } },
    },
    'PinotCarouselSection:{"id":"b"}': {
      __typename: "PinotCarouselSection",
      displayString: name,
      loggingData: { trackId: track },
      entities: {
        edges: [{ node: { __ref: "T:standardBoxshot_Video:80021955_y" } }, { node: { __ref: "T:standardBoxshot_Video:81458416_z" } }],
        pageInfo: { hasNextPage: more },
      },
    },
    "T:standardBoxshot_Video:70155590_x": { unifiedEntity: { __ref: 'Show:{"videoId":70155590}' } },
    "T:standardBoxshot_Video:80021955_y": { unifiedEntity: { __ref: 'Show:{"videoId":80021955}' } },
    "T:standardBoxshot_Video:81458416_z": { unifiedEntity: { __ref: 'Movie:{"videoId":81458416}' } },
    'Show:{"videoId":70155590}': { __typename: "Show", videoId: 70155590, releaseYear: 2008 },
    'Show:{"videoId":80021955}': { __typename: "Show", videoId: 80021955, releaseYear: 2015 },
    'Movie:{"videoId":81458416}': { __typename: "Movie", videoId: 81458416, releaseYear: 2022 },
  };
  /* كما تكتبه نتفليكس: نصٌّ بين علامتَي اقتباسٍ مفردتين، والشرطةُ والاقتباسُ المفرد مهرَّبان */
  return JSON.stringify({ data }).replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

const titles = parseNetflixTitles({
  data: {
    entities: [
      { __typename: "Show", videoId: 80021955, title: "Better Call Saul", latestYear: 2022, isInPlaylist: true },
      { __typename: "Movie", videoId: 81458416, title: "Glass Onion: A Knives Out Mystery", latestYear: 2022, isInPlaylist: true },
      null,
      { __typename: "Show", videoId: 70155590, title: "The Mentalist", latestYear: 2015, isInPlaylist: false },
    ],
  },
});

test("unescapeJsLiteral: يفكّ التهريبَ ولا ينفّذ شيئاً", () => {
  assert.equal(unescapeJsLiteral("a\\'b\\\\c\\x41\\u0628"), "a'b\\cAب");
  assert.equal(unescapeJsLiteral("bad\\x4"), null);
  assert.equal(unescapeJsLiteral("end\\"), null);
});

test("قائمتي في نتفليكس: الصفُّ برقم تتبّعه بأيِّ لغة، وسنةُ المسلسل سنةُ صدوره", () => {
  const page = parseNetflixMyListCache(cache("قائمتي", 273982100));
  assert.ok(page);
  assert.equal(page.found, true);
  assert.deepEqual(page.entries.map((e) => e.videoId), [80021955, 81458416]);
  assert.deepEqual(buildNetflixMyList(page, titles), {
    items: [
      { kind: "show", title: "Better Call Saul", year: 2015, id: "80021955", yearSoft: true },
      { kind: "movie", title: "Glass Onion: A Knives Out Mystery", year: 2022, id: "81458416" },
    ],
    more: false,
  });
  /* عملٌ في الصفّ بلا اسمٍ إنجليزيّ ⇒ القراءةُ ناقصة */
  assert.equal(buildNetflixMyList(page, new Map([...titles].filter(([id]) => id !== 81458416))).more, true);
});

test("قائمتي في نتفليكس: الاسمُ يكفي حين يتغيّر رقمُ التتبّع، والمزيدُ يُقال", () => {
  const page = parseNetflixMyListCache(cache("My List", 1, true));
  assert.ok(page);
  assert.equal(page.found, true);
  assert.equal(page.more, true);
  assert.equal(page.entries.length, 2);
});

test("قائمتي في نتفليكس: صفٌّ لم يُعرف ⇒ لا يدخل إلّا ما أكّدته نتفليكس", () => {
  const page = parseNetflixMyListCache(cache("Something else", 5));
  assert.ok(page);
  assert.equal(page.found, false);
  assert.equal(page.more, true);
  assert.equal(page.entries.length, 3);
  const out = buildNetflixMyList(page, titles);
  assert.deepEqual(out.items.map((i) => i.title), ["Better Call Saul", "Glass Onion: A Knives Out Mystery"]);
  /* صفٌّ لم يُعرف بعينه ⇒ لا يُخرج بقراءته شيء */
  assert.equal(out.more, true);
});

test("قائمتي في نتفليكس: كاشٌ معطوب أو بلا صفوف ⇒ null", () => {
  assert.equal(parseNetflixMyListCache("{not json"), null);
  assert.equal(parseNetflixMyListCache(JSON.stringify({ data: { ROOT_QUERY: {} } })), null);
  assert.equal(parseNetflixMyListCache("x\\"), null);
});

test("طلبُ الأعمال يرسل الشكلين، والردُّ القديمُ يُقرأ أيضاً", () => {
  const b = titlesRequest("q", [1, 2]);
  assert.deepEqual(b.variables, { ids: ["1", "2"], videoIds: [1, 2] });
  const old = parseNetflixTitles({ data: { videos: [{ __typename: "Movie", videoId: 7, title: "X", latestYear: 2001 }] } });
  assert.deepEqual(old.get(7), { kind: "movie", title: "X", latestYear: 2001, inList: null });
});

test("صفُّ الاستيراد ومفتاحُ «ما أُضيف»", () => {
  assert.deepEqual(myListRecord({ kind: "show", title: " Dark ", year: 2017 }), { kind: "show-watchlist", show: "Dark", year: 2017 });
  assert.deepEqual(myListRecord({ kind: "movie", title: "Heat", year: 3000 }), { kind: "movie-watchlist", name: "Heat" });
  assert.equal(myListRecord({ kind: "movie", title: "  " }), null);
  assert.equal(myListKey("netflix", { kind: "movie", title: "Heat", id: "9" }), "netflix:movie:id:9");
  assert.equal(myListKey("osn", { kind: "show", title: "Succession" }), "osn:show:succession");
  const d = dedupeMyList("osn", [{ kind: "show", title: "A" }, { kind: "show", title: "a" }, { kind: "movie", title: "A" }, { kind: "show", title: "" }]);
  assert.equal(d.items.length, 2);
  assert.equal(d.cut, false);
  assert.equal(dedupeMyList("osn", [{ kind: "show", title: "A" }, { kind: "show", title: "B" }], 1).cut, true);
});

test("قائمتي في OSN+: الشكلان، والمحذوفُ يُترك، والأسماءُ من مساري المسلسلات والأفلام", async () => {
  const { buildOsnMyList, parseOsnMyList, parseSeries, parseMovies } = await import("./osn.ts");
  const ids = parseOsnMyList({
    items: [
      { profileId: "1", content: { series: { contentId: "1170" } }, isDeleted: false },
      { content: { movie: { contentId: "88" } }, isDeleted: false },
      { content: { seriesContentId: { value: "1170" } }, isDeleted: false },
      { content: { movie: { contentId: "9" } }, isDeleted: true },
      { content: {} },
    ],
  });
  assert.deepEqual(ids, [
    { kind: "show", id: "1170" },
    { kind: "movie", id: "88" },
  ]);
  const series = parseSeries({ series: { a: { contentId: 1170, title: { en: "Succession", ar: "ساكسيشن" }, year: 2023, seasons: [{ contentId: 1, seasonNumber: 1, year: 2018 }] } } });
  const movies = parseMovies({ movies: {} });
  /* الفيلمُ ٨٨ لم يُعرف اسمُه ⇒ القراءةُ ناقصة */
  assert.deepEqual(buildOsnMyList(ids ?? [], series, movies), { items: [{ kind: "show", title: "Succession", year: 2018, id: "1170" }], more: true });
  /* لم يُقَس حدُّ الصفحة ⇒ ناقصةٌ دائماً (لا يُخرج بها شيء) */
  assert.deepEqual(buildOsnMyList([{ kind: "show", id: "1170" }], series, movies).more, true);
  assert.equal(parseOsnMyList(null), null);
  assert.equal(parseOsnMyList({ list: [] }), null);
  assert.deepEqual(parseOsnMyList({ items: [] }), []);
});

test("قائمةُ برايم: النوعان، وسنةُ المسلسل لا تُرسل (سنةُ موسمه)، والمزيدُ من العدد", async () => {
  const { parsePrimeWatchlist } = await import("./prime.ts");
  /* بشكلها المقيس ٨ ديسمبر (Last Meal · Reacher) */
  const r = parsePrimeWatchlist({
    items: [
      { t: "Last Meal", k: "Movie", y: "2026", p: "/detail/0RVZ5BB59II9EN7V6QRW4PJY0G?ref_=x" },
      { t: "Reacher", k: "TV Show", y: "2023", p: "/detail/0PW27PB7O60V7NZOIXFYF68ZG8" },
      { t: "Some Match", k: "Event", y: "2026", p: "/detail/X1" },
      { t: "", k: "Movie" },
    ],
    total: 4,
    ok: true,
  });
  assert.ok(r);
  assert.deepEqual(r.items, [
    { kind: "movie", title: "Last Meal", year: 2026, id: "/detail/0RVZ5BB59II9EN7V6QRW4PJY0G" },
    { kind: "show", title: "Reacher", year: null, id: "/detail/0PW27PB7O60V7NZOIXFYF68ZG8" },
  ]);
  /* بطاقةٌ بلا اسم ⇒ ناقصة */
  assert.equal(r.more, true);
  assert.equal(parsePrimeWatchlist({ items: [], total: 30, ok: true })?.more, true);
  assert.deepEqual(parsePrimeWatchlist({ items: [], total: 0, ok: true }), { items: [], more: false });
  assert.equal(parsePrimeWatchlist({ items: [], total: 0 }), null);
  assert.equal(parsePrimeWatchlist(null), null);
  /* بادئةُ اللغة لا تغيّر المعرّف */
  assert.equal(parsePrimeWatchlist({ items: [{ t: "X", k: "Movie", y: "2020", p: "/-/en/detail/ABC?x=1" }], total: 1, ok: true })?.items[0].id, "/detail/ABC");
});

test("قائمةُ Disney+: المعرّفاتُ وحدها، والاسمُ من صفحة العمل أو ممّا عُرف، والناقصُ يُقال", async () => {
  const { buildDisMyList, parseDisWatchlist } = await import("./disney.ts");
  const A = "f1c31566-ec05-4d30-b23f-3177442233f4";
  const B = "319bcc7d-be84-4b00-8548-9e2ec0ae017b";
  const C = "0818ff05-d4fd-4419-92ed-4f907f09bacb";
  const list = parseDisWatchlist({ kind: "watchlist", ids: [A, B, C, A, "nope"], total: 3 });
  assert.deepEqual(list, { ids: [A, B, C], total: 3 });
  assert.equal(parseDisWatchlist({ kind: "home" }), null);
  const ent = (id: string, series: boolean, titleAr: string, titleEn: string | null, year: number) => ({
    id, type: series ? ("series" as const) : ("movie" as const), titleAr, titleEn, year, featured: null, featuredProgress: null, option: null, seasons: [], episodes: [],
  });
  const entities = new Map([[B, ent(B, false, "زوتروبوليس", "Zootropolis", 2016)]]);
  const known = [{ kind: "show" as const, title: "Percy Jackson and the Olympians", year: 2023, id: A }];
  const r = buildDisMyList(list as { ids: string[]; total: number | null }, known, entities);
  assert.deepEqual(r.items, [
    { kind: "show", title: "Percy Jackson and the Olympians", year: 2023, id: A },
    { kind: "movie", title: "Zootropolis", year: 2016, id: B, alt: "زوتروبوليس" },
  ]);
  assert.deepEqual(r.missing, [C]);
  assert.equal(r.more, true);
  assert.equal(buildDisMyList({ ids: [A], total: 1 }, known, entities).more, false);
  assert.equal(buildDisMyList({ ids: [A], total: null }, known, entities).more, true);
  assert.equal(buildDisMyList({ ids: [A, B], total: 1 }, known, entities).more, true);
  assert.deepEqual(parseDisWatchlist({ kind: "watchlist", ids: [], total: 0 }), { ids: [], total: 0 });
});

test("المطابقة: الاسمُ الآخرُ في المحاولة الثانية وبلا سنة", async () => {
  const { myListResolve } = await import("./mylist.ts");
  const it = { kind: "movie" as const, title: "Zootropolis", year: 2016, alt: "زوتروبوليس" };
  assert.deepEqual(myListResolve(it, 0), { kind: "name-movie", name: "Zootropolis", year: 2016, ev: { strict: true } });
  assert.deepEqual(myListResolve(it, 1), { kind: "name-movie", name: "زوتروبوليس", ev: { strict: true } });
  assert.deepEqual(myListResolve({ kind: "show", title: "Dark" }, 1), { kind: "name-tv", name: "Dark", ev: { strict: true } });
});

test("الغياب: قراءتان متتاليتان، والعودةُ تصفّر، ومنصّةٌ أخرى تحجز العمل", async () => {
  const { myListGone } = await import("./mylist.ts");
  const owned = {
    "netflix:show:id:1": { p: "netflix", t: 10, m: "tv" as const },
    "netflix:movie:id:2": { p: "netflix", t: 20, m: "movie" as const },
    "osn:show:id:9": { p: "osn", t: 10, m: "tv" as const, gone: 0 },
    "netflix:movie:id:3": { p: "netflix", t: 30, m: "movie" as const },
  };
  /* القراءةُ الأولى بلا الثلاثة الأولى من نتفليكس: لا يخرج شيء */
  const one = myListGone(owned, "netflix", new Set(["netflix:movie:id:3"]));
  assert.deepEqual(one.remove, []);
  assert.equal(one.owned["netflix:show:id:1"].gone, 1);
  assert.equal(one.owned["netflix:movie:id:3"].gone, 0);
  assert.equal(one.owned["osn:show:id:9"].gone, 0);
  /* الثانية: الفيلمُ ٢ يخرج؛ والمسلسلُ ١ محجوزٌ بـOSN+ فينتهي حسابُه في نتفليكس ولا يخرج */
  const two = myListGone(one.owned, "netflix", new Set(["netflix:movie:id:3"]));
  assert.deepEqual(two.remove, ["netflix:movie:id:2"]);
  assert.equal("netflix:show:id:1" in two.owned, false);
  assert.ok(two.owned["osn:show:id:9"]);
  /* عاد قبل القراءة الثانية ⇒ يُصفَّر */
  const back = myListGone(one.owned, "netflix", new Set(["netflix:movie:id:2", "netflix:movie:id:3"]));
  assert.equal(back.owned["netflix:movie:id:2"].gone, 0);
  assert.deepEqual(back.remove, []);
});

test("قائمةُ شاهد: المعرّفاتُ تقول التمام، والأسماءُ من الصفحات، والفارغةُ صريحة", async () => {
  const { buildShahidMyList, parseShahidMyListIds, parseShahidMyListPage, shahidMyListQuery } = await import("./shahid.ts");
  /* بشكلها المقيس ٨ ديسمبر (شرهة العوجا · المتهمة) */
  const ids = parseShahidMyListIds({ ids: [49924330663552, 940612, 940612], liveStreamIds: [], responseCode: 200, success: true });
  assert.deepEqual(ids, ["49924330663552", "940612"]);
  assert.deepEqual(parseShahidMyListIds({ ids: [], success: true }), []);
  assert.equal(parseShahidMyListIds({ faults: [{ code: 5009 }], responseCode: 404 }), null);
  const page = parseShahidMyListPage({
    editorialItems: [
      { item: { id: 49924330663552, title: "شرهة العوجا", productType: "MOVIE", productionDate: "2026-12-06T00:00:00+0000" } },
      { item: { id: 940612, title: "المتهمة", productType: "SHOW", productSubType: "SERIES", productionDate: "2021-01-01T00:00:00+0000" } },
      { item: { id: 5, title: "بث", productType: "LIVESTREAM" } },
    ],
    count: 2,
    hasMore: false,
  });
  assert.equal(page.more, false);
  assert.deepEqual(buildShahidMyList(ids ?? [], page.items), {
    items: [
      { kind: "movie", title: "شرهة العوجا", year: 2026, id: "49924330663552" },
      { kind: "show", title: "المتهمة", year: 2021, id: "940612" },
    ],
    more: false,
  });
  /* معرّفٌ بلا اسم ⇒ ناقصة */
  assert.equal(buildShahidMyList(["1", "940612"], page.items).more, true);
  assert.match(decodeURIComponent(shahidMyListQuery(2)), /"pageNumber":2,"pageSize":30,"type":"personalized","subtype":"MyList"/);
});

test("T869: My List asks the server to decide by evidence, with the platform's cast and language", async () => {
  const { myListResolve } = await import("./mylist.ts");
  assert.deepEqual(myListResolve({ kind: "show", title: "The Office (U.S.)", year: 2012, cast: ["Steve Carell", " ", "John Krasinski"] }, 0), {
    kind: "name-tv",
    name: "The Office (U.S.)",
    year: 2012,
    ev: { strict: true, cast: ["Steve Carell", "John Krasinski"] },
  });
  assert.deepEqual(myListResolve({ kind: "show", title: "Hob Aswad", lang: "AR" }, 0), { kind: "name-tv", name: "Hob Aswad", ev: { strict: true, lang: "ar" } });
});

test("T869: a Netflix show's first-season year is soft — it can exclude but never pick alone", async () => {
  const { myListResolve } = await import("./mylist.ts");
  assert.deepEqual(myListResolve({ kind: "show", title: "SpongeBob SquarePants", year: 2011, yearSoft: true }, 0), {
    kind: "name-tv",
    name: "SpongeBob SquarePants",
    year: 2011,
    ev: { strict: true, yearSoft: true },
  });
  /* بلا سنة لا معنى لليونة */
  assert.deepEqual(myListResolve({ kind: "show", title: "Dark", yearSoft: true }, 0), { kind: "name-tv", name: "Dark", ev: { strict: true } });
});
