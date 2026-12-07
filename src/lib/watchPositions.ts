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
 * 🆕 T822 — **أفلامٌ وقف في منتصفها** لبطاقات «تابِع المشاهدة»: أحدثُ ثلاثةٍ لم تُشاهَد، باسمها وصورتها من TMDB بلغة الطلب.
 * الموضعُ لا يحمل إلّا رقمَ العمل، والفيلمُ قد لا يكون في مكتبته (شغّله من سيرفره وحسب) — فلا يُعتمد على صفِّ المتابعة.
 * فيلمٌ فشل جلبُه يغيب وحدَه.
 */
export async function stoppedMovies(positions: PositionRow[], watchedMovieIds: Set<number>): Promise<HomeStoppedMovie[]> {
  const fresh = Date.now() - STOPPED_MOVIE_HOME_DAYS * 86_400_000;
  const rows = positions.filter((p) => p.kind === "movie" && !watchedMovieIds.has(p.tmdb_id) && Date.parse(p.at) >= fresh).slice(0, STOPPED_MOVIES_MAX);
  const out = await Promise.all(
    rows.map(async (p) => {
      try {
        const m = await getMovie(p.tmdb_id);
        return { id: m.id, title: m.title, poster_path: m.poster_path ?? null, backdrop_path: m.backdrop_path ?? null, position: positionView(p) } satisfies HomeStoppedMovie;
      } catch {
        return null;
      }
    }),
  );
  return out.filter((x): x is HomeStoppedMovie => x != null);
}
