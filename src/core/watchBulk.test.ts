import { test } from "node:test";
import assert from "node:assert/strict";
import { BULK_MIN, bulkGroups, isNoonStamp } from "./watchBulk.ts";

type R = { show: number; at: string };
const rows = (show: number, at: string, n: number): R[] => Array.from({ length: n }, () => ({ show, at }));

test("T649 — six episodes of one show stamped in the same minute are a bulk mark; fewer, other shows noon or midnight stamps are not", () => {
  const all: R[] = [
    ...rows(94997, "2026-11-29T16:20:33.120+00:00", 11),
    ...rows(1399, "2026-11-29T16:20:33.120+00:00", BULK_MIN - 1),
    ...rows(60625, "2026-11-28T12:00:00+00:00", 8),
    ...rows(37854, "2026-03-01T00:00:00+00:00", 9),
    { show: 94997, at: "2026-11-29T16:25:10.000+00:00" },
  ];
  const g = bulkGroups(all, (r) => r.show, (r) => r.at);
  assert.equal(g.size, 1);
  assert.equal([...g.values()][0].length, 11);
  assert.equal(isNoonStamp("2026-08-04T12:00:00+00:00"), true);
  assert.equal(isNoonStamp("2026-08-04T12:00:01+00:00"), false);
});
