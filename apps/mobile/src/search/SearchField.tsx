import React from "react";
import { View } from "react-native";
import { TextInput } from "../ui";
import { useApp } from "../state";
import { Icon } from "../icons";
import { radius } from "../theme";
import { SYSTEM_FONT_CAP } from "../fontScale";

/**
 * 🆕 T731 — **حقلُ البحث الواحد** (مراجعةُ الوكيل: كان مرسوماً بيده في منتقي العمل، وكاد الترحيبُ يرسم نسخةً ثالثةً بمقاسٍ آخر):
 * عدسةٌ في البداية، وسطحُ `surface2` بحدّه وزاويته، ٤٨ ارتفاعاً وخطٌّ ١٦ — مقاسُ منتقي العمل كما كان.
 */
export function SearchField({
  value,
  onChange,
  placeholder,
  autoFocus,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  autoFocus?: boolean;
}) {
  const { tokens } = useApp();
  return (
    <View style={{ position: "relative", justifyContent: "center" }}>
      <View pointerEvents="none" style={{ position: "absolute", start: 14, zIndex: 1 }}>
        <Icon name="search" size={18} color={tokens.muted} />
      </View>
      <TextInput
        maxFontSizeMultiplier={SYSTEM_FONT_CAP}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={tokens.muted}
        returnKeyType="search"
        autoFocus={autoFocus}
        autoCorrect={false}
        autoCapitalize="none"
        style={{ minHeight: 48, backgroundColor: tokens.surface2, borderWidth: 1, borderColor: tokens.border, borderRadius: radius.md, paddingStart: 40, paddingEnd: 12, paddingVertical: 12, fontSize: 16, color: tokens.fg, textAlign: "left" }}
      />
    </View>
  );
}
