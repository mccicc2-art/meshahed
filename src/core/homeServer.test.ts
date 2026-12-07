import { test } from "node:test";
import assert from "node:assert/strict";
import { HOME_SERVER_TOKEN_RE, JELLYFIN_TEMPLATE, KODI_TOKEN_RE, parseHomeEvent } from "./homeServer.ts";

/* Plex — شكلُ `payload` في Webhooks (Plex Pass): حلقةٌ بلغت ٩٠٪ */
const PLEX_EPISODE = {
  event: "media.scrobble",
  user: true,
  Account: { id: 1, title: "me" },
  Metadata: {
    type: "episode",
    title: "Ozymandias",
    grandparentTitle: "Breaking Bad",
    parentIndex: 5,
    index: 14,
    guid: "plex://episode/5d9c0",
    Guid: [{ id: "imdb://tt2301451" }, { id: "tmdb://62161" }, { id: "tvdb://4639411" }],
  },
};

test("Plex: حلقةٌ انتهت — معرّفاتُ الحلقة واسمُ المسلسل وموسمُها", () => {
  assert.deepEqual(parseHomeEvent(PLEX_EPISODE), {
    server: "plex",
    kind: "episode",
    finished: true,
    title: "Breaking Bad",
    year: undefined,
    ids: { imdb: "tt2301451", tmdb: 62161, tvdb: 4639411 },
    season: 5,
    episode: 14,
  });
});

test("Plex: التشغيلُ والإيقافُ المؤقّت ليسا انتهاءً، والموسيقى ليست لنا", () => {
  assert.equal(parseHomeEvent({ ...PLEX_EPISODE, event: "media.play" })?.finished, false);
  assert.equal(parseHomeEvent({ ...PLEX_EPISODE, event: "media.pause" })?.finished, false);
  assert.equal(parseHomeEvent({ event: "media.scrobble", Metadata: { type: "track", title: "Song" } }), null);
});

test("Plex: فيلمٌ بسنته ورقمه في TMDB", () => {
  const ev = parseHomeEvent({ event: "media.scrobble", Metadata: { type: "movie", title: "Heat", year: 1995, Guid: [{ id: "tmdb://949" }, { id: "imdb://tt0113277" }] } });
  assert.deepEqual(ev, { server: "plex", kind: "movie", finished: true, title: "Heat", year: 1995, ids: { tmdb: 949, imdb: "tt0113277" }, season: undefined, episode: undefined });
});

test("Jellyfin: قالبُنا بعد أن تملأه الإضافة — والانتهاءُ يحتاج «اكتمل»", () => {
  const filled = JELLYFIN_TEMPLATE.replace("{{NotificationType}}", "PlaybackStop")
    .replace("{{PlayedToCompletion}}", "True")
    .replace("{{ItemType}}", "Episode")
    .replace("{{Name}}", "Pilot")
    .replace("{{SeriesName}}", "Dark")
    .replace("{{Year}}", "2017")
    .replace("{{SeasonNumber}}", "1")
    .replace("{{EpisodeNumber}}", "1")
    .replace("{{Provider_tmdb}}", "")
    .replace("{{Provider_imdb}}", "tt5737862")
    .replace("{{Provider_tvdb}}", "6219893");
  const ev = parseHomeEvent(JSON.parse(filled));
  assert.deepEqual(ev, { server: "jellyfin", kind: "episode", finished: true, title: "Dark", year: undefined, ids: { tmdb: undefined, imdb: "tt5737862", tvdb: 6219893 }, season: 1, episode: 1 });
  assert.equal(parseHomeEvent(JSON.parse(filled.replace('"True"', '"False"')))?.finished, false);
});

test("Jellyfin: قالبٌ كتبه صاحبه بأسماء المتغيّرات نفسِها", () => {
  const ev = parseHomeEvent({ NotificationType: "PlaybackStop", PlayedToCompletion: true, ItemType: "Movie", Name: "Arrival", Year: 2016, Provider_tmdb: "329865" });
  assert.equal(ev?.kind, "movie");
  assert.equal(ev?.finished, true);
  assert.deepEqual(ev?.ids, { tmdb: 329865, imdb: undefined, tvdb: undefined });
});

test("Emby: playback.stop مكتملاً، وitem.markplayed، وما لم يكتمل", () => {
  const base = {
    Event: "playback.stop",
    Item: { Type: "Episode", Name: "Pilot", SeriesName: "Severance", ParentIndexNumber: 1, IndexNumber: 1, ProviderIds: { Imdb: "tt11280740", Tvdb: "7801806" } },
    PlaybackInfo: { PlayedToCompletion: true },
  };
  assert.deepEqual(parseHomeEvent(base), { server: "emby", kind: "episode", finished: true, title: "Severance", year: undefined, ids: { tmdb: undefined, imdb: "tt11280740", tvdb: 7801806 }, season: 1, episode: 1 });
  assert.equal(parseHomeEvent({ ...base, PlaybackInfo: { PlayedToCompletion: false } })?.finished, false);
  assert.equal(parseHomeEvent({ ...base, Event: "item.markplayed", PlaybackInfo: undefined })?.finished, true);
});

/* 🆕 هجرة ٢٣٦ — جسمُ إضافتنا `service.loopz` كما ترسله: حلقةٌ من المكتبة بمعرّفات المسلسل */
test("Kodi: حلقةٌ من المكتبة — معرّفاتُ الحلقة ومعرّفاتُ المسلسل", () => {
  const ev = parseHomeEvent({
    server: "kodi",
    event: "finished",
    type: "episode",
    title: "Breaking Bad",
    season: 5,
    episode: 14,
    ids: { tmdb: 62161, imdb: "tt2301451" },
    show: { tmdb: 1396, tvdb: 81189, imdb: "tt0903747" },
  });
  assert.deepEqual(ev, {
    server: "kodi",
    kind: "episode",
    finished: true,
    title: "Breaking Bad",
    year: undefined,
    ids: { tmdb: 62161, imdb: "tt2301451", tvdb: undefined },
    series: { tmdb: 1396, imdb: "tt0903747", tvdb: 81189 },
    season: 5,
    episode: 14,
  });
});

test("Kodi: فيلمٌ من إضافة بثّ، وما ليس «انتهى» وما ليس حلقةً أو فيلماً", () => {
  const ev = parseHomeEvent({ server: "kodi", event: "finished", type: "movie", title: "Heat", year: 1995, ids: { tmdb: 949 } });
  assert.deepEqual(ev, { server: "kodi", kind: "movie", finished: true, title: "Heat", year: 1995, ids: { tmdb: 949, imdb: undefined, tvdb: undefined }, series: undefined, season: undefined, episode: undefined });
  assert.equal(parseHomeEvent({ server: "kodi", event: "started", type: "movie", title: "Heat" })?.finished, false);
  assert.equal(parseHomeEvent({ server: "kodi", event: "finished", type: "song", title: "x" }), null);
  /* جسمٌ يقول «kodi» لا يُقرأ بشكل Jellyfin ولو حمل أسماءَه */
  assert.equal(parseHomeEvent({ server: "kodi", NotificationType: "PlaybackStop", ItemType: "Movie", Name: "x" }), null);
});

test("ما ليس لنا: لا شيء", () => {
  assert.equal(parseHomeEvent(null), null);
  assert.equal(parseHomeEvent({ hello: "world" }), null);
  assert.equal(parseHomeEvent({ Event: "system.notificationtest", Item: {} }), null);
});

test("شكلُ الرمز", () => {
  assert.ok(HOME_SERVER_TOKEN_RE.test(`lh_${"a".repeat(43)}`));
  assert.ok(!HOME_SERVER_TOKEN_RE.test(`ls_${"a".repeat(43)}`));
  /* رابطُ Kodi سابقتُه غيرُ سابقة الثلاثة — والبابُ يردّ حدثَ Kodi برابطٍ ليس له */
  assert.ok(KODI_TOKEN_RE.test(`lk_${"a".repeat(43)}`));
  assert.ok(!KODI_TOKEN_RE.test(`lh_${"a".repeat(43)}`));
  assert.ok(!HOME_SERVER_TOKEN_RE.test(`lk_${"a".repeat(43)}`));
});

/* 🆕 T821 — موضعُ المشاهدة من الإيقاف المؤقّت والتوقّف قبل الاكتمال */
test("Plex: إيقافٌ مؤقّت يحمل موضعَه ومدّتَه بالثواني، و«انتهى» بلا موضع", () => {
  const paused = parseHomeEvent({ ...PLEX_EPISODE, event: "media.pause", owner: true, user: true, Metadata: { ...PLEX_EPISODE.Metadata, viewOffset: 1_390_500, duration: 2_580_000 } });
  assert.equal(paused?.finished, false);
  assert.deepEqual(paused?.position, { seconds: 1390, duration: 2580 });
  assert.equal(parseHomeEvent({ ...PLEX_EPISODE, Metadata: { ...PLEX_EPISODE.Metadata, viewOffset: 2_500_000, duration: 2_580_000 } })?.position, undefined);
});

test("Plex: موضعُ غيرِ صاحب الرابط (ضيفٌ على السيرفر) لا يُقرأ، والمدّةُ الغائبة تُترك", () => {
  const md = { ...PLEX_EPISODE.Metadata, viewOffset: 600_000 };
  assert.equal(parseHomeEvent({ ...PLEX_EPISODE, event: "media.stop", owner: true, user: false, Metadata: md })?.position, undefined);
  assert.deepEqual(parseHomeEvent({ ...PLEX_EPISODE, event: "media.stop", Metadata: md })?.position, { seconds: 600 });
  assert.equal(parseHomeEvent({ ...PLEX_EPISODE, event: "media.play", Metadata: md })?.position, undefined);
});

test("Jellyfin: توقّفٌ قبل الاكتمال بالقالب الجديد — والقالبُ القديمُ بلا موضع", () => {
  const base = { server: "jellyfin", event: "PlaybackStop", completed: "False", type: "Movie", name: "Heat", year: "1995", tmdb: "949" };
  assert.deepEqual(parseHomeEvent({ ...base, pos: "18000000000", len: "102000000000" })?.position, { seconds: 1800, duration: 10200 });
  assert.equal(parseHomeEvent(base)?.position, undefined);
  assert.equal(parseHomeEvent({ ...base, pos: "", len: "" })?.position, undefined);
  assert.equal(parseHomeEvent({ ...base, completed: "True", pos: "101000000000", len: "102000000000" })?.position, undefined);
  assert.ok(JELLYFIN_TEMPLATE.includes("{{PlaybackPositionTicks}}") && JELLYFIN_TEMPLATE.includes("{{RunTimeTicks}}"));
  assert.doesNotThrow(() => JSON.parse(JELLYFIN_TEMPLATE));
});

test("Emby: إيقافٌ مؤقّت وتوقّفٌ يحملان `PositionTicks`", () => {
  const item = { Type: "Episode", SeriesName: "Dark", ParentIndexNumber: 1, IndexNumber: 3, RunTimeTicks: 30_000_000_000, ProviderIds: { Imdb: "tt6305578" } };
  assert.deepEqual(parseHomeEvent({ Event: "playback.pause", Item: item, PlaybackInfo: { PositionTicks: 9_000_000_000 } })?.position, { seconds: 900, duration: 3000 });
  assert.deepEqual(parseHomeEvent({ Event: "playback.stop", Item: item, PlaybackInfo: { PositionTicks: 9_000_000_000, PlayedToCompletion: false } })?.position, { seconds: 900, duration: 3000 });
  assert.equal(parseHomeEvent({ Event: "playback.stop", Item: item, PlaybackInfo: { PositionTicks: 29_000_000_000, PlayedToCompletion: true } })?.position, undefined);
  assert.equal(parseHomeEvent({ Event: "playback.start", Item: item, PlaybackInfo: { PositionTicks: 9_000_000_000 } })?.position, undefined);
});

test("T825 — Kodi 1.0.7: الموضعُ بالثواني، وسؤالُ «أين وقف؟»", () => {
  const base = { server: "kodi", type: "episode", title: "Breaking Bad", season: 1, episode: 2, show: { tmdb: 1396 }, ids: {} };
  const pos = parseHomeEvent({ ...base, event: "position", pos: 1390, len: 3000 });
  assert.deepEqual(pos?.position, { seconds: 1390, duration: 3000 });
  assert.equal(pos?.finished, false);
  assert.equal(pos?.ask, undefined);
  /* مدّةٌ أقصرُ من الموضع لا تُصدَّق: الموضعُ يُحفظ بلا نسبة */
  assert.deepEqual(parseHomeEvent({ ...base, event: "position", pos: 1390, len: 100 })?.position, { seconds: 1390 });
  /* «انتهى» لا يحمل موضعاً ولو أُرسل معه */
  assert.equal(parseHomeEvent({ ...base, event: "finished", pos: 1390, len: 3000 })?.position, undefined);
  const ask = parseHomeEvent({ ...base, event: "resume" });
  assert.equal(ask?.ask, true);
  assert.equal(ask?.position, undefined);
  assert.equal(ask?.finished, false);
});
