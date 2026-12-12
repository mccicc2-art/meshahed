import React, { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import { Logo } from "../Logo";
import { Icon } from "../icons";
import { Text } from "../ui";
import { useApp } from "../state";
import { statusBarStyleOf } from "../theme";
import { useLayout } from "../layout";

/**
 * ====== شاشةُ التجهيز — الشعارُ يُرسم على مساره (D-1348) ======
 *
 * طلبُ أحمد ١٠ أكتوبر (بخمس معايناتٍ حتى اعتمدها): «بدل جاري التجهيز شعار لوبز وانميشن للشعار» ← «ابغاه يتحرك
 * على شكل الشعار» ← «وتكتمل» ← «طابق الشعار بشكل ممتاز وخلي يبدا الخط البارز بعدين المدسوس».
 *
 * 🔑 **صورةٌ متحرّكةٌ جاهزة لا رسمٌ في التطبيق**: الحركةُ مولَّدةٌ من بكسلات `loopz-mark.png` نفسِها
 * (`scripts/logo-draw/`: لكلِّ بكسلٍ موضعُه على المسار — البارزُ فالحلقةُ اليمنى فالمدسوسُ فاليسرى)، فما اعتُمد في
 * المعاينة هو ما يُعرض حرفاً. رسمُها حيّاً يحتاج قناعاً أو مكتبةَ متّجهاتٍ ليستا في التطبيق (بناءٌ أصليّ)، وبنقاطٍ
 * متراصّةٍ لا يطابق حوافَّ الشعار. الدورةُ ٣٫١٨ث: رسمٌ ١٫٥ · ثباتٌ ٠٫٥ · محوٌ ١٫٠ بالترتيب نفسِه.
 * 🆕 T969 (خالد ١٢ ديسمبر) — **المسارُ من زاوية الشعار إلى زاويته**: طرفُ المدسوس الأعلى ← الحلقةُ اليمنى ← البارز ← اليسرى ← طرفُ
 * المدسوس الأسفل (كان من منتصف البارز ويعود إليه كأنّ الشعارَ حلقةٌ مغلقة). الملفّان أُعيد توليدُهما بالتوقيت نفسِه — وكذا رسمُ الفتح.
 *
 * ⚖️ **نسختان لا تلوين**: `tintColor` على صورةٍ متحرّكةٍ غيرُ مجرَّبٍ على المنصّتين — بيضاءُ للثيمات الداكنة وداكنةٌ
 * للنهاريّ، والاختيارُ بسؤال شريط الحالة نفسِه (`statusBarStyleOf`). ومن أطفأ الحركةَ في جهازه يرى الشعارَ ثابتاً.
 *
 * 🆕 D-1350 — **`once`: يُرسم مرّةً ثمّ يثبت** (بعد الدخول، قرارُ أحمد ١١ أكتوبر: «الشعار يكمل رسمه دائماً ثم يدخل»).
 * الصورةُ المتحرّكةُ دورةٌ تمحو ما رسمته، ولا تقول متى اكتمل الرسم — فمؤقّتٌ يبدأ من ظهورها (`onDisplay`) يبدّلها في
 * نافذة الثبات (١٫٥–٢٫٠ث، في وسطها) بالرمز الثابت في الصندوق نفسِه، ثمّ ينادي `onDrawn`. **الرمزُ هنا صورةٌ بقياس
 * الصندوق لا `Logo`**: ذاك يحجز مكانَ الزائدة عن يمينه فينزاح مركزُه عن مركز الحركة.
 */
const SIZE = 150;
const LIGHT = require("../../assets/loopz-draw-light.webp");
const DARK = require("../../assets/loopz-draw-dark.webp");
const MARK = require("../../assets/loopz-mark.png");
/** الرسمُ ١٫٥ث والثباتُ بعده ٠٫٥ث: التبديلُ في وسط الثبات يحتمل ربعَ ثانيةٍ من فرق التوقيت في الاتّجاهين */
const DRAWN_MS = 1750;
/** الصورةُ لم تُعلن ظهورَها (مفكِّكٌ تعثّر) ⇒ لا ننتظرها أكثر من هذا قبل بدء العدّ */
const DISPLAY_WAIT_MS = 600;

/**
 * 🆕 T731 — **«نجهّز حسابك»** (أحمد ٣ ديسمبر: «ضروري ينضاف خط تقدم بنسبة وعبارة»): تحت الشعار عنوانٌ وسطرُه، وشريطُ نسبةٍ
 * تحرّكه مراحلُ حقيقيّة (المكتبة · الختم · الرئيسيّة) لا ساعة، وقائمةُ المراحل تُعلَّم واحدةً واحدة. كلُّها اختياريّة: شاشةُ
 * الخروج وغيرُها تستعمل الشعارَ وحدَه كما كان.
 */
export type PrepStage = { label: string; done: boolean };

export function Preparing({
  label,
  once = false,
  onDrawn,
  title,
  sub,
  percent,
  stages,
  backdrop,
}: {
  label: string;
  once?: boolean;
  onDrawn?: () => void;
  title?: string;
  sub?: string;
  /** ٠–١٠٠ */
  percent?: number;
  stages?: PrepStage[];
  /** 🆕 T752 — ملصقٌ مموّهٌ خلف بطاقة الآيباد (خلفيّةُ لوح الترحيب نفسُها) */
  backdrop?: string | null;
}) {
  const { tablet } = useLayout();
  const { tokens, themeId } = useApp();
  const [still, setStill] = useState(false);
  const [drawn, setDrawn] = useState(false);
  const drawnRef = useRef(onDrawn);
  drawnRef.current = onDrawn;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const started = useRef(false);
  /* العدُّ يبدأ مرّةً: من ظهور الصورة، أو من مهلة انتظارها إن لم تُعلن */
  const start = (ms: number) => {
    if (!once || started.current) return;
    started.current = true;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setDrawn(true);
      drawnRef.current?.();
    }, ms);
  };
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((on) => {
        if (!alive) return;
        setStill(on);
        /* بلا حركة: الشعارُ كاملٌ من أوّل رسمة — «اكتمل» فوراً */
        if (on && once && !started.current) {
          started.current = true;
          drawnRef.current?.();
        }
      })
      .catch(() => {});
    if (once) timer.current = setTimeout(() => start(DRAWN_MS), DISPLAY_WAIT_MS);
    return () => {
      alive = false;
      if (timer.current) clearTimeout(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const dark = statusBarStyleOf(themeId) === "dark";
  const pct = percent == null ? null : Math.max(0, Math.min(100, Math.round(percent)));
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={title ?? label}
      accessibilityValue={pct == null ? undefined : { min: 0, max: 100, now: pct }}
      style={{ flex: 1, backgroundColor: tokens.bg, alignItems: "center", justifyContent: "center" }}
    >
      {/* 🆕 T752 (الآيباد، الصورةُ المعتمدة r23-ob-7) — **بطاقةٌ في الوسط بعرض ٤٨٠ فوق ملصقٍ مموّه**: كان الشريطُ والقائمةُ يمتدّان
          على عرض الشاشة (١٢٨٦ أفقياً). الخلفيّةُ والغطاءُ وصفةُ لوح الترحيب (`WelcomeScreen` — `shade`): الغطاءُ أثقلُ في الثيمات الفاتحة */}
      {tablet && title ? (
        <>
          {backdrop ? <Image source={{ uri: backdrop }} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={40} cachePolicy="memory-disk" /> : null}
          <View style={[StyleSheet.absoluteFill, { backgroundColor: tokens.bg, opacity: dark ? 0.93 : 0.8 }]} />
        </>
      ) : null}
      <View
        style={
          tablet && title
            ? { width: "100%", maxWidth: 480, alignItems: "center", paddingVertical: 40, paddingHorizontal: 28, borderRadius: 24, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.bg }
            : { alignSelf: "stretch", alignItems: "center" }
        }
      >
      {still ? (
        <Logo size={SIZE} />
      ) : drawn ? (
        <Image source={MARK} style={{ width: SIZE, height: SIZE, tintColor: dark ? "#050505" : "#FFFFFF" }} contentFit="contain" />
      ) : (
        <Image source={dark ? DARK : LIGHT} style={{ width: SIZE, height: SIZE }} contentFit="contain" autoplay cachePolicy="memory" onDisplay={() => start(DRAWN_MS)} />
      )}
      {title ? (
        <View style={{ alignSelf: "stretch", paddingHorizontal: tablet ? 0 : 40, marginTop: 28, alignItems: "center" }}>
          <Text size={22} weight="800" style={{ textAlign: "center" }}>{title}</Text>
          {sub ? <Text size={14} muted style={{ textAlign: "center", marginTop: 6 }}>{sub}</Text> : null}
          {pct != null ? (
            <View style={{ alignSelf: "stretch", flexDirection: "row", alignItems: "center", gap: 12, marginTop: 22 }}>
              <View style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: tokens.divider, overflow: "hidden" }}>
                <View style={{ width: `${pct}%`, height: "100%", borderRadius: 3, backgroundColor: tokens.accent }} />
              </View>
              <Text size={13} weight="700" style={{ fontVariant: ["tabular-nums"], minWidth: 40, textAlign: "center" }}>{`${pct}%`}</Text>
            </View>
          ) : null}
          {stages?.length ? (
            <View style={{ alignSelf: "stretch", gap: 10, marginTop: 22 }}>
              {stages.map((st) => (
                <View key={st.label} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <View style={{ width: 20, height: 20, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: st.done ? tokens.success : "transparent", borderWidth: st.done ? 0 : 1.5, borderColor: tokens.border }}>
                    {st.done ? <Icon name="check-line" size={12} color="#fff" /> : null}
                  </View>
                  <Text size={14} color={st.done ? tokens.fg : tokens.muted} style={{ flex: 1 }}>{st.label}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}
      </View>
    </View>
  );
}
