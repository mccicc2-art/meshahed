import React, { useCallback, useMemo, useRef, useState } from "react";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { Pressable, TextInput, View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { ThemeScope, useApp } from "../state";
import { Button, Text } from "../ui";
import { Icon } from "../icons";
import { radius } from "../theme";
import { Sheet } from "../library/Sheet";
import { Segmented } from "../library/ToolsSheet";
import { SYSTEM_FONT_CAP } from "../fontScale";
import { CUSTOM_BASES, customThemeId, guardAccent, hslHex, parseCustomTheme, themeById, type CustomBase } from "@/core/themes";

/**
 * 🆕 T690 — **«صمّم لونك»** (أحمد ٢ ديسمبر: «الشخص يصمم اللون الي يعجبه … بعض الخيارات محدوده و بعضها مسموح اي لون» — «٢أ»).
 * الأرضيّةُ ثلاثٌ محدودة (Segmented — عائلةُ التحكّم الأولى)، واللونُ حرٌّ: اثنا عشرَ لوناً جاهزاً، وشريطُ درجاتٍ يُسحب، ورمزُ
 * لونٍ لمن يعرف لونَه. المعاينةُ تُرسم بالثيم المصنوع نفسِه (`ThemeScope`) فما يُرى هو ما يُعتمد — والحارسُ (`guardAccent`)
 * يعدّل الدرجةَ حين لا تُقرأ ويقول ذلك سطراً، لا يرفض اللون.
 */
const SWATCHES = ["#FFD400", "#FF8A00", "#FF6FA3", "#F472B6", "#A78BFA", "#7C83FF", "#3B82F6", "#5CC8FF", "#2DD4BF", "#5EE0B5", "#C6F432", "#E5E7EB"];
const HUE_H = 28;

/** درجةُ لونٍ (٠–٣٦٠) — لمقبض الشريط */
function hueOf(hex: string): number {
  const n = parseInt(hex.replace("#", ""), 16);
  if (Number.isNaN(n)) return 200;
  const r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  if (!d) return 0;
  const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return h * 60;
}

export function ThemeMaker({ current, onClose, onSave, busy }: { current: string | null; onClose: () => void; onSave: (id: string) => void; busy: boolean }) {
  const { t, tokens } = useApp();
  const was = parseCustomTheme(current);
  const [base, setBase] = useState<CustomBase>(was?.base ?? (current === "daylight" ? "daylight" : current === "charcoal" ? "charcoal" : "loopz"));
  const [raw, setRaw] = useState<string>(was?.accent ?? "#5CC8FF");
  const [hexText, setHexText] = useState<string>((was?.accent ?? "#5CC8FF").slice(1).toUpperCase());
  const id = customThemeId(base, raw);
  const guarded = guardAccent(raw, base);
  const nudged = guarded.toLowerCase() !== raw.toLowerCase();

  const pick = (hex: string) => {
    setRaw(hex);
    setHexText(hex.slice(1).toUpperCase());
    setHue(hueOf(hex));
  };

  /* شريطُ الدرجات — يُسحب أفقيّاً بـ`Gesture.Pan` (عائلةُ سحب الورقة نفسِها): السحبُ الأفقيُّ له، والعموديُّ يبقى لتمرير الورقة
     (مراجعتا آيفون وأندرويد: `PanResponder` كان يُنتزع منه داخل ورقةٍ تتمرّر). اليسارُ أحمرُ دائماً: الطيفُ صورةٌ لا جملة */
  const [hueW, setHueW] = useState(1);
  const [hue, setHue] = useState(() => hueOf(was?.accent ?? "#5CC8FF"));
  const wRef = useRef(1);
  wRef.current = hueW;
  const fromX = useCallback((x: number) => {
    const h = Math.min(359, Math.max(0, (x / wRef.current) * 360));
    setHue(h);
    const hex = hslHex(h, 0.85, 0.6);
    setRaw(hex);
    setHexText(hex.slice(1).toUpperCase());
  }, []);
  const pan = useMemo(
    () =>
      Gesture.Pan()
        .runOnJS(true)
        .activeOffsetX([-6, 6])
        .failOffsetY([-14, 14])
        .onBegin((e) => fromX(e.x))
        .onUpdate((e) => fromX(e.x)),
    [fromX],
  );
  const tapHue = useMemo(() => Gesture.Tap().runOnJS(true).onEnd((e) => fromX(e.x)), [fromX]);
  const nudgeHue = (d: number) => fromX((((hue + d + 360) % 360) / 360) * wRef.current);

  const bases: { id: CustomBase; label: string }[] = CUSTOM_BASES.map((b) => ({ id: b, label: b === "loopz" ? t.themeBaseBlack : b === "charcoal" ? t.themeBaseCharcoal : t.themeBaseDay }));
  const preview = themeById(id).vars;

  return (
    <Sheet title={t.themeMakeTile} onClose={onClose} scroll>
      <Text size={13} weight="700" style={{ marginBottom: 6 }}>{t.themeMakeBase}</Text>
      <Segmented items={bases} value={base} onChange={(v) => setBase(v as CustomBase)} />

      <Text size={13} weight="700" style={{ marginTop: 16, marginBottom: 8 }}>{t.themeMakeColor}</Text>
      <View accessibilityRole="radiogroup" style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {SWATCHES.map((c) => {
          const on = c.toLowerCase() === raw.toLowerCase();
          return (
            <Pressable key={c} onPress={() => pick(c)} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={c} hitSlop={4} style={{ width: 34, height: 34, borderRadius: 17, borderWidth: 2, borderColor: on ? tokens.fg : "transparent", alignItems: "center", justifyContent: "center" }}>
              <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: c }} />
            </Pressable>
          );
        })}
      </View>

      <Text size={12} muted style={{ marginTop: 14, marginBottom: 6 }}>{t.themeMakeHue}</Text>
      <GestureDetector gesture={Gesture.Exclusive(pan, tapHue)}>
      <View
        onLayout={(e) => setHueW(Math.max(1, e.nativeEvent.layout.width))}
        accessibilityRole="adjustable"
        accessibilityLabel={t.themeMakeHue}
        accessibilityValue={{ min: 0, max: 360, now: Math.round(hue) }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(e) => nudgeHue(e.nativeEvent.actionName === "increment" ? 15 : -15)}
        style={{ height: HUE_H, borderRadius: HUE_H / 2, direction: "ltr" }}
      >
        <Svg width="100%" height={HUE_H} pointerEvents="none">
          <Defs>
            <LinearGradient id="tm-hue" x1="0" y1="0" x2="1" y2="0">
              {[0, 60, 120, 180, 240, 300, 360].map((h) => (
                <Stop key={h} offset={String(h / 360)} stopColor={hslHex(h % 360, 0.85, 0.6)} />
              ))}
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height={HUE_H} rx={HUE_H / 2} fill="url(#tm-hue)" />
        </Svg>
        {/* المقبض: موضعُ درجتك على الطيف */}
        <View pointerEvents="none" style={{ position: "absolute", top: -3, left: Math.min(hueW - HUE_H - 6, Math.max(0, (hue / 360) * hueW - (HUE_H + 6) / 2)), width: HUE_H + 6, height: HUE_H + 6, borderRadius: (HUE_H + 6) / 2, borderWidth: 3, borderColor: "#fff", backgroundColor: hslHex(hue, 0.85, 0.6) }} />
      </View>
      </GestureDetector>

      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 14 }}>
        <Text size={12} muted>{t.themeMakeHex}</Text>
        <View style={{ flexDirection: "row", alignItems: "center", direction: "ltr", borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface2, borderRadius: radius.control, paddingHorizontal: 10, height: 38, flex: 1 }}>
          <Text size={14} muted>#</Text>
          <TextInput
            maxFontSizeMultiplier={SYSTEM_FONT_CAP}
            value={hexText}
            onChangeText={(v) => {
              const clean = v.replace(/[^0-9a-f]/gi, "").slice(0, 6).toUpperCase();
              setHexText(clean);
              if (clean.length === 6) {
                setRaw(`#${clean}`);
                setHue(hueOf(clean));
              }
            }}
            autoCapitalize="characters"
            autoCorrect={false}
            accessibilityLabel={t.themeMakeHex}
            style={{ flex: 1, color: tokens.fg, fontSize: 15, paddingVertical: 0, textAlign: "left", writingDirection: "ltr" }}
          />
          <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: guarded }} />
        </View>
      </View>
      {nudged ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 8 }}>
          <Icon name="info" size={14} color={tokens.muted} />
          <Text size={12} muted style={{ flex: 1 }}>{t.themeMakeGuard}</Text>
        </View>
      ) : null}

      {/* المعاينةُ بالثيم المصنوع نفسِه — زرٌّ وشريطُ تقدّمٍ وتبويبٌ، أكثرُ ما يحمل اللون */}
      <Text size={12} muted style={{ marginTop: 16, marginBottom: 6 }}>{t.themeMakePreview}</Text>
      <ThemeScope themeId={id}>
        <Preview label={t.themeMakeSample} bg={preview.background} />
      </ThemeScope>

      <Button style={{ marginTop: 18 }} label={t.themeMakeSave} busy={busy} onPress={() => onSave(id)} />
    </Sheet>
  );
}

function Preview({ label, bg }: { label: string; bg: string }) {
  const { tokens, t } = useApp();
  return (
    <View style={{ backgroundColor: bg, borderRadius: radius.card, borderWidth: 1, borderColor: tokens.border, padding: 14, gap: 12 }}>
      <View style={{ flexDirection: "row", gap: 18 }}>
        <View style={{ paddingBottom: 6, borderBottomWidth: 2, borderBottomColor: tokens.accent }}>
          <Text size={13} weight="700">{t.loopzTabNews}</Text>
        </View>
        <Text size={13} muted>{t.loopzTabLists}</Text>
      </View>
      <View style={{ height: 6, borderRadius: 3, backgroundColor: tokens.surface2, overflow: "hidden" }}>
        <View style={{ width: "62%", height: "100%", backgroundColor: tokens.accent }} />
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <View style={{ backgroundColor: tokens.accent, borderRadius: radius.control, paddingHorizontal: 14, height: 36, justifyContent: "center" }}>
          <Text size={13} weight="700" color={tokens.onAccent}>{t.themeMakeSave}</Text>
        </View>
        <Text size={12} muted style={{ flex: 1 }}>{label}</Text>
      </View>
    </View>
  );
}
