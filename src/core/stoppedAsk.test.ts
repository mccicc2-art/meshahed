import { test } from "node:test";
import assert from "node:assert/strict";
import { pickStopAsk, stopAskKey, sanitizeStopAsk, addStopAsk, stopAskDays, STOP_ASK_AFTER_MS, STOP_ASK_CAP, type StopAskTarget } from "./stoppedAsk.ts";

const NOW = Date.parse("2026-12-08T12:00:00Z");
const ago = (ms: number) => new Date(NOW - ms).toISOString();
const H = 60 * 60 * 1000;
const pos = (at: string) => ({ seconds: 5464, duration: 10800, source: "kodi", at });
const movie = (id: number, at: string): StopAskTarget => ({ kind: "movie", id, title: `m${id}`, season: null, episode: null, position: pos(at) });
const ep = (id: number, s: number | null, e: number | null, at: string): StopAskTarget => ({ kind: "tv", id, title: `s${id}`, season: s, episode: e, position: pos(at) });

test("nothing is asked before a full day has passed", () => {
  assert.equal(pickStopAsk([movie(1, ago(23 * H))], [], NOW), null);
  assert.equal(pickStopAsk([movie(1, ago(STOP_ASK_AFTER_MS))], [], NOW)?.id, 1);
});

test("the most recent stale stop is asked first, one at a time", () => {
  const got = pickStopAsk([movie(1, ago(72 * H)), ep(2, 1, 4, ago(30 * H)), movie(3, ago(2 * H))], [], NOW);
  assert.equal(got?.id, 2);
  assert.equal(got?.ask_key, stopAskKey(ep(2, 1, 4, ago(30 * H))));
});

test("«still watching» silences that stop only; a new stop of the same title asks again", () => {
  const first = movie(1, ago(50 * H));
  const kept = [stopAskKey(first)!];
  assert.equal(pickStopAsk([first], kept, NOW), null);
  assert.equal(pickStopAsk([movie(1, ago(26 * H))], kept, NOW)?.id, 1);
});

test("an episode without season and number, an unreadable time, and a future time are never asked", () => {
  assert.equal(pickStopAsk([ep(2, null, 3, ago(30 * H))], [], NOW), null);
  assert.equal(pickStopAsk([movie(1, "not a date")], [], NOW), null);
  assert.equal(pickStopAsk([movie(1, ago(-30 * H))], [], NOW), null);
  assert.equal(stopAskKey(movie(1, "not a date")), null);
});

test("keys distinguish episodes and ignore season fields on a movie", () => {
  const at = ago(30 * H);
  assert.notEqual(stopAskKey(ep(2, 1, 4, at)), stopAskKey(ep(2, 1, 5, at)));
  assert.equal(stopAskKey({ ...movie(7, at), season: 3, episode: 9 }), stopAskKey(movie(7, at)));
});

test("stored keys are sanitised, unique and capped, oldest dropped first", () => {
  const good = stopAskKey(movie(1, ago(30 * H)))!;
  assert.deepEqual(sanitizeStopAsk([good, good, "movie-1", 5, "x-1-0-0-1765000000", null]), [good]);
  assert.deepEqual(sanitizeStopAsk("nope"), []);
  let list: string[] = [];
  for (let i = 1; i <= STOP_ASK_CAP + 5; i++) list = addStopAsk(list, `movie-${i}-0-0-1765000000`);
  assert.equal(list.length, STOP_ASK_CAP);
  assert.equal(list[0], "movie-6-0-0-1765000000");
  assert.equal(addStopAsk(list, "bad key").length, STOP_ASK_CAP);
});

test("days since the stop: yesterday from one day, never below one", () => {
  assert.equal(stopAskDays(ago(25 * H), NOW), 1);
  assert.equal(stopAskDays(ago(49 * H), NOW), 2);
  assert.equal(stopAskDays(ago(2 * H), NOW), 1);
  assert.equal(stopAskDays("not a date", NOW), 1);
});
