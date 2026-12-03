import React from "react";
import { useLocalSearchParams } from "expo-router";
import { ErrorBoundary } from "../../src/ErrorBoundary";
import { AppearanceScreen } from "../../src/settings/AppearanceScreen";
import { SCREENS, SPLIT_SECTIONS } from "../../src/settings/sections";
import { SettingsSplit } from "../../src/settings/SettingsSplit";
import { useLayout } from "../../src/layout";

/**
 * `/settings/[section]` — صفحةٌ لكلِّ قسم كما في الويب (D-462: الرابطُ يقول أين أنت،
 * والرجوعُ يعني الرجوع). V-B (D-1356) — وإن سقطت فرسالةٌ و«حاول مجدداً» يعيد تركيبَها؛ لا صفحةَ ويبٍ بديلة.
 * 🆕 T729 — على الآيباد قسمُ القائمة يُفتح **بجانب القائمة** (`SettingsSplit`)؛ والخريطةُ انتقلت إلى `src/settings/sections.tsx`.
 * 🆕 T752 — والصفحاتُ التي تُفتح من الأقسام (المساعدة · المميزات · التوثيق · الداعمون · المكافآت · تخصيص الرئيسيّة) داخل التقسيم أيضاً
 * (`SPLIT_SECTIONS`)، **وشجرتُها واحدةٌ في العرضين** (`split`): تجاوزُ ٧٠٠ بـSplit View لا يُعيد تركيبَ القسم فلا تضيع تعديلاتُه.
 */
export default function SettingsSection() {
  const { section } = useLocalSearchParams<{ section: string }>();
  const { tablet } = useLayout();
  const key = String(section) as keyof typeof SCREENS;
  if (SPLIT_SECTIONS.has(key)) {
    return (
      <ErrorBoundary screen="settings">
        <SettingsSplit initial={key} split={tablet} />
      </ErrorBoundary>
    );
  }
  const Screen = SCREENS[key] ?? AppearanceScreen;
  return (
    <ErrorBoundary screen="settings">
      <Screen />
    </ErrorBoundary>
  );
}
