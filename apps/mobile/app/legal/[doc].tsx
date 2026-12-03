import React from "react";
import { useLocalSearchParams } from "expo-router";
import { ErrorBoundary } from "../../src/ErrorBoundary";
import { SettingsSplit } from "../../src/settings/SettingsSplit";
import { useLayout } from "../../src/layout";
import { useApp } from "../../src/state";

/**
 * `/legal/[doc]` — الخصوصيّةُ والشروطُ أصليّتين («لا ويب في التطبيق» ٢). **مسارٌ مستقلٌّ لا قسمٌ في الإعدادات**: شاشةُ الدخول
 * تفتحه قبل أيِّ جلسة، و«عن Loopz» بعدها — شاشةٌ واحدةٌ للبابين.
 * 🆕 T752 (الصورةُ المعتمدة r15-legal) — على الآيباد ومع جلسةٍ يُرسم داخل تقسيم الإعدادات و«عن Loopz» مضاءٌ؛ وقبل الجلسة (شاشةُ الدخول)
 * والجوالُ صفحةٌ كاملةٌ كما كان — قائمةُ الإعدادات لا معنى لها بلا حساب. **والشجرةُ واحدةٌ** (`split`): الصفحةُ لا يُعاد تركيبُها حين تصل
 * الجلسة أو تعبر النافذةُ ٧٠٠ (فلا جلبَ مرّتين ولا وميض).
 */
export default function Legal() {
  const { doc } = useLocalSearchParams<{ doc: string }>();
  const { tablet } = useLayout();
  const { me } = useApp();
  return (
    <ErrorBoundary screen="settings">
      <SettingsSplit initial={doc === "terms" ? "legal-terms" : "legal-privacy"} split={tablet && !!me} />
    </ErrorBoundary>
  );
}
