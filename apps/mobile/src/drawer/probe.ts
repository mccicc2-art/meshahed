import { mark } from "../perfMarks";
import { launchT0 } from "../perf";
import { session } from "../session";
import { cacheFileState } from "../cachePersist";

/**
 * ====== 🩺 T634 — `drawer.miss`: ضغطةٌ على الصورة لم تُظهر القائمة ======
 *
 * **لماذا**: تسجيلُ أحمد على الآيفون (٢٩ نوفمبر ١٠:٣٦): ضغط صورتَه في الرئيسيّة فلم تنفتح القائمة. القياسُ في تلك الدقيقة لم يقل
 * شيئاً عن الضغطة نفسِها — لا علامةَ تسجّلها — والكودُ قال إنّ `DrawerHost` لا يرسم شيئاً بلا «من أنا»، و«من أنا» لم تكن تُحفظ مع
 * الرئيسيّة فتنتظر الشبكةَ في كلِّ إقلاع. أحمد: «ما ابغى استنتاجات» — فالضغطةُ التي لا تُظهر القائمةَ تكتب ما كان حالُها.
 *
 * 🔑 **«ظهرت» = اللوحُ مركَّبٌ و«من أنا» حاضرة** — لا موضعُه: المنحنى يجري على خيط الواجهة ولا يحبسه شيء، وموضعٌ دون الفتح بعد
 * ٧٠٠ms قد يكون إصبعاً يمسك اللوح أو إغلاقاً بدأ (مراجعةُ T634: كان سيُكتب «لم تظهر» لقائمةٍ ظهرت). والعلّةُ المقيسةُ هي هذه بعينها:
 * مضيفٌ لم يرسم اللوح.
 * - **بلا «من أنا»** (`store.open` يسأل `drawerHostHasMe` قبل أن يتحرّك): الضغطةُ لا تغيّر شيئاً، وتُكتب في الحال `ms=0` `me=0`.
 * - **وإلّا** بعد ٧٠٠ms (منحنى الفتح ٢٢٠): ظاهرةٌ أو أُغلقت ⇒ لا علامة. وإن لم تظهر تُراقَب حتّى تظهر أو تمضي ٨ ثوانٍ، ثمّ علامةٌ
 *   واحدة: `ms` من الضغطة إلى ظهورها (**٠ = لم تظهر**).
 * المفاتيح: `src` الجذر · `me` «من أنا» حاضرةٌ لحظةَ الضغطة (١/٠) · `mnt` اللوحُ مركَّبٌ لحظتَها · `tok` رمزُ الوصول في الذاكرة لحظتَها ·
 * `file` حالُ ملفّ الكاش (`cacheFileState`) · `dp` موضعُ اللوح ٠..١٠٠ عند الكتابة · `ago` ثوانٍ منذ الإقلاع.
 * ⚖️ **لا شيءَ في مسار اللمس**: أرقامٌ في الذاكرة ومؤقّتٌ واحد؛ والمراقبةُ بعد أن تقرّر أنّها لم تظهر فقط.
 * ⚠️ ضغطةٌ ثانيةٌ داخل نافذة الأولى لا تُفحص وحدَها — `ms` حينها من الضغطة الأولى.
 */
const CHECK_MS = 700;
const WATCH_MS = 8_000;
const POLL_MS = 250;

let hasMe = false;
let mounted = false;
let pending = false;

/** من `DrawerHost`: «من أنا» حاضرة؟ واللوحُ مركَّب؟ */
export function drawerHostState(me: boolean, panel: boolean) {
  hasMe = me;
  mounted = panel;
}

/** هل يستطيع المضيفُ أن يرسم اللوحَ الآن؟ — `store.open` لا يحرّك شيئاً بدونها (لا قائمةَ «مفتوحة» لا تُرى) */
export function drawerHostHasMe(): boolean {
  return hasMe;
}

const shown = () => hasMe && mounted;
const ago = () => Math.round((performance.now() - launchT0) / 1000);
const now = () => ({ me: hasMe ? 1 : 0, mnt: mounted ? 1 : 0, tok: session.has() ? 1 : 0, file: cacheFileState() });

/** ضغطةٌ رُفضت لأنّ «من أنا» غائبة — تُكتب في الحال */
export function probeRefused(src: string, pos: number) {
  mark("drawer.miss", 0, { src, ...now(), dp: Math.round(pos * 100), ago: ago() });
}

/** يُنادى من `drawerStore.open` بعد أن تحرّكت. `isOpen` هل ما زالت مطلوبةً مفتوحة · `position` موضعُ اللوح ٠..١
 *  (يمرّرهما المخزن، فلا يستورد هذا الملفُّ المخزنَ — لا دورةَ استيراد بينهما) */
export function probeOpen(src: string, isOpen: () => boolean, position: () => number) {
  if (pending) return;
  const t0 = Date.now();
  const at = now();
  pending = true;
  setTimeout(() => {
    if (!isOpen() || shown()) {
      pending = false;
      return;
    }
    const finish = (late: number) => {
      pending = false;
      mark("drawer.miss", late, { src, ...at, dp: Math.round(position() * 100), ago: ago() });
    };
    const poll = () => {
      const ms = Date.now() - t0;
      if (shown()) return finish(ms);
      if (!isOpen() || ms >= WATCH_MS) return finish(0);
      setTimeout(poll, POLL_MS);
    };
    poll();
  }, CHECK_MS);
}
