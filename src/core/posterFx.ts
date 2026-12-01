/**
 * ====== 🆕 T690 — فلاترُ ملصقات الملفّ (أحمد ٢ ديسمبر: «كثير يحبون يعملون طقم و يختارون بوسترات ابيض و اسود او بوسترات فيها نار»
 * — «٣أ» يراها الزائر · «٤أ» في الملفّ وحدَه) ======
 *
 * 🔑 **فلترٌ لكلّ نوع**: أفلامٌ · مسلسلات · أنمي — من صنع «طقماً» يريد أفلامَه بالأبيض والأسود وأنميه ناريّاً.
 * ⚡ **ولا صورةَ تُعالج** (شرطُه: «اهم شي ما يأثر على سرعه الاداء»): الفلترُ طبقةُ مزجٍ لونيّ واحدةٌ فوق الملصق يرسمها معالجُ
 * الرسوميّات (`mixBlendMode` في التطبيق · `mix-blend-mode` في الويب) — لا تنزيلَ ثانياً ولا ذاكرةَ صورٍ إضافيّة.
 * ⚠️ **ولا `filter: grayscale` في التطبيق**: على الآيفون يلفّ كلَّ ملصقٍ بحاويةِ SwiftUI (`RCTViewComponentView` في RN 0.88) — ثقيلٌ
 * في صفٍّ من مئة ملصق. المزجُ طبقةُ `CALayer` عاديّة.
 * يُحفظ في `profile_prefs.posterFx` — العمودُ العامُّ الذي يقرؤه الزائرُ أصلاً، فلا هجرة.
 */

export const POSTER_FX = ["none", "mono", "fire", "ice", "sepia"] as const;
export type PosterFxKind = (typeof POSTER_FX)[number];
export type PosterFxType = "movie" | "tv" | "anime";
export type PosterFx = Record<PosterFxType, PosterFxKind>;

export const NO_POSTER_FX: PosterFx = { movie: "none", tv: "none", anime: "none" };

/**
 * طبقةُ المزج لكلّ فلتر — لونٌ واحدٌ ووضعُ مزجٍ واحد:
 * `saturation` بلونٍ رماديّ يسلب اللونَ ويُبقي الضوءَ (أبيضُ وأسود) · `color` بلونٍ مشبَّع يصبغ الملصقَ بدرجاته ويُبقي ضوءه.
 */
export const POSTER_FX_LAYER: Record<Exclude<PosterFxKind, "none">, { color: string; blend: "saturation" | "color" }> = {
  mono: { color: "#808080", blend: "saturation" },
  fire: { color: "#ff5a1f", blend: "color" },
  ice: { color: "#3d9bff", blend: "color" },
  sepia: { color: "#a0703c", blend: "color" },
};

export function sanitizePosterFx(raw: unknown): PosterFx | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const o = raw as Record<string, unknown>;
  const one = (k: PosterFxType): PosterFxKind => ((POSTER_FX as readonly string[]).includes(o[k] as string) ? (o[k] as PosterFxKind) : "none");
  const out: PosterFx = { movie: one("movie"), tv: one("tv"), anime: one("anime") };
  return out.movie === "none" && out.tv === "none" && out.anime === "none" ? undefined : out;
}

/** أيُّ فلترٍ لهذا الملصق — الأنمي بقائمة الملفّ نفسِه (مسلسلٌ في قسم الأنمي)، وإلّا نوعُه */
export function posterFxOf(fx: PosterFx | null | undefined, kind: "tv" | "movie", anime: boolean): PosterFxKind {
  if (!fx) return "none";
  return kind === "movie" ? fx.movie : anime ? fx.anime : fx.tv;
}

/**
 * 🆕 T690 — **فلاترُ الملفّ في الويب**: CSS يُحقن في صفحة الملفّ وحدها — طبقةُ `::after` بمزجٍ واحدٍ فوق صندوق الملصق
 * (`.poster-box` في `PosterCard`)، والنوعُ من رابط البطاقة (`/movie/…` · `/show/…`)، والأنمي بمعرّفاته من قائمة الملفّ (سقفُ ٣٠٠).
 * القيمُ كلُّها من جدولٍ ثابتٍ هنا ومعرّفاتٍ رقميّة — لا نصَّ من مستخدمٍ يدخل الـCSS.
 */
export function posterFxCss(fx: PosterFx | null | undefined, animeIds: number[], scope = "[data-pfx]"): string {
  if (!fx) return "";
  const layer = (k: PosterFxKind) =>
    k === "none" ? "content:none" : `content:"";position:absolute;inset:0;pointer-events:none;background:${POSTER_FX_LAYER[k].color};mix-blend-mode:${POSTER_FX_LAYER[k].blend}`;
  const rule = (sel: string, k: PosterFxKind) => `${sel}{${layer(k)}}`;
  const out = [`${scope} .poster-box{isolation:isolate}`];
  if (fx.movie !== "none") out.push(rule(`${scope} a[href^="/movie/"] .poster-box::after`, fx.movie));
  if (fx.tv !== "none") out.push(rule(`${scope} a[href^="/show/"] .poster-box::after`, fx.tv));
  if (fx.anime !== fx.tv) {
    const ids = [...new Set(animeIds.filter((n) => Number.isInteger(n) && n > 0))].slice(0, 300);
    if (ids.length) {
      const sel = ids.map((n) => `${scope} a[href="/show/${n}"] .poster-box::after,${scope} a[href^="/show/${n}?"] .poster-box::after`).join(",");
      out.push(rule(sel, fx.anime));
    }
  }
  return out.join("");
}
