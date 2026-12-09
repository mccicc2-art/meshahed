/* eslint-disable @next/next/no-img-element, jsx-a11y/alt-text -- صورةٌ يرسمها satori على الخادم: لا `next/image` ولا قارئَ شاشة */
import "server-only";

import { hasArabic, shapedText } from "@/lib/reviewCard";
import { shareFooter, type FooterInk } from "@/lib/shareFooter";
import { DEFAULT_THEME, themeById, themeScheme } from "@/core/themes";
import type { Locale } from "@/core/i18n";

/**
 * ====== 🆕 «حصاد 2026» — بطاقةُ القصّة (أحمد ٢٦ نوفمبر، استوديو المشاركة «ق٧أ» و«ص٦»: البطاقةُ أوّلَ ديسمبر والقصّةُ بعدها بأسبوع) ======
 *
 * **١٠٨٠×١٩٢٠** (قصصُ إنستغرام وسناب وحالةُ واتساب). **منطقةُ الأمان مرسومةٌ في التصميم**: لا نصَّ ولا شعارَ في أعلى ٢٥٠ (اسمُ
 * الحساب وشريطُ التقدّم في إنستغرام) ولا في أسفل ٣٤٠ (خانةُ الردّ) — فالرأسُ يبدأ عند ٢٦٠ والذيلُ ينتهي قبل ١٥٧٠.
 *
 * **ترتيبُها قاعدةُ بطاقات المشاركة**: الجملةُ عن صاحبها أوّلاً («محقّق الجرائم»)، ثمّ ملصقاتُ سنته، ثمّ ثلاثةُ أرقامٍ تسندها، ثمّ
 * رابطُه الشخصيّ وعلامةُ لوبز. **لا خانةَ صفر**: رقمٌ صفرٌ يسقط ولا يُرسم «0 أفلام»، والشبكةُ ثمانيةٌ أو أربعةٌ أو ما وُجد في صفٍّ
 * واحد — لا ملصقَ فارغ.
 *
 * 🔑 **كلُّ النصوص مساراتٌ مُشكَّلة** (`shapedText` بخطّي التطبيق Tajawal وPoppins): `satori` يقيس العربيّةَ حروفاً منفصلة فيخطئ
 * العرضَ والترتيب (درسُ بطاقة المراجعة T530)، فلا نصَّ خامَّ في الصورة كلِّها.
 */
export const YEAR_CARD = { width: 1080, height: 1920 };
const W = YEAR_CARD.width;
const SIDE = 72;
const INNER = W - SIDE * 2;
const Y = "#FFD400";
const FG = "#F7F7F7";
const MUTED = "#A0A0A0";
const GAP = 16;

/**
 * 🆕 T845 — **ألوانُ البطاقة من ثيم صاحبها** (أحمد ٨ ديسمبر «تطلع بألوان ثيمك» ثمّ «١أ»: الثيمُ كلُّه لا لونُ التمييز وحده) —
 * الخلفيّةُ والنصُّ والخافتُ ولونُ التمييز من `core/themes.ts` نفسِه الذي يرسم التطبيق، فمن اختار النهاريَّ تخرج بطاقتُه فاتحة.
 * `DARK_INK` هو ما كانت عليه البطاقةُ قبلها — وصورُ صفحات القصّة (`yearPages`) باقيةٌ عليه لأنّ أجسامَها داكنةٌ مرسومةٌ بيدها.
 */
export type CardInk = FooterInk & { bg: string; muted: string; tile: string; edge: string; glow: string };

export const DARK_INK: CardInk = {
  bg: "#050505",
  fg: FG,
  muted: MUTED,
  accent: Y,
  tile: "#181818",
  edge: "rgba(255,255,255,0.10)",
  glow: "rgba(255,212,0,0.16)",
  url: "#8A8A8A",
  iconEdge: "#2A2A2A",
  light: false,
};

/** لونٌ سداسيٌّ بشفافيّة — للضوء خلف الجملة. ما ليس سداسيّاً يُعاد كما هو (لا لونَ يسقط) */
function alpha(hex: string, a: number): string {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const h = m[1].length === 3 ? m[1].replace(/./g, (c) => c + c) : m[1];
  return `rgba(${parseInt(h.slice(0, 2), 16)},${parseInt(h.slice(2, 4), 16)},${parseInt(h.slice(4, 6), 16)},${a})`;
}

/** ثيمُ العضو (`profiles.theme`، والمصنوعُ «صمّم لونك» منه) ⇒ ألوانُ البطاقة. الغائبُ لوبز الافتراضيّ = `DARK_INK` نفسُه */
export function inkOfTheme(themeId: string | null | undefined): CardInk {
  const t = themeById(themeId);
  /* لوبزُ الافتراضيُّ (عمودُ `profiles.theme` يبدأ «loopz»، والمجهولُ يُردّ إليه) يبقى بطاقتَه كما كانت درجةً درجة — لا رماديّاتُ
     الواجهة المسطّحة ولا ذيلٌ يخالف أخواتِه الإحدى عشرة (المراجعةُ المستقلّة) */
  if (!themeId || t === DEFAULT_THEME) return DARK_INK;
  const v = t.vars;
  const light = themeScheme(t) === "light";
  return {
    bg: v.background,
    fg: v.foreground,
    muted: v.muted,
    accent: v.accent,
    tile: v.surface,
    edge: v.border,
    /* لا ضوءَ على الفاتح: تدرّجُ لونٍ داكنٍ على أبيضَ يُرسم حلقاتٍ مرئيّة (مقيسٌ في تصيير النهاريّ) لا ضوءاً */
    glow: alpha(v.accent, light ? 0 : 0.16),
    url: v.muted,
    iconEdge: v.border,
    light,
  };
}


export type YearCardInput = {
  locale: Locale;
  /** 🆕 `null` ⇐ **كلُّ الأوقات** (بطاقةُ قصّة «إحصائياتك» — ت٤ «ج»): البطاقةُ نفسُها بوسمٍ وسطرٍ آخرين، لا بطاقةٌ ثانية */
  year: number | null;
  /** 🆕 T744 — **حصادُ شهر**: اسمُه («نوفمبر») — يبدّل الوسمَ وكلمةَ الذيل («حصاد نوفمبر») والجملةَ («شهري في لوبز») */
  month?: string;
  name: string;
  username: string | null;
  avatar: string | null;
  persona: string;
  /** 🆕 T767 — سطرُ الحكم تحت الصفة في حصاد الشهر («والهيبة في الصدارة»). يغيب في السنة وكلِّ الأوقات */
  sub?: string;
  /** ملصقاتٌ جاهزةٌ (روابطُ بيانات) بترتيب الدقائق — تُقصّ هنا إلى ٨ أو ٤ */
  posters: string[];
  /** الخاناتُ بترتيب القراءة: ساعاتٌ · مسلسلاتٌ · أفلام — ما كان صفراً لا يصل */
  stats: { value: string | null; unit: string }[];
  /** 🆕 T845 — حصادُ الشهر: «في الصدارة» سطراً صغيراً والعنوانُ تحته سطراً مستقلّاً باتّجاه حروفه — جملةٌ واحدةٌ تخلط العربيّةَ
   *  باللاتينيّة كانت تخرج «Theو…» (لقطةُ أحمد ٨ ديسمبر). يحلّ محلَّ `sub` حين يُعطى */
  top?: { label: string; title: string };
  /** 🆕 T845 — ألوانُ الثيم (`inkOfTheme`). الغيابُ = `DARK_INK` */
  ink?: CardInk;
  /** 🆕 T872 — الملصقُ الأوّلُ ملصقُ «في الصدارة» نفسُه (الأوّلُ حقّاً له ملصق) ⇒ يُرسم كبيراً في الوسط وعنوانُه تحته */
  leadPoster?: boolean;
};

/** الرأسُ والذيلُ والضوءُ — 🆕 مشتركةٌ بين البطاقة وصور صفحات القصّة (`yearPages`): إطارٌ واحدٌ لا نسختان */
export type YearFrameInput = Pick<YearCardInput, "locale" | "year" | "month" | "name" | "username" | "avatar">;

export async function yearFrame(c: YearFrameInput, ink: CardInk = DARK_INK) {
  const ar = c.locale !== "en";
  const dir = ar ? "rtl" : "ltr";
  const row = ar ? "row-reverse" : "row";
  const handle = c.username ? `@${c.username}` : "";
  /* كلمةُ الحدث — في الذيل وفي الوسم: «حصاد 2026» · «كلّ الأوقات». 🆕 T744 — حصادُ الشهر (مراجعةُ خبير المحتوى): **الوسمُ مؤرَّخٌ**
     «نوفمبر 2026» (البطاقةُ تُرى بعد شهورٍ خارج سياقها)، **والذيلُ دعوةٌ لمن استلمها** «اصنع حصادك» لا تكرارٌ للوسم */
  const harvest = c.year === null ? null : ar ? `ملخص ${c.year}` : `${c.year} Wrapped`;
  const tag = c.month ? `${c.month} ${c.year ?? ""}`.trim() : (harvest ?? (ar ? "كلّ الأوقات" : "All time"));
  const cta = c.month ? (ar ? "اصنع ملخصك" : "Make yours") : (harvest ?? (ar ? "إحصائياتي" : "My stats"));
  const [footer, nameT, handleT, tagT] = await Promise.all([
    /* 🆕 الذيلُ الواحد (أحمد ٢٧ نوفمبر): لا رابطَ شخصيّ، وكلمةُ الحدث مكانَ «Join now!» */
    shareFooter({
      width: INNER,
      height: 96,
      cta,
      icon: harvest ? "sparkles" : "chart",
      rtl: ar,
      ink,
    }),
    shapedText(c.name, { width: c.month ? 500 : 560, size: 40, lineHeight: 1.2, maxLines: 1, color: ink.fg, dir, face: "app" }),
    /* اتّجاهُ الصفحة لا اتّجاهُ الكلمة: في العربيّة يلتصق المعرّفُ اللاتينيُّ بالصورة من اليمين كالاسم فوقه */
    handle ? shapedText(handle, { width: c.month ? 500 : 560, size: 28, lineHeight: 1.2, maxLines: 1, color: ink.muted, dir, face: "app-regular" }) : null,
    /* 🆕 T845 — ٢٩٠ للشهر: «November 2026» كان يُقصّ «November …». السنةُ وصورُ صفحاتها على مقاسها القديم */
    shapedText(tag, { width: c.month ? 290 : 230, size: 30, lineHeight: 1.2, maxLines: 1, color: ink.muted, dir, face: "app-regular", align: "center" }),
  ]);
  return {
    /* ضوءٌ أصفرُ خافتٌ خلف الجملة — لونُ الهويّة يُقرأ في المصغَّرة */
    glow: (
      <div
        style={{
          position: "absolute",
          top: 260,
          left: 0,
          width: W,
          height: 700,
          display: "flex",
          backgroundImage: `radial-gradient(ellipse 520px 300px at 50% 40%, ${ink.glow}, ${alpha(ink.bg, 0)})`,
        }}
      />
    ),
    /* الرأس: الصورةُ والاسمُ في البداية، والوسمُ في الطرف المقابل */
    header: (
      <div style={{ position: "absolute", top: 262, left: SIDE, width: INNER, display: "flex", flexDirection: row, alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", flexDirection: row, alignItems: "center", gap: 20 }}>
          <div style={{ width: 96, height: 96, borderRadius: 48, border: `4px solid ${ink.accent}`, display: "flex", overflow: "hidden", backgroundColor: ink.tile }}>
            {c.avatar ? <img src={c.avatar} width={88} height={88} style={{ objectFit: "cover" }} /> : null}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 4, alignItems: ar ? "flex-end" : "flex-start" }}>
            {img(nameT)}
            {img(handleT)}
          </div>
        </div>
        {img(tagT)}
      </div>
    ),
    /* الذيل: أيقونةُ لوبز وشعارُه · loopztv.com · كلمةُ الحدث — فوق منطقة الردّ (`shareFooter`) */
    footer: <div style={{ position: "absolute", top: 1470, left: SIDE, width: INNER, display: "flex" }}>{footer}</div>,
  };
}

export const img = (t: { src: string; width: number; height: number } | null, style: Record<string, unknown> = {}) =>
  t ? <img src={t.src} width={t.width} height={t.height} style={{ display: "flex", ...style }} /> : null;

export const YEAR_FRAME = { W, SIDE, INNER, Y, FG, MUTED };

export async function yearCardElement(c: YearCardInput) {
  const ar = c.locale !== "en";
  const dir = ar ? "rtl" : "ltr";
  const row = ar ? "row-reverse" : "row";
  const ink = c.ink ?? DARK_INK;
  const posters = c.posters.length >= 8 ? c.posters.slice(0, 8) : c.posters.length >= 4 ? c.posters.slice(0, 4) : c.posters;
  /* الملصقُ بمقاس شبكة الأربعة دائماً — ملصقان لا يتضخّمان حتى يبتلعا الأرقام */
  const pw = 200;
  const ph = Math.round(pw * 1.5);
  const rows = posters.length > 4 ? 2 : posters.length ? 1 : 0;
  const gridH = rows ? rows * ph + (rows - 1) * GAP : 0;
  const STATS_H = 150;
  /* 🆕 T845 — العنوانُ يُرسم باتّجاه حروفه: لاتينيٌّ من اليسار حتى في البطاقة العربيّة، والعربيُّ الأصلُ من اليمين */
  const topDir = c.top && hasArabic(c.top.title) ? "rtl" : "ltr";

  const [frame, leadT, personaT, subT, topLabelT, topTitleT, ...statT] = await Promise.all([
    yearFrame(c, ink),
    shapedText(c.month ? (ar ? "شهري في لوبز" : "My month on Loopz") : c.year === null ? (ar ? "رحلتي في لوبز" : "My Loopz journey") : ar ? "سنتي في لوبز" : "My year on Loopz", { width: INNER, size: 34, lineHeight: 1.2, maxLines: 1, color: ink.muted, dir, face: "app-regular", align: "center" }),
    shapedText(c.persona, { width: INNER, size: 92, lineHeight: 1.15, maxLines: 2, color: ink.accent, dir, face: "app", align: "center" }),
    c.sub && !c.top ? shapedText(c.sub, { width: INNER, size: 40, lineHeight: 1.2, maxLines: 1, color: ink.fg, dir, face: "app", align: "center" }) : Promise.resolve(null),
    c.top ? shapedText(c.top.label, { width: INNER, size: 32, lineHeight: 1.2, maxLines: 1, color: ink.muted, dir, face: "app-regular", align: "center" }) : Promise.resolve(null),
    /* سطران ثمّ «…» — «The Hunger Games: Sunrise on the Reaping» يُقرأ كاملاً لا مقصوصاً بعد كلمته الثالثة */
    c.top ? shapedText(c.top.title, { width: INNER, size: 42, lineHeight: 1.2, maxLines: 2, color: ink.fg, dir: topDir, face: "app", align: "center" }) : Promise.resolve(null),
    ...c.stats.flatMap((s) => [
      s.value ? shapedText(s.value, { width: INNER / 3, size: 96, lineHeight: 1.1, maxLines: 1, color: ink.accent, dir: "ltr", face: "app", align: "center" }) : Promise.resolve(null),
      shapedText(s.unit, { width: INNER / 3, size: s.value ? 32 : 44, lineHeight: 1.2, maxLines: 1, color: s.value ? ink.muted : ink.accent, dir, face: s.value ? "app-regular" : "app", align: "center" }),
    ]),
  ]);

  /* 🆕 T872 — أرقامُ المربّع: بلون النصّ لا بلون التمييز (المربّعُ نفسُه يكفي ليُرى)، وأصغرُ قليلاً ليسعها */
  const cell = Math.floor((INNER - 40) / Math.max(1, c.stats.length)) - 20;
  const boxT = c.top && c.leadPoster
    ? await Promise.all(
        c.stats.flatMap((s) => [
          s.value ? shapedText(s.value, { width: cell, size: 76, lineHeight: 1, maxLines: 1, color: ink.fg, dir: "ltr", face: "app", align: "center" }) : Promise.resolve(null),
          shapedText(s.unit, { width: cell, size: 30, lineHeight: 1.2, maxLines: 1, color: ink.muted, dir, face: "app-regular", align: "center" }),
        ]),
      )
    : [];

  /* الملصقاتُ والأرقامُ كتلةٌ واحدةٌ في وسط ما بين الجملة (٦٠٠) والذيل (١٤٧٠) — صفٌّ واحدٌ لا يترك فراغاً تحته.
     🆕 T845 — وتنزل تحت الجملة إن طالت في الشهر (صفةٌ في سطرين وعنوانٌ في سطرين): الجملةُ لا تركب الملصقات. السنةُ بلا سطر
     العنوان على حسابها القديم — الحدُّ فيها كان يدفع ثمانيةَ ملصقاتٍ وأرقامَها إلى الذيل */
  const SENT_TOP = 420;
  const sentH = [leadT, personaT, subT, topLabelT, topTitleT].filter((x) => !!x).reduce((h, x, i) => h + x!.height + (i ? 10 : 0), 0);
  const blockH = gridH + (gridH ? 40 : 0) + STATS_H;
  const gridTop = Math.max(Math.round(600 + Math.max(0, (850 - blockH) / 2)), c.top ? SENT_TOP + sentH + 40 : 0);
  const statsTop = gridTop + gridH + (gridH ? 40 : 0);

  /* 🆕 T872 — **«في الصدارة» في الوسط** (أحمد ٨ ديسمبر بلقطة حصاد نوفمبر: «الي في الصدارة ما نقدر نوحده او نرتبه و نكبر البوستر»
     ثمّ «ج نفذ»، ومعه «ارتب و داخل مربع مثل الصوره الثانيه» للأرقام): كان العنوانُ سطراً تحت الصفة وملصقُه رابعَ أربعةٍ صغار — فلا
     يُعرف أيُّها هو. صار ملصقُه كبيراً في الوسط بإطارٍ من لون الصفحة، والثاني والثالث مائلَين على جانبيه (كمروحة «أفلام الشهر» في
     التطبيق)، و«في الصدارة» فوقه واسمُه تحته، والأرقامُ في مربّعٍ واحدٍ بفاصلَين كبطاقة «وجه الشهر». الرابعُ لا يُرسم.
     وحين لا ملصقَ للأوّل حقّاً (`leadPoster` غائب) تبقى البطاقةُ كما كانت — لا يُرسم ملصقُ غيره تحت اسمه */
  if (c.top && c.leadPoster && posters.length && topLabelT && topTitleT) {
    const LEAD_TOP = SENT_TOP + [leadT, personaT].filter((x) => !!x).reduce((h, x, i) => h + x!.height + (i ? 10 : 0), 0) + 36;
    const BOX_H = 170;
    const RING = 6;
    /* الملصقُ الأوّلُ أكبرُ ما يسعه ما بين «في الصدارة» وما فوق الذيل (١٤٧٠) بأربعين: صفةٌ في سطرين وعنوانٌ في سطرين يصغّرانه ولا يدفعان المربّعَ فوق الذيل */
    const room = 1430 - LEAD_TOP - topLabelT.height - 12 - RING * 2 - 20 - topTitleT.height - 28 - BOX_H;
    const heroH = Math.max(220, Math.min(414, room));
    const heroW = Math.round(heroH / 1.5);
    const sideW = Math.round(heroW * 0.74);
    const sideH = Math.round(sideW * 1.5);
    const fanTop = LEAD_TOP + topLabelT.height + 12;
    const gap = Math.round(heroW * 0.18);
    const sideTop = fanTop + Math.round(heroH * 0.22);
    const titleTop = fanTop + heroH + RING * 2 + 20;
    const boxTop = titleTop + topTitleT.height + 28;
    /* الثاني في جهة البداية (يمينٌ في العربيّة) والثالثُ في المقابلة، وكلٌّ يميل إلى الخارج */
    const startX = ar ? W / 2 + heroW / 2 + RING + gap : W / 2 - heroW / 2 - RING - gap - sideW;
    const endX = ar ? W / 2 - heroW / 2 - RING - gap - sideW : W / 2 + heroW / 2 + RING + gap;
    const side = (src: string | undefined, x: number, deg: number) =>
      src ? (
        <div style={{ position: "absolute", top: sideTop, left: Math.round(x), width: sideW, height: sideH, borderRadius: 18, overflow: "hidden", display: "flex", border: `2px solid ${ink.edge}`, backgroundColor: ink.tile, transform: `rotate(${deg}deg)` }}>
          <img src={src} width={sideW} height={sideH} style={{ objectFit: "cover" }} />
        </div>
      ) : null;
    const shown = c.stats.map((_, i) => i);
    return (
      <div style={{ width: W, height: YEAR_CARD.height, display: "flex", flexDirection: "column", backgroundColor: ink.bg, position: "relative" }}>
        {frame.glow}
        {frame.header}
        <div style={{ position: "absolute", top: SENT_TOP, left: SIDE, width: INNER, display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
          {img(leadT)}
          {img(personaT)}
        </div>
        <div style={{ position: "absolute", top: LEAD_TOP, left: SIDE, width: INNER, display: "flex", justifyContent: "center" }}>{img(topLabelT)}</div>
        {side(posters[1], startX, ar ? 5 : -5)}
        {side(posters[2], endX, ar ? -5 : 5)}
        <div style={{ position: "absolute", top: fanTop, left: Math.round(W / 2 - heroW / 2 - RING), padding: RING, borderRadius: 18 + RING, display: "flex", backgroundColor: ink.bg, boxShadow: ink.light ? "0 14px 34px rgba(0,0,0,0.18)" : "0 16px 40px rgba(0,0,0,0.75)" }}>
          <div style={{ width: heroW, height: heroH, borderRadius: 18, overflow: "hidden", display: "flex", backgroundColor: ink.tile }}>
            <img src={posters[0]} width={heroW} height={heroH} style={{ objectFit: "cover" }} />
          </div>
        </div>
        <div style={{ position: "absolute", top: titleTop, left: SIDE, width: INNER, display: "flex", justifyContent: "center" }}>{img(topTitleT)}</div>
        {shown.length ? (
          <div style={{ position: "absolute", top: boxTop, left: SIDE + 20, width: INNER - 40, height: BOX_H, display: "flex", flexDirection: row, alignItems: "center", borderRadius: 40, border: `2px solid ${ink.edge}`, backgroundColor: ink.tile }}>
            {shown.map((i) => (
              <div key={i} style={{ flex: 1, height: BOX_H, display: "flex", flexDirection: row, alignItems: "center" }}>
                {/* فاصلٌ رفيعٌ قبل كلِّ خانةٍ إلّا الأولى */}
                {i ? <div style={{ width: 2, height: 90, backgroundColor: ink.edge, display: "flex" }} /> : null}
                {/* 🆕 T891 (أحمد ٩ ديسمبر بلقطة حصاد نوفمبر: «الأرقام مرتفعة بزيادة، نزّلها وقرّبها من الكلمة بحيث تكون موزونة») — صورةُ الرقم
                    المشكَّلة تحمل تحت الأرقام مساحةَ ما ينزل تحت السطر في الخطّ (ولا شيءَ ينزل في الأرقام)، فكان بينه وبين كلمته ~٥٠ بكسلاً
                    فارغة والزوجُ يُوسَّط بها: الرقمُ يلتصق بأعلى المربّع. الكلمةُ تصعد ٣٠ بكسلاً تحت رقمها، فيصغر الزوجُ ويتوسّط حقّاً */}
                <div style={{ flex: 1, height: BOX_H, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 6 }}>
                  {img(boxT[i * 2] ?? null)}
                  {img(boxT[i * 2 + 1] ?? null, boxT[i * 2] ? { marginTop: -30 } : {})}
                </div>
              </div>
            ))}
          </div>
        ) : null}
        {frame.footer}
      </div>
    );
  }

  return (
    <div style={{ width: W, height: YEAR_CARD.height, display: "flex", flexDirection: "column", backgroundColor: ink.bg, position: "relative" }}>
      {frame.glow}
      {frame.header}

      {/* الجملة */}
      <div style={{ position: "absolute", top: SENT_TOP, left: SIDE, width: INNER, display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
        {img(leadT)}
        {img(personaT)}
        {img(subT)}
        {img(topLabelT)}
        {img(topTitleT)}
      </div>

      {/* ملصقاتُ السنة — صفّان من أربعة أو صفٌّ واحد */}
      <div style={{ position: "absolute", top: gridTop, left: SIDE, width: INNER, display: "flex", flexDirection: row, flexWrap: "wrap", justifyContent: "center", gap: GAP }}>
        {posters.map((src, i) => (
          <div key={i} style={{ width: pw, height: ph, borderRadius: 18, overflow: "hidden", display: "flex", border: `2px solid ${ink.edge}`, backgroundColor: ink.tile }}>
            <img src={src} width={pw} height={ph} style={{ objectFit: "cover" }} />
          </div>
        ))}
      </div>

      {/* الأرقام — ثلاثُ خاناتٍ ثابتةُ العرض، وما سقط منها لا يترك فراغاً */}
      <div style={{ position: "absolute", top: statsTop, height: STATS_H, alignItems: "center", left: SIDE, width: INNER, display: "flex", flexDirection: row, justifyContent: "center" }}>
        {c.stats.map((_, i) => (
          <div key={i} style={{ width: INNER / 3, display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
            {img(statT[i * 2] ?? null)}
            {img(statT[i * 2 + 1] ?? null)}
          </div>
        ))}
      </div>

      {frame.footer}
    </div>
  );
}
