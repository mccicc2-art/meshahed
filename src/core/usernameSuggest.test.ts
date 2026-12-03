import { test } from "node:test";
import assert from "node:assert/strict";
import { baseFromName, randomDigits, usernameCandidates } from "./usernameSuggest.ts";
import { usernameIssue } from "./username.ts";

test("الاسمُ الأوّلُ وحدَه — لا اسمُ العائلة (أحمد «١ب»)", () => {
  assert.equal(baseFromName("Ahmed Al-Harbi"), "ahmed");
  assert.equal(baseFromName("  sara  "), "sara");
});

test("الاسمُ العربيُّ من القائمة، و«عبد الله» كلمتان (أحمد «٢أ»)", () => {
  assert.equal(baseFromName("أحمد الحربي"), "ahmed");
  assert.equal(baseFromName("عبد الله"), "abdullah");
  assert.equal(baseFromName("فاطمة"), "fatima");
  assert.equal(baseFromName("مُحَمَّد"), "mohammed");
});

test("ما لا يُعرف يعود بلا أساس — فيأخذ اسماً محايداً", () => {
  assert.equal(baseFromName("زبرجد"), null);
  assert.equal(baseFromName(""), null);
  assert.equal(baseFromName("Al"), null);
  let seed = 7;
  const rand = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
  const c = usernameCandidates(null, 4, rand);
  assert.equal(c.length, 4);
  for (const n of c) assert.match(n, /^[a-z]+_\d{2,3}$/);
});

test("المرشّحون: الأساسُ أوّلاً ثمّ بأرقام، وكلُّهم سليمو الشكل", () => {
  const c = usernameCandidates("ahmed", 5);
  assert.equal(c[0], "ahmed");
  for (const n of c.slice(1)) assert.match(n, /^ahmed_\d{2,3}$/);
  for (const n of c) assert.equal(usernameIssue(n), null);
  assert.equal(new Set(c).size, c.length);
});

test("الأرقامُ رقمان أو ثلاثة بلا تكرارٍ واحد", () => {
  for (let i = 0; i < 200; i++) {
    const d = randomDigits();
    assert.match(d, /^\d{2,3}$/);
    assert.doesNotMatch(d, /^(.)\1+$/);
  }
});
