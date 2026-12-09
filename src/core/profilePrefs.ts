// تفضيلات البروفايل — ماذا يرى زائرُ صفحتك وبأي ترتيب (D-129)

import { sanitizeCardCount, type CardCount } from "./cardCount.ts";
import { isThemeId, normalizeThemeId } from "./themes.ts";
import { sanitizePosterFx, type PosterFx } from "./posterFx.ts";
import { sanitizeDensity, type Density } from "./density.ts";
import type { Dict } from "./i18n";
import type { IconName } from "./iconNames";

/**
 * **توأم `homePrefs` عمداً، لا نسخةٌ منه.**
 *
 * السجلّان منفصلان لأن الأقسام مختلفة، لكن **المحرّك واحد**: نفس
 * `SectionOrderList` يرسم الاثنين، ونفس `updateProfile` يحفظهما. ثاني
 * مصنعٍ لنفس الشيء خلل (قاعدة `06`) — وثاني **قائمة أسماء** ليس مصنعاً.
 *
 * والفرق الجوهري عن الرئيسية: هذه التفضيلات **يقرؤها الزائر**، فما تخفيه
 * هنا يختفي عنه. لكنها إخراجٌ لا خصوصية: القفل الحقيقي في SQL
 * (`can_view_profile`)، وترتيبُك لا يفتح ما أغلقه ولا يغلق ما فتحه.
 */

/** أقسام البروفايل القابلة للترتيب والإخفاء */
/* 🆕 D-1487 — ترتيبُ السجلّ ترتيبُ المخفيّ في ورقة الأقسام: التقييماتُ ثمّ الفنّانون ثمّ القوائم (جدولُ أحمد ٢٠ أكتوبر) */
export const PROFILE_SECTIONS = [
  /* 🆕 T892 — «النشاط» أوّلَ «نظرة عامة» (أحمد ٩ ديسمبر: «انشطتك: تظهر فيها آخر عمل شاهده حتى الحلقة او قيّمه او كتب كومنت»).
     صفُّ ملصقاتٍ من سجلّ النشاط نفسِه (`overview.activity` في العقد) لا تبويبُ النشاط — ذاك سجلٌّ كاملٌ يبقى مخفيّاً يضيفه من يريد */
  "activity",
  "shows",
  "movies",
  "anime",
  "ratings",
  /* «فنّانوك»: نفس شبكة تبويب المكتبة الرابع (D-128) — تُبنى مرة وتظهر
     مرتين. خارج الافتراضي لأنها تكلّف نداءات TMDB لعدّ الأعمال */
  "artists",
  /* 🗑️ ⚖️ **و«مفضّلاتي» غادرت سجلَّ الأقسام** (D-658، حكمُ أحمد:
     «هنا يكون فيه أوفر فيو وفيفورت»): **صارت تبويباً قائماً بذاته لا
     قسماً داخل تبويب** — **ومفتاحان لشيءٍ واحدٍ يجعلان تبويباً يُطفأ
     من مكانين** (القاعدة ٣/D-374).
     ⚠️ **والمفاتيحُ المحفوظةُ لها تُهمَل بصمت** (`sanitizeProfilePrefs`
     تُصفّي بالسجلّ) — **ولا هجرةَ ولا حرفَ يُكتب.** */
  /* 🆕 **«أنمي» قسمٌ ثالثٌ تحت الأفلام** (D-941، طلبُ أحمد: «في overview أضف
     anime تحت movies»). **والأنمي علَمٌ على المتابعة لا نوعُ وسيط** (D-182):
     مسلسلٌ موسومٌ أنمي يخرج من «مسلسلات» إلى هنا **فلا يظهر عملٌ في صفَّين**
     (قسمةُ المفضّلة نفسُها). ⚠️ **ومن رتّب أقسامَه قبل اليوم** أُدرج المفتاحُ
     في مخزونه بعد «أفلام» بتحديثٍ واحد على القاعدة (لا هجرة) — **لأن غيابَه
     عن `order` يُقرأ إخفاءً** (D-152)، ولا يُميَّز مخفيٌّ بيدٍ من غائبٍ لقِدَم. */
  "lists",
] as const;
export type ProfileSection = (typeof PROFILE_SECTIONS)[number];

/**
 * أيقونةُ كل قسمٍ واسمُه — **سجلٌّ واحد لقارئَين** (D-152).
 *
 * كانت هذه الخريطة مكتوبةً في `ProfileCustomize` وحدها، ثم احتاجتها
 * صفحةُ البروفايل لترسم صفوف «مخفي عن الزائر». ونسخُها كان سيعني
 * قسماً يظهر في شاشة التخصيص باسمٍ وفي الصفحة باسمٍ آخر عند أوّل
 * تعديل — وهو بالضبط ما تحذّر منه قاعدة D-145.
 *
 * وهي **دالّةٌ تأخذ القاموس** لا ثابتٌ: الأسماء تتبع لغة الواجهة.
 */
/**
 * 🔴 🆕 **حقولُ تنسيق الملفّ التي يبيعها لوحُ البلس** (D-791) — نظيرُ
 * `PLUS_HOME_FIELDS` حرفاً، وحجّتُها حجّتُه.
 *
 * ⚖️ **وحقلٌ خارجها عمداً**: **`sectionOrder`** ترتيبُ عناصرَ داخل
 * قسمٍ (D-581) **لا ترتيبُ الأقسام نفسِها** — **وبينهما فرقُ من يرتّب
 * أثاثَ بيته ومن يشتري غرفةً جديدة.**
 * 🗑️ **و`title` كان ثانيَهما وقد حُذف** (D-807).
 */
/* 🆕 T540 — **حجمُ الملصق وعددُ البطاقات خرجا** (أحمد ٢٤ نوفمبر «٢ ب»: «شكل البطاقة» مجّانيّ) — الحقلان نفسُهما في الرئيسيّة
   والملفّ، فلا يكون الملصقُ مجّانيّاً في لوحٍ ومدفوعاً في جاره. وأرقامُ الملفّ وتبويباتُه وأقسامُه باقيةٌ في بلس. */
/* 🆕 T892 — **ترتيبُ الأقسام والتبويبات وإخفاؤها خرجت من بلس** (أحمد ٩ ديسمبر: «مجاني للجميع»): الملفُّ صار تبويباتٍ يختارها
   صاحبُها (من ٢ إلى ٥) وأقساماً داخل كلِّ نوع — وتخصيصٌ يُعرض في التنبيه لكلِّ عضوٍ لا يُقفل خلف اشتراك */
export const PLUS_PROFILE_FIELDS = [
  "stats",
  "statsPick",
  "visits",
  "visitsWho",
  "savedLists",
] as const satisfies readonly (keyof ProfilePrefs)[];

/** 🆕 D-1322 — نظيرُ `touchesPaidHomePrefs`: هل مسّ الوارِدُ حقلاً يبيعه بلس؟ */
export function touchesPaidProfilePrefs(stored: ProfilePrefs, incoming: ProfilePrefs): boolean {
  return PLUS_PROFILE_FIELDS.some((k) => JSON.stringify(stored[k]) !== JSON.stringify(incoming[k]));
}

/** **يردّ حقولَ البلس إلى المحفوظ ويقبل ما سواها** — بلا رفضِ النداء */
export function keepPaidProfilePrefs(
  stored: ProfilePrefs,
  incoming: ProfilePrefs,
): ProfilePrefs {
  const out: ProfilePrefs = { ...incoming };
  const carry = <K extends keyof ProfilePrefs>(key: K) => {
    out[key] = stored[key];
  };
  for (const key of PLUS_PROFILE_FIELDS) carry(key);
  return out;
}

export function profileSectionMeta(t: Dict): Record<ProfileSection, { icon: IconName; label: string }> {
  return {
    shows: { icon: "tv", label: t.shortShows },
    movies: { icon: "film", label: t.shortMovies },
    /* التسميةُ والرمزُ تسميةُ تبويب المكتبة نفسِه (`LibraryGrid`) — لا كلمةٌ ثانية */
    anime: { icon: "torii", label: t.discoverTabAnime },
    artists: { icon: "people", label: t.shortArtists },
    lists: { icon: "list", label: t.profileListsRail },
    ratings: { icon: "star", label: t.ratingsListTitle },
    /* 🆕 T892 — الاسمُ والرمزُ اسمُ تبويب «النشاط» نفسِه (`profileTabMeta`) — لا كلمةٌ ثانية */
    activity: { icon: "clock", label: t.communityTabMine },
  };
}

/**
 * 🆕 **من يرى عدّاد الزيارات** (D-465، تصميمُ أحمد: قائمةٌ بجانب مفتاح
 * «الزيارات»).
 *
 * **وقد رُفض هذا سابقاً بحجّةٍ صحيحةٍ في حينها** (D-061): «مفتاحُ
 * الزيارات يُخفي الرقمَ عن الجميع وهو الخصوصيةُ نفسُها» — **والجوابُ
 * كان: قل «أريد أن أختار من يراه» فيصير خياراً ثلاثيّاً.** **وقد قالها،
 * فصار.**
 *
 * ⚠️ **والمفتاحُ يبقى فوق القائمة لا بدلاً منها**: الإطفاءُ يُخفي عنك
 * أنت أيضاً — **وهو حالةٌ رابعةٌ لا تُعبَّر عنها بالجمهور.**
 */
/** 🆕 D-1630 — خاناتُ بطاقة أرقام الملفّ — ما تحسبه الصفحةُ اليوم وحدَه (`counts`) وبابُ الإحصائيات */
export const PROFILE_STATS = ["shows", "movies", "anime", "stats"] as const;
export type ProfileStatKey = (typeof PROFILE_STATS)[number];

export const VISIT_AUDIENCES = ["everyone", "followers", "me"] as const;
export type VisitAudience = (typeof VISIT_AUDIENCES)[number];

export interface ProfilePrefs {
  /** صفّ الأرقام الأربعة فوق المستوى */
  stats: boolean;
  /**
   * 🆕 **بابُ «الإحصائيات» في آخر بطاقة الأرقام** (D-1130، أحمد: «ستات عاليمين عطني إمكانية
   * إضافتها أو حذفها»). ظاهرٌ افتراضاً — ما تفعله الصفحةُ اليوم (D-152). ويُطبَّق لكلِّ زائر.
   */
  statsLink: boolean;
  /**
   * 🆕 D-1630 — **أيُّ الأرقام في بطاقة الملفّ وبأيّ ترتيب** (أحمد ٦ نوفمبر: «نفس شبكة الاختيار» — «٣ب»): مسلسلات · أفلام ·
   * أنمي · بابُ «الإحصائيات»، من واحدٍ إلى أربعة. **`stats` و`statsLink` يبقيان كما هما ويُكتبان معه** (`stats` = في الشبكة
   * شيء، `statsLink` = «الإحصائيات» فيها) — فالويبُ والنسخُ الأقدم تقرأ ما كانت تقرأ. الغائبُ يُبنى من الرايتين القديمتين.
   */
  statsPick: ProfileStatKey[];
  /** شريط المستوى */
  /** شارة عدد الزيارات على الغلاف */
  visits: boolean;
  /** ومن يراها — **يُطبَّق في صفحة الملفّ لا هنا** (D-465) */
  visitsWho: VisitAudience;
  /**
   * 🆕 **هل يرى زائرُك قسمَ «القوائم المحفوظة»؟** (D-594، حكمُ أحمد
   * بلقطةٍ على القسم: «حتى هذي حطّ لها on off»).
   *
   * **رايةٌ هنا لا صفٌّ ولا عمود** — نفسُ حجّة `home_prefs.toWatch`
   * (D-559): إخراجُ صفحةٍ يقرؤه الزائر، وهو نصُّ رأسِ هذا الملفّ.
   * **وليست عضواً في `order`**: ذاك يرتّب أقسامَ النظرة العامّة،
   * وهذا قسمٌ داخل تبويب «قوائم» — **مفتاحُه على القسم نفسِه**
   * (نموذجُ D-559: البطاقةُ سطحُ التحكّم). **والإطفاءُ يُخفيه عن
   * الزائر ويُبقيه لصاحبه برقاقة «متوقّفة»** — وإلّا لم يجد بابَ
   * العودة.
   */
  savedLists: boolean;
  /** ترتيب الأقسام، والغائب عن القائمة مخفيّ */
  order: ProfileSection[];
  /** عرضُ الملصق — مضغوط/مريح/كبير (D-441) */
  density: Density;
  /** سقفُ بطاقات الصفّ — يقصّ ولا يمدّ (D-152) */
  cards: CardCount;
  /**
   * 🆕 **لقبٌ قصيرٌ تحت الصورة** (D-561، تصميمُ أحمد: «Story lover»).
   *
   * **ولماذا هنا لا عموداً في `profiles`:** هذا السجلُّ **هو ما يراه
   * زائرُك** بنصِّ رأسِ هذا الملفّ، **واللقبُ سطرٌ لا يُكتب إلا ليُقرأ
   * من الخارج** — **وعمودٌ جديد يعني هجرةً وإعادةَ بناءِ `public_profiles`
   * لأجل أربعةٍ وعشرين حرفاً** (نفسُ حجّة `home_prefs.toWatch` في D-559).
   *
   * ⚠️ **والفراغُ ليس غياباً بل ارتدادٌ إلى اسم المستوى** — تُقرَّر في
   * الصفحة لا هنا، **فالسجلُّ يحفظ ما كُتب لا ما يُعرض.**
   */
  /**
   * 🆕 **ترتيبٌ يدويٌّ لصفوف الأقسام** (D-581، طلبُ أحمد بلقطةٍ على
   * مقبض «Shows»: «هذي العلامة حطّها في كل شي في المفضّلة — وكل شي
   * أقدر أرتّبه»).
   *
   * **مفاتيحُ صفوفٍ لكلِّ قسمٍ قابلٍ للترتيب** — `tv-123` · `movie-456`
   * · `p-789` (فنّان) · `l-<uuid>` (قائمة). **والغائبُ عن القائمة يُذيَّل
   * بترتيبه الطبيعيّ** فلا يختفي عملٌ أُضيف بعد الترتيب.
   *
   * **ولماذا هنا لا عموداً في جداول المصدر**: `follows` و`user_artists`
   * ترتيبُهما ترتيبُ الإضافة بمعناه (D-350)، **وهذا ترتيبُ عرضٍ في
   * صفحتك أنت** — إخراجٌ يقرؤه الزائر، وهو نصُّ رأسِ هذا الملفّ.
   * **وقسمُ «الأعلى تقييماً» ليس هنا عمداً**: ترتيبُه هو تقييمُك،
   * **وصفٌّ عنوانُه «الأعلى تقييماً» ورُتِّب يدويّاً يكذب** (D-217) —
   * من أراد رفعَ عملٍ فيه يرفع تقييمَه.
   */
  sectionOrder: Partial<Record<SortableSection, string[]>>;
  /**
   * 🆕 **تبويباتٌ مخفيّةٌ عن الزائر** (D-617): الغائبُ عن هذه القائمة
   * ظاهرٌ — **فالمخزونُ القديمُ بلا المفتاح لا يتبدّل له شيء** (D-152).
   * وصاحبُ الصفحة يرى تبويباتِه كلَّها دائماً — الإخفاءُ إخراجٌ للزائر
   * لا قفلٌ (نصُّ رأسِ هذا الملفّ).
   */
  hiddenTabs: HideableProfileTab[];
  /**
   * 🆕 **ترتيبُ التبويبات نفسِها** (D-940، طلبُ أحمد بلقطتين: «ترتيب
   * البروفايل اللي يظهر لأوّل مرّة: overview · activity · reviews …
   * وأضِف إمكانيّةَ تعديل الترتيب للمستخدم»).
   *
   * **ترتيبٌ كامل لا ترتيبُ الظاهر وحدَه**: المخفيُّ يحتفظ بموضعه فمن
   * أطفأ تبويباً ثمّ أعاده وجده حيث تركه (نظيرُ `order` للأقسام). **والغائبُ
   * عن المخزون يُذيَّل بترتيب السجلّ الافتراضيّ** — فمخزونٌ كُتب قبل هذا
   * الحقل لا يفقد تبويباً (D-152).
   */
  tabOrder: HideableProfileTab[];
  /**
   * 🆕 D-1489 — **ما رتّبه صاحبُ الملفّ بيده** — نظيرُ `HomePrefs.custom` بحجّته (يكتبه الخادمُ في
   * `markProfileCustom`): «order» أقسامُ النظرة العامّة، و«tabs» التبويباتُ (ترتيباً أو إخفاءً).
   */
  custom: ProfileCustomField[];
  /**
   * 🆕 T892 — **أقسامُ تبويبات الأنواع وترتيبُها** (أحمد ٩ ديسمبر: «قسم مسلسلاتك او افلامك او انميك: المفضلة · اخر ما شاهد ·
   * اعلى تصنيف · ثاني اعلى تصنيف · اعلى التقييمات · بقية الأعمال»). الغائبُ عن قائمة نوعٍ مخفيٌّ، والنوعُ الغائبُ كلُّه على الافتراضيّ.
   * **والأقسامُ واحدةٌ للأنواع الثلاثة** والمحتوى وحدَه يختلف — فسجلٌّ واحدٌ يرسمها (`KIND_SECTIONS`).
   */
  kindSections: Partial<Record<ProfileKind, KindSection[]>>;
  /**
   * 🆕 T892 — **قوائمُه المنسوخة من غيره تظهر في «القوائم»** (أحمد ٩ ديسمبر: «بشمل ويقدر يطفيها»). ظاهرةٌ افتراضاً — ما يفعله
   * الملفُّ اليوم؛ والإطفاءُ يُسقط ما له `copied_from` من صفّ القوائم وتبويبها عن الزائر وعنه.
   */
  copiedLists: boolean;
  /**
   * 🆕 T690 — **ثيمُ صاحب الملفّ كما يراه زائرُه** (أحمد ٢ ديسمبر «٣أ حتى ثيم الحساب يراه من يزور حسابه»). نسخةٌ من
   * `profiles.theme` يكتبها `updateProfile` معه — لأنّ `public_profiles` (ما يقرؤه الزائر) لا يحمل `theme`، وهذا العمودُ فيه.
   * الغيابُ = ملفٌّ بثيم قارئه كما كان.
   */
  theme?: string;
  /** 🆕 T690 — فلاترُ الملصقات لكلّ نوع (`core/posterFx`) — الغيابُ = بلا فلتر */
  posterFx?: PosterFx;
}

export const PROFILE_CUSTOM_FIELDS = ["order", "tabs"] as const;
export type ProfileCustomField = (typeof PROFILE_CUSTOM_FIELDS)[number];

/** الأقسامُ التي تقبل ترتيباً يدويّاً — والمفضّلةُ لها بابُها القائم (D-567) */
export const SORTABLE_SECTIONS = ["shows", "movies", "anime", "artists", "lists"] as const;
export type SortableSection = (typeof SORTABLE_SECTIONS)[number];

/** 🆕 T892 — تبويباتُ الأنواع الثلاثة — كلُّ تبويبٍ أعمالُ نوعه وحدَه (والأنمي علَمٌ على المسلسل: D-182) */
export const PROFILE_KINDS = ["series", "movies", "anime"] as const;
export type ProfileKind = (typeof PROFILE_KINDS)[number];
/** 🆕 T892 — أقسامُ تبويب النوع بترتيبها الافتراضيّ (تصميمُ أحمد ٩ ديسمبر) */
/* ⚖️ T893 — «أعلى التقييمات» خرج من تبويبات الأنواع (أحمد ٩ ديسمبر: «الأعلى تقيماً احذفها» · «٢أ»: يبقى في «نظرة عامة»). المحفوظُ منه
   عند من رتّب يسقط في التنقية (`sanitizeKindSections` تقبل المعروفَ وحدَه) */
export const KIND_SECTIONS = ["favorites", "recent", "genre1", "genre2", "rest"] as const;
export type KindSection = (typeof KIND_SECTIONS)[number];

/** أقسامُ نوعٍ بترتيب صاحبها — الغائبُ عن الخريطة على الافتراضيّ كاملاً */
export function kindSectionsOf(prefs: Pick<ProfilePrefs, "kindSections">, kind: ProfileKind): KindSection[] {
  return prefs.kindSections[kind] ?? [...KIND_SECTIONS];
}

/**
 * 🆕 **التبويباتُ القابلةُ للإخفاء عن الزائر** (D-617، حكمُ أحمد بلقطةِ
 * شاشة التخصيص: «حدّث هذي — التخصيص الحالي لا يناسب شكل البروفايل
 * الحالي، بحيث أقدر أخفي تبويب أو أخفي قسم داخل تبويب»).
 *
 * ⚖️ 🆕 **و«نظرة عامة» دخلت القائمة، و«المفضّلة» حلّت محلَّها باباً**
 * (D-658، حكمُ أحمد: «هنا يكون فيه أوفر فيو وفيفورت — وأوفر فيو يكون
 * مقفل والي يبغاه يفعّله»).
 *
 * ⚖️ 🆕 **و«المفضّلة» دخلت السجلَّ وصارت تُطفأ كغيرها** (D-667، حكمُ
 * أحمد بلقطةٍ على صفّها: «هذا خلّه مثل الباقي تقدر تطفيه وتشغّله»).
 *
 * 🔴 **وهذا نقضٌ صريحٌ لحكمه هو في D-658** («لا تُطفأ — هي الباب»)
 * **ولحجّةِ D-617 كلِّها** («صفُّ تبويباتٍ بلا أوّلٍ يقف عليه الزائرُ
 * صفحةٌ بلا باب») — **وهي الحجّةُ التي صمدت تسعةَ قراراتٍ ثمّ سقطت
 * بكلمةِ صاحبها.** **يُسجَّل ولا يُخبَّأ.**
 *
 * 🔑 **والذي حلّ محلَّها**: **البابُ لم يعد اسماً بل ترتيباً** —
 * **الصفحةُ تفتح على أوّلِ تبويبٍ ظاهر** أيّاً كان (`page.tsx`)،
 * **فلا يبقى وجوبُ اسمٍ بعينه.**
 *
 * ⚠️ **وحالةُ «كلُّها مطفأة» صارت ممكنةً لأوّل مرّة** — **ولها نصُّها
 * الصريح** (`profileNoTabs`) لا صفحةٌ مبتورةٌ تُقرأ عطلاً: **صاحبُها
 * يرى تبويباتِه كلَّها دائماً، والزائرُ يُقال له «لا شيء ظاهرٌ هنا».**
 */
/* 🆕 T892 — **ثلاثةُ تبويباتٍ للأنواع وترتيبٌ جديد** (أحمد ٩ ديسمبر: «خلها اوفر فيو ثم مسلسلاتك ثم افلامك ثم ريفيو، الباقي مخفي يقدر
   يضيفه ومنها انمي»). ترتيبُ السجلّ هو الترتيبُ الافتراضيّ: الأربعةُ الظاهرةُ أوّلاً ثمّ المخفيّة */
export const HIDEABLE_PROFILE_TABS = [
  "overview",
  "series",
  "movies",
  "reviews",
  "anime",
  "favorites",
  "lists",
  "activity",
] as const;
export type HideableProfileTab = (typeof HIDEABLE_PROFILE_TABS)[number];

/** 🆕 T892 — معرّفُ تنبيه «صفحتك صارت أقساماً» في `ui_state.hints` — يُقرأ مرّةً في أيّ جهاز فلا يعود في غيره */
export const PROFILE_NUDGE_HINT = "profile-tabs-t892";
/** 🆕 T892 — والنقطةُ الذهبيّةُ على القلم: تبقى حتى يُفتح وجهُ «التخصيص» نفسُه — إغلاقُ البطاقة («لاحقاً») لا يطفئها */
export const PROFILE_NUDGE_DOT_HINT = "profile-tabs-t892-dot";

/** 🆕 T892 — حدودُ الظاهر (أحمد: «الحد الاقصى يقدر يحط 5 · الاقل 2») — تُطبَّق عند الحفظ، والمحفوظُ قبلها يُقرأ كما هو */
export const PROFILE_TABS_MIN = 2;
export const PROFILE_TABS_MAX = 5;
/** 🆕 T892 — تبويباتٌ وُلدت في T892: من حفظ ترتيبَه قبلها لم يرها فلا تظهر له حتى يختارها (أحمد: «اي شخص مضبطها بنفسه خلها مثل ما هي») */
const TABS_SINCE_T892: readonly HideableProfileTab[] = ["series", "movies", "anime"];

/**
 * 🆕 T892 — **ظاهرٌ بين اثنين وخمسة** عند الحفظ: الزائدُ من الذيل يُخفى، والناقصُ يُكمَّل بأوّل المخفيّات بترتيبها.
 * للحفظ وحدَه — القراءةُ تعرض ما حُفظ (من أطفأ كلَّها قبل اليوم يبقى كما اختار حتى يحفظ من جديد).
 */
export function clampProfileTabs(prefs: ProfilePrefs): ProfilePrefs {
  const order = orderedProfileTabs(prefs);
  const shown = order.filter((k) => !prefs.hiddenTabs.includes(k));
  let keep = shown.slice(0, PROFILE_TABS_MAX);
  for (const k of order) {
    if (keep.length >= PROFILE_TABS_MIN) break;
    if (!keep.includes(k)) keep = [...keep, k];
  }
  const hidden = order.filter((k) => !keep.includes(k));
  return { ...prefs, hiddenTabs: hidden };
}

/**
 * تطبيقُ الترتيب المحفوظ على صفوف قسم: **المحفوظُ أوّلاً بترتيبه، وما
 * ليس فيه يُذيَّل بترتيبه الطبيعيّ** — فعملٌ أُضيف بعد آخرِ ترتيبٍ يظهر
 * آخرَ الصفّ لا يختفي، **ومفتاحٌ محفوظٌ لعملٍ أُزيل يُهمَل بصمت.**
 */
export function applySectionOrder<T>(
  rows: T[],
  saved: string[] | undefined,
  keyOf: (r: T) => string,
): T[] {
  if (!saved || saved.length === 0 || rows.length < 2) return rows;
  const pos = new Map(saved.map((k, i) => [k, i]));
  const ranked: T[] = [];
  const rest: T[] = [];
  for (const r of rows) (pos.has(keyOf(r)) ? ranked : rest).push(r);
  ranked.sort((a, b) => (pos.get(keyOf(a)) ?? 0) - (pos.get(keyOf(b)) ?? 0));
  return [...ranked, ...rest];
}

/**
 * مفاتيحُ الأقسام — **نفسُ الاشتقاق في الصفحة وفي زرِّ الترتيب**، فلا
 * يفترقان: ما يكتبه الزرُّ في `sectionOrder` هو ما تقرؤه
 * `applySectionOrder` بحرفه.
 *
 * 🔴 **ومكانُها هنا لا في `SectionReorderButton`** (D-669): كانت
 * معرَّفةً في ذلك الملفّ **وهو `"use client"`**، **وصفحةُ الملفّ
 * خادميّةٌ كلُّها** — **وقيمةٌ عاديّةٌ تعبر من وحدةِ عميلٍ إلى مكوّنٍ
 * خادميّ لا تصل كما هي**: Next يستبدل الوحدةَ بمراجعِ عميل، فيصير
 * `sectionKeyOf.artist` غيرَ دالّةٍ وقتَ التشغيل **ويسقط الملفُّ كلُّه**.
 *
 * ⚠️ **وقد اختبأ العطلُ شهراً** لأن `applySectionOrder` تخرج مبكّراً حين
 * لا ترتيبَ محفوظ، **فالنداءُ الوحيدُ المنفَّذ فعلاً كان مفتاحَ صفِّ
 * «فنّانوك»** — ولا يُرسم إلا لمن أشعل القسمَ وله فنّانٌ واحدٌ فأكثر.
 * **حسابان من اثنين وثلاثين، فبدا عطلَ حسابٍ لا عطلَ كود.**
 *
 * 🔑 **والقاعدةُ المستفادة**: **دالّةٌ خالصةٌ لا تسكن ملفَّ مكوّن** —
 * بيتُها `lib`، ومنها يقرأ الطرفان.
 */
export const sectionKeyOf = {
  show: (id: number) => `tv-${id}`,
  movie: (id: number) => `movie-${id}`,
  artist: (id: number) => `p-${id}`,
  list: (id: string) => `l-${id}`,
} as const;

export const DEFAULT_PROFILE_PREFS: ProfilePrefs = {
  stats: true,
  statsLink: true,
  statsPick: ["shows", "movies", "anime", "stats"],
  visits: true,
  /* **والافتراضيُّ «الجميع»** — **وهو ما كانت تفعله الصفحةُ فعلاً قبل
     وجود القائمة**، فلا يتبدّل شيءٌ لمن لم يختر (D-152). */
  visitsWho: "everyone",
  /** **والافتراضيُّ الظهور** — هو ما تفعله الصفحةُ منذ D-588 (D-152) */
  savedLists: true,
  /* ⚖️ 🆕 **و«المفضّلة» دخلت الافتراضيّ ورأسَه** (D-653، حكمُ أحمد
     بلقطةٍ على تبويب khld: «في حسابات فيفوريت وفيه حساب أوفر فيو —
     لازم الكل فيفوريت»).

     🔑 **وحجّةُ D-152 القديمة** («إظهارُه هو الإعلانُ نفسُه») **سقطت
     في D-653 بحجّةٍ لا بحكم**: الصفحةُ تعلن مكتبتَه وتقييماتِه ونشاطَه
     كلَّه، **فمفضّلتُه أقلُّ إفشاءً من كلِّ ما حولها.** */
  /* ⚖️ **و«المفضّلة» خرجت من هنا مع خروجها من السجلّ** (D-658): كانت
     دخلت رأسَ الافتراضيّ في D-653 **لأن اسمَ التبويب الأوّل كان يتبعها**
     — **وقد صار للتبويب اسمُه ووجودُه بلا وساطةِ قسم**، فسقطت الحاجة.
     ✅ **وحكمُه «لازم الكل فيفوريت» تحقّق أتمَّ ممّا كان**: التبويبُ
     قائمٌ لكلِّ حسابٍ ولا يُطفأ أصلاً — **والهجرةُ ١٤٦ لم تعد لازمة.** */
  /* ⚖️ 🆕 **الترتيبُ الافتراضيُّ بحكم أحمد** (D-941b، بلقطةٍ على ورقة الترتيب:
     «خلّ الأنمي الثالث وأظهره، خلّ القوائم الخامس، أظهر الممثّلين»): **«فنّانوك»
     دخل الافتراضيَّ لأوّل مرّة** — حجّةُ إبعاده («تكلّف نداءاتِ TMDB لعدّ
     الأعمال») سقطت مع سقوط العدّ نفسِه (D-128: الصفُّ بلا سطرِ «شاهدتَ له ٧
     أعمال»)، **فلم يبقَ للإبعاد سبب.** */
  /* D-1487 — غيرُ المشترك والجديد: الثلاثةُ الأولى ظاهرة (جدولُ أحمد ٢٠ أكتوبر)؛ الستّةُ للمشترك (`PLUS_PROFILE_ORDER`) */
  /* 🆕 T543 — **غيرُ المشترك بافتراضيّ المشترك** (أحمد ٢٥ نوفمبر: «خل الغير مشترك مثل المشترك في كل شيء» · «أ»: الشكلُ لا التعديل —
     الترتيبُ والإخفاءُ يبقيان حقولاً تُباع في بلس، `PLUS_PROFILE_FIELDS`): الأقسامُ الستّة ظاهرة، فتسقط بطاقاتُ «مخفيٌّ عن الزوّار» المنقّطة
     التي كانت تملأ نصفَ ملفِّه وهو لا يملك إظهارَها. كانت «مسلسلات · أفلام · أنمي» (D-1487) */
  /* 🆕 T892 — «نظرة عامة» بترتيب أحمد (٩ ديسمبر): النشاط · مسلسلات · أفلام · أنمي · فنّانوه («قسم ظاهر … تحت الانمي») ·
     أعلى التقييمات · القوائم. كان: مسلسلات · أفلام · أنمي · تقييمات · فنّانون · قوائم (T543) */
  order: ["activity", "shows", "movies", "anime", "artists", "ratings", "lists"],
  density: "comfortable",
  cards: "full",
  /** **والفراغُ هو الافتراضي** — من لم يكتب لقباً يُعرض اسمُ مستواه */
  /** **والفراغُ يعني الترتيبَ الطبيعيّ** — لا شيء يتبدّل لمن لم يرتّب */
  sectionOrder: {},
  /* ⚖️ 🆕 **و«نظرة عامة» مطفأةٌ افتراضاً** (D-658، حكمُه: «وأوفر فيو
     يكون مقفل والي يبغاه يفعّله»): **الصفحةُ تبدأ بمفضّلتِه**،
     **ومن أراد عرضَ مكتبته كاملةً فتحه بمفتاح.**
     ⚠️ **ويمسّ من لم يخصّص وحدَه**: `sanitizeProfilePrefs` تُقدّم
     المحفوظَ — **ومن أطفأ أو أشعل بيده يبقى على اختياره** (ق٨). */
  /* ⚖️ 🆕 **والافتراضيُّ انقلب** (D-940، حكمُ أحمد ١١ سبتمبر: «اللي يظهر
     لأوّل مرّة قبل التعديل: overview · activity · reviews»): **«نظرة
     عامة» تُفتح و«المفضّلة» و«القوائم» تُطفآن** — نقضٌ لـD-658 («أوفر
     فيو مقفل») ولـD-653 («لازم الكل فيفوريت») **بكلمةِ صاحبهما**،
     **والحجّةُ صفحةٌ تبدأ بمكتبته لا بقائمةٍ فارغة** («لا مفضّلات بعد»
     كانت أوّلَ ما يراه الزائر). ⚠️ **ويمسّ من لم يخصّص وحدَه** (ق٨). */
  /* 🆕 T543 — تبويباتُ المشترك للجميع: نظرة عامة · النشاط · المراجعات · المفضّلة، والقوائمُ مطفأة (كانت للمشترك وحدَه، D-1487) */
  /* 🆕 T892 — الظاهرُ أربعة: نظرة عامة · مسلسلات · أفلام · مراجعات، والباقي يضيفه من يريد. كان: overview · activity · reviews ·
     favorites ظاهرة و«lists» مخفيّة (D-1487). **ويمسّ من لم يرتّب وحدَه** (`sanitizeProfilePrefs`) */
  hiddenTabs: ["anime", "favorites", "lists", "activity"],
  tabOrder: [...HIDEABLE_PROFILE_TABS],
  custom: [],
  kindSections: {},
  copiedLists: true,
};

/**
 * ====== 🆕 D-1487 — افتراضيُّ الملفّ يتبع خطّةَ صاحبه (جداولُ أحمد ٢٠ أكتوبر: «أ نفذ») ======
 *
 * غيرُ المشترك والجديد: تبويبا «نظرة عامة · المراجعات» وأقسامُ «مسلسلات · أفلام · أنمي» (`DEFAULT_PROFILE_PREFS`).
 * المشترك: «نظرة عامة · النشاط · المراجعات · المفضّلة» والأقسامُ الستّة (الفنّانون قبل القوائم).
 * 🔑 **ومن لم يرتّب يتبع خطّتَه** — قاعدةُ `homePrefs` نفسُها: مخزونٌ يساوي أحدَ الافتراضيّات المعروفة
 * (والقديمَ منها) يُقرأ «لم يرتّب». والاستبدالُ حين تُمرَّر الخطّةُ وحدَها.
 */
/* 🆕 T543 — والافتراضيّان صارا واحداً: يبقى الاسمان لقارئيهما، والقيمةُ قيمةُ `DEFAULT_PROFILE_PREFS` */
export const PLUS_PROFILE_ORDER: ProfileSection[] = [...DEFAULT_PROFILE_PREFS.order];
export const PLUS_HIDDEN_TABS: HideableProfileTab[] = [...DEFAULT_PROFILE_PREFS.hiddenTabs];
const KNOWN_PROFILE_ORDERS: readonly (readonly string[])[] = [
  DEFAULT_PROFILE_PREFS.order,
  PLUS_PROFILE_ORDER,
  ["shows", "movies", "anime", "ratings", "artists", "lists"], // افتراضيُّ ما قبل T892 (T543)
  ["shows", "movies", "anime", "ratings", "lists", "artists"], // افتراضيُّ ما قبل D-1487 (D-941b)
  ["shows", "movies", "anime"], // افتراضيُّ غير المشترك قبل T543 — من لم يرتّب ينتقل إلى الستّة
];
const KNOWN_HIDDEN_TABS: readonly (readonly string[])[] = [
  DEFAULT_PROFILE_PREFS.hiddenTabs,
  PLUS_HIDDEN_TABS,
  ["lists"], // افتراضيُّ ما قبل T892 (D-1487)
  ["favorites", "lists"], // افتراضيُّ ما قبل D-1487 (D-940)
  ["activity", "favorites", "lists"], // افتراضيُّ غير المشترك قبل T543
];
/** 🆕 T892 — ترتيباتُ التبويبات الافتراضيّة المعروفة كما حُفظت (قبل تذييل الغائب) — من بقي عليها لم يرتّب */
const KNOWN_TAB_ORDERS: readonly (readonly string[])[] = [
  DEFAULT_PROFILE_PREFS.tabOrder,
  ["overview", "activity", "reviews", "favorites", "lists"], // افتراضيُّ ما قبل T892 (D-940)
];
/** ترتيبُ التبويبات المخزَّنُ كما كُتب (المعروفُ بلا تكرار، بلا تذييل) — `null` إن لم يُكتب */
function storedTabOrder(raw: unknown): string[] | null {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : null;
  if (!o || !Array.isArray(o.tabOrder)) return null;
  const seen = new Set<string>();
  return o.tabOrder.filter((s): s is string => typeof s === "string" && (HIDEABLE_PROFILE_TABS as readonly string[]).includes(s) && !seen.has(s) && !!seen.add(s));
}
const sameList = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x, i) => x === b[i]);
const sameSet = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x) => b.includes(x));

/**
 * 🆕 D-1488 — **هل رتّب صاحبُ الملفّ تبويباتِه وأقسامَه بيده؟** — سؤالُ بطاقة «خصّص ملفك» آخرَ «نظرة عامة» (لمن لم يرتّب فقط).
 * لم يرتّب = الأقسامُ والتبويباتُ معاً على أحد الافتراضيّات المعروفة (قاعدةُ `sanitizeProfilePrefs`).
 */
export function profileLayoutUntouched(raw: unknown): boolean {
  const p = sanitizeStoredProfilePrefs(raw);
  return (
    p.custom.length === 0 &&
    KNOWN_PROFILE_ORDERS.some((k) => sameList(k, p.order)) &&
    tabsAtKnownDefault(raw, p)
  );
}

/**
 * 🆕 T892 — **التبويباتُ على أحد الافتراضيّات المعروفة**: الترتيبُ المخزَّن (أو غيابُه) افتراضيٌّ والمخفيُّ أحدُ المخفيّات المعروفة.
 * يُسأل الترتيبُ المخزَّنُ قبل التذييل — تذييلُ تبويبات T892 يجعل كلَّ ترتيبٍ قديمٍ «غيرَ افتراضيّ» لو سُئل بعده.
 * والمخفيُّ يُسأل كما كُتب (`hiddenTabs` الخام) لا بعد إضافة تبويبات T892 إليه.
 */
function tabsAtKnownDefault(raw: unknown, p: ProfilePrefs): boolean {
  const stored = storedTabOrder(raw);
  if (stored && !KNOWN_TAB_ORDERS.some((k) => sameList(k, stored))) return false;
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : null;
  const rawHidden = o && Array.isArray(o.hiddenTabs) ? o.hiddenTabs.filter((x): x is string => typeof x === "string") : p.hiddenTabs;
  return KNOWN_HIDDEN_TABS.some((k) => sameSet(k, rawHidden));
}

/**
 * 🆕 T892 — **حفظٌ من نسخةٍ لا تعرف T892** (تطبيقٌ لم يأخذ التحديث): لا يعرف تبويباتِ الأنواع ولا قسمَ «النشاط» ولا أقسامَ الأنواع
 * ولا مفتاحَ المنسوخة، فيرسل ما عُرض له بدونها — وكان الحفظُ سيقرأ غيابَها إخفاءً ويمحو اختيارَه («خلها مثل ما هي»).
 * فما لم يعرفه يعود إلى المحفوظ (`shown`: الفعّالُ لخطّته)، وما غيّره فيما يعرفه يُحفظ.
 * والجديدُ يُعرف من جسمه: ترتيبُ تبويباتٍ بلا «series» لا يكتبه إلّا من لا يعرفه (المنقّي الجديدُ يذيّله دائماً).
 */
export function restoreLegacyProfilePrefs(raw: unknown, incoming: ProfilePrefs, shown: ProfilePrefs): ProfilePrefs {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const out: ProfilePrefs = { ...incoming };
  /* مفتاحان غائبان عن الجسم يبقيان على المحفوظ — أيّاً كان الكاتب */
  if (!("kindSections" in o)) out.kindSections = shown.kindSections;
  if (!("copiedLists" in o)) out.copiedLists = shown.copiedLists;
  const stored = storedTabOrder(o);
  if (!stored || TABS_SINCE_T892.every((k) => stored.includes(k))) return out;
  const known = (xs: readonly string[]) => xs.filter((k) => !(TABS_SINCE_T892 as readonly string[]).includes(k));
  const view = (p: ProfilePrefs) => ({ order: known(orderedProfileTabs(p)), hidden: known(p.hiddenTabs) });
  const a = view(incoming);
  const b = view(shown);
  if (sameList(a.order, b.order) && sameSet(a.hidden, b.hidden)) {
    out.tabOrder = [...shown.tabOrder];
    out.hiddenTabs = [...shown.hiddenTabs];
  }
  /* «النشاط» قسمٌ لا تعرفه: يعود إلى موضعه من المعروض */
  if (shown.order.includes("activity") && !incoming.order.includes("activity")) {
    const at = shown.order.indexOf("activity");
    const order = [...incoming.order];
    order.splice(Math.min(at, order.length), 0, "activity");
    out.order = order;
  }
  return out;
}

/**
 * 🆕 T892 — **ما تراه نسخةٌ أقدم من التطبيق في «التخصيص»** (مراجعةُ الوكيل الثاني): شاشتُها تقرأ `meta[k].label` لكلِّ مفتاح،
 * فتبويبٌ أو قسمٌ لا تعرفه يُسقطها كلَّها (علّةُ OW-1 نفسُها مع «السينما»). فتُعطى الترتيبَ بلا تبويبات الأنواع وبلا «النشاط»،
 * و`restoreLegacyProfilePrefs` يعيدها إلى مواضعها حين تحفظ.
 */
export function hideNewProfileKeys(p: ProfilePrefs): ProfilePrefs {
  const isNew = (k: string) => (TABS_SINCE_T892 as readonly string[]).includes(k);
  return {
    ...p,
    tabOrder: p.tabOrder.filter((k) => !isNew(k)),
    hiddenTabs: p.hiddenTabs.filter((k) => !isNew(k)),
    order: p.order.filter((k) => k !== "activity"),
  };
}

/** 🆕 D-1489 — علامةُ «رتّبه بيده» عند الحفظ — قاعدةُ `markHomeCustom` بحرفها (المُدخَلُ فعّالٌ لخطّته) */
export function markProfileCustom(prefs: ProfilePrefs, plus: boolean): ProfilePrefs {
  const plan = defaultProfilePrefs(plus);
  const custom: ProfileCustomField[] = [];
  if (!sameList(prefs.order, plan.order)) custom.push("order");
  if (!sameList(prefs.tabOrder, plan.tabOrder) || !sameSet(prefs.hiddenTabs, plan.hiddenTabs)) custom.push("tabs");
  return { ...prefs, custom };
}

/** افتراضيُّ خطّةٍ بعينها — زرُّ «رجّع الافتراضي» */
export function defaultProfilePrefs(plus: boolean): ProfilePrefs {
  return plus
    ? { ...DEFAULT_PROFILE_PREFS, order: [...PLUS_PROFILE_ORDER], hiddenTabs: [...PLUS_HIDDEN_TABS], tabOrder: [...DEFAULT_PROFILE_PREFS.tabOrder] }
    : { ...DEFAULT_PROFILE_PREFS, order: [...DEFAULT_PROFILE_PREFS.order], hiddenTabs: [...DEFAULT_PROFILE_PREFS.hiddenTabs], tabOrder: [...DEFAULT_PROFILE_PREFS.tabOrder] };
}

/**
 * أيقونةُ كلِّ تبويبٍ واسمُه — **سجلٌّ واحدٌ لقارئَين** (D-152، حجّةُ
 * `profileSectionMeta` حرفاً): شاشةُ التخصيص وصفحةُ الملفّ ترسمان الصفَّ
 * نفسَه، **وقائمتان تفترقان عند أوّل تعديل.**
 */
export function profileTabMeta(t: Dict): Record<HideableProfileTab, { icon: IconName; label: string }> {
  return {
    favorites: { icon: "heart", label: t.profileTabFavorites },
    overview: { icon: "grid", label: t.profileTabOverview },
    /* 🆕 T892 — أسماءُ الأنواع بلا ضمير، واحدةٌ لصاحب الملفّ وزائره (أحمد: «خلها موحده بالكتابة المعروفه للكل»)، ورموزُها رموزُ
       بطاقة الأرقام نفسِها (الأنمي البوّابة `torii`) */
    series: { icon: "tv", label: t.shortShows },
    movies: { icon: "film", label: t.shortMovies },
    anime: { icon: "torii", label: t.discoverTabAnime },
    activity: { icon: "clock", label: t.communityTabMine },
    reviews: { icon: "comment", label: t.communityTabReviews },
    lists: { icon: "list", label: t.profileTabLists },
  };
}

/**
 * 🆕 T892 — أيقونةُ كلِّ قسمٍ في تبويبات الأنواع واسمُه — سجلٌّ واحدٌ لشاشتَي التخصيص (الويب والتطبيق) وعناوينِ الأقسام في الصفحة.
 * «أعلى تصنيف» و«ثاني تصنيف» اسمان في التخصيص وحدَه: في الصفحة يُكتب مكانَهما اسمُ التصنيف نفسُه ونسبتُه.
 */
export function kindSectionMeta(t: Dict): Record<KindSection, { icon: IconName; label: string }> {
  return {
    favorites: { icon: "heart", label: t.profileTabFavorites },
    recent: { icon: "clock", label: t.profileRecentWatched },
    genre1: { icon: "sparkles", label: t.profileGenreFirst },
    genre2: { icon: "sparkles", label: t.profileGenreSecond },
    rest: { icon: "grid", label: t.profileRestOf },
  };
}

/** التبويباتُ بترتيب صاحبها **والغائبُ مذيَّلٌ بترتيب السجلّ** — تُستدعى في الصفحة وفي المعاينة */
export function orderedProfileTabs(prefs: ProfilePrefs): HideableProfileTab[] {
  const rest = DEFAULT_PROFILE_PREFS.tabOrder.filter((k) => !prefs.tabOrder.includes(k));
  return [...prefs.tabOrder, ...rest];
}

/**
 * تنقية ما جاء من قاعدة البيانات — نفس منطق `sanitizeHomePrefs`.
 *
 * العمود JSON حرّ، وقد كتبت فيه نسخةٌ قديمة أو يدٌ عابثة ما لا نتوقّع.
 * والفرق هنا أن **الفراغ مسموح**: من أخفى كل الأقسام أخفاها قصداً،
 * بخلاف الرئيسية حيث ترتيبٌ فارغ يعني صفحةً بيضاء بلا سبب.
 */
export function sanitizeProfilePrefs(raw: unknown, plus?: boolean): ProfilePrefs {
  const clean = sanitizeStoredProfilePrefs(raw);
  if (plus === undefined) return clean;
  /* D-1487 — من لم يرتّب يتبع خطّةَ صاحب الملفّ (انظر `defaultProfilePrefs`). التبويباتُ «لم تُرتَّب» حين يكون
     ترتيبُها الافتراضيَّ ومخفيُّها أحدَ المخفيّات المعروفة */
  const plan = defaultProfilePrefs(plus);
  const tabsUntouched = !clean.custom.includes("tabs") && tabsAtKnownDefault(raw, clean);
  return {
    ...clean,
    order: !clean.custom.includes("order") && KNOWN_PROFILE_ORDERS.some((k) => sameList(k, clean.order)) ? plan.order : clean.order,
    hiddenTabs: tabsUntouched ? plan.hiddenTabs : clean.hiddenTabs,
    tabOrder: tabsUntouched ? plan.tabOrder : clean.tabOrder,
  };
}

function sanitizeStoredProfilePrefs(raw: unknown): ProfilePrefs {
  const d = DEFAULT_PROFILE_PREFS;
  if (!raw || typeof raw !== "object") return d;
  const o = raw as Record<string, unknown>;

  const bool = (k: "stats" | "statsLink" | "visits" | "savedLists" | "copiedLists") =>
    typeof o[k] === "boolean" ? (o[k] as boolean) : d[k];

  let order: ProfileSection[] = d.order;
  if (Array.isArray(o.order)) {
    const seen = new Set<string>();
    order = o.order.filter(
      (s): s is ProfileSection =>
        typeof s === "string" &&
        (PROFILE_SECTIONS as readonly string[]).includes(s) &&
        !seen.has(s) &&
        !!seen.add(s),
    );
  }

  const who = VISIT_AUDIENCES.includes(o.visitsWho as VisitAudience)
    ? (o.visitsWho as VisitAudience)
    : d.visitsWho;

  /* 🆕 D-1630 — المعروفُ بلا تكرار وحتى أربعة؛ الغائبُ (حفظٌ أقدم) يُبنى من الرايتين: ما كانت الصفحةُ ترسمه فعلاً */
  const linkOn = bool("statsLink");
  let statsPick: ProfileStatKey[] = d.statsPick.filter((k) => k !== "stats" || linkOn);
  if (Array.isArray(o.statsPick)) {
    const seen = new Set<string>();
    const clean = o.statsPick.filter(
      (s): s is ProfileStatKey => typeof s === "string" && (PROFILE_STATS as readonly string[]).includes(s) && !seen.has(s) && !!seen.add(s),
    );
    if (clean.length) statsPick = clean.slice(0, PROFILE_STATS.length);
  }

  return {
    stats: bool("stats"),
    statsLink: linkOn,
    statsPick,
    visits: bool("visits"),
    visitsWho: who,
    savedLists: bool("savedLists"),
    order,
    /* 🆕 D-1630 — «عدد البطاقات» خرج من التخصيص: الكلُّ للجميع (انظر `homePrefs`) */
    cards: sanitizeCardCount("full"),
    density: sanitizeDensity(o.density),
    /* **المسافاتُ تُطوى والحدُّ أربعةٌ وعشرون** — كنبذةِ `updateProfile`
       حرفاً: **سطرٌ يجلس بين الاسم والعدّادات لا يحتمل فقرةً**، **والقصُّ
       هنا لا في الرسم** فلا يُخزَّن ما لا يُعرض. */
    sectionOrder: sanitizeSectionOrder(o.sectionOrder),
    hiddenTabs: Array.isArray(o.hiddenTabs)
      ? (() => {
          const seen = new Set<string>();
          const kept = o.hiddenTabs.filter(
            (s): s is HideableProfileTab =>
              typeof s === "string" &&
              (HIDEABLE_PROFILE_TABS as readonly string[]).includes(s) &&
              !seen.has(s) &&
              !!seen.add(s),
          );
          /* 🆕 T892 — **تبويبٌ لم يكن يوم الحفظ مخفيٌّ** حتى يختاره صاحبُه: ترتيبٌ مخزَّنٌ لا يعرفه كُتب قبل وجوده (أو من نسخةٍ أقدم
             من التطبيق لا تعرفه) — وإظهارُه كان سيغيّر صفحةَ من رتّبها بيده («خلها مثل ما هي»). من لم يرتّب يأخذ الافتراضيَّ كاملاً
             في `sanitizeProfilePrefs` فلا يمسّه هذا */
          const stored = storedTabOrder(o);
          const unseen = stored ? TABS_SINCE_T892.filter((k) => !stored.includes(k) && !seen.has(k)) : [];
          return [...kept, ...unseen];
        })()
      : d.hiddenTabs,
    tabOrder: Array.isArray(o.tabOrder)
      ? (() => {
          const seen = new Set<string>();
          const kept = o.tabOrder.filter(
            (s): s is HideableProfileTab =>
              typeof s === "string" &&
              (HIDEABLE_PROFILE_TABS as readonly string[]).includes(s) &&
              !seen.has(s) &&
              !!seen.add(s),
          );
          /* **والناقصُ يُذيَّل بترتيب الافتراضيّ** — فلا يضيع تبويبٌ أُضيف بعد الحفظ */
          return [...kept, ...d.tabOrder.filter((k) => !seen.has(k))];
        })()
      : d.tabOrder,
    custom: Array.isArray(o.custom)
      ? PROFILE_CUSTOM_FIELDS.filter((f) => (o.custom as unknown[]).includes(f))
      : [],
    kindSections: sanitizeKindSections(o.kindSections),
    copiedLists: bool("copiedLists"),
    /* 🆕 T690 — يُحفظان كما هما إن صحّا، ويسقطان إن لم يصحّا (فلا يمحوهما كاتبٌ آخرُ يمرّ بالمنقّي) */
    ...(isThemeId(o.theme) ? { theme: normalizeThemeId(o.theme) } : {}),
    ...(sanitizePosterFx(o.posterFx) ? { posterFx: sanitizePosterFx(o.posterFx) } : {}),
  };
}

/** 🆕 T892 — أقسامُ الأنواع: المعروفُ بلا تكرار لكلِّ نوعٍ معروف؛ النوعُ الغائبُ أو غيرُ المصفوفة يسقط فيعود افتراضيّاً */
function sanitizeKindSections(raw: unknown): ProfilePrefs["kindSections"] {
  if (!raw || typeof raw !== "object") return {};
  const out: ProfilePrefs["kindSections"] = {};
  for (const kind of PROFILE_KINDS) {
    const v = (raw as Record<string, unknown>)[kind];
    if (!Array.isArray(v)) continue;
    const seen = new Set<string>();
    out[kind] = v.filter((x): x is KindSection => typeof x === "string" && (KIND_SECTIONS as readonly string[]).includes(x) && !seen.has(x) && !!seen.add(x));
  }
  return out;
}

/** تنقيةُ خريطة الترتيب — أقسامٌ معروفة، مفاتيحُ نصّيّةٌ قصيرة، وبسقف */
function sanitizeSectionOrder(raw: unknown): ProfilePrefs["sectionOrder"] {
  if (!raw || typeof raw !== "object") return {};
  const out: ProfilePrefs["sectionOrder"] = {};
  for (const sec of SORTABLE_SECTIONS) {
    const v = (raw as Record<string, unknown>)[sec];
    if (!Array.isArray(v)) continue;
    const seen = new Set<string>();
    const keys = v.filter(
      (k): k is string =>
        typeof k === "string" && k.length <= 64 && !seen.has(k) && !!seen.add(k),
    );
    /* **سقفٌ يمنع jsonb من التضخّم** — ٨٠٠ مفتاحٍ تكفي أضخمَ مكتبة،
       وما فاض يسقط من الذيل فيرث الترتيبَ الطبيعيّ */
    if (keys.length > 0) out[sec] = keys.slice(0, 800);
  }
  return out;
}
