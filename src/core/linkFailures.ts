import { alertWord, linkTargetName, memberSide, type LinkAlert } from "./linkAlert.ts";

/**
 * ====== 🆕 المهمّة ٩٨٠ — **فشلُ الربط بحساب صاحبه** (أحمد ١٢ ديسمبر: «تكون صفحة فالادارة حقت فشل اي ربط، وايضا اذا فشل يجيه
 * تنبيه بسبب الفشل سواء انه ما انتظر او طريقة اللي يعملها او نبلغه ان رصدنا المشكلة ونعمل على حلها») ======
 *
 * عضوٌ على آيفون حاول ربطَ برايم ستَّ مرّاتٍ في ١١ ديسمبر وعلق عند أمازون، ولم يعرف أحد: علاماتُ القياس بلا هويّة، ومنبّهُ الفشل
 * (T836) لا يعدّ الدخولَ فشلاً. هنا — وحدةٌ نقيّة — **ما يُعدّ فشلَ ربطٍ يُسجَّل باسم صاحبه**، و**أيُّ إشعارٍ يصله**، ونصوصُه.
 * والكتابةُ في `lib/linkFailures.ts`، والجدولُ في الهجرة ٣٣٣ (يُحذف بعد ثلاثين يوماً).
 *
 * ⚖️ **ثلاثةُ أسبابٍ لا غير**، ولكلٍّ إشعارُه:
 * - `closed` — أغلق نافذةَ الربط قبل أن يكتمل وقد مضى فيه (إشعارُ «انتظر»: ماذا يفعل في المرّة القادمة).
 * - `method` — طريقةُ دخولٍ لا تعمل داخل التطبيق (Google · Apple · Facebook): إشعارُ «الطريقة».
 * - `ours` — عطلٌ عندنا أو عند المنصّة: «رصدنا المشكلة ونعمل على حلّها»، ثمّ «حُلّت» من زرّ الإدارة.
 * ⚖️ **لا إزعاج**: كلُّ إشعارٍ مرّةً لكلِّ حالة؛ والمزامنةُ الخلفيّةُ لا تُبلغ العضوَ قبل فشلها مرّتين (تفشل وتنجح في التالية).
 * ⚖️ **إغلاقٌ مبكّرٌ ليس فشلاً**: من فتح النافذةَ وأغلقها في ثوانٍ دون أن يتجاوز صفحةَ الدخول غيّر رأيه — لا يُسجَّل.
 */

export type LinkFailKind = "link" | "manual" | "auto" | "import" | "server";
export type LinkFailReason = "closed" | "method" | "ours";
export type LinkFailNotice = "wait" | "method" | "ours" | "fixed";
export type LinkFailStatus = "open" | "working" | "fixed" | "dismissed";

export type LinkFailInput = {
  platform: string;
  kind: LinkFailKind;
  stage: string;
  reason: LinkFailReason;
  detail: string | null;
  ms: number | null;
};

/** ما أعادته `record_link_failure`: الحالةُ بعد هذه المحاولة */
export type LinkFailRecord = { id: string; attempts: number; status: LinkFailStatus; notice: LinkFailNotice | null; new: boolean };

/** منصّاتٌ تربطها نافذةُ التطبيق — `kind` في علامة `nfx.sync` يبدأ باسم إحداها (ونتفليكس بلا سابقة) */
const PLATFORMS = new Set(["netflix", "prime", "disney", "osn", "shahid", "appletv", "crunchyroll"]);
const SYNC_STEPS = new Set(["auto", "manual", "import"]);
const FAILED = new Set(["unreadable", "server"]);
/**
 * الإغلاقُ يُعدّ فشلاً بعد هذا الوقت في النافذة، أو إن بلغ خطوةً بعد كتابة البريد (رمزُ التحقّق، التحقّق، اختيارُ الملفّ…). من رأى صفحةَ
 * الدخول وأغلقها في ثوانٍ غيّر رأيه — لا يُسجَّل ولا يُشعَر.
 */
export const CLOSED_MIN_MS = 20_000;
const DEEP_STAGES = new Set(["amazon.mfa", "amazon.verify", "amazon.auth", "amazon.off", "gate"]);

const word = (v: unknown, max = 24): string | null => {
  const w = alertWord(v);
  return w === "-" ? null : w.slice(0, max);
};

/**
 * علامةُ `nfx.sync` من الهاتف ⇢ فشلٌ يُسجَّل أو لا شيء.
 * - مزامنةٌ (`auto` · `manual` · `import`) نتيجتُها `unreadable` أو `server` ⇢ `ours`، والمرحلةُ `stg`.
 * - 🆕 نافذةُ الدخول أُغلقت قبل أن تكتمل (`<منصّة>.login` · `closed`): `stg=social` ⇢ `method`؛ وغيرُها ⇢ `closed` إن مضى فيها.
 */
export function linkFailureOfMark(extra: Record<string, unknown> | null | undefined, ms: number): LinkFailInput | null {
  if (!extra) return null;
  const kind = alertWord(extra.kind);
  const result = alertWord(extra.result);
  const dot = kind.indexOf(".");
  const platform = dot > 0 ? kind.slice(0, dot) : "netflix";
  const step = dot > 0 ? kind.slice(dot + 1) : kind;
  if (!PLATFORMS.has(platform)) return null;
  const stage = word(extra.stg) ?? "-";
  const detail = word(extra.why, 40);
  const took = Number.isFinite(ms) ? Math.max(0, Math.min(3_600_000, Math.round(ms))) : null;
  if (SYNC_STEPS.has(step)) {
    if (!FAILED.has(result)) return null;
    return { platform, kind: step as LinkFailKind, stage, reason: "ours", detail: detail ?? result, ms: took };
  }
  if (step === "login" && result === "closed") {
    /* من أين فُتحت النافذة: ربطٌ أوّل · إعادةُ دخول · تغييرُ الملف (`src`) — يفرّق في الإدارة ويقرّر الإشعار */
    const from = word(extra.src, 40);
    if (stage === "social") return { platform, kind: "link", stage, reason: "method", detail: from, ms: took };
    if ((took ?? 0) < CLOSED_MIN_MS && !DEEP_STAGES.has(stage)) return null;
    return { platform, kind: "link", stage, reason: "closed", detail: from, ms: took };
  }
  return null;
}

/**
 * تنبيهُ الخادم (رابطُ جهاز، استيراد، تسجيلُ حدث) ⇢ فشلٌ باسم صاحبه. رفضٌ من حساب العضو عند المنصّة (`memberSide`) يُسجَّل
 * ولا يُعدّ عطلاً عندنا — سببُه `method` ولا إشعارَ له هنا: نصُّ «الطريقة» عن الدخول بجوجل لا يناسبه.
 */
export function linkFailureOfAlert(a: LinkAlert, note?: string): LinkFailInput {
  return {
    platform: /^[a-z0-9_]{2,16}$/.test(a.what) ? a.what : "home",
    kind: "server",
    stage: word(a.code) ?? "-",
    reason: memberSide(a) ? "method" : "ours",
    detail: note && /^[\w.-]{1,40}$/.test(note) ? note : null,
    ms: null,
  };
}

/**
 * أيُّ إشعارٍ يصل العضوَ بعد هذه المحاولة — أو `null`. مرّةً لكلِّ نوعٍ في الحالة الواحدة، و«نعمل على حلّها» لا يتكرّر ولا يُتبع بـ«انتظر».
 */
export function noticeFor(f: LinkFailInput, rec: Pick<LinkFailRecord, "attempts" | "notice" | "status">): LinkFailNotice | null {
  if (rec.status === "fixed" || rec.status === "dismissed") return null;
  if (rec.notice === "ours") return null;
  /* موضعُ توقّفٍ لم يُحفظ ليس فشلَ ربطٍ يراه العضو: الربطُ نفسُه سليم — يُسجَّل للإدارة ولا يُبلغ */
  if (f.kind === "server" && (f.stage === "position" || f.stage === "resume")) return null;
  if (f.reason === "ours") {
    /* عطلُ الخادم والمزامنةُ الخلفيّة بعد فشلين: انقطاعٌ عابرٌ (قاعدةٌ أو Trakt لدقيقة) كان سيرسل «رصدنا مشكلة» لكلِّ من صادفه ويقلب
       حالاتِهم «نعمل على حلّها» دفعةً واحدة (المراجعةُ المستقلّة) */
    if ((f.kind === "server" || f.kind === "auto") && rec.attempts < 2) return null;
    return "ours";
  }
  if (f.reason === "method") return f.kind === "server" || rec.notice === "method" ? null : "method";
  /* «انتظر بعد الدخول» لمن كان يربط لأوّل مرّة؛ إعادةُ الدخول وتغييرُ الملف لحسابٍ مربوطٍ أصلاً لا تُشعَر */
  if (f.detail === "relogin" || f.detail === "profile") return null;
  return rec.notice ? null : "wait";
}

/** المزامنةُ بيد العضو: الربطُ والمزامنةُ اليدويّة والاستيراد */
export const byHand = (k: LinkFailKind): boolean => k === "link" || k === "manual" || k === "import";

/* ——— النصوص ——— */

/** الاسمُ الذي يراه العضو: «شاهد» بالعربيّة، والبقيّةُ بأسماء علاماتها */
export function memberName(platform: string, lang: "ar" | "en"): string {
  if (platform === "shahid") return lang === "ar" ? "شاهد" : "Shahid";
  if (platform === "file") return lang === "ar" ? "الملف" : "the file";
  if (platform === "home") return lang === "ar" ? "سيرفر البيت" : "your home server";
  return linkTargetName(platform);
}

/** نصُّ إشعار العضو — فصحى بسيطة؛ ويفتح صفحةَ «الربط» */
export function noticeText(notice: LinkFailNotice, platform: string, lang: "ar" | "en"): { title: string; body: string; url: string } {
  const n = memberName(platform, lang);
  const ar = lang === "ar";
  /* الملفُّ يُستورد لا يُربط */
  const verbAr = platform === "file" ? "استيراد" : "ربط";
  const verbEn = platform === "file" ? "importing" : "linking";
  switch (notice) {
    case "wait":
      return ar
        ? { title: `لم يكتمل ${verbAr} ${n}`, body: `أُغلقت صفحة الربط قبل اكتمال الربط. أعد المحاولة، وبعد تسجيل الدخول انتظر بضع ثوانٍ حتى تعود صفحة ${n} تلقائيًا.`, url: "/links" }
        : { title: `${n} linking didn't finish`, body: `The linking page was closed before linking finished. Try again, and after signing in wait a few seconds until the ${n} page comes back on its own.`, url: "/links" };
    case "method":
      return ar
        ? { title: `ربط ${n} يحتاج البريد الإلكتروني وكلمة المرور`, body: "الدخول عبر Google أو Apple أو Facebook لا يعمل داخل التطبيق. سجّل الدخول ببريدك الإلكتروني وكلمة المرور.", url: "/links" }
        : { title: `${n} linking needs your email and password`, body: "Signing in with Google, Apple or Facebook doesn't work inside the app. Sign in with your email and password.", url: "/links" };
    case "ours":
      return ar
        ? { title: `رصدنا مشكلة في ${verbAr} ${n}`, body: "المشكلة من جهتنا لا من جهتك، ونعمل على حلّها. سنُبلغك فور حلّها.", url: "/links" }
        : { title: `We spotted a problem ${verbEn} ${n}`, body: "The problem is on our side, not yours, and we're working on it. We'll let you know as soon as it's fixed.", url: "/links" };
    case "fixed":
      return ar
        ? { title: `حُلّت مشكلة ${verbAr} ${n}`, body: platform === "file" ? "يمكنك الآن الاستيراد من جديد. شكرًا لصبرك." : "يمكنك الآن الربط من جديد. شكرًا لصبرك.", url: "/links" }
        : { title: platform === "file" ? "File import is fixed" : `${n} linking is fixed`, body: "You can try again now. Thanks for your patience.", url: "/links" };
  }
}

/* ——— ما تكتبه صفحةُ الإدارة ——— */

const STAGES: Record<string, string> = {
  start: "صفحة المنصة قبل الدخول",
  signin: "صفحة تسجيل الدخول",
  "amazon.signin": "أمازون: تسجيل الدخول",
  "amazon.mfa": "أمازون: رمز التحقق",
  "amazon.verify": "أمازون: التحقق الأمني",
  "amazon.auth": "أمازون: خطوة دخول أخرى",
  "amazon.off": "أمازون: صفحة المتجر بعد الدخول",
  "amazon.other": "أمازون: صفحة أخرى (مساعدة أو إعدادات)",
  gate: "اختيار الملف الشخصي",
  social: "الدخول بجوجل أو أبل أو فيسبوك",
  reading: "قراءة السجل",
  page: "تحميل الصفحة",
  login: "تسجيل الدخول",
  "-": "غير معروفة",
};
export const stageLabel = (s: string): string => STAGES[s] ?? s;

export const reasonLabel = (r: string, kind: string): string =>
  r === "closed" ? "أُغلقت النافذة قبل أن يكتمل" : r === "method" ? (kind === "server" ? "رفضته المنصة لسبب في حساب العضو" : "طريقة دخول لا تعمل في التطبيق") : kind === "auto" ? "عطل في المزامنة التلقائية" : "عطل عندنا أو عند المنصة";

/** من أين فُتحت نافذةُ الدخول */
export const fromLabel = (d: string | null): string | null => (d === "link" ? "ربط أول" : d === "relogin" ? "إعادة دخول" : d === "profile" ? "تغيير الملف الشخصي" : d);

export const kindLabel = (k: string): string =>
  ({ link: "نافذة الربط", manual: "مزامنة يدوية", auto: "مزامنة تلقائية", import: "استيراد", server: "خطوة في الخادم" })[k] ?? k;

export const statusLabel = (s: string): string => ({ open: "مفتوحة", working: "نعمل على حلها", fixed: "حُلّت", dismissed: "ليست عطلًا" })[s] ?? s;

/** سطرُ «ما وصله» في البطاقة */
export function noticeLine(notice: string | null, platform: string, status: string, kind: string): string {
  if (notice === "wait" || notice === "method" || notice === "ours" || notice === "fixed") return `وصله: «${noticeText(notice, platform, "ar").title}»`;
  if (status === "dismissed") return "لم يُرسل له شيء";
  if (kind === "auto" || kind === "server") return "لم يُرسل له شيء بعد: يُبلغ إن تكرر الفشل";
  return "لم يُرسل له شيء";
}

/** مدّةٌ مقروءة: «٥١ ث» · «٤ د ٣٣ ث» */
export function durationLabel(ms: number | null): string | null {
  if (ms === null || !Number.isFinite(ms)) return null;
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s} ث`;
  const m = Math.floor(s / 60);
  return s % 60 ? `${m} د ${s % 60} ث` : `${m} د`;
}
