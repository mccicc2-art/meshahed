import React, { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { PixelRatio, Pressable, StyleSheet, View, type ViewInstance } from "react-native";
import { touchTarget } from "./touchTargets";
import { drawerStore } from "./drawer/store";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useApp } from "./state";
import { Icon } from "./icons";
import { controlSize } from "./theme";
import { SYSTEM_FONT_CAP, useFontScale } from "./fontScale";
import { Logo } from "./Logo";
import type { NativeRoot } from "./shell";
import { queryClient } from "./api";
import { HOME_KEY } from "./home/useHome";
import type { HomePayload } from "./contracts";
import { useTourAnchor } from "./tour/anchors";
import { tabletIconSize, tp, useTabletUI } from "./layout";

/**
 * زرُّ الترويسة الواحد — دائرةُ لمسٍ ٤٠ ورمزٌ ١٨ ونقطةُ «غير مقروء» الصفراء في زاويتها.
 * 🆕 D-1424 — كان دالّةً محلّيّةً في `HomeTopBar` وحدَها؛ صار مكوّناً لأنّ ترويساتِ التبويبات الأربعة تحمل الجرسَ
 * نفسَه الآن — وزرٌّ ثانٍ بمقاسٍ آخر عيبٌ (القاعدة ٣).
 */
export function HeaderIconButton({
  name,
  label,
  onPress,
  count,
  color,
  probe,
}: {
  name: "chat" | "bell" | "settings" | "search";
  label: string;
  onPress: () => void;
  count: number;
  color: string;
  /** 🩺 المهمّة ٣٢١ — اسمُ هدف اللمس (`touchTargets.ts`) حين يُراد أن يُعرف هذا الزرُّ بعينه في `edge.tap`. رأسُ الرئيسيّة وحدَه يمرّره:
      الزرُّ نفسُه في ترويسات التبويبات الأخرى، وتبويبٌ مجمَّدٌ يُقاس في موضعه فيُقرأ «تحت الإصبع» كذباً */
  probe?: string;
}) {
  const { tokens } = useApp();
  const ref = useRef<ViewInstance>(null);
  useEffect(() => (probe ? touchTarget(probe, (cb) => ref.current?.measureInWindow(cb), () => ref.current != null) : undefined), [probe]);
  /* 🆕 ١٩ نوفمبر — الرمزُ يكبر مع الخطّ بمعامل النصّ نفسِه (أحمد: «خليها تكبر بنفس النسبة الي حاطينها للي يكبر الخط»): درجةُ Loopz
     × خطُّ الجهاز إلى سقفه ١٫٣ (D-1378). والزرُّ يتّسع له بحاشيةٍ ٦ ولا يتجاوز ٥٢ — ارتفاعُ الرأس ٥٦ */
  const k = useFontScale() * Math.min(PixelRatio.getFontScale(), SYSTEM_FONT_CAP);
  /* 🆕 T778 — الزرُّ يُقاس من الرمز المرسوم: على الآيباد الرمزُ بسلّمه (٢٢⇐٢٦) هنا، والرمزُ `fixed` فلا يكبر مرّةً ثانيةً داخل زرٍّ لم يتّسع له */
  const tabUI = useTabletUI();
  const icon = Math.round((tabUI ? tabletIconSize(controlSize.headerIcon) : controlSize.headerIcon) * k);
  const btn = Math.min(52, Math.max(controlSize.headerBtn, icon + 12));
  return (
    <Pressable ref={ref} onPress={onPress} accessibilityRole="button" accessibilityLabel={count > 0 ? `${label} (${count})` : label} hitSlop={4} style={({ pressed }) => [{ width: btn, height: btn, borderRadius: btn / 2, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.7 : 1 }]}>
      <Icon fixed name={name} size={icon} color={color} />
      {count > 0 ? <View style={{ position: "absolute", top: 7, end: 7, width: 8, height: 8, borderRadius: 4, backgroundColor: tokens.accent }} /> : null}
    </Pressable>
  );
}

/** هامشُ الصفحة، وحجمُ الشعار الذي كانت كلُّ شاشةٍ تكتبه بنفسها */
/* 🆕 T726 — حشوةُ الصفحة ٣٦ على الآيباد كما في التصاميم المعتمدة (لا عمودَ ضيّقٌ وفراغان)، والجوالُ ١٦ كما هو */
const PAGE_PAD = tp(16, 36);
const LOGO = 28;

/** صورةُ الحساب في الترويسة ٣٠ — أصغرُ من صورة الرئيسيّة (٣٨) لأنّها تجاور عنواناً لا اسماً */
const AVATAR = 30;
/**
 * 🆕 D-1430 — بُعدُ آخر زرٍّ عن طرف الشاشة في كلِّ ترويسة: الصورةُ المرئيّةُ تقف على هامش الصفحة (١٦) وهدفُها ٤٠.
 * الرئيسيّةُ تقرؤه أيضاً فيقف جرسُها في الموضع نفسِه من الطرف (أحمد: «تأكّد أنّ موقع زرّ الإشعارات مطابق»).
 */
/* T726 — من حشوة الصفحة نفسِها (٣٦ على الآيباد) لا ١٦ صمّاء: وإلّا وقف جرسُ الرئيسيّة وصورُ التبويبات على ١٦ والشعارُ والمحتوى على ٣٦ (مراجعةُ الوكيل) */
export const HEADER_END_INSET = PAGE_PAD - (controlSize.headerBtn - AVATAR) / 2;

/**
 * 🆕 D-1569 — طرفا ترويسة التبويب: **صورةُ الحساب في البداية وشعارُ Loopz في الطرف** (أحمد ٢٩ أكتوبر على لقطة «مكتبتي»:
 * «صوره الحساب تكون في نفس مكان الصوره في الهوم … و لوبز تكون في اليسار مكان الصوره الحالية»). كانت الصورةُ في الطرف
 * والشعارُ في البداية (D-1022/D-1424)، والرئيسيّةُ تضع الصورةَ في البداية — فبابُ القائمة الجانبيّة كان في مكانين؛ الآن
 * مكانٌ واحدٌ في كلِّ تبويب، وفي جهة القائمة التي يفتحها.
 * 🗑️ **والجرسُ خرج من ترويسات التبويبات** («الجرس و الرسائل في الرئيسية فقط و اخفيهم من الباقي»): التنبيهاتُ والرسائلُ
 *   بابُهما رأسُ الرئيسيّة وحدَه.
 * - الصورةُ على `HEADER_END_INSET` فحافّتُها المرئيّةُ على هامش الصفحة (١٦) كصورة الرئيسيّة؛ وتبقى ٣٠ لا ٣٨ («٢أ»):
 *   تجاور عنواناً لا اسماً.
 * - مطلقا الموضع كلاهما، فالعنوانُ يبقى في منتصف الترويسة.
 */
/** 🆕 T602 (q27) — `search`: زرُّ بحثٍ بجانب الرسائل (تبويبُ «الأعضاء» في المجتمع) بدل الزرّ العائم الذي كان يغطّي البطاقات */
export function HeaderEdges({ from, messages = false, search }: { from: NativeRoot; messages?: boolean; search?: { label: string; onPress: () => void } }) {
  const { t, tokens, me } = useApp();
  /* 🆕 D-1505 — الصورةُ بابُ القائمة الجانبيّة كصورة الرئيسيّة (الملفُّ أوّلُ ما فيها) — صورتان لبابٍ واحد.
     🆕 T653 — **وبابٌ واحدٌ في كلِّ حال** (فيديو خالد ٣٠ نوفمبر): بلا «من أنا» كانت تفتح «تعديل الملف»، وهي تحتاج الحسابَ نفسَه فتدور
     بلا نهاية. الآن كالرئيسيّة: القائمةُ، وبلا «من أنا» يقول المضيفُ «نعيد الاتصال…» ويفتحها حين يعود الحساب */
  const openMe = () => drawerStore.open(from);
  return (
    <>
      <View style={{ position: "absolute", start: HEADER_END_INSET, top: 0, bottom: 0, justifyContent: "center" }}>
        <Pressable onPress={openMe} accessibilityRole="link" accessibilityLabel={me?.nickname ?? me?.username ?? t.settingsNavHeading} hitSlop={5} style={({ pressed }) => ({ width: controlSize.headerBtn, height: controlSize.headerBtn, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.7 : 1 })}>
          <View style={{ width: AVATAR, height: AVATAR, borderRadius: AVATAR / 2, overflow: "hidden", borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface2, alignItems: "center", justifyContent: "center" }}>
            {me?.avatar_url ? <Image source={{ uri: me.avatar_url }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" /> : <Icon name="people" size={16} color={tokens.muted} />}
          </View>
        </Pressable>
      </View>
      {/* 🆕 T362 — زرُّ الرسائل بجانب الشعار من جهة العنوان، في «المجتمع» وحدَه (`messages`) — الصفُّ يتبع الاتّجاه فيبقى الشعارُ في الطرف */}
      <View style={{ position: "absolute", end: PAGE_PAD, top: 0, bottom: 0, flexDirection: "row", alignItems: "center", gap: 4 }}>
        {search ? <HeaderIconButton name="search" label={search.label} onPress={search.onPress} count={0} color={tokens.fg} /> : null}
        {messages && me ? <MessagesButton from={from} /> : null}
        <Logo size={LOGO} />
      </View>
    </>
  );
}

/**
 * 🆕 T362 — **زرُّ الرسائل في رأس «المجتمع»** (أحمد ١٠ نوفمبر: «جنب شعار لوبز فالمجتمع فوق يمين حط ايقونة الرسايل منها يدخل
 * للمحادثات» ثمّ «١أ وتبقى فالرئيسية ايضا»). يستثني «المجتمع» من D-1569 («الجرس والرسائل في الرئيسية فقط»): الرسائلُ مجتمعٌ
 * خاصّ، والجولةُ تقف هنا وتَعِد بها. **والجرسُ يبقى في الرئيسية وحدَها.**
 * - **الزرُّ زرُّ الرئيسية نفسُه** (`HeaderIconButton` — رمزُه واسمُه ونقطتُه) ويفتح «الرسائل» نفسَها فوق المجتمع، والرجوعُ إليه.
 * - **النقطةُ من رقم رأس الرئيسية** (`header.unread_shares`): `useBadges` يكتبه هناك عند كلِّ ظهورٍ وعودة، فيُقرأ من الكاش
 *   بلا مراقبٍ ثانٍ — مراقبٌ بلا `queryFn` على مفتاح الرئيسية يسرق دالّتَها عند الإبطال (انظر `TourHost`).
 * - **مرساةُ الجولة** (`community-messages`): الخطوةُ السابعة تحيطه بالحلقة و«اضغط هنا».
 */
function MessagesButton({ from }: { from: NativeRoot }) {
  const { t, tokens } = useApp();
  const router = useRouter();
  const anchor = useTourAnchor("community-messages");
  const unread = useSyncExternalStore(
    useCallback((fn: () => void) => queryClient.getQueryCache().subscribe(fn), []),
    () => queryClient.getQueryData<HomePayload>(HOME_KEY)?.header.unread_shares ?? 0,
  );
  return (
    <View ref={anchor} collapsable={false}>
      <HeaderIconButton name="chat" label={t.communityTabInbox} onPress={() => router.push({ pathname: "/messages", params: { from } })} count={unread} color={tokens.fg} />
    </View>
  );
}
