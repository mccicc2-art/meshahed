import { handle, limited, requireUser } from "@/lib/v1";
import { ok } from "@/core/contracts/result";
import { getLocale } from "@/lib/locale";
import { getDiaryPage } from "@/lib/diaryCore";
import type { DiaryPayload } from "@/core/diary";

/**
 * `GET /api/v1/me/diary?before=` — «يوميات» (🆕 T936): سجلُّ المشاهدة صفحةً بعد صفحة، وكلُّ مشاهدةٍ معها رأيُ صاحبها
 * (التقييم · الشعور · المراجعة · القلب · الإعادة). `before` هو `next` الصفحةِ السابقة كما جاء.
 */
export async function GET(req: Request) {
  return handle<DiaryPayload>(async () => {
    const auth = await requireUser();
    if (!auth.ok) return auth;
    const lim = limited(`v1:diary:${auth.user.id}`, 60, 60_000);
    if (lim) return lim;
    const before = new URL(req.url).searchParams.get("before");
    return ok(await getDiaryPage(await getLocale(), before));
  });
}
