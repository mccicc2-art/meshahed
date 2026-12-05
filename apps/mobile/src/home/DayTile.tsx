import React, { useId } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { useApp } from "../state";
import { Text } from "../ui";
import { Icon } from "../icons";
import { radius } from "../theme";
import { posterFor } from "../poster";

/**
 * 🆕 T776 — **ملصقُ شريط اليوم الواحد** (يحلّ محلّ صفّ القائمة `CalRow`، T623 · T641 · T643): لأعمال مكتبتك وللاقتراح معاً — فلا
 * نسختان. على أسفل الملصق أين يُعرض (`on` بلونه، و`on2` المنصّة تحته)، وتحته الاسمُ وسطرُه (الحلقة · «حلقة جديدة» · النوع).
 * المتوقَّعُ إطارُه متقطّع، و✓ بلون النجاح الواحد لما شاهدتَه. التدرّجُ تحت الكتابة داكنٌ في الثيمين: الكتابةُ على صورة لا على الأرض.
 */
export function DayTile({ w, media, title, poster, dashed, meta, metaLatin, watched, on, on2, onPress }: {
  w: number;
  media: "tv" | "movie";
  title: string;
  poster: string | null;
  dashed?: boolean;
  meta: string;
  metaLatin?: boolean;
  watched?: boolean;
  on?: { icon?: "film" | "sparkle-star"; text: string; color: string } | null;
  on2?: string | null;
  onPress: () => void;
}) {
  const { tokens, locale } = useApp();
  const h = Math.round(w * 1.5);
  const url = posterFor(poster, w);
  const gid = `dt${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  /* التدرّجُ نحو نصف الملصق: سطران بخطٍّ مكبَّرٍ من إعدادات الجهاز يبقيان على الداكن لا على صورةٍ عارية (مراجعةُ الوكيل) */
  const gradH = Math.round(h * 0.45);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={[title, on?.text, on2, meta, watched ? (locale === "en" ? "Watched" : "شاهدتها") : null].filter(Boolean).join(" · ")}
      style={({ pressed }) => ({ width: w, opacity: pressed ? 0.75 : 1 })}
    >
      <View style={{ width: w, height: h, borderRadius: radius.poster, overflow: "hidden", backgroundColor: tokens.surface2, alignItems: "center", justifyContent: "center" }}>
        {url ? <Image source={{ uri: url }} style={{ position: "absolute", top: 0, left: 0, width: w, height: h }} contentFit="cover" transition={150} /> : <Icon name={media === "tv" ? "tv" : "film"} size={28} color={tokens.muted} />}
        {on || on2 ? (
          <View style={{ position: "absolute", left: 0, right: 0, bottom: 0 }} pointerEvents="none">
            <Svg width={w} height={gradH} style={{ position: "absolute", bottom: 0, left: 0 }}>
              <Defs>
                <LinearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor="#000000" stopOpacity={0} />
                  <Stop offset="1" stopColor="#000000" stopOpacity={0.85} />
                </LinearGradient>
              </Defs>
              <Rect x="0" y="0" width={w} height={gradH} fill={`url(#${gid})`} />
            </Svg>
            <View style={{ paddingHorizontal: 9, paddingBottom: 8, paddingTop: 24, gap: 2 }}>
              {on ? (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                  {on.icon ? <Icon name={on.icon} size={14} color={on.color} /> : null}
                  <Text size={12} weight="700" color={on.color} numberOfLines={1} style={{ flexShrink: 1 }}>{on.text}</Text>
                </View>
              ) : null}
              {on2 ? <Text size={12} weight="700" color="#FFFFFF" numberOfLines={1}>{on2}</Text> : null}
            </View>
          </View>
        ) : null}
        {/* المتوقَّعُ: إطارٌ متقطّعٌ **فوق** الملصق — الحدُّ المتقطّعُ يُرسم تحت الأبناء فيغطّيه الملصقُ لو كان على الحاوية (مراجعةُ الوكيل) */}
        {dashed ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius.poster, borderWidth: 1.5, borderStyle: "dashed", borderColor: tokens.muted }]} /> : null}
      </View>
      <Text size={15} weight="700" numberOfLines={1} autoDir style={{ marginTop: 8 }}>{title}</Text>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2 }}>
        {watched ? <Icon name="check" size={13} color={tokens.success} /> : null}
        <Text size={12} muted numberOfLines={1} style={[{ flexShrink: 1 }, metaLatin ? { writingDirection: "ltr" } : null]}>{meta}</Text>
      </View>
    </Pressable>
  );
}
