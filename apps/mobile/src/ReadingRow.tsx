import React, { useCallback, useRef } from "react";
import { ScrollView, type LayoutChangeEvent, type ScrollViewInstance, type ScrollViewProps } from "react-native";
import { IOS_RTL, railGrow } from "./rtlRailPin";

/**
 * ====== 🆕 T626 — الصفُّ الأفقيُّ (`ScrollView`) يبدأ من جهة القراءة في كلِّ شاشة ======
 *
 * أحمد ٢٩ نوفمبر بتسجيلٍ من المجتمع: «خلّ القوائم تبدأ من اليمين — حلّ المشكلة في الكلّ». على الآيفون بالعربيّ يقلب Fabric الصفَّ
 * (scaleX ‎-1) ويحوّل الإزاحة، فيفتح صفٌّ أطولُ من الشاشة من آخره (Kodi في الربط، والقوائمُ والشخصيّاتُ في المجتمع). علاجُ صفِّ
 * الرئيسيّة (D-1459) هنا لكلِّ صفّ: بدايةُ الصفِّ المرئيّةُ هي «النهاية» في إحداثيّات JS، فيُثبَّت عليها `scrollToEnd` — وفي الصفِّ
 * السليم لا يحرّك شيئاً. ويُعاد مع كلِّ كِبَرٍ للمحتوى في الثواني الأولى ما لم يلمسه المستخدم (كأخيه الافتراضيّ `useRtlRailPin`).
 *
 * - الأندرويدُ والإنجليزيُّ يمرّان كما كانا حرفاً.
 * - ⚠️ للقوائم الافتراضيّة (`FlatList`) `useRtlRailPin` لا هذا: نهايتُها نهايةٌ حقّاً (D-1476).
 * - صفٌّ واحدٌ لكلِّ الشاشات — صفٌّ جديدٌ يُكتب `ReadingRow` لا `ScrollView horizontal`.
 */
const PIN_WINDOW_MS = 4000;

/* ⚠️ لا `ref` من المستدعي: الصفُّ يملك مرجعَه ليثبّته — صفٌّ يحتاج مرجعاً يُكتب `ScrollView` بعلاجه (كصفّ الرئيسيّة) */
export function ReadingRow({ onContentSizeChange, onScrollBeginDrag, onMomentumScrollBegin, onLayout, contentContainerStyle, children, ...rest }: ScrollViewProps & { children?: React.ReactNode }) {
  const ref = useRef<ScrollViewInstance>(null);
  const frameW = useRef(0);
  const touched = useRef(false);
  const firstAt = useRef(0);
  const size = useCallback(
    (w: number, h: number) => {
      onContentSizeChange?.(w, h);
      /* ⚠️ صفٌّ أقصرُ من إطاره لا يُثبَّت: `scrollToEnd` فيه يطلب الإزاحةَ صفراً فيقلبها Fabric سالبةً ويلصق الصفَّ يساراً (مراجعةُ
         آيفون) — والقصيرُ يبدأ من اليمين بـ`railGrow` أصلاً */
      if (!IOS_RTL || w <= 0 || touched.current || w <= frameW.current + 1) return;
      const now = Date.now();
      if (!firstAt.current) firstAt.current = now;
      else if (now - firstAt.current > PIN_WINDOW_MS) return;
      ref.current?.scrollToEnd({ animated: false });
    },
    [onContentSizeChange],
  );
  const layout = useCallback(
    (e: LayoutChangeEvent) => {
      frameW.current = e.nativeEvent.layout.width;
      onLayout?.(e);
    },
    [onLayout],
  );
  const drag: NonNullable<ScrollViewProps["onScrollBeginDrag"]> = useCallback(
    (e) => {
      touched.current = true;
      onScrollBeginDrag?.(e);
    },
    [onScrollBeginDrag],
  );
  const flick: NonNullable<ScrollViewProps["onMomentumScrollBegin"]> = useCallback(
    (e) => {
      touched.current = true;
      onMomentumScrollBegin?.(e);
    },
    [onMomentumScrollBegin],
  );
  /* الأندرويدُ والإنجليزيُّ: الصفُّ كما كان حرفاً — بلا معالجاتٍ تُضاف (كلٌّ منها يُطلق قياساتٍ وأحداثاً لا حاجة لها — مراجعةُ أندرويد) */
  if (!IOS_RTL) {
    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} {...rest} contentContainerStyle={contentContainerStyle} onLayout={onLayout} onContentSizeChange={onContentSizeChange} onScrollBeginDrag={onScrollBeginDrag} onMomentumScrollBegin={onMomentumScrollBegin}>
        {children}
      </ScrollView>
    );
  }
  return (
    <ScrollView
      ref={ref}
      horizontal
      showsHorizontalScrollIndicator={false}
      {...rest}
      /* الصفُّ القصيرُ بعرض إطاره فيبدأ من جهة القراءة (T606) */
      contentContainerStyle={railGrow(contentContainerStyle)}
      onLayout={layout}
      onContentSizeChange={size}
      onScrollBeginDrag={drag}
      onMomentumScrollBegin={flick}
    >
      {children}
    </ScrollView>
  );
}
