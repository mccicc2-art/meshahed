import { ReviewMarkup } from "@/components/ReviewMarkup";
import Link from "next/link";
import { notFound } from "next/navigation";
import { realMentions } from "@/lib/mentionsCore";
import { getUser, getMyProfileLite, getMyArtFor, getEpisodeReviewOf, getEpisodeReplies, getEpisodeReviewSocial, getPostViewCounts, getWatchedForShow } from "@/lib/data";
import { displayNameOf, profileHref } from "@/core/people";
import { getTv, posterUrl, backdropUrl, episodeNames } from "@/lib/tmdb";
import { displayWorkTitle } from "@/lib/wikidata";
import { episodeReviewKey } from "@/core/postKeys";
import { dirOf } from "@/core/dir";
import { getT } from "@/lib/locale";
import { AccountBadges } from "@/components/AccountIdentity";
import { Avatar } from "@/components/Avatar";
import { SpoilerText } from "@/components/SpoilerText";
import { ReviewImageCarousel } from "@/components/ReviewImages";
import { LikeButton } from "@/components/LikeButton";
import { ShareTitleButton } from "@/components/ShareTitleButton";
import { DownloadLoopzBar } from "@/components/DownloadLoopzBar";
import { TitleHero } from "@/components/TitleHero";
import { ThreadActionBar } from "@/components/thread/ThreadShell";
import { ThreadReplyButton } from "@/components/thread/ThreadReplyButton";
import { StatChip } from "@/components/ActivityFeed";
import { timeAgoShort } from "@/core/when";
import { OwnReviewMenu } from "./OwnReviewMenu";
import { ThreadReplies } from "@/components/thread/ThreadReplies";

/**
 * 🆕 T811 — **صفحةُ مراجعة الحلقة في الويب** (`/review/tv/<مسلسل>/<صاحب>?s=&e=`): وجهةُ «تعليق» تحت بطاقتها في خطّ الويب ووجهةُ
 * جرسها (الهجرة ٣٠٥). الشكلُ شكلُ صفحة مراجعة العمل (الغلافُ ثمّ المراجعةُ ثمّ الشريطُ ثمّ الردود) والمكوّناتُ نفسُها — لا صفحةٌ
 * ثانيةٌ بهيكلٍ آخر. الفرقُ في المصدر: قلبُها وردودُها ومشاهداتُها من جداول الحلقة بمفتاحها (`e:`)، ولا قلبَ على الردود (جدولُ قلوب
 * الردود لمراجعة العمل وحدَها)، ولا «إبلاغ» على المراجعة نفسِها (لا جدولَ بلاغاتٍ لمراجعات الحلقات بعد).
 */
export async function EpisodeReview({ showId, season, episode, authorId }: { showId: number; season: number; episode: number; authorId: string }) {
  const { locale, t } = await getT();
  const key = episodeReviewKey(authorId, showId, season, episode);
  const [me, r, rows, social, views, details, myArt, namesEn, namesAr, watched] = await Promise.all([
    getUser(),
    getEpisodeReviewOf(showId, season, episode, authorId),
    getEpisodeReplies(showId, season, episode, authorId),
    getEpisodeReviewSocial([key]),
    getPostViewCounts([key]),
    getTv(showId).catch(() => null),
    getMyArtFor(showId, "tv").catch(() => null),
    episodeNames(showId, season, "en-US").catch(() => new Map<number, string>()),
    episodeNames(showId, season, "ar-SA").catch(() => new Map<number, string>()),
    getWatchedForShow(showId).catch(() => new Set<string>()),
  ]);
  /* مراجعةٌ لا تُرى (محذوفةٌ أو حسابٌ خاصّ أو حظر) ⇒ رابطٌ ميّت يقول إنه ميّت (D-181) */
  if (!r) notFound();
  const profile = me ? await getMyProfileLite() : null;
  const raw = (details as { name?: string } | null)?.name ?? "";
  const work = raw ? await displayWorkTitle(showId, "tv", raw, locale).catch(() => raw) : "";
  const poster = posterUrl(myArt?.poster_path ?? (details as { poster_path?: string | null } | null)?.poster_path ?? null, "w185");
  const backdrop = backdropUrl(myArt?.backdrop_path ?? (details as { backdrop_path?: string | null } | null)?.backdrop_path ?? null, "w780");
  const epTitle = namesEn.get(episode) ?? namesAr.get(episode) ?? null;
  const soc = social.get(key);
  const mine = !!me && me.id === authorId;
  /* الحرقُ لا يُغطّى عن صاحبه ولا عمّن شاهد الحلقة (قاعدةُ الخطّ وصفحةِ الحلقة — ٢١٧) */
  const spoiler = !!r.has_spoiler && !mine && !watched.has(`${season}:${episode}`);
  const replies = rows.map((x) => ({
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
  const whoHref = profileHref(r);
  const titleHref = `/show/${showId}`;

  return (
    <main className="pb-24">
      <TitleHero backdrop={backdrop} poster={poster} title={work} href={titleHref} mediaType="tv" avg={0} count={0} ratingLabel={t.communityRating} locale={locale} />
      <div className="px-4 sm:px-6 max-w-[680px] mx-auto">
        <article className="pt-4">
          <div className="flex items-start gap-3">
            {whoHref ? (
              <Link href={whoHref} prefetch={false} className="shrink-0 active:opacity-80 transition">
                <Avatar src={r.hide_name ? null : r.avatar_url} name={who} size={44} alt="" />
              </Link>
            ) : (
              <Avatar src={r.hide_name ? null : r.avatar_url} name={who} size={44} alt="" className="shrink-0" />
            )}
            <div className="min-w-0 flex-1">
              <span className="flex items-center min-w-0" style={{ gap: 4 }}>
                {whoHref ? (
                  <Link href={whoHref} prefetch={false} className="block min-w-0 truncate font-bold text-15 leading-tight hover:text-accent transition">
                    <bdi>{who}</bdi>
                  </Link>
                ) : (
                  <span className="min-w-0 truncate font-bold text-15 leading-tight">
                    <bdi>{who}</bdi>
                  </span>
                )}
                {r.hide_name ? null : <AccountBadges profile={r} t={t} />}
                <span className="ms-auto ps-2 shrink-0 text-12 text-muted tabular-nums">{timeAgoShort(r.updated_at, t)}</span>
                {/* 🆕 T830 — «⋯» لصاحب المراجعة: تعديلٌ وحذف (أحمد «٣أ») — والبلاغُ لا جدولَ له في مراجعات الحلقات بعد (T807) */}
                {mine && r.rating != null ? (
                  <OwnReviewMenu
                    locale={locale}
                    tmdbId={showId}
                    mediaType="tv"
                    /* اسمٌ فارغٌ (TMDB لم يُجب) لا يُكتب فوق المحفوظ: الاسمُ الأصليّ من TMDB قبل الاسم المعروض */
                    title={work || (details as { name?: string; title?: string } | null)?.name || (details as { title?: string } | null)?.title || ""}
                    posterPath={(details as { poster_path?: string | null } | null)?.poster_path ?? null}
                    rating={r.rating}
                    review={r.review}
                    hasSpoiler={!!r.has_spoiler}
                    images={r.images ?? []}
                    episode={{ season, episode, name: epTitle ?? t.seasonEpLine(season, episode) }}
                  />
                ) : null}
              </span>
              {/* اسمُ المسلسل ثمّ «الموسم · الحلقة» ثمّ النجمة — سطرُ بطاقتها في الخطّ حرفاً، واسمُ الحلقة تحته */}
              <div className="mt-0.5 flex items-center gap-1.5">
                <Link href={titleHref} prefetch={false} className="min-w-0 truncate text-12 text-muted hover:text-accent transition">
                  <bdi>{work}</bdi>
                </Link>
                <span className="shrink-0 text-12 font-bold tabular-nums">{t.seasonEpLine(season, episode)}</span>
                {r.rating != null && (
                  <span className="shrink-0 text-14 font-bold text-accent tabular-nums" title={t.rateOutOf(r.rating)}>
                    ★ <span dir="ltr">{r.rating.toFixed(1)}</span>
                  </span>
                )}
              </div>
              {epTitle ? (
                <div className="mt-px truncate text-12 text-muted">
                  <bdi>{epTitle}</bdi>
                </div>
              ) : null}
            </div>
          </div>
          {r.review?.trim() &&
            (spoiler ? (
              <SpoilerText text={r.review} locale={locale} />
            ) : (
              <p dir={dirOf(r.review)} className="fs-content mt-3 text-15 leading-relaxed text-foreground whitespace-pre-line">
                <ReviewMarkup text={r.review} locale={locale} />
              </p>
            ))}
          {r.images?.length ? <ReviewImageCarousel images={r.images} className="mt-3" veil={spoiler ? t.spoilerShow : undefined} /> : null}
        </article>

        <ThreadActionBar>
          <LikeButton
            target="episode"
            reviewUserId={authorId}
            tmdbId={showId}
            season={season}
            episode={episode}
            likes={soc?.likes ?? 0}
            likedByMe={soc?.liked ?? false}
            isMine={mine}
            readOnly={!me}
            locale={locale}
          />
          <ThreadReplyButton count={replies.length} signedIn={!!me} locale={locale} />
          <StatChip icon="chart" n={views.get(key) ?? 0} label={t.postViewsHint} />
          <ShareTitleButton path={titleHref} title={work} locale={locale} />
        </ThreadActionBar>

        {!me ? <DownloadLoopzBar locale={locale} /> : null}

        <ThreadReplies
          target={{ kind: "review", reviewUserId: authorId, tmdbId: showId, mediaType: "tv", season, episode }}
          replies={replies}
          me={profile}
          locale={locale}
          signedIn={!!me}
          mentioned={await realMentions([r.review, ...replies.map((x) => x.body)])}
        />
      </div>
    </main>
  );
}
