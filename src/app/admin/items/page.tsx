import { notFound, redirect } from "next/navigation";
import { getAmAdmin } from "@/lib/data";

/**
 * ٨٤٣ — «البنود» دُمجت في «صندوق القرارات» (أحمد ٨ ديسمبر: «ليه في أكثر من مكان اتخاذ قرار؟»): ما ينتظر قراراً بطاقاتٌ في
 * «المطلوب منك»، وما قُرِّر (موافَقٌ عليه · في الطابور · مؤجَّل) تحت «ما وجّهت به». العنوانُ يبقى تحويلاً كي لا ينكسر رابطٌ
 * محفوظ، بحارسه كما في كلِّ صفحة (D-011).
 */
export default async function CommandItemsPage() {
  if (!(await getAmAdmin())) notFound();
  redirect("/admin/command");
}
