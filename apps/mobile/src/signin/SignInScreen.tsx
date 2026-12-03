import React, { useCallback, useEffect, useRef, useState } from "react";
import { BackHandler, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import * as AppleAuthentication from "expo-apple-authentication";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { GATE_HEADERS } from "../api";
import { APPLE_SIGN_IN } from "../auth";
import { CONFIG } from "../config";
import { rootsBorn } from "../bootRoot";
import { HOME_KEY, HOME_PATH } from "../home/useHome";
import { webLocale } from "../i18n";
import { opening } from "../opening/opening";
import { Icon } from "../icons";
import { Logo } from "../Logo";
import { prime, WELCOME_KEY } from "../prime";
import { session } from "../session";
import { shell, type SignInProvider } from "../shell";
import { useApp } from "../state";
import { radius, space, statusBarStyleOf } from "../theme";
import { Button, Text } from "../ui";
import { Preparing } from "../welcome/Preparing";
import { PosterWall, useWallPosters, withAlpha } from "../PosterWall";
import { useLayout } from "../layout";

/**
 * ====== شاشةُ الدخول الأصليّة (D-1344 · Phase 11-U · U1) ======
 *
 * قرارُ أحمد ١ («ابغى احولها اصلية») و٦ («سجل دخول اول»): من لم يدخل يرى هذه الشاشةَ لا صفحةَ الويب، ولا
 * تبويبَ يُفتح قبل الدخول — فلا «تصفّح أوّلاً» هنا.
 *
 * 🔑 **الدخولُ نفسُه لم يتغيّر**: الزرُّ ينادي `shell.signIn()` — وهو ما كانت تناديه رسالةُ `login` من صفحة الويب
 * حرفاً (`WebLayer.doLogin`: Google في المتصفّح ثمّ التسليمُ للويب). ما تغيّر هو الشاشةُ التي فوقه وما يليه:
 * **الشاشةُ تسأل الخادمَ بنفسها «أتمّ الترحيب؟»** برمز الدخول الذي في يدها — فمن أتمّه يهبط على الرئيسيّة الأصليّة
 * مباشرةً (كان يهبط على رئيسيّة الويب بعد كلِّ دخول)، ومن لم يُتمّه تُنزَل الشاشةُ فتظهر طبقةُ الويب بترحيبها
 * (الترحيبُ الأصليُّ المرحلةُ التالية). لا ينتظر أيٌّ منهما أن يُحمَّل الويب.
 *
 * ⚖️ ما سقط عن شاشة الويب بقراره: الشارةُ الإنجليزيّة (القرار ١٣ — النقاطُ الثلاثُ مكانها) و«تصفّح أوّلاً»
 * (القرار ٦). وما بقي: العنوانُ بسطرَيه، وجدارُ الملصقات المتحرّك («متحركة ببطئ مثل الويب») بأشهر الأعمال.
 *
 * 🆕 D-1350 (Phase 11-U · U3) — **زرُّ أبل على iOS وحدَه** (القرار ٣)، تحت زرّ Google وبقياسه: زرُّ أبل الرسميّ
 * (`AppleAuthenticationButton` — شرطُ إرشاداتها أن يكون بشكلها وألّا يصغر عن غيره). Google أوّلاً: حساباتُ Loopz
 * القائمةُ كلُّها به، ومن يدخل بأبل وقد أخفى بريدَه يولد له حسابٌ ثانٍ (مخرجُه «ربط حساب Google» في الإعدادات).
 *
 * 🆕 D-1350 — **بعد العودة من المزوّد: شاشةُ الشعار لا دائرةُ الزرّ** (تسجيلُ أحمد ١١ أكتوبر: دائرةٌ في الزرّ نصفَ
 * ثانية ثمّ شاشةٌ سوداءُ بدائرةٍ نصفَ ثانية؛ قرارُه «شاشة جاري الانتظار القديمة اضيفها هنا» و«يكمل رسمه دائماً ثم
 * يدخل»). تُرفع لحظةَ يعود ومعه ما يكفي للدخول (`onReturn` — فمن أغلق النافذةَ لا يراها)، وتبقى حتى يكتمل الرسمُ
 * **وتجهز الشاشةُ التالية** (`prime`: الرئيسيّةُ أو أوّلُ الترحيب، برمز الدخول نفسِه) — فتُفتح ممتلئة.
 */

const POINTS = [
  { icon: "check-line", key: "signInPoint1" },
  { icon: "calendar", key: "signInPoint2" },
  { icon: "people", key: "signInPoint3" },
] as const;

export function SignInScreen() {
  const { t, tokens, locale, themeId } = useApp();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState<SignInProvider | null>(null);
  /* 🆕 D-1350 — أبل متاحةٌ على هذا الجهاز؟ (iOS ١٣+؛ المحاكي القديم وأندرويد لا) */
  const [apple, setApple] = useState(false);
  useEffect(() => {
    if (!APPLE_SIGN_IN) return;
    let alive = true;
    AppleAuthentication.isAvailableAsync()
      .then((on) => {
        if (alive) setApple(on);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  /* 🆕 D-1350 — شاشةُ الشعار بعد العودة من المزوّد، ووعدُ اكتمال رسمها (بسقفٍ إن لم تُعلنه) */
  const [entering, setEntering] = useState(false);
  const drawn = useRef<{ p: Promise<void>; done: () => void } | null>(null);
  const raise = useCallback(() => {
    if (!drawn.current) {
      let done = () => {};
      const p = new Promise<void>((r) => {
        done = r;
      });
      drawn.current = { p, done };
    }
    setEntering(true);
  }, []);
  const lower = useCallback(() => {
    drawn.current = null;
    setEntering(false);
  }, []);
  /** اكتمل الرسمُ **و** انتهى التجهيز — أيُّهما تأخّر يُنتظر؛ والرسمُ لا يحبس أكثر من أربع ثوانٍ إن لم يُعلن */
  const settled = useCallback(async (ready: Promise<unknown>) => {
    const d = drawn.current?.p ?? Promise.resolve();
    await Promise.all([Promise.race([d, new Promise<void>((r) => setTimeout(r, 4000))]), ready.catch(() => {})]);
  }, []);
  /* D-1350 — شاشةُ الدخول لا تنتظر شبكة: أنميشنُ الفتح ينزل عنها متى اكتمل */
  useEffect(() => {
    opening.ready();
  }, []);
  const [failed, setFailed] = useState(false);
  /* 🆕 T749 — **الدخولُ على الآيباد** (المعتمد «شاشة الدخول»): جدارُ الملصقات بعرض الشاشة كما هو، والمحتوى عمودٌ بعرض ٤٨٠ في الوسط.
     أفقياً الزرّان تحت النقاط الثلاث مباشرة (الشاشةُ قصيرةٌ فلا يبتعدان إلى القاع)؛ عموديّاً في القاع كالجوال */
  const lay = useLayout();
  const col = lay.tablet ? { width: "100%" as const, maxWidth: 480, alignSelf: "center" as const } : null;
  const Scroller = lay.tier === "tabletLandscape" ? LandscapeScroll : React.Fragment;

  /* الجدارُ زينة: يُطلب بعد أن تُرسم الشاشة، ولا رمزَ معه (لا جلسةَ بعد)، وسقوطُه يتركها بلا خلفيّة (`PosterWall.tsx`) */
  const wall = useWallPosters();

  /* رجوعُ النظام يخرج من التطبيق: لا شيءَ خلف هذه الشاشة يُرجَع إليه (طبقةُ الويب تحتها صفحةُ الدخول القديمة) */
  useEffect(() => {
    if (Platform.OS !== "android") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      BackHandler.exitApp();
      return true;
    });
    return () => sub.remove();
  }, []);

  const signIn = useCallback(async (provider: SignInProvider) => {
    if (busy) return;
    setFailed(false);
    setBusy(provider);
    try {
      const r = await shell.signIn(provider, raise);
      if (!r.ok) {
        /* أغلق نافذةَ المزوّد بنفسه ⇒ لا رسالة؛ غيرُه خطأٌ يُقال (والشاشةُ تعود إن كانت رُفعت) */
        lower();
        if (!r.cancelled) setFailed(true);
        return;
      }
      raise();
      /* «أتمّ الترحيب؟» برمز الدخول نفسِه — لا ننتظر جلسةً مملوكةً تُسكّ ولا صفحةً تُحمَّل.
         `true` وحدَها تفتح الرئيسيّة: جوابٌ غائبٌ أو فاشلٌ يترك القرارَ للويب (حارسُه يعرف) لا يخمّنه. */
      let onboarded: boolean | null = null;
      try {
        const res = await fetch(`${CONFIG.apiBase}/api/v1/me`, { headers: { Accept: "application/json", ...GATE_HEADERS, Authorization: `Bearer ${r.access}`, "Cache-Control": "no-cache" } });
        const json = (await res.json().catch(() => null)) as { data?: { onboarded?: boolean } | null } | null;
        onboarded = typeof json?.data?.onboarded === "boolean" ? json.data.onboarded : null;
      } catch {
        onboarded = null;
      }
      if (onboarded === true) {
        /* 🆕 D-1350 — الرئيسيّةُ تُجلب خلف شاشة الشعار (سقفٌ خمسُ ثوانٍ) فتُفتح ممتلئة */
        await settled(prime(r.access, HOME_PATH, HOME_KEY, 5000));
        /* كما يرفعها الإقلاع (`rootsBorn(true)`: رجوعُها يخرج من التطبيق) — والويبُ يُكمل تسليمَه تحتها */
        if (router.canDismiss()) router.dismissAll();
        rootsBorn(true);
        router.push("/home");
        return;
      }
      /* 🆕 D-1347 — **لم يُتمّ ⇒ الترحيبُ الأصليّ**: العلامةُ تُكتب فيرفعه مستمعُها في الغلاف (`WebLayer.showWelcome` —
         يُنزل هذه الشاشةَ ويدفعه مكانَها). لا ننتظر صفحةَ ترحيب الويب: كان الانتظارُ لأجلها يوم كانت هي الترحيب. */
      if (onboarded === false) {
        /* 🆕 D-1350 — وأوّلُ الترحيب كذلك: حمولتُه في الكاش قبل أن يُرفع (كان يُفتح على دائرةٍ فوق شاشةٍ سوداء) */
        await settled(prime(r.access, "/api/v1/welcome", WELCOME_KEY, 5000));
        session.setWelcomePending(true);
        /* وإن كانت العلامةُ مكتوبةً من قبل فلم يتبدّل شيءٌ يسمعه أحد — يُرفع صراحةً (`showWelcome` لا يدفع مرّتين) */
        shell.showWelcome();
        return;
      }
      /* لم يُعرف (الجوابُ غاب) ⇒ الحكمُ للويب: الشاشةُ تبقى (والزرُّ يدور) حتى تصل صفحتُه تحتها. إن حوّله حارسُه إلى
         `/welcome` كُتبت العلامةُ (`WebLayer.onNav`) فرُفع الترحيبُ الأصليُّ ونزلت هذه معه؛ وإلّا تنزل بعد المهلة على ما
         وصل إليه الويب. ⚠️ **لا `dismissAll` بعد العلامة**: كان سيُنزل الترحيبَ الذي رُفع للتوّ. */
      const raised = await new Promise<boolean>((done) => {
        if (session.welcomePending()) {
          shell.showWelcome();
          return done(true);
        }
        const timer = setTimeout(() => {
          off();
          done(false);
        }, 8000);
        const off = session.onWelcome((on) => {
          if (!on) return;
          clearTimeout(timer);
          off();
          done(true);
        });
      });
      if (!raised) {
        await settled(Promise.resolve());
        if (router.canDismiss()) router.dismissAll();
      }
    } finally {
      setBusy(null);
    }
  }, [busy, router, raise, lower, settled]);

  const openDoc = useCallback((path: "/terms" | "/privacy") => {
    /* كانتا ويباً في المتصفّح المصغَّر (قرارُه ١٠ أكتوبر، ثمّ النسخةُ العارية `/app/…` — D-1345: صفحةُ الموقع فتحت الموقعَ كلَّه). */
    /* 🆕 «لا ويب في التطبيق» ٢ (١٩ أكتوبر) — **شاشةٌ أصليّةٌ تقرأ النصَّ الواحدَ من الخادم** (`/legal/[doc]`، قرارُ أحمد
       «شاشة تقرأ من الخادم»): لا متصفّحَ مصغَّراً ولا صفحةَ ويب. المسارُ عامٌّ فلا جلسةَ تلزمه، واللغةُ لغةُ هذه الشاشة. */
    router.push({ pathname: "/legal/[doc]", params: { doc: path === "/terms" ? "terms" : "privacy" } });
  }, [router]);

  const flipLang = useCallback(() => {
    const next = locale === "ar" ? "en" : "ar";
    /* كوكي لغة الويب أوّلاً (صفحةُ الترحيب ما زالت ويباً — تتبع اختيارَه هنا)، ثمّ لغةُ التطبيق: `webLocale.set`
       يحفظها ويعيد تحميلَ التطبيق لأنّ الاتّجاهَ ينقلب (قرارُ إقلاع) — فيعود إلى هذه الشاشة بلغته الجديدة. */
    shell.setWebLang(next);
    webLocale.set(next);
  }, [locale]);

  const actions = (
    <>
        {failed ? (
          <Text size={13} color={tokens.error} style={{ textAlign: "center", marginBottom: space.md }}>{t.signInFailed}</Text>
        ) : null}
        <Button label={t.loginContinueGoogle} busy={busy === "google"} disabled={!!busy} onPress={() => void signIn("google")} style={{ minHeight: 52 }} />
        {apple ? (
          <View pointerEvents={busy ? "none" : "auto"} style={{ marginTop: space.md, opacity: busy ? 0.6 : 1 }}>
            <AppleAuthentication.AppleAuthenticationButton
              buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
              buttonStyle={statusBarStyleOf(themeId) === "dark" ? AppleAuthentication.AppleAuthenticationButtonStyle.BLACK : AppleAuthentication.AppleAuthenticationButtonStyle.WHITE}
              cornerRadius={26}
              style={{ height: 52 }}
              onPress={() => void signIn("apple")}
            />
          </View>
        ) : null}
        {/* كلُّ قطعةٍ `Text` بنصِّها: المكوّنُ يختار الخطَّ لنصٍّ صِرف، وأبٌ فيه نصٌّ وعناصرُ معاً يسقط إلى خطّ النظام */}
        <Text size={12} style={{ textAlign: "center", marginTop: space.md + 2, lineHeight: 20 }}>
          <Text size={12} muted>{t.signInConsentLead}</Text>
          <Text size={12} style={{ textDecorationLine: "underline" }} onPress={() => openDoc("/terms")}>{t.signInConsentTerms}</Text>
          <Text size={12} muted>{t.signInConsentAnd}</Text>
          <Text size={12} style={{ textDecorationLine: "underline" }} onPress={() => openDoc("/privacy")}>{t.signInConsentPrivacy}</Text>
        </Text>
    </>
  );

  return (
    <View style={{ flex: 1, backgroundColor: tokens.bg, paddingTop: insets.top }}>
      {wall.data && wall.data.length >= 6 ? <PosterWall posters={wall.data} /> : null}

      <View style={{ flexDirection: "row", paddingHorizontal: space.lg, paddingTop: space.md }}>
        <Pressable
          onPress={flipLang}
          disabled={!!busy}
          hitSlop={8}
          accessibilityRole="button"
          style={{ borderWidth: 1, borderColor: tokens.border, borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: 6, backgroundColor: tokens.surface }}
        >
          <Text size={12} weight="600" muted>{t.signInOtherLang}</Text>
        </Pressable>
      </View>

      {/* أفقياً العمودُ كلُّه (والزرّان فيه) يتمرّر إن طال — آيباد ميني بخطٍّ مكبَّر (مراجعةُ الوكيل)؛ الجوالُ والعموديُّ كما كانا */}
      <Scroller>
      <View style={[{ flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: space.xl }, lay.tablet ? { paddingHorizontal: 0 } : null]}>
        <View style={[{ alignItems: "center", alignSelf: "stretch" }, col]}>
        <Logo size={84} />
        <Text size={26} weight="800" style={{ textAlign: "center", marginTop: space.xl, lineHeight: 38 }}>{t.landingH1a}</Text>
        <Text size={26} weight="800" color={tokens.accent} style={{ textAlign: "center", lineHeight: 38 }}>{t.landingH1b}</Text>

        <View style={{ alignSelf: "stretch", marginTop: space.xl + space.sm, gap: space.md }}>
          {POINTS.map((p) => (
            <View
              key={p.key}
              style={{ flexDirection: "row", alignItems: "center", gap: space.md, backgroundColor: tokens.surface, borderWidth: 1, borderColor: tokens.border, borderRadius: radius.card, paddingHorizontal: space.md + 2, paddingVertical: space.md }}
            >
              <View style={{ width: 34, height: 34, borderRadius: radius.control, backgroundColor: withAlpha(tokens.accent, 0.14), alignItems: "center", justifyContent: "center" }}>
                <Icon name={p.icon} size={18} color={tokens.accent} />
              </View>
              <Text size={15} weight="500" style={{ flex: 1 }}>{t[p.key]}</Text>
            </View>
          ))}
        </View>
        {lay.tier === "tabletLandscape" ? <View style={{ alignSelf: "stretch", marginTop: 40 }}>{actions}</View> : null}
        </View>
      </View>
      </Scroller>

      {lay.tier === "tabletLandscape" ? <View style={{ height: Math.max(insets.bottom, space.lg) + space.sm }} /> : (
      <View style={[{ paddingHorizontal: lay.tablet ? 0 : space.lg + 4, paddingBottom: Math.max(insets.bottom, space.lg) + space.sm }, col]}>{actions}</View>
      )}
      {entering ? (
        <View style={StyleSheet.absoluteFill}>
          <Preparing label={t.obSaving} once onDrawn={() => drawn.current?.done()} />
        </View>
      ) : null}
    </View>
  );
}

/** 🆕 T749 — العمودُ الأوسط أفقياً على الآيباد يتمرّر إن طال (آيباد ميني بخطٍّ مكبَّر) — والجوالُ بلا غلافٍ أصلاً */
function LandscapeScroll({ children }: { children?: React.ReactNode }) {
  return (
    <ScrollView showsVerticalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }}>
      {children}
    </ScrollView>
  );
}
