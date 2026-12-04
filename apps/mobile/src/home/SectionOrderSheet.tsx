import React, { useState } from "react";
import { Pressable, View } from "react-native";
import { useApp } from "../state";
import { Text, Button } from "../ui";
import { Icon, iconOr } from "../icons";
import { Sheet } from "../library/Sheet";
import { DragList } from "../library/DragList";
import { radius } from "../theme";
import { haptic } from "../haptics";
import { SwitchPill } from "../settings/ui";
import { HOME_SECTIONS, homeSectionMeta, type HomeSection } from "@/core/homePrefs";

/**
 * ورقةُ ترتيب أقسام الرئيسية — `HomeSectionsOrder` + `SectionOrderList` الويبيّتان
 * (Phase 11-H · H4، D-595): السجلُّ كاملاً، الظاهرُ بترتيبه أوّلاً وله «أعلى/أسفل»
 * و«إخفاء»، والمخفيُّ مشطوباً في الذيل وله «إظهار» — ولا يُحذف قسمٌ من السجلّ
 * (يعود بضغطة). ⚖️ **🆕 ١٤ أكتوبر: السحبُ بدل السهمين** (أحمد: «شيل الاسهم ما يحتاج دام اقدر اسحبها»، ثمّ «١أ»
 * — الترتيبُ كلُّه في التطبيق بالسحب) — نقضٌ مسجَّلٌ لـ«أسهمٌ لا سحب»، والمحرّكُ `DragList` نفسُه الذي يرتّب
 * طابورَ «للمشاهدة» وأقسامَ ودجت لوبز. الحفظُ للمشترك (D-791): الخادمُ يرفض
 * `needsPlus` والشاشةُ تفتح `/plus`.
 */

/**
 * 🆕 D-1630 — **القائمةُ نفسُها في الصفحة وفي الورقة** (أحمد ٦ نوفمبر: «رتّب البطايق واختر الأقسام ابغاها موجوده ظاهره في
 * نفس الصفحة»). كانت `ArrangeSheet` ورقةً تُفتح من صفٍّ في «التخصيص»؛ صار جسمُها مكوّناً يُرسم في الصفحة مباشرةً
 * (أقسامُ الرئيسيّة · تبويباتُ الملفّ · أقسامُ نظرته العامّة) **والورقةُ تلفّه هو** — قائمتان بشكلين عطلٌ (القاعدة ٣).
 * ثلاثةُ تحسيناتٍ معتمدة:
 * - ~~المخفيُّ مطويٌّ~~ — 🆕 T762: المخفيُّ في الذيل باهتاً بمفتاحٍ مطفأ (أدناه).
 * - **آخرُ ظاهرٍ لا يُخفى** (`min`): صفحةٌ بلا قسمٍ واحد شاشةٌ فارغةٌ لا يعرف صاحبُها كيف وصلها.
 * - **أعلى/أسفل لقارئ الشاشة** (`accessibilityActions`): السحبُ إيماءةٌ لا يؤدّيها VoiceOver، فالترتيبُ له بفعلين.
 * `thumbs` يرسم صورةً مصغّرةً (رمزُ القسم في مربّعٍ ملوّن) أمام كلِّ صفّ — ما طلبه «ب»: لكلِّ خيارٍ معاينتُه.
 */
export function ArrangeList<K extends string>({
  all,
  picked,
  meta,
  min = 1,
  max,
  onChange,
  onDragChange,
  thumbs = false,
  maxHeight,
}: {
  all: readonly K[];
  picked: K[];
  meta: Record<K, { icon: string; label: string }>;
  min?: number;
  max?: number;
  onChange: (next: K[]) => void;
  onDragChange?: (dragging: boolean) => void;
  thumbs?: boolean;
  maxHeight?: number;
}) {
  const { t, tokens } = useApp();
  const hidden = all.filter((k) => !picked.includes(k));
  const full = max !== undefined && picked.length >= max;
  const atMin = picked.length <= min;
  const move = (k: K, by: number) => {
    const i = picked.indexOf(k);
    const j = i + by;
    if (i < 0 || j < 0 || j >= picked.length) return;
    const next = [...picked];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  /* 🆕 T762 — **مفتاحٌ لا عين** (أحمد ٥ ديسمبر «التخصيص ج»): الظاهرُ مفتاحُه مضاء والمخفيُّ مطفأٌ باهتٌ في البطاقة نفسِها — كان
     المخفيُّ مطويّاً تحت «مخفية · n» فلا يُرى ما يمكن إظهاره، والعينُ تُقرأ «معاينة» لا «إظهار». والمفتاحُ رسمُ `SwitchPill` الواحد */
  const toggle = (k: K, on: boolean, disabled: boolean) => (
    <Pressable
      onPress={() => {
        haptic.pick();
        onChange(on ? picked.filter((x) => x !== k) : [...picked, k]);
      }}
      disabled={disabled}
      hitSlop={8}
      accessibilityRole="switch"
      accessibilityLabel={meta[k].label}
      accessibilityHint={on ? t.custHide : t.custShow}
      accessibilityState={{ checked: on, disabled }}
      style={{ opacity: disabled ? 0.35 : 1 }}
    >
      <SwitchPill checked={on} />
    </Pressable>
  );
  const label = (k: K, shown: boolean) => (
    <>
      {thumbs ? (
        <View style={{ width: 34, height: 34, borderRadius: radius.sm, backgroundColor: shown ? tokens.accent + "1F" : tokens.surface2, alignItems: "center", justifyContent: "center" }}>
          <Icon name={iconOr(meta[k].icon, "list")} size={17} color={shown ? tokens.accent : tokens.muted} />
        </View>
      ) : (
        <Icon name={iconOr(meta[k].icon, "list")} size={18} color={shown ? tokens.accent : tokens.muted} />
      )}
      <Text size={15} weight="600" numberOfLines={1} color={shown ? tokens.fg : tokens.muted} style={{ flex: 1 }}>{meta[k].label}</Text>
    </>
  );
  return (
    <View>
      {/* المفتاحُ يتبدّل مع ما ظهر وما خفي — فيعيد المحرّكُ مواضعَه من الترتيب الجديد */}
      <DragList
        key={picked.join("|")}
        keys={picked}
        rowHeight={56}
        maxHeight={maxHeight}
        onOrder={(next) => onChange(next as K[])}
        onDragChange={onDragChange}
        handleLabel={(k, i) => `${meta[k as K].label} — ${t.listPositionOf(i + 1, picked.length)}`}
        renderRow={(k) => (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <View
              style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 10 }}
              accessible
              accessibilityLabel={meta[k as K].label}
              accessibilityActions={[
                { name: "moveUp", label: t.custMoveUp },
                { name: "moveDown", label: t.custMoveDown },
              ]}
              onAccessibilityAction={(e) => move(k as K, e.nativeEvent.actionName === "moveUp" ? -1 : 1)}
            >
              {label(k as K, true)}
            </View>
            {/* آخرُ ظاهرٍ لا يُطفأ (`min`): صفحةٌ بلا قسمٍ واحد شاشةٌ فارغة */}
            {toggle(k as K, true, atMin)}
          </View>
        )}
      />
      {/* المخفيُّ في ذيل البطاقة نفسِها باهتاً، بلا مقبض (لا يُرتَّب ما لا يظهر) — ومكانُ المقبض فارغٌ فتصطفّ المفاتيحُ عمودًا واحدًا */}
      {hidden.map((k) => (
        /* حوافُّ صفِّ `DragList` نفسُها (٤ + ٤ + ٨) والمسافةُ ١٢ قبل مكان المقبض — فتصطفّ الرموزُ والمفاتيحُ مع الظاهر */
        <View key={k} style={{ height: 56, flexDirection: "row", alignItems: "center", paddingHorizontal: 16 }}>
          <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 10 }}>
            <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 10 }}>{label(k, false)}</View>
            {toggle(k, false, full)}
          </View>
          <View style={{ width: 44, marginStart: 12 }} />
        </View>
      ))}
    </View>
  );
}

/**
 * 🆕 D-1112 — **الورقةُ نفسُها لكلِّ سجلٍّ يُرتَّب ويُخفى** — و🆕 D-1630 صار جسمُها `ArrangeList` أعلاه، فبقيت
 * ورقةُ رأس أقسام الرئيسيّة (`SectionOrderSheet`) والقائمةُ في «التخصيص» شيئاً واحداً بمسودّةٍ تُعتمد بـ«تم».
 */
export function ArrangeSheet<K extends string>({
  title,
  hint,
  all,
  picked: initial,
  meta,
  min = 1,
  max,
  onClose,
  onDone,
}: {
  title: string;
  hint: string;
  all: readonly K[];
  picked: K[];
  meta: Record<K, { icon: string; label: string }>;
  min?: number;
  max?: number;
  onClose: () => void;
  onDone: (next: K[]) => void;
}) {
  const { t } = useApp();
  const [picked, setPicked] = useState<K[]>(initial);
  return (
    <Sheet title={title} onClose={onClose}>
      <Text size={12} muted style={{ paddingHorizontal: 16, marginBottom: 8 }}>{hint}</Text>
      <View style={{ paddingHorizontal: 12 }}>
        <ArrangeList all={all} picked={picked} meta={meta} min={min} max={max} onChange={setPicked} maxHeight={360} />
      </View>
      <View style={{ padding: 16 }}>
        <Button label={t.listDone} onPress={() => onDone(picked)} />
      </View>
    </Sheet>
  );
}

/** ترتيبُ أقسام الرئيسيّة من رأس أقسامها — الورقةُ العامّةُ بسجلّ `HOME_SECTIONS` */
export function SectionOrderSheet({ order, onClose, onDone }: { order: HomeSection[]; onClose: () => void; onDone: (next: HomeSection[]) => void }) {
  const { t } = useApp();
  return <ArrangeSheet title={t.custArrange} hint={t.custOrderHint} all={HOME_SECTIONS} picked={order} meta={homeSectionMeta(t)} onClose={onClose} onDone={onDone} />;
}
