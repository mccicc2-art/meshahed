// حالة الواجهة التعليمية — التلميحات المقروءة وتقدّم الجولة (١٩ أغسطس)

/**
 * لماذا ملفٌّ نقيّ: يقرؤه الخادم (`actions.ts` عند الدمج قبل الكتابة)
 * والعميل (`UiStateSync` عند مزامنة الدخول) — ولا يستورد شيئاً منهما
 * فلا دورة استيراد (`tour.ts` يستورد الأفعال، والأفعال تستورد هذا).
 *
 * الشكل المخزَّن في `profiles.ui_state` (هجرة 121):
 *   { "hints": ["home-customize", …], "tour": { "v": 1, "i": 3, "s": "done" } }
 *
 * ⚖️ نقضٌ مسجَّل بطلب أحمد (١٩ أغسطس، نصّه: «اعتمد حفظ التلميحات
 * والجولة في حساب المستخدم، مع localStorage للزائر والمزامنة عند تسجيل
 * الدخول») — ينقض به قرارَ رأس `OneTimeHint` القديم («التلميح شأنُ
 * جهازٍ لا حساب») : localStorage يبقى ذاكرةَ الجهاز وأولَ ما يُقرأ،
 * والحسابُ مصدرَ الحقيقة الذي يتبع صاحبَه بين أجهزته.
 */

import { sanitizeSavedFilters, type SavedFilter } from "@/core/savedFilters";
import { sanitizePrefTemplates, type PrefTemplate } from "@/core/prefTemplates";
import { sanitizeTourState, type TourState } from "@/core/tour";
import { sanitizeChatBg, type ChatBg } from "@/core/chatBg";
import { sanitizeStoredWidget } from "@/core/widgetFeedV2";
import { sanitizeRateSkip, sanitizeRateCard } from "@/core/rateQueue";
import { sanitizeStopAsk } from "@/core/stoppedAsk";
import { sanitizeWeekSuggest, type WeekSuggestPrefs } from "@/core/weekSuggest";
import { parseTabPrefs, serializeTabPrefs } from "@/core/tabPrefs";
import { parseHiddenRails, serializeHiddenRails } from "@/core/railPrefs";

/**
 * 🆕 T724 — **تبويباتُ الصفحات الثلاث وصفوفُها في الحساب** (`ui_state.views`). كانت كوكيّاتٍ وحدَها (`loopz_tabs_*` ·
 * `loopz_rails`)، **ونداءاتُ التطبيق بلا كوكيز منذ ١٥ أكتوبر** (D-1409، `NO_COOKIES`) — فما يُضبط في التطبيق كان يُرمى،
 * ويقرأ الخادمُ له الافتراضَ دائماً (كشفه وكيلُ المراجعة حين صار الضبطُ في «تخصيص» يُعاد قراءتُه بعد «حفظ»). القيمةُ نصُّ
 * الكوكيّ نفسِه بعد تطهيره، و`null` = لم يُضبط من الحساب بعد (فيُقرأ الكوكيّ).
 */
export interface PageViews {
  library: string | null;
  discover: string | null;
  community: string | null;
  rails: string | null;
}
const NO_VIEWS: PageViews = { library: null, discover: null, community: null, rails: null };
export function sanitizePageViews(value: unknown): PageViews {
  if (!value || typeof value !== "object") return { ...NO_VIEWS };
  const v = value as Record<string, unknown>;
  const tabs = (k: "library" | "discover" | "community") => (typeof v[k] === "string" ? serializeTabPrefs(parseTabPrefs(k, v[k] as string)) : null);
  return {
    library: tabs("library"),
    discover: tabs("discover"),
    community: tabs("community"),
    rails: typeof v.rails === "string" ? serializeHiddenRails(parseHiddenRails(v.rails)) : null,
  };
}

/**
 * 🆕 T763 — **مفتاحا أدوات المجتمع في الحساب** (`ui_state.comm`): الترجمةُ التلقائيّة و«التقييمات بلا كتابة» كانا كوكيّين وحدَهما،
 * ونداءاتُ التطبيق بلا كوكيز (D-1409) — فالمفتاحُ في التطبيق يُكتب في كوكيٍّ يُرمى ويُقرأ له الافتراضُ فيرتدّ (بلاغُ أحمد ٥ ديسمبر
 * «زر الترجمة ما يعمل»). نهجُ T724 بحرفه: `null` = لم يُضبط من الحساب بعد (فيُقرأ الكوكيّ).
 */
export interface CommPrefs {
  translate: boolean | null;
  ratings: boolean | null;
}
const NO_COMM: CommPrefs = { translate: null, ratings: null };
export function sanitizeCommPrefs(value: unknown): CommPrefs {
  if (!value || typeof value !== "object") return { ...NO_COMM };
  const v = value as Record<string, unknown>;
  return {
    translate: typeof v.translate === "boolean" ? v.translate : null,
    ratings: typeof v.ratings === "boolean" ? v.ratings : null,
  };
}
/* 🆕 D-1318 — **شكلُ حالة الجولة وقواعدُها انتقلت إلى `core/tour.ts`**: التطبيقُ يقرؤها ويكتبها
   (T1) ولا يستورد من `lib`. وتُعاد تصديراً هنا فلا يتغيّر مستدعٍ واحد. */
export {
  TOUR_IDS,
  TOUR_STATE_VALUES,
  furtherTour,
  sameTour,
  sanitizeTourState,
  type TourId,
  type TourState,
  type TourStateS,
} from "@/core/tour";

export interface UiState {
  hints: string[];
  tour: TourState | null;
  /**
   * 🆕 **الفلاترُ المحفوظة** (D-816) — **بيتُها هذا العمودُ لأنّه بلا
   * قيدِ شكلٍ عمداً** (D-475)، **فلا هجرةَ لبندٍ كاملٍ من خطّة الـ٢٤.**
   * ⚠️ **والمنطقُ في `savedFilters.ts` لا هنا**: **هذا الملفُّ يعرف
   * شكلَ العمود، وذاك يعرف معنى الفلتر** — **ودمجُهما يجعل كلَّ تعديلٍ
   * على الفلاتر يمسّ الجولةَ والتلميحات.**
   */
  filters: SavedFilter[];
  /**
   * 🆕 **قوالبُ التخصيص** (D-822) — **نفسُ حجّة الفلاتر أعلاه**:
   * **حالةُ صاحبِها وحدَه، وعمودٌ بلا قيدِ شكلٍ عمداً** (D-475).
   * ⚠️ **والمنطقُ في `prefTemplates.ts` لا هنا** — **وهذا الملفُّ
   * يعرف شكلَ العمود، وذاك يعرف معنى القالب.**
   */
  tpl: PrefTemplate[];
  /**
   * 🆕 **خلفيّةُ المحادثات** (D-1382) — **نفسُ حجّة الفلاتر والقوالب**: حالةُ صاحبِها وحدَه (الطرفُ الآخر لا
   * يراها)، وعمودٌ بلا قيدِ شكلٍ فلا هجرة. ⚠️ **والمنطقُ في `core/chatBg.ts`**؛ وخلفيّةُ العمل شرطُ كتابتها البلس.
   */
  chatBg: ChatBg;
  /**
   * 🆕 **ودجت لوبز** (خطّةُ v2، W40) — إعدادُ أندرويد وتخطيطاتُ الآيفون. **نفسُ حجّة الفلاتر**: حالةُ صاحبها، وعمودٌ بلا
   * قيدِ شكلٍ فلا هجرة. 🔴 **ولا بدّ أن يمرّ هنا**: `updateUiState` يكتب الكائنَ كلَّه بعد تطهيره — ومفتاحٌ لا يعرفه
   * المطهِّرُ يسقط في أوّل كتابةٍ لتلميح. والمنطقُ في `core/widgetFeedV2.ts`؛ وشرطُ كتابته البلس (W41).
   */
  widget: ReturnType<typeof sanitizeStoredWidget>;
  /**
   * 🆕 T530 — **«تخطَّ» في «بانتظار تقييمك»** (`tv-123`/`movie-45`). في الحساب لا في الجهاز: عددُ البطاقة والإشعارُ يُحسبان
   * على الخادم. 🔴 ويمرّ هنا كالودجت: مفتاحٌ لا يعرفه المطهِّرُ يسقط في أوّل كتابةٍ لتلميح. والمنطقُ في `core/rateQueue.ts`.
   */
  rateSkip: string[];
  /** 🆕 T530 — حتى متى أخفى صاحبُها بطاقةَ «بانتظار تقييمك» في الرئيسيّة (✕ = أسبوع) */
  rateCard: string | null;
  /**
   * 🆕 T839 — **«لسا بكمّله»**: توقّفاتٌ سُئل عنها صاحبُها في الرئيسيّة فأبقاها (`core/stoppedAsk.ts`). في الحساب لا في الجهاز:
   * من أجاب في الهاتف لا يُسأل في المتصفّح. 🔴 ويمرّ هنا كالودجت: مفتاحٌ لا يعرفه المطهِّرُ يسقط في أوّل كتابة
   */
  stopAsk: string[];
  /** 🆕 T606 — ما يظهر في «أسبوعك» حين يفرغ (السينما · لذوقك). 🔴 ويمرّ هنا كالودجت: مفتاحٌ لا يعرفه المطهِّرُ يسقط في أوّل كتابة */
  week: WeekSuggestPrefs;
  views: PageViews;
  /** 🆕 T763 — مفتاحا أدوات المجتمع. 🔴 ويمرّ هنا كالودجت: مفتاحٌ لا يعرفه المطهِّرُ يسقط في أوّل كتابة */
  comm: CommPrefs;
}

/** معرّف تلميح صالح — يدخل مفاتيح localStorage وعمودَ jsonb فيُقيَّد شكله */
const HINT_ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
/** سقف عدد التلميحات المخزنة — التطبيق كله دون العشرين، والسقف صمّام */
const HINTS_CAP = 100;

/** قيمة العمود (أو أي مجهول) إلى شكلٍ مضمون — الفاسد يسقط صامتاً */
export function sanitizeUiState(value: unknown): UiState {
  const out: UiState = { hints: [], tour: null, filters: [], tpl: [], chatBg: sanitizeChatBg(null), widget: null, rateSkip: [], rateCard: null, stopAsk: [], week: sanitizeWeekSuggest(null), views: { ...NO_VIEWS }, comm: { ...NO_COMM } };
  if (!value || typeof value !== "object") return out;
  const v = value as Record<string, unknown>;
  if (Array.isArray(v.hints)) {
    out.hints = [...new Set(v.hints.filter((h): h is string => typeof h === "string" && HINT_ID.test(h)))].slice(
      0,
      HINTS_CAP,
    );
  }
  out.tour = sanitizeTourState(v.tour);
  out.filters = sanitizeSavedFilters(v.filters);
  out.tpl = sanitizePrefTemplates(v.tpl);
  out.chatBg = sanitizeChatBg(v.chatBg);
  out.widget = sanitizeStoredWidget(v.widget);
  out.rateSkip = sanitizeRateSkip(v.rateSkip);
  out.rateCard = sanitizeRateCard(v.rateCard);
  out.stopAsk = sanitizeStopAsk(v.stopAsk);
  out.week = sanitizeWeekSuggest(v.week);
  out.views = sanitizePageViews(v.views);
  out.comm = sanitizeCommPrefs(v.comm);
  return out;
}

/** اتحاد قائمتَي تلميحات — «مقروءٌ في أي مكان مقروءٌ في كل مكان» */
export function mergeHints(a: string[], b: string[]): string[] {
  return [...new Set([...a, ...b])].slice(0, HINTS_CAP);
}
