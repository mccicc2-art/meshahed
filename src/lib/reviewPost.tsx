/* eslint-disable @next/next/no-img-element, jsx-a11y/alt-text -- صورةٌ يرسمها satori على الخادم: لا `next/image` ولا قارئَ شاشة */
import "server-only";

import type React from "react";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { OG_FAMILY } from "@/lib/og";
import { hasArabic, shapedText } from "@/lib/reviewCard";
import { shareFooter } from "@/lib/shareFooter";

/**
 * ====== 🆕 T917 — صورتا مشاركة الرأي الموحّدتان (أحمد ١١ ديسمبر «س٣٨ أ · س٣٩ ج بدون الروابط تحت · س٤٠ أ · احذف القصص») ======
 *
 * **لماذا**: كانت للرأي ثلاثُ صور — بطاقةُ رابطٍ عريضة، وقصّةٌ ١٠٨٠×١٩٢٠ للعمل، وقصّةٌ أخرى للحلقة بفراغٍ كبيرٍ تحتها و@اسم المستخدم
 * ومربّعٍ أخضرَ صغيرٍ للدرجة. صارت صورتين لكلِّ رأي (حلقةٍ أو فيلمٍ أو مسلسل):
 * - **`reviewPostElement` — الصورةُ التي تُصدَّر** («أ»): ١٠٨٠ عرضاً و**الطولُ بطول المحتوى** فلا فراغ — اللقطةُ أو الخلفيّةُ فوق،
 *   ثمّ الاسمُ وسطرُ العمل والعنوان، و**الدرجةُ رقمٌ كبير** في الطرف الآخر، ثمّ الرأيُ بشريط التمييز، ثمّ الذيلُ الواحد.
 *   **لا قصص** («احذف القصص»): مقاسٌ واحدٌ للمنشور والواتساب وإكس.
 * - **`reviewOgElement` — معاينةُ الرابط** («ج»، كـLetterboxd): ١٢٠٠×٦٣٠، الصورةُ تملأ البطاقة وعليها الاسمُ والدرجةُ كبيرين
 *   وعلامةُ لوبز صغيرةٌ في الزاوية — لا نصَّ مراجعةٍ فيها، والصفحةُ لا تكتب وصفاً فلا سطرَ تحت الصورة سوى العنوان.
 * **الاسمُ وحده** لا @اسم المستخدم (أحمد «الاسم فقط»)، و`hide_name` يُحترم في المسار. كلُّ نصٍّ مسارٌ مُشكَّل (`shapedText`).
 */
export const REVIEW_POST_WIDTH = 1080;
export const REVIEW_OG = { width: 1200, height: 630 };

const W = REVIEW_POST_WIDTH;
const SIDE = 64;
const INNER = W - SIDE * 2;
const ART_H = 640;
const Y = "#FFD400";
const FG = "#F7F7F7";
const MUTED = "#9A9A9A";
const BG = "#0A0A0A";
const STAR = "M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.6L12 17.6l-5.9 3.1 1.2-6.6L2.5 9.5l6.6-.9z";

export type ReviewShareInput = {
  /** لغةُ البطاقة: تحدّد جهةَ الصفّ (الاسمُ يميناً في العربيّة) */
  rtl: boolean;
  /** الاسمُ المعروض (`displayNameOf`) — لا @اسم مستخدم */
  name: string;
  /** حرفُ الدائرة حين لا صورة */
  initial: string;
  avatar: string | null;
  /** اسمُ العمل بقاعدة لوبز: إنجليزيٌّ إلّا العربيَّ الأصل */
  work: string;
  /** سطرُ العمل الصغير: «فيلم · 2026» · «الموسم 2 · الحلقة 6 — العنوان» */
  line: string;
  /** لقطةُ الحلقة أو خلفيّةُ العمل (رابطٌ مجلوبٌ `dataUrl`) — قد تغيب */
  art: string | null;
  rating: number;
  /** الرأيُ — `null` ⇐ التقييمُ وحده (لا رأي، أو حرق، أو «التقييم فقط») */
  review: string | null;
};

let markP: Promise<string> | null = null;
const loopzMark = () =>
  (markP ??= readFile(join(process.cwd(), "public", "loopz-mark.png")).then((b) => `data:image/png;base64,${b.toString("base64")}`));

/** درجةٌ صحيحةٌ بلا «.0»، والكسرُ برقمٍ واحد — «9» لا «9.0» */
export const scoreText = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

type Shaped = { src: string; width: number; height: number; used: number };

/** نصٌّ مُشكَّلٌ مقصوصٌ إلى عرضه الحقيقيّ — فيلتصق بجهته داخل الصفّ (العربيُّ مرسومٌ من اليمين، واللاتينيُّ من اليسار) */
function fit(t: Shaped, rtlText: boolean) {
  /* هامشٌ لذيل الحرف الأخير: «د» و«ن» تمتدّ خلف عرض تقدّمها */
  const used = Math.min(t.width, t.used + 14);
  return (
    <div style={{ display: "flex", width: used, height: t.height, overflow: "hidden" }}>
      <img src={t.src} width={t.width} height={t.height} style={rtlText ? { marginLeft: used - t.width } : {}} />
    </div>
  );
}

const shape = (text: string, o: { width: number; size: number; lines: number; color?: string; regular?: boolean; balance?: boolean }) =>
  shapedText(text, {
    width: o.width,
    size: o.size,
    lineHeight: 1.35,
    maxLines: o.lines,
    color: o.color ?? FG,
    dir: hasArabic(text) ? "rtl" : "ltr",
    face: o.regular ? "app-regular" : "app",
    balance: o.balance,
  });

function avatarCircle(c: { avatar: string | null; initial: string }, size: number) {
  return (
    <div style={{ display: "flex", width: size, height: size, borderRadius: size, border: `3px solid ${Y}`, overflow: "hidden", alignItems: "center", justifyContent: "center", background: "#242424" }}>
      {c.avatar ? (
        <img src={c.avatar} width={size} height={size} style={{ objectFit: "cover" }} />
      ) : (
        <div style={{ display: "flex", fontSize: Math.round(size * 0.45), color: Y }}>{c.initial}</div>
      )}
    </div>
  );
}

/** الرقمُ الكبيرُ و«/10» والنجمة — رقمٌ لاتينيٌّ بخطّ Poppins، فلا يحتاج تشكيلاً */
function scoreBlock(n: number, big: number) {
  return (
    <div style={{ display: "flex", flexDirection: "row", alignItems: "flex-end", gap: Math.round(big * 0.12) }}>
      <div style={{ display: "flex", fontSize: big, lineHeight: 1, color: FG, letterSpacing: -2 }}>{scoreText(n)}</div>
      <div style={{ display: "flex", fontSize: Math.round(big * 0.3), color: MUTED, marginBottom: Math.round(big * 0.1) }}>{"/10"}</div>
      <svg width={Math.round(big * 0.42)} height={Math.round(big * 0.42)} viewBox="0 0 24 24" style={{ marginBottom: Math.round(big * 0.1) }}>
        <path d={STAR} fill={Y} />
      </svg>
    </div>
  );
}

/**
 * الصورةُ المصدَّرة («أ»). تُعيد العنصرَ وطولَه: `ImageResponse` يحتاج المقاسَ قبل الرسم، والأسطرُ المُشكَّلة تعرف ارتفاعَها —
 * فيُجمع الطولُ ثمّ يُرسم (مراجعةُ الجدوى).
 */
export async function reviewPostElement(c: ReviewShareInput): Promise<{ el: React.ReactElement; height: number }> {
  const review = c.review?.trim() || null;
  const SCORE_W = 300;
  const TEXT_W = INNER - SCORE_W - 24;
  const quoteSize = !review ? 0 : review.length <= 90 ? 40 : review.length <= 220 ? 34 : 30;
  const [name, line, title, quote, footer] = await Promise.all([
    shape(c.name, { width: TEXT_W - 76, size: 34, lines: 1 }),
    shape(c.line, { width: TEXT_W, size: 26, lines: 1, color: MUTED, regular: true }),
    shape(c.work, { width: TEXT_W, size: 46, lines: 2, balance: true }),
    review ? shape(review, { width: INNER - 30, size: quoteSize, lines: 9, regular: true, balance: true }) : Promise.resolve(null),
    shareFooter({ width: INNER, height: 84, cta: c.rtl ? (review ? "مراجعة" : "تقييم") : review ? "Review" : "Rating", icon: "star", rtl: c.rtl, scale: 0.85 }),
  ]);
  const top = c.art ? ART_H - 110 : 72;
  const GAP = 26;
  const head = Math.max(150, 58 + 12 + line.height + 10 + title.height);
  const height = top + head + (quote ? GAP + 8 + quote.height : 0) + 48 + 84 + 56;
  const dir = c.rtl ? "row-reverse" : "row";
  const side = c.rtl ? "flex-end" : "flex-start";
  const el = (
    <div style={{ width: W, height, display: "flex", flexDirection: "column", background: BG, fontFamily: OG_FAMILY, position: "relative" }}>
      {c.art ? (
        <div style={{ position: "absolute", left: 0, top: 0, width: W, height: ART_H, display: "flex" }}>
          <img src={c.art} width={W} height={ART_H} style={{ objectFit: "cover" }} />
          <div style={{ position: "absolute", left: 0, top: 0, width: W, height: ART_H, display: "flex", backgroundImage: `linear-gradient(180deg, rgba(10,10,10,0) 45%, rgba(10,10,10,0.75) 78%, ${BG} 100%)` }} />
        </div>
      ) : null}
      <div style={{ position: "absolute", left: SIDE, top, width: INNER, display: "flex", flexDirection: "column", gap: GAP }}>
        <div style={{ display: "flex", flexDirection: dir, justifyContent: "space-between", alignItems: "flex-end", width: INNER }}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: side, gap: 10, width: TEXT_W }}>
            <div style={{ display: "flex", flexDirection: dir, alignItems: "center", gap: 14 }}>
              {avatarCircle(c, 58)}
              {fit(name, hasArabic(c.name))}
            </div>
            {fit(line, hasArabic(c.line))}
            {fit(title, hasArabic(c.work))}
          </div>
          {scoreBlock(c.rating, 132)}
        </div>
        {quote ? (
          <div style={{ display: "flex", flexDirection: hasArabic(review!) ? "row-reverse" : "row", gap: 22, width: INNER, marginTop: 8 }}>
            <div style={{ display: "flex", width: 6, height: quote.height, background: Y, borderRadius: 3 }} />
            <img src={quote.src} width={quote.width} height={quote.height} />
          </div>
        ) : null}
      </div>
      <div style={{ position: "absolute", left: SIDE, top: height - 56 - 84, display: "flex" }}>{footer}</div>
    </div>
  );
  return { el, height };
}

/** معاينةُ الرابط («ج»): الصورةُ تملأ البطاقة، وعليها الاسمُ والدرجةُ كبيرين وعلامةُ لوبز صغيرةٌ — لا نصَّ مراجعة */
export async function reviewOgElement(c: ReviewShareInput): Promise<React.ReactElement> {
  const OW = REVIEW_OG.width;
  const OH = REVIEW_OG.height;
  const PAD = 48;
  const TEXT_W = OW - PAD * 2 - 380;
  const [mark, name, title, line] = await Promise.all([
    loopzMark(),
    shape(c.name, { width: TEXT_W - 84, size: 44, lines: 1 }),
    shape(c.work, { width: TEXT_W, size: 32, lines: 1 }),
    shape(c.line, { width: TEXT_W, size: 24, lines: 1, color: "#C9C9C9", regular: true }),
  ]);
  const dir = c.rtl ? "row-reverse" : "row";
  const side = c.rtl ? "flex-end" : "flex-start";
  return (
    <div style={{ width: OW, height: OH, display: "flex", position: "relative", background: BG, fontFamily: OG_FAMILY }}>
      {c.art ? <img src={c.art} width={OW} height={OH} style={{ position: "absolute", left: 0, top: 0, objectFit: "cover" }} /> : null}
      <div style={{ position: "absolute", left: 0, top: 0, width: OW, height: OH, display: "flex", backgroundImage: "linear-gradient(180deg, rgba(10,10,10,0) 38%, rgba(10,10,10,0.72) 70%, rgba(10,10,10,0.95) 100%)" }} />
      {/* علامةُ لوبز الرسميّة صغيرةً في الزاوية — تقول من أين جاء الرابط ولا تزاحم صاحبَه */}
      <div style={{ position: "absolute", left: 28, top: 28, display: "flex", alignItems: "center", gap: 10, padding: "8px 16px 8px 8px", borderRadius: 16, background: "rgba(0,0,0,0.55)" }}>
        <img src={mark} width={40} height={40} style={{ borderRadius: 10 }} />
        <div style={{ display: "flex", fontSize: 26, color: FG }}>{"Loopz"}</div>
      </div>
      <div style={{ position: "absolute", left: PAD, bottom: 40, width: OW - PAD * 2, display: "flex", flexDirection: dir, justifyContent: "space-between", alignItems: "flex-end" }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: side, gap: 8, width: TEXT_W }}>
          <div style={{ display: "flex", flexDirection: dir, alignItems: "center", gap: 16 }}>
            {avatarCircle(c, 68)}
            {fit(name, hasArabic(c.name))}
          </div>
          {fit(title, hasArabic(c.work))}
          {fit(line, hasArabic(c.line))}
        </div>
        {scoreBlock(c.rating, 150)}
      </div>
    </div>
  );
}
