import { handle, limited, requireUser, fail } from "@/lib/v1";
import { ok } from "@/core/contracts/result";
import { createClient } from "@/lib/supabase/server";

/**
 * `POST /api/v1/me/partner/leave` — 🆕 T853 (أحمد ٨ ديسمبر «١ب ٢أ نفذ»): **إنهاءُ الشراكة بيد صاحبها**.
 * الحارسُ والفعلُ في جسم `leave_partner` (الهجرة ٣١٤): يختم `ended_at`، يعيد حسابَ الخطّة فيسقط بلس المجّانيّ، ويُبقي الرصيدَ
 * والتحويلات. `done: false` ⇐ لم يكن شريكاً قائماً (نقرةٌ ثانية، أو انتهت من قبل) — لا خطأ.
 */
export async function POST() {
  return handle(async () => {
    const auth = await requireUser();
    if (!auth.ok) return auth;
    const lim = limited(`v1:partner-leave:${auth.user.id}`, 5, 60_000);
    if (lim) return lim;
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("leave_partner");
    if (error) return fail("upstream");
    return ok({ done: data === true });
  });
}
