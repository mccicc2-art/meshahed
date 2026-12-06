import { useEffect, useRef, useSyncExternalStore } from "react";
import { useApp } from "../state";
import { File, Paths } from "expo-file-system";
import type { PlatformKind } from "@/core/contracts/deviceLinks";
import type { NetflixPartial } from "@/core/netflix";
import type { RawRecord } from "@/core/importParse";
import { importRecords } from "../settings/importPipeline";
import { READ_LOCAL, useAllSyncs } from "./hub";

/**
 * ====== 🆕 T769 — **«أضف ما بدأته إلى مكتبتك»** (أحمد ٥ ديسمبر: «ج» · «١ب كل المنصات» · «٢ب مطفأ حتى يشغّله العضو») ======
 *
 * ورقةُ «بدأته ولم تكمله» كانت قائمةً تُقرأ ولا يُفعل بها شيء («إذا ابغا أضيفه في مكتبتي ما اقدر مافيه مكان»). الآن مفتاحٌ واحدٌ
 * **لكلِّ المنصّات المربوطة**، مطفأٌ حتى يشغّله العضو: ما بدأه ولم يبلغ ٩٠٪ يدخل مكتبتَه — الفيلمُ في «للمشاهدة» والمسلسلُ متابَعاً —
 * **ولا تُعلَّم حلقةٌ ولا فيلمٌ مشاهَداً**: النسبةُ دون حدّ المشاهدة، والمكتبةُ مكانُ ما ينوي إكماله.
 * - **على الجهاز** لا في الخادم: قوائمُ «بدأته» نفسُها على الجهاز (ملفُّ كلِّ منصّة)، والمزامنةُ تجري فيه.
 * - **حين يُشغَّل** يُضاف ما في القوائم الآن، **وبعد كلِّ مزامنةٍ ناجحة** ما جدّ فيها (`StartedHost`).
 * - **ما أُضيف لا يُضاف ثانيةً** (`added` بمفتاح المنصّة والاسم) — من أخرجه من مكتبته بيده لا يعود إليها.
 * - مسارُ الاستيراد الواحد (`importRecords` بـ`keep`): ما في Loopz يبقى، ولا سطرَ في «استيراداتك».
 */
type StartedFile = { on: boolean; added: string[]; /** محاولاتٌ لم تُطابَق — بعد اثنتين يُترك العملُ (لا يُطلب في كلِّ مزامنةٍ إلى الأبد) */ tried?: Record<string, number> };
const KEEP = 1000;
/** دفعةُ الإرسال: `importRecords` يعيد خمسين اسماً غيرَ مطابَقٍ على الأكثر، والدفعةُ دونها فلا يُحسب عملٌ مضافاً وهو لم يُطابَق */
const BATCH = 40;
const MAX_TRIES = 2;

const fileOf = (uid: string) => new File(Paths.document, `links-started-${uid.replace(/[^a-z0-9-]/gi, "")}.json`);

function readFile(uid: string): StartedFile {
  try {
    const f = fileOf(uid);
    if (!f.exists) return { on: false, added: [] };
    const o = JSON.parse(f.textSync()) as Partial<StartedFile>;
    const tried = o.tried && typeof o.tried === "object" ? o.tried : {};
    return { on: o.on === true, added: Array.isArray(o.added) ? o.added.filter((x): x is string => typeof x === "string") : [], tried };
  } catch {
    return { on: false, added: [] };
  }
}

function writeFile(uid: string, next: StartedFile): void {
  try {
    const f = fileOf(uid);
    if (!f.exists) f.create();
    f.write(JSON.stringify({ on: next.on, added: next.added.slice(-KEEP), tried: next.tried ?? {} }));
  } catch {
    /* ملفٌّ لم يُكتب ⇒ المفتاحُ يعود مطفأً في الفتح التالي — لا يُضاف شيءٌ بلا علم صاحبه */
  }
}

const subs = new Set<() => void>();
let version = 0;
const bump = () => {
  version += 1;
  for (const f of subs) f();
};

/** حالُ المفتاح وما أُضيف — للورقة. يُعاد رسمُها حين يتغيّر */
export function useStarted(uid: string): StartedFile {
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => version,
  );
  return uid ? readFile(uid) : { on: false, added: [] };
}

/**
 * مفتاحُ العمل في ملفّ «ما أُضيف»: المنصّةُ والنوعُ والاسم — **والفيلمُ بمعرّفه في المنصّة حين يُعرف** (المراجعةُ المستقلّة): Disney+ تسمّيه
 * بالإنجليزيّة مرّةً وبالعربيّة مرّةً حين لا تُقرأ صفحتُه، والمعرّفُ واحد. المسلسلُ بالاسم: معرّفُه هناك معرّفُ الحلقة لا المسلسل
 */
export function startedKey(platform: PlatformKind, p: NetflixPartial): string {
  const id = (p as { id?: string }).id;
  if (!p.show && id) return `${platform}:mv-id:${id}`;
  return `${platform}:${p.show ? "tv" : "mv"}:${(p.show ?? p.title).trim().toLowerCase()}`;
}

function recordOf(p: NetflixPartial): RawRecord | null {
  const name = (p.show ?? p.title).trim();
  if (!name) return null;
  return p.show ? { kind: "show-watchlist", show: name } : { kind: "movie-watchlist", name };
}

let running: Promise<number> | null = null;

/**
 * يضيف ما بدأه العضوُ ولم يُضف بعد — لمنصّاتٍ بعينها أو لكلّها. لا شيءَ والمفتاحُ مطفأ. دفعةٌ واحدةٌ في وقتٍ واحد: مزامنتان تنتهيان
 * معاً لا تضيفان العملَ مرّتين. يعيد عددَ ما أُضيف.
 * 🔴 القفلُ يُفكّ لصاحبه وحدَه (`running === job`): دالّةٌ تعود قبل أوّل انتظارٍ تنفّذ `finally` قبل أن يُسند الوعدُ إلى `running` — فيبقى القفلُ
 * معلّقاً بوعدٍ منتهٍ، والنداءُ التالي يدور عليه بلا نهاية (المراجعةُ المستقلّة)
 */
export function addStarted(uid: string, platforms?: PlatformKind[]): Promise<number> {
  if (running) return running.then(() => addStarted(uid, platforms));
  /* تُسند بعد بنائها: الدالّةُ تقرؤها في `finally` بعد أوّل انتظار */
  let job: Promise<number> | null = null;
  job = (async () => {
    await null;
    try {
      const st = readFile(uid);
      if (!uid || !st.on) return 0;
      const done = new Set(st.added);
      const tried = { ...(st.tried ?? {}) };
      const kinds = platforms ?? (Object.keys(READ_LOCAL) as PlatformKind[]);
      const picks: { key: string; name: string; rec: RawRecord }[] = [];
      for (const k of kinds) {
        for (const p of READ_LOCAL[k](uid).partial ?? []) {
          const key = startedKey(k, p);
          const rec = recordOf(p);
          if (!rec || done.has(key) || (tried[key] ?? 0) >= MAX_TRIES || picks.some((x) => x.key === key)) continue;
          picks.push({ key, name: (p.show ?? p.title).trim().toLowerCase(), rec });
        }
      }
      if (!picks.length) return 0;
      const ok: string[] = [];
      for (let i = 0; i < picks.length; i += BATCH) {
        const part = picks.slice(i, i + BATCH);
        const r = await importRecords(
          part.map((x) => x.rec),
          { stopped: () => false, phase: () => {}, pct: () => {} },
          { keep: true },
        );
        if (!r) break;
        /* ما لم يُطابَق يبقى خارج «ما أُضيف» ويُحسب محاولةً — يُعاد مرّةً بعد أن تقرأ المنصّةُ اسمَه الآخر، ثمّ يُترك */
        const miss = new Set(r.unmatched.map((x) => x.trim().toLowerCase()));
        for (const x of part) {
          if (miss.has(x.name)) tried[x.key] = (tried[x.key] ?? 0) + 1;
          else ok.push(x.key);
        }
      }
      const now = readFile(uid);
      writeFile(uid, { on: now.on, added: [...now.added, ...ok], tried });
      bump();
      return ok.length;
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
 * 🆕 T799 (أحمد ٦ ديسمبر «٤أ») — **زرُّ «أضف» لعملٍ واحد** في ورقة «بدأته ولم تكمله»: إلى «للمشاهدة» كالمفتاح تماماً (لا يُعلَّم شيءٌ
 * مشاهَداً)، ويُكتب في «ما أُضيف» فلا يعرضه الزرُّ ثانيةً ولا يعيده المفتاحُ. لا يُطابَق ⇒ `false` ويبقى الزرّ. ويمرّ بالقفل نفسِه:
 * المفتاحُ وضغطةُ الزرّ معاً لا يكتبان العملَ مرّتين.
 */
export function addOneStarted(uid: string, platform: PlatformKind, p: NetflixPartial): Promise<boolean> {
  if (running) return running.then(() => addOneStarted(uid, platform, p));
  let job: Promise<number> | null = null;
  job = (async () => {
    await null;
    try {
      const rec = recordOf(p);
      const key = startedKey(platform, p);
      if (!uid || !rec || readFile(uid).added.includes(key)) return 0;
      const r = await importRecords([rec], { stopped: () => false, phase: () => {}, pct: () => {} }, { keep: true });
      if (!r || r.unmatched.length) return 0;
      const now = readFile(uid);
      writeFile(uid, { on: now.on, added: [...now.added, key], tried: now.tried });
      bump();
      return 1;
    } catch {
      return 0;
    } finally {
      if (running === job) running = null;
    }
  })();
  running = job;
  return job.then((n) => n > 0);
}

/** يشغّل المفتاحَ أو يطفئه — وحين يُشغَّل يُضاف ما في القوائم الآن من كلِّ المنصّات */
export async function setStarted(uid: string, on: boolean): Promise<number> {
  if (!uid) return 0;
  const st = readFile(uid);
  writeFile(uid, { on, added: st.added, tried: st.tried });
  bump();
  return on ? addStarted(uid) : 0;
}

/**
 * بعد كلِّ مزامنةٍ ناجحةٍ لأيِّ منصّة يُضاف ما جدّ في «بدأته ولم تكمله» — والمفتاحُ مطفأٌ ⇒ `addStarted` لا يفعل شيئاً. يُرسم مرّةً مع
 * مضيفي المزامنة (`app/_layout.tsx`) ولا يرسم شيئاً.
 */
export function StartedHost(): null {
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
      void addStarted(uid, [k]);
    }
  }, [uid, syncs]);
  return null;
}
