import * as SecureStore from "expo-secure-store";
import { AppState } from "react-native";
import { CONFIG } from "./config";
import { flag } from "./flags";

/**
 * ====== الجلسةُ المملوكة — التطبيقُ يجدّد رمزَه بنفسه (Phase 11-K · K4b) ======
 *
 * **لماذا**: الرمزُ كان يُستعار من الـWebView عبر جسر (`session.ts`)، والجسرُ لا يُجاب والشاشاتُ الأصليّةُ
 * فوقه — `react-native-screens` ينزع الويب من العرض (D-1144)، فصفرُ رموزٍ على جهاز خالد يوماً كاملاً،
 * ولا إسعافَ للجسر يصلح (D-1146 نُقض، D-1147 يُصيب أحياناً). هنا يملك التطبيقُ **جلسةً ثانيةً للمستخدم
 * نفسِه** يسكّها الخادمُ مرّةً (`/api/v1/session/mint`) من أوّل رمزٍ يصل عبر الجسر، ثمّ يجدّدها بنفسه.
 *
 * 🔑 **عائلتان من رموز التجديد لا تلتقيان**: جلسةُ الويب في كوكيها، وهذه في SecureStore — كلٌّ يدوّر
 * رمزَه وحدَه، **فعطلُ ٧ سبتمبر** (عميلان يدوّران رمزاً واحداً — `refresh_token_already_used`، D-932)
 * **لا يعود بالتصميم**. والتجديدُ `fetch` خامٌّ إلى `/auth/v1/token` لا عميلُ supabase-js: عميلُ `auth.tsx`
 * مضبوطٌ ألّا يحفظ ولا يجدّد (D-922)، وعميلٌ ثانٍ مخزَّنٌ في الذاكرة هو ما نتجنّبه.
 *
 * 🔒 **ما يُحفظ**: رمزُ التجديد ومعرّفُ صاحبه، في SecureStore (مشفَّرٌ بمفتاح الجهاز). 🆕 A-69 (أحمد ١٩ نوفمبر «١ أ»):
 * **ورمزُ الوصول وموعدُه أيضاً، في مفتاحٍ مستقلّ** — كان في الذاكرة وحدَها (B1 §٢.٢-ب) فكان كلُّ إقلاعٍ ينتظر تجديداً؛ ما في
 * الحفظ أقوى منه أصلاً (رمزُ التجديد)، وفيه البريدُ والاسمُ والصورةُ كما في الويب. **ولا يُرسل أيٌّ منهما في علامة أداءٍ أو `console`.**
 *
 * 🔑 **الخروج**: الويبُ يخرج بـ`signOut()` الافتراضيّ = `global` ⇒ Supabase يُبطل هذه الجلسةَ أيضاً ⇒ أوّلُ
 * تجديدٍ يُرفض فتُمسح هنا. و`session:clear` من الصفحة يمسحها فوراً (`session.signOut`). **ولا نداءَ خروجٍ
 * من هنا أبداً** — مسحٌ محلّيٌّ فقط، فلا يُخرج التطبيقُ أحداً من الويب بخطأٍ منه.
 *
 * ⚖️ **خلف مفتاح `k4`** (`/api/v1/app/flags`): مطفأٌ ⇒ هذا الملفُّ لا يفعل شيئاً والجسرُ كما كان حرفيّاً.
 */

const KEY = "loopz.own.v1";
/**
 * 🆕 A-69 (المدقّق ١٩ نوفمبر، أحمد «١ أ») — **رمزُ الوصول يُحفظ أيضاً، في مفتاحٍ مستقلّ**: كان في الذاكرة وحدَها، فكلُّ إقلاعٍ
 * باردٍ ينتظر رحلةَ تجديدٍ كاملةً قبل أوّل طلب (`token.wait src=own ready=0`: p95 أندرويد ١٫٩ ⇐ ٣٫١ث وآيفون ١٫٥ ⇐ ٢٫٩ث في
 * أسبوع ١٢–١٩ نوفمبر، وهو ما رفع `boot.fresh` و`messages.live` معاً). الآن إقلاعٌ خلال ساعة الرمز يبدأ به فوراً، **والتجديدُ
 * يجري في الخلفيّة مع كلِّ إقلاعٍ كما كان** — فجلسةٌ أُبطلت (خروجٌ من الويب) تُكتشف وتُمسح في الرحلة نفسِها، والطلباتُ في
 * أثنائها تحمل رمزاً كان صالحاً قبل لحظة. ⚖️ **مفتاحٌ مستقلّ لا حقلٌ في `KEY`**: رمزُ الوصول أطول (JWT)، وكتابةٌ رُفضت لطولها
 * لا تُسقط رمزَ التجديد معها. ولا يُعاد رمزٌ لصاحبٍ غير صاحب الجلسة المحفوظة، ولا رمزٌ سقط بـ401 (`dropAccess` يمحوه).
 */
const ACCESS_KEY = "loopz.own.at.v1";
/** قبل انتهاء الرمز بهذا يُعدّ شائخاً (كـ`session.get()`) */
const SKEW_MS = 30_000;
const TIMEOUT_MS = 8_000;
/* 🆕 M4-fix — مهلتا التجديد: الأولى قصيرة (اتّصالٌ عالق بعد الإقلاع)، والثانيةُ على اتّصالٍ جديد — 🆕 T653: عبر خادمنا (`session/renew`) */
const RENEW_FIRST_MS = 3_500;
const RENEW_RETRY_MS = 6_000;
/**
 * 🆕 1.12.7 — **التجديدُ قبل الحاجة لا عندها** (قياسُ TestFlight 1.12.6 على آيفون: `session.renew` و`token.wait` ~٧٠٠ms).
 * كان التجديدُ يقع **في طريق أوّل طلبٍ** بعد أن يشيخ الرمز (آخرُ ثلاثين ثانيةً من ساعته) أو بعد إقلاعٍ بارد أو عودةٍ من خلفيّةٍ
 * طويلة — فكلُّ شاشةٍ تُفتح ساعتَها (اكتشف · الرسائل · النقاش…) تنتظر رحلةَ Supabase كاملةً قبل طلبها الأوّل. الآن يُجدَّد
 * **في الخلفيّة** قبل الانتهاء بخمس دقائق، وفورَ الإقلاع، وفورَ العودة إلى الواجهة — والرمزُ الحاليُّ يُستعمل ما دام صالحاً
 * (`get()` لم يتغيّر)، فلا شاشةَ تنتظر تجديداً ورمزُها صالح. والتجديدُ واحدٌ مشترك (`renewing`) أيّاً كان من بدأه.
 */
const AHEAD_MS = 5 * 60_000;
/** تجديدٌ مسبقٌ فشل بالشبكة والرمزُ ما زال صالحاً ⇒ يُعاد بعد هذا (لا حلقةَ ضيّقة) */
const AHEAD_RETRY_MS = 60_000;
/**
 * 🆕 M-33 (المراقب ١٠ ديسمبر، وافق خالد «نصلحه الآن») — **عمرُ الرمز من الرمز نفسِه لا من ساعة الجوّال**.
 * سجلُّ الإنتاج ٩ ديسمبر ٢١:٠٦–٢١:٠٨ UTC: آيفونٌ واحدٌ بعد أوّل دخولٍ جدّد ١٠٨ مرّاتٍ في دقيقتين وثلث (علاماتُه `src=ahead`، كلُّ
 * تجديدٍ ٢٠٠–٧٠٠ms ثمّ التالي بعد ثانية — حدُّ `scheduleAhead` الأدنى) حتى ردّ الخادمُ 429 فسقطت الجلسةُ وسط الترحيب.
 * الرمزُ يعيش ستَّ ساعات (`token.life` ≈ ٢١٬٦٠٠ث في الليلة نفسِها)، فلا يُجدوَل تجديدٌ بعد ثانيةٍ إلّا إن رأت ساعةُ الجوّال
 * رمزاً جديداً على بُعد أقلَّ من خمس دقائق من انتهائه — أي ساعةٌ متقدّمةٌ نحو ستِّ ساعات. **سببُ تقدّمها لا يُقاس من العلامات**
 * (لا ساعةَ جوّالٍ فيها)، فيُصلَح ما يثبت من الكود ويُقاس الباقي:
 *  - `exp` يُحفظ **بتوقيت الجوّال**: فرقُ `iat` (وقتُ الخادم لحظةَ الإصدار) عن لحظة الاستلام يُطرح منه. فرقٌ دون دقيقتين (زمنُ
 *    الرحلة وانحرافٌ عاديّ) لا يُمسّ — الأجهزةُ السليمة كما كانت حرفاً.
 *  - **حدٌّ أدنى بين التجديدات الناجحة** (دقيقة): أيُّ سببٍ آخر يجعل الرمزَ الجديد «شائخاً» لا يصير حلقة.
 *  - علامةُ `skew` (دقائق، بإشارتها) على التجديد والسكّ حين يتجاوز الفرقُ دقيقتين — فيُرى الجهازُ التالي بالرقم لا بالترجيح.
 */
const SKEW_TRUST_MS = 2 * 60_000;
const RENEW_GAP_MS = 60_000;
let lastAdoptAt = 0;
/** فرقُ ساعة الخادم عن الجوّال (دقائق) في آخر رمزٍ اعتُمد، إن تجاوز `SKEW_TRUST_MS` — للعلامة وحدَها */
let skewMin: number | null = null;
/**
 * 🆕 المهمّة ٦٧٤ (فحصُ السلاسة، ١ ديسمبر) — **نافذةُ الانقطاع: فشلٌ مزدوجٌ لا يُنتظر مرّتين**. القياسُ (٢٢ نوفمبر–١ ديسمبر): التجديدُ
 * الذي يفشل بمحاولتيه (`why=net2`) يأخذ ٩٫٥ث، ويأتي **عناقيد** — ثلاثٌ إلى عشرٌ متتاليةٌ في الدقيقة نفسِها (آيفون ٣٠ نوفمبر
 * ٢٢:٠٦–٢٢:٠٧، أندرويد ٣٠ نوفمبر ٠٣:٠١–٠٣:٠٣)، وكلُّ شاشةٍ تُفتح فيها تنتظر ٩٫٥ث أخرى ثمّ تعود بلا رمزٍ كسابقتها. الآن بعد فشلٍ
 * مزدوج تُردّ طلباتُ الرمز فوراً بلا رمزٍ مدّةَ `DOWN_HOLD_MS` (النتيجةُ نفسُها بلا انتظار: الشاشةُ ترسم محفوظَها أو زرَّ «أعد
 * المحاولة»)، ومحاولةٌ واحدةٌ في الخلفيّة بعدها تُبلغ المشتركين إن نجحت فتلحق حالتي كما تلحق بعد كلِّ تجديد. والمحاولاتُ
 * الخلفيّةُ تتباعد (١٥ث ثمّ ضعفُها حتى دقيقتين) فلا تُعاد رحلةٌ كاملةٌ بلا حدٍّ والشبكةُ غائبة.
 */
const DOWN_HOLD_MS = 15_000;
const HEAL_MAX_MS = 2 * 60_000;
let downUntil = 0;
let healDelay = DOWN_HOLD_MS;
let healTimer: ReturnType<typeof setTimeout> | null = null;
let held = 0;
/** يُفتح بعد فشلٍ **بطيء** وحدَه (المهلتان، ≥ `DOWN_SLOW_MS`): فشلٌ سريعٌ لحظةَ العودة (الراديو يستيقظ) يزول في ثانية — مراجعةُ
 *  الوكيل الثاني: كان سيردّ كلَّ طلبٍ ١٥ث والشبكةُ عادت. والعودةُ إلى الواجهة تُغلقه (`AppState` أدناه) */
const DOWN_SLOW_MS = 5_000;
function noteDown(tookMs: number) {
  if (tookMs < DOWN_SLOW_MS) return;
  downUntil = Date.now() + DOWN_HOLD_MS;
  /* رمزٌ ما زال صالحاً ⇒ مؤقّتُ التجديد المسبق يتولّى الإعادة بتباعده (A-69) — لا محاولةَ ثانيةً بجانبه */
  if (healTimer || (access && exp * 1000 > Date.now())) return;
  healTimer = setTimeout(() => {
    healTimer = null;
    own.warm();
  }, healDelay);
  healDelay = Math.min(HEAL_MAX_MS, healDelay * 2);
}
function noteUp() {
  downUntil = 0;
  healDelay = DOWN_HOLD_MS;
  if (healTimer) clearTimeout(healTimer);
  healTimer = null;
}
/* العودةُ إلى الواجهة شبكةٌ جديدة: لا تُرَدّ طلباتُها بانقطاعٍ قِيس قبلها */
AppState.addEventListener("change", (st) => {
  if (st === "active") downUntil = 0;
});
/** نوعُ فشل المحاولة للقياس — لا يغيّر المسار */
function failKind(e: unknown): string {
  const m = e instanceof Error ? e.message : "";
  if (e instanceof Error && e.name === "AbortError") return "abort";
  if (m === "body" || m === "foreign") return m;
  return "net";
}
/** سكٌّ فشل لا يُعاد قبل هذا — الخادمُ يحدّ بستٍّ في الساعة، والفشلُ غالباً لا يزول في دقيقة */
const MINT_BACKOFF_MS = 10 * 60_000;

type Stored = { rt: string; uid: string };
type Why = string;
type EventName = "session.mint" | "session.renew" | "session.restore";
/** من أين جاء رمزُ السكّ: الجسر · كوكي الويب · 🆕 K6a رمزُ الدخول نفسُه (كان يُوسَم `bridge` فيختلط بالجسر) */
type Src = "bridge" | "cookie" | "login" | "ahead" | "wait";
/**
 * 🩺 A-86 (أحمد ٢٨ نوفمبر «الخيار أ») — **من محا رمزَ الوصول المحفوظ آخرَ مرّة**: `401` ردٌّ رُفض فيه الرمز (`api.ts`) ·
 * `web` فكُّ طبقة الويب (`WebLayer`) · `out` خروجٌ أو تبدّلُ مستخدمٍ أو جلسةٌ رُفضت (`own.clear`).
 */
export type ClearWhy = "401" | "web" | "out";
type EventExtra = {
  result: "ok" | "none";
  why?: Why;
  src?: Src | ClearWhy;
  ago?: number;
  /** 🆕 المهمّة ٦٧٤ — زمنُ كلِّ محاولةٍ في التجديد ونوعُ فشلها (`abort` مهلة · `net` شبكة · `body` جسمٌ لم يكتمل · `foreign` ردٌّ من وسيط) */
  ms1?: number;
  e1?: string;
  ms2?: number;
  e2?: string;
  /** 🆕 المهمّة ٦٧٤ — كم نداءً لـ`ensure` رُدّ فوراً في نافذة الانقطاع منذ آخر تجديد (طلبُ رمزٍ واحدٌ قد يعدّ اثنين: R53 يسأل مرّتين) */
  hold?: number;
  /** 🆕 M-33 — ساعةُ الخادم ناقصاً ساعةَ الجوّال بالدقائق (سالبٌ = الجوّالُ متقدّم)، حين يتجاوز الفرقُ دقيقتين */
  skew?: number;
};

let access: string | null = null;
let exp = 0; // ثوانٍ منذ الحقبة
/** `undefined` = لم يُقرأ بعد؛ `null` = لا جلسة */
let stored: Stored | null | undefined;
let renewing: Promise<string | null> | null = null;
let minting: Promise<void> | null = null;
let mintFailedAt = 0;
let aheadTimer: ReturnType<typeof setTimeout> | null = null;
/** A-69 — الرمزُ الذي أُعيد من الحفظ (يُوسم به `token.wait src=disk`)، و«أوّلُ تسخينٍ في التشغيلة» يجدّد ولو كان الرمزُ صالحاً */
let restoredToken: string | null = null;
let bootRenewDone = false;
/** A-69 — الإعادةُ للرمز الأوّل في التشغيلة وحدَه: تُحسم مرّةً، وأيُّ رمزٍ يُعتمد أو يُرمى أو يُمسح بعدها يحسمها أيضاً —
 *  فلا يُقرأ من الحفظ رمزٌ رُفض للتوّ قبل أن يصل محوُه (مراجعةٌ مستقلّة ١٩ نوفمبر) */
let restoreTried = false;
/** A-69 — جيلُ الجلسة: يزيد مع كلِّ `clear()`، فتجديدٌ بدأ قبل الخروج ثمّ نجح بعده لا يعيد رموزَ الخارج (إلى الذاكرة ولا إلى الحفظ) */
let generation = 0;
/** A-69 — كم مرّةً فشل تجديدُ الإقلاع بالشبكة والرمزُ المُعاد صالح: المحاولةُ التالية تتباعد (دقيقة · ٢ · ٤ … حتى ١٠) */
let bootFails = 0;

const changeListeners = new Set<() => void>();
const eventListeners = new Set<(name: EventName, ms: number, extra: EventExtra) => void>();

function report(name: EventName, t0: number, extra: EventExtra) {
  if (name === "session.renew" && held > 0) {
    extra = { ...extra, hold: held };
    held = 0;
  }
  if ((name === "session.renew" || name === "session.mint") && extra.result === "ok" && skewMin !== null) extra = { ...extra, skew: skewMin };
  for (const l of eventListeners) l(name, Date.now() - t0, extra);
}
function changed() {
  for (const l of changeListeners) l();
}

/**
 * 🔴 دخولٌ وهميٌّ على الآيفون (تسجيلُ أحمد ٢٨ أكتوبر: شاشةُ الدخول وهو داخل، وإعادةُ الفتح تُصلحها) — **فشلُ القراءة ليس
 * «لا جلسة»**. iOS يوقظ التطبيقَ في الخلفيّة (تحديثُ الودجت · إشعارٌ) والجهازُ مقفل، وخزنةُ المفاتيح مغلقةٌ حتى يُفتح:
 * القراءةُ ترمي أو ترجع فارغة، وكانت النتيجةُ تُحفظ للتشغيلة كلِّها فيُحكم على صاحب الحساب بأنّه زائر. الآن لا يُحفظ
 * فشلٌ، ولا فراغٌ قُرئ في الخلفيّة — تُعاد القراءةُ في النداء التالي، والعودةُ إلى الواجهة تُبلغ المشتركين (أدناه).
 */
function readStored(): Stored | null {
  if (stored !== undefined) return stored;
  let got: Stored | null;
  try {
    const raw = SecureStore.getItem(KEY);
    const p = raw ? (JSON.parse(raw) as Partial<Stored> | null) : null;
    got = p && typeof p.rt === "string" && p.rt && typeof p.uid === "string" && p.uid ? { rt: p.rt, uid: p.uid } : null;
  } catch {
    return null;
  }
  if (got || AppState.currentState !== "background") stored = got;
  return got;
}

/** A-69 — حفظُ رمز الوصول وموعده، **ومحوُهما كتابةُ فراغٍ متزامنة لا حذفٌ مؤجَّل**: حذفٌ لم يُنفَّذ بعدُ والتطبيقُ أُغلق عقب الخروج
 *  كان سيترك رمزاً صالحاً يُعاد في الإقلاع التالي، وحذفٌ متأخّرٌ كان قد يمحو رمزاً كُتب بعده. فشلُ الكتابة لا يمسّ شيئاً.
 *  🩺 A-86 — **المحوُ يكتب سببَه ووقتَه بدل الفراغ** (`{c, t}` بلا رمز): الإعادةُ نجحت ٧٪ فقط على الآيفون، و٥٩٪ «لا رمز» والجلسةُ
 *  محفوظة — ولا يُعرف أكان الفراغُ مكتوباً (ومن كتبه) أم المفتاحُ مفقوداً أصلاً. النسخُ الأقدم تقرأ هذا الشكلَ «لا رمز» كما كانت */
function writeAccess(a: string | null, e = 0, c: ClearWhy = "out") {
  try {
    SecureStore.setItem(ACCESS_KEY, a ? JSON.stringify({ a, e }) : JSON.stringify({ c, t: Date.now() }));
  } catch {
    /* لا شيء */
  }
}

/**
 * A-69 — رمزٌ محفوظٌ ما زال صالحاً لصاحب الجلسة المحفوظة ⇒ يُعاد إلى الذاكرة، **في الواجهة وحدَها**: إقلاعٌ في الخلفيّة (ودجت ·
 * ردٌّ من الإشعار) لا يجري فيه تجديدُ الإقلاع الذي يكشف جلسةً أُبطلت، فيبقى على طريقه القديم (تجديدٌ قبل الطلب).
 * والمحاولةُ تُحسم مرّةً — إلّا قراءةً في الخلفيّة لم تجد شيئاً (الخزنةُ قد تكون مقفلة)، كقاعدة `readStored`.
 */
function restoreAccess() {
  if (access || restoreTried || AppState.currentState === "background") return;
  const s = readStored();
  if (!s) {
    restoreTried = true;
    report("session.restore", Date.now(), { result: "none", why: "nosession" });
    return;
  }
  restoreTried = true;
  const t0 = Date.now();
  let why = "read";
  /* 🩺 A-86 — «لا رمز» صار أربعة: `missing` المفتاحُ غيرُ موجود · `empty` فراغٌ كتبته نسخةٌ أقدم · `cleared` محوٌ بسببه (`src`) ومنذ كم
     ثانية (`ago`) · `shape` نصٌّ لا يُقرأ. و`read` القراءةُ نفسُها رمت. لا شيءَ من الرمز في العلامة */
  let extra: { src?: ClearWhy; ago?: number } = {};
  let raw: string | null;
  try {
    raw = SecureStore.getItem(ACCESS_KEY);
  } catch {
    report("session.restore", t0, { result: "none", why: "read" });
    return;
  }
  try {
    const p = raw ? (JSON.parse(raw) as { a?: unknown; e?: unknown; c?: unknown; t?: unknown } | null) : null;
    if (raw === null) why = "missing";
    else if (raw === "") why = "empty";
    else if (p && (p.c === "401" || p.c === "web" || p.c === "out")) {
      why = "cleared";
      extra = { src: p.c, ...(typeof p.t === "number" ? { ago: Math.max(0, Math.round((Date.now() - p.t) / 1000)) } : {}) };
    } else if (!p || typeof p.a !== "string" || typeof p.e !== "number") why = "shape";
    else if (p.e * 1000 - Date.now() < SKEW_MS) why = "expired";
    else if (subOf(p.a) !== s.uid) why = "owner";
    else {
      access = p.a;
      exp = p.e;
      restoredToken = p.a;
      /* تجديدٌ مسبقٌ قبل انتهائه كما يُجدوَل لأيِّ رمزٍ جديد — تجديدُ الإقلاع يعيد جدولته إن نجح */
      scheduleAhead(exp * 1000 - AHEAD_MS - Date.now());
      report("session.restore", t0, { result: "ok" });
      return;
    }
  } catch {
    why = "shape";
  }
  report("session.restore", t0, { result: "none", why, ...extra });
}

function writeStored(s: Stored | null) {
  stored = s;
  try {
    /* A-69 — المسحُ كتابةُ فراغٍ متزامنة: حذفٌ مؤجَّلٌ لم يُنفَّذ قبل إغلاق التطبيق كان يُبقي الجلسةَ بعد الخروج */
    SecureStore.setItem(KEY, s ? JSON.stringify(s) : "");
  } catch {
    /* المخزنُ تعذّر: الجلسةُ تعيش في الذاكرة حتى الإغلاق، ثمّ يُسكّ غيرُها — لا أسوأ من اليوم */
  }
}

/**
 * صاحبُ الرمز (`sub`) — فكٌّ محلّيٌّ للمقارنة وحدَها، لا تحقّق (التحقّقُ عند الخادم). **بفكِّ base64 مكتوبٍ هنا**
 * لا `atob`: وجودُه في Hermes غيرُ مضمونٍ على كلِّ إصدار، وغيابُه كان سيُطفئ السكَّ بصمت. الحمولةُ تُقرأ بايتاتٍ
 * (الأسماءُ العربيّة في `user_metadata` تفسد نصَّها لا بنيتَها — بايتاتُ UTF-8 المتعدّدة ≥0x80 فلا تكون علامةَ
 * تنصيصٍ ولا شرطةً مائلة)، و`sub` معرّفٌ لاتينيّ.
 */
const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
function b64urlToLatin1(s: string): string | null {
  let out = "";
  let buf = 0;
  let bits = 0;
  for (const ch of s) {
    const v = B64.indexOf(ch);
    if (v < 0) return null;
    buf = (buf << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out += String.fromCharCode((buf >> bits) & 0xff);
    }
  }
  return out;
}
function claimsOf(jwt: string): { sub?: unknown; iat?: unknown } | null {
  try {
    const parts = jwt.split(".");
    if (parts.length !== 3) return null;
    const json = b64urlToLatin1(parts[1]);
    if (!json) return null;
    const c = JSON.parse(json) as { sub?: unknown; iat?: unknown } | null;
    return c && typeof c === "object" ? c : null;
  } catch {
    return null;
  }
}
export function subOf(jwt: string): string | null {
  const sub = claimsOf(jwt)?.sub;
  return typeof sub === "string" && sub ? sub : null;
}
/**
 * M-33 — موعدُ الانتهاء بتوقيت الجوّال: `e` من الخادم ناقصاً فرقَ ساعته عن الجوّال (من `iat` لحظةَ الاستلام). بلا `iat` مقروء
 * أو بفرقٍ دون `SKEW_TRUST_MS` ⇒ `e` كما هو.
 */
function localExp(a: string, e: number, at: number): number {
  const iat = claimsOf(a)?.iat;
  skewMin = null;
  if (typeof iat !== "number" || !Number.isFinite(iat)) return e;
  const off = iat * 1000 - at;
  if (Math.abs(off) < SKEW_TRUST_MS) return e;
  skewMin = Math.round(off / 60_000);
  return Math.round(e - off / 1000);
}

async function post(url: string, headers: Record<string, string>, body?: unknown, timeoutMs = TIMEOUT_MS): Promise<{ status: number; json: unknown }> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { Accept: "application/json", ...(body !== undefined ? { "Content-Type": "application/json" } : {}), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: ctl.signal,
    });
    const json = await res.json().catch(() => null);
    /* 🆕 R53 — **ردٌّ ناجحٌ جسمُه لم يكتمل = شبكةٌ علقت، لا جلسةٌ فاسدة**: علامةُ جوال أحمد ٢١ أكتوبر `session.renew=9518 why=h200` —
       الرأسُ وصل ٢٠٠ والجسمُ قطعته المهلة، فكان يُعدّ «لا رمز» ويذهب للجسر. الآن يُرمى كخطأ شبكة فتأخذه المحاولةُ الثانية */
    if (json === null && res.status >= 200 && res.status < 300) throw new Error("body");
    return { status: res.status, json };
  } finally {
    clearTimeout(t);
  }
}

function adoptTokens(a: string, e: number, rt: string, uid: string) {
  /* 🆕 المهمّة ٦٧٤ — رمزٌ وصل (تجديدٌ أو سكّ) ⇒ لا انقطاع */
  noteUp();
  restoreTried = true;
  access = a;
  lastAdoptAt = Date.now();
  /* M-33 — يُحفظ بتوقيت الجوّال أيضاً: الإعادةُ من الحفظ تقارن بساعة الجوّال نفسِها */
  exp = localExp(a, e, lastAdoptAt);
  writeStored({ rt, uid });
  writeAccess(a, exp);
  scheduleAhead(Math.max(RENEW_GAP_MS, exp * 1000 - AHEAD_MS - Date.now()));
  changed();
}

/** موعدُ التجديد المسبق التالي — مؤقّتٌ واحدٌ في كلِّ لحظة. iOS يجمّد المؤقّتاتِ في الخلفيّة، والعودةُ تتولّاها `AppState` أدناه */
function scheduleAhead(inMs: number) {
  if (aheadTimer) clearTimeout(aheadTimer);
  aheadTimer = setTimeout(() => {
    aheadTimer = null;
    own.warm();
  }, Math.max(1_000, inMs));
}
function cancelAhead() {
  if (aheadTimer) clearTimeout(aheadTimer);
  aheadTimer = null;
}

/** 🆕 مراجعةُ T653 — ردُّ خطأٍ من Supabase نفسِها (رمزُ خطئها في الجسم)، لا صفحةٌ من وسيطٍ في الطريق */
function supabaseShaped(json: unknown): boolean {
  const j = json as { error_code?: unknown; error?: unknown } | null;
  return !!j && typeof j === "object" && (typeof j.error_code === "string" || typeof j.error === "string");
}

/** التجديدُ بنفسه — رمزٌ رُفض (4xx) يعني جلسةً انتهت (خروجٌ من الويب، إيقاف…) ⇒ تُمسح، والجسرُ يعود */
async function renew(s: Stored, src: "ahead" | "wait"): Promise<string | null> {
  const t0 = Date.now();
  const gen = generation;
  /* 🔴 M4-fix — **محاولةٌ قصيرةٌ ثمّ ثانيةٌ على اتّصالٍ جديد، لا انتظارُ ثماني ثوانٍ** (تسجيلُ أحمد ٢٨ سبتمبر: التطبيقُ
     مغلق ⇐ رسالةٌ من الويب ⇐ الفتح: لا شارةَ على الظرف، و«الرسائل» تدور ستَّ ثوانٍ). العلاماتُ من جوال خالد في تلك
     الدقائق: التجديدُ الأوّلُ بعد الإقلاع إمّا ٣٠٠–١١٠٠ms **أو يعلق حتى المهلة** (`8011 why=net` ثلاثَ مرّات، و`7932`
     مرّةً نجحت على حافّتها) — اتّصالٌ أوّلُ عالق لا خادمٌ بطيء. فالمهلةُ الأولى ٣٫٥ث ثمّ محاولةٌ ثانية (٦ث): أسوأُ
     الحالات ~٩٫٥ث بدل ١٦ث (٨ للتجديد ثمّ ٨ للجسر)، والمعتادُ بعد التعليق ~٤ث بدل ٨. **وإعادةُ رمز التجديد نفسِه آمنة**:
     إن كانت الأولى وصلت ودوّرته فـSupabase يقبل القديمَ في نافذة إعادة الاستعمال (عشرُ ثوانٍ افتراضاً) ويعيد الجلسةَ نفسَها. */
  let retried = false;
  /* 🆕 T653 — **والثانيةُ عبر خادمنا لا إلى Supabase مرّةً أخرى** (جوال خالد ٣٠ نوفمبر: تسعُ محاولاتٍ مباشرةٍ بالمهلة ولا طلبَ
     منها في سجلّ Supabase، وطلباتُه إلى `loopztv.com` تصل في الثواني نفسِها): الشبكةُ التي لا تصل `supabase.co` لا تصله في
     المحاولة الثانية أيضاً. `session/renew` يطلب التجديدَ نفسَه من الخادم ويعيد الحقولَ نفسَها، **والرفضُ عنده رفضُ Supabase
     نفسُه** (4xx ⇒ يُمسح الرمزُ كالمعتاد) والعطلُ عطل (5xx ⇒ يبقى). `via` في القياس: `api` حين نجح الخادمُ بعد فشل المباشر */
  let via: "direct" | "api" = "direct";
  const legs: Pick<EventExtra, "ms1" | "e1" | "ms2" | "e2"> = {};
  try {
    const direct = (ms: number) =>
      post(`${CONFIG.supabaseUrl}/auth/v1/token?grant_type=refresh_token`, { apikey: CONFIG.supabasePublishableKey }, { refresh_token: s.rt }, ms);
    const proxied = async (ms: number) => {
      const r = await post(`${CONFIG.apiBase}/api/v1/session/renew`, { "X-Loopz-App": "1" }, { refresh_token: s.rt }, ms);
      const e = r.json as { data?: { access_token?: unknown; refresh_token?: unknown; expires_at?: unknown; user_id?: unknown }; error?: { code?: unknown } } | null;
      const d = e?.data;
      if (d) return { status: r.status, json: { access_token: d.access_token, refresh_token: d.refresh_token, expires_at: d.expires_at, user: { id: d.user_id } } };
      /* 🔴 **لا يُمسح الرمزُ إلا برفضٍ قاله خادمُنا بلسانه**: صفحةُ تحدٍّ من جدار الحماية أو 4xx بلا غلافنا ليست رفضاً من Supabase —
         تُعدّ عطلاً فيبقى الرمز (خلطُهما يُخرج عضواً بعطل شبكة) */
      const code = e?.error?.code;
      const rejected = r.status === 401 || r.status === 422 ? code === "unauthenticated" || code === "invalid_input" : false;
      return { status: rejected || r.status === 429 || r.status >= 500 ? r.status : 503, json: { error_code: rejected ? "api.rejected" : `api.h${r.status}` } };
    };
    let r: Awaited<ReturnType<typeof direct>>;
    /* 🆕 المهمّة ٦٧٤ — زمنُ كلِّ محاولةٍ ونوعُ فشلها في العلامة: أين تذهب الـ٩٫٥ث يُقرأ لا يُخمَّن */
    let t1 = Date.now();
    try {
      r = await direct(RENEW_FIRST_MS);
      /* 🆕 مراجعةُ T653 — **4xx بلا لسان Supabase ليس رفضاً**: صفحةُ حجبٍ من مزوّد الشبكة أو مرشِّحٍ (وهو السببُ المقيس: شبكةٌ لا تصل
         `supabase.co`) كانت تُعدّ رفضاً فيُمسح الرمز. الآن لا يُمسح إلّا بردٍّ يحمل رمزَ خطئها، وما سواه يذهب إلى خادمنا */
      if (r.status >= 400 && r.status < 500 && r.status !== 429 && !supabaseShaped(r.json)) throw new Error("foreign");
    } catch (e) {
      legs.ms1 = Date.now() - t1;
      legs.e1 = failKind(e);
      retried = true;
      via = "api";
      t1 = Date.now();
      try {
        r = await proxied(RENEW_RETRY_MS);
      } catch (e2) {
        legs.ms2 = Date.now() - t1;
        legs.e2 = failKind(e2);
        throw e2;
      }
      legs.ms2 = Date.now() - t1;
    }
    const j = r.json as { access_token?: unknown; refresh_token?: unknown; expires_at?: unknown; user?: { id?: unknown }; error_code?: unknown } | null;
    if (r.status >= 200 && r.status < 300 && j && typeof j.access_token === "string" && typeof j.refresh_token === "string" && typeof j.expires_at === "number") {
      /* A-69 — خرج صاحبُها والتجديدُ في الطريق: لا تعود رموزُه (أصبح الإقلاعُ يجدّد كلَّ مرّة فاتّسعت النافذة) */
      if (gen !== generation) {
        report("session.renew", t0, { result: "none", why: "gone", src });
        return null;
      }
      if (j.user?.id !== s.uid) {
        own.clear();
        report("session.renew", t0, { result: "none", why: "user", src });
        return null;
      }
      adoptTokens(j.access_token, j.expires_at, j.refresh_token, s.uid);
      report("session.renew", t0, via === "api" ? { result: "ok", why: "api", src, ...legs } : { result: "ok", src });
      return j.access_token;
    }
    if (r.status >= 400 && r.status < 500 && r.status !== 429) {
      if (gen === generation) own.clear();
      report("session.renew", t0, { result: "none", why: typeof j?.error_code === "string" ? j.error_code.slice(0, 16) : `h${r.status}`, src });
      return null;
    }
    /* 5xx أو 429: الرمزُ ما زال صالحاً على الأرجح — يبقى، والجسرُ يحاول هذه المرّة */
    report("session.renew", t0, { result: "none", why: `h${r.status}`, src });
    return null;
  } catch {
    /* 🆕 المهمّة ٦٧٤ — فشلٌ مزدوج ⇒ نافذةُ الانقطاع (أعلاه) */
    if (retried) noteDown(Date.now() - t0);
    report("session.renew", t0, { result: "none", why: retried ? "net2" : "net", src, ...legs });
    return null;
  }
}

/**
 * السكُّ من رمزٍ وصل عبر الجسر (`bridgeAccess` + صاحبُه) — **أو من كوكي الويب** حين يكونان `null` (K4b-c):
 * `fetch` هنا يمرّ بمخزن كوكي الـWebView على أندرويد، فيحمل جلسةَ الويب بلا جسر؛ والخادمُ يقرأ منها رمزَ الوصول
 * ولا يجدّده. `X-Loopz-App` ترويسةُ هذا الباب الإلزاميّة (حارسُ التزوير عبر المواقع عند الخادم).
 */
async function mint(bridgeAccess: string | null, sub: string | null, from?: "login"): Promise<void> {
  const t0 = Date.now();
  const src: Src = from ?? (bridgeAccess ? "bridge" : "cookie");
  const gen = generation;
  try {
    const r = await post(`${CONFIG.apiBase}/api/v1/session/mint`, bridgeAccess ? { Authorization: `Bearer ${bridgeAccess}` } : { "X-Loopz-App": "1" });
    const d = (r.json as { data?: { access_token?: unknown; refresh_token?: unknown; expires_at?: unknown; user_id?: unknown }; error?: { code?: unknown } } | null) ?? null;
    const m = d?.data;
    const uid = typeof m?.user_id === "string" && m.user_id ? m.user_id : null;
    if (r.status === 200 && m && uid && typeof m.access_token === "string" && typeof m.refresh_token === "string" && typeof m.expires_at === "number" && (sub === null || uid === sub)) {
      /* A-69 — خرج أو تبدّل صاحبُ الجلسة أثناء السكّ: لا تُعتمد رموزٌ لمن غادر، ولا يُعدّ فشلاً يحبس السكَّ التالي */
      if (gen !== generation) {
        report("session.mint", t0, { result: "none", src, why: "gone" });
        return;
      }
      adoptTokens(m.access_token, m.expires_at, m.refresh_token, uid);
      report("session.mint", t0, { result: "ok", src });
      return;
    }
    mintFailedAt = Date.now();
    report("session.mint", t0, { result: "none", src, why: typeof d?.error?.code === "string" ? d.error.code.slice(0, 16) : `h${r.status}` });
  } catch {
    mintFailedAt = Date.now();
    report("session.mint", t0, { result: "none", src, why: "net" });
  }
}

export const own = {
  enabled(): boolean {
    return flag("k4");
  },
  /** 🆕 المهمّة ٧٣٨ — سكٌّ جارٍ الآن (دخولٌ أو تبديلُ حساب)؟ مَن لا يريد أن يبدأ قبل اكتماله ينتظره (`links/syncRun.ts`). لا يرمي */
  settling(): Promise<void> | null {
    return minting ? minting.catch(() => {}) : null;
  },
  /** رمزُ الجلسة المملوكة إن كان صالحاً لثلاثين ثانيةً أخرى */
  get(): string | null {
    if (!own.enabled()) return null;
    if (!access) restoreAccess();
    if (!access) return null;
    /* M-33 — رمزٌ اعتُمد قبل أقلَّ من دقيقةٍ صالحٌ مهما قالت الساعة: الخادمُ أصدره للتوّ */
    if (exp * 1000 - Date.now() < SKEW_MS && Date.now() - lastAdoptAt >= RENEW_GAP_MS) return null;
    return access;
  },
  /** الرمزُ الآن، أو بعد تجديدٍ واحدٍ مشترك إن كان عندنا رمزُ تجديد — وإلّا `null` (فيعمل الجسر) */
  ensure(): Promise<string | null> {
    if (!own.enabled()) return Promise.resolve(null);
    const t = own.get();
    if (t) return Promise.resolve(t);
    const s = readStored();
    if (!s) return Promise.resolve(null);
    /* 🆕 المهمّة ٦٧٤ — في نافذة الانقطاع: لا انتظارَ ٩٫٥ث لنتيجةٍ معروفة (تجديدٌ جارٍ يُنتظر كما كان — قد ينجح) */
    if (!renewing && Date.now() < downUntil) {
      held++;
      return Promise.resolve(null);
    }
    if (!renewing) {
      renewing = renew(s, "wait").finally(() => {
        renewing = null;
      });
    }
    return renewing;
  },
  /**
   * 🆕 1.12.7 — **تجديدٌ في الخلفيّة لا ينتظره أحد**: بلا رمزٍ في الذاكرة (إقلاعٌ بارد) أو برمزٍ يبقى فيه أقلُّ من
   * `AHEAD_MS`. من يطلب الرمزَ في أثنائه: صالحٌ ⇒ يأخذه فوراً (`get`)، وشائخٌ ⇒ ينضمّ إلى التجديد نفسِه (`ensure`).
   * لا شيءَ في الخلفيّة الحقيقيّة (لا شاشةَ تنتظر، ورحلةٌ قد تُقطع)، ولا شيءَ والمفتاحُ مطفأ أو بلا جلسةٍ محفوظة.
   */
  warm() {
    if (!own.enabled() || renewing || AppState.currentState === "background") return;
    const s = readStored();
    if (!s) return;
    /* A-69 — حتى يُجاب تجديدُ الإقلاع جواباً قاطعاً (نجح، أو رُفض فمُسحت الجلسة) يجدّد كلُّ تسخينٍ ولو أُعيد رمزٌ صالحٌ من الحفظ:
       هو ما يكشف جلسةً أُبطلت أثناء الغياب. فشلُ شبكةٍ لا يُعدّ جواباً — المحاولةُ بعد دقيقةٍ تجدّد فعلاً لا تعود فارغة */
    if (bootRenewDone && access && exp * 1000 - Date.now() > AHEAD_MS) return;
    /* M-33 — تجديدٌ نجح قبل أقلَّ من دقيقة ⇒ لا تجديدَ مسبقٌ آخر (لا حلقةَ أيّاً كان السبب) */
    if (bootRenewDone && access && Date.now() - lastAdoptAt < RENEW_GAP_MS) return;
    const p = renew(s, "ahead");
    renewing = p.finally(() => {
      renewing = null;
    });
    void p.then((t) => {
      if (t || !readStored()) {
        bootRenewDone = true;
        bootFails = 0;
      }
      /* فشلٌ مؤقّت (شبكة · 5xx) ورمزُنا ما زال صالحاً ⇒ محاولةٌ بعد دقيقة؛ رفضٌ مسح الجلسةَ أصلاً فلا شيءَ يُعاد.
         A-69 — وما دام تجديدُ الإقلاع لم يُجب (رمزٌ مُعادٌ يبقى فيه أكثرُ من خمس دقائق) تتباعد المحاولات: بلا شبكةٍ لا تُعاد
         رحلةٌ كاملةٌ كلَّ دقيقةٍ ساعةً كاملة (البطّاريّة · ردودُ 429) */
      if (!t && access && exp * 1000 > Date.now()) scheduleAhead(bootRenewDone ? AHEAD_RETRY_MS : Math.min(10 * 60_000, AHEAD_RETRY_MS * 2 ** bootFails++));
    });
  },
  /**
   * رمزٌ وصل عبر الجسر ⇒ يُسكّ منه جلسةٌ مملوكة (مرّةً — لا شيءَ إن كانت لصاحبه نفسِه). صاحبٌ آخر ⇒ تُمسح
   * القديمةُ أوّلاً: تبدّلُ المستخدم في الويب ينقل التطبيقَ معه ولا يبقي جلسةَ غيره.
   */
  adopt(bridgeAccess: string, from?: "login") {
    if (!own.enabled() || minting) return;
    const sub = subOf(bridgeAccess);
    if (!sub) return;
    const s = readStored();
    if (s && s.uid === sub) return;
    if (s) own.clear();
    if (Date.now() - mintFailedAt < MINT_BACKOFF_MS) return;
    minting = mint(bridgeAccess, sub, from).finally(() => {
      minting = null;
    });
  },
  /**
   * 🆕 K4b-c — **السكُّ من كوكي الويب** لحظةَ تجهز صفحتُه (`web.tsx`): الصفحةُ حُمِّلت للتوّ فالخادمُ جدّد كوكيَها
   * إن لزم، ورمزُ الوصول فيه طازج. مرّةً — لا شيء إن كانت عندنا جلسة، أو في مهلة فشلٍ سابق، أو والمفتاحُ مطفأ.
   */
  mintFromCookie() {
    if (!own.enabled() || minting || readStored()) return;
    if (Date.now() - mintFailedAt < MINT_BACKOFF_MS) return;
    minting = mint(null, null).finally(() => {
      minting = null;
    });
  },
  /**
   * 🆕 D-1152 — **السكُّ من رمز الدخول نفسِه، لحظةَ الدخول** (تسجيلُ ٢٧ سبتمبر: بعد الدخول ~٤٠ ثانيةً بلا بيانات —
   * الشاشاتُ الأصليّةُ فُتحت (D-1151) ولا رمزَ لها: الجلسةُ المملوكةُ لم تُسكّ، والجسرُ لا يُجيب، **وسكٌّ من الكوكي
   * فشل وخالدٌ خارجٌ بعد** فحبس كلَّ سكٍّ عشرَ دقائق). التطبيقُ يملك الرمزَ ساعةَ الدخول (هو من دخل بـGoogle قبل أن
   * يسلّمه للويب) — فيُسكّ منه فوراً، وتُصفَّر مهلةُ فشلٍ سبقت الدخول: فشلٌ وهو خارجٌ لا يعاقبه وهو داخل.
   */
  fresh(access: string) {
    mintFailedAt = 0;
    own.adopt(access, "login");
  },
  /**
   * 🆕 D-1370 (V-D) — **جلسةٌ جديدةٌ للويب تُسكّ من جلسة التطبيق** (عكسُ `mintFromCookie`): صفحةُ ويبٍ فُتحت بعد غيابٍ
   * فوجدت كوكيَها ميتاً والتطبيقُ داخل. الزوجُ يُعاد لمن يسلّمه (`WebLayer` — POST التسليم نفسُه) **ولا يُحفظ هنا ولا يمسّ
   * جلستَنا**: عائلتان لا تلتقيان (D-932). `null` ⇒ لا جلسةَ لنا، أو السكُّ فشل، أو صاحبٌ آخر.
   */
  async webPair(): Promise<{ access: string; refresh: string } | null> {
    const s = readStored();
    const t = await own.ensure();
    if (!s || !t) return null;
    try {
      const r = await post(`${CONFIG.apiBase}/api/v1/session/mint`, { Authorization: `Bearer ${t}` });
      const m = (r.json as { data?: { access_token?: unknown; refresh_token?: unknown; user_id?: unknown } } | null)?.data;
      if (r.status === 200 && m && m.user_id === s.uid && typeof m.access_token === "string" && typeof m.refresh_token === "string") return { access: m.access_token, refresh: m.refresh_token };
    } catch {
      /* شبكة — يُعامَل كفشل */
    }
    return null;
  },
  /** A-69 — هل هذا الرمزُ هو المُعاد من الحفظ عند الإقلاع (لا المجدَّد)؟ لعلامة `token.wait src=disk` وحدها */
  fromDisk(t: string | null): boolean {
    return !!t && t === restoredToken;
  },
  /** 🆕 D-1151 — جلسةٌ مملوكةٌ محفوظةٌ على الجهاز (رمزُ تجديدٍ لم يُرفض بعد) — دليلُ دخولٍ لـ`session.seen()` */
  hasStored(): boolean {
    return readStored() !== null;
  },
  /** `401` من الخادم: رمزُ الوصول وحدَه يسقط؛ رمزُ التجديد يبقى فيُجدَّد في الطلب التالي */
  dropAccess(c: ClearWhy) {
    access = null;
    exp = 0;
    /* A-69 — رمزٌ رفضه الخادم لا يُعاد من الحفظ في الطلب التالي */
    restoredToken = null;
    restoreTried = true;
    writeAccess(null, 0, c);
    cancelAhead();
  },
  /** خروجٌ أو تبدّلُ مستخدمٍ أو جلسةٌ رُفضت — **محلّيٌّ فقط**، بلا نداء خروج */
  clear() {
    const had = !!access || !!readStored();
    access = null;
    exp = 0;
    cancelAhead();
    /* D-1152 — الخروجُ يصفّر مهلةَ الفشل أيضاً: الدخولُ التالي يبدأ نظيفاً */
    mintFailedAt = 0;
    /* 🆕 المهمّة ٦٧٤ — والخروجُ يُنهي نافذةَ الانقطاع: الدخولُ التالي لا يرث ردَّ «لا رمز» */
    noteUp();
    held = 0;
    restoredToken = null;
    restoreTried = true;
    generation++;
    writeStored(null);
    writeAccess(null, 0, "out");
    if (had) changed();
  },
  onChange(l: () => void): () => void {
    changeListeners.add(l);
    return () => changeListeners.delete(l);
  },
  onEvent(l: (name: EventName, ms: number, extra: EventExtra) => void): () => void {
    eventListeners.add(l);
    return () => eventListeners.delete(l);
  },
};

/* 🆕 1.12.7 — **الإقلاعُ والعودةُ يبدآن التجديدَ بأنفسهما**: كان أوّلُ طلبٍ يبدؤه بعد تركيب الشاشة (مئاتُ ms من رسمٍ أوّل
   قبله)، فيُضاف زمنُ التجديد كاملاً إلى أوّل شاشة. الآن يسير مع التركيب لا بعده. بعد دورة الحدث الأولى كي لا يثقل تقييمَ الوحدة. */
setTimeout(() => own.warm(), 0);
AppState.addEventListener("change", (st) => {
  if (st !== "active") return;
  /* الجهازُ فُتح: ما لم يُقرأ في الخلفيّة يُقرأ الآن، ومن وجد جلسةً لم يرها قبلُ يُبلَّغ (الإقلاعُ ينتظرها — `session.seen`) */
  const unknown = stored === undefined;
  if (unknown && readStored()) changed();
  own.warm();
});
