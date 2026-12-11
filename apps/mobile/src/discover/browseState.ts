import {
  BROWSE_COUNTRIES,
  BROWSE_ERAS,
  BROWSE_GENRES,
  BROWSE_LANGS,
  BROWSE_SEASONS,
  BROWSE_STATUSES,
  BROWSE_STUDIOS,
  BROWSE_TAGS,
  BROWSE_LENGTHS,
  browseLengthName,
  browseCountryName,
  browseEraName,
  browseGenreName,
  browseLangName,
  browseSeasonName,
  browseStatusName,
  browseStudioName,
  browseTagName,
} from "@/core/browse";
import { BROWSE_COMPANIES, BROWSE_NETWORKS, companyName } from "@/core/studios";
import { AWARDS, awardName } from "@/core/awards";
import type { CuratedTab } from "../contracts";

/**
 * ====== حالةُ الفلتر في «اكتشف» الأصليّة — Phase 11-C4 (D-992) ======
 *
 * **الشكلُ شكلُ رابط الويب**: المفاتيحُ نفسُها التي يقرؤها `parseBrowse` (`g` · `lang` · `co` ·
 * `p` · `era` · `rate` · `tag` · `award` · `st` · `se` · `std`) — فالفلترُ المحفوظ (`q` في
 * `personal.filters`) يُقرأ هنا بلا ترجمة، والاستعلامُ الذي يُرسل إلى `/api/v1/discover/*` هو
 * ما كانت الصفحةُ تضعه في عنوانها. **قائمةُ الخيارات من `core/browse` مباشرةً** — لا نسخةَ
 * ثانية في التطبيق (القاعدة ٣).
 */
export type BrowseState = {
  g: string | null;
  lang: string | null;
  co: string | null;
  /** 🆕 T723 — رقمٌ لمنصّةٍ واحدة، أو نصٌّ بفاصلة لعدّة منصّات (`8,1715`) */
  p: number | string | null;
  era: string | null;
  rate: number | null;
  tag: string | null;
  award: string | null;
  st: string | null;
  se: string | null;
  std: string | null;
  /** 🆕 D-1551 — طولُ العمل (`len`): مواسمُ المسلسلات أو حلقاتُ الأنمي */
  len: string | null;
  /** 🆕 T934 — الاستوديوهات (`cmp`، slugs بفاصلة): المسلسلاتُ والأفلام */
  cmp: string | null;
  /** 🆕 T934 — «الأعمالُ الأصليّة» (`net`، slugs بفاصلة): المسلسلاتُ وحدَها — `/discover/movie` لا يعرف الشبكات */
  net: string | null;
};

export const EMPTY_BROWSE: BrowseState = { g: null, lang: null, co: null, p: null, era: null, rate: null, tag: null, award: null, st: null, se: null, std: null, len: null, cmp: null, net: null };

export function browseActive(b: BrowseState): boolean {
  return Object.values(b).some((v) => v !== null);
}

/** استعلامُ الرابط — بلا `tab` (يضيفه المستدعي) */
export function browseQuery(b: BrowseState): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(b)) if (v !== null && v !== "") p.set(k, String(v));
  return p.toString();
}

/** قراءةُ فلترٍ محفوظ (`q` من `personal.filters`) — كما يقرؤه الرابط */
export function browseFromQuery(q: string): BrowseState {
  const p = new URLSearchParams(q);
  const num = (v: string | null) => (v && Number.isFinite(Number(v)) ? Number(v) : null);
  return {
    g: p.get("g"),
    /* 🔴 T724 — اللغةُ والبلدُ واحدة: فلترٌ محفوظٌ بقيمتين (أيّامَ R394) يُقرأ بأولاهما، كما يقرؤه الخادم */
    lang: p.get("lang")?.split(",")[0] || null,
    co: p.get("co")?.split(",")[0] || null,
    /* 🆕 T723 — منصّاتٌ متعدّدة تبقى نصّاً بفاصلة؛ والواحدةُ رقمٌ كما كانت */
    p: p.get("p")?.includes(",") ? p.get("p") : num(p.get("p")),
    era: p.get("era"),
    rate: num(p.get("rate")),
    tag: p.get("tag"),
    award: p.get("award"),
    st: p.get("st"),
    se: p.get("se"),
    std: p.get("std"),
    len: p.get("len"),
    cmp: p.get("cmp"),
    net: p.get("net"),
  };
}

export type AxisKey = keyof BrowseState;

/**
 * 🆕 T723 — **المحاورُ التي يُختار منها أكثرُ من خيار** (أحمد ٣ ديسمبر: «لازم أقدر أختار أكثر من خيار في نفس الصف»): القيمُ نصٌّ
 * بفاصلة في الحالة والرابط، ويطلبها الخادم بـ«أو» (`parseBrowse`). الحقبةُ والتقييمُ والطولُ والجائزةُ وموسمُ الأنمي واحدة: لا «أو» لها.
 */
/* 🔴 T724 — **البلدُ واللغةُ خرجا** (قِيس على الإنتاج بعد R394): TMDB لا يقبل «|» فيهما، فـ«كوري · ياباني» أعاد عملاً واحداً
   بدل ستّين — اختيارٌ واحدٌ صادقٌ خيرٌ من «أو» تُفرغ الصفّ */
export const MULTI_AXES: readonly AxisKey[] = ["p", "g", "tag", "st", "std", "cmp", "net"];

/** قيمُ محورٍ كلُّها نصوصاً — الواحدةُ قائمةٌ من عنصر */
export function axisValues(v: string | number | null): string[] {
  return v === null ? [] : String(v).split(",").filter(Boolean);
}

/** يضيف القيمةَ أو يرفعها من المختار — وفارغٌ يعود `null` */
export function toggleAxisValue(cur: string | number | null, v: string | number): string | null {
  const xs = axisValues(cur);
  const k = String(v);
  const next = xs.includes(k) ? xs.filter((x) => x !== k) : [...xs, k];
  return next.length ? next.join(",") : null;
}

/** أسماءُ القيم المختارة — للرقاقات النشطة وسطر «الأدوات» */
export function axisValueLabel(
  key: AxisKey,
  value: string | number,
  locale: "ar" | "en",
  providers: { id: number; name: string }[],
  t: { browseRateFrom: (n: string) => string },
): string {
  /* 🆕 T723 — عدّةُ قيمٍ: أسماؤها مفصولةً */
  if (String(value).includes(",")) {
    return axisValues(value)
      .map((x) => axisValueLabel(key, x, locale, providers, t))
      .join(locale === "en" ? ", " : "، ");
  }
  const v = String(value);
  switch (key) {
    case "g": {
      const x = BROWSE_GENRES.find((g) => g.slug === v);
      return x ? browseGenreName(x, locale) : v;
    }
    case "lang": {
      const x = BROWSE_LANGS.find((l) => l.code === v);
      return x ? browseLangName(x, locale) : v;
    }
    case "co": {
      const x = BROWSE_COUNTRIES.find((c) => c.code === v);
      return x ? browseCountryName(x, locale) : v;
    }
    case "p":
      return providers.find((x) => String(x.id) === v)?.name ?? v;
    case "era": {
      const x = BROWSE_ERAS.find((e) => e.slug === v);
      return x ? browseEraName(x, locale) : v;
    }
    case "rate":
      return t.browseRateFrom(v);
    case "tag": {
      const x = BROWSE_TAGS.find((e) => e.slug === v);
      return x ? browseTagName(x, locale) : v;
    }
    case "award": {
      const x = AWARDS.find((a) => a.slug === v);
      return x ? awardName(x, locale) : v;
    }
    case "st": {
      const x = BROWSE_STATUSES.find((e) => e.slug === v);
      return x ? browseStatusName(x, locale) : v;
    }
    case "se": {
      const x = BROWSE_SEASONS.find((e) => e.slug === v);
      return x ? browseSeasonName(x, locale) : v;
    }
    case "std": {
      const x = BROWSE_STUDIOS.find((e) => e.slug === v);
      return x ? browseStudioName(x, locale) : v;
    }
    case "cmp": {
      const x = BROWSE_COMPANIES.find((e) => e.slug === v);
      return x ? companyName(x, locale) : v;
    }
    case "net": {
      /* «إنتاج Netflix» — الكلمةُ تحت الشعار في الورقة، فالرقاقةُ تقولها كذلك */
      const x = BROWSE_NETWORKS.find((e) => e.slug === v);
      if (!x) return v;
      return locale === "en" ? `${companyName(x, locale)} Originals` : `إنتاج ${companyName(x, locale)}`;
    }
    case "len": {
      const x = BROWSE_LENGTHS.find((e) => e.slug === v);
      return x ? browseLengthName(x, locale) : v;
    }
  }
}

/** المحاورُ التي تنطبق على تبويبٍ — القواعدُ نفسُها التي في `DiscoverFilterSheet` الويب */
export function axesForTab(tab: CuratedTab): AxisKey[] {
  /* 🆕 D-1551 — «الطول» في الخانة الفارغة: حلقاتُ الأنمي ومواسمُ المسلسلات (الأفلامُ ثمانيةٌ فلا خانةَ فارغة) */
  if (tab === "anime") return ["g", "tag", "lang", "co", "p", "era", "rate", "se", "std", "len"];
  if (tab === "shows") return ["g", "tag", "lang", "co", "p", "era", "rate", "award", "st", "len", "net", "cmp"];
  return ["g", "tag", "lang", "co", "p", "era", "rate", "award", "cmp"];
}
