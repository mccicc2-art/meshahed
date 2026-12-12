import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import {
  ADMIN_TABS,
  countDecisions,
  isAdminTabKey,
  locateAdmin,
  peopleAsks,
  sectionStatus,
  tabRoot,
  tabWaiting,
  type AdminStatusInput,
} from "./adminNav.ts";

const full: AdminStatusInput = {
  counts: { partners: 1, verify: 0, payouts: 2, suspended: 0, reports: 0, testers_missing: 4, feedback: 0 },
  pulse: { members: 243, newToday: 40, activeToday: 68, errors24h: 5, paidNow: 1 },
  decisions: 5,
  live: { errors: 2, health: 4, pending: 3 },
  agents: { total: 12, paused: 1 },
};
const none: AdminStatusInput = { counts: null, pulse: null, decisions: null, live: null, agents: null };

test("أربعة تبويبات، وكلُّ قسمٍ في تبويبٍ واحد بمفتاحٍ ومسارٍ لا يتكرّران", () => {
  assert.deepEqual(ADMIN_TABS.map((t) => t.key), ["follow", "decide", "people", "tools"]);
  const all = ADMIN_TABS.flatMap((t) => t.sections);
  assert.equal(all.length, 17);
  assert.equal(new Set(all.map((s) => s.key)).size, all.length);
  const paths = all.flatMap((s) => [s.href, ...(s.also ?? [])]);
  assert.equal(new Set(paths).size, paths.length);
});

test("لكلِّ قسمٍ وكلِّ عنوانٍ قديمٍ صفحةٌ على القرص — سطرٌ يفتح ٤٠٤ ليس قسماً", () => {
  const file = (href: string) => `src/app${href}/page.tsx`;
  for (const t of ADMIN_TABS)
    for (const s of t.sections) for (const h of [s.href, ...(s.also ?? [])]) assert.equal(existsSync(file(h)), true, h);
  assert.equal(existsSync("src/app/admin/tab/[key]/page.tsx"), true);
});

test("ما يفتحه التبويب قسمٌ فيه أو صفحةُ عناوينه", () => {
  for (const t of ADMIN_TABS) {
    const at = locateAdmin(t.home);
    assert.equal(at.tab.key, t.key);
    if (t.home !== tabRoot(t.key)) assert.equal(at.section?.key, t.sections[0].key);
    else assert.equal(at.section, null);
  }
});

test("المسارُ يهبط على قسمه", () => {
  assert.equal(locateAdmin("/admin/users").section?.key, "users");
  assert.equal(locateAdmin("/admin/users?q=x&u=1").section?.key, "users");
  assert.equal(locateAdmin("/admin/users/").tab.key, "people");
  assert.equal(locateAdmin("/admin/subscriptions").tab.key, "people");
  assert.equal(locateAdmin("/admin/agents").tab.key, "decide");
  assert.equal(locateAdmin("/admin/home").section?.key, "home");
});

test("الصفحاتُ التي دُمجت تفتح قسمَها الجديد", () => {
  assert.equal(locateAdmin("/admin/metrics").section?.key, "home");
  assert.equal(locateAdmin("/admin/payouts").section?.key, "partners");
  assert.equal(locateAdmin("/admin/verify").section?.key, "partners");
  /* ٨٤٣ — «البنود» دُمجت في صندوق القرارات */
  assert.equal(locateAdmin("/admin/items").section?.key, "command");
  assert.equal(locateAdmin("/admin/items?state=approved").section?.key, "command");
});

test("«/admin» وحدَها هي الاستقرار — لا بادئةَ كلِّ مسار", () => {
  assert.equal(locateAdmin("/admin").section?.key, "overview");
  assert.equal(locateAdmin("/admin/").section?.key, "overview");
  assert.notEqual(locateAdmin("/admin/health").section?.key, "overview");
});

test("صفحةُ العناوين بلا قسمٍ مفتوح، ومفتاحٌ غريبٌ لا يُقبل", () => {
  assert.deepEqual([locateAdmin("/admin/tab/people").tab.key, locateAdmin("/admin/tab/people").section], ["people", null]);
  assert.equal(isAdminTabKey("tools"), true);
  assert.equal(isAdminTabKey("x"), false);
  /* مسارٌ لا تعرفه الخريطة لا يفتح قسماً ليس له */
  assert.equal(locateAdmin("/admin/users2").section, null);
  assert.equal(locateAdmin("/admin/tab/x").section, null);
  assert.deepEqual([locateAdmin("/admin/tab/people/").tab.key, locateAdmin("/admin/tab/people/").section], ["people", null]);
  assert.equal(locateAdmin("/admin/tab").section, null);
});

test("سطرُ القسم يكتب ما ينتظر شارةً، وما لا ينتظر كلاماً", () => {
  assert.deepEqual(sectionStatus("testers", full), { waiting: 4, text: "لم يدخلوا اليوم" });
  assert.deepEqual(sectionStatus("reports", full), { text: "لا بلاغ ينتظر" });
  assert.deepEqual(sectionStatus("partners", full), { waiting: 3, inInbox: true, text: "بانتظار قرارك" });
  assert.deepEqual(sectionStatus("command", full), { waiting: 5, text: "تنتظر كلمتك" });
  assert.deepEqual(sectionStatus("command", { ...full, decisions: 0 }), { text: "لا شيء ينتظرك" });
  assert.equal(sectionStatus("users", full)?.text, "المجموع: 243 · جدد اليوم: 40");
  /* ما يحسبه الصندوقُ مشكلةً، لا عدّادُ السجلّ الذي نصفُه زياراتٌ بلا تسجيل دخول */
  assert.equal(sectionStatus("overview", full)?.text, "مشاكل هذا الأسبوع: 2");
  assert.equal(sectionStatus("overview", { ...full, live: { errors: 0, health: 0, pending: 0 } })?.text, "لا مشاكل هذا الأسبوع");
  assert.equal(sectionStatus("health", full)?.text, "توصيات: 4");
  /* قراءةُ الأعطال تعذّرت وقراءةُ الحماية وصلت: الأوّلُ بلا سطر، لا «لا مشاكل» */
  assert.equal(sectionStatus("overview", { ...full, live: { errors: null, health: 4, pending: 4 } }), null);
  assert.equal(sectionStatus("agents", full)?.text, "يعمل: 11 · موقوف: 1");
  assert.equal(sectionStatus("home", full)?.text, "نشطون اليوم: 68");
  assert.equal(sectionStatus("subscriptions", full)?.text, "مدفوعة الآن: 1");
  assert.deepEqual(sectionStatus("feedback", { ...full, counts: { ...full.counts!, feedback: 2 } }), { waiting: 2, inInbox: true, text: "لم تُغلق" });
  assert.deepEqual(sectionStatus("feedback", full), { text: "لا ملاحظة مفتوحة" });
  /* 🆕 ٩٨٠ — فشلُ الربط: المفتوحُ انتظارٌ على «المتابعة» لا بطاقةٌ في الصندوق؛ وقبل الهجرة لا سطر */
  assert.deepEqual(sectionStatus("linkfail", { ...full, linkFails: { today: 3, waiting: 2 } }), { waiting: 2, text: "اليوم: 3 · بانتظار الحل" });
  assert.deepEqual(sectionStatus("linkfail", { ...full, linkFails: { today: 0, waiting: 0 } }), { text: "لا فشل اليوم" });
  assert.equal(sectionStatus("linkfail", full), null);
  assert.equal(tabWaiting(ADMIN_TABS[0], { ...full, linkFails: { today: 3, waiting: 2 } }), 2);
  /* قسمُ أدواتٍ لا رقمَ رخيصاً له: الاسمُ وحدَه */
  assert.equal(sectionStatus("links", full), null);
});

test("قراءةٌ تعذّرت لا تُكتب صفراً", () => {
  for (const t of ADMIN_TABS) for (const s of t.sections) assert.equal(sectionStatus(s.key, none), null);
  /* قاعدةٌ أقدمُ لا ترسل عدّاد الملاحظات: لا سطر، لا «لا ملاحظة مفتوحة» */
  assert.equal(sectionStatus("feedback", { ...full, counts: { ...full.counts!, feedback: undefined } }), null);
});

test("شارةُ التبويب لما ليست له بطاقةٌ في الصندوق، والموقوفون ليسوا انتظاراً", () => {
  const by = Object.fromEntries(ADMIN_TABS.map((t) => [t.key, tabWaiting(t, full)]));
  /* الشركاءُ الثلاثة بطاقةٌ في الصندوق فلا يُعدّون على «الناس»؛ والمختبرون الأربعة لا بطاقةَ لهم فيبقون */
  assert.deepEqual(by, { follow: 0, decide: 5, people: 4, tools: 0 });
  const susp = { ...full, counts: { ...full.counts!, suspended: 3 } };
  assert.equal(tabWaiting(ADMIN_TABS[2], susp), 4);
  assert.match(sectionStatus("users", susp)!.text, /موقوفون: 3$/);
});

test("عددُ بطاقات الصندوق: المفتوحُ، وموافقةُ الرفع واحدة، والمشاكلُ الحيّة، وبطاقةٌ لكلِّ طابورٍ في «الناس»", () => {
  const items = [{ status: "open" }, { status: "approved" }, { status: "deferred" }, { status: "in_queue" }];
  const c0 = { ...full.counts!, partners: 0, payouts: 0 };
  assert.equal(countDecisions({ items_open: items }, [], 0, c0), 1);
  assert.equal(countDecisions({ items_open: items }, [{ task_id: 1 }, { task_id: 2 }], 0, c0), 2);
  assert.equal(countDecisions({ items_open: items, releases_pending: [{ tasks: [1] }] }, [{ task_id: 1 }, { task_id: 2 }], 0, c0), 2);
  assert.equal(countDecisions({ items_open: items, releases_pending: [{ tasks: [1, 2] }] }, [{ task_id: 1 }, { task_id: 2 }], 0, c0), 1);
  assert.equal(countDecisions({ items_open: [] }, [], 0, c0), 0);
  assert.equal(countDecisions({ items_open: items }, [], 3, c0), 4);
  assert.equal(countDecisions({ items_open: [] }, [], 0, full.counts), 1);
  assert.equal(countDecisions({ items_open: [] }, [], 2, { ...full.counts!, reports: 6, feedback: 1 }), 5);
  /* قراءةٌ واحدةٌ تعذّرت: لا عدد — لا «لا شيء ينتظرك» والمعاينةُ معطّلة */
  assert.equal(countDecisions(null, [], 2, full.counts), null);
  assert.equal(countDecisions({ items_open: items }, null, 0, c0), null);
  assert.equal(countDecisions({ items_open: items }, [], null, c0), null);
  assert.equal(countDecisions({ items_open: items }, [], 0, null), null);
  assert.deepEqual(peopleAsks(full.counts).map((a) => [a.key, a.n]), [["partners", 3]]);
  assert.deepEqual(peopleAsks(null), []);
});
