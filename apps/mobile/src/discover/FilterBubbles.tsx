import React, { useState } from "react";
import { Pressable, View } from "react-native";
import { Image } from "expo-image";
import { useApp } from "../state";
import { Text } from "../ui";
import { Icon, type IconName } from "../icons";
import { haptic } from "../haptics";
import { ReadingRow } from "../ReadingRow";

/**
 * ====== 🆕 T722 — دوائرُ ورقة «التصفية» (المقترح ١، أحمد ٢ ديسمبر: «نفذ مقترح ١») ======
 *
 * كلُّ فلترٍ **سطرُ دوائر كالقصص يُمرَّر أفقيّاً**، وكلُّ خيارٍ دائرةٌ بصورته — المنصّةُ بشعارها، والتصنيفُ والموضوعُ والبلدُ والحقبةُ
 * بملصق عملٍ منها، واللغةُ بحرفها، والحالةُ والجائزةُ بأيقونة. **المختارُ تحيطه حلقةٌ صفراء واسمُه أبيضُ ثقيل**، ولمسُه ثانيةً يُلغيه
 * (اختيارٌ واحدٌ في السطر كما كان — المسودّةُ والرابطُ لم يتغيّرا). والاسمُ **تحت الدائرة لا عليها**: ملصقٌ يحمل اسمَ عمله فاسمُ
 * الخيار فوقه يُقرأ خطأً (مراجعةُ التصاميم).
 *
 * ⚖️ **ليست عائلةً ثالثةً من الأزرار**: الدائرةُ صورةُ خيارٍ لا زرٌّ نصّيّ — والفلاترُ النصّيّةُ القصيرة (التقييم · الطول · موسمُ الأنمي)
 * بقيت `Segmented` العائلةَ الواحدة (قاعدةُ ٢٦ نوفمبر: لا كبسولاتٍ صفراءَ للفلترة).
 */
export const BUBBLE = 56;
const RING = 3;
const GAP = 2.5;

export function Bubble({
  on,
  label,
  onPress,
  image,
  glyph,
  icon,
  logo,
  mark,
  multi = false,
  size = BUBBLE,
}: {
  /** 🆕 T934 — شعارُ استوديو أو منصّة: يُحتوى داخل الدائرة بهامشٍ لا يُقصّ كالملصق. `mono` شعارٌ أحاديُّ اللون
      يُرسم بلون النصّ (أبيضُ في الداكن، أسودُ في `daylight`) — شعارٌ أسودُ على دائرةٍ داكنة يختفي. `cover` أيقونةُ تطبيقٍ تملأ الدائرة */
  logo?: { uri: string; mono: boolean; cover?: boolean } | null;
  /** 🆕 T934 — صورةٌ من الحزمة (`require`) تملأ الدائرة: ختمُ لوبز لنوع «منسّقة» */
  mark?: number;
  /** 🆕 T740 — قطرٌ آخرُ للدائرة نفسِها: صفحةُ «ما الذي يعجبك؟» في الترحيب أربعٌ في الصفّ فتكبر، وورقةُ التصفية بقطرها */
  size?: number;
  /** 🆕 T723 — سطرٌ يُختار منه أكثرُ من خيار: مربّعُ اختيارٍ لقارئ الشاشة لا زرُّ اختيارٍ واحد */
  multi?: boolean;
  on: boolean;
  label: string;
  onPress: () => void;
  /** رابطُ صورةٍ كاملٌ (ملصقٌ أو شعار) */
  image?: string | null;
  /** حرفٌ أو حرفان (اللغة · الاستوديو) */
  glyph?: string;
  icon?: IconName;
}) {
  const { tokens } = useApp();
  const outer = size + (RING + GAP) * 2;
  return (
    <Pressable
      onPress={() => {
        haptic.pick();
        onPress();
      }}
      accessibilityRole={multi ? "checkbox" : "radio"}
      accessibilityState={multi ? { checked: on } : { selected: on }}
      accessibilityLabel={label}
      style={({ pressed }) => ({ width: outer + 6, alignItems: "center", opacity: pressed ? 0.75 : 1 })}
    >
      <View style={{ width: outer, height: outer, borderRadius: outer / 2, borderWidth: on ? RING : 1, borderColor: on ? tokens.accent : tokens.border, alignItems: "center", justifyContent: "center" }}>
        <View style={{ width: size, height: size, borderRadius: size / 2, overflow: "hidden", backgroundColor: tokens.surface2, alignItems: "center", justifyContent: "center" }}>
          {mark ? (
            <Image source={mark} style={{ width: "100%", height: "100%" }} contentFit="cover" />
          ) : logo ? (
            <Image
              source={{ uri: logo.uri }}
              style={logo.cover ? { width: "100%", height: "100%" } : { width: size * 0.7, height: size * 0.7 }}
              contentFit={logo.cover ? "cover" : "contain"}
              tintColor={logo.mono && !logo.cover ? tokens.fg : undefined}
              cachePolicy="memory-disk"
              transition={120}
            />
          ) : image ? (
            <Image source={{ uri: image }} style={{ width: "100%", height: "100%" }} contentFit="cover" contentPosition="top" cachePolicy="memory-disk" transition={120} />
          ) : glyph ? (
            <Text size={glyph.length > 2 ? 15 : 21} weight="800" maxFontSizeMultiplier={1} numberOfLines={1}>{glyph}</Text>
          ) : icon ? (
            <Icon name={icon} size={22} color={on ? tokens.fg : tokens.muted} />
          ) : null}
        </View>
      </View>
      {/* 🆕 T723 — سطران لا سطر (أحمد بلقطة «عالمٌ آخر (إيس…»): اسمٌ طويلٌ يُقرأ كاملاً بدل أن يُقصّ بنقاط */}
      <Text size={11} weight={on ? "800" : "600"} color={on ? tokens.fg : tokens.muted} numberOfLines={2} maxFontSizeMultiplier={1.2} style={{ marginTop: 6, textAlign: "center", lineHeight: 14 }}>
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * سطرُ فلترٍ: رأسٌ (الاسم · المختارُ بالأصفر · «الكل» لسطرٍ طويل) ثمّ الدوائرُ في صفٍّ يُمرَّر (`ReadingRow` — يبدأ من جهة القراءة
 * على الآيفون بالعربيّ). «الكل» يفرد الدوائرَ كلَّها أسطراً فلا يُبحث بالتمرير عن البلد الحادي والثلاثين، و«أقل» يعيدها صفّاً.
 */
export function BubbleRow({ title, value, count, children }: { title: string; value: string | null; count: number; children: React.ReactNode }) {
  const { t, tokens } = useApp();
  const [all, setAll] = useState(false);
  const long = count > 6;
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Text size={15} weight="800">{title}</Text>
        <Text size={12} weight="700" color={tokens.accent} numberOfLines={1} style={{ flex: 1 }}>{value ?? ""}</Text>
        {long ? (
          <Pressable onPress={() => setAll((v) => !v)} hitSlop={12} accessibilityRole="button" accessibilityState={{ expanded: all }} accessibilityLabel={`${all ? t.filterLess : t.filterAll} — ${title}`}>
            <Text size={12} weight="700" color={tokens.fg}>{all ? t.filterLess : t.filterAll}</Text>
          </Pressable>
        ) : null}
      </View>
      {all ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 12 }}>{children}</View>
      ) : (
        <View style={{ marginHorizontal: -16 }}>
          <ReadingRow contentContainerStyle={{ paddingHorizontal: 16, gap: 4 }} keyboardShouldPersistTaps="handled">
            {children}
          </ReadingRow>
        </View>
      )}
    </View>
  );
}

/** حرفُ كلِّ لغةٍ بخطّها — يُعرف الخيارُ قبل اسمه */
export const LANG_GLYPH: Record<string, string> = { ar: "ع", en: "Aa", ko: "한", ja: "あ", tr: "Ç", es: "Ñ", hi: "हि", fr: "Fr", zh: "中", de: "De", it: "It", pt: "Pt", ru: "Я", th: "ก" };

/** أيقونةُ كلِّ حالة */
export const STATUS_ICON: Record<string, IconName> = { airing: "play", ended: "check-double", planned: "calendar", canceled: "close" };

/** حرفان من اسمٍ لاتينيٍّ (الاستوديو) */
export function initials(name: string): string {
  const w = name.replace(/[^A-Za-z0-9 ]/g, " ").trim().split(/\s+/).filter(Boolean);
  return (w.length > 1 ? w[0][0] + w[1][0] : (w[0] ?? "").slice(0, 2)).toUpperCase();
}

/**
 * 🆕 T934 — **بلاطةُ خيارٍ نصّيّ** في ورقة «تصفية القوائم» (أحمد ١٢ ديسمبر: «تحتوي على واللي تحتها شكلها سيء حسن تصميمها» ← «ج»):
 * أيقونةُ التطبيق نفسُها فوق كلمةٍ قصيرة، أربعٌ في الصفّ بعرضٍ متساوٍ. المختارُ إطارٌ أصفرُ واسمٌ أبيضُ ثقيل — **لغةُ الدائرة نفسُها**
 * (حلقةٌ صفراء) في شكلٍ يناسب خياراً بلا صورة؛ والكبسولةُ الصفراء لا تُستعمل للتصفية (قاعدةُ ٢٦ نوفمبر).
 */
export function FilterTile({ on, label, icon, onPress }: { on: boolean; label: string; icon?: IconName; onPress: () => void }) {
  const { tokens } = useApp();
  return (
    <Pressable
      onPress={() => {
        haptic.pick();
        onPress();
      }}
      accessibilityRole="radio"
      accessibilityState={{ selected: on }}
      accessibilityLabel={label}
      style={({ pressed }) => ({
        flex: 1,
        minHeight: icon ? 66 : 48,
        borderRadius: 14,
        borderWidth: on ? 2 : 1,
        borderColor: on ? tokens.accent : tokens.border,
        backgroundColor: tokens.surface2,
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        paddingHorizontal: 4,
        paddingVertical: 8,
        opacity: pressed ? 0.75 : 1,
      })}
    >
      {icon ? <Icon name={icon} size={20} color={on ? tokens.accent : tokens.muted} /> : null}
      <Text size={12} weight={on ? "800" : "600"} color={on ? tokens.fg : tokens.muted} numberOfLines={2} maxFontSizeMultiplier={1.2} style={{ textAlign: "center" }}>
        {label}
      </Text>
    </Pressable>
  );
}
