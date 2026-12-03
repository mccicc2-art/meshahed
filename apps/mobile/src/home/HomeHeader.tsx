import React, { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, View, useWindowDimensions, type ViewInstance } from "react-native";
import { touchTarget } from "../touchTargets";
import { Image } from "expo-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useApp } from "../state";
import { Text } from "../ui";
import { Icon } from "../icons";
import { PAGE_PAD } from "./Section";
import type { HomeHeaderPayload } from "../contracts";
import { IdentityBadges, NameRow, identityFlags } from "../IdentityBadges";
import { HEADER_END_INSET, HeaderIconButton } from "../HeaderEnd";
import { controlSize } from "../theme";
import { nextHomeView, type HomeView } from "@/core/homePrefs";

/**
 * ترويسةُ الرئيسية — `HomeHeader.tsx` الويبيّة بأرقامها (Phase 11-H · H2).
 * ⚖️ D-1233: الرئيسيّةُ نفسُها لم تعد ترسم الغلافَ — `HomeCover` باقٍ لأنّ `ProfileScreen` يقرؤه؛ وبطاقةُ الأرقام
 *   باقيةٌ في الاثنين. الوصفُ أدناه وصفُ الأصل:
 * - **الغلافُ** يخرج عن الهوامش، ارتفاعُه `safe-top + 164` وصلبٌ حتى `safe-top +
 *   135` ثمّ يذوب (D-836/D-853)، وفوقه حجابٌ واحدٌ مسطّح **٠٫٣٠** (D-616 → D-661 →
 *   قيمةُ اليوم في `COVER_SCRIM`) — لونٌ واحدٌ بلا تدرّج.
 * - **الشريطُ**: الشعارُ في البداية، وفي النهاية الظرفُ والجرسُ والترس (D-620/D-776)،
 *   بيضاءُ فوق الغلاف وثيميّةٌ بدونه.
 * - **صفُّ الترحيب**: الصورةُ ٥٦ (D-853)، الاسمُ ٢٠/٧٠٠، سطرُ `@username • ن يتابعونني • ن أتابع`
 *   ١٢ باهت (D-618/D-621)، ومبدّلُ العرض في الطرف (رمزٌ وحدَه — D-434 المنقوضة).
 * - **بطاقةُ الأرقام**: بطاقةٌ واحدةٌ في الوضعين (D-439)، عمودان عند أربع خانات
 *   (D-620)، فاصلٌ رفيع، رمزٌ أصفرُ ورقمٌ ١٥/٧٠٠ واسمٌ ١٢ باهت (D-437/D-787).
 *
 * ⚠️ الذوبانُ في الويب `mask-image`؛ هنا يُرسم بحجاب الملصق (`poster-veil`)
 * مقلوباً فوق ذيل الغلاف — الأثرُ نفسُه بلا مكتبةِ تدرّج.
 */
export const COVER_H = 164;
export const COVER_SOLID = 135;
const COVER_SCRIM = "rgba(0,0,0,0.30)";
export const VEIL = require("../../assets/poster-veil.png");
/** 🆕 T630 — حجابُ الغلاف: منحنًى ناعمٌ من الصفر إلى ١٠٠٪ (حجابُ الملصق يقف عند ٩٠٪ فيُرى حدُّه) — يقرؤه رأسُ الملفّ المطويّ أيضاً */
export const COVER_VEIL = require("../../assets/cover-veil.png");

/** صورةُ الغلاف وحجابُها المسطّح — مادّةُ `HomeCover`، ويقرؤها رأسُ الملفّ المطويّ ليكمل الغلافَ تحت شريط الأزرار (D-1431) */
export function CoverArt({ url, pos }: { url: string; pos: number | null }) {
  return (
    <>
      <Image source={{ uri: url }} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition={{ top: `${pos ?? 30}%`, left: "50%" }} /* D-1244 — بلا تلاشٍ: الغلافُ مسخَّنٌ مع الحمولة، والتلاشي كان يُظهر الرأسَ قبل غلافه */ transition={0} cachePolicy="memory-disk" priority="high" />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: COVER_SCRIM }]} />
    </>
  );
}

/**
 * 🆕 D-1607 — `height`/`fadeFrom` (تحت الحافّة الآمنة): رأسُ الملفّ يمدّ الغلافَ حتى أسفل سطر الاسم ويبدأ الذوبانَ أبكر، فالاسمُ
 * يقف على تظليلٍ متوسّط يُقرأ عليه ويُرى الغلافُ خلفه، ويذوب بعده إلى لون الصفحة بلا حدٍّ قاطع. الغيابُ = المقاسُ القديم حرفاً.
 */
/**
 * 🆕 T712 — **حدّا ذوبان الغلاف على الشاشة** `[أوّلُه, آخرُه]`: حسابٌ واحدٌ يقرؤه `HomeCover` ورأسُ الملفّ (تدرّجُ السمة فوق الغلاف
 * يبدأ حيث يبدأ الظلامُ وينتهي معه) — لا نسختان من الرقم نفسِه تفترقان.
 */
export function coverFadeSpan(top: number, height: number, fadeFrom: number, fade: number, below: number): [number, number] {
  const h = top + height + below;
  const solid = below > 0 ? Math.max(top + Math.min(fadeFrom, height - 1), h - Math.max(fade, 1)) : top + Math.min(fadeFrom, height - 1);
  return [solid, h];
}

/* 🆕 T640 — نسبةُ كلِّ غلافٍ عُرف مرّةً (بالرابط): الزيارةُ التالية تُرسم ممتدّةً من أوّل إطار، بلا وميضٍ ولا قفزة */
const COVER_AR = new Map<string, number>();

export function HomeCover({
  url,
  pos,
  height = COVER_H,
  fadeFrom = COVER_SOLID,
  extend = 0,
  fade = 0,
  onExtent,
}: {
  url: string | null;
  pos: number | null;
  height?: number;
  fadeFrom?: number;
  /** 🆕 T640 — نقاطٌ يمتدّ بها الغلافُ تحت إطاره (رأسُ الملفّ): يُرى ما تحت الإطار من الصورة نفسها، والإطارُ لا يتغيّر */
  extend?: number;
  /** 🆕 T640 — طولُ الذوبان حين يمتدّ (يُقاس من آخر ما ظهر من الصورة فعلاً) */
  fade?: number;
  /** 🆕 T640 — كم امتدّ فعلاً (صفرٌ قبل معرفة النسبة، أو لصورةٍ لا شيءَ تحت إطارها) — ليعرف ما فوقه هل يقف على صورة */
  onExtent?: (below: number) => void;
}) {
  const insets = useSafeAreaInsets();
  const { tokens } = useApp();
  const { width } = useWindowDimensions();
  /* النسبةُ مربوطةٌ برابطها: غلافٌ جديدٌ لا يُرسم بنسبة سابقه (مراجعةُ T640) */
  const [known, setKnown] = useState<{ url: string; ar: number } | null>(null);
  const ar = url ? (known?.url === url ? known.ar : (COVER_AR.get(url) ?? null)) : null;
  const frame = insets.top + height;
  /* 🆕 T640 (أحمد ٢٩ نوفمبر بخطٍّ أزرق تحت الصورة الشخصية: «الظلام ينزل إلى الخط الأزرق»، ثمّ «أ») — **الغلافُ يمتدّ تحت إطاره
     بما في الصورة نفسها، لا بتكبيرها**: الإطارُ ٢٫٤ إلى ١ هو ما ضبطه صاحبُه في التعديل (T492) ويبقى في مكانه حرفاً — نفسُ عرض الصورة
     ونفسُ إزاحتها (`contentPosition` = (الإطار − الصورة) × pos٪، دلالةُ `object-position`) — وما تحته يظهر إن كان في الصورة ما تحته.
     صورةٌ أعرضُ من الإطار لا شيءَ تحته، فتذوب عند حافّته كما كانت — لا تكبيرَ يقصّ جانبيها ولا حدَّ أسود */
  const imgH = extend > 0 && ar ? width / ar : 0;
  const tall = imgH > frame;
  const top = tall ? Math.round((frame - imgH) * ((pos ?? 30) / 100)) : 0;
  const below = tall ? Math.max(0, Math.min(extend, Math.floor(imgH + top - frame))) : 0;
  useEffect(() => {
    onExtent?.(below);
  }, [below, onExtent]);
  if (!url) return null;
  const [solid, h] = coverFadeSpan(insets.top, height, fadeFrom, fade, below);
  return (
    <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, height: h, overflow: "hidden" }}>
      {extend > 0 ? (
        /* عنصرٌ واحدٌ يتبدّل نمطُه (لا عنصران يتعاقبان) — الإطارُ قبل النسبة، ثمّ الصورةُ بطولها في موضعها نفسِه: لا وميضَ في أندرويد */
        <>
          <Image
            source={{ uri: url }}
            style={tall ? { position: "absolute", left: 0, width, top, height: imgH } : { position: "absolute", left: 0, right: 0, top: 0, height: frame }}
            contentFit={tall ? "fill" : "cover"}
            contentPosition={{ top: `${pos ?? 30}%`, left: "50%" }}
            onLoad={(e) => {
              const r = e.source.width > 0 && e.source.height > 0 ? e.source.width / e.source.height : 0;
              if (!r) return;
              COVER_AR.set(url, r);
              if (known?.url !== url || known.ar !== r) setKnown({ url, ar: r });
            }}
            transition={0}
            cachePolicy="memory-disk"
            priority="high"
          />
          <View style={{ position: "absolute", left: 0, right: 0, top: 0, height: h, backgroundColor: COVER_SCRIM }} />
        </>
      ) : (
        <CoverArt url={url} pos={pos} />
      )}
      {/* الذوبانُ إلى خلفيّة الصفحة من الخطّ الصلب إلى القاع */}
      {/* 🆕 T630 — **حجابُ الغلاف منحنًى ناعمٌ من الصفر إلى لون الصفحة تماماً** (`cover-veil` — لقطةُ أحمد ٢٩ نوفمبر: «فيها خط أسود، خلها
          تدرج»): حجابُ الملصق يقف عند ٩٠٪ ثمّ يأتي سطرُ اللون الصلب فتُرى درجتُه خطّاً على الغلاف الساطع، وخطّيٌّ فيُرى ذوبانُه قاطعاً.
          هذا يبدأ ببطءٍ وينتهي ببطء (`smoothstep`) — بلا حافّةٍ في أوّله ولا في آخره */}
      <Image source={COVER_VEIL} tintColor={tokens.bg} style={{ position: "absolute", left: 0, right: 0, top: solid, height: h - solid }} contentFit="fill" />
      <View style={{ position: "absolute", left: 0, right: 0, top: h - 1, height: 1, backgroundColor: tokens.bg }} />
    </View>
  );
}

/**
 * 🆕 D-1429 — **رأسُ الرئيسيّة صفٌّ واحد بلا شعار** (أحمد ١٦ أكتوبر بصورة: «طبّق نفس هذا التصميم في الهوم»، و«١ أ»: الشعارُ يُحذف):
 * الصورةُ والاسمُ وشارةُ الاشتراك في البداية، والظرفُ والجرسُ والترسُ في الطرف — كان صفّين (الشعارُ والأزرار، ثمّ الترحيبُ ومبدّلُ
 * العرض). الرئيسيّةُ تُعرف بأيقونتها في الشريط السفليّ، وصفٌّ واحدٌ يعطي المحتوى ارتفاعَ صفٍّ كامل.
 * - مبدّلُ العرض نزل إلى بطاقة الأرقام خانةً أخيرة (`HomeStats`)؛ ومن أخفى البطاقةَ يجده هنا قبل الظرف.
 *   ⚖️ R266 — ثمّ خرج من الاثنين إلى رأس «أكمل المشاهدة» (`HomeViewSwitch`).
 * - الطرفُ على `HEADER_END_INSET` لا هامش الصفحة: الجرسُ ثاني زرٍّ من الطرف في كلِّ ترويسة، فيقف حيث يقف في المكتبة واكتشف والمجتمع.
 * - **الصورةُ ٣٨ (D-1278) والاسمُ ٢٢/٧٠٠ (D-1233)** كما كانا في صفّ الترحيب.
 */
/* 🆕 D-1278 — ٣٨ (كانت ٣٢): أحمد «أحسّ اسم KHLD كبير على الأفتار» واختار ٣٨ من صورةٍ بثلاثة مقاسات */
const AVATAR = 38;
/** ارتفاعُ رأس الرئيسيّة — الرأسُ والشاشةُ (حشوةُ المحتوى تحته) يقرآنه من هنا فلا يفترقان */
export const HOME_TOP_H = 56;
const SWITCH_ICON = 24;
/* مقاسُ الشارة مستقلٌّ عن الاسم: قرصُ اللقطات ~١٦ ارتفاعاً، وهو ما تعطيه `IdentityBadges` عند ٢٠ — الاسمُ كبر والشارةُ لا */
const PILL_NAME_SIZE = 20;

export function HomeTopBar({
  h,
  unreadSignals,
  unreadShares,
  onInbox,
  onSignals,
  onAvatar,
  avatarRef,
}: {
  /** قبل وصول الحمولة: الأزرارُ وحدها في مواضعها */
  h: HomeHeaderPayload | null;
  unreadSignals: number;
  unreadShares: number;
  onInbox: () => void;
  onSignals: () => void;
  onAvatar: () => void;
  /** D-1318 — مرساةُ الجولة: الحلقةُ و«اضغط هنا» تُقاسان على هذه الصورة */
  avatarRef?: React.Ref<ViewInstance>;
}) {
  const { t, tokens } = useApp();
  /* D-1424 — الزرُّ صار `HeaderIconButton` المشترك مع جرس ترويسات التبويبات */
  /* 🩺 المهمّة ٣٢١ — قياسُ R178: ستُّ نقراتٍ في دقيقةٍ وقعت داخل مجموعة الزرّين (`hbt`) بلا ضغطة. الآن كلُّ زرٍّ يُعرف وحدَه —
     `hin` الرسائل · `hbl` الجرس: نقرةٌ داخل زرٍّ بلا ضغطةٍ زرٌّ ميّت، وداخل المجموعة خارجَهما فجوةٌ بينهما */
  const probeOf = { chat: "hin", bell: "hbl", settings: "hst" } as const;
  const btn = (name: "chat" | "bell" | "settings", label: string, onPress: () => void, count: number) => <HeaderIconButton name={name} label={label} onPress={onPress} count={count} color={tokens.fg} probe={probeOf[name]} />;
  /* 🩺 المهمّة ٣١٩ (تقييمُ ٥ نوفمبر ٢أ) — `edge.tap` في أعلى الرئيسيّة يقول إنّ نقرةً لم تضغط زرّاً ولا يقول أين وقعت: الصفُّ
     (`hdr`) والصورةُ (`hav`) والاسمُ (`hnm` — ليس زرّاً) ومجموعةُ الأزرار في الطرف (`hbt`) تُسجَّل أهدافاً فيُكتب ما تحت الإصبع.
     قياسٌ لا يغيّر رسماً: الحاويةُ نفسُها بلا تغليفٍ جديد، و`collapsable` كي لا تُسطَّح فلا تُقاس */
  const rowRef = useRef<ViewInstance>(null);
  const avRef = useRef<ViewInstance | null>(null);
  const nameRef = useRef<ViewInstance>(null);
  const endRef = useRef<ViewInstance>(null);
  const setAvatar = useCallback(
    (n: ViewInstance | null) => {
      avRef.current = n;
      if (typeof avatarRef === "function") avatarRef(n);
      else if (avatarRef) (avatarRef as React.RefObject<ViewInstance | null>).current = n;
    },
    [avatarRef],
  );
  useEffect(() => {
    const offs = [
      touchTarget("hdr", (cb) => rowRef.current?.measureInWindow(cb)),
      touchTarget("hav", (cb) => avRef.current?.measureInWindow(cb), () => avRef.current != null),
      touchTarget("hnm", (cb) => nameRef.current?.measureInWindow(cb), () => nameRef.current != null),
      touchTarget("hbt", (cb) => endRef.current?.measureInWindow(cb)),
    ];
    return () => offs.forEach((off) => off());
  }, []);
  return (
    /* 🆕 D-1615 — الرأسُ ٦٤ ⇐ ٥٦ (`HOME_TOP_H`): الفراغُ تحت الصورة (٣٨) كان ١٣ نقطةً يضاف إليها هامشُ بطاقة الأرقام —
       «تقليل الفراغ فوق شريط الإحصائيات» (أحمد ١ نوفمبر). والرأسُ معتمٌ ثابت، فلا يُرفع المحتوى تحته بل يقصر هو */
    <View ref={rowRef} collapsable={false} style={{ height: HOME_TOP_H, flexDirection: "row", alignItems: "center", gap: 10, paddingStart: PAGE_PAD, paddingEnd: HEADER_END_INSET }}>
      {h ? (
        <>
          <Pressable ref={setAvatar} onPress={onAvatar} accessibilityRole="link" accessibilityLabel={h.display_name} hitSlop={6} style={{ width: AVATAR, height: AVATAR, borderRadius: AVATAR / 2, overflow: "hidden", borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface2, alignItems: "center", justifyContent: "center" }}>
            {h.avatar_url ? <Image source={{ uri: h.avatar_url }} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition={{ top: `${h.avatar_pos ?? 50}%`, left: "50%" }} cachePolicy="memory-disk" /> : <Icon name="people" size={19} color={tokens.muted} />}
          </Pressable>
          {/* `flex: 1` للحاوية لا للاسم (D-634): الشارةُ تبقى ملتصقةً بالاسم والأزرارُ تُدفع إلى الطرف */}
          <View ref={nameRef} collapsable={false} style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 8 }}>
            <NameRow name={h.display_name} gap={8}>
            <Text size={22} weight="700" numberOfLines={1} style={{ flexShrink: 1, lineHeight: 28 }}>{h.display_name}</Text>
            <IdentityBadges flags={{ ...identityFlags(h), verified: false }} nameSize={PILL_NAME_SIZE} />
            </NameRow>
          </View>
        </>
      ) : (
        <View style={{ flex: 1 }} />
      )}
      <View ref={endRef} collapsable={false} style={{ flexDirection: "row", alignItems: "center" }}>
        {btn("chat", t.communityTabInbox, onInbox, unreadShares)}
        {btn("bell", t.notifTitle, onSignals, unreadSignals)}
        {/* 🗑️ D-1511 — زرُّ الإعدادات خرج من رأس الرئيسيّة (أحمد ٢٧ أكتوبر: «خلاص لها مكان في القائمة») — بابُه في القائمة الجانبيّة */}
      </View>
    </View>
  );
}

/**
 * مبدّلُ العرض — **والرمزُ يصف الحالَ لا الوجهة** (D-1321، حكمُ أحمد ٨ أكتوبر: «الحالي»)؛ والوجهةُ في الاسم المنطوق.
 * 🆕 D-1425 — وضعان لا ثلاثة: المربّعات والمزدوج.
 * 🆕 R266 — **صار زرَّ «أكمل المشاهدة» في رأس قسمها** (أحمد ٢٠ نوفمبر بلقطة: «To watch» مقصوصة في بطاقة الأرقام لأجل خانته،
 * و«إذا الشخص أزال أكمل المشاهدة تروح معها»): الوضعُ لا يغيّر إلّا هذا القسم (`sectionView`)، فمكانُه رأسُه بجانب «الكلّ»،
 * ويغيب بغيابه. **والشكلُ مربّعان ⇄ خطّان** (حكمُه «أ»): البطاقتان الظاهرتان أو الصفّان. الرمزُ ٢٤ في صندوقٍ ٣٠ كي لا يطول
 * رأسُ القسم، ومنطقةُ اللمس ٤٦ بالـ`hitSlop`.
 */
const SWITCH_BOX = 30;
export function HomeViewSwitch({ view, onToggle }: { view: HomeView; onToggle: () => void }) {
  const { t, tokens } = useApp();
  const next = nextHomeView(view);
  const nameOf = (v: HomeView) => (v === "mixed" ? t.cwViewRows : t.cwViewCards);
  return (
    <Pressable onPress={onToggle} accessibilityRole="button" accessibilityLabel={`${t.viewSwitchAria} — ${nameOf(next)}`} hitSlop={8} style={({ pressed }) => [{ width: SWITCH_BOX, height: SWITCH_BOX, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.7 : 1 }]}>
      <Icon name={view === "mixed" ? "view-rows" : "view-cards"} size={SWITCH_ICON} color={tokens.accent} />
    </Pressable>
  );
}

/** بطاقةُ الرئيسيّة. ⚖️ R266 — **مبدّلُ العرض خرج منها إلى رأس «أكمل المشاهدة»** (نقضُ D-1429 بيد أحمد ٢٠ نوفمبر: خانتُه كانت
 *  تقصّ «To watch»)، فعادت خاناتُ الأرقام تأخذ عرضَها كلَّه */
export function HomeStats({ h, onStat }: { h: HomeHeaderPayload; onStat: (href: string) => void }) {
  if (!h.show_stats) return null;
  /* الفواصلُ باقيةٌ كما اعتمدها أحمد في صورة R266 — كانت تأتي مع الخانة الأخيرة وحدَها */
  return <StatsCard stats={h.stats} onStat={onStat} seps />;
}

/** 🆕 11-N · N1 — بطاقةُ الأرقام نفسُها لملفّ الشخص الأصليّ (الويبُ يرسمها للرئيسيّة وللملفّ بوصفةٍ واحدة — D-561/D-650) */
export type StatCell = { key: string; icon: string; value: string | number; label: string; href: string };
export function StatsCard({ stats, onStat, trailing, seps = !!trailing }: { stats: readonly StatCell[]; onStat: (href: string) => void; trailing?: React.ReactNode; /** R266 — فواصلُ بلا خانةٍ أخيرة (بطاقةُ الرئيسيّة) */ seps?: boolean }) {
  const { tokens } = useApp();
  if (stats.length === 0 && !trailing) return null;
  /* 🆕 D-1429 — مع خانةٍ أخيرة (مبدّلُ الرئيسيّة) تعود الفواصلُ الرفيعةُ بين الخانات كما في صورة أحمد؛ بطاقةُ الملفّ بلا فواصل
     كما حكم في D-1093. فاصلٌ قصيرٌ في الوسط لا حدٌّ كامل، بلون الإطار نفسِه */
  const sep = (key: string) => (seps ? <View key={key} style={{ width: 1, alignSelf: "center", height: 22, backgroundColor: tokens.border }} /> : null);
  /* 🆕 D-1129 — **أربعةٌ في صفٍّ واحد** (أحمد بلقطة: «إذا كانت ٤ أبغاها خط واحد»؛ كانت عمودين ×
     سطرين — D-620). ربعُ العرض (~٨٧) لا يتّسع لأيقونةٍ ورقمٍ واسمٍ في سطر («120d Time» يُقصّ)، فالخانةُ
     عند الأربعة **عموديّة**: الأيقونةُ والرقمُ فوق والاسمُ تحته — بالأحجام نفسِها. الاثنان والثلاثة كما هي. */
  const stacked = stats.length === 4;
  /* 🆕 T482 — **اسمُ الخانة بوزن ٧٠٠ لا ٥٠٠، بمقاسه ١٢** (أحمد ٢٠ نوفمبر: «تحتاج تثقيل اكثر من تكبير»، ثم «مثقل اكثر» من أربع صور):
     التثقيلُ يوضّحها ولا يأخذ عرضاً — ١٤ كان يقصّ «مسلسلات». والعربيُّ ٧٠٠ يُرسم ٨٠٠ (`familyOf`) */
  /* D-1093 — بطاقةُ الأرقام على لون الصفحة (`bg`) بلا فواصل بين الخانات (أحمد بلقطة: «خلّ خلفيّتها سوداء
     بدل رصاصي وبدون خطوط بينهم»): وصفةُ D-1081 — الإطارُ الخارجيُّ الرفيع وحده يحدّها، و`bg` لا `#000`
     كي تصحّ `daylight`. الفراغُ بين الأرقام الثلاثة يفصلها وحدَه؛ خطٌّ فوقه كان يكرّر الفصل. */
  return (
    <View style={{ marginHorizontal: PAGE_PAD, marginTop: 0, borderRadius: 16, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.bg, overflow: "hidden" }}>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        {stats.flatMap((s, i) => [
          i > 0 ? sep(`sep-${s.key}`) : null,
          stacked ? (
            <Pressable key={s.key} onPress={() => onStat(s.href)} accessibilityRole="link" accessibilityLabel={`${s.value} ${s.label}`} style={({ pressed }) => [{ flex: 1, minWidth: 0, alignItems: "center", justifyContent: "center", gap: 4, paddingHorizontal: 2, paddingVertical: 9, opacity: pressed ? 0.7 : 1 }]}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                <Icon name={s.icon as never} size={16} color={tokens.accent} />
                <Text size={15} weight="700" style={{ fontVariant: ["tabular-nums"] }}>{s.value}</Text>
              </View>
              <Text size={12} weight="700" muted numberOfLines={1} style={{ maxWidth: "100%" }}>{s.label}</Text>
            </Pressable>
          ) : (
            /* 🆕 T735 — **العرضُ بقدر المحتوى لا أثلاثاً متساوية** (أحمد بلقطة: «0 ساعة من الـ…» يُقصّ و«1 فيلم» بجانبه في خانةٍ نصفُها فراغ):
               كلُّ خانةٍ تبدأ بعرض أيقونتها ورقمها واسمها، والفائضُ يُقسم بينها بالتساوي — فلا يُقصّ اسمٌ إلّا إن ضاق الصفُّ كلُّه */
            <Pressable key={s.key} onPress={() => onStat(s.href)} accessibilityRole="link" accessibilityLabel={`${s.value} ${s.label}`} style={({ pressed }) => [{ flexGrow: 1, flexShrink: 1, flexBasis: "auto", minWidth: 0, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingHorizontal: 6, paddingVertical: 10, opacity: pressed ? 0.7 : 1 }]}>
              <Icon name={s.icon as never} size={16} color={tokens.accent} />
              {/* 🔴 D-1499 — **بلا سطرٍ أضيقَ من الخطّ** (لقطةُ أحمد: «النص في الكارد بالأعلى لم يتعدل»): ‏`lineHeight` ‏١٨ تحت Poppins
                  ١٥ (سطرُه الطبيعيّ ~٢٢) و١٤ تحت Tajawal ١٢ كانا يرفعان الرقمَ والاسمَ فوق وسط الأيقونة (~٢pt في اللقطة). السطرُ
                  الطبيعيُّ يتوسّط، والحشوةُ نقصت نقطتين فلا تكبر البطاقة إلّا قليلاً */}
              <Text size={15} weight="700" style={{ fontVariant: ["tabular-nums"] }}>{s.value}</Text>
              <Text size={12} weight="700" muted numberOfLines={1} style={{ flexShrink: 1 }}>{s.label}</Text>
            </Pressable>
          ),
        ])}
        {trailing ? (
          <>
            {stats.length > 0 ? sep("sep-trailing") : null}
            <View style={{ paddingHorizontal: 8, alignItems: "center", justifyContent: "center" }}>{trailing}</View>
          </>
        ) : null}
      </View>
    </View>
  );
}
