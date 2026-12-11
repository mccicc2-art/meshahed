import type { NextRequest } from "next/server";
import { handle, limited, requireUser, positiveInt, fail } from "@/lib/v1";
import { ok } from "@/core/contracts/result";
import { GET as shareImage } from "@/app/api/share/route";

/* صورةُ البطاقة تُرسم بـ`ImageResponse` وتقرأ خطوطَها من القرص — كمسارها الأصل */
export const runtime = "nodejs";

/**
 * 🆕 T782 — `GET /api/v1/me/episode-card/image?id=` — صورةُ «رأيي في … حلقة حلقة» للتطبيق. **الراسمُ راسمُ الويب نفسُه**
 * (`/api/share?kind=episodes`) — بابُه للتطبيق لا نسخةٌ منه، كـ`/me/history-card/image`. بلا حلقةٍ مقيّمة ⇒ `409` (🆕 T923 — كانت ثلاثاً).
 * 🆕 T792 — `?src=imdb`: بطاقةُ تقييم IMDb لكلِّ حلقة — `409` إن لم يُرسم رقمٌ واحد، و`503` إن غاب موسمٌ عن OMDb (حصّة · مهلة).
 */
export async function GET(req: NextRequest) {
  const id = positiveInt(req.nextUrl.searchParams.get("id") ?? "");
  const gate = await handle(async () => {
    const auth = await requireUser();
    if (!auth.ok) return auth;
    if (!id) return fail("invalid_input");
    const lim = limited(`v1:episode-image:${auth.user.id}`, 8, 60_000);
    if (lim) return lim;
    return ok({ done: true });
  });
  if (!gate.ok) return gate;
  const target = new URL("/api/share", req.url);
  target.searchParams.set("kind", "episodes");
  target.searchParams.set("id", String(id));
  /* 🆕 T792 — `?src=imdb`: بطاقةُ تقييم IMDb لكلِّ حلقة؛ وما سواه بطاقةُ تقييمي كما كانت */
  if (req.nextUrl.searchParams.get("src") === "imdb") target.searchParams.set("src", "imdb");
  return shareImage(new Request(target));
}
