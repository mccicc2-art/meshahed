import type { NextRequest } from "next/server";
import { sendShare } from "@/lib/actions";
import { fail, handle, requireUser } from "@/lib/v1";
import { ok } from "@/core/contracts/result";
import { parseMsgShareBody, type MsgShareResult } from "@/core/contracts/messages";

/**
 * `POST /api/v1/me/messages/share` — «أرسِله لـ…» وورقةُ «ابدأ محادثة» في التطبيق (Phase 11-M · M5): عملٌ إلى صديق
 * (`sendShare` نفسُه — القاعدةُ تشترط المتابعةَ المتبادلة، والحدُّ ٢٠ في الدقيقة، ولا إرسالَ إلى نفسك). الصندوقُ يُبطَل عند المرسِل
 * فتظهر المحادثةُ (أو المشاركةُ في خيطها) حين يُفتح. 🆕 T-MULTI: `recipient_ids` حتّى عشرة أصدقاء في طلبٍ واحد.
 */
export async function POST(req: NextRequest) {
  return handle(async () => {
    const auth = await requireUser();
    if (!auth.ok) return auth;
    const b = parseMsgShareBody(await req.json().catch(() => null));
    if (!b) return fail("invalid_input");
    /* 🆕 T-MULTI — صديقٌ بعد صديق بالفعل نفسِه (كلُّ واحدٍ يُحسب على حدّ «المشاركة» ويمرّ بشرط المتابعة المتبادلة)؛ فشلُ واحدٍ لا يوقف
       الباقين، ويُقال للتطبيق من وصلهم. فشلُ الجميع خطأٌ كما كان */
    const sent: string[] = [];
    const failed: string[] = [];
    let firstError: unknown = null;
    for (const to of b.recipient_ids ?? [b.recipient_id]) {
      try {
        await sendShare({ recipientId: to, tmdbId: b.tmdb_id, mediaType: b.media_type, title: b.title, posterPath: b.poster_path, note: b.note });
        sent.push(to);
      } catch (e) {
        failed.push(to);
        firstError ??= e;
      }
    }
    if (!sent.length) throw firstError;
    return ok({ done: true as const, sent, failed } satisfies MsgShareResult, ["me:messages"]);
  });
}
