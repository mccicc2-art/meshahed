import React, { memo, useRef } from "react";
import { PosterFxLayer, usePosterFxLayer } from "../posterFx";
import { Pressable, StyleSheet, View, type ViewInstance } from "react-native";
import { Image } from "expo-image";
import { useApp } from "../state";
import { Text, firstStrongRtl } from "../ui";
import { Icon } from "../icons";
import { radius } from "../theme";
import { posterFor } from "../poster";
import { MarqueeText } from "./MarqueeText";
import { queryClient } from "../api";
import { primeTitle, unprimeTitle } from "../title/seed";

/**
 * ====== بطاقةُ الملصق — نسخةُ `PosterCard.tsx` (الويب) بالبكسل ======
 * (Phase 11 · B2، D-936 — B0 §٣.٢ G4/G6)
 *
 * 🔑 **كلُّ قيمةٍ هنا لها اسمٌ في `globals.css` أو `PosterCard.tsx`**، وهذا
 * شرطُ التكافؤ لا زينة (B0 §٤): `rounded-poster` = ١٢ · حدُّ `border` ·
 * خلفيّةُ `surface` · الاسمُ داخل الملصق على حجابٍ `from-black/90 via-black/60`
 * بحشوة `p-2 pt-7` وخطّ `text-12 font-semibold` أبيض · شارةُ العدّ `top-2 end-2
 * min-w-6 h-6 px-1.5` بلون التمييز · **وخيطُ الحالة** (`StatusThread`): `h-1.5`
 * على `black/50`، **أحمرُ بمقدار التقدّم للموقوف** (D-784)، أخضرُ للمكتمل،
 * تمييزٌ للجاري، **ولا خيطَ لِما لم يبدأ** (المكتبةُ لا تمرّر `saved`).
 *
 * الاسمُ سطرٌ يمشي (`MarqueeText` — D-486) وقائمةُ الضغط المطوَّل (G5) عبر
 * `onHold` ⇢ `HoldMenu` (B3).
 */
export type CardItem = {
  key: string;
  kind: "tv" | "movie";
  id: number;
  title: string;
  posterPath: string | null;
  /** 0..100 */
  progress: number;
  /** الحلقاتُ المتبقية — شارةُ الزاوية */
  count?: number;
  /** 🆕 T492 — «S2 E6»: الحلقةُ التالية — قرصٌ داكنٌ مكانَ شارة العدد (المكتبة). حين يحضر لا تُرسم شارةُ العدد */
  next?: string;
  /** 🆕 T620 (س٦٧) — سطرٌ ثانٍ تحت تاريخ «قريباً» في القرص نفسِه: «إعادة عرض» لفيلمٍ عُرض من قبل */
  nextSub?: string;
  completed: boolean;
  dropped: boolean;
  /** 🆕 D-1280 — لم يبدأ: لا حلقةَ شوهدت ولا «ابدأ» ضُغط. القائمةُ تعرض «ابدأ» و«إزالة» بدل البطاقة الحمراء */
  unstarted?: boolean;
  /** 🆕 D-1280 — موقوفٌ مؤقّتاً: علامةٌ على الملصق، و«كمّل» في القائمة */
  paused?: boolean;
  /** 🆕 D-1280 — قائمتُها بلا «الحلقة التالية»: بطاقةُ «تابِع المشاهدة» تحمل دائرةَ الصحّ فالصفُّ تكرار؛
      ⚖️ D-1282 — وصفُّ «للمشاهدة» كلُّه (أحمد: «شيلها من تو واتش»): ما فيه لم يُبدأ بعد، ومن أراد حلقةً بدأ */
  noNext?: boolean;
  /** 🆕 T822 — له موضعُ توقّفٍ محفوظ (سيرفرُ بيته): القائمةُ تعرض «انسَ موضع التوقف». للمسلسل موسمُ الحلقة ورقمُها */
  stop?: { season?: number | null; episode?: number | null };
  /** 🆕 T822 — بطاقةُ فيلمٍ واقفٍ في «تابِع المشاهدة»: قد لا يكون في مكتبته، فقائمتُها «شاهدته» و«انسَ موضع التوقف» وحدَهما */
  stopOnly?: boolean;
  /** 🆕 T474 — تاريخُ عرض الفيلم إن عرفه السطح: تاريخٌ لم يأتِ يُخفي «شاهدته» من قائمة الضغط المطوَّل */
  release?: string | null;
  /** 🆕 T518 — تقييمُ IMDb (وإلّا TMDB) أعلى طرف الملصق — قسمُ السينما في الرئيسيّة وحدَه («فقط للسينما فالرئيسية») */
  rating?: { imdb: number | null; tmdb: number };
  /** 🆕 T856 — **أين وقف** في فيلمٍ بدأه ولم يكمله («1:15:20» أو «51%» — `positionMark`): شارةُ بطاقة «أكمل المشاهدة» نفسُها
      (`StopPill`) أعلى طرف البداية — ورقةُ «أفلام أشاهدها» ورفُّ «أشاهدها» في المكتبة */
  stopMark?: string;
  /** 🆕 T856 — سطرٌ ثانٍ تحت الاسم داخل الملصق: المنصّةُ وحدَها (خالد: «تحت اسم العمل تحط فقط اسم المنصة») */
  sub?: string;
  /** 🆕 T856 — سطرُ قائمةٍ أصفرُ فوق الاسم («أفلام أشاهدها · ٣») — سطرُ بطاقة «أكمل المشاهدة» المجمّعة نفسُه، في ورقة «تابِع المشاهدة» */
  group?: string;
  /** 🆕 T856 — دائرةُ ✓ فوق طرف النهاية أسفلَ الملصق (ورقةُ «أفلام أشاهدها»): الاسمُ والسطرُ يتركان لها مقعدَها */
  checkGap?: boolean;
  /** 🆕 T637 — تقييمُ صاحب الملفّ (١–١٠) في شبكة «التقييمات» («٣أ»): في مكان شارة التقييم نفسِها وبزجاجها، النجمةُ بلون العلامة */
  stars?: number;
};

/** الحجابُ `from-black/90 via-black/60 to-transparent` صورةٌ ١×٤٨ تُمدّ — بلا حزمةِ تدرّجٍ جديدة */
const VEIL = require("../../assets/poster-veil.png");

export type CardAnchor = { x: number; y: number; width: number; height: number };

export const PosterCard = memo(function PosterCard({
  item,
  width,
  onPress,
  onHold,
  marquee = true,
  fade = true,
}: {
  item: CardItem;
  width: number;
  onPress: (item: CardItem) => void;
  /** الضغطُ المطوَّل (`LongPressable` في الويب) — يمرّر موضعَ البطاقة في النافذة لتُرسى القائمةُ عليه */
  onHold?: (item: CardItem, anchor: CardAnchor) => void;
  /** D-1025 (F1) — الاسمُ يمشي فقط حين يُرى صفُّ البطاقة؛ الافتراضيُّ `true` لمن لا يعرف */
  marquee?: boolean;
  /** 🆕 D-1244 — `false`: الملصقُ يظهر جاهزاً بلا تلاشٍ (ملفُّ الشخص: صورُه مسخَّنةٌ قبل الفتح، والتلاشي يجعل الشاشةَ
      «تتحمّض» صفّاً بعد صفّ — تسجيلُ أحمد ٣ أكتوبر). الافتراضيُّ `true` فكلُّ منادٍ قديمٍ على حاله. */
  fade?: boolean;
}) {
  const { t, tokens } = useApp();
  /* D-1027 (F3) — كان `w185` لكلِّ عرضٍ ≤ ١٢٠: باهتٌ على شاشات ٣× */
  const uri = posterFor(item.posterPath, width);
  /* 🆕 T690 — فلترُ ملفِّ صاحبه إن كان (`PosterFxScope`) — خارجَ الملفّ `null` */
  const fx = usePosterFxLayer(item.kind, item.id);
  const ref = useRef<ViewInstance>(null);
  const hold = onHold ? () => ref.current?.measureInWindow((x, y, w, h) => onHold(item, { x, y, width: w, height: h })) : undefined;
  const a11y = [item.group, item.title, typeof item.stars === "number" ? `★ ${item.stars}` : null, item.dropped ? t.libStatusDropped : item.completed ? t.libStatusCompleted : item.stopMark ? (item.sub ? t.stoppedAtFrom(item.stopMark, item.sub) : t.stoppedAt(item.stopMark)) : item.paused ? t.pausedBadge : item.progress > 0 ? `${t.libStatusWatching} ${item.progress}%` : null].filter(Boolean).join("، ");
  return (
    <Pressable
      ref={ref}
      onPress={() => onPress(item)}
      /* 🆕 D-1224 — اللمسُ يجهّز صفحةَ العمل قبل رفع الإصبع (بذرةُ الرأس · جلبُ العمل) — `title/seed.ts` */
      onPressIn={() => primeTitle(queryClient, { kind: item.kind, id: item.id, title: item.title, poster_path: item.posterPath })}
      onPressOut={unprimeTitle}
      /* 🆕 D-1225 — **لا تأخذ تركيزَ الإدخال**: في تسجيل أحمد (١ أكتوبر) انزلق صفُّ «مقترح لك» بطاقةً ونصفاً بعد الرجوع بـ~٣٠٠ms
         بلا لمس. أندرويد يعيد التركيزَ عند العودة إلى آخر ما ضُغط، و`ScrollView` الأفقيُّ في RN يمرّر إلى العنصر المركَّز
         (`requestChildFocus` ⇒ `scrollToChild`). البطاقةُ تُضغط ولا يُكتب فيها — وقارئُ الشاشة يعمل بتركيز الإتاحة لا بهذا. */
      focusable={false}
      onLongPress={hold}
      /* 🆕 D-1048 (Phase 11-F · F5) — **قارئُ الشاشة يقرأ البطاقةَ ويصل قائمتَها**: كانت بلا دورٍ ولا اسم (TalkBack
         يقرأ ما تحتها قطعاً)، وقائمةُ الضغط المطوّل لا يبلغها من لا يضغط مطوّلاً. الاسمُ = العنوانُ وحالُه؛ وفعلٌ
         مخصَّصٌ واحدٌ «المزيد» **يفتح `HoldMenu` نفسَها** — وصفوفُها أزرارٌ بأسمائها. مرآةُ الأفعال هنا كانت ستكون
         نسخةً ثانيةً من منطق القائمة تفترق عنها عند أوّل صفٍّ يُضاف. */
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityActions={hold ? [{ name: "menu", label: t.moreMenuTitle }] : undefined}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === "menu") hold?.();
      }}
      delayLongPress={350}
      /* 🆕 D-1224 — الضغطةُ تُرى تحت الإصبع؛ خفوتُ بطاقة «اكتشف» نفسُه */
      style={({ pressed }) => ({ width, opacity: pressed ? 0.8 : 1 })}
    >
      <View
        /* 🆕 T690 — ملصقٌ بفلترٍ يُخزَّن نسيجاً واحداً على أندرويد (طبقتا المزج لا تُعادان كلَّ إطارٍ أثناء التمرير) */
        renderToHardwareTextureAndroid={!!fx}
        style={{
          width,
          aspectRatio: 2 / 3,
          borderRadius: radius.poster,
          overflow: "hidden",
          backgroundColor: tokens.surface,
          borderWidth: 1,
          borderColor: tokens.border,
          /* 🆕 T690 — الفلترُ يمتزج بالملصق وحده لا بالصفحة تحته */
          ...(fx ? { isolation: "isolate" as const } : null),
        }}
      >
        {uri ? (
          <Image
            source={{ uri }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            transition={fade ? 150 : 0}
            cachePolicy="memory-disk"
            recyclingKey={item.key}
          />
        ) : null}
        {uri && fx ? <PosterFxLayer layer={fx} /> : null}
        {/* 🆕 T492 — **قرصُ الحلقة التالية** (أحمد ٢٠ نوفمبر: «بدل كم باقي حلقة اكتب وين واصل» — «١ ب ٢ الحلقة التالية»، «E كافي بدون P»):
            توأمُ علامة الإيقاف في الطرف المقابل — الارتفاعُ ٢٤ نفسُه والبُعدُ ٨ نفسُه من الحافّة والأعلى («بالمسطرة» — أعلاهما وأسفلهما على
            خطٍّ واحد)، وزجاجُها الداكنُ بحدّها الأبيض الخافت، فلا شكلَ جديدٌ فوق الملصق. النصُّ لاتينيٌّ في الحلقات فـ`ltr`؛
            🆕 T512 — **والقرصُ نفسُه يحمل تاريخَ نزول الفيلم في «قريباً»** («٢٦ نوفمبر»): اتّجاهُه من أوّل حرفٍ قويٍّ فيه */}
        {item.next ? (
          <PosterPill text={item.next} sub={item.nextSub} />
        ) : item.rating && (typeof item.rating.imdb === "number" || item.rating.tmdb > 0) ? (
          /* شارةُ تقييم «اكتشف» نفسُها (`RailCard`): زجاجٌ داكنٌ وشعارُ المصدر بلونه — في مكان القرص لأنّ الاسمَ أسفلَ الملصق */
          <View style={{ position: "absolute", top: 8, end: 8, flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "rgba(0,0,0,0.55)", borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 }}>
            <Text size={8} weight="800" color={typeof item.rating.imdb === "number" ? "#F5C518" : "#01B4E4"}>{typeof item.rating.imdb === "number" ? "IMDb" : "TMDB"}</Text>
            <Text size={12} weight="700" color="#fff" style={{ fontVariant: ["tabular-nums"] }}>{(typeof item.rating.imdb === "number" ? item.rating.imdb : item.rating.tmdb).toFixed(1)}</Text>
          </View>
        ) : typeof item.stars === "number" ? (
          /* يُقرأ مع اسم البطاقة (`a11y`) لا محطّةً وحدَه */
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: "absolute", top: 8, end: 8, flexDirection: "row", alignItems: "center", gap: 3, backgroundColor: "rgba(0,0,0,0.55)", borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 }}>
            <Text size={12} weight="700" color="#FFD400">★</Text>
            <Text size={12} weight="700" color="#fff" style={{ fontVariant: ["tabular-nums"] }}>{String(item.stars)}</Text>
          </View>
        ) : typeof item.count === "number" && item.count > 0 ? (
          <View
            style={{
              position: "absolute",
              top: 8,
              end: 8,
              minWidth: 24,
              height: 24,
              paddingHorizontal: 6,
              borderRadius: radius.pill,
              backgroundColor: tokens.accent,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text size={12} weight="700" color={tokens.onAccent} style={{ fontVariant: ["tabular-nums"] }}>
              {String(item.count)}
            </Text>
          </View>
        ) : null}
        {/* 🆕 D-1280 — **علامةُ الإيقاف المؤقّت** في الطرف المقابل لشارة العدد: دائرةُ الصحّ نفسُها مصغَّرةً (زجاجٌ
            أسودُ بحدٍّ أبيضَ خافت) فلا شكلَ ثالثٌ فوق الملصق. تقول لماذا غاب العملُ من «تابِع المشاهدة» */}
        {item.stopMark ? (
          <StopPill mark={item.stopMark} inset={8} />
        ) : item.paused && !item.dropped ? (
          <View style={{ position: "absolute", top: 8, start: 8, width: 24, height: 24, borderRadius: 12, borderWidth: 1, borderColor: "rgba(255,255,255,0.35)", backgroundColor: "rgba(0,0,0,0.55)", alignItems: "center", justifyContent: "center" }}>
            <Icon name="pause" size={12} color="#fff" />
          </View>
        ) : null}
        <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 8, paddingBottom: 8, paddingTop: 28, paddingEnd: item.checkGap ? 40 : 8 }}>
          <Image source={VEIL} style={StyleSheet.absoluteFill} contentFit="fill" />
          {item.group ? (
            <Text size={10} weight="600" color={tokens.accent} numberOfLines={1} style={[styles.shadow, { lineHeight: 13, marginBottom: 1 }]}>
              {item.group}
            </Text>
          ) : null}
          <MarqueeText text={item.title} size={12} weight="600" color="#fff" style={styles.shadow} active={marquee} />
          {item.sub ? (
            <Text size={10} weight="600" color="rgba(255,255,255,0.75)" numberOfLines={1} style={[styles.shadow, { lineHeight: 13, marginTop: 1 }]}>
              {item.sub}
            </Text>
          ) : null}
        </View>
        <StatusThread progress={item.progress} completed={item.completed} dropped={item.dropped} />
      </View>
    </Pressable>
  );
});

/** خيطُ اللون أسفلَ الملصق — وصفةُ `StatusThread.tsx` حرفاً */
/**
 * خيطُ الحالة — نسخةُ `StatusThread` الويب (D-322) بحالاتها الأربع. `export`
 * منذ Phase 11-C (D-955) لأنّ بطاقةَ «اكتشف» تقرؤه أيضاً (**استخراجٌ لا نسخ**،
 * درسُ D-289)، ومعه `saved` («عندك» ولم يبدأ — سماويٌّ `info` كاملاً).
 */
export function StatusThread({ progress, completed, dropped, saved = false }: { progress: number; completed: boolean; dropped: boolean; saved?: boolean }) {
  const { tokens } = useApp();
  const pct = Math.max(0, Math.min(100, progress));
  /* المكتبةُ لا تمرّر `saved`/`watched` للبطاقة (كما `LibraryCell`): **ما لم يبدأ
     ولم يُوقَف بلا خيطٍ أصلاً** (`hasStatus` في الويب)، والسماويُّ (`--info`)
     لِـ«عندك» في سطوحٍ أخرى — يبقى رمزاً هنا ولا يُرسم. */
  if (!dropped && !saved && pct <= 0) return null;
  /* وموقوفٌ لم يبدأ أحمرُ كامل؛ الموقوفُ الجاري أحمرُ بمقدار تقدّمه (D-784) */
  const full = completed || ((dropped || saved) && pct <= 0);
  const color = dropped ? tokens.error : completed || pct >= 100 ? tokens.success : pct > 0 ? tokens.accent : tokens.info;
  return (
    <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 6, backgroundColor: "rgba(0,0,0,0.5)" }}>
      <View style={{ height: "100%", width: full ? "100%" : `${pct}%`, backgroundColor: color }} />
    </View>
  );
}

const styles = StyleSheet.create({
  shadow: { textShadowColor: "rgba(0,0,0,0.5)", textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 },
});

/**
 * 🆕 T512 — **القرصُ الزجاجيُّ أعلى طرف الملصق** خرج إلى مكوّنٍ واحد: الحلقةُ التالية هنا («S2 E6»)، وتاريخُ نزول الفيلم في
 * «قريباً» السينما (`RailCard` في «اكتشف») — وصفةٌ واحدةٌ لا اثنتان (القاعدة ٣). اتّجاهُ النصّ من أوّل حرفٍ قويٍّ فيه.
 */
export function PosterPill({ text, sub }: { text: string; /** 🆕 T620 (س٦٧ «أ» — أحمد: «إعادة عرض تحت التاريخ و ليس فوقه») — سطرٌ ثانٍ أصفرُ تحت التاريخ؛ القرصُ يطول ولا يتّسع */ sub?: string }) {
  return (
    <View style={{ position: "absolute", top: 8, end: 8, minHeight: 24, paddingHorizontal: 8, paddingVertical: sub ? 3 : 0, borderRadius: 12, borderWidth: 1, borderColor: "rgba(255,255,255,0.35)", backgroundColor: "rgba(0,0,0,0.55)", alignItems: "center", justifyContent: "center" }}>
      <Text size={11} weight="700" color="#fff" style={{ writingDirection: firstStrongRtl(text) ? "rtl" : "ltr", fontVariant: ["tabular-nums"] }}>
        {text}
      </Text>
      {/* الأصفرُ الثابتُ لا لونُ الثيم: القرصُ زجاجٌ داكنٌ في الثيمين كما الملصق تحته */}
      {sub ? (
        <Text size={10} weight="700" color="#FFD400" style={{ writingDirection: firstStrongRtl(sub) ? "rtl" : "ltr", marginTop: 1 }}>
          {sub}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * 🆕 T856 — **شارةُ «وقفت هنا»** خرجت من بطاقة «أكمل المشاهدة» (T821) إلى مكوّنٍ واحد: هناك فوق المشهد، وهنا فوق الملصق في ورقة
 * «أفلام أشاهدها» ورفِّ المكتبة (خالد: «الوقت نفس الحالي بالثواني») — شكلٌ واحدٌ لا اثنان (القاعدة ٣). زجاجُ علامة الإيقاف المؤقّت
 * نفسُه ممدوداً ليحمل الساعة؛ أعلى طرف البداية. `inset` بُعدُها من الحافّة: ١٠ في البطاقة العريضة و٨ كبقيّة شارات الملصق.
 */
export function StopPill({ mark, inset }: { mark: string; inset: number }) {
  return (
    <View style={{ position: "absolute", top: inset, start: inset, height: 24, borderRadius: 12, paddingHorizontal: 8, flexDirection: "row", alignItems: "center", gap: 4, borderWidth: 1, borderColor: "rgba(255,255,255,0.35)", backgroundColor: "rgba(0,0,0,0.55)" }}>
      <Icon name="pause" size={11} color="#fff" />
      <Text size={11} weight="600" color="#fff" style={{ fontVariant: ["tabular-nums"], lineHeight: 14 }}>
        {mark}
      </Text>
    </View>
  );
}
