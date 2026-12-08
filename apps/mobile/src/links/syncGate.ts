import { AppState } from "react-native";

/**
 * ====== 🆕 المهمّة ٦٧٩ — بوّابةُ مزامنة المنصّات (أحمد ١ ديسمبر «٢أ»، فحصُ السلاسة) ======
 *
 * مضيفو المنصّات الستّة (`app/_layout.tsx`: نتفليكس · OSN+ · شاهد · برايم · Apple TV · Disney+) كانوا يقرّرون المزامنةَ الصامتة كلٌّ
 * وحدَه **لحظةَ الفتح**، فيركّب كلُّ مستحقٍّ متصفّحَه المخفيَّ في الوقت نفسِه: على جوال خالد ٣١ من ٣٦ مزامنةً تلقائيّةً في الأسبوع
 * جرت والأخرى جارية (كلٌّ منها ١٠–١٤ث يحمّل موقعَ منصّةٍ كاملاً). القياسُ لم يُظهر أثراً على شاشاته (جهازٌ قويّ)، والقرارُ احتياطٌ
 * للأجهزة الأضعف:
 * - **بعد عشر ثوانٍ من الفتح** (`afterOpen`): الإقلاعُ والعودةُ إلى الواجهة كلاهما فتح — الشاشةُ الأولى ورحلاتُها تأخذ الشبكةَ وحدَها.
 * - **واحدةٌ بعد الأخرى** (`queueAuto`): التلقائيّةُ تصطفّ، ولا تبدأ والأخرى جارية — تلقائيّةً كانت أو بطلب العضو.
 * - ⚖️ **ما يطلبه العضو لا ينتظر** («زامن الآن» · الاستيراد · فكُّ الربط): ينتظر عينَه، فيبدأ فوراً كما كان؛ والتلقائيّةُ تنتظره.
 * كلُّ مضيفٍ يبلغ البوّابةَ حين تبدأ مهمّتُه وحين تنتهي (`trackJob`) — وحارسُ كلِّ مضيف (`watchSync`: ثلاثُ دقائق صمت أو عشرٌ كلُّها) يضمن أن تنتهي.
 */
const OPEN_DELAY_MS = 10_000;
/** حزامٌ: مهمّةٌ لم يُبلَغ عن نهايتها تُنسى بعد أطول مهلةٍ في المضيفين ونصف دقيقة — فلا يقف الطابورُ على بلاغٍ ضائع.
 *  🆕 T869 — المهلةُ صارت سقفَ المهمّة كلِّها (`SYNC_TOTAL_MS` في `syncRun.ts`، عشرُ دقائق): مهمّةٌ تعمل لا تُنسى وهي تعمل */
const STALE_MS = 10.5 * 60_000;

let readyAt = Date.now() + OPEN_DELAY_MS;
const running = new Map<string, number>();
const queue: { key: string; start: () => boolean }[] = [];
let drainTimer: ReturnType<typeof setTimeout> | null = null;
const openWaiters = new Set<() => void>();
let openTimer: ReturnType<typeof setTimeout> | null = null;

function fireOpenWaiters() {
  openTimer = null;
  if (AppState.currentState === "background") return;
  const wait = readyAt - Date.now();
  if (wait > 0) {
    openTimer = setTimeout(fireOpenWaiters, wait);
    return;
  }
  for (const f of [...openWaiters]) f();
}

function scheduleOpen() {
  if (openTimer) clearTimeout(openTimer);
  openTimer = setTimeout(fireOpenWaiters, Math.max(0, readyAt - Date.now()));
}

AppState.addEventListener("change", (s) => {
  if (s !== "active") return;
  /* العودةُ فتحٌ جديد: عشرُ ثوانٍ أخرى للشاشة قبل أيِّ متصفّحٍ مخفيّ */
  readyAt = Date.now() + OPEN_DELAY_MS;
  scheduleOpen();
  drainSoon();
});

/**
 * يُنادي `check` بعد عشر ثوانٍ من الإقلاع، وبعد عشرٍ من كلِّ عودةٍ إلى الواجهة — بدل الإقلاع والعودة فوراً. يعيد ما يُلغيه.
 * مضيفٌ رُكّب متأخّراً (دخولٌ بعد الإقلاع) ينتظر ما بقي من العشر لا عشراً جديدة.
 */
export function afterOpen(check: () => void): () => void {
  openWaiters.add(check);
  scheduleOpen();
  return () => {
    openWaiters.delete(check);
  };
}

/** مزامنةٌ تلقائيّةٌ مستحقّة تصطفّ — `start` يعيد `false` إن لم تبدأ (مهمّةٌ أخرى للمنصّة نفسِها جارية) */
export function queueAuto(key: string, start: () => boolean): void {
  if (!queue.some((q) => q.key === key)) queue.push({ key, start });
  drainSoon();
}

/** المضيفُ يبلغ: بدأت مهمّتُه (أيّاً كان نوعُها) أو انتهت */
export function trackJob(key: string, busy: boolean): void {
  if (busy) {
    if (!running.has(key)) running.set(key, Date.now());
    /* مهمّةٌ بدأت لهذه المنصّة (بطلب العضو أو فكّ ربط) ⇒ تلقائيّتُها المصطفّة لم تعد مستحقّة — لا مزامنةَ ثانيةً بعدها */
    const i = queue.findIndex((q) => q.key === key);
    if (i >= 0) queue.splice(i, 1);
  } else if (running.delete(key)) drainSoon();
}

/** يستبدل أيَّ موعدٍ قائم (حزامُ المهلة أو انتظارُ العشر) — `drain` يعيد انتظارَ العشر بنفسه إن بقي منها شيء */
function drainSoon() {
  if (drainTimer) clearTimeout(drainTimer);
  drainTimer = setTimeout(drain, 0);
}

function drain() {
  drainTimer = null;
  if (AppState.currentState === "background") return;
  const wait = readyAt - Date.now();
  if (wait > 0) {
    drainTimer = setTimeout(drain, wait);
    return;
  }
  for (const [k, at] of running) if (Date.now() - at >= STALE_MS) running.delete(k);
  while (running.size === 0 && queue.length > 0) {
    const next = queue.shift()!;
    /* يُعلَّم جارياً قبل أن يرسم مضيفُه — وإلّا بدأ التالي في الدورة نفسِها */
    running.set(next.key, Date.now());
    if (!next.start()) running.delete(next.key);
  }
  /* ما زال في الطابور شيءٌ خلف مهمّةٍ جارية: نظرةٌ أخرى بعد المهلة (البلاغُ العاديُّ يسبقها) */
  if (queue.length > 0 && !drainTimer) drainTimer = setTimeout(drain, STALE_MS);
}
