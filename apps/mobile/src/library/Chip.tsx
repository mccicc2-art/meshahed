import React from "react";
import { Pressable, View } from "react-native";
import { useApp } from "../state";
import { Text } from "../ui";
import { radius, type Tokens } from "../theme";
import { Icon } from "../icons";
import { haptic } from "../haptics";

/**
 * ====== الرقاقةُ — عائلةُ `chipClass` (الويب) بالبكسل ======
 * (D-948)
 *
 * 🔑 **عائلةٌ واحدة** (القاعدة ٣): `rounded-control border font-semibold` (حبّةً `rounded-full` حتى T680) —
 * مختارةً `bg-accent text-on-accent border-accent`، وإلّا `bg-background
 * text-muted border-border` (كانت `bg-surface` حتى D-1082). المقاسان `sm` (`px-2.5 py-1 text-12`) و`md`
 * (`px-3.5 py-2 text-sm` ١٤). **رقاقةٌ بشكلٍ آخر عيبٌ يُبلَّغ.**
 *
 * 🆕 D-1535 — **`lg` + `block` + `ink="accent"`** (أحمد ٢٢ أكتوبر «د» على صورته: «أضف فيلماً أو مسلسلاً» في القلم أكبرَ
 * وبالأصفر): مقاسٌ ثالثٌ في العائلة نفسِها (ارتفاعٌ ٤٦ · نصٌّ ١٦) بعرض الحاوية ومحتواه في الوسط، والحبرُ لونُ الهويّة
 * لغير المختارة (`accent` — ذهبيٌّ غامقٌ في النهاري فيُقرأ). ليس زرّاً ثانياً: الإطارُ والخلفيّةُ والضغطُ كما هي.
 */
export function Chip({
  label,
  active,
  size = "sm",
  onPress,
  onLongPress,
  leading,
  trailing,
  block,
  ink,
  hitSlop,
  palette,
  shrink,
  a11yLabel,
}: {
  label: string;
  active: boolean;
  size?: "sm" | "md" | "lg";
  onPress: () => void;
  /** D-993 — ضغطةٌ مطوّلة (حذفُ فلترٍ محفوظ) */
  onLongPress?: () => void;
  leading?: React.ReactNode;
  /** 🆕 D-1495 — سهمُ المنتقي في نهاية الرقاقة (منتقي الموسم والحلقة) — الرقاقةُ نفسُها لا عائلةٌ ثانية */
  trailing?: React.ReactNode;
  /** 🆕 D-1535 — بعرض الحاوية والمحتوى في الوسط */
  block?: boolean;
  /** 🆕 D-1535 — حبرُ غير المختارة: `accent` بدل الخافت */
  ink?: "accent";
  /** 🆕 D-1549 — مساحةُ لمسٍ حول رقاقةٍ صغيرة (رقاقةُ التقييمات ٢٤ وإصبعُ القارئ ٤٤) — الشكلُ لا يتغيّر */
  hitSlop?: number | { top?: number; bottom?: number; left?: number; right?: number };
  /** 🆕 T624 — لوحةُ السطح الذي تجلس عليه (بطاقةُ القائمة داكنةٌ في «النهاري» — D-1257)؛ غيابُها = ثيمُ الصفحة (كـ`PlayPill`) */
  palette?: Tokens;
  /** 🆕 T624 — رقاقةٌ في عمودٍ ضيّق (بطاقةُ القائمة): تتقلّص ويُقصّ نصُّها بدل أن تخرج فوق الملصقات بالإنجليزيّة وخطٍّ مكبَّر */
  shrink?: boolean;
  /** 🆕 T711 — ما يقرؤه القارئُ الآليّ حين يختلف الفعلُ عن الكلمة (مربّعُ المختار: «احذف دراما») */
  a11yLabel?: string;
}) {
  const app = useApp();
  const tokens = palette ?? app.tokens;
  const pad = size === "lg" ? { h: 18, v: 12 } : size === "md" ? { h: 14, v: 8 } : { h: 10, v: 4 };
  const fs = size === "lg" ? 16 : size === "md" ? 14 : 12;
  const color = active ? tokens.onAccent : ink === "accent" ? tokens.accent : tokens.muted;
  /* D-1537 — **الأيقونةُ على خطّ الحروف** (أحمد ٢٢ أكتوبر بلقطة: «الايقونة والكتابة مهي متساوية على نفس الخط»). كانت الأيقونةُ ترتفع
     ١٫٥pt في `lg` على أندرويد لأنّ الحروفَ اللاتينيّة كانت تقع فوق وسط صندوقها؛ 🆕 T482 — **صُحّح الحرفُ نفسُه في `Text`** (`latinPadFit`)
     فحُذف الرفعُ هنا كي لا يُصحَّح الصفُّ مرّتين (المراجعةُ المستقلّة) */
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      hitSlop={hitSlop}
      accessibilityRole="button"
      accessibilityLabel={a11yLabel}
      accessibilityState={{ selected: active }}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: size === "lg" ? 8 : 6,
        paddingHorizontal: pad.h,
        paddingVertical: pad.v,
        ...(size === "lg" ? { minHeight: 46 } : null),
        ...(block ? { alignSelf: "stretch" as const, justifyContent: "center" as const } : null),
        ...(shrink ? { flexShrink: 1, minWidth: 0 } : null),
        /* 🆕 T680 — **مستطيلٌ بزوايا ناعمة لا حبّة** (أحمد ١ ديسمبر «١أ»: شكلُ الرقاقة في التطبيق كلِّه، ومثلُه في الويب) —
           العائلةُ واحدة، فالتغييرُ هنا يصل كلَّ رقاقة؛ نصفُ قطرِ عناصر التحكّم نفسُه (`radius.control`) */
        borderRadius: radius.control,
        borderWidth: 1,
        borderColor: active ? tokens.accent : tokens.border,
        /* D-1082 — غيرُ المختارة بلون الصفحة (أسود) لا السطحِ الرماديّ، والمختارةُ صفراءُ كما هي —
           بلاغُ أحمد على رقاقات «قوائم» في اكتشف. العائلةُ واحدة (القاعدة ٣)، فالتغييرُ في كلِّ رقاقة:
           رقاقتان بلونين لغير المختار عيبٌ لا خيار */
        backgroundColor: active ? tokens.accent : tokens.bg,
        /* 🆕 T708 — المختارةُ تلبس لمسةَ «صمّم لونك» كالزرّ الأوّل (هالةٌ أو بريق) — العائلةُ واحدة فتصل كلَّ رقاقة */
        ...(active && (tokens.glow || tokens.sheen) ? { boxShadow: tokens.glow, experimental_backgroundImage: tokens.sheen } : null),
      }}
    >
      {leading ? <View>{leading}</View> : null}
      <Text size={fs} weight="600" color={color} numberOfLines={1} style={shrink ? { flexShrink: 1 } : undefined}>
        {label}
      </Text>
      {trailing ? <View>{trailing}</View> : null}
    </Pressable>
  );
}

/**
 * 🆕 **العدّاد − / +** (T467، أحمد «١ج»: نسبةُ الأنواع في القائمة الذكيّة) — نظيرُ `components/ui/Stepper.tsx` في الويب.
 *
 * ⚠️ **عنصرٌ جديدٌ قيل لأحمد قبل بنائه**: الرقاقةُ والمقطعُ لا يحملان قيمةً تزيد وتنقص. **فيسكن بيتَ الرقاقة ويلبس جسدَها**
 * (حدٌّ واحد · `radius.control` منذ T680 · خلفيّةُ الصفحة · نصُّ `sm` بوزن ٦٠٠) — والفرقُ زرّان في طرفيه، **لكلٍّ منهما ٣٦ لمساً**
 * (`hitSlop`) وإن رُسم الرمزُ ١٤. **والمطفأُ باهتٌ لا مخفيّ** فلا يتزحزح شيء.
 */
export function Stepper({
  label,
  canDec,
  canInc,
  onDec,
  onInc,
  decLabel,
  incLabel,
}: {
  label: string;
  canDec: boolean;
  canInc: boolean;
  onDec: () => void;
  onInc: () => void;
  decLabel: string;
  incLabel: string;
}) {
  const { tokens } = useApp();
  const side = (on: boolean, icon: "minus" | "plus", a11y: string, press: () => void) => (
    <Pressable
      onPress={() => {
        haptic.pick();
        press();
      }}
      disabled={!on}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityState={{ disabled: !on }}
      style={{ width: 28, height: 28, alignItems: "center", justifyContent: "center", opacity: on ? 1 : 0.35 }}
    >
      <Icon name={icon} size={14} color={tokens.fg} />
    </Pressable>
  );
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 2,
        paddingHorizontal: 2,
        paddingVertical: 1,
        borderRadius: radius.control, // T680 — جسدُ الرقاقة نفسُه: مستطيلٌ بزوايا ناعمة
        borderWidth: 1,
        borderColor: tokens.border,
        backgroundColor: tokens.bg,
      }}
    >
      {side(canDec, "minus", decLabel, onDec)}
      <Text size={12} weight="600" numberOfLines={1} style={{ paddingHorizontal: 2, fontVariant: ["tabular-nums"] }}>
        {label}
      </Text>
      {side(canInc, "plus", incLabel, onInc)}
    </View>
  );
}
