import { test } from "node:test";
import assert from "node:assert/strict";
import { dateFmt } from "./enDate.ts";

/* 🆕 T764 — «Sep» لا «Sept»، وترتيب اليوم قبل الشهر باقٍ */

const sep5 = new Date(Date.UTC(2026, 8, 5));

test("English short month reads Sep, day still before month", () => {
  const s = dateFmt("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(sep5);
  assert.equal(s, "5 Sep");
});

test("month alone (report grid, calendar strip)", () => {
  assert.equal(dateFmt("en-GB", { month: "short", timeZone: "UTC" }).format(sep5), "Sep");
  assert.equal(dateFmt("en-GB", { month: "short", timeZone: "UTC" }).format(new Date(Date.UTC(2026, 7, 1))), "Aug");
});

test("ranges keep each end's own month", () => {
  const f = dateFmt("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  const r = f.formatRange(new Date(Date.UTC(2026, 7, 31)), new Date(Date.UTC(2026, 8, 6)));
  assert.match(r, /31 Aug/);
  assert.match(r, /6 Sep/);
  assert.doesNotMatch(r, /Sept/);
});

test("Arabic and long months are untouched", () => {
  const ar = { day: "numeric", month: "short", timeZone: "UTC" } as const;
  assert.equal(dateFmt("ar", ar).format(sep5), new Intl.DateTimeFormat("ar", ar).format(sep5));
  const long = { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" } as const;
  assert.equal(dateFmt("en-GB", long).format(sep5), "5 September 2026");
});
