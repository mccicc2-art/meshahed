/**
 * 🆕 T987 — **العملُ الهنديُّ لا يُقترح إلّا لمن اختاره في تفضيلاته** (أحمد ١٢ ديسمبر: «الاعمال الهندي لا تعرض أبدا للجميع
 * إلا في حال شخص اضافه ضمن التفضيلات فقط لا غير»، ثمّ «أ نفذ»).
 *
 * 🔴 **وهذا ينقض في الاقتراحات استثناءَ D-321/D-194** («تظهر لمن يتابعها»): كانت مصادرُ «مقترح لك» الثلاثةُ المبذورةُ من
 * المكتبة لا تمرّ بكتم اللغات، فتُدخل توصياتُ TMDB أعمالاً هنديّةً لكلِّ من يتابع عملاً يجاورها في النوع. **المكتبةُ لم تعد
 * مفتاحاً — التفضيلاتُ وحدَها**: لغةٌ هنديّةٌ في «لغاتي المفضّلة» أو الهندُ في «اعرض أكثر من».
 *
 * ⚖️ **وما لا يمسّه**: البحثُ والمكتبةُ وصفحةُ العمل والرابطُ المباشر — قرارُ عرضٍ لا حجبُ محتوى. **وحلقاتُ عملٍ هنديٍّ في
 * مكتبته باقيةٌ في تقويمه** (اختيارُه «أ»): تلك من مكتبته لا اقتراح.
 *
 * ملفٌّ بلا تبعيّاتٍ عمداً — يقرؤه دمجُ الاقتراحات وفرزُ التقويم، ويُختبر بـ`node --test` وحدَه.
 */

/** «الهنديّ» لا «اللغةُ الهنديّة» — المجموعةُ نفسُها في حارس اكتشف (`RAIL_MUTED_LANGS` في `topChart.ts`، D-321) */
export const INDIAN_LANGS: ReadonlySet<string> = new Set(["hi", "ta", "te", "ml", "kn", "bn", "mr", "gu", "pa", "ur"]);
const INDIA = "IN";

/** هل هذا العملُ هنديّ؟ — من لغته الأصليّة، أو من بلد إنتاجه حين يحمله الصفّ (المسلسلاتُ في قوائم TMDB) */
export function looksIndian(r: { original_language?: string | null; origin_country?: readonly string[] | null }): boolean {
  const lang = (r.original_language ?? "").toLowerCase();
  if (lang && INDIAN_LANGS.has(lang)) return true;
  return (r.origin_country ?? []).some((c) => c.toUpperCase() === INDIA);
}

/** هل اختار العضوُ الهنديَّ في تفضيلاته؟ — لغةٌ من المجموعة في لغاته المفضّلة، أو الهندُ في بلدانه المفضّلة */
export function wantsIndian(p: { languages: readonly string[]; countries: readonly string[] }): boolean {
  return p.languages.some((l) => INDIAN_LANGS.has(l.toLowerCase())) || p.countries.some((c) => c.toUpperCase() === INDIA);
}
