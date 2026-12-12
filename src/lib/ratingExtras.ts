import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { RatingExtras } from "@/core/ratingExtras";

/**
 * 🆕 T914 — **ما حول التقييم كتابةٌ ثانية** (حجّةُ صور الرأي T784 نفسُها): التقييمُ يُحفظ أوّلاً ولا يتعلّق بأعمدةٍ جديدة —
 * قبل أن تُشغَّل الهجرةُ ٣٢٣ لا أعمدة (`42703`/`PGRST204`) فتُتجاهل هذه وحدَها بصمتٍ ويبقى التقييمُ محفوظاً. وما سواها من
 * الأخطاء يُرمى ليُقال لصاحبه. الغائبُ لا يُكتب (D-152).
 */
type Target =
  | { kind: "episode"; show: number; season: number; episode: number }
  | { kind: "title"; tmdbId: number; mediaType: "tv" | "movie" };

const missingColumn = (e: { code?: string } | null) => !!e && (e.code === "42703" || e.code === "PGRST204");

export async function saveRatingExtras(supabase: SupabaseClient, uid: string, target: Target, x: RatingExtras | undefined): Promise<void> {
  if (!x) return;
  const rate: Record<string, unknown> = {};
  if (x.feeling !== undefined) rate.feeling = x.feeling;
  if (x.fav !== undefined) {
    rate.fav_person_id = x.fav?.person_id ?? null;
    rate.fav_character = x.fav?.character ?? null;
  }
  /* 🆕 T951 — قلبُ الحلقة وحدَها (العملُ قلبُه «المفضّلة» في القوائم) */
  if (x.liked !== undefined && target.kind === "episode") rate.favorite = x.liked;
  if (Object.keys(rate).length) {
    const q =
      target.kind === "episode"
        ? supabase.from("episode_ratings").update(rate).match({ user_id: uid, show_tmdb_id: target.show, season_number: target.season, episode_number: target.episode })
        : supabase.from("ratings").update(rate).match({ user_id: uid, tmdb_id: target.tmdbId, media_type: target.mediaType });
    const { error } = await q;
    if (error && !missingColumn(error)) throw error;
  }
  /* وقتُ المشاهدة والمنصّة للحلقة والفيلم وحدهما — المسلسلُ كاملاً لا وقتَ واحداً له */
  const watch: Record<string, unknown> = {};
  if (x.watched_at) watch.watched_at = new Date(Math.min(Date.parse(x.watched_at), Date.now())).toISOString();
  if (x.platform !== undefined) watch.platform = x.platform;
  if (!Object.keys(watch).length) return;
  if (target.kind === "episode") {
    let { error } = await supabase.from("watched_episodes").update(watch).match({ user_id: uid, show_tmdb_id: target.show, season_number: target.season, episode_number: target.episode });
    /* قبل الهجرة لا عمودَ للمنصّة: الوقتُ وحده يُكتب */
    if (missingColumn(error) && "platform" in watch && watch.watched_at) ({ error } = await supabase.from("watched_episodes").update({ watched_at: watch.watched_at }).match({ user_id: uid, show_tmdb_id: target.show, season_number: target.season, episode_number: target.episode }));
    if (error && !missingColumn(error)) throw error;
  } else if (target.mediaType === "movie") {
    let { error } = await supabase.from("watched_movies").update(watch).match({ user_id: uid, movie_tmdb_id: target.tmdbId });
    if (missingColumn(error) && "platform" in watch && watch.watched_at) ({ error } = await supabase.from("watched_movies").update({ watched_at: watch.watched_at }).match({ user_id: uid, movie_tmdb_id: target.tmdbId }));
    if (error && !missingColumn(error)) throw error;
  }
}

/** ما اخترتُه من قبل — يقرأ الأعمدةَ الجديدة ويعود فارغاً قبل الهجرة */
export async function readRatingExtras(
  supabase: SupabaseClient,
  uid: string,
  target: Target,
): Promise<{ feeling: string | null; fav_person_id: number | null; fav_character: string | null; watched_at: string | null; platform: string | null; source: string | null; liked: boolean | null }> {
  const empty = { feeling: null, fav_person_id: null, fav_character: null, watched_at: null, platform: null, source: null, liked: null };
  const rq =
    target.kind === "episode"
      ? supabase.from("episode_ratings").select("feeling, fav_person_id, fav_character").match({ user_id: uid, show_tmdb_id: target.show, season_number: target.season, episode_number: target.episode }).maybeSingle()
      : supabase.from("ratings").select("feeling, fav_person_id, fav_character").match({ user_id: uid, tmdb_id: target.tmdbId, media_type: target.mediaType }).maybeSingle();
  const wq =
    target.kind === "episode"
      ? supabase.from("watched_episodes").select("watched_at, platform, source").match({ user_id: uid, show_tmdb_id: target.show, season_number: target.season, episode_number: target.episode }).maybeSingle()
      : target.mediaType === "movie"
        ? supabase.from("watched_movies").select("watched_at, platform, source").match({ user_id: uid, movie_tmdb_id: target.tmdbId }).maybeSingle()
        : null;
  /* 🆕 T951 — قلبُ الحلقة في قراءةٍ مستقلّة: قبل الهجرة ٣٣٠ لا عمود، فلا تسقط معه القراءةُ الأولى */
  const lq =
    target.kind === "episode"
      ? supabase.from("episode_ratings").select("favorite").match({ user_id: uid, show_tmdb_id: target.show, season_number: target.season, episode_number: target.episode }).maybeSingle()
      : null;
  const [r, w, lk] = await Promise.all([rq, wq, lq]);
  let watch = (w && !w.error ? w.data : null) as { watched_at?: string | null; platform?: string | null; source?: string | null } | null;
  /* قبل الهجرة لا `platform`: يُقرأ الوقتُ والمصدرُ وحدهما */
  if (w && missingColumn(w.error)) {
    const again =
      target.kind === "episode"
        ? await supabase.from("watched_episodes").select("watched_at, source").match({ user_id: uid, show_tmdb_id: target.show, season_number: target.season, episode_number: target.episode }).maybeSingle()
        : await supabase.from("watched_movies").select("watched_at, source").match({ user_id: uid, movie_tmdb_id: (target as { tmdbId: number }).tmdbId }).maybeSingle();
    watch = (again.data as typeof watch) ?? null;
  }
  const rate = (!r.error ? r.data : null) as { feeling?: string | null; fav_person_id?: number | null; fav_character?: string | null } | null;
  return {
    ...empty,
    feeling: rate?.feeling ?? null,
    fav_person_id: rate?.fav_person_id ?? null,
    fav_character: rate?.fav_character ?? null,
    watched_at: watch?.watched_at ?? null,
    platform: watch?.platform ?? null,
    source: watch?.source ?? null,
    liked: lk && !lk.error ? !!(lk.data as { favorite?: boolean | null } | null)?.favorite : null,
  };
}
