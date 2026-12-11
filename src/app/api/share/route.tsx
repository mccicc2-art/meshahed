import { readFile } from "node:fs/promises";
import { dataUrl } from "@/lib/fetchableImage";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { hasFullStats, isFounder, isPartner, isPlus, isVerified } from "@/core/plan";
import {
  getUser,
  getProfile,
  getFollows,
  getFollowStats,
  getWatchSummary,
  getAllWatchedEpisodes,
  getWatchedMovies,
  watchedMovieMinutes,
  getMyRatings,
  getProfileFavorites,
  getMyAnimeFlags,
  getTitleMetaFor,
  getWatchedForShow,
  getEpisodeRatings,
} from "@/lib/data";
/* 🆕 **حسابُ الذوق يُستورد لا يُنسخ** (D-720/القاعدة ٦): `buildTaste`
   و`tallyGenres` دالّتان خالصتان تغذّيان صفحةَ الإحصائيات — **وبطاقةٌ
   تحسب ذوقاً بقاعدةٍ ثانيةٍ تفترق عن الصفحة عند أوّل تعديل** (D-145).
   ⬜ **ودَينٌ يُقال**: بيتُهما `lib` لا ملفُّ مكوّن — **يُنقلان يومَ
   يوجد قارئٌ ثالث** (D-002)، ولا نُوسّع هذا الشحنَ بنقلةٍ لا تُطلب. */
import { buildTaste, tallyGenres } from "@/components/LibraryAnalysis";
import { posterUrl } from "@/core/media";
import { favoriteTrio, trioPosterPaths } from "@/core/heroPosters";
import {
  ShareCard,
  ReportShareCard,
  type ShareStripCell,
  type ShareTasteCell,
} from "@/lib/shareCard";
import { getT } from "@/lib/locale";
import { num, worksParts, type Dict, type Locale } from "@/core/i18n";
/* 🆕 **بطاقةُ «شارك تقريرك»** (D-810) — **الرقمُ والجملةُ من المحرّك
   نفسِه الذي ترسمه الصفحة** (D-797: لا سطحان يقولان عن المدّة رقمين). */
import { asStatsPeriod, buildPeriodStats, statsRange } from "@/lib/periodStats";
import { dailyLineAr, hm, reportLead } from "@/core/statsFormat";
import { shapedText } from "@/lib/reviewCard";
import { asTimeZone } from "@/core/zone";
import { inkOfTheme, yearCardElement, YEAR_CARD } from "@/lib/yearCard";
import { yearPageElement, type YearPage } from "@/lib/yearPages";
import { shareFooter } from "@/lib/shareFooter";
import { countedUnit, harvestPersona, monthName, yearPersona } from "@/core/yearPersona";
import { historyCardElement, HISTORY_CARD, type HistoryCardWork } from "@/lib/historyCard";
import { episodeCardElement, EPISODE_CARD } from "@/lib/episodeCard";
import { episodeMapRows } from "@/core/episodeMap";
import { airedPerSeason, firstEpisodeOf } from "@/core/progress";
import { getTv, tvImdbIdStrict } from "@/lib/tmdb";
import { seasonImdbRatings } from "@/lib/omdb";
import { allow } from "@/core/ratelimit";
import { loopzArt } from "@/lib/curatedArt";
import { asHistoryPeriod, cardArt, historyTitles, monthReviewCount, myRatingsFor, parseHide, storyTitles, type HistoryPeriod } from "@/lib/historyShare";

export const runtime = "nodejs";

/**
 * بطاقة المشاركة.
 *
 * صورة ١٢٠٠×٦٣٠ تُولَّد على الخادم: المستخدم يشاركها في تويتر أو واتساب
 * فتظهر أرقامه صورةً لا رابطاً يحتاج تسجيل دخول ليُفتح. والخطّ يُقرأ من
 * `public/` لا من الشبكة — التوليد لا يتعطّل لو تعذّر الوصول لخادم خطوط،
 * والعربية تُرسم فعلاً بدل مربّعات فارغة.
 *
 * ⚖️ 🆕 **والوجهُ صار وجهَ الصفحة كاملاً** (D-715، حكمُه: «بطاقة
 * المشاركة حدّثها بالكامل لتتناسب مع الإحصائيات الحالية واجعل لها
 * خلفية») — **والرسمُ خرج إلى `lib/shareCard`** ليُجرَّب محلّيّاً قبل
 * النشر (انظر رأسَه: satori تكذب في وقت البناء).
 *
 * **وهذا الملفُّ صار جمعَ بياناتٍ لا رسماً.**
 */
export async function GET(request: Request) {
  const user = await getUser();
  if (!user) return new Response("unauthorized", { status: 401 });

  const { t, locale } = await getT();
  const rtl = locale === "ar";

  /* 🆕 **وبابان في مسارٍ واحد** (D-810): **بطاقةُ «كلِّ الأوقات» هي
     الافتراضُ ولم تُمسّ**، **و`kind=report` بطاقةُ مدّةٍ بعينها.**
     ⚖️ **ولمَ مسارٌ واحدٌ لا مساران**: **الخطوطُ و`dataUrl` وحارسُ
     الجلسة واحدةٌ لهما** — **ومسارٌ ثانٍ ينسخها ثمّ يفترق عند أوّل
     إصلاحٍ في أحدهما** (D-145). **والرسمان مفترقان في `shareCard`
     حيث يفترق المعنى فعلاً.** */
  const q = new URL(request.url).searchParams;
  if (q.get("kind") === "report") {
    return reportImage(q.get("p"), locale, rtl, t);
  }
  /* 🆕 «حصاد 2026» (أحمد ٢٦ نوفمبر «ق٧أ»): بطاقةُ القصّة ١٠٨٠×١٩٢٠ — ومشاركةُ تقرير «السنة» تأتي إليها */
  if (q.get("kind") === "year") {
    /* 🆕 `p=all` ⇐ بطاقةُ قصّة «إحصائياتك» (كلُّ الأوقات — ت٤ «ج») بالراسم نفسِه */
    /* 🆕 T744 — `p=month&o=…` ⇐ بطاقةُ حصاد الشهر بالراسم نفسِه */
    const p = q.get("p");
    if (p === "month") {
      const o = Number(q.get("o") ?? 0);
      return yearImage(locale, "month", Number.isFinite(o) ? Math.max(-24, Math.min(0, Math.trunc(o))) : 0);
    }
    return yearImage(locale, p === "all" ? "all" : "year");
  }
  /* 🆕 حصاد 2026 — صورةُ صفحةٍ من القصّة («ن٦ · ق٧»: كلُّ صفحةٍ تُشارَك) */
  if (q.get("kind") === "yearpage") {
    const page = q.get("page");
    if (page === "time" || page === "top" || page === "taste" || page === "loved") return yearPageImage(locale, page);
    return new Response("bad page", { status: 400 });
  }
  /* 🆕 بطاقةُ سجلّ المشاهدة («ن٥ ب»): الأسبوعُ أو الشهر، وما أخفاه صاحبُها */
  if (q.get("kind") === "history") {
    return historyImage(locale, asHistoryPeriod(q.get("p")), parseHide(q.get("hide")));
  }
  /* 🆕 T782 — «رأيي في … حلقة حلقة»: خريطةُ تقييماتي لحلقات مسلسلٍ واحد */
  if (q.get("kind") === "episodes") {
    const id = Number(q.get("id"));
    if (!Number.isInteger(id) || id <= 0) return new Response("bad id", { status: 400 });
    /* 🆕 T792 — `src=imdb`: الشبكةُ نفسُها بتقييم IMDb لكلِّ حلقة (أحمد ٦ ديسمبر «١أ ٢أ ٣أ») */
    return q.get("src") === "imdb" ? episodesImdbImage(locale, id) : episodesImage(locale, id);
  }

  const [profile, follows, followStats, summary, episodes, watchedMovies, ratings, favs, animeFlags] =
    await Promise.all([
      getProfile(),
      getFollows(),
      getFollowStats(user.id).catch(() => null),
      getWatchSummary(),
      getAllWatchedEpisodes(),
      getWatchedMovies(),
      getMyRatings(),
      getProfileFavorites(user.id).catch(() => []),
      getMyAnimeFlags().catch(() => new Map<string, boolean>()),
    ]);

  /* 🆕 **بطاقاتُ هويّة الأعمال** (D-720) — نداءٌ واحدٌ مجمَّعٌ يغذّي
     «ذوقك» كلَّها، **بلا نداء TMDB وقتَ الرسم** (درسُ D-649). */
  const metas = await getTitleMetaFor(
    follows.map((f) => ({ media_type: f.media_type, tmdb_id: f.tmdb_id })),
  ).catch(() => new Map());

  const movies = watchedMovies.length;
  const episodeCount = episodes.length;

  // دقائق الحلقات من الملخّص إن وُجد وإلا من زمن كل حلقة (افتراضي ٤٥)، ثم
  // **نضيف دقائق الأفلام الفعلية** — كانت البطاقة تُسقط الأفلام من الوقت
  const episodeMinutes =
    summary?.reduce((a, r) => a + (r.minutes ?? 0), 0) ??
    episodes.reduce((a, e) => a + (e.runtime ?? 45), 0);
  const minutes = episodeMinutes + watchedMovieMinutes(watchedMovies);
  const hours = Math.round(minutes / 60);
  const days = Math.floor(hours / 24);

  const [arabic, latin] = await Promise.all([
    /* 🔴 🆕 **والخطُّ العربيُّ صار Tajawal لا Cairo** (D-720) — **عطلٌ
       في satori لا في الخطّ**: `Cairo` تنهار على تسلسلٍ عربيٍّ بعينه
       (شين ثمّ نون في آخر الكلمة: «أكشن») بـ`codePointAt` على
       `undefined` — **وهو أوّلُ نوعٍ في مكتبة أحمد**، فكانت البطاقةُ
       ستسقط بـ500 لحظةَ شحنها. 📏 **وقِيس محلّيّاً على أربعة خطوط**:
       Cairo تسقط · Noto Sans Arabic تسقط في كلِّ كلمة · **IBM Plex
       Sans Arabic وTajawal تنجحان** — واختير Tajawal لأنه هندسيٌّ
       يقارب Cairo. ⚠️ **والتطبيقُ نفسُه يبقى على Cairo**: العطلُ في
       مولّد الصور وحدَه، **ولا يُغيَّر خطُّ منتجٍ كامل لعلّةِ سطحٍ واحد.**
       🆕 (أحمد ٢٦ نوفمبر «س١٠ أ») والتطبيقُ صار Tajawal وPoppins، فالصورةُ بخطّيه هو: Tajawal الثقيل وPoppins للّاتينيّ (`ogFonts`). */
    readFile(join(process.cwd(), "public/fonts/Tajawal-800.ttf")),
    readFile(join(process.cwd(), "public/fonts/Poppins-700.ttf")),
  ]);

  const name = profile?.nickname?.trim() || profile?.username || "Loopz";
  /* 🔴 **الوقتُ الكبيرُ أرقامٌ كبيرةٌ ووحداتٌ صغيرة، مركَّباً يدويّاً**:
     satori يقيس الكلمةَ العربيّة بأشكال حروفها المنفصلة ويرسمها
     موصولةً — ففي «يوم» بحجم ٨٠ فراغٌ داخليٌّ فاضح (قِيس بصناديق
     ملوّنة). الوحدةُ تُشتقّ من مفاتيح القاموس نفسِها (بلا مفتاحٍ
     جديد)، وصِغَرُها يبتلع الخطأ. */
  const dayUnit = t.days(9).replace(/[0-9٠-٩,\s]/g, "");
  const hourUnit = t.hours(9).replace(/[0-9٠-٩,\s]/g, "");
  /* ⚖️ D-709: **الأيّامُ وحدَها** — والبطاقةُ تتبع الصفحةَ (D-697):
     **رقمان لشيءٍ واحدٍ بوجهين يفترقان.** */
  const timeParts: { v: string; u: string }[] =
    days >= 1
      ? [{ v: String(days), u: dayUnit }]
      : [{ v: String(hours), u: hourUnit }];
  if (rtl) timeParts.reverse();

  /* D-698: خاناتُ أحمد الأربع — كما في صفحة الإحصائيات حرفاً */
  const shows = follows.filter((f) => f.media_type === "tv").length;
  /* ⚖️ 🆕 **والخانةُ الرابعةُ تعدّ كلَّ تقييم** (D-715 — لحاقٌ بـD-708):
     **كانت تعدّ ذواتِ النصِّ وحدَها والصفحةُ تعدّ الكلَّ** — **ورقمان
     بقاعدتين تحت اسمٍ واحدٍ أخطرُ من رقمٍ خاطئ**، لأن كليهما صحيحٌ في
     موضعه فلا يكشفهما إلّا من نظر إلى الاثنين معاً. */
  const reviewCount = ratings.length;
  const strip: ShareStripCell[] = [
    { icon: "tv", value: String(shows), label: t.statsCellShows },
    { icon: "film", value: String(movies), label: t.statsCellMoviesWatched },
    { icon: "play", value: episodeCount.toLocaleString("en-US"), label: t.statsCellEpisodesWatched },
    { icon: "comment", value: String(reviewCount), label: t.statsCellComments },
  ];

  /* 🆕 **الخلفيّةُ والوجهُ الشخصيُّ يُجلبان هنا لا داخل satori** (D-715):
     **المحرّكُ يجلب الروابطَ بنفسِه، وفشلُ جلبٍ واحدٍ يُسقط الصورةَ
     كلَّها بـ500** (عقيدةُ D-697) — **فنجلبُها نحن ونبتلع فشلَها**:
     ما وصل يُرسم، وما لم يصل يُترك، **والبطاقةُ تخرج في الحالين.** */
  const posterPaths = trioPosterPaths(
    favoriteTrio(favs, (f) => animeFlags.get(`${f.media_type}-${f.tmdb_id}`) === true),
  );
  const [posters, avatar] = await Promise.all([
    Promise.all(posterPaths.map((p) => dataUrl(posterUrl(p, "w342")))).then((a) =>
      a.filter((x): x is string => !!x),
    ),
    dataUrl(profile?.avatar_url ?? null),
  ]);

  /* ===== 🆕 «ذوقك» — بالحساب نفسِه الذي ترسمه الصفحة (D-720) ===== */
  const { topGenres, genreTags, bySlug } = tallyGenres(
    follows.map((f) => f.genres ?? null),
    locale,
  );
  const taste = buildTaste({
    keys: follows.map((f) => ({
      media_type: f.media_type,
      tmdb_id: f.tmdb_id,
      poster: f.poster_path,
      genreIds: f.genres ?? null,
    })),
    metas,
    bySlug,
    genreTags,
    topGenres,
    t,
    locale,
  });

  /* **وصورُ الخانات تُجلب هنا كذلك** (عقيدةُ `dataUrl` أعلاه): ستُّ
     خاناتٍ × ثلاث صور — **وما لم يصل يُترك، فتخرج الخانةُ بلا خلفيّةٍ
     لا بلا بطاقة.** ⚠️ **والثمنُ يُقال**: نحوُ ٢٢ صورةً في التوليدة
     الواحدة، **والتوليدةُ تقع بضغطة مشاركةٍ لا في كلِّ فتحة.** */
  const cellDefs: { title: string; note?: string; rows: { name: string; value: string; unit?: string }[]; paths: string[] }[] =
    taste
      ? [
          {
            title: t.tasteGenres,
            rows: taste.genres.map((g) => ({ name: g.name, value: `${g.pct}%` })),
            paths: taste.posters.genres,
          },
          {
            title: t.tasteYears,
            rows: taste.decades.map((x) => ({ name: x.label, value: `${x.pct}%` })),
            paths: taste.posters.decades,
          },
          {
            title: t.tasteLanguages,
            rows: taste.languages.map((x) => ({
              name: x.name,
              ...worksParts(x.titles, t, locale),
            })),
            paths: taste.posters.languages,
          },
          {
            title: t.tasteDiversity,
            rows: taste.countries.map((x) => ({
              name: x.name,
              ...worksParts(x.titles, t, locale),
            })),
            paths: taste.posters.countries,
          },
          {
            title: t.tasteDirectors,
            rows: taste.directors.map((x) => ({
              name: x.name,
              ...worksParts(x.titles, t, locale),
            })),
            paths: taste.posters.directors,
          },
          {
            title: t.tasteActors,
            rows: taste.actors.map((x) => ({
              name: x.name,
              ...worksParts(x.titles, t, locale),
            })),
            paths: taste.posters.actors,
          },
        ].filter((c) => c.rows.length > 0)
      : [];

  const tasteCells: ShareTasteCell[] = await Promise.all(
    cellDefs.map(async (c) => ({
      title: c.title,
      ...(c.note ? { note: c.note } : {}),
      rows: c.rows,
      images: (await Promise.all(c.paths.map((u) => dataUrl(u)))).filter(
        (x): x is string => !!x,
      ),
    })),
  );

  /* 🆕 **النبذةُ سطرٌ واحدٌ مقصوص** (D-715): **الصفحةُ تقصّها بسطرين
     (`line-clamp`) ولا `line-clamp` في satori** — **وقصٌّ بالحروف
     يقارب قصَّ الصفحة ولا يدّعي مطابقتَه.** */
  const bio = (profile?.bio ?? "").trim();

  /* 🆕 الذيلُ الواحد (أحمد ٢٧ نوفمبر): أيقونةُ لوبز وشعارُه · loopztv.com · «إحصائياتي» */
  const statsFooter = await shareFooter({ width: 1080 - 96, height: 96, cta: rtl ? "إحصائياتي" : "My stats", icon: "chart", rtl });
  return new ImageResponse(
    (
      <ShareCard
        footer={statsFooter}
        rtl={rtl}
        name={name}
        followers={
          followStats ? t.suggestFollowers(followStats.followers) : null
        }
        bio={bio ? clip(bio, 64) : null}
        timeParts={timeParts}
        /* 🆕 **والمدى يُقال كما تقوله الصفحة** (D-700) — والبطاقةُ دائماً
           «كلُّ الأوقات»، **فتُكتب ولا تُفترض.** */
        watchLine={`${t.statWatchTime} · ${t.statsAllTime}`}
        headline={t.shareHeadline}
        strip={strip}
        posters={posters}
        avatar={avatar}
        /* 🆕 **وهويّتُه تخرج معه** (D-792): **القرصُ والختمُ من الحكم
           الواحد في `plan.ts`** (D-145) — **ومجّانيٌّ غيرُ موثَّقٍ لا
           يحمل شيئاً**، وهو الصدق. */
        tier={isPartner(profile) ? "partner" : isPlus(profile) ? "plus" : null}
        founder={isFounder(profile)}
        verified={isVerified(profile)}
        tasteTitle={taste ? t.analysisTaste : null}
        themesLabel={t.tasteThemes}
        themes={taste?.themes ?? []}
        tasteCells={tasteCells}
      />
    ),
    {
      /* ⚖️ 🆕 **قياسٌ طوليٌّ لا عرضيّ** (D-720): **الصفحةُ عمودٌ
         والعرضيُّ لا يحمل عموداً** — و`ShareCard` تشارك ملفَّ صورةٍ
         عبر واجهة النظام لا رابطاً بمعاينة، **فالنسبةُ حرّة**
         (و`og:image` لها مسارُها الخاصّ بنسبتها القديمة).
         📏 **و١٦٢٠ لا ١٩٢٠**: قِيس على الرسم المحلّيّ أن المحتوى ينتهي
         عند ~١٥٨٠، **وذيلٌ أسودُ ثلثُ الصورة يُقرأ صورةً مقصوصةً خطأً.** */
      width: 1080,
      height: 1800,
      fonts: [
        // عائلتان لا واحدة: المحرّك يختار خطاً واحداً لكل اسم عائلة، فلو
        // سمّيناهما باسم واحد ضاعت الأرقام والحروف اللاتينية مربّعاتٍ فارغة
        { name: "App", data: arabic, weight: 700, style: "normal" },
        { name: "AppLatin", data: latin, weight: 700, style: "normal" },
      ],
      headers: {
        // الصورة تتغيّر مع كل حلقة يؤشّرها صاحبها، فلا تُخزَّن على الحافة
        "Cache-Control": "private, max-age=0, must-revalidate",
      },
    },
  );
}

/** قصٌّ بالحروف مع نقاطٍ — أقربُ ما يُشبه `line-clamp` في صورة */
function clip(s: string, max: number): string {
  return s.length <= max ? s : `${s.slice(0, max - 1).trimEnd()}…`;
}


/* ================= 🆕 بطاقةُ «شارك تقريرك» (D-810) ================= */

/**
 * **صورةُ مدّةٍ بعينها** — «تقريرك · أغسطس ٢٠٢٦».
 *
 * 🔒 **والقفلُ هنا لا في الزرِّ وحدَه**: **زرُّ المشاركة لا يُرسم لغير
 * المشترك** (D-809)، **لكنّ رابطاً يُكتب باليد يتخطّى زرّاً غائباً** —
 * **وبابٌ حارسُه في الواجهة ليس بباب.** ⚖️ **وهذا يسدّ ثغرةً أوسعَ من
 * ثغرةِ المعاينة المُعلَنة في D-809**: تلك قيمٌ في DOM صفحته،
 * **وهذه صورةٌ كاملةٌ تُولَّد وتُشارَك.**
 *
 * ⚖️ **ولا رقمَ يُحسب هنا**: `buildPeriodStats` هي المحرّك — **الصفحةُ
 * والصورةُ يقرآن الدالّةَ نفسَها بالمنطقة الزمنيّة نفسِها** (D-806)،
 * **فلا تقول صورةٌ عن أغسطس ما لا تقوله صفحتُه** (D-797).
 *
 * ⚠️ **وحدُّ الجلب ثلاثةُ ملصقاتٍ ووجهٌ واحد** — **أربعُ صورٍ لا اثنتان
 * وعشرون** (بطاقةُ الإحصائيات)، **والتوليدةُ تقع بضغطةِ مشاركةٍ لا في
 * كلِّ فتحة.**
 */
async function reportImage(rawPeriod: string | null, locale: Locale, rtl: boolean, t: Dict) {
  const profile = await getProfile();
  /* 🆕 T540 — التقريرُ للجميع (أحمد ٢٤ نوفمبر): الحارسُ يسأل `hasFullStats` فيبقى حيث كان إن عاد القرار */
  if (!hasFullStats(profile)) return new Response("plus required", { status: 403 });

  const period = rawPeriod ? asStatsPeriod(rawPeriod) : "month";
  const tz = asTimeZone(profile?.timezone);
  const stats = await buildPeriodStats(period, 0, locale, tz);
  /* **ولا صورةَ لمدّةٍ فارغة** — **بطاقةٌ تقول صفراً تُشارَك مرّةً
     واحدةً ثمّ لا تُشارَك** (D-063: الغيابُ يُقال غياباً، ولا يُزيَّن). */
  if (stats.empty) return new Response("nothing to share", { status: 409 });

  const [arabic, latin] = await Promise.all([
    readFile(join(process.cwd(), "public/fonts/Tajawal-800.ttf")),
    readFile(join(process.cwd(), "public/fonts/Poppins-700.ttf")),
  ]);

  const top = stats.topTitles.slice(0, 3);
  const [posters, avatar] = await Promise.all([
    Promise.all(top.map((x) => dataUrl(posterUrl(x.poster, "w342")))),
    dataUrl(profile?.avatar_url ?? null),
  ]);

  const strip: ShareStripCell[] = [
    /* **الخاناتُ الثلاثُ هي خاناتُ الصفحة حرفاً** (`ReportView`) —
       **ورابعةٌ تُخترع للصورة تجعلها سطحاً آخر** (درسُ D-720). */
    /* 🆕 T620 (س٧٠ «ب») — الرقمُ فوق عنوانٍ معرَّفٍ ثابت: «الحلقات · الأفلام · الأيام المتتالية» يصحّ مع كلِّ عدد («1 أيام» و«2 فيلم» لا) */
    { icon: "play", value: num(stats.episodes, locale), label: rtl ? "الحلقات" : "Episodes" },
    { icon: "film", value: num(stats.movies, locale), label: rtl ? "الأفلام" : "Movies" },
    { icon: "check", value: num(stats.streak, locale), label: rtl ? "الأيام المتتالية" : "Day streak" },
  ];

  const lead = reportLead(stats, locale);
  /* 🆕 T620 (س٧٠ — لقطةُ أحمد: «‎.اليوم» مقلوبة وفراغٌ واسعٌ بين الكلمات) — **العربيُّ في الصورة مشكَّلٌ مساراتٍ** (`shapedText`، علاجُ
     T530 نفسُه): satori يقيس الكلمةَ العربيّةَ حروفاً منفصلةً فيوسّع الفراغ، ويرسم النقطةَ في غير جهتها. سطرُ «وقت المشاهدة» وعناوينُ
     الشريط وجملةُ المعدّل («في اليوم ساعة و48 دقيقة») صورٌ ضيّقةٌ على قدر ما فيها؛ والإنجليزيّةُ على حالها */
  const leadTail = lead?.plain.includes("—") ? `— ${lead.plain.split("—")[1].replace(/\.$/, "").trim()}` : null;
  const shaped = rtl
    ? await (async () => {
        const tight = async (text: string, size: number, color: string, dir: "rtl" | "ltr" = "rtl") => {
          const o = { size, lineHeight: 1.2, maxLines: 1, color, dir, face: "app" as const };
          const wide = await shapedText(text, { ...o, width: 1000 });
          const width = Math.max(1, wide.used + 2);
          const fit = await shapedText(text, { ...o, width });
          return { src: fit.src, width, height: fit.height };
        };
        const [watch, labels, lead] = await Promise.all([
          tight(t.statWatchTime, 28, "#C9C9C9"),
          Promise.all(strip.map((c) => tight(c.label, 26, "#C9C9C9"))),
          stats.dailyAvgMin > 0
            ? Promise.all(
                /* وذيلُ «— ومعظمُها مسلسلات» إن قاله سطرُ الصفحة (`reportLead`): الصورةُ تقول ما تقوله الصفحة (D-810)، بلا النقطة */
                [...dailyLineAr(stats.dailyAvgMin), ...(leadTail ? [{ kind: "ar" as const, text: leadTail }] : [])].map(async (p) => ({
                  img: await tight(p.text, 34, "#F7F7F7", p.kind === "num" ? "ltr" : "rtl"),
                  glue: "glue" in p && !!p.glue,
                })),
              )
            : Promise.resolve(null),
        ]);
        return { watch, strip: labels, lead };
      })()
    : undefined;

  /* 🆕 الذيلُ الواحد: «تقريري» مكانَ «Join now!» */
  const reportFooter = await shareFooter({ width: 1080 - 96, height: 96, cta: rtl ? "تقريري" : "My report", icon: "chart", rtl });
  return new ImageResponse(
    (
      <ReportShareCard
        footer={reportFooter}
        rtl={rtl}
        title={rtl ? "تقريرك" : "Your Report"}
        range={statsRange(period, 0, locale, tz).label}
        name={profile?.nickname?.trim() || profile?.username || "Loopz"}
        avatar={avatar}
        /* T540 — المجّانيُّ صار يولّدها: الشارةُ شارتُه الحقيقيّة لا «plus» مفترضة */
        tier={isPartner(profile) ? "partner" : isPlus(profile) ? "plus" : null}
        founder={isFounder(profile)}
        verified={isVerified(profile)}
        time={hm(stats.minutes, locale)}
        watchLine={t.statWatchTime}
        /* **والفرقُ يُرسم إن صدق وحدَه** — حارسُ D-805 في `periodStats` */
        delta={
          stats.deltaPct === null
            ? null
            : `${stats.deltaPct >= 0 ? "+" : ""}${num(stats.deltaPct, locale)}%`
        }
        deltaUp={(stats.deltaPct ?? 0) >= 0}
        lead={lead ? { avg: lead.avg, plain: lead.plain } : null}
        shaped={shaped}
        daysActive={stats.activeDays}
        daysTotal={stats.range.days}
        daysLabel={rtl ? "أيّام" : "days"}
        strip={strip}
        topLabel={top.length > 0 ? (rtl ? "الأكثر مشاهدة" : "Most watched") : null}
        top={top.map((x, i) => ({
          /* 🔴 **والاسمُ يُقصّ عند مصدره** (D-810، من الرسم المحلّيّ):
             **عنوانٌ طويلٌ يفيض عن عموده إلى جاره** — **و`line-clamp`
             لا وجودَ لها في satori**، **والالتفافُ في صفٍّ معكوسٍ ينزل
             إلى غير موضعه.** **فالقصُّ هنا حيث تُعرف اللغةُ والمقاس.** */
          title: clip(x.title, 18),
          time: hm(x.minutes, locale),
          poster: posters[i] ?? null,
        }))}
      />
    ),
    {
      /* 📏 **١٧٠٠ مقيسةٌ لا مخمَّنة**: **أطولُ الحالات الإنجليزيّة
         ١٥٠٧px محتوىً + ١١٢ حشوةً = ١٦١٩** — **والعربيّةُ أقصرُ فتتوسّط**
         (`justify-content: center`)، **وذيلٌ أسودُ يُقرأ صورةً مقصوصة.**
         🆕 ١٧٦٠: الذيلُ الواحد (`shareFooter`، ٩٦) أطولُ من سطر `loopztv.com` الذي حلّ محلّه بنحو ٦٠ — فأطولُ الحالات ~١٦٨٠ */
      width: 1080,
      height: 1760,
      fonts: [
        { name: "App", data: arabic, weight: 700, style: "normal" },
        { name: "AppLatin", data: latin, weight: 700, style: "normal" },
      ],
      headers: { "Cache-Control": "private, max-age=0, must-revalidate" },
    },
  );
}

/**
 * 🆕 **«حصاد 2026»** — الأرقامُ من `buildPeriodStats("year")` نفسِه الذي ترسمه صفحةُ الإحصائيات بمدّة «السنة» (لا سطحان يقولان عن
 * السنة رقمين، D-797)، والبطاقةُ في `lib/yearCard`. سنةٌ فارغةٌ لا صورةَ لها (`409`) كالتقرير.
 */
async function yearImage(locale: Locale, scope: "year" | "all" | "month" = "year", offset = 0) {
  const profile = await getProfile();
  if (!hasFullStats(profile)) return new Response("plus required", { status: 403 });
  const tz = asTimeZone(profile?.timezone);
  /* 🆕 T767 — بطاقةُ حصاد الشهر بأرقام القصّة نفسِها: بلا الحلقات المعلَّمة دفعةً واحدة */
  const month = scope === "month";
  const stats = await buildPeriodStats(scope, month ? offset : 0, locale, tz, undefined, { harvest: month });
  if (stats.empty) return new Response("nothing to share", { status: 409 });

  /* 🆕 T767 — الشهرُ: أربعةُ أعمالٍ بالاسم والملصق بقاعدة لوبز (الأجنبيُّ بملصقه الإنجليزيّ) — والأوّلُ اسمُه في السطر تحت الصفة */
  const top = stats.topTitles.filter((x) => x.poster).slice(0, month ? 4 : 8);
  const arts = month ? await Promise.all(top.map((x) => cardArt(x))) : null;
  const [posters, avatar] = await Promise.all([
    /* 🆕 T872 — ملصقُ الصدارة يُرسم بعرض ٢٧٦ فيحتاج w500؛ والبقيّةُ صغيرةٌ على w342 */
    Promise.all(top.map((x, i) => dataUrl(posterUrl(arts?.[i]?.poster ?? x.poster, month && i === 0 ? "w500" : "w342")))),
    dataUrl(profile?.avatar_url ?? null),
  ]);
  const hours = Math.round(stats.minutes / 60);
  /* 🆕 كلُّ الأوقات بالأيّام («128 يوماً» في القصّة) — والساعاتُ إن لم يبلغ يوماً */
  const days = scope === "all" ? Math.floor(stats.minutes / 1440) : 0;
  const shows = stats.titles - stats.movies;
  /* 🆕 T845 — الشهرُ (أحمد ٨ ديسمبر: «٢٠ ساعة حلقتان ٧ أيام … ماهي واضحة، خلها مسلسل فلم مراجعة»): **عددُ المسلسلات والأفلام
     والمراجعات** — رقمٌ دائماً فوق عنوانٍ معرَّفٍ ثابت يصحّ مع كلِّ عدد («المسلسلات · الأفلام · المراجعات»)، لا «حلقتان» كلمةً
     كبيرةً بلا رقمٍ في وسط الصفّ. الصفرُ يسقط كما كان */
  const monthStats = month
    ? [
        { n: shows, unit: locale === "en" ? "Shows" : "المسلسلات" },
        { n: stats.movies, unit: locale === "en" ? "Movies" : "الأفلام" },
        { n: (await monthReviewCount(stats.range)) ?? 0, unit: locale === "en" ? "Reviews" : "المراجعات" },
      ]
        .filter((x) => x.n > 0)
        .map((x) => ({ value: num(x.n, "en"), unit: x.unit }))
    : null;
  const raw: { n: number; w: Parameters<typeof countedUnit>[1] }[] = month
    ? []
    : [
    days > 0
      ? { n: days, w: { one: "يوم واحد", two: "يومان", few: "أيام", many: "يوم", hundred: "يوم", en1: "day", enN: "days" } }
      : { n: hours, w: { one: "ساعة واحدة", two: "ساعتان", few: "ساعات", many: "ساعة", hundred: "ساعة", en1: "hour", enN: "hours" } },
    { n: shows, w: { one: "مسلسل واحد", two: "مسلسلان", few: "مسلسلات", many: "مسلسل", hundred: "مسلسل", en1: "show", enN: "shows" } },
    { n: stats.movies, w: { one: "فيلم واحد", two: "فيلمان", few: "أفلام", many: "فيلم", hundred: "فيلم", en1: "movie", enN: "movies" } },
  ];
  const personaInput = { genres: stats.taste.genres, animePct: stats.mix.find((m) => m.key === "anime")?.pct ?? 0, thin: stats.taste.thin };
  const persona = month
    ? harvestPersona({ ...personaInput, topArtistWorks: stats.taste.artists[0]?.works ?? 0 }, locale, "month")
    : yearPersona(personaInput, locale, scope);
  /* 🆕 T767 — «… والهيبة في الصدارة»: سطرُ الحكم تحت الصفة (مراجعةُ خبير المحتوى: الحكمُ أكبرُ من الرقم) */
  /* «في الصدارة» للأوّل حقّاً — قبل إسقاط ما لا ملصقَ له (المراجعةُ المستقلّة) */
  const first = stats.topTitles[0];
  const lead = month && first ? (first.key === top[0]?.key ? arts?.[0]?.title : (await cardArt(first)).title) || first.title : "";
  /* 🆕 T845 — «في الصدارة» سطرٌ والعنوانُ سطرٌ (لا جملةٌ واحدةٌ تخلط الاتّجاهين) */
  const leadLine = month && lead ? { label: locale === "en" ? "Top title" : "في الصدارة", title: lead } : undefined;
  const el = await yearCardElement({
    locale,
    year: scope === "all" ? null : stats.range.from.getUTCFullYear(),
    /* 🆕 T744 — حصادُ الشهر: الوسمُ وكلمةُ الذيل «حصاد نوفمبر» والجملةُ «شهري في لوبز» — البطاقةُ نفسُها بكلماتٍ أخرى */
    month: scope === "month" ? monthName(stats.range.from.getUTCMonth(), locale) : undefined,
    name: profile?.hide_name ? (profile?.username ?? "Loopz") : profile?.nickname?.trim() || profile?.username || "Loopz",
    username: profile?.username ?? null,
    avatar,
    persona,
    top: leadLine,
    /* 🆕 T872 — الأوّلُ حقّاً هو ملصقُ الصفّ الأوّل وقد وصل ⇒ يُرسم كبيراً تحت «في الصدارة» */
    leadPoster: !!(month && first && first.key === top[0]?.key && posters[0]),
    posters: posters.filter((p): p is string => !!p),
    /* لا خانةَ صفر: ما لم يُشاهَد منه شيءٌ لا يُرسم */
    stats: monthStats ?? raw.filter((x) => x.n > 0).map((x) => countedUnit(x.n, x.w, locale)),
    /* 🆕 T845 — بثيم صاحبها (أحمد «١أ»): الحصادُ والسنةُ وكلُّ الأوقات بطاقةٌ واحدة */
    ink: inkOfTheme(profile?.theme),
  });
  return new ImageResponse(el, {
    ...YEAR_CARD,
    headers: { "Cache-Control": "private, no-store" },
  });
}

/**
 * 🆕 **حصاد 2026 — صورُ صفحات القصّة** (`yearPages`): الأرقامُ من `buildPeriodStats("year")` نفسِه الذي ترسمه القصّةُ والصفحة، و«مسلسلُ
 * سنتك» و«أكثرُ ما أحببت» من `storyTitles` (الاسمُ بقاعدة لوبز وتقييمُك) — فلا تقول الصورةُ غيرَ ما في القصّة. الحارسُ حارسُ البطاقة.
 */
async function yearPageImage(locale: Locale, kind: "time" | "top" | "taste" | "loved") {
  const profile = await getProfile();
  if (!hasFullStats(profile)) return new Response("plus required", { status: 403 });
  const tz = asTimeZone(profile?.timezone);
  const stats = await buildPeriodStats("year", 0, locale, tz);
  if (stats.empty) return new Response("nothing to share", { status: 409 });
  const frame = {
    locale,
    year: stats.range.from.getUTCFullYear(),
    name: profile?.hide_name ? (profile?.username ?? "Loopz") : profile?.nickname?.trim() || profile?.username || "Loopz",
    username: profile?.username ?? null,
    avatar: await dataUrl(profile?.avatar_url ?? null),
  };
  let page: YearPage;
  if (kind === "time") {
    page = { kind, minutes: stats.minutes, months: stats.buckets.map((b) => ({ label: b.label, minutes: b.minutes })) };
  } else if (kind === "taste") {
    const persona = yearPersona({ genres: stats.taste.genres, animePct: stats.mix.find((m) => m.key === "anime")?.pct ?? 0, thin: stats.taste.thin }, locale);
    page = { kind, persona, genres: stats.taste.genres.map((g) => ({ name: g.name, pct: g.pct })) };
  } else {
    const st = await storyTitles("year", locale, tz);
    if (kind === "top") {
      const t = st.top[0];
      if (!t) return new Response("nothing to share", { status: 409 });
      /* T602 — الثاني والثالث للمنصّة كما في الشاشة (q30 «ب») */
      const rest = st.top.slice(1, 3);
      const [poster, ...restPosters] = await Promise.all([dataUrl(posterUrl(t.poster_path, "w500")), ...rest.map((x) => dataUrl(posterUrl(x.poster_path, "w342")))]);
      page = { kind, title: t.title, poster, episodes: t.episodes, minutes: t.minutes, movie: t.kind === "movie", next: rest.map((x, i) => ({ title: x.title, poster: restPosters[i] ?? null, minutes: x.minutes })) };
    } else {
      if (!st.loved.length) return new Response("nothing to share", { status: 409 });
      const posters = await Promise.all(st.loved.map((x) => dataUrl(posterUrl(x.poster_path, "w185"))));
      page = { kind, items: st.loved.map((x, i) => ({ title: x.title, poster: posters[i] ?? null, rating: x.rating ?? 0 })) };
    }
  }
  return new ImageResponse(await yearPageElement(frame, page), {
    ...YEAR_CARD,
    headers: { "Cache-Control": "private, no-store" },
  });
}

const UNITS = {
  ep: { one: "حلقة واحدة", two: "حلقتان", few: "حلقات", many: "حلقة", hundred: "حلقة", en1: "episode", enN: "episodes" },
  tv: { one: "مسلسل واحد", two: "مسلسلان", few: "مسلسلات", many: "مسلسل", hundred: "مسلسل", en1: "show", enN: "shows" },
  mv: { one: "فيلم واحد", two: "فيلمان", few: "أفلام", many: "فيلم", hundred: "فيلم", en1: "movie", enN: "movies" },
  work: { one: "عملٌ آخر", two: "عملان آخران", few: "أعمالٍ أخرى", many: "عملٍ آخر", hundred: "عملٍ آخر", en1: "more title", enN: "more titles" },
};

/**
 * 🆕 **بطاقةُ سجلّ المشاهدة** («ن٥ ب»، `lib/historyCard`): البطلُ أكثرُ عملٍ دقائقَ بعد ما أُخفي، ثمّ رفٌّ من أربعة، ثمّ الباقي
 * باسمه («اذكر اسمه بالضبط»): واحدٌ أو اثنان باسميهما، وما زاد عددٌ بتمييزه. مدّةٌ فارغةٌ لا صورةَ لها (`409`).
 */
/* T602 — صورةُ سجلّ المشاهدة (تُشارَك من «حصيلة الأسبوع» في الرئيسيّة) تبقى بمعدودها القديم فوق المئة (أحمد: «ماعدا الكادرات مثل
   الرئيسية والبروفايل»)؛ وغيرُها بقاعدة النحو */
const FLAT = { flatHundreds: true } as const;

async function historyImage(locale: Locale, period: HistoryPeriod, hide: Set<string>) {
  const profile = await getProfile();
  const tz = asTimeZone(profile?.timezone);
  const { range, titles: all } = await historyTitles(period, locale, tz);
  const titles = all.filter((x) => !hide.has(x.key));
  if (!titles.length) return new Response("nothing to share", { status: 409 });
  const en = locale === "en";

  const [hero, ...others] = titles;
  const shelfRaw = others.slice(0, 4);
  const after = others.slice(4);
  const [ratings, avatar, heroArtInfo, ...shelfArt] = await Promise.all([
    myRatingsFor(titles.slice(0, 7).map((x) => ({ tmdbId: x.tmdbId, mediaType: x.mediaType }))),
    dataUrl(profile?.avatar_url ?? null),
    cardArt(hero),
    ...shelfRaw.map(cardArt),
  ]);
  const restNames = after.length && after.length <= 2 ? await Promise.all(after.map((x) => cardArt(x).then((a) => a.title))) : [];
  const [heroArt, ...shelfPosters] = await Promise.all([
    dataUrl(posterUrl(heroArtInfo.poster, "w780")),
    ...shelfArt.map((a) => dataUrl(posterUrl(a.poster, "w342"))),
  ]);
  const work = (x: (typeof titles)[number], title: string, poster: string | null): HistoryCardWork => ({
    title,
    poster,
    episodes: x.episodes,
    movie: x.mediaType === "movie",
    rating: ratings.get(x.key) ?? null,
  });
  const rest = !after.length
    ? null
    : restNames.length
      ? en
        ? `And ${restNames.join(" & ")}`
        : /* «و» تلتصق بالاسم العربيّ وتنفصل عن اللاتينيّ — «وLost» كانت تُرسم «Lostو» (كلمةٌ بخطّين تُقلب أجزاؤها) */
          restNames.map((n) => (/[\u0600-\u06FF]/.test(n) ? `و${n}` : `و ${n}`)).join(" ")
      : (() => {
          const u = countedUnit(after.length, UNITS.work, locale, FLAT);
          return en ? `And ${after.length} ${u.unit}` : `و${u.value ?? ""} ${u.unit}`.replace("و ", "و");
        })();

  const episodes = titles.reduce((n, x) => n + x.episodes, 0);
  const movies = titles.filter((x) => x.mediaType === "movie").length;
  const shows = titles.length - movies;
  const stats = [
    { n: episodes, w: UNITS.ep },
    { n: shows, w: UNITS.tv },
    { n: movies, w: UNITS.mv },
  ]
    .filter((x) => x.n > 0)
    .map((x) => countedUnit(x.n, x.w, locale, FLAT));

  const el = await historyCardElement({
    locale,
    month: period === "month",
    range,
    name: profile?.nickname?.trim() || profile?.username || "Loopz",
    username: profile?.username ?? null,
    avatar,
    heroArt,
    hero: work(hero, heroArtInfo.title, null),
    shelf: shelfRaw.map((x, i) => work(x, shelfArt[i]?.title ?? x.title, shelfPosters[i] ?? null)),
    rest,
    stats,
    workLine: (w) => {
      if (w.movie) return en ? "Movie" : "فيلم";
      const u = countedUnit(w.episodes, UNITS.ep, locale, FLAT);
      return u.value ? `${u.value} ${u.unit}` : u.unit;
    },
  });
  return new ImageResponse(el, { ...HISTORY_CARD, headers: { "Cache-Control": "private, no-store" } });
}

/** 🆕 T782 — أقلُّ ما تُرسم له البطاقة: ثلاثُ حلقاتٍ مقيّمة (الزرُّ في التطبيق لا يظهر قبلها، وهذا حارسُ من ينادي المسارَ مباشرةً) */
/* 🆕 T923 (أحمد ١١ ديسمبر: «يقدر يشارك تقييمه حتى لو قيّم حلقة») — حلقةٌ واحدةٌ تكفي لبطاقة «رأيي حلقة حلقة» (كانت ثلاثاً) */
const EPISODE_CARD_MIN = 1;

/**
 * 🆕 T792 — **«تقييم IMDb حلقة حلقة»**: بطاقةُ `episodesImage` نفسُها، وأرقامُ الخانات تقييمُ IMDb لكلِّ حلقة (`seasonImdbRatings` —
 * طلبُ OMDb لكلِّ موسم مخبّأٌ يوماً، وهو الرقمُ الأصفر في صفحة الحلقة). لا تحتاج تقييماتي: من لم يقيّم شيئاً يشاركها أيضاً.
 * - حلقةٌ بلا رقمٍ في IMDb خانةٌ فارغة لا صفر؛ ومسلسلٌ لا يُرسم له رقمٌ واحد (لا معرّف IMDb) ⇒ `409`.
 * - موسمٌ عاد `null` («لا نعرف» — حصّةٌ نفدت أو مهلة، D-1554) ⇒ `503`: لا بطاقةَ عامّةً بموسمٍ فارغٍ كذباً.
 * - أوّلُ خمسة عشر موسماً وحدها (`IMDB_CARD_SEASONS`): البطاقةُ لا تسع أكثرَ من خمسة عشر سطراً، فلا تُحرق حصّةُ OMDb على ما لن يُرسم
 *   (مراجعةُ الوكيل: «سيمبسونز» ٣٦ طلباً لخمسة عشر موسماً)؛ وحدُّ عشرِ بطاقاتٍ في الدقيقة لكلِّ حساب.
 * - المتوسّطُ والعددُ من الخانات المرسومة لا من مفاتيح OMDb؛ ومسلسلٌ يعدّ حلقاتِه في TMDB متّصلةً عبر المواسم (الموسمُ الثاني يبدأ
 *   بـ١٣) تُنقل أرقامُ OMDb (من ١ في كلِّ موسم) إلى عدِّه.
 */
const IMDB_CARD_SEASONS = 15;
async function episodesImdbImage(locale: Locale, tvId: number) {
  const [profile, tv, imdbId] = await Promise.all([getProfile(), getTv(tvId).catch(() => null), tvImdbIdStrict(tvId).catch(() => null)]);
  if (!tv) return new Response("not found", { status: 404 });
  if (!allow(`share:imdb:${profile?.id ?? "anon"}`, 10, 60_000)) return new Response("rate limited", { status: 429 });
  const aired = airedPerSeason(tv);
  const first = firstEpisodeOf(tv);
  const seasons = (tv.seasons ?? [])
    .map((s) => ({ season_number: s.season_number, aired: aired.get(s.season_number) ?? 0, first_episode: first.get(s.season_number) ?? 1 }))
    .filter((s) => s.season_number > 0 && s.aired > 0)
    .slice(0, IMDB_CARD_SEASONS);
  const perSeason = await Promise.all(seasons.map((s) => seasonImdbRatings(imdbId, s.season_number).catch(() => null)));
  if (perSeason.some((x) => x === null)) return new Response("imdb unavailable", { status: 503 });
  const ratings = new Map<string, number>();
  seasons.forEach((s, i) => {
    const eps = Object.entries(perSeason[i] ?? {}).filter(([, r]) => typeof r === "number" && r > 0);
    const maxEp = Math.max(0, ...eps.map(([ep]) => Number(ep)));
    /* عدٌّ متّصلٌ في TMDB (أوّلُ الموسم > ١) وعدُّ OMDb من ١ يسعه الموسم ⇒ تُزاح أرقامُ OMDb إلى عدِّ TMDB */
    const shift = s.first_episode > 1 && maxEp <= s.aired ? s.first_episode - 1 : 0;
    for (const [ep, r] of eps) ratings.set(`${s.season_number}:${Number(ep) + shift}`, r);
  });
  /* لا «شاهدت» هنا: البطاقةُ عن المسلسل لا عنّي — خانةٌ بلا رقمٍ إطارٌ فارغ */
  const rows = episodeMapRows(seasons, new Set(), ratings);
  const rated = rows.flatMap((r) => r.cells).filter((c) => c.state === "rated" && c.rating != null);
  if (!rated.length) return new Response("no imdb ratings", { status: 409 });
  const total = rows.reduce((n, r) => n + r.cells.length, 0);
  const avg = rated.reduce((a, c) => a + (c.rating ?? 0), 0) / rated.length;
  const a = await loopzArt({ tmdbId: tvId, mediaType: "tv", title: null, posterPath: tv.poster_path }).catch(() => null);
  const art = { title: a?.title || tv.name, poster: a?.posterPath ?? tv.poster_path };
  const [avatar, poster] = await Promise.all([dataUrl(profile?.avatar_url ?? null), dataUrl(posterUrl(art.poster, "w342"))]);
  const en = locale === "en";
  /* «63 حلقة · المتوسط 8.7»: المعدودُ بعدد المجموع كبطاقة تقييمي */
  const of = en ? `${total} ${total === 1 ? "episode" : "episodes"}` : total === 1 ? "حلقة واحدة" : total === 2 ? "حلقتان" : `${total} ${total >= 3 && total <= 10 ? "حلقات" : "حلقة"}`;
  const line = en ? `${of} · Average ${avg.toFixed(1)}` : `${of} · المتوسط ${avg.toFixed(1)}`;
  const el = await episodeCardElement({
    locale,
    name: profile?.nickname?.trim() || profile?.username || "Loopz",
    username: profile?.username ?? null,
    avatar,
    poster,
    title: art.title,
    line,
    rows,
    source: "imdb",
  });
  return new ImageResponse(el, { ...EPISODE_CARD, headers: { "Cache-Control": "private, no-store" } });
}

/**
 * 🆕 T782 — **بطاقةُ «رأيي في … حلقة حلقة»** (`lib/episodeCard`): مواسمُ العمل المبثوثة، وما شاهدتُه منها، وتقييماتي لحلقاته
 * (`episode_ratings_of` — صفوفي وحدي). الاسمُ والملصقُ بقاعدة لوبز (`cardArt`): الإنجليزيُّ إلّا العربيَّ الأصل.
 */
async function episodesImage(locale: Locale, tvId: number) {
  const [profile, tv, watched, mine] = await Promise.all([getProfile(), getTv(tvId).catch(() => null), getWatchedForShow(tvId), getEpisodeRatings(tvId)]);
  if (!tv) return new Response("not found", { status: 404 });
  const ratings = new Map<string, number>();
  for (const r of mine.values()) if (typeof r.rating === "number") ratings.set(`${r.season_number}:${r.episode_number}`, r.rating);
  if (ratings.size < EPISODE_CARD_MIN) return new Response("not enough ratings", { status: 409 });
  const aired = airedPerSeason(tv);
  const first = firstEpisodeOf(tv);
  const seasons = (tv.seasons ?? []).map((s) => ({ season_number: s.season_number, aired: aired.get(s.season_number) ?? 0, first_episode: first.get(s.season_number) ?? 1 }));
  const rows = episodeMapRows(seasons, watched, ratings);
  const total = rows.reduce((n, r) => n + r.cells.length, 0);
  const seen = rows.reduce((n, r) => n + r.cells.filter((c) => c.state !== "unwatched").length, 0);
  const a = await loopzArt({ tmdbId: tvId, mediaType: "tv", title: null, posterPath: tv.poster_path }).catch(() => null);
  const art = { title: a?.title || tv.name, poster: a?.posterPath ?? tv.poster_path };
  const [avatar, poster] = await Promise.all([dataUrl(profile?.avatar_url ?? null), dataUrl(posterUrl(art.poster, "w342"))]);
  const en = locale === "en";
  /* «41 من 63 حلقة»: المعدودُ بعدد المجموع — حلقات من ٣ إلى ١٠، وحلقة لما سواه */
  const of = en ? `${total} ${total === 1 ? "episode" : "episodes"}` : total === 1 ? "حلقة واحدة" : total === 2 ? "حلقتين" : `${total} ${total >= 3 && total <= 10 ? "حلقات" : "حلقة"}`;
  const line = en ? `Watched ${seen} of ${of} · Rated ${ratings.size}` : `شاهدت ${seen} من ${of} · قيّمت ${ratings.size}`;
  const el = await episodeCardElement({
    locale,
    name: profile?.nickname?.trim() || profile?.username || "Loopz",
    username: profile?.username ?? null,
    avatar,
    poster,
    title: art.title,
    line,
    rows,
  });
  return new ImageResponse(el, { ...EPISODE_CARD, headers: { "Cache-Control": "private, no-store" } });
}

