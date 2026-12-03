import type { NextRequest } from "next/server";
import { FILTER_ART } from "@/core/filterArtFixed";
import { handle } from "@/lib/v1";
import { routeName } from "@/lib/reqTrace";
import { ok } from "@/core/contracts/result";
import type { FilterArtPayload } from "@/core/contracts/discover";

/**
 * 🆕 T722 — `GET /api/v1/discover/filter-art?tab=shows|movies|anime` — صورُ دوائر ورقة «التصفية» (`FilterArtPayload`).
 * 🆕 T731 — **ثابتةٌ للجميع** (`core/filterArtFixed`، أحمد ٣ ديسمبر «أ»): لا مكتبةَ تُقرأ ولا TMDB يُسأل. التطبيقُ الجديدُ يقرؤها
 * من حزمته ولا ينادي هنا؛ المسارُ باقٍ لنسخ التطبيق الأقدم، وردُّه عامٌّ يُخبَّأ في الشبكة يوماً.
 */
export async function GET(req: NextRequest) {
  return handle(
    async () => {
      routeName("discover/filter-art");
      const tab = req.nextUrl.searchParams.get("tab");
      const payload: FilterArtPayload = FILTER_ART[tab === "movies" ? "movies" : tab === "anime" ? "anime" : "shows"];
      return ok(payload);
    },
    { cacheControl: "public, max-age=3600, s-maxage=86400" },
  );
}
