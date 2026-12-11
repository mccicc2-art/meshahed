import React, { useState } from "react";
import type { TextStyle } from "react-native";
import { useRouter } from "expo-router";
import { Text } from "../ui";
import { useApp } from "../state";
import { openProfile } from "../member/open";
import type { NativeRoot } from "../shell";
import { hasMarkup, parseReview, type ReviewSpan } from "@/core/reviewMarkup";
import { richTokens } from "@/core/richText";

/**
 * ====== 🆕 T924 — نصُّ المراجعة بتنسيقه في التطبيق (أحمد ١١ ديسمبر «س٤٦ أ») ======
 *
 * القارئُ واحدٌ (`core/reviewMarkup`) والرسمُ هنا: **`Text` واحدٌ ومقاطعُ داخله** — فيبقى `numberOfLines` يقصّ معاينةَ الخطّ كما
 * كان، ولا يتغيّر شيءٌ في مراجعةٍ بلا تنسيق (تُرسم نصّاً كما هي).
 * - **العريض** وزنٌ أثقل، و**المائل** ميلٌ للّاتينيّ وخفوتٌ يسير للعربيّ (خطُّ التطبيق العربيّ بلا مائل).
 * - **الاقتباسُ** شريطٌ بلون التمييز قبل السطر، و**البندُ** نقطةٌ بلونه.
 * - **الحرقُ الجزئيّ** شارةُ «حرق · اضغط لكشفه» مكانَ النصّ — لمسةٌ تكشف حروقَ المراجعة كلَّها.
 * - **`@اسم`** يفتح ملفَّ صاحبه («س٤٧ أ»)، والإشعارُ يُرسل عند الحفظ على الخادم.
 */
export function ReviewText({
  text,
  size = 14,
  lineHeight = 21,
  numberOfLines,
  color,
  from = "home",
  style,
}: {
  text: string;
  size?: number;
  lineHeight?: number;
  numberOfLines?: number;
  color?: string;
  from?: NativeRoot | "web";
  style?: TextStyle;
}) {
  const { tokens, locale } = useApp();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const plain = !hasMarkup(text) && !/@[A-Za-z0-9_]{3}/.test(text);
  if (plain) {
    return (
      <Text size={size} content color={color} numberOfLines={numberOfLines} style={[{ lineHeight }, style]}>
        {text}
      </Text>
    );
  }
  const span = (sp: ReviewSpan, key: string, quote: boolean) => {
    if (sp.spoiler && !open) {
      return (
        <Text key={key} size={size - 1} content weight="700" color={tokens.accent} onPress={() => setOpen(true)} style={{ backgroundColor: tokens.surface2 }}>
          {locale === "en" ? " Spoiler · tap to show " : " حرق · اضغط لكشفه "}
        </Text>
      );
    }
    const st: TextStyle = {
      ...(sp.italic ? { fontStyle: "italic", opacity: 0.85 } : {}),
      ...(sp.spoiler ? { backgroundColor: tokens.surface2 } : {}),
      ...(quote ? { opacity: 0.85 } : {}),
    };
    return (
      <Text key={key} size={size} content weight={sp.bold ? "700" : undefined} color={color} style={st}>
        {richTokens(sp.text, () => true).map((tk, i) =>
          tk.kind === "mention" ? (
            <Text key={i} size={size} content weight="700" color={tokens.accent} onPress={() => openProfile(router, tk.name, from)}>
              {tk.text}
            </Text>
          ) : (
            tk.text
          ),
        )}
      </Text>
    );
  };
  const lines = parseReview(text);
  return (
    <Text size={size} content color={color} numberOfLines={numberOfLines} style={[{ lineHeight }, style]}>
      {lines.map((l, li) => (
        <React.Fragment key={li}>
          {li > 0 ? "\n" : null}
          {l.kind === "quote" ? (
            <Text size={size} content weight="700" color={tokens.accent}>
              {"▍ "}
            </Text>
          ) : l.kind === "item" ? (
            <Text size={size} content weight="700" color={tokens.accent}>
              {"•  "}
            </Text>
          ) : null}
          {l.spans.map((sp, si) => span(sp, `${li}-${si}`, l.kind === "quote"))}
        </React.Fragment>
      ))}
    </Text>
  );
}
