import { timingSafeEqual } from "node:crypto";

/**
 * ====== من يحقّ له تشغيلُ الجدولة — T794 ======
 *
 * Vercel يرسل مع كلِّ تشغيلٍ مجدول ترويسةَ `Authorization: Bearer <CRON_SECRET>` (القيمةُ في متغيّرات المشروع، يضعها أحمد بيده —
 * سرٌّ لا يمرّ بنا). **بلا قيمةٍ مضبوطة لا يجري شيء** (يُرفض كلُّ نداء): مسارٌ مفتوحٌ بلا سرٍّ يشغّله أيُّ أحدٍ متى شاء.
 * المقارنةُ بزمنٍ ثابت (`timingSafeEqual`) فلا يُستدلّ على السرّ حرفاً حرفاً من زمن الرفض.
 *
 * دالّةٌ خالصةٌ تأخذ الترويسةَ والسرّ — تُختبر وحدَها (`cronAuth.test.ts`).
 */
export function cronAllowed(authorization: string | null, secret: string | undefined): boolean {
  if (!secret || secret.length < 16 || !authorization) return false;
  const want = Buffer.from(`Bearer ${secret}`);
  const got = Buffer.from(authorization);
  return got.length === want.length && timingSafeEqual(got, want);
}
