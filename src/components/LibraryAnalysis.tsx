import {
  getFollows,
  getMyRatings,
  getWatchedMovies,
  watchedMovieMinutes,
  getAllWatchedEpisodes,
  getWatchHistory,
  getProfile,
  getUser,
  getFollowStats,
  getProfileFavorites,
  getMyAnimeFlags,
  getTitleMetaFor,
} from "@/lib/data";
import { getTv, getMovie } from "@/lib/tmdb";
import { posterUrl, profileUrl } from "@/core/media";
import Image from "next/image";
import Link from "next/link";
import { getDict, num, worksParts, type Locale } from "@/core/i18n";
/* 🆕 **التقديرُ من مصدرٍ واحدٍ** (D-797): كان ٤٠ و١١٠ مكتوبَين هنا
   و٤٢ و١٠٥ في تقرير المدّة — **فقالت الصفحتان عن الصفوف نفسِها رقمين
   يفترقان ٦٣ ساعة، ولم يُكتشف إلّا حين عُرض السطحان جنباً إلى جنب.** */
import { runtimeMinutes } from "@/core/watchTime";
import { isComplete } from "@/core/progress";
import { favoriteTrio, trioPosterPaths } from "@/core/heroPosters";
import { ProfileStatSheet } from "./ProfileStatSheet";
import { Icon, type IconName } from "./Icon";
import { AccountBadges, badgeLabelsOf } from "./AccountIdentity";
import type { PlanBearer } from "@/core/plan";
import { browseGenreForId, browseGenreName } from "@/core/browse";

/** المدى الزمنيّ الذي تحكمه تبويبات الصفحة */
export type StatsRange = "all" | "year" | "month";

function pct(part: number, total: number) {
  return total > 0 ? Math.round((part / total) * 100) : 0;
}

/**
 * ⚖️ 🆕 **D-709: الأيّامُ وحدَها** (حكمُه: «احذف عدد الساعات لأن عدد
 * الأيام يكفي») — **نقضٌ مسجَّلٌ لصيغة `daysAndHours` في هذا السطح**:
 * الرقمُ الكبيرُ حجمُ عمرِ مشاهدتك، **وساعاتٌ بجانب خمسةٍ وخمسين يوماً
 * دقّةٌ لا يقرؤها أحد.**
 * ⚠️ **وما دون اليوم يبقى بالساعات**: «٠ يوم» لمن شاهد خمسَ ساعاتٍ
 * كذبٌ (D-217) — **والدقّةُ تُحذف حيث لا تُقرأ لا حيث تصنع المعنى.**
 */
/* 🗑️ T644 — ظلُّ كلام البطاقة السينمائيّة (D-712) سقط معها: لا نصَّ فوق ملصقٍ في الخانات */

/**
 * 🆕 **عددُ ملصقاتِ خلفيّة الخانة** (D-717) — **ثلاثةٌ لا أربع**:
 * الخانةُ عرضُها نصفُ البطاقة، **ورابعٌ يصير شريطاً بعرضِ إصبع** فلا
 * يُعرف عملاً. **وستُّ خاناتٍ × ٣ = ثمانيةَ عشرَ ملصقاً**، وهو الثمنُ
 * المعلَن (تُطلب بـ`w185` وتُصغَّر، وكلُّها تحت ١٥٪ رماديّةً).
 */
const BG_POSTERS = 3;

/**
 * 🆕 **سقفُ قائمةِ الصفّ الواحد** (D-721) — **أربعةٌ وعشرون عملاً.**
 * ⚠️ **والسقفُ يُقال ولا يُخفى**: «عقد 2020» عندك ثلاثُمئة عمل، **وشبكةٌ
 * بثلاثمئة بطاقةٍ تُرسَل في حمولة كلِّ فتحةٍ للصفحة** — **والورقةُ
 * تُرسم مع الصفحة لا عند فتحها** (`ProfileStatSheet` تأخذ محتواها
 * مرسوماً من الخادم). **فيُقصّ ويُكتب العددُ الحقيقيُّ في رأس الورقة**
 * (D-217: لا رقمَ يَعد بما لا يُعرض).
 */
/* ⚖️ 🆕 **٢٤ → ٥٠** (D-733، حكمُه بعد أن عُرض عليه الثمن): **الرقمُ
   اختير يومَ كانت الحمولةُ متّهمةً بإسقاط الصفحتين** — **وقد بُرِّئت**
   (السببُ كان خطأً برمجيّاً، D-721). 🔑 **وصار سقفاً واحداً مع
   `CELL_ENTRIES`**: **سقفان مختلفان في بطاقةٍ واحدةٍ يُقرآن قاعدتين**،
   **والحمولةُ ملصقٌ واسمٌ لا بطاقةٌ كاملة** (D-721). */
const ROW_WORKS = 50;
/**
 * 🆕 **سقفُ قائمة «بقيّة التصنيفات»** (D-723) — **سقفٌ واحدٌ للخانات
 * الستّ**: الأنواعُ اثنا عشرَ فلا يمسّها، **والممثّلون مئاتٌ في مكتبةٍ
 * من خمسمئة عمل** — **وورقةٌ بمئتي سطرٍ ليست قائمةً بل حائط.**
 * ⚠️ **ويُقال حين يقصّ** (D-217) — العددُ الحقيقيُّ في رأس الورقة.
 */
const CELL_ENTRIES = 50;

function fmtWatchTime(minutes: number, t: ReturnType<typeof getDict>) {
  const h = Math.round(minutes / 60);
  if (h < 24) return t.hours(h);
  return t.days(Math.floor(h / 24));
}

/* 🗑️ T644 — `StripCell` (D-682/D-687): الأرقامُ الأربعة صارت خاناتٍ في `AnalysisView` */

/**
 * 🆕 **بياناتُ التحليل — عقدُ الوجهِ الواحد** (D-649).
 *
 * 🔴 **ولماذا عقدٌ لا مكوّنان**: الشاشةُ نفسُها تُرسم الآن لقارئين —
 * **صاحبُها بمداه الكامل، وزائرُ ملفِّه بما تسمح به دوالُّ `definer`** —
 * **ونسخةٌ ثانيةٌ من الوجه تفترق عند أوّل تعديل** (D-145/القاعدة ٣).
 * **فالوجهُ واحدٌ والقارئان اثنان.**
 *
 * ⚠️ **وما لا يُقرأ صدقاً يغيب لا يُصفَّر**: `year = null` تعني «هذا
 * القارئ لا يملك تواريخَ مشاهدةٍ يقرؤها» **فيسقط السطرُ كلُّه** —
 * **وصفرٌ في خانةٍ يقول «لم يشاهد شيئاً» وهو كذب** (D-217).
 */
/**
 * 🆕 **بطاقةُ «ذوقك» الكاملة** (D-700، صورةُ أحمد بالضبط): سماتٌ ثمّ
 * ستُّ خانات — أنواعٌ وسنواتٌ ولغاتٌ وتنوّعٌ ومخرجون وممثلون.
 * **وكلُّ خانةٍ بلا بياناتٍ تغيب لا تتصفّر** (D-217).
 */
/**
 * 🆕 **عملٌ خلف رقمٍ في بطاقة الذوق** (D-721، حكمُه: «الأشياء التي عليها
 * خطّ أحتاج أقدر أضغط عليها وتطلع قائمة بالأفلام أو باقي التصنيفات»).
 *
 * 🔑 **ورقمٌ يُضغط فيُري ما عدّه هو الفرقُ بين إحصائيّةٍ وسجلّ**:
 * «٢٩ عملاً بالإنجليزيّة» خبرٌ، **و«هذه هي» جوابٌ.**
 */
export interface TasteWork {
  mediaType: "tv" | "movie";
  tmdbId: number;
  title: string;
  poster: string | null;
}

/** صفٌّ في خانةٍ — اسمُه ورقمُه **وما خلفه** (D-721) */
interface TasteRowBase {
  /** الأعمالُ خلف الرقم، مقصوصةً بسقفٍ معلَن */
  works: TasteWork[];
  /** العددُ الحقيقيُّ قبل القصّ — **والسقفُ يُقال ولا يُخفى** (D-217) */
  total: number;
}

/**
 * 🆕 **صفٌّ في قائمة «بقيّة التصنيفات»** (D-723) — **اسمٌ وقيمةٌ
 * مصوغةٌ مسبقاً**: `buildTaste` تملك `t` و`locale` وتعرف وحدةَ كلِّ
 * خانة، **والورقةُ لا تُعيد اشتقاقَ ما اشتُقّ** (وإلّا افترق نصُّ
 * البطاقة عن نصِّ ورقتها يومَ تتغيّر صياغةٌ واحدة — القاعدة ٦).
 * ⚠️ **وبلا `works`**: هذه قائمةُ تصنيفاتٍ لا قائمةُ أعمال — **والأعمالُ
 * بابُها صفُّ البطاقة نفسُه** (D-721)، **وحملُ أعمالِ كلِّ صفٍّ هنا
 * يضرب الحمولةَ في أربعةٍ وعشرين بلا أن يطلبها أحد** (D-510).
 */
export interface TasteEntry {
  name: string;
  value: string;
  unit?: string;
  /** رقمٌ لاتينيٌّ لا يُقلب مع الفقرة — العقودُ وحدَها */
  ltr?: boolean;
}

/**
 * 🆕 **قائمةٌ ومعها عددُها الحقيقيُّ قبل القصّ** (D-723) — **ولولاه
 * لقالت الورقةُ «٥٠ من ٥٠» وهي تخفي مئةً وستّين** (D-217: المقصوصُ
 * يقول كم قُصّ، **ولا يقوله من لا يعرفه**).
 */
export interface TasteList {
  items: TasteEntry[];
  total: number;
}

export interface TasteData {
  /** سماتٌ مشتقّةٌ من توزيع الأنواع — نصوصٌ جاهزةٌ بلغة القارئ */
  themes: string[];
  genres: ({ name: string; pct: number } & TasteRowBase)[];
  /** 🆕 T644 — `year` رقمُ العقد وحدَه («2010») لأعمدة السنوات: الشاشةُ ترسم ولا تقصّ «عقد» من النصّ */
  decades: ({ label: string; year: number; pct: number } & TasteRowBase)[];
  languages: ({ code: string; name: string; titles: number } & TasteRowBase)[];
  /** 🆕 D-703: أعلى بلدين بعدِّ أعمالهما — بدل رقمٍ مجرّد */
  countries: ({ name: string; titles: number } & TasteRowBase)[];
  directors: ({ name: string; titles: number } & TasteRowBase)[];
  actors: ({ name: string; titles: number } & TasteRowBase)[];
  /**
   * 🆕 **ملصقاتُ خلفيّةِ كلِّ خانة** (D-717، اختيارُ أحمد «مقترح ٢ —
   * مكتبتك خلفك» من لوحين عُرضا عليه): **الأعمالُ التي صنعت رقمَ
   * الخانة**، ثلاثةٌ لكلٍّ — **لا زخرفةٌ تُقحم، بل الدليلُ خلف الرقم.**
   */
  /**
   * 🆕 **القوائمُ الكاملةُ خلف كلِّ عنوان** (D-723، بنصِّ أحمد بعد
   * لقطتِه المخطَّطة: «الأشياء الي عليها خط احتاج اقدر اضغط عليها
   * وتطلع قائمة بالأفلام **أو باقي التصنيفات**»).
   * 🔑 **والبطاقةُ تعرض صدارةً لا كلّاً**: صفّان من اثني عشرَ نوعاً
   * ومن مئاتِ الممثّلين — **ورقمُ الصدارة بلا بقيّتها يُقرأ كلَّ شيء.**
   */
  /** 🆕 T644 — ما بقي بعد الصفَّين المعروضَين (٪) في الأنواع والسنوات: حلقةُ الأنواع وعمودُ «أخرى» يقرآنه جاهزاً (الشاشةُ لا تحسب) */
  rest: { genres: number; decades: number };
  all: {
    genres: TasteList;
    decades: TasteList;
    languages: TasteList;
    countries: TasteList;
    directors: TasteList;
    actors: TasteList;
  };
  posters: {
    genres: string[];
    decades: string[];
    languages: string[];
    countries: string[];
    /**
     * 🆕 **وخانتا الأشخاص وجوهُهم لا ملصقاتُهم** (D-718، حكمُه:
     * «نفّذها»): **الاسمُ المكتوبُ والوجهُ خلفه شيءٌ واحد** — **وملصقُ
     * عملٍ خلف اسمِ مخرجٍ يقول «هذه أعمالُه» وهي جملةٌ أضعفُ من
     * «هذا هو».** ووجهٌ لكلِّ اسمٍ معروض، بترتيبه.
     */
    directors: string[];
    actors: string[];
  };
}

export interface AnalysisData {
  /** دقائقُ المدى المعروض */
  minutes: number;
  episodes: number;
  movies: number;
  /** 🆕 D-698: خانتا «المسلسلات» و«التعليقات» بأسماء أحمد الأربعة */
  shows: number;
  reviews: number;
  /** 🆕 D-700: مدى الترويسة نصّاً جاهزاً («كل الأوقات» · «2026» · «أغسطس») */
  rangeLabel: string;
  /** 🆕 D-700: ملصقاتُ خلفيّة الترويسة — أوّلُ المفضّلة في كلِّ قائمة
      (مسلسل · أنمي · فيلم) والانتقاءُ الفئويُّ سدُّ النقص */
  heroPosters: string[];
  /** 🆕 D-700: بطاقةُ «ذوقك» الكاملة — والغيابُ يُسقط البطاقةَ لا يصفّرها */
  taste: TasteData | null;
  /** 🆕 **القارئُ صاحبُ الأرقام؟** (D-649) — **يقرّر ضميرَ النصّ وحدَه**:
      «ذوقك» في ملفِّ غيرك تخاطب القارئ عن أرقام سواه (D-217). */
  mine: boolean;
  /** 🆕 **ترويسةُ الهويّة** (D-679، تصميمُ أحمد): وجهٌ واسمٌ ومتابِعون
      ونبذةٌ وغلافٌ خلفَها — والغيابُ يعني قارئاً بلا ملفٍّ يُقرأ. */
  hero?: {
    name: string;
    avatarUrl: string | null;
    bio: string | null;
    followers: number | null;
    /* 🆕 **الهويّةُ تُمرَّر لا تُخترع** (D-780): الصفُّ نفسُه الذي
       تقرؤه بقيّةُ الأسطح — **فحكمُ الشارة واحدٌ في كلِّ الشاشات.** */
    identity: PlanBearer | null;
  } | null;
}

/**
 * **وجهُ التحليل** — رسمٌ خالصٌ بلا قراءةٍ واحدة (D-649).
 *
 * **شكلُ الصفحة كما رسمه أحمد** (D-493) بحرفه — **والمنقولُ هنا هو
 * الرسمُ وحدَه**، ولم يُمسَّ منه شيءٌ سوى أن مصادرَه صارت وسائطَ.
 */
export function AnalysisView({
  data,
  locale,
  tasteAction,
}: {
  data: AnalysisData;
  locale: Locale;
  /**
   * 🆕 **فعلٌ في طرف عنوان بطاقة الذوق** (D-829، حكمُ أحمد بلقطةٍ
   * محوَّطة: «المقارنة خلها في زر هنا»). **بابُ «أنت وهو» يسكن بطاقةَ
   * الذوق لأنّ المقارنةَ ذوقٌ** — **وبابٌ يجلس بعيداً عمّا يفتحه يُقرأ
   * زينةً لا باباً.**
   * ⚠️ **والغيابُ هو السلوكُ القائم** (D-152): `/stats` لا تمرّره —
   * **ومقارنةُ المرء بنفسه لا تقول شيئاً** (D-814).
   */
  tasteAction?: React.ReactNode;
}) {
  const t = getDict(locale);
  const {
    minutes: rangeMinutes,
    episodes: rangeEpisodes,
    movies: rangeMovies,
    shows,
    reviews,
    rangeLabel,
    heroPosters,
    taste,
    /* 🗑️ T644 — `mine` لم يعد يُقرأ هنا: ضميرُ «ذوقك/ذوقه» سقط مع عنوان بطاقة الذوق (الحقلُ باقٍ في العقد) */
    hero,
  } = data;

  /* ⚖️ 🆕 **D-705: الكتلةُ عادت إلى ما كانت** (حكمُه بعد أن رآها في
     طرفها: «هذي رجعها مثل ماكانت») — **نقضُ D-703/١ بيد صاحبه بعد
     الرؤية**: الوقتُ تحت الهويّة في عمود الحجاب، بلا هالةٍ ولا طرف،
     والرقمُ ٣٤ كما كان. **والباقي من D-703 لم يُمسّ** (الصفوفُ
     الموحّدةُ والتنوّعُ والاسمُ في الرئيسية)، **وترتيبُ الملصقات
     يبقى بحكم D-704.** */
  /* ⚖️ 🆕 **D-721: الكتلةُ انتقلت إلى الزاوية المقابلة** (حكمُه بلقطةٍ
     محوَّطة: «وقت المشاهدة غيّر مكانه — الجهة الثانية في الزاوية تحت»).

     ⚖️ **نقضٌ لـD-705 بيد صاحبه** — وتلك كانت نقضاً لـD-703/١، **فهذه
     ثالثةُ جولةٍ على موضع رقمٍ واحد.** 🔑 **والفرقُ أن الجولتين
     الأوليين حرّكتاه داخلَ عموده** (الحجابُ كان يحرس جهةَ البداية
     وحدَها فبدا الطرفُ الآخرُ عارياً) — **وحجابُ D-712 صار مستوياً على
     البطاقة كلِّها، فلم يعد للعمود معنًى ولا للزاوية المقابلة خطر.**
     **فالحركةُ التي فشلت مرّتين نجحت لأن ما منعها قد تغيّر.**

     ⚠️ **والانتقالُ منطقيٌّ لا يمينيّ**: `items-end` و`text-end`
     ترتدّان مع الاتّجاه (القاعدة ١٧) — **والهويّةُ تبقى في صدر البطاقة
     والوقتُ في ذيلها المقابل**، فيقرأ العينُ قُطراً لا عموداً. */
  /* ⚖️ 🆕 **وتصل زاويةَ الكارد** (D-724، حكمُه: «نزّلها تحت خلها تصل
     زاوية الكرت») — **نقضٌ لِما رفعتُه قبل ساعةٍ في D-723**، **ورابعُ
     جولةٍ على موضع هذا الرقم وحدَه** (D-703 → D-705 → D-723 → هذه).
     🔑 **والفرقُ أن الجولات الثلاث خمّنت والرابعةَ نصٌّ**: «قليلاً
     أعلى» و«قليلاً أسفل» أوصافٌ نسبيّةٌ **تُقاس بعينٍ لا أملكها**،
     **و«تصل الزاوية» هدفٌ له موضعٌ واحدٌ لا ثانيَ له** — **ومن قايس
     ثلاث مرّاتٍ كان عليه أن يسأل عن الهدف لا أن يزيد الخطوة.**

     ⚠️ **والارتفاعُ لا يُمسّ** (D-713: الكاردُ +١٠٪): الحشوةُ السفلى
     `py-7` = ٢٨px، **فالنزولُ إليها `-mb-7`** — **وهي وحدَها كانت
     ستقصّر الكاردَ ٢٨px** — **فقابلَها `mt-9` بالمقدار نفسِه زائداً
     `mt-2` السابقة.** **صافي الارتفاع صفرٌ والكتلةُ نزلت ٢٨px.**
     ⚠️ **والقوسُ وحدَه يبلغ حافّةَ الجانب** (`-me-4` يلغي `px-4`):
     **زخرفةٌ تلمس الحافّة تُقرأ تصميماً، وحرفٌ يلمسها يُقرأ عطلاً** —
     **فالنصُّ يبقى في حشوته.** */
  /* ═══════ 🆕 T644 — «ج» خانات (أحمد ٢٩ نوفمبر: «ماهي حيه ولا عصريه» ← «١ ج» ← «نفذ») ═══════
     الوجهُ نفسُه في التطبيق (`StatsScreen` — القاعدة ٣): رأسٌ بالوجه والاسم ورقاقةِ التطابق، ثمّ كتلةُ الوقت بلون الهويّة تخرج
     منها ملصقاتُ ذوقه، ثمّ الأرقامُ الأربعةُ خاناتٍ، ثمّ الأنواعُ حلقةً والسنواتُ أعمدةً واللغاتُ والتنوّعُ والأسماءُ بأعمالها.
     🗑️ **البطاقةُ السينمائيّة (ملصقاتٌ تحت حجاب D-712) وشريطُ الأرقام (D-682/D-687) وشبكةُ الخانات الستّ (D-700)**: الجدولُ صار
     خانات — والأبوابُ باقية: العنوانُ يفتح «الكل» حين يزيد، والصفُّ يفتح أعمالَه، والرقاقةُ تفتح «أنت وهو» (D-829). */
  const time = fmtWatchTime(rangeMinutes, t);
  const tm = /^([\d,]+)\s*(\D.*)$/.exec(time);
  const fan = heroPosters.slice(0, 3);
  const cells: { icon: IconName; value: number; label: string }[] = [
    { icon: "tv", value: shows, label: t.statsCellShows },
    { icon: "film", value: rangeMovies, label: t.statsCellMoviesWatched },
    { icon: "play", value: rangeEpisodes, label: t.statsCellEpisodesWatched },
    { icon: "comment", value: reviews, label: t.statsCellComments },
  ];
  const worksText = (n: number) => {
    const p = worksParts(n, t, locale);
    return p.unit ? `${p.value} ${p.unit}` : p.value;
  };
  const tile = "min-w-0 rounded-[var(--radius-card)] border border-border bg-surface p-3.5";
  const gRest = taste ? (taste.rest?.genres ?? 0) : 0;
  const dRest = taste ? (taste.rest?.decades ?? 0) : 0;
  const people = taste
    ? [
        ...taste.directors.map((p) => ({ ...p, role: t.tasteRoleDirecting })),
        ...taste.actors.map((p) => ({ ...p, role: t.tasteRoleActing })),
      ].slice(0, 4)
    : [];
  const maxDec = taste ? Math.max(1, dRest, ...taste.decades.map((x) => x.pct)) : 1;

  return (
    <div className="space-y-3">
      {/* بلا رأس هويّة (صفُّ الملفّ غائب) يبقى بابُ «أنت وهو» وحدَه في سطره */}
      {!hero && tasteAction ? <div className="flex">{tasteAction}</div> : null}
      {hero && (
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <span className="shrink-0 relative w-12 h-12 rounded-full overflow-hidden bg-surface-2 border-[1.5px] border-accent">
              {hero.avatarUrl ? (
                <Image src={hero.avatarUrl} alt="" fill sizes="48px" className="object-cover" />
              ) : (
                <span className="absolute inset-0 grid place-items-center text-muted">
                  <Icon name="people" size={20} />
                </span>
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1 text-[17px] font-bold min-w-0">
                <span className="truncate" dir="auto">{hero.name}</span>
                <span className="shrink-0 flex items-center">
                  <AccountBadges profile={hero.identity} t={badgeLabelsOf(t)} />
                </span>
              </span>
              {hero.followers !== null && (
                <span className="mt-0.5 flex items-center gap-1.5 text-12 text-muted">
                  <Icon name="people" size={13} />
                  {t.suggestFollowers(hero.followers)}
                </span>
              )}
            </span>
            {tasteAction}
          </div>
          {hero.bio && (
            <p className="text-[13px] leading-snug line-clamp-2" dir="auto">
              {hero.bio}
            </p>
          )}
        </div>
      )}

      {/* كتلةُ الوقت: تدرّجُ الهويّة من الثيم (`accent` ← `accent-2`) ونصُّها `on-accent` — فتصدق في كلِّ ثيم */}
      <section className="relative overflow-hidden rounded-[var(--radius-card)] h-[148px] bg-gradient-to-tr from-accent-2 to-accent text-on-accent">
        <div className="relative h-full flex items-center px-[18px] gap-3">
          <div className="flex-1 min-w-0">
            {tm ? (
              <p className="flex items-baseline gap-2 font-extrabold leading-none">
                <span className={`${tm[1].length > 3 ? "text-[44px]" : tm[1].length > 2 ? "text-[52px]" : "text-[64px]"} tabular-nums`} dir="ltr">{tm[1]}</span>
                <span className="text-[30px]">{tm[2]}</span>
              </p>
            ) : (
              <p className="text-[44px] font-extrabold leading-none truncate">{time}</p>
            )}
            <p className="mt-2 text-13 font-bold opacity-75 line-clamp-2">
              {t.statWatchTime} · {rangeLabel}
            </p>
          </div>
          {fan.length > 0 && (
            <span aria-hidden className="relative shrink-0 w-[132px] h-full">
              {(fan.length >= 3
                ? [
                    { p: fan[1], x: 0, r: -10, w: 54, y: 6 },
                    { p: fan[2], x: 76, r: 10, w: 54, y: 6 },
                    { p: fan[0], x: 36, r: 0, w: 62, y: -4 },
                  ]
                : fan.map((p, i) => ({ p, x: i * 44, r: i ? 8 : -4, w: 54, y: 0 }))
              ).map((f) => (
                <span
                  key={f.p}
                  className="absolute rounded-lg overflow-hidden border border-black/25"
                  style={{ left: f.x, top: (148 - f.w * 1.5) / 2 + f.y, width: f.w, height: f.w * 1.5, transform: `rotate(${f.r}deg)` }}
                >
                  <Image src={posterUrl(f.p, "w185")!} alt="" fill sizes="64px" className="object-cover" />
                </span>
              ))}
            </span>
          )}
        </div>
      </section>

      {/* الأرقامُ الأربعة: ٢×٢ على الهاتف وصفٌّ من أربع على الحاسوب */}
      <div className="grid grid-cols-2 desk:grid-cols-4 gap-3">
        {cells.map((c) => (
          <div key={c.label} className={`${tile} space-y-0.5`}>
            <div className="flex items-start gap-2">
              <span className={`flex-1 min-w-0 truncate leading-9 font-bold tabular-nums ${num(c.value, locale).length > 5 ? "text-[22px]" : num(c.value, locale).length > 3 ? "text-[26px]" : "text-[30px]"}`}>
                <bdi>{num(c.value, locale)}</bdi>
              </span>
              <span className="shrink-0 w-8 h-8 rounded-[10px] bg-accent/[0.12] grid place-items-center text-accent">
                <Icon name={c.icon} size={17} />
              </span>
            </div>
            <p className="text-13 text-muted truncate">{c.label}</p>
          </div>
        ))}
      </div>

      {taste && (
        <>
          {(taste.genres.length > 0 || taste.decades.length > 0) && (
            <div className="flex gap-3">
              {taste.genres.length > 0 && (
                <div className={`${tile} flex-1`}>
                  <TileHead title={t.tasteGenres} all={taste.all.genres} shown={taste.genres.length} locale={locale} />
                  <div className="relative grid place-items-center my-2.5">
                    <Donut
                      parts={[
                        ...taste.genres.map((g, i) => ({ pct: g.pct, color: i ? "var(--accent-2)" : "var(--accent)" })),
                        { pct: gRest, color: REST_TONE },
                      ]}
                    />
                    <span className="absolute inset-0 grid place-content-center text-center">
                      <span className="text-20 font-bold tabular-nums leading-tight">{taste.genres[0].pct}%</span>
                      <span className="text-[11px] text-muted truncate max-w-[70px]">{taste.genres[0].name}</span>
                    </span>
                  </div>
                  <ul className="space-y-1.5">
                    {taste.genres.map((g, i) => (
                      <li key={g.name}>
                        <WorksDoor title={g.name} works={g.works} total={g.total} locale={locale}>
                          <span className="flex items-center gap-1.5 text-13">
                            <span aria-hidden className={`w-2 h-2 rounded-full shrink-0 ${i ? "bg-accent-2" : "bg-accent"}`} />
                            <span className="flex-1 min-w-0 truncate">{g.name}</span>
                            <span className="font-bold text-accent tabular-nums">{g.pct}%</span>
                          </span>
                        </WorksDoor>
                      </li>
                    ))}
                    {gRest > 0 && (
                      <li className="flex items-center gap-1.5 text-13 text-muted">
                        <span aria-hidden className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: REST_TONE }} />
                        <span className="flex-1 min-w-0 truncate">{t.tasteOther}</span>
                        <span className="font-bold tabular-nums">{gRest}%</span>
                      </li>
                    )}
                  </ul>
                </div>
              )}
              {taste.decades.length > 0 && (
                <div className={`${tile} flex-1 flex flex-col`}>
                  <TileHead title={t.tasteYears} all={taste.all.decades} shown={taste.decades.length} locale={locale} />
                  <div className="flex-1 flex items-end justify-around mt-3 min-h-[162px]">
                    {[
                      ...taste.decades.map((x) => ({ key: x.label, label: x.year != null ? String(x.year) : x.label, ltr: x.year != null, pct: x.pct, on: true, works: x.works, total: x.total, name: x.label })),
                      ...(dRest > 0 ? [{ key: "rest", label: t.tasteOther, ltr: false, pct: dRest, on: false, works: [] as TasteWork[], total: 0, name: t.tasteOther }] : []),
                    ].map((c) => (
                      <WorksDoor key={c.key} title={c.name} works={c.works} total={c.total} locale={locale} width="w-12">
                        <span className="flex flex-col items-center gap-1">
                          <span className="text-12 font-bold tabular-nums">{c.pct}%</span>
                          <span
                            aria-hidden
                            className={`block w-[34px] rounded-[10px] ${c.on ? "bg-accent" : ""}`}
                            style={{ height: Math.max(8, (118 * c.pct) / maxDec), backgroundColor: c.on ? undefined : REST_TONE }}
                          />
                          <span className="text-[11px] text-muted tabular-nums" dir={c.ltr ? "ltr" : undefined}>{c.label}</span>
                        </span>
                      </WorksDoor>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {(taste.languages.length > 0 || taste.countries.length > 0) && (
            <div className="flex gap-3">
              {(
                [
                  ["languages", t.tasteLanguages, taste.languages],
                  ["countries", t.tasteDiversity, taste.countries],
                ] as const
              ).map(([key, title, rows]) =>
                rows.length ? (
                  <div key={key} className={`${tile} flex-1`}>
                    <TileHead title={title} all={taste.all[key]} shown={rows.length} locale={locale} />
                    <WorksDoor title={rows[0].name} works={rows[0].works} total={rows[0].total} locale={locale} className="mt-2">
                      <span className="block text-20 leading-tight font-extrabold line-clamp-2">{rows[0].name}</span>
                      <span className="block mt-0.5 text-14 font-bold text-accent">{worksText(rows[0].titles)}</span>
                    </WorksDoor>
                    {rows[1] && (
                      <WorksDoor title={rows[1].name} works={rows[1].works} total={rows[1].total} locale={locale} className="mt-1.5">
                        <span className="block text-12 text-muted truncate">
                          {rows[1].name} · {worksText(rows[1].titles)}
                        </span>
                      </WorksDoor>
                    )}
                  </div>
                ) : null,
              )}
            </div>
          )}

          {people.length > 0 && (
            <div className={tile}>
              <p className="truncate text-13 font-bold text-muted">{t.tastePeople}</p>
              <ul className="mt-3 grid grid-cols-4 gap-2.5">
                {people.map((p) => (
                  <li key={`${p.role}-${p.name}`} className="min-w-0">
                    <WorksDoor title={p.name} works={p.works} total={p.total} locale={locale}>
                      <span className="relative block w-full aspect-[2/3] rounded-[10px] overflow-hidden bg-surface-2">
                        {p.works[0]?.poster ? (
                          <Image src={posterUrl(p.works[0].poster, "w185")!} alt="" fill sizes="120px" className="object-cover" />
                        ) : (
                          <span className="absolute inset-0 grid place-items-center text-muted" aria-hidden>
                            <Icon name="film" size={20} />
                          </span>
                        )}
                      </span>
                      <span className="mt-1.5 block text-12 font-bold truncate" dir="auto">{p.name}</span>
                      <span className="block text-[11px] text-muted truncate">
                        {p.role} · {worksText(p.titles)}
                      </span>
                    </WorksDoor>
                  </li>
                ))}
              </ul>
              {/* البابان في الذيل لا في الرأس: ثلاثةُ نصوصٍ في سطرٍ واحد كانت تقصّ العنوان */}
              {(taste.all.directors.total > taste.directors.length || taste.all.actors.total > taste.actors.length) && (
                <div className="mt-3 flex items-center gap-4">
                  {taste.all.directors.total > taste.directors.length && (
                    <AllDoor title={t.tasteDirectors} all={taste.all.directors} locale={locale} label={t.tasteAllDirectors} />
                  )}
                  {taste.all.actors.total > taste.actors.length && (
                    <AllDoor title={t.tasteActors} all={taste.all.actors} locale={locale} label={t.tasteAllActors} />
                  )}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** 🆕 T644 — لونُ «أخرى» في الحلقة والأعمدة: الرماديُّ الخافت بنسبة ٣٥٪ — `surface-2` فوق `surface` كان لا يُرى */
const REST_TONE = "color-mix(in srgb, var(--muted) 35%, transparent)";

/** 🆕 T644 — عنوانُ خانة: يفتح قائمتَها كاملةً حين تزيد على المعروض (وصفةُ `TasteCell` القديمة — D-723) */
function TileHead({ title, all, shown, locale }: { title: string; all: TasteList; shown: number; locale: Locale }) {
  if (all.total <= shown) return <p className="text-13 font-bold text-muted">{title}</p>;
  return <AllDoor title={title} all={all} locale={locale} label={title} />;
}

/** 🆕 T644 — بابُ «الكل»: ورقةُ القائمة الكاملة بعددها الحقيقيّ (D-723/D-217) */
function AllDoor({ title, all, locale, label }: { title: string; all: TasteList; locale: Locale; label: string }) {
  const t = getDict(locale);
  return (
    <ProfileStatSheet
      title={title}
      closeLabel={t.closeLabel}
      className="inline-flex items-center gap-1 text-13 font-bold text-muted active:opacity-70 transition"
      content={
        <div className="space-y-3">
          <p className="text-12 text-muted">
            {all.total > all.items.length ? t.entriesShownOf(num(all.items.length, locale), num(all.total, locale)) : num(all.total, locale)}
          </p>
          <ul className="space-y-2.5">
            {all.items.map((e) => (
              <li key={e.name}>
                <TasteRow name={e.name} value={e.value} unit={e.unit} ltr={e.ltr} />
              </li>
            ))}
          </ul>
        </div>
      }
    >
      <span>{label}</span>
      <Icon name="list" size={12} />
    </ProfileStatSheet>
  );
}

/** 🆕 T644 — حلقةُ الأنواع (SVG): أقواسٌ بفواصلَ صغيرة، تبدأ من الأعلى */
function Donut({ parts, size = 112, stroke = 16 }: { parts: { pct: number; color: string }[]; size?: number; stroke?: number }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const gap = parts.filter((p) => p.pct > 0).length > 1 ? 2.5 : 0;
  /* البداياتُ محسوبةٌ قبل الرسم — لا متغيّرَ يُعاد إسنادُه أثناءه */
  const starts = parts.map((_, i) => parts.slice(0, i).reduce((a, q) => a + (c * q.pct) / 100, 0));
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
      {parts.map((p, i) => {
        const len = Math.max(0, (c * p.pct) / 100 - gap);
        const off = starts[i];
        return len > 0 ? (
          <circle key={i} cx={size / 2} cy={size / 2} r={r} stroke={p.color} strokeWidth={stroke} fill="none" strokeDasharray={`${len} ${c}`} strokeDashoffset={-off} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
        ) : null;
      })}
    </svg>
  );
}


/* 🗑️ T644 — `TasteCell` (خانةٌ بملصقاتٍ باهتة خلفها — D-717/D-725): الخاناتُ صارت `TileHead` + `AllDoor` */

/**
 * ⚖️ 🆕 **صفُّ بطاقة الذوق — وصفةٌ واحدةٌ لخاناتها الستّ** (D-703، حكمُه:
 * «وحّد مقاسات الحروف، و«2 titles» خلها في نفس الصف مع الاسم»):
 * **الاسمُ ورقمُه في سطرٍ واحدٍ بمقاسٍ واحد** — والرقمُ بلون الهويّة
 * ووحدتُه هادئة. **وستُّ خاناتٍ بستّة أشكالٍ هي العطلُ بعينه** (القاعدة ٣).
 */
function TasteRow({
  name,
  value,
  unit,
  ltr = false,
  works,
  total = 0,
  locale,
}: {
  name: string;
  value: string;
  unit?: string;
  ltr?: boolean;
  /**
   * 🆕 **الأعمالُ خلف الرقم** (D-721) — **والغيابُ يعني صفّاً ساكناً**:
   * **صفٌّ يُضغط فيفتح فراغاً أسوأُ من صفٍّ لا يُضغط** (D-217/D-030).
   */
  works?: TasteWork[];
  total?: number;
  locale?: Locale;
}) {
  /* 🗑️ ⚖️ **والخطُّ تحت الاسمِ سقط بحكمه** (D-788: «شيل الخط الي تحت
     الكلام») — **نقضٌ صريحٌ لـD-722**، وقد بُنيت على نصِّه: «الأشياء
     الي عليها خط احتاج أقدر أضغط عليها».
     ⚠️ **وسقطت معه رايتُه `opens`**: لم يكن لها قارئٌ سواه — **والعقدُ
     يُنظَّف بعد قارئه لا قبله** (D-702). **والصفُّ ما زال يُفتح**، وهو
     `works` من يقرّره أصلاً لا الرايةُ المحذوفة.
     🔑 **والثمنُ مكتوب**: `active:` تُرى بعد الضغط لا قبله، **فهي إقرارٌ
     لا دعوة** — **ومن أراد إعادةَ المِقبض بلا خطٍّ فالبابُ سهم** (D-030). */
  const face = (
    <div className="flex items-baseline gap-2 min-w-0 w-full">
      <span
        className="text-14 truncate"
        dir={ltr ? "ltr" : "auto"}
      >
        {name}
      </span>
      <span className="ms-auto shrink-0 text-14 font-semibold text-accent tabular-nums">
        {value}
        {unit && <span className="font-normal text-muted"> {unit}</span>}
      </span>
    </div>
  );
  if (!works || works.length === 0 || !locale) return face;
  return (
    <WorksDoor title={name} works={works} total={total} locale={locale}>
      {face}
    </WorksDoor>
  );
}


/**
 * 🆕 T644 — **بابُ الأعمال خلف أيِّ وجه**: الورقةُ التي كانت داخل `TasteRow` (D-721) خرجت لتلبس كلَّ وجهٍ في الخانات —
 * صفُّ الأسطورة وعمودُ العقد وأعلى لغةٍ وبطاقةُ الشخص — **فالشبكةُ واحدةٌ والوجوهُ كثيرة** (القاعدة ٣).
 * بلا أعمال ⇒ الوجهُ وحدَه بلا باب (D-030).
 */
function WorksDoor({
  title,
  works,
  total,
  locale,
  className = "",
  width = "w-full",
  children,
}: {
  title: string;
  works: TasteWork[];
  total: number;
  locale: Locale;
  className?: string;
  /** عرضُ الوجه: الصفُّ يملأ سطره، وعمودُ العقد عرضُه ثابت فتتساوى المسافات */
  width?: string;
  children: React.ReactNode;
}) {
  if (!works.length) return <span className={`block ${width} ${className}`}>{children}</span>;
  const t = getDict(locale);
  return (
    <ProfileStatSheet
      title={title}
      closeLabel={t.closeLabel}
      className={`block ${width} text-start active:opacity-70 transition ${className}`}
      content={
        <div className="space-y-3">
          {/* **والسقفُ يُقال حين يقصّ** (D-217): «٣٠ من ٣٤٠» —
              **وقائمةٌ مقصوصةٌ بلا خبرٍ تُقرأ قائمةً كاملة.** */}
          <p className="text-12 text-muted">
            {total > works.length
              ? t.worksShownOf(num(works.length, locale), num(total, locale))
              : num(total, locale)}
          </p>
          {/* 🔴 **وصفٌّ خفيفٌ لا `PosterCard`** (D-721، بعد سقوط أوّل
              نشرة): **البطاقةُ الكاملةُ تجرّ ثلاثَ جزرِ عميلٍ معها**
              (`QuickAdd` · `PosterHold` · `StatusThread`) — **واثنتا
              عشرةَ ورقةً × ثلاثين بطاقة = ٣٦٠ بطاقةً بجزرها تُرسَل في
              حمولة كلِّ فتحةٍ للصفحة**، **والورقةُ تُرسم مع الصفحة لا
              عند فتحها.** 🔑 **والمطلوبُ قائمةٌ لا مكتبة**: ملصقٌ واسمٌ
              ورابط. */}
          <ul className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
            {works.map((w) => (
              <li key={`${w.mediaType}-${w.tmdbId}`} className="min-w-0">
                <Link
                  href={`/${w.mediaType === "tv" ? "show" : "movie"}/${w.tmdbId}`}
                  prefetch={false}
                  className="block group"
                >
                  <span className="relative block w-full aspect-[2/3] rounded-lg overflow-hidden bg-surface-2">
                    {w.poster ? (
                      <Image
                        src={posterUrl(w.poster, "w185")!}
                        alt=""
                        fill
                        sizes="120px"
                        className="object-cover"
                      />
                    ) : (
                      <span className="w-full h-full grid place-items-center text-muted" aria-hidden>
                        <Icon name={w.mediaType === "tv" ? "tv" : "film"} size={18} />
                      </span>
                    )}
                  </span>
                  <span className="mt-1.5 block text-12 leading-snug line-clamp-2 group-hover:text-accent transition-colors">
                    {w.title}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      }
    >
      {children}
    </ProfileStatSheet>
  );
}

/**
 * 🆕 **مُنتقي «ثلاثية الذوق»** (D-682، نصُّ المواصفة): **خانةٌ لكلِّ فئةٍ —
 * الأنمي المفضّل فالمسلسلُ فالفيلم** — لا أعلى ثلاثةٍ كيفما اتّفق (كما
 * كانت في D-679). **والاختيارُ اليدويُّ هو الأصل والانتقاءُ هذا سدُّه
 * المؤقّت** («أعلى عمل مكتمل وتقييماً في كل فئة») حتى يُبنى المُنتقي.
 *
 * ⚠️ **والأنمي هنا تقريبٌ مُعلَن**: عمودُ `follows.genres` يحمل الأنواعَ
 * بلا بلدِ المنشأ — **ومعيارُ `isAnime` الكامل (رسومٌ + يابان) يحتاج
 * نداءَ TMDB لكلِّ عمل** وهو ما أسقطته الهجرة ١٤٢ عمداً. فالرسومُ
 * المتحرّكة (١٦) تُحسب أنمي، **والاختيارُ اليدويُّ القادم يصحّح الشاذّ.**
 *
 * ⚠️ **وفئةٌ فارغةٌ تسقط لا تُحشى من جارتها** (D-217): من لا أنمي عنده
 * يرى بطاقتين صادقتين لا ثلاثاً إحداها كذب.
 */
export interface TrioCandidate {
  key: string;
  category: "anime" | "series" | "movie";
  title: string;
  posterPath: string | null;
  href: string;
  completed: boolean;
  rating: number | null;
  watched: number;
}

/**
 * 🆕 **بناءُ بطاقة «ذوقك»** (D-700) — مساعدٌ خالصٌ يطعمه القارئان
 * (D-145): توزيعُ الأنواع من عمود `follows.genres`، والباقي من كتالوج
 * `title_meta` (الهجرة ١٥٠) — **صفرُ نداء TMDB وقتَ العرض** (D-649).
 *
 * **والسماتُ اشتقاقٌ مُعلَنٌ من توزيع الأنواع** (دراما+رومانسي=عاطفي،
 * جريمة+إثارة+غموض+رعب=مظلم…) — **لا ذكاءٌ يدّعي قراءةَ النفوس**،
 * وثلاثُ سماتٍ على الأكثر ولا سمةَ لتوزيعٍ لا يحملها.
 */
export function buildTaste(args: {
  /**
   * 🆕 **العملُ لا مفتاحُه** (D-717): صار الصفُّ يحمل ملصقَه وأنواعَه
   * **لأن الخلفيّةَ تُبنى من الأعمال التي صنعت الرقم** — **ومَن يعدّ
   * وحدَه لا يعرف مَن عدّ.**
   */
  keys: {
    media_type: "tv" | "movie";
    tmdb_id: number;
    title?: string | null;
    poster?: string | null;
    genreIds?: number[] | null;
  }[];
  metas: Map<string, { release_year: number | null; original_language: string | null; origin_countries: string[] | null; director: string | null; top_cast: string[] | null; director_profile?: string | null; cast_profiles?: (string | null)[] | null }>;
  bySlug: Map<string, number>;
  genreTags: number;
  topGenres: { name: string; count: number }[];
  /**
   * 🆕 **الأنواعُ كلُّها مرتَّبةً** (D-723) — قائمةُ «بقيّة التصنيفات».
   * ⚠️ **واختياريّةٌ بحجّةٍ لا بتسامح**: **قارئٌ واحدٌ يُسقطها وهو
   * `‎/api/share`** — **صورةٌ ترسم الصدارةَ ولا تُفتح فيها ورقة**،
   * **فقائمةُ البقيّة فيها حمولةٌ لا يراها أحد** (D-510). **والسقوطُ
   * إلى الصدارة لا إلى فراغ.**
   */
  allGenres?: { name: string; count: number }[];
  t: ReturnType<typeof getDict>;
  locale: Locale;
}): TasteData | null {
  const { keys, metas, bySlug, genreTags, topGenres, t, locale } = args;
  const allGenres = args.allGenres ?? topGenres;

  const g = (slug: string) => bySlug.get(slug) ?? 0;
  const themeScores: { label: string; score: number }[] = [
    { label: t.themeEmotional, score: g("drama") * 0.6 + g("romance") },
    { label: t.themeDark, score: g("crime") + g("thriller") + g("mystery") + g("horror") },
    { label: t.themeCharacter, score: g("drama") * 0.5 + g("mystery") * 0.3 + g("war") * 0.3 },
    { label: t.themeEpic, score: g("action") + g("scifi") + g("war") * 0.5 },
    { label: t.themeFeelGood, score: g("comedy") + g("family") + g("animation") * 0.5 },
  ];
  const themes = themeScores
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((x) => x.label);

  /** **الأعمالُ خلف صفٍّ، مقصوصةً بسقفها ومعها عددُها الحقيقيّ** (D-721) */
  const rowOf = (list: TasteWork[] | undefined) => ({
    works: (list ?? []).slice(0, ROW_WORKS),
    total: (list ?? []).length,
  });

  const decadeTally = new Map<number, number>();
  const langTally = new Map<string, number>();
  const countryTally = new Map<string, number>();
  const directorTally = new Map<string, number>();
  const actorTally = new Map<string, number>();
  /* 🆕 **سلالُ الملصقات** (D-717) — **تُملأ في المرور نفسِه الذي يعدّ**:
     **مرورٌ ثانٍ على المكتبة كلِّها ليجمع ما جمعه الأوّلُ ضريبةٌ بلا
     مقابل**، **والسلّةُ تقف عند ثلاثةٍ فلا تكبر بكِبَر المكتبة.** */
  /** **وجهُ كلِّ شخصٍ بالاسم** (D-718) — خريطةٌ واحدةٌ للمخرجين والممثّلين */
  const faceOf = new Map<string, string>();
  /* 🆕 **وسلالُ الأعمال نفسُها** (D-721) — **في المرور الذي يعدّ**
     (درسُ D-717): **والملصقاتُ الثلاثةُ تُشتقّ منها فلا سلّتان.** */
  const genreW = new Map<string, TasteWork[]>();
  const decadeW = new Map<number, TasteWork[]>();
  const langW = new Map<string, TasteWork[]>();
  const countryW = new Map<string, TasteWork[]>();
  const directorW = new Map<string, TasteWork[]>();
  const actorW = new Map<string, TasteWork[]>();
  const addW = <K,>(m: Map<K, TasteWork[]>, key: K, w: TasteWork) => {
    const cur = m.get(key);
    if (cur) cur.push(w);
    else m.set(key, [w]);
  };
  const genreP = new Map<string, string[]>();
  const decadeP = new Map<number, string[]>();
  const langP = new Map<string, string[]>();
  const countryP = new Map<string, string[]>();
  const directorP = new Map<string, string[]>();
  const actorP = new Map<string, string[]>();
  const push = <K,>(m: Map<K, string[]>, key: K, poster?: string | null) => {
    if (!poster) return;
    const cur = m.get(key);
    if (!cur) m.set(key, [poster]);
    else if (cur.length < BG_POSTERS && !cur.includes(poster)) cur.push(poster);
  };
  for (const k of keys) {
    const work: TasteWork = {
      mediaType: k.media_type,
      tmdbId: k.tmdb_id,
      title: k.title ?? "",
      poster: k.poster ?? null,
    };
    /* **والأنواعُ تُسلَّل هنا وإن عُدّت في `tallyGenres`**: العدُّ هناك
       يبتلع المفهومَ مرّةً للعمل (أكشن ومغامرة واحد)، **والسلّةُ تحتاج
       المفهومَ نفسَه لا الرقم** — والدالّةُ الواحدةُ (`browseGenreForId`)
       تضمن أنّهما يتكلّمان اللغةَ نفسَها (القاعدة ٦). */
    const seen = new Set<string>();
    for (const id of k.genreIds ?? []) {
      const g = browseGenreForId(id);
      if (!g || seen.has(g.slug)) continue;
      seen.add(g.slug);
      push(genreP, g.slug, k.poster);
      addW(genreW, g.slug, work);
    }
    const m = metas.get(`${k.media_type}-${k.tmdb_id}`);
    if (!m) continue;
    if (m.release_year && m.release_year > 1900) {
      const d = Math.floor(m.release_year / 10) * 10;
      decadeTally.set(d, (decadeTally.get(d) ?? 0) + 1);
      push(decadeP, d, k.poster);
      addW(decadeW, d, work);
    }
    if (m.original_language) {
      langTally.set(m.original_language, (langTally.get(m.original_language) ?? 0) + 1);
      push(langP, m.original_language, k.poster);
      addW(langW, m.original_language, work);
    }
    for (const c of m.origin_countries ?? []) {
      countryTally.set(c, (countryTally.get(c) ?? 0) + 1);
      push(countryP, c, k.poster);
      addW(countryW, c, work);
    }
    if (m.director) {
      directorTally.set(m.director, (directorTally.get(m.director) ?? 0) + 1);
      push(directorP, m.director, k.poster);
      addW(directorW, m.director, work);
      /* 🆕 **وجهُ الشخص يُلتقط أوّلَ مرّةٍ يُرى** (D-718) — **ولا
         يُدهَس بعدها**: العملُ الثاني قد يحمل صورةً أقدمَ أو فارغة،
         **وأوّلُ صورةٍ وُجدت تكفي وجهاً.** */
      if (m.director_profile && !faceOf.has(m.director)) faceOf.set(m.director, m.director_profile);
    }
    (m.top_cast ?? []).forEach((a, i) => {
      actorTally.set(a, (actorTally.get(a) ?? 0) + 1);
      push(actorP, a, k.poster);
      addW(actorW, a, work);
      const f = m.cast_profiles?.[i];
      if (f && !faceOf.has(a)) faceOf.set(a, f);
    });
  }

  /* 🔴 **وموضعُ هذا الحساب بعد المرور لا قبله** (D-721، عطلُ أوّل
     نشرة): **قرأتُ `genreW` في سطرٍ يسبق تعريفَها بعشرين سطراً** —
     `const` في منطقة الموت الزمنيّ ترمي `ReferenceError` وقتَ الرسم،
     **فسقطت صفحتا الإحصائيات كلتاهما.** **والمترجِمُ لا يمسك هذا**:
     النوعُ سليمٌ والترتيبُ وحدَه خطأ. 🔑 **وسلّةٌ تُملأ في حلقةٍ
     لا تُقرأ قبل الحلقة** — قاعدةٌ تُكتب مرّةً وتُقرأ دائماً. */
  const genres = topGenres.slice(0, 2).map((x) => ({
    name: x.name,
    pct: pct(x.count, genreTags),
    /* **ومفتاحُ النوع يُشتقّ من عدّه** — نفسُ وصفة `topSlug` أدناه */
    ...rowOf(genreW.get([...bySlug.entries()].find(([, n]) => n === x.count)?.[0] ?? "")),
  }));

  const yearTotal = [...decadeTally.values()].reduce((a, b) => a + b, 0);
  const decades = [...decadeTally.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([d, n]) => ({ label: t.tasteDecade(d), year: d, pct: pct(n, yearTotal), ...rowOf(decadeW.get(d)) }));

  /* اسمُ اللغة بلغة القارئ — Intl لا سجلٌّ يدويّ، والسقوطُ رمزُها */
  let dn: Intl.DisplayNames | null = null;
  try {
    dn = new Intl.DisplayNames([locale === "ar" ? "ar" : "en"], { type: "language" });
  } catch {
    dn = null;
  }
  const languages = [...langTally.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([code, n]) => {
      let name = code.toUpperCase();
      try {
        name = dn?.of(code) ?? name;
      } catch {
        /* رمزٌ شاذٌّ يبقى رمزاً */
      }
      return { code, name, titles: n, ...rowOf(langW.get(code)) };
    });

  /* **اسمُ البلد بلغة القارئ** — `Intl` لا سجلٌّ يدويّ، والسقوطُ رمزُه */
  let rn: Intl.DisplayNames | null = null;
  try {
    rn = new Intl.DisplayNames([locale === "ar" ? "ar" : "en"], { type: "region" });
  } catch {
    rn = null;
  }
  const countries = [...countryTally.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([code, n]) => {
      let name = code;
      try {
        name = rn?.of(code) ?? code;
      } catch {
        /* رمزٌ شاذٌّ يبقى رمزاً */
      }
      return { name, titles: n, ...rowOf(countryW.get(code)) };
    });

  const top2 = (m: Map<string, number>, w: Map<string, TasteWork[]>) =>
    [...m.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 2)
      .map(([name, n]) => ({ name, titles: n, ...rowOf(w.get(name)) }));
  const directors = top2(directorTally, directorW);
  const actors = top2(actorTally, actorW);

  if (
    !themes.length &&
    !genres.length &&
    !decades.length &&
    !languages.length &&
    !countries.length &&
    !directors.length &&
    !actors.length
  ) {
    return null;
  }
  /* **وخلفيّةُ الخانة أعمالُ صدارتها** (D-717): الصفُّ الأوّلُ هو الذي
     يقود الرقم، **وخلطُ أعمالِ الصفَّين يجعل الخلفيّةَ لا تصف شيئاً.** */
  const topSlug = topGenres[0]
    ? [...bySlug.entries()].find(([, n]) => n === topGenres[0].count)?.[0]
    : undefined;
  const topDecade = [...decadeTally.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  /* 🆕 **والخريطةُ تُسلَّم روابطَ جاهزة** (D-718): **الخانةُ لا تعرف
     قاعدةَ مقاسات TMDB** — **وملصقٌ ووجهٌ لهما مقاسان مختلفان في نفس
     الخدمة** (`w185` للملصق و`w185` للشخص بسجلٍّ آخر)، **فمن يعرف نوعَ
     الصورة هو من يبني رابطَها** (سابقةُ `ActivityItem.poster`). */
  const url = (paths: string[] | undefined) =>
    (paths ?? []).map((p) => posterUrl(p, "w185")).filter((u): u is string => !!u);
  /** **ووجهُ كلِّ اسمٍ معروضٍ بترتيبه** — ومن لا وجهَ له يسقط لا يُزاح */
  const faces = (names: { name: string }[]) =>
    names
      .map((x) => faceOf.get(x.name))
      .filter((p): p is string => !!p)
      .map((p) => profileUrl(p, "w185"))
      .filter((u): u is string => !!u);
  const posters = {
    genres: url(topSlug ? genreP.get(topSlug) : undefined),
    decades: url(topDecade !== undefined ? decadeP.get(topDecade) : undefined),
    languages: url(langP.get(languages[0]?.code ?? "")),
    countries: url(
      countryP.get([...countryTally.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? ""),
    ),
    /* **والوجوهُ أوّلاً والملصقاتُ سدُّها**: من لا صورةَ له في TMDB
       **لا تُترك خانتُه عاريةً بين أخواتها** — أعمالُه تقوم مقامَه. */
    directors: faces(directors).length ? faces(directors) : url(directorP.get(directors[0]?.name ?? "")),
    actors: faces(actors).length ? faces(actors) : url(actorP.get(actors[0]?.name ?? "")),
  };

  /* 🆕 **بقيّةُ التصنيفات — قائمةٌ مرتَّبةٌ لكلِّ خانة** (D-723).
     ⚠️ **وسقفٌ واحدٌ للستِّ يُقال حين يقصّ** (D-217): الأنواعُ اثنا عشرَ
     والعقودُ عشرةٌ **والممثّلون مئاتٌ في مكتبةٍ من خمسمئة عمل** — **ولا
     ورقةَ تُقرأ بمئتي سطر.** 🔑 **والصياغةُ هنا لا في الورقة**: `t`
     و`locale` في اليد، **وسطرُ البطاقة وسطرُ ورقتها يجب أن يخرجا من
     مصنعٍ واحد** (القاعدة ٦). */
  const entry = (name: string, n: number): TasteEntry => ({
    name,
    ...worksParts(n, t, locale),
  });
  /* **والعددُ الحقيقيُّ يُلتقط قبل القصّ لا بعده** — `slice` تمحو ما
     نريد أن نُخبر عنه (D-217). */
  const listOf = <T,>(rows: T[], map: (row: T) => TasteEntry): TasteList => ({
    items: rows.slice(0, CELL_ENTRIES).map(map),
    total: rows.length,
  });
  const ranked = <K,>(m: Map<K, number>) => [...m.entries()].sort((a, b) => b[1] - a[1]);
  const all = {
    genres: listOf(allGenres, (g) => ({ name: g.name, value: `${pct(g.count, genreTags)}%` })),
    decades: listOf(ranked(decadeTally), ([d, n]) => ({
      name: t.tasteDecade(d),
      value: `${pct(n, yearTotal)}%`,
      ltr: true,
    })),
    languages: listOf(ranked(langTally), ([code, n]) => {
      let name = code.toUpperCase();
      try {
        name = dn?.of(code) ?? name;
      } catch {
        /* رمزٌ شاذٌّ يبقى رمزاً */
      }
      return entry(name, n);
    }),
    countries: listOf(ranked(countryTally), ([code, n]) => {
      let name = code;
      try {
        name = rn?.of(code) ?? code;
      } catch {
        /* رمزٌ شاذٌّ يبقى رمزاً */
      }
      return entry(name, n);
    }),
    directors: listOf(ranked(directorTally), ([name, n]) => entry(name, n)),
    actors: listOf(ranked(actorTally), ([name, n]) => entry(name, n)),
  };

  /* 🆕 T644 — الباقي يُحسب حيث تُحسب النسب: صفرٌ حين لا صفوف (الحلقةُ لا تُرسم أصلاً) */
  const restOf = (rows: { pct: number }[]) => (rows.length ? Math.max(0, 100 - rows.reduce((a, r) => a + r.pct, 0)) : 0);
  const rest = { genres: restOf(genres), decades: restOf(decades) };
  return { themes, genres, decades, languages, countries, directors, actors, rest, all, posters };
}

export function pickTasteTrioSlots(
  cands: TrioCandidate[],
): Partial<Record<"anime" | "series" | "movie", { posterPath: string | null }>> {
  const out: Partial<Record<"anime" | "series" | "movie", { posterPath: string | null }>> = {};
  for (const cat of ["anime", "series", "movie"] as const) {
    const best = cands
      .filter((c) => c.category === cat)
      .sort(
        (a, b) =>
          Number(b.completed) - Number(a.completed) ||
          (b.rating ?? -1) - (a.rating ?? -1) ||
          b.watched - a.watched,
      )[0];
    if (best) out[cat] = { posterPath: best.posterPath };
  }
  return out;
}

/**
 * 🆕 **تعدادُ الذوق من عمود `follows.genres`** (D-649) — قارئان يستعملانه.
 *
 * 🔴 **وكان ثمانين نداءَ TMDB في كلِّ فتحةٍ للإحصائيات**: عيّنةُ أربعين
 * مسلسلاً وأربعين فيلماً تُطلب تفاصيلُها لأجل أسماءِ أنواعها وحدَها —
 * **والعمودُ يحملها الآن** (الهجرة ١٤٢) **فالعددُ صفر، والتعدادُ صار على
 * المكتبة كلِّها لا على عيّنةٍ منها.**
 *
 * 🔑 **والاسمُ من `BROWSE_GENRES` لا من TMDB**: اسمُ TMDB يأتي بلغة
 * النداء، **ورفُّ الاكتشاف يسمّي الأنواعَ بأسمائها في اللغتين أصلاً** —
 * **فسجلٌّ واحدٌ يخدم الرفَّ والملفَّ والإحصائيات** (القاعدة ٣/D-145).
 *
 * ⚠️ **والمفهومُ يُعدّ مرّةً للعملِ الواحد**: «أكشن ومغامرة» مفهومٌ يجمع
 * `28` و`12`، **وعملٌ يحمل الرقمين ليس ضِعفَ أكشن.**
 */
export function tallyGenres(
  rows: readonly (number[] | null | undefined)[],
  locale: Locale,
): {
  topGenres: { name: string; count: number }[];
  /**
   * 🆕 **والقائمةُ الكاملةُ مرتَّبةً** (D-723) — **الأسماءُ تسكن `tally`
   * هنا ولا تُصدَّر**، و`bySlug` تحمل الأعدادَ بمفاتيحَ لا بأسماء:
   * **فمن أراد «بقيّةَ الأنواع» لزمه أن يعكس المفتاحَ إلى اسمِه خارجَ
   * هذه الدالّة** — **وعكسٌ يُكتب مرّتين يفترق مرّة.**
   */
  allGenres: { name: string; count: number }[];
  genreTags: number;
  bySlug: Map<string, number>;
} {
  const tally = new Map<string, { name: string; count: number }>();
  let genreTags = 0;
  for (const ids of rows) {
    if (!ids?.length) continue;
    const seen = new Set<string>();
    for (const id of ids) {
      const g = browseGenreForId(id);
      if (!g || seen.has(g.slug)) continue;
      seen.add(g.slug);
      const name = browseGenreName(g, locale);
      const cur = tally.get(g.slug);
      if (cur) cur.count++;
      else tally.set(g.slug, { name, count: 1 });
      genreTags++;
    }
  }
  const allGenres = [...tally.values()].sort((a, b) => b.count - a.count);
  const topGenres = allGenres.slice(0, 4);
  /* 🆕 D-700: الخريطةُ الكاملةُ للسمات — القمّةُ وحدَها لا تكفي مشتقّها */
  const bySlug = new Map<string, number>();
  for (const [slug, v] of tally) bySlug.set(slug, v.count);
  return { topGenres, allGenres, genreTags, bySlug };
}

/**
 * تحليل المكتبة — **شكلٌ سلّمه أحمد** (D-493) — **قارئُ صاحبِ الحساب.**
 *
 * ⚖️ 🆕 **والرسمُ غادر إلى `AnalysisView`** (D-649): الشاشةُ نفسُها تُرسم
 * لزائر ملفٍّ الآن، **ونسخةٌ ثانيةٌ من الوجه تفترق عند أوّل تعديل**
 * (D-145). **وهذه صارت قراءةً خالصة.**
 *
 * ⚠️ **والحلقاتُ تُقرأ كاملةً لا بسقفِ ألف** (`getAllWatchedEpisodes`
 * المُرقِّمة): **الرقمُ المعروض قبل اليوم كان «١٠٠٠ حلقة» بالضبط** —
 * وهو سقفُ الاستعلام لا عددُ ما شاهده. **ورقمٌ يساوي سقفَه ليس رقماً،
 * هو الحدُّ يرتدي زيَّ حقيقة.**
 */
/**
 * 🆕 D-1214 — **قراءةُ تحليلي واشتقاقُه، بلا رسم** (طلبُ أحمد: «نفّذ الإحصائيات»): كانا داخل `LibraryAnalysis` وحدَه،
 * فخرجا بحرفهما لتقرأهما صفحةُ `/stats` و`GET /api/v1/me/stats` معاً (نهجُ `memberStatsCore`: مصدرٌ واحدٌ للحقيقة) —
 * **وأرقامُ التطبيق هي أرقامُ الويب لأنّها الدالّةُ نفسُها لا نسخةٌ منها.** `null` حين لا متابعاتِ لي (`analysisEmpty`).
 */
export async function loadMyAnalysis(locale: Locale, range: StatsRange = "all"): Promise<AnalysisData | null> {
  const t = getDict(locale);

  const [follows, ratings, episodes, watchedMovies, history, profile, user] =
    await Promise.all([
      getFollows(),
      getMyRatings(),
      getAllWatchedEpisodes(),
      getWatchedMovies(),
      getWatchHistory(1000),
      /* 🆕 **الهويّةُ للترويسة** (D-679) — `cache()` فلا رحلةَ جديدة */
      getProfile(),
      getUser(),
    ]);
  /* 🆕 **وعدُّ المتابِعين** (D-679) — دالّةُ `follow_stats` المحروسة (١٣٨) */
  const followStats = user
    ? await getFollowStats(user.id).catch(() => null)
    : null;

  if (!follows.length) return null;

  const watchedMovieIds = new Set(watchedMovies.map((m) => m.id));
  const movieMinutes = watchedMovieMinutes(watchedMovies);

  /* المدقّق ٢٣ أكتوبر — مجموعُ دقائق الحلقات هنا لم يُقرأ قطّ (تحذيرُ no-unused-vars)؛ الدقائقُ تُحسب في موضعها أدناه */
  const watchedByShow = new Map<number, number>();
  for (const w of episodes) {
    watchedByShow.set(w.show_tmdb_id, (watchedByShow.get(w.show_tmdb_id) ?? 0) + 1);
  }

  const tvFollows = follows.filter((f) => f.media_type === "tv");

  /* ===== المدى المختار =====
     **البادئةُ نصٌّ لا تاريخ**: `watched_at` نصٌّ ISO، **ومقارنةُ
     بادئةٍ أرخصُ من بناء `Date` لكلِّ صفٍّ من آلاف** — ولا منطقةَ
     زمنيّةً تنزلق تحتها. */
  const nowY = new Date().getUTCFullYear();
  const monthKey = new Date().toISOString().slice(0, 7);
  const prefix = range === "year" ? String(nowY) : range === "month" ? monthKey : "";

  const inRange = (iso: string) => prefix === "" || iso.startsWith(prefix);

  const rangeEpRows = prefix ? episodes.filter((e) => inRange(e.watched_at)) : episodes;
  const rangeEpisodes = rangeEpRows.length;
  const rangeEpMinutes = rangeEpRows.reduce((n, e) => n + runtimeMinutes("episode", e.runtime), 0);

  /* ⚠️ **والأفلامُ من السجلّ لأنه وحدَه يحمل تاريخَها** — وهي عشراتٌ
     لا آلاف، **فسقفُ الألف لا يبلغها** (بخلاف الحلقات أعلاه). */
  const movieHistory = history.filter((h) => h.kind === "movie");
  const rangeMovieRows = prefix ? movieHistory.filter((h) => inRange(h.watchedAt)) : movieHistory;
  const rangeMovies = prefix ? rangeMovieRows.length : watchedMovieIds.size;
  const rangeMovieMinutes = prefix
    ? rangeMovieRows.reduce((n, h) => n + runtimeMinutes("movie", h.runtime), 0)
    : movieMinutes;

  const rangeMinutes = rangeEpMinutes + rangeMovieMinutes;

  /* 🆕 D-698: «المسلسلات» عدُّ مسلسلات مكتبته (لا يتبع المدى — المكتبةُ
     ليست حدثاً مؤرَّخاً)، و«التعليقات» ما كتب فيه نصٌّ فعلاً — تقييمٌ
     صامتٌ ليس تعليقاً، وتسميتُه تعليقاً كذبٌ صغير (D-219). */
  const shows = tvFollows.length;
  const rangeRatings = prefix ? ratings.filter((r) => inRange(r.updated_at)) : ratings;
  /* ⚖️ 🆕 D-708 (حكمُه: «وفي ريفيو خلّيه يعدّ كذلك التقييم»): **الخانةُ
     تعدّ ما قيّمتَه كلَّه** — بنصٍّ أو بلا نصّ. **نقضٌ مسجَّلٌ لتفريق
     D-698** («تقييمٌ صامتٌ ليس تعليقاً»): **الحجّةُ كانت صدقَ الاسم،
     وصاحبُ الاسم قرّر أن الرقمَ رقمُ رأيه لا رقمُ كلامه.** */
  const reviews = rangeRatings.length;

  /* ⚖️ 🆕 **والأنواعُ من العمود لا من ثمانين نداءَ TMDB** (D-649):
     `follows.genres` يحملها منذ الهجرة ١٤٢ — **والنداءُ لم يبقَ إلا لما
     لم يُقرأ بعد، بسقف أربعين كما كان**، **ويصير صفراً بعد تعبئة
     `‎/api/genres`.** **والتعدادُ صار على المكتبة كلِّها لا على عيّنة.** */
  const missing = follows.filter((f) => f.genres == null).slice(0, 40);
  const fetched = await Promise.all(
    missing.map((f) =>
      (f.media_type === "tv" ? getTv(f.tmdb_id) : getMovie(f.tmdb_id)).catch(() => null),
    ),
  );
  const fetchedIds = new Map<string, number[]>();
  missing.forEach((f, i) => {
    const ids = fetched[i]?.genres?.map((g) => g.id) ?? [];
    if (ids.length) fetchedIds.set(`${f.media_type}-${f.tmdb_id}`, ids);
  });
  const { topGenres, allGenres, genreTags, bySlug } = tallyGenres(
    follows.map((f) => f.genres ?? fetchedIds.get(`${f.media_type}-${f.tmdb_id}`) ?? null),
    locale,
  );

  /* ===== 🆕 عقدُ D-679: الترويسةُ والثلاثيةُ والسلال ===== */
  const hero = profile
    ? {
        name: profile.nickname || t.anonymousUser,
        avatarUrl: profile.avatar_url,
        /* **النبذةُ تتبع الاسمَ في الإخفاء** (profile_bio.sql) */
        bio: profile.hide_name ? null : (profile.bio ?? null),
        followers: followStats ? followStats.followers : null,
        identity: profile,
      }
    : null;

  /* ⚖️ **الثلاثيةُ صارت فئويّةً** (D-682 ناقضاً انتقاءَ D-679 الحرّ):
     أنمي · مسلسل · فيلم — **مرشّحوها المكتبةُ كلُّها** والتقييمُ من
     خريطةٍ لا من ترتيب `getMyRatings` */
  const ratingByKey = new Map<string, number>();
  for (const r of ratings) {
    const key = `${r.media_type}-${r.tmdb_id}`;
    if (!ratingByKey.has(key)) ratingByKey.set(key, r.rating);
  }
  const trioCands: TrioCandidate[] = follows.map((f) => {
    const key = `${f.media_type}-${f.tmdb_id}`;
    const genreIds = f.genres ?? fetchedIds.get(key) ?? [];
    const watchedEp = f.media_type === "tv" ? (watchedByShow.get(f.tmdb_id) ?? 0) : 0;
    return {
      key,
      category:
        f.media_type === "movie" ? "movie" : genreIds.includes(16) ? "anime" : "series",
      title: f.title,
      posterPath: f.poster_path,
      href: f.media_type === "movie" ? `/movie/${f.tmdb_id}` : `/show/${f.tmdb_id}`,
      completed:
        f.media_type === "movie"
          ? watchedMovieIds.has(f.tmdb_id)
          : isComplete(watchedEp, f.aired_episodes ?? f.total_episodes ?? 0),
      rating: ratingByKey.get(key) ?? null,
      watched: f.media_type === "movie" ? (watchedMovieIds.has(f.tmdb_id) ? 1 : 0) : watchedEp,
    };
  });

  /* 🆕 D-700: خلفيّةُ الترويسة **أوّلُ المفضّلة في كلِّ قائمة** (حكمُه:
     «المسلسل والأنمي والفلم مأخوذ من المفضلة أول واحد في كل قائمة») —
     `profile_favorites` مرتّبةٌ بترتيبه (sort_order)، والانتقاءُ
     الفئويُّ (D-682) **سدُّ الخانة الفارغة** لا بديلُها. */
  const [favs, animeFlags, metas] = await Promise.all([
    getProfileFavorites(user!.id),
    getMyAnimeFlags(),
    getTitleMetaFor(follows.map((f) => ({ media_type: f.media_type, tmdb_id: f.tmdb_id }))),
  ]);
  const slots = pickTasteTrioSlots(trioCands);
  const isAnimeFav = (f: { media_type: string; tmdb_id: number }) =>
    animeFlags.get(`${f.media_type}-${f.tmdb_id}`) === true;
  /* 🆕 **والاختيارُ خرج إلى `lib/heroPosters`** (D-715) — **جاء قارئُه
     الثاني**: بطاقةُ المشاركة تلبس الخلفيّةَ نفسَها، **وقاعدتان
     تقرّران «أيُّ ملصقٍ يمثّلك» تفترقان يوماً** (D-002/القاعدة ٦).
     **والسدُّ الفئويُّ يبقى هنا** لأنه وحدَه يملك مكتبةً محسوبة. */
  const heroPosters = trioPosterPaths(favoriteTrio(favs, isAnimeFav), slots);

  /* 🆕 D-700: المدى يُقال في الترويسة — «كل الأوقات» حين لا مدى */
  const rangeLabel =
    range === "year"
      ? String(nowY)
      : range === "month"
        ? new Intl.DateTimeFormat(locale === "ar" ? "ar" : "en", { month: "long" }).format(new Date())
        : t.statsAllTime;

  const taste = buildTaste({
    keys: follows.map((f) => ({
      media_type: f.media_type,
      tmdb_id: f.tmdb_id,
      title: f.title,
      poster: f.poster_path,
      genreIds: f.genres ?? fetchedIds.get(`${f.media_type}-${f.tmdb_id}`) ?? null,
    })),
    metas,
    bySlug,
    genreTags,
    topGenres,
    allGenres,
    t,
    locale,
  });

  return {
    minutes: rangeMinutes,
    episodes: rangeEpisodes,
    movies: rangeMovies,
    shows,
    reviews,
    rangeLabel,
    heroPosters,
    taste,
    mine: true,
    hero,
  };
}

export async function LibraryAnalysis({
  locale,
  range = "all",
}: {
  locale: Locale;
  range?: StatsRange;
}) {
  const data = await loadMyAnalysis(locale, range);
  if (!data) {
    return <p className="text-sm text-muted text-center py-10">{getDict(locale).analysisEmpty}</p>;
  }
  return <AnalysisView locale={locale} data={data} />;
}

/** هيكل عظمي بنفس ارتفاع التحليل تقريباً حتى لا تقفز الصفحة عند وصوله */
export function LibraryAnalysisSkeleton() {
  return (
    <div className="space-y-5 animate-pulse">
      {/* البطاقةُ السينمائيّة */}
      <div className="rounded-2xl border border-border bg-surface p-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-full bg-surface-2 shrink-0" />
          <div className="space-y-2">
            <div className="h-4 w-36 rounded bg-surface-2" />
            <div className="h-3 w-24 rounded bg-surface-2" />
          </div>
        </div>
        <div className="h-9 w-44 rounded bg-surface-2 mt-5" />
        <div className="h-3 w-28 rounded bg-surface-2 mt-3" />
      </div>
      {/* شريطُ الأرقام */}
      <div className="grid grid-cols-4 gap-2">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-16 rounded bg-surface-2" />
        ))}
      </div>
      {/* بطاقةُ الذوق الكاملة */}
      <div className="h-[26rem] rounded-2xl bg-surface-2" />
    </div>
  );
}
