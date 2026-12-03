import React from "react";
import { Linking, Platform } from "react-native";
import { useRouter } from "expo-router";
import { useApp } from "../state";
import { Text } from "../ui";
import { haptic } from "../haptics";
import { SettingsScreen, Group, Row, StatusPill, useSettingsPane } from "./ui";
import { themeById, themeName } from "@/core/themes";
import { STORE_REVIEW_URL } from "@/core/storeLinks";
import { useSettings, useOpenWeb } from "./api";

/**
 * ====== الإعداداتُ — الفهرسُ أصليّاً (Phase 11-I · I1) ======
 *
 * فهرسُ `profile/settings/page.tsx` صفّاً بصفّ وبترتيبه (D-462: فهرسٌ لا لوحة؛
 * D-555: لا بحثَ في الترويسة ولا بطاقةَ خطّة). **ما صار أصليّاً يُدفع شاشةً،
 * وما بقي ويباً بابٌ يفتح صفحتَه نفسَها** (D-932: الحساب/الحذف · الدعوات ·
 * الاستيراد · الفوترة · التوثيق · تعديلُ الملفّ · تخصيصُ الرئيسيّة — إلى I3).
 *
 * الخروجُ في صفٍّ وحدَه (مواصفةُ أحمد) — والفعلُ نفسُه: `POST /auth/signout` يرسله الغلافُ
 * (`shell.post` — D-1156، كان نموذجاً في الصفحة)؛ `web.tsx` يرى العنوانَ فيمسح الجلسةَ ويُنزل الشاشات.
 *
 * ⚖️ 🆕 T710 — **لا تكرارَ مع القائمة الجانبيّة، والترتيبُ بالعرف** (أحمد ٢ ديسمبر بلقطتي القائمة والإعدادات: «لو كل شي عندي في القائمة
 * بنحذفها من الإعدادات بحيث ما نبغا تكرار يشتت المستخدم» — «١أ ٢ب»، ثمّ «أ» ترتيبُ العرف). خرجت ستّة: بطاقةُ الحساب، الدعوات، تخصيصُ
 * الرئيسيّة، الربط، أرسل مشكلة، المساعدة — كلُّها في القائمة بالوجهة نفسِها، والإعداداتُ لا تُفتح إلّا منها (أو من رابطٍ في الويب)، فلا
 * يضيع طريقٌ إلى شيء. وبقيت ثلاثةٌ لها شبيهٌ هناك لأنّها غيرُه: إدارةُ الاشتراك (الفوترةُ والإلغاء، لا صفحةُ المزايا)، والمظهرُ واللغة
 * (الصفحةُ كلُّها لا زرّا التبديل)، وتعديلُ الملفّ (القائمةُ تفتح الملفَّ كما يراه الناس). والترتيبُ كإعدادات النظام والتطبيقات الكبيرة:
 * الحسابُ أوّلاً، ثمّ تفضيلاتُ التطبيق (والإشعاراتُ منها لا من الخصوصيّة)، ثمّ الخصوصيّةُ والبيانات، ثمّ الدعم، والخروجُ وحدَه آخراً —
 * ما يُبدَّل كثيراً له في القائمة طريقٌ أقصر، فالإعداداتُ لا تُرتَّب بكثرة الاستعمال.
 */
export function SettingsIndexScreen() {
  const { t, locale, themeId } = useApp();
  const router = useRouter();
  const openWeb = useOpenWeb();
  const q = useSettings();
  const s = q.data;
  /* 🆕 T729 — على الآيباد القائمةُ لوحةٌ بجانب القسم: الصفُّ يبدّل القسمَ في مكانه ويضيء (`SettingsPane`)، وعلى الجوال يدفع صفحتَه كما كان */
  const pane = useSettingsPane();
  const go = (section: string) => (pane?.pick ? pane.pick(section) : router.push({ pathname: "/settings/[section]", params: { section } }));
  const on = (section: string) => pane?.active === section;
  /* «داكن · العربية» — الثيمُ الملبوسُ (مصدرُه الواحد `themeId` — D-1128) ولغةُ التطبيق */
  const theme = themeById(themeId ?? s?.appearance.theme);
  const appearance = `${themeName(theme, locale)} · ${locale === "ar" ? t.arabicLang : t.englishLang}`;

  return (
    <SettingsScreen title={t.settingsNavHeading}>
      {/* الصفوفُ لا تنتظر الإعدادات (كلُّها أبوابٌ)، فيبقى سطرُ الخطأ وحده حين لا تصل — «نشط» بجانب الاشتراك يظهر حين تصل */}
      {q.isError && !s ? <Text muted style={{ textAlign: "center", paddingVertical: 24 }}>{t.apiInternal}</Text> : null}

      <Group label={t.setAccount}>
        <Row icon="person" title={t.appEditProfile} selected={on("profile")} onPress={() => go("profile")} />
        <Row icon="card" title={t.appManagePlus} badge={s?.account.plus ? <StatusPill label={t.appPlusActive} /> : undefined} onPress={() => openWeb("/profile/settings/billing")} busy={openWeb.busy === "/profile/settings/billing"} />
        <Row icon="person-plus" title={t.appAccountSignIn} selected={on("account")} onPress={() => go("account")} />
      </Group>

      <Group label={t.appGroupPersonalize}>
        <Row icon="palette" title={t.setAppearance} value={appearance} selected={on("appearance")} onPress={() => go("appearance")} />
        <Row icon="bell" title={t.setNotifications} selected={on("notifications")} onPress={() => go("notifications")} />
        <Row icon="film" title={t.setContent} selected={on("content")} onPress={() => go("content")} />
        <Row icon="grid" title={t.widgetScreenTitle} selected={on("widget")} onPress={() => go("widget")} />
      </Group>

      <Group label={t.setGroupData}>
        <Row icon="shield" title={t.setPrivacy} selected={on("privacy")} onPress={() => go("privacy")} />
        <Row icon="download" title={t.setImport} selected={on("import")} onPress={() => go("import")} />
      </Group>

      <Group label={t.setGroupSupport}>
        {/* 🆕 T530 — «قيّم لوبز» (أحمد «٢أ»): صفحةُ كتابة التقييم في متجر هذا الجهاز، بلا مكافأة */}
        <Row icon="star" title={t.rateLoopz} subtitle={t.rateLoopzSub} onPress={() => { haptic.pick(); void Linking.openURL(Platform.OS === "ios" ? STORE_REVIEW_URL.ios : STORE_REVIEW_URL.android).catch(() => {}); }} />
        <Row icon="info" title={t.setAbout} selected={on("about")} onPress={() => go("about")} />
      </Group>

      <Group>
        {/* 🆕 تصميمُ «الحساب وتسجيل الدخول» (١٩ أكتوبر): الخروجُ برمز الباب ولونِ النصّ — الأحمرُ للحذف وحدَه */}
        <Row
          icon="logout"
          title={t.appSignOut}
          onPress={() => {
            haptic.pick();
            /* 🆕 D-1371 — شاشةُ الخروج تُدفع فوق هذه (فلا تنكشف الرئيسيّة)، وهي من يرسل الطلبَ ويرفع شاشةَ الدخول حين يكتمل رسمُها */
            router.push("/signing-out");
          }}
        />
      </Group>
    </SettingsScreen>
  );
}
