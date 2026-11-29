import { test } from "node:test";
import assert from "node:assert/strict";
import { matchVerdict } from "./matchVerdict.ts";

test("seven bands, edges included, Arabic and English", () => {
  assert.equal(matchVerdict(100, "ar"), "ذوقكما شبه متطابق");
  assert.equal(matchVerdict(95, "ar"), "ذوقكما شبه متطابق");
  assert.equal(matchVerdict(94, "ar"), "توأم ذوق");
  assert.equal(matchVerdict(85, "en"), "Taste twins");
  assert.equal(matchVerdict(84, "ar"), "على نفس الموجة");
  assert.equal(matchVerdict(70, "ar"), "على نفس الموجة");
  assert.equal(matchVerdict(69, "ar"), "متفقين على الزين");
  assert.equal(matchVerdict(55, "en"), "Agree on what matters");
  assert.equal(matchVerdict(54, "ar"), "نص ونص");
  assert.equal(matchVerdict(40, "ar"), "نص ونص");
  assert.equal(matchVerdict(24, "ar"), "ما فيه شي مشترك… للحين");
  assert.equal(matchVerdict(0, "en"), "Worlds apart");
});

test("the shared title enters the 25–39 band only", () => {
  assert.equal(matchVerdict(39, "ar", "Interstellar"), "كل واحد بطريق… إلا Interstellar");
  assert.equal(matchVerdict(25, "en", "Dark"), "Different roads… except Dark");
  assert.equal(matchVerdict(30, "ar", null), "كل واحد بطريق");
  assert.equal(matchVerdict(60, "ar", "Interstellar"), "متفقين على الزين");
  assert.equal(matchVerdict(10, "ar", "Interstellar"), "ما فيه شي مشترك… للحين");
});

test("no tanween in any Arabic verdict (D-R344)", () => {
  for (let p = 0; p <= 100; p++) assert.doesNotMatch(matchVerdict(p, "ar", "X"), /[ً-ٍ]/);
});
