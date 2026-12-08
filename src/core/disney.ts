/**
 * ====== 🆕 Disney+ — قراءةُ ما شوهد وبناءُ صفوف الاستيراد (المهمّة ٦٥٤، الفحص S0 في ٣٠ نوفمبر) ======
 *
 * 🔑 **لا صفحةَ سجلٍّ في Disney+ على الويب**، وطلباتُ الموقع لبياناته تجري خارج الصفحة. لكنّ الصفحةَ تحمل ما رسمته: سكربتُ الجسر
 * (`links/disney/bridge.tsx`) يقرأ من حال الصفحة نفسِها ما يُرى على الشاشة ويقلّمه قبل أن يغادرها (أسماءٌ وأرقامٌ ونسبٌ ومعرّفات)،
 * وهنا يُفهم المقلَّم. مصدران (مقيسان في حساب أحمد):
 * - **الرئيسيّة**: صفُّ «متابعة المشاهدة» (ما بدأه العضو بنسبته — الحلقةُ باسم مسلسلها و«الموسم 1: الحلقة 3»)، وصفُّ
 *   **«إعادة مشاهدة» — ما أنهاه** (أفلاماً ومسلسلات، بمعرّف صفحة كلٍّ منها). الفيلمُ المنتهي لا أثرَ له في صفحته، فهذا الصفُّ وحدَه يقول إنّه انتهى.
 * - **صفحةُ العمل**: الاسمُ بالعربيّة، و**بالإنجليزيّة في `internalTitle`** («Moana 2 - movie» · «Percy Jackson and the Olympians - s1e3»)،
 *   والسنة، والحلقةُ المعروضة للمتابعة بنسبتها؛ وفي المسلسل مواسمُه بعدد حلقاتها، وحلقاتُ الموسم المفتوح كلٌّ بنسبتها.
 *
 * ⚖️ **بلا معرّف IMDb ولا TMDB** — المطابقةُ بالاسم والسنة **باللغتين** (أحمد «٢ باللغتين»): الإنجليزيُّ أوّلاً، والعربيُّ لما لم يُطابَق.
 * ⚖️ **بلا وقتِ مشاهدة**: ما جدّ يُعرف بلقطةٍ على الجهاز (`known`) كـApple TV، ووقتُه وقتُ المزامنة. وأبعدُ حلقةٍ تكفي لكلِّ مسلسل:
 * ما قبلها يُعلَّم في الخادم (R342).
 * ⚖️ **الفيلمُ** (أحمد «١أ»): في «إعادة مشاهدة» ⇐ يُسجَّل؛ كان في «متابعة المشاهدة» ثمّ غاب ولم يظهر فيها ⇐ سؤالُ «شاهدته؟».
 */
import type { MyListItem } from "./mylist.ts";
import type { RawRecord } from "./importParse.ts";

export const DISNEY_ORIGIN = "https://www.disneyplus.com";
export const DISNEY_WATCHED_PCT = 90;
/** ما دون ٣٪ ليس «بدأته» — التشغيلُ التلقائيُّ للحلقة التالية (قيس S0: بدأت الثالثةُ وحدَها فصارت ٣٪) */
export const DISNEY_MIN_STARTED_PCT = 4;

const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const int = (v: unknown, max: number): number | null => {
  const n = typeof v === "string" && /^\d+$/.test(v.trim()) ? Number(v.trim()) : v;
  return typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= max ? n : null;
};
const pct = (v: unknown): number | null => {
  const n = typeof v === "string" && /^\d+(\.\d+)?$/.test(v) ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 100 ? n : null;
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuid = (v: unknown): string | null => {
  const s = str(v);
  return s && UUID.test(s) ? s.toLowerCase() : null;
};

/** «Moana 2 - movie - mediaId:…» ⇒ الاسمُ والنوع؛ «Percy Jackson and the Olympians - s1e3 - …» ⇒ الاسمُ والموسمُ والحلقة */
export function parseInternalTitle(v: unknown): { name: string; kind: "movie" | "episode"; s: number | null; e: number | null } | null {
  const t = str(v);
  const m = t ? /^(.+?) - (?:(movie)|s(\d{1,4})e(\d{1,5}))(?: - |$)/i.exec(t) : null;
  if (!m || !m[1].trim()) return null;
  if (m[2]) return { name: m[1].trim(), kind: "movie", s: null, e: null };
  return { name: m[1].trim(), kind: "episode", s: Number(m[3]), e: Number(m[4]) };
}

/** «الموسم 1: الحلقة 3 …» · «Season 1 Episode 3» · «S1:E3» ⇒ الموسمُ والحلقة */
export function seasonEpisodeOf(v: unknown): { s: number; e: number } | null {
  const t = str(v);
  if (!t) return null;
  const m = /الموسم\s*(\d+)\D{0,6}الحلقة\s*(\d+)/.exec(t) ?? /season\s*(\d+)\D{0,6}episode\s*(\d+)/i.exec(t) ?? /\bS(\d+)\s*:?\s*E(\d+)\b/i.exec(t);
  return m ? { s: Number(m[1]), e: Number(m[2]) } : null;
}

/** عملٌ في «متابعة المشاهدة» */
export interface DisCw {
  playId: string;
  title: string;
  episode: { s: number; e: number } | null;
  /** النسبةُ ٠..١٠٠ */
  progress: number | null;
  /** معرّفاتٌ مرافقة (منها صفحةُ المسلسل أو الفيلم) — بلا معرّف التشغيل */
  ids: string[];
}
export interface DisHome {
  cw: DisCw[];
  /** معرّفاتُ صفحات «إعادة مشاهدة» */
  rewatch: string[];
  /** 🆕 T771 — اسمُ كلِّ بطاقةٍ في «إعادة مشاهدة» كما تُرسم (بلا صفحتها) — احتياطٌ حين لا تُقرأ صفحةُ العمل أبداً */
  rewatchTitles: Record<string, string>;
  /** هل وُجد الصفُّ وقُرئت شاراتُه — صفٌّ لم يُوجد أو لم يُرسم لا يُبنى عليه شيء (لا سؤالَ عن غياب، ولا لقطةَ جديدة) */
  hasCw: boolean;
  hasRewatch: boolean;
}

export function parseDisHome(raw: unknown): DisHome | null {
  const o = obj(raw);
  if (!o) return null;
  const cw: DisCw[] = [];
  const seen = new Set<string>();
  for (const v of Array.isArray(o.cw) ? o.cw : []) {
    const d = obj(v);
    const playId = uuid(d?.playId);
    const title = str(d?.title);
    if (!d || !playId || !title || seen.has(playId)) continue;
    seen.add(playId);
    const ids = (Array.isArray(d.ids) ? d.ids : []).map(uuid).filter((x): x is string => !!x && x !== playId);
    cw.push({ playId, title, episode: seasonEpisodeOf(d.episodeTitle), progress: pct(d.progress), ids: [...new Set(ids)] });
  }
  const rewatch = [...new Set((Array.isArray(o.rewatch) ? o.rewatch : []).map(uuid).filter((x): x is string => !!x))];
  const rewatchTitles: Record<string, string> = {};
  const rt = obj(o.rewatchTitles);
  if (rt) for (const id of rewatch) {
    const t = str(rt[id]);
    if (t) rewatchTitles[id] = t.slice(0, 120);
  }
  return { cw, rewatch, rewatchTitles, hasCw: o.hasCw === true, hasRewatch: o.hasRewatch === true };
}

/** حلقةٌ في الموسم المفتوح من صفحة المسلسل */
export interface DisEpisode {
  id: string;
  s: number;
  e: number;
  progress: number | null;
}
export interface DisEntity {
  id: string;
  type: "series" | "movie";
  titleAr: string;
  titleEn: string | null;
  year: number | null;
  /** الحلقةُ المعروضة للمتابعة (المسلسل) ونسبتُها، أو نسبةُ الفيلم */
  featured: { s: number; e: number } | null;
  featuredProgress: number | null;
  /** `resume` · `play` · `continue` · `from_beginning` … كما يقولها Disney+ */
  option: string | null;
  /** عددُ حلقات كلِّ موسمٍ برقمه */
  seasons: { n: number; count: number }[];
  episodes: DisEpisode[];
}

export function parseDisEntity(raw: unknown): DisEntity | null {
  const o = obj(raw);
  const id = uuid(o?.id);
  const titleAr = str(o?.title);
  if (!o || !id || !titleAr) return null;
  const internal = parseInternalTitle(o.internalTitle);
  const seasons: { n: number; count: number }[] = [];
  for (const v of Array.isArray(o.seasons) ? o.seasons : []) {
    const d = obj(v);
    const n = int(d?.n, 1000);
    const count = int(d?.count, 20_000);
    if (n != null && count != null) seasons.push({ n, count });
  }
  const episodes: DisEpisode[] = [];
  for (const v of Array.isArray(o.episodes) ? o.episodes : []) {
    const d = obj(v);
    const eid = uuid(d?.id);
    const s = int(d?.s, 1000);
    const e = int(d?.e, 20_000);
    if (eid && s != null && e != null) episodes.push({ id: eid, s, e, progress: pct(d?.progress) });
  }
  const series = o.series === true || episodes.length > 0 || seasons.length > 0 || internal?.kind === "episode";
  return {
    id,
    type: series ? "series" : "movie",
    titleAr,
    titleEn: internal?.name ?? null,
    year: int(o.year, 3000),
    featured: internal?.kind === "episode" && internal.s != null && internal.e != null ? { s: internal.s, e: internal.e } : null,
    featuredProgress: pct(o.progress),
    option: str(o.option),
    seasons,
    episodes,
  };
}

/**
 * الأعمالُ التي تُقرأ صفحاتُها، بالأولويّة (مراجعةُ الوكيل الثاني، البند ٥): ما في «متابعة المشاهدة» أوّلاً (آخرُ معرّفٍ مرافقٍ — قيس
 * أنّه المسلسل)، ثمّ ما ظهر جديداً في «إعادة مشاهدة»، ثمّ المسلسلاتُ المعروفة — فلا يحجب صفٌّ طويلٌ من المنتهي ما يُشاهَد الآن.
 * `done`: ما قُرئ وحُسم من «إعادة مشاهدة» (فيلمٌ سُجّل أو صار من اللقطة) — لا يُعاد.
 */
export function disEntitiesToRead(home: DisHome, known: string[] = [], max = 20, done: ReadonlySet<string> = new Set(), pending: string[] = []): string[] {
  const cw = home.cw.flatMap((c) => (c.ids.length ? [c.ids[c.ids.length - 1]] : []));
  const fresh = home.rewatch.filter((id) => !done.has(id));
  /* T771 — ما فاتته صفحتُه سابقاً يُقرأ قبل غيره: لا يسقط خلف الحدّ فيُسأل عنه وصفحتُه لم تُجرَّب */
  const waiting = fresh.filter((id) => pending.includes(id));
  return [...new Set([...cw, ...waiting, ...fresh, ...known])].slice(0, max);
}

/**
 * أبعدُ حلقةٍ شوهدت في المسلسل — من نسب الحلقات (٩٠٪ فأكثر)، ومن الحلقة المعروضة للمتابعة: إن بلغت ٩٠٪ فهي، وإلّا فالتي قبلها
 * (وفي أوّل موسمٍ تالٍ: آخرُ حلقةٍ في الموسم السابق بعدده). لا شيء إن لم يبدأ العضوُ المسلسلَ (لا نسبةَ ولا متابعة).
 */
export function disFarthest(en: DisEntity): { s: number; e: number } | null {
  const better = (a: { s: number; e: number } | null, b: { s: number; e: number } | null) =>
    !a ? b : !b ? a : b.s > a.s || (b.s === a.s && b.e > a.e) ? b : a;
  let best: { s: number; e: number } | null = null;
  for (const ep of en.episodes) if (ep.s > 0 && ep.progress != null && ep.progress >= DISNEY_WATCHED_PCT) best = better(best, { s: ep.s, e: ep.e });
  const f = en.featured;
  const started = en.featuredProgress != null || en.option === "resume" || en.option === "continue" || en.episodes.some((x) => (x.progress ?? 0) > 0);
  if (f && f.s > 0 && started) {
    if (en.featuredProgress != null && en.featuredProgress >= DISNEY_WATCHED_PCT) best = better(best, f);
    else if (f.e > 1) best = better(best, { s: f.s, e: f.e - 1 });
    else if (f.s > 1) {
      const prev = en.seasons.find((x) => x.n === f.s - 1);
      if (prev && prev.count > 0) best = better(best, { s: f.s - 1, e: prev.count });
    }
  }
  return best;
}

/** ما بدأه العضوُ ولم يبلغ ٩٠٪ — شكلُ «بدأته ولم تكمله» في المنصّات الأخرى */
export interface DisPartial {
  id: string;
  title: string;
  show: string | null;
  season: number | null;
  episode: number | null;
  share: number | null;
  at: string;
}

/** فيلمٌ كان في «متابعة المشاهدة» — يُحفظ على الجهاز ليُعرف غيابُه في المزامنة التالية */
export interface DisCwMovie {
  playId: string;
  title: string;
  ids: string[];
}

/**
 * لقطةُ الجهاز بين مزامنتين (لا وقتَ مشاهدةٍ في Disney+، فهي التي تقول ما جدّ):
 * - `far`: أبعدُ حلقةٍ عُرفت لكلِّ مسلسل `[الموسم، الحلقة]` — لا تنقص أبداً، فإعادةُ المشاهدة وعودةُ المسلسل المنتهي إلى أوّله لا
 *   تُحسبان مشاهدةً جديدة (المراجعة، البند ٦).
 * - `rewatch`: «إعادة مشاهدة» كما قُرئت آخرَ مرّة — ما يظهر فيها جديداً انتهى بعدها.
 * - `done`: الأفلامُ التي حُسمت (سُجّلت أو سُئل عنها أو كانت من الأصل) — لا تُعاد.
 * - `cwMovies`: أفلامُ «متابعة المشاهدة» آخرَ مرّة — غيابُ أحدها بلا «إعادة مشاهدة» سؤال.
 */
export interface DisSnapshot {
  far: Record<string, [number, number]>;
  rewatch?: string[];
  done: string[];
  cwMovies: DisCwMovie[];
  /**
   * 🆕 T771 — **ما ظهر جديداً في «إعادة مشاهدة» ولم تُقرأ صفحتُه** (معرّفُه ← عددُ المزامنات التي فاتته). كان العملُ جديداً في مزامنةٍ واحدةٍ
   * فقط: إن لم تُقرأ صفحتُه فيها صار في اللقطة «قديماً» وضاع («المتدرب» — أحمد ٥ ديسمبر: «شاهدته بعد المزامنه و كل شي انضاف إلا هو»).
   * الآن يبقى جديداً حتى تُقرأ صفحتُه، وبعد `PENDING_ASK` مزامناتٍ بلا صفحة يُسأل عنه باسم بطاقته «شاهدته؟».
   */
  pending?: Record<string, number>;
}

/** مزامناتٌ تفوت صفحةَ العمل قبل أن يُسأل عنه باسم بطاقته */
export const PENDING_ASK = 3;

export interface DisBuild {
  /** ما يُسجَّل (أو يُسأل عنه كلُّه إن كان المفتاحُ مطفأ) */
  records: RawRecord[];
  /** فيلمٌ غاب من «متابعة المشاهدة» ولم يظهر في «إعادة مشاهدة» ⇐ «شاهدته؟» دائماً */
  ask: RawRecord[];
  /** الاسمُ العربيُّ لكلِّ اسمٍ إنجليزيٍّ أُرسل — يُعاد به ما لم يُطابَق */
  arabic: Record<string, string>;
  partial: DisPartial[];
  /** اللقطةُ التالية */
  next: DisSnapshot;
  /** المسلسلاتُ التي قُرئت — تُقرأ في المزامنات التالية وإن خرجت من الصفوف */
  shows: string[];
  skipped: number;
}

const higher = (a: [number, number] | undefined, s: number, e: number) => !a || s > a[0] || (s === a[0] && e > a[1]);

/**
 * القراءةُ ⇐ صفوفُ استيراد.
 * - `after` null (أوّلُ ربطٍ باستيرادٍ أو «استيراد الكل»): كلُّ ما شوهد.
 * - لا لقطةَ بعد (`prev` null، رُبط دون استيراد): لا شيءَ يُسجَّل — اللقطةُ وحدَها.
 * - مع اللقطة: المسلسلُ المعروف ⇐ إن تقدّمت أبعدُ حلقة؛ والمسلسلُ الجديدُ على اللقطة ⇐ إن كان في «متابعة المشاهدة» الآن أو ظهر
 *   جديداً في «إعادة مشاهدة» (وإلّا فهو تاريخٌ قديمٌ قُرئ أوّلَ مرّة — لقطةٌ بلا تسجيل، المراجعة البند ٨)؛ والفيلمُ ⇐ إن ظهر جديداً
 *   في «إعادة مشاهدة». الحلقةُ ⇐ `ep-name` بأبعدها (ما قبلها يُعلَّم في الخادم)، والفيلمُ ⇐ `movie-name`.
 */
export function buildDisRecords(
  home: DisHome,
  entities: Map<string, DisEntity>,
  opts: { after?: number | null; prev?: DisSnapshot | null; now?: number } = {},
): DisBuild {
  const after = opts.after ?? null;
  const prev = opts.prev ?? null;
  const all = after == null;
  const at = new Date(opts.now ?? Date.now()).toISOString();
  const records: RawRecord[] = [];
  const ask: RawRecord[] = [];
  const arabic: Record<string, string> = {};
  const partial: DisPartial[] = [];
  const shows: string[] = [];
  const far: Record<string, [number, number]> = { ...(prev?.far ?? {}) };
  const done = new Set(prev?.done ?? []);
  const prevRewatch = prev?.rewatch ? new Set(prev.rewatch) : null;
  /* T771 — ما فاتته صفحتُه سابقاً يبقى «جديداً» */
  const prevPending = prev?.pending ?? {};
  const isNew = (id: string) => prevRewatch != null && (!prevRewatch.has(id) || prevPending[id] != null);
  const pending: Record<string, number> = {};
  const inCw = new Set(home.cw.flatMap((c) => c.ids));
  let skipped = 0;
  const nameOf = (en: DisEntity) => {
    if (en.titleEn && en.titleEn !== en.titleAr) arabic[en.titleEn] = en.titleAr;
    return en.titleEn ?? en.titleAr;
  };

  for (const en of entities.values()) {
    if (en.type === "series") {
      shows.push(en.id);
      const f = disFarthest(en);
      if (!f) continue;
      const before = far[en.id];
      const fresh =
        all ||
        (prev != null &&
          (before ? higher(before, f.s, f.e) : inCw.has(en.id) || (home.hasRewatch && home.rewatch.includes(en.id) && isNew(en.id))));
      if (higher(before, f.s, f.e)) far[en.id] = [f.s, f.e];
      if (!fresh) continue;
      records.push({ kind: "ep-name", show: nameOf(en), s: f.s, e: f.e, at, ...(en.year ? { year: en.year } : {}) });
      continue;
    }
    /* فيلمٌ: منتهٍ يقيناً حين يكون في «إعادة مشاهدة» (صفحتُه لا تقول شيئاً بعد النهاية) */
    if (!home.rewatch.includes(en.id) || done.has(en.id)) continue;
    done.add(en.id);
    const fresh = all || (prev != null && isNew(en.id));
    if (fresh) records.push({ kind: "movie-name", name: nameOf(en), at, ...(en.year ? { year: en.year } : {}) });
  }

  /* 🆕 T771 — جديدٌ في «إعادة مشاهدة» ولم تُقرأ صفحتُه في هذه المزامنة: يُحمل إلى التالية جديداً، وبعد `PENDING_ASK` مرّاتٍ يُسأل عنه باسم
     بطاقته («شاهدته؟» لا كتابة — البطاقةُ لا تقول أفيلمٌ هو أم مسلسل، والسؤالُ يُردّ). بلا اسمٍ يبقى معلّقاً حتى تُقرأ صفحتُه */
  if (prev != null && home.hasRewatch) {
    for (const id of home.rewatch) {
      if (done.has(id) || entities.has(id) || !isNew(id)) continue;
      const tries = (prevPending[id] ?? 0) + 1;
      const title = home.rewatchTitles[id];
      if (tries >= PENDING_ASK && title) {
        done.add(id);
        ask.push({ kind: "movie-name", name: title, at });
      } else pending[id] = Math.min(tries, PENDING_ASK);
    }
  }

  /* «متابعة المشاهدة»: ما دون ٩٠٪ «بدأته ولم تكمله»، والأفلامُ لقطةٌ للمزامنة التالية */
  const cwMovies: DisCwMovie[] = [];
  for (const c of home.cw) {
    const ent = c.ids.map((i) => entities.get(i)).find((x) => !!x);
    if (!c.episode) cwMovies.push({ playId: c.playId, title: ent?.titleEn ?? c.title, ids: c.ids });
    if (c.progress == null || c.progress < DISNEY_MIN_STARTED_PCT || c.progress >= DISNEY_WATCHED_PCT) continue;
    partial.push({
      id: c.playId,
      title: ent?.titleEn ?? c.title,
      show: c.episode ? (ent?.titleEn ?? c.title) : null,
      season: c.episode?.s ?? null,
      episode: c.episode?.e ?? null,
      share: c.progress / 100,
      at,
    });
  }

  /* فيلمٌ كان في «متابعة المشاهدة» وغاب الآن ولم يظهر في «إعادة مشاهدة»: أنهاه أو حذفه بيده — يُسأل ولا يُكتب (أحمد «١أ»).
     لا يُسأل إلّا والصفّان مقروءان كلاهما الآن (صفٌّ لم يُرسم ليس دليلَ غياب) ومع لقطةٍ سابقة */
  if (prev && home.hasCw && home.hasRewatch) {
    const nowIds = new Set(home.cw.map((c) => c.playId));
    for (const m of prev.cwMovies) {
      if (nowIds.has(m.playId) || m.ids.some((i) => home.rewatch.includes(i))) continue;
      const ent = m.ids.map((i) => entities.get(i)).find((x) => !!x && x.type === "movie");
      const id = ent?.id ?? m.playId;
      if (done.has(id)) continue;
      done.add(id);
      if (ent) ask.push({ kind: "movie-name", name: nameOf(ent), at, ...(ent.year ? { year: ent.year } : {}) });
      else if (m.title) ask.push({ kind: "movie-name", name: m.title, at });
      else skipped++;
    }
  }
  return {
    records,
    ask,
    arabic,
    partial,
    next: {
      far,
      rewatch: home.hasRewatch ? home.rewatch : prev?.rewatch,
      done: [...done].slice(-2000),
      cwMovies: home.hasCw ? cwMovies : (prev?.cwMovies ?? []),
      /* صفٌّ لم يُرسم الآن لا يمحو ما ينتظر */
      pending: home.hasRewatch ? pending : (prev?.pending ?? {}),
    },
    shows,
    skipped,
  };
}

/** الصفوفُ التي لم تُطابَق بالإنجليزيّة ⇐ نفسُها باسمها العربيّ (أحمد «باللغتين عشان ما يضيع شيء») */
export function arabicRetry(records: RawRecord[], unmatched: string[], arabic: Record<string, string>): RawRecord[] {
  const miss = new Set(unmatched);
  const out: RawRecord[] = [];
  for (const r of records) {
    if (r.kind === "ep-name" && miss.has(r.show) && arabic[r.show]) out.push({ ...r, show: arabic[r.show] });
    else if (r.kind === "movie-name" && miss.has(r.name) && arabic[r.name]) out.push({ ...r, name: arabic[r.name] });
  }
  return out;
}

/** ملخّصُ القراءة للقياس — أعدادٌ لا أسماء: `c` متابعة · `r` إعادة مشاهدة · `s` مسلسلات قُرئت · `m` أفلام · `e` حلقاتٌ بنسبة */
export function disShape(home: DisHome, entities: Map<string, DisEntity>): string {
  const n = (x: number) => Math.min(99, x);
  const list = [...entities.values()];
  return `c${n(home.cw.length)}r${n(home.rewatch.length)}s${n(list.filter((x) => x.type === "series").length)}m${n(list.filter((x) => x.type === "movie").length)}e${n(list.reduce((k, x) => k + x.episodes.filter((y) => y.progress != null).length, 0))}`;
}

/* ====== 🆕 T851 — **«قائمتي» في Disney+** (`/browse/watchlist`، مقيسةٌ ٨ ديسمبر بمسلسلٍ وفيلمٍ أُضيفا للقياس ثمّ حُذفا) ======
 * البطاقاتُ معرّفاتٌ وحدها (لا اسمَ ولا نوع) — فاسمُ كلِّ عملٍ ونوعُه وسنةُ صدوره من صفحته (`parseDisEntity`): الإنجليزيُّ حين يُعرف
 * (`internalTitle`) وإلّا العربيّ. وما قُرئ اسمُه مرّةً يبقى في ملفّ الجهاز فلا تُقرأ صفحتُه ثانية.
 */
export function parseDisWatchlist(raw: unknown): { ids: string[]; total: number | null } | null {
  const o = obj(raw);
  if (!o || o.kind !== "watchlist" || !Array.isArray(o.ids)) return null;
  const ids: string[] = [];
  for (const v of o.ids) {
    const id = uuid(v);
    if (id && !ids.includes(id)) ids.push(id);
  }
  /* العددُ غائب ⇒ `null`: القراءةُ تُحسب ناقصة (`buildDisMyList`) */
  return { ids, total: int(o.total, 100_000) };
}

/**
 * معرّفاتُ القائمة ⇐ أعمالُها بترتيبها: من صفحةٍ قُرئت الآن، وإلّا ممّا عُرف في مزامنةٍ سابقة. وما لم يُعرف بعد (`missing`) تُقرأ صفحتُه
 * في المزامنة التالية — والقائمةُ حينها ناقصة (`more`)، فلا يُحذف بها شيءٌ من Loopz.
 */
export function buildDisMyList(list: { ids: string[]; total: number | null }, known: MyListItem[], entities: Map<string, DisEntity>): { items: MyListItem[]; missing: string[]; more: boolean } {
  const byId = new Map(known.filter((k) => k.id).map((k) => [k.id as string, k]));
  const items: MyListItem[] = [];
  const missing: string[] = [];
  for (const id of list.ids) {
    const en = entities.get(id);
    const title = en ? (en.titleEn ?? en.titleAr).trim() : "";
    /* الاسمُ العربيُّ للمحاولة الثانية: «Zootropolis» (الاسمُ الداخليُّ البريطانيّ، مقيس) قد لا يطابق ويطابق «زوتروبوليس» */
    if (en && title) items.push({ kind: en.type === "series" ? "show" : "movie", title, year: en.year, id, alt: en.titleEn ? en.titleAr : null });
    else if (byId.has(id)) items.push(byId.get(id) as MyListItem);
    else missing.push(id);
  }
  /* ناقصةٌ إن بقي عملٌ بلا اسم، أو لم يُعرف العدد، أو خالفه ما قُرئ (أقلّ: لم تُرسم كلُّها · أكثر: رابطٌ من غير القائمة) */
  return { items, missing, more: missing.length > 0 || list.total == null || list.ids.length !== list.total };
}
