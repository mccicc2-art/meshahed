import { File, Paths } from "expo-file-system";
import { useQuery } from "@tanstack/react-query";
import { api, queryClient, write } from "../../api";
import { LINKS_KEY } from "../api";
import { mark } from "../../perfMarks";
import { ATV_GONE_WATCHED_SHARE, atvActiveShows, atvCwMovies, atvIsFinale, atvMoviesGone, atvPrevEpisode, atvShape, atvShowsToRead, atvSyntheticEp, buildAtvRecords, parseAtvCw, parseAtvShow, type AtvBuild, type AtvContent, type AtvCwMovie, type AtvCwShow, type AtvRead } from "@/core/appletv";
import type { RawRecord } from "@/core/importParse";
import type { DeviceLinksState, NetflixAddedList, NetflixLinkBody, PlatformLinkInfo, PlatformLinkResult } from "@/core/contracts/deviceLinks";
import type { NfxAdded, NfxLocal, SyncOutcome, SyncPhase } from "../netflix/sync";
import { platformAdded, importOrAsk } from "../netflix/sync";
import type { AtvWebRef } from "./bridge";

/**
 * ====== 🆕 مزامنةُ Apple TV — القراءةُ ثمّ المطابقةُ ثمّ الكتابة (المهمّة ٦٥٢) ======
 *
 * أختُ `prime/sync.ts` بقواعدها: مسارُ الاستيراد الواحد (`importOrAsk`، المصدرُ `appletv`)، وما سبق لا يُعاد، وما دون ٩٠٪ «بدأته ولم
 * تكمله». 🆕 T919 — **القراءةُ من بيانات الخادم المضمّنة في صفحات الموقع** (فحصُ ١١ ديسمبر، `core/appletv.ts`) لا من الواجهة:
 * ١. رفُّ «متابعة المشاهدة» — ما بدأه العضو، والحلقةُ **التالية** لكلِّ مسلسلٍ يتابعه ⇒ ما قبلها مشاهَد (والخادمُ يكمل ما قبله، T612).
 * ٢. صفحةُ كلِّ مسلسلٍ منه ومن المزامنات السابقة ⇒ عددُ حلقات مواسمه، وما رسمه الخادمُ من حلقاته بـ`isWatched`.
 * ٣. ما غاب عن الرفّ: فيلمٌ قريبٌ من نهايته شوهد وإلّا يُسأل «شاهدته؟» (خالد «ز١»)، ومسلسلٌ عند خاتمته وقريبٌ من نهايتها أُنهي.
 * **حلقاتُ المسلسل بلا وقتِ مشاهدة** — فاللقطةُ على الجهاز (`known`: ما كان مشاهَداً في المزامنة السابقة) تقول ما جدّ، ولا يُعاد ما سبق
 * (أحمد: «الاستيرادُ أوّلَ مرّة، ثمّ المزامنةُ لما جدّ»).
 */
const KEEP = 100;
const GAP_MS = 250;
/** مسلسلاتٌ تُقرأ صفحاتُها في المزامنة الواحدة على الأكثر */
const MAX_SHOWS = 30;
/** ما يُحفظ من اللقطة والمسلسلات المعروفة */
const KNOWN_MAX = 6000;
const SHOWS_KEEP = 40;
/** القراءةُ تقف قبل مهلة المضيف (ثلاثُ دقائق) ويُبنى بما قُرئ — لا تضيع المزامنةُ كلُّها بالمهلة (مراجعةُ الوكيل الثاني) */
/* المضيفُ ينتظر الصفحةَ حتى نصف دقيقة قبل القراءة، والمهلةُ ثلاثُ دقائق — فالقراءةُ دقيقةٌ ونصف، وكلُّ طلبٍ بما بقي منها */
const READ_BUDGET_MS = 90_000;
/** ما يُحفظ من أفلام «تابع المشاهدة» ومسلسلاته */
const CW_MOVIES_KEEP = 40;
const CW_SHOWS_KEEP = 60;
const ASKED_KEEP = 200;

export type AtvLocal = NfxLocal & {
  /** معرّفاتُ ما كان مشاهَداً في آخر مزامنة — غيابُها يعني «لا لقطةَ بعد» */
  known?: string[];
  /** المسلسلاتُ التي قُرئت من قبل، الأحدثُ أوّلاً — تُقرأ حلقاتُها وإن خرجت من «تابع المشاهدة» (أنهى العضوُ موسمَها) */
  shows?: string[];
  /** 🆕 كلُّ مسلسلٍ ظهر في «تابع المشاهدة» أو سجلِّ التشغيل في مزامنةٍ سابقة (قُرئ أو لم يُقرأ) — به يُعرف القديمُ المؤجَّل من الجديد */
  seenShows?: string[];
  /** 🆕 T659 — أفلامُ «تابع المشاهدة» غيرُ المنتهية في آخر مزامنة (🆕 T919 — ومعها ما شوهد منها): الغائبُ منها شوهد أو يُسأل */
  cwMovies?: AtvCwMovie[];
  /** 🆕 T919 — مسلسلاتُ «تابع المشاهدة» في آخر مزامنة بحلقتها وعدد حلقات مواسمها: الغائبُ عند خاتمته أُنهي */
  cwShows?: AtvCwShow[];
  /** 🆕 T919 — أفلامٌ سُئل عنها «شاهدته؟» من قبل: لا تُسأل مرّةً ثانية (المراجعة) */
  askedMovies?: string[];
};

const fileOf = (uid: string) => new File(Paths.document, `appletv-${uid.replace(/[^a-z0-9-]/gi, "")}.json`);

export function readAtvLocal(uid: string): AtvLocal {
  try {
    const f = fileOf(uid);
    return f.exists ? (JSON.parse(f.textSync()) as AtvLocal) : {};
  } catch {
    return {};
  }
}

export function writeAtvLocal(uid: string, patch: Partial<AtvLocal>): AtvLocal {
  const next = { ...readAtvLocal(uid), ...patch };
  try {
    const f = fileOf(uid);
    if (!f.exists) f.create();
    f.write(JSON.stringify(next));
  } catch {
    /* الملفُّ للّقطة وصفوف «السجلّ» على الجهاز — فشلُه يعني أنّ المزامنةَ التالية تبدأ لقطةً جديدة ولا تستورد ما سبق */
  }
  return next;
}

export function clearAtvLocal(uid: string): void {
  try {
    const f = fileOf(uid);
    if (f.exists) f.delete();
  } catch {
    /* لا شيء */
  }
}

export const ATV_ADDED_KEY = [...LINKS_KEY, "appletv-added"] as const;

export function useAtvAdded(enabled: boolean) {
  return useQuery({
    queryKey: ATV_ADDED_KEY,
    queryFn: async () => (await api<NetflixAddedList>("/api/v1/me/links/appletv")).data,
    enabled,
    staleTime: 30_000,
  });
}

export function atvOf(d: DeviceLinksState | null | undefined): PlatformLinkInfo | null {
  return d?.platforms?.find((p) => p.platform === "appletv") ?? null;
}

const pause = () => new Promise((r) => setTimeout(r, GAP_MS));

type LocalPartial = NonNullable<NfxLocal["partial"]>[number] & { id?: string };

/** القراءةُ وما قيل عنها للقياس */
export type AtvReadOut = {
  read: AtvRead;
  shows: string[];
  recheck: Set<string>;
  /** `null`: الرفُّ لم يُقرأ — تبقى اللقطةُ السابقة */
  cwMovies: AtvCwMovie[] | null;
  /** 🆕 T919 — مسلسلاتُ الرفّ الآن (`null`: لم يُقرأ) */
  cwShows: AtvCwShow[] | null;
  /** 🆕 T919 — أفلامٌ غابت عن الرفّ قبل ٨٠٪: تُسأل «شاهدته؟» ولا تُكتب (خالد «ز١») */
  ask: AtvCwMovie[];
};

/**
 * 🆕 T919 — يقرأ رفَّ «متابعة المشاهدة» ثمّ صفحاتِ مسلسلاته (ومسلسلاتِ المزامنات السابقة) من بيانات الخادم المضمّنة.
 * `null`: لم يُجب الرفّ؛ `"auth"`: لا حساب. مسلسلٌ لم تُجب صفحتُه يسقط من هذه المزامنة وحدها (ما قبل حلقته التالية يُعرف من الرفّ وحده).
 */
export async function readAtv(web: AtvWebRef, stopped: () => boolean, pct?: (n: number) => void, local: AtvLocal = {}): Promise<AtvReadOut | null | "auth"> {
  const t0 = Date.now();
  const raw = await web.ssr("cw");
  if (raw === "auth") return "auth";
  if (!raw) {
    mark("nfx.sync", Date.now() - t0, { kind: "appletv.read", result: "none", why: web.why() || "-" });
    return null;
  }
  const src = typeof (raw as { src?: unknown }).src === "string" ? String((raw as { src: string }).src) : "-";
  /* 🔑 **كاملٌ** = صفحةُ الرفّ نفسُه بلا صفحةٍ تالية (`bridge.tsx`). وحدَه يُكتب لقطةً، ووحدَه يقارَن بلقطةٍ كاملةٍ قبله — فلا يُعدّ
     «غائباً» ما لم يُرسَم في صفحةٍ ناقصة (الرئيسيّة · رفٌّ لم يُعثر عليه)، ولا تُقارَن أوّلُ مزامنةٍ بعد التحديث بلقطة القراءة القديمة (المراجعة) */
  const full = (raw as { full?: unknown }).full === true;
  const compare = full && local.cwShows !== undefined && local.cwMovies !== undefined;
  const upNext = parseAtvCw(raw);
  const toRead = atvShowsToRead([upNext], local.shows ?? [], MAX_SHOWS);
  const shows = new Map<string, AtvContent[]>();
  const seasonsOf = new Map<string, Map<number, number>>();
  /* ما أجابت صفحتُه وحدَه «مقروء» — المسلسلُ الذي لم تُجب صفحتُه وله حلقةٌ مستنتَجةٌ يبقى «غيرَ مقروء» فلا يُستورد قديمُه بعدُ (المراجعة) */
  const readOk = new Set<string>();
  let failed = 0;
  let lastWhy = "-";
  for (let i = 0; i < toRead.length; i++) {
    if (stopped()) return null;
    const left = READ_BUDGET_MS - (Date.now() - t0);
    if (left < 5_000) break;
    const r = await web.ssr("show", toRead[i], Math.min(30_000, left));
    if (r === "auth") return "auth";
    const sh = r ? parseAtvShow(r) : null;
    if (sh) {
      shows.set(toRead[i], sh.eps);
      seasonsOf.set(toRead[i], sh.seasons);
      readOk.add(toRead[i]);
    } else {
      failed++;
      lastWhy = web.why() || "-";
    }
    pct?.(Math.round(((i + 1) / Math.max(1, toRead.length)) * 100));
    await pause();
  }
  const add = (sid: string, c: AtvContent) => {
    const list = shows.get(sid) ?? [];
    const same = list.find((x) => x.season === c.season && x.episode === c.episode);
    if (same) same.watched = true;
    else list.push(c);
    shows.set(sid, list);
  };
  /* الحلقةُ التي قبل التالية مشاهَدة (والخادمُ يعلّم ما قبلها، T612) — ومعرّفُها ثابتٌ فتعرفه اللقطةُ ولا يُعاد */
  let inferred = 0;
  for (const c of upNext) {
    if (c.type !== "episode" || !c.showId) continue;
    const prev = atvPrevEpisode(c.season, c.episode, seasonsOf.get(c.showId) ?? new Map());
    if (prev) {
      add(c.showId, atvSyntheticEp(c.showId, c.showTitle, prev.s, prev.e));
      inferred++;
    }
  }
  const nowShows = new Set(upNext.map((c) => c.showId).filter((x): x is string => !!x));
  /* مسلسلٌ غاب عن الرفّ وكان عند خاتمته وقريباً من نهايتها ⇒ أنهاها */
  let finales = 0;
  for (const p of compare ? (local.cwShows ?? []) : []) {
    if (nowShows.has(p.sid) || p.share == null || p.share < ATV_GONE_WATCHED_SHARE || p.s == null || p.e == null) continue;
    const seasons = seasonsOf.get(p.sid) ?? new Map(p.seasons);
    if (!atvIsFinale(p.s, p.e, seasons)) continue;
    add(p.sid, atvSyntheticEp(p.sid, p.show, p.s, p.e));
    finales++;
  }
  /* الأفلامُ الغائبة (خالد «ز١»): من ٨٠٪ فأكثر شوهدت، ودونها تُسأل */
  const history: AtvContent[] = [];
  const gonePlayed = new Set<string>();
  const ask: AtvCwMovie[] = [];
  const asked = new Set(local.askedMovies ?? []);
  for (const m of compare ? atvMoviesGone(local.cwMovies ?? [], upNext) : []) {
    if (m.share != null && m.share >= ATV_GONE_WATCHED_SHARE) {
      history.push({ id: m.id, type: "movie", title: m.title, showId: null, showTitle: null, season: null, episode: null, year: m.year, durationSec: null, watched: true, share: 1, at: null });
      gonePlayed.add(m.id);
    } else if (!asked.has(m.id)) ask.push(m);
  }
  /* القياس: من أين جاء الرفّ (`col` صفحتُه · `home` الرئيسيّة · `empty` حسابٌ بلا رفّ) وشكلُه، وكم صفحةَ مسلسلٍ أجابت وكم لم تُجب،
     وكم حلقةً استُنتجت (التي قبل التالية · الخاتمة) وكم فيلماً غاب — أعدادٌ لا أسماء */
  mark("nfx.sync", Date.now() - t0, {
    kind: "appletv.read",
    result: src,
    src: atvShape(upNext),
    count: shows.size,
    items: [...shows.values()].reduce((n, l) => n + l.length, 0),
    skip: failed,
    part: inferred + finales,
    why: failed ? lastWhy : `${full ? "f" : "p"}g${gonePlayed.size}a${ask.length}`,
  });
  const partial = (local.partial ?? []) as LocalPartial[];
  const recheck = new Set([...partial.map((p) => p.id).filter((x): x is string => typeof x === "string"), ...gonePlayed]);
  const cwShows: AtvCwShow[] | null = !full
    ? null
    : upNext
    .filter((c) => c.type === "episode" && !!c.showId)
    .map((c) => ({ sid: c.showId as string, show: c.showTitle, s: c.season, e: c.episode, share: c.share, seasons: [...(seasonsOf.get(c.showId as string) ?? new Map<number, number>())] }))
    .slice(0, CW_SHOWS_KEEP);
  return { read: { history, upNext, shows }, shows: [...readOk], recheck, cwMovies: full ? atvCwMovies(upNext).slice(0, CW_MOVIES_KEEP) : null, cwShows, ask };
}

/* 🆕 T659 — قراءةُ نافذة الدخول تنتظر جوابَ «استيراد؟» دقائقَ معدودة: الاستيرادُ يأخذها ولا يفتح الموقعَ من جديد */
const STASH_MS = 15 * 60_000;
let stash: { out: AtvReadOut; at: number } | null = null;
export function stashAtvRead(out: AtvReadOut): void {
  stash = { out, at: Date.now() };
}
/** قبل كلِّ قراءةٍ جديدة وعند الفكّ: لا تُستورد قراءةُ ربطٍ سابق (المراجعة) */
export function clearAtvRead(): void {
  stash = null;
}
export function takeAtvRead(): AtvReadOut | null {
  const s = stash;
  stash = null;
  return s && Date.now() - s.at < STASH_MS ? s.out : null;
}

export function buildAtv(out: AtvReadOut, after: number | null, local: AtvLocal): AtvBuild {
  /* مسلسلٌ لم يُقرأ في مزامنةٍ سابقة وليس فيما يُشاهَد الآن ⇐ لقطةٌ بلا تسجيل (`core/appletv.ts`) */
  /* ظهر في مزامنةٍ سابقة ولم يُقرأ (فاض عن الحدّ أو انتهت المهلة) ⇐ قديمٌ مؤجَّل: لقطةٌ بلا تسجيل. ولم يظهر قطّ ⇐ جديدٌ يُسجَّل
     (مراجعةُ الوكيل الثاني: «المقروء قبلُ» و«الجاري الآن» وحدَهما لا يفرّقان، فكلُّ ما يُقرأ أحدُهما) */
  const read = new Set(local.shows ?? []);
  const seenBefore = new Set(local.seenShows ?? []);
  const quiet = local.known ? new Set(out.shows.filter((id) => seenBefore.has(id) && !read.has(id))) : new Set<string>();
  return buildAtvRecords(out.read, { after, known: local.known ? new Set(local.known) : null, recheck: out.recheck, quiet });
}

/** مزامنةٌ كاملة: يقرأ، ويطابق، ويكتب، ويختم — كـ`runPrimeSync`، ومعها اللقطة */
export async function runAtvSync(
  web: AtvWebRef | null,
  uid: string,
  after: number | null,
  hooks: { stopped: () => boolean; phase: (p: SyncPhase) => void; pct: (n: number) => void; auto?: boolean; ask?: boolean },
  /** 🆕 T659 — قراءةٌ جاهزة من نافذة الدخول: لا تُفتح صفحة */
  pre: AtvReadOut | null = null,
): Promise<SyncOutcome> {
  hooks.phase("reading");
  hooks.pct(0);
  const local = readAtvLocal(uid);
  const out = pre ?? (web ? await readAtv(web, hooks.stopped, hooks.pct, local) : null);
  if (out === "auth") return { ok: false, reason: "signed-out" };
  if (!out) return { ok: false, reason: "unreadable" };
  if (hooks.stopped()) return { ok: false, reason: "stopped" };
  const built = buildAtv(out, after, local);
  let episodes = 0;
  let movies = 0;
  let shows = 0;
  let unmatched: string[] = [];
  let asked = 0;
  /* 🆕 T919 — فيلمٌ غاب عن الرفّ قبل ٨٠٪: «شاهدته؟» لا كتابة (خالد «ز١») — في مسار الأسئلة نفسِه لوضع «اسألني» */
  const askRecs: RawRecord[] = out.ask.map((m) => ({ kind: "movie-name", name: m.title, ...(m.year ? { year: m.year } : {}) }));
  if (askRecs.length) {
    const q = await importOrAsk("appletv", askRecs, { ...hooks, ask: true });
    if (!q) return { ok: false, reason: "stopped" };
    asked += q.asked;
    /* سُئل ⇐ يُحفظ الآن لا في آخر المزامنة: إن توقّفت بعده لا يُسأل الفيلمُ نفسُه ثانيةً (المراجعة) */
    const was = readAtvLocal(uid);
    writeAtvLocal(uid, {
      askedMovies: [...new Set([...out.ask.map((m) => m.id), ...(was.askedMovies ?? [])])].slice(0, ASKED_KEEP),
      ...(out.cwMovies ? { cwMovies: out.cwMovies } : {}),
    });
  }
  if (built.records.length) {
    const res = await importOrAsk("appletv", built.records, hooks);
    if (!res) return { ok: false, reason: "stopped" };
    episodes = res.episodes;
    movies = res.movies;
    shows = res.shows;
    unmatched = res.unmatched;
    asked += res.asked;
  }
  const newest = built.newest;
  const added: NfxAdded[] = hooks.ask
    ? []
    : built.records.flatMap((r): NfxAdded[] =>
        r.kind === "ep-name" ? [{ title: r.show, season: r.s, episode: r.e, at: r.at ?? "" }] : r.kind === "movie-name" ? [{ title: r.name, season: null, episode: null, at: r.at ?? "" }] : [],
      );
  const summary = platformAdded(added, episodes, movies, !!hooks.auto);
  try {
    await write<PlatformLinkResult>("/api/v1/me/links/appletv", {
      action: "sync",
      last_item_at: newest != null && (after == null || newest > after) ? new Date(newest).toISOString() : null,
      ...(summary ? { added: summary } : {}),
    } satisfies NetflixLinkBody);
  } catch {
    return { ok: false, reason: "server" };
  }
  const prev = readAtvLocal(uid);
  writeAtvLocal(uid, {
    expired: false,
    profile: false,
    /* اللقطةُ: ما كان مشاهَداً الآن وما كان من قبل (حلقاتُ مسلسلٍ لم يُقرأ هذه المرّة تبقى معروفة) */
    known: [...new Set([...built.watched, ...(prev.known ?? [])])].slice(0, KNOWN_MAX),
    shows: [...new Set([...out.shows, ...(prev.shows ?? [])])].slice(0, SHOWS_KEEP),
    ...(out.cwMovies ? { cwMovies: out.cwMovies } : {}),
    ...(out.cwShows ? { cwShows: out.cwShows } : {}),
    seenShows: [...new Set([...atvActiveShows([out.read.upNext, out.read.history]), ...(prev.seenShows ?? [])])].slice(0, 400),
    added: [...added, ...(prev.added ?? [])].slice(0, KEEP),
    unmatched: [...new Set([...unmatched, ...(prev.unmatched ?? [])])].slice(0, KEEP),
    partial: [
      ...built.partial,
      ...((prev.partial ?? []) as LocalPartial[]).filter((p) => !p.id || (!built.recorded.includes(p.id) && !built.partial.some((x) => x.id === p.id))),
    ].slice(0, KEEP),
  });
  await queryClient.invalidateQueries({ queryKey: LINKS_KEY });
  const items = out.read.history.length + out.read.upNext.length + [...out.read.shows.values()].reduce((n, l) => n + l.length, 0);
  return { ok: true, episodes, movies, shows, newest, added: summary, asked, stats: { items, rec: built.records.length, part: built.partial.length, skip: built.skipped, unm: unmatched.length } };
}

export async function linkAtv(profileLabel: string, importAll: boolean): Promise<void> {
  await write<PlatformLinkResult>("/api/v1/me/links/appletv", { action: "link", profile_label: profileLabel, import_all: importAll } satisfies NetflixLinkBody);
  await queryClient.invalidateQueries({ queryKey: LINKS_KEY });
}

export async function unlinkAtv(): Promise<void> {
  stash = null;
  await write<PlatformLinkResult>("/api/v1/me/links/appletv", { action: "revoke" } satisfies NetflixLinkBody);
  await queryClient.invalidateQueries({ queryKey: LINKS_KEY });
}
