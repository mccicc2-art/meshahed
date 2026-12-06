import { cookies } from "next/headers";
import { getProfile, getContentPrefs, getMyDmPolicy } from "@/lib/data";
import { getT, getWatchRegion, getTitleMode } from "@/lib/locale";
import { myBlocksList } from "@/lib/actions";
import { createClient } from "@/lib/supabase/server";
import { handle, requireFullUser } from "@/lib/v1";
import { ok } from "@/core/contracts/result";
import { isPlus, isPartner, isVerified, isFounder, isGold, planNameOf, planReasonOf } from "@/core/plan";
import { goldUntilOf } from "@/lib/billing";
import { DEFAULT_THEME } from "@/core/themes";
import { FONT_UI_COOKIE, FONT_CONTENT_COOKIE, sanitizeFontSize } from "@/core/fontPrefs";
import { TOUR_IDS, TOUR_META } from "@/lib/tour";
import { TITLE_MODE_COOKIE, accountTitleMode } from "@/core/titleMode";
import type { SettingsPayload } from "@/core/contracts/settings";
import { SUPPORT_EMAIL } from "@/core/support";

/** بريدُ الدعم كما في `profile/settings/help` — من ثابتٍ واحد (`core/support`) لا يُكتب مرّتين */
const CONTACT_EMAIL = SUPPORT_EMAIL;

/**
 * `GET /api/v1/me/settings` — الإعداداتُ كلُّها في قراءةٍ واحدة (Phase 11-I · I0).
 *
 * 🔑 **كلُّ قيمةٍ من مصدرها الذي يقرؤه الويب حرفاً**: الثيمُ من الملفّ،
 * الخطُّ من الكوكي ثمّ عمودَي الملفّ (وصفةُ `appearance/page.tsx`)، أسماءُ
 * الأعمال والمنطقةُ من كوكييهما (`getTitleMode` · `getWatchRegion`)،
 * وتفضيلاتُ المحتوى من `getContentPrefs`. **لا قراءةَ ثانيةً بطريقةٍ ثانية**
 * — وهو درسُ D-773 بحرفه.
 *
 * ⚠️ العدّان (الممنوحون · المحظورون) للقيمة على صفِّ الفهرس فقط؛ القائمتان
 * بابان (`library-access` · `blocked`) يُفتحان عند الطلب.
 */
export async function GET() {
  return handle<SettingsPayload>(async () => {
    const auth = await requireFullUser();
    if (!auth.ok) return auth;
    const [{ locale, t }, p, region, titleMode, prefs, store, supabase] = await Promise.all([
      getT(),
      getProfile(),
      getWatchRegion(),
      getTitleMode(),
      getContentPrefs(),
      cookies(),
      createClient(),
    ]);
    const [grants, blocked, goldUntil] = await Promise.all([
      supabase.from("library_grants").select("grantee_id", { count: "exact", head: true }).eq("owner_id", auth.user.id),
      myBlocksList().catch(() => []),
      goldUntilOf(supabase, auth.user.id),
    ]);
    /* 🆕 D-1269 — الحسابُ مرجعُ «أسماء العناوين»: ما يُعرض هنا اختيارُه، والكوكي (ما يقرؤه الخادم في
       كلِّ حمولة) يُسوّى به إن خالفه — جهازٌ جديد أو تغييرٌ جرى في مكانٍ آخر. */
    const ownMode = accountTitleMode(p?.title_mode);
    if (ownMode && ownMode !== titleMode) {
      store.set(TITLE_MODE_COOKIE, ownMode, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
    }
    const fontUi = sanitizeFontSize(store.get(FONT_UI_COOKIE)?.value ?? p?.font_ui ?? undefined);
    const fontContent = sanitizeFontSize(store.get(FONT_CONTENT_COOKIE)?.value ?? p?.font_content ?? undefined);
    return ok({
      account: {
        username: p?.username ?? null,
        nickname: p?.nickname ?? null,
        avatar_url: p?.avatar_url ?? null,
        avatar_pos: p?.avatar_pos ?? 50,
        email: auth.user.email ?? null,
        /* D-1350 — من الهويّات نفسِها (جوابُ `getUser` من خادم المصادقة، لا من رمزٍ قد يسبق الربط) */
        providers: [...new Set((auth.user.identities ?? []).map((i) => i.provider))],
        plan_label: planNameOf(p, t),
        plan_reason: planReasonOf(p, t),
        plus_until: p?.plus_until ?? null,
        plus: isPlus(p),
        partner: isPartner(p),
        verified: isVerified(p),
        founder: isFounder(p),
        /* 🆕 المرحلة ١ — الذهبيُّ ونهايتُه (صفحةُ الاشتراك في 1.14.0: «نشط حتى …») */
        gold: isGold(p ? { ...p, gold_until: goldUntil } : null),
        gold_until: goldUntil,
      },
      appearance: {
        locale,
        theme: p?.theme ?? DEFAULT_THEME.id,
        font_ui: fontUi,
        font_content: fontContent,
      },
      content: { title_mode: ownMode ?? titleMode, region, prefs },
      privacy: {
        hide_name: !!p?.hide_name,
        is_private: !!p?.is_private,
        hide_follow_lists: !!p?.hide_follow_lists,
        dm_policy: await getMyDmPolicy(),
        library_grants: grants.count ?? 0,
        blocked: blocked.length,
      },
      help: {
        tours: TOUR_IDS.map((id) => ({ id, title: TOUR_META[id].title(t), sub: TOUR_META[id].sub(t) })),
        contact_email: CONTACT_EMAIL,
      },
      about: { build: (process.env.VERCEL_GIT_COMMIT_SHA ?? "dev").slice(0, 7) },
    });
  });
}
