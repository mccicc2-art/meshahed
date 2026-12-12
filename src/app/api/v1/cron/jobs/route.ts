import { NextResponse } from "next/server";
import { cronAllowed } from "@/lib/cronAuth";
import { runEpisodePush, runRateQueuePush } from "@/lib/push";
import { runPlanEndNotices } from "@/lib/billing";
import { refreshNewsFromCron } from "@/lib/loopzNews";
import { refreshLoopzCalendar } from "@/lib/loopzCalendar";
import { refreshElcinema } from "@/lib/elcinemaDaily";
import { runArtNotices } from "@/lib/artReview";

/**
 * `GET /api/v1/cron/jobs` — **المهامُّ الخلفيّة مرّةً كلَّ عشر دقائق بجدولة Vercel** (T794، قرارُ أحمد ٥ ديسمبر «٣أ»، `vercel.json`).
 *
 * كانت تجري في `after()` من `me/badges` (إشعارُ الحلقات · طلبُ التقييم · نهايةُ الاشتراك) ومن `me/home` (الأخبار · تقويمُ لوبز ·
 * السينما.كوم): بعد كلِّ إصدارٍ تشغّلها كلُّ نسخةٍ جديدةٍ معاً فتتسابق على مفاتيح الحجز (١٤٨ خطأَ تكرارٍ في `push_sent` و٢١ في
 * `elcinema_runs` في ساعتين — تشخيصُ ٥ ديسمبر §6.4)، وفي الهدوء لا تجري حتى يفتح أحدٌ التطبيق. **كلُّ مهمّةٍ تبقى بحجزها في القاعدة**
 * (نافذتُها ومفتاحُها) — الجدولةُ تقرّر متى تُسأل، لا ماذا تفعل.
 *
 * ⚖️ تحت `/api/v1`: جدارُ Vercel لا يمرّر غيرَ المتصفّحات إلّا هنا. وكلُّ مهمّةٍ معزولة: سقوطُ واحدةٍ لا يوقف الباقي.
 */
/* المهامُّ تجري معاً، وأطولُها بناءُ التقويم (٩٠ ث) — ومهلةٌ تنتهي تقطع الجميع، فالسقفُ واسع */
export const maxDuration = 300;
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!cronAllowed(req.headers.get("authorization"), process.env.CRON_SECRET))
    return NextResponse.json({ error: "forbidden" }, { status: 401 });
  const now = Date.now();
  const jobs: Record<string, () => Promise<unknown>> = {
    episodes: () => runEpisodePush(now, { cron: true }),
    rateQueue: () => runRateQueuePush(now, { cron: true }),
    planEnd: () => runPlanEndNotices(now),
    news: () => refreshNewsFromCron(),
    calendar: () => refreshLoopzCalendar(),
    elcinema: () => refreshElcinema(),
    /* 🆕 المهمّة ٩٩٣ — إعلامُ من رُفض غلافُه المرفوع (يبقى عنده وحده) */
    artNotices: () => runArtNotices(),
  };
  const names = Object.keys(jobs);
  const settled = await Promise.allSettled(names.map((n) => jobs[n]()));
  const result = Object.fromEntries(names.map((n, i) => [n, settled[i].status === "fulfilled" ? "ok" : "failed"]));
  return NextResponse.json({ ok: true, result }, { headers: { "Cache-Control": "no-store" } });
}
