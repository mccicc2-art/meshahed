import { getProfile } from "@/lib/data";
import { welcomeSeeds } from "@/lib/welcomeSeeds";
import { suggestUsername } from "@/lib/welcomeServer";
import { handle, requireUser, clientOnboard } from "@/lib/v1";
import { ok } from "@/core/contracts/result";
import type { WelcomePayload } from "@/core/contracts/welcome";

/**
 * `GET /api/v1/welcome` — **ما يقرؤه الترحيبُ الأصليّ عند فتحه** (D-1347): ما تقرؤه صفحةُ `/welcome` حرفاً
 * (الاسمُ والصورةُ واسمُ المستخدم كما في الملفّ · الأنواعُ المحفوظة · الأعمالُ الأربعةُ والعشرون) ومعه البريد
 * («دخلتَ بحساب …» — D-885) و`onboarded` لمن أتمّه على جهازٍ آخر.
 *
 * ⚖️ `open`: يُنادى ممّن لم يُتمّ الترحيب — وهو كلُّ من ينادي هذا المسار.
 */
export async function GET() {
  return handle<WelcomePayload>(
    async () => {
      const auth = await requireUser();
      if (!auth.ok) return auth;
      const [profile, gate, seeds] = await Promise.all([getProfile(), clientOnboard(), welcomeSeeds()]);
      /* 🆕 T731 — اسمٌ مقترحٌ متاحٌ لمن لا اسمَ له (أحمد «١ب»: الاسمُ الأوّلُ وأرقامٌ إن أُخذ) — الحقلُ يُملأ به وعلامةُ ✓ بجانبه */
      const suggested = (profile?.username ?? "").trim() ? null : await suggestUsername(profile?.nickname ?? "");
      return ok({
        email: auth.user.email ?? null,
        nickname: profile?.nickname ?? "",
        username: profile?.username ?? "",
        avatar_url: profile?.avatar_url ?? null,
        genres: profile?.favorite_genres ?? [],
        /* 🆕 T414 — شكلُ العقد حرفاً: البذورُ صارت تحمل ما يحتاجه «المشهد» على الويب (خلفيّة · سنة · رفّ)، والتطبيقُ لا يقرؤه */
        seeds: seeds.map(({ id, mediaType, title, posterPath, shelf, year }) => ({ id, mediaType, title, posterPath, shelf, year: year ?? null })),
        onboarded: gate.state === "done",
        /* 🆕 D-1354 — عضوٌ قائمٌ بلا اسم مستخدم: خطوةُ «هذا أنت» وحدَها ثمّ `welcome/identity` */
        mode: gate.mode,
        suggested_username: suggested,
      });
    },
    { open: true },
  );
}
