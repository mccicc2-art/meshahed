import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanReviewImages } from "./reviewImages.ts";

test("keeps valid TMDB paths and GIF ids, drops the rest", () => {
  const out = cleanReviewImages([
    { k: "tmdb", p: "/abc.jpg" },
    { k: "gif", id: "xYz123" },
    { k: "tmdb", p: "https://evil.example/x.jpg" },
    { k: "gif", id: "../x" },
    { k: "url", p: "/a.jpg" },
    null,
  ]);
  assert.deepEqual(out, [{ k: "tmdb", p: "/abc.jpg" }, { k: "gif", id: "xYz123" }]);
});

test("caps at four and removes duplicates", () => {
  const many = ["/a.jpg", "/a.jpg", "/b.jpg", "/c.jpg", "/d.jpg", "/e.jpg"].map((p) => ({ k: "tmdb", p }));
  const out = cleanReviewImages(many);
  assert.equal(out.length, 4);
  assert.deepEqual(out.map((x) => (x as { p: string }).p), ["/a.jpg", "/b.jpg", "/c.jpg", "/d.jpg"]);
});

test("non-array is empty", () => {
  assert.deepEqual(cleanReviewImages("x"), []);
  assert.deepEqual(cleanReviewImages({ k: "tmdb", p: "/a.jpg" }), []);
});
