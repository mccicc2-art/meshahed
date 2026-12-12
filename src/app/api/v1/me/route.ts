import { cookies, headers } from "next/headers";
import { getProfile, getAmAdmin } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { requalify } from "@/lib/referral";
import { platformFromUA } from "@/core/platform";
import { handle, requireFullUser, clientOnboard } from "@/lib/v1";
import { ok } from "@/core/contracts/result";
import { isPlus, isPartner, isVerified, isFounder, isGold } from "@/core/plan";
import { goldUntilOf } from "@/lib/billing";
import { sanitizeFontSize } from "@/core/fontPrefs";
import { TITLE_MODE_COOKIE, accountTitleMode, parseTitleMode } from "@/core/titleMode";

/**
 * `GET /api/v1/me` — من أنا، بما يكفي لرسم الترويسة والإعدادات.
 *
 * 🔑 **الحقولُ المشتقّةُ تُحسب هنا لا في التطبيق** (`plus`/`partner`/`verified`):
 * القاعدةُ التي تقرأ `plus_until` **عاشت عطلاً حيّاً** (D-773) حين قُرئت في
 * موضعين بطريقتين — **فتُقرأ في `core/plan.ts` وحدَه** ويأخذ التطبيقُ جواباً.
 *
 * ⚠️ **ولا بريدَ ولا هويّةَ Google هنا**: الملفُّ العامُّ هو ما يحتاجه الرسم،
 * وما يعرفه الجهازُ أصلاً (بريدُ الدخول) لا يُعاد عبر الشبكة.
 */
export async function GET() {
  /* 🆕 PF-05 (وكيل الأداء ٨ ديسمبر) — **مراحلُ الطلب في `Server-Timing`** كما في الرئيسيّة (PF-01): هذا البابُ في طريق كلِّ إقلاع،
     والوكيلُ لم يكن يرى أين يذهب وقتُه. `auth` الهويّة · `wave` الموجةُ المتوازية (الملفّ · الترحيب · النبضة · الذهبيّ · الإدارة) ·
     `ck` مزامنةُ كوكي وضع العناوين (بناءُ الردّ بعدها زهيدٌ فيبقى في `total`) — فيفصل التطبيقُ والوكيلُ الانتظارَ عن الحساب. أسماءُ مراحلَ ومددٌ فقط — لا هويّةَ ولا نصّ */
  const t0 = performance.now();
  let last = t0;
  const laps: string[] = [];
  const lap = (stage: string) => {
    const now = performance.now();
    laps.push(`${stage};dur=${Math.round(now - last)}`);
    last = now;
  };
  const res = await handle(async () => {
    const auth = await requireFullUser();
    lap("auth");
    if (!auth.ok) return auth;
    /* 🆕 D-909: **نبضةُ «فُتح التطبيق»** — هذا البابُ يُنادى عند إقلاع
       تطبيق Expo، **وهو الدليلُ الوحيد على تثبيتٍ حقيقيّ**: الويبُ لا
       يمرّ من هنا. **بالتوازي لا بالتسلسل** فلا تُضاف إليه ملّي ثانية،
       **وفشلُه صمتٌ** — إحصاءٌ يكسر إقلاعَ تطبيقٍ أسوأُ صفقةٍ ممكنة. */
    const ua = (await headers()).get("user-agent");
    const [p, welcome, , goldUntil, admin] = await Promise.all([
      getProfile(),
      /* 🆕 D-1341 — هل أتمّ الترحيب؟ التطبيقُ يسأل هنا عند الإقلاع ليعرف أيرفع الرئيسيّةَ الأصليّة أم يترك الويب */
      /* D-1354 — بما يفهمه السائل: تطبيقٌ قديمٌ يُحكم له بالختم وحدَه، فلا يُرفع له ترحيبٌ لا يملك شاشتَه */
      clientOnboard().then((c) => c.state),
      (async () => {
        try {
          const supabase = await createClient();
          await supabase.rpc("touch_presence", { p_platform: platformFromUA(ua), p_is_app: true });
        } catch {
          /* لا شيء */
        }
        /* 🆕 المهمة ٣٧٠ (البند ٢) — بعد يوم النشاط مباشرةً: من أكمل شرطَي الاحتساب يُحتسب عند فتح التطبيق، لا عند إضافة عمل */
        await requalify();
      })(),
      /* 🆕 هجرة ٢٣٨ — الذهبيُّ بقارئه المستقلّ (عمودٌ غائبٌ قبل الهجرة لا يُسقط الملفّ) */
      createClient().then((db) => goldUntilOf(db, auth.user.id)),
      /* 🆕 T600 — **بابُ الإدارة في قائمة التطبيق** (أحمد ٢٧ نوفمبر «أ»، و٣ ديسمبر «أ» بقفل البصمة): الجوابُ هنا للرسم وحدَه — يُظهر
         صفّاً أو يُخفيه، والحارسُ الحقيقيُّ غلافُ `/admin` وجسمُ كلِّ دالّة (`am_admin`، D-011). بالتوازي فلا يزيد الإقلاعَ رحلة، وسقوطُه «لا» */
      getAmAdmin(),
    ]);
    lap("wave");
    if (!p) return ok(null);
    /* 🆕 D-1269 — **إقلاعُ التطبيق يسوّي كوكيَّ «أسماء العناوين» باختيار الحساب**: الخادمُ يقرأ الكوكي في
       كلِّ حمولة، والحسابُ مرجعُه — فجهازٌ دخله صاحبُه للتوّ، أو غُيّر اختيارُه في مكانٍ آخر، يلحق من
       هنا. الملفُّ مقروءٌ أصلاً فلا استعلامَ يُضاف، ومن لم يختر (العمودُ فارغ) لا يُمسّ كوكيُّه. */
    const ownMode = accountTitleMode(p.title_mode);
    if (ownMode) {
      const store = await cookies();
      if (parseTitleMode(store.get(TITLE_MODE_COOKIE)?.value) !== ownMode) {
        store.set(TITLE_MODE_COOKIE, ownMode, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
      }
    }
    lap("ck");
    return ok({
      id: p.id,
      username: p.username,
      nickname: p.nickname,
      avatar_url: p.avatar_url,
      cover_url: p.cover_url,
      bio: p.bio,
      theme: p.theme,
      theme_accent: p.theme_accent,
      is_private: p.is_private,
      timezone: p.timezone,
      plan: p.plan,
      plus: isPlus(p),
      partner: isPartner(p),
      verified: isVerified(p),
      founder: isFounder(p),
      /* 🆕 Loopz+ ذهبي (المرحلة ١) — شارةُ GOLD تُرسم منه في 1.14.0؛ التطبيقُ الأقدمُ يتجاهله */
      gold: isGold({ ...p, gold_until: goldUntil }),
      /* 🆕 D-1105 — حجما الخطّ: الشاشاتُ الأصليّةُ تكبر بهما كالويب (إضافةٌ لا تكسر غلافاً قديماً) */
      font_ui: sanitizeFontSize(p.font_ui),
      font_content: sanitizeFontSize(p.font_content),
      /* 🆕 D-1341 — `false` لمن ثبت أنّه لم يُتمّ وحدَه؛ «لا أعرف» ⇒ `true` (لا يُحبس أحدٌ على شكّ). إضافةٌ لا تكسر غلافاً قديماً */
      onboarded: welcome !== "pending",
      /* 🆕 T600 — `true` لأحمد وخالد وحدهما (وحسابُ النظام لا يُدخَل إليه — بلا طريقة دخول). إضافةٌ لا تكسر غلافاً قديماً */
      admin,
      /* 🆕 T731 — متى أُنشئ الحساب (من حساب الدخول نفسِه، لا عمودٌ يُقرأ): بطاقةُ «اشترك في Plus» في القائمة تنتظر أسبوعاً منه */
      joined_at: auth.user.created_at ?? null,
    });
    /* D-1341 — يحتاجه من لم يُتمّ الترحيب: لا يُسأل عن الختم */
  }, { open: true });
  /* الترويسةُ قياسٌ لا يُكسر به ردّ */
  try {
    res.headers.set("Server-Timing", [...laps, `total;dur=${Math.round(performance.now() - t0)}`].join(", "));
  } catch {}
  return res;
}
