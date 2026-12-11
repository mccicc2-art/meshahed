import { AWARDS } from "./awards.ts";
import { BROWSE_COMPANIES, BROWSE_NETWORKS, type BrowseCompany } from "./studios.ts";

// تصنيف التصفّح — آمن للاستخدام في الخادم والمتصفح معاً (لا next/headers).
//
// لماذا تصنيفٌ خاصّ بدل GENRES في media.ts: قوائم TMDB منفصلة للأفلام
// وللمسلسلات، ومعرّفاتها تختلف لنفس النوع الدرامي. «أكشن» في الأفلام
// معرّفان (28 أكشن، 12 مغامرة) وفي المسلسلات معرّف واحد (10759 أكشن
// ومغامرة)، و«خيال علمي» ينقسم في الأفلام إلى 878 و14 ويجتمع في
// المسلسلات في 10765. فلو عرضنا قائمةً واحدة بمعرّفات المسلسلات — وهو
// ما تفعله GENRES لأنها لتفضيلات الملف الشخصي — لعادت فلاتر الأفلام
// فارغة. هنا كل نوعٍ يحمل معرّفاته في الجهتين، وما لا مقابل له في جهة
// (الرعب والرومانسي في المسلسلات، الواقع في الأفلام) يُخفى تلقائياً
// عند اختيار تلك الجهة بدل أن يعطي نتيجةً فارغة.

export type BrowseType = "all" | "movie" | "tv";

/**
 * تبويبات «اكتشف» الثلاثة — أفلام، مسلسلات، قوائم (طلب أحمد 9 Aug:
 * «خلها ثلاث تبويبات عشان نخفف الضغط»).
 *
 * كان الرأس تبويبين (أعمال/قوائم) وجهةُ المحتوى فلتراً في الورقة —
 * فانقسم تبويب الأعمال إلى جهتيه: كل تبويبٍ نصفُ الصفوف، والجهة صعدت
 * من الورقة إلى الرأس (نفس درس D-099: المحور الذي صار في الرأس يغادر
 * الورقة — أداتان على نفس السؤال لبس). الافتراضي «أفلام».
 */
export type DiscoverTab = "movies" | "shows" | "anime" | "lists";

/** قراءة التبويب من الرابط — والروابط القديمة تُهدى لموضعها الجديد:
    `tab=titles` ومعامل `type` القديم يحسمان بين أفلام ومسلسلات */
export function parseDiscoverTab(v: string | undefined, legacyType?: string): DiscoverTab {
  if (v === "lists") return "lists";
  if (v === "shows") return "shows";
  /* تبويبٌ رابع للأنمي (D-169، طلب أحمد): كان الأنمي صفَّين يتيمين داخل
     تبويب المسلسلات — و**أفلامه لم يكن لها صفٌّ قطّ**. صار له بابه. */
  if (v === "anime") return "anime";
  return legacyType === "tv" ? "shows" : "movies";
}

/**
 * نافذة الترتيب — المحور الأعلى في «اكتشف» بعد نقل الأنواع إلى الفلتر
 * (طلب المالك). ليست فلتر تاريخٍ بل معنى «الأفضل»: أسبوعي = الرائج هذا
 * الأسبوع، سنوي = أعلى هذه السنة، كل الأوقات = الأعلى تاريخياً. تُعيد ضبط
 * كل الرفوف دفعةً واحدة، فيضغط الشخص «سنوي» فتتحوّل «أفضل هذا الأسبوع»
 * كلّها إلى «هذه السنة».
 */
/** نافذة صفوف «أفضل ١٠» — لكل صفٍّ نافذته (D-099، طلب أحمد): أزرار
    خفيفة في عنوان الصف بدل محور النافذة العام الذي كان في ورقة
    الفلاتر (يعدّل D-056/D-075). و«شهر» = آخر ثلاثين يوماً.

    🆕 ⚖️ **و«كل الأوقات» صارت نافذةً ثالثةً بدل «سنة» — نقضٌ مزدوجٌ
    يُقال كاملاً** (D-445، مواصفةُ المرحلة ٦: «Top 10 This Week ·
    Week / Month / All time»):

    **الأوّل نقضُ D-420** التي شطبت الرقائقَ كلَّها بطلبِ أحمد على
    اللقطة («احذف فلتر أسبوع وشهر وسنة») — **وقد رجع عن ذلك بنصِّ
    المواصفة**، فالمبدِّلُ يعود بثلاث نوافذ لا بأربع.
    **والثاني نقضُ «سنة» نفسِها**: كانت تعني السنةَ الميلاديّة الجارية،
    **وذاك سؤالٌ يجيبه ذيلُ «أفضل ٢٥ هذي السنة» أصلاً** — فنافذتان
    لسؤالٍ واحدٍ في صفحةٍ واحدة (قاعدة ٦). **و«كل الأوقات» سؤالٌ لا
    يجيبه شيءٌ في الصفحة اليوم.**

    ⚠️ **وسقطت «سنة» من النوع بعد أن سقط آخرُ فرعٍ يقرؤها** (D-214):
    بقيت دفعةً واحدةً لا أكثر — **الزمنَ الذي كانت فيه فروعُها مكتوبةً في
    `app/` ولمّا تُرفع** (D-028). */
export type RailWin = "week" | "month" | "all";

/** قراءة نافذة صفٍّ من معامل رابط (wm/ws/wa) — المجهول يسقط لأسبوع.
    **و«سنة» لم تعد تُقرأ**: روابطُها القديمة تهبط على الأسبوع بدل أن
    تعرض نافذةً لا يملك المبدِّلُ زرّاً يعود منها (حالةٌ ميتة). */
export function parseRailWin(v: string | undefined): RailWin {
  return v === "month" || v === "all" ? v : "week";
}

export interface BrowseGenre {
  /** المعرّف في الرابط — ثابتٌ لا يتغيّر بتغيّر اللغة */
  slug: string;
  ar: string;
  en: string;
  /** معرّفات TMDB للأفلام — فارغة تعني: لا مقابل لهذا النوع في الأفلام */
  movie: number[];
  /** معرّفات TMDB للمسلسلات */
  tv: number[];
}

/** الترتيب مقصود: الأكثر طلباً أولاً، فأول ثلاث رقائق تكفي أكثر الناس */
export const BROWSE_GENRES: BrowseGenre[] = [
  { slug: "action", ar: "أكشن ومغامرة", en: "Action & Adventure", movie: [28, 12], tv: [10759] },
  { slug: "comedy", ar: "كوميدي", en: "Comedy", movie: [35], tv: [35] },
  { slug: "drama", ar: "دراما", en: "Drama", movie: [18], tv: [18] },
  { slug: "crime", ar: "جريمة", en: "Crime", movie: [80], tv: [80] },
  { slug: "thriller", ar: "إثارة وتشويق", en: "Thriller", movie: [53], tv: [] },
  { slug: "mystery", ar: "غموض", en: "Mystery", movie: [9648], tv: [9648] },
  { slug: "scifi", ar: "خيال علمي وفانتازيا", en: "Sci-Fi & Fantasy", movie: [878, 14], tv: [10765] },
  { slug: "horror", ar: "رعب", en: "Horror", movie: [27], tv: [] },
  { slug: "romance", ar: "رومانسي", en: "Romance", movie: [10749], tv: [] },
  { slug: "animation", ar: "رسوم متحركة", en: "Animation", movie: [16], tv: [16] },
  { slug: "documentary", ar: "وثائقي", en: "Documentary", movie: [99], tv: [99] },
  { slug: "family", ar: "عائلي", en: "Family", movie: [10751], tv: [10751] },
  { slug: "war", ar: "حربي وسياسي", en: "War & Politics", movie: [10752], tv: [10768] },
  { slug: "reality", ar: "تلفزيون الواقع", en: "Reality", movie: [], tv: [10764] },
  { slug: "western", ar: "غربي", en: "Western", movie: [37], tv: [37] },
];

export function browseGenreName(g: BrowseGenre, locale: "ar" | "en") {
  return locale === "en" ? g.en : g.ar;
}

/**
 * لغة العمل الأصلية.
 *
 * `with_original_language` لا `with_origin_country`: البلد يُخطئ كثيراً —
 * مسلسلٌ تركيّ تنتجه نتفلكس يُسجَّل أمريكيّ الأصل، وعملٌ عربيّ صُوِّر في
 * لندن يُسجَّل بريطانيّاً. اللغة أصدق دلالةً على ما يقصده من يقول «أبي
 * شيئاً تركياً».
 *
 * والقائمة قصيرة عمداً: سبعُ لغاتٍ تغطّي ما يُطلب فعلاً، وقائمةٌ بثمانين
 * لغةً تُقرأ جداراً لا خياراً.
 */
export interface BrowseLang {
  code: string;
  ar: string;
  en: string;
}

/**
 * 🆕 **سجلُّ اللغات الكامل** (D-545) — **وBROWSE_LANGS مشتقٌّ منه لا
 * نسخةٌ ثانيةٌ عنه.**
 *
 * **ولماذا سجلّان في واقع الأمر واحد:** حجّةُ القِصَر أعلاه **حجّةُ
 * رفِّ رقائقَ في الاكتشاف** — «قائمةٌ بثمانين لغةً تُقرأ جداراً لا
 * خياراً» — **وهي باقيةٌ هناك بحرفها.** **وصفحةُ الإعدادات ليست رفَّ
 * رقائق**: فيها حقلُ بحثٍ داخل القائمة (مواصفةُ أحمد)، **والبحثُ هو
 * الذي يجعل الطولَ مقدوراً عليه.**
 *
 * **فالسجلُّ واحدٌ ومنظوران** — **ولو كُتبت قائمتان لافترقتا عند أوّل
 * إضافة** (D-145): لغةٌ تُضاف للإعدادات ولا يعرفها الاكتشاف، أو اسمٌ
 * يُصحَّح في واحدةٍ ويبقى في الأخرى.
 *
 * ⚠️ **والرموزُ ISO 639-1 كما تكتبها TMDB في `original_language`** —
 * **لا لغةُ الواجهة ولا لغةُ ترجمة العنوان** (قاعدةُ اللغة في مواصفة
 * D-545 بنصِّها).
 */
export const ALL_LANGS: BrowseLang[] = [
  { code: "ar", ar: "عربي", en: "Arabic" },
  { code: "en", ar: "إنجليزي", en: "English" },
  { code: "tr", ar: "تركي", en: "Turkish" },
  { code: "ko", ar: "كوري", en: "Korean" },
  { code: "ja", ar: "ياباني", en: "Japanese" },
  { code: "hi", ar: "هندي", en: "Hindi" },
  { code: "es", ar: "إسباني", en: "Spanish" },
  { code: "fr", ar: "فرنسي", en: "French" },
  { code: "de", ar: "ألماني", en: "German" },
  { code: "it", ar: "إيطالي", en: "Italian" },
  { code: "pt", ar: "برتغالي", en: "Portuguese" },
  { code: "ru", ar: "روسي", en: "Russian" },
  { code: "zh", ar: "صيني", en: "Chinese" },
  { code: "cn", ar: "صيني (كانتوني)", en: "Chinese (Cantonese)" },
  { code: "th", ar: "تايلندي", en: "Thai" },
  { code: "id", ar: "إندونيسي", en: "Indonesian" },
  { code: "fa", ar: "فارسي", en: "Persian" },
  { code: "ur", ar: "أردو", en: "Urdu" },
  { code: "he", ar: "عبري", en: "Hebrew" },
  { code: "nl", ar: "هولندي", en: "Dutch" },
  { code: "sv", ar: "سويدي", en: "Swedish" },
  { code: "da", ar: "دنماركي", en: "Danish" },
  { code: "no", ar: "نرويجي", en: "Norwegian" },
  { code: "fi", ar: "فنلندي", en: "Finnish" },
  { code: "pl", ar: "بولندي", en: "Polish" },
  { code: "uk", ar: "أوكراني", en: "Ukrainian" },
  { code: "ta", ar: "تاميلي", en: "Tamil" },
  { code: "te", ar: "تيلوغو", en: "Telugu" },
  { code: "ml", ar: "ماليالامي", en: "Malayalam" },
  { code: "vi", ar: "فيتنامي", en: "Vietnamese" },
];

/** **رقائقُ الاكتشاف — سبعُ لغاتٍ بعينها**، والترتيبُ ترتيبُها الأصليّ */
const DISCOVER_LANG_ORDER = ["ar", "tr", "en", "ko", "es", "hi", "ja"];

export const BROWSE_LANGS: BrowseLang[] = DISCOVER_LANG_ORDER.map(
  (c) => ALL_LANGS.find((l) => l.code === c)!,
);

/** اسمُ لغةٍ برمزها — **مترجَمٌ حسب لغة الواجهة** (شرطُ المواصفة) */
export function langName(code: string, locale: "ar" | "en"): string {
  const l = ALL_LANGS.find((x) => x.code === code);
  return l ? (locale === "en" ? l.en : l.ar) : code.toUpperCase();
}

export function browseLangName(l: BrowseLang, locale: "ar" | "en") {
  return locale === "en" ? l.en : l.ar;
}

/**
 * بلد الإنتاج (الجنسية) — محورٌ مستقلّ (طلب أحمد 9 Aug: «أضف اختيار
 * بالجنسية»).
 *
 * كان يظهر مع العربية وحدها لأنه وُلد لتفريق السعودي عن المصري (كلاهما
 * `ar`). لكن السؤال نفسه يُطرح خارج العربية: «مسلسلات كورية» ليست كل ما
 * لغته `ko`، و«أفلام هندية» أوسع من الهندية لغةً. فصار محوراً عاماً —
 * `with_origin_country` مدعومٌ في `/discover` للجهتين.
 *
 * والقائمة بلدانُ إنتاجٍ حقيقية في TMDB: العربية أولاً (جمهور التطبيق)
 * ثم الأشهر عالمياً. خانةٌ تعود فارغةً دائماً خيارٌ كاذب.
 */
export interface BrowseCountry {
  code: string;
  ar: string;
  en: string;
}

export const BROWSE_COUNTRIES: BrowseCountry[] = [
  { code: "SA", ar: "السعودية", en: "Saudi Arabia" },
  { code: "EG", ar: "مصر", en: "Egypt" },
  { code: "KW", ar: "الكويت", en: "Kuwait" },
  { code: "AE", ar: "الإمارات", en: "UAE" },
  { code: "LB", ar: "لبنان", en: "Lebanon" },
  { code: "SY", ar: "سوريا", en: "Syria" },
  { code: "JO", ar: "الأردن", en: "Jordan" },
  { code: "IQ", ar: "العراق", en: "Iraq" },
  { code: "MA", ar: "المغرب", en: "Morocco" },
  { code: "TN", ar: "تونس", en: "Tunisia" },
  { code: "QA", ar: "قطر", en: "Qatar" },
  { code: "BH", ar: "البحرين", en: "Bahrain" },
  // ===== عالمياً =====
  { code: "US", ar: "أمريكا", en: "United States" },
  { code: "GB", ar: "بريطانيا", en: "United Kingdom" },
  { code: "KR", ar: "كوريا الجنوبية", en: "South Korea" },
  { code: "JP", ar: "اليابان", en: "Japan" },
  { code: "TR", ar: "تركيا", en: "Türkiye" },
  { code: "IN", ar: "الهند", en: "India" },
  { code: "FR", ar: "فرنسا", en: "France" },
  { code: "ES", ar: "إسبانيا", en: "Spain" },
  { code: "IT", ar: "إيطاليا", en: "Italy" },
  { code: "DE", ar: "ألمانيا", en: "Germany" },
  { code: "CN", ar: "الصين", en: "China" },
  { code: "MX", ar: "المكسيك", en: "Mexico" },
  { code: "BR", ar: "البرازيل", en: "Brazil" },
  { code: "CA", ar: "كندا", en: "Canada" },
  { code: "AU", ar: "أستراليا", en: "Australia" },
  { code: "SE", ar: "السويد", en: "Sweden" },
  { code: "DK", ar: "الدنمارك", en: "Denmark" },
  { code: "IR", ar: "إيران", en: "Iran" },
  { code: "TH", ar: "تايلاند", en: "Thailand" },
];

export function browseCountryName(c: BrowseCountry, locale: "ar" | "en") {
  return locale === "en" ? c.en : c.ar;
}

/**
 * 🆕 D-1551 — **الأشهرُ أوّلاً، والباقي خلف «المزيد»** (أحمد ٢٦ أكتوبر: «دامه ٣١ فقط ما يستاهل بحث» ثمّ «حط الاشهر
 * اولا بعدين مور وتظهر الباقية»، والترتيبُ «السعودية ثم مصر ثم ترتيبك»). ينقض بحثَ D-1550: إحدى وثلاثون دولةً لا
 * تحتاج حقلاً يُكتب فيه، تحتاج أن يُرى الأشهرُ بلا تمرير.
 * ⚠️ **ترتيبٌ بالاختيار لا بالقياس**: لا سجلَّ لما يختاره الأعضاء في الفلتر (المسودّةُ محليّة والرابطُ لا يُخزَّن).
 */
export const BROWSE_COUNTRY_TOP: readonly string[] = ["SA", "EG", "US", "GB", "JP", "KR", "TR", "ES", "IN", "FR", "DE"];

/** البلدان الأشهر ثمّ الباقية بترتيب القائمة — طرفا لوحة البلد */
export function splitCountries(): { top: BrowseCountry[]; rest: BrowseCountry[] } {
  const top = BROWSE_COUNTRY_TOP.map((code) => BROWSE_COUNTRIES.find((c) => c.code === code)).filter(
    (c): c is BrowseCountry => !!c,
  );
  return { top, rest: BROWSE_COUNTRIES.filter((c) => !BROWSE_COUNTRY_TOP.includes(c.code)) };
}

/**
 * 🆕 D-1551 — **طولُ العمل** في الخانة الفارغة من شبكة الفلاتر (أحمد: «ما نبي مدة الحلقة .. نبي طول المسلسل» ثمّ
 * «عدد المواسم»، وللأنمي «عدد الحلقات» بحدود الكور: «اعتمد»). المسلسلاتُ بالمواسم والأنمي بالحلقات، لأنّ TMDB يسجّل
 * كثيراً من الأنمي موسماً واحداً بمئات الحلقات — فمقياسُ المواسم يضع One Piece في «موسم واحد».
 * ⚠️ **TMDB لا يصفّي بهما**: الخادمُ يقرأ تفاصيلَ كلِّ نتيجةٍ ويُسقط ما لا يطابق (`tmdb.ts`) — فالصفوفُ قد تقصر.
 * `spec` هو ما يصل الخادم: `s:<min>-<max>` للمواسم و`e:<min>-<max>` للحلقات، والحدُّ الأعلى الفارغ مفتوح.
 */
export interface BrowseLength {
  slug: string;
  ar: string;
  en: string;
  kind: "seasons" | "episodes";
  spec: string;
}

export const BROWSE_LENGTHS: BrowseLength[] = [
  { slug: "s1", ar: "موسم واحد", en: "1 season", kind: "seasons", spec: "s:1-1" },
  { slug: "s2-3", ar: "٢–٣ مواسم", en: "2–3 seasons", kind: "seasons", spec: "s:2-3" },
  { slug: "s4", ar: "٤ مواسم فأكثر", en: "4+ seasons", kind: "seasons", spec: "s:4-" },
  { slug: "e12", ar: "قصير · ١٢ حلقة أو أقل", en: "Short · up to 12 eps", kind: "episodes", spec: "e:1-12" },
  { slug: "e26", ar: "متوسط · ١٣–٢٦", en: "Medium · 13–26 eps", kind: "episodes", spec: "e:13-26" },
  { slug: "e100", ar: "طويل · ٢٧–١٠٠", en: "Long · 27–100 eps", kind: "episodes", spec: "e:27-100" },
  { slug: "e101", ar: "طويل جداً · +١٠٠", en: "Very long · 100+ eps", kind: "episodes", spec: "e:101-" },
];

export function browseLengthName(x: BrowseLength, locale: "ar" | "en") {
  return locale === "en" ? x.en : x.ar;
}

/**
 * حدُّ الطول الذي يصل الخادم لهذا التبويب — **المقياسُ يتبع التبويب**: المواسمُ للمسلسلات والحلقاتُ للأنمي. حالةُ الفلتر
 * في التطبيق مشتركةٌ بين التبويبات، فاختيارُ «موسم واحد» في المسلسلات لا يُفرغ صفوفَ الأنمي.
 */
export function lengthSpecFor(b: { length: BrowseLength | null } | null | undefined, anime: boolean): string | null {
  const x = b?.length;
  if (!x) return null;
  return x.kind === (anime ? "episodes" : "seasons") ? x.spec : null;
}

/** هل يطابق العملُ حدَّ الطول؟ `spec` كما في `BROWSE_LENGTHS` — والقيمةُ المجهولة لا تطابق */
export function lengthMatches(spec: string, seasons: number | null | undefined, episodes: number | null | undefined): boolean {
  const m = /^([se]):(\d+)-(\d*)$/.exec(spec);
  if (!m) return true;
  const n = m[1] === "s" ? seasons : episodes;
  if (typeof n !== "number" || n <= 0) return false;
  const lo = Number(m[2]);
  const hi = m[3] ? Number(m[3]) : Infinity;
  return n >= lo && n <= hi;
}



/**
 * الوسوم — المحور الذي يسأل «عن ماذا؟» لا «من أيّ نوع؟» (طلب أحمد ١١
 * أغسطس: «في الفلتر احتاجك تضيف ماكرو جينرز»، ثم اختار الأدقّ: «وسوم مثل
 * زومبي وسرقات»).
 *
 * **ولماذا محورٌ ثانٍ بجانب النوع الدرامي لا توسعةٌ له:** أنواع TMDB
 * الخمسة عشر تصف **الشكل** (أكشن، دراما، رعب)، والوسم يصف **الموضوع**
 * (زومبي، سرقة، سفرٌ عبر الزمن). ومن يبحث عن فيلم سرقةٍ لا يجد محوراً
 * يقوله اليوم: «جريمة» تعطيه المافيا والمخدّرات والسرقة معاً. المحوران
 * يتقاطعان ولا يتبادلان.
 *
 * **والمخزون هنا كلماتٌ إنجليزية لا معرّفاتٌ رقمية** — وهذا مقصود.
 * معرّفات كلمات TMDB المفتاحية لا تُنشر في وثيقةٍ ولا تُشتقّ، فكتابتُها
 * بالتخمين تعني رقماً خاطئاً يعيد صفّاً فارغاً **بصمت**. الكلمة تُحلّ إلى
 * معرّفها عند الطلب عبر `/search/keyword` (`keywordId` في `tmdb.ts`)،
 * والنتيجة مخبّأةٌ ساعةً كسائر نداءات TMDB — فالثمن نداءٌ واحد في الساعة،
 * والمقابل أن الوسم **يصحّح نفسه** يوم يغيّر TMDB فهرسه.
 */
export interface BrowseTag {
  slug: string;
  ar: string;
  en: string;
  /** استعلام `/search/keyword` — إنجليزيٌّ لأن كلمات TMDB إنجليزية */
  q: string;
}

/** الترتيب بالطلب المتوقَّع لا بالأبجدية — أوّلُ خمسةٍ يغطّون أكثر ما يُسأل */
export const BROWSE_TAGS: BrowseTag[] = [
  { slug: "zombie", ar: "زومبي", en: "Zombie", q: "zombie" },
  { slug: "heist", ar: "سرقات", en: "Heist", q: "heist" },
  { slug: "superhero", ar: "أبطال خارقون", en: "Superhero", q: "superhero" },
  { slug: "time-travel", ar: "سفر عبر الزمن", en: "Time travel", q: "time travel" },
  { slug: "true-story", ar: "قصة حقيقية", en: "Based on a true story", q: "based on true story" },
  { slug: "serial-killer", ar: "قاتل متسلسل", en: "Serial killer", q: "serial killer" },
  { slug: "post-apocalyptic", ar: "ما بعد النهاية", en: "Post-apocalyptic", q: "post-apocalyptic" },
  { slug: "dystopia", ar: "عالمٌ بائس", en: "Dystopia", q: "dystopia" },
  { slug: "space", ar: "فضاء", en: "Space", q: "space" },
  { slug: "spy", ar: "جواسيس", en: "Spy", q: "spy" },
  { slug: "survival", ar: "نجاة", en: "Survival", q: "survival" },
  { slug: "revenge", ar: "انتقام", en: "Revenge", q: "revenge" },
  { slug: "vampire", ar: "مصّاصو دماء", en: "Vampire", q: "vampire" },
  { slug: "martial-arts", ar: "فنون قتالية", en: "Martial arts", q: "martial arts" },
  { slug: "coming-of-age", ar: "بلوغ", en: "Coming of age", q: "coming of age" },
  { slug: "courtroom", ar: "محاكم", en: "Courtroom", q: "courtroom" },
  { slug: "sports", ar: "رياضة", en: "Sports", q: "sports" },
  { slug: "musical", ar: "استعراضي", en: "Musical", q: "musical" },
  { slug: "supernatural", ar: "خوارق", en: "Supernatural", q: "supernatural" },
  { slug: "isekai", ar: "عالمٌ آخر (إيسيكاي)", en: "Isekai", q: "isekai" },
  { slug: "mecha", ar: "روبوتات (ميكا)", en: "Mecha", q: "mecha" },
];

export function browseTagName(x: BrowseTag, locale: "ar" | "en") {
  return locale === "en" ? x.en : x.ar;
}

/** حقبة الإصدار — مدىً لا سنةً مفردة: السنة الواحدة تُفرغ الصفّ */
/**
 * **حالةُ المسلسل — محورٌ في تبويب المسلسلات وحده** (D-196، مواصفةُ أحمد).
 *
 * **والأربعةُ هي ما يسأل عنه الناس فعلاً**، لا كلُّ ما يعرفه TMDB: «يُبثّ
 * الآن؟» و«انتهى فأشاهده كاملاً؟» و«قادم؟» و«أُلغي فلا أبدأه؟».
 * **وحالتا «قيد الإنتاج» (0 و2) لا تُعرضان:** لا فرق يراه المستخدم بينهما
 * وبين «مخطَّط»، وثلاثُ رقائق لمعنًى واحد تُقرأ لبساً.
 *
 * ⚠️ **والأرقام أرقامُ TMDB الموثَّقة لا اجتهاداً منّا** — وهي المعنى نفسُه
 * الذي يحمله `with_status`.
 */
export interface BrowseStatus {
  slug: string;
  ar: string;
  en: string;
  /** رقمُ `with_status` عند TMDB */
  code: string;
}

export const BROWSE_STATUSES: BrowseStatus[] = [
  { slug: "airing", ar: "يُبثّ الآن", en: "Returning", code: "0" },
  { slug: "ended", ar: "مُنتهٍ", en: "Ended", code: "3" },
  { slug: "planned", ar: "قادم", en: "Planned", code: "1" },
  { slug: "canceled", ar: "مُلغى", en: "Canceled", code: "4" },
];

export function browseStatusName(x: BrowseStatus, locale: "ar" | "en") {
  return locale === "en" ? x.en : x.ar;
}

/**
 * **استوديو الأنمي — أسماءٌ لا معرّفات** (D-196).
 *
 * **والسببُ قاعدةُ D-144 الملزمة:** معرّفٌ يُكتب بالحدس يُنتج صفّاً خاطئاً
 * **يبدو صحيحاً**، ولا يمسكه `tsc` ولا البناء. فالاسمُ هو ما نملكه،
 * و`companyId` تسأل TMDB عنه عند الطلب — **نفسُ نمط `keywordId` للوسوم**.
 *
 * **والاثنا عشر هم من يعرفهم متابعُ الأنمي بالاسم**، لا كلُّ استوديو في
 * اليابان: قائمةٌ من ستّين تصير حائطاً لا فلتراً.
 */
export interface BrowseStudio {
  slug: string;
  /** الاسمُ كما تعرفه TMDB — هو مفتاحُ البحث لا زينة */
  name: string;
  ar: string;
  en: string;
}

export const BROWSE_STUDIOS: BrowseStudio[] = [
  { slug: "ghibli", name: "Studio Ghibli", ar: "ستوديو جيبلي", en: "Studio Ghibli" },
  { slug: "mappa", name: "MAPPA", ar: "مابا", en: "MAPPA" },
  { slug: "ufotable", name: "ufotable", ar: "يوفوتيبل", en: "ufotable" },
  { slug: "bones", name: "Bones", ar: "بونز", en: "Bones" },
  { slug: "madhouse", name: "Madhouse", ar: "مادهاوس", en: "Madhouse" },
  { slug: "kyoani", name: "Kyoto Animation", ar: "كيوتو أنميشن", en: "Kyoto Animation" },
  { slug: "wit", name: "Wit Studio", ar: "ويت ستوديو", en: "Wit Studio" },
  { slug: "toei", name: "Toei Animation", ar: "توي أنميشن", en: "Toei Animation" },
  { slug: "pierrot", name: "Pierrot", ar: "بييرو", en: "Pierrot" },
  { slug: "sunrise", name: "Sunrise", ar: "صن رايز", en: "Sunrise" },
  { slug: "trigger", name: "Trigger", ar: "تريغر", en: "Trigger" },
  { slug: "a1", name: "A-1 Pictures", ar: "إيه-١ بيكتشرز", en: "A-1 Pictures" },
  /* 🆕 T934 — سبعةٌ نبّهت إليها المراجعة (أحمد ١٢ ديسمبر «١أ»): TMS صاحبُ «كونان»، وI.G وCloverWorks وShaft وSARU،
     وCoMix Wave (شينكاي)، وDavid Production (جوجو) — بالترتيب بعد الاثني عشر */
  { slug: "tms", name: "TMS Entertainment", ar: "TMS", en: "TMS" },
  { slug: "prodig", name: "Production I.G", ar: "Production I.G", en: "Production I.G" },
  { slug: "cloverworks", name: "CloverWorks", ar: "CloverWorks", en: "CloverWorks" },
  { slug: "shaft", name: "Shaft", ar: "Shaft", en: "Shaft" },
  { slug: "saru", name: "Science SARU", ar: "Science SARU", en: "Science SARU" },
  { slug: "comixwave", name: "CoMix Wave Films", ar: "CoMix Wave", en: "CoMix Wave" },
  { slug: "davidpro", name: "David Production", ar: "David Production", en: "David Production" },
];

export function browseStudioName(x: BrowseStudio, locale: "ar" | "en") {
  return locale === "en" ? x.en : x.ar;
}

/**
 * **موسمُ الأنمي — أربعةُ أرباعٍ لا اثنا عشر شهراً** (D-196).
 *
 * **والوحدةُ ليست اختيارنا بل عُرفُ الصناعة:** الأنمي يُبثّ بمواسمَ ربعيّة
 * (يناير · أبريل · يوليو · أكتوبر)، **وبها يتكلّم متابعُه** — «موسم الشتاء»
 * لا «فبراير». **وحيث يوجد عُرفٌ راسخ، اتّباعُه ميزةٌ لا كسل** (D-150).
 *
 * **والمدى يُحسب عند الطلب لا يُكتب:** لو كُتب لجُمِّد عند سنةِ الكتابة —
 * وهو خطأُ «القادم» في D-065 نفسه.
 */
export interface BrowseSeason {
  slug: string;
  ar: string;
  en: string;
  /** الشهرُ الأوّل (١-١٢) */
  month: number;
}

export const BROWSE_SEASONS: BrowseSeason[] = [
  { slug: "winter", ar: "شتاء", en: "Winter", month: 1 },
  { slug: "spring", ar: "ربيع", en: "Spring", month: 4 },
  { slug: "summer", ar: "صيف", en: "Summer", month: 7 },
  { slug: "fall", ar: "خريف", en: "Fall", month: 10 },
];

export function browseSeasonName(x: BrowseSeason, locale: "ar" | "en") {
  return locale === "en" ? x.en : x.ar;
}

/**
 * مدى الموسم في سنةٍ بعينها — أو في السنة الحالية إن لم تُحدَّد حقبة.
 *
 * ⚠️ **والموسمُ يعلو على الحقبة حين يُختاران معاً**: من اختار «خريف» يقصد
 * ثلاثة أشهرٍ بعينها، والحقبةُ عشرُ سنين — فتضييقُ الأضيق هو المقصود.
 * **وحقبةٌ من عقدٍ كامل مع موسم؟ يُؤخذ الموسمُ من آخر سنةٍ فيها** — أحدثُ
 * ما يطابق، لا أوّلُه.
 */
export function seasonRange(s: BrowseSeason, year: number): { from: string; to: string } {
  const m = String(s.month).padStart(2, "0");
  const endMonth = s.month + 2;
  const last = new Date(Date.UTC(year, endMonth, 0)).getUTCDate();
  return {
    from: `${year}-${m}-01`,
    to: `${year}-${String(endMonth).padStart(2, "0")}-${last}`,
  };
}

export interface BrowseEra {
  slug: string;
  ar: string;
  en: string;
  /** أوّل تاريخٍ مقبول (شامل) — «القادم» يتركه فارغاً ويُحسب في `eraRange` */
  from: string | null;
  /** آخر تاريخٍ مقبول (شامل) */
  to: string | null;
  /** حقبة المستقبل: مداها يتحرّك مع اليوم فيُحسب عند الطلب لا يُكتب هنا */
  upcoming?: boolean;
}

/**
 * الترتيب زمنيٌّ تنازلي: القادم (المستقبل) أوّلاً ثم العقود من الأحدث.
 * التسعينات والسبعينات عقدان مطلوبان بالاسم (طلب المالك) لا سلسلة عقودٍ
 * كاملة — و«أقدم» يبقى سلّة ما قبل ٢٠٠٠ كلّها كي لا يضيع عقدٌ بلا رقاقة
 * (الثمانينات مثلاً)؛ تداخُله مع العقدين لا يضرّ لأن الاختيار واحدٌ دائماً.
 */
export const BROWSE_ERAS: BrowseEra[] = [
  { slug: "upcoming", ar: "القادم", en: "Upcoming", from: null, to: null, upcoming: true },
  { slug: "2020s", ar: "٢٠٢٠ فما بعد", en: "2020s", from: "2020-01-01", to: null },
  { slug: "2010s", ar: "٢٠١٠–٢٠١٩", en: "2010s", from: "2010-01-01", to: "2019-12-31" },
  { slug: "2000s", ar: "٢٠٠٠–٢٠٠٩", en: "2000s", from: "2000-01-01", to: "2009-12-31" },
  { slug: "90s", ar: "التسعينات", en: "1990s", from: "1990-01-01", to: "1999-12-31" },
  { slug: "70s", ar: "السبعينات", en: "1970s", from: "1970-01-01", to: "1979-12-31" },
  { slug: "older", ar: "أقدم", en: "Older", from: null, to: "1999-12-31" },
];

export function browseEraName(e: BrowseEra, locale: "ar" | "en") {
  return locale === "en" ? e.en : e.ar;
}

/**
 * المدى الفعليّ للحقبة.
 *
 * لماذا دالةٌ لا حقلان: «القادم» مداه اليوم حتى بعد ستة أشهر، واليوم
 * يتغيّر كل يوم — فلو كُتب في المصفوفة لتجمّد على لحظة تحميل الوحدة في
 * الخادم وصار «القادم» يعرض ما صدر أمس. الحقب الثابتة تمرّ كما هي.
 */
export function eraRange(e: BrowseEra | null): { from: string | null; to: string | null } {
  if (!e) return { from: null, to: null };
  if (!e.upcoming) return { from: e.from, to: e.to };
  const now = new Date();
  const end = new Date(now);
  end.setUTCMonth(end.getUTCMonth() + 6);
  return { from: now.toISOString().slice(0, 10), to: end.toISOString().slice(0, 10) };
}

/** أدنى تقييم — ثلاث عتباتٍ تكفي، وعشرُ خاناتٍ تُشلّ الاختيار */
export const BROWSE_RATES = [7, 8, 9] as const;
export type BrowseRate = (typeof BROWSE_RATES)[number];

/** هل لهذا النوع الدرامي مقابلٌ في جهة المحتوى المختارة؟ */
/**
 * 🆕 **المفهومُ الذي ينتمي إليه رقمُ نوعٍ من TMDB** (D-545).
 *
 * **ولماذا يلزم أصلاً:** **أرقامُ الأنواع تختلف بين الفيلم والمسلسل**
 * — «أكشن» في الأفلام `28` و`12` وفي المسلسلات `10759` — **فمقارنةُ
 * رقمٍ برقمٍ تُخطئ نصفَ الوقت.** **والمخزَّنُ في `favorite_genres`
 * رقمٌ واحد** (من منتقي الملفّ ومن التهيئة الأولى)، **فيُوسَّع إلى
 * مفهومه ثمّ يُقارن بكلِّ أرقامه.**
 */
export function browseGenreForId(id: number): BrowseGenre | null {
  return BROWSE_GENRES.find((g) => g.movie.includes(id) || g.tv.includes(id)) ?? null;
}

/** **كلُّ أرقام مفاهيمِ مجموعةٍ من الأرقام** — مجموعةٌ واحدةٌ تُقارن مرّةً */
export function expandGenreIds(ids: readonly number[]): Set<number> {
  const out = new Set<number>();
  for (const id of ids) {
    const g = browseGenreForId(id);
    if (g) {
      for (const x of g.movie) out.add(x);
      for (const x of g.tv) out.add(x);
    } else {
      /* **رقمٌ لا مفهومَ له يبقى نفسَه** — لا يُرمى (D-063): `10766`
         (دراما يوميّة) في منتقي الملفّ ولا رفَّ له في الاكتشاف. */
      out.add(id);
    }
  }
  return out;
}

/**
 * 🆕 **مفهومُ العملِ الواحد من معرّفاتِ TMDB له** (D-648).
 *
 * 🔑 **وأوّلُ مفهومٍ يُعرَف لا كلُّها**: TMDB ترتّب أنواعَ العمل
 * بالأهمّية — **فأوّلُها أقربُها إلى ما يقوله الناسُ عنه.**
 * **وعملٌ في مجموعتين يُعدّ مرّتين ويُقرأ خطأً** في قائمةٍ عنوانُها
 * «كلُّ أفلامه»: **مجموعُ المجموعات يجب أن يساوي المكتبة.**
 *
 * ⚠️ **و`null` تعني «لم تُقرأ بعد»**، **والمصفوفةُ الفارغةُ تعني
 * «قرأناها فلم يكن له نوع»** — **وكلتاهما تسقطان في «أخرى»**،
 * لكن الأولى تُملأ لاحقاً والثانيةُ لا. (`/api/genres/backfill`)
 */
export function genreConceptOf(ids: readonly number[] | null | undefined): BrowseGenre | null {
  if (!ids?.length) return null;
  for (const id of ids) {
    const g = browseGenreForId(id);
    if (g) return g;
  }
  return null;
}

/**
 * 🆕 **تجميعُ صفوفٍ بالمفهوم، ثمّ بالأحرف داخلَ كلِّ مجموعة** (D-648،
 * طلبُ أحمد: «مرتّبة حسب التصنيف والأحرف»).
 *
 * ⚠️ **وترتيبُ المجموعات ترتيبُ `BROWSE_GENRES` نفسُه** لا الأكثرَ
 * عدداً: **رفُّ الاكتشافِ مرتَّبٌ بالأكثرِ طلباً أصلاً** (تعليقُه
 * أعلاه)، **وترتيبان لشيءٍ واحدٍ خلل** (D-145). **و«أخرى» آخراً دوماً.**
 */
export function groupByGenre<T>(
  rows: readonly T[],
  genresOf: (row: T) => readonly number[] | null | undefined,
  sortInGroup: (a: T, b: T) => number,
): { genre: BrowseGenre | null; rows: T[] }[] {
  const bySlug = new Map<string, T[]>();
  const other: T[] = [];
  for (const r of rows) {
    const g = genreConceptOf(genresOf(r));
    if (!g) {
      other.push(r);
      continue;
    }
    const bucket = bySlug.get(g.slug);
    if (bucket) bucket.push(r);
    else bySlug.set(g.slug, [r]);
  }
  const out: { genre: BrowseGenre | null; rows: T[] }[] = [];
  for (const g of BROWSE_GENRES) {
    const bucket = bySlug.get(g.slug);
    if (bucket?.length) out.push({ genre: g, rows: bucket.sort(sortInGroup) });
  }
  if (other.length) out.push({ genre: null, rows: other.sort(sortInGroup) });
  return out;
}

export function genreFitsType(g: BrowseGenre, type: BrowseType): boolean {
  if (type === "movie") return g.movie.length > 0;
  if (type === "tv") return g.tv.length > 0;
  return g.movie.length > 0 || g.tv.length > 0;
}

/** العمل كما ترسمه بطاقة الشبكة — بلا حقول TMDB التي لا تظهر */
export interface BrowseItem {
  id: number;
  mediaType: "movie" | "tv";
  title: string;
  poster: string | null;
  year: string;
}

export interface BrowseQuery {
  type: BrowseType;
  genre: BrowseGenre | null;
  /** لغة العمل الأصلية */
  lang: BrowseLang | null;
  /** بلد الإنتاج — مع العربية وحدها */
  country: BrowseCountry | null;
  /** معرّف منصّة الاشتراك عند TMDB — القائمة تُجلب من TMDB لا تُكتب هنا */
  provider: number | null;
  /** حقبة الإصدار */
  era: BrowseEra | null;
  /** أدنى تقييم */
  rate: BrowseRate | null;
  /** وسمُ الموضوع — «عن ماذا؟» بجانب «من أيّ نوع؟» */
  tag: BrowseTag | null;
  /** slug جائزة من `awards.ts` — يحوّل الصفوف إلى فائزيها (طلب أحمد) */
  award: string | null;
  /** حالةُ المسلسل — تبويبُ المسلسلات وحده (D-196) */
  status: BrowseStatus | null;
  /** موسمُ الأنمي — تبويبُ الأنمي وحده (D-196) */
  season: BrowseSeason | null;
  /** استوديو الأنمي — تبويبُ الأنمي وحده (D-196) */
  studio: BrowseStudio | null;
  /** 🆕 D-1551 — طولُ العمل: مواسمُ المسلسلات أو حلقاتُ الأنمي */
  length: BrowseLength | null;
  /**
   * 🆕 T723 — **أكثرُ من خيارٍ في السطر الواحد** (أحمد ٣ ديسمبر: «لازم أقدر أختار أكثر من خيار في نفس الصف»): الرابطُ يحمل القيمَ
   * مفصولةً بفاصلة (`p=8,1715`)، وتُطلب من TMDB بـ«أو». **المفردُ أعلاه أوّلُها** — فكلُّ قارئٍ قديمٍ يرى خياراً واحداً كما كان، ولا
   * يكتب المتعدّدَ إلّا ورقةُ التطبيق. الحقبةُ والتقييمُ والطولُ والجائزةُ وموسمُ الأنمي تبقى واحدةً: لا «أو» لها عند TMDB.
   */
  genres: BrowseGenre[];
  langs: BrowseLang[];
  countries: BrowseCountry[];
  providers: number[];
  tags: BrowseTag[];
  statuses: BrowseStatus[];
  studios: BrowseStudio[];
  /** 🆕 T934 — استوديوهاتُ المسلسلات والأفلام (`with_companies`، معرّفاتٌ مقيسة — `core/studios.ts`) */
  companies: BrowseCompany[];
  /** 🆕 T934 — الأعمالُ الأصليّة: شبكةُ العرض الأوّل (`with_networks`) — للمسلسلات وحدَها */
  networks: BrowseCompany[];
  /** هل المستخدم يتصفّح فعلاً؟ لو لا، تبقى صفحة اكتشف على صفوفها المنسّقة */
  active: boolean;
}

/**
 * قراءة الفلتر من معاملات الرابط.
 *
 * كل قيمة غير معروفة تسقط إلى الافتراضي بدل أن ترفع خطأً: الرابط مدخلُ
 * مستخدمٍ يمكن أن يُكتب باليد أو يُشارك بعد تغيّر التصنيف — والروابط
 * القديمة تحمل `sort` الذي سقط من الواجهة، فيُقرأ ويُتجاهل بلا كسر.
 */
export function parseBrowse(params: {
  type?: string;
  win?: string;
  g?: string;
  sort?: string;
  lang?: string;
  co?: string;
  p?: string;
  era?: string;
  rate?: string;
  tag?: string;
  award?: string;
  st?: string;
  se?: string;
  std?: string;
  len?: string;
  cmp?: string;
  net?: string;
}): BrowseQuery {
  const type: BrowseType =
    params.type === "movie" || params.type === "tv" ? params.type : "all";

  // `win` القديم (محور الورقة قبل D-099) يُقرأ ويُتجاهل كـ`sort` —
  // الروابط المشارَكة لا تنكسر، والنوافذ صارت لكل صفٍّ في wm/ws/wa

  /* 🆕 T723 — كلُّ محورٍ متعدّدٍ قائمةٌ بفاصلة؛ المجهولُ منها يسقط وحدَه، والمكرّرُ مرّةً */
  const many = <T,>(raw: string | undefined, find: (v: string) => T | null | undefined): T[] => {
    const out: T[] = [];
    for (const v of (raw ?? "").split(",").map((x) => x.trim()).filter(Boolean)) {
      const hit = find(v);
      if (hit != null && !out.includes(hit)) out.push(hit);
    }
    return out.slice(0, 12);
  };
  const genres = many(params.g, (v) => BROWSE_GENRES.find((g) => g.slug === v && genreFitsType(g, type)));
  const genre = genres[0] ?? null;

  /* 🔴 T724 — اللغةُ والبلدُ قيمةٌ واحدة (TMDB لا يقبل «|» فيهما — مقيسٌ على R394): الأولى وحدَها، فيتّفق كلُّ قارئ
     (صفوفُ TMDB وتصفيةُ الصفوف الشخصيّة `matchesBrowse`) على ما يُطلب، ورابطٌ قديمٌ بقيمتين يُقرأ بأولاهما */
  const lang = many(params.lang, (v) => BROWSE_LANGS.find((l) => l.code === v))[0] ?? null;
  const langs = lang ? [lang] : [];
  // الجنسية محورٌ مستقلّ الآن — لا تتبع اللغة (طلب أحمد 9 Aug)
  const country = many(params.co, (v) => BROWSE_COUNTRIES.find((c) => c.code === v))[0] ?? null;
  const countries = country ? [country] : [];
  const providers = many(params.p, (v) => {
    const n = Number(v);
    return Number.isInteger(n) && n > 0 ? n : null;
  });
  const provider = providers[0] ?? null;
  const era = BROWSE_ERAS.find((e) => e.slug === params.era) ?? null;
  const rateNum = Number(params.rate);
  const rate = (BROWSE_RATES as readonly number[]).includes(rateNum)
    ? (rateNum as BrowseRate)
    : null;
  const tags = many(params.tag, (v) => BROWSE_TAGS.find((x) => x.slug === v));
  const tag = tags[0] ?? null;
  const award = AWARDS.some((a) => a.slug === params.award) ? params.award! : null;
  /* **الثلاثةُ الجديدة (D-196) تُقرأ بلا شرطِ تبويب** — كما تُقرأ الجنسية
     منذ D-174. **والشرطُ في الواجهة لا في القراءة:** الرابطُ المحفوظ
     `?st=ended` يجب أن يُقرأ ولو فُتح من تبويبٍ آخر، **وإلا ضاع بصمت**؛
     و`discoverParams` يحرس ما لا يقبله النوع (الحالة للمسلسلات وحدها). */
  const statuses = many(params.st, (v) => BROWSE_STATUSES.find((x) => x.slug === v));
  const status = statuses[0] ?? null;
  const season = BROWSE_SEASONS.find((x) => x.slug === params.se) ?? null;
  const studios = many(params.std, (v) => BROWSE_STUDIOS.find((x) => x.slug === v));
  const studio = studios[0] ?? null;
  const length = BROWSE_LENGTHS.find((x) => x.slug === params.len) ?? null;
  /* 🆕 T934 — متعدّدان كالمنصّات؛ و«الأصليّة» تُقرأ في كلّ تبويب (الرابطُ المحفوظ لا يضيع) و`discoverParams` يحرس الأفلام */
  const companies = many(params.cmp, (v) => BROWSE_COMPANIES.find((x) => x.slug === v));
  /* ⚠️ والشبكةُ لا تُقرأ للأفلام: `/discover/movie` يتجاهل `with_networks` صامتاً فيعيد كلَّ الأفلام بعنوان «إنتاج Netflix» —
     فتسقط هنا عند القراءة، والسطرُ لا يُرسم في تبويب الأفلام أصلاً */
  const networks = type === "movie" ? [] : many(params.net, (v) => BROWSE_NETWORKS.find((x) => x.slug === v));

  return {
    type,
    genre,
    lang,
    country,
    provider,
    era,
    rate,
    tag,
    award,
    status,
    season,
    studio,
    length,
    genres,
    langs,
    countries,
    providers,
    tags,
    statuses,
    studios,
    companies,
    networks,
    // الجهة (type) لا تجعل التصفّح «نشطاً»: صارت تبويبَ رأسٍ (أفلام/
    // مسلسلات — طلب أحمد) لا فلتراً، وتبديلها يعيد ضبط الرفوف —
    // كالنافذة تماماً. الفلاتر الحقيقية وحدها تقلب الصفحة لوضع النتائج
    active:
      genre !== null ||
      lang !== null ||
      country !== null ||
      provider !== null ||
      era !== null ||
      rate !== null ||
      tag !== null ||
      award !== null ||
      status !== null ||
      season !== null ||
      studio !== null ||
      length !== null ||
      companies.length > 0 ||
      networks.length > 0,
  };
}

/**
 * هل يتجاوز الفلتر ما تقدر عليه قوائم TMDB الجاهزة؟
 *
 * `/trending` و`/movie/upcoming` و`/tv/on_the_air` لا تقبل لغةً ولا مدىً
 * زمنياً ولا عتبة تقييم — تقبل الجهة والنوع الدرامي فقط (والأخير بتصفيةٍ
 * عندنا). فمتى طُلب أحد الثلاثة انتقلنا إلى `/discover` الذي يقبلها كلّها،
 * وضحّينا بجودة الانتقاء التحريري مقابل أن يصل المستخدم إلى ما طلبه.
 *
 * **والوسم منها:** `with_keywords` معاملُ `/discover` وحده، ولا سبيل
 * لتصفية «الرائج» به عندنا — الرائجُ لا يحمل كلماته المفتاحية في نتيجته،
 * فتصفيتُه محلياً تعني نداءً لكل عمل.
 */
export function needsDiscover(q: BrowseQuery) {
  return (
    q.lang !== null ||
    q.country !== null ||
    q.provider !== null ||
    q.era !== null ||
    q.rate !== null ||
    q.tag !== null ||
    /* الثلاثةُ لا تقبلها القوائم الجاهزة أصلاً: `with_status`
       و`with_companies` ومدى التواريخ معاملاتُ `/discover` وحده */
    q.status !== null ||
    q.season !== null ||
    q.studio !== null ||
    /* T934 — الشركاتُ والشبكاتُ معاملا `/discover` وحده */
    q.companies.length > 0 ||
    q.networks.length > 0 ||
    /* D-1551 — الطولُ تصفيةٌ على نتائج `/discover` (تفاصيلُ كلِّ عمل)، والقوائمُ الجاهزة لا تمرّ بها */
    q.length !== null
  );
}

/**
 * بناء رابط «اكتشف» من فلترٍ — القيم الافتراضية تُحذف فيبقى نظيفاً.
 *
 * **وهذه الدالةُ صارت البانيَ الوحيد (D-174):** كان رأس اكتشف يبني الرابط
 * بيده في موضعين (`go` و`goTab`) بنفس السطور السبعة، وهذه الدالة ثالثةً —
 * **ثلاثُ نسخٍ من قاعدةٍ واحدة**، ويوم يُضاف محورُ فلترٍ رابع يُنسى أحدُها.
 * وD-145 تقول: منطقٌ منسوخٌ في ملفّين عيب. فنُودي من الجميع.
 *
 * **و`tab` يسبق `type`:** التبويب هو الشكل الحاليّ (`?tab=shows`)، و`type`
 * شكلٌ قديم يهديه `parseDiscoverTab` إلى تبويبه — فيبقى مقبولاً للروابط
 * المحفوظة، ولا يُكتب من جديد.
 */
export function browseHref(q: {
  /** التبويب المقصود — الشكل الحاليّ، ويسبق `type` */
  tab?: DiscoverTab;
  type?: BrowseType;
  g?: string | null;
  lang?: string | null;
  co?: string | null;
  p?: number | null;
  era?: string | null;
  rate?: number | null;
  tag?: string | null;
  award?: string | null;
  st?: string | null;
  se?: string | null;
  std?: string | null;
  /** 🆕 D-1551 — طولُ العمل */
  len?: string | null;
  /** 🆕 T934 — الاستوديوهات (slugs بفاصلة) */
  cmp?: string | null;
  /** 🆕 T934 — الأعمالُ الأصليّة (slugs بفاصلة) */
  net?: string | null;
  /**
   * 🆕 **«لا فلتر» صريحةً** (D-817) — **تفرّق بين «لم أختر» و«مسحتُ
   * اختياري».** **ورابطٌ عارٍ يعني الأوّل**، **فيطبّق الخادمُ الفلترَ
   * الافتراضيّ عليه** — **ولولا هذه العلامةُ لأعاد الافتراضيُّ ما مسحه
   * القارئُ للتوّ، وهو فعلٌ يُلغي فعلَ صاحبه صامتاً.**
   */
  nf?: boolean;
  /**
   * 🆕 **قائمةٌ ذكيّةٌ يُعدَّل شرطُها** (D-875 — سدادُ دَين D-823 «لا
   * تعديلَ لشرط القائمة الذكيّة بعد إنشائها»): **معرّفُها يركب الرابطَ
   * كما تركبه `nf`** — **فكلُّ لمسةِ فلترٍ تحمله، وإلّا سقط عند أوّل
   * لمسةٍ وضاع وضعُ التعديل صامتاً.** **والرابطُ يبنيه هذا الملفُّ
   * وحدَه** (D-174) فالمعاملُ هنا لا في المكوّن.
   */
  edit?: string | null;
}) {
  const p = new URLSearchParams();
  if (q.tab) {
        /* **كلُّ تبويبٍ يكتب اسمه الآن — ولا تبويبَ «افتراضيّ» في الرابط.**
               كان «الأفلام» يُحذف فيبقى `/news` عارياً، وذاك صحيحٌ يوم كان
                      الافتراضُ ثابتاً في الشيفرة. **وقد صار الافتراض يخصّ صاحبه**
                             (D-179 + عكسُ الترتيب بطلب أحمد) — فالرابط الأعزل معناه «افتح على
                                    تبويبي الأوّل». ولو بقي يعني «الأفلام» أيضاً لتناقض المعنيان:
                                           لمسةُ «أفلام» تكتب `/news`، وصاحبُ ترتيبٍ يبدأ بالمسلسلات يهبط
                                                  عليها. **ورابطٌ يعني شيئين ليس رابطاً.** */
    p.set("tab", q.tab);
  } else if (q.type && q.type !== "all") p.set("type", q.type);
  if (q.g) p.set("g", q.g);
  if (q.lang) p.set("lang", q.lang);
  if (q.co) p.set("co", q.co);
  if (q.p) p.set("p", String(q.p));
  if (q.era) p.set("era", q.era);
  if (q.rate) p.set("rate", String(q.rate));
  if (q.tag) p.set("tag", q.tag);
  if (q.st) p.set("st", q.st);
  if (q.se) p.set("se", q.se);
  if (q.std) p.set("std", q.std);
  if (q.len) p.set("len", q.len);
  if (q.cmp) p.set("cmp", q.cmp);
  if (q.net) p.set("net", q.net);
  if (q.award) p.set("award", q.award);
  if (q.nf) p.set("nf", "1");
  if (q.edit) p.set("edit", q.edit);
  const qs = p.toString();
  return qs ? `/news?${qs}` : "/news";
}

/** مفتاحٌ يتغيّر بتغيّر الفلتر — يُستخدم لإعادة تركيب النتائج وهياكلها */
export function browseKey(q: BrowseQuery, page = 1) {
  return [
    q.type,
    q.genre?.slug ?? "all",
    q.lang?.code ?? "any",
    q.country?.code ?? "any",
    q.provider ?? "any",
    q.era?.slug ?? "any",
    q.rate ?? "any",
    q.tag?.slug ?? "any",
    q.award ?? "any",
    q.status?.slug ?? "any",
    q.season?.slug ?? "any",
    q.studio?.slug ?? "any",
    q.length?.slug ?? "any",
    q.companies.map((x) => x.slug).join(",") || "any",
    q.networks.map((x) => x.slug).join(",") || "any",
    page,
  ].join(":");
}

/**
 * هل الفلترُ محاورُه محلّيّةٌ فقط (نوع · لغة · بلد · منصّة · حقبة · تقييم)؟ الصفوفُ الشخصيّة
 * تُرشَّح بها في مكانها؛ أمّا الوسمُ والجائزةُ والحالةُ والموسمُ والاستوديو فتُسكتها.
 * كانت في `news/page.tsx` وصار لها قارئٌ ثانٍ (التطبيق، D-992).
 */
export function localAxesOnly(b: BrowseQuery): boolean {
  /* D-1551 — والطولُ ليس محلّيّاً: يحتاج تفاصيلَ كلِّ عملٍ من TMDB */
  /* T934 — والاستوديو والشبكةُ كذلك: الصفُّ الشخصيّ لا يحمل شركةَ العمل ولا شبكتَه */
  return !b.tag && !b.award && !b.status && !b.season && !b.studio && !b.length && !b.companies.length && !b.networks.length;
}


/**
 * 🆕 T723 — معرّفاتُ الأنواع المختارة كلِّها لجهةٍ واحدة (اتّحادُها — «أو»)، أو `undefined` بلا نوع.
 */
export function genreIdsOf(b: Pick<BrowseQuery, "genres">, kind: "tv" | "movie"): number[] | undefined {
  if (!b.genres.length) return undefined;
  const ids = [...new Set(b.genres.flatMap((g) => (kind === "tv" ? g.tv : g.movie)))];
  return ids.length ? ids : undefined;
}

/** 🆕 T723 — قيمٌ متعدّدةٌ بـ«أو» عند TMDB (`|`)، أو `null` بلا قيمة */
export function orJoin(xs: readonly (string | number)[]): string | null {
  return xs.length ? xs.map(String).join("|") : null;
}
