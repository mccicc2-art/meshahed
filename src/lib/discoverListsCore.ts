/* ⚖️ T934 — جسمُ `GET /api/v1/discover/lists` انتقل إلى هنا كما هو: ورقةُ «تصفية القوائم» تحتاج البطاقاتِ نفسَها
   (العددُ والملصقاتُ والحفظُ والإعجاب) — ونسخةٌ ثانيةٌ من بانيها هي كيف تفترق بطاقتان يوماً (D-145) */
import {
  getPublicListsFeed,
  getForYouLists,
  getMySavedListIds,
  getMyLikedListIds,
  getCuratedListIds,
  getListCardStats,
  getCuratedCounts,
  getMyListReviews,
  getTopSavedListCards,
  type PublicListCard,
} from "@/lib/data";
import { toLibraryListCard } from "@/lib/listCard";
import { forYouWithEvents } from "@/lib/listEvents";
import {
  FRANCHISES,
  franchiseName,
  universeName,
  type Universe,
} from "@/core/universes";
import { awardBySlug, awardBody } from "@/core/awards";
import { awardWins } from "@/core/awardsWins";
import { LOOPZ_PERSON } from "@/core/loopz";
import {
  awardWinners,
  topRatedRows,
  resolveSetIds,
  moviesByIds,
} from "@/lib/tmdb";
import { getCache } from "@vercel/functions";
import { after } from "next/server";
import { studioRails } from "@/lib/studioRails";
import {
  curatedSkeletons,
  defsHash,
  type CardSkeleton,
  type Skeletons,
} from "@/lib/curatedCardCache";

import type { Locale } from "@/core/i18n";
import { getLocale } from "@/lib/locale";
import { SITE_URL } from "@/lib/site";
import { getDict } from "@/core/i18n";
import { stage } from "@/lib/reqTrace";
import type { LibraryListCard } from "@/core/contracts/library";
import type { DiscoverListsPayload } from "@/core/contracts/discover";

/* 🆕 T795 — بصمةُ تعريف القوائم في مفتاح الذاكرة: تعديلُ قائمةٍ يُبنى في إصداره، وإصدارٌ لا يمسّها يبقي الذاكرة */
const SETS_HASH = defsHash(FRANCHISES.flatMap((f) => f.sets));

export type DiscoverListsData = {
  payload: DiscoverListsPayload;
  /** كلُّ بطاقةٍ منسّقة مع عالمها — لورقة التصفية */
  curatedCards: { franchise: string; slug: string; card: LibraryListCard }[];
  savedIds: Set<string>;
};

export async function discoverListsData(
  locale: Locale,
): Promise<DiscoverListsData> {
  const t = getDict(locale);
  const loc = locale === "en" ? ("en" as const) : ("ar" as const);

  /* D-1336 — المراحلُ تُعلَّم لأثر الطلب البطيء: التعليقُ المرصودُ يقع بعد مرحلة القاعدة */
  stage("db-feed");
  const community = (
    await getPublicListsFeed(25).catch(() => [] as PublicListCard[])
  ).slice(0, 15);
  stage("db-lists");
  const [forYouRows, savedIds, curated, trendingRows, likedIds] =
    await Promise.all([
      getForYouLists(12).catch(() => []),
      getMySavedListIds().catch(() => new Set<string>()),
      getCuratedListIds().catch(() => new Map<string, string>()),
      getTopSavedListCards(30, 12).catch(() => [] as PublicListCard[]),
      /* 🆕 249 — «أأعجبتني؟» لقلب بطاقات قوائم لوبز */
      getMyLikedListIds().catch(() => new Set<string>()),
    ]);
  /* 🆕 442 — قائمةُ الحدث في صدر «تناسبك» (الوصفةُ نفسُها في صفحة الويب) */
  const { forYou, trending } = await forYouWithEvents({
    curated,
    locale,
    forYouIds: forYouRows.map((r) => r.listId),
    trending: trendingRows,
  });
  stage("db-stats");
  const ids = [...curated.values()];
  const [stats, counts, mine] = await Promise.all([
    getListCardStats(ids).catch(
      () =>
        new Map<
          string,
          {
            saves: number;
            likes: number;
            reviews: number;
            rating: number | null;
          }
        >(),
    ),
    getCuratedCounts(ids).catch(() => new Map<string, number>()),
    getMyListReviews(ids).catch(
      () =>
        new Map<
          string,
          { rating: number; body: string | null; hasSpoiler: boolean }
        >(),
    ),
  ]);

  /* 🆕 T795 — **هيكلُ البطاقات (ملصقاتٌ وعددٌ) من ذاكرة Vercel المشتركة، طازجاً ستَّ ساعات** (`curatedCardCache.ts`): كان كلُّ طلبٍ يبنيه
     من TMDB (١٨٩٦ نداءً و١٥٫٨ ث في أوّل طلبٍ بعد إصدار). البناءُ نفسُه حرفاً — منطقُ `CuratedCard` — يجري حين تخلو الذاكرة وحدَه */
  stage("skeletons");
  const skeletonOf = async (u: Universe): Promise<CardSkeleton> => {
    const awardFour = u.award
      ? await awardWinners(u.award, 4).catch(() => [])
      : null;
    const topRows = u.top ? await topRatedRows(u.top, 8).catch(() => []) : null;
    const setIds =
      topRows || awardFour
        ? []
        : await resolveSetIds(u, u.titles || u.director ? 4 : undefined).catch(
            () => [] as number[],
          );
    const four =
      awardFour ??
      (topRows
        ? topRows.slice(0, 4)
        : await moviesByIds(setIds.slice(0, 4)).catch(() => []));
    return {
      posters: four.map((m) => m.poster_path).filter((p): p is string => !!p),
      setCount: setIds.length,
    };
  };
  const buildSkeletons = async (): Promise<Skeletons> => {
    const all = FRANCHISES.flatMap((f) => f.sets);
    const built = await Promise.all(
      all.map(async (u) => [u.slug, await skeletonOf(u)] as const),
    );
    return Object.fromEntries(built);
  };
  /* ⚖️ البناءُ يأخذ لغةَ TMDB من الطلب نفسِه (`tmdbLanguage` ← `getLocale`)، و`loc` من المصدر نفسِه — فمفتاحُ اللغة يطابق ما بُني به.
     `getCache` لا يرمي (الذاكرةُ تُحلّ عند كلِّ قراءة)، ومحلّيّاً ذاكرةٌ في النسخة نفسِها */
  /* 🆕 T820 — **ما فاتت نضارتُه يُعرض ويُجدَّد بعد الردّ** (`after`): لا ينتظر عضوٌ ثماني ثوانٍ كلَّ ستِّ ساعات. والتجديدُ في الخلفية
     يتأكّد أوّلاً أنّ لغةَ الطلب ما زالت تُقرأ كما هي — لغةُ TMDB تُؤخذ منها، وإن ضاعت بعد الردّ لم يُكتب هيكلٌ عربيٌّ تحت مفتاحٍ إنجليزيّ */
  const rebuild = async (): Promise<Skeletons> => {
    if ((await getLocale()) !== loc)
      throw new Error("locale lost after the reply");
    return buildSkeletons();
  };
  const skeletons = await curatedSkeletons(
    loc,
    SETS_HASH,
    rebuild,
    getCache({ namespace: "loopz" }),
    (path) => stage(`skeletons-${path}`),
    (task) => after(task),
  );

  /* بطاقةُ مجموعةٍ منسَّقة — منطقُ `CuratedCard` (الملصقاتُ الأربع والعدُّ والسطرُ الإضافيّ)؛ الشخصيُّ والعدّادُ من القاعدة في كلِّ طلب */
  const curatedCard = async (u: Universe): Promise<LibraryListCard | null> => {
    const listId = curated.get(u.slug);
    if (!listId) return null;
    const award = u.award ? awardBySlug(u.award) : null;
    const sk = skeletons[u.slug] ?? (await skeletonOf(u));
    const count =
      counts.get(listId) ??
      (award
        ? awardWins(award).length
        : u.top
          ? (u.topLimit ?? 250)
          : u.titles
            ? u.titles.length
            : sk.setCount);
    const st = stats.get(listId);
    const my = mine.get(listId) ?? null;
    const extra = award
      ? ` · ${awardBody(award, loc)}`
      : u.storyOrder
        ? ` · ${t.listsStoryOrder}`
        : "";
    return {
      id: listId,
      name: universeName(u, loc),
      kind: "curated",
      owner: LOOPZ_PERSON.nickname,
      owner_avatar: LOOPZ_PERSON.avatar_url
        ? `${SITE_URL}${LOOPZ_PERSON.avatar_url}`
        : null,
      item_count: count,
      posters: sk.posters,
      saves: st?.saves ?? 0,
      likes: st?.likes ?? 0,
      reviews: st?.reviews ?? 0,
      rating: st?.rating ?? null,
      count_label: t.listCount(count) + extra,
      cover: null,
      mine: false,
      is_public: true,
      playlist: null,
      can_save: true,
      saved_by_me: savedIds.has(listId),
      liked_by_me: likedIds.has(listId),
      can_review: true,
      my_review: my
        ? { rating: my.rating, body: my.body, has_spoiler: my.hasSpoiler }
        : null,
    };
  };
  stage("franchises");
  const curatedCards: DiscoverListsData["curatedCards"] = [];
  const franchises = (
    await Promise.all(
      FRANCHISES.map(async (f) => {
        const sets = (
          await Promise.all(
            f.sets.map(async (u) => {
              const c = await curatedCard(u);
              if (c)
                curatedCards.push({ franchise: f.slug, slug: u.slug, card: c });
              return c;
            }),
          )
        ).filter((c): c is LibraryListCard => !!c);
        return sets.length
          ? {
              slug: f.slug,
              name: franchiseName(f, loc),
              see_all: `/news?tab=lists&fr=${f.slug}`,
              sets,
            }
          : null;
      }),
    )
  ).filter((f): f is NonNullable<typeof f> => !!f);

  /* 🆕 T934 — صفّا الأصليّة والاستوديوهات: هيكلُهما من الذاكرة المشتركة، وتجديدُه بعد الردّ */
  stage("studios");
  const studio = await studioRails(loc, (task) => after(task)).catch(() => ({
    originals: [],
    studios: [],
  }));
  stage("payload");
  const payload: DiscoverListsPayload = {
    for_you: forYou.map((l) => toLibraryListCard(l, locale)),
    trending: trending.map((l) => toLibraryListCard(l, locale)),
    community: community.map((l) => toLibraryListCard(l, locale)),
    franchises,
    studio_rails: studio,
  };
  return { payload, curatedCards, savedIds };
}
