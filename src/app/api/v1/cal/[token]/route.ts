import type { NextRequest } from "next/server";
import { limited } from "@/lib/v1";
import { airPlans } from "@/lib/airSchedule";
import { FEED_TOKEN, calendarFeedSource } from "@/lib/calendarFeed";
import { CAL_EXPECTED, MONTHS_AHEAD, calendarEntries, monthEnd, monthOf, monthShift, todayIn } from "@/core/calendar";
import { asTimeZone } from "@/core/zone";
import { buildCalendarFeed } from "@/core/calendarFeed";

/**
 * 🆕 T621 (س٧٢ «أ») — `GET /api/v1/cal/<token>.ics` — **ملفُّ التقويم الذي يشترك فيه تقويمُ الجهاز**.
 *
 * بلا جلسة (تطبيقُ التقويم لا يحمل هويّة): الرمزُ في الرابط هو الهويّة. **ورمزٌ سليمُ الشكل مجهولٌ أو مُبدَّل ⇒ تقويمٌ فارغٌ لا ٤٠٤**
 * (مراجعةُ آيفون): تقويمُ آبل يُبقي آخرَ أحداثه على رابطٍ يرفضه، فبعد «أعد تعيين الرابط» يبقى تقويمٌ قديمٌ متجمّد بجانب الجديد —
 * والفارغُ يفرّغه، ولا يكشف شيئاً (لا فرقَ بين رمزٍ لم يوجد ورمزٍ أُبدل). المواعيدُ مواعيدُ
 * التقويم داخل Loopz حرفاً (`calendarEntries` + `airPlans`) من اليوم إلى آخر المدى (`MONTHS_AHEAD`) — كلُّ الشهور للجميع
 * (T540). `private` لا CDN: رابطٌ أُبدل رمزُه لا يبقى يُخدم من نسخةٍ مخبّأة.
 */
/* رموزٌ مجهولةٌ لكلِّ عنوانٍ في الساعة — نافذةٌ ثابتة في ذاكرة النسخة (كـ`limited`)؛ الصحيحُ لا يُعدّ هنا */
const MISS_MAX = 60;
const misses = new Map<string, { n: number; at: number }>();
function missesOver(ip: string): boolean {
  const m = misses.get(ip);
  return !!m && Date.now() - m.at < 60 * 60_000 && m.n >= MISS_MAX;
}
function missed(ip: string) {
  const now = Date.now();
  const m = misses.get(ip);
  if (!m || now - m.at >= 60 * 60_000) misses.set(ip, { n: 1, at: now });
  else m.n += 1;
  if (misses.size > 5000) misses.clear();
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ token: string }> }) {
  const raw = (await ctx.params).token.replace(/\.ics$/i, "").toLowerCase();
  if (!FEED_TOKEN.test(raw)) return new Response("Not found", { status: 404 });
  /* حدّان: للرمز (تقويمٌ يجدّد كلَّ ساعاتٍ لا يبلغه)، وللعنوان **على الرموز المجهولة وحدها** — خوادمُ Google وiCloud تجلب
     اشتراكاتِ الجميع من عناوينَ قليلةٍ مشتركة، فحدٌّ يعدّ كلَّ طلبٍ منها يُسقط الصحيحَ مع كثرة المشتركين (مراجعةُ آيفون) */
  const ip = req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "anon";
  if (missesOver(ip) || limited(`cal:${raw}`, 30, 60 * 60_000)) {
    return new Response("Too many requests", { status: 429, headers: { "Retry-After": "3600" } });
  }

  let src: Awaited<ReturnType<typeof calendarFeedSource>>;
  try {
    src = await calendarFeedSource(raw);
  } catch {
    /* خطأُ القاعدة ليس رمزاً مجهولاً: ٥٠٣ يُبقي نسخةَ التقويم الأخيرة، وتقويمٌ فارغٌ كان سيمحو مواعيدَ المشتركين حتى الجلب التالي */
    return new Response("Unavailable", { status: 503, headers: { "Retry-After": "600", "Cache-Control": "no-store" } });
  }
  if (!src) missed(ip);
  const en = req.nextUrl.searchParams.get("l") === "en";
  const tz = asTimeZone(src?.tz ?? null);
  const today = todayIn(tz);
  const until = monthEnd(monthShift(monthOf(today), MONTHS_AHEAD));
  const plans = src ? await airPlans(src.follows, { today, until }).catch(() => undefined) : undefined;
  const entries = src ? calendarEntries(src.follows, { today, until, plans }) : [];

  const body = buildCalendarFeed(entries, {
    name: "Loopz",
    expectedLabel: CAL_EXPECTED[en ? "en" : "ar"],
    origin: req.nextUrl.origin,
    stamp: new Date(),
    timeZone: tz,
  });
  return new Response(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="loopz.ics"',
      "Cache-Control": "private, max-age=3600",
    },
  });
}
