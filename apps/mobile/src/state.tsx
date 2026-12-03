import React, { createContext, useContext, useEffect, useMemo, useSyncExternalStore } from "react";
import { session as bridge } from "./session";
import { useQuery } from "@tanstack/react-query";
import { api, qk } from "./api";
import { useAuth } from "./auth";
import { currentLocale, dictFor, webLocale } from "./i18n";
import { themePref, tokensOf, type Tokens } from "./theme";
import { isThemeId } from "@/core/themes";
import { fontPrefs } from "./fontScale";
import type { Dict, Locale } from "@/core/i18n";

/** 🆕 T634 — بدءُ هذه التشغيلة: ما جُلب بعده من «من أنا» حيٌّ، وما قبله من ملفّ الكاش */
const BOOT_AT = Date.now();

/** ما يعيده `GET /api/v1/me` — الملفُّ بما يكفي للترويسة والإعدادات */
export type Me = {
  id: string;
  username: string | null;
  nickname: string | null;
  avatar_url: string | null;
  cover_url: string | null;
  bio: string | null;
  theme: string | null;
  theme_accent: string | null;
  is_private: boolean | null;
  timezone: string | null;
  plan: string | null;
  plus: boolean;
  partner: boolean;
  verified: boolean;
  founder: boolean;
  /** 🆕 بناء 1.14.0 — Loopz+ ذهبي (`/api/v1/me` يرسله منذ R184؛ خادمٌ أقدمُ لا يرسله ⇒ «لا») — منه شارةُ GOLD فوق رأس صاحبه */
  gold?: boolean;
  /** D-1105 — حجما الخطّ (خادمٌ أقدمُ لا يرسلهما ⇒ يبقى المحفوظُ على الجهاز) */
  font_ui?: string;
  font_content?: string;
  /** 🆕 T600 — مديرٌ (أحمد · خالد): يُظهر بابَ الإدارة في القائمة. للرسم وحدَه — الحارسُ في الخادم؛ خادمٌ أقدمُ لا يرسله ⇒ «لا» */
  admin?: boolean;
  /** 🆕 T731 — تاريخُ إنشاء الحساب (خادمٌ أقدمُ لا يرسله ⇒ تُعامل البطاقةُ كما كانت) */
  joined_at?: string | null;
} | null;

type AppState = { locale: Locale; t: Dict; tokens: Tokens; themeId: string | null; me: Me; meLoading: boolean; fontsReady: boolean };
const Ctx = createContext<AppState | null>(null);

/**
 * حالةُ التطبيق الواحدة: اللغةُ والقاموسُ والثيمُ ومن أنا.
 * **الثيمُ من الجهاز** (`themePref`) و«من أنا» يصحّحه — فلا وميضَ عند الإقلاع ولا لمسةَ بلا أثر.
 */
export function AppStateProvider({ children, fontsReady }: { children: React.ReactNode; fontsReady: boolean }) {
  const { session } = useAuth();
  /* 🆕 D-946 — اللغةُ من الويب حين بلّغها، وتتبدّل حيّةً حين يبدّلها المستخدم */
  const locale = useSyncExternalStore(webLocale.subscribe, currentLocale, currentLocale);
  /* 🆕 Phase 11 · B1 — الرمزُ من الجسر لا من جلسةٍ مخزونة: «مَن أنا» (والثيمُ
     معه) يُجلب حين يحمل الغلافُ رمزَ وصولٍ، أي حين تُفتح شاشةٌ أصليّة. */
  const bridged = useSyncExternalStore(bridge.subscribe, bridge.has, bridge.has);
  /* 🔴 D-1128 — **«من أنا» يُفعَّل بأثر الجلسة لا بالرمز الحاضر** (مسبارُ 1.12.0 مرّتين:
     `me=none meStatus=pending/idle token=0` بعد حفظٍ ناجح): `has()` يرفض رمزاً باقيه دون ٣٠ث،
     فكان الاستعلامُ معطَّلاً لا فاشلاً — لا يُطلب أصلاً، وهيكلُ الإعدادات ينتظر ما لن يأتي.
     و`api()` يطلب الرمزَ بنفسه قبل النداء، فشرطُ الرمز هنا لم يكن يحمي شيئاً. */
  const seen = useSyncExternalStore(bridge.subscribe, bridge.seen, bridge.seen);
  const on = !!session || bridged || seen;
  const me = useQuery({
    queryKey: qk.tag("user:me:profile"),
    queryFn: async () => (await api<Me>("/api/v1/me")).data,
    enabled: on,
    /* 🆕 T634 — «من أنا» تعود الآن من ملفّ الكاش؛ و`staleTime` العامّ (دقيقة) كان سيجعل إعادةَ تحميلٍ قريبةً (تحديثٌ وصل) تكتفي
       بالمحفوظ طوالَ التشغيلة: لا نبضَ حضور (`touch_presence`) ولا `requalify` ولا تصحيحَ خطّةٍ أو ثيم. صفرٌ = تُجلب مرّةً في
       كلِّ تشغيلةٍ حين يصل الرمز، كما كانت قبل الحفظ */
    staleTime: 0,
  });
  /* 🆕 T634 — **التصحيحان الآتيان من «من أنا» الحيّة وحدَها لا من الملفّ** (مراجعةُ T634): المحفوظُ قد يكون أقدمَ من اختيارٍ على
     الجهاز (غيّر الخطَّ ثمّ أغلق التطبيقَ قبل أن يُكتب الملفّ)، فيعيده قديماً حتّى يصل الجديد — أو يبقيه بلا شبكة. الجهازُ مصدرُهما
     الأوّل أصلاً (D-1105 · D-1125)، و«من أنا» تصحّحهما حين تُجلب. ⚖️ **بالطابع لا بـ`isFetchedAfterMount`**: الملفُّ يعيد عدّادَ
     التحديث معه، فإن أُعيد بعد أن رُكّب المراقبُ صار «جُلب بعد التركيب» وهو قديم؛ وجلبٌ فشل يرفعه أيضاً. والطابعُ يبقى طابعَ
     الملفّ القديم حتّى ينجح جلبٌ في هذه التشغيلة */
  const live = me.dataUpdatedAt > BOOT_AT;
  /* D-1105 — «من أنا» يصحّح حجمَ الخطّ المحفوظ على الجهاز إن غيّره صاحبُه من الويب أو من جهازٍ آخر */
  const fu = live ? me.data?.font_ui : undefined;
  const fc = live ? me.data?.font_content : undefined;
  useEffect(() => {
    if (fu && fc) fontPrefs.set(fu, fc);
  }, [fu, fc]);
  /* D-1125 — الثيمُ من الجهاز أوّلاً؛ و«من أنا» يصحّحه حين تتبدّل قيمتُه هو (من الويب أو جهازٍ آخر أو
     بعد الحفظ). الاعتمادُ على القيمة لا على الكائن: لمسةٌ جديدةٌ لا يعيدها «من أنا» القديمُ إلى ما كان */
  const localTheme = useSyncExternalStore(themePref.subscribe, themePref.get, themePref.get);
  const meTheme = me.data?.theme;
  const liveTheme = live ? meTheme : undefined;
  useEffect(() => {
    if (liveTheme) themePref.set(liveTheme);
  }, [liveTheme]);
  const themeId = localTheme ?? meTheme ?? null;
  const value = useMemo<AppState>(
    () => ({
      locale,
      t: dictFor(locale),
      tokens: tokensOf(themeId),
      themeId,
      me: me.data ?? null,
      meLoading: on && me.isLoading,
      fontsReady,
    }),
    [locale, me.data, me.isLoading, on, fontsReady, themeId],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/**
 * 🆕 T690 — **ثيمٌ لجزءٍ من الشاشة** (أحمد «٣أ حتى ثيم الحساب يراه من يزور حسابه»): ملفُّ غيرك يُرسم بثيم صاحبه — الرموزُ
 * (`tokens`) وحدها تتبدّل داخله، واللغةُ و«من أنا» كما هي. معرّفٌ غائبٌ أو مجهولٌ ⇒ لا تغيير (ثيمُ القارئ).
 */
export function ThemeScope({ themeId, children }: { themeId: string | null | undefined; children: React.ReactNode }) {
  const v = useApp();
  const on = !!themeId && isThemeId(themeId) && themeId !== v.themeId;
  const value = useMemo<AppState>(() => (on ? { ...v, tokens: tokensOf(themeId), themeId: themeId! } : v), [on, v, themeId]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useApp outside AppStateProvider");
  return v;
}
