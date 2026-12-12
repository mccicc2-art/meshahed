import React, { useState } from "react";
import { ScrollView, View, useWindowDimensions } from "react-native";
import { useApp } from "../state";
import { Button, Text } from "../ui";
import { Sheet } from "../library/Sheet";
import { Segmented } from "../library/ToolsSheet";
import { Bubble, BubbleRow } from "../discover/FilterBubbles";
import type { IconName } from "../icons";
import { FEELINGS, FEELING_EMOJI } from "@/core/ratingExtras";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api";
import { DIARY_ALL, DIARY_RATES, sheetCount, type DiaryFilter, type DiaryOnly, type DiaryOrder, type DiaryYearsPayload } from "@/core/diary";

/**
 * ====== 🆕 T975 — ورقةُ «التصفية» في «يوميات» (أحمد ١٢ ديسمبر: «فلتر عطني مقترح يشبه فلتر اكتشف» ثمّ «فلتر أ») ======
 *
 * **وصفةُ ورقة «اكتشف» نفسُها** (`discover/FilterSheet`) لا شكلٌ ثانٍ (القاعدة ٣): صفوفُ دوائر (`Bubble` · `BubbleRow`) للاختيار
 * بالصورة، والقصيرُ النصّيُّ مقسّمٌ (`Segmented`)، و**مسودّةٌ ثمّ «اعرض النتائج»** — القائمةُ لا تُعاد بعد كلِّ لمسة.
 * - **فقط** (متعدّد): قيّمته · راجعته · أعدته — بالرموز التي بجانب التقييم في السطر.
 * - **الشعور** (متعدّد، «أو»): المشاعرُ الستّة بإيموجيها.
 * - **السنة** (واحدة): دائرةٌ لكلِّ سنةٍ في سجلّك، بملصق عملٍ شاهدتَه فيها إن كان محمَّلاً وإلّا رقمُها.
 * - **التقييم**: حدٌّ أدنى · **الترتيب**: الأحدث أو الأقدم.
 * «الأعلى تقييماً» لم يُبنَ: يحتاج السجلَّ كلَّه في طلبٍ واحد — قيل لأحمد.
 * النوعُ (مسلسلات · أفلام · أنمي) يبقى أزرارَه الظاهرة في الشاشة، فالمسودّةُ تحمله كما هو ولا يُمسح بـ«امسح الكل».
 */
export function DiaryFilterSheet({
  value,
  yearPoster,
  onApply,
  onClose,
}: {
  value: DiaryFilter;
  /** ملصقٌ لكلِّ سنةٍ ممّا حُمِّل من السجلّ */
  yearPoster: Record<number, string | null>;
  onApply: (f: DiaryFilter) => void;
  onClose: () => void;
}) {
  const { t, locale } = useApp();
  const en = locale === "en";
  const [d, setD] = useState<DiaryFilter>(value);
  /* السنواتُ التي فيها مشاهدةٌ فعلاً تُطلب حين تُفتح الورقة (`?years=1`)، وسنةُ الجهاز الحاليّةُ تُضمّ (الخادمُ بتوقيت غرينتش) */
  const yq = useQuery({ queryKey: ["me:diary-years"], queryFn: async () => (await api<DiaryYearsPayload>("/api/v1/me/diary?years=1")).data.years, staleTime: 10 * 60_000 });
  const now = new Date().getFullYear();
  const years = yq.data ? [...new Set([now, ...yq.data])].sort((a, b) => b - a) : [];
  const winH = useWindowDimensions().height;
  /* الورقةُ لا تتجاوز ٨٨٪ والزرّان تحتها لا يُدفعان تحت الحافّة (حسابُ ورقة «اكتشف») */
  const listMax = Math.max(240, Math.min(600, Math.round(winH * 0.88 - 210)));

  const ONLY: { id: DiaryOnly; label: string; icon: IconName }[] = [
    { id: "rated", label: en ? "Rated" : "قيّمته", icon: "star-filled" },
    { id: "reviewed", label: en ? "Reviewed" : "راجعته", icon: "review-lines" },
    { id: "rewatch", label: en ? "Rewatched" : "أعدته", icon: "repeat" },
  ];
  const toggle = <T,>(list: T[], v: T): T[] => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const joined = (xs: string[]) => (xs.length ? xs.join(en ? ", " : "، ") : null);

  return (
    <Sheet title={en ? "Filter" : "التصفية"} onClose={onClose}>
      <ScrollView style={{ maxHeight: listMax }} showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 22, paddingBottom: 8 }}>
        <BubbleRow title={en ? "Only" : "فقط"} value={joined(ONLY.filter((o) => d.only.includes(o.id)).map((o) => o.label))} count={ONLY.length}>
          {ONLY.map((o) => (
            <Bubble key={o.id} multi on={d.only.includes(o.id)} label={o.label} icon={o.icon} onPress={() => setD({ ...d, only: toggle(d.only, o.id) })} />
          ))}
        </BubbleRow>
        <BubbleRow title={en ? "Feeling" : "الشعور"} value={joined(d.feel.map((f) => t.feelingLabel(f)))} count={FEELINGS.length}>
          {FEELINGS.map((f) => (
            <Bubble key={f} multi on={d.feel.includes(f)} label={t.feelingLabel(f)} glyph={FEELING_EMOJI[f]} onPress={() => setD({ ...d, feel: toggle(d.feel, f) })} />
          ))}
        </BubbleRow>
        {years.length > 1 ? (
          <BubbleRow title={en ? "Year" : "السنة"} value={d.year != null ? String(d.year) : null} count={years.length}>
            {years.map((y) => (
              <Bubble key={y} on={d.year === y} label={String(y)} image={yearPoster[y] ?? null} glyph={String(y)} onPress={() => setD({ ...d, year: d.year === y ? null : y })} />
            ))}
          </BubbleRow>
        ) : null}
        <View style={{ gap: 8 }}>
          <Text size={15} weight="800">{en ? "Rating" : "التقييم"}</Text>
          <Segmented
            items={[{ id: "", label: en ? "Any" : "الكل" }, ...DIARY_RATES.map((n) => ({ id: String(n), label: n === 10 ? "10" : `\u2066${n}+\u2069` }))]}
            value={d.minRate == null ? "" : String(d.minRate)}
            onChange={(id) => setD({ ...d, minRate: id ? Number(id) : null })}
          />
        </View>
        <View style={{ gap: 8 }}>
          <Text size={15} weight="800">{en ? "Order" : "الترتيب"}</Text>
          <Segmented
            items={[{ id: "desc", label: en ? "Newest" : "الأحدث" }, { id: "asc", label: en ? "Oldest" : "الأقدم" }]}
            value={d.order}
            onChange={(id) => setD({ ...d, order: id as DiaryOrder })}
          />
        </View>
      </ScrollView>
      <View style={{ flexDirection: "row", gap: 10, alignItems: "center", marginTop: 8 }}>
        <Button label={t.browseClearAll} variant="ghost" style={{ flex: 1 }} onPress={() => setD({ ...DIARY_ALL, type: d.type })} disabled={!sheetCount(d)} />
        <Button label={t.browseApply} variant="primary" style={{ flex: 1.4 }} onPress={() => onApply(d)} />
      </View>
    </Sheet>
  );
}
