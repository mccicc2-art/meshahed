/**
 * 🆕 T655 — **خاناتُ المدار** في مكانٍ واحدٍ للويب والجوّال (كان المنطقُ منسوخاً «بحرفه» في الاثنين، فيختلفان عند أوّل تعديل).
 *
 * 🐛 أحمد ٣٠ نوفمبر: «الربط اذا اكثر من ٨ .. التاسع ما يظهر» — كانت الخاناتُ تُقصّ عند ثمانٍ، فالمربوطُ التاسعُ مربوطٌ ولا يُرى.
 * ⚖️ التصميمُ «أ» (أحمد «١أ» ثمّ «نفذه»): المدارُ يتّسع فيظهر كلُّ ما رُبط حتى إحدى عشرة خانة، ثمّ يصير «ب»: ستّةٌ في المدار،
 * ثمّ «+N» يفتح القائمةَ كاملة، ثمّ «+» للإضافة — فلا يُخفى مربوطٌ أبداً، ولا تتزاحم الشاراتُ فوق ما يتّسع له المدار.
 */

export type OrbitFill = { type: "empty" } | { type: "locked" } | { type: "more"; count: number };

/** أكثرُ ما يتّسع له المدارُ من خانات — بعدها يصير «ستّةٌ و+N و+» */
export const ORBIT_RING_MAX = 11;
/** كم مربوطاً يُرى حين يفيض المدار */
export const ORBIT_OVERFLOW_SHOWN = 6;
/** المدارُ لا ينقص عن خمس خانات — شكلُه المعتمدُ منذ «الربط اليوم» */
const ORBIT_MIN = 5;

type OrbitState = {
  /** `null` = الذهبيّ: بلا حدّ، يكبر بخانةٍ فارغةٍ واحدة */
  limit: number | null;
  pending_legacy?: { stopped?: boolean } | null;
};

/**
 * المربوطُ أوّلاً بترتيبه، ثمّ الفارغُ «+» ما دام في الحدّ متّسع، ثمّ المقفلُ «PLUS».
 * `room`: كم بقي ممّا يمكن ربطُه — حين لا يبقى شيءٌ لا تُضاف خانةُ «+» للذهبيّ (لا ورقةَ إضافةٍ فارغة).
 */
export function orbitSlots<L>(linked: readonly L[], d: OrbitState, room = Infinity, ringMax = ORBIT_RING_MAX): (L | OrbitFill)[] {
  /* الرابطُ القديمُ قبل أوّل إرسال: يشغل من الحدّ ولا يُرسم — فيبدأ المقفلُ قبله بخانة */
  const pending = d.pending_legacy && !d.pending_legacy.stopped ? 1 : 0;
  const filled = linked.length + pending;
  const gold = d.limit == null;
  const cap = gold ? Infinity : (d.limit as number);
  const total = gold ? Math.max(ORBIT_MIN, filled + (room > 0 ? 1 : 0)) : Math.max(ORBIT_MIN, linked.length);
  const tail = (at: number): OrbitFill => (at < cap ? { type: "empty" } : { type: "locked" });
  if (total <= ringMax) {
    const out: (L | OrbitFill)[] = [...linked];
    while (out.length < total) out.push(tail(out.length + pending));
    return out;
  }
  const out: (L | OrbitFill)[] = [...linked.slice(0, ORBIT_OVERFLOW_SHOWN), { type: "more", count: linked.length - ORBIT_OVERFLOW_SHOWN }];
  /* «+» في آخره ما دام شيءٌ يُضاف — والمقفلُ للمحدود إن امتلأ حدُّه */
  if (!gold || room > 0) out.push(tail(filled));
  return out;
}

/**
 * نصفُ قطر المدار لعدد خاناته: ثابتٌ حتى ثمانٍ، ثمّ يكبر فتبقى المسافةُ بين شارتين كمسافة الثماني (الشاراتُ بحجمها) —
 * ولا يتجاوز ما يتّسع له العرض.
 */
/**
 * أكثرُ خاناتٍ يتّسع لها مدارٌ نصفُ قطره لا يتجاوز `max` (مراجعةُ الوكيل الثاني: على جوّالٍ عرضُه ٣٦٠ يُقصّ نصفُ القطر عند ١٣٢،
 * فتتزاحم الإحدى عشرة: اسمُ الشارة الجانبيّة يقع على التي تحتها) — المسافةُ بين شارتين لا تقلّ عن `gap`، وإلّا فاض المدارُ أبكر.
 */
export function orbitRingMax(base: number, max: number, gap: number): number {
  for (let n = ORBIT_RING_MAX; n > 8; n--) if (2 * orbitRadius(n, base, max) * Math.sin(Math.PI / n) >= gap) return n;
  return 8;
}

export function orbitRadius(n: number, base: number, max: number): number {
  if (n <= 8) return Math.min(base, max);
  const r = (base * Math.sin(Math.PI / 8)) / Math.sin(Math.PI / n);
  return Math.max(Math.min(base, max), Math.min(r, max));
}
