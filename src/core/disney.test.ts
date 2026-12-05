import { test } from "node:test";
import assert from "node:assert/strict";
import { arabicRetry, buildDisRecords, PENDING_ASK, disEntitiesToRead, disFarthest, disShape, parseDisEntity, parseDisHome, parseInternalTitle, seasonEpisodeOf, type DisEntity } from "./disney.ts";

/* الأشكالُ كما قيست في حساب أحمد ٣٠ نوفمبر (الفحص S0) — المعرّفاتُ معرّفاتُ أعمالٍ في Disney+، لا حسابات */
const PERCY = "f1c31566-ec05-4d30-b23f-3177442233f4";
const MOANA = "e8896bfa-1052-41f7-ae2e-00255d77cf05";
const MOANA2 = "a21ee2fc-421e-4839-bfcc-0bf2ba815875";
const E3 = "7a078c8a-2a03-4171-a647-a4f5ed12e738";
const NOW = Date.UTC(2026, 10, 30, 4);

const homeRaw = {
  hasCw: true,
  hasRewatch: true,
  cw: [
    { playId: E3, title: "بيرسي جاكسون والأولمبيون", episodeTitle: "الموسم 1: الحلقة 3 نزور المركز التجاري لبيع أقزام الحديقة", progress: 3, ids: [E3, "91353e18-6e4a-4e40-a462-70fe6182316d", "a83e099b-c2a7-44e6-bb2e-4f2b3442128b", PERCY] },
    { playId: E3, title: "مكرّر", progress: 3, ids: [] },
  ],
  rewatch: [MOANA2, MOANA, "not-a-uuid"],
};
const percyRaw = {
  id: PERCY,
  title: "بيرسي جاكسون والأولمبيون",
  internalTitle: "Percy Jackson and the Olympians - s1e3 - mediaId:9d8ea187-77f3-469c-94a8-c1d92d6343ba",
  year: "2023",
  option: "resume",
  progress: 3,
  series: true,
  seasons: [
    { n: 1, count: 8 },
    { n: 2, count: 8 },
    { n: 3, count: 4 },
  ],
  episodes: [
    { id: "2b82cc04-0892-4263-ba36-b7ba443f0ef3", s: "1", e: "1", progress: 100 },
    { id: "1f2bae6c-5150-4a52-a4d3-16e29663e73b", s: "1", e: "2", progress: 100 },
    { id: E3, s: "1", e: "3", progress: 3 },
    { id: "34142eeb-b7ff-4647-8723-112113215bf3", s: "1", e: "4", progress: null },
  ],
};
const movieRaw = (id: string, title: string, en: string, year: string) => ({ id, title, internalTitle: `${en} - movie - mediaId:24014d00-0d51-47a2-a0bd-000000000000`, year, option: "from_beginning", progress: null, seasons: [], episodes: [] });

const entities = () =>
  new Map<string, DisEntity>(
    [parseDisEntity(percyRaw), parseDisEntity(movieRaw(MOANA, "موانا", "Moana", "2016")), parseDisEntity(movieRaw(MOANA2, "موانا ٢", "Moana 2", "2024"))]
      .filter((x): x is DisEntity => !!x)
      .map((x) => [x.id, x]),
  );

test("internal titles: movie and episode in English", () => {
  assert.deepEqual(parseInternalTitle("Moana 2 - movie - mediaId:24014d00"), { name: "Moana 2", kind: "movie", s: null, e: null });
  assert.deepEqual(parseInternalTitle("Percy Jackson and the Olympians - s1e3 - mediaId:x"), { name: "Percy Jackson and the Olympians", kind: "episode", s: 1, e: 3 });
  /* اسمٌ فيه « - » نفسُها */
  assert.equal(parseInternalTitle("Star Wars - Andor - s2e1 - mediaId:x")?.name, "Star Wars - Andor");
  assert.equal(parseInternalTitle("Trailer"), null);
});

test("season/episode from the continue-watching line in Arabic and English", () => {
  assert.deepEqual(seasonEpisodeOf("الموسم 1: الحلقة 3 نزور المركز"), { s: 1, e: 3 });
  assert.deepEqual(seasonEpisodeOf("Season 2 Episode 10"), { s: 2, e: 10 });
  assert.deepEqual(seasonEpisodeOf("S3:E4 Title"), { s: 3, e: 4 });
  assert.equal(seasonEpisodeOf(null), null);
});

test("home: duplicates and bad ids dropped; continue watching read first, new rewatch next, known shows last", () => {
  const h = parseDisHome(homeRaw);
  assert.ok(h);
  assert.equal(h.cw.length, 1);
  assert.deepEqual(h.cw[0].episode, { s: 1, e: 3 });
  assert.equal(h.cw[0].ids.includes(E3), false);
  assert.deepEqual(h.rewatch, [MOANA2, MOANA]);
  assert.deepEqual(disEntitiesToRead(h, ["old-show"]), [PERCY, MOANA2, MOANA, "old-show"]);
  /* ما حُسم من «إعادة مشاهدة» لا يُعاد */
  assert.deepEqual(disEntitiesToRead(h, [], 20, new Set([MOANA])), [PERCY, MOANA2]);
});

test("farthest episode: from the tiles, from the featured one, and across a season", () => {
  const p = parseDisEntity(percyRaw);
  assert.ok(p);
  assert.equal(p.type, "series");
  assert.equal(p.titleEn, "Percy Jackson and the Olympians");
  assert.deepEqual(disFarthest(p), { s: 1, e: 2 });
  /* المعروضة الحلقةُ الأولى من الموسم الثاني ولم تُبدأ ⇐ آخرُ حلقةٍ في الأوّل بعدده */
  assert.deepEqual(disFarthest({ ...p, featured: { s: 2, e: 1 }, featuredProgress: null, option: "continue", episodes: [] }), { s: 1, e: 8 });
  /* المعروضةُ بلغت ٩٠٪ ⇐ هي */
  assert.deepEqual(disFarthest({ ...p, featured: { s: 1, e: 5 }, featuredProgress: 95, episodes: [] }), { s: 1, e: 5 });
  /* لم يبدأ المسلسل: الأولى معروضةٌ بلا نسبة ⇐ لا شيء */
  assert.equal(disFarthest({ ...p, featured: { s: 1, e: 1 }, featuredProgress: null, option: "play", episodes: [] }), null);
});

test("first import: the farthest episode, the finished movies in English with year, the Arabic names for a retry", () => {
  const h = parseDisHome(homeRaw);
  assert.ok(h);
  const b = buildDisRecords(h, entities(), { after: null, now: NOW });
  assert.deepEqual(
    b.records.map((r) => (r.kind === "ep-name" ? `ep:${r.show}:${r.s}:${r.e}:${r.year}` : r.kind === "movie-name" ? `mv:${r.name}:${r.year}` : "")),
    ["ep:Percy Jackson and the Olympians:1:2:2023", "mv:Moana:2016", "mv:Moana 2:2024"],
  );
  assert.equal(b.arabic["Moana 2"], "موانا ٢");
  /* E3 بثلاثةٍ في المئة ليس «بدأته» (التشغيلُ التلقائيّ) */
  assert.equal(b.partial.length, 0);
  assert.deepEqual(b.shows, [PERCY]);
  assert.deepEqual(b.next.far[PERCY], [1, 2]);
  assert.deepEqual(b.next.rewatch, [MOANA2, MOANA]);
  assert.deepEqual(arabicRetry(b.records, ["Moana 2"], b.arabic).map((r) => r.kind === "movie-name" && r.name), ["موانا ٢"]);
});

test("linked without import: snapshot only; later sync: only what moved forward or newly finished", () => {
  const h = parseDisHome(homeRaw);
  assert.ok(h);
  const base = buildDisRecords(h, entities(), { after: NOW - 1000, prev: null, now: NOW });
  assert.equal(base.records.length, 0);
  /* لا جديد ⇐ لا شيء */
  assert.equal(buildDisRecords(h, entities(), { after: NOW - 1000, prev: base.next, now: NOW }).records.length, 0);
  /* تقدّمت الحلقة ⇐ أبعدُها وحدَها */
  const moved = entities();
  const p = moved.get(PERCY);
  assert.ok(p);
  moved.set(PERCY, { ...p, episodes: p.episodes.map((e) => (e.e === 3 ? { ...e, progress: 100 } : e)) });
  const next = buildDisRecords(h, moved, { after: NOW - 1000, prev: base.next, now: NOW });
  assert.deepEqual(next.records.map((r) => r.kind === "ep-name" && r.e), [3]);
  /* رجع المسلسلُ إلى أوّله (إعادةُ مشاهدة) ⇐ لا شيء، وأبعدُ حلقةٍ لا تنقص */
  const back = buildDisRecords(h, entities(), { after: NOW - 1000, prev: next.next, now: NOW });
  assert.equal(back.records.length, 0);
  assert.deepEqual(back.next.far[PERCY], [1, 3]);
  /* فيلمٌ ظهر جديداً في «إعادة مشاهدة» */
  const luck = "22222222-3333-4444-8555-666666666666";
  const h2 = parseDisHome({ ...homeRaw, rewatch: [luck, MOANA2, MOANA] });
  assert.ok(h2);
  const withLuck = entities();
  const lk = parseDisEntity(movieRaw(luck, "لاك", "Luck", "2022"));
  assert.ok(lk);
  withLuck.set(luck, lk);
  assert.deepEqual(buildDisRecords(h2, withLuck, { after: NOW - 1000, prev: base.next, now: NOW }).records.map((r) => r.kind === "movie-name" && r.name), ["Luck"]);
});

test("T771: a new rewatch movie whose page failed is kept new until its page reads («المتدرب»)", () => {
  const h = parseDisHome(homeRaw);
  assert.ok(h);
  const base = buildDisRecords(h, entities(), { after: NOW - 1000, prev: null, now: NOW });
  const amateur = "33333333-4444-4555-8666-777777777777";
  const h2 = parseDisHome({ ...homeRaw, rewatch: [amateur, MOANA2, MOANA] });
  assert.ok(h2);
  /* المزامنةُ الأولى بعد المشاهدة: لم تُقرأ صفحتُه ⇐ لا شيء، ويبقى معلّقاً */
  const miss1 = buildDisRecords(h2, entities(), { after: NOW - 1000, prev: base.next, now: NOW });
  assert.equal(miss1.records.length, 0);
  assert.equal(miss1.ask.length, 0);
  assert.deepEqual(miss1.next.pending, { [amateur]: 1 });
  assert.ok(miss1.next.rewatch?.includes(amateur));
  /* التالية قرأت صفحتَه ⇐ يُسجَّل رغم أنّه صار في اللقطة السابقة */
  const withIt = entities();
  const en = parseDisEntity(movieRaw(amateur, "المتدرب", "The Amateur", "2025"));
  assert.ok(en);
  withIt.set(amateur, en);
  const ok = buildDisRecords(h2, withIt, { after: NOW - 1000, prev: miss1.next, now: NOW });
  assert.deepEqual(ok.records.map((r) => r.kind === "movie-name" && r.name), ["The Amateur"]);
  assert.deepEqual(ok.next.pending, {});
  assert.ok(ok.next.done.includes(amateur));
  /* لا يُسجَّل مرّةً ثانية */
  assert.equal(buildDisRecords(h2, withIt, { after: NOW - 1000, prev: ok.next, now: NOW }).records.length, 0);
});

test("T771: after three syncs without its page, the movie is asked once by its tile title; without a title it waits", () => {
  const h = parseDisHome(homeRaw);
  assert.ok(h);
  const base = buildDisRecords(h, entities(), { after: NOW - 1000, prev: null, now: NOW });
  const amateur = "33333333-4444-4555-8666-777777777777";
  const titled = parseDisHome({ ...homeRaw, rewatch: [amateur, MOANA2, MOANA], rewatchTitles: { [amateur]: "The Amateur", [MOANA]: "Moana" } });
  const bare = parseDisHome({ ...homeRaw, rewatch: [amateur, MOANA2, MOANA] });
  assert.ok(titled && bare);
  assert.deepEqual(titled.rewatchTitles, { [amateur]: "The Amateur", [MOANA]: "Moana" });
  let prev = base.next;
  for (let i = 1; i < PENDING_ASK; i++) {
    const b = buildDisRecords(titled, entities(), { after: NOW - 1000, prev, now: NOW });
    assert.equal(b.ask.length, 0);
    assert.equal(b.next.pending?.[amateur], i);
    prev = b.next;
  }
  /* بلا اسمٍ للبطاقة: يبقى معلّقاً لا يُسأل */
  const noName = buildDisRecords(bare, entities(), { after: NOW - 1000, prev, now: NOW });
  assert.equal(noName.ask.length, 0);
  assert.equal(noName.next.pending?.[amateur], PENDING_ASK);
  /* باسمه: يُسأل مرّةً، لا يُكتب، ثمّ لا يعود */
  const asked = buildDisRecords(titled, entities(), { after: NOW - 1000, prev, now: NOW });
  assert.equal(asked.records.length, 0);
  assert.deepEqual(asked.ask.map((r) => r.kind === "movie-name" && r.name), ["The Amateur"]);
  assert.deepEqual(asked.next.pending, {});
  assert.equal(buildDisRecords(titled, entities(), { after: NOW - 1000, prev: asked.next, now: NOW }).ask.length, 0);
  /* صفٌّ لم يُرسم لا يمحو ما ينتظر */
  const noRow = parseDisHome({ ...homeRaw, hasRewatch: false, rewatch: [] });
  assert.ok(noRow);
  assert.deepEqual(buildDisRecords(noRow, entities(), { after: NOW - 1000, prev, now: NOW }).next.pending, prev.pending);
});

test("a show read for the first time on a later sync: recorded only when it is being watched now", () => {
  const h = parseDisHome({ hasCw: true, hasRewatch: true, cw: [], rewatch: [] });
  assert.ok(h);
  const prev = { far: {}, rewatch: [], done: [], cwMovies: [] };
  /* قُرئ لأنّه معروفٌ أو فائضٌ سابق، وليس في «متابعة المشاهدة» ⇐ لقطةٌ بلا تسجيل */
  const old = buildDisRecords(h, entities(), { after: NOW - 1000, prev, now: NOW });
  assert.equal(old.records.length, 0);
  assert.deepEqual(old.next.far[PERCY], [1, 2]);
  /* في «متابعة المشاهدة» الآن ⇐ يُسجَّل */
  const live = parseDisHome(homeRaw);
  assert.ok(live);
  assert.deepEqual(buildDisRecords(live, entities(), { after: NOW - 1000, prev, now: NOW }).records.filter((r) => r.kind === "ep-name").length, 1);
});

test("a movie that left continue watching without reaching rewatch is asked, never written", () => {
  const h = parseDisHome({ hasCw: true, hasRewatch: true, cw: [], rewatch: [] });
  assert.ok(h);
  const gone = "11111111-2222-4333-8444-555555555555";
  const prev = { far: {}, rewatch: [], done: [], cwMovies: [{ playId: gone, title: "Luck", ids: [] }] };
  const b = buildDisRecords(h, new Map(), { after: NOW - 1000, prev, now: NOW });
  assert.equal(b.records.length, 0);
  assert.deepEqual(b.ask.map((r) => r.kind === "movie-name" && r.name), ["Luck"]);
  /* سُئل مرّةً ⇐ لا يُسأل ثانية */
  assert.equal(buildDisRecords(h, new Map(), { after: NOW - 1000, prev: { ...b.next, cwMovies: prev.cwMovies }, now: NOW }).ask.length, 0);
  /* صفٌّ لم يُقرأ ليس دليلَ غياب — ولا تُمحى لقطةُ أفلامه */
  const noRow = parseDisHome({ hasCw: true, hasRewatch: false, cw: [], rewatch: [] });
  assert.ok(noRow);
  const nb = buildDisRecords(noRow, new Map(), { after: NOW - 1000, prev, now: NOW });
  assert.equal(nb.ask.length, 0);
  const noCw = parseDisHome({ hasCw: false, hasRewatch: true, cw: [], rewatch: [] });
  assert.ok(noCw);
  assert.deepEqual(buildDisRecords(noCw, new Map(), { after: NOW - 1000, prev, now: NOW }).next.cwMovies, prev.cwMovies);
});

test("partial and shape", () => {
  const h = parseDisHome({ hasCw: true, hasRewatch: true, cw: [{ playId: E3, title: "Show", episodeTitle: "S1:E3", progress: 40, ids: [PERCY] }], rewatch: [] });
  assert.ok(h);
  const b = buildDisRecords(h, entities(), { now: NOW });
  assert.equal(b.partial[0]?.share, 0.4);
  assert.equal(b.partial[0]?.show, "Percy Jackson and the Olympians");
  assert.equal(disShape(h, entities()), "c1r0s1m2e3");
});

test("T771: a pending id is read before the rest of the rewatch row", () => {
  const late = "44444444-5555-4666-8777-888888888888";
  const h = parseDisHome({ hasCw: true, hasRewatch: true, cw: [], rewatch: [MOANA2, MOANA, late] });
  assert.ok(h);
  assert.deepEqual(disEntitiesToRead(h, [], 2, new Set(), [late]), [late, MOANA2]);
  assert.deepEqual(disEntitiesToRead(h, [], 2, new Set(), []), [MOANA2, MOANA]);
});
