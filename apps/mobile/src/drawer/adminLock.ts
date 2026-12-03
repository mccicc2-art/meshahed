import * as LocalAuthentication from "expo-local-authentication";

/**
 * ====== 🆕 T600 — **قفلُ البصمة على بابِ الإدارة** (أحمد ٣ ديسمبر «أ»: صفُّ «الإدارة» في القائمة مقفولٌ بالبصمة، مع البناء 1.15.0) ======
 *
 * لماذا: الهاتفُ المفتوحُ في يد غير صاحبه يصل بلمستين إلى لوحةٍ توقف الحسابات وتكشف البلاغات. الحارسُ الحقيقيُّ باقٍ في الخادم
 * (غلافُ `/admin` و`am_admin` في كلِّ دالّة — D-011)؛ هذا قفلُ الجهاز فوقه، لا بديلٌ عنه.
 *
 * - **بصمةُ الوجه أو الإصبع، ورمزُ الجهاز بديلاً** (`disableDeviceFallback: false`): من تعطّلت بصمتُه يفتح برمزه — قفلٌ لا يحبس صاحبه.
 * - **جهازٌ بلا أيِّ قفلٍ لا يفتح** (`SecurityLevel.NONE`): لا شيءَ يُتحقّق به، فالسماحُ هناك يجعل القفلَ زينة.
 * - **كلُّ خطأٍ «لا»**: وحدةٌ أصليّةٌ غائبةٌ أو رفضٌ أو إلغاءٌ — يبقى الباب مقفولاً ويقول ذلك.
 * - 🆕 مراجعةُ T754: **الجهازُ بلا قفلٍ يُقال له ما يفعل** (`"nolock"`) بدل «لم يتم التحقق» الذي لا يدلّ على العلاج.
 */
export type AdminUnlock = "ok" | "denied" | "nolock";
export async function unlockAdmin(promptMessage: string, cancelLabel: string): Promise<AdminUnlock> {
  try {
    const level = await LocalAuthentication.getEnrolledLevelAsync();
    if (level === LocalAuthentication.SecurityLevel.NONE) return "nolock";
    const r = await LocalAuthentication.authenticateAsync({ promptMessage, cancelLabel, disableDeviceFallback: false });
    return r.success === true ? "ok" : "denied";
  } catch {
    return "denied";
  }
}
