import React, { useCallback, useMemo, useRef, useState } from "react";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { Pressable, View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { ThemeScope, useApp } from "../state";
import { Button, Text, TextInput } from "../ui";
import { Chip } from "../library/Chip";
import { radius } from "../theme";
import { Sheet } from "../library/Sheet";
import { SYSTEM_FONT_CAP } from "../fontScale";
import { PLAIN_LOOK, WASH_CHOICES, customThemeId, guardAccent, hslHex, hslOf, paletteBgOf, parseCustomTheme, pickBg, themeById, washTile, type ThemeFinish, type ThemeLook } from "@/core/themes";

/**
 * 🆕 T690 — **«صمّم لونك»** (أحمد ٢ ديسمبر: «الشخص يصمم اللون الي يعجبه … بعض الخيارات محدوده و بعضها مسموح اي لون» — «٢أ»).
 * 🆕 T695 — **والأرضُ حرّةٌ بشريطين** (أحمد: «الفحمي و الأسود احذف هذي الألوان و خلها شريط يختار لون الخلفية» — «٢ ب»: لونُها
 * ودرجتُها من الداكن إلى الفاتح)، والخطُّ أبيضُ أو أسودُ تلقائيّاً بأيِّهما أقرأ (`themes.ts`). ولونُ التمييز حرٌّ: شريطُ درجاتٍ يُسحب،
 * ورمزُ لونٍ لمن يعرف لونَه.
 * 🆕 T699 — **الورقةُ كلُّها أمام العين بلا تمرير** (أحمد بلقطةٍ شطب فيها الدوائرَ و«هكذا يبدو»: «احذف الي عليها خط و قلل الهوامش
 * بحيث تظهر المعلومات كامله قدامي مايكون فيه شي تحت»): الدوائرُ الاثنتا عشرة كرّرت ما يعطيه شريطُ الدرجات ورمزُ اللون وأخذت
 * صفّين، وعنوانُ المعاينة يقول ما تقوله المعاينةُ نفسُها؛ والفراغاتُ بين الأشرطة ضاقت لتسع الورقةُ الشاشةَ. المعاينةُ تُرسم بالثيم المصنوع نفسِه (`ThemeScope`) فما يُرى هو ما يُعتمد — والحارسُ (`guardAccent`)
 * يعدّل الدرجةَ حين لا تُقرأ، لا يرفض اللون.
 * 🆕 T708 — **شريطان ولمسةٌ وتدرّج في صفحةٍ واحدة** (أحمد ٢ ديسمبر «ب» بلقطةٍ شطب فيها «قوّتها» و«درجتها» وسطرَ «عدّلنا درجته»):
 * لونُ الخلفية صبغةٌ وحدها (`pickBg`)، واللونُ الثاني ورمزُه الصغيرُ في سطر اسمه، ثمّ «اللمسة» رقاقاتٌ ثلاث (سادة · متوهّج · لامع)،
 * ثمّ «التدرّج» خمسُ بلاطاتٍ تُرسم بلونك فيُرى كلُّ تدرّجٍ قبل لمسه. الحارسُ يعمل صامتاً: المعاينةُ ورمزُ اللون يُظهران ما سيُحفظ.
 */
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
  /* الأرضُ تبدأ من أرض الثيم الحاليّ (مصنوعاً كان أو ثابتاً) */
  const startBg = was?.bg ?? themeById(current).vars.background;
  const [bgHue, setBgHue] = useState(() => hslOf(startBg)[0]);
  /* أرضُ صاحبها تبقى حرفاً ما لم يلمس شريطَها — التقريبُ إلى hex ثمّ العودةُ منه قد يحرّكها درجة */
  const [bgTouched, setBgTouched] = useState(false);
  const bg = bgTouched ? pickBg(bgHue) : startBg;
  const [raw, setRaw] = useState<string>(was?.accent ?? "#5CC8FF");
  const [hexText, setHexText] = useState<string>((was?.accent ?? "#5CC8FF").slice(1).toUpperCase());
  const [look, setLook] = useState<ThemeLook>(was?.look ?? PLAIN_LOOK);
  const id = customThemeId(bg, raw, look);
  const guarded = guardAccent(raw, paletteBgOf(bg, look));
  const [hue, setHue] = useState(() => hueOf(was?.accent ?? "#5CC8FF"));
  /* رمزُ اللون يُظهر ما سيُحفظ (بعد الحارس) ما لم يكن صاحبُه يكتب فيه */
  const [hexFocus, setHexFocus] = useState(false);

  const onAccentHue = (f: number) => {
    const h = Math.min(359, f * 360);
    setHue(h);
    const hex = hslHex(h, 0.85, 0.6);
    setRaw(hex);
    setHexText(hex.slice(1).toUpperCase());
  };

  const SPECTRUM = [0, 60, 120, 180, 240, 300, 360];
  const finishes: { id: ThemeFinish; label: string }[] = [
    { id: "flat", label: t.themeFinishFlat },
    { id: "glow", label: t.themeFinishGlow },
    { id: "gloss", label: t.themeFinishGloss },
  ];

  /* رمزُ اللون صغيرٌ في سطر اسمه (أحمد «ب»): نقطةٌ بلونه بعد الحارس، ونصٌّ يُكتب لمن يعرف لونَه */
  const hexField = (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, direction: "ltr", minHeight: 32, paddingHorizontal: 10, borderRadius: radius.control, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface2 }}>
      <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: guarded }} />
      <Text size={13} muted>#</Text>
      <TextInput
        maxFontSizeMultiplier={SYSTEM_FONT_CAP}
        value={hexFocus ? hexText : guarded.slice(1).toUpperCase()}
        onFocus={() => {
          setHexFocus(true);
          setHexText(guarded.slice(1).toUpperCase());
        }}
        onBlur={() => setHexFocus(false)}
        hitSlop={8}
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
        style={{ minWidth: 64, minHeight: 30, color: tokens.fg, fontSize: 13, paddingVertical: 0, textAlign: "left", writingDirection: "ltr" }}
      />
    </View>
  );

  return (
    <Sheet title={t.themeMakeTile} onClose={onClose} scroll>
      {/* حاويةٌ واحدة: الورقةُ تفصل أبناءَها بـ٢٠، والفواصلُ هنا مقصودةٌ بأرقامها كي تسع الورقةُ الشاشةَ بلا تمرير (قاعدةُ T699) */}
      <View>
      <Text size={13} weight="700" style={{ marginBottom: 6 }}>{t.themeMakeBase}</Text>
      <HueBar
        label={t.themeMakeBgHue}
        stops={SPECTRUM.map((h) => pickBg(h))}
        value={bgHue / 360}
        knob={pickBg(bgHue)}
        step={15 / 360}
        onChange={(f) => {
          setBgTouched(true);
          setBgHue(Math.min(359, f * 360));
        }}
      />
      <View style={{ height: 12 }} />
      <HueBar label={t.themeMakeHue} end={hexField} stops={SPECTRUM.map((h) => hslHex(h % 360, 0.85, 0.6))} value={hue / 360} knob={hslHex(hue, 0.85, 0.6)} step={15 / 360} onChange={onAccentHue} />

      {/* اللمسة — رقاقاتُ العائلة الواحدة (`Chip`)، بعرضٍ متساوٍ في صفٍّ مع اسمها */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 16 }}>
        <Text size={12} muted style={{ width: 52 }}>{t.themeMakeFinish}</Text>
        {finishes.map((f) => (
          <View key={f.id} style={{ flex: 1 }}>
            <Chip label={f.label} size="md" block active={look.finish === f.id} onPress={() => setLook((l) => ({ ...l, finish: f.id }))} />
          </View>
        ))}
      </View>

      {/* التدرّج — خمسُ بلاطاتٍ بلون خلفيّتك الآن؛ السهمُ يشير إلى حيث يذوب اللون */}
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 16, marginBottom: 8 }}>
        <Text size={12} muted>{t.themeMakeWash}</Text>
        <Text size={11} muted>{t.themeWashHint}</Text>
      </View>
      <View accessibilityRole="radiogroup" accessibilityLabel={t.themeMakeWash} style={{ flexDirection: "row", gap: 6 }}>
        {WASH_CHOICES.map((w) => {
          const on = look.to === w.to && (w.to === "none" || look.from === w.from);
          const tile = washTile(bg, w.to);
          const name = w.to === "none" ? t.themeWashNone : w.to === "black" ? t.themeWashBlack : t.themeWashWhite;
          const arrow = w.to === "none" ? "" : w.from === "top" ? " ↓" : " ↑";
          /* القارئُ يسمع الجهةَ كلمةً لا «سهماً للأسفل» */
          const spoken = w.to === "none" ? name : `${name}${t.themeWashSep}${w.from === "top" ? t.themeWashFromTop : t.themeWashFromBottom}`;
          return (
            <Pressable
              key={`${w.to}-${w.from}`}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={spoken}
              onPress={() => setLook((l) => ({ ...l, to: w.to, from: w.from }))}
              style={{ flex: 1, alignItems: "center", gap: 5 }}
            >
              <View
                style={{
                  width: "100%",
                  aspectRatio: 1,
                  borderRadius: radius.md,
                  borderWidth: on ? 2.5 : 1,
                  borderColor: on ? tokens.accent : tokens.border,
                  backgroundColor: tile.base,
                  experimental_backgroundImage: `linear-gradient(${w.from === "top" ? "to bottom" : "to top"}, ${tile.band} 10%, ${tile.base})`,
                }}
              />
              <Text size={11} weight="700" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} color={on ? tokens.accent : tokens.muted}>{`${name}${arrow}`}</Text>
            </Pressable>
          );
        })}
      </View>

      {/* المعاينةُ بالثيم المصنوع نفسِه (تدرّجُه ولمستُه) — ما يُرى هو ما يُعتمد */}
      <View style={{ height: 14 }} />
      <ThemeScope themeId={id}>
        <Preview label={t.themeMakeSample} />
      </ThemeScope>

      <Button style={{ marginTop: 12 }} label={t.themeMakeSave} busy={busy} onPress={() => onSave(id)} />
      </View>
    </Sheet>
  );
}

/**
 * شريطٌ يُسحب — للصبغة ولدرجة الأرض معاً (مكوّنٌ واحدٌ لثلاثة أشرطة، لا ثلاثُ نسخ). يُسحب أفقيّاً بـ`Gesture.Pan` (عائلةُ سحب
 * الورقة نفسِها): السحبُ الأفقيُّ له، والعموديُّ يبقى لتمرير الورقة (مراجعتا آيفون وأندرويد: `PanResponder` كان يُنتزع منه داخل
 * ورقةٍ تتمرّر). اليسارُ أوّلُه دائماً: الطيفُ والتدرّجُ صورةٌ لا جملة. اسمُه يُكتب فوقه، ومع قارئ الشاشة يُعدَّل بخطوة
 */
function HueBar({ label, end, stops, value, knob, step, onChange }: { label: string; /** 🆕 T708 — ما يقف في الطرف الآخر من سطر الاسم (رمزُ اللون) */ end?: React.ReactNode; stops: string[]; value: number; knob: string; step: number; onChange: (f: number) => void }) {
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
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 6, minHeight: 18 }}>
        <Text size={12} muted>{label}</Text>
        {end}
      </View>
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

function Preview({ label }: { label: string }) {
  const { tokens, t } = useApp();
  /* 🆕 T708 — بطاقةٌ كبطاقة الإحصاء في الملفّ، والهالةُ والبريقُ على الزرّ (كما تقعان في التطبيق) والتدرّجُ خلفها كلِّها */
  return (
    <View style={{ backgroundColor: tokens.bg, experimental_backgroundImage: tokens.wash, borderRadius: radius.card, borderWidth: 1, borderColor: tokens.border, padding: 14, gap: 12 }}>
      <View style={{ flexDirection: "row", gap: 18 }}>
        <View style={{ paddingBottom: 6, borderBottomWidth: 2, borderBottomColor: tokens.accent }}>
          <Text size={13} weight="700">{t.loopzTabNews}</Text>
        </View>
        <Text size={13} muted>{t.loopzTabLists}</Text>
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", backgroundColor: tokens.surface, borderWidth: 1, borderColor: tokens.border, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 10 }}>
        <Text size={13} weight="700">{`63 ${t.shareEpisodes}`}</Text>
        <Text size={12} muted>{t.statWatchTime}</Text>
      </View>
      <View style={{ height: 6, borderRadius: 3, backgroundColor: tokens.surface2 }}>
        <View style={{ width: "62%", height: "100%", borderRadius: 3, backgroundColor: tokens.accent, boxShadow: tokens.glow }} />
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <View style={{ backgroundColor: tokens.accent, experimental_backgroundImage: tokens.sheen, boxShadow: tokens.glow, borderRadius: radius.control, paddingHorizontal: 14, height: 36, justifyContent: "center" }}>
          <Text size={13} weight="700" color={tokens.onAccent}>{t.themeMakeSave}</Text>
        </View>
        <Text size={12} muted style={{ flex: 1 }}>{label}</Text>
      </View>
    </View>
  );
}
