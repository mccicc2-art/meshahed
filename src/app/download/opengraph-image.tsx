import { getCardJpeg } from "@/lib/getCard";

/**
 * 🆕 T889 — صورةُ معاينة `/download` — البطاقةُ نفسُها التي يرسمها `/get` (`lib/getCard.tsx`)، لا نسخةٌ ثانية. والقيمُ هنا حرفيّةٌ لا مستوردة: Next يقرؤها من الملف نفسِه.
 * المسارُ يحوي `opengraph-image` فيمرّ من حارس الزائر في الوسيط (`guestOpen`) بلا سطرٍ جديد.
 * الصورةُ ثابتةٌ تُرسم مرّةً عند البناء — لا كلفةَ لكلّ طلب.
 */
export const alt = "Loopz — كل ما تشاهده في مكان واحد";
export const size = { width: 1200, height: 630 };
export const contentType = "image/jpeg";

export default function Image() {
  return getCardJpeg();
}
