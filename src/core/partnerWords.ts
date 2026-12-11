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
  /* 🆕 T863 — ما جاء به كلُّ شريك (الهجرة ٣١٧) */
  adminClicks: (n: number) => string;
  adminSubscribed: (n: number) => string;
  adminEarned: (amount: number) => string;
  /** 🆕 T921 — لماذا يزيد المنضمّون على النقرات */
  adminFunnelNote: string;
  /* 🆕 T871 — نموذجُ التقديم بلا خانات: حسابُ X الموثّق يُرسل معه */
  formAccount: string;
  formAccountNote: string;
  formNoAccount: string;
  step1Sub: string;
  /* 🆕 T853 — رابطُ صفحة التقديم في التطبيق للإدارة وحدَها (أحمد «١أ») */
  adminShareTitle: string;
  adminShareHint: string;
  /* 🆕 T921 — التقديمُ بقناة يوتيوب (أحمد «٢ب»): رمزٌ في وصف القناة يُراجَع بالعين، ويسقط معه شرطُ X */
  ytOr: string;
  ytHint: string;
  ytPlaceholder: string;
  ytSubmit: string;
  ytInvalid: string;
  ytCodeTitle: string;
  ytCodeBody: string;
  ytChannel: string;
  adminYtCode: string;
  adminYtCheck: string;
  ytCopy: string;
  ytCopied: string;
};

/** المبلغُ بخانتين عشريّتين على الأكثر — العمولةُ نسبةٌ من صافي البيع فتخرج كسوراً، والصفرُ الزائد لا يُكتب */
function money(a: number): string {
  return a.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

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
  stepX: "وثّق حساب X أو قناتك في يوتيوب",
  stepXSub: "أحدهما يكفي للتقديم",
  stepSend: "أرسل طلبك",
  /* 🆕 T871 — الطلبُ ضغطةٌ واحدة: حسابُ X الموثّق يُرسل معه، ولا خاناتٍ تُكتب (أحمد ٨ ديسمبر) */
  stepSendSub: "بضغطة واحدة — نراجع حسابك ونردّ عليك",
  metaTitle: "Loopz Partners — شارك القصص واكسب مع Loopz",
  metaDescription: "برنامج شركاء Loopz لصنّاع المحتوى: عمولة من ٢٥٪ إلى ٣٥٪، وLoopz Plus مجاني طوال شراكتك، وهدية ٧ أيام لجمهورك.",
  adminListTitle: "الشركاء",
  adminCopyLink: "انسخ رابط التقديم",
  adminActive: "قائم",
  adminEnded: "انتهت",
  adminEnd: "إنهاء الشراكة",
  adminEndAsk: "يتوقّف رابطه عن احتساب مشتركين جدد، ويسقط بلس المجاني، ويبقى ما كسبه.",
  adminJoined: (n) => (n === 0 ? "لا منضمّين" : n === 1 ? "منضمّ واحد" : n === 2 ? "منضمّان" : n <= 10 ? `${n} منضمّين` : `${n} منضمّ`),
  adminClicks: (n) => (n === 0 ? "لا نقرات" : n === 1 ? "نقرة واحدة" : n === 2 ? "نقرتان" : n <= 10 ? `${n} نقرات` : `${n} نقرة`),
  adminSubscribed: (n) =>
    n === 0 ? "لا مشتركين" : n === 1 ? "مشترك واحد" : n === 2 ? "مشتركان" : n <= 10 ? `${n} مشتركين` : `${n} مشترك`,
  adminEarned: (a) => (a === 0 ? "لا عمولة بعد" : `عمولة ${money(a)} ريال`),
  adminFunnelNote: "قد يزيد المنضمّون على النقرات: من كتب كود الشريك بيده يُحتسب منضمّاً دون نقرة على الرابط.",
  formAccount: "حسابك في X",
  formAccountNote: "يُرسل حسابك الموثّق مع طلبك، ولا شيءَ آخر تكتبه — نراجعه ونردّ عليك هنا.",
  formNoAccount: "لم نجد معرّف حسابك في X — أعد ربطه من «توثيق الحساب» ثمّ قدّم",
  /* 🆕 T871 — بدل «أخبرنا أين تنشر محتواك» (`prtStep1Sub`): لا شيءَ يُكتب الآن */
  step1Sub: "بحسابك في X الموثّق أو قناتك في يوتيوب",
  adminShareTitle: "رابط صفحة التقديم",
  adminShareHint: "أرسله لصنّاع المحتوى — يظهر للإدارة فقط",
  ytOr: "أو قدّم بقناتك في يوتيوب",
  ytHint: "ألصق رابط قناتك، وسنعطيك رمزاً تضعه في وصفها لنتأكد أنها لك.",
  ytPlaceholder: "https://www.youtube.com/@اسمك",
  ytSubmit: "قدّم بالقناة",
  ytInvalid: "هذا ليس رابط قناة في يوتيوب — ألصق رابطاً مثل youtube.com/@اسمك",
  ytCodeTitle: "ضع هذا الرمز في وصف قناتك",
  ytCodeBody: "نقرأ وصف القناة ونردّ عليك هنا. يمكنك حذف الرمز بعد القبول.",
  ytChannel: "قناتك",
  adminYtCode: "رمز التحقّق",
  adminYtCheck: "افتح القناة وتأكّد أن وصفها فيه هذا الرمز قبل الموافقة",
  ytCopy: "انسخ",
  ytCopied: "نُسخ الرمز",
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
  stepX: "Verify your X account or YouTube channel",
  stepXSub: "Either one is enough to apply",
  stepSend: "Send your application",
  stepSendSub: "One tap — we review your account and reply",
  metaTitle: "Loopz Partners — share the stories, earn with Loopz",
  metaDescription: "The Loopz partner program for creators: 25% to 35% commission, free Loopz Plus while you're a partner, and a 7-day gift for your audience.",
  adminListTitle: "Partners",
  adminCopyLink: "Copy application link",
  adminActive: "Active",
  adminEnded: "Ended",
  adminEnd: "End partnership",
  adminEndAsk: "Their link stops counting new subscribers, free Plus ends, and what they earned stays.",
  adminJoined: (n) => (n === 1 ? "1 joined" : `${n} joined`),
  adminClicks: (n) => (n === 1 ? "1 click" : `${n} clicks`),
  adminSubscribed: (n) => (n === 1 ? "1 subscribed" : `${n} subscribed`),
  adminEarned: (a) => (a === 0 ? "No commission yet" : `SAR ${money(a)} commission`),
  adminFunnelNote: "Joined can exceed clicks: someone who types the partner code by hand joins without clicking the link.",
  formAccount: "Your X account",
  formAccountNote: "Your verified account is sent with your application, nothing else to write — we review it and reply here.",
  formNoAccount: "We couldn't find your X handle — link it again from account verification, then apply",
  step1Sub: "With your verified X account or your YouTube channel",
  adminShareTitle: "Application page link",
  adminShareHint: "Send it to creators — only admins see this",
  ytOr: "Or apply with your YouTube channel",
  ytHint: "Paste your channel link, and we'll give you a code to put in its description so we know it's yours.",
  ytPlaceholder: "https://www.youtube.com/@yourname",
  ytSubmit: "Apply with the channel",
  ytInvalid: "That isn't a YouTube channel link — paste one like youtube.com/@yourname",
  ytCodeTitle: "Put this code in your channel description",
  ytCodeBody: "We read the channel description and reply here. You can remove the code once you're accepted.",
  ytChannel: "Your channel",
  adminYtCode: "Verification code",
  adminYtCheck: "Open the channel and check its description has this code before approving",
  ytCopy: "Copy",
  ytCopied: "Code copied",
};

export function partnerWords(locale: string | null | undefined): PartnerWords {
  return locale === "en" ? EN : AR;
}

/** رابطُ صفحة الشركاء العامّة — يُرسَل لصنّاع المحتوى، ويفتح التطبيقَ على صفحة الشركاء حين يكون مثبّتاً (آيفون) */
export const PARTNERS_PATH = "/partners";

/** 🆕 T921 — طلبٌ بقناة يوتيوب قيد المراجعة: الرابطُ والرمزُ الذي يوضع في وصفها (الويب و`GET /api/v1/me/partner` والتطبيق) */
export type PartnerYoutube = { channel: string; code: string };
