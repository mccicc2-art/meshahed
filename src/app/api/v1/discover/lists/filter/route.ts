import type { NextRequest } from "next/server";
import { getLocale } from "@/lib/locale";
import { handle, requireUser, limited } from "@/lib/v1";
import { routeName } from "@/lib/reqTrace";
import { ok } from "@/core/contracts/result";
import { parseListsFilter } from "@/core/contracts/discover";
import { filterLists } from "@/lib/listsFilter";

/**
 * 🆕 T934 — `GET /api/v1/discover/lists/filter?type=&ctx=&g=&src=&has=&prog=&size=&sort=` — نتائجُ ورقة «تصفية القوائم».
 * بحسابٍ وحده: «ما حفظته» و«تقدّمك» و«من تتابعهم» حالُ صاحب الطلب. والحدُّ أضيقُ من باب القوائم: الطلبُ أثقل (أعمالُ القوائم).
 */
export async function GET(req: NextRequest) {
  return handle(async () => {
    routeName("discover/lists/filter");
    const auth = await requireUser();
    if (!auth.ok) return auth;
    const lim = limited(`v1:discover:lists-filter:${auth.user.id}`, 20, 60_000);
    if (lim) return lim;
    const q = parseListsFilter((k) => req.nextUrl.searchParams.get(k));
    return ok(await filterLists(await getLocale(), q));
  });
}
