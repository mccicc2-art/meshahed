import { smartBanner } from "@/lib/appLinks";
import type { Metadata } from "next";
import Link from "next/link";
import { displayNameOf, getProfile, getProfileByUsername, getRatingHistogram, getRatingsByGrade } from "@/lib/data";
import { DownloadLoopzBar } from "@/components/DownloadLoopzBar";
import { getT } from "@/lib/locale";
import { num } from "@/core/i18n";
import { countNoun } from "@/core/countNoun";
import { loadProfile } from "@/lib/profileCore";
import { canMessage } from "@/lib/actions";
import { Avatar } from "@/components/Avatar";
import { CoverImage } from "@/components/CoverImage";
import { Icon } from "@/components/Icon";
import { isPlus } from "@/core/plan";
import { PosterCard } from "@/components/PosterCard";
import { PosterGrid } from "@/components/PosterGrid";
import { ProfileStatSheet } from "@/components/ProfileStatSheet";
import { PosterRail, RailItem, seeAllClass } from "@/components/PosterRail";
import { FollowUserButton } from "@/components/FollowUserButton";
import { AccountBadges, AiPill, badgeLabelsOf } from "@/components/AccountIdentity";
import { personaOf } from "@/core/personas";
import { ProfileMenu, MessageUserButton } from "@/components/ProfileMenu";
import { WeeklyRanksDoor } from "@/components/WeeklyRanksDoor";
import { isLoopz } from "@/core/loopz";
import { BackButton } from "@/components/BackButton";
import { PublicListsRail } from "@/components/PublicListsRail";
import { ActivityScreen } from "@/components/ActivityScreen";
import { PageTabs, type PageTab } from "@/components/ui/PageTabs";
import { ShareTitleButton } from "@/components/ShareTitleButton";
import { FeedReviewText } from "@/components/FeedReviewText";
import { RowPoster } from "@/components/ActivityFeed";
import { RowComment } from "@/components/RowComment";
import { LikeButton } from "@/components/LikeButton";
import { timeAgoShort } from "@/core/when";
import { FollowCountButton } from "@/components/ProfilePeeks";
import { FavoritesRail } from "@/components/FavoritesRail";
import {
  PROFILE_SECTIONS,
  profileSectionMeta,
  /* 🔴 **ومفاتيحُ الأقسام من `lib` لا من الزرّ** (D-669): الزرُّ
     `"use client"` **وهذه الصفحةُ خادميّة**، **وقيمةٌ تعبر الحدَّ في
     هذا الاتجاه تصل مرجعَ عميلٍ لا كائناً** — فكانت `sectionKeyOf.artist`
     ترمي `TypeError` وتُسقط الملفَّ كلَّه لمن أشعل صفَّ «فنّانوك». */
  sectionKeyOf,
  orderedProfileTabs,
  kindSectionsOf,
  PROFILE_NUDGE_DOT_HINT,
  PROFILE_NUDGE_HINT,
  type ProfileKind,
  type ProfileSection,
  type ProfileStatKey,
} from "@/core/profilePrefs";
import { SectionReorderButton } from "@/components/SectionReorderButton";
import { SavedListsToggle } from "@/components/SavedListsToggle";
import { ProfileUnblockButton } from "@/components/ProfileUnblockButton";
import { GradesBars } from "@/components/GradesBars";
import { capCards } from "@/core/cardCount";
import { coverBareControl, HEADER_ICON } from "@/components/ui/controls";
import { gradeCountsOf, gradeHistogram, parseGrade, splitReviews, toggleGrade } from "@/core/profileReviews";
import { browseGenreName, groupByGenre } from "@/core/browse";
import { densityVars } from "@/core/density";
import { isThemeId, themeById, themeScopeCss } from "@/core/themes";
import { posterFxCss } from "@/core/posterFx";
import { PosterFxButton } from "@/components/PosterFx";
import { LoopzAccount } from "@/components/LoopzAccount";
import { buildLoopzAccount } from "@/lib/loopzAccount";
import { dateFmt } from "@/core/enDate";
import { activityCaption, activityRail, marksOf, recentByKind, topGenres } from "@/core/profileKinds";
import { ProfileNudge } from "@/components/ProfileNudge";
import { sanitizeUiState } from "@/lib/uiState";

/**
 * 🆕 **مقاسُ صورة الملفّ في درجتين** (D-836).
 *
 * **`AVATAR_LG` هو المقاسُ الجوهريُّ الذي تُطلب به الصورةُ من الخادم**
 * — **يُكتب بالأكبر دائماً** كي لا تُمدَّ صورةُ ٧٤ على دائرةِ ١٠٤.
 * **و`AVATAR_BOX` هو الصندوقُ المرسوم**: ٧٤ على الجوّال و١٠٤ على
 * الشاشة الواسعة، **والحرفُ (لمن لا صورةَ له) ٤٢٪ من الدائرة في
 * الدرجتين** — وهي نسبةُ `Avatar` نفسُها مكتوبةً بأصنافٍ لأن السطرَ
 * تنحّى.
 *
 * ⚠️ **ومن غيّر رقماً هنا غيّر التراكبَ معه**: `-mt` نصفُ الدائرة
 * بحلقتها (٨٠→٤٠، ١١٠→٥٥) — **قاعدةُ D-547 بحرفها.**
 */
const AVATAR_LG = 104;
const AVATAR_BOX =
  "w-[74px] h-[74px] text-[31px] lg:w-[104px] lg:h-[104px] lg:text-[44px]";

/**
 * صفحة المستخدم العامة — بهيئة الرئيسية نفسها.
 *
 * من يفتح ملفّ شخصٍ يرى ما يراه ذلك الشخص في رئيسيته: الغلاف الممتدّ
 * والهوية فوقه، ثم صفّ الأرقام والمستوى، ثم صفوف أعماله. الفرق الوحيد
 * أن أدوات المالك (الإعدادات والجرس) يحلّ محلّها زرّ المتابعة.
 *
 * القراءة عبر دوال definer محدودة (supabase/security2.sql) لا بفتح
 * الجداول: هذا تطبيقٌ اجتماعي ومكتبتك ملفّك، لكن الأعداد والملصقات فقط
 * هي ما يخرج — لا صفوف الحلقات ولا أوقات المشاهدة.
 */
const STAT_ORDER = ["order-1", "order-2", "order-3", "order-4"] as const;

/**
 * 🆕 ن٨ — **معاينةُ الملفّ في واتساب وX**: كان رابطُ الملفّ يظهر بصورة لوبز العامّة. الآن الصورةُ وجهُه واسمُه وشخصيّتُه وأرقامُه
 * (`/s/og/u`) — والحسابُ الخاصُّ اسمُه وصورتُه فقط. العنوانُ لا يتغيّر في تبويب المتصفّح: البطاقةُ وحدَها (كصفحة العمل).
 */
export async function generateMetadata({ params }: { params: Promise<{ username: string }> }): Promise<Metadata> {
  const handle = decodeURIComponent((await params).username);
  const [{ locale }, p] = await Promise.all([getT(), getProfileByUsername(handle).catch(() => null)]);
  if (!p) return {};
  const l = locale === "en" ? "en" : "ar";
  const name = displayNameOf(p, "Loopz");
  /* 🆕 T956 (أحمد ١٢ ديسمبر: «اكتب عربي») — «لوبز» بالعربيّة، وعلامةُ الاتّجاه (U+200F) أوّلَ السطر: اسمٌ لاتينيٌّ في أوّله كان يجعل
     واتساب يرسم السطرَ من اليسار فيُقرأ «Loopz على Mesh» */
  const title = l === "ar" ? `\u200F${name} على لوبز` : `${name} on Loopz`;
  /* 🆕 T948 (أحمد ١٢ ديسمبر بلقطة واتساب: «احذفها») — **بلا سطر وصف**: العنوانُ والصورةُ يكفيان (نهجُ القوائم، T874). و`description: null`
     صريحاً، وإلّا بقي وصفُ التخطيط العامّ في `<meta name="description">` وأخذه واتساب مكانه */
  /* 🆕 T828 — من `/s/og` لا `/api/og` (`robots.txt` يمنع `/api/` فكان X يعرض الملفَّ بلا صورة)، وبحروفٍ صغيرة: بابُ `/s/og` لا يقبل
     غيرَها، والبحثُ عن الاسم لا يفرّق بين الحالتين أصلاً (`getProfileByUsername`) */
  const image = `/s/og/u/${encodeURIComponent((p.username ?? p.id).toLowerCase())}?l=${l}`;
  return {
    description: null,
    openGraph: { title, type: "profile", images: [{ url: image, width: 1200, height: 630 }] },
    twitter: { card: "summary_large_image", title, images: [image] },
    /* 🆕 T874 — شريطُ آبل الذكيّ يفتح الملفَّ نفسَه في التطبيق */
    itunes: smartBanner(`/u/${encodeURIComponent(p.username ?? p.id)}`),
  };
}

export default async function PublicProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ username: string }>;
  searchParams: Promise<{ tab?: string; view?: string; grade?: string; all?: string; scope?: string }>;
}) {
  /* 🆕 **البروفايلُ مفتوحٌ للزائر** (D-627): البوّابةُ سقطت — `me` يبقى
     قابلاً للفراغ، وكلُّ القراءات الشخصيّة (علاقةُ المتابعة، إعجاباتي،
     مكتبتي) ذاتيّةُ الحراسة تعود false/فارغةً للزائر عبر RLS، وأزرارُ
     الكتابة يردّها `requireUser` حتى تأتي بوّابةُ المرحلة الثانية. */

  const { locale, t } = await getT();
  const { username } = await params;
  /* **التبويبُ في الرابط لا في حالةِ عميل** (D-438، نمطُ `/news`): الصفحةُ
     خادميّةٌ كلُّها، **وتبويبٌ يُفتح برابطٍ يُشارَك ويُفهرَس ويعود إليه
     زرُّ الرجوع** — وحالةُ عميلٍ لا تفعل واحدةً منها. */
  const { tab: rawTab, grade: rawGrade, all: rawAll, scope: rawScope } = await searchParams;

  /* 🆕 Phase 11-N · N0 — القراءةُ والاشتقاقُ في `lib/profileCore.ts` (نفسُها التي يصوغ منها `/api/v1/profile` حمولةَ التطبيق) */
  const core = await loadProfile(decodeURIComponent(username), locale);
  if (!core) {
    return <p className="text-center text-muted py-24">{t.userNotFound}</p>;
  }
  const {
    me,
    profile,
    isMe,
    prefs,
    canView,
    blocked,
    myLibKeys,
    myState,
    activityItems,
    bioText,
    weeklyRanks,
    xHandle,
    xUrl,
    tvFollows,
    animeFollows,
    movieFollows,
    artistsOrdered,
    listsOrdered,
    favAnime,
    favShows,
    favMovies,
    favKeys,
    favOrder,
    topRated,
    reviewsNewest,
    shows,
    anime,
    stats,
    relation,
    publicLists,
    favListId,
    reviewLikes,
    savedLists,
    followGenres,
    favorites,
  } = core;
  /* 🆕 D-1563 — **ملفُّ شخصيّةٍ من شخصيّات لوبز AI**: الاسمُ والوصفُ بلغة القارئ (الملفُّ في القاعدة عربيٌّ وحدَه)،
     وتبويبُ «مراجعات» وحدَه (لا مكتبةَ لها ولا قوائم)، وسطرُ الشرح الكامل تحت الوصف (قرار أحمد «١أ») */
  const persona = personaOf(profile.id);
  /* 🆕 T690 — **حسابُ لوبز صفحتُه الخاصّة** (التصميم «د»، الدفعة الثالثة) */
  if (isLoopz(profile.id)) {
    const a = await buildLoopzAccount({ locale, t });
    return (
      <LoopzAccount
        t={t}
        locale={locale}
        a={a}
        profileId={profile.id}
        bio={bioText}
        followers={stats.followers}
        following={relation.following}
        signedIn={!!me}
        isMe={isMe}
        lists={listsOrdered}
        tab={rawTab === "lists" || rawTab === "about" ? rawTab : "news"}
        scope={rawScope === "mine" || rawScope === "all" ? rawScope : null}
      />
    );
  }
  /* 🆕 T690 — ثيمُ صاحب الملفّ (نسخةُ `profile_prefs.theme`) لزائره، وفلاترُ ملصقاته لكلّ من يراه */
  const ownerTheme = !isMe && !persona && isThemeId(prefs.theme) ? themeById(prefs.theme) : null;
  const pfxCss = persona ? "" : posterFxCss(prefs.posterFx, [...animeFollows.map((f) => f.tmdb_id), ...favAnime.map((f) => f.tmdb_id)]);
  const pl = locale === "ar" ? "ar" : "en";
  const displayName = persona ? persona.name[pl] : displayNameOf(profile, t.anonymousUser);
  /* 🆕 D-1380 — «رسالة» تتبع البوّابَ (`can_message`) لا المتابعةَ المتبادلة: لغيري وحدي، وللمسجَّل وحده */
  const canMsg = isMe ? null : await canMessage(profile.id);

  /* ⚖️ 🆕 **البطاقةُ صارت ثلاثَ خاناتٍ داخل إطار** (D-561، تصميمُ
     أحمد: «Movies · Shows · Full statistics ›»، ونقضٌ مُعلَنٌ لأربعةِ
     D-438).

     **ولماذا سقط رقمان:** «تقييمات» و«قوائم» **صارا عدّادَين على
     تبويبَيهما** (`PageTabs.count`) — **والرقمُ مرّتين في شاشةٍ
     واحدةٍ لا يقول ضعفَ ما يقوله مرّةً** (D-374 من جهته المقابلة).
     **وما بقي هو ما لا تبويبَ له**: مسلسلاتُه وأفلامُه.

     ⚠️ **والخانةُ الثالثةُ بابٌ لا رقم** — **و`/stats` تقرأ صاحبَ
     الجلسة لا صاحبَ الصفحة**، **فبابٌ يفتح إحصائياتي في صفحةِ غيري
     يكذب** (D-217). **فهو لي وحدي، ولزائرِ ملفّي رقمُ تقييماتِه
     مكانَه** — **رقمٌ لا بابَ له في صفحته.** */
  /* ⚖️ 🆕 ~~والبطاقةُ صارت أربعَ خاناتٍ للجميع (D-601)~~ — **نُقضت
     بحكمه بعد يومٍ واحد** (D-610، بلقطاتٍ ثلاث: «هذي رجّعها مثل
     التصميم الي قبل: مسلسلات · أفلام · جميع الإحصائيات»): **البطاقةُ
     عادت بطاقةَ D-561 بعينها** — ثلاثُ خاناتٍ في إطار، والخانةُ
     الثالثةُ بابُ «الإحصائيات الكاملة» لصاحبها ورقمُ التقييمات
     لزائره (`/stats` تقرأ صاحبَ الجلسة — D-217)، **والحلقاتُ عادت
     إلى صفحة الإحصائيات وحدَها.** */
  /* ⚖️ **والمسلسلاتُ قبل الأفلام باقيةٌ** (D-602، حكمُه: «مسلسلات ثم
     أفلام — الكل») — العائدُ شكلُ D-561 لا ترتيبُها. */
  /* ⚖️ 🆕 **والبطاقةُ صارت شكلاً واحداً لكلِّ الحسابات** (D-650، طلبُ
     أحمد: «كل الحسابات خلي الكارد الأساسي فيها مسلسلات أفلام
     احصائيات»): **كانت شكلين** — خانتان وبابٌ لصاحبها، وثلاثُ خاناتٍ
     ثالثتُها التقييماتُ لزائره — **وشكلان لبطاقةٍ واحدةٍ خللٌ**
     (D-145)، **وزائرٌ لم يكن يجد باباً إلى إحصائياتِ من يزور أصلاً.**
     ⚠️ **وخانةُ التقييمات سقطت**: عدَّها باقٍ في تبويب «مراجعات»
     نفسِه — **وثلاثةٌ هي التي طُلبت، ورابعةٌ زيادةٌ على الطلب** (درسُ
     D-644 بحرفه). */
  /* ترتيبُ خانات البطاقة باختيار صاحبها (`statsPick`) — أصنافٌ مكتوبةٌ حرفاً كي يراها Tailwind، لا `order-${n}` مركَّبة */
  const statsPick = prefs.statsPick;
  const statsDoor = statsPick.includes("stats");
  const headerStats = [
    {
      key: "shows",
      icon: "tv" as const,
      value: tvFollows.length,
      /* 🆕 T469 — اسمُ المعدود يتبع العدد (`countNoun`)، كما في الرئيسيّة والتطبيق */
      label: countNoun(locale, "shows", tvFollows.length, t.shortShows),
    },
    {
      key: "movies",
      icon: "film" as const,
      value: movieFollows.length,
      /* 🆕 T469 — اسمُ المعدود يتبع العدد (`countNoun`)، كما في الرئيسيّة والتطبيق */
      label: countNoun(locale, "movies", movieFollows.length, t.shortMovies),
    },
    /* 🆕 **وخانةٌ ثالثةٌ للأنمي** (D-941c) — ⚖️ نقضٌ لذيل D-650 («ثلاثةٌ هي التي
       طُلبت، ورابعةٌ زيادةٌ على الطلب») **بطلبٍ صريحٍ من صاحبه**؛ رمزُها
       واسمُها من سجلّ الأقسام نفسِه (`torii` منذ T378 · `discoverTabAnime`). */
    {
      key: "anime",
      icon: "torii" as const,
      value: animeFollows.length,
      label: t.discoverTabAnime,
    },
  ];

  /* 🆕 **وترتيبُ الشبكتين أبجديٌّ** (D-645، بلاغُ أحمد: «تطلع له الأفلام
     والمسلسلات بالكامل مرتّبة حسب التصنيف والأحرف»).
     🔴 **والتصنيفُ لا يمكن اليوم ولا يُزوَّر**: **لا عمودَ تصنيفٍ لأيِّ
     عملٍ في القاعدة** — `favorite_genres` ذوقُ العضو لا تصنيفُ عملِه —
     **وجلبُه من TMDB وقتَ الرسم خمسون نداءً لصفحةٍ واحدة** (وهو ما
     منعته D-580). **فشُحن الأحرفُ وحدَها، وقيل ذلك.**
     ⚠️ **وأدواتُ الترتيب تتجاهل أداةَ التعريف الإنجليزيّة** («The Boys»
     تحت B): **قائمةٌ نصفُها تحت حرف T لا تُقرأ مرتَّبة.**
     **ولا تُمَسّ «ال» العربيّة** — **ليست أداةً دائماً**، **وقصُّ حرفين
     من كلِّ عنوانٍ عربيٍّ يفسد أكثرَ ممّا يرتّب.**
     ⚠️ **والمقارنةُ بلغة القارئ** (`localeCompare`) لا بترتيب البايت. */
  const collator = new Intl.Collator(locale === "ar" ? "ar" : "en", {
    sensitivity: "base",
    numeric: true,
  });
  const sortKey = (title: string) =>
    title.trim().replace(/^(the|a|an)\s+/i, "");
  const byTitle = <T extends { title: string }>(a: T, b: T) =>
    collator.compare(sortKey(a.title), sortKey(b.title));

  /* 🆕 **شبكتا «كلِّ مسلسلاته» و«كلِّ أفلامه»** (D-644) — تُرسمان على
     الخادم وتُمرَّران إلى الورقة، **فلا تعبر ملصقاتُ الخادم الحدَّ إلى
     العميل** (درسُ `PosterCard` في D-238).
     ⚠️ **وبلا سقفِ `cap`**: السقفُ تفضيلُ عرضٍ للرفوف (D-152)،
     **وبابٌ اسمُه «كلُّ أفلامه» يقصّها يكذب.** */
  /* 🆕 **والتصنيفُ صار ممكناً فشُحن** (D-648، تمامُ طلبِ أحمد: «مرتّبة
     حسب التصنيف والأحرف»): **العمودُ `follows.genres` يحمله الآن**
     (الهجرة ١٤٢)، **والاسمُ من `BROWSE_GENRES` القائمة** — **فلا سجلَّ
     تصنيفاتٍ ثانٍ يُكتب** (القاعدة ٣/D-145).
     ⚠️ **وما لم يُقرأ بعدُ يقع في «أخرى»** ولا يُدّعى أنه بلا نوع —
     **والتعبئةُ الخلفيّةُ تُفرغها** (`/api/genres`).
     ⚠️ **ولا عنوانَ لمجموعةٍ واحدة**: مكتبةٌ كلُّها في «أخرى» تُقرأ
     قائمةً أبجديّةً كما كانت، **وعنوانٌ فوق كلِّ ما في الصفحة زينةٌ
     تدّعي تصنيفاً.** */
  const genresOfKey = (media: "tv" | "movie", id: number) =>
    followGenres.get(`${media}-${id}`) ?? null;

  const groupedGrid = <T extends { title: string }>(
    rows: readonly T[],
    genresOf: (r: T) => number[] | null,
    card: (r: T) => React.ReactNode,
  ) => {
    const groups = groupByGenre(rows, genresOf, byTitle);
    if (groups.length <= 1) {
      return (
        <PosterGrid>{[...rows].sort(byTitle).map((r) => card(r))}</PosterGrid>
      );
    }
    return (
      <div className="space-y-5">
        {groups.map((g) => (
          <section key={g.genre?.slug ?? "other"}>
            <h3 className="text-14 font-bold mb-2 text-muted">
              {g.genre ? browseGenreName(g.genre, locale) : t.genreOther}
            </h3>
            <PosterGrid>{g.rows.map((r) => card(r))}</PosterGrid>
          </section>
        ))}
      </div>
    );
  };

  /* **شبكتان من قالبٍ واحد**: «كلُّ مسلسلاته» و«كلُّ أنميه» (D-941c) — الخانةُ
     التي تعدّ صفّاً تفتح الصفَّ نفسَه كاملاً، لا أكثر. */
  const tvGrid = (rows: typeof shows) =>
    groupedGrid(
      rows,
      (i) => genresOfKey("tv", i.id),
      (i) => (
        <PosterCard
          key={`gs-${i.id}`}
          href={`/show/${i.id}`}
          title={i.title}
          posterPath={i.posterPath}
          progress={i.progress}
          next={i.next ? `S${i.next.s} E${i.next.e}` : undefined}
        />
      ),
    );
  const showsGrid = tvGrid(shows);
  const animeGrid = tvGrid(anime);
  const moviesGrid = groupedGrid(
    movieFollows,
    (f) => genresOfKey("movie", f.tmdb_id),
    (f) => (
      <PosterCard
        key={`gm-${f.tmdb_id}`}
        href={`/movie/${f.tmdb_id}`}
        title={f.title}
        posterPath={f.poster_path}
      />
    ),
  );

  /** كل قسمٍ يُبنى مرّةً هنا، ويُرسم أعلاه بترتيب صاحبه — والفارغ `null`
      فلا يترك عنواناً بلا محتوى */
  /* سقفُ المستخدم يُطبَّق هنا لا في كل صفٍّ على حدة (D-152): `capCards`
     تأخذ الأصغر من سقف الصفّ وسقفه، فالافتراضي `full` لا يغيّر شيئاً */
  const cap = (rowCap: number) => capCards(rowCap, prefs.cards);

  /* نفس سجلّ شاشة التخصيص — لا خريطةَ ثانية تنحرف عنها (D-152) */
  const hiddenMeta = profileSectionMeta(t);

  /* ===== 🆕 T892 — شاراتُ الملصقات وتبويباتُ الأنواع ونشاطُه (تصميمُ أحمد ٩ ديسمبر) — من `core/profileKinds` الذي يقرؤه التطبيقُ
     والخادمُ أيضاً: القسمةُ بالنوع والتصنيفان ونسبتُهما والشارةُ حسابٌ واحدٌ لثلاثة قرّاء ===== */
  const animeSet = new Set([...animeFollows, ...favAnime].map((f) => `tv-${f.tmdb_id}`));
  const marks = marksOf([...topRated, ...reviewsNewest].map((r) => ({ media_type: r.media_type, tmdb_id: r.tmdb_id, rating: r.rating ?? null, review: r.review ?? null })));
  const markOf = (media: "tv" | "movie", id: number) => {
    const m = marks.get(`${media}-${id}`);
    return m ? { rating: m.rating != null ? num(m.rating, locale) : null, review: m.review } : undefined;
  };
  const actRows = activityItems.map((a) => ({
    kind: a.kind,
    at: a.at,
    media_type: a.mediaType,
    tmdb_id: a.tmdbId,
    title: a.title,
    poster: a.poster,
    season: a.season ?? null,
    episode: a.episode ?? null,
    list_name: a.listName ?? null,
  }));
  const titleHref = (media: "tv" | "movie", id: number) => `/${media === "tv" ? "show" : "movie"}/${id}`;
  /** ملصقٌ بشارته وسطرٍ تحته إن كان — صفُّ «النشاط» و«آخر المشاهدات» */
  const actCard = (r: (typeof actRows)[number], recent: boolean, progress?: number) => (
    <RailItem key={`act-${r.media_type}-${r.tmdb_id}`}>
      <PosterCard href={titleHref(r.media_type, r.tmdb_id)} title={r.title} posterPath={r.poster} progress={progress} mark={markOf(r.media_type, r.tmdb_id)} />
      <p className="mt-1 text-12 text-muted text-center truncate">{activityCaption(r, t, recent)}</p>
    </RailItem>
  );
  const overviewActivity = activityRail(actRows);
  const recentRows = recentByKind(actRows, animeSet);
  type KindItem = { media_type: "tv" | "movie"; tmdb_id: number; title: string; poster_path: string | null; progress?: number; next?: { s: number; e: number } | null; genres: number[] | null };
  const kindItems: Record<ProfileKind, KindItem[]> = {
    series: shows.map((i) => ({ media_type: "tv" as const, tmdb_id: i.id, title: i.title, poster_path: i.posterPath, progress: i.progress, next: i.next, genres: genresOfKey("tv", i.id) })),
    movies: movieFollows.map((f) => ({ media_type: "movie" as const, tmdb_id: f.tmdb_id, title: f.title, poster_path: f.poster_path, genres: genresOfKey("movie", f.tmdb_id) })),
    anime: anime.map((i) => ({ media_type: "tv" as const, tmdb_id: i.id, title: i.title, poster_path: i.posterPath, progress: i.progress, next: i.next, genres: genresOfKey("tv", i.id) })),
  };
  const kindCard = (x: { media_type: "tv" | "movie"; tmdb_id: number; title: string | null; poster_path: string | null; progress?: number; next?: { s: number; e: number } | null }, key: string) => (
    <PosterCard
      key={key}
      href={titleHref(x.media_type, x.tmdb_id)}
      title={x.title ?? "—"}
      posterPath={x.poster_path}
      progress={x.progress}
      next={x.next ? `S${x.next.s} E${x.next.e}` : undefined}
      mark={markOf(x.media_type, x.tmdb_id)}
    />
  );
/* T893 («ب») — النسبةُ وسببُها: «٤٠٪ · ٢٠ من ٥٠ مسلسل» — توأمُ التطبيق */
  const share = (g: { pct: number; count: number; total: number }, kind: ProfileKind) =>
    t.profileGenreShare(`${num(g.pct, locale)}${locale === "ar" ? "٪" : "%"}`, num(g.count, locale), num(g.total, locale), kind);
  /**
   * 🆕 T892 — **تبويبُ نوع** (مسلسلات · أفلام · أنمي) — توأمُ `KindPane` في التطبيق: المفضّلة · آخر المشاهدات · أعلى تصنيفين بنسبتهما ·
   * أعلى التقييمات · بقية الأعمال، بترتيب صاحبها (`kindSections`)؛ والقسمُ الفارغُ يسقط كلُّه.
   */
  const kindPane = (kind: ProfileKind) => {
    const items = kindItems[kind];
    const favs = kind === "series" ? favShows : kind === "movies" ? favMovies : favAnime;
    const prog = new Map(items.map((x) => [`${x.media_type}-${x.tmdb_id}`, x.progress ?? 0] as const));
    const genres = topGenres(items, locale === "ar" ? "ar" : "en");
    const blocks: React.ReactNode[] = [];
    for (const sec of kindSectionsOf(prefs, kind)) {
      if (sec === "favorites" && favs.length)
        blocks.push(
          <PosterRail key={sec} deskRail icon="heart" title={t.profileTabFavorites}>
            {favs.map((f) => <RailItem key={`kf-${f.media_type}-${f.tmdb_id}`}>{kindCard(f, "c")}</RailItem>)}
          </PosterRail>,
        );
      if (sec === "recent" && recentRows[kind].length)
        blocks.push(
          <PosterRail key={sec} deskRail icon="clock" title={t.profileRecentWatched}>
            {recentRows[kind].map((r) => actCard(r, true, prog.get(`${r.media_type}-${r.tmdb_id}`)))}
          </PosterRail>,
        );
      if (sec === "genre1" || sec === "genre2") {
        const g = genres[sec === "genre1" ? 0 : 1];
        if (g?.items.length)
          blocks.push(
            <PosterRail key={sec} deskRail icon="sparkles" title={g.name} action={<span className="text-13 font-semibold text-muted tabular-nums whitespace-nowrap">{share(g, kind)}</span>}>
              {g.items.map((x) => <RailItem key={`kg-${x.media_type}-${x.tmdb_id}`}>{kindCard(x, "c")}</RailItem>)}
            </PosterRail>,
          );
      }
      if (sec === "rest" && items.length)
        blocks.push(
          <section key={sec}>
            <h2 className="flex items-center gap-2 text-17 font-bold mb-3">
              <Icon name="grid" size={16} className="text-accent" />
              {t.profileRestOf}
            </h2>
            <PosterGrid>{[...items].sort(byTitle).map((x) => kindCard(x, `kr-${x.media_type}-${x.tmdb_id}`))}</PosterGrid>
          </section>,
        );
    }
    return blocks.length ? <div className="space-y-3">{blocks}</div> : <p className="text-center text-muted py-16 text-sm">{t.profileEmptyKind}</p>;
  };
  /* 🆕 T892 — تنبيهُ «صفحتك صارت أقساماً» لصاحب الملفّ — من `ui_state.hints` كالتطبيق (يُقرأ مرّةً في أيّ جهاز فلا يعود في غيره) */
  const myHints = isMe && !persona ? sanitizeUiState((await getProfile())?.ui_state).hints : null;
  const nudgeOn = !!myHints && !myHints.includes(PROFILE_NUDGE_HINT);
  const nudgeDot = !!myHints && !myHints.includes(PROFILE_NUDGE_DOT_HINT);

  const sections: Record<ProfileSection, React.ReactNode> = {
    /* 🆕 T892 — «النشاط» أوّلَ النظرة العامّة: آخرُ ما شاهده (حتى الحلقة) أو قيّمه أو راجعه، وسطرٌ تحت كلِّ ملصق */
    activity:
      overviewActivity.length > 0 ? (
        <PosterRail deskRail title={t.communityTabMine}>{overviewActivity.map((r) => actCard(r, false))}</PosterRail>
      ) : null,
    shows:
      shows.length > 0 ? (
        <PosterRail
          /* R260 — على الحاسوب صفٌّ بمقاس المكتبة (سبعةٌ وربع) يُقلَّب بالسهم ويُسحب بالفأرة — كرفوف مكتبتي (R256) */
          deskRail
          title={t.shortShows}
          /* 🆕 **مقبضُ الترتيب لصاحب الصفحة** (D-581) — نفسُ مقبض
             المفضّلة بالبكسل، والكاتبُ `profile_prefs.sectionOrder` */
          action={
            isMe ? (
              <SectionReorderButton
                section="shows"
                locale={locale}
                items={tvFollows.map((f) => ({
                  tmdb_id: f.tmdb_id,
                  media_type: "tv" as const,
                  title: f.title,
                  poster_path: f.poster_path,
                }))}
              />
            ) : undefined
          }
        >
          {shows.slice(0, cap(shows.length)).map((i) => (
            <RailItem key={`s-${i.id}`}>
              <PosterCard
                href={`/show/${i.id}`}
                title={i.title}
                posterPath={i.posterPath}
                progress={i.progress}
                next={i.next ? `S${i.next.s} E${i.next.e}` : undefined}
                mark={markOf("tv", i.id)}
              />
            </RailItem>
          ))}
        </PosterRail>
      ) : null,

    movies:
      movieFollows.length > 0 ? (
        <PosterRail
          deskRail
          title={t.shortMovies}
          action={
            isMe ? (
              <SectionReorderButton
                section="movies"
                locale={locale}
                items={movieFollows.map((f) => ({
                  tmdb_id: f.tmdb_id,
                  media_type: "movie" as const,
                  title: f.title,
                  poster_path: f.poster_path,
                }))}
              />
            ) : undefined
          }
        >
          {movieFollows.slice(0, cap(movieFollows.length)).map((f) => (
            <RailItem key={`m-${f.tmdb_id}`}>
              {/* بلا شارة «شوهد» وبلا خيط التقدم الأخضر (طلب أحمد) —
                  الملصق وحده؛ حالته عند صاحبه شأنه */}
              <PosterCard
                href={`/movie/${f.tmdb_id}`}
                title={f.title}
                posterPath={f.poster_path}
                mark={markOf("movie", f.tmdb_id)}
              />
            </RailItem>
          ))}
        </PosterRail>
      ) : null,

    /* 🆕 **«أنمي» — صفُّ «مسلسلات» بعينه لِما وُسم أنمي** (D-941): نفسُ
       البطاقة ونفسُ خيط التقدّم ونفسُ مقبض الترتيب (`section="anime"`)،
       **والفارغُ `null`** فمن لا أنمي عنده لا يرى عنواناً بلا ملصقات. */
    anime:
      anime.length > 0 ? (
        <PosterRail
          deskRail
          title={t.discoverTabAnime}
          action={
            isMe ? (
              <SectionReorderButton
                section="anime"
                locale={locale}
                items={animeFollows.map((f) => ({
                  tmdb_id: f.tmdb_id,
                  media_type: "tv" as const,
                  title: f.title,
                  poster_path: f.poster_path,
                }))}
              />
            ) : undefined
          }
        >
          {anime.slice(0, cap(anime.length)).map((i) => (
            <RailItem key={`a-${i.id}`}>
              <PosterCard
                href={`/show/${i.id}`}
                title={i.title}
                posterPath={i.posterPath}
                progress={i.progress}
                next={i.next ? `S${i.next.s} E${i.next.e}` : undefined}
                mark={markOf("tv", i.id)}
              />
            </RailItem>
          ))}
        </PosterRail>
      ) : null,

    /* «فنّانوك» صفٌّ لا شبكة: البروفايل كلّه صفوف، والشبكة هنا لغةٌ
       بصرية ثانية لنفس المحتوى. وبلا سطر «شاهدتَ له ٧ أعمال» — ذاك
       العدد يُحسب من سجلّ **مشاهدتك أنت** (D-128)، وكتابتُه في صفحة
       غيرك كذبٌ صريح، وحسابُه له ثلاثون نداءً لا تُدفع في صفحةٍ عامة */
    artists:
      artistsOrdered.length > 0 ? (
        <PosterRail
          title={t.shortArtists}
          action={
            isMe ? (
              <SectionReorderButton
                section="artists"
                locale={locale}
                items={artistsOrdered.map((a) => ({
                  key: sectionKeyOf.artist(a.person_id),
                  title: a.name ?? "—",
                  poster_path: a.profile_path,
                  fallbackIcon: "people" as const,
                }))}
              />
            ) : undefined
          }
        >
          {artistsOrdered.slice(0, cap(artistsOrdered.length)).map((a) => (
            <RailItem key={`a-${a.person_id}`}>
              <PosterCard
                href={`/person/${a.person_id}`}
                title={a.name ?? "—"}
                posterPath={a.profile_path}
                posterSize="w185"
                fallbackIcon="people"
              />
            </RailItem>
          ))}
        </PosterRail>
      ) : null,

    /* قوائمه المعلنة (D-068) — صنعُه بعد متابعاته وقبل أحكامه. بطاقة
       اكتشف نفسها بلا سطر صاحبٍ (الصفحة كلّها صفحته)، والرابط إلى
       /lists/[id] حيث زرّ «أضِفها إلى قوائمي» */
    /* 🗑️ ⚖️ **والمفتاحُ الفارغُ سقط معها** (D-658): كانت `null` هنا
       لتبقى في سجلِّ الأقسام لأجل شاشة التخصيص — **وقد صارت تبويباً
       بمفتاحه، فلا حاجةَ لظلٍّ في سجلٍّ آخر.** */

    lists: (
      <PublicListsRail
        lists={listsOrdered}
        locale={locale}
        title={t.profileListsRail}
        action={
          isMe ? (
            <SectionReorderButton
              section="lists"
              locale={locale}
              items={listsOrdered.map((l) => ({
                key: sectionKeyOf.list(l.id),
                title: l.name,
                /* أوّلُ ملصقات البطاقة — الوجهُ الذي يعرفه من بطاقتها */
                poster_path: l.posters[0] ?? null,
                fallbackIcon: "list" as const,
              }))}
            />
          ) : undefined
        }
      />
    ),

    ratings:
      topRated.length > 0 ? (
        <PosterRail deskRail title={t.profileTopRated}>
          {topRated.slice(0, cap(16)).map((r) => (
            <RailItem key={`r-${r.media_type}-${r.tmdb_id}`}>
              <PosterCard
                href={`/${r.media_type === "tv" ? "show" : "movie"}/${r.tmdb_id}`}
                title={r.title ?? "—"}
                posterPath={r.poster_path}
                /* T892 — شارةُ الملصق الموحّدة بدل «★ ٨/١٠» */
                mark={markOf(r.media_type, r.tmdb_id)}
              />
            </RailItem>
          ))}
        </PosterRail>
      ) : null,
  };

  /* ===== التبويبات (D-438) =====
     **أربعةٌ: نظرةٌ عامة · نشاط · مراجعات · قوائم** — **و«نظرة عامة» هي
     صفحتُه القديمة بترتيب صاحبها** (D-129) فلا يفقد أحدٌ قسماً خصّصه.
     **والثلاثةُ الباقية ليست بياناتٍ جديدة**: نشاطُه تقييماتُه بالزمن،
     ومراجعاتُه ما كتب فيه سطراً، وقوائمُه ما أعلنه — **كلُّها مقروءةٌ
     في الموجة نفسِها**، **فالتبويبُ يفرز ما عندنا لا يطلب المزيد.**
     ⚠️ **والعدّادُ يعدّ ما يعرضه جسمُه** (D-374). */
  /* 🔴 ⚖️ **ونُقض نصفُ D-643 بحكم صاحبه** («ليش غيّرت التبويب وحطّيت
     أفلام ومسلسلات؟! رجّعها مثل ما كانت»): **كنتُ قد أضفتُ تبويبَي
     «مسلسلات» و«أفلام» إلى الشريط ليكونا وجهةَ خانتَي البطاقة** —
     **وهو طلب باباً من البطاقة، لا شريطاً جديداً.**
     🔑 **والقاعدة: طلبُ بابٍ ليس إذناً بإعادة ترتيب ما حوله** —
     **والزيادةُ على الطلب نقضٌ له لا خدمةٌ فيه.** **والوجهةُ صارت
     ورقةً** (`ProfileStatSheet`): تفتح فوق الصفحة وتُغلق، **والشريطُ
     لا يُمسّ.** */
  /* ⚖️ 🆕 **و«المفضّلة» انفصلت تبويباً و«نظرة عامة» صارت تُطفأ**
     (D-658، حكمُ أحمد على شاشة التخصيص: «هنا يكون فيه أوفر فيو
     وفيفورت — وأوفر فيو يكون مقفل والي يبغاه يفعّله»).

     🔑 **وكانا تبويباً واحداً باسمين**: اسمُه يتبدّل بين «المفضّلة»
     و«نظرة عامة» حسب مفتاحِ قسمٍ — **وشيئان في مفتاحٍ واحدٍ لا يُطفأ
     أحدُهما دون الآخر.** **فصارا بابين: مفضّلتُه أوّلاً وأقسامُه خلفَه.**

     🔑 **والبابُ باقٍ وإن تبدّلت هويّتُه** (حجّةُ D-617): **«المفضّلة»
     لا تُطفأ** — **وصفُّ تبويباتٍ بلا أوّلٍ يقف عليه الزائرُ صفحةٌ بلا
     باب.** */
  /* 🆕 **والصفُّ بترتيب صاحبه** (D-940): `tabOrder` من التخصيص، **والغائبُ
     مذيَّلٌ بترتيب السجلّ** — **فـ«أوّلُ ظاهر» (أدناه) صار أوّلَ ما رتّبه هو**،
     لا أوّلَ ما كتبناه نحن. والتعريفُ واحدٌ في `profilePrefs` لهذه الصفحة
     ولمعاينة التخصيص معاً (D-152). */
  const TABS = orderedProfileTabs(prefs);
  type ProfileTab = (typeof TABS)[number];
  /* ⚖️ 🆕 **والمطفأُ يسقط عن صاحبه كما يسقط عن زائره** (D-672، حكمُ
     أحمد: «حتى صاحب الحساب ما يراه إذا قفله») — **نقضٌ صريحٌ لشرط
     `!isMe` الذي كُتب في D-617 وتكرّر في D-658 وD-667.**

     🔴 **وحجّةُ «إخراجٌ لا قفل» سقطت بحجّةٍ أقوى**: **مفتاحٌ يقول
     «مطفأ» ثمّ يُبقي ما أطفأتَه أمام عينيك يُقرأ عطلاً لا ميزة**
     (D-217 بعينها) — **وبلاغُ مشعل دليلُ حالٍ لا رأي.**

     🔑 **وبابُه إلى محتواه لم يضع**: **شاشةُ التخصيص هي مكانُ المفتاح
     نفسِه**، وهي على بُعد ضغطتين من ترس غلافه (D-659)، **ورابطُها
     يُرسم له صريحاً حين لا يبقى تبويبٌ ظاهر** (أدناه).

     ⚠️ **والزائرُ لا يبلغه برابطٍ مباشر** كما كان (D-217: رأسٌ يسقط
     ومحتواه باقٍ بابٌ خلفيٌّ يكذب) — **والآن صاحبُه مثلُه**، فالمعاينةُ
     صارت صادقةً بلا وضعِ «كيف يراني غيري». */
  const tabHidden = (k: string) =>
    persona ? k !== "reviews" : (prefs.hiddenTabs as readonly string[]).includes(k);
  /* ⚖️ 🆕 **والمهربُ صار ترتيباً لا اسماً** (D-667، حكمُ أحمد: «هذا
     خلّه مثل الباقي تقدر تطفيه وتشغّله»): **«المفضّلة» تُطفأ الآن
     كغيرها**، **فلا يصلح اسمٌ بعينه مهرباً** — **ومهربٌ إلى بابٍ مغلقٍ
     ليس مهرباً** (وهي علّةُ D-658 نفسُها وقد عادت من الجهة الأخرى).

     🔑 **فالصفحةُ تفتح على أوّلِ تبويبٍ ظاهرٍ بترتيب الصفّ** — **وهو
     تعريفٌ لا يسقط مهما أطفأ صاحبُه.**

     ⚠️ **و`null` حالةٌ حقيقيّةٌ لأوّل مرّة**: من أطفأ تبويباتِه كلَّها
     **لا يُرسم له صفٌّ ولا محتوى** — **ونصٌّ صريحٌ مكانَهما**، لا صفحةٌ
     مبتورةٌ تُقرأ عطلاً. **وصاحبُ الصفحة يرى تبويباتِه كلَّها دائماً**
     (`tabHidden` تشترط `!isMe`) **فلا يفقد بابَه إلى تخصيصه.** */
  const visibleTabs = TABS.filter((k) => !tabHidden(k));
  const firstVisible: ProfileTab | null = visibleTabs[0] ?? null;
  const wantedTab: ProfileTab | null = (TABS as readonly string[]).includes(
    rawTab ?? "",
  )
    ? (rawTab as ProfileTab)
    : firstVisible;
  const tab: ProfileTab | null =
    wantedTab && !tabHidden(wantedTab) ? wantedTab : firstVisible;
  const base = `/u/${encodeURIComponent(profile.username ?? username)}`;
  /* 🆕 T688 — **تبويبٌ واحدٌ كالتطبيق (T687) وكصفحة العمل** (أحمد ١ ديسمبر «طابقها الان»): مقسّمُ «المراجعات | التقييمات» (T525)
     ذهب؛ الرسمُ أوّلاً على **كلّ** التقييمات، ثمّ المكتوبةُ، ثمّ صفُّ الملصقات بنجومها ورأسُه يفتحها كلَّها (`&all=1`). والدرجةُ في
     الرابط (`&grade=8`) تصفّي المكتوبةَ والملصقاتِ معاً. رابطُ `?view=` القديمُ يُتجاهل فيفتح التبويبَ كلَّه */
  const reviewSplit = splitReviews(reviewsNewest);
  /* T636 — العدُّ من الخادم على النجوم بلا نصّ (الهجرة ٢٨١)، يُقرأ في تبويب المراجعات وحدَه */
  const onReviews = canView && tab === "reviews";
  const askedGrade = onReviews ? parseGrade(rawGrade) : null;
  const [gradeBins, gradeRows] = onReviews
    ? await Promise.all([getRatingHistogram(profile.id), askedGrade ? getRatingsByGrade(profile.id, askedGrade, null, 200) : Promise.resolve(null)])
    : [[], null];
  /* أعمدةُ ما بلا نصّ (الخادم — أو الصفوفُ إن لم يرسل شيئاً) + المكتوبةُ من الصفوف: الرسمُ يعدّ ما في التبويب كلَّه */
  const starHist = gradeHistogram(gradeBins.length ? gradeBins : gradeCountsOf(reviewSplit.ratings));
  const hist = gradeHistogram([...(gradeBins.length ? gradeBins : gradeCountsOf(reviewSplit.ratings)), ...gradeCountsOf(reviewSplit.written)]);
  /* درجةٌ في رابطٍ قديمٍ صارت صفراً (أو رسمٌ تحت الخمس فلا رسم) لا تصفّي شيئاً — لا شيءَ على الشاشة يلغيها (درسُ T681، مراجعةُ آيفون) */
  const pickedGrade = askedGrade != null && hist.show && hist.bins[askedGrade - 1] > 0 ? askedGrade : null;
  const writtenRows = pickedGrade == null ? reviewSplit.written : reviewSplit.written.filter((r) => r.rating === pickedGrade);
  /* `getRatingsByGrade` يرجع `[]` عند الخطأ لا `null` — فالفارغُ يرجع إلى الصفوف لا إلى صفٍّ مختفٍ تحت عمودٍ يقول N */
  const starRows = pickedGrade == null ? reviewSplit.ratings : gradeRows?.length ? gradeRows : reviewSplit.ratings.filter((r) => r.rating === pickedGrade);
  /* بلا درجةٍ يُعدّ ما يُعرض: صفوفُ الملفّ مسقوفةٌ بمئتين (الأعلى تقييماً)، ورأسٌ يقول «٤٥٠» فوق «الكل» يعرض ١٩٠ وعدٌ كاذب (مراجعةُ أندرويد) */
  const starCount = pickedGrade == null ? starRows.length : starHist.bins[pickedGrade - 1] || starRows.length;
  /* «٤ب» — عشرون في الصفّ، و«الكل» يفتحها شبكةً في مكانها */
  const RATED_RAIL = 20;
  const showAll = rawAll === "1" && starRows.length > RATED_RAIL;
  const gradeHref = (g: number | null) => `${base}?tab=reviews${g ? `&grade=${g}` : ""}`;
  const allHref = (on: boolean) => `${gradeHref(pickedGrade)}${on ? "&all=1" : ""}`;
  const gradeWorks = (n: number) => t.gradesWorks(n, num(n, locale));
  const tabItemsAll: PageTab[] = [
    /* **وعنوانُه ثابتٌ لكلِّ حساب** (D-658) — ⚖️ 🆕 **ويُطفأ كغيره
       منذ D-667**، **والصفحةُ تفتح على أوّلِ ظاهرٍ لا على اسمٍ بعينه.** */
    {
      key: "favorites",
      label: t.profileTabFavorites,
      icon: "heart",
      /* 🔴 **`?tab=favorites` لا `base`** (D-940b، بلاغُ أحمد: «أضغط على favorites
         لكن لا يعمل»): كان رابطُها الجذرَ العاري **لأنها كانت البابَ الأوّلَ دائماً**
         (D-658) — **ولمّا صار الأوّلُ ترتيباً لا اسماً** (D-940) صار الجذرُ يفتح
         «أوّلَ ظاهر» أيّاً كان، **فضغطةُ «المفضّلة» تعيدك إلى «نظرة عامة».**
         **الرابطُ يسمّي وجهتَه كإخوته.** */
      href: `${base}?tab=favorites`,
    },
    /* **وأقسامُه خلفَه** — مطفأٌ افتراضاً، يفتحه صاحبُه من التخصيص */
    {
      key: "overview",
      label: t.profileTabOverview,
      icon: "grid",
      href: `${base}?tab=overview`,
    },
    /* 🆕 T892 — تبويباتُ الأنواع، بأسمائها الموحّدة بلا ضمير وبلا أعداد (أحمد: «الصف بدون ارقام») */
    { key: "series", label: t.shortShows, icon: "tv", href: `${base}?tab=series` },
    { key: "movies", label: t.shortMovies, icon: "film", href: `${base}?tab=movies` },
    { key: "anime", label: t.discoverTabAnime, icon: "torii", href: `${base}?tab=anime` },
    {
      key: "activity",
      label: t.communityTabMine,
      icon: "clock",
      href: `${base}?tab=activity`,
    },
    {
      key: "reviews",
      label: t.communityTabReviews,
      icon: "comment",
      /* 🆕 T688 («٣ب») — كلُّ التقييمات مكتوبةً وبلا كتابة: التبويبُ يعرضها كلَّها */
      /* من الصفوف في كلّ تبويب — الرسمُ لا يُجلب إلّا في تبويبه، فعددٌ يتبدّل حين تفتحه أسوأُ من عددٍ واحد */
      href: `${base}?tab=reviews`,
    },
    {
      key: "lists",
      label: t.profileTabLists,
      icon: "list",
      href: `${base}?tab=lists`,
    },
  ];
  /* 🆕 والمطفأ يسقط من الصفّ عند الزائر (D-617) — الرأسُ والمحتوى معاً */
  /* 🆕 **وكلُّ تبويبٍ يستبدل ولا يكدّس** (D-643): التبويبُ وجهٌ ثانٍ
     لصفحةٍ واحدة، **فسهمُ الرجوع يُخرجك من الملفّ لا يمشي بك بين
     وجوهه.** الحجّةُ في `PageTabs.replace`. */
  const tabItems = TABS.map((k) => tabItemsAll.find((i) => i.key === k)!)
    .filter((i) => !tabHidden(i.key))
    .map((i) => ({ ...i, replace: true }));

  /* ⚖️ 🆕 **«النشاط الأخير» غادر التبويبَ الأوّل** (D-561، نقضُ
     كتلةِ D-438 الثابتة).

     **وحجّتُها يومَها كانت خطّةَ أحمد نفسَها** («Favorites · Recent
     activity · Top rated») — **وتصميمُه اليوم يبدأ التبويبَ بـ«Shows»
     مباشرةً**، **وتبويبُ «النشاط» على بُعد ضغطةٍ بنفس الصفوف
     بالضبط.** **فالكتلةُ كانت نسخةً مختصرةً من تبويبٍ مجاور**
     (القاعدة ٣)، **والمختصرُ يسقط والكاملُ يبقى.** */

  return (
    /* 🆕 **كثافةُ صاحب الصفحة تُكتب على جذرها** (D-441) — **فملصقاتُ
       ملفّه بمقاسه هو لا بمقاس قارئه**: الصفحةُ صفحتُه، **ومن يزورك يرى
       ما اخترتَه أنت.** */
    <div
      className="space-y-5"
      /* 🆕 **ولونُ صاحبِ الصفحة معها** (D-825، حكمُ أحمد: «الي يدخل
         حسابه يشوف الألوان المختارة») — **نظيرُ الكثافة فوقه حرفاً**
         (D-441: «من يزورك يرى ما اخترتَه أنت»).
         🔑 **وحاويةٌ لا `:root`**: **متغيّراتُ CSS تُورَّث** — **فكلُّ
         ما في الصفحة يلبس لونَه بلا سطرٍ واحدٍ في مكوّن**، **وشريطُ
         التطبيق وقائمتُه السفليّةُ خارجَها فتبقى بلونِ الزائر**:
         **ملفُّه يلبس لونَه، والتطبيقُ يبقى تطبيقَ قارئه.**
         ⚠️ **وستّةُ متغيّراتٍ لا ثمانيةَ عشر**: **لا خلفيّةَ ولا نصّ**
         — **فصفحةُ زائرٍ تقلب أرضيّتَها عليه ليست تخصيصاً.** */
      /* 🔴 🆕 D-1132 — **التبويباتُ تلتصق بحافّة الشاشة لا تحت ترويسةٍ غائبة** (أحمد بخطٍّ أزرق وسهم:
         «ارفع البروفايل إلى الخط الأزرق»): `--sticky-top` = ترويسةٌ (٤rem) + شريطُ الحالة، والترويسةُ
         مخفيّةٌ هنا منذ D-643 — فالتصق الشريطُ ٦٤ تحت الحافّة، و`StickyStuck` ملأ ما فوقه بلون الأرضيّة:
         شريطٌ أسودُ فارغ. **يُعاد تعريفُه على جذر الصفحة وحدَها** (المتغيّراتُ تُورَّث — حجّةُ D-825)،
         فيبقى صحيحاً في كلِّ صفحةٍ ترويستُها ظاهرة. */
      style={{ ...densityVars(prefs.density), "--sticky-top": "var(--safe-top)" } as React.CSSProperties}
      /* 🆕 T690 — ثيمُ صاحب الملفّ يراه زائرُه (أحمد «٣أ») وفلاترُ ملصقاته («٣أ ٤أ») — الـCSS من قيمٍ مُنقّاةٍ وحدها */
      data-pfx=""
      {...(ownerTheme ? { "data-owner-theme": "" } : {})}
    >
      {ownerTheme ? <style dangerouslySetInnerHTML={{ __html: themeScopeCss(ownerTheme, "[data-owner-theme]") }} /> : null}
      {pfxCss ? <style dangerouslySetInnerHTML={{ __html: pfxCss }} /> : null}
      {/* ===== الغلاف ===== */}
      {/* 🆕 R260 — **الملفُّ على الحاسوب: الحاليُّ نفسُه مضغوطاً** (اختيارُ أحمد «ج»، ١٨ نوفمبر): كان الغلافُ ٤٠٠px فلا يظهر
          شيءٌ من المحتوى قبل التمرير. الغلافُ ٢٥٠، والهويّةُ وسطرُ الحقائق عمودٌ، **وبطاقةُ الأرقام بجانبهما** (`col-start-2`) بدل
          سطرٍ كاملٍ تحتهما — والعمودُ الثاني `auto` فيغيب حين تغيب البطاقة (زائرٌ أخفى صاحبُها أرقامه). الجوّالُ كما هو حرفاً */}
      <section className="desk:grid desk:grid-cols-[minmax(0,1fr)_auto] desk:items-center desk:gap-x-8">
        {/* 🔴 🆕 **والغلافُ استعاد ما أخذه النتوء** (D-651، بلاغُ أحمد
            بلقطتين: «الهامشُ بين سطر المشاركة والصورة جدّاً صغير، كبّره
            مثل قبل»).

            **والعلّةُ أثرٌ لم أحسبه في D-643**: كان شريطُ التطبيق فوق
            الغلاف فيبتلع `--safe-top` وحدَه، **والغلافُ يبدأ تحته
            بارتفاعه كاملاً**. **ولمّا أُخفي الشريطُ صعد الغلافُ إلى
            حافّة الشاشة** — **فصارت المنطقةُ الآمنةُ تُقتطع من داخله**
            ونزلت الأزرارُ إليه، **والباقي تحتها أقصرُ بمقدار النتوء
            بالضبط.**

            🔑 **والزيادةُ `--safe-top` نفسُها لا رقمٌ مذوق**: ما أخذه
            النتوءُ يُردّ بمقداره — **ورقمٌ ثابتٌ يصيب جهازاً ويخطئ
            غيرَه** (٤٧ في المثبَّت، صفرٌ في المتصفّح، وأكبرُ في أجهزة
            الجزيرة). **وعلى الشاشة الواسعة `--safe-top` صفرٌ فلا شيء
            يتغيّر** — ولذلك بقي `sm:h-[15rem]` كما هو. */}
        {/* ⚖️ 🆕 **ودرجةٌ ثالثةٌ للشاشة الواسعة** (D-836، بلاغُ أحمد
            وخالد: «أبعادُ الهيدر في المتصفّح سيّئة، على الجوّال ممتازة»
            · «الهيدرُ شكلُه صغير في المتصفّح»).

            📏 **والعلّةُ نسبةٌ لا ارتفاع**: **العمودُ يتّسع إلى ١١٢٠
            بكسلاً** (`max-w-6xl` ناقصَ الهامش) **والارتفاعُ واقفٌ عند
            ٢٤٠** — **فالغلافُ ٤٫٧:١ شريطٌ رفيع**، **وهو على الجوّال
            ٢٫٦:١ صورةٌ كاملة.** **فالمقاسُ لم يصغر؛ النسبةُ هي التي
            انفرطت.**

            🔑 **ودرجةٌ واحدةٌ لا درجتان** (`lg` وحدَها): عند ٩٩٢
            تصير ٢٫٨:١ وعند ١١٢٠ تصير ٣٫٢:١ — **وكلاهما داخل النطاق
            الذي يُقرأ غلافاً**، **ورقمان لفرقٍ لا تراه العينُ زيادة.**

            ⚖️ 🆕 **ثمّ لزمت الدرجةُ الثانية** (D-867): **الحاويةُ صعدت
            من ١١٥٢ إلى ١٤٤٠** — **فالعمودُ ١٤٠٨ والارتفاعُ ٣٥٢ يعطيان
            ٤٫٠:١** — **وهو الشريطُ الرفيعُ الذي أسقطه D-836 بعينه.**
            **فالدرجةُ تتبع الحاويةَ لا تُترك خلفَها**: `xl` عند ٤٠٠px
            (٣٫١–٣٫٦:١ في مداها) و`2xl` عند ٤٣٢px (**١٤٤٠÷٤٣٢ = ٣٫٣:١**
            — نسبةُ D-836 نفسُها عند السقف الجديد). */}
        {/* ⚖️ D-1110 — **الغلافُ على الهاتف ٧٫٧٥rem لا ٩٫٥** (أحمد بخطٍّ أزرق على لقطته: «ارفع
            البروفايل إلى الخط الأزرق»): الهويّةُ تصعد ~٢٨px فتظهر البطاقةُ والتبويباتُ أعلى.
            **والدرجاتُ الأعرض لم تُمسّ** — الحجّةُ عن الشاشة الضيّقة وحدَها.
            🆕 D-1132 — **ثمّ ٦٫٢٥rem** (أحمد بخطٍّ أزرق تحت سهم الرجوع: «فيه مساحة فاضية»): الهويّةُ
            تصعد ٢٤px أخرى، فتبدأ الصورةُ الشخصيّةُ (`-mt-10`) على بُعد ~١٠px تحت هدف لمس الرجوع
            (`safe-top` + ٦ + ٤٤) — أدنى من هذا وتلامسه. */}
        {/* ⚖️ T492 — **نسبةٌ لا ارتفاع**: ٢٫٤ إلى ١ (`COVER_RATIO` في `core/coverRatio.ts`) — نسبةُ صندوق «تعديل الملف»
            نفسُها في الويب والتطبيق (بلاغُ خالد: «ابعاد الغلاف ف الملف غير عن ابعاد الغلاف ف التعديل»، وأحمد «بعد ١»). كان ٦٫٢٥rem
            على الجوال (≈٣٫٩ إلى ١) فيُقصّ ما ضبطه صاحبُه في صندوقٍ ≈٢٫٨.
            🆕 T493 — **وفي كلّ عرض** (أحمد ٢١ نوفمبر: «وحده نفس مقاس التطبيق»): سقطت ارتفاعاتُ التابلت والحاسوب (١٥–٢٧rem
            و٢٥٠ على الحاسوب) — **ونقضٌ صريحٌ لنسب D-836/D-867 أعلاه (٣٫٢–٤:١)**: الغلافُ على الحاسوب يطول (~٥٠٠–٦٠٠px)
            ثمنَ أن يرى صاحبُه ما ضبطه في كلّ شاشة */}
        {/* ⚖️ T570 — **والحاسوبُ وحده سقفُه ٢٦٠** (أحمد ٢٦ نوفمبر بلقطته: «قلل الارتفاع جدا كبير»، ثمّ «أ»): نسبةُ ٢٫٤ على
            عمودٍ عرضُه ~١١٢٠ تعطي ~٤٧٠px فلا يظهر من الصفحة شيءٌ قبل التمرير. **نقضٌ جزئيٌّ لـT493 في الحاسوب وحده** — والجوالُ
            والتابلت على النسبة كما هما. والقصُّ يتبع `cover_pos` الذي اختاره صاحبُه، فتبقى نقطتُه ظاهرةً وإن قُصّ أكثرَ ممّا في صندوق التعديل */}
        <div className="relative aspect-[12/5] desk:aspect-auto desk:h-[16.25rem] desk:col-span-2 -mx-4 -mt-6 sm:mx-0 sm:mt-0 sm:rounded-3xl overflow-hidden">
          {/* 🆕 **والتدرّجُ أرضيّةٌ دائمةٌ لا فرعٌ مقابل** (D-657):
              **صورةٌ تفشل بعد الرسم لا تعيد تشغيل الفرع** — فيجب أن
              يكون تحتها أصلاً. **ومن سقط غلافُه يرى ما يراه من لا
              غلافَ له**، لا أيقونةَ صورةٍ مكسورة. */}
          <div
            className="absolute inset-0"
            style={{
              background:
                "linear-gradient(120deg, var(--glow-a), transparent 55%), linear-gradient(300deg, var(--glow-b), transparent 55%), var(--surface-2)",
            }}
          />
          {profile.cover_url && (
            <CoverImage
              src={profile.cover_url}
              posY={profile.cover_pos ?? null}
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-b from-black/10 via-black/25 to-black/40" />
          {/* 🆕 **وتدرّجٌ ثانٍ من الأعلى للأزرار العارية** (D-651، طلبُ
              أحمد: «المنطقة فوق اعمل فيها تدرّج ظلام»).

              **والحجابُ العامُّ فوقَه أفتحُ ما يكون** (`black/10`)
              **وهو بالضبط حيث تجلس الأزرار**: تدرُّجُه مبنيٌّ لقاع
              الغلاف حيث الاسمُ والنبذة، **لا لرأسه.** **وأزرارٌ عاريةٌ
              على غلافٍ فاتحٍ تختفي** — والظلُّ وحدَه لا يكفي على صورةٍ
              بيضاء (D-643/D-288).

              🔑 **والوصفةُ وصفةُ `TitleHero` نفسُها** (`from-black/50`
              إلى شفّاف) — **ولا تدرُّجَ ثالثٌ يُخترع لشيءٍ محلول.**
              ⚠️ **والارتفاعُ وحدَه يختلف وبسببٍ**: هناك شريطُ التطبيق
              فوق الغلاف فيكفي `h-24` ثابتة، **وهنا الغلافُ يبدأ من حافّة
              الشاشة** — **فالارتفاعُ يُشتقّ: المنطقةُ الآمنةُ + موضعُ
              الزرّ + ارتفاعُه.** */}
          <div className="absolute inset-x-0 top-0 h-[calc(var(--safe-top)+5rem)] bg-gradient-to-b from-black/50 to-transparent" />
          {/* ⚖️ 🆕 **والذوبانُ قصُر من ٩٦px إلى ٤٠** (D-547، طلبُ أحمد
              بخطّين على لقطته: «يصل الغلافُ للخطّ الأخضر — منتصفُ
              الدائرة تكون في الخلفية»).

              **والعلّةُ كانت هنا لا في الهوامش**: الغلافُ صندوقُه ينتهي
              عند حافّةٍ معلومة، **لكنّ آخرَ ٩٦px منه كانت تذوب إلى لون
              الخلفية** — **فالفنُّ يختفي قبل الحافّة بمسافةٍ تزيد على
              ارتفاع الصورة الشخصيّة كلِّها**، ويبدو الغلافُ منتهياً عند
              رأس الدائرة. **والحدُّ الحادُّ يبقى ممنوعاً** (خطٌّ أفقيٌّ
              يقطع الصورة)، **فبقي الذوبانُ وقصُر إلى ٤٠** — يكفي لإخفاء
              الحافّة ولا يأكل الصورة. */}
          <div className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-b from-transparent to-[color:var(--background)]" />

          {/* ⚖️ 🆕 **وأدواتُ الغلاف عادت إلى الزاوية** (D-561، تصميمُ
              أحمد: ثلاثةُ أقراصٍ زجاجيّةٍ على الغلاف — رجوعٌ في زاوية
              البداية، مشاركةٌ ونقاطٌ في زاوية النهاية؛ **ونقضٌ مُعلَنٌ
              لـD-438**).

              **وحجّةُ D-438 كانت العدد لا الموضع**: «صفُّ الأفعال
              الثلاثة (متابعة · رسالة · مشاركة) لا يسع زاويةً». **والعددُ
              تبدّل**: **المتابعةُ صعدت إلى صفِّ الهوية بجانب الاسم**،
              **و«رسالة» رجعت إلى داخل ورقة النقاط** حيث حارسُها
              (D-051) يسكن أصلاً — **فبقي فعلان، وزاويةٌ تسعهما.**

              ⚠️ **والأقراصُ الثلاثةُ ٤٤×٤٤ سواءً** (D-033/D-168):
              **رجوعٌ ٤٤ ومشاركةٌ ٤٤ ونقاطٌ كانت ٤٠ فصارت ٤٤** —
              **ورتبةٌ واحدةٌ بمقاسين تُقرأ رتبتين.** */}
          {/* 🆕 **الأقراصُ سقطت والأزرارُ عاريةٌ** (D-643، حكمُه: «الدوائر
              على الرجوع والمشاركة والثلاث نقاط شيلها») — **وهو تعميمُ
              D-288 لا نقضٌ له**: الحجّةُ هناك أن `black/35` **شفّافةٌ لا
              سوداء**، فعلى غلافٍ فاتحٍ تصير رماديّةً باهتةً والأيقونةُ
              `white/90` فوقها — **رماديٌّ على رماديّ**. **وقد طُبِّقت على
              السهم وحدَه يومَها، وبقي جاراه بالقرص** — **ورتبةٌ واحدةٌ
              بشكلين تُقرأ رتبتين.**
              **والظلُّ هو ما يفصل الأيقونةَ عن أيِّ صورة** على الفاتح
              والداكن معاً.
              ⚠️ **ومواضعُها تُشتقّ من `--safe-top` لا من رقمٍ ثابت**:
              شريطُ التطبيق غاب (أعلاه)، **فالغلافُ صار يبدأ من حافّة
              الشاشة ونتوءُ الجهاز فوقه** — **و`top-3` وحدَها تضع السهمَ
              تحت الساعة.**
              ⚠️ **والفجوةُ `gap-5` لا `gap-2`**: المرئيُّ ٢٤ وهدفُ اللمس
              ٤٤ (D-033) — **وفجوةٌ أصغرُ من ٢٠ تجعل هدفَي لمسٍ متداخلين
              فيُضغط جارُ ما قُصد.** */}
          {/* **والسهمُ يقابلها بالإزاحة نفسِها** — طرفان متناظران */}
          <BackButton
            locale={locale}
            variant="bare"
            className="absolute start-2.5 top-[calc(var(--safe-top)+0.375rem)] z-10"
          />
          {/* 🆕 **والفجوةُ صارت صفراً كالشريط** (D-776): الصناديقُ ٤٤
              متلاصقةٌ هناك، **فـ`gap-5` هنا كانت تجعل إيقاعَ الصفّ
              مختلفاً وإن تطابق المقاس** — **والتطابقُ تطابقُ الشبكة لا
              الصندوق وحدَه.** */}
          <div className="absolute end-2.5 top-[calc(var(--safe-top)+0.375rem)] z-10 flex items-center">
            <ShareTitleButton
              path={base}
              title={displayName}
              locale={locale}
              variant="cover"
            />
            {/* 🆕 **وترسُ الإعدادات في خانةِ النقاط نفسِها** (D-659، طلبُ
                أحمد بلقطةٍ محوَّطةٍ على المشاركة: «ترس الإعدادات حطّه
                هنا يمين المشاركة»).

                🔑 **وهو بابٌ أخذه إخفاءُ الشريط ولم يُردَّ** (D-643):
                **صورةُ الشريط كانت تفتح الإعدادات من كلِّ صفحة** —
                **ولمّا أُخفي الشريطُ في `/u/` فقد صاحبُ الصفحة بابَه
                إليها وهو في صفحته هو.** **وهو نظيرُ D-651 حرفاً**:
                إخفاءُ شريطٍ يُسقط ما كان يحمله، **والحسابُ يُتمّ.**

                ⚠️ **وليس بابَ «تعديل الملفّ»** (D-637): تلك وجهةُ
                الصورة الشخصيّة، **وبابان لفعلٍ واحدٍ زيادة** — **وهذا
                يفتح الإعداداتِ نفسَها التي كان يفتحها الشريط**
                (`/profile/settings`)، **فالوجهةُ واحدةٌ والمنفذُ عاد.**

                🔑 **والخانةُ خانةُ النقاط**: **ما يخصّ زائرَك يشغلها
                عنده، وما يخصّك يشغلها عندك** — **رتبةٌ واحدةٌ وموضعٌ
                واحدٌ وشاغلان بحسب القارئ** (نمطُ D-650 نفسُه). */}
            {isMe ? (
              <PosterFxButton
                locale={locale}
                initial={prefs.posterFx ?? null}
                samples={{
                  movie: movieFollows.find((f) => f.poster_path)?.poster_path ?? null,
                  tv: tvFollows.find((f) => f.poster_path)?.poster_path ?? null,
                  anime: animeFollows.find((f) => f.poster_path)?.poster_path ?? null,
                }}
              />
            ) : null}
            {isMe ? (
              <Link
                href="/profile/settings"
                prefetch={false}
                aria-label={t.headerSettings}
                title={t.headerSettings}
                className={`${coverBareControl} relative`}
              >
                <Icon name="settings" size={HEADER_ICON} strokeWidth={2.5} />
                {/* 🆕 T892 — نقطةٌ ذهبيّةٌ حتى يُفتح تخصيصُ الملفّ مرّة (توأمُ نقطة القلم في التطبيق) */}
                {nudgeDot && <span aria-hidden className="absolute top-2 end-2 w-2 h-2 rounded-full bg-accent ring-2 ring-black/30" />}
              </Link>
            ) : (
              /* 🗑️ ⚖️ **وقلمُ الغلاف سقط** (D-637، سدادُ دَينٍ مُعلَنٍ منذ
                 D-571): كان يفتح `/profile/edit` **وصورةُ الملفّ تفتحها
                 أيضاً** — **بابان لفعلٍ واحد** (القاعدة ٣).
                 🔑 **ولماذا سقط القلمُ لا الصورة، وكلاهما يعمل**: الصورةُ
                 **طلبُ أحمد بنصّه** («وصورة البروفايل توديني على إعدادات
                 البروفايل»)، **والقلمُ اختيارُ تصميمٍ منّي** — **وحين
                 يصطدم اختياري بطلبه فاختياري هو الذي يتنحّى**، لا العكس.
                 **وليس لأن القلمَ أضعفُ**: هو الأظهرُ فعلاً (رمزٌ ووسمٌ
                 في زاوية الأفعال) — **لكنّ الأظهرَ لا يعني الأحقّ حين
                 يكون الآخرُ منصوصاً عليه.**
                 ⚠️ **ويعود بكلمةٍ منه** إن وجد الصورةَ وحدَها عُرفاً
                 صامتاً لا يكفي. **وزاويةُ صاحب الصفحة تبقى بالمشاركة
                 وحدَها** — والنقاطُ (بلاغٌ وحظرٌ ورسالة) **ثلاثتُها عن
                 غيرك** فلا تُعرض عليك. */
              <ProfileMenu
                person={{
                  id: profile.id,
                  nickname: profile.nickname,
                  username: profile.username,
                  avatar_url: profile.avatar_url,
                  hide_name: profile.hide_name ?? false,
                }}
                canMessage={canMsg}
                system={isLoopz(profile.id)}
                messageOutside={!isLoopz(profile.id) && !blocked.byMe && !blocked.me}
                locale={locale}
              />
            )}
          </div>
        </div>

        {/* ===== كتلة الهوية ===== */}
        {/* ⚖️ 🆕 **`items-start` لا `items-end`** (D-547، طلبُ أحمد:
            «الاسمُ تكون بدايتُه موازيةً لرأس الدائرة»): **كان الصفُّ
            يُحاذي القيعان** فيجلس الاسمُ عند أسفل الصورة **ويبقى فوقه
            فراغٌ بارتفاع الفرق**. **والمحاذاةُ من الأعلى تجعل رأسَ
            الاسم ورأسَ الدائرة على خطٍّ واحد** — وهو ما رسمه بالأزرق.

            ⚖️ 🆕 **والتراكبُ صار ٤٠px لا ٦٨** (طلبُه بالأخضر):
            **الهامشُ السالبُ هو المسافةُ التي يعلوها الصفُّ فوق حافّة
            الغلاف، وهي نفسُها النقطةُ التي تقطع فيها الحافّةُ الدائرة**
            — **والدائرةُ ٨٠px (٧٤ + حلقةُ التدرّج)، فنصفُها ٤٠.**
            **٦٨ كانت تقطعها قربَ قاعها، و٨٠ في الشاشة الواسعة كانت
            تُغرقها كلَّها.** **والرقمُ مشتقٌّ من المقاس لا مذوق**:
            يتغيّر مقاسُ الصورة يوماً فيتغيّر معه. */}
        {/* 🆕 **والتراكبُ يتبع الدائرةَ في الدرجتين** (D-836):
            **٤٠ نصفُ ٨٠ و٥٥ نصفُ ١١٠** — **والقاعدةُ نفسُها لا رقمٌ
            ثانٍ يُذاق** (D-547: «الرقمُ مشتقٌّ من المقاس»). */}
        <div className="flex items-start gap-3 pe-4 -mt-10 lg:-mt-[3.4375rem] relative z-10 desk:col-start-1">
          {/* 🆕 **وصورةُ ملفّي بابُ تعديله** (D-571، طلبُ أحمد: «وصورة
              البروفايل توديني على إعدادات البروفايل»).

              **وهي ثالثةُ ثلاثٍ لكلٍّ وجهتُها**: **صورةُ الشريط ←
              الإعدادات** (رفيقةُ كلِّ صفحة، فوجهتُها عامّة) · **صورةُ
              الرئيسية ← ملفّي العامّ** (ترحيبٌ بي، فتُريني نفسي كما
              يراني الناس) · **وهذه ← تعديلُ ملفّي**: **أنا فيه أصلاً،
              فالباقي أن أغيّره.**

              ⚠️ **ولزائري لا رابط**: **صورةُ غيري لا تفتح تعديلاً ولا
              صفحةً أنا فيها** — **ورابطٌ يعيدك إلى مكانك بابٌ معطّل**
              (حجّةُ D-434 بحرفها). **والغلافُ يبقى غلافاً.**

              ✅ **والدَّينُ سُدَّ** (D-637): كان قلمُ الغلاف يفتح الوجهةَ
              نفسَها — **بابان لفعلٍ واحد** (القاعدة ٣) — **فسقط القلمُ
              وبقيت الصورة**، لأن الصورةَ منصوصةٌ في طلبه والقلمَ اختيارُ
              تصميمٍ منّي. **وحين يصطدم اختياري بطلبه فاختياري يتنحّى.** */}
          {isMe ? (
            <Link
              href="/profile/edit"
              prefetch={false}
              aria-label={t.headerSettings}
              title={t.headerSettings}
              className="block rounded-full p-[3px] shrink-0 active:scale-95 transition"
              /* 🔴 D-1139 — **أرضيّةُ الحلقة لونُ الصفحة لا تدرّجُ الهويّة** (أحمد بتسجيل: «يجي وميض أصفر عالأفتار
                 وقت الانتقال بين الهوم والبروفايل»): التدرّجُ مغطّى أصلاً بحلقة `ring-[3px]` بلون الأرضيّة فلا يُرى،
                 **إلّا في الإطار الذي لم تُرسم فيه الصورةُ بعد** — فيظهر قرصاً أصفرَ كاملاً لحظةَ العودة إلى الملفّ.
                 لونُ الصفحة يُبقي الشكلَ المستقرَّ كما هو حرفاً، ويجعل ذلك الإطارَ دائرةً داكنةً لا تُلمح. */
              style={{ background: "var(--background)" }}
            >
              <Avatar
                src={profile.avatar_url}
                name={displayName}
                size={AVATAR_LG}
                boxClass={AVATAR_BOX}
                posY={profile.avatar_pos ?? null}
                alt={t.avatarAlt}
                className="ring-[3px] ring-[color:var(--background)]"
              />
            </Link>
          ) : (
            <span
              className="block rounded-full p-[3px] shrink-0"
              /* 🔴 D-1139 — **أرضيّةُ الحلقة لونُ الصفحة لا تدرّجُ الهويّة** (أحمد بتسجيل: «يجي وميض أصفر عالأفتار
                 وقت الانتقال بين الهوم والبروفايل»): التدرّجُ مغطّى أصلاً بحلقة `ring-[3px]` بلون الأرضيّة فلا يُرى،
                 **إلّا في الإطار الذي لم تُرسم فيه الصورةُ بعد** — فيظهر قرصاً أصفرَ كاملاً لحظةَ العودة إلى الملفّ.
                 لونُ الصفحة يُبقي الشكلَ المستقرَّ كما هو حرفاً، ويجعل ذلك الإطارَ دائرةً داكنةً لا تُلمح. */
              style={{ background: "var(--background)" }}
            >
              <Avatar
                src={profile.avatar_url}
                name={displayName}
                size={AVATAR_LG}
                boxClass={AVATAR_BOX}
                posY={profile.avatar_pos ?? null}
                alt={t.avatarAlt}
                className="ring-[3px] ring-[color:var(--background)]"
              />
            </span>
          )}

          {/* **و`pb-1` سقطت مع `items-end`** — كانت ترفع النصَّ عن قاع
              الصفّ، **ولا قاعَ يُحاذى بعد اليوم.** **و`leading-tight`
              تُقلّل الرصاصةَ داخل السطر** فتعلو حروفُ الاسم إلى رأس
              صندوقه، **وإلّا بقيت ثلاثةُ بكسلاتٍ فراغاً يكسر التوازي.** */}
          <div className="min-w-0 flex-1">
            {/* 🔴 🆕 **والهالةُ صنفُ اللوحة لا ظلٌّ أسودُ مكتوبٌ بيد**
                (D-561، إصلاحُ عطلٍ في `daylight`): `.hero-halo` تشتقّ
                لونَها من `--background` (D-501) — **سوداءُ في الليل
                وبيضاءُ في النهار** — **والظلُّ الأسودُ الثابتُ كان
                لطخةً خلف نصٍّ أسودَ في السمة الفاتحة.** */}
            {/* ⚖️ 🆕 **والزرُّ صغيرٌ على سطر الاسم نفسِه** (D-584، بلاغُ
                أحمد: «كلمة فولوينغ جداً كبيرة، خلّها صغيرة ومكانها على
                نفس سطر الاسم») — **نقضُ توسيطِ D-561 بحكم صاحبه**:
                `self-center` كان يوسّطه على ارتفاع الصورة كلِّها،
                **وصار جارَ الاسم بمقاس `sm`**، والاسمُ يحتفظ بأولويّة
                العرض (`min-w-0 truncate` له والزرُّ `shrink-0`).
                ⚖️ 🆕 **ونُزع `flex-1` عن `h1` وانتقل إلى مجموعةٍ تلفّ
                الاسمَ والشارةَ معاً** (D-634، بلاغُ أحمد بلقطةٍ محوَّطة:
                «فولوينغ رجّعها يمين وخلّها صغيرة») — **نقضٌ جزئيٌّ لإصلاحِ
                D-633 بيد صاحبه، وسببُ النقض أن الإصلاحَ حلَّ عطلاً وأحدث
                آخر**: نزعُ `flex-1` من `h1` قرّب الشارةَ من الاسم (وهو
                المطلوب) **وسحب معه زرَّ المتابعة من طرف السطر إلى جوار
                الاسم** — **وزرٌّ ملاصقٌ للاسم يُقرأ جزءاً منه لا فعلاً
                عليه.**
                **والصوابُ أن الفراغَ ملكُ المجموعة لا ملكُ الاسم**: المجموعةُ
                `min-w-0 flex-1` فتدفع الزرَّ إلى الطرف، **وداخلَها الاسمُ
                `truncate` والشارةُ `shrink-0` ملاصقةٌ له.** فالثلاثةُ في
                مواضعها: الاسمُ يُقصّ وحدَه، والشارةُ لا تفارقه، والزرُّ في
                الطرف حيث تُطلب الأفعال.
                ⚠️ **ويعمل في الاتّجاهين بلا شرط**: «الطرف» هو `flex` نفسُها
                (يمينٌ في LTR ويسارٌ في RTL) — **ولا `right` ولا `mr` مكتوبةً
                بيد** (D-105). */}
            <div className="flex items-center gap-2.5">
              {/* 🆕 **ومقاسُ الخطّ انتقل من `h1` إلى الصفّ** (D-776):
                  **الشارةُ صارت نسبةً من خطِّ ما حولها** (`0.82em`)،
                  **فلو بقي المقاسُ على `h1` وحدَها لورثت الشارةُ ١٦ من
                  الصفحة بدل ٢٢ من الاسم** — **فتصغر إلى ١٣ بجانب اسمٍ
                  ٢٢.** والعنوانُ يرث المقاسَ من أبيه فلا يتغيّر شيءٌ فيه. */}
              {/* ⚖️ 🆕 **والاسمُ كان يصغر على الشاشة الواسعة** (D-836):
                  `sm:text-xl` **عشرون**، **و`text-22` على الجوّال اثنان
                  وعشرون** — **فاسمُك على الحاسوب أصغرُ منه على هاتفك**،
                  وهو نصفُ شكوى «الهيدر شكلُه صغير» حرفاً. **والاتّجاهُ
                  يُعكس**: ٢٢ ثم ٢٤ مع الغلاف الأطول، **ودرجةٌ واحدةٌ
                  عند `lg` كالغلاف والدائرة** — **ثلاثتُها تكبر معاً أو
                  لا يكبر منها شيء.** */}
              {/* ⚖️ T570 — **ولا يتمدّد الاسمُ في الحاسوب** (`desk:flex-initial`، أحمد بلقطةٍ محوَّطة على «متابعة · رسالة» في منتصف الصفحة):
                  العمودُ هناك يمتدّ إلى بطاقة الأرقام، و`flex-1` كان يأخذ الفراغَ كلَّه فيدفع الزرّين إلى طرفه البعيد. **والجوالُ كما هو**:
                  عمودُه ضيّقٌ، والزرّان في آخر الصفّ هناك هما ما اعتاده */}
              <div className="min-w-0 flex-1 desk:flex-initial flex items-center gap-1.5 text-22 lg:text-24">
                <h1 className="hero-halo min-w-0 font-bold leading-tight truncate">
                  {displayName}
                </h1>
                {/* 🆕 **شارةُ Loopz+ بجانب الاسم** (D-633، بحكمه) —
                    **خارجَ `truncate`**: اسمٌ طويلٌ يُقصّ ولا تُقصّ معه
                    الشارة، **وشارةٌ تختفي بطول اسمٍ ليست شارة.** */}
                <AccountBadges profile={profile} t={t} goldHref="/supporters" />
              </div>
              {/* 🆕 11-N دَين — لا متابعةَ بين طرفين بينهما حظر (القاعدةُ ترفضها — D-1198)، فالزرُّ لا يُرسم */}
              {!isMe && !blocked.byMe && !blocked.me && (
                <span className="shrink-0 inline-flex items-center gap-1.5">
                  {/* 🆕 **ومقاسُه `xs` لا `sm`** (D-634): **جارُ كلمةٍ لا
                      فعلُ شاشة** — و`sm` كانت تجعله أطولَ من الاسم الذي
                      يجاوره. **والرتبةُ أُضيفت إلى سلّم `Button` نفسِه**
                      لا كُتبت هنا بيد. */}
                  <FollowUserButton
                    targetId={profile.id}
                    locale={locale}
                    initialFollowing={relation.following}
                    initialRequested={relation.requested}
                    size="xs"
                  />
                  {/* 🆕 «رسالة» ظاهرةٌ بجانب المتابعة (طلبُ أحمد ١٩ نوفمبر: «لازم أضغط النقاط») —
                      وصفُّها في النقاط يسقط حيث هي هنا (`messageOutside`)، ولا تُرسم لحساب Loopz */}
                  {!isLoopz(profile.id) && (
                    <MessageUserButton
                      person={{
                        id: profile.id,
                        nickname: profile.nickname,
                        username: profile.username,
                        avatar_url: profile.avatar_url,
                        hide_name: profile.hide_name ?? false,
                      }}
                      canMessage={canMsg}
                      locale={locale}
                    />
                  )}
                </span>
              )}
            </div>
            {/* ⚖️ 🆕 **والمعرّف عاد** (D-438، خطّةُ أحمد: «الاسم والـusername
                والنبذة»): **كان قد سقط بحكمٍ سابق لأنه يكرّر الاسم** —
                **وهو في الملفّ العامّ ليس تكراراً بل عنوانٌ يُكتب ويُشارَك**،
                وهو ما يفرّق بين متشابهَي الاسم. **ويغيب لمن أخفى اسمَه**
                لأن المعرّفَ يكشفه. */}
            {/* ⚖️ 🆕 **والعدّان لحقا بسطر المعرّف** (D-622، حكمُه بلقطةٍ
                محوَّطة على «@ahmed»: «وهنا نفس الشي — يكونون في نفس
                سطر الاسم @») — **نفسُ سطر الرئيسية حرفاً** (D-621):
                رمزان وعدّان بلا كلمات، المتابِعون أوّلاً. **نقضٌ جزئيٌّ
                لموضعِ D-566/D-561** (صفُّ اللقب والعدّادَين) بيد
                صاحبه — واللقبُ بقي في صفّه وحدَه. */}
            {/* 🆕 **وسطرُ المعرّف نزل إلى ١٢** (D-640، بحكمه: «يكون أصغر
                من النبذة»): كان `text-[12.5px]` — **خارج السلّم فلا يُضرب
                بمعامل حجم الخطّ**، نفسُ عطل النبذة في D-639.
                **والنزولُ لا الصعود بحكمه، ومعناه صحيح**: المعرّفُ
                والعدّادان **بياناتُ تعريفٍ لا كلامَ صاحبها** — **والنبذةُ
                هي ما كتبه بيده**، فتسبقه في الرتبة البصريّة.
                ⚠️ **ولا ١٣ في السلّم** (١٢ · ١٤ · ١٥ · ٢٠ · ٢٢ · ٢٤):
                **فالنصفُ الضائعُ من ١٢٫٥ ثمنُ الانضمام إليه** — **ورتبةٌ
                محسوبةٌ خيرٌ من نصفِ بكسلٍ يفلت من الإتاحة.** */}
            {/* 🆕 T502 — **المعرّفُ سطرٌ، والأعدادُ سطرٌ تحته بالكلمات** (أحمد ٢٢ نوفمبر بلقطة التطبيق: «الحجم صغير والقلب مو
                مفهوم»، ثمّ «٦ ب ٧ د ٨ أ ٩ ب» — والويبُ مثلُه حرفاً): «20 متابِعًا   22 يتابع» بمقاس ١٤ لا رمزين بمقاس ١٢، والمعدودُ
                بقاعدة العدد (`countNoun`)، ورقاقةُ «يتابعك» في آخر السطر لمن يتابعك. نقضٌ لرمزَي D-621 في الملفّ وحده. */}
            {/* 🆕 T510 — المعرّفُ ١٣ (أحمد ٢٢ نوفمبر، «ب» من ١٢ · ١٣ · ١٤ — والتطبيقُ مثلُه): خارجَ السلّم فيُضرب بالمعامل بيده */}
            {profile.username && !profile.hide_name ? (
              <p className="hero-halo mt-0.5 text-[calc(13px*var(--fs))] text-muted leading-tight">
                {/* 🔴 و`text-white` كان عطلاً صامتاً في `daylight` — **و`--muted` يُقرأ على السمتين.** والاتّجاهُ LTR للمعرّف وحدَه
                    فلا ينقلب @ في RTL. */}
                {/* ⚖️ T570 — **`inline-block` لا `block`**: صندوقٌ LTR بعرض العمود يحاذي نصَّه يساراً، فجلس المعرّفُ في الطرف البعيد
                    عن الاسم (في الحاسوب منتصفَ الصفحة). **وبعرض نصّه وحده يتبع اتّجاهَ الفقرة** فيجلس تحت الاسم في جهته، و`max-w-full` يُبقي القطع */}
                <span dir="ltr" className="inline-block max-w-full align-top truncate">
                  @{profile.username}
                </span>
              </p>
            ) : null}
            <div className="hero-halo mt-1.5 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-14">
              <FollowCountButton
                targetId={profile.id}
                dir="followers"
                count={stats.followers}
                label={countNoun(locale, "followers", stats.followers, t.followersLabel)}
                sheetTitle={t.followsTabFollowers}
                locked={!isMe && !!profile.hide_follow_lists}
                labels={{
                  close: t.closeLabel,
                  empty: t.followListEmpty,
                  anonymous: t.anonymousUser,
                  badges: badgeLabelsOf(t),
                }}
              />
              <FollowCountButton
                targetId={profile.id}
                dir="following"
                count={stats.following}
                label={t.followingLabel}
                sheetTitle={t.followsTabFollowing}
                locked={!isMe && !!profile.hide_follow_lists}
                labels={{
                  close: t.closeLabel,
                  empty: t.followListEmpty,
                  anonymous: t.anonymousUser,
                  badges: badgeLabelsOf(t),
                }}
              />
              {/* 🆕 T510 — «يتابعك» أصغرُ من الأعداد بدرجة (١١ بوزن ٦٠٠) وبارتفاع سطرها ٢٢ (أحمد: «فولوز يو ما فيها تناسق») — كالتطبيق */}
              {!isMe && relation.followsMe ? (
                <span className="inline-flex h-[calc(22px*var(--fs))] items-center rounded-full border border-border bg-surface-2 px-[9px] text-[calc(11px*var(--fs))] font-semibold leading-none text-muted">
                  {locale === "en" ? "Follows you" : "يتابعك"}
                </span>
              ) : null}
            </div>
            {/* 🆕 **و`dir="auto"` على النبذة** (D-601، حكمُه: «البايو
                خلّه يبدأ من يمين RTL»): نبذةٌ عربيّةٌ في واجهةٍ
                إنجليزيّةٍ كانت تبدأ من اليسار — **والاتّجاهُ يتبع
                الحروفَ لا لغةَ الواجهة** (عُرفُ `MediaTitle` في D-544). */}
            {/* 🆕 **والنبذةُ صعدت درجةً في السلّم** (D-639، بلاغُ أحمد
                بلقطةٍ محوَّطة: «البايو كبّر حجم الخط فيه شوي»):
                **`text-[12.5px]` → `text-14`**، وهي الدرجةُ التالية —
                **ولا درجةَ بينهما** (السلّم ١٢ · ١٤ · ١٥ · ٢٠ · ٢٢ · ٢٤).
                🔴 **والمكسبُ الأكبرُ ليس الحجم**: القيمةُ الحرفيّةُ
                `12.5px` **لا تُضرب بمعامل حجم الخطّ `--fs`** — **فمن
                كبّر خطَّه في الإعدادات كان كلُّ شيءٍ يكبر إلّا نبذته.**
                **وحجمٌ يُكتب بيدٍ خارج السلّم يسقط من الإتاحة صامتاً**،
                وهي بعينها حجّةُ D-634: **المقاسُ رتبةٌ في سلّمه لا رقمٌ
                عند المنادي.**
                ⚠️ **و`max-w-[46ch]` تبقى كما هي**: وحدةُ `ch` تُشتقّ من
                الخطّ نفسِه، **فالسطرُ يظلّ ٤٦ حرفاً مهما كبر.**
                🆕 **والفجوةُ فوقها `mt-2` لا `mt-1`** (D-642، بلاغُه:
                «النبذة لاصقة عند اليوزر والاسم»): الاسمُ والمعرّفُ
                عنقودٌ واحدٌ يفصلهما `mt-0.5` — **والنبذةُ ليست منه**:
                هي **ما كتبه صاحبُها**، لا بياناتِ تعريفه.
                **والفجوةُ داخلَ العنقود يجب أن تصغر عن الفجوة بينه وبين
                ما يليه، وإلّا قُرئ الثلاثةُ سطراً واحداً متّصلاً** —
                و٤ بكسلاتٍ بعد ١٢px كانت تفعل ذلك. **٨ الآن: أربعةُ
                أضعاف فجوةِ العنقود.** */}
            {persona ? (
              /* 🆕 D-1563 — هويّةُ الشخصيّة مكانَ النبذة: وصفُها، ثمّ ذائقتُها، ثمّ الشرحُ الكامل بشارته */
              <div className="hero-halo mt-2 max-w-[52ch] space-y-1">
                <p className="text-14 font-semibold leading-snug">{persona.tagline[pl]}</p>
                <p className="text-13 text-muted leading-snug">{persona.about[pl]}</p>
                <p className="text-12 text-muted">{persona.tastes[pl]}</p>
                <p className="flex items-center gap-1.5 text-12 text-muted leading-snug pt-1">
                  <span className="text-14 shrink-0"><AiPill t={badgeLabelsOf(t)} /></span>
                  <span>{t.personaExplain}</span>
                </p>
              </div>
            ) : bioText && (
              <p
                className="hero-halo text-14 text-muted leading-snug mt-2 line-clamp-2 max-w-[46ch]"
                dir="auto"
              >
                {bioText}
              </p>
            )}
            {/* 🆕 T510 — سطرُ «♡ داعم لوبز منذ …» حُذف (أحمد ٢٢ نوفمبر)، والبابُ إلى اللوحة شارةُ GOLD بجانب الاسم (`goldHref`) */}
          </div>
        </div>

        {/* 📍 **وصفُّ الهويّة تحت الصورة كاملَ العرض** (D-854، حكمُ
            أحمد بلقطةٍ مرجعيّة: «الحساب وتاريخ الانضمام تحت الصورة بنفس
            التنسيق») — **خرج من العمود الأيمن (`flex-1`) إلى شقيقٍ للصفّ
            كلِّه**: كان يُحاذي الاسمَ فينحسر عن يسار الصورة، **وصار يبدأ
            من حافّتها** كما في اللقطة — **المحتوى نفسُه، الموضعُ وحدَه
            تغيّر** (والفراغُ `mt-3` لأنه صار يلي الصفَّ لا النبذة). */}
        {/* 🆕 **شارةُ مدّة العضويّة** (D-831، البندُ ١٣ من خطّة
            الـ٢٤ — وحكمُه: «مدّة العضويّة من الانضمام»).
            🔑 **وسطرٌ لا رقاقةٌ في سطر الاسم**: **ذلك السطرُ يحمل
            الاسمَ والشارةَ وزرَّ المتابعة** — **وثالثٌ فيه يعيد عطلَ
            D-634 بيدي.** **وموضعُها ذيلُ عنقود الهويّة**: اسمٌ ·
            معرّفٌ · نبذةٌ · **ومنذ متى** — **وهي بياناتُ تعريفٍ
            فتتبعها لا تسبقها** (D-642).
            🔒 **وبلس** (D-783 §٣): **الجديدُ كلُّه بلس** — **وتغيب
            عمّن ليس مشتركاً بلا قفلٍ يُرسم**، **فشارةٌ مقفلةٌ على
            ملفِّ غيرك تبيع لمن لا يملك تغييرها.**
            ⚠️ **وتغيب عمّن لا تاريخَ له** (حسابُ المنصّة) —
            **والغيابُ يُكتب غياباً** (D-063). */}
        {/* 🆕 **وشارةُ أوائل الأسبوع في صفِّ العضويّة** (D-835،
            حكمُ أحمد: «تكون تظهر أيقونة في نفس صفّ عضو منذ كذا»)
            — **الصفُّ صار صفَّ ما تحمله لا سطرَ تاريخٍ وحدَه.**
            🔒 **وهي مجّانيّةٌ لا بلس**: **جائزةُ نشاطٍ تُكسب**،
            **وشارةٌ تُكسب ثمّ تُحجب عمّن لم يشترِ تعاقب الفائز.**
            ⚠️ **وتُرسم لصاحبها ولزائره سواء**: **مرتبةٌ لا يراها
            إلّا صاحبُها لا تشجّع أحداً** (نصُّ الطلب: «نشجّعهم»).
            ⚖️ 🆕 **وصارت باباً لا تختفي** (D-838، حكمُه: «الشارة لا
            تختفي · جنبها عدد المرّات · وإذا ضغط عليها تطلع قائمة
            بالأسابيع») — **ووجهُها عددٌ لا مرتبة**، **وما تقوله
            وما تفتحه في `WeeklyRanksDoor` لا هنا**: **الصفُّ يقرّر
            من يجلس فيه، لا ما يقوله كلٌّ منهم.** */}
        {/* ⚠️ **صفٌّ واحدٌ يلفّهما** (نصُّ الطلب: «في نفس صفّ عضو
            منذ كذا»): **الشارةُ والتاريخُ سطرٌ واحد** — **و`flex-wrap`
            لأنّ العربيّةَ والإنجليزيّةَ لا تقيسان الشهرَ بالطول
            نفسِه**، **وسطرٌ يفيض على شاشةٍ ضيّقةٍ ينزل ولا يُقصّ.**
            **والغلافُ لا يُرسم حين لا شيءَ فيه** (D-219/D-280). */}
        {(weeklyRanks.length > 0 || xUrl || (profile.joined_at && isPlus(profile))) && (
          <div className="desk:col-start-1 mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
            <WeeklyRanksDoor rows={weeklyRanks} locale={locale} />

            {/* 🆕 **وحسابُ X في الصفّ نفسِه** (D-839): **هو من
                الهويّة لا من المحتوى** — **وصفُّ ما تحمله هو
                بيتُه**، **لا صفٌّ رابعٌ يُفتح لسطرٍ واحد.**
                ⚠️ **ورمزُ الصحّة بلون الهوية والنصُّ خافت**:
                **الكأسُ وحدَها هي الجائزة**، **وثلاثُ رقاقاتٍ
                ذهبيّةٍ في سطرٍ واحدٍ تُلغي بعضَها** (D-142: المعنى
                في الرمز والكلمة لا في اللون وحدَه).
                ⚠️ **و`dir="ltr"` على المعرّف**: لاتينيٌّ دائماً،
                **وعلامةُ `@` تقفز إلى آخره في سطرٍ عربيّ.** */}
            {xUrl && xHandle ? (
              <a
                href={xUrl}
                target="_blank"
                rel="noopener noreferrer nofollow"
                title={`X — ${t.xVerifiedTip}`}
                className="hero-halo text-12 text-muted leading-none flex items-center gap-1.5 hover:text-foreground active:opacity-70 transition"
              >
                {/* 🗑️ T625 — رمزُ الصحّة قبل X حُذف (أحمد ٢٨ نوفمبر: «الوجه مع الصحّ الي جنب X احذفه ما يحتاج»): كلمةُ X والمعرّفُ يكفيان */}
                <bdi className="font-semibold" dir="ltr">
                  X
                </bdi>
                <bdi dir="ltr">@{xHandle}</bdi>
              </a>
            ) : null}

            {profile.joined_at && isPlus(profile) ? (
              <p
                className="hero-halo text-12 text-muted leading-none flex items-center gap-1.5"
                dir="auto"
              >
                <Icon name="calendar" size={12} className="shrink-0" />
                {t.joinedOn(
                  dateFmt(locale === "en" ? "en-GB" : "ar", {
                    month: "short",
                    year: "numeric",
                    timeZone: "UTC",
                  }).format(new Date(profile.joined_at)),
                )}
              </p>
            ) : null}
          </div>
        )}

        {/* 🗑️ ⚖️ **وسقط من هذا الموضع سطرُ اللقب ونظامُ المستوى معاً**
            (D-807، حكمُ أحمد: «ما لهم داعي وزحمة على الفاضي») —
            **ونقضٌ صريحٌ لـD-561 وD-566 وD-601**، وثلاثتُها أحكامُه.
            **والحجّةُ تسنده**: **رقاقةُ المستوى سقطت في D-438 فورثها
            اللقبُ اسماً**، **ثمّ غادر العدّادان صفَّه في D-622 فبقي
            عمودان أحدُهما فارغٌ دائماً لأكثر الحسابات** — **و`w-20`
            محجوزةٌ لكلمةٍ لا يكتبها أحد.** **وحقلٌ يُملأ عند واحدٍ من
            اثنين وثلاثين ليس حقلاً، هو فراغٌ محجوز.**
            ⚠️ **ولا عمودَ يُحذف من القاعدة**: `profile_prefs.title`
            مفتاحٌ في JSON — **يُهمَل ولا يُمسّ** (D-063: ما لا يُقرأ لا
            يُتلف). */}
        {/* ===== غلاف «حساب خاص» ===== */}
        {/* 🆕 11-N دَين — **الحظرُ يُقال صريحاً** كما في الشاشة الأصليّة (D-1198): من حظرتُه ومعه رفعُ الحظر · ومن حظرني «غير متاح» */}
        {!canView && (blocked.byMe || blocked.me) ? (
          <div className="relative z-10 mt-6 desk:col-span-2 bg-surface border border-border rounded-2xl px-6 py-10 text-center">
            <Icon name="shield" size={28} className={`mx-auto ${blocked.byMe ? "text-[color:var(--error)]" : "text-muted"}`} />
            <p className="text-14 leading-relaxed mt-3 max-w-[40ch] mx-auto">
              {blocked.byMe ? t.profileBlockedByMe : t.profileBlockedMe}
            </p>
            {blocked.byMe && (
              <div className="mt-4">
                <ProfileUnblockButton targetId={profile.id} locale={locale} />
              </div>
            )}
          </div>
        ) : !canView ? (
          <div className="relative z-10 mt-6 desk:col-span-2 bg-surface border border-border rounded-2xl px-6 py-10 text-center">
            <Icon name="eye-off" size={28} className="mx-auto text-muted" />
            <p className="font-bold text-15 mt-3">{t.privateCoverTitle}</p>
            <p className="text-12 text-muted leading-relaxed mt-1 max-w-[36ch] mx-auto">
              {t.privateCoverHint}
            </p>
          </div>
        ) : null}

        {/* ⚖️ 🆕 **البطاقةُ صارت إطاراً حقيقيّاً بثلاث خانات**
            (D-561، تصميمُ أحمد).

            **وكانت شبكةً عاريةً بأربع خانات وخطوطٍ فاصلة**: **أرقامٌ
            تطفو على الخلفية بلا حدٍّ يجمعها** — **والتصميمُ يضعها في
            بطاقةٍ واحدةٍ بحدٍّ ونصف قطرٍ ١٤** (نفسُ `settingsCard` في
            D-555)، **فتُقرأ كتلةً واحدةً لا أربعةَ أعمدةٍ متجاورة.**

            ⚠️ **والخانةُ الثالثةُ بابٌ لصاحبها ورقمٌ لزائره** — **وهي
            رابطٌ حقيقيٌّ لا `div` يُضغط** (D-217). */}
        {/* ⚖️ 🆕 ~~والإطارُ سقط والأيقوناتُ كبرت (D-601)~~ — **نُقضت
            بحكمه** (D-610): **الإطارُ عاد والأيقونةُ إلى جانب الرقم
            كما صمّمها في D-561** — بطاقةٌ واحدةٌ بحدٍّ ونصفِ قطر،
            ثلاثُ خاناتٍ أفقيّة، وبابُ «الإحصائيات الكاملة» خانتُها
            الثالثةُ لصاحبها (رابطٌ حقيقيٌّ لا سطرٌ تحتها). */}
        {/* ⚖️ D-1110 — **على لون الصفحة بلا فواصل** (أحمد بلقطةٍ محوَّطة: «الخلفية سوداء وشيل
            الخط بين الأشياء — نفس النظام في الأماكن الثانية»): **نظامُ D-1093 في رأس الرئيسيّة
            الأصليّة بعينه** — الإطارُ الخارجيُّ وحده يجمع الخانات، **وبطاقتا أرقامٍ بشكلين في
            التطبيق نفسِه تُقرآن رتبتين.** */}
        {/* 🆕 D-1617 — شخصيّةُ AI بلا بطاقة الأرقام: لا تتابع ولا تشاهد («احذف منهم الكاردات») */}
        {/* 🆕 **الأرقامُ ما اختاره صاحبُ الملفّ وبترتيبه** (`statsPick` — D-1630؛ أحمد ١٩ نوفمبر «ب»): التطبيقُ يرسمها منذ
            ٦ نوفمبر والويبُ كان يرسم الثلاثةَ الثابتة ويتجاهل الاختيار — **فزائرُ المتصفّح يرى بطاقةً غيرَ التي رتّبها صاحبُها.**
            والترتيبُ بـ`order` على الخانات نفسِها: الشجرةُ كما هي (أوراقُ الأعمال والباب)، والشبكةُ ترتّب */}
        {canView && prefs.stats && statsPick.length > 0 && !persona && (
          <div className="relative z-10 mt-3 desk:mt-0 desk:col-start-2 desk:row-start-2 desk:row-span-2 desk:w-[32rem] rounded-2xl border border-border bg-[color:var(--background)] overflow-hidden">
            {/* 🆕 **الرقمُ واسمُه سطرٌ واحد، والبابُ على قدر كلمته**
                (D-611، حكمُه: «الأفلام والمسلسلات تكون سطر واحد
                والإحصائيات كلمة وحدة بحيث ياخذون راحتهم»): خانةُ
                الإحصائيات `auto` تنكمش على كلمتها الواحدة **والعرضُ
                الباقي كلُّه للخانتين** — ولزائرٍ ثلاثُ خاناتٍ أرقامٌ
                فأثلاثٌ سواء. */}
            {/* **والأعمدةُ `[1fr_1fr_auto]` للجميع** — حكمُ D-611 بحرفه:
                «الأفلام والمسلسلات تكون سطر واحد والإحصائيات كلمة وحدة
                بحيث ياخذون راحتهم». **والبابُ كلمةٌ لا رقمٌ عمداً**:
                **رقمٌ تحت اسم «الإحصائيات» يسأل «رقمُ ماذا؟»** — والخانتان
                قبله عدّادان صريحان. */}
            {/* 🆕 **وثلاثُ خاناتِ أرقامٍ وبابٌ** (D-941c) — الأعمدةُ تتبع عددَ
                `headerStats` لا رقماً مكتوباً، **فخانةٌ رابعةٌ غداً لا تُعيد كتابةَ الشبكة.** */}
            <div
              className="grid"
              /* 🆕 D-1130 — **بابُ الإحصائيات خانةٌ مثلها لا ذيلٌ يأكل عرضها** (أحمد بلقطةٍ محوَّطة:
                 «Sh… Mo… Ani…»): كان `auto` ينكمش على كلمته والأرقامُ تتقاسم الباقي فتُقصّ أسماؤها.
                 الآن أرباعٌ سواء والخانةُ عموديّة — وجهُ بطاقة الرئيسية في التطبيق (D-1129). ومن
                 أخفى البابَ (`statsLink`) عادت خاناتُه أفقيّةً على العرض كلِّه. */
              style={{ gridTemplateColumns: `repeat(${statsPick.length}, minmax(0, 1fr))` }}
            >
              {/* 🆕 **والخانةُ صارت باباً** (D-643): «١٦ مسلسلاً» رقمٌ
                  يُضغط، **ورقمٌ يُضغط ولا يفتح شيئاً وعدٌ فارغ** (D-217).
                  **ووجهتُه تبويبُه في الصفحة نفسِها** — لا صفحةٌ ثالثة.
                  ⚠️ **و`replace` هنا أيضاً**: نفسُ حكم التبويبات — **بابٌ
                  داخلَ الصفحة لا يكدّس تاريخاً.** */}
              {headerStats.filter((c) => statsPick.includes(c.key as ProfileStatKey)).map((c) => {
                const cellClass = `${STAT_ORDER[statsPick.indexOf(c.key as ProfileStatKey)]} ${
                  statsDoor
                    ? "relative w-full min-w-0 flex flex-col items-center justify-center gap-1 px-1 py-[11px] hover:text-accent transition"
                    : "relative w-full flex items-center justify-center gap-2 px-2 py-3 hover:text-accent transition"
                }`;
                /* 🆕 **وجهُ الخانة يُرسم مرّةً** ثمّ يلبس فعلَه (D-644):
                    المسلسلاتُ والأفلامُ تفتحان ورقةً، **والتقييماتُ رابطُ
                    تبويبٍ لأن تبويبَها قائمٌ أصلاً** — **ولا ورقةَ لما له
                    وجهةٌ في الصفحة.** */
                /* D-1130 — مع البابِ الخانةُ عموديّة: الأيقونةُ والرقمُ سطرٌ، والاسمُ تحته.
                   🆕 D-1131 — **بمقاسات بطاقة الرئيسيّة حرفاً** (أحمد بلقطتين: «مساحتها كبيرة، خلّها مثل
                   الهوم»): أيقونةٌ ١٦ · رقمٌ ١٥ · اسمٌ ١٢/١٤ · حشوةٌ ١١ — كانت ١٨ و١٤ و١٢ فعلت البطاقةُ ~٧pt.
                   ميزانُ D-699 (الاسمُ ١٤) للاسم **بجوار** رقمه؛ تحته يقرأ ١٢ كما في الرئيسيّة. */
                const face = statsDoor ? (
                  <>
                    <span className="flex items-center gap-1">
                      <Icon name={c.icon} size={16} style={{ color: "var(--accent)" }} className="shrink-0" />
                      <span className="text-15 font-bold leading-none tabular-nums">{c.value}</span>
                    </span>
                    <span className="max-w-full text-12 text-muted leading-[14px] truncate">{c.label}</span>
                  </>
                ) : (
                  <>
                    <Icon
                      name={c.icon}
                      size={20}
                      style={{ color: "var(--accent)" }}
                      className="shrink-0"
                    />
                    <span className="min-w-0 flex items-baseline gap-1.5">
                      <span className="text-15 font-bold leading-none tabular-nums">
                        {c.value}
                      </span>
                      {/* 🆕 D-699 (حكمُه: «حجم الخط خله متوافق مع الرقم،
                        طالع صغير»): الكلمةُ ١٢←١٤ بجوار رقمها الـ١٥ —
                        **وميزانُ D-676 باقٍ: الخاناتُ الثلاثُ مقاسٌ
                        واحد**، فخانةُ الإحصائيات تصعد معها أدناه. */}
                      <span className="text-14 text-muted leading-none truncate">
                        {c.label}
                      </span>
                    </span>
                  </>
                );
                const grid =
                  c.key === "shows" ? showsGrid : c.key === "anime" ? animeGrid : moviesGrid;
                return (
                  <ProfileStatSheet
                    key={c.key}
                    title={c.label}
                    closeLabel={t.closeLabel}
                    className={cellClass}
                    content={grid}
                  >
                    {face}
                  </ProfileStatSheet>
                );
              })}
              {/* 🔴 🆕 **ووجهةُ البابِ تختلف بالقارئ لا اسمُه** (D-650):
                  `/stats` تقرأ **صاحبَ الجلسة** — **فزائرٌ يُوجَّه إليها
                  يرى أرقامَ نفسِه في ملفِّ مشعل ويظنّها أرقامَ مشعل**،
                  وهو بعينه ما تمنعه D-217. **ولصاحبها مداها الكامل
                  بتبويباته، ولزائره سطحُ العضو** (`/u/<user>/stats`)
                  **بما تسمح به دوالُّ `definer` وحدَه.** */}
              {statsDoor && (
              <Link
                href={isMe ? "/stats" : `${base}/stats`}
                /* ⚖️ 🆕 **وخطُّ الخانة الثالثة صار خطَّ أختيها** (D-676،
                   حكمُ أحمد بلقطةٍ محوَّطة: «مقاس خط جميع الكارد لازم
                   يكون واحد، هذا أكبر من الأفلام والمسلسلات — وازنهم»):
                   كان `text-14` بينما كلمتا «مسلسلات» و«أفلام»
                   `text-12` — **وثلاثُ خاناتٍ في بطاقةٍ واحدةٍ بمقاسين
                   تُقرأ صفَّين** (D-046/D-639).
                   🔑 **والوزنُ يبقى `font-semibold`**: هو الفرقُ بين
                   **بابٍ يُضغط** وكلمةٍ تصف رقماً — **والمطلوبُ توحيدُ
                   المقاس لا محوُ الفرق.** */
                className={`${STAT_ORDER[statsPick.indexOf("stats")]} min-w-0 flex flex-col items-center justify-center gap-1 px-1 py-[11px] text-12 font-semibold text-muted hover:text-accent transition`}
              >
                {/* 🆕 D-1130 — خانةٌ عموديّةٌ كأخواتها: رمزُ الوجهة وسهمُها فوق، واسمُها تحت */}
                <span className="flex items-center gap-1">
                  <Icon name="chart" size={16} style={{ color: "var(--accent)" }} className="shrink-0" />
                  <Icon
                    name="chevron-down"
                    size={14}
                    className="shrink-0 -rotate-90 rtl:rotate-90"
                  />
                </span>
                {/* ⚖️ 🆕 **والكلمةُ أقصر، ومن الوجهة نفسِها** (D-676،
                    ذيلُ حكمه: «ولو فيه كلمة أقصر اكتبها») — **نظيرُ
                    D-675 في المكتبة حرفاً**: «Statistics» صارت
                    `statsPageTitle` **وهو اسمُ الصفحة التي يفتحها**
                    («الإحصائيات» / «Stats») — **ولا مفتاحَ جديد، ولا
                    اسمانِ لوجهةٍ واحدة** (D-030/D-145). */}
                <span className="max-w-full whitespace-nowrap leading-[14px] truncate">{t.statsPageTitle}</span>
              </Link>
              )}
            </div>
          </div>
        )}
      </section>

      {/* 🔴 🆕 **وشريطُ هذه الصفحة لا يختفي مع الكسوة** (D-564، بلاغُ
          أحمد): **هو الشريطُ الوحيدُ في التطبيق الذي يجلس في وسط
          الصفحة** — **فتحويلُ `chrome-sub` يرفعه فوق موضعه ويطفو على
          الصورة الشخصيّة، ويترك مكانَه فراغاً.** الحجّةُ كاملةً في
          `PageTabs`. */}
      {canView && tab && (
        <PageTabs
          items={tabItems}
          active={tab}
          ariaLabel={t.profile}
          asNav
          autoHide={false}
        />
      )}

      {/* 🆕 **وحالةُ «لا تبويبَ ظاهراً»** (D-667): **صفحةٌ تنتهي عند
          البطاقة بلا كلمةٍ تُقرأ عطلاً في التطبيق** — **والنصُّ يقول إن
          صاحبَها أخفاها، لا إن شيئاً انكسر.** */}
      {canView && !tab && (
        <div className="text-center py-10 space-y-2">
          <p className="text-muted text-14">{t.profileNoTabs}</p>
          {/* 🆕 **وبابُ صاحبها لا يُغلق دونه** (D-672): صار يرى ما يراه
              زائرُه، **فحالةُ «كلُّها مطفأة» صارت ممكنةً عنده لأوّل
              مرّة** — **وصفحةٌ بلا مخرجٍ إلى مفتاحها فخّ** (D-628:
              تبويبٌ يبتلع شريطَه). **والوجهةُ شاشةُ التخصيص نفسُها**
              حيث تسكن المفاتيح، لا الإعداداتُ العامّة. */}
          {isMe && (
            <Link
              href="/profile/settings/home"
              className="inline-block text-14 font-bold text-accent underline underline-offset-4"
            >
              {t.custTitle}
            </Link>
          )}
        </div>
      )}

      {/* ⚖️ 🆕 **وصفوفُ التبويب في حاويةٍ أضيقَ إيقاعاً** (D-585، بلاغُ
          أحمد بلقطتين محوَّطتين: «فيه هامش كبير فاضي احذفه»): إيقاعُ
          الصفحة `space-y-5` (٢٠px) صحيحٌ بين كتل الرأس، **ورفٌّ فوق رفٍّ
          كلاهما عنوانٌ وملصقاتٌ لا يحتاجانه** — **فالحاويةُ الواحدةُ
          تجعل الرفوفَ كتلةً واحدةً في عين الإيقاع الخارجيّ** (٢٠ تحت
          التبويبات مرّةً واحدة)، **وبينها `space-y-3` (١٢px).** */}
      {canView && tab === "favorites" && (
        <div className="space-y-3">
          {/* ===== المفضّلة — ثلاثةُ صفوفٍ ثم صفوفُه بترتيب صاحبها (D-129) =====
          🆕 **رأسُ التبويب مفضّلتُه مقسومةً** (D-561، تصميمُ أحمد):
          **Shows · Movies · Anime** — **والصفُّ الفارغُ لا يُرسم**،
          فمن لا أنمي عنده لا يرى عنواناً بلا ملصقات.

          ⚠️ **وتحتها صفوفُه المرتّبة كما هي** (D-129): **الترتيبُ
          إعدادٌ ضبطه صاحبُه ولا يُلغى لأن تبويباً تسمّى باسمٍ آخر** —
          **والتصميمُ لا يعرض ما تحت «Anime» أصلاً**، فلا تناقض. */}
          {favOrder.map((k) => {
            const rows = k === "shows" ? favShows : favMovies;
            if (rows.length === 0) return null;
            return (
              <FavoritesRail
                key={`fav-${k}`}
                title={k === "shows" ? t.shortShows : t.shortMovies}
                listId={favListId}
                fullKeys={favKeys}
                items={rows}
                locale={locale}
              >
                {rows.slice(0, cap(rows.length)).map((f) => (
                  <RailItem key={`fav-${f.media_type}-${f.tmdb_id}`}>
                    <PosterCard
                      href={`/${f.media_type === "tv" ? "show" : "movie"}/${f.tmdb_id}`}
                      title={f.title ?? "—"}
                      posterPath={f.poster_path}
                    />
                  </RailItem>
                ))}
              </FavoritesRail>
            );
          })}
          {favAnime.length > 0 && (
            <FavoritesRail
              title={t.discoverTabAnime}
              listId={favListId}
              fullKeys={favKeys}
              items={favAnime}
              locale={locale}
            >
              {favAnime.slice(0, cap(favAnime.length)).map((f) => (
                <RailItem key={`fa-${f.media_type}-${f.tmdb_id}`}>
                  <PosterCard
                    href={`/${f.media_type === "tv" ? "show" : "movie"}/${f.tmdb_id}`}
                    title={f.title ?? "—"}
                    posterPath={f.poster_path}
                  />
                </RailItem>
              ))}
            </FavoritesRail>
          )}
          {/* **وتبويبُ مفضّلةٍ فارغٍ يقول ذلك** (D-374) */}
          {favorites.length === 0 && (
            <p className="text-center text-muted py-16 text-sm">
              {t.profileEmptyFavorites}
            </p>
          )}
        </div>
      )}

      {/* 🆕 T892 — «صفحتك صارت أقساماً» تحت التبويبات لصاحب الملفّ */}
      {canView && nudgeOn && (
        <ProfileNudge title={t.profileNudgeTitle} body={t.profileNudgeBody} go={t.profileNudgeGo} later={t.profileNudgeLater} closeLabel={t.closeLabel} href="/profile/settings/home?tab=profile" />
      )}

      {/* ===== 🆕 T892 — تبويباتُ الأنواع ===== */}
      {canView && (tab === "series" || tab === "movies" || tab === "anime") && kindPane(tab)}

      {/* ===== نظرة عامة — أقسامُه بترتيبه (D-658) ===== */}
      {canView && tab === "overview" && (
        <div className="space-y-3">
          {/* 🗑️ ⚖️ 🔴 **وقصُّ D-564 سقط بسقوط سببه** (D-658).

          **حجّتُها كانت «صفّان بعنوانٍ واحد في شاشةٍ واحدة»** (بلاغُ
          أحمد: «و shows مكرّر») — **فكانت المفضّلةُ تُسقط قسمَ المكتبة
          الذي رسمته.** **وقد صارا في تبويبين**، **فلا شاشةَ واحدةَ
          تجمعهما ولا تكرارَ يُرى** — **ولو بقي القصُّ لصار «نظرة عامة»
          فارغةً لمن مفضّلتُه تغطّي نوعيه**، وهو نقضٌ لمعنى التبويب نفسِه.
          ⚠️ **ونقضٌ محصورٌ بالقصِّ لا بالحجّة**: **متى اجتمعا في شاشةٍ
          واحدةٍ يوماً عاد القصُّ معهما.** */}
          {prefs.order.map((sec) => {
            const node = sections[sec];
            return node ? <div key={sec}>{node}</div> : null;
          })}
          {/* **وتبويبٌ لا شيءَ فيه يقول ذلك** (D-374) */}
          {!prefs.order.some((sec) => sections[sec]) && (
            <p className="text-center text-muted py-16 text-sm">
              {t.profileEmptyOverview}
            </p>
          )}
        </div>
      )}

      {/* ===== النشاط — تقييماتُه بالزمن ===== */}
      {/* ⚖️ 🆕 **التبويبُ صار سجلَّ `/activity` نفسَه** (D-586، طلبُ أحمد:
          «الاكتيفتي حطّ فيه كامل الاكتيفتي، نفس طريقة العرض الي
          بالمكتبة») — **سدادُ الدَّين المعلَن D-438 §12** («النشاطُ
          تقييماتٌ لا كلُّ فعل»). **والشاشةُ تُستورد لا تُنسخ** (القاعدة
          ٦): `ActivityScreen` بعينها — رقائقُها وقسمةُ الأيام بساعة
          القارئ ودمجُ الحلقات، **بلا فتاتِ «المكتبة»** (`crumb=false`).
          🆕 **وعشرون ثمّ «المزيد»** (D-710، `initial={20}`): **التبويبُ
          جارٌ لتبويباتٍ أخرى**، **وذيلٌ بلا نهاية يدفن ما بعده** —
          **و`‎/activity` وحدَها تبقى بلا سقفٍ** لأن قارئَها قصدَها. */}
      {canView &&
        tab === "activity" &&
        (activityItems.length === 0 ? (
          <p className="text-center text-muted py-16 text-sm">
            {t.profileEmptyActivity}
          </p>
        ) : (
          <ActivityScreen
            items={activityItems}
            locale={locale}
            crumb={false}
            initial={20}
            reviewOwner={profile.id}
          />
        ))}

      {/* ===== المراجعات — بطاقةُ المجتمع نفسُها =====
          ⚖️ 🆕 **البطاقةُ العارية سقطت** (D-583، طلبُ أحمد بلقطة:
          «الرفيو خلّي شكلَه نفس شكله في المجتمع مع البوستر وعدد القلوب
          وكل شي»). **والشكلُ يُستورد لا يُنسخ** (القاعدة ٦): الترويسةُ
          والمتنُ والذيلُ والعمودُ هي مكوّناتُ خطِّ المجتمع بأعيانها —
          `FeedReviewText` (والحرقُ محجوبٌ فيها بالبوّابة نفسِها، D-315)
          و`LikeButton` و`RowComment` و`RowPoster` — **فأوّلُ تحسينٍ
          يصيب الخطَّ غداً يصيب هذا التبويبَ مجّاناً.**
          ⚠️ **وما غاب غاب بحجّته**: لا نقاطَ قائمةٍ (بابُ المتابعة
          والحظر في رأس الصفحة نفسِها — بابان لفعلٍ واحدٍ زيادة) **ولا
          عدّادَ مشاهدات** (العدُّ عقدُ الخطِّ وحدَه — D-237). */}
      {/* 🆕 T688 — ١) الرسمُ بلا رأسٍ كصفحة العمل (`bare`)، ونجمةٌ بجانب ١ و٥ و١٠ والمختار. كلُّ عمودٍ رابطٌ يبدّل `grade` */}
      {onReviews && hist.show && (
        <GradesBars
          bins={hist.bins}
          max={hist.max}
          picked={pickedGrade ?? null}
          toggleHrefs={hist.bins.map((_, i) => gradeHref(toggleGrade(pickedGrade, i + 1)))}
          pickHrefs={hist.bins.map((_, i) => gradeHref(i + 1))}
          counts={hist.bins.map((n) => (n > 0 ? num(n, locale) : ""))}
          barLabels={hist.bins.map((n, i) => t.gradeBar(num(i + 1, locale), gradeWorks(n)))}
          works={hist.bins.map((n) => gradeWorks(n))}
          avg={hist.avg != null ? t.gradesAvg(num(hist.avg, locale)) : ""}
          /* اسمُ المنطقة لقارئ الشاشة: الرسمُ يعدّ التبويبَ كلَّه — لا «التقييمات» اسمَ الصفّ تحته */
          title={t.communityTabReviews}
          hint={t.gradesHint}
          /* الويبُ يعرض أحدثَ مئتين من الدرجة (بلا صفحات) — ويقول ذلك إن كان خلفها أكثر */
          latest={pickedGrade != null && starHist.bins[pickedGrade - 1] > 200 ? t.gradesLatest(num(200, locale)) : null}
          axis={hist.bins.map((_, i) => num(i + 1, locale))}
          bare
        />
      )}
      {/* ٢) المكتوبةُ («٢ب»): الملصقُ أوّلَ الصفّ (يميناً بالعربيّة) كالتطبيق */}
      {onReviews && (writtenRows.length > 0 || starRows.length === 0) && (
        <div className="divide-y divide-border/60">
          {writtenRows.length === 0 ? (
            <p className="text-center text-muted py-16 text-sm">
              {t.profileEmptyReviews}
            </p>
          ) : (
            writtenRows.map((r) => {
              const titleHref = `/${r.media_type === "tv" ? "show" : "movie"}/${r.tmdb_id}`;
              const reviewHref = `/review/${r.media_type}/${r.tmdb_id}/${profile.id}`;
              const social = reviewLikes.get(`${r.media_type}-${r.tmdb_id}`);
              return (
                <article
                  key={`rv-${r.media_type}-${r.tmdb_id}`}
                  className="py-4 first:pt-0 flex gap-3"
                >
                  <RowPoster
                    tmdbId={r.tmdb_id}
                    mediaType={r.media_type}
                    title={r.title ?? ""}
                    posterPath={r.poster_path}
                    added={myLibKeys.has(`${r.media_type}-${r.tmdb_id}`)}
                    state={myState?.of(r.tmdb_id, r.media_type)}
                    locale={locale}
                  />
                  <div className="min-w-0 flex-1 flex flex-col min-h-[138px]">
                    {/* ⚖️ 🆕 **الترويسة بلا وجهِ صاحب الصفحة واسمِه**
                        (D-600، حكمُه بلقطةٍ دوّر فيها الاسمين: «احذف
                        اسمي وصورتي من هنا — ما يحتاج لأنها موجودة فوق»):
                        **بطاقةُ المجتمع تعرّف بكاتبٍ وسطَ غرباء،
                        وتبويبُ الملفّ كلُّه لكاتبٍ واحدٍ رأسُ الصفحة
                        يقولُه** — فتكرارُه في كلِّ بطاقةٍ ضجيج (نقضٌ
                        محصورٌ لشكل D-583 في هذا التبويب وحدَه).
                        **والعملُ ونجمتُه صارا سطرَ الهويّة**، والعمرُ
                        بابٌ ثانٍ إلى صفحة المراجعة كما كان — **ولا
                        يُرسم لصفٍّ بلا تاريخ** (D-222). */}
                    <div className="flex items-center gap-1.5">
                      <Link
                        href={titleHref}
                        prefetch={false}
                        className="min-w-0 flex items-center gap-1 truncate font-bold text-14 leading-tight hover:text-accent transition"
                      >
                        <bdi className="truncate">{r.title ?? "—"}</bdi>
                      </Link>
                      {/* **والنجمةُ لمن قيّم** — رأيٌ بلا نجمةٍ لا يلبس
                          صفراً كاذباً (D-219) */}
                      {r.rating != null && (
                        <span
                          className="shrink-0 text-14 font-bold text-accent tabular-nums"
                          title={t.rateOutOf(r.rating)}
                        >
                          ★ <span dir="ltr">{r.rating.toFixed(1)}</span>
                        </span>
                      )}
                      {r.updated_at && (
                        <Link
                          href={reviewHref}
                          prefetch={false}
                          className="ms-auto shrink-0 text-12 text-muted tabular-nums hover:text-accent transition"
                        >
                          {timeAgoShort(r.updated_at, t)}
                        </Link>
                      )}
                    </div>

                    {/* **المتنُ لمن كتبه** (D-587) — صفُّ نجمةٍ بلا نصٍّ
                        يبقى ترويسةً وذيلاً، كصفِّ `rate` في الخطّ */}
                    {r.review?.trim() ? (
                      <FeedReviewText
                        href={reviewHref}
                        review={r.review}
                        locale={locale}
                        hasSpoiler={!!r.has_spoiler}
                        /* 🆕 T383 — مراجعةُ الشخصيّة: نصُّها الآخرُ بزرّ */
                        alt={"review_alt" in r ? r.review_alt : null}
                      />
                    ) : (
                      <div className="pb-2" />
                    )}

                    <div className="mt-auto">
                      <RowComment
                        reviewUserId={profile.id}
                        tmdbId={r.tmdb_id}
                        mediaType={r.media_type}
                        label={t.actionComment}
                        locale={locale}
                        before={
                          <LikeButton
                            reviewUserId={profile.id}
                            tmdbId={r.tmdb_id}
                            mediaType={r.media_type}
                            likes={social?.likes ?? 0}
                            likedByMe={social?.likedByMe ?? false}
                            isMine={isMe}
                            locale={locale}
                          />
                        }
                        after={
                          <ShareTitleButton
                            path={titleHref}
                            title={r.title ?? ""}
                            locale={locale}
                          />
                        }
                      />
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      )}

      {/* ٣) الملصقاتُ بنجومها («٤ب»): صفٌّ واحدٌ بأوّل عشرين، ورأسُه «التقييمات N» و«الكل» يفتحها شبكةً في مكانها (`&all=1`) —
          رأسُ الرفوف نفسُه (`PosterRail`) لا رأسٌ ثانٍ. «★ ٩» بشارة التقييم إلّا حين تُحدَّد درجة (كلُّها الرقمُ نفسُه) */}
      {onReviews && starRows.length > 0 && (
        <div id="rated" className="scroll-mt-20">
        <PosterRail
          className={writtenRows.length > 0 ? "mt-6 border-t border-border/60 pt-5" : undefined}
          icon="star"
          title={t.reviewsRatingsOnly}
          bare={showAll}
          action={<span className="text-14 text-muted tabular-nums">{num(starCount, locale)}</span>}
          seeAllDoor={
            starRows.length > RATED_RAIL ? (
              /* «أقل» يعود إلى رأس الصفّ (`#rated`): الشبكةُ تُطوى من مئتين إلى صفٍّ فيبقى سفاري في فراغٍ تحت المحتوى (مراجعةُ آيفون) */
              <Link href={showAll ? `${allHref(false)}#rated` : allHref(true)} replace scroll={showAll} prefetch={false} className={seeAllClass}>
                {showAll ? t.showLess : t.seeAll}
              </Link>
            ) : undefined
          }
        >
          {showAll ? (
            <PosterGrid>
              {starRows.map((r) => (
                <PosterCard
                  key={`rg-${r.media_type}-${r.tmdb_id}`}
                  href={`/${r.media_type === "tv" ? "show" : "movie"}/${r.tmdb_id}`}
                  title={r.title ?? ""}
                  posterPath={r.poster_path}
                  badge={pickedGrade == null && r.rating != null ? `★ ${r.rating}` : undefined}
                  badgeTone="rating"
                />
              ))}
            </PosterGrid>
          ) : (
            starRows.slice(0, RATED_RAIL).map((r) => (
              <RailItem key={`rr-${r.media_type}-${r.tmdb_id}`}>
                <PosterCard
                  href={`/${r.media_type === "tv" ? "show" : "movie"}/${r.tmdb_id}`}
                  title={r.title ?? ""}
                  posterPath={r.poster_path}
                  badge={pickedGrade == null && r.rating != null ? `★ ${r.rating}` : undefined}
                  badgeTone="rating"
                />
              </RailItem>
            ))
          )}
        </PosterRail>
        </div>
      )}

      {/* ===== القوائم — شبكةٌ كأختها في المكتبة (D-433) ===== */}
      {/* ⚖️ 🆕 **والتبويبُ صار قوائمَه كلَّها** (D-588، طلبُ أحمد:
          «اعرض الليستات الموجودة عنده كاملة — حتى الي معطيها قلب وماهي
          حقّته»): **قوائمُه المعلنةُ ثمّ محفوظاتُه** — **ترتيبُ صفحة
          `/lists` والمكتبة نفسُه** (قوائمي ثمّ المحفوظة)، والبطاقةُ
          والشبكةُ هما هما. **والعنوانان يفصلان الملكيّةَ عن الإعجاب**
          فلا تُنسب إليه قائمةُ غيره. */}
      {canView &&
        tab === "lists" &&
        (publicLists.length === 0 && savedLists.length === 0 ? (
          <p className="text-center text-muted py-16 text-sm">
            {t.profileEmptyLists}
          </p>
        ) : (
          <div className="space-y-6">
            {publicLists.length > 0 && (
              <PublicListsRail
                lists={listsOrdered}
                locale={locale}
                title={t.profileTabLists}
                grid
              />
            )}
            {/* ⚖️ 🆕 **وللقسم رقاقةُ On/Off لصاحبه** (D-594، حكمُه بلقطة:
                «حتى هذي حطّ لها on off») — **نموذجُ D-559**: صاحبُه يراه
                دائماً وعليه الرقاقة (وإلّا لم يجد بابَ العودة بعد
                الإطفاء)، **والزائرُ لا يصله أصلاً حين تقول «متوقّفة»**
                (النداءُ نفسُه يسقط في الموجة أعلاه). */}
            {savedLists.length > 0 && (
              <PublicListsRail
                lists={savedLists}
                locale={locale}
                title={t.savedListsSection}
                grid
                action={
                  isMe ? (
                    <SavedListsToggle
                      locale={locale}
                      initialOn={prefs.savedLists}
                    />
                  ) : undefined
                }
              />
            )}
          </div>
        ))}

      {/* ===== ما أخفيتَه، تراه أنت وحدك (D-152) ===== */}
      {canView && isMe && tab === "overview" && (
        <>
          {PROFILE_SECTIONS.filter((s) => !prefs.order.includes(s)).map(
            (sec) => (
              <div
                key={`hidden-${sec}`}
                className="flex items-center justify-between gap-3 rounded-2xl border border-dashed border-border px-4 py-3.5"
              >
                <span className="min-w-0">
                  <span className="flex items-center gap-2 text-sm font-bold text-muted">
                    <Icon
                      name={hiddenMeta[sec].icon}
                      size={16}
                      className="shrink-0"
                    />
                    <span className="truncate">{hiddenMeta[sec].label}</span>
                  </span>
                  <span className="block text-12 text-muted mt-0.5">
                    {t.profileHiddenHint}
                  </span>
                </span>
                <span className="shrink-0 text-12 text-muted border border-border rounded-full px-2.5 py-1">
                  {t.profileHiddenBadge}
                </span>
              </div>
            ),
          )}
          {/* 🆕 D-1488 — «خصّص ملفك» آخرَ «نظرة عامة»: لصاحب الملفّ ما لم يرتّب تبويباتِه وأقسامَه بيده؛ تفتح «الرئيسيّة والملفّ» على تبويب الملفّ */}
          {core.customizeHint && !nudgeOn && (
            <Link
              href="/profile/settings/home?tab=profile"
              className="block text-center text-sm text-muted hover:text-accent border border-dashed border-border rounded-xl py-4 px-3 transition"
            >
              {t.customizeProfileHint}
            </Link>
          )}
        </>
      )}
      {/* 🆕 T584 — «حمّل لوبز» لمن وصل بلا حساب (ن٩ · ق٤ «أ»): الملفُّ نفسُه بغلافه وما أظهره صاحبُه، وفي قاعه زرُّ صفحة المراجعة */}
      {!me ? <DownloadLoopzBar locale={locale} /> : null}
    </div>
  );
}
