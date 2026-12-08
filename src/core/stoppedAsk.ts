import type { WatchPositionView } from "./watchPosition.ts";

/**
 * ====== 🆕 T839 — «كمّلت …؟»: سؤالُ الرئيسيّة عن عملٍ وقف في منتصفه ======
 *
 * **لماذا**: خالد (٨ ديسمبر): «لازم الشخص يسوّي هولد عشان يتصرّف بالعمل المتوقّف». ما يُفعل بالموضع (شاهدتُه · لسا بكمّله ·
 * ما بكمّله) كان كلُّه خلف الضغط المطوّل، وبطاقةُ الفيلم بلا ✓ أصلاً. فاختار أن **يأتي القرارُ إلى صاحبه**: بعد يومٍ على
 * التوقّف بلا رجوع يُسأل مرّةً واحدةً تحت «أكمل المشاهدة»، بثلاثة أجوبةٍ ظاهرة.
 *
 * 🔑 **عملٌ واحدٌ في المرّة** — الأحدثُ توقّفاً: صفٌّ من الأسئلة يصير قسماً ثانياً يزاحم الرئيسيّة.
 * 🔑 **«لسا بكمّله» محفوظٌ في الحساب** (`ui_state.stopAsk`) لا في الجهاز: من أجاب في الهاتف لا يُسأل في المتصفّح. والمفتاحُ
 * يحمل **وقتَ التوقّف نفسَه**: من عاد وشاهد ثمّ وقف من جديد صار له توقّفٌ آخر يُسأل عنه بعد يومه.
 * وحدةٌ نقيّة: يقرؤها الخادمُ (التطهير) والتطبيقُ والويب (الاختيار) فلا يفترق أحدُها.
 */

/** يومٌ على التوقّف بلا رجوع (خالد «٢أ») */
export const STOP_ASK_AFTER_MS = 24 * 60 * 60 * 1000;
/** سقفُ «لسا بكمّله» المحفوظ — الأقدمُ يسقط أوّلاً؛ المواضعُ نفسُها تسقط بعد ١٨٠ يوماً (هجرة ٣٠٩) فلا تتراكم */
export const STOP_ASK_CAP = 80;

export type StopAskTarget = {
  kind: "movie" | "tv";
  id: number;
  title: string;
  /** للحلقة وحدَها */
  season: number | null;
  episode: number | null;
  position: WatchPositionView;
};

const KEY_RE = /^(tv|movie)-[1-9]\d{0,9}-\d{1,5}-\d{1,6}-\d{9,11}$/;

/** مفتاحُ توقّفٍ بعينه: العملُ وحلقتُه ووقتُ التوقّف بالثواني — `null` لوقتٍ لا يُقرأ (لا يُسأل عمّا لا يُعرف متى وقف) */
export function stopAskKey(x: Pick<StopAskTarget, "kind" | "id" | "season" | "episode" | "position">): string | null {
  const at = Date.parse(x.position.at);
  if (!Number.isFinite(at) || at <= 0) return null;
  const key = `${x.kind}-${x.id}-${x.kind === "tv" ? (x.season ?? 0) : 0}-${x.kind === "tv" ? (x.episode ?? 0) : 0}-${Math.floor(at / 1000)}`;
  return KEY_RE.test(key) ? key : null;
}

/** «لسا بكمّله» كما يُخزَّن: مفاتيحُ فريدةٌ بترتيب إضافتها، والأحدثُ آخراً */
export function sanitizeStopAsk(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  const out = [...new Set(v.filter((k): k is string => typeof k === "string" && KEY_RE.test(k)))];
  return out.length > STOP_ASK_CAP ? out.slice(out.length - STOP_ASK_CAP) : out;
}

export function addStopAsk(list: readonly string[], key: string): string[] {
  return sanitizeStopAsk([...list.filter((k) => k !== key), key]);
}

/**
 * من يُسأل عنه الآن: توقّفٌ مرّ عليه يومٌ ولم يُجَب عنه بـ«لسا بكمّله» — والأحدثُ توقّفاً أوّلاً (أقربُ إلى ذاكرة صاحبه).
 * وقتٌ في المستقبل (ساعةُ جهازٍ متقدّمة) لا يبلغ يومَه فلا يُسأل عنه.
 */
export function pickStopAsk<T extends StopAskTarget>(targets: readonly T[], kept: readonly string[], now: number): (T & { ask_key: string }) | null {
  const seen = new Set(kept);
  let best: (T & { ask_key: string }) | null = null;
  let bestAt = -Infinity;
  for (const x of targets) {
    if (x.kind === "tv" && (x.season == null || x.episode == null)) continue;
    const key = stopAskKey(x);
    if (!key || seen.has(key)) continue;
    const at = Date.parse(x.position.at);
    if (now - at < STOP_ASK_AFTER_MS) continue;
    if (at > bestAt) {
      bestAt = at;
      best = { ...x, ask_key: key };
    }
  }
  return best;
}

/** كم يوماً كاملاً مرّ على التوقّف — ١ فما فوق لمن بلغ السؤال («أمس» ثمّ «قبل يومين» …) */
export function stopAskDays(at: string, now: number): number {
  const ms = now - Date.parse(at);
  return Number.isFinite(ms) ? Math.max(1, Math.floor(ms / STOP_ASK_AFTER_MS)) : 1;
}
