// تبويباتُ الأنواع في الملفّ — مسلسلات · أفلام · أنمي (T892، تصميمُ أحمد ٩ ديسمبر ٢٠٢٦)

import { browseGenreForId, browseGenreName } from "./browse.ts";
import { timeAgoShort } from "./when.ts";
import type { Dict } from "./i18n";
import type { ProfileKind } from "./profilePrefs.ts";

/**
 * **حسابٌ واحدٌ لثلاثة قرّاء**: الخادمُ (`/api/v1/profile`) وصفحةُ الويب والتطبيق يرسمون الأقسامَ نفسَها من الصفوف نفسِها —
 * فالقسمةُ بالنوع وأعلى تصنيفين ونسبتُهما وشارةُ التقييم تُكتب هنا مرّةً، وثلاثُ نسخٍ منها تفترق عند أوّل تعديل (D-152).
 *
 * 🔑 **والأنمي علَمٌ على المسلسل لا نوعُ وسيط** (D-182): مسلسلٌ موسومٌ أنمي في «أنمي» وحدَه، فلا يظهر عملٌ في تبويبين.
 */

type Keyed = { media_type: "tv" | "movie"; tmdb_id: number };
export const titleKey = (x: Keyed) => `${x.media_type}-${x.tmdb_id}`;

/** نوعُ العمل في الملفّ — `anime` مفاتيحُ ما وُسم أنمي (`tv-<id>`) */
export function kindOf(x: Keyed, anime: ReadonlySet<string>): ProfileKind {
  if (x.media_type === "movie") return "movies";
  return anime.has(titleKey(x)) ? "anime" : "series";
}

/** صفٌّ من سجلّ النشاط — الحقولُ التي تقرؤها الأقسامُ وحدَها (`ProfileActivity` في العقد) */
type ActivityLike = Keyed & { kind: "watch" | "rate" | "review" | "list"; at: string };

/**
 * «آخر المشاهدات» لكلِّ نوع: صفوفُ المشاهدة الأحدثُ أوّلاً، **والعملُ مرّةً واحدة** بأحدث حلقته — سجلٌّ يحمل عشرَ حلقاتٍ من
 * مسلسلٍ واحدٍ كان سيملأ الصفَّ بملصقٍ واحد. والسقفُ سقفُ صفٍّ أفقيّ لا سجلّ.
 */
export function recentByKind<T extends ActivityLike>(rows: readonly T[], anime: ReadonlySet<string>, cap = 20): Record<ProfileKind, T[]> {
  const out: Record<ProfileKind, T[]> = { series: [], movies: [], anime: [] };
  const seen = new Set<string>();
  for (const r of newestFirst(rows)) {
    if (r.kind !== "watch") continue;
    const k = titleKey(r);
    if (seen.has(k)) continue;
    seen.add(k);
    const bucket = out[kindOf(r, anime)];
    if (bucket.length < cap) bucket.push(r);
  }
  return out;
}

/**
 * صفُّ «النشاط» أوّلَ «نظرة عامة»: آخرُ ما شاهده أو قيّمه أو راجعه (أحمد: «تظهر فيها آخر عمل شاهده حتى الحلقة او قيّمه او كتب
 * كومنت») — **والعملُ مرّةً واحدة بأحدث أفعاله**، والقوائمُ خارجه (صفُّ ملصقاتٍ لا يرسم اسمَ قائمة).
 */
export function activityRail<T extends ActivityLike>(rows: readonly T[], cap = 20): T[] {
  const out: T[] = [];
  const seen = new Set<string>();
  for (const r of newestFirst(rows)) {
    if (r.kind === "list") continue;
    const k = titleKey(r);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(r);
    if (out.length >= cap) break;
  }
  return out;
}

/** السجلُّ يصل الأحدثَ أوّلاً عادةً — والفرزُ هنا ضمانٌ لا افتراض (نسخةٌ فلا يُبدَّل الأصل) */
function newestFirst<T extends { at: string }>(rows: readonly T[]): T[] {
  return [...rows].sort((a, b) => (b.at ?? "").localeCompare(a.at ?? ""));
}

/** تصنيفٌ من أعلى تصنيفين: اسمُه بلغة القارئ، وكم عملاً هو تصنيفُها الأساسيّ من كم، ونسبتُها، وأعمالُه بترتيبها في القسم */
export type KindGenre<T> = { slug: string; name: string; pct: number; count: number; total: number; items: T[] };

/**
 * **أعلى تصنيفين في نوعٍ ونسبتُهما** (أحمد: «يظهر اعلى اثنين عنده … وجنبها النسبه»).
 *
 * ⚖️ T893 — **العملُ في تصنيفٍ واحدٍ لا في كلِّ وسومه** (أحمد ٩ ديسمبر بلقطة: «العمل لايتكرر يا يكون جريمة او دراما»): كان «بيت الورق»
 * يظهر في «دراما» و«جريمة» معاً لأنّ الوسمَ يُعدّ مرّةً لكلِّ تصنيف. الآن **تصنيفُه الأساسيّ** وحدَه — أوّلُ وسمٍ نعرفه في ترتيب TMDB
 * (TMDB يرتّب الوسومَ من الأغلب). **والنسبةُ نسبةُ أعمالٍ لا وسوم** («وضح سببها» — «ب»: «٤٠٪ · ٢٠ من ٥٠ مسلسل»): من الأعمال التي لها
 * تصنيفٌ معروف، فالأرقامُ التي تُكتب تحت العنوان هي ما في الصفّ حرفاً. والتعادلُ يحسمه الاسمُ فلا يتبدّل الترتيبُ بين فتحتين.
 */
export function topGenres<T extends { genres: number[] | null }>(items: readonly T[], locale: "ar" | "en", n = 2, cap = 30): KindGenre<T>[] {
  const tally = new Map<string, { name: string; count: number; items: T[] }>();
  let total = 0;
  for (const it of items) {
    const g = (it.genres ?? []).map((id) => browseGenreForId(id)).find((x) => !!x);
    if (!g) continue;
    total++;
    const cur = tally.get(g.slug) ?? { name: browseGenreName(g, locale), count: 0, items: [] };
    cur.count++;
    if (cur.items.length < cap) cur.items.push(it);
    tally.set(g.slug, cur);
  }
  if (!total) return [];
  return [...tally.entries()]
    .sort((a, b) => b[1].count - a[1].count || a[1].name.localeCompare(b[1].name))
    .slice(0, n)
    .map(([slug, v]) => ({ slug, name: v.name, pct: Math.round((v.count * 100) / total), count: v.count, total, items: v.items }));
}

/** شارةُ الملصق: تقييمُه (أو لا) وهل كتب عنه — من صفوف التقييمات وحدَها */
export type TitleMark = { rating: number | null; review: boolean };

/** خريطةُ الشارات بمفتاح `tv-1`/`movie-1` — ما لا تقييمَ له ولا مراجعة لا يدخلها فلا تُرسم له شارة */
export function marksOf(rows: readonly (Keyed & { rating: number | null; review: string | null })[]): Map<string, TitleMark> {
  const out = new Map<string, TitleMark>();
  for (const r of rows) {
    const review = !!r.review?.trim();
    if (r.rating == null && !review) continue;
    out.set(titleKey(r), { rating: r.rating, review });
  }
  return out;
}

/** «أعلى التقييمات» في نوع: المقيَّمُ منه بالرقم نزولاً (الصفوفُ تصل مرتّبةً — الفرزُ ضمانٌ ثابت) */
export function topRatedOf<T extends Keyed & { rating: number | null }>(rows: readonly T[], kind: ProfileKind, anime: ReadonlySet<string>, cap = 20): T[] {
  return rows
    .filter((r) => r.rating != null && kindOf(r, anime) === kind)
    .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))
    .slice(0, cap);
}

/** حقولُ سطر الملصق من صفّ النشاط */
type CaptionRow = ActivityLike & { season: number | null; episode: number | null; list_name: string | null };

/**
 * **سطرٌ تحت الملصق يقول ما فعله** — بلا ضمير (أحمد: «خلها موحده بالكتابة المعروفه للكل»): الحلقةُ لمشاهدة المسلسل (مداها إن
 * دُمجت في `list_name` كما يرسمها سجلُّ النشاط)، وإلّا اسمُ الفعل وعمرُه. و«آخر المشاهدات» يكتفي بالحلقة أو بالعمر (أحمد «٣أ»:
 * «تاريخ المشاهدة» تحت الفيلم) — فالفعلُ فيه واحد.
 */
export function activityCaption(r: CaptionRow, t: Dict, recent = false): string {
  const ago = timeAgoShort(r.at, t);
  if (r.kind === "watch" && r.media_type === "tv") {
    const ep = r.list_name ?? (r.season != null && r.episode != null ? t.diaryEpisode(r.season, r.episode) : null);
    if (ep) return ep;
  }
  if (recent) return ago;
  const noun = r.kind === "watch" ? t.profileActWatched : r.kind === "rate" ? t.profileActRated : t.profileActReviewed;
  return ago ? `${noun} · ${ago}` : noun;
}
