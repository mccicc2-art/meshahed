import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, BackHandler, FlatList, I18nManager, Platform, Pressable, RefreshControl, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import ReanimatedSwipeable, { type SwipeableMethods } from "react-native-gesture-handler/ReanimatedSwipeable";
import { useRouter } from "expo-router";
import { Image } from "expo-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { api, write } from "../api";
import type { MoveWatchDayBody, ToggleMovieBody, TrackResult, UnmarkEpisodesBody } from "../contracts";
import { ToastHost, type ToastHostRef } from "../HoldHost";
import { errorText } from "../community/communityActs";
import { useApp } from "../state";
import { Button, Text, TopBar } from "../ui";
import { Icon, STAR } from "../icons";
import { haptic } from "../haptics";
import { Sheet } from "../library/Sheet";
import { Chip } from "../library/Chip";
import { WhenPanel } from "../title/RateExtras";
import { suggestColors } from "../home/suggestColors";
import { useHomeDoor } from "../homeDoor";
import type { NativeRoot } from "../shell";
import { tp } from "../layout";
import { FEELING_EMOJI } from "@/core/ratingExtras";
import {
  DIARY_ALL,
  buildLines,
  dayBox,
  filterCount,
  groupMonths,
  keepWire,
  monthLabel,
  monthTotals,
  subLine,
  type DiaryFilter,
  type DiaryLine,
  type DiaryOnly,
  type DiaryPayload,
  type DiaryType,
} from "@/core/diary";

/**
 * ====== «يوميات» (🆕 T936 — أحمد ١٢ ديسمبر: «نفذ و اعتمد اليوميات»، التصميم diary12) ======
 *
 * **قائمةٌ وحدَها** بعد أن جُرّبت البطاقاتُ والتقويمُ وحُذفا («احذف خيار البطاقات و التقويم»): العادةُ عملٌ واحدٌ في اليوم أو لا
 * شيء («الأغلب بيكون عنده يوم عمل واحد او فاضي»)، فصفوفُ الملصقات تترك فراغاً والسطرُ لا يترك.
 * - رأسٌ لكلِّ شهرٍ ثابتٌ أثناء التمرير، وحصيلتُه حين يكتمل تحميلُه (شهرٌ نصفُ محمَّلٍ لا يُكتب له عدد — رقمٌ ناقصٌ كذب).
 * - مربّعُ التاريخ مرّةً لليوم، والعملُ الثاني في اليوم نفسه بلا مربّع («ب»).
 * - بجانب التقييم بترتيبٍ ثابتٍ (أحمد: «وش افضل ترتيب»): ★ ← الشعور ← القلب ← المراجعة ← الإعادة؛ الملوّنُ رأيٌ والرماديُّ فعل.
 * - الفلترُ علامةٌ بلا دائرة في الرأس («ضيف هذي العلامة بدون دائرة»)، وتصفرّ بعددها حين يُفعَّل.
 * الصفحاتُ بمؤشّر الزمن (`/me/diary`) — والفلترُ في الجهاز، فإن قلّ ما يطابقه طُلبت الصفحةُ التالية وحدَها.
 */
const PAD = tp(16, 36);
/** ارتفاعُ الملصق ٤٤×٦٦ — ومربّعُ اليوم وعمودُ النصّ بطوله (T962) */
const ROW_H = 66;
export const diaryKey = ["me:diary"] as const;

type Item = { kind: "month"; key: string; label: string; totals: string } | { kind: "line"; key: string; line: DiaryLine; first: boolean; dayEnd: boolean; inner: boolean };

export function DiaryScreen({ from }: { from: NativeRoot | "web" }) {
  const { t, tokens, locale, themeId } = useApp();
  const en = locale === "en";
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [filter, setFilter] = useState<DiaryFilter>(DIARY_ALL);
  const [sheet, setSheet] = useState(false);
  /* 🆕 T952 (أحمد ١٢ ديسمبر «٧٦ ب») — **اسحب السطرَ لإجراءَيه**: «احذف» و«اليوم» من سجلّ النشاط القديم (D-1504/1505) بطلباته نفسِها.
     السطرُ المدمجُ (حلقتان في يومٍ) يُطبَّق على حلقاته كلِّها. الحذفُ بتأكيد (لا تراجعَ بعده)، والنقلُ بلوحة «متى شاهدتها؟» (T975) */
  const qc = useQueryClient();
  const toast = useRef<ToastHostRef>(null);
  const [act, setAct] = useState<{ line: DiaryLine; mode: "remove" | "day" } | null>(null);
  const [busy, setBusy] = useState(false);
  /** T975 — اليومُ المختارُ في لوحة «غيّر يوم المشاهدة» قبل «تم»؛ الفارغُ = لم يُختر */
  const [pickDay, setPickDay] = useState("");
  const done = useCallback(async () => {
    haptic.pick();
    setAct(null);
    await Promise.all([qc.invalidateQueries({ queryKey: diaryKey }), qc.invalidateQueries({ queryKey: ["me:activity"] })]);
  }, [qc]);
  const removeLine = useCallback(
    async (l: DiaryLine) => {
      setBusy(true);
      try {
        if (l.mediaType === "movie") await write<TrackResult>("/api/v1/track/movie", { movieTmdbId: l.tmdbId, runtime: null, watched: false } satisfies ToggleMovieBody);
        /* 🆕 T954 (مراجعةُ الوكيل) — سطرُ مسلسلٍ بلا حلقاتٍ لا يُغلق كأنّه حُذف */
        else if (l.eps.length) await write<TrackResult>("/api/v1/track/episodes-unmark", { showTmdbId: l.tmdbId, episodes: l.eps } satisfies UnmarkEpisodesBody);
        else return void setAct(null);
        await done();
      } catch (e) {
        toast.current?.say(errorText(t, e), undefined, undefined, "error");
      } finally {
        setBusy(false);
      }
    },
    [done, t],
  );
  const moveLine = useCallback(
    async (l: DiaryLine, to: string) => {
      const ms = (k: string) => {
        const [y, m, d] = k.split("-").map(Number);
        return new Date(y, (m ?? 1) - 1, d ?? 1).getTime();
      };
      const shiftDays = Math.round((ms(to) - ms(l.day)) / 86_400_000);
      if (!shiftDays) return setAct(null);
      /* T975 (المدقّق) — حدُّ الخادم (`moveWatchDay`): ما بعده رسالةٌ واضحة لا خطأٌ عامّ */
      if (Math.abs(shiftDays) > 3660) return void toast.current?.say(en ? "That day is too far back." : "هذا اليوم بعيدٌ جدّاً.", undefined, undefined, "error");
      setBusy(true);
      try {
        await write<TrackResult>("/api/v1/track/history-day", { mediaType: l.mediaType, tmdbId: l.tmdbId, episodes: l.mediaType === "tv" ? l.eps : undefined, shiftDays } satisfies MoveWatchDayBody);
        await done();
      } catch (e) {
        toast.current?.say(errorText(t, e), undefined, undefined, "error");
      } finally {
        setBusy(false);
      }
    },
    [done, t, en],
  );

  const q = useInfiniteQuery({
    queryKey: diaryKey,
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) => (await api<DiaryPayload>("/api/v1/me/diary" + (pageParam ? `?before=${encodeURIComponent(pageParam)}` : ""))).data,
    getNextPageParam: (last) => last.next,
    staleTime: 60_000,
  });
  const { hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } = q;

  /* الفلترُ على المشاهدة قبل الدمج (`keepWire`) — فالسطرُ والحصيلةُ يقولان ما يطابق وحدَه */
  const shown = useMemo(() => buildLines((q.data?.pages ?? []).flatMap((p) => p.items).filter((r) => keepWire(r, filter))), [q.data, filter]);
  const items = useMemo(() => {
    const months = groupMonths(shown);
    const out: Item[] = [];
    months.forEach((m, i) => {
      /* آخرُ شهرٍ محمَّلٍ قد يكون ناقصاً ما دامت صفحةٌ تالية */
      const whole = i < months.length - 1 || !hasNextPage;
      out.push({ kind: "month", key: `m-${m.key}`, label: monthLabel(m.key, locale), totals: whole ? monthTotals(m, locale) : "" });
      /* 🆕 T954 (أحمد ١٢ ديسمبر بلقطة: «المفروض الخط يوصل للنهاية») — آخرُ سطرٍ في اليوم خطُّه بعرض الشاشة كلِّها فيفصل الأيّام،
         وما بين عملَي اليوم الواحد يبقى تحت النصّ؛ وآخرُ يومٍ في الشهر يكفيه حدُّ رأس الشهر التالي */
      m.days.forEach((d, k) => d.lines.forEach((l, j) => out.push({ kind: "line", key: l.key, line: l, first: j === 0, dayEnd: j === d.lines.length - 1 && k < m.days.length - 1, inner: j < d.lines.length - 1 })));
    });
    return out;
  }, [shown, hasNextPage, locale]);
  const sticky = useMemo(() => items.flatMap((it, i) => (it.kind === "month" ? [i] : [])), [items]);

  /* فلترٌ يقلّ ما يطابقه: تُطلب الصفحةُ التاليةُ وحدَها حتى يمتلئ ما يُرى — **بسقف ستّ صفحاتٍ لكلِّ فلتر** ثمّ زرُّ «حمّل أقدم»،
     كي لا يسحب فلترٌ نادرٌ السجلَّ كلَّه ويصطدم بحدّ الطلبات؛ ولا إعادةَ بعد خطأ (مراجعةُ T936) */
  const active = filterCount(filter);
  const onlyN = filter.only.length;
  const kindLabel: Record<Kind, string> = en ? { tv: "Series", movie: "Films", anime: "Anime" } : { tv: "مسلسلات", movie: "أفلام", anime: "أنمي" };
  /* ألوانُ النقاط من لوحة التقويم نفسِها — لا لونٌ جديد */
  const kindDot: Record<Kind, string> = { tv: tokens.accent2, movie: suggestColors(themeId).cinema, anime: suggestColors(themeId).taste };
  const auto = useRef(0);
  useEffect(() => {
    auto.current = 0;
  }, [filter]);
  const capped = active > 0 && auto.current >= 6;
  useEffect(() => {
    if (!active || shown.length >= 24 || !hasNextPage || isFetchingNextPage || isFetchNextPageError || auto.current >= 6) return;
    auto.current += 1;
    void fetchNextPage();
  }, [active, shown.length, hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage]);

  const home = useHomeDoor();
  const back = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace("/web");
  }, [router]);
  useEffect(() => {
    if (Platform.OS !== "android") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      back();
      return true;
    });
    return () => sub.remove();
  }, [back]);

  const openTitle = useCallback(
    (l: DiaryLine) => router.push({ pathname: "/title/[kind]/[id]", params: { kind: l.mediaType, id: String(l.tmdbId), from } }),
    [router, from],
  );

  const renderItem = useCallback(
    ({ item }: { item: Item }) => {
      if (item.kind === "month")
        return (
          /* 🆕 T962 (أحمد ١٢ ديسمبر: «الرمادي تبع الشهر خلّه، أقصد خطوط التحديد» · «حطّ رمز تقويم قبل») — الأرضيّةُ الرماديّةُ باقيةٌ
             تغطّي ما يمرّ تحتها وهو ثابت، وخطّا التحديد ذهبا */
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, paddingHorizontal: PAD, paddingVertical: 9, backgroundColor: tokens.surface }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Icon name="calendar" size={17} color={tokens.fg} />
              <Text size={15.5} weight="800">{item.label}</Text>
            </View>
            {item.totals ? <Text size={13} muted>{item.totals}</Text> : null}
          </View>
        );
      const l = item.line;
      const box = dayBox(l.day, locale);
      /* الزرّان في جهة النهاية (يسارَ العربيّة): السحبُ من النهاية نحو البداية يكشفهما */
      const actions = (_p: unknown, _t: unknown, m: SwipeableMethods) => (
        <View style={{ flexDirection: "row" }}>
          <Pressable onPress={() => { m.close(); setPickDay(l.day); setAct({ line: l, mode: "day" }); }} accessibilityRole="button" accessibilityLabel={t.historyMoveDay} style={{ width: 70, backgroundColor: tokens.surface2, alignItems: "center", justifyContent: "center", gap: 4 }}>
            <Icon name="calendar" size={20} color={tokens.fg} />
            <Text size={11.5} weight="700">{en ? "Day" : "اليوم"}</Text>
          </Pressable>
          <Pressable onPress={() => { m.close(); setAct({ line: l, mode: "remove" }); }} accessibilityRole="button" accessibilityLabel={t.historyRemoveAction} style={{ width: 70, backgroundColor: tokens.error, alignItems: "center", justifyContent: "center", gap: 4 }}>
            <Icon name="trash" size={20} color="#fff" />
            <Text size={11.5} weight="700" color="#fff">{en ? "Remove" : "احذف"}</Text>
          </Pressable>
        </View>
      );
      return (
        <ReanimatedSwipeable friction={2} overshootLeft={false} overshootRight={false} {...(I18nManager.isRTL ? { renderLeftActions: actions } : { renderRightActions: actions })}>
        <Pressable onPress={() => openTitle(l)} accessibilityRole="button" accessibilityLabel={`${l.title}، ${subLine(l, locale)}`} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: PAD, paddingTop: 11, paddingBottom: 12, opacity: pressed ? 0.75 : 1, backgroundColor: tokens.bg })}>
          {/* 🆕 T962 (أحمد ١٢ ديسمبر: «عاجبني ترتيبي، المشكلة في التنسيق» — التصميم diary-tidy6) — **هامشٌ واحدٌ فوق الملصق وتحته**،
              ومربّعُ اليوم بطول الملصق بأرضيّةٍ خفيفةٍ بلا حدّ، مرّةً لليوم؛ والعملُ الثاني يحفظ مكانَه فارغاً كي تصطفّ الملصقات */}
          <View style={{ width: 48, height: ROW_H, borderRadius: 12, backgroundColor: item.first ? tokens.surface : "transparent", alignItems: "center", justifyContent: "center" }}>
            {item.first ? (
              <>
                <Text size={21} weight="600" style={{ lineHeight: 24 }} maxFontSizeMultiplier={1.15}>{box.n}</Text>
                <Text size={12} muted numberOfLines={1} maxFontSizeMultiplier={1.1} style={{ marginTop: 2 }}>{box.wd}</Text>
              </>
            ) : null}
          </View>
          <View style={{ width: 44, height: ROW_H, borderRadius: 7, overflow: "hidden", backgroundColor: tokens.surface2, alignItems: "center", justifyContent: "center" }}>
            {l.poster ? <Image source={{ uri: l.poster }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" /> : <Icon name={l.mediaType === "tv" ? "tv" : "film"} size={16} color={tokens.muted} />}
          </View>
          {/* الاسمُ على حافّة الملصق العليا، والرموزُ على حافّته السفلى، والحلقةُ بينهما؛ وبلا رموزٍ يتوسّط الاسمُ والحلقةُ الملصقَ معاً.
              `minHeight` لا `height`: الخطُّ المكبَّر يمدّ السطرَ ولا يُقصّ */}
          <View style={{ flex: 1, minWidth: 0, minHeight: ROW_H, justifyContent: hasMarks(l) ? "space-between" : "center", gap: hasMarks(l) ? 0 : 5 }}>
            <Text size={16} weight="700" numberOfLines={1} style={{ lineHeight: 22, marginTop: -2 }}>{l.title}</Text>
            <Text size={14} muted numberOfLines={1} style={{ lineHeight: 18 }}>{subLine(l, locale)}</Text>
            <Marks line={l} />
          </View>
          {/* الخطُّ بين يومين بعرض الشاشة (T954)، وبين عملَي اليوم الواحد تحت النصّ وحدَه؛ ولا خطَّ فوق رأس الشهر */}
          {item.dayEnd ? (
            <View pointerEvents="none" style={{ position: "absolute", start: 0, end: 0, bottom: 0, height: 1, backgroundColor: tokens.border }} />
          ) : item.inner ? (
            <View pointerEvents="none" style={{ position: "absolute", start: PAD + 48 + 12 + 44 + 12, end: PAD, bottom: 0, height: 1, backgroundColor: tokens.border }} />
          ) : null}
        </Pressable>
        </ReanimatedSwipeable>
      );
    },
    [tokens, locale, openTitle, t, en],
  );

  const today = dayKeyNow();
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: tokens.bg }}>
      <View style={{ paddingTop: insets.top }}>
        <TopBar
          title={en ? "Diary" : "يوميات"}
          onBack={back}
          onBackLong={home}
          backLabel={t.closeLabel}
          end={
            <Pressable onPress={() => setSheet(true)} hitSlop={8} accessibilityRole="button" accessibilityLabel={en ? "Show" : "عرض"} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
              <Icon name="sliders" size={22} color={onlyN ? tokens.accent : tokens.fg} />
              {onlyN ? (
                <View style={{ position: "absolute", top: 6, end: 4, minWidth: 16, height: 16, borderRadius: 8, paddingHorizontal: 4, backgroundColor: tokens.accent, alignItems: "center", justifyContent: "center" }}>
                  <Text size={10} weight="800" color={tokens.onAccent} maxFontSizeMultiplier={1}>{String(onlyN)}</Text>
                </View>
              ) : null}
            </Pressable>
          }
        />
        {/* 🆕 T962 (أحمد ١٢ ديسمبر بلقطة التقويم: «الفلتر كذا» — «مسلسلات · أفلام · أنمي») — أزرارُ التقويم و«النشاط» نفسُها بنقطة لونها،
            بلا «الكل»: لا شيءَ مختار = الكلّ، ولمسةٌ ثانيةٌ تلغي. النوعُ خرج من ورقة الفلتر فبقي فيها «فقط» وحدَه */}
        <View style={{ flexDirection: "row", gap: 8, paddingHorizontal: PAD, paddingTop: 2, paddingBottom: 12 }}>
          {KINDS.map((k) => (
            <View key={k} style={{ flex: 1 }}>
              <Chip
                size="md"
                block
                label={kindLabel[k]}
                active={filter.type === k}
                leading={<View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: kindDot[k] }} />}
                hitSlop={{ top: 6, bottom: 6 }}
                onPress={() => {
                  haptic.pick();
                  setFilter({ ...filter, type: filter.type === k ? "all" : k });
                }}
              />
            </View>
          ))}
        </View>
      </View>

      {!q.data ? (
        q.isError ? (
          <View style={{ alignItems: "center", gap: 12, paddingTop: 48, paddingHorizontal: PAD }}>
            <Text muted style={{ textAlign: "center" }}>{t.apiInternal}</Text>
            <Button label={t.errorRetry} variant="ghost" onPress={() => void q.refetch()} />
          </View>
        ) : (
          /* هيكلٌ بشكل السطر: مربّعٌ وملصقٌ وسطران */
          <View>
            <View style={{ height: 38, backgroundColor: tokens.surface }} />
            {Array.from({ length: 7 }, (_, i) => (
              <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: PAD, paddingTop: 11, paddingBottom: 12 }}>
                <View style={{ width: 48, height: ROW_H, borderRadius: 12, backgroundColor: tokens.surface }} />
                <View style={{ width: 44, height: ROW_H, borderRadius: 7, backgroundColor: tokens.surface2 }} />
                <View style={{ flex: 1, gap: 8 }}>
                  <View style={{ height: 14, width: "70%", borderRadius: 6, backgroundColor: tokens.surface2 }} />
                  <View style={{ height: 11, width: "45%", borderRadius: 6, backgroundColor: tokens.surface2 }} />
                </View>
              </View>
            ))}
          </View>
        )
      ) : (
        <FlatList
          data={items}
          keyExtractor={(it) => it.key}
          renderItem={renderItem}
          stickyHeaderIndices={sticky}
          onEndReached={() => {
            if (hasNextPage && !isFetchingNextPage && !isFetchNextPageError) void fetchNextPage();
          }}
          onEndReachedThreshold={0.6}
          refreshControl={<RefreshControl refreshing={q.isRefetching && !q.isFetchingNextPage} onRefresh={() => void q.refetch()} tintColor={tokens.muted} />}
          contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
          ListEmptyComponent={
            hasNextPage && !capped ? (
              <ActivityIndicator color={tokens.muted} style={{ marginTop: 56 }} />
            ) : (
              <View style={{ alignItems: "center", gap: 12, paddingTop: 56, paddingHorizontal: PAD }}>
                <Text muted style={{ textAlign: "center" }}>
                  {active ? (en ? "Nothing matches what you picked." : "لا شيء يطابق ما اخترته.") : en ? "Nothing watched yet. Mark an episode or a film and it shows up here." : "لا مشاهدات بعد. علّم حلقةً أو فيلماً ويظهر هنا."}
                </Text>
                {active ? <Button label={en ? "Show all" : "اعرض الكل"} variant="ghost" onPress={() => setFilter(DIARY_ALL)} /> : null}
              </View>
            )
          }
          ListFooterComponent={
            isFetchingNextPage ? (
              <ActivityIndicator color={tokens.muted} style={{ marginVertical: 20 }} />
            ) : hasNextPage && (capped || isFetchNextPageError) ? (
              <View style={{ alignItems: "center", marginVertical: 16 }}>
                <Button label={en ? "Load older" : "حمّل الأقدم"} variant="ghost" onPress={() => void fetchNextPage()} />
              </View>
            ) : undefined
          }
        />
      )}

      {sheet ? <FilterSheet value={filter} onChange={setFilter} onClose={() => setSheet(false)} /> : null}
      {act?.mode === "day" ? (
        /* 🆕 T975 (أحمد ١٢ ديسمبر: «صندوق تعديل اليوم خلّه يفتح نفس الصندوق في التقييم تبع تحديد التاريخ وهو يختار») — كانت سبعَ رقاقاتٍ
           لآخر أسبوع؛ صارت لوحةَ «متى شاهدتها؟» نفسَها (`WhenPanel`): «اليوم · أمس · تاريخ آخر» وشريطُ الأيّام والشهرُ والسنة — بلا صفّ
           الوقت (`dayOnly`) لأنّ الساعة تبقى كما هي. الاختيارُ لا يُرسَل حتى «تم» */
        <Sheet title={t.historyMoveDay} onClose={() => setAct(null)}>
          <Text size={13} muted style={{ lineHeight: 20, marginBottom: 14 }}>{t.historyMoveDayHint}</Text>
          <View pointerEvents={busy ? "none" : "auto"} style={{ opacity: busy ? 0.6 : 1 }}>
          <WhenPanel inline dayOnly value={act.line.day === today ? null : noonIso(act.line.day)} onDone={(iso) => setPickDay(iso === null ? today : iso ? localKey(new Date(iso)) : "")} />
          </View>
          <View style={{ marginTop: 18 }}>
            <Button label={t.whenDone} busy={busy} disabled={!pickDay} onPress={() => void moveLine(act.line, pickDay)} />
          </View>
        </Sheet>
      ) : act?.mode === "remove" ? (
        <Sheet title={t.historyRemoveAction} onClose={() => setAct(null)} placement="center">
          <Text size={13} muted style={{ lineHeight: 20, marginBottom: 16 }}>{t.historyRemoveConfirm}</Text>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Button label={t.cancelLabel} variant="ghost" onPress={() => setAct(null)} />
            <View style={{ flex: 1 }}>
              <Button label={t.historyRemoveAction} variant="danger" busy={busy} onPress={() => void removeLine(act.line)} />
            </View>
          </View>
        </Sheet>
      ) : null}
      <ToastHost hostRef={toast} bottom={insets.bottom + 24} />
    </GestureHandlerRootView>
  );
}

/** اليومُ بساعة القارئ — مفتاحُ `DiaryLine.day` نفسُه */
function dayKeyNow(): string {
  return localKey(new Date());
}
function localKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
/** ظهرُ يومِ السطر بساعة القارئ — تقرؤه اللوحةُ لتفتح على يومه («أمس» أو «تاريخ آخر» بيومه مختاراً) */
function noonIso(key: string): string {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1, 12).toISOString();
}

function hasMarks(l: DiaryLine): boolean {
  return l.rating != null || !!l.feeling || l.fav || l.reviewed || l.rewatch;
}

/** بجانب التقييم بترتيبٍ ثابت — ما غاب يُطوى ولا يترك فراغاً، والترتيبُ لا يتبدّل فتتعلّمه العين.
 *  🆕 T962: أكبرُ (١٥)، وعلى حافّة الملصق السفلى؛ **اللونُ للتقييم والقلب وحدهما** والمراجعةُ والإعادةُ رماديّتان («جميل ومريح للنظر») */
function Marks({ line: l }: { line: DiaryLine }) {
  const { tokens } = useApp();
  if (!hasMarks(l)) return null;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 18 }}>
      {l.rating != null ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <Icon name="star-filled" size={15} color={STAR} />
          <Text size={15} weight="800" color={tokens.accent} style={{ lineHeight: 18 }} maxFontSizeMultiplier={1.2}>{String(l.rating)}</Text>
        </View>
      ) : null}
      {l.feeling ? <Text size={15} style={{ lineHeight: 18 }} maxFontSizeMultiplier={1}>{FEELING_EMOJI[l.feeling]}</Text> : null}
      {l.fav ? <Icon name="heart-filled" size={15} color={tokens.error} /> : null}
      {l.reviewed ? <Icon name="review-lines" size={16} color={tokens.muted} /> : null}
      {l.rewatch ? <Icon name="repeat" size={15} color={tokens.muted} /> : null}
    </View>
  );
}

type Kind = Exclude<DiaryType, "all">;
const KINDS: Kind[] = ["tv", "movie", "anime"];
const ONLY: DiaryOnly[] = ["rated", "reviewed", "rewatch"];

function FilterSheet({ value, onChange, onClose }: { value: DiaryFilter; onChange: (f: DiaryFilter) => void; onClose: () => void }) {
  const { locale } = useApp();
  const en = locale === "en";
  const onlyLabel: Record<DiaryOnly, string> = en
    ? { rated: "Rated", reviewed: "Reviewed", rewatch: "Rewatched" }
    : { rated: "ما قيّمته", reviewed: "ما كتبت عنه مراجعة", rewatch: "ما أعدت مشاهدته" };
  return (
    <Sheet title={en ? "Show" : "عرض"} onClose={onClose}>
      <Text size={13} weight="800" style={{ marginBottom: 8 }}>{en ? "Only" : "فقط"}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {ONLY.map((k) => {
          const on = value.only.includes(k);
          return (
            <Chip
              key={k}
              size="md"
              label={onlyLabel[k]}
              active={on}
              onPress={() => {
                haptic.pick();
                onChange({ ...value, only: on ? value.only.filter((x) => x !== k) : [...value.only, k] });
              }}
            />
          );
        })}
      </View>
      {value.only.length ? (
        <View style={{ marginTop: 18 }}>
          <Button label={en ? "Clear" : "إلغاء"} variant="ghost" onPress={() => onChange({ ...value, only: [] })} />
        </View>
      ) : null}
    </Sheet>
  );
}
