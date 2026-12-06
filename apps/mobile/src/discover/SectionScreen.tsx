import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, BackHandler, Platform, View, useWindowDimensions } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { FlashList } from "@shopify/flash-list";
import { api, ApiError, qk } from "../api";
import { useApp } from "../state";
import { Button, Text, TopBar, type ToastTone } from "../ui";
import { gridCards, RailCard } from "./RailCard";
import { HoldHost, ToastHost, type HoldHostRef, type ToastHostRef } from "../HoldHost";
import { CardStoreContext, createCardStore } from "../cardStore";
import { marksOf, toWatchState, useCardActs } from "../cardActs";
import { usePullRefresh } from "../pullRefresh";
import { dismissed, useDismissed } from "./dismissed";
import type { CardAnchor, CardItem } from "../library/PosterCard";
import type { CuratedCard, LibraryPayload, SectionPayload } from "../contracts";
import { useHomeDoor } from "../homeDoor";
import { tp } from "../layout";

/**
 * ====== «الكلّ ←» شاشةٌ كاملة بتمريرٍ لا نهائيّ — D-1046 (Phase 11-F · F5) ======
 *
 * **لماذا**: كانت ورقةً سفليّةً بارتفاع ٥٦٠ فيها شبكةٌ وزرُّ «المزيد» (`AllSheet` — D-994): قسمٌ من مئات
 * الأعمال يُقرأ من نافذةٍ بثلث الشاشة وبضغطةٍ لكلِّ ستّين. الآن شاشةٌ تُدفع فوق «اكتشف» (كصفحة العمل والقائمة):
 * شبكةٌ افتراضيّة (`FlashList`) **تجلب صفحتَها التالية حين يقترب القاعُ** (`onEndReached` عند ٠٫٦)، ومؤشّرٌ في
 * الذيل بدل الزرّ. والخادمُ صار يردّ الشريحةَ وحدَها (المسارُ نفسُه — D-1046)، ومفتاحُ الكاش مفتاحُ الورقة
 * القديمة فلا يُجلب القسمُ مرّتين.
 *
 * 🔑 **لا عنصرَ جديداً**: `RailCard` · `HoldHost`/`ToastHost`/`cardStore` · `useCardActs` (بـ«غير مهتمّ» كما في
 * «اكتشف») · `usePullRefresh`. والترويسةُ ترويسةُ صفحتَي الشخص والقائمة.
 * 🔑 **«غير مهتمّ» هنا يخفي البطاقةَ في «اكتشف» تحتها أيضاً، فوراً** — المخزنُ واحد (`dismissed` — D-1053).
 */
/* 🆕 T727 — حشوةُ الصفحة ٣٦ على الآيباد (المرحلة الثالثة: الصفحاتُ الداخليّة)، والجوالُ ١٦ كما هو */
const PAD = tp(16, 36);
const GAP = 10;
const keyOf = (c: CuratedCard) => `${c.kind}-${c.id}`;

export function SectionScreen({ title, query }: { title: string; query: string }) {
  const { t, tokens } = useApp();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  /* 🆕 الشبكةُ تملأ عرضَها (`gridCards`): الباقي كان يتوزّع فجواتٍ واسعةً بين أعمدةٍ في وسطها */
  const { cols, w: cardW } = gridCards(width, PAD, GAP);

  const q = useInfiniteQuery({
    queryKey: ["discover:section", query] as const,
    queryFn: async ({ pageParam }) => (await api<SectionPayload>(`/api/v1/discover/section?${query}&pg=${pageParam}`)).data,
    initialPageParam: 1,
    getNextPageParam: (last) => (last.has_more ? last.page + 1 : undefined),
    staleTime: 5 * 60_000,
  });
  const hidden = useDismissed();
  const items = useMemo(() => {
    /* المكرَّرُ يسقط بمفتاحه: صفحةٌ قديمةٌ في الكاش (من قبل قصِّ الخادم) تراكميّةٌ، والجديدةُ شريحة */
    const seen = new Set<string>();
    const out: CuratedCard[] = [];
    for (const p of q.data?.pages ?? [])
      for (const c of p.items) {
        const k = keyOf(c);
        if (seen.has(k) || hidden.has(k)) continue;
        seen.add(k);
        out.push(c);
      }
    return out;
  }, [q.data, hidden]);

  const lib = useQuery({
    queryKey: qk.tag("me:library"),
    queryFn: async () => (await api<LibraryPayload>("/api/v1/me/library")).data,
    staleTime: 60_000,
  });
  const [store] = useState(createCardStore);
  const marks = useMemo(() => marksOf(lib.data?.items), [lib.data]);
  useEffect(() => store.setBase(marks), [store, marks]);

  /* 🆕 D-1611 — ضغطةٌ مطوّلةٌ على الرجوع ترجع إلى أوّل التبويب (`useHomeDoor`) */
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

  const toastHost = useRef<ToastHostRef>(null);
  /* D-1326 — النغمةُ تُعلَن حيث يُعرف المعنى: نجاحٌ أخضر · معلومةٌ محايدة · والغائبُ خطأٌ كما كان */
  const say = useCallback((text: string, tone?: ToastTone) => toastHost.current?.say(text, undefined, undefined, tone), []);
  const fail = useCallback(
    (e: unknown) => {
      const key = e instanceof ApiError ? e.error.message_key : "apiInternal";
      const msg = (t as unknown as Record<string, unknown>)[key];
      say(typeof msg === "string" ? msg : t.apiInternal);
    },
    [t, say],
  );
  const openCard = useCallback((c: { kind: "tv" | "movie"; id: number }) => router.push({ pathname: "/title/[kind]/[id]", params: { kind: c.kind, id: String(c.id), from: "discover" } }), [router]);
  const holdHost = useRef<HoldHostRef<CuratedCard>>(null);
  const hold = useCallback((c: CuratedCard, anchor: CardAnchor) => holdHost.current?.open(c, anchor), []);
  const onHeld = useCallback((c: CuratedCard | null) => store.setHeld(c ? keyOf(c) : null), [store]);
  const onDismiss = useCallback(
    (key: string, hide: boolean) => {
      if (hide) dismissed.add(key);
      else dismissed.restore(key);
      if (hide) say(t.dismissedToast, "info");
    },
    [say, t],
  );
  const act = useCardActs<CuratedCard>(store, { onReview: openCard, onError: fail, onDismiss, say });
  const heldItemOf = useCallback(
    (c: CuratedCard): CardItem => {
      const m = store.mark(keyOf(c));
      return { key: keyOf(c), kind: c.kind, id: c.id, title: c.title, posterPath: c.poster_path, progress: m?.progress ?? 0, completed: !!m?.completed, dropped: !!m?.dropped };
    },
    [store],
  );
  const toWatchOf = useCallback((c: CuratedCard) => toWatchState(store.mark(keyOf(c))), [store]);

  /* 🆕 T810 (أحمد ٦ ديسمبر «رتبها» · «أ») — **القسمُ المرتَّب يُرقَّم كصفّه**: البطاقةُ نفسُها التي في «اكتشف» وكانت هنا بلا رقمٍ
     دائماً. الخادمُ يقول أيُّ قسمٍ مرتَّب (أفضل ١٠ · أفضل ٢٥/٥٠)، والرقمُ موضعُه في القائمة المعروضة — فما أُخفي بـ«غير مهتمّ»
     لا يترك ثغرةً في العدّ. وشارةُ IMDb ترسمها البطاقةُ متى وصل الرقمُ من الخادم */
  const ranked = q.data?.pages[0]?.ranked === true;
  const renderItem = useCallback(
    ({ item, index }: { item: CuratedCard; index: number }) => (
      <View style={{ alignItems: "center", paddingBottom: GAP }}>
        <RailCard card={item} rank={ranked ? index + 1 : null} lib={null} onPress={openCard} onHold={hold} width={cardW} />
      </View>
    ),
    [openCard, hold, cardW, ranked],
  );
  const refreshControl = usePullRefresh([["discover:section", query]], 0);
  const more = useCallback(() => {
    if (q.hasNextPage && !q.isFetchingNextPage) void q.fetchNextPage();
  }, [q]);

  return (
    <CardStoreContext.Provider value={store}>
      <View style={{ flex: 1, backgroundColor: tokens.bg, paddingTop: insets.top }}>
        {/* D-1624 — الشريطُ الواحد: الرجوعُ في مكانه في كلِّ صفحة */}
        <TopBar title={title} onBack={back} onBackLong={home} backLabel={t.closeLabel} bordered />
        {q.isError && items.length === 0 ? (
          <View style={{ padding: PAD, alignItems: "center", gap: 12, paddingTop: 48 }}>
            <Text muted>{t.apiInternal}</Text>
            <Button label={t.errorRetry} variant="ghost" onPress={() => void q.refetch()} />
          </View>
        ) : (
          <FlashList
            data={items}
            key={cols}
            numColumns={cols}
            keyExtractor={keyOf}
            renderItem={renderItem}
            /* الرقمُ يصل مع الصفحة الأولى: الشبكةُ تُعاد رسمَها حين يصل لا عند أوّل تمرير */
            extraData={ranked}
            refreshControl={refreshControl}
            onEndReached={more}
            onEndReachedThreshold={0.6}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: PAD - GAP / 2, paddingTop: PAD, paddingBottom: insets.bottom + 24 }}
            ListEmptyComponent={q.isLoading ? <ActivityIndicator color={tokens.accent} style={{ paddingVertical: 56 }} /> : <Text muted style={{ textAlign: "center", paddingVertical: 56 }}>{t.browseEmpty}</Text>}
            ListFooterComponent={q.isFetchingNextPage ? <ActivityIndicator color={tokens.accent} style={{ paddingVertical: 20 }} /> : null}
          />
        )}
        <HoldHost hostRef={holdHost} variant="discover" toItem={heldItemOf} toWatchOf={toWatchOf} onAction={act} onHeld={onHeld} />
        <ToastHost hostRef={toastHost} bottom={insets.bottom + 16} />
      </View>
    </CardStoreContext.Provider>
  );
}
