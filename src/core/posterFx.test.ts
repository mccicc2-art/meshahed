import { test } from "node:test";
import assert from "node:assert/strict";
import { posterFxOf, sanitizePosterFx } from "./posterFx.ts";

test("sanitizePosterFx keeps known filters and drops the rest", () => {
  assert.deepEqual(sanitizePosterFx({ movie: "mono", tv: "lava", anime: "fire" }), { movie: "mono", tv: "none", anime: "fire" });
  assert.equal(sanitizePosterFx({ movie: "none" }), undefined);
  assert.equal(sanitizePosterFx("mono"), undefined);
  assert.equal(sanitizePosterFx(null), undefined);
});

test("posterFxOf picks by type, anime by the profile's anime list", () => {
  const fx = { movie: "mono", tv: "ice", anime: "fire" } as const;
  assert.equal(posterFxOf(fx, "movie", false), "mono");
  assert.equal(posterFxOf(fx, "tv", false), "ice");
  assert.equal(posterFxOf(fx, "tv", true), "fire");
  assert.equal(posterFxOf(undefined, "tv", true), "none");
});
