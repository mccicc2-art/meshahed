import type { NextRequest } from "next/server";
import { getUserId } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { castPicks } from "@/lib/tmdb";
import { readRatingExtras } from "@/lib/ratingExtras";
import { handle, limited, fail, positiveInt } from "@/lib/v1";
import { ok } from "@/core/contracts/result";
import { isFeeling, cleanPlatform, type RateExtrasPayload } from "@/core/ratingExtras";

/**
 * 🆕 T914 — `GET /api/v1/title/{kind}/{id}/rate-extras?s=&e=` — **ما تحتاجه ورقةُ التقييم الكبيرة في طلبٍ واحد** حين تُفتح:
 * الطاقمُ لصفّ «شخصيّتك المفضّلة» (`castPicks` — مخبّأٌ عند TMDB)، وما اخترتُه من قبل (شعوري · شخصيّتي · وقتُ مشاهدتي ومنصّتُها).
 * لا يُطلب إلّا عند فتح الورقة — لا يثقل صفحةَ العمل ولا الحلقة. `private`: فيه اختياراتي.
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ kind: string; id: string }> }) {
  return handle(
    async () => {
      const { kind, id } = await ctx.params;
      const tmdbId = positiveInt(id);
      if (!tmdbId || (kind !== "tv" && kind !== "movie")) return fail("invalid_input");
      const sp = req.nextUrl.searchParams;
      const s = sp.get("s");
      const e = sp.get("e");
      const ep = kind === "tv" && s != null && e != null && Number.isInteger(Number(s)) && Number(s) >= 0 && Number.isInteger(Number(e)) && Number(e) >= 1 ? { s: Number(s), e: Number(e) } : undefined;
      const uid = await getUserId();
      if (!uid) return fail("unauthenticated");
      const lim = limited(`v1:rate-extras:${uid}`, 60, 60_000);
      if (lim) return lim;
      const supabase = await createClient();
      const target = ep ? ({ kind: "episode", show: tmdbId, season: ep.s, episode: ep.e } as const) : ({ kind: "title", tmdbId, mediaType: kind } as const);
      const [cast, m] = await Promise.all([castPicks(kind, tmdbId, ep), readRatingExtras(supabase, uid, target).catch(() => null)]);
      const body: RateExtrasPayload = {
        cast,
        mine: {
          feeling: isFeeling(m?.feeling) ? m.feeling : null,
          fav: m?.fav_person_id ? { person_id: m.fav_person_id, character: m.fav_character } : null,
          watched_at: m?.watched_at ?? null,
          platform: cleanPlatform(m?.platform),
          source: m?.source ?? null,
          /* 🆕 T951 — قلبُ الحلقة (للحلقة وحدَها؛ قبل الهجرة ٣٣٠ يغيب) */
          ...(ep && typeof m?.liked === "boolean" ? { liked: m.liked } : {}),
        },
      };
      return ok(body);
    },
    { cacheControl: "private, no-store" },
  );
}
