import type { NextRequest } from "next/server";
import { handle, requireUser, fail, limited } from "@/lib/v1";
import { ok } from "@/core/contracts/result";
import { traktAuthorizeUrl, traktConfigured, traktTokenResult, TRAKT_APP_STATE, TRAKT_REDIRECT } from "@/lib/trakt";
import { notifyLinkFailure } from "@/lib/push";
import { runTraktImport } from "@/lib/traktRun";

// الاستيرادُ نفسُه الذي في عودة الموقع — قد يكتب عشرات الآلاف من الصفوف
export const maxDuration = 300;

/* حروفُ base64url وحدَها، بطولٍ تقبله PKCE — ما سواها لا يُمرَّر إلى Trakt */
const B64URL = /^[A-Za-z0-9_-]{43,128}$/;

/**
 * 🆕 R281 — **Trakt من داخل التطبيق** (أحمد ١٩ نوفمبر: «نبغى نضبطها فالتطبيق»).
 *
 * `GET ?challenge=…&state=app.…` ⇐ عنوانُ موافقة Trakt. **المُتحقِّقُ يولد في التطبيق ويبقى فيه** — الخادمُ لا يرى إلّا بصمتَه،
 * كما في دخول Google (`linkGoogle.ts`). والمفتاحُ (`TRAKT_CLIENT_ID`) يبقى هنا: التطبيقُ لا يحمل إعداداتِ Trakt فلا يحتاج
 * تحديثاً إن تبدّل التطبيقُ عند Trakt.
 *
 * `POST { code, verifier }` ⇐ يُصرف المفتاحُ ويجري الاستيرادُ الذي يجريه الموقع (`runTraktImport`) بجلسة العضو (Bearer)،
 * ويعود بالأعداد.
 */
export async function GET(req: NextRequest) {
  return handle(async () => {
    const auth = await requireUser();
    if (!auth.ok) return auth;
    if (!traktConfigured()) return fail("not_found");
    const challenge = req.nextUrl.searchParams.get("challenge") ?? "";
    const state = req.nextUrl.searchParams.get("state") ?? "";
    if (!B64URL.test(challenge) || !state.startsWith(TRAKT_APP_STATE) || state.length > 80) return fail("invalid_input");
    return ok({ url: traktAuthorizeUrl(TRAKT_REDIRECT, state, challenge) }, []);
    /* 🆕 T735 — `named`: مفتوحٌ لمن في الترحيب وقد حفظ اسمَه — صفحةُ «استورد سجلّك» تكتب في مكتبته قبل الختم */
  }, { open: "named" });
}

export async function POST(req: NextRequest) {
  return handle(async () => {
    const auth = await requireUser();
    if (!auth.ok) return auth;
    if (!traktConfigured()) return fail("not_found");
    const gate = limited(`trakt-import:${auth.user.id}`, 5, 10 * 60_000);
    if (gate) return gate;
    let body: { code?: unknown; verifier?: unknown };
    try {
      body = (await req.json()) as typeof body;
    } catch {
      return fail("invalid_input");
    }
    const code = typeof body?.code === "string" ? body.code : "";
    const verifier = typeof body?.verifier === "string" ? body.verifier : "";
    if (!code || code.length > 512 || !B64URL.test(verifier)) return fail("invalid_input");

    /* 🆕 T836 — فشلُ الصرف أو الاستيراد ينبّه المديرين ويُكتب (`notifyLinkFailure`): عطلُ ٢٢ نوفمبر–٧ ديسمبر لم يره أحد */
    const got = await traktTokenResult(code, TRAKT_REDIRECT, verifier);
    if (!("token" in got)) {
      notifyLinkFailure({ what: "trakt", code: got.error, hands: true }, { log: true, note: got.why, user: auth.user.id });
      /* 🆕 T837 — رفضُ Trakt للرمز يُقال للعضو بما قد يكون سببَه (حسابُه المجانيّ مربوطٌ بتطبيقٍ آخر) لا «تعذّر الاتصال» —
         تطبيقٌ قبل هذا التحديث يعرض رسالتَه العامّة كما كان */
      return got.error === "invalid_grant" ? fail("conflict", { message_key: "apiTraktGrant" }) : fail("upstream");
    }
    const done = await runTraktImport(got.token, auth.user.id, "app");
    if (!done.ok) {
      notifyLinkFailure({ what: "trakt", code: "import", hands: true }, { log: true, user: auth.user.id });
      return fail("upstream");
    }
    return ok(
      /* 🆕 T516 — `pending`: تعليقاتُه بلا تقييم بنصوصها — التطبيقُ يفتح ورقةَ النجوم بها ثمّ يكتبها `import/review` */
      { shows: done.shows, episodes: done.episodes, movies: done.movies, reviews: done.reviews, unmatched: done.unmatched.slice(0, 200), pending: done.pending },
      /* 🆕 T842 — `me:titles`: الاستيرادُ كتب مشاهداتٍ وتقييماتٍ وتعليقاتٍ في أعمالٍ قد تكون صفحاتُها محفوظةً في التطبيق */
      ["home", "me:library", "me:stats", "me:ratings", "me:diary", "me:titles"],
    );
    /* 🆕 T735 — `named`: مفتوحٌ لمن في الترحيب وقد حفظ اسمَه — صفحةُ «استورد سجلّك» تكتب في مكتبته قبل الختم */
  }, { open: "named" });
}
