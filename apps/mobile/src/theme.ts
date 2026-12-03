import * as SecureStore from "expo-secure-store";
import { DEFAULT_THEME, finishGlow, finishSheen, isThemeId, normalizeThemeId, themeById, themeScheme, washCss, type Theme } from "@/core/themes";

/**
 * ====== الثيمُ — tokens من النواة، لا NativeWind ======
 *
 * الألوانُ من `core/themes.ts` نفسِه (Phase 9 §7): **الثيمُ الذي يختاره
 * العضوُ في الويب هو ما يراه في التطبيق** — `profile.theme` يأتي من `/me`.
 * السُلَّمان (الزوايا والمقاسات) قيمٌ ثابتةٌ هنا حتى تُستخرج من `globals.css`
 * بعد إصلاح `0024`/`0025` (سُلَّمان متوازيان يُصحَّحان قبل الاستخراج لا بعده).
 */
export type Tokens = {
  bg: string;
  surface: string;
  surface2: string;
  fg: string;
  muted: string;
  accent: string;
  /** `--accent-2` — سطرُ «شاهدتَ له N أعمال» تحت اسم الفنّان (D-947) */
  accent2: string;
  onAccent: string;
  border: string;
  success: string;
  error: string;
  /* 🆕 Phase 11 · B2 — رموزُ الشاشة الأصليّة للمكتبة (B0 §٤): كلُّها من
     `core/themes.ts`/`globals.css` نفسِهما، **ولا قيمةَ مكتوبةً بيدٍ في شاشة.** */
  verified: string;
  /** «عندك» سماويٌّ دلاليٌّ لا يتبدّل مع الثيم (`--info` في `globals.css`) */
  info: string;
  divider: string;
  disabled: string;
  /** لوحُ المنسدلة `--elevated` (D-376) */
  elevated: string;
  /**
   * 🆕 D-1434 — فقاعةُ رسائلي: لونُ التمييز أغمقُ بخُمس (أحمد ١٦ أكتوبر: «خلفية الخط الصفراء ساطعة وغير مريحة»، «٢ أ»).
   * مشتقٌّ من `accent` لا رقمٌ ثابت: كلُّ ثيمٍ يختاره العضوُ يأخذ فقاعتَه من لونه، والنصُّ فوقها `onAccent` كما كان.
   */
  bubbleMine: string;
  /** 🆕 T753 — الكتابةُ على فقاعتي: حبرُ الصفحة (الأبيضُ في الداكن) — الفقاعةُ صارت مسحةً من لون التمييز لا اللونَ نفسَه */
  onBubbleMine: string;
  /**
   * 🆕 T708 — لمسةُ «صمّم لونك» وتدرّجُه، نصوصُ CSS من النواة نفسِها (`finishGlow` · `finishSheen` · `washCss`) فلا يُكتب اللونُ
   * مرّتين: `glow` ظلُّ `boxShadow` لما لونُه لونُ التمييز، و`sheen` بريقٌ فوق الأسطح، و`wash` طبقةُ الصفحة خلف المحتوى في الجذور
   * الخمسة. الغيابُ = سادةٌ بلا تدرّج، كما كان كلُّ ثيم.
   */
  glow?: string;
  sheen?: string;
  wash?: string;
  /** 🆕 T712 — لونُ شريط التدرّج وجهتُه: ما يحتاج أن يحسب لونَ التدرّج في موضعٍ بعينه (إطارُ صورة الملفّ، والتدرّجُ تحت الغلاف) */
  washBand?: string;
  washFrom?: "top" | "bottom";
};

/** يمزج لونَ `#rrggbb` بالأسود بنسبة `k` — وما ليس بهذا الشكل يُعاد كما هو */
function darken(hex: string, k: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const ch = (s: number) => Math.round(((n >> s) & 255) * (1 - k)).toString(16).padStart(2, "0");
  return `#${ch(16)}${ch(8)}${ch(0)}`;
}

/** يمزج `#rrggbb` بآخر بنسبة `k` (٠ = الأوّل، ١ = الثاني) — وما ليس بهذا الشكل يُعيد الثاني مغمَّقاً كما كانت الفقاعة */
function mixHex(a: string, b: string, k: number): string {
  const ma = /^#([0-9a-f]{6})$/i.exec(a.trim());
  const mb = /^#([0-9a-f]{6})$/i.exec(b.trim());
  if (!ma || !mb) return darken(b, 0.2);
  const na = parseInt(ma[1], 16);
  const nb = parseInt(mb[1], 16);
  const ch = (s: number) => Math.round(((na >> s) & 255) * (1 - k) + ((nb >> s) & 255) * k).toString(16).padStart(2, "0");
  return `#${ch(16)}${ch(8)}${ch(0)}`;
}

export function tokensOf(themeId: string | null | undefined): Tokens {
  const t: Theme = themeId ? themeById(themeId) : DEFAULT_THEME;
  const v = t.vars;
  return {
    bg: v.background,
    surface: v.surface,
    surface2: v["surface-2"],
    fg: v.foreground,
    muted: v.muted,
    accent: v.accent,
    accent2: v["accent-2"],
    onAccent: v["on-accent"],
    border: v.border,
    /* الافتراضاتُ هي قيمُ `globals.css` (`--success` · `--error` · `--verified` · `--info`) */
    success: v.success ?? "#22c55e",
    error: v.error ?? "#ef4444",
    verified: v.verified ?? "#ffd400",
    info: "#3b82f6",
    divider: v.divider,
    disabled: v.disabled ?? v.muted,
    elevated: v.elevated,
    /* 🆕 T753 — **فقاعتي «أ»** (r2-msg-a المعتمد — الجوّالُ والآيباد): مسحةٌ داكنةٌ من لون التمييز على أرض الصفحة (~١٦٪) والكتابةُ
       بحبر الصفحة — الأصفرُ المصمَتُ كان أعلى ما في الشاشة صوتاً على سطرٍ طويل في الآيباد. ما زال مشتقّاً من الثيم: كلُّ لونٍ يأخذ مسحتَه */
    bubbleMine: mixHex(v.background, v.accent, 0.16),
    onBubbleMine: v.foreground,
    glow: finishGlow(t) ?? undefined,
    sheen: finishSheen(t) ?? undefined,
    wash: washCss(t) ?? undefined,
    washBand: t.wash?.band,
    washFrom: t.wash?.from,
  };
}

/** `poster` = `--radius-poster: 12px` في `globals.css` — نصفُ قطر الملصق في كلِّ سطح */
/* 🆕 D-947 — أسماءُ `globals.css` نفسُها: `--radius-control` ١٠ · `--radius-card`/`rounded-2xl` ١٤ · `--radius-sheet` ٢٢ */
export const radius = { sm: 8, md: 12, lg: 16, control: 10, card: 14, sheet: 22, poster: 12, pill: 999 } as const;
/**
 * 🆕 **أرضيّةُ الغلاف قبل أن يرسم الويبُ شيئاً** (D-944، دَينُ `05` «`#0D0D0D`
 * في `app.json` و`web.tsx` والمعتمد `#050505`»): **لونُ الثيم الرسميّ نفسُه من
 * `themes.ts`** لا رقمٌ مكتوبٌ ثانيةً — فشاشةُ البداية والـWebView قبل التحميل
 * والصفحةُ بعده لونٌ واحد، **والوميضُ الرماديُّ عند كلِّ إقلاعٍ كان الفرقَ بين
 * الرقمين.** (`app.json` لا يقرأ TypeScript فيحمل الرقمَ نفسَه نصّاً — والتعليقُ
 * هناك يشير إلى هنا.)
 */
export const SHELL_BG = tokensOf(null).bg;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;
/**
 * 🆕 D-1376 — **مقاساتُ أزرار الرأس والفلتر في مكانٍ واحد** (أحمد ١٢ أكتوبر: «حجم الايقونات … ودي اصغره» في الشاشات الخمس).
 * كان كلُّ ملفٍّ يكتب رقمه: ٢٢ للظرف والجرس والترس، و١٦ للفلتر في المكتبة والمجتمع و١٧ في «اكتشف»، فاختلفت دون قصد.
 * - `headerIcon` ١٨ — رقمُ الويب نفسُه (`HEADER_ICON`)، فصار التطبيقُ والويبُ رمزاً واحداً.
 * - `filterIcon` ١٤ في دائرة `filterBtn` ٣٢ — صغرت الدائرةُ مع الرمز، وإلا بدا رمزٌ صغيرٌ في إطارٍ ضخم.
 * - **هدفُ اللمس لا يصغر**: `hitSlop` حول كلِّ زرٍّ يرفعه إلى ٤٤ فأكثر — التصغيرُ للعين لا للإصبع.
 * - 🆕 T483 (٢٠ نوفمبر) — `headerIcon` ٣٠ (أحمد بعد صورةٍ على لقطة خالد: «أ» — درجةٌ فوق ٢٧، الخطوةُ نفسُها من ٢٤). صورُ الرموز ١٩٢px كي لا تُمَطّ.
 * - ١٩ نوفمبر — `headerIcon` ٢٧ (أحمد اختار من أربع صورٍ على لقطته «٢٤» ثمّ «خليه ٢٧ dp»: الرسائلُ والجرسُ صغيرةٌ أمام الاسم)، **ويكبر مع
 *   الخطّ** بمعامل النصّ نفسِه (`HeaderIconButton`). الويبُ باقٍ على ١٨ حتى يُطلب.
 */
export const controlSize = { headerIcon: 30, headerBtn: 40, filterIcon: 14, filterBtn: 32, filterSlop: 8 } as const;

/**
 * ====== الثيمُ المختارُ على الجهاز — D-1125 ======
 *
 * **لماذا**: الألوانُ كانت تتبع `me.theme` وحده، فإن لم يتبدّل «من أنا» (رمزٌ غائبٌ من الـWebView،
 * أو طلبٌ متوقّف) حُفظ الثيمُ في الخادم ولم يتبدّل لونٌ أمام صاحبه — بلاغُ أحمد بتسجيلٍ على 1.11.15
 * بعد أن لم يُصلحه D-1121. الآن كحجم الخطّ (D-1105): يُلبَس لحظةَ اللمس، ويُحفظ هنا، ويُقرأ تزامنيّاً
 * عند الإقلاع فلا تُرسم الألوانُ الافتراضيّةُ ثمّ تقفز؛ و«من أنا» يصحّحه إن تغيّر من الويب أو جهازٍ آخر.
 */
const THEME_KEY = "loopz.theme";
/* 🆕 T690 — والمصنوعُ («صمّم لونك») معرّفٌ معروف بحارسه */
const known = (v: unknown): string | null => (isThemeId(v) ? normalizeThemeId(v) : null);
let themeId: string | null = (() => {
  try {
    return known(SecureStore.getItem(THEME_KEY));
  } catch {
    return null;
  }
})();
const themeListeners = new Set<() => void>();

export const themePref = {
  get(): string | null {
    return themeId;
  },
  set(id: unknown) {
    const next = known(id);
    if (!next || next === themeId) return;
    themeId = next;
    for (const l of themeListeners) l();
    SecureStore.setItemAsync(THEME_KEY, next).catch(() => {});
  },
  subscribe(l: () => void): () => void {
    themeListeners.add(l);
    return () => themeListeners.delete(l);
  },
};

/** شريطُ حالة الهاتف: أيقوناتٌ داكنةٌ على الثيم الفاتح — وإلّا اختفت الساعةُ والبطاريّة في «النهاري» */
export function statusBarStyleOf(themeId: string | null | undefined): "light" | "dark" {
  return themeScheme(themeById(themeId)) === "light" ? "dark" : "light";
}
