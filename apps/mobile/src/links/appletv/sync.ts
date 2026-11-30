import { File, Paths } from "expo-file-system";
import { useQuery } from "@tanstack/react-query";
import { api, queryClient, write } from "../../api";
import { LINKS_KEY } from "../api";
import { mark } from "../../perfMarks";
import { ATV_UPNEXT_PATH, atvActiveShows, atvCwMovies, atvEpisodesPath, atvMoviePath, atvMovieWatched, atvMoviesGone, atvPersonalOnly, atvShape, atvShowsToRead, buildAtvRecords, parseAtvPage, type AtvBuild, type AtvContent, type AtvCwMovie, type AtvRead } from "@/core/appletv";
import type { DeviceLinksState, NetflixAddedList, NetflixLinkBody, PlatformLinkInfo, PlatformLinkResult } from "@/core/contracts/deviceLinks";
import type { NfxAdded, NfxLocal, SyncOutcome, SyncPhase } from "../netflix/sync";
import { platformAdded, importOrAsk } from "../netflix/sync";
import type { AtvWebRef } from "./bridge";

/**
 * ====== 🆕 مزامنةُ Apple TV — القراءةُ ثمّ المطابقةُ ثمّ الكتابة (المهمّة ٦٥٢) ======
 *
 * أختُ `prime/sync.ts` بقواعدها: مسارُ الاستيراد الواحد (`importOrAsk`، المصدرُ `appletv`)، وما سبق لا يُعاد، وما دون ٩٠٪ «بدأته ولم
 * تكمله». والفرقُ في القراءة (الفحص S0، `core/appletv.ts`):
 * ١. سجلُّ التشغيل — إن أجاب وفيه أعمال (شكلُه يُقاس هنا أوّلَ مرّة: علامةُ `appletv.read`).
 * ٢. «تابع المشاهدة» — المسلسلاتُ الجارية وما بدأه العضو.
 * ٣. حلقاتُ كلِّ مسلسلٍ منها ومن المزامنات السابقة ⇒ ما شوهد منها (`isWatched`).
 * **حلقاتُ المسلسل بلا وقتِ مشاهدة** — فاللقطةُ على الجهاز (`known`: ما كان مشاهَداً في المزامنة السابقة) تقول ما جدّ، ولا يُعاد ما سبق
 * (أحمد: «الاستيرادُ أوّلَ مرّة، ثمّ المزامنةُ لما جدّ»).
 */
const KEEP = 100;
const GAP_MS = 250;
/** مسلسلاتٌ تُقرأ حلقاتُها في المزامنة الواحدة على الأكثر، وصفحاتُ الحلقات لكلٍّ منها */
const MAX_SHOWS = 30;
const EPISODE_PAGES = 10;
/** ما يُحفظ من اللقطة والمسلسلات المعروفة */
const KNOWN_MAX = 6000;
const SHOWS_KEEP = 40;
/** القراءةُ تقف قبل مهلة المضيف (ثلاثُ دقائق) ويُبنى بما قُرئ — لا تضيع المزامنةُ كلُّها بالمهلة (مراجعةُ الوكيل الثاني) */
/* المضيفُ ينتظر الصفحةَ حتى نصف دقيقة قبل القراءة، والمهلةُ ثلاثُ دقائق — فالقراءةُ دقيقةٌ ونصف، وكلُّ طلبٍ بما بقي منها */
const READ_BUDGET_MS = 90_000;
/** أفلامٌ تُفحص صفحاتُها في المزامنة الواحدة، وما يُحفظ من أفلام «تابع المشاهدة» */
const MAX_MOVIE_CHECKS = 8;
const CW_MOVIES_KEEP = 40;

export type AtvLocal = NfxLocal & {
  /** معرّفاتُ ما كان مشاهَداً في آخر مزامنة — غيابُها يعني «لا لقطةَ بعد» */
  known?: string[];
  /** المسلسلاتُ التي قُرئت من قبل، الأحدثُ أوّلاً — تُقرأ حلقاتُها وإن خرجت من «تابع المشاهدة» (أنهى العضوُ موسمَها) */
  shows?: string[];
  /** 🆕 كلُّ مسلسلٍ ظهر في «تابع المشاهدة» أو سجلِّ التشغيل في مزامنةٍ سابقة (قُرئ أو لم يُقرأ) — به يُعرف القديمُ المؤجَّل من الجديد */
  seenShows?: string[];
  /** 🆕 T659 — أفلامُ «تابع المشاهدة» غيرُ المنتهية في آخر مزامنة: الغائبُ منها تُسأل صفحتُه */
  cwMovies?: AtvCwMovie[];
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
export type AtvReadOut = { read: AtvRead; shows: string[]; recheck: Set<string>; /** `null`: الرفُّ لم يُقرأ — تبقى اللقطةُ السابقة */ cwMovies: AtvCwMovie[] | null };

/**
 * يقرأ سجلَّ التشغيل و«تابع المشاهدة» ثمّ حلقاتِ مسلسلاتهما (ومسلسلاتِ المزامنات السابقة). `null`: لم يُجب شيء؛ `"auth"`: لا حساب.
 * مسلسلٌ لم تُجب حلقاتُه يسقط من هذه المزامنة وحدها.
 */
export async function readAtv(web: AtvWebRef, stopped: () => boolean, pct?: (n: number) => void, local: AtvLocal = {}): Promise<AtvReadOut | null | "auth"> {
  const t0 = Date.now();
  /* 🆕 T659 — سجلُّ التشغيل لا يُطلب: يردّ ٤٠٥ بكلِّ معاملات الصفحة (قياسُ ٣٠ نوفمبر، مرّتين) — طريقٌ مسدود في الويب */
  const history: AtvContent[] = [];
  const u = await web.api(ATV_UPNEXT_PATH, { pages: 3 });
  if (u === "auth") return "auth";
  const uWhy = u ? "s200" : web.why() || "-";
  let upNext = u ? parseAtvPage(u) : [];
  /* طلبُنا للرفّ عاد بلا عمل (قياسُ ٣٠ نوفمبر: ٢٠٠ فارغ) ⇐ ما طلبته الصفحةُ نفسُها بحساب العضو: تُفتح رئيسيّتُها ويؤخذ ممّا حفظته
     ما يخصّه وحدَه (`atvPersonalOnly`) */
  let from = "api";
  let pg: Awaited<ReturnType<AtvWebRef["page"]>> = null;
  if (!upNext.length) {
    pg = await web.page(true);
    /* انتقالٌ كاملٌ أسقط الجواب: بعد استقرار الصفحة يؤخذ ما حفظته بلا انتقال */
    if (!pg) {
      await new Promise((r) => setTimeout(r, 3000));
      pg = await web.page(false);
    }
    const own = pg ? parseAtvPage(atvPersonalOnly(pg)) : [];
    if (own.length) {
      upNext = own;
      from = "page";
    } else from = pg ? "none" : "nopage";
  }
  if (!u && !pg) {
    mark("nfx.sync", Date.now() - t0, { kind: "appletv.read", result: "none", why: uWhy, src: from });
    return null;
  }
  const toRead = atvShowsToRead([upNext], local.shows ?? [], MAX_SHOWS);
  const shows = new Map<string, AtvContent[]>();
  for (let i = 0; i < toRead.length; i++) {
    if (stopped()) return null;
    const left = READ_BUDGET_MS - (Date.now() - t0);
    if (left < 5_000) break;
    const r = await web.api(atvEpisodesPath(toRead[i]), { pages: EPISODE_PAGES, ms: Math.min(30_000, left) });
    if (r === "auth") return "auth";
    if (r) shows.set(toRead[i], parseAtvPage(r, { showId: toRead[i] }));
    pct?.(Math.round(((i + 1) / Math.max(1, toRead.length)) * 100));
    await pause();
  }
  /* 🆕 T659 — الأفلام (أحمد «١ب»): فيلمٌ كان في «تابع المشاهدة» وغاب عنها ⇐ تُسأل صفحتُه؛ قالت «شوهد» فيُسجَّل، وإلّا يُترك.
     ما لم تُجب صفحتُه يبقى للمزامنة التالية. ⚠️ شكلُ صفحة الفيلم لم يُقَس على الجهاز — علامةُ `appletv.movie` تقول */
  /* الرفُّ قُرئ حقّاً: فيه عملٌ، أو جاء ممّا طلبته الصفحة — ردٌّ فارغٌ من طلبنا ليس قراءة (المراجعة: كان يمحو الأفلامَ المحفوظة) */
  const shelfRead = upNext.length > 0 || from === "page";
  const allGone = shelfRead ? atvMoviesGone(local.cwMovies ?? [], upNext) : [];
  const gone = allGone.slice(0, MAX_MOVIE_CHECKS);
  const retry: AtvCwMovie[] = allGone.slice(MAX_MOVIE_CHECKS);
  /* فيلمٌ غاب وقالت صفحتُه «شوهد» جديدٌ دائماً — وإن لم تكن للمزامنة لقطةٌ بعد */
  const gonePlayed = new Set<string>();
  let seenWatched = 0;
  let lastWhy = "-";
  for (const m of gone) {
    if (stopped()) return null;
    if (READ_BUDGET_MS - (Date.now() - t0) < 5_000) {
      retry.push(m);
      continue;
    }
    const r = await web.api(atvMoviePath(m.id), { ms: 15_000 });
    if (r === "auth") return "auth";
    if (!r) {
      lastWhy = web.why() || "-";
      retry.push(m);
      continue;
    }
    const w = atvMovieWatched(r, m);
    if (w) {
      history.push(w);
      gonePlayed.add(m.id);
      seenWatched++;
    }
    await pause();
  }
  if (gone.length) mark("nfx.sync", Date.now() - t0, { kind: "appletv.movie", result: `c${gone.length}w${seenWatched}r${retry.length}`, why: lastWhy });
  /* القياس: هل أجاب الرفّ وما شكلُه (أفلام · حلقات · بعلامة «شوهد» · بنسبة · بوقت)، ومن أين جاء (`api` طلبُنا · `page` ما طلبته الصفحة ·
     `none` لا شيء يخصّ العضو)، وكم عملاً في الردّ بأيِّ شكل (`skip`) وكم ردّاً حفظت الصفحة (`part`) — أعدادٌ لا أسماء */
  mark("nfx.sync", Date.now() - t0, {
    kind: "appletv.read",
    result: uWhy,
    why: from,
    src: atvShape(upNext),
    count: shows.size,
    items: [...shows.values()].reduce((n, l) => n + l.length, 0),
    skip: Math.min(999, (u?.raw ?? 0) + (pg?.raw ?? 0)),
    part: Math.min(999, pg?.pages ?? 0),
  });
  const partial = (local.partial ?? []) as LocalPartial[];
  const recheck = new Set([...partial.map((p) => p.id).filter((x): x is string => typeof x === "string"), ...gonePlayed]);
  /* اللقطةُ التالية لأفلام «تابع المشاهدة»: ما فيها الآن، وما لم تُجب صفحتُه — تُكتب إن قُرئ الرفّ */
  const cwMovies = shelfRead ? [...atvCwMovies(upNext), ...retry].slice(0, CW_MOVIES_KEEP) : null;
  return { read: { history, upNext, shows }, shows: [...shows.keys()], recheck, cwMovies };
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
  if (built.records.length) {
    const res = await importOrAsk("appletv", built.records, hooks);
    if (!res) return { ok: false, reason: "stopped" };
    episodes = res.episodes;
    movies = res.movies;
    shows = res.shows;
    unmatched = res.unmatched;
    asked = res.asked;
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
