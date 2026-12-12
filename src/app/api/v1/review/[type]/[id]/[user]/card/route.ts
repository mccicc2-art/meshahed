/**
 * 🆕 T953 (أحمد ١٢ ديسمبر بتسجيل: «في مشكلة في تصدير الصور») — **صورةُ الرأي للتطبيق من تحت `/api/`**: التطبيقُ كان يجلبها من
 * `/review/…/card` مباشرةً، وجدارُ Vercel (Bot Protection) يردّ 429 على كلِّ طلبٍ ليس من متصفّحٍ في صفحات الموقع (D-1375) — فالتنزيلُ
 * الأصليُّ يفشل و«تعذّر إنشاء البطاقة». المعالجُ نفسُه حرفاً؛ المسارُ وحدَه تحت `/api/` حيث يمرّ التطبيقُ كبقيّة طلباته.
 * 🆕 T954 (مراجعةُ الوكيل) — هذا المسارُ للتصدير وحدَه فيُجبَر `format=post` (خاصٌّ بلا تخزين): معاينةُ الرابط بلا `format` عامّةٌ
 * بتخزين الحافّة، وطلبُها هنا من صاحب حسابٍ خاصٍّ مسجَّلٍ قد يُبقي بطاقتَه عامّةً في الحافّة.
 */
import { NextRequest } from "next/server";
import { isReviewShareFormat } from "@/lib/reviewPost";
import { GET as card } from "../../../../../../../review/[type]/[id]/[user]/card/route";

export const runtime = "nodejs";

export function GET(req: NextRequest, ctx: { params: Promise<{ type: string; id: string; user: string }> }) {
  const url = req.nextUrl.clone();
  /* 🆕 T976 — مقاساتُ المعاينة الأربعة تمرّ كما طُلبت، وما سواها `post` (نسخُ التطبيق السابقة) — لا معاينةُ رابطٍ عامّةٌ من هنا أبداً */
  const f = url.searchParams.get("format");
  if (!isReviewShareFormat(f)) url.searchParams.set("format", "post");
  return card(new NextRequest(url, req), ctx);
}
