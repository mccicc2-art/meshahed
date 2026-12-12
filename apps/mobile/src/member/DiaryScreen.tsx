import { MarkLines, MarkStar, starFor } from "./TitleMarkBadge";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, BackHandler, FlatList, I18nManager, Platform, Pressable, RefreshControl, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import ReanimatedSwipeable, { type SwipeableMethods } from "react-native-gesture-handler/ReanimatedSwipeable";
import Reanimated, { useAnimatedReaction, useAnimatedStyle, withTiming, type SharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useRouter } from "expo-router";
import { Image } from "expo-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { keepPreviousData, useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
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
import { DiaryFilterSheet } from "./DiaryFilterSheet";
import { suggestColors } from "../home/suggestColors";
import { useHomeDoor } from "../homeDoor";
import type { NativeRoot } from "../shell";
import { tp } from "../layout";
import { FEELING_EMOJI } from "@/core/ratingExtras";
import {
  DIARY_ALL,
  buildLines,
  dayBox,
  diaryServerKey,
  filterCount,
  sheetCount,
  groupMonths,
  keepWire,
  monthLabel,
  monthTotals,
  subLine,
  type DiaryFilter,
  type DiaryLine,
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

  /* 🆕 T975 — السنةُ والترتيبُ من الخادم: كلُّ اختيارٍ سجلٌّ مستقلٌّ في الكاش (`diaryKey` بادئتُه فيُبطَل كلُّه بعد كلِّ تعديل) */
  const srv = diaryServerKey(filter);
  const q = useInfiniteQuery({
    queryKey: [...diaryKey, srv],
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) => {
      const sp = new URLSearchParams();
      if (pageParam) sp.set("before", pageParam);
      if (filter.year != null) sp.set("year", String(filter.year));
      if (filter.order === "asc") sp.set("order", "asc");
      const qs = sp.toString();
      return (await api<DiaryPayload>("/api/v1/me/diary" + (qs ? `?${qs}` : ""))).data;
    },
    getNextPageParam: (last) => last.next,
    /* تبديلُ السنة أو الترتيب يُبقي القائمةَ السابقة حتى تصل الجديدة — لا هيكلٌ رماديٌّ بين اختيارين (المراجع) */
    placeholderData: keepPreviousData,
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
  const onlyN = sheetCount(filter);
  /* ملصقٌ لكلِّ سنةٍ ممّا حُمِّل **قبل الفلتر** (المراجع): بعد اختيار سنةٍ لا تفقد البقيّةُ ملصقاتها. ويُحفظ ما عُرف عبر الطلبات */
  const posters = useRef<Record<number, string | null>>({});
  const yearPoster = useMemo(() => {
    const out = posters.current;
    for (const r of (q.data?.pages ?? []).flatMap((p) => p.items)) {
      const y = new Date(r.at).getFullYear();
      if (!out[y] && r.poster) out[y] = r.poster;
    }
    return { ...out };
  }, [q.data]);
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
      /* 🆕 T975 (أحمد ١٢ ديسمبر بتسجيل: «شريط السحب يحتاج تحسين ويكون نفس شعور التطبيقات الأخرى» ثمّ «سحب السطر أ» — كتطبيق البريد):
         **مربّعُ اليوم ثابتٌ** خارج السحب — كان يُسحب مع السطر فيختلّ عمودُ الأيّام — والملصقُ والنصُّ وحدهما ينزاحان (`SwipeLine`) */
      return (
        <View style={{ flexDirection: "row", alignItems: "center", paddingStart: PAD, backgroundColor: tokens.bg }}>
          {/* 🆕 T962 (أحمد ١٢ ديسمبر: «عاجبني ترتيبي، المشكلة في التنسيق» — التصميم diary-tidy6) — **هامشٌ واحدٌ فوق الملصق وتحته**،
              ومربّعُ اليوم بطول الملصق بأرضيّةٍ خفيفةٍ بلا حدّ، مرّةً لليوم؛ والعملُ الثاني يحفظ مكانَه فارغاً كي تصطفّ الملصقات */}
          <Pressable onPress={() => openTitle(l)} accessible={false} style={{ width: 48, height: ROW_H, borderRadius: 12, backgroundColor: item.first ? tokens.surface : "transparent", alignItems: "center", justifyContent: "center" }}>
            {item.first ? (
              <>
                <Text size={21} weight="600" style={{ lineHeight: 24 }} maxFontSizeMultiplier={1.15}>{box.n}</Text>
                <Text size={12} muted numberOfLines={1} maxFontSizeMultiplier={1.1} style={{ marginTop: 2 }}>{box.wd}</Text>
              </>
            ) : null}
          </Pressable>
          <SwipeLine onDay={() => { setPickDay(l.day); setAct({ line: l, mode: "day" }); }} onRemove={() => setAct({ line: l, mode: "remove" })}>
            {/* قارئُ الشاشة لا يسحب: الإجراءان فعلان للسطر نفسه (المراجع). والضغطُ يغيّر الأرضيّةَ لا الشفافيّة — الشفافيّةُ تُظهر الأحمرَ تحته */}
            <Pressable
              onPress={() => openTitle(l)}
              accessibilityRole="button"
              accessibilityLabel={`${l.title}، ${subLine(l, locale)}`}
              accessibilityActions={[{ name: "day", label: t.historyMoveDay }, { name: "remove", label: t.historyRemoveAction }]}
              onAccessibilityAction={(e) => {
                if (e.nativeEvent.actionName === "day") {
                  setPickDay(l.day);
                  setAct({ line: l, mode: "day" });
                } else if (e.nativeEvent.actionName === "remove") setAct({ line: l, mode: "remove" });
              }}
              style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingStart: 12, paddingEnd: PAD, paddingTop: 11, paddingBottom: 12, backgroundColor: pressed ? tokens.surface : tokens.bg })}
            >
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
              {/* الخطُّ بين عملَي اليوم الواحد تحت النصّ وحدَه — داخلَ ما ينزاح فيتحرّك معه */}
              {item.inner ? <View pointerEvents="none" style={{ position: "absolute", start: 12 + 44 + 12, end: PAD, bottom: 0, height: 1, backgroundColor: tokens.border }} /> : null}
            </Pressable>
          </SwipeLine>
          {/* الخطُّ بين يومين بعرض الشاشة (T954)؛ ولا خطَّ فوق رأس الشهر */}
          {item.dayEnd ? <View pointerEvents="none" style={{ position: "absolute", start: 0, end: 0, bottom: 0, height: 1, backgroundColor: tokens.border }} /> : null}
        </View>
      );
    },
    [tokens, locale, openTitle, t],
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
            <Pressable onPress={() => setSheet(true)} hitSlop={8} accessibilityRole="button" accessibilityLabel={en ? "Filter" : "التصفية"} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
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
          onScrollBeginDrag={() => openRow.current?.close()}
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
                <Button label={filter.order === "asc" ? (en ? "Load more" : "حمّل المزيد") : en ? "Load older" : "حمّل الأقدم"} variant="ghost" onPress={() => void fetchNextPage()} />
              </View>
            ) : undefined
          }
        />
      )}

      {sheet ? (
        <DiaryFilterSheet
          value={filter}
          yearPoster={yearPoster}
          onApply={(f) => {
            setFilter(f);
            setSheet(false);
          }}
          onClose={() => setSheet(false)}
        />
      ) : null}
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

/** عرضُ كلِّ زرٍّ خلف السطر (T975 — كان ٧٠) */
const ACT = 80;

/**
 * 🆕 T975 (أحمد ١٢ ديسمبر «سحب السطر أ» — كتطبيق البريد في الآيفون): ما ينزاح من سطر «يوميات» وزرّاه خلفه.
 * - **الزرّان بطول السطر** خلف حافّة النهاية (يسارَ العربيّة)، و«احذف» على الحافّة نفسِها و«اليوم» بجانبه.
 * - **يثبت مفتوحاً بعد ثلثَي زرّ** (لا نصف العرض كاملاً كما كان) ويعود بنابض المكتبة؛ والاحتكاكُ ١ لا ٢ فيتبع الإصبعَ كما هو.
 * - **السحبةُ الطويلة** (أكثرُ من نصف العرض): الأحمرُ يملأ ما انكشف ويختفي «اليوم» واهتزازةٌ عند تجاوز الحدّ — والإفلاتُ بعدها
 *   يفتح تأكيدَ الحذف (لا حذفَ بلا سؤال: لا تراجعَ بعده). والرجوعُ تحت الحدّ قبل الإفلات يلغيها كما في البريد.
 * - الزرّان في `direction: ltr` كي يكون «اليسارُ» يساراً فعلاً — الواجهةُ العربيّةُ تقلب `left` و`right`.
 */
/** الصفُّ المفتوحُ الآن — كالبريد: فتحُ صفٍّ أو تمريرُ القائمة يغلقه (المراجع) */
const openRow: { current: SwipeableMethods | null } = { current: null };

function SwipeLine({ children, onDay, onRemove }: { children: React.ReactNode; onDay: () => void; onRemove: () => void }) {
  const ref = useRef<SwipeableMethods>(null);
  const past = useRef(false);
  const [w, setW] = useState(0);
  /* السطرُ بلا عرضٍ مقيسٍ بعد: حدٌّ لا يُبلغ فلا تُطلق السحبةُ الطويلةُ خطأً */
  const full = w > 0 ? Math.max(ACT * 2 + 40, w * 0.55) : 100_000;
  const cross = useCallback((on: boolean) => {
    past.current = on;
    if (on) haptic.pick();
  }, []);
  const left = I18nManager.isRTL;
  const actions = (_p: SharedValue<number>, drag: SharedValue<number>) => <LineActions drag={drag} full={full} left={left} onCross={cross} onDay={() => { ref.current?.close(); onDay(); }} onRemove={() => { ref.current?.close(); onRemove(); }} />;
  return (
    <View style={{ flex: 1, minWidth: 0 }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      <ReanimatedSwipeable
        ref={ref}
        friction={1}
        overshootFriction={1}
        {...(left ? { overshootLeft: true, leftThreshold: ACT * 0.66, renderLeftActions: actions } : { overshootRight: true, rightThreshold: ACT * 0.66, renderRightActions: actions })}
        onSwipeableOpenStartDrag={() => {
          if (openRow.current && openRow.current !== ref.current) openRow.current.close();
        }}
        onSwipeableOpen={() => {
          openRow.current = ref.current;
        }}
        onSwipeableClose={() => {
          if (openRow.current === ref.current) openRow.current = null;
        }}
        onSwipeableWillOpen={() => {
          if (!past.current) return;
          past.current = false;
          ref.current?.close();
          onRemove();
        }}
      >
        {children}
      </ReanimatedSwipeable>
    </View>
  );
}

function LineActions({ drag, full, left, onCross, onDay, onRemove }: { drag: SharedValue<number>; full: number; left: boolean; onCross: (on: boolean) => void; onDay: () => void; onRemove: () => void }) {
  const { t, tokens, locale } = useApp();
  const en = locale === "en";
  useAnimatedReaction(
    () => Math.abs(drag.value) > full,
    (now, prev) => {
      if (prev !== null && now !== prev) scheduleOnRN(onCross, now);
    },
    [full, onCross],
  );
  /* الأحمرُ يملأ كلَّ ما انكشف من الحافّة — فالسحبةُ الطويلة تبدو زرّاً واحداً يتمدّد */
  /* تحت الحدّ: الأحمرُ خلف «احذف» وحدَه فلا يظهر شريطٌ أحمرُ بين «اليوم» والسطر (المراجع)؛ فوقه: يملأ كلَّ ما انكشف */
  const fill = useAnimatedStyle(() => ({ width: Math.abs(drag.value) > full ? Math.abs(drag.value) : ACT }));
  const day = useAnimatedStyle(() => ({ opacity: withTiming(Math.abs(drag.value) > full ? 0 : 1, { duration: 120 }) }));
  const removeBtn = (
    <Pressable key="rm" onPress={onRemove} accessibilityRole="button" accessibilityLabel={t.historyRemoveAction} style={{ width: ACT, alignItems: "center", justifyContent: "center", gap: 5 }}>
      <Icon name="trash" size={21} color="#fff" />
      <Text size={12} weight="700" color="#fff">{en ? "Remove" : "احذف"}</Text>
    </Pressable>
  );
  const dayBtn = (
    <Reanimated.View key="day" style={[{ width: ACT, backgroundColor: tokens.surface2 }, day]}>
      <Pressable onPress={onDay} accessibilityRole="button" accessibilityLabel={t.historyMoveDay} style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 5 }}>
        <Icon name="calendar" size={21} color={tokens.fg} />
        <Text size={12} weight="700">{en ? "Day" : "اليوم"}</Text>
      </Pressable>
    </Reanimated.View>
  );
  return (
    <View style={{ flexDirection: "row", direction: "ltr", width: ACT * 2 }}>
      <Reanimated.View pointerEvents="none" style={[{ position: "absolute", top: 0, bottom: 0, backgroundColor: tokens.error }, left ? { left: 0 } : { right: 0 }, fill]} />
      {left ? [removeBtn, dayBtn] : [dayBtn, removeBtn]}
    </View>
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
 *  🆕 T962: أكبرُ (١٥)، وعلى حافّة الملصق السفلى؛ **اللونُ للتقييم والقلب وحدهما** والإعادةُ رماديّة («جميل ومريح للنظر»)؛
 *  والمراجعةُ بيضاءُ (لونُ الكتابة) منذ T989 */
function Marks({ line: l }: { line: DiaryLine }) {
  const { tokens } = useApp();
  if (!hasMarks(l)) return null;
  return (
    /* 🆕 T989 (أحمد ١٢ ديسمبر بلقطات: «النجمةُ يسار والرقمُ يمين ثمّ الأشياءُ الّتي بعده يمين الرقم» · «علامةُ المراجعة بيضاءُ دائماً» ·
       «أ»: النجمةُ بارتفاع الرقم) — الصفُّ بجهةٍ ثابتة (`direction: ltr`) فلا تقلبه العربيّة، ويبقى في جهة البداية بعرض محتواه
       (`alignSelf`). والنجمةُ مرسومةٌ (`MarkStar`) لا أيقونةً: أيقونةُ PNG بهامشها الداخليّ كانت تنزل نحو نقطةٍ ونصف تحت الرقم */
    <View style={{ flexDirection: "row", direction: "ltr", alignSelf: "flex-start", alignItems: "center", gap: 10, minHeight: 18 }}>
      {l.rating != null ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <MarkStar color={STAR} size={starFor(15)} />
          <Text size={15} weight="800" color={tokens.accent} style={{ fontVariant: ["tabular-nums"] }} maxFontSizeMultiplier={1.2}>{String(l.rating)}</Text>
        </View>
      ) : null}
      {/* 🆕 T992 (أحمد ١٢ ديسمبر بلقطة اليوميات: «راس الإيموجي مو ظاهر كامل») — سطرُ ١٨ كان يقصّ رأسَ الوجه على الآيفون: الإيموجي يعلو
          فوق مقاس خطّه. ٢٢ تتّسع له كاملاً، والصفُّ يتوسّط (`alignItems`) فلا ينزل الوجهُ عن الرقم */}
      {l.feeling ? <Text size={15} style={{ lineHeight: 22 }} maxFontSizeMultiplier={1}>{FEELING_EMOJI[l.feeling]}</Text> : null}
      {l.fav ? <Icon name="heart-filled" size={15} color={tokens.error} /> : null}
      {l.reviewed ? <MarkLines color={tokens.fg} size={starFor(15)} /> : null}
      {l.rewatch ? <Icon name="repeat" size={15} color={tokens.muted} /> : null}
    </View>
  );
}

type Kind = Exclude<DiaryType, "all">;
const KINDS: Kind[] = ["tv", "movie", "anime"];
