import { test } from "node:test";
import assert from "node:assert/strict";
import { allowedTypos, editDistance, nameDistance, shortenQuery } from "./fuzzy.ts";

test("editDistance counts a swap as one step", () => {
  assert.equal(editDistance("revenent", "revenant"), 1);
  assert.equal(editDistance("reveanant", "revenant"), 1);
  assert.equal(editDistance("revenatn", "revenant"), 1);
  assert.equal(editDistance("same", "same"), 0);
});

test("nameDistance matches a word run inside a longer name", () => {
  assert.equal(nameDistance("revenent", "the revenant"), 1);
  assert.equal(nameDistance("breking bad", "breaking bad"), 1);
  assert.ok(nameDistance("revenent", "relocation officers") > 2);
  assert.equal(nameDistance("", "x"), 99);
});

test("allowedTypos grows with length and is zero for short words", () => {
  assert.equal(allowedTypos(4), 0);
  assert.equal(allowedTypos(6), 1);
  assert.equal(allowedTypos(9), 2);
  assert.equal(allowedTypos(14), 3);
});

test("shortenQuery keeps word starts and returns null when nothing changes", () => {
  assert.equal(shortenQuery("Revenent"), "Reven");
  assert.equal(shortenQuery("Breking Bad"), "Breki Bad");
  assert.equal(shortenQuery("Dark"), null);
  assert.equal(shortenQuery("العائدد"), "العائ");
});
