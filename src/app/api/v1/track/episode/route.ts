import { toggleEpisode } from "@/lib/actions";
import { trackRoute } from "@/lib/v1track";
import type { ToggleEpisodeBody } from "@/core/contracts/track";

/** `POST /api/v1/track/episode` — نفسُ `toggleEpisode` بلا وسمِ العمل (تفاؤليّ).
    T903 — ورفعُ العلامة يُبطل المكتبةَ كوضعها: كان لا يُعلنها فيبقى العدُّ والرفُّ فيها قديمَين */
export const POST = trackRoute<ToggleEpisodeBody>(toggleEpisode, () => ["home", "me:stats", "me:library"]);
