import type { NextRequest } from "next/server";
import { getProfile } from "@/lib/data";
import { updateProfile } from "@/lib/actions";
import { hasPerks } from "@/core/plan";
import { homeForCaller, mergeHomeSave, sanitizeHomePrefs, touchesPaidHomePrefs, type HomePrefs } from "@/core/homePrefs";
import { clampProfileTabs, hideNewProfileKeys, restoreLegacyProfilePrefs, sanitizeProfilePrefs, touchesPaidProfilePrefs } from "@/core/profilePrefs";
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
/**
 * 🆕 OW-1 (المراقب ٨ ديسمبر) — **هل يعرف السائلُ أقسامَ الرئيسيّة كلَّها؟** التطبيقُ الذي أخذ هذا التحديث يرسل `x-loopz-home: 1`
 * (`apps/mobile/src/api.ts`). بناءٌ أصليٌّ أقدم لا تصله التحديثات (1.14.1) لا يرسلها، وقسمٌ لا يعرفه يُسقط معاينةَ التخصيص
 * (`LEGACY_UNKNOWN_SECTIONS`) — فيُعطى ترتيبَه بدونه، ويُعاد القسمُ إلى موضعه حين يحفظ.
 */
const HOME_LEVEL_HEADER = "x-loopz-home";
/* 🆕 T892 — «٢»: ويعرف تبويبات الأنواع وقسمَ «النشاط» في الملفّ. «١» يعرف أقسامَ الرئيسيّة وحدَها */
const homeLevel = (req: NextRequest) => Number(req.headers.get(HOME_LEVEL_HEADER)) || 0;
/* 🆕 M-27 — **غيابُ الترويسة يعني تطبيقاً قديماً لا متصفّحاً**: الويبُ لا ينادي هذا الباب أصلاً — `HomeCustomize` تحفظ بفعل الخادم
   `updateProfile` وتقرأ من الصفحة — فلا يُخبّأ عن متصفّحٍ قسم. والسائلُ الوحيدُ هنا `CustomizeScreen` في التطبيق */
const legacyCaller = (req: NextRequest) => homeLevel(req) < 1;
const legacyProfileCaller = (req: NextRequest) => homeLevel(req) < 2;

async function payloadOf(p: Awaited<ReturnType<typeof getProfile>>, legacy: boolean, legacyProfile: boolean): Promise<CustomizePayload> {
  /* 🆕 T724 — تبويباتُ الصفحات الثلاث وصفوفُها من كوكيّاتها (`getTabPrefs` · `getHiddenRails` — قارئا الصفحات أنفسُهما) */
  const [library, discover, community, hidden] = await Promise.all([getTabPrefs("library"), getTabPrefs("discover"), getTabPrefs("community"), getHiddenRails()]);
  /* D-1487 — الفعّالُ لخطّته: من لم يرتّب يرى ترتيبَ خطّته */
  const home = sanitizeHomePrefs(p?.home_prefs, hasPerks(p));
  return {
    /* 🆕 M-27 — ما لا يعرفه قاموسُ النسخة القديمة لا يصلها (`LEGACY_HOME_KEYS`) — في GET وفي جواب الحفظ معاً */
    home: homeForCaller(home, legacy),
    profile: legacyProfile ? hideNewProfileKeys(sanitizeProfilePrefs(p?.profile_prefs, hasPerks(p))) : sanitizeProfilePrefs(p?.profile_prefs, hasPerks(p)),
    templates: sanitizeUiState(p?.ui_state).tpl,
    plus: hasPerks(p),
    pages: { library, discover, community, hidden_rails: [...hidden] },
  };
}

export async function GET(req: NextRequest) {
  return handle<CustomizePayload>(async () => {
    const auth = await requireUser();
    if (!auth.ok) return auth;
    return ok(await payloadOf(await getProfile(), legacyCaller(req), legacyProfileCaller(req)));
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
    const legacy = legacyCaller(req);
    /* 🆕 OW-1 — حفظُ نسخةٍ قديمة: ما خُبّئ عنها يعود إلى موضعه من المعروض (الفعّالِ لخطّته، كما في `payloadOf`)، وعلامةُ
       «رأى السينما» لا يعرفها جسمُها فتبقى المحفوظة — فلا يمحو الحفظُ قسماً لم يُعرض، ولا يُحسب حذفُه تغييراً مدفوعاً */
    /* 🆕 M-27 — والدمجُ دالّةٌ نقيّةٌ مختبَرة (`mergeHomeSave`): العميلُ الحديثُ يمرّ كما أرسل */
    const home: HomePrefs | undefined =
      b.home === undefined
        ? undefined
        : mergeHomeSave(
            sanitizeHomePrefs(b.home),
            sanitizeHomePrefs(p?.home_prefs, hasPerks(p)),
            legacy,
            typeof (b.home as unknown as Record<string, unknown> | null)?.cinemaSeen === "boolean",
          );
    /* 🆕 T892 — ما لم تعرفه نسخةٌ أقدم يعود إلى المحفوظ، ثمّ الظاهرُ بين تبويبين وخمسة */
    const profile =
      b.profile === undefined
        ? undefined
        : clampProfileTabs(restoreLegacyProfilePrefs(b.profile, sanitizeProfilePrefs(b.profile), sanitizeProfilePrefs(p?.profile_prefs, hasPerks(p))));
    /* 🆕 D-1322 — **البوّابةُ على الحقل المدفوع لا على الطلب كلِّه** (حكمُ أحمد ٨ أكتوبر): غيرُ المشترك يجرّب في
       المعاينة، وما هو مجّانيٌّ (وضعُ العرض) يُحفظ له؛ و`needsPlus` يعود **قبل الكتابة** حين يمسّ الوارِدُ حقلاً
       يبيعه بلس — فلا يُعلَن نجاحٌ وقد أُسقط نصفُ ما اختير (D-217). `keepPaid*` في `updateProfile` حارسٌ ثانٍ. */
    if (!hasPerks(p)) {
      const paid =
        /* D-1489 — المعروضُ (الفعّالُ لخطّته) مقابلَ الوارد كما أُرسل: الواردُ لا يُعاد تفسيرُه بالخطّة */
        (home !== undefined && touchesPaidHomePrefs(sanitizeHomePrefs(p?.home_prefs, false), home)) ||
        (profile !== undefined && touchesPaidProfilePrefs(sanitizeProfilePrefs(p?.profile_prefs, false), profile));
      if (paid) return ok({ data: null, needsPlus: true });
    }
    await updateProfile({
      nickname: p?.nickname ?? "",
      avatarUrl: p?.avatar_url ?? null,
      favoriteGenres: p?.favorite_genres ?? [],
      ...(home !== undefined ? { homePrefs: home } : {}),
      ...(profile !== undefined ? { profilePrefs: profile } : {}),
    });
    return ok({ data: await payloadOf(await getProfile(), legacy, legacyProfileCaller(req)) }, ["home", "user:me:profile"]);
  });
}
