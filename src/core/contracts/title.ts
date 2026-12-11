import type { FavCharacter, Feeling, Platform, Reactions } from "@/core/ratingExtras";
import type { SeasonPart } from "@/core/seasonParts";
import type { WatchPositionView } from "../watchPosition";
import type { ReviewImage } from "@/core/reviewImages";
/**
 * ====== عقدُ صفحة العمل — `GET /api/v1/title/{kind}/{id}` ======
 *
 * 🔑 **النوعُ هو الوثيقة** (Phase 9 §4.3 القاعدة ٣): يُستورد من الخادم
 * (ليُلزَم به الردّ) ومن التطبيق (ليُقرأ به) — **ولا OpenAPI منفصلٌ يشيخ.**
 *
 * ⚠️ **مكتوبٌ صراحةً لا مشتقٌّ من دالّة الخادم**: التطبيقُ لا يستطيع
 * استيرادَ `route.ts` (Next خادميّ)، **والعقدُ الذي لا يقرؤه الطرفان
 * ليس عقداً.** مفاتيحُ TMDB الخام (`poster_path`…) تبقى بأسمائها لأنّ
 * `core/media.ts` هو من يركّب منها روابطَ الصور — في المنصّتين.
 */

import type { TitleKind } from "./tags.ts";

export type TitleSeason = {
  season_number: number;
  name: string;
  episode_count: number;
  /** ما بُثّ فعلاً — قاعدةُ D-603 للترقيم المطلق تُطبَّق في الخادم */
  aired: number;
  /** D-988 — أوّلُ رقمِ حلقةٍ في الموسم (`firstEpisodeOf`): ١ عادةً، ونافذةُ الموسم في الترقيم المطلق —
      كي لا يكتب «حتى هنا» عبر المواسم أرقاماً لا تطابق حلقةً (أشباحُ خالد، D-603) */
  first_episode: number;
  poster_path: string | null;
  air_date: string | null;
  /** 🆕 D-1618 — أجزاءُ الموسم الطويل (عملٌ كلُّه في موسمٍ واحد فوق مئة حلقة): آركاتُ TMDB أو مئةٌ مئة.
   *  اختياريٌّ: الغيابُ = موسمٌ بلا أجزاء، وتطبيقٌ أقدم لا يقرؤه فيرى الموسمَ كما كان */
  parts?: SeasonPart[];
};

type TitleBase = {
  id: number;
  name: string;
  original_name: string | null;
  overview: string;
  poster_path: string | null;
  backdrop_path: string | null;
  status: string;
  genres: { id: number; name: string }[];
  /** 🆕 D-1479 — نسبةُ العمل بلغة القارئ («مصري»، «كوري») — `originAdjectives` نفسُها في صفحة الويب (D-562).
   *  اختياريّةٌ: تطبيقٌ أقدم لا يقرؤها، وخادمٌ أقدم لا يرسلها */
  origins?: string[];
  /** 🆕 D-1504 — أنمي (تحريكٌ يابانيُّ المنشأ، `isAnime` نفسُها في المكتبة): يكتب رأسُ التطبيق «أنمي» بدل «مسلسل/فلم».
   *  اختياريٌّ: الغيابُ = لا */
  anime?: boolean;
  vote_average: number;
  trailer_key: string | null;
  /** 🆕 المهمّة ٦٧٤ — بـ`?late=1` وحدَه: المقطعُ لم يجهز في مهلته فـ`trailer_key` فارغٌ مؤقّتاً، ويُجلب وحدَه من `/trailer` */
  trailer_late?: boolean;
};

export type TvTitlePayload = TitleBase & {
  kind: Extract<TitleKind, "tv">;
  first_air_date: string | null;
  episode_run_time: number | null;
  next_episode_to_air: {
    season_number: number;
    episode_number: number;
    air_date: string | null;
    name: string;
  } | null;
  seasons: TitleSeason[];
  aired_total: number;
  /** حالتي — فارغةٌ للزائر لا مرفوضة (D-892) */
  me: {
    following: boolean;
    dropped: boolean;
    watched_count: number;
    /** مفاتيحُ `episodeKey(season, episode)` — نفسُ شكل الويب */
    watched: string[];
    /** 🆕 T821 — الحلقاتُ التي وقفتُ فيها ولم أكملها (سيرفرُ بيتي أرسل الموضع)، الأحدثُ أوّلاً — يغيب حين لا موضع، ومن خادمٍ أقدم */
    positions?: (WatchPositionView & { season: number; episode: number })[];
    /** 🆕 D-919 — تقييمي من ١٠، أو null */
    rating: number | null;
    /** 🆕 D-1498 — غلافي المختار (`title_art`)، أو null */
    art?: TitleArtChoice | null;
    /** 🆕 D-1623 — «إخفاء الفلر»/«المسار الذهبي» من الحساب (`all` · `filler` · `golden`)، `null` = لم يختر — لأعمال القوائم وحدَها */
    skip_mode?: string | null;
    /** 🆕 T782 — كم حلقةً قيّمتُ من هذا العمل: زرُّ «شارك رأيي حلقة حلقة» يظهر من ثلاث. اختياريٌّ: الخادمُ الأقدم لا يرسله */
    episodes_rated?: number;
  };
};

export type MovieTitlePayload = TitleBase & {
  kind: Extract<TitleKind, "movie">;
  release_date: string | null;
  runtime: number | null;
  me: {
    following: boolean;
    dropped: boolean;
    watched: boolean;
    progress: unknown;
    /** 🆕 T821 — أين وقفتُ في الفيلم (سيرفرُ بيتي أرسله) — يغيب حين لا موضع، ومن خادمٍ أقدم */
    position?: WatchPositionView;
    /** 🆕 D-919 — تقييمي من ١٠، أو null */
    rating: number | null;
    /** 🆕 D-1498 — غلافي المختار (`title_art`)، أو null */
    art?: TitleArtChoice | null;
  };
};

/**
 * 🆕 D-1498 — **اختيارُ القارئ لا ما يُعرض**: كلُّ حقلٍ مسارُ TMDB اختاره بنفسه، و`null` = «الافتراضيّ».
 * يأتي منفصلاً عن `poster_path`/`backdrop_path` (وهما يبقيان صورةَ TMDB) لسببين: ورقةُ الاختيار
 * تحتاج أن تعرف ما اختاره هو لا ما يظهر، والمتابعةُ والمفضّلةُ والمشاركةُ تكتب الملصقَ الأصليّ لا ملصقي.
 * اختياريٌّ في العقد لأنّ كاشَ التطبيق قد يحمل ردّاً أقدمَ من هذا الحقل.
 */
export type TitleArtChoice = { poster: string | null; backdrop: string | null };

export type TitlePayload = TvTitlePayload | MovieTitlePayload;

/** `GET /api/v1/title/tv/{id}/season/{n}` */
export type SeasonEpisode = {
  episode_number: number;
  name: string;
  overview: string;
  air_date: string | null;
  runtime: number | null;
  still_path: string | null;
  /** حالتي — `false` دائماً للزائر */
  watched: boolean;
  /**
   * 🆕 D-1011 — **تقييمُ IMDb للحلقة**: يُطلب بـ`?r=1` كما تطلبه صفحةُ الويب
   * (`/api/season?r=1`) — رحلةٌ إلى OMDb لكلِّ موسم، فلا تُدفع إلا حين يفتح
   * المستخدمُ التقييمات. `undefined` = لم تُطلب؛ `null` = طُلبت ولا رقم.
   */
  imdb_rating?: number | null;
  /**
   * 🆕 D-1554 — **تقييمُ TMDB بديلاً** لحلقةٍ تيقّنّا أن لا رقمَ لها في IMDb وعليها ٣٠ صوتاً فأكثر
   * (`episodeTmdbFallback`). لا يجتمع مع `imdb_rating` رقماً — IMDb يغلب دائماً. يُرسم بشعارٍ رماديّ.
   */
  tmdb_rating?: number | null;
  /** تقييمي لهذه الحلقة — من `episode_ratings_of`، فارغٌ للزائر */
  my_rating?: number | null;
  /** تعليقي عليها (D-1015) */
  my_review?: string | null;
  /** 🆕 D-1503 — رايةُ الحرق لتقييمي */
  my_spoiler?: boolean;
};

/**
 * 🆕 T782 — `GET /api/v1/title/tv/{id}/episode/{s}/{e}` — **صفحةُ الحلقة** (أحمد ٥ ديسمبر: «ماتقدر تشوف آراء الناس عن الحلقة» — «١ب»):
 * الحلقةُ نفسُها، وحالتي عليها، ومراجعاتُ من كتب عنها (بحارس `episode_reviews`)، وعددُ ما في غرفة نقاشها، والسابقةُ والتالية.
 */
export type EpisodePagePayload = {
  show: { id: number; name: string; poster_path: string | null; backdrop_path: string | null };
  season_number: number;
  episode_number: number;
  name: string;
  overview: string;
  air_date: string | null;
  runtime: number | null;
  still_path: string | null;
  /** `null` = لا رقم (أو لم نعرف) */
  imdb_rating: number | null;
  /** حالتي — `false` والفراغُ للزائر */
  watched: boolean;
  /** 🆕 T822 — أين وقفتُ في هذه الحلقة (سيرفرُ بيتي) — يغيب حين لا موضع، وللمشاهَدة، ومن خادمٍ أقدم */
  position?: WatchPositionView;
  my_rating: number | null;
  my_review: string | null;
  my_spoiler: boolean;
  /** 🆕 T788 — صوري في مراجعتي للحلقة (صورُ تلك الحلقة أو GIF) — تغيب من خادمٍ أقدم */
  my_images?: ReviewImage[];
  /** 🆕 T914 — وقتُ مشاهدتي ومنصّتُها وشعوري وشخصيّتي (هجرة ٣٢٣) — تغيب من خادمٍ أقدم */
  my_watched_at?: string | null;
  my_platform?: Platform | null;
  my_feeling?: Feeling | null;
  my_fav?: FavCharacter | null;
  /** 🆕 T914 — تصويتُ المجتمع (يُحجب تحت ٢٠ صوتاً) */
  reactions?: Reactions | null;
  /** 🆕 T788 — تقييمُ لوبز للحلقة: متوسّطُ تقييمات الناس وعددُها (أحمد: «لازم فيه تقييم المجتمع يظهر للحلقة») — `null` قبل أوّل تقييم */
  community?: { avg: number; votes: number } | null;
  reviews: {
    user_id: string;
    name: string;
    username: string | null;
    avatar_url: string | null;
    rating: number | null;
    review: string;
    has_spoiler: boolean;
    updated_at: string;
    mine: boolean;
    /** 🆕 T788 */
    images?: ReviewImage[];
  }[];
  /** منشوراتُ غرفة الحلقة في نقاش العمل (الجذورُ وحدَها) */
  talk_count: number;
  prev: { season: number; episode: number } | null;
  next: { season: number; episode: number } | null;
  signed_in: boolean;
};

export type SeasonPayload = {
  tv_id: number;
  season_number: number;
  episodes: SeasonEpisode[];
};

/* ====== ملحقاتُ صفحة العمل — Phase 11-D · D2/D3 (D-956) ====== */

/** `GET /api/v1/title/{kind}/{id}/extras` — كلُّ ما حول البطل في ردٍّ ثانٍ خفيف */
export type TitleExtrasPayload = {
  /** 🆕 T684 — `tmdb`: تقييمُ TMDB بديلاً حين يُتيقَّن غيابُ IMDb (٢٠ صوتاً فأكثر) — اختياريٌّ: الخادمُ الأقدم لا يرسله */
  ratings: { imdb: string | null; rt: string | null; rated: string | null; tmdb?: string | null } | null;
  /** 🆕 T682 — `viewers`: كم عضواً في لوبز شاهده (فلماً مُعلَّماً أو حلقةً منه على الأقلّ) — عينُ صفّ الأرقام في التصميم ب.
   *  اختياريٌّ: خادمٌ أقدم أو قاعدةٌ قبل الهجرة ٢٨٩ لا ترسله، والغيابُ = خانةٌ فارغة */
  pulse: { hearts: number; votes: number; avg: number; viewers?: number };
  /** أين يُشاهَد — منطقةُ القارئ ومزوّدوها بروابطهم (إن وُجدت) */
  watch: {
    region: string;
    groups: { key: "flatrate" | "free" | "rent" | "buy"; providers: { id: number; name: string; logo_path: string | null; link: string | null }[] }[];
  } | null;
  cast: { id: number; name: string; character: string | null; profile_path: string | null }[];
  collection: { id: number; name: string; parts: { id: number; title: string; poster_path: string | null; year: string | null }[] } | null;
  related: { kind: TitleKind; id: number; title: string; poster_path: string | null; year: string | null }[];
  /** قوائمي العاديّة (لا الذكيّة) وما يحوي هذا العملَ منها — لورقة «إلى قائمة» */
  my_lists: { id: string; name: string }[];
  containing: string[];
  favorite: boolean;
  /**
   * 🆕 T680 — أقسامُ «معلومات» الجديدة (أحمد ١ ديسمبر). **كلُّها اختياريّة**: خادمٌ أقدم لا يرسلها، والغيابُ = لا قسم.
   * لا نداءَ جديدَ لأيٍّ منها: الطاقمُ والتفاصيلُ والمقاطعُ من ردود TMDB المطلوبة أصلاً، والجوائزُ من ردّ OMDb المخبّأ.
   */
  crew?: { id: number; name: string; job: string; profile_path: string | null }[];
  /** صفوفٌ جاهزةٌ بلغة القارئ؛ المفتاحُ يختار العنوان (`detail*` في القاموس) */
  details?: { key: "status" | "network" | "aired" | "release" | "original" | "language" | "companies" | "budget" | "revenue"; value: string }[];
  awards?: { wins: number; nominations: number; top: { award: "oscar" | "emmy" | "golden_globe" | "bafta"; won: number; nominated: number } | null } | null;
  /** مقاطعُ يوتيوب بالترتيب: الرسميُّ ثمّ الإعلانُ ثمّ التشويقة… (حتى ٨) */
  videos?: { key: string; name: string; type: string }[];  /**
   * 🆕 T695 — **من السينما.كوم للأعمال العربيّة** (أحمد ٢ ديسمبر «١ ج»): التقييمُ بديلاً حين يغيب IMDb (قبل TMDB)، ومدّةُ
   * الحلقة أو الفيلم، وأسماءُ المنصّات جاهزةً للعرض. **يُعرض باسمهم ويقود إلى `url` دائماً.** اختياريٌّ: الخادمُ الأقدم لا يرسله
   */
  elcinema?: { url: string; rating: string | null; minutes: number | null; platforms: string[] } | null;
};

/** 🆕 المهمّة ٦٧٤ — `GET /api/v1/title/{kind}/{id}/trailer`: مقطعُ العمل وحدَه، لصفحةٍ جاءها `trailer_late` */
export type TitleTrailerPayload = { trailer_key: string | null };

/** `GET /api/v1/title/{kind}/{id}/community` — تبويبُ المجتمع للقراءة؛ الكتابةُ في الويب (`/talk`) */
export type TitleCommunityPayload = {
  /** 🆕 T784 — `images`: صوري المختارة لرأيي (TMDB أو GIF) — تغيب من خادمٍ أقدم */
  my_review: { rating: number; review: string | null; has_spoiler: boolean; images?: ReviewImage[] } | null;
  reviews: {
    user_id: string;
    name: string;
    username: string | null;
    avatar_url: string | null;
    /** 🆕 D-1563 — `null` لمراجعة شخصيّةٍ من شخصيّات لوبز AI */
    rating: number | null;
    review: string | null;
    has_spoiler: boolean;
    updated_at: string;
    likes: number;
    replies: number;
    mine: boolean;
    /** 🆕 T784 — صورُ الرأي (حتى أربع) — تتبدّل في البطاقة؛ تغيب حين لا صور ومن خادمٍ أقدم */
    images?: ReviewImage[];
    /** 🆕 D-1563 — الشخصيّة ونطاقُ مراجعتها («الموسم الأول») — غائبٌ لرأي إنسان */
    persona?: {
      slug: string;
      scope: string | null;
      /** 🆕 T383 — النصُّ الآخرُ من المنشور (عربيٌّ لواجهةٍ إنجليزيّة أو العكس) — خادمٌ أقدم لا يرسله */
      alt?: { text: string; lang: "ar" | "en" } | null;
    };
    /** 🆕 D-1567 — هل أعجبتُ بها (قلبُ الصفّ)، وحالةُ حساب كاتبها للشارات — اختياريّةٌ: خادمٌ أقدم لا يرسلها */
    liked_by_me?: boolean;
    plan?: string | null;
    founder?: boolean | null;
    verified_at?: string | null;
  }[];
  /** نشراتُ لوبز وأخبارُه بلغة القارئ — سطرٌ وتاريخ (`bulletinLine` · `newsLine`) */
  bulletins: { line: string; at: string; replies: number }[];
  talk_path: string;
  /** 🆕 D-1567 — صاحبُ جلسة؟ قلبُ الزائر يفتح تسجيلَ الدخول — اختياريٌّ: خادمٌ أقدم لا يرسله */
  signed_in?: boolean;
  /**
   * 🆕 T681 — **عددُ تقييمات العمل لكلّ درجة** (رسمُ تبويب المراجعات): من `title_rating_bins` على التقييمات كلِّها، فيطابق
   * المجموعُ رأسَ الصفحة (الحساباتُ الخاصّةُ تُعدّ ولا تُسمّى). اختياريٌّ: خادمٌ أقدم لا يرسله، والتطبيقُ يعدّ من `raters` حينها.
   */
  bins?: { grade: number; n: number }[];
  /** 🆕 T690 — درجاتُ شخصيّات لوبز في `bins` ونبضِ الترويسة (تُعدّ ولا تُسمّى في `raters`) — يُطرح عددُها حين يُحسب «من حسابات خاصة» */
  persona_votes?: number;
  /**
   * 🆕 D-1628 — **من قيّم العمل** (برقمٍ أو بمراجعة): الناسُ وحدَهم (لا شخصيّاتُ لوبز — لا تدخل المتوسّط)، تقييمي أوّلاً ثمّ الأحدث.
   * الحسابُ الخاصُّ الذي لا أتابعه لا يُرسل (`can_view_profile`) — يُعدّ من نبض الترويسة ولا يُسمّى. اختياريٌّ: خادمٌ أقدم لا يرسله.
   */
  raters?: { user_id: string; name: string; username: string | null; avatar_url: string | null; rating: number; has_review: boolean; mine: boolean; /** 🆕 T532 — يغيب من خادمٍ أقدم */ updated_at?: string }[];
};

/** `POST /api/v1/track/favorite` — تبديلُ المفضّل؛ يعود بالحالة الحقيقيّة */
export type FavoriteBody = { tmdbId: number; mediaType: TitleKind; title: string; posterPath: string | null };
/** `POST /api/v1/lists/toggle-item` — إضافةُ عملٍ إلى قائمةٍ أو نزعُه */
export type ListToggleItemBody = { listId: string; tmdbId: number; mediaType: TitleKind; title: string; posterPath: string | null; add: boolean };

/** `GET /api/v1/title/{kind}/{id}/art` — صورُ منتقي الغلاف (D-1020) */
export type TitleArtOptionsPayload = { posters: string[]; backdrops: string[]; plus: boolean; /** 🆕 T895 — اختيارُه الحاليّ (`null` = الأصل) — خادمٌ أقدم بلاه */ mine?: TitleArtChoice | null };
/** `POST /api/v1/track/title-art` — `null` في الاثنين يعيد الافتراضيّ */
export type TitleArtBody = { tmdbId: number; mediaType: "tv" | "movie"; posterPath: string | null; backdropPath: string | null };

/** 🆕 T784 — `GET /api/v1/art/{kind}/{id}`: خلفيّاتُ العمل لمنتقي صور الرأي — مساراتُ TMDB لا روابط */
export type ArtPayload = {
  backdrops: string[];
  /** 🆕 T790 (أحمد ٦ ديسمبر: «يجيب لقطات من داخل الحلقة وليس صوره فقط») — `?s=` وحده: لقطاتُ كلِّ حلقةٍ في الموسم */
  episodes?: { episode: number; stills: string[] }[];
};
