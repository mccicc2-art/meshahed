import React from "react";
import { ErrorBoundary } from "../../src/ErrorBoundary";
import { SettingsIndexScreen } from "../../src/settings/SettingsIndexScreen";
import { SettingsSplit } from "../../src/settings/SettingsSplit";
import { useLayout } from "../../src/layout";
import { useLocalSearchParams } from "expo-router";
import { MENU_SECTIONS, type SettingsSection } from "../../src/settings/sections";

/** `/settings` — فهرسُ الإعدادات أصليّاً (Phase 11-I). V-B (D-1356) — وإن سقطت فرسالةٌ و«حاول مجدداً» يعيد تركيبَها؛ لا صفحةَ ويبٍ بديلة.
 *  🆕 T729 — على الآيباد القائمةُ وأوّلُ أقسامها («المظهر واللغة») جنباً إلى جنب (التصميمُ المعتمد) */
export default function Settings() {
  const { tablet } = useLayout();
  /* T729 — القسمُ المفتوح في الرابط (`?section=`) يبقى حين تضيق النافذةُ ثمّ تتّسع */
  const { section } = useLocalSearchParams<{ section?: string }>();
  const initial = section && MENU_SECTIONS.has(section) ? (section as SettingsSection) : "appearance";
  return (
    <ErrorBoundary screen="settings">
      {tablet ? <SettingsSplit initial={initial} /> : <SettingsIndexScreen />}
    </ErrorBoundary>
  );
}
