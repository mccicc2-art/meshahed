import { notFound } from "next/navigation";
import { getAmAdmin } from "@/lib/data";
import { isAdminTabKey } from "@/core/adminNav";

export const dynamic = "force-dynamic";

/**
 * 🆕 **صفحةُ التبويب وأقسامُه مطويّةٌ كلُّها** (المهمّة ٨٢٩ — «الطريقة ١»). لا محتوى لها: العناوينُ وسطورُ حالها يرسمها
 * الغلاف (`AdminSections`)، وهذه العنوانُ الذي يعود إليه طيُّ القسم المفتوح، وما يفتحه تبويبا «الناس» و«الأدوات».
 * الحارسُ هنا كما في كلِّ صفحة: غلافُ Next لا يحمي وحدَه (D-011).
 */
export default async function AdminTabPage({ params }: { params: Promise<{ key: string }> }) {
  const admin = await getAmAdmin();
  if (!admin) notFound();
  const { key } = await params;
  if (!isAdminTabKey(key)) notFound();
  return null;
}
