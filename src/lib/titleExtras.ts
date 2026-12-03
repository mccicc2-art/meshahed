import { getCredits, getCollection, relatedTitles, altTitles, tvImdbId, tvImdbIdStrict, getWatchProviders, getMovie, getTv, getTrailerKeys, titleOf, yearOf, type WatchOptions, type TvDetails, type MovieDetails } from "@/lib/tmdb";
import { getLocale } from "@/lib/locale";
import { getDict, type Locale } from "@/core/i18n";
import { parseAwards, type Awards } from "@/core/omdbAwards";

import { externalRatings, imdbIdByName, withStoredImdb, type ExternalRatings } from "@/lib/omdb";
import { imdbOverride } from "@/core/imdbOverrides";
import { getTitlePulseWithPersonas } from "@/lib/personaPulse";
import { elcinemaOf, elcinemaPlatformName } from "@/lib/elcinema";
import { getMyLists, getListsContaining, getMyFavorites, getProviderLinks, artKey } from "@/lib/data";

/**
 * ====== ملحقاتُ صفحة العمل — وصفةٌ واحدةٌ للصفحة وللشاشة الأصليّة ======
 * (Phase 11-D · D2 — D-956)
 *
 * 🔑 **`resolveImdbId` كانت مدفونةً في `HeroRatings`** (المكوّن) — استُخرجت هنا
 * ليقرأها المسارُ `/api/v1/title/{kind}/{id}/extras` والمكوّنُ معاً (D-145/D-199):
 * التثبيتُ اليدويّ (`imdbOverride`) ⇢ معرّفُ TMDB ⇢ البحثُ بالاسم والسنة ⇢
 * العناوينُ البديلة. **لا نسخةَ ثانية للترتيب.**
 */
export async function resolveImdbId(
  kind: "tv" | "movie",
  id: number,
  name: string | null,
  year: number | null,
  imdbId?: string | null,
  tvImdbIdPromise?: Promise<string | null>,
): Promise<string | null> {
  const omdbKind = kind === "tv" ? ("series" as const) : ("movie" as const);
  const pinned = imdbOverride(kind, id);
  const first = pinned ?? imdbId ?? (kind === "tv" ? await (tvImdbIdPromise ?? tvImdbId(id)) : null);
  let iid = first ?? (name && year ? await imdbIdByName(name, year, omdbKind) : null);
  if (!iid && year) {
    for (const alt of await altTitles(kind, id)) {
      if (name && alt.toLowerCase() === name.trim().toLowerCase()) continue;
      const hit = await imdbIdByName(alt, year, omdbKind);
      if (hit) {
        iid = hit;
        break;
      }
    }
  }
  return iid;
}

/** 🆕 T684 — أقلُّ عدد مصوّتين يُعرض به تقييمُ TMDB بديلاً عن IMDb */
export const TMDB_MIN_VOTES = 20;

export type TitleExtrasResult = {
  ratings: ExternalRatings | null;
  /** 🆕 T684 — تقييمُ TMDB («6.4») حين يُتيقَّن غيابُ IMDb وتكفي الأصوات — وإلّا `null` */
  tmdb: string | null;
  pulse: { hearts: number; votes: number; avg: number; viewers?: number };
  watch: { region: string; options: WatchOptions; links: Record<number, string> } | null;
  cast: { id: number; name: string; character: string | null; profile_path: string | null }[];
  collection: { id: number; name: string; parts: { id: number; title: string; poster_path: string | null; year: string | null }[] } | null;
  related: { kind: "tv" | "movie"; id: number; title: string; poster_path: string | null; year: string | null }[];
  my_lists: { id: string; name: string }[];
  containing: string[];
  favorite: boolean;
  /** 🆕 T680 — خلف الكاميرا: المبتكرون (`created_by`) ثمّ أهمُّ الوظائف — كان يصلنا ونرميه */
  crew: { id: number; name: string; job: string; profile_path: string | null }[];
  /** 🆕 T680 — صفوفُ «التفاصيل» مكتوبةً بلغة القارئ (التاريخُ والمالُ واللغةُ تُكتب هنا حيث `Intl` كامل) */
  details: { key: DetailKey; value: string }[];
  /** 🆕 T680 — الجوائزُ من سطر OMDb محلَّلةً */
  awards: Awards | null;
  /** 🆕 T680 — مقاطعُ يوتيوب (حتى ٨) من ردّ `/videos` نفسِه الذي يأتي منه المقطعُ الأوّل */
  videos: { key: string; name: string; type: string }[];  /** 🆕 T695 — من السينما.كوم للأعمال العربيّة: صفحتُه وتقييمُه ومدّتُه وأسماءُ منصّاته — أو `null` */
  elcinema: { url: string; rating: string | null; minutes: number | null; platforms: string[] } | null;
};

export type DetailKey = "status" | "network" | "aired" | "release" | "original" | "language" | "companies" | "budget" | "revenue";

/* حقولٌ يرسلها TMDB في ردّ التفاصيل نفسِه ولم تكتبها أنواعُ `tmdb.ts` — تُقرأ هنا وحدَها (T680) */
type TvMore = TvDetails & {
  created_by?: { id: number; name: string; profile_path: string | null }[];
  production_companies?: { name: string }[];
};
type MovieMore = MovieDetails & {
  production_companies?: { name: string }[];
  budget?: number;
  revenue?: number;
};

const STATUS_KEY: Record<string, "statusReturning" | "statusEnded" | "statusCanceled" | "statusInProduction" | "statusPlanned" | "statusReleased" | "statusUpcoming"> = {
  "Returning Series": "statusReturning",
  Ended: "statusEnded",
  Canceled: "statusCanceled",
  Cancelled: "statusCanceled",
  "In Production": "statusInProduction",
  Planned: "statusPlanned",
  "Post Production": "statusUpcoming",
  Rumored: "statusPlanned",
  Released: "statusReleased",
};

/** 🆕 T680 — صفوفُ التفاصيل: ما لا قيمةَ له لا يُكتب، فلا صفَّ فارغاً */
function titleDetails(kind: "tv" | "movie", base: TvDetails | MovieDetails | null, locale: Locale): { key: DetailKey; value: string }[] {
  if (!base) return [];
  const t = getDict(locale);
  const tag = locale === "en" ? "en" : "ar";
  /* فاصلُ القوائم بلغة القارئ: «، » عربيّةٌ لا تُكتب بين أسماءٍ إنجليزيّة (مراجعةُ وكيل الآيفون) */
  const sep = locale === "en" ? ", " : "، ";
  const rows: { key: DetailKey; value: string }[] = [];
  const add = (key: DetailKey, value: string | null | undefined) => {
    const v = (value ?? "").trim();
    if (v) rows.push({ key, value: v });
  };
  const sk = STATUS_KEY[base.status ?? ""];
  add("status", sk ? t[sk] : null);
  const shown = "name" in base ? base.name : base.title;
  const original = "name" in base ? base.original_name : base.original_title;
  if (kind === "tv") {
    const tv = base as TvMore;
    add("network", (tv.networks ?? []).slice(0, 3).map((n) => n.name).join(sep));
    const a = tv.first_air_date?.slice(0, 4);
    const b = tv.last_air_date?.slice(0, 4);
    const open = tv.status === "Returning Series" || tv.status === "In Production";
    add("aired", a ? (open ? `${a} –` : b && b !== a ? `${a} – ${b}` : a) : null);
  } else {
    const mv = base as MovieMore;
    if (mv.release_date) {
      const d = new Date(`${mv.release_date}T00:00:00Z`);
      if (!Number.isNaN(d.getTime())) add("release", new Intl.DateTimeFormat(tag, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC", numberingSystem: "latn" }).format(d));
    }
  }
  if (original && original.trim() && original.trim() !== (shown ?? "").trim()) add("original", original);
  if (base.original_language) {
    try {
      /* TMDB يكتب الكانتونيّة `cn` و«بلا لغة» `xx` — رمزان لا يعرفهما Intl فيعيدهما كما هما؛ الرمزُ الخامُ لا يُكتب للقارئ */
      const code = base.original_language === "cn" ? "yue" : base.original_language;
      const name = new Intl.DisplayNames([tag], { type: "language" }).of(code);
      if (name && name !== code) add("language", name);
    } catch {
      /* لغةٌ لا يعرفها Intl — الصفُّ يغيب */
    }
  }
  add("companies", ((base as TvMore | MovieMore).production_companies ?? []).slice(0, 3).map((c) => c.name).join(sep));
  if (kind === "movie") {
    const mv = base as MovieMore;
    const money = (n: number | undefined) =>
      n && n > 0 ? new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 }).format(n) : null;
    add("budget", money(mv.budget));
    add("revenue", money(mv.revenue));
  }
  return rows;
}

/**
 * كلُّ ما تجلبه الصفحةُ حول البطل، بالدوالِّ نفسِها (`show/[id]` · `movie/[id]` ·
 * `RelatedTitles` · `CastRail` · `TitleActions`): تقييماتُ IMDb/RT/العمر · النبضُ ·
 * أين يُشاهَد (بروابط المزوّدين لمنطقة القارئ) · الطاقمُ (٢٠) · السلسلةُ والمشابهات
 * (ببصمة العمل: لغتُه وأنواعُه — D-410) · قوائمي وما يحويه · المفضّل.
 * **الشخصيُّ منها ذاتيُّ الحراسة**: للزائر يعود فارغاً عبر RLS.
 */
export async function titleExtras(kind: "tv" | "movie", id: number): Promise<TitleExtrasResult> {
  const base = kind === "tv" ? await getTv(id).catch(() => null) : await getMovie(id).catch(() => null);
  const name = base ? ("name" in base ? base.name : base.title) ?? null : null;
  const dateStr = base ? (("first_air_date" in base ? base.first_air_date : base.release_date) ?? null) : null;
  const year = dateStr ? Number(String(dateStr).slice(0, 4)) || null : null;
  const genreIds = base?.genres?.map((g) => g.id) ?? [];
  const language = base?.original_language ?? null;
  const collectionId = base && "belongs_to_collection" in base ? (base.belongs_to_collection?.id ?? null) : null;
  const movieImdb = base && "imdb_id" in base ? (base.imdb_id ?? null) : null;

  /* 🆕 T684 — **مصدرُ المعرّف أجاب أم تعذّر؟** `tvImdbId` يحوّل الفشلَ إلى `null` فيُقرأ «لا معرّف» يقيناً وهو ليس يقيناً
     (المراجعتان). السؤالُ الصارمُ يُسأل مرّةً ويُمرَّر للمحلِّل، ونعرف منه هل أجاب TMDB. والفيلمُ معرّفُه في تفاصيله نفسِها */
  const tvIdAsk = kind === "tv" ? tvImdbIdStrict(id).then((v) => ({ ok: true as const, v }), () => ({ ok: false as const, v: null })) : null;
  const [iid, pulse, watch, credits, collection, related, lists, containing, favs, vids, locale, elc] = await Promise.all([
    resolveImdbId(kind, id, name, year, movieImdb, tvIdAsk ? tvIdAsk.then((r) => r.v) : undefined).catch(() => undefined),
    /* 🆕 T690 — درجاتُ شخصيّات لوبز داخل النبض (`personaPulse`) */
    getTitlePulseWithPersonas(id, kind, true).catch(() => ({ hearts: 0, votes: 0, avg: 0, viewers: 0 })),
    getWatchProviders(kind, id).catch(() => null),
    getCredits(kind, id).catch(() => ({ cast: [], crew: [] })),
    collectionId ? getCollection(collectionId).catch(() => null) : Promise.resolve(null),
    relatedTitles(kind, id, 20, { language, genreIds }).catch(() => []),
    getMyLists().catch(() => []),
    getListsContaining(id, kind).catch(() => [] as string[]),
    getMyFavorites().catch(() => new Set<string>()),
    /* T680 — ردُّ `/videos` مخبّأٌ ومقروءٌ أصلاً للمقطع الأوّل (`readVideosOnce`)، فلا رحلةَ جديدة */
    getTrailerKeys(kind, id).catch(() => null),
    getLocale().catch(() => "ar" as Locale),
    /* T695 — صفٌّ من قاعدتنا لا نداءٌ للموقع؛ للعربيّ وحدَه (الجدولُ لا يحمل غيرَه، والسؤالُ عن غيره رحلةٌ بلا جواب) */
    language === "ar" ? elcinemaOf(kind, id) : Promise.resolve(null),
  ]);
  const [ratings, links] = await Promise.all([
    /* 🆕 T734 — OMDb ثمّ رقمُنا المخزَّن حين تقول «لا تقييم» (`withStoredImdb`) — فلا يظهر بديلُ TMDB لعملٍ نعرف رقمَه */
    externalRatings(iid ?? null)
      .catch(() => null)
      .then((r) => withStoredImdb(iid ?? null, r)),
    watch ? getProviderLinks(id, kind, watch.region).catch(() => ({}) as Record<number, string>) : Promise.resolve({} as Record<number, string>),
  ]);
  const favSet = favs instanceof Set ? favs : new Set<string>();
  /* المبتكرون أوّلاً (حقلُ `created_by` — طاقمُ `/credits` للمسلسل قلّما يحملهم) ثمّ وظائفُ `getCredits`، بلا تكرار، ستّةٌ كالويب */
  const creators = kind === "tv" ? ((base as TvMore | null)?.created_by ?? []).map((c) => ({ id: c.id, name: c.name, job: "Creator", profile_path: c.profile_path ?? null })) : [];
  const seenCrew = new Set<number>();
  const crew = [...creators, ...credits.crew.map((c) => ({ id: c.id, name: c.name, job: c.job, profile_path: c.profile_path ?? null }))]
    .filter((c) => (seenCrew.has(c.id) ? false : (seenCrew.add(c.id), true)))
    .slice(0, 6);
  /* 🆕 T684 — **بديلُ TMDB في صفّ الأرقام** (أحمد ١ ديسمبر «٢ب»): يُعرض **حين يُتيقَّن غيابُ IMDb** فقط —
     لا معرّفَ له أصلاً، أو ردَّ OMDb ردّاً صحيحاً بلا تقييم — كشرط الويب (D-172) حرفاً: عرضُه عند كلِّ فشلٍ عابرٍ
     هو ما أسقطه أوّلَ مرّة (D-132). **وعشرون صوتاً حدٌّ أدنى**: رقمٌ من صوتين يُقرأ حكماً وليس حكماً،
     والعتبةُ منخفضةٌ عمداً لأنّ الأعمالَ العربيّة قليلةُ المصوّتين في TMDB */
  const idSourceAnswered = kind === "tv" ? (await tvIdAsk!).ok : !!base;
  const imdbAbsent = (iid === null && idSourceAnswered) || (!!iid && !!ratings && !ratings.imdb);
  const tmdb = imdbAbsent && base && base.vote_average > 0 && (base.vote_count ?? 0) >= TMDB_MIN_VOTES ? base.vote_average.toFixed(1) : null;
  return {
    ratings: ratings && (ratings.imdb || ratings.rt || ratings.rated) ? ratings : null,
    tmdb,
    pulse,
    watch: watch ? { region: watch.region, options: watch.options, links } : null,
    cast: credits.cast.slice(0, 20).map((c) => ({ id: c.id, name: c.name, character: c.character ?? null, profile_path: c.profile_path ?? null })),
    collection: collection
      ? { id: collection.id, name: collection.name, parts: collection.parts.map((p) => ({ id: p.id, title: titleOf(p), poster_path: p.poster_path, year: yearOf(p) || null })) }
      : null,
    related: related
      .filter((r) => r.media_type === "tv" || r.media_type === "movie")
      .map((r) => ({ kind: r.media_type === "tv" ? ("tv" as const) : ("movie" as const), id: r.id, title: titleOf(r), poster_path: r.poster_path, year: yearOf(r) || null })),
    my_lists: lists.filter((l) => l.kind !== "smart").map((l) => ({ id: l.id, name: l.name })),
    containing,
    favorite: favSet.has(artKey(kind, id)),
    crew,
    details: titleDetails(kind, base, locale),
    awards: parseAwards(ratings?.awards),
    videos: (vids?.videos ?? []).map((v) => ({ key: v.key, name: v.name, type: v.type })),
    elcinema: elc ? { url: elc.url, rating: elc.rating, minutes: elc.minutes, platforms: elc.platforms.map(elcinemaPlatformName) } : null,
  };
}
