import { useEffect, useRef, useSyncExternalStore } from "react";
import { File, Paths } from "expo-file-system";
import { api, write } from "../api";
import { useApp } from "../state";
import type { PlatformKind } from "@/core/contracts/deviceLinks";
import type { LibraryPayload } from "@/core/contracts/library";
import type { UnfollowBody } from "@/core/contracts/track";
import type { ResolveRequest, ResolveResult } from "@/core/importer";
import type { RawRecord } from "@/core/importParse";
import { IMPORT_CHUNK } from "@/core/importBuild";
import { MYLIST_GONE_READS, myListGone, myListKey, myListResolve, type MyListItem, type MyListOwned } from "@/core/mylist";
import { importRecords } from "../settings/importPipeline";
import { READ_LOCAL, useAllSyncs } from "./hub";

/**
 * ====== 🆕 T851 — **«قائمتي» من المنصّات إلى «للمشاهدة»** (خالد ٨ ديسمبر «نفذ 3» · «١ نعم تلقائياً» · «٢ب») ======
 *
 * كلُّ مزامنةٍ تقرأ «قائمتي» في منصّتها وتكتبها في ملفّ المنصّة على الجهاز (`mylist`)، وهنا تُضاف إلى المكتبة: المسلسلُ يُتابَع
 * والفيلمُ في «للمشاهدة»، ولا تُعلَّم حلقةٌ ولا فيلمٌ مشاهَداً. **تعمل وحدها من أوّل مزامنة** (خالد «١ نعم تلقائياً»)، وفي ورقتها
 * مفتاحٌ يطفئها لمن لا يريدها.
 * - **المطابقةُ أوّلاً** (بابُ الاستيراد نفسُه)، ثمّ الكتابةُ بمعرّف TMDB (`tmdb-*` بـ`planned`) — فيُعرف ما الذي أُضيف بعينه.
 * - **ما كان في المكتبة قبلها لا يُعدّ لها** (لا يُسجَّل في `owned`) — فلا يُحذف بسببها أبداً.
 * - **ما خرج من قائمة المنصّة يخرج من «للمشاهدة»** (خالد «٢ب») — بثلاثة شروط: أضافته «قائمتي» نفسُها، ولم يُشاهَد منه شيء،
 *   وغاب عن قراءتين كاملتين متتاليتين (`myListGone`): قراءةٌ ناقصةٌ أو معطوبةٌ مرّةً لا تُفرغ مكتبةَ أحد.
 * - **ما أُضيف لا يُضاف ثانيةً** (`added`) — مَن أخرجه من مكتبته بيده لا يعود إليها ما دام في قائمة المنصّة.
 * - **قراءةٌ فقط في المنصّة**: لا يُكتب فيها شيءٌ ولا يُحذف.
 */
type MyListFile = {
  on: boolean;
  added: string[];
  tried?: Record<string, number>;
  owned?: Record<string, MyListOwned>;
  /** آخرُ قراءةٍ (`mylistAt`) حُسب بها الغيابُ لكلِّ منصّة — القراءةُ الواحدةُ لا تُحسب مرّتين (المراجعةُ المستقلّة) */
  pruned?: Record<string, number>;
};
const KEEP = 1500;
/* 🆕 T869 — ثلاثٌ لا اثنتان: ما وقف عند حدّ المحاولتين قبل المطابقة بالأدلّة (سبونج بوب) يُجرَّب مرّةً ثالثةً وحده في المزامنة التالية */
const MAX_TRIES = 3;
/** أقصى ما يُحذف في مرّةٍ واحدة — حارسٌ أخير: خللٌ غيرُ متوقَّعٍ لا يُفرغ مكتبةً كاملة */
const MAX_REMOVE = 20;
/** محاولاتُ المطابقة المحفوظة — الأحدثُ يبقى، فلا يكبر الملفُّ بلا حدّ */
const TRIED_KEEP = 600;

const fileOf = (uid: string) => new File(Paths.document, `links-mylist-${uid.replace(/[^a-z0-9-]/gi, "")}.json`);

function readFile(uid: string): MyListFile {
  try {
    const f = fileOf(uid);
    if (!f.exists) return { on: true, added: [] };
    const o = JSON.parse(f.textSync()) as Partial<MyListFile>;
    return {
      on: o.on !== false,
      added: Array.isArray(o.added) ? o.added.filter((x): x is string => typeof x === "string") : [],
      tried: o.tried && typeof o.tried === "object" ? o.tried : {},
      owned: o.owned && typeof o.owned === "object" ? o.owned : {},
      pruned: o.pruned && typeof o.pruned === "object" ? o.pruned : {},
    };
  } catch {
    /* ملفٌّ لا يُقرأ ⇒ لا إضافةَ ولا حذف في هذه المرّة — أسلمُ من البدء من الصفر وإعادة كلِّ شيء */
    return { on: false, added: [] };
  }
}

function writeFile(uid: string, next: MyListFile): void {
  try {
    const f = fileOf(uid);
    if (!f.exists) f.create();
    const tried = Object.fromEntries(Object.entries(next.tried ?? {}).slice(-TRIED_KEEP));
    f.write(JSON.stringify({ on: next.on, added: next.added.slice(-KEEP), tried, owned: next.owned ?? {}, pruned: next.pruned ?? {} }));
  } catch {
    /* ملفٌّ لم يُكتب ⇒ يُعاد ما في القائمة في المزامنة التالية؛ والمسارُ نفسُه لا يكرّر عملاً في المكتبة (`keep`) */
  }
}

const subs = new Set<() => void>();
let version = 0;
const bump = () => {
  version += 1;
  for (const f of subs) f();
};

/** حالُ المفتاح وما أُضيف — للصفحة. يُعاد رسمُها حين يتغيّر */
export function useMyList(uid: string): MyListFile {
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => version,
  );
  return uid ? readFile(uid) : { on: true, added: [] };
}

/**
 * مكتبةُ العضو: ما فيها بنوعه ومعرّفه، و**هل يجوز إخراجُه** — لم يبدأه ولم يلمسه: حالُه «لم يبدأ» بلا مشاهدة، وليس في المفضّلة
 * ولا موقوفاً. من ضغط «ابدأ» أو أوقفه أو فضّله قرّر فيه بنفسه (المراجعةُ المستقلّة). `null`: لم تُجب — فلا إضافةَ تُحسب ولا حذف.
 */
async function library(): Promise<Map<string, { untouched: boolean }> | null> {
  try {
    const items = (await api<LibraryPayload>("/api/v1/me/library")).data.items;
    return new Map(items.map((i) => [`${i.kind}:${i.id}`, { untouched: i.status === "unstarted" && i.watched === 0 && !i.is_favorite && !i.paused }]));
  } catch {
    return null;
  }
}

async function resolveAll(reqs: ResolveRequest[]): Promise<(ResolveResult | undefined)[]> {
  const out: (ResolveResult | undefined)[] = [];
  for (let i = 0; i < reqs.length; i += IMPORT_CHUNK.resolve) {
    const slice = reqs.slice(i, i + IMPORT_CHUNK.resolve);
    try {
      out.push(...(await api<{ results: ResolveResult[] }>("/api/v1/me/import/resolve", { method: "POST", body: { requests: slice } })).data.results);
    } catch {
      /* دفعةٌ لم تُجب ⇒ «لم تُطابَق بعد» بلا محاولةٍ تُحسب عليها */
      out.push(...slice.map(() => undefined));
    }
  }
  return out;
}

let running: Promise<number> | null = null;

/**
 * 🆕 T869 — مفتاحُ المحاولات: يتجدّد حين يصل ممثّلو العمل. عملٌ استُنفدت محاولاتُه بلا ممثّلين (لم تُقرأ بعد) يُعاد مرّةً بها —
 * فالدليلُ الذي يحسم «ذا أوفس» لا يُحرم منه عملٌ سبق قراءةَ ممثّليه (المراجعةُ المستقلّة)
 */
const triesKey = (key: string, it: MyListItem): string => (it.cast?.length ? `${key}#c` : key);

/** دفعةٌ واحدةٌ في وقتٍ واحد — 🔴 القفلُ يُفكّ لصاحبه وحدَه (`running === job`)، درسُ `addStarted` (المراجعةُ المستقلّة لـT769) */
function locked(fn: () => Promise<number>): Promise<number> {
  if (running) return running.then(() => locked(fn));
  let job: Promise<number> | null = null;
  job = (async () => {
    await null;
    try {
      return await fn();
    } catch {
      return 0;
    } finally {
      if (running === job) running = null;
    }
  })();
  running = job;
  return job;
}

/**
 * يضيف أعمالاً من القائمة: يطابق، ثمّ يكتب ما ليس في المكتبة بمعرّفه. يعيد عددَ ما دخل.
 * ما لم يُطابَق يُحسب محاولةً (الثانيةُ بالاسم الآخر إن كان)، وما كان في المكتبة قبلُ يُعلَّم «أُضيف» ولا يُعدّ لـ«قائمتي».
 */
async function addItems(uid: string, picks: { platform: PlatformKind; it: MyListItem }[]): Promise<number> {
  if (!picks.length) return 0;
  const st = readFile(uid);
  const tried = { ...(st.tried ?? {}) };
  const reqs = picks.map((p) => myListResolve(p.it, tried[triesKey(myListKey(p.platform, p.it), p.it)] ?? 0));
  const [hits, lib] = await Promise.all([resolveAll(reqs), library()]);
  if (!lib) return 0;
  const done: string[] = [];
  const owned: Record<string, MyListOwned> = {};
  const records: RawRecord[] = [];
  const keys: { key: string; own: MyListOwned }[] = [];
  picks.forEach((p, i) => {
    const key = myListKey(p.platform, p.it);
    const hit = hits[i];
    if (hit === undefined) return;
    if (!hit) {
      const tk = triesKey(key, p.it);
      tried[tk] = (tried[tk] ?? 0) + 1;
      return;
    }
    if (lib.has(`${hit.mediaType}:${hit.tmdbId}`)) {
      done.push(key);
      /* في المكتبة لأنّ «قائمتي» منصّةٍ أخرى أضافته ⇒ يُحسب لهذه أيضاً: لا يخرج حتى يغيب عن القائمتين معاً */
      if (Object.values(st.owned ?? {}).some((o) => o.t === hit.tmdbId && o.m === hit.mediaType)) owned[key] = { p: p.platform, t: hit.tmdbId, m: hit.mediaType };
      return;
    }
    records.push(
      hit.mediaType === "tv"
        ? { kind: "tmdb-show", tmdbId: hit.tmdbId, title: hit.title, episodes: [], planned: true }
        : { kind: "tmdb-movie", tmdbId: hit.tmdbId, title: hit.title, planned: true },
    );
    keys.push({ key, own: { p: p.platform, t: hit.tmdbId, m: hit.mediaType } });
  });
  if (records.length) {
    const r = await importRecords(records, { stopped: () => false, phase: () => {}, pct: () => {} }, { keep: true });
    if (r) {
      for (const k of keys) {
        done.push(k.key);
        owned[k.key] = k.own;
      }
    }
  }
  const now = readFile(uid);
  writeFile(uid, { ...now, added: [...now.added, ...done], tried, owned: { ...(now.owned ?? {}), ...owned } });
  bump();
  return keys.filter((k) => owned[k.key]).length;
}

/** يضيف ما في «قائمتي» ولم يُضف بعد — لمنصّاتٍ بعينها أو لكلّها. لا شيءَ والمفتاحُ مطفأ */
export function addMyList(uid: string, platforms?: PlatformKind[]): Promise<number> {
  return locked(async () => {
    const st = readFile(uid);
    if (!uid || !st.on) return 0;
    const done = new Set(st.added);
    const tried = st.tried ?? {};
    const kinds = platforms ?? (Object.keys(READ_LOCAL) as PlatformKind[]);
    const picks: { platform: PlatformKind; it: MyListItem }[] = [];
    const seen = new Set<string>();
    for (const k of kinds) {
      for (const it of READ_LOCAL[k](uid).mylist ?? []) {
        const key = myListKey(k, it);
        if (done.has(key) || seen.has(key) || (tried[triesKey(key, it)] ?? 0) >= MAX_TRIES) continue;
        seen.add(key);
        picks.push({ platform: k, it });
      }
    }
    return addItems(uid, picks);
  });
}

/** زرُّ «أضف» لعملٍ واحدٍ من القائمة — يعيد `true` إن صار في المكتبة (أو كان فيها) */
export function addOneMyList(uid: string, platform: PlatformKind, it: MyListItem): Promise<boolean> {
  return locked(async () => {
    const key = myListKey(platform, it);
    if (!uid || readFile(uid).added.includes(key)) return 1;
    await addItems(uid, [{ platform, it }]);
    return readFile(uid).added.includes(key) ? 1 : 0;
  }).then((n) => n > 0);
}

/**
 * 🆕 T869 — **العضوُ اختار بين أعمالٍ باسمٍ واحد** (ورقةُ «أيّها تقصد؟»): يُكتب ما اختاره بمعرّفه، ويُحسب لـ«قائمتي» كما تُحسب
 * إضافتُها — ما لم يكن في المكتبة قبلُ وحده (فلا يُخرَج بخروجه من قائمة المنصّة ما كان العضوُ أضافه بنفسه). يعيد `true` إن صار فيها.
 */
export function addPickedMyList(uid: string, platform: PlatformKind, it: MyListItem, pick: { tmdbId: number; mediaType: "tv" | "movie"; title: string }): Promise<boolean> {
  return locked(async () => {
    const key = myListKey(platform, it);
    if (!uid) return 0;
    const lib = await library();
    if (!lib) return 0;
    const owned: Record<string, MyListOwned> = {};
    if (!lib.has(`${pick.mediaType}:${pick.tmdbId}`)) {
      const rec: RawRecord =
        pick.mediaType === "tv"
          ? { kind: "tmdb-show", tmdbId: pick.tmdbId, title: pick.title, episodes: [], planned: true }
          : { kind: "tmdb-movie", tmdbId: pick.tmdbId, title: pick.title, planned: true };
      const r = await importRecords([rec], { stopped: () => false, phase: () => {}, pct: () => {} }, { keep: true });
      if (!r) return 0;
      owned[key] = { p: platform, t: pick.tmdbId, m: pick.mediaType };
    } else if (Object.values(readFile(uid).owned ?? {}).some((o) => o.t === pick.tmdbId && o.m === pick.mediaType)) {
      /* في المكتبة لأنّ «قائمتي» منصّةٍ أخرى أضافته ⇒ يُحسب لهذه أيضاً (كـaddItems): لا يخرج حتى يغيب عن القائمتين */
      owned[key] = { p: platform, t: pick.tmdbId, m: pick.mediaType };
    }
    const now = readFile(uid);
    writeFile(uid, { ...now, added: [...new Set([...now.added, key])], owned: { ...(now.owned ?? {}), ...owned } });
    bump();
    return 1;
  }).then((n) => n > 0);
}

/**
 * 🆕 خالد «٢ب» — **ما خرج من قائمة المنصّة يخرج من «للمشاهدة»**: بعد قراءةٍ كاملةٍ ناجحة (لا `mylistMore`) لمنصّةٍ واحدة. يعيد عددَ ما أُخرج.
 * ما شوهد منه شيءٌ يبقى في المكتبة ويُترك حسابُه؛ وما أخرجه العضوُ بيده يُترك حسابُه كذلك.
 */
export function pruneMyList(uid: string, platform: PlatformKind): Promise<number> {
  return locked(async () => {
    const st = readFile(uid);
    if (!uid || !st.on) return 0;
    const local = READ_LOCAL[platform](uid);
    const at = local.mylistAt;
    /* لم تُقرأ القائمةُ قراءةً جديدةً منذ آخر حساب ⇒ لا شيء: مزامنةٌ تعثّرت قراءةُ قائمتها لا تُحسب غياباً ثانياً */
    if (!local.mylist || local.mylistMore || !at || (st.pruned ?? {})[platform] === at) return 0;
    const present = new Set(local.mylist.map((it) => myListKey(platform, it)));
    const gone = myListGone(st.owned ?? {}, platform, present);
    const owned = gone.owned;
    let remove = gone.remove;
    const mine = Object.values(st.owned ?? {}).filter((o) => o.p === platform).length;
    /* 🔴 حارسٌ: أكثرُ من نصف ما أضافته هذه المنصّةُ يخرج دفعةً واحدة ⇒ يُشكّ في القراءة لا في العضو: لا يُخرج إلّا ما غاب عن
       ثلاث قراءاتٍ متتالية (مَن أفرغ قائمتَه حقّاً تُفرَغ بعد قراءةٍ ثالثةٍ توافق — المراجعةُ المستقلّة) */
    if (remove.length >= 5 && remove.length * 2 > mine) remove = remove.filter((k) => (owned[k]?.gone ?? 0) >= MYLIST_GONE_READS + 1);
    /* ما انتهى حسابُه لأنّ منصّةً أخرى تحجزه — يخرج من «ما أُضيف» فيُحسب من جديدٍ إن عاد إلى هذه القائمة */
    const drop = new Set(Object.keys(st.owned ?? {}).filter((k) => !(k in owned) && !gone.remove.includes(k)));
    const lib = remove.length ? await library() : null;
    let n = 0;
    if (lib) {
      const doneIds = new Set<string>();
      for (const key of remove.slice(0, MAX_REMOVE)) {
        const o = owned[key];
        const id = `${o.m}:${o.t}`;
        const entry = lib.get(id);
        if (entry?.untouched && !doneIds.has(id)) {
          try {
            await write<unknown>("/api/v1/track/unfollow", { tmdbId: o.t, mediaType: o.m } satisfies UnfollowBody);
            n++;
          } catch {
            /* لم يُحذف ⇒ يبقى في الحساب ويُعاد في القراءة التالية */
            continue;
          }
        }
        /* حُذف · لمسه العضو (يبقى في المكتبة) · أخرجه بيده — في الثلاثة ينتهي حسابُه، ويعود عملاً جديداً إن رجع إلى القائمة */
        doneIds.add(id);
        drop.add(key);
        delete owned[key];
      }
    }
    /* الملفُّ يُقرأ من جديدٍ بعد الانتظار: مفتاحٌ غيّره العضو أثناءه لا يُدهس */
    const now = readFile(uid);
    writeFile(uid, { ...now, added: now.added.filter((k) => !drop.has(k)), owned, pruned: { ...(now.pruned ?? {}), [platform]: at } });
    bump();
    return n;
  });
}

/**
 * 🆕 ملفٌّ آخرُ في المنصّة (ربطٌ جديدٌ أو «غيّر الملف»): ما أضافته قائمةُ الملفّ السابق لا يُخرج بقائمة هذا — يُنسى حسابُه
 * ويبقى في المكتبة (المراجعةُ المستقلّة). ما أُضيف يبقى «مُضافاً» فلا يتكرّر.
 */
export function forgetMyListPlatform(uid: string, platform: PlatformKind): Promise<number> {
  /* داخل القفل: حذفٌ ينتظر الشبكةَ لحظتَها لا يعيد بعد انتهائه حسابَ الملفّ السابق (المراجعةُ المستقلّة) */
  return locked(async () => {
    if (!uid) return 0;
    const st = readFile(uid);
    const owned = Object.fromEntries(Object.entries(st.owned ?? {}).filter(([, o]) => o.p !== platform));
    const pruned = { ...(st.pruned ?? {}) };
    delete pruned[platform];
    writeFile(uid, { ...st, owned, pruned });
    bump();
    return 0;
  });
}

/** يشغّل المفتاحَ أو يطفئه — وحين يُشغَّل يُضاف ما في القوائم الآن من كلِّ المنصّات */
export async function setMyList(uid: string, on: boolean): Promise<number> {
  if (!uid) return 0;
  const st = readFile(uid);
  writeFile(uid, { ...st, on });
  bump();
  return on ? addMyList(uid) : 0;
}

/**
 * بعد كلِّ مزامنةٍ ناجحةٍ لأيِّ منصّة: يُضاف ما جدّ في «قائمتي»، ثمّ يُخرج ما غاب عنها. والمفتاحُ مطفأٌ ⇒ لا شيء. يُرسم مع مضيفي
 * المزامنة (`app/_layout.tsx`) ولا يرسم شيئاً — توأمُ `StartedHost` بزناده نفسِه.
 */
export function MyListHost(): null {
  const { me } = useApp();
  const uid = me?.id ?? "";
  const syncs = useAllSyncs();
  const seen = useRef<Partial<Record<PlatformKind, number>>>({});
  useEffect(() => {
    if (!uid) return;
    for (const k of Object.keys(syncs) as PlatformKind[]) {
      const last = syncs[k].last;
      if (!last || !last.outcome.ok || last.kind === "signout" || seen.current[k] === last.at) continue;
      seen.current[k] = last.at;
      void addMyList(uid, [k]).then(() => pruneMyList(uid, k));
    }
  }, [uid, syncs]);
  return null;
}
