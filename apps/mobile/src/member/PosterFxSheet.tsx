import React, { useState } from "react";
import { Pressable, View } from "react-native";
import { ReadingRow } from "../ReadingRow";
import { Image } from "expo-image";
import { useQueryClient } from "@tanstack/react-query";
import { useApp } from "../state";
import { Text } from "../ui";
import { Icon } from "../icons";
import { radius } from "../theme";
import { Sheet } from "../library/Sheet";
import { write } from "../api";
import { haptic } from "../haptics";
import { posterFor } from "../poster";
import { PosterFxSwatch } from "../posterFx";
import { NO_POSTER_FX, POSTER_FX, POSTER_FX_LAYER, type PosterFx, type PosterFxKind, type PosterFxType } from "@/core/posterFx";
import type { ProfilePayload } from "@/core/contracts/profile";

/**
 * 🆕 T690 — **ورقةُ فلاتر البوسترات** (أحمد ٢ ديسمبر: «علامه ألوان و الشخص يضغطها و يختار فلتر البوسترات … فلتر افلام و فلتر
 * انميات و فلتر للمسلسلات»). صفٌّ لكلّ نوع، وكلُّ خيارٍ معاينةٌ بملصقٍ من ملفّه هو بالطبقة نفسِها — يرى ما سيراه زائرُه قبل أن
 * يختار. اللمسةُ تُطبَّق فوراً على الملفّ تحت الورقة (الكاش) وتُحفظ؛ والفشلُ يعيدها ويقول.
 */
const SW_W = 58;

export function PosterFxSheet({ d, profileKeyOf, onClose, onFail }: { d: ProfilePayload; profileKeyOf: readonly unknown[]; onClose: () => void; onFail: () => void }) {
  const { t, tokens } = useApp();
  const qc = useQueryClient();
  const [fx, setFx] = useState<PosterFx>(d.poster_fx ?? NO_POSTER_FX);
  const sample = (type: PosterFxType): string | null => {
    const pool =
      type === "movie"
        ? [...d.overview.movies, ...d.favorites.movies]
        : type === "anime"
          ? [...d.overview.anime, ...d.favorites.anime]
          : [...d.overview.shows, ...d.favorites.shows];
    return pool.find((x) => x.poster_path)?.poster_path ?? null;
  };

  const pick = (type: PosterFxType, kind: PosterFxKind) => {
    if (fx[type] === kind) return;
    haptic.pick();
    const before = fx;
    const next = { ...fx, [type]: kind };
    setFx(next);
    const allNone = next.movie === "none" && next.tv === "none" && next.anime === "none";
    qc.setQueryData<ProfilePayload>(profileKeyOf, (p) => (p ? { ...p, poster_fx: allNone ? null : next } : p));
    write<{ poster_fx: PosterFx | null }>("/api/v1/me/prefs/poster-fx", next).catch(() => {
      setFx(before);
      qc.setQueryData<ProfilePayload>(profileKeyOf, (p) => (p ? { ...p, poster_fx: before } : p));
      onFail();
    });
  };

  const rows: { type: PosterFxType; label: string; icon: "film" | "tv" | "torii" }[] = [
    { type: "movie", label: t.posterFxMovies, icon: "film" },
    { type: "tv", label: t.posterFxSeries, icon: "tv" },
    { type: "anime", label: t.posterFxAnime, icon: "torii" },
  ];

  return (
    <Sheet title={t.posterFxTitle} onClose={onClose} scroll>
      <Text size={12} muted style={{ marginBottom: 12 }}>{t.posterFxHint}</Text>
      {rows.map((r) => {
        const path = sample(r.type);
        const uri = path ? posterFor(path, SW_W) : null;
        return (
          <View key={r.type} style={{ marginBottom: 16 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 8 }}>
              <Icon name={r.icon} size={15} color={tokens.muted} />
              <Text size={13} weight="700">{r.label}</Text>
            </View>
            <ReadingRow horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
              {POSTER_FX.map((k) => {
                const on = fx[r.type] === k;
                return (
                  <Pressable key={k} onPress={() => pick(r.type, k)} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={`${r.label}: ${t.posterFxName(k)}`} style={{ width: SW_W, alignItems: "center", gap: 6 }}>
                    <View style={{ width: SW_W, aspectRatio: 2 / 3, borderRadius: radius.sm, borderWidth: 2, borderColor: on ? tokens.accent : "transparent", overflow: "hidden", backgroundColor: tokens.surface2 }}>
                      <PosterFxSwatch layer={k === "none" ? null : POSTER_FX_LAYER[k]}>
                        {uri ? (
                          <Image source={{ uri }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" />
                        ) : (
                          <View style={{ flex: 1, backgroundColor: k === "none" ? tokens.surface2 : "#7a7a7a" }} />
                        )}
                      </PosterFxSwatch>
                    </View>
                    <Text size={11} weight={on ? "700" : "500"} color={on ? tokens.accent : tokens.muted} numberOfLines={1}>{t.posterFxName(k)}</Text>
                  </Pressable>
                );
              })}
            </ReadingRow>
          </View>
        );
      })}
    </Sheet>
  );
}
