/* eslint-disable @next/next/no-img-element, jsx-a11y/alt-text -- صورةٌ يرسمها satori على الخادم: لا `next/image` ولا قارئَ شاشة */
import "server-only";

import { shareFooter } from "@/lib/shareFooter";
import { hasArabic, shapedText } from "@/lib/reviewCard";
import { ratingColor } from "@/core/episodeMap";
import type { Locale } from "@/core/i18n";

/**
 * ====== 🆕 T812 — بطاقةُ «رأيي في الحلقة» للقصّة (أحمد ٦ ديسمبر بلقطتَي Suite TV وBingers: «نحتاج نعمل كذا للوبز»، ثمّ «يشبه لوبز»
 * و«الخلفية كذا أفضل من الصورة في كارد» و«ب» لمكان الاسم، و«١أ ٢ج ٣ب») ======
 *
 * **١٠٨٠×١٩٢٠** بمنطقة الأمان (الرأسُ بعد ٢٥٠، والذيلُ قبل ١٥٨٠). من أعلى إلى أسفل:
 * - **لقطةُ الحلقة خلفيّةٌ** تملأ أعلى البطاقة وتذوب في الأرضيّة — لا إطار. **والمراجعةُ الحارقة أو الحلقةُ بلا لقطة ⇐ خلفيّةُ المسلسل**:
 *   لقطةُ حلقةٍ متأخّرة قد تحرق بنفسها (مراجعةُ الوكيل). ولا هذه ولا تلك ⇐ الأرضيّةُ وتوهّجُ بطاقات لوبز.
 * - **صاحبُ البطاقة فوق اسم المسلسل** («ب»): بعد أن تذوب اللقطة، فتبقى اللقطةُ صافية — **و`hide_name` يحذف السطرَ كلَّه** («٣ب»).
 * - «الموسم · الحلقة» ثمّ اسمُ المسلسل سطراً واحداً ثمّ عنوانُ الحلقة سطرين حدّاً، **وخليّةُ التقييم بلون سُلَّم الحلقات** (`ratingColor`)
 *   في الطرف الآخر — اللونُ نفسُه في خريطة «رأيي حلقة حلقة»، فالأحمرُ ١ لا يُقرأ مدحاً.
 * - **صندوقٌ ثابت** (١١٢٠–١٤٤٠): الرأيُ بشريط التمييز (كبطاقة المراجعة: ٥ و١٦) وأسطرُه متوازنة، أو — بلا رأيٍ أو برأيٍ حارق — الخليّةُ
 *   كبيرةً و«تقييمي للحلقة» والنجومُ العشر كشاشة التقييم. لا يتحرّك شيءٌ حوله في الحالتين.
 * - الذيلُ الواحد (`shareFooter`).
 * كلُّ النصوص مساراتٌ مُشكَّلة (`shapedText`) — لا نصَّ خامّاً في satori. لا مزاجَ ولا شخصيّةً مفضّلة («١أ»: لا بياناتَ لهما بعد).
 */
export const EPISODE_REVIEW_CARD = { width: 1080, height: 1920 };
const W = EPISODE_REVIEW_CARD.width;
const SIDE = 64;
const INNER = W - SIDE * 2;
const Y = "#FFD400";
const FG = "#F7F7F7";
const SOFT = "#D6D6D6";
const MUTED = "#8A8A8A";
const BG = "#050505";
const CELL = 144;
/* 🆕 أحمد ٧ ديسمبر: «اسم المسلسل والحلقة صغير كبّر الخط شوي» — كبرت السطورُ فصعد سطرُ الهويّة والعملُ ستّين، وقصر الصندوقُ ثلاثين؛
   أطولُ ما فيه (رأيٌ قصيرٌ بمقاس ٧٦ في سطرين، أو التقييمُ وحده بنجومه) ما زال يسعه */
const META_TOP = 845;
const BOX_TOP = 1150;
const BOX_H = 290;
const STAR = "M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.6L12 17.6l-5.9 3.1 1.2-6.6L2.5 9.5l6.6-.9z";

export type EpisodeReviewCardInput = {
  locale: Locale;
  /** `null` ⇐ أخفى العضوُ اسمَه: لا سطرَ هويّة («٣ب») */
  member: { name: string; username: string | null; avatar: string | null } | null;
  /** لقطةُ الحلقة أو خلفيّةُ المسلسل (`dataUrl`) — يختارها المسار */
  art: string | null;
  /** اسمُ المسلسل بقاعدة لوبز: إنجليزيٌّ إلّا العربيَّ الأصل */
  show: string;
  season: number;
  episode: number;
  /** عنوانُ الحلقة كما يعرضه التطبيق (بلغة الواجهة من TMDB) — قد يغيب */
  episodeTitle: string | null;
  rating: number;
  /** الرأيُ — `null` ⇐ بطاقةُ التقييم وحده (لا رأي، أو رأيٌ حارق) */
  quote: string | null;
};

/* اسمٌ لاتينيٌّ خالص (اسمُ المسلسل غالباً) يُرسم من اليسار ولو كانت البطاقةُ عربيّة: الشَّرطةُ «—» ليست حرفاً لاتينيّاً فكانت تقسم
   الاسمَ مجموعتين تُرتَّبان من اليمين («The Complete — Star Wars: Andor») */
const latinOnly = (x: string) => !hasArabic(x);

/** مقاسُ الاقتباس بطوله: القصيرُ يملأ الصندوق، والطويلُ يصغر قبل أن يُقصّ بعد أربعة أسطر */
function quoteSize(n: number) {
  return n <= 30 ? 76 : n <= 70 ? 58 : n <= 120 ? 48 : 40;
}

export async function episodeReviewCardElement(c: EpisodeReviewCardInput) {
  const ar = c.locale !== "en";
  const dir = ar ? "rtl" : "ltr";
  const row = ar ? "row-reverse" : "row";
  const r = Math.max(1, Math.min(10, Math.round(c.rating)));
  const col = ratingColor(r);
  const only = !c.quote;
  const textW = only ? INNER : INNER - CELL - 28;
  /* الموسمُ صفرٌ في TMDB هو «الحلقاتُ الخاصّة» — «الموسم 0» لا يقوله أحد */
  const se =
    c.season === 0
      ? ar ? `حلقة خاصة · ${c.episode}` : `Special · ${c.episode}`
      : ar ? `الموسم ${c.season} · الحلقة ${c.episode}` : `Season ${c.season} · Episode ${c.episode}`;
  /* اتّجاهُ الرأي وعنوانِ الحلقة من لغتهما لا من لغة الواجهة — قاعدةُ بطاقة المراجعة (`revRtl`): رأيٌ إنجليزيٌّ في واجهةٍ عربيّة
     يبدأ من اليسار وشريطُه يساراً، ورأيٌ عربيٌّ فيه كلمةٌ لاتينيّة في واجهةٍ إنجليزيّة لا تنقلب كلماته (مراجعةُ الوكيل) */
  const qRtl = c.quote ? hasArabic(c.quote) : ar;
  const tDir = c.episodeTitle ? (hasArabic(c.episodeTitle) ? "rtl" : "ltr") : dir;
  const handle = c.member?.username ? `@${c.member.username}` : "";
  /* بديلُ الصورة حرفُ المعرّف اللاتينيّ — الحرفُ العربيُّ المعزول يُقرأ «i» في الصورة الصغيرة (مراجعةُ الوكيل)، و«L» إن لم يكن معرّف */
  const initial = (c.member?.username?.[0] ?? "L").toUpperCase();
  const qSize = c.quote ? quoteSize(c.quote.length) : 0;

  const [footer, nameT, handleT, initT, seT, showT, epT, cellT, quoteT, bigT, capT] = await Promise.all([
    shareFooter({ width: INNER, height: 96, cta: ar ? "رأيي في الحلقة" : "Episode review", icon: "star", rtl: ar }),
    c.member ? shapedText(c.member.name, { width: 420, size: 42, lineHeight: 1.2, maxLines: 1, color: FG, dir: latinOnly(c.member.name) ? "ltr" : dir, face: "app" }) : null,
    /* المعرّفُ حتى ٢٤ حرفاً (~٤٧٠ بهذا المقاس) — كلمةٌ واحدةٌ لا تُختصر بنقاط، فالصندوقُ يسعها كلَّها */
    c.member && handle ? shapedText(handle, { width: 480, size: 32, lineHeight: 1.2, maxLines: 1, color: MUTED, dir: "ltr", face: "app-regular" }) : null,
    c.member && !c.member.avatar ? shapedText(initial, { width: 80, size: 40, lineHeight: 1, maxLines: 1, color: Y, dir: "ltr", face: "app", align: "center" }) : null,
    shapedText(se, { width: textW, size: 34, lineHeight: 1.2, maxLines: 1, color: SOFT, dir, face: "app-regular" }),
    shapedText(c.show, { width: textW, size: 54, lineHeight: 1.25, maxLines: 1, color: FG, dir: latinOnly(c.show) ? "ltr" : dir, face: "app" }),
    c.episodeTitle ? shapedText(c.episodeTitle, { width: textW, size: 60, lineHeight: 1.15, maxLines: 2, color: FG, dir: tDir, face: "app" }) : null,
    only ? null : shapedText(String(r), { width: CELL, size: 80, lineHeight: 1, maxLines: 1, color: col.ink, dir: "ltr", face: "app", align: "center" }),
    c.quote ? shapedText(c.quote, { width: INNER - 21, size: qSize, lineHeight: 1.45, maxLines: 4, color: FG, dir: qRtl ? "rtl" : "ltr", face: "app", balance: true }) : null,
    only ? shapedText(String(r), { width: 180, size: 100, lineHeight: 1, maxLines: 1, color: col.ink, dir: "ltr", face: "app", align: "center" }) : null,
    only ? shapedText(ar ? "تقييمي للحلقة" : "My episode rating", { width: 560, size: 56, lineHeight: 1.2, maxLines: 1, color: FG, dir, face: "app" }) : null,
  ]);
  const img = (t: { src: string; width: number; height: number } | null | undefined, style: Record<string, unknown> = {}) =>
    t ? <img src={t.src} width={t.width} height={t.height} style={{ display: "flex", ...style }} /> : null;
  /* السطرُ بعرضه المستعمَل فيلتصق بجاره — والقصُّ من الطرف الذي رُسم منه: المرسومُ من اليمين يُزاح يساراً، والمرسومُ من اليسار
     (المعرّفُ، والاسمُ اللاتينيّ) يُقصّ كما هو. كان الاثنان يُزاحان فسقط المعرّفُ من البطاقة العربيّة */
  const tight = (t: { src: string; width: number; height: number; used: number } | null, rtl: boolean) =>
    t ? (
      <div style={{ display: "flex", width: Math.max(1, t.used), height: t.height, overflow: "hidden" }}>
        <img src={t.src} width={t.width} height={t.height} style={rtl ? { marginLeft: t.used - t.width } : {}} />
      </div>
    ) : null;
  const stars = (n: number, s: number) => (
    <div style={{ display: "flex", flexDirection: row, gap: 8 }}>
      {Array.from({ length: 10 }, (_, i) => (
        <svg key={i} width={s} height={s} viewBox="0 0 24 24">
          <path d={STAR} fill={i < n ? Y : "#292929"} />
        </svg>
      ))}
    </div>
  );

  return (
    <div style={{ width: W, height: EPISODE_REVIEW_CARD.height, display: "flex", backgroundColor: BG, position: "relative" }}>
      {c.art ? (
        <div style={{ position: "absolute", top: 0, left: 0, width: W, height: 1080, display: "flex" }}>
          <img src={c.art} width={W} height={1080} style={{ objectFit: "cover" }} />
        </div>
      ) : (
        <div style={{ position: "absolute", top: 0, left: 0, width: W, height: 900, display: "flex", backgroundImage: "radial-gradient(900px 600px at 80% 0%, rgba(255,212,0,0.13), rgba(5,5,5,0) 60%)" }} />
      )}
      {/* تذويبُ اللقطة في الأرضيّة: أعلاها أغمقُ قليلاً لشريط القصّة، ووسطُها صافٍ، وأسفلُها أسودُ قبل اسم المسلسل */}
      {c.art ? (
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: W,
            height: 1082,
            display: "flex",
            backgroundImage: "linear-gradient(180deg, rgba(5,5,5,0.55) 0%, rgba(5,5,5,0.15) 18%, rgba(5,5,5,0) 32%, rgba(5,5,5,0.35) 58%, rgba(5,5,5,0.85) 76%, #050505 92%)",
          }}
        />
      ) : null}

      {/* صاحبُ البطاقة — فوق اسم المسلسل */}
      {c.member ? (
        <div style={{ position: "absolute", top: META_TOP - 105, left: SIDE, width: INNER, height: 84, display: "flex", flexDirection: row, alignItems: "center", gap: 20 }}>
          <div style={{ width: 80, height: 80, borderRadius: 40, border: `4px solid ${Y}`, display: "flex", overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: "#181818" }}>
            {c.member.avatar ? <img src={c.member.avatar} width={72} height={72} style={{ objectFit: "cover" }} /> : img(initT)}
          </div>
          {tight(nameT, !!c.member && !latinOnly(c.member.name) && ar)}
          {tight(handleT, false)}
        </div>
      ) : null}

      {/* العملُ والحلقة · وخليّةُ التقييم في الطرف الآخر */}
      <div style={{ position: "absolute", top: META_TOP, left: SIDE, width: INNER, height: BOX_TOP - META_TOP - 20, display: "flex", flexDirection: row, alignItems: "flex-start", gap: 28 }}>
        <div style={{ width: textW, display: "flex", flexDirection: "column", alignItems: ar ? "flex-end" : "flex-start", gap: 2 }}>
          {img(seT)}
          {tight(showT, !latinOnly(c.show) && ar)}
          {tight(epT, tDir === "rtl")}
        </div>
        {only ? null : (
          <div style={{ width: CELL, height: CELL, borderRadius: 22, backgroundColor: col.bg, display: "flex", alignItems: "center", justifyContent: "center" }}>{img(cellT)}</div>
        )}
      </div>

      {/* الصندوقُ الثابت: الرأيُ، أو التقييمُ وحده */}
      <div style={{ position: "absolute", top: BOX_TOP, left: SIDE, width: INNER, height: BOX_H, display: "flex", alignItems: "center", justifyContent: "center" }}>
        {quoteT ? (
          <div style={{ width: INNER, display: "flex", flexDirection: qRtl ? "row-reverse" : "row", alignItems: "stretch", gap: 16 }}>
            <div style={{ width: 5, borderRadius: 3, backgroundColor: Y, display: "flex" }} />
            {img(quoteT)}
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 26 }}>
            <div style={{ display: "flex", flexDirection: row, alignItems: "center", gap: 30 }}>
              <div style={{ width: 180, height: 180, borderRadius: 22, backgroundColor: col.bg, display: "flex", alignItems: "center", justifyContent: "center" }}>{img(bigT)}</div>
              {tight(capT, ar)}
            </div>
            {stars(r, 50)}
          </div>
        )}
      </div>

      <div style={{ position: "absolute", top: 1480, left: SIDE, width: INNER, display: "flex" }}>{footer}</div>
    </div>
  );
}
