import type { Metadata } from "next";
import { myPositionsFor } from "@/lib/watchPositions";
import { StoppedLine } from "@/components/StoppedLine";
import { positionClock, positionSourceName } from "@/core/watchPosition";
import { getTitlePulseWithPersonas } from "@/lib/personaPulse";
import { titleMetadata } from "@/lib/titleMeta";
import { DownloadLoopzBar } from "@/components/DownloadLoopzBar";
import Link from "next/link";
import { HeroRatings, HeroRatingsSkeleton } from "@/components/HeroRatings";
import { Fragment, Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { movedTo } from "@/lib/titleMoves";
import Image from "next/image";
import {
  getFollowState,
  getWatchedForShow,
  getEpisodeRatings,
  getMyLists,
  getListsContaining,
  getMyArtFor,
  getMyFavorites,
  getProviderLinks,
  getUser,
  getProfile,
  artKey,
} from "@/lib/data";
import { hasSkipList } from "@/core/filler";
import {
  getTv,
  getTrailer,
  getCredits,
  tvImdbId,
  getWatchProviders,
  isAnime,
  backdropUrl,
  posterUrl,
} from "@/lib/tmdb";
import { animeExtras } from "@/lib/anilist";
import { displayWorkTitle, prefetchWorkTitle } from "@/lib/wikidata";
import { EpisodeTracker, type SeasonSummary } from "@/components/EpisodeTracker";
import { getT, getWatchRegion } from "@/lib/locale";
import { originAdjectives } from "@/core/region";
import { DetailTabs } from "@/components/DetailTabs";
import { TitleCommunityTab } from "@/components/TitleCommunityTab";
import { TitleReviewsCount } from "@/components/TitleReviewsCount";
import { RelatedTitles } from "@/components/RelatedTitles";
import { CastRail } from "@/components/CastRail";
import { Icon, SectionTitle } from "@/components/Icon";
import { Trailer } from "@/components/Trailer";
import { WatchChip } from "@/components/WatchChip";
import { bestSearchTitle } from "@/core/providerLinks";
import { TitleActions } from "@/components/TitleActions";
import { TitleRaters } from "@/components/TitleRaters";
import { TitleCastCard } from "@/components/TitleAside";
import { DetailTopBar } from "@/components/DetailTopBar";
import { ReadMore } from "@/components/ReadMore";
import { formatDate } from "@/core/when";
import { ShowStatsSync } from "@/components/ShowStatsSync";
import { airedEpisodeCount, airedPerSeason, firstEpisodeOf, isAbsoluteNumbering } from "@/core/progress";
import { seasonPartsFor } from "@/lib/seasonParts";
import { episodeKey } from "@/core/keys";
import { buttonClass } from "@/components/ui/Button";

/** 🆕 D-1374 — بطاقةُ معاينة المسلسل (`titleMetadata`): الاسمُ والسنةُ وسطرٌ عنه والبوستر. نداءُ TMDB نفسُه المخزَّن الذي ترسم به الصفحة */
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const tvId = Number((await params).id);
  if (!Number.isFinite(tvId)) return {};
  try {
    const [{ locale }, tv] = await Promise.all([getT(), getTv(tvId)]);
    return titleMetadata({
      kind: "tv",
      name: tv.name,
      date: tv.first_air_date,
      genres: (tv.genres ?? []).map((g) => g.name),
      extent: tv.number_of_seasons ?? null,
      overview: tv.overview ?? "",
      posterPath: tv.poster_path,
      path: `/show/${tvId}`,
      locale: locale === "ar" ? "ar" : "en",
    });
  } catch {
    /* TMDB تعثّر: بطاقةُ Loopz العامّة كما كانت — الصفحةُ لا تسقط لأجل معاينة */
    return {};
  }
}

export default async function ShowPage({ params }: { params: Promise<{ id: string }> }) {
  /* 🆕 **صفحةُ العمل مفتوحةٌ للزائر** (D-627): البوّابةُ سقطت —
     الكتالوجُ عامٌّ، وكلُّ القراءات الشخصيّة أدناه ذاتيّةُ الحراسة
     تعود فارغةً للزائر، وأزرارُ الكتابة يردّها `requireUser`. */
  const { locale, t } = await getT();
  const { id } = await params;
  const tvId = Number(id);
  if (!Number.isFinite(tvId)) notFound();

  /* 🆕 **نداءاتُ الحواجز تنطلق مع الموجة لا بعدها** (D-889،
     `LOOPZ-AUD-0074`). القياسُ (Phase 10D §٨): الطاقمُ والترايلر يصلان
     بعد الترويسة بـ +313 ms وسيطاً بارداً، والتقييمُ بعدهما بـ +235 —
     لأنّ المكوّنَ خلف `Suspense` لا يبدأ نداءَه إلا بعد أن تعود هذه
     الموجةُ كلُّها، **فرحلةُ TMDB الثانية كانت تنتظر الأولى بلا سبب.**
     الوعودُ تُنشأ هنا وتُمرَّر إلى الحواجز؛ **لا مفتاحَ كاشٍ ولا عددَ
     رحلاتٍ يتغيّر** — وقتُ الانطلاق فقط. `.catch` على كلٍّ منها لأنّ
     وعداً يُرفض قبل أن يُنتظر = رفضٌ بلا ماسك (الدوالُّ تبتلع أخطاءها
     أصلاً، والحارسُ للاحتياط). عند `!tv` تُهدر ثلاثُ رحلاتٍ مقيَّدةٍ
     بمهلتها — نادرٌ ومقبول. */
  /* 🆕 D-894 (`LOOPZ-AUD-0081`): سؤالُ ويكي‑بيانات عن العنوان العربيّ كان
     يُنتظر بعد TMDB — رحلةً خارجيّةً ثانيةً قبل الترويسة بمهلة ١٫٥ث (قِيس
     من متصفّح المالك: ترويسةٌ عند 2.0 ثمّ 1.7 ث). ينطلق هنا مع الموجة؛
     `displayWorkTitle` تقرأه بعد فحص العربيّة كما كانت. */
  const workTitlePromise = prefetchWorkTitle(tvId, "tv", locale);
  const creditsPromise = getCredits("tv", tvId).catch(() => ({ cast: [], crew: [] }));
  const trailerPromise = getTrailer("tv", tvId).catch(() => null);
  const imdbIdPromise = tvImdbId(tvId).catch(() => null);

  // بيانات أول رسمة فقط في الموجة الحاسمة — الترايلر والتعليقات تُبثّ
  // لاحقاً عبر Suspense فلا تؤخّر ترويسة الصفحة وتبويب الحلقات
  const [stopRows, userRegion, tv, followState, watched, watchWhere, myLists, inLists, epRatings, myArt, favs, pulse, user, skipProfile] =
    await Promise.all([
    /* 🆕 T822 — أين وقفتُ في حلقاته (سيرفرُ بيتي، هجرة ٣٠٧)، الأحدثُ أوّلاً: قراءةٌ بجلسته. الزائرُ والزاحفُ لا يُسأل عنهما —
       رحلةٌ مرفوضةٌ سلفاً على أكثر الصفحات زيارةً (`getUser` مخبّأٌ للطلب) */
    getUser().then((u) => (u ? myPositionsFor("tv", tvId) : [])),
    /* قراءةُ كوكي البلد كانت `await` منفرداً قبل الموجة — رحلةً لا يعتمد
       عليها أحدٌ فيها، فدخلتها. */
    getWatchRegion(),
    getTv(tvId).catch(() => null),
    getFollowState(tvId, "tv"),
    getWatchedForShow(tvId),
    getWatchProviders("tv", tvId),
    getMyLists(),
    getListsContaining(tvId, "tv"),
    /* نشاط دائرتك (D-127) — نداء definer واحد داخل الموجة نفسها لا خلف
       Suspense: كلفتُه استعلامٌ محليّ (~50ms من الرياض) والصفحة تنتظر
       TMDB على كل حال، فحاجزُ تعليقٍ ثانٍ يشتري وميضاً لا سرعة */
    /* تقييماتي للحلقات (D-139) — في الموجة نفسها لا خلف حاجز: نداء
       definer واحد على فهرسٍ يخدمه المفتاح الأوّليّ، والصفحة تنتظر TMDB
       على كل حال */
    getEpisodeRatings(tvId),
    /* غلافي المختار لهذا العمل (D-131) — قراءةٌ من خريطةٍ مخبّأة لكل طلب */
    getMyArtFor(tvId, "tv"),
    /* مفضّلاتي (D-130) — نداءٌ واحد مخبّأ للطلب، لا سؤالٌ لكل عمل */
    getMyFavorites(),
    /* 🆕 **نبضُ العمل** (D-408) — انظر تعليقَ صفحة الفيلم */
    /* 🆕 T690 — ودرجاتُ شخصيّات لوبز داخله (`personaPulse`) — رقمُ الويب رقمُ التطبيق */
    getTitlePulseWithPersonas(tvId, "tv"),
    /* 🆕 D-892: هل القارئُ زائر؟ `getUser` مخبّأٌ للطلب (تقرأه قراءاتُ
       الموجة نفسُها) فلا رحلةَ إضافيّة — والمتتبّعُ يحتاج الجوابَ ليصمت. */
    getUser(),
    /* 🆕 D-1623 — «إخفاء الفلر»/«المسار الذهبي» من الحساب لعملٍ في القوائم وحدَه (`getProfile` مخبّأةٌ للطلب) */
    hasSkipList(tvId) ? getProfile().catch(() => null) : Promise.resolve(null),
  ]);
  const following = followState.following;
  /* ما خُتم لا «يُكمَل» — الزنادُ يمسح موضعَه، وهذا حارسُ قراءةٍ سبقت المسح */
  const stopAt = stopRows.find((p) => p.season != null && p.episode != null && !watched.has(episodeKey(p.season, p.episode))) ?? null;

  /* 🆕 **روابطُ المنصّات المباشرة** (D-608) — نداءٌ واحدٌ لبلد الجواب
     نفسِه (البياناتُ قد تسقط إلى الجوار — الروابطُ تتبعها لا كوكي
     المستخدم): فهرسٌ فريدٌ في قاعدتنا، بعد الموجة لأن بلدَ الجواب
     لا يُعرف قبلها. */
  const providerLinks = watchWhere
    ? await getProviderLinks(tvId, "tv", watchWhere.region)
    : {};

  if (!tv) {
    /* 🆕 T675 — **عملٌ حذفه TMDB ونُقل إلى رقمه الجديد** (`title_moves`): الرابطُ القديمُ المحفوظُ أو المشارَك يفتح الصفحةَ الصحيحة
       بدل «تعذّر التحميل». قراءةٌ واحدةٌ لا تحدث إلّا هنا؛ والبحثُ عن البديل نفسُه يجري في المرور اليوميّ ومسار التطبيق لا هنا */
    const to = await movedTo("tv", tvId);
    if (to) redirect(`/show/${to}`);
    return (
      <div className="text-center py-24">
        <p className="text-muted mb-4">{t.showLoadFailed}</p>
        <div className="flex items-center justify-center gap-2">
          <Link
            href="/"
            className={buttonClass({ size: "sm" })}
          >
            {t.navHome}
          </Link>
          <Link
            href="/search"
            className="px-4 py-2 rounded-xl border border-border text-sm text-muted hover:text-foreground transition"
          >
            {t.navSearch}
          </Link>
        </div>
      </div>
    );
  }

  /* العنوان بالعربية إن لم تترجمه TMDB (D-176) — ويكي‑بيانات، بنفس شرطَي
     `displayPersonName`: واجهةٌ عربية وعنوانٌ ليس عربياً أصلاً، فصفرُ طلباتٍ
     في الحالة الغالبة. وبعد حارس `!tv` لا قبله: لا يُسأل عن عملٍ لم يُجلب.
     والفشل صامتٌ فيبقى عنوان TMDB. */
  const title = await displayWorkTitle(tvId, "tv", tv.name, locale, workTitlePromise);

  /* 🆕 **نسبةُ العمل** (D-562) — **الصفحتان بصفٍّ واحدٍ لا صفَّين**
     (القاعدة ٦): نفسُ الدالّة ونفسُ الموضع ونفسُ السقف. */
  const origins = originAdjectives(
    { origin: tv.origin_country, production: tv.production_countries },
    locale,
  );

  // كانت الصفحة تجلب حلقات كل المواسم دفعة واحدة — مسلسل بثلاثين موسماً يعني
  // ثلاثين طلب TMDB وآلاف الحلقات تُرسل للمتصفح. الآن: رؤوس المواسم فقط،
  // وحلقات موسم واحد (الذي فيه أول حلقة غير مشاهَدة)، والباقي عند الفتح.
  const airedBySeason = airedPerSeason(tv);
  /* D-1058 — **موسمٌ بصفر حلقات لا يُخفى بعد الآن** (قرارُ أحمد ٢٢ سبتمبر: «مثل التطبيق»): كان `episode_count > 0`
     يُسقط الموسمَ المعلَن الذي لم تُحصَ حلقاتُه بعد، فيرى مستخدمُ الويب مسلسلاً «انتهى» بينما التطبيقُ يقول «قريباً».
     الآن يمرّ كالتطبيق، وسطرُه في المتعقّب يقول ما أُعلن: عددُه إن وُجد، وموعدُه إن وُجد، وإلّا «قريباً» (D-1050). */
  /* 🆕 D-1618 — عملٌ كلُّه في موسمٍ طويل (كونان): أجزاؤه مع رؤوس المواسم — آركاتُ TMDB مخبّأةٌ يوماً، وإلّا مئةٌ مئة */
  const firstEp = firstEpisodeOf(tv);
  const split = await seasonPartsFor(tv.id, tv.seasons, (n) => firstEp.get(n) ?? 1);
  const summaries: SeasonSummary[] = tv.seasons
    .filter((s) => s.season_number >= 1)
    .sort((a, b) => a.season_number - b.season_number)
    .map((s) => ({
      season_number: s.season_number,
      name: s.name,
      episode_count: s.episode_count,
      aired_count: airedBySeason.get(s.season_number) ?? 0,
      /* D-1050 — موعدُ الموسم الذي لم يُبثّ: تاريخُه، وإلّا تاريخُ الحلقة القادمة إن كانت فيه (TMDB تملؤها أوّلاً) */
      air_date:
        s.air_date ??
        (tv.next_episode_to_air && tv.next_episode_to_air.season_number === s.season_number ? tv.next_episode_to_air.air_date : null),
      ...(split && split.season === s.season_number ? { parts: split.parts, first_episode: firstEp.get(s.season_number) ?? 1 } : {}),
    }));

  /* 🔴 🆕 **والترقيمُ المطلق يغيّر أرقامَ الفحص** (D-603): في One Piece
     أوّلُ حلقات «Elbaph» هي ١١٥٦ لا ١ — **وفحصُ ١..aired كان يسأل عن
     مفاتيحَ لا وجودَ لها** فيفتح موسماً خاطئاً. النافذةُ تُشتقّ من
     مجموع سعات المواسم قبله. */
  const absolute = isAbsoluteNumbering(tv);

  // الموسم المفتوح افتراضياً: أول موسم فيه حلقة معروضة لم تُشاهد بعد
  let openSeason = summaries[0]?.season_number ?? null;
  {
    let prev = 0;
    for (const s of summaries) {
      const first = absolute ? prev + 1 : 1;
      let firstUnwatched = 0;
      for (let e = first; e < first + s.aired_count; e++) {
        if (!watched.has(episodeKey(s.season_number, e))) {
          firstUnwatched = e;
          break;
        }
      }
      prev += s.episode_count;
      if (firstUnwatched) {
        openSeason = s.season_number;
        break;
      }
    }
  }

  // لا انتظار لحلقات الموسم هنا: كانت رحلة TMDB تسلسلية ثانية تؤخّر أول
  // بايت من أسخن صفحة (~150–400ms عند فوات الكاش). المتتبّع يحمّلها بنفسه
  // عبر /api/season ويعرض هيكلاً في أثنائها — الترويسة والتبويبات ترسم فوراً

  // نفس الرقم الذي تستخدمه الرئيسية والمكتبة، فلا تختلف النسبة بين الشاشات
  const airedExact = airedEpisodeCount(tv);

  /* غلافي المختار (D-131) يسبق غلاف TMDB — **في صفحتي أنا وحدها**
     (ق٨). النقطة واحدة هنا فلا تتفرّق على البطاقات. */
  const backdrop = backdropUrl(myArt?.backdrop_path ?? tv.backdrop_path);
  const poster = posterUrl(myArt?.poster_path ?? tv.poster_path, "w342");
  const next = tv.next_episode_to_air;

  return (
    /* 🆕 T402 — **عمودان على الحاسوب العريض** (التصميم المعتمد `a_title`، أحمد ١٧ نوفمبر): الترويسةُ بطاقةٌ بعرض
       العمودين، ثمّ التبويباتُ في العمود الرئيسيّ وبطاقةُ الأفعال في عمودٍ جانبيٍّ ثابتٍ يبقى في النظر مع التمرير —
       كان زرُّ «أضف لقائمة» بعرض ١٤٠٠ والتبويباتُ ممدودة (ع5). **وتحت الحاسوب لا شيء تغيّر** (`desk:`). */
    <div className="desk:grid desk:grid-cols-[minmax(0,1fr)_340px] desk:items-start desk:gap-x-8">
      {following && (
        <ShowStatsSync
          stats={[
            {
              tmdbId: tvId,
              total: tv.number_of_episodes ?? airedExact,
              aired: airedExact,
              nextAirDate: next?.air_date ?? null,
            },
          ]}
        />
      )}

      {/* الترويسة مختصرة: القصة والترايلر والمنصّات والآراء في تبويبات،
          فلا يمرّ من يريد الحلقات على أربعة أقسام قبلها */}
      {/* 🆕 **الغلافُ ارتفع والملصقُ معه** (D-399، طلبُ أحمد:
          «والهيدر ارفعه والبوستر كذلك»). **١٧٦px صارت ١٤٤** على
          الجوال و**٢٨٨ صارت ٢٤٠** على العريض، **والفجوةُ تحته ١٢
          لا ١٦** — **فالعنوانُ والأزرارُ صعدت ٣٦px** ودخل أوّلُ
          صفٍّ من المحتوى في الشاشة الأولى. **والملصقُ يبقى مطلّاً
          على الغلاف بنفس المقدار** (`-mt-24`) فلا ينقطع التداخلُ
          الذي يصنع العمق. */}
      {/* 🆕 **الغلافُ ينزل خلف الملصق كلِّه** (D-403، لقطةُ أحمد
          بمستطيلين: «الغلاف حالياً ماخذ المساحة الحمراء فقط، أحتاجه ينزل
          وياخذ المساحة الخضراء كاملة، بحيث يكون البوستر فوقه مو مشكلة»).

          **وما كان قبله:** صندوقٌ بارتفاعٍ ثابت يحمل الصورة، **وصفُّ
          الملصق يُسحب إليه بهامشٍ سالب** — **فالصورةُ تنتهي عند منتصف
          الملصق** والثلثُ الأسفل منه يجلس على خلفيّة الصفحة. **صورةٌ
          مقطوعةٌ في منتصف عنصرٍ يعلوها تُقرأ عطلاً لا عمقاً.**

          **والآن طبقتان لا صندوق**: الغلافُ `absolute inset-0` **يغطّي
          الترويسة كلَّها** — الفراغَ العلويَّ وصفَّ الملصق معاً —
          **والمحتوى فوقه `relative`**. **وارتفاعُ الترويسة صار ارتفاعَ
          ما فيها** لا رقماً يُضبط بيده: الفراغُ العلويّ (`h-36 sm:h-60`)
          زائداً صفَّ الملصق ناقصاً سحبَه. **فلا رقمَ ثالثاً يُصان.**

          ⚠️ **والتدرّجُ صار بمحطّةٍ ثالثة**: القاعُ خلفيّةٌ صافية (فلا
          حدَّ حادّاً فوق الأزرار)، **وعند ٤٠٪ يخفّ إلى ٢٠٪** فتُرى
          الصورةُ خلف الملصق، **والقمّةُ شفّافة.** والنصُّ حيث كان يُقرأ
          يبقى كما كان.

          ⚠️ **و`px-5` لا `px-1`**: الصفُّ صار داخل حاويةٍ ملغيةٍ لحشوة
          التخطيط (`-mx-4`)، **فحشوتُه تُعاد هنا** — ١٦ + ٤ = ٢٠،
          **وهي نفسُها إلى البكسل.** */}
      {/* 🆕 T402 — على الحاسوب بطاقةٌ مستديرةٌ لا شريطٌ ملاصقٌ للحوافّ، والغلافُ بكامل وضوحه وتدرّجٌ من جهة النصّ */}
      <div className="relative -mx-4 -mt-6 mb-3 desk:col-span-2 desk:mx-0 desk:mt-0 desk:mb-6 desk:overflow-hidden desk:rounded-3xl desk:pb-8">
        <div className="absolute inset-0 overflow-hidden">
          {backdrop && (
            <Image
              src={backdrop}
              alt=""
              fill
              priority
              sizes="(max-width: 640px) 100vw, 1440px"
              className="object-cover opacity-45 desk:opacity-100"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[color:var(--background)] via-[color:var(--background)]/20 via-40% to-transparent" />
          {/* 🆕 T402 — الحاسوب: الغلافُ كاملُ الوضوح، فيُقرأ النصُّ بتدرّجٍ بلون الصفحة من جهته (أسودُ في الليل وأبيضُ في
              النهاريّ — الحجّةُ نفسُها التي جعلت الهالةَ من `--background`، D-405) */}
          <div className="absolute inset-0 hidden desk:block bg-gradient-to-r rtl:bg-gradient-to-l from-[color:var(--background)]/90 via-[color:var(--background)]/45 via-55% to-transparent" />
        </div>

        <div className="relative h-36 sm:h-60">
          <DetailTopBar
            title={title}
            locale={locale}
            tmdbId={tvId}
            mediaType="tv"
            posterPath={tv.poster_path}
            initialDropped={followState.dropped}
            art={myArt}
          />
        </div>

        <div className="relative flex gap-4 -mt-24 sm:-mt-28 px-5 desk:gap-6 desk:px-8">
          {/* 🆕 **والملصقُ كبر درجةً** (D-501، طلبُ أحمد: «البوستر كبّره
              شوي»): ١١٢ → ١٢٨ على الجوّال و١٦٠ → ١٧٦ على الواسع —
              **والارتفاعُ يتبعه بنسبة ٢:٣ فيقضم من فراغ الترويسة لا من
              سطرٍ فيها**، والأسطرُ إلى جانبه لم تتغيّر. */}
          <div className="w-32 sm:w-44 shrink-0">
            <div className="relative aspect-[2/3] rounded-poster overflow-hidden ring-1 ring-[color:var(--divider)] bg-surface-2 shadow-[0_18px_44px_rgba(0,0,0,0.55)]">
              {poster && <Image src={poster} alt={title} fill sizes="(max-width: 640px) 128px, 176px" className="object-cover" />}
            </div>
          </div>

          {/* العنوان من قمّة الملصق لا من قاعه — نفس نقلة صفحة الفيلم
              (طلب المالك)، والأنواع صعدت إلى المساحة تحته */}
          <div className="flex-1 min-w-0 self-start pt-0.5">
            {/* 🆕 **وهالةُ العنوان من اللوحة لا من الأسود** (D-405): كانت
              `rgba(0,0,0,0.65)` — **هالةٌ سوداء خلف نصٍّ أسود** في الثيم
              الفاتح، **فتُقرأ لطخةً لا رفعاً.** و`color-mix` تشتقّها من
              `--background` نفسِها: **سوداءُ في الليل وبيضاءُ في النهار
              بلا متغيّرٍ جديد ولا فرعٍ في الشيفرة.** */}
            {/* 🆕 **ونبضُنا على سطر الاسم** (D-418، طلبُ أحمد بسهمٍ من
                السطر إلى الفراغ جنب الاسم: «القلب والنجمة في صف اسم
                العمل»): **كان سطراً رابعاً تحت التقييمات**، **والفراغُ
                جنبَ الاسم أوسعُ ما في الترويسة** — **ورقمان صغيران في
                فراغٍ قائمٍ خيرٌ من سطرٍ يُضاف.** */}
            <div className="flex items-start gap-3">
              <h1 className="hero-halo text-22 sm:text-3xl font-bold leading-tight tracking-tight">
                {title}
              </h1>
              <span className="ms-auto shrink-0 -mt-0.5 desk:hidden">
                {/* 🆕 D-1628 — النبضُ زرٌّ يفتح «من قيّم» (وتقييمي إن لم أقيّم) */}
                <TitleRaters kind="tv" tmdbId={tvId} title={tv.name} posterPath={tv.poster_path} backdropPath={tv.backdrop_path} hearts={pulse.hearts} votes={pulse.votes} avg={pulse.avg} locale={locale} />
              </span>
            </div>
            {/* 🆕 **ولونُ السطر `foreground/85` لا `muted`** (D-501): هذا
                السطرُ يقف على اللوحة لا على خلفيّة الصفحة — **و`muted`
                مصمَّمٌ لنصٍّ ثانويٍّ على سطحٍ هادئ**، فيذوب فوق صورةٍ
                ملوّنة. **والهالةُ معه لا بدلَه**: اللونُ يرفع والظلُّ
                يفصل. */}
            <div className="hero-halo flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-sm text-foreground/85 mt-1.5">
              {/* وسم الأنمي: يعرفه المستخدم من الشارة لا من قراءة الأنواع */}
              {isAnime(tv) && (
                <span className="inline-flex items-center gap-1 text-12 font-bold text-accent bg-accent/12 border border-accent/35 px-2 py-0.5 rounded-full">
                  <Icon name="sparkle-star" size={12} />
                  {t.animeBadge}
                </span>
              )}
              {/* 🆕 **والنوعُ أوّلَ السطر: فيلمٌ أم مسلسل** (D-736، بلاغُ
                  أحمد: «في الأنمي ما هو معقول ما أعرف هذا مسلسل أو فلم»).
                  🔑 **والأنمي هو الذي كشفه**: **بقيّةُ الأعمال يفرزها
                  الملصقُ والاسمُ في ذهن القارئ** — **والأنمي لا**:
                  فيلمُه ومسلسلُه بأسلوب رسمٍ واحدٍ وعالمٍ واحدٍ واسمٍ
                  متسلسل. **وما لا يفرزه الحدسُ يُكتب.**
                  ⚠️ **وأوّلَ السطر لا آخرَه**: **هو أعمُّ ما فيه** —
                  السنةُ والمدّةُ والجنسيّةُ تفاصيلُ عملٍ عرفتَ نوعَه.
                  ⚠️ **ولا سطرَ رابعٌ** (حجّةُ D-419/D-501/D-562 بحرفها):
                  **ترويسةٌ تكبر تدفع القصّةَ خارج الشاشة الأولى.** */}
              <span>{t.typeSeries}</span>
              <span aria-hidden>·</span>
              {tv.first_air_date && <span>{tv.first_air_date.slice(0, 4)}</span>}
              <span aria-hidden>·</span>
              <span>{t.seasonsCount(tv.number_of_seasons)}</span>
              {/* 🆕 **نسبةُ العمل** (D-562، طلبُ أحمد: «بحيث الشخص يعرف
                  اللهجة المستخدمة») — **في سطر الهوية لا في سطرٍ رابع**،
                  **والأوّلُ هو اللهجة** وما بعده شراكةُ إنتاج. */}
              {origins.map((o) => (
                <Fragment key={o}>
                  <span aria-hidden>·</span>
                  <span>{o}</span>
                </Fragment>
              ))}
              {/* 🆕 **والنوعُ الأوّل يذيّل السطر** (D-736، حكمُه بعد أن
                  عُرض عليه الفرقُ بين النوع وكلماتِ الموضوع): **مجّانيٌّ
                  تماماً** — الأنواعُ في ردِّ التفاصيل نفسِه بلغة القارئ،
                  **فلا نداءَ ثانٍ ولا ترجمةَ بأيدينا.**
                  ⚠️ **والأوّلُ وحدَه لا الثلاثة**: **الرقائقُ تحتَه
                  تعرضها كلَّها** — **وسطرُ الهويّة لمحةٌ لا فهرس**،
                  **وثلاثةُ أنواعٍ فيه تدفع الجنسيّةَ إلى سطرٍ ثانٍ**
                  (حجّةُ D-562 بحرفها).
                  🔶 **والتكرارُ مع أوّل رقاقةٍ معلَنٌ ومقبولٌ بحكمه**:
                  **السطرُ يُقرأ قبل أن تصل العينُ إلى الرقائق.** */}
              {tv.genres[0]?.name && (
                <>
                  <span aria-hidden>·</span>
                  <span>{tv.genres[0].name}</span>
                </>
              )}
            </div>

            {/* المصدر والاستوديو من AniList (D-173) — لِما ثبت أنه أنمي وحده،
                وخلف Suspense خاصّته: السلسلة نداءان إلى خدمتين لا نملكهما،
                فلا تُرهن بهما ترويسةُ الصفحة (D-071). وغيابُهما لا يترك فراغاً
                محجوزاً — السطر إمّا يُرسم كاملاً أو لا يوجد أصلاً. */}
            {isAnime(tv) && (
              <div className="hero-halo">
                <Suspense fallback={null}>
                  <AnimeFacts tmdbId={tvId} t={t} />
                </Suspense>
              </div>
            )}

            {/* التقييم سطرٌ مستقلّ تحت البيانات، بشعارَي IMDb وطماطم لا
                بأسمائهما، ومن هذين المصدرين فقط — لا نجمة TMDB (قرار أحمد
                ٨ أغسطس، يُتمّ نقض D-027) */}
            {/* 🆕 **والتصنيفُ العمريُّ يذيّل السطرَ نفسَه** (D-286، طلبُ
                أحمد: «التصنيف العمري حطها في كل صفحات المسلسلات والأفلام»).
                **ولا نداءَ ثالثاً له** — يصل في ردّ OMDb نفسِه. */}
            <div className="hero-halo">
            <Suspense fallback={<HeroRatingsSkeleton />}>
              <HeroRatings
                tvId={tvId}
                /* 🆕 D-414 — جسرُ الاسم والسنة حين لا يعرف TMDB معرّفَ IMDb */
                name={tv.name}
                year={tv.first_air_date ? Number(tv.first_air_date.slice(0, 4)) : null}
                ageLabel={t.ageRating}
                tvImdbIdPromise={imdbIdPromise}
              />
            </Suspense>
            </div>


            {/* ⚖️ 🆕 **وسطرُ الدائرة حُذف** (D-419، شطبَه أحمد بخطٍّ على
                اللقطة): «٤ ممن تتابعهم شاهدوه · ويقيّمونه ٩٫٨» —
                **جملةٌ من سطرين تحت أربعة أسطرٍ من الأرقام**، **وقد صار
                فوقها نبضُنا يقول العددَ والمتوسّطَ في ستّة رموز**
                (D-408). **وحقيقةٌ تُقال مرّتين بصيغتين تُقرأ زحاماً**
                (D-222). **والنصُّ باقٍ في خطّ النشاط حيث لكلِّ صاحبٍ
                اسمُه** — **ولم يُحذف المعنى، حُذف تكرارُه.** */}

            {/* الأنواع صعدت من «معلومات» إلى جنب الملصق — كصفحة الفيلم */}
            {/* 🆕 ⚖️ **والأنواعُ سطرٌ واحدٌ لا يلتفّ، والقنواتُ في طرفِه**
                (D-501، طلبُ أحمد بدائرتين على اللقطة: «نص الجينر فقط
                يكون سطر واحد وممنوع ينزل ويبدأ سطر ثاني، صغّر النص ·
                رموز القنوات خلّها في نفس صف التصنيف»).

                **والالتفافُ كان يكلّف سطراً كاملاً لكلمةٍ واحدة**
                («Animation» وحدَها في سطرٍ ثانٍ) — **وسطرٌ لكلمةٍ في
                ترويسةٍ مزدحمةٍ أغلى من نوعٍ لا يُقرأ.**

                🔑 **وحارسان يجعلان «سطراً واحداً» صحيحاً لا أمنية**:
                الأنواعُ في صندوقٍ `min-w-0 overflow-hidden` **فتُقصّ هي
                عند الضيق**، **والقنواتُ `shrink-0` خارجَه فلا تُقصّ
                أبداً** — **والأولويّةُ لما يقول أين تُشاهِد، لا لما يقول
                إنه كوميديا.** */}
            {(tv.genres.length > 0 || watchWhere) && (
              <div className="mt-2 flex items-center gap-2">
                {tv.genres.length > 0 && (
                  <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-hidden">
                    {tv.genres.slice(0, 4).map((g) => (
                      <span
                        key={g.id}
                        className="shrink-0 whitespace-nowrap text-[10px] leading-none font-medium bg-surface-2 border border-border px-2 py-1 rounded-full"
                      >
                        {g.name}
                      </span>
                    ))}
                  </div>
                )}
                {/* أين يُبثّ — هنا في الترويسة، وقسم المنصّات في «معلومات» حُذف */}
                {watchWhere && (
                  <div className={tv.genres.length > 0 ? "shrink-0 desk:hidden" : "shrink-0 ms-auto desk:hidden"}>
                    <WatchChip
                      options={watchWhere.options}
                      region={watchWhere.region}
                      userRegion={userRegion}
                      locale={locale}
                      links={providerLinks}
                      /* الأصليُّ مع السنة للبحث، والعربيُّ لمنصّةٍ فهرسُها
                         عربيٌّ (شاهد) حين يكون الاسمُ عربيّاً فعلاً */
                      query={{
                        q: `${bestSearchTitle(tv.original_name, tv.name)} ${(tv.first_air_date ?? "").slice(0, 4)}`.trim(),
                        qAr: /[؀-ۿ]/.test(tv.name) ? tv.name : null,
                      }}
                      tmdbId={tvId}
                      mediaType="tv"
                    />
                  </div>
                )}
              </div>
            )}

            {next?.air_date && (
              <div className="mt-2">
                <span className="inline-block text-12 text-accent-2 bg-accent-2/10 border border-accent-2/30 px-2.5 py-1 rounded-lg">
                  {t.nextEpisodeOn(formatDate(next.air_date, t))}
                </span>
              </div>
            )}
            {/* 🆕 T402 — القصّةُ سطران في الترويسة على الحاسوب (`a_title`): هناك متّسعٌ بجانب الملصق، والقصّةُ كاملةً تبقى في «معلومات» */}
            {tv.overview ? (
              <p className="hero-halo mt-3 hidden max-w-2xl text-sm leading-relaxed text-foreground/85 desk:line-clamp-2">{tv.overview}</p>
            ) : null}
          </div>
        </div>
      </div>

      {/* الإجراء الرئيسي كان «أضف لقائمة» + دائرة «شاهدتُه كله»، والمتابعةُ صفّاً في ورقة القوائم — ⚖️ ١٩ نوفمبر: أربعُ خاناتٍ
          كالتطبيق، و«للمشاهدة» خانةٌ في الصفّ لا صفٌّ في الورقة */}
      {/* ⚖️ T402 → ١٩ نوفمبر: بطاقةُ الأفعال غادرت العمودَ الجانبيّ إلى فوق التبويبات (انظر تعليقَ الصفّ أدناه) */}
      {/* 🆕 R257 — **العمودُ الجانبيّ على الحاسوب** (أحمد ١٨ نوفمبر — «أ»، الصورة `title_aside`؛ والأفعالُ خرجت منه في ١٩ نوفمبر): «أين أشاهده» ثمّ
          «تقييمات المجتمع» ثمّ «طاقم العمل» — كان العمودُ بطاقةَ الأفعال وحدها وتحتها فراغٌ بطول الحلقات. والعمودُ كلُّه ثابتٌ مع
          التمرير، وما زاد على الشاشة يُمرَّر داخله. والشعارُ والنبضُ الصغيران في الترويسة يغيبان هنا فلا تُقال المعلومةُ مرّتين.
          والجوّالُ كما هو: بطاقةُ الأفعال في مكانها والبطاقاتُ الثلاث لا تُرسم */}
      <div className="desk:col-start-2 desk:row-start-2 desk:sticky desk:top-6 desk:max-h-[calc(100vh-3rem)] desk:overflow-y-auto desk:space-y-4 [scrollbar-width:none]">
      <div className="hidden desk:block space-y-4">
        {watchWhere ? (
          <WatchChip
              variant="card"
                      options={watchWhere.options}
                      region={watchWhere.region}
                      userRegion={userRegion}
                      locale={locale}
                      links={providerLinks}
                      /* الأصليُّ مع السنة للبحث، والعربيُّ لمنصّةٍ فهرسُها
                         عربيٌّ (شاهد) حين يكون الاسمُ عربيّاً فعلاً */
                      query={{
                        q: `${bestSearchTitle(tv.original_name, tv.name)} ${(tv.first_air_date ?? "").slice(0, 4)}`.trim(),
                        qAr: /[؀-ۿ]/.test(tv.name) ? tv.name : null,
                      }}
                      tmdbId={tvId}
                      mediaType="tv"
                    />
        ) : null}
        <TitleRaters variant="card" kind="tv" tmdbId={tvId} title={tv.name} posterPath={tv.poster_path} backdropPath={tv.backdrop_path} hearts={pulse.hearts} votes={pulse.votes} avg={pulse.avg} locale={locale} />
        <Suspense fallback={null}>
          <TitleCastCard credits={creditsPromise} locale={locale} />
        </Suspense>
      </div>
      </div>

      <div className="min-w-0 desk:col-start-1 desk:row-start-2">
      {/* ⚖️ 🆕 **صفُّ الأفعال فوق التبويبات لا في العمود الجانبيّ** (أحمد ١٩ نوفمبر، الخيار «أ»: «وتكون فوق الحلقات وعن العمل
          والمراجعات») — كالتطبيق؛ والعمودُ الجانبيُّ يبدأ بـ«أين تشاهده». وعلى الجوّال المكانُ نفسُه: بعد الترويسة وقبل التبويبات */}
      <div className="mt-4 px-1 desk:mt-0 desk:px-0 desk:mb-2">
        <TitleActions
          tmdbId={tvId}
          mediaType="tv"
          title={tv.name}
          posterPath={tv.poster_path}
          /* 🆕 D-313 — غلافُ TMDB لا غلافي المختار (حجّةُ D-131) */
          backdropPath={tv.backdrop_path}
          locale={locale}
          initialFollowing={following}
          lists={myLists.map((l) => ({ id: l.id, name: l.name }))}
          containing={inLists}
          episodesTotal={airedExact}
          runtime={null}
          initialDone={airedExact > 0 && watched.size >= airedExact}
          initialFavorite={favs.has(artKey("tv", tvId))}
        />
        {/* 🆕 T822 — **«الموسم ٢ · الحلقة ٥ · وقفت عند 23:10 · Plex»**: سطرُ التطبيق (T821) نفسُه — آخرُ حلقةٍ وقف فيها ولم يختمها */}
        {stopAt ? <StoppedLine text={`${t.seasonEpLine(stopAt.season ?? 0, stopAt.episode ?? 0)} · ${t.stoppedAtFrom(positionClock(stopAt.seconds), positionSourceName(stopAt.source))}`} /> : null}
      </div>
      <DetailTabs
        tabs={[
          {
            key: "episodes",
            label: t.tabEpisodes,
            icon: "list",
            content: (
              /* التقييم صار في تبويب التعليقات والقوائم في زرّ الترويسة —
                 لا شيء يتكرّر مرتين. المتتبّع يعتمد لقطة الخادم داخلياً
                 بلا key: إعادة التركيب كانت تُغلق الموسم المفتوح. */
              <EpisodeTracker
                showTmdbId={tvId}
                /* 🆕 **ليدخل المسلسلُ المكتبةَ من أوّل تأشير** (D-777):
                   القاعدةُ تحتاج اسماً لتكتب صفَّ المتابعة، **والصفحةُ
                   تملكه أصلاً** — فلا نداءَ إضافيٌّ لأجله. */
                showTitle={tv.name}
                showPosterPath={tv.poster_path ?? null}
                showBackdropPath={tv.backdrop_path ?? null}
                initialFollowing={following}
                summaries={summaries}
                initialSeason={openSeason}
                absolute={absolute}
                airedTotal={airedExact}
                defaultRuntime={tv.episode_run_time?.[0] ?? null}
                initialWatched={[...watched]}
                initialEpisodeRatings={[...epRatings.values()]}
                guest={!user}
                accountSkipMode={skipProfile?.skip_mode ?? null}
                locale={locale}
              />
            ),
          },
          {
            key: "info",
            label: t.tabInfo,
            icon: "info",
            content: (
              <div className="space-y-5">
                {/* **«أين أشاهده» حُذف من هنا كاملاً** (D-190، طلب أحمد).
                    الشارةُ في الترويسة صارت الجوابَ الوحيد: رموزُ منصّات
                    الطبقة الأولى بلا أسماء، والضغطُ يفتح JustWatch بكلّ
                    التفاصيل. **وثلاثةُ صفوفٍ تقول اشتراك/تأجير/شراء كانت
                    تجيب سؤالاً لم يُسأل** — من يفتح صفحة عملٍ يريد أن يعرف
                    «أقدر أشاهده؟» لا جدولَ أسعارٍ لا نملكه أصلاً (D-150). */}
                {tv.overview && (
                  <section>
                    <SectionTitle icon="info" className="mb-2">
                      {t.storyTitle}
                    </SectionTitle>
                    <ReadMore text={tv.overview} locale={locale} />
                  </section>
                )}

                {/* الأنواع صعدت إلى الترويسة جنب الملصق — بقي عدّ الحلقات */}
                {tv.number_of_episodes > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-medium text-muted bg-surface-2 border border-border px-3 py-1.5 rounded-full tabular-nums">
                      {t.episodesCount(tv.number_of_episodes)}
                    </span>
                  </div>
                )}

                <Suspense
                  fallback={<div className="skeleton aspect-video rounded-2xl" aria-hidden />}
                >
                  <TrailerSection
                    trailer={trailerPromise}
                    name={title}
                    backdrop={backdrop}
                    locale={locale}
                  />
                </Suspense>

                {/* **الطاقمُ عاد إلى «عن العمل» — ثالثاً لا أوّلاً** (D-203،
                    طلب أحمد: «الأوّل القصة بعده الفيديو بعده كاست»).
                    **والترتيبُ ترتيبُ السؤال:** «عن ماذا؟» ثم «كيف يبدو؟»
                    ثم «من فيه؟». وتفصيلُ النقض في نظيره في صفحة الفيلم —
                    **والصفحتان تتحرّكان معاً دائماً** (تنبيهُ أحمد يومَ
                    تحرّكت إحداهما وحدها). */}
                <Suspense fallback={null}>
                  <CastRail
                    mediaType="tv"
                    tmdbId={tvId}
                    locale={locale}
                    credits={creditsPromise}
                  />
                </Suspense>
              </div>
            ),
          },
          {
            /**
             * 🆕 **تبويبُ المجتمع — ثلاثةٌ صارت واحداً** (D-398، طلبُ أحمد
             * بأربع صور: «اجمع الأخبار والنقاش والراوي في مكان واحد
             * وصممه مثل الصورة»).
             *
             * **نقضٌ مزدوجٌ يُقال باسمه:** «الأخبار» (D-300) و«التعليقات»
             * و«المجتمع» (D-191) — **ثلاثةُ تبويباتٍ جوابُها سؤالٌ واحد**:
             * «ما الذي يُقال عن هذا العمل؟». **وصار الجوابُ قائمةً واحدةً
             * مرتّبةً بالزمن، ورقائقُ ترشّحها.** والحجّةُ كاملةً في رأس
             * `TitleCommunityTab`، **وأثرُها هنا أن الشريطَ صار ثلاثةً
             * لا خمسة** — **وخمسُ خاناتٍ على هاتفٍ خمسُ كلماتٍ مقصوصة.**
             *
             * **وخلف `Suspense`**: ستُّ قراءاتٍ في دفعةٍ واحدة، **فلا
             * تؤخّر رسمَ الترويسة ولا الحلقات** (D-071/D-087).
             */
            key: "community",
            label: t.tabTitleReviews,
            badge: (
              <Suspense fallback={null}>
                <TitleReviewsCount tmdbId={tvId} mediaType="tv" locale={locale} />
              </Suspense>
            ),
            icon: "people",
            content: (
              <Suspense
                fallback={
                  <div className="space-y-4" aria-hidden>
                    <div className="skeleton h-28 rounded-2xl" />
                    <div className="skeleton h-44 rounded-2xl" />
                  </div>
                }
              >
                <TitleCommunityTab
                  tmdbId={tvId}
                  mediaType="tv"
                  title={tv.name}
                  posterPath={tv.poster_path}
                  backdropPath={tv.backdrop_path}
                  locale={locale}
                />
              </Suspense>
            ),
          },
        ]}
      />
      </div>

      {/* الأعمال المرتبطة خارج التبويبات — كصفحة الفيلم. ولا «أجزاء»
          للمسلسلات: `belongs_to_collection` حقلُ أفلامٍ عند TMDB وحدها */}
      {/* **والمسافةُ من هنا لا من داخله** (D-402) — انظر رأسَ المكوّن */}
      <div className="mt-6 desk:col-span-2">
        <Suspense fallback={null}>
          <RelatedTitles
            mediaType="tv"
            tmdbId={tvId}
            /* 🆕 D-410 — بصمةُ العمل تُرتّب المرتبطاتِ بلغته */
            language={tv.original_language}
            genreIds={tv.genres.map((g) => g.id)}
            locale={locale}
          />
        </Suspense>
      </div>
      {/* 🆕 T584 — «حمّل لوبز» لمن وصل بلا حساب (ن٩ · ق٤ «أ»): زرُّ صفحة المراجعة نفسُه، في القاع لا حاجزاً فوق المحتوى */}
      {!user ? <DownloadLoopzBar locale={locale} /> : null}
    </div>
  );
}

/** الترايلر يُبثّ بعد أول رسمة — طلبا TMDB المتسلسلان له لا يؤخّران الصفحة.
    🆕 D-889: **الوعدُ يأتي من الصفحة** (أُطلق مع موجتها) فلا يبدأ الطلبان
    بعد الترويسة بل معها. */
async function TrailerSection({
  trailer: trailerPromise,
  name,
  backdrop,
  locale,
}: {
  trailer: ReturnType<typeof getTrailer>;
  name: string;
  backdrop: string | null;
  locale: Awaited<ReturnType<typeof getT>>["locale"];
}) {
  const trailer = await trailerPromise;
  if (!trailer) return null;
  return <Trailer videoKey={trailer.key} title={name} thumbnail={backdrop} locale={locale} />;
}

/**
 * سطرُ «عن مانغا · استوديو MAPPA» — أو لا شيء (D-173).
 *
 * مكوّن خادمٍ صغير لأن `animeExtras` تنادي خدمتين خارجيتين، ووضعُه خلف
 * `Suspense` يُخرجهما من المسار الحرج للترويسة.
 */
async function AnimeFacts({
  tmdbId,
  t,
}: {
  tmdbId: number;
  t: Awaited<ReturnType<typeof getT>>["t"];
}) {
  const extras = await animeExtras(tmdbId, "tv");
  if (!extras) return null;
  const parts = [
    extras.source ? t.animeSourceLabel(extras.source) : "",
    extras.studio ? t.animeStudioLabel(extras.studio) : "",
  ].filter(Boolean);
  if (parts.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-sm text-muted mt-1">
      {parts.map((p, i) => (
        <span key={p} className="inline-flex items-center gap-2">
          {i > 0 && <span aria-hidden>·</span>}
          <span>{p}</span>
        </span>
      ))}
    </div>
  );
}
