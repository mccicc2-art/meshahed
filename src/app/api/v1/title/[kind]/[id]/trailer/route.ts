import type { NextRequest } from "next/server";
import { getTrailer } from "@/lib/tmdb";
import { handle, limited, fail, positiveInt } from "@/lib/v1";
import { ok } from "@/core/contracts/result";
import type { TitleTrailerPayload } from "@/core/contracts/title";

/**
 * 🆕 المهمّة ٦٧٤ (فحصُ السلاسة، ١ ديسمبر) — `GET /api/v1/title/{kind}/{id}/trailer` — **مقطعُ العمل وحدَه**.
 *
 * ردُّ العمل (`../route.ts`) لم يعد ينتظر المقطعَ مع `?late=1`: كان ~٥٥٠ms من ~٥٨٠ في الخادم على آيفون. حين لا يجهز في مهلته
 * يقول `trailer_late`، والتطبيقُ يطلبه من هنا وحدَه — لا من «الإضافات»، كي لا ينتقل الانتظارُ إليها فيتأخّر سطرُ التقييمات و«أين
 * أشاهده» (مراجعةُ الوكيل الثاني). عامٌّ بلا حالتي ⇒ لا ينتظر رمزاً، وكاشُه دافئٌ غالباً: ردُّ العمل بدأ جلبَه وأبقاه (`after`).
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ kind: string; id: string }> }) {
  return handle(
    async () => {
      const { kind, id } = await ctx.params;
      const tmdbId = positiveInt(id);
      if (!tmdbId || (kind !== "tv" && kind !== "movie")) return fail("invalid_input");
      const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";
      const lim = limited(`v1:title:trailer:${ip}`, 120, 60_000);
      if (lim) return lim;
      const t = await getTrailer(kind, tmdbId).catch(() => null);
      const payload: TitleTrailerPayload = { trailer_key: t?.key ?? null };
      return ok(payload);
    },
    /* العملُ عامٌّ ومقطعُه ثابتٌ ساعات — لا شيءَ شخصيٌّ فيه */
    { cacheControl: "public, max-age=3600" },
  );
}
