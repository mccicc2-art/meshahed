/**
 * ====== 🆕 T683 — نصُّ المحرّر لأخبار لوبز: الحقائقُ والحارس ======
 *
 * أحمد ١ ديسمبر: «طريقة أخبار لوبز سيئة ومملة … ليس فقط أخبار روبوت توقف وبدأ، لازم يصاغ بطريقة كاتب محتوى يسعى لإمتاع
 * المشاهد»، ثمّ «٢ أ»: يكتبها الذكاءُ الاصطناعيّ **بضوابط**. هذا الملفُّ هو الضوابط — خالصٌ بلا شبكة فيُختبر:
 *  - `newsFacts` تبني **الحقائقَ وحدَها** التي يُعطاها النموذج: لا شيءَ في النصّ إلّا منها.
 *  - `checkCopy` تردّ كلَّ نصٍّ ذكر رقماً أو اسماً لاتينيّاً ليس في الحقائق، أو خلا عنوانُه من اسم العمل، أو تجاوز طولَه، أو حمل
 *    عبارةً مستهلكة — فيبقى الخبرُ بسطره القديم (`newsLine`) بدل جملةٍ مخترَعة. الكاتبُ في `lib/newsWriter.ts`.
 *
 * ⚖️ قاعدةُ العنوان (مراجعةُ المحرّر قبل التصميم): **العنوانُ يحمل اسمَ العمل والخبر** فيُفهم في ثانيتين، **والطرافةُ في المقدّمة**.
 * والإلغاءُ بلا نكتة، والمصدرُ «بحسب X». الأرقامُ والأيّامُ يحسبها الكود لا النموذج.
 */

export type NewsCopyText = { h: string; k: string };
export type NewsCopySlide = { h: string; k: string };
export type NewsCopy = {
  ar: NewsCopyText;
  en?: NewsCopyText;
  /** خبرٌ كبير ⇒ شرائحُ ثلاث (أحمد «ج للأخبار الكبيرة») */
  big?: boolean;
  slides?: NewsCopySlide[];
  by: "ai";
  /** الحقائقُ التي كُتب منها النصّ — تُحفظ معه (الكاتب) فتقرأ البطاقةُ الموسمَ والتاريخَ والأيّامَ منها */
  facts?: NewsFacts;
};

/** ما يحتاجه بناءُ الحقائق من صفّ الخبر — شكلُ `news_posts` */
export type NewsRowLike = {
  kind: string;
  tmdb_id: number;
  media_type: "tv" | "movie";
  title: string;
  data: Record<string, unknown> | null;
  published_at: string;
};

/** ما يُضاف من TMDB ولوبز — كلُّه اختياريّ: غيابُه يعني أنّ النصَّ لا يذكره */
export type NewsExtras = {
  title_ar?: string | null;
  platform?: string | null;
  genres?: string[];
  seasons_aired?: number | null;
  year?: number | null;
  followers?: number | null;
};

export type NewsFacts = {
  type: string;
  media: "series" | "film";
  title: string;
  title_ar?: string;
  season?: number;
  date?: string;
  date_ar?: string;
  date_en?: string;
  weekday_ar?: string;
  days_until?: number;
  source?: string;
  platform?: string;
  status?: string;
  rank?: number;
  provider?: string;
  genres?: string[];
  seasons_aired?: number;
  year?: number;
  loopz_followers?: number;
};

const MONTHS_AR = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
const MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS_AR = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
const PROVIDERS: Record<number, string> = { 8: "Netflix", 9: "Prime Video", 337: "Disney+", 350: "Apple TV", 1899: "HBO Max" };

function str(v: unknown): string | undefined {
  return typeof v === "string" && v.trim() ? v.trim() : undefined;
}
function num(v: unknown): number | undefined {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

/** نوعُ الخبر بكلمةٍ يفهمها النموذج — «report» يتفرّع بحدثه */
export function newsType(kind: string, data: Record<string, unknown> | null): string {
  const d = data ?? {};
  if (kind === "report") return d.event === "renewed" ? "renewed" : d.event === "canceled" ? "canceled" : "delayed";
  if (kind === "status") return d.status === "Ended" ? "ended" : d.status === "Canceled" ? "canceled" : "returning";
  if (kind === "date") return d.from ? "date_moved" : "date_set";
  return kind;
}

/** الحقائق — والأيّامُ تُحسب هنا بتوقيت الرياض لا بيد النموذج */
export function newsFacts(row: NewsRowLike, x: NewsExtras = {}, now = Date.now()): NewsFacts {
  const d = row.data ?? {};
  const type = newsType(row.kind, d);
  const f: NewsFacts = { type, media: row.media_type === "tv" ? "series" : "film", title: row.title };
  if (x.title_ar && x.title_ar !== row.title) f.title_ar = x.title_ar;
  const season = num(d.season);
  if (season) f.season = season;
  const date = str(d.date) ?? str(d.to);
  if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
    const [y, m, dd] = date.split("-").map(Number);
    f.date = date;
    f.date_ar = `${dd} ${MONTHS_AR[m - 1]}`;
    f.date_en = `${MONTHS_EN[m - 1]} ${dd}`;
    f.weekday_ar = DAYS_AR[new Date(Date.UTC(y, m - 1, dd)).getUTCDay()];
    const today = new Date(now + 3 * 3600_000).toISOString().slice(0, 10);
    const days = Math.round((Date.UTC(y, m - 1, dd) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
    if (days >= 0) f.days_until = days;
  }
  const source = str(d.source);
  if (source) f.source = source;
  if (row.kind === "chart") f.rank = num(d.rank);
  if (row.kind === "provider") f.provider = PROVIDERS[Number(d.provider)] ?? undefined;
  if (x.platform) f.platform = x.platform;
  if (x.genres?.length) f.genres = x.genres.slice(0, 3);
  if (x.seasons_aired) f.seasons_aired = x.seasons_aired;
  if (x.year) f.year = x.year;
  if (x.followers && x.followers >= 5) f.loopz_followers = x.followers;
  for (const k of Object.keys(f) as (keyof NewsFacts)[]) if (f[k] === undefined) delete f[k];
  return f;
}

/** خبرٌ كبير: تجديدٌ أو إلغاءٌ أو صالاتٌ لعملٍ يتابعه خمسةٌ فأكثر من أعضاء لوبز */
export function isBigNews(f: NewsFacts): boolean {
  return (f.loopz_followers ?? 0) >= 5 && ["renewed", "canceled", "theatrical", "season_date"].includes(f.type);
}

const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";
const FA_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const western = (s: string) => s.replace(/[٠-٩]/g, (c) => String(AR_DIGITS.indexOf(c))).replace(/[۰-۹]/g, (c) => String(FA_DIGITS.indexOf(c)));

/** العباراتُ المستهلكة والمبالِغة (مراجعةُ المحرّر) — نصٌّ يحملها يُردّ */
export const BANNED = ["عاجل", "لن تصدق", "لن تصدّق", "إشارتك", "انفجار", "حصري", "الكل ينتظر", "صادم", "breaking", "you won't believe", "shocking"];

/**
 * 🆕 مراجعةُ الخادم — **ثغراتُ الحارس الأولى**: أرقامٌ بالحروف وأشهرٌ وأيّامٌ ومنصّاتٌ بالعربيّة لا يمسكها فحصُ الأرقام اللاتينيّة.
 * كلُّ كلمةٍ هنا تُقبل إن كانت قيمتُها في الحقائق وحدَها: «خامس» إن كان الموسمُ ٥ · «يناير» إن كان في التاريخ · «نتفليكس» إن كانت
 * المنصّةَ أو المصدر. ⚠️ أسماءُ الممثّلين المكتوبةُ بالعربيّة لا يمسكها فحصٌ آليّ — الوصيّةُ في التعليمات والمراجعةُ البشريّة تكملانها.
 */
const NUM_WORDS: [RegExp, number][] = [
  /* المركّبُ (خمسة عشر · ثلاثة عشر) يُردّ دائماً: لا حقيقةَ عندنا تُكتب به */
  [/(أحد|إحدى|اثنا|اثني|اثنتا|ثلاثة|ثلاث|أربعة|أربع|خمسة|خمس|ستة|ست|سبعة|سبع|ثمانية|ثماني|تسعة|تسع)\s+عشرة?/u, -1],
  [/(^|[\s«(])(واحد|واحدة|أول|الأول|الأولى|أولى)(?=$|[\s»).،,:؛])/u, 1],
  [/(^|[\s«(])(اثنان|اثنين|اثنتين|ثاني|الثاني|الثانية|ثانٍ|موسمين|الموسمين|عامين|حلقتين)(?=$|[\s»).،,:؛])/u, 2],
  [/(^|[\s«(])(ثلاث|ثلاثة|ثالث|الثالث|الثالثة)(?=$|[\s»).،,:؛])/u, 3],
  [/(^|[\s«(])(أربع|أربعة|رابع|الرابع|الرابعة)(?=$|[\s»).،,:؛])/u, 4],
  [/(^|[\s«(])(خمس|خمسة|خامس|الخامس|الخامسة)(?=$|[\s»).،,:؛])/u, 5],
  [/(^|[\s«(])(ست|ستة|سادس|السادس|السادسة)(?=$|[\s»).،,:؛])/u, 6],
  [/(^|[\s«(])(سبع|سبعة|سابع|السابع|السابعة)(?=$|[\s»).،,:؛])/u, 7],
  [/(^|[\s«(])(ثماني|ثمانية|ثامن|الثامن|الثامنة)(?=$|[\s»).،,:؛])/u, 8],
  [/(^|[\s«(])(تسع|تسعة|تاسع|التاسع|التاسعة)(?=$|[\s»).،,:؛])/u, 9],
  [/(^|[\s«(])(عشر|عشرة|عاشر|العاشر|العاشرة)(?=$|[\s»).،,:؛])/u, 10],
  [/(^|[\s«(])(عشرين|عشرون|ثلاثين|ثلاثون|أربعين|خمسين|مئة|مائة|ألف)(?=$|[\s»).،,:؛])/u, -1],
  [/\b(one|first)\b/i, 1], [/\b(two|second|twice)\b/i, 2], [/\b(three|third)\b/i, 3], [/\b(four|fourth)\b/i, 4], [/\b(five|fifth)\b/i, 5],
  [/\b(six|sixth)\b/i, 6], [/\b(seven|seventh)\b/i, 7], [/\b(eight|eighth)\b/i, 8], [/\b(nine|ninth)\b/i, 9], [/\b(ten|tenth)\b/i, 10],
  [/\b(eleven|twelve|thirteen|fifteen|twenty|thirty|hundred|thousand|dozen)\b/i, -1],
];
const MONTHS = [...MONTHS_AR, ...MONTHS_EN, "كانون", "شباط", "آذار", "نيسان", "أيار", "حزيران", "تموز", "آب", "أيلول", "تشرين"];
const WEEKDAYS = [...DAYS_AR, "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
/** منصّاتٌ وقنواتٌ معروفة بالحرفين — تُقبل إن كانت منصّةَ الخبر أو مصدرَه */
const PLATFORMS: [string, RegExp][] = [
  ["netflix", /نتفليكس|نتفلكس|netflix/i], ["shahid", /منصة شاهد|منصّة شاهد|shahid/i], ["prime", /برايم|أمازون|امازون|prime video|amazon/i],
  ["disney", /ديزني|disney/i], ["apple", /آبل|ابل|apple/i], ["hbo", /إتش بي أو|hbo|max\b/i], ["osn", /أو إس إن|osn/i],
  ["starzplay", /ستارز|starz/i], ["hulu", /هولو|hulu/i], ["paramount", /باراماونت|paramount/i], ["peacock", /بيكوك|peacock/i],
];
/** كلماتٌ لاتينيّةٌ عامّة في النصّ الإنجليزيّ لا تُعدّ أسماءً وإن بدأت بحرفٍ كبير */
const EN_STOP = new Set(["the", "a", "an", "and", "of", "in", "on", "at", "to", "for", "with", "its", "it", "is", "are", "season", "series", "film", "movie", "loopz", "netflix", "saudi", "arabia", "cinemas", "theaters", "theatres", "january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december", "sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "after", "back", "good", "news", "finally", "get", "mark", "your", "you", "this", "that", "here", "now", "new", "no", "yes", "one", "according", "via", "per", "can", "will", "who", "what", "when", "where", "why", "how", "ready", "time", "don't", "it's", "there", "so", "but", "if", "all", "more"]);

export type CopyCheck = { ok: true } | { ok: false; why: string };

/** توحيدُ الأسماء قبل المطابقة: الكيانات · & و and · الفواصلُ المقوّسة · التشكيلُ اللاتينيّ */
export function normName(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/\s*&\s*/g, " and ")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[’‘`´]/g, "'")
    .replace(/[«»"“”]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function allowedNumbers(f: NewsFacts): Set<number> {
  const out = new Set<number>();
  const walk = (v: unknown) => {
    if (typeof v === "number") out.add(v);
    else if (typeof v === "string") for (const m of western(v).match(/\d+(?:[.,]\d+)?/g) ?? []) out.add(Number(m.replace(",", ".")));
    else if (Array.isArray(v)) v.forEach(walk);
  };
  const { days_until: _skip, ...rest } = f;
  void _skip;
  Object.values(rest).forEach(walk);
  return out;
}

function latinTokens(f: NewsFacts): Set<string> {
  const words = [f.title, f.source, f.platform, f.provider, ...(f.genres ?? []), "loopz"].filter(Boolean).join(" ");
  return new Set(normName(words).split(/[^a-z0-9+']+/).filter(Boolean));
}

function checkText(t: NewsCopyText | undefined, f: NewsFacts, lang: "ar" | "en", limits: { h: number; k: number }, needTitle = true): string | null {
  if (!t || typeof t.h !== "string" || typeof t.k !== "string") return `${lang}:shape`;
  const h = t.h.trim();
  const k = t.k.trim();
  if (h.length < 3 || h.length > limits.h) return `${lang}:h-length`;
  if (k.length < 10 || k.length > limits.k) return `${lang}:k-length`;
  const both = `${h} ${k}`;
  if (/\p{Extended_Pictographic}/u.test(both)) return `${lang}:emoji`;
  if (/https?:|www\.|[@#]/i.test(both)) return `${lang}:link`;
  if ((both.match(/[!؟?]/g) ?? []).length > 1) return `${lang}:punctuation`;
  const low = both.toLowerCase();
  if (BANNED.some((b) => low.includes(b.toLowerCase()))) return `${lang}:banned`;
  /* العنوانُ يسمّي العمل — بأيِّ اسمٍ من أسمائه بعد التوحيد */
  if (needTitle) {
    const names = [f.title, f.title_ar].filter((x): x is string => !!x).map(normName);
    if (!names.some((n) => normName(h).includes(n))) return `${lang}:title-missing`;
  }
  /* الأرقام: كلُّ رقمٍ (والعشريُّ رقمٌ واحد) من الحقائق، ولا أرقامَ من أنظمةٍ أخرى */
  const w = western(both);
  if (/[^\d\P{Nd}]/u.test(w)) return `${lang}:digits`;
  const nums = allowedNumbers(f);
  for (const m of w.match(/\d+(?:[.,]\d+)?/g) ?? []) if (!nums.has(Number(m.replace(",", ".")))) return `${lang}:number:${m}`;
  /* الأرقامُ بالحروف والترتيبيّة: قيمتُها في الحقائق — وما لا قيمةَ محدّدةً له (عشرين · مئة) يُردّ */
  const textNoTitle = normName(both).replace(normName(f.title), " ");
  for (const [re, v] of NUM_WORDS) if (re.test(textNoTitle) && (v < 0 || !nums.has(v))) return `${lang}:number-word`;
  /* الأشهرُ والأيّام: ما في تاريخ الخبر وحدَه */
  const dateText = [f.date_ar, f.date_en, f.weekday_ar].filter(Boolean).join(" ");
  for (const m of [...MONTHS, ...WEEKDAYS]) if (both.includes(m) && !dateText.includes(m)) return `${lang}:date-word:${m}`;
  /* المنصّات: منصّةُ الخبر أو مصدرُه وحدَهما */
  const src = normName([f.platform, f.provider, f.source].filter(Boolean).join(" "));
  for (const [, re] of PLATFORMS) if (re.test(textNoTitle) && !re.test(src)) return `${lang}:platform`;
  /* اللاتينيّ: كلُّ كلمةٍ لاتينيّةٍ في العربيّ من الحقائق، وفي الإنجليزيّ كلُّ اسمٍ بحرفٍ كبير لا في أوّل الجملة */
  const tokens = latinTokens(f);
  if (lang === "ar") {
    for (const word of both.match(/[A-Za-z][A-Za-z'’]*/g) ?? []) if (!tokens.has(normName(word))) return `ar:latin:${word}`;
  } else {
    const sentences = `${h}.\n${k}`.split(/(?<=[.!?:;—-])\s+|\n/);
    for (const sen of sentences) {
      const words = sen.match(/[A-Za-z][A-Za-z'’]*/g) ?? [];
      words.forEach((word, i) => {
        if (i === 0) return;
        const n = normName(word);
        if (/^[A-Z]/.test(word) && !tokens.has(n) && !EN_STOP.has(n)) throw new Error(`en:name:${word}`);
      });
    }
  }
  return null;
}

/** حارسُ النصّ — أوّلُ عيبٍ يردّه كلَّه، فيبقى الخبرُ بسطره القديم */
export function checkCopy(raw: unknown, f: NewsFacts, big = false): CopyCheck {
  try {
    if (typeof raw !== "object" || raw === null) return { ok: false, why: "shape" };
    const c = raw as Partial<NewsCopy>;
    const ar = checkText(c.ar, f, "ar", { h: 70, k: 170 });
    if (ar) return { ok: false, why: ar };
    if (c.en !== undefined) {
      /* عملٌ اسمُه عربيٌّ وحدَه: العنوانُ الإنجليزيّ لا يُطالَب به (لا اسمَ لاتينيّاً يُكتب) */
      const latinTitle = /[A-Za-z]/.test(f.title);
      const en = checkText(c.en, f, "en", { h: 90, k: 200 }, latinTitle);
      if (en) return { ok: false, why: en };
    }
    if (big) {
      if (!Array.isArray(c.slides) || c.slides.length !== 3) return { ok: false, why: "slides" };
      for (const sl of c.slides) {
        const bad = checkText(sl, f, "ar", { h: 40, k: 200 }, false);
        if (bad) return { ok: false, why: `slide:${bad}` };
      }
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, why: (e as Error).message };
  }
}

/** ما يُعطى النموذج: الحقائقُ بلا ما يتقادم (الأيّامُ الباقية تُحسب عند العرض لا عند الكتابة — مراجعةُ الخادم ١) */
export function factsForModel(f: NewsFacts): NewsFacts {
  const { days_until: _d, ...rest } = f;
  void _d;
  return { ...rest, title: rest.title.slice(0, 120), ...(rest.source ? { source: rest.source.slice(0, 60) } : {}) };
}

/** الأيّامُ الباقية حتى تاريخٍ بتوقيت الرياض — تُحسب عند كلّ عرض */
export function daysUntil(date: string | undefined, now = Date.now()): number | undefined {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return undefined;
  const today = new Date(now + 3 * 3600_000).toISOString().slice(0, 10);
  const d = Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  return d >= 0 ? d : undefined;
}

/** ما يُحفظ: النصُّ منقّحاً بمسافاته — وما لم يُطلب لا يُحفظ */
export function cleanCopy(raw: NewsCopy, big: boolean): NewsCopy {
  const t = (x: NewsCopyText): NewsCopyText => ({ h: x.h.trim().replace(/\s+/g, " "), k: x.k.trim().replace(/\s+/g, " ") });
  return {
    ar: t(raw.ar),
    ...(raw.en ? { en: t(raw.en) } : {}),
    ...(big && raw.slides ? { big: true, slides: raw.slides.map(t) } : {}),
    by: "ai",
  };
}
