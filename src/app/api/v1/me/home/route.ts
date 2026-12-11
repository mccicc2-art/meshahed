import { watchStateOf } from "@/core/libraryStatus";
import { homeOrderUntouched } from "@/core/homePrefs";
import { after, type NextRequest } from "next/server";
import {
  getFollows,
  getWatchSummary,
  getWatchedMovies,
  getProfile,
  getAllMovieProgress,
  getMyRatings,
  getUnreadSignals,
  getUnreadShares,
  getFollowStats,
  getMyAnimeFlags,
} from "@/lib/data";
import { getT } from "@/lib/locale";
import { CAL_EXPECTED } from "@/core/calendar";
import { isPlus, isGold } from "@/core/plan";
import { goldUntilOf } from "@/lib/billing";
import { createClient } from "@/lib/supabase/server";
import { myMoviePositions, myWatchPositions, positionView, stoppedMovieRows, stoppedMovies, WATCHING_MOVIES_MAX } from "@/lib/watchPositions";
import type { HomeStoppedMovie } from "@/core/contracts/home";

/** كم تنتظر الرئيسيّةُ أسماءَ الأفلام الواقفة وصورَها من TMDB قبل أن تمضي بدونها */
const STOPPED_MOVIES_BUDGET_MS = 2000;
import { curatedName } from "@/core/universes";
import { applyQueueOrder } from "@/core/homePrefs";
import { sanitizeUiState } from "@/lib/uiState";
import { liveTour } from "@/core/tour";
import { toLibraryListCard } from "@/lib/listCard";
import { cacheShowStats, cacheMovieStats, cacheFollowMeta } from "@/lib/actions";
import { buildHomeHeader, buildHomeBody, freshenFollows } from "@/lib/homeCore";
import { WEEK_SUGGEST_MAX, weekSuggestions } from "@/lib/weekSuggest";
import { handle, requireUser, limited } from "@/lib/v1";
import { routeName } from "@/lib/reqTrace";
import { ok } from "@/core/contracts/result";
import type {
  HomePayload,
  HomeContinueCard,
  HomeMixedCard,
  HomeQueueItem,
} from "@/core/contracts/home";

/**
 * `GET /api/v1/me/home` — الرئيسيةُ الويبيّةُ بحذافيرها للتطبيق (D-1066،
 * نقضُ D-919 بقرار أحمد).
 *
 * 🔑 **الموجتان موجتا الصفحة نفسُهما**: الأولى (`buildHomeHeader`) والثانية
 * (`buildHomeBody`) من `lib/homeCore.ts` — **حرفاً ما تقرؤه `app/page.tsx`**،
 * وهذا الملفُّ لا يحسب شيئاً: **يغيّر الشكلَ وحدَه** (JSON بدل JSX). قرارٌ
 * في النواة يصل السطحَين معاً (القاعدة ٦).
 *
 * ⚡ **ما كان الويبُ يبثّه بعد الرفوف ليس هنا** — مشاهدُ «التالي»، أرقامُ
 * حلقات القادم، والرائجُ في `me/home/extras` (نظيرُ `Suspense` الأقسام).
 *
 * 🔑 **آثارُ الويب الجانبيّةُ تبقى**: ما كانت `ShowStatsSync`/`MovieStatsSync`/
 * `FollowMetaSync` تكتبه من العميل (D-023 وأخواتُها) يُكتب هنا في `after()`
 * — **فمكتبةٌ تُفتح من التطبيق وحدَه لا تبقى بلا أعدادِ حلقاتٍ ومواعيد**؛
 * وتجديدُ الأخبار (D-215) من الباب نفسِه لأنّ الرئيسيةَ أكثرُ الأسطح زيارة.
 * وكلُّها صامتةُ الفشل: إحصاءٌ يكسر الرئيسيةَ أسوأُ صفقة (D-909).
 */
export async function GET(req: NextRequest) {
  /* 🆕 D-1596 — `?lite=1` (نسخةُ التطبيق الجديدة): طابورُ «للمشاهدة» (`queues.towatch`) نسخةٌ ثانيةٌ من `sections.towatch.all`
     بالترتيب نفسِه — الجهازُ يشتقّه منها، فلا تُرسل القائمةُ مرّتين مع كلِّ فتحةٍ للرئيسيّة. بلا `lite` (نسخةٌ أقدم): الردُّ كما كان */
  const lite = req.nextUrl.searchParams.get("lite") === "1";
  /* 🆕 PF-01 (وكيل الأداء ٢ ديسمبر: الرئيسيّةُ الباردةُ p75 ‏3.6ث ولا رقمَ من داخل الخادم) — **مراحلُ الطلب في `Server-Timing`** كما
     في مسار الملفّ (T663): `auth` · `wave1` القراءاتُ الأولى · `fresh` تحديثُ ما نزلت له حلقة · `head` الرأس · `wave2` الجسمُ وما معه ·
     `week` مقترحاتُ الأسبوع · `build` بناءُ الردّ. أسماءُ مراحلَ ومددٌ فقط — لا هويّةَ ولا نصّ */
  const t0 = performance.now();
  let last = t0;
  const laps: string[] = [];
  const lap = (stage: string) => {
    const now = performance.now();
    laps.push(`${stage};dur=${Math.round(now - last)}`);
    last = now;
  };
  const res = await handle(async () => {
    routeName("me/home");
    const auth = await requireUser();
    lap("auth");
    if (!auth.ok) return auth;
    const lim = limited(`v1:home:${auth.user.id}`, 30, 60_000);
    if (lim) return lim;
    const user = auth.user;

    const { locale, t } = await getT();
    // وعدٌ يُطلق قبل الموجة الأولى ويُنتظر في الثانية — كالصفحة (جولة ٢٢ أغسطس)
    const movieProgressPromise = getAllMovieProgress();
    /* 🆕 PF-01 — علَمُ الأنمي لا يحتاج شيئاً من الموجة الأولى: يُطلق معها ويُنتظر في الرأس، فتسقط رحلةٌ متتالية */
    const animeFlagsPromise = getMyAnimeFlags();
    const [storedFollows, summary, watchedMovies, profile, myRatings] = await Promise.all([
      getFollows(),
      getWatchSummary(),
      getWatchedMovies(),
      getProfile(),
      getMyRatings(),
    ]);
    /* 🆕 D-1271 — ما نزلت له حلقةٌ ولم يعلم رقمُه المخزَّن يُقرأ قبل البناء، فالردُّ نفسُه صحيح */
    lap("wave1");
    const { followRows, freshStats } = await freshenFollows(storedFollows, summary);
    lap("fresh");

    const head = await buildHomeHeader({ followRows, summary, watchedMovies, profile, myRatings, t, animeFlags: animeFlagsPromise });
    lap("head");
    const { watchedMovieIds, prefs, today, watchedByShow, lastWatchedOrder, rewatchSinceMap, headerStats } = head;

    /* 🆕 T606 (س٤٢ «ب» — مراجعةُ الوكيل) — **مقترحاتُ الأسبوع الفارغ تبدأ مع البناء لا بعده**: لا يُعرف أنّ الأسبوعَ فارغٌ إلّا بعد البناء،
       فتُحسب معه بميزانيّتها وتُرمى إن وُجدت حلقة — كي لا يزيد انتظارُ الرئيسيّة. الأيّامُ الأربعةَ عشرَ هي أيّامُ الشريط (`buildHomeBody`) */
    const now0 = Date.now();
    const weekP = weekSuggestions({
      dates: Array.from({ length: 14 }, (_, i) => new Date(now0 + i * 86400000).toISOString().slice(0, 10)),
      favGenres: profile?.favorite_genres ?? [],
      prefs: (profile?.ui_state as { week?: unknown } | null | undefined)?.week,
      known: new Set([...followRows.map((f) => `${f.media_type}-${f.tmdb_id}`), ...[...watchedMovieIds].map((id) => `movie-${id}`)]),
      /* T625 — يُقصّ بعد إسقاط أيّام الحلقات لا قبله: أسبوعٌ مزدحمٌ كان يفقد مقترحَ أيّامه الفارغة (مراجعةُ آيفون) */
      cap: 14,
    }).catch(() => null);
    /* 🆕 T822 — **الأفلامُ الواقفة تُجلب بجانب الموجة لا بعدها** (مراجعةٌ مستقلّة): موضعُها ومشاهَداتُها معروفان قبل حساب الرئيسيّة،
       و`getMovie` ليس نداءَ رفّ (محاولتان بمهلةٍ طويلة) — فلا تنتظره الرئيسيّةُ كلُّها لثلاث بطاقاتٍ اختياريّة: مهلةُ ثانيتين
       ثمّ تغيب هذه المرّة وتحضر في الجلب التالي (المخبأُ دفئ) */
    const positionsP = myWatchPositions();
    /* 🆕 T856 — عدُّ «أفلام أشاهدها» من مواضع الأفلام وحدَها (قراءتُها مستقلّةٌ عن سقف الحلقات) — بجانب الموجة، وفشلُها قائمةٌ فارغة */
    const moviePositionsP = myMoviePositions();
    const moviesP = Promise.race([
      positionsP.then((p) => stoppedMovies(p, watchedMovieIds)),
      new Promise<HomeStoppedMovie[]>((resolve) => setTimeout(() => resolve([]), STOPPED_MOVIES_BUDGET_MS)),
    ]).catch(() => [] as HomeStoppedMovie[]);
    const [unreadSignals, unreadShares, followStats, body, goldUntil, positions] = await Promise.all([
      getUnreadSignals(),
      getUnreadShares(),
      getFollowStats(user.id).catch(() => ({ followers: 0, following: 0 })),
      buildHomeBody({
        followRows,
        summary,
        watchedMovieIds,
        profile,
        movieProgress: movieProgressPromise,
        prefs,
        watchedByShow,
        lastWatchedOrder,
        rewatchSinceMap,
        myRatings,
        locale,
        t,
        today,
        freshStats,
      }),
      /* 🆕 T334 — الذهبيُّ بقارئه المستقلّ كما في `/me` (أحمد ٦ نوفمبر بلقطة خالد: الرأسُ يقول PARTNER والذهبيُّ ممنوح) */
      createClient().then((db) => goldUntilOf(db, user.id)),
      /* 🆕 T821 — أين وقف (هجرة ٣٠٧): قراءةٌ واحدةٌ خفيفةٌ بجلسته، وفشلُها قائمةٌ فارغة لا رئيسيّةٌ مكسورة */
      positionsP,
    ]);
    lap("wave2");
    /* مفتاحُ الحلقة «مسلسل·موسم·حلقة» ⇐ موضعُها — بطاقةُ «تابِع» تسأل عن حلقتها التالية وحدَها */
    const stoppedAt = new Map(positions.filter((p) => p.kind === "episode").map((p) => [`${p.tmdb_id}:${p.season}:${p.episode}`, positionView(p)]));

    /* 🆕 T625 (أحمد ٢٨ نوفمبر: «حتى لو عندها حلقات ضيف الخيار الجديد ويعرض القادم حسب ذوقه، وتقدر توقفه أو تخلّيه») — المقترحُ
       لا يُرمى حين يكون في الأسبوع حلقات: يبقى للأيّام الفارغة وحدَها (١أ) — يومٌ فيه حلقتُك لا يزاحمه شيء. ويُطفأ من ورقة ⚙ */
    const weekRaw = await weekP;
    lap("week");
    const busyDays = new Set(body.weekEntries.map((e) => e.date));
    const week = weekRaw ? { ...weekRaw, items: weekRaw.items.filter((x) => !busyDays.has(x.date)).slice(0, WEEK_SUGGEST_MAX) } : null;

    /* ——— آثارٌ جانبيّةٌ بعد الردّ — ما كان العميلُ الويبيُّ يكتبه ——— */
    after(async () => {
      const quiet = async (p: Promise<unknown>) => {
        try {
          await p;
        } catch {
          /* خدمةٌ خلفيّة — سقوطُها لا يمسّ الردّ */
        }
      };
      await Promise.all([
        body.statsToCache.length ? quiet(cacheShowStats(body.statsToCache)) : null,
        body.movieDatesToCache.length ? quiet(cacheMovieStats(body.movieDatesToCache)) : null,
        body.metaToCache.length ? quiet(cacheFollowMeta(body.metaToCache)) : null,
        /* 🆕 T794 — الأخبارُ وتقويمُ لوبز والسينما.كوم صارت بجدولة Vercel (`/api/v1/cron/jobs`) لا بعد ردِّ كلِّ رئيسيّة: بعد الإصدار
           كانت كلُّ نسخةٍ جديدةٍ تتسابق عليها. ما بقي هنا يخصّ صاحبَ الطلب وحدَه */
      ]);
    });

    /* ——— الشكلُ: من متغيّرات الصفحة إلى JSON — بنفس ترتيبها وشروطها ——— */
    const kindOf = (mt: "tv" | "movie") => mt;
    const mixed = (x: (typeof body.toWatchRow)[number] & { date?: string }): HomeMixedCard => ({
      key: x.key,
      kind: kindOf(x.mediaType ?? (x.href.startsWith("/show/") ? "tv" : "movie")),
      id: x.tmdbId ?? Number(x.href.split("/").pop()),
      title: x.title,
      poster_path: x.posterPath,
      progress: x.progress ?? null,
      badge: x.badge ?? null,
      badge_tone: x.badgeTone ?? null,
      subtitle: x.subtitle ?? null,
      runtime: x.runtime ?? null,
      date: x.date ?? null,
      ep: x.ep ?? null,
    });
    const queue = (q: (typeof body.continueQueueItems)[number]): HomeQueueItem => ({
      /* طوابيرُ الرئيسية كلُّها بمفاتيحَ صريحة (`lc-` · `pl-` · `c-` · `tw-`)؛
         الاحتياطُ اشتقاقُ `listItemKey` حرفاً (D-581) — ووحدةُ الورقة عميلٌ لا يُستورد هنا */
      key: q.key ?? `${q.media_type ?? "movie"}-${q.tmdb_id ?? 0}`,
      title: q.title,
      poster_path: q.poster_path,
      ...(q.media_type ? { media_type: q.media_type } : {}),
      ...(q.fallbackIcon ? { fallback_icon: q.fallbackIcon } : {}),
    });

    /* «تابِع المشاهدة» بترتيب `ContinueSection` حرفاً: طابورٌ فقوائمُ فأعمالٌ
       ثمّ أولويّةُ صاحبها فوقها (D-605) */
    const cont: HomeContinueCard[] = [];
    if (body.toWatchCard)
      cont.push({
        type: "towatch",
        key: "lc-towatch",
        list_name: body.toWatchCard.name,
        next: {
          kind: body.toWatchCard.next.media_type,
          id: body.toWatchCard.next.tmdb_id,
          title: body.toWatchCard.next.title,
          poster_path: body.toWatchCard.next.poster_path,
        },
        watched: body.toWatchCard.watched,
        total: body.toWatchCard.total,
      });
    for (const c of body.playlistCards)
      cont.push({
        type: "playlist",
        key: `pl-${c.list.id}`,
        list_id: c.list.id,
        list_name: curatedName(c.list.sourceSlug, c.list.name, locale),
        next: { kind: c.next!.media_type, id: c.next!.tmdb_id, title: c.next!.title, poster_path: c.next!.poster_path, followed: c.nextFollowed },
        watched: c.watched,
        total: c.total,
      });
    for (const c of body.listCards)
      cont.push({
        type: "list",
        key: `lc-${c.list.id}`,
        list_id: c.list.id,
        list_name: curatedName(c.list.sourceSlug, c.list.name, locale),
        next: { kind: c.next!.media_type, id: c.next!.tmdb_id, title: c.next!.title, poster_path: c.next!.poster_path, followed: c.nextFollowed },
        watched: c.watched,
        total: c.total,
      });
    body.continueTop.forEach((i, n) => {
      const ex = body.continueExtra[n];
      cont.push({
        type: "show",
        key: `c-${i.id}`,
        id: i.id,
        title: i.name,
        poster_path: i.posterPath,
        backdrop_path: ex?.backdropPath ?? null,
        progress: i.progress,
        watched: i.watched,
        aired: i.aired,
        episode_label: ex?.episodeLabel ?? null,
        season: ex?.season ?? null,
        episode: ex?.episode ?? null,
        runtime: ex?.runtime ?? null,
        ...(ex?.season != null && ex?.episode != null && stoppedAt.has(`${i.id}:${ex.season}:${ex.episode}`)
          ? { position: stoppedAt.get(`${i.id}:${ex.season}:${ex.episode}`)! }
          : {}),
      });
    });
    const continueOrdered = applyQueueOrder(cont, (x) => x.key, prefs.continueOrder);
    /* 🆕 T822 — أفلامٌ وقف في منتصفها: حقلٌ بجانب الصفّ لا داخله (تطبيقٌ أقدمُ لا يعرف بطاقةَ فيلم)، والعميلُ يضعها أوّلَ الصفّ
       خارج ترتيب صاحبه */
    const followedMovies = new Set(followRows.filter((f) => f.media_type === "movie").map((f) => f.tmdb_id));
    /* مكتبةٌ فارغةٌ قد تكون قراءةً فشلت (`getFollows` يعيد `[]` عندها): «لا يُعرف» لا «ليس فيها» — وإلّا أخرج «تراجع» فيلماً كان فيها */
    const continueMovies = (await moviesP).map((m) => ({ ...m, ...(followRows.length ? { followed: followedMovies.has(m.id) } : {}) }));
    lap("movies");

    const payload: HomePayload = {
      header: {
        display_name: profile?.nickname || user.email?.split("@")[0] || "",
        username: profile?.username ?? null,
        plan: profile?.plan ?? null,
        founder: profile?.founder ?? false,
        plus_until: profile?.plus_until ?? null,
        gold: profile ? isGold({ ...profile, gold_until: goldUntil }) : false,
        verified_at: profile?.verified_at ?? null,
        avatar_url: profile?.avatar_url ?? null,
        avatar_pos: profile?.avatar_pos ?? null,
        cover_url: profile?.cover_url ?? null,
        cover_pos: profile?.cover_pos ?? null,
        unread_signals: unreadSignals,
        unread_shares: unreadShares,
        followers: followStats.followers,
        following: followStats.following,
        hide_follow_lists: !!profile?.hide_follow_lists,
        stats: prefs.statsPick.map((k, n) => ({ key: k, icon: headerStats[n].icon, value: headerStats[n].value, label: headerStats[n].label, href: headerStats[n].href ?? "/library" })),
        show_stats: prefs.stats,
      },
      prefs,
      plus: isPlus(profile),
      sections: {
        continue: continueOrdered,
        /* 🆕 T856 — **كم فيلماً بدأه ولم يكمله** في مدّة الحفظ كلِّها (لا الثلاثين يوماً ولا الثلاثة): التطبيقُ يجمعها بطاقةً واحدةً من فيلمين
           (خالد «٣أ») ويقول عددَها، وورقتُها تقرأ القائمةَ من `/me/watching`. عدٌّ بلا TMDB؛ يغيب مع البطاقات (لا وجهَ تُرسم به)،
           وسقفُه سقفُ الورقة نفسُه — فلا تقول البطاقةُ ٧٥ والورقةُ ستّون */
        ...(continueMovies.length ? { continue_movies: continueMovies, continue_movies_total: Math.min(WATCHING_MOVIES_MAX, stoppedMovieRows(await moviePositionsP, watchedMovieIds).length) } : {}),
        week: {
          days: body.weekDays.map((d) => ({ date: d.date, weekday: d.weekday, day_num: d.dayNum })),
          entries: body.weekEntries.map((e) => ({ date: e.date, show_id: e.showTmdbId, ...(e.media === "movie" ? { kind: "movie" as const } : {}), title: e.title, poster_path: e.posterPath ?? null, ...(e.expected ? { expected: true } : {}) })),
          /* 🆕 D-1614 — «حلقة متوقّعة» لورقة اليوم بلغة القارئ (القاموسُ محجوز — `CAL_EXPECTED`) */
          expected_label: CAL_EXPECTED[locale === "en" ? "en" : "ar"],
          ...(week ? { suggest: week.items, suggest_prefs: week.prefs } : {}),
        },
        towatch: { items: body.toWatchRow.map(mixed), all: body.toWatchOrdered.map(mixed) },
        upcoming: body.upcomingRow.map(mixed),
        shows: {
          items: body.myShows.map((i) => ({
            id: i.id,
            title: i.name,
            poster_path: i.posterPath,
            progress: i.progress,
            watched: i.watched,
            aired: i.aired,
            count: i.watched > 0 && i.aired > i.watched ? i.aired - i.watched : null,
            /* D-1343 — «ابدأ» بلا حلقةٍ ليس «ما بدأته» (الرفُّ يطابق «تابِع المشاهدة» والمكتبة) */
            badge: i.watched === 0 && i.state !== "started" ? t.notStartedBadge : i.aired > 0 && i.watched >= i.aired ? t.watchedBadge : null,
            badge_tone: i.aired > 0 && i.watched >= i.aired && i.watched > 0 ? "watched" : "neutral",
          })),
          total: body.myShows.length,
        },
        movies: {
          items: body.myMovies.map((m) => ({ id: m.tmdbId, title: m.title, poster_path: m.posterPath, progress: m.progress, badge: m.badge })),
          total: body.myMovies.length,
        },
        recap: body.recap,
        ratings: body.topRated.map((r) => ({ kind: r.media_type, id: r.tmdb_id, title: r.title ?? "—", poster_path: r.poster_path, rating: r.rating })),
        lists: {
          cards: body.listsRowCards.map((c) => toLibraryListCard(c, locale)),
          towatch_card: body.toWatchQueueCard,
          towatch_at: body.toWatchListAt,
        },
        friends: body.friendsRows.map((r) => ({
          kind: r.media_type,
          id: r.tmdb_id,
          title: r.title,
          poster_path: r.poster_path,
          saved: body.followedKeys.has(`${r.media_type}-${r.tmdb_id}`),
          watched: r.media_type === "movie" ? watchedMovieIds.has(r.tmdb_id) : body.doneShowIds.has(r.tmdb_id),
          /* 🆕 W51 — `people` يحمل الآن ما فعله كلٌّ (للودجت) — الرئيسيّةُ تبقى على عقدها: الاسمُ والبابُ والصورة */
          people: r.people.map((p) => ({ name: p.name, username: p.username, avatar_url: p.avatar_url, ...(p.state ? { state: p.state } : {}) })),
          others: r.others,
        })),
      },
      queues: {
        continue: body.continueQueueItems.map(queue),
        towatch: lite ? [] : body.toWatchQueueItems.map(queue),
        lists: body.listsQueueItems.map(queue),
        towatch_list: body.toWatchListItems.map(queue),
      },
      widget: body.widgetItems,
      /* D-1488 — بطاقةُ الأنواع انتقلت إلى «اكتشف»؛ `false` يُخفيها في النسخ القديمة، و«خصّص رئيسيتك» مكانَها لمن لم يرتّب */
      pick_genres_hint: false,
      customize_hint: homeOrderUntouched(profile?.home_prefs),
      watch_states: Object.fromEntries(
        /* D-1281 — بعد التنقية (`watchStateOf`): «إيقاف مؤقّت» بلا حلقةٍ لا يصل، فقائمتُه «ابدأ» */
        followRows
          .filter((f) => f.media_type === "tv")
          .map((f) => [String(f.tmdb_id), watchStateOf(f, watchedByShow.get(f.tmdb_id) ?? 0)] as const)
          .filter((e): e is readonly [string, "started" | "paused"] => e[1] !== null),
      ),
      hints: sanitizeUiState(profile?.ui_state).hints,
      stop_ask_kept: sanitizeUiState(profile?.ui_state).stopAsk,
      tour: liveTour(sanitizeUiState(profile?.ui_state).tour),
    };
    lap("build");
    return ok(payload);
  });
  /* الترويسةُ قياسٌ لا يُكسر به ردّ */
  try {
    res.headers.set("Server-Timing", [...laps, `total;dur=${Math.round(performance.now() - t0)}`].join(", "));
  } catch {}
  return res;
}
