import { redirect } from "next/navigation";
import { getUser } from "@/lib/data";
import { getT } from "@/lib/locale";
import { SettingsPageLayout } from "@/components/settings/SettingsPageLayout";
import { SettingsGroup } from "@/components/settings/SettingsGroup";
import { SettingsRow } from "@/components/settings/SettingsRow";
import { HelpTourRows } from "@/components/settings/HelpTourRows";
import { SUPPORT_EMAIL } from "@/core/support";

/**
 * المساعدةُ والملاحظات — **بابٌ واحدٌ لأنه الباب الوحيد الموجود**
 * (D-462).
 *
 * ⚠️ **والبريدُ ليس مخترعاً هنا**: 🆕 T790 — بريدُ الدعم الرسميّ (`core/support`)،
 * وهو نفسُه في صفحة حذف الحساب والتطبيق؛ وبريدُ «الشروط» و«الخصوصية»
 * عنوانٌ قانونيٌّ مستقلّ (`LEGAL_CONTACT`). **ولا مركزَ مساعدةٍ يُدَّعى**
 * قبل أن يُكتب.
 */
export default async function Page() {
  const user = await getUser();
  if (!user) redirect("/login");
  const { locale, t } = await getT();

  return (
    <SettingsPageLayout title={t.setHelp}>
      {/* التعرّف على التطبيق — الجولة تُعاد من هنا في أي وقت (شرطها)،
          والتلميحاتُ المطفأة تُعاد من جارتها. سطحان لا سطح: الجولة
          رحلةٌ عبر الصفحات، والتلميح سطرٌ في صفحته. */}
      <SettingsGroup tiles label={t.helpLearnGroup}>
        <HelpTourRows locale={locale} />
      </SettingsGroup>

      <SettingsGroup tiles label={t.helpSupportGroup}>
        <SettingsRow
          href={`mailto:${SUPPORT_EMAIL}`}
          icon="mail"
          title={t.setHelpContact}
          /* 🆕 T790 — العنوانُ نفسُه يُقرأ تحت الصفّ (أحمد: «أعد صياغتها بطريقة رسمية وحط الإيميل») */
          subtitle={SUPPORT_EMAIL}
        />
      </SettingsGroup>
    </SettingsPageLayout>
  );
}
