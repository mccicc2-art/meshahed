import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { PartnerYoutube } from "@/core/partnerWords";

/**
 * 🆕 T921 — **التقديمُ إلى Loopz Partners بقناة يوتيوب** (أحمد ١١ ديسمبر «٢ب»: رمزٌ في وصف القناة يُراجَع بالعين؛ «إذا دخلت
 * اليوتيوب يسقط شرط تويتر»). فعلٌ واحدٌ للويب (`invites/page.tsx`) والتطبيق (`/api/v1/me/partner/youtube`).
 *
 * 🔑 الحكمُ كلُّه في `apply_partner_youtube` (الهجرة ٣٢٤): روابطُ القناة وحدها، والرمزُ يُولَّد هناك ويبقى لمن أعاد التقديم بالقناة
 *    نفسِها، والشريكُ القائمُ يُرفض. هنا ترجمةُ الرفض إلى مفتاحٍ يعرفه المنادي.
 */
export type YoutubeApplyError = "invalid_channel" | "already_partner" | "not_signed_in" | "failed";

export async function applyPartnerYoutube(channel: string): Promise<{ ok: true; code: string } | { ok: false; error: YoutubeApplyError }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("apply_partner_youtube", { p_channel: String(channel ?? "").trim().slice(0, 300) });
  if (error) {
    const m = error.message ?? "";
    if (m.includes("youtube_channel_invalid")) return { ok: false, error: "invalid_channel" };
    if (m.includes("already_partner")) return { ok: false, error: "already_partner" };
    if (m.includes("not_signed_in")) return { ok: false, error: "not_signed_in" };
    console.error("[partner-youtube]", error);
    return { ok: false, error: "failed" };
  }
  return { ok: true, code: String(data ?? "") };
}

type MyApp = { source?: string; verify_code?: string | null; channel_url?: string } | null;

/**
 * صفُّ طلبي — قراءةُ صفّي بحكم RLS (`read own partner application` هي السياسةُ الوحيدة على الجدول، فلا يرى العضوُ إلّا صفَّه).
 * ⚖️ لا `eq(user_id)`: هويّةُ القارئ رحلةٌ أخرى، والسياسةُ هي الحارس. إن أُضيفت يوماً سياسةُ قراءةٍ للإدارة صار المديرُ يرى صفوفاً
 * فيعيد `maybeSingle` خطأً ⇒ لا شيء (لا رمزَ غيره) — الفشلُ صامتٌ آمن. قبل الهجرة ٣٢٤ لا عمودَ ⇒ لا شيء.
 */
async function myApplication(): Promise<MyApp> {
  try {
    const { data } = await (await createClient())
      .from("partner_applications")
      .select("source, verify_code, channel_url")
      .maybeSingle();
    return data as MyApp;
  } catch {
    return null;
  }
}

/** طلبي بقناة يوتيوب قيد المراجعة: الرابطُ والرمز */
export async function getMyYoutubeApplication(): Promise<PartnerYoutube | null> {
  const r = await myApplication();
  return r?.source === "youtube" && r.verify_code ? { channel: r.channel_url ?? "", code: r.verify_code } : null;
}

/**
 * هل دخل شراكتَه بقناة يوتيوب؟ — توثيقُ X لا يُطلب منه في استكمال الشريك («إذا دخلت اليوتيوب يسقط شرط تويتر»)، كشريك Gold.
 */
export async function partnerViaYoutube(): Promise<boolean> {
  return (await myApplication())?.source === "youtube";
}
