import { notFound } from "next/navigation";
import { getAmAdmin } from "@/lib/data";
import { AdminNotice } from "@/components/admin/AdminNotice";
import { PartnerApplications } from "./applications";
import { PartnerPayouts } from "./payouts";
import { VerifyRequests } from "./verify";
import { PartnerList } from "./list";

export const dynamic = "force-dynamic";

/**
 * 🆕 **قسمُ «الشركاء والتوثيق»: ثلاثةُ طوابيرَ في صفحةٍ واحدة** (المهمّة ٨٢٩ · مراجعةُ الأقسام، أحمد ٧ ديسمبر: «ما يكون
 * داخلها تبويبات زيادة»).
 *
 * 🔴 **ما كان**: ثلاثُ صفحاتٍ (`/admin/partners` · `/admin/payouts` · `/admin/verify`) يصل بينها صفُّ رقائقَ (`PartnerTabs`) —
 * تبويباتٌ داخل تبويبٍ داخل تبويب، لطوابيرَ فارغةٍ أغلبَ الأيّام. الآن بعضُها تحت بعض، وكلٌّ بعنوانه.
 *
 * 🔑 **والأفعالُ والقراءاتُ لم تتغيّر**: كلُّ طابورٍ ملفُّه بفعله وقراءته كما كان، وفعلُه يعود إلى هنا مع `at`. والإشعارُ واحدٌ
 * في رأس الصفحة باسم طابوره: الصفحةُ تعود إلى أعلاها بعد الفعل، وإشعارٌ فوق الطابور الثالث يقع تحت الشاشة فيُقرأ الخطأُ نجاحاً.
 * والعنوانان القديمان تحويلٌ إلى هنا، وكلُّ طابورٍ له مرساة (`#payouts` · `#verify`) لمن يأتيه برابط.
 */
const QUEUE_AR: Record<string, string> = { list: "الشركاء", apps: "طلبات الشراكة", payouts: "طلبات التحويل", verify: "طلبات التوثيق" };

export default async function AdminPartnersPage({
  searchParams,
}: {
  searchParams: Promise<{ at?: string; err?: string; ok?: string }>;
}) {
  const admin = await getAmAdmin();
  if (!admin) notFound();
  const sp = await searchParams;

  return (
    <div className="space-y-8">
      <h1 className="text-22 font-bold">الشركاء والتوثيق</h1>
      {sp.err || sp.ok ? (
        <div className="space-y-1">
          {sp.at && QUEUE_AR[sp.at] ? <p className="text-12 text-muted">{QUEUE_AR[sp.at]}</p> : null}
          <AdminNotice err={sp.err} ok={sp.ok} />
        </div>
      ) : null}
      {/* 🆕 T853 — الشركاءُ أنفسُهم ورابطُ التقديم قبل طوابير الطلبات */}
      <PartnerList />
      <PartnerApplications />
      <PartnerPayouts />
      <VerifyRequests />
    </div>
  );
}
