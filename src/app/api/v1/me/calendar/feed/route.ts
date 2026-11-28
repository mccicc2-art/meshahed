import type { NextRequest } from "next/server";
import { fail, handle, limited, requireUser } from "@/lib/v1";
import { ok } from "@/core/contracts/result";
import { getLocale } from "@/lib/locale";
import { calendarFeedToken, feedUrls } from "@/lib/calendarFeed";
import type { CalendarFeedPayload } from "@/core/contracts/calendar";

/**
 * 🆕 T621 (س٧٢ «أ») — **رابطُ اشتراك التقويم للعضو الداخل**.
 * `GET` يعيده (ويُنشئه عند أوّل طلب)، و`POST {rotate: true}` يبدّله: الرابطُ القديمُ يموت فوراً في كلِّ تقويمٍ اشترك به —
 * «أعد تعيين الرابط» لمن شاركه خطأً. لغةُ الأحداث (كلمةُ «متوقّعة») لغةُ القارئ ساعةَ أخذ الرابط.
 */
async function respond(req: NextRequest, rotate: boolean) {
  return handle<CalendarFeedPayload>(
    async () => {
      const auth = await requireUser();
      if (!auth.ok) return auth;
      const lim = limited(`v1:calfeed:${auth.user.id}`, rotate ? 5 : 30, 60_000);
      if (lim) return lim;
      const token = await calendarFeedToken(rotate);
      if (!token) return fail("upstream");
      const locale = await getLocale();
      return ok(feedUrls(req.nextUrl.origin, token, locale === "en" ? "en" : "ar"));
    },
    { cacheControl: "private, no-store" },
  );
}

export async function GET(req: NextRequest) {
  return respond(req, false);
}

export async function POST(req: NextRequest) {
  let rotate = false;
  try {
    rotate = ((await req.json()) as { rotate?: unknown } | null)?.rotate === true;
  } catch {
    /* جسمٌ فارغ = طلبُ الرابط نفسِه */
  }
  return respond(req, rotate);
}
