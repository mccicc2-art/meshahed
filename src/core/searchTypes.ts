import type { LibraryListCard } from "./contracts/library";
import type { PersonLite } from "./people";

/**
 * **شكلُ ردِّ `/api/search` — وحدةٌ نقيّةٌ يقرؤها الطرفان** (D-534).
 *
 * **ولماذا ملفٌّ ثالثٌ لا نوعٌ مُصدَّرٌ من المسار:** ملفُّ المسار يستورد
 * `@/lib/data` وهو يستورد عميلَ الخادم (`next/headers`) — **فاستيرادُ
 * نوعٍ منه في مكوّن عميلٍ يسحب الخادمَ إلى حزمة المتصفّح** ويسقط البناء.
 * **وهو درسُ `people.ts` حرفاً** (D-193): النوعُ المشتركُ يسكن ملفّاً لا
 * يستورد شيئاً.
 */

/** النطاق — رقاقةٌ واحدةٌ من الخمس */
/* 🆕 T621 (س٧٤ «أ») — «نقاشات» سادسةُ الرقاقات: بحثُ النقاشات خرج من قائمة «نقاش ⌄» إلى صفحة البحث */
export type SearchScope = "all" | "titles" | "artists" | "members" | "lists" | "talk";

export interface SearchTitle {
  id: number;
  mediaType: "tv" | "movie";
  title: string;
  /**
   * 🆕 **السطرُ الثاني في وضع «المحلّي + الأصلي»** (D-544) — `null` في
   * الأوضاع الثلاثة الأخرى، **وأيضاً حين يتطابق الاسمان.**
   */
  /**
   * ⚠️ **اختياريّةٌ عمداً لا سهواً** (D-028): **الأنواعُ في `src/lib`
   * والمسارُ في `src/app/api/search` — دليلان فكوميتان**، **وحقلٌ
   * إجباريٌّ يكسر الكوميتَ الذي بينهما.**
   */
  titleSecondary?: string | null;
  year: string | null;
  /** رابطٌ جاهزٌ لا مسارٌ خام — المتصفّح لا يعرف قاعدة صور TMDB */
  poster: string | null;
  /**
   * Phase 11-G (G4) — **المسارُ الخامُ أيضاً**، لأنّ الكتابةَ إلى قائمةٍ (`toggle-item`) تخزّن `posterPath`
   * لا رابطاً. اختياريٌّ لترتيب الكوميتات (D-028)؛ الويبُ لا يقرؤه.
   */
  posterPath?: string | null;
  /** 🆕 T746 — لغتُه الأصليّة (ISO 639-1 كما تكتبها TMDB) لسطر الصفّ «· كوري»؛ يغيب من خادمٍ أقدم */
  lang?: string | null;
  /** 🆕 T746 — أنمي (رسومٌ يابانيّة): الصفُّ يقول «أنمي» لا «مسلسل» */
  anime?: boolean;
}

export interface SearchArtist {
  id: number;
  name: string;
  /** مهنتُه بلغة القارئ — «ممثل»/«مخرج» */
  role: string;
  photo: string | null;
  /** 🆕 T929 — اسمُه كما في TMDB حين يُكتب `name` بالعربيّة («جوني ديب · Johnny Depp»)؛ يغيب حين يتطابقان أو من خادمٍ أقدم */
  nameSecondary?: string | null;
  /** 🆕 T929 — أنثى (TMDB `gender = 1`): «أعمالها» لا «أعماله» */
  female?: boolean;
}

/**
 * 🆕 T929 — **عملٌ من أعمال الفنان تحت صفّه في البحث** (تصميم «ب»، أحمد ١١ ديسمبر): الملصقُ والاسمُ والسنةُ والنوع، وسطرُ دوره
 * بلون التمييز («بدور جاك سبارو» · «إخراج»)، وتقييمُه في أقصى الطرف.
 */
export interface SearchWork {
  id: number;
  mediaType: "tv" | "movie";
  title: string;
  titleSecondary?: string | null;
  year: string | null;
  poster: string | null;
  /** أفلام · مسلسلات · برامج — الفلترُ يقرؤه، والبرامجُ لا تظهر إلّا في «الكل» وآخراً */
  group: "movie" | "tv" | "show";
  anime?: boolean;
  role: string | null;
  /** تقييمُ TMDB بمنزلةٍ واحدة — `null` تحت عشرين صوتاً (رقمٌ من صوتين ليس تقييماً) */
  rating: number | null;
}

/** 🆕 T929 — أعمالُ الفنان الذي كُتب اسمُه (الأوّلُ في «الفنانون»): مرتَّبةً بالأدوار الكبيرة، وأعدادُ الفلتر */
export interface SearchArtistWorks {
  artistId: number;
  works: SearchWork[];
  counts: { all: number; movie: number; tv: number };
}

export interface SearchList {
  id: string;
  /** مارّاً بـ`curatedName` قبل أن يغادر الخادم */
  name: string;
  count: number;
  poster: string | null;
}

/** 🆕 T621 — **نقاشُ عمل**: العملُ كما في نتيجة الأعمال، وعددُ مشاركات غرفته (صفرٌ = لم يبدأ أحدٌ بعد) */
export interface SearchTalk {
  id: number;
  mediaType: "tv" | "movie";
  title: string;
  poster: string | null;
  posts: number;
  postsWeek: number;
}

export interface SearchPayload {
  titles: SearchTitle[];
  artists: SearchArtist[];
  /** **عضوُ لوبز كما يرسمه `PersonName`** — بقاعدة الإخفاء نفسِها */
  members: PersonLite[];
  lists: SearchList[];
  /** 🆕 T621 — اختياريٌّ لترتيب الكوميتات (D-028): خادمٌ أقدم لا يرسله */
  talk?: SearchTalk[];
  /** 🆕 T746 — المكتوبُ لم يطابق اسماً فبحثنا بأقربه: «هل تقصد Revenant؟» — يغيب حين طابق */
  didYouMean?: string;
  /** 🆕 T929 — المكتوبُ اسمُ فنان ⇒ أعمالُه تحت صفّه، وقسمُ الأعمال يصير «أعمال باسمه». يغيب في غير «الكل» أو حين لا فنانَ مطابق */
  artistWorks?: SearchArtistWorks;
  /** هل خلف كلِّ قسمٍ مزيد؟ — بها وحدها يُرسم «عرض الكل» */
  more: Record<Exclude<SearchScope, "all">, boolean>;
}

/**
 * 🆕 **صفُّ «رائج اليوم»** — ما تعرضه شاشةُ البحث قبل أن يُكتب حرف (قرارُ أحمد ٣ أكتوبر ٢٠٢٦).
 *
 * **شكلُ `SearchTitle` نفسُه زائدَ `anime`**: الصفُّ هو صفُّ نتيجةِ البحث حرفاً، والترتيبُ ترتيبُ
 * المصفوفة (الأوّلُ = ١). و`anime` حقلٌ لا نوعٌ ثالثٌ في `mediaType` — البابُ الذي يفتحه الصفُّ ما زال
 * `/tv` أو `/movie`، والكلمةُ تحت الاسم وحدَها التي تتبدّل.
 */
export interface SearchTrendingItem extends SearchTitle {
  anime: boolean;
}

export interface SearchTrendingPayload {
  items: SearchTrendingItem[];
  /** 🆕 D-1442 — `?scope=artists|members|lists`: ما يُعرض تحت الرقاقة قبل الكتابة (غائبٌ في «الكل» و«الأعمال») */
  artists?: SearchArtist[];
  members?: PersonLite[];
  lists?: SearchList[];
  /** 🆕 T949 — `?scope=lists`: القوائمُ نفسُها بطاقاتٍ كاملة (مروحةٌ وعلامات) — قائمةُ الحدث من لوبز أوّلاً مثبّتة. التطبيقُ يرسمها؛ `lists` باقٍ للويب */
  list_cards?: LibraryListCard[];
  /** 🆕 T621 — `?scope=talk`: الأنشطُ هذا الأسبوع قبل الكتابة */
  talk?: SearchTalk[];
}
