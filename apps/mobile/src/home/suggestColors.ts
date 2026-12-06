import { statusBarStyleOf } from "../theme";

/**
 * 🆕 T799 — **لونا الاقتراح في مكانٍ واحد**: السينما ورديّ و«لذوقك» أزرق — كانا مكتوبين في التقويم وحدَه (T761)، والآن يقرؤهما
 * «مواعيدك» في الرئيسيّة أيضاً (أحمد ٦ ديسمبر: «نغيّر لون إطار السينما نفس لونها في التقويم بحيث توضح») — نسختان تتباعدان.
 * في الثيم الفاتح أغمقُ قليلاً ليُقرأ على الأبيض؛ ولونُ الشريط على الملصق (`strip`) فاتحٌ ثابت لأنّ الشريطَ داكنٌ في كلِّ ثيم.
 */
export type SuggestCat = "cinema" | "taste";

export function suggestColors(themeId: string | null | undefined): Record<SuggestCat, string> {
  /* ثيمٌ فاتح ⇐ شريطُ حالةٍ داكن — المصدرُ نفسُه الذي يقرّر لونَ شريط الحالة */
  const day = statusBarStyleOf(themeId) === "dark";
  return { cinema: day ? "#DB2777" : "#E879AA", taste: day ? "#0284C7" : "#60B4E6" };
}

export const SUGGEST_STRIP: Record<SuggestCat, string> = { cinema: "#E879AA", taste: "#60B4E6" };

/** «يُعرض» و«يبدأ» اقتراحُ ذوقٍ على المنصّات؛ «في السينما» وحدَه سينما */
export const suggestCatOf = (tag: "cinema" | "release" | "starts"): SuggestCat => (tag === "cinema" ? "cinema" : "taste");
