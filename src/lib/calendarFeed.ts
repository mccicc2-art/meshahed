import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { FollowRow } from "@/lib/data";

/**
 * 🆕 T621 (س٧٢ «أ») — **رمزُ اشتراك التقويم ومصدرُ مواعيده** (الهجرة ٢٧٩).
 *
 * تطبيقُ التقويم يجلب الرابطَ بلا جلسة، فالرابطُ يحمل رمزاً سرّيّاً (١٩٢ بتّاً) لكلِّ عضو، والدالّتان وحدهما تمسّان الجدول:
 * `calendar_feed_token` للعضو الداخل (يُنشأ عند أوّل طلب، و`rotate` يبدّله فيموت الرابطُ القديم)، و`calendar_feed` للرابط —
 * منطقتُه الزمنيّة وأعمدةُ مكتبته التي يقرؤها التقويمُ وحدها (تاريخٌ وعنوان، لا تقييمٌ ولا تقدّم).
 */
export async function calendarFeedToken(rotate = false): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("calendar_feed_token", { p_rotate: rotate });
  return error || typeof data !== "string" ? null : data;
}

/** `null` = رمزٌ مجهول (يُخدم تقويماً فارغاً)؛ وخطأُ القاعدة **يُرمى** فيجيب المسارُ ٥٠٣ ويُبقي التقويمُ نسختَه الأخيرة — لا يفرّغها */
export async function calendarFeedSource(token: string): Promise<{ tz: string | null; follows: FollowRow[] } | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("calendar_feed", { p_token: token });
  if (error) throw new Error("calendar_feed_failed");
  if (!data || typeof data !== "object") return null;
  const d = data as { tz?: unknown; follows?: unknown };
  return { tz: typeof d.tz === "string" ? d.tz : null, follows: Array.isArray(d.follows) ? (d.follows as FollowRow[]) : [] };
}

/**
 * هل في القاعدة دالّتا الهجرة ٢٧٩؟ — بطاقةُ «أضف تقويمك» لا تُرسم قبلها (ضغطةٌ تنتهي بخطأٍ أسوأُ من غيابها)، فتظهر وحدها بعد
 * تنفيذ الهجرة بلا نشرٍ ثانٍ. رمزٌ قصيرٌ لا يطابق شيئاً (`length = 48` في الدالّة) فالنداءُ لا يقرأ صفّاً؛ «نعم» تبقى في ذاكرة
 * الخادم، و«لا» تُعاد بعد عشر دقائق.
 */
let ready: { ok: boolean; at: number } | null = null;
export async function calendarFeedReady(): Promise<boolean> {
  if (ready && (ready.ok || Date.now() - ready.at < 600_000)) return ready.ok;
  const supabase = await createClient();
  const { error } = await supabase.rpc("calendar_feed", { p_token: "" });
  /* «لا» تُعاد بعد دقيقة لا عشر: خطأٌ عابرٌ لا يُخفي البطاقةَ طويلاً */
  ready = { ok: !error, at: Date.now() - (error ? 540_000 : 0) };
  return ready.ok;
}

/** الرمزُ ٤٨ حرفاً سداسيّاً — وما سواه يُرفض قبل أيِّ نداء */
export const FEED_TOKEN = /^[0-9a-f]{48}$/;

/** رابطا الاشتراك: `https` (تقويم Google وأيُّ تطبيق) و`webcal` (آيفون يفتح «اشتراك» مباشرةً) */
export function feedUrls(origin: string, token: string, locale: "ar" | "en"): { url: string; webcal: string } {
  const url = `${origin}/api/v1/cal/${token}.ics${locale === "en" ? "?l=en" : ""}`;
  return { url, webcal: url.replace(/^https?:/, "webcal:") };
}
