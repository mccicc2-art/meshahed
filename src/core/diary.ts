/**
 * ====== «يوميات» — قواعدُ الشاشة الخالصة (🆕 T936، أحمد ١٢ ديسمبر: «نفذ و اعتمد اليوميات») ======
 *
 * التصميمُ المعتمد (diary12): **قائمةٌ وحدَها** — سطرٌ لكلِّ عمل، ومربّعُ التاريخ مرّةً لليوم، ورأسٌ لكلِّ شهر بحصيلته،
 * وبجانب التقييم بترتيبٍ ثابت: ★ ← الشعور ← القلب ← المراجعة (ثلاثةُ خطوط) ← الإعادة. الأيّامُ الفارغةُ لا تُرسم.
 * والقواعدُ هنا لا في المكوّن كي تُختبر وحدَها، ولا استيرادَ إلّا الأنواع — الخادمُ والتطبيقُ يقرآنها (القاعدة ٣).
 */
import type { Locale } from "./i18n";
import type { Feeling } from "./ratingExtras";

/** صفُّ السلك — مشاهدةُ حلقةٍ واحدةٍ أو فيلمٍ واحد، بما يخصّها من رأي العضو */
export type DiaryWire = {
  at: string;
  media_type: "tv" | "movie";
  tmdb_id: number;
  title: string;
  poster: string | null;
  season: number | null;
  episode: number | null;
  runtime: number | null;
  /** تقييمُ الحلقة للمسلسل، وتقييمُ الفيلم للفيلم — من عشرة */
  rating: number | null;
  feeling: Feeling | null;
  /** كتب عنها مراجعةً (نصّاً أو صوراً) */
  reviewed: boolean;
  /** العملُ في قائمة المفضّلة */
  fav: boolean;
  /** مشاهدةٌ في دورة إعادة (`follows.rewatch_started_at`) — للمسلسلات وحدَها */
  rewatch: boolean;
  anime: boolean;
};

/** `GET /api/v1/me/diary?before=` — صفحةٌ من الأحدث إلى الأقدم، و`next` بابُ التالية (`null` = انتهى السجلّ) */
export type DiaryPayload = { items: DiaryWire[]; next: string | null };
/** 🆕 T975 — `GET /me/diary?years=1`: سنواتُ السجلّ التي فيها مشاهدة، من الأحدث (دوائرُ «السنة» في الفلتر) */
export type DiaryYearsPayload = { years: number[] };

export type DiaryType = "all" | "tv" | "movie" | "anime";
export type DiaryOnly = "rated" | "reviewed" | "rewatch";
/**
 * 🆕 T975 (أحمد ١٢ ديسمبر «فلتر أ» — بطريقة فلتر «اكتشف»): فقط · الشعور · السنة · التقييم · الترتيب.
 * السنةُ والترتيبُ **من الخادم** (`?year=` · `?order=asc`) — سجلٌّ طويلٌ لا يُحمَّل كلُّه ليُعرض أقدمُه؛ والباقي في الجهاز.
 */
export type DiaryOrder = "desc" | "asc";
export type DiaryFilter = { type: DiaryType; only: DiaryOnly[]; feel: Feeling[]; minRate: number | null; year: number | null; order: DiaryOrder };
export const DIARY_ALL: DiaryFilter = { type: "all", only: [], feel: [], minRate: null, year: null, order: "desc" };
/** درجاتُ «التقييم» في الفلتر — «٦ فأعلى» … «١٠» */
export const DIARY_RATES = [6, 8, 9, 10] as const;

/** سطرٌ مرسوم: حلقاتُ المسلسل الواحد في اليوم الواحد سطرٌ واحد */
export type DiaryLine = {
  key: string;
  day: string;
  at: string;
  mediaType: "tv" | "movie";
  tmdbId: number;
  title: string;
  poster: string | null;
  eps: { s: number; e: number }[];
  runtime: number;
  rating: number | null;
  feeling: Feeling | null;
  reviewed: boolean;
  fav: boolean;
  rewatch: boolean;
  anime: boolean;
};

export type DiaryMonth = { key: string; days: { key: string; lines: DiaryLine[] }[] };

/** مفتاحُ اليوم بساعة القارئ */
export function localDay(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * **الدمج**: الصفوفُ مرتّبةٌ من الأحدث، فأوّلُ حلقةٍ يُرى بها المسلسلُ في يومٍ هي رأسُ سطره؛ وما يليها يُضاف إليه.
 * **والرأيُ رأيُ أحدث حلقةٍ قيّمها** في السطر (التقييمُ والشعور)، والمراجعةُ والإعادةُ إن صدقتا على أيِّ حلقةٍ فيه.
 */
export function buildLines(rows: DiaryWire[]): DiaryLine[] {
  const out: DiaryLine[] = [];
  const at = new Map<string, number>();
  const rateAt = new Map<number, string>();
  const feelAt = new Map<number, string>();
  for (const r of rows) {
    const day = localDay(r.at);
    const ep = r.media_type === "tv" && r.season != null && r.episode != null ? { s: r.season, e: r.episode } : null;
    const k = `${day}|${r.media_type}|${r.tmdb_id}`;
    const i = r.media_type === "tv" ? at.get(k) : undefined;
    if (i === undefined) {
      if (r.media_type === "tv") at.set(k, out.length);
      if (r.rating != null) rateAt.set(out.length, r.at);
      if (r.feeling != null) feelAt.set(out.length, r.at);
      out.push({
        key: `${k}|${r.at}|${out.length}`,
        day,
        at: r.at,
        mediaType: r.media_type,
        tmdbId: r.tmdb_id,
        title: r.title,
        poster: r.poster,
        eps: ep ? [ep] : [],
        runtime: r.runtime ?? 0,
        rating: r.rating,
        feeling: r.feeling,
        reviewed: r.reviewed,
        fav: r.fav,
        rewatch: r.rewatch,
        anime: r.anime,
      });
      continue;
    }
    const h = out[i];
    /* 🆕 T975 (المراجع) — «الأقدم أوّلاً» يجعل رأسَ السطر أقدمَ حلقة: الرأيُ رأيُ أحدثِ حلقةٍ قالته بالوقت، لا بترتيب الوصول */
    const ra = rateAt.get(i) ?? "";
    const fa = feelAt.get(i) ?? "";
    const rNew = r.rating != null && (h.rating == null || r.at > ra);
    const fNew = r.feeling != null && (h.feeling == null || r.at > fa);
    if (rNew) rateAt.set(i, r.at);
    if (fNew) feelAt.set(i, r.at);
    out[i] = {
      ...h,
      eps: ep ? [...h.eps, ep] : h.eps,
      runtime: h.runtime + (r.runtime ?? 0),
      rating: rNew ? r.rating : h.rating,
      feeling: fNew ? r.feeling : h.feeling,
      reviewed: h.reviewed || r.reviewed,
      rewatch: h.rewatch || r.rewatch,
    };
  }
  return out;
}

export function keepLine(l: DiaryLine, f: DiaryFilter): boolean {
  if (f.type === "anime" ? !l.anime : f.type === "tv" ? l.mediaType !== "tv" || l.anime : f.type === "movie" ? l.mediaType !== "movie" || l.anime : false) return false;
  for (const o of f.only) {
    if (o === "rated" && l.rating == null) return false;
    if (o === "reviewed" && !l.reviewed) return false;
    if (o === "rewatch" && !l.rewatch) return false;
  }
  return true;
}

/**
 * الفلترُ على **المشاهدة الواحدة** قبل الدمج: «ما قيّمته» يُبقي الحلقاتِ المقيَّمةَ وحدَها، فسطرٌ دمج خمسَ حلقاتٍ قُيّمت
 * منها واحدةٌ يقول «الحلقة 4» لا «الحلقات 1–5»، وحصيلةُ الشهر تعدّ ما يُرى لا ما خلفه.
 */
export function keepWire(r: DiaryWire, f: DiaryFilter): boolean {
  if (f.type === "anime" ? !r.anime : f.type === "tv" ? r.media_type !== "tv" || r.anime : f.type === "movie" ? r.media_type !== "movie" || r.anime : false) return false;
  for (const o of f.only) {
    if (o === "rated" && r.rating == null) return false;
    if (o === "reviewed" && !r.reviewed) return false;
    if (o === "rewatch" && !r.rewatch) return false;
  }
  /* T975 — الشعورُ أيٌّ ممّا اختير (أو)، والتقييمُ حدٌّ أدنى؛ والسنةُ احتياطٌ في الجهاز فوق ما قصّه الخادم بتوقيت غرينتش */
  if (f.feel.length && !(r.feeling && f.feel.includes(r.feeling))) return false;
  if (f.minRate != null && (r.rating == null || r.rating < f.minRate)) return false;
  if (f.year != null && new Date(r.at).getFullYear() !== f.year) return false;
  return true;
}

/** ما يُطلب من الخادم — مفتاحُ الاستعلام وعنوانُه معاً، فتبديلُ السنة أو الترتيب سجلٌّ جديدٌ لا تصفيةُ ما حُمِّل */
export function diaryServerKey(f: DiaryFilter): string {
  return `${f.year ?? ""}|${f.order}`;
}

/** العددُ على رمز الفلتر: ما في الورقة وحدَها — النوعُ له أزرارُه الظاهرة في الشاشة */
export function sheetCount(f: DiaryFilter): number {
  return f.only.length + f.feel.length + (f.minRate != null ? 1 : 0) + (f.year != null ? 1 : 0) + (f.order !== "desc" ? 1 : 0);
}

export function filterCount(f: DiaryFilter): number {
  return (f.type === "all" ? 0 : 1) + sheetCount(f);
}

/** أشهرٌ فأيّامٌ فأسطر — بترتيب الوصول (الأحدثُ أوّلاً) */
export function groupMonths(lines: DiaryLine[]): DiaryMonth[] {
  const months: DiaryMonth[] = [];
  for (const l of lines) {
    const mk = l.day.slice(0, 7);
    let m = months[months.length - 1];
    if (!m || m.key !== mk) {
      m = { key: mk, days: [] };
      months.push(m);
    }
    let d = m.days[m.days.length - 1];
    if (!d || d.key !== l.day) {
      d = { key: l.day, lines: [] };
      m.days.push(d);
    }
    d.lines.push(l);
  }
  return months;
}

/** العددُ مع معدوده بلا تنوين (أحمد ٢٨ نوفمبر): ١ و٢ كلمة، ٣–١٠ جمع، ١١ فما فوق مفرد */
export function counted(n: number, locale: Locale, one: string, two: string, few: string, many: string, en: [string, string]): string {
  if (locale === "en") return `${n} ${n === 1 ? en[0] : en[1]}`;
  if (n === 1) return one;
  if (n === 2) return two;
  const r = n % 100;
  return `${n} ${r >= 3 && r <= 10 ? few : many}`;
}

export function episodesWord(n: number, locale: Locale): string {
  return counted(n, locale, "حلقة واحدة", "حلقتان", "حلقات", "حلقة", ["episode", "episodes"]);
}
export function filmsWord(n: number, locale: Locale): string {
  return counted(n, locale, "فيلم واحد", "فيلمان", "أفلام", "فيلم", ["film", "films"]);
}

/** حلقاتُ السطر بلا تكرار (حلقةٌ أُعيدت مشاهدتُها في اليوم نفسه تُعدّ مرّة) */
export function epCount(l: DiaryLine): number {
  return new Set(l.eps.map((x) => `${x.s}-${x.e}`)).size;
}

/** حصيلةُ الشهر: «23 حلقة · فيلمان» */
export function monthTotals(m: DiaryMonth, locale: Locale): string {
  let eps = 0;
  let films = 0;
  for (const d of m.days)
    for (const l of d.lines) {
      if (l.mediaType === "movie") films += 1;
      else eps += Math.max(1, epCount(l));
    }
  return [eps ? episodesWord(eps, locale) : null, films ? filmsWord(films, locale) : null].filter(Boolean).join(" · ");
}

/** 🆕 T962 (أحمد ١٢ ديسمبر: «نوفمبر ما يحتاج تكتب السنة، الشهر يكفي») — السنةُ لشهرٍ من سنةٍ غير الحاليّة وحدَه، فلا يلتبس ديسمبران */
export function monthLabel(key: string, locale: Locale, thisYear = new Date().getFullYear()): string {
  const [y, m] = key.split("-").map(Number);
  return new Intl.DateTimeFormat(locale === "ar" ? "ar-u-nu-latn" : "en", y === thisYear ? { month: "long" } : { month: "long", year: "numeric" }).format(new Date(y, (m ?? 1) - 1, 1));
}

/** مربّعُ التاريخ: الرقمُ واسمُ اليوم القصير («جمعة» بلا «ال»، و«Fri») */
export function dayBox(key: string, locale: Locale): { n: string; wd: string } {
  const [y, m, d] = key.split("-").map(Number);
  const date = new Date(y, (m ?? 1) - 1, d ?? 1);
  const wd = new Intl.DateTimeFormat(locale === "ar" ? "ar" : "en", { weekday: locale === "ar" ? "long" : "short" }).format(date);
  return { n: String(d), wd: locale === "ar" ? wd.replace(/^ال/, "") : wd };
}

/**
 * سطرُ الحلقات تحت الاسم: «الموسم 1 · الحلقتان 4–5». المدى للمتّصل في موسمٍ واحد، والعددُ لما سواه.
 * الفيلم: «فيلم».
 */
export function subLine(l: DiaryLine, locale: Locale): string {
  const en = locale === "en";
  if (l.mediaType === "movie") return en ? "Film" : "فيلم";
  if (!l.eps.length) return "";
  const seasons = [...new Set(l.eps.map((x) => x.s))];
  if (seasons.length > 1) {
    const lo = Math.min(...seasons);
    const hi = Math.max(...seasons);
    return en ? `S${lo}–${hi} · ${episodesWord(epCount(l), locale)}` : `المواسم ${ltr(`${lo}–${hi}`)} · ${episodesWord(epCount(l), locale)}`;
  }
  const s = seasons[0];
  const nums = [...new Set(l.eps.map((x) => x.e))].sort((a, b) => a - b);
  const head = en ? `S${s}` : `الموسم ${s}`;
  if (nums.length === 1) return en ? `${head} · E${nums[0]}` : `${head} · الحلقة ${nums[0]}`;
  const run = nums[nums.length - 1] - nums[0] === nums.length - 1;
  if (!run) return `${head} · ${episodesWord(nums.length, locale)}`;
  const range = `${nums[0]}–${nums[nums.length - 1]}`;
  if (en) return `${head} · E${range}`;
  /* 🆕 T962 (مراجعةُ التصميم): الشرطةُ بين رقمين تنقلب في سطرٍ عربيّ فتُقرأ «5–1» — فالمدى معزولٌ من اليسار، والحلقتان «4 و5» */
  return nums.length === 2 ? `${head} · الحلقتان ${nums[0]} و${nums[1]}` : `${head} · الحلقات ${ltr(range)}`;
}

/** مدى أرقامٍ يُقرأ من اليسار داخل سطرٍ عربيّ (U+2066 … U+2069) */
function ltr(s: string): string {
  return `\u2066${s}\u2069`;
}
