/**
 * طبقة الظهور في محركات البحث — نصوصٌ وبيانات مُهيكلة في مكانٍ واحد.
 * (D-122، بعد ملاحظة أحمد: «Loopz صار يطلع في قوقل، لكن نبي SEO أفضل»)
 *
 * التشخيص الذي أنتج هذا الملف: السطح القابل للفهرسة كان صفحة دخول.
 * `/` و`/news` و`/search` و`/welcome` كلها تُحوّل الزائر غير المسجَّل إلى
 * `/login`، فمحرّك البحث لا يرى من المنصّة إلا عنواناً وسطرَ وصفٍ وجدارَ
 * ملصقاتٍ بلا نص. لا يُرتّب محرّكٌ صفحةً على كلماتٍ لا توجد فيها.
 *
 * فالعلاج محتوىً لا حِيَل: نصٌّ حقيقي يجيب أسئلةً حقيقية (`FAQ`)، ومقارنةٌ
 * صادقة بمن يبحث عنهم الناس بالاسم (TV Time، Trakt، Letterboxd…) تعترف
 * بما يتفوّقون فيه، وبياناتٌ مُهيكلة تُعرّف المحرّك بالعلامة وأسمائها
 * البديلة. حشوُ الكلمات المفتاحية مُستبعد عمداً: قوقل يعاقب عليه منذ
 * Panda، وهو أسوأ من لا شيء.
 *
 * النصّ هنا لا في `i18n.ts`: محتوىً تحريريّ طويل — سابقته صفحة المميزات
 * وصفحة الشروط — لا مفردات واجهة تتكرّر في عشرين مكاناً.
 */

import { SITE_URL, siteUrl } from "@/lib/site";
import { dictionaries } from "@/core/i18n";

/* D-11 (الاكتشاف ٧ ديسمبر) — Loopz Gold معروضٌ في المتجرين وكان غائباً عن جواب «هل Loopz مجاني؟»،
   فمن يسأل محرّكَ إجابةٍ عن أسعار لوبز يأخذ جواباً ناقصاً. السعرُ يُقرأ من مفتاح `goldPrice` في القاموس
   (المصدر الوحيد للأسعار، T562) لا يُكتب هنا بيدٍ، حتى لا يبقى نصٌّ قديم إن تغيّر السعر.
   والمزايا بنصّ الخطّة §3 المعتمد قبل Younify لا أكثر: كلُّ مزايا Plus وشارة GOLD ودعمُ لوبز. */
const GOLD_LINE_AR = `وLoopz Gold (${dictionaries.ar.goldPrice}) فيه كلُّ مزايا Plus وشارة GOLD، ودعمٌ لـLoopz.`;
const GOLD_LINE_EN = `Loopz Gold (${dictionaries.en.goldPrice}) includes everything in Plus and a GOLD badge, and supports Loopz.`;
import type { Locale } from "@/core/i18n";
import { ANDROID_TEST, STORE_URL } from "@/core/storeLinks";

/* ───────────────────────── الأسماء البديلة ─────────────────────────
   من يكتب «Loopz TV» أو «لوبز» يقصدنا. الأسماء البديلة تدخل البيانات
   المهيكلة (`alternateName`) لا النصّ المرئي — فالمحرّك يربطها بالعلامة
   بلا أن نكرّرها على الشاشة تكراراً بشعاً. */
export const BRAND_ALT_NAMES = [
  "Loopz TV",
  "LoopzTV",
  "loopztv",
  "loopztv.com",
  "لوبز",
  "لوبز تي في",
];

/* ───────────────────────── الكلمات المفتاحية ─────────────────────────
   وسم `keywords` يتجاهله قوقل منذ 2009 ويستعمله Bing بوزنٍ ضعيف — فوجوده
   هنا رخيصٌ ولا يضرّ، لكنّه ليس الخطة. الخطة أن تكون هذه المعاني موجودة
   فعلاً في نصّ الصفحة أدناه. باللغتين لأن جمهورنا يبحث بالاثنتين. */
const KEYWORDS_AR = [
  "تتبع المسلسلات",
  "تطبيق متابعة المسلسلات",
  "تتبع الحلقات",
  "متابعة الأفلام",
  "تتبع الأنمي",
  "قائمة المشاهدة",
  "ماذا أشاهد",
  "تقييم الأفلام",
  "مذكرة المشاهدة",
  "ترتيب مشاهدة مارفل",
  "أفضل الأفلام والمسلسلات",
  "لوبز",
];

const KEYWORDS_EN = [
  "tv show tracker",
  "episode tracker",
  "movie tracker",
  "anime tracker",
  "watchlist app",
  "track what you watch",
  "what to watch next",
  "rate movies and shows",
  "watch diary",
  /* أسماء المنافسين حُذفت من الوسم بقرار أحمد: لا نكتب أسماءهم في صفحتنا
     ولو في وسمٍ غير مرئي — والوسم نفسه يتجاهله قوقل، فلا خسارة */
  "series tracker app",
  "track episodes online",
  "watch history tracker",
  "Loopz",
];

export function seoKeywords(locale: Locale): string[] {
  // اللغتان معاً في الوسم الواحد: الصفحة نفسها تُقدَّم بالعربية والإنجليزية
  // حسب زائرها، والزائر الآلي قد يأتي بأيّهما
  return locale === "ar" ? [...KEYWORDS_AR, ...KEYWORDS_EN] : [...KEYWORDS_EN, ...KEYWORDS_AR];
}

/* ───────────────────────── الأسئلة الشائعة ─────────────────────────
   كل سؤالٍ هنا سؤالٌ يُكتب فعلاً في مربّع البحث. الجواب قصيرٌ وصادق —
   وصدقُه شرطٌ عمليّ لا أخلاقيّ فقط: قوقل يقيس رضا من نقر ثم عاد.

   **«عربي أولاً» حُذفت من كل نصٍّ هنا بقرار أحمد:** الطموح عالميّ ولغاتٌ
   أخرى قادمة، ووصفُ المنتج بمنطقةٍ يسقّفه عند جمهورها ويصرف الباحث
   الأجنبي قبل أن يقرأ. لكنّ **القدرة** بقيت مذكورة صراحةً — عربية كاملة
   ودعم RTL — لأنها حقيقة، ولأنها السطر الوحيد في جدول المقارنة الذي
   نتفوّق فيه على المنافسين الأربعة جميعاً. الفرق بين هويةٍ تُضيّق وميزةٍ
   تُميّز. */
/* D-02 (أحمد ٣٠ نوفمبر «نصحّحها») — جوابُ «هل أحتاج تطبيقاً» كان يَعِد بتطبيقين «في الطريق» وآيفون منشورٌ وأندرويد في تجربته، وجوابُ «هل هو مجّاني»
   يقول «بلا اشتراك» وصفحةُ المميزات تبيع Plus بسعره — فالموقعُ كان يناقض نفسَه، وزواحفُ الإجابة تقرأ هذه الصفحة (T632).
   وأندرويد ما زال في التجربة المغلقة (`ANDROID_TEST.closed`): الجوابُ يقولها كما هي، ويصير «على Google Play» يومَ تُفتح. */
const APPS_AR = `تطبيق Loopz على App Store لآيفون، و${
  ANDROID_TEST.closed ? "تطبيق أندرويد على Google Play لمن انضمّ إلى مجموعة التجربة" : "على Google Play لأندرويد"
}. وLoopz يعمل أيضاً في المتصفّح على الجوال والحاسوب بالحساب نفسه.`;
const APPS_EN = `Loopz is on the App Store for iPhone, and ${
  ANDROID_TEST.closed ? "the Android app is on Google Play for members of the testing group" : "on Google Play for Android"
}. It also runs in the browser on phone and desktop with the same account.`;

export interface Faq {
  q: string;
  a: string;
}

export function faqs(locale: Locale): Faq[] {
  return locale === "ar" ? FAQ_AR : FAQ_EN;
}

const FAQ_AR: Faq[] = [
  {
    q: "ما هو Loopz؟",
    a: "Loopz منصّة لتتبّع ما تشاهده: مسلسلات وأفلام وأنمي في مكانٍ واحد. تعلّم الحلقة التي وصلتها فيحسب تقدّمك ويذكّرك بحلقتك القادمة، وتقيّم ما شاهدته وتبني قوائمك وتتابع أصدقاءك.",
  },
  {
    q: "هل Loopz مجاني؟",
    a: "المتابعة والقوائم والمجتمع والبحث العادي والترجمة مجّانيةٌ للجميع دائماً، وLoopz بلا إعلاناتٍ لأحد. وLoopz Plus (59.99 ريالاً سنويّاً أو 9.99 شهريّاً) يضيف ربط حتى خمسة تطبيقات تُسجَّل منها مشاهدتك وحدها، والبحثَ بوصف القصة بلا حدّ، وشارة PLUS — وصفحة المميزات تَسِم كلَّ ما يخصّه. " + GOLD_LINE_AR,
  },
  {
    q: "كيف أنقل سجلّي من Letterboxd أو IMDb أو MyAnimeList أو Simkl أو TV Time؟",
    a: "ارفع ملف التصدير في «استيراد مكتبتك» من إعدادات Loopz — تُستورد مشاهداتك دفعةً واحدة فلا تبدأ من الصفر. يقرأ Loopz ملفات IMDb وLetterboxd وMyAnimeList وSimkl وBingers، وملفَّ TV Time لمن حفظه قبل إغلاقه في يوليو ٢٠٢٦. والملف يُقرأ في جهازك، ولا تُرسل منه إلا أسماء الأعمال لمطابقتها. ومن يستعمل Trakt يربط حسابه فيُنقل سجلّه منه.",
  },
  {
    q: "هل يتتبّع الأنمي؟",
    a: "نعم. الأنمي مسلسلاتٌ وأفلامٌ في الكتالوج نفسه، بمواسمه وحلقاته وترتيب مشاهدته — لا يحتاج تطبيقاً منفصلاً.",
  },
  {
    q: "بأي لغة يعمل Loopz؟",
    a: "بالعربية والإنجليزية بالكامل اليوم — الواجهة كلها، وأسماء الأعمال وقصصها تُعرض بلغتك حين تتوفّر. ولغاتٌ أخرى في الطريق: Loopz ليس مبنياً لمنطقةٍ واحدة. ويدعم الكتابة من اليمين إلى اليسار دعماً كاملاً، وهو ما تفتقده أغلب تطبيقات التتبّع.",
  },
  {
    q: "هل أحتاج تنزيل تطبيق؟",
    a: APPS_AR,
  },
  {
    q: "من أين تأتي بيانات الأعمال والتقييمات؟",
    a: "الكتالوج من TMDB، وأرقام التقييم من IMDb وRotten Tomatoes بشعاريهما. تقييمك أنت يبقى لك ويظهر إلى جانبها لا بدلاً منها.",
  },
  {
    q: "هل مكتبتي خاصة؟",
    a: "أنت من يقرّر: يمكن أن تكون المتابعة بموافقتك، وأن تختار من يرى مكتبتك، وأن تحظر من تشاء. وبياناتك كلها قابلة للتصدير أو الحذف النهائي بضغطة.",
  },
];

const FAQ_EN: Faq[] = [
  {
    q: "What is Loopz?",
    a: "Loopz is a platform for tracking what you watch — shows, movies and anime in one place. Tick the episode you reached and it works out your progress and your next episode, and you can rate titles, build lists and follow friends.",
  },
  {
    q: "Is Loopz free?",
    a: "Tracking, lists, community, regular search and translation are free for everyone, always, and Loopz shows no ads to anyone. Loopz Plus (SAR 59.99 a year or 9.99 a month) adds linking up to five apps so your watching is tracked for you, unlimited search by describing the story, and a PLUS badge — the features page marks everything it covers. " + GOLD_LINE_EN,
  },
  {
    q: "How do I import my history from Letterboxd, IMDb, MyAnimeList, Simkl or TV Time?",
    a: "Upload your export file under “Import your library” in Loopz settings — your watch history comes across in one go, so you never restart from zero. Loopz reads files from IMDb, Letterboxd, MyAnimeList, Simkl and Bingers, and a TV Time file if you saved one before it shut down in July 2026. The file is read on your device; only title names are sent, to match them. Trakt users link their account and their history comes across from there.",
  },
  {
    q: "Does it track anime?",
    a: "Yes. Anime lives in the same catalogue as everything else, with its seasons, episodes and watch order — no second app needed.",
  },
  {
    q: "What languages does Loopz support?",
    a: "Full English and Arabic today — the whole interface, plus titles and overviews in your language wherever they exist. More languages are on the way: Loopz is not built for one region. Right-to-left is fully supported, which most trackers still lack.",
  },
  {
    q: "Do I need to install an app?",
    a: APPS_EN,
  },
  {
    q: "Where do the catalogue and ratings come from?",
    a: "The catalogue is TMDB; the rating numbers are IMDb and Rotten Tomatoes, shown with their own marks. Your own rating stays yours and sits beside them, never instead of them.",
  },
  {
    q: "Is my library private?",
    a: "You decide. Follows can require your approval, you choose who sees your library, and blocking is one tap. Everything you have can be exported or permanently deleted whenever you want.",
  },
];

/* ───────────────────────── البيانات المُهيكلة ─────────────────────────
   `@graph` واحد بمعرّفاتٍ مترابطة بدل ثلاث كتلٍ منفصلة: قوقل يفهم الرسم
   البياني ويعرف أن الموقع والمنظمة والتطبيق شيءٌ واحد.

   ولا `aggregateRating` هنا: تقييمٌ مُختلَق مخالفةٌ صريحة لسياسة البيانات
   المهيكلة وعقوبتها إسقاط النتائج الغنيّة كلّها. حين تصير لدينا مراجعات
   حقيقية قابلة للعرض العام تُضاف من مصدرها.

   و`SearchAction` مُستبعد عمداً: قوقل أوقف مربّع البحث في النتائج، و`/search`
   عندنا خلف تسجيل الدخول — فالإشارة إليه توجيهٌ إلى صفحة دخول. */
export function siteGraph(locale: Locale, dict: { brand: string; metaDescription: string }) {
  const org = `${SITE_URL}/#organization`;
  const site = `${SITE_URL}/#website`;

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": org,
        name: dict.brand,
        alternateName: BRAND_ALT_NAMES,
        url: SITE_URL,
        /* D-02 + D-04 — صفحتا المتجرين تعرّفان المحرّكَ بأنّ التطبيقين والموقعَ علامةٌ واحدة */
        sameAs: [STORE_URL.ios, STORE_URL.android],
        logo: {
          "@type": "ImageObject",
          url: siteUrl("/icon-512.png"),
          width: 512,
          height: 512,
        },
      },
      {
        "@type": "WebSite",
        "@id": site,
        name: dict.brand,
        alternateName: BRAND_ALT_NAMES,
        url: SITE_URL,
        description: dict.metaDescription,
        inLanguage: ["ar", "en"],
        publisher: { "@id": org },
      },
      {
        "@type": "SoftwareApplication",
        "@id": `${SITE_URL}/#app`,
        name: dict.brand,
        alternateName: BRAND_ALT_NAMES,
        url: SITE_URL,
        applicationCategory: "EntertainmentApplication",
        applicationSubCategory: locale === "ar" ? "تتبّع المشاهدة" : "Watch tracking",
        operatingSystem: "Web, Android, iOS",
        /* D-02 — رابطُ التثبيت: App Store، وGoogle Play يومَ يُفتح أندرويد للعموم */
        installUrl: ANDROID_TEST.closed ? STORE_URL.ios : [STORE_URL.ios, STORE_URL.android],
        browserRequirements: "Requires JavaScript",
        inLanguage: ["ar", "en"],
        description: dict.metaDescription,
        publisher: { "@id": org },
        screenshot: siteUrl("/icon-512.png"),
        offers: {
          "@type": "Offer",
          price: "0",
          priceCurrency: "SAR",
          availability: "https://schema.org/InStock",
        },
        featureList:
          locale === "ar"
            ? [
                "تتبّع الحلقات والمواسم",
                "تتبّع الأفلام وموضع التوقّف",
                "تتبّع الأنمي",
                "يوميات مشاهدة وإحصاءات",
                "قوائم عامة وخاصة",
                "تقييمات ومراجعات",
                "أصدقاء ورسائل ومجتمعات",
                "استيراد من IMDb وLetterboxd وMyAnimeList وSimkl وTV Time",
              ]
            : [
                "Episode and season tracking",
                "Movie tracking with stop-point",
                "Anime tracking",
                "Watch diary and statistics",
                "Public and private lists",
                "Ratings and reviews",
                "Friends, messages and communities",
                "Import from IMDb, Letterboxd, MyAnimeList, Simkl and TV Time",
              ],
      },
    ],
  };
}

/** رسمٌ بيانيّ للأسئلة الشائعة — مرشّحٌ لنتيجةٍ غنيّة في قوقل */
export function faqGraph(locale: Locale) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    inLanguage: locale,
    mainEntity: faqs(locale).map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };
}
