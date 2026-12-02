import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { I18nManager, Pressable, View } from "react-native";
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import { useSharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { infiniteQueryOptions, keepPreviousData, useInfiniteQuery, useQuery, type InfiniteData, type QueryClient } from "@tanstack/react-query";
import { api } from "../api";
import { useApp } from "../state";
import { Text } from "../ui";
import { Icon } from "../icons";
import { haptic } from "../haptics";
import { tabSwipeBlocksPress } from "../TabSlide";
import { num } from "@/core/i18n";
import { gradeHistogram, toggleGrade } from "@/core/profileReviews";
import type { ProfileGradesPayload, ProfileReview } from "@/core/contracts/profile";

/**
 * ====== 🆕 T636 — رسمُ التقييمات في تبويب «التقييمات» (q87 «خليط» · q88 «أ» · q89 «ب») ======
 *
 * أحمد ٢٩ نوفمبر (بتسجيلٍ لرسمٍ مشابه): «احتاج أضيف شارت … أقدر أضغط على أي عامود ويظهر تحت الأعمال اللي أخذت هذا التقييم».
 * وفي الخليط: «الأرقام تكون فوق الشارت وتحت الشارت فقط ١ - ١٠ والمحدد، والعبارة الصفراء احذفها … خليه مثل المتوسط رماديه».
 * - **عشرةُ أعمدةٍ ثابتة**: ١ في البداية (يميناً بالعربيّة) و١٠ في النهاية — اتّجاهُ منتقي التقييم نفسُه، والصفُّ يتبع اتّجاهَ اللغة.
 * - **العددُ فوق كلّ عمود**، وتحت الرسم ١ و١٠ والمحدَّدةُ وحدَها — عشرةُ أرقامٍ تحته كانت تزاحم أعدادَ الفوق.
 * - **الرأسُ رماديٌّ بلا رقاقة**: «★ ٧٫٦ متوسط»، ومع الاختيار «٩ أعمال». اللمسةُ نفسُها ثانيةً تُلغي.
 * - **أقلُّ من خمسٍ ⇒ لا رسم** (`HIST_MIN`). والعدُّ من الخادم على كلّ النجوم بلا نصّ — لا من صفوف الملفّ المسقوفة.
 */

export const gradesKey = (username: string) => [`profile-grades:${username.toLowerCase()}`] as const;
const base = (username: string) => `/api/v1/profile/${encodeURIComponent(username)}/grades`;

/** الرسمُ وحدَه (بلا درجة) — نداءٌ خفيف: عشرةُ أعداد. `on`: الملفُّ يركّب ألواحَه كلَّها مسبقاً (`warmAll`)، فلا يُطلب الرسمُ
 *  إلا حين يُرى تبويبُ المراجعات على «التقييمات» (مراجعتا آيفون وأندرويد) */
export function useGradeBins(username: string, on: boolean) {
  return useQuery({
    queryKey: gradesKey(username),
    enabled: on,
    queryFn: async () => (await api<ProfileGradesPayload>(base(username))).data,
    staleTime: 60_000,
  });
}

/** 🆕 T645 — نداءُ أعمال الدرجة في مكانٍ واحد: القائمةُ تقرؤه، واللمسةُ الأولى على العمود تجهّزه (`onPeek`) قبل رفع الإصبع */
export function gradeRowsQuery(username: string, grade: number) {
  return infiniteQueryOptions({
    queryKey: [...gradesKey(username), grade],
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) => {
      const q = `?grade=${grade}${pageParam ? `&before=${encodeURIComponent(pageParam)}` : ""}`;
      return (await api<ProfileGradesPayload>(`${base(username)}${q}`)).data;
    },
    getNextPageParam: (p) => p.next,
    staleTime: 60_000,
  });
}

/** أعمالُ الدرجة المختارة صفحةً بعد صفحة — الأحدثُ أوّلاً */
export function useGradeRows(username: string, grade: number | null) {
  return useInfiniteQuery({
    ...gradeRowsQuery(username, grade ?? 0),
    enabled: grade != null,
    /* تبديلُ الدرجة يُبقي صفحاتِ السابقة حتى تصل الجديدة — واللوحُ (T645) لا يرسمها: يرسم ما عنده من الدرجة الجديدة */
    placeholderData: keepPreviousData,
  });
}

/** إعجابٌ على صفٍّ ظهر من الرسم يُحدَّث في صفحاته هو أيضاً — لا في حمولة الملفّ وحدَها */
export function patchGradeRows(qc: QueryClient, username: string, patch: (r: ProfileReview) => ProfileReview) {
  qc.setQueriesData<InfiniteData<ProfileGradesPayload> | ProfileGradesPayload>({ queryKey: gradesKey(username) }, (d) => {
    if (!d || !("pages" in d)) return d;
    return { ...d, pages: d.pages.map((p) => ({ ...p, rows: p.rows.map(patch) })) };
  });
}

const BAR_H = 92;
/** 🆕 T721 — قامةُ عبارة الزاوية حين تنزل لها قمّةُ الرسم */
const PHRASE_H = 18;
/* T637 — غيرُ المحدَّد رماديٌّ خافت لا أصفرُ مخفَّف: الأصفرُ بشفافيةٍ فوق الأسود صار بنّيّاً داكناً (لقطةُ أحمد ٢٩ نوفمبر) */

/**
 * 🆕 T645 — `pending`: الأعدادُ في الطريق والنجومُ كثيرةٌ فالرسمُ آتٍ — يُرسم الهيكلُ نفسُه بأعمدةٍ صفريّة فتأخذ الشبكةُ تحته مكانَها
 * من الآن ولا تقفز حين تصل («الشارت … يظهر مع الصور»). `onPeek`: أوّلُ لمسةٍ على عمودٍ تجهّز أعمالَه قبل رفع الإصبع.
 */
export function GradesChart({
  bins,
  grade,
  onGrade,
  pending = false,
  onPeek,
  onRetry,
  bare = false,
  starAxis = false,
  countWord,
  phraseAvg = true,
}: {
  bins: ProfileGradesPayload["bins"] | undefined;
  grade: number | null;
  onGrade: (g: number | null) => void;
  pending?: boolean;
  onPeek?: (g: number) => void;
  onRetry?: () => void;
  /** 🆕 T681 — تبويبُ مراجعات العمل (أحمد ١ ديسمبر بخطٍّ على العنوان والمتوسّط): بلا رأسٍ ولا سطرِ إرشاد — الرسمُ وحده */
  bare?: boolean;
  /** 🆕 T681 — نجمةٌ بجانب أرقام المحور («حط نجمة يمين الأرقام مثل الصورة») */
  starAxis?: boolean;
  /** 🆕 T681 — ما يعدّه العمود لقارئ الشاشة: «تقييمات» في صفحة العمل لا «أعمال» */
  countWord?: (n: number) => string;
  /** 🆕 T721 — المتوسّطُ في عبارة الزاوية: الملفُّ نعم، وصفحةُ العمل لا (متوسّطُها في رأسها) */
  phraseAvg?: boolean;
}) {
  const { t, tokens, locale } = useApp();
  const h = gradeHistogram(bins);
  const skeleton = !h.show;
  const scrub = useScrub(h.bins, skeleton, onGrade, onPeek);
  /* 🆕 T721 — عرضُ صفّ الأعمدة وعرضُ عبارة الزاوية: منهما تُعرف الأعمدةُ التي تحتها (قبل أيّ رجوعٍ مبكّر: قواعدُ الخطّافات) */
  const [rowW, setRowW] = useState(0);
  const [phraseW, setPhraseW] = useState(0);
  if (!h.show && !pending) return null;
  /* ما يُرسم مضاءً: العمودُ تحت الإصبع ما دام يمرّ، وإلّا المختار */
  const shown = scrub.grade ?? grade;
  const picked = shown != null ? h.bins[shown - 1] : null;
  const works = countWord ?? ((n: number) => t.gradesWorks(n, num(n, locale)));
  /* 🆕 T721 (أحمد ٢ ديسمبر بلقطة: «يحتاج عبارة هنا»، ثمّ «٢ج … تدخل ضمن مساحة الشارت الحالية ما تاخذ سطر لحالها») — عبارةٌ رماديّةٌ في
     زاوية الرسم فوق عمود ١ (أوّلَ الصفّ في الاتّجاهين): العددُ كلُّه ومعه المتوسّطُ في الملفّ، وبعد لمس عمودٍ «١٨ تقييماً بـ٩».
     لا سطرَ لها: تطفو في فراغ أعلى الأعمدة الدنيا — وإن بلغ عمودٌ تحتها مكانَها (نادر) نزلت قمّةُ الرسم بقامتها تلك المرّةَ وحدها */
  const total = h.bins.reduce((a, n) => a + n, 0);
  const phrase = !bare || skeleton
    ? ""
    : shown != null && picked != null
      ? t.gradesAt(works(picked), num(shown, locale))
      : [works(total), phraseAvg && h.avg != null ? t.gradesAvg(num(h.avg, locale)) : null].filter(Boolean).join(" · ");
  /* الأعمدةُ تحت العبارة: من عرضها وعرض العمود (الصفُّ عشرةٌ بينها ٦) */
  const colW = rowW > 0 ? (rowW - 54) / 10 : 0;
  const under = colW > 0 && phraseW > 0 ? Math.min(10, Math.ceil(phraseW / (colW + 6))) : 0;
  /* عمودٌ تحتها يبلغها: قمّتُه (مع عدده فوقه ~١٨) أعلى من حدِّ العبارة السفليّ (~١٨ من أعلى الصفّ ذي ٢٠ فوق الأعمدة) */
  const clash = phrase !== "" && h.bins.slice(0, under).some((n) => n > 0 && (n / Math.max(1, h.max)) * BAR_H + 18 > BAR_H + 2);
  return (
    <View style={{ paddingTop: 10, paddingBottom: 6 }}>
      {/* الرأس: الاسمُ ثمّ الرماديُّ في الطرف الآخر — قامتُه ثابتةٌ فلا يقفز الرسمُ حين يتبدّل المتوسّطُ بالعدد */}
      {bare ? null : (
      <View style={{ minHeight: 22, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 8 }}>
        <Text size={15} weight="700">{t.reviewsRatingsOnly}</Text>
        {skeleton && onRetry ? (
          /* الأعدادُ لم تصل: المكانُ يبقى ورأسُه يعيد المحاولة (T645) — لا رسمَ يختفي فتقفز الشبكةُ تحته */
          <Pressable onPress={onRetry} accessibilityRole="button" hitSlop={8}>
            <Text size={13} weight="700" color={tokens.accent}>{t.errorRetry}</Text>
          </Pressable>
        ) : (
          <Text size={13} muted numberOfLines={1} style={{ fontVariant: ["tabular-nums"], flexShrink: 1 }}>
            {picked != null ? works(picked) : h.avg != null ? t.gradesAvg(num(h.avg, locale)) : ""}
          </Text>
        )}
      </View>
      )}
      {/* الأعدادُ والمحورُ لا تكبر مع الخطّ (`maxFontSizeMultiplier` ١): قامةُ الصفّ محسوبةٌ لها، وخطٌّ مكبَّرٌ كان يدفع رقمَ أعلى
          عمودٍ إلى الرأس. والمعنى لا يضيع: كلُّ عمودٍ يُقرأ بقارئ الشاشة اسماً وعدداً */}
      {/* جذرُ الإيماءات للرسم نفسِه (D-R338-11): الملفُّ لا يكون داخل جذرٍ إلّا على طريق `TabSlideUI`، وأندرويد بلا جذرٍ لا يوصل لمسة */}
      {/* `style` صريحٌ: بلاه يأخذ الجذرُ `flex: 1` فيتمدّد في عمود الصفحة */}
      <View style={{ paddingTop: clash ? PHRASE_H : 0 }}>
      {phrase ? (
        /* لا تأخذ لمسة: الإصبعُ يمرّ تحتها على الأعمدة كما يمرّ على غيرها */
        <View pointerEvents="none" onLayout={(e) => {
          /* الأعرضُ الذي رُئي: العبارةُ تتبدّل تحت الإصبع، فلا تتقلّب قمّةُ الرسم معها أثناء السحب (مراجعةُ الوكيل) */
          const w = e.nativeEvent.layout.width;
          setPhraseW((p) => Math.max(p, w));
        }} style={{ position: "absolute", top: 0, start: 0, maxWidth: "70%", zIndex: 1 }}>
          <Text size={12} muted numberOfLines={1} maxFontSizeMultiplier={1} accessibilityLiveRegion="polite" style={{ fontVariant: ["tabular-nums"] }}>
            {phrase}
          </Text>
        </View>
      ) : null}
      <GestureHandlerRootView style={{ alignSelf: "stretch" }}>
      <GestureDetector gesture={scrub.gesture}>
      <View
        collapsable={false}
        onLayout={(e) => {
          scrub.onRowLayout(e);
          setRowW(e.nativeEvent.layout.width);
        }}
        style={{ flexDirection: "row", alignItems: "flex-end", gap: 6, height: BAR_H + 20 }}
        accessibilityElementsHidden={skeleton}
        importantForAccessibility={skeleton ? "no-hide-descendants" : "auto"}
      >
        {h.bins.map((n, i) => {
          const g = i + 1;
          const on = shown === g;
          const dim = shown != null && !on;
          const tall = n > 0 ? Math.max(4, Math.round((n / Math.max(1, h.max)) * BAR_H)) : 2;
          return (
            <Pressable
              key={g}
              onPressIn={n > 0 && onPeek ? () => onPeek(g) : undefined}
              onLayout={g === 1 ? scrub.onFirstLayout : undefined}
              onPress={() => {
                if (tabSwipeBlocksPress()) return; // D-1497 — سحبةٌ بين التبويبات لا تختار عموداً
                if (scrub.blocksPress()) return; // 🆕 T648 — رفعُ الإصبع بعد التمرير اختار عمودَه؛ الضغطةُ التي تلحقه على آيفون لا تُلغيه
                haptic.pick();
                onGrade(toggleGrade(grade, g));
              }}
              disabled={n === 0}
              accessibilityRole="button"
              accessibilityState={{ selected: on, disabled: n === 0 }}
              accessibilityLabel={t.gradeBar(num(g, locale), works(n))}
              style={{ flex: 1, alignItems: "center", justifyContent: "flex-end", height: "100%" }}
            >
              <Text size={11} weight={on ? "700" : "400"} color={on ? tokens.fg : tokens.muted} numberOfLines={1} maxFontSizeMultiplier={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ fontVariant: ["tabular-nums"], marginBottom: 4, opacity: dim ? 0.6 : 1 }}>
                {n > 0 ? num(n, locale) : ""}
              </Text>
              <View style={{ alignSelf: "stretch", height: tall, borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: n === 0 ? tokens.surface2 : dim ? tokens.muted : tokens.accent, opacity: dim ? 0.45 : 1 }} />
            </Pressable>
          );
        })}
      </View>
      </GestureDetector>
      </GestureHandlerRootView>
      </View>
      {/* تحت الرسم: ١ و٥ و١٠ والمحدَّدةُ وحدَها — كلُّ خانةٍ بعرض عمودها فيقع الرقمُ تحته تماماً.
          🆕 T687 — **و٥ في المنتصف** (أحمد ١ ديسمبر: «تحت شريط الشارت بين ١ - ١٠ ضيف كذلك رقم ٥»): بين طرفين فقط كانت العينُ تعدّ
          الأعمدةَ لتعرف رقمَ ما في الوسط — في الرسمين معاً (العملُ والملفّ) فلا يختلف المحورُ بين صفحتين */}
      <View style={{ flexDirection: "row", gap: 6, marginTop: 6, borderTopWidth: 1, borderTopColor: tokens.divider, paddingTop: 4 }}>
        {h.bins.map((_, i) => {
          const g = i + 1;
          const show = g === 1 || g === 5 || g === 10 || g === shown;
          const label = (
            <Text size={11} maxFontSizeMultiplier={1} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} weight={g === shown ? "700" : "400"} color={g === shown ? tokens.fg : tokens.muted} style={{ flexShrink: 1, textAlign: "center", fontVariant: ["tabular-nums"] }}>
              {show ? num(g, locale) : ""}
            </Text>
          );
          /* 🆕 T681 — النجمةُ أوّلَ الصفّ فتقع يمينَ الرقم في العربيّة كلقطة أحمد؛ بلونه (المختارةُ صفراء) */
          return starAxis && show ? (
            <View key={g} style={{ flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 2 }}>
              <Icon name="star-filled" size={10} color={g === shown ? tokens.accent : tokens.muted} />
              {label}
            </View>
          ) : (
            <View key={g} style={{ flex: 1 }}>{label}</View>
          );
        })}
      </View>
      {/* السطرُ يتبع الاختيارَ الحقيقيّ لا الإصبع: يبقى مكانُه أثناء التمرير (شفّافاً) فلا تقفز الشبكةُ تحته (مراجعةُ الوكيل ١) */}
      {grade == null && !bare ? (
        <Text size={12} muted style={{ marginTop: 8, textAlign: "center", opacity: scrub.grade != null ? 0 : skeleton ? 0.4 : 1 }}>{t.gradesHint}</Text>
      ) : null}
    </View>
  );
}

/**
 * 🆕 T648 — **الإصبعُ يمرّ على الرسم فيتفاعل** (أحمد ٢٩ نوفمبر بتسجيلٍ لرسمٍ مشابه: «الشارت ابغا اقدر امرر عليه بالإصبع و يتفاعل
 * معي» ثمّ «١أ ٢أ نفذ»): سحبةٌ أفقيّةٌ على الأعمدة تضيء العمودَ تحت الإصبع، ورأسُ الرسم يقول عددَه، ورقمُه تحته، ونقرةُ اختيارٍ خفيفة
 * عند كلِّ عمودٍ جديد. **ورفعُ الإصبع يختار العمودَ الذي وقف عليه** («١أ») — كأنّه ضُغط، فتتبدّل الملصقاتُ تحته (اختيارٌ لا تبديل:
 * الوقوفُ على المختار يُبقيه). عمودٌ بلا أعمالٍ يضيء ولا يُختار.
 *
 * ⚖️ **السحبةُ الأفقيّةُ هنا للرسم لا لتبويبات الملف**: تنشط بعد ٨ نقاط وقفلُ `TabSlide` بعد ٢٠، فتسبقه فيُلغى — وخارجَ الرسم
 * يبقى السحبُ بين التبويبات كما هو. والسحبةُ العموديّةُ (١٤ نقطة) تُفشلها فيمرّر الملفُّ كعادته.
 * والموضعُ من عرض الصفّ وجهةِ العمود الأوّل (مقيسٌ من تخطيطه — لا من لغة الجهاز، فلا يقلب إن اختلفت لغةُ الواجهة عن اتّجاه النظام).
 */
function useScrub(bins: number[], off: boolean, onGrade: (g: number | null) => void, onPeek?: (g: number) => void) {
  const [grade, setGrade] = useState<number | null>(null);
  const live = useRef<number | null>(null);
  const endedAt = useRef(0);
  const width = useSharedValue(0);
  /* مركزُ العمود الأوّل (درجة ١) في الصفّ — `-1` قبل أن يُقاس فيُفترض اتّجاهُ النظام */
  const firstMid = useSharedValue(-1);
  const rtl = I18nManager.isRTL;
  const last = useSharedValue(0);
  const x0 = useSharedValue(0);
  const y0 = useSharedValue(0);
  const binsRef = useRef(bins);
  useEffect(() => {
    binsRef.current = bins;
  }, [bins]);
  /* التجهيزُ لا يُطلب لكلِّ عمودٍ يمرّ به الإصبع (عشرةُ طلباتٍ في سحبة) — بل لعمودٍ وقف عليه ~١٨٠ms (مراجعةُ الوكيل ٦) */
  const peekTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (peekTimer.current) clearTimeout(peekTimer.current);
  }, []);

  const hover = useCallback(
    (g: number) => {
      live.current = g;
      setGrade(g);
      haptic.pick();
      if (peekTimer.current) clearTimeout(peekTimer.current);
      peekTimer.current = (binsRef.current[g - 1] ?? 0) > 0 && onPeek ? setTimeout(() => onPeek(g), 180) : null;
    },
    [onPeek],
  );
  const end = useCallback(
    (commit: boolean) => {
      const g = live.current;
      live.current = null;
      if (peekTimer.current) clearTimeout(peekTimer.current);
      peekTimer.current = null;
      endedAt.current = Date.now();
      setGrade(null);
      if (commit && g != null && (binsRef.current[g - 1] ?? 0) > 0) onGrade(g);
    },
    [onGrade],
  );

  const gesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(!off)
        /* التفعيلُ باليد وبالزاوية (مراجعةُ الوكيل ٥): التمريرُ العموديُّ بقوسٍ خفيفٍ لا يصير اختياراً عند الرفع — أفقٌ فوق ٨ نقاطٍ
           يغلب العمودَ بـ١٫٦ (نسبةُ D-953 نفسُها)، وعمودٌ فوق ١٠ نقاطٍ قبله يُفشل الرسمَ فيمرّ التمرير */
        .manualActivation(true)
        .onTouchesDown((e) => {
          const t0 = e.changedTouches[0];
          if (!t0) return;
          x0.value = t0.absoluteX;
          y0.value = t0.absoluteY;
        })
        .onTouchesMove((e, m) => {
          const t1 = e.allTouches[0];
          if (!t1) return;
          const dx = Math.abs(t1.absoluteX - x0.value);
          const dy = Math.abs(t1.absoluteY - y0.value);
          if (dx > 8 && dx > 1.6 * dy) m.activate();
          else if (dy > 10) m.fail();
        })
        .onStart((e) => {
          const W = width.value;
          const vi = W > 0 ? Math.min(9, Math.max(0, Math.floor((e.x / W) * 10))) : 0;
          const oneRight = firstMid.value >= 0 ? firstMid.value > W / 2 : rtl;
          const g = oneRight ? 10 - vi : vi + 1;
          last.value = g;
          scheduleOnRN(hover, g);
        })
        .onUpdate((e) => {
          const W = width.value;
          const vi = W > 0 ? Math.min(9, Math.max(0, Math.floor((e.x / W) * 10))) : 0;
          const oneRight = firstMid.value >= 0 ? firstMid.value > W / 2 : rtl;
          const g = oneRight ? 10 - vi : vi + 1;
          if (g !== last.value) {
            last.value = g;
            scheduleOnRN(hover, g);
          }
        })
        .onFinalize((_e, success) => {
          if (last.value === 0) return;
          last.value = 0;
          scheduleOnRN(end, success);
        }),
    [off, hover, end, width, firstMid, last, rtl, x0, y0],
  );

  return {
    grade,
    gesture,
    onRowLayout: (e: { nativeEvent: { layout: { width: number } } }) => {
      width.value = e.nativeEvent.layout.width;
    },
    /* العمودُ الأوّل (درجة ١) في أيِّ نصفٍ رُسم — هو ما يقول اتّجاهَ الصفّ فعلاً */
    onFirstLayout: (e: { nativeEvent: { layout: { x: number; width: number } } }) => {
      firstMid.value = e.nativeEvent.layout.x + e.nativeEvent.layout.width / 2;
    },
    blocksPress: () => live.current != null || Date.now() - endedAt.current < 350,
  };
}
