import React, { createContext, useContext, useMemo } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { POSTER_FX_LAYER, posterFxOf, type PosterFx } from "@/core/posterFx";

/**
 * 🆕 T690 — **فلاترُ ملصقات الملفّ** (أحمد ٢ ديسمبر «٣أ ٤أ»): الملفُّ يلفّ محتواه بـ`PosterFxScope`، و`PosterCard` يسأل
 * `usePosterFxLayer` — خارجَ الملفّ لا سياقَ فلا طبقةَ ولا كلفة (قراءةُ سياقٍ فارغ).
 * ⚡ **طبقةُ مزجٍ واحدةٌ فوق الملصق** (`mixBlendMode`، RN 0.88 بالمعمار الجديد) — يرسمها معالجُ الرسوميّات: `CALayer`
 * بمرشِّح تركيبٍ على الآيفون، و`BlendMode` على أندرويد ١٠ فما فوق (الأقدمُ يرى الملصقَ بلا فلتر — لا كسر).
 * ⚠️ والحاويةُ معزولة (`isolation`) فلا يمتزج الفلترُ بما تحت البطاقة من صفحة.
 */
/** 🆕 مراجعةُ أندرويد — المزجُ يبدأ من أندرويد ١٠ (API 29)؛ تحته تُرسم الطبقةُ لوناً صلباً يغطّي الملصق، فلا فلترَ هناك أصلاً */
export const POSTER_FX_SUPPORTED = Platform.OS !== "android" || (typeof Platform.Version === "number" && Platform.Version >= 29);

type Ctx = { fx: PosterFx | null; anime: Set<number> };
const PosterFxCtx = createContext<Ctx | null>(null);

export function PosterFxScope({ fx, animeIds, children }: { fx: PosterFx | null | undefined; animeIds: number[]; children: React.ReactNode }) {
  const key = animeIds.join(",");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const value = useMemo<Ctx | null>(() => (fx ? { fx, anime: new Set(animeIds) } : null), [fx, key]);
  return <PosterFxCtx.Provider value={value}>{children}</PosterFxCtx.Provider>;
}

/** الطبقةُ لهذا الملصق — أو `null` (لا فلتر · خارجَ الملفّ) */
export function usePosterFxLayer(kind: "tv" | "movie", id: number): { color: string; blend: "saturation" | "color" } | null {
  const c = useContext(PosterFxCtx);
  if (!c || !POSTER_FX_SUPPORTED) return null;
  const k = posterFxOf(c.fx, kind, c.anime.has(id));
  return k === "none" ? null : POSTER_FX_LAYER[k];
}

/** الطبقةُ نفسُها — تُرسم داخل إطار الملصق بعد الصورة وقبل الشارات */
export function PosterFxLayer({ layer }: { layer: { color: string; blend: "saturation" | "color" } }) {
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: layer.color, mixBlendMode: layer.blend }]} />;
}

/** معاينةُ فلترٍ في ورقته — مربّعٌ صغيرٌ من ملصقٍ حقيقيٍّ بالطبقة نفسِها */
export function PosterFxSwatch({ layer, children }: { layer: { color: string; blend: "saturation" | "color" } | null; children: React.ReactNode }) {
  return (
    <View style={{ isolation: "isolate", overflow: "hidden", flex: 1 }}>
      {children}
      {layer && POSTER_FX_SUPPORTED ? <PosterFxLayer layer={layer} /> : null}
    </View>
  );
}
