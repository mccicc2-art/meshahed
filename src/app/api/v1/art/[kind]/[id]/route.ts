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

/** حلقاتُ الموسم بأرقامها — لقطاتُ كلٍّ منها تُطلب بعدها معاً */
async function seasonEpisodes(tvId: number, s: number): Promise<number[]> {
  const key = process.env.TMDB_API_KEY;
  if (!key) return [];
  try {
    const url = new URL(`https://api.themoviedb.org/3/tv/${tvId}/season/${s}`);
    url.searchParams.set("api_key", key);
    const r = await fetch(url, { next: { revalidate: 86_400 }, signal: AbortSignal.timeout(4000) });
    if (!r.ok) return [];
    const j = (await r.json()) as { episodes?: { episode_number?: number; air_date?: string | null }[] };
    const today = new Date().toISOString().slice(0, 10);
    /* ما بُثّ وحدَه: الحلقةُ القادمة لا لقطاتَ لها بعد */
    return (j.episodes ?? [])
      .filter((x) => typeof x.episode_number === "number" && !!x.air_date && x.air_date <= today)
      .map((x) => x.episode_number as number);
  } catch {
    return [];
  }
}

/** حدُّ ما يُعرض من خلفيّات العمل الصافية في منتقي صور الرأي */
const MAX = 24;
/** لقطاتُ الحلقة الواحدة في صورِ الموسم، وسقفُ حلقاته — الموسمُ الطويلُ لا يصير مئاتِ صورةٍ في لوحةٍ واحدة (ولا في ذاكرة جوالٍ متواضع) */
const PER_EPISODE = 4;
const MAX_EPISODES = 30;
/** طلباتُ لقطات الحلقات عشراً عشراً — ثلاثون معاً تتجاوز حدَّ TMDB في الثانية فتسقط حلقاتٌ بلا أثر (مراجعةُ T790) */
const BATCH = 10;

/** عددٌ صحيحٌ غيرُ سالبٍ حرفاً، أو `null` — لا `Number("")` = ٠ ولا كسرٌ يمرّ */
const intParam = (v: string | null) => (v != null && /^\d{1,4}$/.test(v) ? Number(v) : null);

/**
 * 🆕 T784 — `GET /api/v1/art/{kind}/{id}` — **صورُ العمل لمنتقي صور الرأي** (أحمد «١ أ»: صورُ العمل والحلقات وحدها).
 * بلا وسيط: خلفيّاتُ العمل الصافية (`titleImages`). `?s=&e=`: لقطاتُ تلك الحلقة. `?s=` وحده (🆕 T790): لقطاتٌ من داخل كلِّ حلقةٍ
 * في الموسم — للعضو وحدَه وبحدٍّ أضيق، فالنداءُ الواحدُ نحو ثلاثين طلباً إلى TMDB. **مساراتٌ لا روابط**: القارئُ يبني العنوانَ من قالبه (D-362).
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
      const sp = req.nextUrl.searchParams;
      const s = intParam(sp.get("s"));
      const e = intParam(sp.get("e"));
      /* وسيطٌ مكتوبٌ بلا قيمةٍ صحيحة خطأٌ لا صورُ العمل — العكسُ يُخفي خطأَ القارئ */
      if ((sp.has("s") && s == null) || (sp.has("e") && (e == null || e < 1 || s == null))) return fail("invalid_input");
      /* 🆕 T788 — `?s=&e=`: رأيُ حلقةٍ يرى صورَ حلقته وحدها */
      if (kind === "tv" && s != null && e != null) return ok({ backdrops: (await episodeStills(tmdbId, s, e)).slice(0, MAX) });
      /* 🆕 T790 — `?s=` وحده: لقطاتٌ من داخل كلِّ حلقةٍ في الموسم (لا صورتُها الرسميّةُ وحدَها) — آخرُ ثلاثين حلقةً بُثّت (الموسمُ الطويلُ
         يُراجَع من آخره)، عشراً عشراً، ويحفظها الخادمُ يوماً */
      if (kind === "tv" && s != null) {
        if (!uid) return fail("unauthenticated");
        const lim2 = limited(`v1:art:season:${uid}`, 10, 60_000);
        if (lim2) return lim2;
        const nums = (await seasonEpisodes(tmdbId, s)).slice(-MAX_EPISODES);
        const all: { episode: number; stills: string[] }[] = [];
        for (let i = 0; i < nums.length; i += BATCH) {
          all.push(...(await Promise.all(nums.slice(i, i + BATCH).map(async (n) => ({ episode: n, stills: (await episodeStills(tmdbId, s, n)).slice(0, PER_EPISODE) })))));
        }
        return ok({ backdrops: [], episodes: all.filter((x) => x.stills.length > 0) });
      }
      const locale = await getLocale();
      const { backdrops } = await titleImages(kind, tmdbId, locale === "en" ? "en" : "ar");
      /* 🆕 T790 (أحمد ٦ ديسمبر: «عطني صور متنوعة و ليس أغلفة») — **المشاهدُ الصافيةُ وحدَها**: خلفيّةٌ بلغةٍ (`iso_639_1`) عليها اسمُ
         العمل أو شعارُه — غلافٌ لا لقطة. عملٌ بلا صافيةٍ لا صورَ عملٍ له، وتبقى لقطاتُ حلقاته */
      return ok({
        backdrops: backdrops
          .filter((b) => !b.iso_639_1)
          .slice(0, MAX)
          .map((b) => b.file_path)
          .filter((p): p is string => !!p),
      });
    },
    { cacheControl: "private, max-age=600" },
  );
}
