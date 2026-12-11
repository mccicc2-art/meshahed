import { test } from "node:test";
import assert from "node:assert/strict";
import { applyFormat, clampReview, hasMarkup, parseReview, plainReview, reviewMentions, visibleLength } from "./reviewMarkup.ts";

test("inline marks: bold, italic, spoiler, nested, and lone marks stay text", () => {
  const [l] = parseReview("أ **عريض** و*مائل* و||حرق **عريض**||");
  assert.deepEqual(l.spans, [
    { text: "أ " },
    { text: "عريض", bold: true },
    { text: " و" },
    { text: "مائل", italic: true },
    { text: " و" },
    { text: "حرق ", spoiler: true },
    { text: "عريض", spoiler: true, bold: true },
  ]);
  assert.deepEqual(parseReview("5 * 3 = 15 **")[0].spans, [{ text: "5 * 3 = 15 **" }]);
  assert.equal(hasMarkup("مراجعة عادية بلا تنسيق"), false);
});

test("quote and list lines", () => {
  const lines = parseReview("> اقتباس\n- بند\n• بند٢\nعادي");
  assert.deepEqual(lines.map((l) => l.kind), ["quote", "item", "item", "para"]);
});

test("plain text hides spoilers by default and counts visible length", () => {
  assert.equal(plainReview("النهاية: ||يموت|| **مذهل**"), "النهاية: ▒▒▒ مذهل");
  assert.equal(plainReview("النهاية: ||يموت||", { spoiler: "drop" }), "النهاية:");
  assert.equal(visibleLength("**ab** *c* ||d||"), "ab c d".length);
});

test("mentions are read once, lowercased", () => {
  assert.deepEqual(reviewMentions("مع @Khld و@khld وabc@x.com و@ab"), ["khld"]);
});

test("toolbar wraps and unwraps the selection, and toggles line prefixes", () => {
  const a = applyFormat("hello world", { start: 6, end: 11 }, "bold");
  assert.equal(a.text, "hello **world**");
  assert.deepEqual(a.cursor, { start: 8, end: 13 });
  assert.equal(applyFormat(a.text, a.cursor, "bold").text, "hello world");
  assert.deepEqual(applyFormat("ab", { start: 1, end: 1 }, "spoiler"), { text: "a||||b", cursor: { start: 3, end: 3 } });
  const q = applyFormat("one\ntwo", { start: 5, end: 5 }, "quote");
  assert.equal(q.text, "one\n> two");
  assert.equal(applyFormat(q.text, q.cursor, "quote").text, "one\ntwo");
});

test("clamp keeps visible length within 2000 and raw within the cap", () => {
  const long = "**" + "أ".repeat(2100) + "**";
  const c = clampReview(long);
  assert.ok(visibleLength(c) <= 2000);
  assert.ok(c.length <= 2600);
  assert.equal(clampReview("**قصير**"), "**قصير**");
});

test("asterisks inside words, sums and links stay text; clamp never leaves a spoiler open", () => {
  assert.equal(hasMarkup("2*3*4 و a*b*c"), false);
  assert.equal(hasMarkup("https://x.com/a*b*c"), false);
  assert.equal(hasMarkup("رأي *مائل* هنا"), true);
  const c = clampReview("أ".repeat(1990) + " ||" + "س".repeat(100) + "||");
  assert.equal(c.includes("||"), false);
});
