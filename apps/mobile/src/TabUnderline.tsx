import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { View, type LayoutChangeEvent } from "react-native";
import Reanimated, { useAnimatedStyle, useSharedValue, type SharedValue } from "react-native-reanimated";

/**
 * ====== 🆕 T628 — خطُّ التبويب يمشي مع الإصبع (كمنصّة X) ======
 *
 * بلاغُ أحمد بتسجيلين (٢٩ نوفمبر، ملفُّه بجانب X): «هذا الشريط أبغاه ناعم في التحريك مثل X، ما ينتقل فجأة، يمشي مع التمرير».
 * كان الخطُّ حدّاً سفليّاً لكلِّ تبويب (`borderBottomColor: on ? accent : transparent`) فيقفز من تبويبٍ إلى آخر لحظةَ الحسم.
 * الآن **خطٌّ واحدٌ** يُرسم فوق الصفّ ويقرأ موضعَ اللوح نفسَه من `TabSlide` (`progress`: رقمُ التبويب كسراً — ١٫٤ بين الثاني
 * والثالث) على خيط الواجهة: يمشي تحت الإصبع، ويطير مع الطيران، ويتّسع ويضيق بين تبويبين مختلفي العرض.
 *
 * 🔑 **الهندسةُ فيزيائيّةٌ كلُّها**: موضعُ كلِّ تبويبٍ من `onLayout` (من يسار أبيه في الاتّجاهين)، والخطُّ يملأ عرضَ الصفّ
 * (`left: 0, right: 0` — لا يتأثّر بقلب اليمين واليسار في العربيّة) ثمّ يُصغَّر حول منتصفه ويُزاح إلى منتصف التبويب. فلا جهةَ
 * تُحسب، ولا تخطيطَ يُعاد مع كلِّ إطار (تحويلٌ لا مقاس).
 *
 * وقبل أن تُقاس التبويباتُ كلُّها يبقى الحدُّ القديمُ تحت النشط (`ready`)، فلا إطارَ بلا خط.
 */
export type TabTrack = {
  /** رقمُ التبويب الظاهر كسراً — يكتبه `TabSlide`؛ ‎-1 قبل أن يُعرف */
  progress: SharedValue<number>;
  /** هل قيست التبويباتُ كلُّها؟ قبلها يرسم كلُّ تبويبٍ حدَّه بنفسه */
  ready: boolean;
  /** مقياسُ التبويب `i` — يُمرَّر إلى `onLayout` */
  onTabLayout: (i: number) => (e: LayoutChangeEvent) => void;
  /** الخطُّ نفسُه — يوضع آخرَ أبناء الصفّ الذي فيه التبويبات */
  underline: (color: string) => React.ReactNode;
};

export function useTabTrack(count: number, activeIndex: number): TabTrack {
  const progress = useSharedValue(-1);
  const xs = useSharedValue<number[]>([]);
  const ws = useSharedValue<number[]>([]);
  const n = useSharedValue(count);
  const full = useSharedValue(0);
  /** العددُ الذي اكتمل قياسُه — الخطُّ لا يُرسم من قياسٍ قديمٍ لعددٍ آخر */
  const done = useSharedValue(-1);
  /* القياسُ موسومٌ بعدد التبويبات الذي أُخذ له: عددٌ تبدّل (تبويبٌ أُخفي أو ظهر) يُبدأ قياسُه من أوّله **في مقياس التبويب نفسِه** —
     لا في تأثيرٍ بعد الرسم قد يأتي بعد القياس الجديد فيمسحه ولا يعود (مراجعتا الآيفون وأندرويد) */
  const box = useRef<{ count: number; x: number[]; w: number[] }>({ count, x: [], w: [] });
  const [readyFor, setReadyFor] = useState(-1);
  const ready = readyFor === count;
  useLayoutEffect(() => {
    n.value = count;
  }, [count, n]);

  /* قبل أن يكتب `TabSlide` شيئاً (أو في المسار القديم بلا خيط واجهة) يقف الخطُّ تحت النشط */
  useEffect(() => {
    if (progress.value < 0 && activeIndex >= 0) progress.value = activeIndex;
  }, [activeIndex, progress]);

  const handlers = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => (e: LayoutChangeEvent) => {
        const { x, width } = e.nativeEvent.layout;
        if (box.current.count !== count) box.current = { count, x: [], w: [] };
        const b = box.current;
        if (b.x[i] === x && b.w[i] === width) return;
        b.x[i] = x;
        b.w[i] = width;
        xs.value = b.x.slice();
        ws.value = b.w.slice();
        let all = true;
        for (let k = 0; k < count; k++) if (b.w[k] === undefined) all = false;
        if (all) {
          done.value = count;
          setReadyFor(count);
        }
      }),
    [count, xs, ws, done],
  );
  const onTabLayout = useCallback((i: number) => handlers[i] ?? noop, [handlers]);

  const style = useAnimatedStyle(() => {
    const c = n.value;
    const W = full.value;
    const X = xs.value;
    const Ws = ws.value;
    const p = progress.value;
    if (c < 1 || W <= 0 || p < 0 || done.value !== c) return { opacity: 0 };
    /* السحبُ المطّاطيُّ عند الطرفين لا يُخرج الخطَّ من الصفّ */
    const q = Math.min(Math.max(p, 0), c - 1);
    const i = Math.floor(q);
    const j = Math.min(i + 1, c - 1);
    const f = q - i;
    const x0 = X[i] ?? 0;
    const w0 = Ws[i] ?? 0;
    const x = x0 + ((X[j] ?? x0) - x0) * f;
    const w = w0 + ((Ws[j] ?? w0) - w0) * f;
    return { opacity: 1, transform: [{ translateX: x + w / 2 - W / 2 }, { scaleX: Math.max(0.001, w / W) }] };
  });

  const underline = useCallback(
    (color: string) => (
      <View
        pointerEvents="none"
        onLayout={(e) => {
          full.value = e.nativeEvent.layout.width;
        }}
        style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 2 }}
      >
        <Reanimated.View style={[{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundColor: color }, style]} />
      </View>
    ),
    [full, style],
  );

  return { progress, ready, onTabLayout, underline };
}

const noop = () => {};
