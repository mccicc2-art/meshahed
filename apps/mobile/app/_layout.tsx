import React, { useEffect, useState } from "react";
import { Stack, useRouter } from "expo-router";
import { I18nManager, Platform, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { QueryClientProvider } from "@tanstack/react-query";
import { SafeAreaProvider } from "react-native-safe-area-context";
import * as SplashScreen from "expo-splash-screen";
import { AuthProvider, useAuth } from "../src/auth";
import { AppStateProvider, useApp } from "../src/state";
import { queryClient } from "../src/api";
import { fixDirectionAtBoot } from "../src/i18n";
import { useAppFonts } from "../src/fonts";
import { startCachePersist } from "../src/cachePersist";
import { statusBarStyleOf } from "../src/theme";
import { WebLayer } from "../src/WebLayer";
import { shell } from "../src/shell";
import { PushGate } from "../src/PushGate";
import { PushNudge } from "../src/PushNudge";
import { WidgetGate } from "../src/WidgetGate";
import { NetflixSyncHost } from "../src/links/netflix/NetflixSyncHost";
import { OsnSyncHost } from "../src/links/osn/OsnSyncHost";
import { ShahidSyncHost } from "../src/links/shahid/ShahidSyncHost";
import { PrimeSyncHost } from "../src/links/prime/PrimeSyncHost";
import { AtvSyncHost } from "../src/links/appletv/AtvSyncHost";
import { DisSyncHost } from "../src/links/disney/DisSyncHost";
import { CrSyncHost } from "../src/links/crunchyroll/CrSyncHost";
import { QuickRateHost } from "../src/quickRate/QuickRate";
import { StartedHost } from "../src/links/started";
import { MyListHost } from "../src/links/mylist";
import { PositionsHost } from "../src/links/positions";
import { startWidgetFeed } from "../src/widget/feed";
import { TourHost } from "../src/tour/TourHost";
import { DrawerHost } from "../src/drawer/SideDrawer";
import { Opening } from "../src/opening/Opening";
import { imageCacheClean, imageCacheReady } from "../src/imageCacheGuard";
/* يسجّلان مستمعَيهما عند الإقلاع لا عند أوّل شاشةٍ أصليّة: التحقّقُ من التحديث عند العودة، و`boot.fresh` */
import "../src/ota";
/* 🆕 1.14.1 — أوّلُ فتحةٍ بعد التثبيت: يُمسك ستارَ الفتح لحظةَ تحميل الوحدة حتى يُقرَّر التحديثُ الهوائيّ (`src/firstLaunchUpdate.tsx`) */
import { FirstLaunchUpdate } from "../src/firstLaunchUpdate";
/* 🆕 1.14.1 — مصدرُ التثبيت من Google Play يحمل كودَ الدعوة (أندرويد، مرّةً في عمر التثبيت — `src/invite/installReferrer.ts`) */
import { readInstallReferrerOnce } from "../src/invite/installReferrer";
import "../src/presence";
import { rootTouch } from "../src/perfMarks";
/* D-1140 — مفاتيحُ الخادم تُسأل من الإقلاع (بعد ثوانٍ) لا من أوّل «مكتبة»: القيمةُ تصل قبل أن تُحتاج */
import "../src/flags";
import { UpdateGate } from "../src/UpdateGate";
import * as ScreenOrientation from "expo-screen-orientation";
import { tabletDevice, tabletUiAllowed } from "../src/layout";
import { identify as identifyBuyer } from "../src/billing/purchases";
import { ObserveRoot } from "expo-observe";

/**
 * الجذر: الاستعلامات ⇢ الجلسة ⇢ الحالة ⇢ الغلاف (D-922: شاشةٌ واحدة `/web`).
 * **الاتّجاهُ يُطبَّق قبل أوّل رسمة**: RTL قرارُ إقلاعٍ في React Native.
 * 🆕 D-946 — **ومن لغة الويب المحفوظة** لا لغةِ الجهاز حين تختلفان.
 */
SplashScreen.preventAutoHideAsync().catch(() => {});
/* 🔴 D-1502 — اتّجاهٌ لا يطابق اللغة ⇐ يُصحَّح ويُعاد التحميلُ مرّةً (كان يُصحَّح للفتحة التالية فتمضي هذه مقلوبة) */
fixDirectionAtBoot();
void readInstallReferrerOnce();
/* D-1026 (F2) — الكاشُ المحفوظ يُعاد قبل أوّل شاشة: «المكتبة» تفتح على ما عُرض آخرَ مرّة */
startCachePersist();
/* 🆕 الودجتات — الخلفيّةُ والخروجُ والمهمّةُ الخلفيّة تُسجَّل من الإقلاع (`widget/feed.ts`) */
startWidgetFeed();


function RootLayout() {
  /* Phase 11 · B2 — الخطوطُ تُحمّل في الجذر ولا تحبس الستارَ: الـWebView لا
     تحتاجها، والشاشةُ الأصليّةُ ترسم بخطّ النظام حتى تصل (`ui.tsx`). */
  const fontsReady = useAppFonts();
  /* 🔴 أوّلُ إقلاعٍ بعد تحديثٍ من المتجر: لا رسمَ حتّى تُمسح ذاكرةُ الصور (`imageCacheGuard.ts`) — وصورةُ النظام
     باقيةٌ فوقه (`preventAutoHideAsync`)، فالانتظارُ لا يُرى. في كلِّ إقلاعٍ آخر القيمةُ `true` من أوّل رسمة. */
  const [imagesReady, setImagesReady] = useState(imageCacheClean);
  useEffect(() => {
    if (!imagesReady) void imageCacheReady.then(() => setImagesReady(true));
  }, [imagesReady]);
  if (!imagesReady) return null;
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <AppStateProvider fontsReady={fontsReady}>
            <Shell />
          </AppStateProvider>
        </AuthProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

function Shell() {
  const { loading } = useAuth();
  /* 🆕 T727 (المرحلة الثالثة) — **الآيبادُ يدور من أوّل فتحة**: قاعدةُ التدوير «أ» والتصاميمُ الأفقيّة. يحتاج البناءَ 1.15.0 (يعلن
     الاتّجاهاتِ الأربعَ للآيباد في Info.plist) — قبله `isPad` كاذبةٌ و`tabletUiAllowed` كاذبةٌ فلا نداء. والآيفونُ وأندرويد يبقيان عموديّين */
  /* 🆕 T754 (مراجعة) — والآيبادُ المطفأ بـ`ipad_off` يُقفل عموديّاً: Info.plist يعلن له الاتّجاهاتِ الأربع، فبلا قفلٍ يدور
     تصميمُ الهاتف بعرض الآيباد كلِّه — حالٌ لم تُجرَّب. القفلُ يُبقيه عموديّاً كما عاش 1.14.1 */
  useEffect(() => {
    if (tabletUiAllowed()) void ScreenOrientation.unlockAsync().catch(() => {});
    else if (Platform.OS === "ios" && Platform.isPad) void ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
  }, []);
  const { tokens, themeId, me } = useApp();
  /* 🆕 بناء 1.14.0 — RevenueCat يعرف العضوَ بمعرّفه (`Purchases.logIn(uid)`) فيُنسب الشراءُ إليه في الويبهوك؛ والخروجُ يفكّه */
  const meId = me?.id ?? null;
  useEffect(() => {
    void identifyBuyer(meId);
  }, [meId]);
  /* 🆕 «لا ويب في التطبيق» ٤ — أبوابُ Loopz+ والاشتراك شاشةٌ أصليّة: `shell.open` يسأل هنا قبل أن يفتح الويب */
  const router = useRouter();
  useEffect(() => {
    shell.nativeDoor = (path) => {
      const p = path.split(/[?#]/)[0];
      if (p === "/plus" || p === "/profile/settings/billing") {
        router.push({ pathname: "/settings/[section]", params: { section: "plus" } });
        return true;
      }
      return false;
    };
    return () => {
      shell.nativeDoor = null;
    };
  }, [router]);
  /* 🆕 D-1350 — أنميشنُ الفتح يبدأ حين تزول صورةُ النظام لا قبلها: ما يُرسم خلفها لا يُرى */
  const [splashGone, setSplashGone] = useState(false);
  useEffect(() => {
    if (loading) return;
    SplashScreen.hideAsync()
      .catch(() => {})
      .finally(() => setSplashGone(true));
  }, [loading]);
  return (
    <>
      {/* D-1125 — أيقوناتُ الشريط تتبع الثيم: البيضاءُ على «النهاري» لا تُرى */}
      <StatusBar style={statusBarStyleOf(themeId)} />
      {/* 🩺 R57 — `dock.miss`: كلُّ لمسةٍ في التطبيق تمرّ هنا (حدثٌ يصعد ولا يأخذ اللمسة) — لمسةٌ في منطقة الدوك لم تصل زرَّه تُسجَّل */}
      <View style={{ flex: 1 }} onTouchStart={(e) => rootTouch(e.nativeEvent.pageY, e.nativeEvent.pageX)}>
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: tokens.bg },
          headerTintColor: tokens.fg,
          headerShadowVisible: false,
          contentStyle: { backgroundColor: tokens.bg },
          /* 🆕 D-1220 — **حركةُ الدفع والرجوع قصيرة** (تسجيلُ أحمد ١ أكتوبر: «الخروج من البروفايل فيه بطء واضح»): بلا قيمةٍ هنا يأخذ
             أندرويد ١٣+ حركتَه الافتراضيّة من `react-native-screens` (`rns_default_exit_*`) — **٤٥٠ms** والشاشتان فوق بعضهما.
             ⚖️ D-1223 — **انزلاقٌ لا تلاشٍ** (حكمُ أحمد: «أبغاه انزلاق مو تلاشي في كل الشاشات»): `ios_from_*` = الصفحةُ تنزلق
             كاملةً والتي تحتها تتحرّك ٣٠٪ معها، بمدّة `config_shortAnimTime` (٢٠٠ms) — داخل دليل الحركة (`08`: الدخولُ والخروج
             ٢٠٠–٢٨٠). **والجهةُ من اتّجاه الواجهة**: `translate` في أندرويد لا ينقلب مع RTL، فالعربيّةُ تدخل من اليسار (جهةُ
             «التالي» فيها) والإنجليزيّةُ من اليمين. `I18nManager.isRTL` قرارُ إقلاعٍ (`applyDirection`) فلا يتبدّل والشاشةُ حيّة.
             و`slide_from_*` مدّتُه `config_mediumAnimTime` (٤٠٠ms) فاستُبعد. ما حدّد `none` بنفسه (`(tabs)` · `auth/callback`) كما هو. */
          animation: I18nManager.isRTL ? "ios_from_left" : "ios_from_right",
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="web" options={{ headerShown: false, gestureEnabled: false }} />
        {/* Phase 11 · B1 (D-936) — الشاشةُ الأصليّةُ الوحيدة، فوق الـWebView لا
            بدلَها: `Stack` يُبقي `web` مركَّبةً تحتها، فالرجوعُ يعود إليها
            بلا إعادة تحميل (عقدُ المالك: الحالةُ محفوظة). */}
        {/* 🆕 K3 — الجذورُ الأربعة (الرئيسيّة · المكتبة · اكتشف · البحث) مجموعةُ تبويباتٍ ثابتة (`(tabs)/_layout.tsx`):
            تُدفع فوق الـWebView كما كانت، وبلا حركة — لكنّ التبديلَ بينها لم يعد يهدم شيئاً */}
        {/* 🔴 D-1332 — **لا سحبَ للرجوع على الجذور** (أوّلُ نسخة iOS، تسجيلُ أحمد ٨ أكتوبر: «اذا لفيت يسار فجأه يوديني
            للرئيسية»): iOS يفعّل سحبَ الحافّة لكلِّ شاشةٍ مدفوعة، فكان السحبُ يُغلق مجموعةَ التبويبات كلَّها ويكشف شاشةَ الويب
            تحتها برئيسيّة الويب. الجذورُ لا «خلف» لها؛ والسحبُ باقٍ في الشاشات الداخليّة (العمل · القائمة · النقاش · الملفّات)
            لأنّه الرجوعُ الذي ينتظره مستخدمُ iOS. أندرويد بلا هذه الإيماءة أصلاً فلا يتغيّر. */}
        <Stack.Screen name="(tabs)" options={{ headerShown: false, animation: "none", gestureEnabled: false }} />
        <Stack.Screen name="title/[kind]/[id]" options={{ headerShown: false }} />
        {/* 🆕 T782 — صفحةُ الحلقة: تُدفع فوق صفحة العمل من صفِّ الحلقة */}
        <Stack.Screen name="episode/[id]/[s]/[e]" options={{ headerShown: false }} />
        {/* D-1036 — صفحةُ القائمة الأصليّة: تُدفع فوق «المكتبة»/«اكتشف» كصفحة العمل */}
        <Stack.Screen name="list/[id]" options={{ headerShown: false }} />
        {/* 🆕 T450 — «قائمة جديدة»: صفحةٌ تُدفع فوق «المكتبة»/«اكتشف»/القائمة — والاسمُ الثابت يسبق `[id]` */}
        <Stack.Screen name="list/new" options={{ headerShown: false }} />
        {/* 🆕 11-M · M3 — «النقاش» أصليّاً: ثلاثةُ أبوابٍ إلى شاشةٍ واحدة، تُدفع فوق من فتحها (المجتمع · صفحةُ العمل) */}
        <Stack.Screen name="talk/[kind]/[id]" options={{ headerShown: false }} />
        <Stack.Screen name="post/[key]" options={{ headerShown: false }} />
        <Stack.Screen name="review/[kind]/[id]/[user]" options={{ headerShown: false }} />
        {/* 🆕 D-1448 — «بوست جديد» من زرّ القلم في «المجتمع»: يصعد من الأسفل كورقة كتابة */}
        {/* 🆕 T750 — على الآيباد نافذةٌ في الوسط فوق «المجتمع» (r23 «ب»): شفّافةٌ وتظهر بالتلاشي */}
        <Stack.Screen
          name="new-post"
          options={tabletDevice() ? { headerShown: false, presentation: "transparentModal", animation: "fade", contentStyle: { backgroundColor: "transparent" } } : { headerShown: false, animation: "slide_from_bottom" }}
        />
        {/* 🆕 11-M · M4 — «الرسائل والإشعارات» وخيطُ المحادثة: شاشتان مدفوعتان فوق الجذور لا تبويب */}
        <Stack.Screen name="messages/index" options={{ headerShown: false }} />
        <Stack.Screen name="messages/[peer]" options={{ headerShown: false }} />
        {/* 🆕 القروبات (الهجرة ٢٠٥): «محادثة جديدة» · الإنشاءُ والإضافة · خيطُ القروب ومعلوماتُه */}
        <Stack.Screen name="messages/new" options={{ headerShown: false }} />
        <Stack.Screen name="messages/create-group" options={{ headerShown: false }} />
        <Stack.Screen name="messages/group/[id]/index" options={{ headerShown: false }} />
        <Stack.Screen name="messages/group/[id]/info" options={{ headerShown: false }} />
        {/* 🆕 11-N · N1 — ملفُّ الشخص أصليّاً: يُدفع فوق من فتحه (صورةُ شخصٍ في أيِّ شاشة · رابطُ `/u/` في الويب) */}
        <Stack.Screen name="u/[username]" options={{ headerShown: false }} />
        {/* 🆕 D-1446 — صفحةُ الفنان بلا ترويسة النظام (لقطةُ أحمد ١٦ أكتوبر: شريطُ «person/[id]» فوق رأسها) — رأسُها في الشاشة نفسِها */}
        <Stack.Screen name="person/[id]" options={{ headerShown: false }} />
        {/* 🆕 11-N · N4 — إحصاءاتُ العضو أصليّةً: تُدفع فوق ملفّه */}
        <Stack.Screen name="member-stats/[username]" options={{ headerShown: false }} />
        {/* 🆕 D-1213 — «النشاط» أصليّاً: يُدفع فوق المكتبة أو الرئيسيّة */}
        <Stack.Screen name="activity" options={{ headerShown: false }} />
        {/* 🆕 T954 — «يوميات» بلا سطرٍ هنا رسم النظامُ رأسَه الافتراضيّ («diary» و«(tabs)») فوق رأس الشاشة (أحمد ١٢ ديسمبر بلقطة) */}
        <Stack.Screen name="diary" options={{ headerShown: false }} />
        {/* 🆕 T954 — «من Stremio» كذلك بلا سطر: صفحتُه ترسم رأسَها (`SettingsScreen`) فكان فوقه رأسُ النظام «stremio» */}
        <Stack.Screen name="stremio" options={{ headerShown: false }} />
        {/* 🆕 D-1214 — «الإحصائيات» (إحصائياتي أنا) أصليّةً: تُدفع فوق المكتبة أو الرئيسيّة أو ملفّي */}
        <Stack.Screen name="stats" options={{ headerShown: false }} />
        {/* 🆕 D-1317 — «تقويم أعمالك» أصليّاً: يُدفع فوق الرئيسيّة من عنوان شريط الأسبوع */}
        <Stack.Screen name="calendar" options={{ headerShown: false }} />
        {/* 🆕 D-1357 (V-C · C1) — «تقييماتي» أصليّاً: تُدفع فوق الرئيسيّة من عنوان قسم التقييمات و«الكلّ» */}
        <Stack.Screen name="ratings" options={{ headerShown: false }} />
        {/* 🆕 «بانتظار تقييمك» بلا ترويسة النظام (لقطةُ أحمد: شريطُ «rate-queue» فوق رأسها) — رأسُها في الشاشة نفسِها */}
        <Stack.Screen name="rate-queue" options={{ headerShown: false }} />
        {/* 🆕 T631 (س٨٢) — صفحةُ المتابعين بتبويباتها الثلاثة: رأسُها `TopBar` في الشاشة نفسِها، فلا ترويسةَ للنظام فوقه (مراجعةُ الآيفون والأندرويد: شريطان) */}
        <Stack.Screen name="follows" options={{ headerShown: false }} />
        {/* 🆕 قصّةُ «إحصائياتك» (ت٤ «ج») — تظهر تلاشياً كالقصص لا دفعاً من الجانب، ورأسُها أشرطتُها */}
        <Stack.Screen name="stats-story" options={{ headerShown: false, animation: "fade" }} />
        {/* 🆕 D-1366 — «تقريرك» أصليّاً (V-C · C5) */}
        <Stack.Screen name="reports" options={{ headerShown: false }} />
        {/* 🆕 D-1367 — «الإحصائيات الكاملة» أصليّةً (V-C · C5 · ب) */}
        <Stack.Screen name="statistics" options={{ headerShown: false }} />
        {/* D-1046 — «الكلّ ←» شاشةٌ كاملة فوق «اكتشف» */}
        <Stack.Screen name="section" options={{ headerShown: false }} />
        {/* Phase 11-I — الإعداداتُ أصليّاً: الفهرسُ وصفحةٌ لكلِّ قسم، تُدفع فوق الرئيسيّة */}
        <Stack.Screen name="settings/index" options={{ headerShown: false }} />
        {/* 🆕 T749 — «Loopz Plus» على الآيباد نافذةٌ في الوسط فوق ما فُتحت منه (المعتمد): تُرفع شفّافةً فيبقى ما خلفها ظاهراً، والحجابُ
            والبطاقةُ في `PlusScreen`. بقيّةُ الأقسام وكلُّ جوالٍ كما كانت */}
        <Stack.Screen
          name="settings/[section]"
          options={({ route }) =>
            (route.params as { section?: string } | undefined)?.section === "plus" && tabletDevice()
              ? { headerShown: false, presentation: "transparentModal", animation: "fade", contentStyle: { backgroundColor: "transparent" } }
              : { headerShown: false }
          }
        />
        {/* 🆕 هجرة ٢٣٧ — «الربط»: مدارُ الأجهزة */}
        <Stack.Screen name="links" options={{ headerShown: false }} />
        {/* 🆕 «لا ويب في التطبيق» ٢ — الخصوصيّةُ والشروطُ أصليّتين (من شاشة الدخول ومن «عن Loopz») */}
        <Stack.Screen name="legal/[doc]" options={{ headerShown: false }} />
        {/* D-1158 — بلا حركة: شاشةٌ تُدفع وتُسحب في اللحظة نفسِها لا يجب أن تُرى */}
        <Stack.Screen name="auth/callback" options={{ headerShown: false, animation: "none" }} />
        {/* 🆕 D-1344 — شاشةُ الدخول الأصليّة (Phase 11-U · U1): تُدفع فوق طبقة الويب لمن لم يدخل. بلا حركة (تُرى من أوّل
            رسمةٍ عند الإقلاع) وبلا سحبٍ للرجوع (لا شيءَ خلفها يُرجَع إليه). */}
        <Stack.Screen name="sign-in" options={{ headerShown: false, animation: "none", gestureEnabled: false }} />
        {/* 🆕 D-1347 — الترحيبُ الأصليّ: بوّابةٌ فوق طبقة الويب لمن دخل ولم يُتمّ. بلا حركة (يُرفع مكانَ شاشة الدخول أو من
            أوّل رسمةٍ عند الإقلاع) وبلا سحبٍ للرجوع (الخروجُ منه بإتمامه أو بـ«بدّل الحساب»). */}
        <Stack.Screen name="welcome" options={{ headerShown: false, animation: "none", gestureEnabled: false }} />
        {/* 🆕 D-1371 — شاشةُ الخروج: شعارُ التجهيز حتى يكتمل رسمُه ثمّ شاشةُ الدخول. بلا حركة (تغطّي فوراً) وبلا سحبٍ للرجوع */}
        <Stack.Screen name="signing-out" options={{ headerShown: false, animation: "none", gestureEnabled: false }} />
      </Stack>
      </View>
      {/* 🆕 K3b — الـWebView طبقةٌ فوق المكدّس لا جذرٌ تحته (`src/webDoor.ts`): تظهر للزائر وللباب، وتختفي فوق الشاشات
          الأصليّة وهي مركَّبة — فالبابُ لا يهدم ما تحته، والعودةُ لا تبني شيئاً */}
      <WebLayer />
      {/* 🆕 D-1305 — إشعاراتُ الدفع: الإذنُ والرمزُ عند الإقلاع (`src/push.ts`)، وضغطةُ الإشعار تفتح وجهتَه الأصليّة */}
      <PushGate />
      {/* 🆕 T348 — مرّةً لمن رفض إذنَ الإشعارات: ورقةٌ تفتح صفحةَ Loopz في إعدادات الجهاز (`src/PushNudge.tsx`) */}
      <PushNudge />
      <WidgetGate />
      {/* 🆕 هجرة ٢٦٥ — مزامنةُ نتفليكس: متصفّحٌ مخفيٌّ للمهمّة وحدَها، وعند الفتح بعد ستِّ ساعاتٍ لمشترك Loopz+ (`src/links/netflix`) */}
      <NetflixSyncHost />
      {/* 🆕 هجرة ٢٦٨ — مزامنةُ OSN+ بالطريقة نفسِها (`src/links/osn`) */}
      <OsnSyncHost />
      {/* 🆕 هجرة ٢٧١ — مزامنةُ شاهد بالطريقة نفسِها (`src/links/shahid`) */}
      <ShahidSyncHost />
      {/* 🆕 هجرة ٢٧٦ — مزامنةُ برايم فيديو بالطريقة نفسِها (`src/links/prime`) */}
      <PrimeSyncHost />
      {/* 🆕 هجرة ٢٨٤ — مزامنةُ Apple TV بالطريقة نفسِها (`src/links/appletv`) */}
      <AtvSyncHost />
      {/* 🆕 هجرة ٢٨٥ — مزامنةُ Disney+ بالطريقة نفسِها (`src/links/disney`) */}
      <DisSyncHost />
      {/* 🆕 هجرة ٣١٥ — مزامنةُ Crunchyroll بالطريقة نفسِها (`src/links/crunchyroll`) */}
      <CrSyncHost />
      {/* 🆕 T782 — التقييمُ السريع بعد «شاهدتها» (`src/quickRate`): سطرُ نجومٍ فوق الشريط، من تبويب الحلقات ومن الرئيسيّة */}
      <QuickRateHost />
      {/* 🆕 T769 — «أضف ما بدأته إلى مكتبتك» بعد كلِّ مزامنة (`src/links/started.ts`) — لا يرسم شيئاً */}
      <StartedHost />
      {/* 🆕 T851 — «قائمتي» من المنصّات إلى «للمشاهدة» بعد كلِّ مزامنةٍ ناجحة (تعمل وحدها، ويطفئها العضو من ورقتها — خالد «١ نعم تلقائياً») */}
      <MyListHost />
      {/* 🆕 T825 — «وقفت هنا» من المنصّات بعد كلِّ مزامنة (`src/links/positions.ts`) — لا يرسم شيئاً */}
      <PositionsHost />
      {/* 🆕 D-1318 — الجولةُ أصليّةً: بطاقةٌ فوق المكدّس وفوق الطبقة، وتصمت في الحالة الشائعة (`src/tour/TourHost.tsx`) */}
      {/* 🆕 D-1505 — القائمةُ الجانبيّة: تُفتح من صورة الحساب وتُرسم مرّةً فوق المكدّس (`src/drawer/SideDrawer.tsx`) */}
      <DrawerHost />
      <TourHost />
      {/* 🆕 T535 — شاشةُ «حدِّث Loopz» الإلزاميّة (خلفُ لافتة «نسخة جديدة في المتجر») — مطفأةٌ حتى يُشغّلها الخادمُ لكلِّ منصّة
          (`src/UpdateGate.tsx`). فوق الطبقة والجولة والقائمة، وتحت ستار الفتح وحدَه */}
      <UpdateGate />
      {/* 🆕 1.14.1 — يقرأ حالَ `expo-updates` في أوّل فتحةٍ بعد التثبيت ويُعيد التحميلَ خلف الستار إن نزل تحديث */}
      <FirstLaunchUpdate />
      {/* 🆕 D-1350 — أنميشنُ الفتح: ستارٌ فوق كلِّ شيءٍ حتى يُرسم الشعارُ وتجهز الشاشةُ تحته (`src/opening/Opening.tsx`) */}
      <Opening start={splashGone} />
    </>
  );
}

/**
 * 🆕 1.14.0 — **قياسُ الإقلاع الأصليّ** (`expo-observe`، تقييمُ ٥ نوفمبر البند ١٠): علاماتُنا (`perf.ts`) تبدأ من أوّل سطر
 * جافاسكربت، وما قبله (صورةُ النظام والإقلاعُ الأصليّ — «السوادُ قبل الفتح» في ١١ أكتوبر) لا يُقاس. هذا الغلافُ يقيسه
 * (الإقلاعُ البارد والدافئ وأوّلُ رسم)، و«صالحٌ للمس» من الرئيسيّة (`markInteractive` بجانب `coldstart.home`). علاماتُنا باقيةٌ كما هي.
 */
export default ObserveRoot.wrap(RootLayout);
