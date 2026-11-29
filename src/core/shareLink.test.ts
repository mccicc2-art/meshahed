import { test } from "node:test";
import assert from "node:assert/strict";
import { listIdRange, parseShortKey, shortPath } from "./shareLink.ts";

const LIST = "2f1c9a7b-3e4d-4a5b-8c6d-7e8f9a0b1c2d";
const USER = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";

test("short paths for every shared page, the rest unchanged", () => {
  assert.equal(shortPath("/u/ahmed"), "/s/ahmed");
  assert.equal(shortPath("/u/Ahmed/stats"), "/s/ahmed/stats");
  assert.equal(shortPath("/show/4607"), "/s/t4607");
  assert.equal(shortPath("/movie/550/"), "/s/m550");
  assert.equal(shortPath(`/lists/${LIST}`), "/s/l2f1c9a7b3e");
  assert.equal(shortPath(`/list/${LIST}`), "/s/l2f1c9a7b3e");
  assert.equal(shortPath(`/review/tv/4607/${USER}`, { author: "ahmed" }), "/s/ahmed/t4607");
  assert.equal(shortPath(`/review/movie/550/${USER}`), `/s/${USER}/m550`);
  assert.equal(shortPath(`/review/tv/4607/${USER}?card=rating`, { author: "ahmed", lang: "en" }), "/s/ahmed/t4607?r=1&l=en");
  assert.equal(shortPath("/show/4607", { lang: "ar" }), "/s/t4607");
  for (const kept of ["/talk/tv/4607", "/post/abc", "/join/ABC", "/lists/new", "/u/%", "/", "/show/abc"]) {
    assert.equal(shortPath(kept), kept, kept);
  }
});

test("a username that looks like a key goes through /s/u/", () => {
  assert.equal(shortPath("/u/t4607"), "/s/u/t4607");
  assert.equal(shortPath("/u/l2f1c9a7b3e"), "/s/u/l2f1c9a7b3e");
  assert.equal(shortPath("/u/tom"), "/s/tom");
  assert.deepEqual(parseShortKey(["u", "t4607"]), { kind: "profile", name: "t4607" });
});

test("every short path reads back to what it was made from", () => {
  assert.deepEqual(parseShortKey(["ahmed"]), { kind: "profile", name: "ahmed" });
  assert.deepEqual(parseShortKey(["ahmed", "stats"]), { kind: "stats", who: "ahmed" });
  assert.deepEqual(parseShortKey(["t4607"]), { kind: "work", type: "tv", id: 4607 });
  assert.deepEqual(parseShortKey(["m550"]), { kind: "work", type: "movie", id: 550 });
  assert.deepEqual(parseShortKey(["l2f1c9a7b3e"]), { kind: "list", prefix: "2f1c9a7b3e" });
  assert.deepEqual(parseShortKey(["ahmed", "t4607"]), { kind: "review", who: "ahmed", type: "tv", id: 4607 });
  assert.deepEqual(parseShortKey([USER, "m550"]), { kind: "review", who: USER, type: "movie", id: 550 });
  for (const bad of [[], ["ab"], ["t0"], ["og"], ["ahmed", "x1"], ["a%2Fb"], ["ahmed", "t1", "x"], ["u", "ab"]]) {
    assert.equal(parseShortKey(bad), null, bad.join("/"));
  }
});

test("a list prefix is an index range of uuids", () => {
  assert.deepEqual(listIdRange("2f1c9a7b3e"), {
    lo: "2f1c9a7b-3e00-0000-0000-000000000000",
    hi: "2f1c9a7b-3eff-ffff-ffff-ffffffffffff",
  });
  assert.ok(LIST >= listIdRange("2f1c9a7b3e")!.lo && LIST <= listIdRange("2f1c9a7b3e")!.hi);
  assert.equal(listIdRange("2F1C9A7B3E"), null);
  assert.equal(listIdRange("2f1c"), null);
});

test("a site link that reaches the app opens a native screen or the web layer, never nothing", async () => {
  const { siteLinkOf } = await import("./shareLink.ts");
  const L = "2f1c9a7b-3e4d-4a5b-8c6d-7e8f9a0b1c2d";
  assert.deepEqual(siteLinkOf("https://loopztv.com/show/4607"), { kind: "work", type: "tv", id: 4607 });
  assert.deepEqual(siteLinkOf("https://www.loopztv.com/s/m550?l=en"), { kind: "work", type: "movie", id: 550 });
  assert.deepEqual(siteLinkOf("https://loopztv.com/u/Ahmed?tab=reviews"), { kind: "profile", name: "ahmed" });
  assert.deepEqual(siteLinkOf("https://loopztv.com/s/ahmed"), { kind: "profile", name: "ahmed" });
  assert.deepEqual(siteLinkOf("https://loopztv.com/s/u/t4607"), { kind: "profile", name: "t4607" });
  assert.deepEqual(siteLinkOf("https://loopztv.com/u/ahmed/stats/"), { kind: "stats", who: "ahmed" });
  assert.deepEqual(siteLinkOf("https://loopztv.com/s/ahmed/stats"), { kind: "stats", who: "ahmed" });
  assert.deepEqual(siteLinkOf(`https://loopztv.com/lists/${L.toUpperCase()}`), { kind: "list", id: L });
  assert.deepEqual(siteLinkOf("https://loopztv.com/s/l2f1c9a7b3e"), { kind: "web", path: "/s/l2f1c9a7b3e" });
  assert.deepEqual(siteLinkOf("https://loopztv.com/s/ahmed/t4607?r=1"), { kind: "web", path: "/s/ahmed/t4607?r=1" });
  assert.deepEqual(siteLinkOf("https://loopztv.com/lists/new"), { kind: "web", path: "/lists/new" });
  assert.deepEqual(siteLinkOf("https://loopztv.com/u/ahmed/followers"), { kind: "web", path: "/u/ahmed/followers" });
  assert.deepEqual(siteLinkOf("https://loopztv.com"), { kind: "web", path: "/" });
  for (const no of ["com.loopztv.app://w/title?k=tv&id=1", "/u/ahmed", "https://evil.com/loopztv.com/u/x", "https://loopztv.com.evil.com/u/x", "", null]) {
    assert.equal(siteLinkOf(no), null, String(no));
  }
});
