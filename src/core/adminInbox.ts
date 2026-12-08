/**
 * 🆕 **صندوقُ القرارات الواحد** (المهمّة ٨٤٣ · أحمد ٨ ديسمبر، بعد تسجيل شاشةٍ لقسمَي «الاستقرار» و«الأداء والحماية»:
 * «الإدارة مليئة بالطلاسم والمشاكل التي لا يمكن التعامل معها. كيف أصلح الأخطاء وأوجّه بإصلاحها؟ كيف أوافق على التوصيات؟
 * ليه في أكثر من مكان اتخاذ قرار؟»، ثمّ اختار التصميم «أ»: كلُّ مشكلةٍ وتوصيةٍ بطاقةٌ بالعربيّة في «القرارات» وحدَها).
 *
 * 🔴 **ما كان**: قائمةُ الأعطال تعرض `link:trakt · LinkFail · invalid_grant`، و«الثغرات والتوصيات» تعرض «4 سياسة تُعيد تقييم
 * auth.uid() لكلِّ صفّ — العلاج: تغليفُه بـselect في security*.sql». كلاهما للقراءة، بلا زرّ، وبلغةِ من كتب الشيفرة.
 *
 * 🔑 **القاعدة: كلُّ سطرٍ يراه المالكُ رقمٌ مفهوم، أو مشكلةٌ معها زرّ، أو تفصيلٌ تقنيٌّ مطويّ.** هذا الملفُّ يحوّل القراءةَ
 * الخام إلى الثانية: ما يحدث · أثرُه المتوقَّع · حلُّه · اسمُ الزرّ — والأصلُ الخام يبقى في `tech` لمن يحتاجه.
 * 🔑 **والأثرُ «متوقَّع» لا «مقيس»**: نعرف أنّ الصفحة تعطّلت مرّتين، ولا نعرف كم عضواً أُغلق عليه التطبيق.
 * 🔑 **وما لا يُعرف سببُه زرُّه «تحقّق منه» لا «أصلِح»**: `invalid_grant` قد يكون ربطاً انتهى عند العضو لا عطلاً عندنا.
 * ⚖️ **النصوصُ قوالبُ ثابتةٌ هنا لا كتابةُ نموذج**: تُختبر، ولا تتغيّر صياغتُها بين تحميلٍ وآخر.
 */

export type InboxTone = "urgent" | "important" | "later";

export interface InboxProblem {
  /** مفتاحُ التسجيل: به يُعرف أنّ المالك وجّه في هذه المشكلة فلا تعود للظهور */
  key: string;
  tone: InboxTone;
  title: string;
  what: string;
  effect: string;
  fixLabel: "الحلّ" | "الخطوة التالية";
  fix: string;
  go: "أصلِح" | "تحقّق منه" | "وافق";
  kind: "code" | "sql" | "decision";
  severity: "high" | "medium" | "low";
  /** الوكيلُ الذي يتبع له مجالُها — المنفّذُ يقرأ البنود بمصادرها */
  source: "monitor" | "auditor";
  area: string;
  /** الأصلُ الخام: يُطوى تحت «التفاصيل التقنيّة» */
  tech: string[];
}

export const TONE_AR: Record<InboxTone, string> = { urgent: "عاجل", important: "مهمّ", later: "غير مستعجل" };
const TONE_RANK: Record<InboxTone, number> = { urgent: 0, important: 1, later: 2 };

/** «مرّتين» · «3 مرّات» · «12 مرّة» — المعدودُ يتبع عددَه */
export function timesAr(n: number): string {
  if (n === 1) return "مرّة واحدة";
  if (n === 2) return "مرّتين";
  const r = n % 100;
  return r >= 3 && r <= 10 ? `${n} مرّات` : `${n} مرّة`;
}

/** «قبل 3 ساعات» · «أمس» · «قبل 4 أيّام» — تقريبٌ يكفي لسطر، لا توقيتٌ */
export function agoAr(iso: string, nowMs: number): string {
  const h = Math.max(0, Math.round((nowMs - Date.parse(iso)) / 3_600_000));
  if (!Number.isFinite(h)) return "";
  if (h < 1) return "قبل أقلّ من ساعة";
  if (h < 24) return h === 1 ? "قبل ساعة" : h === 2 ? "قبل ساعتين" : h <= 10 ? `قبل ${h} ساعات` : `قبل ${h} ساعة`;
  const d = Math.round(h / 24);
  return d === 1 ? "أمس" : d === 2 ? "قبل يومين" : d <= 10 ? `قبل ${d} أيّام` : `قبل ${d} يوم`; /* T867 — بلا تنوين */
}

const ROUTES: [RegExp, string][] = [
  [/^\/app\/settings/, "صفحة الإعدادات"],
  [/^\/app\b/, "شاشة في التطبيق"],
  [/^\/(movie|tv|title)\//, "صفحة عمل"],
  [/^\/u\//, "صفحة ملفّ شخصيّ"],
  [/^\/lists?\b/, "صفحة القوائم"],
  [/^\/community\b/, "صفحة المجتمع"],
  [/^\/discover\b/, "صفحة اكتشف"],
  [/^\/library\b/, "صفحة المكتبة"],
  [/^\/$/, "الصفحة الرئيسيّة"],
];
/** اسمٌ يفهمه المالك لمسارٍ يعرفه المطوّر؛ والمسارُ الذي لا اسمَ له يُقال «صفحة» والأصلُ في التفاصيل */
export function routeAr(route: string): string {
  return ROUTES.find(([re]) => re.test(route))?.[1] ?? "صفحة في لوبز";
}

const PROVIDERS: Record<string, string> = {
  trakt: "Trakt", simkl: "Simkl", plex: "Plex", emby: "Emby", jellyfin: "Jellyfin", kodi: "Kodi", stremio: "Stremio",
  netflix: "نتفليكس", shahid: "شاهد", osn: "OSN+", prime: "برايم فيديو", disney: "ديزني+", crunchyroll: "كرانشي رول",
};

export interface ErrorGroup {
  route: string;
  kind: string;
  n: number;
  last_at: string;
  sample: string;
}

/**
 * ليس عطلاً: زائرٌ بلا جلسةٍ فتح صفحةً تطلبها فسُجّل «غير مسجّل الدخول» خطأً. أربعةٌ من تسعةٍ في تسجيل أحمد كانت كذلك —
 * وعدّادٌ نصفُه ضجيجٌ يعلّم صاحبَه ألّا يصدّقه.
 */
export function isNoise(e: ErrorGroup): boolean {
  return /غير مسجّل الدخول|not signed in|unauthori[sz]ed|NEXT_REDIRECT|NEXT_NOT_FOUND/i.test(e.sample ?? "");
}

/**
 * مجموعاتُ السجلّ مجمَّعةً بما يراه المالك: `/movie/123` و`/movie/456` كلاهما «صفحة عمل»، فبطاقتان بعنوانٍ واحدٍ تكرارٌ لا معلومة
 * (مراجعةٌ خارجيّة ٨٤٣). الربطُ يبقى بمزوّده (`link:trakt` غيرُ `link:simkl`). العددُ مجموعٌ، والأحدثُ آخرُ مرّة، والأصلُ كلُّه في `tech`.
 */
function groupKey(e: ErrorGroup): string {
  return e.kind === "LinkFail" ? e.route.toLowerCase() : routeAr(e.route);
}
function mergeGroups(top: ErrorGroup[]): (ErrorGroup & { label: string; raw: ErrorGroup[] })[] {
  const by = new Map<string, ErrorGroup & { label: string; raw: ErrorGroup[] }>();
  for (const e of top) {
    if (isNoise(e)) continue;
    const k = `${e.kind}|${groupKey(e)}`;
    const g = by.get(k);
    if (!g) by.set(k, { ...e, label: groupKey(e), raw: [e] });
    else {
      g.n += e.n;
      if (Date.parse(e.last_at) > Date.parse(g.last_at)) g.last_at = e.last_at;
      g.raw.push(e);
    }
  }
  return [...by.values()];
}

/** أعطالُ الأسبوع مشاكلَ مفهومة. خطأٌ عابرٌ مرّةً واحدةً ليس مشكلةً تُعرض على المالك — إلا تعطّلَ التطبيق، فمرّةٌ منه تكفي */
export function errorProblems(top: ErrorGroup[], nowMs: number): InboxProblem[] {
  const out: InboxProblem[] = [];
  for (const e of mergeGroups(top)) {
    const when = agoAr(e.last_at, nowMs);
    const seen = `${timesAr(e.n)} في آخر سبعة أيّام${when ? `، آخرها ${when}` : ""}`;
    const tech = e.raw.flatMap((r) => [`${r.kind} · ${r.route} · ×${r.n}`, r.sample].filter(Boolean));
    /* المفتاحُ بالاسم المجمَّع لا بالمسار، ومقصوصٌ تحت حدِّ السجلّ (٢٠٠) */
    const key = `err:${e.kind}:${e.label}`.slice(0, 190);
    if (e.kind === "AppCrash") {
      const page = routeAr(e.route);
      const ver = /LoopzApp\/([\d.]+)/.exec(e.raw.map((r) => r.sample).join(" "))?.[1];
      out.push({
        key, tech, source: "monitor", area: "stability", kind: "code",
        tone: e.n >= 2 ? "urgent" : "important",
        severity: e.n >= 2 ? "high" : "medium",
        title: `${page} تتعطّل في التطبيق`,
        what: `تعطّلت ${seen}${ver ? `، في الإصدار ${ver}` : ""}.`,
        effect: `من يفتح ${page} قد يُغلق عليه التطبيق.`,
        fixLabel: "الحلّ",
        fix: "يحاول المنفّذ إيجاد السبب وإصلاحه، ثمّ يصلك الإصلاح جاهزاً للرفع.",
        go: "أصلِح",
      });
    } else if (e.kind === "LinkFail") {
      const slug = e.route.replace(/^link:/, "").toLowerCase();
      const name = PROVIDERS[slug] ?? (slug ? slug.charAt(0).toUpperCase() + slug.slice(1) : "خدمة خارجيّة");
      const refused = e.raw.some((r) => /invalid_grant/i.test(r.sample ?? ""));
      out.push({
        key, tech, source: "monitor", area: "linking", kind: "code",
        tone: e.n >= 3 ? "important" : "later",
        severity: e.n >= 3 ? "medium" : "low",
        title: `ربط ${name} يفشل عند بعض الأعضاء`,
        what: `فشل ${seen}${refused ? `: ${name} رفض تجديد الربط` : ""}.`,
        effect: `مشاهداتهم لا تصل من ${name} حتى يُعاد الربط.`,
        fixLabel: "الخطوة التالية",
        fix: "يتحقّق المنفّذ من السبب أوّلاً: قد يكون ربطاً انتهى عند العضو لا عطلاً عندنا.",
        go: "تحقّق منه",
      });
    } else if (e.n >= 2) {
      const page = routeAr(e.route);
      out.push({
        key, tech, source: "monitor", area: "stability", kind: "code",
        tone: e.n >= 5 ? "important" : "later",
        severity: e.n >= 5 ? "medium" : "low",
        title: `خطأ يتكرّر في ${page}`,
        what: `تكرّر ${seen}.`,
        effect: "قد لا تعمل الصفحة كما يجب عند بعض الأعضاء.",
        fixLabel: "الخطوة التالية",
        fix: "يتحقّق المنفّذ من السبب ويعرض عليك الإصلاح قبل البناء.",
        go: "تحقّق منه",
      });
    }
  }
  return out;
}

export interface HealthFinding {
  id: string;
  sev: "high" | "med" | "low";
  title: string;
  why: string;
  fix: string;
}

/**
 * «وافق» على حلٍّ في قاعدة الإنتاج لا يشغّل شيئاً (مراجعةٌ خارجيّة ٨٤٣): الموافقةُ تسجّل الحلّ ويُكتب ملفُّه، وتشغيلُه في الإنتاج
 * بيد المالك (قاعدةُ المشروع). جملةٌ واحدةٌ في كلِّ بطاقةٍ من هذا النوع كي لا يُظنّ الزرُّ يغيّر القاعدة.
 */
const SQL_NOTE = "موافقتك تسجّل الحلّ ويُجهَّز ملفّه، وتشغيله في قاعدة الإنتاج يبقى بيدك.";

type Plain = Pick<InboxProblem, "title" | "what" | "effect" | "fixLabel" | "fix" | "go" | "kind" | "tone" | "severity">;

/**
 * توصياتُ «الأداء والحماية» بلغة المالك. المعرّفُ يأتي من `findingsOf` (مشتقّةٌ من الأرقام فتختفي متى عولجت)، والرقمُ من عنوانها.
 * `idx` غائبةٌ عمداً: توصيتُها «لا يُحذف شيءٌ الآن» — وبطاقةٌ زرُّها لا يفعل شيئاً ضجيج، فتبقى في التفاصيل التقنيّة.
 * ومعرّفٌ لا قالبَ له هنا (ثغرةٌ أُضيفت هناك ولم تُترجم) لا يُخفى: يُعرض بعنوانٍ عامّ وزرِّ «تحقّق منه» وأصلُه في التفاصيل.
 */
const PLAIN: Record<string, (n: string) => Plain> = {
  "hot-fn": (n) => ({
    title: "وظيفة واحدة تستهلك أكثر وقت قاعدة البيانات",
    what: n ? `تأخذ ${n}% من زمن قاعدة البيانات كلّه.` : "تأخذ النصيب الأكبر من زمن قاعدة البيانات.",
    effect: "تُبطئ الصفحات التي تستعملها.",
    fixLabel: "الحلّ", fix: "يعيد المنفّذ كتابتها بطريقة أخفّ، ثمّ تصلك جاهزةً للرفع.",
    go: "أصلِح", kind: "code", tone: "important", severity: "high",
  }),
  initplan: (n) => ({
    title: `${n ? `${n} من ` : ""}قواعد الحماية تزيد عمل قاعدة البيانات`,
    what: "قاعدة البيانات تتحقّق من هويّة العضو عند كلّ سجلّ بدل مرّة واحدة.",
    effect: "لا شيء يراه العضو اليوم، وقد يظهر بطئاً مع النموّ.",
    fixLabel: "الحلّ", fix: `تعديل في هذه القواعد لا يغيّر ما يراه العضو. ${SQL_NOTE}`,
    go: "وافق", kind: "sql", tone: "important", severity: "high",
  }),
  retention: (n) => ({
    title: `${n ? `${n} من ` : ""}الجداول تكبر بلا تنظيف دوريّ`,
    what: "بيانات قديمة لا تُحذف، وجدول واحد فقط يُنظَّف دوريّاً.",
    effect: "حجم قاعدة البيانات يكبر بلا حاجة.",
    fixLabel: "الحلّ", fix: `تنظيف ليليّ لما مضى عليه 180 يوماً، يبدأ بسجلّ زيارات الملفّات. ${SQL_NOTE}`,
    go: "وافق", kind: "sql", tone: "later", severity: "medium",
  }),
  "definer-anon": (n) => ({
    title: `${n ? `${n} من ` : ""}وظائف القاعدة يستطيع الزائر تشغيلها`,
    what: "الحماية داخل كلّ وظيفة سليمة، لكنّ الإذن أوسع من الحاجة.",
    effect: "لا ثغرة مفتوحة اليوم؛ طبقة حماية واحدة بدل اثنتين.",
    fixLabel: "الحلّ", fix: `سحب الإذن عن الزائر دفعةً واحدة. ${SQL_NOTE}`,
    go: "وافق", kind: "sql", tone: "later", severity: "medium",
  }),
  providers: () => ({
    title: "طريقة تسجيل دخول مفعَّلة لم تُقرَّر",
    what: "طريقة تسجيل دخول تعمل ولا تذكرها وثائق لوبز ولا سياسة الخصوصيّة. اسمها في التفاصيل التقنيّة.",
    effect: "طريقة دخول لا يراجعها أحد.",
    fixLabel: "الخطوة التالية", fix: "يعرض عليك المنفّذ الخيارين: تعطيله، أو توثيقه في السياسة.",
    go: "تحقّق منه", kind: "decision", tone: "important", severity: "medium",
  }),
  "search-path": (n) => ({
    title: `${n ? `${n} من ` : ""}وظائف القاعدة ينقصها ضبط أمان`,
    what: "ضبط صغير يمنع خداع الوظيفة بجدول مزروع.",
    effect: "خطر منخفض، ولا أثر على العضو.",
    fixLabel: "الحلّ", fix: `إضافة الضبط إليها. ${SQL_NOTE}`,
    go: "وافق", kind: "sql", tone: "later", severity: "low",
  }),
};
const SILENT = new Set(["idx"]);

export function healthProblems(findings: HealthFinding[]): InboxProblem[] {
  return findings
    .filter((f) => !SILENT.has(f.id))
    .map((f) => {
      /* رقمُ `hot-fn` ما قبل علامة النسبة لا أوّلُ رقمٍ في العنوان: اسمُ الدالّة نفسُه قد يحمل رقماً */
      const n = (f.id === "hot-fn" ? /(\d+(?:\.\d+)?)\s*[٪%]/.exec(f.title)?.[1] : /\d+/.exec(f.title)?.[0]) ?? "";
      const p: Plain =
        PLAIN[f.id]?.(n) ??
        ({
          title: "توصية تقنيّة جديدة",
          what: "قياس الأداء والحماية رصد أمراً لم يُكتب له شرح مبسّط بعد.",
          effect: "غير معروف قبل التحقّق.",
          fixLabel: "الخطوة التالية", fix: "يشرحها المنفّذ ويعرض عليك الحلّ.",
          go: "تحقّق منه", kind: "decision",
          tone: f.sev === "high" ? "important" : "later",
          severity: f.sev === "high" ? "high" : f.sev === "med" ? "medium" : "low",
        } satisfies Plain);
      return { key: `health:${f.id}`, source: "auditor" as const, area: "health", tech: [f.title, f.why, f.fix], ...p };
    });
}

export interface RaisedKey {
  key: string;
  status: string;
}

/** ما وجّه فيه المالك (إصلاحاً أو تأجيلاً أو إغلاقاً) لا يعود إلى «المطلوب منك» — والباقي الأهمُّ أوّلاً */
export function pendingProblems(all: InboxProblem[], raised: RaisedKey[] | null): InboxProblem[] {
  const done = new Set((raised ?? []).map((r) => r.key));
  return all.filter((p) => !done.has(p.key)).sort((a, b) => TONE_RANK[a.tone] - TONE_RANK[b.tone]);
}

/* ——— «ما وجّهت به»: أين وصل كلُّ بند ——— */

export type TrackStage = "waiting" | "building" | "ready" | "shipped" | "recorded" | "deferred";

export const STAGE_AR: Record<TrackStage, string> = {
  ready: "جاهز للرفع",
  building: "يُبنى",
  waiting: "ينتظر المنفّذ",
  deferred: "مؤجَّل",
  shipped: "خرج من طابور الرفع",
  recorded: "قرارات مسجَّلة بلا بناء",
};
/** ترتيبُ العرض: الأقربُ إلى الرفع أوّلاً، وما لا ينتظر شيئاً (رُفع · مسجَّل) آخراً */
export const STAGE_ORDER: TrackStage[] = ["ready", "building", "waiting", "deferred", "shipped", "recorded"];

/**
 * 🔴 كان السطرُ يقول «تنتظر البناء: 28» — والثمانيةُ والعشرون كلُّها نظر فيها المنفّذُ (موافقتُها مستهلَكة) ولم يفتح لها مهمّة:
 * قراراتٌ وتوثيقٌ وتوجيهاتٌ لا كودَ فيها. لن تُبنى أبداً، فتبقى «تنتظر» إلى الأبد وتُخفي ما ينتظر فعلاً.
 * 🔑 فالحَكَمُ **هل ما زالت الموافقةُ تنتظر المنفّذ** (`pendingIds` من `approvals_pending`) لا نوعُ البند: بنودٌ نوعُها `sql`
 * اختير فيها «نوثّقهما» فلا هجرةَ فيها، والنوعُ يكذب.
 */
export function stageOf(
  i: { id: string; status: string; task_id: number | null },
  pendingIds: ReadonlySet<string>,
  /** مهامُّ طابور الرفع الآن (`cmd_queue`)؛ `null` = تعذّرت قراءتُه */
  queued: ReadonlySet<number> | null = null,
): TrackStage | null {
  if (i.status === "deferred") return "deferred";
  /* 🔴 بندٌ «في الطابور» تبقى حالُه كذلك بعد الرفع (المنفّذُ لا يغلقه): ستّةٌ منها رُفعت بين ٣٠ نوفمبر و٧ ديسمبر وكانت ستُكتب
     «جاهز للرفع». الطابورُ نفسُه هو الحَكَم: مهمّتُه فيه = جاهز، وليست فيه = خرج منه (رُفعت أو أُلغيت — لا نعرف أيَّهما من هنا،
     فلا يُكتب «رُفع»). وطابورٌ لم يُقرأ لا يُصنَّف البتّة: لا «جاهز» يُدّعى ولا «خرج» */
  if (i.status === "in_queue") {
    if (!queued) return null;
    return i.task_id != null && queued.has(i.task_id) ? "ready" : "shipped";
  }
  if (i.status !== "approved") return null;
  if (i.task_id != null) return "building";
  return pendingIds.has(i.id) ? "waiting" : "recorded";
}

export function trackOf<T extends { id: string; status: string; task_id: number | null }>(
  items: T[],
  pendingIds: ReadonlySet<string>,
  queued: ReadonlySet<number> | null = null,
): Record<TrackStage, T[]> {
  const out: Record<TrackStage, T[]> = { waiting: [], building: [], ready: [], shipped: [], recorded: [], deferred: [] };
  for (const i of items) {
    const s = stageOf(i, pendingIds, queued);
    if (s) out[s].push(i);
  }
  return out;
}

/** ما آلت إليه مشكلةٌ وجّه فيها المالك — يُكتب بجانبها في «الاستقرار» و«الأداء والحماية» */
export function directedAr(status: string | undefined): string {
  switch (status) {
    case undefined:
      return "تنتظر كلمتك";
    case "approved":
      return "وجّهت بها — عند المنفّذ";
    case "in_queue":
      return "إصلاحها جاهز للرفع";
    case "deferred":
      return "أجّلتها";
    case "rejected":
    case "accepted":
      return "أغلقتها";
    case "fixed":
      return "أُصلحت";
    default:
      /* `closed`: أغلقه المنفّذُ أو أُغلق قراراً مسجَّلاً — قد يكون التحقّقُ بيّن أنّ الخللَ ليس عندنا، فلا يُقال «أُصلحت» */
      return "أُغلقت";
  }
}

/** «أمر واحد» · «أمران» · «3 أمور» · «11 أمراً» */
export function thingsAr(n: number): string {
  if (n === 1) return "أمر واحد";
  if (n === 2) return "أمران";
  const r = n % 100;
  return r >= 3 && r <= 10 ? `${n} أمور` : `${n} أمراً`;
}

/* ——— هل وصل آخرُ رفعٍ إلى الموقع؟ ——— */

export type DeployState = "current" | "deploying" | "behind" | "unknown";

/**
 * 🔴 كان التنبيهُ الأحمر يقول «الإنتاج (a1b64b4) متأخّرٌ عن رأس main (bf76ad3)» والإنتاجُ هو الأحدث: الصفحةُ قارنت بصمتَين
 * بالتساوي، ورأسُ `main` عندها قراءةٌ محفوظةٌ أقدمُ من النشرة نفسِها — فكلُّ اختلافٍ «تأخّر».
 * 🔑 الحكمُ من مقارنة GitHub نفسِها (`compare/<الحيّ>...main`): `main` أمام الحيّ **وفيما بينهما التزامٌ موسومٌ `[deploy]`**
 * مضى عليه ربعُ ساعة = رفعٌ لم يصل. وما دون ربع الساعة بناءٌ في الطريق، والتزامٌ بلا وسمٍ لا يُبنى أصلاً فليس تأخّراً.
 */
export function deployState(
  cmp: { status?: string; commits?: { commit?: { message?: string; committer?: { date?: string } } }[] } | null,
  nowMs: number,
): DeployState {
  if (!cmp || typeof cmp.status !== "string") return "unknown";
  if (cmp.status === "identical") return "current";
  if (cmp.status !== "ahead") return "unknown";
  const tagged = (cmp.commits ?? []).filter((c) => (c.commit?.message ?? "").includes("[deploy]"));
  if (tagged.length === 0) return "current";
  const newest = Math.max(...tagged.map((c) => Date.parse(c.commit?.committer?.date ?? "")).filter(Number.isFinite));
  if (!Number.isFinite(newest)) return "unknown";
  return nowMs - newest > 15 * 60_000 ? "behind" : "deploying";
}
