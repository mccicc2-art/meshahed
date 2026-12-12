import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, View } from "react-native";
import { Image } from "expo-image";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api";
import { SharePreview } from "../share/SharePreview";
import { useApp } from "../state";
import { Button, Text } from "../ui";
import { Sheet } from "../library/Sheet";
import { Segmented } from "../library/ToolsSheet";
import { SwitchPill } from "../settings/ui";
import { posterFor } from "../poster";
import { haptic } from "../haptics";
import type { HistoryCardPayload } from "@/core/contracts/profile";

/**
 * ====== 🆕 «شارك سجلّك» — بطاقةُ سجلّ المشاهدة (أحمد ٢٥ و٢٦ نوفمبر: «١ب» الأسبوعُ الحاليّ · «٢ب» الشهرُ من يومه الأوّل ·
 * «٣أ» يُخفي ما لا يريد · «٤ب» الزرُّ في رأس السجلّ · «ن٥ ب» الشكل) ======
 *
 * ورقةٌ واحدة: المدّةُ (عائلةُ المقسّم)، ثمّ أعمالُها بترتيب البطاقة ومفتاحٌ لكلٍّ منها، ثمّ «شارك البطاقة». الصورةُ تُرسم على
 * الخادم (`/api/v1/me/history-card/image`) بما بقي مُشعلاً، وتُكتب في الكاش ثمّ تُسلَّم لورقة المشاركة — وصفةُ «شارك تقريرك».
 */
export function HistoryShareSheet({ onClose }: { onClose: () => void }) {
  const { t, tokens } = useApp();
  const [period, setPeriod] = useState<"week" | "month">("week");
  const [hidden, setHidden] = useState<ReadonlySet<string>>(() => new Set());
  const q = useQuery({
    queryKey: ["me:history-card", period],
    queryFn: async () => (await api<HistoryCardPayload>(`/api/v1/me/history-card?p=${period}`)).data,
    staleTime: 60_000,
  });
  /* مدّةٌ أخرى: ما أُخفي في الأولى ليس قرارَ الثانية */
  useEffect(() => {
    setHidden(new Set());
  }, [period]);

  const titles = q.data?.titles ?? [];
  const shown = titles.filter((x) => !hidden.has(x.key));
  const heroKey = shown[0]?.key;

  const toggle = useCallback((k: string) => {
    haptic.pick();
    setHidden((h) => {
      const n = new Set(h);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });
  }, []);

  /* 🆕 T976 — «شارك» يفتح المعاينة (أحمد ١٢ ديسمبر «اي موقع فيه مشاركة لازم يكون فيه معاينة»): الصورةُ بما بقي مُشعلاً، ومنها
     «احفظ الصورة» و«شارك الصورة». السجلُّ بلا رابطٍ عامّ فلا زرَّ رابط؛ والورقةُ تبقى تحتها فيُعاد الاختيارُ ثمّ المعاينة */
  const [preview, setPreview] = useState<string | null>(null);
  const share = useCallback(() => {
    if (!shown.length) return;
    haptic.pick();
    const hide = [...hidden].join(",");
    setPreview(`/api/v1/me/history-card/image?p=${period}${hide ? `&hide=${encodeURIComponent(hide)}` : ""}`);
  }, [shown.length, hidden, period]);

  return (
    <Sheet title={t.historyShareTitle} onClose={onClose}>
      <View style={{ gap: 12, paddingBottom: 8 }}>
        <Segmented
          items={[
            { id: "week", label: t.historyShareWeek },
            { id: "month", label: t.historyShareMonth },
          ]}
          value={period}
          onChange={(v) => setPeriod(v === "month" ? "month" : "week")}
        />
        {q.data?.range ? <Text size={13} muted>{`${q.data.range} · ${t.historyShareHint}`}</Text> : null}
        {!q.data ? (
          <ActivityIndicator color={tokens.accent} style={{ paddingVertical: 28 }} />
        ) : !titles.length ? (
          <Text muted style={{ textAlign: "center", paddingVertical: 28 }}>{t.historyShareEmpty}</Text>
        ) : (
          <ScrollView style={{ maxHeight: 360 }} contentContainerStyle={{ gap: 2 }}>
            {titles.map((x) => {
              const on = !hidden.has(x.key);
              const uri = posterFor(x.poster_path, 54);
              return (
                <Pressable
                  key={x.key}
                  onPress={() => toggle(x.key)}
                  accessibilityRole="switch"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={x.title}
                  style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, paddingVertical: 6, opacity: on ? 1 : 0.5 }}
                >
                  <View style={{ width: 34, aspectRatio: 2 / 3, borderRadius: 6, overflow: "hidden", backgroundColor: tokens.surface2 }}>
                    {uri ? <Image source={{ uri }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" /> : null}
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text size={15} weight="600" numberOfLines={1}>{x.title}</Text>
                    {x.key === heroKey ? <Text size={12} weight="700" color={tokens.accent}>{t.historyShareHero}</Text> : null}
                  </View>
                  <SwitchPill checked={on} />
                </Pressable>
              );
            })}
          </ScrollView>
        )}
        <Button label={t.historyShareCta} onPress={share} disabled={!shown.length} />
      </View>
      {preview ? (
        <SharePreview title={t.historyShareTitle} formats={[{ id: "history", label: t.historyShareTitle }]} imagePath={() => preview} dialogTitle={t.historyShareTitle} onClose={() => setPreview(null)} />
      ) : null}
    </Sheet>
  );
}
