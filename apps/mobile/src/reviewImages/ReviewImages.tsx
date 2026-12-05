import React, { useEffect, useMemo, useState } from "react";
import { AccessibilityInfo, AppState, Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { Image } from "expo-image";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api";
import { useApp } from "../state";
import { Text, TextInput } from "../ui";
import { SYSTEM_FONT_CAP } from "../fontScale";
import { GifPanel, PickBadge } from "../messages/PanelModes";
import { Icon } from "../icons";
import { radius } from "../theme";
import { haptic } from "../haptics";
import { useSheetWidth } from "../library/Sheet";
import { Segmented } from "../library/ToolsSheet";
import { seasonQuery } from "../title/SeasonAccordion";
import { REVIEW_IMAGES_MAX, reviewImageKey, type ReviewImage } from "@/core/reviewImages";
import { reviewImageUrl } from "@/core/reviewImageUrl";
import type { ArtPayload } from "../contracts";

/**
 * ====== 🆕 T784 — صورُ الرأي في التطبيق (أحمد ٥ ديسمبر: «١ أ» صورُ العمل والحلقات · «٢ ب» حتى أربع · و GIF · «١ أ» تتبدّل وحدها) ======
 *
 * ثلاثُ قطع، ولا عائلةَ جديدة: المصغّراتُ فوق صفِّ «فيه حرق · صورة · GIF» في لوحة الرأي (شكلُ كاتب الردود في النقاش حرفاً — تصميمُ «أ»)،
 * ومنتقي صور العمل (الورقةُ نفسُها `Sheet` والمقسّمُ نفسُه للمواسم)، والصورُ المتبدّلةُ في بطاقة الرأي. الـGIF من شبكة لوحة الرسائل نفسِها (`GifPanel` — T788).
 * **لا ملفَّ يُرفع**: مساراتُ TMDB ومعرّفاتُ GIPHY، والعنوانُ يُبنى من قالبه (`reviewImageUrl`، D-362).
 */

/** المصغّراتُ المختارة بزرِّ حذف — تُرسم فوق صفِّ الأدوات */
export function ReviewImageThumbs({ items, onRemove }: { items: ReviewImage[]; onRemove: (im: ReviewImage) => void }) {
  const { t, tokens } = useApp();
  if (!items.length) return null;
  return (
    <View style={{ flexDirection: "row", gap: 8 }}>
      {items.map((im) => {
        const uri = reviewImageUrl(im, "small", "webp");
        return (
          <View key={reviewImageKey(im)} style={{ flex: 1, maxWidth: "25%", aspectRatio: 16 / 9, borderRadius: radius.md, overflow: "hidden", backgroundColor: tokens.surface2 }}>
            {uri ? <Image source={{ uri }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" autoplay /> : null}
            {im.k === "gif" ? (
              <View style={{ position: "absolute", bottom: 4, end: 4, backgroundColor: "rgba(0,0,0,0.72)", borderRadius: 5, paddingHorizontal: 5 }}>
                <Text size={9.5} weight="700" color="#fff">GIF</Text>
              </View>
            ) : null}
            <Pressable
              onPress={() => onRemove(im)}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={t.reviewImagesRemove}
              style={{ position: "absolute", top: 4, end: 4, width: 22, height: 22, borderRadius: 11, backgroundColor: "rgba(0,0,0,0.72)", alignItems: "center", justifyContent: "center" }}
            >
              <Icon name="close" size={11} color="#fff" />
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

/**
 * 🆕 T788 — **لوحةُ الصور مكانَ لوحة المفاتيح** (أحمد: «معاينة الصور و الgif سيئة اعملها مثل الي الرسايل تكون الصور داخل الكيبورد» · «٣ أ»):
 * تبويبان «صور العمل · GIF» وشبكةٌ بثلاثة أعمدة بارتفاع لوحة المفاتيح، داخل لوحة الرأي نفسِها لا ورقةٌ فوقها. اللمسةُ تضيف أو تزيل
 * فوراً (كلوحة الرسائل) والرقمُ ترتيبُها. ومراجعةُ الحلقة ترى **صورَ تلك الحلقة وحدها** (أحمد: «فقط يظهر لي صور من تلك الحلقة»).
 */
export function ReviewImagePanel({
  kind,
  id,
  seasons,
  episode,
  value,
  onChange,
  tab,
  onTab,
}: {
  kind: "tv" | "movie";
  id: number;
  /** المواسمُ المبثوثة (بلا الخاصّات) — فارغةٌ للفيلم ولمراجعة الحلقة */
  seasons: number[];
  /** مراجعةُ حلقة: صورُها وحدها */
  episode?: { s: number; e: number };
  value: ReviewImage[];
  onChange: (next: ReviewImage[]) => void;
  tab: "art" | "gif";
  onTab: (t: "art" | "gif") => void;
}) {
  const { t, tokens } = useApp();
  const width = useSheetWidth();
  const { height: winH } = useWindowDimensions();
  /* ارتفاعُ لوحة المفاتيح تقريباً، ويصغر في الشاشات القصيرة فلا يدفع حقلَ الكتابة تحت حافّة الورقة (مراجعةُ T788) */
  const panelH = Math.max(200, Math.min(PANEL_H, Math.round(winH * 0.34)));
  const [season, setSeason] = useState<number | null>(seasons.length ? seasons[seasons.length - 1] : null);
  const [q, setQ] = useState("");
  const art = useQuery({
    queryKey: ["art", kind, id, episode?.s ?? null, episode?.e ?? null] as const,
    queryFn: async () => (await api<ArtPayload>(`/api/v1/art/${kind}/${id}${episode ? `?s=${episode.s}&e=${episode.e}` : ""}`)).data,
    staleTime: 10 * 60_000,
    enabled: tab === "art",
  });
  const eps = useQuery({ ...seasonQuery(id, season ?? 1, false), enabled: tab === "art" && kind === "tv" && !episode && season != null });
  const cell = Math.floor((width - 32 - 12) / 3);
  const order = (im: ReviewImage) => value.findIndex((x) => reviewImageKey(x) === reviewImageKey(im));
  const toggle = (im: ReviewImage) => {
    const n = order(im);
    if (n >= 0) return onChange(value.filter((x) => reviewImageKey(x) !== reviewImageKey(im)));
    if (value.length >= REVIEW_IMAGES_MAX) return;
    haptic.pick();
    onChange([...value, im]);
  };
  const tile = (im: ReviewImage, uri: string | null, label?: string, ratio = 16 / 9) => {
    const n = order(im);
    return (
      <Pressable
        key={reviewImageKey(im)}
        onPress={() => toggle(im)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: n >= 0 }}
        accessibilityLabel={label ?? (im.k === "gif" ? "GIF" : t.reviewImagesTitleSec)}
        style={{ width: cell, aspectRatio: ratio, borderRadius: radius.md, overflow: "hidden", backgroundColor: tokens.surface2, borderWidth: n >= 0 ? 3 : 0, borderColor: tokens.accent }}
      >
        {uri ? <Image source={{ uri }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" autoplay /> : null}
        {label ? (
          <View style={{ position: "absolute", start: 0, end: 0, bottom: 0, paddingHorizontal: 6, paddingTop: 8, paddingBottom: 3, backgroundColor: "rgba(0,0,0,0.55)" }}>
            <Text size={10.5} weight="700" color="#fff" numberOfLines={1}>{label}</Text>
          </View>
        ) : null}
        <PickBadge n={n} />
      </Pressable>
    );
  };
  const grid = (children: React.ReactNode) => <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{children}</View>;
  const skeleton = <View style={{ height: cell * (9 / 16), borderRadius: radius.md, backgroundColor: tokens.surface2 }} />;
  const backdrops = art.data?.backdrops ?? [];
  const stills = (eps.data?.episodes ?? []).filter((e) => !!e.still_path);
  return (
    <View style={{ height: panelH, borderTopWidth: 1, borderTopColor: tokens.divider, marginHorizontal: -16, paddingHorizontal: 16, paddingTop: 4 }}>
      <Segmented items={[{ id: "art", label: episode ? t.reviewImagesTabEp : t.reviewImagesTabArt }, { id: "gif", label: "GIF" }]} value={tab} onChange={(v) => onTab(v as "art" | "gif")} />
      {tab === "gif" ? (
        <TextInput
          maxFontSizeMultiplier={SYSTEM_FONT_CAP}
          value={q}
          onChangeText={(v) => setQ(v.slice(0, 60))}
          placeholder={t.gifSearch}
          placeholderTextColor={tokens.muted}
          accessibilityLabel={t.gifSearch}
          autoCorrect={false}
          returnKeyType="search"
          style={{ marginTop: 8, minHeight: 40, backgroundColor: tokens.surface2, borderWidth: 1, borderColor: tokens.border, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8, fontSize: 15, color: tokens.fg, textAlign: "left" }}
        />
      ) : null}
      {tab === "gif" ? (
        /* شبكةُ الـGIF هي شبكةُ لوحة الرسائل نفسُها (أحمد ٦ ديسمبر «١ ب»: قطعةٌ واحدة) — بالأخيرة والتحميلِ المتتابع ونسبةِ GIPHY،
           وتُركَّب مع تبويبها وحدَه فلا نداءَ لـGIPHY ما دامت صورُ العمل معروضة. حافّتاها السالبتان لأنّها تقيس العرضَ كاملاً */
        <View style={{ flex: 1, marginTop: 6, marginHorizontal: -16 }}>
          <GifPanel term={q} compact={false} width={width} onPick={(gid) => toggle({ k: "gif", id: gid })} order={(gid) => order({ k: "gif", id: gid })} />
        </View>
      ) : (
        <ScrollView nestedScrollEnabled style={{ flex: 1, marginTop: 8 }} contentContainerStyle={{ gap: 10, paddingBottom: 12 }} keyboardShouldPersistTaps="handled">
          {art.isLoading ? skeleton : backdrops.length ? grid(backdrops.map((p) => tile({ k: "tmdb", p }, reviewImageUrl({ k: "tmdb", p }, "small")))) : <Text size={13} muted>{t.reviewImagesEmpty}</Text>}
          {kind === "tv" && !episode && seasons.length ? (
            <>
              <Text size={12.5} weight="700" muted>{t.reviewImagesEpisodes}</Text>
              {seasons.length > 1 ? (
                <Segmented scroll items={seasons.map((s) => ({ id: String(s), label: t.seasonLabel(s) }))} value={String(season)} onChange={(v) => setSeason(Number(v))} />
              ) : null}
              {eps.isLoading ? skeleton : grid(stills.map((e) => tile({ k: "tmdb", p: e.still_path as string }, reviewImageUrl({ k: "tmdb", p: e.still_path as string }, "small"), t.episodeNum(e.episode_number))))}
            </>
          ) : null}
        </ScrollView>
      )}
    </View>
  );
}

/** أقصى ارتفاعٍ للوحة — قرابةَ لوحة المفاتيح التي تحلّ محلّها */
export const PANEL_H = 300;

/**
 * صورُ الرأي في بطاقته: صورةٌ ١٦:٩ تتبدّل كلَّ ثلاث ثوانٍ (أحمد «١ أ» — «تتكرر»)، وتبدأ دائماً من الأولى، وتقف حين يطلب الجهازُ
 * حركةً أقلّ أو يذهب التطبيقُ للخلفيّة (مراجعةُ المصمّم: بطاقاتٌ كثيرةٌ تتحرّك معاً تشتّت). اللمسةُ تنقل للتالية. والحرقُ يحجبها مع النصّ.
 */
export function ReviewImageCarousel({ images, hidden }: { images: ReviewImage[]; hidden?: boolean }) {
  const { tokens } = useApp();
  const [i, setI] = useState(0);
  const [still, setStill] = useState(false);
  const [active, setActive] = useState(AppState.currentState === "active");
  useEffect(() => {
    let live = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((v) => {
      if (live) setStill(!!v);
    });
    const sub = AppState.addEventListener("change", (s) => setActive(s === "active"));
    return () => {
      live = false;
      sub.remove();
    };
  }, []);
  const n = images.length;
  useEffect(() => {
    if (n < 2 || still || !active || hidden) return;
    const timer = setInterval(() => setI((x) => (x + 1) % n), 3000);
    return () => clearInterval(timer);
  }, [n, still, active, hidden]);
  const uris = useMemo(() => images.map((im) => reviewImageUrl(im, "full", "webp")), [images]);
  if (!n || hidden) return null;
  const cur = uris[i % n];
  return (
    <Pressable onPress={() => n > 1 && setI((x) => (x + 1) % n)} style={{ marginTop: 10, borderRadius: radius.md, overflow: "hidden", aspectRatio: 16 / 9, backgroundColor: tokens.surface2 }}>
      {cur ? <Image source={{ uri: cur }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" transition={250} autoplay /> : null}
      {n > 1 ? (
        <View style={{ position: "absolute", bottom: 8, start: 0, end: 0, flexDirection: "row", justifyContent: "center", gap: 5 }}>
          {images.map((im, k) => (
            <View key={reviewImageKey(im)} style={{ width: k === i % n ? 16 : 5, height: 5, borderRadius: 3, backgroundColor: k === i % n ? tokens.accent : "rgba(255,255,255,0.6)" }} />
          ))}
        </View>
      ) : null}
    </Pressable>
  );
}
