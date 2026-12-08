import { File, Paths } from "expo-file-system";
import { useQuery } from "@tanstack/react-query";
import { api, queryClient, write } from "../../api";
import { LINKS_KEY } from "../api";
import { mark } from "../../perfMarks";
import { arabicRetry, buildDisMyList, buildDisRecords, disEntitiesToRead, disShape, parseDisEntity, parseDisHome, parseDisWatchlist, type DisBuild, type DisEntity, type DisHome, type DisSnapshot } from "@/core/disney";
import { dedupeMyList, type MyListItem } from "@/core/mylist";
import type { RawRecord } from "@/core/importParse";
import type { DeviceLinksState, NetflixAddedList, NetflixLinkBody, PlatformLinkInfo, PlatformLinkResult } from "@/core/contracts/deviceLinks";
import type { NfxAdded, NfxLocal, SyncOutcome, SyncPhase } from "../netflix/sync";
import { MYLIST_START_BEFORE_MS, platformAdded, importOrAsk } from "../netflix/sync";
import type { DisWebRef } from "./bridge";

/**
 * ====== 🆕 مزامنةُ Disney+ — القراءةُ ثمّ المطابقةُ ثمّ الكتابة (المهمّة ٦٥٤) ======
 *
 * أختُ `appletv/sync.ts` بقواعدها: مسارُ الاستيراد الواحد (`importOrAsk`، المصدرُ `disney`)، ولقطةٌ على الجهاز تقول ما جدّ (لا وقتَ
 * مشاهدةٍ في Disney+)، وما دون ٩٠٪ «بدأته ولم تكمله». والقراءة (الفحص S0، `core/disney.ts`):
 * ١. الرئيسيّة — «متابعة المشاهدة» و«إعادة مشاهدة» (ما انتهى).
 * ٢. صفحةُ كلِّ عملٍ منهما ومن المزامنات السابقة ⇒ الاسمُ بالإنجليزيّة والعربيّة والسنة، وأبعدُ حلقةٍ شوهدت.
 * والمطابقةُ باللغتين (أحمد «٢ باللغتين»): الإنجليزيُّ أوّلاً، ثمّ العربيُّ لما لم يُطابَق.
 * والفيلمُ الغائبُ من «متابعة المشاهدة» بلا «إعادة مشاهدة» سؤالُ «شاهدته؟» دائماً (أحمد «١أ»).
 */
const KEEP = 100;
const GAP_MS = 300;
/** صفحاتُ أعمالٍ تُقرأ في المزامنة الواحدة على الأكثر — كلُّ صفحةٍ ثوانٍ في الجوّال */
const MAX_ENTITIES = 20;
const SHOWS_KEEP = 30;
/** القراءةُ تقف قبل مهلة المضيف (أربعُ دقائق) ويُبنى بما قُرئ — لا تضيع المزامنةُ كلُّها بالمهلة (المراجعة، البند ٩) */
const READ_BUDGET_MS = 130_000;
/**
 * 🆕 T822 (خالد ٧ ديسمبر «٢ أ») — صفحةُ عملٍ لم تظهر في **مزامنتين متتاليتين** لا تأخذ بعدها المهلةَ الطويلة ولا الإعادة:
 * محاولةٌ قصيرةٌ واحدة كلَّ مزامنة. قياسُ ٦ ديسمبر: صفحتان تفشلان كلَّ مرّة، فتذهب لهما ٢٥ ثمّ ٤٠ ثانيةً لكلٍّ منهما في كلِّ مزامنة
 * (القراءةُ ١٠٠–١٩٠ ثانية، وواحدةٌ بلغت مهلةَ المهمّة). ومتى قُرئت الصفحةُ عادت كغيرها.
 */
const SLOW_AFTER = 2;
const SLOW_TRY_MS = 8_000;
const SLOW_KEEP = 40;

export type DisLocal = NfxLocal & {
  /** لقطةُ آخر مزامنة (`core/disney.ts` — أبعدُ حلقةٍ لكلِّ مسلسل، و«إعادة مشاهدة»، والأفلامُ المحسومة) — غيابُها يعني «لا لقطةَ بعد» */
  snap?: DisSnapshot;
  /** المسلسلاتُ المقروءة من قبل، الأحدثُ أوّلاً */
  shows?: string[];
  /** 🆕 T822 — صفحاتُ أعمالٍ لم تظهر في وقتها، وكم مزامنةً متتاليةً فشلت كلٌّ منها (`SLOW_AFTER`) */
  slow?: Record<string, number>;
  /** 🆕 T822 — كم طالت آخرُ قراءةٍ ناجحة (مللي ثانية): به يزحف خطُّ التقدّم بحسب الوقت المتوقَّع */
  readMs?: number;
};

const fileOf = (uid: string) => new File(Paths.document, `disney-${uid.replace(/[^a-z0-9-]/gi, "")}.json`);

export function readDisLocal(uid: string): DisLocal {
  try {
    const f = fileOf(uid);
    return f.exists ? (JSON.parse(f.textSync()) as DisLocal) : {};
  } catch {
    return {};
  }
}

export function writeDisLocal(uid: string, patch: Partial<DisLocal>): DisLocal {
  const next = { ...readDisLocal(uid), ...patch };
  try {
    const f = fileOf(uid);
    if (!f.exists) f.create();
    f.write(JSON.stringify(next));
  } catch {
    /* الملفُّ للّقطة وصفوف «السجلّ» على الجهاز — فشلُه يعني أنّ المزامنةَ التالية تبدأ لقطةً جديدة ولا تستورد ما سبق */
  }
  return next;
}

export function clearDisLocal(uid: string): void {
  try {
    const f = fileOf(uid);
    if (f.exists) f.delete();
  } catch {
    /* لا شيء */
  }
}

export const DIS_ADDED_KEY = [...LINKS_KEY, "disney-added"] as const;

export function useDisAdded(enabled: boolean) {
  return useQuery({
    queryKey: DIS_ADDED_KEY,
    queryFn: async () => (await api<NetflixAddedList>("/api/v1/me/links/disney")).data,
    enabled,
    staleTime: 30_000,
  });
}

export function disOf(d: DeviceLinksState | null | undefined): PlatformLinkInfo | null {
  return d?.platforms?.find((p) => p.platform === "disney") ?? null;
}

const pause = () => new Promise((r) => setTimeout(r, GAP_MS));

export type DisRead = {
  home: DisHome;
  entities: Map<string, DisEntity>;
  /** 🆕 T822 — عدّادُ الصفحات المتعثّرة بعد هذه القراءة (تحفظه المزامنةُ المخفيّة فورَ القراءة؛ قراءةُ نافذة الدخول لا تُحفظ) */
  slow?: Record<string, number>;
  /** 🆕 T822 — كم طالت القراءة */
  ms?: number;
};

/**
 * يقرأ الرئيسيّة ثمّ صفحاتِ أعمالها وأعمالِ المزامنات السابقة. `null`: لم تُقرأ الرئيسيّة؛ `"auth"`: لا حساب.
 * صفحةُ عملٍ لم تُقرأ تسقط من هذه المزامنة وحدها.
 */
export async function readDis(web: DisWebRef, stopped: () => boolean, pct?: (n: number) => void, local: DisLocal = {}): Promise<DisRead | null | "auth"> {
  const t0 = Date.now();
  const raw = await web.read("home");
  if (raw === "auth") return "auth";
  const home = raw ? parseDisHome(raw) : null;
  if (!home) {
    mark("nfx.sync", Date.now() - t0, { kind: "disney.read", result: "none", why: web.why() || "-" });
    return null;
  }
  const toRead = disEntitiesToRead(home, local.shows ?? [], MAX_ENTITIES, new Set(local.snap?.done ?? []), Object.keys(local.snap?.pending ?? {}));
  const entities = new Map<string, DisEntity>();
  let miss = 0;
  /* 🆕 T771 — ما فشلت صفحتُه وأسبابُ الفشل أعداداً (`time` مهلة · `s0` لم تظهر الصفحة · `s404` · `parse` · `nav`) — تشخيصُ «المتدرب» */
  const failed: string[] = [];
  const why: Record<string, number> = {};
  /* 🆕 T822 — المتعثّرةُ من قبل تُجرَّب قصيراً بلا إعادة؛ وما لم يظهر هذه المرّة يُعدّ عليه */
  const slowBefore = local.slow ?? {};
  const isSlow = (id: string) => (slowBefore[id] ?? 0) >= SLOW_AFTER;
  const late = new Set<string>();
  /* ما جُرِّب فعلاً: صفحةٌ لم يبلغها الوقتُ لا يُمحى عدُّها */
  const tried = new Set<string>();
  const fail = (id: string, got: unknown) => {
    /* جاءت الصفحةُ ولم يُفهم شكلُها: `shape` — وإلّا سببُ الجسر */
    const w = got ? "shape" : web.why() || "-";
    why[w] = (why[w] ?? 0) + 1;
    /* لا تُعاد إلّا صفحةٌ لم تظهر في وقتها (مهلة · لم تُرسم · انتقال): «غير موجودة» وشكلٌ غريب لن يتغيّرا بالانتظار */
    if (w === "time" || w === "s0" || w === "nav") {
      late.add(id);
      /* متعثّرةٌ من قبل: لا إعادةَ بمهلةٍ أطول */
      if (isSlow(id)) miss++;
      else failed.push(id);
    } else miss++;
  };
  for (let i = 0; i < toRead.length; i++) {
    if (stopped()) return null;
    const left = READ_BUDGET_MS - (Date.now() - t0);
    if (left < 5_000) {
      miss += toRead.length - i;
      break;
    }
    tried.add(toRead[i]);
    const r = await web.read("entity", toRead[i], Math.min(isSlow(toRead[i]) ? SLOW_TRY_MS : 25_000, left));
    if (r === "auth") return "auth";
    const en = r ? parseDisEntity(r) : null;
    if (en) entities.set(en.id, en);
    else fail(toRead[i], r);
    /* 🆕 T822 — المرورُ الأوّل يبلغ ٨٥ لا مئة: ما فشل يُعاد بعده (حتى ٤٠ ثانيةً لكلٍّ)، وخطٌّ بلغ آخرَ حصّته يقف طوالها */
    pct?.(Math.round(((i + 1) / Math.max(1, toRead.length)) * 85));
    await pause();
  }
  /* 🆕 T771 — كلُّ صفحةٍ فشلت تُعاد مرّةً واحدة بمهلةٍ أطول (٤٠ ثانية) ما بقي وقت: صفحةُ «المتدرب» فشلت مرّةً فضاع الفيلم */
  let again = 0;
  for (const id of failed) {
    if (stopped()) return null;
    const left = READ_BUDGET_MS - (Date.now() - t0);
    /* تُترك ١٥ ثانيةً احتياطاً لانتظار الانتقال الكامل داخل الجسر، فلا تطول المزامنة عمّا كانت */
    if (left < 30_000) {
      miss++;
      continue;
    }
    again++;
    const r = await web.read("entity", id, Math.min(40_000, left - 15_000));
    if (r === "auth") return "auth";
    const en = r ? parseDisEntity(r) : null;
    if (en) {
      entities.set(en.id, en);
      late.delete(id);
    } else miss++;
    await pause();
  }
  /* العدّادُ بعد هذه القراءة: ما لم يظهر يزيد واحداً، وما جُرِّب وظهر يُمحى، وما لم يُجرَّب يبقى كما هو */
  const slow: Record<string, number> = {};
  for (const [id, n] of Object.entries(slowBefore)) if (!tried.has(id) || late.has(id)) slow[id] = n;
  for (const id of late) slow[id] = Math.min(99, (slowBefore[id] ?? 0) + 1);
  const slowKept = Object.fromEntries(Object.entries(slow).slice(-SLOW_KEEP));
  /* 🆕 القياسُ الأوّل: ما رُسم من الصفّين وكم صفحةً قُرئت — أعدادٌ لا أسماء (`c` متابعة · `r` إعادة مشاهدة · `s` مسلسلات · `m` أفلام · `e` حلقاتٌ بنسبة) */
  mark("nfx.sync", Date.now() - t0, {
    kind: "disney.read",
    result: `${home.hasCw ? "c" : "-"}${home.hasRewatch ? "r" : "-"}`,
    src: disShape(home, entities),
    count: toRead.length,
    skip: miss,
    again,
    why: Object.entries(why).map(([k, n]) => `${k}:${n}`).join(",") || "-",
  });
  return { home, entities, slow: slowKept, ms: Date.now() - t0 };
}

/* 🆕 T659 — قراءةُ نافذة الدخول تنتظر جوابَ «استيراد؟» دقائقَ معدودة: الاستيرادُ يأخذها ولا يفتح الموقعَ من جديد */
const STASH_MS = 15 * 60_000;
let stash: { read: DisRead; at: number } | null = null;
export function stashDisRead(read: DisRead): void {
  stash = { read, at: Date.now() };
}
/** قبل كلِّ قراءةٍ جديدة وعند الفكّ: لا تُستورد قراءةُ ربطٍ سابق (المراجعة) */
export function clearDisRead(): void {
  stash = null;
}
export function takeDisRead(): DisRead | null {
  const s = stash;
  stash = null;
  return s && Date.now() - s.at < STASH_MS ? s.read : null;
}

export function buildDis(read: DisRead, after: number | null, local: DisLocal): DisBuild {
  return buildDisRecords(read.home, read.entities, { after, prev: local.snap ?? null });
}

/** الكتابةُ باللغتين: الإنجليزيُّ أوّلاً، ثمّ العربيُّ لما لم يُطابَق — والنتيجتان تُجمعان */
async function importBoth(records: RawRecord[], arabic: Record<string, string>, hooks: Parameters<typeof importOrAsk>[2]) {
  const first = await importOrAsk("disney", records, hooks);
  if (!first) return null;
  const again = arabicRetry(records, first.unmatched, arabic);
  if (!again.length) return first;
  const second = await importOrAsk("disney", again, hooks);
  if (!second) return first;
  const back = new Set(again.map((r) => (r.kind === "ep-name" ? r.show : r.kind === "movie-name" ? r.name : "")));
  const englishOf = new Map(Object.entries(arabic).map(([en, ar]) => [ar, en]));
  return {
    episodes: first.episodes + second.episodes,
    movies: first.movies + second.movies,
    shows: first.shows + second.shows,
    /* ما بقي بلا مطابقةٍ باللغتين وحدَه */
    unmatched: [...first.unmatched.filter((n) => !arabic[n] || !back.has(arabic[n])), ...second.unmatched.map((n) => englishOf.get(n) ?? n)],
    asked: first.asked + second.asked,
  };
}

/** 🆕 T851 — صفحاتُ أعمالٍ جديدةٍ في «قائمتي» تُقرأ في المزامنة الواحدة — والباقي في التي تليها (القراءةُ صفحةً صفحة وتطول) */
const MYLIST_NEW_PER_SYNC = 4;

/**
 * 🆕 T851 — **«قائمتي» في Disney+**: صفحةُ القائمة (معرّفاتٌ)، ثمّ صفحةُ كلِّ عملٍ لم يُعرف اسمُه — ما قرأته المزامنةُ نفسُها
 * يُؤخذ بلا قراءة. `null`: لم تُقرأ القائمة — فيبقى ما قُرئ قبلها ولا تُحسب فارغة.
 */
export async function readDisMyList(web: DisWebRef, known: MyListItem[], seen: Map<string, DisEntity>, stopped: () => boolean, until = Date.now() + 90_000): Promise<{ items: MyListItem[]; more: boolean } | null> {
  const raw = await web.read("watchlist", undefined, 45_000);
  const list = raw && raw !== "auth" ? parseDisWatchlist(raw) : null;
  if (!list) return null;
  const entities = new Map<string, DisEntity>();
  for (const id of list.ids) {
    const en = seen.get(id);
    if (en) entities.set(id, en);
  }
  const need = buildDisMyList(list, known, entities).missing.slice(0, MYLIST_NEW_PER_SYNC);
  for (const id of need) {
    /* صفحةُ العمل تطول (حتى ٢٠ ثانية) — لا تبدأ واحدةٌ لا يبقى لها وقت؛ ما لم يُقرأ يبقى «ناقصاً» ويُقرأ في التالية */
    if (stopped() || Date.now() + 20_000 > until) break;
    const r = await web.read("entity", id, 20_000);
    const en = r && r !== "auth" ? parseDisEntity(r) : null;
    if (en) entities.set(id, en);
  }
  const built = buildDisMyList(list, known, entities);
  const d = dedupeMyList("disney", built.items);
  return { items: d.items, more: built.more || d.cut };
}

/** مزامنةٌ كاملة: يقرأ، ويطابق باللغتين، ويكتب، ويختم — كـ`runAtvSync`، ومعها اللقطةُ وأفلامُ «متابعة المشاهدة» */
export async function runDisSync(
  web: DisWebRef | null,
  uid: string,
  after: number | null,
  hooks: { stopped: () => boolean; phase: (p: SyncPhase) => void; pct: (n: number) => void; auto?: boolean; ask?: boolean },
  /** 🆕 T659 — قراءةٌ جاهزة من نافذة الدخول: لا تُفتح صفحة */
  pre: DisRead | null = null,
): Promise<SyncOutcome> {
  hooks.phase("reading");
  hooks.pct(0);
  const t0 = Date.now();
  const local = readDisLocal(uid);
  const read = pre ?? (web ? await readDis(web, hooks.stopped, hooks.pct, local) : null);
  if (read === "auth") return { ok: false, reason: "signed-out" };
  if (!read) return { ok: false, reason: "unreadable" };
  /* 🆕 T822 — عدّادُ الصفحات المتعثّرة ومدّةُ القراءة يُحفظان **فور القراءة** لا مع الختم: مزامنةٌ فشلت بعدها (خادمٌ · مهلة) هي التي
     أحوجُ إلى أن تتعلّم. وقراءةُ نافذة الدخول (`pre`) لا تمسّهما: قُرئت بلا عدّادٍ وبصفحاتٍ أقلّ. والقراءةُ نفسُها دليلُ جلسةٍ حيّة */
  if (!pre) writeDisLocal(uid, { loginFails: 0, ...(read.slow ? { slow: read.slow } : {}), ...(read.ms ? { readMs: read.ms } : {}) });
  if (hooks.stopped()) return { ok: false, reason: "stopped" };
  const built = buildDis(read, after, local);
  let episodes = 0;
  let movies = 0;
  let shows = 0;
  let unmatched: string[] = [];
  let asked = 0;
  if (built.records.length) {
    const res = await importBoth(built.records, built.arabic, hooks);
    if (!res) return { ok: false, reason: "stopped" };
    episodes = res.episodes;
    movies = res.movies;
    shows = res.shows;
    unmatched = res.unmatched;
    asked = res.asked;
  }
  /* فيلمٌ غاب بلا «إعادة مشاهدة»: سؤالٌ دائماً، وإن كان المفتاحُ مشغّلاً (أحمد «١أ») */
  if (built.ask.length) {
    const res = await importBoth(built.ask, built.arabic, { ...hooks, ask: true });
    if (res) {
      asked += res.asked;
      unmatched = [...unmatched, ...res.unmatched];
    }
  }
  const newest = built.records.length ? Date.now() : null;
  const added: NfxAdded[] = hooks.ask
    ? []
    : built.records.flatMap((r): NfxAdded[] =>
        r.kind === "ep-name" ? [{ title: built.arabic[r.show] ?? r.show, season: r.s, episode: r.e, at: r.at ?? "" }] : r.kind === "movie-name" ? [{ title: built.arabic[r.name] ?? r.name, season: null, episode: null, at: r.at ?? "" }] : [],
      );
  const summary = platformAdded(added, episodes, movies, !!hooks.auto);
  try {
    await write<PlatformLinkResult>("/api/v1/me/links/disney", {
      action: "sync",
      last_item_at: newest != null && (after == null || newest > after) ? new Date(newest).toISOString() : null,
      ...(summary ? { added: summary } : {}),
    } satisfies NetflixLinkBody);
  } catch {
    return { ok: false, reason: "server" };
  }
  const prev = readDisLocal(uid);
  writeDisLocal(uid, {
    expired: false,
    profile: false,
    /* 🆕 T822 — مزامنةٌ نجحت: الجلسةُ حيّة */
    loginFails: 0,
    snap: built.next,
    shows: [...new Set([...built.shows, ...(prev.shows ?? [])])].slice(0, SHOWS_KEEP),
    added: [...added, ...(prev.added ?? [])].slice(0, KEEP),
    unmatched: [...new Set([...unmatched, ...(prev.unmatched ?? [])])].slice(0, KEEP),
    /* 🆕 T769 — العملُ مرّةً بمعرّف تشغيله: صفحةٌ لم تُقرأ مرّةً تعطيه اسمَه العربيّ، ومرّةً تُقرأ فالإنجليزيّ — فكان صفّين («Furious» و«غضب
       قاتل» في لقطة أحمد ٥ ديسمبر). الأحدثُ يبقى */
    partial: [
      ...built.partial,
      ...(prev.partial ?? []).filter(
        (p) =>
          !built.partial.some(
            (x) => ((x as { id?: string }).id && (x as { id?: string }).id === (p as { id?: string }).id) || (x.title === p.title && x.season === p.season && x.episode === p.episode),
          ),
      ),
    ].slice(0, KEEP),
  });
  await queryClient.invalidateQueries({ queryKey: LINKS_KEY });
  /* 🆕 T851 — «قائمتي» آخراً وفي الصفحة نفسِها (لا في نافذة الدخول — قراءتُها أقصر). مهلةُ Disney+ أربعُ دقائق والقراءةُ هنا أطول */
  if (web && !pre && Date.now() - t0 < MYLIST_START_BEFORE_MS + 30_000 && !hooks.stopped()) {
    const mylist = await readDisMyList(web, local.mylist ?? [], read.entities, hooks.stopped, t0 + 200_000).catch(() => null);
    if (mylist) writeDisLocal(uid, { mylist: mylist.items, mylistMore: mylist.more, mylistAt: Date.now() });
  }
  const items = read.home.cw.length + read.home.rewatch.length + [...read.entities.values()].reduce((n, e) => n + e.episodes.length, 0);
  return { ok: true, episodes, movies, shows, newest, added: summary, asked, stats: { items, rec: built.records.length + built.ask.length, part: built.partial.length, skip: built.skipped, unm: unmatched.length } };
}

export async function linkDis(profileLabel: string, importAll: boolean): Promise<void> {
  await write<PlatformLinkResult>("/api/v1/me/links/disney", { action: "link", profile_label: profileLabel, import_all: importAll } satisfies NetflixLinkBody);
  await queryClient.invalidateQueries({ queryKey: LINKS_KEY });
}

export async function unlinkDis(): Promise<void> {
  stash = null;
  await write<PlatformLinkResult>("/api/v1/me/links/disney", { action: "revoke" } satisfies NetflixLinkBody);
  await queryClient.invalidateQueries({ queryKey: LINKS_KEY });
}
