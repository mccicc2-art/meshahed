import type { ContentPrefs } from "@/core/contentPrefs";
import type { FontSize } from "@/core/fontPrefs";
import type { TitleMode } from "@/core/titleMode";
import type { PersonLite } from "@/core/people";
import type { HomePrefs } from "@/core/homePrefs";
import type { ProfilePrefs } from "@/core/profilePrefs";
import type { PrefTemplate } from "@/core/prefTemplates";
import type { TabPref } from "@/core/tabPrefs";
import type { DmPolicy } from "../dmPolicy.ts";
import type { ChatBg } from "../chatBg.ts";

/**
 * ====== عقودُ الإعدادات — Phase 11-I (I0) ======
 *
 * 🔑 **حمولةٌ واحدةٌ لكلِّ الإعدادات** (`GET /api/v1/me/settings`): الفهرسُ
 * وصفحاتُه الأصليّةُ ترسم من قراءةٍ واحدةٍ لا من سبعِ نداءات — وما هو
 * كوكي في الويب (اللغة · الخطّ · أسماءُ الأعمال · المنطقة) يُقرأ هنا من
 * الكوكي نفسِه لأنّ `fetch` في أندرويد يتقاسم مخزنَه مع الـWebView (D-947)،
 * **فالتطبيقُ والصفحةُ يقرآن قيمةً واحدة.**
 *
 * ⚠️ **ولا بريدَ في الحمولة إلّا لصفحة الحساب**: `email` يُعاد لأنّ صفَّ
 * «البريد» في الويب يعرضه — **والحمولةُ شخصيّةٌ بلا كاش** (`respond` تضع
 * `private, no-store`).
 */
export type SettingsPayload = {
  account: {
    username: string | null;
    nickname: string | null;
    avatar_url: string | null;
    avatar_pos: number;
    email: string | null;
    /** 🆕 D-1350 — مزوّدو الدخول المرتبطون بالحساب (`google` · `apple` · `x`…) — لصفِّ «ربط حساب Google». خادمٌ أقدمُ لا يرسله */
    providers?: string[];
    /** اسمُ الخطّة كما يكتبه `planNameOf` — بلغة الطلب */
    plan_label: string;
    /** 🆕 شاشةُ Loopz+ الأصليّة (١٩ أكتوبر) — سببُ الخطّة («مؤسِّس» · «شريك») ونهايتُها كما يقرؤهما صفحةُ الاشتراك. خادمٌ أقدمُ لا يرسلهما */
    plan_reason?: string | null;
    plus_until?: string | null;
    plus: boolean;
    /** 🆕 Loopz+ ذهبي (هجرة ٢٣٨) — خادمٌ أقدمُ لا يرسله */
    gold?: boolean;
    gold_until?: string | null;
    partner: boolean;
    verified: boolean;
    founder: boolean;
  };
  appearance: {
    locale: "ar" | "en";
    theme: string;
    font_ui: FontSize;
    font_content: FontSize;
  };
  content: {
    title_mode: TitleMode;
    region: string;
    prefs: ContentPrefs;
  };
  privacy: {
    hide_name: boolean;
    is_private: boolean;
    hide_follow_lists: boolean;
    /** 🆕 D-1380 — «من يقدر يراسلني» */
    dm_policy: DmPolicy;
    /** عددُ من مُنحوا المكتبةَ وعددُ المحظورين — للقيمة على صفِّ الفهرس؛ القوائمُ باباها */
    library_grants: number;
    blocked: number;
  };
  help: {
    /** الجولاتُ من سجلّها (`TOUR_IDS`) بعناوينها المترجَمة — صفٌّ واحدٌ اليوم (D-1318)، وجولةٌ ثانيةٌ غداً صفٌّ لا سطر */
    tours: { id: string; title: string; sub: string }[];
    contact_email: string;
  };
  about: {
    /** سبعةُ أحرفٍ من `VERCEL_GIT_COMMIT_SHA` كما في صفحة «عن Loopz» */
    build: string;
  };
};

export type LocaleBody = { locale: string };
export type ThemeBody = { theme: string };
export type FontBody = { ui: string; content: string };
export type TitleModeBody = { mode: string };
/** 🆕 D-1623 — `POST /api/v1/me/settings/skip-mode`: `all` · `filler` · `golden` («1» القديمة تُقرأ `filler`) */
export type SkipModeBody = { mode: string };
export type RegionBody = { region: string };
export type ContentPrefsBody = Partial<ContentPrefs>;
/** الحقولُ الثلاثةُ معاً كما يرسلها `AccountSettings` في الويب — كتابةٌ واحدةٌ للثلاثة */
export type PrivacyBody = { hide_name: boolean; is_private: boolean; hide_follow_lists: boolean };
/** 🆕 D-1380 — `POST /api/v1/me/settings/messages` */
export type DmPolicyBody = { dm_policy: DmPolicy };

/* ===== 🆕 D-1382 — خلفيّةُ المحادثات (`/api/v1/me/prefs/chat-bg`) =====
   `bg` المحفوظ · `shown` ما يُرسم (غيرُ المشترك يرى Loopz بدل العمل) · `choices` مفضّلاتٌ لها خلفيّة —
   `null` ما لم يُطلب `?choices=1` (الخيطُ لا يحتاجها). */
/** 🆕 D-1384 — `path` ملصقُ العمل كما في المفضّلات (لا خلفيّتُه العريضة) — يُرسم في الشبكة ويفتح ملصقاتِه */
export type ChatBgChoice = { type: "tv" | "movie"; id: number; path: string; title: string };
export type ChatBgPayload = { bg: ChatBg; shown: ChatBg; plus: boolean; choices: ChatBgChoice[] | null };
export type ChatBgBody = { bg: ChatBg };
export type ChatBgResult = { ok: boolean; needsPlus?: true; bg: ChatBg };
/** 🆕 D-1384 — ملصقاتُ عملٍ واحد للمنتقي (`/api/v1/me/prefs/chat-bg/posters?type=&id=`): النظيفُ بلا كتابة أوّلاً،
    ثمّ ما عليه العنوان؛ و`mine` ملصقُ صاحبِ الحساب لهذا العمل إن اختاره في مكتبته (`title_art`). مساراتُ TMDB وحدها. */
export type ChatBgPostersPayload = { clean: string[]; titled: string[]; mine: string | null };
export type LibraryGrantBody = { user_id: string; grant: boolean };
export type UnblockBody = { user_id: string };
export type HintsResetBody = { reset: true };

export type PeoplePayload = { people: PersonLite[] };

/* ====== 🆕 Phase 11-I · I3 — تعديلُ الملفّ والتوثيقُ أصليّاً (D-1106 · D-1107) ====== */

/**
 * `GET /api/v1/me/profile` — ما يحتاجه نموذجُ «تعديل الملف» وحدَه (`app/profile/edit/page.tsx` حرفاً):
 * الهويّةُ والصورتان بموضعيهما، وحالةُ الظهور للقراءة، وحسابُ X للعرض (ربطُه بابٌ — جلسةُ الويب، D-932).
 */
export type ProfileEditPayload = {
  nickname: string;
  username: string;
  bio: string;
  avatar_url: string | null;
  cover_url: string | null;
  cover_pos: number;
  avatar_pos: number;
  is_private: boolean;
  /** نطاقُ الرابط كما يُنسخ (`SITE_URL`) — لا يُكتب في التطبيق مرّةً ثانية */
  site_url: string;
  /** `null` حين لا يوجد مزوّدُ X (القسمُ يغيب كما في الويب — D-217) */
  x: { handle: string | null; verified: boolean } | null;
};

/** الحقولُ السبعةُ التي يحرّرها النموذج — الأنواعُ والتخصيصُ تُقرأ في الخادم فلا تُمحى (D-462) */
export type ProfileSaveBody = {
  nickname: string;
  username: string;
  bio: string;
  avatar_url: string | null;
  cover_url: string | null;
  cover_pos: number;
  avatar_pos: number;
};

/** ردُّ الرفع: الرابطُ العامُّ للصورة الجديدة — لا يُكتب في الملفّ حتى «حفظ» */
export type ProfileImagePayload = { url: string };

/** `GET /api/v1/me/verify` — `getVerificationScreen` كما هو (الأهليّة · حالةُ الطلب · الحساباتُ المرتبطة) */
export type VerifyPayload = {
  eligibility: {
    complete: boolean;
    active: boolean;
    activeDays: number;
    needDays: number;
    clean: boolean;
    verified: boolean;
    eligible: boolean;
  };
  state: {
    status: "pending" | "more_info" | "approved" | "rejected" | null;
    kind: "person" | "org" | "media" | null;
    note: string | null;
    createdAt: string | null;
    decidedAt: string | null;
    nextApplyAt: string | null;
    canApply: boolean;
  };
  providers: { provider: string; handle: string | null }[];
};

export type VerifyBody = { kind: string; links: string[]; website: string; sources: string; reason: string };

/* ===== 🆕 D-1112 — تخصيصُ الرئيسيّة والملفّ (Phase 11-I · I3) =====
   بابُ `CustomizeScreen` الويبيّة: التنسيقان كما يقرؤهما الخادمُ مُصفّيين، والقوالبُ من `ui_state.tpl`،
   و`plus` حكمُ `isPlus` نفسُه — **لا حكمٌ ثانٍ في التطبيق**. */
export type CustomizePayload = { home: HomePrefs; profile: ProfilePrefs; templates: PrefTemplate[]; plus: boolean; pages?: PagesPrefs };
/**
 * 🆕 T724 — **تبويباتُ «مكتبتي» و«اكتشف» و«المجتمع» وصفوفُها** (خرجت من لوح «عرض» في أوراق الأدوات إلى «تخصيص»): كوكيّاتُ
 * الويب نفسُها (`loopz_tabs_*` · `loopz_rails`) مقروءةً كما ترسمها الصفحات، والصفوفُ المخفيّة كلُّها بمفاتيح `tab:key` لأنّ
 * كاتبَها يستبدل القائمةَ كلَّها. اختياريٌّ في العقد: خادمٌ أقدمُ بلا الحقل يُخفي التبويباتِ الثلاثة في التطبيق ولا يكسره.
 */
export type PagesPrefs = { library: TabPref[]; discover: TabPref[]; community: TabPref[]; hidden_rails: string[] };
/** الحفظُ يرسل ما تغيّر وحدَه — الغائبُ يُترك كما هو (عقدُ `updateProfile`) */
export type CustomizeSaveBody = { home?: HomePrefs; profile?: ProfilePrefs };
export type CustomizeSaveResult = { data: CustomizePayload | null; needsPlus?: true };
export type TemplatesBody = { tpl: PrefTemplate[] };
