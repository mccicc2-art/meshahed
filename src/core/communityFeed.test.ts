import { test } from "node:test";
import assert from "node:assert/strict";
import { orderCommunityFeed, boardRows, groupBareRatings, groupNewsByDay, spaceNews, isTrendingNews } from "./communityFeed.ts";
import { commentViewKey } from "./postKeys.ts";
import {
  asCommunityTab,
  asBoardSection,
  parseCommunityPrefsBody,
  BOARD_SECTIONS,
} from "./communityParams.ts";

/**
 * ====== Phase 11-M · M0 — ترتيبُ خطّ «مجتمعي» الذي يقرؤه الويبُ والبابُ معاً ======
 * القواعدُ المختبَرة منقولةٌ من `ActivityFeed` حرفاً: D-283 (الصيغة) · D-306 (الأحدث) ·
 * D-629 (الأفضل للزائر) · D-900 (مفتاحُ الغرباء هو الحكم).
 */

const T0 = Date.parse("2026-09-01T00:00:00Z");
const iso = (ms: number) => new Date(T0 + ms).toISOString();
const c = (id: string, at: number, extra: Partial<{ likes: number; review: string | null; tmdb: number }> = {}) => ({
  person: { id },
  media_type: "tv" as const,
  tmdb_id: extra.tmdb ?? 1,
  review: extra.review === undefined ? "رأي" : extra.review,
  updated_at: iso(at),
  likes: extra.likes ?? 0,
});
const n = (key: string, at: number) => ({ key, media_type: "movie" as const, tmdb_id: 9, published_at: iso(at) });
const ids = (rows: { kind: string; item: { key?: string; person?: { id: string } } }[]) =>
  rows.map((r) => (r.kind === "news" ? `n:${r.item.key}` : `c:${r.item.person!.id}`));

test("الأحدث: زمنٌ خالص، والرأيُ بلا نصٍّ لا يدخل", () => {
  const out = orderCommunityFeed({
    comments: [c("a", 1000), c("b", 3000), c("silent", 5000, { review: "  " })],
    news: [n("x", 2000)],
    meId: "me",
    showStrangers: true,
    sort: "latest",
  });
  assert.deepEqual(ids(out), ["c:b", "n:x", "c:a"]);
});

/* 🆕 D-1207 — «الأكثر تفاعلاً» (`smart`): عدٌّ خالصٌ داخل نافذة ٣٠ يوماً، والأقدمُ تحته بالأحدث؛ ولا تفاعلَ ⇒ الأحدثُ و`quiet` */
const DAY = 24 * 60 * 60 * 1000;
const NOW = T0 + 40 * DAY;

test("الأكثر تفاعلاً: داخل الشهر بالعدّ، والتعادلُ بالأحدث", () => {
  const replies = new Map([[commentViewKey("b", "tv", 2), 2]]);
  const out = orderCommunityFeed({
    comments: [c("a", 39 * DAY, { likes: 1, tmdb: 1 }), c("b", 20 * DAY, { tmdb: 2 }), c("z", 38 * DAY, { tmdb: 3 })],
    news: [],
    meId: "me",
    showStrangers: true,
    sort: "smart",
    reviewReplies: replies,
    now: NOW,
  });
  assert.deepEqual(ids(out), ["c:b", "c:a", "c:z"]);
});

test("الأكثر تفاعلاً: ما هو أقدمُ من الشهر تحتَ النافذة بالأحدث مهما تفاعلوا معه", () => {
  const report = { quiet: true };
  const out = orderCommunityFeed({
    comments: [c("old", 1 * DAY, { likes: 50, tmdb: 1 }), c("fresh", 35 * DAY, { likes: 1, tmdb: 2 }), c("mid", 30 * DAY, { tmdb: 3 })],
    news: [n("x", 36 * DAY)],
    meId: "me",
    showStrangers: true,
    sort: "smart",
    newsLikes: { "movie-9": 0 },
    now: NOW,
    report,
  });
  assert.deepEqual(ids(out), ["c:fresh", "n:x", "c:mid", "c:old"]);
  assert.equal(report.quiet, false);
});

test("الأكثر تفاعلاً: شهرٌ بلا تفاعل ⇒ الأحدثُ نفسُه و`quiet`", () => {
  const report = { quiet: false };
  const rows = [c("a", 30 * DAY, { tmdb: 1 }), c("b", 39 * DAY, { tmdb: 2 }), c("old", 1 * DAY, { likes: 9, tmdb: 3 })];
  const smart = orderCommunityFeed({ comments: rows, news: [], meId: "me", showStrangers: true, sort: "smart", now: NOW, report });
  const latest = orderCommunityFeed({ comments: rows, news: [], meId: "me", showStrangers: true, sort: "latest" });
  assert.deepEqual(ids(smart), ids(latest));
  assert.equal(report.quiet, true);
});

test("الغرباءُ مطفأون ⇒ كلامي ومن أتابع والأخبار وحدَها (D-900)", () => {
  const out = orderCommunityFeed({
    comments: [c("me", 1), c("friend", 2), c("stranger", 3)],
    news: [n("x", 4)],
    meId: "me",
    followingIds: new Set(["friend"]),
    showStrangers: false,
    sort: "latest",
  });
  assert.deepEqual(ids(out), ["n:x", "c:friend", "c:me"]);
});

test("الزائرُ خارج الترشيح ولو أُطفئ المفتاح (D-629)", () => {
  const out = orderCommunityFeed({ comments: [c("stranger", 1)], news: [], meId: "", showStrangers: false, sort: "latest" });
  assert.deepEqual(ids(out), ["c:stranger"]);
});

test("الأفضل: عدٌّ خالص والأحدثُ يفصل التعادل (D-629)", () => {
  const out = orderCommunityFeed({
    comments: [c("a", 1, { likes: 1 }), c("b", 5, { likes: 1, tmdb: 2 }), c("z", 9)],
    news: [],
    meId: "",
    showStrangers: true,
    sort: "top",
  });
  assert.deepEqual(ids(out), ["c:b", "c:a", "c:z"]);
});

test("لوحةُ الناس: الصاعدون بالفرق ومن لم يصعد لا يظهر؛ الأكثرُ بالمجموع", () => {
  const rows = [
    { id: "a", total: 10, prevTotal: 9 },
    { id: "b", total: 5, prevTotal: 0 },
    { id: "c", total: 8, prevTotal: 8 },
    { id: "d", total: 1, prevTotal: 3 },
  ];
  assert.deepEqual(boardRows(rows, "rising", 10).map((r) => r.id), ["b", "a"]);
  assert.deepEqual(boardRows(rows, "top", 3).map((r) => r.id), ["a", "c", "b"]);
  assert.deepEqual(boardRows(rows, "featured", 1).map((r) => r.id), ["a"]);
  /* T630 — «المميّزون» بالرقم المعروض، الأكبرُ أوّلاً (ينقض ترتيبَ الدالّة في T608) */
  assert.deepEqual(boardRows(rows, "featured", 3).map((r) => r.id), ["a", "c", "b"]);
  /* T896 — «كتّاب مخضرمون» بعدد المراجعات الأكبرِ أوّلاً، وكلُّهم حتى السقف */
  assert.deepEqual(boardRows(rows, "veterans", 200).map((r) => r.id), ["a", "c", "b", "d"]);
});

test("المعاملات: القارئُ المتسامحُ للصفحة والباب", () => {
  assert.equal(asCommunityTab("comments"), "activity");
  assert.equal(asCommunityTab("works"), "talk");
  assert.equal(asCommunityTab(undefined), "talk");
  assert.equal(asCommunityTab("people"), "people");
  assert.equal(asBoardSection("watching"), null);
  for (const s of BOARD_SECTIONS) assert.equal(asBoardSection(s), s);
});

test("جسمُ تفضيلات الأدوات: الجزئيُّ يمرّ والمجهولُ يسقط", () => {
  assert.deepEqual(parseCommunityPrefsBody({ sort: "latest", strangers: false, x: 1 }), { sort: "latest", strangers: false });
  assert.equal(parseCommunityPrefsBody({ sort: "top" }), null);
  assert.equal(parseCommunityPrefsBody([]), null);
  assert.equal(parseCommunityPrefsBody(null), null);
  assert.deepEqual(parseCommunityPrefsBody({ talk_followed: true, translate: false }), { talk_followed: true, translate: false });
});

/* 🆕 R58 — منشوراتُ النقاش في الخطّ (أحمد «٤ أ»): تدخل بوقتها، وتُرشَّح بالدائرة كالآراء، و«الأكثر تفاعلاً» يعدّ إعجاباتِها وردودَها */
test("talk rows: merged by time, filtered by circle, heat = likes + replies", () => {
  const tk = (id: string, who: string, at: number, likes = 0, replies = 0) => ({ id, person: { id: who }, created_at: iso(at), likes, replies });
  const tid = (rows: { kind: string; item: { key?: string; id?: string; person?: { id: string } } }[]) =>
    rows.map((r) => (r.kind === "talk" ? `t:${r.item.id}` : r.kind === "news" ? `n:${r.item.key}` : `c:${r.item.person!.id}`));
  const base = { comments: [c("friend", 1000)], news: [], meId: "me", followingIds: new Set(["friend"]), now: T0 + 5000 };
  const talk = [tk("p1", "friend", 3000), tk("p2", "stranger", 2000, 0, 6), tk("p3", "me", 500)];
  assert.deepEqual(tid(orderCommunityFeed({ ...base, talk, showStrangers: true, sort: "latest" })), ["t:p1", "t:p2", "c:friend", "t:p3"]);
  assert.deepEqual(tid(orderCommunityFeed({ ...base, talk, showStrangers: false, sort: "latest" })), ["t:p1", "c:friend", "t:p3"]);
  assert.deepEqual(tid(orderCommunityFeed({ ...base, talk, showStrangers: true, sort: "smart" })).slice(0, 1), ["t:p2"]);
  /* بلا `talk` يبقى الخطُّ كما كان (الويب) */
  assert.deepEqual(tid(orderCommunityFeed({ ...base, showStrangers: true, sort: "latest" })), ["c:friend"]);
});

/* T457 — تقييماتٌ بلا كتابة: تُجمع لكلِّ شخصٍ تتابعه في اليوم، ومن ثلاثٍ فأكثر */
test("groupBareRatings groups 3+ bare ratings per followed person per day", () => {
  const r = (pid: string, id: number, at: string, extra: Record<string, unknown> = {}) => ({
    person: { id: pid },
    media_type: "movie" as const,
    tmdb_id: id,
    review: null as string | null,
    updated_at: at,
    kind: "rate",
    rating: 8,
    day: at.slice(0, 10),
    ...extra,
  });
  const rows = [
    r("a", 1, "2026-11-19T10:00:00Z"),
    r("a", 2, "2026-11-19T11:00:00Z"),
    r("a", 3, "2026-11-19T09:00:00Z"),
    r("a", 4, "2026-11-18T09:00:00Z"),
    r("b", 5, "2026-11-19T09:00:00Z"),
    r("b", 6, "2026-11-19T09:10:00Z"),
    r("b", 7, "2026-11-19T09:20:00Z", { review: "nice" }),
    r("me", 8, "2026-11-19T09:00:00Z"),
    r("me", 9, "2026-11-19T09:01:00Z"),
    r("me", 10, "2026-11-19T09:02:00Z"),
    r("x", 11, "2026-11-19T09:00:00Z"),
    r("x", 12, "2026-11-19T09:01:00Z"),
    r("x", 13, "2026-11-19T09:02:00Z"),
  ];
  const g = groupBareRatings(rows, { meId: "me", followingIds: new Set(["a", "b", "me"]) });
  assert.equal(g.length, 1);
  assert.equal(g[0].key, "r-a-2026-11-19");
  assert.deepEqual(g[0].items.map((i) => i.tmdb_id), [2, 1, 3]);
  assert.equal(g[0].updated_at, "2026-11-19T11:00:00Z");
  /* والمجمّعةُ تدخل الخطَّ بزمنها، وبلا تفاعلٍ في «الأكثر تفاعلاً» */
  const feed = orderCommunityFeed({ comments: [], news: [], meId: "me", showStrangers: false, sort: "latest", followingIds: new Set(["a"]), ratings: g });
  assert.equal(feed.length, 1);
  assert.equal(feed[0].kind, "ratings");
});

/* 🆕 T636 (q90) — «لك»: الأحدثُ مدفوعاً بالتفاعل ساعةً لكلِّ إعجابٍ أو ردّ، بسقف ستّ ساعات */
test("لك: إعجابان يقدّمان المنشورَ ساعتين فوق ما نُشر بعده بساعة، لا فوق ما نُشر بعده بثلاث", () => {
  const H = 60 * 60 * 1000;
  const out = orderCommunityFeed({
    comments: [c("hot", 10 * H, { likes: 2, tmdb: 1 }), c("nearer", 11 * H, { tmdb: 2 }), c("far", 13 * H, { tmdb: 3 })],
    news: [],
    meId: "me",
    showStrangers: true,
    sort: "foryou",
  });
  assert.deepEqual(ids(out), ["c:far", "c:hot", "c:nearer"]);
});

test("لك: الدفعةُ لا تتجاوز ستّ ساعات مهما كثر التفاعل، والتعادلُ بالأحدث", () => {
  const H = 60 * 60 * 1000;
  const out = orderCommunityFeed({
    comments: [c("viral", 0, { likes: 500, tmdb: 1 }), c("later", 7 * H, { tmdb: 2 }), c("tie", 6 * H, { tmdb: 3 })],
    news: [],
    meId: "me",
    showStrangers: true,
    sort: "foryou",
  });
  assert.deepEqual(ids(out), ["c:later", "c:tie", "c:viral"]);
});

/* 🆕 T-FRESH («٨ ب») — الجديدُ في ساعته الأولى فوق المدفوع بالتفاعل، بالأحدث */
test("لك: منشورُ الدقيقة الأخيرة فوق منشورٍ عمرُه ٣٩ دقيقةً بإعجابين، والأقدمُ من ساعةٍ يرتّبه التفاعل", () => {
  const H = 60 * 60 * 1000;
  const M = 60 * 1000;
  const now = 100 * H;
  const out = orderCommunityFeed({
    comments: [c("liked", now - 39 * M, { likes: 2, tmdb: 1 }), c("new", now - 1 * M, { tmdb: 2 }), c("old-hot", now - 3 * H, { likes: 6, tmdb: 3 }), c("old", now - 2 * H, { tmdb: 4 })],
    news: [],
    meId: "me",
    showStrangers: true,
    sort: "foryou",
    now: T0 + now,
  });
  assert.deepEqual(ids(out), ["c:new", "c:liked", "c:old-hot", "c:old"]);
});

test("T683: one Loopz news after every 5 member posts; early news waits, leftovers are dropped", () => {
  const rows = ["n1", "c1", "n2", "c2", "c3", "c4", "c5", "n3", "c6"].map((k) => ({ kind: k[0] === "n" ? "news" : "comment", k }));
  assert.deepEqual(spaceNews(rows, 5).map((r) => r.k), ["n1", "c1", "c2", "c3", "c4", "c5", "n2", "c6"]);
});

test("T683: news of one Riyadh day become one card, newest first", () => {
  const g = groupNewsByDay([
    { key: "a", published_at: "2026-12-01T05:00:00Z" },
    { key: "b", published_at: "2026-12-01T20:30:00Z" }, // ٢٣:٣٠ بالرياض — اليومُ نفسُه
    { key: "c", published_at: "2026-11-30T23:00:00Z" }, // ٠٢:٠٠ بالرياض — الأوّل من ديسمبر
    { key: "d", published_at: "2026-11-29T10:00:00Z" },
  ]);
  assert.deepEqual(g.map((x) => [x.key, x.more.map((m) => m.key)]), [["b", ["a", "c"]], ["d", []]]);
});

test("T686 — الخبرُ الرائج: ثلاثةُ إعجاباتٍ أو تعليقٌ واحد", () => {
  assert.equal(isTrendingNews(0, 0), false);
  assert.equal(isTrendingNews(2, 0), false);
  assert.equal(isTrendingNews(3, 0), true);
  assert.equal(isTrendingNews(0, 1), true);
  assert.equal(isTrendingNews(1, 1), true);
});

test("T686 — رأسُ أخبار اليوم أكثرُها تفاعلاً", () => {
  const g = groupNewsByDay(
    [
      { key: "a", published_at: "2026-12-01T10:00:00Z" },
      { key: "b", published_at: "2026-12-01T12:00:00Z" },
    ],
    (n) => (n.key === "a" ? 3 : 0),
  );
  assert.equal(g.length, 1);
  assert.equal(g[0].key, "a");
  assert.deepEqual(g[0].more.map((m) => m.key), ["b"]);
});

/* 🆕 T790 (أحمد ٦ ديسمبر «٣أ») — مراجعةُ الحلقة بصورها وحدَها كلامٌ يدخل الخطّ؛ والنجمةُ العاريةُ تبقى خارجه */
test("مراجعةُ الحلقة بالصور وحدَها تدخل الخطّ، والتقييمُ بلا نصٍّ ولا صورٍ لا يدخل", () => {
  const out = orderCommunityFeed({
    comments: [
      { ...c("pics", 2000, { review: null }), images: [{ k: "tmdb", p: "/a.jpg" }] },
      c("bare", 3000, { review: null }),
      c("words", 1000),
    ],
    news: [],
    meId: "me",
    showStrangers: true,
    sort: "latest",
  });
  assert.deepEqual(ids(out), ["c:pics", "c:words"]);
});

test("🆕 T833 — groupBareRatings leaves an image-only review out of the bundle (its images stay on its own card)", () => {
  const r = (id: number, at: string, extra: Record<string, unknown> = {}) => ({
    person: { id: "a" },
    media_type: "movie" as const,
    tmdb_id: id,
    review: null as string | null,
    updated_at: at,
    kind: "rate",
    rating: 8,
    day: at.slice(0, 10),
    ...extra,
  });
  const rows = [
    r(1, "2026-12-07T10:00:00Z"),
    r(2, "2026-12-07T11:00:00Z"),
    r(3, "2026-12-07T12:00:00Z", { images: [{ k: "gif", id: "x" }] }),
  ];
  /* صورٌ بلا نصّ ⇒ تقييمان عاريان فقط — أقلُّ من حدّ الحزمة فلا حزمة */
  assert.equal(groupBareRatings(rows, { meId: "me", followingIds: new Set(["a"]) }).length, 0);
});
