import "server-only";
import { listReviewKey, type FeedItem, type LoopzNewsItem, type PublicListCard, type TalkRoom } from "@/lib/data";
import type { Dict, Locale } from "@/core/i18n";
import { commentViewKey, episodeReviewKey, newsViewKey } from "@/core/postKeys";
import { newsLine, newsSource } from "@/core/newsLine";
import { bulletinLine, bulletinEpisodeShort } from "@/core/bulletinLine";
import { roomAiring } from "@/core/talkEpisodes";
import { toLibraryListCard } from "@/lib/listCard";
import { groupBareRatings, groupNewsByDay, orderCommunityFeed, spaceNews, type FeedSort, type RatingsGroup } from "@/core/communityFeed";
import { daysUntil, newsType } from "@/core/newsCopy";
import { LOOPZ_ID } from "@/core/loopz";
import type { CommunityData } from "@/lib/communityCore";
import type {
  CommunityFeedRow,
  CommunityLibState,
  CommunityListCard,
  CommunityRoom,
} from "@/core/contracts/community";

/**
 * ====== من متغيّرات الصفحة إلى JSON — لا حسابَ هنا (Phase 11-M · M0) ======
 * الشكلُ وحدَه يتغيّر (القاعدة ٦، نهجُ `me/home`): الخطُّ بالمرشِّح والمرتِّب نفسَيهما
 * (`orderCommunityFeed`)، والسطورُ بقوالب القاموس نفسِها (`newsLine` · `bulletinLine`).
 */

/**
 * 🆕 T683 — عنوانُ المحرّر قد يبدأ باسمٍ لاتينيّ («Ted Lasso» يعود…) والقوالبُ القديمةُ كانت تبدأ بكلمةٍ عربيّة: بطاقةٌ بلا اتّجاهٍ
 * صريح (النسخُ الأقدم من التطبيق) تقرأ أوّلَ حرفٍ قويّ فترسم الجملةَ العربيّة من اليسار. علامةُ RLM في أوّلها تُصلحه للنسخ كلِّها.
 */
function rtlLead(line: string, locale: Locale): string {
  if (locale === "en" || !line) return line;
  const first = line.match(/[A-Za-z\u0600-\u06FF]/)?.[0];
  return first && /[A-Za-z]/.test(first) ? `\u200F${line}` : line;
}

const NO_LIB: CommunityLibState = { added: false, watched: false, progress: 0, dropped: false };

/** 🆕 D-1596 — ما يقرؤه `feedRows` من النواة وحدَه: صفحةُ «الأقدم» (`buildFeedPage`) تبني هذا القدرَ لا المجتمعَ كلَّه */
export type FeedCore = Pick<
  CommunityData,
  | "talkFeed"
  | "localized"
  | "newsForMe"
  | "newsCopy"
  | "followingIds"
  | "reviewReplies"
  | "postLikes"
  | "newsReplies"
  | "listSocial"
  | "feedTranslations"
  | "viewCounts"
  | "epSocial"
  | "libState"
  | "followed"
>;

export function libOf(core: Pick<CommunityData, "libState" | "followed">, tmdbId: number, mediaType: "tv" | "movie"): CommunityLibState {
  const key = `${mediaType}-${tmdbId}`;
  const s = core.libState?.of(tmdbId, mediaType);
  /* غيابُ `libState` يُبقي `followed` وحدَها — سماويٌّ كما في الويب (D-850) */
  return s ? { ...s } : { ...NO_LIB, added: core.followed.has(key) };
}

export function feedRows(
  core: FeedCore,
  o: {
    meId: string;
    showStrangers: boolean;
    sort: FeedSort;
    t: Dict;
    locale: Locale;
    report?: { quiet: boolean };
    /** 🆕 T457 — بطاقاتُ التقييمات المجمّعة — لتطبيقٍ يعرفها (`?ratings=1`)؛ المفتاحُ يُرشِّحها في يده */
    ratings?: boolean;
  },
): CommunityFeedRow[] {
  /* 🆕 R58 — منشوراتُ النقاش بشكل `FeedTalkLike` (الشخصُ والوقتُ والعدّادان) */
  const talk = core.talkFeed.map((p) => ({ ...p, created_at: p.createdAt }));
  const ratings = o.ratings ? groupBareRatings(core.localized, { meId: o.meId, followingIds: core.followingIds }) : [];
  /* 🆕 T807 (مراجعةُ الوكيل) — الترتيبُ يقرأ قلوبَ مراجعة الحلقة وردودَها من جدولَيها، لا قلوبَ «النشاط» التي يحملها صفُّها:
     كانت «الأكثر تفاعلاً» ترتّبها بعددٍ غيرِ الذي يُرسم تحتها */
  const epReplies = new Map<string, number>();
  const comments = core.localized.map((a) => {
    if (a.kind !== "ep_rate" || a.epSeason == null || a.epEpisode == null) return a;
    const k = episodeReviewKey(a.person.id, a.tmdb_id, a.epSeason, a.epEpisode);
    const soc = core.epSocial?.get(k);
    if (!soc) return { ...a, likes: 0 };
    epReplies.set(k, soc.replies);
    return { ...a, likes: soc.likes };
  });
  const ordered = orderCommunityFeed<FeedItem, LoopzNewsItem & { more: LoopzNewsItem[] }, (typeof talk)[number], RatingsGroup<FeedItem>>({
    comments,
    ratings,
    talk,
    /* 🆕 T683 — أخبارُ اليوم بطاقةٌ (`groupNewsByDay`) */
    news: groupNewsByDay(
      core.newsForMe.filter((n) => newsLine(n, o.t, o.locale) !== null),
      (n) => (core.postLikes.counts[n.key] ?? 0) + (core.newsReplies.get(n.key) ?? 0),
    ),
    meId: o.meId,
    followingIds: core.followingIds,
    showStrangers: o.showStrangers,
    sort: o.sort,
    reviewReplies: core.reviewReplies,
    epReplies,
    newsLikes: core.postLikes.counts,
    newsReplies: core.newsReplies,
    report: o.report,
  });
  /* 🆕 T683 — خبرٌ بعد كلِّ خمسة منشوراتٍ للأعضاء (أحمد «٢ أ») */
  return spaceNews(ordered, 5).map((r): CommunityFeedRow => {
    if (r.kind === "ratings") {
      const g = r.item;
      return {
        kind: "ratings",
        key: g.key,
        view_key: g.key,
        item: {
          person: g.person,
          day: g.day,
          updated_at: g.updated_at,
          items: g.items.map((a) => ({
            tmdb_id: a.tmdb_id,
            media_type: a.media_type,
            title: a.title,
            poster_path: a.poster_path,
            rating: a.rating ?? 0,
            lib: libOf(core, a.tmdb_id, a.media_type),
          })),
        },
      };
    }
    if (r.kind === "talk") {
      const p = r.item;
      const safe = typeof p.imagePath === "string" && p.imagePath.startsWith("https://") ? p.imagePath : null;
      return {
        kind: "talk",
        key: `t-${p.id}`,
        view_key: p.id,
        item: {
          id: p.id,
          tmdb_id: p.tmdbId,
          media_type: p.mediaType,
          title: p.title,
          poster_path: p.posterPath,
          person: p.person,
          body: p.body,
          created_at: p.createdAt,
          has_spoiler: p.hasSpoiler,
          image: safe,
          gif_id: p.gifId,
          season: p.season,
          episode: p.episode,
          via: p.via,
          hot: p.hot,
        },
        likes: p.likes,
        liked_by_me: p.likedByMe,
        replies: p.replies,
        lib: p.mediaType === "general" ? { ...NO_LIB } : libOf(core, p.tmdbId, p.mediaType),
      };
    }
    const mk = `${r.item.media_type}-${r.item.tmdb_id}`;
    if (r.kind === "comment") {
      const a = r.item;
      /* 🆕 D-1503 — **صفُّ تقييم الحلقة له مفتاحُه** (لا مفتاحَ مراجعة العمل): ترجمةُ مراجعة العمل وردودُها ومشاهداتُها
         ليست له.
         🆕 T807 (أحمد «قلب رد و مشاهده و نشر عشان الكل يكون نفس التناسق» · «٣ أ») — **وله الآن قلبُه وردودُه ومشاهداتُه بمفتاحه**
         (`e:` — الهجرة ٣٠٤): مراجعةٌ مكتوبةٌ تُعدّ وتُعجَب ويُردّ عليها كمراجعة العمل. الرقمُ المجرّد بلا نصٍّ يبقى بلا عدّاد */
      const ep = a.kind === "ep_rate";
      const epKey = ep && a.review?.trim() && a.epSeason != null && a.epEpisode != null ? episodeReviewKey(a.person.id, a.tmdb_id, a.epSeason, a.epEpisode) : null;
      const soc = epKey ? core.epSocial?.get(epKey) : undefined;
      const vk = ep
        ? (epKey ?? `${commentViewKey(a.person.id, a.media_type, a.tmdb_id)}#s${a.epSeason ?? 0}e${a.epEpisode ?? 0}`)
        : commentViewKey(a.person.id, a.media_type, a.tmdb_id);
      const ls = a.listId ? core.listSocial.get(listReviewKey(a.listId, a.person.id)) : undefined;
      return {
        kind: "comment",
        /* T790 — مراجعةُ الحلقة ومراجعةُ العمل للشخص نفسِه في اليوم نفسِه صفّان: «-ep» يفرّق مفتاحيهما (المنبعان صارا يلتقيان في «الكل») */
        key: `c-${a.person.id}-${a.listId ?? mk}-${a.day}${ep ? "-ep" : ""}`,
        view_key: vk,
        /* قلبُ مراجعة الحلقة من جدولها لا من قلوب مراجعة العمل التي يحملها الصفّ */
        item: ep ? { ...a, likes: soc?.likes ?? 0, likedByMe: soc?.liked ?? false } : a,
        translated: ep ? null : (core.feedTranslations[vk] ?? null),
        replies: ep ? (soc?.replies ?? 0) : (core.reviewReplies.get(vk) ?? 0),
        /* 🆕 T606 (q46 «أ») — **صفرٌ لا «لا رقم»**: الخادمُ لا يرسل صفَّ ما لم يُشاهَد، فكان المنشورُ الجديدُ بلا عدّاد، والتطبيقُ لا
           يعدّ ما لا عدّادَ له (يقرؤه عدّاداً معطّلاً قبل الهجرة ٧٤) — فلا يأتيه عدٌّ من التطبيق أبداً */
        views: ep ? (epKey ? (core.viewCounts.get(epKey) ?? 0) : null) : (core.viewCounts.get(vk) ?? 0),
        i_follow_them: core.followingIds.has(a.person.id),
        lib: libOf(core, a.tmdb_id, a.media_type),
        list_social: a.listId
          ? { likes: ls?.likes ?? 0, replies: ls?.replies ?? 0, liked_by_me: ls?.likedByMe ?? false }
          : null,
      };
    }
    return newsRowOf(core, r.item, o);
  });
}

export function roomOut(core: CommunityData, r: TalkRoom, t: Dict, locale: Locale): CommunityRoom {
  const key = `${r.mediaType}-${r.tmdbId}`;
  return {
    ...r,
    bulletin_line: r.bulletin ? bulletinLine("episode", r.bulletin, t, locale) : null,
    episode_line: bulletinEpisodeShort(r.bulletin, t),
    pin: core.globalPins?.has(key) ? 2 : core.pins?.has(key) ? 1 : 0,
    /* 🆕 D-1201 — شريحةُ «أعمالي»: مكتبةُ القارئ (`followed` — المجموعةُ نفسُها التي كان يُرشِّح بها D-306) */
    mine: core.followed.has(key),
    /* 🆕 R56 — شارةُ «يعرض الآن» (للمسلسل وحدَه — موعدُ الفيلم عرضٌ لا حلقة) */
    airing: r.mediaType === "tv" ? roomAiring(r.bulletin, core.nextAir.get(key), new Date().toISOString().slice(0, 10)) : null,
  };
}

/** بطاقةُ القائمة بالمشكِّل الواحد (D-068) — الاسمُ المنسَّقُ بلغة القارئ داخلَه */
export function listOut(c: PublicListCard, locale: Locale): CommunityListCard {
  return toLibraryListCard(c, locale);
}

export const followsLoopz = (core: CommunityData) => core.followingIds.has(LOOPZ_ID);

/**
 * 🆕 T690 — **صفُّ خبر لوبز** وحده — يبنيه خطُّ المجتمع (`feedRows`) وحسابُ لوبز (`lib/loopzAccount`) بالمشكِّل نفسِه، فالبطاقتان
 * تقرآن الحقولَ نفسَها (النصّ · النوع · الحقائق · الخلفيّة · الإعجاب بمفتاح الخبر).
 */
export function newsRowOf(
  core: Pick<FeedCore, "newsCopy" | "postLikes" | "newsReplies" | "viewCounts" | "libState" | "followed">,
  item: LoopzNewsItem & { more: LoopzNewsItem[] },
  o: { t: Dict; locale: Locale },
): Extract<CommunityFeedRow, { kind: "news" }> {
  const { more, ...n } = item;
  const vk = newsViewKey(n.key);
  const ed = core.newsCopy.get(n.key);
  /* الإنجليزيُّ بلا نصٍّ إنجليزيّ يرجع إلى `newsLine` الإنجليزيّ لا إلى العربيّ (مراجعتا الخادم والتطبيق) */
  const text = ed ? (o.locale === "en" ? (ed.copy.en ?? null) : ed.copy.ar) : null;
  const f = ed?.copy.facts;
  return {
    kind: "news",
    /* مفتاحُ البطاقة يومُها لا أحدثُ أخبارها — خبرٌ ثانٍ في اليوم نفسِه لا يعيد تركيبَ الصفّ */
    key: `n-day-${new Date((Date.parse(n.published_at) || 0) + 3 * 3_600_000).toISOString().slice(0, 10)}`,
    view_key: vk,
    item: n,
    line: rtlLead(text?.h ?? newsLine(n, o.t, o.locale) ?? "", o.locale),
    ...(text ? { copy: { h: text.h, k: text.k } } : {}),
    news_type: newsType(n.kind, n.data),
    /* الأيّامُ الباقية تُحسب الآن لا يومَ كُتب الخبر (مراجعةُ الخادم ١) */
    ...(f ? { facts: { season: f.season, date: f.date, days_until: daysUntil(f.date), weekday_ar: f.weekday_ar, date_ar: f.date_ar, date_en: f.date_en } } : {}),
    ...(ed?.backdrop_path ? { backdrop_path: ed.backdrop_path } : {}),
    ...(ed?.copy.big && ed.copy.slides?.length === 3 && o.locale !== "en" ? { slides: ed.copy.slides } : {}),
    ...(more.length
      ? {
          more: more.map((m) => ({
            key: m.key,
            tmdb_id: m.tmdb_id,
            media_type: m.media_type,
            title: m.title,
            poster_path: m.poster_path,
            line: rtlLead((o.locale === "en" ? core.newsCopy.get(m.key)?.copy.en?.h : core.newsCopy.get(m.key)?.copy.ar.h) ?? newsLine(m, o.t, o.locale) ?? "", o.locale),
          })),
        }
      : {}),
    source: newsSource(n),
    /* T686 — إعجابُ الخبر بمفتاحه (الهجرة ٢٩١) */
    likes: core.postLikes.counts[n.key] ?? 0,
    liked_by_me: core.postLikes.mine.has(n.key),
    replies: core.newsReplies.get(n.key) ?? 0,
    views: core.viewCounts.get(vk) ?? 0,
    lib: libOf(core, n.tmdb_id, n.media_type),
  };
}
