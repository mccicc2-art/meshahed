import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BackHandler, Platform, View } from "react-native";
import { useNavigation, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useApp } from "../state";
import { Button, Text, TopBar } from "../ui";
import { Sheet } from "../library/Sheet";
import { useLayout } from "../layout";
import { ErrorBoundary } from "../ErrorBoundary";
import { SettingsIndexScreen } from "./SettingsIndexScreen";
import { SettingsPane, type SettingsPaneCtx } from "./ui";
import { SCREENS, type SettingsSection } from "./sections";

/**
 * ====== 🆕 T729 — الإعداداتُ على الآيباد: القائمةُ بجانب القسم (التصميمُ المعتمد، المرحلة الثالثة «ج») ======
 *
 * شريطٌ واحدٌ «الإعدادات» برجوعه فوق لوحتين: القائمةُ في جهة البداية (ربعُ النافذة تقريباً، ٣٠٠–٣٨٠) والقسمُ بجانبها. لمسُ صفٍّ في القائمة
 * **يبدّل القسمَ في مكانه** (حالةٌ لا مسار): الرجوعُ يخرج من الإعدادات كلِّها كما يتوقّع من يرى لوحتين، لا يمشي على كلِّ قسمٍ فتحه.
 * الصفحاتُ نفسُها تُرسم في اللوحتين (`SettingsScreen` يقرأ `SettingsPane` فيسقط شريطَه) — لا نسخةٌ ثانيةٌ من أيِّ قسم.
 * ⚖️ قسمٌ يحرس تعديلاتٍ لم تُحفظ (تعديلُ الملف والودجت): رجوعُ الشريط يمرّ على رجوعه الحارس (`onBack`) فيسأل قبل أن يغادر،
 *    وتبديلُ القسم من القائمة يسأل السؤالَ نفسَه بكلماته (`unsaved`) قبل أن يبدّل — لا تُرمى تعديلاتٌ بلا سؤال.
 * والقسمُ المفتوح في رابط الصفحة (`?section=`) فيبقى حين تضيق النافذةُ تحت ٧٠٠ ثمّ تتّسع.
 */
export function SettingsSplit({ initial }: { initial: SettingsSection }) {
  const { t, tokens } = useApp();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { width } = useLayout();
  const [section, setSection] = useState<SettingsSection>(initial);
  const guard = useRef<(() => void) | null>(null);
  const dirty = useRef(false);
  const [pending, setPending] = useState<SettingsSection | null>(null);
  /* القسمُ في الرابط؛ و`widget` (تخطيطٌ فتحه رابطٌ إلى الودجت) يسقط حين يُبدَّل القسم فلا يعود مع فتحه ثانيةً */
  const navigation = useNavigation();
  const show = useCallback(
    (s: SettingsSection) => {
      setSection(s);
      /* شاشتُنا نفسُها لا ما في القمّة (`router.setParams` يكتب في القمّة) */
      navigation.setParams({ section: s, widget: undefined } as never);
    },
    [navigation],
  );
  const back = useCallback(() => {
    if (guard.current) return guard.current();
    if (router.canGoBack()) router.back();
    else router.replace("/web");
  }, [router]);
  useEffect(() => {
    if (Platform.OS !== "android") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      back();
      return true;
    });
    return () => sub.remove();
  }, [back]);
  const menu = useMemo<SettingsPaneCtx>(
    () => ({
      role: "menu",
      active: section,
      pick: (s) => {
        if (s === section) return;
        if (dirty.current) setPending(s as SettingsSection);
        else show(s as SettingsSection);
      },
    }),
    [section, show],
  );
  const detail = useMemo<SettingsPaneCtx>(() => ({ role: "detail", guard, dirty }), []);
  const Screen = SCREENS[section];
  const menuW = Math.round(Math.min(380, Math.max(300, width * 0.28)));
  return (
    <View style={{ flex: 1, backgroundColor: tokens.bg, paddingTop: insets.top }}>
      <TopBar title={t.settingsNavHeading} onBack={back} backLabel={t.closeLabel} />
      <View style={{ flex: 1, flexDirection: "row", borderTopWidth: 1, borderTopColor: tokens.divider }}>
        <View style={{ width: menuW, borderEndWidth: 1, borderEndColor: tokens.divider }}>
          <SettingsPane.Provider value={menu}>
            <SettingsIndexScreen />
          </SettingsPane.Provider>
        </View>
        <View style={{ flex: 1 }}>
          <SettingsPane.Provider value={detail}>
            {/* المفتاحُ القسمُ: كلُّ قسمٍ يبدأ بحالته من جديد، وسقوطُ قسمٍ لا يُسقط القائمة */}
            <ErrorBoundary key={section} screen="settings">
              <Screen />
            </ErrorBoundary>
          </SettingsPane.Provider>
        </View>
      </View>
      {pending ? (
        /* السؤالُ نفسُه الذي يسأله القسمُ برجوعه (كلماتُ `ProfileScreen`): أكمل التعديل · تجاهل وانتقل */
        <Sheet title={t.setUnsavedTitle} placement="center" onClose={() => setPending(null)}>
          <Text size={14} muted style={{ lineHeight: 21 }}>{t.setUnsavedBody}</Text>
          <View style={{ flexDirection: "row", gap: 10, marginTop: 16 }}>
            <Button label={t.setKeepEditing} variant="ghost" style={{ flex: 1 }} onPress={() => setPending(null)} />
            <Button
              label={t.setDiscard}
              variant="danger"
              style={{ flex: 1 }}
              onPress={() => {
                const s = pending;
                setPending(null);
                dirty.current = false;
                show(s);
              }}
            />
          </View>
        </Sheet>
      ) : null}
    </View>
  );
}
