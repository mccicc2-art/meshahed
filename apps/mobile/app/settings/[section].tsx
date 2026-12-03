import React from "react";
import { useLocalSearchParams } from "expo-router";
import { ErrorBoundary } from "../../src/ErrorBoundary";
import { AppearanceScreen } from "../../src/settings/AppearanceScreen";
import { MENU_SECTIONS, SCREENS } from "../../src/settings/sections";
import { SettingsSplit } from "../../src/settings/SettingsSplit";
import { useLayout } from "../../src/layout";

/**
 * `/settings/[section]` — صفحةٌ لكلِّ قسم كما في الويب (D-462: الرابطُ يقول أين أنت،
 * والرجوعُ يعني الرجوع). V-B (D-1356) — وإن سقطت فرسالةٌ و«حاول مجدداً» يعيد تركيبَها؛ لا صفحةَ ويبٍ بديلة.
 * 🆕 T729 — على الآيباد قسمُ القائمة يُفتح **بجانب القائمة** (`SettingsSplit`)؛ والخريطةُ انتقلت إلى `src/settings/sections.tsx`.
 */
export default function SettingsSection() {
  const { section } = useLocalSearchParams<{ section: string }>();
  const { tablet } = useLayout();
  const key = String(section) as keyof typeof SCREENS;
  if (tablet && MENU_SECTIONS.has(key)) {
    return (
      <ErrorBoundary screen="settings">
        <SettingsSplit initial={key} />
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
