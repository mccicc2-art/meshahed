import { bodyRoute } from "@/lib/v1body";
import { sendListShare } from "@/lib/actions";
import type { ShareFriendBody } from "@/core/contracts/library";
import { recipientsOf, type MsgShareResult } from "@/core/contracts/messages";

/**
 * `POST /api/v1/lists/share-friend` — القائمةُ إلى صديق (Phase 11-G · G6؛ `FriendPicker` في `ShareListSheet`).
 * الفعلُ نفسُه: متابعةٌ متبادلة (تحرسها القاعدة)، القائمةُ معلنةٌ وإلّا رمى، الملاحظةُ ٢٨٠ حرفاً. لا وسمَ يُبطَل
 * عند المرسِل — المشاركةُ تظهر في صندوق المتلقّي.
 */
export const POST = bodyRoute<ShareFriendBody, MsgShareResult>(
  async (b) => {
    /* 🆕 T-MULTI — حتّى عشرة أصدقاء في طلبٍ واحد، والصديقُ الواحدُ كما كان */
    const ids = recipientsOf(b as Record<string, unknown>, "recipientId", "recipientIds");
    if (!ids) throw new Error("invalid_input");
    const sent: string[] = [];
    const failed: string[] = [];
    let firstError: unknown = null;
    for (const to of ids) {
      try {
        await sendListShare({ recipientId: to, listId: String(b.listId ?? ""), note: b.note ?? null });
        sent.push(to);
      } catch (e) {
        failed.push(to);
        firstError ??= e;
      }
    }
    if (!sent.length) throw firstError;
    return { done: true, sent, failed };
  },
  () => [],
);
