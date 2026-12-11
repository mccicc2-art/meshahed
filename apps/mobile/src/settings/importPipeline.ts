import { fixPairsFrom, type FixPair } from "@/core/importFix";
import { ApiError, api, write } from "../api";
import { groupForResolve, type RawRecord } from "@/core/importParse";
import { buildImport, IMPORT_CHUNK } from "@/core/importBuild";
import type { ImportPayload, ImportRunSource, ResolveRequest, ResolveResult } from "@/core/importer";
import { ASK_MAX, PLATFORM_ROUTE, type NetflixLinkBody, type PlatformAskItem, type PlatformKind, type PlatformLinkResult } from "@/core/contracts/deviceLinks";

/**
 * ====== 🆕 مسارُ الاستيراد بعد القراءة — المطابقةُ ثمّ التجميعُ ثمّ الكتابة ======
 *
 * 🔑 **قارئان لمسارٍ واحد** (D-145): شاشةُ الاستيراد (ملفّاتُ التصدير) واستيرادُ Plex (تاريخُ المشاهدة من سيرفر البيت، هجرة ٢٣٥).
 * كان المسارُ داخل `ImportScreen` بحرفه؛ ونسخةٌ ثانيةٌ منه في شاشة Plex كانت ستفترق عند أوّل إصلاحٍ في الدفعات أو الختام.
 * ⚖️ **المطابقةُ على الخادم** (مفتاحُ TMDB لا يغادره) **والكتابةُ دفعاتٍ صغيرة** يتقدّم بها الشريط، وما كُتب قبل «إيقاف» باقٍ —
 * والختامُ (`finish`) يُنادى حتى بعد الإيقاف: ما كُتب في المكتبة فعلاً والشاشاتُ يجب أن تراه.
 */
export type ImportPhase = "matching" | "writing";

/** 🆕 T922 — لماذا توقّف: العضوُ أوقفه (`user`) أو خرج من الشاشة (`left`) — والعطلُ يُكتب `err_<الحال>_<الخطوة>` في الختام */
export type ImportStopWhy = "user" | "left";

/**
 * 🆕 T922 (أحمد ١١ ديسمبر «نفذ») — **دفعةٌ تتعثّر تُعاد قبل أن يتوقّف الاستيرادُ كلُّه**: كان طلبٌ واحدٌ يُقطع (مهلةُ الخادم، شبكةٌ
 * تنقطع لحظة) فيُختم الاستيرادُ «أُلغي» وقد بقي نصفُه — وهذا ما رآه أعضاءُ Bingers عند خطوة الأفلام. الكتابةُ كلُّها `upsert`،
 * فإعادةُ الدفعة نفسِها آمنة. يُعاد ما كان عطلاً عابراً (الشبكة · ٥xx) مرّتين بمهلةٍ تكبر؛ وما سواه (مدخلٌ مرفوض · غيرُ مسجّل) لا.
 */
const RETRY_WAIT_MS = [1500, 4000];
/* ٤٢٩ لا يُعاد: نافذةُ الحدّ دقيقةٌ كاملة فلا تفرغ في ثوانٍ (مراجعةُ الوكيل، البند ٤) */
const transient = (e: unknown) => !(e instanceof ApiError) || e.status >= 500;
async function retried<T>(fn: () => Promise<T>, stopped: () => boolean): Promise<T> {
  for (let n = 0; ; n++) {
    try {
      return await fn();
    } catch (e) {
      if (n >= RETRY_WAIT_MS.length || !transient(e) || stopped()) throw e;
      await new Promise((r) => setTimeout(r, RETRY_WAIT_MS[n]));
      /* أوقفه العضوُ أثناء الانتظار ⇐ لا محاولةَ أخرى */
      if (stopped()) throw e;
    }
  }
}
/** رمزُ العطل للسجلّ: الحالُ (أو `net` للشبكة) والخطوة — حروفٌ صغيرةٌ وأرقامٌ و«_» وحدَها */
const errWhy = (e: unknown, stage: string) => `err_${e instanceof ApiError ? e.status : "net"}_${stage}`;
export type ImportResult = {
  shows: number;
  episodes: number;
  movies: number;
  lists: number;
  listsSkipped: number;
  /** 🆕 T507 — مراجعاتٌ كُتبت، وما لم يُكتب منها (بلا تقييم · بلا يوم · تقييمٌ مختلف) */
  reviews: number;
  reviewsSkipped: number;
  unmatched: string[];
  /** 🆕 T537 — أفلامٌ اختارتها المطابقةُ القديمة غيرَ ما تختاره اليوم: تُعرض على الخادم بشروطها لتُصحَّح بتأكيده */
  fixPairs: FixPair[];
};

export async function importRecords(
  records: RawRecord[],
  hooks: { stopped: () => boolean; phase: (p: ImportPhase) => void; pct: (n: number) => void; why?: () => ImportStopWhy },
  /** 🆕 Bingers — `keep`: «ما في Loopz يبقى» (`ImportPayload.keep`)، و`favoritesName`: اسمُ «المفضّلة» إن وُلدت بالاستيراد.
   *  🆕 T507 — `source`: مصدرُ الملفّ لسطر «استيراداتك» (غيابُه ⇐ لا سطر، كاستيراد Plex اليوم)، و`headers`: أسماءُ أعمدة الملفّ المجهول */
  opts: { keep?: boolean; favoritesName?: string; source?: ImportRunSource; headers?: string[]; writeSource?: ImportPayload["source"] } = {},
): Promise<ImportResult | null> {
  /* 🆕 T507 — الختامُ يحمل الحصيلة: الخادمُ يكتب منها سطرَ «استيراداتك» والسطحُ `app` من طريقه. `write`: الختامُ يحمل الوسوم —
     الرئيسيّةُ والمكتبةُ والإحصاءاتُ تُعاد مرّةً واحدةً لا مع كلِّ دفعة */
  /* 🆕 T922 — `why` مع «أُلغي»: الخادمُ يكتبه في السجلّ (والعطلُ ينبّه المديرين) — كان التوقّفُ بلا سببٍ يُعرف */
  const stopWhy = () => hooks.why?.() ?? "user";
  const finish = (summary: { status: "done" | "cancelled"; shows: number; episodes: number; movies: number; reviews: number; unmatched: number; why?: string }) =>
    write<{ done: true }>(
      "/api/v1/me/import/finish",
      opts.source ? { ...summary, source: opts.source, ...(opts.headers?.length ? { headers: opts.headers } : {}) } : {},
    );
  /* 🆕 T507 — آراءُ Letterboxd وعمودُ «المراجعة» وحدهما (`ratings.imported_from`، هجرة ٢٥٨) */
  /* 🆕 T876 — وآراءُ Serializd (هجرة ٣١٨) */
  const reviewFrom = opts.source === "letterboxd" ? "letterboxd" : opts.source === "auto" ? "auto" : opts.source === "serializd" ? "serializd" : undefined;
  // ===== المطابقة — ما وصل بمعرّف TMDB لا يمرّ من هنا (D-154) =====
  hooks.phase("matching");
  const { requests, keys } = groupForResolve(records);
  const resolved = new Map<string, ResolveResult>();
  for (let i = 0; i < requests.length; i += IMPORT_CHUNK.resolve) {
    if (hooks.stopped()) {
      /* 🆕 T507 — إيقافٌ قبل الكتابة يُسجَّل «أُوقف» أيضاً (مراجعةُ الوكيل، البند ٧) */
      if (opts.source) await finish({ status: "cancelled", shows: 0, episodes: 0, movies: 0, reviews: 0, unmatched: 0, why: stopWhy() });
      return null;
    }
    const slice: ResolveRequest[] = requests.slice(i, i + IMPORT_CHUNK.resolve);
    /* `api` لا `write`: المطابقةُ قراءةٌ بجسم — لا وسومَ تُبطَل. 🆕 T922 — تُعاد عند العطل العابر، وعطلٌ باقٍ يُختم بسببه */
    let out: ResolveResult[];
    try {
      out = await retried(
        async () => (await api<{ results: ResolveResult[] }>("/api/v1/me/import/resolve", { method: "POST", body: { requests: slice } })).data.results,
        hooks.stopped,
      );
    } catch (e) {
      if (opts.source) await finish({ status: "cancelled", shows: 0, episodes: 0, movies: 0, reviews: 0, unmatched: 0, why: errWhy(e, "matching") }).catch(() => undefined);
      throw e;
    }
    out.forEach((r, n) => resolved.set(keys[i + n], r));
    hooks.pct(Math.round(((i + slice.length) / requests.length) * 100));
  }

  const { shows, movies, lists, favorites, unmatched } = buildImport(records, resolved);
  const keep = opts.keep === true;

  // ===== الكتابة =====
  hooks.phase("writing");
  hooks.pct(0);
  let sC = 0;
  let eC = 0;
  let mC = 0;
  let lC = 0;
  let lSkip = 0;
  let rC = 0;
  let rSkip = 0;
  const steps =
    Math.ceil(shows.length / IMPORT_CHUNK.shows) + Math.ceil(movies.length / IMPORT_CHUNK.movies) + Math.ceil(lists.length / IMPORT_CHUNK.lists) + Math.ceil(favorites.length / IMPORT_CHUNK.favorites) || 1;
  let step = 0;
  /* `lists*` اختياريّان في الردّ: خادمٌ أقدمُ من هذا التطبيق لا يعيدهما (ولن تصله قوائم أصلاً) */
  /* 🆕 T922 — الخطوةُ الجارية لسطر العطل، والدفعةُ تُعاد عند العطل العابر */
  let stage = "shows";
  const apply = (payload: ImportPayload) => retried(() => applyOnce(payload), hooks.stopped);
  const applyOnce = async (payload: ImportPayload) =>
    (await api<{ shows: number; episodes: number; movies: number; lists?: number; listsSkipped?: number; reviews?: number; reviewsSkipped?: number }>("/api/v1/me/import/apply", { method: "POST", body: payload })).data;
  /* 🆕 T507 — خطأٌ في منتصف الكتابة يُختم «أُوقف» بما كُتب قبله (مراجعةُ الوكيل الثاني، البند ٨)، ثمّ يعود لمناديه كما كان */
  try {
    for (let i = 0; i < shows.length; i += IMPORT_CHUNK.shows) {
      if (hooks.stopped()) break;
      /* 🆕 `writeSource` — مزامنةُ نتفليكس تُوسم صفوفُها `netflix` (هجرة ٢٦٥)؛ وغيابُه `import` كما كان */
      const r = await apply({ shows: shows.slice(i, i + IMPORT_CHUNK.shows), movies: [], keep, reviewFrom, ...(opts.writeSource ? { source: opts.writeSource } : {}) });
      sC += r.shows;
      eC += r.episodes;
      rC += r.reviews ?? 0;
      rSkip += r.reviewsSkipped ?? 0;
      hooks.pct(Math.round((++step / steps) * 100));
    }
    stage = "movies";
    for (let i = 0; i < movies.length; i += IMPORT_CHUNK.movies) {
      if (hooks.stopped()) break;
      const r = await apply({ shows: [], movies: movies.slice(i, i + IMPORT_CHUNK.movies), keep, reviewFrom, ...(opts.writeSource ? { source: opts.writeSource } : {}) });
      mC += r.movies;
      rC += r.reviews ?? 0;
      rSkip += r.reviewsSkipped ?? 0;
      hooks.pct(Math.round((++step / steps) * 100));
    }
    /* قوائمُ IMDb بعد المكتبة — قائمةٌ في الطلب */
    stage = "lists";
    for (let i = 0; i < lists.length; i += IMPORT_CHUNK.lists) {
      if (hooks.stopped()) break;
      const r = await apply({ shows: [], movies: [], lists: lists.slice(i, i + IMPORT_CHUNK.lists) });
      lC += r.lists ?? 0;
      lSkip += r.listsSkipped ?? 0;
      hooks.pct(Math.round((++step / steps) * 100));
    }
    /* 🆕 مفضّلةُ Bingers بعد القوائم — تُضاف إلى «المفضّلة» الواحدة ولا تُقلَب */
    stage = "favorites";
    for (let i = 0; i < favorites.length; i += IMPORT_CHUNK.favorites) {
      if (hooks.stopped()) break;
      await apply({ shows: [], movies: [], favorites: favorites.slice(i, i + IMPORT_CHUNK.favorites), favoritesName: opts.favoritesName });
      hooks.pct(Math.round((++step / steps) * 100));
    }
  } catch (e) {
    await finish({ status: "cancelled", shows: sC, episodes: eC, movies: mC, reviews: rC, unmatched: unmatched.length, why: errWhy(e, stage) }).catch(() => undefined);
    throw e;
  }
  const stopped = hooks.stopped();
  await finish({ status: stopped ? "cancelled" : "done", shows: sC, episodes: eC, movies: mC, reviews: rC, unmatched: unmatched.length, ...(stopped ? { why: stopWhy() } : {}) });
  return {
    shows: sC,
    episodes: eC,
    movies: mC,
    lists: lC,
    listsSkipped: lSkip,
    reviews: rC,
    reviewsSkipped: rSkip,
    unmatched: unmatched.slice(0, 60),
    fixPairs: fixPairsFrom(resolved.values()),
  };
}

/**
 * ====== 🆕 T579 — **ما في السجلّ أسئلةٌ لا كتابة** (منصّةٌ أطفأ صاحبُها «إضافة مشاهداتي تلقائياً») ======
 * المطابقةُ نفسُها (`me/import/resolve` بدفعاتها) ثمّ التجميعُ نفسُه (`buildImport`) — **ثمّ لا كتابةَ في المكتبة**: ما طابق يُرسل إلى
 * بابِ المنصّة (`ask`) فيصير سؤالاً «شاهدتها؟» في الرئيسيّة والجرس. ما شوهد بنسبةٍ ناقصة لم يصل هنا أصلاً (قاعدةُ ٩٠٪ قبل القراءة).
 * يعيد عددَ الأسئلة التي كُتبت، وما لم يُطابَق — أو `null` إن أُوقف.
 */
export async function askRecords(
  records: RawRecord[],
  hooks: { stopped: () => boolean; phase: (p: ImportPhase) => void; pct: (n: number) => void },
  platform: PlatformKind,
): Promise<{ asked: number; unmatched: string[] } | null> {
  hooks.phase("matching");
  const { requests, keys } = groupForResolve(records);
  const resolved = new Map<string, ResolveResult>();
  for (let i = 0; i < requests.length; i += IMPORT_CHUNK.resolve) {
    if (hooks.stopped()) return null;
    const slice: ResolveRequest[] = requests.slice(i, i + IMPORT_CHUNK.resolve);
    const out = (await api<{ results: ResolveResult[] }>("/api/v1/me/import/resolve", { method: "POST", body: { requests: slice } })).data.results;
    out.forEach((r, n) => resolved.set(keys[i + n], r));
    hooks.pct(Math.round(((i + slice.length) / requests.length) * 100));
  }
  const { shows, movies, unmatched } = buildImport(records, resolved);
  const now = new Date().toISOString();
  const items: PlatformAskItem[] = [
    ...shows.flatMap((sh) => sh.episodes.map((e): PlatformAskItem => ({ kind: "tv", tmdb_id: sh.tmdbId, season: e.s, episode: e.e, at: e.at ?? now, title: sh.title }))),
    ...movies.filter((m) => m.watched).map((m): PlatformAskItem => ({ kind: "movie", tmdb_id: m.tmdbId, season: null, episode: null, at: m.at ?? now, title: m.title })),
  ]
    /* الأحدثُ أوّلاً — وما زاد على الحدّ يبقى في سجلّ المنصّة */
    .sort((a, b) => (a.at < b.at ? 1 : -1))
    .slice(0, ASK_MAX);
  hooks.phase("writing");
  if (!items.length) return { asked: 0, unmatched };
  const r = await write<PlatformLinkResult>(PLATFORM_ROUTE[platform], { action: "ask", items } satisfies NetflixLinkBody);
  return { asked: r.asked ?? 0, unmatched };
}

