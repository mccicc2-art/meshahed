import { ANIME_KEYWORD, keywordId, topPostersFor } from "@/lib/tmdb";
import { BROWSE_COUNTRIES, BROWSE_ERAS, BROWSE_GENRES, BROWSE_TAGS, eraRange, genreFitsType } from "@/core/browse";
import type { FilterArtPayload } from "@/core/contracts/discover";

/**
 * 🆕 T722 — **صورُ دوائر ورقة «التصفية»** (أحمد ٢ ديسمبر: «شريط فيه المنصّات بأيقوناتها، وشريط التصنيفات بصور بوستر فلم أو
 * مسلسل من اللي شاهدتهم، وهكذا الباقي»، ثمّ «نفذ مقترح ١»).
 *
 * لكلِّ خيارٍ ملصقُ أشهر عملٍ يطابقه وحدَه، **ولا يتكرّر ملصقٌ في الصفّ الواحد** (دراما وجريمة لا تحملان العملَ نفسَه):
 * يؤخذ أوّلُ ملصقٍ لم يُستعمل من أوّل ستّة. والتصنيفُ يُبدَّل بعدها بعملٍ من مكتبة صاحبه (المسار) — **وما سواه لا يُعرف
 * من مكتبته** (المتابعاتُ تحفظ الأنواعَ وحدَها، لا البلدَ ولا اللغةَ ولا السنة)، فيبقى من الأشهر.
 *
 * النداءاتُ نداءاتُ صفٍّ مخبَّأة (`topPostersFor`)، **ثمانيةٌ في المرّة** كي لا يُغرق أوّلُ طلبٍ بارد TMDB بمئة نداءٍ معاً.
 */
export type ArtMedia = "tv" | "movie" | "anime";

async function inBatches<T, R>(items: T[], size: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < items.length; i += size) out.push(...(await Promise.all(items.slice(i, i + size).map(fn))));
  return out;
}

/** أوّلُ ملصقٍ لم يأخذه خيارٌ قبله في الصفّ نفسِه */
function pickDistinct(keys: string[], lists: string[][]): Record<string, string> {
  const used = new Set<string>();
  const out: Record<string, string> = {};
  keys.forEach((k, i) => {
    const p = lists[i]?.find((x) => !used.has(x));
    if (p) {
      used.add(p);
      out[k] = p;
    }
  });
  return out;
}

async function buildCatalogArt(media: ArtMedia): Promise<FilterArtPayload> {
  const kind = media === "movie" ? "movie" : "tv";
  const type = media === "anime" ? "all" : media;
  const anime = media === "anime";
  /* الأنمي: كلُّ صورةٍ أنمي (كلمةُ TMDB المفتاحيّة)، والموضوعُ يُضاف إليها بفاصلة («و» لا «أو») */
  const withKw = (extra?: string | null): Record<string, string> => {
    const ks = [...(anime ? [ANIME_KEYWORD] : []), ...(extra ? [extra] : [])];
    return ks.length ? { with_keywords: ks.join(",") } : {};
  };
  const dateKey = kind === "tv" ? "first_air_date" : "primary_release_date";

  /* الأنمي يعرض أنواعاً لا معرّفَ مسلسلاتٍ لها (الإثارة · الرعب · الرومانسيّة): صورتُها من أفلام الأنمي (مراجعةُ الوكيل) */
  const genres = BROWSE_GENRES.filter((g) => genreFitsType(g, type)).filter((g) => g.tv.length > 0 || g.movie.length > 0);
  const genreQuery = (g: (typeof genres)[number]): { k: "tv" | "movie"; ids: number[] } => {
    const own = kind === "tv" ? g.tv : g.movie;
    if (own.length) return { k: kind, ids: own };
    return anime ? { k: "movie", ids: g.movie } : { k: kind, ids: [] };
  };
  const eras = BROWSE_ERAS;

  /* الأربعةُ واحداً بعد الآخر (ثمانيةُ نداءاتٍ في المرّة لا اثنان وثلاثون) — والخبيئةُ تجعل هذا ثمنَ أوّل طلبٍ في الساعة وحدَه */
  const gL = await inBatches(genres, 8, (g) => {
      const q = genreQuery(g);
      return q.ids.length ? topPostersFor(q.k, { with_genres: q.ids.join("|"), ...withKw() }) : Promise.resolve([] as string[]);
    });
  const tL = await inBatches(BROWSE_TAGS, 8, async (x) => {
      const id = await keywordId(x.q).catch(() => null);
      return id ? topPostersFor(kind, withKw(id)) : [];
    });
  const cL = await inBatches(BROWSE_COUNTRIES, 8, (c) => topPostersFor(kind, { with_origin_country: c.code, ...withKw() }));
  const eL = await inBatches(eras, 8, (e) => {
      /* حدودُ الحقبة نفسُها التي يفلتر بها الرابط (`eraRange`: القادمُ من اليوم إلى ستّة أشهر) */
      const r = eraRange(e);
      return topPostersFor(kind, {
        ...(e.upcoming ? { "vote_count.gte": "0" } : {}),
        ...(r.from ? { [`${dateKey}.gte`]: r.from } : {}),
        ...(r.to ? { [`${dateKey}.lte`]: r.to } : {}),
        ...withKw(),
      });
    });

  return {
    g: pickDistinct(genres.map((g) => g.slug), gL),
    tag: pickDistinct(BROWSE_TAGS.map((x) => x.slug), tL),
    co: pickDistinct(BROWSE_COUNTRIES.map((c) => c.code), cL),
    era: pickDistinct(eras.map((e) => e.slug), eL),
  };
}

/**
 * الأشهرُ: كلُّ نداءٍ نداءُ صفٍّ مخبَّأٌ وحدَه (`railTmdb`)، فلا يدفع الطلبَ البارد (نحو ٨٥ نداءً) إلّا أوّلُ من يفتح الورقة.
 * ⚠️ **لا `unstable_cache` حولها**: البحثُ عن الكلمة المفتاحيّة يمرّ بقراءة الكوكي (وضعُ الأسماء)، والكوكي ممنوعٌ داخلها — فيسقط
 * صفُّ الموضوع كلُّه بلا خطأٍ يُرى.
 */
export function catalogFilterArt(media: ArtMedia): Promise<FilterArtPayload> {
  return buildCatalogArt(media);
}

/**
 * التصنيفُ من مكتبة صاحبه: أحدثُ عملٍ أضافه من هذا النوع وبهذه الجهة (مسلسل/فيلم) — ولا يتكرّر عملٌ بين نوعين. ما لا عملَ له
 * في مكتبته يبقى ملصقَ الأشهر.
 */
export function withOwnGenres(
  art: FilterArtPayload,
  media: ArtMedia,
  follows: { media_type: string; poster_path: string | null; genres?: number[] | null }[],
): FilterArtPayload {
  const kind = media === "movie" ? "movie" : "tv";
  const type = media === "anime" ? "all" : media;
  const mine = follows.filter((f) => f.media_type === kind && f.poster_path && (f.genres?.length ?? 0) > 0);
  if (!mine.length) return art;
  const used = new Set<string>();
  const g = { ...art.g };
  for (const genre of BROWSE_GENRES.filter((x) => genreFitsType(x, type))) {
    const ids = kind === "tv" ? genre.tv : genre.movie;
    if (!ids.length) continue;
    const hit = mine.find((f) => !used.has(f.poster_path!) && f.genres!.some((id) => ids.includes(id)));
    if (hit) {
      used.add(hit.poster_path!);
      g[genre.slug] = hit.poster_path!;
    }
  }
  return { ...art, g };
}
