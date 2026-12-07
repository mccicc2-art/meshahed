/**
 * ====== 🆕 T825 — **أيُّ عملٍ هذا؟** أدلّةٌ تكمّل مطابقةَ الاسم لموضعٍ من منصّة ======
 *
 * (خالد ٧ ديسمبر: «مطابقة الاسم ليش ما تتأكد منه بنفسك؟» · «الاسم التام اخاف يسقط اعمال» · «خل النظام الحالي ونزيد عليه من الادله
 * اللي تكمله» ثمّ «نفذ».)
 *
 * النظامُ القائمُ يبقى: الاسمُ المطابقُ يتقدّم، وإلّا أشهرُ عملٍ بهذا الاسم (`searchByNameBoth`). وهنا ما يُزاد عليه — **أدلّةٌ
 * ترجّح بين المرشّحين وتُسقط ما يناقضها**، فلا يسقط عملٌ لأنّ اسمَه عند المنصّة غيرُ اسمه عندنا، ولا يُكتب موضعٌ على عملٍ آخر
 * يحمل الاسمَ نفسَه:
 * - **يُسقط المرشّحَ**: حلقةٌ ليست في موسمه · مدّةٌ بعيدةٌ عن مدّته · سنةٌ بعيدةٌ عن سنته.
 * - **يرجّحه**: في مكتبة العضو · حلقةٌ باسمها ورقمها · مدّةٌ قريبة · سنةٌ قريبة · معروضٌ على المنصّة نفسِها · الاسمُ من أسمائه.
 * - **بلا دليلٍ** يبقى اختيارُ النظام القائم كما هو (ترتيبُه يفصل التعادل) — نقصُ الأدلّة لا يُسقط عملاً.
 * - **وغيرُ اختياره لا يفوز إلّا بدليلٍ قويّ** (المراجعةُ المستقلّة): حين يسقط اختيارُ النظام بمناقضة، التالي في القائمة ليس
 *   «العملَ الآخر» بل نتيجةَ بحثٍ أخرى — فلا يُكتب عليه موضعٌ لأنه بقي وحدَه.
 * وحدةٌ نقيّة: الخادمُ يجمع الأدلّةَ (`api/v1/me/links/positions`) وهنا الحكمُ وحدَه، مُختبَراً.
 */

/** ما تعرفه المنصّةُ عن العمل فوق اسمه — يُحفظ مع «بدأته ولم تكمله» على الجهاز ويُرسل مع الموضع */
export type PartialExtra = {
  /** مدّةُ العمل بالثواني كما تقولها المنصّة */
  runtime?: number;
  /** سنةُ الفيلم، أو سنةُ بدء المسلسل */
  year?: number;
};

/** ما يصحّ منهما وحدَه — مدّةٌ بين دقيقةٍ ويوم، وسنةٌ معقولة؛ والغائبُ لا يُكتب مفتاحُه */
export function partialExtra(runtimeSec: number | null | undefined, year: number | null | undefined): PartialExtra {
  const out: PartialExtra = {};
  if (typeof runtimeSec === "number" && Number.isFinite(runtimeSec) && runtimeSec >= 60 && runtimeSec <= 86_400) out.runtime = Math.round(runtimeSec);
  if (typeof year === "number" && Number.isInteger(year) && year > 1870 && year < 2200) out.year = year;
  return out;
}

/** دليلٌ بثلاث حالات: يؤكّد · يناقض · لا يُعرف */
export type Sign = "yes" | "no" | null;

export type MatchEvidence = {
  /** موقعُه في ترتيب النظام القائم: ٠ اختيارُه */
  rank: number;
  /** الاسمُ أو الاسمُ الأصليّ يطابق تماماً */
  exact: boolean;
  /** في مكتبة العضو (متابَعٌ أو في قائمته) */
  inLibrary: boolean;
  /** `"name"`: في موسمه حلقةٌ بهذا الرقم وهذا الاسم · `"yes"`: بهذا الرقم · `"no"`: لا حلقةَ بهذا الرقم */
  episode: "name" | Sign;
  runtime: Sign;
  year: Sign;
  /** معروضٌ على المنصّة نفسِها في بلد العضو (لا يناقض: بياناتُ العرض ناقصةٌ في بلدانٍ كثيرة) */
  onPlatform: boolean | null;
  /** الاسمُ من أسمائه البديلة */
  altName: boolean | null;
};

/**
 * هل المدّتان لعملٍ واحد؟ الفرقُ المسموح ربعُ الأطول أو خمسُ دقائق، أيُّهما أكبر: المنصّةُ تحسب الشارةَ والملخّص، وTMDB يقرّب
 * إلى الدقيقة ويكتب للحلقات مدّةً معتادة. ما فوقه عملٌ آخر (فيلمٌ بساعتين ليس حلقةً بأربعين دقيقة تحمل اسمَه).
 */
export function runtimeSign(platformSec: number | null | undefined, tmdbSec: number | null | undefined): Sign {
  if (!platformSec || !tmdbSec || platformSec <= 0 || tmdbSec <= 0) return null;
  const allowed = Math.max(300, Math.max(platformSec, tmdbSec) * 0.25);
  return Math.abs(platformSec - tmdbSec) <= allowed ? "yes" : "no";
}

/**
 * سنةٌ بسنة وما حولها بواحدة تؤكّد. **وتناقض للفيلم وحدَه، وبعد ثلاث سنوات**: حدُّ طريق الاستيراد نفسُه (سنةُ المهرجان غيرُ سنة
 * العرض)، وما بعده نسخةٌ أخرى (الأصلُ وإعادةُ إنتاجه). **سنةُ المسلسل لا تناقض أبداً** (المراجعةُ المستقلّة): OSN+ تكتب سنةَ أقدم
 * موسمٍ عندها، وShahid سنةَ الإنتاج — لا سنةَ العرض الأوّل التي في TMDB.
 */
export function yearSign(platformYear: number | null | undefined, tmdbYear: number | null | undefined, kind: "tv" | "movie"): Sign {
  if (!platformYear || !tmdbYear) return null;
  const d = Math.abs(platformYear - tmdbYear);
  if (d <= 1) return "yes";
  return kind === "movie" && d > 3 ? "no" : null;
}

/** اسمُ حلقةٍ لا يقول شيئاً: «Episode 5» · «الحلقة 5» — كلُّ مسلسلٍ بلا أسماء حلقاتٍ يحمله، فليس دليلاً على أيِّ مسلسل */
export function genericEpisodeName(normalized: string): boolean {
  return /^(episode|ep|e|chapter|part|الحلقه|الحلقة|حلقه|حلقة|الجزء|جزء)?\s*[\d٠-٩]+$/.test(normalized);
}

/** مرشّحٌ يناقضه دليلٌ لا يُكتب عليه موضعٌ مهما طابق اسمُه */
export const contradicted = (e: MatchEvidence): boolean => e.episode === "no" || e.runtime === "no" || e.year === "no";

/** وزنُ ما يؤكّده: المكتبةُ أثقلُها (العضوُ نفسُه اختاره)، ثمّ حلقةٌ باسمها (لا يتشاركها عملان)، ثمّ القرائنُ الباقية */
export function evidenceScore(e: MatchEvidence): number {
  return (
    (e.inLibrary ? 5 : 0) +
    (e.episode === "name" ? 4 : 0) +
    (e.runtime === "yes" ? 2 : 0) +
    (e.year === "yes" ? 2 : 0) +
    (e.onPlatform ? 2 : 0) +
    (e.exact ? 2 : 0) +
    (e.altName ? 1 : 0)
  );
}

/**
 * دليلٌ يكفي وحدَه ليفوز مرشّحٌ **غيرُ اختيار النظام القائم**: في مكتبة العضو · حلقةٌ باسمها · المدّةُ والسنةُ معاً · أو اسمٌ
 * مطابقٌ (تماماً، أو من أسمائه البديلة) تؤكّده المدّةُ أو السنة. العرضُ على المنصّة قرينةٌ ترجّح بين الأقوياء ولا تكفي وحدَها.
 */
export const strongEvidence = (e: MatchEvidence): boolean =>
  e.inLibrary || e.episode === "name" || (e.runtime === "yes" && e.year === "yes") || ((e.exact || e.altName === true) && (e.runtime === "yes" || e.year === "yes"));

/**
 * المرشّحُ الفائز: أعلى الأدلّة بين من لم يناقضهم دليل، وترتيبُ النظام القائم يفصل التعادل. اختيارُ النظام (`rank` ٠) يفوز بلا
 * دليل؛ وغيرُه بدليلٍ قويٍّ وحدَه. `null`: لا أحدَ يستحقّ — يُترك العملُ ولا يُخمَّن. يعيد موقعَه في القائمة المُعطاة.
 */
export function pickMatch(list: MatchEvidence[]): number | null {
  let best: number | null = null;
  for (let i = 0; i < list.length; i++) {
    const e = list[i];
    if (contradicted(e) || (e.rank > 0 && !strongEvidence(e))) continue;
    if (best == null) {
      best = i;
      continue;
    }
    const b = list[best];
    const d = evidenceScore(e) - evidenceScore(b);
    if (d > 0 || (d === 0 && e.rank < b.rank)) best = i;
  }
  return best;
}
