import { Dimensions, Platform, useWindowDimensions } from "react-native";
import { flag } from "./flags";
import { COVER_RATIO } from "@/core/coverRatio";

/**
 * ====== 🆕 T725 — طبقاتُ العرض للآيباد (المرحلة الأولى: الأساس، مخفيٌّ) ======
 *
 * 🔑 **قاعدةُ المقاسات «أ»** (أحمد في الاستوديو، ٢ ديسمبر): عرضُ النافذة لا الجهاز يقرّر الشكل —
 * ١٠٠٠ فأكثر بالتصميم الأفقي، و٧٠٠–٩٩٩ بالعمودي، وأقلُّ من ٧٠٠ بشكل الجوال. فالشاشةُ المقسومةُ
 * وثلثُ الشاشة يأخذان الشكلَ الذي يسعه عرضُهما، لا شكلَ الآيباد كاملاً.
 *
 * ⚖️ **يعمل من البناء 1.15.0** (T754): الطبقةُ لا تعمل إلّا على آيبادٍ حقيقيّ (`Platform.isPad`)، والخادمُ يملك
 * مفتاحَ إيقافٍ وحدَه (`ipad_off`). البناءُ 1.14.1 وما قبله لا يعلن دعمَ الآيباد فـ`isPad` كاذبةٌ فيه.
 * وأجهزةُ أندرويد اللوحيّة خارجها عمداً (قرارُ «أ»: تأخذ تصاميمَ الآيباد بعد أن نتأكّد منها على الآيباد) —
 * وهي اليومَ بعرضها الكامل، فلو دخلت لتغيّر شكلُها بلا مراجعة.
 */
export type Tier = "phone" | "tabletPortrait" | "tabletLandscape";

/** حدودُ القاعدة «أ» — بالنقاط، من عرض النافذة */
export const TABLET_MIN_W = 700;
export const TABLET_LANDSCAPE_MIN_W = 1000;
/** حشوةُ الصفحة في تصاميم الآيباد المعتمدة (٣٦) — والجوالُ يبقى على حشوته */
export const TABLET_PAGE_PAD = 36;

/**
 * هل يُسمح بشكل الآيباد على هذا الجهاز؟ — جهازٌ لوحيٌّ من آبل + المفتاح.
 * ⚖️ **يُقرأ مرّةً في التشغيل ويثبت** (مراجعةُ الوكيل الثاني): لو تبعنا المفتاحَ لحظةً بلحظة لتغيّر حجمُ الملصقات تحت يد
 * صاحبها حين يعود التطبيقُ من الخلفيّة ويجلب المفتاح، ولاختلف رابطُ الصورة المسخَّنة عن رابط المرسومة. فالقيمةُ الجديدةُ
 * تعمل من الفتح التالي للتطبيق — كبقيّة المفاتيح.
 */
let allowed: boolean | null = null;
export function tabletUiAllowed(): boolean {
  /* ↪️ T754 — **مشغَّلٌ في البناء 1.15.0** (قرارُ المراجعة المستقلّة ٢ ديسمبر): آيبادٌ حقيقيٌّ يأخذ شكلَه من أوّل فتح، والخادمُ
     لا يملك إلّا الإيقاف (`ipad_off`). الأندرويدُ اللوحيُّ خارجها حتى نتحقّق من الآيباد (قرارُ «أ») */
  if (allowed === null) allowed = Platform.OS === "ios" && Platform.isPad === true && !flag("ipadOff");
  return allowed;
}

export function tierFor(width: number, allowed: boolean = tabletUiAllowed()): Tier {
  if (!allowed || width < TABLET_MIN_W) return "phone";
  return width >= TABLET_LANDSCAPE_MIN_W ? "tabletLandscape" : "tabletPortrait";
}

export type Layout = {
  tier: Tier;
  /** أيُّ شكلٍ للآيباد (عموديّاً أو أفقيّاً) */
  tablet: boolean;
  width: number;
  height: number;
};

/** للشيفرة خارج الشاشة (تسخينُ الصور، الحساباتُ قبل التركيب) — من النافذة لحظةَ النداء */
export function currentLayout(): Layout {
  const { width, height } = Dimensions.get("window");
  const tier = tierFor(width);
  return { tier, tablet: tier !== "phone", width, height };
}

/**
 * الشاشةُ تسأل هنا وتتبع النافذة: التدويرُ وتغييرُ حجم النافذة في الشاشة المقسومة يعيدان الحساب.
 * والسماحُ نفسُه ثابتٌ طوالَ التشغيل (`tabletUiAllowed`). ⚠️ للمرحلة الثانية: فكُّ قفل الاتّجاه عند الإقلاع على الآيباد —
 * ولا يعمل إلّا بعد أن يعلن البناءُ 1.15.0 الاتّجاهاتِ الأربعَ للآيباد.
 */
export function useLayout(): Layout {
  const { width, height } = useWindowDimensions();
  const tier = tierFor(width);
  return { tier, tablet: tier !== "phone", width, height };
}

/**
 * 🆕 T726 (المرحلة الثانية — التبويبات الخمسة) — **جهازٌ لوحيٌّ لهذا التشغيل؟** للثوابت التي تُحسب مرّةً عند تحميل الملفّ
 * (حشوةُ الصفحة ومقاساتُ البطاقات في الرئيسيّة ومكتبتي واكتشف والمجتمع والبحث): آيبادٌ مسموحٌ له (`tabletUiAllowed`)
 * وأقصرُ ضلعَي شاشته ٧٠٠ فأكثر (أصغرُ آيبادٍ اليوم ٧٤٤) — فالقيمةُ ثابتةٌ طوالَ التشغيل ولا تتبع النافذة.
 * ⚖️ **انحرافٌ معروفٌ عن القاعدة «أ»** ومقبولٌ عمداً: في الشاشة المقسومة الأضيقِ من ٧٠٠ تبقى الحشوةُ ٣٦ والبطاقاتُ بمقاس
 * الآيباد (تخطيطُ الشبكة نفسُه يتبع العرض). البديلُ خطّافٌ في كلّ مكوّنٍ يقرأ الثابت (عشراتُ المواضع ودوالُّ التخطيط خارج
 * المكوّنات مثل `getItemLayout`) — كلفةٌ ومخاطرةُ تراجعٍ على الجوال بلا ربحٍ يُرى: الحشوةُ ٣٦ في ثلث الشاشة مقروءة.
 */
let tabletRun: boolean | null = null;
export function tabletDevice(): boolean {
  if (tabletRun === null) {
    const { width, height } = Dimensions.get("screen");
    tabletRun = tabletUiAllowed() && Math.min(width, height) >= TABLET_MIN_W;
  }
  return tabletRun;
}

/** قيمةُ الجوال أو قيمةُ الآيباد — للثوابت في رأس الملفّ. على الجوال والأندرويد تعيد الأولى دائماً، فلا يتغيّر عليهما شيء */
export function tp<T>(phone: T, tablet: T): T {
  return tabletDevice() ? tablet : phone;
}

/** 🆕 T727 — **حشوةُ الصفحة المشتركة** (١٦ · ٣٦ على الآيباد) لما لا يملك ثابتَه بعد — صفوفُ صفحة العمل أوّلاً (مراجعةُ الوكيل: نسخةٌ واحدة) */
export const PAGE_PAD = tp(16, TABLET_PAGE_PAD);

/** 🆕 T732 — أقصى ارتفاعٍ لغلاف الملفّ في شكل الآيباد («ملفّك» المعتمد في الاستوديو: شريطٌ لا نصفُ شاشة). ٢٣٢ لا أكثر: بها يقع مركزُ
 *  الصورة (١١٢) على آخر الغلاف تماماً بنزولها الأقصى ٩٦ (`AV_DROP_MAX` — قاعدةُ T629)، وأطولُ منها تصير الصورةُ داخلَ الغلاف (مراجعةُ الوكيل) */
export const PROFILE_COVER_MAX = 232;

/**
 * 🆕 T732 — **نسبةُ غلاف الملفّ لهذه النافذة** — رقمٌ واحدٌ يقرؤه رأسُ الملفّ وصندوقُ تعديله معاً، فيبقى قرارُ T492 قائماً على الآيباد
 * («لازم تكون الابعاد وحده»): على الجوال ٢٫٤ كما هي. وفي شكل الآيباد عرضُ النافذة ÷ ٢٫٤ يصير ٤٣٠–٥٧٠ نقطةً — نصفُ الشاشة غلاف —
 * فيُقصَر إلى `PROFILE_COVER_MAX` وتعرض النسبةُ ذلك؛ وصندوقُ التعديل يأخذ النسبةَ نفسَها فيرى صاحبُه القصَّ الذي يراه زوّاره.
 * يتبع النافذةَ (`tierFor`) لا الجهاز: الشاشةُ المقسومةُ الأضيقُ من ٧٠٠ نسبتُها نسبةُ الجوال.
 */
export function profileCoverRatio(winW: number): number {
  if (tierFor(winW) === "phone") return COVER_RATIO;
  return Math.max(COVER_RATIO, winW / profileCoverMax(winW));
}

/** 🆕 T753 — بالطول الغلافُ ٢٦٠ كما رُسم (r15-profile-P)، وبالعرض ٢٣٢ — وأقصى نزول الصورة يزيد بالفرق نفسِه (`ProfileScreen`)
 *  فيبقى مركزُها على آخر الغلاف (قاعدةُ T629) */
export function profileCoverMax(winW: number): number {
  return tierFor(winW) === "tabletPortrait" ? 260 : PROFILE_COVER_MAX;
}
