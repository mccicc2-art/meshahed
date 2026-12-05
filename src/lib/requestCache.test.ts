import { test } from "node:test";
import assert from "node:assert/strict";
import { requestCache } from "./requestCache.ts";

test("inside a request: same args share one call, different args do not", async () => {
  const memo = new Map<unknown, unknown>();
  let calls = 0;
  const read = requestCache(async (id: string, n: number) => (calls++, `${id}:${n}`), () => memo);
  const [a, b, c] = await Promise.all([read("me", 1), read("me", 1), read("me", 2)]);
  assert.deepEqual([a, b, c], ["me:1", "me:1", "me:2"]);
  assert.equal(calls, 2);
});

test("no-arg readers share one call; clearing the memo forces a fresh read", async () => {
  const memo = new Map<unknown, unknown>();
  let calls = 0;
  const profile = requestCache(async () => (calls++, { v: calls }), () => memo);
  const p1 = await profile();
  const p2 = await profile();
  assert.equal(p1, p2);
  assert.equal(calls, 1);
  memo.clear();
  assert.deepEqual(await profile(), { v: 2 });
});

test("two readers never share entries", async () => {
  const memo = new Map<unknown, unknown>();
  const a = requestCache(async () => "a", () => memo);
  const b = requestCache(async () => "b", () => memo);
  assert.deepEqual([await a(), await b()], ["a", "b"]);
});

test("object args match by identity, as in React", async () => {
  const memo = new Map<unknown, unknown>();
  let calls = 0;
  const read = requestCache(async (o: { x: number }) => (calls++, o.x), () => memo);
  const o = { x: 1 };
  await read(o);
  await read(o);
  await read({ x: 1 });
  assert.equal(calls, 2);
});

test("separate requests do not share", async () => {
  let calls = 0;
  const m1 = new Map<unknown, unknown>();
  const m2 = new Map<unknown, unknown>();
  let cur = m1;
  const read = requestCache(async () => (calls++, "x"), () => cur);
  await read();
  cur = m2;
  await read();
  assert.equal(calls, 2);
});
