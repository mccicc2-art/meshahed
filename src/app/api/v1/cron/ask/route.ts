import { NextResponse } from "next/server";
import { cronAllowed } from "@/lib/cronAuth";
import { runLinkAskPush } from "@/lib/push";

/**
 * `GET /api/v1/cron/ask` — **سؤالُ «شاهدتها؟» كلَّ دقيقة** (T794؛ أحمد ٦ ديسمبر: «هذا يمسّ العضو… المفروض ما يتأخّر»).
 * يلتقط سؤالَ Stremio وNuvio لحظةَ ينضج؛ وسؤالُ سيرفر البيت وKodi يُرسل من حدثه نفسِه فوراً (`homeServer.ts`). الاستعلامُ واحدٌ
 * صغير (الأسئلةُ المنتظرةُ في آخر يوم)، ومفتاحُ كلِّ سؤالٍ في `push_sent` يمنع الرنّتين.
 */
export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!cronAllowed(req.headers.get("authorization"), process.env.CRON_SECRET))
    return NextResponse.json({ error: "forbidden" }, { status: 401 });
  const r = await runLinkAskPush(Date.now(), { cron: true }).catch(() => null);
  return NextResponse.json({ ok: r != null, sent: r?.sent ?? 0 }, { headers: { "Cache-Control": "no-store" } });
}
