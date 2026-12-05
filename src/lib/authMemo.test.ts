import { test } from "node:test";
import assert from "node:assert/strict";
import { createTokenMemo } from "./authMemo.ts";

test("same token in flight shares one call", async () => {
  let calls = 0;
  const memo = createTokenMemo<string | null>(10_000);
  const load = async () => {
    calls++;
    await new Promise((r) => setTimeout(r, 5));
    return "user-a";
  };
  const [a, b, c] = await Promise.all([memo("t1", load), memo("t1", load), memo("t1", load)]);
  assert.equal(calls, 1);
  assert.deepEqual([a, b, c], ["user-a", "user-a", "user-a"]);
});

test("different tokens do not share", async () => {
  let calls = 0;
  const memo = createTokenMemo<string | null>(10_000);
  await Promise.all([memo("t1", async () => (calls++, "a")), memo("t2", async () => (calls++, "b"))]);
  assert.equal(calls, 2);
});

test("entry expires after ttl", async () => {
  let t = 0;
  let calls = 0;
  const memo = createTokenMemo<string | null>(1000, 500, () => t);
  await memo("t1", async () => (calls++, "a"));
  t = 999;
  await memo("t1", async () => (calls++, "a"));
  assert.equal(calls, 1);
  t = 1000;
  await memo("t1", async () => (calls++, "a"));
  assert.equal(calls, 2);
});

test("a call still in flight is shared past the ttl, and the ttl counts from its answer", async () => {
  let t = 0;
  let calls = 0;
  let release: (v: string) => void = () => {};
  const memo = createTokenMemo<string | null>(1000, 500, () => t);
  const first = memo("t1", () => {
    calls++;
    return new Promise<string>((r) => (release = r));
  });
  t = 5000;
  const second = memo("t1", async () => (calls++, "other"));
  assert.equal(calls, 1);
  release("a");
  assert.deepEqual([await first, await second], ["a", "a"]);
  t = 5999;
  await memo("t1", async () => (calls++, "a"));
  assert.equal(calls, 1);
  t = 6000;
  await memo("t1", async () => (calls++, "a"));
  assert.equal(calls, 2);
});

test("null and failures are not kept", async () => {
  let calls = 0;
  const memo = createTokenMemo<string | null>(10_000);
  await memo("t1", async () => (calls++, null));
  await memo("t1", async () => (calls++, null));
  assert.equal(calls, 2);
  await assert.rejects(memo("t2", async () => {
    calls++;
    throw new Error("net");
  }));
  await memo("t2", async () => (calls++, "ok"));
  assert.equal(calls, 4);
  assert.equal(memo.size(), 1);
});

test("cap sweeps old entries, then clears", async () => {
  let t = 0;
  const memo = createTokenMemo<string | null>(1000, 3, () => t);
  await memo("a", async () => "1");
  await memo("b", async () => "2");
  t = 2000;
  await memo("c", async () => "3");
  await memo("d", async () => "4");
  assert.equal(memo.size(), 2);
  await memo("e", async () => "5");
  await memo("f", async () => "6");
  assert.ok(memo.size() <= 3);
});
