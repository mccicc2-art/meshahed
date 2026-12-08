import type { NextRequest } from "next/server";
import { handle, requireUser, limited, fail } from "@/lib/v1";
import { ok } from "@/core/contracts/result";
import { resolveImportItems } from "@/lib/actions";
import { getSeason, getTv } from "@/lib/tmdb";
import { CR_MAP_EPS, mapCrEpisodes, type CrMapEp, type CrMapState, type TmdbSeasonEps } from "@/core/crunchyroll";

/**
 * 🆕 `POST /api/v1/me/links/crunchyroll/map` — **حلقاتُ كرانشي رول ⇐ مواسمُ TMDB** (المهمّة ٨٥٦).
 *
 * مواسمُ كرانشي رول ليست مواسمَ TMDB («الموسم ٢٨ وانو» عنده هو ٢١ هناك)، فالتطبيقُ يرسل لكلِّ مسلسلٍ اسمَه وسنتَه وحلقاتِه برقمها
 * المطلق ويوم عرضها، وهنا: يُعرف المسلسلُ بالاسم (فعلُ الاستيراد نفسُه `resolveImportItems`)، ثمّ تُقرأ مواسمُه من TMDB (مخبّأة)،
 * ويُحكم لكلِّ حلقة (`core/crunchyroll.ts` — `mapCrEpisodes`): موسمُها ورقمُها وهل اتّفق الرقمُ والتاريخ. لا يُكتب شيء.
 * ⚖️ لا شيءَ من حساب كرانشي رول يصل هنا: أسماءٌ وأرقامٌ وتواريخ.
 */
export const maxDuration = 60;
/** مسلسلاتٌ في النداء — والحلقاتُ لكلٍّ `CR_MAP_EPS` */
const SHOWS_MAX = 10;
/** مواسمُ تُقرأ للعمل الواحد — ون بيس اثنان وعشرون */
const SEASONS_MAX = 40;
/** مواسمُ تُطلب معاً من TMDB */
const SEASON_POOL = 6;

type Body = { shows?: { seriesId?: unknown; name?: unknown; year?: unknown; eps?: unknown }[] };

export async function POST(req: NextRequest) {
  return handle(async () => {
    const auth = await requireUser();
    if (!auth.ok) return auth;
    const lim = limited(`v1:crunchyroll-map:${auth.user.id}`, 12, 60_000);
    if (lim) return lim;
    let body: Body;
    try {
      body = (await req.json()) as Body;
    } catch {
      return fail("invalid_input");
    }
    if (!body || !Array.isArray(body.shows)) return fail("invalid_input", { field: "shows" });
    /* مسلسلٌ لا يصحّ يبقى في مكانه (`null` بلا طلب) — العميلُ يقرن النتائجَ بمواضعها، وسقوطُه كان سيُزيح ما بعده إلى عملٍ آخر */
    const shows = body.shows.slice(0, SHOWS_MAX).map((s) => {
      const name = typeof s?.name === "string" ? s.name.trim().slice(0, 200) : "";
      const seriesId = typeof s?.seriesId === "string" ? s.seriesId.slice(0, 64) : "";
      if (!name || !seriesId) return null;
      const year = typeof s.year === "number" && Number.isInteger(s.year) && s.year > 1870 && s.year < 2200 ? s.year : undefined;
      const eps: CrMapEp[] = (Array.isArray(s.eps) ? s.eps : []).slice(0, CR_MAP_EPS).flatMap((e) => {
        const o = e as Record<string, unknown>;
        const id = typeof o?.id === "string" ? o.id.slice(0, 64) : "";
        if (!id) return [];
        const abs = typeof o.abs === "number" && Number.isFinite(o.abs) && o.abs > 0 && o.abs < 100_000 ? Math.trunc(o.abs) : null;
        const air = typeof o.air === "string" && /^\d{4}-\d{2}-\d{2}$/.test(o.air) ? o.air : null;
        return [{ id, abs, air }];
      });
      return { seriesId, name, year, eps };
    });
    const asked = shows.flatMap((s, i) => (s ? [{ s, i }] : []));
    const results: CrMapState[] = shows.map(() => null);
    if (!asked.length) return ok({ results }, []);
    const found = await resolveImportItems(asked.map(({ s }) => ({ kind: "name-tv" as const, name: s.name, ...(s.year ? { year: s.year } : {}) })));
    /* مسلسلٌ بعد مسلسل، ومواسمُه ستّةً ستّة — نداءٌ واحدٌ لا يطلق مئاتِ الطلبات على TMDB معاً (مراجعةٌ مستقلّة). وموسمٌ تعذّر يجعل
       المسلسلَ كلَّه «تعذّر» لا «طوبق بلا هذا الموسم»: غيابُه يزيح ترتيبَ الحلقات فتخطئ المطابقة */
    for (let n = 0; n < asked.length; n++) {
      const { s, i } = asked[n];
      const r = found[n];
      if (!r || r.mediaType !== "tv") continue;
      try {
        const tv = await getTv(r.tmdbId);
        const numbers = (tv.seasons ?? []).map((x) => x.season_number).filter((k) => k >= 1).slice(0, SEASONS_MAX);
        const seasons: TmdbSeasonEps[] = [];
        for (let k = 0; k < numbers.length; k += SEASON_POOL) {
          const part = await Promise.all(
            numbers.slice(k, k + SEASON_POOL).map(async (num) => {
              const se = await getSeason(r.tmdbId, num);
              return { n: num, eps: (se.episodes ?? []).map((e) => ({ e: e.episode_number, air: e.air_date ? e.air_date.slice(0, 10) : null })) };
            }),
          );
          seasons.push(...part);
        }
        results[i] = { seriesId: s.seriesId, tmdbId: r.tmdbId, title: r.title, eps: mapCrEpisodes(seasons, s.eps) };
      } catch {
        results[i] = "error";
      }
    }
    return ok({ results }, []);
  });
}
