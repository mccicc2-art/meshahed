import type { NextRequest } from "next/server";
import { titleImages } from "@/lib/tmdb";
import { getLocale } from "@/lib/locale";
import { handle, positiveInt, limited, fail } from "@/lib/v1";
import { getUserId } from "@/lib/data";
import { ok } from "@/core/contracts/result";
import type { ArtPayload } from "@/core/contracts/title";

/** حدُّ ما يُعرض من خلفيّات العمل في منتقي صور الرأي — الأوائلُ بترتيب `titleImages` (لغتي ثمّ الإنجليزية ثمّ بلا نصّ) */
const MAX = 24;

/**
 * 🆕 T784 — `GET /api/v1/art/{kind}/{id}` — **صورُ العمل لمنتقي صور الرأي** (أحمد «١ أ»: صورُ العمل والحلقات وحدها).
 * خلفيّاتُ العمل من `titleImages` (مخبّأةٌ كغيرها)، والحلقاتُ يجلبها التطبيقُ من موسمها كما يفعل في تبويب الحلقات —
 * فلا نداءَ لكلِّ موسمٍ هنا. **مساراتٌ لا روابط**: القارئُ يبني العنوانَ من قالبه (D-362).
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ kind: string; id: string }> }) {
  return handle<ArtPayload>(
    async () => {
      const { kind, id } = await ctx.params;
      const tmdbId = positiveInt(id);
      if (!tmdbId || (kind !== "tv" && kind !== "movie")) return fail("invalid_input");
      const uid = await getUserId();
      const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";
      const lim = limited(`v1:art:${uid ?? ip}`, 30, 60_000);
      if (lim) return lim;
      const locale = await getLocale();
      const { backdrops } = await titleImages(kind, tmdbId, locale === "en" ? "en" : "ar");
      return ok({ backdrops: backdrops.slice(0, MAX).map((b) => b.file_path).filter((p): p is string => !!p) });
    },
    { cacheControl: "private, max-age=600" },
  );
}
