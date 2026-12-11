import React, { useCallback, useEffect, useMemo, useState } from "react";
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
import { Chip } from "../library/Chip";
import { useHomeDoor } from "../homeDoor";
import { suggestColors } from "../home/suggestColors";
import type { NativeRoot } from "../shell";
import { tp } from "../layout";
import { FEELING_EMOJI } from "@/core/ratingExtras";
import { plainReview } from "@/core/reviewMarkup";
import {
  FEED_KINDS,
  buildFeed,
  dayHead,
  episodeTag,
  groupFeedDays,
  localDay,
  timeLine,
  worksWord,
  type FeedCounts,
  type FeedEvent,
  type FeedKind,
  type FeedPayload,
} from "@/core/activityFeed";

/**
 * ====== «النشاط» سجلّاً زمنيّاً (🆕 T937 — أحمد ١٢ ديسمبر: «٦٦ ل١» ثمّ «ممتاز نفذ»، التصميم activity5) ======
 *
 * - **أزرارُ التقويم نفسُها** (`Chip` بنقطة اللون، عريضةٌ متساوية) **بلا «الكل»**: لا شيءَ مختارٌ = الكل، ولمسةٌ تختار نوعاً ولمسةٌ
 *   ثانيةٌ تلغيه (`CalendarScreen` حرفاً). وبجانب كلِّ زرٍّ عددُه من الخادم.
 * - **خطٌّ زمنيٌّ** في جهة البداية، وعلامةُ كلِّ حدثٍ محاطةٌ بلون نقطة زرِّه — فتربط العينُ الزرَّ بأحداثه. الألوانُ ألوانُ التقويم
 *   (`accent2` · `suggestColors`) لا لونٌ جديد. والمراجعةُ سطران، والوقتُ بشكلٍ واحد («اليوم 3:10 م»).
 * - المشاهداتُ ليست هنا: صارت «يوميات» (T936).
 */
const PAD = tp(16, 36);
const RAIL = 30;

type Row = { t: "day"; key: string; label: string; sub: string } | { t: "ev"; key: string; ev: FeedEvent };

export function ActivityFeedScreen({ from }: { from: NativeRoot | "web" }) {
  const { t, tokens, locale, me, themeId } = useApp();
  const en = locale === "en";
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [kind, setKind] = useState<FeedKind | null>(null);
  const [counts, setCounts] = useState<FeedCounts | null>(null);

  const q = useInfiniteQuery({
    queryKey: ["me:activity-feed", kind ?? "all"],
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) => {
      const qs = [kind ? `kind=${kind}` : "", pageParam ? `before=${encodeURIComponent(pageParam)}` : ""].filter(Boolean).join("&");
      return (await api<FeedPayload>("/api/v1/me/activity-feed" + (qs ? `?${qs}` : ""))).data;
    },
    getNextPageParam: (last) => last.next,
    staleTime: 60_000,
  });
  const { hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } = q;
  /* الأعدادُ تأتي مع أوّل صفحةٍ لأيِّ زرّ — والزرُّ المختارُ لا يُفرغ أعدادَ الآخرَين */
  const firstCounts = q.data?.pages[0]?.counts;
  useEffect(() => {
    if (firstCounts) setCounts(firstCounts);
  }, [firstCounts]);

  const CAT: Record<FeedKind, string> = { rate: tokens.accent2, review: suggestColors(themeId).cinema, list: suggestColors(themeId).taste };
  const label: Record<FeedKind, string> = en ? { rate: "Ratings", review: "Reviews", list: "Lists" } : { rate: "تقييمات", review: "مراجعات", list: "قوائم" };

  const today = localDay(new Date().toISOString());
  const rows = useMemo(() => {
    const out: Row[] = [];
    for (const d of groupFeedDays(buildFeed((q.data?.pages ?? []).flatMap((p) => p.items)))) {
      const h = dayHead(d.key, today, locale);
      out.push({ t: "day", key: `d-${d.key}`, label: h.label, sub: h.sub });
      for (const ev of d.events) out.push({ t: "ev", key: ev.key, ev });
    }
    return out;
  }, [q.data, today, locale]);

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

  const open = useCallback(
    (e: FeedEvent) => {
      if (e.kind === "list" && e.listId) return void router.push({ pathname: "/list/[id]", params: { id: e.listId, from } });
      if (e.kind === "review" && e.season != null && e.episode != null)
        return void router.push({ pathname: "/episode/[id]/[s]/[e]", params: { id: String(e.tmdbId), s: String(e.season), e: String(e.episode), from: "library" } });
      if (e.kind === "review" && me) return void router.push({ pathname: "/review/[kind]/[id]/[user]", params: { kind: e.mediaType, id: String(e.tmdbId), user: me.id, from } });
      router.push({ pathname: "/title/[kind]/[id]", params: { kind: e.mediaType, id: String(e.tmdbId), from } });
    },
    [router, from, me],
  );

  const renderItem = useCallback(
    ({ item, index }: { item: Row; index: number }) => {
      const last = index === rows.length - 1;
      /* الخطُّ في جهة البداية يمرّ خلف كلِّ صفٍّ ويقف عند آخر حدث */
      const rail = <View style={{ position: "absolute", start: PAD + RAIL / 2 - 1, top: 0, ...(last ? { height: 26 } : { bottom: 0 }), width: 2, backgroundColor: tokens.border }} />;
      if (item.t === "day")
        return (
          <View style={{ paddingHorizontal: PAD, paddingTop: index ? 14 : 6, paddingBottom: 6 }}>
            {rail}
            <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6, paddingStart: RAIL + 10 }}>
              <Text size={14} weight="800">{item.label}</Text>
              <Text size={12} muted>{item.sub}</Text>
            </View>
          </View>
        );
      const e = item.ev;
      const c = CAT[e.kind];
      const ep = episodeTag(e, locale);
      return (
        <View style={{ paddingHorizontal: PAD, paddingVertical: 4 }}>
          {rail}
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
            <View style={{ width: RAIL, alignItems: "center", paddingTop: 10 }}>
              <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: c, backgroundColor: tokens.surface, alignItems: "center", justifyContent: "center" }}>
                <Icon name={e.kind === "rate" ? "star-filled" : e.kind === "review" ? "review-lines" : "plus"} size={12} color={c} />
              </View>
            </View>
            <Pressable
              onPress={() => open(e)}
              accessibilityRole="button"
              style={({ pressed }) => ({ flex: 1, flexDirection: "row", gap: 10, padding: 10, borderRadius: 14, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface, opacity: pressed ? 0.8 : 1 })}
            >
              {e.kind !== "list" ? (
                <View style={{ width: 46, aspectRatio: 2 / 3, borderRadius: 7, overflow: "hidden", backgroundColor: tokens.surface2, alignItems: "center", justifyContent: "center" }}>
                  {e.poster ? <Image source={{ uri: e.poster }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" /> : <Icon name={e.mediaType === "tv" ? "tv" : "film"} size={16} color={tokens.muted} />}
                </View>
              ) : null}
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                {e.kind === "list" ? (
                  <Text size={13.5} numberOfLines={2}>
                    {en ? "Added " : "أضفت "}
                    <Text size={13.5} weight="800">{e.works.length === 1 ? e.works[0].title : worksWord(e.works.length, locale)}</Text>
                    {en ? " to " : " إلى "}
                    <Text size={13.5} weight="800">{e.listName ?? (en ? "a list" : "قائمة")}</Text>
                  </Text>
                ) : (
                  <>
                    <Text size={12.5} muted>{e.kind === "rate" ? (en ? "Rated" : "قيّمت") : en ? "Reviewed" : "كتبت مراجعة عن"}</Text>
                    <Text size={14.5} weight="800" numberOfLines={1}>{e.title}</Text>
                    {ep ? <Text size={12} muted>{ep}</Text> : null}
                    {e.rating != null || e.feeling ? (
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                        {e.rating != null ? (
                          <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
                            <Icon name="star-filled" size={13} color={tokens.accent} />
                            <Text size={12.5} weight="800" color={tokens.accent}>{String(e.rating)}</Text>
                          </View>
                        ) : null}
                        {e.feeling ? <Text size={13} maxFontSizeMultiplier={1}>{FEELING_EMOJI[e.feeling]}</Text> : null}
                      </View>
                    ) : null}
                  </>
                )}
                <Text size={11.5} muted>{timeLine(e, today, locale)}</Text>
                {e.kind === "review" && (e.review || e.spoiler) ? (
                  <View style={{ marginTop: 4, borderStartWidth: 2, borderStartColor: tokens.border, paddingStart: 8 }}>
                    <Text size={12.5} numberOfLines={2} muted={e.spoiler}>
                      {e.spoiler ? (en ? "Contains spoilers" : "فيها حرق") : plainReview(e.review ?? "", { spoiler: "hide" })}
                    </Text>
                  </View>
                ) : null}
                {e.kind === "list" && e.works.length > 1 ? (
                  <View style={{ flexDirection: "row", gap: 5, marginTop: 6 }}>
                    {e.works.slice(0, 5).map((w) => (
                      <View key={`${w.mediaType}-${w.tmdbId}`} style={{ width: 32, aspectRatio: 2 / 3, borderRadius: 5, overflow: "hidden", backgroundColor: tokens.surface2 }}>
                        {w.poster ? <Image source={{ uri: w.poster }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" /> : null}
                      </View>
                    ))}
                  </View>
                ) : null}
              </View>
            </Pressable>
          </View>
        </View>
      );
    },
    [rows.length, tokens, CAT, locale, en, today, open],
  );

  return (
    <View style={{ flex: 1, backgroundColor: tokens.bg }}>
      <View style={{ paddingTop: insets.top }}>
        <TopBar title={t.activityTitle} onBack={back} onBackLong={home} backLabel={t.closeLabel} />
      </View>
      {/* أزرارُ التقويم: تتمدّد بالتساوي، وتلتفّ سطراً في الشاشة الضيّقة والخطِّ المكبَّر بدل قصِّ الكلمة */}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, paddingHorizontal: PAD, paddingTop: 4, paddingBottom: 10 }}>
        {FEED_KINDS.map((k) => (
          <View key={k} style={{ flexGrow: 1 }}>
            <Chip
              size="md"
              block
              label={counts ? `${label[k]} ${counts[k]}` : label[k]}
              active={kind === k}
              leading={<View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: CAT[k] }} />}
              hitSlop={{ top: 6, bottom: 6 }}
              onPress={() => {
                haptic.pick();
                setKind(kind === k ? null : k);
              }}
            />
          </View>
        ))}
      </View>

      {!q.data ? (
        q.isError ? (
          <View style={{ alignItems: "center", gap: 12, paddingTop: 48, paddingHorizontal: PAD }}>
            <Text muted style={{ textAlign: "center" }}>{t.apiInternal}</Text>
            <Button label={t.errorRetry} variant="ghost" onPress={() => void q.refetch()} />
          </View>
        ) : (
          <View style={{ paddingHorizontal: PAD, paddingTop: 8, gap: 12 }}>
            {Array.from({ length: 5 }, (_, i) => (
              <View key={i} style={{ flexDirection: "row", gap: 10 }}>
                <View style={{ width: RAIL, alignItems: "center", paddingTop: 10 }}>
                  <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: tokens.surface2 }} />
                </View>
                <View style={{ flex: 1, height: 92, borderRadius: 14, backgroundColor: tokens.surface2 }} />
              </View>
            ))}
          </View>
        )
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(r) => r.key}
          renderItem={renderItem}
          onEndReached={() => {
            if (hasNextPage && !isFetchingNextPage && !isFetchNextPageError) void fetchNextPage();
          }}
          onEndReachedThreshold={0.6}
          refreshControl={<RefreshControl refreshing={q.isRefetching && !isFetchingNextPage} onRefresh={() => void q.refetch()} tintColor={tokens.muted} />}
          contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
          ListEmptyComponent={
            <View style={{ alignItems: "center", paddingTop: 56, paddingHorizontal: PAD }}>
              <Text muted style={{ textAlign: "center" }}>
                {kind
                  ? en
                    ? "Nothing here yet."
                    : "لا شيء هنا بعد."
                  : en
                    ? "No activity yet. Rate, review or add to a list and it shows up here."
                    : "لا نشاط بعد. قيّم أو اكتب مراجعة أو أضف إلى قائمة ويظهر هنا."}
              </Text>
            </View>
          }
          ListFooterComponent={
            isFetchingNextPage ? (
              <ActivityIndicator color={tokens.muted} style={{ marginVertical: 20 }} />
            ) : hasNextPage && isFetchNextPageError ? (
              <View style={{ alignItems: "center", marginVertical: 16 }}>
                <Button label={en ? "Load older" : "حمّل الأقدم"} variant="ghost" onPress={() => void fetchNextPage()} />
              </View>
            ) : undefined
          }
        />
      )}
    </View>
  );
}
