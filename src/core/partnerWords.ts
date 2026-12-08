/**
 * 🆕 T853 (أحمد ٨ ديسمبر «١ب ٢أ ٣أ نفذ») — **كلماتُ إنهاء الشراكة وصفحةِ الشركاء العامّة**، للويب والتطبيق معاً.
 *
 * في ملفٍّ صغيرٍ لا في `i18n.ts`: القاموسُ محجوزٌ لمهمّةٍ أخرى قيد العمل ساعةَ كُتبت هذه (سجلُّ المهامّ)، والكلماتُ قليلةٌ تخصّ
 * بابَ الشركاء وحده — كما `GOLD_WORDS` في صفحة الاشتراك. اللغتان معاً، ولا تنوين في عنوانٍ ولا معدود.
 */
export type PartnerWords = {
  /* إنهاء الشراكة */
  leave: string;
  leaveAsk: string;
  leaveBody: string;
  leaveCancel: string;
  leaveDone: string;
  leaveFailed: string;
  endedTitle: string;
  endedBody: string;
  rejoin: string;
  /* الصفحةُ العامّة */
  kicker: string;
  applyNow: string;
  applyHint: string;
  stepsTitle: string;
  stepLogin: string;
  stepLoginSub: string;
  stepX: string;
  stepXSub: string;
  stepSend: string;
  stepSendSub: string;
  metaTitle: string;
  metaDescription: string;
  /* الإدارة */
  adminListTitle: string;
  adminCopyLink: string;
  adminActive: string;
  adminEnded: string;
  adminEnd: string;
  adminEndAsk: string;
  adminJoined: (n: number) => string;
  /* 🆕 T853 — رابطُ صفحة التقديم في التطبيق للإدارة وحدَها (أحمد «١أ») */
  adminShareTitle: string;
  adminShareHint: string;
};

const AR: PartnerWords = {
  leave: "إنهاء الشراكة",
  leaveAsk: "إنهاء الشراكة؟",
  leaveBody:
    "يتوقّف رابطك عن احتساب مشتركين جدد، ويسقط Loopz Plus المجاني إن لم يكن لك اشتراك. ما كسبته يبقى ويُصرف لك بعد مدة التعليق متى بلغ ١٠٠ ريال.",
  leaveCancel: "تراجع",
  leaveDone: "انتهت شراكتك",
  leaveFailed: "تعذّر إنهاء الشراكة — حاول مرة أخرى",
  endedTitle: "انتهت شراكتك",
  endedBody: "رابطك لم يعد يحتسب مشتركين جدد. ما كسبته يبقى ويُصرف لك متى بلغ ١٠٠ ريال.",
  rejoin: "انضم من جديد",
  kicker: "لصنّاع المحتوى",
  applyNow: "قدّم الآن",
  applyHint: "تسجّل الدخول بحساب Google ثمّ تكمل الطلب",
  stepsTitle: "ثلاث خطوات للتقديم",
  stepLogin: "سجّل الدخول",
  stepLoginSub: "بحساب Google — دقيقة واحدة",
  stepX: "وثّق حساب X",
  stepXSub: "الشرط الوحيد للتقديم",
  stepSend: "أرسل طلبك",
  stepSendSub: "أين تنشر ونوع محتواك — نراجعه ونردّ عليك",
  metaTitle: "Loopz Partners — شارك القصص واكسب مع Loopz",
  metaDescription: "برنامج شركاء Loopz لصنّاع المحتوى: عمولة من ٢٥٪ إلى ٣٥٪، وLoopz Plus مجاني طوال شراكتك، وهدية ٧ أيام لجمهورك.",
  adminListTitle: "الشركاء",
  adminCopyLink: "انسخ رابط التقديم",
  adminActive: "قائم",
  adminEnded: "انتهت",
  adminEnd: "إنهاء الشراكة",
  adminEndAsk: "يتوقّف رابطه عن احتساب مشتركين جدد، ويسقط بلس المجاني، ويبقى ما كسبه.",
  adminJoined: (n) => (n === 0 ? "لا منضمّين" : n === 1 ? "منضمّ واحد" : n === 2 ? "منضمّان" : n <= 10 ? `${n} منضمّين` : `${n} منضمّ`),
  adminShareTitle: "رابط صفحة التقديم",
  adminShareHint: "أرسله لصنّاع المحتوى — يظهر للإدارة فقط",
};

const EN: PartnerWords = {
  leave: "End partnership",
  leaveAsk: "End your partnership?",
  leaveBody:
    "Your link stops counting new subscribers, and free Loopz Plus ends unless you have a subscription. What you earned stays and is paid after the hold period once it reaches SAR 100.",
  leaveCancel: "Keep it",
  leaveDone: "Your partnership has ended",
  leaveFailed: "Couldn't end the partnership — try again",
  endedTitle: "Your partnership has ended",
  endedBody: "Your link no longer counts new subscribers. What you earned stays and is paid once it reaches SAR 100.",
  rejoin: "Join again",
  kicker: "For creators",
  applyNow: "Apply now",
  applyHint: "Sign in with Google, then finish your application",
  stepsTitle: "Three steps to apply",
  stepLogin: "Sign in",
  stepLoginSub: "With Google — one minute",
  stepX: "Verify your X account",
  stepXSub: "The only requirement",
  stepSend: "Send your application",
  stepSendSub: "Where you post and what you make — we review it and reply",
  metaTitle: "Loopz Partners — share the stories, earn with Loopz",
  metaDescription: "The Loopz partner program for creators: 25% to 35% commission, free Loopz Plus while you're a partner, and a 7-day gift for your audience.",
  adminListTitle: "Partners",
  adminCopyLink: "Copy application link",
  adminActive: "Active",
  adminEnded: "Ended",
  adminEnd: "End partnership",
  adminEndAsk: "Their link stops counting new subscribers, free Plus ends, and what they earned stays.",
  adminJoined: (n) => (n === 1 ? "1 joined" : `${n} joined`),
  adminShareTitle: "Application page link",
  adminShareHint: "Send it to creators — only admins see this",
};

export function partnerWords(locale: string | null | undefined): PartnerWords {
  return locale === "en" ? EN : AR;
}

/** رابطُ صفحة الشركاء العامّة — يُرسَل لصنّاع المحتوى، ويفتح التطبيقَ على صفحة الشركاء حين يكون مثبّتاً (آيفون) */
export const PARTNERS_PATH = "/partners";
