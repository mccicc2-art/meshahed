import { after, type NextRequest } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import { handle, limited, fail } from "@/lib/v1";
import { getUserId } from "@/lib/data";
import { ok } from "@/core/contracts/result";
import { APP_UA_TAG } from "@/core/platform";
import { isScreen } from "@/core/screens";

/**
 * ====== `POST /api/v1/screen` — نبضةُ فتح صفحةٍ في الموقع (المهمّة ٨٥٠) ======
 *
 * الجسمُ `{ screen }` من قائمةٍ مغلقة (`core/screens.ts`) — لا شيءَ غيرُه يُقبل. الكتابةُ في `bump_screen_opens` (الهجرة ٣١٣):
 * عدّادُ اليوم لكلِّ شاشةٍ ومنصّة، بلا هويّة. **الهويّةُ تُمرَّر لاستبعاد حسابات الفريق وحدَه ولا تُكتب** — وتُقرأ من الرمز بلا
 * تحقّقٍ من توقيعه (كما في `app/perf`): رمزٌ مزوَّرٌ لا يملك إلا أن يُسقط نبضتَه هو، فلا ثمنَ لرحلةٍ إلى خادم الدخول.
 * 🔑 **بعد الردّ** (`after`، نهجُ T785): الصفحةُ لا تنتظر عدّاداً. وقبل تشغيل الهجرة يفشل النداءُ بصمتٍ ولا يتأثّر شيء.
 */
const WRITE_TIMEOUT_MS = 5_000;

export async function POST(req: NextRequest) {
  return handle(
    async () => {
      /* نسخةٌ أقدمُ من الصفحة داخل التطبيق: التطبيقُ يُعدّ من علاماته، فلا يُعدّ مرّتين */
      if ((req.headers.get("user-agent") ?? "").includes(APP_UA_TAG)) return ok({ done: true }, []);
      /* الحدُّ بالعنوان وحدَه (مراجعةٌ خارجيّة): الهويّةُ هنا من رمزٍ لم يُتحقّق من توقيعه، ورمزٌ مزوَّرٌ بمعرّفٍ جديدٍ في كلِّ نداءٍ
         كان سيأخذ حدّاً جديداً فيضخّم العدّاد بلا سقف. العنوانُ يضعه Vercel لا الطالب */
      const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";
      const lim = limited(`v1:screen:${ip}`, 30, 60_000);
      if (lim) return lim;
      /* الهويّةُ لاستبعاد حسابات الفريق وحدَه — ولا تُكتب */
      const uid = await getUserId();
      let body: { screen?: unknown };
      try {
        body = (await req.json()) as typeof body;
      } catch {
        return fail("invalid_input");
      }
      if (!isScreen(body.screen)) return fail("invalid_input");
      const screen = body.screen;
      after(async () => {
        try {
          const supabase = await createServiceClient();
          await supabase
            .rpc("bump_screen_opens", { p_platform: "web", p_screens: [screen], p_user: uid ?? null })
            .abortSignal(AbortSignal.timeout(WRITE_TIMEOUT_MS));
        } catch {
          /* عدّادٌ ضاع لا يُقلق أحداً */
        }
      });
      return ok({ done: true }, []);
    },
    /* الزائرُ ومن لم يُتمّ الترحيب يُعدّان أيضاً: «اكتشف» و«المجتمع» مفتوحتان للضيف (D-627) */
    { open: true },
  );
}
