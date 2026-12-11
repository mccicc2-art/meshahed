import type { Dict } from "./i18n";

/**
 * ====== 🆕 T929 — حجمُ الدور وسطرُه (أحمد ١١ ديسمبر «١أ») ======
 *
 * **الشكوى** (لقطتُه لصفحة جوني ديب): أوّلُ أعماله Family Guy وKing of the Hill وGreat Performances — حلقةٌ واحدةٌ ضيفاً أو صوتاً
 * في كلٍّ منها. الترتيبُ كان بشهرة العمل في TMDB، والمسلسلُ الطويلُ أشهرُ من أيّ فيلم، فيتقدّم ظهورٌ عابرٌ على Pirates of the
 * Caribbean. **الترتيبُ الآن بحجم دوره فيه ثمّ بشهرة العمل** — في البحث (تحت الفنان) وفي صفحته.
 *
 * درجاتٌ ثلاث (الأصغرُ أكبرُ دوراً):
 *  ٠ — بطولةٌ أو صناعة: من الأربعة الأوائل في طاقم الفيلم، أو ستُّ حلقاتٍ فأكثر في المسلسل، أو إخراجُ الفيلم، أو ابتكارُ المسلسل،
 *      أو إخراجُ ثلاث حلقاتٍ فأكثر.
 *  ١ — دورٌ مساعد: حتى الحادي عشر في الفيلم، أو ثلاثُ حلقاتٍ إلى خمس، أو الكتابة، أو إخراجُ حلقةٍ أو حلقتين.
 *  ٢ — ظهورٌ عابر: حلقةٌ أو حلقتان، أو آخرُ الطاقم، أو «بنفسه»، أو الإنتاجُ وحده.
 *
 * والبرامجُ (توك شو · واقع · أخبار) آخرَ «الكل» كما كانت (T602) — ليست أدواراً.
 */

/** ما يُعرف عن عمله في عملٍ واحد — يُجمع من `cast` و`crew` معاً (من مثّل وأخرج له سطران في TMDB) */
export type WorkRole = {
  /** اسمُ الشخصيّة كما في TMDB (`Jack Sparrow`، `Self - Guest`) */
  character: string | null;
  /** حلقاتُه في المسلسل ممثّلاً (`episode_count`) */
  episodes: number | null;
  /** ترتيبُه في طاقم الفيلم (`order`، ٠ أوّلُ الأسماء) */
  order: number | null;
  acted: boolean;
  directed: boolean;
  /** حلقاتٌ أخرجها في المسلسل */
  directedEpisodes: number | null;
  created: boolean;
  wrote: boolean;
  produced: boolean;
};

export const NO_ROLE: WorkRole = { character: null, episodes: null, order: null, acted: false, directed: false, directedEpisodes: null, created: false, wrote: false, produced: false };

const SELF = /^(?:self|himself|herself|themselves|narrator \(self\))(?=\W|$)/i;

function isSelf(character: string | null): boolean {
  return !!character && SELF.test(character.trim());
}

/** الدرجةُ ٠–٢ (انظر رأسَ الملفّ). `kind` نوعُ العمل */
export function roleTier(kind: "movie" | "tv", r: WorkRole): 0 | 1 | 2 {
  let best: 0 | 1 | 2 = 2;
  const take = (n: 0 | 1 | 2) => {
    if (n < best) best = n;
  };
  if (kind === "movie" && r.directed) take(0);
  if (kind === "tv" && r.created) take(0);
  if (kind === "tv" && r.directed) take((r.directedEpisodes ?? 1) >= 3 ? 0 : 1);
  if (r.wrote) take(1);
  if (r.acted && !isSelf(r.character)) {
    if (kind === "movie") {
      const o = r.order ?? 6;
      take(o <= 3 ? 0 : o <= 10 ? 1 : 2);
    } else {
      const e = r.episodes ?? 1;
      take(e >= 6 ? 0 : e >= 3 ? 1 : 2);
    }
  }
  return best;
}

/**
 * سطرُ الدور تحت العمل: «بدور جاك سبارو» · «بدور ضيف · حلقة واحدة» · «إخراج» · «بنفسه · حلقتان».
 * اسمُ الشخصيّة كما كتبه TMDB (لا ترجمةَ لأسماء الشخصيّات عنده)، و«(voice)» يصير «صوت».
 */
export function roleLine(kind: "movie" | "tv", r: WorkRole, t: Dict): string | null {
  const parts: string[] = [];
  if (r.acted) {
    const raw = (r.character ?? "").trim();
    let acting: string | null = null;
    if (isSelf(raw)) acting = t.roleSelf;
    else if (raw) {
      const voice = /\((?:voice|uncredited voice)\)/i.test(raw);
      const name = raw.replace(/\s*\((?:voice|uncredited|uncredited voice)\)\s*/gi, " ").replace(/\s+/g, " ").trim();
      acting = name ? (voice ? t.roleVoiceAs(name) : t.roleAs(name)) : null;
    }
    if (acting) parts.push(acting);
    if (kind === "tv" && r.episodes && r.episodes > 0) parts.push(t.roleEpisodes(r.episodes));
  }
  if (r.directed) parts.push(t.roleDirected);
  else if (r.created) parts.push(t.roleCreated);
  else if (!parts.length && r.wrote) parts.push(t.roleWrote);
  else if (!parts.length && r.produced) parts.push(t.roleProduced);
  return parts.length ? parts.join(" · ") : null;
}

/** ترتيبُ صفحة الفنان: الأدوارُ الكبيرةُ أوّلاً (الافتراضيّ) · الأشهر · الأحدث */
export type WorkSort = "roles" | "popular" | "recent";

export function asWorkSort(raw: string | null | undefined): WorkSort {
  return raw === "popular" || raw === "recent" ? raw : "roles";
}

/** ما يحتاجه الترتيب — `group: "show"` برنامجٌ (آخراً دائماً). الحقولُ اختياريّةٌ لأنّ ردَّ خادمٍ أقدمَ يصل بدونها */
export type SortableWork = { tier?: number; pop?: number; date?: string | null; group?: string };

/** البرامجُ آخراً في كلِّ ترتيب (T602)، ثمّ ما اختير. فرزٌ مستقرّ: التعادلُ يُبقي ترتيبَ الوصول */
export function sortWorks<T extends SortableWork>(rows: readonly T[], sort: WorkSort): T[] {
  return [...rows].sort((a, b) => {
    const pa = a.group === "show";
    const pb = b.group === "show";
    if (pa !== pb) return pa ? 1 : -1;
    const popA = a.pop ?? 0;
    const popB = b.pop ?? 0;
    if (sort === "recent") return (b.date ?? "").localeCompare(a.date ?? "") || popB - popA;
    if (sort === "popular") return popB - popA;
    return (a.tier ?? 1) - (b.tier ?? 1) || popB - popA;
  });
}
