import { Fragment, Suspense } from "react";
import { EMPTY_LISTS_FILTER, listsFilterActive, listsFilterFromUrl, type ListsFilterQuery } from "@/core/contracts/discover";
import { filterLists } from "@/lib/listsFilter";
import type { ListsFilterOptions } from "@/components/ListsFilters";
import { BROWSE_COMPANIES, BROWSE_NETWORKS, companyName } from "@/core/studios";
import type { LibraryListCard } from "@/core/contracts/library";
import type { PublicListCard } from "@/lib/data";
import { studioRails } from "@/lib/studioRails";
import type { StudioRailCard } from "@/core/contracts/discover";
import Link from "next/link";
import {
  getUser,
  getPublicListsFeed,
  getForYouLists,
  getMySavedListIds,
  getMyLikedListIds,
  getCuratedListIds,
  getListCardStats,
  getCuratedCounts,
  getMyListReviews,
  getTopSavedListCards,
  getProfile,
  getMyLists,
} from "@/lib/data";
import { getLibState } from "@/lib/libState";
import { CinemaSection } from "@/components/CinemaSection";
import { cookies } from "next/headers";
import { permanentMyRows, isMyRowsTab, uniqueMyRows, type MyRow } from "@/core/myRows";
import { BROWSE_GENRES, BROWSE_TAGS, browseGenreName, browseTagName, genreFitsType, lengthSpecFor } from "@/core/browse";
import { companyIdsOf } from "@/core/studios";
import { LOOPZ_PERSON } from "@/core/loopz";
import { Avatar } from "@/components/Avatar";
import { SavedFiltersRow } from "@/components/SavedFiltersRow";
import { sanitizeUiState } from "@/lib/uiState";
import { FILTER_KEYS, defaultFor } from "@/core/savedFilters";
import { redirect } from "next/navigation";
import { hasPerks } from "@/core/plan";
import { PublicListsRail, ListCardShell } from "@/components/PublicListsRail";
import { forYouWithEvents } from "@/lib/listEvents";
import { ListsFilters } from "@/components/ListsFilters";
import { NewListBar } from "@/components/NewList/NewListBar";
import { ListLikeHeart } from "@/components/ListLikeHeart";
import { ListAddChip, ListShareMark } from "@/components/ListSaveChip";
import { ListRateStar } from "@/components/ListRateStar";
import { PosterRail, RailItem } from "@/components/PosterRail";
import { TrailerRail } from "@/components/TrailerRail";
import { TrailerStageDiscover } from "@/components/TrailerStage";
import { getTrailerFeed, type TrailerScope } from "@/lib/trailers";
import { TRAILER_SOUND_COOKIE, parseTrailerSound } from "@/lib/trailerPrefs";
import { AWARD_SETS, DIRECTORS, FRANCHISES, franchiseName, universeName, type Universe } from "@/core/universes";
import { awardBySlug, awardBody } from "@/core/awards";
import { awardWins } from "@/core/awardsWins";
import { Icon } from "@/components/Icon";
import {
  topTenAnimeThisWeek,
  topTenAnimeMoviesThisWeek,
  keywordId,
  companyId,
  ANIME_KEYWORD,
  topByFilter,
  topRatedRows,
  awardWinners,
  upcomingByFilter,
  nowPlayingMovies,
  listWatchProviders,
  moviesByIds,
  resolveSetIds,
  titleOf,
  yearOf,
  posterUrl,
  type SearchResult,
  type DiscoverFilter,
  dropKids,
} from "@/lib/tmdb";
import { ScrollMemory } from "@/components/ScrollMemory";
import { railGuard } from "@/lib/topChart";
import { buildSection, sectionHref } from "@/lib/sections";
import { railsHiddenFor, railOff, isRailTab } from "@/core/railPrefs";
import { isUuid } from "@/core/validate";
import { attachImdbRatings, withImdbRatings } from "@/lib/omdb";
import { bestOfYear, matchesBrowse, drawMyRow, MY_ROW_POOL } from "@/lib/discoverRails";
import { getT, getWatchRegion, getTabPrefs, getHiddenRails } from "@/lib/locale";
import { defaultTab } from "@/core/tabPrefs";
import { regionName } from "@/core/region";
import { compactNum, num, type Locale } from "@/core/i18n";
import {
  parseBrowse,
  parseDiscoverTab,

  browseKey,
  eraRange,
  seasonRange,
  browseHref,
  localAxesOnly,
  type BrowseQuery,
  type RailWin,
} from "@/core/browse";
import { RankedRail } from "@/components/RankedRail";
import { OneTimeHint } from "@/components/OneTimeHint";
import { CountdownRail, type CountdownItem } from "@/components/CountdownRail";
import { PickedForYou } from "@/components/PickedForYou";
import { RailSkeleton, TrailerRailSkeleton } from "@/components/Skeletons";
import { DiscoverFilters } from "@/components/DiscoverFilters";
import { getSuggestions, animePool, tabPool, recoNote } from "@/lib/suggest";

type T = Awaited<ReturnType<typeof getT>>["t"];

/** اسم الجائزة بلغة الواجهة — لعنوان صفّ الفائزين */
function universeAwardTitle(a: { ar: string; en: string }, locale: Locale) {
  return locale === "en" ? a.en : a.ar;
}

function dateOf(r: SearchResult) {
  return r.release_date ?? r.first_air_date ?? "";
}

/**
 * اكتشف.
 *
 * شكلٌ واحد لا شكلان: صفوفٌ منسّقة تُقرأ بالتمرير — في السينما، وأفضل
 * عشرة، والقادم بعدّ تنازلي. واختيار جهةٍ أو نوعٍ درامي لا يستبدل الصفوف
 * بشبكة نتائج كما كان، بل يُبقيها ويقصرها على ما اختاره: من يختار
 * «دراما» يريد أفضل الدراما وقادمها، لا جداراً من كل عملٍ درامي مرتّباً
 * بالشعبية. ولذلك سقط صفُّ الترتيب — لكل صفٍّ ترتيبه بحكم معناه.
 *
 * الفلاتر ترسم فوراً، والصفوف خلف Suspense تجلب بياناتها بنفسها — فلا
 * تنتظر الصفحة كلّها أبطأ طلب TMDB.
 */
/* ✅ **`bestOfYear` انتقلت إلى `src/lib/discoverRails.ts`** (Phase 11-C · D-955):
   الصفحةُ والشاشةُ الأصليّةُ تناديان الوصفةَ نفسَها — وسردُها الكامل (D-420 ·
   D-449 · D-827) هناك. */

export default async function NewsPage({
  searchParams,
}: {
  searchParams: Promise<{
    tab?: string;
    /** D-955 (C3) — بابُ التطبيق: يفتح ورقةَ الفلاتر من أوّل رسمة */
    filters?: string;
    q?: string;
    src?: string;
    type?: string;
    win?: string;
    wm?: string;
    ws?: string;
    wa?: string;
    /** نافذة صفّ «أفضل ١٠ أفلام أنمي» (D-169) */
    wam?: string;
    g?: string;
    sort?: string;
    lang?: string;
    co?: string;
    p?: string;
    era?: string;
    rate?: string;
    /** وسمُ الموضوع — زومبي، سرقات، سفرٌ عبر الزمن… (طلب أحمد ١١ أغسطس) */
    tag?: string;
    award?: string;
    fr?: string;
    lsrc?: string;
    /** 🆕 «مسحتُ اختياري» — تمنع تطبيقَ الفلتر الافتراضيّ (D-817) */
    nf?: string;
    st?: string;
    se?: string;
    std?: string;
    /** 🆕 D-875: قائمةٌ ذكيّةٌ يُعدَّل شرطُها */
    edit?: string;
    /** 🆕 T934 — محاورُ «تصفية القوائم» (`LF_URL_KEYS`) */
    lt?: string;
    lc?: string;
    lg?: string;
    lsr?: string;
    lh?: string;
    lp?: string;
    ln?: string;
    lo?: string;
  }>;
}) {
  /* ✅ وبوّابةُ D-515 ورحلتُها سقطتا معاً (D-627) — الصفحةُ للضيف
     والمسجَّلِ سواء، والفرقُ في الصفوف الشخصيّة الذاتيّةِ الحراسة */
  const { locale, t } = await getT();
  const sp = await searchParams;
  const lf = listsFilterFromUrl((k) => (sp as Record<string, string | undefined>)[k]);
  /* 🆕 **معرّفُ القائمة الذكيّة المعدَّلة** (D-875) — **شكلُه يُفحص هنا
     وملكيّتُه في المضيف** (`SavedFiltersHost`): **رابطٌ بمعرّفٍ غريبٍ لا
     يفتح وضعَ تعديل.** */
  const editId = sp.edit && isUuid(sp.edit) ? sp.edit : null;
  /* 🆕 T454 — وضعُ «حدِّث» في «اكتشف» سقط: التعديلُ صفحةُ «قائمة جديدة» نفسُها، والرابطُ القديمُ يُحوَّل إليها */
  if (editId) redirect(`/lists/new?edit=${editId}`);
  /* ثلاثة تبويبات (طلب أحمد 9 Aug): أفلام · مسلسلات · القوائم — الجهة
     صعدت من ورقة الفلاتر إلى الرأس، فتُفرض هنا على التصفح من التبويب
     (وروابط ?type القديمة يهديها parseDiscoverTab لتبويبها) */
  const tabPrefs = await getTabPrefs("discover");
  /* 🆕 صفوفُك الخاصة (D-337) — 🆕 T724: دائمةٌ للجميع، ولا محرّرَ لها (`permanentMyRows`) */
  const rowsByTab = permanentMyRows();
  /* الرابط الأعزل يعني «افتح على تبويبي الأوّل» لا «افتح على الأفلام»
     (D-179): الافتراضُ صار يخصّ صاحبه، فيُقرأ من الكوكي لا من الشيفرة */
  const tab =
    sp.tab || sp.type
      ? parseDiscoverTab(sp.tab, sp.type)
      : parseDiscoverTab(defaultTab(tabPrefs, "shows"));
  /* 🆕 D-1304 — صفوفُ التبويب المفتوح وحدَه؛ «القوائم» بلا صفوف */
  const myRows: MyRow[] = isMyRowsTab(tab) ? rowsByTab[tab] : [];
  /* 🆕 **والفلترُ الافتراضيُّ يُطبَّق هنا — لا في العميل** (D-817،
     تمامُ البند الثاني من خطّة الـ٢٤): **فلترٌ يُطبَّق بعد الرسم يُري
     القارئَ صفحةً ثمّ يستبدلها**، **والخادمُ يعرف قبل أن يرسم.**
     🔑 **والشرطُ ثلاثيّ**: **لا معاملَ فلترٍ في الرابط** · **ولا علامةَ
     `nf`** (D-817: «مسحتُ اختياري» ≠ «لم أختر») · **وللقسم افتراضيٌّ
     محفوظ.** **وبعد التحويل يحمل الرابطُ معاملاتٍ فلا حلقةَ تحويل.**
     ⚠️ **والقراءةُ تقع على الرابط العاري وحدَه** — **ولا تؤخّر رابطاً
     مفلتَراً** — **و`getProfile` مكيَّشةٌ فيتقاسمها `SavedFiltersHost`
     أدناه** (D-470): **نداءٌ واحدٌ لا اثنان.** */
  if (!sp.nf && !FILTER_KEYS.some((k) => sp[k as keyof typeof sp])) {
    const profile = await getProfile();
    const def = profile
      ? defaultFor(sanitizeUiState(profile.ui_state).filters, tab)
      : null;
    if (def) redirect(`/news?${def.q}&tab=${tab}`);
  }

  /* **وجهةُ الأنمي «الكلّ» لا «فيلم»** (طلب أحمد ١١ أغسطس: «الأنمي في
     ديسكفري لازم يكون له فلتر»): تبويبُه يحمل صفَّي أفلامٍ وصفَّي
     مسلسلات معاً، فلو قُيّد بجهةٍ واحدة لسقط من قائمة الأنواع ما لا
     مقابل له فيها — «رعب» يغيب عن نصفٍ يعرضه فعلاً. */
  const browse = parseBrowse({
    ...sp,
    type: tab === "shows" ? "tv" : tab === "anime" ? "all" : "movie",
  });

  /* 🆕 **الصفوفُ المخفيّة** (D-826، حكمُ أحمد: «يقدر يخفي أيَّ عنوانٍ من
     هذي العناوين، وتكون في فيو») — **كوكيٌّ يُقرأ قبل الرسم لا عمودٌ
     يُنتظر** (D-122/D-179)، **ومجموعةٌ واحدةٌ تمرّ إلى الصفوف كلِّها**
     فلا يسأل كلُّ صفٍّ عن نفسه.
     ⚠️ **ولا تسري مع فلترٍ مفعَّل؟ بل تسري**: **من أطفأ صفّاً أطفأه**
     — **وصفٌّ يعود لأنّ المستخدم فلتر يُقرأ عطلاً** (D-346). */
  /* **والقراءةُ من `getHiddenRails`** (D-874): **صار للكوكي ثلاثةُ قرّاء**
     — اكتشف والمكتبة والمجتمع — **فاستُخرج عند الثاني** (D-376). */
  const hiddenAll = await getHiddenRails();
  /* 🔴 **والمجموعةُ تُقصَر على تبويبها هنا** (D-826) — **فالصفوفُ لا
     تحمل اسمَ تبويبها في كلِّ نداء**، **واللوحُ الذي يقول «صفوفُ هذا
     التبويب» يصدق.** */
  const hiddenRails = isRailTab(tab) ? railsHiddenFor(hiddenAll, tab) : new Set<string>();
  /* نوافذ صفوف «أفضل ١٠» — لكل صفٍّ نافذته (D-099): أفلام/مسلسلات/أنمي */
  const rails = {
    /* ⚖️ 🆕 **والنوافذُ ثبتت على الأسبوع** (D-504، طلبُ أحمد بلقطةٍ على
       رأس الرفّ: «احذف الفلاتر ما احتاجها هنا، وهذي خلّها في كل مكان —
       Top 10 Movies This week»). **نقضُ D-445** الذي أعطى الرفوفَ
       مبدِّلاً: **ثلاثةُ أزرارٍ في رأس كلِّ رفٍّ من أربعة = اثنا عشر
       زرّاً في صفحةٍ واحدة**، **وقارئُ «أفضل ١٠» يسأل عن الحاضر لا عن
       أرشيف.** **والعمقُ باقٍ في «أفضل ٢٥ هذي السنة» و«أفضل ٥٠ على
       الإطلاق»** — فلم يسقط محورٌ، سقط مبدِّلٌ يكرّره. */
    m: "week" as RailWin,
    s: "week" as RailWin,
    a: "week" as RailWin,
    am: "week" as RailWin,
  };
  /* قائمة المنصّات تُجلب على الخادم وتُمرَّر للورقة: طلبٌ واحد مخبَّأ ساعةً
     في طبقة fetch، ورأس الصفحة يبقى يرسم فوراً لأن الصفوف وحدها خلف
     Suspense. وفشلُ الجلب يُخفي المحور بدل أن يعرض خانةً فارغة.
     وتبويب «القوائم» لا يطلبها أصلاً — ورقة الفلاتر لا تُفتح فيه */
  const [providers, region] = await Promise.all([
    /* والأنمي صار يطلبها معهما: صار له فلترُه بأربعة محاور، والمنصّة
       أحدُها — «وش متاح على اشتراكي؟» سؤالٌ يُسأل عن الأنمي كما يُسأل عن
       غيره. تبويبُ القوائم وحده لا يطلبها (ورقة فلاتره أخرى تماماً) */
    tab !== "lists"
      ? listWatchProviders(browse.type === "tv" ? "tv" : "movie")
      : Promise.resolve([] as { id: number; name: string }[]),
    getWatchRegion(),
  ]);
  /* ⚖️ 🆕 **والبوّابةُ سقطت — اكتشف مفتوحٌ للضيف** (D-627، مواصفةُ
     أحمد: «أي أحد يدخل لوبز حتى وهو ما هو مسجّل يقدر يشوف الكوميونيتي
     والديسكفري») — **والصفوفُ الشخصيّةُ ذاتيّةُ الحراسة أصلاً**: كلُّ
     جلبٍ يقرأ الهويّةَ يعود فارغاً للزائر عبر RLS (نصُّ حجّة موجة
     الترويسة نفسِها)، **والكتابةُ محروسةٌ بـ`requireUser` في مكانها.** */

  return (
    /* **الإيقاعُ الرأسيّ ضُيّق (D-200، لقطةُ أحمد بخطوطٍ زرقاء على الفراغ):**
       الجذرُ كان `space-y-8` — **اثنان وثلاثون بكسلاً بين الرأس اللاصق
       وأوّل صفّ**، والرأسُ نفسُه ينتهي بـ`pb-2`. أي **أربعون بكسلاً لا
       تفصل شيئاً عن شيء**: فوقها خطُّ الرأس وتحتها عنوانٌ عريض.

       **وثمنُها يُقاس بما لا يراه العميل:** على شاشة ٣٦٠×٨٠٠ كانت الشاشةُ
       الأولى تنتهي عند بطاقات «مقترح لك» وحدها؛ وباستعادة هذه البكسلات
       ومثلِها من كل فجوة يظهر عنوانُ الصفّ الثاني **قبل التمرير** — وهو
       ما يجعله يمرّر أصلاً. **الفراغُ الذي لا يفصل معنيين ليس تنفّساً بل
       تأجيلٌ للمحتوى.**

       والاثنا عشر هنا لا صفر: **العناوينُ عريضة، وصفرٌ يجعل أوّلَ عنوانٍ
       يلتصق بخطّ الرأس** فيُقرأ جزءاً منه. */
    <div className="space-y-3">
      {/* ذاكرة موضع التمرير — العائد من عملٍ يهبط حيث كان (تدقيق 8 Aug م٢) */}
      <ScrollMemory />
      {/* العنوان مخفيٌّ بصريًّا وباقٍ لقارئ الشاشة — أُزيلت الترويسة */}
      <h1 className="sr-only">{t.newsTitle}</h1>

      <DiscoverFilters
        locale={locale}
        tab={tab}
        openSheet={sp.filters === "1"}
        tabPrefs={tabPrefs}
        edit={editId}
        type={browse.type}
        genre={browse.genre?.slug ?? null}
        lang={browse.lang?.code ?? null}
        country={browse.country?.code ?? null}
        provider={browse.provider}
        providers={providers}
        region={region}
        era={browse.era?.slug ?? null}
        rate={browse.rate}
        tag={browse.tag?.slug ?? null}
        award={browse.award}
        status={browse.status?.slug ?? null}
        season={browse.season?.slug ?? null}
        studio={browse.studio?.slug ?? null}
        length={browse.length?.slug ?? null}
        company={browse.companies.map((x) => x.slug).join(",") || null}
        network={browse.networks.map((x) => x.slug).join(",") || null}
        listsFilters={
          tab === "lists"
            ? listsFiltersProps(
                FRANCHISES.some((f) => f.slug === sp.fr) ? sp.fr! : null,
                /* `friends` لم يُدرَج (D-195): الرابطُ القديم يقرأ «الكل» */
                ["curated", "community"].includes(sp.lsrc ?? "")
                  ? (sp.lsrc as "curated" | "community")
                  : "all",
                locale === "en" ? "en" : "ar",
                t,
                lf,
              )
            : undefined
        }
      />

      {/* 🆕 **صفُّ الفلاتر المحفوظة** (D-816، بندا خطّة الـ٢٤ الأوّلان)
          — **تحت الفلاتر مباشرةً**: **هو ذيلُها لا جارُها**، **وصفٌّ
          يُستدعى منه فلترٌ يجب أن يجاور الفلترَ الذي يستبدله.**
          ⚠️ **و`Suspense` حولَه**: **يقرأ الملفَّ الشخصيَّ** — **ولا
          يؤخّر أوّلَ رسمٍ لصفحةٍ كلُّها كتالوج** (D-515). **ولا هيكلَ
          عظميّاً**: **صفٌّ قد يغيب أصلاً** (زائرٌ · بلا محفوظاتٍ ولا
          فلترٍ قائم) **وهيكلٌ لما قد لا يأتي يَعِد** (D-217). */}
      <Suspense fallback={null}>
        <SavedFiltersHost locale={locale} section={tab} edit={editId} />
      </Suspense>

      {/* 🆕 **صفُّ «ترايلرات لك» مباشرةً بعد التبويبات** (D-726، موضعُه
          في مواصفة أحمد حرفاً).
          ⚠️ **و`Suspense` حولَه لا `await` قبله** (D-515): **الصفُّ
          يسأل TMDB عن مقطعِ كلِّ عمل** — **وانتظارُه في المسار الحرج
          يؤخّر Discover كلَّها لأجل صفٍّ واحد**، **والهيكلُ لا يُرسم
          لأن ارتفاعَ الصفّ يُعرف بعد التصفية** (كم عملاً بلا مقطع؟).
          ⚠️ **ويغيب مع فلترٍ مفعّل** (D-075): «لك» ترشيحٌ شخصيٌّ لا
          يُصفّى، **وصفٌّ لا يطيع الفلترَ فوقه يُقرأ عطلاً.**
          ⚠️ **ولا يُرسم في تبويب «القوائم»**: ذاك سطحُ قوائمَ لا أعمال. */}
      {/* 🔴 🆕 **والهيكلُ يحجز الصدارة** (D-756، حكمُه: «أعطِ الترايلر
          أولويّةً على كلِّ شيءٍ في اكتشف»): **كان `fallback={null}`
          فتسبقه الرفوفُ إلى مكانه ثمّ يهبط فوقها فيدفعها** — **وأولويّةٌ
          في الترتيب تضيع في الزمن إن لم يُحجز موضعُها.** */}
      {tab !== "lists" && !browse.active && !railOff(hiddenRails, "trailers") && (
        <Suspense fallback={<TrailerRailSkeleton />}>
          <TrailersSection
            locale={locale}
            /* 🔴 **والنطاقُ من التبويب** (D-731): **بِركةُ الاقتراحات
               مختلطة، والعنوانُ فوقها يقول «مسلسلات» أو «أفلام»** —
               **وصفٌّ لا يطيع التبويبَ فوقه يُقرأ عطلاً** (سابقةُ
               «بيكد فور يو فالأفلام قاعد يقترح مسلسلات»). */
            scope={tab === "anime" ? "anime" : tab === "movies" ? "movies" : "shows"}
          />
        </Suspense>
      )}

      {/* تلميح لمرة واحدة (م٣): القوة المدفونة خلف زر Filters ورقائق
          النوافذ تُقال مرةً ثم تصمت للأبد */}
      {tab !== "lists" && (
        <OneTimeHint id="discover-power" text={t.hintDiscover} closeLabel={t.closeLabel} />
      )}

      {tab === "anime" ? (
        /* ===== تبويب الأنمي (D-169، ثم الفلتر بطلب أحمد ١١ أغسطس) =====
            ستّة صفوف بمعانٍ ثابتة: الشخصيّ ← ما يُعرض الآن ← الأفضل
            عشراً (فيلماً ومسلسلاً) ← الأفضل خمسين (فيلماً ومسلسلاً).
            **وصار عليه فلتر** بعد أن كان «ستّة أسئلة محسومة»: أربعة
            محاور — النوع والحقبة والتقييم والمنصّة. وما لا يستطيع أن
            يطيعه **يختفي ما دام الفلتر مفعّلاً** (اختيار أحمد) لا
            يبقى يعرض ما لم يُطلب: الشخصيُّ وما يُعرض الآن وذيلا
            «أفضل ٥٠» — الأخيران من `imdb_chart` لا من `/discover`،
            فلا مكان فيهما لنوعٍ ولا لحقبة. **وصفٌّ يتجاهل ما اخترتَه
            يكذب عليك** (D-075). */
        <Suspense
          key={browseKey(browse)}
          fallback={
            <div className="space-y-6" aria-hidden>
              <RailSkeleton count={6} />
              <RailSkeleton count={6} />
              <RailSkeleton count={6} />
            </div>
          }
        >
          <AnimeRails locale={locale} t={t} rails={rails} browse={browse} region={region} myRows={myRows} hidden={hiddenRails} />
        </Suspense>
      ) : tab === "lists" ? (
        /* ===== تبويب «القوائم» — صفوفٌ كصفوف الأعمال (D-084) =====
            سقط البحث والرقائق (طلب المالك: «نفس التقسيم والتناسق»):
            التبويب صفوفٌ تُقرأ بالتمرير كتبويب الأعمال تماماً — عالمٌ
            فعالم، ثم من تتابعهم، ثم المجتمع. لا حالة في الرابط فلا مفتاح */
        <Suspense
          key={`${sp.fr ?? ""}|${sp.lsrc ?? ""}`}
          fallback={
            <div className="space-y-6" aria-hidden>
              <RailSkeleton count={6} />
              <RailSkeleton count={6} />
            </div>
          }
        >
          <ListsDiscovery
            locale={locale}
            t={t}
            lf={lf}
            fr={FRANCHISES.some((f) => f.slug === sp.fr) ? sp.fr! : null}
            lsrc={
              ["curated", "community"].includes(sp.lsrc ?? "")
                ? (sp.lsrc as "curated" | "community")
                : "all"
            }
          />
        </Suspense>
      ) : (
        /* المفتاح يتغيّر بتغيّر الفلتر: React يُظهر الهيكل فوراً بدل أن
            يُبقي صفوف الفلتر السابق معلّقة حتى تصل الجديدة.
            نوافذ الصفوف (wm/ws/wa) ليست في المفتاح عمداً (سؤال أحمد
            «ليش كامل الصفحة تتحدث؟»): رقاقةٌ واحدة يجب ألا تعيد تركيب
            الصفوف كلّها هيكلاً — التبديل transition في مكانه، والرقائق
            تعتم قليلاً ريثما يصل الصف الجديد */
        <Suspense
          key={browseKey(browse)}
          fallback={
            <div className="space-y-6" aria-hidden>
              <RailSkeleton count={6} />
              <RailSkeleton count={6} />
              <RailSkeleton count={6} />
            </div>
          }
        >
          <CuratedRails locale={locale} t={t} browse={browse} rails={rails} region={region} myRows={myRows} hidden={hiddenRails} />
        </Suspense>
      )}
      {/* 🆕 D-1488 — «اختر أنواعك المفضّلة» آخرَ «اكتشف» في كلِّ تبويب (انتقلت من الرئيسية: الأنواعُ تُستعمل هنا لا هناك) */}
      <Suspense fallback={null}>
        <GenresHint label={t.pickGenresHint} />
      </Suspense>
    </div>
  );
}

/**
 * ديسكفري القوائم (D-082 ثم D-084): صفوفٌ كصفوف الأعمال، بلا بحثٍ ولا
 * رقائق مصدر — «نفس التقسيم والتناسق» (طلب المالك).
 *
 * كل عالمٍ صفٌّ باسمه: بطاقته الأولى القائمة الكاملة مرتّبةً، وبعدها
 * الفرعيات (سبايدر-مان، آيرون مان…) — ثم صفّا من تتابعهم والمجتمع.
 */

/** خصائص فلاتر القوائم — يبنيها الخادم مرةً للزرّ (في سطر التبويبات) والرقائق */
function listsFiltersProps(
  fr: string | null,
  lsrc: "all" | "curated" | "community",
  loc: "ar" | "en",
  t: T,
  lf: ListsFilterQuery = EMPTY_LISTS_FILTER,
) {
  /* 🆕 T934 — خياراتُ ورقة «تصفية القوائم» بلغة القارئ — تُبنى هنا فلا تدخل تعريفاتُ القوائم حزمةَ المتصفّح */
  const worldSlugs = ["marvel", "dcworld", "wizardingworld", "starwarsworld", "disneyworld", "anime", "minionsworld", "actionworlds", "adventure"];
  const lfOptions: ListsFilterOptions = {
    worlds: FRANCHISES.filter((f) => worldSlugs.includes(f.slug)).map((f) => ({ slug: f.slug, label: franchiseName(f, loc) })),
    directors: DIRECTORS.map((u) => ({ slug: u.slug, label: universeName(u, loc) })),
    awards: AWARD_SETS.map((u) => ({ slug: u.slug.replace(/^award-/, ""), label: universeName(u, loc) })),
    networks: BROWSE_NETWORKS.map((x) => ({ slug: x.slug, label: t.browseNetworkName(companyName(x, loc)) })),
    studios: BROWSE_COMPANIES.map((x) => ({ slug: x.slug, label: companyName(x, loc) })),
    genres: BROWSE_GENRES.filter((g) => genreFitsType(g, "tv")).map((g) => ({ slug: g.slug, label: browseGenreName(g, loc) })),
  };
  return {
    fr,
    lsrc,
    lf,
    lfOptions,
    franchises: FRANCHISES.map((f) => ({ slug: f.slug, label: franchiseName(f, loc) })),
    labels: {
      button: t.browseFilters,
      title: t.browseFiltersTitle,
      world: t.listsFilterWorld,
      source: t.listsFilterSource,
      all: t.browseAll,
      curated: t.listsCurated,
      community: t.publicListsRail,
      apply: t.browseApply,
      close: t.closeLabel,
    },
  };
}

async function ListsDiscovery({
  locale,
  t,
  fr,
  lsrc,
  lf = EMPTY_LISTS_FILTER,
}: {
  locale: Locale;
  t: T;
  /** 🆕 T934 — تصفيةٌ فاعلة تحلّ نتائجُها محلَّ الصفوف */
  lf?: ListsFilterQuery;
  /** فلتر العالم من الرابط (?fr=slug) — دفعة أحمد الثالثة */
  fr: string | null;
  /** فلتر المصدر (?lsrc=) */
  lsrc: "all" | "curated" | "community";
}) {
  if (listsFilterActive(lf)) return <ListsFilterResults locale={locale} t={t} lf={lf} />;
  /* **صفُّ «من أتابعهم» حُذف (D-195، مواصفةُ أحمد بنصّها: «From People You
     Follow is not included. Community content remains in the separate
     Community section»).**

     **والسببُ الذي يجعله صحيحاً لا مجرَّد طلبٍ يُنفَّذ:** اكتشفُ سؤالُ
     «ماذا أشاهد؟»، **ومن أتابعهم بابُهم قسمُ المجتمع** — وقائمةٌ واحدة في
     بابين نسختان لمعنًى واحد (D-145).

     **وسقط معه نداءٌ كامل:** `getFollowedPublicLists` كان يُقرأ **لغرض
     الاستبعاد وحده** (كي لا تظهر قائمةُ صديقٍ في الصفّين). ولمّا ذهب صفُّه
     صارت قوائمُهم تُعرض في خطّ المجتمع **كسائر الناس** — فلا تكرار،
     ولا استبعاد، **ولا نداء**. */
  const community = (await getPublicListsFeed(25).catch(() => [])).slice(0, 15);
  /* 🆕 **صفّان جديدان فوق المنسّقة** (D-324، طلبُ أحمد: «هل بالإمكان
     تحسين اللستات بحيث يكون فيها for you والأكثر شعبية؟»).

     **والأوّلُ وحدَه احتاج هجرة**: «الأكثر حفظاً» تقرأ `top_saved_lists`
     المبنيّةَ منذ D-289 — **كانت تعمل في لوحة الأعضاء ولا تُقرأ هنا**،
     **وأرخصُ ميزةٍ هي التي بُنيت ولم تُوصَل** (D-262).

     ⚠️ **وكلاهما يُخفي نفسَه فارغاً** (D-181): بحسابٍ بلا مكتبة لا
     «تناسبك»، وبقاعدةٍ فيها حفظان لا «الأكثر حفظاً» — **وصندوقٌ فارغٌ
     تحت عنوانٍ يَعِد أسوأ من غيابه.** */
  /* 🆕 **وسقط `getTopSavedLists` من هذه الصفحة مع رفّه** (D-363) —
     **ونداءٌ بلا قارئٍ يُحذف لا يُترك يدور** (D-214/D-257). */
  const [forYouRows, savedIds, me, curated, trendingRows, likedIds] = await Promise.all([
    getForYouLists(12).catch(() => []),
    getMySavedListIds().catch(() => new Set<string>()),
    getUser().catch(() => null),
    /* **خريطةُ المجموعات المولَّدة** (D-328) — نداءٌ واحدٌ لاثنتين وأربعين
       بطاقة (D-205)، **والغائبُ يُفتح معاينةً كما كان**. **وصعدت إلى هنا
       في D-331** لأن الترشيحَ تحتها صار يحتاجها. */
    getCuratedListIds().catch(() => new Map<string, string>()),
    /* ⚖️ 🆕 **وحلَّ الحفظُ محلَّ الترشيح اليدويّ** (D-386، طلبُ أحمد:
       «احذف Picked by Loopz واعمل ترندينج ليست»): `getTopSavedListCards`
       المبنيّةُ في D-375 — **بطاقاتٌ كاملةٌ من `shapeListCards` لا
       معرّفات**، **فسقط نداءُ `getListCardsByIds` لهذا الصفّ** (D-262:
       أرخصُ ميزةٍ ما بُني ولم يُوصَل — وهذه بُنيت ووُصِلت لبابٍ ثانٍ).
       ⚠️ **ونافذتُه ثلاثون يوماً لا سبعة**: بسبعةٍ يفرغ الصفُّ في أسبوعٍ
       هادئ، **وصفٌّ يظهر ويختفي بلا سببٍ يراه القارئ أسوأُ من صفٍّ
       أبطأ.** */
    getTopSavedListCards(30, 12).catch(() => []),
    /* 🆕 249 — «أأعجبتني؟» لقلب بطاقات قوائم لوبز (القلبُ صار إعجاباً منفصلاً عن الحفظ) */
    getMyLikedListIds().catch(() => new Set<string>()),
  ]);
  /* 🔴 **وقوائمُ لوبز المنسّقة لا تُقترح في صفٍّ فوق صفوفها** (D-331).
     يومَ وُلِّدت الاثنتان والأربعون (D-330) صارت صفوفاً **حقيقيّةً** في
     `user_lists` — **فالتقطها «تناسبك» و«الأكثر حفظاً» فوراً**، وظهرت
     «توي ستوري» في صدر الصفحة **وهي مرسومةٌ بعينها بعد ثلاثة صفوف**.
     **وهو حرفاً عطلُ D-326** الذي أبلغ عنه أحمد («المفروض ماتظهر
     وتتكرّر») بمصدرٍ ثانٍ — **وصفٌّ يعرض ما يعرضه جارُه أسفله تكرارٌ
     يُقرأ عطلاً** (D-299).
     ⚠️ **والترشيحُ في الصفحة لا في الدالّة**: `for_you_lists` و
     `top_saved_lists` صحيحتان حيث تُقرآن من سطحٍ لا صفوفَ منسّقةً فيه
     (نفسُ حجّة D-152 حرفاً). */
  /* ⚖️ **ونُقض استثناءُ D-331 بحكم أحمد** («صفحة الليست البيك فور يو
     يعرض بعد من لستات لوبز»). **يومَ كُتب كان صحيحاً وسببُه مكتوب**:
     القائمةُ تظهر في «تناسبك» **وهي مرسومةٌ بعينها بعد ثلاثة صفوف** —
     تكرارٌ يُقرأ عطلاً (D-299). **والذي تغيّر أن العلاجَ كان في الجهة
     الخطأ:** أن تُمنع من الصفِّ الشخصيّ يعني أن أغنى محتوانا لا يُقترح
     أبداً على من يناسبه. **فالمنعُ انتقل إلى الجهة الأخرى** — الشخصيُّ
     يسبق والعامُّ يتنازل، وهو حرفاً حكمُ D-326 المطبَّق هنا أيضاً. */

  /* ⚖️ 🆕 **ونُقض شطرا D-326 و D-348 بحكم أحمد** (D-366) («أوّل قلت لك الي أنا
     حاط لها قلب أخفيها — **أعتذر رجّعها**»).

     **يومَ كُتبا كانا صحيحين وسببُهما مكتوب**: المحفوظُ صار عندك
     فاقتراحُه ليس اكتشافاً، **والقائمةُ التي ظهرت في صفٍّ شخصيٍّ تسقط من
     رفِّ عالَمِها** فلا تُقرأ الصفحةُ مرّتين.

     🔴 **والذي أبطلَهما ثمنُهما لا حجّتُهما**: رفُّ «TOP 250» في لقطته
     يحمل **بطاقةً واحدة** — «أفضل ٢٥٠ أنمي» — لأن أختيها صعدتا إلى
     «تناسبك»، **ورفٌّ اسمُه «أفضل ٢٥٠» فيه واحدةٌ من ثلاثٍ يُقرأ نقصاً
     في القاعدة لا ترتيباً** (D-181 معكوسةً: الفراغُ الجزئيُّ يكذب أكثرَ
     من الغياب الكامل). **والرفُّ الثابتُ عنوانُه وعدٌ بمحتواه كلِّه**، لا
     ببقاياه بعد أن تأخذ الصفوفُ الشخصيّةُ نصيبَها.

     **فالحفظُ صار حالةَ بطاقةٍ لا سببَ اختفاء**: ♥ ممتلئٌ على البطاقة
     يقول «عندك» **في مكانها** — **وحالةٌ تُعرض أصدقُ من صفٍّ يُحذف**
     (D-217). **والتكرارُ الباقي الوحيدُ ممنوع**: صفّان شخصيّان متجاوران
     لا يحملان البطاقةَ نفسَها — وذاك حكمُ جوارٍ لا حكمُ ملكيّة. */
  /* 🆕 442 — **قائمةُ الحدث في صدر «تناسبك»** (أحمد ١٩ نوفمبر ٢٠٢٦: «طريقك الى افنجرز دومزداي
     … ثابته ف فور يو لين ينزل الفلم»): الوصفةُ في `forYouWithEvents` وحدَها، **وواجهةُ التطبيق
     تقرأ منها نفسَها** — فالحذفُ من «الرائجة» والسطرُ والترتيبُ واحدٌ في الصفحتين (D-145). */
  /* **والبطاقاتُ من `shapeListCards` لا من محوّلٍ محليّ** (D-326): العدُّ
     الحقيقيُّ والملصقاتُ وسطرُ الصاحب من المصدر الذي تقرأ منه أخواتُها
     الثلاث — **وهو ما أنهى «Empty» فوق ثلاثة ملصقات.** */
  /* 🆕 **وسقط رفُّ «الأكثر حفظاً»** (D-363، طلبُ أحمد: «احذف الأكثر
     حفظاً») — **ومعه نداؤه وحسابُ معرّفاته** (D-214: يُفحص المستهلك ثم
     يُحذف ما بقي بلا قارئ). **وأثرٌ ثانٍ مقصود**: القوائمُ التي كانت
     تُحجز له تعود إلى رفِّ عالَمِها بدل أن تسقط من الاثنين. */
  const { forYou, trending } = await forYouWithEvents({
    curated,
    locale,
    forYouIds: forYouRows.map((r) => r.listId),
    trending: trendingRows,
  });
  /* 🆕 **أرقامُ بطاقات لوبز** (D-335): نداءُ `list_card_stats` واحدٌ
     للاثنتين والأربعين (D-205) — بعد خريطة `curated` لأنه يحتاج
     معرّفاتِها. */
  /* 🆕 **والعدُّ من القائمة المولَّدة لا من اسمها** (البند ٢، بلاغُ أحمد:
     بطاقةُ «أفضل ٢٥٠ أنمي» تقول ٢٥٠ وفيها ١٤٠): **نداءان متوازيان
     لاثنتين وأربعين بطاقة** — الأرقامُ والعدد — **لا استعلامٌ لكلِّ
     بطاقة** (D-205). **وغيابُ الدالّة يعيد رقمَ القاموس** فلا تسقط
     بطاقةٌ قبل تشغيل الهجرة ١٠٧ (D-028). */
  const [curatedStats, curatedCounts, curatedMine] = await Promise.all([
    getListCardStats([...curated.values()]),
    getCuratedCounts([...curated.values()]),
    /* 🆕 رأيي في قوائم لوبز — لملء ورقة النجمة بلا نداءٍ عند الفتح (D-352) */
    getMyListReviews([...curated.values()]),
  ]);

  const loc = locale === "en" ? ("en" as const) : ("ar" as const);
  const rows = fr ? FRANCHISES.filter((f) => f.slug === fr) : FRANCHISES;
  /* 🆕 T934 — صفّا «الأعمال الأصليّة» و«الاستوديوهات» تحت «TOP» (أحمد ١٢ ديسمبر «٢ تحت توب ٢٥٠»): لا يظهران مع عالمٍ مختار */
  const studio = !fr && lsrc !== "community" ? await studioRails(loc).catch(() => null) : null;
  const studioRail = (key: string, title: string, cards: StudioRailCard[]) =>
    cards.length === 0 ? null : (
      <PosterRail key={key} title={title} icon="sparkle-star">
        {cards.map((c) => (
          <RailItem key={c.slug} size="list">
            <Link href={c.href} className="block">
              <div className="rounded-2xl border border-border bg-surface overflow-hidden w-full">
                {/* الهيكلُ نفسُه (`ListCardShell`) — وبلا ♥ ولا 💬 ولا ★: البطاقةُ قسمٌ مصفّىً لا قائمةٌ تُحفظ أو تُقيَّم */}
                <ListCardShell
                  name={c.name}
                  ownerName={null}
                  countText={c.count_label}
                  posters={c.posters.map((p) => posterUrl(p, "w185")).filter(Boolean) as string[]}
                  share={<ListShareMark path={c.href} title={c.name} locale={locale} />}
                />
              </div>
            </Link>
          </RailItem>
        ))}
      </PosterRail>
    );

  return (
    <div className="space-y-6">
      {/* الزرّ صعد إلى سطر التبويبات (داخل DiscoverFilters) — هنا
          رقائق المختار وحدها، كصفّ رقائق تبويب الأعمال (طلب أحمد) */}
      <ListsFilters variant="chips" {...listsFiltersProps(fr, lsrc, loc, t, lf)} />
      {/* 🆕 T450 — **بابا الإنشاء تحت الرقائق** («＋ قائمة جديدة | ✦ قائمة ذكيّة») إلى `/lists/new` من الكتالوج كلِّه
          — قوائمُ ذكيّةٌ في «اكتشف» كما في Trakt (أحمد: «نبي قوائم ذكية ف اكتشف»). **للمسجَّل وحدَه**: الإنشاءُ بحساب. */}
      {me && <NewListBar locale={locale} from="discover" />}

      {/* **الشخصيُّ يسبق العامّ** — نفسُ ترتيب تبويب الأعمال حرفاً
          («مقترح لك» ثم «من فنّانيك» ثم الرفوف العامّة). **ولا يظهران مع
          فلتر عالَمٍ مختار**: من ضغط «مارفل» يريد مارفل لا اقتراحاً. */}
      {!fr && lsrc !== "curated" && forYou.length > 0 && (
        <PublicListsRail lists={forYou} locale={locale} title={t.listsForYou} noPlay />
      )}
      {/* ⚖️ 🆕 **«الرائجة الآن» مكانَ «يرشّحها لوبز»** (D-386، طلبُ أحمد:
          «احذف Picked by Loopz واعمل ترندينج ليست»).
          **والموضعُ لم يتغيّر ولا حجّتُه** (D-349/D-368): ما يخصّك ← ما
          يتحرّك الآن ← قوائمُ المجتمع ← الأرشيفُ الثابت. **الذي تغيّر
          مصدرُ الصفِّ الثاني**: كان حكماً تحريريّاً بيدِ الإدارة، **وصار
          عدّاً من `list_saves`.**
          🔴 **والثمنُ قيل قبل أن يُدفع** (D-219/D-349): القاعدةُ اليومَ
          فيها **ستُّ حفظاتٍ فقط**، **وأعلى القوائم حفظةٌ واحدة** — فالصفُّ
          يعرض خمساً متساويةً لا ترتيباً حقيقيّاً. **قِيس وعُرض على أحمد
          فاختار: «اشحنه كما هو — ويظهر بخمستها»** — **ويصير الاسمُ صادقاً
          حين يكثر الحفظ.** */}
      {!fr && lsrc !== "curated" && trending.length > 0 && (
        <PublicListsRail lists={trending} locale={locale} title={t.listsTrending} noPlay />
      )}

      {/* 🔴 🆕 **وقوائمُ المجتمع صعدت إلى المرتبة الثالثة** (D-368، طلبُ
          أحمد: «هذا يكون ثالث عنوان بعد ليست فور يو وترينديج ليست»).
          **وهو تصحيحُ ترتيبِ D-349 لا نقضُه**: ذاك رتّب «من الأخصِّ إلى
          الأعمّ، ومن المتحرّك إلى المستقرّ» **فأنزل المجتمعَ خلف اثنين
          وأربعين رفّاً ثابتاً** — **والمستقرُّ يُزار بابُه، والمتحرّكُ
          يُرى أو يموت** (D-299 بروحها): خطُّ الأعضاء يتغيّر كلَّ يوم
          **وأرشيفُ العوالم لا يتغيّر أبداً**، فالثابتُ يحتمل الانتظارَ
          والحيُّ لا يحتمله. **والثلاثةُ الأُوَل كلُّها أشخاص**: أنت، ثم
          نحن، ثم هم — **ثم الأرشيف.** */}
      {(lsrc === "all" || lsrc === "community") && !fr && community.length > 0 && (
        <PublicListsRail lists={community} locale={locale} noPlay />
      )}

      {(lsrc === "all" || lsrc === "curated") &&
        rows.map((f) => {
          /* 🔴 🆕 **والرفُّ الفارغ لا يُرسم رأسَه** (D-363، بلاغُ أحمد
             بلقطتين: «TOP 250» و«Disney & Pixar» ترويسةٌ وسهمان بلا
             بطاقةٍ واحدة).
             **والقصُّ كان يقع داخل الرفّ**: المجموعةُ التي لم تُولَّد
             بعد تسقط، **والتي ظهرت في صفٍّ شخصيٍّ تسقط** (D-348) —
             **فيبقى الرأسُ يَعِد بما لا يأتي.** **ويُقاس القسمُ بما
             يعرضه هو لا بما نُودي له** (D-181/D-264): **يُحسب المعروضُ
             أوّلاً، ثم يُرسم الرأسُ إن بقي منه شيء.**
             🆕 **وبقي سببٌ واحدٌ للسقوط** (D-366): **لم تُولَّد بعد.**
             **والظهورُ فوقُ لم يعد يُسقط** — رفُّ العالَم يعرض عالَمَه
             كاملاً. */
          const sets = f.sets.filter((u) => curated.has(u.slug));
          if (sets.length === 0) return null;
          const after =
            f.slug === "top250" && studio ? (
              <Fragment key="studio-rails">
                {studioRail("originals", t.browseNetworkGroup, studio.originals)}
                {studioRail("studios", t.browseCompanyGroup, studio.studios)}
              </Fragment>
            ) : null;
          return (
          <Fragment key={f.slug}>
          <PosterRail
            key={f.slug}
            title={franchiseName(f, loc)}
            icon="sparkle-star"
            /* اسم العالم بابه: ضغطة «مارفل» تعرض عالمه وحده (فلتر fr) */
            href={`/news?tab=lists&fr=${f.slug}`}
          >
            {/* 🆕 **البطاقةُ بابُ الصفحة وحدَها — وسقطت المعاينةُ** (D-334،
                طلبُ أحمد على لقطة الورقة: «وهذي المنبثقة إلغيها»).
                يومَ وُلدت الورقةُ كانت المنسّقةُ بلا صفحةٍ أصلاً، **وصار
                لكلِّ مجموعةٍ صفحةٌ حقيقية منذ D-330** — فبابان لمحتوًى
                واحدٍ عطلٌ (D-068)، **والورقةُ تعطي أقلَّ ممّا تعطيه
                الصفحة** (لا تقييمَ ولا مشاركةَ ولا تبويبات D-333).
                ⚠️ **ومجموعةٌ لم تُولَّد بعدُ لا تُرسم**: بطاقةٌ لا تفتح
                شيئاً أسوأ من غيابها (D-181) — ونداءُ `‎/api/curated`
                واحدٌ يُظهرها. */}
            {sets.map((u) => (
                /* wide لا الافتراضي: بطاقة القائمة أعرض من بطاقة الملصق،
                   وخانةٌ ضيّقة كانت تجعل البطاقات تتراكب (لقطة المالك) */
                <RailItem key={u.slug} size="list">
                  <Link href={`/lists/${curated.get(u.slug)}`} className="block">
                    <CuratedCard
                      u={u}
                      locale={locale}
                      t={t}
                      listId={curated.get(u.slug) ?? ""}
                      saved={savedIds.has(curated.get(u.slug) ?? "")}
                      liked={likedIds.has(curated.get(u.slug) ?? "")}
                      stats={curatedStats.get(curated.get(u.slug) ?? "") ?? null}
                      items={curatedCounts.get(curated.get(u.slug) ?? "")}
                      mine={curatedMine.get(curated.get(u.slug) ?? "") ?? null}
                      canReview={!!me}
                      className="w-full"
                    />
                  </Link>
                </RailItem>
            ))}
          </PosterRail>
          {after}
          </Fragment>
          );
        })}
    </div>
  );
}

/**
 * بطاقة قائمةٍ منسّقة — هندسة `CommunityListCard` نفسها مع فارقين:
 * لا رابط (القائمة تولد عند الضغط لا قبله — محرّك D-052/D-074)، والسطر
 * الثاني وعدُ الترتيب: «بترتيب الأحداث» للعوالم وحدها (storyOrder).
 * الملصقات الأربعة من `moviesByIds` — أربعة طلباتٍ مخبّأة ساعةً لكل
 * مجموعة، داخل Suspense فلا ترهن الرأس.
 */
/**
 * 🆕 **صفوفُك الخاصة** (D-337، طلبُ أحمد: «genre إجباريّ وثيم اختياريّ،
 * فيطلع عنوان مثل Drama zombies — نفّذها»).
 *
 * **بمفردات البيت كلِّها ولا جديدَ فيها**: النوعُ من `BROWSE_GENRES`
 * بمعرّفاتِ جهةِ التبويب، والموضوعُ يُحلّ بـ`keywordId` عند الطلب لا
 * برقمٍ مخمَّن (D-144)، والجلبُ `topByFilter` نفسُه، والحارسُ `railGuard`
 * (D-321)، والحالةُ `getLibState` (D-322). **والاسمُ يُركَّب بلغة القارئ
 * عند العرض** — «دراما · زومبي» / «Drama · Zombie» (D-147).
 *
 * ⚠️ **وتبويبُ الأنمي يبقى أنمي**: مفتاحُ الأنمي يُضاف شرطاً بـ«و»
 * (حجّةُ `DiscoverFilter.keywords` حرفاً)، **ونوعٌ لا معرّفَ له في جهةٍ
 * يسقط صفُّه فيها صامتاً** — لا صفَّ فارغاً تحت عنوانٍ يَعِد (D-181).
 */
async function MyRowsRails({
  rows,
  tab,
  locale,
  browse,
  region,
  seeAllLabel,
}: {
  rows: MyRow[];
  tab: string;
  locale: Locale;
  /**
   * 🆕 **وصفوفُك تطيع الفلتر** (D-378، بلاغُ أحمد: «مو معقول أفلتر على
   * العربية ويجيب لي top 10 فقط»): كانت تغيب مع أيِّ فلتر (D-075) —
   * **والغيابُ كان يُفقر الصفحةَ المُصفّاة بينما الصفُّ يستطيع الطاعة**:
   * مصدرُه `/discover` وهو يقبل اللغةَ والبلدَ والحقبةَ والتقييم.
   * **والصفُّ الذي يفرغ بعد التصفية يُخفي نفسَه** كما كان.
   */
  browse?: BrowseQuery;
  region?: string;
  /** نصُّ «عرض الكل» — من قاموس المستدعي، فلا قاموسَ ثانٍ في هذا المكوّن */
  seeAllLabel?: string;
}) {
  const media = tab === "movies" ? ("movie" as const) : ("tv" as const);
  const lang = locale === "en" ? ("en" as const) : ("ar" as const);
  const anime = tab === "anime";
  const lib = { locale, state: await getLibState() };
  /* محاورُ الفلتر التي يقدر عليها المصدر — والوسمُ يُضاف مع وسم الصفّ */
  const eraR = eraRange(browse?.era ?? null);
  const filterTagId = browse?.tag ? await keywordId(browse.tag.q).catch(() => null) : null;
  const filterBase: DiscoverFilter = {
    lang: browse?.lang?.code ?? null,
    country: browse?.country?.code ?? null,
    provider: browse?.provider ?? null,
    watchRegion: region,
    from: eraR.from,
    to: eraR.to,
    minRate: browse?.rate ?? null,
    status: browse?.status?.code ?? null,
    length: lengthSpecFor(browse, anime),
  };
  const qs = browse ? filterQs(browse) : "";

  const built = await Promise.all(
    uniqueMyRows(rows).map(async (r) => {
      const g = BROWSE_GENRES.find((x) => x.slug === r.genre);
      const ids = g ? (media === "movie" ? g.movie : g.tv) : [];
      if (!g || !ids.length) return null;
      const tagDef = r.tag ? BROWSE_TAGS.find((x) => x.slug === r.tag) : null;
      const tagId = tagDef ? await keywordId(tagDef.q).catch(() => null) : null;
      const keywords = [
        ...(anime ? [ANIME_KEYWORD] : []),
        ...(tagId ? [tagId] : []),
        ...(filterTagId && filterTagId !== tagId ? [filterTagId] : []),
      ];
      const items = await topByFilter(
        media,
        { ...filterBase, genreIds: ids, ...(keywords.length ? { keywords } : {}) },
        MY_ROW_POOL,
        "popularity.desc",
      ).catch(() => []);
      /* الأنمي «فقط» في تبويبه و«يسقط» خارجه — نصُّ D-321 */
      /* 🆕 **وتقييمُ IMDb على الملصق** (D-338، طلبُ أحمد) — `withImdbRatings`
         نفسُها التي تخدم «الأكثر شهرةً»، مخبّأةً في مخزن OMDb المتدرّج */
      /* 🆕 **والكتمُ يسقط بلغةٍ أو بلد** (D-194 حرفاً): من اختار «كوريّ»
         طلبه بنفسه، **وحارسٌ يكتم ما طُلب صراحةً يُفرغ الصفَّ ويكذب** */
      /* D-1286 — ١٢ من البِركة بقرعة النافذة (`drawMyRow` — نفسُها في `/api/v1/discover/personal`) */
      /* D-1289 — ونوعُ Kids يسقط قبل القرعة (`dropKids`)، إلّا في تبويب الأنمي */
      const safe = railGuard(items, {
        anime: anime ? "only" : "drop",
        unmute: !!browse?.lang || !!browse?.country,
      });
      const guarded = drawMyRow(anime ? safe : dropKids(safe, media), `${tab}:${r.genre}.${r.tag ?? ""}`);
      const rows2 = await withImdbRatings(guarded).catch(() => guarded);
      if (rows2.length < 4) return null;
      const title =
        browseGenreName(g, lang) + (tagDef ? ` · ${browseTagName(tagDef, lang)}` : "");
      /* 🆕 **وللصفِّ بابٌ يُفتح** (D-378): محاورُ الفلتر كما هي **ومحورا
         الصفِّ فوقها** — فما يفتحه العنوانُ هو ما يعرضه الصفّ أعمقَ. */
      const p = new URLSearchParams(qs);
      p.set("g", r.genre);
      if (r.tag) p.set("tag", r.tag);
      else p.delete("tag");
      return {
        key: r.genre + (r.tag ?? ""),
        title,
        items: rows2,
        href: sectionHref("my-row", anime ? "anime" : media, p.toString()),
      };
    }),
  );

  const live = built.filter(Boolean) as {
    key: string;
    title: string;
    items: SearchResult[];
    href: string;
  }[];
  if (!live.length) return null;
  return (
    <div className="space-y-6">
      {live.map((b) => (
        <RankedRail
          key={b.key}
          title={b.title}
          icon="sparkle-star"
          items={b.items}
          ranked={false}
          lib={lib}
          href={b.href}
          seeAllLabel={seeAllLabel}
        />
      ))}
    </div>
  );
}

async function CuratedCard({
  u,
  locale,
  t,
  listId,
  saved,
  liked,
  mine,
  canReview,
  stats,
  items,
  className = "w-full",
}: {
  u: Universe;
  locale: Locale;
  t: T;
  /**
   * 🆕 **معرّفُ قائمتها المولَّدة وحالةُ حفظها** (D-347).
   *
   * **حلّا محلَّ `savedNames`** — ومعهما سقط النسخُ: كان الحفظُ هنا
   * `createListFromUniverse` **ينسخ المجموعةَ قائمةً جديدةً باسمك**،
   * والمطابقةُ بالاسم بلغتيه. **وذاك وُلد يومَ لم تكن «Top 250» قائمةً
   * أصلاً** (تُولَّد عند الضغط، بلا صفٍّ يُحفَظ) — **والسببُ مات في
   * D-328**، فصار لكلِّ مجموعةٍ صفٌّ ومعرّفٌ وصفحة.
   */
  listId?: string;
  saved?: boolean;
  /** 🆕 249 — «أأعجبتني؟» — القلبُ إعجابٌ والحفظُ إشارةٌ في الزاوية السفلى */
  liked?: boolean;
  /** 🆕 رأيي القائم في هذه القائمة (D-352) — يملأ ورقةَ النجمة */
  mine?: { rating: number; body: string | null; hasSpoiler: boolean } | null;
  /** **قوائمُ لوبز عامّةٌ وليست لأحدٍ منّا** — فالشرطُ الباقي: أن يكون لك حساب */
  canReview?: boolean;
  /** 🆕 أرقامُ قائمة لوبز المولَّدة (D-335) — غيابُها يعني قائمةً بلا
      رقمٍ بعد، **والصفرُ لا يُطبع** (D-219) */
  stats?: { saves: number; likes?: number; reviews?: number; rating: number | null } | null;
  /**
   * 🆕 **العدُّ الحقيقيُّ من القائمة المولَّدة** (البند ٢).
   *
   * **كان الرقمُ يُقرأ من الاسم**: `u.topLimit ?? 250` — **وعدٌ لا عدّ**.
   * **وعتبةُ العشرين ألف صوت** (D-323) أسقطت من الأنمي مئةً وعشرة،
   * **فصار العنوانُ يَعِد ما لا يجده من يفتح** — وهو حرفاً ما تمنعه
   * D-219 (رقمٌ يكذب أسوأُ من لا رقم) و D-216 (المقامُ من البسط نفسِه).
   * **وغيابُه يعيد رقمَ القاموس** — قبل الهجرة ١٠٧ (D-028).
   */
  items?: number;
  className?: string;
}) {
  const loc = locale === "en" ? ("en" as const) : ("ar" as const);
  /* مجموعات TOP 250: العدد ثابتٌ معلوم والملصقات من صفحة top_rated
     الأولى وحدها — جلبُ ٢٥٠ عملاً لبطاقةٍ تعرض أربعة ملصقات إسراف.
     وسائر المجموعات كما كانت: تُحلّ معرّفاتها ثم أربعة ملصقات */
  const award = u.award ? awardBySlug(u.award) : null;
  /* بطاقة الجائزة: العدّ من القاموس بلا شبكة، والملصقات من أحدث أربعة
     فائزين وحدهم — تثبيت الخمسة والثلاثين يقع عند الفتح لا هنا */
  const awardFour = u.award ? await awardWinners(u.award, 4).catch(() => []) : null;
  const topRows = u.top ? await topRatedRows(u.top, 8).catch(() => []) : null;
  /* 🆕 **وحدُّ البطاقة ثلاثةُ ملصقات** (D-388): قائمةٌ مكتوبةٌ بالأسماء
     تُحلّ باسمٍ باسم، **فحلُّ مئةٍ لأجل ثلاثِ صورٍ مئةُ نداء** — نفسُ
     حجّة `limit` في `awardWinners`. **والكاملةُ تُحلّ عند الفتح أو
     البناء.** */
  const ids =
    topRows || awardFour
      ? []
      : await resolveSetIds(u, u.titles || u.director ? 4 : undefined).catch(() => [] as number[]);
  const four = awardFour ?? (topRows ? topRows.slice(0, 4) : await moviesByIds(ids.slice(0, 4)).catch(() => []));
  /* ⚠️ **وعدُّ القائمة المكتوبة من قاموسها لا من المحلول** (D-388):
     البطاقةُ حلّت ثلاثةً فقط، **وعددُ القائمة مئة** — **والعدُّ الحقيقيُّ
     بعد التوليد من `curated_list_counts`** (١٠٧) كأخواتها. */
  const count =
    items ??
    (award
      ? awardWins(award).length
      : topRows
        ? (u.topLimit ?? 250)
        : u.titles
          ? u.titles.length
          : ids.length);
  const posters = four
    .map((m) => posterUrl(m.poster_path, "w185"))
    .filter(Boolean) as string[];

  /* **وصورةٌ واحدة للسلسلة؟ جُرّبت وسقطت — ويُقال بدل أن يُمحى** (D-206).
     كان الشرطُ `!award && !u.top` يعطي «عالم مارفل» و«حرب النجوم» غلافاً
     أفقياً واحداً. **وقرارُ أحمد بعد أن رآه: «الصورة الوحدة طلعت سيئة،
     خلّها كلها ٣ بوسترات».**

     **والسببُ الذي جعلها سيئةً مرئيٌّ في لقطته:** الغلافُ ١٦:٩ يُقصّ من
     ملصقٍ ٢:٣ **فيقع القصُّ على الوجه أو على الاسم** — «كابتن أمريكا»
     ظهر مقطوعَ العنوان، و«الرينغز ساغا» وجهاً مكبَّراً بلا سياق.
     **وملصقٌ صُمّم رأسياً لا يصير غلافاً بقصّه.** (والغلافُ الصحيح
     `backdrop_path` — وهو ما لا تحمله بطاقةُ المجموعة.)

     **فالإيقاعُ واحدٌ لكل البطاقات الآن**: ثلاثةُ ملصقاتٍ — وهو أيضاً ما
     يجعل صفَّ «القوائم» يُقرأ صفّاً واحداً لا صفَّين بإيقاعين. */

  return (
    <div className={`rounded-2xl border border-border bg-surface overflow-hidden ${className}`}>
      {/* 🆕 **الهيكلُ من `ListCardShell`** (D-383) — **بطاقةُ لوبز وبطاقةُ
          العضو صارتا شيئاً واحداً**: كان هذا الملفُّ يرسم السطرين
          والملصقاتِ بيده، **وبطاقةُ المجتمع ترسمهما بعمودٍ في الزاوية**،
          **فقُرئ صفُّ «القوائم» صفَّين بإيقاعين** (بلاغُ أحمد على لقطتين).
          **ولا شيءَ هنا سقط**: الرمزُ قبل الاسم، والنجمةُ والقلبُ في
          سطره، ووعدُ الترتيب ذيلاً للعدّ. */}
      <ListCardShell
        name={universeName(u, loc)}
        icon={
          <Icon
            name={award ? "star" : "sparkle-star"}
            size={14}
            className="text-accent shrink-0"
          />
        }
        /* 🆕 **النجمةُ ظاهرةٌ دائماً ورقمُها معها** (D-352/D-383) —
           **ومن لا حساب له يرى الرقمَ ساكناً** (D-217). */
        star={
          listId && canReview ? (
            <ListRateStar
              listId={listId}
              listName={universeName(u, loc)}
              rating={stats?.rating ?? null}
              mine={mine ?? null}
              locale={locale}
            />
          ) : (
            <span
              className="shrink-0 flex items-center gap-1 text-12 font-bold text-accent tabular-nums"
              dir="ltr"
            >
              <Icon name="star" size={15} />
              {/* T624 — الصفرُ لا يُطبع */}
              {stats?.rating ? num(stats.rating, locale) : null}
            </span>
          )
        }
        comments={
          <span
            className="shrink-0 flex items-center gap-1 text-12 text-muted tabular-nums"
            dir="ltr"
          >
            <Icon name="comment" size={15} className={(stats?.reviews ?? 0) > 0 ? "text-accent" : ""} />
            {(stats?.reviews ?? 0) > 0 ? compactNum(stats?.reviews ?? 0, locale) : null}
          </span>
        }
        /* ⚖️ 🆕 249 — **القلبُ إعجابٌ والحفظُ إشارةٌ في الزاوية السفلى** (أحمد ١٩ نوفمبر ٢٠٢٦، صورةُ card-B) —
           ينقض «القلبُ وحدَه — وسقط البوك‑مارك» (D-347) بكلمة صاحبه: القلبُ كان يحفظ فيضيفها إلى قوائمك. */
        heart={
          listId ? (
            <ListLikeHeart
              listId={listId}
              liked={liked}
              count={stats?.likes ?? 0}
              locale={locale}
            />
          ) : (
            <span
              className="shrink-0 flex items-center gap-1 text-12 text-muted tabular-nums"
              dir="ltr"
            >
              <Icon name="heart-filled" size={15} className="fill-current text-accent" />
              {/* **والصفرُ لا يُطبع** (D-219) */}
              {(stats?.likes ?? 0) > 0 && compactNum(stats?.likes ?? 0, locale)}
            </span>
          )
        }
        /* 🆕 T624 — «إضافة للمكتبة» رقاقةٌ تحت سطر العدد بدلَ إشارة الزاوية، و↗ آخرُ العلامات */
        add={listId ? <ListAddChip listId={listId} saved={saved} locale={locale} /> : null}
        share={listId ? <ListShareMark listId={listId} title={universeName(u, loc)} locale={locale} /> : null}
        ownerAvatar={
          <Avatar
            src={LOOPZ_PERSON.avatar_url}
            name={LOOPZ_PERSON.nickname}
            size={14}
            className="shrink-0"
          />
        }
        ownerName={LOOPZ_PERSON.nickname}
        countText={t.listCount(count)}
        extra={award ? ` · ${awardBody(award, loc)}` : u.storyOrder ? ` · ${t.listsStoryOrder}` : ""}
        posters={posters}
      />
    </div>
  );
}

/**
 * صفوف اكتشف — مقصورةً على الفلتر إن وُجد.
 *
 * الطلبات تُبنى على قدر الفلتر: جهة «أفلام» لا تطلب المسلسلات أصلاً،
 * والتصنيف يحوّل كل صفٍّ إلى نظيره المُصفّى. وصفّ الأنمي وصفّ «مقترح لك»
 * يظهران في السكون وحده: الأول تصنيفٌ قائم بذاته لا يُقصّ بتصنيفٍ آخر،
 * والثاني بُني على ذوق المستخدم لا على اختياره اللحظي.
 *
 * ومصدرُ الصفوف يتبدّل بحسب عمق الفلتر — وهذا جوهر التصميم هنا:
 *  - **بلا لغةٍ ولا حقبةٍ ولا تقييم** يبقى المصدر `/trending` الأسبوعي: هو
 *    الأصدق تحريرياً، يعرف ما يشاهده الناس هذا الأسبوع لا ما جمع أعلى
 *    متوسّطٍ منذ ١٩٩٤.
 *  - **مع أيٍّ منها** ننتقل إلى `/discover`: القوائم الجاهزة لا تقبل هذه
 *    المعاملات أصلاً، وتصفيتُها عندنا تُخرج صفّاً من عملين لأن الرائج
 *    عشرون عملاً لا أكثر. نخسر جِدّة الترتيب ونكسب أن يصل من طلب «تركي
 *    ٢٠٢٠ فأعلى» إلى تركيٍّ ٢٠٢٠ فأعلى — وهو ما طلبه.
 */
/**
 * سلسلةُ الفلتر الحاليّة — تُحمل إلى صفحة القسم كي لا تُلغى تصفيةُ القارئ.
 *
 * **وتُبنى من `browseHref` لا بيدنا** (D-174: بانٍ واحد للرابط): محورٌ
 * جديد غداً يصل من نفسه، **ولو عُدّدت المحاور هنا لصار موضعاً رابعاً
 * يُنسى تحديثُه**.
 */
function filterQs(b: BrowseQuery): string {
  const href = browseHref({
    g: b.genre?.slug ?? null,
    lang: b.lang?.code ?? null,
    co: b.country?.code ?? null,
    p: b.provider,
    era: b.era?.slug ?? null,
    rate: b.rate,
    tag: b.tag?.slug ?? null,
    award: b.award,
    st: b.status?.slug ?? null,
    se: b.season?.slug ?? null,
    std: b.studio?.slug ?? null,
    len: b.length?.slug ?? null,
    cmp: b.companies.map((x) => x.slug).join(",") || null,
    net: b.networks.map((x) => x.slug).join(",") || null,
  });
  const i = href.indexOf("?");
  return i === -1 ? "" : href.slice(i + 1);
}

/**
 * **والنافذةُ تُحمل إلى صفحة القسم مع الفلتر** — وإلا كذب العنوانُ الذي
 * ضُغط: من فتح «أفضل ١٠ أفلام على الإطلاق» يتوقّع الجردَ نفسَه موسَّعاً،
 * **لا أسبوعاً بعنوانٍ ثانٍ** (نفسُ وعدِ D-198، ونفسُ ثمنِ نقضه).
 */
function winQs(qs: string, w: RailWin): string {
  if (w === "week") return qs;
  const p = new URLSearchParams(qs);
  p.set("w", w);
  return p.toString();
}

/**
 * **هل يطابق هذا الصفُّ الفلتر — بحقول الصفّ وحدها، بلا نداء؟** (D-197،
 * قرارُ أحمد: «يطيعان الفلتر، وإن فرغا يُخفيان».)
 *
 * **ولماذا محلّياً لا بـ`/discover`:** الصفّان الشخصيّان لا يُبنيان من
 * استعلام — بِركةُ «مقترح لك» ثلاثمئة عملٍ مشتقّةٍ من مكتبتك، و«من
 * فنّانيك» أعمالُ من تتابعه. **فلا استعلامَ نُمرّر إليه المحاور**، والحكمُ
 * يقع على الصفوف التي بين يديك.
 *
 * **وثلاثةُ محاورٍ لا يستطيعها الصفُّ ولا نتظاهر بها:** الموضوع (كلمةٌ
 * مفتاحية لا تأتي في نتائج القوائم) والجائزة والاستوديو والموسم والحالة.
 * **فمتى اختير أحدها غاب الصفّان كما كانا يغيبان** — وعرضُ صفٍّ «مُصفّى
 * بالموضوع» وهو غيرُ مصفّى **كذبٌ أسوأ من الغياب** (D-141).
 */


/* **حارسُ الرفوف انتقل إلى `topChart.ts`** (D-194): `looksAnime` كانت
   تسكن هنا، **ونظيرتُها للغة لم تكن موجودةً هنا إطلاقاً** — فكان الكوريّ
   والهنديّ يعبران كلَّ رفٍّ جاهزٍ في هذه الصفحة. صارا `railGuard` واحداً
   إلى جانب `RAIL_MUTED_LANGS` و`filterRail`: **ملفٌّ واحد يعرف ما يغادر
   رفّاً.** (والدرسُ درسُ D-175 نفسه، مرّةً ثانية.) */

async function CuratedRails({
  locale,
  t,
  browse,
  rails,
  region,
  myRows = [],
  hidden = new Set<string>(),
}: {
  locale: Locale;
  t: T;
  browse: BrowseQuery;
  /** نوافذ صفوف «أفضل ١٠» — أسبوع/شهر/سنة لكل صفٍّ (D-099) */
  rails: { m: RailWin; s: RailWin; a: RailWin; am: RailWin };
  /** بلد المشاهدة — يُقاس عليه فلتر المنصّات */
  region: string;
  /** 🆕 صفوفُك الخاصة (D-338) — تمرّ إلى `PersonalRails` */
  myRows?: MyRow[];
  /** 🆕 **مفاتيحُ الصفوف المطفأة** (D-826) — **تُقرأ مرّةً في الصفحة** */
  hidden?: Set<string>;
}) {
  const { type, genre, lang, country, provider, era, rate, tag, status, active } = browse;
  /* ===== فلتر الجائزة (طلب أحمد 9 Aug) =====
     اختيار جائزةٍ سؤالٌ مغلق لا تصفّح: «من فاز بالسعفة؟» — فالصفحة تصير
     صفّاً واحداً بالفائزين، الأحدث أولاً، بلا أرقام (الترتيب زمنيّ لا
     تفضيليّ). وبقية الصفوف تصمت: خلطُ الفائزين برائج الأسبوع يُفقد
     الجواب معناه. */
  if (browse.award) {
    const award = awardBySlug(browse.award);
    const rows = award ? await awardWinners(browse.award).catch(() => []) : [];
    return (
      <div className="space-y-6">
        {rows.length > 0 ? (
          <RankedRail
            title={award ? universeAwardTitle(award, locale) : ""}
            icon="star"
            items={rows}
            ranked={false}
            /* الوصف من البيانات لا من ثابتٍ مكتوب: القائمة تمتدّ فيتبعها */
            note={t.awardRailNote(
              String(rows.length),
              String(Math.min(...rows.map((r) => r.awarded))),
            )}
          />
        ) : (
          <p className="text-center text-muted py-20">{t.browseEmpty}</p>
        )}
      </div>
    );
  }

  const wantMovies = type !== "tv";
  const wantSeries = type !== "movie";

  /**
   * **ما يتابعه القارئ — قراءةٌ واحدة لكل الرفوف** (D-205).
   *
   * زرُّ «+» على كل ملصقٍ يحتاج أن يعرف حالتَه، **ولو سأل كلُّ ملصقٍ عن
   * نفسه لصارت رسمةُ اكتشف مئةَ استعلام**. و`getFollows` مغلَّفةٌ بـ`cache`
   * فالنداءُ واحدٌ للطلب كلِّه ولو استُدعي من ثلاثة رفوف.
   * **وسقوطُها لا يُسقط الزرّ**: مجموعةٌ فارغة تعني «لم يُضَف بعد»،
   * وأوّلُ لمسٍ يُصلح الحقيقة (`upsert` لا `insert`).
   */
  /* ⚖️ **`following` وحدَها لم تعد تكفي** (D-322): كانت تجيب سؤالاً
     واحداً («هل هو عندك؟») لأن الزرَّ لم يكن يسأل غيرَه — **والخيطُ يسأل
     أربعة**: عندك · انتهيتَ · أين أنت منه · أموقوفٌ هو. **فصار المصدرُ
     `getLibState` واحداً للأسئلة الأربعة** (D-145: أربعُ مجموعاتٍ تُمرَّر
     جنباً إلى جنبٍ هي كيف يفترق اثنان منها يوماً). */
  /* **`needsDiscover` غادر هذه الصفحة إلى `sections.ts` (D-199):** هو
     السؤالُ «هل يتجاوز الفلترُ ما تقدر عليه قوائمُ TMDB الجاهزة؟»، وقد
     صار جوابُه داخلَ بناءِ القسم حيث يُستعمل — **لا هنا حيث كان يُحسب
     ثم يُمرَّر إلى فرعٍ يقرّر**. والدالّةُ باقيةٌ في `browse.ts` لأنها
     تُقرأ هناك، ولا مستدعيَ لها في هذا الملفّ بعد اليوم. */

  /* «القادم» نمطٌ لا مدى: ما لم يصدر لا أصوات له، فصفّا «أفضل ١٠»
     يكذبان أو يفرغان — يسقطان، ويحمل صفُّ العدّ التنازلي وحده النتيجة
     مرتّبةً بتاريخ الصدور وبلا عتبة تقييم (upcomingByFilter يفعل ذلك
     أصلاً). ونافذة الترتيب تفقد معناها في المستقبل فتُتجاهل بصمت. */
  const upcoming = era?.upcoming === true;
  /* مدى الحقبة محسوباً: «القادم» = اليوم حتى بعد ستة أشهر، يتحرّك مع اليوم */
  const eraR = eraRange(era);

  /* الوسمُ كلمةٌ إنجليزية تُحلّ إلى معرّفها عند الطلب لا رقمٌ مكتوب
     (انظر `BROWSE_TAGS`) — وما تعذّر حلُّه يسقط وحده بدل أن يُفرغ الصفحة */
  const tagId = tag ? await keywordId(tag.q) : null;

  /* الفلتر بلا تصنيف — لكل جهةٍ معرّفاتها فيُضاف عند الطلب */
  const base: DiscoverFilter = {
    lang: lang?.code ?? null,
    country: country?.code ?? null,
    provider,
    watchRegion: region,
    from: eraR.from,
    to: eraR.to,
    minRate: rate,
    keywords: tagId ? [tagId] : undefined,
    /* الحالةُ محورُ المسلسلات (D-196) — و`discoverParams` يُسقطها في
       الأفلام من نفسه، فلا شرطَ هنا ولا تعريفان للقاعدة */
    status: status?.code ?? null,
    /* 🆕 T934 — الاستوديوهات والأعمالُ الأصليّة بمعرّفاتها المقيسة؛ والشبكةُ يحرسها `discoverParams` للمسلسلات وحدَها */
    companies: browse.companies.length ? companyIdsOf(browse.companies) : undefined,
    networks: browse.networks.length ? companyIdsOf(browse.networks) : undefined,
    /* D-1551 — طولُ العمل (مواسم/حلقات) يُصفّى بعد `/discover` */
    length: lengthSpecFor(browse, false),
  };

  /* أعلى ١٠ حسب نافذة الصفّ (D-099 ثم D-445) — انظر تعليقَي
     `winRangeOf`/`topFor` التاريخيّين في نسخ ما قبل D-515 للتفصيل */
  const todayStr = new Date().toISOString().slice(0, 10);
  const back30 = new Date();
  back30.setUTCDate(back30.getUTCDate() - 30);
  const monthFrom = back30.toISOString().slice(0, 10);
  const winRangeOf = (w: RailWin) =>
    w === "month" ? { from: monthFrom, to: todayStr } : null;
  const topFor = (mt: "movie" | "tv", genreIds: number[] | undefined, w: RailWin) =>
    buildSection(
      "top-ten",
      { media: mt, base, genreIds, active, win: w, winRange: winRangeOf(w) },
      10,
    );

  const unmute = !!browse.lang || !!browse.country;
  /** يُحمل إلى صفحات الأقسام مع عناوينها (D-198) */
  const qs = filterQs(browse);
  const today = todayStr;

  /* ===== 🆕 D-515: المواعيدُ تُنشأ مرّةً — وتفترق طريقتا انتظارها =====

     النداءاتُ الثمانية أدناه هي أعضاءُ `Promise.all` القديمة **حرفاً
     حرفاً** (بحُرّاسها: railGuard على أفواه «أفضل ١٠» — D-170/D-175،
     و`attachImdbRatings` لا `withImdbRatings` للشعبيّة والسينما لأن
     ترتيبَهما معناهما، والأنمي لا يدخل من بابٍ خلفيّ — D-194/D-202).
     **قِيس على المنشور قبل التغيير** (١٧ عيّنة دافئة + ٦ باردة):
     القشرةُ تصل مع أوّل بايت، **وكلُّ الرفوف تُبثّ في لحظةٍ واحدة هي
     لحظةُ أبطئها** — «الأكثر شعبية» وسيطُها 401م.ث دافئةً و1220 باردةً
     تحكم في رفوفٍ جاهزةٍ منذ 30م.ث. فالحاجزُ هو العطل، لا النداءات. */
  const pTopMovies: Promise<SearchResult[]> =
    wantMovies && !upcoming
      ? topFor("movie", genre?.movie, rails.m)
          .then((rows) => railGuard(rows, { unmute }))
          .then(withImdbRatings)
          .catch(() => [] as SearchResult[])
      : Promise.resolve([] as SearchResult[]);
  const pTopSeries: Promise<SearchResult[]> =
    wantSeries && !upcoming
      ? topFor("tv", genre?.tv, rails.s)
          .then((rows) => railGuard(rows, { unmute }))
          .then(withImdbRatings)
          .catch(() => [] as SearchResult[])
      : Promise.resolve([] as SearchResult[]);
  /* «الأكثر شعبية» (D-195/D-202) — حاجزان ومزجٌ بالخالد وقرعةٌ للصفّ،
     كلُّه في `buildSection` (D-198/D-199)، والإلحاقُ بلا إعادة ترتيبٍ
     لأن عنوانَه الشعبيةُ لا الجودة (درسُ D-202 المقيس) */
  const pPopular: Promise<SearchResult[]> = buildSection(
    "most-popular",
    {
      media: wantMovies ? "movie" : "tv",
      base,
      genreIds: wantMovies ? genre?.movie : genre?.tv,
      active,
      sample: true,
      locale,
    },
    20,
  ).then(attachImdbRatings);
  /* «في السينما» بتقييم IMDb بلا إعادة ترتيب — ترتيبُ دور العرض توقيتٌ
     لا جودة، والأنمي حُرس في `buildSection` (طلب أحمد ١٢ أغسطس) */
  const pCinemas: Promise<{ region: string; results: SearchResult[] } | null> =
    wantMovies
      ? Promise.all([
          buildSection("in-cinemas", { media: "movie", base, genreIds: genre?.movie, active }, 20),
          nowPlayingMovies().catch(() => null),
        ])
          .then(async ([results, c]) =>
            results.length && c
              ? { region: c.region, results: await attachImdbRatings(results) }
              : null,
          )
          .catch(() => null)
      : Promise.resolve(null);
  /* «القادم» من السجلّ (D-199) — ما يفتحه العنوانُ هو ما يعرضه الصفّ */
  const pSoonMovies: Promise<SearchResult[]> = wantMovies
    ? buildSection("upcoming", { media: "movie", base, genreIds: genre?.movie, active }, 20)
    : Promise.resolve([] as SearchResult[]);
  const pSoonSeries: Promise<SearchResult[]> = wantSeries
    ? buildSection("upcoming", { media: "tv", base, genreIds: genre?.tv, active }, 20)
    : Promise.resolve([] as SearchResult[]);
  /* «أفضل ٢٥ هذي السنة» (D-420) — البِركةُ من TMDB والحكمُ من IMDb،
     وتاريخُ المصادر كاملاً في `src/lib/discoverRails.ts` (D-955) */
  const pTop25Movies: Promise<SearchResult[]> = wantMovies
    ? bestOfYear("movie", locale, base, genre?.movie).catch(() => [] as SearchResult[])
    : Promise.resolve([] as SearchResult[]);
  const pTop25Series: Promise<SearchResult[]> = wantSeries
    ? bestOfYear("tv", locale, base, genre?.tv).catch(() => [] as SearchResult[])
    : Promise.resolve([] as SearchResult[]);

  const promises: CuratedPromises = {
    topMovies: pTopMovies,
    topSeries: pTopSeries,
    popular: pPopular,
    cinemas: pCinemas,
    soonMovies: pSoonMovies,
    soonSeries: pSoonSeries,
    top25Movies: pTop25Movies,
    top25Series: pTop25Series,
  };
  const ctx: CuratedCtx = { locale, t, browse, eraR, qs, rails, today, unmute, wantMovies, wantSeries };

  /* الصفّان الشخصيّان — Suspense مستقلّ منذ م٧/D-071، بشرطَي D-197 */
  /* ⚖️ **وصفُّ السينما يسبق صفَّ الفنّانين** (D-735، حكمُه: «في السينما خلّها قبل
     الفنانين») — باقٍ، وطريقتُه تبدّلت في D-1283 أدناه (شطران لا فتحة). */
  /* ⚖️ 🆕 D-1283 — **الشخصيُّ شطران حول «السينما» و«الأكثر شهرة»** (ترتيبُ أحمد، ٥ أكتوبر:
     اخترناه لك · [السينما] · الأكثر شهرة · Row 1–3 · ثمّ الباقي) — **نقضٌ لفتحة D-735**:
     الفتحةُ كانت ترهن صفَّ السينما ببِركة المقترحات (أبطأُ طلبٍ في الصفحة)، ولو حملت
     «الأكثر شهرة» أيضاً لتأخّر أوّلُ صفٍّ عامّ. **والشطرُ لا يضاعف النداءات**: الرأسُ يجلب
     البِركةَ وحدَها والذيلُ يجلب «من فنّانيك» وحدَه — لا نداءَ مشتركٌ بينهما إلّا
     `getLibState` وهي مغلَّفةٌ بـ`cache`.
     ⚠️ **وهيكلُ الذيل لمن عنده صفوفٌ فقط**: هيكلٌ يظهر ثمّ يذوب إلى لا شيء قفزة (D-515). */
  const personal = (part: "head" | "artists" | "tail") =>
    (!active || localAxesOnly(browse)) ? (
      <Suspense fallback={part === "head" || (part === "tail" && myRows.length > 0) ? <RailSkeleton count={6} /> : null}>
        {/* الجهة تُمرَّر: التبويب وعدٌ، والصفّ الذي لا يعرف تبويبه يخلفه */}
        <PersonalRails part={part} locale={locale} t={t} type={type} browse={active ? browse : undefined} myRows={myRows} tab={type === "tv" ? "shows" : "movies"} region={region} hidden={hidden} />
      </Suspense>
    ) : null;

  if (active) {
    /* ===== الفلترُ مفعَّل: الحاجزُ القديم كما هو حرفاً (D-515) =====
       مع الفلتر تكثر الرفوفُ الفارغة، وهيكلٌ يظهر ثم ينهار إلى لا شيء
       قفزةٌ بصريّة — فيبقى سلوكُ «تصل كلُّها معاً» الذي يعرفه المستخدم،
       ورسالةُ الفراغ تُحسب من الكلّ كما كانت. والفلترُ يُقاس أصلاً
       بمفتاح Suspense الصفحة (`browseKey`) فهيكلُه ظاهرٌ من أوّل لمسة. */
    const lib = { locale, state: await getLibState() };
    const [topMovies, topSeries, popular, cinemas, soonMovies, soonSeries, top25Movies, top25Series] =
      await Promise.all([
        promises.topMovies,
        promises.topSeries,
        promises.popular,
        promises.cinemas,
        promises.soonMovies,
        promises.soonSeries,
        promises.top25Movies,
        promises.top25Series,
      ]);
    const inCinemas = computeInCinemas(cinemas, ctx);
    const soon = buildSoonItems(soonMovies, soonSeries, ctx);
    const empty =
      topMovies.length === 0 &&
      topSeries.length === 0 &&
      soon.length === 0 &&
      top25Movies.length === 0 &&
      top25Series.length === 0 &&
      popular.length === 0 &&
      !inCinemas?.results.length;

    return (
      <div className="space-y-6">
        {personal("head")}
        {!railOff(hidden, "cinemas") && <CinemasView inCinemas={inCinemas} lib={lib} ctx={ctx} />}
        {personal("artists")}
        {!railOff(hidden, "popular") && <PopularView popular={popular} lib={lib} ctx={ctx} />}
        {personal("tail")}
        {!railOff(hidden, "top10") && <TopTenView mt="movie" rows={topMovies} lib={lib} ctx={ctx} />}
        {!railOff(hidden, "top10") && <TopTenView mt="tv" rows={topSeries} lib={lib} ctx={ctx} />}
        {!railOff(hidden, "top50") && <Top25View mt="movie" rows={top25Movies} lib={lib} ctx={ctx} />}
        {!railOff(hidden, "top50") && <Top25View mt="tv" rows={top25Series} lib={lib} ctx={ctx} />}
        {!railOff(hidden, "soon") && <SoonView soon={soon} ctx={ctx} />}
        {empty && (
          <p className="text-center text-muted py-20">{t.browseEmpty}</p>
        )}
      </div>
    );
  }

  /* ===== 🆕 D-515: بلا فلترٍ — كلُّ رفٍّ يُبثّ لحظةَ جاهزيّته =====
     نفسُ المواعيد أعلاه، ونفسُ المشاهد (`*View` — مصدرُ ترميزٍ واحد
     للفرعين)، والذي تغيّر موضعُ `await` وحدَه: من حاجزٍ واحدٍ يحكمه
     أبطأُ upstream إلى Suspense لكلِّ رفّ — فـ«أفضل ١٠» الجاهز في
     ~30م.ث لا ينتظر «الأكثر شعبية» (~400م.ث دافئةً و~1.2ث باردةً).
     والصفحةُ غيرُ المُصفّاة رفوفُها ممتلئةٌ دائماً عمليّاً، فهيكلُ
     كلِّ رفٍّ يُستبدل بمحتواه لا يذوب إلى فراغ. ورسالةُ «لا شيء»
     (النادرة هنا) يحملها ذيلٌ يبثّ وحده حين تفرغ الرفوفُ كلُّها —
     **بلا نداءٍ ثانٍ: يعيد انتظارَ المواعيد نفسِها.** */
  return (
    <div className="space-y-6">
      {personal("head")}
      {wantMovies && !railOff(hidden, "cinemas") && (
        /* 🆕 T512 — «في السينما» بحالتيه وقراءة الصالات الأسبوعيّة، **القسمُ نفسُه الذي في الرئيسيّة** والاسمُ تحت الملصق
           كسائر صفوف «اكتشف». **وتحت الفلتر يغيب كما كان** (`buildSection` يعيد صفراً، D-075): القائمةُ لا تُصفّى بتصنيف TMDB */
        <Suspense fallback={<RailSkeleton count={6} />}>
          <CinemaSection place="discover" locale={ctx.locale} t={ctx.t} />
        </Suspense>
      )}
      {personal("artists")}
      {!railOff(hidden, "popular") && (
        <Suspense fallback={<RailSkeleton count={6} />}>
          <PopularRail promises={promises} ctx={ctx} />
        </Suspense>
      )}
      {personal("tail")}
      {wantMovies && !railOff(hidden, "top10") && (
        <Suspense fallback={<RailSkeleton count={6} />}>
          <TopTenRail mt="movie" promises={promises} ctx={ctx} />
        </Suspense>
      )}
      {wantSeries && !railOff(hidden, "top10") && (
        <Suspense fallback={<RailSkeleton count={6} />}>
          <TopTenRail mt="tv" promises={promises} ctx={ctx} />
        </Suspense>
      )}
      {wantMovies && !railOff(hidden, "top50") && (
        <Suspense fallback={<RailSkeleton count={6} />}>
          <Top25Rail mt="movie" promises={promises} ctx={ctx} />
        </Suspense>
      )}
      {wantSeries && !railOff(hidden, "top50") && (
        <Suspense fallback={<RailSkeleton count={6} />}>
          <Top25Rail mt="tv" promises={promises} ctx={ctx} />
        </Suspense>
      )}
      {!railOff(hidden, "soon") && (
        <Suspense fallback={<RailSkeleton count={6} />}>
          <SoonRail promises={promises} ctx={ctx} />
        </Suspense>
      )}
      <Suspense fallback={null}>
        <CuratedEmptyNotice promises={promises} ctx={ctx} />
      </Suspense>
    </div>
  );
}

/* ================= 🆕 D-515 — عُدّةُ رفوف اكتشف المبثوثة =================
   المشاهدُ (`*View`) مصدرُ الترميز الوحيدُ لفرعَي الانتظار، والمنتظِرون
   (`*Rail`) يغلّفونها بانتظار موعدِ رفِّهم وحده. لا نداءَ يُنشأ هنا —
   المواعيدُ تُنشأ مرّةً في `CuratedRails` وتُمرَّر. */

/** مواعيدُ الرفوف الثمانية — تُنشأ مرّةً وتُستهلك من فرعَي الانتظار */
type CuratedPromises = {
  topMovies: Promise<SearchResult[]>;
  topSeries: Promise<SearchResult[]>;
  popular: Promise<SearchResult[]>;
  cinemas: Promise<{ region: string; results: SearchResult[] } | null>;
  soonMovies: Promise<SearchResult[]>;
  soonSeries: Promise<SearchResult[]>;
  top25Movies: Promise<SearchResult[]>;
  top25Series: Promise<SearchResult[]>;
};

/** سياقُ الرسم المشترك — يُحسب مرّةً في الصفحة ويُمرَّر كما هو */
type CuratedCtx = {
  locale: Locale;
  t: T;
  browse: BrowseQuery;
  eraR: ReturnType<typeof eraRange>;
  qs: string;
  rails: { m: RailWin; s: RailWin; a: RailWin; am: RailWin };
  today: string;
  unmute: boolean;
  wantMovies: boolean;
  wantSeries: boolean;
};

type LibCtx = { locale: Locale; state: Awaited<ReturnType<typeof getLibState>> };

/* «في السينما» لا يقبل من TMDB تصنيفاً ولا لغةً ولا تقييماً — يقبل
   المنطقة وحدها. فيُصفّى على النتائج نفسها: أرخص من طلبٍ ثانٍ. والحقبة
   تُطبَّق وإن كانت تُفرغه غالباً — صفٌّ فارغ أصدق من صفٍّ يتجاهل ما
   اختير. ويسقط كلُّه عند اختيار منصّةٍ أو وسم: الصفُّ عن دور العرض،
   وما لا يُصفّى بما اختير يكذب على الفلتر. */
function computeInCinemas(
  cinemas: { region: string; results: SearchResult[] } | null,
  ctx: CuratedCtx,
): { region: string; results: SearchResult[] } | null {
  const { browse, eraR } = ctx;
  const { genre, lang, country, rate, era, provider, tag, active } = browse;
  const fitsCinema = (r: SearchResult) => {
    if (genre && !(r.genre_ids ?? []).some((id) => genre.movie.includes(id))) return false;
    if (lang && r.original_language !== lang.code) return false;
    if (country && !(r.origin_country ?? []).includes(country.code)) return false;
    if (rate && r.vote_average < rate) return false;
    if (era) {
      const d = dateOf(r);
      // المدى المحسوب لا الخام: «القادم» يُفرغ صفّ دور العرض بحقّ
      if (d && eraR.from && d < eraR.from) return false;
      if (d && eraR.to && d > eraR.to) return false;
    }
    return true;
  };
  return provider || tag
    ? null
    : cinemas && active
      ? { region: cinemas.region, results: cinemas.results.filter(fitsCinema) }
      : cinemas;
}

/* القادم فقط في صفّ العدّ التنازلي — ما صدر أمس ليس «قادماً».
   **والأنمي يغادره كذلك بحارسٍ واحدٍ على الفم المشترك** (درسُ D-175). */
function buildSoonItems(
  soonMovies: SearchResult[],
  soonSeries: SearchResult[],
  ctx: CuratedCtx,
): CountdownItem[] {
  const { t, today, unmute } = ctx;
  return railGuard([...soonMovies, ...soonSeries], { unmute })
    .filter((r) => r.media_type === "tv" || r.media_type === "movie")
    .filter((r) => dateOf(r) >= today)
    .sort((a, b) => dateOf(a).localeCompare(dateOf(b)))
    .slice(0, 20)
    .map((r) => ({
      key: `${r.media_type}-${r.id}`,
      href: `/${r.media_type === "tv" ? "show" : "movie"}/${r.id}`,
      title: titleOf(r),
      poster: posterUrl(r.poster_path, "w342"),
      date: dateOf(r),
      badge: r.media_type === "tv" ? t.typeSeries : t.typeMovie,
    }));
}

function CinemasView({
  inCinemas,
  lib,
  ctx,
}: {
  inCinemas: { region: string; results: SearchResult[] } | null;
  lib: LibCtx;
  ctx: CuratedCtx;
}) {
  const { t, qs, locale } = ctx;
  if (!inCinemas || inCinemas.results.length === 0) return null;
  return (
    <RankedRail
      title={t.inCinemas}
      lib={lib}
      icon="film"
      items={inCinemas.results}
      href={sectionHref("in-cinemas", "movie", qs)}
      seeAllLabel={t.seeAll}
      /* اسم البلد من `region.ts` لا من خريطةٍ محلية — «MA» لمن اختار المغرب */
      note={t.inCinemasRegion(regionName(inCinemas.region, locale === "en" ? "en" : "ar"))}
      ranked={false}
    />
  );
}

/* «الأكثر شعبية» بعد دور العرض وقبل «أفضل ١٠» (ترتيبُ مواصفة أحمد) —
   غيرُ مرقَّم: الترتيبُ شعبيةٌ لا حكمٌ بالجودة */
function PopularView({
  popular,
  lib,
  ctx,
}: {
  popular: SearchResult[];
  lib: LibCtx;
  ctx: CuratedCtx;
}) {
  const { t, qs, wantMovies } = ctx;
  if (popular.length === 0) return null;
  return (
    <RankedRail
      title={wantMovies ? t.mostPopularMovies : t.mostPopularSeries}
      lib={lib}
      icon="trending"
      items={popular}
      href={sectionHref("most-popular", wantMovies ? "movie" : "tv", qs)}
      seeAllLabel={t.seeAll}
      ranked={false}
    />
  );
}

/* «أفضل ١٠» — النافذةُ ثبتت على الأسبوع (D-504، نقضُ D-445) والعنوانُ
   يقولها؛ تاريخُ الرقائق والمبدّلات في نسخ ما قبل D-515 */
function TopTenView({
  mt,
  rows,
  lib,
  ctx,
}: {
  mt: "movie" | "tv";
  rows: SearchResult[];
  lib: LibCtx;
  ctx: CuratedCtx;
}) {
  const { t, qs, rails } = ctx;
  if (rows.length === 0) return null;
  return (
    <RankedRail
      title={t.top10Win(mt === "movie" ? t.top10Movies : t.top10Series, "week")}
      lib={lib}
      icon={mt === "movie" ? "film" : "tv"}
      items={rows}
      href={sectionHref("top-ten", mt, winQs(qs, mt === "movie" ? rails.m : rails.s))}
      /* 🔴 🆕 **و«الكل» كان غائباً والبابُ محسوبٌ** (D-827، لقطةُ أحمد):
         `PosterRail` ترسم الرابطَ بشرط `href && seeAllLabel` — **فكان
         `sectionHref` يُحسب في كلِّ رسمةٍ ثمّ يُرمى**، **وصفٌّ بلا باب
         يقول إنّ ما تراه هو كلُّ ما هناك** (D-198 بنصّها)، **وصفحةُ
         القسم تعرض ستّين لا عشرة.** */
      seeAllLabel={t.seeAll}
    />
  );
}

/* ذيل «أفضل ٢٥ هذي السنة» — مرجعٌ في الحالة غير المُصفّاة (D-420) */
function Top25View({
  mt,
  rows,
  lib,
  ctx,
}: {
  mt: "movie" | "tv";
  rows: SearchResult[];
  lib: LibCtx;
  ctx: CuratedCtx;
}) {
  const { t } = ctx;
  if (rows.length === 0) return null;
  return (
    <RankedRail
      title={mt === "movie" ? t.top50Movies : t.top50Series}
      icon={mt === "movie" ? "film" : "tv"}
      items={rows}
      lib={lib}
      /* 🔴 **ولا «الكل» له — وهذا امتناعٌ مقصودٌ لا سهو** (D-827):
         **بُني له قسمٌ من مصدره نفسِه ثمّ قِيس فرُفض**: **الصفحةُ تعود
         بأحدَ عشرَ صفّاً والرفُّ باثنين وعشرين، ثابتاً في ثلاث
         قراءات** — **وبابٌ يَعِد بـ«الكل» ويعطي نصفَه أسوأُ من غيابه**
         (D-217/D-198 معاً).
         🔑 **والعلّةُ لم تُعزل بعد**: **`rankByImdb` تُسقط ما لا تقييمَ
         له** (D-323: من لم يبلغ الحاجزَ يسقط ولو فرغ الرفّ)، **وإثراءُ
         التقييمات يختلف بين مسارَي الطلب لسببٍ لم أثبته** — **ولا
         يُشحن بابٌ على فرضيّة.**
         ⬜ **والقسمُ باقٍ مصدراً للرفّ** (`top-25` في `sections.ts`):
         **ذاك مكسبٌ قائمٌ بذاته** — مصدرٌ واحدٌ بدل مصدرٍ في صفحة —
         **والبابُ يُفتح يومَ يصدق.** */
    />
  );
}

/* «قريباً» آخرَ الصفحة (D-420): ما لم يصدر ليس جواباً عن «ماذا أشاهد
   الآن؟» — فيُذيَّل به التصفّحُ ولا يقطعه */
function SoonView({ soon, ctx }: { soon: CountdownItem[]; ctx: CuratedCtx }) {
  const { t, locale, qs, wantMovies } = ctx;
  if (soon.length === 0) return null;
  return (
    <CountdownRail
      title={t.comingSoon}
      icon="calendar"
      items={soon}
      locale={locale}
      href={sectionHref("upcoming", wantMovies ? "movie" : "tv", qs)}
      seeAllLabel={t.seeAll}
    />
  );
}

/* ===== المنتظِرون: كلٌّ ينتظر موعدَ رفِّه (وحالةَ المكتبة المخبّأة) =====
   `getLibState` مغلَّفةٌ بـ`cache` فهي رحلةٌ واحدةٌ مهما تنازعها الرفوف */

async function PopularRail({ promises, ctx }: { promises: CuratedPromises; ctx: CuratedCtx }) {
  const [popular, state] = await Promise.all([promises.popular, getLibState()]);
  return <PopularView popular={popular} lib={{ locale: ctx.locale, state }} ctx={ctx} />;
}

async function TopTenRail({ mt, promises, ctx }: { mt: "movie" | "tv"; promises: CuratedPromises; ctx: CuratedCtx }) {
  const [rows, state] = await Promise.all([
    mt === "movie" ? promises.topMovies : promises.topSeries,
    getLibState(),
  ]);
  return <TopTenView mt={mt} rows={rows} lib={{ locale: ctx.locale, state }} ctx={ctx} />;
}

async function Top25Rail({ mt, promises, ctx }: { mt: "movie" | "tv"; promises: CuratedPromises; ctx: CuratedCtx }) {
  const [rows, state] = await Promise.all([
    mt === "movie" ? promises.top25Movies : promises.top25Series,
    getLibState(),
  ]);
  return <Top25View mt={mt} rows={rows} lib={{ locale: ctx.locale, state }} ctx={ctx} />;
}

async function SoonRail({ promises, ctx }: { promises: CuratedPromises; ctx: CuratedCtx }) {
  const [m, s] = await Promise.all([promises.soonMovies, promises.soonSeries]);
  return <SoonView soon={buildSoonItems(m, s, ctx)} ctx={ctx} />;
}

/* رسالةُ «لا شيء» حين تفرغ الرفوفُ كلُّها — تنتظر المواعيدَ نفسَها فلا
   نداءَ ثانٍ، وتبثّ آخرَ ما تبثّ لأنها بطبيعتها تعرف بعد الجميع */
async function CuratedEmptyNotice({ promises, ctx }: { promises: CuratedPromises; ctx: CuratedCtx }) {
  const [topMovies, topSeries, popular, cinemas, soonMovies, soonSeries, top25Movies, top25Series] =
    await Promise.all([
      promises.topMovies,
      promises.topSeries,
      promises.popular,
      promises.cinemas,
      promises.soonMovies,
      promises.soonSeries,
      promises.top25Movies,
      promises.top25Series,
    ]);
  const inCinemas = computeInCinemas(cinemas, ctx);
  const soon = buildSoonItems(soonMovies, soonSeries, ctx);
  const empty =
    topMovies.length === 0 &&
    topSeries.length === 0 &&
    soon.length === 0 &&
    top25Movies.length === 0 &&
    top25Series.length === 0 &&
    popular.length === 0 &&
    !inCinemas?.results.length;
  if (!empty) return null;
  return <p className="text-center text-muted py-20">{ctx.t.newsEmpty}</p>;
}

/**
 * الصفّان الشخصيّان — «مقترح لك» و«من فنّانيك» (م٧/D-071).
 *
 * مكوّن خادمٍ مستقلٌّ خلف Suspense خاصّ: هذان أثقل ما في اكتشف (بِركة
 * الثلاثمئة D-064 + with_people) وأكثره خصوصيةً فأقلّه استفادةً من خبيئة
 * fetch المشتركة — ففُصلا عن المسار الحرج بدل أن يرهنا رسم الصفحة كلّها.
 */
/**
 * تبويب الأنمي — ستّة صفوف (D-169، طلب أحمد).
 *
 * **الجديد فيه ليس التبويب بل جهةُ الأفلام:** «أفضل ١٠ أنمي» و«أفضل ٥٠
 * أنمي» كانا موجودَين منذ D-099/D-164 لكنّهما **مسلسلاتٌ حصراً** — لا
 * لأنه قرار، بل لأن `is_anime` في `imdb_pool` يشترط `media_type='tv'`.
 * فـ«روح الربيع» و«اسمك» و«أكيرا» لم يكن لها صفٌّ في التطبيق كلّه.
 *
 * **وصفُّ الأفلام يُقال ضعفُه:** بِركته من `/discover` بكلمة الأنمي لا من
 * ملفّات IMDb (انظر `animeMovieRail`). أضعفُ لا مكسور، والحلُّ النهائيّ
 * دَينٌ مُعلَن.
 */
async function AnimeRails({
  locale,
  t,
  rails,
  browse,
  region,
  myRows = [],
  hidden = new Set<string>(),
}: {
  locale: Locale;
  t: T;
  rails: { m: RailWin; s: RailWin; a: RailWin; am: RailWin };
  /** فلترُ الأنمي الأربعة — النوع والحقبة والتقييم والمنصّة (طلب أحمد) */
  browse: BrowseQuery;
  region: string;
  myRows?: MyRow[];
  /** 🆕 **مفاتيحُ الصفوف المطفأة** (D-826) */
  hidden?: Set<string>;
}) {
  const { genre, lang, country, provider, era, rate, tag, season, studio, active } = browse;
  const y = new Date().getUTCFullYear();
  const todayStr = new Date().toISOString().slice(0, 10);
  const back30 = new Date();
  back30.setUTCDate(back30.getUTCDate() - 30);
  const monthFrom = back30.toISOString().slice(0, 10);
  /* **والمدى للشهر وحدَه** (D-445): الأسبوعُ مصدرُه الرائج، **و«كل
     الأوقات» تغادر هذا المسارَ أصلاً** إلى `/discover` بلا حدٍّ زمنيّ —
     ومدىً غائبٌ هنا كان سيعني «هذا الأسبوع» فيعرض الزرُّ الثالثُ نتيجةَ
     الأوّل. */
  const winRange = (w: RailWin) =>
    w === "month" ? { from: monthFrom, to: todayStr } : undefined;

  /* مفتاحُ الأنمي شرطٌ لا خيار، ووسمُ الموضوع يُضاف إليه بـ«و» — انظر
     تعليق `keywords` في `tmdb.ts`. والوسمُ الذي تعذّر حلُّه يسقط وحده */
  const tagId = tag ? await keywordId(tag.q) : null;
  const animeKeywords = [ANIME_KEYWORD, ...(tagId ? [tagId] : [])];

  const eraR = eraRange(era);
  /* نفسُ حالة المكتبة — ونداءاتُها مغلَّفةٌ بـ`cache` فلا نداءَ ثانٍ ولو
     استُدعيت من تبويبين (D-205) */
  const lib = { locale, state: await getLibState() };
  /* **معرّفُ الاستوديو يُسأل عنه TMDB ولا يُكتب** — نفسُ نمط الوسم أعلاه،
     ونفسُ سبب D-144. وما تعذّر حلُّه يسقط وحده بلا إفراغِ الصفحة. */
  const studioId = studio ? await companyId(studio.name) : null;
  /* **والموسمُ يعلو على الحقبة حين يُختاران معاً** (`seasonRange`): من
     اختار «خريف» يقصد ثلاثة أشهرٍ بعينها، والحقبةُ عشرُ سنين — فتضييقُ
     الأضيق هو المقصود. **وسنتُه آخرُ سنةٍ في الحقبة** (أحدثُ ما يطابق)
     أو السنةُ الحالية إن لم تُختر حقبة. */
  const seasonR = season
    ? seasonRange(season, eraR.to ? Number(eraR.to.slice(0, 4)) : y)
    : null;
  const qs = filterQs(browse);
  const base: DiscoverFilter = {
    /* **اللغةُ والجنسيةُ صارتا هنا أيضاً (D-196)** — ومحورٌ يُعرض في
       الورقة ولا يصل إلى الاستعلام **كذبٌ في الواجهة**: المستخدم يختار
       «صينيّ» فيرى نفسَ الصفوف ويظنّ أن الفلتر معطوب. **فالعرضُ والطاعةُ
       يُشحنان معاً أو لا يُشحن أحدهما.** */
    lang: lang?.code ?? null,
    country: country?.code ?? null,
    provider,
    watchRegion: region,
    from: seasonR?.from ?? eraR.from,
    to: seasonR?.to ?? eraR.to,
    minRate: rate,
    keywords: animeKeywords,
    companies: studioId ? [studioId] : undefined,
    length: lengthSpecFor(browse, true),
  };

  /* الصفّان اللذان **يستطيعان** الطاعة: مسارهما `/discover` أصلاً، فيكفي
     أن تُمرَّر إليه المحاور. والنافذة تظلّ فوق الحقبة كما في تبويبَي
     الأعمال: من اختار «هذه السنة» يقصد السنة لا الحقبة المحفوظة */
  const animeTop = (mt: "movie" | "tv", genreIds: number[] | undefined, w: RailWin) => {
    if (!active && w !== "all") {
      const r = winRange(w);
      return mt === "movie"
        ? topTenAnimeMoviesThisWeek(10, r)
        : topTenAnimeThisWeek(10, r);
    }
    const win = w === "month" ? { from: monthFrom, to: todayStr } : null;
    /* **وترتيبُ «كل الأوقات» بعدد الأصوات** — نفسُ حجّة `sections.ts`
       حرفياً: هذا اختيارُ بِركةٍ لا حكمٌ نهائيّ، **و`withImdbRatings` بعده
       يفرزها بالتقييم**. و`popularity` كانت ستجعل «كل الأوقات» تعرض
       أنميَ هذا الموسم مثلَ نافذة الشهر. */
    return topByFilter(
      mt,
      { ...base, ...(win ?? {}), genreIds },
      10,
      w === "week"
        ? "vote_average.desc"
        : w === "month"
          ? "popularity.desc"
          : "vote_count.desc",
    );
  };

  /* D-1283 — «أفضل ٥٠» بصفَّيه خرج من التبويب (أمرُ أحمد، ٥ أكتوبر) — وخرج نداءاه معه */
  const [topMovies, topSeries, popular, airing, soon, cinemas] =
    await Promise.all([
    animeTop("movie", genre?.movie, rails.am)
      /* **ورفوفُ الأنمي تُصفّى بـ`anime:"only"`** (D-194): بِركتُها من
         `with_keywords` عند TMDB، **وكلمةُ «أنمي» يحملها عملٌ غيرُ يابانيّ
         أحياناً** — فالحارسُ يجعل الرفَّ يطابق عنوانه. ولا كتمَ لغةٍ فيه. */
      .then((rows) => railGuard(rows, { anime: "only" }))
      .then(withImdbRatings)
      .catch(() => [] as SearchResult[]),
    animeTop("tv", genre?.tv, rails.a)
      .then((rows) => railGuard(rows, { anime: "only" }))
      .then(withImdbRatings)
      .catch(() => [] as SearchResult[]),
    /* **ثلاثةُ صفوفٍ جديدة في تبويب الأنمي (D-195، مواصفةُ أحمد):**
       «الأكثر شعبية» · «يُعرض الآن» · «أنميٌ قادم».

       **وكلُّها من `/discover` بمفتاح الأنمي** (`base`) لا من قوائم TMDB
       الجاهزة — **و`‎/tv/popular` لا يقبل مفتاحاً**، فتصفيتُه بالأنمي
       تعطي صفّاً من ثلاثة. فالفرق عن تبويبَي الأعمال مقصود: هناك المصدرُ
       قائمةٌ جاهزةٌ حين لا فلتر، **وهنا `/discover` دائماً** لأن «أنمي»
       نفسُه شرطٌ لا يقبله غيرُه.
       **وثمنُه أن ترتيب الشعبية عندنا لا عند TMDB** — وهو نفسُ الرقم
       (`popularity.desc`) بمصدرٍ يقبل الشرط. */
    /* **والجهتان معاً في صفٍّ واحد هنا، بخلاف «أفضل ١٠»** — تبويبُ
       «أنمي» نفسُه هو الوعد، وفيلمُ أنميٍ في صفّ أنميٍ ليس في غير بابه
       (قيدُ D-141 كان صفّاً يعِد بجهةٍ ويعرض غيرها). و`buildSection`
       تجمعهما وترتّبهما بالشعبية — **ونفسُها من تبني الصفحة الكاملة**. */
    /* بلا إعادة ترتيبٍ بالتقييم — انظر تعليقَ نظيره في تبويبَي الأعمال */
    buildSection("most-popular", { media: "anime", base, active, sample: true }, 20).then(
      attachImdbRatings,
    ),
    /* **«يُعرض الآن» = أنميُ الموسم الحاليّ — لا `‎/tv/on_the_air`.**

       ⚠️ **وقد جُرّبت تلك الطريقُ أوّلاً وسقطت، ويُقال بدل أن يُمحى:**
       `‎/tv/on_the_air` قائمةٌ عالميّة من عشرين مسلسلاً **لا تقبل مفتاحاً
       ولا نوعاً**، فتصفيتُها بالأنمي أعادت **صفراً** — رفٌّ اختفى بلا
       سبب مرئيّ. (مُقاسٌ على الإنتاج، لا مفترض.)

       **والمصدرُ الصحيح `/discover` بمفتاح الأنمي ومدى الموسم**: الأنمي
       يُبثّ **بمواسمَ ربعيّة** (يناير · أبريل · يوليو · أكتوبر) — وهي
       الوحدةُ التي يتكلّم بها متابعُه فعلاً. **فـ«يُعرض الآن» = ما بدأ
       بثُّه في هذا الربع**، وهو أدقُّ ممّا يعطيه `on_the_air` أصلاً.
       **وهذا نفسُه أساسُ محور «Season» في الفلتر** حين يُبنى.

       **ويطيع الفلتر كاملاً** (مواصفة أحمد: الفلتر عامٌّ داخل التبويب) —
       فلا يغيب حين يُفعَّل، بخلاف صفّ السينما الذي لا يقبل محاوره. */
    buildSection(
      "airing-now",
      { media: "anime", base, genreIds: genre?.tv, active },
      20,
    ).then(withImdbRatings),
    /* «أنميٌ قادم» — `upcomingByFilter` يقبل المفتاح فيطيع الفلتر كاملاً */
    upcomingByFilter("tv", { ...base, genreIds: genre?.tv })
      .then((rows) => railGuard(rows, { anime: "only" }))
      .catch(() => [] as SearchResult[]),
    /* «في السينما» يعود بالمنطقة كاملةً ثم يُصفّى هنا: TMDB لا يقبل
       تصنيفاً ولا لغةً على `/now_playing`، والصفّ عشرون عملاً لا أكثر —
       فالتصفية على النتائج أرخص من طلبٍ ثانٍ (نفس منطق `fitsCinema`).
       **ولا يُطلب أصلاً وقتَ الفلتر:** لا يقبل شيئاً ممّا اختير */
    active
      ? Promise.resolve(null)
      : nowPlayingMovies()
          .then(async (c) => {
            if (!c) return null;
            /* `railGuard` بـ`anime:"only"` لا `filter(looksAnime)` —
               **بابٌ واحد لكل تصفيةِ رفّ** حتى لا يتفرّق التعريف (D-194) */
            const only = railGuard(c.results, { anime: "only" });
            return only.length
              ? { region: c.region, results: await attachImdbRatings(only) }
              : null;
          })
          .catch(() => null),
  ]);

  /* D-1283 — الشخصيُّ شطران حول «السينما» و«الأكثر شهرة» (الحجّةُ في `CuratedRails`) */
  const personal = (part: "head" | "artists" | "tail") =>
    (!active || localAxesOnly(browse)) ? (
      <Suspense fallback={part === "head" || (part === "tail" && myRows.length > 0) ? <RailSkeleton count={6} /> : null}>
        <PersonalRails
          part={part}
          locale={locale}
          t={t}
          type="movie"
          anime
          browse={active ? browse : undefined}
          myRows={myRows}
          tab="anime"
          region={region}
          hidden={hidden}
        />
      </Suspense>
    ) : null;

  return (
    <div className="space-y-6">
      {/* الشخصيّ أوّلاً كما في تبويبَي الأعمال، وخلف Suspense خاصّته
          (D-071): بِركة المقترحات أبطأ طلبٍ في الصفحة، فلا تُرهن به
          الصفوف الخمسة الباقية. ويغيب مع الفلتر كما يغيب هناك */}
      {personal("head")}

      {!railOff(hidden, "cinemas") && cinemas && cinemas.results.length > 0 && (
        <RankedRail
          title={t.animeInCinemas}
          lib={lib}
          icon="film"
          items={cinemas.results}
          note={t.inCinemasRegion(regionName(cinemas.region, locale === "en" ? "en" : "ar"))}
          ranked={false}
        />
      )}

      {/* «يُعرض الآن» ثم «الأكثر شعبية» قبل رفوف «أفضل ١٠» — نفسُ ترتيب
          مواصفة أحمد في التبويبين الآخرين: الآنَ أوّلاً ثم الشعبيّ ثم
          المرتَّب بالجودة ثم القادم. */}
      {!railOff(hidden, "airing") && airing.length > 0 && (
        <RankedRail
          title={t.airingNowAnime}
          lib={lib}
          icon="tv"
          items={airing}
          ranked={false}
          href={sectionHref("airing-now", "anime", qs)}
          seeAllLabel={t.seeAll}
        />
      )}

      {!railOff(hidden, "popular") && popular.length > 0 && (
        <RankedRail
          title={t.mostPopularAnime}
          lib={lib}
          icon="trending"
          items={popular}
          ranked={false}
          href={sectionHref("most-popular", "anime", qs)}
          seeAllLabel={t.seeAll}
        />
      )}

      {/* D-1283 — صفوفُك بعد «الأكثر شهرة» كما في التبويبين الآخرين */}
      {personal("tail")}

      {/* 🆕 **ورفّا الأنمي أخذا المبدِّلَ نفسَه** (D-445): نوافذُهما
          (`wa`/`wam`) كانت تُقرأ من الرابط منذ D-099 **ولا بابَ إليها في
          الواجهة** — أي محورٌ حيٌّ في الخادم لا يعرف به أحد. */}
      {!railOff(hidden, "top10a-movies") && topMovies.length > 0 && (
        <RankedRail
          title={t.top10Win(t.top10AnimeMovies, "week")}
          lib={lib}
          icon="film"
          items={topMovies}
        />
      )}
      {!railOff(hidden, "top10a-shows") && topSeries.length > 0 && (
        <RankedRail
          title={t.top10Win(t.top10AnimeSeries, "week")}
          lib={lib}
          icon="sparkle-star"
          items={topSeries}
        />
      )}

      {/* «أنميٌ قادم» — بعد المرتَّب بالجودة، وهو آخرُ التبويب منذ D-1283 */}
      {!railOff(hidden, "soon") && soon.length > 0 && (
        <RankedRail
          title={t.upcomingAnime}
          lib={lib}
          icon="calendar"
          items={soon}
          ranked={false}
          href={sectionHref("upcoming", "anime", qs)}
          seeAllLabel={t.seeAll}
        />
      )}

      {/* **صفحةٌ خالية تقول لماذا:** بعد أن صار للتبويب فلتر، صار ممكناً
          أن يُفرغه اختيارٌ ضيّق («غربي · التسعينات · ٩ فأعلى») — وشاشةٌ
          بيضاء بلا سطرٍ تُقرأ عطلاً لا نتيجة */}
      {active &&
        topMovies.length === 0 &&
        topSeries.length === 0 &&
        popular.length === 0 &&
        soon.length === 0 && (
        <p className="text-center text-muted py-20">{t.browseEmpty}</p>
      )}
    </div>
  );
}

/**
 * 🆕 **قسمُ الترايلرات — قراءةٌ خالصةٌ خلف حاجزها** (D-726).
 *
 * 🔑 **وهو مكوّنٌ خادميٌّ منفصلٌ لا سطرٌ في جسد الصفحة**: `Suspense` لا
 * تؤجّل إلّا ما يُعلَّق داخلَها، **وقراءةٌ في جسد الصفحة تُعلّق الصفحةَ
 * كلَّها مهما أُحيطت بحاجز** — **وهي وصفةُ رفوف D-515 نفسُها.**
 *
 * ⚠️ **والصمتُ عند الفشل مقصود**: صفٌّ زائدٌ لا يُسقط اكتشف — **ومن لا
 * اقتراحاتِ له (حسابٌ جديد) لا يرى رأساً فارغاً** (D-222).
 */
async function TrailersSection({ locale, scope }: { locale: Locale; scope: TrailerScope }) {
  const [items, store] = await Promise.all([
    /* 🆕 **وتسعٌ تُطلب وستٌّ تُعرض** (D-756): **الثلاثةُ الزائدةُ بدائلُ
       خاناتٍ يحلّ فيها البديلُ محلَّ مقطعٍ يرفضه يوتيوب** — **فلا تزحف
       البطاقاتُ تحت الإصبع ولا تبقى خانةٌ ميّتة.**
       ⚠️ **ولا نداءَ شبكةٍ إضافيّ**: **المسبارُ أربعةَ عشرَ أصلاً
       (`PROBE`) وكان الفائضُ يُقصّ ويُرمى** — **الثمنُ حقولٌ في الحمولة.** */
    getTrailerFeed(9, locale, scope).catch(() => []),
    cookies(),
  ]);
  if (!items.length) return null;
  const soundOn = parseTrailerSound(store.get(TRAILER_SOUND_COOKIE)?.value);
  return (
    <>
      <div className="desk:hidden">
        <TrailerRail items={items} locale={locale} scope={scope} soundOn={soundOn} />
      </div>
      {/* 🆕 R258 — **وعلى الحاسوب منصّة** (أحمد: «ب٢ ممتازة» · «خل اربع فيديوهات بعدين المزيد»): المقطعُ كبيرٌ وقائمةُ «التالي»
          بجواره من الحمولة نفسِها — المصدرُ «ترايلرات لك» بنطاق التبويب كما هو، و«الكل»/«المزيد» بابا صفحة الترايلرات */}
      <div className="hidden desk:block">
        <TrailerStageDiscover items={items} locale={locale} scope={scope} soundOn={soundOn} />
      </div>
    </>
  );
}

async function PersonalRails({
  part,
  locale,
  t,
  type,
  anime = false,
  browse,
  myRows = [],
  tab = "",
  region,
  hidden = new Set<string>(),
}: {
  /**
   * 🆕 D-1283 → D-1284 — **أيُّ القطع**: `head` = «مقترحٌ لك» · `artists` = «من فنّانيك» ·
   * `tail` = صفوفُك. وترتيبُها في الصفحة: الرأس · [السينما] · الفنّانون · «الأكثر شهرة» ·
   * صفوفُك (تصحيحُ أحمد، ٥ أكتوبر) — وكلُّ قطعةٍ تجلب ما ترسمه وحدَه.
   */
  part: "head" | "artists" | "tail";
  locale: Locale;
  t: T;
  /** جهة التبويب — أفلام أو مسلسلات (D-141) */
  type: BrowseQuery["type"];
  /** تبويب الأنمي (D-169): الفلترة بالأنمي لا بالجهة، وبلا صفّ فنّانين */
  anime?: boolean;
  /**
   * الفلترُ المفعَّل — **الصفّان يطيعانه بقدر ما تسمح حقولُ الصفّ** (D-197،
   * قرارُ أحمد). **واختياريّ لسببٍ تشغيليّ:** رفعةُ `components`/`app`
   * تُبنى كلٌّ وحدها، وغيابُه = «لا فلتر» — وهو السلوكُ القائم حرفاً بحرف.
   */
  browse?: BrowseQuery;
  /** 🆕 **مفاتيحُ الصفوف المطفأة** (D-826) */
  hidden?: Set<string>;
  /** 🆕 صفوفُك الخاصة (D-337→D-338، تصحيحُ أحمد: «تكون بعد picked for you») */
  myRows?: MyRow[];
  tab?: string;
  /** بلدُ المشاهدة — يلزم محورَ المنصّة وحدَه (D-378) */
  region?: string;
}) {
  const wantMovies = type !== "tv";
  /* 🆕 **وحالةُ المكتبة تُقرأ هنا لا تُمرَّر** (D-322): نداءاتُها مغلَّفةٌ
     بـ`cache` **فهي مجّانيّةٌ بعد قراءة الصفحة**، وتمريرُها معاملاً عبر
     `Suspense` كان سيربط رسمَ هذا الصفّ برسمِ الصفحة فيُفقده استقلالَه. */
  const [pool, artistWorks, libState] = await Promise.all([
    /* D-1283 — كلُّ شطرٍ يجلب ما يرسمه: البِركةُ للرأس وحدَه */
    part === "head" ? getSuggestions(300, locale).catch(() => []) : Promise.resolve([]),
    /* «من فنّانيك» أفلامٌ فقط — TMDB لا يدعم `with_people` في
       `/discover/tv`. فصفٌّ من الأفلام تحت تبويب «مسلسلات» هو الخطأ
       نفسه مقلوباً، والصمتُ أصدق من صفٍّ في غير بابه */
    /* ولا «من فنّانيك» في تبويب الأنمي: الصفّ أفلامٌ لممثّلين تتابعهم
       (D-062)، ووضعُه تحت عنوان أنمي وعدٌ يُخلَف (D-141) */
    /* **ومنه إلى السجلّ (D-199)** — فما يفتحه ضغطُ العنوان هو نفسُ ما
       يعرضه الصفّ. **وهذا القسمُ لا يُكتم** (انظر تعليقه في `sections.ts`). */
    part === "artists" && wantMovies && !anime
      ? buildSection("from-artists", { media: "movie", base: {}, active: false }, 20)
      : Promise.resolve([] as SearchResult[]),
    getLibState(),
  ]);
  const lib = { locale, state: libState };

  /* قرعةُ خادمٍ عند كل طلب (D-073): البِركة مخبّأة ساعةً فكانت العشرة
     الأولى تتجمّد معها — فتح «اكتشف» مرتين يعرض الوجوه نفسها. الخلطُ هنا
     يجعل كل فتحٍ عيّنةً مختلفة، وزرّ التحديث يبقى للسحب داخل الزيارة */
  /* التبويب فلترٌ لا زينة (بلاغ أحمد ١٠ أغسطس: «بيكد فور يو فالافلام
     قاعد يقترح مسلسلات»). البِركة ثلاثمئة مختلطة، والصفّ يعرض عشراً —
     فالتصفية هنا لا تُفقره، والعشرُ الباقيات تحت العنوان الذي وعد بها. */
  /* **والجهةُ وحدها لا تكفي (طلب أحمد ١٢ أغسطس):** بِركةُ المقترحات
     تُبنى من أعمالك، ومن يتابع أنمي تأتيه مقترحاتُ أنميٍ — فكانت تظهر
     في تبويب المسلسلات نفسها. فالشرطُ صار شرطين: الجهة **وألّا يكون
     أنمي** — وله تبويبُه حيث يقترحه هذا الصفّ نفسه. */
  /* **والفلترُ يُطبَّق فوق شرط التبويب لا بدلاً منه** (D-197): من اختار
     «جريمة» في تبويب المسلسلات يريد مقترحاتِ مسلسلاتٍ جريمة — لا كلَّ ما
     هو جريمة. والمحاورُ التي لا يستطيعها الصفّ أسقطته أصلاً في الصفحة. */
  const ids = browse?.genre ? (wantMovies ? browse.genre.movie : browse.genre.tv) : undefined;
  /* 🆕 D-1486 — **البِركةُ بدرجاتها كما في التطبيق** (`tabPool`/`animePool`، «1 ج»): من أعماله ثمّ من أنواعه ثمّ «رائج الآن».
     والتكملةُ للرأس وحدَه — الشطرُ الآخر لا يرسم هذا الصفّ */
  const tabbed =
    part !== "head"
      ? []
      : anime
        ? await animePool(pool, locale)
        : await tabPool(pool, wantMovies ? "movie" : "tv");
  const suggested = tabbed.filter((s) => !browse || matchesBrowse(s.result, browse, ids));
  const artistRows = browse
    ? artistWorks.filter((r) => matchesBrowse(r, browse, browse.genre?.movie))
    : artistWorks;
  for (let i = suggested.length - 1; i > 0; i--) {
    // العشوائية مقصودة: قرعةٌ لكل طلبٍ في مكوّن خادمٍ لا-متزامن يُنفَّذ مرةً واحدة
    // eslint-disable-next-line react-hooks/purity -- ليست دالة عرضٍ تُعاد
    const j = Math.floor(Math.random() * (i + 1));
    [suggested[i], suggested[j]] = [suggested[j], suggested[i]];
  }

  /* **الفراغُ يُخفي ولا يُعلن** (قرارُ أحمد): صندوقٌ فارغٌ تحت عنوانٍ
     شخصيّ يُقرأ «لا أحد يعرفك» لا «لا نتيجةَ لهذا الفلتر». */
  /* ⚖️ **وصفوفُك تبقى مع الفلتر** (D-378، نقضُ تطبيق D-075 عليها):
     **الصفُّ يستطيع الطاعة فيطيع** — والذي يُخفيه فراغُه لا وجودُ فلتر. */
  const showMyRows = part === "tail" && myRows.length > 0;
  if (suggested.length === 0 && artistRows.length === 0 && !showMyRows) return null;

  /* D-1283 — **قطعةٌ لا حاويةٌ**: الشطران إخوةٌ لصفوف الصفحة في `space-y-6` نفسِها،
     وحاويةٌ فارغةٌ (صفٌّ مطفأ) كانت تترك فراغَ صفٍّ بلا صفّ. */
  return (
    <>
      {!railOff(hidden, "foryou") && suggested.length > 0 && (
        /* السبب يُحسب هنا (يحتاج القاموس) والبطاقات تُسلسَل خفيفةً للعميل */
        <PickedForYou
          title={t.suggestedForYou}
          locale={locale}
          items={suggested.map((s) => ({
            tmdbId: s.result.id,
            mediaType: s.result.media_type === "movie" ? ("movie" as const) : ("tv" as const),
            title: titleOf(s.result),
            posterPath: s.result.poster_path,
            year: yearOf(s.result),
            /* 🆕 **الحالةُ تُحسب هنا وتُسلسَل مع البطاقة** (D-322): المكوّنُ
               عميلٌ فلا يقرأ القاعدة، **والقراءةُ واحدةٌ للصفّ كلِّه** */
            ...libState.of(s.result.id, s.result.media_type === "movie" ? "movie" : "tv"),
            /* **الاسمُ هو الخبر** (D-494): البذرةُ إن وُجدت، وإلا
               فالأنواع — **ولا فرعَ ثالثٌ للعلاقة** بعد أن صارت
               الصيغةُ واحدة. */
            note: recoNote(s, locale),
          }))}
        />
      )}

      {/* ⚖️ 🆕 **صفوفُك بعد «الأكثر شهرة»** (D-1283، حكمُ أحمد ٥ أكتوبر) — **نقضٌ لـD-338**
          («بعد مختار لك مباشرةً»): صارت ثلاثةً، وثلاثةٌ شخصيّةٌ فوق كلِّ عامٍّ تدفنه. */}
      {showMyRows && (
        <Suspense fallback={<RailSkeleton count={6} />}>
          <MyRowsRails
            rows={myRows}
            tab={tab}
            locale={locale}
            browse={browse}
            region={region}
            seeAllLabel={t.seeAll}
          />
        </Suspense>
      )}

      {/* «من فنّانيك» (قطعةُ `artists` — D-1284): غير مرقّم — هذه أحدث أعمال
          فنّانيك لا ترتيبها */}
      {!railOff(hidden, "artists") && artistRows.length > 0 && (
        <RankedRail
          title={t.artistsRail}
          icon="people"
          items={artistRows}
          ranked={false}
          lib={lib}
          href={sectionHref("from-artists", "movie")}
          seeAllLabel={t.seeAll}
        />
      )}
    </>
  );
}


/**
 * 🆕 **مضيفُ صفِّ الفلاتر المحفوظة** (D-816) — **قراءةٌ خالصةٌ تُغذّي
 * مكوّنَ العميل.**
 *
 * 🔑 **ولمَ مضيفٌ لا قراءةٌ في جسم الصفحة**: **`Suspense` لا يعزل إلّا
 * ما ينتظر داخلَه** — **وقراءةٌ في الجسم تؤخّر الصفحةَ كلَّها** (D-515).
 * ⚠️ **والزائرُ لا ملفَّ له** فيسقط الصفُّ صامتاً (D-219).
 */
async function SavedFiltersHost({
  locale,
  section,
  edit = null,
}: {
  locale: Locale;
  section: string;
  edit?: string | null;
}) {
  const profile = await getProfile();
  if (!profile) return null;
  const { filters } = sanitizeUiState(profile.ui_state);
  /* 🆕 **القائمةُ المعدَّلة تُحسم من قوائم الزائر لا من الرابط** (D-875):
     **`getMyLists` مكيَّشةٌ ومحروسةٌ بالجلسة** (D-856) — **فقائمةُ غيره
     أو غيرُ الذكيّة تسقط صامتةً ويبقى اكتشف اكتشف.** */
  const editing = edit
    ? ((await getMyLists()).find((l) => l.id === edit && l.kind === "smart") ?? null)
    : null;
  return (
    <SavedFiltersRow
      locale={locale}
      section={section}
      saved={filters}
      plus={hasPerks(profile)}
      editing={editing ? { id: editing.id, name: editing.name } : null}
    />
  );
}

/** D-1488 — بطاقةُ الأنواع لمن لم يختر — `getProfile` مكيَّشةٌ للطلب فلا نداءَ ثانٍ */
async function GenresHint({ label }: { label: string }) {
  const profile = await getProfile().catch(() => null);
  if (!profile || (profile.favorite_genres ?? []).length > 0) return null;
  return (
    <Link
      href="/profile/edit"
      className="block text-center text-sm text-muted hover:text-accent border border-dashed border-border rounded-xl py-4 px-3 transition"
    >
      {label}
    </Link>
  );
}

/** 🆕 T934 — بطاقةُ العقد (`LibraryListCard`) إلى شكل بطاقة الصفحة (`PublicListCard`) — الحقولُ نفسُها بأسمائها هناك */
function libraryCardToPublic(c: LibraryListCard): PublicListCard {
  return {
    id: c.id,
    name: c.name,
    kind: c.kind,
    owner: c.owner,
    owner_avatar: c.owner_avatar,
    item_count: c.item_count,
    posters: c.posters,
    saves: c.saves,
    likes: c.likes ?? 0,
    reviews: c.reviews,
    rating: c.rating,
    can_save: c.can_save,
    can_review: !!c.can_review,
    saved_by_me: c.saved_by_me,
    liked_by_me: c.liked_by_me,
    my_review: c.my_review ? { rating: c.my_review.rating, body: c.my_review.body, hasSpoiler: c.my_review.has_spoiler } : null,
    event: c.event,
  };
}

/**
 * 🆕 T934 — نتائجُ ورقة «تصفية القوائم» في الويب: شبكةُ بطاقات `PublicListsRail` نفسِها (`grid`)، وفوقها سطرُ العدد و«مسح التصفية»
 * — كالتطبيق. الوصفةُ `filterLists` نفسُها التي يقرؤها بابُ التطبيق.
 */
async function ListsFilterResults({ locale, t, lf }: { locale: Locale; t: T; lf: ListsFilterQuery }) {
  const r = await filterLists(locale, lf).catch(() => ({ lists: [] as LibraryListCard[], studios: [] as StudioRailCard[] }));
  const total = r.lists.length + r.studios.length;
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <span className="flex-1 text-13 font-bold text-muted">{total ? t.lfResults(num(total, locale)) : t.lfEmpty}</span>
        <Link href="/news?tab=lists" className="text-13 font-bold text-accent">
          {t.lfClear}
        </Link>
      </div>
      {r.lists.length > 0 && <PublicListsRail lists={r.lists.map(libraryCardToPublic)} locale={locale} noPlay grid />}
      {r.studios.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2">
          {r.studios.map((c) => (
            <Link key={`${c.kind}-${c.slug}`} href={c.href} className="block">
              <div className="rounded-2xl border border-border bg-surface overflow-hidden w-full">
                <ListCardShell
                  name={c.name}
                  ownerName={null}
                  countText={c.count_label}
                  posters={c.posters.map((p) => posterUrl(p, "w185")).filter(Boolean) as string[]}
                  share={<ListShareMark path={c.href} title={c.name} locale={locale} />}
                />
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
