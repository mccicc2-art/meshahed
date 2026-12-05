import "server-only";
/* 🆕 T786 — `cache` الذي يعمل في مسارات الـAPI أيضاً (`requestCache.ts`)؛ خارجها هو `cache` من React نفسُه */
import { cache } from "@/lib/requestCache";
import { createServiceClient } from "@/lib/supabase/service";

/**
 * 🆕 T695 — **تقييمُ السينما.كوم ومدّةُ الحلقة ومنصّةُ العرض للأعمال العربيّة** (أحمد ٢ ديسمبر بلقطة «قسمة العدل»:
 * «التقييم موجود في elcinma»، ثمّ «١ ج اعرض في التطبيق التقييم و مدة الحلقة و منصه البث»).
 *
 * كثيرٌ من المسلسلات العربيّة بلا معرّف IMDb وبصوتين في TMDB، **وتقييمُها الذي يعرفه الناس في السينما.كوم**. الأرقامُ
 * تُجمع في `elcinema_titles` (الهجرة ٢٩٣) ولا تُقرأ من الموقع وقتَ العرض: لا واجهةَ برمجيّةَ له، وصفحةُ العمل تقرأ صفّاً.
 * **والجدولُ بلا سياسةٍ ولا منح** فيقرؤه عميلُ الخدمة وحده — وغيابُه (قبل الهجرة) أو خطؤه = `null`: الخانةُ ترجع كما كانت.
 *
 * ⚖️ **يُعرض دائماً باسم السينما.كوم ورابطٍ إلى صفحة العمل عندهم** — شرطُ العرض لا زينته، وطلبُ الترخيص مكتوبٌ إليهم.
 */
export type Elcinema = {
  /** صفحةُ العمل في السينما.كوم — كلُّ ما يُعرض منه يقود إليها */
  url: string;
  /** «6.9» — أو `null` حين لا تقييمَ له هناك بعد */
  rating: string | null;
  /** مدّةُ الحلقة (المسلسل) أو الفيلم بالدقائق */
  minutes: number | null;
  /** مفاتيحُ المنصّات كما يسمّيها الموقع (`watchit` · `shahid` · `netflix` …) — الاسمُ المعروضُ في `elcinemaPlatformName` */
  platforms: string[];
};

export const elcinemaOf = cache(async (kind: "tv" | "movie", id: number): Promise<Elcinema | null> => {
  try {
    const svc = await createServiceClient();
    const { data, error } = await svc
      .from("elcinema_titles")
      .select("elcinema_id, rating, minutes, platforms")
      .eq("media_type", kind)
      .eq("tmdb_id", id)
      .maybeSingle();
    /* صفٌّ بلا رقمٍ في السينما.كوم = «فُحص ولم يُطابَق»: لا شيءَ يُعرض */
    if (error || !data?.elcinema_id) return null;
    const rating = data.rating == null ? null : Number(data.rating);
    return {
      url: `https://elcinema.com/work/${data.elcinema_id}/`,
      rating: rating != null && rating > 0 ? rating.toFixed(1) : null,
      minutes: data.minutes ?? null,
      platforms: Array.isArray(data.platforms) ? data.platforms.filter((p: unknown): p is string => typeof p === "string") : [],
    };
  } catch {
    return null;
  }
});

/** اسمُ المنصّة كما تكتبه هي (علامةٌ لا ترجمة) — والمفتاحُ المجهولُ يُعرض مقروءاً لا يُسقط */
const PLATFORM_NAMES: Record<string, string> = {
  watchit: "WATCH IT",
  shahid: "Shahid",
  netflix: "Netflix",
  osn_plus: "OSN+",
  youtube: "YouTube",
  amazon: "Prime Video",
  prime_video: "Prime Video",
  tod: "TOD",
  yango_play: "Yango Play",
  starzplay: "STARZPLAY",
  viu: "Viu",
  disney_plus: "Disney+",
  apple_tv: "Apple TV+",
  weyyak: "Weyyak",
  jawwy: "Jawwy TV",
  stc_tv: "STC TV",
  tabie: "Tabi",
  mtv: "MTV",
  aloula: "Aloula",
  maraya: "Maraya",
  shasha: "Shasha",
  /* 🆕 T700 — منصّاتٌ ظهرت في صفحاتٍ قرأها التحديثُ اليوميّ */
  sling_tv: "Sling TV",
  dubai_plus: "Dubai+",
  wide_khaliji: "Wide Khaliji",
  awaan: "Awaan",
  ofilm: "OFilm",
};

export function elcinemaPlatformName(key: string): string {
  return PLATFORM_NAMES[key] ?? key.replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}
