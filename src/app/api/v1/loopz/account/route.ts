import type { NextRequest } from "next/server";
import { getUser } from "@/lib/data";
import { getT } from "@/lib/locale";
import { buildLoopzAccount } from "@/lib/loopzAccount";
import { handle, limited } from "@/lib/v1";
import { ok } from "@/core/contracts/result";

/**
 * 🆕 T690 — `GET /api/v1/loopz/account` — صفحةُ حساب لوبز: قصصُ «الأحدث» و«قادم في التقويم» والأخبارُ بحالتك منها
 * (`lib/loopzAccount`). يقرؤه الزائرُ أيضاً (الأخبارُ عامّة)؛ والمكتبةُ لمن سجّل وحدَه.
 */
export async function GET(req: NextRequest) {
  return handle(async () => {
    const user = await getUser();
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";
    const lim = limited(`v1:loopz-account:${user?.id ?? ip}`, 30, 60_000);
    if (lim) return lim;
    const { locale, t } = await getT();
    return ok(await buildLoopzAccount({ locale, t }));
  }, { cacheControl: "private, no-store" });
}
