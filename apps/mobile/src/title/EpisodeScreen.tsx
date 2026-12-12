import { ReviewText } from "./ReviewText";
import React, { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { ActivityIndicator, Animated, BackHandler, Platform, Pressable, View, useWindowDimensions } from "react-native";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { positionMark, positionSourceName } from "@/core/watchPosition";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { backdropUrl } from "@/core/media";
import { formatDateShort } from "@/core/when";
import { num } from "@/core/i18n";
import { episodeKey } from "@/core/keys";
import { useApp } from "../state";
import { Button, Text, Toast, TopBar, toastReducer } from "../ui";
import { Icon, STAR } from "../icons";
import { isGuest, qk, softGet, useGuestUpgrade, write } from "../api";
import { ReviewShareSheet, episodeReviewPath, ratingOnlyPath, shareReviewImage } from "../community/ReviewShareSheet";
import { shortPath } from "@/core/shareLink";
import { shareLink } from "../shareSheet";
import { CONFIG } from "../config";
import { haptic } from "../haptics";
import { radius } from "../theme";
import { ReviewSheet } from "./TitleCommunity";
import { ReviewImageCarousel } from "../reviewImages/ReviewImages";
import type { ReviewImage } from "@/core/reviewImages";
import { ALL_FEELINGS, FEELINGS, FEELING_EMOJI, type Feeling, type RatingExtras } from "@/core/ratingExtras";
import { whenLabel } from "./RateExtras";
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
  const { t, tokens, locale, me: account } = useApp();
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
  /* 🆕 T812 — بطاقةُ «رأيي في الحلقة» (أحمد ٦ ديسمبر «٢ج»: الزرُّ في لوحة التقييم بعد الحفظ وفي صفحة الحلقة): الصورةُ تُرسم على الخادم
     (`/api/v1/me/episode-review-card/image`) وتُكتب في الكاش ثمّ تُسلَّم لورقة المشاركة — وصفةُ «رأيي حلقة حلقة» نفسُها */
  const [toast, setToast] = useReducer(toastReducer, null);
  const [offer, setOffer] = useState(false);
  const sharing = useRef(false);
  /* الرسمُ على الخادم ثانيةٌ إلى ثلاث — الزرُّ يدور فيها كأخواته (`shareMatch`)، لا لمسةٌ تبدو ضائعة */
  const [busy, setBusy] = useState(false);
  /* 🆕 T917 (أحمد ١١ ديسمبر «س٤٠ أ») — زرُّ المشاركة وإشعارُ «تم الحفظ» يفتحان ورقةَ الخطوتين: «مشاركة رابط» أم «تصدير صورة»،
     ثمّ «كاملة» أم «التقييم فقط». الصورةُ صورةُ الرأي الموحّدة من بابي (تعمل لملفّي الخاصّ)، والرابطُ رابطُ الحلقة القصير */
  const [pickShare, setPickShare] = useState(false);
  const shareCard = useCallback(() => {
    if (sharing.current) return;
    setOffer(false);
    haptic.pick();
    setPickShare(true);
  }, []);
  /* إشعارُ الخطأ يزول وحده كإشعارات الشاشات الأخرى */
  useEffect(() => {
    if (!toast) return;
    const h = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(h);
  }, [toast]);
  /* «بعد الحفظ»: إشعارُ «تم الحفظ» بزرّ «مشاركة» يبقى ستَّ ثوانٍ — لا لوحةَ تعترض من لا يريد المشاركة */
  useEffect(() => {
    if (!offer) return;
    const h = setTimeout(() => setOffer(false), 6000);
    return () => clearTimeout(h);
  }, [offer]);
  const heroH = Math.round(Math.min(width, 720) * 9 / 16);
  const pullY = useRef(new Animated.Value(0)).current;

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
    mutationFn: (v: { rating: number | null; review: string | null; spoiler: boolean; images?: ReviewImage[]; extras?: RatingExtras }) =>
      write<TrackResult>("/api/v1/track/episode-rate", { showTmdbId: id, season, episode, rating: v.rating, review: v.review, runtime: d?.runtime ?? null, spoiler: v.spoiler, ...(v.images ? { images: v.images } : {}), ...(v.extras ? { extras: v.extras } : {}) } satisfies EpisodeRateBody),
    onMutate: (v) => {
      const x = v.extras;
      qc.setQueryData<EpisodePagePayload>(episodeKeyQ(id, season, episode), (p) =>
        p
          ? {
              ...p,
              my_rating: v.rating,
              my_review: v.review,
              my_spoiler: v.spoiler,
              ...(v.images ? { my_images: v.images } : {}),
              /* 🆕 T914 — ما تغيّر حول التقييم يظهر فوراً في الصفحة */
              ...(x?.feeling !== undefined ? { my_feeling: x.feeling } : {}),
              ...(x?.fav !== undefined ? { my_fav: x.fav } : {}),
              ...(x?.watched_at ? { my_watched_at: x.watched_at } : {}),
              ...(x?.platform !== undefined ? { my_platform: x.platform } : {}),
              watched: v.rating != null ? true : p.watched,
            }
          : p,
      );

      if (v.rating != null) patchTitle(true);
    },
    onSettled: () => {
      settle();
      /* بعد أن يصل الحفظ لا قبله — وإلّا أعاد الجلبُ القيمَ القديمة */
      void qc.invalidateQueries({ queryKey: ["rate-extras", "tv", id, season, episode] });
    },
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
        <Animated.ScrollView
          contentContainerStyle={{ paddingBottom: insets.bottom + 96 }}
          scrollEventThrottle={16}
          onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: pullY } } }], {
            useNativeDriver: true,
            listener: (e: { nativeEvent: { contentOffset: { y: number } } }) => setSolid(e.nativeEvent.contentOffset.y > heroH - 80),
          })}
        >
          {/* الصورة: صورةُ الحلقة (أو خلفيّةُ العمل باهتةً إن لم تكن لها صورة — D-1255) يذوب أسفلُها في الصفحة */}
          <View style={{ width: "100%", height: heroH, backgroundColor: tokens.surface2 }}>
            {/* 🆕 T938 — السحبُ لأسفل يمدّ الصورةَ من حافّتها السفلى (كغلاف الملفّ) فلا يظهر فوقها فراغ */}
            <Animated.View style={{ width: "100%", height: "100%", backgroundColor: tokens.surface2, transformOrigin: "bottom", transform: [{ scale: pullY.interpolate({ inputRange: [-heroH, 0], outputRange: [2, 1], extrapolate: "clamp" }) }] }}>
              {still ? <Image source={{ uri: still }} style={{ width: "100%", height: "100%", opacity: d.still_path ? 1 : 0.5 }} contentFit="cover" transition={150} /> : null}
            </Animated.View>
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
                    <Icon name="star-filled" size={18} color={STAR} />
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
                    {/* 🆕 T914 — وقتُ مشاهدتي داخل الزرّ («شاهدتها · اليوم»)، ويُعدَّل من ورقة التقييم */}
                    {d.my_watched_at ? <Text size={13} muted numberOfLines={1}>{`· ${whenLabel(d.my_watched_at, t, locale)}`}</Text> : null}
                  </Pressable>
                ) : (
                  <Button
                    label={t.watchedItBtn}
                    onPress={() => {
                      toggle.mutate(true);
                      /* 🆕 T939 (أحمد ١٢ ديسمبر: «إذا ضغطت على شاهدتها تطلع لي صفحة التقييم مباشرة») — حلقةٌ لم تُقيَّم تفتح ورقةَ
                         التقييم مع ختمها؛ إغلاقُها يُبقيها مشاهَدةً بلا تقييم */
                      if (d.my_rating == null) setSheet(true);
                    }}
                    busy={toggle.isPending}
                  />
                )}
                {/* 🆕 T822 — **«وقفت عند 23:10 · Plex»** في صفحة الحلقة نفسِها: سطرُ صفحة العمل (T821) حرفاً — خبرٌ خافتٌ تحت الفعل،
                    ويغيب للمشاهَدة (ختمُها هنا يُخفيه فوراً: `watched` يتبدّل تفاؤلاً) */}
                {!d.watched && d.position ? (
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 10 }}>
                    <Icon name="pause" size={14} color={tokens.muted} />
                    <Text size={13} muted numberOfLines={1} style={{ flexShrink: 1 }}>{t.stoppedAtFrom(positionMark(d.position), positionSourceName(d.position.source))}</Text>
                  </View>
                ) : null}
              </View>
            ) : null}

            {/* 🆕 T914 (أحمد «٢٥»: «المفروض المراجعه يكون شريط فقط بدون صندوق» — كانت مراجعتي تظهر مرّتين): **تقييمي ومراجعتي شريطٌ واحدٌ
                بلا صندوق** — النجمُ والشعورُ والشخصيّةُ في سطرٍ و«تعديل» والمشاركةُ في آخره، ونصّي وصوري تحته. لا تظهر مراجعتي مرّةً ثانيةً
                في القائمة. ومن لم يقيّم يرى «قيّم الحلقة» شريطاً بالشكل نفسِه */}
            {me ? (
              <View style={{ marginTop: 14, paddingVertical: 10, borderTopWidth: 1, borderBottomWidth: 1, borderColor: tokens.border, gap: 6 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 40 }}>
                  {d.my_rating != null ? (
                    <>
                      {/* 🆕 T939 (أحمد ١٢ ديسمبر: «زحمة، مو لازم تكتب Your rating») — النجمةُ والرقمُ يكفيان */}
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }} accessible accessibilityLabel={t.epYourRating}>
                        <Icon name="star-filled" size={14} color={STAR} />
                        <Text size={15} weight="800" style={{ fontVariant: ["tabular-nums"] }}>{num(d.my_rating, locale)}</Text>
                      </View>
                      {d.my_feeling ? <Text size={13} numberOfLines={1}>{`${FEELING_EMOJI[d.my_feeling]} ${t.feelingLabel(d.my_feeling)}`}</Text> : null}
                      {d.my_fav?.character ? <Text size={13} muted numberOfLines={1} style={{ flexShrink: 1 }}>{`· ${d.my_fav.character}`}</Text> : null}
                    </>
                  ) : (
                    <Text size={14} weight="700" muted>{t.epRateThis}</Text>
                  )}
                  <View style={{ flex: 1 }} />
                  {/* 🆕 T939 — التعديلُ قلمٌ والمشاركةُ في الزاوية دائماً («المشاركة في الزاوية وليس النص، والتعديل أيقونة قلم يسار المشاركة»)؛
                      ومن لم يقيّم يرى «اكتب مراجعة» كلمةً كما كان */}
                  {d.my_rating != null ? (
                    <Pressable onPress={() => setSheet(true)} hitSlop={8} accessibilityRole="button" accessibilityLabel={t.epEditReview} style={{ minHeight: 40, minWidth: 40, alignItems: "center", justifyContent: "center" }}>
                      <Icon name="edit" size={18} color={tokens.fg} />
                    </Pressable>
                  ) : (
                    <Pressable onPress={() => setSheet(true)} hitSlop={10} accessibilityRole="button" style={{ minHeight: 40, justifyContent: "center" }}>
                      <Text size={13.5} weight="800" color={tokens.accent}>{t.epWriteReview}</Text>
                    </Pressable>
                  )}
                  {d.my_rating != null && !rate.isPending ? (
                    <Pressable
                      onPress={() => void shareCard()}
                      disabled={busy}
                      hitSlop={{ top: 10, bottom: 10, left: 4, right: 4 }}
                      accessibilityRole="button"
                      accessibilityLabel={t.shareLinkLabel}
                      accessibilityState={{ busy }}
                      style={{ minHeight: 40, minWidth: 40, alignItems: "center", justifyContent: "center" }}
                    >
                      {busy ? <ActivityIndicator size="small" color={tokens.accent} /> : <Icon name="share" size={18} color={tokens.fg} />}
                    </Pressable>
                  ) : null}
                </View>
                {d.my_review ? <ReviewText text={d.my_review} lineHeight={22} numberOfLines={4} /> : null}
                {d.my_images?.length ? <ReviewImageCarousel images={d.my_images} /> : null}
              </View>
            ) : null}

            {/* 🆕 T914 (أحمد «٢٧ أ») — تصويتُ المجتمع: وجوهٌ صغيرةٌ بنسبها وأفضلُ شخصيّةٍ سطراً — يحجبه الخادمُ تحت ٢٠ صوتاً */}
            {(() => {
              const r = d.reactions;
              if (!r) return null;
              /* 🆕 T975 — الستّةُ دائماً، والقديمةُ الثلاثة («جيد · عادي · سيئ») حين صوّت لها أحدٌ قبل التغيير — فلا تضيع أصواتُها من النسب */
              const shownF: Feeling[] = ALL_FEELINGS.filter((f) => (FEELINGS as readonly string[]).includes(f) || (r.feelings[f] ?? 0) > 0);
              const total = shownF.reduce((a, f) => a + (r.feelings[f] ?? 0), 0);
              const top = total ? shownF.reduce((b, f) => ((r.feelings[f] ?? 0) > (r.feelings[b] ?? 0) ? f : b), shownF[0]) : null;
              const votes = r.characters.reduce((a, c) => a + c.n, 0);
              const best = r.characters[0];
              return (
                <View style={{ marginTop: 18, gap: 10 }}>
                  {total ? (
                    <>
                      <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" }}>
                        <Text size={14} weight="800" muted>{t.epFeelTitle}</Text>
                        <Text size={12} muted>{t.epFeelVotes(total)}</Text>
                      </View>
                      <View style={{ flexDirection: "row" }} accessible accessibilityLabel={shownF.map((f) => `${t.feelingLabel(f)} ${Math.round(((r.feelings[f] ?? 0) * 100) / total)}%`).join("، ")}>
                        {shownF.map((f) => {
                          const pct = Math.round(((r.feelings[f] ?? 0) * 100) / total);
                          const on = f === top;
                          return (
                            <View key={f} style={{ flex: 1, alignItems: "center", gap: 2 }}>
                              <Text size={22} maxFontSizeMultiplier={1} style={{ opacity: on ? 1 : 0.55 }}>{FEELING_EMOJI[f]}</Text>
                              <Text size={12.5} weight="800" color={on ? tokens.accent : tokens.muted} style={{ fontVariant: ["tabular-nums"] }}>{`${pct}%`}</Text>
                              <Text size={11} muted numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{t.feelingLabel(f)}</Text>
                            </View>
                          );
                        })}
                      </View>
                    </>
                  ) : null}
                  {best?.character && votes ? <Text size={13} muted numberOfLines={1}>{t.epBestCharacter(best.character, Math.round((best.n * 100) / votes))}</Text> : null}
                </View>
              );
            })()}

            {/* المراجعات — 🆕 T914: «المراجعاتُ الأخرى» أسطرٌ بفواصل لا صناديق، ومراجعتي فوقُ وحدَها */}
            {(() => {
              const others = d.reviews.filter((r) => !r.mine);
              return (
                <>
                  <Text size={14} weight="800" muted style={{ marginTop: 20 }}>{others.length ? `${me ? t.epOtherReviews : t.epReviewsTitle} · ${others.length}` : me ? t.epOtherReviews : t.epReviewsTitle}</Text>
                  {others.length ? (
                    <View>
                      {others.map((r, i) => (
                        <View key={r.user_id} style={{ paddingVertical: 12, gap: 8, borderBottomWidth: i < others.length - 1 ? 1 : 0, borderColor: tokens.border }}>
                          <Pressable disabled={!r.username} onPress={() => r.username && openProfile(router, r.username, from)} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                            <Avatar uri={r.avatar_url} size={30} />
                            <Text size={14} weight="700" numberOfLines={1} style={{ flex: 1 }}>{r.name}</Text>
                            {typeof r.rating === "number" ? (
                              <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
                                <Icon name="star-filled" size={13} color={STAR} />
                                <Text size={13} weight="800" color={tokens.accent} style={{ fontVariant: ["tabular-nums"] }}>{String(r.rating)}</Text>
                              </View>
                            ) : null}
                          </Pressable>
                          {r.has_spoiler && !d.watched ? (
                            <View style={{ borderRadius: radius.md, backgroundColor: tokens.surface2, padding: 10 }}>
                              <Text size={13} muted>{t.epSpoilerHidden}</Text>
                            </View>
                          ) : (
                            <>
                              <ReviewText text={r.review} lineHeight={22} />
                              {r.images?.length ? <ReviewImageCarousel images={r.images} /> : null}
                            </>
                          )}
                        </View>
                      ))}
                    </View>
                  ) : (
                    <Pressable onPress={me ? () => setSheet(true) : undefined} style={{ paddingVertical: 14 }}>
                      <Text size={14} muted style={{ textAlign: "center" }}>{t.epNoReviews}</Text>
                    </Pressable>
                  )}
                </>
              );
            })()}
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
        </Animated.ScrollView>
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
          extras={{ kind: "tv", id, ep: { s: season, e: episode }, watch: true }}
          busy={rate.isPending}
          onClose={() => setSheet(false)}
          onSave={(v) => {
            rate.mutate(
              { rating: v.rating, review: v.review, spoiler: v.has_spoiler, images: v.images, extras: v.extras },
              /* العرضُ بعد أن يحفظ الخادم: البطاقةُ تقرأ التقييمَ من القاعدة لا من الشاشة */
              { onSuccess: () => v.rating != null && setOffer(true) },
            );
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

      {pickShare && account?.id && d ? (
        <ReviewShareSheet
          onClose={() => setPickShare(false)}
          choose={!!d.my_review?.trim() && !d.my_spoiler}
          /* 🆕 T976 — شاشةُ المعاينة بالمقاسات الأربعة (أحمد «معاينة المشاركة أ»): رأيي في حلقتي من بابه الخاصّ */
          source={{ path: episodeReviewPath(id, account.id, season, episode), title: d.show.name, own: { id, season, episode } }}
          onImage={async (ratingOnly) => {
            sharing.current = true;
            setBusy(true);
            try {
              await shareReviewImage(episodeReviewPath(id, account.id, season, episode), ratingOnly, d.show.name, { id, season, episode });
              setPickShare(false);
            } catch {
              setToast({ text: t.shareFailed, tone: "error" });
            }
            sharing.current = false;
            setBusy(false);
          }}
          onLink={(ratingOnly) => {
            const path = episodeReviewPath(id, account.id, season, episode);
            const out = shortPath(ratingOnly ? ratingOnlyPath(path) : path, { author: account.username, lang: locale });
            return shareLink(d.show.name, `${CONFIG.apiBase}${out}`)
              .catch(() => setToast({ text: t.shareLinkFailed, tone: "error" }))
              .finally(() => setPickShare(false));
          }}
        />
      ) : null}
      {offer ? (
        <Toast text={t.savedToast} tone="success" bottom={insets.bottom + 16} action={{ label: t.shareLinkLabel, onPress: () => void shareCard() }} />
      ) : toast ? (
        <Toast text={toast.text} tone={toast.tone} bottom={insets.bottom + 16} />
      ) : null}
    </View>
  );
}
