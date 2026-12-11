import { handle, limited, requireUser } from "@/lib/v1";
import { ok } from "@/core/contracts/result";
import { getLocale } from "@/lib/locale";
import { getActivityFeed, parseKind } from "@/lib/activityFeedCore";
import type { FeedPayload } from "@/core/activityFeed";

/**
 * `GET /api/v1/me/activity-feed?kind=rate|review|list&before=` — «النشاط» سجلّاً زمنيّاً (🆕 T937): تقييماتُك ومراجعاتُك
 * وإضافاتُك إلى القوائم صفحةً بعد صفحة. `kind` زرُّ النوع المختار (غيابُه = الكل)، و`before` هو `next` الصفحةِ السابقة.
 */
export async function GET(req: Request) {
  return handle<FeedPayload>(async () => {
    const auth = await requireUser();
    if (!auth.ok) return auth;
    const lim = limited(`v1:activity-feed:${auth.user.id}`, 60, 60_000);
    if (lim) return lim;
    const sp = new URL(req.url).searchParams;
    return ok(await getActivityFeed(await getLocale(), parseKind(sp.get("kind")), sp.get("before")));
  });
}
