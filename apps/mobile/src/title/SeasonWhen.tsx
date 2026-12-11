import React, { useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { write } from "../api";
import { useApp } from "../state";
import { Text } from "../ui";
import { haptic } from "../haptics";
import { Chip } from "../library/Chip";
import { Segmented } from "../library/ToolsSheet";
import { Icon } from "../icons";
import { WhenPanel, whenLabel } from "./RateExtras";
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

type Kind = "now" | "aired" | "other";
const kindOf = (c: SeasonChoice): Kind => (c.kind === "at" ? "other" : c.kind);

/** القسمُ نفسُه — في ورقة التقييم وفي الورقة الوحيدة */
export function SeasonWhen({ state, disabled, heading = true }: { state: SeasonWhenState; disabled?: boolean; /** الورقةُ الوحيدةُ عنوانُها السؤالُ نفسُه — فلا يُكرَّر */ heading?: boolean }) {
  const { t, tokens, locale } = useApp();
  const { seasons, of, setAll, setOne } = state;
  /** ما يُحرَّر الآن: «الكلّ» أو موسمٌ بعينه — والتقويمُ يُفتح تحته */
  const [open, setOpen] = useState<number | "all" | null>(null);
  /** «تاريخ آخر» لُمس ولم يُختر يومٌ بعد: الخانةُ مختارةٌ والتقويمُ مفتوح، والقيمةُ باقيةٌ على حالها حتى يُلمس يوم */
  const [otherFor, setOtherFor] = useState<number | "all" | null>(null);
  const [expanded, setExpanded] = useState(false);
  if (!seasons.length) return null;
  const many = seasons.length > 1;
  const common = (() => {
    const k = kindOf(of(seasons[0]!.s));
    return seasons.every((x) => kindOf(of(x.s)) === k) ? k : null;
  })();
  const label = (c: SeasonChoice) => (c.kind === "now" ? t.seasonWhenToday : c.kind === "aired" ? t.seasonWhenAiredShort : whenLabel(c.at, t, locale));
  const items = [
    { id: "now", label: t.seasonWhenToday },
    { id: "aired", label: t.seasonWhenAiredShort },
    { id: "other", label: t.seasonWhenOther },
  ];

  /** خانةُ الاختيار وتقويمُها — للكلّ ولكلّ موسم */
  const picker = (who: number | "all") => {
    const cur = who === "all" ? (common ? of(seasons[0]!.s) : null) : of(who);
    const k: Kind | "" = otherFor === who ? "other" : cur ? kindOf(cur) : "";
    const apply = (c: SeasonChoice) => (who === "all" ? setAll(c) : setOne(who, c));
    return (
      <View style={{ gap: 12 }}>
        <Segmented
          dense
          items={items}
          value={k}
          onChange={(v) => {
            haptic.pick();
            if (v === "other") {
              setOtherFor(who);
              return;
            }
            setOtherFor(null);
            apply({ kind: v as "now" | "aired" });
          }}
        />
        {k === "other" ? (
          <WhenPanel
            key={String(who)}
            inline
            pickOnly
            value={cur?.kind === "at" ? cur.at : null}
            onDone={(iso) => {
              if (!iso) return;
              setOtherFor(null);
              apply({ kind: "at", at: iso });
            }}
          />
        ) : null}
      </View>
    );
  };

  const showRows = many && (seasons.length <= ROWS_OPEN || expanded);
  return (
    <View style={{ gap: 12, opacity: disabled ? 0.5 : 1 }} pointerEvents={disabled ? "none" : "auto"}>
      <View style={{ gap: 3 }}>
        {heading ? <Text size={15} weight="800">{t.seasonWhenAsk}</Text> : null}
        <Text size={12} muted style={{ lineHeight: 18 }}>{t.seasonWhenHint}</Text>
      </View>
      {picker("all")}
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
          <Chip label={common ? label(of(seasons[0]!.s)) : t.seasonWhenMixed} active={false} onPress={() => setExpanded(true)} trailing={<Icon name="chevron-down" size={12} color={tokens.muted} />} />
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
                      setOtherFor(null);
                      setOpen(on ? null : x.s);
                    }}
                    trailing={<Icon name="chevron-down" size={12} color={on || c.kind !== "now" ? tokens.accent : tokens.muted} />}
                  />
                </View>
                {on ? picker(x.s) : null}
              </View>
            );
          })}
          <Text size={12} muted style={{ marginTop: 2 }}>{t.seasonWhenRowsHint}</Text>
        </View>
      ) : null}
    </View>
  );
}
