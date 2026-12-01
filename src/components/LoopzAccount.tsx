import Link from "next/link";
import { num, type Dict, type Locale } from "@/core/i18n";
import { backdropUrl, posterUrl } from "@/core/media";
import { timeAgoShort } from "@/core/when";
import { newsTone, type LoopzAccountPayload, type LoopzNewsRow } from "@/core/contracts/loopzAccount";
import { Icon } from "./Icon";
import { BackButton } from "./BackButton";
import { FollowUserButton } from "./FollowUserButton";
import { LikeButton } from "./LikeButton";
import { NewsComment } from "./NewsComment";
import { ShareTitleButton } from "./ShareTitleButton";
import { PublicListsRail } from "./PublicListsRail";
import { PageTabs } from "./ui/PageTabs";
import { VerifiedBadge, badgeLabelsOf } from "./AccountIdentity";
import { LoopzStories } from "./LoopzStory";

/**
 * ====== 🆕 T690 — صفحةُ حساب لوبز في الويب (التصميم «د»، نظيرُ `LoopzAccountScreen` في التطبيق) ======
 * الهويّةُ والنبذةُ و«تابِع» وسطرُها · شريطُ «الأحدث» وشاشةُ القصّة (`LoopzStories`) · تبويباتُ الأخبار · القوائم · حول في الرابط
 * (`?tab=`، كتبويبات الملفّ) · وفي الأخبار «أخبار قائمتي» / «كلّ الأخبار» (`?scope=`) و«قادم في التقويم».
 * القراءةُ كلُّها من `buildLoopzAccount` (الخادم) — لا حالةَ عميلٍ إلّا القصص.
 */
/* الألوانُ الثابتةُ تُمزج بلون النصّ: تغمق على الأرض الفاتحة وتبقى زاهيةً على الداكنة (تباينُ «النهاري» — مراجعةُ آيفون) */
const TONE: Record<string, string> = { success: "var(--success)", error: "var(--error)", warn: "color-mix(in srgb, #F97316 72%, var(--foreground))", info: "color-mix(in srgb, #3b82f6 72%, var(--foreground))", violet: "color-mix(in srgb, #A78BFA 65%, var(--foreground))", muted: "var(--muted)", accent: "var(--accent)" };

type Lists = Parameters<typeof PublicListsRail>[0]["lists"];

export function LoopzAccount({
  t,
  locale,
  a,
  profileId,
  bio,
  followers,
  following,
  signedIn,
  isMe,
  lists,
  tab,
  scope,
}: {
  t: Dict;
  locale: Locale;
  a: LoopzAccountPayload;
  profileId: string;
  bio: string | null;
  followers: number;
  following: boolean;
  signedIn: boolean;
  isMe: boolean;
  lists: Lists;
  tab: "news" | "lists" | "about";
  scope: "mine" | "all" | null;
}) {
  const sc = scope ?? (signedIn && a.mine_count > 0 ? "mine" : "all");
  const rows = a.news.filter((r) => sc === "all" || r.mine);
  const base = "/u/loopz";
  return (
    <div className="space-y-5 pb-10 max-w-2xl mx-auto">
      <div className="flex items-center px-2 pt-[calc(var(--safe-top)+4px)]">
        <BackButton locale={locale} />
        <span className="ms-auto">
          <ShareTitleButton path={base} title="Loopz" locale={locale} />
        </span>
      </div>

      <section className="px-4 space-y-3">
        <div className="flex items-center gap-3.5">
          {/* eslint-disable-next-line @next/next/no-img-element -- شعارُ لوبز */}
          <img src="/loopz-mark.png" alt="" className="size-[72px] rounded-full bg-black border border-border" />
          <div className="min-w-0">
            <p className="flex items-center gap-1.5">
              <span dir="ltr" className="text-24 font-extrabold">Loopz</span>
              <VerifiedBadge t={badgeLabelsOf(t)} />
            </p>
            <p className="text-[calc(13px*var(--fs))] text-muted">
              @loopz · {t.loopzListsCount(num(lists.length, locale))}
            </p>
          </div>
        </div>
        {bio ? <p className="text-14 leading-[22px]">{bio}</p> : null}
        {!isMe ? (
          <div className="space-y-2">
            {signedIn ? (
              <FollowUserButton targetId={profileId} locale={locale} initialFollowing={following} initialRequested={false} size="md" />
            ) : (
              <Link href="/login" className="inline-flex h-10 items-center rounded-lg bg-accent px-5 text-14 font-bold text-[color:var(--on-accent)]">
                {t.loopzFollow}
              </Link>
            )}
            <p className="text-12 text-muted leading-[18px]">{t.loopzFollowHint}</p>
          </div>
        ) : null}
      </section>

      <LoopzStories stories={a.stories} locale={locale} />

      <PageTabs
        items={[
          { key: "news", label: t.loopzTabNews, href: `${base}?tab=news`, replace: true },
          { key: "lists", label: t.loopzTabLists, href: `${base}?tab=lists`, replace: true },
          { key: "about", label: t.loopzTabAbout, href: `${base}?tab=about`, replace: true },
        ]}
        active={tab}
        ariaLabel="Loopz"
        asNav
        autoHide={false}
      />

      {tab === "news" ? (
        <div className="px-4 space-y-4">
          {signedIn ? (
            <div role="radiogroup" className="flex gap-1 rounded-xl border border-border bg-surface p-1">
              {(["mine", "all"] as const).map((k) => (
                <Link
                  key={k}
                  href={`${base}?tab=news&scope=${k}`}
                  replace
                  role="radio"
                  aria-checked={sc === k}
                  className={`flex-1 h-[38px] rounded-lg inline-flex items-center justify-center gap-1.5 text-14 ${sc === k ? "bg-surface-2 font-bold" : "text-muted"}`}
                >
                  {k === "mine" ? <Icon name="bookmark" size={13} className={sc === k ? "text-accent" : ""} /> : null}
                  {k === "mine" ? t.loopzMyNews : t.loopzAllNews}
                  {k === "mine" && a.mine_count > 0 ? <span className="text-accent font-bold tabular-nums">{num(a.mine_count, locale)}</span> : null}
                </Link>
              ))}
            </div>
          ) : null}

          {a.upcoming.length ? (
            <section>
              <Link href="/calendar" prefetch={false} className="flex items-center gap-1.5 mb-2.5 text-[calc(16px*var(--fs))] font-extrabold">
                <Icon name="calendar" size={16} />
                {t.loopzUpcoming}
              </Link>
              <div className="flex gap-2.5 overflow-x-auto pb-1">
                {a.upcoming.map((u) => (
                  <Link key={u.key} href={`/${u.media_type === "tv" ? "show" : "movie"}/${u.tmdb_id}`} prefetch={false} className="shrink-0 w-[112px] rounded-card border border-border bg-surface p-2 space-y-2">
                    <span className="block text-12 text-muted truncate">
                      {u.weekday} <b className="text-14 text-accent">{u.day_label}</b>
                    </span>
                    <span className="block aspect-[2/3] rounded-md overflow-hidden bg-surface-2">
                      {u.poster_path ? (
                        // eslint-disable-next-line @next/next/no-img-element -- ملصقٌ صغير
                        <img src={posterUrl(u.poster_path, "w185") ?? ""} alt={u.title} className="w-full h-full object-cover" />
                      ) : null}
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          ) : null}

          {rows.length ? (
            <div className="divide-y divide-[color:var(--divider)]">
              {rows.map((r) => (
                <NewsRow key={r.key} r={r} t={t} locale={locale} />
              ))}
            </div>
          ) : (
            <p className="text-center text-muted py-8 leading-[21px]">{sc === "mine" ? t.loopzEmptyMine : t.loopzEmptyAll}</p>
          )}
        </div>
      ) : tab === "lists" ? (
        lists.length ? (
          <PublicListsRail lists={lists} locale={locale} title={t.loopzTabLists} />
        ) : (
          <p className="text-center text-muted py-8">{t.profileEmptyLists}</p>
        )
      ) : (
        <section className="px-4 space-y-2.5">
          <h2 className="text-[calc(16px*var(--fs))] font-extrabold">{t.loopzAboutWhat}</h2>
          <ul className="space-y-2">
            {t.loopzAboutItems.map((line) => (
              <li key={line} className="flex items-center gap-2.5 text-14">
                <span className="size-1.5 rounded-full bg-accent" />
                {line}
              </li>
            ))}
          </ul>
          <p className="text-[calc(13px*var(--fs))] text-muted leading-5">{t.loopzAboutHow}</p>
          <p className="text-[calc(13px*var(--fs))] text-muted">
            {num(followers, locale)} {t.followersLabel}
          </p>
        </section>
      )}
    </div>
  );
}

function NewsRow({ r, t, locale }: { r: LoopzNewsRow; t: Dict; locale: Locale }) {
  const n = r.item;
  const type = r.news_type ?? n.kind;
  const color = TONE[newsTone(type)];
  const titleHref = `/${n.media_type === "tv" ? "show" : "movie"}/${n.tmdb_id}`;
  const bg = r.backdrop_path ? backdropUrl(r.backdrop_path, "w780") : null;
  const soon = r.mine && typeof r.facts?.days_until === "number" && r.facts.days_until >= 0;
  return (
    <article className="py-4 space-y-2.5">
      <div className="flex gap-3">
        <div className="min-w-0 flex-1 space-y-2">
          <span className="inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-12 font-bold" style={{ color, borderColor: `color-mix(in srgb, ${color} 40%, transparent)`, background: `color-mix(in srgb, ${color} 10%, transparent)` }}>
            <span className="size-1.5 rounded-full bg-current" />
            {t.newsChip(type)}
          </span>
          <Link href={`/post/${encodeURIComponent(n.key)}`} prefetch={false} className="block">
            <p className="text-[calc(17px*var(--fs))] font-extrabold leading-[25px]" dir={locale === "en" ? "ltr" : "rtl"}>{r.line}</p>
            <p className="mt-1 text-12 text-muted">{[r.source ? t.newsPerSource(r.source.name) : null, timeAgoShort(n.published_at, t)].filter(Boolean).join(" · ")}</p>
          </Link>
          {r.copy?.k && !bg ? <p className="text-14 text-muted leading-[21px] line-clamp-3">{r.copy.k}</p> : null}
        </div>
        {!bg ? (
          <Link href={titleHref} prefetch={false} className="shrink-0 w-16 aspect-[2/3] rounded-md overflow-hidden bg-surface-2">
            {n.poster_path ? (
              // eslint-disable-next-line @next/next/no-img-element -- ملصقٌ صغير
              <img src={posterUrl(n.poster_path, "w185") ?? ""} alt={n.title} className="w-full h-full object-cover" />
            ) : null}
          </Link>
        ) : null}
      </div>
      {bg ? (
        <Link href={titleHref} prefetch={false} className="block aspect-video rounded-card overflow-hidden bg-surface-2">
          {/* eslint-disable-next-line @next/next/no-img-element -- خلفيّةُ العمل */}
          <img src={bg} alt={n.title} className="w-full h-full object-cover" />
        </Link>
      ) : null}
      {r.mine_line ? (
        <p className="flex items-center gap-1.5 text-[calc(13px*var(--fs))] font-bold text-accent">
          <Icon name="bookmark" size={13} />
          {r.mine_line}
        </p>
      ) : null}
      <div className="flex items-center gap-3">
        {soon ? (
          <Link href="/calendar" prefetch={false} className="inline-flex items-center gap-1.5 h-[34px] rounded-lg border border-border px-3 text-[calc(13px*var(--fs))] font-bold">
            <Icon name="calendar" size={15} />
            {t.loopzInCal}
          </Link>
        ) : null}
        <div className="ms-auto">
          <NewsComment
            postKey={n.key}
            replies={r.replies}
            label={t.actionComment}
            locale={locale}
            before={<LikeButton target="post" postKey={n.key} tmdbId={n.tmdb_id} mediaType={n.media_type} likes={r.likes} likedByMe={r.liked_by_me} isMine={false} locale={locale} />}
            after={<ShareTitleButton path={titleHref} title={n.title} locale={locale} />}
          />
        </div>
      </div>
    </article>
  );
}
