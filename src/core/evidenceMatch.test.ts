import { test } from "node:test";
import assert from "node:assert/strict";
import { decideWork, narrowByCast, narrowByLang, narrowByYear, withoutTail, type EvCand } from "./evidenceMatch.ts";

const office: EvCand[] = [
  { id: 2316, year: 2005, lang: "en" }, // The Office (US)
  { id: 2996, year: 2001, lang: "en" }, // The Office (UK)
  { id: 99999, year: 2019, lang: "hi" }, // The Office (India)
];
const castOf = new Map<number, string[]>([
  [2316, ["Steve Carell", "Rainn Wilson", "John Krasinski", "Jenna Fischer", "Craig Robinson"]],
  [2996, ["Ricky Gervais", "Martin Freeman", "Mackenzie Crook", "Lucy Davis", "Stirling Gallacher"]],
  [99999, ["Mukul Chadda", "Gopal Datt", "Samridhi Dewan", "Priyanka Setia", "Sayandeep Sengupta"]],
]);

test("SpongeBob: Netflix year 2011, one exact show from 1999 ⇒ added by the no-year step", () => {
  const v = decideWork([{ id: 387, year: 1999, lang: "en" }], { year: 2011, cast: ["Tom Kenny", "Rodger Bumpass", "Bill Fagerbakke"] }, new Map([[387, ["Tom Kenny", "Bill Fagerbakke", "Rodger Bumpass", "Clancy Brown", "Carolyn Lawrence"]]]));
  assert.deepEqual(v, { pick: 387, via: "noyear" });
});

test("The Office (U.S.) 2012 on Netflix: cast picks the American show, not the year", () => {
  const v = decideWork(office, { year: 2012, cast: ["Steve Carell", "John Krasinski", "Jenna Fischer"] }, castOf);
  assert.deepEqual(v, { pick: 2316, via: "cast" });
});

test("same name, no cast from the platform, two candidates before its year ⇒ nothing added (picker)", () => {
  const v = decideWork(office, { year: 2012 }, null);
  assert.ok("left" in v);
  assert.deepEqual([...v.left].sort(), [2316, 2996]);
});

test("cast that matches no candidate never lets the year decide", () => {
  const v = decideWork(office, { year: 2019, cast: ["Somebody Else", "Another Actor", "Third Person"] }, castOf);
  assert.ok("left" in v);
});

test("a single exact candidate that started after the platform's year is not added", () => {
  const v = decideWork([{ id: 5, year: 2024, lang: "en" }], { year: 2020 }, null);
  assert.deepEqual(v, { left: [5] });
});

test("a single candidate whose cast contradicts the platform (and another year) is shown, not added", () => {
  const v = decideWork([{ id: 7, year: 2001, lang: "en" }], { year: 2015, cast: ["A Person", "B Person", "C Person"] }, new Map([[7, ["X One", "Y Two", "Z Three", "W Four", "V Five"]]]));
  assert.deepEqual(v, { left: [7] });
});

test("a single candidate in the platform's year stays a match even with transliterated cast", () => {
  const v = decideWork([{ id: 8, year: 2023, lang: "ar" }], { year: 2023, cast: ["Mohamed Anwar", "Entsar", "Mariam El Gendy"] }, new Map([[8, ["Mohammed Anwar", "Intisar", "Mariam Elgendy", "X", "Y"]]]));
  assert.deepEqual(v, { pick: 8, via: "year" });
});

test("narrowByYear: exactly one candidate in the platform's year", () => {
  assert.deepEqual(narrowByYear(office, 2005), { pick: 2316, via: "year" });
});

test("narrowByCast: a tie keeps both", () => {
  const tie = new Map<number, string[]>([
    [1, ["Same Actor", "Other"]],
    [2, ["Same Actor", "Another"]],
  ]);
  assert.deepEqual(narrowByCast([1, 2], ["Same Actor"], tie), { left: [1, 2] });
});

test("narrowByCast: a candidate with unknown cast blocks a verdict for the other", () => {
  const part = new Map<number, string[]>([[1, ["Steve Carell"]]]);
  assert.deepEqual(narrowByCast([1, 2], ["Steve Carell"], part), { left: [1, 2] });
});

test("narrowByLang: Shahid's original language separates an Arabic work from a Turkish one", () => {
  const cands: EvCand[] = [
    { id: 1, year: 2020, lang: "ar" },
    { id: 2, year: 2020, lang: "tr" },
  ];
  assert.deepEqual(narrowByLang([1, 2], "ar", cands), { pick: 1, via: "lang" });
});

test("withoutTail strips a platform's bracketed suffix", () => {
  assert.equal(withoutTail("The Office (U.S.)"), "The Office");
  assert.equal(withoutTail("Power Of Love (Arabic)"), "Power Of Love");
  assert.equal(withoutTail("Suits"), null);
  assert.equal(withoutTail("(2019)"), null);
});

test("review #2: a cast pick rejected by the year guard does not fall through to the year step", () => {
  const cands: EvCand[] = [
    { id: 1, year: 2021, lang: "en" },
    { id: 2, year: 2005, lang: "en" },
  ];
  const cast = new Map<number, string[]>([
    [1, ["Ann One", "Bob Two", "Cid Three", "Dee Four", "Eve Five"]],
    [2, ["Zed One", "Yan Two", "Xi Three", "Wu Four", "Vic Five"]],
  ]);
  const v = decideWork(cands, { year: 2019, cast: ["Ann One", "Bob Two", "Cid Three"] }, cast);
  assert.ok("left" in v);
});

test("review #3: a candidate whose known cast contradicts the platform is never picked by year", () => {
  const cands: EvCand[] = [
    { id: 1, year: 2010, lang: "en" },
    { id: 2, year: 2018, lang: "en" },
  ];
  const cast = new Map<number, string[]>([
    [1, ["Zed One", "Yan Two", "Xi Three", "Wu Four", "Vic Five"]],
    [2, []],
  ]);
  const v = decideWork(cands, { year: 2012, cast: ["Ann One", "Bob Two", "Cid Three"] }, cast);
  assert.ok(!("pick" in v) || v.pick !== 1);
});

test("review #4: a cast winner is not overridden by year in favour of a candidate with unknown cast", () => {
  const cands: EvCand[] = [
    { id: 1, year: 2005, lang: "en" },
    { id: 2, year: 2012, lang: "en" },
  ];
  const cast = new Map<number, string[]>([[1, ["Ann One", "Bob Two", "X", "Y", "Z"]]]);
  const v = decideWork(cands, { year: 2012, cast: ["Ann One", "Bob Two"] }, cast);
  assert.ok("left" in v);
});

test("review #7: Netflix show year is soft — it filters but does not pick on its own", () => {
  const v = decideWork(office, { year: 2005, yearSoft: true }, null);
  assert.ok("left" in v);
  const hard = decideWork(office, { year: 2005 }, null);
  assert.deepEqual(hard, { pick: 2316, via: "year" });
});
