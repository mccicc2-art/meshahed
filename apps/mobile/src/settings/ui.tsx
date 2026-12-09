import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { ActivityIndicator, BackHandler, I18nManager, Platform, Pressable, ScrollView, Text as RNText, View, type ViewInstance } from "react-native";
import { useRouter } from "expo-router";
import { GestureHandlerRootView, ScrollView as GHScrollView } from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useApp } from "../state";
import { Button, Text, TopBar, TextInput } from "../ui";
import { Icon, type IconName } from "../icons";
import { radius } from "../theme";
import { haptic } from "../haptics";
import { PAGE_PAD } from "../home/Section";
import { ToastHost, type ToastHostRef } from "../HoldHost";
import { SYSTEM_FONT_CAP } from "../fontScale";
import { Chip } from "../library/Chip";
import { DropMenu, measureAnchor, type Anchor, type DropRow } from "../library/HoldMenu";
import { tabletUiSize, useLayout, useTabletUI } from "../layout";

/**
 * ====== الإعداداتُ أصليّاً — العائلاتُ الأربع (Phase 11-I) ======
 *
 * 🔑 **الشكلُ للتطبيق، والوظائفُ من الويب** (D-1067): هذه ترجمةُ
 * `SettingsPageLayout` · `SettingsGroup` · `SettingsRow` ·
 * `SettingsOptionRow` · `ToggleRow` بأرقام الويب نفسِها (صفٌّ ٥٦ · بطاقةٌ `surface`
 * بزاوية `card` · فواصلُ `divider` · عنوانُ مجموعةٍ ١٢ خافت) — **ولا عائلةَ
 * صفٍّ ثانية**: بطاقةُ الحساب صفٌّ رمزُه وجهُك (D-849).
 *
 * الترويسةُ الشريطُ الواحد (`TopBar` — D-1624 · العنوانُ في المنتصف · الرجوعُ
 * في البداية) — ترويسةٌ واحدةٌ للشاشات المدفوعة لا اثنتان.
 */
export const ROW_H = 56;

/**
 * 🆕 T729 (الإعداداتُ على الآيباد — التصميمُ المعتمد) — **اللوحتان**: القائمةُ (`menu`) والقسمُ (`detail`) يُرسمان جنباً إلى جنب تحت شريطٍ
 * واحد يملكه `SettingsSplit`. فالصفحةُ داخل لوحةٍ بلا شريطها ولا حاشية الساعة، والقسمُ يكتب اسمَه عنواناً كبيراً أعلى محتواه،
 * والقائمةُ تضيء صفَّ القسم المفتوح وتبدّله في مكانه بدل أن تدفع صفحة. خارجَ اللوحتين (الجوال) السياقُ فارغٌ وكلُّ شيءٍ كما كان
 */
export type SettingsPaneCtx = {
  role: "menu" | "detail";
  active?: string;
  pick?: (section: string) => void;
  /** رجوعُ القسم الحارس (تعديلاتٌ لم تُحفظ — `onBack`): يسجّله القسمُ هنا فيمرّ عليه رجوعُ الشريط الواحد قبل أن يغادر (مراجعةُ الوكيل) */
  guard?: { current: (() => void) | null };
  /** 🆕 T729 — في القسم تعديلاتٌ لم تُحفظ (`unsaved`): تبديلُ القسم من القائمة يسأل قبله */
  dirty?: { current: boolean };
};
export const SettingsPane = createContext<SettingsPaneCtx | null>(null);
export function useSettingsPane(): SettingsPaneCtx | null {
  return useContext(SettingsPane);
}
/** 🆕 T711 — عرضُ عنوان الحقل الجانبيّ (`Field inline`): ثابتٌ فتبدأ الصناديقُ من خطٍّ واحد مهما طال الاسم */
const INLINE_LABEL_W = 104;

/** `toast` — مرجعُ مضيف الإشعار الواحد (القاعدة ٣) يُرسم فوق المحتوى لا داخل التمرير */
/**
 * 🆕 T892 — **`@` على سطر اسم المستخدم نفسِه** (أحمد ٩ ديسمبر: «اليوزر خله على نفس الخط مع @»): كانت السابقةُ تُرسم بخطّ الواجهة
 * (`Text` — خطٌّ عربيٌّ بارتفاعٍ وهوامشَ أخرى) والحقلُ بخطّ النظام، فيتوسّطان صندوقَين مختلفَي الارتفاع ويفترق السطران. الآن
 * بخطّ الحقل نفسِه ومقاسِه (وسلّمِ الآيباد نفسِه — `TextInput` في `ui`) بلا حشوٍ ولا ارتفاعِ سطر: صندوقان متساويان فخطٌّ واحد.
 */
function FieldPrefix({ text }: { text: string }) {
  const { tokens } = useApp();
  const tab = useTabletUI();
  return (
    <RNText maxFontSizeMultiplier={SYSTEM_FONT_CAP} style={{ fontSize: tab ? tabletUiSize(16) : 16, color: tokens.muted, padding: 0, includeFontPadding: false, textAlignVertical: "center" }}>
      {text}
    </RNText>
  );
}

export function SettingsScreen({
  title,
  children,
  onBack,
  toast,
  action,
  overlay,
  pinned,
  gestures,
  unsaved,
  wide,
}: {
  title: string;
  /** 🆕 T778 — بعرض اللوح كلِّه على الآيباد (أعمدةُ `SplitCols` · صفحةُ الربط بلوحاتها) — وإلّا فالمحتوى ٧٦٠ في لوح القسم */
  wide?: boolean;
  /** 🆕 T729 — تعديلاتٌ لم تُحفظ: في لوحتَي الآيباد يسأل تبديلُ القسم من القائمة قبل أن يرميها */
  unsaved?: boolean;
  children: React.ReactNode;
  /** 🆕 D-1322 — ما يثبت تحت الترويسة فوق التمرير (تبويبا «التخصيص» ومعاينتُه): الخياراتُ تمرّ تحته وهو تحت العين */
  pinned?: React.ReactNode;
  onBack?: () => void;
  toast?: React.Ref<ToastHostRef>;
  /** 🆕 D-1106 — فعلُ الترويسة في طرفها الآخر («حفظ» في تعديل الملف — `SettingsPageLayout action`) */
  action?: React.ReactNode;
  /** ما يُرسم فوق الشاشة كلِّها (ورقةُ «تعديلاتٌ لم تُحفظ») */
  overlay?: React.ReactNode;
  /**
   * 🆕 D-1397 — **شاشةٌ فيها سحبٌ داخل التمرير** («ودجت لوبز»). `locked` يقفل تمريرَ الصفحة ما دام صفٌّ ممسوكاً.
   * بلاغُ أحمد بتسجيل (١٤ أكتوبر): المقبضُ لا يحرّك شيئاً والصفحةُ تتمرّر. السببان: لا جذرَ إيماءاتٍ فوق الإعدادات
   * (الجذرُ محلّيٌّ عن قصد — `TabSlide` و`Sheet`) فالمقبضُ لا يسمع، وتمريرُ RN العاديُّ خارجَ منسّق الإيماءات فيأخذ
   * اللمسَ أوّلَ ما يتحرّك. فهنا جذرٌ محلّيٌّ وتمريرُ المكتبة نفسِها — **لهذه الشاشة وحدَها**: الإعداداتُ الأخرى كما هي.
   */
  gestures?: { locked: boolean };
}) {
  const { tokens, t } = useApp();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const pane = useSettingsPane();
  const tabUI = useTabletUI();
  useEffect(() => {
    if (pane?.role !== "detail" || !pane.guard) return;
    const g = pane.guard;
    g.current = onBack ?? null;
    return () => {
      if (g.current === onBack) g.current = null;
    };
  }, [pane, onBack]);
  useEffect(() => {
    if (pane?.role !== "detail" || !pane.dirty) return;
    const d = pane.dirty;
    d.current = !!unsaved;
    return () => {
      d.current = false;
    };
  }, [pane, unsaved]);
  const back = useCallback(() => {
    if (onBack) return onBack();
    if (router.canGoBack()) router.back();
    else router.replace("/web");
  }, [router, onBack]);
  useEffect(() => {
    /* T729 — في اللوحتين الرجوعُ للشريط الواحد (`SettingsSplit`)، فلا تسجّل كلُّ لوحةٍ رجوعَها */
    if (Platform.OS !== "android" || pane) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      back();
      return true;
    });
    return () => sub.remove();
  }, [back, pane]);
  const Scroll = gestures ? GHScrollView : ScrollView;
  const page = (
    <View style={{ flex: 1, backgroundColor: tokens.bg, paddingTop: pane ? 0 : insets.top }}>
      {/* 🆕 D-1624 — الشريطُ الواحد: الرجوعُ بالسهم الواحد في مكانه في كلِّ صفحة، والاسمُ في الوسط، والفعلُ في الطرف */}
      {pane ? (
        pane.role === "detail" ? (
          /* T729 — القسمُ في لوحته: اسمُه عنوانٌ كبيرٌ في البداية وفعلُه («حفظ») في الطرف — الشريطُ للّوحتين معاً فوقهما */
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: PAGE_PAD, paddingTop: 18, paddingBottom: 10 }}>
            <Text size={22} weight="800" numberOfLines={1} style={{ flex: 1 }}>{title}</Text>
            {action ?? null}
          </View>
        ) : null
      ) : (
        <TopBar title={title} onBack={back} backLabel={t.closeLabel} end={action ?? undefined} />
      )}
      {pinned ? <View style={{ paddingHorizontal: PAGE_PAD, paddingTop: 4, paddingBottom: 10, gap: 10 }}>{pinned}</View> : null}
      <Scroll
        scrollEnabled={!gestures?.locked}
        /* 🆕 T778 — في لوح القسم على الآيباد المحتوى كلُّه ٧٦٠ (كان شرحُ الصفّ يمتدّ إلى ٩٢٠): يُقرأ بلا التفاتٍ عبر الشاشة، وحافّتُه واحدة */
        contentContainerStyle={{ paddingHorizontal: PAGE_PAD, paddingTop: 4, paddingBottom: insets.bottom + 24, gap: 16, ...(tabUI && pane?.role === "detail" && !wide ? { maxWidth: 760 + PAGE_PAD * 2, width: "100%" as const } : null) }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </Scroll>
      {toast ? <ToastHost hostRef={toast} bottom={insets.bottom} /> : null}
      {overlay}
    </View>
  );
  return gestures ? <GestureHandlerRootView style={{ flex: 1 }}>{page}</GestureHandlerRootView> : page;
}

/**
 * 🆕 T753 (الصورُ المعتمدة r15-appearance · -set-content · -set-profile · -set-widget · -set-import · -set-customize) — **عمودان في لوح القسم
 * أفقياً على الآيباد**: القسمُ يمرّر قطعتيه (`start` · `end`) فتُرسمان جنباً إلى جنب حين يكون في لوح التقسيم والنافذةُ أفقيّة، ومكدّستين
 * كما كانتا في كلِّ حالٍ أخرى (الجوال · العموديّ · الصفحةُ الكاملة) — الأبناءُ أنفسُهم بلا نسخة، والمسافةُ ١٦ كمسافة الصفحة.
 */
/** 🆕 T753 — هل تُقسَم لوحةُ التفاصيل عمودين؟ (الآيباد بالعرض فقط) — لشاشةٍ تنقل جزءًا مثبَّتًا (معاينة) إلى العمود الثاني */
export function useSplitCols(): boolean {
  const pane = useSettingsPane();
  const { tier } = useLayout();
  return pane?.role === "detail" && tier === "tabletLandscape";
}

export function SplitCols({ start, end, startFlex = 1, portraitMax }: { start: React.ReactNode; end: React.ReactNode; startFlex?: number; portraitMax?: number }) {
  const two = useSplitCols();
  const { tier } = useLayout();
  // لا عمودَ فارغًا: إن غاب الطرفُ الثاني (مثلًا لا مزوّدَ X) بقي الأوّلُ وحده بعرض اللوحة
  if (two && end != null && end !== false) {
    return (
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 24 }}>
        {/* نسبةُ العمودين من التصميم: الملفُّ الشخصيّ ٦٠/٤٠ لأنّ بطاقتَه الرئيسيّة أعرض محتوًى من حساباتها المرتبطة */}
        <View style={{ flex: startFlex, minWidth: 0, gap: 16 }}>{start}</View>
        <View style={{ flex: 1, minWidth: 0, gap: 16 }}>{end}</View>
      </View>
    );
  }
  /* 🆕 T753 — صفحاتُ الأجهزة بالطول عمودٌ واحدٌ بعرض ٧٢٠ في الوسط (r15-dev-*-P) — سطرٌ بعرض الآيباد كلِّه لا يُقرأ */
  if (portraitMax && tier === "tabletPortrait")
    return (
      <View style={{ width: "100%", maxWidth: portraitMax, alignSelf: "center", gap: 16 }}>
        {start}
        {end}
      </View>
    );
  return (
    <>
      {start}
      {end}
    </>
  );
}

/** `SettingsGroup` — عنوانٌ خافتٌ فوق بطاقةٍ بفواصل؛ الأبناءُ صفوفٌ والفاصلُ بين كلِّ اثنين */
/**
 * 🆕 T762 — **عنوانُ قسمٍ في الصفحة وسطرُه** (كان `SectionTitle` في صفحة الربط — T758): صفحاتٌ تُقرأ أقساماً لا مجموعاتِ إعداد
 * (الربط · الاستيراد) عنوانُها هذا الواحد؛ و`Group label` الصغيرُ يبقى لقوائم الإعدادات. شكلان لشيئين، لا نسختان من شيء.
 */
export function PageSectionTitle({ title, sub }: { title: string; sub?: string }) {
  return (
    <View style={{ paddingHorizontal: 4 }}>
      <Text size={16} weight="800">{title}</Text>
      {sub ? <Text size={12.5} muted style={{ marginTop: 3 }}>{sub}</Text> : null}
    </View>
  );
}

export function Group({ label, children }: { label?: string; children: React.ReactNode }) {
  const { tokens } = useApp();
  const rows = React.Children.toArray(children).filter(Boolean);
  return (
    <View>
      {label ? <Text size={12} weight="600" muted style={{ paddingHorizontal: 4, marginBottom: 6 }}>{label}</Text> : null}
      <View style={{ borderRadius: radius.card, backgroundColor: tokens.surface, overflow: "hidden" }}>
        {rows.map((r, i) => (
          <View key={i} style={i > 0 ? { borderTopWidth: 1, borderTopColor: tokens.divider } : undefined}>{r}</View>
        ))}
      </View>
    </View>
  );
}

/** `SettingsRow` — رمزٌ · عنوانٌ وسطرٌ تحته · قيمةٌ · سهمٌ حين يكون باباً */
export function Row({
  icon,
  title,
  subtitle,
  value,
  onPress,
  danger,
  trailing,
  leading,
  disabled,
  busy,
  badge,
  selected,
}: {
  icon?: IconName;
  title: string;
  subtitle?: string;
  value?: string;
  onPress?: () => void;
  danger?: boolean;
  /** ما يُرسم بدل السهم (مفتاحٌ · سهمُ الطيّ) */
  trailing?: React.ReactNode;
  /** ما يُرسم بدل الرمز (وجهُ الحساب في بطاقته) */
  leading?: React.ReactNode;
  disabled?: boolean;
  /** 🆕 D-1103 — بابٌ يُفتح الآن: دوّارةٌ مكانَ السهم حتى تصل الصفحة */
  busy?: boolean;
  /** 🆕 تصاميمُ الإعدادات (١٩ أكتوبر) — وسمٌ قبل السهم لا بدلَه («نشط» عند الاشتراك، «تم التحقق» عند البريد) */
  badge?: React.ReactNode;
  /** 🆕 T729 — صفُّ القسم المفتوح بجانب القائمة على الآيباد: أرضيّةٌ بلون التمييز خفيفةً ورمزُه ذهبيّ */
  selected?: boolean;
}) {
  const { tokens } = useApp();
  const tab = useTabletUI();
  const color = danger ? tokens.error : tokens.fg;
  const body = (
    <>
      {leading ?? (icon ? <Icon name={icon} size={20} color={danger ? tokens.error : selected ? tokens.accent : tokens.muted} /> : null)}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text size={15} weight="600" color={color} numberOfLines={1}>{title}</Text>
        {subtitle ? <Text size={12} weight="500" muted numberOfLines={2} style={{ marginTop: 2 }}>{subtitle}</Text> : null}
      </View>
      {value ? <Text size={14} muted numberOfLines={1} style={{ maxWidth: "40%" }}>{value}</Text> : null}
      {badge ?? null}
      {trailing !== undefined ? trailing : onPress ? <Chevron busy={busy} /> : null}
    </>
  );
  /* 🆕 T778 — الصفُّ على الآيباد ٦٤ والحشوةُ ١٣ (الخطُّ والرمزُ يكبران بسلّمهما) */
  const style = { flexDirection: "row" as const, alignItems: "center" as const, gap: tab ? 14 : 12, minHeight: tab ? 64 : ROW_H, paddingHorizontal: 14, paddingVertical: tab ? 13 : 10 };
  if (!onPress) return <View style={[style, disabled ? { opacity: 0.5 } : null]}>{body}</View>;
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityState={selected ? { selected: true } : undefined} style={({ pressed }) => [style, { backgroundColor: pressed ? tokens.surface2 : selected ? tokens.accent + "1F" : "transparent", opacity: disabled ? 0.5 : 1 }]}>
      {body}
    </Pressable>
  );
}

/** سهمُ «باب» — يشير إلى الأمام في الاتّجاهين (`-rotate-90 rtl:rotate-90`) */
export function Chevron({ open, busy }: { open?: boolean; busy?: boolean }) {
  const { tokens } = useApp();
  /* D-1103 — الدوّارةُ في مقاس السهم نفسِه (١٨) فلا يتحرّك شيءٌ في الصفّ */
  if (busy) return <ActivityIndicator size={Platform.OS === "android" ? 18 : "small"} color={tokens.muted} />;
  const deg = open ? "0deg" : I18nManager.isRTL ? "90deg" : "-90deg";
  return (
    <View style={{ transform: [{ rotate: deg }] }}>
      <Icon name="chevron-down" size={18} color={tokens.muted} />
    </View>
  );
}

/** `SettingsOptionRow` — قرصٌ حلقةٌ ونقطة لا يتبدّل مقاسُه بين الحالتين فلا يزحف النصّ */
export function OptionRow({ selected, title, subtitle, onSelect, onReselect, disabled }: { selected: boolean; title: string; subtitle?: string; onSelect: () => void; /** 🆕 T649 — لمسُ المختار نفسِه (ورقةُ «متى شاهدتها؟»: «الآن» المختارةُ تُغلق) */ onReselect?: () => void; disabled?: boolean }) {
  const { tokens } = useApp();
  const tab = useTabletUI();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={() => {
        if (selected) {
          onReselect?.();
          return;
        }
        haptic.pick();
        onSelect();
      }}
      style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: tab ? 64 : ROW_H, paddingHorizontal: 16, paddingVertical: 12, borderRadius: radius.control, backgroundColor: pressed ? tokens.surface2 : "transparent", opacity: disabled ? 0.5 : 1 }]}
    >
      <View style={{ width: tab ? 28 : 24, height: tab ? 28 : 24, borderRadius: tab ? 14 : 12, borderWidth: 2, borderColor: selected ? tokens.accent : tokens.border, alignItems: "center", justifyContent: "center" }}>
        <View style={{ width: tab ? 14 : 12, height: tab ? 14 : 12, borderRadius: tab ? 7 : 6, backgroundColor: selected ? tokens.accent : "transparent" }} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text size={15} weight="600" numberOfLines={1}>{title}</Text>
        {subtitle ? <Text size={12} weight="500" muted style={{ marginTop: 2 }}>{subtitle}</Text> : null}
      </View>
    </Pressable>
  );
}

/** لوحُ الخيارات — `SettingsOptionList`: قائمةٌ داخل بطاقةٍ أدكن */
export function OptionList({ children }: { children: React.ReactNode }) {
  const { tokens } = useApp();
  return <View accessibilityRole="radiogroup" style={{ borderRadius: radius.control, backgroundColor: tokens.bg, borderWidth: 1, borderColor: tokens.divider, paddingVertical: 4 }}>{children}</View>;
}

/** `ToggleRow` — كبسولةٌ ٤٤×٢٦ بقرصٍ يزحف؛ المختارُ بلون التمييز */
export function Toggle({ icon, label, hint, checked, onChange, disabled }: { icon?: IconName; label: string; hint?: string; checked: boolean; onChange: () => void; disabled?: boolean }) {
  return (
    <Row
      icon={icon}
      title={label}
      subtitle={hint}
      onPress={onChange}
      disabled={disabled}
      trailing={<SwitchPill checked={checked} />}
    />
  );
}

/** رسمُ المفتاح وحدَه — لـ`Toggle` ولمن يضعه داخل بطاقةٍ بلا صفّ (بطاقتي في لوحة الداعمين): رسمٌ واحدٌ لا نسختان */
export function SwitchPill({ checked }: { checked: boolean }) {
  const { tokens } = useApp();
  /* 🆕 T778 — المفتاحُ على الآيباد ٥٢×٣١ (المعتمد) */
  const tab = useTabletUI();
  return (
    <View accessibilityRole="switch" accessibilityState={{ checked }} style={{ width: tab ? 52 : 44, height: tab ? 31 : 26, borderRadius: tab ? 15.5 : 13, backgroundColor: checked ? tokens.accent : tokens.surface2, padding: 3, alignItems: checked ? "flex-end" : "flex-start", justifyContent: "center" }}>
      <View style={{ width: tab ? 25 : 20, height: tab ? 25 : 20, borderRadius: tab ? 12.5 : 10, backgroundColor: checked ? tokens.onAccent : tokens.muted }} />
    </View>
  );
}

/** هيكلُ الفهرس أثناء أوّل جلب — صفوفٌ `surface2` بارتفاع الصفّ (هيكلُ «اكتشف» — D-1092) */
export function RowsSkeleton({ rows = 4 }: { rows?: number }) {
  const { tokens } = useApp();
  /* 🆕 T778 — بقامة الصفّ على الآيباد (٦٤) */
  const tab = useTabletUI();
  return (
    <View style={{ borderRadius: radius.card, backgroundColor: tokens.surface, overflow: "hidden" }}>
      {Array.from({ length: rows }).map((_, i) => (
        <View key={i} style={{ height: tab ? 64 : ROW_H, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, borderTopWidth: i ? 1 : 0, borderTopColor: tokens.divider }}>
          <View style={{ width: 20, height: 20, borderRadius: 6, backgroundColor: tokens.surface2 }} />
          <View style={{ height: 14, width: `${45 + (i % 3) * 12}%`, borderRadius: 6, backgroundColor: tokens.surface2 }} />
        </View>
      ))}
    </View>
  );
}

/**
 * 🆕 D-1106 — **حقلُ نموذجٍ داخل بطاقة** (`EditProfileForm` · `VerifyScreen`): عنوانٌ ١٢ خافتٌ فوق نصٍّ ١٦
 * بلا إطار (البطاقةُ هي الإطار — «ولا عائلةَ حقولٍ ثانية»، القاعدة ٣). `ltr` للمعرّفات والروابط،
 * `prefix` لـ`@`، و`counter` يعدّ نحو `maxLength` ويحمرّ عند بلوغه. ١٦ ثابتةٌ لا تتبع حجمَ الخطّ — كحقول الويب.
 */
export function Field({
  label,
  value,
  onChange,
  placeholder,
  maxLength,
  multiline,
  lines = 1,
  ltr,
  prefix,
  counter,
  hint,
  editable = true,
  autoFocus,
  boxed,
  inline,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  maxLength?: number;
  multiline?: boolean;
  lines?: number;
  ltr?: boolean;
  prefix?: string;
  counter?: boolean;
  hint?: string;
  editable?: boolean;
  /** D-1324 — حقلٌ يُفتح لأجله اللوح (اسمُ التنسيق): لوحةُ المفاتيح تصعد معه */
  autoFocus?: boolean;
  /**
   * 🆕 T711 — **الإدخالُ في صندوقٍ بإطار** (أحمد ٢ ديسمبر: «حطها في مربع، ماهو واضح انه يقدر يكتب»): العنوانُ فوقه، والتلميحُ
   * والعدّادُ تحته. خيارٌ في `Field` لا حقلٌ ثانٍ: لونُ المثال وسقفُ الخطّ والاتّجاهُ قاعدةٌ واحدة.
   */
  boxed?: boolean;
  /** 🆕 T711 — والعنوانُ **بجانب** الصندوق في سطرٍ واحد (الاسمُ الظاهر واسمُ المستخدم): عرضُه ثابتٌ فتبدأ الصناديقُ من خطٍّ واحد */
  inline?: boolean;
}) {
  const { tokens } = useApp();
  const full = maxLength !== undefined && value.length >= maxLength;
  if (boxed || inline) {
    const box = (
      <View style={{ flex: inline ? 1 : undefined, minWidth: 0, flexDirection: "row", alignItems: multiline ? "flex-start" : "center", gap: 4, minHeight: 46, borderRadius: radius.control, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.bg, paddingHorizontal: 12, paddingVertical: 10, direction: ltr ? "ltr" : undefined }}>
        {prefix ? <FieldPrefix text={prefix} /> : null}
        <TextInput maxFontSizeMultiplier={SYSTEM_FONT_CAP}
          value={value}
          onChangeText={onChange}
          placeholder={placeholder}
          placeholderTextColor={tokens.disabled}
          maxLength={maxLength}
          multiline={multiline}
          editable={editable}
          autoFocus={autoFocus}
          accessibilityLabel={label}
          autoCapitalize={ltr ? "none" : "sentences"}
          autoCorrect={!ltr}
          style={{ flex: 1, minWidth: 0, padding: 0, fontSize: 16, lineHeight: multiline ? 24 : undefined, minHeight: multiline ? lines * 24 : undefined, color: tokens.fg, textAlign: "left", writingDirection: ltr ? "ltr" : undefined, textAlignVertical: multiline ? "top" : "center", /* T892 — صندوقُ الحقل بلا حشو الخطّ كسابقته (`FieldPrefix`) فيتّفق سطراهما */ includeFontPadding: !!prefix && !multiline ? false : undefined }}
        />
      </View>
    );
    const below = hint || (counter && maxLength !== undefined) ? (
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8, marginTop: 6, marginStart: inline ? INLINE_LABEL_W + 12 : 0 }}>
        {hint ? <Text size={12} muted style={{ flex: 1, writingDirection: ltr ? "ltr" : undefined }}>{hint}</Text> : <View style={{ flex: 1 }} />}
        {counter && maxLength !== undefined ? (
          <Text size={12} color={full ? tokens.error : tokens.muted} style={{ fontVariant: ["tabular-nums"], writingDirection: "ltr" }}>{`${value.length} / ${maxLength}`}</Text>
        ) : null}
      </View>
    ) : null;
    return (
      <View>
        {inline ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Text size={14} weight="600" color={tokens.muted} numberOfLines={2} style={{ width: INLINE_LABEL_W }}>{label}</Text>
            {box}
          </View>
        ) : (
          <>
            <Text size={14} weight="600" color={tokens.muted} style={{ marginBottom: 8 }}>{label}</Text>
            {box}
          </>
        )}
        {below}
      </View>
    );
  }
  return (
    <View style={{ paddingHorizontal: 14, paddingVertical: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 8, marginBottom: 6 }}>
        <Text size={12} weight="600" muted>{label}</Text>
        {counter && maxLength !== undefined ? (
          <Text size={12} color={full ? tokens.error : tokens.muted} style={{ fontVariant: ["tabular-nums"], writingDirection: "ltr" }}>{`${value.length} / ${maxLength}`}</Text>
        ) : null}
      </View>
      <View style={{ flexDirection: ltr ? "row" : undefined, alignItems: "center", gap: 4, direction: ltr ? "ltr" : undefined }}>
        {prefix ? <FieldPrefix text={prefix} /> : null}
        <TextInput maxFontSizeMultiplier={SYSTEM_FONT_CAP}
          value={value}
          onChangeText={onChange}
          placeholder={placeholder}
          /* D-1348 — المثالُ أبهتُ من النصّ المكتوب (`--disabled` كالويب): بلون `muted` كان «ahmed_92» في الترحيب يُقرأ
             اسماً مُدخلاً (ملاحظةُ ١٠ أكتوبر، وقرارُ أحمد: «يبهت» في كلِّ الحقول — حقلٌ واحدٌ بلونين للمثال عيب) */
          placeholderTextColor={tokens.disabled}
          maxLength={maxLength}
          multiline={multiline}
          editable={editable}
          autoFocus={autoFocus}
          autoCapitalize={ltr ? "none" : "sentences"}
          autoCorrect={!ltr}
          style={{
            flex: ltr ? 1 : undefined,
            minWidth: 0,
            padding: 0,
            fontSize: 16,
            lineHeight: multiline ? 24 : undefined,
            minHeight: multiline ? lines * 24 : undefined,
            includeFontPadding: !!prefix && !multiline ? false : undefined,
            color: tokens.fg,
            /* "left" هو «البداية» في هذا المشروع (الاتّجاهُ مفروضٌ عند الإقلاع — `Text` و`SearchScreen`)،
               وحاويةُ `direction:"ltr"` تجعله يساراً فعليّاً للمعرّفات والروابط كما في الويب */
            textAlign: "left",
            writingDirection: ltr ? "ltr" : undefined,
            textAlignVertical: multiline ? "top" : "center",
          }}
        />
      </View>
      {hint ? <Text size={12} muted style={{ marginTop: 6, writingDirection: ltr ? "ltr" : undefined }}>{hint}</Text> : null}
    </View>
  );
}

/**
 * 🆕 وسمُ حالةٍ صغير (تصاميمُ الإعدادات، ١٩ أكتوبر) — «نشط» بجانب الاشتراك، ووسومُ «المميزات». **وسمٌ واحدٌ بلونٍ يُمرَّر**:
 * الإطارُ ٣٥٪ والخلفيّةُ ١٠٪ من اللون نفسِه (وصفةُ وسوم `/features` في الويب).
 */
/* 🆕 T510 — `size="sm"`: مقاسٌ ثانٍ للوسم نفسِه لا وسمٌ ثانٍ — «يتابعك» في سطر أعداد الملفّ (أحمد ٢٢ نوفمبر: «ما فيها تناسق وصغّر
   الكلمة درجة»): الكلمةُ ١١ بوزن ٦٠٠ (أصغرُ من الأعداد ١٤ بدرجة وأخفُّ منها)، وارتفاعٌ ثابتٌ ٢٢ هو ارتفاعُ السطر (`COUNTS_H`) */
export function StatusPill({ label, color, size = "md" }: { label: string; color?: string; size?: "md" | "sm" }) {
  const { tokens } = useApp();
  const tone = color ?? tokens.accent;
  const sm = size === "sm";
  return (
    <View style={{ borderRadius: radius.pill, borderWidth: 1, borderColor: tone + "59", backgroundColor: tone + "1A", paddingHorizontal: sm ? 9 : 10, paddingVertical: sm ? 0 : 3, height: sm ? 22 : undefined, justifyContent: "center" }}>
      <Text size={sm ? 11 : 12} weight={sm ? "600" : "700"} color={tone} numberOfLines={1}>{label}</Text>
    </View>
  );
}

/**
 * 🆕 صفُّ حسابٍ مرتبط (Google في «الحساب وتسجيل الدخول» · X في «تعديل الملف»، تصميما ١٩ أكتوبر): العلامةُ، الاسمُ، نقطةٌ
 * بلون الهويّة مع «مرتبط»، وزرُّ «إدارة». الصفُّ كلُّه يضغط ما يضغطه الزرّ — هدفٌ أكبرُ للإصبع، فعلٌ واحد.
 */
export function LinkedRow({ leading, title, status, actionLabel, onPress, busy }: { leading: React.ReactNode; title: string; status: string; actionLabel: string; onPress: () => void; busy?: boolean }) {
  const { tokens } = useApp();
  return (
    <Pressable onPress={onPress} disabled={busy} accessibilityRole="button" style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: ROW_H, paddingHorizontal: 14, paddingVertical: 12, backgroundColor: pressed ? tokens.surface2 : "transparent" }]}>
      {leading}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text size={15} weight="600" numberOfLines={1} style={{ writingDirection: "ltr", textAlign: "left" }}>{title}</Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 3 }}>
          <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: tokens.accent }} />
          <Text size={12} weight="500" muted numberOfLines={1}>{status}</Text>
        </View>
      </View>
      <Button size="sm" variant="ghost" label={actionLabel} busy={busy} disabled={busy} onPress={onPress} />
      <Chevron />
    </Pressable>
  );
}

/**
 * ====== 🆕 T711 — صفحاتُ الإعدادات من الداخل (أحمد ٢ ديسمبر: «ابسط وواضحة وحسب العرف… كل شي ظاهر يختار او يكتب بس ما يحتاج يمدد ويقلص») ======
 *
 * 🔑 **قاعدةٌ واحدة** («القائمة المنسدلة لأي شي خياراته اكثر من ٤»): ما زاد على أربعة خيارات حقلٌ تنسدل منه قائمة (`SelectField`)
 * والمختارُ مربّعاتٌ تحته (`Tags`)؛ وما كان أربعةً فأقلَّ أزرارٌ ظاهرة (`Choices`). **ولا صفَّ يطوي لوحَه** — ذهب `ExpandRow`.
 * والقائمةُ هي `DropMenu` نفسُها (قوائمُ ⋯ في التطبيق كلِّه) بعرض الحقل — لا منسدلةٌ ثانية؛ والأزرارُ والمربّعاتُ `Chip` نفسُها.
 */

/** بطاقةُ إعدادٍ بلا صفّ: عنوانٌ صغيرٌ فوق ما يُختار، وتلميحٌ تحته — جزءٌ من `Group` يفصله فاصلُها */
export function Pane({ title, hint, children }: { title?: string; hint?: string; children: React.ReactNode }) {
  return (
    <View style={{ paddingHorizontal: 14, paddingVertical: 14, gap: 10 }}>
      {title ? <Text size={14} weight="600">{title}</Text> : null}
      {children}
      {hint ? <Text size={12} muted style={{ lineHeight: 18 }}>{hint}</Text> : null}
    </View>
  );
}

/** أربعةُ خياراتٍ فأقلّ: أزرارٌ ظاهرةٌ يُلمس أحدُها — `block` يقسم السطرَ بينها بالتساوي (اللغتان) */
export function Choices<K extends string>({ items, value, onChange, onReselect, block, disabled }: { items: { id: K; label: string }[]; value: K; onChange: (id: K) => void; /** لمسُ المختار نفسِه («من مفضّلاتك» تفتح ملصقاتها ثانيةً) */ onReselect?: (id: K) => void; block?: boolean; disabled?: boolean }) {
  return (
    <View accessibilityRole="radiogroup" style={{ flexDirection: "row", flexWrap: block ? "nowrap" : "wrap", gap: 8, opacity: disabled ? 0.6 : 1 }}>
      {items.map((it) => (
        <View key={it.id} style={block ? { flex: 1 } : undefined}>
          <Chip
            size="md"
            block={block}
            label={it.label}
            active={it.id === value}
            onPress={() => {
              if (disabled) return;
              if (it.id === value) return onReselect?.(it.id);
              haptic.pick();
              onChange(it.id);
            }}
          />
        </View>
      ))}
    </View>
  );
}

export type SelectOption = { key: string; label: string; disabled?: boolean; trail?: string };

/**
 * أكثرُ من أربعة خيارات: **حقلٌ تنسدل منه القائمة** بعرضه. الاختيارُ الواحدُ يُكتب في الحقل وتُغلق القائمة؛ والمتعدّدُ يبقى مفتوحاً
 * لتُعلَّم أنواعٌ متتالية (✓ أمام المختار) ويُحفظ ما عُلِّم مرّةً عند الإغلاق — والحقلُ يبقى «اختر…» والمختارُ مربّعاتٌ تحته (`Tags`).
 * `max` يُطفئ ما لم يُختر حين تمتلئ القائمة؛ و`trail` كلمةٌ باهتةٌ في آخر السطر («في «أقل»»).
 */
export function SelectField({
  options,
  value,
  onPick,
  onChange,
  placeholder,
  label,
  multi,
  max,
  extra,
}: {
  options: SelectOption[];
  value: string[];
  /** الاختيارُ الواحد: يُحفظ لحظةَ اللمس وتُغلق القائمة */
  onPick?: (key: string) => void;
  /** المتعدّد: **يُحفظ مرّةً واحدةً عند إغلاق القائمة** بما عُلِّم فيها — لا طلبٌ لكلِّ علامة (المراجعة: علاماتٌ سريعةٌ كانت تتسابق
   *  طلباتُها فتختفي وتعود، وقد يبقى الأقدمُ إن عاد ردُّه آخِراً) */
  onChange?: (next: string[]) => void;
  placeholder: string;
  /** ما يقرؤه القارئُ الآليّ اسماً للحقل */
  label: string;
  multi?: boolean;
  max?: number;
  /** صفوفٌ بعد الخيارات (فاصلٌ قبلها): «+ تخطيط جديد» · «حذف…» */
  extra?: DropRow[];
}) {
  const { tokens } = useApp();
  const ref = useRef<ViewInstance>(null);
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  /* ما عُلِّم والقائمةُ مفتوحة (المتعدّد) — يُكتب عند الإغلاق */
  const [draft, setDraft] = useState<string[] | null>(null);
  const picked = draft ?? value;
  const full = max !== undefined && picked.length >= max;
  const shown = multi ? "" : options.find((o) => o.key === value[0])?.label ?? "";
  const open = () => measureAnchor(ref.current, (a) => {
    if (multi) setDraft(value);
    setAnchor(a);
  });
  const close = () => {
    setAnchor(null);
    if (multi && draft && onChange && (draft.length !== value.length || draft.some((k, i) => k !== value[i]))) onChange(draft);
    setDraft(null);
  };
  const rows: DropRow[] = options.map((o) => {
    const on = picked.includes(o.key);
    const off = !!o.disabled || (!on && full);
    return {
      key: o.key,
      label: o.label,
      icon: on ? "check" : undefined,
      tone: "accent",
      selected: on,
      disabled: off,
      dim: off,
      trail: o.trail,
      onPress: () => {
        haptic.pick();
        if (multi) return setDraft((d) => {
          const cur = d ?? value;
          return cur.includes(o.key) ? cur.filter((k) => k !== o.key) : [...cur, o.key];
        });
        setAnchor(null);
        onPick?.(o.key);
      },
    };
  });
  const all = extra?.length ? [...rows, ...extra.map((r, i) => ({ ...r, divider: i === 0 ? true : r.divider, onPress: () => { close(); r.onPress(); } }))] : rows;
  return (
    <>
      <Pressable
        ref={ref}
        accessibilityRole="button"
        accessibilityLabel={shown ? `${label}: ${shown}` : label}
        accessibilityState={{ expanded: !!anchor }}
        onPress={open}
        style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 46, borderRadius: radius.control, borderWidth: 1, borderColor: anchor ? tokens.accent : tokens.border, backgroundColor: pressed ? tokens.surface2 : tokens.bg, paddingHorizontal: 12 })}
      >
        <Text size={15} weight={shown ? "600" : "500"} color={shown ? tokens.fg : tokens.disabled} numberOfLines={1} style={{ flex: 1 }}>{shown || placeholder}</Text>
        <Icon name="chevron-down" size={18} color={tokens.muted} />
      </Pressable>
      {anchor ? <DropMenu anchor={anchor} width={anchor.width} rows={all} onClose={close} /> : null}
    </>
  );
}

/** المختارُ من منسدلةٍ متعدّدة: مربّعاتٌ (`Chip` غيرُ مختارة) عليها × — لمسةٌ تحذف */
export function Tags({ items, onRemove, removeLabel }: { items: { key: string; label: string }[]; onRemove: (key: string) => void; removeLabel: (label: string) => string }) {
  const { tokens } = useApp();
  if (!items.length) return null;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {items.map((it) => (
        <Chip
            key={it.key}
            size="md"
            a11yLabel={removeLabel(it.label)}
            label={it.label}
            active={false}
            trailing={<Icon name="close" size={12} color={tokens.muted} />}
            onPress={() => {
              haptic.pick();
              onRemove(it.key);
            }}
          />
      ))}
    </View>
  );
}
