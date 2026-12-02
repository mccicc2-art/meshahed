import type { NextRequest } from "next/server";
import { getProfile } from "@/lib/data";
import { updateProfile } from "@/lib/actions";
import { hasPerks } from "@/core/plan";
import { sanitizeHomePrefs, touchesPaidHomePrefs } from "@/core/homePrefs";
import { sanitizeProfilePrefs, touchesPaidProfilePrefs } from "@/core/profilePrefs";
import { sanitizeUiState } from "@/lib/uiState";
import { getHiddenRails, getTabPrefs } from "@/lib/locale";
import { handle, requireUser, fail } from "@/lib/v1";
import { ok } from "@/core/contracts/result";
import type { CustomizePayload, CustomizeSaveBody, CustomizeSaveResult } from "@/core/contracts/settings";

/**
 * 🆕 D-1112 — بابُ «الرئيسيّة والملفّ» للتطبيق (Phase 11-I · I3).
 *
 * 🔑 **كاتبٌ واحد**: الحفظُ يمرّ من `updateProfile` نفسِه الذي تناديه `HomeCustomize`/`ProfileCustomize`
 * في الويب — فحارسُ بلس (`keepPaid*`) والتصفيةُ وإبطالُ الويب (`revalidatePath`) واحدٌ للسطحين.
 * **والاسمُ والصورةُ والأنواعُ تُقرأ هنا من الملفّ المحفوظ** لا يرسلها التطبيق: `updateProfile` يطلبها
 * في كلِّ نداء، **ورقمٌ يرسله العميلُ لحقلٍ لا يعرضه محوٌ صامتٌ ينتظر أوّلَ نسخةٍ قديمة** (درسُ D-546).
 *
 * ⚖️ **وغيرُ المشترك يُردّ بـ`needsPlus` قبل الكتابة** — كما يفتح الويبُ بوّابتَه قبل النداء؛ والخادمُ
 * كان سيحفظ المجّانيَّ وحدَه صامتاً، **وحفظٌ يُعلن النجاحَ وقد أسقط نصفَ ما اختير أسوأُ من المنع المعلن** (D-217).
 */
async function payloadOf(p: Awaited<ReturnType<typeof getProfile>>): Promise<CustomizePayload> {
  /* 🆕 T724 — تبويباتُ الصفحات الثلاث وصفوفُها من كوكيّاتها (`getTabPrefs` · `getHiddenRails` — قارئا الصفحات أنفسُهما) */
  const [library, discover, community, hidden] = await Promise.all([getTabPrefs("library"), getTabPrefs("discover"), getTabPrefs("community"), getHiddenRails()]);
  return {
    /* D-1487 — الفعّالُ لخطّته: من لم يرتّب يرى ترتيبَ خطّته */
    home: sanitizeHomePrefs(p?.home_prefs, hasPerks(p)),
    profile: sanitizeProfilePrefs(p?.profile_prefs, hasPerks(p)),
    templates: sanitizeUiState(p?.ui_state).tpl,
    plus: hasPerks(p),
    pages: { library, discover, community, hidden_rails: [...hidden] },
  };
}

export async function GET() {
  return handle<CustomizePayload>(async () => {
    const auth = await requireUser();
    if (!auth.ok) return auth;
    return ok(await payloadOf(await getProfile()));
  });
}

export async function POST(req: NextRequest) {
  return handle<CustomizeSaveResult>(async () => {
    const auth = await requireUser();
    if (!auth.ok) return auth;
    let b: CustomizeSaveBody;
    try {
      b = (await req.json()) as CustomizeSaveBody;
    } catch {
      return fail("invalid_input");
    }
    if (!b || typeof b !== "object" || (b.home === undefined && b.profile === undefined)) return fail("invalid_input");
    const p = await getProfile();
    /* 🆕 D-1322 — **البوّابةُ على الحقل المدفوع لا على الطلب كلِّه** (حكمُ أحمد ٨ أكتوبر): غيرُ المشترك يجرّب في
       المعاينة، وما هو مجّانيٌّ (وضعُ العرض) يُحفظ له؛ و`needsPlus` يعود **قبل الكتابة** حين يمسّ الوارِدُ حقلاً
       يبيعه بلس — فلا يُعلَن نجاحٌ وقد أُسقط نصفُ ما اختير (D-217). `keepPaid*` في `updateProfile` حارسٌ ثانٍ. */
    if (!hasPerks(p)) {
      const paid =
        /* D-1489 — المعروضُ (الفعّالُ لخطّته) مقابلَ الوارد كما أُرسل: الواردُ لا يُعاد تفسيرُه بالخطّة */
        (b.home !== undefined && touchesPaidHomePrefs(sanitizeHomePrefs(p?.home_prefs, false), sanitizeHomePrefs(b.home))) ||
        (b.profile !== undefined && touchesPaidProfilePrefs(sanitizeProfilePrefs(p?.profile_prefs, false), sanitizeProfilePrefs(b.profile)));
      if (paid) return ok({ data: null, needsPlus: true });
    }
    await updateProfile({
      nickname: p?.nickname ?? "",
      avatarUrl: p?.avatar_url ?? null,
      favoriteGenres: p?.favorite_genres ?? [],
      ...(b.home !== undefined ? { homePrefs: sanitizeHomePrefs(b.home) } : {}),
      ...(b.profile !== undefined ? { profilePrefs: sanitizeProfilePrefs(b.profile) } : {}),
    });
    return ok({ data: await payloadOf(await getProfile()) }, ["home", "user:me:profile"]);
  });
}
