import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getT, getLocale } from "@/lib/locale";
import { getUser } from "@/lib/data";
import { buttonClass } from "@/components/ui/Button";
import { PartnerIntro } from "@/components/partners/PartnerIntro";
import { partnerWords, PARTNERS_PATH } from "@/core/partnerWords";

/**
 * 🆕 T853 — **صفحةُ Loopz Partners العامّة** (`loopztv.com/partners`) — أحمد ٨ ديسمبر: «وين صفحة التقديم؟ ابغا يكون فيها رابط مشاركة
 * بحيث ارسلها على صناع المحتوى يدخلون له مباشرة من الرابط ويقدمون» ثمّ «الصفحة تفتح له نفس الصفحة بالتطبيق في حال انه مثبت».
 *
 * - **الزائرُ يقرأ بلا حساب** (`guestOpen` في `proxy.ts`): الوجهُ نفسُه الذي في تبويب الشركاء (`PartnerIntro`)، وخطواتُ التقديم الثلاث
 *   بدل «كيف يعمل» — الدخولُ وتوثيقُ X شرطان لا يعرفهما صانعُ محتوى لم يرَ Loopz، فيُقالان قبل أن يضغط.
 * - **«قدّم الآن»** ⇐ الدخولُ بـGoogle ثمّ العودةُ هنا ⇐ **والداخلُ يُحوَّل إلى تبويب الشركاء نفسِه** — حالُه الحقيقيّةُ هناك (نموذجٌ أو
 *   شرطٌ ناقص أو طلبٌ قيد المراجعة أو لوحتُه)، لا نسخةٌ ثانيةٌ من آلة الحالات.
 * - **في التطبيق**: يتعلّم التطبيقُ قراءةَ الرابط في هذا التحديث (`+native-intent` ← شاشةُ الشركاء الأصليّة)، ويُعلَن للآيفون
 *   (`APP_LINK_PATHS`) في الإصدار التالي بعد أن يصل التحديث — وإلّا رأت نسخةٌ قديمةٌ «Unmatched Route». وأندرويد مع البناء المدفوع
 *   القادم (مرشّحُ النيّة في `app.json`). حتى ذلك يفتح الرابطُ هذه الصفحة.
 */
export async function generateMetadata(): Promise<Metadata> {
  const w = partnerWords(await getLocale());
  return {
    title: w.metaTitle,
    description: w.metaDescription,
    alternates: { canonical: PARTNERS_PATH },
    openGraph: { type: "website", url: PARTNERS_PATH, title: w.metaTitle, description: w.metaDescription },
    twitter: { card: "summary_large_image", title: w.metaTitle, description: w.metaDescription },
  };
}

const TAB = "/profile/settings/invites?tab=partners";

export default async function PartnersPage() {
  const user = await getUser();
  if (user) redirect(TAB);
  const { locale, t } = await getT();
  const w = partnerWords(locale);
  const apply = `/login?next=${encodeURIComponent(PARTNERS_PATH)}`;

  return (
    <article className="mx-auto max-w-xl space-y-6 pb-10" dir={locale === "en" ? "ltr" : "rtl"}>
      <PartnerIntro
        t={t}
        locale={locale}
        kicker={w.kicker}
        hint={w.applyHint}
        cta={
          <Link href={apply} className={buttonClass({ size: "lg", full: true })}>
            {w.applyNow}
          </Link>
        }
        steps={{
          title: w.stepsTitle,
          rows: [
            [w.stepLogin, w.stepLoginSub],
            [w.stepX, w.stepXSub],
            [w.stepSend, w.stepSendSub],
          ],
        }}
      />
    </article>
  );
}
