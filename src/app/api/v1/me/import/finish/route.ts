import { notifyLinkFailure } from "@/lib/push";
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
      if (!["غير مسجّل", "طلبات كثيرة", "مدخل غير صالح", "لم يُعرض بعد"].some((w) => msg.includes(w))) notifyLinkFailure({ what: "file", code: "finish", hands: true }, { log: true });
      throw e;
    }
    /* ثلاثون سطراً في اليوم سقفٌ — كما في فعل الويب */
    if (body && allow(`${auth.user.id}:import-run-log`, 30, 86_400_000)) await recordImportRun(auth.user.id, body, "app");
    return ok({ done: true }, ["home", "me:library", "me:stats", "me:reports", "me:ratings", "me:diary", "me:invites", "me:titles"]);
    /* 🆕 T735 — `named`: مفتوحٌ لمن في الترحيب وقد حفظ اسمَه — صفحةُ «استورد سجلّك» تكتب في مكتبته قبل الختم */
  }, { open: "named" });
}
