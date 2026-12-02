import type { NextRequest } from "next/server";
import { feedBackdropOf } from "@/lib/feedBackdrop";
import { handle, limited, fail } from "@/lib/v1";
import { ok } from "@/core/contracts/result";

/**
 * `GET /api/v1/feed-backdrop?m=tv&id=123` — **خلفيّةُ لافتة العمل حين وصلت البطاقةُ بلاها** (🆕 T716). البطاقةُ في المجتمع تسأل
 * مرّةً واحدة إن جاء رأيٌ بلا خلفيّة (أوّلُ ظهورٍ تجاوز مهلةَ الخطّ — مراجعاتُ الشخصيّات خاصّةً)، فتظهر صورتُه بعد لحظة بدل
 * فتحٍ تالٍ. **مفتوحٌ للضيف** كالخطّ؛ الحدُّ بالعنوان. والجوابُ مسارُ صورةٍ عامّةٍ من TMDB لا يخصّ قارئاً، ولا يُخبَّأ في الجهاز — «لا صورة بعد» قد يتبدّل بعد لحظة.
 */
export async function GET(req: NextRequest) {
  return handle(
    async () => {
      const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";
      const lim = limited(`v1:feed-backdrop:${ip}`, 60, 60_000);
      if (lim) return lim;
      const m = req.nextUrl.searchParams.get("m");
      const id = Number(req.nextUrl.searchParams.get("id"));
      if ((m !== "tv" && m !== "movie") || !Number.isInteger(id) || id <= 0) return fail("invalid_input");
      const path = await feedBackdropOf(m, id);
      /* «لا صورة بعد» لا يُخبَّأ: قد تصل بعد لحظة (المهلةُ فاتت والجلبُ يُكمل) — والصورةُ الواصلةُ تُخبَّأ ساعة (المراجعة) */
      return ok({ path });
    },
    { cacheControl: "private, no-store" },
  );
}
