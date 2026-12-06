/**
 * ====== 🆕 T782 — خريطةُ «رأيي حلقة حلقة» ولونُ التقييم ======
 *
 * أحمد ٥ ديسمبر ٢٠٢٦: «اعمل مقترح ثاني اخضر ١٠ و ١ احمر و ٥ برتقالي» ثمّ «١ أ» — **عشرُ درجاتٍ لا سبعُ تسميات**:
 * الأخضرُ جيّدٌ والأحمرُ سيّئ بلا شرح، فتكفي البطاقةَ مسطرةٌ واحدة من ١ إلى ١٠ بدل قائمة أسماء. والدرجةُ لتقييم
 * صاحب البطاقة (IMDb في صفحات التطبيق يبقى بلونه، «فقط IMDB … مثل قبل»). 🆕 T792 — وبطاقةُ «تقييم IMDb حلقة حلقة» تلبس المسطرةَ
 * نفسَها: البطاقتان تُقرآن بعينٍ واحدة.
 *
 * والخريطةُ حسابٌ بلا رسم: لكلِّ موسمٍ صفٌّ من خانات (مقيّمة · شاهدها بلا تقييم · لم يشاهدها)، يقرؤها راسمُ البطاقة.
 */

/**
 * من ١ (أحمر) إلى ١٠ (أخضر)، و٥ برتقاليّ — الحبرُ فوق كلِّ لونٍ بتباينٍ يُقرأ.
 * 🆕 T792 (أحمد ٦ ديسمبر بلقطة مرجع: «نحسّن الألوان، ألوانٌ قريبةٌ من بعض، و٩ فما فوق تُكتب بالأبيض» ثمّ «لا تستخدم الأزرق»):
 * سلّمُنا نفسُه بدرجاتٍ أقرب، والقمّةُ أخضرُ أغمق لا لونٌ جديد؛ و٩ و١٠ حبرُهما أبيض كأحمر الأسفل.
 */
export const RATING_SCALE: Record<number, { bg: string; ink: string }> = {
  1: { bg: "#9e1f2a", ink: "#ffffff" },
  2: { bg: "#c4302f", ink: "#ffffff" },
  3: { bg: "#d9482c", ink: "#ffffff" },
  4: { bg: "#e8692a", ink: "#0b0b0b" },
  5: { bg: "#f0952b", ink: "#0b0b0b" },
  6: { bg: "#e8c232", ink: "#0b0b0b" },
  7: { bg: "#9bcb3c", ink: "#0b0b0b" },
  8: { bg: "#3fbf5f", ink: "#0b0b0b" },
  9: { bg: "#178a43", ink: "#ffffff" },
  10: { bg: "#0e6a33", ink: "#ffffff" },
};

/**
 * لونُ تقييمٍ من ١٠ — **بأرضيّة الرقم لا بتقريبه** (🆕 T792): 8.6 درجةُ ٨ و9.0–9.5 درجةُ ٩، وإلّا ارتفعت 8.6 إلى لون ٩
 * فاختلطت «الممتازة» بـ«الرائعة» في بطاقة IMDb. والقمّةُ (٩٫٦ فما فوق، و١٠ في تقييمي) درجةُ ١٠. يُحصر بين ١ و١٠.
 */
export function ratingColor(r: number): { bg: string; ink: string } {
  const k = r >= 9.6 ? 10 : Math.max(1, Math.min(9, Math.floor(r)));
  return RATING_SCALE[k];
}

export type MapCell = { episode: number; state: "rated" | "watched" | "unwatched"; rating: number | null };
export type MapRow = { season: number; cells: MapCell[] };

/**
 * صفوفُ الخريطة: المواسمُ المبثوثةُ بترتيبها (الخاصّاتُ — الموسم ٠ — خارجها كالعدّاد)، وكلُّ حلقةٍ بُثّت خانة.
 * `watched` و`ratings` بمفتاح «موسم:حلقة» (`episodeKey`). حلقةٌ قُيّمت ولم تُؤشَّر تُعدّ مقيّمة: التقييمُ أقوى الأثرين.
 */
export function episodeMapRows(
  seasons: readonly { season_number: number; aired: number; first_episode?: number | null }[],
  watched: ReadonlySet<string>,
  ratings: ReadonlyMap<string, number>,
): MapRow[] {
  return seasons
    .filter((s) => s.season_number > 0 && s.aired > 0)
    .map((s) => {
      const first = s.first_episode ?? 1;
      const cells: MapCell[] = Array.from({ length: s.aired }, (_, i) => {
        const ep = first + i;
        const key = `${s.season_number}:${ep}`;
        const r = ratings.get(key);
        if (typeof r === "number") return { episode: ep, state: "rated", rating: r };
        return { episode: ep, state: watched.has(key) ? "watched" : "unwatched", rating: null };
      });
      return { season: s.season_number, cells };
    });
}

/**
 * مقاسُ الخانة في البطاقة: عرضٌ ثابتٌ يتّسع لـ`perRow` خانة، وارتفاعٌ يقسم المساحةَ على الأسطر — والموسمُ الطويل يلتفّ أسطراً.
 * عملٌ لا تسعه البطاقةُ (أنميٌّ بمئات الحلقات) يُقصّ إلى الأسطر التي فيها تقييماتُه وما حولها (`window`)، فلا تصغر الخاناتُ
 * إلى نقاطٍ لا تُقرأ.
 */
export function layoutMap(rows: MapRow[], o: { width: number; height: number; gap: number; label: number }) {
  const widest = Math.max(1, ...rows.map((r) => r.cells.length));
  const MIN_H = 26;
  const maxLines = Math.max(1, Math.floor((o.height + o.gap) / (MIN_H + o.gap)));
  const split = (perRow: number) =>
    rows.flatMap((r) => {
      const out: { season: number; first: boolean; cells: MapCell[] }[] = [];
      for (let i = 0; i < r.cells.length; i += perRow) out.push({ season: r.season, first: i === 0, cells: r.cells.slice(i, i + perRow) });
      return out;
    });
  /* ١٣ أو ٢٦ في السطر: أيُّهما يعطي خانةً أقربَ إلى العرض المريح (أعرضَ قليلاً من ارتفاعها) دون أن يقصّ شيئاً —
     مراجعةُ T782: مواسمُ ١٤–٢٦ حلقة كانت تأخذ ٢٦ فتصير الخانةُ عموداً ضيّقاً طويلاً لا يسع رقمَها، والمساحةُ تحتها فارغة */
  const fit = (perRow: number) => {
    const ls = split(perRow);
    const w = Math.floor((o.width - o.label - o.gap * (perRow - 1)) / perRow);
    const h = Math.max(MIN_H, Math.min(92, Math.floor((o.height - o.gap * (ls.length - 1)) / ls.length)));
    return { perRow, lines: ls, fits: ls.length <= maxLines, score: Math.abs(Math.log(w / h / 1.3)) };
  };
  const options = widest <= 13 ? [fit(13)] : [fit(13), fit(26)];
  const fitting = options.filter((x) => x.fits).sort((a, b) => a.score - b.score);
  const pick = fitting[0] ?? options[options.length - 1];
  const perRow = pick.perRow;
  const lines = pick.lines;
  let shown = lines;
  let cut = false;
  if (lines.length > maxLines) {
    /* نافذةٌ حول التقييمات: من أوّل سطرٍ فيه تقييمٌ (أو أوّل سطرٍ شوهد منه) بقدر ما يسع */
    const firstRated = lines.findIndex((l) => l.cells.some((c) => c.state === "rated"));
    const firstSeen = lines.findIndex((l) => l.cells.some((c) => c.state !== "unwatched"));
    const start = Math.max(0, Math.min(lines.length - maxLines, firstRated >= 0 ? firstRated : Math.max(0, firstSeen)));
    shown = lines.slice(start, start + maxLines).map((l, i) => (i === 0 ? { ...l, first: true } : l));
    cut = true;
  }
  const cellW = Math.floor((o.width - o.label - o.gap * (perRow - 1)) / perRow);
  const cellH = Math.max(MIN_H, Math.min(92, Math.floor((o.height - o.gap * (shown.length - 1)) / shown.length)));
  return { perRow, cellW, cellH, lines: shown, cut };
}
