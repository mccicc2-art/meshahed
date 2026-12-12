import { test } from "node:test";
import assert from "node:assert/strict";
import { airingSoon, createTextMemo, sharedEligible, sharedRead, sharedWrite, tmdbCacheKey, type SharedStore } from "./tmdbShared.ts";

test("cache key drops api_key and sorts params", () => {
  const a = tmdbCacheKey("https://api.themoviedb.org/3/tv/1?api_key=SECRET&language=ar-SA&append_to_response=videos");
  const b = tmdbCacheKey("https://api.themoviedb.org/3/tv/1?append_to_response=videos&language=ar-SA&api_key=OTHER");
  assert.equal(a, b);
  assert.ok(!a.includes("SECRET"));
  assert.notEqual(a, tmdbCacheKey("https://api.themoviedb.org/3/tv/1?language=en-US&append_to_response=videos"));
});

test("search, trending and discover stay out of the shared cache", () => {
  assert.equal(sharedEligible("/search/tv"), false);
  assert.equal(sharedEligible("/trending/all/day"), false);
  assert.equal(sharedEligible("/discover/movie"), false);
  assert.equal(sharedEligible("/tv/1399/season/2"), true);
  assert.equal(sharedEligible("/movie/550/recommendations"), true);
  assert.equal(sharedEligible("/movie/now_playing"), false);
  assert.equal(sharedEligible("/tv/airing_today"), false);
  assert.equal(sharedEligible("/movie/popular"), false);
  assert.equal(sharedEligible("/movie/550/watch/providers"), false);
});

test("a show airing within two days is kept short", () => {
  assert.equal(airingSoon({ next_episode_to_air: { air_date: "2026-12-13" } }, "2026-12-12"), true);
  assert.equal(airingSoon({ next_episode_to_air: { air_date: "2026-12-20" } }, "2026-12-12"), false);
  assert.equal(airingSoon({ episodes: [{ air_date: "2026-12-11" }, { air_date: "2027-01-01" }] }, "2026-12-12"), true);
  assert.equal(airingSoon({ episodes: [{ air_date: null }] }, "2026-12-12"), false);
  assert.equal(airingSoon(null, "2026-12-12"), false);
});

test("memo expires and evicts the least recently used by size", () => {
  let t = 0;
  const m = createTextMemo(1000, 2, () => t);
  m.set("a", "1");
  m.set("b", "2");
  assert.equal(m.get("a"), "1"); // a is now most recent
  m.set("c", "3"); // evicts b
  assert.equal(m.get("b"), undefined);
  assert.equal(m.get("a"), "1");
  t = 2000;
  assert.equal(m.get("a"), undefined);
  m.set("s", "1", 10);
  t = 2011;
  assert.equal(m.get("s"), undefined);
});

test("shared read gives up after the wait and ignores bad values", async () => {
  const slow: SharedStore = { get: () => new Promise((r) => setTimeout(() => r("{}x"), 50)), set: async () => {} };
  assert.equal(await sharedRead(slow, "k", 5), null);
  const bad: SharedStore = { get: async () => 42, set: async () => {} };
  assert.equal(await sharedRead(bad, "k"), null);
  const throws: SharedStore = { get: async () => { throw new Error("x"); }, set: async () => {} };
  assert.equal(await sharedRead(throws, "k"), null);
  assert.equal(await sharedRead(null, "k"), null);
});

test("shared write skips huge values and never throws", async () => {
  const seen: string[] = [];
  const store: SharedStore = { get: async () => null, set: async (k) => { seen.push(k); throw new Error("down"); } };
  sharedWrite(store, "small", "{}");
  sharedWrite(store, "big", "x".repeat(500_000));
  await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual(seen, ["small"]);
});
