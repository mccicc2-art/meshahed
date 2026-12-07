/**
 * ====== 🆕 Apple TV — قراءةُ ما شوهد وبناءُ صفوف الاستيراد (المهمّة ٦٥٢، الفحص S0 في ٣٠ نوفمبر) ======
 *
 * 🔑 **لا صفحةَ سجلٍّ في موقع Apple TV**، والواجهةُ (`/api/uts/v3/…`) تُطلب بترويسات الدخول التي تضيفها الصفحةُ نفسُها. فالصفحةُ في متصفّح
 * التطبيق تطلبها بجلسة العضو وتقلّم ردَّها قبل أن يغادرها (`links/appletv/bridge.tsx`)، وهنا يُفهم المقلَّم. ثلاثةُ مصادر:
 * - **سجلُّ التشغيل** (`/uts/v3/play-history`): مذكورٌ في إعدادات Apple العامّة، و**شكلُه لم يُقَس بعدُ** (يحتاج جلسةَ العضو) — فيُقرأ هنا
 *   كلُّ عملٍ فيه بحذر: الفيلمُ والحلقةُ، وما معهما من «شوهد» أو موضعِ تشغيلٍ أو وقت. إن أعطى الأفلامَ فهي تدخل، وإلّا فالمسلسلاتُ وحدَها.
 * - **«تابع المشاهدة»** (رفُّ Up Next): ما بدأه العضوُ والحلقةُ التاليةُ لما يتابعه — منه تُعرف المسلسلاتُ الجارية و«بدأته ولم تكمله».
 * - **حلقاتُ كلِّ مسلسل** (`/uts/v3/shows/<id>/episodes`): لكلِّ حلقةٍ موسمُها ورقمُها ومدّتُها، و`isWatched` في
 *   `episodesContentPersonalizedInfo` (قيس في S0 أنّه العلامةُ الموثوقة، لا أيقونةُ الصفّ).
 *
 * ⚖️ **بلا معرّف IMDb ولا TMDB** — المطابقةُ بالاسم والسنة كبرايم (والأسماءُ تُطلب بالإنجليزيّة). والحلقةُ بلا وقتِ مشاهدةٍ في حلقات المسلسل:
 * فما «جدّ» يُعرف بلقطةٍ على الجهاز (`known`: ما كان مشاهَداً في المزامنة السابقة)، ووقتُه وقتُ المزامنة.
 */
import type { RawRecord } from "./importParse.ts";
import { partialExtra, type PartialExtra } from "./positionMatch.ts";

export const ATV_ORIGIN = "https://tv.apple.com";
/** المساراتُ كما في إعدادات Apple العامّة (`/api/uts/v3/configurations`) — تُطلب من الأصل نفسِه (`tv.apple.com/api/uts/…`) */
export const ATV_HISTORY_PATH = "/api/uts/v3/play-history";
export const ATV_UPNEXT_PATH = "/api/uts/v3/shelves/uts.col.ChannelUpNext.tvs.sbd.4000";
export const atvEpisodesPath = (showId: string) => `/api/uts/v3/shows/${encodeURIComponent(showId)}/episodes`;
export const ATV_WATCHED_SHARE = 0.9;
/** ما دون دقيقةٍ ليس «بدأته» — التشغيلُ التلقائيُّ للحلقة التالية (قيس S0: بدأت الثالثةُ وحدَها ~٥٥ ثانية) */
export const ATV_MIN_STARTED_SEC = 60;

/** عملٌ كما يقلّمه سكربتُ الصفحة — الحقولُ المسمّاة وحدَها، ومعها ما وُجد من حالِ المشاهدة أرقاماً وأعلاماً */
export interface AtvContent {
  id: string;
  type: "episode" | "movie" | "show";
  title: string;
  showId: string | null;
  showTitle: string | null;
  season: number | null;
  episode: number | null;
  year: number | null;
  durationSec: number | null;
  /** `isWatched` · أو ٩٠٪ فأكثر */
  watched: boolean;
  /** نسبةُ ما شوهد ٠..١ — من موضع التشغيل والمدّة، أو النسبةِ نفسِها */
  share: number | null;
  /** وقتُ آخر تشغيل (ميلي ثانية) إن وُجد */
  at: number | null;
}

const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && /^\d+(\.\d+)?$/.test(v) ? Number(v) : null);
const int = (v: unknown, max: number): number | null => {
  const n = num(v);
  return n != null && Number.isInteger(n) && n >= 0 && n <= max ? n : null;
};
/** وقتٌ بالميلي ثانية من رقمٍ (ثوانٍ أو ميلي) أو نصِّ ISO — وما قبل ٢٠٠٠ أو بعد ٢١٠٠ ليس وقتاً */
export function atvTime(v: unknown): number | null {
  let n = num(v);
  if (n == null && typeof v === "string" && /^\d{4}-\d\d-\d\dT/.test(v)) {
    const t = Date.parse(v);
    n = Number.isFinite(t) ? t : null;
  }
  if (n == null) return null;
  if (n < 1e11) n *= 1000;
  return n >= 946_684_800_000 && n < 4_102_444_800_000 ? Math.round(n) : null;
}
const yearOf = (v: unknown): number | null => {
  const t = atvTime(v);
  return t == null ? null : new Date(t).getUTCFullYear();
};

/* أسماءُ حقول الحال كما قد ترد — `isWatched` مقيس، والباقي مرشّحٌ حتى يُقاس سجلُّ التشغيل */
const POS_KEYS = ["playbackPosition", "playbackPositionInSeconds", "elapsedTime", "resumeTime", "bookmark", "bookmarkTime", "position"];
const PCT_KEYS = ["percentWatched", "percentComplete", "playedPercentage", "progress", "watchedPercentage"];
const AT_KEYS = ["lastPlayedDate", "lastPlayed", "playedDate", "lastWatchedDate", "lastPlayedTime", "dateLastPlayed", "lastUpdated", "lastModified", "timestamp"];

/** حالُ المشاهدة من حقولٍ مسطّحة (العملُ نفسُه مدموجاً بخريطته الشخصيّة) */
export function atvState(p: Record<string, unknown>, durationSec: number | null): { watched: boolean; share: number | null; at: number | null } {
  let share: number | null = null;
  for (const k of PCT_KEYS) {
    const v = num(p[k]);
    if (v == null || v < 0) continue;
    share = v <= 1 ? v : v <= 100 ? v / 100 : null;
    if (share != null) break;
  }
  if (share == null && durationSec) {
    for (const k of POS_KEYS) {
      let v = num(p[k]);
      if (v == null || v < 0) continue;
      /* موضعٌ أكبرُ من المدّة بكثيرٍ بالميلي ثانية */
      if (v > durationSec * 2) v /= 1000;
      if (v <= durationSec * 1.05) {
        share = Math.min(1, v / durationSec);
        break;
      }
    }
  }
  let at: number | null = null;
  for (const k of AT_KEYS) {
    at = atvTime(p[k]);
    if (at != null) break;
  }
  const flag = p.isWatched === true || p.watched === true || p.isPlayed === true || p.played === true || p.completed === true;
  return { watched: flag || (share != null && share >= ATV_WATCHED_SHARE), share, at };
}

/**
 * الردُّ المقلَّم (`{ contents: [...], personal: { id: {...} } }`) ⇒ أعمالُه. الحلقةُ بلا موسمٍ أو رقمٍ أو اسمِ مسلسلٍ تبقى (يُكمل
 * المسلسلُ ما ينقصها إن قُرئ)، وما ليس حلقةً ولا فيلماً ولا مسلسلاً يسقط.
 */
export function parseAtvPage(raw: unknown, opts: { showId?: string } = {}): AtvContent[] {
  const o = obj(raw);
  const list = Array.isArray(o?.contents) ? o.contents : [];
  const personal = obj(o?.personal) ?? {};
  const out = new Map<string, AtvContent>();
  for (const c of list) {
    const d = obj(c);
    const id = str(d?.id);
    const t = String(d?.type ?? "").toLowerCase();
    const type = t === "episode" ? "episode" : t === "movie" ? "movie" : t === "show" ? "show" : null;
    const title = str(d?.title);
    if (!d || !id || !type || !title) continue;
    const durationSec = int(d.duration, 24 * 3600);
    const p = { ...d, ...(obj(personal[id]) ?? {}) };
    const st = atvState(p, durationSec);
    const prev = out.get(id);
    const next: AtvContent = {
      id,
      type,
      title,
      /* حلقاتُ المسلسل تُطلب بمعرّفه — فإن لم تحمله الحلقةُ فهو معرّفُ ما طُلب */
      showId: str(d.showId) ?? (type === "episode" ? (opts.showId ?? null) : null),
      showTitle: str(d.showTitle),
      season: int(d.seasonNumber, 1000),
      episode: int(d.episodeNumber, 20_000),
      year: yearOf(d.releaseDate),
      durationSec,
      ...st,
    };
    /* العملُ نفسُه في موضعين (رفٌّ وعملُه): الأكملُ يبقى، و«شوهد» من أيّهما */
    if (prev) {
      out.set(id, {
        ...prev,
        showId: prev.showId ?? next.showId,
        showTitle: prev.showTitle ?? next.showTitle,
        season: prev.season ?? next.season,
        episode: prev.episode ?? next.episode,
        year: prev.year ?? next.year,
        durationSec: prev.durationSec ?? next.durationSec,
        watched: prev.watched || next.watched,
        share: prev.share ?? next.share,
        at: prev.at ?? next.at,
      });
    } else out.set(id, next);
  }
  return [...out.values()];
}

/**
 * 🆕 T659 — ممّا حفظته الصفحةُ من ردود واجهتها (رفوفُ الرئيسيّة كلُّها): ما يخصّ العضوَ وحدَه — في «تابع المشاهدة» (`inUpNext`)،
 * أو له موضعُ تشغيلٍ أو نسبة، أو عليه علامةُ «شوهد». الباقي عرضُ المتجر للجميع.
 */
export function atvPersonalOnly(raw: unknown): { contents: unknown[]; personal: Record<string, unknown> } {
  const o = obj(raw);
  const list = Array.isArray(o?.contents) ? o.contents : [];
  const personal = obj(o?.personal) ?? {};
  const contents = list.filter((c) => {
    const d = obj(c);
    const id = str(d?.id);
    if (!d || !id) return false;
    const p = { ...d, ...(obj(personal[id]) ?? {}) } as Record<string, unknown>;
    if (p.inUpNext === true || p.isInUpNext === true) return true;
    const st = atvState(p, int(d.duration, 24 * 3600));
    /* «بدأه» بحدّه (دقيقة) — رقمٌ عابرٌ باسم `progress` في عرض المتجر ليس مشاهدة (المراجعة) */
    const dur = int(d.duration, 24 * 3600);
    return st.watched || (st.share != null && (dur ? st.share * dur >= ATV_MIN_STARTED_SEC : st.share >= 0.02));
  });
  return { contents, personal };
}

/** 🆕 T659 — أفلامُ «تابع المشاهدة» التي لم تنتهِ: تُحفظ، فإن غاب أحدُها في مزامنةٍ لاحقة فُحصت صفحتُه (أحمد «١ب»: المصدرُ الأوّل) */
export interface AtvCwMovie {
  id: string;
  title: string;
  year: number | null;
}
export function atvCwMovies(upNext: AtvContent[]): AtvCwMovie[] {
  return upNext.filter((c) => c.type === "movie" && !c.watched).map((c) => ({ id: c.id, title: c.title, year: c.year }));
}
/** ما كان في «تابع المشاهدة» وغاب عنها الآن — يُفحص */
export function atvMoviesGone(prev: AtvCwMovie[], upNext: AtvContent[]): AtvCwMovie[] {
  const now = new Set(upNext.map((c) => c.id));
  return prev.filter((m) => !now.has(m.id));
}
/** صفحةُ الفيلم المقلَّمة ⇐ الفيلمُ مشاهَداً (باسمه وسنته المحفوظين إن لم يردا)، أو `null` إن لم تقل الصفحةُ إنّه شوهد */
export function atvMovieWatched(raw: unknown, m: AtvCwMovie): AtvContent | null {
  const hit = parseAtvPage(raw).find((c) => c.id === m.id);
  const o = obj(raw);
  const p = obj(obj(o?.personal)?.[m.id]) ?? {};
  const st = atvState(p, hit?.durationSec ?? null);
  if (!(hit?.watched || st.watched)) return null;
  return {
    id: m.id,
    type: "movie",
    title: hit?.title ?? m.title,
    showId: null,
    showTitle: null,
    season: null,
    episode: null,
    year: hit?.year ?? m.year,
    durationSec: hit?.durationSec ?? null,
    watched: true,
    share: hit?.share ?? st.share,
    at: hit?.at ?? st.at,
  };
}
export const atvMoviePath = (id: string) => `/api/uts/v3/movies/${encodeURIComponent(id)}`;

/** المسلسلاتُ الجاريةُ الآن: ما في «تابع المشاهدة» وسجلِّ التشغيل */
export function atvActiveShows(lists: AtvContent[][]): Set<string> {
  const out = new Set<string>();
  for (const l of lists) for (const c of l) {
    const s = c.type === "show" ? c.id : c.showId;
    if (s) out.add(s);
  }
  return out;
}

/** المسلسلاتُ التي تُقرأ حلقاتُها: ما في «تابع المشاهدة» وسجلِّ التشغيل، ثمّ ما عُرف من قبل — بلا تكرارٍ وبحدّ */
export function atvShowsToRead(lists: AtvContent[][], known: string[] = [], max = 30): string[] {
  const ids: string[] = [];
  for (const l of lists) for (const c of l) {
    const s = c.type === "show" ? c.id : c.showId;
    if (s) ids.push(s);
  }
  return [...new Set([...ids, ...known])].slice(0, max);
}

/** ما بدأه العضوُ ولم يبلغ ٩٠٪ — شكلُ «بدأته ولم تكمله» في المنصّات الأخرى */
export interface AtvPartial extends PartialExtra {
  id: string;
  title: string;
  show: string | null;
  season: number | null;
  episode: number | null;
  share: number | null;
  at: string;
}

export interface AtvBuild {
  records: RawRecord[];
  partial: AtvPartial[];
  skipped: number;
  newest: number | null;
  /** ما دخل (معرّفاتُ الحلقات والأفلام) — يخرج من «بدأته ولم تكمله» */
  recorded: string[];
  /** كلُّ ما كان مشاهَداً في هذه القراءة — لقطةُ المزامنة التالية */
  watched: string[];
}

export interface AtvRead {
  history: AtvContent[];
  upNext: AtvContent[];
  /** حلقاتُ كلِّ مسلسلٍ قُرئ، بمعرّفه */
  shows: Map<string, AtvContent[]>;
}

/**
 * القراءةُ ⇐ صفوفُ استيراد.
 * - `after` null (أوّلُ ربطٍ باستيرادٍ، أو «استيراد الكل»): كلُّ ما شوهد.
 * - `after` بلا لقطة (`known` غائبة: رُبط دون استيراد): ما وقتُه بعد `after` وحدَه، والباقي يصير اللقطة.
 * - `after` واللقطة: ما شوهد ولم يكن فيها — وما وقتُه قبل `after` لا يُقرأ وإن غاب عنها.
 * الحلقةُ ⇐ `ep-name` باسم المسلسل، وسنتُه سنةُ أوّل حلقةٍ في موسمه الأوّل. الفيلمُ ⇐ `movie-name` باسمه وسنته.
 */
export function buildAtvRecords(read: AtvRead, opts: { after?: number | null; known?: Set<string> | null; recheck?: Set<string>; quiet?: Set<string>; now?: number } = {}): AtvBuild {
  const after = opts.after ?? null;
  const known = opts.known ?? null;
  const recheck = opts.recheck ?? new Set<string>();
  const now = opts.now ?? Date.now();
  const records: RawRecord[] = [];
  const partial: AtvPartial[] = [];
  const recorded: string[] = [];
  const watched = new Set<string>();
  const seen = new Set<string>();
  const seenEp = new Set<string>();
  let skipped = 0;
  let newest: number | null = null;

  /* اسمُ المسلسل وسنتُه من حلقاته — ومن رفٍّ أو سجلٍّ إن لم تُقرأ */
  const showMeta = new Map<string, { title: string | null; year: number | null }>();
  for (const [sid, eps] of read.shows) {
    const s1 = eps.filter((e) => e.season === 1 && e.year != null).sort((a, b) => (a.episode ?? 0) - (b.episode ?? 0));
    showMeta.set(sid, { title: eps.find((e) => e.showTitle)?.showTitle ?? null, year: s1[0]?.year ?? null });
  }
  for (const c of [...read.upNext, ...read.history]) {
    if (c.type === "show" && !showMeta.get(c.id)?.title) showMeta.set(c.id, { title: c.title, year: showMeta.get(c.id)?.year ?? c.year });
  }

  /* 🆕 مسلسلٌ يُقرأ أوّلَ مرّةٍ في مزامنةٍ لاحقة وليس فيما يُشاهَد الآن (فائضٌ سابق أو قراءةٌ فشلت): تاريخُه القديمُ بلا وقتٍ لقطةٌ بلا تسجيل —
     لا يدخل المكتبةَ قديمُه بتاريخ اليوم (مراجعةُ الوكيل الثاني، ٣٠ نوفمبر) */
  const quiet = opts.quiet ?? new Set<string>();
  const fresh = (c: AtvContent) => {
    if (recheck.has(c.id)) return true;
    if (after == null) return true;
    /* ما له وقتٌ يُحكم بوقته (حلقةٌ مؤرّخةٌ بعد آخر مزامنة جديدةٌ ولو في مسلسلٍ مؤجَّل)، وما بلا وقتٍ في مسلسلٍ مؤجَّلٍ لقطةٌ وحدَها */
    if (c.at != null) return c.at > after && !(known?.has(c.id) ?? false);
    if (c.showId && quiet.has(c.showId)) return false;
    return known != null && !known.has(c.id);
  };

  const all: AtvContent[] = [...read.history, ...read.upNext, ...[...read.shows.values()].flat()];
  /* «شوهد» في أيِّ مصدرٍ يكفي — الحلقةُ نفسُها في حلقات المسلسل وفي السجلّ */
  const watchedIds = new Set(all.filter((c) => c.watched).map((c) => c.id));
  for (const c of all) {
    if (c.type === "show" || seen.has(c.id)) continue;
    seen.add(c.id);
    const isW = watchedIds.has(c.id);
    if (isW) watched.add(c.id);
    const isFresh = fresh(c);
    const atMs = c.at ?? now;
    const at = new Date(atMs).toISOString();
    if (c.type === "movie") {
      if (isW) {
        if (!isFresh) continue;
        if (newest == null || atMs > newest) newest = atMs;
        recorded.push(c.id);
        records.push({ kind: "movie-name", name: c.title, at, ...(c.year ? { year: c.year } : {}) });
      } else if (isFresh && started(c)) partial.push({ id: c.id, title: c.title, show: null, season: null, episode: null, share: c.share, at, ...partialExtra(c.durationSec, c.year) });
      continue;
    }
    const meta = c.showId ? showMeta.get(c.showId) : undefined;
    const show = c.showTitle ?? meta?.title ?? null;
    if (!isW) {
      if (isFresh && started(c) && show) partial.push({ id: c.id, title: c.title, show, season: c.season, episode: c.episode, share: c.share, at, ...partialExtra(c.durationSec, null) });
      continue;
    }
    if (!isFresh) continue;
    /* حلقةٌ بلا مسلسلٍ أو رقمٍ لا تُطابَق — وقد يكملها المسلسلُ نفسُه من مصدرٍ آخر بمعرّفها */
    const full = c.season == null || c.episode == null ? all.find((x) => x.id === c.id && x.season != null && x.episode != null) : c;
    if (!show || !full || full.season == null || full.episode == null || full.season < 1) {
      skipped++;
      continue;
    }
    const key = `${show}|${full.season}|${full.episode}`;
    if (seenEp.has(key)) continue;
    seenEp.add(key);
    if (newest == null || atMs > newest) newest = atMs;
    recorded.push(c.id);
    records.push({ kind: "ep-name", show, s: full.season, e: full.episode, at, ...(meta?.year ? { year: meta.year } : {}) });
  }
  return { records, partial, skipped, newest, recorded, watched: [...watched] };
}

/** بدأه ولم يكمله — دقيقةٌ فأكثر بالنسبة والمدّة (وما بلا مدّةٍ يكفيه أن يُذكر بنسبةٍ فوق الصفر) */
function started(c: AtvContent): boolean {
  if (c.watched || c.share == null || c.share <= 0) return false;
  return c.durationSec ? c.share * c.durationSec >= ATV_MIN_STARTED_SEC : true;
}

/**
 * ملخّصُ شكلِ ما قُرئ للقياس — أعدادٌ وأعلامٌ لا أسماء: `m` أفلام · `e` حلقات · `w` بعلامة «شوهد» · `p` بنسبة · `d` بوقت.
 * ستّ عشرةَ خانةً على الأكثر (القياسُ يقبل `[\w.-]{1,16}`) — فالعدُّ يقف عند ٩٩
 */
export function atvShape(list: AtvContent[]): string {
  const n = (f: (c: AtvContent) => boolean) => Math.min(99, list.filter(f).length);
  return `m${n((c) => c.type === "movie")}e${n((c) => c.type === "episode")}w${n((c) => c.watched)}p${n((c) => c.share != null)}d${n((c) => c.at != null)}`;
}
