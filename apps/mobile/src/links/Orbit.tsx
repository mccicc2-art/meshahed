import React, { useEffect, useRef } from "react";
import { Animated, Easing, I18nManager, Pressable, View } from "react-native";
import { Image } from "expo-image";
import Svg, { Circle, Defs, Line, RadialGradient, Stop } from "react-native-svg";
import { useApp } from "../state";
import { Icon } from "../icons";
import { Text } from "../ui";
import { radius } from "../theme";
import { DeviceLabel, DeviceMark, PlatformMark } from "./DeviceMark";
import { deviceName, platformName } from "./api";
import type { DeviceKind, DeviceLinksState, PlatformKind } from "@/core/contracts/deviceLinks";

const MARK = require("../../assets/loopz-mark.png");

/**
 * 🆕 **المدار** (خطّةُ Loopz+ v2 — «مدارٌ أصغر (~٨٠٪) مع العدّاد»، التصميمُ المعتمد «الربط اليوم»).
 * الشعارُ في القلب، وخمسُ خاناتٍ حوله باتّجاه الساعة من الأعلى: المربوطُ (بخطٍّ إلى القلب) ثمّ الفارغُ «+» ثمّ المقفلُ «PLUS»
 * للمجانيّ. والذهبيُّ (المرحلة ١) يكبر بخانةٍ فارغةٍ واحدة حتى ثماني.
 * ⚖️ 🆕 T621 (أحمد ٢٨ نوفمبر بتسجيل: «كبّر حجم المدار بحيث تكون أيقونة التطبيق فيه مساوية للتطبيقات تحت»): الشارةُ ٥٦ كشارة
 * «من تطبيقاتك» (`LIST_TILE`) — كانت ٤٦ فبدا المربوطُ أصغرَ ممّا ينتظر — والمدارُ كلُّه كبر بالنسبة نفسها (×١٫٢٢): نصفُ القطر
 * ١١٢، والقلبُ ٧٨. والارتفاعُ يُحسب: قطرُ المدار والشارةُ وما تحت أسفل خانةٍ (اسمُها و«بانتظار») — مدارُ الستّ والثماني فيه خانةٌ
 * في الأسفل تماماً، وكان سطرُها يقع على العدّاد تحته.
 */
const R = 112;
const TILE = 56;
export const ORBIT_H = R * 2 + TILE + 4 + 40;
const HUB = 78;

/**
 * 🆕 **المدارُ يُرسم بإحداثيّاتٍ فيزيائيّة** — الحلقةُ والخطوطُ في SVG لا تنقلب مع العربيّة، أمّا `left` فيقلبه React Native في
 * الاتّجاه من اليمين (`doLeftAndRightSwapInRTL`): فكانت شارةُ الخانة الثانية تُرسم يساراً وخطُّها يميناً. فالخاناتُ تُوضع بـ`right`
 * حين ينقلب — وهو يعود يساراً فيزيائيّاً — فتطابق الخطوطَ، ويطابق مكانُها ما يقيسه السحبُ (`absoluteX` فيزيائيٌّ دائماً).
 */
const SWAP = I18nManager.isRTL && I18nManager.doLeftAndRightSwapInRTL;
export const physLeft = (x: number) => (SWAP ? { right: x } : { left: x });

/** مراكزُ الخانات داخل المدار (فيزيائيّة) — يقرؤها الرسمُ وإفلاتُ السحب معاً، فلا يختلفان */
export function slotPoints(n: number, width: number): { x: number; y: number }[] {
  const cx = width / 2;
  const cy = R + TILE / 2 + 4;
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    return { x: cx + R * Math.cos(a), y: cy + R * Math.sin(a) };
  });
}

export type Slot =
  | { type: "device"; kind: DeviceKind; paused: boolean; waiting: boolean }
  /* 🆕 هجرة ٢٦٥ — منصّةُ بثٍّ في المدار نفسِه (أحمد ٥ نوفمبر: «مدارٌ واحدٌ للأجهزة والمنصّات») */
  /* 🆕 T556 — `waiting`: رُبطت ولم تكتمل أوّلُ مزامنة (ساعةٌ رمليّة كالجهاز الذي لم يتّصل) */
  | { type: "platform"; platform: PlatformKind; waiting: boolean }
  | { type: "empty" }
  | { type: "locked" };

/** الخاناتُ بالترتيب — المربوطُ بترتيب «من أجهزتك» الثابت، ثمّ ما بقي */
export function slotsOf(d: DeviceLinksState): Slot[] {
  const linked: Slot[] = [
    ...d.devices.filter((x) => x.linked && !x.stopped).map((x): Slot => ({ type: "device", kind: x.kind, paused: false, waiting: !x.used_at })),
    ...(d.platforms ?? []).filter((p) => !p.stopped).map((p): Slot => ({ type: "platform", platform: p.platform, waiting: !p.synced_at })),
  ];
  const limit = d.limit ?? Math.min(8, Math.max(5, d.used + 1));
  const total = d.limit == null ? limit : 5;
  const out: Slot[] = [...linked];
  /* الرابطُ القديمُ قبل أوّل إرسال: خانةٌ محسوبةٌ بلا جهازٍ معروف — تُرسم فارغةً مشغولة لا «+» */
  const pending = d.pending_legacy && !d.pending_legacy.stopped ? 1 : 0;
  while (out.length < total) {
    const filled = out.length + pending;
    out.push(filled < limit ? { type: "empty" } : { type: "locked" });
  }
  return out.slice(0, total);
}

export function Orbit({
  d,
  width,
  onSlot,
  onHold,
  onHoldPlatform,
  hot,
  hotSlot,
  linking,
}: {
  d: DeviceLinksState;
  width: number;
  /** ضغطُ خانة: جهازٌ ⇐ صفحتُه · فارغةٌ ⇐ ورقةُ «أضف جهازاً» · مقفلةٌ ⇐ «اربط أجهزتك» */
  onSlot: (slot: Slot) => void;
  /** الضغطُ المطوَّل على جهازٍ مربوط — «افتح صفحته · فك الربط» */
  onHold: (kind: DeviceKind) => void;
  /** 🆕 الضغطُ المطوَّل على منصّةٍ مربوطة — «زامن الآن · افتح صفحتها» */
  onHoldPlatform?: (p: PlatformKind) => void;
  /** جهازٌ يُسحب فوق المدار الآن — الحلقةُ تتوهّج */
  hot?: boolean;
  /** 🆕 أقربُ خانةٍ فارغةٍ إلى الإصبع أثناء السحب — تضيء بـ«أفلت هنا» (أحمد ٦ نوفمبر) */
  hotSlot?: number | null;
  /** 🆕 **مدارُ الربط الجاري** (شاشةُ التحميل «و١»، أحمد ٢٥ نوفمبر): المنصّةُ تأخذ خانتها (أوّلَ فارغة إن لم تكن مربوطة)،
   *  وتتوهّج بخطٍّ متقطّعٍ تجري عليه نقاطٌ إلى القلب، وما سواها باهتٌ — والمدارُ للعرض وحده (لا لمس) */
  linking?: PlatformKind;
}) {
  const { t, tokens } = useApp();
  const slots = withLinking(slotsOf(d), linking);
  const cx = width / 2;
  const cy = R + TILE / 2 + 4;
  const pos = slotPoints(slots.length, width);
  const limit = d.limit ?? 0;
  return (
    <View accessible={false} pointerEvents={linking ? "none" : "auto"} style={{ height: ORBIT_H, width }}>
      <Svg width={width} height={ORBIT_H} style={{ position: "absolute" }}>
        <Defs>
          <RadialGradient id="glow" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={tokens.accent} stopOpacity={hot ? 0.22 : 0.12} />
            <Stop offset="1" stopColor={tokens.accent} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={cx} cy={cy} r={R + 30} fill="url(#glow)" />
        <Circle cx={cx} cy={cy} r={R} fill="none" stroke={hot ? tokens.accent : tokens.border} strokeOpacity={hot ? 0.7 : 1} />
        <Circle cx={cx} cy={cy} r={HUB / 2 + 12} fill="none" stroke={tokens.accent} strokeOpacity={0.25} />
        {slots.map((s, i) =>
          linking && s.type === "platform" && s.platform === linking ? (
            <Line key={i} x1={cx} y1={cy} x2={pos[i].x} y2={pos[i].y} stroke={tokens.accent} strokeWidth={2} strokeDasharray="5 6" />
          ) : s.type === "device" || s.type === "platform" ? (
            <Line key={i} x1={cx} y1={cy} x2={pos[i].x} y2={pos[i].y} stroke={tokens.accent} strokeOpacity={linking ? 0.18 : 0.7} strokeWidth={1.5} />
          ) : null,
        )}
      </Svg>
      <View style={{ position: "absolute", ...physLeft(cx - HUB / 2), top: cy - HUB / 2, width: HUB, height: HUB, borderRadius: HUB / 2, borderWidth: 1.5, borderColor: tokens.accent, backgroundColor: tokens.bg, alignItems: "center", justifyContent: "center" }}>
        <Image source={MARK} style={{ width: HUB * 0.62, height: HUB * 0.62 }} contentFit="contain" />
      </View>
      {linking
        ? slots.map((s, i) => (s.type === "platform" && s.platform === linking ? <TravelDots key="dots" from={{ x: pos[i].x, y: pos[i].y }} to={{ x: cx, y: cy }} color={tokens.accent} /> : null))
        : null}
      {slots.map((s, i) => {
        const left = pos[i].x - TILE / 2;
        const top = pos[i].y - TILE / 2;
        if (s.type === "device") {
          const name = deviceName(s.kind);
          return (
            <Pressable
              key={`d-${s.kind}`}
              onPress={() => onSlot(s)}
              onLongPress={() => onHold(s.kind)}
              delayLongPress={350}
              accessibilityRole="button"
              accessibilityLabel={`${name}، ${s.waiting ? t.linksWaiting : t.stremioLinked}`}
              accessibilityActions={[{ name: "menu", label: t.linksUnlink }]}
              onAccessibilityAction={(e) => e.nativeEvent.actionName === "menu" && onHold(s.kind)}
              style={{ position: "absolute", ...physLeft(left), top, width: TILE, alignItems: "center", opacity: linking ? 0.35 : 1 }}
            >
              {/* 🆕 الصحُّ الأخضرُ لما اتّصل فعلاً (وصلت منه رسالة)، والساعةُ الرمليّةُ لرابطٍ صدر ولم يتّصل — أحمد ٥ نوفمبر */}
              <DeviceMark kind={s.kind} size={TILE} state={s.waiting ? "waiting" : "on"} />
              <DeviceLabel name={name} />
              {s.waiting ? <Text size={10} muted numberOfLines={1}>{t.linksWaiting}</Text> : null}
            </Pressable>
          );
        }
        if (s.type === "platform") {
          return (
            <Pressable
              key={`p-${s.platform}`}
              onPress={() => onSlot(s)}
              onLongPress={() => onHoldPlatform?.(s.platform)}
              delayLongPress={350}
              accessibilityRole="button"
              accessibilityLabel={`${platformName(s.platform, t)}، ${s.waiting ? t.linksWaiting : t.stremioLinked}`}
              style={{ position: "absolute", ...physLeft(left), top, width: TILE, alignItems: "center", opacity: linking && s.platform !== linking ? 0.35 : 1 }}
            >
              {linking === s.platform ? (
                /* توهّجُ المنصّة الجارية بأحمرها — حلقةٌ خلف الشارة لا ظلٌّ (ظلُّ أندرويد لا يُلوَّن) */
                <View style={{ position: "absolute", top: -6, width: TILE + 12, height: TILE + 12, borderRadius: radius.md + 6, backgroundColor: s.platform === "osn" ? "#FF00D433" : s.platform === "shahid" ? "#00CC9933" : s.platform === "prime" ? "#00A8E133" : s.platform === "appletv" ? "#8E8E9333" : s.platform === "disney" ? "#1F80E033" : "#E5091433" }} />
              ) : null}
              <PlatformMark platform={s.platform} size={TILE} state={s.waiting ? "waiting" : "on"} />
              <DeviceLabel name={platformName(s.platform, t)} />
              {s.waiting && linking !== s.platform ? <Text size={10} muted numberOfLines={1}>{t.linksWaiting}</Text> : null}
            </Pressable>
          );
        }
        const locked = s.type === "locked";
        const lit = !locked && hotSlot === i;
        return (
          <Pressable
            key={`s-${i}`}
            onPress={() => onSlot(s)}
            accessibilityRole="button"
            accessibilityLabel={locked ? t.linksPlusSlot : t.linksEmptySlot}
            style={{ position: "absolute", ...physLeft(left), top, width: TILE, alignItems: "center", opacity: linking ? 0.35 : 1 }}
          >
            <View
              style={{
                width: TILE,
                height: TILE,
                borderRadius: radius.md,
                borderWidth: lit ? 2 : 1,
                borderStyle: lit ? "solid" : "dashed",
                borderColor: locked ? tokens.border : tokens.accent,
                backgroundColor: locked ? tokens.surface : tokens.accent + (lit ? "47" : "14"),
                transform: [{ scale: lit ? 1.14 : 1 }],
                alignItems: "center",
                justifyContent: "center",
                gap: 3,
              }}
            >
              {locked ? (
                <>
                  <Icon name="lock" size={12} color={tokens.muted} />
                  <View style={{ borderRadius: 4, backgroundColor: tokens.accent, paddingHorizontal: 4 }}>
                    <Text size={8} weight="800" color={tokens.onAccent}>PLUS</Text>
                  </View>
                </>
              ) : (
                <Icon name="plus" size={18} color={tokens.accent} />
              )}
            </View>
            <Text size={11} weight={lit ? "800" : "600"} muted={!lit} color={lit ? tokens.accent : undefined} numberOfLines={1} style={{ marginTop: 6 }}>
              {locked ? t.linksPlusSlot : lit ? t.linksDropHere : t.linksEmptySlot}
            </Text>
          </Pressable>
        );
      })}
      <View accessible accessibilityLabel={t.linksOrbitLabel(d.used, limit || d.used)} style={{ position: "absolute", left: 0, right: 0, top: 0, height: 1 }} />
    </View>
  );
}

/** 🆕 المنصّةُ الجارية في المدار — خانتُها إن كانت مربوطة (إعادةُ الدخول، تغييرُ الملفّ)، وإلّا أوّلُ خانةٍ فارغة، وإلّا الأخيرة */
function withLinking(slots: Slot[], linking?: PlatformKind): Slot[] {
  if (!linking || slots.some((s) => s.type === "platform" && s.platform === linking)) return slots;
  const out = [...slots];
  const at = out.findIndex((s) => s.type === "empty");
  out[at >= 0 ? at : out.length - 1] = { type: "platform", platform: linking, waiting: true };
  return out;
}

/** 🆕 ثلاثُ نقاطٍ تجري من المنصّة إلى القلب بلا توقّف — الإزاحةُ تحويلٌ (فيزيائيّ لا ينقلب) فتطابق الخطَّ المرسوم */
function TravelDots({ from, to, color }: { from: { x: number; y: number }; to: { x: number; y: number }; color: string }) {
  const p = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(p, { toValue: 1, duration: 1400, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [p]);
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  return (
    <>
      {[0, 1 / 3, 2 / 3].map((off) => {
        /* كلُّ نقطةٍ متأخّرةٌ بثلث الدورة — تبدأ عند المنصّة وتخبو قبل القلب */
        const t = Animated.modulo(Animated.add(p, off), 1);
        return (
          <Animated.View
            key={off}
            style={{
              position: "absolute",
              ...physLeft(from.x - 3.5),
              top: from.y - 3.5,
              width: 7,
              height: 7,
              borderRadius: 4,
              backgroundColor: color,
              opacity: t.interpolate({ inputRange: [0, 0.15, 0.75, 1], outputRange: [0, 1, 1, 0] }),
              transform: [{ translateX: Animated.multiply(t, dx) }, { translateY: Animated.multiply(t, dy) }],
            }}
          />
        );
      })}
    </>
  );
}

/** العدّادُ تحت المدار: «١ من ١ · مع بلس ٥» · «٢ من ٥ في مدارك» */
export function OrbitCounter({ d }: { d: DeviceLinksState }) {
  const { t, tokens } = useApp();
  const label = d.limit == null ? t.linksCounterGold(d.used) : d.tier === "free" ? t.linksCounterFree(d.used) : t.linksCounterPlus(d.used, d.limit);
  return (
    <View style={{ alignSelf: "center", flexDirection: "row", alignItems: "center", gap: 8, borderRadius: radius.pill, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface, paddingHorizontal: 14, paddingVertical: 7 }}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: d.used > 0 ? tokens.success : tokens.muted }} />
      <Text size={13} weight="700">{label}</Text>
    </View>
  );
}
