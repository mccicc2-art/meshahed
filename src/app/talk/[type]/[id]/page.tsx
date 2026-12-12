import Link from "next/link";
import { realMentions } from "@/lib/mentionsCore";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  getUser,
  getMyArtFor,
  getMyProfileLite,
  getCommunityRating,
  getTitleThread,
  getPostLikes,
  getPostVotes,
  getFollowState,
  isMovieWatched,
  getWatchedForShow,
  getTitleReviews,
} from "@/lib/data";
import { compareReviews } from "@/core/reviewOrder";
import { getMovie, getTv, posterUrl, backdropUrl } from "@/lib/tmdb";
import { displayWorkTitle } from "@/lib/wikidata";
import { getT, getTranslateEnabled } from "@/lib/locale";
import { bulletinLine } from "@/core/bulletinLine";
import { bulletinEpisode, inheritEpisodes, seasonsOf } from "@/core/talkEpisodes";
import { TitleHero } from "@/components/TitleHero";
import { getBatchTranslations } from "@/lib/translate";
import { HeroRatings, HeroRatingsSkeleton } from "@/components/HeroRatings";
import { ThreadReplies } from "@/components/thread/ThreadReplies";
import type { ThreadReply } from "@/components/thread/ReplyItem";
import { Icon } from "@/components/Icon";
import { Avatar } from "@/components/Avatar";
import { Suspense } from "react";
import { LoopzLogo } from "@/components/Logo";
import { getMyRating } from "@/lib/data";
import { formatDateShort } from "@/core/when";
import { webWords } from "@/components/webWords";
import { RememberRoom } from "@/components/talk/RememberRoom";
import { TalkSide, TalkSideCard } from "@/components/talk/TalkSide";
import { LibraryRoomsCard } from "@/components/talk/TalkSideLists";

export const dynamic = "force-dynamic";

/**
 * **عنوانٌ ووصفٌ لصفحةٍ تُقرأ بلا حساب** (D-221).
 *
 * **والوصفُ من الكلام نفسِه لا من قالبٍ عامّ** — أوّلُ مشاركةٍ في الغرفة،
 * **فما يراه الباحثُ هو ما سيجده**. وإن كانت الغرفةُ خاليةً فسطرٌ صادق.
 *
 * ⚠️ **ولا يُنادى TMDB مرّتين:** `getMovie`/`getTv` تمرّان على ذاكرة
 * الطلب نفسِها التي تقرؤها الصفحة، **فالنداءُ واحدٌ للاثنين.**
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ type: string; id: string }>;
}): Promise<Metadata> {
  const { type, id } = await params;
  /* 🆕 R60 — «النقاش العام»: عنوانُه ووصفُه من القاموس، ولا TMDB */
  if (type === "general" && id === "0") {
    const { t, locale } = await getT();
    return {
      title: t.talkGeneralTitle,
      description: t.talkGeneralSub,
      /* 🆕 T976 — صورةٌ صريحة: كتلةُ `openGraph` هنا تحلّ محلَّ كتلة الأب فلا تُورَّث صورةُ الجذر — كان الرابطُ يصل صندوقاً نصّيّاً
         بلا صورة، ومعاينةُ التطبيق تعرض صورةَ لوبز (المراجع) */
      openGraph: { title: t.talkGeneralTitle, description: t.talkGeneralSub, type: "article", images: [{ url: `/s/og/root?l=${locale}`, width: 1200, height: 630 }] },
      twitter: { card: "summary_large_image", title: t.talkGeneralTitle, description: t.talkGeneralSub, images: [`/s/og/root?l=${locale}`] },
    };
  }
  if (type !== "tv" && type !== "movie") return {};
  const tmdbId = Number(id);
  if (!Number.isInteger(tmdbId) || tmdbId <= 0) return {};

  const { locale, t } = await getT();
  const [details, thread] = await Promise.all([
    (type === "tv" ? getTv(tmdbId) : getMovie(tmdbId)).catch(() => null),
    getTitleThread(tmdbId, type).catch(() => []),
  ]);
  const raw = details
    ? type === "tv"
      ? (details as { name: string }).name
      : (details as { title: string }).title
    : "";
  if (!raw) return {};
  const name = await displayWorkTitle(tmdbId, type, raw, locale);

  const said = thread[0]?.body?.trim() ?? "";
  const title = t.talkRoomTitle(name, type === "tv");
  /* **وأوّلُ سطرٍ قد يكون نشرةَ Loopz** (D-261) — **وهي بلا متن**، فكان
     الوصفُ يسقط إلى «لا مشاركات» وفي الغرفة نشرة. الجملةُ تُركَّب هنا
     بنفس الدالّة التي يرسمها الخيط (`bulletinLine`).
     ⚠️ **ولا حرقَ في وصف المستند أبداً**: هذا النصُّ يذهب إلى محرّكات
     البحث وبطاقةِ المشاركة، **وحاجبٌ يُكشف في معاينةِ رابطٍ ليس حاجباً.** */
  const firstLine = said || bulletinLine(thread[0]?.kind ?? null, thread[0]?.data ?? null, t, locale);
  const description = firstLine ? firstLine.slice(0, 155) : t.talkMetaEmpty(name);

  return {
    title,
    description,
    /* 🆕 T976 — غرفةُ العمل تصل ببطاقة العمل نفسِها (`/s/og/<kind>`) — ومعاينةُ التطبيق تعرضها (`ogOfSharePath`) */
    openGraph: { title, description, type: "article", images: [{ url: `/s/og/${type}/${tmdbId}?l=${locale}`, width: 1200, height: 630 }] },
    twitter: { card: "summary_large_image", title, description, images: [`/s/og/${type}/${tmdbId}?l=${locale}`] },
  };
}

/**
 * **غرفةُ النقاش — نقاشٌ خالصٌ لا آراء** (D-257).
 *
 * ================= قرارا أحمد اللذان تنفّذهما هذه الصفحة =================
 *
 * **(١) «النقاش ليس الريفيو، يختلف».** كانت هذه الصفحةُ تعرض `TalkThread`
 * — **آراءَ العمل نفسَها** التي تعرضها صفحةُ العمل وصفحاتُ `/review`،
 * وتسمّي نفسَها نقاشاً. **وثلاثةُ أسطحٍ تعرض نفسَ الصفوف ليست ثلاثَ
 * ميزات، هي ميزةٌ واحدةٌ ضائعة.**
 *
 * **(٢) «تخرج — `/talk` تصير نقاشاً خالصاً»** (جوابُه حرفاً على سؤالي).
 * **فالآراءُ خرجت من هنا** إلى بيوتها الثلاثة: خطُّ النشاط، وتبويبُ
 * الآراء في صفحة العمل، وصفحةُ `/review` لكلِّ رأيٍ بعينه. **ولم يُحذف
 * منها شيء، نُقل موضعُ قراءتها.**
 *
 * ================= وما بقي من الترويسة ولماذا =================
 *
 * `TitleHero` بغلافه وملصقه **وتقييم المجتمع**. **والتقييمُ ليس رأياً
 * ولم يخرج:** هو **حقيقةٌ عن العمل** كسنة الإصدار — ومن يدخل غرفةً
 * ليتكلّم عن عملٍ يريد أن يعرف كيف استقبله الناس **قبل أن يكتب**.
 * **وشاراتُ حالتك** («شاهدته» · «في مكتبتك») تبقى للسبب نفسِه.
 *
 * ⚠️ **وزرُّ «رأيك» (`TalkCompose`) خرج**: هو بابُ التقييم والمراجعة،
 * **وبابٌ إلى فعلٍ لم يعد لهذه الصفحة صلةٌ به** يعِد بما لا تعرضه.
 * **ومن أراد أن يقيّم يجده في صفحة العمل** — وسهمُ الترويسة يوصله بلمسة.
 *
 * ⚠️ `type` في المسار هو `tv` أو `movie` — **مفرداتُ TMDB لا مفرداتُ
 * الروابط** (`‎/show/…` · `‎/movie/…`)، لأن مفتاحَ القاعدة `media_type`.
 * **وغيرُهما `notFound` لا افتراضٌ صامت.**
 */
export default async function TalkPage({
  params,
}: {
  params: Promise<{ type: string; id: string }>;
}) {
  /* **وتُقرأ بلا حساب** (D-221): القراءةُ للجميع والكتابةُ للمسجَّلين،
     **والحراسةُ في القاعدة لا هنا** — `title_thread` تشترط `auth.uid()`
     وتستثني المحظور، فالزائرُ يرى الترويسةَ ودعوةَ الدخول. */
  const user = await getUser();
  const signedIn = !!user;

  const { locale, t } = await getT();
  const { type, id } = await params;
  /* 🆕 R60 — «النقاش العام» (`/talk/general/0`، الهجرة ٢١٩): كان رابطُ مشاركته من التطبيق يقع على 404 هنا */
  if (type === "general") {
    if (id !== "0") notFound();
    return <GeneralTalk signedIn={signedIn} />;
  }
  if (type !== "tv" && type !== "movie") notFound();
  const mediaType = type as "tv" | "movie";
  const tmdbId = Number(id);
  if (!Number.isFinite(tmdbId)) notFound();

  /* الستّةُ معاً: لا شيء منها يعتمد على الآخر، **والتسلسلُ كان يضيف
     رحلاتٍ إلى صفحةٍ محتواها سطورُ نصّ.** */
  const [details, thread, community, myArt, me, follow, watchedIt] = await Promise.all([
    (mediaType === "tv" ? getTv(tmdbId) : getMovie(tmdbId)).catch(() => null),
    getTitleThread(tmdbId, mediaType),
    getCommunityRating(tmdbId, mediaType),
    /* **غلافُك أنت** (D-216): الغلافُ الذي اخترتَه للعمل في صفحته هو
       غلافُه هنا — **صورتان مختلفتان لعملٍ واحد تُقرآن عملين.** */
    getMyArtFor(tmdbId, mediaType).catch(() => null),
    user ? getMyProfileLite() : Promise.resolve(null),
    getFollowState(tmdbId, mediaType).catch(() => ({ following: false, dropped: false })),
    /* ⚠️ **و«شاهدته» للأفلام وحدها**: المسلسلُ يُشاهَد حلقةً حلقة، **ولا
       صفَّ واحداً يقول «شاهدتُه»** — فادّعاؤه للمسلسلات كان سيكذب. */
    mediaType === "movie" ? isMovieWatched(tmdbId).catch(() => false) : Promise.resolve(false),
  ]);
  /* 🆕 D-1508 — حلقاتُ المسلسل التي شاهدها القارئ (كلُّ ما أشّره) — غرفةُ ما لم يشاهده مغطّاة، وقائمتُها تقول «شاهدتها» */
  const [watchedEps, myRating] = await Promise.all([
    mediaType === "tv" && user ? getWatchedForShow(tmdbId, null).then((s) => [...s]).catch(() => [] as string[]) : Promise.resolve([] as string[]),
    /* 🆕 R264 — «تقييمك» في عمود الحاسوب — صفٌّ واحد، وبالتوازي مع الحلقات فلا رحلةَ تُضاف */
    user ? getMyRating(tmdbId, mediaType) : Promise.resolve(null),
  ]);

  /* 🆕 **وإعجاباتُ المشاركات بعد الخيط لا معه** (D-289): **مفاتيحُها هي
     معرّفاتُ الخيط نفسِه**، فلا تُنادى قبل أن يصل. **ونداءٌ واحدٌ
     للغرفة كلِّها** (D-164/D-205)، **وسقوطُه صامتٌ فيُرسم الزرُّ
     بصفر.** */
  /* 🆕 T502 — **المراجعاتُ خرجت من الغرفة** (أحمد ٢٢ نوفمبر: «المراجعات لحال والنقاش لحال» — نقضُ R56/D-1518). تُقرأ هنا لصفِّ
     «المراجعات» فوق الخيط وحده: عددُها وثلاثةُ وجوهٍ بترتيب تبويبها (`compareReviews`)، والضغطُ يفتح تبويبَها في صفحة العمل */
  const reviews = (await getTitleReviews(tmdbId, mediaType).catch(() => [])).filter((r) => r.review?.trim());
  const reviewFaces = reviews
    .map((r) => ({ r, k: { mine: r.isMine, ai: !!r.persona, likes: r.likes, at: r.updated_at } }))
    .sort((a, b) => compareReviews(a.k, b.k))
    .slice(0, 3)
    .map(({ r }) => r.avatar_url ?? null);
  const [postLikesRaw, postVotes] = await Promise.all([
    getPostLikes(thread.map((p) => p.postId)).catch(() => ({
      counts: {} as Record<string, number>,
      mine: [] as string[],
    })),
    /* 🆕 **والأصواتُ معها** (D-305، الهجرة ٩٤) — نفسُ المفاتيح فنفسُ
       اللحظة، **والسقوطُ صامتٌ بصفر** (D-179). */
    getPostVotes(thread.map((p) => p.postId)),
  ]);
  const postLikes = postLikesRaw;

  /* 🆕 **ترجمةُ كلام الأعضاء بلغة القارئ** (D-307) — **النشراتُ ثنائيّةُ
     اللغة أصلاً** (`name_ar`/`name_en`) فلا تدخل، **والمفتاحُ غائبٌ؟
     خريطةٌ فارغةٌ والأصلُ وحدَه** (D-077). */
  const translations = (await getTranslateEnabled())
    ? await getBatchTranslations(
    [
      ...thread.filter((p) => !p.kind && p.body?.trim()).map((p) => ({ id: p.postId, text: p.body })),
    ],
        locale === "ar" ? "ar" : "en",
      )
    : {};



  /* TMDB ساقطٌ أو المعرّف خاطئ؟ **الكلامُ يبقى** — العنوانُ مخزَّنٌ مع
     كل مشاركة (نمطُ D-048)، فالصفحة تُرسم من القاعدة وحدها. و`notFound`
     هنا كان سيُخفي حواراً قائماً لأن مصدراً خارجياً تعذّر. */
  const rawTitle = details
    ? mediaType === "tv"
      ? (details as { name: string }).name
      : (details as { title: string }).title
    : "";
  const title = rawTitle
    ? await displayWorkTitle(tmdbId, mediaType, rawTitle, locale)
    : t.talkFallbackTitle;

  const posterPath = (details as { poster_path?: string | null } | null)?.poster_path ?? null;
  const backdropPath = (details as { backdrop_path?: string | null } | null)?.backdrop_path ?? null;
  const poster = posterUrl(myArt?.poster_path ?? posterPath, "w185");
  const backdrop = backdropUrl(myArt?.backdrop_path ?? backdropPath, "w780");
  const href = `/${mediaType === "tv" ? "show" : "movie"}/${tmdbId}`;
  /* **النبذةُ من TMDB مباشرةً** — `details` مقروءةٌ أصلاً لهذه الصفحة،
     **فلا نداءَ جديد** (D-198). و`?.trim()` لأن TMDB تُرجع نصّاً فارغاً
     لا `null` حين لا تملك ترجمة. */
  const avg = Math.round(community.avg * 10) / 10;
  /* 🆕 D-1495 — حلقةُ كلِّ سطر (النشرةُ من `data`، والمشاركةُ من عمودها، والردُّ يرث جذرَه) ومواسمُ المنتقي — نظيرُ `talkPayload` */
  const episodeOf = new Map(
    inheritEpisodes(
      thread.map((p) => ({
        id: p.postId,
        parent_id: p.parentId,
        ...(p.kind === "episode" ? (bulletinEpisode(p.data) ?? { season: null, episode: null }) : { season: p.season, episode: p.episode }),
      })),
    ).map((r) => [r.id, r]),
  );
  const seasons = mediaType === "tv" ? seasonsOf(details) : [];
  /* 🆕 R264 — صفوفُ «عن العمل»: آخرُ حلقةٍ شاهدتها (أكبرُ موسمٍ ثمّ حلقة) وموعدُ القادمة من TMDB — كلاهما في يد الصفحة أصلاً */
  const w = webWords(locale);
  const lastEp = watchedEps
    .map((k) => k.split(":").map(Number))
    .filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b) && a > 0)
    .reduce<{ s: number; e: number } | null>((m, [a, b]) => (!m || a > m.s || (a === m.s && b > m.e) ? { s: a, e: b } : m), null);
  const nextEp = mediaType === "tv" ? ((details as { next_episode_to_air?: { air_date?: string | null } | null } | null)?.next_episode_to_air?.air_date ?? null) : null;

  return (
    <main className="pb-24">
      <TitleHero
        backdrop={backdrop}
        poster={poster}
        title={title}
        sub={t.talkRoomTitle(title, mediaType === "tv")}
        href={href}
        mediaType={mediaType}
        avg={avg}
        count={community.count}
        ratingLabel={t.communityRating}
        locale={locale}
        /* 🆕 **تقييمُ IMDb والتصنيفُ العمريّ تحت الاسم** (D-286، طلبُ
           أحمد). **خلف `Suspense`** لأن OMDb رحلةُ شبكةٍ خارجية —
           **والترويسةُ تُرسم فوراً والسطرُ يلحق** (D-071)، **وهيكلُه
           بارتفاع السطر فلا تقفز الكتلة** (D-046).
           **والمعرّفُ يأتي مع تفاصيل الفيلم، ويُحلُّ للمسلسل داخل
           المكوّن** — وهو تقسيمُ `HeroRatings` القائم، لا شرطٌ جديد. */
        meta={
          <Suspense fallback={<HeroRatingsSkeleton compact />}>
            <HeroRatings
              compact
              ageLabel={t.ageRating}
              imdbId={(details as { imdb_id?: string | null } | null)?.imdb_id ?? null}
              tvId={mediaType === "tv" ? tmdbId : undefined}
            />
          </Suspense>
        }
        /* 🆕 **ووصفُ الغرفة صعد إلى الغلاف** (D-286، طلبُ أحمد: «اكتب
           العنوان في المساحة في الغلاف»). **النصُّ هو نفسُه حرفاً** —
           وهو ما يجعل من ضغط بطاقةً يجد عنوانَها فوق الغرفة (D-257) —
           **وإنما تركَ متنَ الصفحة للنبذة ثم للكلام.** */
        /* ⚖️ 🆕 **وسهمُ «افتح صفحة العمل» حُذف** (D-297، نصُّ أحمد:
           «السهم اللي فوق يمين احذفه، لأن اللي يبغى بيانات المسلسل يضغط
           على صورته»). **وحجّتُه صحيحةٌ وحرفيّة: الملصقُ والاسمُ رابطٌ
           واحدٌ إلى الوجهة نفسِها منذ أوّل يوم** — **فكان بابين إلى غرفةٍ
           واحدة** (D-266: أرخصُ عنصرٍ هو الذي لا يُرسم).
           ⚠️ **ولم يسقط `end` من `TitleHero`**: صفحةُ `/review` تضع فيه
           **علامةَ تعليقٍ تفتح النقاش** — **وجهةٌ أخرى لا نسخةٌ من
           الملصق** — **والمعاملُ يُحذف حين يسقط قارئوه كلُّهم لا أوّلُهم**
           (D-214). */
      />

      {/* ⚖️ **ووصفُ الغرفة غادر المتنَ إلى الغلاف** (D-286، طلبُ أحمد:
          «اكتب العنوان في المساحة في الغلاف»).
          **وسيرتُه في سطرين:** كان `h1` ثانياً في صفحةٍ فيها `h1`، فنزل
          في D-284 إلى سطرٍ خافت، **ثم صعد اليوم إلى الفراغ الذي كان في
          الغلاف** — **والنصُّ لم يتغيّر في المرّتين** (D-257).
          **فصار أوّلُ ما يقرؤه القارئُ في المتن نبذةَ العمل، ثم الكلام.** */}
      <div className="px-3 sm:px-6 max-w-xl mx-auto mt-1">
        {/* ⚖️ 🆕 R53 — **النبذةُ حُذفت** (أحمد ٢١ أكتوبر: «احذف وصف العمل ما يحتاج»): الغرفةُ للكلام، والملصقُ والاسمُ في الغلاف
            رابطٌ إلى صفحة العمل لمن أراد النبذة (D-297). نقضٌ لـD-284/D-304 */}

        {/* **شاراتُ حالتك — تُقرأ ولا تُضغط** (D-217): «المُطَوَّق يُضغط
            والعاري يُقرأ»، فلا يظنُّها أحدٌ زرّين ويضغطهما بلا أثر. */}
        {/* 🆕 R54 — «شاهدته»/«في مكتبتك» انتقلتا إلى سطر العدد في `TalkEpisodeBar`؛ بقيت دعوةُ الزائر وحدَها */}
        {!signedIn && (
        <div className="mt-2 flex items-center gap-3 flex-wrap">
          {(
            /* **دعوةٌ لا جدار** (D-221): الزائرُ قرأ الحوار أوّلاً،
               **فالطلبُ يأتي بعد أن رأى لماذا.** */
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 active:scale-95 transition hover:border-accent"
            >
              <Icon name="comment" size={13} className="shrink-0 text-accent" />
              <span className="text-12 font-bold">{t.talkSignInToWrite}</span>
            </Link>
          )}
        </div>
        )}
      </div>

      {/* **الخيطُ شجرةٌ كـReddit** (طلبُ أحمد: «تكون مثل Reddit لا مثل
          تويتر») — والحجّةُ كاملةً في رأس `ThreadReplies`.
          **والعنوانُ والملصقُ والغلافُ يُمرَّرون ليُكتبوا مع الصفّ**: بطاقةُ
          الغرفة تقرؤهما من المشاركات لا من TMDB (D-164). */}
      {/* 🆕 **وحشوةُ الخيط ضاقت** (D-296، طلبُ أحمد: «فيه هوامش يمين
          ويسار فاضية»): **١٢px لا ١٦** على الجوال، **وتبقى ٢٤ على العريض**
          حيث المساحةُ ليست شحيحة. **ومع سقوط عمود الوجه صار المكسبُ
          ٥٦px في كلِّ سطر.** */}
      {/* 🆕 R264 — **الغرفةُ على الحاسوب عمودان** (أحمد ١٨ نوفمبر — «أ»): الخيطُ أعرض (٧٦٠ بدل ٥٧٦)، وبجانبه «عن العمل»
          و«غرفٌ من مكتبتك» ثابتين. وتحت ١٢٨٠ كما كان حرفاً: عمودُ القراءة وحده، والعمودُ الثاني لا يُرسم. */}
      <RememberRoom kind={mediaType} id={tmdbId} title={rawTitle || title} poster={myArt?.poster_path ?? posterPath} />
      <div className="desk:mx-auto desk:mt-3 desk:grid desk:max-w-[1104px] desk:grid-cols-[minmax(0,760px)_300px] desk:items-start desk:justify-center desk:gap-8 desk:px-6">
      <div className="px-3 sm:px-6 max-w-xl mx-auto mt-3 desk:mx-0 desk:mt-0 desk:max-w-none desk:px-0">
        {/* 🆕 T502 — **المراجعاتُ لحالها والنقاشُ لحاله** (أحمد ٢٢ نوفمبر، «٢ ب ٣ أ ٤ أ ٥ أ»): صفٌّ واحدٌ فوق الخيط — عددُها وثلاثةُ
            وجوهٍ بترتيب تبويبها وسهم — يفتح صفحةَ العمل على تبويب المراجعات (`#community` يقرؤه `DetailTabs`). شكلُ سطر «آخر حلقة»
            (`TalkTvBar`) بحدِّ الإطار لا التمييز. يغيب عند الصفر */}
        {reviews.length ? (
          <Link
            href={`${href}#community`}
            className="mb-1 flex w-full items-center gap-2.5 rounded-2xl border border-border bg-surface px-3 py-2.5 active:scale-[0.99] transition hover:border-accent"
          >
            <Icon name="people" size={16} className="shrink-0 text-accent" />
            <span className="flex min-w-0 flex-1 items-center gap-1.5">
              <span className="truncate text-14 font-bold">{t.tabTitleReviews}</span>
              <span className="text-13 font-semibold text-muted tabular-nums">{reviews.length}</span>
            </span>
            <span className="flex shrink-0">
              {reviewFaces.map((src, i) => (
                <span key={i} className={`flex rounded-full ring-2 ring-surface ${i ? "-ms-2" : ""}`}>
                  {src ? <Avatar src={src} size={26} alt="" /> : <span className="size-[26px] rounded-full border border-border bg-surface-2" />}
                </span>
              ))}
            </span>
            <Icon name="chevron-down" size={14} className="shrink-0 text-muted -rotate-90 rtl:rotate-90" />
          </Link>
        ) : null}
        <ThreadReplies
          /* 🆕 **إعجاباتُ الغرفة — نداءٌ واحدٌ لكلِّ مشاركاتها** (D-289،
             الهجرة ٩٠). **بعد الخيط لأن مفاتيحَه هي مدخلُه**، **وقبل
             الرسم فلا يقفز الرقم** (D-046). */
          likes={postLikes}
          target={{
            kind: "talk",
            tmdbId,
            mediaType,
            title: rawTitle || null,
            posterPath,
            backdropPath,
          }}
          votes={postVotes}
          translations={translations}
          replies={[...thread.map((p): ThreadReply => ({
            replyId: p.postId,
            authorId: p.authorId,
            nickname: p.nickname,
            username: p.username,
            avatar_url: p.avatar_url,
            hide_name: p.hide_name,
            parentId: p.parentId,
            body: p.body,
            createdAt: p.createdAt,
            isMine: p.isMine,
            /* 🆕 D-261 — تمرُّ كما جاءت، **والصفُّ يقرّر متنَه** */
            kind: p.kind,
            data: p.data,
            spoiler: p.spoiler,
            /* 🆕 D-271 — إعلانُ الكاتب، **والصفُّ يحجب متنَه به** */
            hasSpoiler: p.hasSpoiler,
            /* 🆕 D-312 — الصورةُ من عمودها الحقيقيّ (الهجرة ٩٧) */
            imagePath: p.imagePath,
            /* 🔴 🆕 **والـGIF يعبر معها** (D-423، شكوى أحمد: «GIF أقدر
               أختاره وبعد ما أرسله يختفي ما يظهر»).
               **والعطلُ كان هنا وحدَه**: العمودُ في القاعدة والدالّةُ
               تعيده و`data.ts` تقرؤه و`ReplyItem` يرسمه — **وهذه
               الخريطةُ الصريحةُ في الصفحة نسيَته**، فيسافر مع النسخة
               التفاؤليّة ويسقط عند أوّل تحديث. **وخريطةُ حقولٍ مكتوبةٌ
               بيدٍ تُنسى حقلاً، ولا يشتكي منها المترجمُ لأن الحقلَ
               اختياريّ** — سيرةُ D-179 مقلوبةً: التسامحُ الذي يحمي من
               العطل يخفي النسيان. */
            gifId: p.gifId,
            /* 🆕 D-1443 — بطاقةُ العمل (درسُ السطر أعلاه: الخريطةُ الصريحةُ تُنسى حقلاً) */
            share: p.share,
            season: episodeOf.get(p.postId)?.season ?? null,
            episode: episodeOf.get(p.postId)?.episode ?? null,
          })),
          ]}
          seasons={seasons}
          watchedEps={watchedEps}
          mentioned={await realMentions(thread.map((p) => p.body))}
          myState={watchedIt ? "watched" : follow.following ? "library" : null}
          me={me}
          locale={locale}
          signedIn={signedIn}
        />
      </div>
      <TalkSide>
        <TalkSideCard
          icon="tv"
          title={w.talkAbout}
          rows={[
            ...(lastEp ? [{ label: w.talkYourProgress, value: t.diaryEpisode(lastEp.s, lastEp.e) }] : []),
            ...(nextEp ? [{ label: w.talkNextEpisode, value: formatDateShort(nextEp, t) }] : []),
            ...(myRating ? [{ label: w.talkYourRating, value: <span className="text-accent tabular-nums">★ {myRating.rating}</span> }] : []),
            { label: w.talkInRoom, value: w.talkPostsN(thread.filter((p) => !p.kind).length) },
          ]}
          link={{ href, label: w.talkWorkPage }}
        />
        {user ? (
          <Suspense fallback={null}>
            <LibraryRoomsCard exclude={`${mediaType}-${tmdbId}`} locale={locale} />
          </Suspense>
        ) : null}
      </TalkSide>
      </div>
    </main>
  );
}

/**
 * ====== 🆕 R60 — «النقاش العام» في الويب (أحمد ٢١ أكتوبر: «نفذ وارفع للويب») ======
 *
 * غرفةٌ واحدةٌ للموقع كلِّه، صفوفُها في `title_posts` بـ`media_type = 'general'` و`tmdb_id = 0` (D-1527) —
 * **فالخيطُ نفسُه** (`ThreadReplies`) بهدفٍ `general`، والكتابةُ والحذفُ والإعجابُ بمعرّف المشاركة كما في كلِّ غرفة.
 * ⚖️ **ولا `TitleHero`**: لا غلافَ ولا ملصقَ ولا تقييمَ لغرفةٍ بلا عمل — **رمزُ لوبز والعنوانُ ووصفُه**، كما في التطبيق.
 * ولا مراجعاتٍ ولا حلقاتٍ ولا «شاهدته» — كلُّها صفاتُ عمل.
 */
async function GeneralTalk({ signedIn }: { signedIn: boolean }) {
  const { locale, t } = await getT();
  const [thread, me] = await Promise.all([getTitleThread(0, "general"), signedIn ? getMyProfileLite() : Promise.resolve(null)]);
  const [likes, votes] = await Promise.all([
    getPostLikes(thread.map((p) => p.postId)).catch(() => ({ counts: {} as Record<string, number>, mine: [] as string[] })),
    getPostVotes(thread.map((p) => p.postId)),
  ]);
  const translations = (await getTranslateEnabled())
    ? await getBatchTranslations(
        thread.filter((p) => p.body?.trim()).map((p) => ({ id: p.postId, text: p.body })),
        locale === "ar" ? "ar" : "en",
      )
    : {};

  return (
    <main className="pb-24">
      <header className="px-3 sm:px-6 max-w-xl mx-auto pt-6 flex items-center gap-3">
        <LoopzLogo variant="mark" size={56} />
        <div className="min-w-0">
          <h1 className="text-20 font-bold leading-tight">{t.talkGeneralTitle}</h1>
          <p className="text-14 text-muted mt-0.5">{t.talkGeneralSub}</p>
        </div>
      </header>
      {!signedIn && (
        <div className="px-3 sm:px-6 max-w-xl mx-auto mt-3">
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 active:scale-95 transition hover:border-accent"
          >
            <Icon name="comment" size={13} className="shrink-0 text-accent" />
            <span className="text-12 font-bold">{t.talkSignInToWrite}</span>
          </Link>
        </div>
      )}
      <div className="px-3 sm:px-6 max-w-xl mx-auto mt-3">
        <ThreadReplies
          likes={likes}
          votes={votes}
          translations={translations}
          target={{ kind: "talk", tmdbId: 0, mediaType: "general", title: null, posterPath: null, backdropPath: null }}
          mentioned={await realMentions(thread.map((p) => p.body))}
          replies={thread.map((p): ThreadReply => ({
            replyId: p.postId,
            authorId: p.authorId,
            nickname: p.nickname,
            username: p.username,
            avatar_url: p.avatar_url,
            hide_name: p.hide_name,
            parentId: p.parentId,
            body: p.body,
            createdAt: p.createdAt,
            isMine: p.isMine,
            kind: p.kind,
            data: p.data,
            spoiler: p.spoiler,
            hasSpoiler: p.hasSpoiler,
            imagePath: p.imagePath,
            gifId: p.gifId,
            share: p.share,
            season: null,
            episode: null,
          }))}
          seasons={[]}
          watchedEps={[]}
          myState={null}
          me={me}
          locale={locale}
          signedIn={signedIn}
        />
      </div>
    </main>
  );
}
