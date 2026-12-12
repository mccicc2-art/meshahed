/**
 * ====== 🆕 T934 — الاستوديوهات والأعمال الأصليّة (أحمد ١٢ ديسمبر: «نفذ» على القائمة النهائيّة بعد المراجعة) ======
 *
 * محوران جديدان في ورقة التصفية، **للمسلسلات والأفلام** (الأنمي له استوديوهاته في `BROWSE_STUDIOS` من AniList):
 *  - **«الأعمال الأصليّة»** = `with_networks` عند TMDB: الشبكةُ التي **عُرض عليها العملُ أوّلاً**. ⚠️ ليست «من أنتجه» حرفاً
 *    (مراجعةُ المحتوى: «البروفيسور» على شبكتين، Antena 3 ثمّ Netflix) — والكلمةُ تحت الدائرة «إنتاج Netflix» اختيارُ أحمد.
 *    **للمسلسلات وحدَها**: `/discover/movie` لا يعرف الشبكات، فالسطرُ لا يُرسم في تبويب الأفلام.
 *  - **«الاستوديوهات»** = `with_companies`: شركةُ الإنتاج.
 *
 * 🔑 **المعرّفاتُ مكتوبةٌ هنا لا تُحَلّ بالاسم** — بخلاف `companyId()` لاستوديوهات الأنمي: كلُّ رقمٍ فُتحت صفحتُه على TMDB
 * يوم ١٢ ديسمبر وطابق اسمُه وشعارُه (D-144: الرقمُ المخمَّن يُنتج صفّاً خاطئاً يبدو صحيحاً — وهذه أرقامٌ مقيسةٌ لا مخمَّنة).
 * والاسمُ يُحَلّ بالبحث فيخطئ: «Warner Bros.» تعيد عشرَ شركاتٍ، و«Synergy» تعيد شركةً بريطانيّة لا شركةَ تامر مرسي.
 * **وللاستوديو أكثرُ من رقم** حين يقسمه TMDB (HBO وHBO Max · BBC One وBBC Two · Columbia وSony Pictures) — تُطلب بـ«أو».
 *
 * الترتيبُ ترتيبُ أحمد: **الأشهرُ أوّلاً** — والاستوديوهات: الكبرى · العربيّة · التركيّة · الكوريّة · البقيّة.
 * الشعارُ مسارُ TMDB (`/t/p/w154{logo}`)؛ `mono` يُرسم أبيضَ على الدائرة الداكنة، والملوَّنُ (درعُ Warner وشعارا سينرجي
 * والعدل) يبقى بألوانه لأنّ تبييضَه يصنع مربّعاً أبيض. `cover` أيقونةُ تطبيقٍ تملأ الدائرة (المنصّاتُ التي لها أيقونةٌ في سطر
 * «المنصات» نفسِه — فيُرى أنّها هي، والعنوانُ «الأعمال الأصليّة» يفرّق المعنى).
 */

export interface BrowseCompany {
  slug: string;
  /** معرّفاتُ TMDB — تُجمع بـ«أو» */
  ids: number[];
  ar: string;
  en: string;
  /** مسارُ الشعار عند TMDB، أو `null` فيُرسم حرفان */
  logo: string | null;
  /** شعارٌ أحاديُّ اللون يُبيَّض على الدائرة الداكنة */
  mono: boolean;
  /** أيقونةُ تطبيقٍ تملأ الدائرة */
  cover?: boolean;
  /** 🆕 T934 — جهةُ بطاقته في «اكتشف › القوائم»: بيوتُ المسلسلات (التركيّةُ والكوريّةُ وMBC وBBC) تُفتح على المسلسلات،
      والبقيّةُ على الأفلام. «الأعمالُ الأصليّة» مسلسلاتٌ كلُّها فلا تحتاجه */
  media?: "tv";
}

/** الأعمالُ الأصليّة — شبكاتُ TMDB (`/network/{id}`) */
export const BROWSE_NETWORKS: BrowseCompany[] = [
  { slug: "netflix", ids: [213], ar: "Netflix", en: "Netflix", logo: "/rK1KljqmbvO9HQa1PBFLILWah72.png", mono: false, cover: true },
  { slug: "shahid", ids: [3626], ar: "Shahid", en: "Shahid", logo: "/vmBE15FtFOa5RDcH5LEy5TftBLI.png", mono: false, cover: true },
  { slug: "hbo", ids: [49, 3186], ar: "HBO", en: "HBO", logo: "/tuomPhY2UtuPTqqFnKMVHvSb724.png", mono: true },
  { slug: "disneyplus", ids: [2739], ar: "Disney+", en: "Disney+", logo: "/1edZOYAfoyZyZ3rklNSiUpXX30Q.png", mono: true },
  { slug: "appletv", ids: [2552], ar: "Apple TV", en: "Apple TV", logo: "/v9SnyvYt0U3KGgBH3Sbh3z4yODe.png", mono: false, cover: true },
  { slug: "prime", ids: [1024], ar: "Prime", en: "Prime", logo: "/w7HfLNm9CWwRmAMU58udl2L7We7.png", mono: true },
  { slug: "osn", ids: [1675], ar: "OSN+", en: "OSN+", logo: "/3Gfphgh5Uvcvb3IgbwUn79CT8Un.png", mono: false, cover: true },
  { slug: "starzplay", ids: [6222], ar: "STARZPLAY", en: "STARZPLAY", logo: "/ui9Zr3omS121eWoCCfNnulY4iay.png", mono: true },
  { slug: "watchit", ids: [4786], ar: "WATCH IT", en: "WATCH IT", logo: "/z2XZ017tLLl6a7A0eAnSLrEwM5J.png", mono: true },
  { slug: "paramountplus", ids: [4330], ar: "Paramount+", en: "Paramount+", logo: "/fi83B1oztoS47xxcemFdPMhIzK.png", mono: true },
  { slug: "bbc", ids: [4, 332], ar: "BBC", en: "BBC", logo: "/uJjcCg3O4DMEjM0xtno9OWFciRP.png", mono: true },
  { slug: "fx", ids: [88], ar: "FX", en: "FX", logo: "/aexGjtcs42DgRtZh7zOxayiry4J.png", mono: true },
  { slug: "amc", ids: [174], ar: "AMC", en: "AMC", logo: "/pmvRmATOCaDykE6JrVoeYxlFHw3.png", mono: true },
];

/**
 * الاستوديوهات — شركاتُ TMDB (`/company/{id}`).
 * 🆕 T966 — **الترتيبُ مقصود** (أحمد ١٢ ديسمبر): وارنر وباراماونت ويونيفرسال وسوني في المقدّمة؛ ومارفل وديزني وبيكسار في
 * الخلف لأنّ لها في «القوائم» أماكنَ أخرى (عوالمُ مارفل وديزني). صفُّ «الاستوديوهات» يؤخّر فوق ذلك ما قلّت أعمالُه (`studioRails`).
 */
export const BROWSE_COMPANIES: BrowseCompany[] = [
  { slug: "warner", ids: [174], ar: "Warner Bros.", en: "Warner Bros.", logo: "/zhD3hhtKB5qyv7ZeL4uLpNxgMVU.png", mono: false },
  { slug: "paramount", ids: [4], ar: "Paramount", en: "Paramount", logo: "/mMr8s78RBL5nzBzkvak9YtwjWQO.png", mono: true },
  { slug: "universal", ids: [33], ar: "Universal", en: "Universal", logo: "/8lvHyhjr8oUKOOy2dKXoALWKdp0.png", mono: true },
  { slug: "sony", ids: [5, 34], ar: "Sony / Columbia", en: "Sony / Columbia", logo: "/71BqEFAF4V3qjjMPCpLuyJFB9A.png", mono: true },
  { slug: "20th", ids: [25], ar: "20th Century", en: "20th Century", logo: "/nM2MfoMqzJQRiSynsDabOtFKetD.png", mono: true },
  { slug: "lucasfilm", ids: [1], ar: "Lucasfilm", en: "Lucasfilm", logo: "/tlVSws0RvvtPBwViUyOFAO0vcQS.png", mono: true },
  { slug: "dc", ids: [128064, 9993], ar: "DC", en: "DC", logo: "/13F3Jf7EFAcREU0xzZqJnVnyGXu.png", mono: true },
  { slug: "telfaz11", ids: [98999], ar: "تلفاز 11", en: "Telfaz11", logo: "/vzqfghnPbE8ie3ZRjJe5VSm5lf.png", mono: true },
  { slug: "mbcstudios", ids: [145428], ar: "MBC Studios", en: "MBC Studios", logo: "/dgUV94AxFEumfIICKEg5UdCCU3k.png", mono: true, media: "tv" },
  { slug: "synergy", ids: [97121], ar: "سينرجي", en: "Synergy", logo: "/logos/synergy.png", mono: false },
  { slug: "myrkott", ids: [127140, 116281], ar: "ميركوت", en: "Myrkott", logo: "/jdZNkFjadd1CqnHK43oexVefWRm.png", mono: true },
  { slug: "imagenation", ids: [6736], ar: "Image Nation", en: "Image Nation", logo: "/cD0sxmCrppVSInHrOJn7B1dSFlm.png", mono: true },
  { slug: "rotana", ids: [11524], ar: "روتانا", en: "Rotana", logo: "/zlVF3eMw9LiZRaEsoFaPrQKoNVz.png", mono: true },
  { slug: "eladl", ids: [91226], ar: "العدل جروب", en: "El-Adl Group", logo: "/vtEZoUtXZNmv78NfdNKZtEO9vbf.png", mono: false },
  { slug: "ayyapim", ids: [43853], ar: "Ay Yapım", en: "Ay Yapım", logo: "/pAQVKxBUMbbeasH41x874EjtsSA.png", mono: true, media: "tv" },
  { slug: "ogm", ids: [142312], ar: "OGM Pictures", en: "OGM Pictures", logo: null, mono: true, media: "tv" },
  { slug: "timsb", ids: [125897, 182858], ar: "TIMS&B", en: "TIMS&B", logo: "/n4s8xYaH85zkTESfVhbjbX5Bsj3.png", mono: true, media: "tv" },
  { slug: "studiodragon", ids: [213674], ar: "Studio Dragon", en: "Studio Dragon", logo: "/6wWB5nJENR6Or9pqYLWKUemIc08.png", mono: true, media: "tv" },
  { slug: "cjenm", ids: [128404], ar: "CJ ENM", en: "CJ ENM", logo: "/dP3usmr6di1jMPH738rvbxdkmSQ.png", mono: true },
  { slug: "dreamworks", ids: [521, 7], ar: "DreamWorks", en: "DreamWorks", logo: "/3BPX5VGBov8SDqTV7wC1L1xShAS.png", mono: true },
  { slug: "illumination", ids: [6704], ar: "Illumination", en: "Illumination", logo: "/fOG2oY4m1YuYTQh4bMqqZkmgOAI.png", mono: true },
  { slug: "legendary", ids: [923], ar: "Legendary", en: "Legendary", logo: "/5UQsZrfbfG2dYJbx8DxfoTr2Bvu.png", mono: true },
  { slug: "lionsgate", ids: [1632], ar: "Lionsgate", en: "Lionsgate", logo: "/cisLn1YAUuptXVBa0xjq7ST9cH0.png", mono: true },
  { slug: "newline", ids: [12], ar: "New Line", en: "New Line", logo: "/2ycs64eqV5rqKYHyQK0GVoKGvfX.png", mono: true },
  { slug: "amazonmgm", ids: [210099, 21], ar: "Amazon MGM", en: "Amazon MGM", logo: "/g5oRCNCi8kNVb8gEoSoIcqkhjmR.png", mono: true },
  { slug: "bbcstudios", ids: [108563], ar: "BBC Studios", en: "BBC Studios", logo: "/enAjeGPTtVw8pt7HSzZYBXPfbOY.png", mono: true, media: "tv" },
  { slug: "a24", ids: [41077], ar: "A24", en: "A24", logo: "/1ZXsGaFPgrgS6ZZGS37AqD5uU12.png", mono: true },
  { slug: "neon", ids: [90733], ar: "NEON", en: "NEON", logo: "/3K9wCZTyDgop3ITK1rDi6T2PckE.png", mono: true },
  { slug: "blumhouse", ids: [3172], ar: "Blumhouse", en: "Blumhouse", logo: "/rzKluDcRkIwHZK2pHsiT667A2Kw.png", mono: true },
  { slug: "ghibli", ids: [10342], ar: "Ghibli", en: "Ghibli", logo: "/uFuxPEZRUcBTEiYIxjHJq62Vr77.png", mono: true },
  { slug: "toho", ids: [882], ar: "Toho", en: "Toho", logo: "/fRSWWjquvzcHjACbtF53utZFIll.png", mono: true },
  { slug: "searchlight", ids: [127929], ar: "Searchlight", en: "Searchlight", logo: "/7DLKyL15ETI9645XSr9JcbMV79c.png", mono: true },
  { slug: "focus", ids: [10146], ar: "Focus Features", en: "Focus Features", logo: "/xnFIOeq5cKw09kCWqV7foWDe4AA.png", mono: true },
  { slug: "amblin", ids: [56], ar: "Amblin", en: "Amblin", logo: "/cEaxANEisCqeEoRvODv2dO1I0iI.png", mono: true },
  { slug: "marvel", ids: [420], ar: "Marvel", en: "Marvel", logo: "/mIkZDuulwMPzESbzF9lg3rD8CcO.png", mono: true },
  { slug: "disney", ids: [2], ar: "Disney", en: "Disney", logo: "/wdrCwmRnLFJhEoH8GSfymY85KHT.png", mono: true },
  { slug: "pixar", ids: [3], ar: "Pixar", en: "Pixar", logo: "/1TjvGVDMYsj6JBxOAkUHpPEwLf7.png", mono: true },
];

/** 🆕 T934 — شعاراتُ استوديوهات الأنمي (AniList يحلّ المعرّف بالاسم — `companyId`؛ هذا للدائرة وحدَها) */
export const ANIME_STUDIO_LOGOS: Record<string, string> = {
  ghibli: "/uFuxPEZRUcBTEiYIxjHJq62Vr77.png",
  mappa: "/wSejGn3lAZdQ5muByxvzigwyDY6.png",
  ufotable: "/m6FEqz8rQECnmfjEwjNhNAlmhCJ.png",
  kyoani: "/leZ8GPCL0GneHHayPVnXtB3p0We.png",
  toei: "/ayE4LIqoAWotavo7xdvYngwqGML.png",
  madhouse: "/9k0nr75nwnNeT2MHerf1OXJN0hj.png",
  bones: "/cN3JNIKawjOMtfk0GBVIbsx69bg.png",
  wit: "/1vwZPG0zMVRvThCY8Lljh0ppxQo.png",
  prodig: "/rwB6w2aPENQbx756pBWSw44Ouk.png",
  cloverworks: "/kZvTniBgpTzAThHCa0OZ1FJtRjy.png",
  comixwave: "/t38uPdbKmyBB8brKKeTFWIwojRz.png",
  saru: "/fpUFQKvrWPWTA8lbLWtWX65miPS.png",
};

export function companyName(x: BrowseCompany, locale: "ar" | "en"): string {
  return locale === "en" ? x.en : x.ar;
}

/** اتّحادُ المعرّفات لعدّة اختيارات — `|` بينها عند TMDB («أو») */
export function companyIdsOf(xs: readonly BrowseCompany[]): string[] {
  return [...new Set(xs.flatMap((x) => x.ids))].map(String);
}

/** 🆕 T934 — جهةُ بطاقة الاستوديو/الشبكة في صفوف القوائم — والرابطُ الذي تفتحه (قسمُ «الأكثر شهرة» مصفّىً بها) */
export function studioCardMedia(x: BrowseCompany, kind: "net" | "cmp"): "tv" | "movie" {
  return kind === "net" || x.media === "tv" ? "tv" : "movie";
}
export function studioCardHref(x: BrowseCompany, kind: "net" | "cmp"): string {
  return `/discover/most-popular?m=${studioCardMedia(x, kind)}&${kind}=${x.slug}`;
}

/**
 * 🆕 T949 — رابطُ صورة الشعار. الأصلُ مسارُ TMDB؛ و`/logos/…` صورةٌ في مستودعنا (`public/logos`) حين لا تصلح صورةُ TMDB —
 * سينرجي: صورتُها هناك بلا خلفيّة شفّافة فتُرسم مربّعاً أبيض داخل الدائرة (أحمد ١٢ ديسمبر «١ب» بخلفيّة شفّافة). `origin` أصلُ
 * الموقع للتطبيق (`CONFIG.apiBase`)، وفارغٌ للويب.
 */
export function companyLogoUrl(logo: string, origin = ""): string {
  /* 🆕 T954 — التطبيقُ يطلبها تحت `/api/v1/` (إعادةُ كتابةٍ في `next.config.ts`): الجدارُ يجيب ما خارج `/api/` بـ429 لغير المتصفّح */
  if (logo.startsWith("/logos/")) return origin ? `${origin}/api/v1${logo}` : logo;
  return `https://image.tmdb.org/t/p/w154${logo}`;
}
