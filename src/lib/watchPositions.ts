import "server-only";
import { createClient } from "@/lib/supabase/server";
import { getMovie } from "@/lib/tmdb";
import type { WatchPositionView } from "@/core/watchPosition";
import type { HomeStoppedMovie } from "@/core/contracts/home";

/**
 * ====== 🆕 T821 — موضعُ المشاهدة: كتابةُ الخادم وقراءةُ صاحبه (هجرة ٣٠٧) ======
 *
 * 🔑 **الكتابةُ للخادم وحدَه** — `recordWatchPosition` في `lib/linkTokens.ts` (داخل سياج مفتاح الخدمة، D-898) بجانب
 * `recordSignal`: كلاهما ما يكتبه رابطُ جهازٍ لصاحبه.
 * 🔑 **القراءةُ بجلسة العضو** (RLS: صفوفُه وحدَه) — لا بابَ يقرأ موضعَ غيرِه.
 * وكلُّها صامتةُ الفشل: موضعٌ لا يُقرأ لا يكسر الرئيسيّة ولا صفحةَ العمل.
 */
export type PositionRow = WatchPositionView & { kind: "movie" | "episode"; tmdb_id: number; season: number | null; episode: number | null };

type Raw = { media_type: string; tmdb_id: number; season: number; episode: number; position_s: number; duration_s: number | null; source: string; updated_at: string; approx?: boolean | null };
/* 🆕 T825 — `approx` (هجرة ٣٠٩، شُغِّلت على الإنتاج قبل هذا السطر): موضعُ منصّةٍ مقدَّرٌ من نسبتها */
const COLS = "media_type, tmdb_id, season, episode, position_s, duration_s, source, updated_at, approx";
const shape = (r: Raw): PositionRow => ({
  kind: r.media_type === "movie" ? "movie" : "episode",
  tmdb_id: r.tmdb_id,
  season: r.media_type === "movie" ? null : r.season,
  episode: r.media_type === "movie" ? null : r.episode,
  seconds: r.position_s,
  duration: r.duration_s,
  source: r.source,
  at: r.updated_at,
  ...(r.approx ? { approx: true } : {}),
});
/** ما مضى عليه أكثرُ من هذا لا يُعرض (والكتابةُ التالية تنظّفه) */
const FRESH_DAYS = 180;
const since = () => new Date(Date.now() - FRESH_DAYS * 86_400_000).toISOString();

/** مواضعُ صاحب الجلسة كلُّها، الأحدثُ أوّلاً — للرئيسيّة */
export async function myWatchPositions(limit = 200): Promise<PositionRow[]> {
  try {
    const db = await createClient();
    const { data } = await db.from("watch_positions").select(COLS).gte("updated_at", since()).order("updated_at", { ascending: false }).limit(limit);
    return ((data ?? []) as Raw[]).map(shape);
  } catch {
    return [];
  }
}

/**
 * 🆕 T856 — **مواضعُ الأفلام وحدَها**، الأحدثُ أوّلاً: «أفلام أشاهدها» وعدُّها. القراءةُ العامّة (`myWatchPositions`) تجمع الحلقاتِ
 * والأفلام تحت سقفٍ واحد (٢٠٠)، فمن يتابع مسلسلاتٍ كثيرةً كانت أفلامُه الأقدمُ تسقط من القائمة والعدّ (مراجعةٌ مستقلّة).
 */
export async function myMoviePositions(limit = 300): Promise<PositionRow[]> {
  try {
    const db = await createClient();
    const { data } = await db.from("watch_positions").select(COLS).eq("media_type", "movie").gte("updated_at", since()).order("updated_at", { ascending: false }).limit(limit);
    return ((data ?? []) as Raw[]).map(shape);
  } catch {
    return [];
  }
}

/** مواضعُه في عملٍ واحد: الفيلمُ صفٌّ على الأكثر، والمسلسلُ صفٌّ لكلِّ حلقةٍ وقف فيها */
export async function myPositionsFor(kind: "tv" | "movie", tmdbId: number): Promise<PositionRow[]> {
  try {
    const db = await createClient();
    const { data } = await db
      .from("watch_positions")
      .select(COLS)
      .eq("media_type", kind === "tv" ? "episode" : "movie")
      .eq("tmdb_id", tmdbId)
      .gte("updated_at", since())
      .order("updated_at", { ascending: false })
      .limit(50);
    return ((data ?? []) as Raw[]).map(shape);
  } catch {
    return [];
  }
}

/** شكلُ العقد: بلا مفاتيح العمل (حاملُه يعرفها) */
export const positionView = (r: PositionRow): WatchPositionView => ({ seconds: r.seconds, duration: r.duration, source: r.source, at: r.at, ...(r.approx ? { approx: true } : {}) });

/** 🆕 T822 — موضعُه في **حلقةٍ واحدة** (صفحةُ الحلقة) — `null`: لا موضع، أو القراءةُ فشلت */
export async function myEpisodePosition(tvId: number, season: number, episode: number): Promise<WatchPositionView | null> {
  try {
    const db = await createClient();
    const { data } = await db
      .from("watch_positions")
      .select(COLS)
      .eq("media_type", "episode")
      .eq("tmdb_id", tvId)
      .eq("season", season)
      .eq("episode", episode)
      .gte("updated_at", since())
      .maybeSingle();
    return data ? positionView(shape(data as Raw)) : null;
  } catch {
    return null;
  }
}

/** كم فيلماً «واقفاً» تحمله الرئيسيّة: الأحدثُ وحدَه يهمّ من يريد أن يكمل، وكلُّ فيلمٍ نداءُ TMDB (مخبّأ) */
const STOPPED_MOVIES_MAX = 3;
/**
 * فيلمٌ تُرك منذ أكثرَ من هذا لا يتصدّر الرئيسيّة (مراجعةٌ مستقلّة: بطاقتُه بلا ✓ ولا «انسَ»، فكانت تمسك أوّلَ الصفّ ١٨٠ يوماً).
 * سطرُ صفحة الفيلم باقٍ بمدّته الكاملة — من يفتحه يجد أين وقف.
 */
const STOPPED_MOVIE_HOME_DAYS = 30;

/**
 * 🆕 T856 — صفوفُ الأفلام «الواقفة»: لها موضعٌ ولم تُشاهَد، الأحدثُ أوّلاً. `days`: لا أقدمَ من هذا (`null` = مدّةُ الحفظ كلُّها).
 * عدُّها لا يحتاج TMDB — فالرئيسيّةُ تعرف كم هي (`continue_movies_total`) بلا نداءٍ واحد.
 */
export function stoppedMovieRows(positions: PositionRow[], watchedMovieIds: Set<number>, days: number | null = null): PositionRow[] {
  const fresh = days == null ? 0 : Date.now() - days * 86_400_000;
  return positions.filter((p) => p.kind === "movie" && !watchedMovieIds.has(p.tmdb_id) && Date.parse(p.at) >= fresh);
}

/** 🆕 T856 — سقفُ «أفلام أشاهدها» (الورقةُ والمكتبة): كلُّ فيلمٍ نداءُ TMDB مخبّأ، ومن وقف في أكثرَ من هذا لا يتصفّحها كلَّها */
export const WATCHING_MOVIES_MAX = 60;

/**
 * 🆕 T822 — **أفلامٌ وقف في منتصفها** لبطاقات «تابِع المشاهدة»: أحدثُ ثلاثةٍ لم تُشاهَد، باسمها وصورتها من TMDB بلغة الطلب.
 * الموضعُ لا يحمل إلّا رقمَ العمل، والفيلمُ قد لا يكون في مكتبته (شغّله من سيرفره وحسب) — فلا يُعتمد على صفِّ المتابعة.
 * فيلمٌ فشل جلبُه يغيب وحدَه.
 */
export async function stoppedMovies(positions: PositionRow[], watchedMovieIds: Set<number>, opts: { max?: number; days?: number | null; budgetMs?: number } = {}): Promise<HomeStoppedMovie[]> {
  const rows = stoppedMovieRows(positions, watchedMovieIds, opts.days === undefined ? STOPPED_MOVIE_HOME_DAYS : opts.days).slice(0, opts.max ?? STOPPED_MOVIES_MAX);
  const one = async (p: PositionRow): Promise<HomeStoppedMovie | null> => {
    try {
      const m = await getMovie(p.tmdb_id);
      return { id: m.id, title: m.title, poster_path: m.poster_path ?? null, backdrop_path: m.backdrop_path ?? null, position: positionView(p) } satisfies HomeStoppedMovie;
    } catch {
      return null;
    }
  };
  /* بلا ميزانيّة (الرئيسيّة: ثلاثةٌ تحت سباقِها هي) — كلُّها معاً كما كانت */
  if (!opts.budgetMs) return (await Promise.all(rows.map(one))).filter((x): x is HomeStoppedMovie => x != null);
  /* 🆕 T856 — **قائمةٌ طويلة**: ستّون نداءً معاً على TMDB باردٍ قد تعلّق الردّ (مراجعةٌ مستقلّة). فثمانيةٌ في المرّة، وما لم يصل قبل
     الميعاد يغيب هذه المرّة ويحضر في الجلب التالي (المخبأُ يدفأ) — لا ردَّ معلّق */
  const out: (HomeStoppedMovie | null)[] = new Array(rows.length).fill(null);
  const until = Date.now() + opts.budgetMs;
  let next = 0;
  const worker = async () => {
    while (next < rows.length && Date.now() < until) {
      const i = next++;
      const left = until - Date.now();
      out[i] = await Promise.race([one(rows[i]), new Promise<null>((r) => setTimeout(() => r(null), Math.max(0, left)))]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(STOPPED_POOL, rows.length) }, worker));
  return out.filter((x): x is HomeStoppedMovie => x != null);
}
/** كم نداءً على TMDB في المرّة لقائمة «أفلام أشاهدها» */
const STOPPED_POOL = 8;
