/**
 * 🆕 T864 (أحمد ٨ ديسمبر «حسّن تسريع صفحة العمل») — **أيُّ أعمالٍ تُسخَّن تفاصيلُها قبل أن تُفتح**.
 *
 * 🔑 **المشكلة بالأرقام** (علامةُ `title.open` من الشبكة، أسبوع ١–٨ ديسمبر، ٧٥٨ فتحاً): ٤١٪ منها انتظر تفاصيلَ العمل من TMDB
 * نفسِه (`stm` وسيطُه ٥٥٩ms) لأنّ كاشَ البيانات لم يرَ العملَ بعد بلغة القارئ؛ والباقي وجده (`stm` ٣٠ms). الفرقُ نصفُ ثانيةٍ في
 * فتحٍ من كلِّ اثنين ونصف — **وهو فتحٌ أوّل لعملٍ رآه العضوُ في بطاقةٍ قبل لحظات**: صفٌّ في «اكتشف» أو نتيجةُ بحث.
 * 🔑 **الحلّ**: الردُّ الذي يرسم البطاقاتِ يطلب تفاصيلَ أوائلها بعد أن يُرسَل (`after`) — فحين يضغط العضو يجدها الخادمُ في الكاش.
 *
 * ⚖️ **الثمنُ نداءاتُ TMDB، فالسقوفُ هنا**: أوائلُ الصفّ وحدَها (ما يُرى قبل التمرير)، وأوّلُ نتيجتين في البحث، والعملُ الواحدُ
 * لا يُطلب مرّتين بالمفتاح نفسِه في النسخة خلال ١٢ ساعة. والكاشُ مشتركٌ بين الأعضاء — صفُّ «الرائج» يُسخَّن مرّةً لكلِّ لغة،
 * لا مرّةً لكلِّ عضو. منطقٌ صافٍ هنا (يُختبر)، والنداءُ في `lib/titleWarm.ts`.
 */
export type WarmItem = { kind: "tv" | "movie"; id: number };

/** العملُ المسخَّن لا يُعاد طلبُه في النسخة نفسِها قبلها — أطولُ من ساعة الكاش عمداً: إعادةُ القراءة بعد الساعة تستدعي تجديدَه من TMDB */
export const WARM_AGAIN_MS = 12 * 60 * 60_000;
/** سقفُ الذاكرة — الأقدمُ يخرج أوّلاً */
export const WARM_MEMORY = 3000;

/** مفتاحُ العمل المسخَّن — يُمحى بعد فشلٍ فيُعاد في الطلب التالي لا بعد ١٢ ساعة */
export function warmKey(variant: string, it: WarmItem): string {
  return `${variant}:${it.kind}:${it.id}`;
}

/**
 * يختار ما لم يُسخَّن بعد من أوائل القائمة، ويسجّله مسخَّناً.
 * المفتاحُ يحمل ما يغيّر ردَّ TMDB المخبَّأ (اللغة ووضع الأسماء) — عملٌ سُخِّن بالعربيّة لم يُسخَّن بالإنجليزيّة.
 */
export function pickWarm(
  items: readonly WarmItem[],
  variant: string,
  seen: Map<string, number>,
  now: number,
  limit: number,
): WarmItem[] {
  const out: WarmItem[] = [];
  for (const it of items) {
    if (out.length >= limit) break;
    if ((it.kind !== "tv" && it.kind !== "movie") || !Number.isInteger(it.id) || it.id <= 0) continue;
    const key = warmKey(variant, it);
    const at = seen.get(key);
    if (at !== undefined && now - at < WARM_AGAIN_MS) continue;
    /* إعادةُ الإدخال تجعله الأحدث، فالخارجُ عند السقف هو الأقدمُ حقّاً */
    seen.delete(key);
    seen.set(key, now);
    out.push(it);
  }
  while (seen.size > WARM_MEMORY) {
    const oldest = seen.keys().next().value;
    if (oldest === undefined) break;
    seen.delete(oldest);
  }
  return out;
}
