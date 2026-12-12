import type { RatingExtras } from "@/core/ratingExtras";
import type { ReviewImage } from "@/core/reviewImages";
/**
 * ====== عقودُ التتبّع — `POST /api/v1/track/*` ======
 *
 * 🔑 **أربعةُ مساراتٍ لا مسارٌ بعلَم** (القاعدة ٦ في المستودع: علَمٌ يقلب
 * الردَّ كلَّه بابٌ لخطأٍ صامت). كلُّ مسارٍ جسمٌ واحدٌ وردٌّ واحد.
 *
 * 🔑 **الأجسامُ تطابق مدخلاتِ `actions.ts` حرفاً** — لا ترجمةَ في الغلاف،
 * فلا موضعَ يفترق فيه التطبيقُ عن الويب في معنى حقل.
 */

import type { TitleKind } from "./tags.ts";

export type EpisodeRef = { season: number; episode: number; runtime: number | null };

/** `POST /track/episode` — تبديلُ حلقةٍ واحدة */
export type ToggleEpisodeBody = {
  showTmdbId: number;
  season: number;
  episode: number;
  runtime: number | null;
  watched: boolean;
  title?: string | null;
  posterPath?: string | null;
};

/** `POST /track/watch-up-to` — كلُّ ما قبل هذه الحلقة (وهي معها) */
export type WatchUpToBody = {
  showTmdbId: number;
  episodes: EpisodeRef[];
  title?: string | null;
  posterPath?: string | null;
};

/** `POST /track/season` — موسمٌ كاملٌ: شوهد أو لم يُشاهَد */
export type SetSeasonBody = {
  showTmdbId: number;
  episodes: EpisodeRef[];
  watched: boolean;
  title?: string | null;
  posterPath?: string | null;
};

/** `POST /track/movie` */
export type ToggleMovieBody = {
  movieTmdbId: number;
  runtime: number | null;
  watched: boolean;
};

/** ردُّ كلِّ كتابةِ تتبّع — لا بياناتَ، الوسومُ هي الردّ */
export type TrackResult = { done: true };

/**
 * 🆕 D-1079 — ردُّ `POST /track/show-watched`: **ما أضافه الختمُ بعينه** (ما يعيده `markShowWatched`)
 * — عهدةُ الرجعة الصادقة (D-047/D-604): «تراجع» يحذف هذا القدرَ وحدَه لا سجلَّ صاحبه. `done` باقٍ
 * فيقرأه كلُّ منادٍ قديم كما كان.
 */
export type ShowWatchedResult = { done: true; added: { s: number; e: number }[] };

/** 🆕 D-1079 — `POST /track/episodes-unmark`: نفسُ `unmarkEpisodes` — يحذف الحلقاتِ المذكورة وحدَها */
export type UnmarkEpisodesBody = { showTmdbId: number; episodes: { s: number; e: number }[] };

/**
 * 🆕 D-1505 — **«غيّر يوم المشاهدة» من سجلّ المشاهدة**: الصفُّ (فيلمٌ، أو حلقاتُ الصفِّ المدموج بعينها) يُزاح أيّاماً كاملة —
 * ساعةُ كلِّ حلقةٍ تبقى كما كانت، ولا يصير شيءٌ في المستقبل. `shiftDays` بين −٣٦٦٠ و٣٦٦٠ وليس صفراً (T975).
 */
export type MoveWatchDayBody = { mediaType: "tv" | "movie"; tmdbId: number; episodes?: { s: number; e: number }[]; shiftDays: number };

/**
 * 🆕 Phase 11 · B3 (D-936) — **أفعالُ قائمة Hold في المكتبة الأصليّة**: «الحلقةُ
 * التالية» و«تعليمُ الكلّ» و«إعادةُ المشاهدة» تحتاج قائمةَ الحلقات المبثوثة،
 * **والويبُ يحسبها في الخادم** (`markNextEpisode` · `markShowWatched` ·
 * `startRewatch` في `actions.ts`). الشاشةُ الأصليّةُ تنادي الدوالَّ نفسَها
 * بمعرّف المسلسل وحدَه — **لا نسخةَ ثانيةً من حساب «التالية» في العميل** (D-145).
 */
export type ShowRefBody = { showTmdbId: number };

/**
 * 🆕 T649 — «متى شاهدتها؟» في التطبيق (أحمد ٢٩ نوفمبر: «هذي الميزة كانت موجودة في المتصفح ليه ماهي موجوده في التطبيق؟» — «١ أ»):
 * ورقةُ الويب `SeasonDateSheet` (D-798/D-802) بفعلها نفسِه `backdateSeasonWatches` — المواسمُ التي عُلّمت للتوّ تأخذ تواريخَ عرضها.
 */
export type SeasonDatesBody = {
  showTmdbId: number;
  seasons: number[];
  /** الحلقاتُ التي عُلّمت للتوّ وحدَها — «شاهدته» للمسلسل لا يمسّ ما شوهد قبله بتاريخه (المراجعة الثانية) */
  episodes?: { s: number; e: number }[];
  /**
   * 🆕 T925 (أحمد ١١ ديسمبر «س٥١ د»: «فيه خيار تحديد تاريخ لكل موسم») — موسمٌ هنا يأخذ هذا التاريخَ لكلّ حلقاته بدل تاريخ عرضها.
   * ما في `seasons` ولا يرد هنا يأخذ تاريخَ العرض كما كان. التاريخُ ISO كامل، والخادمُ يقصّ المستقبلَ وما قبل ١٩٠٠.
   */
  at?: { s: number; at: string }[];
};
export type SeasonDatesResult = { updated: number };

/**
 * 🆕 D-916 — المتابعةُ من التطبيق. بلا «تابِع» كان الطريقُ الوحيدُ إلى
 * المكتبة أن تشاهد حلقةً؛ فيلمٌ «للمشاهدة لاحقاً» لم يكن له باب.
 * الأجسامُ تطابق `follow`/`unfollow`/`setDropped` في `actions.ts` حرفاً.
 */

/** `POST /track/follow` — إلى المكتبة (للمشاهدة) */
export type FollowBody = {
  tmdbId: number;
  mediaType: TitleKind;
  title: string;
  posterPath: string | null;
};

/** `POST /track/unfollow` — من المكتبة */
export type UnfollowBody = { tmdbId: number; mediaType: TitleKind };

/** `POST /track/dropped` — البطاقةُ الحمراء أو رفعُها؛ يبقى في المكتبة */
export type SetDroppedBody = { tmdbId: number; mediaType: TitleKind; dropped: boolean };

/** 🆕 D-1280 — `POST /track/watch-state`: «ابدأ» (`started`) · «إيقاف مؤقّت» (`paused`) · «كمّل» (`null`). مسلسلاتٌ وحدَها */
export type WatchStateBody = { showTmdbId: number; state: "started" | "paused" | null };

/**
 * 🆕 T822 — `POST /track/forget-position`: «انسَ موضع التوقف» — للفيلم رقمُه وحدَه، وللمسلسل رقمُه مع موسم الحلقة ورقمها
 * (الموضعُ لحلقةٍ بعينها). لا يمسّ المشاهَدَ ولا المكتبة.
 */
export type ForgetPositionBody = { tmdbId: number; mediaType: TitleKind; season?: number | null; episode?: number | null };

/** `POST /api/v1/track/dismiss` — «غير مهتمّ» (D-978): يكتب في `dismissed_titles` كما `dismissTitle` */
export type DismissBody = { tmdbId: number; mediaType: TitleKind };

/** 🆕 D-919 — `POST /track/rate` و`/track/unrate`: تطابق `saveRating`/`deleteRating` */
export type RateBody = {
  tmdbId: number;
  mediaType: TitleKind;
  rating: number;
  review: string;
  title: string;
  posterPath: string | null;
  /** 🆕 D-956 — «فيها حرق» من ورقة الرأي الأصليّة؛ الفعلُ يقبله اختياريّاً */
  hasSpoiler?: boolean;
  /** 🆕 T784 — صورُ الرأي (حتى أربع: صورُ TMDB أو GIF). **غائبٌ لا يُكتب** — النجمةُ السريعةُ لا تمحو صوراً اختارها */
  images?: ReviewImage[];
  /** 🆕 T914 — الشعورُ والشخصيّةُ ووقتُ المشاهدة والمنصّة؛ الغائبُ لا يُكتب */
  extras?: RatingExtras;
};
export type UnrateBody = { tmdbId: number; mediaType: TitleKind };

/** `POST /api/v1/track/episode-rate` — تقييمُ حلقة (D-1011)؛ `rating: null` يسحب التقييم */
export type EpisodeRateBody = { showTmdbId: number; season: number; episode: number; rating: number | null; review?: string | null; runtime?: number | null; /** 🆕 D-1503 */ spoiler?: boolean | null; /** 🆕 T788 — صورُ مراجعة الحلقة (صورُ تلك الحلقة أو GIF)؛ الغيابُ لا يكتب */ images?: ReviewImage[]; /** 🆕 T914 */ extras?: RatingExtras };
