import { ImageResponse } from "next/og";
import sharp from "sharp";
import { getCardElement } from "@/lib/getCard";

/**
 * 🆕 T888 — صورةُ معاينة رابط التنزيل `/get` (التصميمُ والسببُ في `lib/getCard.tsx`).
 * المسارُ يحوي `opengraph-image` فيمرّ من حارس الزائر في الوسيط (`guestOpen`) بلا سطرٍ جديد.
 *
 * 🔑 **JPEG لا PNG**: اثنا عشر ملصقاً صوريّاً تجعل الـPNG ~٨٢٠ ك.ب، **وواتساب لا يعرض صورةَ معاينةٍ بهذا الحجم** — بطاقاتُنا
 * الأخرى رسومٌ مسطّحةٌ صغيرةٌ بطبعها. `sharp` هو ما يستعمله Next نفسُه للصور (صار تبعيّةً صريحةً بالإصدار ذاتِه في القفل).
 * والصورةُ ثابتةٌ تُرسم مرّةً عند البناء — لا كلفةَ لكلّ طلب.
 */
export const alt = "Loopz — كل ما تشاهده في مكان واحد";
export const size = { width: 1200, height: 630 };
export const contentType = "image/jpeg";

export default async function Image() {
  const png = Buffer.from(await new ImageResponse(await getCardElement(), { ...size }).arrayBuffer());
  const jpeg = await sharp(png).jpeg({ quality: 85, mozjpeg: true }).toBuffer();
  return new Response(new Uint8Array(jpeg), { headers: { "content-type": contentType } });
}
