import "server-only";
import { cleanReviewImages, type ReviewImage } from "@/core/reviewImages";
import { createClient } from "@/lib/supabase/server";
import { getTv, tvImdbIdStrict, isTmdbNotFound, isTmdbSeasonNotFound } from "@/lib/tmdb";
import { getSeasonForView } from "@/lib/seasonView";
import { seasonImdbRatings } from "@/lib/omdb";
import { getEpisodeRatings, getUser, getWatchedForShow, withIdentities } from "@/lib/data";
import { airedPerSeason, firstEpisodeOf } from "@/core/progress";
import { episodeKey } from "@/core/keys";
import { displayNameOf } from "@/core/people";
import type { EpisodePagePayload } from "@/core/contracts/title";
import { readRatingExtras } from "@/lib/ratingExtras";
import { isFeeling, cleanPlatform, REACTIONS_MIN, type Reactions } from "@/core/ratingExtras";

/**
 * ====== 🆕 T782 — صفحةُ الحلقة (أحمد ٥ ديسمبر: «ماتقدر تشوف آراء الناس عن الحلقة» — «١ب»، ثمّ «نفذ») ======
 *
 * كلُّ ما في الصفحة من مصادرها القائمة، بالتوازي: الحلقةُ من موسمها (`getSeasonForView` — مخبّأ، وهو نفسُه ما يرسم القائمة)،
 * ورقمُ IMDb من موسمه (`seasonImdbRatings` — مخبّأ أيضاً)، وحالتي من الجدولين، والمراجعاتُ من `episode_reviews` (هجرة ٢٩٩ — قبلها
 * لا دالّة فالقائمةُ فارغة لا عطل)، وعددُ غرفة النقاش. **السابقةُ والتالية من المبثوث وحدَه**: لا تُفتح صفحةُ حلقةٍ لم تُعرض.
 */
export async function episodePage(tvId: number, season: number, episode: number, anonymousLabel: string): Promise<EpisodePagePayload | null> {
  const me = await getUser();
  const [tv, view, watched, mine, reviews, talk, imdb, stats, imageRows, myImages, extras, reactionsRaw] = await Promise.all([
    /* عملٌ لا وجودَ له في TMDB ⇐ «غير موجود» (404) لا خطأُ خادم (مراجعةُ T782) */
    getTv(tvId).catch((e: unknown) => {
      if (isTmdbNotFound(e)) return null;
      throw e;
    }),
    getSeasonForView(tvId, season).catch((e: unknown) => {
      if (isTmdbSeasonNotFound(e) || isTmdbNotFound(e)) return null;
      throw e;
    }),
    me ? getWatchedForShow(tvId) : Promise.resolve(new Set<string>()),
    me ? getEpisodeRatings(tvId, me.id) : Promise.resolve(new Map()),
    episodeReviews(tvId, season, episode),
    talkCount(tvId, season, episode),
    tvImdbIdStrict(tvId)
      .then((iid) => seasonImdbRatings(iid, season))
      .catch(() => null),
    /* 🆕 T788 — تقييمُ لوبز وصورُ المراجعات وصوري: ثلاثُ قراءاتٍ تفشل وحدها قبل الهجرة ٣٠٢ فتعود فارغة */
    rpcOr<{ avg: number | null; votes: number }[]>("episode_rating_stats", { p_show: tvId, p_season: season, p_episode: episode }, []),
    rpcOr<(ReviewRow & { images: unknown })[]>("episode_image_reviews", { p_show: tvId, p_season: season, p_episode: episode }, []),
    me ? myEpisodeImages(me.id, tvId, season, episode) : Promise.resolve([] as ReviewImage[]),
    /* 🆕 T914 — شعوري وشخصيّتي ووقتُ مشاهدتي، وتصويتُ المجتمع — في الدفعة نفسِها (هجرة ٣٢٣ — قبلها فارغان) */
    me
      ? createClient()
          .then((sb) => readRatingExtras(sb, me.id, { kind: "episode", show: tvId, season, episode }))
          .catch(() => null)
      : Promise.resolve(null),
    rpcOr<Reactions | null>("episode_reactions", { p_show: tvId, p_season: season, p_episode: episode }, null),
  ]);
  const reactions = shownReactions(reactionsRaw);
  const imagesOf = new Map(imageRows.map((r) => [r.id, cleanReviewImages(r.images)]));
  const st = stats[0];
  if (!tv || !view) return null;
  const ep = view.episodes.find((e) => e.episode_number === episode);
  if (!ep) return null;
  const aired = airedPerSeason(tv);
  const first = firstEpisodeOf(tv);
  const mineRow = mine.get(`${season}-${episode}`);
  /* مراجعةٌ بصورٍ بلا نصّ لا تعيدها `episode_reviews` (شرطُها النصّ) — فتُدمج من صفوف الصور بترتيب الأحدث، بلا تكرار */
  const seen = new Set(reviews.map((r) => r.id));
  const merged = [...reviews, ...imageRows.filter((r) => !seen.has(r.id) && imagesOf.get(r.id)?.length)]
    .sort((a, b) => (a.updated_at < b.updated_at ? 1 : -1))
    .slice(0, 50);
  const named = await withIdentities(merged);
  return {
    show: { id: tv.id, name: tv.name, poster_path: tv.poster_path, backdrop_path: tv.backdrop_path },
    season_number: season,
    episode_number: episode,
    name: ep.name,
    overview: ep.overview,
    air_date: ep.air_date,
    runtime: ep.runtime,
    still_path: ep.still_path,
    imdb_rating: imdb?.[episode] ?? null,
    watched: watched.has(episodeKey(season, episode)),
    my_rating: mineRow?.rating ?? null,
    my_review: mineRow?.review ?? null,
    my_spoiler: !!mineRow?.has_spoiler,
    my_images: myImages,
    my_watched_at: extras?.watched_at ?? null,
    my_platform: cleanPlatform(extras?.platform),
    my_feeling: isFeeling(extras?.feeling) ? extras.feeling : null,
    my_fav: extras?.fav_person_id ? { person_id: extras.fav_person_id, character: extras.fav_character } : null,
    reactions,
    community: st && st.votes > 0 && st.avg != null ? { avg: Number(st.avg), votes: st.votes } : null,
    reviews: named.map((r) => ({
      /* الحقولُ تُنتقى واحداً واحداً: صفُّ الصور يحمل `images` خامّاً فلا يخرج إلّا منظّفاً من `imagesOf` */
      user_id: r.id,
      name: displayNameOf(r, anonymousLabel),
      username: r.username,
      avatar_url: r.avatar_url,
      rating: r.rating,
      review: r.review,
      has_spoiler: r.has_spoiler,
      updated_at: r.updated_at,
      mine: me?.id === r.id,
      ...(imagesOf.get(r.id)?.length ? { images: imagesOf.get(r.id) } : {}),
    })),
    talk_count: talk,
    ...neighbours(season, episode, aired, first),
    signed_in: !!me,
  };
}

/** 🆕 T914 — التوزيعُ يُعرض من ٢٠ صوتاً (`REACTIONS_MIN`): أقلُّ من ذلك يكشف اختيارَ شخصٍ بعينه — يُحجب هنا لا في التطبيق */
function shownReactions(r: Reactions | null): Reactions | null {
  if (!r || typeof r !== "object") return null;
  const feelings: Reactions["feelings"] = {};
  let total = 0;
  for (const [k, v] of Object.entries(r.feelings ?? {})) {
    if (isFeeling(k) && typeof v === "number" && v > 0) {
      feelings[k] = v;
      total += v;
    }
  }
  const characters = (Array.isArray(r.characters) ? r.characters : []).filter((c) => Number.isInteger(c?.person_id) && typeof c?.n === "number").slice(0, 5);
  const votes = characters.reduce((a, c) => a + c.n, 0);
  if (total < REACTIONS_MIN && votes < REACTIONS_MIN) return null;
  return { feelings: total >= REACTIONS_MIN ? feelings : {}, characters: votes >= REACTIONS_MIN ? characters : [] };
}

type ReviewRow = {
  id: string;
  nickname: string | null;
  username: string | null;
  avatar_url: string | null;
  hide_name: boolean;
  rating: number | null;
  review: string;
  updated_at: string;
  has_spoiler: boolean;
};

async function episodeReviews(show: number, season: number, episode: number): Promise<ReviewRow[]> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("episode_reviews", { p_show: show, p_season: season, p_episode: episode });
    /* قبل الهجرة ٢٩٩ لا دالّة (PGRST202): الصفحةُ تقول «لا مراجعات بعد» لا عطلاً */
    if (error || !data) return [];
    return data as ReviewRow[];
  } catch {
    return [];
  }
}

/** قراءةُ دالّةٍ تعود ببديلها عند أيّ خطأ — قبل هجرتها خصوصاً */
async function rpcOr<T>(fn: string, args: Record<string, number>, fallback: T): Promise<T> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc(fn, args);
    return error || data == null ? fallback : (data as T);
  } catch {
    return fallback;
  }
}

/** صوري في مراجعتي للحلقة من صفّي (سياسةُ «own episode ratings») */
async function myEpisodeImages(uid: string, show: number, season: number, episode: number): Promise<ReviewImage[]> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("episode_ratings")
      .select("images")
      .match({ user_id: uid, show_tmdb_id: show, season_number: season, episode_number: episode })
      .maybeSingle();
    return error || !data ? [] : cleanReviewImages((data as { images?: unknown }).images);
  } catch {
    return [];
  }
}

async function talkCount(show: number, season: number, episode: number): Promise<number> {
  try {
    const supabase = await createClient();
    const { count } = await supabase
      .from("title_posts")
      .select("id", { count: "exact", head: true })
      .eq("tmdb_id", show)
      .eq("media_type", "tv")
      .eq("season", season)
      .eq("episode", episode)
      .is("parent_id", null)
      .eq("hidden", false);
    return count ?? 0;
  } catch {
    return 0;
  }
}

/** السابقةُ والتالية في المبثوث: داخل الموسم، ثمّ آخرُ حلقةٍ من الموسم السابق أو أوّلُ التالي (بلا الخاصّات) */
export function neighbours(
  season: number,
  episode: number,
  aired: ReadonlyMap<number, number>,
  first: ReadonlyMap<number, number>,
): Pick<EpisodePagePayload, "prev" | "next"> {
  const f = first.get(season) ?? 1;
  const last = f + (aired.get(season) ?? 0) - 1;
  const seasons = [...aired.keys()].filter((n) => n >= 1 && (aired.get(n) ?? 0) > 0).sort((a, b) => a - b);
  let prev: EpisodePagePayload["prev"] = null;
  let next: EpisodePagePayload["next"] = null;
  if (episode > f) prev = { season, episode: episode - 1 };
  else {
    const ps = seasons.filter((n) => n < season).pop();
    if (ps != null) prev = { season: ps, episode: (first.get(ps) ?? 1) + (aired.get(ps) ?? 1) - 1 };
  }
  if (episode < last) next = { season, episode: episode + 1 };
  else {
    const ns = seasons.find((n) => n > season);
    if (ns != null) next = { season: ns, episode: first.get(ns) ?? 1 };
  }
  return { prev, next };
}

/** 🆕 T782 — كم حلقةً قيّمتُ من العمل (عدٌّ بلا صفوف، وسياسةُ الجدول تحصره في صفوفي) */
export async function myEpisodeRatedCount(tvId: number): Promise<number> {
  try {
    const supabase = await createClient();
    const { count } = await supabase.from("episode_ratings").select("show_tmdb_id", { count: "exact", head: true }).eq("show_tmdb_id", tvId);
    return count ?? 0;
  } catch {
    return 0;
  }
}
