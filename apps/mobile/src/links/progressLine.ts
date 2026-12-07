/**
 * ====== 🆕 المهمّة ٧٣٨ — خطُّ تقدّمٍ صادقٌ لمهمّةٍ من مراحل (أحمد ٣ ديسمبر: «ما يعلق على 0 ثم فجأة يكتمل») ======
 *
 * مهمّةٌ من مراحل (جلبٌ · قراءةٌ · مطابقةٌ · كتابة) كان كلُّ طورٍ فيها يعدّ من صفرٍ إلى مئة وحدَه، وما لا يبلغ تقدّماً يقف على صفر.
 * هنا خطٌّ واحدٌ للمهمّة كلِّها: لكلِّ مرحلةٍ حصّةٌ منه، وما تبلغه من تقدّمٍ حقيقيٍّ يُرسم داخل حصّتها.
 * - داخل المرحلة يزحف الخطُّ نحو آخرها **ولا يبلغه**: آخرُ المرحلة لا يُرسم إلّا حين تبدأ التي بعدها.
 * - لا يرجع إلى الوراء أبداً، ولا يقفز إلى مئةٍ عند الفشل: يقف حيث هو.
 * قارئاه: مزامنةُ المنصّات الستّ (`syncRun.ts`) واستيرادُ الملفّات (`settings/ImportScreen.tsx`).
 */
const TICK_MS = 150;
/** كم يبقى الخطُّ على مئةٍ قبل أن تُطوى بطاقتُه — يُرى مكتملاً لا يُخطف */
export const DONE_HOLD_MS = 450;

export type ProgressLine<S extends string> = {
  /** مهمّةٌ جديدة: من صفر، في المرحلة الأولى */
  start: () => void;
  /** مرحلةٌ بدأت (مرحلةٌ أسبقُ من الحاليّة لا تُعيد الخطّ) */
  stage: (s: S) => void;
  /** تقدّمٌ حقيقيٌّ داخل المرحلة: ٠..١ */
  frac: (f: number) => void;
  /**
   * 🆕 T822 — **كم يُتوقَّع أن تطول المرحلةُ الحاليّة** (أحمد وخالد ٧ ديسمبر «١ أ»: خطُّ Disney+ يقف عند ٧٠٪ دقيقتين).
   * الزحفُ العاديُّ يبلغ آخرَ المرحلة في ثوانٍ ثمّ يقف؛ مرحلةٌ معروفةُ الطول يزحف خطُّها بحسب وقتها: نصفُ حصّتها عند المدّة
   * المتوقَّعة، ويبقى يتحرّك بعدها أبطأَ فأبطأ ولا يبلغ آخرَها. تُنسى مع المرحلة التالية.
   */
  expect: (ms: number) => void;
  /** اكتملت: مئة */
  done: () => void;
  /** توقّفت (فشلٌ أو إلغاء): يقف حيث هو */
  stop: () => void;
  /** المرحلةُ الحاليّة — لعلامة القياس */
  at: () => S;
};

export function makeLine<S extends string>(stages: Record<S, readonly [number, number]>, first: S, emit: (pct: number) => void): ProgressLine<S> {
  let name: S = first;
  let lo = 0;
  let hi = 0;
  let floor = 0;
  let cur = 0;
  let shown = 0;
  /* مرحلةٌ معروفةُ الطول: متى بدأت وكم يُتوقَّع لها (٠ = زحفٌ عاديّ) */
  let since = 0;
  let expected = 0;
  let timer: ReturnType<typeof setInterval> | null = null;
  const halt = () => {
    if (timer) clearInterval(timer);
    timer = null;
  };
  const tick = () => {
    /* ما بُلِّغ به فعلاً يُلحق سريعاً، وما بعده زحفٌ يبطؤ كلّما اقترب من آخر المرحلة — فلا يقف ولا يسبق العمل */
    const cap = lo + (hi - lo) * 0.92;
    if (cur < floor) cur = Math.min(floor, cur + Math.max(0.6, (floor - cur) * 0.3));
    else if (expected > 0) {
      /* بحسب الوقت لا بحسب القرب: ن/(ن+المتوقَّع) من الحصّة — نصفُها عند المدّة المتوقَّعة، ولا تبلغ آخرَها أبداً */
      const t = Math.max(0, Date.now() - since);
      cur = Math.max(cur, lo + (cap - lo) * (t / (t + expected)));
    } else if (cur < cap) cur += (cap - cur) * 0.045;
    const n = Math.min(99, Math.floor(cur));
    if (n > shown) {
      shown = n;
      emit(n);
    }
  };
  const enter = (s: S) => {
    name = s;
    lo = stages[s][0];
    hi = stages[s][1];
    floor = Math.max(floor, lo);
    since = Date.now();
    expected = 0;
  };
  return {
    start() {
      halt();
      cur = 0;
      shown = 0;
      floor = 0;
      enter(first);
      timer = setInterval(tick, TICK_MS);
    },
    stage(s) {
      if (!timer || stages[s][0] < lo) return;
      enter(s);
    },
    frac(f) {
      if (!timer || !(f > 0)) return;
      floor = Math.max(floor, lo + (hi - lo) * Math.min(1, f));
    },
    expect(ms) {
      if (!timer || !(ms > 0)) return;
      expected = ms;
    },
    done() {
      halt();
      shown = 100;
      emit(100);
    },
    stop: halt,
    at: () => name,
  };
}
