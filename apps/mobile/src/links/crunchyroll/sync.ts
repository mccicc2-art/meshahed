import { File, Paths } from "expo-file-system";
import { useQuery } from "@tanstack/react-query";
import { api, queryClient, write } from "../../api";
import { LINKS_KEY } from "../api";
import { dedupeMyList, type MyListItem } from "@/core/mylist";
import {
  buildCrMyList,
  buildCrRecords,
  CR_MAP_EPS,
  CR_MAX_PAGES,
  crWatched,
  parseCrHistory,
  parseCrSeries,
  parseCrWatchlist,
  showsToMap,
  type CrBuild,
  type CrHistoryItem,
  crCursor,
  type CrMapShow,
  type CrMapState,
  type CrSeries,
} from "@/core/crunchyroll";
import type { DeviceLinksState, NetflixAddedList, NetflixLinkBody, PlatformLinkInfo, PlatformLinkResult } from "@/core/contracts/deviceLinks";
import type { NfxAdded, NfxLocal, SyncOutcome, SyncPhase } from "../netflix/sync";
import { MYLIST_START_BEFORE_MS, platformAdded, importOrAsk } from "../netflix/sync";
import { askRecords } from "../../settings/importPipeline";
import type { CrWebRef } from "./bridge";

/**
 * ====== 🆕 مزامنةُ كرانشي رول — القراءةُ ثمّ المطابقةُ ثمّ الكتابة (المهمّة ٨٥٦) ======
 *
 * أختُ `osn/sync.ts` بقواعدها: **مسارُ الاستيراد الواحد** (`importRecords`، «ما في Loopz يبقى»، المصدرُ `crunchyroll`)، وما قبل آخر
 * مزامنة لا يُقرأ. والفرقُ ثلاثة (`core/crunchyroll.ts`):
 * ١. «شوهدت» من ٨٠٪ (خالد «١»)، وما دونها بعد دقيقةٍ «بدأته ولم تكمله» بموضعه.
 * ٢. **الحلقةُ تُطابَق على الخادم برقمها المطلق وتاريخ عرضها** — مواسمُ كرانشي رول ليست مواسمَ TMDB. المؤكَّدةُ تدخل، وغيرُها سؤالُ
 *    «شاهدتها؟» (خالد «٢»).
 * ٣. الفيلمُ مسلسلٌ بحلقةٍ واحدة عندهم: يُسأل عن كلِّ مسلسلٍ مرّة ليُعرف.
 * والصفحاتُ واحدةً بعد الأخرى بفاصلٍ قصير — لا نُثقل على كرانشي رول في الاستيراد الأوّل.
 */
const KEEP = 100;
const GAP_MS = 150;
const L = "locale=en-US";
/** مسلسلاتٌ في نداء المطابقة — حدُّ الخادم */
const MAP_SHOWS = 10;

/** 🆕 T869 — محاولاتُ صفحة السجلّ الواحدة وفاصلُها (خالد «١أ»: «يعيدها ٣ مرات بفاصل ثانيتين») */
const READ_TRIES = 3;
const READ_RETRY_MS = 2_000;

/** ما يُنفق على أسماء المسلسلات وأنواعها في المزامنة الواحدة */
const SERIES_BUDGET_MS = 45_000;

const fileOf = (uid: string) => new File(Paths.document, `crunchyroll-${uid.replace(/[^a-z0-9-]/gi, "")}.json`);

export function readCrLocal(uid: string): NfxLocal {
  try {
    const f = fileOf(uid);
    return f.exists ? (JSON.parse(f.textSync()) as NfxLocal) : {};
  } catch {
    return {};
  }
}

export function writeCrLocal(uid: string, patch: Partial<NfxLocal>): NfxLocal {
  const next = { ...readCrLocal(uid), ...patch };
  try {
    const f = fileOf(uid);
    if (!f.exists) f.create();
    f.write(JSON.stringify(next));
  } catch {
    /* الملفُّ لصفوف «السجلّ» وحدها — فشلُه لا يوقف المزامنة */
  }
  return next;
}

export function clearCrLocal(uid: string): void {
  try {
    const f = fileOf(uid);
    if (f.exists) f.delete();
  } catch {
    /* لا شيء */
  }
}

export const CR_ADDED_KEY = [...LINKS_KEY, "crunchyroll-added"] as const;

export function useCrAdded(enabled: boolean) {
  return useQuery({
    queryKey: CR_ADDED_KEY,
    queryFn: async () => (await api<NetflixAddedList>("/api/v1/me/links/crunchyroll")).data,
    enabled,
    staleTime: 30_000,
  });
}

export function crOf(d: DeviceLinksState | null | undefined): PlatformLinkInfo | null {
  return d?.platforms?.find((p) => p.platform === "crunchyroll") ?? null;
}

const pause = () => new Promise((r) => setTimeout(r, GAP_MS));
const withLocale = (path: string) => (path.includes("locale=") ? path : `${path}${path.includes("?") ? "&" : "?"}${L}`);

/** المسلسلاتُ بأسمائها وسنواتها وهل هي أفلام — مرّةً لكلِّ مسلسل */
async function readSeries(web: CrWebRef, ids: string[], stopped: () => boolean, until = Infinity): Promise<Map<string, CrSeries>> {
  const out = new Map<string, CrSeries>();
  for (const id of ids) {
    if (stopped() || Date.now() > until) break;
    const s = parseCrSeries(await web.api(`/content/v2/cms/series/${encodeURIComponent(id)}?${L}`, 20_000));
    if (s) out.set(id, s);
    await pause();
  }
  return out;
}

export type CrRead = { items: CrHistoryItem[]; series: Map<string, CrSeries>; maps: Map<string, CrMapState> };

/**
 * يقرأ ما بعد الحدّ: صفحاتُ السجلّ حتى أوّل مشاهدةٍ قبل الحدّ (السجلُّ الأحدثُ أوّلاً)، ثمّ مسلسلاتُها، ثمّ مطابقةُ حلقاتها.
 * `null`: الواجهةُ لم تُجب أوّلَ طلب؛ `"auth"`: لا جلسة.
 */
export async function readCr(web: CrWebRef, after: number | null, stopped: () => boolean, pct?: (n: number) => void): Promise<CrRead | null | "auth"> {
  const items: CrHistoryItem[] = [];
  let path: string | null = `/content/v2/{account}/watch-history?page_size=100&${L}`;
  for (let page = 0; path && page < CR_MAX_PAGES && !stopped(); page++) {
    /* 🆕 T869 — **الصفحةُ تُعاد قبل أن تُحسب «لم تُقرأ»** (خالد ٨ ديسمبر «١أ»): استيرادُ خالد الأوّل وقف بعد ٢٫٢ ثانية عند أوّل صفحة،
       والطلبُ نفسُه في متصفّحه أجاب — طلبٌ قطعته الصفحةُ أو عطلٌ عابر. ثلاثُ محاولاتٍ بفاصل ثانيتين، وسببُ آخرها في القياس (`why`) */
    let json: unknown = null;
    let parsed: ReturnType<typeof parseCrHistory> = null;
    for (let tryN = 0; tryN < READ_TRIES && !stopped(); tryN++) {
      if (tryN) await new Promise((r) => setTimeout(r, READ_RETRY_MS));
      json = await web.api(withLocale(path));
      if (json === "auth") return page === 0 ? "auth" : null;
      parsed = parseCrHistory(json);
      if (parsed) break;
    }
    /* صفحةٌ تاليةٌ لم تُقرأ ⇒ المزامنةُ كلُّها «لم تُقرأ»: نصفُ سجلٍّ يُختم حدُّه كان يُضيّع ما بعده (مراجعةٌ مستقلّة) */
    if (!parsed) return null;
    items.push(...parsed.items);
    /* الأحدثُ أوّلاً: صفحةٌ آخرُها قبل الحدّ تكفي */
    const oldest = parsed.items.reduce((m, b) => (b.at > 0 && b.at < m ? b.at : m), Infinity);
    path = after != null && oldest <= after ? null : parsed.next;
    pct?.(Math.min(30, 5 + page * 3));
    await pause();
  }
  const fresh = items.filter((b) => after == null || b.at > after);
  /* ميزانيّةٌ للمسلسلات: ما لم يُقرأ منها تُترك مشاهداتُه للمزامنة التالية (`pendingAt`) لا تُخمَّن */
  const series = await readSeries(web, [...new Set(fresh.map((b) => b.seriesId))], stopped, Date.now() + SERIES_BUDGET_MS);
  pct?.(45);
  const maps = await mapShows(showsToMap(fresh, series, after), stopped);
  pct?.(60);
  return { items, series, maps };
}

/**
 * الحلقاتُ ⇐ مواسمُ TMDB على الخادم (`/links/crunchyroll/map`)، عشرةُ مسلسلاتٍ في النداء وأربعمئةُ حلقةٍ للمسلسل — والأطولُ يُقسم
 * ويُجمع بمعرّفه. ثلاثةُ أحكام: عملٌ (`CrMapResult`) · لم يُعرف (`null` ⇐ «لم نجده») · تعذّر (`"error"` — نداءٌ فشل، أو جزءٌ من مسلسلٍ
 * طويلٍ فشل): حلقاتُه لا تُحسب «لم نجده» وتُقرأ في المزامنة التالية (`pendingAt`).
 */
async function mapShows(shows: CrMapShow[], stopped: () => boolean): Promise<Map<string, CrMapState>> {
  const parts: CrMapShow[] = shows.flatMap((s) => {
    const out: CrMapShow[] = [];
    for (let i = 0; i < s.eps.length; i += CR_MAP_EPS) out.push({ ...s, eps: s.eps.slice(i, i + CR_MAP_EPS) });
    return out;
  });
  const maps = new Map<string, CrMapState>();
  const put = (id: string, r: CrMapState) => {
    if (!maps.has(id)) return void maps.set(id, r);
    const prev = maps.get(id);
    if (prev === "error" || r === "error") return void maps.set(id, "error");
    /* جزءٌ وُجد وجزءٌ لم يُوجد للمسلسل نفسِه: حكمٌ متناقض ⇒ «تعذّر» */
    if (!prev || !r) return void maps.set(id, prev || r ? "error" : null);
    maps.set(id, { ...prev, eps: { ...prev.eps, ...r.eps } });
  };
  for (let i = 0; i < parts.length; i += MAP_SHOWS) {
    const slice = parts.slice(i, i + MAP_SHOWS);
    if (stopped()) {
      for (const s of slice) put(s.seriesId, "error");
      continue;
    }
    try {
      const res = (await api<{ results: CrMapState[] }>("/api/v1/me/links/crunchyroll/map", { method: "POST", body: { shows: slice } })).data.results;
      slice.forEach((s, n) => put(s.seriesId, n < res.length ? (res[n] ?? null) : "error"));
    } catch {
      for (const s of slice) put(s.seriesId, "error");
    }
  }
  return maps;
}

/**
 * «قائمتي» في كرانشي رول — قائمةُ المشاهدة (خالد «٣أ»): لكلِّ عملٍ مسلسلُه، ثمّ يُسأل عن كلِّ مسلسلٍ أفيلمٌ هو.
 * `null`: لم تُقرأ — فيبقى ما قُرئ قبلها، ولا تُحسب قائمةً فارغة.
 */
export async function readCrMyList(web: CrWebRef, stopped: () => boolean, until = Date.now() + 60_000, known: Map<string, CrSeries> = new Map()): Promise<{ items: MyListItem[]; more: boolean } | null> {
  const raw = await web.api(`/content/v2/discover/{account}/watchlist?order=desc&n=100&${L}`, 20_000);
  if (!raw || raw === "auth") return null;
  const list = parseCrWatchlist(raw);
  if (!list) return null;
  /* ما قُرئ في المزامنة نفسِها لا يُسأل عنه ثانيةً */
  const series = new Map(known);
  for (const [id, sr] of await readSeries(web, list.ids.map((x) => x.seriesId).filter((id) => !known.has(id)), stopped, until)) series.set(id, sr);
  const built = buildCrMyList(list, series);
  const d = dedupeMyList("crunchyroll", built.items);
  return { items: d.items, more: built.more || d.cut };
}

/**
 * عددُ ما سيُستورد لسؤال الاستيراد عند الربط: صفحاتُ السجلّ وأنواعُ مسلسلاتها وحدها — بلا مطابقة (المطابقةُ في المزامنة نفسِها).
 * `null`: لم يُقرأ.
 */
export async function countCr(web: CrWebRef): Promise<{ episodes: number; movies: number } | null> {
  /* صفحاتٌ قليلةٌ وحدَها (مراجعةٌ مستقلّة): السؤالُ يحتاج تقديراً لا عدّاً، والمزامنةُ بعده تقرأ كلَّ شيء. ما زاد على ما قُرئ يُعدّ حلقات */
  const items: CrHistoryItem[] = [];
  let total: number | null = null;
  let path: string | null = `/content/v2/{account}/watch-history?page_size=100&${L}`;
  for (let page = 0; path && page < COUNT_PAGES; page++) {
    const json = await web.api(withLocale(path), 20_000);
    const parsed = parseCrHistory(json);
    if (!parsed) return page === 0 ? null : estimate(items, new Map(), total);
    if (page === 0) total = typeof (json as { total?: unknown }).total === "number" ? ((json as { total: number }).total as number) : null;
    items.push(...parsed.items);
    path = parsed.next;
    await pause();
  }
  return estimate(items, await readSeries(web, [...new Set(items.map((b) => b.seriesId))], () => false, Date.now() + 15_000), path ? total : null);
}
/** صفحاتُ التقدير عند الربط */
const COUNT_PAGES = 3;

function estimate(items: CrHistoryItem[], series: Map<string, CrSeries>, total: number | null): { episodes: number; movies: number } {
  const c = count(items, series);
  return total != null && total > items.length ? { episodes: c.episodes + (total - items.length), movies: c.movies } : c;
}

function count(items: CrHistoryItem[], series: Map<string, CrSeries>): { episodes: number; movies: number } {
  const seen = new Set<string>();
  let episodes = 0;
  let movies = 0;
  for (const b of items) {
    if (seen.has(b.id) || !crWatched(b)) continue;
    seen.add(b.id);
    if (series.get(b.seriesId)?.movie) movies++;
    else episodes++;
  }
  return { episodes, movies };
}

export function buildCr(read: CrRead, after: number | null): CrBuild {
  return buildCrRecords(read.items, read.series, read.maps, { after });
}

/** مزامنةٌ كاملة: يقرأ، ويطابق، ويكتب، ويختم — كـ`runOsnSync` */
export async function runCrSync(
  web: CrWebRef,
  uid: string,
  after: number | null,
  hooks: { stopped: () => boolean; phase: (p: SyncPhase) => void; pct: (n: number) => void; auto?: boolean; ask?: boolean },
): Promise<SyncOutcome> {
  hooks.phase("reading");
  hooks.pct(0);
  const t0 = Date.now();
  const read = await readCr(web, after, hooks.stopped, hooks.pct);
  if (read === "auth") return { ok: false, reason: "signed-out" };
  if (!read) return { ok: false, reason: "unreadable" };
  if (hooks.stopped()) return { ok: false, reason: "stopped" };
  const built = buildCr(read, after);
  let episodes = 0;
  let movies = 0;
  let shows = 0;
  let asked = 0;
  let unmatched: string[] = [...built.unmatched];
  if (built.records.length) {
    const res = await importOrAsk("crunchyroll", built.records, hooks);
    if (!res) return { ok: false, reason: "stopped" };
    episodes = res.episodes;
    movies = res.movies;
    shows = res.shows;
    unmatched = [...unmatched, ...res.unmatched];
    asked += res.asked;
  }
  /* خالد «٢»: حلقةٌ لم يتّفق رقمُها وتاريخُها تُسأل «شاهدتها؟» — ولو كانت الإضافةُ التلقائيّةُ مفعّلة */
  if (built.ask.length) {
    if (hooks.stopped()) return { ok: false, reason: "stopped" };
    const r = await askRecords(built.ask, hooks, "crunchyroll");
    /* توقّفت في السؤال ⇒ لا حدَّ يُختم: الأسئلةُ تُعاد في المزامنة التالية */
    if (!r) return { ok: false, reason: "stopped" };
    asked += r.asked;
    unmatched = [...unmatched, ...r.unmatched];
  }
  const newest = built.newest;
  const cursor = crCursor(built, after);
  const added: NfxAdded[] = hooks.ask
    ? []
    : built.records.flatMap((r): NfxAdded[] =>
        r.kind === "tmdb-show" ? r.episodes.map((e) => ({ title: r.title, season: e.s, episode: e.e, at: e.at ?? "" })) : r.kind === "movie-name" ? [{ title: r.name, season: null, episode: null, at: r.at ?? "" }] : [],
      );
  const summary = platformAdded(added, episodes, movies, !!hooks.auto);
  try {
    await write<PlatformLinkResult>("/api/v1/me/links/crunchyroll", {
      action: "sync",
      /* حدٌّ لا يتجاوز مشاهدةً لم يُحكم عليها (`pendingAt`) — تُقرأ ثانيةً لا تضيع */
      last_item_at: cursor != null ? new Date(cursor).toISOString() : null,
      ...(summary ? { added: summary } : {}),
    } satisfies NetflixLinkBody);
  } catch {
    return { ok: false, reason: "server" };
  }
  const prev = readCrLocal(uid);
  const ids = new Set([...built.partial.map((p) => p.id), ...built.recorded]);
  writeCrLocal(uid, {
    expired: false,
    profile: false,
    added: [...added, ...(prev.added ?? [])].slice(0, KEEP),
    unmatched: [...new Set([...unmatched, ...(prev.unmatched ?? [])])].slice(0, KEEP),
    /* حلقةٌ تقدّمت تعود في السجلّ بوقتٍ أحدث: صفُّها الجديدُ يحلّ محلَّ القديم، وما اكتمل (`recorded`) يخرج */
    partial: [
      ...built.partial,
      ...(prev.partial ?? []).filter((p) => {
        const id = (p as { id?: string }).id;
        return !id || !ids.has(id);
      }),
    ].slice(0, KEEP),
  });
  await queryClient.invalidateQueries({ queryKey: LINKS_KEY });
  /* «قائمتي» آخراً (T851): فشلُها لا يغيّر نتيجةَ المزامنة */
  if (Date.now() - t0 < MYLIST_START_BEFORE_MS && !hooks.stopped()) {
    const mylist = await readCrMyList(web, hooks.stopped, t0 + 150_000, read.series).catch(() => null);
    if (mylist) writeCrLocal(uid, { mylist: mylist.items, mylistMore: mylist.more, mylistAt: Date.now() });
  }
  return {
    ok: true,
    episodes,
    movies,
    shows,
    newest,
    added: summary,
    asked,
    stats: { items: read.items.length, rec: built.records.length + built.ask.length, part: built.partial.length, skip: built.skipped, unm: unmatched.length },
  };
}

export async function linkCr(profileLabel: string, importAll: boolean): Promise<void> {
  await write<PlatformLinkResult>("/api/v1/me/links/crunchyroll", { action: "link", profile_label: profileLabel, import_all: importAll } satisfies NetflixLinkBody);
  await queryClient.invalidateQueries({ queryKey: LINKS_KEY });
}

export async function unlinkCr(): Promise<void> {
  await write<PlatformLinkResult>("/api/v1/me/links/crunchyroll", { action: "revoke" } satisfies NetflixLinkBody);
  await queryClient.invalidateQueries({ queryKey: LINKS_KEY });
}
