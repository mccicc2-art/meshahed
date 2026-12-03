import * as StoreReview from "expo-store-review";
import * as SecureStore from "expo-secure-store";
import * as Application from "expo-application";
import { AppState } from "react-native";

/**
 * ====== 🆕 T754 — **نافذةُ تقييم المتجر الرسميّة** (أحمد ٢٣ نوفمبر «١أ»، مع بناء الآيباد) ======
 *
 * نافذةُ آبل وغوغل نفسُها (`expo-store-review`) — لا سؤالَ «أعجبك لوبز؟» قبلها ولا مكافأةَ لمن يقيّم (إرشادا آبل 1.1.7 و5.6؛ فكرةُ
 * «٧ أيّام بلس» سقطت). والنظامُ يقرّر هل تظهر (ثلاثَ مرّاتٍ في السنة أقصاها)، فالتطبيقُ يطلبها بأدب:
 * - **بعد يومٍ من أوّل فتح** وليس في الجلسة الأولى: من فتح للتوّ لا يعرف ما يقيّمه. أوّلُ فتحٍ = وقتُ التثبيت من النظام إن عُرف
 *   (مثبَّتٌ قديمٌ يُسأل من يومه لا من يوم التحديث)، ويُحفظ في الجهاز.
 * - **في لحظةٍ طيّبة فقط**: بعد تسجيل حلقةٍ أو فيلمٍ شاهده، أو تقييمِ عملٍ تقييماً عالياً — يناديها `write()` بعد نجاح الكتابة وحدَه، فلا تأتي
 *   بعد خطأ. وبعد خمس ثوانٍ كي تهدأ الشاشةُ وتظهر علامةُ النجاح أوّلاً، وإن خرج من التطبيق في أثنائها فلا شيء.
 * - **مرّةً لكلِّ إصدار**: رقمُ الإصدار الذي سُئل فيه محفوظ — والنظامُ يحدّ بعدها.
 * كلُّ خطأٍ صمت: نافذةٌ لم تظهر خيرٌ من تطبيقٍ تعثّر لأجلها.
 *
 * 🆕 مراجعةُ T754:
 * - **يومٌ من أوّل تشغيلٍ لهذا الكود أيضاً** (`loopz.reviewSeenAt`): إعادةُ التحميل (`Updates.reloadAsync` — إصلاحُ الاتّجاه، تحديثٌ
 *   حمّله) تعيد تشغيلَ الوحدة فيصير «أوّلُ فتح» محفوظاً و`firstRun` كاذباً، فكان المحدِّثُ القديمُ يُسأل في جلسته الأولى بعد التحديث.
 * - **التقييمُ الطيّبُ ٨ من ١٠ فما فوق** لا كلُّ نجمة. **ولا في منتصف مهمّة**: طابورُ التقييم وكتابةُ المنشور يُسكتانها ما داما
 *   مفتوحين (`quietReview`)، والانتظارُ خمسُ ثوانٍ كي يمضي إشعارُ «شاهدتَ · تراجع» قبلها.
 * - **قراءةُ «سُئل في هذا الإصدار» مرّةً** ثمّ من الذاكرة — لا قراءةَ لسلسلة المفاتيح مع كلِّ كتابة.
 */
const FIRST_KEY = "loopz.firstOpenAt";
const ASKED_KEY = "loopz.reviewAskedFor";
const SEEN_KEY = "loopz.reviewSeenAt";
const DAY_MS = 86_400_000;
const SETTLE_MS = 5_000;
const GOOD_RATING = 8;

/** أوّلُ فتحٍ لهذا التشغيل؟ (لا مفتاحَ محفوظ ⇒ هذه الجلسةُ الأولى في نظرنا — لا سؤالَ فيها) */
let firstRun = false;
let firstAt = Date.now();
try {
  const v = Number(SecureStore.getItem(FIRST_KEY) ?? 0);
  if (v > 0) firstAt = v;
  else {
    firstRun = true;
    SecureStore.setItem(FIRST_KEY, String(firstAt));
    /* التثبيتُ أقدمُ من اليوم ⇒ يُحسب اليومُ منه (يصحّ من الفتح التالي) */
    void Application.getInstallationTimeAsync()
      .then((d) => {
        const t = d instanceof Date ? d.getTime() : 0;
        if (t > 0 && t < firstAt) SecureStore.setItem(FIRST_KEY, String(t));
      })
      .catch(() => {});
  }
} catch {
  firstRun = true;
}

/** أوّلُ تشغيلٍ لهذا الكود على الجهاز — للمثبَّت الجديد وللمحدِّث سواء */
let seenAt = Date.now();
try {
  const v = Number(SecureStore.getItem(SEEN_KEY) ?? 0);
  if (v > 0) seenAt = v;
  else SecureStore.setItem(SEEN_KEY, String(seenAt));
} catch {
  /* بلا مخزنٍ لا يومَ يُحسب ⇒ لا سؤال (`firstRun` صادقة) */
}

/** الإصدارُ الذي سُئل فيه — يُقرأ مرّةً (`undefined` = لم يُقرأ بعد) */
let askedFor: string | null | undefined;
function askedVersion(): string | null {
  if (askedFor === undefined) askedFor = SecureStore.getItem(ASKED_KEY);
  return askedFor;
}

/** شاشاتُ المهامّ المتتابعة (طابورُ التقييم · منشورٌ جديد) تُسكتها ما دامت مفتوحة — عدّادٌ لا علَم كي لا تفكّ إحداها سكوتَ الأخرى */
let quiet = 0;
export function quietReview(): () => void {
  quiet += 1;
  return () => {
    quiet = Math.max(0, quiet - 1);
  };
}

const POSITIVE = new Set(["/api/v1/track/episode", "/api/v1/track/movie", "/api/v1/track/rate", "/api/v1/track/episode-rate"]);

/** هل هذه الكتابةُ لحظةٌ طيّبة؟ مشاهدةٌ مسجَّلة (لا إلغاؤها) أو تقييمٌ عالٍ (٨/١٠ فما فوق) */
function positive(path: string, body: unknown): boolean {
  if (!POSITIVE.has(path) || !body || typeof body !== "object") return false;
  const b = body as { watched?: unknown; rating?: unknown };
  if (path === "/api/v1/track/episode" || path === "/api/v1/track/movie") return b.watched === true;
  return typeof b.rating === "number" && b.rating >= GOOD_RATING;
}

let pending = false;

/** يناديها `write()` بعد كتابةٍ نجحت */
export function reviewMoment(path: string, body: unknown): void {
  if (pending || firstRun || quiet > 0 || !positive(path, body)) return;
  const now = Date.now();
  if (now - firstAt < DAY_MS || now - seenAt < DAY_MS) return;
  const version = Application.nativeApplicationVersion ?? "";
  try {
    if (askedVersion() === version) return;
  } catch {
    return;
  }
  pending = true;
  setTimeout(() => {
    void (async () => {
      try {
        if (AppState.currentState !== "active" || quiet > 0) return;
        if (!(await StoreReview.hasAction())) return;
        /* يُحفظ قبل الطلب: النظامُ قد لا يُظهرها، ولا نعيد السؤالَ في الإصدار نفسِه على أيِّ حال */
        SecureStore.setItem(ASKED_KEY, version);
        askedFor = version;
        await StoreReview.requestReview();
      } catch {
        /* صمت */
      } finally {
        pending = false;
      }
    })();
  }, SETTLE_MS);
}
