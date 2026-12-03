import type { NextRequest } from "next/server";
import { applyOnboardingProgress } from "@/lib/actions";
import { cleanLibraryBody, welcomeLibrarySnapshot, writeWelcomeLibrary } from "@/lib/welcomeServer";
import { handle, requireUser, limited, fail, clientOnboard } from "@/lib/v1";
import { ok } from "@/core/contracts/result";
import type { WelcomeLibraryBody, WelcomeLibraryPayload, WelcomeLibraryResult } from "@/core/contracts/welcome";

/**
 * 🆕 T731 — مكتبةُ من في الترحيب (أحمد ٣ ديسمبر).
 *
 * - `GET` — ما في مكتبته الآن بحالِ كلِّ عمل: ما نقلته منصّةٌ ربطها في الصفحة الثانية يُحدَّد مسبقاً في صفحات الاختيار.
 * - `POST` — **الكتابةُ في الخلفية** بعد «ماذا تنوي أن تشاهد؟» (أحمد «٥أ»: شاشةُ التجهيز ثانيتان أو ثلاث لا سبع): الحالُ
 *   المطلوبةُ كاملةً وما أُلغي منذ الكتابة السابقة. الإعادةُ آمنة (`upsert`)، والختمُ لا يكون هنا — `welcome/finish` وحدَه.
 *
 * ⚖️ مفتوحٌ لمن لم يُتمّ (هو صاحبُه الوحيد)، والعنوانُ والملصقُ من TMDB لا من الجسم.
 */
export const maxDuration = 60;

export async function GET() {
  return handle<WelcomeLibraryPayload>(
    async () => {
      const auth = await requireUser();
      if (!auth.ok) return auth;
      const slow = limited(`v1:welcome-library-read:${auth.user.id}`, 20, 60_000);
      if (slow) return slow;
      /* لمن في الترحيب وحدَه — من أتمّه يقرأ مكتبتَه من طريقها */
      if ((await clientOnboard()).state === "done") return fail("forbidden");
      return ok({ items: await welcomeLibrarySnapshot() });
    },
    { open: true },
  );
}

export async function POST(req: NextRequest) {
  return handle<WelcomeLibraryResult>(
    async () => {
      const auth = await requireUser();
      if (!auth.ok) return auth;
      const slow = limited(`v1:welcome-library:${auth.user.id}`, 8, 60_000);
      if (slow) return slow;
      /* لمن في الترحيب وحدَه (مراجعةُ T731): بعد الختم يكتب في مكتبته من طرقها المعتادة — وإعادةُ نداءٍ متأخّرةٌ لا تكتب بعده */
      if ((await clientOnboard()).state === "done") return fail("forbidden");
      const body = (await req.json().catch(() => null)) as WelcomeLibraryBody | null;
      if (!body || typeof body !== "object") return fail("invalid_input");
      const written = await writeWelcomeLibrary(cleanLibraryBody(body), (items) => applyOnboardingProgress(items));
      return ok({ written }, ["me:library"]);
    },
    { open: true },
  );
}
