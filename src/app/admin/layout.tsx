import { notFound } from "next/navigation";
import { getAmAdmin } from "@/lib/data";
import { getAdminNavCounts, getAdminPulse } from "@/lib/admin";
import { getCommandBoard, getReleaseQueue } from "@/lib/command";
import { getLiveInbox } from "@/lib/adminLive";
import { getAdminLinkFailureCounts } from "@/lib/linkFailures";
import { AdminSections } from "@/components/admin/AdminSections";
import { countDecisions, type AdminStatusInput } from "@/core/adminNav";

/**
 * 🆕 **غلافُ الإدارة الواحد** (D-923، حكمُ أحمد: «تحتاج تحسيناً وترتيباً
 * بحيث تسهّل المتابعة وفيها كل شيء»).
 *
 * 🔴 **ما كان**: سبعُ صفحاتٍ **كلٌّ تبني قشرتَها بيدها** — حارسٌ مكرَّرٌ سبعَ
 * مرّات، وعرضان مختلفان (`2xl` في خمسٍ و`3xl` في اثنتين)، **وحشوٌ مزدوج**
 * (`px-4 py-8` داخلَ `main` التي تحمل `px-4 pt-6` أصلاً) فالإدارةُ وحدَها
 * كانت أضيقَ من التطبيق كلِّه، **ولا رابطَ بينها البتّة.**
 *
 * 🔑 **والغلافُ يحرس ولا يكفي وحدَه**: الحارسُ هنا للمسار، **وحرّاسُ القاعدة
 * (`am_admin()` في جسم كلِّ دالّة) هم الحكم** (D-011) — **غلافُ Next لا يحمي
 * فعلاً على الخادم**، فحارسُ كلِّ صفحةٍ يبقى مكانه. **والنداءان يصيران واحداً**
 * لأنّ `getAmAdmin` مغلَّفةٌ بـ`cache()` — طلبٌ واحدٌ، رحلةٌ واحدة.
 *
 * ⚖️ **ولا حشوَ ولا عرضَ هنا إلا `max-w-3xl`**: `main` تحمل الحشوَ للتطبيق
 * كلِّه (`layout.tsx`)، **وصفحةُ مشغّلٍ كثيفةُ الأرقام تُقرأ أضيقَ من الشبكة**
 * — وهو القرارُ الوحيدُ الذي يستحقّ سطراً.
 */
export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await getAmAdmin();
  if (!admin) notFound();
  /* 🆕 ٨٢٩ — سطرُ كلِّ قسمٍ يكتب حالَه، فالغلافُ يقرأ أربعَ قراءاتٍ معاً بدل واحدة. كلُّها `cache()`: الصفحةُ التي تقرأ
     إحداها (المؤشّرات · غرفة القيادة) تشاركها الطلبَ نفسَه، والغلافُ لا يُعاد رسمُه عند التنقّل بين الأقسام */
  /* قراءتا المعاينة (اللوحة والطابور) مهلتُهما ثماني ثوانٍ في عميلها — والغلافُ فوق كلِّ قسم، فمعاينةٌ بطيئةٌ كانت ستحبس «الأعضاء»
     و«الروابط» خلفها. ثانيةٌ ونصفٌ ثمّ تُرسم سطورُ «القرارات» بلا حال (`null` ⇒ الاسمُ وحدَه)؛ والصفحةُ التي تحتاج اللوحةَ تنتظرها هي */
  const soon = <T,>(p: Promise<T | null>): Promise<T | null> =>
    Promise.race([p, new Promise<null>((r) => setTimeout(() => r(null), 1500))]);
  /* 🆕 ٨٤٣ — والمشاكلُ الحيّة معها (قراءتان من الإنتاج وواحدةٌ من المعاينة) بالمهلة نفسِها: شارةُ «القرارات» تعدّها، وسطرا
     «الاستقرار» و«الأداء والحماية» يكتبانها. `cache()` فالقسمُ الذي يعرضها يشارك الطلبَ نفسَه */
  const [counts, pulse, board, queue, live, linkFails] = await Promise.all([
    getAdminNavCounts(),
    getAdminPulse(),
    soon(getCommandBoard()),
    soon(getReleaseQueue()),
    soon(getLiveInbox()),
    /* 🆕 ٩٨٠ — سطرُ «فشل الربط»: عدّان رخيصان من الإنتاج */
    soon(getAdminLinkFailureCounts()),
  ]);
  /* شكلٌ ناقصٌ من المعاينة يُعامل غياباً: الغلافُ يقرأ منه مصفوفتَين، وسقوطُه يُسقط كلَّ صفحات الإدارة */
  const okBoard = board && Array.isArray(board.items_open) && Array.isArray(board.agents) ? board : null;
  const status: AdminStatusInput = {
    counts,
    pulse: pulse
      ? {
          members: pulse.members.total,
          newToday: pulse.signups.today,
          activeToday: pulse.active.today,
          errors24h: pulse.errors.h24,
          paidNow: pulse.paid.now,
        }
      : null,
    /* سجلُّ التوجيهات لم يُقرأ = لا نعرف ما وُجّه فيه = لا عدد (لا شارةَ تعدّ ما وجّه فيه مرّتين) */
    decisions: countDecisions(okBoard, queue, live && live.canRaise ? live.pending.length : null, counts),
    /* قراءةٌ من الإنتاج تعذّرت لا تُكتب «لا مشاكل»: السطرُ يُرسم باسمه وحدَه */
    live: live
      ? {
          errors: live.errorsRead ? live.all.filter((p) => p.key.startsWith("err:")).length : null,
          health: live.healthRead ? live.all.filter((p) => p.key.startsWith("health:")).length : null,
          pending: live.pending.length,
        }
      : null,
    agents: okBoard ? { total: okBoard.agents.length, paused: okBoard.agents.filter((a) => a.paused).length } : null,
    linkFails,
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5" dir="rtl">
      <AdminSections status={status}>{children}</AdminSections>
    </div>
  );
}
