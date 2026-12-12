import React, { useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { write } from "../api";
import { useApp } from "../state";
import { Text } from "../ui";
import { haptic } from "../haptics";
import { Chip } from "../library/Chip";
import { Segmented } from "../library/ToolsSheet";
import { Icon } from "../icons";
import { WatchPill, WhenPanel, whenLabel } from "./RateExtras";
import type { SeasonDatesBody, SeasonDatesResult } from "@/core/contracts/track";

/** ما عُلّم للتوّ: الحلقاتُ بأعيانها (ومواسمُها تُشتقّ منها) */
export type WhenTarget = { episodes: { s: number; e: number }[] };

/** تاريخُ موسمٍ واحد: اليوم (لا يُرسل شيء — هو ما كُتب) · وقتُ عرضه · يومٌ يختاره */
export type SeasonChoice = { kind: "now" } | { kind: "aired" } | { kind: "at"; at: string };

/** حدُّ الفعل في الخادم (`backdateSeasonWatches`): ستّون موسماً في الطلب — ما زاد يُرسل دفعاتٍ متتالية لا يُقصّ صامتاً */
const SEASONS_PER_CALL = 60;
/** فوق هذا العدد تُطوى سطورُ المواسم في سطرٍ واحد يُفتح — مسلسلٌ بعشرين موسماً لا يملأ الورقة */
const ROWS_OPEN = 3;

/**
 * ============ 🆕 T925 — «متى شاهدته؟» لكلّ موسم، داخل ورقة التقييم (أحمد ١١ ديسمبر) ============
 *
 * بلقطتين («متى شاهدتَ هذا الموسم؟» ثمّ ورقةُ التقييم): «هذي الثنتين أبغاها في صفحةٍ وحدة، وفيه خيارُ تحديد تاريخٍ لكلّ موسم»، ثمّ
 * «س٥١ د»: اختيارٌ سريعٌ للكلّ وسطرٌ لكلّ موسم، والفترةُ «من – إلى» لاحقاً داخل «تاريخ آخر».
 * - **ورقةٌ واحدة**: تحت النجوم في ورقة التقييم حين تصعد بعد «شاهدته»، ووحدَها (`WhenSheet`) حين لا تقييمَ يُسأل («الموسم كامل»
 *   لموسمٍ ليس الأخير). فلا نافذتان متتاليتان على آيفون ولا مهلةٌ بينهما.
 * - **اليومُ يُفتح مختاراً** — هو الحالُ الحقيقيّة (الحلقاتُ كُتبت الآن)، ولا يُرسل شيئاً. «وقت عرضه» و«تاريخ آخر» يُرسلان مع الحفظ.
 * - **لا يُمسّ إلّا ما عُلّم للتوّ** (`episodes`) — ما شوهد قبله يبقى بتاريخه.
 * ⚖️ عائلتا التحكّم وحدهما: `Segmented` للاختيار و`Chip` لقيمة السطر، والتقويمُ لوحةُ «متى شاهدتها؟» نفسُها (`WhenPanel`) بلا شكلٍ ثانٍ.
 */
export function useSeasonWhen(target: WhenTarget | null | undefined) {
  const seasons = useMemo(() => {
    const by = new Map<number, number>();
    for (const x of target?.episodes ?? []) by.set(x.s, (by.get(x.s) ?? 0) + 1);
    return [...by.entries()].sort((a, b) => a[0] - b[0]).map(([s, n]) => ({ s, n }));
  }, [target]);
  const [choices, setChoices] = useState<Record<number, SeasonChoice>>({});
  const of = (s: number): SeasonChoice => choices[s] ?? { kind: "now" };
  const setAll = (c: SeasonChoice) => setChoices(Object.fromEntries(seasons.map((x) => [x.s, c])));
  const setOne = (s: number, c: SeasonChoice) => setChoices((m) => ({ ...m, [s]: c }));
  const dirty = seasons.some((x) => of(x.s).kind !== "now");
  /** بعد حفظٍ ناجح: ما أُرسل صار الحالَ — فحفظٌ ثانٍ (تقييمٌ فشل فأُعيد) لا يرسله مرّتين */
  const reset = () => setChoices({});
  return { seasons, of, setAll, setOne, dirty, target, reset };
}
export type SeasonWhenState = ReturnType<typeof useSeasonWhen>;

/** يُرسل ما اختير (لا شيءَ لـ«اليوم») — الحصيلةُ عددُ الحلقات التي تغيّر تاريخُها */
export async function commitSeasonDates(showTmdbId: number, sw: SeasonWhenState): Promise<number> {
  const target = sw.target;
  if (!target || !sw.dirty) return 0;
  const moving = sw.seasons.map((x) => ({ s: x.s, c: sw.of(x.s) })).filter((x) => x.c.kind !== "now");
  let updated = 0;
  for (let i = 0; i < moving.length; i += SEASONS_PER_CALL) {
    const part = moving.slice(i, i + SEASONS_PER_CALL);
    const keep = new Set(part.map((x) => x.s));
    const body: SeasonDatesBody = {
      showTmdbId,
      seasons: part.filter((x) => x.c.kind === "aired").map((x) => x.s),
      at: part.flatMap((x) => (x.c.kind === "at" ? [{ s: x.s, at: x.c.at }] : [])),
      episodes: target.episodes.filter((x) => keep.has(x.s)),
    };
    updated += (await write<SeasonDatesResult>("/api/v1/track/season-dates", body)).updated;
  }
  return updated;
}

type Kind = "now" | "yesterday" | "aired" | "other";
/** 🆕 T988 — يومُ أمس (مساءً) بتوقيت الجهاز: «أمس» خانةٌ في الاختيار كما في لوحة الفيلم والحلقة */
function yesterdayIso(): string {
  const n = new Date();
  return new Date(n.getFullYear(), n.getMonth(), n.getDate() - 1, 20, 0, 0).toISOString();
}
function isYesterday(iso: string): boolean {
  const d = new Date(iso);
  const y = new Date();
  y.setDate(y.getDate() - 1);
  return d.getFullYear() === y.getFullYear() && d.getMonth() === y.getMonth() && d.getDate() === y.getDate();
}
const kindOf = (c: SeasonChoice): Kind => (c.kind === "at" ? (isYesterday(c.at) ? "yesterday" : "other") : c.kind);

/** وصفُ الاختيار في الزرّ: اليوم · أمس · وقت عرضه · ٩ ديسمبر */
export function useChoiceLabel() {
  const { t, locale } = useApp();
  return (c: SeasonChoice) => (c.kind === "now" ? t.seasonWhenToday : c.kind === "aired" ? t.seasonWhenAiredShort : whenLabel(c.at, t, locale));
}

/**
 * خاناتُ الاختيار وتقويمُها: اليوم · أمس · وقت عرضه · تاريخ آخر — للكلّ ولكلّ موسم ولورقة «كم شاهدت منه؟».
 * 🆕 T988 — «أمس» أُضيف (لوحةُ الفيلم والحلقة فيها «أمس»)، و«وقت عرضه» يبقى لأنّه للمسلسل وحده.
 */
export function ChoicePicker({ cur, onApply }: { cur: SeasonChoice | null; onApply: (c: SeasonChoice) => void }) {
  const { t } = useApp();
  /** «تاريخ آخر» لُمس ولم يُختر يومٌ بعد: الخانةُ مختارةٌ والتقويمُ مفتوح، والقيمةُ باقيةٌ على حالها حتى يُلمس يوم */
  const [other, setOther] = useState(false);
  const k: Kind | "" = other ? "other" : cur ? kindOf(cur) : "";
  return (
    <View style={{ gap: 12 }}>
      <Segmented
        dense
        items={[
          { id: "now", label: t.seasonWhenToday },
          { id: "yesterday", label: t.whenYesterday },
          { id: "aired", label: t.seasonWhenAiredShort },
          { id: "other", label: t.seasonWhenOther },
        ]}
        value={k}
        onChange={(v) => {
          haptic.pick();
          if (v === "other") {
            setOther(true);
            return;
          }
          setOther(false);
          onApply(v === "yesterday" ? { kind: "at", at: yesterdayIso() } : { kind: v as "now" | "aired" });
        }}
      />
      {k === "other" ? (
        <WhenPanel
          inline
          pickOnly
          value={cur?.kind === "at" ? cur.at : null}
          onDone={(iso) => {
            if (!iso) return;
            setOther(false);
            onApply({ kind: "at", at: iso });
          }}
        />
      ) : null}
    </View>
  );
}

/**
 * 🆕 T988 — **«شاهدته: اليوم» زرٌّ يفتح الخانات تحته** (أحمد ١٢ ديسمبر بلقطة ورقة التقييم: «تحديد التاريخ اعمله مثل الموجود في تقييم
 * الأفلام والحلقات»، ثمّ «أ» «نفذ»): كانت الخاناتُ الثلاث مفتوحةً دائماً تحت النجوم. الآن زرُّ لوحة الفيلم نفسُه (`WatchPill`) بعرض السطر،
 * ولمسُه يفتح الخاناتِ والتقويمَ تحته ويطويها ثانيةً. بلا «على: المنصّة» — المنصّةُ تُحفظ للفيلم والحلقة وحدهما في الخادم.
 */
export function WhenChoice({ value, mixed, onChange }: { value: SeasonChoice; /** المواسمُ مختلفةُ التاريخ: الزرُّ يقولها ولا خانةَ مختارة */ mixed?: boolean; onChange: (c: SeasonChoice) => void }) {
  const { t } = useApp();
  const label = useChoiceLabel();
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: "row" }}>
        <WatchPill on={open || mixed || value.kind !== "now"} icon="calendar" label={t.seriesWhenChip(mixed ? t.seasonWhenMixed : label(value))} onPress={() => setOpen((o) => !o)} expanded={open} />
      </View>
      {open ? (
        <ChoicePicker
          cur={mixed ? null : value}
          onApply={(c) => {
            onChange(c);
            /* اختيارٌ تمّ: الخاناتُ تُطوى كما تُطوى لوحةُ الفيلم — إلّا «تاريخ آخر» الذي يبقى مفتوحاً حتى يُلمس يوم (يُطوى عنده) */
            setOpen(false);
          }}
        />
      ) : null}
    </View>
  );
}

/** القسمُ نفسُه — في ورقة التقييم وفي الورقة الوحيدة */
export function SeasonWhen({ state, disabled }: { state: SeasonWhenState; disabled?: boolean; /** لم يعد له عمل (T988: العنوانُ زرٌّ) — يبقى لمن يمرّره */ heading?: boolean }) {
  const { t, tokens } = useApp();
  const { seasons, of, setAll, setOne } = state;
  const label = useChoiceLabel();
  /** الموسمُ المفتوحُ تقويمُه */
  const [open, setOpen] = useState<number | null>(null);
  const [expanded, setExpanded] = useState(false);
  if (!seasons.length) return null;
  const many = seasons.length > 1;
  const first = of(seasons[0]!.s);
  const mixed = !seasons.every((x) => kindOf(of(x.s)) === kindOf(first) && JSON.stringify(of(x.s)) === JSON.stringify(first));

  const showRows = many && (seasons.length <= ROWS_OPEN || expanded);
  return (
    <View style={{ gap: 12, opacity: disabled ? 0.5 : 1 }} pointerEvents={disabled ? "none" : "auto"}>
      <WhenChoice value={first} mixed={mixed} onChange={setAll} />
      {many && !showRows ? (
        <Pressable
          onPress={() => {
            haptic.pick();
            setExpanded(true);
          }}
          accessibilityRole="button"
          style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44, opacity: pressed ? 0.7 : 1 })}
        >
          <Text size={14} weight="700" style={{ flex: 1 }}>{t.seasonWhenAll(String(seasons.length))}</Text>
          <Chip label={mixed ? t.seasonWhenMixed : label(first)} active={false} onPress={() => setExpanded(true)} trailing={<Icon name="chevron-down" size={12} color={tokens.muted} />} />
        </Pressable>
      ) : null}
      {showRows ? (
        <View>
          {seasons.map((x, i) => {
            const c = of(x.s);
            const on = open === x.s;
            return (
              <View key={x.s} style={{ borderTopWidth: i === 0 ? 0 : 1, borderTopColor: tokens.border, paddingVertical: 8, gap: 10 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 40 }}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text size={14} weight="700" numberOfLines={1}>{t.seasonLabel(x.s)}</Text>
                    <Text size={12} muted numberOfLines={1}>{t.epCountNoun(x.n)}</Text>
                  </View>
                  <Chip
                    label={label(c)}
                    active={on || c.kind !== "now"}
                    onPress={() => {
                      haptic.pick();
                      setOpen(on ? null : x.s);
                    }}
                    trailing={<Icon name="chevron-down" size={12} color={on || c.kind !== "now" ? tokens.accent : tokens.muted} />}
                  />
                </View>
                {on ? <ChoicePicker key={x.s} cur={c} onApply={(v) => { setOne(x.s, v); setOpen(null); }} /> : null}
              </View>
            );
          })}
          <Text size={12} muted style={{ marginTop: 2 }}>{t.seasonWhenRowsHint}</Text>
        </View>
      ) : null}
    </View>
  );
}
