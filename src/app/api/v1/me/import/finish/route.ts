import { logImportStop, notifyLinkFailure } from "@/lib/push";
import type { NextRequest } from "next/server";
import { handle, requireUser } from "@/lib/v1";
import { ok } from "@/core/contracts/result";
import { finishImport } from "@/lib/actions";
import { recordImportRun } from "@/lib/importRuns";
import { allow } from "@/core/ratelimit";

/**
 * `POST /api/v1/me/import/finish` — **ختامُ الاستيراد، مرّةً واحدة** (🆕 D-1369 · V-C · C6).
 * `finishImport` تحتسب دعوةَ من تجاوز الأعمالَ الثلاثة باستيراده (D-768) وتُبطل صفحاتِ الويب؛
 * **والوسومُ هنا تُبطل ما يقرؤه التطبيق**: الرئيسيّةُ والمكتبةُ والإحصاءاتُ والتقارير — كلُّها تغيّرت بما كُتب.
 * 🆕 T842 — و`me:titles`: صفحاتُ الأعمال المحفوظةُ في التطبيق تحمل حالتي فيها (شاهدتُ · قيّمتُ · كتبتُ) وقد تغيّرت بالاستيراد.
 * 🆕 T507 — **وسطرُ «استيراداتك»** (`import_runs`) من حصيلةٍ في الجسم: والسطحُ `app` يقوله هذا الطريقُ لا الجسم، ولذلك
 * لا يمرّ الملخّصُ إلى `finishImport` (فعلُ الويب يكتب `web`). وتطبيقٌ قديمٌ يرسل `{}` أو لا جسم ⇐ لا سطر، والختامُ كما كان.
 */
export async function POST(req: NextRequest) {
  return handle(async () => {
    const auth = await requireUser();
    if (!auth.ok) return auth;
    let body: unknown = null;
    try {
      body = await req.json();
    } catch {
      /* لا جسمَ ⇐ تطبيقٌ قبل T507 */
    }
    try {
      await finishImport();
    } catch (e) {
      /* 🆕 T839 — ختمُ الاستيراد تعثّر عندنا: ينبّه المديرين ويُكتب، ثمّ يُرمى كما كان */
      const msg = e instanceof Error ? e.message : "";
      if (!["غير مسجّل", "طلبات كثيرة", "مدخل غير صالح", "لم يُعرض بعد"].some((w) => msg.includes(w))) notifyLinkFailure({ what: "file", code: "finish", hands: true }, { log: true, user: auth.user.id });
      throw e;
    }
    /* ثلاثون سطراً في اليوم سقفٌ — كما في فعل الويب */
    if (body && allow(`${auth.user.id}:import-run-log`, 30, 86_400_000)) await recordImportRun(auth.user.id, body, "app");
    /* 🆕 T922 (أحمد ١١ ديسمبر «نفذ») — **سببُ «أُلغي» يُكتب**: كان السطرُ يقول «أُلغي» ولا يُعرف أأوقفه العضو أم خرج أم تعطّل عندنا،
       فبقي توقّفُ Bingers عند الأفلام بلا دليل. العطلُ (`err_…`) ينبّه المديرين ويُكتب؛ والإيقافُ والخروجُ يُكتبان فقط بلا تنبيه.
       لا يُنتظر السجلّ: العضوُ لا ينتظره */
    const b = body as { status?: unknown; why?: unknown; source?: unknown } | null;
    const why = typeof b?.why === "string" && /^[a-z0-9_]{1,40}$/.test(b.why) ? b.why : null;
    const src = typeof b?.source === "string" && /^[a-z]{2,16}$/.test(b.source) ? b.source : "file";
    if (b?.status === "cancelled" && why && allow(`${auth.user.id}:import-stop-log`, 20, 3_600_000)) {
      /* عطلٌ لم ينبّه له أحد (مهلةٌ قُطع فيها الطلب، شبكة، رفضٌ) ⇐ ينبّه المديرين؛ و٥٠٠ نبّه له بابُ الكتابة نفسُه فيُكتب فقط (لا تنبيهان) */
      if (why.startsWith("err_") && !why.startsWith("err_500_")) notifyLinkFailure({ what: "file", code: "stop", hands: true }, { log: true, note: `${src}_${why}`, user: auth.user.id });
      else logImportStop(src, why);
    }
    return ok({ done: true }, ["home", "me:library", "me:stats", "me:reports", "me:ratings", "me:diary", "me:invites", "me:titles"]);
    /* 🆕 T735 — `named`: مفتوحٌ لمن في الترحيب وقد حفظ اسمَه — صفحةُ «استورد سجلّك» تكتب في مكتبته قبل الختم */
  }, { open: "named" });
}
