/* eslint-disable @next/next/no-img-element, jsx-a11y/alt-text -- صورةٌ يرسمها satori على الخادم: لا `next/image` ولا قارئَ شاشة */
import "server-only";

import { shareFooter } from "@/lib/shareFooter";
import { shapedText } from "@/lib/reviewCard";
import { layoutMap, ratingColor, RATING_SCALE, type MapRow } from "@/core/episodeMap";
import type { Locale } from "@/core/i18n";

/**
 * ====== 🆕 T782 — بطاقةُ «رأيي في … حلقة حلقة» (أحمد ٥ ديسمبر: «٢ نعم بشرط إظهار التقييمات» ثمّ «١أ» تقييمي أنا، والألوانُ
 * «اخضر ١٠ و ١ احمر و ٥ برتقالي») ======
 *
 * **١٠٨٠×١٩٢٠** بمنطقة الأمان: الرأسُ من ٢٧٠ والذيلُ قبل ١٥٨٠. صاحبُ البطاقة، ثمّ الملصقُ والعنوانُ وسطرُ «شاهدت … · قيّمت …»،
 * ثمّ الخريطة: لكلِّ موسمٍ صفُّ خانات — المقيّمةُ بلون درجتها ورقمِها، والمشاهَدةُ بلا تقييمٍ رماديّة، والباقيةُ إطارٌ فارغ —
 * ثمّ مسطرةُ ١ → ١٠. الخاناتُ تُقسَم على المساحة (`layoutMap`): المسلسلُ القصير خاناتٌ طويلة، والطويلُ يلتفّ، وما لا تسعه
 * البطاقةُ يُقصّ حول التقييمات. كلُّ النصوص مساراتٌ مُشكَّلة (`shapedText`) — لا نصَّ خامّاً في `satori`.
 */
export const EPISODE_CARD = { width: 1080, height: 1920 };
const W = EPISODE_CARD.width;
const SIDE = 64;
const INNER = W - SIDE * 2;
const Y = "#FFD400";
const FG = "#F7F7F7";
const MUTED = "#A0A0A0";
const PAD = 24;
const GAP = 10;
const LABEL = 70;
const GRID_TOP = 760;
const GRID_H = 600;

export type EpisodeCardInput = {
  locale: Locale;
  name: string;
  username: string | null;
  avatar: string | null;
  poster: string | null;
  title: string;
  /** «شاهدت 41 من 63 حلقة · قيّمت 19» */
  line: string;
  rows: MapRow[];
};

export async function episodeCardElement(c: EpisodeCardInput) {
  const ar = c.locale !== "en";
  const dir = ar ? "rtl" : "ltr";
  const row = ar ? "row-reverse" : "row";
  const handle = c.username ? `@${c.username}` : "";
  const PW = 210;
  const PH = 315;
  const textW = INNER - PW - 36;
  const lay = layoutMap(c.rows, { width: INNER - PAD * 2, height: GRID_H - PAD * 2, gap: GAP, label: LABEL });
  const head = ar ? `رأيي في ${c.title} حلقة حلقة` : `My take on ${c.title}, episode by episode`;
  const numSize = Math.max(18, Math.min(30, Math.floor(Math.min(lay.cellW, lay.cellH) * 0.5)));
  /* أرقامُ الخانات: عشرةُ أرقامٍ ممكنة بحبرين — تُرسم مرّةً لكلِّ (رقم · حبر) */
  const used = new Set<number>();
  for (const l of lay.lines) for (const cell of l.cells) if (cell.state === "rated" && cell.rating != null) used.add(Math.max(1, Math.min(10, Math.round(cell.rating))));
  const usedList = [...used];
  const seasonsShown = [...new Set(lay.lines.filter((l) => l.first).map((l) => l.season))];
  /* موسمٌ التفّ أسطراً (أنميٌّ طويل): كلُّ سطرٍ بعد الأوّل يحمل رقمَ أوّل حلقةٍ فيه، فيُعرف أين يقف القارئ من المئات */
  const contLines = lay.lines.filter((l) => !l.first).map((l) => l.cells[0]?.episode ?? 0);

  const [footer, nameT, handleT, headT, lineT, oneT, tenT, noneT, ...rest] = await Promise.all([
    shareFooter({ width: INNER, height: 96, cta: ar ? "رأيي حلقة حلقة" : "Episode ratings", icon: "star", rtl: ar }),
    shapedText(c.name, { width: 620, size: 42, lineHeight: 1.2, maxLines: 1, color: FG, dir, face: "app" }),
    handle ? shapedText(handle, { width: 620, size: 32, lineHeight: 1.2, maxLines: 1, color: MUTED, dir, face: "app-regular" }) : null,
    shapedText(head, { width: textW, size: 60, lineHeight: 1.2, maxLines: 3, color: FG, dir, face: "app" }),
    shapedText(c.line, { width: textW, size: 32, lineHeight: 1.3, maxLines: 2, color: MUTED, dir, face: "app-regular" }),
    shapedText("1", { width: 40, size: 28, lineHeight: 1, maxLines: 1, color: MUTED, dir: "ltr", face: "app", align: "center" }),
    shapedText("10", { width: 50, size: 28, lineHeight: 1, maxLines: 1, color: MUTED, dir: "ltr", face: "app", align: "center" }),
    shapedText(ar ? "بلا تقييم" : "Not rated", { width: 200, size: 28, lineHeight: 1.2, maxLines: 1, color: MUTED, dir, face: "app-regular" }),
    ...usedList.map((n) => shapedText(String(n), { width: 60, size: numSize, lineHeight: 1, maxLines: 1, color: ratingColor(n).ink, dir: "ltr", face: "app", align: "center" })),
    ...seasonsShown.map((s) => shapedText(ar ? `م${s}` : `S${s}`, { width: LABEL, size: 28, lineHeight: 1, maxLines: 1, color: "#D6D6D6", dir, face: "app" })),
    ...contLines.map((n) => shapedText(String(n), { width: LABEL, size: 20, lineHeight: 1, maxLines: 1, color: MUTED, dir, face: "app-regular" })),
  ]);
  const numT = new Map(usedList.map((n, i) => [n, rest[i]]));
  const labelT = new Map(seasonsShown.map((s, i) => [s, rest[usedList.length + i]]));
  const contT = rest.slice(usedList.length + seasonsShown.length);
  let contI = 0;
  const img = (t: { src: string; width: number; height: number } | null | undefined, style: Record<string, unknown> = {}) =>
    t ? <img src={t.src} width={t.width} height={t.height} style={{ display: "flex", ...style }} /> : null;
  const gridH = lay.lines.length * lay.cellH + GAP * Math.max(0, lay.lines.length - 1) + PAD * 2;
  const stops = Array.from({ length: 10 }, (_, i) => RATING_SCALE[i + 1].bg).join(", ");

  return (
    <div style={{ width: W, height: EPISODE_CARD.height, display: "flex", backgroundColor: "#050505", position: "relative" }}>
      <div style={{ position: "absolute", top: 0, left: 0, width: W, height: 900, display: "flex", backgroundImage: "radial-gradient(900px 600px at 80% 0%, rgba(255,212,0,0.13), rgba(5,5,5,0) 60%)" }} />

      {/* الرأس: صاحبُ البطاقة */}
      <div style={{ position: "absolute", top: 270, left: SIDE, width: INNER, display: "flex", flexDirection: row, alignItems: "center", gap: 22 }}>
        <div style={{ width: 96, height: 96, borderRadius: 48, border: `5px solid ${Y}`, display: "flex", overflow: "hidden", backgroundColor: "#181818" }}>
          {c.avatar ? <img src={c.avatar} width={86} height={86} style={{ objectFit: "cover" }} /> : null}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 4, alignItems: ar ? "flex-end" : "flex-start" }}>
          {img(nameT)}
          {img(handleT)}
        </div>
      </div>

      {/* الملصقُ والعنوانُ وسطرُ الأرقام */}
      <div style={{ position: "absolute", top: 410, left: SIDE, width: INNER, display: "flex", flexDirection: row, alignItems: "center", gap: 36 }}>
        <div style={{ width: PW, height: PH, borderRadius: 22, overflow: "hidden", display: "flex", border: "3px solid rgba(255,255,255,0.12)", backgroundColor: "#111111" }}>
          {c.poster ? <img src={c.poster} width={PW} height={PH} style={{ objectFit: "cover" }} /> : null}
        </div>
        <div style={{ width: textW, display: "flex", flexDirection: "column", gap: 16, alignItems: ar ? "flex-end" : "flex-start" }}>
          {img(headT)}
          {img(lineT)}
        </div>
      </div>

      {/* الخريطة */}
      <div
        style={{
          position: "absolute",
          top: GRID_TOP,
          left: SIDE,
          width: INNER,
          height: gridH,
          display: "flex",
          flexDirection: "column",
          gap: GAP,
          padding: PAD,
          borderRadius: 28,
          border: "2px solid #292929",
          backgroundColor: "#0b0b0b",
        }}
      >
        {lay.lines.map((l, li) => (
          <div key={li} style={{ display: "flex", flexDirection: row, alignItems: "center", gap: GAP, height: lay.cellH }}>
            <div style={{ width: LABEL - GAP, height: lay.cellH, display: "flex", alignItems: "center", justifyContent: ar ? "flex-end" : "flex-start" }}>{l.first ? img(labelT.get(l.season)) : img(contT[contI++])}</div>
            {l.cells.map((cell, ci) => {
              const base = { width: lay.cellW, height: lay.cellH, borderRadius: Math.min(14, Math.round(lay.cellW * 0.22)), display: "flex", alignItems: "center", justifyContent: "center" } as const;
              if (cell.state === "rated" && cell.rating != null) {
                const n = Math.max(1, Math.min(10, Math.round(cell.rating)));
                return (
                  <div key={ci} style={{ ...base, backgroundColor: ratingColor(n).bg }}>
                    {img(numT.get(n))}
                  </div>
                );
              }
              if (cell.state === "watched") return <div key={ci} style={{ ...base, backgroundColor: "#262626" }} />;
              return <div key={ci} style={{ ...base, border: "3px solid #2a2a2a" }} />;
            })}
          </div>
        ))}
      </div>

      {/* المسطرة: ١ → ١٠، و«بلا تقييم» */}
      <div style={{ position: "absolute", top: GRID_TOP + gridH + 34, left: SIDE, width: INNER, display: "flex", flexDirection: row, alignItems: "center", gap: 16 }}>
        {img(oneT)}
        <div style={{ flexGrow: 1, height: 22, borderRadius: 11, display: "flex", backgroundImage: `linear-gradient(${ar ? "270deg" : "90deg"}, ${stops})` }} />
        {img(tenT)}
        <div style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: "#262626", display: "flex", marginLeft: 10, marginRight: 10 }} />
        {img(noneT)}
      </div>

      <div style={{ position: "absolute", top: 1480, left: SIDE, width: INNER, display: "flex" }}>{footer}</div>
    </div>
  );
}
