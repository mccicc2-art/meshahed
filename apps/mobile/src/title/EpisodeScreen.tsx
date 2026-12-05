import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, BackHandler, Platform, Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { backdropUrl } from "@/core/media";
import { formatDateShort } from "@/core/when";
import { num } from "@/core/i18n";
import { episodeKey } from "@/core/keys";
import { useApp } from "../state";
import { Button, Text, TopBar } from "../ui";
import { Icon } from "../icons";
import { isGuest, qk, softGet, useGuestUpgrade, write } from "../api";
import { haptic } from "../haptics";
import { radius } from "../theme";
import { StarRow } from "./StarRow";
import { ReviewSheet } from "./TitleCommunity";
import { ReviewImageCarousel } from "../reviewImages/ReviewImages";
import type { ReviewImage } from "@/core/reviewImages";
import { Avatar } from "../community/CommunityCards";
import { openProfile } from "../member/open";
import type { NativeRoot } from "../shell";
import type { EpisodePagePayload, EpisodeRateBody, ToggleEpisodeBody, TrackResult, TvTitlePayload } from "../contracts";

/**
 * ====== 🆕 T782 — صفحةُ الحلقة (أحمد ٥ ديسمبر: «الحلقات مالها … صفحة خاصة بالحلقة فماتقدر تشوف آراء الناس عن الحلقة» — «١ب»
 * صفحةٌ كاملة، ثمّ «نفذ») ======
 *
 * تُفتح بلمس صفِّ الحلقة (الدائرةُ وحدَها تؤشّر). من أعلى: صورةُ الحلقة، و«العمل · الموسم ٥ · الحلقة ٢»، واسمُها، وتاريخُها ومدّتُها
 * ورقمُ IMDb (للمشاهَدة وحدَها كالقائمة — D-1501)، ووصفُها، و«شاهدتها» (زرُّ المصنع الواحد)، ثمّ «تقييمك» بالنجوم العشر نفسِها
 * و«اكتب رأيك» (ورقةُ التقييم نفسُها `ReviewSheet`)، ثمّ «المراجعات» (الكاشفةُ مطويّةٌ حتى تؤشّر الحلقة)، و«نقاش الحلقة» بابٌ إلى
 * غرفتها، وفي الأسفل السابقةُ والتالية. **التقييمُ يؤشّر الحلقةَ مشاهَدةً** (`set_episode_rating` — قاعدةُ الويب منذ D-139).
 */
export const episodeKeyQ = (id: number, s: number, e: number) => ["episode", id, s, e] as const;

export function EpisodeScreen({ id, season, episode, from, write: openWrite = false }: { id: number; season: number; episode: number; from: NativeRoot | "web"; write?: boolean }) {
  const { t, tokens, locale } = useApp();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: episodeKeyQ(id, season, episode),
    queryFn: () => softGet<EpisodePagePayload>(`/api/v1/title/tv/${id}/episode/${season}/${episode}`),
    staleTime: 30_000,
  });
  const d = q.data ?? null;
  /* ردُّ زائرٍ (الرمزُ لم يصل بعد) لا يرسم حالتي: لا «شاهدتها» ولا نجومَ حتى تصل الترقية (نهجُ `TitleScreen`، D-1144) */
  const guest = isGuest(d);
  const up = useGuestUpgrade(guest, q.refetch);
  const me = !!d?.signed_in && !guest;
  /* «اكتب رأيك» من سطر التقييم السريع (`write=1`): اللوحةُ تنفتح بعد جلبٍ طازجٍ في هذه الزيارة — لا من كاشٍ قديمٍ بلا التقييم الأخير */
  const [sheet, setSheet] = useState(false);
  const wantWrite = useRef(openWrite);
  useEffect(() => {
    if (!wantWrite.current || !me || !q.isFetchedAfterMount || q.isFetching) return;
    wantWrite.current = false;
    setSheet(true);
  }, [me, q.isFetchedAfterMount, q.isFetching]);
  const [solid, setSolid] = useState(false);
  const heroH = Math.round(Math.min(width, 720) * 9 / 16);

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

  /* التفاؤلُ في الصفحة وفي كاش العمل (مصدرُ «شاهدت N من M» وعلاماتِ القائمة) ثمّ إعادةُ الجلب */
  const patchTitle = (on: boolean) =>
    qc.setQueryData<TvTitlePayload>(qk.title("tv", id), (prev) => {
      if (!prev || prev.kind !== "tv") return prev;
      const set = new Set(prev.me.watched);
      if (on) set.add(episodeKey(season, episode));
      else set.delete(episodeKey(season, episode));
      return { ...prev, me: { ...prev.me, watched: [...set], watched_count: set.size } };
    });
  const settle = () => {
    void qc.invalidateQueries({ queryKey: qk.title("tv", id) });
    void qc.invalidateQueries({ queryKey: qk.season(id, season) });
    void qc.invalidateQueries({ queryKey: episodeKeyQ(id, season, episode) });
  };
  const toggle = useMutation({
    mutationFn: (on: boolean) =>
      write<TrackResult>("/api/v1/track/episode", { showTmdbId: id, season, episode, runtime: d?.runtime ?? null, watched: on, title: d?.show.name ?? "", posterPath: d?.show.poster_path ?? null } satisfies ToggleEpisodeBody),
    onMutate: (on) => {
      haptic.success();
      qc.setQueryData<EpisodePagePayload>(episodeKeyQ(id, season, episode), (p) => (p ? { ...p, watched: on } : p));
      patchTitle(on);
    },
    onSettled: settle,
  });
  const rate = useMutation({
    mutationFn: (v: { rating: number | null; review: string | null; spoiler: boolean; images?: ReviewImage[] }) =>
      write<TrackResult>("/api/v1/track/episode-rate", { showTmdbId: id, season, episode, rating: v.rating, review: v.review, runtime: d?.runtime ?? null, spoiler: v.spoiler, ...(v.images ? { images: v.images } : {}) } satisfies EpisodeRateBody),
    onMutate: (v) => {
      qc.setQueryData<EpisodePagePayload>(episodeKeyQ(id, season, episode), (p) =>
        p ? { ...p, my_rating: v.rating, my_review: v.review, my_spoiler: v.spoiler, ...(v.images ? { my_images: v.images } : {}), watched: v.rating != null ? true : p.watched } : p,
      );
      if (v.rating != null) patchTitle(true);
    },
    onSettled: settle,
  });

  const go = (to: { season: number; episode: number }) =>
    router.replace({ pathname: "/episode/[id]/[s]/[e]", params: { id: String(id), s: String(to.season), e: String(to.episode), from } });
  const openTalk = () => router.push({ pathname: "/talk/[kind]/[id]", params: { kind: "tv", id: String(id), from, s: String(season), e: String(episode) } });
  const still = d ? backdropUrl(d.still_path ?? d.show.backdrop_path, "w780") : null;
  const ink = solid ? tokens.fg : "#fff";
  const navLabel = (n: { season: number; episode: number }) => (n.season === season ? t.episodeNum(n.episode) : t.seasonEpLine(n.season, n.episode));

  return (
    <View style={{ flex: 1, backgroundColor: tokens.bg }}>
      {!solid ? <StatusBar style="light" /> : null}
      {!d ? (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 24 }}>
          {q.isError ? (
            <>
              <Text muted style={{ textAlign: "center" }}>{t.epLoadFailed}</Text>
              <Button label={t.errorRetry} variant="ghost" onPress={() => void q.refetch()} />
            </>
          ) : (
            <ActivityIndicator color={tokens.accent} />
          )}
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ paddingBottom: insets.bottom + 96 }}
          scrollEventThrottle={32}
          onScroll={(e) => setSolid(e.nativeEvent.contentOffset.y > heroH - 80)}
        >
          {/* الصورة: صورةُ الحلقة (أو خلفيّةُ العمل باهتةً إن لم تكن لها صورة — D-1255) يذوب أسفلُها في الصفحة */}
          <View style={{ width: "100%", height: heroH, backgroundColor: tokens.surface2 }}>
            {still ? <Image source={{ uri: still }} style={{ width: "100%", height: "100%", opacity: d.still_path ? 1 : 0.5 }} contentFit="cover" transition={150} /> : null}
            <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: heroH * 0.55, experimental_backgroundImage: `linear-gradient(to bottom, transparent, ${tokens.bg})` }} />
          </View>
          <View style={{ paddingHorizontal: 16, marginTop: -28, gap: 6 }}>
            <Text size={13} weight="700" color={tokens.accent} numberOfLines={1}>{`${t.seasonEpLine(season, episode)} · ${d.show.name}`}</Text>
            {/* 🆕 T788 (أحمد «أ»: «لازم فيه تقييم المجتمع يظهر للحلقة») — **تقييمُ لوبز كبيراً بجانب العنوان**: متوسّطُ تقييمات الناس وعددُها */}
            <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
              <Text size={26} weight="800" style={{ lineHeight: 34, flex: 1 }}>{d.name}</Text>
              {d.community ? (
                <View style={{ alignItems: "center", paddingTop: 2 }} accessible accessibilityLabel={`${num(d.community.avg, locale)} · ${t.epCommunityLine(d.community.votes)}`}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                    <Icon name="star-filled" size={18} color={tokens.accent} />
                    <Text size={24} weight="800" color={tokens.accent} style={{ fontVariant: ["tabular-nums"] }}>{num(d.community.avg, locale)}</Text>
                  </View>
                  <Text size={11} weight="600" muted numberOfLines={1}>{t.epCommunityLine(d.community.votes)}</Text>
                </View>
              ) : null}
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              {d.air_date ? <Text size={13} muted>{`${formatDateShort(d.air_date, t)}${d.runtime ? ` · ${t.minutesCount(d.runtime)}` : ""}`}</Text> : null}
              {d.watched && typeof d.imdb_rating === "number" ? (
                /* T788 — شارةُ IMDb الصفراء بخطٍّ أسود (D-1479) ورقمٌ أكبر */
                <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                  <View style={{ backgroundColor: "#F5C518", borderRadius: 4, paddingHorizontal: 4, paddingVertical: 1 }}>
                    <Text size={10} weight="800" color="#000" maxFontSizeMultiplier={1.2}>IMDb</Text>
                  </View>
                  <Text size={14} weight="800" style={{ fontVariant: ["tabular-nums"] }}>{d.imdb_rating.toFixed(1)}</Text>
                </View>
              ) : null}
            </View>
            {d.overview ? <Text size={15} muted style={{ lineHeight: 24, marginTop: 4 }}>{d.overview}</Text> : null}
            {up.failed ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 10 }}>
                <Text size={13} muted style={{ flex: 1 }} numberOfLines={2}>{t.myStateUnavailable}</Text>
                <Button size="sm" variant="ghost" label={t.errorRetry} onPress={up.retry} />
              </View>
            ) : null}
            {me ? (
              <View style={{ marginTop: 10 }}>
                {d.watched ? (
                  <Pressable
                    onPress={() => toggle.mutate(false)}
                    accessibilityRole="button"
                    style={({ pressed }) => ({ minHeight: 44, borderRadius: radius.pill, borderWidth: 1, borderColor: tokens.success, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, opacity: pressed ? 0.7 : 1 })}
                  >
                    <Icon name="check-line" size={16} color={tokens.success} />
                    <Text size={15} weight="700" color={tokens.success}>{t.watchedItBtn}</Text>
                  </Pressable>
                ) : (
                  <Button label={t.watchedItBtn} onPress={() => toggle.mutate(true)} busy={toggle.isPending} />
                )}
              </View>
            ) : null}

            {/* تقييمك */}
            {me ? (
              /* 🆕 T788 (أحمد «أ»: «شريط التقييم و المراجعه يصغر كبير منه») — سطرُ «تقييمك · اكتب مراجعة» ثمّ النجومُ أصغر، بلا سطر التلميح */
              <View style={{ marginTop: 12, borderWidth: 1, borderColor: tokens.border, borderRadius: radius.card, paddingHorizontal: 14, paddingTop: 4, paddingBottom: 12, gap: 6 }}>
                <View style={{ flexDirection: "row", alignItems: "center" }}>
                  <Text size={14} weight="800" style={{ flex: 1 }}>{t.epYourRating}</Text>
                  <Pressable onPress={() => setSheet(true)} hitSlop={10} accessibilityRole="button" style={{ minHeight: 40, justifyContent: "center" }}>
                    <Text size={13.5} weight="800" color={tokens.accent}>{d.my_review || d.my_images?.length ? t.epEditReview : t.epWriteReview}</Text>
                  </Pressable>
                </View>
                <StarRow value={d.my_rating} onChange={(n) => (n == null ? null : rate.mutate({ rating: n, review: d.my_review, spoiler: d.my_spoiler }))} spread size={22} />
                {d.my_review ? <Text size={14} style={{ lineHeight: 22, marginTop: 4 }} numberOfLines={4}>{d.my_review}</Text> : null}
                {/* صوري تظهر في بطاقتي كما يراها الناس — وإلّا بدت مراجعةُ الصور وحدها كأنّها لم تُحفظ (مراجعةُ T788) */}
                {d.my_images?.length ? <ReviewImageCarousel images={d.my_images} /> : null}
              </View>
            ) : null}

            {/* المراجعات */}
            <Text size={14} weight="800" muted style={{ marginTop: 20 }}>{d.reviews.length ? `${t.epReviewsTitle} · ${d.reviews.length}` : t.epReviewsTitle}</Text>
            {d.reviews.length ? (
              <View style={{ gap: 8 }}>
                {d.reviews.map((r) => (
                  <View key={r.user_id} style={{ borderWidth: 1, borderColor: tokens.border, borderRadius: radius.card, padding: 12, gap: 8 }}>
                    <Pressable
                      disabled={!r.username}
                      onPress={() => r.username && openProfile(router, r.username, from)}
                      style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
                    >
                      <Avatar uri={r.avatar_url} size={30} />
                      <Text size={14} weight="700" numberOfLines={1} style={{ flex: 1 }}>{r.name}</Text>
                      {typeof r.rating === "number" ? (
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
                          <Icon name="star-filled" size={13} color={tokens.accent} />
                          <Text size={13} weight="800" color={tokens.accent} style={{ fontVariant: ["tabular-nums"] }}>{String(r.rating)}</Text>
                        </View>
                      ) : null}
                    </Pressable>
                    {r.has_spoiler && !d.watched && !r.mine ? (
                      <View style={{ borderRadius: radius.md, backgroundColor: tokens.surface2, padding: 10 }}>
                        <Text size={13} muted>{t.epSpoilerHidden}</Text>
                      </View>
                    ) : (
                      <>
                        <Text size={14} style={{ lineHeight: 22 }}>{r.review}</Text>
                        {r.images?.length ? <ReviewImageCarousel images={r.images} /> : null}
                      </>
                    )}
                  </View>
                ))}
              </View>
            ) : (
              <Pressable onPress={me ? () => setSheet(true) : undefined} style={{ borderWidth: 1, borderColor: tokens.border, borderRadius: radius.card, padding: 14 }}>
                <Text size={14} muted style={{ textAlign: "center" }}>{t.epNoReviews}</Text>
              </Pressable>
            )}

            {/* نقاش الحلقة: بابٌ إلى غرفتها في نقاش العمل */}
            <Pressable
              onPress={openTalk}
              accessibilityRole="button"
              style={({ pressed }) => ({ marginTop: 12, flexDirection: "row", alignItems: "center", gap: 12, borderWidth: 1, borderColor: tokens.border, borderRadius: radius.card, padding: 14, opacity: pressed ? 0.8 : 1 })}
            >
              <Icon name="chat" size={20} color={tokens.accent} />
              <View style={{ flex: 1 }}>
                <Text size={15} weight="800">{t.epTalkTitle}</Text>
                <Text size={13} muted>{d.talk_count ? t.epTalkCount(d.talk_count) : t.epTalkEmpty}</Text>
              </View>
              <View style={{ transform: [{ rotate: locale === "ar" ? "90deg" : "-90deg" }] }}>
                <Icon name="chevron-down" size={16} color={tokens.muted} />
              </View>
            </Pressable>
          </View>
        </ScrollView>
      )}

      {/* الرأس: رجوعٌ فوق الصورة، يصير بلون الصفحة واسمِ الحلقة إذا صعدت */}
      <View pointerEvents="box-none" style={{ position: "absolute", top: 0, left: 0, right: 0, paddingTop: insets.top, backgroundColor: solid ? tokens.bg : "transparent", borderBottomWidth: solid ? 1 : 0, borderBottomColor: tokens.border }}>
        <TopBar title={solid && d ? d.name : ""} onBack={back} backLabel={t.closeLabel} color={ink} />
      </View>

      {/* السابقةُ والتالية: في اتّجاه القراءة — السابقةُ في البداية والتاليةُ في النهاية */}
      {d && (d.prev || d.next) ? (
        <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 10, paddingBottom: insets.bottom + 10, flexDirection: "row", gap: 10, backgroundColor: tokens.bg, borderTopWidth: 1, borderTopColor: tokens.border }}>
          {[d.prev, d.next].map((n, i) =>
            n ? (
              <Pressable
                key={i}
                onPress={() => go(n)}
                accessibilityRole="button"
                style={({ pressed }) => ({ flex: 1, minHeight: 44, borderRadius: radius.pill, borderWidth: 1, borderColor: tokens.border, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, opacity: pressed ? 0.7 : 1 })}
              >
                {i === 0 ? <View style={{ transform: [{ rotate: locale === "ar" ? "-90deg" : "90deg" }] }}><Icon name="chevron-down" size={14} color={tokens.fg} /></View> : null}
                <Text size={14} weight="700" numberOfLines={1}>{navLabel(n)}</Text>
                {i === 1 ? <View style={{ transform: [{ rotate: locale === "ar" ? "90deg" : "-90deg" }] }}><Icon name="chevron-down" size={14} color={tokens.fg} /></View> : null}
              </Pressable>
            ) : (
              <View key={i} style={{ flex: 1 }} />
            ),
          )}
        </View>
      ) : null}

      {sheet && d ? (
        <ReviewSheet
          title={t.seasonEpLine(season, episode)}
          head={{ name: d.show.name, posterPath: d.show.poster_path }}
          initial={{ rating: d.my_rating, review: d.my_review, has_spoiler: d.my_spoiler, images: d.my_images ?? [] }}
          /* 🆕 T788 (أحمد: «إذا بحط صوره في مراجعه حلقة فقط يظهر لي صور من تلك الحلقة») — منتقي الصور يرى صورَ هذه الحلقة وحدها */
          images={{ kind: "tv", id, seasons: [], episode: { s: season, e: episode } }}
          busy={rate.isPending}
          onClose={() => setSheet(false)}
          onSave={(v) => {
            rate.mutate({ rating: v.rating, review: v.review, spoiler: v.has_spoiler, images: v.images });
            setSheet(false);
          }}
          onRemove={
            d.my_rating != null
              ? () => {
                  rate.mutate({ rating: null, review: null, spoiler: false });
                  setSheet(false);
                }
              : undefined
          }
        />
      ) : null}
    </View>
  );
}
