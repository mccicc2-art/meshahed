/**
 * 🆕 T700 — **قراءةُ صفحات السينما.كوم** (نقيّةٌ بلا شبكة، فتُختبر): ما يأخذه التحديثُ اليوميّ من صفحة العمل وصفحة البحث،
 * وقاعدةُ قبول المطابقة. هي نفسُ القراءة التي جُمعت بها البذرةُ يدويّاً يوم ٢ ديسمبر (T695) — مكتوبةً مرّةً هنا لا في المتصفّح.
 *
 * - **النوعُ والسنةُ من `<title>`** («فيلم - سيكو سيكو - 2025 …» · «مسلسل - شارع الأعشى - 2025 …»): العنوانُ في رأس الصفحة لا
 *   يحمل النوع، و`og:type` يقول `video.movie` للمسلسل أيضاً — فاعتمادُ أيٍّ منهما يُسقط المسلسلات كلَّها.
 * - **المنصّاتُ للعمل نفسِه فقط** (`cta-work-<id>`): الصفحةُ تحمل أزرارَ منصّاتٍ لأعمالٍ أخرى في رفوفها، والرقمُ الطويلُ بعد اسم
 *   المنصّة يفصلها عن `cta-vod-slot-0` (كانت «slot» تُقرأ منصّةً في الجولة اليدويّة).
 * - **القبولُ صارم** (`acceptMatch`): النوعُ نفسُه، والسنةُ بفارق سنةٍ على الأكثر، **والاسمُ العربيُّ نفسُه بعد التطبيع** — الشكُّ
 *   يُترك بلا تسجيل؛ عملٌ بلا تقييمٍ أهونُ من تقييمِ عملٍ آخر.
 */

export type ElcinemaKind = "movie" | "tv";

export type ElcinemaWork = {
  kind: ElcinemaKind | null;
  year: number | null;
  /** الاسمُ العربيُّ كما في الصفحة (`title-ar`) */
  titleAr: string | null;
  /** «8.2» → 8.2؛ لا تقييمَ (أو صفر) ⇒ `null` */
  rating: number | null;
  minutes: number | null;
  platforms: string[];
};

const MAX_PLATFORMS = 12;

function decode(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ");
}

/** صفحةُ العمل `/work/<id>/` */
export function parseWork(html: string, id: number): ElcinemaWork {
  const head = decode((/<title>([^<]*)<\/title>/i.exec(html)?.[1] ?? "").trim());
  const kind: ElcinemaKind | null = /^\s*مسلسل/.test(head) ? "tv" : /^\s*فيلم/.test(head) ? "movie" : null;
  const yHead = /-\s*((?:19|20)\d\d)\b/.exec(head)?.[1];
  const yH1 = /<h1[\s\S]{0,600}?\(\s*((?:19|20)\d\d)\s*\)/i.exec(html)?.[1];
  const year = Number(yHead ?? yH1) || null;

  const rawTitle = /id="title-ar"[^>]*value=\s*"?([^">]*)"?\s*>/i.exec(html)?.[1];
  const titleAr = rawTitle ? decode(rawTitle).trim() || null : null;

  const r = /class="stars-rating-lg"[^>]*title="[^"]*?:\s*([\d.]+)"/i.exec(html)?.[1];
  const rv = r == null ? NaN : Number(r);
  const rating = Number.isFinite(rv) && rv > 0 && rv <= 10 ? Math.round(rv * 10) / 10 : null;

  /* المدّةُ في سطر التعريف الأوّل (نوع · بلد · «N دقيقة») — لا في نقدٍ أو وصفٍ تحته */
  const facts = /<ul class="list-separator">([\s\S]{0,2000}?)<\/ul>/i.exec(html)?.[1] ?? "";
  const m = /(\d{1,3})\s*دقيقة/.exec(facts.replace(/<[^>]*>/g, " "))?.[1];
  const mv = Number(m);
  const minutes = mv > 0 && mv <= 600 ? mv : null;

  const platforms: string[] = [];
  const cls = /class="([^"]*\bcta-work-(\d+)\b[^"]*)"/g;
  for (let x = cls.exec(html); x; x = cls.exec(html)) {
    if (Number(x[2]) !== id) continue;
    const p = /\bcta-vod-([a-z0-9_]+)-\d{4,}\b/.exec(x[1])?.[1];
    if (p && !platforms.includes(p) && platforms.length < MAX_PLATFORMS) platforms.push(p);
  }
  return { kind, year, titleAr, rating, minutes, platforms };
}

/** صفحةُ البحث `/search/?q=` — أرقامُ الأعمال بترتيبها، بلا تكرار */
export function parseSearch(html: string, max = 4): number[] {
  const out: number[] = [];
  const re = /href="\/work\/(\d+)\/"/g;
  for (let x = re.exec(html); x && out.length < max; x = re.exec(html)) {
    const n = Number(x[1]);
    if (n > 0 && !out.includes(n)) out.push(n);
  }
  return out;
}

/** تطبيعُ الاسم العربيّ للمقارنة: بلا تشكيلٍ ولا تطويل، والهمزاتُ ألف، والتاءُ المربوطةُ هاء، والألفُ المقصورةُ ياء، وبلا علامات */
export function normName(s: string): string {
  return s
    .normalize("NFKC")
    .replace(/[ً-ٰٟـ]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    /* «و النمس» و«والنمس» اسمٌ واحد: واوُ العطف المفصولةُ تُلصق بما بعدها */
    .replace(/(^|\s)و\s+/g, "$1و")
    .trim()
    .toLowerCase();
}

/** بقيّةُ اسمٍ تعني «الجزء الأوّل» — السينما.كوم يقسم المسلسلَ أجزاءً («الكبير أوي ج1» … «ج8») وTMDB يجمعه عملاً واحداً */
const FIRST_PART = /^(ج ?1|ج ?١|الجزء الاول|الموسم الاول)$/;

/** هل صفحةُ السينما.كوم هي العملُ نفسُه؟ النوعُ والسنةُ (±١) والاسمُ بعد التطبيع — متطابقٌ، أو أحدُهما يبدأ بالآخر
 *  ببقيّةٍ قصيرة («ليل البنفسج» و«ليل البنفسج 2» ليسا عملاً واحداً: الفرقُ رقمٌ لا يُقبل).
 *  🆕 T702 (أوّلُ دفعةٍ على الإنتاج، ٢ ديسمبر — ٧ من ١١ لم تُطابَق): (١) **الجزءُ الأوّلُ يُقبل** لمسلسلٍ قسّمه الموقعُ أجزاءً،
 *  وسنتُه سنةُ أوّل عرضٍ في TMDB فالأجزاءُ اللاحقةُ تسقط بالسنة؛ (٢) **عملٌ اسمُه في الموقع بالإنجليزيّة** («No Other Land» ·
 *  «Mosul» — إنتاجٌ مشترك) لا يُقارن اسمُه بالعربيّ: يُقبل إن كان **أوّلَ نتيجةٍ** للبحث بالاسم العربيّ، بالنوع نفسِه **والسنةِ
 *  نفسِها بلا فارق** — `rank` ترتيبُه في نتائج البحث */
export function acceptMatch(work: ElcinemaWork, want: { kind: ElcinemaKind; year: number | null; names: string[] }, rank = 0): boolean {
  if (work.kind !== want.kind) return false;
  if (want.year != null && (work.year == null || Math.abs(work.year - want.year) > 1)) return false;
  if (!work.titleAr) return false;
  if (!/[؀-ۿ]/.test(work.titleAr)) return rank === 0 && want.year != null && work.year === want.year;
  const got = normName(work.titleAr);
  if (!got) return false;
  return want.names.some((n) => {
    const w = normName(n);
    if (!w) return false;
    if (w === got) return true;
    const [long, short] = w.length > got.length ? [w, got] : [got, w];
    if (!long.startsWith(short + " ")) return false;
    const rest = long.slice(short.length + 1);
    if (long === got && FIRST_PART.test(rest)) return true;
    return rest.length <= 12 && !/\d/.test(rest);
  });
}
