import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, BackHandler, FlatList, Platform, Pressable, RefreshControl, View } from "react-native";
import { useRouter } from "expo-router";
import { Image } from "expo-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useInfiniteQuery } from "@tanstack/react-query";
import { api } from "../api";
import { useApp } from "../state";
import { Button, Text, TopBar } from "../ui";
import { Icon } from "../icons";
import { haptic } from "../haptics";
import { Sheet } from "../library/Sheet";
import { Segmented } from "../library/ToolsSheet";
import { Chip } from "../library/Chip";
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
export const diaryKey = ["me:diary"] as const;

type Item = { kind: "month"; key: string; label: string; totals: string } | { kind: "line"; key: string; line: DiaryLine; first: boolean };

export function DiaryScreen({ from }: { from: NativeRoot | "web" }) {
  const { t, tokens, locale } = useApp();
  const en = locale === "en";
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [filter, setFilter] = useState<DiaryFilter>(DIARY_ALL);
  const [sheet, setSheet] = useState(false);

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
      for (const d of m.days) d.lines.forEach((l, j) => out.push({ kind: "line", key: l.key, line: l, first: j === 0 }));
    });
    return out;
  }, [shown, hasNextPage, locale]);
  const sticky = useMemo(() => items.flatMap((it, i) => (it.kind === "month" ? [i] : [])), [items]);

  /* فلترٌ يقلّ ما يطابقه: تُطلب الصفحةُ التاليةُ وحدَها حتى يمتلئ ما يُرى — **بسقف ستّ صفحاتٍ لكلِّ فلتر** ثمّ زرُّ «حمّل أقدم»،
     كي لا يسحب فلترٌ نادرٌ السجلَّ كلَّه ويصطدم بحدّ الطلبات؛ ولا إعادةَ بعد خطأ (مراجعةُ T936) */
  const active = filterCount(filter);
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
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, paddingHorizontal: PAD, paddingVertical: 8, backgroundColor: tokens.surface, borderTopWidth: 1, borderBottomWidth: 1, borderColor: tokens.border }}>
            <Text size={13.5} weight="800">{item.label}</Text>
            {item.totals ? <Text size={12} muted>{item.totals}</Text> : null}
          </View>
        );
      const l = item.line;
      const box = dayBox(l.day, locale);
      return (
        <Pressable onPress={() => openTitle(l)} accessibilityRole="button" accessibilityLabel={`${l.title}، ${subLine(l, locale)}`} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: PAD, paddingTop: 9, opacity: pressed ? 0.75 : 1 })}>
          {/* مربّعُ التاريخ مرّةً لليوم؛ والعملُ الثاني يحفظ مكانَه فارغاً كي تصطفّ الملصقات */}
          <View style={{ width: 44, height: 50, borderRadius: 9, borderWidth: item.first ? 1 : 0, borderColor: tokens.border, alignItems: "center", justifyContent: "center" }}>
            {item.first ? (
              <>
                <Text size={20} weight="600" style={{ lineHeight: 22 }} maxFontSizeMultiplier={1.2}>{box.n}</Text>
                <Text size={10} muted numberOfLines={1} maxFontSizeMultiplier={1.1}>{box.wd}</Text>
              </>
            ) : null}
          </View>
          <View style={{ width: 44, aspectRatio: 2 / 3, borderRadius: 7, overflow: "hidden", backgroundColor: tokens.surface2, alignItems: "center", justifyContent: "center" }}>
            {l.poster ? <Image source={{ uri: l.poster }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" /> : <Icon name={l.mediaType === "tv" ? "tv" : "film"} size={16} color={tokens.muted} />}
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 2, paddingBottom: 9, borderBottomWidth: 1, borderBottomColor: tokens.border, minHeight: 75, justifyContent: "center" }}>
            <Text size={15} weight="800" numberOfLines={1}>{l.title}</Text>
            <Text size={12} muted numberOfLines={1}>{subLine(l, locale)}</Text>
            <Marks line={l} />
          </View>
        </Pressable>
      );
    },
    [tokens, locale, openTitle],
  );

  return (
    <View style={{ flex: 1, backgroundColor: tokens.bg }}>
      <View style={{ paddingTop: insets.top }}>
        <TopBar
          title={en ? "Diary" : "يوميات"}
          onBack={back}
          onBackLong={home}
          backLabel={t.closeLabel}
          end={
            <Pressable onPress={() => setSheet(true)} hitSlop={8} accessibilityRole="button" accessibilityLabel={en ? "Show" : "عرض"} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
              <Icon name="sliders" size={22} color={active ? tokens.accent : tokens.fg} />
              {active ? (
                <View style={{ position: "absolute", top: 6, end: 4, minWidth: 16, height: 16, borderRadius: 8, paddingHorizontal: 4, backgroundColor: tokens.accent, alignItems: "center", justifyContent: "center" }}>
                  <Text size={10} weight="800" color={tokens.onAccent} maxFontSizeMultiplier={1}>{String(active)}</Text>
                </View>
              ) : null}
            </Pressable>
          }
        />
      </View>

      {!q.data ? (
        q.isError ? (
          <View style={{ alignItems: "center", gap: 12, paddingTop: 48, paddingHorizontal: PAD }}>
            <Text muted style={{ textAlign: "center" }}>{t.apiInternal}</Text>
            <Button label={t.errorRetry} variant="ghost" onPress={() => void q.refetch()} />
          </View>
        ) : (
          /* هيكلٌ بشكل السطر: مربّعٌ وملصقٌ وسطران */
          <View style={{ paddingTop: 8 }}>
            <View style={{ height: 34, backgroundColor: tokens.surface }} />
            {Array.from({ length: 7 }, (_, i) => (
              <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: PAD, paddingTop: 12 }}>
                <View style={{ width: 44, height: 50, borderRadius: 9, backgroundColor: tokens.surface2 }} />
                <View style={{ width: 44, aspectRatio: 2 / 3, borderRadius: 7, backgroundColor: tokens.surface2 }} />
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
    </View>
  );
}

/** بجانب التقييم بترتيبٍ ثابت — ما غاب يُطوى ولا يترك فراغاً، والترتيبُ لا يتبدّل فتتعلّمه العين */
function Marks({ line: l }: { line: DiaryLine }) {
  const { tokens } = useApp();
  if (l.rating == null && !l.feeling && !l.fav && !l.reviewed && !l.rewatch) return null;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 2 }}>
      {l.rating != null ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
          <Icon name="star-filled" size={13} color={tokens.accent} />
          <Text size={12.5} weight="800" color={tokens.accent} maxFontSizeMultiplier={1.2}>{String(l.rating)}</Text>
        </View>
      ) : null}
      {l.feeling ? <Text size={13} maxFontSizeMultiplier={1}>{FEELING_EMOJI[l.feeling]}</Text> : null}
      {l.fav ? <Icon name="heart-filled" size={13} color={tokens.error} /> : null}
      {l.reviewed ? <Icon name="review-lines" size={14} color={tokens.muted} /> : null}
      {l.rewatch ? <Icon name="repeat" size={13} color={tokens.muted} /> : null}
    </View>
  );
}

const TYPES: DiaryType[] = ["all", "tv", "movie", "anime"];
const ONLY: DiaryOnly[] = ["rated", "reviewed", "rewatch"];

function FilterSheet({ value, onChange, onClose }: { value: DiaryFilter; onChange: (f: DiaryFilter) => void; onClose: () => void }) {
  const { locale } = useApp();
  const en = locale === "en";
  const typeLabel: Record<DiaryType, string> = en ? { all: "All", tv: "Series", movie: "Films", anime: "Anime" } : { all: "الكل", tv: "المسلسلات", movie: "الأفلام", anime: "الأنمي" };
  const onlyLabel: Record<DiaryOnly, string> = en
    ? { rated: "Rated", reviewed: "Reviewed", rewatch: "Rewatched" }
    : { rated: "ما قيّمته", reviewed: "ما كتبت عنه مراجعة", rewatch: "ما أعدت مشاهدته" };
  return (
    <Sheet title={en ? "Show" : "عرض"} onClose={onClose}>
      <Text size={13} weight="800" style={{ marginBottom: 8 }}>{en ? "Type" : "النوع"}</Text>
      <Segmented
        items={TYPES.map((k) => ({ id: k, label: typeLabel[k] }))}
        value={value.type}
        onChange={(v) => {
          haptic.pick();
          onChange({ ...value, type: v as DiaryType });
        }}
      />
      <Text size={13} weight="800" style={{ marginTop: 18, marginBottom: 8 }}>{en ? "Only" : "فقط"}</Text>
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
      {filterCount(value) ? (
        <View style={{ marginTop: 18 }}>
          <Button label={en ? "Show all" : "اعرض الكل"} variant="ghost" onPress={() => onChange(DIARY_ALL)} />
        </View>
      ) : null}
    </Sheet>
  );
}
