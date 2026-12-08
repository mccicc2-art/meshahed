import { test } from "node:test";
import assert from "node:assert/strict";
import { detailOf, membersAr, nameOf, sectionsOf, watchesAr, worksAr, type LinkStats } from "./linkStats.ts";

/* كما أجابت القاعدةُ ٨ ديسمبر (قراءةٌ فقط) */
const S: LinkStats = {
  at: "2026-12-08T11:41:28Z",
  members: 266,
  any: 28,
  groups: { sync: 6, device: 14, import: 8 },
  rows: [
    { group: "device", key: "stremio", members: 10, live: 10, week: 4, items: null, items_week: null },
    { group: "device", key: "emby", members: 1, live: 1, week: 1, items: null, items_week: null },
    { group: "device", key: null as unknown as string, members: 5, live: 5, week: 0, items: null, items_week: null },
    { group: "device", key: "home", members: 1, live: 0, week: 0, items: null, items_week: null },
    { group: "import", key: "letterboxd", members: 3, live: 3, week: 1, items: 2429, items_week: 498 },
    { group: "import", key: "auto", members: 3, live: 2, week: 2, items: 1497, items_week: 70 },
    { group: "import", key: "goodreads", members: 1, live: 1, week: 0, items: 3, items_week: 0 },
    { group: "sync", key: "netflix", members: 4, live: 4, week: 4, items: 18, items_week: 13 },
    { group: "sync", key: "disney", members: 3, live: 3, week: 2, items: 8, items_week: 0 },
  ],
};

test("ثلاثةُ أقسامٍ بترتيبٍ ثابت، والقائمةُ كاملةٌ بأصفارها", () => {
  const ss = sectionsOf(S);
  assert.deepEqual(ss.map((s) => [s.group, s.members]), [["sync", 6], ["device", 14], ["import", 8]]);
  assert.deepEqual(ss[0].rows.map((r) => [r.key, r.members]), [["netflix", 4], ["disney", 3], ["shahid", 0], ["osn", 0], ["prime", 0]]);
  assert.deepEqual(ss[1].rows.slice(0, 4).map((r) => r.key), ["stremio", "emby", "home", "nuvio"]);
  /* مفتاحٌ لا تعرفه هذه النسخة يُعرض باسمه في آخر من يساويه */
  assert.ok(ss[2].rows.some((r) => r.key === "goodreads"));
  assert.equal(nameOf("goodreads"), "goodreads");
  assert.equal(nameOf("auto"), "ملفّ يُتعرَّف على نوعه");
});

test("السطرُ الثاني يقول ما وراء الرقم، والأجهزةُ بلا «أضاف»", () => {
  const ss = sectionsOf(S);
  assert.equal(detailOf(ss[0].rows[0]), "استعمله هذا الأسبوع 4 · سجّل 18 مشاهدة (13 هذا الأسبوع)");
  assert.equal(detailOf(ss[0].rows[1]), "استعمله هذا الأسبوع 2 · سجّل 8 مشاهدات");
  assert.equal(detailOf(ss[1].rows[0]), "استعمله هذا الأسبوع 4");
  assert.equal(detailOf(ss[2].rows[0]), "هذا الأسبوع 1 · في ملفّاتهم 2,429 عملاً");
  /* مفتاحٌ فارغٌ لا يصير سطراً، و«home» سطرٌ باسمه، والموقوفُ يُذكر */
  assert.ok(ss[1].rows.every((r) => typeof r.key === "string"));
  const home = ss[1].rows.find((r) => r.key === "home")!;
  assert.equal(nameOf("home"), "سيرفر منزليّ (نوعه غير محدّد)");
  assert.equal(detailOf(home), "استعمله هذا الأسبوع 0 · موقوف 1");
  assert.equal(detailOf(ss[0].rows[2]), "لم يربطه أحد");
  assert.equal(detailOf(ss[2].rows.find((r) => r.key === "trakt")!), "لم يستورد منه أحد");
});

test("المعدودُ يتبع عددَه", () => {
  assert.deepEqual([0, 1, 2, 3, 10, 11, 103, 2429].map(worksAr), ["لا شيء", "عملاً واحداً", "عملين", "3 أعمال", "10 أعمال", "11 عملاً", "103 أعمال", "2,429 عملاً"]);
  assert.deepEqual([1, 2, 8, 14, 105].map(membersAr), ["عضو واحد", "عضوان", "8 أعضاء", "14 عضواً", "105 أعضاء"]);
  assert.deepEqual([1, 8, 18].map(watchesAr), ["مشاهدةً واحدة", "8 مشاهدات", "18 مشاهدة"]);
});
