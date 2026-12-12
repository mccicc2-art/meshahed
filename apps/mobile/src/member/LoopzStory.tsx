import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, Animated, I18nManager, Modal, PanResponder, Pressable, StatusBar, StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ThemeScope, useApp } from "../state";
import { Text } from "../ui";
import { Icon } from "../icons";
import { radius } from "../theme";
import { backdropUrl, posterUrl } from "@/core/media";
import { timeAgoShort } from "@/core/when";
import { isLightTheme } from "@/core/themes";
import type { LoopzStory } from "@/core/contracts/loopzAccount";
import { NewsChip } from "./LoopzNewsCard";
import { NoTabletScale, useLayout } from "../layout";

/**
 * ====== 🆕 T690 — شاشةُ القصّة (أحمد ١ ديسمبر: «اعتمد شريط الأحداث و شاشة القصة») ======
 * ملءُ الشاشة كما رُسمت: أشرطةُ التقدّم أعلاها، و«Loopz ✓ · قبل ٨ أيام» وإغلاقٌ في الطرف الآخر، والصورةُ كلُّها خلفيّةُ العمل،
 * ورقاقةُ النوع فالعنوانُ فالمقدّمةُ فالمصدر، وتحتها «افتح المسلسل» وزرّا الحفظ والمشاركة.
 * - **الإطارُ ستُّ ثوانٍ** (شريطٌ يتحرّك على خيط الواجهة: `scaleX` بالمحرّك الأصليّ) ويُوقَف بالضغط المطوَّل والسحب والمشاركة،
 *   ولا يتقدّم وحده مع قارئ الشاشة. الخبرُ الكبيرُ ثلاثُ شرائح.
 * - **اللمسُ**: طرفُ البداية ⇒ السابق، وما عداه ⇒ التالي · **السحبُ للأسفل يغلق** (الأرضُ سوداءُ تحته لا بيضاء).
 * - القصّةُ داكنةٌ في كلّ ثيم (D-1506): ثيمٌ فاتحٌ يُستبدل داخلها بالرسميّ — ولونُ زرِّ ثيمك الداكن يبقى لونَه.
 */
const FRAME_MS = 6000;

type Frame = { story: number; slide: number; h: string; k: string | null };
type Props = {
  stories: LoopzStory[];
  start: number;
  onClose: () => void;
  onSeen: (key: string) => void;
  onOpenTitle: (s: LoopzStory) => void;
  onSave: (s: LoopzStory) => void;
  onShare: (s: LoopzStory) => Promise<unknown> | void;
  /** 🆕 T976 — معاينةُ المشاركة تُرسم **داخل** نافذة العارض: آيفون لا يقدّم نافذةً شقيقةً فوق نافذةٍ معروضة (يرفضها بصمت فتتجمّد
      القصّة — المراجع)، والابنُ يُقدَّم من نافذة القصّة فيعلوها، ويُفكّ معها إن أُغلقت */
  overlay?: React.ReactNode;
};

/* 🆕 T778 — لوحُ القصّة بمقاساته المحسوبة: سلّمُ الآيباد لا يمسّه (كقصّة الإحصاءات) */
export function LoopzStoryViewer(p: Props) {
  return (
    <NoTabletScale>
      <LoopzStoryViewerInner {...p} />
    </NoTabletScale>
  );
}

function LoopzStoryViewerInner(p: Props) {
  const { themeId } = useApp();
  return (
    <ThemeScope themeId={isLightTheme(themeId) ? "loopz" : null}>
      <Viewer {...p} />
    </ThemeScope>
  );
}

function Viewer({ stories, start, onClose, onSeen, onOpenTitle, onSave, onShare, overlay }: Props) {
  const { t, tokens } = useApp();
  const insets = useSafeAreaInsets();
  /* 🆕 T753 — على الآيباد الصورةُ بعرض الشاشة كلِّها (r15-loopz-story المعتمدة) لا عمودٌ ٦٠٠ فوق خلفيّةٍ مموّهة؛ النصُّ والأزرارُ
     وحدها تقف عند ٦٠٠ — سطرٌ بعرض ألف نقطة لا يُقرأ */
  const { tablet, width } = useLayout();
  const frames = useMemo<Frame[]>(
    () => stories.flatMap((s, i) => (s.slides?.length ? s.slides.map((sl, j) => ({ story: i, slide: j, h: sl.h, k: sl.k })) : [{ story: i, slide: 0, h: s.h, k: s.k }])),
    [stories],
  );
  const [at, setAt] = useState(() => Math.max(0, frames.findIndex((f) => f.story === start)));
  const f = frames[at] ?? frames[0];
  const s = stories[f?.story ?? 0];
  const segs = frames.filter((x) => x.story === f?.story);

  /* الإيقافُ أسبابٌ مستقلّة — الضغطُ المطوَّل · السحب · ورقةُ المشاركة · قارئُ الشاشة: لا يستأنف أحدُها ما أوقفه غيرُه */
  const pauses = useRef(new Set<string>());
  const prog = useRef(new Animated.Value(0)).current;
  const left = useRef(FRAME_MS);
  const atRef = useRef(at);
  atRef.current = at;
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  const go = useCallback(
    (d: 1 | -1) => {
      const n = atRef.current + d;
      if (n >= frames.length) {
        closeRef.current();
        return;
      }
      setAt(Math.max(0, n));
    },
    [frames.length],
  );
  const goRef = useRef(go);
  goRef.current = go;

  const run = useCallback(
    (ms: number) => {
      if (pauses.current.size) return;
      Animated.timing(prog, { toValue: 1, duration: ms, useNativeDriver: true }).start(({ finished }) => {
        if (finished && !pauses.current.size) goRef.current(1);
      });
    },
    [prog],
  );
  const pause = useCallback(
    (why: string) => {
      const was = pauses.current.size;
      pauses.current.add(why);
      if (!was) prog.stopAnimation((v) => (left.current = Math.max(300, (1 - v) * FRAME_MS)));
    },
    [prog],
  );
  const resume = useCallback(
    (why: string) => {
      if (!pauses.current.delete(why) || pauses.current.size) return;
      run(left.current);
    },
    [run],
  );

  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isScreenReaderEnabled().then((on) => {
      if (alive && on) pause("sr");
    });
    const sub = AccessibilityInfo.addEventListener("screenReaderChanged", (on) => (on ? pause("sr") : resume("sr")));
    return () => {
      alive = false;
      sub.remove();
    };
  }, [pause, resume]);

  useEffect(() => {
    if (!s) return;
    onSeen(s.key);
    prog.stopAnimation();
    prog.setValue(0);
    left.current = FRAME_MS;
    run(FRAME_MS);
    return () => prog.stopAnimation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at]);

  /* السحبُ للأسفل يغلق — والقصّةُ تتبع الإصبعَ حتّى يُفلت. الدوالُّ من مراجعها فلا تبقى على أوّل رسم */
  const dy = useRef(new Animated.Value(0)).current;
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) => g.dy > 12 && Math.abs(g.dy) > Math.abs(g.dx) * 1.5,
        onPanResponderGrant: () => pause("drag"),
        onPanResponderMove: (_e, g) => dy.setValue(Math.max(0, g.dy)),
        onPanResponderRelease: (_e, g) => {
          if (g.dy > 110 || g.vy > 1.2) closeRef.current();
          else {
            Animated.spring(dy, { toValue: 0, useNativeDriver: true }).start();
            resume("drag");
          }
        },
        onPanResponderTerminate: () => {
          Animated.spring(dy, { toValue: 0, useNativeDriver: true }).start();
          resume("drag");
        },
      }),
    [dy, pause, resume],
  );

  if (!s || !f) return null;
  const img = s.backdrop_path ? backdropUrl(s.backdrop_path, "w1280") : posterUrl(s.poster_path, "w780");
  const rtl = I18nManager.isRTL;
  const tap = (x: number) => {
    /* طرفُ البداية (ربعُ الشاشة) ⇒ السابق، وما عداه ⇒ التالي — البدايةُ يمينٌ في العربيّة */
    const back = rtl ? x > width * 0.75 : x < width * 0.25;
    go(back ? -1 : 1);
  };
  const share = () => {
    pause("share");
    void Promise.resolve(onShare(s))
      .catch(() => {})
      .finally(() => resume("share"));
  };

  return (
    <Modal visible animationType="fade" transparent={false} backdropColor="#000" statusBarTranslucent onRequestClose={onClose}>
      <StatusBar barStyle="light-content" />
      <Animated.View {...pan.panHandlers} style={{ flex: 1, backgroundColor: "#000", transform: [{ translateY: dy }] }}>
        <View style={{ flex: 1, width, alignSelf: "center", overflow: "hidden" }}>
        {img ? <Image source={{ uri: img }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" transition={150} /> : null}
        <Svg style={StyleSheet.absoluteFill} preserveAspectRatio="none" viewBox="0 0 100 100" pointerEvents="none">
          <Defs>
            <LinearGradient id="lzs-top" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#000" stopOpacity={0.55} />
              <Stop offset="0.18" stopColor="#000" stopOpacity={0} />
              <Stop offset="0.5" stopColor="#000" stopOpacity={0.05} />
              <Stop offset="0.78" stopColor="#000" stopOpacity={0.75} />
              <Stop offset="1" stopColor="#000" stopOpacity={0.95} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100" height="100" fill="url(#lzs-top)" />
        </Svg>

        {/* اللمسُ على القصّة كلِّها (النصُّ فوقه لا يلتقط شيئاً): التالي والسابق — والضغطُ المطوَّلُ يوقف */}
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={(e) => tap(e.nativeEvent.locationX)}
          onLongPress={() => pause("press")}
          onPressOut={() => resume("press")}
          delayLongPress={220}
          accessibilityRole="button"
          accessibilityLabel={t.loopzStoryA11y(s.title)}
          accessibilityHint={f.h}
        />

        <View pointerEvents="box-none" style={{ paddingTop: insets.top + 8, paddingHorizontal: 12 }}>
          <View pointerEvents="none" style={{ flexDirection: "row", gap: 4 }}>
            {segs.map((x, i) => (
              <View key={i} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: "rgba(255,255,255,0.35)", overflow: "hidden" }}>
                {x.slide < f.slide ? (
                  <View style={{ flex: 1, backgroundColor: "#fff" }} />
                ) : x.slide === f.slide ? (
                  <Animated.View style={{ width: "100%", height: "100%", backgroundColor: "#fff", transformOrigin: rtl ? "right" : "left", transform: [{ scaleX: prog }] }} />
                ) : null}
              </View>
            ))}
          </View>
          <View pointerEvents="box-none" style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 12 }}>
            <View pointerEvents="none" style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <View style={{ width: 34, height: 34, borderRadius: 17, overflow: "hidden", backgroundColor: "#000" }}>
                <Image source={require("../../assets/loopz-mark.png")} style={{ width: "100%", height: "100%" }} contentFit="cover" />
              </View>
              <Text size={14} weight="800" color="#fff" style={{ writingDirection: "ltr" }}>Loopz</Text>
              <Image source={require("../../assets/icons/verified-badge.png")} style={{ width: 15, height: 15 }} contentFit="contain" accessibilityLabel={t.verifiedBadge} />
              <Text size={12} color="rgba(255,255,255,0.75)">{timeAgoShort(s.published_at, t)}</Text>
            </View>
            <View style={{ flex: 1 }} pointerEvents="none" />
            <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel={t.closeLabel} style={{ width: 36, height: 36, alignItems: "center", justifyContent: "center" }}>
              <Icon name="close" size={22} color="#fff" />
            </Pressable>
          </View>
        </View>

        <View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: tablet ? 36 : 20, paddingBottom: insets.bottom + (tablet ? 28 : 16) }}>
          <View pointerEvents="box-none" style={{ width: "100%", maxWidth: tablet ? 600 : undefined }}>
          <View pointerEvents="none">
            <View style={{ flexDirection: "row" }}>
              <NewsChip type={s.type} dark />
            </View>
            <Text size={26} weight="800" color="#fff" style={{ marginTop: 10, lineHeight: 36 }}>{f.h}</Text>
            {f.k ? <Text size={15} color="rgba(255,255,255,0.88)" style={{ marginTop: 8, lineHeight: 23 }}>{f.k}</Text> : null}
            {s.source ? <Text size={12} color="rgba(255,255,255,0.65)" style={{ marginTop: 10 }}>{t.newsPerSource(s.source)}</Text> : null}
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 18 }}>
            <Pressable
              onPress={() => onOpenTitle(s)}
              accessibilityRole="button"
              style={({ pressed }) => ({ flex: 1, height: 52, borderRadius: radius.lg, backgroundColor: tokens.accent, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.85 : 1 })}
            >
              <Text size={16} weight="800" color={tokens.onAccent}>{s.media_type === "tv" ? t.loopzOpenSeries : t.loopzOpenMovie}</Text>
            </Pressable>
            <Pressable onPress={() => onSave(s)} accessibilityRole="button" accessibilityLabel={s.lib.added ? t.loopzStorySaved : t.loopzStorySave} accessibilityState={{ selected: s.lib.added }} style={({ pressed }) => ({ width: 52, height: 52, borderRadius: radius.lg, backgroundColor: "rgba(255,255,255,0.14)", alignItems: "center", justifyContent: "center", opacity: pressed ? 0.7 : 1 })}>
              <Icon name={s.lib.added ? "bookmark-filled" : "bookmark"} size={20} color="#fff" />
            </Pressable>
            <Pressable onPress={share} accessibilityRole="button" accessibilityLabel={t.shareLinkLabel} style={({ pressed }) => ({ width: 52, height: 52, borderRadius: radius.lg, backgroundColor: "rgba(255,255,255,0.14)", alignItems: "center", justifyContent: "center", opacity: pressed ? 0.7 : 1 })}>
              <Icon name="share" size={20} color="#fff" />
            </Pressable>
          </View>
          </View>
        </View>
        </View>
      </Animated.View>
      {overlay}
    </Modal>
  );
}
