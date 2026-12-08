import { test } from "node:test";
import assert from "node:assert/strict";
import { showNextEpisodeCard } from "./nextEpisodeCard.ts";

const out = { watchedCount: 0, following: false, dropped: false };

test("hidden for a show that is not in the library and has nothing watched", () => {
  assert.equal(showNextEpisodeCard(out), false);
  assert.equal(showNextEpisodeCard({ ...out, positions: 0 }), false);
  assert.equal(showNextEpisodeCard({ ...out, positions: null }), false);
});

test("shown for a show in the library («للمشاهدة» or «أكمل المشاهدة») that is not dropped", () => {
  assert.equal(showNextEpisodeCard({ ...out, following: true }), true);
  assert.equal(showNextEpisodeCard({ ...out, following: true, dropped: true }), false);
});

test("shown once one episode is watched (paused included), or when a stop is saved", () => {
  assert.equal(showNextEpisodeCard({ ...out, watchedCount: 1 }), true);
  assert.equal(showNextEpisodeCard({ ...out, positions: 1 }), true);
});

test("T857 — never shown for a dropped show, whatever was watched or saved", () => {
  assert.equal(showNextEpisodeCard({ watchedCount: 1, following: true, dropped: true }), false);
  assert.equal(showNextEpisodeCard({ watchedCount: 5, following: false, dropped: true }), false);
  assert.equal(showNextEpisodeCard({ ...out, dropped: true, positions: 2 }), false);
});
