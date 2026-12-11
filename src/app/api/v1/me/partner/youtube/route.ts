import type { NextRequest } from "next/server";
import { handle, limited, requireUser, fail } from "@/lib/v1";
import { ok } from "@/core/contracts/result";
import { applyPartnerYoutube } from "@/lib/partnerYoutube";

/**
 * `POST /api/v1/me/partner/youtube` — **التقديمُ إلى Loopz Partners بقناة يوتيوب** (🆕 T921، أحمد ١١ ديسمبر «٢ب»).
 * الجسمُ `{ channel, terms: true }`، والردُّ `{ code }`: الرمزُ الذي يضعه العضوُ في وصف قناته. الفعلُ فعلُ الويب نفسُه
 * (`applyPartnerYoutube`)، والحكمُ في `apply_partner_youtube` (الهجرة ٣٢٤). رابطٌ ليس لقناةٍ ⇒ `invalid_input` على `channel`،
 * فيقول التطبيقُ جملتَه.
 */
export async function POST(req: NextRequest) {
  return handle(async () => {
    const auth = await requireUser();
    if (!auth.ok) return auth;
    const lim = limited(`v1:partner-yt:${auth.user.id}`, 5, 60_000);
    if (lim) return lim;
    let body: { channel?: unknown; terms?: unknown };
    try {
      body = (await req.json()) as typeof body;
    } catch {
      return fail("invalid_input");
    }
    if (!body || typeof body !== "object") return fail("invalid_input");
    if (body.terms !== true) return fail("invalid_input", { field: "terms" });
    const r = await applyPartnerYoutube(typeof body.channel === "string" ? body.channel : "");
    if (!r.ok) {
      if (r.error === "invalid_channel") return fail("invalid_input", { field: "channel" });
      if (r.error === "already_partner") return fail("forbidden");
      return fail("internal", { message_key: "apiPartnerSubmit" });
    }
    return ok({ code: r.code }, []);
  });
}
