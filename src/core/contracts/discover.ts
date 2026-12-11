import type { DiscoverCard } from "./home";

/**
 * ====== عقدُ «اكتشف» الأصليّ — Phase 11-C · C1 (D-955) ======
 *
 * صفٌّ منسَّقٌ واحدٌ لكلِّ نداء (`GET /api/v1/discover/rail?tab=&key=`): الشاشةُ
 * تطلب الصفوفَ متوازيةً وترسم كلَّ صفٍّ حين يصل — **وهو ما تفعله الصفحةُ
 * بـ`Suspense`**، لا موجةٌ واحدةٌ تنتظر أبطأَ نداءِ TMDB.
 */
export type CuratedRailKey = "cinemas" | "airing" | "popular" | "top10-movie" | "top10-tv" | "top50-movie" | "top50-tv" | "soon";
export type CuratedTab = "shows" | "movies" | "anime";

export type CuratedCard = DiscoverCard & {
  /** تقييمُ IMDb إن عُرف (`withImdbRatings`/`attachImdbRatings`) — يُطبع بمنزلة */
  imdb_rating: number | null;
  /** تاريخُ الصدور الكامل — لصفّ «قريباً» (العدّ التنازليّ يُحسب في الشاشة) */
  date: string | null;
  /** 🆕 D-1226 — خلفيّةُ العمل من ردّ TMDB نفسِه: التطبيقُ يبدأ تحميلَها لحظةَ لمس البطاقة لا بعد وصول صفحة العمل
      (كانت تظهر ~٢٫٣ث بعد الضغطة). اختياريٌّ: ردٌّ قديمٌ في الكاش أو بابٌ لا يملكها يعمل كما كان */
  backdrop_path?: string | null;
};

export type CuratedRailPayload = {
  key: CuratedRailKey;
  tab: CuratedTab;
  /** D-992 — عنوانٌ يفرضه الخادم (صفُّ الجائزة: اسمُها)؛ `null` = عنوانُ المفتاح المعتاد */
  title?: string | null;
  /** مرتَّبٌ بالأرقام (أفضل ١٠ · أفضل ٢٥) أم لا (السينما · الشائع · قريباً) */
  ranked: boolean;
  /** منطقةُ السينما (`cinemas` وحدَه) — لسطر «في سينمات …» */
  region: string | null;
  /** بابُ «عرض الكلّ» في الويب إن وُجد (`sectionHref`) */
  see_all: string | null;
  items: CuratedCard[];
};

/* ====== قسمُ السينما — T512 (٢٢ نوفمبر ٢٠٢٦) ====== */
/** منشأُ الفيلم لرقاقات القسم — «الكل · عربي · أجنبي» */
export type CinemaOrigin = "arabic" | "foreign";

/** بطاقةُ فيلمٍ في قسم السينما — بطاقةُ الصفّ نفسُها ومعها ما تحتاجه الرقاقاتُ وشارةُ التاريخ */
export type CinemaCard = CuratedCard & {
  origin: CinemaOrigin;
  /** تاريخُ نزوله في السعودية (YYYY-MM-DD) — شارةُ «قريباً»؛ `null` في المعروض */
  sa_date: string | null;
  /** 🆕 T620 (س٦٧) — في «قريباً»: الفيلمُ عُرض من قبل وهذا عودتُه إلى الصالات (نسخةٌ ممتدّة أو ذكرى). غائبٌ في خادمٍ أقدم = لا */
  rerelease?: boolean;
};

/**
 * `GET /api/v1/cinema` — **الحالتان في ردٍّ واحد**: تبديلُ «الآن ⇄ قريباً» من قائمة العنوان لا ينتظر نداءً ثانياً.
 * ⚠️ **لا أسماءَ صالاتٍ هنا** (أحمد: «لا تحط اسامي صالات السينما حاليا فقط الاعمال») — حتى نحصل على إذنها.
 */
export type CinemaPayload = {
  now: CinemaCard[];
  soon: CinemaCard[];
};

/* ====== الصفوفُ الشخصيّة — C2 (D-955) ====== */
export type PersonalCard = CuratedCard & {
  /** سببُ الاقتراح («من «X»» · «من أنواعك المفضّلة») — «مقترحٌ لك» وحدَه */
  note: string | null;
};

/** `GET /api/v1/discover/personal?tab=` — `private, no-store`؛ للمسجَّل وحدَه */
export type PersonalRailsPayload = {
  tab: CuratedTab;
  foryou: PersonalCard[];
  myrows: { key: string; title: string; items: CuratedCard[]; see_all: string }[];
  artists: CuratedCard[];
  artists_see_all: string | null;
  /** الفلاترُ المحفوظة لهذا القسم — رقاقاتٌ تفتح `/news?<q>&tab=` باباً */
  filters: { name: string; q: string }[];
};

/* ====== تبويبُ «القوائم» — C3 (D-955) ====== */
import type { LibraryListCard } from "./library";

/** `GET /api/v1/discover/lists` — موجةُ `ListsDiscovery` في ردٍّ واحد؛ الفلترةُ (لوبز/المجتمع) في الشاشة */
export type DiscoverListsPayload = {
  for_you: LibraryListCard[];
  trending: LibraryListCard[];
  community: LibraryListCard[];
  /** العوالمُ المنسَّقة — كلُّ عالمٍ صفٌّ من بطاقات لوبز، و«الكل» يفتح `/news?tab=lists&fr=` */
  franchises: { slug: string; name: string; see_all: string; sets: LibraryListCard[] }[];
  /** 🆕 T934 — صفّا «الأعمال الأصليّة» و«الاستوديوهات» تحت «TOP» — اختياريٌّ: الإصداراتُ القديمةُ من التطبيق لا تقرؤه */
  studio_rails?: { originals: StudioRailCard[]; studios: StudioRailCard[] };
};

/** 🆕 T934 — بطاقةُ استوديو أو «أعمالٍ أصليّة»: قسمُ «الأكثر شهرة» مصفّىً (`href`)، لا قائمةً في القاعدة — فالمشاركةُ وحدَها */
export type StudioRailCard = {
  slug: string;
  kind: "net" | "cmp";
  /** «إنتاج Netflix» للأصليّة، واسمُ الاستوديو كما هو */
  name: string;
  logo: string | null;
  mono: boolean;
  cover: boolean;
  media: "tv" | "movie";
  posters: string[];
  count: number;
  count_label: string;
  /** مسارُ الويب: `/discover/most-popular?m=…&net|cmp=…` — والتطبيقُ يحوّله إلى شاشة القسم */
  href: string;
};

/* ====== صفُّ التريلرات — D-958 (١٤ سبتمبر ٢٠٢٦) ====== */
/** بطاقةُ تريلر للشاشة الأصليّة: خلفيّةٌ وعنوانٌ ومفتاحُ يوتيوب — **لا مشغّلَ أصليّاً** (قرارُ C3)؛ الضغطُ بابٌ إلى `/trailers?at=` */
export type TrailerCard = {
  kind: "tv" | "movie";
  id: number;
  title: string;
  year: string;
  genre: string | null;
  /** نسبةُ العمل («أمريكي») — السطرُ الثاني كما في بطاقة الويب (D-729) */
  country: string | null;
  /** مسارُ الملصق الخام — لـ«مكتبتي» (`track/follow` يخزّن ما يُرسم، D-718) */
  poster_path: string | null;
  /** خلفيّةُ TMDB الكاملة (`w780`) — وإن غابت فمصغّرةُ يوتيوب تُبنى من المفتاح في الشاشة */
  backdrop: string | null;
  video_key: string;
  /**
   * 🆕 **بدائلُ المقطع مرتّبةً** (D-959) — **`videoKeys` من `TrailerItem` كما هي**
   * (D-743: الأوّلُ هو `video_key` نفسُه): المشغّلُ الأصليُّ يجرّب التاليَ حين
   * يرفض يوتيوب الأوّل (حجبٌ بلديٌّ أو تعطيلُ تضمين) — **والحجبُ يُكتشف لا
   * يُتوقّع**، والصفحةُ الويبيّة تفعل هذا منذ D-756.
   */
  video_keys: string[];
  /** بابُ المشغّل الويبي لهذه البطاقة (`/trailers?scope=&at=`) — احتياطُ D-959 حين تُرفض المفاتيحُ كلُّها */
  href: string;
};

/** `GET /api/v1/discover/trailers?tab=` — `private`؛ مفتوحٌ للضيف كالصفحة؛ الصامتُ عند الفشل صفٌّ فارغ */
export type TrailersRailPayload = {
  tab: CuratedTab;
  /** بابُ «الكل» (`/trailers?scope=`) */
  see_all: string;
  items: TrailerCard[];
};

/** `GET /api/v1/discover/providers?tab=` — منصّاتُ الاشتراك لورقة الفلاتر الأصليّة (D-992) */
export type ProvidersPayload = { region: string; providers: { id: number; name: string; logo_path: string | null }[] };

/**
 * 🆕 T722 — `GET /api/v1/discover/filter-art?tab=` — صورُ دوائر ورقة «التصفية»: مسارُ ملصقٍ لكلِّ خيار (المفتاحُ قيمةُ الخيار
 * نفسُها في الرابط). التصنيفُ من أعمالك أوّلاً ثمّ الأشهر؛ والموضوعُ والبلدُ والحقبةُ من الأشهر. خيارٌ بلا صورةٍ غائبٌ من الخريطة.
 */
export type FilterArtPayload = {
  g: Record<string, string>;
  tag: Record<string, string>;
  co: Record<string, string>;
  era: Record<string, string>;
};

/** `POST /api/v1/me/prefs/saved-filters` — حفظُ فلترٍ أو حذفُه (D-993) */
export type SavedFilterBody = { name?: string; section?: string; q?: string; remove?: string };
export type SavedFilterResult = { ok: boolean; needsPlus?: true; filters: { id: string; name: string; section: string; q: string }[] };

/** `GET /api/v1/discover/section` — شبكةُ «الكلّ» لصفٍّ (D-994) */
export type SectionPayload = {
  section: string;
  media: "movie" | "tv" | "anime";
  page: number;
  has_more: boolean;
  /** 🆕 T810 — مرتَّبٌ بالأرقام (أفضل ١٠ · أفضل ٢٥/٥٠) فيُرقَّم في «الكلّ» كما في صفّه. اختياريٌّ: ردٌّ قديمٌ في الكاش بلا أرقام */
  ranked?: boolean;
  items: CuratedCard[];
};

/** `GET /api/v1/discover/view` — تفضيلاتُ «عرض» (D-997) */
export type DiscoverViewPayload = {
  tabs: { key: string; hidden: boolean }[];
  /** رموزٌ بشكل `tab:key` (`railToken`) */
  hidden_rails: string[];
  /** صفوفُ «المسلسلات» — لغلافٍ أقدم يقرأ قائمةً واحدة (قبل D-1304) */
  my_rows: { genre: string; tag: string | null }[];
  /** 🆕 D-1304 — صفوفُك لكلِّ تبويب. اختياريٌّ: حمولةٌ محفوظةٌ من قبل لا تحمله */
  my_rows_by_tab?: Record<"shows" | "movies" | "anime", { genre: string; tag: string | null }[]>;
  /** 🆕 D-1488 — بطاقةُ «اختر أنواعك المفضّلة» آخرَ «اكتشف» (انتقلت من الرئيسية): لمن لم يختر أنواعاً. اختياريّ */
  pick_genres_hint?: boolean;
};
/** `POST /api/v1/me/prefs/my-rows` */
/** `tab` (D-1304): التبويبُ الذي تُكتب صفوفُه؛ غيابُه = الثلاثةُ معاً (غلافٌ أقدم) */
export type MyRowsBody = { rows: { genre: string; tag: string | null }[]; tab?: "shows" | "movies" | "anime" };

/* ====== 🆕 T934 — ورقةُ «تصفية القوائم» ====== */
export type ListsFilterType = "curated" | "community" | "top" | "worlds" | "awards" | "directors" | "originals" | "studios";
/** محاورُ الورقة — وهي أسماءُ معاملات الرابط نفسُها (`/api/v1/discover/lists/filter?type=…`) */
export type ListsFilterQuery = {
  type: ListsFilterType | null;
  /** سياقُ النوع: العالمُ أو المخرجُ أو الجائزةُ أو المنصّةُ أو الاستوديو */
  ctx: string | null;
  /** slug التصنيف (`BROWSE_GENRES`) */
  g: string | null;
  src: "following" | "saved" | null;
  has: "tv" | "movie" | "anime" | null;
  prog: "started" | "not" | "finished" | null;
  size: "s" | "m" | "l" | null;
  sort: "saved" | "active" | "newest" | "rated" | null;
};
export type ListsFilterPayload = { lists: LibraryListCard[]; studios: StudioRailCard[] };

const LF_TYPES: readonly ListsFilterType[] = ["curated", "community", "top", "worlds", "awards", "directors", "originals", "studios"];
const pick = <T extends string>(v: string | null | undefined, xs: readonly T[]): T | null => (v && (xs as readonly string[]).includes(v) ? (v as T) : null);

/** قراءةُ المحاور من معاملاتٍ — المجهولُ يسقط إلى «الكل» */
export function parseListsFilter(get: (k: string) => string | null | undefined): ListsFilterQuery {
  const type = pick(get("type"), LF_TYPES);
  const ctx = get("ctx");
  return {
    type,
    ctx: type && ctx && /^[a-z0-9-]{1,40}$/.test(ctx) ? ctx : null,
    g: get("g") && /^[a-z0-9-]{1,30}$/.test(get("g")!) ? get("g")! : null,
    src: pick(get("src"), ["following", "saved"] as const),
    has: pick(get("has"), ["tv", "movie", "anime"] as const),
    prog: pick(get("prog"), ["started", "not", "finished"] as const),
    size: pick(get("size"), ["s", "m", "l"] as const),
    sort: pick(get("sort"), ["saved", "active", "newest", "rated"] as const),
  };
}

export function listsFilterActive(q: ListsFilterQuery): boolean {
  return Object.values(q).some((v) => v !== null);
}

/** المعاملاتُ من المحاور — بلا الفارغ */
export function listsFilterQs(q: ListsFilterQuery): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) if (v) p.set(k, v);
  return p.toString();
}

export const EMPTY_LISTS_FILTER: ListsFilterQuery = { type: null, ctx: null, g: null, src: null, has: null, prog: null, size: null, sort: null };

/** 🆕 T934 — أسماءُ المحاور في رابط صفحة الويب (`/news?tab=lists&lt=…`): مسبوقةٌ بـ`l` كي لا تلتبس بمحاور الأعمال (`g` تصنيفُ الأعمال) */
export const LF_URL_KEYS: Record<keyof ListsFilterQuery, string> = { type: "lt", ctx: "lc", g: "lg", src: "lsr", has: "lh", prog: "lp", size: "ln", sort: "lo" };
export function listsFilterFromUrl(get: (k: string) => string | null | undefined): ListsFilterQuery {
  const rev = Object.fromEntries(Object.entries(LF_URL_KEYS).map(([k, v]) => [k, v])) as Record<string, string>;
  return parseListsFilter((k) => get(rev[k]));
}
export function listsFilterUrlQs(q: ListsFilterQuery): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) if (v) p.set(LF_URL_KEYS[k as keyof ListsFilterQuery], v);
  return p.toString();
}
