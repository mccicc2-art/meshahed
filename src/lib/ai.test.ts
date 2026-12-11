import { test } from "node:test";
import assert from "node:assert/strict";
import { aiSuggestTitles, aiWriteJson, type AiAnswerInfo } from "./ai.ts";

/* M-32 — سلوكُ السلسلة عند النفاد والضغط، بجلبٍ مزيَّف: كلُّ ردٍّ مكتوبٌ مسبقاً، والنموذجُ يُقرأ من العنوان */
type Reply = number | { text: string };
function fakeFetch(plan: Record<string, Reply[]>, calls: string[]) {
  return (async (url: string | URL) => {
    const model = decodeURIComponent(String(url).split("/models/")[1].split(":")[0]);
    calls.push(model);
    const next = plan[model]?.shift() ?? 500;
    if (typeof next === "number") return new Response("{}", { status: next });
    const body = { candidates: [{ content: { parts: [{ text: next.text }] } }] };
    return new Response(JSON.stringify(body), { status: 200 });
  }) as typeof fetch;
}

const real = globalThis.fetch;
process.env.GEMINI_API_KEY = "test-key";
delete process.env.GEMINI_MODEL;
const FIRST = "gemini-3.8-flash";
const LITE = "gemini-3.5-flash-lite";

test("the last model is asked once more after a fast 503, and its answer is used", async () => {
  const calls: string[] = [];
  globalThis.fetch = fakeFetch({ [FIRST]: [503], [LITE]: [503, { text: '{"ok":1}' }] }, calls);
  try {
    assert.deepEqual(await aiWriteJson("p"), { ok: 1 });
    assert.deepEqual(calls, [FIRST, LITE, LITE]);
  } finally {
    globalThis.fetch = real;
  }
});

test("the last model is retried only once", async () => {
  const calls: string[] = [];
  globalThis.fetch = fakeFetch({ [FIRST]: [503], [LITE]: [503, 503, { text: '{"ok":1}' }] }, calls);
  try {
    assert.equal(await aiWriteJson("p"), undefined);
    assert.deepEqual(calls, [FIRST, LITE, LITE]);
  } finally {
    globalThis.fetch = real;
  }
});

test("a key refusal is not retried", async () => {
  const calls: string[] = [];
  globalThis.fetch = fakeFetch({ [FIRST]: [403] }, calls);
  try {
    assert.equal(await aiWriteJson("p"), undefined);
    assert.deepEqual(calls, [FIRST]);
  } finally {
    globalThis.fetch = real;
  }
});

test("a model that answered 429 is skipped for the next call, and the rank stays the full-chain one", async () => {
  const calls: string[] = [];
  const titles = '[{"title":"Dune","year":2021,"type":"movie"}]';
  globalThis.fetch = fakeFetch({ [FIRST]: [429], [LITE]: [{ text: titles }, { text: titles }] }, calls);
  try {
    const one: AiAnswerInfo = { model: 0, tries: 0 };
    assert.equal((await aiSuggestTitles("a desert planet", {}, one))?.length, 1);
    assert.deepEqual(calls, [FIRST, LITE]);
    assert.equal(one.model, 2);
    const two: AiAnswerInfo = { model: 0, tries: 0 };
    assert.equal((await aiSuggestTitles("a desert planet", {}, two))?.length, 1);
    /* الثاني لم يطرق الأوّل: حصّتُه نفدت قبل ثوانٍ */
    assert.deepEqual(calls, [FIRST, LITE, LITE]);
    assert.equal(two.model, 2);
    assert.equal(two.tries, 1);
  } finally {
    globalThis.fetch = real;
  }
});
