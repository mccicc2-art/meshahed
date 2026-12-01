/**
 * 🆕 T675 — **مطابقةُ عملٍ حذفه TMDB برقمه الجديد، بلا شكّ** (أحمد ١ ديسمبر ٢٠٢٦: لا رسالةَ «حذفه المصدر» ولا فشلَ ولا بطء).
 *
 * المطابقةُ بالاسم وحدَه تخطئ («Safe Exit» عنوانُ أفلامٍ عدّة)، والخطأُ هنا ينقل مكتبةَ عضوٍ وتقييماتِه إلى فيلمٍ آخر — فالقاعدةُ
 * متحفّظةٌ عمداً: **السنةُ معروفةٌ ومطابِقة، واللغةُ الأصليّةُ مطابِقةٌ إن عُرفت، والاسمُ مطابِقٌ بعد التطبيع، ومرشّحٌ واحدٌ فقط**؛
 * ثمّ يُتحقَّق من الصانع في `src/lib/titleMoves.ts`. ما سوى ذلك لا نقل — والصفحةُ تُبنى ممّا عندنا.
 * خالصةٌ بلا شبكة لتُختبر (`titleMoves.test.ts`).
 */

export type MoveCandidate = { id: number; title: string; original_title: string; year: number | null; lang: string | null };
export type MoveKnown = { names: readonly string[]; year: number | null; lang: string | null };

/** الاسمُ بلا حركاتٍ ولا علاماتٍ ولا فراغات، والهمزاتُ والتاءُ المربوطةُ والألفُ المقصورةُ موحَّدة — «خروج آمن» = «خروج امن» */
export function normTitle(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[ً-ٰٟـ]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^\p{L}\p{N}]+/gu, "");
}

/** المرشّحون الذين يجتازون القاعدة — والنقلُ لا يكون إلّا إن بقي واحدٌ بالضبط */
export function pickMoveCandidates(cands: readonly MoveCandidate[], known: MoveKnown, oldId: number): MoveCandidate[] {
  if (!known.year) return [];
  const names = new Set(known.names.map(normTitle).filter((n) => n.length >= 2));
  if (!names.size) return [];
  const seen = new Set<number>();
  return cands.filter((c) => {
    if (c.id === oldId || seen.has(c.id)) return false;
    seen.add(c.id);
    if (c.year !== known.year) return false;
    if (known.lang && c.lang && known.lang !== c.lang) return false;
    return names.has(normTitle(c.title)) || names.has(normTitle(c.original_title));
  });
}

/** صانعُ العمل المحفوظ عندنا بين صنّاع المرشّح (بعد التطبيع) */
export function makerMatches(stored: string | null, makers: readonly string[] | null): boolean {
  if (!stored || !makers?.length) return false;
  const want = normTitle(stored);
  return want.length >= 2 && makers.some((m) => normTitle(m) === want);
}
