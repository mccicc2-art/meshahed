/**
 * 🆕 **مشتركو الإدارة** (المهمّة ٧١٨ · أحمد ٢ ديسمبر: «حدث صفحة الادمن بحيث اشوف المشتركين» ثمّ اختار التصميم «ج»).
 *
 * 🔴 **ما كان**: صفحةُ الاشتراكات أعدادٌ وحدَها — «١ مشترك حقيقيّ» ولا اسمَ خلفه، فسأل أحمد «من المشترك؟» وجاء
 * الجوابُ باستعلامٍ يدويّ. والآن الأسماءُ في الصفحة، **مرتَّبةً بما يحتاج نظرَه** لا بالأبجديّة.
 *
 * 🔑 **التصنيفُ في القاعدة لا هنا** (`admin_subscribers`): هو الحدُّ نفسُه الذي يعدّ به `admin_billing_summary`
 * (المتجرُ الحقيقيُّ = `revenuecat` + `production`)، وتصنيفٌ ثانٍ في الواجهة يجعل العنوانَ يقول رقماً والقائمةَ رقماً.
 * هذا الملفُّ **كلماتٌ فقط**: ما يُكتب على البطاقة، بلا قراءةٍ ولا ساعةٍ خفيّة (الوقتُ يُمرَّر).
 */

export type SubscriberGroup = "attention" | "active" | "ended" | "manual";

export type AdminSubscriber = {
  /** معرّفُ صفِّ الاشتراك لا العضو: عضوٌ واحدٌ قد يحمل صفَّين (منحةً واشتراكاً، أو خطّتين)، والمفتاحُ بالعضو يتكرّر */
  id: string;
  grp: SubscriberGroup;
  /** سببُ الحاجة إلى النظر: ألغى التجديد، أو تعذّر تحصيلُ دفعته */
  why: "cancelled" | "payment" | null;
  user_id: string;
  username: string | null;
  nickname: string | null;
  avatar_url: string | null;
  plan: string | null;
  product_id: string | null;
  store: string | null;
  period_type: string | null;
  period_end: string | null;
  via_partner: boolean;
};

/** `total` قبل حدِّ الألف في الدالّة — وما زاد يُقال ولا يُقطع صامتاً */
export type AdminSubscribers = { at: string; total: number; rows: AdminSubscriber[] };

export const GROUP_ORDER: SubscriberGroup[] = ["attention", "active", "ended", "manual"];

/** صفٌّ لا يُعرف صنفُه (دالّةٌ أحدثُ من الواجهة) يُسقط ولا يُرسم في مجموعةٍ ليست له */
export function groupSubscribers(rows: AdminSubscriber[]): Record<SubscriberGroup, AdminSubscriber[]> {
  const out: Record<SubscriberGroup, AdminSubscriber[]> = { attention: [], active: [], ended: [], manual: [] };
  for (const r of rows) if (r && Object.hasOwn(out, r.grp)) out[r.grp].push(r);
  return out;
}

const TIER_AR: Record<string, string> = { plus: "Plus", gold: "Gold" };

/**
 * «Plus شهريّ» — المدّةُ تُقرأ من معرّف المنتج في المتجر (`plus_monthly` · `gold_yearly`)، وما لا يُعرف لا يُخمَّن:
 * منحةٌ يدويّةٌ بلا منتج تُكتب «Plus» وحدَها. والتجربةُ المجّانيّةُ يسمّيها سطرُ البطاقة لا الشارة: شارةٌ بطول
 * «Plus شهريّ · تجربة مجّانيّة» قصّت اسمَ الحساب بجوارها على شاشة ٣٩٠.
 */
export function planLabel(plan: string | null, productId: string | null): string {
  const tier = TIER_AR[(plan ?? "").toLowerCase()] ?? plan ?? "—";
  const p = (productId ?? "").toLowerCase();
  const term = /year|annual/.test(p) ? " سنويّ" : /month/.test(p) ? " شهريّ" : "";
  return `${tier}${term}`;
}

const STORE_AR: Record<string, string> = { app_store: "App Store", play_store: "Google Play", stripe: "الويب" };
export const storeLabel = (store: string | null): string | null => (store ? (STORE_AR[store.toLowerCase()] ?? store) : null);

const DAY_MS = 86_400_000;
const RIYADH_MS = 3 * 3_600_000;
/** رقمُ اليوم في تقويم الرياض — «بعد ٢٩ يوماً» تُعدّ بالأيّام التي يراها أحمد لا بأربعٍ وعشرين ساعةً من لحظة القراءة */
const riyadhDay = (ms: number) => Math.floor((ms + RIYADH_MS) / DAY_MS);

/** أيّامٌ من اليوم إلى التاريخ بتقويم الرياض: موجبٌ قادم، سالبٌ مضى، وما لا يُقرأ `null` */
export function daysUntil(iso: string | null, nowMs: number): number | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? riyadhDay(t) - riyadhDay(nowMs) : null;
}

/**
 * العددُ ومعدودُه كما يُكتبان: يوم · يومان · ٣–١٠ أيّام · ١١–٩٩ يوماً · والمئةُ ومضاعفاتُها «يوم».
 * وما فوق المئة يتبع آحادَه وعشراتِه (١٠٥ أيام · ٣٦٥ يوماً) — والخطّةُ السنويّةُ تبلغه من يومها الأوّل.
 */
function daysAr(n: number, accusative: boolean): string {
  if (n === 1) return "يوم";
  if (n === 2) return accusative ? "يومين" : "يومان";
  const m = n % 100;
  if (m >= 3 && m <= 10) return `${n} أيام`;
  return m >= 11 ? `${n} يوماً` : `${n} يوم`;
}

/** «بعد 29 يوماً» · «غداً» · «اليوم» — لموعدٍ قادم (تجديد) */
export function inDaysAr(days: number | null): string {
  if (days == null) return "";
  if (days <= 0) return "اليوم";
  if (days === 1) return "غداً";
  return `بعد ${daysAr(days, true)}`;
}

/** «بقي 6 أيام» — لمن ألغى: كم يبقى له، لا متى «يتجدّد» */
export function leftDaysAr(days: number | null): string {
  if (days == null) return "";
  if (days <= 0) return "ينتهي اليوم";
  return days === 2 ? "بقي يومان" : `بقي ${daysAr(days, false)}`;
}

/** «منذ 12 يوماً» · «أمس» · «اليوم» — لما مضى (انتهاء) */
export function agoDaysAr(days: number | null): string {
  if (days == null) return "";
  const n = -days;
  if (n <= 0) return "اليوم";
  if (n === 1) return "أمس";
  return `منذ ${daysAr(n, true)}`;
}

/** «31 ديسمبر» بالميلاديّ وتوقيت الرياض، والسنةُ تُكتب حين تختلف عن سنة اليوم وحدَها («2 ديسمبر 2027») */
export function dayMonthAr(iso: string | null, nowMs: number): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "—";
  const year = (ms: number) => new Date(ms + RIYADH_MS).getUTCFullYear();
  const withYear = year(d.getTime()) !== year(nowMs);
  return new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", {
    timeZone: "Asia/Riyadh",
    day: "numeric",
    month: "long",
    ...(withYear ? { year: "numeric" } : {}),
  }).format(d);
}

export type SubscriberLine = { text: string; aside: string };

export const isTrial = (r: Pick<AdminSubscriber, "period_type">): boolean => (r.period_type ?? "").toUpperCase() === "TRIAL";

/** سطرُ البطاقة الثاني: ما سيحدث ومتى (يمين)، وكم يفصلنا عنه (يسار) — جملةٌ واحدةٌ لكلِّ حال */
export function subscriberLine(r: AdminSubscriber, nowMs: number): SubscriberLine {
  const day = dayMonthAr(r.period_end, nowMs);
  const d = daysUntil(r.period_end, nowMs);
  const tail = [storeLabel(r.store), r.via_partner ? "عن طريق شريك" : null].filter(Boolean).join(" · ");
  const withTail = (s: string) => (tail ? `${s} · ${tail}` : s);
  if (r.grp === "manual") {
    return r.period_end ? { text: `منحة حتى ${day}`, aside: leftDaysAr(d) } : { text: "منحة بلا تاريخ انتهاء", aside: "" };
  }
  if (r.grp === "ended") return { text: withTail(`انتهى ${day}`), aside: agoDaysAr(d) };
  if (r.grp === "attention") {
    if (r.why === "payment") return { text: withTail(`يحاول المتجر تحصيل الدفعة حتى ${day}`), aside: leftDaysAr(d) };
    /* من ألغى في تجربته لم يدفع قطّ — فلا يُكتب «ينتهي اشتراكه» كمن دفع ثمّ ترك */
    return { text: withTail(`${isTrial(r) ? "تنتهي تجربته المجّانيّة" : "ينتهي"} ${day}`), aside: leftDaysAr(d) };
  }
  const trial = isTrial(r);
  /* التجربةُ تُسمّى كي لا تُقرأ دفعاً: صاحبُها في «النشِط» لأنّ المتجر سيحصّل منه عند نهايتها، لا لأنّه دفع */
  return { text: withTail(`${trial ? "تنتهي تجربته المجّانيّة" : "يتجدّد"} ${day}`), aside: inDaysAr(d) };
}
