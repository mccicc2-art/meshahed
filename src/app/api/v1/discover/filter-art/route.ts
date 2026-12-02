import type { NextRequest } from "next/server";
import { catalogFilterArt, withOwnGenres, type ArtMedia } from "@/lib/filterArt";
import { getFollows, getMyAnimeFlags } from "@/lib/data";
import { handle, limited } from "@/lib/v1";
import { routeName } from "@/lib/reqTrace";
import { ok } from "@/core/contracts/result";
import type { FilterArtPayload } from "@/core/contracts/discover";

/**
 * 🆕 T722 — `GET /api/v1/discover/filter-art?tab=shows|movies|anime` — صورُ دوائر ورقة «التصفية» (`FilterArtPayload`).
 * الأشهرُ مخبَّأٌ في نداءات الصفّ؛ وصورُ التصنيف من مكتبة صاحب الجلسة إن وُجد — **فالردُّ خاصّ** (لا يُخبّأ في الشبكة).
 * مكتبةٌ تعذّرت قراءتُها لا تُسقط الصور: تبقى صورُ الأشهر.
 */
export async function GET(req: NextRequest) {
  return handle(
    async () => {
      routeName("discover/filter-art");
      const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";
      const lim = limited(`v1:discover:filter-art:${ip}`, 30, 60_000);
      if (lim) return lim;
      const tab = req.nextUrl.searchParams.get("tab");
      const media: ArtMedia = tab === "movies" ? "movie" : tab === "anime" ? "anime" : "tv";
      const [art, follows, animeFlags] = await Promise.all([
        catalogFilterArt(media),
        getFollows().catch(() => []),
        media === "anime" ? getMyAnimeFlags().catch(() => new Map<string, boolean | null>()) : Promise.resolve(null),
      ]);
      /* الأنمي: أعمالُك الأنمي وحدَها — مسلسلُ دراما تتابعه لا يصير صورةَ «دراما» الأنمي (مراجعةُ الوكيل) */
      const own = animeFlags ? follows.filter((f) => animeFlags.get(`${f.media_type}-${f.tmdb_id}`) === true) : follows;
      const payload: FilterArtPayload = withOwnGenres(art, media, own);
      return ok(payload);
    },
    { cacheControl: "private, max-age=3600" },
  );
}
