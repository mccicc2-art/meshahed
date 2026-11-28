import { I18nManager } from "react-native";
import { firstStrongRtl } from "./ui";

/**
 * 🆕 T627 — **جهةُ الاسم من حرفه لا من لغة الجهاز** (أحمد ٢٩ نوفمبر: «بادج جولد وبلس يكون يمين إذا الاسم بالإنجلش ويسار إذا الاسم
 * بالعربي — مو مهمّ لغة الجهاز، الأهمّ لغة الاسم»، ثمّ «أ: القاعدة في كلّ مكان»). أوّلُ حرفٍ قويٍّ يقرّر بالقاعدة نفسِها التي يكتب بها
 * `Text autoDir` الاسمَ (`firstStrongRtl` — لا نسخةَ ثانيةَ بقواعدَ أخرى: مراجعتا الآيفون وأندرويد)، واسمٌ بلا حرفٍ يتبع لغةَ الجهاز.
 */
export function nameIsRtl(name: string | null | undefined): boolean {
  return firstStrongRtl(name ?? "") ?? I18nManager.isRTL;
}
