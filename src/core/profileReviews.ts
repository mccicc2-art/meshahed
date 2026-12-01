/**
 * ====== 🆕 T525 — تبويبُ «المراجعات» في ملفّ الشخص: المكتوبةُ أوّلاً، والنجومُ وحدَها بضغطة ======
 *
 * أحمد ٢٣ نوفمبر ٢٠٢٦ (بتسجيلٍ لملفّ khld: ٤٢ صفّاً منها خمسةٌ مكتوبة): «الرفيو القسم الاساسي خله للمراجعة بكتابة ويقدر
 * الشخص يضغط يظهر التقييمات فقط» · «١أ ٢أ ٣أ نفذ». — عُدولٌ محصورٌ عن D-587 («اعرض كذلك التقييم حتى الي بدون تعليق»):
 * النجومُ باقيةٌ في التبويب لكن خلف رقاقة، لأن خمسَ مراجعاتٍ بين سبعٍ وثلاثين نجمةً لا تُرى.
 *
 * قاعدةٌ واحدةٌ لقارئَين (الويب والتطبيق، القاعدة ٣): القسمةُ، والعرضُ الذي يُفتح عليه، ومقتطفُ المراجعة في صفِّ النشاط.
 */

export type ReviewsView = "written" | "ratings";

/** مكتوبةٌ = نصٌّ غيرُ فارغ — وهو شرطُ «راجَع» في السجلّ نفسُه (`kind: "review"`، `lib/myActivity`) */
export function isWritten(r: { review?: string | null }): boolean {
  return !!r.review?.trim();
}

/** القسمةُ بالترتيب الوارد كما هو — والنجمةُ بلا نصٍّ وبلا رقمٍ لا تُعدّ في أيٍّ منهما */
export function splitReviews<T extends { review?: string | null; rating?: number | null }>(
  rows: readonly T[],
): { written: T[]; ratings: T[] } {
  const written: T[] = [];
  const ratings: T[] = [];
  for (const r of rows) {
    if (isWritten(r)) written.push(r);
    else if (r.rating != null) ratings.push(r);
  }
  return { written, ratings };
}

/**
 * أيُّ العرضين يُفتح: ما طلبه القارئُ إن طلب، وإلّا فالمكتوبةُ — **وملفٌّ بلا مراجعةٍ مكتوبةٍ واحدة يُفتح على النجوم**
 * («٢أ»): تبويبٌ يفتح فارغاً وتحته سبعٌ وثلاثون نجمةً مخبّأةً ضغطةٌ بلا داعٍ.
 */
export function reviewsView(asked: string | null | undefined, writtenCount: number): ReviewsView {
  if (asked === "ratings" || asked === "written") return asked;
  return writtenCount > 0 ? "written" : "ratings";
}

/** سقفُ المقتطف بالمحارف لا بالبايتات — والسطران يقصّهما العارضُ (`line-clamp` · `numberOfLines`) */
export const EXCERPT_MAX = 280;

/**
 * مقتطفُ المراجعة لصفِّ «راجع» في النشاط («٣أ»: سطران والضغطُ يفتحها): المسافاتُ تُطوى (سطرٌ فارغٌ في النصّ يأكل أحدَ السطرين)،
 * والقطعُ على المحرف الكامل (`Array.from`) فلا يُشطر رمزٌ تعبيريّ. الفراغُ ⇒ `null`.
 */
export function reviewExcerpt(text: string | null | undefined): string | null {
  const s = text?.replace(/\s+/g, " ").trim();
  if (!s) return null;
  const chars = Array.from(s);
  return chars.length > EXCERPT_MAX ? `${chars.slice(0, EXCERPT_MAX).join("").trimEnd()}…` : s;
}

/* ====== 🆕 T636 — رسمُ التقييمات (q87 «خليط» · q88 «أ» · q89 «ب») ======
 * أحمد ٢٩ نوفمبر: «احتاج أضيف شارت … أقدر أضغط على أي عامود ويظهر تحت الأعمال اللي أخذت هذا التقييم».
 * عشرةُ أعمدةٍ ١…١٠ (١ يميناً في العربيّة كمنتقي التقييم)، العددُ فوق كلّ عمود، وتحتها ١ و١٠ والمحدَّدةُ وحدَها.
 * العدُّ من الخادم على كلّ النجوم بلا نصّ (`rating_histogram`، الهجرة ٢٨١) — لا من صفوف الملفّ المسقوفة بمئتين.
 */

/** أقلُّ من خمسِ نجماتٍ لا رسمَ لها: عمودٌ أو عمودان لا يقولان شيئاً عن الذائقة */
export const HIST_MIN = 5;

export type GradeCount = { grade: number; n: number };

/** عشرُ خاناتٍ ثابتة (لا تختفي درجةٌ فارغةٌ فيتحرّك ما بعدها) + المجموعُ والمتوسّطُ لرأس الرسم */
export function gradeHistogram(rows: readonly GradeCount[] | null | undefined): {
  bins: number[];
  total: number;
  avg: number | null;
  max: number;
  show: boolean;
} {
  const bins = Array.from({ length: 10 }, () => 0);
  for (const r of rows ?? []) {
    const g = Math.round(Number(r.grade));
    const n = Math.max(0, Math.floor(Number(r.n) || 0));
    if (g >= 1 && g <= 10) bins[g - 1] += n;
  }
  const total = bins.reduce((a, b) => a + b, 0);
  const sum = bins.reduce((a, n, i) => a + n * (i + 1), 0);
  return {
    bins,
    total,
    avg: total ? Math.round((sum / total) * 10) / 10 : null,
    max: Math.max(0, ...bins),
    show: total >= HIST_MIN,
  };
}

/** الدرجةُ من الرابط (`?grade=8`) — ما ليس عدداً صحيحاً بين ١ و١٠ لا يُحدِّد شيئاً */
export function parseGrade(v: string | string[] | null | undefined): number | null {
  const s = Array.isArray(v) ? v[0] : v;
  if (s == null || !/^\d{1,2}$/.test(s)) return null;
  const g = Number(s);
  return g >= 1 && g <= 10 ? g : null;
}

/** المسُّ نفسُه مرّتين يُلغي التصفية (q87) */
export function toggleGrade(current: number | null, tapped: number): number | null {
  return current === tapped ? null : tapped;
}

/** مؤشّرُ صفحة «أعمال الدرجة»: الصفُّ الأخير (الأقدم) يُكتب `iso~id~type` فلا يُقرأ منه إلا ما يُكتب */
export function gradeCursorOf(r: { updated_at: string; tmdb_id: number; media_type: string }): string {
  return `${r.updated_at}~${r.tmdb_id}~${r.media_type}`;
}
export function parseGradeCursor(s: string | null | undefined): { at: string; id: number; type: "tv" | "movie" } | null {
  if (!s) return null;
  const [at, id, type] = s.split("~");
  if (!at || Number.isNaN(Date.parse(at)) || !/^\d{1,9}$/.test(id ?? "") || (type !== "tv" && type !== "movie")) return null;
  return { at, id: Number(id), type };
}

/* ====== 🆕 T645 — الرسمُ والدرجةُ من صفوف الملفّ حين تكون تامّة ======
 * أحمد ٢٩ نوفمبر (بتسجيلٍ لتبويب «التقييمات»): «الشارت … يظهر مع الصور … وإذا حددت عامود … البوسترات ما ابغاها تتغير … وحسن أداءها».
 * صفوفُ الملفّ تأتي من `user_ratings` مسقوفةً بمئتين **من الأعلى تقييماً** (`limit 200`، مرتّبةً بالدرجة) — فما دون السقف هو كلُّ
 * تقييماته: الرسمُ يُعدّ منها وأعمالُ الدرجة تُصفّى منها فوراً بلا نداء. وعند السقف تبقى نقطةَ بدءٍ حتى يصل الخادم.
 */

/** سقفُ صفوف الملفّ — كان `limit 200` في `user_ratings`. 🆕 T689 — الهجرة ٢٩٢ أسقطته فالصفوفُ كلُّها تصل؛ والرقمُ باقٍ عمداً:
 *  ملفٌّ فوق المئتين يُسأل الخادمُ عن أعداده فيجدها مطابقةً فيُصفّى محلّيّاً كغيره (`gradeIsLocal`) — وخادمٌ لم تُشغَّل عليه ٢٩٢
 *  بعدُ يبقى صحيحاً بالطريق القديم. لا تُرفعه دون أن تتأكّد أنّ كلَّ خادمٍ يعيد الصفوفَ كلَّها */
export const PROFILE_RATINGS_CAP = 200;

/** عددُ كلّ درجةٍ من صفوفٍ بين يديك — شكلُ `rating_histogram` نفسُه فيقرؤه `gradeHistogram` كما يقرأ ردَّ الخادم */
export function gradeCountsOf(rows: readonly { rating?: number | null }[]): GradeCount[] {
  const by = new Map<number, number>();
  for (const r of rows) {
    if (r.rating == null) continue;
    const g = Math.round(Number(r.rating));
    if (g >= 1 && g <= 10) by.set(g, (by.get(g) ?? 0) + 1);
  }
  return [...by].sort((a, b) => a[0] - b[0]).map(([grade, n]) => ({ grade, n }));
}

/**
 * هل أعمالُ هذه الدرجة كلُّها بين يديك فتُصفّى بلا نداء؟ **درجةً درجة** لا بالمجموع (مراجعةُ الأداء): تعديلُ تقييمٍ من ٨ إلى ٩
 * يُبقي المجموعَ كما هو ويغيّر عمودين.
 * - **الخادمُ وصل** ⇒ عددُه لهذه الدرجة هو الحَكَم: صفوفُ الملفّ بعضُ نجومه، فتساوي العددين يعني أنّها كلُّها هنا.
 * - **لم يصل والصفوفُ دون السقف** ⇒ هي كلُّ تقييماته.
 * - **لم يصل وعند السقف** ⇒ السقفُ يقصّ من الأدنى تقييماً (`order by rating desc`)، فما فوق أدنى درجةٍ في الصفوف (`floor`) تامٌّ،
 *   والدرجةُ الدنيا وما تحتها تُطلب.
 */
export function gradeIsLocal(
  grade: number,
  local: readonly GradeCount[],
  server: readonly GradeCount[] | null | undefined,
  capped: boolean,
  floor: number | null,
): boolean {
  if (server) return gradeHistogram(server).bins[grade - 1] === gradeHistogram(local).bins[grade - 1];
  if (!capped) return true;
  return floor != null && grade > floor;
}

/** أدنى درجةٍ في صفوف الملفّ — المكتوبةُ منها أيضاً، فالسقفُ يقصّ على كلّ الصفوف لا على النجوم وحدَها */
export function ratingsFloor(rows: readonly { rating?: number | null }[]): number | null {
  let f: number | null = null;
  for (const r of rows) {
    if (r.rating == null) continue;
    const g = Math.round(Number(r.rating));
    if (g >= 1 && g <= 10 && (f == null || g < f)) f = g;
  }
  return f;
}
