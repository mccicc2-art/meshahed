/**
 * 🆕 T624 (م٣١ — أحمد ٢٨ نوفمبر: «لازم كل وحدة تكون فيها الأربع علامات») — **💬 في بطاقة القائمة يفتح آراءَها**: البطاقةُ تعلّم
 * القائمةَ هنا ثمّ تفتحها بباب مستدعيها نفسِه (`onPress` — رئيسيّةٌ أو اكتشف أو مجتمع، وكلٌّ برجوعه)، وصفحةُ القائمة تقرأ العلامةَ
 * مرّةً حين تصل بياناتُها فتنزل إلى الآراء. علامةٌ في الذاكرة لا معاملٌ في الرابط: لا يتغيّر بابُ أيّ مستدعٍ.
 */
/* والعلامةُ تذبل بعد ثوانٍ: مستدعٍ يفتح القائمةَ في الويب (مكتبتي) لا يقرؤها أحد، فلا ينزل فتحٌ عاديٌّ لاحقٌ إلى الآراء بلا طلب */
const TTL_MS = 8000;
let pending: { id: string; at: number } | null = null;
export function focusReviewsNext(listId: string): void {
  pending = { id: listId, at: Date.now() };
}
export function takeReviewsFocus(listId: string): boolean {
  const p = pending;
  if (!p || p.id !== listId) return false;
  pending = null;
  return Date.now() - p.at < TTL_MS;
}
