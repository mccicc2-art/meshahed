import { isLightTheme } from "@/core/themes";
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { AppState, BackHandler, Keyboard, I18nManager, Pressable, ScrollView, StyleSheet, useWindowDimensions, View, type ViewInstance } from "react-native";
import { usePathname, useRouter, type Href } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import Reanimated, { useAnimatedStyle, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useApp } from "../state";
import { Button, Text } from "../ui";
import { Sheet } from "../library/Sheet";
import { Icon, type IconName } from "../icons";
import { haptic } from "../haptics";
import { touchState, touchTarget } from "../touchTargets";
import { Chevron } from "../settings/ui";
import { IdentityBadges, NameRow, identityFlags } from "../IdentityBadges";
import { useAppearanceActs } from "../settings/appearanceActs";
import { HOME_KEY, fetchHome } from "../home/useHome";
import { openProfile } from "../member/open";
import { ToastHost, type ToastHostRef } from "../HoldHost";
import { shell, type NativeRoot } from "../shell";
import { unlockAdmin } from "./adminLock";
import { num } from "@/core/i18n";
import { WANT_MS, drawerP, drawerStore, drawerWidth } from "./store";
import { queryClient, qk } from "../api";
import { drawerHostState } from "./probe";
import { openStats } from "../statsDoor";
import { useTourAnchor } from "../tour/anchors";

/**
 * وسمُ «PLUS» المحدَّد — صفُّ القائمة لميزةٍ يُقفل جزءٌ منها على غير المشترك. 🆕 T357 — **مُصدَّرٌ لبطاقة الجولة** (حكمُ أحمد
 * «٥أ»: وسمٌ في البطاقة التي تشرح ميزةً مقفلة) — الوسمُ نفسُه لا شبيهٌ ثانٍ له (القاعدة ٣).
 */
export function PlusTag() {
  const { tokens } = useApp();
  return (
    <View style={{ borderWidth: 1.5, borderColor: tokens.accent, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 1 }}>
      <Text size={10} weight="700" color={tokens.accent}>PLUS</Text>
    </View>
  );
}

/**
 * ====== 🆕 D-1505 — القائمةُ الجانبيّة (تصميمُ أحمد، ٢٢–٢٧ أكتوبر · «نفذ» ٢٧ أكتوبر) ======
 *
 * بابُ ما لا مكانَ له في الشريط السفليّ، وبابُ الاشتراك. **كلُّ وجهةٍ فيها شاشةٌ أصليّةٌ قائمة** — القائمةُ لا تبني شيئاً،
 * تختصر الطريق: الملفُّ · سجلُّ المشاهدة (`/activity?scope=watch`، D-1504) · التقويمُ و«تقريرك» (D-1573) · ربطُ المنصّات (`settings/stremio`) ·
 * التخصيص (`settings/home`) · الدعوات · الإعدادات · المساعدة · «أرسل مشكلة أو اقتراح» · Plus.
 *
 * - **من صورة الحساب** (الرئيسيّة وطرفُ ترويسات التبويبات) كقائمة X التي أرسلها أحمد — والملفُّ أوّلُ ما فيها. 🆕 T357 —
 *   **وفي الجولة أيضاً**: خطوتُها الخامسة هي هذه القائمة، وحلقتُها تنتقل إلى صفّ «التخصيص» (`drawer-customize`) حين تُفتح.
 * - **تنزلق من طرف البداية** (يمينٌ في العربيّة، يسارٌ في الإنجليزيّة) وتُغلق بالحجاب أو بسحبها نحو طرفها أو بزرّ الرجوع.
 * - **المظهرُ زرٌّ واحدٌ رمزُه الحالُ** (قمرٌ للداكن، شمسٌ للفاتح) — وصفةُ مبدّل العرض في الرئيسيّة (D-1321) لا مبدّلٌ ثالث:
 *   التصميمُ رسم كبسولةً بزرّين، وهي عائلةُ تحكّمٍ ثالثةٌ تخالف القاعدة ٣. الداكنُ يعود إلى آخر ثيمٍ داكنٍ لبسه في الجلسة.
 * - **اللغةُ زرٌّ يبدّل إلى الأخرى** بفعل شاشة «المظهر» نفسِه (`useAppearanceActs`): الاتّجاهُ ينقلب فيُعاد تحميلُ JS.
 *
 * 🔴 **D-1506 — طبقةٌ مركَّبةٌ مسبقاً لا `Modal` يُبنى عند الضغط** (تسجيلُ خالد ٢٧ أكتوبر، أندرويد): من لمس الصورة إلى أوّل إطارٍ
 * للقائمة ~٣٧٠ms، والانزلاقُ لا يُرى (ينتهي قبل أن تُعرض نافذةُ `Modal`)، والأيقوناتُ والصورةُ تلحق بعد ٧٠–١٠٠ms. الآن اللوحُ
 * يُركَّب مرّةً بعد أن تهدأ الرئيسيّة، خارجَ الشاشة، **لا يأخذ لمساً ولا يُقرأ للقارئ الآليّ وهو مغلق** — والفتحُ تحريكُ
 * `drawerP` على خيط الواجهة فقط؛ وهي القيمةُ نفسُها التي يحرّكها الإصبعُ في سحبة الرئيسيّة (`HomeScreen`).
 */
/** المهلةُ قبل التركيب المسبق — بعد أن تستقرّ الرئيسيّةُ وصورُها، لا في أوّل رسمها. ضغطةٌ قبلها تركّب فوراً */
const PREMOUNT_MS = 2500;
/** آخرُ ثيمٍ داكنٍ قبل «الفاتح» — يُعاد إليه بـ«الداكن» (ثيمُ بلس الملوّن لا يضيع بضغطتين) */
let lastDark: string | null = null;

export function DrawerHost() {
  const { me, t } = useApp();
  const from = useSyncExternalStore(drawerStore.subscribe, drawerStore.get, drawerStore.get);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!me || ready) return;
    const id = setTimeout(() => setReady(true), PREMOUNT_MS);
    return () => clearTimeout(id);
  }, [me, ready]);
  /* 🆕 D-1508 — اللوحُ يُغلق أوّلاً ثمّ تُفتح المتابعة. 🆕 T631 (س٨٢) — صارت صفحةً كاملة (`/follows`) لا ورقة: «ما يحتاج تكون فيه شاشة منبثقة» */
  const router = useRouter();
  const openFollows = useCallback(
    (f: { dir: "followers" | "following"; count: number; counts?: { followers: number; following: number }; root: NativeRoot }) =>
      router.push({
        pathname: "/follows",
        params: { dir: f.dir, name: me?.nickname || me?.username || "", from: f.root, ...(f.counts ? { followers: String(f.counts.followers), following: String(f.counts.following) } : {}) },
      }),
    [router, me],
  );
  /* 🗑️ T790 — «أرسل مشكلة أو اقتراح» انتقل إلى «المساعدة والملاحظات» (أحمد ٦ ديسمبر «١أ»)؛ مضيفُ الإشعار باقٍ لإعادة الاتصال والقفل */
  const toast = useRef<ToastHostRef>(null);
  const insets = useSafeAreaInsets();
  /* 🩺 T634 — ما يقرؤه فحصُ `drawer.miss`: «من أنا» حاضرة؟ واللوحُ مركَّب؟ */
  const panel = !!me && (ready || !!from);
  useLayoutEffect(() => {
    drawerHostState(!!me, panel);
  }, [me, panel]);
  /* 🆕 T653 — **الضغطةُ بلا «من أنا» تُقال وتُعالَج** (فيديو خالد ٣٠ نوفمبر: صورتُه تُضغط ولا شيء، والسببُ تجديدٌ لا يصل Supabase):
     «نعيد الاتصال…» ثمّ طلبُ «من أنا» من جديد (يجرّ التجديدَ معه، وصار له طريقٌ عبر خادمنا)؛ إن وصلت في المهلة انفتحت القائمة
     (`resumeWanted` أدناه)، وإلّا «تعذّر» بسببها — لا انتظارَ بلا كلمة. ومضيفُ الإشعار هنا يُرسم بلا «من أنا» لهذا */
  const failTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tRef = useRef(t);
  tRef.current = t;
  useEffect(() => {
    const off = drawerStore.onRefused(() => {
      if (failTimer.current) return;
      toast.current?.say(tRef.current.drawerReconnecting, undefined, WANT_MS, "info");
      void queryClient.refetchQueries({ queryKey: qk.tag("user:me:profile") });
      failTimer.current = setTimeout(() => {
        failTimer.current = null;
        if (!drawerStore.waiting()) return;
        drawerStore.dropWanted();
        toast.current?.say(tRef.current.drawerReconnectFailed, undefined, undefined, "error");
      }, WANT_MS);
    });
    return () => {
      off();
      if (failTimer.current) clearTimeout(failTimer.current);
      failTimer.current = null;
    };
  }, []);
  useEffect(() => {
    if (!me) return;
    if (failTimer.current) clearTimeout(failTimer.current);
    failTimer.current = null;
    /* «نعيد الاتصال…» يُمحى حين يعود الحساب — لا يبقى فوق القائمة المفتوحة بقيّةَ مهلته (مراجعةُ T653) */
    if (drawerStore.waiting()) toast.current?.hide?.();
    drawerStore.resumeWanted();
  }, [me]);
  /* 🆕 مراجعةُ T653 — **الضغطةُ المنتظِرة تخصّ الشاشةَ التي وقعت فيها**: انتقالٌ إلى شاشةٍ أخرى أو مغادرةُ التطبيق تنسيها، فلا تنفتح
     القائمةُ بعد ثوانٍ فوق صفحة عملٍ أو الرسائل */
  const path = usePathname();
  useEffect(() => {
    if (!drawerStore.waiting()) return;
    drawerStore.dropWanted();
    if (failTimer.current) clearTimeout(failTimer.current);
    failTimer.current = null;
    toast.current?.hide?.();
  }, [path]);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (st) => {
      if (st !== "active" && drawerStore.waiting()) {
        drawerStore.dropWanted();
        if (failTimer.current) clearTimeout(failTimer.current);
        failTimer.current = null;
      }
    });
    return () => sub.remove();
  }, []);
  return (
    <>
      {me && (ready || from) ? (
        <SideDrawer
          from={from}
          onFollows={openFollows}
          onAdminLocked={(why) => toast.current?.say(why === "nolock" ? t.drawerAdminNoLock : t.drawerAdminLocked, undefined, undefined, "info")}
          onSaveFailed={() => toast.current?.say(t.errSaveShort, undefined, undefined, "error")}
        />
      ) : null}
      <ToastHost hostRef={toast} bottom={insets.bottom + 24} />
    </>
  );
}

function SideDrawer({
  from,
  onFollows,
  onAdminLocked,
  onSaveFailed,
}: {
  from: ReturnType<typeof drawerStore.get>;
  onFollows: (f: { dir: "followers" | "following"; count: number; counts?: { followers: number; following: number }; root: NativeRoot }) => void;
  /** 🆕 T600 — لم يتحقّق القفل: الإشعارُ في مضيف القائمة (القائمةُ نفسُها أُغلقت) */
  onAdminLocked: (why: "denied" | "nolock") => void;
  /** 🆕 T790 — حفظُ اللغة أو الثيم فشل */
  onSaveFailed: () => void;
}) {
  const { t, tokens, locale, me, themeId } = useApp();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const W = drawerWidth(width);
  const rtl = I18nManager.isRTL;
  /* الإزاحةُ نحو طرف البداية: موجبةٌ في العربيّة (اليمين)، سالبةٌ في الإنجليزيّة */
  const sign = rtl ? 1 : -1;
  const open = from !== null;

  const home = useQuery({ queryKey: HOME_KEY, queryFn: fetchHome, staleTime: 60_000 });
  const h = home.data?.header ?? null;
  const plus = me?.plus ?? false;
  /* 🆕 T335 — **الذهبيُّ في القائمة كما في الرئيسيّة** (أحمد ٦ نوفمبر بلقطة خالد: «هنا مكتوب اشتراك بلس، والاسم فوق فاضي — خلّ جنبه
     أيضاً الاشتراك»): رأسُ الرئيسيّة يحمله من الخادم (T334) و`/me` كذلك — أيُّهما وصل */
  const gold = h?.gold === true || me?.gold === true;
  /* 🆕 T743 — **الدعوةُ دائماً لغير المشترك** (أحمد ٣ ديسمبر: «رجّعها في القائمة دائمة، في نفس موقع بطاقة المشترك»): أُلغي أسبوعُ
     الانتظار الذي جاء مع T731 — من لا يراها لا يعرف أنّ هناك ما يُشترك فيه */
  const pitchPlus = !plus;
  /* 🆕 T790 — فشلُ حفظ اللغة بعد تأكيدٍ صريحٍ لا يمرّ صامتاً (مراجعةُ الوكيل): الإشعارُ في مضيف القائمة كالقفل */
  const toastFail = useCallback(() => onSaveFailed(), [onSaveFailed]);
  const { settings, busy, pickLocale, pickTheme } = useAppearanceActs(toastFail);

  const close = useCallback((then?: () => void) => drawerStore.close(then), []);
  const customizeAnchor = useTourAnchor("drawer-customize");

  /* 🆕 T914 (تسجيلُ أحمد ١١ ديسمبر: «الكيبورد ما ينزل إذا طلعت من البحث») — فتحُ القائمة يُنزل لوحةَ المفاتيح: كانت تبقى فوقها من حقل البحث */
  useEffect(() => {
    if (open) Keyboard.dismiss();
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      close();
      return true;
    });
    return () => sub.remove();
  }, [open, close]);

  /* 🩺 المهمّة ٣١٩ (تقييمُ ٥ نوفمبر ٢أ) — **الحجابُ يملأ الشاشةَ فوق الدوك، ولمسُه يتبع `open` في JS بينما موضعُه `drawerP` على
     الخيط الأصليّ**. فيُسجَّل هدفاً حيّاً ما دام JS يراه مفتوحاً (`drw`)، وموضعُه رقماً (`dp` ٠..١٠٠): نقرةٌ ميتةٌ والحجابُ
     «مفتوحٌ» في JS ومغلقٌ على الشاشة تقول ذلك بنفسها. قياسٌ لا يغيّر لمساً ولا رسماً */
  const rootRef = React.useRef<ViewInstance>(null);
  const openRef = React.useRef(open);
  openRef.current = open;
  useEffect(() => {
    const offTarget = touchTarget("drw", (cb) => rootRef.current?.measureInWindow(cb), () => openRef.current);
    const offState = touchState("dp", () => drawerP.value * 100);
    return () => {
      offTarget();
      offState();
    };
  }, []);

  /* السحبُ نحو طرف البداية يُغلق، والإصبعُ يحرّك القيمةَ نفسَها — أفقيٌّ وحده، فالتمريرُ العموديُّ لا يُسرق */
  const pan = Gesture.Pan()
    .activeOffsetX([-12, 12])
    .failOffsetY([-14, 14])
    .onUpdate((e) => {
      const d = Math.max(0, Math.min(W, e.translationX * sign));
      drawerP.value = 1 - d / W;
    })
    .onEnd((e) => {
      const d = e.translationX * sign;
      const v = e.velocityX * sign;
      if (d > W / 3 || v > 500) scheduleOnRN(close);
      else drawerP.value = withTiming(1, { duration: 160 });
    });

  const panelStyle = useAnimatedStyle(() => ({ transform: [{ translateX: sign * W * (1 - drawerP.value) }] }));
  const veilStyle = useAnimatedStyle(() => ({ opacity: drawerP.value }));

  const go = (href: Href) => close(() => router.push(href));
  /* 🆕 T600 — **بابُ الإدارة** (أحمد ٢٧ نوفمبر «أ»: «نفذها و ابغاها في التطبيق شغاله»، و٣ ديسمبر «أ» بقفل البصمة): صفحاتُ `/admin`
     نفسُها طبقةً فوق القائمة بجلسة التطبيق (لا نسخةَ أصليّةً ثانيةً تُصان مرّتين). الصفُّ يظهر بـ`me.admin` وحدَه، **والحارسُ ليس هنا**:
     غلافُ `/admin` يعيد «غير موجود» لغير المدير، وكلُّ دالّةٍ تسأل `am_admin` بنفسها (D-011). البصمةُ قبل الفتح (`adminLock.ts`)، وإن
     لم تتحقّق بقي البابُ مقفولاً بإشعار. الرجوعُ كبابِ الإعدادات (`useOpenWeb`): طبقةٌ فوق الجذر الذي فُتحت منه القائمة، وإلّا فالويبُ جذراً */
  const openAdmin = () =>
    close(() => {
      void unlockAdmin(t.drawerAdminUnlock, t.cancelLabel).then((res) => {
        if (res !== "ok") return onAdminLocked(res);
        void shell.open("/admin/home", { returnTo: from ?? "home" }).then((layered) => {
          if (layered) return;
          if (router.canDismiss()) router.dismissAll();
          else router.replace("/web");
        });
      });
    });
  const openMe = () => close(() => (me?.username ? openProfile(router, me.username, from ?? "home") : router.push("/settings/profile")));

  const name = h?.display_name ?? me?.nickname ?? me?.username ?? "";
  const username = h?.username ?? me?.username ?? null;
  const avatar = h?.avatar_url ?? me?.avatar_url ?? null;
  /* 🔴 D-1507 — **التاريخُ يُقرأ كاملاً** (تسجيلُ خالد ٢٧ أكتوبر: «Active until Decem…»): الشهرُ مختصرٌ بالإنجليزيّة («Dec 20»)
     وكاملٌ بالعربيّة («٢٠ نوفمبر» يتّسع) — والسطرُ يصغر قليلاً قبل أن يُقصّ إن ضاق العرضُ على هاتفٍ أصغر */
  const until = h?.plus_until ? new Intl.DateTimeFormat(locale === "ar" ? "ar" : "en", { day: "numeric", month: locale === "ar" ? "long" : "short" }).format(new Date(h.plus_until)) : null;
  /* D-1507 — **النصُّ على خطِّ الأيقونة** (تسجيلُ خالد ٢٧ أكتوبر: «الأسطر مهي على نفس الخط مع الأيقونات»). كانت هنا إزاحةٌ مقيسةٌ
     للإنجليزيّة في أندرويد (٠٫١٤ من مقاس الخطّ)؛ 🆕 T482 — **انتقل العلاجُ إلى `Text` لكلِّ نصٍّ لاتينيّ** (`latinPadFit`)، فحُذفت الإزاحة
     هنا كي لا يُصحَّح الحرفُ مرّتين. القياسُ بعدها على جهاز خالد */

  const isLight = isLightTheme(themeId ?? settings?.appearance.theme);
  const toggleTheme = () => {
    if (busy) return;
    if (isLight) void pickTheme(lastDark ?? "loopz");
    else {
      lastDark = themeId ?? settings?.appearance.theme ?? null;
      void pickTheme("daylight");
    }
  };
  const langNow = locale === "ar" ? t.arabicLang : t.englishLang;
  /* 🆕 T790 — **سؤالٌ قبل قلب الواجهة** (أحمد ٦ ديسمبر: «ما يغيّر إلّا بعد ما يسأل هل تريد تغيير لغة التطبيق»): ضغطةٌ خاطئةٌ هنا
     تقلب الاتّجاهَ وتعيد تحميل التطبيق. والنافذةُ تُغلق أوّلاً ثمّ يُحفظ التغيير، فلا تُرسم مقلوبةً لحظةَ انقلاب الاتّجاه */
  const [askLang, setAskLang] = useState(false);
  /* ضغطتان على «تغيير» (أو على الصفّ خلال المهلة) لا تحفظان مرّتين: `busy` لا يصير صحيحاً إلّا حين يبدأ الحفظ */
  const switching = useRef(false);
  const toggleLang = () => {
    if (busy || switching.current || !settings) return;
    haptic.pick();
    setAskLang(true);
  };
  const confirmLang = () => {
    if (switching.current) return;
    switching.current = true;
    setAskLang(false);
    const next = locale === "ar" ? "en" : "ar";
    setTimeout(() => void pickLocale(next).finally(() => (switching.current = false)), 250);
  };
  /* القائمةُ تُغلق من خارجها (الجولة) ⇒ لا يبقى السؤالُ معلّقاً فوق الشاشة */
  useEffect(() => {
    if (!open) setAskLang(false);
  }, [open]);

  const row = (icon: IconName, label: string, onPress: () => void, opts?: { small?: boolean; tag?: boolean; anchor?: React.Ref<ViewInstance> }) => (
    <Pressable
      key={label}
      ref={opts?.anchor}
      onPress={onPress}
      accessibilityRole="link"
      /* 🆕 D-1509 — **مسافاتُ «ب»** (أحمد ٢٧ أكتوبر بلقطة X: «تحسها ملمومة القوائم»؛ قيس من اللقطة: صفُّ X ~٥٦، وصفُّنا كان ٤٦):
         الصفُّ الرئيس بخطٍّ أخفّ (٦٠٠ لا ٧٠٠)، والثانويّ ٤٨ للمشترك و٤٤ لغيره. وصار الرئيسُ ٥٠ لا ٥٤ ومزايا البطاقة ثلاثاً لا خمساً (T345 — قائمةٌ ثابتة) */
      style={({ pressed }) => ({ height: opts?.small ? (plus ? 48 : 44) : 50, flexDirection: "row", alignItems: "center", gap: 18, opacity: pressed ? 0.6 : 1 })}
    >
      {/* 🆕 T320 — الصفوفُ الصغيرة درجةً أصغر (خالد ٥ نوفمبر): الخطُّ ١٦ ⇐ ١٥ والأيقونةُ ٢٢ ⇐ ٢٠ — صارت اثنين تحت الفاصل (وثلاثةً للمدير) منذ انتقل «أرسل مشكلة» إلى المساعدة — T790 */}
      <Icon name={icon} size={opts?.small ? 20 : 24} color={tokens.fg} />
      <Text size={opts?.small ? 15 : 18} weight={opts?.small ? "500" : "600"} numberOfLines={1} style={{ flex: 1 }}>{label}</Text>
      {opts?.tag ? <PlusTag /> : null}
    </Pressable>
  );
  /* Plus: غيرُ المشترك يرى الدعوةَ ومزاياها تحت حسابه، والمشتركُ سطراً واحداً (أحمد: «سطر واحد يكفي ومختصر جداً»).
     🆕 T345 — **قائمةٌ ثابتة** (أحمد ٧ نوفمبر بتسجيل خالد: «ما ابغى القائمة الجانبية تتحرك فوق وتحت»): كانت أطولَ من شاشة خالد
     (٨٩١ نقطة) بنحو ٤٥–٩٠ فتتمرّر. المزايا ثلاثٌ هي أوّلُ ثلاثٍ في صفحة الاشتراك بترتيبها («حط اول ثلاثة ف بلس») لا خمسٌ، والصفُّ
     الرئيسُ ٥٠ لا ٥٤، وبطاقةُ الدعوة أقربُ (١٦ فوقها و٨ بين أجزائها و١٤ حشوُها) — فتتّسع في جوال خالد وPro Max ولا تتحرّك؛ والتمريرُ باقٍ
     لما لا يتّسع (آيفون ٨٥٢، خطٌّ مكبَّر) فلا ينقطع سطرُ اللغة */
  const plusCard = (
            <Pressable
              onPress={() => go("/settings/plus")}
              accessibilityRole="link"
              style={({ pressed }) => ({ marginTop: 0, marginBottom: 14, borderRadius: 18, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface, padding: 14, opacity: pressed ? 0.85 : 1 })}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                {/* T335 — للذهبيّ شارتُه (`IdentityBadges` كصفحة الاشتراك) لا «PLUS»: خطّةٌ واحدة «ذهبي» تشمل بلس */}
                {gold ? (
                  <IdentityBadges flags={{ partner: false, plus: true, founder: false, verified: false, gold: true }} nameSize={16} />
                ) : (
                  /* 🆕 T743 — قرصُ PLUS نفسُه الذي بجانب الأسماء (لا كبسولةٌ صفراء ثانية) */
                  <IdentityBadges flags={{ partner: false, plus: true, founder: false, verified: false, gold: false }} nameSize={16} />
                )}
                <Text size={16} weight="800" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={{ flex: 1 }}>
                  {/* 🆕 T967 — النصُّ يطابق الشارةَ التي بجانبه: الذهبيُّ «Gold مفعّل» لا «Plus» */}
                  {plus ? (until ? t.drawerPlusUntil(until) : gold ? t.drawerGoldActive : t.drawerPlusActive) : t.drawerPlusCta}
                </Text>
                <Chevron />
              </View>
              {/* 🆕 T743 (أحمد «أ») — **صفٌّ واحدٌ كبطاقة المشترك**: الشارةُ والعرضُ والسهم؛ قائمةُ الميزات في صفحة الاشتراك التي يفتحها */}
            </Pressable>
  );
  const divider = <View style={{ height: 1, backgroundColor: tokens.divider, marginVertical: 8 }} />;

  return (
    /* مغلقةً: لا لمسَ (`none`) ولا قارئَ آليّ — اللوحُ خارجَ الشاشة والحجابُ شفّاف */
    <View
      ref={rootRef}
      /* المهمّة ٣١٩ — لا يُطوى في Fabric (عرضٌ بلا خصائصَ مرئيّة قد يُسطَّح فلا يُقاس) */
      collapsable={false}
      pointerEvents={open ? "auto" : "none"}
      importantForAccessibility={open ? "auto" : "no-hide-descendants"}
      accessibilityElementsHidden={!open}
      style={StyleSheet.absoluteFill}
    >
      <GestureHandlerRootView style={{ flex: 1 }}>
        <Reanimated.View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0,0,0,0.62)" }, veilStyle]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => close()} accessibilityRole="button" accessibilityLabel={t.closeLabel} />
        </Reanimated.View>
        <GestureDetector gesture={pan}>
          <Reanimated.View
            accessibilityViewIsModal={open}
            accessibilityLabel={t.drawerLabel}
            style={[
              {
                position: "absolute",
                top: 0,
                bottom: 0,
                start: 0,
                width: W,
                backgroundColor: tokens.bg,
                borderEndWidth: StyleSheet.hairlineWidth,
                borderEndColor: tokens.border,
              },
              panelStyle,
            ]}
          >
            {/* 🆕 D-1509 — **يتمرّر إن طال عن الشاشة** (هاتفٌ قصير، أو غيرُ مشتركٍ بالإنجليزيّة: يملأ ٨٤٤ نقطة كلَّها) — وإلّا يبقى
                ساكناً والفاصلُ المرن يدفع الإعداداتِ إلى الأسفل كما كان. العموديُّ لا ينازع سحبةَ الإغلاق الأفقيّة (`failOffsetY`) */}
            <ScrollView
              bounces={false}
              overScrollMode="never"
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + 20, paddingBottom: insets.bottom + 12, paddingHorizontal: 22 }}
            >
            {/* الحساب: الصورةُ بجوار الاسم (أحمد: «الصورة تكون كذا ماتكون فوق الاسم») ثمّ الرقمان */}
            <Pressable onPress={openMe} accessibilityRole="link" accessibilityLabel={`${t.drawerProfile} — ${name}`} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <View style={{ width: 60, height: 60, borderRadius: 30, overflow: "hidden", borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface2, alignItems: "center", justifyContent: "center" }}>
                  {avatar ? <Image source={{ uri: avatar }} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition={{ top: `${h?.avatar_pos ?? 50}%`, left: "50%" }} cachePolicy="memory-disk" /> : <Icon name="person" size={26} color={tokens.muted} />}
                </View>
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  {/* T335 — شارةُ الرئيسيّة نفسُها بجانب الاسم (`IdentityBadges` · ٢٠ كرأس الرئيسيّة): GOLD يغلب PARTNER وPLUS، والتوثيقُ لا يُرسم هنا كالرئيسيّة */}
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <NameRow name={name} gap={8}>
                    <Text size={20} weight="800" numberOfLines={1} style={{ flexShrink: 1 }}>{name}</Text>
                    <IdentityBadges flags={{ ...identityFlags(h ?? me), gold, verified: false }} nameSize={20} />
                    </NameRow>
                  </View>
                  {/* 🔴 D-1572 — **المعرّفُ تحت الاسم في جهته** (لقطةُ أحمد ٢٩ أكتوبر، آيفون: «@ahmed» في أقصى اليسار بعيداً عن الاسم): كان
                      `textAlign: "right"` في العربيّة، وiOS يقلب يمين/يسار مع اتّجاه التطبيق فيرميه للطرف الآخر. الآن يأخذ عرضَ نصّه
                      ويقف في البداية (`alignSelf`) — والتخطيطُ يقلب البداية صحيحاً في الاتّجاهين، والنصُّ اللاتينيُّ يبقى `ltr` */}
                  {username ? <Text size={13} muted numberOfLines={1} style={{ writingDirection: "ltr", alignSelf: "flex-start", maxWidth: "100%" }}>@{username}</Text> : null}
                </View>
              </View>
            </Pressable>
            {/* 🆕 D-1508 — **كلُّ رقمٍ بابُ قائمته** (أحمد ٢٧ أكتوبر: «إذا ضغطت على المتابعين يروح لهم مباشرة، سواء اللي أتابعهم أو
                يتابعوني»). كانا داخل ضغطة الملفّ. صفحةُ المتابعين نفسُها (`/follows`، T631) التي يفتحها رقمُ الملفّ — لا قائمةَ ثانية؛ واللمسُ أوسعُ من
                الرقم (`hitSlop`) فلا يُخطئه الإصبع */}
            {h ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginTop: 14 }}>
                {(
                  [
                    { dir: "following", n: h.following, label: t.drawerFollowing },
                    { dir: "followers", n: h.followers, label: t.drawerFollowers },
                  ] as const
                ).map((c, i) => (
                  <React.Fragment key={c.dir}>
                    {i > 0 ? <View style={{ width: 1, height: 14, backgroundColor: tokens.divider }} /> : null}
                    <Pressable
                      onPress={() => close(() => onFollows({ dir: c.dir, count: c.n, counts: { followers: h.followers, following: h.following }, root: from ?? "home" }))}
                      accessibilityRole="button"
                      accessibilityLabel={`${num(c.n, locale)} ${c.label}`}
                      hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
                      style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
                    >
                      <Text size={14} muted>
                        <Text size={14} weight="700" style={{ fontVariant: ["tabular-nums"] }}>{num(c.n, locale)}</Text> {c.label}
                      </Text>
                    </Pressable>
                  </React.Fragment>
                ))}
              </View>
            ) : null}

            {/* 🆕 D-1510 — **المشتركُ لا يحتاج دعوة** (أحمد ٢٧ أكتوبر، بعد تصميمَي «الاشتراك تحت»): بطاقتُه تنزل فوق خطِّ الإعدادات،
                فأوّلُ ما يراه تحت حسابه ما يستعمله كلَّ يوم؛ وغيرُ المشترك تبقى الدعوةُ تحت حسابه كما هي */}
            {/* T731 — **بطاقةُ الدعوة نزلت إلى آخر القائمة وتنتظر أسبوعاً** — 🆕 T743: بلا انتظار، وبشكل بطاقة المشترك (أحمد ٣ ديسمبر «٢أ»): العضوُ الجديدُ لا يُعرض عليه اشتراكٌ في
                أوّل أسبوع، وبعده تظهر تحت الصفوف لا فوقها — فأوّلُ ما يراه تحت حسابه ما يستعمله */}
            <View style={{ marginTop: 26 }}>
              {row("person", t.drawerProfile, openMe)}
              {/* 🆕 T936 — «سجلّ المشاهدة» صار «يوميات» (أحمد ١٢ ديسمبر: «اعتمد اليوميات»): الشاشةُ الجديدةُ لا رقاقةُ «مشاهدة» في «النشاط» */}
              {row("history", locale === "en" ? "Diary" : "يوميات", () => go({ pathname: "/diary", params: { from } }))}
              {/* 🆕 T954 — «النشاط» (تقييماتك · مراجعاتك · قوائمك) عاد إلى القائمة بعد «يوميات» (أحمد ١٢ ديسمبر: «النشاط وين؟»): حين صار السجلُّ
                  «يوميات» بقي النشاطُ بلا بابٍ إلّا «الكل» في الرئيسية */}
              {row("trending", t.activityTitle, () => go({ pathname: "/activity", params: { from } }))}
              {/* 🆕 D-1573 — **شاشتان قائمتان بلا بابٍ يُرى** (أحمد ٢٩ أكتوبر: «شي أستفيد منه» للفراغ — «١أ»): التقويمُ بابُه عنوانُ
                  «أسبوعك ›» وحدَه ويضيع إن أُخفي القسم، و«تقريرك» خلف الإحصائيات ثمّ «تقاريرك». بعد السجلّ لأنّ ثلاثتها عن مشاهدتك.
                  وسمُ PLUS لغير المشترك كربط المنصّات: كلتاهما تُقفل جزءاً له (`locked` في التقويم، `PlusLock` في التقرير) */}
              {/* 🆕 D-1606 — **التقويمُ ليس في القائمة** (أحمد ٣٠ أكتوبر بلقطة: «التقويم كالندر شيله من هنا ما نبيه يكون موجود»): صفحتُه باقيةٌ
                  وبابُها عنوانُ «أسبوعك ›» في الرئيسية؛ والقائمةُ لغير المشترك تقصر صفّاً فلا يختفي سطرُ اللغة كلُّه تحت الشاشة */}
              {/* T540 — «تقاريرك» للجميع: بلا وسم PLUS */}
              {/* 🆕 الباب الواحد (ت٤ «ج»): قصّةُ «إحصائياتك» أوّلَ مرّةٍ في الأسبوع، ثمّ الصفحة */}
              {/* 🆕 T-DRAWER (أحمد ١١ ديسمبر: «في القائمة نحتاج نضيف خيار التقويم») — **التقويمُ يعود إلى القائمة** (ينقض D-1606) بعد السجلّ، فثلاثتُها
                  عن مشاهدتك؛ والصفحةُ نفسُها تُقفل جزءَها لغير المشترك كما كانت */}
              {row("calendar", t.drawerCalendar, () => go({ pathname: "/calendar", params: { from: from ?? "home" } }))}
              {row("chart", t.drawerReport, () => close(() => openStats(router, from ?? "home")))}
              {/* 🆕 هجرة ٢٣٧ — «الربط» صفحةُ المدار، والمجانيُّ يربط جهازاً فلا وسمَ PLUS */}
              {row("link", t.linksTitle, () => go("/links"))}
              {/* 🆕 T357 — مرسى الجولة: خطوةُ القائمة تحيط هذا الصفَّ ويضغطه بنفسه فيدخل خطوةَ التخصيص بطريقها الحقيقيّ */}
              {row("sliders", t.drawerCustomize, () => go("/settings/home"), { anchor: customizeAnchor })}
              {row("gift", t.drawerInvite, () => go("/settings/invites"))}
            </View>

            <View style={{ flex: 1 }} />
            {plus || pitchPlus ? plusCard : null}
            {divider}
            {/* T600 — للمديرَين وحدهما، أوّلَ الصفوف الصغيرة لأنّها أكثرُ ما يفتحانه */}
            {me?.admin ? row("shield", t.drawerAdmin, openAdmin, { small: true }) : null}
            {row("settings", t.drawerSettings, () => go("/settings"), { small: true })}
            {row("help", t.drawerHelp, () => go("/settings/help"), { small: true })}
            {divider}
            <View style={{ height: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Pressable onPress={toggleLang} disabled={busy} accessibilityRole="button" accessibilityLabel={t.drawerLangAria(langNow)} hitSlop={4} style={({ pressed }) => ({ height: 44, flexDirection: "row", alignItems: "center", gap: 12, opacity: pressed || busy ? 0.6 : 1 })}>
                {/* 🆕 T320 — الكرةُ ٢٤ ⇐ ٢٢ والاسمُ ١٦ ⇐ ١٥ (خالد ٥ نوفمبر) — بخطِّ الصفوف فوقه */}
                <Icon name="globe" size={22} color={tokens.fg} />
                <Text size={15} weight="500">{langNow}</Text>
              </Pressable>
              <Pressable onPress={toggleTheme} disabled={busy} accessibilityRole="button" accessibilityLabel={isLight ? t.drawerToDark : t.drawerToLight} hitSlop={6} style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface, alignItems: "center", justifyContent: "center", opacity: pressed || busy ? 0.6 : 1 })}>
                {/* 🆕 T320 — الدائرةُ ٤٤ ⇐ ٤٠ والرمزُ ٢٠ ⇐ ١٨ (خالد: «اصغر درجة») — ومساحةُ اللمس كما كانت (٥٢) بـ`hitSlop` ٦ */}
                <Icon name={isLight ? "sun" : "moon"} size={18} color={tokens.fg} />
              </Pressable>
            </View>
            </ScrollView>
          </Reanimated.View>
        </GestureDetector>
      </GestureHandlerRootView>
      {/* 🆕 T790 — تأكيدُ اللغة في الوسط — وصفةُ تأكيد «حذف تقييمي» نفسُها (`FeedMenu`): عنوانٌ وسطرٌ وزرّان */}
      {askLang ? (
        <Sheet title={t.drawerLangTitle} onClose={() => setAskLang(false)} placement="center">
          <Text size={14} muted style={{ lineHeight: 22, marginBottom: 16 }}>{t.drawerLangAsk}</Text>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Button label={t.cancelLabel} variant="ghost" onPress={() => setAskLang(false)} />
            <View style={{ flex: 1 }}>
              <Button label={t.drawerLangYes} onPress={confirmLang} />
            </View>
          </View>
        </Sheet>
      ) : null}
    </View>
  );
}
