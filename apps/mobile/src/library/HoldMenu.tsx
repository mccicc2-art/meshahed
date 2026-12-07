import { knownUpcoming } from "@/core/release";
import React, { useEffect, useRef, useState } from "react";
import { I18nManager, Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View, type ViewInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useApp } from "../state";
import { navHeight } from "../BottomNav";
import { Icon, type IconName } from "../icons";
import { Text } from "../ui";
import { radius } from "../theme";
import type { CardItem } from "./PosterCard";
import type { ToWatchState } from "../cardActs";
import { tabletUiAllowed } from "../layout";

/**
 * ====== قائمةُ الضغط المطوَّل — نسخةُ `HoldMenu` في `LibraryGrid.tsx` ======
 * (Phase 11 · B3، D-936 — B0 §٣.٢ G5: ستّةُ صفوفٍ مرئيّة بالترتيب نفسِه)
 *
 * 🔑 **منسدلةٌ لا ورقة** (D-376): لوحٌ `min-w-52 rounded-2xl` بحدِّ `border` على
 * `elevated/95` وظلّ، صفوفٌ `px-4 py-2.5 gap-3 text-14`، الرمزُ ١٨ بلونه
 * (`muted` محايداً · `success` · `error`). الرموزُ من `src/icons.tsx`
 * (مساراتُ `Icon.tsx` نفسُها).
 *
 * 🔑 **الصفوفُ بشرط الويب حرفاً**: موقوفٌ ⇢ «تابع من جديد» وحدَه · مسلسلٌ غيرُ
 * مكتمل ⇢ «الحلقة التالية» · مكتمل ⇢ «أشاهده من جديد» · ثمّ «شاهدته كاملاً»
 * (نجاح) · «تعليقك» (ينتقل إلى صفحة العمل في الـWebView — KNOWN_GAP-9) ·
 * «بطاقة حمراء» (خطر) آخِراً. **والفعلُ نفسُه يجري في الخادم** عبر
 * `/api/v1/track/*` (الحلقةُ التالية وتعليمُ الكلّ وإعادةُ المشاهدة دوالُّ
 * الويب نفسُها — D-145).
 *
 * 📐 **الموضع**: تحت البطاقة محاذيةً لطرفها النهائيّ (`align="end"`) كما في
 * الويب؛ وإن لم تسع الشاشةُ تحتها تُرفع فوقها. **`Modal` شفّاف** لا عنصرٌ
 * داخل الصفّ: الصفُّ الأفقيُّ يقصّ ما يخرج عنه.
 */
export type HoldAction = "resume" | "next" | "rewatch" | "all" | "review" | "drop" | "towatch" | "dismiss" | "remove" | "start" | "pause" | "unpause" | "forget";

/**
 * 🆕 D-978 — **القائمةُ نفسُها لبطاقات «اكتشف»** (بلاغُ أحمد بلقطة: «في الويب إذا
 * ضغطت مطوّلاً تظهر خيارات، في الأصليّة لا تظهر» — D-229: قاعدةٌ على أيّ بوستر
 * في Loopz). صفوفُها صفوفُ `PosterHold` الويب الأربعة: «للمشاهدة» (بحالتيه) ·
 * «شاهدته كلّه» · «تعليقك» · «غير مهتمّ» — **ولا «بطاقة حمراء»** (الإيقافُ فعلُ من
 * يتابع، ومن يتابع في المكتبة). **لوحٌ واحد لا ثانٍ**: `variant` يقرّر الصفوف.
 */
/**
 * 🆕 D-1280 — **صفوفُ «مكتبتي» حسب حال العمل** (أحمد، ٥ أكتوبر، بلقطة القائمة فوق عملٍ في «للمشاهدة»):
 * - **لم يبدأ**: لا «بطاقة حمراء» — الإيقافُ فعلُ من بدأ — وبدلَها «إزالة» من المكتبة. والمسلسلُ صفُّه الأوّل
 *   «ابدأ»؛ والفيلمُ بلا بدءٍ ولا إيقاف («الأفلام مافيها حلقات»).
 * - **يتابعه**: «إيقاف مؤقّت» أوّلاً. و«الحلقة التالية» **حيث لا يُسقطها `noNext`** (المكتبة · «مسلسلاتي»): على بطاقة
 *   «تابِع المشاهدة» دائرةُ الصحّ تفعلها بضغطة، وفي «للمشاهدة» العملُ لم يُبدأ بعد (D-1282).
 * - **موقوفٌ مؤقّتاً**: «كمّل» — وبلا «الحلقة التالية»: تعليمُ حلقةٍ ينقض الإيقافَ نفسَه.
 * الموقوفُ بالبطاقة الحمراء والمكتملُ على حالهما. دالّةٌ خارج المكوّن: الشروطُ تُقرأ جدولاً لا سطراً واحداً.
 */
/** D-1328 — `state`: صفُّ حالٍ لا فعل (لا يُضغط ولا يُظلَّل) · `dim`: فعلٌ مطفأٌ يُضغط ليقول سببَه */
type Row = { key: HoldAction; icon: IconName; label: string; tone?: "success" | "danger" | "accent"; state?: boolean; dim?: boolean };
function libraryRows(item: CardItem, t: ReturnType<typeof useApp>["t"]): Row[] {
  const review: Row = { key: "review", icon: "star", label: t.reviewSectionTitle };
  const all: Row = { key: "all", icon: "check-line", label: t.markAllWatched, tone: "success" };
  const drop: Row = { key: "drop", icon: "red-card", label: t.dropTitle, tone: "danger" };
  const remove: Row = { key: "remove", icon: "close", label: t.holdRemove, tone: "danger" };
  /* 🆕 T822 — «انسَ موضع التوقف» (خالد ٧ ديسمبر، بالصورة المعتمدة): يظهر حيث للعمل موضعٌ محفوظ وحدَه. بطاقةُ الفيلم الواقف
     (`stopOnly`) قائمتُها هو و«شاهدته»: الفيلمُ قد لا يكون في المكتبة، فلا ريفيو ولا بطاقةٌ حمراء تُعرض عليه من هنا */
  const forget: Row = { key: "forget", icon: "trash", label: t.holdForgetStop };
  if (item.stopOnly) return [{ ...all, label: t.holdWatchedMovie }, forget];
  /* `unstarted` يُعلنه من يعرف حالَ العمل (المكتبة · «للمشاهدة» · «مسلسلاتي/أفلامي»). صفٌّ لا يعرفها («تقييماتي»)
     يبقى على صفوفه القديمة: «إزالة» فوق عملٍ مُشاهَدٍ ظُنَّ جديداً حذفٌ من المكتبة بضغطة */
  if (item.kind === "movie") {
    if (item.unstarted) return [{ ...all, label: t.holdWatchedMovie }, review, remove];
    return [all, review, drop];
  }
  if (item.completed) return [{ key: "rewatch", icon: "repeat", label: t.rewatchBtn }, all, review, drop];
  if (item.unstarted) return [{ key: "start", icon: "play", label: t.holdStart }, all, review, remove];
  if (item.paused) return [{ key: "unpause", icon: "play", label: t.holdResume }, all, review, drop];
  return [
    { key: "pause", icon: "pause", label: t.holdPause },
    ...(item.noNext ? [] : [{ key: "next" as const, icon: "play" as const, label: t.markNextEp }]),
    all,
    review,
    ...(item.stop ? [forget] : []),
    drop,
  ];
}

export type HoldVariant = "library" | "discover" | "list" | "mylist";

export type Anchor = { x: number; y: number; width: number; height: number };

const PANEL_W = 208; // min-w-52
const ROW_H = 40; // py-2.5 + سطرٌ 14/20
const GAP = 6;

export function HoldMenu({
  item,
  anchor,
  busy,
  onAction,
  onClose,
  variant = "library",
  toWatch = "none",
}: {
  item: CardItem;
  anchor: Anchor;
  busy: boolean;
  onAction: (a: HoldAction) => void;
  onClose: () => void;
  /** D-978 — صفوفُ المكتبة (الافتراض) أم صفوفُ «اكتشف» */
  variant?: HoldVariant;
  /** «اكتشف» وأخواتُها: حالُ العمل من «للمشاهدة» — تقلب الصفّين الأوّلين (D-1328) */
  toWatch?: ToWatchState;
}) {
  const { t } = useApp();

  const rows: Row[] =
    variant === "discover" || variant === "list" || variant === "mylist"
      ? [
          /* D-1328 — الصفُّ الأوّل حالُ العمل: لم يُضَف «＋ أضف» · في «للمشاهدة» «− أزِل» (لا ✓ — الإزالةُ طرح) ·
             بدأته «▶ تشاهده الآن» حالاً لا فعلاً (إزالتُه من المكتبة وحدها) · أوقفته «موقوف» بالبطاقة الحمراء حالاً · أكملته «أضف» مطفأً يقول سببَه.
             والثاني «شاهدته كلّه» يصير حالاً خضراءَ بعد الإكمال — لا فعلَ يُعاد */
          toWatch === "saved"
            ? { key: "towatch", icon: "minus", label: t.quickAddRemove }
            : toWatch === "watching"
            ? { key: "towatch", icon: "play", label: t.holdWatchingNow, tone: "accent", state: true }
            : toWatch === "dropped"
            ? { key: "towatch", icon: "red-card", label: t.droppedBadge, tone: "danger", state: true }
            : { key: "towatch", icon: "plus", label: t.quickAddLabel, dim: toWatch === "completed" },
          toWatch === "completed"
            ? { key: "all", icon: "check-line", label: t.holdWatchedAll, tone: "success", state: true }
            : { key: "all", icon: "check-line", label: t.markAllWatched, tone: "success" },
          { key: "review", icon: "star", label: t.reviewSectionTitle },
          /* D-1036 — `list`: صفوفُ «اكتشف» **بلا «غير مهتمّ»** — صاحبُ القائمة اختار العملَ، وإخفاؤه من
             قائمة غيري ليس لي */
          ...(variant === "discover" ? [{ key: "dismiss" as const, icon: "eye-off" as const, label: t.notInterested }] : []),
          /* D-1037 — `mylist`: قائمتي — صفٌّ أخير «إزالة» من القائمة نفسِها (لا من المكتبة)، بلون الخطر */
          ...(variant === "mylist" ? [{ key: "remove" as const, icon: "close" as const, label: t.listRemove, tone: "danger" as const }] : []),
        ]
      : item.dropped
      ? [{ key: "resume", icon: "play", label: t.resumeWatching }]
      : libraryRows(item, t);

  /* 🆕 T474 — فيلمٌ تاريخُ عرضه معروفٌ ولم يأتِ: لا «شاهدته» (حكمُ أحمد «٢ أ» — `PosterHold` الويب نفسُه).
     والصفُّ الأخضرُ الساكن («شاهدته كلّه» حالاً) يبقى: من أشّره قبل الحارس يرى حالَه */
  const upcoming = item.kind === "movie" && knownUpcoming(item.release);
  const shown = upcoming ? rows.filter((r) => r.key !== "all" || r.state) : rows;

  return (
    <DropMenu
      anchor={anchor}
      onClose={onClose}
      rows={shown.map((r) => ({
        key: r.key,
        icon: r.icon,
        label: r.label,
        tone: r.tone,
        state: r.state,
        dim: r.dim,
        disabled: r.state || (busy && r.key !== "review"),
        onPress: () => onAction(r.key),
      }))}
    />
  );
}

/**
 * ====== 🆕 D-1626 — اللوحُ المنسدلُ الواحد (`DropMenu`) ======
 *
 * أحمد ٢ نوفمبر بلقطتين (ورقةُ «المزيد» السفليّة وقائمةُ تويتر): «إذا ضغطت على الثلاث نقاط نبغاها تطلع مثل كذا … كل الثلاث
 * النقاط في كل مكان ماتطلع من تحت» → «١ب ٢أ ٣أ ٤أ». كانت ⋯ تفتح الورقةَ السفليّة فيقطع الإصبعُ نصفَ الشاشة ليصل إلى صفٍّ
 * بجوار النقاط التي ضغطها.
 * 🔑 **لا مكوّنَ جديد**: هذا لوحُ `HoldMenu` نفسُه (D-376 «منسدلةٌ لا ورقة» · قياسُ D-977/D-990) مُخرَجاً ليخدم الضغطَ المطوَّل
 * و⋯ معاً — فالمنسدلةُ في التطبيق واحدةٌ كما الورقةُ واحدة. والورقةُ تبقى للتأكيد (حذفٌ · حظرٌ · إلغاءُ متابعة) في الوسط («٢أ»):
 * ما لا يُتراجع عنه يستحقّ وقفة. لوحٌ داكنٌ بحدٍّ وظلٍّ بلا ضبابيّة («٣أ» — الضبابيّةُ مكتبةٌ أصليّةٌ وبناءٌ مدفوع).
 * 📐 تحت المرساة ملاصقةً لطرفها، وتُرفع فوقها إن لم تسع؛ العرضُ يتّسع للسطر حتّى ٣٢٠ والسطرُ الطويل («صفحة Code Geass: …») سطران.
 * الارتفاعُ يُقاس كالعرض (كانت الصفوفُ سطراً واحداً فكفى العدُّ؛ الآن قد يلتفّ سطرٌ).
 */
export type DropRow = {
  key: string;
  /** بلا رمز: خانتُه فارغةٌ بمقاسه فتصطفّ الكلماتُ (اختيارُ الفترة — الصحُّ على المختار وحدَه) */
  icon?: IconName;
  label: string;
  onPress: () => void;
  tone?: "success" | "danger" | "accent";
  /** صفُّ حالٍ لا فعل (D-1328) */
  state?: boolean;
  dim?: boolean;
  disabled?: boolean;
  /** خطٌّ فوق الصفّ — يفصل البلاغَ والحذفَ عمّا قبلهما كما في الورقة */
  divider?: boolean;
  /** صفُّ اختيار: المختارُ يُعلَن للقارئ الآليّ */
  selected?: boolean;
  /** الكلمةُ بلون الرمز (حذفُ تقييمي · حظرٌ — كما كانا في الورقة)؛ صفوفُ الضغط المطوَّل كلمتُها بيضاء */
  tint?: boolean;
  /** 🆕 T512 — عددٌ باهتٌ في آخر الصفّ («الآن في السينما ٢٤» · «قريباً ١٨») */
  trail?: string;
  /** 🆕 T623 (س٦٨ «ج») — عنوانُ قسمٍ صغيرٌ باهتٌ لا يُضغط («مَن» · «الترتيب»): قائمةٌ واحدةٌ بقسمين، لا قائمتان */
  heading?: boolean;
};

/** يقيس زرَّ ⋯ لحظةَ الضغط — المرساةُ مكانُه على الشاشة لا رقمٌ مكتوب */
export function measureAnchor(node: ViewInstance | null, cb: (a: Anchor) => void) {
  if (!node) return;
  node.measureInWindow((x, y, width, height) => cb({ x, y, width, height }));
}

/**
 * 🆕 T711 — `width`: لوحٌ بعرض الحقل الذي انسدل منه (منتقي الإعدادات «اختر نوعاً»)، و**قائمتُه تُمرَّر**: ارتفاعُه سقفُه الأوسعُ
 * من الفراغين تحت الحقل وفوقه (حتى ٤٢٠)، فثلاثون لغةً لا تخرج من الشاشة. **وقوائمُ ⋯ بلا `width` كما كانت حرفاً** (المراجعة:
 * لوحٌ يتّسع لأطول سطرٍ لا يُوضع فيه تمريرٌ لم يُجرَّب على الجهازين).
 */
/** تمريرٌ للوح الحقل وحدَه؛ غيرُه كما كان بلا وسيط */
function MaybeScroll({ on, maxH, long, children }: { on: boolean; maxH: number; long: boolean; children: React.ReactNode }) {
  if (!on) return <>{children}</>;
  return (
    <ScrollView style={{ maxHeight: maxH }} bounces={false} showsVerticalScrollIndicator={long} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );
}

export function DropMenu({ anchor, rows, onClose, width }: { anchor: Anchor; rows: DropRow[]; onClose: () => void; width?: number }) {
  const { t, tokens } = useApp();
  const { width: W, height: H } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  /* 🆕 T727 (قاعدةُ التدوير «أ») — **القائمةُ المنبثقةُ تُغلق حين تدور الشاشةُ أو يتغيّر حجمُ النافذة** على الآيباد: مرساتُها قيست في
     الوضع السابق فتقف في غير مكانها. الوسطيّةُ تبقى (`Sheet`)، والتمريرُ يبقى. والجوالُ لا يدور فلا يصله شيء */
  const size0 = useRef({ W, H });
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!tabletUiAllowed()) return;
    if (size0.current.W !== W || size0.current.H !== H) closeRef.current();
  }, [W, H]);
  /* 🔴 D-977 — **أرضيّةُ القائمة فوق الشريط السفليّ، وعرضُها على قدر سطرها** (بلاغُ
     أحمد بتسجيل على 1.8.5): القائمةُ كانت تهبط فوق شريط التنقّل وتكسر «الحلقة
     التالية +1» سطرين — الشاشةُ كلُّها كانت أرضيّتَها، والعرضُ ٢٠٨ ثابتاً. الأرضيّةُ
     الآن حافّةُ الشريط (`navHeight` نفسُه الذي يرفع التوست)، والعرضُ يبدأ من ٢٠٨
     ويتّسع للسطر الأطول — كما تفعل `min-w-52` في الويب. */
  const floor = H - navHeight(insets.bottom) - 8;
  /* 🔴 D-990 — **القائمةُ تُقاس ثمّ تُوضع، ولا تخرج من الشاشة** (بلاغُ أحمد بلقطة، ١٦
     سبتمبر: بطاقةٌ على الطرف والقائمةُ مقطوعةٌ من اليسار): العرضُ يُقاس (`onLayout`)
     ثمّ يُحسب اليسارُ ويُقصّ إلى `[8, W − عرض − 8]`، وأوّلُ إطارٍ قبل القياس غيرُ مرئيّ كي لا يقفز. */
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const pw = size?.w ?? width ?? PANEL_W;
  const below = floor - (anchor.y + anchor.height + GAP);
  const above = anchor.y - GAP - (insets.top + 8);
  const scroll = width !== undefined;
  const maxH = scroll ? Math.max(160, Math.min(420, Math.max(below, above))) : Infinity;
  const panelH = Math.min(size?.h ?? rows.length * ROW_H + 8, maxH);
  let left = I18nManager.isRTL ? anchor.x : anchor.x + anchor.width - pw;
  left = Math.max(8, Math.min(left, W - pw - 8));
  let top = anchor.y + anchor.height + GAP;
  if (panelH > below) top = Math.max(insets.top + 8, anchor.y - panelH - GAP);

  return (
    <Modal transparent animationType="fade" visible onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t.closeLabel} />
      {/* 🆕 D-1626 — **الإحداثيّاتُ فيزيائيّة**: `measureInWindow` يعطي يساراً حقيقيّاً، و`left` في وضع RTL المفروض (`forceRTL`)
          يُقرأ «بداية» أي من اليمين على الآيفون (رآه D-1477 في حلقة الجولة). حاويةٌ بـ`ltr` تثبّت المعنى على المنصّتين،
          والصفوفُ تعود إلى اتّجاه اللغة في داخل اللوح */}
      <View style={[StyleSheet.absoluteFill, { direction: "ltr" }]} pointerEvents="box-none">
      <View
        accessibilityViewIsModal
        onLayout={(e) => {
          const w = Math.round(e.nativeEvent.layout.width);
          const h = Math.round(e.nativeEvent.layout.height);
          if (!size || w !== size.w || h !== size.h) setSize({ w, h });
        }}
        style={{
          position: "absolute",
          left,
          top,
          opacity: size === null ? 0 : 1,
          minWidth: width ?? PANEL_W,
          maxWidth: width ?? Math.min(W - 16, 320),
          ...(scroll ? { maxHeight: maxH } : null),
          paddingVertical: 4,
          borderRadius: 14,
          borderWidth: 1,
          borderColor: tokens.border,
          backgroundColor: tokens.elevated,
          shadowColor: "#000",
          shadowOpacity: 0.45,
          shadowRadius: 24,
          shadowOffset: { width: 0, height: 12 },
          elevation: 16,
        }}
      >
        {/* اتّجاهُ اللغة للصفوف داخل اللوح — لا على اللوح نفسِه: اتّجاهُ العقدة يقرّر معنى `left` فيها (Yoga) */}
        <MaybeScroll on={scroll} maxH={maxH - 8} long={rows.length > 10}>
        <View style={{ direction: I18nManager.isRTL ? "rtl" : "ltr" }}>
        {rows.map((r) => {
          const color =
            r.tone === "success" ? tokens.success : r.tone === "danger" ? tokens.error : r.tone === "accent" ? tokens.accent : tokens.muted;
          const disabled = !!(r.state || r.disabled);
          return (
            <React.Fragment key={r.key}>
              {r.divider ? <View style={{ height: 1, backgroundColor: tokens.divider, marginVertical: 4 }} /> : null}
              {r.heading ? (
                <Text size={11} weight="600" muted accessibilityRole="header" style={{ paddingStart: 46, paddingEnd: 16, paddingTop: 8, paddingBottom: 2 }}>{r.label}</Text>
              ) : (
              <Pressable
                disabled={disabled}
                onPress={r.onPress}
                accessibilityRole="menuitem"
                accessibilityState={r.selected !== undefined || disabled ? { selected: r.selected, disabled } : undefined}
                style={({ pressed }) => ({
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                  paddingHorizontal: 16,
                  paddingVertical: 10,
                  minHeight: ROW_H,
                  backgroundColor: pressed ? tokens.surface2 : "transparent",
                  opacity: r.dim || (disabled && !r.state) ? 0.5 : 1,
                  borderRadius: radius.sm,
                })}
              >
                {r.icon ? <Icon name={r.icon} size={18} color={color} /> : <View style={{ width: 18 }} />}
                <Text size={14} numberOfLines={2} color={r.state || r.tint ? color : undefined} style={{ flexShrink: 1, flexGrow: r.trail ? 1 : 0 }}>{r.label}</Text>
                {r.trail ? <Text size={12} muted style={{ fontVariant: ["tabular-nums"] }}>{r.trail}</Text> : null}
              </Pressable>
              )}
            </React.Fragment>
          );
        })}
        </View>
        </MaybeScroll>
      </View>
      </View>
    </Modal>
  );
}
