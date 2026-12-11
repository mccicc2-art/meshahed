import type { NextRequest } from "next/server";
import { parseBrowse } from "@/core/browse";
import { awardBySlug } from "@/core/awards";
import { awardWinners } from "@/lib/tmdb";
import { curatedRail, isCuratedKey, dateOfResult, type CuratedKey } from "@/lib/discoverRails";
import { sectionHref } from "@/lib/sections";
import { getLocale, getWatchRegion } from "@/lib/locale";
import { handle, limited } from "@/lib/v1";
import { routeName } from "@/lib/reqTrace";
import { ok } from "@/core/contracts/result";
import { fail } from "@/lib/v1";
import { titleOf } from "@/core/media";
import type { CuratedRailPayload, CuratedCard } from "@/core/contracts/discover";
import { warmTitles } from "@/lib/titleWarm";

/**
 * `GET /api/v1/discover/rail?tab=shows|movies&key=<CuratedKey>` — صفٌّ منسَّقٌ
 * واحدٌ للشاشة الأصليّة (Phase 11-C · C1 · D-955).
 *
 * 🔑 **الوصفةُ وصفةُ الصفحة** (`curatedRail` — المصدرُ الواحد)، **واللغةُ
 * والمنطقةُ من الطلب** (`Accept-Language` · كوكي المنطقة، كما للصفحة). **مفتوحٌ
 * للضيف** كما «اكتشف» نفسُها (D-627)؛ الحدُّ بعنوان الشبكة.
 * ⚠️ **`private`**: `buildSection` تطيع تفضيلاتِ المحتوى لكلِّ قارئ.
 */
/** بطاقاتُ الصفّ الأولى التي تُسخَّن — ما يملأ الشاشةَ وتمريرةً قصيرة */
const RAIL_WARM = 8;

export async function GET(req: NextRequest) {
  /* 🆕 PF-03 (وكيل الأداء ٢ ديسمبر) — **`Server-Timing`**: `pre` ما قبل بناء الصفّ (الختمُ والحدُّ والمعاملات) · `rail` بناؤه ·
     `build` الردّ — كي يُقاس المعالجُ وحدَه بلا طرح مسافة الشبكة. أسماءُ مراحلَ ومددٌ فقط، كمسار الملفّ (T663). */
  const t0 = performance.now();
  let last = t0;
  const laps: string[] = [];
  const lap = (stage: string) => {
    const now = performance.now();
    laps.push(`${stage};dur=${Math.round(now - last)}`);
    last = now;
  };
  const filtered = ["g", "lang", "co", "p", "era", "rate", "tag", "award", "st", "se", "std"].some((k) => req.nextUrl.searchParams.has(k));
  const res = await handle(
    async () => {
      routeName("discover/rail");
      const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";
      const lim = limited(`v1:discover:rail:${ip}`, 120, 60_000);
      if (lim) return lim;
      const sp = req.nextUrl.searchParams;
      /* A-26 (المدقّق ٢٧ أكتوبر) — فلترُ الطول (D-1551) يكلّف حتى عشرين نداءَ تفاصيلَ لـTMDB لكلّ صفحة،
         والمسارُ مفتوحٌ للضيف ⇒ حدٌّ أضيق له وحدَه على مفتاح TMDB المشترك. ٤٠ في الدقيقة = خمسُ
         تبديلاتٍ للفلتر بصفوفها الثمانية — أكثرُ ممّا يفعله قارئٌ، وأقلُّ بثلاث مرّاتٍ من سقف المضاعفة. */
      if (sp.has("len")) {
        const lenLim = limited(`v1:discover:rail:len:${ip}`, 40, 60_000);
        if (lenLim) return lenLim;
      }
      const tabRaw = sp.get("tab");
      const tab = tabRaw === "movies" ? "movies" : tabRaw === "anime" ? "anime" : "shows";
      const keyRaw = sp.get("key") ?? "";
      if (!isCuratedKey(keyRaw)) return fail("invalid_input", { field: "key" });
      const key: CuratedKey = keyRaw;
      const [locale, region] = await Promise.all([getLocale(), getWatchRegion()]);
      const type = tab === "movies" ? "movie" : tab === "anime" ? "anime" : "tv";
      /* 🆕 D-992 — الفلترُ بمعاملات الويب نفسِها (`parseBrowse`: g · lang · co · p · era · rate ·
         tag · award · st · se · std) فرابطُ الصفحة ورابطُ التطبيق يقولان الشيءَ نفسَه */
      const browse = parseBrowse({
        type: tab === "shows" ? "tv" : tab === "anime" ? "all" : "movie",
        g: sp.get("g") ?? undefined,
        lang: sp.get("lang") ?? undefined,
        co: sp.get("co") ?? undefined,
        p: sp.get("p") ?? undefined,
        era: sp.get("era") ?? undefined,
        rate: sp.get("rate") ?? undefined,
        tag: sp.get("tag") ?? undefined,
        award: sp.get("award") ?? undefined,
        st: sp.get("st") ?? undefined,
        se: sp.get("se") ?? undefined,
        std: sp.get("std") ?? undefined,
        len: sp.get("len") ?? undefined,
        cmp: sp.get("cmp") ?? undefined,
        net: sp.get("net") ?? undefined,
      });
      /* الجائزةُ سؤالٌ مغلق (طلبُ أحمد ٩ أغسطس): صفٌّ واحد بالفائزين في `popular` والبقيّةُ تصمت */
      if (browse.award) {
        const rows = key === "popular" ? await awardWinners(browse.award).catch(() => []) : [];
        const award = awardBySlug(browse.award);
        const payload: CuratedRailPayload = {
          key,
          tab,
          ranked: false,
          region: null,
          see_all: null,
          title: award ? (locale === "en" ? award.en : award.ar) : null,
          items: rows
            .filter((r) => r.media_type === "tv" || r.media_type === "movie")
            .map((r) => ({
              kind: r.media_type === "tv" ? "tv" : "movie",
              id: r.id,
              title: titleOf(r),
              poster_path: r.poster_path,
              vote_average: r.vote_average ?? 0,
              year: dateOfResult(r).slice(0, 4) || null,
              imdb_rating: typeof r.imdb_rating === "number" ? r.imdb_rating : null,
              date: dateOfResult(r) || null,
            })),
        };
        return ok(payload);
      }
      /**
       * ⚖️ **D-1003 نُقضت في اليوم التالي — D-1013** (بلاغُ أحمد بلقطة: «حاطّ لغة إنجليزيّة
       * وتجيني عربيّة»): لفُّ البنّاء في `unstable_cache` أسرعَ الصفوفَ لكنّه **قطعها عن
       * كوكي الطلب** — الدالّةُ داخل الذاكرة لا تقرأ `cookies()`، فتسقط `tmdbLanguage`
       * إلى احتياطها (`ar-SA`) وتعود أسماءُ TMDB عربيّةً لصاحب الواجهة الإنجليزيّة.
       * **ذاكرةٌ لا ترى هويّةَ الطلب لا تصلح لردٍّ يعتمد عليها.** التسريعُ الباقي: رأسُ
       * `max-age=600` (كاشُ OkHttp، D-1003) وتسخينُ الشاشة قبل فتحها — وكلاهما يحترم اللغة.
       */
      lap("pre");
      const { items, region: cinemaRegion } = await curatedRail(key, { type, locale, region, browse: browse.active ? browse : null });
      lap("rail");
      const cards: CuratedCard[] = items
        .filter((r) => r.media_type === "tv" || r.media_type === "movie")
        .map((r) => ({
          kind: r.media_type === "tv" ? "tv" : "movie",
          id: r.id,
          title: titleOf(r),
          poster_path: r.poster_path,
          vote_average: r.vote_average ?? 0,
          year: dateOfResult(r).slice(0, 4) || null,
          imdb_rating: typeof r.imdb_rating === "number" ? r.imdb_rating : null,
          date: dateOfResult(r) || null,
          backdrop_path: r.backdrop_path ?? null,
        }));
      /* 🆕 T864 — **أوائلُ الصفّ تُسخَّن تفاصيلُها بعد الردّ** (`lib/titleWarm.ts`): ٤١٪ من فتح صفحة العمل كان ينتظر TMDB نصفَ
         ثانيةٍ لعملٍ رآه العضوُ في بطاقةٍ لتوّه. ما يُرى قبل التمرير الأفقيّ وحدَه — لا الخمسون */
      warmTitles(cards, RAIL_WARM);
      /* أبوابُ «عرض الكلّ» كما تضعها الصفحة: للأنمي `airing-now`/`most-popular`/`upcoming` وحدَها */
      const sectionKey =
        key === "cinemas" && type !== "anime"
          ? "in-cinemas"
          : key === "airing"
            ? "airing-now"
            : key === "popular"
              ? "most-popular"
              : key === "soon"
                ? "upcoming"
                : key.startsWith("top10") && type !== "anime"
                  ? "top-ten"
                  : null;
      const payload: CuratedRailPayload = {
        key,
        tab,
        /* المرتَّبُ بالأرقام: أفضل ١٠ وأفضل ٢٥/٥٠ — كما تقرّره `RankedRail` في الصفحة */
        ranked: key.startsWith("top10") || key.startsWith("top50"),
        region: cinemaRegion ?? null,
        see_all: sectionKey ? sectionHref(sectionKey, type, browse.active ? req.nextUrl.search.slice(1) : undefined) : null,
        title: null,
        items: cards,
      };
      lap("build");
      return ok(payload);
    },
    /* بفلترٍ نشط الردُّ لا يُخزَّن — تركيبةٌ حرّة لا تستحقّ كاشاً وقد تحمل جائزةً تتبدّل */
    { cacheControl: filtered ? "private, no-store" : "private, max-age=600" },
  );
  /* الترويسةُ قياسٌ لا يُكسر به ردّ */
  try {
    res.headers.set("Server-Timing", [...laps, `total;dur=${Math.round(performance.now() - t0)}`].join(", "));
  } catch {}
  return res;
}
