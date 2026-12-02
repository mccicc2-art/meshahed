import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import { AppState } from "react-native";
import { own, type ClearWhy } from "./ownSession";

/**
 * ====== رمزُ الوصول للشاشات الأصليّة — ذاكرةٌ فقط، وطلبٌ بـnonce ======
 * (Phase 11 · B1، D-936 — عقدُ الأمان §٢.٢-ب في `PHASE_11_APP_PERFORMANCE_AND_NATIVE_LIBRARY.md`)
 *
 * 🔑 **الجلسةُ ملكُ الـWebView** (D-922 · D-932): الغلافُ لا يحمل رمزَ
 * تجديدٍ **إطلاقاً**، ولا يُجدّد، ولا ينادي `/token` ولا `/logout`. يحمل
 * **رمزَ الوصول وحدَه** (ساعةً) في متغيّرِ وحدةٍ — **لا SecureStore، لا
 * AsyncStorage، لا `console.*`** — ويطلبه من الصفحة حين يحتاجه، والصفحةُ
 * تجدّده عبر كوكيها إن لزم. **عميلان يدوّران رمزَ تجديدٍ واحداً** هو عطلُ
 * `refresh_token_already_used` الذي أسقط الدخولَ في ٧ سبتمبر — ولن يعود.
 *
 * 🔑 **الطلبُ قبل العطاء، وبـ`nonce`** (المراجع ٩ §٦-ب): جسرُ
 * `react-native-webview` على أندرويد يُحقن في **كلِّ الإطارات**، فرسالةُ
 * `session` قد تأتي من iframe. **و`injectJavaScript` يعمل في الإطار
 * الرئيسيّ وحدَه** — فالحدثُ الذي نحقنه بـ`nonce` عشوائيٍّ (١٦ بايت،
 * `expo-crypto`) لا يراه إلا سياقُ صفحتنا، **ولا يُقبل ردٌّ بلا `nonce`
 * مطابقٍ غيرِ منتهٍ (٣٠ ث) وغيرِ مستعمَل.** والـURL يُفحص أيضاً (`INSIDE`)
 * دفاعاً في عمق، لا دليلاً وحدَه.
 *
 * 🔑 **والمسحُ في ثلاثة مواضع**: رسالةُ `session:clear` من الصفحة (خروجٌ أو
 * تبدّلُ مستخدم) · عنوانُ `/auth/signout` أو `/login` في تاريخ الـWebView
 * (حزامٌ ثانٍ لا يعتمد على JS الصفحة) · **خلفيّةٌ تجاوزت ٥ دقائق** — وعند
 * العودة يُطلب رمزٌ جديد قبل أوّل نداء، لا نداءَ برمزٍ قد يكون شاخ.
 */

/** الرمزُ ولحظةُ انتهائه — الوحدةُ كلُّها تعيش في هذا الإغلاق */
let access: string | null = null;
let exp = 0; // ثوانٍ منذ الحقبة، كما يعيدها Supabase
/** الطلبُ المعلَّق: `nonce` واحدٌ في كلِّ لحظة، ومن ردّ بغيره يُهمل */
let pending: { nonce: string; at: number; resolve: (t: string | null) => void; acked?: boolean } | null = null;
let pendingTimer: ReturnType<typeof setTimeout> | null = null;
/** من يحقن في الصفحة — يسجّله `web.tsx` عند تركيب الـWebView */
let inject: ((js: string) => void) | null = null;
/**
 * D-1075 — **الصفحةُ جاهزةٌ للطلب؟** الإقلاعُ صار إلى الرئيسيّة الأصليّة فوق الـWebView قبل أن
 * تُحمَّل صفحتُها؛ وطلبُ الرمز قبل التحميل كان يُحقن في فراغٍ ويعود `null` بعد ٨ث فيفشل أوّلُ
 * نداء. الآن يصطفّ الطلبُ حتى يبلّغ الغلافُ `onLoadEnd` (أو فشلَ التحميل — فيُصرف بـ`null`
 * كما كان). الجلسةُ ما زالت ملكَ الـWebView؛ ما تغيّر هو التوقيتُ لا المصدر.
 */
let pageReady = false;
let waiters: (() => void)[] = [];
/**
 * D-1075 — **أثرُ جلسةٍ سابقة** (لا رمزٌ ولا سرّ): «١» بعد أوّل رمزٍ مقبول، وتُمحى عند الخروج.
 * بها يقرّر الغلافُ عند الإقلاع أن يرفع الرئيسيّةَ الأصليّةَ فوراً؛ وبدونها (أوّلُ تثبيتٍ أو بعد
 * خروج) يُترك الويبُ يعرض الدخولَ كما كان. الكوكي في مخزن الـWebView لا يراه RN، فهذا بديلُ السؤال.
 */
const SEEN_KEY = "loopz.session.seen";
const listeners = new Set<() => void>();
/**
 * 🆕 D-1128 — **الأثرُ في الذاكرة أيضاً**: `seen()` صار يُقرأ في كلِّ رسمةٍ لـ«من أنا» (`state.tsx`)،
 * وقراءةُ SecureStore نداءٌ أصليٌّ متزامن — فتُقرأ مرّةً وتُحفظ هنا، ويبدّلها الاستلامُ والخروجُ ويُبلغان.
 */
let seenMem: boolean | null = null;
/**
 * 🆕 D-1128 — **عمرُ الرمز لحظةَ استلامه** (ثوانٍ): المسبارُ أثبت `token=0` بعد حفظٍ ناجح بثانيتين،
 * والفرضيّةُ أنّ الصفحةَ تسلّم رمزاً باقيه أقلُّ من ٣٠ث فيُقبل هنا ثمّ يرفضه `has()` فوراً. يُقرأ مرّةً
 * لكلِّ استلام (`takeLife`) ويُرسل علامةَ أداء `token.life` — رقمٌ لا رمز.
 */
let lastLife: number | null = null;

/**
 * 🆕 D-1341 (Phase 11-U · U0) — **«لم يُتمّ الترحيب»: علامةٌ على الجهاز** (لا سرّ — «١» أو لا شيء).
 *
 * قرارُ أحمد ١٧ (بتسجيلٍ تجاوز فيه الترحيبَ بحسابٍ جديد): «الخطوات اجبارية .. محد يقدر يتصفح الا اذا خلصها».
 * بابان في التطبيق: الشريطُ الأصليُّ فوق `/welcome`، والإقلاعُ الذي يرفع الرئيسيّةَ الأصليّةَ لكلِّ جهازٍ رأى
 * جلسة (D-1075) **قبل أيِّ شبكة** — فلا يُسأل الخادمُ ساعتَها، ولا بدّ من شيءٍ محفوظٍ يُقرأ.
 *
 * 🔑 **تُكتب من مصدرين لا يخطئان**: صفحةُ الويب وصلت `/welcome` (الحارسُ في الخادم هو من حوّلها)، أو
 * `/api/v1` ردّ `apiFinishWelcome`. **وتُمحى من ثلاثة**: رسالةُ «انتهى الترحيب» من الصفحة · `/api/v1/me`
 * يقول `onboarded` (أتمّه على جهازٍ آخر) · الخروج. **وغيابُها يعني «كما كان»**: العضوُ القائمُ لا يتغيّر
 * عليه شيء، ومن لم يُتمّ ولا علامةَ له بعدُ يرفضه الخادمُ عند أوّل نداء فتُكتب.
 */
const WELCOME_KEY = "loopz.welcome.pending";
let welcomeMem: boolean | null = null;
const welcomeListeners = new Set<(pending: boolean) => void>();
/* 🆕 D-1347 — «أتمّ الترحيبَ في هذه الجلسة» (ذاكرةٌ فقط): صفحةُ ترحيب الويب قد تبقى محمَّلةً تحت الشاشات الأصليّة
   لحظةً بعد الختم، وحدثُ تنقّلٍ متأخّرٌ لها كان سيكتب العلامةَ ثانيةً فيُرفع الترحيبُ فوق الرئيسيّة. الخروجُ يمحوها. */
let welcomeDoneMem = false;

/**
 * 🆕 D-1141 — **كم انتظرنا الرمزَ، وبأيِّ نتيجة** (`token.wait`): صفحةُ العمل انتظرت ٦ث والحلقاتُ ١٠ث
 * أخرى في تسجيل خالد (٢٦ سبتمبر)، ولم يصل من جهازه قياسٌ واحدٌ ١٣ ساعة — **والسببُ المرجَّح صفحةٌ لا تردّ**.
 * كلُّ طلبٍ يُبلَّغ مرّةً: مدّتُه، ونتيجتُه (`ok` · `none`)، وهل كانت الصفحةُ جاهزةً لحظةَ الطلب (`ready`).
 * المستمعُ في `perfMarks.ts` (الاتّجاهُ من هناك إلى هنا — استيرادُه من هنا دائرة).
 */
type WaitWhy = "noack" | "slow" | "stall" | "host" | "jwt" | "exp" | "clear" | "noinject" | "out";
type WaitReport = (ms: number, extra: { result: "ok" | "none"; ready: 0 | 1; why?: WaitWhy; src?: "cookie" | "lib" | "own" | "disk"; count?: number }) => void;
/**
 * 🆕 D-1143 — **لماذا انتهى الطلبُ الأخير** (يُقرأ مرّةً عند التبليغ): `noack` لم يصل الحدثُ الصفحةَ أصلاً ·
 * `slow` وصل ولم يُجب في ٨ث · `stall` الصفحةُ قالت إنّ مكتبتَها علقت · `host`/`jwt`/`exp` ردٌّ رُفض ·
 * `clear` الصفحةُ بلا جلسة. ومع النجاح: `src` من الكوكي أم من المكتبة.
 */
let lastWhy: WaitWhy | undefined;
let lastSrc: "cookie" | "lib" | "own" | "disk" | undefined;
const waitListeners = new Set<WaitReport>();
/** 🆕 D-1141 — طلبٌ واحدٌ في الطريق لكلِّ من يسأل — كان كلُّ نداءٍ في الطابور يرسل طلبَه بعد التحميل */
let inflight: Promise<string | null> | null = null;
/**
 * 🆕 A-50 (المدقّق ٧ نوفمبر، تشخيصُ ١٢ نوفمبر) — **خرج صاحبُ الجهاز في هذه التشغيلة ولم يدخل بعد** (ذاكرةٌ فقط).
 * الخروجُ ينتهي بالويب على `/login`، وهي صفحةٌ لا يُركَّب فيها جسرُ الجلسة أصلاً (يُركَّب للمسجَّل وحدَه) — فكلُّ طلبِ رمزٍ
 * من الشاشات تحت شاشة الدخول كان يُحقن في صفحةٍ لا تسمعه وينتظر ٨ث ثمّ `noack`: ١٣ من ١٣ علامةً بطيئةً على أندرويد
 * (٦–١٠ نوفمبر) ومثلُها على الآيفون، كلُّها بين خروجٍ ودخول. لا جلسةَ تُنتظر هنا، فالجوابُ «لا رمز» الآن.
 * يُمحى بما يثبت جلسةً: الدخولُ الأصليّ (`markSeen`) · ردٌّ مقبولٌ من الجسر · وصولُ رمزٍ مملوك.
 */
let out = false;

const NONCE_TTL_MS = 30_000;
const REPLY_TIMEOUT_MS = 8_000;
/** بعد خلفيّةٍ أطولَ من هذا يُمسح الرمز (§٦-ج) */
/** D-1144 — لم يعد يُستعمل (زال مسحُ الخمس دقائق)؛ يبقى الاسمُ لأنّ التعليقاتَ والوثائقَ تشير إليه */
export const BACKGROUND_CLEAR_MS = 5 * 60_000;

const JWT = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;

/** D-1026 (F2) — من يسمع **الخروج** (لا مجرّدَ شيخوخة الرمز): كاشُ الملفّ يُمسح هنا وحدَه */
const signOutListeners = new Set<() => void>();
/**
 * 🩺 T542 — **أيُّ طريقٍ أخرج صاحبَ الجهاز** (أحمد ٢٤ نوفمبر «أ نفذ»): خالد خرج وحده مرّتين (٢٣ و٢٤ نوفمبر) وجلستُه عند الخادم
 * حيّةٌ لم تُبطل — التطبيقُ مسحها بنفسه، والرئيسيّةُ بقيت مرسومةً من الحفظ فبدت القائمةُ الجانبيّةُ «لا تعمل». خمسةُ طرقٍ تمسح،
 * والعلامةُ لم تكن تقول أيُّها: `screen` شاشةُ الخروج · `webout` عنوانُ الخروج في الـWebView · `weblogin` صفحةُ الدخول فيه ·
 * `relogin` صفحةُ الدخول مرّةً ثانيةً بعد إنقاذٍ في التشغيلة نفسِها · `rescue` الإنقاذُ لم يجد جلسةً يسلّمها · `clear` الصفحةُ
 * قالت «بلا جلسة». قياسٌ فقط: لا يغيّر خروجاً ولا يمنعه. المستمعُ في `perfMarks.ts` (الاتّجاهُ من هناك إلى هنا — استيرادُه من هنا دائرة)
 */
export type OutWhy = "screen" | "webout" | "weblogin" | "relogin" | "rescue" | "clear";
const outListeners = new Set<(why: OutWhy, stored: 0 | 1) => void>();

function emit() {
  for (const l of listeners) l();
}
/* 🆕 K4b — رمزٌ مملوكٌ وصل أو سقط ⇒ يُبلَغ من ينتظر الرمز (`useGuestUpgrade`…) كما يُبلَغ برمز الجسر */
own.onChange(() => {
  /* A-50 — رمزٌ مملوكٌ وصل ⇒ لم يعد خارجاً. البوّابةُ تفتحها `own.hasStored()` قبل هذا أصلاً؛ هذا يمنع علامةً قديمةً
     من أن تعيش بعد `own.clear()` لاحق */
  if (own.get()) out = false;
});
own.onChange(emit);
/* 🆕 الدخولُ الوهميّ (٢٨ أكتوبر) — العودةُ إلى الواجهة بعد قراءةٍ لم تُحسم في الخلفيّة: تُقرأ الآن، ومن تبيّن أنّه داخلٌ يُبلَّغ */
AppState.addEventListener("change", (st) => {
  if (st !== "active" || seenMem !== null) return;
  if (session.seen()) emit();
});

/** أوّلُ رمزٍ غيرِ فارغ من عدّة طرق — `null` إن انتهت كلُّها بلا رمز */
function firstToken(ps: Promise<string | null>[]): Promise<string | null> {
  return new Promise((resolve) => {
    let left = ps.length;
    for (const p of ps)
      void p
        .catch(() => null)
        .then((t) => {
          if (t) resolve(t);
          else if (--left === 0) resolve(null);
        });
  });
}

/**
 * A-21 (المدقّق ٢٧ أكتوبر) — **علامةٌ واحدةٌ لكلِّ انتظارٍ حقيقيّ**. طلباتٌ تُطلق بعد `clear()` (إعادةُ المحاولة عند 401 من
 * عدّة نداءات) تنضمّ إلى التجديد المشترك نفسِه وتنتهي في اللحظة نفسِها — فكان تجديدٌ واحدٌ علق ٤٫٥ث يُعدّ سبعَ علامات
 * (٢١ أكتوبر، آيفون) فيرفع p95 وحدَه، وأوّلُها يمسح `lastSrc` فتفقد البقيّةُ مصدرَها. ما ينتهي في الدورة نفسِها بالنتيجة
 * نفسِها يُطوى في علامةٍ واحدة: أطولُ المدد، و`count` = كم طالباً انتظر (حين يزيد على واحد)، والمسحُ بعد الطيّ.
 */
type WaitExtra = Parameters<WaitReport>[1];
let waitBatch: { ms: number; extra: WaitExtra; n: number } | null = null;
function flushWait() {
  const b = waitBatch;
  waitBatch = null;
  lastWhy = undefined;
  lastSrc = undefined;
  if (!b) return;
  const extra: WaitExtra = b.n > 1 ? { ...b.extra, count: b.n } : b.extra;
  for (const l of waitListeners) l(b.ms, extra);
}
function reportWait(ms: number, result: "ok" | "none", ready: 0 | 1) {
  if (waitBatch && waitBatch.extra.result === result) {
    waitBatch.n++;
    waitBatch.ms = Math.max(waitBatch.ms, ms);
    return;
  }
  /* السببُ والمصدرُ يُقرآن قبل طيِّ الدفعة السابقة — الطيُّ يمسحهما */
  const extra: WaitExtra = { result, ready, ...(result === "ok" ? (lastSrc ? { src: lastSrc } : {}) : lastWhy ? { why: lastWhy } : {}) };
  if (waitBatch) flushWait();
  waitBatch = { ms, extra, n: 1 };
  setTimeout(flushWait, 0);
}

export const session = {
  /** الرمزُ الحاليُّ إن كان صالحاً لثلاثين ثانيةً أخرى على الأقلّ */
  get(): string | null {
    /* 🆕 K4b — الجلسةُ المملوكةُ أوّلاً (والمفتاحُ مطفأٌ ⇒ `null` دائماً فيبقى كلُّ شيءٍ كما كان) */
    const mine = own.get();
    if (mine) return mine;
    if (!access) return null;
    if (exp * 1000 - Date.now() < 30_000) return null;
    return access;
  },
  has(): boolean {
    return session.get() !== null;
  },
  subscribe(l: () => void): () => void {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  attach(fn: ((js: string) => void) | null) {
    inject = fn;
    if (!fn) session.ready(false);
  },
  /** D-1075 — الصفحةُ حُمِّلت (`true`: يُصرف الطابورُ فتُحقن الطلبات) أو تُعاد/تسقط (`false`) */
  ready(ok: boolean) {
    pageReady = ok;
    if (!ok) return;
    const w = waiters;
    waiters = [];
    for (const r of w) r();
  },
  /** D-1075 — التحميلُ فشل: من انتظر يُصرف الآن ويأخذ `null` كما لو انتهى وقتُه */
  abandon() {
    const w = waiters;
    waiters = [];
    for (const r of w) r();
  },
  /**
   * D-1075 — هل رأى هذا الجهازُ جلسةً ولم يخرج منها؟
   *
   * 🔴 D-1151 — **من مصدرين موثوقين لا من الجسر وحدَه** (نقاشُ ٢٧ سبتمبر: بعد خروجٍ ودخولٍ صار خالد «زائراً»
   * عند التطبيق — إقلاعٌ إلى الويب، والشريطُ يفتح صفحاتِ ويب (D-1115) — لأنّ الأثرَ لا يُكتب إلّا برمزٍ عبر الجسر،
   * والجسرُ لا يُجيب غالباً). الآن: الأثرُ المكتوب (بالجسر، أو لحظةَ الدخول الأصليّ — `markSeen`، الحلّ أ)،
   * **أو جلسةٌ مملوكةٌ محفوظة** (K4b — الحلّ ب): رمزُ تجديدٍ في SecureStore يعني دخولاً على هذا الجهاز لم يُخرج
   * منه. تُرفض عند الخادم ⇒ تُمسح (`own.clear`) ⇒ يسقط هذا المصدرُ معها ويُبلَّغ المشتركون.
   */
  seen(): boolean {
    if (seenMem === null) {
      /* 🔴 الدخولُ الوهميّ على الآيفون (٢٨ أكتوبر) — قراءةٌ رمت أو رجعت فارغةً في الخلفيّة (خزنةُ المفاتيح مغلقةٌ والجهازُ
         مقفل) لا تُحفظ: كانت تُحفظ `false` للتشغيلة كلِّها فتُرفع شاشةُ الدخول لصاحب الحساب. تُعاد في النداء التالي. */
      try {
        const v = SecureStore.getItem(SEEN_KEY) === "1";
        if (v || AppState.currentState !== "background") seenMem = v;
      } catch {
        /* لا حكم */
      }
    }
    return seenMem === true || own.hasStored();
  },
  /**
   * 🆕 D-1151 (الحلّ أ) — **الأثرُ يُكتب لحظةَ نجاح الدخول الأصليّ بـGoogle**: التطبيقُ نفسُه أجرى الدخول فيعرفه
   * يقيناً، ولا ينتظر رمزاً عبر جسرٍ قد لا يُجيب. أثرٌ لا رمز، كما في `receive`.
   */
  markSeen() {
    /* A-50 — دخل فعلاً: الطلباتُ بعد هذا تعود إلى مسارها (سباقُ A-21 ينتظر الرمزَ المملوكَ الذي يُسكّ الآن) */
    out = false;
    seenMem = true;
    try {
      SecureStore.setItem(SEEN_KEY, "1");
    } catch {
      /* لا شيء */
    }
    emit();
  },
  /** 🆕 D-1341 — هل على هذا الجهاز حسابٌ دخل ولم يُتمّ الترحيب؟ (تُقرأ مرّةً من القرص ثمّ من الذاكرة) */
  welcomePending(): boolean {
    if (welcomeMem === null) {
      /* القاعدةُ نفسُها: فشلُ القراءة في الخلفيّة لا يُحفظ حكماً */
      try {
        const v = SecureStore.getItem(WELCOME_KEY) === "1";
        if (v || AppState.currentState !== "background") welcomeMem = v;
        return v;
      } catch {
        return false;
      }
    }
    return welcomeMem;
  },
  /** 🆕 D-1341 — تُكتب/تُمحى، ويُبلَّغ من يسمع **عند التبدّل وحدَه** (الغلافُ يُنزل الشاشاتِ الأصليّةَ عندها) */
  setWelcomePending(on: boolean) {
    /* 🆕 D-1347 — من خُتم له في هذه الجلسة لا تُكتب له العلامةُ ثانيةً: الختمُ لا يُمحى في الخادم، وما يطلب كتابتَها
       بعده أثرٌ متأخّرٌ (ردٌّ خرج قبل الختم · حدثُ تنقّلٍ لصفحة ترحيب الويب تحت الشاشات) لا حكمٌ جديد */
    if (on && welcomeDoneMem) return;
    if (session.welcomePending() === on) return;
    welcomeMem = on;
    try {
      if (on) SecureStore.setItem(WELCOME_KEY, "1");
      else SecureStore.deleteItemAsync(WELCOME_KEY).catch(() => {});
    } catch {
      /* لا شيء — الذاكرةُ تكفي لهذه الجلسة، والخادمُ يرفض في التالية فتُكتب */
    }
    for (const l of welcomeListeners) l(on);
  },
  /** 🆕 D-1347 — الخادمُ قال «خُتم»: العلامةُ تُمحى، ويُحفظ لهذه الجلسة أنّه أتمّ (`welcomeFinished`) */
  welcomeDone() {
    welcomeDoneMem = true;
    session.setWelcomePending(false);
  },
  /** 🆕 D-1347 — هل أتمّ الترحيبَ في هذه الجلسة؟ (يقرؤه من يكتب العلامةَ من عنوان صفحةٍ لا من جواب خادم) */
  welcomeFinished(): boolean {
    return welcomeDoneMem;
  },
  onWelcome(l: (pending: boolean) => void): () => void {
    welcomeListeners.add(l);
    return () => welcomeListeners.delete(l);
  },
  /** D-1128 — عمرُ آخر رمزٍ استُلم (ثوانٍ) — يُؤخذ مرّةً ثمّ يُمحى */
  takeLife(): number | null {
    const v = lastLife;
    lastLife = null;
    return v;
  },
  onSignOut(l: () => void): () => void {
    signOutListeners.add(l);
    return () => signOutListeners.delete(l);
  },
  /**
   * D-1026 (F2) — **خروجٌ أو تبدّلُ مستخدم**، لا رمزٌ شاخ: `clear()` تُنادى كلَّ ساعةٍ وبعد كلِّ
   * خلفيّةٍ طويلة ولا تعني أنّ صاحبَ الجهاز تغيّر؛ هذه تعنيه — فيُمسح معها ما حُفظ له.
   */
  signOut(toLogin: boolean, why: OutWhy) {
    /* 🩺 T542 — يُبلَّغ قبل المسح: هل كانت الجلسةُ المملوكةُ محفوظةً لحظتَها (بعده تكون ممسوحةً دائماً) */
    const stored = own.hasStored() ? 1 : 0;
    for (const l of outListeners) l(why, stored);
    session.clear("out");
    /* A-50 — بعد المسح: من ينتظر الآن أُجيب بـ`null`، ومن يسأل بعده يُجاب فوراً حتى يدخل أحد.
       **إلّا مسحاً جاء من الصفحة نفسِها** (`session:clear`، `toLogin=false`): من أرسله جسرٌ مركَّبٌ يسمع، وقد يرسله بلا خروجٍ
       حقيقيّ (مكتبةٌ لم تُحمَّل، تجديدٌ تعثّر بالشبكة) — فالطلبُ التالي يبلغه كما كان ويستعيد الجلسةَ من الكوكي. الخروجُ
       الحقيقيُّ يمرّ دائماً بأحد الثلاثة: شاشةُ الخروج · عنوانُ الخروج أو الدخول في الـWebView · فشلُ الإنقاذ (D-1370) */
    if (toLogin) out = true;
    /* 🆕 K4b — الخروجُ يمسح الجلسةَ المملوكةَ أيضاً — محلّيّاً؛ الويبُ خرج بـ`global` فأبطلها عند الخادم */
    own.clear();
    const hadSeen = seenMem !== false;
    seenMem = false;
    try {
      SecureStore.deleteItemAsync(SEEN_KEY).catch(() => {});
    } catch {
      /* لا شيء */
    }
    /* 🆕 D-1341 — العلامةُ لصاحب الجلسة: تخرج معه، والداخلُ بعده يحكم له الخادم */
    session.setWelcomePending(false);
    welcomeDoneMem = false;
    for (const l of signOutListeners) l();
    /* D-1128 — «من أنا» يُفعَّل بالأثر: يُبلَغ بزواله فيتوقّف */
    if (hadSeen) emit();
  },
  /** 🩺 A-86 — `c` من محا: يُكتب سبباً في الحفظ مكانَ رمز الوصول (`own.dropAccess`) فتقرؤه علامةُ `session.restore` */
  clear(c: ClearWhy) {
    const had = !!access;
    access = null;
    exp = 0;
    if (pending) {
      pending.resolve(null);
      pending = null;
    }
    if (pendingTimer) clearTimeout(pendingTimer);
    pendingTimer = null;
    /* D-1141 — مسحٌ يليه طلبٌ جديدٌ فوراً (إعادةُ المحاولة عند 401): لا يعود الطلبُ الملغى نفسُه */
    inflight = null;
    /* 🆕 K4b — `401`: رمزُ الوصول المملوك يسقط أيضاً، ورمزُ تجديده يبقى فيُجدَّد في الطلب التالي.
       🔧 A-86 (المدقّق ٢ ديسمبر) — **إلّا فكَّ طبقة الويب** (`web`): فكُّ الـWebView لا يقول شيئاً عن صلاحية الرمز المملوك،
       وكان يمحوه من الحفظ. وأكثرُ فكِّها على iOS إعادةُ تحميل JS نفسِها (تحديثٌ هوائيّ · تبديلُ اللغة أو الخطّ): علامةُ
       `session.restore` منذ R372 ‏(٣٠ نوفمبر ← ٢ ديسمبر) — iOS ‏١٠٢ من ١٤٣ «cleared src=web» ووسيطُ `ago` ثلاثُ ثوانٍ (ثانيةٌ
       واحدةٌ في العُشر الأوّل)، وهي في أغلبها خلال ساعاتٍ من ظهور حزمةٍ جديدة؛ فكان كلُّ إقلاعٍ بعدها ينتظر تجديداً كاملاً
       (`token.wait`) بدل الرمز المحفوظ (A-69). رمزُ الصفحة في الذاكرة يُمسح أعلاه كما كان، والخروجُ يمرّ بـ`own.clear()` */
    if (c !== "web") own.dropAccess(c);
    if (had) emit();
  },
  /**
   * يطلب رمزاً من الصفحة ويعود به (أو `null`). **محاولةٌ واحدةٌ في كلِّ
   * نداء** — المستدعي (`api.ts`) يحدّ المحاولاتِ باثنتين ثمّ يعود إلى
   * الـWebView برسالة. طلبٌ متزامنٌ ثانٍ ينتظر الأوّلَ نفسَه.
   */
  request(): Promise<string | null> {
    if (inflight) return inflight;
    const t0 = Date.now();
    const ready: 0 | 1 = pageReady ? 1 : 0;
    const p = session.requestOnce();
    /* يُصفَّر إن كان هو نفسُه الذي في الطريق — مسحٌ بينهما قد أطلق طلباً أحدث */
    const mine: Promise<string | null> = p.finally(() => {
      if (inflight === mine) inflight = null;
    });
    inflight = mine;
    void p.then((tok) => reportWait(Date.now() - t0, tok ? "ok" : "none", ready));
    return mine;
  },
  /** 🆕 D-1141 — مستمعُ `token.wait` */
  /** 🩺 T542 — من يسمع **سببَ** الخروج (العلامة) — `onSignOut` يسمع الخروجَ نفسَه */
  onOut(l: (why: OutWhy, stored: 0 | 1) => void): () => void {
    outListeners.add(l);
    return () => outListeners.delete(l);
  },
  onWait(l: WaitReport): () => void {
    waitListeners.add(l);
    return () => waitListeners.delete(l);
  },
  /**
   * 🆕 K4b — **الجلسةُ المملوكةُ أوّلاً** (رمزٌ في الذاكرة أو تجديدٌ بنفسه)، والجسرُ بعدها كما كان. المفتاحُ
   * مطفأٌ ⇒ `ensure()` يعود `null` فوراً ⇒ الجسرُ وحدَه، حرفيّاً كما قبل K4b.
   */
  requestOnce(): Promise<string | null> {
    /* A-50 — خرج ولا جلسةَ محفوظة: لا حقنَ في صفحة دخولٍ لا جسرَ فيها، ولا ثماني ثوانٍ لجوابٍ لا يوجد.
       وصولُ الجلسة بعد الدخول يُبلَّغ للمشتركين (`emit`) فيعيدون الجلب — كما كانوا يفعلون بعد المهلة */
    if (out && !own.hasStored()) {
      lastWhy = "out";
      return Promise.resolve(null);
    }
    if (!own.enabled()) return session.bridgeOnce();
    return own.ensure().then((t) => {
      if (t) {
        /* A-69 — `disk`: رمزٌ أُعيد من الحفظ عند الإقلاع بلا رحلة تجديد (يُقاس به أثرُ الإصلاح) */
        lastSrc = own.fromDisk(t) ? "disk" : "own";
        return t;
      }
      /* 🆕 R53 — **التجديدُ تعثّر بالشبكة ورمزُه باقٍ ⇒ تجديدٌ ثانٍ والجسرُ معاً، وأوّلُ رمزٍ يصل يكفي** (جوال أحمد ٢١ أكتوبر:
         تجديدٌ علق ٩٫٥ث ثمّ جسرٌ لم يردّ ٨ث أخرى = ٢١ث). كان الجسرُ وحدَه بعد التعثّر، وهو أبطأُ الطريقين بعد إقلاعٍ بارد
         (الصفحةُ لم تُحمَّل). رفضٌ صريح (4xx) يمسح الرمزَ فيبقى الجسرُ وحدَه كما كان */
      if (!own.enabled()) return session.bridgeOnce();
      if (!own.hasStored()) {
        /* A-21 (المدقّق، قياسُ ٢٠–٢٧ أكتوبر) — **لا جلسةَ محفوظةً بعد ⇒ الجسرُ ووصولُ الجلسة المملوكة معاً، وأوّلُهما يكفي.**
           لحظةَ الدخول بـGoogle يُسكّ رمزُ التطبيق (~٠٫٧ث) والصفحةُ في منتصف تسليمها لا تُجيب، فكان الطالبُ ينتظر الجسرَ
           وحدَه ٨ث `noack` (١٣ من ١٤ انتظاراً فوق ٨ث على أندرويد في دفعة الدخول نفسِها). الآن أوّلُ سكٍّ يصل يُنهي الانتظار —
           بدأ قبل الطلب أو بعده — وإن لم يصل شيءٌ فالجسرُ كما كان: لا يصير أبطأَ ممّا كان. */
        const bridge = session.bridgeOnce();
        const arrived = new Promise<string | null>((resolve) => {
          const off = own.onChange(() => {
            const t = own.get();
            if (!t) return;
            off();
            lastSrc = "own";
            resolve(t);
          });
          void bridge.finally(() => {
            off();
            resolve(null);
          });
        });
        return firstToken([arrived, bridge]);
      }
      return firstToken([
        own.ensure().then((x) => {
          if (x) lastSrc = "own";
          return x;
        }),
        session.bridgeOnce(),
      ]);
    });
  },
  /** المحاولةُ نفسُها كما كانت (D-1075) — `request()` يغلّفها بطلبٍ واحدٍ في الطريق وبالقياس */
  bridgeOnce(): Promise<string | null> {
    if (pending) {
      return new Promise((resolve) => {
        const prev = pending!.resolve;
        pending!.resolve = (t) => {
          prev(t);
          resolve(t);
        };
      });
    }
    if (!inject) {
      lastWhy = "noinject";
      return Promise.resolve(null);
    }
    /* D-1075 — الصفحةُ لم تُحمَّل بعد: اصطفّ، ثمّ أعد المحاولةَ من أوّلها (قد يكون غيرُك سبقك) */
    if (!pageReady) return new Promise<void>((r) => waiters.push(r)).then(() => (inject ? session.bridgeOnce() : null));
    lastWhy = undefined;
    lastSrc = undefined;
    const nonce = bytesToHex(Crypto.getRandomBytes(16));
    return new Promise((resolve) => {
      pending = { nonce, at: Date.now(), resolve };
      pendingTimer = setTimeout(() => {
        if (pending?.nonce === nonce) {
          lastWhy = pending.acked ? "slow" : "noack";
          pending.resolve(null);
          pending = null;
        }
      }, REPLY_TIMEOUT_MS);
      inject!(
        `window.dispatchEvent(new CustomEvent("loopz:session-request",{detail:{nonce:${JSON.stringify(nonce)}}}));true;`,
      );
    });
  },
  /** 🆕 D-1143 — إنهاءُ الطلب المعلَّق الآن بلا رمزٍ وبسببه (بدل انتظار المهلة) */
  settle(tok: null, why: WaitWhy) {
    if (!pending) return;
    lastWhy = why;
    if (pendingTimer) clearTimeout(pendingTimer);
    pendingTimer = null;
    const p = pending;
    pending = null;
    p.resolve(tok);
  },
  /**
   * استلامُ رسالةٍ من الجسر. **يقبل `session` فقط إذا**: المضيفُ في القائمة
   * البيضاء **و**`access` نصٌّ بثلاثة مقاطع JWT **و**`exp` عددٌ مستقبليّ
   * **و**`nonce` هو المعلَّقُ نفسُه وغيرُ منتهٍ. أيُّ رسالةٍ أخرى تحمل حقلاً
   * اسمُه `access` تُهمل وتُعدّ خطأً برمجيّاً — **يُسجَّل النوعُ لا القيمة.**
   * يعود `true` إن كانت الرسالةُ من هذه الوحدة (استُهلكت).
   */
  receive(msg: Record<string, unknown>, hostOk: boolean): boolean {
    if (msg.type === "session:clear") {
      lastWhy = "clear";
      session.signOut(false, "clear");
      return true;
    }
    /* 🆕 D-1143 — «وصلني» من الصفحة: لا يُنهي الطلب، يوسمه فقط (المهلةُ بعده `slow` لا `noack`) */
    if (msg.type === "session:ack") {
      if (hostOk && pending && msg.nonce === pending.nonce) pending.acked = true;
      return true;
    }
    /* 🆕 D-1143 — الصفحةُ تقول إنّ مكتبتَها علقت: لا ننتظر بقيّةَ الثماني ثوانٍ */
    if (msg.type === "session:stall") {
      if (hostOk && pending && msg.nonce === pending.nonce) session.settle(null, "stall");
      return true;
    }
    if (msg.type !== "session") {
      if ("access" in msg) console.warn(`[session] ignored message with access field: type=${String(msg.type)}`);
      return false;
    }
    const p = pending;
    const okNonce = !!p && typeof msg.nonce === "string" && msg.nonce === p.nonce && Date.now() - p.at <= NONCE_TTL_MS;
    const okAccess = typeof msg.access === "string" && JWT.test(msg.access);
    const okExp = typeof msg.exp === "number" && Number.isFinite(msg.exp) && msg.exp * 1000 > Date.now();
    if (!hostOk || !okNonce || !okAccess || !okExp) {
      console.warn(`[session] rejected session message host=${hostOk} nonce=${okNonce} access=${okAccess} exp=${okExp}`);
      /* 🔴 D-1143 — ردٌّ لطلبنا الحاليّ رُفض ⇒ ينتهي الطلبُ الآن بسببه (كان ينتظر المهلةَ كاملةً بصمت).
         وردٌّ بـ`nonce` قديم (وصل بعد مهلته) لا يمسّ الطلبَ الحاليّ — يُهمل كما كان */
      if (okNonce) session.settle(null, !hostOk ? "host" : !okAccess ? "jwt" : "exp");
      return true;
    }
    lastSrc = msg.src === "cookie" ? "cookie" : "lib";
    access = msg.access as string;
    exp = msg.exp as number;
    lastLife = Math.round(exp - Date.now() / 1000);
    out = false; /* A-50 — الجسرُ أعطى جلسةً: لم يعد خارجاً */
    seenMem = true;
    try {
      SecureStore.setItem(SEEN_KEY, "1"); /* D-1075 — أثرٌ لا رمز */
    } catch {
      /* لا شيء */
    }
    if (pendingTimer) clearTimeout(pendingTimer);
    pendingTimer = null;
    pending = null;
    p!.resolve(access);
    emit();
    /* 🆕 K4b — أوّلُ رمزٍ عبر الجسر ⇒ تُسكّ منه جلسةٌ مملوكة (مرّةً؛ لا شيء إن كانت لصاحبه، أو والمفتاحُ مطفأ) */
    own.adopt(access);
    return true;
  },
};

function bytesToHex(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += (b < 16 ? "0" : "") + b.toString(16);
  return s;
}
