import { type NextRequest } from "next/server";
import { createHash } from "node:crypto";
import { handle, fail, limited } from "@/lib/v1";
import { sharedLimited } from "@/lib/sharedLimit";
import { ok } from "@/core/contracts/result";

/**
 * ====== 🆕 T653 — `POST /api/v1/session/renew` — تجديدُ جلسة التطبيق عبر خادمنا حين لا يصل الجهازُ إلى Supabase ======
 *
 * **لماذا** (جوال خالد ٣٠ نوفمبر ٠٦:٠٠–٠٦:٠٣): تسعُ محاولاتِ تجديدٍ مباشرةٍ إلى `*.supabase.co` انتهت كلُّها بالمهلة
 * (`session.renew … why=net2`)، **وسجلُّ Supabase في تلك الدقائق لا يحمل طلباً واحداً منه** — بينما قياساتُه تصل `loopztv.com`
 * كلَّ ثوانٍ، وخادمُنا جدّد جلسةَ الويب نفسِها عند Supabase في الدقيقة ذاتها (٢٠٠). فالشبكةُ تصلنا ولا تصل Supabase؛ والتطبيقُ
 * بلا رمزٍ يرسم الرئيسيّةَ من الملفّ وتموت القائمةُ الجانبيّة وتدور «تعديل الملف» بلا نهاية.
 * فالتطبيقُ يحاول Supabase مباشرةً أوّلاً كما كان، **ثمّ هنا** — والخادمُ يطلب التجديدَ نفسَه بالمفتاح العامّ نفسِه، لا أكثر.
 *
 * 🔒 **الحرّاس**:
 * - **لا صلاحيّةَ جديدة**: الطلبُ نفسُه الذي يرسله التطبيقُ إلى Supabase بالمفتاح العامّ — من يملك رمزَ التجديد يجدّده هناك أصلاً.
 *   لا مفتاحَ خدمة، ولا قراءةَ حساب، ولا كتابة.
 * - **ترويسةٌ إلزاميّة** (`X-Loopz-App: 1`) كبابِ السكّ: متصفّحٌ من موقعٍ آخر لا يرسلها بلا إذنٍ مسبق.
 * - **حدٌّ في القاعدة لكلِّ رمز** (بصمتُه لا نصُّه): ١٠ في عشر دقائق — التطبيقُ يجدّد مرّةً في الساعة تقريباً.
 * - **الرفضُ يبقى رفضاً والعطلُ يبقى عطلاً**: رمزٌ رفضته Supabase **برمز خطئها** (`TOKEN_REJECTED` أو `invalid_grant`) ⇒ `unauthenticated`
 *   فيمسحه التطبيقُ؛ وما سواه — مهلة · 5xx · 429 · 4xx بلا رمزٍ يخصّ الرمز — ⇒ `internal` فيبقى ويُعاد لاحقاً. **لا نخلط الاثنين**:
 *   خلطُهما يُخرج عضواً بعطل شبكة.
 * - الردُّ `no-store` ولا يُسجَّل الرمزُ ولا نصُّ Supabase.
 */
export const dynamic = "force-dynamic";

type Renewed = { access_token: string; refresh_token: string; expires_at: number; user_id: string };
type Upstream = { access_token?: unknown; refresh_token?: unknown; expires_at?: unknown; user?: { id?: unknown }; error_code?: unknown; error?: unknown } | null;

/* ⚠️ **أقصرُ من مهلة التطبيق لهذا الباب** (٦ث، `RENEW_RETRY_MS`) بهامشٍ يسع إقلاعَ الدالّة (مراجعةُ T653): مهلةٌ أطول تجعل التطبيقَ
   يتخلّى والخادمُ ما زال ينتظر، فتُدوِّر Supabase الرمزَ ويضيع الجديد — والقديمُ يُرفض بعد نافذة إعادة الاستعمال فيخرج العضو */
const UPSTREAM_MS = 4_000;
/** 🆕 مراجعةُ T653 — رفضٌ يخصّ الرمزَ نفسَه في ردِّ Supabase. ما سواه (مفتاحٌ خاطئ · جدارٌ يحجب خوادمنا · مسارٌ خاطئ) عطلٌ لا رفض */
const TOKEN_REJECTED = new Set(["refresh_token_not_found", "refresh_token_already_used", "session_not_found", "session_expired", "user_not_found", "user_banned", "bad_jwt"]);

export async function POST(req: NextRequest) {
  /* 🆕 PF-05 (وكيل الأداء ٨ ديسمبر) — **مراحلُ الطلب في `Server-Timing`** كما في الرئيسيّة (PF-01): الوكيلُ كان يرى زمنَ التجديد كلَّه
     ولا يعرف أهو حدُّ القاعدة أم Supabase. `pre` الترويسةُ والحدُّ المحلّيُّ والجسم · `lim` حدُّ القاعدة · `supa` طلبُ التجديد عند
     Supabase — فيفصل التطبيقُ والوكيلُ الانتظارَ عن الحساب. أسماءُ مراحلَ ومددٌ فقط — لا رمزَ ولا هويّة */
  const t0 = performance.now();
  let last = t0;
  const laps: string[] = [];
  const lap = (stage: string) => {
    const now = performance.now();
    laps.push(`${stage};dur=${Math.round(now - last)}`);
    last = now;
  };
  const res = await handle<Renewed>(async () => {
    /* `forbidden` لا `unauthenticated`: التطبيقُ يمسح رمزَه على الثاني وحدَه — وترويسةٌ أسقطها وسيطٌ ليست رفضاً للرمز (مراجعةُ T653) */
    if (req.headers.get("x-loopz-app") !== "1") return fail("forbidden");
    /* حدٌّ رخيصٌ في الذاكرة لكلِّ عنوانٍ قبل حدِّ القاعدة: رموزٌ عشوائيّةٌ كثيرةٌ لا تملأ جدولَ الحدود ولا تستنفد حصّةَ Supabase لخوادمنا */
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "anon";
    const rip = limited(`renew-ip:${ip}`, 30, 10 * 60_000);
    if (rip) return rip;
    const body = (await req.json().catch(() => null)) as { refresh_token?: unknown } | null;
    const rt = typeof body?.refresh_token === "string" ? body.refresh_token.trim() : "";
    if (rt.length < 8 || rt.length > 512) return fail("invalid_input");
    lap("pre");

    const print = createHash("sha256").update(rt).digest("hex").slice(0, 24);
    const rl = await sharedLimited(`renew:${print}`, 10, 10 * 60_000);
    if (rl) return rl;
    lap("lim");

    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), UPSTREAM_MS);
    let status = 0;
    let j: Upstream = null;
    try {
      const up = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
        method: "POST",
        headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ refresh_token: rt }),
        signal: ctl.signal,
        cache: "no-store",
      });
      status = up.status;
      j = (await up.json().catch(() => null)) as Upstream;
    } catch {
      return fail("internal");
    } finally {
      clearTimeout(timer);
      /* في `finally`: مهلةُ Supabase أو انقطاعُه أوّلُ ما نريد رؤيتَه — فالمرحلةُ تُسجَّل حتى حين يفشل النداء (المراجعة المستقلّة) */
      lap("supa");
    }

    const uid = typeof j?.user?.id === "string" ? j.user.id : "";
    if (status >= 200 && status < 300 && j && typeof j.access_token === "string" && typeof j.refresh_token === "string" && typeof j.expires_at === "number" && uid)
      return ok({ access_token: j.access_token, refresh_token: j.refresh_token, expires_at: j.expires_at, user_id: uid }, []);
    const code = typeof j?.error_code === "string" ? j.error_code : "";
    if ((status === 400 || status === 401 || status === 403) && (TOKEN_REJECTED.has(code) || j?.error === "invalid_grant")) return fail("unauthenticated");
    return fail("internal");
    /* D-1341 — يحتاجه من لم يُتمّ الترحيب كالسكّ: لا يُسأل عن الختم */
  }, { open: true });
  /* الترويسةُ قياسٌ لا يُكسر به ردّ */
  try {
    res.headers.set("Server-Timing", [...laps, `total;dur=${Math.round(performance.now() - t0)}`].join(", "));
  } catch {}
  return res;
}
