import { test } from "node:test";
import assert from "node:assert/strict";
import { NO_ROLE, asWorkSort, roleLine, roleTier, sortWorks, type WorkRole } from "./personWorks.ts";
import { namesQuery, personNorm } from "./personNorm.ts";
import { getDict } from "./i18n.ts";

const ar = getDict("ar");
const en = getDict("en");
const role = (r: Partial<WorkRole>): WorkRole => ({ ...NO_ROLE, ...r });

test("T929 — a lead film role and a long TV role are tier 0; a one-episode guest spot is tier 2", () => {
  assert.equal(roleTier("movie", role({ acted: true, order: 0, character: "Jack Sparrow" })), 0);
  assert.equal(roleTier("tv", role({ acted: true, episodes: 80, character: "Tom Hanson" })), 0);
  assert.equal(roleTier("tv", role({ acted: true, episodes: 1, character: "Guest" })), 2);
  assert.equal(roleTier("movie", role({ acted: true, order: 7 })), 1);
  assert.equal(roleTier("movie", role({ acted: true, order: 30 })), 2);
});

test("T929 — playing oneself is never a big role, directing a film is", () => {
  assert.equal(roleTier("tv", role({ acted: true, episodes: 40, character: "Himself" })), 2);
  assert.equal(roleTier("movie", role({ directed: true })), 0);
  assert.equal(roleTier("tv", role({ directed: true, directedEpisodes: 1 })), 1);
  assert.equal(roleTier("tv", role({ created: true })), 0);
});

test("T929 — the role line names the character, the episodes and the directing", () => {
  assert.equal(roleLine("movie", role({ acted: true, character: "Jack Sparrow" }), ar), "بدور Jack Sparrow");
  assert.equal(roleLine("tv", role({ acted: true, character: "Guest", episodes: 1 }), en), "Guest · 1 episode");
  assert.equal(roleLine("tv", role({ acted: true, character: "Self", episodes: 2 }), ar), "بنفسه · حلقتان");
  assert.equal(roleLine("movie", role({ acted: true, character: "Rango (voice)" }), en), "Rango (voice)");
  assert.equal(roleLine("movie", role({ acted: true, character: "Ed", directed: true }), ar), "بدور Ed · إخراج");
  assert.equal(roleLine("movie", role({ produced: true }), en), "Producer");
  assert.equal(roleLine("movie", role({ acted: true, character: "" }), en), null);
});

test("T929 — biggest roles first, programmes always last, the other two orders on request", () => {
  const rows = [
    { id: "guest", tier: 2, pop: 300, date: "2020-01-01", group: "tv" },
    { id: "show", tier: 0, pop: 900, date: "2024-01-01", group: "show" },
    { id: "lead-old", tier: 0, pop: 50, date: "2003-07-09", group: "movie" },
    { id: "lead-new", tier: 0, pop: 80, date: "2023-05-01", group: "movie" },
  ];
  assert.deepEqual(sortWorks(rows, "roles").map((r) => r.id), ["lead-new", "lead-old", "guest", "show"]);
  assert.deepEqual(sortWorks(rows, "popular").map((r) => r.id), ["guest", "lead-new", "lead-old", "show"]);
  assert.deepEqual(sortWorks(rows, "recent").map((r) => r.id), ["lead-new", "guest", "lead-old", "show"]);
  assert.equal(asWorkSort("nope"), "roles");
  assert.equal(asWorkSort("recent"), "recent");
});

test("T929 — Arabic names match across spelling variants, and a name opens works only when it is the name", () => {
  assert.equal(personNorm("جـونّي دِيب"), "جوني ديب");
  assert.equal(personNorm("دیب"), "ديب");
  assert.equal(personNorm("Penélope Cruz"), "penelope cruz");
  assert.equal(personNorm("أحمد إمام"), "احمد امام");
  assert.ok(namesQuery("Johnny Depp", "johnny depp"));
  assert.ok(namesQuery("Johnny Depp", "johnny dep"));
  assert.ok(!namesQuery("Johnny Depp", "johnny"));
  assert.ok(!namesQuery("Breaking", "breaking bad"));
});
