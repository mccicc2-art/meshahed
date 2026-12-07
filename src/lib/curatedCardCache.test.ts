import { test } from "node:test";
import assert from "node:assert/strict";
import {
  curatedSkeletons,
  defsHash,
  mergeSkeletons,
  PARTIAL_TTL_S,
  SHELF_TTL_S,
  SKELETON_TTL_S,
  skeletonKey,
  type Skeletons,
  type SkeletonStore,
} from "./curatedCardCache.ts";

function memStore() {
  const m = new Map<string, unknown>();
  const ttls = new Map<string, number | undefined>();
  const store: SkeletonStore = {
    get: async (k) => (m.has(k) ? m.get(k)! : null),
    set: async (k, v, o) => void (m.set(k, v), ttls.set(k, o?.ttl)),
  };
  return { m, ttls, store };
}
const good: Skeletons = { a: { posters: ["/a.jpg"], setCount: 4 }, b: { posters: ["/b.jpg"], setCount: 10 } };
const H = 60 * 60 * 1000;

/** يجمع ما أُجّل لما بعد الردّ ليُشغَّل في الاختبار متى شاء */
function deferred() {
  const tasks: (() => Promise<void>)[] = [];
  return { defer: (t: () => Promise<void>) => void tasks.push(t), run: async () => { for (const t of tasks.splice(0)) await t(); }, tasks };
}

test("builds once, then reads from the store", async () => {
  const { store } = memStore();
  let builds = 0;
  const build = async () => (builds++, good);
  assert.deepEqual(await curatedSkeletons("ar", "h", build, store), good);
  assert.deepEqual(await curatedSkeletons("ar", "h", build, store), good);
  assert.equal(builds, 1);
});

test("languages are kept apart", async () => {
  const { m, store } = memStore();
  await curatedSkeletons("ar", "h", async () => good, store);
  await curatedSkeletons("en", "h", async () => good, store);
  assert.ok(m.has(skeletonKey("ar", "h")) && m.has(skeletonKey("en", "h")));
});

test("a mostly empty skeleton is not stored", async () => {
  const { m, store } = memStore();
  const empty: Skeletons = { a: { posters: [], setCount: 0 }, b: { posters: [], setCount: 0 } };
  await curatedSkeletons("ar", "h", async () => empty, store);
  assert.equal(m.size, 0);
});

test("a broken or malformed store falls back to building", async () => {
  let builds = 0;
  const bad: SkeletonStore = { get: async () => { throw new Error("down"); }, set: async () => { throw new Error("down"); } };
  assert.deepEqual(await curatedSkeletons("ar", "h", async () => (builds++, good), bad), good);
  const odd: SkeletonStore = { get: async () => ({ v: { a: { posters: "x" } }, at: 1, full: true }), set: async () => undefined };
  assert.deepEqual(await curatedSkeletons("ar", "h", async () => (builds++, good), odd), good);
  /* غلافُ النسخة ٢ (الهيكلُ وحده) لا يُقرأ بالشكل الجديد */
  const v2: SkeletonStore = { get: async () => good, set: async () => undefined };
  assert.deepEqual(await curatedSkeletons("ar", "h", async () => (builds++, good), v2), good);
  assert.deepEqual(await curatedSkeletons("ar", "h", async () => (builds++, good), null), good);
  assert.equal(builds, 4);
});

test("stored for three days; fresh for 6 h when full, 10 min when partial", async () => {
  const { m, ttls, store } = memStore();
  await curatedSkeletons("ar", "full", async () => good, store, undefined, undefined, () => 1000);
  assert.equal(ttls.get(skeletonKey("ar", "full")), SHELF_TTL_S);
  assert.equal((m.get(skeletonKey("ar", "full")) as { full: boolean }).full, true);
  const partial: Skeletons = { ...good, c: { posters: [], setCount: 0 } };
  await curatedSkeletons("ar", "part", async () => partial, store, undefined, undefined, () => 1000);
  assert.equal((m.get(skeletonKey("ar", "part")) as { full: boolean }).full, false);

  const paths: string[] = [];
  const at = (ms: number) => () => 1000 + ms;
  await curatedSkeletons("ar", "full", async () => good, store, (p) => paths.push(p), undefined, at(SKELETON_TTL_S * 1000 - 1));
  await curatedSkeletons("ar", "full", async () => good, store, (p) => paths.push(p), undefined, at(SKELETON_TTL_S * 1000 + 1));
  await curatedSkeletons("ar", "part", async () => partial, store, (p) => paths.push(p), undefined, at(PARTIAL_TTL_S * 1000 - 1));
  await curatedSkeletons("ar", "part", async () => partial, store, (p) => paths.push(p), undefined, at(PARTIAL_TTL_S * 1000 + 1));
  assert.deepEqual(paths, ["hit", "stale", "hit", "stale"]);
});

test("stale is served at once and rebuilt after the reply", async () => {
  const { m, store } = memStore();
  await curatedSkeletons("ar", "h", async () => good, store, undefined, undefined, () => 0);
  const newer: Skeletons = { a: { posters: ["/a2.jpg"], setCount: 5 }, b: { posters: ["/b2.jpg"], setCount: 11 } };
  let builds = 0;
  const d = deferred();
  const got = await curatedSkeletons("ar", "h", async () => (builds++, newer), store, undefined, d.defer, () => 7 * H);
  assert.deepEqual(got, good);
  assert.equal(builds, 0);
  await d.run();
  assert.equal(builds, 1);
  const shelf = m.get(skeletonKey("ar", "h")) as { v: Skeletons; at: number };
  assert.deepEqual(shelf.v, newer);
  assert.equal(shelf.at, 7 * H);
});

test("a partial rebuild keeps the old posters of the cards it missed", async () => {
  const { m, store } = memStore();
  await curatedSkeletons("ar", "h", async () => good, store, undefined, undefined, () => 0);
  const stumbled: Skeletons = { a: { posters: ["/a2.jpg"], setCount: 5 }, b: { posters: [], setCount: 0 } };
  const d = deferred();
  await curatedSkeletons("ar", "h", async () => stumbled, store, undefined, d.defer, () => 7 * H);
  await d.run();
  const shelf = m.get(skeletonKey("ar", "h")) as { v: Skeletons; full: boolean };
  assert.deepEqual(shelf.v, { a: { posters: ["/a2.jpg"], setCount: 5 }, b: good.b });
  assert.equal(shelf.full, true);
});

test("a failed rebuild leaves the old skeleton; the lock stops a second rebuild", async () => {
  const { m, store } = memStore();
  await curatedSkeletons("ar", "h", async () => good, store, undefined, undefined, () => 0);
  let builds = 0;
  const d = deferred();
  const failing = async (): Promise<Skeletons> => {
    builds++;
    throw new Error("tmdb down");
  };
  await curatedSkeletons("ar", "h", failing, store, undefined, d.defer, () => 7 * H);
  await curatedSkeletons("ar", "h", failing, store, undefined, d.defer, () => 7 * H);
  await d.run();
  assert.equal(builds, 1);
  assert.deepEqual((m.get(skeletonKey("ar", "h")) as { v: Skeletons }).v, good);
});

test("merge: fresh wins, old fills empty cards, removed cards drop", () => {
  const old: Skeletons = { a: { posters: ["/a.jpg"], setCount: 4 }, gone: { posters: ["/g.jpg"], setCount: 1 } };
  const fresh: Skeletons = { a: { posters: [], setCount: 0 }, c: { posters: ["/c.jpg"], setCount: 2 } };
  assert.deepEqual(mergeSkeletons(fresh, old), { a: old.a, c: fresh.c });
  assert.deepEqual(mergeSkeletons(fresh, null), fresh);
});

test("concurrent cold requests share one build; hit/miss is reported", async () => {
  const { store } = memStore();
  let builds = 0;
  const paths: string[] = [];
  const build = async () => {
    builds++;
    await new Promise((r) => setTimeout(r, 5));
    return good;
  };
  await Promise.all([1, 2, 3].map(() => curatedSkeletons("en", "c", build, store, (p) => paths.push(p))));
  assert.equal(builds, 1);
  await curatedSkeletons("en", "c", build, store, (p) => paths.push(p));
  assert.equal(paths.at(-1), "hit");
});

test("changing the set definitions changes the key", () => {
  assert.notEqual(defsHash([{ slug: "a", titles: ["x"] }]), defsHash([{ slug: "a", titles: ["y"] }]));
  assert.equal(defsHash([{ slug: "a" }]), defsHash([{ slug: "a" }]));
});

test("stale without defer is served and not rebuilt; a throwing defer still serves it", async () => {
  const { store } = memStore();
  await curatedSkeletons("ar", "h", async () => good, store, undefined, undefined, () => 0);
  let builds = 0;
  const build = async () => (builds++, good);
  assert.deepEqual(await curatedSkeletons("ar", "h", build, store, undefined, undefined, () => 7 * H), good);
  const throwing = () => {
    throw new Error("after() outside a request");
  };
  assert.deepEqual(await curatedSkeletons("ar", "h", build, store, undefined, throwing, () => 7 * H), good);
  assert.equal(builds, 0);
});

test("a visible miss does not join a background rebuild that fails", async () => {
  const shared = memStore();
  await curatedSkeletons("ar", "h", async () => good, shared.store, undefined, undefined, () => 0);
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  const d = deferred();
  await curatedSkeletons("ar", "h", async () => { await gate; throw new Error("locale lost"); }, shared.store, undefined, d.defer, () => 7 * H);
  const bg = d.run();
  /* ذاكرةٌ لا ترى شيئاً (مهلةٌ) ⇒ بناءٌ ظاهر — يجب ألّا يرث رفضَ الخلفية */
  const blind: SkeletonStore = { get: async () => null, set: async () => undefined };
  const visible = curatedSkeletons("ar", "h", async () => good, blind);
  release();
  assert.deepEqual(await visible, good);
  await bg;
});
