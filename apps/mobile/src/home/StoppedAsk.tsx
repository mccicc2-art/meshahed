import React from "react";
import { View } from "react-native";
import { useApp } from "../state";
import { Button, Text } from "../ui";
import { radius } from "../theme";
import { PAGE_PAD } from "./Section";
import { positionMark, positionSourceName } from "@/core/watchPosition";
import { stopAskDays, type StopAskTarget } from "@/core/stoppedAsk";

/**
 * ====== 🆕 T839 — «كمّلت …؟» تحت «أكمل المشاهدة» (خالد ٨ ديسمبر) ======
 *
 * ما يُفعل بعملٍ وقف في منتصفه كان كلُّه خلف الضغط المطوّل؛ هنا يأتي القرارُ إلى صاحبه بعد يومٍ بلا رجوع: ثلاثةُ أجوبةٍ
 * ظاهرة بضغطة. **على لون الصفحة بحدٍّ رفيعٍ وحدَه** (طلبُه «خل الخلفية سوداء» — و`bg` لا `#000` كي تصحّ `daylight`)،
 * والأزرارُ زرُّ المصنع نفسُه (`Button`): الأوّلُ فعلٌ أوّل والآخران `ghost` — لا زرَّ ثانٍ (القاعدة ٣).
 * متى يُسأل ومن يُسأل عنه في `core/stoppedAsk` (واحدةٌ للتطبيق والويب)؛ هذا رسمٌ وحدَه.
 */
export function StoppedAsk({ target, now, busy, onDone, onKeep, onLeave }: { target: StopAskTarget; now: number; busy: boolean; onDone: () => void; onKeep: () => void; onLeave: () => void }) {
  const { t, tokens } = useApp();
  const days = stopAskDays(target.position.at, now);
  const when = days <= 1 ? t.agoYesterday : t.agoDays(days);
  const stop = t.stopAskWhen(positionMark(target.position), when, positionSourceName(target.position.source));
  /* الحلقةُ تقول أيَّ حلقةٍ يُسأل عنها — «شاهدتها» تؤشّرها هي لا المسلسلَ كلَّه. T867: رقمُها في العنوان، والموسمُ أوّلَ السطر */
  const isEp = target.kind === "tv" && target.season != null && target.episode != null;
  const sub = isEp ? `${t.stopAskSeason(target.season!)} · ${stop}` : stop;
  return (
    <View style={{ marginHorizontal: PAGE_PAD, marginTop: 12, padding: 16, gap: 12, borderRadius: radius.lg, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.bg }}>
      <View style={{ gap: 4 }}>
        <Text size={16} weight="700" numberOfLines={2} accessibilityRole="header">{t.stopAskTitle(target.title, isEp ? target.episode : null)}</Text>
        <Text size={13} muted numberOfLines={2}>{sub}</Text>
      </View>
      {/* ثلاثةٌ متساويةٌ في صفٍّ واحد؛ حشوةُ الزرّ تضيق هنا وحدَها كي تسع «لن أكملها» ثلثَ هاتفٍ صغير */}
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Button label={isEp ? t.stopAskDoneEp : t.stopAskDone} onPress={onDone} disabled={busy} style={{ flex: 1, paddingHorizontal: 6 }} />
        <Button label={isEp ? t.stopAskKeepEp : t.stopAskKeep} variant="ghost" onPress={onKeep} disabled={busy} style={{ flex: 1, paddingHorizontal: 6 }} />
        <Button label={isEp ? t.stopAskLeaveEp : t.stopAskLeave} variant="ghost" onPress={onLeave} disabled={busy} style={{ flex: 1, paddingHorizontal: 6 }} />
      </View>
    </View>
  );
}
