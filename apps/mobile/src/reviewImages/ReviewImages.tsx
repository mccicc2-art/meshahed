import React, { useEffect, useMemo, useState } from "react";
import { AccessibilityInfo, AppState, Pressable, View } from "react-native";
import { Image } from "expo-image";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api";
import { useApp } from "../state";
import { Button, Text } from "../ui";
import { Icon } from "../icons";
import { radius } from "../theme";
import { haptic } from "../haptics";
import { Sheet, useSheetWidth } from "../library/Sheet";
import { Segmented } from "../library/ToolsSheet";
import { seasonQuery } from "../title/SeasonAccordion";
import { REVIEW_IMAGES_MAX, reviewImageKey, type ReviewImage } from "@/core/reviewImages";
import { reviewImageUrl } from "@/core/reviewImageUrl";
import type { ArtPayload } from "../contracts";

/**
 * ====== 🆕 T784 — صورُ الرأي في التطبيق (أحمد ٥ ديسمبر: «١ أ» صورُ العمل والحلقات · «٢ ب» حتى أربع · و GIF · «١ أ» تتبدّل وحدها) ======
 *
 * ثلاثُ قطع، ولا عائلةَ جديدة: المصغّراتُ فوق صفِّ «فيه حرق · صورة · GIF» في لوحة الرأي (شكلُ كاتب الردود في النقاش حرفاً — تصميمُ «أ»)،
 * ومنتقي صور العمل (الورقةُ نفسُها `Sheet` والمقسّمُ نفسُه للمواسم)، والصورُ المتبدّلةُ في بطاقة الرأي. الـGIF من منتقيه القائم (`GifPicker`).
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
 * منتقي صور العمل: خلفيّاتُ العمل (`/api/v1/art`) ثمّ صورُ حلقات الموسم المختار (موسمُ تبويب الحلقات نفسُه — `seasonQuery`).
 * كلُّ صورةٍ تُختار تأخذ رقمَها بالترتيب، والحدُّ ما بقي من الأربع (الـGIF المختارُ يُحسب منها).
 */
export function ReviewImageArtPicker({
  kind,
  id,
  seasons,
  taken,
  onDone,
  onClose,
}: {
  kind: "tv" | "movie";
  id: number;
  /** المواسمُ المبثوثة (بلا الخاصّات) — فارغةٌ للفيلم */
  seasons: number[];
  /** ما في الرأي الآن — يُعرض مختاراً ويُحسب من الحدّ */
  taken: ReviewImage[];
  onDone: (next: ReviewImage[]) => void;
  onClose: () => void;
}) {
  const { t, tokens } = useApp();
  const width = useSheetWidth();
  const [picked, setPicked] = useState<ReviewImage[]>(taken);
  const [season, setSeason] = useState<number | null>(seasons.length ? seasons[seasons.length - 1] : null);
  const art = useQuery({
    queryKey: ["art", kind, id] as const,
    queryFn: async () => (await api<ArtPayload>(`/api/v1/art/${kind}/${id}`)).data,
    staleTime: 10 * 60_000,
  });
  const eps = useQuery({ ...seasonQuery(id, season ?? 1, false), enabled: kind === "tv" && season != null });
  const colW = Math.floor((width - 32 - 8) / 2);
  const toggle = (im: ReviewImage) => {
    const k = reviewImageKey(im);
    setPicked((cur) => {
      if (cur.some((x) => reviewImageKey(x) === k)) return cur.filter((x) => reviewImageKey(x) !== k);
      if (cur.length >= REVIEW_IMAGES_MAX) return cur;
      haptic.pick();
      return [...cur, im];
    });
  };
  const order = (im: ReviewImage) => picked.findIndex((x) => reviewImageKey(x) === reviewImageKey(im));
  const tile = (path: string, label?: string) => {
    const im: ReviewImage = { k: "tmdb", p: path };
    const n = order(im);
    const uri = reviewImageUrl(im, "small");
    return (
      <Pressable
        key={path}
        onPress={() => toggle(im)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: n >= 0 }}
        accessibilityLabel={label ?? t.reviewImagesTitleSec}
        style={{ width: colW, aspectRatio: 16 / 9, borderRadius: radius.md, overflow: "hidden", backgroundColor: tokens.surface2, borderWidth: n >= 0 ? 3 : 0, borderColor: tokens.accent }}
      >
        {uri ? <Image source={{ uri }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" /> : null}
        {label ? (
          <View style={{ position: "absolute", start: 0, end: 0, bottom: 0, paddingHorizontal: 8, paddingTop: 12, paddingBottom: 5, backgroundColor: "rgba(0,0,0,0.55)" }}>
            <Text size={11.5} weight="700" color="#fff" numberOfLines={1}>{label}</Text>
          </View>
        ) : null}
        <View
          style={{
            position: "absolute",
            top: 6,
            end: 6,
            width: 22,
            height: 22,
            borderRadius: 11,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: n >= 0 ? tokens.accent : "rgba(0,0,0,0.35)",
            borderWidth: n >= 0 ? 0 : 1.5,
            borderColor: "rgba(255,255,255,0.85)",
          }}
        >
          {n >= 0 ? <Text size={12} weight="800" color={tokens.onAccent}>{String(n + 1)}</Text> : null}
        </View>
      </Pressable>
    );
  };
  const backdrops = art.data?.backdrops ?? [];
  const stills = (eps.data?.episodes ?? []).filter((e) => !!e.still_path);
  const added = picked.length;
  return (
    <Sheet title={t.reviewImagesPick} onClose={onClose} scroll>
      <View style={{ gap: 10 }}>
        <Text size={13} muted style={{ textAlign: "auto" }}>{t.reviewImagesCount(added, REVIEW_IMAGES_MAX)}</Text>
        <Text size={12.5} weight="700" muted>{t.reviewImagesTitleSec}</Text>
        {art.isLoading ? (
          <View style={{ height: 90, borderRadius: radius.md, backgroundColor: tokens.surface2 }} />
        ) : backdrops.length ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{backdrops.map((p) => tile(p))}</View>
        ) : (
          <Text size={13} muted>{t.reviewImagesEmpty}</Text>
        )}
        {kind === "tv" && seasons.length ? (
          <>
            <Text size={12.5} weight="700" muted style={{ marginTop: 8 }}>{t.reviewImagesEpisodes}</Text>
            {seasons.length > 1 ? (
              <Segmented scroll items={seasons.map((s) => ({ id: String(s), label: t.seasonLabel(s) }))} value={String(season)} onChange={(v) => setSeason(Number(v))} />
            ) : null}
            {eps.isLoading ? (
              <View style={{ height: 90, borderRadius: radius.md, backgroundColor: tokens.surface2 }} />
            ) : (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {stills.map((e) => tile(e.still_path as string, t.episodeNum(e.episode_number)))}
              </View>
            )}
          </>
        ) : null}
        <Button
          label={added ? t.reviewImagesAdd(added) : t.closeLabel}
          variant={added ? "primary" : "ghost"}
          style={{ marginTop: 8 }}
          onPress={() => {
            onDone(picked);
            onClose();
          }}
        />
      </View>
    </Sheet>
  );
}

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
