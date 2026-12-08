import { pickMatch, yearSign, type MatchEvidence } from "./positionMatch.ts";
import { normTitle } from "./nameMatch.ts";

/**
 * ====== 🆕 T848 — **احتياطُ الاستيراد: عملٌ لم يجده الاسم** (خالد ٨ ديسمبر «3 … ممكن تضيفها ك احتياط لها اذا ما عرفت عمل») ======
 *
 * المطابقةُ بالاسم (`searchByNameBoth`) تبقى كما هي، وهذا لا يعمل إلّا حين **لا تجد شيئاً**. الأسبابُ المعروفة أنّ الملفّ يكتب
 * الاسمَ بزيادةٍ لا يعرفها TMDB: سنةٌ بين قوسين («Dune (2021)»)، أو موسمٌ («The Office - Season 2»)، أو عنوانٌ فرعيٌّ بعد نقطتين.
 * فيُجرَّب الاسمُ بلا زيادته، **ولا يُقبل ما يجده إلّا بدليلٍ قويّ** — قاعدةُ مطابقة المنصّات نفسُها (`core/positionMatch`)
 * وأشدّ منها: المكتبةُ لا تشهد إلّا لاسمٍ مطابقٍ تماماً، فاسمٌ قريبٌ وحدَه لا يُدخل في المكتبة عملاً لم يُشاهَد.
 * ⚠️ **قطعُ العنوان الفرعيّ يسمّي عملاً آخر غالباً** (المراجعةُ المستقلّة): «Star Wars: Andor» ⇐ «Star Wars» سلسلةٌ أخرى يتابعها
 * العضو، و«Alien: Romulus» ⇐ «Alien» ١٩٧٩. أمّا السنةُ والموسمُ فيسمّيان العملَ نفسَه. فما جاء من قطعٍ (`cut`) لا يكفيه دليلٌ
 * واحد: الفيلمُ مطابقٌ وسنتُه تؤكّده، والمسلسلُ مطابقٌ وفي مكتبته معاً.
 * ⚠️ **سنةُ المسلسل لا ترفع مرشّحاً** (كما في مواضع المنصّات): الملفّاتُ تكتب سنةَ الموسم أو المشاهدة أحياناً، لا سنةَ العرض الأوّل.
 */

/** `cut`: الاسمُ قُطع عند عنوانٍ فرعيّ — شرطُه أشدّ (أعلاه) */
export type RescueQuery = { name: string; year?: number; cut?: true };

/** سنةٌ معقولة — مدى `partialExtra` نفسُه */
const okYear = (y: number) => Number.isInteger(y) && y > 1870 && y < 2200;

/** زياداتُ الملفّات في آخر الاسم: الموسمُ بأشكاله (الإنجليزيّة والعربيّة والرمز) */
/* `\b` قبل «S02»: بدونه يصير «Iris2» «Iri» */
const SEASON_TAIL = /\s*(?:[-–—:,]\s*)?(?:season|series|saison|temporada|staffel|الموسم|موسم)\s*[\d٠-٩]+\s*$|\s*(?:[-–—:,]\s*)?\bs\d{1,2}(?:\s*e\d{1,3})?\s*$/i;
/** سنةٌ بين قوسين في آخره: «(2021)» · «[2021]» */
const YEAR_TAIL = /\s*[([]\s*(\d{4})\s*[)\]]\s*$/;
/** فاصلُ العنوان الفرعيّ: «:» أو « - » أو « – » */
const SUBTITLE_SEP = /\s*(?::|\s[-–—]\s)\s*/g;

/**
 * الأسماءُ البديلةُ للبحث، **بلا الاسم الأصليّ** (المطابقةُ القائمة جرّبته)، وبالسنة إن ظهرت في الاسم ولم تُعطَ.
 * ثلاثةٌ على الأكثر — كلُّ اسمٍ بحثان في TMDB.
 */
export function nameVariants(name: string, year?: number): RescueQuery[] {
  const original = name.trim();
  const out: RescueQuery[] = [];
  const push = (n: string, y?: number, cut?: true) => {
    const t = n.trim();
    if (t.length < 2 || normTitle(t) === normTitle(original) || !normTitle(t)) return;
    if (out.some((q) => normTitle(q.name) === normTitle(t) && q.year === y)) return;
    out.push({ name: t, ...(y && okYear(y) ? { year: y } : {}), ...(cut ? { cut } : {}) });
  };
  let y = year && okYear(year) ? year : undefined;
  /* السنةُ والموسمُ بأيِّ ترتيب («The Office (2005) - Season 2»): يُنزعان حتى لا يتغيّر شيء */
  let noSeason = original;
  for (let prev = ""; prev !== noSeason; ) {
    prev = noSeason;
    const ym = YEAR_TAIL.exec(noSeason);
    if (ym) {
      noSeason = noSeason.slice(0, ym.index);
      y = y ?? Number(ym[1]);
    }
    noSeason = noSeason.replace(SEASON_TAIL, "");
  }
  push(noSeason, y);
  /* من الأطول إلى الأقصر: «Mission: Impossible - Dead Reckoning» ⇐ «Mission: Impossible» ثمّ «Mission» — فالعنوانُ الفرعيُّ
     الأخير يسقط أوّلاً، ولا يُقفز إلى كلمةٍ عامّةٍ قبل الاسم الذي يعرفه TMDB */
  const cuts = [...noSeason.matchAll(SUBTITLE_SEP)].map((m) => m.index ?? 0).filter((i) => i > 0);
  for (const at of cuts.reverse()) push(noSeason.slice(0, at), y, true);
  return out.slice(0, 3);
}

/** مرشّحٌ من بحث اسمٍ بديل: `exact` يطابق الاسمَ المنظَّف تماماً */
export type RescueCandidate = { id: number; exact: boolean; year: number | null };

/**
 * الفائزُ أو `null`. كلُّ مرشّحٍ هنا **ليس اختيارَ النظام القائم** (فالنظامُ لم يجد شيئاً) — فيُعطى موقعاً بعد الأوّل، فلا يفوز
 * إلّا بدليلٍ قويّ (`strongEvidence` داخل `pickMatch`). والمناقَضُ (فيلمٌ بسنةٍ بعيدة) يسقط ولو طابق اسمُه.
 */
export function rescuePick(cands: RescueCandidate[], opts: { media: "tv" | "movie"; year?: number; library: ReadonlySet<number>; cut?: boolean }): number | null {
  const evidence: MatchEvidence[] = cands.map((c, i) => ({
    rank: i + 1,
    exact: c.exact,
    /* المكتبةُ تشهد لاسمٍ مطابقٍ وحدَه: «Star Wars» الذي يتابعه ليس دليلاً على أنّ «Star Wars: Andor» هو هو */
    inLibrary: c.exact && opts.library.has(c.id),
    episode: null,
    runtime: null,
    year: opts.media === "tv" ? null : yearSign(opts.year, c.year, "movie"),
    onPlatform: null,
    altName: null,
  }));
  /* القطعُ يلزمه الدليلان معاً — ومن لا يبلغهما لا يدخل المفاضلةَ أصلاً (فلا يفوز بغيرهما) */
  const allowed = opts.cut ? evidence.filter((e) => e.exact && (opts.media === "movie" ? e.year === "yes" : e.inLibrary)) : evidence;
  const i = pickMatch(allowed);
  return i == null ? null : allowed[i].rank - 1;
}
