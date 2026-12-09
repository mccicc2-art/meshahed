import "server-only";
import { isTrendingNews } from "@/core/communityFeed";
import { sortTalkRooms, type TalkSort } from "@/core/talkSort";
import { after } from "next/server";
import type { Locale } from "@/core/i18n";
import {
  getUser,
  getNewsGenStale,
  refreshLoopzNews,
  getTalkBulletinStale,
  refreshTalkBulletins,
  getLoopzNews,
  getNewsCopy,
  getNewsLikes,
  getCommunityFeed,
  getFollowedPersonaFeed,
  getCommunityEpisodeFeed,
  EPISODE_FEED_PAGE,
  getTalkRooms,
  getGeneralRoom,
  getTalkFeed,
  getMyRoomPins,
  getGlobalRoomPins,
  getAmAdmin,
  pickTalkedAboutRoom,
  getFollows,
  getFollowingIds,
  getNewsReplyCounts,
  getReviewReplyCounts,
  getEpisodeReviewSocial,
  getPostViewCounts,
  getListReviewSocial,
  getPeopleFeatured,
  getPeopleVeterans,
  getPeopleLeaderboard,
  getPeopleRising,
  getPeopleTopReviews,
  getTopSavedListCards,
  getPersonaBoard,
  type TalkRoom,
  type TalkFeedPost,
  type ListReviewSocial,
} from "@/lib/data";
import { getLibState } from "@/lib/libState";
import { commentViewKey, episodeReviewKey, newsViewKey } from "@/core/postKeys";
import { isPersonaId } from "@/core/personas";
import { LOOPZ_ID } from "@/core/loopz";
import { mergeFeedStreams } from "@/core/feedMerge";
import { localizeRows, localizeTalkRooms } from "@/lib/localize";
import { episodeNames } from "@/lib/tmdb";
import { getBatchTranslations } from "@/lib/translate";
import {
  BOARD_ALL,
  BOARD_PREVIEW,
  GUEST_ROOMS,
  LEADERBOARD_POOL,
  VETERANS,
  type BoardSection,
} from "@/core/communityParams";

/** 🆕 R56 — سقفُ غرف «مكتبتي» الفارغة في الردّ (مكتبةُ ألف عملٍ لا تُرسل ألفَ بطاقة) */

/** 🆕 D-1605 — سقفُ الخطّ الأوّل في `community_activity`/`following_activity_v2` بلا معاملات (الهجرة ٢٢٧ لم تغيّره) */
const FIRST_PAGE = 60;
/** 🆕 D-1605 — مراجعاتُ الشخصيّات المتابَعة في كلِّ صفحة (`followed_persona_reviews`) */
const PERSONA_PAGE = 30;

/**
 * 🆕 T790 — **ثلاثةُ منابع بمؤشّرٍ واحد**: خطُّ الأعضاء ومراجعاتُ الشخصيّات (D-1605) ثمّ مراجعاتُ الحلقات للمجتمع (`community_episode_reviews`)
 * — دمجٌ على دمج (`mergeFeedStreams`)، فما كان من منبعٍ ممتلئٍ أقدمَ من حدّه ينتظر صفحتَه. وصفُّ الحلقة يُرى مرّةً: إن ارتدّ «الكل» إلى
 * خطّ المتابَعين (`getCommunityFeed`) جاء صفُّه من المنبعين معاً.
 */
function mergeThreeStreams<T extends { updated_at: string; kind: string; person: { id: string }; tmdb_id: number; day: string }>(
  member: readonly T[],
  memberFull: boolean,
  personas: readonly T[],
  personasFull: boolean,
  episodes: readonly T[],
  episodesFull: boolean,
): { items: T[]; cutoff: string | null } {
  const first = mergeFeedStreams(member, memberFull, personas, personasFull);
  const both = mergeFeedStreams(first.items, first.cutoff != null, episodes, episodesFull);
  const seen = new Set<string>();
  const items = both.items.filter((x) => {
    if (x.kind !== "ep_rate") return true;
    const k = `${x.person.id}|${x.tmdb_id}|${x.day}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  return { items, cutoff: both.cutoff };
}

/**
 * 🆕 T799 — **اسمُ الحلقة لصفوف رأي الحلقة** (أحمد ٦ ديسمبر: «عنوان الحلقة كذلك»). مراجعةُ T799:
 * - **الإنجليزيُّ أوّلاً، والعربيُّ لما لا اسمَ إنجليزيّاً له** (أعمالٌ عربيّةٌ أسماءُ حلقاتها في TMDB بالعربيّة وحدَها) — لا بحسب اسم
 *   العمل بعد التوطين: ذاك يتبدّل بإعداد القارئ، فكانت المراجعةُ الواحدةُ تُرى بسطرٍ عند قارئٍ وبلا سطرٍ عند آخر.
 * - **يبدأ مع التوطين لا بعده**، ونداءاتُه قصيرةٌ (`rail`) ولا تزيد على ثمانيةٍ معاً، وكلُّها تحت مهلة ١٫٥ ثانية: ما لم يصل يُرسم بلا
 *   سطر — سطرٌ تجميليّ لا يؤخّر الخطّ.
 * موسمٌ واحدٌ يُسأل عنه مرّةً مهما تكرّر في الصفحة.
 */
const EP_TITLE_DEADLINE_MS = 1500;
const EP_TITLE_PARALLEL = 8;
type EpRowLike = { kind: string; tmdb_id: number; epSeason?: number | null; epEpisode?: number | null };
function episodeTitlesFor(rows: readonly EpRowLike[]): Promise<Map<string, string>> {
  const seasons = [...new Set(rows.filter((r) => r.kind === "ep_rate" && r.epSeason != null && r.epEpisode != null).map((r) => `${r.tmdb_id}:${r.epSeason}`))];
  const out = new Map<string, string>();
  if (!seasons.length) return Promise.resolve(out);
  const wanted = new Set(rows.filter((r) => r.kind === "ep_rate").map((r) => `${r.tmdb_id}:${r.epSeason}:${r.epEpisode}`));
  let next = 0;
  const worker = async () => {
    while (next < seasons.length) {
      const k = seasons[next++];
      const [id, season] = k.split(":").map(Number);
      const en = await episodeNames(id, season, "en-US");
      const missing = [...wanted].filter((w) => w.startsWith(`${k}:`) && !en.has(Number(w.split(":")[2])));
      const ar = missing.length ? await episodeNames(id, season, "ar-SA") : new Map<number, string>();
      for (const [ep, name] of [...ar, ...en]) out.set(`${k}:${ep}`, name);
    }
  };
  const all = Promise.all(Array.from({ length: Math.min(EP_TITLE_PARALLEL, seasons.length) }, worker)).then(() => out);
  /* المهلةُ تعيد ما وصل حتى لحظتها — الخريطةُ نفسُها تُملأ تباعاً */
  return Promise.race([all, new Promise<Map<string, string>>((res) => setTimeout(() => res(out), EP_TITLE_DEADLINE_MS))]);
}
function withEpisodeTitles<T extends EpRowLike & { epTitle?: string | null }>(rows: T[], titles: Map<string, string>): T[] {
  if (!titles.size) return rows;
  return rows.map((r) => (r.kind === "ep_rate" && r.epEpisode != null ? { ...r, epTitle: titles.get(`${r.tmdb_id}:${r.epSeason}:${r.epEpisode}`) ?? null } : r));
}

/**
 * ====== نواةُ «المجتمع» — ما تقرؤه `/people` وما يعيده `/api/v1/community` (Phase 11-M · M0) ======
 *
 * 🔑 **نهجُ `lib/homeCore.ts` في 11-H حرفاً**: موجاتُ النداءات التي كانت في جسم
 * `app/people/page.tsx` انتقلت إلى هنا **كما هي** — الشروطُ والتوازي والسقوفُ — فالصفحةُ
 * ترسمها JSX والبابُ يعيدها JSON، **ولا نسخةَ ثانيةً من نداءات `lib/data`** (خطّة 11-M §٥).
 * الحججُ الكاملةُ لكلِّ نداءٍ (D-194/D-263/D-276/D-301/D-314/D-360 …) باقيةٌ في تاريخ الصفحة؛
 * هنا سطرُها وحدَه.
 *
 * ⚠️ **للتبويبات الثلاثة في الصفّ وحدَها** (`activity`/`talk`/`people` — D-276: تُرسم معاً
 * فتُقرأ معاً). `?tab=news` و`?tab=all` بلا شريحة (D-219) تبقى في الصفحة.
 */
export async function buildCommunity(o: {
  user: Awaited<ReturnType<typeof getUser>>;
  locale: Locale;
  scope: "all" | "following";
  /** «عرض الكل» لقسمٍ واحد، أو `null` للّوحة */
  allView: BoardSection | null;
  /** 🆕 PF-06 — أو وعدُه: بابُ التطبيق يقرأ الإعدادات مع الخطّ لا قبله، وهذه أوّلُ ما يُنتظر منها */
  translateOn: boolean | Promise<boolean>;
  talkFollowedOnly: boolean;
  /** 🆕 D-1201 — ترتيبُ «النقاشات» (الغيابُ «الأحدث») — 🆕 PF-06 أو وعدُه */
  talkSort?: TalkSort | Promise<TalkSort>;
  /** 🆕 R58 — منشوراتُ النقاش في الأنشطة و«النقاش العام» — لتطبيقٍ يعرفهما (`?talk=1`) */
  talk?: boolean;
  /** 🆕 D-1605 — مراجعاتُ شخصيّات لوبز AI التي يتابعها القارئ في الخطّ — لمن يعرفها (`personasAware`؛ الويبُ دائماً) */
  personas?: boolean;
  /** 🆕 R283 — سقفُ المعاينة: الويبُ يطلب خمساً لصفوف الحاسوب (خمسةُ مميّزين · أربعُ تعليقات · أربعُ قوائم)، والتطبيقُ على الثلاث */
  preview?: number;
}) {
  const { user, locale, allView } = o;

  const firstOut = { raw: 0 };
  /* 🆕 T339 — **ما لا يحتاج الخطَّ يبدأ معه** (أحمد ٦ نوفمبر بتسجيل: «أوّل مرّة أدخل المجتمع يكون بطيء»): كانت الدالّةُ
     اثنتي عشرةَ رحلةً إلى القاعدة واحدةً بعد أخرى — قيس الردُّ ١٫٥–٣ث من المتصفّح، و`community.open` بلا كاشٍ ٣٫٤ث وسيطاً في
     الإنتاج. الأخبارُ ومكتبتي وحالتُها ومن أتابع ونقاشُ الأصدقاء لا تعرف الخطَّ، فتُطلق هنا وتُنتظر حيث كانت تُقرأ —
     **الترتيبُ والقيمُ كما كانت حرفاً، والتوقيتُ وحدَه تغيّر.** والفشلُ يبقى في مكانه: كلُّ وعدٍ يُنتظر حيث كان يُنتظر */
  /* 🆕 T683 — ثلاثون لا اثنا عشر: الخطُّ صار يعرض أخبارَ أعمال المكتبة وحدَها (أحمد «٣ ب و ج»)، فالمرشَّحُ من نافذةٍ أوسع.
     ونصُّ المحرّر يُطلب معها بمفاتيحها (`news_copy_of`) */
  const genNewsP = getLoopzNews(30);
  const followsP = getFollows();
  const libStateP = getLibState().catch(() => undefined);
  const followingIdsP = getFollowingIds();
  const talkWaveP: Promise<[TalkFeedPost[], TalkRoom | null]> = o.talk
    ? Promise.all([user ? getTalkFeed(40) : Promise.resolve([] as TalkFeedPost[]), getGeneralRoom(40)])
    : Promise.resolve([[], null]);
  /* وعدٌ يُنتظر لاحقاً لا يُترك بلا ماسك: رفضُه قبل أن يُنتظر كان «رفضاً غيرَ مُعالج» يُسقط الدالّة في Node — فيُعلَّق
     عليه ماسكٌ صامتٌ هنا، والانتظارُ أسفلُ يرمي الخطأ نفسَه كما كان */
  for (const p of [genNewsP, followsP, followingIdsP, talkWaveP]) p.catch(() => {});
  /* موجةٌ واحدة (D-263): الغرفُ · التثبيتُ · لوحةُ الناس · من أتابع
     🆕 PF-06 (قياس الأداء ٨ ديسمبر: المجتمعُ تسعُ موجاتٍ متتالية ≈ ١ث في المعالج) — **تبدأ مع الخطّ لا بعده**: لا شيءَ فيها يقرأ
     الخطَّ ولا ترجمتَه، فكانت تنتظره بلا سبب. تُنتظر حيث كانت، والقيمُ والترتيبُ كما هما */
  const wantAll = allView !== null;
  const need = (k: BoardSection) => !wantAll || allView === k;
  const peopleWaveP = Promise.all([
    getTalkRooms(40).then((r) => localizeTalkRooms(r, locale)),
    user
      ? Promise.all([getMyRoomPins(), getGlobalRoomPins(), getAmAdmin()])
      : Promise.resolve([null, null, false] as const),
    Promise.all([
      /* T608 — «المميّزون» يُجلبون مع «الصاعدين» أيضاً: من في المميّزين لا يظهر في الصاعدين (س٥٩) — وفي «عرض الكل» للصاعدين
         يُقاس بما في صفّ المميّزين في اللوحة (حتى عشرة) */
      need("featured") || need("rising") ? getPeopleFeatured(90, wantAll ? BOARD_ALL : (o.preview ?? BOARD_PREVIEW)) : [],
      need("top") || need("rising")
        ? getPeopleLeaderboard(wantAll ? LEADERBOARD_POOL.all : LEADERBOARD_POOL.preview)
        : [],
      /* 🆕 T832 — **«المراجعاتُ الأعلى إعجاباً» أسبوعٌ لا شهر** (حكمُ أحمد ٧ ديسمبر: «آخر مراجعة تظهر يكون لها أسبوع، إذا
         وصلت ثمانية أيام ممنوع تظهر»). المدّةُ تُحسب في `people_top_review` من آخر تعديلٍ للمراجعة — التاريخُ نفسُه المكتوب
         على البطاقة — فالقسمُ واللوحةُ و«الكلّ» على سبعة أيامٍ معاً */
      need("reviews") ? getPeopleTopReviews(7, wantAll ? BOARD_ALL : (o.preview ?? BOARD_PREVIEW)) : [],
      need("lists") ? getTopSavedListCards(7, wantAll ? BOARD_ALL : (o.preview ?? BOARD_PREVIEW)) : [],
      need("rising") ? getPeopleRising(7, wantAll ? LEADERBOARD_POOL.all : LEADERBOARD_POOL.preview) : Promise.resolve(null),
      /* 🆕 T896 — «كتّاب مخضرمون»: عشرةٌ في الصفّ والقائمةُ كاملةً في «الكل» — والعتبةُ عددٌ لا نافذةُ زمن */
      need("veterans") ? getPeopleVeterans(wantAll ? VETERANS.all : VETERANS.preview, VETERANS.min) : [],
    ]),
    followingIdsP,
    /* 🆕 D-1608 — آخرُ أقسام اللوحة: الشخصيّاتُ الخمس بعدد مراجعاتها — للّوحة وحدَها (لا «عرض كلّ» لخمسة) */
    wantAll ? Promise.resolve([]) : getPersonaBoard(),
  ]);
  peopleWaveP.catch(() => {});

  /* 🆕 T790 — مراجعاتُ الحلقات في خطّ «الكل» وحدَه (الزائرُ «الكل» دائماً) — خطُّ المتابَعين يحملها من `following_activity_v2` */
  const episodesOn = !user || o.scope === "all";
  const [memberFeed, personaFeed, episodeFeed] = await Promise.all([
    getCommunityFeed(o.scope, undefined, firstOut),
    user && o.personas ? getFollowedPersonaFeed(null, PERSONA_PAGE) : Promise.resolve([]),
    episodesOn ? getCommunityEpisodeFeed(null, EPISODE_FEED_PAGE) : Promise.resolve([]),
  ]);
  /* 🆕 D-1605 — **منبعان بمؤشّرٍ واحد** (`mergeFeedStreams`): الخطُّ الأوّلُ سقفُه ٦٠، فما كان من مراجعات الشخصيّات أقدمَ من آخر
     صفٍّ فيه ينتظر صفحتَه — وإلّا قفز «الأقدم» في التطبيق فوق ما لم يُجلب */
  const followingFeed = mergeThreeStreams(memberFeed, firstOut.raw >= FIRST_PAGE, personaFeed, personaFeed.length >= PERSONA_PAGE, episodeFeed, episodeFeed.length >= EPISODE_FEED_PAGE).items;
  /* T799 — واسمُ الحلقة لصفوف رأي الحلقة، يُسأل عنه مع التوطين لا بعده */
  const epTitlesP = episodeTitlesFor(followingFeed);
  const localized = withEpisodeTitles(await localizeRows(followingFeed, locale), await epTitlesP);

  /* ترجمةُ المراجعات بلغة القارئ (D-307) — ولا تُترجَم المحجوبات (D-315) — 🆕 D-1605 ولا مراجعاتُ الشخصيّات: نصُّها بلغة القارئ أصلاً */
  const feedTranslationsP: Promise<Record<string, string>> = Promise.resolve(o.translateOn).then((on) =>
    on
      ? getBatchTranslations(
          localized
            .filter((a) => a.review?.trim() && !a.hasSpoiler && a.kind !== "ep_rate" && !isPersonaId(a.person.id))
            .map((a) => ({ id: commentViewKey(a.person.id, a.media_type, a.tmdb_id), text: a.review ?? "" })),
          locale === "ar" ? "ar" : "en",
        )
      : {},
  );
  feedTranslationsP.catch(() => {});

  /* 🆕 T339 — ما يحتاج الخطَّ وحدَه يبدأ الآن معاً (ردودُ المراجعات · القوائم) — وعددُ المشاهدات ينتظر الأخبارَ معه أسفل */
  const reviewKeys = localized.filter((a) => a.review?.trim() && a.kind !== "ep_rate").map((a) => commentViewKey(a.person.id, a.media_type, a.tmdb_id));
  const reviewRepliesP = getReviewReplyCounts(reviewKeys);
  /* 🆕 T807 — قلوبُ مراجعات الحلقات وردودُها بمفتاحها، ومشاهداتُها في العدّاد نفسِه أسفل */
  const epKeys = epReviewKeys(localized);
  const epSocialP = getEpisodeReviewSocial(epKeys);
  const listSocialP: Promise<Map<string, ListReviewSocial>> = getListReviewSocial([
    ...new Set(localized.map((a) => a.listId).filter(Boolean) as string[]),
  ]);
  for (const p of [reviewRepliesP, epSocialP, listSocialP]) p.catch(() => {});

  /* 🆕 T339 — ما يحتاج الأخبار: الإعجاباتُ وعددُ ردودها وعددُ المشاهدات — معاً، والأخبارُ وصلت */
  /* 🆕 T686 — إعجاباتُ الأخبار بمفتاح الخبر (الهجرة ٢٩١) لا بالعمل: لكلّ خبرٍ قلبُه، والزائرُ يرى الأعدادَ */
  /* 🆕 PF-06 — **تنطلق حين تجهز مفاتيحُها** (الأخبارُ ومفاتيحُ الخطّ) لا بعد موجة الغرف والناس: كانت موجةً زائدةً في كلّ فتحة */
  const postLikesP = genNewsP.then((genNews) =>
    genNews.length ? getNewsLikes(genNews.map((n) => n.key)) : { counts: {} as Record<string, number>, mine: new Set<string>() },
  );
  const newsRepliesP = genNewsP.then((genNews) =>
    genNews.length ? getNewsReplyCounts(genNews.map((n) => n.key)) : new Map<string, number>(),
  );
  const viewCountsP = genNewsP.then((genNews) => getPostViewCounts([...reviewKeys, ...epKeys, ...genNews.map((n) => newsViewKey(n.key))]));
  for (const p of [postLikesP, newsRepliesP, viewCountsP]) p.catch(() => {});

  const [roomsRaw, pinsWave, peopleTab, boardFollowing, personaBoard] = await peopleWaveP;
  const [pins, globalPins, amAdmin] = pinsWave;

  /* درجتان (D-301/D-314): تثبيتُ لوبز ثمّ تثبيتي ثمّ البقية — 🆕 D-1201: وداخلَ كلِّ درجةٍ بترتيب صاحبها
     (الأحدث · الأكثر تفاعلاً) — `sortTalkRooms` نفسُها التي يرتّب بها التطبيق في يده */
  const pinRank = (r: TalkRoom) => {
    const key = `${r.mediaType}-${r.tmdbId}`;
    if (globalPins?.has(key)) return 2;
    if (pins?.has(key)) return 1;
    return 0;
  };
  const rooms: TalkRoom[] = sortTalkRooms(roomsRaw, (await o.talkSort) ?? "latest", pinRank);

  const [featured, board, topReviews, savedLists, risingRaw, veterans] = peopleTab;
  /* 🆕 T608 (س٥٩ «أ») — **الصاعدون من آخر سبعة أيام، بلا من في المميّزين**. قبل الهجرة ٢٧٨ (`risingRaw` = null) يبقى الطرحُ
     من لوحة الأسبوع كما كان (D-198)، والاستثناءُ يسري على الحالين */
  const featuredIds = new Set(featured.map((r) => r.id));
  const rising = (risingRaw ?? board).filter((r) => !featuredIds.has(r.id));

  /* العملُ الذي يدور حوله الكلام (D-291) — وللزائر أنشطُ غرفةٍ إجمالاً (D-630) */
  const talkedAboutWeekly = wantAll ? null : pickTalkedAboutRoom(rooms);
  const talkedAbout =
    talkedAboutWeekly ??
    (!user && !wantAll && rooms.length ? rooms.reduce((best, r) => (r.posts > best.posts ? r : best)) : null);
  /* يُقاس القسمُ بما يعرضه هو (D-181) */
  const peopleEmpty =
    allView === "rising"
      ? rising.every((r) => r.total - r.prevTotal <= 0)
      : veterans.length === 0 && featured.length === 0 && board.length === 0 && topReviews.length === 0 && !rising.some((r) => r.total > r.prevTotal);

  const feedTranslations = await feedTranslationsP;
  const genNews = await genNewsP;

  /* حالةُ «+ للمشاهدة» ومكتبتي (D-205/D-850) */
  const follows = await followsP;
  const followed = new Set(follows.map((f) => `${f.media_type}-${f.tmdb_id}`));
  /* 🆕 R56 — موعدُ الحلقة القادمة المخزَّن في المكتبة (شارةُ «يعرض الآن») — بلا نداء TMDB */
  const nextAir = new Map(follows.filter((f) => f.media_type === "tv" && f.next_air_date).map((f) => [`tv-${f.tmdb_id}`, f.next_air_date as string]));
  /* 🆕 R56 → 🗑️ D-1596 — **لا غرفَ فارغةً في القائمة** (أحمد ٣٠ أكتوبر: «النقاشات ٠ مشاركة اخفيها وتظهر للشخص إذا بحث عنها» — «٣ أ»):
     كانت كلُّ أعمال المكتبة بلا غرفةٍ (حتى ١٥٠) تُرسل بطاقاتٍ «٠ مشاركة» تزحم «مكتبتي» وتثقل الردّ. البحثُ (`TalkSearch`) يبحث في
     الأعمال كلِّها لا في الحمولة، فالغرفةُ الفارغةُ تُفتح منه ومن صفحة العمل كما كانت. الحقلُ يبقى في العقد فارغاً لنسخٍ أقدم */
  const libraryRooms: TalkRoom[] = [];
  const libState = await libStateP;

  /* «أعمالي المتابَعة فقط» (D-306) · والزائرُ أفضلُ خمسٍ (D-628) */
  const roomsFiltered =
    o.talkFollowedOnly && user ? rooms.filter((r) => followed.has(`${r.mediaType}-${r.tmdbId}`)) : rooms;
  const roomsShown = user
    ? roomsFiltered
    : [...roomsFiltered].sort((a, b) => b.postsWeek - a.postsWeek || b.posts - a.posts).slice(0, GUEST_ROOMS);

  const postLikes = await postLikesP;

  const followingIds = await followingIdsP;
  /* 🆕 R58 — أحمد «٤ أ»: القلمُ دائماً، والغرفةُ إذا نشطت — للمسجَّل (الزائرُ لا يرى خطَّ الأصدقاء أصلاً) */
  const [talkFeed, generalRoom] = await talkWaveP;

  /* 🆕 T683 — **أخبارُ لوبز في المجتمع لمن يتابع لوبز، وعن أعمال مكتبته وحدَها** (أحمد ١ ديسمبر: «تابِع» تُظهر أخبارَنا في صفحتك
     «٢ أ»، ثمّ في المجتمع «٣ ب و ج»: أخبارُ أعمال قائمته فقط، متباعدةً بين منشورات الأعضاء ومجموعةً لليوم الواحد — `spaceNews`).
     كان D-360 يُريها مكتبتي وما ناقشه أصدقائي، ومن لا إشارةَ له يرى الكلّ. الباقي في حساب لوبز.
     🆕 T686 — **والخبرُ الرائجُ للجميع** (أحمد «١أ ٢أ»): ثلاثةُ إعجاباتٍ أو تعليقٌ يُظهره لغير المتابع وللزائر، ولو لم يكن العملُ
     في مكتبته — بالعددين اللذين تعرضهما بطاقتُه (`isTrendingNews`) */
  const newsRepliesEarly = await newsRepliesP.catch(() => new Map<string, number>());
  const followsLoopz = !!user && followingIds.has(LOOPZ_ID);
  const newsForMe = genNews.filter(
    (n) =>
      (followsLoopz && followed.has(`${n.media_type}-${n.tmdb_id}`)) ||
      isTrendingNews(postLikes.counts[n.key] ?? 0, newsRepliesEarly.get(n.key) ?? 0),
  );
  /* نصُّ المحرّر لما سيُعرض وحدَه — لا لثلاثين خبراً لكلّ زائر (مراجعةُ الخادم ١٠) */
  const newsCopy = newsForMe.length ? await getNewsCopy(newsForMe.map((n) => n.key)) : new Map<string, never>();

  const [newsReplies, reviewReplies, listSocial, viewCounts, epSocial] = await Promise.all([newsRepliesP, reviewRepliesP, listSocialP, viewCountsP, epSocialP]);

  return {
    localized,
    feedTranslations,
    rooms,
    roomsShown,
    libraryRooms,
    nextAir,
    pins,
    globalPins,
    amAdmin,
    veterans,
    featured,
    board,
    rising,
    topReviews,
    savedLists,
    boardFollowing,
    personaBoard,
    talkedAbout,
    peopleEmpty,
    genNews,
    newsForMe,
    newsCopy,
    followed,
    libState,
    postLikes,
    followingIds,
    newsReplies,
    reviewReplies,
    listSocial,
    viewCounts,
    epSocial,
    talkFeed,
    generalRoom,
  };
}

export type CommunityData = Awaited<ReturnType<typeof buildCommunity>>;

/** 🆕 T807 — مفاتيحُ مراجعات الحلقات المكتوبة في الخطّ (الرقمُ المجرّدُ لا قلبَ له ولا ردّ — حارسُ الهجرة ٣٠٤) */
function epReviewKeys(rows: { kind?: string; review?: string | null; person: { id: string }; tmdb_id: number; epSeason?: number | null; epEpisode?: number | null }[]): string[] {
  return rows
    .filter((a) => a.kind === "ep_rate" && a.review?.trim() && a.epSeason != null && a.epEpisode != null)
    .map((a) => episodeReviewKey(a.person.id, a.tmdb_id, a.epSeason as number, a.epEpisode as number));
}

/**
 * 🆕 D-1596 — **صفحةُ «الأقدم» في النشاط** (أحمد ٣٠ أكتوبر: «كل مانزل يعرض زيادة» — «٤ أ»): ثلاثون رأياً مكتوباً قبل
 * `before`، بالشكل الذي يرسمه الخطُّ حرفاً (`feedRows`) — لكن **بلا بقيّة المجتمع**: لا غرفَ ولا لوحةَ ناسٍ ولا أخبار؛ ما يحتاجه
 * صفُّ الرأي وحدَه (الترجمة · الردود · المشاهدات · إعجاباتُ القوائم · حالةُ المكتبة). بالأحدث دائماً: «الأكثر تفاعلاً» ترتيبُ
 * الصفحة الأولى، وما تحتها تاريخٌ متّصل. `next_before` آخرُ ما أعادته الدالّة (قبل ترشيح «الغرباء») فلا تتكرّر صفحةٌ ولا تُقفز.
 */
export async function buildFeedPage(o: {
  user: Awaited<ReturnType<typeof getUser>>;
  locale: Locale;
  before: string;
  limit: number;
  translateOn: boolean;
  /** 🆕 D-1605 — كما في `buildCommunity` */
  personas?: boolean;
}) {
  const out = { raw: 0 };
  const [memberItems, personaItems, episodeItems] = await Promise.all([
    getCommunityFeed("all", { before: o.before, limit: o.limit, out }),
    o.user && o.personas ? getFollowedPersonaFeed(o.before, PERSONA_PAGE) : Promise.resolve([]),
    getCommunityEpisodeFeed(o.before, EPISODE_FEED_PAGE),
  ]);
  /* 🆕 D-1605 — المؤشّرُ التالي حدُّ الدمج: منبعٌ امتلأ لم يقل كلَّ ما عنده؛ ولا ممتلئَ ⇒ انتهى الخطّ */
  const merged = mergeThreeStreams(memberItems, out.raw >= o.limit, personaItems, personaItems.length >= PERSONA_PAGE, episodeItems, episodeItems.length >= EPISODE_FEED_PAGE);
  const items = merged.items;
  const epTitlesP = episodeTitlesFor(items);
  const localized = withEpisodeTitles(await localizeRows(items, o.locale), await epTitlesP);
  const reviewKeys = localized
    .filter((a) => a.review?.trim() && a.kind !== "ep_rate")
    .map((a) => commentViewKey(a.person.id, a.media_type, a.tmdb_id));
  const epKeys = epReviewKeys(localized);
  const [feedTranslations, follows, followingIds, libState, reviewReplies, listSocial, viewCounts, epSocial] = await Promise.all([
    o.translateOn
      ? getBatchTranslations(
          localized
            .filter((a) => a.review?.trim() && !a.hasSpoiler && a.kind !== "ep_rate" && !isPersonaId(a.person.id))
            .map((a) => ({ id: commentViewKey(a.person.id, a.media_type, a.tmdb_id), text: a.review ?? "" })),
          o.locale === "ar" ? "ar" : "en",
        )
      : Promise.resolve({} as Record<string, string>),
    o.user ? getFollows() : Promise.resolve([] as Awaited<ReturnType<typeof getFollows>>),
    getFollowingIds(),
    getLibState().catch(() => undefined),
    getReviewReplyCounts(reviewKeys),
    getListReviewSocial([...new Set(localized.map((a) => a.listId).filter(Boolean) as string[])]),
    getPostViewCounts([...reviewKeys, ...epKeys]),
    getEpisodeReviewSocial(epKeys),
  ]);
  return {
    core: {
      talkFeed: [],
      localized,
      newsForMe: [],
      newsCopy: new Map<string, never>(),
      followingIds,
      reviewReplies,
      postLikes: { counts: {} as Record<string, number>, mine: new Set<string>() },
      newsReplies: new Map<string, number>(),
      listSocial,
      feedTranslations,
      viewCounts,
      epSocial,
      libState,
      followed: new Set(follows.map((f) => `${f.media_type}-${f.tmdb_id}`)),
    },
    /* انتهى الخطُّ حين أعادت الدالّتان أقلَّ من صفحتيهما — 🆕 D-1605 والمؤشّرُ حدُّ الدمج (`mergeFeedStreams`) */
    next_before: merged.cutoff,
  };
}


/**
 * **التجديدُ بحركة المرور** (D-210/D-215/D-261): دورةُ رصد الأخبار ونشرةُ الغرف بعد إرسال
 * الردّ — فلا ينتظرها قارئ. **والبابُ يطرقها كالصفحة** كي لا يبقى مجتمعُ التطبيق بلا تجديد.
 * `pagerTab` يحرس الأولى كما كانت في الصفحة؛ والثانيةُ لكلِّ فتحة.
 */
export async function refreshCommunityAfter(pagerTab: boolean) {
  /* 🆕 PF-06 (قياس الأداء ٨ ديسمبر) — **سؤالا «هل حان التجديد؟» خرجا من طريق الردّ**: كانا موجتين متتاليتين ينتظرهما كلُّ فاتحٍ
     للمجتمع (الأولى ٩٩ms وسطاً في الإنتاج) ونتيجتُهما ليست في الردّ. يُطلقان هنا معاً — داخل الطلب، حيث تُقرأ الكوكيز — ويُنتظران
     في `after()` بعد الإرسال. كلاهما لا يرمي (الفشلُ «لا تجديد»)، والتجديدان معاً كما كانا ردّين مستقلّين */
  const newsStaleP = pagerTab ? getNewsGenStale(10) : Promise.resolve(false);
  const talkStaleP = getTalkBulletinStale(180);
  after(async () => {
    const [newsStale, talkStale] = await Promise.all([newsStaleP, talkStaleP]);
    await Promise.all([newsStale ? refreshLoopzNews() : 0, talkStale ? refreshTalkBulletins() : 0]);
  });
}
