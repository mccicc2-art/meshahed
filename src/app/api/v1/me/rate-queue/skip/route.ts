import { updateUiState } from "@/lib/actions";
import { bodyRoute } from "@/lib/v1body";
import { skipKeysFromBody } from "@/core/rateQueue";

/**
 * `POST /api/v1/me/rate-queue/skip` — 🆕 T530 «تخطَّ»: العملُ يخرج من «بانتظار تقييمك» ومن عددها، في كلِّ أجهزته
 * (`ui_state.rateSkip`، الكاتبُ الوحيد `updateUiState`). تقييمُه من صفحته يبقى مفتوحاً كما هو.
 */
export const POST = bodyRoute<{ kind?: unknown; id?: unknown; items?: unknown }, { ok: boolean }>(
  async (b) => {
    /* A-109 — دفعةٌ (`items`) في كتابةٍ واحدة، و`{kind,id}` للحزم الأقدم كما كان */
    const keys = skipKeysFromBody(b);
    if (!keys) throw new Error("invalid_input");
    const r = await updateUiState({ addRateSkip: keys });
    /* فشلُ الحفظ خطأٌ لا «نجاحٌ بلا حفظ» (مراجعةُ الوكيل، البند ٩): التطبيقُ يعيد العملَ إلى القائمة ويقول ذلك */
    if (!r.ok) throw new Error("ui_state");
    return { ok: true };
  },
  () => ["me:rate-queue"],
);
