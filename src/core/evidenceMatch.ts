/**
 * ====== 🆕 T869 — **التأكّدُ من العمل بالأدلّة** (خالد ٨ ديسمبر: «لا يهمني ان ما تخطأ بمسلسل .. خصوصا اللي اسماءه متشابها مثل ذا اوفس»،
 * «اذا انت الاستيراد عرف ايت عمل من سنته او ممثلينه او دولته ما يحتاج تفتح قائمة له»، «اعتمد») ======
 *
 * لماذا: «قائمتي» في نتفليكس تعطي «SpongeBob SquarePants» بسنة ٢٠١١ (سنةُ أوّل موسمٍ عندها) والمسلسلُ بدأ ١٩٩٩ — فالمطابقةُ بالاسم
 * والسنة لم تجد شيئاً وبقي العملُ معلّقاً. والعكسُ أخطر: بلا سنةٍ يفوز الأشهرُ بين أعمالٍ باسمٍ واحد («The Office» الأمريكيّ
 * والبريطانيّ). فالقاعدةُ هنا: **كلُّ خطوةٍ تقلّل المرشّحين ولا تختار الأشهر**، ويُقبل العملُ حين يبقى مرشّحٌ واحد، وما بقي فيه أكثرُ
 * من واحدٍ بعد الخطوات كلِّها لا يُضاف وحده — يُعرض على العضو ليختار (`cands`).
 *
 * الترتيب (خالد «اعتمد»): الاسمُ والسنة · الاسمُ بلا سنة (ما بدأ بعد سنة المنصّة يُستبعد) · الممثّلون · لغةُ العمل الأصليّة.
 * نقيٌّ ومختبَر (`evidenceMatch.test.ts`)؛ قارئُه `strictResolve` في `lib/actions.ts`، والطلباتُ إلى TMDB هناك.
 */
import { normTitle } from "./nameMatch.ts";

/** مرشّحٌ اسمُه يطابق اسمَ المنصّة تماماً */
export interface EvCand {
  id: number;
  /** سنةُ بدء العمل في TMDB */
  year: number | null;
  /** لغتُه الأصليّة في TMDB (`original_language`) */
  lang: string | null;
}

/** ما تقوله المنصّةُ عن العمل غيرَ اسمه */
export interface EvFacts {
  year?: number | null;
  /** الممثّلون كما تكتبهم المنصّة، الأهمُّ أوّلاً */
  cast?: string[] | null;
  /** لغةُ العمل الأصليّة (شاهد: `contentOriginalLanguage`) */
  lang?: string | null;
  /** 🆕 سنةُ المنصّة ليست سنةَ بدء العمل بالضرورة (مسلسلُ نتفليكس: سنةُ أوّل موسمٍ عندها) — تستبعد ما بدأ بعدها ولا تختار وحدها */
  yearSoft?: boolean;
}

export type EvStep = "year" | "noyear" | "cast" | "lang";
export type EvVerdict = { pick: number; via: EvStep } | { left: number[] };

/** سماحُ السنة في «لم يبدأ بعد سنة المنصّة»: تواريخُ العرض تختلف بين البلدان، فيُقبل ما بدأ في السنة التالية لها */
export const EV_YEAR_SLACK = 1;
/** ممثّلو المنصّة المقارَنون — الأوائلُ وحدهم: آخرُ القائمة ضيوفٌ يتكرّرون بين الأعمال */
export const EV_CAST_PLATFORM = 6;
/** ممثّلو TMDB المقارَنون لكلِّ مرشّح */
export const EV_CAST_TMDB = 20;
/** أكثرُ ما يُسأل TMDB عن ممثّليه في عملٍ واحد — ما زاد عليه يُعرض للاختيار */
export const EV_MAX_CANDS = 6;

const okYear = (y: unknown): y is number => typeof y === "number" && Number.isInteger(y) && y > 1870 && y < 2200;

/**
 * الخطوتان بلا طلبٍ إضافيّ: **الاسمُ والسنة** (مرشّحٌ واحدٌ بسنة المنصّة) ثمّ **الاسمُ بلا سنة** (ما بقي بعد استبعاد ما بدأ بعد سنة
 * المنصّة). يعود `left`: المرشّحون الباقون لخطوة الممثّلين.
 */
export function narrowByYear(cands: EvCand[], year: number | null | undefined, soft = false): EvVerdict {
  const all = dedupe(cands);
  if (!all.length) return { left: [] };
  if (okYear(year)) {
    const same = all.filter((c) => c.year === year);
    /* سنةٌ ليّنةٌ لا تختار عملاً لأنّه بدأ فيها: مسلسلٌ آخرُ بالاسم نفسِه بدأ في سنة أوّل موسمٍ عند نتفليكس ليس هو (المراجعةُ المستقلّة) */
    if (same.length === 1 && !soft) return { pick: same[0].id, via: "year" };
    /* ما بدأ بعد سنة المنصّة ليس هو: المنصّةُ لا تعرض عملاً قبل أن يبدأ. وما لا سنةَ له في TMDB لا يُستبعد بها */
    const before = all.filter((c) => c.year == null || c.year <= year + EV_YEAR_SLACK);
    if (before.length === 1) return { pick: before[0].id, via: "noyear" };
    return { left: before.map((c) => c.id) };
  }
  if (all.length === 1) return { pick: all[0].id, via: "noyear" };
  return { left: all.map((c) => c.id) };
}

/** اسمُ ممثّلٍ للمقارنة — بلا تشكيلٍ ولا علاماتٍ ولا حالةِ حروف */
export const castKey = (s: string): string => normTitle(s);

/**
 * **الممثّلون**: يُقبل المرشّحُ الوحيدُ الذي يشارك المنصّةَ أكثرَ عددٍ من ممثّليها الأوائل، بفارقٍ عن الثاني — تعادلٌ أو لا مشتركَ
 * أصلاً ⇐ لا حكم. `castOf`: ممثّلو كلِّ مرشّحٍ في TMDB (غيابُه = لم يُقرأ، فلا يُحكم له ولا عليه).
 */
export function narrowByCast(left: number[], cast: string[] | null | undefined, castOf: ReadonlyMap<number, string[]>): EvVerdict {
  const mine = new Set((cast ?? []).slice(0, EV_CAST_PLATFORM).map(castKey).filter((k) => k.length >= 3));
  if (!mine.size || left.length < 2) return { left };
  const score = left.map((id) => {
    const theirs = castOf.get(id);
    if (!theirs) return { id, n: -1 };
    const set = new Set(theirs.slice(0, EV_CAST_TMDB).map(castKey));
    let n = 0;
    for (const k of mine) if (set.has(k)) n++;
    return { id, n };
  });
  const best = Math.max(...score.map((s) => s.n));
  if (best <= 0) return { left };
  const top = score.filter((s) => s.n === best);
  /* مرشّحٌ لم تُقرأ ممثّلوه قد يكون هو — فلا يُحكم لغيره وهو مجهول */
  if (top.length === 1 && !score.some((s) => s.n === -1)) return { pick: top[0].id, via: "cast" };
  return { left: top.length === 1 ? [top[0].id, ...score.filter((s) => s.n === -1).map((s) => s.id)] : top.map((s) => s.id) };
}

/** **لغةُ العمل الأصليّة**: مرشّحٌ واحدٌ بلغة المنصّة ⇐ هو. لغةٌ غائبةٌ في أحد الطرفين لا تستبعد شيئاً */
export function narrowByLang(left: number[], lang: string | null | undefined, cands: EvCand[]): EvVerdict {
  const want = (lang ?? "").trim().toLowerCase().slice(0, 2);
  if (!want || left.length < 2) return { left };
  const byId = new Map(cands.map((c) => [c.id, c]));
  const same = left.filter((id) => (byId.get(id)?.lang ?? "").toLowerCase() === want);
  if (same.length === 1 && left.every((id) => byId.get(id)?.lang)) return { pick: same[0], via: "lang" };
  return { left: same.length ? same : left };
}

/**
 * **الحكمُ كلُّه** بترتيب خالد. مرشّحٌ واحدٌ باسمه ⇐ هو، إلّا أن يكون بدأ بعد سنة المنصّة (عملٌ آخرُ بالاسم نفسِه لم يظهر في البحث).
 * وأكثرُ من مرشّح: **الممثّلون أوّلاً حين تعطيهم المنصّة** — سنةُ المنصّة للمسلسل قد تكون سنةَ آخر موسمٍ عندها لا سنةَ بدئه
 * (نتفليكس: «The Office (U.S.)» ٢٠١٢ والمسلسلُ ٢٠٠٥)، فلا تحكم السنةُ وحدها لمرشّحٍ يخالفه ممثّلوه. ثمّ السنة، ثمّ اللغة.
 * `castOf`: ممثّلو المرشّحين في TMDB — `null` حين لم يُطلبوا (المنصّةُ لم تعطِ ممثّلين، أو مرشّحٌ واحد).
 */
export function decideWork(cands: EvCand[], facts: EvFacts, castOf: ReadonlyMap<number, string[]> | null): EvVerdict {
  const all = dedupe(cands);
  if (!all.length) return { left: [] };
  if (all.length === 1) {
    const c = all[0];
    if (okYear(facts.year) && c.year != null && c.year > facts.year + EV_YEAR_SLACK) return { left: [c.id] };
    const sameYear = okYear(facts.year) && c.year === facts.year;
    /* مرشّحٌ وحيدٌ سنتُه غيرُ سنة المنصّة وممثّلوه لا يلتقون بممثّليها في شيء ⇐ قد يكون عملاً آخرَ بالاسم نفسِه لم يظهر في
       البحث: يُعرض ولا يُضاف. والحكمُ بقائمتين كافيتين وحدهما — الأسماءُ المعرّبةُ تُكتب بأكثرَ من صورة، فقائمةٌ قصيرةٌ لا تنفي */
    const theirs = castOf?.get(c.id);
    const mine = (facts.cast ?? []).slice(0, EV_CAST_PLATFORM).map(castKey).filter((k) => k.length >= 3);
    if (!sameYear && theirs && theirs.length >= 5 && mine.length >= 3) {
      const set = new Set(theirs.slice(0, EV_CAST_TMDB).map(castKey));
      if (!mine.some((k) => set.has(k))) return { left: [c.id] };
    }
    return { pick: c.id, via: sameYear ? "year" : "noyear" };
  }
  let ids = all.map((c) => c.id);
  if (castOf && facts.cast?.length) {
    const mine = new Set(facts.cast.slice(0, EV_CAST_PLATFORM).map(castKey).filter((k) => k.length >= 3));
    /* مرشّحٌ عُرف ممثّلوه ولا يلتقي بممثّلي المنصّة في أحد ⇒ ليس هو: يُستبعد قبل أيِّ خطوة — والسنةُ بعدها لا تختاره (المراجعةُ
       المستقلّة: كان يفوز بالسنة حين جُهل ممثّلو غيره). والحكمُ بثلاثة أسماءٍ من المنصّة فأكثر، كالمرشّح الوحيد */
    if (mine.size >= 3) {
      const contra = (id: number) => {
        const theirs = castOf.get(id);
        return !!theirs && theirs.length > 0 && !theirs.slice(0, EV_CAST_TMDB).some((n) => mine.has(castKey(n)));
      };
      ids = ids.filter((id) => !contra(id));
      if (!ids.length) return { left: all.map((c) => c.id) };
    }
    const v = narrowByCast(ids, facts.cast, castOf);
    if ("pick" in v) {
      /* الممثّلون حكموا — والسنةُ حارسٌ لا حَكَم: ما بدأ بعد سنة المنصّة لا يُقبل ولو شاركها ممثّلين — ولا يُنتقل حينها إلى
         السنة بين الباقين: الأدلّةُ تعارضت، فالعضوُ يختار (المراجعةُ المستقلّة) */
      const c = all.find((x) => x.id === v.pick);
      if (okYear(facts.year) && c?.year != null && c.year > facts.year + EV_YEAR_SLACK) return { left: ids };
      return v;
    }
    /* للممثّلين فائزٌ ومعه مرشّحٌ جُهل ممثّلوه: لا تفصل السنةُ بينهما — قد تختار المجهولَ ضدّ دليل الممثّلين */
    const shares = (id: number) => (castOf.get(id) ?? []).slice(0, EV_CAST_TMDB).some((n) => mine.has(castKey(n)));
    if (v.left.some((id) => !castOf.has(id)) && v.left.some(shares)) return { left: v.left };
    ids = v.left;
  }
  if (ids.length === 1) {
    const c = all.find((x) => x.id === ids[0]);
    if (c && !(okYear(facts.year) && c.year != null && c.year > facts.year + EV_YEAR_SLACK)) return { pick: c.id, via: "cast" };
    return { left: ids };
  }
  const y = narrowByYear(all.filter((c) => ids.includes(c.id)), facts.year, !!facts.yearSoft);
  if ("pick" in y) return y;
  return narrowByLang(y.left, facts.lang, all);
}

/**
 * الاسمُ بلا ما تضيفه المنصّة بين قوسين في آخره («The Office (U.S.)» · «Power Of Love (Arabic)») — يُجرَّب بعد الاسم كما هو.
 * `null`: لا قوسَ في آخره، أو لا يبقى بعده اسم.
 */
export function withoutTail(name: string): string | null {
  const t = name.trim();
  const m = /\s*[([][^()[\]]{1,30}[)\]]\s*$/.exec(t);
  if (!m) return null;
  const out = t.slice(0, m.index).trim();
  return normTitle(out).length >= 2 ? out : null;
}

function dedupe(cands: EvCand[]): EvCand[] {
  const seen = new Set<number>();
  return cands.filter((c) => (seen.has(c.id) ? false : (seen.add(c.id), true)));
}
