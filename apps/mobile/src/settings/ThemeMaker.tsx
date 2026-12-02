import React, { useCallback, useMemo, useRef, useState } from "react";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { Pressable, TextInput, View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { ThemeScope, useApp } from "../state";
import { Button, Text } from "../ui";
import { Icon } from "../icons";
import { radius } from "../theme";
import { Sheet } from "../library/Sheet";
import { SYSTEM_FONT_CAP } from "../fontScale";
import { BG_LEVEL_MAX, BG_LEVEL_MIN, BG_SAT_MAX, customBg, customThemeId, guardAccent, hslHex, hslOf, parseCustomTheme, themeById } from "@/core/themes";

/**
 * 🆕 T690 — **«صمّم لونك»** (أحمد ٢ ديسمبر: «الشخص يصمم اللون الي يعجبه … بعض الخيارات محدوده و بعضها مسموح اي لون» — «٢أ»).
 * 🆕 T695 — **والأرضُ حرّةٌ بشريطين** (أحمد: «الفحمي و الأسود احذف هذي الألوان و خلها شريط يختار لون الخلفية» — «٢ ب»: لونُها
 * ودرجتُها من الداكن إلى الفاتح)، والخطُّ أبيضُ أو أسودُ تلقائيّاً بأيِّهما أقرأ (`themes.ts`). ولونُ التمييز حرٌّ: اثنا عشرَ لوناً
 * جاهزاً، وشريطُ درجاتٍ يُسحب، ورمزُ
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
  /* الأرضُ تبدأ من أرض الثيم الحاليّ (مصنوعاً كان أو ثابتاً) — من كان على «النهاري» يبدأ فاتحاً */
  const startBg = was?.bg ?? themeById(current).vars.background;
  const [bgHue, setBgHue] = useState(() => hslOf(startBg)[0]);
  const [bgLevel, setBgLevel] = useState(() => Math.min(BG_LEVEL_MAX, Math.max(BG_LEVEL_MIN, hslOf(startBg)[2])));
  /* 🆕 القوّة (الشريطُ الثالث): من أرض صاحبها، وأسودُ «لوبز» رماديٌّ خالصٌ فتبدأ من صفر */
  const [bgSat, setBgSat] = useState(() => Math.min(BG_SAT_MAX, hslOf(startBg)[1]));
  /* أرضُ صاحبها تبقى حرفاً ما لم يلمس أشرطتَها — التقريبُ إلى hex ثمّ العودةُ منه قد يحرّكها درجة */
  const [bgTouched, setBgTouched] = useState(false);
  const bg = bgTouched ? customBg(bgHue, bgLevel, bgSat) : startBg;
  const [raw, setRaw] = useState<string>(was?.accent ?? "#5CC8FF");
  const [hexText, setHexText] = useState<string>((was?.accent ?? "#5CC8FF").slice(1).toUpperCase());
  const id = customThemeId(bg, raw);
  const guarded = guardAccent(raw, bg);
  const nudged = guarded.toLowerCase() !== raw.toLowerCase();
  const [hue, setHue] = useState(() => hueOf(was?.accent ?? "#5CC8FF"));

  const pick = (hex: string) => {
    setRaw(hex);
    setHexText(hex.slice(1).toUpperCase());
    setHue(hueOf(hex));
  };
  const onAccentHue = (f: number) => {
    const h = Math.min(359, f * 360);
    setHue(h);
    const hex = hslHex(h, 0.85, 0.6);
    setRaw(hex);
    setHexText(hex.slice(1).toUpperCase());
  };

  const preview = themeById(id).vars;
  const SPECTRUM = [0, 60, 120, 180, 240, 300, 360];

  return (
    <Sheet title={t.themeMakeTile} onClose={onClose} scroll>
      <Text size={13} weight="700" style={{ marginBottom: 6 }}>{t.themeMakeBase}</Text>
      <HueBar
        label={t.themeMakeBgHue}
        stops={SPECTRUM.map((h) => customBg(h, 0.45, Math.max(bgSat, 0.25)))}
        value={bgHue / 360}
        knob={customBg(bgHue, 0.45, Math.max(bgSat, 0.25))}
        step={15 / 360}
        onChange={(f) => {
          setBgTouched(true);
          setBgHue(Math.min(359, f * 360));
        }}
      />
      <View style={{ height: 12 }} />
      <HueBar
        label={t.themeMakeBgSat}
        stops={[customBg(bgHue, bgLevel, 0), customBg(bgHue, bgLevel, BG_SAT_MAX)]}
        value={bgSat / BG_SAT_MAX}
        knob={bg}
        step={0.05}
        onChange={(f) => {
          setBgTouched(true);
          setBgSat(f * BG_SAT_MAX);
        }}
      />
      <View style={{ height: 12 }} />
      <HueBar
        label={t.themeMakeBgLevel}
        stops={[0, 0.25, 0.5, 0.75, 1].map((k) => customBg(bgHue, BG_LEVEL_MIN + k * (BG_LEVEL_MAX - BG_LEVEL_MIN), bgSat))}
        value={(bgLevel - BG_LEVEL_MIN) / (BG_LEVEL_MAX - BG_LEVEL_MIN)}
        knob={bg}
        step={0.05}
        onChange={(f) => {
          setBgTouched(true);
          setBgLevel(BG_LEVEL_MIN + f * (BG_LEVEL_MAX - BG_LEVEL_MIN));
        }}
      />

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

      <View style={{ height: 14 }} />
      <HueBar label={t.themeMakeHue} stops={SPECTRUM.map((h) => hslHex(h % 360, 0.85, 0.6))} value={hue / 360} knob={hslHex(hue, 0.85, 0.6)} step={15 / 360} onChange={onAccentHue} />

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

/**
 * شريطٌ يُسحب — للصبغة ولدرجة الأرض معاً (مكوّنٌ واحدٌ لثلاثة أشرطة، لا ثلاثُ نسخ). يُسحب أفقيّاً بـ`Gesture.Pan` (عائلةُ سحب
 * الورقة نفسِها): السحبُ الأفقيُّ له، والعموديُّ يبقى لتمرير الورقة (مراجعتا آيفون وأندرويد: `PanResponder` كان يُنتزع منه داخل
 * ورقةٍ تتمرّر). اليسارُ أوّلُه دائماً: الطيفُ والتدرّجُ صورةٌ لا جملة. اسمُه يُكتب فوقه، ومع قارئ الشاشة يُعدَّل بخطوة
 */
function HueBar({ label, stops, value, knob, step, onChange }: { label: string; stops: string[]; value: number; knob: string; step: number; onChange: (f: number) => void }) {
  const [w, setW] = useState(1);
  const wRef = useRef(1);
  wRef.current = w;
  const cb = useRef(onChange);
  cb.current = onChange;
  const fromX = useCallback((x: number) => cb.current(Math.min(1, Math.max(0, x / wRef.current))), []);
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
  const tap = useMemo(() => Gesture.Tap().runOnJS(true).onEnd((e) => fromX(e.x)), [fromX]);
  const gid = useMemo(() => `tm-${Math.random().toString(36).slice(2, 8)}`, []);
  return (
    <>
      <Text size={12} muted style={{ marginBottom: 6 }}>{label}</Text>
      <GestureDetector gesture={Gesture.Exclusive(pan, tap)}>
        <View
          onLayout={(e) => setW(Math.max(1, e.nativeEvent.layout.width))}
          accessibilityRole="adjustable"
          accessibilityLabel={label}
          accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }}
          accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
          onAccessibilityAction={(e) => onChange(Math.min(1, Math.max(0, value + (e.nativeEvent.actionName === "increment" ? step : -step))))}
          style={{ height: HUE_H, borderRadius: HUE_H / 2, direction: "ltr" }}
        >
          <Svg width="100%" height={HUE_H} pointerEvents="none">
            <Defs>
              <LinearGradient id={gid} x1="0" y1="0" x2="1" y2="0">
                {stops.map((c, i) => (
                  <Stop key={i} offset={String(i / (stops.length - 1))} stopColor={c} />
                ))}
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height={HUE_H} rx={HUE_H / 2} fill={`url(#${gid})`} />
          </Svg>
          {/* المقبض: موضعُك على الشريط بلونك */}
          <View pointerEvents="none" style={{ position: "absolute", top: -3, left: Math.min(w - HUE_H - 6, Math.max(0, value * w - (HUE_H + 6) / 2)), width: HUE_H + 6, height: HUE_H + 6, borderRadius: (HUE_H + 6) / 2, borderWidth: 3, borderColor: "#fff", backgroundColor: knob, shadowColor: "#000", shadowOpacity: 0.35, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 3 }} />
        </View>
      </GestureDetector>
    </>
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
