import { forgetWatchPosition } from "@/lib/actions";
import { trackRoute } from "@/lib/v1track";
import { titleTag } from "@/core/contracts/tags";
import type { ForgetPositionBody } from "@/core/contracts/track";

/**
 * 🆕 T822 — `POST /api/v1/track/forget-position` — «انسَ موضع التوقف» من قائمة الضغط المطوّل: يمسح موضعَ الفيلم، أو موضعَ
 * حلقةٍ بعينها. نفسُ `forgetWatchPosition`، والوسومُ تطابق `revalidatePath` فيه: الرئيسيّةُ وصفحةُ العمل.
 */
export const POST = trackRoute<ForgetPositionBody>(
  (b) => forgetWatchPosition(b.mediaType, b.tmdbId, b.season ?? null, b.episode ?? null),
  (b) => ["home", titleTag(b.mediaType === "movie" ? "movie" : "tv", b.tmdbId)],
);
