import React, { memo, useRef } from "react";
import { Pressable, StyleSheet, View, type ViewInstance } from "react-native";
import { Image } from "expo-image";
import { useApp } from "../state";
import { Text } from "../ui";
import { radius } from "../theme";
import { PosterPill, StatusThread, type CardAnchor } from "../library/PosterCard";
import { posterFor } from "../poster";
import { useCardState } from "../cardStore";
import type { CuratedCard } from "../contracts";
import { queryClient } from "../api";
import { primeTitle, unprimeTitle } from "../title/seed";
import { tp } from "../layout";

/**
 * ====== بطاقةُ صفٍّ في «اكتشف» — نسخةُ بطاقة `RankedRail` (الويب) ======
 * (Phase 11-C · C1 — D-955)
 *
 * 📐 كما في الويب: ملصقٌ `2/3` بعرض ١١٢ (`w-[112px]`)، `rounded-poster`، حدٌّ؛
 * **الرقمُ** في القاع من جهة البداية `text-2xl font-bold` أبيضُ بظلّ (للمرتَّب
 * وحدَه)؛ **رقاقةُ IMDb** في القاع من جهة النهاية `bg-black/55 rounded-md
 * text-12 font-bold`؛ **والاسمُ تحت الملصق** `text-12 font-medium mt-1.5`
 * بسطرين — لا فوقه كما في بطاقة المكتبة (فرقٌ مقصودٌ في الويب منذ D-435).
 * **وخيطُ الحالة** (`StatusThread`) نفسُه: «عندك» سماويّ · تقدّمٌ أصفر · تمّ أخضر ·
 * موقوفٌ أحمر — من كاش `me:library` لا من نداءٍ (D-322: قراءةُ خريطةٍ لا نداء).
 */
/* 🆕 T726 — بطاقةُ صفوف اكتشف على الآيباد، و١١٢ على الجوال. ↪️ T778 (استوديو الآيباد «ب»، ٥ ديسمبر): ١٧٠ لا ١٤٢ — ملصقُ الرئيسيّة
   نفسُه (`posterSizes.ts`)، فالملصقُ الواحدُ بحجمٍ واحدٍ في الصفحتين؛ والشبكاتُ (`gridCards`) تأخذ أعمدةً أقلّ أعرض */
export const RAIL_CARD_W = tp(112, 170);

/**
 * 🆕 **شبكةُ الملصقات تملأ عرضَها** (خطّةُ Loopz+ v2، المرحلة ٠ — لقطةُ أحمد لصفحة الشخص: «فيه فراغ عاليمين»). عددُ الأعمدة كما
 * كان (كم ١١٢ يتّسع)، **ثمّ يتوزّع الباقي على البطاقات** بدل أن يبقى فراغاً في طرفٍ واحد. قارئان: صفحةُ الشخص وشبكةُ القسم.
 */
export function gridCards(screenW: number, pad: number, gap: number): { cols: number; w: number } {
  const cols = Math.max(2, Math.floor((screenW - pad * 2 + gap) / (RAIL_CARD_W + gap)));
  return { cols, w: Math.floor((screenW - pad * 2 - gap * (cols - 1)) / cols) };
}

export type LibMark = { saved: boolean; progress: number; completed: boolean; dropped: boolean } | null;

export const RailCard = memo(function RailCard({
  card,
  rank,
  lib: libProp,
  onPress,
  note,
  noteTone,
  onHold,
  held: heldProp = false,
  rankTone,
  width: cardW = RAIL_CARD_W,
  badge = null,
  badgeSub = null,
}: {
  card: CuratedCard;
  /** رقمُ الترتيب (١..) — للمرتَّب وحدَه */
  rank: number | null;
  lib: LibMark;
  onPress: (card: CuratedCard) => void;
  /** سطرُ السبب تحت الاسم («من «X»») — «مقترحٌ لك» وحدَه (`PickedForYou`) */
  note?: string | null;
  /** 🆕 T929 — سطرُ الدور في صفحة الفنان بلون التمييز («بدور جاك سبارو» — الصورةُ المعتمدة)؛ غيابُه خافتٌ كما كان */
  noteTone?: "accent";
  /** D-978 — الضغطُ المطوَّل يفتح قائمةَ `HoldMenu` مرساةً على الملصق (D-229: أيّ بوستر) */
  onHold?: (card: CuratedCard, anchor: CardAnchor) => void;
  /** البطاقةُ المضغوطةُ الآن — إطارٌ ذهبيٌّ كإطار `PosterHold` الويب */
  held?: boolean;
  /** D-1036 — سنةُ الفوز في قائمة جائزة تُكتب **بلون التمييز** كالويب (D-995)؛ الرتبةُ بيضاءُ كما كانت */
  rankTone?: "accent";
  /** 🆕 عرضُ البطاقة في الشبكات (`gridCards`) — الصفوفُ الأفقيّةُ تبقى على ١١٢ */
  width?: number;
  /** 🆕 T512 — **تاريخُ النزول في «قريباً» السينما** — قرصُ الحلقة التالية نفسُه في `PosterCard` (زجاجٌ داكنٌ أعلى الطرف) */
  badge?: string | null;
  /** 🆕 T620 (س٦٧) — «إعادة عرض» تحت التاريخ في القرص نفسِه */
  badgeSub?: string | null;
}) {
  const { t, tokens } = useApp();
  /* D-1028 (F4) — تحت مخزنٍ («اكتشف») البطاقةُ تقرأ خيطَها وإطارَها بنفسها فتُعاد هي وحدَها؛
     وبلا مخزن (صفحةُ الشخص) الخاصّيّتان كما كانتا */
  const cs = useCardState(`${card.kind}-${card.id}`);
  const lib = cs.store ? cs.mark : libProp;
  const held = cs.store ? cs.held : heldProp;
  const uri = posterFor(card.poster_path, cardW);
  const ref = useRef<ViewInstance>(null);
  const hold = onHold ? () => ref.current?.measureInWindow((x, y, w, h) => onHold(card, { x, y, width: w, height: h })) : undefined;
  const a11y = [rank !== null ? String(rank) : null, card.title, lib?.dropped ? t.libStatusDropped : lib?.completed ? t.libStatusCompleted : lib && lib.progress > 0 ? `${t.libStatusWatching} ${lib.progress}%` : lib?.saved ? t.libStatusUnstarted : null].filter(Boolean).join("، ");
  return (
    <Pressable
      onPress={() => onPress(card)}
      /* 🆕 D-1224/D-1226 — اللمسُ يجهّز صفحةَ العمل قبل رفع الإصبع: بذرةُ الرأس بلا مسحٍ للكاش، وجلبُ العمل والخلفيّة يبدآن الآن */
      onPressIn={() => primeTitle(queryClient, card)}
      onPressOut={unprimeTitle}
      /* 🆕 D-1225 — **لا تأخذ تركيزَ الإدخال**: في تسجيل أحمد (١ أكتوبر) انزلق صفُّ «مقترح لك» بطاقةً ونصفاً بعد الرجوع بـ~٣٠٠ms
         بلا لمس. أندرويد يعيد التركيزَ عند العودة إلى آخر ما ضُغط، و`ScrollView` الأفقيُّ في RN يمرّر إلى العنصر المركَّز
         (`requestChildFocus` ⇒ `scrollToChild`). البطاقةُ تُضغط ولا يُكتب فيها — وقارئُ الشاشة يعمل بتركيز الإتاحة لا بهذا. */
      focusable={false}
      onLongPress={hold}
      /* 🆕 D-1048 (Phase 11-F · F5) — **قارئُ الشاشة يقرأ البطاقةَ ويصل قائمتَها**: كانت بلا دورٍ ولا اسم (TalkBack
         يقرأ ما تحتها قطعاً)، وقائمةُ الضغط المطوّل لا يبلغها من لا يضغط مطوّلاً. الاسمُ = العنوانُ وحالُه؛ وفعلٌ
         مخصَّصٌ واحدٌ «المزيد» **يفتح `HoldMenu` نفسَها** — وصفوفُها أزرارٌ بأسمائها. مرآةُ الأفعال هنا كانت ستكون
         نسخةً ثانيةً من منطق القائمة تفترق عنها عند أوّل صفٍّ يُضاف. */
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityActions={hold ? [{ name: "menu", label: t.moreMenuTitle }] : undefined}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === "menu") hold?.();
      }}
      delayLongPress={350}
      /* 🆕 D-1224 — الضغطةُ تُرى تحت الإصبع (كانت البطاقةُ لا تتغيّر حتى تبدأ الحركة) — خفوتُ بطاقة المكتبة نفسُه */
      style={({ pressed }) => ({ width: cardW, opacity: pressed ? 0.8 : 1 })}
    >
      <View
        ref={ref}
        style={{
          width: cardW,
          aspectRatio: 2 / 3,
          borderRadius: radius.poster,
          overflow: "hidden",
          backgroundColor: tokens.surface2,
          borderWidth: held ? 2 : 1,
          borderColor: held ? tokens.accent : tokens.border,
        }}
      >
        {uri ? <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} cachePolicy="memory-disk" recyclingKey={`${card.kind}-${card.id}`} /> : null}
        {/* `h-12 bg-gradient-to-t from-black/90` — حجابُ الملصق نفسُه (`poster-veil`) */}
        {rank !== null || card.imdb_rating !== null ? (
          <Image source={VEIL} style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 48 }} contentFit="fill" />
        ) : null}
        {rank !== null ? (
          <Text size={24} weight="700" color={rankTone === "accent" ? tokens.accent : "#fff"} style={[styles.rank, { position: "absolute", bottom: 4, start: 6 }]}>
            {String(rank)}
          </Text>
        ) : null}
        {card.imdb_rating !== null ? (
          <View style={{ position: "absolute", bottom: 6, end: 6, flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "rgba(0,0,0,0.55)", borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 }}>
            <Text size={8} weight="800" color="#F5C518">IMDb</Text>
            <Text size={12} weight="700" color="#fff" style={{ fontVariant: ["tabular-nums"] }}>{card.imdb_rating.toFixed(1)}</Text>
          </View>
        ) : null}
        {badge ? <PosterPill text={badge} sub={badgeSub ?? undefined} /> : null}
        {lib ? <StatusThread progress={lib.progress} completed={lib.completed} dropped={lib.dropped} saved={lib.saved} /> : null}
      </View>
      <Text size={12} weight="500" numberOfLines={2} style={{ marginTop: 6, lineHeight: 16 }}>
        {card.title}
      </Text>
      {note ? (
        <Text size={11} muted={noteTone !== "accent"} color={noteTone === "accent" ? tokens.accent : undefined} numberOfLines={1} style={{ marginTop: 2 }}>
          {note}
        </Text>
      ) : null}
    </Pressable>
  );
});

const VEIL = require("../../assets/poster-veil.png");
const styles = StyleSheet.create({
  rank: { textShadowColor: "rgba(0,0,0,0.6)", textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3, lineHeight: 26 },
});
