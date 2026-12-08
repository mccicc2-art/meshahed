import { useEffect, useRef } from "react";
import { File, Paths } from "expo-file-system";
import { useApp } from "../state";
import { queryClient, write } from "../api";
import { POSITIONS_MAX, PLATFORM_POSITIONS_ROUTE, type DeviceLinksState, type PlatformKind, type PlatformPositionItem, type PlatformPositionsBody, type PlatformPositionsResult } from "@/core/contracts/deviceLinks";
import type { NetflixPartial } from "@/core/netflix";
import { partialExtra } from "@/core/positionMatch";
import { LINKS_KEY } from "./api";
import { READ_LOCAL, useAllSyncs } from "./hub";

/**
 * ====== 🆕 T825 — **«وقفت هنا» من المنصّات الستّ** (خالد ٧ ديسمبر «1أ 2ب 3ب» ثمّ «نفذ»؛ هجرة ٣٠٩) ======
 *
 * قوائمُ «بدأته ولم تكمله» على الجهاز (ملفُّ كلِّ منصّة) تحمل اسمَ العمل ونسبةَ ما قُطع ووقتَ المشاهدة. بعد كلِّ مزامنةٍ ناجحة
 * يُرسل **ما تغيّر منها وحدَه** إلى الخادم، فيطابقه ويكتبه موضعاً مقدَّراً يقوله «تابِع المشاهدة» وصفحةُ العمل: «وقفت عند 40% · Netflix».
 * - **التوقيعُ النسبةُ وحدَها**: ما أُرسل لا يُرسل ثانيةً ما لم تتحرّك نسبتُه. الوقتُ ليس منه — Disney+ لا تقول متى شوهد، فوقتُها
 *   وقتُ المزامنة ويتغيّر كلَّ ساعتين (المراجعةُ المستقلّة: كان كلُّ عملٍ يُعاد إرسالُه «أحدثَ خبرٍ» فيمحو موضعاً أحدثَ من Plex).
 * - **أحدثُ قراءةٍ للعمل وحدَها**: قائمةُ نتفليكس تحمل جلستَي العمل نفسِه — القديمةُ لا تُرسل بعد الجديدة.
 * - **أوّلُ قراءةٍ لمنصّة** (`base`): ما وقتُه وقتُ المزامنة عمرُه مجهول (`stale`) — الخادمُ يكتبه حيث لا موضعَ وحدَه. وبعدها كلُّ
 *   نسبةٍ تحرّكت تحرّكت **بين المزامنة السابقة وهذه** — والمزامنةُ تجري والتطبيقُ مفتوحٌ وحدَه فقد يكون بينهما أيّام: يُرسل وقتُ
 *   السابقة (`floor`) والخادمُ لا يغلّبه على موضعٍ دقيقٍ كُتب بعدها (المراجعةُ المستقلّة).
 * - **ومع الاسم ما تعرفه المنصّةُ عن العمل** (مدّتُه وسنتُه): الخادمُ يتأكّد بها أيُّ عملٍ هذا بين المتشابهين بالاسم.
 * - **عشرون في النداء** (سقفُ الخادم)، الأحدثُ أوّلاً — والباقي في المزامنة التالية.
 * - **مفتاحُ «إضافة مشاهداتي تلقائياً» مطفأٌ ⇒ لا يُرسل شيء** (والخادمُ يحكم بالحكم نفسِه ويقول `off` إن لم يُعرف حالُه هنا).
 * - لا يدخل المكتبةَ شيءٌ ولا يُعلَّم شيء — ذاك شأنُ «أضف ما بدأته» (`started.ts`) ومفتاحِه.
 * الفشلُ صامت: ما لم يُرسل، وما قال الخادمُ إنه تعذّر الآن (`retry`)، يبقى خارج `sent` فيُعاد في المزامنة التالية.
 */
type SentFile = { sent: Record<string, string>; /** منصّاتٌ قُرئت قائمتُها الأولى */ base: string[]; /** آخرُ إرسالٍ لكلِّ منصّة (ISO) — `floor` الإرسال التالي */ last: Record<string, string> };
/** سبعُ منصّاتٍ وقائمةُ كلٍّ منها مئتان على الأكثر — والحيُّ منها يُجدَّد مكانُه قبل القصّ (`sendPositions`) */
const KEEP = 1500;
/** وقتٌ بهذا القرب من الآن وقتُ المزامنة لا وقتُ مشاهدة (المزامنةُ تنتهي في دقائق) */
const SYNC_STAMP_MS = 10 * 60_000;
/** منصّاتٌ تقول وقتَ المشاهدة دائماً: مشاهدةٌ قبل دقائق فيها مشاهدةٌ حقّاً لا ختمُ مزامنة (المراجعةُ المستقلّة).
    🆕 المهمّة ٨٥٦ — Crunchyroll منها: سجلُّه يحمل وقتَ كلِّ مشاهدة (`date_played`) */
const ALWAYS_TIMED: readonly PlatformKind[] = ["netflix", "prime", "crunchyroll"];

/** **الحيُّ يتقدّم على القصّ**: ما في القائمة الآن يُعاد إلى آخر الكائن، فالقصُّ (`writeSent`) يأخذ من الميّت وحدَه — وإلّا سقط مفتاحُ
 *  عملٍ ما زال في قائمة Disney+ فأُعيد إرسالُه «أحدثَ خبر» (المراجعةُ المستقلّة) */
function touchLive(platform: PlatformKind, list: NetflixPartial[], sent: Record<string, string>): void {
  for (const p of list) {
    const key = positionKey(platform, p);
    const sig = sent[key];
    if (sig == null) continue;
    delete sent[key];
    sent[key] = sig;
  }
}

const fileOf = (uid: string) => new File(Paths.document, `links-positions-${uid.replace(/[^a-z0-9-]/gi, "")}.json`);

function readSent(uid: string): SentFile {
  try {
    const f = fileOf(uid);
    if (!f.exists) return { sent: {}, base: [], last: {} };
    const o = JSON.parse(f.textSync()) as { sent?: unknown; base?: unknown; last?: unknown } | null;
    const sent: Record<string, string> = {};
    if (o?.sent && typeof o.sent === "object" && !Array.isArray(o.sent)) for (const [k, v] of Object.entries(o.sent)) if (typeof v === "string") sent[k] = v;
    const last: Record<string, string> = {};
    if (o?.last && typeof o.last === "object" && !Array.isArray(o.last)) for (const [k, v] of Object.entries(o.last)) if (typeof v === "string") last[k] = v;
    return { sent, base: Array.isArray(o?.base) ? o.base.filter((x): x is string => typeof x === "string") : [], last };
  } catch {
    return { sent: {}, base: [], last: {} };
  }
}

function writeSent(uid: string, next: SentFile): void {
  try {
    const f = fileOf(uid);
    if (!f.exists) f.create();
    /* الأحدثُ كتابةً في آخر الكائن — ما زاد على السقف يسقط من أوّله */
    f.write(JSON.stringify({ sent: Object.fromEntries(Object.entries(next.sent).slice(-KEEP)), base: next.base, last: next.last }));
  } catch {
    /* ملفٌّ لم يُكتب ⇒ تُرسل القائمةُ ثانيةً، والخادمُ يردّ «كما هي» بلا كتابة */
  }
}

/** مفتاحُ العمل في «ما أُرسل»: المنصّةُ والعملُ وحلقتُه */
export function positionKey(platform: PlatformKind, p: NetflixPartial): string {
  return `${platform}:${(p.show ?? p.title).trim().toLowerCase()}:${p.show ? `${p.season}x${p.episode}` : "mv"}`;
}
/** توقيعُه نسبتُه وحدَها (بجزءٍ من مئة) — يُعاد حين تتحرّك */
export const positionSig = (p: NetflixPartial): string => (p.share ?? 0).toFixed(2);

export type PositionPick = { key: string; sig: string; item: PlatformPositionItem };

/**
 * ما يُرسل من قائمة: نسبةٌ معروفةٌ بين الصفر والواحد، وللحلقة موسمُها ورقمُها؛ **أحدثُ قراءةٍ لكلِّ عملٍ أوّلاً** ثمّ ما أُرسل بتوقيعه
 * يُترك. ما وقتُه وقتُ المزامنة (`now`): في القراءة الأولى (`first`) يُوسم `stale`، وبعدها يحمل وقتَ الإرسال السابق (`floor`).
 * الأحدثُ أوّلاً، بسقف النداء.
 */
export function pickPositions(platform: PlatformKind, partial: NetflixPartial[], sent: Record<string, string>, first: boolean, now: number, floor?: string): PositionPick[] {
  const newest = new Map<string, NetflixPartial>();
  for (const p of partial) {
    const name = (p.show ?? p.title).trim();
    if (!name || p.share == null || !(p.share > 0 && p.share < 1)) continue;
    if (p.show && (p.season == null || p.episode == null || p.episode < 1)) continue;
    const key = positionKey(platform, p);
    const had = newest.get(key);
    if (!had || p.at > had.at) newest.set(key, p);
  }
  const out: PositionPick[] = [];
  for (const [key, p] of newest) {
    const sig = positionSig(p);
    if (sent[key] === sig) continue;
    const stamped = !ALWAYS_TIMED.includes(platform) && Math.abs(now - Date.parse(p.at)) <= SYNC_STAMP_MS;
    const stale = first && stamped;
    out.push({ key, sig, item: { show: p.show ? p.show.trim() : null, name: p.title.trim(), season: p.show ? p.season : null, episode: p.show ? p.episode : null, share: p.share as number, at: p.at, ...(stale ? { stale: true } : stamped && floor ? { floor } : {}), ...partialExtra(p.runtime, p.year) } });
  }
  return out.sort((a, b) => (a.item.at < b.item.at ? 1 : a.item.at > b.item.at ? -1 : 0)).slice(0, POSITIONS_MAX);
}

/** مفتاحُ «إضافة مشاهداتي تلقائياً» كما في كاش صفحة الربط — `null`: لم يُجلب بعد (الخادمُ يحكم) */
function autoAddOf(platform: PlatformKind): boolean | null {
  const row = queryClient.getQueryData<DeviceLinksState>(LINKS_KEY)?.platforms?.find((x) => x.platform === platform);
  return row ? row.auto_add !== false : null;
}

const running = new Set<PlatformKind>();

/** يرسل ما تغيّر من «بدأته ولم تكمله» لمنصّةٍ واحدة — نداءٌ واحدٌ في وقتٍ واحدٍ لكلِّ منصّة. يعيد كم موضعاً كُتب */
export async function sendPositions(uid: string, platform: PlatformKind): Promise<number> {
  if (!uid || running.has(platform) || autoAddOf(platform) === false) return 0;
  running.add(platform);
  try {
    const before = readSent(uid);
    const first = !before.base.includes(platform);
    const all = READ_LOCAL[platform](uid).partial ?? [];
    const startedAt = new Date().toISOString().replace(/\.\d+Z$/, "Z");
    const picks = pickPositions(platform, all, before.sent, first, Date.now(), before.last[platform]);
    if (!picks.length) {
      /* لا شيءَ يُرسل: القراءةُ الأولى تمّت (وما يبدؤه بعدها جديدٌ بوقته لا «مجهولُ العمر»)، وهذه المزامنةُ حدُّ ما بعدها */
      touchLive(platform, all, before.sent);
      writeSent(uid, { sent: before.sent, base: first ? [...before.base, platform] : before.base, last: { ...before.last, [platform]: startedAt } });
      return 0;
    }
    const body: PlatformPositionsBody = { platform, items: picks.map((x) => x.item) };
    const r = await write<PlatformPositionsResult>(PLATFORM_POSITIONS_ROUTE, body);
    /* الخادمُ لم يقرأها (المفتاحُ مطفأٌ عنده أو المنصّةُ موقوفة): تبقى خارج «ما أُرسل» فتذهب حين يُشغَّل */
    if (!r || r.off) return 0;
    /* ما حسمه الخادمُ يُحسب مرسَلاً طابقه أم لا: اسمٌ لم يُطابَق لن يُطابَق بعد ساعتين. وما تعذّر الآن (`retry`) يُعاد */
    const again = new Set(r.retry ?? []);
    const now = readSent(uid);
    picks.forEach((x, i) => {
      if (again.has(i)) return;
      delete now.sent[x.key];
      now.sent[x.key] = x.sig;
    });
    /* القراءةُ الأولى تمّت حين لم يبقَ منها ما ينتظر: قائمةٌ أطولُ من سقف النداء تبقى «أولى» حتى تذهب كلُّها بوسمها */
    /* ما بقي لأنّ النداءَ بسقفه — لا ما قال الخادمُ «يُعاد»: حلقةٌ لم تُدرج في TMDB بعد تُعاد أسابيع، ولا تُبقي المنصّةَ في «قراءتها
       الأولى» ولا تجمّد حدَّ المزامنة (المراجعةُ المستقلّة) */
    const waiting = new Set(picks.filter((_, i) => again.has(i)).map((x) => x.key));
    const left = pickPositions(platform, all, now.sent, first, Date.now()).filter((x) => !waiting.has(x.key)).length;
    if (first && left === 0 && !now.base.includes(platform)) now.base = [...now.base, platform];
    /* هذه المزامنةُ حدُّ التالية — حين لم يبقَ منها ما ينتظر (ما ينتظر يحتفظ بحدّه القديم: توقّفُه قبل هذه) */
    if (left === 0) now.last = { ...now.last, [platform]: startedAt };
    touchLive(platform, all, now.sent);
    writeSent(uid, now);
    return r.saved ?? 0;
  } catch {
    return 0;
  } finally {
    running.delete(platform);
  }
}

/**
 * بعد كلِّ مزامنةٍ ناجحةٍ لأيِّ منصّة يُرسل ما تغيّر في قائمتها. يُرسم مرّةً مع مضيفي المزامنة (`app/_layout.tsx`) ولا يرسم شيئاً —
 * توأمُ `StartedHost` بزناده نفسِه، ومستقلٌّ عنه: ذاك يضيف إلى المكتبة بمفتاحه، وهذا يحفظ أين وقف.
 */
export function PositionsHost(): null {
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
      void sendPositions(uid, k);
    }
  }, [uid, syncs]);
  return null;
}
