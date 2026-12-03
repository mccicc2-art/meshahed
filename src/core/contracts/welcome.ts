/**
 * ====== عقودُ الترحيب الأصليّ (D-1347 · Phase 11-U · U1 المرحلة ٢ = 11-V · V2) ======
 *
 * 🔑 **الترحيبُ الأصليُّ يكتب بالأفعال نفسِها التي يكتب بها ترحيبُ الويب** (`saveWelcomeIdentity` · `follow` ·
 * `applyOnboardingProgress` · `requestOrFollowUser` · `completeOnboarding`) — هذه أشكالُ ما يعبر السلك فقط.
 */
export type WelcomeProgress = "none" | "some" | "done";

export type WelcomeSeedItem = {
  id: number;
  mediaType: "tv" | "movie";
  title: string;
  posterPath: string | null;
  /** 🆕 T731 — رفُّ العمل في صفحات الاختيار (مسلسلات · أفلام · أنمي) وسنتُه — غائبان من خادمٍ أقدم */
  shelf?: "show" | "movie" | "anime";
  year?: string | null;
};

/** `GET /api/v1/welcome` — ما تحتاجه الخطواتُ الخمس قبل أيِّ ضغطة */
export type WelcomePayload = {
  email: string | null;
  nickname: string;
  username: string;
  avatar_url: string | null;
  genres: number[];
  seeds: WelcomeSeedItem[];
  /** أتمّ الترحيبَ من قبل (جهازٌ آخر): الشاشةُ تنصرف ولا تعرض خطوة */
  onboarded: boolean;
  /**
   * 🆕 D-1354 — `username`: عضوٌ قائمٌ (مكتبتُه وختمُه كما هما) ينقصه اسمُ المستخدم وحدَه — تُعرض خطوةُ «هذا أنت»
   * وحدَها وتُحفظ بـ`welcome/identity`. اختياريّ: ردٌّ محفوظٌ من قبل لا يحمله (= `full`).
   */
  mode?: "full" | "username";
  /**
   * 🆕 T731 — اسمُ مستخدمٍ مقترحٌ متاحٌ لمن لا اسمَ له بعد (أحمد ٣ ديسمبر «١ب»: الاسمُ الأوّلُ وأرقامٌ إن أُخذ) — فُحص توفّرُه
   * قبل الإرسال. غائبٌ لمن له اسم أو إن تعذّر الفحص.
   */
  suggested_username?: string | null;
};

export type WelcomeIdentityBody = { nickname: string; username: string; avatarUrl: string | null };
export type WelcomeIdentityPayload = { done: true } | { done: false; reason: "short" | "reserved" | "taken" | "failed" };

/** 🆕 T731 — `suggest`: بديلٌ متاحٌ حين يكون المكتوبُ مأخوذاً أو محجوزاً («هذا الاسم محجوز · استخدم ahmed_47») */
export type WelcomeUsernamePayload = { state: "free" | "taken" | "reserved" | "short" | "unknown"; suggest?: string | null };

export type WelcomePerson = {
  id: string;
  nickname: string | null;
  username: string | null;
  avatar_url: string | null;
  shared: number;
  followers: number;
  partner: boolean;
  plus: boolean;
  founder: boolean;
  verified: boolean;
  /** 🆕 T336 — شارةُ GOLD (تغلب PARTNER وPLUS) — غائبةٌ من خادمٍ أقدم */
  gold?: boolean;
  /** 🆕 T731 — ملصقاتُ أعمالٍ مشتركةٍ (حتى ثلاثة) — غائبةٌ من خادمٍ أقدم */
  sharedPosters?: string[];
  /**
   * 🆕 T731 (أحمد «١أ») — نسبةُ تطابق الذوق ٠–١٠٠، حسابُ صفحة الإحصاءات نفسُه (`tasteMatch`).
   * `null` حين تقلّ الأنواعُ عن أن تُقارَن — والغيابُ يُقال غياباً لا رقماً صغيراً
   */
  match?: number | null;
};
/** 🆕 T731 — `keys` «tv-1399» · «movie-155» (الهجرة ٢٩٧)؛ `seeds` أرقامٌ وحدها لخادمٍ أقدم */
export type WelcomePeopleBody = { seeds: number[]; keys?: string[] };
export type WelcomePeoplePayload = { people: WelcomePerson[] };

/**
 * `GET /api/v1/welcome/seasons?id=` — مواسمُ مسلسلٍ من أعمال الترحيب، **بما عُرض منها وحدَه**.
 * `first` رقمُ أوّل حلقةٍ في الموسم (١ في الترقيم النسبيّ، ومجموعُ ما قبله + ١ في المطلق — One Piece)،
 * فحلقاتُه `first … first + count − 1`.
 */
export type WelcomeSeason = { season: number; first: number; count: number };
export type WelcomeSeasonsPayload = { id: number; seasons: WelcomeSeason[] };

/** آخرُ حلقةٍ شاهدها — «بدأته» مع موضعٍ (قرارُ أحمد ١٠ أكتوبر: ورقةُ المواسم والحلقات) */
export type WelcomeUpTo = { season: number; episode: number };

export type WelcomeFinishBody = {
  nickname: string;
  username: string;
  avatarUrl: string | null;
  genres: number[];
  /** أعمالُ الترحيب القديم (الأربعةُ والعشرون) — الويبُ ونسخُ التطبيق الأقدم. فارغةٌ من التطبيق الجديد */
  titles: { id: number; progress: WelcomeProgress; upTo?: WelcomeUpTo | null }[];
  people: string[];
  /**
   * 🆕 T731 — التطبيقُ الجديد: المكتبةُ كُتبت في الخلفية (`welcome/library`)، و`library: true` يقول «لا أعمالَ في الجسم،
   * والأنواعُ تُستنتج من مكتبته» (أحمد «٩أ» — حُذفت صفحةُ الأنواع).
   */
  library?: boolean;
};

/** النتيجةُ تُقرأ لا تُرمى: الشاشةُ تحتاج أن تعرف **إلى أيِّ خطوةٍ** تعود ولماذا */
export type WelcomeFinishPayload =
  | { done: true }
  | { done: false; step: "me"; reason: "short" | "reserved" | "taken" | "missing" }
  | { done: false; step: "pick"; reason: "missing" }
  | { done: false; step: "end"; reason: "failed" };

/**
 * ====== 🆕 T731 — صفحاتُ الاختيار الثلاث وربطُ المنصّات (أحمد ٣ ديسمبر: الترحيبُ سبعُ صفحات) ======
 *
 * `GET /api/v1/welcome/titles?tab=&q=` — ما تعرضه صفحاتُ «ماذا شاهدت؟» و«ماذا تشاهد الآن؟» و«ماذا تنوي أن تشاهد؟»:
 * `seeds` الأعمالُ المختارةُ باليد · `shows`/`anime` للمسلسلات · `now` الأشهر الآن · `cinema` في السينما · `soon` قريباً؛
 * و`q` بحثٌ (حرفان على الأقلّ) يقصره `kind` على المسلسلات حين تطلبه صفحةُ «الآن».
 */
export type WelcomeTitlesTab = "seeds" | "shows" | "movies" | "anime" | "now" | "cinema" | "soon";
export type WelcomeTitlesPayload = { items: WelcomeSeedItem[] };

/** حالُ العمل كما يُكتب: شاهدته · أشاهده (ومعه آخرُ حلقة) · أنوي مشاهدته */
export type WelcomeLibraryState = "done" | "some" | "none";
export type WelcomeLibraryItem = WelcomeSeedItem & { state: WelcomeLibraryState; upTo?: WelcomeUpTo | null };

/** `GET /api/v1/welcome/library` — ما في مكتبته الآن (ما نقلته منصّةٌ ربطها في الصفحة الثانية) ليُحدَّد مسبقاً */
export type WelcomeLibraryPayload = { items: WelcomeLibraryItem[] };

/**
 * `POST /api/v1/welcome/library` — **كتابةُ المكتبة في الخلفية** بعد «ماذا تنوي أن تشاهد؟» (أحمد «٥أ»): الحالُ المطلوبةُ كاملةً
 * (`items`) وما أُلغي منذ الكتابة السابقة (`removed`). يُعاد إرسالُه إن رجع وغيّر، وكلُّ كتابةٍ `upsert` فالإعادةُ آمنة.
 * العنوانُ والملصقُ يُقرآن من TMDB في الخادم — الجسمُ أرقامٌ وحالٌ فقط.
 */
export type WelcomeLibraryBody = {
  items: { id: number; mediaType: "tv" | "movie"; state: WelcomeLibraryState; upTo?: WelcomeUpTo | null }[];
  removed?: { id: number; mediaType: "tv" | "movie" }[];
};
export type WelcomeLibraryResult = { written: number };
