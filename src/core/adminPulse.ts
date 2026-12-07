/**
 * 🆕 **مؤشّراتُ الصفحة الأولى في الإدارة** (المهمّة ٨٢٩ · أحمد ٧ ديسمبر: «ابغا كل المؤشرات قدامي … ابغا اول صفحه
 * كل مؤشر يعلمني هل هو متحسن او ساء»، ثمّ «أ نفذ»: فرقٌ دون خمس نقاطٍ في النِّسب يُكتب «شبه ثابت»).
 *
 * 🔴 **ما كان**: ثماني عشرة صفحةً، والرقمُ الواحد في ثلاثٍ منها، ولا واحدةَ تقول أتحسّن أم ساء — فقرأ أحمد الأرقام
 * كلَّ يومٍ ولم يعرف منها اتّجاهاً. هنا **الحكمُ** لا الرسم: كلُّ مؤشّرٍ يخرج بسهمٍ وفرقٍ وكلمة، والصفحةُ ترسم ما يخرج.
 *
 * 🔑 **ثلاثُ قواعدَ كي لا يكذب السهم** (المراجعتان المستقلّتان ٧ ديسمبر):
 * ١) **يومٌ لم ينتهِ لا يُقارن بيومٍ كامل**: الأعضاءُ الجدد يُقارَنون بأمس حتى الساعة نفسها (القاعدةُ تحفظ اللحظة)؛
 *    والنشطون تحفظ القاعدةُ يومَهم لا ساعتَهم، فلا حكمَ «ساء» قبل أن ينتهي اليوم — إمّا تجاوزوا أمس فتحسّن، أو «اليوم لم ينتهِ».
 * ٢) **اللونُ للحكم والسهمُ للاتّجاه**: الأعطالُ إن زادت فسهمُها إلى أعلى وحكمُها «ساء».
 * ٣) **النِّسبُ الأسبوعيّة تُحسب على نحو مئةٍ وثلاثين عضواً**، فنقطتان صعوداً أو هبوطاً ضجيجٌ لا تغيّر: دون `POINTS_NOISE` «شبه ثابت».
 *
 * ملفٌّ بلا قراءةٍ ولا ساعة: يأخذ ما قرأته الصفحةُ ويحكم — فيُختبر كلُّه.
 */

export type AdminPulse = {
  at: string;
  signups: { today: number; yday_same: number; yday: number };
  members: { total: number };
  active: { today: number; yday: number; d7: number; prev7: number };
  errors: { h24: number; prev24: number };
  paid: { now: number; new_7d: number; ended_7d: number };
};

export type Verdict = "better" | "worse" | "flat" | "pending" | "none";

export type PulseTile = {
  key: string;
  label: string;
  value: string;
  verdict: Verdict;
  /** اتّجاهُ التغيّر لا حكمُه */
  arrow: "up" | "down" | null;
  /** «+34» · «−2» · فارغٌ حين لا فرق يُكتب */
  delta: string;
  word: string;
  /** بماذا قورن: «كان 2» */
  base: string;
  goal?: string;
  /** القربُ من الهدف ٠–١٠٠ — شريطٌ تحت الرقم، كي لا يُخفي الأخضرُ هدفاً بعيداً */
  pct?: number;
  /** `false`: وصفٌ لا حكم («زاد» للمجموع) — يُرسم بلونه ولا يُعدّ في خلاصة «تحسّن / ساء» مرّةً ثانيةً فوق الأعضاء الجدد */
  counted?: boolean;
  /** القسمُ الذي فيه تفصيلُ هذا الرقم. بلا رابطٍ = لا تفصيلَ له خارج هذه الصفحة (مربّعاتُ المنتج بعد دمج «الأهداف» فيها) */
  href?: string;
};

export type PulseGroup = { key: string; title: string; note: string; tiles: PulseTile[] };

/** فرقٌ دونه في النِّسب الأسبوعيّة «شبه ثابت» — اختيارُ أحمد «أ» */
export const POINTS_NOISE = 5;

const num = (n: number) => Math.round(n).toLocaleString("en-US");
/** علامةُ الناقص الطباعيّة لا الشَّرطة: «−2» تُقرأ رقماً في سطرٍ عربيّ */
export const signed = (n: number) => (n > 0 ? `+${num(n)}` : n < 0 ? `−${num(-n)}` : "0");
const arrowOf = (d: number): PulseTile["arrow"] => (d > 0 ? "up" : d < 0 ? "down" : null);

type Judge = { verdict: Verdict; arrow: PulseTile["arrow"]; delta: string; word: string };

/** عدٌّ يُقارن بمثله: أيُّ فرقٍ تغيّر. `lowerIsBetter` للأعطال وأمثالها */
export function judgeCount(now: number, was: number, opts: { lowerIsBetter?: boolean; upWord?: string } = {}): Judge {
  const d = now - was;
  if (d === 0) return { verdict: "flat", arrow: null, delta: "", word: "بلا تغيّر" };
  const good = opts.lowerIsBetter ? d < 0 : d > 0;
  return { verdict: good ? "better" : "worse", arrow: arrowOf(d), delta: signed(d), word: good ? (opts.upWord ?? "تحسّن") : "ساء" };
}

/** نسبةٌ أسبوعيّة: الفرقُ بالنقاط، ودون الحدّ «شبه ثابت» بسهمه الرماديّ */
export function judgePoints(now: number, was: number): Judge {
  /* الفرقُ بين الرقمين كما يُكتبان: «15% كان 10%» فرقُها خمسٌ، لا أربعٌ جاءت من 14.6 و10.4 قبل التقريب */
  const d = Math.round(now) - Math.round(was);
  if (d === 0) return { verdict: "flat", arrow: null, delta: "", word: "بلا تغيّر" };
  if (Math.abs(d) < POINTS_NOISE) return { verdict: "flat", arrow: arrowOf(d), delta: signed(d), word: "شبه ثابت" };
  return { verdict: d > 0 ? "better" : "worse", arrow: arrowOf(d), delta: signed(d), word: d > 0 ? "تحسّن" : "ساء" };
}

/** عدٌّ ليومٍ لم ينتهِ بلا ساعةٍ محفوظة: لا «ساء» قبل منتصف الليل */
export function judgeDaySoFar(today: number, ydayFull: number): Judge {
  const d = today - ydayFull;
  if (d > 0) return { verdict: "better", arrow: "up", delta: signed(d), word: "تحسّن" };
  return { verdict: "pending", arrow: null, delta: "", word: "اليوم لم ينتهِ" };
}

const toGoal = (value: number, target: number | null | undefined) =>
  isNum(target) && target > 0 ? Math.max(0, Math.min(100, Math.round((value / target) * 100))) : undefined;

/** ما يكتبه وكيل: حقلٌ قد يغيب كلُّه (`undefined`) لا `null` وحدَها — فالفحصُ بالنوع لا بالمقارنة */
export type ScoreRow = { key: string; label: string; value?: number | null; unit?: "%" | ""; target?: number | null };
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
export type Scorecard = { at: string; rows: ScoreRow[] } | null;

/** أهدافٌ ثابتةٌ للمؤشّرَين الحيَّين — هي نفسُها في بطاقة أداء محلّل المنتج (`wau` · `paid`)، وتُؤخذ منها إن حضرت */
const FALLBACK_TARGET: Record<string, number> = { wau: 120, paid: 15 };
/** صفوفٌ في بطاقة السبت لها نسخةٌ حيّةٌ فوقها — رسمُها مرّتين برقمين مختلفين هو العشوائيّةُ التي اشتكى منها أحمد */
const LIVE_KEYS = new Set(["wau", "paid"]);

export function buildPulseGroups(pulse: AdminPulse | null, now: Scorecard, prev: Scorecard): PulseGroup[] {
  const groups: PulseGroup[] = [];
  const targetOf = (key: string) => {
    const t = now?.rows.find((r) => r.key === key)?.target;
    return isNum(t) ? t : (FALLBACK_TARGET[key] ?? null);
  };

  if (pulse) {
    const s = pulse.signups;
    const err = judgeCount(pulse.errors.h24, pulse.errors.prev24, { lowerIsBetter: true });
    const neu = judgeCount(s.today, s.yday_same);
    const act = judgeDaySoFar(pulse.active.today, pulse.active.yday);
    const today: PulseTile[] = [
      { key: "errors", label: "أعطال التطبيق والخادم في 24 ساعة", value: num(pulse.errors.h24), ...err, base: `كان ${num(pulse.errors.prev24)}`, href: "/admin" },
      { key: "new", label: "أعضاء جدد اليوم", value: num(s.today), ...neu, base: `كان ${num(s.yday_same)}`, href: "/admin" },
      {
        key: "total",
        label: "مجموع الأعضاء",
        value: num(pulse.members.total),
        /* المجموعُ لا ينقص إلّا بحذف حساب: «زاد» وصفٌ لا حكمُ تحسّن، ولونُه أخضر حين يزيد كما طلب أحمد */
        ...(s.today > 0
          ? { verdict: "better" as const, arrow: "up" as const, delta: signed(s.today), word: "زاد" }
          : { verdict: "flat" as const, arrow: null, delta: "", word: "بلا تغيّر" }),
        base: "منذ منتصف الليل",
        counted: false,
        href: "/admin/users",
      },
      { key: "active", label: "نشطون اليوم", value: num(pulse.active.today), ...act, base: `أمس كلّه ${num(pulse.active.yday)}`, href: "/admin" },
    ];
    /* ما ساء يتقدّم مجموعتَه — عينُ أحمد تبدأ من اليمين الأعلى */
    groups.push({ key: "today", title: "اليوم حتى الآن", note: "مقارنةً بأمس حتى الساعة نفسها", tiles: worstFirst(today) });

    const paidWas = Math.max(0, pulse.paid.now - pulse.paid.new_7d + pulse.paid.ended_7d);
    const wauT = targetOf("wau");
    const paidT = targetOf("paid");
    const week: PulseTile[] = [
      {
        key: "wau",
        label: "أعضاء نشطون",
        value: num(pulse.active.d7),
        ...judgeCount(pulse.active.d7, pulse.active.prev7),
        base: `كان ${num(pulse.active.prev7)}`,
        goal: wauT ? `الهدف ${num(wauT)}` : undefined,
        pct: toGoal(pulse.active.d7, wauT),
        href: "/admin",
      },
      {
        key: "paid",
        label: "اشتراكات مدفوعة",
        value: num(pulse.paid.now),
        ...judgeCount(pulse.paid.now, paidWas),
        base: `كان ${num(paidWas)}`,
        goal: paidT ? `الهدف ${num(paidT)}` : undefined,
        pct: toGoal(pulse.paid.now, paidT),
        href: "/admin/subscriptions",
      },
    ];
    groups.push({ key: "week", title: "آخر سبعة أيام مكتملة", note: "حتى أمس، مقارنةً بالسبعة التي قبلها", tiles: worstFirst(week) });
  }

  if (now) {
    /* النسخةُ الحيّةُ تحجب صفَّ السبت حين تُرسم وحدَها: إن لم تُقرأ المقارنةُ بقي صفُّ السبت، فلا يختفي المؤشّرُ كلُّه */
    const rows = now.rows.filter((r) => isNum(r.value) && !(pulse && LIVE_KEYS.has(r.key)));
    const tiles: PulseTile[] = rows.map((r) => {
      const before = prev?.rows.find((p) => p.key === r.key)?.value;
      const was = isNum(before) ? before : null;
      const value = r.value as number;
      const unit = r.unit ?? "";
      const target = isNum(r.target) ? r.target : null;
      const j: Judge =
        was === null
          ? { verdict: "none", arrow: null, delta: "", word: "لا قياس سابق" }
          : unit === "%"
            ? judgePoints(value, was)
            : judgeCount(value, was);
      const reached = target !== null && target > 0 && value >= target;
      return {
        key: r.key,
        label: r.label,
        value: `${num(value)}${unit}`,
        ...j,
        base: was === null ? "" : `كان ${num(was)}${unit}`,
        goal: target === null ? undefined : reached ? "بلغ الهدف" : `الهدف ${num(target)}${unit}`,
        pct: toGoal(value, target),
      };
    });
    if (tiles.length > 0) groups.push({ key: "product", title: "مؤشّرات المنتج الأسبوعيّة", note: "", tiles: worstFirst(tiles) });
  }
  return groups;
}

const RANK: Record<Verdict, number> = { worse: 0, better: 1, flat: 2, pending: 3, none: 4 };
/** ترتيبٌ ثابت: ما ساء، ثمّ ما تحسّن، ثمّ الباقي — وداخل كلٍّ كما كُتب */
export function worstFirst(tiles: PulseTile[]): PulseTile[] {
  return tiles.map((t, i) => ({ t, i })).sort((a, b) => RANK[a.t.verdict] - RANK[b.t.verdict] || a.i - b.i).map((x) => x.t);
}

/** سطرُ الخلاصة فوق المربّعات: كم تحسّن، كم ساء، كم بلا حكم */
export function tally(groups: PulseGroup[]): { better: number; worse: number; rest: number } {
  const all = groups.flatMap((g) => g.tiles).filter((t) => t.counted !== false);
  const better = all.filter((t) => t.verdict === "better").length;
  const worse = all.filter((t) => t.verdict === "worse").length;
  return { better, worse, rest: all.length - better - worse };
}

/* ——— أداءُ الوكلاء (أحمد ٧ ديسمبر: «ابغى مؤشر اداء لكل وكيل: قرارات مطلوبه، تحسينات تمت») ——— */

export type AgentScore = {
  key: string;
  name: string;
  paused: boolean;
  /** بنودٌ تنتظر قرارَ أحمد الآن (`open` وحدَها — العددُ الذي تعرضه غرفةُ القيادة) */
  waiting: number;
  /** وافق عليها ولم تُبنَ بعد */
  approved: number;
  /** بُنيت ورُفعت فعلاً: مهمّةُ بنائها `pushed` — ما أُغلق بلا بناءٍ ليس تحسيناً تمّ */
  done: number;
  done_7d: number;
  done_prev_7d: number;
  rejected: number;
  raised: number;
};
export type AgentScores = { at: string; agents: AgentScore[] };

/** «تحسينات تمّت» تُحكم بإيقاعها: ما رُفع في هذا الأسبوع مقابل ما قبله */
export function judgeAgent(a: AgentScore): Judge {
  return judgeCount(a.done_7d, a.done_prev_7d);
}

/** «3 قرارات تنتظرك» بعددها ومعدودها — جملةُ الشريط الأصفر */
export function decisionsLine(n: number): string {
  if (n <= 0) return "لا قرار ينتظرك الآن";
  if (n === 1) return "قرار واحد ينتظرك";
  if (n === 2) return "قراران ينتظرانك";
  const m = n % 100;
  return m >= 3 && m <= 10 ? `${num(n)} قرارات تنتظرك` : `${num(n)} قراراً ينتظرك`;
}
