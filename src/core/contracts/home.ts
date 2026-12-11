/**
 * ====== عقدُ الرئيسية في التطبيق — `GET /api/v1/me/home` + `/extras` ======
 *
 * 🆕 D-1066 (Phase 11-H · H0) — **نقضُ D-919 بقرار أحمد** (٢٢ سبتمبر: «لا
 * تهتمّ لـD-919 … مطابق ١٠٠٪ للويب فيو»): كانت ثلاثةَ صفوفٍ، وصارت
 * **الرئيسيةَ الويبيّةَ بحذافيرها** — الترويسةُ وأرقامُها الثمانيةُ، شريطُ
 * الأسبوع، والأقسامُ الاثنا عشر بترتيبِ صاحبها وطوابيرِه. **المصدرُ واحد**:
 * `lib/homeCore.ts` تحسب للصفحة وللباب معاً (D-1059 في البحث).
 *
 * 🔑 **النصوصُ المترجَمة تأتي من الخادم** (شارات «لم يبدأ»، «١٢ حلقة»،
 * «بعد ٣ أيام»، سطرُ الملخّص، وقتُ المشاهدة): الويبُ يحسبها في JSX بقاموسه،
 * ونسخُ ذلك المنطقِ في التطبيق نسخةٌ ثانيةٌ تفترق عند أوّل تعديل (القاعدة ٦).
 * لغةُ النصّ لغةُ الحساب (`Accept-Language` من القشرة — D-946).
 *
 * ⚡ **بابان لا واحد** (نظيرُ بثِّ الويب D-087/D-437): `me/home` يعود بما
 * يُرسم فوراً، و`me/home/extras` بما كان الويبُ يبثّه بعد الرفوف — مشاهدُ
 * «التالي» لبطاقات القوائم، أرقامُ حلقات القادم، والرائجُ (نداءُ TMDB الوحيد
 * الذي لا يخصّ مكتبتك). التطبيقُ يرسم الأوّلَ ثمّ يركّب الثاني.
 */

import type { TitleKind } from "./tags.ts";
import type { WatchPositionView } from "../watchPosition";
import type { HomePrefs, HeaderStatKey } from "../homePrefs.ts";
import type { IconName } from "../iconNames.ts";
import type { LibraryListCard } from "./library.ts";
import type { TourState } from "../tour.ts";

/** خانةٌ في بطاقة الأرقام — القيمةُ نصٌّ لأنّ «الوقت» يقول «٣ أيّام» لا رقماً */
export type HomeStat = {
  key: HeaderStatKey;
  icon: IconName;
  value: string;
  label: string;
  href: string;
};

/** الترويسة — `HomeHeader` بمعاملاتها (D-536/D-540/D-572/D-618/D-633) */
export type HomeHeaderPayload = {
  display_name: string;
  username: string | null;
  plan: string | null;
  founder: boolean;
  plus_until: string | null;
  /** 🆕 T334 — شارةُ GOLD في رأس الرئيسيّة (`hasGoldBadge` يقرؤه) — غائبٌ من خادمٍ أقدم فتبقى شارةُ الخطّة */
  gold?: boolean;
  verified_at: string | null;
  avatar_url: string | null;
  avatar_pos: number | null;
  cover_url: string | null;
  cover_pos: number | null;
  unread_signals: number;
  unread_shares: number;
  followers: number;
  following: number;
  hide_follow_lists: boolean;
  stats: HomeStat[];
  show_stats: boolean;
};

/** عنصرُ طابورِ ترتيب (ورقةُ الأولويّة — D-605/D-615) */
export type HomeQueueItem = {
  key: string;
  title: string | null;
  poster_path: string | null;
  media_type?: TitleKind;
  /** رمزٌ بدل الملصق لما ليس عملاً (`ReorderItem.fallbackIcon`) */
  fallback_icon?: "list" | "people" | "tv" | "film";
};

/** «التالي» في بطاقة قائمةٍ داخل «تابِع المشاهدة» */
export type HomeListNext = {
  kind: TitleKind;
  id: number;
  /** null لعنصرِ قائمةٍ لم يُترجَم اسمُه بعد — كما في `ListContinueCard` */
  title: string | null;
  poster_path: string | null;
  /** هل «التالي» في مكتبتك؟ (D-604) — يغيب عن طابور «بلا قائمة» */
  followed?: boolean;
};

/** بطاقةُ «تابِع المشاهدة» — أربعةُ أشكالٍ في صفٍّ واحدٍ يرتّبه صاحبُه (D-605) */
export type HomeContinueCard =
  | {
      type: "towatch";
      key: "lc-towatch";
      list_name: string;
      next: HomeListNext;
      watched: number;
      total: number;
    }
  | {
      type: "playlist" | "list";
      key: string;
      list_id: string;
      list_name: string;
      next: HomeListNext;
      watched: number;
      total: number;
    }
  | {
      type: "show";
      key: string;
      id: number;
      title: string;
      poster_path: string | null;
      backdrop_path: string | null;
      progress: number;
      watched: number;
      aired: number;
      episode_label: string | null;
      season: number | null;
      episode: number | null;
      runtime: number | null;
      /** 🆕 T821 — أين وقف في **هذه الحلقة نفسِها** (موسمُها ورقمُها أعلاه) — يغيب حين لا موضع، ومن خادمٍ أقدم */
      position?: WatchPositionView;
    };

/** 🆕 T856 — `GET /api/v1/me/watching`: «أفلام أشاهدها» — كلُّ فيلمٍ بدأه ولم يكمله، الأحدثُ أوّلاً (ورقةُ الرئيسيّة ورفُّ المكتبة) */
export type WatchingMoviesPayload = { items: HomeStoppedMovie[] };

/**
 * 🆕 T822 — فيلمٌ له موضعٌ محفوظٌ ولم يُشاهَد: ما تحتاجه بطاقتُه في «تابِع المشاهدة».
 * ⚠️ ليس من `HomeContinueCard` ولا يدخل `sections.continue` أبداً: تطبيقٌ أقدمُ يقرأ كلَّ ما ليس `show` بطاقةَ قائمة (`next`)
 * فينكسر. يصل في `sections.continue_movies`، والعميلُ الذي يعرفه يصنع بطاقتَه (`movieStopCard` في `core/watchPosition`).
 */
export type HomeStoppedMovie = {
  id: number;
  title: string;
  poster_path: string | null;
  backdrop_path: string | null;
  position: WatchPositionView;
  /**
   * 🆕 T839 — هل الفيلمُ في مكتبته؟ «شاهدته» تُدخله المكتبة (`ensureMovieInLibrary`)، فـ«تراجع» يحتاج أن يعرف ليُخرج ما لم يكن فيها
   * (D-238: «من لم يكن متابعاً قبلها لا يبقى متابعاً بعدها»). غائبٌ من خادمٍ أقدم = لا يُعرف ⇒ لا يُخرَج شيء.
   */
  followed?: boolean;
};

/** يومٌ في شريط الأسبوع (١٤ يوماً — D-491) */
export type HomeWeekDay = { date: string; weekday: string; day_num: string };
/** 🆕 D-1587 — `poster_path` لورقة اليوم (يومٌ بأكثر من عمل): اختياريٌّ فخادمٌ أقدم لا يكسر التطبيق — الصفُّ يُرسم برمز العمل */
/** 🆕 D-1614 — `expected`: موعدٌ متوقَّعٌ من الإيقاع الأسبوعيّ لا معلَن — يُرسم باهتاً. غائبٌ من خادمٍ أقدم */
export type HomeWeekEntry = { date: string; show_id: number; /** 🆕 T914 — فيلم؛ الغيابُ مسلسل */ kind?: "movie"; title: string; poster_path?: string | null; expected?: boolean };
/** 🆕 T606 — مقترحٌ في «أسبوعك» حين يفرغ: فيلمٌ في السينما (`cinema`)، أو فيلمٌ يُعرض (`release`)، أو مسلسلٌ يبدأ (`starts`) */
export type HomeWeekSuggest = {
  date: string;
  kind: "tv" | "movie";
  id: number;
  title: string;
  poster_path: string | null;
  tag: "cinema" | "release" | "starts";
  /** 🆕 T776 — نوعُه بلغة القارئ (من مفضّلاتك أوّلاً) — التقويمُ وحدَه يرسله */
  genre?: string;
  /** 🆕 T776 — منصّتُه في المنطقة العربيّة («Netflix») — التقويمُ وحدَه، وغائبٌ ما لم تُعرف */
  where?: string;
};

/** بطاقةُ عملٍ في صفوف «للمشاهدة» و«القادم» (`MixedItem`) */
export type HomeMixedCard = {
  key: string;
  kind: TitleKind;
  id: number;
  title: string;
  poster_path: string | null;
  progress: number | null;
  /** «✓» · «٤٥ د» · «بعد ٣ أيام» — نصٌّ جاهز */
  badge: string | null;
  badge_tone: "neutral" | "progress" | "watched" | "rating" | null;
  subtitle: string | null;
  runtime: number | null;
  /** القادمُ وحدَه: موعدُ الحلقة/الفيلم و«الحلقة ٥» (من `extras`) */
  date: string | null;
  ep: string | null;
};

/** «مسلسلاتي» — الأرقامُ الخام والشارةُ الجاهزةُ معاً */
export type HomeShowCard = {
  id: number;
  title: string;
  poster_path: string | null;
  progress: number;
  watched: number;
  aired: number;
  /** حلقاتٌ متبقّية تُطبع على الملصق — أو null */
  count: number | null;
  badge: string | null;
  badge_tone: "watched" | "neutral";
};

export type HomeMovieCard = {
  id: number;
  title: string;
  poster_path: string | null;
  progress: number;
  badge: string;
};

export type HomeRatedCard = {
  kind: TitleKind;
  id: number;
  title: string;
  poster_path: string | null;
  rating: number;
};

/** 🆕 D-1353 — صاحبُ نشاطٍ على عملٍ في صفّ «يشاهده أصدقاؤك» */
export type HomeFriendWho = {
  name: string;
  /** بابُ ملفّه — `null` لمن لا اسمَ مستخدمٍ له (يُسمّى ولا يُفتح) */
  username: string | null;
  avatar_url: string | null;
  /** 🆕 D-1445 — ما فعله بالعمل: شارةُ الملصق (★ تقييمُه · ✓ خلّصه · ▶ موسمٌ وحلقة). غائبٌ في حمولةٍ أقدم */
  state?: HomeFriendState | null;
};

/** 🆕 D-1445 — حالُ صديقٍ مع عمل: التقييمُ يغلب، ثمّ «خلّصه»، ثمّ آخرُ موسمٍ (وحلقةٍ إن عُرفت) */
export type HomeFriendState = {
  rating: number | null;
  season: number | null;
  episode: number | null;
  done: boolean;
  /** 🆕 D-1503 — تقييمُه للحلقة التي وصلها (الهجرة ٢١٧)؛ يغيب قبلها */
  ep_rating?: number | null;
};

/** الشارةُ الواحدة من الحال — للتطبيق والويب معاً؛ `null` ⇒ لا شارة */
export function friendBadge(
  s: HomeFriendState | null | undefined,
):
  | { kind: "rated"; rating: number }
  | { kind: "ep_rated"; rating: number; episode: number }
  | { kind: "done" }
  | { kind: "watching"; season: number; episode: number | null }
  | null {
  if (!s) return null;
  if (typeof s.rating === "number" && s.rating > 0) return { kind: "rated", rating: s.rating };
  /* 🆕 D-1503 — **قيّم الحلقةَ التي وصلها** ⇒ «★ ٩ · E3» ذهبيّةً: تقييمُ العمل كلِّه يغلبه، وهو يغلب «خلّصه» و«▶ وين وصل» */
  if (typeof s.ep_rating === "number" && s.ep_rating > 0 && s.episode && s.episode > 0)
    return { kind: "ep_rated", rating: s.ep_rating, episode: s.episode };
  if (s.done) return { kind: "done" };
  if (s.season && s.season > 0) return { kind: "watching", season: s.season, episode: s.episode && s.episode > 0 ? s.episode : null };
  return null;
}

export type HomeFriendCard = {
  kind: TitleKind;
  id: number;
  title: string;
  poster_path: string | null;
  saved: boolean;
  watched: boolean;
  /** 🆕 D-1353 — الأحدثُ نشاطاً أوّلاً. اختياريّان: حمولةٌ محفوظةٌ من قبل لا تحملهما */
  people?: HomeFriendWho[];
  /** من تحرّكوا عليه وأخفوا أسماءهم — يُعدّون ولا يُسمَّون */
  others?: number;
};

export type HomeTrendCard = {
  kind: TitleKind;
  id: number;
  title: string;
  poster_path: string | null;
  year: string | null;
  badge: string;
  added: boolean;
  watched: boolean;
};

/** بطاقةُ طابور «بلا قائمة» في صفّ «قوائمي» (D-559) */
export type HomeToWatchQueueCard = {
  on: boolean;
  count: number;
  posters: (string | null)[];
};

export type HomePayload = {
  header: HomeHeaderPayload;
  /** تفضيلاتُ الرئيسية كاملةً بعد التعقيم — الترتيبُ والعرضُ والكثافة… */
  prefs: HomePrefs;
  plus: boolean;
  sections: {
    continue: HomeContinueCard[];
    /** 🆕 T822 — أفلامٌ وقف في منتصفها (أحدثُ ثلاثة) — خارج `continue` عمداً (انظر `HomeStoppedMovie`)؛ يغيب حين لا شيء، ومن خادمٍ أقدم */
    continue_movies?: HomeStoppedMovie[];
    /** 🆕 T856 — كم فيلماً له موضعٌ ولم يُشاهَد (مدّةُ الحفظ كلُّها) — يحضر مع `continue_movies` ويغيب معه، ومن خادمٍ أقدم */
    continue_movies_total?: number;
    /** 🆕 D-1614 — `expected_label` «حلقة متوقّعة» لورقة اليوم — غائبٌ من خادمٍ أقدم */
    week: {
      days: HomeWeekDay[];
      entries: HomeWeekEntry[];
      expected_label?: string;
      /** 🆕 T606 — يُرسل حين يفرغ الأسبوعُ وحدَه؛ قارئٌ قديمٌ يتجاهله */
      suggest?: HomeWeekSuggest[];
      /** 🆕 T606 — ما اختار صاحبُ الحساب أن يظهر (السينما · لذوقك) — للورقة التي تغيّره */
      suggest_prefs?: { cinema: boolean; taste: boolean };
    };
    /** الصفُّ (١٦) والعددُ الكامل — «الكل» في الورقة يسرد الكامل */
    towatch: { items: HomeMixedCard[]; all: HomeMixedCard[] };
    upcoming: HomeMixedCard[];
    shows: { items: HomeShowCard[]; total: number };
    movies: { items: HomeMovieCard[]; total: number };
    /** 🆕 T914 — `items`: آخرُ أربعة أعمالٍ («آخر ما شاهدت») — تغيب من خادمٍ أقدم */
    recap: { line: string; posters: (string | null)[]; items?: RecapItem[] } | null;
    ratings: HomeRatedCard[];
    lists: {
      cards: LibraryListCard[];
      towatch_card: HomeToWatchQueueCard | null;
      /** موضعُ بطاقة الطابور بين البطاقات (D-866) — أو −1 */
      towatch_at: number;
    };
    friends: HomeFriendCard[];
  };
  /** طوابيرُ ورقة الأولويّة — ما يُرى يُرتَّب (D-217) */
  queues: {
    continue: HomeQueueItem[];
    /** 🆕 D-1596 — فارغٌ بـ`?lite=1`: الجهازُ يشتقّه من `sections.towatch.all` (الترتيبُ نفسُه) — `towatchQueueOf` */
    towatch: HomeQueueItem[];
    lists: HomeQueueItem[];
    towatch_list: HomeQueueItem[];
  };
  /** الودجت (D-929): ثلاثةُ أسطرٍ نصّيّة تكتبها القشرةُ إلى `widget.json` */
  widget: { t: string; s: string | null; h: string }[];
  /** «اختر أنواعك المفضّلة» — 🗑️ D-1488: انتقلت إلى آخر «اكتشف»، والحقلُ يُرسَل `false` دائماً كي تُخفيها نسخُ التطبيق القديمة */
  pick_genres_hint: boolean;
  /** 🆕 D-1488 — بطاقةُ «خصّص رئيسيتك» آخرَ الرئيسية: لمن لم يرتّب أقسامَه بيده (`homeOrderUntouched`). اختياريّ: حمولةٌ محفوظةٌ لا تحمله */
  customize_hint?: boolean;
  /**
   * 🆕 D-1280 — مسلسلاتٌ قرّر فيها صاحبُها (`follows.watch_state`)، بمعرّف TMDB نصّاً. قائمةُ الضغط المطوّل
   * تقرؤها لتعرف «ابدأ» من «إيقاف مؤقّت» من «كمّل» في أيِّ صفّ — خريطةٌ واحدة لا حقلٌ على كلِّ نوع بطاقة.
   * اختياريٌّ: حمولةٌ محفوظةٌ من قبل لا تحمله.
   */
  watch_states?: Record<string, "started" | "paused">;
  /** التلميحاتُ المقروءة (D-954) — `home-customize` يظهر مرّةً */
  hints: string[];
  /**
   * 🆕 T839 — توقّفاتٌ أجاب عنها صاحبُها بـ«لسا بكمّله» (`stopAskKey` في `core/stoppedAsk`): سؤالُ «كمّلت …؟» لا يعود إليها.
   * اختياريٌّ: خادمٌ أقدمُ لا يرسله — والتطبيقُ عندها **لا يسأل أصلاً** (لا يُعرف ما أُجيب عنه).
   */
  stop_ask_kept?: string[];
  /** 🆕 D-1318 — حالةُ الجولة بعد `liveTour` (انظر `LibraryPayload.tour`): الرئيسيةُ الأصليّة هي موضعُ الاقتراح */
  tour?: TourState | null;
};

/** ما كان الويبُ يبثّه بعد الرفوف — يُطلب بعد `me/home` ويُركَّب عليه */
export type HomeExtrasPayload = {
  /** `${kind}-${id}` ⇢ مشهدُ «التالي» لبطاقات القوائم (D-507) */
  backdrops: Record<string, string | null>;
  /** `up-tv-<id>` ⇢ «الحلقة ٥» (D-437/D-432) */
  upcoming_eps: Record<string, string>;
  trending: HomeTrendCard[];
};

/** «compact» ما زالت تُقبل لأنّ نسخ التطبيق القديمة ترسلها — والخادمُ يحفظها «مزدوجاً» (D-1425) */
export type HomeViewBody = { view: "visual" | "mixed" | "compact" };
export type HomeOrderBody = { order: string[] };

/* ——— اكتشف (D-905 — بقيت هنا لأنّ `contracts/discover.ts` و`api/v1/discover` يقرآنها) ——— */

/** `GET /api/v1/discover` — صفوفٌ عامّةٌ من TMDB، الشكلُ واحدٌ لكلِّ صفّ */
export type DiscoverCard = {
  kind: TitleKind;
  id: number;
  title: string;
  poster_path: string | null;
  vote_average: number;
  year: string | null;
};

export type DiscoverRail = {
  key: "trending_tv" | "trending_movie" | "anime" | "airing" | "upcoming";
  items: DiscoverCard[];
};

export type DiscoverPayload = { rails: DiscoverRail[] };

/** 🆕 T914 — عملٌ في «آخر ما شاهدت»: المسلسلُ بعدد حلقاته في الأسبوع، وتقييمي ومراجعتي عليه */
export type RecapItem = { kind: "tv" | "movie"; id: number; poster_path: string | null; episodes: number; rating: number | null; review: boolean };
