// تفضيلات الصفحة الرئيسية — ماذا يظهر وبأي ترتيب

import { sanitizeCardCount, type CardCount } from "./cardCount.ts";
import { sanitizeDensity, type Density } from "./density.ts";
import type { Dict } from "./i18n";
import type { IconName } from "./iconNames";

/** أقسام الرئيسية القابلة للترتيب */
export const HOME_SECTIONS = [
  "continue",
  "week",
  "towatch",
  /* 🆕 T512 — «الآن في السينما» بقائمته «قريباً»: بعد «للمشاهدة» وقبل «أعمالُ أصدقائك» في ترتيب المشترك (أحمد ٢٢ نوفمبر «١ أ»)،
     🆕 T524 — **ولغير المشترك في الموضع نفسِه** (أحمد ٢٢ نوفمبر «ضيف السينما لهم» · «١أ» · «نفذ») — عُدولٌ عن «غير المشترك
     لا يحتاج يضيفه»: ما في الصالات اليومَ سؤالُ كلِّ زائرٍ لا ميزةٌ تُباع، والقسمُ ومصدرُه بلا شرط خطّة أصلاً */
  "cinema",
  /* 🆕 D-1487 — **ترتيبُ السجلّ هو ترتيبُ المخفيّ في «رتّب الأقسام»**: «أعمالُ أصدقائك» أوّلُ المخفيّ لغير المشترك،
     والرائجُ آخرُه للمشترك (جدولُ أحمد ٢٠ أكتوبر) — فنُقل «friends» من آخر السجلّ إلى هنا. */
  "friends",
  "upcoming",
  "recap",
  "shows",
  "movies",
  // «تقييماتي» و«قوائمي» (طلب أحمد 9 Aug): خارج الافتراضي كمسلسلاتي
  // وأفلامي — يعودان من التخصيص لمن يريدهما
  "ratings",
  "lists",
  /* 🗑️ T543 — **«رائج هذا الأسبوع» غادر الرئيسيّة** (أحمد ٢٥ نوفمبر: «في تخصيص الرئيسية احذف رائج الان» · «نفذ وارفع»): وُضع
     ليملأ رئيسيّةَ من تخطّى الترحيبَ بلا عمل (D-497)، وتملؤها اليومَ «الآن في السينما». مفتاحُه المحفوظُ يُهمَل بصمت
     (`sanitizeStoredHomePrefs` تُصفّي بالسجلّ)، والرائجُ باقٍ في «اكتشف» والودجت. */
  /* «أعمالُ أصدقائك الآن» (البند ٧) — انتقل أعلى السجلّ (D-1487). يُخفي نفسَه لمن لا يتابع أحداً (D-181). */
] as const;
export type HomeSection = (typeof HOME_SECTIONS)[number];

/**
 * 🆕 أيقونةُ كلِّ قسمٍ واسمُه — **سجلٌّ واحدٌ لقارئَين** (D-595، نظيرُ
 * `profileSectionMeta` حرفاً): كان مكتوباً داخل `HomeCustomize` وحدَها،
 * **ثمّ احتاجته ورقةُ الترتيب التي تُفتح من عناوين الرئيسية نفسِها** —
 * ونسخُه كان سيعني قسماً باسمَين عند أوّل تعديل (D-145).
 */
export function homeSectionMeta(t: Dict): Record<HomeSection, { icon: IconName; label: string }> {
  return {
    continue: { icon: "play", label: t.continueWatching },
    week: { icon: "calendar", label: t.custWeekStrip },
    towatch: { icon: "bookmark", label: t.libToWatch },
    cinema: { icon: "popcorn", label: t.cinemaNow },
    upcoming: { icon: "hourglass", label: t.libUpcoming },
    recap: { icon: "book", label: t.recapTitle },
    shows: { icon: "tv", label: t.myShows },
    movies: { icon: "film", label: t.myMovies },
    ratings: { icon: "star", label: t.panelRatings },
    /* 🆕 D-703: اسمُ الصفِّ في لوح التخصيص هو اسمُه في الرئيسية */
    lists: { icon: "list", label: t.listsTitle },
    friends: { icon: "people", label: t.railFriendsNow },
  };
}

/** خانات بطاقة الأرقام — خيارات يعرض المستخدم منها ٢ إلى ٤ */
/* D-1487 — ترتيبُ السجلّ ترتيبُ المخفيّ في ورقة الخانات (جدولُ أحمد ٢٠ أكتوبر)
   🆕 T377 (حكمُ أحمد ١٢ نوفمبر) — «أنمي» خانةٌ ثالثةٌ أختُ «مسلسلات» و«أفلام» (تبويبُها في المكتبة)، و«حلقات» حُذفت:
   رقمُها باقٍ في الإحصائيات. حلقاتٌ محفوظةٌ في اختيار عضوٍ تُسقطها `sanitizeHomePrefs` كأيِّ مفتاحٍ مجهول، فإن كانت
   وحدَها عاد إلى افتراضِ خطّته (`STATS_PICK_MIN`). */
export const HEADER_STATS = [
  "shows",
  "movies",
  "anime",
  "completed",
  "time",
  "towatch",
  "upcoming",
  "dropped",
  "ratings",
] as const;
export type HeaderStatKey = (typeof HEADER_STATS)[number];

/**
 * 🆕 **رمزُ الخانة واسمُها — مصدرٌ واحدٌ لقارئَيه** (D-787، نظيرُ
 * `homeSectionMeta` أعلاه حرفاً).
 *
 * **وجاء قارئُه الثاني فحانت لحظةُ الاستخراج** (D-376): البطاقةُ في
 * الرئيسية ولوحُ التخصيص كانا يكتبان الخريطةَ نفسَها مرّتين —
 * **وافترقتا فعلاً**: «حلقات» كانت `shortEpisodes` في البطاقة
 * و`statsWatchedEpisodes` في اللوح، **فيختار المستخدمُ اسماً ويرى
 * غيرَه** (وهو نقضُ D-703: اسمُ الشيء في اللوح هو اسمُه في الرئيسية).
 *
 * ⚠️ **والأسماءُ هنا قصيرةٌ بالبناء لا بالصدفة**: الخانةُ ثُلثُ بطاقةٍ
 * على هاتف، **فاسمٌ يُستعار من لوحٍ أو تبويبٍ أو شارةٍ يُقصّ** — **ومن
 * أضاف خانةً جديدةً يكتب اسمَها القصير هنا، لا يستعيره من سطحٍ أوسع.**
 */
export function headerStatMeta(
  t: Dict,
): Record<HeaderStatKey, { icon: IconName; label: string }> {
  return {
    shows: { icon: "tv", label: t.shortShows },
    movies: { icon: "film", label: t.shortMovies },
    /* اسمُ تبويبها في المكتبة نفسُه (D-703: اسمُ الشيء واحدٌ حيث ظهر) */
    anime: { icon: "torii", label: t.discoverTabAnime },
    towatch: { icon: "bookmark", label: t.libToWatch },
    time: { icon: "clock", label: t.shortWatchTime },
    upcoming: { icon: "hourglass", label: t.libUpcoming },
    completed: { icon: "check", label: t.libTabFinished },
    dropped: { icon: "card", label: t.droppedBadge },
    ratings: { icon: "star", label: t.shortRatings },
  };
}

/**
 * **وضعُ العرض في الرئيسية — بصريٌّ أو مضغوط** (D-434).
 *
 * **وهو وضعُ رسمٍ لا صفحةٌ ثانية**: نفسُ البيانات ونفسُ الترتيب ونفسُ
 * النداءات، **والذي يتبدّل هو الشكل وحده** — فمن أراد ملصقاتٍ كبيرة
 * رآها، ومن أراد أكبرَ قدرٍ من مكتبته في شاشةٍ واحدة ضغطها. **وصفحتان
 * لبياناتٍ واحدة كانتا ستفترقان عند أوّل تعديل** (قاعدة ٦).
 */
export const HOME_VIEWS = ["visual", "mixed"] as const;
/**
 * 🆕 D-1425 — **«المختصر» لم يعد وضعاً يُختار** (حكمُ أحمد ١٦ أكتوبر: «احذف النمط العمودي بحيث تكون نمط المربع
 * و نمط الميكسد»). **والقيمةُ باقيةٌ في قواعد المستخدمين وفي نسخ التطبيق القديمة التي ترسلها** — فلا تُرفض:
 * تُقرأ «مزدوجاً» (حكمُه «أ»)، لأنّ «مزدوج» نصفُه مختصرٌ أصلاً، فمن اختار المختصرَ يجد «أكمل المشاهدة» كما تركها.
 */
const LEGACY_VIEW: Readonly<Record<string, HomeView>> = { compact: "mixed" };
export type HomeView = (typeof HOME_VIEWS)[number];

/**
 * 🆕 D-1321 — **«مزدوج» وضعٌ ثالثٌ جاهز لا إعدادٌ لكلِّ قسم** (حكمُ أحمد ٨ أكتوبر: «نضيف خيار ثالث اسمه
 * مزدوج يكون أكمل المشاهدة مختصر وللمشاهدة بصري»، و«القادم» فيه «بصري»).
 *
 * 🔑 **الأقسامُ التي يتبدّل رسمُها بالوضع ثلاثةٌ لا غير** — وهذه الدالّةُ هي المكانُ الواحد الذي يقول أيُّ قسمٍ
 * يُرسم بأيِّ شكل: الويبُ والتطبيقُ والمعاينةُ يسألونها، فلا يُكتب «مزدوج» مرّتين فيفترق.
 */
export const VIEW_SECTIONS = ["continue", "towatch", "upcoming"] as const;
export type ViewSection = (typeof VIEW_SECTIONS)[number];
export type SectionView = "visual" | "compact";

export function sectionView(view: HomeView, section: ViewSection): SectionView {
  if (view === "mixed") return section === "continue" ? "compact" : "visual";
  return "visual";
}

/** دورةُ زرِّ الترويسة: بصريّ ⇄ مزدوج (D-1425) */
export function nextHomeView(view: HomeView): HomeView {
  return HOME_VIEWS[(HOME_VIEWS.indexOf(view) + 1) % HOME_VIEWS.length];
}

/** ما جاء من عميلٍ أو عمودٍ حرّ — يسقط إلى «بصريّ» */
export function sanitizeHomeView(raw: unknown): HomeView {
  if (typeof raw !== "string") return "visual";
  if ((HOME_VIEWS as readonly string[]).includes(raw)) return raw as HomeView;
  return LEGACY_VIEW[raw] ?? "visual";
}

/**
 * 🔴 🆕 **حقولُ التنسيق التي يبيعها لوحُ البلس** (D-791، حكمُ أحمد:
 * «ما تبيعه الصفحة فقط»).
 *
 * 🔴 **ولمَ وُلدت هذه القائمة**: أقفالُ Loopz+ كانت **في المتصفّح
 * وحدَه** — `ThemeSection` تقرأ معامل `plus`، **ولا شرطَ خطّةٍ واحدٌ في
 * أيِّ فعلِ خادم** — **فما نبيعه لم يكن مقفولاً، وقفلٌ في الواجهة بلا
 * خادمٍ يقفل زينةٌ تُفتح بأدوات المطوّر.**
 *
 * ⚖️ **والقائمةُ نصُّ صفحة البيع لا اجتهاداً**: «رتّب الأقسام وأظهِر ما
 * يهمّك… واختر الكثافة ومقاسات البوسترات» و«أيّ أرقامٍ تراها في
 * الترويسة». **وما ليس فيها مجّانيٌّ بحكمه صراحةً**: **زرُّ تبديل
 * العرض** و**مفتاحُ «للمشاهدة»** — **أفعالٌ يوميّةٌ يستعملها الجميع،
 * وقفلُها يُقرأ تضييقاً لا بيعاً** — **وترتيبُ عناصر الطوابير يدويّاً**
 * (D-719): **ترتيبُ ما تملكه ليس تنسيقَ صفحة.**
 */
/* 🆕 T540 — **بطاقةُ الأرقام وشكلُ البطاقة خرجا من القائمة** (أحمد ٢٤ نوفمبر «٢ ب»: بندا «شكل البطاقة وإحصاءات ترويستك»
   مجّانيّان): `stats` و`statsPick` (أيُّ أرقامٍ في الترويسة، ومنها إخفاؤها) و`density` (حجمُ الملصق) و`cards` (عددُ البطاقات
   في الصفّ). **وما بقي هو ما بقي في بلس**: ترتيبُ الأقسام وإظهارُها (`order`) وعناصرُ الترويسة الأخرى. */
export const PLUS_HOME_FIELDS = [
  "followers",
  "social",
  "order",
] as const satisfies readonly (keyof HomePrefs)[];

/**
 * **يردّ حقولَ البلس إلى المحفوظ ويقبل ما سواها** — **ولا يرمي خطأً**:
 * النموذجُ يرسل الاسمَ والنبذةَ والتنسيقَ في نداءٍ واحد، **ورفضُ
 * النداء كلِّه كان سيمنع مجّانيّاً من حفظ نبذته** (D-217).
 */
/**
 * 🆕 D-1322 — **هل مسّ الوارِدُ حقلاً يبيعه بلس؟** — سؤالُ بوّابة الحفظ في «التخصيص»: غيرُ المشترك يجرّب في
 * المعاينة كلَّ شيء، **والمجّانيُّ (وضعُ العرض) يُحفظ له**، وصفحةُ بلس تُفتح حين يمسّ مدفوعاً فقط
 * (حكمُ أحمد ٨ أكتوبر). المقارنةُ بـJSON: الحقولُ قيمٌ بسيطةٌ ومصفوفاتٌ مرتّبة.
 */
export function touchesPaidHomePrefs(stored: HomePrefs, incoming: HomePrefs): boolean {
  return PLUS_HOME_FIELDS.some((k) => JSON.stringify(stored[k]) !== JSON.stringify(incoming[k]));
}

export function keepPaidHomePrefs(stored: HomePrefs, incoming: HomePrefs): HomePrefs {
  const out: HomePrefs = { ...incoming };
  /* **نسخٌ محفوظُ النوع لا `Record<string, unknown>`**: المفتاحُ من
     `keyof HomePrefs`، **فحقلٌ يُحذف من الشكل غداً يسقط عند الترجمة لا
     في الإنتاج** — وهو الفرقُ كلُّه. */
  const carry = <K extends keyof HomePrefs>(key: K) => {
    out[key] = stored[key];
  };
  for (const key of PLUS_HOME_FIELDS) carry(key);
  return out;
}

/* 🆕 D-1630 — **رقمٌ واحدٌ يكفي** (أحمد ٦ نوفمبر: «لا شيء أو ١ إلى ٤»): إخفاءُ البطاقة كلِّها صار «لا شيء مختار» في
   شبكة الأرقام (`stats: false`)، فالقائمةُ المحفوظةُ لا تقلّ عن رقمٍ واحد — وكانت اثنين */
export const STATS_PICK_MIN = 1;
export const STATS_PICK_MAX = 4;

export interface HomePrefs {
  /** شريط المستوى */
  /** بطاقة الأرقام الأربعة */
  stats: boolean;
  /** سطر المتابعين */
  followers: boolean;
  /** أيقونات التعليقات والتقييمات والإعجابات */
  social: boolean;
  /** ترتيب أقسام المحتوى، والغائب عن القائمة مخفيّ */
  order: HomeSection[];
  /** خانات بطاقة الأرقام بترتيب عرضها — من ٢ إلى ٤ */
  statsPick: HeaderStatKey[];
  /** سقفُ بطاقات الصفّ — يقصّ ولا يمدّ (D-152) */
  cards: CardCount;
  /** وضعُ العرض — بصريٌّ (ملصقات) أو مضغوط (صفوف) */
  view: HomeView;
  /** عرضُ الملصق — مضغوط/مريح/كبير (D-441) */
  density: Density;
  /**
   * 🆕 **رايةُ طابور «للمشاهدة»** (D-559، بلاغُ أحمد: «تو واتش خليها
   * تكون ليست في قائمة الليستات بالمكتبة بحيث أقدر أشغّلها وأوقفها
   * وقت ما أبغى… حالياً أنا ما أبغى أشوفها، أبغى الليست الي جنبها
   * فقط وهي جات معها»).
   *
   * **وهي رايةُ `is_playlist` نفسُها بمعناها** (D-505): قوائمُك
   * الحقيقيّةُ تدخل «تابِع المشاهدة» برايةٍ ترفعها من صفحتها،
   * **وطابورُ «للمشاهدة» كان يدخل بلا استئذانٍ ولا مخرج** — **وهو
   * الوحيدُ في الصفّ بلا مفتاح.**
   *
   * ⚠️ **ومكانُها هنا لا في `user_lists`**: الطابورُ **محسوبٌ لا
   * مخزَّن** — تعريفُه «أفلامُك التي لا قائمةَ لها» — **فلو صار صفّاً
   * في جدول القوائم لأصبح كلُّ فيلمٍ فيه ذا قائمةٍ فأفرغ نفسَه في
   * اللحظة نفسِها.** **ورايةٌ في `home_prefs` تعطيه المفتاحَ بلا أن
   * تكسر تعريفَه**، **وبلا هجرة**: العمودُ `jsonb` قائمٌ منذ D-129.
   *
   * **والافتراضُ `true`** — **فمن لم يمسَّ شيئاً لا يفقد شيئاً**
   * (D-028: الغيابُ يعني السلوكَ القائم).
   */
  toWatch: boolean;
  /**
   * 🆕 **أولويّةُ المشاهدة داخل الصفَّين** (D-605، طلبُ أحمد: «أبغاها
   * أقدر أرتّب الأفلام نفسها نفس الي عامله في البروفايل — أشوف القائمة
   * كاملة في تو واتش بضغطة زر أو كنتنيو واتشينغ وأرتّب أولويّة
   * المشاهدة»): مفاتيحُ عناصر الصفِّ بترتيبه — **ما ذُكر يتقدّم
   * بترتيبه، وما لم يُذكر يبقى على ترتيبه المحسوب بعده** (فعنصرٌ جديدٌ
   * لا يختفي ولا يُبعثر ما رتّبتَه). **والفارغُ هو السلوكُ القائم**
   * (D-152). ⚠️ **وهنا لا في جدولٍ**: الصفّان محسوبان لا مخزَّنان
   * (حجّةُ `toWatch` أعلاه نفسُها) — فالترتيبُ تفضيلُ عرضٍ على
   * `home_prefs` القائم بلا هجرة.
   */
  continueOrder: string[];
  towatchOrder: string[];
  /** 🆕 وصفُّ «قوائمي» ثالثُها (D-615): معرّفاتُ القوائم بترتيبه */
  listsOrder: string[];
  /**
   * 🆕 **وترتيبُ بطاقة «للمشاهدة» نفسِها** (D-719، حكمُه: «إذا ضغطتها
   * أبغاها تنفتح، أحتاج أرتّب تسلسل الأفلام فيها»).
   *
   * ⚠️ **ومفتاحٌ رابعٌ لا `towatchOrder`** — **والفرقُ جوهريٌّ لا
   * تنظيميّ**: صفُّ «للمشاهدة» في الرئيسية **مسلسلاتٌ لم تُبدأ وأفلامٌ
   * لم تُكمَل**، والبطاقةُ **أفلامُك التي لا قائمةَ لها** — **مجموعتان
   * مختلفتان باسمٍ واحد.** **ولو تشاركا المفتاحَ لَقفزت أفلامُ البطاقة
   * كلُّها فوق مسلسلات الصفّ** (قاعدةُ `applyQueueOrder`: المذكورُ
   * يتقدّم) — **أثرٌ لم يطلبه أحد.**
   * 🔑 **والأثرُ المطلوبُ يُشترى بلا ذاك**: هذا الترتيبُ يُطبَّق على
   * **أفلام** صفِّ الرئيسية داخلَ قسمها، **فتتقدّم أولويّتُه بين
   * الأفلام ولا تُزيح مسلسلاً.**
   */
  towatchListOrder: string[];
  /**
   * 🆕 D-1489 — **الحقولُ التي رتّبها صاحبُها بيده** (بلاغُ أحمد ٢٠ أكتوبر: «إذا حطيت هذا الترتيب يعمل reset»).
   * كانت قاعدةُ D-1487 تقرأ «لم يرتّب» من القيمة وحدَها — فمن اختار بيده ترتيباً يصادف أنه افتراضيٌّ معروف
   * («للمشاهدة · القادم») **رجع إلى افتراضيّ خطّته بعد الحفظ مباشرة**. 🔑 **والعلامةُ يكتبها الخادمُ لا العميل**
   * (`markHomeCustom`): عند كلِّ حفظٍ يُعلَّم الحقلُ الذي خالف افتراضيَّ خطّة صاحبه، ويُرفع عمّن عاد إليه.
   * والصفُّ القديمُ بلا علامةٍ يبقى على قاعدة القيمة. **بلا هجرة**: داخل `home_prefs` القائم.
   */
  custom: HomeCustomField[];
  /**
   * 🆕 R266 — **زرُّ عرض «أكمل المشاهدة» في رأس القسم** (أحمد ٢٠ نوفمبر: «إذا الشخص أزال أكمل المشاهدة تروح معها،
   * ويقدر يلغيها إذا عنده أكمل المشاهدة»). الزرُّ لا يغيّر إلّا هذا القسم (D-1425: «مزدوج» = أكمل المشاهدة صفوفاً)،
   * فمكانُه رأسُه، ويغيب بغيابه بلا شرطٍ آخر؛ وهذه الرايةُ تُخفيه والقسمُ ظاهر. **مجّانيّةٌ** كوضع العرض نفسِه (D-1322).
   * **والافتراضُ `true`** (D-028: الغيابُ هو السلوكُ القائم) — **بلا هجرة**: داخل `home_prefs` القائم.
   */
  viewSwitch: boolean;
  /**
   * 🆕 T512 — **عرف صاحبُ الترتيب قسمَ السينما**: من رتّب أقسامَه قبل وصول القسم يُضاف له بعد «للمشاهدة» (أحمد «١ أ») —
   * **مرّةً واحدة**: أوّلُ حفظٍ من «التخصيص» يرفع هذه الراية، فمن أخفاه بعدها يبقى مخفيّاً ولا يعود بالقراءة التالية.
   * الافتراضُ `false` — **بلا هجرة**: داخل `home_prefs` القائم.
   */
  cinemaSeen: boolean;
}

export const HOME_CUSTOM_FIELDS = ["order", "statsPick"] as const satisfies readonly (keyof HomePrefs)[];
export type HomeCustomField = (typeof HOME_CUSTOM_FIELDS)[number];

/**
 * 🆕 **الافتراضُ صار الرئيسيةَ التي ضبطها أحمد بيده** (D-490، طلبُه ٢٠
 * أغسطس بلقطةٍ لرئيسيّته: «أي حساب جديد أبغى الهوم هذي إعداداته
 * الافتراضية») — **قِرئت من إعداداته الحيّة لا من الذاكرة**: ثلاثةُ
 * أقسامٍ ظاهرة (التقويم · تابِع المشاهدة · للمشاهدة) وثمانيةٌ مخفيّة،
 * وخانتان في بطاقة الأرقام.
 *
 * **والترتيبُ نفسُه حجّة**: التقويمُ أوّلاً يقول «ماذا اليوم»، ثم
 * «أين وقفت»، ثم «ماذا بعد» — **سؤالٌ يتلو سؤالاً، لا رفوفٌ مرصوفة.**
 *
 * ⚠️ **والمخفيّةُ لم تُحذف من `HOME_SECTIONS`** — تعود بضغطةٍ من
 * التخصيص، **والافتراضُ اقتراحٌ لا سقف** (D-152).
 *
 * ⚠️ **وثمنٌ يُقال**: مَن يتخطّى الترحيبَ بلا متابعةِ عملٍ واحد يفتح
 * رئيسيّةً شبهَ خالية — **لأن «الرائج» لم يعد في الافتراضي** وهو الذي
 * كان يملؤها له. **والترحيبُ يملأ المكتبةَ لمن أتمّه** (`/welcome`
 * يحوّل بمجرّد أوّل متابعة)، فالحالةُ حالةُ المتخطّي وحدَه.
 */
export const DEFAULT_HOME_PREFS: HomePrefs = {
  stats: true,
  followers: true,
  social: true,
  /* ⚠️ **و«الرائج» آخرَ الترتيب — لا في تصميمك بل في علاجِ ثمنه**
     (D-497): الثلاثةُ فوقه كلُّها تُرسم من مكتبتك، **ومكتبةُ الحساب
     الجديد فارغة** — فمن تخطّى الترحيبَ فتح رئيسيّةً بيضاء.
     🔑 **وهو لا يظهر لك أنت**: `showTrending` مشروطٌ بأن تكون «تابِع
     المشاهدة» فارغة — **فيملأ الفراغَ لمن لا شيءَ عنده ويختفي وحدَه
     عند أوّل حلقة**، ولا يزحم رئيسيّتك بسطرٍ واحد. */
  /* 🆕 T512 — «أصدقاؤك» قبل «الرائج» لغير المشترك (أحمد ٢٢ نوفمبر: «خل غير المشترك … اصدقائك» ثمّ «بعد اصدقاءك الرائج») */
  /* 🆕 T524 — «الآن في السينما» بعد «للمشاهدة» كترتيب المشترك (أحمد «١أ»): الترتيبان يتطابقان حتى «أصدقائك»، والرائجُ لغير المشترك آخرَها */
  /* 🆕 T543 — **غيرُ المشترك بافتراضيّ المشترك** (أحمد ٢٥ نوفمبر: «تخصيص الرئيسية للغير مشترك خليها مثل المشترك» · «١أ»: الشكلُ
     لا التعديل — الترتيبُ وخاناتُ الأرقام تبقى حقولاً تُباع في بلس، `PLUS_HOME_FIELDS`). والرائجُ خرج (انظر `HOME_SECTIONS`) */
  order: ["week", "continue", "towatch", "cinema", "friends"],
  /* 🆕 T543 — خاناتُ المشترك الثلاث للجميع (كانت «مسلسلات · أفلام» لغير المشترك، D-1487) */
  statsPick: ["shows", "movies", "time"],
  cards: "full",
  view: "visual",
  density: "comfortable",
  toWatch: true,
  continueOrder: [],
  towatchOrder: [],
  listsOrder: [],
  towatchListOrder: [],
  custom: [],
  viewSwitch: true,
  cinemaSeen: false,
};

/**
 * ====== 🆕 D-1487 — الافتراضيُّ يتبع الخطّة (جداولُ أحمد ٢٠ أكتوبر: «أ نفذ») ======
 *
 * **ترتيبان لا ترتيب**: غيرُ المشترك والجديد يرى `DEFAULT_HOME_PREFS`، والمشتركُ يرى ترتيبَ المشترك —
 * التقويم · أكمل المشاهدة · للمشاهدة · أعمالُ أصدقائك (والرائجُ مخفيّ)، وبطاقةٌ بأربع خانات.
 *
 * 🔑 **«من لم يرتّب» يتبع خطّتَه، ومن رتّب يبقى على ترتيبه** (قاعدةُ الجدول): مخزونٌ فارغٌ أو يساوي أحدَ
 * الافتراضيّات المعروفة يُقرأ «لم يرتّب». ⚠️ **والافتراضيُّ القديمُ معروفٌ لا مرتّب**: كلُّ حفظٍ من «التخصيص» —
 * ولو لزرِّ العرض المجّانيّ — كان يكتب الترتيبَ الافتراضيَّ كما هو، فلو عُدَّ «ترتيباً» لما وصل أحداً ترتيبُ المشترك.
 * ⚖️ **والاستبدالُ حين تُمرَّر الخطّةُ وحدَها** (`sanitizeHomePrefs(raw, plus)`): الخادمُ يمرّرها عند القراءة،
 * والعميلُ يُنقّي ما وصله بلا خطّة **فلا يُعيد ترتيبَ المشترك افتراضيَّ غيرِ المشترك**.
 */
/* 🆕 T543 — والافتراضيّان صارا واحداً: يبقى الاسمان لقارئيهما، والقيمةُ قيمةُ `DEFAULT_HOME_PREFS` */
export const PLUS_HOME_ORDER: HomeSection[] = [...DEFAULT_HOME_PREFS.order];
/* D-1491 — «أكملتها» خرجت من افتراضيّ المشترك (أحمد ٢٠ أكتوبر: «اكملتها خليه مخفي»): ثلاثُ خانات */
export const PLUS_STATS_PICK: HeaderStatKey[] = [...DEFAULT_HOME_PREFS.statsPick];
const KNOWN_HOME_ORDERS: readonly (readonly string[])[] = [
  DEFAULT_HOME_PREFS.order,
  PLUS_HOME_ORDER,
  /* افتراضيّاتٌ قديمة بعد سقوط «trending» منها بالتصفية (T543) — من لم يرتّب ينتقل إلى الجديد:
     ما قبل T512 (`week · continue · towatch · trending` / `… · friends`)، وما قبل T524 (`… · friends · trending`) */
  ["week", "continue", "towatch"],
  ["week", "continue", "towatch", "friends"],
];
const KNOWN_STATS_PICKS: readonly (readonly string[])[] = [
  DEFAULT_HOME_PREFS.statsPick,
  PLUS_STATS_PICK,
  ["shows", "movies"], // افتراضيُّ غير المشترك قبل T543 — ينتقل إلى الثلاث
  ["towatch", "upcoming"], // افتراضيُّ ما قبل D-1487
  ["shows", "movies", "completed", "time"], // افتراضيُّ المشترك في D-1487 — من لم يرتّب ينتقل إلى الثلاث (D-1491)
];
const sameList = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/**
 * 🆕 D-1488 — **هل رتّب صاحبُ الرئيسية أقسامَه بيده؟** — سؤالُ بطاقة «خصّص رئيسيتك» في آخر الرئيسية (أحمد ٢٠ أكتوبر:
 * «لمن لم يرتّب فقط، وتختفي بعد أول ترتيب»). القاعدةُ قاعدةُ `sanitizeHomePrefs` نفسُها: ترتيبٌ فارغٌ أو يساوي افتراضيّاً معروفاً.
 */
export function homeOrderUntouched(raw: unknown): boolean {
  const p = sanitizeStoredHomePrefs(raw);
  return !p.custom.includes("order") && KNOWN_HOME_ORDERS.some((k) => sameList(k, p.order));
}

/**
 * 🆕 D-1489 — **علامةُ «رتّبه بيده» يكتبها الخادمُ عند الحفظ**: الحقلُ الذي خالف افتراضيَّ خطّة صاحبه يُعلَّم،
 * والذي عاد إليه تُرفع علامتُه فيتبع خطّتَه من جديد (زرُّ «رجّع الافتراضي» يعمل كما يُقرأ). ⚠️ **والمُدخَلُ الفعّالُ
 * لخطّته** (`sanitizeHomePrefs(raw, plus)` أو ما عرضته الشاشةُ) — فقيمةٌ قديمةٌ مخزَّنةٌ لم يرها أحدٌ لا تُعلَّم.
 */
export function markHomeCustom(prefs: HomePrefs, plus: boolean): HomePrefs {
  const plan = defaultHomePrefs(plus);
  /* T512 — حفظُ المشترك يُعلن أنّه رأى قسمَ السينما في ترتيبه: إخفاؤه بعدها اختيارٌ لا يُنقض. **وحفظُ غير المشترك لا يُعلنه**
     — ترتيبُه لا يملكه (حقلٌ مدفوع، والسينما فيه افتراضاً منذ T524)، فإن اشترك يومَها أُدرجت له مرّةً كما تُدرج لكلِّ مشترك */
  return { ...prefs, cinemaSeen: prefs.cinemaSeen || plus, custom: HOME_CUSTOM_FIELDS.filter((f) => !sameList(prefs[f], plan[f])) };
}

/** افتراضيُّ خطّةٍ بعينها — زرُّ «رجّع الافتراضي» في شاشتي التخصيص */
export function defaultHomePrefs(plus: boolean): HomePrefs {
  return plus
    ? { ...DEFAULT_HOME_PREFS, order: [...PLUS_HOME_ORDER], statsPick: [...PLUS_STATS_PICK] }
    : { ...DEFAULT_HOME_PREFS, order: [...DEFAULT_HOME_PREFS.order], statsPick: [...DEFAULT_HOME_PREFS.statsPick] };
}

/**
 * تنقية ما جاء من قاعدة البيانات.
 *
 * العمود JSON حرّ، وقد كتبت فيه نسخة قديمة أو يدٌ عابثة ما لا نتوقّع.
 * فكل قيمة تُفحص: المفاتيح المنطقية تسقط إلى افتراضيّها إن لم تكن
 * منطقية، والترتيب يُقصر على الأقسام المعروفة بلا تكرار.
 */
export function sanitizeHomePrefs(raw: unknown, plus?: boolean): HomePrefs {
  const clean = sanitizeStoredHomePrefs(raw);
  if (plus === undefined) return clean;
  /* D-1487 — من لم يرتّب يتبع خطّتَه (انظر `defaultHomePrefs`) */
  const plan = defaultHomePrefs(plus);
  /* D-1489 — المعلَّمُ «رتّبه بيده» يُحترم كما هو ولو ساوى افتراضيّاً؛ وقاعدةُ القيمة للصفّ بلا علامة */
  const untouched = (f: HomeCustomField, known: readonly (readonly string[])[]) =>
    !clean.custom.includes(f) && known.some((k) => sameList(k, clean[f]));
  const order = untouched("order", KNOWN_HOME_ORDERS) ? plan.order : clean.order;
  return {
    ...clean,
    order: plus && !clean.cinemaSeen ? withCinema(order) : order,
    statsPick: untouched("statsPick", KNOWN_STATS_PICKS) ? plan.statsPick : clean.statsPick,
  };
}

/**
 * 🆕 OW-1 (المراقب ٨ ديسمبر) — **أقسامٌ لا تعرفها نسخُ التطبيق القديمة**: بناءُ 1.14.1 الأصليُّ (حزمتُه المضمَّنة لا تصلها
 * التحديثاتُ الهوائيّة، بصمةٌ أخرى) يقرأ `homeSectionMeta(t)[k].icon` لكلِّ قسمٍ في الترتيب — و«السينما» (T512) ليست في قاموسه،
 * فتنهار معاينةُ «التخصيص» فور فتحها. الخادمُ لا يعرف نسخةَ السائل إلّا بترويسة `x-loopz-home` (التطبيقُ الذي أخذ هذا التحديث
 * يرسلها)؛ فمن لا يرسلها يُعطى ترتيبَه بلا هذه الأقسام، وحين يحفظ تُعاد إلى مواضعها من المحفوظ — **فلا يُمحى قسمٌ لم يره صاحبُه**.
 */
/* 🆕 M-27 (المراقب ٣ ديسمبر · T958) — **قائمةُ ما تعرفه النسخُ القديمة لا قائمةُ ما تجهله**: كانت هنا «cinema» وحدَها، فقسمٌ
   يُضاف غداً كان سيُرسَل لبناء 1.14.1 فتنهار معاينتُه ثانيةً إن نُسي سطرُه. **المفاتيحُ قُرئت من تاريخ git لا من الذاكرة**: قاموسُ
   `homeSectionMeta` واحدٌ من ميلاد `/api/v1/me/customize` (٢٤ سبتمبر) حتى ما قبل T512 (R282، ٢٢ نوفمبر) — وفيه بُنيت 1.14.0
   (٦ نوفمبر) و1.14.1 (١٤ نوفمبر). و«trending» كان فيه أيضاً، ثمّ خرج من السجلّ (T543) فلا يُرسل لأحد. فما ليس هنا يُخبّأ عمّن
   لا يرسل `x-loopz-home` بلا سطرٍ جديد. ⚠️ والحزمُ التي ترسلها («١» و«٢») تعرف السجلَّ يومَها فقط: قسمٌ بعد اليوم يحتاج رقماً
   أعلى في التطبيق وقائمةً كهذه لمستواها */
export const LEGACY_HOME_KEYS: readonly HomeSection[] = [
  "continue",
  "week",
  "towatch",
  "friends",
  "upcoming",
  "recap",
  "shows",
  "movies",
  "ratings",
  "lists",
];

/** ما يُخبّأ عن نسخةٍ بلا ترويسة — مشتقٌّ من السجلّ لا مكتوبٌ باليد (اليومَ: «cinema») */
export const LEGACY_UNKNOWN_SECTIONS: readonly HomeSection[] = HOME_SECTIONS.filter((k) => !LEGACY_HOME_KEYS.includes(k));

/** الترتيبُ كما يُعطى لنسخةٍ لا تعرف `LEGACY_UNKNOWN_SECTIONS` */
export function hideLegacySections(order: readonly HomeSection[]): HomeSection[] {
  return order.filter((k) => LEGACY_HOME_KEYS.includes(k));
}

/**
 * ترتيبٌ أرسلته نسخةٌ قديمة: كلُّ قسمٍ خُبّئ عنها وكان في المحفوظ يعود بعد أقرب جارٍ سبقه في المحفوظ وبقي في الوارد
 * (أو أوّلاً إن لم يبقَ منها شيء) — فالترتيبُ النسبيُّ الذي رآه صاحبُه آخرَ مرّة لا يتغيّر.
 */
export function restoreLegacySections(incoming: readonly HomeSection[], stored: readonly HomeSection[]): HomeSection[] {
  let out = [...incoming];
  /* 🆕 M-27 — بترتيب المحفوظ لا بترتيب السجلّ: قسمان مخبّآن متجاوران يعود الثاني بعد الأوّل الذي أُعيد قبله، فلا ينقلبان */
  for (const k of stored) {
    if (LEGACY_HOME_KEYS.includes(k) || out.includes(k)) continue;
    const at = stored.indexOf(k);
    let prev = -1;
    for (let i = at - 1; i >= 0 && prev < 0; i--) prev = out.indexOf(stored[i]);
    out = [...out.slice(0, prev + 1), k, ...out.slice(prev + 1)];
  }
  return out;
}

/** 🆕 M-27 — الرئيسيّةُ كما تُعطى للسائل (GET وجوابُ الحفظ): النسخةُ بلا ترويسة لا ترى قسماً لا يعرفه قاموسُها */
export function homeForCaller(home: HomePrefs, legacy: boolean): HomePrefs {
  return legacy ? { ...home, order: hideLegacySections(home.order) } : home;
}

/**
 * 🆕 M-27 — **حفظُ نسخةٍ قديمة لا يمحو ما لم تره**: الواردُ مُنقّى، و`shown` المعروضُ لها (الفعّالُ لخطّته، كما في GET).
 * ما خُبّئ عنها يعود إلى موضعه من المعروض؛ ورايةُ «رأى السينما» لا يعرفها جسمُها فتبقى المعروضة إلّا إن أرسلها صراحةً.
 * ⚠️ `markHomeCustom` في `updateProfile` يرفع الرايةَ لكلِّ حفظِ مشترك — **وهذا آمنٌ هنا لأنّ السينما صارت في الترتيب المحفوظ
 * نفسِه**: الرايةُ تمنع إضافتَها تلقائيّاً فقط، ولا تُخفي قسماً مكتوباً. والعميلُ الحديث يمرّ كما أرسل.
 */
export function mergeHomeSave(incoming: HomePrefs, shown: HomePrefs, legacy: boolean, sentSeen: boolean): HomePrefs {
  if (!legacy) return incoming;
  return { ...incoming, order: restoreLegacySections(incoming.order, shown.order), cinemaSeen: sentSeen ? incoming.cinemaSeen : shown.cinemaSeen };
}

/** T512 — ترتيبٌ رتّبه صاحبُه قبل القسم: السينما بعد «للمشاهدة» (أو آخرَ الظاهر إن أخفى «للمشاهدة») */
function withCinema(order: HomeSection[]): HomeSection[] {
  if (order.includes("cinema")) return order;
  const at = order.indexOf("towatch");
  return at < 0 ? [...order, "cinema"] : [...order.slice(0, at + 1), "cinema", ...order.slice(at + 1)];
}

function sanitizeStoredHomePrefs(raw: unknown): HomePrefs {
  const d = DEFAULT_HOME_PREFS;
  if (!raw || typeof raw !== "object") return d;
  const o = raw as Record<string, unknown>;

  const bool = (k: keyof HomePrefs) => (typeof o[k] === "boolean" ? (o[k] as boolean) : d[k]);

  let order: HomeSection[] = d.order;
  if (Array.isArray(o.order)) {
    const seen = new Set<string>();
    const clean = o.order.filter(
      (s): s is HomeSection =>
        typeof s === "string" &&
        (HOME_SECTIONS as readonly string[]).includes(s) &&
        !seen.has(s) &&
        !!seen.add(s),
    );
    if (clean.length) order = clean;
  }

  // خانات البطاقة: المفاتيح المعروفة فقط، بلا تكرار، وبين ٢ و٤
  let statsPick: HeaderStatKey[] = d.statsPick;
  if (Array.isArray(o.statsPick)) {
    const seen = new Set<string>();
    const clean = o.statsPick.filter(
      (s): s is HeaderStatKey =>
        typeof s === "string" &&
        (HEADER_STATS as readonly string[]).includes(s) &&
        !seen.has(s) &&
        !!seen.add(s),
    );
    if (clean.length >= STATS_PICK_MIN) statsPick = clean.slice(0, STATS_PICK_MAX);
  }

  /* مفاتيحُ أولويّة الصفَّين (D-605): نصوصٌ قصيرةٌ بلا تكرار وبسقفٍ —
     العمودُ JSON حرٌّ والمفتاحُ الغريبُ لا يُطابق شيئاً فيسقط أثرُه */
  const keyList = (
    k: "continueOrder" | "towatchOrder" | "listsOrder" | "towatchListOrder",
  ): string[] => {
    if (!Array.isArray(o[k])) return d[k];
    const seen = new Set<string>();
    return (o[k] as unknown[])
      .filter(
        (s): s is string =>
          typeof s === "string" && s.length > 0 && s.length <= 80 && !seen.has(s) && !!seen.add(s),
      )
      .slice(0, 500);
  };

  return {
    stats: bool("stats") as boolean,
    followers: bool("followers") as boolean,
    social: bool("social") as boolean,
    order,
    statsPick,
    /* 🆕 D-1630 — **«عدد البطاقات في كل قسم» خرج من التخصيص** (أحمد ٦ نوفمبر: «احذفها من الإعدادات» · «الكل للجميع»):
       الاختيارُ القديمُ يُقرأ «الكل» — خيارٌ لا يُرى ولا يُغيَّر لا يبقى حاكماً على أحد. الحقلُ باقٍ في الشكل لعملاءٍ أقدم */
    cards: sanitizeCardCount("full"),
    view: typeof o.view === "string" ? sanitizeHomeView(o.view) : d.view,
    density: sanitizeDensity(o.density),
    toWatch: bool("toWatch") as boolean,
    continueOrder: keyList("continueOrder"),
    towatchOrder: keyList("towatchOrder"),
    listsOrder: keyList("listsOrder"),
    towatchListOrder: keyList("towatchListOrder"),
    custom: Array.isArray(o.custom)
      ? HOME_CUSTOM_FIELDS.filter((f) => (o.custom as unknown[]).includes(f))
      : [],
    viewSwitch: bool("viewSwitch") as boolean,
    cinemaSeen: bool("cinemaSeen") as boolean,
  };
}

/**
 * 🆕 **مفتاحُ بطاقة «للمشاهدة» في ترتيب صفِّ القوائم** (D-866) —
 * **طابورٌ لا صفَّ له في `user_lists`** (D-559) **فمفتاحُه اسمُه**،
 * ولا يصطدم بمعرّف قائمةٍ (UUID). **ويُكتب هنا لا في الصفحة**:
 * الكاتبُ والقارئُ يقرآنه من موضعٍ واحد (D-145).
 */
export const TW_LIST_KEY = "tw-queue";

/**
 * 🆕 **تطبيقُ أولويّة المشاهدة على صفٍّ محسوب** (D-605) — **قاعدةٌ
 * واحدةٌ لقارئَيها** (الرسمُ وورقةُ الترتيب، D-145): ما ذُكر في
 * الترتيب المحفوظ يتقدّم بترتيبه، **وما لم يُذكر يلحق به على ترتيبه
 * المحسوب** — فعنصرٌ دخل الصفَّ بعد الحفظ لا يختفي ولا يُبعثر ما
 * رتّبه صاحبُه.
 */
export function applyQueueOrder<T>(
  rows: T[],
  keyOf: (r: T) => string,
  order: string[],
): T[] {
  if (order.length === 0) return rows;
  const pos = new Map(order.map((k, i) => [k, i]));
  const ranked: T[] = [];
  const rest: T[] = [];
  for (const r of rows) (pos.has(keyOf(r)) ? ranked : rest).push(r);
  ranked.sort((a, b) => pos.get(keyOf(a))! - pos.get(keyOf(b))!);
  return [...ranked, ...rest];
}

/**
 * 🆕 **ما بقي في «للمشاهدة» — والمشاهَدُ يسقط** (D-848، حكمُ أحمد:
 * «أيّ فلم تمّت مشاهدته يسقط من قائمة تو واتش»).
 *
 * 🔑 **والقائمةُ تصير اسمَها**: **طابورُ «للمشاهدة» كان يعني «أفلامُك
 * التي لا قائمةَ لها»** (D-559) — **وذلك تعريفُ مصدرٍ لا تعريفُ
 * قائمة** — **فكان يعرض فيلماً شاهدتَه تحت عنوانٍ يقول «للمشاهدة».**
 * **وقائمةٌ تخالف اسمَها عطلٌ لا تنويع** (D-217).
 *
 * ⚠️ **والمشاهَدُ يسقط من العرض لا من الحساب**: **بطاقةُ «تابِع
 * المشاهدة» تبقى تقول ٣١/٤٢ · ٧٤٪** (حكمُه حين عُرض عليه الخياران) —
 * **فالقائمةُ تقول ما بقي، والبطاقةُ تقول كم قطعتَ** — **ولذلك
 * تُنادى هذه على الطابور الكامل ولا تحلّ محلَّه.**
 *
 * ⚠️ ~~**وقارئان لا ثالث**~~ — **ثلاثة** (D-942): صفحةُ `/lists` كانت
 * القارئَ الثالثَ المنسيَّ، وظهر فيها المشاهَدُ حتى بلّغ أحمد.
 * (الرئيسيّة والمكتبة و`/lists`): **مداخلُها مختلفة**
 * (`movieFollows` هناك و`follows` هنا) **والذي وُحّد هو الحكمُ لا
 * الجلب** — **وحكمٌ يُكتب مرّتين يفترق مرّةً، فتقول صفحةٌ ما لا تقوله
 * أختُها عن القائمة نفسِها.**
 */
export function unwatchedOf<T extends { tmdb_id: number }>(
  queue: readonly T[],
  watchedIds: ReadonlySet<number>,
): T[] {
  return queue.filter((f) => !watchedIds.has(f.tmdb_id));
}
