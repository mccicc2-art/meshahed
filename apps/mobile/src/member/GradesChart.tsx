import React from "react";
import { Pressable, View } from "react-native";
import { infiniteQueryOptions, keepPreviousData, useInfiniteQuery, useQuery, type InfiniteData, type QueryClient } from "@tanstack/react-query";
import { api } from "../api";
import { useApp } from "../state";
import { Text } from "../ui";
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
/* T637 — غيرُ المحدَّد رماديٌّ خافت لا أصفرُ مخفَّف: الأصفرُ بشفافيةٍ فوق الأسود صار بنّيّاً داكناً (لقطةُ أحمد ٢٩ نوفمبر) */

/**
 * 🆕 T645 — `pending`: الأعدادُ في الطريق والنجومُ كثيرةٌ فالرسمُ آتٍ — يُرسم الهيكلُ نفسُه بأعمدةٍ صفريّة فتأخذ الشبكةُ تحته مكانَها
 * من الآن ولا تقفز حين تصل («الشارت … يظهر مع الصور»). `onPeek`: أوّلُ لمسةٍ على عمودٍ تجهّز أعمالَه قبل رفع الإصبع.
 */
export function GradesChart({ bins, grade, onGrade, pending = false, onPeek, onRetry }: { bins: ProfileGradesPayload["bins"] | undefined; grade: number | null; onGrade: (g: number | null) => void; pending?: boolean; onPeek?: (g: number) => void; onRetry?: () => void }) {
  const { t, tokens, locale } = useApp();
  const h = gradeHistogram(bins);
  if (!h.show && !pending) return null;
  const skeleton = !h.show;
  const picked = grade != null ? h.bins[grade - 1] : null;
  const works = (n: number) => t.gradesWorks(n, num(n, locale));
  return (
    <View style={{ paddingTop: 10, paddingBottom: 6 }}>
      {/* الرأس: الاسمُ ثمّ الرماديُّ في الطرف الآخر — قامتُه ثابتةٌ فلا يقفز الرسمُ حين يتبدّل المتوسّطُ بالعدد */}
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
      {/* الأعدادُ والمحورُ لا تكبر مع الخطّ (`maxFontSizeMultiplier` ١): قامةُ الصفّ محسوبةٌ لها، وخطٌّ مكبَّرٌ كان يدفع رقمَ أعلى
          عمودٍ إلى الرأس. والمعنى لا يضيع: كلُّ عمودٍ يُقرأ بقارئ الشاشة اسماً وعدداً */}
      <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 6, height: BAR_H + 20 }} accessibilityElementsHidden={skeleton} importantForAccessibility={skeleton ? "no-hide-descendants" : "auto"}>
        {h.bins.map((n, i) => {
          const g = i + 1;
          const on = grade === g;
          const dim = grade != null && !on;
          const tall = n > 0 ? Math.max(4, Math.round((n / Math.max(1, h.max)) * BAR_H)) : 2;
          return (
            <Pressable
              key={g}
              onPressIn={n > 0 && onPeek ? () => onPeek(g) : undefined}
              onPress={() => {
                if (tabSwipeBlocksPress()) return; // D-1497 — سحبةٌ بين التبويبات لا تختار عموداً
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
      {/* تحت الرسم: ١ و١٠ والمحدَّدةُ وحدَها — كلُّ خانةٍ بعرض عمودها فيقع الرقمُ تحته تماماً */}
      <View style={{ flexDirection: "row", gap: 6, marginTop: 6, borderTopWidth: 1, borderTopColor: tokens.divider, paddingTop: 4 }}>
        {h.bins.map((_, i) => {
          const g = i + 1;
          const show = g === 1 || g === 10 || g === grade;
          return (
            <Text key={g} size={11} maxFontSizeMultiplier={1} weight={g === grade ? "700" : "400"} color={g === grade ? tokens.fg : tokens.muted} style={{ flex: 1, textAlign: "center", fontVariant: ["tabular-nums"] }}>
              {show ? num(g, locale) : ""}
            </Text>
          );
        })}
      </View>
      {grade == null ? (
        <Text size={12} muted style={{ marginTop: 8, textAlign: "center", opacity: skeleton ? 0.4 : 1 }}>{t.gradesHint}</Text>
      ) : null}
    </View>
  );
}
