import { test } from "node:test";
import assert from "node:assert/strict";
import { cronAllowed } from "./cronAuth.ts";

const SECRET = "a-long-enough-secret-123";

test("only the exact bearer secret passes", () => {
  assert.equal(cronAllowed(`Bearer ${SECRET}`, SECRET), true);
  assert.equal(cronAllowed(`Bearer ${SECRET}x`, SECRET), false);
  assert.equal(cronAllowed(SECRET, SECRET), false);
  assert.equal(cronAllowed(null, SECRET), false);
});

test("no secret set, or a short one, refuses everything", () => {
  assert.equal(cronAllowed("Bearer ", undefined), false);
  assert.equal(cronAllowed("Bearer undefined", undefined), false);
  assert.equal(cronAllowed("Bearer short", "short"), false);
});
