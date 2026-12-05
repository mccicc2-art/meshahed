import "server-only";

/* 🆕 T786 — `cache` الذي يعمل في مسارات الـAPI أيضاً (`requestCache.ts`)؛ خارجها هو `cache` من React نفسُه */
import { cache } from "@/lib/requestCache";
import { getSuggestions, animePool, tabPool, recoNote } from "@/lib/suggest";
import { getDismissedTitles, getFollows, getWatchedMovieIds } from "@/lib/data";
import {
  getTrailerKeys,
  backdropUrl,
  yearOf,
  trending,
  resultsByIds,
  ANIME_KEYWORD,
  dropExplicitAnime,
  type SearchResult,
  type TrailerVideo,
} from "@/lib/tmdb";
import { buildSection, shuffleSeeded } from "@/lib/sections";
import { titleOf } from "@/core/media";
import { getAppleTrailerUrl } from "@/lib/appleTrailers";
import { getDict, num, type Dict, type Locale } from "@/core/i18n";
import { browseGenreForId, browseGenreName } from "@/core/browse";
import { originAdjectives } from "@/core/region";
import type { TrailerTab } from "@/core/trailerTabs";
import {
  matchesTrailerFilter,
  trailerFilterActive,
  trailerGenreIds,
  type TrailerFilter,
} from "@/core/trailerFilter";
export { asTrailerTab, TRAILER_TABS, type TrailerTab } from "@/core/trailerTabs";

/**
 * 🆕 **علفُ «ترايلرات لك»** (D-726، مواصفةُ أحمد المكتوبة).
 *
 * 🔑 **ولا محرّكَ ترشيحٍ ثانٍ**: `getSuggestions` هي التي تُطعم «مختار
 * لك» منذ D-494 — **وصفٌّ ثانٍ بمصدرٍ ثانٍ تحت الاسم نفسِه («لك»)
 * يُخرج ترشيحين متناقضين في شاشةٍ واحدة** (D-664: رقمان بقاعدتين تحت
 * اسمٍ واحد). **والمصروفُ من `dismissed_titles` مصروفٌ من الاثنين معاً**
 * — **فزرُّ «ليس لي» يعمل يومَ يُبنى بلا جدولٍ جديدٍ ولا فعلٍ جديد.**
 *
 * ⚠️ **والمقطعُ يُطلب لِما سيُعرض وحدَه** (D-510): `getTrailer` نداءٌ
 * أو نداءان لكلِّ عمل، **فلا يُسأل عن ثلاثمئة اقتراحٍ ليُعرض عشرة.**
 * **وردودُ TMDB مخبَّأةٌ ساعةً** (`revalidate: 3600` في `tmdb.ts`) —
 * **فالكلفةُ الحقيقيّةُ أوّلُ قارئٍ في الساعة لا كلُّ فتحة.**
 *
 * ⚠️ **وما لا مقطعَ له يسقط ولا يترك بطاقةً فارغة** (شرطُ أحمد حرفاً،
 * وهو D-222 نفسُها: الصفرُ لا يُرسم) — **ولذلك يُطلب ضِعفُ المطلوب
 * تقريباً ثمّ يُقصّ بعد التصفية، لا قبلها.**
 */
export interface TrailerItem {
  tmdbId: number;
  mediaType: "tv" | "movie";
  title: string;
  /** مفتاحُ يوتيوب — **لا رابطٌ كامل**: القالبُ يُبنى عند الرسم */
  videoKey: string;
  backdrop: string | null;
  /** **المسارُ الخامُ لا الرابط** — `follow` تخزّن المسار (D-718: يُخزَّن ما يُرسم) */
  posterPath: string | null;
  year: string;
  /** اسمُ أوّلِ نوعٍ بلغة القارئ — «Action» تحت الاسم في تصميمه */
  genre: string | null;
  /**
   * 🆕 **نسبةُ العمل** (D-729، حكمُه: «جنب التصنيف اكتب إذا عمل أمريكي
   * أو مصري وهكذا») — **`countryAdjective` من D-562 حرفاً** (القاعدة ٣):
   * **جدولُ النسب مكتوبٌ منذ ذلك اليوم بلغتين**، **ومن كتب «أمريكي»
   * ثانيةً كتب سلّماً ثانياً يفترق عند أوّل بلدٍ يُضاف.**
   * ⚠️ **و`origin_country` وحدَه ما يصل في ردِّ القائمة** — **وبلدانُ
   * الإنتاج في التفاصيل ولا تُطلب لأجل سطر** (D-510).
   */
  country: string | null;
  /**
   * 🆕 **نبذةُ العمل** (D-729، حكمُه: «إذا فتحت قائمة الترايلر أبغاه
   * يعرض النبذة») — **مجّانيّةٌ في ردِّ القائمة**، **ولا نداءَ لأجلها.**
   * ⚠️ **وتُعرض في الصفحة الكاملة وحدَها**: **صفُّ اكتشف بطاقاتٌ
   * تُمرَّر، وثلاثةُ أسطرٍ في كلٍّ تُطيل الصفَّ بلا أن تُقرأ** (D-510).
   */
  overview: string | null;
  /**
   * 🆕 **بدائلُ المقطع مرتّبةً** (D-743) — **الأوّلُ هو `videoKey`
   * نفسُه، وما بعده يُجرَّب حين يرفض يوتيوب الأوّل** (حجبٌ بلدِيٌّ أو
   * تعطيلُ تضمين). **والحجبُ لا يُتوقّع، يُكتشف.**
   */
  videoKeys: string[];
  /**
   * 🔴 🆕 **ملفُّ فيديو أصيلٌ إن وُجد** (D-758) — معاينةُ iTunes بصيغة
   * MP4 تُشغَّل في `<video>` مباشرةً: **أوّلُ إطارٍ بمئات المللي ثانية
   * بدل ثواني إقلاع صفحةِ يوتيوب.** **والغيابُ سقوطٌ إلى مفاتيح يوتيوب
   * لا عطل** — أفلامٌ إنجليزيّةُ الاسم في الغالب، والباقي على D-757.
   */
  fileUrl: string | null;
  /**
   * «لأنك تحبّ …» — **نصُّ `getSuggestions` نفسُه لا صياغةٌ ثانية**.
   * ⚠️ **واختياريٌّ منذ D-734**: **تبويباتُ الكتالوج لا سببَ شخصيَّ لها**
   * — **وسطرُ «لأنك…» تحت عملٍ رائجٍ عالميّاً كذبٌ صغير** (D-217)،
   * **والغيابُ أصدقُ من صياغةٍ عامّة.**
   */
  note?: string;
  /**
   * 🆕 **وسمُ المقطع** (D-772، بلاغُ أحمد: «الفيديوهات قليلة… وش فيه
   * أفكار لزيادة المقاطع؟») — **«تشويقة» · «الإعلان ٢» · «مشهد»**.
   * 🔑 **والعلفُ صار بطاقةً لكلِّ مقطعٍ لا لكلِّ عمل**: **قِيس على
   * المنشور أنّ الصفحة تُنزّل ٥٥ مفتاحاً لأربعةَ عشرَ عملاً وتعرض
   * اثني عشر** — **ثلاثةٌ وأربعون مقطعاً منزَّلاً ومدفوعَ الثمن لا
   * يراها أحد.** **والزيادةُ من الحمولة القائمة بصفر نداء.**
   * ⚠️ **والوسمُ شرطُ الفهم لا زينة**: **بطاقتان لعملٍ واحدٍ بلا وسمٍ
   * تُقرآن تكراراً** — **والأولى (الإعلان الرسميّ) بلا وسمٍ عمداً:
   * هي الأصلُ وما بعدها هو الذي يحتاج تعريفاً.**
   */
  clipLabel: string | null;
}

/**
 * **أرضيّةُ المسبار** — كم عملاً يُسأل عن مقطعه على الأقلّ.
 * ⚠️ **واسمُه صار أرضيّةً لا عدداً منذ D-756**: **الرقمُ الفعليُّ من
 * `probeFor(limit)`** — **وثابتٌ تغيّر معناه ولم يتغيّر تعليقُه يكذب على
 * أوّل قارئٍ بعده.**
 * **وما زاد على الحاجة ثمنُه نداءٌ لا يُعرض.**
 */
const PROBE = 14;

/**
 * 🆕 **ومسبارُ الأنمي أوسعُ لأن معدنَه أفقر** (D-739، بحكم أحمد بعد أن
 * عُرض الثمن): **أربعةٌ من أربعةَ عشرَ عنوانَ أنمي لها ترايلر عند TMDB**
 * — **والرافّةُ تُقصّ عند مصدرِها لا عند سقفها**، فالتبويبُ يُخرج أربعاً
 * مهما رفعنا `limit`.
 * 🔑 **والقاعدةُ: المسبارُ يقاس بخصوبة مصدره لا برقمٍ واحدٍ للجميع** —
 * **ورقمٌ واحدٌ لخمسة مصادرَ يُنصف أغناها ويُجحف أفقرَها.**
 * ⚠️ **والثمنُ معلَنٌ ومحصور**: أربعون نداءَ فيديو بدل أربعةَ عشرَ
 * **عند أوّل رسمٍ لتبويب الأنمي وحدَه** — **ولم يُرفع للتبويبات الأربعة
 * الباقية** لأن معدنَها لا يحتاجه، **وما زاد على الحاجة ثمنُه نداءٌ لا
 * يُعرض** (السطرُ فوق، ولم يُنقض).
 */
const PROBE_ANIME = 40;

/**
 * 🔴 🆕 **مفتاحُ القرعة — دلوٌ زمنيٌّ من عشر دقائق** (D-747).
 *
 * 🔑 **يتغيّر مع الزيارات ولا يتغيّر مع الرسم**: **فالقارئُ يرى وجوهاً
 * جديدةً كلَّما عاد** (وهو مطلبُ D-740)، **ولا يُسحب المقطعُ من تحت
 * عينه حين يضغط «أضف لقائمتي»** (وهو بلاغُ اليوم).
 * ⚠️ **وعشرٌ لا دقيقة**: **جلسةُ تصفّحٍ واحدةٌ تسع عشرَ دقائقَ بسهولة**،
 * **ومفتاحٌ يتغيّر كلَّ دقيقةٍ يعيد العطلَ لمن أطال النظر.**
 */
function drawKey(): number {
  return Math.floor(Date.now() / 600000);
}

/**
 * 🔑 **والسقفُ المطلوبُ من `getSuggestions` هو سقفُ «مختار لك» نفسُه**
 * (D-726): **الدالّةُ مخبَّأةٌ للطلب بوسائطها** — **فسقفٌ مختلفٌ هنا
 * يُبطل الخبيئةَ صامتاً ويخلط الترشيحَ مرّتين في فتحةٍ واحدة.**
 * **والقصُّ عندنا بعد القراءة لا عندها.**
 */
const POOL = 300;

/**
 * 🔴 🆕 **والمسبارُ يتبع المطلوب لا رقماً واحداً للجميع** (D-756).
 *
 * **رفعتُ سقفَ العلف من ١٢ إلى ١٤ ليبقى فائضٌ تُملأ منه الخانات، والمسبارُ
 * ١٤ على حاله** — **فالفائضُ لا وجودَ له إلّا إن كان لكلِّ أربعةَ عشرَ
 * عملاً ترايلر**، **وسقفٌ يساوي مسبارَه فائضُه صفرٌ بالتعريف.**
 * 🔑 **والقاعدةُ مكتوبةٌ في رأس هذا الملفّ منذ D-726**: «**يُطلب ضِعفُ
 * المطلوب تقريباً ثمّ يُقصّ بعد التصفية**» — **ورفعُ السقف بلا رفع
 * المسبار نقضٌ لها بلا أن يُقصد.**
 * ⚠️ **ورايلُ اكتشف لا يدفع شيئاً**: ستٌّ تُعرض وتسعٌ تُطلب **فيبقى
 * مسبارُه أربعةَ عشرَ كما كان** — **والسطحُ الذي طُلبت له السرعةُ لا
 * يُحمَّل ثمنَ سطحٍ آخر.**
 */
function probeFor(limit: number): number {
  return Math.min(24, Math.max(PROBE, Math.ceil(limit * 1.5)));
}

/**
 * 🔴 **والتبويبُ فلترٌ لا زينة** (D-731، بلاغُ أحمد: «في صفحة الأفلام
 * والأنمي لا يظهر لي ترايلر») — **وهي عينُ الشكوى التي أصلحها الصفُّ
 * المجاور قبل شهر**: «بيكد فور يو فالأفلام قاعد يقترح مسلسلات».
 * 🔑 **وقد قرأتُ ذلك السطرَ يومَ بنيتُ هذا الصفَّ ولم أطبّقه**: **أخذتُ
 * من `getSuggestions` بِركتَها ولم آخذ شرطَها** — **ووراثةُ المصدر
 * ليست وراثةَ قواعده.**
 * ⚠️ **والشرطان لا شرطٌ واحد** (D-197 وسابقةُ ١٢ أغسطس): الجهةُ
 * **وألّا يكون أنمي** — **فمن يتابع أنمي تأتيه مقترحاتُ أنميٍ فتظهر في
 * تبويب المسلسلات**، وله تبويبُه.
 * ⚠️ **والتصفيةُ قبل السَّبر لا بعده**: **لو سبرتُ أربعةَ عشرَ ثمّ
 * صفّيتُ لخرج الصفُّ فارغاً في تبويبٍ مليء** — **والقصُّ يسبق التصفية
 * عطلٌ صامت.**
 */
export type TrailerScope = "movies" | "shows" | "anime";

export type TrailerPin = { mediaType: "movie" | "tv"; tmdbId: number };

export function asTrailerScope(raw: string | null | undefined): TrailerScope | undefined {
  return raw === "movies" || raw === "shows" || raw === "anime" ? raw : undefined;
}

export function parseTrailerAt(raw: string | null | undefined): TrailerPin | undefined {
  const match = /^(movie|tv)-(\d+)$/.exec(raw ?? "");
  if (!match) return undefined;
  const tmdbId = Number(match[2]);
  return Number.isSafeInteger(tmdbId) && tmdbId > 0
    ? { mediaType: match[1] as TrailerPin["mediaType"], tmdbId }
    : undefined;
}

/**
 * 🆕 **تبويباتُ صفحة الترايلرات** (D-734، المرحلةُ الثانية بحكمه).
 *
 * 🔑 **و«لك» وحدَها شخصيّةٌ والأربعُ الباقية كتالوج**: **تبويبٌ يُصفّي
 * ترشيحَك الشخصيَّ يبقى فقيراً بفقر مكتبتك** — **ومن فتح «أفلام» يريد
 * أفلاماً لا أفلاماً تخصّه.** **والشخصيُّ له تبويبُه الأوّل.**
 * ⚠️ **والمصادرُ قائمةٌ كلُّها**: `trending()` و`buildSection("most-popular")`
 * **بحرّاسها وكتمِ لغاتها** (D-545) — **ولا مصدرَ سادسٌ يُكتب لهذه
 * الصفحة** (القاعدة ٣/D-731: وراثةُ المصدر تعني وراثةَ قواعده).
 */
/* 🔴 **والمفرداتُ في `trailerTabs.ts` لا هنا** — هذا الملفُّ
   `server-only`، **وشريطُ الرقائق عميل** (انظر رأسَ ذلك الملفّ). */

/**
 * 🆕 **الأنواعُ التي تستحقّ بطاقةً بنفسها** (D-772).
 * ⚠️ **و«خلف الكواليس» و«الأخطاء» ليست ترايلرات**: تبقى بدائلَ خانةٍ
 * حين يرفض يوتيوب مقطعاً، **ولا تُرقّى بطاقةً في علفِ إعلانات** —
 * **وصفحةٌ اسمُها «ترايلرات» تعرض لقطاتِ كواليسَ تكذب على اسمها**
 * (D-664: الاسمُ يقول قاعدتَه).
 */
const CLIP_TYPES = new Set(["Trailer", "Teaser", "Clip"]);

/** **وسمُ البطاقة** — والأوّلُ الرسميُّ بلا وسمٍ عمداً (هو الأصل) */
function clipLabelOf(v: TrailerVideo, ordinal: number, locale: Locale, t: Dict): string | null {
  const n = num(ordinal, locale);
  if (v.type === "Teaser") return ordinal > 1 ? `${t.clipTeaser} ${n}` : t.clipTeaser;
  if (v.type === "Clip") return ordinal > 1 ? `${t.clipScene} ${n}` : t.clipScene;
  return ordinal > 1 ? `${t.clipTrailer} ${n}` : null;
}

/**
 * 🔴 🆕 **التوزيعُ دائريٌّ لا متتابع** (D-772): **مقطعٌ من كلِّ عملٍ
 * أوّلاً ثمّ نعمّق** — **فلا يقع عملان متجاوران لعملٍ واحد**، **ورأسُ
 * العلف يبقى أعرضَ تنويعاً كما كان.** **والتتابعُ (كلُّ مقاطع العمل
 * معاً) كان سيقلب صفحةَ اكتشافٍ إلى أرشيفِ عملٍ واحد.**
 */
function interleaveClips(
  titles: { base: Omit<TrailerItem, "clipLabel">; videos: TrailerVideo[] }[],
  limit: number,
  perTitle: number,
  locale: Locale,
  t: Dict,
): TrailerItem[] {
  const out: TrailerItem[] = [];
  const depth = Math.max(1, perTitle);
  /* **بطاقاتُ كلِّ عملٍ وبدائلُه تُحسب مرّةً** — ودورانٌ يعيد حسابَها
     في كلِّ جولةٍ يكرّر العملَ بلا فائدة */
  const plan = titles.map(({ base, videos }): { base: Omit<TrailerItem, "clipLabel">; cards: (TrailerVideo | null)[]; spares: string[] } => {
    /* **البطاقاتُ من الأنواع الثلاثة وحدَها** — وعملٌ لا يملك منها
       شيئاً يأخذ أوّلَ ما عنده بطاقةً واحدة: **إسقاطُه بالكامل خسارةُ
       عملٍ كاملٍ ثمناً لوسمٍ** (D-222: الصفرُ لا يُرسم، وهذا ليس صفراً). */
    const typed = videos.filter((v) => CLIP_TYPES.has(v.type));
    const cards = typed.length ? typed : videos.slice(0, 1);
    /* 🆕 T411 — بلا مقطعٍ في يوتيوب (المطلوبُ بعينه وحدَه يصل هنا هكذا): بطاقةٌ واحدةٌ بلا مفتاح — تعمل من ملفّ آبل إن وُجد،
       وإلّا تُرسم بوسم «غير متاح» */
    if (!cards.length) return { base, cards: [null], spares: [] };
    /* 🔑 **والبدائلُ ما لم يصر بطاقةً** (D-756 محفوظةً): **سلسلةُ
       الاحتياط تبقى لكلِّ بطاقة** — **لكنّها لا تحمل مفتاحاً هو نفسُه
       بطاقةٌ مجاورة**، **وإلّا عرض الاحتياطُ ما تعرضه جارتُه.** */
    const asCards = new Set(cards.slice(0, depth).map((v) => v.key));
    const spares = videos.filter((v) => !asCards.has(v.key)).map((v) => v.key);
    return { base, cards, spares };
  });
  for (let round = 0; round < depth && out.length < limit; round++) {
    for (const { base, cards, spares } of plan) {
      if (out.length >= limit) break;
      const v = cards[round];
      if (v === null) {
        out.push({ ...base, videoKey: "", videoKeys: [], clipLabel: null });
        continue;
      }
      if (!v) continue;
      /* **ورتبةُ الوسم داخل نوعه**: «الإعلان ٢» يعني ثانيَ إعلانٍ لا
         ثانيَ مقطعٍ أيّاً كان — **ورقمٌ يعدّ غيرَ ما يسمّيه يكذب.** */
      const ordinal = cards.slice(0, round + 1).filter((x) => x?.type === v.type).length;
      out.push({
        ...base,
        videoKey: v.key,
        videoKeys: [v.key, ...spares],
        /* **وملفُّ آبل للأولى وحدَها** — هو معاينةُ العمل لا هذا المقطع */
        fileUrl: round === 0 ? base.fileUrl : null,
        clipLabel: clipLabelOf(v, ordinal, locale, t),
      });
    }
  }
  return out;
}

/**
 * **صفٌّ من TMDB يصير بطاقةَ ترايلر** — **ووصفةٌ واحدةٌ للتبويبات
 * الخمسة** (القاعدة ٣): **ما يفترق بينها هو المصدرُ وحدَه.**
 */
async function shape(
  rows: SearchResult[],
  locale: Locale,
  limit: number,
  /* 🆕 **والمسبارُ وسيطٌ لا ثابتٌ مخبوء** (D-739): **الوصفةُ واحدةٌ
     للتبويبات الخمسة والمتبدِّلُ سعةُ الغرفة لا شكلُها** — **وفرعٌ
     `if (tab === "anime")` داخل الوصفة هو كيف تفترق الوصفةُ يوماً.**
     ⚠️ **وهو قبل `note` لا بعده** (D-756): **كلُّ مُنادٍ يمرّره
     و`note` وحدَه اختياريّ** — **ووسيطٌ واجبٌ خلف اختياريٍّ لا يُترجَم.** */
  probe: number,
  /* 🆕 **وكم بطاقةً لكلِّ عمل** (D-772) — **واحدةٌ افتراضاً**: **رايلُ
     اكتشف صفُّ تصفّحٍ لا علفُ مشاهدة**، **وعملٌ يأخذ خانتين من تسعٍ
     فيه يضيّق التنويعَ الذي وُجد الصفُّ لأجله** (D-510 روحاً).
     **وصفحةُ الترايلرات وحدَها تعمّق** — الطلبُ كان لها. */
  perTitle: number,
  note?: (r: SearchResult) => string | undefined,
  /* 🆕 T411 — العملُ الذي فُتحت الصفحةُ عليه (`?at=`): لا يسقط إن لم يكن له مقطع (انظر أدناه) */
  keep?: TrailerPin,
): Promise<TrailerItem[]> {
  const t = getDict(locale);
  /* 🆕 T454 — الأنمي الفاضح يسقط قبل سؤال المقاطع (ecchi/hentai — `dropExplicitAnime`) */
  const clean = await dropExplicitAnime(rows.slice(0, probe + 6));
  const withKeys = await Promise.all(
    clean
      .slice(0, probe)
      .map(async (r): Promise<{ base: Omit<TrailerItem, "clipLabel">; videos: TrailerVideo[] } | null> => {
      const mediaType = r.media_type === "movie" ? ("movie" as const) : ("tv" as const);
      /* 🆕 **ونداءا المقطع والملفّ يجريان معاً** (D-758): مهلةُ آبل
         ٢٫٥ث سقفاً وخبيئتُه أسبوعٌ — **فلا يضيف غيابُه إلى زمن الصفّ
         شيئاً يُذكر، ووجودُه يقلب البطاقةَ إلى مسار الملفّ.**
         ⚠️ **والاسمُ للبحث أصليُّ العملِ الإنجليزيُّ لا المعرَّب**:
         بحثُ آبل بأسمائهم، **والحارسُ اللاتينيُّ في الدالّة نفسِها.** */
      const [trailer, fileUrl] = await Promise.all([
        getTrailerKeys(mediaType, r.id).catch(() => null),
        mediaType === "movie"
          ? getAppleTrailerUrl(r.original_title ?? r.title, yearOf(r))
          : Promise.resolve(null),
      ]);
      /* 🆕 T411 (اختيارُ أحمد «ب») — **المطلوبُ بعينه يبقى ولو بلا مقطع**: بطاقتُه بصورته واسمه وتفاصيله ووسمِ «المقطع غير
         متاح» (`TrailerFeed`)، كما تبقى منذ D-1308 حين يرفض يوتيوب مقاطعَه. من طلب عملاً لا يُعطى غيرَه بصمت؛ والباقي
         يسقط كما كان (D-222). */
      const kept = !!keep && keep.tmdbId === r.id && keep.mediaType === mediaType;
      if (!trailer?.keys.length && !kept) return null;
      const g = r.genre_ids?.length ? browseGenreForId(r.genre_ids[0]) : null;
      const country: string | null =
        originAdjectives({ origin: r.origin_country }, locale === "en" ? "en" : "ar", 1)[0] ?? null;
      return {
        videos: trailer?.videos ?? [],
        base: {
        tmdbId: r.id,
        mediaType,
        title: titleOf(r),
        videoKey: trailer?.keys[0] ?? "",
        videoKeys: trailer?.keys ?? [],
        fileUrl,
        /* 🆕 **والغلافُ `w1280` لا `w780`** (D-756): **البطاقةُ تبلغ
           ١٠٣٠px على سطح المكتب** (D-755) **فمصدرٌ بعرض ٧٨٠ يُمطّ**،
           **والصورةُ هي كلُّ ما يُرى قبل أوّل إطارٍ وبعد كلِّ توقّف.**
           ⚠️ **ولا كلفةَ شبكةٍ على القارئ**: **`/_next/image` يقصّها إلى
           مقاس مكانها ويخبّئها** — **والأكبرُ مصدرٌ أنقى لا حمولةٌ أثقل.** */
        backdrop: backdropUrl(r.backdrop_path ?? null, "w1280"),
        posterPath: r.poster_path ?? null,
        year: yearOf(r) ?? "",
        genre: g ? browseGenreName(g, locale) : null,
        country,
        /* **والفارغُ يُكتب غائباً لا سلسلةً فارغة** (D-167/D-222) */
        overview: r.overview?.trim() || null,
        note: note?.(r),
        },
      };
    }),
  );
  const titles = withKeys.filter((x): x is NonNullable<typeof x> => x !== null);
  return interleaveClips(titles, limit, perTitle, locale, t);
}

/**
 * 🆕 **خياراتُ العلف** (D-772) — **الصفحةُ وعمقُ المقاطع**.
 * 🔑 **و`page` نافذةٌ في البِركة نفسِها لا مصدرٌ ثانٍ**: `getSuggestions`
 * تعيد ثلاثمئة، و`buildSection` تقبل سقفاً — **فالدفعةُ التالية قصٌّ
 * أبعدُ من الشيء نفسِه**، **ومصدرٌ ثانٍ للدفعة الثانية كان سيُخرج
 * ترشيحين متناقضين تحت اسمٍ واحد** (D-664/D-731).
 */
export interface TrailerFeedOpts {
  /** دفعةٌ صفريّةُ الأساس — ما بعد الأولى يُطلب عند بلوغ آخر العلف */
  page?: number;
  /** كم بطاقةً لكلِّ عمل (الرايل واحدة، وصفحةُ الترايلرات أعمق) */
  perTitle?: number;
  /** نطاقُ «لك» وحدَه — والتبويباتُ الأربعةُ نطاقُها اسمُها */
  scope?: TrailerScope;
  /** 🆕 D-1311: فلترُ الصفحة (نوع · إصدار · لغة) — غيابُه العلفُ كما كان حرفاً */
  filter?: TrailerFilter;
}

const sideOf = (r: SearchResult): "movie" | "tv" => (r.media_type === "movie" ? "movie" : "tv");

const todayIso = () => new Date().toISOString().slice(0, 10);

/**
 * 🆕 **بِركةُ تبويبِ كتالوجٍ تحت فلتر** (D-1311).
 *
 * 🔴 **والفلترُ شرطُ المصدر لا حارسٌ بعده** — درسُ D-739 في هذا الملفّ بحرفه: «الأكثرُ شعبيّةً» أربعةٌ
 * وعشرون صفّاً، ومن صفّاها بـ«رعب · كوري» بعد سحبها لم يبقَ له ما يُسبر. فالنوعُ واللغةُ والتاريخُ تُرسل
 * إلى `/discover` نفسِه.
 * 🔑 **ومصدران قائمان لا ثالثٌ يُكتب** (القاعدة ٣/D-731): `my-row` (الصادرُ بالشعبيّة) و`upcoming`
 * (القادم) من `buildSection` — **بحرّاسهما**: الأنمي والأطفالُ والتوك شو واللغاتُ المستبعدة.
 * ⚠️ **و«الكلّ» مصدران معاً**: `my-row` يشترط حدّاً أدنى من الأصوات فيُسقط ما لم يصدر — وصفحةُ
 * ترايلراتٍ بلا القادم تُسقط نصفَ سببها.
 * ⚠️ **واللغةُ نداءٌ لكلِّ لغة**: `with_original_language` يقبل واحدة. والثمنُ قائمةٌ أو قائمتان لكلِّ
 * لغةٍ مختارة، مخبَّأةٌ ساعة — **ونداءاتُ الفيديو لا تزيد**: المسبارُ هو هو.
 */
async function filteredCatalogue(
  media: "movie" | "tv" | "anime",
  f: TrailerFilter,
  need: number,
): Promise<SearchResult[]> {
  const side = media === "movie" ? "movie" : "tv";
  const genreIds = f.genres.length ? trailerGenreIds(f.genres, side) : undefined;
  /* نوعٌ بلا مقابلٍ في هذه الجهة — الفراغُ أصدقُ من قائمةٍ لم تُصفَّ (D-075) */
  if (genreIds && !genreIds.length) return [];
  const today = todayIso();
  const pulls: Promise<SearchResult[]>[] = [];
  for (const lang of f.langs.length ? f.langs : [null]) {
    const base = {
      lang,
      ...(media === "anime" ? { keywords: [ANIME_KEYWORD] } : {}),
    };
    if (f.release !== "soon") {
      pulls.push(
        buildSection("my-row", { media, base: { ...base, to: today }, genreIds, active: true }, need).catch(() => []),
      );
    }
    if (f.release !== "out") {
      pulls.push(buildSection("upcoming", { media, base, genreIds, active: true }, need).catch(() => []));
    }
  }
  const seen = new Set<string>();
  return (await Promise.all(pulls))
    .flat()
    .filter((r) => {
      const k = `${sideOf(r)}-${r.id}`;
      if (seen.has(k)) return false;
      seen.add(k);
      /* **والقاعدةُ تُعاد على ما عاد**: `upcoming` يسحب جهتَي الأنمي معاً، ورقمُ نوعِ جهةٍ لا يقرؤه
         نداءُ الأخرى كما قُصد */
      return matchesTrailerFilter(r, f, sideOf(r), today);
    });
}

/**
 * **علفُ تبويبٍ واحد** (D-734).
 * ⚠️ **والصمتُ عند فشل المصدر** — تبويبٌ فارغٌ خيرٌ من صفحةٍ ساقطة.
 */
/**
 * 🔴 🆕 **ما رآه القارئُ أو رفضه — يُستبعد من التبويبات كلِّها** (D-790،
 * بلاغُ أحمد بلقطةِ ترايلر «ناروتو»: «هذا أنا شايفه، المفروض ما يقترحه
 * لي في الترايلر»).
 *
 * 🔴 **والعطلُ أنّ التبويبات الأربعةَ لم تكن تعرف مكتبتَه أصلاً**:
 * «لك» وحدَها كانت تُصفّي (`getSuggestions` تُسقط المتابَعَ والمُشاهَدَ
 * والمصروف)، **والكتالوجُ يُسحب من TMDB ويُعرض كما جاء** — **فناروتو
 * المكتملُ في مكتبته يعود إليه ببطاقةٍ تعرض عليه «أضفه لقائمتي».**
 *
 * ⚖️ **وهذا لا ينقض D-734** («من فتح أفلاماً يريد أفلاماً لا أفلاماً
 * تخصّه»): **تلك تمنع تضييقَ المصدر على ذوقه**، **وهذه تطرح بضعةَ
 * عشراتٍ رآها من كتالوجٍ بالآلاف** — **وطرحُ المرئيِّ ليس تضييقاً على
 * الذوق، بل هو الفرقُ بين «اكتشف» و«أرشيفُ ما عندك».**
 *
 * ⚠️ **ومجموعتان بالجهة لا مجموعةٌ بالمعرّف وحدَه**: **معرّفات TMDB
 * تتكرّر بين الأفلام والمسلسلات** — **ومجموعةٌ واحدةٌ كانت ستكتم فيلماً
 * بريئاً لأن رقمَه رقمُ مسلسلٍ يتابعه.**
 * ⚠️ **و«غير مهتم» بلا جهةٍ مخزَّنة** فيُستبعد من الاثنتين — **وقولُه
 * «لا» مرّةً أصدقُ من دقّةِ جهةٍ لا نملكها.**
 * ⚠️ **والتصفيةُ قبل السَّبر لا بعده** — قاعدةُ D-731 في هذا الملفّ.
 */
const seenByMedia = cache(async function seenByMedia(): Promise<{
  tv: Set<number>;
  movie: Set<number>;
}> {
  const [follows, dismissed, watchedMovies] = await Promise.all([
    getFollows().catch(() => []),
    getDismissedTitles().catch(() => new Set<number>()),
    getWatchedMovieIds().catch(() => new Set<number>()),
  ]);
  const tv = new Set<number>();
  const movie = new Set<number>();
  for (const f of follows) (f.media_type === "movie" ? movie : tv).add(f.tmdb_id);
  for (const id of watchedMovies) movie.add(id);
  for (const id of dismissed) {
    tv.add(id);
    movie.add(id);
  }
  return { tv, movie };
});

/** يقرأ جهةَ الصفّ، **وما لا جهةَ له يأخذ جهةَ تبويبه** — لا يُخمَّن */
function unseen(
  rows: SearchResult[],
  seen: { tv: Set<number>; movie: Set<number> },
  fallback: "tv" | "movie",
): SearchResult[] {
  return rows.filter((r) => {
    const media =
      r.media_type === "movie" ? "movie" : r.media_type === "tv" ? "tv" : fallback;
    return !seen[media].has(r.id);
  });
}

/**
 * 🆕 **تكملةُ «لك» و«رائج» من الكتالوج تحت فلتر** (D-1313، بلاغُ أحمد بتسجيلين: «ليش ما يظهر رعب ف فور يو؟
 * حتى ان كان فلم» · «نفس الشيء فالعربي»).
 *
 * 🔴 **العطلُ فقرُ البِركة لا خطأُ الفلتر**: «لك» ثلاثمئةُ اقتراحٍ من مكتبته، و«رائج» عشرون عملاً من يومِ
 * TMDB — ومن صفّاهما بـ«رعب» أو «عربي» قد لا يجد فيهما واحداً، والتبويبان المجاوران يعرضان العشرات.
 * 🔑 **فالمطابقُ من البِركة أوّلاً ثمّ الأشهرُ المطابقُ من الكتالوج**: صاحبُ الفلتر طلب نوعاً، وصفحةٌ فارغةٌ
 * بجوار تبويبٍ مليءٍ تُقرأ عطلاً. **والمكمِّلُ بلا سطرِ «لأنك…»** — لا بذرةَ له في مكتبته (D-734).
 * ⚠️ **وبلا فلترٍ لا يُنادى**: التبويبان كما كانا حرفاً. **والثمنُ** قوائمُ `filteredCatalogue` للجهتين،
 * مخبَّأةٌ ساعة، ولا نداءَ فيديو زائد.
 */
async function catalogueFill(
  medias: ("movie" | "tv" | "anime")[],
  f: TrailerFilter,
  need: number,
  seen: { tv: Set<number>; movie: Set<number> },
  have: SearchResult[],
): Promise<SearchResult[]> {
  const taken = new Set(have.map((r) => `${sideOf(r)}-${r.id}`));
  const pulled = await Promise.all(medias.map((m) => filteredCatalogue(m, f, need).catch(() => [])));
  return pulled
    .flat()
    .filter((r) => {
      const k = `${sideOf(r)}-${r.id}`;
      if (taken.has(k) || seen[sideOf(r)].has(r.id)) return false;
      taken.add(k);
      return true;
    })
    .sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0));
}

export async function getTrailerTabFeed(
  tab: TrailerTab,
  limit: number,
  locale: Locale,
  opts: TrailerFeedOpts = {},
): Promise<TrailerItem[]> {
  const page = Math.max(0, opts.page ?? 0);
  const perTitle = opts.perTitle ?? 1;
  if (tab === "for-you") return getTrailerFeed(limit, locale, opts.scope, undefined, opts);
  const seen = await seenByMedia();
  const filter = opts.filter && trailerFilterActive(opts.filter) ? opts.filter : undefined;
  if (tab === "trending") {
    const today = todayIso();
    /* D-1311 — **«الرائج» بِركةٌ واحدةٌ فيُصفّى بعد سحبه**: لا مصدرَ أعمقَ له يُرسل إليه الفلتر */
    const matched = unseen(await trending().catch(() => []), seen, "tv").filter(
      (r) => !filter || matchesTrailerFilter(r, filter, sideOf(r), today),
    );
    /* D-1313 — والرائجُ المطابقُ أوّلاً ثمّ تكملةُ الكتالوج (انظر `catalogueFill`) */
    const rows = filter
      ? [...matched, ...(await catalogueFill(["movie", "tv"], filter, probeFor(limit) * (page + 1), seen, matched))]
      : matched;
    /* **و«الرائج» بِركةٌ واحدةٌ لا تُعمَّق**: مصدرُه صفحةُ اليوم عند
       TMDB — **والدفعةُ التالية تنزل فيها لا تطلب صفحةً لا وجودَ لها.** */
    return shape(rows.slice(page * probeFor(limit)), locale, limit, probeFor(limit), perTitle);
  }
  const media = tab === "anime" ? "anime" : tab === "movies" ? "movie" : "tv";
  /* 🆕 **والأنمي يُسحب أوسعَ ويُسبر أوسع** (D-739): **توسيعُ المسبار
     بلا توسيع السحب لا يجد ما يسبره** — الرقمُ الواحدُ يخدم الطرفين. */
  const probe = tab === "anime" ? PROBE_ANIME : probeFor(limit);
  if (filter) {
    const rows = await filteredCatalogue(media, filter, probe * (page + 1));
    return shape(
      shuffleSeeded(unseen(rows, seen, media === "movie" ? "movie" : "tv"), drawKey()).slice(page * probe),
      locale,
      limit,
      probe,
      perTitle,
    );
  }
  /* 🔴 🆕 **ومفتاحُ الأنمي شرطُ المصدر لا حارسٌ بعده** (D-739، بعد قياسٍ
     حيٍّ أثبت أن توسيع المسبار وحدَه لم يرفع الأربعةَ صفّاً واحداً):
     **كنتُ أطلب «الأكثرَ شعبيّةً» عامّاً ثمّ أُسقط ما ليس أنمي** —
     **فالبِركةُ تُصفَّى بعد سحبها، ولا يبقى منها ما يُسبر أصلاً.**
     🔑 **والقاعدةُ مكتوبةٌ في `sections.ts` بحرفها**: «**الأنمي
     `/discover` دائماً: `/popular` لا يقبل مفتاحاً**» — **ومكتوبةٌ ثانيةً
     في `news/page.tsx`** حيث كلُّ سطحِ أنمي يمرّر `ANIME_KEYWORD` في
     `base`. **وأنا ورثتُ `buildSection` ولم أرث ما يُمرَّر إليها.**
     ⚠️ **وهي D-731 حرفاً للمرّة الثالثة** («وراثةُ المصدر تعني وراثةَ
     قواعده») — **والمرّةُ الثالثةُ ليست سهواً بل عادة**: **من نسخ نداءً
     فليقرأ وسائطَ أقرانه قبل أن يقيس نتيجتَه.** */
  const rows = await buildSection(
    "most-popular",
    {
      media,
      base: media === "anime" ? { keywords: [ANIME_KEYWORD] } : {},
      active: false,
      /* ⚖️ 🆕 **و`sample` أُطفئت وقامت مقامَها قرعةُ المفتاح** (D-747،
         نقضٌ لنصف D-740): **قرعةُ `ctx.sample` تُحسب عند كلِّ رسم** —
         **فكانت تبدّل التبويبَ تحت إصبع القارئ عند كلِّ فعلٍ خادميّ.**
         **والقرعةُ باقيةٌ، انتقلت إلى مفتاحٍ يتغيّر بالزمن لا بالرسم.** */
    },
    /* 🆕 **والدفعةُ التالية تُطلب أعمقَ ثمّ يُقصّ رأسُها** (D-772):
       `buildSection` تقبل سقفاً لا صفحةً — **والسقفُ الأعمقُ يُنزل
       صفحاتِ TMDB التالية**، **وردودُ القوائم مخبَّأةٌ ساعةً فثمنُ
       الدفعة الثانية قائمةٌ لا أربعون فيديو.** */
    probe * (page + 1),
  ).catch(() => []);
  const fresh = unseen(rows, seen, media === "movie" ? "movie" : "tv");
  return shape(
    shuffleSeeded(fresh, drawKey()).slice(page * probe),
    locale,
    limit,
    probe,
    perTitle,
  );
}

export async function getTrailerFeed(
  limit: number,
  locale: Locale,
  scope?: TrailerScope,
  pin?: TrailerPin,
  opts: TrailerFeedOpts = {},
): Promise<TrailerItem[]> {
  const page = Math.max(0, opts.page ?? 0);
  const perTitle = opts.perTitle ?? 1;
  /* **والاقتراحاتُ تُطلب واسعةً ثمّ تُقصّ**: `getSuggestions` تخلط
     وتُصفّي المصروفَ والمُشاهَد، **وسقفُها الداخليُّ هو ما نمرّره.** */
  const all = await getSuggestions(POOL, locale).catch(() => []);
  /* D-1217 — الأنمي يكمل بِركتَه ببذور الأنمي (`animePool`)، فلا يصمت صفُّه لمكتبةٍ أغلبُها مسلسلات.
     🆕 D-1486 — **والأفلامُ والمسلسلاتُ و«لك» مثلُه** (`tabPool`، أحمد ٢٠ أكتوبر): من أعماله ثمّ من أنواعه ثمّ «رائج الآن» —
     كان هنا `if (!all.length) return []` فيصمت الصفّان لمن قلّت اقتراحاتُه، ولطلبٍ وصل بلا جلسة (والأنمي وحدَه يظهر). */
  const scoped = scope === "anime"
    ? await animePool(all, locale)
    : await tabPool(all, scope === "movies" ? "movie" : scope === "shows" ? "tv" : "all");
  if (!scoped.length && !(opts.filter && trailerFilterActive(opts.filter)) && !(pin && page === 0)) return [];
  /* 🆕 D-1311 — **والفلترُ قبل النافذة والسَّبر لا بعدهما** (قاعدةُ D-731 في هذا الملفّ): ثلاثمئةُ اقتراحٍ
     مقروءةٌ أصلاً، فالتصفيةُ فيها بصفر نداء — ولو صُفّي ما سُبر لخرج العلفُ فارغاً في بِركةٍ مليئة. */
  const filter = opts.filter && trailerFilterActive(opts.filter) ? opts.filter : undefined;
  const today = todayIso();
  const inScope = filter
    ? scoped.filter((s) => matchesTrailerFilter(s.result, filter, sideOf(s.result), today))
    : scoped;
  /* 🔴 🆕 **قرعةٌ لكلِّ طلب — وإلّا فرأسُ ترتيبٍ ثابتٍ ثابت** (D-740،
     بلاغُ أحمد بلقطة: «المقاطع ما فيه جديدة، مكرّرة»): **كنتُ آخذ
     أوّلَ أربعةَ عشرَ من `getSuggestions` بترتيبها** — **وهي دالّةٌ
     مرتّبةٌ لا عشوائيّة**، **فرأسُها هو رأسُها في كلِّ زيارة**، ويرى
     القارئُ المقاطعَ نفسَها إلى أن تتغيّر مكتبتُه.
     🔑 **والعلاجُ مكتوبٌ في `sections.ts` منذ D-202**: «**قرعةٌ لكلّ
     طلبٍ للصفّ… فلا يتجمّد على نفس الوجوه**» — **وهو نصُّ طلبِه القديم
     حرفاً** («عشوائية مثل بيكد فور يو»). **ورثتُ الترشيحَ ولم أرث
     قرعتَه.**
     ⚠️ **والقرعةُ من نافذةٍ لا من البِركة كلِّها**: **ثلاثةُ أضعافِ
     المسبار** — **قرعةٌ من ثلاثمئةٍ تُلغي معنى «لك»** وتُخرج المرتبةَ
     المئتين، **ونافذةٌ بقدر المسبار لا تُغيّر شيئاً.**
     ⚠️ **ولا نداءَ إضافيّ**: **الخلطُ قبل السبر لا بعده** — **أربعةَ
     عشرَ نداءً كما كانت، مختلفةً في كلِّ زيارة.** */
  const pinned = pin
    ? inScope.find(
        (suggestion) =>
          suggestion.result.id === pin.tmdbId &&
          (suggestion.result.media_type === "movie" ? "movie" : "tv") === pin.mediaType,
      )
    : undefined;
  /* D-1217 — مسبارُ الأنمي الأوسع (D-739) هنا أيضاً: معدنُه فقيرُ المقاطع في «لك» كما في الكتالوج */
  const probe = scope === "anime" ? PROBE_ANIME : probeFor(limit);
  /* 🆕 **والدفعةُ التالية نافذةٌ أبعدُ في البِركة نفسِها** (D-772):
     **ثلاثمئةُ اقتراحٍ مقروءةٌ أصلاً** — **والدفعةُ الثانية قصٌّ منها
     لا نداءٌ جديد**، **والقرعةُ داخل النافذة كما كانت** (D-740).
     ⚠️ **والمثبَّتُ للدفعة الأولى وحدَها**: `?at=` يفتح على مقطعٍ بعينه،
     **وتثبيتُه في كلِّ دفعةٍ كان سيكرّره كلَّما نزل القارئ.** */
  const window = probe * 3;
  const shuffled = shuffleSeeded(
    inScope.slice(page * window, (page + 1) * window),
    drawKey() + page,
  ).filter((suggestion) => suggestion !== pinned);
  /* 🔴 T411 (تسجيلُ خالد ١٨ نوفمبر: ضغط FROM في «تريلرات لك» ففتحت الصفحةُ على La Brea، وCasino على Spider-Man) —
     **العملُ المطلوبُ بعينه لا يُشترط أن يكون في البِركة**: كان التثبيتُ يبحث عنه في اقتراحات هذه اللحظة وحدَها، فإن
     لم يجده سكت وفتح الصفحةَ على غيره. والبِركةُ تتبدّل بين رسمِ الصفّ وضغطه (صفٌّ محفوظٌ على الجهاز حتى أسبوع، متابعةٌ
     جديدة، بذرةٌ أخرى)، **وبابُ صفحة العمل يطلب عملاً يتابعه صاحبُه — والمتابَعُ مُستبعَدٌ من الاقتراحات أصلاً**، فلم
     يكن يُثبَّت قطّ (قيس على حساب أحمد: Breaking Bad ⇒ Your Honor). الآن ما غاب عن البِركة يُجلب بنفسه (نداءٌ واحدٌ
     مخبَّأ، ولا يقع إلا حين يغيب) ويوضع أوّلاً، **ولا يمرّ على الفلتر**: من ضغط عملاً طلبه هو لا ما يطابق فلتراً. */
  const pinRow: SearchResult | undefined =
    pin && page === 0 && !pinned
      ? (await resultsByIds(pin.mediaType, [pin.tmdbId]).catch(() => [] as SearchResult[]))[0]
      : undefined;
  const personal = (pinned && page === 0 ? [pinned, ...shuffled] : shuffled).slice(0, probe);
  /* 🆕 D-1313 — **وتحت فلترٍ تُكمَّل الدفعةُ من الكتالوج** (انظر `catalogueFill`): اقتراحاتُه المطابقةُ أوّلاً،
     وما نقص عن المسبار يملؤه الأشهرُ المطابقُ ممّا لم يره. **والنافذةُ في التكملة بعدد ما سبقها**: دفعاتُ
     «لك» السابقةُ أخذت من التكملة ما لم تجده في اقتراحاته، فتبدأ هذه بعده ولا تكرّره. */
  let fill: SearchResult[] = [];
  if (filter && personal.length < probe) {
    const medias: ("movie" | "tv" | "anime")[] =
      scope === "anime" ? ["anime"] : scope === "movies" ? ["movie"] : scope === "shows" ? ["tv"] : ["movie", "tv"];
    let usedBefore = 0;
    for (let p = 0; p < page; p++) {
      const had = Math.max(0, Math.min(inScope.length, (p + 1) * window) - p * window);
      usedBefore += probe - Math.min(probe, had);
    }
    const rows = await catalogueFill(
      medias,
      filter,
      probe * (page + 1),
      await seenByMedia(),
      /* T411 — والمجلوبُ بعينه لا يعود في التكملة بطاقةً ثانية */
      pinRow ? [pinRow, ...inScope.map((s) => s.result)] : inScope.map((s) => s.result),
    );
    fill = rows.slice(usedBefore, usedBefore + probe - personal.length);
  }
  const pool = personal;
  if (!pool.length && !fill.length && !pinRow) return [];

  /**
   * 🔴 🆕 **ووصفةُ البطاقة واحدةٌ للتبويبات الخمسة** (D-756، القاعدة ٣):
   * **كانت مكتوبةً هنا مرّةً وفي `shape` مرّةً، والفرقُ بينهما حقلُ
   * `note` وحدَه** — **و`shape` تقبل `note` وسيطاً منذ D-734.**
   * 🔑 **ونسختان تفترقان عند أوّل تعديلٍ في خانة**: **رفعُ الغلاف إلى
   * `w1280` كان سيقع في إحداهما ويُنسى في الأخرى** (D-002/D-733).
   * ⚠️ **والسببُ يُحمَل في خريطةٍ لا يُعاد حسابُه**: **`shape` تقرأ صفَّ
   * TMDB ولا تعرف بِذرةَ الترشيح** — **والمفتاحُ بالجهة والمعرّف معاً**
   * فلا يصطدم فيلمٌ بمسلسلٍ يحمل الرقمَ نفسَه.
   */
  const noteOf = new Map(
    pool.map((s) => [
      `${s.result.media_type === "movie" ? "movie" : "tv"}-${s.result.id}`,
      recoNote(s, locale),
    ]),
  );

  return shape(
    [...(pinRow ? [pinRow] : []), ...pool.map((s) => s.result), ...fill],
    locale,
    limit,
    /* T411 — المجلوبُ خارجَ البِركة يأخذ خانةً فوق المسبار لا من داخله: لو قُصّت الدفعةُ بقدره لسقط آخرُها، ودفعةُ «التالي»
       تحسب ما أُخذ قبلها بالمسبار وحدَه فلا تعود إليه (مراجعةٌ مستقلّة). الثمنُ نداءُ مقطعٍ واحدٌ حين يُجلب، لا غير */
    pinRow ? probe + 1 : probe,
    perTitle,
    (r) => noteOf.get(`${r.media_type === "movie" ? "movie" : "tv"}-${r.id}`),
    pin && page === 0 ? pin : undefined,
  );
}
