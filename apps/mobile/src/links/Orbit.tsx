import React, { useEffect, useRef } from "react";
import { currentLayout } from "../layout";
import { Animated, Easing, I18nManager, Pressable, View } from "react-native";
import { Image } from "expo-image";
import Svg, { Circle, Defs, Line, RadialGradient, Stop } from "react-native-svg";
import { useApp } from "../state";
import { Icon } from "../icons";
import { Text } from "../ui";
import { radius } from "../theme";
import { DeviceLabel, DeviceMark, PLATFORM_TINT, PlatformMark } from "./DeviceMark";
import { PLATFORMS_HIDDEN, deviceName, platformName, platformsHidden } from "./api";
import type { DeviceKind, DeviceLinksState, PlatformKind } from "@/core/contracts/deviceLinks";
import { DEVICE_KINDS, PLATFORM_KINDS } from "@/core/deviceLinks";
import { ORBIT_OVERFLOW_SHOWN, orbitRadius, orbitRingMax, orbitSlots, type OrbitFill } from "@/core/orbitSlots";

const MARK = require("../../assets/loopz-mark.png");

/**
 * 🆕 **المدار** (خطّةُ Loopz+ v2 — «مدارٌ أصغر (~٨٠٪) مع العدّاد»، التصميمُ المعتمد «الربط اليوم»).
 * الشعارُ في القلب، وخمسُ خاناتٍ حوله باتّجاه الساعة من الأعلى: المربوطُ (بخطٍّ إلى القلب) ثمّ الفارغُ «+» ثمّ المقفلُ «PLUS»
 * للمجانيّ. والذهبيُّ (المرحلة ١) يكبر بخانةٍ فارغةٍ واحدة — 🆕 T655: حتى إحدى عشرة والمدارُ يتّسع معه، ثمّ ستّةٌ و«+N» و«+»
 * (كان يقف عند ثمانٍ فيختفي التاسع).
 * ⚖️ 🆕 T621 (أحمد ٢٨ نوفمبر بتسجيل: «كبّر حجم المدار بحيث تكون أيقونة التطبيق فيه مساوية للتطبيقات تحت»): الشارةُ ٥٦ كشارة
 * «من تطبيقاتك» (`LIST_TILE`) — كانت ٤٦ فبدا المربوطُ أصغرَ ممّا ينتظر — والمدارُ كلُّه كبر بالنسبة نفسها (×١٫٢٢): نصفُ القطر
 * ١١٢، والقلبُ ٧٨. والارتفاعُ يُحسب: قطرُ المدار والشارةُ وما تحت أسفل خانةٍ (اسمُها و«بانتظار») — مدارُ الستّ والثماني فيه خانةٌ
 * في الأسفل تماماً، وكان سطرُها يقع على العدّاد تحته.
 */
const R = 112;
const TILE = 56;
const HUB = 78;
/* 🆕 T655 — المدارُ يتّسع بعد الثماني (التصميم «أ»): نصفُ القطر من عدد الخانات وعرضِ المدار، والارتفاعُ منه —
   ولا يتجاوز العرضَ: الشارةُ ونصفُها حول الحلقة */
/* 🆕 T753 — المدارُ على الآيباد أوسع (r15-links-P/L): نصفُ القطر ١٥٠ حين يتّسع العرضُ لذلك — الشاراتُ بحجمها، فالحلقةُ وحدها تكبر */
/* شكلُ الآيباد (الطبقةُ لا العرضُ وحده): الهاتفُ القابلُ للطيّ أعرضُ من ٥٢٠ وما زال شكلَ الجوال (مراجعةُ الوكيل) */
/* 🆕 T778 (استوديو الآيباد «ج» — الشاراتُ ٧٢): على الآيباد الشارةُ ٧٢ والقلبُ ٩٦ ونصفُ القطر ٢٠٥ — كلُّها من دالّةٍ واحدةٍ يقرؤها الرسمُ
   وإفلاتُ السحب معاً (`slotPoints`)، فلا يختلفان. والشارةُ تحت المدار (`LinksScreen`) ٧٢ أيضاً: حجمٌ واحدٌ في المدار وتحته (T621) */
/* شكلُ الآيباد (الطبقةُ لا العرض): المدارُ في لوحة الرأس قد يضيق إلى ~٣٦٠ (لوحُ الإعدادات بالعرض) — نصفُ القطر يُقصَر إلى ما يسعه
   (`orbitRadius` بحدّه) والشارةُ ٧٢ كالتي تحته؛ كان الحدُّ ٥٢٠ يعيده إلى مدار الجوال في الآيباد ١١ والمصغّر (مراجعةُ الوكيل) */
const big = () => currentLayout().tablet;
export const orbitTile = (_width?: number) => (big() ? 72 : TILE);
const hubOf = (_width?: number) => (big() ? 96 : HUB);
const baseR = (_width?: number) => (big() ? 205 : R);
const radiusOf = (n: number, width: number) => orbitRadius(n, baseR(width), (width - orbitTile(width)) / 2 - 4);
/* تحت أسفل خانةٍ اسمُها و«ينتظر»: ٤٠ على الجوال، و٤٨ على الآيباد حيث يكبر الاثنان بسلّم الخطّ */
const heightOf = (r: number, tile: number) => r * 2 + tile + 4 + (tile > TILE ? 48 : 40);
/* أقلُّ مسافةٍ بين مركزَي شارتين متجاورتين: الشارةُ واسمُها تحتها (٦ + سطرٌ بـ١٢) وفراغٌ صغير — أقلُّ منها يفيض المدارُ أبكر */
const minGap = (width: number) => orbitTile(width) + 24;
const ringMaxOf = (width: number) => orbitRingMax(baseR(width), (width - orbitTile(width)) / 2 - 4, minGap(width));

/**
 * 🆕 **المدارُ يُرسم بإحداثيّاتٍ فيزيائيّة** — الحلقةُ والخطوطُ في SVG لا تنقلب مع العربيّة، أمّا `left` فيقلبه React Native في
 * الاتّجاه من اليمين (`doLeftAndRightSwapInRTL`): فكانت شارةُ الخانة الثانية تُرسم يساراً وخطُّها يميناً. فالخاناتُ تُوضع بـ`right`
 * حين ينقلب — وهو يعود يساراً فيزيائيّاً — فتطابق الخطوطَ، ويطابق مكانُها ما يقيسه السحبُ (`absoluteX` فيزيائيٌّ دائماً).
 */
const SWAP = I18nManager.isRTL && I18nManager.doLeftAndRightSwapInRTL;
export const physLeft = (x: number) => (SWAP ? { right: x } : { left: x });

/** مراكزُ الخانات داخل المدار (فيزيائيّة) — يقرؤها الرسمُ وإفلاتُ السحب معاً، فلا يختلفان */
export function slotPoints(n: number, width: number): { x: number; y: number }[] {
  const r = radiusOf(n, width);
  const cx = width / 2;
  const cy = r + orbitTile(width) / 2 + 4;
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
  });
}

export type Slot =
  | { type: "device"; kind: DeviceKind; paused: boolean; waiting: boolean }
  /* 🆕 هجرة ٢٦٥ — منصّةُ بثٍّ في المدار نفسِه (أحمد ٥ نوفمبر: «مدارٌ واحدٌ للأجهزة والمنصّات») */
  /* 🆕 T556 — `waiting`: رُبطت ولم تكتمل أوّلُ مزامنة (ساعةٌ رمليّة كالجهاز الذي لم يتّصل) */
  | { type: "platform"; platform: PlatformKind; waiting: boolean }
  | OrbitFill;

/** الخاناتُ بالترتيب — المربوطُ بترتيب «من أجهزتك» الثابت، ثمّ ما بقي (🆕 T655 — المنطقُ في `@/core/orbitSlots` للويب والجوّال) */
export function slotsOf(d: DeviceLinksState, width = Infinity, hidden: readonly PlatformKind[] = PLATFORMS_HIDDEN): Slot[] {
  const linked = linkedSlots(d);
  /* ما بقي ممّا يُربط: الأجهزةُ والمنصّاتُ كلُّها ناقصاً المربوطَ والموقوف (الموقوفُ يعود من «اختر ما يبقى» لا من «+») */
  const taken = d.devices.filter((x) => x.linked).length + (d.platforms ?? []).filter((p) => !hidden.includes(p.platform)).length;
  /* 🆕 T657 — المخفيّةُ للربط الجديد لا تُحسب ممّا بقي (🆕 T869 — ومنها ما للإدارة وحدها، بحسب العضو) */
  return orbitSlots(linked, d, DEVICE_KINDS.length + PLATFORM_KINDS.length - hidden.length - taken, Number.isFinite(width) ? ringMaxOf(width) : undefined);
}

/** المربوطُ وحده بالترتيب نفسِه — للمدار ولورقة «+N» */
export function linkedSlots(d: DeviceLinksState): Extract<Slot, { type: "device" | "platform" }>[] {
  return [
    ...d.devices.filter((x) => x.linked && !x.stopped).map((x): Slot => ({ type: "device", kind: x.kind, paused: false, waiting: !x.used_at })),
    ...(d.platforms ?? []).filter((p) => !p.stopped).map((p): Slot => ({ type: "platform", platform: p.platform, waiting: !p.synced_at })),
  ] as Extract<Slot, { type: "device" | "platform" }>[];
}

/* «+N» بأرقام اللغة — كعدّاد المدار تحته */
const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";
const num = (n: number, ar: boolean) => (ar ? String(n).replace(/\d/g, (x) => AR_DIGITS[Number(x)]) : String(n));

export function Orbit({
  d,
  width,
  onSlot,
  onHold,
  onHoldPlatform,
  hot,
  hotSlot,
  linking,
  alerts,
}: {
  d: DeviceLinksState;
  /** 🆕 T758 — منصّاتٌ تعذّرت مزامنتُها: علامتُها برتقاليّةٌ بدل ✓ */
  alerts?: readonly PlatformKind[];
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
  const { t, tokens, locale, me } = useApp();
  const slots = withLinking(slotsOf(d, width, platformsHidden(!!me?.admin)), linking, d);
  /* فوق الثماني يضيق ما بين الشارات: الساعةُ الرمليّةُ على الشارة تكفي، وسطرُ «بانتظار» يقع على التي تحتها */
  const roomy = slots.length <= 8;
  const TILE = orbitTile(width);
  const HUB = hubOf(width);
  const r = radiusOf(slots.length, width);
  const H = heightOf(r, TILE);
  const cx = width / 2;
  const cy = r + TILE / 2 + 4;
  const pos = slotPoints(slots.length, width);
  const limit = d.limit ?? 0;
  return (
    <View accessible={false} pointerEvents={linking ? "none" : "auto"} style={{ height: H, width }}>
      <Svg width={width} height={H} style={{ position: "absolute" }}>
        <Defs>
          <RadialGradient id="glow" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={tokens.accent} stopOpacity={hot ? 0.22 : 0.12} />
            <Stop offset="1" stopColor={tokens.accent} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={cx} cy={cy} r={r + 30} fill="url(#glow)" />
        <Circle cx={cx} cy={cy} r={r} fill="none" stroke={hot ? tokens.accent : tokens.border} strokeOpacity={hot ? 0.7 : 1} />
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
              {s.waiting && roomy ? <Text size={10} muted numberOfLines={1}>{t.linksWaiting}</Text> : null}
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
                <View style={{ position: "absolute", top: -6, width: TILE + 12, height: TILE + 12, borderRadius: radius.md + 6, backgroundColor: PLATFORM_TINT[s.platform] + "33" }} />
              ) : null}
              <PlatformMark platform={s.platform} size={TILE} state={alerts?.includes(s.platform) ? "alert" : s.waiting ? "waiting" : "on"} />
              <DeviceLabel name={platformName(s.platform, t)} />
              {s.waiting && roomy && linking !== s.platform ? <Text size={10} muted numberOfLines={1}>{t.linksWaiting}</Text> : null}
            </Pressable>
          );
        }
        if (s.type === "more") {
          /* 🆕 T655 — «+N»: ما فاض عن المدار، بإطارٍ رماديٍّ متقطّعٍ لا ذهبيّ (ليس خانةَ إضافة)، بلا خطٍّ إلى القلب، ويفتح القائمةَ كاملة */
          return (
            <Pressable
              key="more"
              onPress={() => onSlot(s)}
              accessibilityRole="button"
              accessibilityLabel={`+${num(s.count, locale !== "en")}، ${t.linksRowCount(s.count)}`}
              style={{ position: "absolute", ...physLeft(left), top, width: TILE, alignItems: "center", opacity: linking ? 0.35 : 1 }}
            >
              <View style={{ width: TILE, height: TILE, borderRadius: radius.md, borderWidth: 1, borderStyle: "dashed", borderColor: tokens.muted, backgroundColor: tokens.surface, alignItems: "center", justifyContent: "center" }}>
                <Text size={17} weight="800" muted>{`+${num(s.count, locale !== "en")}`}</Text>
              </View>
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

/** 🆕 المنصّةُ الجارية في المدار — خانتُها إن كانت مربوطة (إعادةُ الدخول، تغييرُ الملفّ)، وإلّا أوّلُ خانةٍ فارغة، وإلّا الأخيرة.
 *  🆕 T655 (مراجعةُ الوكيل الثاني): في المدار الفائض المربوطةُ مخبوءةٌ خلف «+N» — تُبادَل مع آخر الستّة الظاهرة، فيبقى العدُّ صحيحاً
 *  ولا تأخذ مكانَ «+» أو «+N» */
function withLinking(slots: Slot[], linking: PlatformKind | undefined, d: DeviceLinksState): Slot[] {
  if (!linking || slots.some((s) => s.type === "platform" && s.platform === linking)) return slots;
  const out = [...slots];
  const hidden = linkedSlots(d).find((s) => s.type === "platform" && s.platform === linking);
  if (hidden && out.some((s) => s.type === "more")) {
    out[ORBIT_OVERFLOW_SHOWN - 1] = hidden;
    return out;
  }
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
/**
 * 🆕 T758 — **سطرُ المدار** (التصميمُ المعتمد ٤ ديسمبر) بدل حبّة العدّاد: العددُ وإرشادُ السحب في سطرٍ واحدٍ تحت المدار —
 * كانت «اضغط مطوّلاً واسحب» تتكرّر فوق القسمين، وحبّةُ «١ في مدارك» تُكتب بالهنديّ فيُقرأ «١» ألفاً. الأرقامُ غربيّةٌ كالتطبيق كلِّه.
 * `drag`: بقي ما يُسحب إلى المدار — وإلّا العددُ وحدَه.
 */
export function OrbitHint({ d, drag }: { d: DeviceLinksState; drag: boolean }) {
  const { t } = useApp();
  const label = d.limit == null ? t.linksCounterGold(d.used) : d.tier === "free" ? t.linksCounterFree(d.used) : t.linksCounterPlus(d.used, d.limit);
  return (
    <Text size={12.5} muted style={{ textAlign: "center", lineHeight: 19 }}>
      {drag ? `${label} · ${t.linksOrbitHint}` : label}
    </Text>
  );
}
