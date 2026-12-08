import { File, Paths } from "expo-file-system";
import { api, queryClient, write } from "../../api";
import { askRecords, importRecords, type ImportPhase } from "../../settings/importPipeline";
import type { RawRecord } from "@/core/importParse";
import { LINKS_KEY, linksQueryFn } from "../api";
import { dedupeMyList, type MyListItem } from "@/core/mylist";
import {
  buildNetflixMyList,
  buildNetflixRecords,
  NETFLIX_MYLIST_PATH,
  NETFLIX_SSR_MARK,
  NETFLIX_TITLES_PER_REQUEST,
  parseNetflixMyListCache,
  parseNetflixTitles,
  titlesRequest,
  detailRequest,
  parseNetflixCast,
  historyRequest,
  mergeSeasonPages,
  moviesRequest,
  moviesToFetch,
  NETFLIX_MOVIES_PER_REQUEST,
  parseMovieProgress,
  parseSeasonEpisodes,
  parseViewingHistory,
  seasonRequest,
  seasonsToFetch,
  type NetflixMovieProgress,
  type NetflixPartial,
  type NetflixSeason,
  type NetflixTitle,
  type NetflixViewing,
} from "@/core/netflix";
import { useQuery } from "@tanstack/react-query";
import { PLATFORM_ROUTE } from "@/core/contracts/deviceLinks";
import type { DeviceLinksState, NetflixAddedList, NetflixLinkBody, PlatformKind, PlatformLinkInfo, PlatformLinkResult, PlatformAdded } from "@/core/contracts/deviceLinks";
import type { NetflixWebRef, NfxReady } from "./bridge";

/**
 * ====== 🆕 مزامنةُ نتفليكس — القراءةُ ثمّ المطابقةُ ثمّ الكتابة (خطّة `PLAN-NETFLIX-SYNC.md`) ======
 *
 * 🔑 **مسارُ الاستيراد الواحد** (D-145): السجلُّ يُقرأ صفحةً صفحة من الأحدث، ويتوقّف عند آخر مزامنة (أو «من الآن فقط»)، والمواسمُ
 * تُطلب مرّةً لكلِّ موسم (ثلاثةً معاً — لا نُثقل على نتفليكس في الاستيراد الأوّل الطويل)، ثمّ `importRecords` كملفّات IMDb وPlex
 * بحرفها: «ما في Loopz يبقى» (`keep`) والمصدرُ `netflix`. ثمّ يُختم الربطُ على الخادم بأحدث مشاهدةٍ قُرئت.
 *
 * ما يبقى على الجهاز وحده (`netflix-<id>.json`): انتهاءُ الجلسة (الخادمُ لا يعرف جلسةَ نتفليكس أصلاً)، وآخرُ ما دخل، وما لم
 * يُطابَق، وما لم يبلغ ٩٠٪ — لصفوف «السجلّ» في صفحة نتفليكس. مئةٌ من كلٍّ على الأكثر.
 */
/** 🆕 المزامنةُ التلقائيّة كلَّ ساعتين (كانت ستّاً — أحمد ٢٦ نوفمبر: «خل المزامنة كل ساعتين»). للمنصّات الثلاث (نتفليكس · OSN+ · شاهد)،
 * وحين يُفتح التطبيقُ وحده: القراءةُ على جهاز العضو، والكلفةُ على الخادم طلبٌ أو اثنان للمزامنة */
export const SYNC_EVERY_MS = 2 * 3_600_000;
const PAGE = 100;
const MAX_PAGES = 60;
const SEASON_PAGE = 50;
const SEASON_PAR = 3;
const KEEP = 100;

export type NfxAdded = { title: string; season: number | null; episode: number | null; at: string };
export type NfxLocal = {
  expired?: boolean;
  /** 🆕 T822 — كم مزامنةً متتاليةً انتهت عند صفحة دخول المنصّة (Disney+: اثنتان ⇐ `expired`). تُصفَّر بنجاحٍ أو بدخولٍ جديد */
  loginFails?: number;
  /** 🆕 T552 — نتفليكس سألت «مَن يشاهد؟» بدل السجلّ: لا ملفَّ مختاراً — «اختر ملفك من جديد» في صفحة نتفليكس */
  profile?: boolean;
  added?: NfxAdded[];
  unmatched?: string[];
  partial?: NetflixPartial[];
  /** 🆕 T758 — أحدثُ مشاهدةٍ رآها العضوُ في «آخر ما أُضيف»: ما بعدها يُوسم «جديد» في زيارته التالية */
  seen?: string;
  /** 🆕 T851 — «قائمتي» في المنصّة كما قُرئت في آخر مزامنةٍ قرأتها (كلُّها لا الجديدُ وحده). غيابُها = لم تُقرأ بعد، لا قائمةٌ فارغة */
  mylist?: MyListItem[];
  /** 🆕 T851 — القراءةُ ليست القائمةَ كلَّها (بعدها المزيد · عملٌ بلا اسم · عددٌ لا يُعرف): يُضاف ما فيها ولا يُخرج بها شيء */
  mylistMore?: boolean;
  /** 🆕 T851 — متى قُرئت «قائمتي» آخرَ مرّة — الحذفُ يُحسب مرّةً لكلِّ قراءةٍ جديدة، لا لكلِّ مزامنة (المراجعةُ المستقلّة) */
  mylistAt?: number;
};

/**
 * 🆕 T851 — **«قائمتي» آخرَ المزامنة لا في وسطها**: تُقرأ بعد أن يُكتب السجلُّ ويُختم، فتعثّرُها لا يُضيّع مزامنةً. ولا تبدأ إن مضى
 * من المزامنة ما يقارب مهلتَها (ثلاثُ دقائق، وأربعٌ في Disney+) — تُقرأ في المزامنة التالية.
 */
export const MYLIST_START_BEFORE_MS = 90_000;

const fileOf = (uid: string) => new File(Paths.document, `netflix-${uid.replace(/[^a-z0-9-]/gi, "")}.json`);

export function readLocal(uid: string): NfxLocal {
  try {
    const f = fileOf(uid);
    return f.exists ? (JSON.parse(f.textSync()) as NfxLocal) : {};
  } catch {
    return {};
  }
}

export function writeLocal(uid: string, patch: Partial<NfxLocal>): NfxLocal {
  const next = { ...readLocal(uid), ...patch };
  try {
    const f = fileOf(uid);
    if (!f.exists) f.create();
    f.write(JSON.stringify(next));
  } catch {
    /* الملفُّ لصفوف «السجلّ» وحدها — فشلُه لا يوقف المزامنة */
  }
  return next;
}

export function clearLocal(uid: string): void {
  try {
    const f = fileOf(uid);
    if (f.exists) f.delete();
  } catch {
    /* لا شيء */
  }
}

/** 🆕 T552 — «ما دخل» من الخادم. المفتاحُ تحت `me:links` فيُسقطه كلُّ ما يُسقط حالَ الربط (مزامنةٌ · ربطٌ · فكّ) */
export const NETFLIX_ADDED_KEY = [...LINKS_KEY, "netflix-added"] as const;

export function useNetflixAdded(enabled: boolean) {
  return useQuery({
    queryKey: NETFLIX_ADDED_KEY,
    queryFn: async () => (await api<NetflixAddedList>("/api/v1/me/links/netflix")).data,
    enabled,
    staleTime: 30_000,
  });
}

/** الحدُّ الذي لا يُقرأ ما قبله: «من الآن فقط» أو آخرُ مزامنة — أيُّهما أحدث */
export function afterOf(p: Pick<PlatformLinkInfo, "since_at" | "last_item_at"> | null | undefined): number | null {
  const a = p?.since_at ? Date.parse(p.since_at) : NaN;
  const b = p?.last_item_at ? Date.parse(p.last_item_at) : NaN;
  const v = Math.max(Number.isNaN(a) ? -Infinity : a, Number.isNaN(b) ? -Infinity : b);
  return Number.isFinite(v) ? v : null;
}

export function netflixOf(d: DeviceLinksState | null | undefined): PlatformLinkInfo | null {
  return d?.platforms?.find((p) => p.platform === "netflix") ?? null;
}

/** حانت المزامنةُ الصامتة؟ — مربوطٌ شغّال، وآخرُ مزامنةٍ قبل ستّ ساعات أو لم تكن */
export function syncDue(p: PlatformLinkInfo | null, now = Date.now()): boolean {
  if (!p || p.stopped) return false;
  const last = p.synced_at ? Date.parse(p.synced_at) : NaN;
  return Number.isNaN(last) || now - last >= SYNC_EVERY_MS;
}

/** السجلُّ من الأحدث، حتى الحدّ — وصفحاتُه مئةٌ مئة */
export async function readHistory(web: NetflixWebRef, ready: NfxReady, after: number | null): Promise<NetflixViewing[] | null> {
  if (!ready.historyId) return null;
  const out: NetflixViewing[] = [];
  let cursor: string | null = null;
  for (let i = 0; i < MAX_PAGES; i++) {
    const json = await web.gql(historyRequest(ready.historyId, ready.guid, PAGE, cursor));
    if (!json) return i === 0 ? null : out;
    const page = parseViewingHistory(json);
    out.push(...page.items);
    const oldest = page.items.at(-1)?.at;
    if (!page.hasNext || !page.next || (after != null && oldest != null && oldest <= after)) break;
    cursor = page.next;
  }
  return out;
}

async function readSeason(web: NetflixWebRef, id: string, seasonId: number): Promise<NetflixSeason | null> {
  let season: NetflixSeason | null = null;
  let cursor: string | null = null;
  for (let i = 0; i < 20; i++) {
    const page = parseSeasonEpisodes(await web.gql(seasonRequest(id, seasonId, SEASON_PAGE, cursor)));
    if (!page) break;
    season = season ? mergeSeasonPages(season, page) : page;
    if (!page.hasNext || !page.next) break;
    cursor = page.next;
  }
  return season;
}

export async function readSeasons(web: NetflixWebRef, ready: NfxReady, items: NetflixViewing[], stopped: () => boolean, onPart?: (done: number) => void): Promise<Map<number, NetflixSeason>> {
  const out = new Map<number, NetflixSeason>();
  if (!ready.seasonId) return out;
  const queue = seasonsToFetch(items);
  const total = queue.length;
  const worker = async () => {
    while (queue.length && !stopped()) {
      const id = queue.shift() as number;
      const s = await readSeason(web, ready.seasonId as string, id);
      if (s) out.set(id, s);
      onPart?.((total - queue.length) / total);
      await new Promise((r) => setTimeout(r, 120));
    }
  };
  await Promise.all(Array.from({ length: SEASON_PAR }, worker));
  return out;
}

/** 🆕 تقدّمُ الأفلام — أربعون فيلماً في الطلب، واحداً بعد الآخر. ما لم يُجب يبقى «بدأته» (`buildNetflixRecords`) لا يُخمَّن */
export async function readMovies(web: NetflixWebRef, ready: NfxReady, items: NetflixViewing[], stopped: () => boolean): Promise<Map<number, NetflixMovieProgress>> {
  const out = new Map<number, NetflixMovieProgress>();
  if (!ready.moviesId) return out;
  const ids = moviesToFetch(items);
  for (let i = 0; i < ids.length && !stopped(); i += NETFLIX_MOVIES_PER_REQUEST) {
    const part = parseMovieProgress(await web.gql(moviesRequest(ready.moviesId, ids.slice(i, i + NETFLIX_MOVIES_PER_REQUEST))));
    for (const [id, p] of part) out.set(id, p);
    await new Promise((r) => setTimeout(r, 120));
  }
  return out;
}

/**
 * 🆕 T851 — **«قائمتي»** من صفحة السجلّ نفسِها: كاشُ صفحة «قائمتي» (طلبٌ واحد)، ثمّ الأسماءُ بالإنجليزيّة أربعين أربعين بطلب
 * الأعمال نفسِه الذي يقرأ تقدّمَ الأفلام. `null`: لم تُقرأ (الصفحةُ لم تُجب أو تغيّر شكلُها) — فيبقى ما قُرئ قبلها كما هو، ولا
 * يُحسب ذلك قائمةً فارغة.
 */
export async function readNetflixMyList(web: NetflixWebRef, ready: NfxReady, stopped: () => boolean, until = Date.now() + 60_000, prev: MyListItem[] = []): Promise<{ items: MyListItem[]; more: boolean } | null> {
  if (!ready.moviesId) return null;
  const raw = await web.ssr(NETFLIX_MYLIST_PATH, NETFLIX_SSR_MARK, 20_000);
  const page = raw ? parseNetflixMyListCache(raw) : null;
  if (!page) return null;
  const ids = page.entries.map((e) => e.videoId);
  const titles = new Map<number, NetflixTitle>();
  for (let i = 0; i < ids.length && !stopped(); i += NETFLIX_TITLES_PER_REQUEST) {
    /* الوقتُ نفد ⇒ «لم تُقرأ» كلُّها — لا نصفُ قائمةٍ تُحسب القائمةَ كلَّها */
    if (Date.now() > until) return null;
    const json = await web.gql(titlesRequest(ready.moviesId, ids.slice(i, i + NETFLIX_TITLES_PER_REQUEST)), 20_000);
    /* دفعةٌ لم تُجب ⇒ لا قراءةَ ناقصةً تُحسب القائمةَ كلَّها */
    if (!json) return null;
    for (const [id, t] of parseNetflixTitles(json)) titles.set(id, t);
    await new Promise((r) => setTimeout(r, 120));
  }
  if (stopped()) return null;
  const built = buildNetflixMyList(page, titles);
  const d = dedupeMyList("netflix", built.items);
  return { items: await withCast(web, ready, d.items, prev, stopped, until), more: built.more || d.cut };
}

/** 🆕 T869 — أعمالٌ تُسأل نتفليكس عن ممثّليها في المزامنة الواحدة — الباقي في التالية (ما عُرف يُحفظ مع القائمة على الجهاز) */
const NFX_CAST_PER_SYNC = 12;

/**
 * 🆕 T869 — **ممثّلو أعمال «قائمتي»** (خالد «قيس الممثلين»، مقيس ٨ ديسمبر): دليلُ المطابقة بين أعمالٍ باسمٍ واحد. يُسأل عن العمل
 * مرّةً واحدة — ما عُرف في قراءةٍ سابقة يُنقل كما هو (ولو قائمةً فارغة: عملٌ غيرُ متاحٍ في البلد لا يُسأل عنه كلَّ مرّة). ردٌّ لم يأتِ
 * لا يُحفظ فيُعاد في المزامنة التالية؛ وفشلُه لا يوقف شيئاً — العملُ يُطابَق بالسنة كما كان.
 */
async function withCast(web: NetflixWebRef, ready: NfxReady, items: MyListItem[], prev: MyListItem[], stopped: () => boolean, until: number): Promise<MyListItem[]> {
  const known = new Map(prev.filter((p) => p.id && Array.isArray(p.cast)).map((p) => [p.id as string, p.cast as string[]]));
  let asked = 0;
  const out: MyListItem[] = [];
  for (const it of items) {
    const had = it.id ? known.get(it.id) : undefined;
    if (had) {
      out.push({ ...it, cast: had });
      continue;
    }
    const vid = Number(it.id);
    if (!ready.detailId || !Number.isInteger(vid) || vid <= 0 || asked >= NFX_CAST_PER_SYNC || stopped() || Date.now() > until) {
      out.push(it);
      continue;
    }
    asked++;
    const cast = parseNetflixCast(await web.gql(detailRequest(ready.detailId, vid), 15_000));
    out.push(cast ? { ...it, cast } : it);
    await new Promise((r) => setTimeout(r, 120));
  }
  return out;
}

export type SyncPhase = "reading" | ImportPhase;
export type SyncOutcome =
  /** 🆕 T579 — `asked`: أسئلةٌ «شاهدتها؟» كُتبت بدل الإضافة (المفتاحُ مطفأ) */
  | { ok: true; episodes: number; movies: number; shows: number; newest: number | null; stats?: SyncStats; added?: PlatformAdded | null; asked?: number }
  /** 🆕 T662 — `why`: سببُ «لم تُقرأ» بكلمةٍ يفهمها التنبيه (`login` حُوّلت إلى الدخول · `time` لم تُحمَّل · `page` صفحةُ نتفليكس لم تفتح في مهلتها — المهمّة ٧٥٩) */
  | { ok: false; reason: "signed-out" | "profile" | "unreadable" | "server" | "stopped"; why?: "login" | "time" | "page" };

/**
 * 🆕 T579 — **الكتابةُ في المكتبة أو السؤال** — للمنصّات الثلاث: «إضافة مشاهداتي تلقائياً» مشغّلٌ (الافتراضيّ) ⇐ مسارُ الاستيراد الواحد
 * كما كان؛ مطفأ (`hooks.ask`) ⇐ المطابقةُ نفسُها ثمّ أسئلةٌ «شاهدتها؟» في الرئيسيّة (`askRecords`) ولا يدخل المكتبةَ شيء.
 */
export async function importOrAsk(
  platform: PlatformKind,
  records: RawRecord[],
  hooks: { stopped: () => boolean; phase: (p: ImportPhase) => void; pct: (n: number) => void; ask?: boolean },
): Promise<{ episodes: number; movies: number; shows: number; unmatched: string[]; asked: number } | null> {
  if (hooks.ask) {
    const r = await askRecords(records, hooks, platform);
    return r ? { episodes: 0, movies: 0, shows: 0, unmatched: r.unmatched, asked: r.asked } : null;
  }
  const r = await importRecords(records, hooks, { keep: true, writeSource: platform });
  return r ? { episodes: r.episodes, movies: r.movies, shows: r.shows, unmatched: r.unmatched, asked: 0 } : null;
}

/** 🆕 T579 — مفتاحُ «إضافة مشاهداتي تلقائياً» لمنصّةٍ واحدة */
export async function setPlatformAutoAdd(platform: PlatformKind, value: boolean): Promise<void> {
  await write<PlatformLinkResult>(PLATFORM_ROUTE[platform], { action: "auto_add", value } satisfies NetflixLinkBody);
  await queryClient.invalidateQueries({ queryKey: LINKS_KEY });
}

/**
 * 🆕 المهمّة ٥٦١ — **ملخّصُ ما وصل** لسطر الجرس وإشعار الجوال (الخادمُ يكتبه في `link_adds`): الأعدادُ من الخادم (ما كُتب فعلاً)، والاسمُ
 * أوّلُ عملٍ في الدفعة كما سمّته المنصّة، والحلقةُ حين تكون الدفعةُ حلقةً واحدة. `auto` = مزامنةُ الفتح ⇒ إشعارُ الجوال (أحمد «٢ب»).
 * لا جديد ⇒ `null` فلا سطرَ ولا إشعار.
 */
export function platformAdded(added: NfxAdded[], episodes: number, movies: number, auto: boolean): PlatformAdded | null {
  if (episodes + movies <= 0) return null;
  const titles = [...new Set(added.map((a) => a.title).filter(Boolean))];
  const first = added.find((a) => a.title) ?? null;
  return {
    episodes,
    movies,
    works: Math.max(1, titles.length),
    title: first?.title.slice(0, 200) ?? null,
    season: episodes + movies === 1 ? (first?.season ?? null) : null,
    episode: episodes + movies === 1 ? (first?.episode ?? null) : null,
    auto,
  };
}

/** 🆕 T552 — أعدادُ المزامنة لعلامة الأداء `nfx.sync`: ما قُرئ · ما بُني صفوفاً · بدأه ولم يكمله · لم يُفهم · لم يُطابَق */
export type SyncStats = { items: number; rec: number; part: number; skip: number; unm: number };

/**
 * مزامنةٌ كاملة على صفحة `/settings/viewed` الجاهزة: يقرأ، ويطابق، ويكتب، ويختم. `uid` لملفّ الجهاز.
 * ⚖️ ما بعد آخر مزامنة وحده — و«آخرُ مشاهدةٍ قُرئت» تُختم حتى إن لم يدخل شيء (مشاهداتٌ ناقصة): المزامنةُ التالية لا تعيد قراءتها.
 */
export async function runNetflixSync(
  web: NetflixWebRef,
  ready: NfxReady,
  uid: string,
  after: number | null,
  hooks: { stopped: () => boolean; phase: (p: SyncPhase) => void; pct: (n: number) => void; auto?: boolean; ask?: boolean },
): Promise<SyncOutcome> {
  hooks.phase("reading");
  hooks.pct(0);
  const t0 = Date.now();
  const items = await readHistory(web, ready, after);
  if (!items) return { ok: false, reason: "unreadable" };
  /* 🆕 المهمّة ٧٣٨ — القراءةُ تبلغ أين وصلت (كانت صفراً حتى تنتهي): السجلُّ ثلثُها، ثمّ المواسمُ عملاً عملاً، ثمّ الأفلام */
  hooks.pct(30);
  const fresh = after == null ? items : items.filter((i) => i.at > after);
  const seasons = await readSeasons(web, ready, fresh, hooks.stopped, (f) => hooks.pct(30 + Math.round(f * 50)));
  hooks.pct(80);
  const progress = await readMovies(web, ready, fresh, hooks.stopped);
  hooks.pct(100);
  if (hooks.stopped()) return { ok: false, reason: "stopped" };
  const built = buildNetflixRecords(fresh, seasons, progress, { after });
  let episodes = 0;
  let movies = 0;
  let shows = 0;
  let unmatched: string[] = [];
  /* 🆕 T579 — المفتاحُ مطفأ (`hooks.ask`) ⇒ ما في السجلّ أسئلةُ «شاهدتها؟» لا كتابةٌ في المكتبة */
  let asked = 0;
  if (built.records.length) {
    const res = await importOrAsk("netflix", built.records, hooks);
    if (!res) return { ok: false, reason: "stopped" };
    episodes = res.episodes;
    movies = res.movies;
    shows = res.shows;
    unmatched = res.unmatched;
    asked = res.asked;
  }
  const newest = built.newest ?? (items[0]?.at ?? null);
  /* ما سُئل عنه لم يدخل المكتبة — فلا سطرَ له في «ما دخل» */
  const added: NfxAdded[] = hooks.ask ? [] : built.records.flatMap((r): NfxAdded[] =>
    r.kind === "ep-name" ? [{ title: r.show, season: r.s, episode: r.e, at: r.at ?? "" }] : r.kind === "movie-name" ? [{ title: r.name, season: null, episode: null, at: r.at ?? "" }] : [],
  );
  const summary = platformAdded(added, episodes, movies, !!hooks.auto);
  try {
    await write<PlatformLinkResult>("/api/v1/me/links/netflix", {
      action: "sync",
      last_item_at: newest != null && (after == null || newest > after) ? new Date(newest).toISOString() : null,
      ...(summary ? { added: summary } : {}),
    } satisfies NetflixLinkBody);
  } catch {
    return { ok: false, reason: "server" };
  }
  /* صفوفُ «السجلّ» على الجهاز: الأحدثُ أوّلاً، مئةٌ من كلٍّ */
  const prev = readLocal(uid);
  writeLocal(uid, {
    expired: false,
    profile: false,
    added: [...added, ...(prev.added ?? [])].slice(0, KEEP),
    unmatched: [...new Set([...unmatched, ...(prev.unmatched ?? [])])].slice(0, KEEP),
    partial: [...built.partial, ...(prev.partial ?? [])].slice(0, KEEP),
  });
  await queryClient.invalidateQueries({ queryKey: LINKS_KEY });
  /* 🆕 T851 — «قائمتي» آخراً: فشلُها لا يغيّر نتيجةَ المزامنة — تُكتب على الجهاز وحدَه ويضيفها `MyListHost` */
  if (Date.now() - t0 < MYLIST_START_BEFORE_MS && !hooks.stopped()) {
    const mylist = await readNetflixMyList(web, ready, hooks.stopped, t0 + 150_000, readLocal(uid).mylist ?? []).catch(() => null);
    if (mylist) writeLocal(uid, { mylist: mylist.items, mylistMore: mylist.more, mylistAt: Date.now() });
  }
  return { ok: true, episodes, movies, shows, newest, added: summary, asked, stats: { items: fresh.length, rec: built.records.length, part: built.partial.length, skip: built.skipped, unm: unmatched.length } };
}

/** الربطُ على الخادم بعد سؤال الاستيراد — `import_all`: «استيراد الكل»؛ وإلّا «من الآن فقط» */
export async function linkNetflix(profileLabel: string, importAll: boolean): Promise<void> {
  await write<PlatformLinkResult>("/api/v1/me/links/netflix", { action: "link", profile_label: profileLabel, import_all: importAll } satisfies NetflixLinkBody);
  await queryClient.invalidateQueries({ queryKey: LINKS_KEY });
}

export async function unlinkNetflix(): Promise<void> {
  await write<PlatformLinkResult>("/api/v1/me/links/netflix", { action: "revoke" } satisfies NetflixLinkBody);
  await queryClient.invalidateQueries({ queryKey: LINKS_KEY });
}

/**
 * حالُ الربط من الخادم مباشرةً — للمضيف خارج الشاشات (لا يعتمد على كاشٍ قد يكون قديماً).
 * 🆕 المهمّة ٦٧٤ (فحصُ السلاسة، ١ ديسمبر) — **طلبٌ واحدٌ لا ستّة**: مضيفو المنصّات الستّة (`app/_layout.tsx`) كانوا يطلبون
 * `GET /api/v1/me/links` كلٌّ وحدَه في اللحظة نفسِها، عند كلِّ فتحٍ وكلِّ عودةٍ بعد عشر دقائق — ستُّ رحلاتٍ إلى مسارٍ ثقيل (يعدّ
 * أعمالَ كلِّ مصدرٍ في المكتبة ويسأل TMDB عن آخر عمل) تزاحم شاشةَ الفتح على الشبكة، وحدُّه ٣٠ في الدقيقة. الآن عبر كاش الاستعلام
 * بمفتاح صفحة «الربط» نفسِه: `staleTime: 0` = **من الخادم دائماً كما كان** (الضمانُ أعلاه باقٍ)، لكنّ الطلبَ الجاريَ يُشارَك فتأخذ
 * الستّةُ ردّاً واحداً — والصفحةُ تجد الحالَ حاضرةً حين تُفتح بعده.
 */
export async function fetchLinks(): Promise<DeviceLinksState | null> {
  try {
    /* `retry: false` — محاولةٌ واحدةٌ كما كان (الإعدادُ العامُّ للعميل يعيد مرّة) */
    return await queryClient.fetchQuery({ queryKey: LINKS_KEY, queryFn: linksQueryFn, staleTime: 0, retry: false });
  } catch {
    return null;
  }
}
