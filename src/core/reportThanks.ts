/** 🆕 T903 — هديّةُ البلاغ الذي حُلّ: كم يوماً، ومتى تنتهي */
export const THANKS_DAYS = 7;

const DAY = 86_400_000;
const RIYADH = 3 * 3_600_000;

/**
 * آخرُ يومٍ في الهديّة ولحظةُ نهايتها: منتصفُ ليلِه بتوقيت الرياض (كمنحة الإدارة، `adminGrantPlus`). فاليومُ الذي أُهدي فيه
 * زيادةٌ على السبعة لا ينقص منها.
 */
export function thanksLastDay(nowMs: number): { lastDay: string; until: string } {
  const lastDay = new Date(nowMs + RIYADH + THANKS_DAYS * DAY).toISOString().slice(0, 10);
  const until = new Date(Date.parse(`${lastDay}T00:00:00+03:00`) + DAY).toISOString();
  return { lastDay, until };
}

/**
 * 🆕 T921 — **إشعارُ «نفّذناه» لكلِّ ملاحظة** (أحمد ١١ ديسمبر: «اقفل طلب مع ضغط ان سوينا طلبه وارسل له تنبيه شكر و اضيف ٧ ايام
 * بلس هدية او لا»، ثمّ «٥أ .. ٦ب»): المشكلةُ والاقتراحُ معاً، والهديّةُ اختياريّة، والمشتركُ في Plus تُمدَّد مدّتُه سبعةَ أيام.
 * ستُّ صيغٍ بلغتين — في هذا الملفّ لا في `i18n.ts` (القاموسُ محجوزٌ لمهمّةٍ أخرى ساعةَ كُتبت). صيغةُ «مشكلةٌ بهديّةٍ لمجّانيّ» هي
 * نصُّ T903 نفسُه (`reportThanksPush*`) حرفاً، فلا يتغيّر ما يصل من الصيغة القديمة.
 * `day` آخرُ يومٍ في الهديّة بلغة الجهاز، ويُتجاهَل حين لا هديّة.
 */
export type ThanksKind = "bug" | "idea";
export type ThanksGift = "none" | "new" | "extend";

export function thanksText(lang: string, kind: ThanksKind, gift: ThanksGift, day: string): { title: string; body: string } {
  const en = lang === "en";
  if (kind === "bug") {
    const title = en ? "Thank you for writing to Loopz" : "شكراً لتواصلك مع Loopz";
    const tail = en ? " Close and reopen the app twice to get the fix." : " أغلق التطبيق وافتحه مرتين ليصلك الإصلاح.";
    const head =
      gift === "new"
        ? en ? `We fixed the problem you reported, and gave you 7 days of Loopz Plus, until ${day}.` : `حللنا المشكلة التي أرسلتها، وأهديناك 7 أيام من Loopz Plus حتى ${day}.`
        : gift === "extend"
          ? en ? `We fixed the problem you reported, and extended your Loopz Plus by 7 days, until ${day}.` : `حللنا المشكلة التي أرسلتها، ومدّدنا اشتراكك في Loopz Plus 7 أيام حتى ${day}.`
          : en ? "We fixed the problem you reported." : "حللنا المشكلة التي أرسلتها.";
    return { title, body: head + tail };
  }
  const title = en ? "Thanks for your suggestion" : "شكراً لاقتراحك";
  const tail = en ? " Reopen the app to see it." : " أعد فتح التطبيق لتراه.";
  const head =
    gift === "new"
      ? en ? `We built your idea, and gave you 7 days of Loopz Plus, until ${day}.` : `نفّذنا اقتراحك، وأهديناك 7 أيام من Loopz Plus حتى ${day}.`
      : gift === "extend"
        ? en ? `We built your idea, and extended your Loopz Plus by 7 days, until ${day}.` : `نفّذنا اقتراحك، ومدّدنا اشتراكك في Loopz Plus 7 أيام حتى ${day}.`
        : en ? "We built your idea, and it's now in Loopz." : "نفّذنا اقتراحك، وصار متاحاً في Loopz.";
  return { title, body: head + tail };
}

/** آخرُ يومٍ في الهديّة (المنحةُ تنتهي عند منتصف ليلٍ بتوقيت الرياض، فاليومُ المكتوب هو الذي قبله) بلغة النصّ */
export function thanksDay(untilIso: string, lang: string): string {
  const last = new Date(new Date(untilIso).getTime() - 1);
  return new Intl.DateTimeFormat(lang === "en" ? "en-GB" : "ar-SA-u-ca-gregory-nu-latn", { day: "numeric", month: "long", timeZone: "Asia/Riyadh" }).format(last);
}

/** نهايةُ الهديّة لو أُرسلت الآن — للمعاينة في الإدارة؛ الحكمُ الفعليُّ في `admin_feedback_thank` (الهجرة ٣٢٤) بالحساب نفسِه */
export function giftUntilPreview(nowMs: number, plusUntil: string | null): { until: string; gift: Exclude<ThanksGift, "none"> } {
  const p = plusUntil ? Date.parse(plusUntil) : NaN;
  if (Number.isFinite(p) && p > nowMs) return { until: new Date(p + THANKS_DAYS * DAY).toISOString(), gift: "extend" };
  return { until: thanksLastDay(nowMs).until, gift: "new" };
}
