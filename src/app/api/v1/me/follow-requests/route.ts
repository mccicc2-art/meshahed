import type { NextRequest } from "next/server";
import { acceptFollowRequest, rejectFollowRequest } from "@/lib/actions";
import { getIncomingFollowRequests } from "@/lib/data";
import type { FriendsPayload } from "@/core/contracts/library";
import { fail, handle, requireUser } from "@/lib/v1";
import { ok } from "@/core/contracts/result";
import { parseFollowRequestBody } from "@/core/contracts/messages";

/**
 * `POST /api/v1/me/follow-requests` — قبولُ طلب متابعةٍ واردٍ أو رفضُه (🆕 Phase 11-N · N2-fix).
 * **بلاغُ أحمد ٢٩ سبتمبر**: «جاني طلب إضافة لأني مقفل.. الإشعار وصل بس يدخلني عالحساب ليش ما يخليني أقبل؟». الفعلان قائمان في
 * `actions.ts` (`accept_follow_request` · حذفُ صفِّ الطلب) ولم يكن لهما بابٌ في أيِّ واجهة — لا الويب ولا التطبيق.
 */
export async function POST(req: NextRequest) {
  return handle(async () => {
    const auth = await requireUser();
    if (!auth.ok) return auth;
    const b = parseFollowRequestBody(await req.json().catch(() => null));
    if (!b) return fail("invalid_input");
    if (b.accept) await acceptFollowRequest(b.person_id);
    else await rejectFollowRequest(b.person_id);
    return ok({ done: true as const }, ["home", "people", "me:friends", "me:follow-requests"]);
  });
}

/**
 * 🆕 T631 — `GET /api/v1/me/follow-requests` — **الطلباتُ الواردةُ القائمة بأصحابها** (أحمد ٢٩ نوفمبر، س٨٢: صفحةُ المتابعين بثلاثة
 * تبويبات «يتابعونني · أتابعهم · الطلبات» — «طلبات المتابعة فائدتها للي حسابه برايفت»). `/me/signals` يعطي المعرّفاتِ وحدها
 * (`pending_requests`)؛ هذا يعطي الأشخاصَ بشكل صفّ القائمتين نفسِه (`FriendsPayload`) — الأحدثُ أوّلاً وخمسون على الأكثر.
 */
export async function GET() {
  return handle<FriendsPayload>(async () => {
    const auth = await requireUser();
    if (!auth.ok) return auth;
    const people = await getIncomingFollowRequests();
    return ok({ people });
  });
}
