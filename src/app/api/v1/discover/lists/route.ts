import { getLocale } from "@/lib/locale";
import { handle, requireUser, limited } from "@/lib/v1";
import { routeName } from "@/lib/reqTrace";
import { ok } from "@/core/contracts/result";
import { discoverListsData } from "@/lib/discoverListsCore";

/**
 * `GET /api/v1/discover/lists` — تبويبُ «القوائم» في «اكتشف» كلُّه في ردٍّ واحد (Phase 11-C · C3 · D-955).
 * ⚖️ T934 — البناءُ في `discoverListsData` (يقرؤه بابُ التصفية أيضاً)؛ وما بقي هنا البابُ وحارسُه.
 */
export async function GET() {
  return handle(async () => {
    routeName("discover/lists");
    const auth = await requireUser();
    if (!auth.ok) return auth;
    const lim = limited(`v1:discover:lists:${auth.user.id}`, 20, 60_000);
    if (lim) return lim;
    const { payload } = await discoverListsData(await getLocale());
    return ok(payload);
  });
}
