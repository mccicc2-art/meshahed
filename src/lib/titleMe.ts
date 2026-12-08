import "server-only";
import { createClient } from "@/lib/supabase/server";
import { getUserId, type MovieProgressRow } from "@/lib/data";
import { watchedKeysSince, type WatchedRow } from "@/core/titleMe";

/**
 * 🆕 T868 (أحمد ٨ ديسمبر «اشتغل على ٢») — **حالتي في صفحة العمل برحلةٍ واحدةٍ إلى القاعدة لا ثلاث**.
 *
 * 🔑 **القياس**: `sme` (حالتي) وسيطُه ~٩٠ms في كلِّ فتحٍ من الشبكة — وصار أبطأَ ما في الخادم حين يجد تفاصيلَ العمل في الكاش
 * (`stm` ~٣٠). والسببُ تسلسلٌ لا استعلامٌ ثقيل:
 * - `getFollowState` و`isMovieWatched` و`getMovieProgress` تنتظر `getUser()` — **نداءٌ إلى خدمة الدخول** (محفوظٌ ١٠ ثوانٍ
 *   فقط في النسخة، فالفتحُ عادةً يدفعه) — ثمّ تسأل القاعدة.
 * - `getWatchedForShow` تقرأ صفَّ المتابعة (لحظةُ بدء الإعادة) **ثمّ** الحلقات.
 * الآن الهويّةُ من الرمز نفسِه (`getUserId` — كبقيّة قرّاء الصفحة: تقييمي وغلافي ومواضعي)، والاستعلاماتُ كلُّها معاً، وشرطُ
 * الإعادة يُطبَّق بعد وصولها (`core/titleMe.ts`).
 *
 * ⚖️ **الأمانُ كما هو**: القراءةُ بعميل العضو نفسِه، وPostgREST يتحقّق من توقيع الرمز ويحصر الصفوفَ بسياساتها — المعرّفُ هنا
 * فلترٌ لا صلاحيّة (القاعدةُ في `getUserId`). والكتاباتُ لا تمرّ من هنا.
 * ⚖️ **قرّاءُ `data.ts` الأصليّون باقون** لمن سواها (الويب وغيره) — هذا لصفحة العمل في التطبيق وحدَها، والحقولُ نفسُها بالمعنى نفسِه.
 */
type FollowState = { following: boolean; dropped: boolean };
const NOT_FOLLOWING: FollowState = { following: false, dropped: false };
const PAGE = 1000;

async function followRow(uid: string, tmdbId: number, kind: "tv" | "movie"): Promise<{ state: FollowState; rewatchSince: string | null }> {
  try {
    const db = await createClient();
    const { data } = await db
      .from("follows")
      .select("dropped, rewatch_started_at")
      .eq("user_id", uid)
      .eq("tmdb_id", tmdbId)
      .eq("media_type", kind)
      .maybeSingle();
    const row = data as { dropped?: boolean | null; rewatch_started_at?: string | null } | null;
    return { state: { following: !!row, dropped: !!row?.dropped }, rewatchSince: row?.rewatch_started_at ?? null };
  } catch {
    return { state: NOT_FOLLOWING, rewatchSince: null };
  }
}

/** كلُّ حلقاتي المشاهَدة من العمل بوقتها — صفحاتٌ من ألف (المسلسلاتُ الطويلة) كما في `getWatchedForShow` */
async function watchedRows(uid: string, showTmdbId: number): Promise<WatchedRow[]> {
  const out: WatchedRow[] = [];
  try {
    const db = await createClient();
    for (let from = 0; from < 100_000; from += PAGE) {
      const { data } = await db
        .from("watched_episodes")
        .select("season_number, episode_number, watched_at")
        .eq("user_id", uid)
        .eq("show_tmdb_id", showTmdbId)
        .order("season_number", { ascending: true })
        .order("episode_number", { ascending: true })
        .range(from, from + PAGE - 1);
      const rows = (data ?? []) as WatchedRow[];
      out.push(...rows);
      if (rows.length < PAGE) break;
    }
  } catch {
    /* ما وصل يبقى — كسلوك القارئ القديم */
  }
  return out;
}

/** متابعتي ومشاهدتي لمسلسل — بدل `getFollowState` + `getWatchedForShow` */
export async function myShowState(showTmdbId: number): Promise<{ follow: FollowState; watched: Set<string> }> {
  const uid = await getUserId();
  if (!uid) return { follow: NOT_FOLLOWING, watched: new Set() };
  const [f, rows] = await Promise.all([followRow(uid, showTmdbId, "tv"), watchedRows(uid, showTmdbId)]);
  return { follow: f.state, watched: watchedKeysSince(rows, f.rewatchSince) };
}

/** متابعتي ومشاهدتي وموضعي اليدويّ لفيلم — بدل `getFollowState` + `isMovieWatched` + `getMovieProgress` */
export async function myMovieState(movieTmdbId: number): Promise<{ follow: FollowState; watched: boolean; progress: MovieProgressRow | null }> {
  const none = { follow: NOT_FOLLOWING, watched: false, progress: null };
  const uid = await getUserId();
  if (!uid) return none;
  /* عميلٌ لا يُبنى ⇒ حالةٌ فارغة لا صفحةٌ ساقطة — كما كانت القرّاءُ الثلاثة تبتلع فشلها */
  const db = await createClient().catch(() => null);
  if (!db) return none;
  const [f, watched, progress] = await Promise.all([
    followRow(uid, movieTmdbId, "movie"),
    Promise.resolve(
      db.from("watched_movies").select("movie_tmdb_id").eq("user_id", uid).eq("movie_tmdb_id", movieTmdbId).maybeSingle(),
    ).then(
      ({ data }) => !!data,
      () => false,
    ),
    Promise.resolve(
      db
        .from("movie_progress")
        .select("movie_tmdb_id, position_minutes, runtime_minutes, title, poster_path")
        .eq("user_id", uid)
        .eq("movie_tmdb_id", movieTmdbId)
        .maybeSingle(),
    ).then(
      ({ data }) => (data as MovieProgressRow | null) ?? null,
      () => null,
    ),
  ]);
  return { follow: f.state, watched, progress };
}
