import { ReviewMarkup } from "@/components/ReviewMarkup";
import { smartBanner } from "@/lib/appLinks";
import Link from "next/link";
import { realMentions } from "@/lib/mentionsCore";
import { Suspense } from "react";
import { webWords } from "@/components/webWords";
import { TalkSide, TalkSideCard } from "@/components/talk/TalkSide";
import { OtherReviewsCard } from "@/components/talk/TalkSideLists";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  getUser,
  getMyProfileLite,
  getMyArtFor,
  getCommunityRating,
  getTitleReviews,
  getEpisodeReviewOf,
  getTitleReplies,
  getPostViewCounts,
} from "@/lib/data";
import { displayNameOf, profileHref } from "@/core/people";
import { getMovie, getTv, posterUrl, backdropUrl } from "@/lib/tmdb";
import { displayWorkTitle } from "@/lib/wikidata";
import { commentViewKey } from "@/core/postKeys";
import { dirOf } from "@/core/dir";
import { getT } from "@/lib/locale";
import { AccountBadges } from "@/components/AccountIdentity";
import { Avatar } from "@/components/Avatar";
import { SpoilerText } from "@/components/SpoilerText";
import { ReviewImageCarousel } from "@/components/ReviewImages";
import { FeedReviewText } from "@/components/FeedReviewText";
import { LikeButton } from "@/components/LikeButton";
import { ShareReviewButton } from "@/components/ShareReviewButton";
import { DownloadLoopzBar } from "@/components/DownloadLoopzBar";
import { ReportButton } from "@/components/ReportButton";
import { OwnReviewMenu } from "./OwnReviewMenu";
import { Icon } from "@/components/Icon";
import { TitleHero } from "@/components/TitleHero";
import { ThreadActionBar } from "@/components/thread/ThreadShell";
import { ThreadReplyButton } from "@/components/thread/ThreadReplyButton";
import { StatChip } from "@/components/ActivityFeed";
import { timeAgoShort } from "@/core/when";
import { ThreadReplies } from "@/components/thread/ThreadReplies";
import { getReplyLikes } from "@/lib/threadLikes";
import { EpisodeReview } from "./EpisodeReview";

export const dynamic = "force-dynamic";

/**
 * **صفحةُ تعليقِ شخص** (D-242، طلبُ أحمد: «صفحة الردود على الشخص تكون
 * مثل تويتر… وحتى طريقة الفتح نفس الصورة»).
 *
 * ================= وهي البابُ الذي كان ناقصاً =================
 *
 * كان تعليقُ الشخص في الخطّ يفتح **غرفةَ العمل** (`/talk`) — **فتضغط
 * كلامَ خالد فتصل إلى صفحةٍ فيها كلامُ عشرة**، وتبحث عن سطره بعينك.
 * **وهذا عكسُ ما يفعله تويتر بالضبط**: ضغطةٌ على منشورٍ تفتح **ذلك
 * المنشور** وردودَه. **ولا مكانَ لكلامٍ في هذا التطبيق بلا عنوانٍ يخصّه.**
 *
 * ================= والمِرساةُ ثلاثةُ حقولٍ لا معرّفُ صفّ =================
 *
 * `‎/review/<نوع>/<tmdb>/<صاحب>` — **لأن `reviews` مفتاحُها
 * `(user_id, tmdb_id, media_type)` ولا `id` لها**. وهي نفسُ الثلاثة
 * التي يعرّف بها الإعجابُ والردُّ ومفتاحُ المشاهدة الرأيَ — **فلا هويّةَ
 * رابعة تُخترع لنفس الشيء.**
 *
 * ⚠️ **ولا نداءَ جديداً في القاعدة:** `getTitleReviews` و`getTitleReplies`
 * تقرآن العملَ كلَّه بنداءٍ واحدٍ لكلٍّ، **ونحن نرشّح في الذاكرة**. رأيٌ
 * واحد لا يستحقّ دالّةً سابعةً معلّقة، **والعملُ الواحد لا يحمل آلافَ
 * الآراء بعد** — يوم يحملها تُكتب الدالّة.
 */
export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ type: string; id: string; user: string }>;
  searchParams: Promise<{ card?: string; s?: string; e?: string }>;
}): Promise<Metadata> {
  const { type, id, user } = await params;
  const { card, s, e } = await searchParams;
  if (type !== "tv" && type !== "movie") return {};
  const tmdbId = Number(id);
  if (!Number.isFinite(tmdbId)) return {};
  const { locale, t } = await getT();
  /* 🆕 T917 — مراجعةُ الحلقة صار لرابطها صورتُه (كانت تعود إلى صورة الموقع العامّة): الحارسُ `episode_review_of` نفسُه */
  const ep = epOf(s, e);
  if (ep && (type !== "tv" || !/^[0-9a-f-]{36}$/i.test(user))) return { robots: { index: false, follow: false } };
  const r = ep
    ? await getEpisodeReviewOf(tmdbId, ep.season, ep.episode, user)
    : (await getTitleReviews(tmdbId, type).catch(() => [])).find((x) => x.id === user);
  if (!r) return ep ? { robots: { index: false, follow: false } } : {};
  const who = displayNameOf(r, t.anonymousUser);
  const work = await workTitle(tmdbId, type, locale);
  const label = ep ? `${work} · ${locale === "en" ? `S${ep.season} E${ep.episode}` : `الموسم ${ep.season} الحلقة ${ep.episode}`}` : work;
  /* 🆕 T530 — صورةُ المشاركة من `card/route.tsx`: المراجعةُ كاملةً، أو التقييمُ وحده لرابطٍ يحمل `?card=rating` (أحمد «١أ»).
     ورأيٌ بلا درجة (شخصيّةُ AI) لا صورةَ له — تُورَّث صورةُ الجذر.
     🆕 T917 («س٣٩ ج») — الصورةُ معاينةُ Letterboxd: الصورةُ كبيرةٌ وعليها الاسمُ والدرجة */
  const v = Date.parse(r.updated_at) || 0;
  const qs = new URLSearchParams();
  if (ep) {
    qs.set("s", String(ep.season));
    qs.set("e", String(ep.episode));
  }
  if (card === "rating") qs.set("card", "rating");
  qs.set("v", String(v));
  const image = r.rating != null ? `/review/${type}/${tmdbId}/${user}/card?${qs.toString()}` : null;
  return {
    ...(image
      ? {
          /* الجذرُ يُستبدل لا يُدمج: الاسمُ والنوعُ واللغةُ تُعاد هنا وإلّا سقطت (مراجعةُ الوكيل ٢، البند ٧).
             🆕 T917 (أحمد «بدون الروابط تحت») — **لا وصفَ في المعاينة**: صندوقُ واتساب تحت الصورة يصير العنوانَ وحده. `openGraph`
             و`twitter` يُستبدلان لا يُدمجان فلا وصفَ فيهما من الجذر؛ و`description: null` الصريحُ أدناه يمنع وصفَ الموقع في الوسم العامّ،
             و`/s/…` يقرأ `null` «بلا وصف» (T874) */
          openGraph: {
            type: "website",
            siteName: t.brand,
            locale: locale === "ar" ? "ar_SA" : "en_US",
            title: t.reviewPageMeta(who, label),
            images: [{ url: image, width: 1200, height: 630, alt: t.reviewPageMeta(who, label) }],
          },
          twitter: { card: "summary_large_image", images: [image], title: t.reviewPageMeta(who, label) },
        }
      : {}),
    title: t.reviewPageMeta(who, label),
    /* 🆕 T874 — شريطُ آبل الذكيّ يفتح المراجعةَ نفسَها في التطبيق */
    itunes: smartBanner(`/review/${type}/${tmdbId}/${user}${ep ? `?s=${ep.season}&e=${ep.episode}` : ""}`),
    /* D-09 (أحمد ٣٠ نوفمبر «نخفيها الآن») — المراجعةُ مفتوحةٌ للزائر من رابطٍ وصله، لا لمحرّك البحث: صفحةٌ باسم كاتبها لا تُفهرَس
       (D-R328-b «محرّكات البحث خارج صفحات الناس») حتى يُحسم فتحُ صفحات الأعمال (D-01) */
    robots: { index: false, follow: false },
    /* 🆕 D-315 — الوصفُ لا يكشف ما حجبه كاتبُه؛ و🆕 T917 — لا وصفَ أصلاً («بدون الروابط تحت»): الصورةُ هي المعاينة */
    description: null,
  };
}

/** 🆕 T811 — `?s=&e=` معاً ⇐ مراجعةُ حلقة (`EpisodeReview`)؛ الرقمان صحيحان أو الصفحةُ صفحةُ مراجعة العمل كما كانت */
function epOf(s: string | undefined, e: string | undefined): { season: number; episode: number } | null {
  return s && e && /^\d{1,4}$/.test(s) && /^\d{1,4}$/.test(e) ? { season: Number(s), episode: Number(e) } : null;
}

export default async function ReviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ type: string; id: string; user: string }>;
  searchParams: Promise<{ s?: string; e?: string }>;
}) {
  const { type, id, user: authorId } = await params;
  if (type !== "tv" && type !== "movie") notFound();
  const mediaType = type as "tv" | "movie";
  const tmdbId = Number(id);
  if (!Number.isFinite(tmdbId)) notFound();
  const sp = await searchParams;
  const ep = epOf(sp.s, sp.e);
  if (ep) {
    if (mediaType !== "tv" || !/^[0-9a-f-]{36}$/i.test(authorId)) notFound();
    return <EpisodeReview showId={tmdbId} season={ep.season} episode={ep.episode} authorId={authorId} />;
  }

  const { locale, t } = await getT();
  const [me, reviews, allReplies] = await Promise.all([
    getUser(),
    getTitleReviews(tmdbId, mediaType),
    getTitleReplies(tmdbId, mediaType),
  ]);

  const r = reviews.find((x) => x.id === authorId);
  /* **ورأيٌ لا وجود له `notFound` لا صفحةٌ فارغة**: رابطٌ ميّت يجب أن
     يقول إنه ميّت — **وصفحةٌ فارغة تُقرأ عطلاً في التطبيق** (D-181). */
  if (!r) notFound();

  /* **الغلافُ بنفس مصادر صفحة الغرفة** (D-244، طلبُ أحمد: «أحتاج الغلاف
     تبع الفلم فوق»): TMDB للرسميّ، و`getMyArtFor` لاختيارك أنت — **صورتان
     مختلفتان لعملٍ واحد تُقرآن عملين** (D-131). و`getTv`/`getMovie` تمرّان
     على ذاكرة الطلب فلا يُدفع النداءُ مرّتين مع `workTitle`. */
  const [profile, views, work, details, myArt, community] = await Promise.all([
    me ? getMyProfileLite() : Promise.resolve(null),
    getPostViewCounts([commentViewKey(authorId, mediaType, tmdbId)]),
    workTitle(tmdbId, mediaType, locale),
    (mediaType === "tv" ? getTv(tmdbId) : getMovie(tmdbId)).catch(() => null),
    getMyArtFor(tmdbId, mediaType).catch(() => null),
    getCommunityRating(tmdbId, mediaType).catch(() => ({ avg: 0, count: 0 })),
  ]);
  const poster = posterUrl(
    myArt?.poster_path ??
      (details as { poster_path?: string | null } | null)?.poster_path ??
      null,
    "w185",
  );
  const backdrop = backdropUrl(
    myArt?.backdrop_path ??
      (details as { backdrop_path?: string | null } | null)?.backdrop_path ??
      null,
    "w780",
  );

  const replies = allReplies
    .filter((x) => x.reviewUserId === authorId)
    .map((x) => ({
      replyId: x.replyId,
      authorId: x.id,
      nickname: x.nickname,
      username: x.username,
      avatar_url: x.avatar_url,
      hide_name: x.hide_name,
      parentId: x.parentId,
      body: x.body,
      createdAt: x.createdAt,
      isMine: x.isMine,
    }));

  const who = displayNameOf(r, t.anonymousUser);
  /* 🔴 🆕 **والبابُ كان مشروطاً باسمِ مستخدمٍ لا يملكه أكثرُ الأعضاء**
     (D-655، بلاغُ أحمد): **الرابطُ هنا موجودٌ منذ يومه** — **والذي سقط
     أن صاحبَ الرأي بلا `username`**، **وسبعةَ عشرَ من واحدٍ وثلاثين
     كذلك.** **والمعرّفُ طريقٌ مفتوحٌ أصلاً** (`getProfileByUsername`
     فيها فرعُ UUID) — **ولا حرفَ يُكتب في القاعدة.** */
  const whoHref = profileHref(r);
  const titleHref = `/${mediaType === "tv" ? "show" : "movie"}/${tmdbId}`;
  const w = webWords(locale);

  return (
    <main className="pb-24">
      {/* **الغلافُ فوق، والبابُ إلى غرفة العمل في طرفه** (D-244، طلبُ
          أحمد: «فيه زر يدخّلني لصفحة تعليقات الفلم») — **عكسُ سهم صفحة
          الغرفة**: هناك الطرفُ يودّي إلى العمل، وهنا إلى كلامه. **الموضعُ
          واحدٌ والوجهةُ لصاحب الصفحة.** */}
      <TitleHero
        backdrop={backdrop}
        poster={poster}
        title={work}
        href={titleHref}
        mediaType={mediaType}
        avg={Math.round(community.avg * 10) / 10}
        count={community.count}
        ratingLabel={t.communityRating}
        locale={locale}
        end={
          <Link
            href={`/talk/${mediaType}/${tmdbId}`}
            aria-label={t.reviewOpenTalk}
            title={t.reviewOpenTalk}
            className="w-11 h-11 rounded-full bg-black/35 backdrop-blur-md border border-white/15 grid place-items-center text-white/90 active:scale-95 transition"
          >
            <Icon name="comment" size={18} />
          </Link>
        }
      />

      {/* 🆕 R264 — **الرأيُ على الحاسوب بهيكل الغرفة** (أحمد ١٨ نوفمبر): الرأيُ والردودُ في العمود العريض، وبجانبه
          «عن العمل» و«آراءٌ أخرى». وتحت ١٢٨٠ كما كان حرفاً. */}
      <div className="desk:mx-auto desk:grid desk:max-w-[1104px] desk:grid-cols-[minmax(0,760px)_300px] desk:items-start desk:justify-center desk:gap-8 desk:px-6">
      <div className="px-4 sm:px-6 max-w-[680px] mx-auto desk:mx-0 desk:max-w-none desk:px-0">
      {/* ============ التعليقُ نفسُه ============ */}
      <article className="pt-4">
        <div className="flex items-start gap-3">
          {whoHref ? (
            <Link href={whoHref} prefetch={false} className="shrink-0 active:opacity-80 transition">
              <Avatar src={r.hide_name ? null : r.avatar_url} name={who} size={44} alt="" />
            </Link>
          ) : (
            <Avatar
              src={r.hide_name ? null : r.avatar_url}
              name={who}
              size={44}
              alt=""
              className="shrink-0"
            />
          )}
          <div className="min-w-0 flex-1">
            {/* 🆕 **والغلافُ واحدٌ للحالتين** (D-773ب): من له بابٌ ومن لا
                بابَ له يقفان في صفٍّ واحد، **والشارةُ خارج الرابط** فلا
                رابطَ داخل رابط. */}
            <span className="flex items-center min-w-0" style={{ gap: 4 }}>
              {whoHref ? (
                <Link
                  href={whoHref}
                  prefetch={false}
                  className="block min-w-0 truncate font-bold text-15 leading-tight hover:text-accent transition"
                >
                  <bdi>{who}</bdi>
                </Link>
              ) : (
                <span className="min-w-0 truncate font-bold text-15 leading-tight">
                  <bdi>{who}</bdi>
                </span>
              )}
              {r.hide_name ? null : <AccountBadges profile={r} t={t} />}
              {/* 🆕 T544 — الوقتُ نسبيٌّ بجانب الاسم و«⋯» (البلاغ) في طرفه، كبطاقة المجتمع والردود (أحمد «نفس الترتيب هنا»، «1أ»).
                  ⚠️ «⋯» لا يُرسم للزائر ولا لصاحب الرأي — البلاغُ وحدَه فيه، وزرُّ بلاغٍ على كلامك عبث */}
              <span className="ms-auto ps-2 shrink-0 text-12 text-muted tabular-nums">{timeAgoShort(r.updated_at, t)}</span>
              {me && !r.isMine ? (
                <ReportButton reviewUserId={authorId} tmdbId={tmdbId} mediaType={mediaType} locale={locale} />
              ) : me && r.isMine && r.rating != null ? (
                /* 🆕 T830 — ولصاحب الرأي «⋯» بالتعديل والحذف في الموضع نفسِه (أحمد «٣أ»: التطبيق والويب) */
                <OwnReviewMenu
                  locale={locale}
                  tmdbId={tmdbId}
                  mediaType={mediaType}
                  /* اسمٌ فارغٌ (TMDB لم يُجب) لا يُكتب فوق المحفوظ: الاسمُ الأصليّ من TMDB قبل الاسم المعروض */
                  title={work || (details as { name?: string; title?: string } | null)?.name || (details as { title?: string } | null)?.title || ""}
                  posterPath={(details as { poster_path?: string | null } | null)?.poster_path ?? null}
                  rating={r.rating}
                  review={r.review}
                  hasSpoiler={!!r.has_spoiler}
                  images={r.images ?? []}
                />
              ) : null}
            </span>
            {/* **اسمُ العمل وتقييمُه في سطرٍ واحد** — نفسُ سطر خطّ النشاط
                حرفاً (D-228)، **فمن ضغط الصفَّ يجد ما ضغطه.** */}
            <div className="mt-0.5 flex items-center gap-1.5">
              <Link
                href={titleHref}
                prefetch={false}
                className="min-w-0 truncate text-12 text-muted hover:text-accent transition"
              >
                <bdi>{work}</bdi>
              </Link>
              {r.rating != null && (
                <span
                  className="shrink-0 text-14 font-bold text-accent tabular-nums"
                  title={t.rateOutOf(r.rating)}
                >
                  ★ <span dir="ltr">{r.rating.toFixed(1)}</span>
                </span>
              )}
            </div>
          </div>
        </div>

        {r.review?.trim() &&
          /* 🆕 D-315 — **الحاجبُ في صفحة الرأي نفسِها**: من فتح الرابط لم
             يكشف بعدُ، **والكشفُ ضغطتُه هو** (D-063) */
          (r.has_spoiler ? (
            <SpoilerText text={r.review} locale={locale} />
          ) : r.persona?.alt ? (
            /* 🆕 T383 — مراجعةُ شخصيّةٍ بنصّين: جزيرةُ المتن نفسُها بلا رابط (هذه صفحتُه) وتحتها «اقرأ بالعربية / Read in English» */
            <FeedReviewText review={r.review} alt={r.persona.alt} locale={locale} page />
          ) : (
            <p
              dir={dirOf(r.review)}
              className="fs-content mt-3 text-15 leading-relaxed text-foreground whitespace-pre-line"
            >
              <ReviewMarkup text={r.review ?? ""} locale={locale} />
            </p>
          ))}
        {/* 🆕 T784 — صورُ الرأي تتبدّل وحدها؛ ومع إعلان الحرق تختبئ خلف زرٍّ يكشفها القارئ */}
        {r.images?.length ? <ReviewImageCarousel images={r.images} className="mt-3" veil={r.has_spoiler ? t.spoilerShow : undefined} /> : null}
      </article>

      {/* 🆕 T544 (أحمد ٢٥ نوفمبر — «نفس الترتيب هنا»): ترتيبُ بطاقة المجتمع حرفاً — إعجابٌ · ردودٌ · مشاهداتٌ · مشاركة — بأماكنَ ثابتة.
          سطرُ التاريخ المستقلّ سقط (الوقتُ بجانب الاسم)، و«٧ شاهدوا المنشور» نصّاً صار علامةَ الأعمدة (`StatChip`)، والبلاغُ صعد إلى «⋯» */}
      <ThreadActionBar>
        <LikeButton
          reviewUserId={authorId}
          tmdbId={tmdbId}
          mediaType={mediaType}
          likes={r.likes}
          likedByMe={r.likedByMe}
          isMine={r.isMine}
          /* **الزائرُ يقرأ الرقم ولا يضغطه** (D-221) */
          readOnly={!me}
          locale={locale}
        />
        <ThreadReplyButton count={replies.length} signedIn={!!me} locale={locale} />
        <StatChip icon="chart" n={views.get(commentViewKey(authorId, mediaType, tmdbId)) ?? 0} label={t.postViewsHint} />
        {/* 🆕 T530 — يشارك المراجعةَ لا العمل، ويسأل «المراجعة كاملة» أم «التقييم فقط» حين فيها نصّ (أحمد «١أ») */}
        <ShareReviewButton
          path={`/review/${mediaType}/${tmdbId}/${authorId}`}
          title={work}
          hasText={!!r.review?.trim() && r.rating != null}
          locale={locale}
          author={r.username}
        />
      </ThreadActionBar>

      {/* 🆕 T530 — «حمّل لوبز» لمن وصل بلا حساب (أحمد «٢أ»): زرُّ صفحة الدعوة نفسُه بمراحله لكلِّ جهاز */}
      {!me ? <DownloadLoopzBar locale={locale} /> : null}

      <ThreadReplies
        target={{ kind: "review", reviewUserId: authorId, tmdbId, mediaType }}
        replies={replies}
        me={profile}
        locale={locale}
        signedIn={!!me}
        mentioned={await realMentions([r.review, ...replies.map((x) => x.body)])}
        /* 🆕 T509 — قلبٌ على كلِّ ردّ («١٥ أ»، الهجرة ٢٥٩) — يغيب إن غاب قارئُه فلا يُرسم زرّ */
        likes={await getReplyLikes("review", replies.map((x) => x.replyId)).then((l) => (l.ok ? l : undefined))}
      />
      </div>
      <TalkSide>
        <div className="pt-3 flex flex-col gap-3">
          <TalkSideCard
            icon={mediaType === "tv" ? "tv" : "film"}
            title={w.talkAbout}
            rows={[
              { label: mediaType === "tv" ? t.typeSeries : t.typeMovie, value: <bdi>{work}</bdi> },
              ...(community.count ? [{ label: t.communityRating, value: <span className="text-accent tabular-nums">★ {Math.round(community.avg * 10) / 10}</span> }] : []),
            ]}
            link={{ href: titleHref, label: w.talkWorkPage }}
          />
          <Suspense fallback={null}>
            <OtherReviewsCard tmdbId={tmdbId} mediaType={mediaType} exclude={authorId} locale={locale} />
          </Suspense>
        </div>
      </TalkSide>
      </div>
    </main>
  );
}

/**
 * **اسمُ العمل من TMDB لا من صفّ الرأي** — `reviews` تحمل التقييمَ
 * والنصَّ ولا تحمل عنواناً.
 *
 * ⚠️ **ولا نداءَ مكرَّراً**: `getTv`/`getMovie` تمرّان على ذاكرة الطلب
 * نفسِها، **فالوصفُ والصفحةُ يقتسمان نداءً واحداً** (نفسُ حكم `/talk`).
 * **والسقوطُ لا يُسقط الصفحة**: كلامُ الناس يبقى مقروءاً بلا عنوانِ عمل.
 */
async function workTitle(
  tmdbId: number,
  mediaType: "tv" | "movie",
  locale: "ar" | "en",
): Promise<string> {
  try {
    const d = await (mediaType === "tv" ? getTv(tmdbId) : getMovie(tmdbId));
    const raw =
      mediaType === "tv" ? (d as { name: string }).name : (d as { title: string }).title;
    if (!raw) return "";
    return await displayWorkTitle(tmdbId, mediaType, raw, locale);
  } catch {
    return "";
  }
}
