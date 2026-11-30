import { File, Paths } from "expo-file-system";
import { useQuery } from "@tanstack/react-query";
import { api, queryClient, write } from "../../api";
import { LINKS_KEY } from "../api";
import { mark } from "../../perfMarks";
import { ATV_HISTORY_PATH, ATV_UPNEXT_PATH, atvActiveShows, atvEpisodesPath, atvShape, atvShowsToRead, buildAtvRecords, parseAtvPage, type AtvBuild, type AtvContent, type AtvRead } from "@/core/appletv";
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

export type AtvLocal = NfxLocal & {
  /** معرّفاتُ ما كان مشاهَداً في آخر مزامنة — غيابُها يعني «لا لقطةَ بعد» */
  known?: string[];
  /** المسلسلاتُ التي قُرئت من قبل، الأحدثُ أوّلاً — تُقرأ حلقاتُها وإن خرجت من «تابع المشاهدة» (أنهى العضوُ موسمَها) */
  shows?: string[];
  /** 🆕 كلُّ مسلسلٍ ظهر في «تابع المشاهدة» أو سجلِّ التشغيل في مزامنةٍ سابقة (قُرئ أو لم يُقرأ) — به يُعرف القديمُ المؤجَّل من الجديد */
  seenShows?: string[];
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
export type AtvReadOut = { read: AtvRead; shows: string[]; recheck: Set<string> };

/**
 * يقرأ سجلَّ التشغيل و«تابع المشاهدة» ثمّ حلقاتِ مسلسلاتهما (ومسلسلاتِ المزامنات السابقة). `null`: لم يُجب شيء؛ `"auth"`: لا حساب.
 * مسلسلٌ لم تُجب حلقاتُه يسقط من هذه المزامنة وحدها.
 */
export async function readAtv(web: AtvWebRef, stopped: () => boolean, pct?: (n: number) => void, local: AtvLocal = {}): Promise<AtvReadOut | null | "auth"> {
  const t0 = Date.now();
  const h = await web.api(ATV_HISTORY_PATH, { pages: 5 });
  if (h === "auth") return "auth";
  const hWhy = h ? "s200" : web.why() || "-";
  await pause();
  const u = await web.api(ATV_UPNEXT_PATH, { pages: 3 });
  if (u === "auth") return "auth";
  const uWhy = u ? "s200" : web.why() || "-";
  if (!h && !u) {
    mark("nfx.sync", Date.now() - t0, { kind: "appletv.read", result: "none", why: hWhy, src: uWhy });
    return null;
  }
  const history = h ? parseAtvPage(h) : [];
  const upNext = u ? parseAtvPage(u) : [];
  const toRead = atvShowsToRead([upNext, history], local.shows ?? [], MAX_SHOWS);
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
  /* 🆕 القياسُ الأوّل لسجلّ التشغيل: هل أجاب، وما شكلُه (أفلام · حلقات · بعلامة «شوهد» · بنسبة · بوقت) — أعدادٌ لا أسماء.
     منه يُعرف: الأفلامُ تدخل، أم المسلسلاتُ وحدَها (أحمد «ب») */
  mark("nfx.sync", Date.now() - t0, {
    kind: "appletv.read",
    result: hWhy,
    why: h ? atvShape(history) : "-",
    src: u ? atvShape(upNext) : uWhy,
    count: shows.size,
    items: [...shows.values()].reduce((n, l) => n + l.length, 0),
  });
  const partial = (local.partial ?? []) as LocalPartial[];
  const recheck = new Set(partial.map((p) => p.id).filter((x): x is string => typeof x === "string"));
  return { read: { history, upNext, shows }, shows: [...shows.keys()], recheck };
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
  web: AtvWebRef,
  uid: string,
  after: number | null,
  hooks: { stopped: () => boolean; phase: (p: SyncPhase) => void; pct: (n: number) => void; auto?: boolean; ask?: boolean },
): Promise<SyncOutcome> {
  hooks.phase("reading");
  hooks.pct(0);
  const local = readAtvLocal(uid);
  const out = await readAtv(web, hooks.stopped, hooks.pct, local);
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
  await write<PlatformLinkResult>("/api/v1/me/links/appletv", { action: "revoke" } satisfies NetflixLinkBody);
  await queryClient.invalidateQueries({ queryKey: LINKS_KEY });
}
