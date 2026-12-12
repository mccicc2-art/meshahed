import React from "react";
import { PixelRatio, Platform, View } from "react-native";
import Svg, { Path, Polygon } from "react-native-svg";
import { num } from "@/core/i18n";
import { SYSTEM_FONT_CAP } from "../fontScale";
import type { TitleMark } from "@/core/profileKinds";
import { useApp } from "../state";
import { Text } from "../ui";

/* 🆕 T914 — نُقلت من `ProfileScreen` كما هي: «آخر ما شاهدت» في الرئيسيّة يلبس الشارةَ نفسَها (أحمد: «علامة المراجعة الي اعتمدناها») */

/**
 * 🆕 T892 — **شارةُ الملصق** (تصميمُ أحمد «٢»: خلفيّةٌ سوداءُ وكلُّ ما فيها بلون العلامة والنجمةُ ممتلئة) — بدل `RatingPill`.
 * تقييمٌ ومراجعة: الرقمُ والنجمةُ والخطوط؛ تقييمٌ وحدَه: الرقمُ والنجمة؛ مراجعةٌ وحدَها: الخطوط. لا هذا ولا ذاك: لا شارة.
 * **الرسمُ بـSvg لا بأيقونات الصور**: أحمد اشترط أن «أعلاها مساوٍ لبعض وأسفلها مساوٍ لبعض» — والنجمةُ والخطوطُ ارتفاعُهما ١٠ بالضبط
 * كارتفاع أرقام خطّ ١٤، وأيقونةُ PNG تحمل هامشاً داخليّاً يكسر المحاذاة.
 */
/** 🆕 T899 (أحمد ٩ ديسمبر: «صغّر التقييم والنجمة والخطوط درجة») — ٩ بعد ١٠، ومقاسُ الرقم ١٣ بعد ١٤ */
const MARK_H = 9;
const MARK_DIGIT = 13;
/** 🆕 T898 — نزولُ رقم الشارة على الآيفون، من مقاس خطّه (انظر `TitleMarkBadge`) */
const MARK_DIGIT_DROP = 0.18;
/** 🆕 T989 (أحمد ١٢ ديسمبر «أ نفذ»: «النجمةُ بارتفاع الرقم») — ارتفاعُ النجمة من مقاس الرقم بالنسبة التي قيست متساويةً في لقطته
 *  (نجمةُ ٩ بجوار رقمِ ١٣: أعلاهما وأسفلهما على خطٍّ واحد) — فرقمُ «يوميات» (١٥) يأخذ نجمتَه بالنسبة نفسِها لا أيقونةً بهامشٍ داخليّ */
export const starFor = (digit: number) => (digit * MARK_H) / MARK_DIGIT;
export function MarkStar({ color, size = MARK_H }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="3 3 18 17.5">
      <Polygon points="12 3 14.8 9 21 9.7 16.4 14 17.7 20.5 12 17.3 6.3 20.5 7.6 14 3 9.7 9.2 9" fill={color} stroke={color} strokeWidth={1.2} strokeLinejoin="round" />
    </Svg>
  );
}
export function MarkLines({ color, size = MARK_H }: { color: string; size?: number }) {
  /* الخطوطُ «حقّ الرفيو» — الثلاثةُ تبدأ وتنتهي داخل المربّع نفسِه فلا يزيد ارتفاعُها على النجمة */
  return (
    <Svg width={(size * 10) / MARK_H} height={size} viewBox="0 0 22 20">
      <Path d="M2 2.5h18M2 10h18M2 17.5h12" stroke={color} strokeWidth={4} strokeLinecap="round" fill="none" />
    </Svg>
  );
}
/**
 * 🆕 T899 (لقطةُ أحمد ٩ ديسمبر: «نزّل التقييم خلّه على نفس الخطّ معها بالمسطرة») — **الشارةُ على خطّ قرص الحلقة «S2 E1»**: القرصُ
 * داخل الملصق (أعلى ٨ وارتفاع ٢٤ من داخل حدّه ١)، والشارةُ فوق غلافه الخارجيّ — فبُعدُها ٩ = ٨ + الحدّ، وارتفاعُها ٢٤ مثله،
 * فأعلاهما وأسفلهما على خطٍّ واحد. والزجاجُ أخفُّ درجةً (٠٫٦٨ بعد ٠٫٨٢ — «ودرجة بسيطة شفافية»)
 */
export function TitleMarkBadge({ mark }: { mark: TitleMark | undefined }) {
  const { tokens, locale } = useApp();
  if (!mark || (mark.rating == null && !mark.review)) return null;
  return (
    <View
      pointerEvents="none"
      style={{ position: "absolute", top: 9, start: 9, height: 24, flexDirection: "row", direction: "ltr", alignItems: "center", gap: 4, paddingHorizontal: 8, borderRadius: 12, backgroundColor: "rgba(0,0,0,0.68)", borderWidth: 1, borderColor: withAlpha(tokens.accent, 0.45) }}
    >
      {/* 🆕 T989 (أحمد ١٢ ديسمبر: «دائماً النجمةُ يسار والرقمُ يمين ثمّ الأشياءُ الّتي بعده يمين الرقم») — الصفُّ بجهةٍ ثابتة
          (`direction: ltr`) فلا تقلبه العربيّة: ★ ثمّ الرقمُ ثمّ خطوطُ المراجعة — كـ«آخر ما شاهدت» في الرئيسيّة (T975) */}
      {mark.rating != null ? (
        <>
          <MarkStar color={tokens.accent} />
          {/* 🆕 T898 (لقطةُ أحمد ٩ ديسمبر: «هذي لازم تكون على صفّ واحد») — **الرقمُ ينزل إلى خطّ النجمة على الآيفون**: صعودُ Poppins
              أطولُ من هبوطه، والسطرُ مقصوصٌ إلى ١٦، فيقع الرقمُ فوق وسط الشارة — قيس في اللقطة نحو ٢٫٥ نقطة (٠٫١٨ من مقاس الخطّ).
              الإزاحةُ نسبةٌ من المقاس كي تبقى صحيحةً مع خطّ النظام الأكبر، والشارةُ بحجمها. أندرويد يحسب سطرَه بغير هذا ولم يُقَس — لا يُمسّ */}
          <Text size={MARK_DIGIT} weight="800" color={tokens.accent} style={{ lineHeight: 15, includeFontPadding: false, fontVariant: ["tabular-nums"], ...(Platform.OS === "ios" ? { transform: [{ translateY: MARK_DIGIT * MARK_DIGIT_DROP * Math.min(PixelRatio.getFontScale(), SYSTEM_FONT_CAP) }] } : null) }}>{num(mark.rating, locale)}</Text>
        </>
      ) : null}
      {/* T989 — «علامةُ المراجعة لونُها أبيض دائماً»: الشارةُ زجاجٌ أسودُ في الثيمين، فالأبيضُ ثابتٌ هنا لا لونُ الكتابة */}
      {mark.review ? <MarkLines color="#fff" /> : null}
    </View>
  );
}

/** لونٌ بشفافيّة — رموزُ الثيم سداسيّة (`#rrggbb`)، وما سواها يمرّ كما هو */
function withAlpha(hex: string, a: number) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
