import type { DeviceLinksState } from "@/core/contracts/deviceLinks";
import { queryClient } from "../api";
import { own } from "../ownSession";
import { session } from "../session";
import { LINKS_KEY } from "./api";
import { fetchLinks } from "./netflix/sync";
import { makeLine, type ProgressLine } from "./progressLine";

export { DONE_HOLD_MS } from "./progressLine";

/**
 * ====== 🆕 المهمّة ٧٣٨ — ما يتشاركه مضيفو المزامنة الستّة: خطٌّ صادق، ونداءٌ أوّلُ لا يعلق (أحمد ٣ ديسمبر) ======
 *
 * **الخطّ** («يقعد معلق على 0% ثم فجأة يخلص… خليه يمشي… توازن المزامنة الفعلية»): كان كلُّ طورٍ يعدّ من صفرٍ إلى مئة وحدَه — نتفليكس
 * لا تبلغ شيئاً وهي تقرأ، وجلبُ الحدّ وفتحُ الصفحة لا يُحسبان أصلاً — فيقف الرقمُ على صفرٍ ثمّ تنتهي المهمّة. الآن خطٌّ واحدٌ للمهمّة
 * كلِّها، لكلِّ مرحلةٍ حصّةٌ منه (`STAGES`)، وما تبلغه المرحلةُ من تقدّمٍ حقيقيٍّ يُرسم داخل حصّتها.
 * - داخل المرحلة يزحف الخطُّ نحو آخرها **ولا يبلغه**: آخرُ المرحلة لا يُرسم إلّا حين تنتهي فعلاً.
 * - لا يرجع إلى الوراء أبداً، ولا يقفز إلى مئةٍ عند الفشل: يقف حيث هو، والتنبيهُ الأحمر يقول الباقي.
 * - الحصصُ تقديرٌ (قراءةُ المنصّة أطولُ ما في المهمّة) — تُعدَّل من علامة `nfx.sync` لا من الظنّ.
 *
 * **النداءُ الأوّل** (`linksForJob`): المهمّةُ تسأل الخادمَ «من أين أكمل؟» قبل أن تفتح صفحتَها. نداءٌ واحدٌ بلا مهلة كان يترك المهمّةَ
 * بلا صفحةٍ حتى مهلة الثلاث دقائق (قياسُ أحمد ٣ ديسمبر بعد تبديل الحساب: `nfx.sync=180004 result=unreadable` مرّتين). الآن يُعاد كلَّ
 * ثانيتين، وبعد عشرين ثانيةً تنتهي المهمّةُ بسببها (`server`) والمرحلةُ التي وقفت عندها في العلامة (`stg`).
 */
export const STAGES = {
  /** «من أين أكمل؟» من خادم Loopz */
  links: [0, 10],
  /** فتحُ صفحة المنصّة ومعرفةُ الحساب */
  page: [10, 25],
  /** قراءةُ السجلّ وصفحاتِ الأعمال */
  reading: [25, 75],
  /** المطابقةُ في TMDB */
  matching: [75, 85],
  /** الكتابةُ في المكتبة ثمّ الختم */
  writing: [85, 97],
} as const;
export type SyncStage = keyof typeof STAGES;

/** خطُّ مهمّة المزامنة: مراحلُها الخمس من مرحلة الخادم */
export const makeSyncLine = (emit: (pct: number) => void): ProgressLine<SyncStage> => makeLine<SyncStage>(STAGES, "links", emit);

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
/** أطولُ ما تنتظره المهمّةُ جوابَ «من أين أكمل؟» */
const LINKS_TOTAL_MS = 20_000;
const LINKS_GAP_MS = 2_000;
/** نداءٌ لم يُجب في هذه المدّة يُترك ويُعاد — نداءٌ عالقٌ في الكاش يحبس كلَّ من يسأل بعده */
const LINKS_TRY_MS = 8_000;

/**
 * حالُ الربط للمهمّة: يُعاد كلَّ ثانيتين حتى عشرين ثانية. `null` = لم يُجب الخادم (المهمّةُ تنتهي بسببها).
 * `alive` يعود `false` حين تُلغى المهمّة أو تُستبدل — فلا تُعاد محاولةٌ لمهمّةٍ ذهبت.
 */
export async function linksForJob(alive: () => boolean): Promise<DeviceLinksState | null> {
  const end = Date.now() + LINKS_TOTAL_MS;
  for (;;) {
    const left = end - Date.now();
    const got = await Promise.race([fetchLinks(), sleep(Math.max(0, Math.min(LINKS_TRY_MS, left))).then(() => "slow" as const)]);
    if (!alive()) return null;
    if (got && got !== "slow") return got;
    /* عالقٌ لا فاشل: يُلغى من الكاش كي تبدأ المحاولةُ التالية رحلةً جديدةً لا تنضمّ إلى العالقة */
    if (got === "slow") await queryClient.cancelQueries({ queryKey: LINKS_KEY }).catch(() => {});
    /* لا محاولةَ أخيرةً بميزانيّة أجزاءٍ من الثانية */
    if (end - Date.now() <= LINKS_GAP_MS + 1_000) return null;
    await sleep(LINKS_GAP_MS);
    if (!alive()) return null;
  }
}

/** كم تُنتظر جلسةٌ تُسكّ الآن قبل أن يُسأل عنها من جديد */
const MINT_WAIT_MS = 45_000;
const sessionWaits = new Map<string, () => void>();

/**
 * 🆕 المهمّة ٧٣٨ (البند ١) — **المزامنةُ التلقائيّة لا تبدأ قبل أن تجهز جلسةُ Loopz**: بعد دخولٍ أو تبديل حساب تُسكّ الجلسةُ المملوكة
 * (قياسُ ٣ ديسمبر: اكتمل سكُّها بعد ثلاثين ثانيةً من الدخول، والمزامنةُ بدأت بعد ثانيتين منه). يعود `true` والرمزُ في اليد؛ وإلّا
 * يُنادى `again` مرّةً حين تصل جلسة (لكلِّ منصّةٍ انتظارٌ واحد).
 */
export async function sessionReady(key: string, again: () => void): Promise<boolean> {
  const minting = own.settling();
  if (minting) await Promise.race([minting, sleep(MINT_WAIT_MS)]);
  if (session.has() || (await session.request())) {
    sessionWaits.get(key)?.();
    sessionWaits.delete(key);
    return true;
  }
  if (!sessionWaits.has(key)) {
    const unsub = session.subscribe(() => {
      if (!session.has()) return;
      unsub();
      sessionWaits.delete(key);
      again();
    });
    sessionWaits.set(key, unsub);
  }
  return false;
}

/** 🆕 T869 — دونها بلا ردٍّ واحد ⇐ عالقة (خالد ٨ ديسمبر: «بدون اي رد خل الحد مثل ماهو ٣ دقايق») */
export const SYNC_IDLE_MS = 3 * 60_000;
/** 🆕 T869 — سقفُ المهمّة كلِّها ولو كانت تتقدّم (خالد: «المدة الكلية ١٠ دقايق») */
export const SYNC_TOTAL_MS = 10 * 60_000;
const WATCH_TICK_MS = 5_000;

/** حارسُ مهمّة مزامنة: `beat` عند كلِّ ردّ، و`fields` للقياس — أطولُ صمتٍ بين ردّين (`worst`، ms) وسببُ القطع (`why`) */
export type SyncWatch = { beat: () => void; stop: () => void; fields: () => { worst: number; why?: "idle" | "total" } };

/**
 * 🆕 T869 — **مهمّةٌ تعمل لا تُقطع** (خالد ٨ ديسمبر: «الاستيراد ما ابغاه يتوقف اذا ما فيه خطأ حدث»): كانت كلُّ مهمّةٍ تُقطع بعد ثلاث
 * دقائق (أربعٍ لبعضها) ولو كانت تقرأ وتكتب — الآن تُقطع **حين تصمت** ثلاثَ دقائق بلا ردٍّ واحد، أو حين تبلغ عشرَ دقائق كلَّها.
 * وفي علامة `nfx.sync` أطولُ صمتٍ مرّ بها (`worst`) وسببُ القطع إن قُطعت (`why`) — «ركّب قياس نشوف كيف الأوضاع مع المستخدمين».
 */
export function watchSync(onOut: () => void, idleMs = SYNC_IDLE_MS, totalMs = SYNC_TOTAL_MS): SyncWatch {
  const start = Date.now();
  let last = start;
  let worst = 0;
  let why: "idle" | "total" | undefined;
  const timer = setInterval(() => {
    const now = Date.now();
    if (why) return;
    if (now - last >= idleMs) why = "idle";
    else if (now - start >= totalMs) why = "total";
    if (!why) return;
    worst = Math.max(worst, now - last);
    clearInterval(timer);
    onOut();
  }, WATCH_TICK_MS);
  return {
    beat: () => {
      const now = Date.now();
      worst = Math.max(worst, now - last);
      last = now;
    },
    stop: () => clearInterval(timer),
    fields: () => ({ worst: Math.round(Math.max(worst, why ? 0 : Date.now() - last)), ...(why ? { why } : {}) }),
  };
}

/**
 * 🆕 T869 — مرجعُ صفحة المنصّة نفسُه، وكلُّ ردٍّ منها نبضةٌ للحارس (`watchSync`): كلُّ دالّةٍ فيه تعيد وعداً، فحين يُحسم الوعدُ —
 * ردٌّ أو فشلُ ردّ — تمرّ النبضة. الصفحةُ التي لا تجيب شيئاً هي وحدها التي تصمت.
 */
export function beating<T extends object>(ref: T, beat: () => void): T {
  return new Proxy(ref, {
    get(target, key, recv) {
      const v = Reflect.get(target, key, recv) as unknown;
      if (typeof v !== "function") return v;
      return (...args: unknown[]) => {
        const out = (v as (...a: unknown[]) => unknown).apply(target, args);
        if (out && typeof (out as Promise<unknown>).then === "function") {
          (out as Promise<unknown>).then(beat, beat);
        }
        return out;
      };
    },
  });
}
