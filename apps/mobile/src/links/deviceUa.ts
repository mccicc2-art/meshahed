import { Platform } from "react-native";

/**
 * ====== 🆕 T919 — هويّةُ متصفّح التطبيق أمام موقعٍ خلف Cloudflare ======
 *
 * درسُ Serializd (T879 ثمّ T883): فحصُ Cloudflare يقارن ما يقوله المتصفّحُ عن نفسه بما يراه منه. «كروم ويندوز» من متصفّحٍ هو أندرويد
 * في الحقيقة تناقضٌ يدير الفحصَ بلا نهاية، ومتصفّحُ آيفون بلا كلمة «Safari» في تعريفه يُشكّ فيه كذلك.
 * - **أندرويد**: `undefined` ⇐ متصفّحُ الجهاز يعرّف نفسه كما هو (لا تنكّر).
 * - **آيفون**: تعريفُ سفاري الجوّال بإصدار iOS الذي في الجهاز نفسِه — مطابقٌ للجهاز لا مزيَّف.
 * يُستعمل لكلِّ صفحةٍ في متصفّح التطبيق خلف Cloudflare (Serializd · كرانشي رول). المنصّاتُ الأخرى باقيةٌ على تعريف المكتب
 * (`DESKTOP_UA`) لأنّ مواقعها تحوّل الجوّالَ إلى «حمّل التطبيق».
 */
export const DEVICE_UA: string | undefined = (() => {
  if (Platform.OS !== "ios") return undefined;
  const v = String(Platform.Version || "18.0").split(".");
  const os = [v[0] || "18", v[1] || "0", v[2]].filter(Boolean).join("_");
  return `Mozilla/5.0 (iPhone; CPU iPhone OS ${os} like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/${v[0] || "18"}.${v[1] || "0"} Mobile/15E148 Safari/604.1`;
})();
