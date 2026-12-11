import { plainReview } from "@/core/reviewMarkup";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, BackHandler, FlatList, Platform, Pressable, View } from "react-native";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useInfiniteQuery, useMutation, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { api, qk, write } from "../api";
import { useApp } from "../state";
import { Button, Text, TopBar } from "../ui";
import { Icon } from "../icons";
import { Segmented } from "../library/ToolsSheet";
import { posterFor } from "../poster";
import type { NativeRoot } from "../shell";
import { usePullRefresh } from "../pullRefresh";
import type { MyRating, MyRatingsPayload } from "@/core/contracts/profile";
import { useHomeDoor } from "../homeDoor";
import { RATE_QUEUE_KEY, RateQueueEntry } from "./rateQueue";
import { tp, useLayout } from "../layout";
import { ReviewSheet, communityKey } from "../title/TitleCommunity";
import type { RateBody, TrackResult } from "../contracts";
import type { ReviewImage } from "@/core/reviewImages";

/**
 * ====== «تقييماتي» أصليّاً (🆕 D-1357 · Phase 11-V · V-C · C1 — ١١ أكتوبر ٢٠٢٦) ======
 *
 * **قرارُ أحمد: «نفذ وارفع ترشيحاتك»** بعد صورةٍ للشاشة. كان عنوانُ «التقييمات — من الأعلى» و«الكلّ» في الرئيسيّة يفتحان صفحةَ
 * الويب طبقةً. **الحمولةُ ما ترسمه `/ratings` حرفاً** (`GET /api/v1/me/ratings`): الأعلى تقييماً ثمّ الأحدث — 🆕 D-1596 بلا سقف ٢٠٠، صفحاتٍ من ٣٠.
 *  - **الرقاقتان** («الكل» · «مع تعليق» بعددَيهما) من عائلة `Chip` نفسِها (القاعدة ٣). 🆕 D-1596: كلٌّ صفحاتُه من الخادم، والعدّان منه.
 *  - **«★ 9/10» لا صفُّ نجوم** («1 أ»): السلّمُ من ١٠، وهو شكلُ شريط الرئيسيّة نفسِه.
 *  - الرأسُ رأسُ «النشاط» و«الإحصائيات» (سهمٌ وعنوان) — شاشةٌ في المكدّس لا جذر، فلا شريطَ سفليّ.
 *  - **المفتاحُ وسمُ `me:ratings`**: `track/rate` و`track/unrate` يعيدانه، فتتجدّد القائمةُ بعد تقييمٍ من صفحة العمل بلا منطقٍ هنا.
 */
/* 🆕 T727 — حشوةُ الصفحة ٣٦ على الآيباد (المرحلة الثالثة: الصفحاتُ الداخليّة)، والجوالُ ١٦ كما هو */
const PAGE_PAD = tp(16, 36);
export const myRatingsKey = ["me:ratings"] as const;
/** 🆕 D-1596 — حجمُ الصفحة: ٣٠ (أحمد «١ أ») */
const PAGE = 30;

/** 🆕 T784 — الفلاترُ (أحمد ٥ ديسمبر «١ أ») — وبابُ المكتبة يفتح على «بلا مراجعة».
 *  🆕 T790 — حُذف «الكل» (أحمد ٦ ديسمبر «٣ب»): تبويبان «بمراجعة · بلا مراجعة»، والصفحةُ تفتح على الأوّل */
export type RatingsFilter = "with" | "none";

export function RatingsScreen({ from, initialFilter = "with" }: { from: NativeRoot | "web"; initialFilter?: RatingsFilter }) {
  const { t, tokens } = useApp();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  /* 🆕 T753 — الآيباد بالعرض: بطاقتان في السطر (r15-ratings-L) — سطرُ التعليق يبقى ثلاثةَ أسطرٍ مقروءة بدل سطرٍ عرضُه ألفُ نقطة */
  const lay = useLayout();
  const cols = lay.tier === "tabletLandscape" ? 2 : 1;
  const cellW = cols === 2 ? Math.floor((lay.width - PAGE_PAD * 2 - 12) / 2) : undefined;
  const [filter, setFilter] = useState<RatingsFilter>(initialFilter);
  const qc = useQueryClient();
  /* «اكتب رأيك» في صفّ «بلا مراجعة» (أحمد «٢ أ»): لوحةُ الرأي نفسُها (`ReviewSheet`) تنفتح هنا، والصفُّ يغادر القائمةَ بعد الحفظ */
  const [writing, setWriting] = useState<MyRating | null>(null);
  /* 🆕 D-1596 — **صفحةٌ صفحة** (أحمد ٣٠ أكتوبر «يعرض جزء وكلما نزل يعرض زيادة»): ٣٠ تقييماً، والتاليةُ تُطلب قبل القاع
     (`onEndReached` ٠٫٦). كلُّ رقاقةٍ قائمتُها من الخادم (`comments=1`) — الفرزُ في الجهاز كان يُخفي تعليقاتِ صفحاتٍ لم تصل.
     المفتاحُ تحت `me:ratings` فوسمُ `track/rate` يجدّد الرقاقتين معاً كما كان */
  const q = useInfiniteQuery({
    queryKey: [...myRatingsKey, "pages", filter === "with" ? "comments" : filter] as const,
    queryFn: async ({ pageParam }) =>
      (await api<MyRatingsPayload>(`/api/v1/me/ratings?limit=${PAGE}&offset=${pageParam}${filter === "with" ? "&comments=1" : filter === "none" ? "&comments=0" : ""}`)).data,
    initialPageParam: 0,
    getNextPageParam: (last) => last.next_offset ?? undefined,
    staleTime: 60_000,
  });
  const refresh = usePullRefresh([myRatingsKey, RATE_QUEUE_KEY], 0);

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

  const openTitle = useCallback(
    (kind: "tv" | "movie", id: number) => router.push({ pathname: "/title/[kind]/[id]", params: { kind, id: String(id), from } }),
    [router, from],
  );

  const pages = q.data?.pages;
  const first = pages?.[0];
  /* المكرَّرُ يسقط بمفتاحه: تقييمٌ جديدٌ بين صفحتين يزيح الترتيبَ صفّاً فيتكرّر آخرُ الأولى أوّلَ الثانية */
  const rows = useMemo(() => {
    const seen = new Set<string>();
    const out: MyRating[] = [];
    for (const p of pages ?? [])
      for (const r of p.items) {
        const k = `${r.kind}-${r.id}`;
        if (seen.has(k)) continue;
        seen.add(k);
        out.push(r);
      }
    return out;
  }, [pages]);
  const totalAll = first?.total ?? rows.length;
  const totalComments = first?.with_comment ?? rows.filter((r) => r.review).length;
  const totalNone = Math.max(0, totalAll - totalComments);
  const save = useMutation({
    mutationFn: (v: { r: MyRating; rating: number; review: string | null; has_spoiler: boolean; images?: ReviewImage[] }) =>
      write<TrackResult>("/api/v1/track/rate", {
        tmdbId: v.r.id,
        mediaType: v.r.kind,
        rating: v.rating,
        review: v.review ?? "",
        hasSpoiler: v.has_spoiler,
        title: v.r.title ?? "",
        posterPath: v.r.poster_path,
        ...(v.images ? { images: v.images } : {}),
      } satisfies RateBody),
    onSuccess: (_res, v) => {
      setWriting(null);
      /* الصفُّ يغادر «بلا مراجعة» فوراً — ثمّ يجدّد الوسمُ العدّاتِ والقوائمَ الثلاث وصفحةَ العمل */
      if (v.review?.trim() || v.images?.length)
        qc.setQueryData<InfiniteData<MyRatingsPayload>>([...myRatingsKey, "pages", "none"], (d) =>
          d ? { ...d, pages: d.pages.map((p) => ({ ...p, items: p.items.filter((x) => !(x.kind === v.r.kind && x.id === v.r.id)) })) } : d,
        );
      void qc.invalidateQueries({ queryKey: myRatingsKey });
      void qc.invalidateQueries({ queryKey: qk.title(v.r.kind, v.r.id) });
      void qc.invalidateQueries({ queryKey: communityKey(v.r.kind, v.r.id) });
    },
  });
  const more = useCallback(() => {
    if (q.hasNextPage && !q.isFetchingNextPage) void q.fetchNextPage();
  }, [q]);

  const renderRow = useCallback(
    ({ item: r }: { item: MyRating }) => {
      /* 🆕 T778 — الملصقُ ٨٠ على الآيباد (كان ٤٤ في خليّةٍ عرضُها ٣٠٠ فأكثر) */
      const pw = lay.tablet ? 80 : 44;
      const uri = posterFor(r.poster_path, pw);
      return (
        <Pressable
          onPress={() => openTitle(r.kind, r.id)}
          accessibilityRole="link"
          style={({ pressed }) => ({ width: cellW, flexDirection: "row", gap: 12, padding: 10, borderRadius: 16, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface, opacity: pressed ? 0.7 : 1 })}
        >
          <View style={{ width: pw, aspectRatio: 2 / 3, borderRadius: 8, overflow: "hidden", backgroundColor: tokens.surface2, borderWidth: 1, borderColor: tokens.border, alignItems: "center", justifyContent: "center" }}>
            {uri ? <Image source={{ uri }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" /> : <Icon name={r.kind === "tv" ? "tv" : "film"} size={14} color={tokens.muted} />}
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text size={14} weight="700" numberOfLines={1}>{r.title ?? `#${r.id}`}</Text>
            {/* «★ 9/10» بترتيبٍ واحدٍ في اللغتين: صفٌّ اتّجاهُه يسارٌ ليمين (النجمةُ رمزٌ محايد — في سطرٍ عربيٍّ كانت ستنتقل إلى يمين
                الرقم)، والصفُّ نفسُه يقف عند بداية السطر تحت الاسم */}
            <View style={{ flexDirection: "row", direction: "ltr", alignSelf: "flex-start", alignItems: "center", gap: 4, marginTop: 2 }}>
              <Text size={13} color={tokens.accent}>★</Text>
              <Text size={13} weight="600" style={{ fontVariant: ["tabular-nums"] }}>{`${r.rating}/10`}</Text>
            </View>
            {r.review ? <Text size={12} muted numberOfLines={3} style={{ marginTop: 4, lineHeight: 19 }}>{plainReview(r.review)}</Text> : null}
          </View>
          {filter === "none" && !r.review ? (
            <Button size="sm" variant="ghost" label={t.epWriteReview} onPress={() => setWriting(r)} style={{ alignSelf: "center" }} />
          ) : null}
        </Pressable>
      );
    },
    [openTitle, tokens, cellW, lay.tablet, filter, t],
  );

  return (
    <View style={{ flex: 1, backgroundColor: tokens.bg }}>
      {/* D-1624 — الشريطُ الواحد: الرجوعُ في مكانه في كلِّ صفحة والاسمُ في الوسط */}
      <View style={{ paddingTop: insets.top }}>
        <TopBar title={t.ratingsTitle} onBack={back} onBackLong={home} backLabel={t.closeLabel} />
      </View>

      {!pages ? (
        q.isError ? (
          <View style={{ alignItems: "center", gap: 12, paddingTop: 48, paddingHorizontal: PAGE_PAD }}>
            <Text muted style={{ textAlign: "center" }}>{t.apiInternal}</Text>
            <Button label={t.errorRetry} variant="ghost" onPress={() => void q.refetch()} />
          </View>
        ) : (
          /* هيكلٌ بشكل الشاشة: الرقاقتان ثمّ بطاقاتُ صفوف */
          <View style={{ paddingHorizontal: PAGE_PAD, paddingTop: 6, gap: 8 }}>
            <View style={{ height: 28, width: 150, borderRadius: 14, backgroundColor: tokens.surface2, marginBottom: 4 }} />
            {Array.from({ length: 7 }, (_, i) => (
              <View key={i} style={{ height: 88, borderRadius: 16, backgroundColor: tokens.surface2 }} />
            ))}
          </View>
        )
      ) : (
        <FlatList
          key={`cols-${cols}`}
          numColumns={cols}
          columnWrapperStyle={cols === 2 ? { gap: 12 } : undefined}
          data={rows}
          keyExtractor={(r) => `${r.kind}-${r.id}`}
          renderItem={renderRow}
          refreshControl={refresh}
          initialNumToRender={10}
          onEndReached={more}
          onEndReachedThreshold={0.6}
          ListFooterComponent={q.isFetchingNextPage ? <ActivityIndicator color={tokens.accent} style={{ paddingVertical: 20 }} /> : undefined}
          ItemSeparatorComponent={Gap}
          ListHeaderComponent={
            <>
            {/* 🆕 T530 — بابُ «بانتظار تقييمك» أعلى «تقييماتي» (أحمد «٢أ»)؛ يغيب إن لم ينتظر شيء */}
            <RateQueueEntry from={from} style={{ marginTop: 6 }} />
            {/* «ت٥أ» (أحمد ٢٦ نوفمبر): صفُّ فلترٍ = عائلةُ المقسّم بخطٍّ أصفر، لا كبسولات */}
            <View style={{ paddingTop: 6, paddingBottom: 12 }}>
              <Segmented
                items={[
                  { id: "with", label: `${t.ratingsWithComment} ${totalComments}` },
                  { id: "none", label: `${t.ratingsNoReview} ${totalNone}` },
                ]}
                value={filter}
                onChange={(v) => setFilter(v as RatingsFilter)}
              />
            </View>
            </>
          }
          ListEmptyComponent={<Text muted style={{ textAlign: "center", paddingVertical: 56 }}>{totalAll === 0 ? t.ratingsEmpty : filter === "none" ? t.ratingsEmptyUnreviewed : t.ratingsEmptyReviewed}</Text>}
          contentContainerStyle={{ paddingHorizontal: PAGE_PAD, paddingBottom: insets.bottom + 40 }}
        />
      )}
      {writing ? (
        <ReviewSheet
          head={{ name: writing.title ?? `#${writing.id}`, posterPath: writing.poster_path }}
          initial={{ rating: writing.rating, review: null, has_spoiler: false, images: [] }}
          /* 🆕 T784 — صورُ العمل هنا أيضاً (خلفيّاتُه؛ صورُ الحلقات من صفحة العمل حيث مواسمُه) */
          images={{ kind: writing.kind, id: writing.id, seasons: [] }}
          busy={save.isPending}
          onClose={() => setWriting(null)}
          onSave={(v) => save.mutate({ r: writing, rating: v.rating, review: v.review, has_spoiler: v.has_spoiler, images: v.images })}
        />
      ) : null}
    </View>
  );
}

function Gap() {
  return <View style={{ height: 8 }} />;
}
