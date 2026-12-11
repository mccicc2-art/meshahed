import "server-only";

import { getAmAdmin } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { notifyFeedbackThanks } from "@/lib/push";
import type { ThanksGift } from "@/core/reportThanks";

/**
 * 🆕 T921 — **«نفّذناه — أرسل الشكر»** (أحمد ١١ ديسمبر: «اقفل طلب مع ضغط ان سوينا طلبه وارسل له تنبيه شكر و اضيف ٧ ايام بلس
 * هدية او لا»، ثمّ «٥أ .. ٦ب»). يخلف `thankReporter` (T903) الذي كان للمشكلة وحدَها وبهديّةٍ إجباريّةٍ ويرفض المشترك.
 *
 * 🔑 **الإغلاقُ والهديّةُ خطوةٌ واحدةٌ في القاعدة** (`admin_feedback_thank`، الهجرة ٣٢٤): الصفُّ يُقفل، والمغلقةُ تُرفض، فضغطتان
 *    معاً لا تمنحان مرّتين — كان الإغلاقُ والمنحُ نداءين من هنا يتراجع أوّلُهما إن فشل الثاني.
 * ⚖️ **المشتركُ في Plus تُمدَّد مدّتُه سبعةَ أيام** («٦ب»)، والشريكُ (Gold) لا هديّةَ له — القاعدةُ ترفض، وواجهةُ الإدارة تعطّل المربّع.
 * الإشعارُ بعد الالتزام وحده: لا شكرَ يصل عن ملاحظةٍ لم تُغلق.
 */
export async function thankFeedback(feedbackId: string, gift: boolean): Promise<{ devices: number; gift: ThanksGift }> {
  if (!(await getAmAdmin())) throw new Error("not_admin");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_feedback_thank", { p_id: feedbackId, p_gift: gift });
  if (error) throw new Error(error.message);
  const r = (data ?? {}) as { author?: string; kind?: string; until?: string | null; extended?: boolean };
  if (!r.author) throw new Error("no_author");
  const kind = r.kind === "idea" ? "idea" : "bug";
  const given: ThanksGift = r.until ? (r.extended ? "extend" : "new") : "none";
  const devices = await notifyFeedbackThanks({ to: r.author, feedbackId, kind, gift: given, until: r.until ?? null });
  return { devices, gift: given };
}
