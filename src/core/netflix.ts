/**
 * ====== 🆕 مزامنةُ نتفليكس — قراءةُ ما تعيده صفحاتُ نتفليكس نفسُها، وتحويلُه إلى صفوف استيراد (خطّة `PLAN-NETFLIX-SYNC.md`) ======
 *
 * 🔑 **لا يُقرأ شيءٌ من خادمنا**: متصفّحُ التطبيق على جهاز العضو يطلب صفحاتِ نتفليكس بجلسته هو (كوكي نتفليكس لا يغادر الجهاز)،
 * وهذا الملفُّ نقيٌّ لا يعرف الشبكة — يأخذ الردودَ ويعيد صفوفاً يفهمها مسارُ الاستيراد الواحد (`importRecords`، D-145).
 * فيُختبر بعيّناتٍ حقيقيّةٍ من حساب أحمد (`netflix.test.ts`، الفحص S0 في ٢٥ نوفمبر).
 *
 * ما تعطيه نتفليكس (مقيسٌ لا مفترض):
 * - **السجلّ** (`ViewingHistoryPaginated`): لكلِّ مشاهدةٍ معرّفُ الفيديو واسمُه ونوعُه، ومعرّفُ موسمه ومسلسله واسماهما، ووقتُ
 *   المشاهدة بالملّي ثانية. **بلا رقم حلقة ولا مدّة.**
 * - **الموسم** (`PreviewModalEpisodeSelectorSeasonEpisodes`): رقمُه، ولكلِّ حلقةٍ رقمُها واسمُها ومدّتُها و**أين توقّف العضو**.
 *   فمعرّفُ الحلقة يقرن الردّين بلا تخمين، والنسبةُ تحكم: **٩٠٪ فأكثر = شوهدت** (أحمد ٢٢ نوفمبر «١ ب»).
 * - **الأفلام** (`PreviewModalVideoTitleGroup`، مقيس ٢٥ نوفمبر على ملفّ خالد): أفلامٌ كثيرةٌ في طلبٍ واحد (`videoIds`)، ولكلٍّ
 *   أين توقّف العضو (`bookmark.position`) ومدّتُه (`displayRuntimeSec`) وسنتُه (`latestYear`). والقاعدةُ نفسُها: ٩٠٪.
 * - **الأسماء بالإنجليزيّة دائماً** (ترويسةُ اللغة): الملفُّ العربيّ يعطي «الوسيط الروحي» لـ«The Mentalist» — اسمٌ يطابق عملاً آخر.
 * - **رقمُ الطلب المحفوظ يتغيّر** مع نشرات نتفليكس: يُقرأ من حزمة الصفحة عند كلِّ مزامنة (`persistedIdIn`) ولا يُكتب ثابتاً.
 */
import type { RawRecord } from "./importParse.ts";
import { partialExtra, type PartialExtra } from "./positionMatch.ts";
import type { MyListItem } from "./mylist.ts";

/** نسبةُ «شوهدت» — ما دونها «بدأته ولم تكمله» ولا يدخل المكتبة (أحمد ٢٢ نوفمبر «١ ب») */
export const NETFLIX_WATCHED_SHARE = 0.9;

/** ترويسةُ اللغة التي تُرجع الأسماءَ بالإنجليزيّة — `?languages=` و`Accept-Language` لا يغيّران شيئاً (مقيس، ٢٥ نوفمبر) */
export const NETFLIX_LANG_HEADER = { "x-netflix.request.client.languages": "en-US" } as const;

/** اسما الطلبين المحفوظين كما في حزمة الموقع — منهما يُقرأ رقمُ كلٍّ منهما */
export const NETFLIX_OPS = {
  history: "ViewingHistoryPaginated",
  season: "PreviewModalEpisodeSelectorSeasonEpisodes",
  movies: "PreviewModalVideoTitleGroup",
  /** 🆕 T869 — «تفاصيل العمل»: ممثّلوه ومبتكروه (مقيس ٨ ديسمبر: Money Heist · Suits · The Office (U.S.) · SpongeBob، ٠٫٣ ثانية) */
  detail: "DetailModal",
} as const;

/** أفلامٌ في الطلب الواحد — دفعةٌ معقولةٌ لا تُثقل على نتفليكس في الاستيراد الأوّل الطويل */
export const NETFLIX_MOVIES_PER_REQUEST = 40;

/** نسخةُ الطلب المحفوظ التي يقبلها الخادم (مقيس، ٢٥ نوفمبر) */
export const NETFLIX_PQ_VERSION = 102;

export interface NetflixViewing {
  videoId: number;
  kind: "episode" | "movie" | "other";
  /** اسمُ الحلقة أو الفيلم */
  title: string;
  /** وقتُ المشاهدة (ملّي ثانية) */
  at: number;
  seasonId: number | null;
  seasonTitle: string | null;
  showId: number | null;
  showTitle: string | null;
}

export interface NetflixPage<T> {
  items: T[];
  hasNext: boolean;
  next: string | null;
}

export interface NetflixEpisode {
  videoId: number;
  number: number | null;
  title: string;
  runtimeSec: number | null;
  /** أين توقّف العضو (ثوانٍ) — `null`: لم يشغّلها قطّ */
  positionSec: number | null;
}

export interface NetflixSeason {
  seasonId: number;
  number: number | null;
  showId: number | null;
  /** مسلسلٌ يخفي أرقامَ حلقاته — رقمُها لا يُعتمد */
  hideNumbers: boolean;
  episodes: NetflixEpisode[];
  hasNext: boolean;
  next: string | null;
}

/** تقدّمُ فيلم (`PreviewModalVideoTitleGroup`) — موضعُ التوقّف صفرٌ يبقى «بدأته ولم تكمله»: قد تعيده نتفليكس إلى البداية بعد الانتهاء،
 *  ولا دليلَ أنه اكتمل (أحمد ٢٥ نوفمبر «١أ») */
export interface NetflixMovieProgress {
  runtimeSec: number | null;
  positionSec: number | null;
  /** سنةُ الفيلم في نتفليكس — تُعين المطابقةَ في TMDB حين يتشابه الاسم (البحثُ يتسامح بثلاث سنوات) */
  year?: number | null;
}

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : null);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && /^\d+$/.test(v) ? Number(v) : null);
const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

/**
 * رقمُ الطلب المحفوظ من نصّ حزمة الموقع — `null` إن لم يوجد (نتفليكس غيّرت شكلَ الحزمة ⇐ «تعذّرت المزامنة» لا تخمين).
 * الشكلُ المقيس: `ViewingHistoryPaginatedDocument={__meta__:{q:"d17f5a15-…"}`.
 */
export function persistedIdIn(bundle: string, op: string): string | null {
  const esc = op.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = new RegExp(`\\b${esc}Document=\\{__meta__:\\{q:"([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})"`).exec(bundle);
  return m ? m[1] : null;
}

/** جسمُ طلب السجلّ — صفحةٌ بعد صفحة بالمؤشّر */
export function historyRequest(id: string, profileGuid: string, first: number, after?: string | null) {
  return {
    operationName: NETFLIX_OPS.history,
    variables: { profileGuid, first, ...(after ? { after } : {}) },
    extensions: { persistedQuery: { id, version: NETFLIX_PQ_VERSION } },
  };
}

/** جسمُ طلب الموسم — الحلقاتُ صفحاتٌ بالمؤشّر أيضاً */
export function seasonRequest(id: string, seasonId: number, count: number, cursor?: string | null) {
  return {
    operationName: NETFLIX_OPS.season,
    variables: { seasonId, count, opaqueImageFormat: "WEBP", artworkContext: {}, ...(cursor ? { cursor } : {}) },
    extensions: { persistedQuery: { id, version: NETFLIX_PQ_VERSION } },
  };
}

/**
 * جسمُ طلب الأفلام — معرّفاتٌ في طلبٍ واحد.
 * 🆕 T851 (خالد ٨ ديسمبر «٥أ») — نتفليكس غيّرت متغيّرَه: صار نصوصاً باسمٍ آخر (`ids`) والطلبُ بالأرقام وحدها يُرفض (`INVALID_VARIABLES`،
 * مقيس) — فبقيت أفلامُ نتفليكس كلُّها «بدأته» منذ التغيير (فيلمٌ واحدٌ دخل من نتفليكس في شهرين). يُرسل الشكلان معاً: الخادمُ يقبل ما يعرفه.
 */
export function moviesRequest(id: string, videoIds: number[]) {
  return {
    operationName: NETFLIX_OPS.movies,
    variables: { ids: videoIds.map(String), videoIds },
    extensions: { persistedQuery: { id, version: NETFLIX_PQ_VERSION } },
  };
}

/**
 * 🆕 T869 — جسمُ «تفاصيل العمل» لعملٍ واحد — المتغيّراتُ كلُّها إلزاميّةٌ عند نتفليكس (مقيس ٨ ديسمبر: كلُّ ناقصٍ يُرفض
 * `INVALID_VARIABLES` باسمه)، وقيمُها قيمُ صفحة التصفّح نفسِها.
 */
export function detailRequest(id: string, videoId: number) {
  return {
    operationName: NETFLIX_OPS.detail,
    variables: {
      videoId,
      unifiedEntityId: `Video:${videoId}`,
      artworkContext: {},
      fetchPromoVideoOverride: false,
      hasPromoVideoOverride: false,
      includeCroppedLogo: false,
      isLiveEpisodic: false,
      promoVideoId: 0,
      textEvidenceUiContext: "BOB",
      videoMerchContext: "BROWSE",
      videoMerchEnabled: false,
    },
    extensions: { persistedQuery: { id, version: NETFLIX_PQ_VERSION } },
  };
}

/**
 * 🆕 T869 — ردُّ «تفاصيل العمل» ⇐ ممثّلوه بالترتيب. `null`: الردُّ ليس ردَّه (خطأٌ أو شكلٌ آخر). قائمةٌ فارغة: العملُ غيرُ متاحٍ في
 * بلد الحساب (مقيس: سبونج بوب ٧٠١٤٧٨١٩ من حسابٍ في بلدٍ آخر) — لا دليلَ فيها، لا «لا ممثّلين».
 */
export function parseNetflixCast(json: unknown): string[] | null {
  const d = obj(obj(json)?.data);
  const ents = d?.unifiedEntities;
  if (!Array.isArray(ents)) return null;
  const e = obj(ents[0]);
  if (!e) return [];
  const edges = obj(e.cast)?.edges;
  return (Array.isArray(edges) ? edges : [])
    .map((x) => str(obj(obj(x)?.node)?.name))
    .filter((x): x is string => !!x)
    .slice(0, 10);
}

/** ردُّ الأفلام ⇐ تقدّمُ كلِّ فيلمٍ بمعرّفه. ما ليس فيلماً أو بلا معرّفٍ يُتخطّى */
export function parseMovieProgress(json: unknown): Map<number, NetflixMovieProgress> {
  const out = new Map<number, NetflixMovieProgress>();
  /* 🆕 T851 — الردُّ الجديدُ تحت `entities` (مقيس ٨ ديسمبر، والفيلمُ بموضعه ومدّته وسنته كما كان)، والقديمُ تحت `videos` */
  const d = obj(obj(json)?.data);
  const videos = Array.isArray(d?.entities) ? d.entities : d?.videos;
  if (!Array.isArray(videos)) return out;
  for (const v of videos) {
    const o = obj(v);
    const id = num(o?.videoId);
    if (!o || id == null || o.__typename !== "Movie") continue;
    out.set(id, { positionSec: num(obj(o.bookmark)?.position), runtimeSec: num(o.displayRuntimeSec) ?? num(o.runtimeSec), year: num(o.latestYear) });
  }
  return out;
}

/** أفلامُ السجلّ التي يلزم طلبُ تقدّمها — مرّةً لكلِّ فيلم */
export function moviesToFetch(items: NetflixViewing[]): number[] {
  return [...new Set(items.filter((i) => i.kind === "movie").map((i) => i.videoId))];
}

/** ردُّ السجلّ ⇐ مشاهدات. ما لا يُفهم يُتخطّى بصمت — ردٌّ معطوبٌ لا يُسقط المزامنة كلَّها */
export function parseViewingHistory(json: unknown): NetflixPage<NetflixViewing> {
  const conn = obj(obj(obj(obj(json)?.data)?.profile)?.viewingHistoryPaginated);
  const edges = Array.isArray(conn?.edges) ? conn.edges : [];
  const items: NetflixViewing[] = [];
  for (const e of edges) {
    const node = obj(obj(e)?.node);
    const video = obj(node?.video);
    const videoId = num(video?.videoId);
    const at = num(node?.lastWatchedTimeMs);
    if (!video || videoId == null || at == null) continue;
    const type = str(video.__typename);
    const season = obj(video.parentSeason);
    const show = obj(video.parentShow);
    items.push({
      videoId,
      kind: type === "Episode" ? "episode" : type === "Movie" ? "movie" : "other",
      title: str(video.title),
      at,
      seasonId: num(season?.videoId),
      seasonTitle: str(season?.title) || null,
      showId: num(show?.videoId),
      showTitle: str(show?.title) || null,
    });
  }
  const info = obj(conn?.pageInfo);
  return { items, hasNext: info?.hasNextPage === true, next: str(info?.endCursor) || null };
}

/** ردُّ الموسم ⇐ موسمٌ بحلقاته — `null` إن لم يكن موسماً */
export function parseSeasonEpisodes(json: unknown): NetflixSeason | null {
  const videos = obj(obj(json)?.data)?.videos;
  const s = obj(Array.isArray(videos) ? videos[0] : null);
  const seasonId = num(s?.videoId);
  if (!s || seasonId == null) return null;
  const conn = obj(s.episodes);
  const edges = Array.isArray(conn?.edges) ? conn.edges : [];
  const episodes: NetflixEpisode[] = [];
  for (const e of edges) {
    const n = obj(obj(e)?.node);
    const videoId = num(n?.videoId);
    if (!n || videoId == null) continue;
    episodes.push({
      videoId,
      number: num(n.number),
      title: str(n.title),
      runtimeSec: num(n.runtimeSec) ?? num(n.displayRuntimeSec),
      positionSec: num(obj(n.bookmark)?.position),
    });
  }
  const info = obj(conn?.pageInfo);
  return {
    seasonId,
    number: num(s.number),
    showId: num(obj(s.parentShow)?.videoId),
    hideNumbers: s.hideEpisodeNumbers === true,
    episodes,
    hasNext: info?.hasNextPage === true,
    next: str(info?.endCursor) || null,
  };
}

/** يضمّ صفحاتِ الموسم الواحد — الحلقةُ المكرّرةُ تبقى مرّة */
export function mergeSeasonPages(a: NetflixSeason, b: NetflixSeason): NetflixSeason {
  const seen = new Set(a.episodes.map((e) => e.videoId));
  return { ...a, episodes: [...a.episodes, ...b.episodes.filter((e) => !seen.has(e.videoId))], hasNext: b.hasNext, next: b.next };
}

/** النسبةُ المشاهَدة (٠–١) — `null` إن غابت المدّةُ أو موضعُ التوقّف */
export function watchedShare(positionSec: number | null, runtimeSec: number | null): number | null {
  if (positionSec == null || runtimeSec == null || runtimeSec <= 0) return null;
  return Math.max(0, Math.min(1, positionSec / runtimeSec));
}

export function isWatched(positionSec: number | null, runtimeSec: number | null): boolean {
  const share = watchedShare(positionSec, runtimeSec);
  return share != null && share >= NETFLIX_WATCHED_SHARE;
}

/** مواسمُ يلزم طلبُها — مرّةً لكلِّ موسم مهما تكرّرت حلقاتُه في السجلّ */
export function seasonsToFetch(items: NetflixViewing[]): number[] {
  return [...new Set(items.filter((i) => i.kind === "episode" && i.seasonId != null).map((i) => i.seasonId as number))];
}

/** ما بدأه العضو ولم يبلغ ٩٠٪ — لصفّ «بدأته ولم تكمله» في صفحة نتفليكس، لا يدخل المكتبة */
export interface NetflixPartial extends PartialExtra {
  title: string;
  show: string | null;
  season: number | null;
  episode: number | null;
  /** النسبة (٠–١)، أو `null`: لم تُعرف */
  share: number | null;
  at: string;
}

export interface NetflixBuild {
  records: RawRecord[];
  partial: NetflixPartial[];
  /** ما لم يُفهم: حلقةٌ بلا موسمٍ مقروء، أو بلا رقم، أو نوعٌ آخر (مقاطعُ إضافيّة) */
  skipped: number;
  /** أحدثُ مشاهدةٍ في القراءة كلِّها (ملّي ثانية) — المزامنةُ التالية تبدأ بعده */
  newest: number | null;
}

/**
 * المشاهداتُ ⇐ صفوفُ استيراد.
 * - `after`: ما شوهد عند هذه اللحظة أو قبلها لا يُقرأ — آخرُ مزامنة (`last_item_at`) أو «من الآن فقط» (`since_at`)، أيُّهما أحدث.
 * - الحلقةُ: موسمُها مقروءٌ وفيه رقمُها ⇐ `ep-name` برقمَي نتفليكس، ومعرّفُ مسلسلها واسمُ حلقةٍ منه يُطابَق بهما المسلسلُ في TMDB.
 * - الفيلمُ: يدخل إن عُرف تقدّمُه وبلغ ٩٠٪ — وإن لم يُعرف (طلبُ الأفلام لم يُجب) أو كان موضعُه صفراً فهو «بدأته» لا مشاهدة.
 */
export function buildNetflixRecords(
  items: NetflixViewing[],
  seasons: Map<number, NetflixSeason>,
  movies: Map<number, NetflixMovieProgress> = new Map(),
  opts: { after?: number | null } = {},
): NetflixBuild {
  const after = opts.after ?? null;
  const records: RawRecord[] = [];
  const partial: NetflixPartial[] = [];
  let skipped = 0;
  let newest: number | null = null;
  for (const it of items) {
    if (newest == null || it.at > newest) newest = it.at;
    if (after != null && it.at <= after) continue;
    const at = new Date(it.at).toISOString();
    if (it.kind === "episode") {
      const season = it.seasonId != null ? seasons.get(it.seasonId) : undefined;
      const ep = season?.episodes.find((e) => e.videoId === it.videoId);
      const s = season?.number ?? null;
      const e = season && !season.hideNumbers ? (ep?.number ?? null) : null;
      if (!season || !ep || s == null || e == null || !it.showTitle || it.showId == null) {
        skipped++;
        continue;
      }
      if (!isWatched(ep.positionSec, ep.runtimeSec)) {
        partial.push({ title: ep.title || it.title, show: it.showTitle, season: s, episode: e, share: watchedShare(ep.positionSec, ep.runtimeSec), at, ...partialExtra(ep.runtimeSec, null) });
        continue;
      }
      records.push({ kind: "ep-name", show: it.showTitle, s, e, at, nfx: { show: String(it.showId), title: ep.title || it.title } });
    } else if (it.kind === "movie") {
      if (!it.title) {
        skipped++;
        continue;
      }
      const p = movies.get(it.videoId);
      if (!p || !isWatched(p.positionSec, p.runtimeSec)) {
        partial.push({ title: it.title, show: null, season: null, episode: null, share: p ? watchedShare(p.positionSec, p.runtimeSec) : null, at, ...partialExtra(p?.runtimeSec, p?.year) });
        continue;
      }
      records.push({ kind: "movie-name", name: it.title, at, ...(p.year && p.year > 1870 ? { year: p.year } : {}) });
    } else {
      skipped++;
    }
  }
  return { records, partial, skipped, newest };
}

/* ====== 🆕 T851 — **«قائمتي» في نتفليكس** (خالد ٨ ديسمبر «نفذ 3»، مقيسةٌ على ملفّ KHLD في Chrome خالد) ======
 * - **أين هي**: «قائمتي» صارت صفّاً في صفحة «نتفليكس الخاصة بي» (`/browse/my-list` ⇐ `categoryId: "myProfile"`). والصفحةُ تأتي
 *   مرسومةً من الخادم ومعها كاشُ GraphQL في نصّها (`netflix.reactContext.models.graphql = JSON.parse('…')`) — فتُقرأ بطلب الصفحة
 *   نفسِها من صفحة السجلّ بجلسة العضو، **بلا انتقالٍ ولا طلبٍ محفوظٍ جديد**.
 * - **أيُّ صفٍّ هو**: الاسمُ بلغة الملفّ («My List» · «قائمتي»)، ورقمُ تتبّعه (`trackId` = 273982100) واحدٌ في اللغتين (مقيس).
 *   فيُعرف بأيٍّ منهما، و**يُؤكَّد كلُّ عملٍ بعلامة نتفليكس نفسِها** (`isInPlaylist`) في طلب الأسماء — فلا يدخل عملٌ من صفٍّ آخر.
 * - **الاسمُ والسنةُ بالإنجليزيّة** من طلب الأعمال (`PreviewModalVideoTitleGroup` بترويسة اللغة) لا من الصفحة (لغةُ الملفّ).
 *   وسنةُ المسلسل من الصفحة (`releaseYear` — سنةُ صدوره)، لا من الطلب (`latestYear` — سنةُ آخر موسم، ٢٠٢٢ لـBetter Call Saul).
 * ⚠️ لم يُقَس صفٌّ أطولُ من ثلاثة أعمال: إن قال الكاشُ إنّ بعده المزيد (`hasNextPage`) يُقرأ الموجودُ ويُقال ذلك (`more`).
 */
export const NETFLIX_MYLIST_PATH = "/browse/my-list";
/** بدايةُ الكاش في نصّ الصفحة — ما بعدها نصٌّ بين علامتَي اقتباسٍ مفردتين حتى `');` */
export const NETFLIX_SSR_MARK = "netflix.reactContext.models.graphql = JSON.parse('";
export const NETFLIX_MYLIST_TRACK = 273982100;
const MYLIST_NAMES = new Set(["my list", "قائمتي"]);
/** أعمالٌ في طلب الأسماء الواحد */
export const NETFLIX_TITLES_PER_REQUEST = 40;

/**
 * نصٌّ بين علامتَي اقتباسٍ في JavaScript ⇐ قيمتُه، **بلا تنفيذ شيء** (لا `eval` ولا `Function` على نصٍّ من صفحةٍ أخرى).
 * المقيسُ `\\` و`\'` وحدهما، والبقيّةُ احتياطٌ لتغيّرٍ قادم. تسلسلٌ لا يُفهم ⇒ `null` (لا تخمين).
 */
export function unescapeJsLiteral(raw: string): string | null {
  let out = "";
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i];
    if (c !== "\\") {
      out += c;
      continue;
    }
    const n = raw[++i];
    if (n === undefined) return null;
    if (n === "x" || n === "u") {
      const len = n === "x" ? 2 : 4;
      const hex = raw.slice(i + 1, i + 1 + len);
      if (!new RegExp(`^[0-9a-fA-F]{${len}}$`).test(hex)) return null;
      out += String.fromCharCode(parseInt(hex, 16));
      i += len;
      continue;
    }
    const simple: Record<string, string> = { n: "\n", r: "\r", t: "\t", b: "\b", f: "\f", v: "\v", "0": "\0" };
    out += simple[n] ?? n;
  }
  return out;
}

/** ما في صفحة «قائمتي» من الكاش: الأعمالُ بترتيبها، وأيُّ صفٍّ وُجد، وهل بعده المزيد */
export interface NetflixMyListPage {
  entries: { videoId: number; kind: "show" | "movie" | "other"; releaseYear: number | null }[];
  /** وُجد صفُّ «قائمتي» بعينه — وإلّا جُمعت أعمالُ الصفحة كلِّها لتُصفّى بعلامة نتفليكس (`isInPlaylist`) */
  found: boolean;
  /** القراءةُ ليست القائمةَ كلَّها: بعدها المزيد، أو لم يُعرف الصفُّ بعينه — فلا يُخرج بها شيءٌ من المكتبة */
  more: boolean;
}

/** نصُّ الكاش (ما بين العلامتين، كما في الصفحة) ⇐ أعمالُ «قائمتي». كاشٌ لا يُفهم ⇒ `null` */
export function parseNetflixMyListCache(literal: string): NetflixMyListPage | null {
  const text = unescapeJsLiteral(literal);
  if (text == null) return null;
  let data: Obj | null;
  try {
    data = obj(obj(JSON.parse(text))?.data);
  } catch {
    return null;
  }
  if (!data) return null;
  const resolve = (v: unknown): Obj | null => {
    const o = obj(v);
    const ref = str(o?.__ref);
    return ref ? obj(data[ref]) : o;
  };
  const sections = Object.values(data)
    .map(obj)
    .filter((n): n is Obj => !!n && /Section$/.test(str(n.__typename)) && !!obj(n.entities));
  /* لا صفَّ في الصفحة أصلاً ⇒ تغيّر شكلُها: «لم تُقرأ» لا «قائمةٌ فارغة» (قائمةٌ فارغةٌ تُخرج من المكتبة ما أضافته — المراجعةُ المستقلّة) */
  if (!sections.length) return null;
  const mine = sections.filter((n) => num(obj(n.loggingData)?.trackId) === NETFLIX_MYLIST_TRACK || MYLIST_NAMES.has(str(n.displayString).toLowerCase()));
  const pick = mine.length ? mine : sections;
  const entries: NetflixMyListPage["entries"] = [];
  const seen = new Set<number>();
  let more = false;
  for (const s of pick) {
    const conn = obj(s.entities);
    if (obj(conn?.pageInfo)?.hasNextPage === true) more = true;
    for (const e of Array.isArray(conn?.edges) ? conn.edges : []) {
      const node = resolve(obj(e)?.node);
      const ue = resolve(node?.unifiedEntity);
      const ref = str(obj(node?.unifiedEntity)?.__ref) || str(node?.id);
      const videoId = num(ue?.videoId) ?? num(/videoId\\?"?:(\d+)|Video:(\d+)/.exec(ref)?.slice(1).find(Boolean));
      if (videoId == null || seen.has(videoId)) continue;
      seen.add(videoId);
      const type = str(ue?.__typename) || (ref.startsWith("Show:") ? "Show" : ref.startsWith("Movie:") ? "Movie" : "");
      entries.push({ videoId, kind: type === "Show" ? "show" : type === "Movie" ? "movie" : "other", releaseYear: num(ue?.releaseYear) });
    }
  }
  return { entries, found: mine.length > 0, more: mine.length === 0 || more };
}

/** جسمُ طلب الأعمال بمعرّفاتها — طلبُ الأفلام نفسُه (`moviesRequest`): يعيد المسلسلاتِ أيضاً بأسمائها وعلامة «قائمتي» (مقيس) */
export const titlesRequest = moviesRequest;

/** عملٌ من ردّ الأعمال */
export interface NetflixTitle {
  kind: "show" | "movie" | "other";
  title: string;
  latestYear: number | null;
  /** في «قائمتي» عند نتفليكس الآن (`isInPlaylist`) — `null`: لم يُذكر */
  inList: boolean | null;
}

/** ردُّ الأعمال ⇐ عملٌ لكلِّ معرّف. الشكلان: الجديدُ (`data.entities`، مقيس ٨ ديسمبر) والقديمُ (`data.videos`) */
export function parseNetflixTitles(json: unknown): Map<number, NetflixTitle> {
  const out = new Map<number, NetflixTitle>();
  const d = obj(obj(json)?.data);
  const list = Array.isArray(d?.entities) ? d.entities : Array.isArray(d?.videos) ? d.videos : [];
  for (const v of list) {
    const o = obj(v);
    const id = num(o?.videoId);
    if (!o || id == null) continue;
    const type = str(o.__typename);
    out.set(id, {
      kind: type === "Show" ? "show" : type === "Movie" ? "movie" : "other",
      title: str(o.title),
      latestYear: num(o.latestYear),
      inList: typeof o.isInPlaylist === "boolean" ? o.isInPlaylist : null,
    });
  }
  return out;
}

/**
 * الصفحةُ والأسماءُ ⇐ أعمالُ «قائمتي». عملٌ بلا اسمٍ إنجليزيّ يُترك (لا يُطابَق باسم لغة الملفّ وحدَه)، وما تقول نتفليكس إنّه
 * ليس في القائمة يُترك — وحين لم يُعرف الصفُّ بعينه (`found: false`) لا يُقبل إلّا ما أكّدته نتفليكس صراحةً.
 */
export function buildNetflixMyList(page: NetflixMyListPage, titles: Map<number, NetflixTitle>): { items: MyListItem[]; more: boolean } {
  const out: MyListItem[] = [];
  /* عملٌ في الصفّ لم يُعرف اسمُه ⇒ القراءةُ ناقصة: يبقى في القائمة عند نتفليكس، فلا يُعدّ خارجاً منها */
  let unnamed = false;
  for (const e of page.entries) {
    const t = titles.get(e.videoId);
    if (!t || !t.title) {
      if (page.found) unnamed = true;
      continue;
    }
    if (t.inList === false || (!page.found && t.inList !== true)) continue;
    const kind = t.kind !== "other" ? t.kind : e.kind;
    if (kind === "other") continue;
    const year = kind === "show" ? e.releaseYear : (t.latestYear ?? e.releaseYear);
    /* 🆕 T869 — سنةُ المسلسل عند نتفليكس سنةُ أوّل موسمٍ عندها (سبونج بوب ٢٠١١ والمسلسلُ ١٩٩٩) — تستبعد ولا تختار وحدها */
    out.push({ kind, title: t.title, year, id: String(e.videoId), ...(kind === "show" ? { yearSoft: true } : {}) });
  }
  return { items: out, more: page.more || unnamed };
}
