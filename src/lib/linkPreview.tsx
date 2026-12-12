/* eslint-disable @next/next/no-img-element, jsx-a11y/alt-text -- صورةٌ يرسمها satori على الخادم: لا `next/image` ولا قارئَ شاشة */
import "server-only";

import type React from "react";

import { OG_FAMILY } from "@/lib/og";
import { hasArabic, shapedText } from "@/lib/reviewCard";
import { shareFooter, type ShareFooterIcon } from "@/lib/shareFooter";

/**
 * ====== 🆕 صورُ معاينة الروابط — ١٢٠٠×٦٣٠ (ن٨، أحمد ٢٧ نوفمبر «اكمل المتبقي ونفذها») ======
 *
 * **لماذا**: رابطُ العمل كان يظهر في واتساب ببوسترٍ صغيرٍ في الزاوية، ورابطُ الملفّ والدعوة بصورة لوبز العامّة — لا يعرف المستلمُ
 * ما في الرابط قبل أن يفتحه. الآن صورةٌ عريضةٌ واحدةٌ في واتساب وX وتيليجرام تقول ما في الرابط، **وذيلُ صور المشاركة الواحد**
 * (`shareFooter`) في الزاوية نفسِها من كلِّ معاينة.
 * ⚖️ **المحتوى في الوسط**: واتساب يقصّ المعاينةَ مربّعاً في المحادثات الضيّقة، فالاسمُ والرقمُ لا يسكنان الطرفين.
 * ⚖️ **الكلامُ مسارٌ مُشكَّلٌ** (`shapedText`) لا نصُّ satori: لا انقلابَ في الأسماء المختلطة («AHMED» داخل جملةٍ عربيّة).
 */
export const PREVIEW = { width: 1200, height: 630 };
const W = PREVIEW.width;
const H = PREVIEW.height;
const SIDE = 64;
const BAR = 92;
const FG = "#F7F7F7";
const MUTED = "#A3A3A3";
const Y = "#FFD400";

type Lang = "ar" | "en";

async function line(text: string, o: { width: number; size: number; color?: string; lines?: number; regular?: boolean; rtl?: boolean; center?: boolean }) {
  const rtl = o.rtl ?? hasArabic(text);
  const t = await shapedText(text, {
    width: o.width,
    size: o.size,
    lineHeight: 1.22,
    maxLines: o.lines ?? 1,
    color: o.color ?? FG,
    dir: rtl ? "rtl" : "ltr",
    face: o.regular ? "app-regular" : "app",
    align: o.center ? "center" : "start",
  });
  if (o.center) return <img src={t.src} width={t.width} height={t.height} />;
  /* مقصوصٌ إلى عرضه الحقيقيّ: السطرُ يلتصق بجهة الكتلة لا بجهة لغته («2008 · 5 مواسم» تحت «Breaking Bad» من اليسار) */
  const used = Math.min(t.width, t.used + Math.round(o.size * 0.4));
  return (
    <div style={{ display: "flex", width: used, overflow: "hidden" }}>
      <img src={t.src} width={t.width} height={t.height} style={rtl ? { marginLeft: used - t.width } : {}} />
    </div>
  );
}

/** الإطار: خلفيّةٌ داكنةٌ (أو فنُّ العمل تحت تعتيم)، والمحتوى، والذيلُ الواحد في شريطٍ أسود */
async function frame(o: { art?: string | null; artSide?: "left" | "right" | "full"; artPos?: number | null; veil?: string; cta: string; icon: ShareFooterIcon; lang: Lang; children: React.ReactNode }) {
  const footer = await shareFooter({ width: W - SIDE * 2, height: BAR, cta: o.cta, icon: o.icon, scale: 0.78, rtl: o.lang === "ar" });
  const artW = o.artSide === "full" ? W : 660;
  const artLeft = o.artSide === "left" ? 0 : W - artW;
  return (
    <div style={{ width: W, height: H, display: "flex", flexDirection: "column", background: "#050505", fontFamily: OG_FAMILY, position: "relative" }}>
      {o.art ? (
        <div style={{ position: "absolute", left: artLeft, top: 0, width: artW, height: H - BAR, display: "flex" }}>
          <img src={o.art} width={artW} height={H - BAR} style={{ objectFit: "cover", ...(o.artPos != null ? { objectPosition: `50% ${o.artPos}%` } : {}) }} />
          {/* تعتيمٌ يذوب نحو جهة الكلام — الكلامُ يُقرأ على أرضٍ صلبة لا فوق الصورة */}
          <div
            style={{
              position: "absolute",
              left: 0,
              top: 0,
              right: 0,
              bottom: 0,
              display: "flex",
              backgroundImage:
                o.veil ??
                (o.artSide === "full"
                  ? "linear-gradient(180deg, rgba(5,5,5,0.80), rgba(5,5,5,0.90))"
                  : `linear-gradient(${o.artSide === "left" ? "270deg" : "90deg"}, #050505 0%, rgba(5,5,5,0.55) 38%, rgba(5,5,5,0.05) 100%)`),
            }}
          />
        </div>
      ) : null}
      <div style={{ display: "flex", flex: 1, position: "relative", padding: `40px ${SIDE}px 28px` }}>{o.children}</div>
      <div style={{ display: "flex", height: BAR, padding: `0 ${SIDE}px`, background: "#000", borderTop: "1px solid #1C1C1C", position: "relative" }}>{footer}</div>
    </div>
  );
}

function poster(src: string | null, w: number, h: number, badge?: string, tilt = 0) {
  return (
    <div style={{ display: "flex", position: "relative", width: w, height: h, borderRadius: 14, overflow: "hidden", border: "2px solid #262626", background: "#141414", ...(tilt ? { transform: `rotate(${tilt}deg)` } : {}) }}>
      {src ? <img src={src} width={w} height={h} style={{ objectFit: "cover" }} /> : null}
      {badge ? (
        <div style={{ position: "absolute", left: 8, bottom: 4, display: "flex", fontSize: 40, color: Y, textShadow: "0 2px 8px rgba(0,0,0,0.9)" }}>{badge}</div>
      ) : null}
    </div>
  );
}

function avatar(src: string | null, initial: string, size: number) {
  return (
    <div style={{ display: "flex", width: size, height: size, borderRadius: size, border: `4px solid ${Y}`, overflow: "hidden", alignItems: "center", justifyContent: "center", background: "#141414" }}>
      {src ? <img src={src} width={size} height={size} style={{ objectFit: "cover" }} /> : <div style={{ display: "flex", fontSize: size * 0.46, color: Y }}>{initial}</div>}
    </div>
  );
}

/* ================= ص٤ صفحةُ العمل ================= */
export async function workPreview(c: {
  lang: Lang;
  kind: "tv" | "movie";
  /** الاسمُ بقاعدة لوبز: إنجليزيٌّ إلّا العربيَّ الأصل */
  title: string;
  facts: string;
  /** تقييمُ أعضاء لوبز — يُرسم إن بلغ عددُه ما يُعتدّ به */
  rating: { avg: number; count: number } | null;
  art: string | null;
}) {
  const ar = c.lang === "ar";
  /* العملُ العربيُّ يضع اسمَه يميناً والصورةَ يساراً — كبطاقة المراجعة */
  const right = hasArabic(c.title);
  const TW = 500;
  const cta = c.kind === "tv" ? (ar ? "مسلسل" : "Series") : ar ? "فيلم" : "Movie";
  const rate = c.rating && c.rating.count >= 3 ? c.rating : null;
  const [title, facts, rateWord] = await Promise.all([
    line(c.title, { width: TW, size: 64, lines: 2 }),
    c.facts ? line(c.facts, { width: TW, size: 26, color: MUTED, regular: true, rtl: ar }) : Promise.resolve(null),
    rate ? line(ar ? "تقييم أعضاء لوبز" : "Loopz members", { width: 320, size: 24, color: MUTED, regular: true, rtl: ar }) : Promise.resolve(null),
  ]);
  /* الكتلةُ تتبع اسمَ العمل: اسمٌ لاتينيٌّ يساراً وسطورُه تحته من اليسار، والعربيُّ يميناً */
  const align = right ? "flex-end" : "flex-start";
  return frame({
    art: c.art,
    artSide: right ? "left" : "right",
    cta,
    icon: "film",
    lang: c.lang,
    children: (
      <div style={{ display: "flex", width: W - SIDE * 2, justifyContent: right ? "flex-end" : "flex-start", alignItems: "center" }}>
        <div style={{ display: "flex", flexDirection: "column", width: TW, gap: 18, alignItems: align }}>
          {title}
          {facts}
          {rate ? (
            <div style={{ display: "flex", flexDirection: right ? "row-reverse" : "row", alignItems: "center", gap: 14 }}>
              <svg width={34} height={34} viewBox="0 0 24 24">
                <path d="M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.6L12 17.6l-5.9 3.1 1.2-6.6L2.5 9.5l6.6-.9z" fill={Y} />
              </svg>
              <div style={{ display: "flex", fontSize: 44, color: Y }}>{rate.avg.toFixed(1)}</div>
              {rateWord}
            </div>
          ) : null}
        </div>
      </div>
    ),
  });
}

/* ================= ص٥ الملفّ الشخصيّ ================= */
/**
 * 🆕 T948 (أحمد ١٢ ديسمبر «٧٣ أ» · «٧٤ ج») — **بلا لقبٍ أصفر، وخلفُها غلافُ الملفّ** (أو خلفيّةُ آخر عملٍ شاهده — يختارها `og/u`)،
 * معتّمةٌ أكثرَ في الأسفل حيث الأرقام؛ والصورةُ والاسمُ في الأعلى، والأرقامُ بيضاءُ بخطٍّ أثقل في أسفل الأرض. بلا خلفيّةٍ: الأسودُ كما كان.
 */
export async function profilePreview(c: { lang: Lang; name: string; initial: string; avatar: string | null; stats: string | null; art: string | null; artPos: number | null }) {
  const ar = c.lang === "ar";
  const TW = W - SIDE * 2;
  const [name, stats] = await Promise.all([
    line(c.name, { width: TW, size: 52, center: true }),
    c.stats ? line(c.stats, { width: TW, size: 32, color: "#FFFFFF", center: true, rtl: ar }) : Promise.resolve(null),
  ]);
  /* 🗑️ بلا إضاءةٍ صفراء خلف الصورة (أحمد ٢٧ نوفمبر: «لا تحط اضاءة صفراء خلف الصورة») */
  return frame({
    cta: ar ? "الملفّ الشخصي" : "Profile",
    icon: "user",
    lang: c.lang,
    art: c.art,
    artSide: "full",
    artPos: c.artPos,
    veil: "linear-gradient(180deg, rgba(5,5,5,0.45) 0%, rgba(5,5,5,0.60) 50%, rgba(5,5,5,0.88) 100%)",
    children: (
      <div style={{ display: "flex", flexDirection: "column", width: TW, alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }}>
          {/* 🆕 T956 (أحمد ١٢ ديسمبر بلقطة واتساب: «كبّر الصورة») — ١٤٨ ⇐ ٢٠٠ */}
          {avatar(c.avatar, c.initial, 200)}
          {name}
        </div>
        {stats ?? <div style={{ display: "flex" }} />}
      </div>
    ),
  });
}

/* ================= ص٦ القائمة ================= */
/**
 * 🆕 T874 (أحمد ٨ ديسمبر «١ ج»: «الصورة مليئة بالسواد خلها حيوية وملفتة … اكتب الكلام في الصور») — **أرضٌ صفراءُ بلون لوبز**
 * (`#FFD400 → #FBBF24 → #F59E0B`، لا لونٌ من البوسترات: «من وين جبت هذي الألوان»)، وبوسترُ «البطل» كبيراً، وشريطُ الأعمال تحت
 * العنوان. الكلامُ كلُّه في الصورة لأنّ صندوقَ واتساب تحتها صار سطرَ العنوان وحده (الوصفُ حُذف من `generateMetadata`).
 * ⚖️ **البطلُ بنوع القائمة**: ترتيبُ المشاهدة ⇐ آخرُها (الوجهة: «طريقك إلى …») · المرتّبة ⇐ أوّلُها (الأفضل) · العاديّة ⇐ أوّلُها
 *    بلا أرقام. الشريطُ ما بعده بأرقامه، و«+N» لما بقي.
 * ⚖️ **الذيلُ الواحد** (`shareFooter`) بحبره الداكن على الفاتح — في عمود الكلام لا في شريطٍ أسود.
 */
export type ListPoster = { src: string | null; no: number | null };
const INK = "#111111";
const SUB_INK = "#2A2A2A";
const YELLOW_BG = "linear-gradient(135deg, #FFD400 0%, #FBBF24 55%, #F59E0B 100%)";

function badge(no: number, size: number, rtl: boolean) {
  /* الرقمُ في زاوية البداية: يميناً في العربيّة (الشريطُ يُقرأ من اليمين)، ويساراً في الإنجليزيّة */
  const edge = Math.round(size * 0.22);
  return (
    <div
      style={{
        position: "absolute",
        ...(rtl ? { right: edge } : { left: edge }),
        bottom: Math.round(size * 0.22),
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        minWidth: size,
        height: size,
        padding: `0 ${Math.round(size * 0.2)}px`,
        borderRadius: size,
        background: INK,
        color: Y,
        fontSize: Math.round(size * 0.54),
      }}
    >
      {String(no)}
    </div>
  );
}

function listPoster(p: ListPoster, w: number, h: number, badgeSize: number, radius: number, rtl: boolean, tilt = 0) {
  return (
    <div
      style={{
        display: "flex",
        position: "relative",
        width: w,
        height: h,
        borderRadius: radius,
        overflow: "hidden",
        background: "#141414",
        boxShadow: "0 12px 32px rgba(0,0,0,0.35)",
        ...(tilt ? { transform: `rotate(${tilt}deg)` } : {}),
      }}
    >
      {p.src ? <img src={p.src} width={w} height={h} style={{ objectFit: "cover" }} /> : null}
      {p.no != null ? badge(p.no, badgeSize, rtl) : null}
    </div>
  );
}

export async function listPreview(c: { lang: Lang; owner: string | null; count: number; name: string; subtitle: string | null; hero: ListPoster | null; strip: ListPoster[]; more: number; ranked: boolean; smart?: boolean }) {
  const ar = c.lang === "ar";
  const heroW = 340;
  const heroH = 510;
  /* عمودُ الكلام: ما بقي بعد البطل وهوامشه — والقائمةُ بلا أعمالٍ تأخذ العرضَ كلَّه */
  const TW = c.hero ? 640 : W - SIDE * 2;
  const n = c.count;
  const counted = ar
    ? n === 0 ? "فارغة" : n === 1 ? "عمل واحد" : n === 2 ? "عملان" : n <= 10 ? `${n} أعمال` : `${n} عمل`
    : n === 0 ? "empty" : `${n} ${n === 1 ? "title" : "titles"}`;
  /* القائمةُ الذكيّةُ أعمالُها تُحسب عند الفتح لا صفوفٌ في القاعدة (`public_list` يعيدها فارغة): لا عددَ ولا «فارغة» — «قائمة ذكية» */
  const chipText = c.smart
    ? ar
      ? `قائمة ذكية${c.owner ? ` من ${c.owner}` : ""}`
      : `${c.owner ? `${c.owner}'s smart list` : "Smart list"}`
    : ar
      ? `${c.owner ? `قائمة ${c.owner}` : "قائمة"} · ${counted}${c.ranked && n > 1 ? " بالترتيب" : ""}`
      : `${c.owner ? `${c.owner}'s list` : "List"} · ${counted}${c.ranked && n > 1 ? " in order" : ""}`;
  const [chip, name, sub, footer] = await Promise.all([
    line(chipText, { width: TW - 40, size: 26, color: Y, rtl: ar }),
    line(c.name, { width: TW, size: 58, lines: 2, color: INK, rtl: ar && hasArabic(c.name) }),
    c.subtitle ? line(c.subtitle, { width: TW, size: 25, color: SUB_INK, regular: true, lines: 2, rtl: ar }) : Promise.resolve(null),
    shareFooter({
      width: TW,
      height: 64,
      cta: ar ? "قائمة" : "List",
      icon: "list",
      scale: 0.62,
      rtl: ar,
      ink: { fg: INK, url: SUB_INK, accent: INK, iconEdge: INK, light: true },
    }),
  ]);
  const align = ar ? "flex-end" : "flex-start";
  const strip = c.strip.slice(0, 5);
  return (
    <div style={{ width: W, height: H, display: "flex", backgroundImage: YELLOW_BG, fontFamily: OG_FAMILY, position: "relative" }}>
      {c.hero ? (
        <div style={{ position: "absolute", top: 46, ...(ar ? { left: 70 } : { right: 70 }), display: "flex" }}>
          {listPoster(c.hero, heroW, heroH, 64, 20, ar, ar ? -4 : 4)}
        </div>
      ) : null}
      <div style={{ position: "absolute", top: 52, ...(ar ? { right: 60 } : { left: 60 }), width: TW, display: "flex", flexDirection: "column", alignItems: align, gap: 14 }}>
        <div style={{ display: "flex", background: INK, borderRadius: 999, padding: "8px 20px 6px" }}>{chip}</div>
        {name}
        {sub}
        {strip.length ? (
          <div style={{ display: "flex", flexDirection: ar ? "row-reverse" : "row", alignItems: "center", gap: 12, marginTop: 6 }}>
            {strip.map((p) => listPoster(p, 92, 138, 32, 12, ar))}
            {c.more > 0 ? <div style={{ display: "flex", fontSize: 30, color: INK, margin: "0 6px" }}>{`+${c.more}`}</div> : null}
          </div>
        ) : null}
      </div>
      <div style={{ position: "absolute", bottom: 26, ...(ar ? { right: 60 } : { left: 60 }), display: "flex" }}>{footer}</div>
    </div>
  );
}

/* ================= ص١١ الدعوة ================= */
export async function invitePreview(c: { lang: Lang; name: string | null; posters: (string | null)[] }) {
  const ar = c.lang === "ar";
  const TW = W - SIDE * 2;
  const headText = c.name
    ? ar
      ? `${c.name} يريد أن يقارن ذوقه بذوقك`
      : `${c.name} wants to compare tastes with you`
    : ar
      ? "قارن ذوقك على لوبز"
      : "Compare tastes on Loopz";
  const subText = c.name ? (ar ? "حمّل لوبز، واعرف كم يشبه ذوقُك ذوقَه" : "Get Loopz and see how close your taste is") : ar ? "تابع مسلسلاتك وأفلامك في مكان واحد" : "Track your shows and movies in one place";
  const [head, sub] = await Promise.all([
    line(headText, { width: TW, size: 48, center: true, rtl: ar }),
    line(subText, { width: TW, size: 26, color: MUTED, regular: true, center: true, rtl: ar }),
  ]);
  const tilts = [-8, -3, 3, 8];
  const fan = c.posters.slice(0, 4);
  /* 🗑️ بلا إضاءةٍ صفراء خلف الصورة (أحمد ٢٧ نوفمبر: «لا تحط اضاءة صفراء خلف الصورة») — أرضٌ سوداءُ صافية */
  return frame({
    cta: ar ? "دعوة" : "Invite",
    icon: "invite",
    lang: c.lang,
    children: (
      <div style={{ display: "flex", flexDirection: "column", width: TW, alignItems: "center", justifyContent: "center", gap: 18 }}>
        {head}
        {sub}
        {fan.length ? <div style={{ display: "flex", gap: 14, marginTop: 18 }}>{fan.map((p, i) => poster(p, 104, 156, undefined, tilts[i + Math.floor((4 - fan.length) / 2)] ?? 0))}</div> : null}
      </div>
    ),
  });
}

/* ================= 🆕 T976 — الاستوديو والأعمال الأصليّة (أحمد ١٢ ديسمبر «أ»: الرفُّ المائل) ================= */
/**
 * رابطُ بطاقة الاستوديو في «اكتشف» كان يصل بصورة لوبز العامّة. الآن: ملصقاتُه الأربعة مروحةً في جهة، واسمُه وعددُ أعماله في
 * الأخرى — الكلامُ يمينٌ في العربيّة (الاسمُ في جهة القراءة الأولى) والمروحةُ يسارٌ، والإنجليزيّةُ مرآتُها.
 * العددُ بالقاعدة: «عمل واحد · عملان · 3 أعمال · 128 عمل» بلا تنوين (أحمد ٢٨ نوفمبر).
 */
export async function studioPreview(c: { lang: Lang; kicker: string; name: string; count: number; posters: (string | null)[] }) {
  const ar = c.lang === "ar";
  /* المروحةُ ٦٥٠ والكلامُ ٤٢٠ داخل ١٠٧٢ — لا يدخل ملصقٌ في عمود الاسم (المراجع) */
  const TW = 420;
  const countText = ar
    ? c.count === 1
      ? "عمل واحد"
      : c.count === 2
        ? "عملان"
        : c.count <= 10
          ? `${c.count} أعمال`
          : `${c.count} عمل`
    : `${c.count} ${c.count === 1 ? "title" : "titles"}`;
  const [kicker, name, sub, pill] = await Promise.all([
    line(c.kicker, { width: TW, size: 30, color: MUTED, regular: true, rtl: ar }),
    line(c.name, { width: TW, size: 58, lines: 2 }),
    line(ar ? "من أعمالها في لوبز" : "On Loopz", { width: TW, size: 28, color: MUTED, regular: true, rtl: ar }),
    line(countText, { width: TW - 60, size: 36, color: INK, rtl: ar }),
  ]);
  /* المروحة: الأكبرُ في الوسط يعلو جارَيه — مواضعُ ثابتةٌ مهما نقص العدد (الخانةُ ثابتة) */
  const slots = [
    { x: 0, y: 70, w: 205 },
    { x: 120, y: 36, w: 228 },
    { x: 262, y: 4, w: 252 },
    { x: 420, y: 36, w: 228 },
  ];
  const fan = c.posters.slice(0, 4);
  /* الخاناتُ بحسب العدد: الواحدُ في الوسط، والاثنان والثلاثة حوله — لا ملصقَ وحيداً في الطرف (المراجع) */
  const use = fan.length >= 4 ? [0, 1, 2, 3] : fan.length === 3 ? [1, 2, 3] : fan.length === 2 ? [1, 2] : [2];
  const order = [0, 1, 3, 2].filter((i) => use.includes(i)); // الأوسطُ يُرسم أخيراً فيعلو
  const fanEl = (
    <div style={{ display: "flex", position: "relative", width: 650, height: 470 }}>
      {order.map((i) => {
          const s = slots[i];
          return (
            /* الإنجليزيّةُ مرآةُ المواضع لا مرآةُ الصورة (satori لا يقلب الملصقَ نفسَه) */
            <div key={i} style={{ position: "absolute", left: ar ? s.x : 650 - s.x - s.w, top: s.y, display: "flex", boxShadow: "0 18px 40px rgba(0,0,0,0.6)", borderRadius: 14 }}>
              {poster(fan[use.indexOf(i)] ?? null, s.w, Math.round(s.w * 1.5))}
            </div>
          );
        })}
    </div>
  );
  const textEl = (
    <div style={{ display: "flex", flexDirection: "column", width: TW, alignItems: ar ? "flex-end" : "flex-start", justifyContent: "center", gap: 14 }}>
      {kicker}
      {name}
      {sub}
      <div style={{ display: "flex", marginTop: 22, padding: "14px 30px", borderRadius: 999, backgroundImage: YELLOW_BG }}>{pill}</div>
    </div>
  );
  return frame({
    cta: ar ? "اكتشف" : "Discover",
    icon: "film",
    lang: c.lang,
    children: (
      <div style={{ display: "flex", width: W - SIDE * 2, justifyContent: "space-between", alignItems: "center" }}>
        {ar ? fanEl : textEl}
        {ar ? textEl : fanEl}
      </div>
    ),
  });
}
