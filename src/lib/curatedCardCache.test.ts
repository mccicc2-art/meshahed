import { test } from "node:test";
import assert from "node:assert/strict";
import { curatedSkeletons, defsHash, PARTIAL_TTL_S, SKELETON_TTL_S, skeletonKey, type Skeletons, type SkeletonStore } from "./curatedCardCache.ts";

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
  const odd: SkeletonStore = { get: async () => ({ a: { posters: "x" } }), set: async () => undefined };
  assert.deepEqual(await curatedSkeletons("ar", "h", async () => (builds++, good), odd), good);
  assert.deepEqual(await curatedSkeletons("ar", "h", async () => (builds++, good), null), good);
  assert.equal(builds, 3);
});

test("a full skeleton lives 6 h, one with an empty card only 10 min", async () => {
  const { ttls, store } = memStore();
  await curatedSkeletons("ar", "full", async () => good, store);
  assert.equal(ttls.get(skeletonKey("ar", "full")), SKELETON_TTL_S);
  const partial: Skeletons = { ...good, c: { posters: [], setCount: 0 } };
  await curatedSkeletons("ar", "part", async () => partial, store);
  assert.equal(ttls.get(skeletonKey("ar", "part")), PARTIAL_TTL_S);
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
