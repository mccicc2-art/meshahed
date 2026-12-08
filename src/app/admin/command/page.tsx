import { notFound } from "next/navigation";
import { getAmAdmin } from "@/lib/data";
import { getAdminNavCounts } from "@/lib/admin";
import { getLiveInbox } from "@/lib/adminLive";
import { getCommandBoard, getReleaseQueue } from "@/lib/command";
import { canDecideNow } from "./parts";
import { InboxView } from "./view";

/**
 * ====== صندوقُ القرارات (المهمّة ٨٤٣ — كان «غرفة القيادة»، مهمّة ٥٩٣) ======
 *
 * 🎯 **سؤالان**: «ماذا ينتظر كلمتي؟» و«أين وصل ما قلتُه؟» — والجوابُ في `view.tsx`.
 *
 * 🔑 **خمسُ قراءاتٍ معاً، ثلاثٌ منها يشاركها الغلاف** (`cache()`): لوحةُ الوكلاء وطابورُ الرفع من المعاينة، والمشاكلُ الحيّة
 * (أعطالُ الإنتاج وتوصياتُه وسجلُّ التوجيهات)، وعدّاداتُ «الناس». الصفحةُ تنتظرها كلَّها — رأسُها يكتب عددَ بطاقاتها.
 * ⚖️ **والسجلُّ في مشروع المعاينة لا الإنتاج** (قرار «١أ»): تعطّلُه يُكتب سطراً، والمشاكلُ الحيّة وبطاقاتُ «الناس» تبقى.
 */
export const dynamic = "force-dynamic";

export default async function InboxPage({ searchParams }: { searchParams: Promise<{ err?: string; ok?: string }> }) {
  const admin = await getAmAdmin();
  if (!admin) notFound();
  const sp = await searchParams;
  const [board, queue, live, counts, canDecide] = await Promise.all([getCommandBoard(), getReleaseQueue(), getLiveInbox(), getAdminNavCounts(), canDecideNow()]);
  /* شكلٌ ناقصٌ من المعاينة يُعامل غياباً — كما في الغلاف */
  const okBoard = board && Array.isArray(board.items_open) && Array.isArray(board.agents) ? board : null;

  return <InboxView board={okBoard} queue={queue} live={live} counts={counts} canDecide={canDecide} sp={sp} />;
}
