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
