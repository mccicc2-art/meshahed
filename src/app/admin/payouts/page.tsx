import { notFound, redirect } from "next/navigation";
import { getAmAdmin } from "@/lib/data";

/**
 * ٨٢٩ — «طلبات التحويل» صارت جزءاً من قسم «الشركاء والتوثيق». العنوانُ يبقى تحويلاً كي لا ينكسر رابطٌ محفوظ ولا `revalidatePath` قديم.
 * والحارسُ هنا كما في كلِّ صفحة (D-011): غيرُ المدير يرى ٤٠٤ لا تحويلاً يكشف أنّ للإدارة قسماً بهذا الاسم.
 */
export default async function Moved() {
  if (!(await getAmAdmin())) notFound();
  redirect("/admin/partners#payouts");
}
