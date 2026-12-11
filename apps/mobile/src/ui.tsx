import React from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  I18nManager,
  PixelRatio,
  Platform,
  Text as RNText,
  TextInput as RNTextInput,
  View,
  useWindowDimensions,
  type PressableProps,
  type StyleProp,
  type TextProps,
  type TextStyle,
  type ViewProps,
} from "react-native";
import { useSafeAreaFrame, useSafeAreaInsets } from "react-native-safe-area-context";
import { useApp } from "./state";
import { radius, space } from "./theme";
import { ARABIC_RE, familyOf, type Weight } from "./fonts";
import { deviceLocale } from "./i18n";
import { isRtl } from "@/core/i18n";
import { SYSTEM_FONT_CAP, useFontScale } from "./fontScale";
import { tabletContentSize, tabletUiSize, useTabletUI } from "./layout";

/**
 * ====== العائلاتُ الأساسيّة — مصنعُ زرٍّ واحد، نصٌّ واحد، ملصقٌ واحد ======
 *
 * نفسُ قاعدةِ الويب (القاعدة ٣ في المشروع): **مصنعُ زرٍّ واحدٌ** بثلاثة
 * أشكالٍ لا ثلاثةُ أزرار؛ ونصٌّ واحدٌ يحمل الثيمَ فلا يُكتب لونٌ في شاشة.
 */

export function Screen({ children, style, ...rest }: ViewProps) {
  const { tokens } = useApp();
  const insets = useSafeAreaInsets();
  return (
    <View
      {...rest}
      style={[
        { flex: 1, backgroundColor: tokens.bg, paddingTop: insets.top },
        style,
      ]}
    >
      {children}
    </View>
  );
}

/**
 * 🆕 T708 — **تدرّجُ «صمّم لونك» خلف الجذور الخمسة** (أحمد ٢ ديسمبر «ب»، ثمّ «الصفحات الخمس الرئيسية»): طبقةٌ بطول الشاشة تحت
 * المحتوى، نصُّها من النواة (`washCss`) كالويب حرفاً. ورأسُ الجذر الثابتُ فوق المحتوى يحمل الطبقةَ نفسَها مقصوصةً بحدوده (`clip`) —
 * فيبدأ من أعلى الشاشة كالصفحة تحته ولا يقطع الشريطَ بلون الأرض. بلا تدرّجٍ لا يُرسم شيء.
 */
export function PageWash({ clip, bottom, round }: { clip?: boolean; /** 🆕 مثبّتٌ بأسفل الشاشة لا بأعلاها — للدوك */ bottom?: boolean; /** زاويتا الحاوية العلويّتان (الدوك) */ round?: number }) {
  const { tokens } = useApp();
  /* ارتفاعُ إطار التطبيق كلِّه لا النافذة: على أندرويد من الحافّة إلى الحافّة قد لا تشمل النافذةُ شريطَ التنقّل، فتختلف نسخُ الرأس
     والدوك عن طبقة الصفحة التي تملأ الشاشة (مراجعةُ الأندرويد) */
  const { height } = useSafeAreaFrame();
  if (!tokens.wash) return null;
  const layer = clip ? (
    <View pointerEvents="none" style={{ position: "absolute", ...(bottom ? { bottom: 0 } : { top: 0 }), left: 0, right: 0, height, experimental_backgroundImage: tokens.wash }} />
  ) : (
    <View pointerEvents="none" style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0, experimental_backgroundImage: tokens.wash }} />
  );
  return clip ? (
    <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, overflow: "hidden", ...(round ? { borderTopLeftRadius: round, borderTopRightRadius: round } : null) }}>
      {layer}
    </View>
  ) : (
    layer
  );
}

/**
 * 🆕 Phase 11 · B2 — **الخطُّ يتبع الحرفَ لا الشاشة** (D-454): الويبُ يكتب
 * `Poppins, Tajawal` فيحلّ المتصفّحُ كلَّ حرفٍ من عائلته. RN لا يملك سلسلةَ
 * سقوطٍ، **فالنصُّ يُقسَّم إلى مقاطعَ عربيّةٍ ولاتينيّة** كلٌّ بعائلته
 * ووزنه — عنوانٌ مثل «Breaking Bad — الموسم ٣» يُرسم بخطّين كما في الصفحة.
 * وقبل تحميل الخطوط يُرسم بخطّ النظام بالوزن نفسِه، لا فراغاً.
 */
/* D-1028 (F4) — النتيجةُ محفوظةٌ بالنصّ: الدالّةُ تمرّ بتعبيرٍ نمطيٍّ على **كلِّ حرف** في **كلِّ رسمةٍ**
   لكلِّ `Text`، والنصوصُ تتكرّر (عناوينُ الصفوف، أسماءُ الأعمال). سقفٌ ٥٠٠ ثمّ يُفرَّغ — أبسطُ من LRU
   ويكفي: ما على الشاشة يعود إليها في رسمةٍ واحدة. والمصفوفةُ تُقرأ ولا تُعدَّل. */
const RUNS_CACHE = new Map<string, { s: string; ar: boolean }[]>();
const RUNS_MAX = 500;
function runsOf(text: string): { s: string; ar: boolean }[] {
  const hit = RUNS_CACHE.get(text);
  if (hit) return hit;
  const out = splitRuns(text);
  if (RUNS_CACHE.size >= RUNS_MAX) RUNS_CACHE.clear();
  RUNS_CACHE.set(text, out);
  return out;
}

function splitRuns(text: string): { s: string; ar: boolean }[] {
  const out: { s: string; ar: boolean }[] = [];
  let cur = "";
  let curAr: boolean | null = null;
  for (const ch of text) {
    /* المسافاتُ وعلاماتُ الترقيم المشتركة تتبع المقطعَ الجاري فلا تُقطّعه */
    const ar: boolean | null = ARABIC_RE.test(ch) ? true : /[A-Za-z0-9]/.test(ch) ? false : curAr;
    if (curAr === null || ar === null || ar === curAr) {
      cur += ch;
      if (curAr === null && ar !== null) curAr = ar;
    } else {
      out.push({ s: cur, ar: curAr });
      cur = ch;
      curAr = ar;
    }
  }
  if (cur) out.push({ s: cur, ar: curAr ?? isRtl(deviceLocale()) });
  return out;
}

/** أوّلُ حرفٍ قويّ: `true` عربيّ · `false` لاتينيّ · `null` لا حروف (أرقامٌ · رموز · فارغ) */
export function firstStrongRtl(text: string): boolean | null {
  for (const ch of text) {
    if (ARABIC_RE.test(ch) && !/[\u0660-\u0669\u06F0-\u06F9\u060C\u061B\u061F\u066A-\u066D]/.test(ch)) return true;
    if (/[A-Za-z\u00C0-\u024F]/.test(ch)) return false;
  }
  return null;
}

/**
 * 🆕 T-RTL (أحمد ١١ ديسمبر: «تعديل الكتابة من اليمين لليسار للغة العربية» — مراجعةٌ تبدأ بـ«true story,» ثمّ عربيّةٌ كلُّها كانت
 * تُكتب من اليسار، وخانةُ الردّ بكلمة «Dexter» كذلك): **جهةُ كلام الناس من غالب كلماته لا من أوّل حرف**. عددُ الكلمات العربيّة مقابل
 * اللاتينيّة، والتعادلُ للعربيّة (التطبيقُ عربيُّ الأصل). الأسماءُ تبقى على أوّل حرفٍ قويّ (`firstStrongRtl` — T627) لأنّ الاسمَ
 * كلمةٌ أو كلمتان وجهتُه قرارٌ معتمدٌ مستقلّ. `null` = لا حروف ⇒ يتبع المستدعي جهةَ الواجهة.
 */
export function contentIsRtl(text: string): boolean | null {
  /* بالكلمات لا بالحروف: «Dexter رائع» كلمةٌ لكلٍّ فالتعادلُ للعربيّة — بالحروف كانت ستة لاتينيّةٍ تغلب أربعةً عربيّة */
  let ar = 0;
  let la = 0;
  for (const word of text.split(/\s+/)) {
    const rtl = firstStrongRtl(word);
    if (rtl === true) ar++;
    else if (rtl === false) la++;
  }
  if (ar === 0 && la === 0) return null;
  return ar >= la;
}

export function Text({
  muted,
  size = 15,
  weight = "400",
  color,
  content,
  autoDir,
  chat,
  children: rawChildren,
  style: rawStyle,
  fixed,
  ...rest
}: TextProps & {
  muted?: boolean;
  size?: number;
  weight?: Weight;
  color?: string;
  /** 🆕 D-1105 — كلامُ الناس (مراجعة · ردّ · منشور): يتبع «خطَّ المحتوى» لا «خطَّ الواجهة» */
  content?: boolean;
  /** 🆕 D-1434 — نصُّ الرسائل: يتبع الأكبرَ من «خطّ الواجهة» و«خطّ المحتوى» — أيُّ تكبيرٍ يعمله العضوُ يظهر في المحادثة */
  chat?: boolean;
  /** 🆕 D-1234 — النصُّ يبدأ من جهة لغته هو (`dir="auto"` الويب). `content` يتضمّنه؛ يُكتب وحدَه لكلام الناس الذي لا يتبع «خطَّ المحتوى» (النبذة) */
  autoDir?: boolean;
  /** 🆕 T778 — لا يمرّ بسلّم الآيباد: مقاسٌ اعتُمد للآيباد نفسِه بيده (عنوانُ رأس الغرفة ٢٣ · اسمُ الملفّ ٢٦) */
  fixed?: boolean;
}) {
  const { tokens, fontsReady } = useApp();
  /* 🆕 D-1105 — حجمُ الخطّ: المقاسُ وارتفاعُ السطر يُضربان معاً (سطرٌ ثابتٌ تحت خطٍّ أكبر يقصّ الحروف)،
     وما كُتب في `style` مباشرةً يُضرب كذلك — فلا نصَّ ينجو من الإعداد لأنّه كُتب بطريقةٍ أخرى */
  const kOwn = useFontScale(content);
  const kContent = useFontScale(true);
  const k = chat ? Math.max(kOwn, kContent) : kOwn;
  /* 🆕 D-1484 — **كلامُ الناس أكبرُ بدرجة** (أحمد ٢٠ أكتوبر: «كبّر الخط درجة واحدة في المحتوى… في الكل»): مراجعةٌ ومنشورٌ
     وردٌّ ورسالة — كلُّ ما يحمل `content` أو `chat` — يزيد نقطةً قبل ضربه بالمعامل، والسطرُ نقطتين كي لا يضيق تحت الحرف.
     هنا لا في كلِّ شاشة: عشرُ شاشاتٍ تكتب `size={14} content` ولا تُعدَّل واحدةً واحدة (وتُنسى الحادية عشرة) */
  const step = content || chat ? 1 : 0;
  /* 🆕 T778 — **سلّمُ الآيباد** (`layout.ts`): المقاسُ يُستبدل بمقاسه على الآيباد ثمّ يُضرب بإعداد الخطّ كما كان، والسطرُ بالنسبة نفسِها.
     كلامُ الناس له سلّمُه (درجتُه داخلةٌ فيه)، فلا تُزاد `step` فوقه */
  const tab = useTabletUI() && !fixed;
  const people = content || chat;
  const px = (n: number) => (tab ? (people ? tabletContentSize(n) : tabletUiSize(n)) : n + step);
  let style = rawStyle;
  if ((k !== 1 || step || tab) && rawStyle) {
    const flat = StyleSheet.flatten(rawStyle);
    if (flat && (flat.fontSize || flat.lineHeight)) {
      const scaled: { fontSize?: number; lineHeight?: number } = {};
      const from = flat.fontSize ?? size;
      if (flat.fontSize) scaled.fontSize = px(flat.fontSize) * k;
      if (flat.lineHeight) scaled.lineHeight = (flat.lineHeight + step * 2) * (tab ? px(from) / (from + step) : 1) * k;
      style = [rawStyle, scaled];
    }
  }
  const base = {
    color: color ?? (muted ? tokens.muted : tokens.fg),
    fontSize: px(size) * k,
    fontWeight: weight,
    textAlign: "left" as "left" | "right",
    writingDirection: undefined as "rtl" | "ltr" | undefined,
  };
  /* 🆕 D-1234 — **كلامُ الناس يبدأ من جهة لغته لا من جهة الواجهة** (أحمد، ٣ أكتوبر: «العربية تبدأ من اليمين،
     الإنجليزي من اليسار» — مراجعةٌ عربيّةٌ في واجهةٍ إنجليزيّة كان سطرُها الأخير يقف يساراً). الجهةُ من **أوّل
     حرفٍ قويّ** (عربيّ أو لاتينيّ؛ الأرقامُ والرموزُ لا تقرّر — قاعدةُ `dir="auto"`)، ونصٌّ بلا حروفٍ يبقى على الواجهة.
     ⚠️ `"left"` في RN هي **بدايةُ اتجاه الواجهة** و`"right"` نهايتُه (تُقلبان في RTL)، فالمكتوبُ «عكسُ الواجهة أم لا»
     لا «يمين أم يسار». و`style` الصريح (توسيط) ما زال يغلب لأنّه يأتي بعد `base`. */
  let children = rawChildren;
  if ((content || autoDir || chat) && typeof children === "string") {
    /* T-RTL — كلامُ الناس بغالب كلماته، والأسماءُ (`autoDir` وحده) بأوّل حرفٍ قويّ كما كانت */
    const rtl = content || chat ? contentIsRtl(children) : firstStrongRtl(children);
    if (rtl !== null) {
      base.textAlign = rtl === I18nManager.isRTL ? "left" : "right";
      base.writingDirection = rtl ? "rtl" : "ltr";
      /* T-RTL — أندرويد لا يقرأ `writingDirection` ويبني الفقرةَ من أوّل حرفٍ قويّ: «true story, و المفجع…» كانت تُصفّ يميناً وتُبنى
         من اليسار. علامةُ RLM غيرُ مرئيّةٍ في العرض وحده (لا في قيمة خانة) تجعل أوّلَ حرفٍ قويٍّ عربيّاً كما قرّر غالبُ الكلمات */
      if (rtl && Platform.OS === "android" && firstStrongRtl(children) === false) children = `\u200F${children}`;
    }
  }
  if (!fontsReady || typeof children !== "string") {
    return <RNText maxFontSizeMultiplier={SYSTEM_FONT_CAP} {...rest} style={[base, style]}>{children}</RNText>;
  }
  const runs = runsOf(children);
  const family = (ar: boolean) => ({ fontFamily: familyOf(ar, weight), fontWeight: undefined });
  /* 🆕 D-1498 — **العربيُّ ينزل إلى وسط سطره على الآيفون** (لقطةُ أحمد ٢١ أكتوبر: «النص ماهو متوسط الأيقونة طالع فوق سطر
     الأيقونة بشوي»). مقاييسُ Tajawal (من ملفّه: صعود ٦٤٣ · هبوط ٣٥٧ · فجوة ٢٠٠ من ١٠٠٠) تجعل صندوقَ السطر أطولَ من جسم الحرف
     في أسفله، فتتوسّط الأيقونةُ الصندوقَ ويقع الحرفُ فوق وسطه — قيس في اللقطة نحو ٠٫١٢–٠٫١٨ من مقاس الخطّ. الحرفُ ينزل والمساحةُ
     التي يأخذها النصُّ لا تتغيّر (`arabicNudge` — D-1499). أندرويد يحسب السطرَ بمقاييس أخرى ولم يُقَس — لا يُمسّ */
  const nudge = Platform.OS === "ios" && runs.length > 0 && runs[0].ar ? arabicNudge([base, style]) : null;
  /* 🆕 T482 — **اللاتينيُّ على خطِّ أيقونته في أندرويد، في كلِّ نصّ** (أحمد ٢٠ نوفمبر بلقطة خالد: «علامة To watch مهي على نفس الخط…
     نفس الشيء فالباقين»). كان العلاجُ في عناوين الأقسام وحدَها (T332) وفي القائمة الجانبيّة بإزاحةٍ مقيسة (D-1507)، فبقي صفُّ الأرقام
     و«All» أعلى من أيقوناتها بـ٣٫٥–٤٫٥ بكسل — والحسابُ من ملفّ الخطّ يتنبّأ بـ٣٫٧٥ لـ«All». العلاجُ هنا مرّةً للجميع (`latinPadFit`) */
  const latinFit = Platform.OS === "android" && runs.length > 0 && runs.every((r) => !r.ar) ? latinPadFit([base, style], weight) : null;
  /* 🔴 D-981 — **النصُّ الفارغ بلا مقاطع**: `runs[0].ar` على `""` كان يُسقط الشجرةَ كلَّها
     (أوّلُ `AppCrash` في السجلّ، D-974: «Cannot read property 'ar' of undefined» في
     `TitleScreen` — الشاشةُ السوداء عند فتح فيلم بلا شعارٍ أو وصف). الفارغُ يُرسم فارغاً. */
  if (runs.length === 0) {
    return <RNText maxFontSizeMultiplier={SYSTEM_FONT_CAP} {...rest} style={[base, style]}>{children}</RNText>;
  }
  if (runs.length === 1) {
    return <RNText maxFontSizeMultiplier={SYSTEM_FONT_CAP} {...rest} style={[base, family(runs[0].ar), style, nudge, latinFit]}>{children}</RNText>;
  }
  return (
    <RNText maxFontSizeMultiplier={SYSTEM_FONT_CAP} {...rest} style={[base, family(runs[0].ar), style, nudge, latinFit]}>
      {runs.map((r, i) => (
        <RNText key={i} style={family(r.ar)}>{r.s}</RNText>
      ))}
    </RNText>
  );
}

/**
 * D-1498 — العربيُّ ينزل إلى وسط سطره (انظر رأسَ `Text`). 🔴 D-1499 — **ومعه سقفٌ لنقاطه** (لقطةُ أحمد ٢١ أكتوبر: «كلمة للمشاهدة
 * حرف ش ناقصه نقطه»): نقاطُ «ش» في Tajawal ٧٠٠ تعلو إلى ٧٩٩ (و٨٣٠ في ٨٠٠) وصعودُ الخطّ ٦٤٣ — الآيفون يقصّ النصَّ عند حدّ صندوقه
 * فتسقط النقطةُ العليا. `translateY` (الإصدارُ الأوّل) يحرّك الصندوقَ وقصَّه معاً فلا يحلّ القصّ — فصار **حشوةً عليا** تفتح
 * للنقاط مكاناً داخل الصندوق، **وهامشين سالبين** يُبقيان المساحةَ التي يأخذها النصُّ من حوله كما كانت حرفاً:
 * حشوةٌ ٠٫٢ · هامشٌ أعلى −٠٫٠٨ · هامشٌ أسفل −٠٫١٢ ⇒ الحرفُ ينزل ٠٫١٢ والمساحةُ الخارجيّةُ لا تتغيّر.
 * تُضاف إلى ما كتبه المستدعي (لا تمحوه)، ولا تُطبَّق على نصٍّ بارتفاعٍ صريح أو هوامشَ نسبيّة.
 */
const AR_HEAD = 0.2;
const AR_TOP = 0.08;
const AR_DOWN = 0.12;
function arabicNudge(style: StyleProp<TextStyle>): TextStyle | null {
  const f = StyleSheet.flatten(style) as TextStyle | undefined;
  const fs = f?.fontSize;
  if (!fs || f?.height != null) return null;
  const num = (...v: unknown[]): number | null => {
    for (const x of v) {
      if (x == null) continue;
      return typeof x === "number" ? x : null;
    }
    return 0;
  };
  const pt = num(f?.paddingTop, f?.paddingVertical, f?.padding);
  const mt = num(f?.marginTop, f?.marginVertical, f?.margin);
  const mb = num(f?.marginBottom, f?.marginVertical, f?.margin);
  if (pt === null || mt === null || mb === null) return null;
  const r = (x: number) => Math.round(x * 10) / 10;
  return { paddingTop: r(pt + fs * AR_HEAD), marginTop: r(mt - fs * AR_TOP), marginBottom: r(mb - fs * AR_DOWN) };
}

/**
 * 🆕 T482 — **حشوةُ أندرويد للاتينيّ متناظرةً** (انظر رأسَ `Text`). أندرويد يحشو صندوقَ النصّ بحدودِ رسمِ الخطّ (`includeFontPadding`):
 * فوقَه حتى أعلى نقطةٍ في Poppins وتحتَه حتى أدناها، وهي غيرُ متناظرة (من ملفّه، لكلِّ ١٠٠٠: ٤٠٠ ⇐ ١٠٦٥ فوق · ٥٧٢ تحت مقابلَ
 * صعودٍ ١٠٥٠ وهبوطٍ ٣٥٠) — فيقع وسطُ الحروف فوق وسط الصندوق بنحو ٠٫١ من مقاس الخطّ، وتتوسّط الأيقونةُ الصندوقَ لا الحروف.
 * بلا الحشوة يقع وسطُ الحروف الكبيرة (٣٥٠) على وسط الصندوق تماماً؛ **ونردّ الحشوةَ نفسَها نصفين متساويين** فلا يتغيّر ارتفاعُ أيّ صندوق
 * ولا أيُّ مسافةٍ في التطبيق — الحرفُ وحدَه ينزل إلى الوسط.
 * لا تُطبَّق على: نصٍّ بارتفاعِ سطرٍ صريح (أندرويد يوزّع السطرَ على الصعود والهبوط فيتوسّط أصلاً) · نصٍّ بارتفاعٍ صريح · نصٍّ كتب مستدعيه
 * `includeFontPadding` بنفسه (عناوينُ الأقسام — T332 — تبقى كما اعتُمدت) · حشوةٍ نسبيّة. والعربيُّ لا يُمسّ (نقاطُ Tajawal تعلو صعودَه — D-1499).
 */
const LATIN_PAD: Record<"400" | "500" | "600" | "700", number> = {
  /* (أعلى نقطة − ١٠٥٠ + أدنى نقطة − ٣٥٠) ÷ ٢ ÷ ١٠٠٠ — من `head` في ملفّات Poppins التي يحملها التطبيق */
  "400": 0.1185,
  "500": 0.1295,
  "600": 0.142,
  "700": 0.157,
};
function latinPadFit(style: StyleProp<TextStyle>, weight: Weight): TextStyle | null {
  const f = StyleSheet.flatten(style) as TextStyle | undefined;
  const fs = f?.fontSize;
  if (!fs || f?.lineHeight != null || f?.height != null || f?.includeFontPadding != null) return null;
  const num = (...v: unknown[]): number | null => {
    for (const x of v) {
      if (x == null) continue;
      return typeof x === "number" ? x : null;
    }
    return 0;
  };
  const pt = num(f?.paddingTop, f?.paddingVertical, f?.padding);
  const pb = num(f?.paddingBottom, f?.paddingVertical, f?.padding);
  if (pt === null || pb === null) return null;
  /* ٨٠٠ يسقط إلى ٧٠٠ في `familyOf` — فحشوتُه حشوةُ ٧٠٠. وأندرويد يضرب المقاسَ في خطّ النظام (حتى السقف) ولا يضرب الحشوة،
     فتُضرب هنا بالمعامل نفسِه كي يبقى الصندوقُ بارتفاعه حرفاً (`PlanWordmark` يفعل مثله) */
  const pad = fs * Math.min(PixelRatio.getFontScale(), SYSTEM_FONT_CAP) * LATIN_PAD[weight === "800" ? "700" : weight];
  return { includeFontPadding: false, paddingTop: pt + pad, paddingBottom: pb + pad };
}

/**
 * 🆕 T-RTL — **خانةُ الكتابة تأخذ جهةَ ما يُكتب فيها**، مرّةً واحدةً هنا لا في كلّ شاشة (كانت كلُّ شاشةٍ تكتب `"left"` أو
 * `isRTL ? "right" : "left"` بنفسها، فخانةُ الردّ تكتب العربيّةَ من اليسار). الفارغةُ على جهة الواجهة، والمكتوبةُ بغالب كلماتها
 * (`contentIsRtl`). ⚠️ محاذاةُ الخانة **فيزيائيّة** (كما في «بوست جديد» D-1448): `"right"` يمينٌ حقيقيّ. لا تُمسّ خانةٌ اختار
 * مستدعيها جهتَها صراحةً (`writingDirection`) أو وسّطها، ولا خانةُ بريدٍ أو رابطٍ أو كلمةِ مرور. تُصدَّر لخانة الرسائل التي
 * تكبّر خطَّها على الآيباد بنفسها (`chatDock`) فلا تمرّ بالسلّم مرّتين.
 */
export function inputDir(props: React.ComponentPropsWithRef<typeof RNTextInput>, flat?: TextStyle): TextStyle | null {
  const f = flat ?? ((StyleSheet.flatten(props.style) ?? {}) as TextStyle);
  const kb = props.keyboardType;
  if (f.writingDirection !== undefined || f.textAlign === "center" || props.secureTextEntry || kb === "email-address" || kb === "url") return null;
  const val = typeof props.value === "string" ? props.value : typeof props.defaultValue === "string" ? props.defaultValue : "";
  const rtl = (val ? contentIsRtl(val) : null) ?? I18nManager.isRTL;
  return { textAlign: rtl ? "right" : "left", writingDirection: rtl ? "rtl" : "ltr" };
}

/**
 * 🆕 T778 — **خانةُ الكتابة الواحدة** (مراجعةُ أحجام الآيباد): `TextInput` نفسُه، ومقاسُ خطّه وسطرُه على الآيباد بسلّم الخطّ
 * (١٥⇐١٧ · ١٧⇐٢٠) — كانت الخانةُ بمقاس الجوال والنصُّ حولها أكبر. الجوالُ كما هو حرفاً: الخصائصُ تمرّ كما كُتبت، والمرجعُ (`ref`)
 * خاصيّةٌ في React 19 فيصل الحقلَ نفسَه. بلا مقاسٍ مكتوب يأخذ ١٤ النظام ⇐ ١٦.
 */
export function TextInput(props: React.ComponentPropsWithRef<typeof RNTextInput>) {
  const tab = useTabletUI();
  const flat = (StyleSheet.flatten(props.style) ?? {}) as TextStyle;
  const dir = inputDir(props, flat);
  if (!tab) return dir ? <RNTextInput {...props} style={[props.style, dir]} /> : <RNTextInput {...props} />;
  const from = typeof flat.fontSize === "number" ? flat.fontSize : 14;
  const to = tabletUiSize(from);
  const scaled: TextStyle = typeof flat.lineHeight === "number" ? { fontSize: to, lineHeight: Math.round((flat.lineHeight * to) / from) } : { fontSize: to };
  return <RNTextInput {...props} style={[props.style, scaled, dir]} />;
}

/**
 * Phase 11-I — `size:"sm"` هو `buttonClass({size:"sm"})` في الويب (٣٢ ارتفاعاً · نصٌّ ١٢): زرُّ
 * «سحب»/«رفع الحظر» في صفوف الناس. **مقاسٌ في المصنع نفسِه لا زرٌّ ثانٍ** (القاعدة ٣).
 */
export function Button({
  label,
  variant = "primary",
  size = "md",
  busy,
  style,
  ...rest
}: PressableProps & { label: string; variant?: "primary" | "ghost" | "danger"; size?: "md" | "sm"; busy?: boolean }) {
  const { tokens } = useApp();
  const k = useFontScale(); /* D-1105 — نصُّ الزرّ نصُّ واجهة؛ ارتفاعُه أدنى لا ثابت فيتّسع */
  const sm = size === "sm";
  /* 🆕 T778 — الزرُّ على الآيباد بسلّم الخطّ نفسِه، والصغيرُ ٤٠ ارتفاعاً لا ٣٢ (أدنى ما يُلمس مرتاحاً على شاشةٍ أكبر) */
  const tab = useTabletUI();
  const bg =
    variant === "primary" ? tokens.accent : variant === "danger" ? tokens.error : "transparent";
  const fg = variant === "primary" ? tokens.onAccent : variant === "danger" ? "#fff" : tokens.fg;
  return (
    <Pressable
      {...rest}
      disabled={busy || rest.disabled}
      style={({ pressed }) => [
        styles.button,
        sm ? { minHeight: tab ? 40 : 32, paddingVertical: 0, paddingHorizontal: space.md } : null,
        {
          backgroundColor: bg,
          borderColor: variant === "ghost" ? tokens.border : bg,
          /* D-1324 — المعطَّلُ يبهت كالويب (`disabled:opacity-60`): كان يبدو فعّالاً فيُضغط ولا يحدث شيء */
          opacity: rest.disabled && !busy ? 0.6 : pressed || busy ? 0.7 : 1,
        },
        /* 🆕 T708 — لمسةُ «صمّم لونك» على الفعل الأوّل وحدَه (كـ`.bg-accent` في الويب): هالةُ لونه أو بريقٌ فوقه */
        variant === "primary" && (tokens.glow || tokens.sheen) ? { boxShadow: tokens.glow, experimental_backgroundImage: tokens.sheen } : null,
        typeof style === "function" ? undefined : style,
      ]}
    >
      {busy ? <ActivityIndicator color={fg} /> : <RNText maxFontSizeMultiplier={SYSTEM_FONT_CAP} style={{ color: fg, fontWeight: "600", fontSize: (tab ? tabletUiSize(sm ? 12 : 15) : sm ? 12 : 15) * k }}>{label}</RNText>}
    </Pressable>
  );
}

/**
 * 🆕 D-1460 — **سهمُ الرجوع الواحد** (كان مرسوماً بيده في تسع شاشات، فخرج «^» في الحساب كما خرج في صفحة العمل — D-1458).
 * حدّان منطقيّان (بدايةٌ + أعلى) يُقلبان مع اللغة، **والدورانُ يتبع الاتّجاه معهما**: ‎-45° في LTR تعطي «<»، وفي RTL
 * يصير حدُّ البداية الأيمن فتعطي ‎-45° «^» — لذا +45° ⇒ «>». السهمُ يشير دائماً إلى حيث يعود الرجوع.
 */
export function BackChevron({ color }: { color: string }) {
  return <View style={{ width: 11, height: 11, borderStartWidth: 2, borderTopWidth: 2, borderColor: color, transform: [{ rotate: I18nManager.isRTL ? "45deg" : "-45deg" }], marginStart: 4 }} />;
}

/**
 * 🆕 D-1624 — **الشريطُ العلويُّ الواحد وزرُّ الرجوع الواحد** (أحمد ٢ نوفمبر بلقطتَي Fargo وCode Geass: «كل مكان فيه سهم الرجوع
 * يكون فوق في المنطقة السوداء — ماينفع كل صفحة سهم الرجوع يكون في مكان مختلف» — «١أ · ٢أ · ٣أ · ٤أ»). كان السهمُ على صورة
 * العمل في صفحته، وفي شريطٍ بارتفاع ٥٢ أو ٥٦ أو ٦٤ في غيرها، بحاشيةٍ ٨ أو ١٦، ومرسوماً مرّةً بـ`BackChevron` ومرّةً بأيقونةٍ مُدارة.
 * الآن: شريطٌ بارتفاع `TOP_BAR_H` تحت حافّة الأمان، الرجوعُ مربّعُ ٤٠ على بُعد `TOP_BAR_INSET` من البداية، والاسمُ في الوسط
 * («١أ»). الشاشاتُ التي رأسُها أغنى من اسم (المحادثة · الرسائل) تضع `BackButton` في المكان نفسِه وترسم ما بعده كما كانت.
 */
export const TOP_BAR_H = 56;
export const TOP_BAR_INSET = 8;

export function BackButton({ onPress, onLongPress, label, color }: { onPress: () => void; onLongPress?: () => void; label: string; color?: string }) {
  const { tokens } = useApp();
  return (
    <Pressable onPress={onPress} onLongPress={onLongPress} hitSlop={8} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => ({ width: 40, height: 40, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.7 : 1 })}>
      <BackChevron color={color ?? tokens.fg} />
    </Pressable>
  );
}

/**
 * الشريط: `title` نصٌّ يتوسّط (أو عقدةٌ تُرسم كما هي)، `end` ما في الطرف الآخر (شعار · مشاركة · ⋯ · تنقّلُ المدّة).
 * الاسمُ يتوسّط بحاشيتين متساويتين بقدر أعرض الطرفين؛ فإن ضاق الوسطُ عن ١٢٠ (تقويمٌ بشهره وسهميه) يبدأ بعد السهم ولا يُخنق.
 */
export function TopBar({
  title,
  onBack,
  onBackLong,
  backLabel,
  end,
  bordered,
  color,
}: {
  title?: React.ReactNode;
  onBack?: () => void;
  onBackLong?: () => void;
  backLabel?: string;
  end?: React.ReactNode;
  bordered?: boolean;
  color?: string;
}) {
  const { tokens } = useApp();
  const { width } = useWindowDimensions();
  const [endW, setEndW] = React.useState(0);
  const lead = TOP_BAR_INSET + 40 + 8;
  const side = Math.max(lead, endW ? endW + TOP_BAR_INSET + 8 : lead);
  const centered = width - side * 2 >= 120;
  return (
    <View style={{ height: TOP_BAR_H, justifyContent: "center", paddingStart: centered ? side : lead, paddingEnd: side, ...(bordered ? { borderBottomWidth: 1, borderBottomColor: tokens.border } : {}) }}>
      {typeof title === "string" ? (
        <Text size={15} weight="700" numberOfLines={1} color={color} style={{ textAlign: centered ? "center" : undefined }}>
          {title}
        </Text>
      ) : title ? (
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: centered ? "center" : "flex-start", gap: 8, minWidth: 0 }}>{title}</View>
      ) : null}
      {onBack ? (
        <View style={{ position: "absolute", start: TOP_BAR_INSET, top: 0, bottom: 0, justifyContent: "center" }}>
          <BackButton onPress={onBack} onLongPress={onBackLong} label={backLabel ?? ""} color={color} />
        </View>
      ) : null}
      {end ? (
        <View onLayout={(e) => setEndW(Math.round(e.nativeEvent.layout.width))} style={{ position: "absolute", end: TOP_BAR_INSET, top: 0, bottom: 0, flexDirection: "row", alignItems: "center" }}>
          {end}
        </View>
      ) : null}
    </View>
  );
}

export function Loading() {
  const { tokens } = useApp();
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
      <ActivityIndicator color={tokens.accent} />
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 44,
  },
});

/* 🗑️ D-944: `Poster` · `Card` · `Rail` · `PosterTile` حُذفت — كانت وحداتِ الشاشات
   الأصليّة التسع (D-919) التي أُلغيت بـD-922، وبقيت بلا قارئٍ منذ ٥ سبتمبر (دَينُ
   `05` رقم ٢١/٢٩). بطاقةُ المكتبة الأصليّة لها `library/PosterCard.tsx` بقيم الويب. */

/** مضيفُ الرسائل الواحد في التطبيق (انتقل من `LibraryScreen` إلى هنا في D-958 — «اكتشف» تحتاجه، ومضيفٌ ثانٍ خطأ) — نسخةُ `ToastHost` (الويب) بنغمة الخطأ: كبسولةٌ `rounded-full border bg-elevated ps-4 py-2.5 text-sm` بحدٍّ ونصٍّ بلون `--error`، على ارتفاع `5.5rem + safe-area` */
/**
 * 🆕 D-1047 (F5) — `action` اختياريّ: **«تراجع» داخل الإشعار الواحد** لا إشعارٌ ثانٍ (مضيفُ الإشعار واحد). بلا فعلٍ
 * يبقى كما كان حرفاً ولا يلتقط لمساً؛ وبفعلٍ تصير حبّتُه وحدَها قابلةً للضغط (`box-none` حولها).
 */
/**
 * 🆕 D-1323 — **`tone` كنغمات `ToastHost` (الويب) الثلاث** (مراجعةُ «التخصيص» ٨ أكتوبر: «حُفظت التغييرات» كانت تُرسم
 * بلون الخطأ). الإشعارُ نُقل إلى التطبيق بنغمة الخطأ وحدَها فلبستها رسائلُ النجاح. **الافتراضيُّ يبقى `error`** —
 * فكلُّ منادٍ قائمٍ يرسم كما كان حرفاً، والنجاحُ يُعلَن صراحةً حيث يُعرف (`success` · `info`).
 */
export type ToastTone = "error" | "success" | "info";
/** إشعارُ شاشةٍ تحمله في حالتها (ملفّ الشخص · الفنّان · البحث · صفحة العمل) — `useReducer(toastReducer, null)`:
 *  نصٌّ وحدَه خطأ (كما كان)، و`{ text, tone }` لما يُعلن نغمتَه، و`null` يمحو. `dispatch` ثابتُ الهويّة فلا يدخل قوائمَ الاعتماد. */
export type ToastNote = { text: string; tone: ToastTone };
export function toastReducer(_: ToastNote | null, next: string | ToastNote | null): ToastNote | null {
  return next == null ? null : typeof next === "string" ? { text: next, tone: "error" } : next;
}
/**
 * 🆕 T754 (مراجعة) — **سطحُ الكبسولة الواحد** لإشعار `Toast` ولشريط «لا اتصال» (`OfflineBar`): لونُ الأرضيّة والحدُّ والزاويةُ والظلُّ
 * من مكانٍ واحد، فلا يولد للإشعار شكلٌ ثانٍ. بلا `elevation`: على أندرويد ترفع الارتفاعُ الكبسولةَ فوق ما يُرسم بعدها (الدُّرج،
 * غطاءُ الإقلاع) — `Toast` يضيفها لنفسه كما كان.
 */
export function pillSurface(tokens: { elevated: string }, edge: string) {
  return {
    borderRadius: radius.pill,
    backgroundColor: tokens.elevated,
    borderWidth: 1,
    borderColor: edge,
    shadowColor: "#000",
    shadowOpacity: 0.45,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
  } as const;
}
export function Toast({ text, bottom, action, tone = "error" }: { text: string; bottom: number; action?: { label: string; onPress: () => void }; tone?: ToastTone }) {
  const { tokens } = useApp();
  const ink = tone === "success" ? tokens.success : tone === "info" ? tokens.fg : tokens.error;
  const edge = tone === "info" ? tokens.border : ink + "66";
  return (
    <View pointerEvents={action ? "box-none" : "none"} style={{ position: "absolute", left: 16, right: 16, bottom: bottom + 72, alignItems: "center" }}>
      <View
        style={{
          maxWidth: 448,
          paddingStart: 16,
          paddingEnd: 16,
          paddingVertical: 10,
          ...pillSurface(tokens, edge),
          elevation: 12,
        }}
      >
        {action ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
            <Text size={14} color={ink} numberOfLines={1} style={{ flexShrink: 1 }}>{text}</Text>
            <Pressable onPress={action.onPress} hitSlop={10} accessibilityRole="button">
              <Text size={14} weight="700" color={tokens.accent}>{action.label}</Text>
            </Pressable>
          </View>
        ) : (
          <Text size={14} color={ink}>{text}</Text>
        )}
      </View>
    </View>
  );
}
