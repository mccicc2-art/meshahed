import React, { useId, useState } from "react";
import { Pressable, View } from "react-native";
import { ReadingRow } from "../ReadingRow";
import { Image } from "expo-image";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { useApp } from "../state";
import { useLayout } from "../layout";
import { Sheet } from "../library/Sheet";
import { posterFor } from "../poster";
import { haptic } from "../haptics";
import { Text } from "../ui";
import { Icon } from "../icons";
import { PAGE_PAD, latinTitleFit } from "./Section";
import type { HomeWeekDay, HomeWeekEntry, HomeWeekSuggest } from "../contracts";
import { Toggle } from "../settings/ui";
import type { WeekSuggestPrefs } from "@/core/weekSuggest";
import { suggestCatOf, suggestColors } from "./suggestColors";

/**
 * شريطُ الأسبوع — `WeekStrip.tsx` الويبيّة (Phase 11-H · H2) في أصله: ١٤ يوماً تُمرَّر (D-491)، اليومُ الأوّلُ بلون التمييز،
 * العنوانُ بابُ التقويم (D-378)، و«لا حلقات» على سطر العنوان حين يفرغ الأسبوع (D-1428).
 * 🆕 D-1591 → D-1593 — **اليومُ بطاقةٌ تتّسع بعدد أعماله** (أحمد ٣٠ أكتوبر: «كارد اليوم يكبر عرضه حسب عدد الأفلام، واسم الفلم
 * داخل الكارد تحت بحيث ارتفاعه يقل» — «١ أ ٢ أ»): ملصقٌ لكلّ عمل جنباً إلى جنب، **والاسمُ على أسفل ملصقه فوق تدرّجٍ داكن**
 * فلا سطرَ للاسم ولا سطرَ لـ«+ن» تحته — الفراغُ الذي كان بينهما هو ما رآه أحمد. ثلاثةُ ملصقاتٍ حدٌّ، والرابعُ خانةُ «+ن»
 * تفتح ورقةَ اليوم (D-1587)؛ وكلُّ ملصقٍ يفتح عملَه مباشرة. الفارغُ يضيق ويبهت كما كان.
 * اسمُ اليوم ورقمُه **يتوسّطان سطراً واحداً بارتفاع سطرٍ موحّد** — المحاذاةُ على خطّ القاعدة كانت تُنزل العربيّةَ عن الرقم اللاتينيّ.
 * ↩️ T332 — **رجع سطرُ «السبت ٧» فوق الملصق** (أحمد ٦ نوفمبر بلقطة خالد: «في الأسبوع رجّعه مثل الشكل قبل هذا» — رأى الصورتين
 * و«١ أ»): T323 (أمس) كان قد نقل اليومَ إلى عمودٍ بجانب الملصقات ليقصر الشريطُ ١٢٢ ⇐ ٩٨. عاد الشريطُ ١٢٢ والبطاقةُ أضيق بنحو ٢٢
 * نقطة. لا تُعِد العمودَ الجانبيَّ بلا كلمةٍ من أحمد.
 */
const NARROW = 44;
/* 🆕 D-1615 — **الشريطُ أقصر بنحو ٢٠٪** (أحمد ١ نوفمبر بلقطة الرئيسيّة: «تقليل ارتفاع الأسبوع بنحو 20٪»): الملصقُ هو ما يحدّد
   ارتفاعَ الصفّ كلِّه (والأيّامُ الفارغةُ تتمدّد إليه) — ٧٢×١٠٨ ⇐ ٥٦×٨٤ بالنسبة نفسِها، والحشوةُ ٨ ⇐ ٦ والفجوةُ ٦ ⇐ ٤:
   ١٥١ ⇐ ~١٢٢ نقطة. واسمُ العمل على ملصقه ١٠ ⇐ ٩ ليتّسع في العرض الأضيق */
const POSTER_W = 56;
const POSTER_H = 84;
const DAY_PAD = 6;
const MAX_POSTERS = 3;
const ROW_LH = 20;

export function WeekStrip({
  days,
  entries,
  expectedLabel,
  onDay,
  onCalendar,
  suggest,
  suggestPrefs,
  onTitle,
  onSuggestPrefs,
}: {
  days: HomeWeekDay[];
  entries: HomeWeekEntry[];
  expectedLabel?: string;
  onDay: (showId: number, kind?: "movie") => void;
  onCalendar: () => void;
  /** 🆕 T606 — مقترحاتُ الأسبوع؛ و🆕 T625 للأيّام الفارغة ولو كان فيه حلقات (الخادمُ يُسقط أيّامَ حلقاتك) */
  suggest?: HomeWeekSuggest[];
  suggestPrefs?: WeekSuggestPrefs;
  onTitle?: (kind: "tv" | "movie", id: number) => void;
  onSuggestPrefs?: (next: WeekSuggestPrefs) => void;
}) {
  const { t, tokens, themeId } = useApp();
  const sugColor = suggestColors(themeId);
  /* 🆕 T753 — بالعرض على الآيباد الملصقُ ٦٢ (v2-home المعتمدة) — عمودُ اليوم أعرضُ فيتّسع له؛ بالطول والجوّالِ ٥٦ كما كان */
  const { tier } = useLayout();
  /* 🆕 T778 — سطرُ اليوم أعلى على الآيباد: سلّمُ الخطّ يكبّر الاسمَ والرقمَ وسطرَهما (٢٠ ⇐ ~٢٣) فلا يُقصّان في صندوقٍ ٢٠ */
  const rowLH = tier === "phone" ? ROW_LH : 24;
  const posterW = tier === "tabletLandscape" ? 62 : POSTER_W;
  const posterH = Math.round((posterW * POSTER_H) / POSTER_W);
  const [sheetDay, setSheetDay] = useState<HomeWeekDay | null>(null);
  /* الورقةُ تعمل على مسوّدة، والحفظُ (ومعه إعادةُ جلب الرئيسيّة) مرّةً واحدة عند إغلاقها — لا مع كلِّ لمسة (مراجعةُ الوكيل) */
  const [draft, setDraft] = useState<WeekSuggestPrefs | null>(null);
  const closePrefs = () => {
    if (draft && suggestPrefs && (draft.cinema !== suggestPrefs.cinema || draft.taste !== suggestPrefs.taste)) onSuggestPrefs?.(draft);
    setDraft(null);
  };
  /* 🆕 T606 (س٤٢ «ب» — أحمد ٢٨ نوفمبر: «عشان ما يكون الأسبوع فاضي… مع إمكانية تحديد ما يظهر») — **المقترحُ للأسبوع الفارغ وحدَه**،
     كلٌّ في يومه بإطارٍ متقطّع فلا يُخلط بأعمالك — ↪️ T799: الإطارُ بلون نوعه (سينما · لذوقك) والسطرُ الصغير تحته خرج. والورقةُ تختار المصدرين */
  const sugByDay = new Map<string, HomeWeekSuggest[]>();
  /* 🆕 T625 (أحمد ٢٨ نوفمبر: «حتى لو عندها حلقات ضيف الخيار الجديد… وتقدر توقفه أو تخلّيه») — المقترحُ في **الأيّام الفارغة**
     ولو كان في الأسبوع حلقات (١أ): يومُ حلقتك لا يزاحمه شيء، و⚙ ظاهرٌ دائماً فيُطفأ المصدران منها */
  const busy = new Set(entries.map((e) => e.date));
  for (const x of suggest ?? []) {
    if (busy.has(x.date)) continue;
    if (!sugByDay.has(x.date)) sugByDay.set(x.date, []);
    sugByDay.get(x.date)!.push(x);
  }
  const suggesting = !!suggestPrefs;
  const gradId = `wk${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const byDay = new Map<string, HomeWeekEntry[]>();
  for (const e of entries) {
    if (!byDay.has(e.date)) byDay.set(e.date, []);
    byDay.get(e.date)!.push(e);
  }
  const tile = { width: posterW, height: posterH, borderRadius: 8, overflow: "hidden" as const, backgroundColor: tokens.surface2, alignItems: "center" as const, justifyContent: "center" as const };
  return (
    <View>
      <View style={{ paddingHorizontal: PAGE_PAD, flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 8 }}>
        <Pressable onPress={onCalendar} accessibilityRole="link" style={{ flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 1 }}>
          {/* 🆕 T970 — أيقونةُ الرأس بلون التمييز وقياسِه كرؤوس الصفوف الأخرى (`SectionHeader`: ٢٠ و`accent`) — كانت رماديّةً ١٨ (خالد ١٢ ديسمبر) */}
          <Icon name="calendar" size={20} color={tokens.accent} />
          <Text size={20} weight="700" numberOfLines={1} style={[{ flexShrink: 1 }, latinTitleFit(t.weekTitle)]}>{t.weekTitle}</Text>
          <Text size={16} muted>›</Text>
        </Pressable>
        {entries.length === 0 ? (
          <Text size={12} muted numberOfLines={1} style={{ flexShrink: 1 }}>{sugByDay.size ? t.weekSuggestLine : t.weekNothing}</Text>
        ) : null}
        {suggesting && onSuggestPrefs ? (
          <Pressable
            onPress={() => { haptic.pick(); if (suggestPrefs) setDraft(suggestPrefs); }}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={t.weekSuggestPrefs}
            style={({ pressed }) => ({ marginStart: "auto", width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.6 : 1 })}
          >
            <Icon name="sliders" size={16} color={tokens.muted} />
          </Pressable>
        ) : null}
      </View>
      <ReadingRow showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: PAGE_PAD, gap: 6, alignItems: "stretch" }}>
        {days.map((d, i) => {
          const list = byDay.get(d.date) ?? [];
          const numColor = i === 0 ? tokens.accent : tokens.fg;
          const sug = sugByDay.get(d.date);
          if (sug?.length) {
            /* 🆕 T799 (أحمد ٦ ديسمبر: «نحذف الكلمات تحت البوستر… ونغيّر لون إطار السينما نفس لونها في التقويم») — **اللونُ يقول ما الكلمةُ
               كانت تقوله**: السينما ورديّ و«لذوقك» أزرق كما في التقويم، والسطرُ تحت الملصق خرج فلم يعد اليومُ المقترحُ أطولَ من أيّامك —
               فصار الشريطُ أقصرَ من بطاقة «أكمل المشاهدة» بلا تكبيرها (أحمد: «بدون تعديل حجم… فقط التقويم»).
               يومٌ فيه النوعان: إطارُه رماديٌّ متقطّع وكلُّ ملصقٍ بحدٍّ رفيعٍ بلونه — لا لونَ واحداً يكذب على أحدهما */
            const two = sug.slice(0, 2);
            const cats = new Set(two.map((x) => suggestCatOf(x.tag)));
            const mixed = cats.size > 1;
            const frame = mixed ? tokens.border : sugColor[suggestCatOf(two[0].tag)];
            return (
              <View key={d.date} style={{ borderRadius: 14, borderWidth: 1, borderColor: frame, borderStyle: "dashed", padding: DAY_PAD, gap: 4, alignItems: "center" }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6, height: rowLH }}>
                  <Text size={12} muted numberOfLines={1} style={{ lineHeight: ROW_LH }}>{d.weekday}</Text>
                  <Text size={15} weight="700" color={numColor} style={{ lineHeight: ROW_LH, fontVariant: ["tabular-nums"] }}>{d.day_num}</Text>
                </View>
                <View style={{ flexDirection: "row", gap: 6 }}>
                  {two.map((x) => {
                    const url = posterFor(x.poster_path, posterW);
                    return (
                      <Pressable
                        key={`${x.kind}-${x.id}`}
                        onPress={() => onTitle?.(x.kind, x.id)}
                        accessibilityRole="link"
                        accessibilityLabel={`${d.weekday} ${d.day_num} · ${x.title} · ${t.weekSuggestTag[x.tag]}`}
                        style={({ pressed }) => [tile, mixed ? { borderWidth: 1.5, borderColor: sugColor[suggestCatOf(x.tag)] } : null, { opacity: pressed ? 0.8 : 1 }]}
                      >
                        {url ? <Image source={{ uri: url }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" /> : <Icon name={x.kind === "tv" ? "tv" : "film"} size={18} color={tokens.muted} />}
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            );
          }
          if (list.length === 0) {
            /* اليومُ الفارغ ضيّقٌ باهت: اسمُه ورقمُه فقط — الفراغُ معلومة (D-491) ولا يأخذ عرضاً */
            return (
              <View key={d.date} style={{ width: NARROW, borderRadius: 12, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface, paddingVertical: DAY_PAD, alignItems: "center", gap: 4, opacity: 0.7 }}>
                <Text size={10} muted numberOfLines={1}>{d.weekday}</Text>
                <Text size={14} weight="700" color={numColor} style={{ fontVariant: ["tabular-nums"] }}>{d.day_num}</Text>
              </View>
            );
          }
          const shown = list.length > MAX_POSTERS + 1 ? list.slice(0, MAX_POSTERS) : list;
          const rest = list.length - shown.length;
          /* 🆕 D-1614 — يومٌ كلُّ ما فيه متوقَّعٌ (لا معلَن): إطارٌ متقطّعٌ بلا تعبئة، والملصقُ المتوقَّعُ باهت — «على الأرجح» لا «أكيد» */
          const guess = list.every((e) => e.expected);
          return (
            <View key={d.date} style={{ borderRadius: 14, borderWidth: 1, borderColor: tokens.accent2 + (guess ? "4D" : "8C"), borderStyle: guess ? "dashed" : "solid", backgroundColor: guess ? "transparent" : tokens.accent2 + "12", padding: DAY_PAD, gap: 4, alignItems: "center" }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6, height: rowLH }}>
                <Text size={12} muted numberOfLines={1} style={{ lineHeight: ROW_LH }}>{d.weekday}</Text>
                <Text size={15} weight="700" color={numColor} style={{ lineHeight: ROW_LH, fontVariant: ["tabular-nums"] }}>{d.day_num}</Text>
              </View>
              <View style={{ flexDirection: "row", gap: 6 }}>
                {shown.map((e, k) => {
                  const url = posterFor(e.poster_path ?? null, posterW);
                  return (
                    <Pressable
                      key={`${e.show_id}-${k}`}
                      onPress={() => onDay(e.show_id, e.kind)}
                      accessibilityRole="link"
                      accessibilityLabel={`${d.weekday} ${d.day_num} · ${e.title}`}
                      style={({ pressed }) => [tile, { opacity: pressed ? 0.8 : e.expected ? 0.5 : 1 }]}
                    >
                      {url ? <Image source={{ uri: url }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" /> : <Icon name="tv" size={18} color={tokens.muted} />}
                      {/* الاسمُ على أسفل الملصق — تدرّجٌ داكنٌ ثابتٌ في السمتين لأنّ النصَّ فوق صورةٍ لا فوق السطح */}
                      <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: posterH * 0.55 }}>
                        <Svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 1 1">
                          <Defs>
                            <LinearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                              <Stop offset="0" stopColor="#000" stopOpacity={0} />
                              <Stop offset="1" stopColor="#000" stopOpacity={0.88} />
                            </LinearGradient>
                          </Defs>
                          <Rect x="0" y="0" width="1" height="1" fill={`url(#${gradId})`} />
                        </Svg>
                      </View>
                      <Text size={9} weight="700" color="#fff" numberOfLines={2} autoDir style={{ position: "absolute", left: 3, right: 3, bottom: 4, textAlign: "center", lineHeight: 11 }}>{e.title}</Text>
                    </Pressable>
                  );
                })}
                {rest > 0 ? (
                  <Pressable
                    onPress={() => { haptic.pick(); setSheetDay(d); }}
                    accessibilityRole="button"
                    accessibilityLabel={`${d.weekday} ${d.day_num} · +${rest}`}
                    style={({ pressed }) => [tile, { borderWidth: 1, borderColor: tokens.accent2 + "8C", opacity: pressed ? 0.8 : 1 }]}
                  >
                    <Text size={16} weight="700" color={tokens.accent2} style={{ fontVariant: ["tabular-nums"] }}>{`+${rest}`}</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          );
        })}
      </ReadingRow>

      {/* 🆕 T606 — ما يظهر في الأسبوع الفارغ: مفتاحان، وكلُّ لمسةٍ تُحفظ فوراً (`onSuggestPrefs`) */}
      {draft && onSuggestPrefs ? (
        <Sheet title={t.weekSuggestPrefs} onClose={closePrefs}>
          <View style={{ gap: 8 }}>
            <Text size={12} muted>{t.weekSuggestPrefsHint}</Text>
            <Toggle icon="film" label={t.weekSuggestCinema} hint={t.weekSuggestCinemaHint} checked={draft.cinema} onChange={() => setDraft({ ...draft, cinema: !draft.cinema })} />
            <Toggle icon="sparkle-star" label={t.weekSuggestTaste} hint={t.weekSuggestTasteHint} checked={draft.taste} onChange={() => setDraft({ ...draft, taste: !draft.taste })} />
          </View>
        </Sheet>
      ) : null}
      {/* ورقةُ اليوم (D-1587) — صفوفُ التقويم نفسُها: ملصقٌ · الاسم · «حلقة جديدة» · › */}
      {sheetDay ? (
        <Sheet title={`${sheetDay.weekday} ${sheetDay.day_num}`} onClose={() => setSheetDay(null)}>
          <View style={{ gap: 8 }}>
            {(byDay.get(sheetDay.date) ?? []).map((e) => {
              const url = posterFor(e.poster_path ?? null, 36);
              return (
                <Pressable
                  key={`${e.show_id}-${e.date}`}
                  onPress={() => { setSheetDay(null); onDay(e.show_id, e.kind); }}
                  accessibilityRole="link"
                  accessibilityLabel={e.title}
                  style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 12, borderWidth: 1, borderColor: tokens.border, borderStyle: e.expected ? "dashed" : "solid", backgroundColor: tokens.surface, padding: 8, opacity: pressed ? 0.5 : e.expected ? 0.6 : 1 })}
                >
                  <View style={{ width: 36, height: 54, borderRadius: 6, overflow: "hidden", backgroundColor: tokens.surface2, alignItems: "center", justifyContent: "center" }}>
                    {url ? <Image source={{ uri: url }} style={{ width: 36, height: 54 }} contentFit="cover" /> : <Icon name="tv" size={16} color={tokens.muted} />}
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text size={14} weight="500" numberOfLines={1} autoDir>{e.title}</Text>
                    <Text size={12} muted style={{ marginTop: 2 }}>{e.expected ? (expectedLabel ?? t.calEpisode) : t.calEpisode}</Text>
                  </View>
                  <Text size={16} muted>›</Text>
                </Pressable>
              );
            })}
          </View>
        </Sheet>
      ) : null}
    </View>
  );
}
