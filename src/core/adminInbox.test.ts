import { test } from "node:test";
import assert from "node:assert/strict";
import {
  agoAr,
  deployState,
  directedAr,
  errorProblems,
  healthProblems,
  isNoise,
  pendingProblems,
  routeAr,
  stageOf,
  thingsAr,
  timesAr,
  trackOf,
  type ErrorGroup,
} from "./adminInbox.ts";

const NOW = Date.parse("2026-12-08T06:10:00Z");
/* كما ظهرت في تسجيل أحمد ٨ ديسمبر */
const TOP: ErrorGroup[] = [
  { route: "link:trakt", kind: "LinkFail", n: 3, last_at: "2026-12-08T01:27:00Z", sample: "invalid_grant" },
  { route: "/movie/33", kind: "Error", n: 2, last_at: "2026-12-07T13:44:00Z", sample: "غير مسجّل الدخول" },
  { route: "/app/settings", kind: "AppCrash", n: 2, last_at: "2026-12-07T06:02:00Z", sample: "LoopzApp/1.14.1 settings: TypeError: Cannot r" },
  { route: "/", kind: "Error", n: 1, last_at: "2026-12-07T09:34:00Z", sample: "غير مسجّل الدخول" },
  { route: "/u/cin", kind: "Error", n: 1, last_at: "2026-12-07T02:23:00Z", sample: "غير مسجّل الدخول" },
];

test("المعدودُ يتبع عددَه", () => {
  assert.deepEqual([1, 2, 3, 10, 11, 103, 111].map(timesAr), ["مرّة واحدة", "مرّتين", "3 مرّات", "10 مرّات", "11 مرّة", "103 مرّات", "111 مرّة"]);
});

test("«قبل» بالساعات ثمّ بالأيّام", () => {
  assert.equal(agoAr("2026-12-08T05:50:00Z", NOW), "قبل أقلّ من ساعة");
  assert.equal(agoAr("2026-12-08T01:27:00Z", NOW), "قبل 5 ساعات");
  assert.equal(agoAr("2026-12-07T06:02:00Z", NOW), "أمس");
  assert.equal(agoAr("2026-12-04T06:02:00Z", NOW), "قبل 4 أيّام");
  assert.equal(agoAr("x", NOW), "");
});

test("زيارةٌ بلا تسجيل دخولٍ ليست عطلاً", () => {
  assert.deepEqual(TOP.map(isNoise), [false, true, false, true, true]);
});

test("تسعةُ «أعطالٍ» في التسجيل مشكلتان", () => {
  const ps = errorProblems(TOP, NOW);
  assert.equal(ps.length, 2);
  const [trakt, crash] = ps;
  assert.equal(trakt.title, "ربط Trakt يفشل عند بعض الأعضاء");
  assert.equal(trakt.what, "فشل 3 مرّات في آخر سبعة أيّام، آخرها قبل 5 ساعات: Trakt رفض تجديد الربط.");
  assert.equal(trakt.go, "تحقّق منه");
  assert.equal(trakt.key, "err:LinkFail:link:trakt");
  assert.equal(crash.key, "err:AppCrash:صفحة الإعدادات");
  assert.equal(crash.title, "صفحة الإعدادات تتعطّل في التطبيق");
  assert.equal(crash.what, "تعطّلت مرّتين في آخر سبعة أيّام، آخرها أمس، في الإصدار 1.14.1.");
  assert.equal(crash.tone, "urgent");
  assert.equal(crash.go, "أصلِح");
  /* الأصلُ الخام محفوظٌ لمن يحتاجه، وليس في أيِّ سطرٍ يراه المالك */
  assert.deepEqual(crash.tech, ["AppCrash · /app/settings · ×2", "LoopzApp/1.14.1 settings: TypeError: Cannot r"]);
  for (const p of ps) assert.doesNotMatch(`${p.title} ${p.what} ${p.effect} ${p.fix}`, /invalid_grant|TypeError|LinkFail|AppCrash|\/app\//);
});

test("خطأٌ عابرٌ مرّةً واحدةً لا يُعرض، وتعطّلُ التطبيق مرّةً يُعرض", () => {
  const one = (kind: string): ErrorGroup => ({ route: "/discover", kind, n: 1, last_at: "2026-12-08T05:00:00Z", sample: "boom" });
  assert.equal(errorProblems([one("Error")], NOW).length, 0);
  const crash = errorProblems([one("AppCrash")], NOW);
  assert.equal(crash.length, 1);
  assert.equal(crash[0].tone, "important");
  const many = errorProblems([{ ...one("Error"), n: 6 }], NOW)[0];
  assert.equal(many.title, "خطأ يتكرّر في صفحة اكتشف");
  assert.equal(many.tone, "important");
});

test("المسارُ باسمٍ يفهمه المالك", () => {
  assert.equal(routeAr("/app/settings"), "صفحة الإعدادات");
  assert.equal(routeAr("/tv/1399"), "صفحة عمل");
  assert.equal(routeAr("/"), "الصفحة الرئيسيّة");
  assert.equal(routeAr("/zzz/unknown"), "صفحة في لوبز");
});

test("توصياتُ الحماية بلغة المالك، والخامُ في التفاصيل", () => {
  const ps = healthProblems([
    { id: "initplan", sev: "high", title: "4 سياسةً تُعيد تقييم auth.uid() لكلِّ صفّ", why: "w", fix: "تغليفُ auth.uid() بـselect" },
    { id: "retention", sev: "med", title: "لا وظيفةَ حذفٍ دوريّ — 14 جداولَ تنمو بلا حدّ", why: "w", fix: "f" },
    { id: "definer-anon", sev: "med", title: "107 دالّةَ definer ينفّذها anon", why: "w", fix: "f" },
    { id: "idx", sev: "low", title: "151 فهرساً لم يُقرأ قطّ", why: "w", fix: "لا يُحذف شيءٌ الآن" },
    { id: "brand-new", sev: "high", title: "شيءٌ جديد", why: "w", fix: "f" },
  ]);
  assert.deepEqual(ps.map((p) => p.key), ["health:initplan", "health:retention", "health:definer-anon", "health:brand-new"]);
  assert.equal(ps[0].title, "4 من قواعد الحماية تزيد عمل قاعدة البيانات");
  assert.equal(ps[1].title, "14 من الجداول تكبر بلا تنظيف دوريّ");
  assert.equal(ps[2].title, "107 من وظائف القاعدة يستطيع الزائر تشغيلها");
  assert.equal(ps[0].go, "وافق");
  assert.equal(ps[0].kind, "sql");
  /* ثغرةٌ بلا قالبٍ لا تُخفى ولا يُدَّعى فهمُها */
  assert.equal(ps[3].title, "توصية تقنيّة جديدة");
  assert.equal(ps[3].go, "تحقّق منه");
  for (const p of ps) assert.doesNotMatch(`${p.title} ${p.what} ${p.effect} ${p.fix}`, /auth\.uid|definer|anon|select|security\*/);
  assert.match(ps[0].tech.join(" "), /auth\.uid/);
});

test("ما وُجّه فيه لا يعود، والباقي الأهمُّ أوّلاً", () => {
  const all = [...healthProblems([{ id: "retention", sev: "med", title: "14", why: "", fix: "" }]), ...errorProblems(TOP, NOW)];
  assert.deepEqual(pendingProblems(all, null).map((p) => p.tone), ["urgent", "important", "later"]);
  const left = pendingProblems(all, [{ key: "err:AppCrash:صفحة الإعدادات", status: "approved" }, { key: "health:retention", status: "rejected" }]);
  assert.deepEqual(left.map((p) => p.key), ["err:LinkFail:link:trakt"]);
});

test("ما نظر فيه المنفّذُ ولم يفتح له مهمّةً لا «ينتظر البناء»", () => {
  const it = (id: string, status: string, task_id: number | null = null) => ({ id, status, task_id });
  const pending = new Set(["A-1"]);
  assert.equal(stageOf(it("A-1", "approved"), pending), "waiting");
  assert.equal(stageOf(it("A-2", "approved"), pending), "recorded");
  assert.equal(stageOf(it("A-3", "approved", 816), pending), "building");
  assert.equal(stageOf(it("A-4", "in_queue", 816), pending, new Set([816])), "ready");
  assert.equal(stageOf(it("A-5", "deferred"), pending), "deferred");
  assert.equal(stageOf(it("A-6", "open"), pending), null);
  const t = trackOf([it("A-1", "approved"), it("A-2", "approved"), it("A-7", "approved"), it("A-4", "in_queue", 1), it("A-6", "open")], pending, new Set([1]));
  assert.deepEqual([t.waiting.length, t.building.length, t.ready.length, t.recorded.length, t.deferred.length], [1, 0, 1, 2, 0]);
});

test("بندٌ في الطابور رُفعت مهمّتُه ليس «جاهزاً للرفع»", () => {
  const it = (task_id: number) => ({ id: `D-${task_id}`, status: "in_queue", task_id });
  const none = new Set<string>();
  assert.equal(stageOf(it(841), none, new Set([841, 842])), "ready");
  assert.equal(stageOf(it(672), none, new Set([841, 842])), "shipped");
  /* طابورٌ لم يُقرأ: لا يُصنَّف */
  assert.equal(stageOf(it(672), none, null), null);
});

test("مساران يُرسمان باسمٍ واحدٍ بطاقةٌ واحدة", () => {
  const ps = errorProblems(
    [
      { route: "/movie/12", kind: "AppCrash", n: 1, last_at: "2026-12-07T06:00:00Z", sample: "LoopzApp/1.14.1 a" },
      { route: "/tv/99", kind: "AppCrash", n: 2, last_at: "2026-12-08T05:00:00Z", sample: "b" },
    ],
    NOW,
  );
  assert.equal(ps.length, 1);
  assert.equal(ps[0].title, "صفحة عمل تتعطّل في التطبيق");
  assert.match(ps[0].what, /^تعطّلت 3 مرّات/);
  assert.equal(ps[0].key, "err:AppCrash:صفحة عمل");
  assert.equal(ps[0].tech.length, 4);
});

test("حالُ المشكلة بعد التوجيه، وعددُ الأمور", () => {
  assert.equal(directedAr(undefined), "تنتظر كلمتك");
  assert.equal(directedAr("approved"), "وجّهت بها — عند المنفّذ");
  assert.equal(directedAr("rejected"), "أغلقتها");
  assert.equal(directedAr("fixed"), "أُصلحت");
  assert.equal(directedAr("closed"), "أُغلقت");
  assert.deepEqual([1, 2, 3, 10, 11, 28].map(thingsAr), ["أمر واحد", "أمران", "3 أمور", "10 أمور", "11 أمراً", "28 أمراً"]);
});

test("رقمُ الدالّة الثقيلة ما قبل علامة النسبة", () => {
  const [p] = healthProblems([{ id: "hot-fn", sev: "high", title: "get_signals_v2 تأكل 34٪ من زمن القاعدة", why: "", fix: "" }]);
  assert.equal(p.what, "تأخذ 34% من زمن قاعدة البيانات كلّه.");
});

test("النشرةُ الحيّةُ الأحدثُ ليست «متأخّرة»", () => {
  const now = Date.parse("2026-12-08T06:10:00Z");
  const c = (message: string, date: string) => ({ commit: { message, committer: { date } } });
  assert.equal(deployState({ status: "identical", commits: [] }, now), "current");
  /* ما رآه أحمد: القراءةُ المحفوظةُ أقدمُ من الحيّ — المقارنةُ تقول «behind» (main خلف الحيّ) فلا تنبيه */
  assert.equal(deployState({ status: "behind", commits: [] }, now), "unknown");
  assert.equal(deployState({ status: "ahead", commits: [c("docs: notes", "2026-12-08T03:00:00Z")] }, now), "current");
  assert.equal(deployState({ status: "ahead", commits: [c("[deploy] Release 460", "2026-12-08T06:02:00Z")] }, now), "deploying");
  assert.equal(deployState({ status: "ahead", commits: [c("x", "2026-12-08T01:00:00Z"), c("[deploy] Release 460", "2026-12-08T05:00:00Z")] }, now), "behind");
  assert.equal(deployState(null, now), "unknown");
});
