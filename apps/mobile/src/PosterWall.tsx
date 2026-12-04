import React, { useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, View, useWindowDimensions } from "react-native";
import { Image } from "expo-image";
import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import { posterFor } from "./poster";
import { useApp } from "./state";
import { radius } from "./theme";
import { useLayout } from "./layout";

/**
 * 🆕 **جدارُ الملصقات — خرج من شاشة الدخول** (خطّةُ Loopz+ v2، المرحلة ٠): صار له قارئٌ ثانٍ، صفحةُ «اربط أجهزتك» قبل
 * الاشتراك («والجدارُ خلفها») — فهو هنا مرّةً واحدة (D-145)، بطلبه وحركته وستارته، لا نسخةً ثانية.
 * `height` جزءٌ من ارتفاع الشاشة (الدخول ٠٫٧٢ من أسفل)، و`top` يرفعه إلى أعلاها (صفحةُ الربط: الجدارُ خلف المدار).
 */
/* ===== جدارُ الملصقات =====
   أربعةُ صفوفٍ تنزلق أفقيّاً ببطء، صفٌّ يميناً وصفٌّ يساراً، مائلةً خلف المحتوى. كلُّ صفٍّ يُرسم مرّتين متتاليتين
   وينزلق بمقدار نسخةٍ واحدة ثمّ يعود — فالحلقةُ بلا قفزة. الحركةُ على الخيط الأصليّ (`useNativeDriver`) فلا
   تمسّ JS. ومن أطفأ الحركةَ في جهازه يراه ثابتاً. `direction: ltr` للجدار وحدَه: زينةٌ لا نصَّ فيها، وحسابُ
   الانزلاق لا يُقلب مع اتّجاه الواجهة. */
const TILE_W = 92;
const TILE_H = 138;
const TILE_GAP = 10;
const ROWS = 4;
const LOOP_MS = 70_000;
/* 🆕 T752 (الآيباد، الصورةُ المعتمدة r15-signin) — **الجدارُ يملأ الشاشةَ كلَّها بملصقاتٍ أكبر**: ١٣٦×٢٠٤ في خمسة صفوف من أعلى الشاشة،
   وكلُّ صفٍّ يُكرَّر حتى يتجاوز عرضَ الشاشة + ٢٤٠ — كان صفُّ الجوال (٦ × ١٠٢ = ٦١٢، مرّتين ١٢٢٤) أقصرَ من ١٣٦٦ فيبقى طرفُه فارغاً
   ويمرّ شريطٌ أسودُ مع كلّ دورة. والستارةُ تخفّ أعلاه (الملصقاتُ تُرى) وتشتدّ أسفلَه حيث النقاطُ والأزرار */
const TAB = { w: 136, h: 204, gap: 14, rows: 5 };

function WallRow({ posters, reverse, still, w = TILE_W, h = TILE_H, gap = TILE_GAP }: { posters: string[]; reverse: boolean; still: boolean; w?: number; h?: number; gap?: number }) {
  const x = useRef(new Animated.Value(0)).current;
  const span = posters.length * (w + gap);
  useEffect(() => {
    if (still || span === 0) return;
    x.setValue(0);
    /* T752 — السرعةُ ثابتة: الدورةُ ٧٠ ثانيةً لصفِّ الجوال (٦ ملصقات)، والصفُّ الأطولُ (الآيباد) يأخذ وقتاً بقدر طوله — كان يُسرع ٢٫٥–٤ أضعاف */
    const loop = Animated.loop(Animated.timing(x, { toValue: 1, duration: Math.round((LOOP_MS * span) / (6 * (TILE_W + TILE_GAP))), easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [x, span, still]);
  const translateX = x.interpolate({ inputRange: [0, 1], outputRange: reverse ? [-span, 0] : [0, -span] });
  return (
    <Animated.View style={{ flexDirection: "row", marginBottom: gap, transform: [{ translateX }] }}>
      {[...posters, ...posters].map((p, i) => (
        <Image
          key={`${p}-${i}`}
          source={{ uri: posterFor(p, w) ?? undefined }}
          style={{ width: w, height: h, borderRadius: radius.poster, marginRight: gap }}
          contentFit="cover"
          transition={400}
        />
      ))}
    </Animated.View>
  );
}

/** `#rrggbb` ⇒ `rgba()` — لستارة الجدار بلون خلفيّة الثيم نفسِه (لا قيمةَ مكتوبةً بيد) */
export function withAlpha(hex: string, a: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

export function PosterWall({ posters, height: part = 0.72, top = false }: { posters: string[]; height?: number; top?: boolean }) {
  const { tokens } = useApp();
  const { width, height } = useWindowDimensions();
  const { tablet } = useLayout();
  /* 🔴 T756 (اختبارُ الآيباد ٤ ديسمبر: الربعُ السفليُّ أسودُ عموديّاً) — **عددُ صفوف الآيباد من قامة الشاشة لا خمسةٌ ثابتة**: خمسةُ صفوفٍ
     (٥ × ٢١٨ = ١٠٩٠) مرفوعةٌ ٤٠ + ٦٪ من العرض ومائلةٌ ٦° كانت تنتهي نحو ٩٧٠ في شاشةٍ قامتُها ١٣٦٦. الآن تكفي القامةَ كلَّها + الرفعَ +
     ما يأكله الميلُ من الطرفين (ظلُّ ٦° على نصف العرض ≈ ١١٪ منه) + هامش ٤٠، ولا أقلَّ من خمسة. الجوالُ على صفوفه الأربعة كما كان.
     والجدارُ أعرضُ بـ٨٠ من كلّ جهةٍ على الآيباد (لا ٦٠): زاويتُه السفلى اليسرى في ١٣ إنشاً كانت تقع على حدّ الشاشة تماماً (مراجعةُ الوكيل) */
  const base = tablet ? TAB : { w: TILE_W, h: TILE_H, gap: TILE_GAP, rows: ROWS };
  const T = tablet ? { ...base, rows: Math.max(TAB.rows, Math.ceil((height + 40 + Math.ceil(width * 0.06) + Math.ceil(width * 0.11) + 40) / (TAB.h + TAB.gap))) } : base;
  const [still, setStill] = useState(false);
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then((v) => setStill(!!v));
  }, []);
  const rows = useMemo(() => {
    const per = Math.max(1, Math.ceil(posters.length / T.rows));
    return Array.from({ length: T.rows }, (_, r) => {
      let row = posters.slice(r * per, r * per + per);
      /* T756 — صفوفُ الآيباد الزائدة تأخذ الملصقاتِ دائريّاً من حيث انتهى ما قبلها، لا صفَّ البداية نفسَه (فلا يتكرّر صفٌّ كاملٌ تحت أخيه) */
      if (row.length < 3) row = tablet && posters.length ? Array.from({ length: Math.max(3, per) }, (_, i) => posters[(r * per + i) % posters.length]) : posters.slice(0, per);
      /* الصفُّ أطولُ من الشاشة دائماً (بهامش الميل ٢٤٠) — فلا يُرى طرفُه الفارغ أثناء الانزلاق — وبالعدد اللازم وحده (لا مضاعفاتٍ تتجاوزه) */
      const need = Math.ceil((width + 240) / (T.w + T.gap));
      if (tablet && row.length > 0 && row.length < need) {
        const base = row;
        /* مضاعفٌ كاملٌ للصفّ: نصفُه الأخيرُ يلاصق أوّلَه في الحلقة، فملصقٌ ناقصٌ في الطرف يُري الملصقَ نفسَه مرّتين متجاورتين */
        const n = Math.ceil(need / base.length) * base.length;
        row = Array.from({ length: n }, (_, i) => base[i % base.length]);
      }
      return row;
    });
  }, [posters, T.rows, T.w, T.gap, tablet, width]);
  /* ستارةٌ من شرائحَ متدرّجة (لا مكتبةَ تدرّجٍ في التطبيق): شفّافةٌ أعلى الجدار حيث يذوب في الخلفيّة، وأكثفُ أسفلَه
     حيث النقاطُ والزرّ — فالنصُّ يُقرأ والملصقاتُ تُرى. */
  const BANDS = 10;
  return (
    <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, ...(top || tablet ? { top: 0 } : { bottom: 0 }), height: tablet ? height : height * part, overflow: "hidden" }}>
      <View style={{ position: "absolute", left: tablet ? -80 : -60, right: tablet ? -80 : -60, ...(tablet ? { top: -(40 + Math.ceil(width * 0.06)) } : { bottom: -40 }), opacity: 0.55, transform: [{ rotate: "-6deg" }], direction: "ltr" }}>
        {rows.map((r, i) => (
          <WallRow key={i} posters={r} reverse={i % 2 === 1} still={still} w={T.w} h={T.h} gap={T.gap} />
        ))}
      </View>
      <View style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }}>
        {Array.from({ length: BANDS }, (_, i) => (
          <View
            key={i}
            style={{
              flex: 1,
              /* الآيباد: خفيفةٌ أعلى الشاشة (٠٫٣٥) وتشتدّ حتى ٠٫٩ أسفلَها — والجوالُ كما كان (صلبةٌ في الشريحة الأولى حيث يذوب الجدار) */
              backgroundColor: withAlpha(tokens.bg, tablet ? Math.min(0.9, 0.35 + i * 0.062) : i === 0 ? 1 : Math.max(0.5, 0.95 - i * 0.07)),
            }}
          />
        ))}
      </View>
    </View>
  );
}


/** ملصقاتُ الجدار — عامّةٌ بلا رمز، مخبّأةٌ ساعة، ولا إعادة (زينةٌ لا تستحقّ انتظاراً) */
export function useWallPosters() {
  return useQuery({
    queryKey: ["welcome:posters"],
    queryFn: async () => (await api<{ posters: string[] }>("/api/v1/welcome/posters", { auth: false })).data.posters,
    staleTime: 60 * 60_000,
    retry: 0,
  });
}
