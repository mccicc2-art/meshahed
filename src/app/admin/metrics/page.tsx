import { notFound, redirect } from "next/navigation";
import { getAmAdmin } from "@/lib/data";

/**
 * ٨٢٩ — «الأهداف» دُمجت في «المؤشّرات» (مراجعةُ الأقسام، أحمد ٧ ديسمبر): بطاقتُها هي مربّعاتُ المنتج هناك بأهدافها وحكمها،
 * و«ماذا فعل القادم الجديد» انتقل معها. العنوانُ يبقى تحويلاً كي لا ينكسر رابطٌ محفوظ، بحارسه كما في كلِّ صفحة (D-011).
 */
export default async function AdminMetricsPage() {
  if (!(await getAmAdmin())) notFound();
  redirect("/admin/home");
}
