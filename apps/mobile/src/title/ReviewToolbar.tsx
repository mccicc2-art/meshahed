import React from "react";
import { Pressable, ScrollView } from "react-native";
import { useApp } from "../state";
import { Text } from "../ui";
import { Icon } from "../icons";
import { haptic } from "../haptics";
import type { applyFormat } from "@/core/reviewMarkup";

type Kind = Parameters<typeof applyFormat>[2] | "mention";

/**
 * ====== 🆕 T924 — شريطُ تنسيق المراجعة (أحمد ١١ ديسمبر «س٤٦ أ»: شريطٌ ثابتٌ فوق لوحة المفاتيح) ======
 *
 * ستّةُ أزرارٍ وقتَ الكتابة وحدَه: عريض · مائل · حرقٌ جزئيّ · اقتباس · قائمة · إشارة. يتمرّر أفقيّاً في الجوالات الصغيرة.
 * **الزرُّ يلفّ التحديد** (أو يضع المؤشّرَ بين العلامتين بلا تحديد)، **والاقتباسُ والقائمةُ بادئةُ السطر** — ضغطةٌ ثانيةٌ تُزيلها
 * (`applyFormat` في `core/reviewMarkup`، مختبَرة). و`@` يكتب العلامةَ فتظهر قائمةُ الأسماء نفسُها التي في الرسائل.
 */
export function ReviewToolbar({ onPress }: { onPress: (kind: Kind) => void }) {
  const { tokens, locale } = useApp();
  const en = locale === "en";
  const items: { kind: Kind; label: string; node: React.ReactNode }[] = [
    { kind: "bold", label: en ? "Bold" : "عريض", node: <Text size={17} weight="700" fixed>B</Text> },
    { kind: "italic", label: en ? "Italic" : "مائل", /* 🆕 T938 (أحمد ١٢ ديسمبر: «علامة الميول … عدلها») — خطُّ التطبيق بلا وجهٍ مائل فكان `italic` يرسمها قائمة؛ الإمالةُ تحويلٌ */
      node: <Text size={17} weight="700" fixed style={{ fontStyle: "italic", transform: [{ skewX: "-14deg" }] }}>I</Text> },
    { kind: "spoiler", label: en ? "Spoiler" : "حرق جزئي", node: <Icon name="eye-off" size={18} color={tokens.fg} /> },
    { kind: "quote", label: en ? "Quote" : "اقتباس", node: <Text size={20} weight="700" fixed>❝</Text> },
    { kind: "item", label: en ? "List" : "قائمة", node: <Icon name="list" size={18} color={tokens.fg} /> },
    { kind: "mention", label: en ? "Mention" : "إشارة", node: <Text size={17} weight="700" fixed color={tokens.accent}>@</Text> },
  ];
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="always"
      contentContainerStyle={{ flexGrow: 1, justifyContent: "space-around", gap: 4 }}
      style={{ flexGrow: 0, borderTopWidth: 1, borderTopColor: tokens.divider, paddingTop: 6 }}
    >
      {items.map((it) => (
        <Pressable
          key={it.kind}
          accessibilityRole="button"
          accessibilityLabel={it.label}
          hitSlop={4}
          onPress={() => {
            haptic.pick();
            onPress(it.kind);
          }}
          style={({ pressed }) => ({ minWidth: 44, height: 38, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? tokens.surface2 : "transparent" })}
        >
          {it.node}
        </Pressable>
      ))}
    </ScrollView>
  );
}
