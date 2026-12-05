import type { NextRequest } from "next/server";
import { titleImages } from "@/lib/tmdb";
import { getLocale } from "@/lib/locale";
import { handle, positiveInt, limited, fail } from "@/lib/v1";
import { getUserId } from "@/lib/data";
import { ok } from "@/core/contracts/result";
import type { ArtPayload } from "@/core/contracts/title";

/**
 * 🆕 T788 — **صورُ حلقةٍ واحدة** (أحمد: «إذا بحط صوره في مراجعه حلقة فقط يظهر لي صور من تلك الحلقة»): `stills` من
 * `/tv/{id}/season/{s}/episode/{e}/images`. نداءٌ مباشرٌ مخبّأٌ يوماً لا عبر `lib/tmdb` — ذاك الملفُّ محجوزٌ لمهمّة T787 في السجلّ
 * ويُنقل إليه حين تُرفع. الصورُ بلا لغة: لقطاتٌ من الحلقة لا ملصقات.
 */
async function episodeStills(tvId: number, s: number, e: number): Promise<string[]> {
  const key = process.env.TMDB_API_KEY;
  if (!key) return [];
  try {
    const url = new URL(`https://api.themoviedb.org/3/tv/${tvId}/season/${s}/episode/${e}/images`);
    url.searchParams.set("api_key", key);
    /* أربعُ ثوانٍ حدٌّ: لوحةُ الصور تنتظر هذا الردّ، وTMDB البطيءُ لا يُعلّق الطلب (مراجعةُ T788) */
    const r = await fetch(url, { next: { revalidate: 86_400 }, signal: AbortSignal.timeout(4000) });
    if (!r.ok) return [];
    const j = (await r.json()) as { stills?: { file_path?: string | null; vote_count?: number }[] };
    return (j.stills ?? [])
      .filter((x) => !!x.file_path)
      .sort((a, b) => (b.vote_count ?? 0) - (a.vote_count ?? 0))
      .map((x) => x.file_path as string);
  } catch {
    return [];
  }
}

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
      /* 🆕 T788 — `?s=&e=`: رأيُ حلقةٍ يرى صورَ حلقته وحدها */
      const s = Number(req.nextUrl.searchParams.get("s"));
      const e = Number(req.nextUrl.searchParams.get("e"));
      if (kind === "tv" && Number.isInteger(s) && s >= 0 && Number.isInteger(e) && e > 0)
        return ok({ backdrops: (await episodeStills(tmdbId, s, e)).slice(0, MAX) });
      const locale = await getLocale();
      const { backdrops } = await titleImages(kind, tmdbId, locale === "en" ? "en" : "ar");
      return ok({ backdrops: backdrops.slice(0, MAX).map((b) => b.file_path).filter((p): p is string => !!p) });
    },
    { cacheControl: "private, max-age=600" },
  );
}
