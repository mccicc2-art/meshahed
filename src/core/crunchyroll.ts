/**
 * ====== 🆕 مزامنةُ كرانشي رول — قراءةُ ما يعيده موقعُ كرانشي رول نفسُه، وتحويلُه إلى صفوف استيراد (المهمّة ٨٥٦، الفحص ٨ ديسمبر) ======
 *
 * 🔑 **لا يُقرأ شيءٌ من خادمنا**: متصفّحُ التطبيق على جهاز العضو يطلب واجهةَ كرانشي رول بجلسته هو (رمزُ الطلب يُصنع في الصفحة من كوكي
 * الموقع ولا يغادرها)، وهذا الملفُّ نقيٌّ لا يعرف الشبكة — يأخذ الردودَ ويعيد ما يفهمه مسارُ الاستيراد الواحد (`importRecords`).
 *
 * ما يعطيه كرانشي رول (مقيسٌ على حساب خالد، ٨ ديسمبر):
 * - **سجلُّ المشاهدة** (`/content/v2/{account}/watch-history`، مئةً في الصفحة والأحدثُ أوّلاً، وفي `meta.next_page` رابطُ التالية): لكلِّ حلقةٍ
 *   وقتُ مشاهدتها وموضعُ التوقّف بالثانية و«اكتملت» ومدّتُها، واسمُ المسلسل ومعرّفُه، **ورقمُ الحلقة المطلق** (حلقةُ ون بيس ١٠٨٠)
 *   وتاريخُ عرضها الأوّل.
 * - ⚠️ **مواسمُه ليست مواسمَ TMDB**: «الموسم ٢٨ (وانو)» عنده هو الموسمُ ٢١ في TMDB. فالحلقةُ لا تُكتب بموسمه ورقمه — تُطابَق على
 *   الخادم برقمها المطلق ثمّ يُتأكَّد منها بتاريخ عرضها (`mapCrEpisodes`)، وما لا يُتأكَّد منه يُسأل عنه («شاهدتها؟» — خالد «٢»).
 * - ⚠️ **الفيلمُ ليس فيلماً عنده**: مسلسلٌ بموسمٍ واحدٍ وحلقةٍ واحدة، وفي كلماته `type:movie` (JUJUTSU KAISEN 0 · Suzume). فيُسأل عن
 *   المسلسل مرّةً (`/content/v2/cms/series/{id}`) ليُعرف فيلمٌ هو أم لا.
 * - **قائمةُ المشاهدة** (`/content/v2/discover/{account}/watchlist`): لكلِّ عملٍ حلقتُه التالية، ومنها اسمُ المسلسل ومعرّفُه.
 * - **«شوهدت»** (خالد «١»): علامةُ «اكتملت»، أو ٨٠٪ فأكثر من المدّة. وما دون ذلك بعد دقيقةٍ «بدأته ولم تكمله» بموضعه.
 */
import type { RawRecord } from "./importParse.ts";
import type { MyListItem } from "./mylist.ts";
import { partialExtra, type PartialExtra } from "./positionMatch.ts";

/** نسبةُ «شوهدت» في كرانشي رول — خالد ٨ ديسمبر: «اذا وصلت ٨٠% تسجل» */
export const CR_WATCHED_SHARE = 0.8;
/** أقصرُ تشغيلٍ يُعدّ «بدأته»: ما دونه فتحٌ لا مشاهدة */
export const CR_MIN_STARTED_SEC = 60;
/** صفحاتُ السجلّ في القراءة الأولى — مئةٌ في الصفحة، فخمسةُ آلاف مشاهدة سقفُ الاستيراد الأوّل */
export const CR_MAX_PAGES = 50;
/** الحلقاتُ في نداء مطابقةٍ واحد — مسلسلٌ أطولُ من هذا يُرسل على دفعات */
export const CR_MAP_EPS = 400;

export interface CrHistoryItem {
  /** معرّفُ الحلقة في كرانشي رول */
  id: string;
  /** وقتُ المشاهدة (ملّي ثانية) */
  at: number;
  playheadSec: number | null;
  runtimeSec: number | null;
  done: boolean;
  seriesId: string;
  series: string;
  /** رقمُ الحلقة المطلق كما يكتبه (١٠٨٠ في ون بيس) — `null` للخاصّات */
  abs: number | null;
  /** تاريخُ العرض الأوّل `YYYY-MM-DD` */
  air: string | null;
  title: string;
  /** موسمُه هو (لا موسمُ TMDB) — لا يُكتب به شيء */
  season: number | null;
  /** ترتيبُها في موسمه */
  seq: number | null;
}

export interface CrSeries {
  id: string;
  title: string;
  year: number | null;
  /** فيلمٌ مكتوبٌ مسلسلاً بحلقةٍ واحدة */
  movie: boolean;
}

const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const num = (v: unknown): number | null => {
  const n = typeof v === "string" && v.trim() ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
};
const day = (v: unknown): string | null => {
  const s = str(v);
  return s && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null;
};
const yearOf = (v: unknown): number | null => {
  const y = num(v);
  return y != null && y > 1870 && y < 2200 ? Math.trunc(y) : null;
};

/** صفُّ سجلٍّ واحد — ما ليس حلقةً (مقاطعُ وإعلانات) أو بلا مسلسلٍ مقروءٍ يُسقط */
function historyOf(v: unknown): CrHistoryItem | null {
  const x = obj(v);
  const p = obj(x?.panel);
  if (!x || !p || p.type !== "episode") return null;
  const m = obj(p.episode_metadata);
  const id = str(p.id) ?? str(x.id);
  const seriesId = str(m?.series_id);
  const series = str(m?.series_title);
  if (!m || !id || !seriesId || !series) return null;
  const at = Date.parse(str(x.date_played) ?? "");
  const dur = num(m.duration_ms);
  return {
    id,
    at: Number.isFinite(at) ? at : 0,
    playheadSec: num(x.playhead),
    runtimeSec: dur != null && dur > 0 ? dur / 1000 : null,
    done: x.fully_watched === true,
    seriesId,
    series,
    abs: num(m.episode_number),
    air: day(m.episode_air_date) ?? day(m.premium_available_date),
    title: str(p.title) ?? "",
    season: num(m.season_number),
    seq: num(m.sequence_number),
  };
}

/** صفحةُ سجلّ ⇐ صفوفُها ورابطُ التالية. `null`: الردُّ ليس سجلّاً (تغيّر شكلُه) — «لم يُقرأ» لا «فارغ» */
export function parseCrHistory(json: unknown): { items: CrHistoryItem[]; next: string | null } | null {
  const o = obj(json);
  if (!o || !Array.isArray(o.data)) return null;
  const next = str(obj(o.meta)?.next_page);
  /* مسارٌ في الموقع نفسِه وحدَه — `//مضيف` عنوانٌ في موقعٍ آخر، والطلبُ يحمل رمزَ الجلسة (مراجعةٌ مستقلّة) */
  return { items: o.data.map(historyOf).filter((x): x is CrHistoryItem => !!x), next: next && next.startsWith("/") && !next.startsWith("//") ? next : null };
}

/** المسلسلُ (`/content/v2/cms/series/{id}`): اسمُه وسنةُ بدئه، وهل هو فيلمٌ (`type:movie` في كلماته) */
export function parseCrSeries(json: unknown): CrSeries | null {
  const d = obj(Array.isArray(obj(json)?.data) ? (obj(json)?.data as unknown[])[0] : null);
  const id = str(d?.id);
  if (!d || !id) return null;
  const words = (Array.isArray(d.keywords) ? d.keywords : []).map((w) => String(w).toLowerCase());
  const movie = words.includes("type:movie") || (words.includes("movie") && num(d.episode_count) === 1);
  return { id, title: str(d.title) ?? "", year: yearOf(d.series_launch_year), movie };
}

export function crShare(b: Pick<CrHistoryItem, "playheadSec" | "runtimeSec">): number | null {
  if (b.playheadSec == null || b.runtimeSec == null || b.runtimeSec <= 0) return null;
  return Math.max(0, Math.min(1, b.playheadSec / b.runtimeSec));
}

/** شوهدت: «اكتملت» عندهم، أو ٨٠٪ فأكثر (خالد «١») */
export function crWatched(b: Pick<CrHistoryItem, "playheadSec" | "runtimeSec" | "done">): boolean {
  if (b.done) return true;
  const s = crShare(b);
  return s != null && s >= CR_WATCHED_SHARE;
}

/** ما بدأه العضو ولم يبلغ ٨٠٪ — شكلُ `NetflixPartial` نفسُه، لصفّ «بدأته ولم تكمله» ولموضع التوقّف */
export interface CrPartial extends PartialExtra {
  /** معرّفُ الحلقة في كرانشي رول */
  id: string;
  title: string;
  show: string | null;
  /** موسمُ TMDB ورقمُها حين طوبقت، وإلّا `null` */
  season: number | null;
  episode: number | null;
  share: number | null;
  at: string;
}

/** حلقةٌ تنتظر مطابقتَها برقمها المطلق وتاريخها — ما يُرسل إلى الخادم */
export interface CrMapEp {
  id: string;
  abs: number | null;
  air: string | null;
}

/** مسلسلٌ بحلقاته للمطابقة */
export interface CrMapShow {
  seriesId: string;
  name: string;
  year: number | null;
  eps: CrMapEp[];
}

/** ما قرّره الخادم لحلقة: موسمُها ورقمُها في TMDB، و`sure` حين اتّفق الرقمُ والتاريخ */
export interface CrMapped {
  s: number;
  e: number;
  sure: boolean;
}

/** ردُّ المطابقة لمسلسل: عملُه في TMDB وحلقاتُه — أو `null`: لم يُعرف */
export interface CrMapResult {
  seriesId: string;
  tmdbId: number;
  title: string;
  eps: Record<string, CrMapped | null>;
}

/** موسمٌ من TMDB بحلقاته وتواريخ عرضها — مدخلُ `mapCrEpisodes` */
export interface TmdbSeasonEps {
  n: number;
  eps: { e: number; air: string | null }[];
}

const DAY_MS = 86_400_000;
const daysApart = (a: string, b: string): number => Math.abs(Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / DAY_MS;
/** يومٌ واحدٌ وحدَه فرقُ المنطقة الزمنيّة. أسبوعٌ كان يقبل الحلقةَ المجاورةَ في عملٍ أسبوعيٍّ «مؤكَّدةً» (مراجعةٌ مستقلّة) — وتواريخُ كرانشي
    رول تواريخُ العرض اليابانيّ الأوّل حتى للمدبلج (مقيس) فلا حاجةَ لسعةٍ أكبر */
const SURE_DAYS = 1;

/**
 * **حلقاتُ كرانشي رول ⇐ مواسمُ TMDB** (خالد ٨ ديسمبر «٢»: ما لا يُتأكَّد منه يُسأل عنه).
 * 1. **الرقمُ المطلق**: إن كان TMDB يرقّم العملَ مطلقاً (أوّلُ حلقةٍ في موسمٍ تالٍ أكبرُ من ١) فالحلقةُ ذاتُ الرقم نفسِه، وإلّا الحلقةُ
 *    بترتيبها في المواسم العاديّة كلِّها (الخاصّاتُ — الموسم ٠ — خارجه).
 * 2. **مؤكَّدةٌ حين يتّفق الرقمُ والتاريخ وحده**: يومُ عرضها في TMDB على بعد يومٍ من يومها في كرانشي رول.
 * 3. **وما سوى ذلك سؤال** (`sure: false`): حلقةٌ عُرضت في يومها (اليومُ نفسُه أوّلاً، ثمّ ±١، والأقربُ إلى رقمها إن تعدّدت) — فالتاريخُ
 *    يدلّ على الحلقة لكنّ الرقمَ يخالفه، أو الرقمُ وحده بلا تاريخٍ يؤكّده. ولا رقمَ ولا تاريخ ⇐ `null`.
 */
export function mapCrEpisodes(seasons: TmdbSeasonEps[], eps: CrMapEp[]): Record<string, CrMapped | null> {
  const regular = seasons.filter((s) => s.n >= 1).sort((a, b) => a.n - b.n);
  const flat = regular.flatMap((s) => [...s.eps].sort((a, b) => a.e - b.e).map((x) => ({ s: s.n, e: x.e, air: x.air })));
  const absolute = regular.length > 1 && regular.slice(1).some((s) => s.eps.length > 0 && Math.min(...s.eps.map((x) => x.e)) > 1);
  const out: Record<string, CrMapped | null> = {};
  for (const ep of eps) {
    const byNumber =
      ep.abs != null && ep.abs >= 1
        ? absolute
          ? (flat.find((x) => x.e === ep.abs) ?? flat[ep.abs - 1] ?? null)
          : (flat[ep.abs - 1] ?? null)
        : null;
    if (byNumber && ep.air && byNumber.air && daysApart(ep.air, byNumber.air) <= SURE_DAYS) {
      out[ep.id] = { s: byNumber.s, e: byNumber.e, sure: true };
      continue;
    }
    const exact = ep.air ? flat.filter((x) => x.air === ep.air) : [];
    const onDay = exact.length ? exact : ep.air ? flat.filter((x) => x.air && daysApart(ep.air as string, x.air) <= 1) : [];
    if (onDay.length) {
      const at = byNumber ? flat.indexOf(byNumber) : -1;
      const near = at < 0 ? onDay[0] : onDay.reduce((m, x) => (Math.abs(flat.indexOf(x) - at) < Math.abs(flat.indexOf(m) - at) ? x : m));
      out[ep.id] = { s: near.s, e: near.e, sure: false };
      continue;
    }
    out[ep.id] = byNumber ? { s: byNumber.s, e: byNumber.e, sure: false } : null;
  }
  return out;
}

/** حكمُ مسلسلٍ في المطابقة: عملُه وحلقاتُه، أو `null` (لم يُعرف في TMDB)، أو `"error"` (تعذّر الآن — لا يُحكم عليه) */
export type CrMapState = CrMapResult | null | "error";

export interface CrBuild {
  /** صفوفٌ تدخل كما يدخل غيرُها (أفلامٌ بأسمائها، وحلقاتٌ طوبقت مؤكَّدةً) */
  records: RawRecord[];
  /** حلقاتٌ طوبقت بلا تأكيد — يُسأل عنها «شاهدتها؟» (خالد «٢») */
  ask: RawRecord[];
  partial: CrPartial[];
  /** ما لم يُفهم أو لم يُطابَق */
  skipped: number;
  /** مسلسلاتٌ لم تُعرف في TMDB — بأسمائها لقائمة «لم نجده» */
  unmatched: string[];
  newest: number | null;
  /** 🆕 أقدمُ وقتٍ لمشاهدةٍ لم يُحكم عليها هذه المرّة (مسلسلُها أو مطابقتُها تعذّرت): حدُّ المزامنة لا يتجاوزه، فتُقرأ ثانيةً */
  pendingAt: number | null;
  /** معرّفاتُ ما دخل أو سُئل عنه — يخرج من «بدأته ولم تكمله» */
  recorded: string[];
}

/**
 * السجلُّ ⇐ صفوفُ استيراد.
 * - `after`: ما شوهد عند هذه اللحظة أو قبلها لا يُقرأ (آخرُ مزامنة أو «من الآن فقط»).
 * - الحلقةُ الواحدةُ قد تتكرّر (أعاد مشاهدتَها): الأحدثُ يُحكم به.
 * - الفيلمُ (`series.movie`): `movie-name` باسم مسلسله وسنته — المطابقةُ بالاسم كأفلام بقيّة المنصّات.
 * - الحلقةُ: بموسم TMDB ورقمها من `maps` — المؤكَّدةُ تدخل، وغيرُها سؤال، ومسلسلٌ لم يُعرف يُذكر باسمه.
 */
export function buildCrRecords(
  items: CrHistoryItem[],
  series: Map<string, CrSeries>,
  maps: Map<string, CrMapState>,
  opts: { after?: number | null } = {},
): CrBuild {
  const after = opts.after ?? null;
  const records: RawRecord[] = [];
  const ask: RawRecord[] = [];
  const partial: CrPartial[] = [];
  const recorded: string[] = [];
  const unmatched = new Set<string>();
  const shows = new Map<string, { sure: Extract<RawRecord, { kind: "tmdb-show" }>; unsure: Extract<RawRecord, { kind: "tmdb-show" }> }>();
  let skipped = 0;
  let newest: number | null = null;
  let pendingAt: number | null = null;
  const pend = (at: number) => {
    if (pendingAt == null || at < pendingAt) pendingAt = at;
  };
  /* الحلقةُ المعادةُ مرّةً واحدة: «شوهدت» إن شوهدت في أيِّ مرّةٍ (بأحدث وقتٍ شوهدت فيه)، وإلّا أحدثُ محاولة — إعادةٌ قصيرةٌ لا تمحو مشاهدةً كاملة */
  const one = new Map<string, CrHistoryItem>();
  for (const b of items) {
    if (b.at > 0 && (newest == null || b.at > newest)) newest = b.at;
    if (after != null && b.at <= after) continue;
    const prev = one.get(b.id);
    if (!prev) {
      one.set(b.id, b);
      continue;
    }
    const pw = crWatched(prev);
    const bw = crWatched(b);
    if ((bw && !pw) || (bw === pw && b.at > prev.at)) one.set(b.id, b);
  }
  for (const b of [...one.values()].sort((x, y) => y.at - x.at)) {
    if (!b.done && (b.playheadSec == null || b.playheadSec < CR_MIN_STARTED_SEC)) {
      skipped++;
      continue;
    }
    const at = new Date(b.at || Date.now()).toISOString();
    const sr = series.get(b.seriesId);
    /* مسلسلٌ لم يُقرأ: لا يُعرف أفيلمٌ هو — يُترك للمزامنة التالية */
    if (!sr) {
      pend(b.at);
      continue;
    }
    const watched = crWatched(b);
    if (sr.movie) {
      const name = sr.title || b.series;
      if (!watched) {
        partial.push({ id: b.id, title: name, show: null, season: null, episode: null, share: crShare(b), at, ...partialExtra(b.runtimeSec, sr.year) });
        continue;
      }
      recorded.push(b.id);
      records.push({ kind: "movie-name", name, at, ...(sr.year ? { year: sr.year } : {}) });
      continue;
    }
    const map = maps.get(b.seriesId);
    /* مطابقةٌ تعذّرت أو لم تُطلب: لا «لم نجده» ولا تخطٍّ — تُعاد في المزامنة التالية */
    if (map === undefined || map === "error") {
      pend(b.at);
      continue;
    }
    const m = map ? map.eps[b.id] : null;
    if (!watched) {
      /* «بدأته»: بموسم TMDB ورقمها حين طوبقت — موضعُ التوقّف يُكتب على الحلقة الصحيحة. وبلا مطابقةٍ بلا رقمين: موسمُه هو ليس موسمَ
         TMDB، وموضعٌ يُكتب به يقع على حلقةٍ أخرى */
      partial.push({ id: b.id, title: b.title || b.series, show: map?.title ?? b.series, season: m ? m.s : null, episode: m ? m.e : null, share: crShare(b), at, ...partialExtra(b.runtimeSec, sr.year) });
      continue;
    }
    if (!map) {
      unmatched.add(b.series);
      skipped++;
      continue;
    }
    if (!m) {
      skipped++;
      continue;
    }
    recorded.push(b.id);
    const slot = shows.get(b.seriesId) ?? {
      sure: { kind: "tmdb-show" as const, tmdbId: map.tmdbId, title: map.title, episodes: [] },
      unsure: { kind: "tmdb-show" as const, tmdbId: map.tmdbId, title: map.title, episodes: [] },
    };
    shows.set(b.seriesId, slot);
    (m.sure ? slot.sure : slot.unsure).episodes.push({ s: m.s, e: m.e, at });
  }
  for (const { sure, unsure } of shows.values()) {
    if (sure.episodes.length) records.push(sure);
    if (unsure.episodes.length) ask.push(unsure);
  }
  return { records, ask, partial, skipped, unmatched: [...unmatched], newest, pendingAt, recorded };
}

/**
 * حدُّ المزامنة التالية: أحدثُ ما قُرئ — إلّا أن تكون مشاهدةٌ لم يُحكم عليها، فالحدُّ قبلها بلحظة (تُقرأ ثانيةً ومعها ما بعدها؛
 * الإعادةُ آمنة: «ما في Loopz يبقى»). `null`: لا حدَّ جديد.
 */
export function crCursor(b: Pick<CrBuild, "newest" | "pendingAt">, after: number | null): number | null {
  const next = b.pendingAt != null ? Math.min(b.newest ?? b.pendingAt, b.pendingAt - 1) : b.newest;
  return next != null && (after == null || next > after) ? next : null;
}

/**
 * مسلسلاتٌ تحتاج مطابقةً: ما شوهد منها بعد الحدّ (مكتملاً أو «بدأته») وليس فيلماً — بحلقاتها، كلُّ حلقةٍ مرّة.
 * يُرسل الاسمُ وسنةُ البدء، وما زاد على `CR_MAP_EPS` يُقسم في المزامنة لا هنا.
 */
export function showsToMap(items: CrHistoryItem[], series: Map<string, CrSeries>, after: number | null): CrMapShow[] {
  const out = new Map<string, CrMapShow>();
  const seen = new Set<string>();
  for (const b of items) {
    if (seen.has(b.id) || (after != null && b.at <= after)) continue;
    seen.add(b.id);
    const sr = series.get(b.seriesId);
    if (sr?.movie) continue;
    if (!b.done && (b.playheadSec == null || b.playheadSec < CR_MIN_STARTED_SEC)) continue;
    const sh = out.get(b.seriesId) ?? { seriesId: b.seriesId, name: sr?.title || b.series, year: sr?.year ?? null, eps: [] };
    sh.eps.push({ id: b.id, abs: b.abs, air: b.air });
    out.set(b.seriesId, sh);
  }
  return [...out.values()];
}

/** حلقةٌ في قائمة المشاهدة ⇐ مسلسلُها (معرّفُه واسمُه) — والقائمةُ عملٌ لا حلقة */
export function parseCrWatchlist(json: unknown): { ids: { seriesId: string; title: string }[]; total: number | null } | null {
  const o = obj(json);
  if (!o || !Array.isArray(o.data)) return null;
  const ids: { seriesId: string; title: string }[] = [];
  const seen = new Set<string>();
  for (const v of o.data) {
    const p = obj(obj(v)?.panel);
    const m = obj(p?.episode_metadata);
    const seriesId = str(m?.series_id) ?? (p?.type === "series" ? str(p.id) : null);
    const title = str(m?.series_title) ?? (p?.type === "series" ? str(p.title) : null);
    if (!seriesId || !title || seen.has(seriesId)) continue;
    seen.add(seriesId);
    ids.push({ seriesId, title });
  }
  return { ids, total: num(o.total) };
}

/**
 * قائمةُ المشاهدة ⇐ أعمالُ «قائمتي» (خالد «٣أ»: كبقيّة المنصّات). الفيلمُ فيلمٌ بعد سؤال مسلسله؛ ومسلسلٌ لم يُعرف نوعُه يُترك وتُعدّ
 * القراءةُ ناقصةً (`more`) فلا يُخرج بها شيءٌ من المكتبة.
 */
export function buildCrMyList(list: { ids: { seriesId: string; title: string }[]; total: number | null }, series: Map<string, CrSeries>): { items: MyListItem[]; more: boolean } {
  const items: MyListItem[] = [];
  let unknown = false;
  for (const x of list.ids) {
    const sr = series.get(x.seriesId);
    if (!sr) {
      unknown = true;
      continue;
    }
    items.push({ kind: sr.movie ? "movie" : "show", title: sr.title || x.title, year: sr.year, id: x.seriesId });
  }
  return { items, more: unknown || list.total == null || list.total > list.ids.length };
}
