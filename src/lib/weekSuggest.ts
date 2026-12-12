import { readLoopzCalendar, readLoopzCalendarTimed } from "@/lib/loopzCalendar";
import { getLocale, getTitleMode } from "@/lib/locale";
import { getContentPrefs } from "@/lib/data";
import { EMPTY_CONTENT_PREFS } from "@/core/contentPrefs";
import { wantsIndian } from "@/core/indianMute";
import { itemsForMember } from "@/core/loopzCalendar";
import type { HomeWeekSuggest } from "@/core/contracts/home";
import { sanitizeWeekSuggest, type WeekSuggestPrefs } from "@/core/weekSuggest";
import { BROWSE_GENRES } from "@/core/browse";
import { genreName } from "@/core/calendarWhere";

/** أنواعُ المفضّلة مخزّنةٌ بمعرّفات TMDB كما اختيرت (أفلامٌ غالباً)، والمسلسلاتُ لها معرّفاتُها («أكشن» ٢٨ ⇐ ١٠٧٥٩) — يُترجَم الطرفان بقاموس التصفّح الواحد */
function genresFor(ids: number[], kind: "movie" | "tv"): number[] {
  const out = new Set<number>();
  for (const id of ids) {
    const g = BROWSE_GENRES.find((x) => x.movie.includes(id) || x.tv.includes(id));
    for (const v of g ? g[kind] : [id]) out.add(v);
  }
  return [...out].slice(0, 6);
}

/**
 * ====== 🆕 T606 — «أسبوعك» حين يفرغ (استوديو س٤٢ «ب»، أحمد ٢٨ نوفمبر) ======
 *
 * **لماذا**: «عشان ما يكون الأسبوع فاضي تظهر فيه الأشياء في السينما… أو القادمة حسب اهتمام الشخص». اختار «ب»: القادمُ لذوقك ومعه
 * السينما، كلٌّ في يومه، **ومع إمكانية تحديد ما يظهر** (`WeekSuggestPrefs` في `ui_state.week`).
 *
 * - **يُحسب حين يفرغ الأسبوعُ وحدَه** (المستدعي يقرّر): أسبوعٌ فيه حلقةٌ واحدة يبقى كما هو.
 * - **السينما**: «قريباً» في صالات السعوديّة بتاريخ نزوله داخل الأيّام الأربعة عشر (`getCinema` — المخزنُ نفسُه).
 * - **لذوقك**: أفلامٌ ومسلسلاتٌ جديدةٌ تبدأ في الأيّام نفسِها من أنواعك المفضّلة (`favorite_genres`)، بالشعبيّة — وبلا أنواعٍ مختارة
 *   فالأشهرُ القادم. ما في مكتبتك أصلاً لا يُقترح.
 * - **سقفُ ستّة** في الأسبوعين، واحدٌ لكلِّ عمل: الشريطُ نافذةٌ لا قائمة.
 * - ~~ميزانيّةُ وقتٍ على TMDB والصالات في الطلب~~ ⇒ 🆕 T639 **تقويمُ لوبز**: يُبنى مرّةً في اليوم للجميع ويُقرأ هنا بقراءةٍ واحدة
 *   (`lib/loopzCalendar.ts`). السينما من قائمة الصالات نفسِها (`cinema_titles`)، و«لذوقك» من أنواعك؛ والسقفُ في اليوم وفي المجموع.
 */
export const WEEK_SUGGEST_MAX = 6;
const MAX = WEEK_SUGGEST_MAX;

/** يرتّب ما يقترب لأيّامٍ بعينها — من قراءةٍ واحدة */
export type WeekRank = (dates: string[], perDay: number, cap: number) => HomeWeekSuggest[];

/**
 * 🆕 T643 (مراجعةُ T643) — **قراءةٌ واحدةٌ وترتيبٌ بعد معرفة الأيّام**: التقويمُ يقرأ تقويمَ لوبز مع قراءاته الأخرى معاً (لا ينتظر أيّامَ
 * مكتبته)، ثمّ يرتّب بالأيّام الحرّة وحدَها. الترتيبُ قبل التصفية كان يُسقط عملاً: صفٌّ واحدٌ لكلِّ عمل (السينما أوّلاً) فيذهب الفيلمُ إلى
 * يومٍ مشغولٍ بحلقتك ثمّ يُصفّى فلا يظهر في يومه الحرّ. `rank` حسابٌ بلا قراءة.
 * 🆕 T781 — ومعه `late`: القراءةُ فاتها سقفُ الوقت (لا فراغُ القاعدة)، فيقول التقويمُ للجوال أن يعيد الطلب بعد ثوانٍ.
 */
export async function weekSuggestReader(o: {
  dates: string[];
  favGenres: number[];
  prefs: unknown;
  known: ReadonlySet<string>;
}): Promise<{ rank: WeekRank; late: boolean }> {
  const prefs = sanitizeWeekSuggest(o.prefs);
  const none: WeekRank = () => [];
  if (!o.dates.length || (!prefs.cinema && !prefs.taste)) return { rank: none, late: false };
  const sorted = [...o.dates].sort();
  const [{ read, late }, locale, mode, content] = await Promise.all([
    readLoopzCalendarTimed(sorted[0], sorted[sorted.length - 1]),
    getLocale().catch(() => "ar" as const),
    getTitleMode().catch(() => "loopz"),
    getContentPrefs().catch(() => EMPTY_CONTENT_PREFS),
  ]);
  if (!read) return { rank: none, late };
  const favs = o.favGenres.slice(0, 4);
  const filter = {
    prefs,
    genres: { movie: new Set(favs.length ? genresFor(favs, "movie") : []), tv: new Set(favs.length ? genresFor(favs, "tv") : []) },
    known: o.known,
    excludedLangs: content.excludedLanguages,
      indianOk: wantsIndian(content),
  };
  /* 🆕 T776 — نوعُ كلِّ عملٍ بلغة القارئ لشريط اليوم في التقويم: من مفضّلاتك أوّلاً (هو سببُ «لذوقك») */
  const genresOf = new Map<string, number[]>();
  for (const r of read.rows) if (r.genre_ids?.length && !genresOf.has(`${r.kind}-${r.tmdb_id}`)) genresOf.set(`${r.kind}-${r.tmdb_id}`, r.genre_ids);
  const lang = locale === "en" ? "en" : "ar";
  const rank: WeekRank = (dates, perDay, cap) =>
    dates.length
      ? itemsForMember(read.rows, { latest: read.latest, seen: read.seen, dates: new Set(dates), filter, perDay, cap, locale, mode }).map((x) => {
          const g = genreName(genresOf.get(`${x.kind}-${x.id}`), x.kind, filter.genres[x.kind], lang);
          return g ? { ...x, genre: g } : x;
        })
      : [];
  return { rank, late: false };
}

export async function weekSuggestions(o: {
  dates: string[];
  favGenres: number[];
  prefs: unknown;
  /** معرّفاتُ ما في المكتبة (`tv-1` · `movie-2`) — لا يُقترح ما عندك */
  known: ReadonlySet<string>;
  /** 🆕 T625 — سقفٌ أعلى حين يُصفّى الناتجُ بعدها (أيّامُ الحلقات في الرئيسيّة تُسقط، ثمّ يُقصّ إلى `MAX`) */
  cap?: number;
  /** 🆕 T639 — كم عملاً في اليوم الواحد على الأكثر (الرئيسيّةُ اثنان، والتقويمُ أكثر) */
  perDay?: number;
}): Promise<{ items: HomeWeekSuggest[]; prefs: WeekSuggestPrefs }> {
  const prefs = sanitizeWeekSuggest(o.prefs);
  if (!o.dates.length || (!prefs.cinema && !prefs.taste)) return { items: [], prefs };
  /* 🆕 T639 — **من تقويم لوبز المحفوظ لا من TMDB في الطلب** (أحمد ٢٩ نوفمبر: «تحسب مسبقا … و كل المستخدمين يسحب منه حسب
     اهتمامه»): قراءةٌ واحدةٌ للأيّام المطلوبة ثمّ التصفيةُ بذوقه ومكتبته (`core/loopzCalendar.ts`). كانت ميزانيّةُ ٠٫٩ ثانية
     على TMDB والصالات تُفرغ الأسبوعَ بصمت حين يبطؤ أحدهما */
  const sorted = [...o.dates].sort();
  const [read, locale, mode, content] = await Promise.all([
    readLoopzCalendar(sorted[0], sorted[sorted.length - 1]),
    getLocale().catch(() => "ar" as const),
    getTitleMode().catch(() => "loopz"),
    getContentPrefs().catch(() => EMPTY_CONTENT_PREFS),
  ]);
  if (!read) return { items: [], prefs };
  const favs = o.favGenres.slice(0, 4);
  const items = itemsForMember(read.rows, {
    latest: read.latest,
    seen: read.seen,
    dates: new Set(o.dates),
    filter: {
      prefs,
      genres: { movie: new Set(favs.length ? genresFor(favs, "movie") : []), tv: new Set(favs.length ? genresFor(favs, "tv") : []) },
      known: o.known,
      excludedLangs: content.excludedLanguages,
      indianOk: wantsIndian(content),
    },
    perDay: o.perDay ?? 2,
    cap: o.cap ?? MAX,
    locale,
    mode,
  });
  return { items, prefs };
}
