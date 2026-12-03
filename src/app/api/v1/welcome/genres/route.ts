import { inferredGenres } from "@/lib/welcomeServer";
import { handle, requireUser, limited, fail, clientOnboard } from "@/lib/v1";
import { ok } from "@/core/contracts/result";

/**
 * 🆕 T740 — `GET /api/v1/welcome/genres` — أنواعُ من في الترحيب كما تُستنتج من مكتبته (أحمد ٣ ديسمبر: أعيدت صفحةُ «ما الذي
 * يعجبك؟» بعد «أين وصلت؟»، «أ»). الصفحةُ تُفتح بعد أن تُكتب المكتبة، فيجد أنواعَ أعماله محدّدةً ويعدّل فقط بدل أن يبدأ من صفر.
 * الحسابُ حسابُ الختم نفسُه (`inferredGenres`) — فما يراه محدّداً هو ما كان سيُحفظ لو تخطّى الصفحة.
 */
export async function GET() {
  return handle<{ genres: number[] }>(
    async () => {
      const auth = await requireUser();
      if (!auth.ok) return auth;
      const slow = limited(`v1:welcome-genres:${auth.user.id}`, 20, 60_000);
      if (slow) return slow;
      /* لمن في الترحيب وحدَه — كقراءة مكتبته في `welcome/library` */
      if ((await clientOnboard()).state === "done") return fail("forbidden");
      return ok({ genres: await inferredGenres() });
    },
    { open: true },
  );
}
