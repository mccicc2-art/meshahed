import { handle, limited, requireUser } from "@/lib/v1";
import { ok } from "@/core/contracts/result";
import { getLocale } from "@/lib/locale";
import { getDiaryPage, getDiaryYears } from "@/lib/diaryCore";
import type { DiaryPayload, DiaryYearsPayload } from "@/core/diary";

/**
 * `GET /api/v1/me/diary?before=&year=&order=` — «يوميات» (🆕 T936): سجلُّ المشاهدة صفحةً بعد صفحة، وكلُّ مشاهدةٍ معها رأيُ صاحبها
 * (التقييم · الشعور · المراجعة · القلب · الإعادة). `before` هو `next` الصفحةِ السابقة كما جاء.
 */
export async function GET(req: Request) {
  return handle<DiaryPayload | DiaryYearsPayload>(async () => {
    const auth = await requireUser();
    if (!auth.ok) return auth;
    const lim = limited(`v1:diary:${auth.user.id}`, 60, 60_000);
    if (lim) return lim;
    const sp = new URL(req.url).searchParams;
    /* 🆕 T975 — `?years=1`: السنواتُ وحدَها، حين تُفتح ورقةُ التصفية */
    if (sp.get("years") === "1") return ok({ years: await getDiaryYears() });
    /* 🆕 T975 — `year` سنةٌ واحدة (١٩٠٠–٢١٠٠، وما سواها يُهمل) و`order=asc` للأقدم أوّلاً — فلترُ «يوميات» */
    const y = Number(sp.get("year"));
    const year = Number.isInteger(y) && y >= 1900 && y <= 2100 ? y : null;
    return ok(await getDiaryPage(await getLocale(), sp.get("before"), { year, asc: sp.get("order") === "asc" }));
  });
}
