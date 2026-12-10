import "server-only";

import { getAmAdmin } from "@/lib/data";
import { getAdminFeedback, adminFeedbackDone } from "@/lib/feedback";
import { createClient } from "@/lib/supabase/server";
import { notifyReportThanks } from "@/lib/push";
import { THANKS_DAYS, thanksLastDay } from "@/core/reportThanks";

/**
 * 🆕 T903 — **«شكراً، حللنا المشكلة» + ٧ أيام Plus** لمن أرسل مشكلةً صحيحة (١٠ ديسمبر: «اذا جات شكوى وكانت صحيحه وحليناها نرسل
 * تنبيه للشخص بشكر … واهداءه ٧ ايام بلس»). خطوةٌ أولى بيد المدير؛ النظامُ الأعمقُ للشكاوى يأتي لاحقاً.
 *
 * 🔑 **صاحبُ الملاحظة يُقرأ من الصفّ لا من النموذج**، والمغلقةُ تُرفض: ملاحظةٌ أُغلقت لا تُهدى ثانية. والمنحُ بـ`admin_grant_plus`
 *    (حارسُه `am_admin()` وسجلُّه) — فلا إشعارَ يخرج إن رفضت القاعدة.
 * ⚖️ **المشتركُ أصلاً لا يُهدى من هنا**: سبعةٌ من اليوم تُبلع في اشتراكه فيصله شكرٌ بهديّةٍ لا يراها — يُمنح بيومٍ يُختار من صفحته.
 */
export async function thankReporter(feedbackId: string): Promise<{ devices: number; lastDay: string }> {
  if (!(await getAmAdmin())) throw new Error("not_admin");
  const row = (await getAdminFeedback("bug")).find((r) => r.id === feedbackId);
  if (!row || row.doneAt || row.kind !== "bug" || !row.author) throw new Error("feedback_closed");

  const supabase = await createClient();
  const { data: found, error: readError } = await supabase.rpc("admin_users_search", { p_q: row.author, lim: 1 });
  if (readError) throw new Error(readError.message);
  const member = ((found ?? []) as { id: string; plan: string | null }[]).find((u) => u.id === row.author);
  if (!member) throw new Error("no_such_user");
  if ((member.plan ?? "free") !== "free") throw new Error("already_plus");
  const { lastDay, until } = thanksLastDay(Date.now());

  /* الإغلاقُ أوّلاً: الضغطةُ التاليةُ تجدها مغلقة. ⚠️ ضغطتان في اللحظة نفسِها قد تكتبان منحتين بالنهاية نفسِها (لا أيامَ زائدة، والإشعارُ
     واحدٌ بمفتاحه) — المنعُ التامّ دالّةٌ في القاعدة، مع نظام الشكاوى القادم */
  await adminFeedbackDone(feedbackId, true);
  const { error } = await supabase.rpc("admin_grant_plus", { p_user: row.author, p_until: until, p_reason: `شكر على بلاغ حُلّ (${THANKS_DAYS} أيام)` });
  if (error) {
    await adminFeedbackDone(feedbackId, false).catch(() => {});
    throw new Error(error.message);
  }
  const devices = await notifyReportThanks({ to: row.author, feedbackId, until });
  return { devices, lastDay };
}
