import { test } from "node:test";
import assert from "node:assert/strict";
import { serializdRecords, type SerializdDump } from "./serializd.ts";
import { buildImport } from "./importBuild.ts";

/* حسابُ الاختبار كما قيس (٨ ديسمبر): مسلسلٌ كامل، ومسلسلٌ بمواسمَ كاملةٍ وموسمٍ ناقص، وقائمةُ مشاهدة، ورأيان */
const dump: SerializdDump = {
  shows: [
    { id: 1405, name: "Dexter", lists: ["watched"], full: [1, 2, 3, 4, 5, 6, 7, 8], at: "2026-12-08T19:48:42Z", eps: [] },
    { id: 1408, name: "House", lists: ["watched"], full: [1, 2, 3], at: "2026-12-08T19:50:00Z", eps: [{ s: 4, e: 1, at: "2026-12-08T19:51:00Z" }, { s: 4, e: 2 }, { s: 3, e: 5 }] },
    { id: 57243, name: "Doctor Who", lists: ["watched", "paused"], full: [1, 2], eps: [] },
    { id: 999, name: "Later", lists: ["watchlist"], full: [], eps: [] },
    { id: 998, name: "Gave up", lists: ["dropped"], full: [], eps: [{ s: 1, e: 1 }] },
  ],
  reviews: [
    { id: 1405, rating: 8, text: "مسلسل ممتع", spoiler: false, at: "2026-12-08T19:59:34Z" },
    { id: 1405, rating: 6, text: "", spoiler: false, at: "2026-12-01T10:00:00Z" },
    { id: 65494, rating: 10, text: "not in any list", spoiler: false, at: "2026-12-08T20:00:41Z" },
  ],
};

test("serializd: one tmdb-show per show, whole seasons as seasons, partial seasons as episodes", () => {
  const { records } = serializdRecords(dump);
  assert.equal(records.length, 5);
  const house = records.find((r) => r.kind === "tmdb-show" && r.tmdbId === 1408);
  assert.ok(house && house.kind === "tmdb-show");
  assert.deepEqual(house.seasons?.map((s) => s.season), [1, 2, 3]);
  /* حلقةُ موسمٍ مكتملٍ لا تُرسل مرّتين */
  assert.deepEqual(house.episodes.map((e) => `${e.s}x${e.e}`), ["4x1", "4x2"]);
  assert.equal(house.episodes[0].at, "2026-12-08T19:51:00.000Z");
});

test("serializd: newest show-level rating and review win; a review on an unlisted show adds nothing", () => {
  const { records } = serializdRecords(dump);
  const dex = records.find((r) => r.kind === "tmdb-show" && r.tmdbId === 1405);
  assert.ok(dex && dex.kind === "tmdb-show");
  assert.equal(dex.rating, 8);
  assert.equal(dex.review?.text, "مسلسل ممتع");
  assert.ok(!records.some((r) => r.kind === "tmdb-show" && r.tmdbId === 65494));
});

test("serializd: watchlist alone is planned, paused and dropped carry their state", () => {
  const { records } = serializdRecords(dump);
  const by = (id: number) => records.find((r) => r.kind === "tmdb-show" && r.tmdbId === id);
  const later = by(999);
  assert.ok(later && later.kind === "tmdb-show" && later.planned === true);
  const dw = by(57243);
  assert.ok(dw && dw.kind === "tmdb-show" && dw.state === "paused" && !dw.planned);
  const gave = by(998);
  assert.ok(gave && gave.kind === "tmdb-show" && gave.state === "dropped");
});

test("serializd: untrusted dump — bad ids, numbers and dates are dropped, not thrown", () => {
  const bad = {
    shows: [{ id: "x", name: 1, lists: ["hack"], full: [0, -1, "2"], eps: [{ s: 0, e: 1 }] }, { id: 5, name: "Ok", lists: ["hack"], full: [0, 2.5], eps: [{ s: 1, e: 2, at: "nonsense" }] }],
    reviews: [{ id: 5, rating: 99, text: 7, spoiler: "yes" }],
  } as unknown as SerializdDump;
  const { records } = serializdRecords(bad);
  assert.equal(records.length, 1);
  const r = records[0];
  assert.ok(r.kind === "tmdb-show");
  assert.equal(r.seasons, undefined);
  assert.deepEqual(r.episodes, [{ s: 1, e: 2 }]);
  assert.equal(r.rating, undefined);
  assert.equal(r.review, undefined);
  assert.deepEqual(serializdRecords({} as SerializdDump).records, []);
});

test("serializd: build turns whole seasons into server-side spans and keeps the review", () => {
  const { records } = serializdRecords(dump);
  const { shows } = buildImport(records, new Map());
  const house = shows.find((s) => s.tmdbId === 1408);
  assert.deepEqual(house?.spans, [
    { season: 1, offset: 0, count: null, at: "2026-12-08T19:50:00.000Z" },
    { season: 2, offset: 0, count: null, at: "2026-12-08T19:50:00.000Z" },
    { season: 3, offset: 0, count: null, at: "2026-12-08T19:50:00.000Z" },
  ]);
  assert.equal(shows.find((s) => s.tmdbId === 1405)?.review?.text, "مسلسل ممتع");
  assert.equal(shows.find((s) => s.tmdbId === 57243)?.state, "paused");
});
