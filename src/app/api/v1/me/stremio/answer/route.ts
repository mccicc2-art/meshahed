import { answerWatchSignal } from "@/lib/actions";
import { trackRoute } from "@/lib/v1track";
import type { StremioAnswerBody } from "@/core/contracts/stremio";

/**
 * `POST /api/v1/me/stremio/answer` `{id, watched}` — ✓ / ✕ على إشارة Stremio (`answerWatchSignal`).
 * الوسومُ تطابق `revalidatePath` في الفعل: ✓ يمسّ الرئيسيّةَ والمكتبةَ والإحصاء، والإشاراتُ نفسُها تتغيّر في الحالين.
 * 🆕 T842 — و✓ يعلن `me:titles`: الجسمُ يحمل رقمَ الإشارة لا العمل، وصفحةُ ذلك العمل في التطبيق كانت تبقى «لم تُشاهَد» حتى تشيخ.
 */
export const POST = trackRoute<StremioAnswerBody>(answerWatchSignal, (b) =>
  b.watched === true ? ["me:stremio", "home", "me:library", "me:stats", "me:titles"] : ["me:stremio"],
);
