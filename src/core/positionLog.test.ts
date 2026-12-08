import { test } from "node:test";
import assert from "node:assert/strict";
import { positionLogLine } from "./positionLog.ts";

test("one line: source, total, saved first, then reasons in order; zeros dropped", () => {
  assert.equal(positionLogLine("netflix", { nomatch: 2, saved: 3, kept: 1, short: 0, retry: 1 }), "[position] source=netflix n=7 saved=3 kept=1 nomatch=2 retry=1");
  assert.equal(positionLogLine("plex", { short: 1 }), "[position] source=plex n=1 short=1");
  assert.equal(positionLogLine("kodi", {}), "[position] source=kodi n=0");
});

test("no free text reaches the log: unknown shapes become «other» and merge", () => {
  assert.equal(positionLogLine("Net flix!", { "bad reason": 1, "x=y": 2, saved: 1 }), "[position] source=other n=4 saved=1 other=3");
  assert.equal(positionLogLine("emby", { saved: Number.NaN, kept: -2, old: 1.9 }), "[position] source=emby n=1 old=1");
});
