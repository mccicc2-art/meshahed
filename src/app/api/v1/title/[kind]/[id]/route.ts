import { NextRequest, after } from "next/server";
import { getTv, getMovie, getTrailer, isAnime, isTmdbNotFound } from "@/lib/tmdb";
import { movedTo, resolveMoved, storedTitle } from "@/lib/titleMoves";
import {
  getFollowState,
  getWatchedForShow,
  isMovieWatched,
  getMovieProgress,
  getUserId,
  getMyRating,
  getMyArtFor,
  getProfile,
} from "@/lib/data";
import { hasSkipList } from "@/core/filler";
import { airedPerSeason, airedEpisodeCount, firstEpisodeOf } from "@/core/progress";
import { seasonPartsFor } from "@/lib/seasonParts";
import { myEpisodeRatedCount } from "@/lib/episodePage";
import { handle, positiveInt, limited, fail } from "@/lib/v1";
import { originAdjectives } from "@/core/region";
import { getLocale } from "@/lib/locale";
import { ok } from "@/core/contracts/result";
import type { MovieTitlePayload, TitleArtChoice, TitlePayload, TvTitlePayload } from "@/core/contracts/title";
import { myPositionsFor, positionView } from "@/lib/watchPositions";
import { myMovieState, myShowState } from "@/lib/titleMe";
import { episodeKey } from "@/core/keys";

/**
 * `GET /api/v1/title/{tv|movie}/{id}` — صفحةُ العمل للتطبيق في ردٍّ واحد.
 *
 * 🔑 **الحقولُ الشخصيّةُ تأتي فارغةً للزائر لا مرفوضة**: العملُ عامٌّ
 * (D-892: الزائرُ يقرأ ويُدعى عند الفعل)، **ومعه حالتي فقط إن كنتُ
 * مسجَّلاً** — فلا يحتاج التطبيقُ نداءَين ولا يُغلَق البابُ على من يتصفّح.
 *
 * 🔑 **والتقدّمُ يُحسب هنا بنفس الدوالّ التي تحسبه للويب** (`core/progress`):
 * الترقيمُ المطلق (D-603) وحلقاتُ ما بُثّ — **قاعدةٌ واحدة، منصّتان.**
 *
 * ⚠️ **الطاقمُ والأعمالُ المرتبطة ليست هنا عمداً**: تحت الطيّة في الويب
 * (Suspense) وتُطلب في التطبيق حين تُفتح — لا يدفع أحدٌ كلفةَ ما لن يراه (D-510).
 */
export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ kind: string; id: string }> },
) {
  const tm = new Timing();
  const res = await handle(
    async () => {
      const { kind, id } = await ctx.params;
      const tmdbId = positiveInt(id);
      if ((kind !== "tv" && kind !== "movie") || !tmdbId) return fail("invalid_input");

      const uid = await tm.time("auth", getUserId());
      const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";
      const lim = limited(`v1:title:${uid ?? ip}`, 120, 60_000);
      if (lim) return lim;

      /* A-68 (المدقّق ١٩ نوفمبر) — عملٌ حذفه TMDB يجيب «غير موجود» (404) لا خطأً عامّاً: كان يصل غلافَ v1 فيُسجَّل
         خطأً عامّاً (500) في مجموعات الأخطاء. ما سواه من الأعطال يمضي كما كان */
      /* 🆕 المهمّة ٦٧٤ — تطبيقٌ يعرف أن يأخذ المقطعَ من «الإضافات» يطلب `?late=1`: لا ينتظر الردُّ المقطع (انظر `trailerOrLate`) */
      const late = req.nextUrl.searchParams.get("late") === "1";
      let payload: TitlePayload;
      try {
        payload = kind === "tv" ? await tvPayload(tmdbId, !!uid, tm, late) : await moviePayload(tmdbId, !!uid, tm, late);
      } catch (e) {
        if (!isTmdbNotFound(e)) throw e;
        /* 🆕 T675 — **عملٌ حذفه TMDB أو دمجه برقمٍ جديد** (أحمد ١ ديسمبر: «خروج آمن» فتح ثمّ «غير موجود»، والطلب: لا رسالةَ ولا
           فشلَ ولا بطء). ربطٌ محفوظٌ ⇒ صفحةُ الرقم الجديد مباشرةً (قراءةٌ واحدة، ولا تحدث إلّا بعد 404)؛ وإلّا نجده الآن مرّةً
           (`resolveMoved` — المرورُ اليوميُّ يسبق الأعضاءَ إليه غالباً). والتطبيقُ يرى `id` الجديد فينتقل إليه بصمت.
           لا بديلَ مؤكَّداً ⇒ رأسُ الصفحة ممّا عندنا وحالتي كاملة — العضوُ يرى عملَه، وإزالتُه من مكتبته تعمل (الكتابةُ بالرقم). */
        const to = await movedTo(kind, tmdbId);
        /* البحثُ عن البديل ونقلُ الصفوف بعد الردّ لا قبله (`after`): الفتحُ لا ينتظر TMDB ولا نقلَ آلاف الصفوف — هذه المرّة رأسُ
           الصفحة ممّا عندنا، والمرّةُ التالية الرقمُ الجديد (مراجعةُ T675) */
        if (!to) after(() => resolveMoved(kind, tmdbId).then(() => undefined));
        if (to) {
          try {
            payload = kind === "tv" ? await tvPayload(to, !!uid, tm, late) : await moviePayload(to, !!uid, tm, late);
            return ok(payload);
          } catch (e2) {
            if (!isTmdbNotFound(e2)) throw e2;
          }
        }
        const stub = await stubPayload(kind, tmdbId, !!uid);
        return stub ? ok(stub) : fail("not_found");
      }
      return ok(payload);
    },
    // العملُ عامٌّ وثابتٌ لدقائق؛ **لكنّ الردَّ يحمل حالتي** — فالكاشُ خاصٌّ
    /* 🔴 D-986 — **ردٌّ يحمل `me` لا يُخزَّن**: `max-age=120` كان يجعل OkHttp (شبكةُ أندرويد في
       React Native تملك كاشاً قرصيّاً يحترم `Cache-Control`) يعيد الردَّ القديمَ لدقيقتين بعد
       كلِّ كتابة — فتظهر «تابع» ثمّ تعود، والحلقةُ تُعلَّم ثمّ تُمحى (بلاغُ أحمد بتسجيل على
       1.8.7). الكتابةُ نجحت، والقراءةُ بعدها كذبت. */
    { cacheControl: "private, no-store" },
  );
  /* 🆕 المهمّة ٣١٩ (تقييمُ ٥ نوفمبر ٤أ) — أين تذهب ~٠٫٧ث من فتح صفحة العمل من الشبكة؟ الترويسةُ تقول حصّةَ الخادم بمراحلها،
     والتطبيقُ يطرحها من زمن رحلته فيعرف حصّةَ الشبكة. ترويسةٌ قياسيّةٌ لا تغيّر الجسمَ ولا الكاش (`private, no-store` كما هو) */
  res.headers.set("Server-Timing", tm.header());
  return res;
}

/**
 * 🆕 المهمّة ٣١٩ — **مراحلُ الطلب بأزمنتها** لترويسة `Server-Timing`: `auth` (الهويّة) · `tmdb` (تفاصيلُ العمل من كاش البيانات
 * أو TMDB) · `trl` (المقطع) · `me` (حالتي: المتابعة والمشاهدة والتقييم والغلاف — بالتوازي) · `parts` (أجزاءُ الموسم الطويل، بعد
 * ما سبق) · `total`. **لا يغيّر الترتيبَ ولا التوازي**: كلُّ وعدٍ يُلفّ كما هو ويُقرأ زمنُ انتهائه.
 */
class Timing {
  private t0 = performance.now();
  private spans = new Map<string, number>();
  time<T>(name: string, p: Promise<T>): Promise<T> {
    const s = performance.now();
    const done = () => this.spans.set(name, performance.now() - s);
    return p.then(
      (v) => {
        done();
        return v;
      },
      (e: unknown) => {
        done();
        throw e;
      },
    );
  }
  header(): string {
    const parts = [...this.spans].map(([k, v]) => `${k};dur=${v.toFixed(1)}`);
    parts.push(`total;dur=${(performance.now() - this.t0).toFixed(1)}`);
    return parts.join(", ");
  }
}

/**
 * 🆕 المهمّة ٦٧٤ (فحصُ السلاسة، ١ ديسمبر) — **المقطعُ لا يحبس صفحةَ العمل**. القياسُ (أسبوع ٢٤ نوفمبر–١ ديسمبر، فتحٌ من الشبكة):
 * زمنُ الخادم الوسيط ٥٧٩ms على آيفون و٣٠٠ على أندرويد، **منها `trl` (جلبُ المقطع من TMDB) ٥٥٦ و٢٩٦** — وتفاصيلُ العمل ٦٢ وحالتي
 * ١١٣ فقط: كاشُ التفاصيل دافئٌ من الرفوف، وكاشُ `/videos` باردٌ لكلِّ عملٍ يُفتح أوّلَ مرّة. فالصفحةُ كلُّها كانت تنتظر مقطعاً
 * مكانُه تحت النبذة في تبويب «المعلومات».
 * الآن: مع `late` يُعطى المقطعُ مهلةً قصيرةً بعد أن يجهز الباقي؛ لم يصل ⇐ `trailer_key: null` و`trailer_late: true`، والتطبيقُ يأخذه
 * من ردّ «الإضافات» الذي يصل مع الطاقم والمشابهات (فلا قفزةَ جديدة: هي تُرسم معاً أصلاً). والجلبُ لا يُقطع — `after` يُبقيه حتى
 * يملأ كاشَ البيانات، فيجده نداءُ «الإضافات» حاضراً. ⚖️ بلا `late` (نسخُ التطبيق الأقدم والويب) كما كان حرفاً.
 */
const TRAILER_GRACE_MS = 40;
const LATE = Symbol("late");
async function trailerOrLate<T>(p: Promise<T>, late: boolean): Promise<T | typeof LATE> {
  if (!late) return p;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const r = await Promise.race([p, new Promise<typeof LATE>((res) => (timer = setTimeout(() => res(LATE), TRAILER_GRACE_MS)))]);
  clearTimeout(timer);
  if (r === LATE) after(() => p.then(() => undefined, () => undefined));
  return r;
}
const keyOf = (t: unknown): string | null => (t && typeof t === "object" && "key" in t ? (t as { key: string }).key : null);

async function tvPayload(tvId: number, signedIn: boolean, tm: Timing, late = false): Promise<TvTitlePayload> {
  /* المهمّة ٣١٩ — النداءاتُ نفسُها بالتوازي نفسِه؛ `tm.time` يقرأ متى انتهى كلٌّ (`me` = حالتي كلُّها معاً) */
  /* 🆕 المهمّة ٦٧٤ — المقطعُ يبدأ مع الباقي ولا يُنتظر معه (`trailerOrLate` بعد الأجزاء) */
  const trlP = tm.time("trl", getTrailer("tv", tvId).catch(() => null));
  const [tv, [{ follow: following, watched }, rating, art, profile, rated, positions]] = await Promise.all([
    late ? tm.time("tmdb", getTv(tvId)) : Promise.all([tm.time("tmdb", getTv(tvId)), trlP]).then(([v]) => v),
    tm.time(
      "me",
      Promise.all([
        /* 🆕 T868 — المتابعةُ والحلقاتُ معاً بلا نداء خدمة الدخول (`lib/titleMe.ts`): كانتا رحلتين متتاليتين وثالثةً للهويّة */
        signedIn ? myShowState(tvId) : { follow: { following: false, dropped: false }, watched: new Set<string>() },
        // 🆕 D-919: تقييمي مع الصفحة — نداءٌ رابعٌ بالتوازي لا رحلةٌ ثانية من التطبيق
        signedIn ? getMyRating(tvId, "tv") : null,
        signedIn ? myArt(tvId, "tv") : null,
        /* D-1623 — وضعُ الإخفاء من الحساب لعملٍ في القوائم وحدَه (`getProfile` مخبّأةٌ للطلب) */
        signedIn && hasSkipList(tvId) ? getProfile().catch(() => null) : null,
        /* 🆕 T782 — كم حلقةً قيّمتُ: زرُّ «شارك رأيي حلقة حلقة» في ⋯ يظهر من ثلاث (عدٌّ بلا صفوف) */
        signedIn ? myEpisodeRatedCount(tvId) : 0,
        /* 🆕 T821 — الحلقاتُ التي وقفتُ فيها (سيرفرُ بيتي) */
        signedIn ? myPositionsFor("tv", tvId) : [],
      ]),
    ),
  ]);
  /* ما شوهد لا «يُكمَل» — الزنادُ يمسحه، وهذا حارسُ قراءةٍ سبقت المسح */
  const stoppedAt = positions
    .filter((p) => p.season != null && p.episode != null && !watched.has(episodeKey(p.season, p.episode)))
    .map((p) => ({ ...positionView(p), season: p.season as number, episode: p.episode as number }));
  const aired = airedPerSeason(tv);
  const first = firstEpisodeOf(tv);
  /* 🆕 D-1618 — عملٌ كلُّه في موسمٍ طويل (كونان): أجزاؤه مع الصفحة — الآركاتُ مخبّأةٌ يوماً، وسقفُ وقتٍ يسقط إلى المئات */
  const split = await tm.time("parts", seasonPartsFor(tv.id, tv.seasons ?? [], (n) => first.get(n) ?? 1));
  const trailer = await trailerOrLate(trlP, late);
  return {
    kind: "tv",
    id: tv.id,
    name: tv.name,
    original_name: tv.original_name ?? null,
    overview: tv.overview,
    poster_path: tv.poster_path,
    backdrop_path: tv.backdrop_path,
    first_air_date: tv.first_air_date,
    status: tv.status,
    genres: tv.genres,
    /* D-1479 — النسبةُ كما في صفحة الويب حرفاً (D-562): الدالّةُ نفسُها والسقفُ نفسُه */
    origins: originAdjectives({ origin: tv.origin_country, production: tv.production_countries }, await getLocale()),
    anime: isAnime(tv),
    vote_average: tv.vote_average,
    episode_run_time: tv.episode_run_time?.[0] ?? null,
    next_episode_to_air: tv.next_episode_to_air
      ? {
          season_number: tv.next_episode_to_air.season_number,
          episode_number: tv.next_episode_to_air.episode_number,
          air_date: tv.next_episode_to_air.air_date,
          name: tv.next_episode_to_air.name,
        }
      : null,
    seasons: (tv.seasons ?? [])
      .filter((s) => s.season_number >= 1)
      .map((s) => ({
        season_number: s.season_number,
        name: s.name,
        episode_count: s.episode_count,
        aired: aired.get(s.season_number) ?? 0,
        first_episode: first.get(s.season_number) ?? 1,
        poster_path: s.poster_path,
        air_date: s.air_date,
        ...(split && split.season === s.season_number ? { parts: split.parts } : {}),
      })),
    aired_total: airedEpisodeCount(tv),
    trailer_key: trailer === LATE ? null : keyOf(trailer),
    ...(trailer === LATE ? { trailer_late: true } : {}),
    me: {
      following: following.following,
      dropped: following.dropped,
      watched_count: watched.size,
      watched: [...watched],
      ...(stoppedAt.length ? { positions: stoppedAt } : {}),
      rating: rating?.rating ?? null,
      art,
      skip_mode: profile?.skip_mode ?? null,
      episodes_rated: rated,
    },
  };
}

async function moviePayload(movieId: number, signedIn: boolean, tm: Timing, late = false): Promise<MovieTitlePayload> {
  /* المهمّة ٣١٩ — كما في `tvPayload`: النداءاتُ نفسُها بالتوازي نفسِه، وأزمنتُها للترويسة */
  /* 🆕 المهمّة ٦٧٤ — كما في `tvPayload`: المقطعُ لا يُنتظر مع الباقي */
  const trlP = tm.time("trl", getTrailer("movie", movieId).catch(() => null));
  const [movie, [{ follow: following, watched, progress }, rating, art, positions]] = await Promise.all([
    late ? tm.time("tmdb", getMovie(movieId)) : Promise.all([tm.time("tmdb", getMovie(movieId)), trlP]).then(([v]) => v),
    tm.time(
      "me",
      Promise.all([
        /* 🆕 T868 — المتابعةُ والمشاهدةُ والموضعُ معاً بلا نداء خدمة الدخول (`lib/titleMe.ts`) */
        signedIn ? myMovieState(movieId) : { follow: { following: false, dropped: false }, watched: false, progress: null },
        signedIn ? getMyRating(movieId, "movie") : null,
        signedIn ? myArt(movieId, "movie") : null,
        /* 🆕 T821 — أين وقفتُ فيه (سيرفرُ بيتي) */
        signedIn ? myPositionsFor("movie", movieId) : [],
      ]),
    ),
  ]);
  const trailer = await trailerOrLate(trlP, late);
  return {
    kind: "movie",
    id: movie.id,
    name: movie.title,
    original_name: movie.original_title ?? null,
    overview: movie.overview,
    poster_path: movie.poster_path,
    backdrop_path: movie.backdrop_path,
    release_date: movie.release_date,
    status: movie.status,
    genres: movie.genres,
    origins: originAdjectives({ origin: movie.origin_country, production: movie.production_countries }, await getLocale()),
    anime: isAnime(movie),
    vote_average: movie.vote_average,
    runtime: movie.runtime,
    trailer_key: trailer === LATE ? null : keyOf(trailer),
    ...(trailer === LATE ? { trailer_late: true } : {}),
    me: {
      following: following.following,
      dropped: following.dropped,
      watched,
      progress,
      /* ما شوهد لا «يُكمَل» — والزنادُ يمسحه، وهذا حارسُ قراءةٍ سبقت المسح */
      ...(positions[0] && !watched ? { position: positionView(positions[0]) } : {}),
      rating: rating?.rating ?? null,
      art,
    },
  };
}

/**
 * 🆕 T675 — **صفحةُ عملٍ لم نجد له بديلاً في TMDB**: الاسمُ والملصقُ وتاريخُ الصدور ممّا عندنا (`storedTitle`)، وحالتي كاملةً بالدوالّ
 * نفسِها — فالعضوُ يرى عملَه وحالتَه ويزيله من مكتبته، لا «غير موجود». ما لا نملكه يأتي فارغاً بالشكل الذي يرسمه التطبيقُ لعملٍ بلا تفاصيل.
 * `null` = عملٌ لا نعرفه أصلاً (رقمٌ عشوائيّ) ⇒ «غير موجود» كما كان.
 */
async function stubPayload(kind: "tv" | "movie", id: number, signedIn: boolean): Promise<TitlePayload | null> {
  const known = await storedTitle(kind, id);
  if (!known) return null;
  const base = {
    id,
    name: known.name,
    original_name: null,
    overview: "",
    poster_path: known.poster_path,
    backdrop_path: null,
    /* لقطةُ العمل اليوميّة؛ وإلّا «صدر» — هو في مكتبة عضوٍ أصلاً، وحالةٌ فارغةٌ تقول «لم يُعرض بعد» فتغلق التقييم (مراجعةُ T675) */
    status: known.status ?? "Released",
    genres: [],
    vote_average: 0,
    trailer_key: null,
  };
  if (kind === "movie") {
    const [following, watched, progress, rating, art] = await Promise.all([
      signedIn ? getFollowState(id, "movie") : { following: false, dropped: false },
      signedIn ? isMovieWatched(id) : false,
      signedIn ? getMovieProgress(id).catch(() => null) : null,
      signedIn ? getMyRating(id, "movie") : null,
      signedIn ? myArt(id, "movie") : null,
    ]);
    return {
      ...base,
      kind: "movie",
      release_date: known.date,
      runtime: null,
      me: { following: following.following, dropped: following.dropped, watched, progress, rating: rating?.rating ?? null, art },
    };
  }
  const [following, watched, rating, art] = await Promise.all([
    signedIn ? getFollowState(id, "tv") : { following: false, dropped: false },
    signedIn ? getWatchedForShow(id) : new Set<string>(),
    signedIn ? getMyRating(id, "tv") : null,
    signedIn ? myArt(id, "tv") : null,
  ]);
  return {
    ...base,
    kind: "tv",
    first_air_date: known.date,
    episode_run_time: null,
    next_episode_to_air: null,
    seasons: [],
    aired_total: 0,
    me: {
      following: following.following,
      dropped: following.dropped,
      watched_count: watched.size,
      watched: [...watched],
      rating: rating?.rating ?? null,
      art,
      skip_mode: null,
    },
  };
}

/**
 * 🆕 D-1498 — **غلافي المختار مع الصفحة** (بلاغُ أحمد بتسجيل ٢١ أكتوبر: «ما تظهر لا الخلفية ولا البوستر
 * اللي انا اخترته»). الويبُ يقرؤه بـ`getMyArtFor` منذ D-131، **وهذا الردُّ لم يقرأه قطّ** — فالكتابةُ تنجح،
 * ثمّ يعيد التطبيقُ الجلبَ فيعود بصورة TMDB ويومض الاختيارُ ويختفي. الدالّةُ نفسُها، وسقوطُها يعيد null:
 * الغلافُ زينةٌ لا تُسقط الصفحة.
 */
async function myArt(tmdbId: number, kind: "tv" | "movie"): Promise<TitleArtChoice | null> {
  const a = await getMyArtFor(tmdbId, kind).catch(() => null);
  return a && (a.poster_path || a.backdrop_path) ? { poster: a.poster_path, backdrop: a.backdrop_path } : null;
}
