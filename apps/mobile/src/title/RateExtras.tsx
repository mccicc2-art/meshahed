import React, { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Image } from "expo-image";
import { useQuery } from "@tanstack/react-query";
import { profileUrl } from "@/core/media";
import { monthName } from "@/core/yearPersona";
import { FEELINGS, FEELING_EMOJI, PLATFORMS, PLATFORM_MAX, cleanPlatform, type CastPick, type FavCharacter, type Feeling, type Platform, type RateExtrasPayload } from "@/core/ratingExtras";
import { useApp } from "../state";
import { Text, TextInput } from "../ui";
import { Icon } from "../icons";
import { api } from "../api";
import { haptic } from "../haptics";
import { Chip } from "../library/Chip";
import { Segmented } from "../library/ToolsSheet";
import { radius } from "../theme";

/**
 * ====== 🆕 T914 — ما حول التقييم في الورقة الكبيرة (أحمد ١١ ديسمبر، المرحلةُ الرابعة) ======
 * «١٥ ب» ثمّ «١٨ ب»: خمسةُ وجوهٍ للشعور (سيئ · عادي · جيد · ممتع · مذهل)، وصفُّ دوائرَ لشخصيّتك المفضّلة (لقطتُه: «الشخصيات تكون كذا»)،
 * وصفٌّ بنصفين فوق صندوق المراجعة: «شاهدتها: اليوم» و«على: المنصّة» («٢٤» ثمّ «٣٢ أ»). اللمسُ يفتح لوحتَه داخل الورقة نفسِها —
 * لا ورقةٌ فوق ورقة (قاعدةُ T788). كلُّه اختياريّ، والطلبُ الوحيد (`rate-extras`) يصدر حين تُفتح الورقة لا قبلها.
 */

export type RateExtrasTarget = { kind: "tv" | "movie"; id: number; ep?: { s: number; e: number }; /** وقتُ المشاهدة ومنصّتُها: للحلقة والفيلم وحدهما */ watch: boolean };

export function useRateExtras(target: RateExtrasTarget | undefined) {
  const qs = target?.ep ? `?s=${target.ep.s}&e=${target.ep.e}` : "";
  const path = target ? `/api/v1/title/${target.kind}/${target.id}/rate-extras` + qs : "";
  return useQuery({
    queryKey: ["rate-extras", target?.kind, target?.id, target?.ep?.s ?? null, target?.ep?.e ?? null],
    queryFn: async () => (await api<RateExtrasPayload>(path)).data,
    enabled: !!target,
    /* تُجلب كلَّ فتحٍ للورقة: ما حُفظ للتوّ يظهر، والطلبُ صغيرٌ لا يصدر إلّا عند الفتح */
    staleTime: 0,
  });
}

function Head({ title }: { title: string }) {
  const { t } = useApp();
  return (
    <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", marginBottom: 10 }}>
      <Text size={14.5} weight="800">{title}</Text>
      <Text size={11.5} muted>{t.rateOptional}</Text>
    </View>
  );
}

/** المشاعرُ الستّة — لمسةٌ ثانيةٌ على المختار تُلغيه.
 *  🆕 T975 (أحمد «المشاعر أ»، التصميم feel1) — **صفّان من ثلاثة**: ستّةٌ في سطرٍ واحدٍ تضيق على الآيفون الصغير. شعورٌ قديمٌ مختارٌ
 *  («جيد · عادي · سيئ») يظهر سابعاً مختاراً كي يُرى ويُلغى، ولا يُعرض لغيره. ⚠️ T988: صار سطراً واحداً بطلب أحمد (انظر تحت) */
export function FeelingRow({ value, onChange }: { value: Feeling | null; onChange: (f: Feeling | null) => void }) {
  const { t, tokens } = useApp();
  return (
    <View>
      <Head title={t.rateFeelAsk} />
      {/* 🆕 T988 (أحمد ١٢ ديسمبر بلقطة الصفّين: «هذي اعملها صف واحد») — الستّةُ في سطرٍ واحد بحصصٍ متساوية: الدائرةُ أصغر (٤٠)
          والكلمةُ تصغر لتتّسع على الآيفون الصغير بدل أن تلتفّ. والشعورُ القديمُ المختارُ سابعٌ في السطر نفسِه */}
      <View style={{ flexDirection: "row" }}>
        {[...FEELINGS, ...(value && !(FEELINGS as readonly string[]).includes(value) ? [value] : [])].map((f) => {
          const on = value === f;
          return (
            <Pressable
              key={f}
              onPress={() => {
                haptic.pick();
                onChange(on ? null : f);
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={t.feelingLabel(f)}
              style={{ flex: 1, minWidth: 0, alignItems: "center", gap: 5, minHeight: 44 }}
            >
              <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: tokens.surface2, borderWidth: 2, borderColor: on ? tokens.accent : "transparent", opacity: value && !on ? 0.55 : 1 }}>
                <Text size={21} maxFontSizeMultiplier={1}>{FEELING_EMOJI[f]}</Text>
              </View>
              <Text size={11} weight={on ? "800" : "500"} color={on ? tokens.accent : tokens.muted} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.2}>{t.feelingLabel(f)}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** صفُّ الدوائر: صورةُ الممثّل واسمُ دوره تحتها، والمختارُ بإطارٍ وعلامة ✓ */
export function CastRow({ cast, loading, value, onChange }: { cast: CastPick[]; loading: boolean; value: FavCharacter | null; onChange: (v: FavCharacter | null) => void }) {
  const { t, tokens } = useApp();
  if (!loading && !cast.length) return null;
  return (
    <View>
      <Head title={t.rateFavCharacter} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} nestedScrollEnabled contentContainerStyle={{ gap: 10, paddingEnd: 8 }}>
        {loading
          ? Array.from({ length: 6 }, (_, i) => <View key={i} style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: tokens.surface2, marginBottom: 20 }} />)
          : cast.map((c) => {
              const on = value?.person_id === c.id;
              const uri = profileUrl(c.profile_path, "w185");
              const label = c.character || c.name;
              return (
                <Pressable
                  key={c.id}
                  onPress={() => {
                    haptic.pick();
                    onChange(on ? null : { person_id: c.id, character: c.character });
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={c.character ? `${c.character} · ${c.name}` : c.name}
                  style={{ width: 62, alignItems: "center", gap: 5 }}
                >
                  <View style={{ width: 54, height: 54, borderRadius: 27, borderWidth: 2, borderColor: on ? tokens.accent : "transparent", padding: 2 }}>
                    <View style={{ flex: 1, borderRadius: 25, overflow: "hidden", backgroundColor: tokens.surface2, alignItems: "center", justifyContent: "center" }}>
                      {uri ? <Image source={{ uri }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" /> : <Text size={18} weight="700" muted>{label.slice(0, 1)}</Text>}
                    </View>
                    {on ? (
                      <View style={{ position: "absolute", bottom: -2, start: -2, width: 20, height: 20, borderRadius: 10, backgroundColor: tokens.accent, alignItems: "center", justifyContent: "center" }}>
                        <Icon name="check" size={12} color={tokens.onAccent} />
                      </View>
                    ) : null}
                  </View>
                  <Text size={11.5} weight={on ? "800" : "500"} color={on ? tokens.accent : tokens.fg} numberOfLines={1} maxFontSizeMultiplier={1.2}>{label}</Text>
                </Pressable>
              );
            })}
      </ScrollView>
    </View>
  );
}

/** «اليوم» · «أمس» · «9 ديسمبر» (والسنةُ حين تختلف) — بتوقيت الجهاز */
export function whenLabel(iso: string | null, t: ReturnType<typeof useApp>["t"], locale: "ar" | "en"): string {
  const d = iso ? new Date(iso) : new Date();
  const now = new Date();
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86_400_000);
  if (diff <= 0) return t.whenToday;
  if (diff === 1) return t.whenYesterday;
  const m = monthName(d.getMonth(), locale);
  return d.getFullYear() === now.getFullYear() ? `${d.getDate()} ${m}` : `${d.getDate()} ${m} ${d.getFullYear()}`;
}

/**
 * 🆕 T988 — **زرُّ السطر وحدَه** (نصفُ «شاهدتها: اليوم | على: المنصّة»): أحمد ١٢ ديسمبر «تحديد التاريخ اعمله مثل الموجود في تقييم الأفلام
 * والحلقات» — تاريخُ المسلسل في ورقة التقييم وفي «كم شاهدت منه؟» صار هذا الزرَّ نفسَه بعرض السطر، لا شكلاً ثانياً
 */
export function WatchPill({ on, icon, label, onPress, expanded }: { on: boolean; icon: "calendar" | "tv"; label: string; onPress: () => void; expanded: boolean }) {
  const { tokens } = useApp();
  return (
    <Pressable
      onPress={() => {
        haptic.pick();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ expanded }}
      style={({ pressed }) => ({ flex: 1, minHeight: 44, borderRadius: radius.pill, borderWidth: 1, borderColor: on ? tokens.accent : tokens.border, backgroundColor: tokens.surface, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, paddingHorizontal: 10, opacity: pressed ? 0.7 : 1 })}
    >
      <Icon name={icon} size={15} color={on ? tokens.accent : tokens.muted} />
      <Text size={13} weight="700" numberOfLines={1} style={{ flexShrink: 1 }} maxFontSizeMultiplier={1.2}>{label}</Text>
    </Pressable>
  );
}

/** الصفُّ بنصفين فوق صندوق المراجعة */
export function WatchRow({ at, platform, open, onWhen, onWhere }: { at: string | null; platform: Platform | null; /** 🆕 T925 — اللوحةُ المفتوحةُ تحته: زرُّها يُضاء */ open?: "when" | "where" | null; onWhen: () => void; onWhere: () => void }) {
  const { t, locale } = useApp();
  const when = whenLabel(at, t, locale);
  return (
    <View style={{ flexDirection: "row", gap: 8 }}>
      <WatchPill on icon="calendar" label={t.watchedWhenChip(when)} onPress={onWhen} expanded={open === "when"} />
      <WatchPill
        on={!!platform || open === "where"}
        icon="tv"
        label={platform ? t.watchedOnChip(t.platformLabel(platform)) : t.watchedOnAsk}
        onPress={onWhere}
        expanded={open === "where"}
      />
    </View>
  );
}

type Slot = "morning" | "noon" | "evening" | "night";
const SLOT_HOUR: Record<Slot, number> = { morning: 9, noon: 14, evening: 19, night: 23 };
const slotOf = (d: Date): Slot => {
  const h = d.getHours();
  return h < 12 ? "morning" : h < 17 ? "noon" : h < 21 ? "evening" : "night";
};

/**
 * لوحةُ «متى شاهدتها؟» (أحمد «٢٢ ب»): «الآن · أمس · تاريخ آخر»، ثمّ شريطُ أيامٍ يُسحب للخلف وفوقه الشهرُ والسنة بسهمين، ولمسُ
 * الشهر يفتح شبكتَه وصفَّ السنوات. الوقتُ تقريبيٌّ بأربعة (صباحاً · ظهراً · مساءً · ليلاً) — لا ساعةَ أصليّة (بناءٌ مدفوع). المستقبلُ مقفل.
 */
export function WhenPanel({
  value,
  onDone,
  inline,
  pickOnly,
  dayOnly,
}: {
  value: string | null;
  onDone: (iso: string | null) => void;
  /**
   * 🆕 T925 (أحمد ١١ ديسمبر «س٥٣ أ»: «إذا باختار الوقت والمنصّة الأشياء الباقية تختفي — ما أبغاها تختفي»): اللوحةُ تحت سطرها والورقةُ
   * كلُّها باقية — فلا عنوانَ ولا «تم»: كلُّ لمسةٍ تُطبَّق فوراً (`onDone` مع كلّ تغيير)، ولمسُ الزرّ ثانيةً يطويها.
   */
  inline?: boolean;
  /** 🆕 T925 — التقويمُ وحدَه (تاريخُ موسمٍ بعينه): «اليوم» و«وقت عرضه» في الخانة فوقه، فلا «الآن · أمس» ثانيةً هنا */
  pickOnly?: boolean;
  /**
   * 🆕 T975 (أحمد ١٢ ديسمبر: «صندوق تعديل اليوم خلّه يفتح نفس الصندوق في التقييم تبع تحديد التاريخ») — «غيّر يوم المشاهدة» في «يوميات»:
   * اليومُ وحدَه — الخادمُ يزيح الأيّامَ وتبقى الساعة (`moveWatchDay`)، فلا صفَّ للوقت هنا، وأوّلُ الخانات «اليوم» لا «الآن»
   */
  dayOnly?: boolean;
}) {
  const { t, tokens, locale } = useApp();
  const now = new Date();
  const init = value ? new Date(value) : now;
  const [mode, setMode] = useState<"now" | "yesterday" | "other">(() => {
    if (pickOnly) return "other";
    const l = whenLabel(value, t, locale);
    return !value || l === t.whenToday ? "now" : l === t.whenYesterday ? "yesterday" : "other";
  });
  const [picked, setPicked] = useState<Date | null>(value ? new Date(init.getFullYear(), init.getMonth(), init.getDate()) : null);
  const [slot, setSlot] = useState<Slot | null>(value && mode !== "now" ? slotOf(init) : null);
  const [month, setMonth] = useState({ y: init.getFullYear(), m: init.getMonth() });
  const [grid, setGrid] = useState(false);
  const days = useMemo(() => {
    const last = month.y === now.getFullYear() && month.m === now.getMonth() ? now.getDate() : new Date(month.y, month.m + 1, 0).getDate();
    return Array.from({ length: last }, (_, i) => new Date(month.y, month.m, last - i));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month.y, month.m]);
  const atMax = month.y === now.getFullYear() && month.m === now.getMonth();
  /* اليومُ المختارُ يتبع الشهرَ المعروض — شهرٌ آخر بلا يومٍ مختارٍ لا يحفظ يوماً غاب عن الشاشة (مراجعةُ الوكيل) */
  const shift = (n: number) => {
    setPicked(null);
    setMonth((c) => {
      const d = new Date(c.y, c.m + n, 1);
      return { y: d.getFullYear(), m: d.getMonth() };
    });
  };
  const emit = (m: typeof mode, p: Date | null, sl: Slot | null) => {
    if (m === "now") return onDone(null);
    const base = m === "yesterday" ? new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1) : p;
    /* T975 — في `dayOnly` النصُّ الفارغُ يقول «لم يُختر يومٌ بعد» فيُطفأ زرُّ الحفظ عند المنادي، لا يبقى اختيارٌ سابقٌ خفيّ */
    if (!base) return dayOnly ? onDone("") : undefined;
    /* ثلاثون ثانية لا صفر (مراجعةُ الوكيل): الثامنةُ مساءً في منطقة +٨ هي ١٢:٠٠:٠٠ بغرينتش بالضبط — ختمُ «وقت العرض» المحجوز (`isNoonStamp`) */
    const d = new Date(base.getFullYear(), base.getMonth(), base.getDate(), sl ? SLOT_HOUR[sl] : 20, 0, 30);
    onDone(new Date(Math.min(d.getTime(), Date.now())).toISOString());
  };
  const done = () => emit(mode, picked, slot);
  /* T975 — اليومُ وحدَه: كلُّ تبدّلٍ في الخانة أو اليوم (ومنه شهرٌ جديدٌ يمحو اليومَ المختار) يُبلَّغ، فما يُحفظ هو ما يُرى */
  useEffect(() => {
    if (dayOnly && inline) emit(mode, picked, null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dayOnly, inline, mode, picked]);
  /* في السطر: كلُّ تغييرٍ يُطبَّق في لمسته — وشهرٌ بلا يومٍ مختارٍ لا يكتب شيئاً حتى يُختار اليوم */
  const live = (m: typeof mode, p: Date | null, sl: Slot | null) => {
    /* T975 — في `dayOnly` يُبلِّغ التأثيرُ وحدَه (لا إرسالَ مزدوج) */
    if (inline && !dayOnly) emit(m, p, sl);
  };
  const WEEK = locale === "en" ? ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] : ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
  const years = Array.from({ length: 8 }, (_, i) => now.getFullYear() - i);
  /* T975 (المدقّق) — أقدمُ شهرٍ يُعرض يناير آخرِ سنةٍ في الصفّ: سهمُ «السابق» يقف عنده كما يقف «التالي» عند الشهر الحاليّ */
  const atMin = month.y === years[years.length - 1] && month.m === 0;
  return (
    <View style={{ gap: 14 }}>
      {inline && !grid ? null : <Text size={16} weight="800" style={{ textAlign: "center" }}>{grid ? t.whenPickMonth : t.whenTitle}</Text>}
      {grid ? (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {years.map((y) => <Chip key={y} label={String(y)} active={month.y === y} onPress={() => { setPicked(null); setMonth((c) => ({ y, m: y === now.getFullYear() ? Math.min(c.m, now.getMonth()) : c.m })); }} />)}
          </ScrollView>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {Array.from({ length: 12 }, (_, m) => {
              const future = month.y === now.getFullYear() && m > now.getMonth();
              const on = m === month.m;
              return (
                <Pressable
                  key={m}
                  disabled={future}
                  onPress={() => {
                    haptic.pick();
                    setMonth((c) => ({ y: c.y, m }));
                    setPicked(null);
                    setGrid(false);
                  }}
                  style={{ width: "31.5%", minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: on ? tokens.accent : tokens.border, backgroundColor: tokens.surface, alignItems: "center", justifyContent: "center", opacity: future ? 0.3 : 1 }}
                >
                  <Text size={14} weight={on ? "800" : "500"} color={on ? tokens.accent : tokens.fg}>{monthName(m, locale)}</Text>
                </Pressable>
              );
            })}
          </View>
        </>
      ) : (
        <>
          {pickOnly ? null : <Segmented
            items={[{ id: "now", label: dayOnly ? t.whenToday : t.whenNow }, { id: "yesterday", label: t.whenYesterday }, { id: "other", label: t.whenOther }]}
            value={mode}
            onChange={(v) => {
              setMode(v as typeof mode);
              live(v as typeof mode, picked, slot);
            }}
          />}
          {mode === "other" ? (
            <>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                <Chip size="md" label={`${monthName(month.m, locale)} ${month.y}`} active={false} onPress={() => setGrid(true)} trailing={<Icon name="chevron-down" size={12} color={tokens.muted} />} />
                <View style={{ flexDirection: "row", gap: 8 }}>
                  {/* السابقُ في البداية والتالي في النهاية — والسهمُ يتبع اتّجاه القراءة */}
                  <Pressable disabled={atMin} onPress={() => shift(-1)} accessibilityLabel={t.whenPrevMonth} hitSlop={6} style={{ width: 38, height: 38, borderRadius: 19, borderWidth: 1, borderColor: tokens.border, alignItems: "center", justifyContent: "center", opacity: atMin ? 0.3 : 1 }}>
                    <View style={{ transform: [{ rotate: locale === "ar" ? "-90deg" : "90deg" }] }}><Icon name="chevron-down" size={14} color={tokens.fg} /></View>
                  </Pressable>
                  <Pressable disabled={atMax} onPress={() => shift(1)} accessibilityLabel={t.whenNextMonth} hitSlop={6} style={{ width: 38, height: 38, borderRadius: 19, borderWidth: 1, borderColor: tokens.border, alignItems: "center", justifyContent: "center", opacity: atMax ? 0.3 : 1 }}>
                    <View style={{ transform: [{ rotate: locale === "ar" ? "90deg" : "-90deg" }] }}><Icon name="chevron-down" size={14} color={tokens.fg} /></View>
                  </Pressable>
                </View>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} nestedScrollEnabled contentContainerStyle={{ gap: 8 }}>
                {days.map((d) => {
                  const on = !!picked && d.getTime() === picked.getTime();
                  return (
                    <Pressable
                      key={d.getTime()}
                      onPress={() => {
                        haptic.pick();
                        setPicked(d);
                        live(mode, d, slot);
                      }}
                      accessibilityState={{ selected: on }}
                      style={{ width: 58, paddingVertical: 8, borderRadius: 14, borderWidth: 1, borderColor: on ? tokens.accent : tokens.border, backgroundColor: tokens.surface, alignItems: "center", gap: 2 }}
                    >
                      <Text size={11} muted numberOfLines={1}>{WEEK[d.getDay()]}</Text>
                      <Text size={18} weight="800" color={on ? tokens.accent : tokens.fg} style={{ fontVariant: ["tabular-nums"] }}>{String(d.getDate())}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </>
          ) : null}
          {mode !== "now" && !dayOnly ? (
            <View style={{ gap: 8 }}>
              <Text size={12} muted>{t.whenTimeOptional}</Text>
              <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
                {(["morning", "noon", "evening", "night"] as const).map((s) => <Chip key={s} size="md" label={t.whenSlot(s)} active={slot === s} onPress={() => {
                      const next = slot === s ? null : s;
                      setSlot(next);
                      live(mode, picked, next);
                    }} />)}
              </View>
            </View>
          ) : null}
        </>
      )}
      {grid || inline ? null : (
        <Pressable onPress={done} disabled={mode === "other" && !picked} accessibilityRole="button" style={({ pressed }) => ({ minHeight: 48, borderRadius: radius.pill, backgroundColor: tokens.accent, alignItems: "center", justifyContent: "center", opacity: mode === "other" && !picked ? 0.4 : pressed ? 0.8 : 1 })}>
          <Text size={15} weight="800" color={tokens.onAccent}>{t.whenDone}</Text>
        </Pressable>
      )}
    </View>
  );
}

/**
 * «على أي منصة؟» — **صفٌّ واحدٌ يُسحب** (أحمد: «لا تصير سطرين، سطر واحد يمرر فيها»)، للأفلام «السينما» أوّلاً («٣٢ أ»)، والمقترَحُ من
 * المزامنة يأتي مختاراً. «أخرى» يفتح حقلاً يُكتب فيه اسمُ المنصّة («وإذا ضغط أخرى يكتب أي المنصة»).
 */
export function WherePanel({ value, movie, onPick, inline }: { value: Platform | null; movie: boolean; onPick: (p: Platform | null) => void; /** 🆕 T925 «س٥٣ أ» — تحت سطرها بلا عنوان */ inline?: boolean }) {
  const { t, tokens } = useApp();
  const list: string[] = movie ? ["cinema", ...PLATFORMS.filter((p) => p !== "cinema")] : PLATFORMS.filter((p) => p !== "cinema");
  const custom = value && !list.includes(value) ? value : null;
  const [typing, setTyping] = useState(!!custom);
  const [name, setName] = useState(custom ?? "");
  return (
    <View style={{ gap: 14 }}>
      {inline ? null : <Text size={16} weight="800" style={{ textAlign: "center" }}>{t.whereTitle}</Text>}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} nestedScrollEnabled contentContainerStyle={{ gap: 8 }}>
        {list.map((p) => (
          <Chip
            key={p}
            size="md"
            label={t.platformLabel(p)}
            active={value === p && !typing}
            onPress={() => {
              haptic.pick();
              /* T925 — في السطر لا تُطوى اللوحةُ بعد اللمس: منصّةٌ من القائمة بعد «أخرى» تُغلق حقلَ الكتابة وتُضاء رقاقتُها */
              setTyping(false);
              onPick(value === p ? null : p);
            }}
          />
        ))}
        <Chip size="md" label={custom ?? t.platformOther} active={typing || !!custom} onPress={() => setTyping(true)} />
      </ScrollView>
      {typing ? (
        <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
          <TextInput
            value={name}
            onChangeText={(v) => setName(v.slice(0, PLATFORM_MAX))}
            autoFocus
            maxLength={PLATFORM_MAX}
            placeholder={t.platformOtherPh}
            placeholderTextColor={tokens.muted}
            returnKeyType="done"
            onSubmitEditing={() => onPick(cleanPlatform(name))}
            style={{ flex: 1, minHeight: 44, borderRadius: 14, borderWidth: 1, borderColor: tokens.accent, backgroundColor: tokens.surface2, paddingHorizontal: 14, color: tokens.fg, fontSize: 15 }}
          />
          <Pressable disabled={!cleanPlatform(name)} onPress={() => onPick(cleanPlatform(name))} accessibilityRole="button" style={{ minHeight: 44, paddingHorizontal: 18, borderRadius: radius.pill, backgroundColor: tokens.accent, alignItems: "center", justifyContent: "center", opacity: cleanPlatform(name) ? 1 : 0.4 }}>
            <Text size={14} weight="800" color={tokens.onAccent}>{t.whenDone}</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}
