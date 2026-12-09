/**
 * ====== عقدُ «المجتمع» في التطبيق — `GET /api/v1/community` + `/community/people` ======
 *
 * 🆕 Phase 11-M · M0 — **حمولةُ الصفحة الثلاثيّة كما يقرؤها الخادمُ اليوم** («مجتمعي» ·
 * «الأعمال» · «الناس»)، من `lib/communityCore.ts` نفسِها التي ترسم `/people` — لا نسخةٌ ثانية.
 *
 * 🔑 **الخطُّ يصل مرشَّحاً ومرتَّباً** (`orderCommunityFeed` — D-283/D-306/D-629/D-900)،
 * **وكلُّ صفٍّ يحمل ما يرسمه** (الترجمة · الردود · المشاهدات · حالةُ مكتبتي · قلوبُ القائمة)
 * — فالتطبيقُ لا يحسب صيغةً ولا يعيد ترتيباً. **وسطرُ الخبر مركَّبٌ بلغة القارئ** (`newsLine`)
 * كما في عقد صفحة العمل.
 *
 * 🔑 **لا قصَّ في الخطّ**: الويبُ يقصّ عشرين للرسم الخادميّ (D-884) لأنّ الوثيقةَ تتضخّم؛
 * التطبيقُ يرسم بقائمةٍ افتراضيّة فيأخذ الخطَّ كلَّه.
 *
 * ⚠️ **أنواعُ البطاقات** (`kind` الرأي و`item.kind` الخبر) جردُها في `core/communityFeed.ts`
 * ومختبَرٌ ضدّ `lib/data` — ونوعٌ مجهولٌ يرسمه التطبيقُ بطاقةً عامّةً لا يُسقطه.
 */

import type { TabPref } from "../tabPrefs.ts";
import type { PersonLite } from "../people.ts";
import type { RoomAiring } from "../talkEpisodes.ts";
import type { BoardSection, CommunityPagerTab } from "../communityParams.ts";
import type { LibraryListCard } from "./library.ts";
import type { ReviewImage } from "../reviewImages.ts";

/** حالةُ مكتبتي لعمل البطاقة — خيطُ الملصق الأربعيّ (D-322/D-850) */
export type CommunityLibState = { added: boolean; watched: boolean; progress: number; dropped: boolean };

/** صفُّ رأيٍ — `FeedItem` كما في `lib/data` */
export type CommunityFeedItem = {
  person: PersonLite;
  kind: string;
  tmdb_id: number;
  media_type: "tv" | "movie";
  rating: number | null;
  review: string | null;
  title: string | null;
  poster_path: string | null;
  updated_at: string;
  day: string;
  episodeCount: number;
  topSeason: number;
  likes: number;
  likedByMe: boolean;
  hasSpoiler: boolean;
  /** 🆕 D-1503 — صفُّ `kind: "ep_rate"`: الحلقةُ وعددُ ما قُيّم معها ذلك اليوم */
  epSeason?: number | null;
  epEpisode?: number | null;
  epCount?: number | null;
  /** 🆕 T799 — اسمُ الحلقة (`ep_rate`): الإنجليزيُّ إلّا لعملٍ عربيّ، ولا اسمَ إن كان «Episode 3» عامّاً */
  epTitle?: string | null;
  /** 🆕 T790 — صورُ مراجعة الحلقة (`ep_rate`) · 🆕 T833 — وصورُ مراجعة العمل (`rate`) */
  images?: ReviewImage[];
  listId?: string | null;
  listSlug?: string | null;
  listCover?: string | null;
};

/** خبرُ لوبز — `LoopzNewsItem` كما في `lib/data` */
export type CommunityNewsItem = {
  key: string;
  kind: string;
  tmdb_id: number;
  media_type: "tv" | "movie";
  title: string;
  poster_path: string | null;
  data: Record<string, string | number> | null;
  published_at: string;
};

/** 🆕 T457 — عملٌ في بطاقة التقييمات المجمّعة */
export type CommunityRatedItem = {
  tmdb_id: number;
  media_type: "tv" | "movie";
  title: string | null;
  poster_path: string | null;
  rating: number;
  lib: CommunityLibState;
};

export type CommunityFeedRow =
  | {
      /** 🆕 T457 — تقييماتُ شخصٍ تتابعه بلا كتابة في يومٍ واحد (٣ فأكثر) — لمن طلبها وحدَه (`?ratings=1`: نسخةٌ أقدم
       *  من التطبيق ترسم ما لا تعرفه رأياً فتنكسر). الشخصُ والوقتُ في `item`، وبلا إعجابٍ ولا ردّ */
      kind: "ratings";
      /** `r-<person>-<day>` */
      key: string;
      view_key: string;
      item: { person: PersonLite; day: string; updated_at: string; items: CommunityRatedItem[] };
    }
  | {
      kind: "comment";
      /** مفتاحُ الرسم — `c-<person>-<list|media-tmdb>-<day>` كالويب */
      key: string;
      /** `commentViewKey` — للإعجاب والمشاهدات والتعليق */
      view_key: string;
      item: CommunityFeedItem;
      /** ترجمتُه بلغة القارئ إن فُعّلت ولم يكن فيه حرق (D-307/D-315) */
      translated: string | null;
      replies: number;
      /** `null` = الخانةُ مخفيّة (قبل الهجرة ٧٤ أو فشلُ القراءة) */
      views: number | null;
      i_follow_them: boolean;
      lib: CommunityLibState;
      /** قلوبُ رأي القائمة وردودُه (D-370) — لصفوف القوائم وحدَها */
      list_social: { likes: number; replies: number; liked_by_me: boolean } | null;
      /** 🆕 D-1448 — لا بديلَ ملوّناً لملصقه الداكن: التطبيقُ يرسم حوله إطاراً فاتحاً (`lib/vividPoster`) */
      poster_dark?: boolean;
      /** 🆕 T602 (q22 «أ») — خلفيّةُ العمل للافتة تحت الرأي (`lib/feedBackdrop`) — غائبةٌ ⇒ اللافتةُ بلون السطح */
      backdrop_path?: string;
    }
  | {
      kind: "news";
      key: string;
      view_key: string;
      item: CommunityNewsItem;
      /** الجملةُ بلغة القارئ (`newsLine`) */
      line: string;
      /** مصدرُ البلاغ (`newsSource`) — لنوع `report` وحدَه */
      source: { name: string; url: string | null } | null;
      likes: number;
      liked_by_me: boolean;
      replies: number;
      views: number | null;
      lib: CommunityLibState;
      /** 🆕 D-1448 — كأخيه في صفّ الرأي */
      poster_dark?: boolean;
      /**
       * 🆕 T683 — **نصُّ المحرّر** بلغة القارئ (Gemini بضوابط `core/newsCopy`) — غائبٌ ⇒ `line` وحدَه كما كان. و`line` نفسُه صار
       * العنوانَ الجديد حين يوجد، فنسخةٌ أقدم من التطبيق ترى الصياغةَ الأفضل بلا تحديث.
       */
      copy?: { h: string; k: string };
      /** 🆕 T683 — نوعُ الخبر بكلمة (`renewed` · `canceled` · `season_date` · `theatrical` …) — شكلُ البطاقة يتبعه */
      news_type?: string;
      /** 🆕 T683 — حقائقُ الشكل: الموسم · التاريخ · الأيّامُ الباقية (يحسبها الخادم لا التطبيق) */
      facts?: { season?: number; date?: string; days_until?: number; weekday_ar?: string; date_ar?: string; date_en?: string };
      /** 🆕 T683 — صورةُ خلفية العمل حين تكون له — الخبرُ الذي يحتاج صورةً تكون معه */
      backdrop_path?: string;
      /** 🆕 T683 — خبرٌ كبير ⇒ ثلاثُ شرائح (أحمد «ج للأخبار الكبيرة») — بالعربيّة وحدَها في هذه الدفعة */
      slides?: { h: string; k: string }[];
      /** 🆕 T683 — بقيّةُ أخبار اليوم نفسِه (أحمد «٣ ب»): بطاقةٌ واحدةٌ لليوم */
      more?: { key: string; tmdb_id: number; media_type: "tv" | "movie"; title: string; poster_path: string | null; line: string }[];
    }
  | {
      /** 🆕 R58 — يصل لمن طلبه وحدَه (`?talk=1` — نسخةٌ أقدم من التطبيق ترسم ما لا تعرفه رأياً فتنكسر) */
      kind: "talk";
      key: string;
      view_key: string;
      item: CommunityTalkItem;
      likes: number;
      liked_by_me: boolean;
      replies: number;
      lib: CommunityLibState;
    };

/** 🆕 R58 — منشورُ نقاشٍ في الأنشطة (`talk_feed`): جذرٌ من القلم، أو جذرُ غرفةٍ نشط (٥ ردود أو ١٠ إعجابات — أحمد «٤ أ») */
export type CommunityTalkItem = {
  id: string;
  tmdb_id: number;
  /** `general` = «النقاش العام» (`tmdb_id = 0`) */
  media_type: "tv" | "movie" | "general";
  title: string | null;
  poster_path: string | null;
  person: PersonLite;
  body: string | null;
  created_at: string;
  has_spoiler: boolean;
  image: string | null;
  gif_id: string | null;
  season: number | null;
  episode: number | null;
  /** `pen` من القلم — وغيابُه جذرُ غرفةٍ وصل الأنشطةَ بنشاطه (`hot`) */
  via: "pen" | null;
  hot: boolean;
};

/** غرفةُ نقاش — `TalkRoom` كما في `lib/data`، والاسمُ بلغة القارئ (D-273) */
export type CommunityRoom = {
  tmdbId: number;
  mediaType: "tv" | "movie";
  title: string | null;
  posterPath: string | null;
  backdropPath: string | null;
  posts: number;
  postsWeek: number;
  /** 🆕 D-1207 — مشاركاتُ آخر ٣٠ يوماً وإعجاباتُها («الأكثر تفاعلاً») */
  postsMonth: number;
  likesMonth: number;
  /** 🆕 D-1207 — آخرُ مشاركةٍ من عضو (لا إشعارُ الحلقة) — `null` بلا مشاركة */
  lastPostAt: string | null;
  /** 🆕 D-1201 — العملُ في مكتبتي (شريحةُ «أعمالي») — الشاشةُ تُرشِّح في يدها بلا جلب */
  mine: boolean;
  lastAt: string;
  faces: PersonLite[];
  bulletin: Record<string, unknown> | null;
  /** 🆕 سطرُ النشرة بلغة القارئ (`bulletinLine`) — `null` بلا نشرة */
  bulletin_line: string | null;
  /** 🆕 D-1494 — وسمُ البطاقة المختصر «الحلقة ١٠ · الموسم ٣» (`bulletinEpisodeShort`) — اختياريٌّ لردٍّ أقدم */
  episode_line?: string | null;
  /** درجةُ التثبيت: ٢ لوبز · ١ أنا · ٠ (D-301/D-314) */
  pin: 0 | 1 | 2;
  /** 🆕 R56 — «يعرض الآن» وموعدُ الحلقة القادمة (`next`، تاريخ) أو الحلقةُ التي نزلت اليوم/أمس (`out`) — `null` لا شارة؛ غائبٌ من خادمٍ أقدم */
  airing?: RoomAiring | null;
};

export type CommunityLeaderRow = PersonLite & { posts: number; reviews: number; total: number; prevTotal: number };
/** 🆕 D-1608 — شخصيّةٌ من شخصيّات لوبز AI في آخر اللوحة: `slug` يقرأ منه التطبيقُ أنواعَها (`PERSONAS`)، و`reviews` مراجعاتُها الظاهرة */
export type CommunityPersonaRow = PersonLite & { slug: string; reviews: number };
export type CommunityTopReview = PersonLite & {
  tmdbId: number;
  mediaType: "tv" | "movie";
  title: string | null;
  posterPath: string | null;
  backdropPath: string | null;
  review: string;
  rating: number;
  likes: number;
  createdAt: string;
  hasSpoiler: boolean;
};
/** بطاقةُ قائمة — شكلُ بطاقة المكتبة نفسُه (`toLibraryListCard`، D-068) فترسمها `ListCard` الأصليّةُ كما في «اكتشف» */
export type CommunityListCard = LibraryListCard;

/** لوحةُ «الناس» — كلُّ قسمٍ مقصوصٌ كما يُرسم (`boardRows`)، و`null` = مطفأٌ بـ«الصفوف المخفيّة» (D-874) */
export type CommunityBoard = {
  /** 🆕 T896 — «كتّاب مخضرمون» (١٠٠ رأيٍ مكتوبٍ فأكثر، المستوردُ داخل) أوّلَ اللوحة — اختياريٌّ: خادمٌ أقدمُ لا يرسله فيغيب القسم */
  veterans?: CommunityLeaderRow[] | null;
  featured: CommunityLeaderRow[] | null;
  top: CommunityLeaderRow[] | null;
  reviews: CommunityTopReview[] | null;
  talked_about: CommunityRoom | null;
  lists: CommunityListCard[] | null;
  rising: CommunityLeaderRow[] | null;
  /** 🆕 D-1608 — «شخصيات لوبز AI» آخرَ قسم (أحمد ٣١ أكتوبر) — اختياريٌّ: خادمٌ أقدمُ لا يرسله فيغيب القسم */
  personas?: CommunityPersonaRow[] | null;
  /** الأقسامُ كلُّها فارغة ⇒ جملةُ `peopleTabEmpty` (D-181) */
  empty: boolean;
};

/** تفضيلاتُ ورقة الأدوات — تُكتب بـ`POST /api/v1/me/prefs/community` و`/me/prefs/tabs` */
export type CommunityPrefs = {
  strangers: boolean;
  sort: "smart" | "latest";
  /** شريحةُ «أعمالي» في «النقاشات» (كانت مفتاحَ الأدوات «أعمالي المتابَعة فقط» — D-306 ⇐ D-1201) */
  talk_followed: boolean;
  /** 🆕 D-1201 — ترتيبُ «النقاشات» */
  talk_sort: "latest" | "active";
  translate: boolean;
  /** 🆕 T457 — بطاقاتُ «التقييمات بلا كتابة» في النشاط (الغيابُ في خادمٍ أقدم = لا بطاقات) */
  ratings?: boolean;
  /** ترتيبُ التبويبات وإخفاؤها (سطح `community`) */
  tabs: TabPref[];
  /** الصفوفُ المخفيّة كاملةً (`tab:key`) — كما يمرّرها الويبُ إلى اللوح */
  hidden_rails: string[];
};

/** 🆕 D-1596 — `GET /api/v1/community/feed?before=`: صفحةٌ أقدم من الخطّ بشكل `feed.rows` — `next_before` مؤشّرُ التالية (`null` = انتهى) */
/** 🆕 T457 — صفٌّ له كلامٌ يُعجَب به ويُردّ عليه: كلُّ صفوف الخطّ إلا بطاقةَ التقييمات المجمّعة */
export type CommunityPostRow = Exclude<CommunityFeedRow, { kind: "ratings" }>;
export type CommunityRatingsRow = Extract<CommunityFeedRow, { kind: "ratings" }>;

export type CommunityFeedPagePayload = { rows: CommunityFeedRow[]; next_before: string | null };

export type CommunityPayload = {
  viewer: { signed_in: boolean; me_id: string | null; admin: boolean };
  /** التبويباتُ الظاهرة بترتيب صاحبها، والمفتوحُ أوّلاً (`defaultTab` — جوابُ أحمد ٢٨ سبتمبر) */
  tabs: { visible: CommunityPagerTab[]; initial: CommunityPagerTab };
  /** `null` للزائر — لا ورقةَ أدواتٍ له (D-629) */
  prefs: CommunityPrefs | null;
  feed: {
    rows: CommunityFeedRow[];
    /** «الأفضل» للزائر · تفضيلُ العضو له (D-629) */
    sort: "smart" | "latest" | "top";
    /** 🆕 D-1207 — «الأكثر تفاعلاً» (`smart`) في شهرٍ بلا تفاعل: الخطُّ بالأحدث، والسطرُ الخافتُ يقول ذلك */
    quiet: boolean;
    empty_text: string;
    /** أتابع حسابَ لوبز؟ — لصفّ المتابعة في بطاقة الخبر */
    follow_loopz: boolean;
    /**
     * 🆕 D-1228 — **الشرائحُ الأربع مرتّبةً سلفاً** (الكل/من أتابعهم × الأحدث/الأكثر تفاعلاً) بمفاتيح الصفوف: التطبيقُ يبدّل
     * بينها في يده بلا جلب (نهجُ D-1201 للنقاشات). للعضو وحدَه؛ غيابُه = `rows` وحدَها كما كانت.
     */
    /** 🆕 T636 — وشريحةٌ خامسة `foryou` للكل («لك» بالشريط مخفيّاً) — تطبيقٌ أقدمُ لا يطلبها فلا يراها */
    variants?: { strangers: boolean; sort: "smart" | "latest" | "foryou"; keys: string[]; quiet: boolean }[];
    /** 🆕 D-1228 — صفوفُ الشرائح الأخرى التي ليست في `rows` (الشريحةُ الحاليّة) — كلُّ صفٍّ مرّةً واحدة */
    extra?: CommunityFeedRow[];
  };
  rooms: CommunityRoom[];
  /** 🆕 R56 — شريحةُ «مكتبتي»: أعمالُ المكتبة التي لا غرفةَ لها بعد (غرفٌ فارغة). 🗑️ D-1596: **يصل فارغاً دائماً** — الغرفةُ الفارغة
   *  تُفتح من البحث وصفحة العمل؛ الحقلُ باقٍ لنسخ التطبيق الأقدم */
  library_rooms?: CommunityRoom[];
  /** 🆕 R58 — «النقاش العام» المثبّت فوق «النقاشات» (`?talk=1`) — العدُّ وآخرُ نشاطٍ والوجوه؛ صفرٌ قبل أوّل مشاركة */
  general_room?: { posts: number; last_at: string | null; faces: PersonLite[] };
  board: CommunityBoard;
  following_ids: string[];
  /** 🆕 T751 — مَن طلبتُ متابعتهم ولم يقبلوا بعد: زرُّ العضو «طلبتَ المتابعة» من أوّل فتح لا بعد ضغطةٍ في الجلسة */
  requested_ids?: string[];
};

/** `GET /api/v1/community/people?all=<قسم>` — «عرض الكل»: قسمٌ واحدٌ بعشرة (D-264) */
export type CommunityPeopleAllPayload = {
  section: BoardSection;
  leaders: CommunityLeaderRow[] | null;
  reviews: CommunityTopReview[] | null;
  lists: CommunityListCard[] | null;
  empty: boolean;
  following_ids: string[];
  /** 🆕 T751 — كـ`CommunityPayload.requested_ids` */
  requested_ids?: string[];
  me_id: string | null;
};
