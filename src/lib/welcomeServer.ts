import "server-only";
import { createClient } from "@/lib/supabase/server";
import { getFollowGenresOf, getFollows, getFollowsOf, getUserId } from "@/lib/data";
import { tallyGenres } from "@/components/LibraryAnalysis";
import { tasteMatch } from "@/core/tasteMatch";
import {
  airingTv,
  getMovieFor,
  getTvFor,
  nowPlayingMovies,
  searchMulti,
  topTenAnimeThisWeek,
  trendingWeekOf,
  upcomingMovies,
  type SearchResult,
} from "@/lib/tmdb";
import { welcomeSeeds } from "@/lib/welcomeSeeds";
import { safeImagePath } from "@/lib/watchMark";
import { baseFromName, usernameCandidates } from "@/core/usernameSuggest";
import { cleanUsername, usernameIssue } from "@/core/username";
import type {
  WelcomeLibraryBody,
  WelcomeLibraryItem,
  WelcomeLibraryState,
  WelcomeSeedItem,
  WelcomeTitlesTab,
  WelcomeUpTo,
} from "@/core/contracts/welcome";

/**
 * ====== 🆕 T731 — ما يحتاجه الترحيبُ ذو الصفحات السبع في الخادم (أحمد ٣ ديسمبر) ======
 *
 * - **اسمُ المستخدم المقترح**: من الاسم الأوّل (`usernameSuggest`)، يُفحص توفّرُه مرشّحاً بعد مرشّح بالدالّة نفسِها التي
 *   يفحص بها الحقلُ وهو يُكتب (`username_available`).
 * - **صفحاتُ الاختيار**: الأعمالُ المختارةُ باليد، والرائجُ، وما في السينما، والقادم، والبحث — بلا كتابة.
 * - **المكتبةُ في الخلفية**: الحالُ المطلوبةُ تُكتب بعد الصفحة الخامسة (أحمد «٥أ»)، وتُقرأ لتحديد ما نقلته منصّةٌ مسبقاً.
 *
 * ⚖️ **المساراتُ التي تقرأ هذا مفتوحةٌ لمن لم يُتمّ الترحيب** — فلا يُقبل من العميل عنوانٌ ولا ملصق: الأرقامُ وحدَها،
 * والاسمُ والملصقُ من TMDB هنا. وكلُّ قائمةٍ مسقوفة.
 */

const MAX_LIBRARY = 60;
const MAX_TITLES = 30;

/* ===================== اسمُ المستخدم ===================== */

async function firstFree(candidates: string[]): Promise<string | null> {
  if (!candidates.length) return null;
  try {
    const supabase = await createClient();
    for (const name of candidates) {
      const { data, error } = await supabase.rpc("username_available", { p_username: name });
      if (error) return null;
      if (data === true) return name;
    }
  } catch {
    /* تعذّر الفحص ⇒ لا اقتراح؛ الحقلُ يبقى كما هو */
  }
  return null;
}

/** اقتراحٌ متاحٌ من «الاسم الظاهر» (اسمُ Google عادةً) — أو اسمٌ محايدٌ بأرقام لمن لا يُعرف اسمُه بحروفٍ لاتينيّة */
export async function suggestUsername(nickname: string): Promise<string | null> {
  return firstFree(usernameCandidates(baseFromName(nickname), 6));
}

/** بديلٌ لاسمٍ كتبه فوجده مأخوذاً أو محجوزاً: الاسمُ نفسُه بأرقام («استخدم ahmed_47») */
export async function alternativeFor(typed: string): Promise<string | null> {
  const clean = cleanUsername(typed);
  const base = clean && !usernameIssue(clean) ? clean.replace(/_?\d+$/, "") || clean : null;
  return firstFree(usernameCandidates(base, 6).filter((n) => n !== clean));
}

/* ===================== صفحاتُ الاختيار ===================== */

const yearOf = (r: SearchResult) => ((r.first_air_date ?? r.release_date) ?? "").slice(0, 4) || null;

/** أنمي = رسومٌ يابانيّة — القاعدةُ نفسُها التي تعلّم بها المكتبةُ الأنمي (`isAnime`) */
function shelfOf(r: SearchResult): "show" | "movie" | "anime" {
  const g = (r as { genre_ids?: number[] }).genre_ids ?? [];
  const c = (r as { origin_country?: string[] }).origin_country ?? [];
  if (g.includes(16) && c.includes("JP")) return "anime";
  return r.media_type === "movie" ? "movie" : "show";
}

function itemOf(r: SearchResult): WelcomeSeedItem | null {
  if (r.media_type !== "tv" && r.media_type !== "movie") return null;
  return {
    id: r.id,
    mediaType: r.media_type,
    title: (r.title ?? r.name ?? "").trim(),
    posterPath: r.poster_path ?? null,
    shelf: shelfOf(r),
    year: yearOf(r),
  };
}

function uniq(rows: (WelcomeSeedItem | null)[]): WelcomeSeedItem[] {
  const seen = new Set<string>();
  const out: WelcomeSeedItem[] = [];
  for (const r of rows) {
    if (!r || !r.posterPath || !r.title) continue;
    const k = `${r.mediaType}-${r.id}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(r);
  }
  return out.slice(0, MAX_TITLES);
}

/**
 * ما تعرضه صفحةُ الاختيار. `q` بحثٌ (حرفان فأكثر) و`kind` يقصره على المسلسلات في «ماذا تشاهد الآن؟».
 * الرائجُ والسينما والقادمُ نداءاتُ صفوفٍ مخبَّأةٌ قائمة — لا نداءَ جديدٌ لـTMDB لا تعرفه الرئيسية.
 */
export async function welcomeTitles(tab: WelcomeTitlesTab, q: string, kind: "tv" | "all"): Promise<WelcomeSeedItem[]> {
  const query = q.trim();
  if (query.length >= 2) {
    const rows = await searchMulti(query).catch(() => [] as SearchResult[]);
    return uniq(rows.filter((r) => (kind === "tv" ? r.media_type === "tv" : true)).map(itemOf));
  }
  if (tab === "seeds" || tab === "shows" || tab === "movies" || tab === "anime") {
    const seeds = await welcomeSeeds();
    const want = tab === "shows" ? "show" : tab === "movies" ? "movie" : tab === "anime" ? "anime" : null;
    const picked = seeds
      .filter((s) => !want || s.shelf === want)
      .map(({ id, mediaType, title, posterPath, shelf, year }) => ({ id, mediaType, title, posterPath, shelf, year: year ?? null }));
    if (!want) return picked;
    /* المختارةُ باليد أوّلاً (قائمةُ أحمد)، ثمّ رائجُ الأسبوع من الجهة نفسِها — فلا تقصر الشبكةُ على أربعة أعمال */
    const more =
      want === "anime"
        ? (await topTenAnimeThisWeek(18).catch(() => [])).map((r) => ({ ...r, media_type: "tv" as const }))
        : await trendingWeekOf(want === "movie" ? "movie" : "tv").catch(() => []);
    return uniq([...picked, ...more.map(itemOf).filter((r) => r && (want === "anime" || r.shelf !== "anime"))]);
  }
  if (tab === "now") {
    const [tv, mv] = await Promise.all([trendingWeekOf("tv").catch(() => []), trendingWeekOf("movie").catch(() => [])]);
    const mixed: SearchResult[] = [];
    for (let i = 0; i < Math.max(tv.length, mv.length); i++) {
      if (tv[i]) mixed.push(tv[i]);
      if (mv[i]) mixed.push(mv[i]);
    }
    return uniq(mixed.map(itemOf));
  }
  if (tab === "cinema") {
    const r = await nowPlayingMovies().catch(() => null);
    return uniq((r?.results ?? []).map(itemOf));
  }
  /* قريباً: أفلامٌ قادمة ومسلسلاتٌ تُعرض الآن بحلقاتٍ جديدة — ما يملأ «أسبوعك» */
  const [up, airing, anime] = await Promise.all([
    upcomingMovies().catch(() => []),
    airingTv().catch(() => []),
    topTenAnimeThisWeek(6).catch(() => []),
  ]);
  const mixed: SearchResult[] = [];
  for (let i = 0; i < Math.max(up.length, airing.length); i++) {
    if (up[i]) mixed.push(up[i]);
    if (airing[i]) mixed.push({ ...airing[i], media_type: "tv" });
  }
  return uniq([...mixed, ...anime].map(itemOf));
}

/** «ماذا تشاهد الآن؟» للمسلسلات وحدَها: المختارةُ باليد ثمّ ما يُعرض الآن والأنمي الرائج */
export async function welcomeShows(tab: "shows" | "anime" | "now"): Promise<WelcomeSeedItem[]> {
  if (tab === "anime") {
    const [seeds, top] = await Promise.all([welcomeTitles("anime", "", "tv"), topTenAnimeThisWeek(12).catch(() => [])]);
    return uniq([...seeds, ...top.map((r) => itemOf({ ...r, media_type: "tv" }))]);
  }
  if (tab === "now") {
    const [airing, trend] = await Promise.all([airingTv().catch(() => []), trendingWeekOf("tv").catch(() => [])]);
    return uniq([...airing, ...trend].map((r) => itemOf({ ...r, media_type: "tv" })));
  }
  const seeds = await welcomeTitles("shows", "", "tv");
  const trend = await trendingWeekOf("tv").catch(() => []);
  return uniq([...seeds, ...trend.map((r) => itemOf({ ...r, media_type: "tv" }))]);
}

/* ===================== المكتبة ===================== */

type Resolved = { title: string; posterPath: string | null; genres: number[]; anime: boolean };

/** الاسمُ والملصقُ والتصنيفُ من TMDB — ستّةً ستّةً بمهلة؛ ما تعذّر يُكتب بلا ملصقٍ ولا يُسقط */
async function resolve(items: { id: number; mediaType: "tv" | "movie" }[]): Promise<Map<string, Resolved>> {
  const out = new Map<string, Resolved>();
  for (let i = 0; i < items.length; i += 6) {
    await Promise.all(
      items.slice(i, i + 6).map(async (it) => {
        const key = `${it.mediaType}-${it.id}`;
        try {
          const d = await Promise.race([
            it.mediaType === "tv" ? getTvFor(it.id) : getMovieFor(it.id),
            new Promise<null>((r) => setTimeout(() => r(null), 4000)),
          ]);
          if (!d) return;
          const name = "name" in d ? d.name : (d as { title?: string }).title;
          const genres = (d.genres ?? []).map((g) => g.id);
          const anime = genres.includes(16) && ((d as { origin_country?: string[] }).origin_country ?? []).includes("JP");
          out.set(key, { title: String(name ?? "").slice(0, 300), posterPath: d.poster_path ?? null, genres, anime });
        } catch {
          /* لا شيء: يُتخطّى العملُ وحدَه */
        }
      }),
    );
  }
  return out;
}

const asState = (v: unknown): WelcomeLibraryState => (v === "done" ? "done" : v === "some" ? "some" : "none");
const asUpTo = (v: unknown): WelcomeUpTo | null => {
  const s = Number((v as WelcomeUpTo | null)?.season);
  const e = Number((v as WelcomeUpTo | null)?.episode);
  return Number.isInteger(s) && s >= 1 && s <= 1000 && Number.isInteger(e) && e >= 1 && e <= 20_000 ? { season: s, episode: e } : null;
};
const asKind = (v: unknown): "tv" | "movie" | null => (v === "tv" ? "tv" : v === "movie" ? "movie" : null);

/** جسمُ `welcome/library` بعد التنظيف: أرقامٌ صحيحة، بلا تكرار، بسقف */
export function cleanLibraryBody(body: WelcomeLibraryBody | null): {
  items: { id: number; mediaType: "tv" | "movie"; state: WelcomeLibraryState; upTo: WelcomeUpTo | null }[];
  removed: { id: number; mediaType: "tv" | "movie" }[];
} {
  const seen = new Set<string>();
  const items = (Array.isArray(body?.items) ? body!.items : [])
    .map((x) => ({ id: Number(x?.id), mediaType: asKind(x?.mediaType), state: asState(x?.state), upTo: asUpTo(x?.upTo) }))
    .filter((x): x is { id: number; mediaType: "tv" | "movie"; state: WelcomeLibraryState; upTo: WelcomeUpTo | null } => {
      if (!x.mediaType || !Number.isInteger(x.id) || x.id <= 0) return false;
      const k = `${x.mediaType}-${x.id}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, MAX_LIBRARY)
    /* الموضعُ للمسلسل في «أشاهده» وحدَه */
    .map((x) => ({ ...x, upTo: x.state === "some" && x.mediaType === "tv" ? x.upTo : null }));
  const removed = (Array.isArray(body?.removed) ? body!.removed : [])
    .map((x) => ({ id: Number(x?.id), mediaType: asKind(x?.mediaType) }))
    .filter((x): x is { id: number; mediaType: "tv" | "movie" } => !!x.mediaType && Number.isInteger(x.id) && x.id > 0 && !seen.has(`${x.mediaType}-${x.id}`))
    .slice(0, MAX_LIBRARY);
  return { items, removed };
}

/**
 * يكتب الحالَ المطلوبة: المتابعةُ صفوفاً في نداءٍ واحد (لا ستّون نداءً — حدُّ المعدّل كان سيُسقط بعضها صامتاً)، ثمّ التقدّمُ
 * بالفعل القائم نفسِه (`applyOnboardingProgress`: «شاهدته» حلقاتُه كاملة · «أشاهده» إلى موضعه)، وما أُلغي يُحذف.
 */
export async function writeWelcomeLibrary(
  clean: ReturnType<typeof cleanLibraryBody>,
  applyProgress: (items: { tmdbId: number; mediaType: "tv" | "movie"; progress: "none" | "some" | "done"; upTo: WelcomeUpTo | null }[]) => Promise<unknown>,
): Promise<number> {
  const uid = await getUserId();
  if (!uid) return 0;
  const supabase = await createClient();

  if (clean.removed.length) {
    for (const r of clean.removed) {
      await supabase.from("follows").delete().match({ user_id: uid, tmdb_id: r.id, media_type: r.mediaType });
      if (r.mediaType === "movie") await supabase.from("watched_movies").delete().match({ user_id: uid, movie_tmdb_id: r.id });
      else await supabase.from("watched_episodes").delete().match({ user_id: uid, show_tmdb_id: r.id });
    }
  }
  if (!clean.items.length) return 0;

  const meta = await resolve(clean.items);
  const rows = clean.items
    .filter((it) => meta.has(`${it.mediaType}-${it.id}`))
    .map((it) => {
      const m = meta.get(`${it.mediaType}-${it.id}`)!;
      return {
        user_id: uid,
        tmdb_id: it.id,
        media_type: it.mediaType,
        title: m.title,
        poster_path: safeImagePath(m.posterPath),
        genres: m.genres.length ? m.genres : null,
        is_anime: it.mediaType === "tv" ? m.anime : null,
      };
    });
  if (!rows.length) return 0;
  const { error } = await supabase.from("follows").upsert(rows, { onConflict: "user_id,tmdb_id,media_type" });
  if (error) {
    /* عمودٌ أحدثُ غائب؟ الأعمدةُ الأساسيّةُ وحدَها — المتابعةُ أهمُّ من تصنيفها */
    const base = rows.map(({ user_id, tmdb_id, media_type, title, poster_path }) => ({ user_id, tmdb_id, media_type, title, poster_path }));
    const again = await supabase.from("follows").upsert(base, { onConflict: "user_id,tmdb_id,media_type" });
    if (again.error) throw new Error(again.error.message);
  }

  const written = new Set(rows.map((r) => `${r.media_type}-${r.tmdb_id}`));

  /* 🆕 مراجعةُ T731 — **تغييرُ الحال يمحو أثرَ الحال السابقة** (رجع وغيّر: «شاهدته» صار «أنوي» أو «أشاهده حتى ح٣»): الكتابةُ
     تضيف فقط، فما كتبته الحالُ الأولى يُزال قبل كتابة الثانية — للأعمال التي في الجسم وحدَها (ما لمسه هو؛ المنقولُ الذي لم
     يُلمس لا يُرسل أصلاً). «أشاهده» تُمحى حلقاتُه ثمّ تُكتب حتى موضعه، و«شاهدته» يُرفع عنه «ابدأ» */
  const ids = (kind: "tv" | "movie", st: WelcomeLibraryState) =>
    clean.items.filter((it) => it.mediaType === kind && it.state === st && written.has(`${kind}-${it.id}`)).map((it) => it.id);
  const planMovies = ids("movie", "none");
  const planShows = ids("tv", "none");
  const nowShows = ids("tv", "some");
  const doneShows = ids("tv", "done");
  try {
    if (planMovies.length) await supabase.from("watched_movies").delete().eq("user_id", uid).in("movie_tmdb_id", planMovies);
    const wipe = [...planShows, ...nowShows];
    if (wipe.length) await supabase.from("watched_episodes").delete().eq("user_id", uid).in("show_tmdb_id", wipe);
    const unstart = [...planShows, ...doneShows];
    if (unstart.length) await supabase.from("follows").update({ watch_state: null }).eq("user_id", uid).eq("media_type", "tv").in("tmdb_id", unstart);
  } catch {
    /* المحوُ تمهيدٌ — فشلُه لا يمنع الكتابة */
  }
  const progress = clean.items
    .filter((it) => it.state !== "none" && written.has(`${it.mediaType}-${it.id}`))
    .map((it) => ({ tmdbId: it.id, mediaType: it.mediaType, progress: it.state, upTo: it.upTo }));
  /* الفعلُ القائمُ يقصّ عند ٢٤: دفعاتٌ */
  for (let i = 0; i < progress.length; i += 24) {
    try {
      await applyProgress(progress.slice(i, i + 24));
    } catch {
      /* التقدّمُ أثرُ المتابعة لا شرطُها */
    }
  }
  return rows.length;
}

/**
 * ما في مكتبته الآن — بحالِ كلِّ عمل. يقرؤه الترحيبُ بعد ربط منصّة ليحدّد ما نُقل مسبقاً في صفحات الاختيار.
 * الحالُ بقاعدة المكتبة: فيلمٌ شوهد = «شاهدته»؛ مسلسلٌ شوهدت حلقاتُه المعروضةُ كلُّها = «شاهدته»، وبعضُها أو «ابدأ» = «أشاهده».
 */
export async function welcomeLibrarySnapshot(): Promise<WelcomeLibraryItem[]> {
  const uid = await getUserId();
  if (!uid) return [];
  const supabase = await createClient();
  const { data: follows } = await supabase
    .from("follows")
    .select("tmdb_id, media_type, title, poster_path, aired_episodes, total_episodes, watch_state, is_anime, added_at")
    .eq("user_id", uid)
    .order("added_at", { ascending: false })
    .limit(200);
  const rows = (follows ?? []) as {
    tmdb_id: number;
    media_type: "tv" | "movie";
    title: string | null;
    poster_path: string | null;
    aired_episodes: number | null;
    total_episodes: number | null;
    watch_state: string | null;
    is_anime: boolean | null;
  }[];
  if (!rows.length) return [];
  const movieIds = rows.filter((r) => r.media_type === "movie").map((r) => r.tmdb_id);
  const showIds = rows.filter((r) => r.media_type === "tv").map((r) => r.tmdb_id);
  /* الحلقاتُ صفحاتٍ بألف (سقفُ PostgREST للطلب الواحد) — سجلٌّ كبيرٌ منقولٌ لا يُقرأ ناقصاً فيُخطئ حالَه */
  const readEpisodes = async () => {
    const all: { show_tmdb_id: number; season_number: number; episode_number: number }[] = [];
    for (let page = 0; page < 20 && showIds.length; page++) {
      const { data } = await supabase
        .from("watched_episodes")
        .select("show_tmdb_id, season_number, episode_number")
        .eq("user_id", uid)
        .in("show_tmdb_id", showIds)
        .order("show_tmdb_id")
        .order("season_number")
        .order("episode_number")
        .range(page * 1000, page * 1000 + 999);
      const rows = (data ?? []) as typeof all;
      all.push(...rows);
      if (rows.length < 1000) break;
    }
    return { data: all };
  };
  const [movies, eps] = await Promise.all([
    movieIds.length ? supabase.from("watched_movies").select("movie_tmdb_id").eq("user_id", uid).in("movie_tmdb_id", movieIds) : Promise.resolve({ data: [] }),
    readEpisodes(),
  ]);
  const seenMovies = new Set(((movies.data ?? []) as { movie_tmdb_id: number }[]).map((m) => m.movie_tmdb_id));
  const perShow = new Map<number, { count: number; last: WelcomeUpTo | null }>();
  for (const e of (eps.data ?? []) as { show_tmdb_id: number; season_number: number; episode_number: number }[]) {
    const cur = perShow.get(e.show_tmdb_id) ?? { count: 0, last: null };
    cur.count++;
    if (e.season_number > 0 && (!cur.last || e.season_number > cur.last.season || (e.season_number === cur.last.season && e.episode_number > cur.last.episode)))
      cur.last = { season: e.season_number, episode: e.episode_number };
    perShow.set(e.show_tmdb_id, cur);
  }
  return rows.map((r) => {
    const base = {
      id: r.tmdb_id,
      mediaType: r.media_type,
      title: r.title ?? "",
      posterPath: r.poster_path,
      shelf: r.media_type === "movie" ? ("movie" as const) : r.is_anime ? ("anime" as const) : ("show" as const),
    };
    if (r.media_type === "movie") return { ...base, state: seenMovies.has(r.tmdb_id) ? ("done" as const) : ("none" as const) };
    const w = perShow.get(r.tmdb_id);
    const aired = r.aired_episodes ?? r.total_episodes ?? 0;
    if (w && aired > 0 && w.count >= aired) return { ...base, state: "done" as const };
    /* صفٌّ جديدٌ لم تُحسب أعدادُه بعد (`aired_episodes` فارغ): حلقاتٌ بلا «ابدأ» = «شاهدته» — «أشاهده» يكتب «ابدأ» دائماً */
    if (w && w.count > 0 && aired === 0 && r.watch_state !== "started") return { ...base, state: "done" as const };
    if ((w && w.count > 0) || r.watch_state === "started") return { ...base, state: "some" as const, upTo: w?.last ?? null };
    return { ...base, state: "none" as const };
  });
}

/** 🆕 أحمد «٩أ» — الأنواعُ تُستنتج من مكتبته بدل صفحتها: أكثرُ خمسةِ أنواعٍ تكراراً في أعماله */
export async function inferredGenres(): Promise<number[]> {
  const uid = await getUserId();
  if (!uid) return [];
  try {
    const supabase = await createClient();
    const { data } = await supabase.from("follows").select("genres").eq("user_id", uid).limit(200);
    const count = new Map<number, number>();
    for (const r of (data ?? []) as { genres: number[] | null }[]) for (const g of r.genres ?? []) count.set(g, (count.get(g) ?? 0) + 1);
    return [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([g]) => g);
  } catch {
    return [];
  }
}

/* ============================================================
   🆕 T731 — «أشخاص بذوقك»: ما بينكما (أحمد «١أ» + «اظهر نسبة تطابق الذائقة»)
   ============================================================
   ⚖️ **ولا دالّةَ قاعدةٍ جديدة**: مكتبةُ الآخر من `user_public_follows` وأنواعُها من `user_follow_genres` — كلتاهما
   محروسةٌ بـ`can_view_profile`، فالحسابُ الخاصُّ لا يُخرج صفّاً ولا ملصقاً ولا نسبة. والنسبةُ حسابُ صفحة الإحصاءات بعينه
   (`tasteMatch` على مكتبتين كاملتين) فلا يرى العضوُ رقمين لشخصٍ واحد. */

/** مفاتيحُ مكتبتي («tv-1399») مع مكتبتي نفسِها — المسارُ يحتاج الاثنين: البذرةَ للمطابقة، والأنواعَ للنسبة */
export async function myLibraryKeys(): Promise<{ keys: string[]; genres: (number[] | null)[] }> {
  const mine = await getFollows().catch(() => []);
  return { keys: mine.map((f) => `${f.media_type}-${f.tmdb_id}`), genres: mine.map((f) => f.genres ?? null) };
}

/**
 * ملصقاتُ ما بيني وبين كلِّ مقترَحٍ (حتى ثلاثة، الأحدثُ عنده أوّلاً) ونسبةُ تطابق الذوق.
 * `keySet` هي البذرةُ نفسُها التي عدّت `shared` — فالملصقاتُ من العدد المكتوب بجانبها لا من غيره.
 * الفشلُ لكلِّ شخصٍ وحدَه فراغٌ: السطرُ يعود إلى العدد وحدَه ولا تسقط الصفحة.
 */
export async function peopleBetween(
  ids: string[],
  keySet: ReadonlySet<string>,
  myGenres: (number[] | null)[],
): Promise<Map<string, { posters: string[]; match: number | null }>> {
  const out = new Map<string, { posters: string[]; match: number | null }>();
  /* الأنواعُ مفاتيحُ لا أسماء (`bySlug`) — اللغةُ لا تغيّر النسبة */
  const myTally = tallyGenres(myGenres, "ar").bySlug;
  await Promise.all(
    ids.slice(0, 12).map(async (id) => {
      try {
        const [theirs, genres] = await Promise.all([getFollowsOf(id), getFollowGenresOf(id)]);
        const posters: string[] = [];
        for (const f of theirs) {
          if (posters.length >= 3) break;
          const path = safeImagePath(f.poster_path);
          if (path && keySet.has(`${f.media_type}-${f.tmdb_id}`) && !posters.includes(path)) posters.push(path);
        }
        const m = tasteMatch(myTally, tallyGenres(theirs.map((f) => genres.get(`${f.media_type}-${f.tmdb_id}`) ?? null), "ar").bySlug);
        out.set(id, { posters, match: m.thin ? null : m.pct });
      } catch {
        out.set(id, { posters: [], match: null });
      }
    }),
  );
  return out;
}
