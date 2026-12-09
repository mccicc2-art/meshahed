/**
 * ====== عقدُ «ملفّ الشخص» في التطبيق — `GET /api/v1/profile/{username}` (Phase 11-N · N0) ======
 *
 * 🔑 **الحمولةُ ما تقرؤه صفحةُ `/u/{username}` حرفاً** (`lib/profileCore.ts`): الرأسُ والأرقامُ والعلاقةُ، **والتبويباتُ الخمسة
 * بترتيب صاحبها وما أخفاه** (`orderedProfileTabs` · `hiddenTabs`)، وأقسامُ «نظرة عامّة» بترتيبه (`prefs.order` · D-581).
 * **والتطبيقُ يرسم ولا يصوغ**: القسمةُ (الأنمي خارج «مسلسلات» — D-941) والترتيبُ والترجمةُ (D-048) محسوبةٌ هنا.
 *
 * ⚖️ **ردٌّ واحدٌ بالتبويبات كلِّها لا ردٌّ لكلِّ تبويب** (تعديلٌ على مسودّة الخطّة §٣): الصفحةُ نفسُها تقرأ كلَّ شيءٍ في موجةٍ واحدة
 * (عدّاداتُ التبويبات منها — D-374)، فنداءٌ ثانٍ لتبويبٍ كان سيعيد الموجةَ كلَّها على الخادم. وسحبُ التبويبات يجد جارَه حاضراً.
 *
 * ⚖️ **بلا كثافة صاحب الملفّ** (قرارُ أحمد ٢٩ سبتمبر: «بحجمك انت»): حجمُ الملصق في التطبيق حجمُ القارئ — `prefs.density` لا تخرج.
 * 🔒 **الحسابُ الخاصّ**: الحارسُ في SQL (`can_view_profile`)؛ و`locked` هنا للرسم وحدَه (قفلٌ صريحٌ لا أصفارٌ تبدو عطلاً)، والمحتوى فارغ.
 */
import type { PersonLite } from "../people.ts";
import type { Density } from "../density.ts";

/* 🆕 T892 — تبويباتُ الأنواع الثلاثة (`series` · `movies` · `anime`) */
export const PROFILE_TAB_KEYS = ["overview", "series", "movies", "reviews", "anime", "favorites", "lists", "activity"] as const;
export type ProfileTabKey = (typeof PROFILE_TAB_KEYS)[number];
/** 🆕 T892 — ما تعرفه نسخُ التطبيق قبل T892 — `tabs` يُرسل منها وحدَها، والجديدُ في `tab_keys` */
export const LEGACY_PROFILE_TAB_KEYS: readonly ProfileTabKey[] = ["favorites", "overview", "activity", "reviews", "lists"];
/** 🆕 T892 — `activity`: صفُّ «النشاط» أوّلَ «نظرة عامة» */
export type ProfileSectionKey = "activity" | "shows" | "movies" | "anime" | "artists" | "lists" | "ratings";
/** 🆕 T892 — أقسامُ تبويب النوع (`core/profilePrefs.KIND_SECTIONS`) */
export type ProfileKindSection = "favorites" | "recent" | "genre1" | "genre2" | "top" | "rest";

/** عملٌ في شبكةٍ أو صفّ — `genres` لتجميع شبكة «نظرة عامّة» بالتصنيف (D-645) */
export type ProfileTitle = {
  tmdb_id: number;
  media_type: "tv" | "movie";
  title: string;
  poster_path: string | null;
  genres: number[] | null;
};
/** مسلسلٌ بتقدّم صاحب الملفّ (نسبةٌ مئويّة من المعروض) */
/**
 * 🆕 T523 — `next`: الحلقةُ التالية لصاحب الملفّ («S2 E6» — قرصُ المكتبة، أحمد «١٩ مثل ف المكتبة»)؛ يغيب للمكتمل ولما لم يُحسب.
 * اختياريٌّ فنسخُ التطبيق الأقدم لا تنكسر.
 */
export type ProfileShow = ProfileTitle & { progress: number; next?: { s: number; e: number } | null };
export type ProfileArtist = { person_id: number; name: string | null; profile_path: string | null };
export type ProfileList = {
  id: string;
  name: string;
  kind: string | null;
  item_count: number;
  posters: string[];
  owner: string | null;
  owner_avatar: string | null;
  saves: number;
  /** 🆕 249 — عددُ المعجبين (القلبُ صار إعجاباً). اختياريٌّ لترتيب الكوميتات */
  likes?: number;
  reviews: number;
  rating: number | null;
};
/** تقييمٌ أو مراجعة — بقلوبها (D-583) وحالِ العمل عند **القارئ** لا صاحبِ الملفّ (D-850) */
export type ProfileReview = {
  tmdb_id: number;
  media_type: "tv" | "movie";
  title: string | null;
  poster_path: string | null;
  rating: number | null;
  review: string | null;
  /** 🆕 T383 — مراجعةُ شخصيّةٍ AI: نصُّها الآخر — غائبٌ لرأي إنسان ومن خادمٍ أقدم */
  review_alt?: { text: string; lang: "ar" | "en" } | null;
  has_spoiler: boolean;
  updated_at: string;
  likes: number;
  liked_by_me: boolean;
  mine: { added: boolean; watched: boolean; progress: number; dropped: boolean };
};
/**
 * 🆕 T636 — `GET /api/v1/profile/{username}/grades[?grade=8&before=…]`: رسمُ تقييماته (النجومُ بلا نصّ، الهجرة ٢٨١) وأعمالُ
 * الدرجة المختارة صفحةً بعد صفحة. `bins` يصل دائماً (عشرُ خاناتٍ تُبنى في `core/profileReviews.gradeHistogram`)؛
 * `rows` فارغةٌ بلا `grade`. الحسابُ المقفل ⇒ `locked` وكلُّ شيءٍ فارغ.
 */
export type ProfileGradesPayload = {
  locked: boolean;
  bins: { grade: number; n: number }[];
  rows: ProfileReview[];
  next: string | null;
};
/** صفُّ «النشاط» بلبوس `/activity` (D-586) — الملصقُ رابطٌ جاهز */
export type ProfileActivity = {
  id: string;
  kind: "watch" | "rate" | "review" | "list";
  at: string;
  media_type: "tv" | "movie";
  tmdb_id: number;
  title: string;
  poster: string | null;
  season: number | null;
  episode: number | null;
  rating: number | null;
  list_name: string | null;
  /** 🆕 D-1504 — مدّةُ المشاهدة بالدقائق — سجلُّك وحدَه يرسلها (`/me/activity`)؛ ملفُّ غيرك بلاها، وتطبيقٌ أقدم يتجاهلها */
  runtime?: number | null;
  /** 🆕 D-1505 — من سجّل المشاهدة (`lib/watchSource`) — `null` بيده؛ سجلُّك وحدَه يرسله */
  source?: import("../activityDays").WatchSource | null;
  /** 🆕 T525 — مقتطفُ المراجعة لصفِّ «راجع» (سطران في العارض)؛ تطبيقٌ أقدم يتجاهله */
  review?: string | null;
  /** 🆕 T525 — فيها حرق: «فيها حرق» مكانَ النصّ */
  spoiler?: boolean;
};

/** 🆕 D-1213 — `GET /api/v1/me/activity`: سجلُّك أنت كاملاً (شاشةُ `/activity`) بصفِّ ملفِّ الشخص نفسِه — مكوّنٌ واحدٌ يرسمهما */
export type MyActivityPayload = { items: ProfileActivity[] };

/** 🆕 `GET /api/v1/me/history-card` — أعمالُ بطاقة سجلّ المشاهدة بترتيبها (الأوّلُ بطلُها)، ليُخفي العضوُ منها ما يشاء قبل المشاركة */
export type HistoryCardPayload = {
  period: "week" | "month";
  range: string;
  titles: { key: string; kind: "tv" | "movie"; id: number; title: string; poster_path: string | null; episodes: number }[];
};

/** 🆕 D-1357 (V-C · C1) — `GET /api/v1/me/ratings`: صفُّ «تقييماتي» كما ترسمه صفحةُ `/ratings` — التقييمُ من ١٠، والتعليقُ نصٌّ داخله */
export type MyRating = { kind: "tv" | "movie"; id: number; title: string | null; poster_path: string | null; rating: number; review: string | null };
export type MyRatingsPayload = {
  items: MyRating[];
  /** 🆕 D-1596 — بـ`?limit=` (صفحاتٌ): العدّان للرقاقتين، و`next_offset` بابُ الصفحة التالية (`null` = انتهت). بلا `limit` (نسخةٌ أقدم):
   *  الردُّ القديم حرفاً — الكلُّ حتى ٢٠٠ بلا هذه الحقول */
  total?: number;
  with_comment?: number;
  next_offset?: number | null;
};

/**
 * 🆕 D-1360 (V-C · C4) — `GET /api/v1/me/invites`: تبويبُ «دعوة الأصدقاء» كما ترسمه `/profile/settings/invites`.
 * `person` **فارغٌ لمن أخفى اسمَه** (الخادمُ يحجبه — لا يصل الجهازَ ما لا يُرسم)، ولحسابٍ حُذف.
 */
export type MyInvite = {
  id: string;
  person: { nickname: string | null; username: string | null; avatar_url: string | null; verified: boolean } | null;
  joined_at: string;
  status: "joined" | "in_progress" | "qualified" | "subscribed" | "rejected";
  /** 🆕 T715 — لمن لم يُحتسب: أعمالُه حتى ٥ وأيّامُه النشطة حتى ٣ (شرطا الاحتساب). اختياريٌّ لخادمٍ أقدم */
  progress?: { works: number; days: number } | null;
};
export type MyInvitesPayload = {
  /** رابطُ الدعوة كاملاً (`siteUrl`) — أو `null` إن تعذّر توليدُ الكود (الزيارةُ التاليةُ تولّده) */
  url: string | null;
  stats: { joined: number; qualified: number; subscribed: number; reward_days: number };

  items: MyInvite[];
  /**
   * 🆕 T715 — صفحةُ «المكافآت» تجمع طرقَ الكسب (أحمد ٢ ديسمبر «١أ ٢أ ٣أ»). اختياريّةٌ لخادمٍ أقدم:
   * - `earned_days`: مجموعُ ما كسبه من Plus بالدعوات وبجوائز أوائل الأسبوع معاً
   * - `week_rank`: ترتيبُه بعدِّ جائزة أوائل الأسبوع للأسبوع الجاري (الهجرة ٢٩٥)، أو `null` إن لم يدخله
   * - `plus_until`: نهايةُ Plus حين يكون فعّالاً بتاريخ، وإلّا `null`
   */
  earned_days?: number;
  week_rank?: number | null;
  plus_until?: string | null;
};

/**
 * 🆕 D-1361 (V-C · C7 · الدفعة ١) — `GET /api/v1/me/partner`: حالُ الشريك وشرطا التقديم وحقولُ طلبه (لتعبئة النموذج عند
 * التعديل وبعد الرفض). لوحةُ الشريك الموافَق عليه (الأرباحُ · بياناتُ التحويل · الهويّة) ليست هنا — الدفعةُ الثانية.
 */
export type PartnerApplicationFields = {
  channelUrl: string;
  contentType: string;
  platforms: string;
  followersRange: string;
  country: string;
  contentLanguage: string;
  reason: string;
};
export type MyPartnerPayload = {
  /** 🆕 T853 — `ended`: شراكةٌ انتهت (الهجرة ٣١٤). النسخُ الأقدمُ لا تعرفها فترسم وجهَ التقديم — وهو بابُ العودة نفسُه */
  status: "pending" | "approved" | "rejected" | "ended" | null;
  applied_at: string | null;
  /** للرسم وحدَه — الحارسُ في جسم `apply_partner` (D-855) */
  /** 🆕 D-gold-perks — `gold` (اختياريٌّ لخادمٍ أقدم): عضو Gold ينضمّ مباشرة بلا طلب */
  requirements: { x: boolean; plus: boolean; gold?: boolean };
  application: PartnerApplicationFields | null;
  /** 🆕 D-1362 — لوحةُ الموافَق عليه؛ `null` لغيره. 🆕 T853 — وللمنتهية شراكتُه أيضاً، بـ`url` فارغٍ: رصيدُه وتحويلاتُه تبقى («٢أ») */
  dashboard: PartnerDashboard | null;
};
/** طلبُ تحويلٍ كما يراه صاحبُه (`my_payout_requests`) */
export type PartnerPayout = {
  id: string;
  amount: number;
  status: "pending" | "approved" | "paid" | "rejected";
  requested_at: string | null;
  note: string | null;
};
/**
 * 🆕 D-1362 — **لوحةُ الشريك**: ما تقرؤه لوحةُ الويب حرفاً. `available` من `partner_balance` (صفرٌ بالواقع حتى يُفتح الدفع، D-901)،
 * و`pending` مجموعُ الطلبات المعلّقة والموافَق عليها. 🗑️ D-1364 — لا هويّةَ في الاستكمال ولا في هذه الحمولة (قرارُ أحمد «1 أ»).
 */
export type PartnerDashboard = {
  url: string;
  clicks: number;
  joined: number;
  available: number;
  pending: number;
  has_pending_payout: boolean;
  payouts: PartnerPayout[];
  details: { iban: string; bank_name: string; account_name: string; phone: string };
  /**
   * 🆕 المهمة ٣٧٠ — **دفترُ العمولات** (`my_partner_earnings`، هجرة ٢٣٨) كما تقرؤه لوحةُ الويب منذ R184: كانت لوحةُ التطبيق تثبّت
   * «اشتركوا» صفراً، وتعرض في «قيد التعليق» طلباتِ الصرف لا العمولاتِ في ثلاثينها الأولى، و«حركةُ الأرباح» فارغةً أبداً.
   * اختياريّةٌ لخادمٍ أقدم: غيابُها يُبقي سلوكَ النسخة السابقة.
   */
  on_hold?: number;
  subscribed?: number;
  activity?: { kind: "earned" | "reversed"; amount: number; created_at: string }[];
};
/** `POST /api/v1/me/partner/details` — حقولُ `savePartnerDetails` */
export type PartnerDetailsBody = { iban: string; bankName: string; accountName: string; phone: string };
/** `POST /api/v1/me/partner/apply` — حقولُ الطلب و**الموافقةُ على الشروط شرط** (كما في نموذج الويب) */
export type PartnerApplyBody = PartnerApplicationFields & { terms: boolean };

export type ProfilePayload = {
  /** 🆕 N1 — `density` **حجمُ ملصقات القارئ** (تفضيلُ ملفّه هو) لا صاحبِ الملفّ — قرارُ أحمد ٢٩ سبتمبر */
  /** 🆕 D-1380 — `can_message`: حكمُ البوّاب (`can_message`) على دائرة الرسائل — `null` لملفّي وللزائر وقبل الهجرة ٢٠٠ */
  viewer: { signed_in: boolean; is_me: boolean; density: Density; can_message?: boolean | null };
  person: PersonLite & {
    cover_url: string | null;
    cover_pos: number | null;
    avatar_pos: number | null;
    bio: string | null;
    is_private: boolean;
    /** قائمتا المتابَعين/المتابِعين مقفلتان لغير صاحبها (الرقمان يبقيان) */
    hide_follow_lists: boolean;
    /** «عضو منذ» — لمشترك Plus وحدَه (كالصفحة) */
    joined_at: string | null;
    /** حسابُ Loopz الرسميّ (D-…: `isLoopz`) */
    system: boolean;
    /** 🆕 T690 — ثيمُ صاحب الملفّ (معرّفُ `core/themes`، والمصنوعُ `custom:…`) — يُرسم به ملفُّه لزائره. الغيابُ = ثيمُ القارئ */
    theme?: string | null;
    /** حسابُ X الموثَّق وحدَه (D-839) */
    x: { handle: string; url: string } | null;
    /** 🆕 D-gold-perks — «داعم لوبز منذ …». 🆕 T510 — السطرُ حُذف من الملفّ، فالخادمُ يرسل `null` دائماً (الحقلُ باقٍ لنسخٍ أقدم) */
    supporter_since?: string | null;
  };
  locked: boolean;
  /** 🆕 N2-fix — `requested_me`: طلب متابعتي وطلبُه قائم ⇐ الملفُّ يعرض قبولاً ورفضاً */
  /** 🆕 N2-fix2 — الحظر: `blocked_by_me` حظرتُه (يُعرض رفعُ الحظر) · `blocked_me` حظرني — وأيُّهما ⇒ `locked` والمحتوى فارغ */
  relation: { following: boolean; requested: boolean; follows_me: boolean; requested_me: boolean; blocked_by_me: boolean; blocked_me: boolean };
  counts: { followers: number; following: number; shows: number; movies: number; anime: number };
  weekly_ranks: { week: string; rank: number; total: number }[];
  /** ما يعرضه صاحبُ الملفّ من صفّ الأرقام، وسقفُ البطاقات في الصفوف (D-152) */
  /** 🆕 D-1630 — `stats_pick`: خاناتُ البطاقة بترتيب صاحبها — اختياريٌّ: خادمٌ أقدم لا يرسله */
  display: { stats: boolean; stats_link: boolean; cards: number | null; stats_pick?: ("shows" | "movies" | "anime" | "stats")[] };
  /** التبويباتُ الظاهرةُ بترتيب صاحبها — فارغةٌ إن أطفأها كلَّها (D-667).
   *  🆕 T892 — **من التبويبات القديمة وحدَها** (نسخُ التطبيق الأقدم لا ترسم ما لا تعرفه)؛ الجديدُ يقرأ `tab_keys` */
  tabs: ProfileTabKey[];
  /** 🆕 T892 — التبويباتُ الظاهرةُ كلُّها بترتيب صاحبها — خادمٌ أقدم بلاه (فيُقرأ `tabs`) */
  tab_keys?: ProfileTabKey[];
  /** 🆕 T892 — أقسامُ تبويبات الأنواع بترتيب صاحبها — الغائبُ على الافتراضيّ */
  kind_sections?: { series: ProfileKindSection[]; movies: ProfileKindSection[]; anime: ProfileKindSection[] };
  /** 🆕 T892 — «آخر المشاهدات» لكلِّ نوع: آخرُ ما شاهده (الأحدثُ أوّلاً، عملٌ مرّةً واحدة) من سجلّ نشاطه */
  recent?: { series: ProfileActivity[]; movies: ProfileActivity[]; anime: ProfileActivity[] };
  /** 🆕 T690 — فلاترُ ملصقات الملفّ لكلّ نوع — الغيابُ أو `null` = بلا فلتر */
  poster_fx?: import("@/core/posterFx").PosterFx | null;
  /** أقسامُ «نظرة عامّة» بترتيبه */
  sections: ProfileSectionKey[];
  /** 🆕 D-1488 — «خصّص ملفك» آخرَ «نظرة عامة»: لصاحب الملفّ ما لم يرتّب. اختياريّ: حمولةٌ محفوظةٌ لا تحمله */
  customize_hint?: boolean;
  favorites: { order: ("shows" | "movies")[]; shows: ProfileTitle[]; movies: ProfileTitle[]; anime: ProfileTitle[] };
  overview: {
    /** 🆕 T892 — صفُّ «النشاط»: آخرُ أفعاله (مشاهدة · تقييم · مراجعة) — يصل في الحمولة الخفيفة أيضاً؛ خادمٌ أقدم بلاه */
    activity?: ProfileActivity[];
    shows: ProfileShow[];
    anime: ProfileShow[];
    movies: ProfileTitle[];
    artists: ProfileArtist[];
    lists: ProfileList[];
    ratings: ProfileReview[];
  };
  activity: ProfileActivity[];
  reviews: ProfileReview[];
  /**
   * 🆕 T663 — **الحمولةُ الأولى الخفيفة** (`?part=first`): ما يرسم الرأسَ والتبويبَ الأوّل، والباقي يتبع بطلبٍ ثانٍ
   * (`?part=rest`) بعد أوّل رسم. قياسُ ٣٠ نوفمبر على ملفٍّ فيه ٢٨٩ نشاطاً و٥١ تقييماً: سجلُّ النشاط ٦١٪ من الردّ،
   * والمراجعاتُ وصفُّ «الأعلى تقييماً» ٣٠٪ — والتبويبُ الأوّل لا يرسم منها إلّا أوّلَ الصفّ.
   * `withheld`: ألواحٌ لم تُرسل صفوفُها (مصفوفتُها فارغة) — **تُرسم انتظاراً لا فراغاً**: مجاميعُ الأسبوع ومخطّطُ
   * الدرجات تُحسب من الصفوف كاملةً، فعشرةُ صفوفٍ منها تعرض أرقاماً خاطئة. **وصفوفُ «نظرة عامّة» كاملةٌ دائماً**
   * (الأعلى تقييماً والأعمال والقوائم): صفٌّ أفقيٌّ يطول بعد رسمه يقفز في العربيّة على الآيفون، والترتيبُ و«الكلّ» يقرآنها.
   * والأعدادُ هنا كاملةٌ: عدّادُ التبويب يقرؤها لا طولَ المصفوفة. غيابُ الحقل = حمولةٌ كاملة (كلُّ ما قبل T663).
   */
  partial?: { withheld: ("activity" | "reviews")[]; activity: number; reviews_written: number; /** 🆕 T687 — مكتوبةً وبلا كتابة؛ خادمٌ أقدم بلاه */ reviews_rated?: number } | null;
  lists: { public: ProfileList[]; saved: ProfileList[] };
  /** أدواتُ صاحب الملفّ (N3) — `null` لغيره.
   *  🆕 N3 — `saved_lists` رايةُ قسم «القوائم المحفوظة» (D-594، `profile_prefs.savedLists`) · `plus` لأنّ الرايةَ من البلس (D-791) */
  owner: { fav_list_id: string | null; fav_keys: string[]; section_order: Record<string, string[]>; saved_lists: boolean; plus: boolean } | null;
  /** 🆕 T892 — تنبيهُ «صفحتك صارت أقساماً» لصاحب الملفّ — `false` بعد أن يفتح التخصيص أو يغلقه؛ خادمٌ أقدم بلاه */
  nudge?: boolean;
  /** 🆕 T892 — النقطةُ الذهبيّةُ على قلم «تعديل الملف» حتى يُفتح «التخصيص» — خادمٌ أقدم بلاه */
  nudge_dot?: boolean;
};

/**
 * 🆕 N3 — كتاباتُ صاحب الملفّ من الشاشة الأصليّة، كلٌّ فوق دالّة الويب نفسِها:
 * ترتيبُ صفوف قسمٍ (`saveProfileSectionOrder` ⇐ `profile_prefs.sectionOrder` — D-581) · رايةُ المحفوظات
 * (`setProfileSavedLists` — D-594). ترتيبُ المفضّلة يمرّ من `POST /api/v1/lists/reorder` القائم (D-567: قائمةٌ حقيقيّة).
 * المفاتيحُ بصيغة `sectionKeyOf` (`tv-1` · `movie-1` · `p-1` · `l-<uuid>`) — والتنقيةُ في الفعل لا هنا.
 */
export type ProfileSectionOrderBody = { section: "shows" | "movies" | "anime" | "artists" | "lists"; keys: string[] };
export type ProfileSavedListsBody = { on: boolean };

/**
 * اسمُ المستخدم من المسار: يُفكّ ترميزُه ويُطوى — ما لا يطابق شكلَ الاسم (أو معرّفاً) يُرفض قبل أيّ قراءة.
 * القاعدةُ نفسُها التي يطبّقها `getProfileByUsername` (حروفٌ صغيرةٌ وأرقامٌ وشرطةٌ سفليّة حتى ٢٤).
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function parseProfileHandle(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  let v = raw;
  try {
    v = decodeURIComponent(raw);
  } catch {
    return null;
  }
  v = v.trim().replace(/^@/, "");
  if (UUID.test(v)) return v;
  v = v.toLowerCase();
  return /^[a-z0-9_]{1,24}$/.test(v) ? v : null;
}

/** 🆕 N2 — بلاغٌ عن حساب (`POST /api/v1/profile/report`): المعرّفُ ولماذا (اختياريٌّ، يُطوى ويُقصّ حدَّ الويب ٣٠٠) */
export type ProfileReportBody = { user_id: string; reason: string | null };
export const REPORT_REASON_MAX = 300;
export function parseProfileReportBody(raw: unknown): ProfileReportBody | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.user_id !== "string" || !UUID.test(o.user_id)) return null;
  const reason = typeof o.reason === "string" ? o.reason.replace(/\s+/g, " ").trim().slice(0, REPORT_REASON_MAX) : "";
  return { user_id: o.user_id, reason: reason || null };
}

/**
 * 🆕 T663 — **أيُّ الألواح تُؤجَّل صفوفُه في الحمولة الخفيفة**: النشاطُ والمراجعاتُ (٩١٪ من الردّ في ملفٍّ نشِط) —
 * **إلّا اللوحَ الأوّل**: من جعل «النشاط» أوّلَ تبويباته يراه مع الرأس لا بعده. ملفٌّ مقفلٌ لا يحمل ألواحاً أصلاً،
 * وطلبٌ بلا `part=first` (كلُّ تطبيقٍ قبل T663، وصفحةُ الويب) حمولتُه كاملةٌ كما كانت.
 */
export function profileWithheld(part: string | null, locked: boolean, firstTab: ProfileTabKey | undefined): ("activity" | "reviews")[] {
  if (part !== "first" || locked) return [];
  return (["activity", "reviews"] as const).filter((k) => k !== firstTab);
}

