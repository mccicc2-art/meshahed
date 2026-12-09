import { NextRequest } from "next/server";
import { handle, limited, fail } from "@/lib/v1";
import { ok } from "@/core/contracts/result";
import { parseShortKey, type ResolvedLink } from "@/core/shareLink";
import { getProfileByUsername } from "@/lib/data";
import { listByPrefix } from "@/lib/shortResolve";

/**
 * ====== 🆕 T884 — `GET /api/v1/links/resolve?s=<ما بعد /s/>` — الرابطُ القصيرُ ⇐ معرّفُه الكامل للتطبيق ======
 *
 * **لماذا** (أحمد ٩ ديسمبر، بعد تسجيلٍ يُري أنّ رابطَ القائمة من واتساب يفتح الويبَ داخل التطبيق: «في التطبيق يفتح صفحات التطبيق
 * فقط»): الشاشاتُ الأصليّةُ تحتاج معرّفاً كاملاً — قائمةٌ بأحرفها الستّةِ والثلاثين، ومراجعةٌ بمعرّف صاحبها — والرابطُ القصيرُ يحمل
 * أوّلَ عشرةِ أحرفٍ من القائمة واسمَ صاحب المراجعة. التحويلُ كان عند الخادم وحدَه (`app/s/[...key]`)، فلم يكن أمام التطبيق إلّا
 * أن يفتح الموقعَ كلَّه. الآن **المفتاحُ يُقرأ بالقارئ نفسِه** (`parseShortKey`) **والتحويلُ بالقارئ نفسِه** (`listByPrefix` · `getProfileByUsername`).
 *
 * 🔑 **عامّةٌ بلا جلسة** (`open: true`): الرابطُ يصل من لم يُتمّ الترحيب، ولا يكشف إلّا ما تكشفه معاينةُ `/s/` للزائر — قائمةٌ معلنة،
 * وملفٌّ يراه الزائر. **والخاصُّ `not_found`** كأنّه لم يكن. وما يُفتح بعدها تحرسه شاشتُه (RLS) لا هذه النقطة.
 * مفتاحُ العمل والملفّ والإحصائيّات لا يمرّ هنا: يكفيها الاسمُ في التطبيق نفسِه (`siteLinkOf`).
 */
export async function GET(req: NextRequest) {
  return handle(
    async () => {
      const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";
      const lim = limited(`v1:links:resolve:${ip}`, 60, 60_000);
      if (lim) return lim;
      const raw = req.nextUrl.searchParams.get("s") ?? "";
      if (!raw || raw.length > 120) return fail("invalid_input");
      const key = parseShortKey(raw.split("/"));
      if (key?.kind === "list") {
        const id = await listByPrefix(key.prefix);
        if (!id) return fail("not_found");
        return ok<ResolvedLink>({ kind: "list", id });
      }
      if (key?.kind === "review") {
        const p = await getProfileByUsername(key.who).catch(() => null);
        if (!p?.id) return fail("not_found");
        return ok<ResolvedLink>({ kind: "review", type: key.type, id: key.id, user: p.id });
      }
      return fail("invalid_input");
    },
    { open: true },
  );
}
