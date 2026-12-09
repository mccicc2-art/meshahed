import { listIdRange } from "@/core/shareLink";
import { createServiceClient } from "@/lib/supabase/service";

/**
 * 🆕 T884 — **تحويلُ الأحرف العشرة إلى معرّف القائمة** (انتقل من `app/s/[...key]/route.ts` إلى هنا ليقرأه المساران معاً:
 * مسارُ المعاينة القصير ونقطةُ `links/resolve` للتطبيق — **قارئان لمفتاحٍ واحد ينفصلان عند أوّل تعديل**).
 * العامّةُ وحدَها: قائمةٌ خاصّةٌ لا يُكشف وجودُها من حرفٍ عشريّ.
 */
export async function listByPrefix(prefix: string): Promise<string | null> {
  const range = listIdRange(prefix);
  if (!range) return null;
  try {
    const db = await createServiceClient();
    const { data } = await db
      .from("user_lists")
      .select("id")
      .eq("is_public", true)
      .gte("id", range.lo)
      .lte("id", range.hi)
      .order("created_at", { ascending: true })
      .limit(1);
    const id = (data?.[0] as { id?: string } | undefined)?.id;
    return typeof id === "string" ? id : null;
  } catch {
    return null;
  }
}
