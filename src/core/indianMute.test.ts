import { test } from "node:test";
import assert from "node:assert/strict";
import { looksIndian, wantsIndian } from "./indianMute.ts";

const none = { languages: [] as string[], countries: [] as string[] };

test("an Indian work is recognised by language or by India as origin country", () => {
  assert.equal(looksIndian({ original_language: "hi" }), true);
  assert.equal(looksIndian({ original_language: "TA" }), true);
  assert.equal(looksIndian({ original_language: "en", origin_country: ["IN"] }), true);
  assert.equal(looksIndian({ original_language: "en", origin_country: ["US"] }), false);
  assert.equal(looksIndian({ original_language: "ko" }), false);
  assert.equal(looksIndian({}), false);
});

test("only the preferences unlock Indian works — an Indian language or India", () => {
  assert.equal(wantsIndian(none), false);
  assert.equal(wantsIndian({ languages: ["ar", "en"], countries: ["KR"] }), false);
  assert.equal(wantsIndian({ languages: ["te"], countries: [] }), true);
  assert.equal(wantsIndian({ languages: [], countries: ["in"] }), true);
});
