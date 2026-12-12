// TMDB API client (v3). Requires TMDB_API_KEY in the environment.
// Server-only: never expose the key to the browser.

import { exactByTitle, normTitle, pickByTitle, titleMatches } from "@/core/nameMatch";
/* 🆕 T786 — `cache` الذي يعمل في مسارات الـAPI أيضاً (`requestCache.ts`)؛ خارجها هو `cache` من React نفسُه */
import { cache } from "@/lib/requestCache";
import { applyLoopzNames, applyOfficialNames, collectEnglish, collectEnglishPosters, missingEnglish, applyOriginalNames } from "@/core/loopzNames";
import { cookies } from "next/headers";
import { normalizeTerm, type MediaType } from "@/core/media";
import { NO_ROLE, type WorkRole } from "@/core/personWorks";
import { REGION_COOKIE, DEFAULT_REGION, normalizeRegion, regionChain } from "@/core/region";
import { gauge, op } from "@/lib/reqTrace";
import { getCache, waitUntil } from "@vercel/functions";
import { AIRING_TTL_MS, airingSoon, createTextMemo, sharedEligible, sharedRead, sharedWrite, tmdbCacheKey, type SharedStore } from "@/lib/tmdbShared";
import { lengthMatches } from "@/core/browse";
import { airedLagSeason, settleAiredFromSeason } from "@/core/progress";
import { directedFilms, isAnthology, isFeature, pickDirector } from "@/core/directors";

export {
  IMG,
  posterUrl,
  backdropUrl,
  profileUrl,
  titleOf,
  yearOf,
  GENRES,
  genreName,
} from "@/core/media";
export type { MediaType } from "@/core/media";

const BASE = "https://api.themoviedb.org/3";

// لغة بيانات TMDB تتبع لغة الواجهة **من مصدرها نفسه** (getLocale):
// الكوكي ثم لغة الجهاز. كانت هذه الدالة تسقط عند غياب الكوكي إلى العربية
// مباشرةً بينما تسقط الواجهة إلى Accept-Language — فمن جهازُه إنجليزيٌّ
// ولم يحفظ اختياراً صريحاً كان يرى واجهةً إنجليزية بعناوين عربية
// (بلاغ أحمد بلقطة الشاشة، D-072). حقيقةٌ واحدة للّغة لا اثنتان.
async function tmdbLanguage(): Promise<string> {
  try {
    const { getLocale } = await import("@/lib/locale");
    return (await getLocale()) === "en" ? "en-US" : "ar-SA";
  } catch {
    return "ar-SA";
  }
}

/**
 * بلد المشاهدة من الكوكي — يُقرأ هنا مباشرةً كما تُقرأ اللغة أعلاه.
 *
 * كل دالّةٍ تسأل TMDB عن التوفّر تبدأ من بلد المستخدم لا من ثابتٍ مكتوب،
 * لأن جواب «أين أشاهده» بلا بلدٍ ليس جواباً.
 */
async function watchRegion(): Promise<string> {
  try {
    const store = await cookies();
    return normalizeRegion(store.get(REGION_COOKIE)?.value);
  } catch {
    return DEFAULT_REGION;
  }
}

/* ================= صمود TMDB (جولة أداء ٢٠ أغسطس) =================

   سجلّات الإنتاج كانت تحمل ECONNRESET وsocket errors متقطّعة من TMDB،
   وكلُّ واحدةٍ كانت ترمي فوراً — فيسقط قسمٌ (أو صفحةٌ في المسار الذي لا
   يلتقط) بسبب عطلٍ عابرٍ كان سيصلح نفسه بمحاولةٍ ثانية. ثلاثةُ صمّامات،
   كلُّها داخل `tmdb()` وحدها فلا يتغيّر مستدعٍ واحد:

   ١) **مهلة**: نداءٌ بلا سقفٍ يحبس الرسم كلَّه خلف اتصالٍ معلّق —
      و`AbortSignal.timeout` يقطعه ويحوّله إلى خطأٍ قابلٍ للمحاولة.
   ٢) **محاولةٌ ثانية واحدة، للقابل وحده**: أعطال الشبكة و5xx و429 فقط.
      4xx حقيقيٌّ (عملٌ محذوف، مفتاحٌ خاطئ) يُرمى فوراً — إعادةُ سؤالٍ
      جوابُه «لا» ضغطٌ بلا أمل. والفاصل ٢٥٠م.ث + عشوائيةٌ صغيرة حتى لا
      تعيد موجةُ طلباتٍ متزامنةٌ نفسَها في اللحظة نفسها (retry storm).
   ٣) **آخرُ جوابٍ صالح**: خريطةٌ في ذاكرة الدالّة (بياناتُ كتالوج عامّة،
      لا شيءَ شخصيٌّ فيها) تُجيب حين تفشل كلُّ المحاولات — فبياناتٌ عمرها
      ساعاتٌ خيرٌ من قسمٍ فارغ. سقفُها يمنع نموّ الذاكرة.

   ورابعٌ: **دمجُ الطلبات المتزامنة** — عشرُ بطاقاتٍ تسأل عن العمل نفسِه
   في اللحظة نفسِها تدفع رحلةً واحدة. (كاشُ fetch في Next يغطّي أغلب هذا،
   لكنه لا يدمج المتوازيَين حين يكون الكاش بارداً.) */

/* ⚖️ 🆕 D-1118 — **المحاولةُ الأولى ٢٥٠٠ لا ٥٠٠٠** (أحمد بتسجيل: صفحةُ عملٍ هيكلٌ ستَّ ثوانٍ ومواسمُ لا تظهر).
   ردُّ TMDB السليم دون نصف ثانية؛ **اتصالٌ عالقٌ هو ما يأكل المهلةَ كلَّها** ثمّ تنجح الثانية — فالمهلةُ
   الأولى ثمنُ كلِّ تعليقةٍ لا ثمنُ الردِّ البطيء. الثانيةُ باقيةٌ ٨٠٠٠ فحجّةُ D-580 («بياناتُها هي الصفحة،
   والانتظارُ أصدقُ من صفحةٍ فارغة») قائمة: أسوأُ حالةٍ ~١١ث لا ~١٣٫٥ث، وأشيعُها ~٣ث لا ~٦ث. */
const TMDB_TIMEOUT_MS = 2500;
const TMDB_RETRY_TIMEOUT_MS = 8000;
/* 🆕 **وسقفُ الرفّ أقصر، بلا محاولةٍ ثانية** (D-580، بموافقة أحمد على
   توصية تقرير D-579): **مهلةُ الانتظار تُشتقّ من قيمة ما تنتظره.**
   رفوفُ الرئيسية و«اكتشف» اختياريّةٌ بتعريفها — `railGuard` يُسقط
   الناقصَ و«آخرُ جوابٍ صالح» أدناه يسدّ الفراغ — **فانتظارُ ٥ ثوانٍ ثم
   محاولةٌ ثانيةٌ بـ٨ (أسوأُ حالةٍ ١٣٫٥ث مع التراجع) يشتري ما نحن
   مستعدّون لإسقاطه مجّاناً.** وقد رُصدت حيّاً صفحةٌ قشرتُها وصلت في
   ٢٤٧م.ث وبثُّها توقّف ٥٫٣ث خلف نداءِ رفٍّ واحدٍ يعيد المحاولة.
   **وصفحةُ العمل تبقى على ٥٠٠٠/٨٠٠٠** (صارت ٢٥٠٠/٨٠٠٠ — D-1118) — بياناتُها هي الصفحة،
   والانتظارُ هناك أصدقُ من صفحةٍ فارغة. */
const TMDB_RAIL_TIMEOUT_MS = 2000;
/* 🆕 D-1338 — **قراءةُ الجسم بمهلتها هي، لا بمهلة `fetch` وحدَها.** ١٠ أكتوبر ٢٠٢٦: `/api/v1/discover/lists` علّق
   ٣٠٠ث وأثرُ D-1336 سمّى النداء — `res.json()` بعد رأسٍ ناجحٍ لا يعود أبداً، و`AbortSignal.timeout` لا يقطعه.
   أُعيد محلّيّاً بلا كودنا: في Node 22 (undici 6) جسمٌ **مضغوطٌ** تنتهي قراءتُه عند لحظة المهلة يترك الوعدَ معلّقاً
   — لا ينجح ولا يفشل (١٤–٢١ من ٤٠ في كلِّ تشغيل؛ صفرٌ من ١٦٠ في Node 24؛ صفرٌ بلا ضغط). الإصلاحُ من أصله نقلُ
   المشروع إلى Node 24 (`engines`). **وهذا الحارسُ لِما بعده**: نداءٌ لا ينتهي يحبس — عبر `inFlight` المشتركة — كلَّ
   طلبٍ يسأل السؤالَ نفسَه في النسخة حتى يقطعها Vercel، فـ«النداءُ ينتهي دائماً» شرطٌ نضمنه نحن لا المنصّة.
   ⚖️ **المهلةُ نفسُها زائدَ سماح**: إشارةُ `fetch` تسبق في الحال السليمة فيبقى السلوكُ (والخطأ) كما كان؛ هذا
   المؤقّتُ لا يتكلّم إلّا حين تسكت هي. */
const TMDB_GRACE_MS = 250;
/** الوعدُ نفسُه بسقفٍ زمنيّ: إن لم ينتهِ في `ms` رُفض بـ`TimeoutError` ونودي `onLate` (لتحرير ما يمكن تحريرُه) */
function deadline<T>(p: Promise<T>, ms: number, what: string, onLate?: () => void): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const h = setTimeout(() => {
      reject(new DOMException(`TMDB ${what} timed out`, "TimeoutError"));
      try {
        onLate?.();
      } catch {
        /* لا شيء */
      }
    }, ms);
    p.then(
      (v) => {
        clearTimeout(h);
        resolve(v);
      },
      (e) => {
        clearTimeout(h);
        reject(e);
      },
    );
  });
}

/* 🆕 T950 (البند ٩) — ذاكرتا النسخة والمشتركة أمام الشبكة (`tmdbShared.ts`): بعد الإصدار لا يعيد كلُّ طلبٍ مئاتِ الرحلات */
const textMemo = createTextMemo();
let sharedStore: SharedStore | null | undefined;
function shared(): SharedStore | null {
  if (sharedStore !== undefined) return sharedStore;
  try {
    sharedStore = getCache({ namespace: "loopz" }) as unknown as SharedStore;
  } catch {
    sharedStore = null;
  }
  return sharedStore;
}

const LAST_GOOD_LIMIT = 400;
const lastGood = new Map<string, unknown>();
const inFlight = new Map<string, Promise<unknown>>();
/* D-1336 — متى بدأ كلُّ نداءٍ مشترك: عددُها وعمرُ أقدمها يُكتبان مع سطر الطلب البطيء. نداءٌ مشتركٌ لا ينتهي يحبس
   كلَّ طلبٍ يسأل السؤالَ نفسَه في هذه النسخة — والرقمُ يقول هل هذا ما يحدث. */
const inFlightSince = new Map<string, number>();
gauge("tmdbShared", () => {
  let oldest = 0;
  const now = Date.now();
  for (const t of inFlightSince.values()) oldest = Math.max(oldest, now - t);
  return `${inFlight.size}/${oldest}`;
});

function rememberGood(key: string, value: unknown) {
  // الأقدم يخرج أولاً — إعادة الإدخال تجدّد الموضع
  if (lastGood.has(key)) lastGood.delete(key);
  lastGood.set(key, value);
  if (lastGood.size > LAST_GOOD_LIMIT) {
    const oldest = lastGood.keys().next().value;
    if (oldest !== undefined) lastGood.delete(oldest);
  }
}

/** خطأٌ تُجدى معه محاولةٌ ثانية: شبكة/مهلة (لا status) أو 5xx أو 429 */
function retryable(status: number | null): boolean {
  return status === null || status === 429 || status >= 500;
}

/** وضعُ الأسماء يُقرأ كما تُقرأ اللغة أعلاه: من الطلب نفسِه، وخارجَ طلبٍ يسقط إلى الافتراض */
async function titleModeNow(): Promise<string> {
  try {
    const { getTitleMode } = await import("@/lib/locale");
    return await getTitleMode();
  } catch {
    return "loopz";
  }
}

/**
 * 🆕 T678 — **الأسماءُ العربيّةُ الرسميّة** (قرارُ أحمد ١ ديسمبر ٢٠٢٦ «١ أ ٢ أ»، T677): تُقرأ كما يُقرأ وضعُ الأسماء — استيرادٌ
 * متأخّر (الملفُّ `server-only` وهذا يُستورد من أماكن كثيرة)، وأيُّ فشلٍ خريطةٌ فارغة: الاسمُ الإنجليزيُّ جوابٌ صحيح.
 * القراءةُ نفسُها مخبَّأةٌ في ذاكرة الخادم ٣٠ ثانية (`officialNames.ts`) — فعشراتُ نداءات `tmdb()` في الطلب لا تكلّف شيئاً.
 */
async function officialNow(): Promise<ReadonlyMap<string, string>> {
  try {
    const { getOfficialNames } = await import("@/lib/officialNames");
    return await getOfficialNames();
  } catch {
    return new Map();
  }
}

/* مساراتٌ لا صفوفَ أعمالٍ في ردِّها — لا تُسأل مرّتين ولا تُنسخ (D-1266). ما لم يُذكر هنا يُعامل كأنّ
   فيه أعمالاً: نداءٌ زائدٌ مخبَّأ ساعةً أهونُ من اسمٍ فات تصحيحُه. `combined_credits` ليست منها عمداً. */
const NO_WORKS =
  /\/(videos|images|credits|external_ids|release_dates|content_ratings|alternative_titles|translations|keywords|watch\/providers)$|\/season\/|^\/person\/\d+$|^\/search\/(person|keyword)$|^\/genre\/|^\/configuration/;

/**
 * 🆕 D-1266 — **بابُ TMDB يصحّح أسماءَ الأعمال في وضع «Loopz»** (الافتراض): كلُّ عملٍ بالإنجليزيّة والعربيُّ
 * بأصله. الحجّةُ في `core/loopzNames.ts`.
 *
 * - **لغةٌ مطلوبةٌ صراحةً** (`params.language`: النشرةُ بلغتين، الملصقُ الاحتياطيّ، السيرة) ⇒ لا يُمسّ الردّ.
 * - **الواجهةُ إنجليزيّة** ⇒ الردُّ إنجليزيٌّ أصلاً؛ يُردّ العملُ العربيُّ إلى أصله وحدَه، بلا نداءٍ ثانٍ.
 * - **الواجهةُ عربيّة** ⇒ النداءُ نفسُه بـ`en-US` **بالتوازي** (لا يزيد الانتظار) وتؤخذ منه الأسماء؛ الوصفُ
 *   والمواسمُ والحلقاتُ تبقى عربيّة. النداءان مخبَّآن ساعةً ومشتركان بين كلِّ القرّاء. وإن سقط الإنجليزيُّ
 *   بقي الردُّ العربيُّ كما هو — اسمٌ بلغةٍ أخرى أهونُ من قسمٍ فارغ (D-063).
 * - 🆕 D-1275 — **«الاسم الأصلي»** ⇒ الأصلُ من الصفِّ نفسِه (`applyOriginalNames`)، بلا نداءٍ ثانٍ.
 * - **«حسب لغة التطبيق» و«الكتابة الصوتيّة»** ⇒ كما كانتا حرفاً.
 */
/** أقصى ما يُسأل عنه فرادى في ردٍّ واحد (D-1267) */
const LOOPZ_FILL_LIMIT = 20;

/**
 * 🆕 D-1551 — **مفتاحُ طولِ العمل في معاملات `/discover`** — خاصٌّ بنا لا يصل TMDB. وُضع في المعاملات لا في توقيعٍ
 * جديد لأنّ كلَّ صفٍّ مُصفّى يبني استعلامه بـ`discoverParams` — فيمرّ الطولُ في كلِّ الطرق القائمة بلا لمسها واحدةً
 * واحدة، ونقطةُ التصفية واحدةٌ هنا.
 */
const LEN_PARAM = "loopz_len";
/** تفاصيلُ متوازيةٌ بسقف — صفحةُ `/discover` عشرون عملاً، ونداؤها مخبَّأٌ ساعةً كسائر النداءات */
const LEN_CONCURRENCY = 8;

async function filterByLength<T>(data: T, spec: string, rail: boolean): Promise<T> {
  const rows = (data as { results?: SearchResult[] })?.results;
  if (!Array.isArray(rows) || !rows.length) return data;
  const keep: boolean[] = new Array(rows.length).fill(false);
  let next = 0;
  const worker = async () => {
    while (next < rows.length) {
      const i = next++;
      try {
        /* اللغةُ ثابتةٌ إنجليزيّة: الأرقامُ لا لغةَ لها، ومفتاحٌ واحدٌ للتخبئة بين القرّاء بلغتين */
        const d = await tmdbRaw<{ number_of_seasons?: number; number_of_episodes?: number }>(`/tv/${rows[i].id}`, { language: "en-US" }, rail);
        keep[i] = lengthMatches(spec, d.number_of_seasons, d.number_of_episodes);
      } catch {
        /* تفاصيلُ لم تصل ⇒ لا نعرف طولَه ⇒ لا يُعرض: الفلترُ وعدٌ، وعملٌ بطولٍ مجهولٍ ليس جوابَه */
        keep[i] = false;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(LEN_CONCURRENCY, rows.length) }, worker));
  return { ...(data as object), results: rows.filter((_, i) => keep[i]) } as T;
}

async function tmdb<T>(
  path: string,
  params: Record<string, string> = {},
  rail = false,
): Promise<T> {
  if (params[LEN_PARAM] !== undefined) {
    const { [LEN_PARAM]: spec, ...rest } = params;
    const data = await tmdb<T>(path, rest, rail);
    return path === "/discover/tv" ? filterByLength(data, spec, rail) : data;
  }
  if (params.language || NO_WORKS.test(path)) return tmdbRaw<T>(path, params, rail);
  const mode = await titleModeNow();
  if (mode === "original") return applyOriginalNames(await tmdbRaw<T>(path, params, rail));
  /* 🆕 T678 — «حسب لغة التطبيق» في الواجهة العربيّة: الاسمُ الرسميُّ يسبق ترجمةَ مساهمي TMDB. والصوتيّةُ تبقى كما هي */
  if (mode === "localized" && (await tmdbLanguage()) !== "en-US") {
    const [raw, official] = await Promise.all([tmdbRaw<T>(path, params, rail), officialNow()]);
    return applyOfficialNames(raw, official);
  }
  if (mode !== "loopz") return tmdbRaw<T>(path, params, rail);
  if ((await tmdbLanguage()) === "en-US") return applyLoopzNames(await tmdbRaw<T>(path, params, rail), null);
  /* 🆕 T678 — الخريطةُ تُقرأ مع النداءين بالتوازي — لا تزيد الانتظار */
  const [own, en, official] = await Promise.all([
    tmdbRaw<T>(path, params, rail),
    tmdbRaw<unknown>(path, { ...params, language: "en-US" }, rail).catch(() => null),
    officialNow(),
  ]);
  const english = en ? collectEnglish(en) : new Map<string, string>();
  /* 🆕 T768 — والملصقاتُ من الردّ الإنجليزيّ نفسِه: بلا نداءٍ زائد */
  const posters = en ? collectEnglishPosters(en) : new Map<string, string>();
  /* 🔴 D-1267 — الردّان مخبَّآن كلٌّ على حدة، فقد يحمل العربيُّ عملاً ليس في الإنجليزيّ (قائمةٌ تغيّرت بين
     التخبئتين): يُسأل عنه وحدَه. السقفُ يحمي حين يسقط النداءُ الإنجليزيُّ كلُّه؛ ما بعده يبقى باسمه.
     🆕 T678 — وما له اسمٌ رسميٌّ لا يُسأل عن إنجليزيّه: لن يُعرض */
  const missing = missingEnglish(own, english)
    .filter((w) => !official.has(w.key))
    .slice(0, LOOPZ_FILL_LIMIT);
  if (missing.length)
    await Promise.all(
      missing.map(async (w) => {
        try {
          const d = await tmdbRaw<{ title?: string; name?: string; poster_path?: string | null }>(`/${w.kind === "m" ? "movie" : "tv"}/${w.id}`, { language: "en-US" }, rail);
          const name = w.kind === "m" ? d.title : d.name;
          if (name && name.trim()) english.set(w.key, name);
          if (d.poster_path) posters.set(w.key, d.poster_path);
        } catch {
          /* يبقى باسمه في الردّ — اسمٌ بلغةٍ أخرى أهونُ من قسمٍ فارغ */
        }
      }),
    );
  return applyLoopzNames(own, english, official, posters);
}

async function tmdbRaw<T>(
  path: string,
  params: Record<string, string> = {},
  /** نداءُ رفٍّ اختياريّ؟ سقفٌ قصيرٌ بلا محاولةٍ ثانية (الحجّة عند الثوابت) */
  rail = false,
): Promise<T> {
  const key = process.env.TMDB_API_KEY;
  if (!key) throw new Error("TMDB_API_KEY is not set");
  const url = new URL(`${BASE}${path}`);
  url.searchParams.set("api_key", key);
  url.searchParams.set("language", await tmdbLanguage());
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const href = url.toString();
  /* D-1336 — تسميةُ النداء في أثر الطلب: المسارُ واللغةُ وحدَهما (الاستعلامُ فيه المفتاحُ ونصُّ البحث) */
  const tag = `${path} ${url.searchParams.get("language")}`;

  /* 🆕 T950 — جوابٌ في ذاكرة النسخة (ساعة) ⇐ بلا رحلة. نصٌّ يُقرأ جديداً كلَّ مرّة: لا يشارك طلبان كائناً واحداً */
  const cacheKey = tmdbCacheKey(href);
  const memText = textMemo.get(cacheKey);
  if (memText !== undefined) {
    try {
      return JSON.parse(memText) as T;
    } catch {
      /* نصٌّ تالف — يسقط إلى الطريق المعتاد */
    }
  }
  const toShared = sharedEligible(path);

  // نفس السؤال وهو في الطريق؟ انتظر جوابه بدل رحلةٍ ثانية
  const pending = inFlight.get(href);
  if (pending) {
    const endJoin = op(`tmdb join ${tag}`);
    return (pending as Promise<T>).finally(endJoin);
  }

  const run = (async (): Promise<T> => {
    /* 🆕 T950 — ذاكرةُ Vercel المشتركة قبل الشبكة (تبقى بعد الإصدار)، بسقف ٣٥٠ms */
    if (toShared) {
      const endShared = op(`tmdb shared ${tag}`);
      const text = await sharedRead(shared(), cacheKey);
      endShared();
      if (text) {
        try {
          const json = JSON.parse(text) as T;
          textMemo.set(cacheKey, text);
          rememberGood(href, json);
          return json;
        } catch {
          /* تالف ⇐ الشبكة */
        }
      }
    }
    let lastError: unknown = null;
    const attempts = rail ? 1 : 2;
    for (let attempt = 0; attempt < attempts; attempt++) {
      let status: number | null = null;
      /* D-1336 — مرحلتان تُسجَّلان: من الإرسال إلى الرأس (وفيها طبقةُ التخبئة)، ثمّ قراءةُ الجسم */
      const endFetch = op(`tmdb fetch ${tag} #${attempt + 1}`);
      let endBody: (() => void) | null = null;
      try {
        const budget = rail ? TMDB_RAIL_TIMEOUT_MS : attempt === 0 ? TMDB_TIMEOUT_MS : TMDB_RETRY_TIMEOUT_MS;
        const started = Date.now();
        /* D-1338 — والرأسُ كذلك بسقفه: `fetch` هنا تمرّ بطبقة تخبئة Next قبل الشبكة (قفلٌ لكلِّ مفتاح)، والإشارةُ لا
           تغطّي الانتظارَ على ذلك القفل — رُصد محلّيّاً (Node 22) محاولةٌ ثانيةٌ تنتظره بلا نهاية خلف جسمٍ عالق. */
        const res = await deadline(
          fetch(href, {
            // Cache TMDB responses for an hour; content changes slowly.
            next: { revalidate: 3600 },
            signal: AbortSignal.timeout(budget),
          }),
          budget + TMDB_GRACE_MS,
          "fetch",
        );
        endFetch();
        status = res.status;
        if (res.ok) {
          endBody = op(`tmdb body ${tag} #${attempt + 1}`);
          /* 🆕 D-1339 — **جسمٌ لم يُقرأ عطلُ شبكةٍ لا حكمُ خادم**: الرأسُ قال 200 ثمّ انقطعت القراءة (مهلة، اتّصالٌ
             سقط، نصٌّ مبتور). كان `status` يبقى 200 فيعامَل الفشلُ كـ4xx — يخرج فوراً بلا محاولةٍ ثانية ولا «آخر
             جوابٍ صالح»، فتغيب سلسلةٌ من «القوائم» لأنّ نداءها صادف المهلة. من هنا الفشلُ بلا حالة ⇒ يسلك طريقَ
             فشل الشبكة نفسَه (محاولةٌ ثانيةٌ لغير الرفوف، ثمّ المحفوظ). */
          status = null;
          /* D-1338 — ما بقي من مهلة النداء + السماح (لا مهلةٌ جديدةٌ كاملة: الانتظارُ الكلّيُّ لا يطول) */
          const json = await deadline(res.json() as Promise<T>, Math.max(0, budget - (Date.now() - started)) + TMDB_GRACE_MS, "body", () => {
            /* الجسمُ مقفولٌ بقارئ `json()` فالإلغاءُ قد يُرفض — لا يهمّ، الوعدُ الذي ينتظره الطلبُ انتهى */
            res.body?.cancel().catch(() => {});
          });
          endBody();
          rememberGood(href, json);
          /* 🆕 T950 — يُحفظ نصّاً في النسخة، وفي المشتركة لما يصلح لها (بلا انتظار) */
          try {
            const text = JSON.stringify(json);
            /* ↪️ مراجعةُ T950 — قريبُ العرض: نصفُ ساعةٍ في النسخة ولا مشتركة */
            const soon = airingSoon(json, new Date().toISOString().slice(0, 10));
            textMemo.set(cacheKey, text, soon ? AIRING_TTL_MS : undefined);
            if (toShared && !soon) sharedWrite(shared(), cacheKey, text, waitUntil);
          } catch {
            /* جوابٌ لا يُكتب نصّاً — لا يُحفظ، والطلبُ يمضي */
          }
          return json;
        }
        lastError = new Error(`TMDB ${path} failed: ${res.status}`);
        if (!retryable(status)) throw lastError;
      } catch (e) {
        endFetch();
        endBody?.();
        lastError = e;
        // خطأٌ لا تنفع معه الإعادة (4xx) يخرج فوراً
        if (status !== null && !retryable(status)) throw e;
      }
      if (attempt < attempts - 1)
        await new Promise((r) => setTimeout(r, 250 + Math.random() * 250));
    }
    const stale = lastGood.get(href);
    if (stale !== undefined) return stale as T;
    throw lastError;
  })();

  inFlight.set(href, run);
  inFlightSince.set(href, Date.now());
  try {
    return await run;
  } finally {
    inFlight.delete(href);
    inFlightSince.delete(href);
  }
}

export interface SearchResult {
  id: number;
  media_type: MediaType | "person";
  title?: string;
  name?: string;
  poster_path: string | null;
  backdrop_path: string | null;
  overview: string;
  first_air_date?: string;
  release_date?: string;
  vote_average: number;
  /** تأكّدنا أن لا تقييم IMDb لهذا العمل — لا أنّ السؤال أخفق (D-172).
      وحدَه يسمح بعرض بديل TMDB. */
  imdb_absent?: boolean;
  /** عدد المصوّتين عالمياً — تُستخدم كعتبة حتى لا يتصدّر عمل بصوتين */
  vote_count?: number;
  popularity?: number;
  /** أرقام أنواع TMDB — تُستخدم لاستبعاد الرسوم من قوائم المسلسلات */
  genre_ids?: number[];
  origin_country?: string[];
  /** لغة العمل الأصلية (ISO 639-1) — تُصفّى بها القوائم الجاهزة محلياً */
  original_language?: string;
  /** العنوان بلغته الأصلية — يُطابَق في البحث إلى جانب المعروض */
  original_title?: string;
  original_name?: string;
  /** تقييم IMDb عبر OMDb — يُلحقه `withImdbRatings` بعد الجلب؛
      null = بحثنا فلم نجد، undefined = لم نبحث (لا شارة في الحالتين) */
  imdb_rating?: number | null;
  /** عدد أصوات IMDb — بلا هذا الرقم يعلو فيلمٌ بألف صوت على «الأب
      الروحي»، وهي علّة قوائمنا التي انتُقدت (D-132) */
  imdb_votes?: number | null;
}

export interface Episode {
  id: number;
  name: string;
  overview: string;
  episode_number: number;
  season_number: number;
  air_date: string | null;
  still_path: string | null;
  runtime: number | null;
  /**
   * تقييمُ الحلقة نفسِها — **يرسله TMDB منذ البداية ولم يكن يُقرأ**
   * (D-261، طلبُ أحمد: «وأخذت تقييم كذا»).
   * **واختياريٌّ لأنه كذلك في المصدر**: حلقةٌ لم يصوّت عليها أحد تعود
   * بصفر، وحقلٌ قد يغيب يُكتب غائباً — **حقلٌ يُسمّى كما تسمّيه الشبكة**
   * (D-167).
   */
  vote_average?: number;
  /** 🆕 D-1554 — عددُ أصوات الحلقة: شرطُ عرض `vote_average` بديلاً من IMDb (`episodeTmdbFallback`) */
  vote_count?: number;
  /**
   * 🆕 R58 — **نوعُ الحلقة كما يعلّمه TMDB**: `finale` نهايةُ موسم · `mid_season` توقّفُ منتصفه · `standard`.
   * أحمد ٢١ أكتوبر: «تيد لاسو ١٠ حلقات فقط ف خلص لا يجي عليه اون بريك» — **التاريخُ وحده لا يفرّق بين موسمٍ انتهى وموسمٍ
   * توقّف**، والفارقُ معلومةٌ في المصدر نفسِه. واختياريٌّ لأن حلقاتٍ قديمةً تعود بلا قيمة.
   */
  episode_type?: string | null;
}

export interface Season {
  id: number;
  name: string;
  season_number: number;
  episode_count: number;
  air_date: string | null;
  poster_path: string | null;
}

export interface TvDetails {
  id: number;
  name: string;
  /** 🆕 الاسمُ الأصليُّ — يرسله TMDB منذ البداية؛ للبحث في المنصّات (D-608) */
  original_name?: string;
  overview: string;
  poster_path: string | null;
  backdrop_path: string | null;
  first_air_date: string | null;
  last_air_date: string | null;
  number_of_seasons: number;
  number_of_episodes: number;
  episode_run_time: number[];
  genres: { id: number; name: string }[];
  vote_average: number;
  /** 🆕 T684 — عددُ المصوّتين: عتبةُ بديل TMDB في صفّ الأرقام (رقمٌ بصوتين لا يُعرض) */
  vote_count?: number;
  status: string;
  seasons: Season[];
  next_episode_to_air: Episode | null;
  last_episode_to_air: Episode | null;
  networks: { id: number; name: string; logo_path: string | null }[];
  origin_country?: string[];
  /**
   * 🆕 **بلدانُ الإنتاج** (D-562) — **يرسلها TMDB في تفاصيل العمل منذ
   * البداية ولم تكن تُقرأ** (D-261 من جهتها الثانية: حقلٌ موجودٌ لا
   * يُطلب ولا يُدفع ثمنُه).
   * ⚠️ **واختياريٌّ لأنه كذلك في المصدر** — **وحقلٌ قد يغيب يُكتب
   * غائباً** (D-167).
   */
  production_countries?: { iso_3166_1: string; name: string }[];
  /** 🆕 D-410 — لغةُ العمل الأصلية: تُرتّب بها «الأعمال المرتبطة» */
  original_language?: string;
}

export interface MovieDetails {
  id: number;
  title: string;
  /** 🆕 الاسمُ الأصليُّ — يرسله TMDB منذ البداية؛ للبحث في المنصّات (D-608) */
  original_title?: string;
  overview: string;
  poster_path: string | null;
  backdrop_path: string | null;
  release_date: string | null;
  runtime: number | null;
  genres: { id: number; name: string }[];
  vote_average: number;
  /** 🆕 T684 — عددُ المصوّتين: عتبةُ بديل TMDB في صفّ الأرقام (رقمٌ بصوتين لا يُعرض) */
  vote_count?: number;
  status: string;
  /** السلسلة التي ينتمي إليها الفيلم — مصدر «الأجزاء»، ويأتي في الاستجابة افتراضياً */
  belongs_to_collection?: {
    id: number;
    name: string;
    poster_path: string | null;
  } | null;
  /** معرّف IMDb (tt…) — جسر تقييمات OMDb (طلب أحمد: IMDb/طماطم) */
  imdb_id?: string | null;
  /** 🆕 **بلدُ المنشأ** (D-562) — **أحدثُ من `production_countries` في
      واجهة TMDB وقد يغيب**، **وهو الأصدقُ في اللهجة** فيتقدّم عليها. */
  origin_country?: string[];
  /**
   * 🆕 **بلدانُ الإنتاج** (D-562) — **يرسلها TMDB في تفاصيل العمل منذ
   * البداية ولم تكن تُقرأ** (D-261 من جهتها الثانية: حقلٌ موجودٌ لا
   * يُطلب ولا يُدفع ثمنُه).
   * ⚠️ **واختياريٌّ لأنه كذلك في المصدر** — **وحقلٌ قد يغيب يُكتب
   * غائباً** (D-167).
   */
  production_countries?: { iso_3166_1: string; name: string }[];
  /** 🆕 D-410 — لغةُ العمل الأصلية: تُرتّب بها «الأعمال المرتبطة» */
  original_language?: string;
}

export interface SeasonDetails {
  id: number;
  name: string;
  season_number: number;
  overview: string;
  poster_path: string | null;
  episodes: Episode[];
}

/**
 * ترتيب النتائج بجودة المطابقة لا بترتيب TMDB.
 *
 * ترتيب TMDB خليطٌ من التطابق والشعبية، فيتصدّر أحياناً عملٌ مغمور يحمل
 * الكلمة داخل عنوانه الطويل على عملٍ عنوانه هو الكلمة نفسها. السلّم هنا:
 * تطابقٌ تامّ، فبدايةٌ بالكلمة، فاحتواءٌ لها — والشعبية تفصل داخل الدرجة
 * الواحدة فقط لا فوقها. ويُقارَن العنوان المعروض والعنوان الأصلي معاً:
 * من يكتب «Breaking Bad» في واجهةٍ عربية يجب أن يجده وإن عُرض باسمٍ
 * عربي، والعكس.
 */
/* نداءُ رفٍّ — نفسُ القمع، بسياسة المهلة القصيرة. ⚠️ **ودمجُ الطلبات
   المتزامنة يتقاسم سياسةَ الواصل أوّلاً**: رفٌّ وصفحةُ عملٍ يسألان
   السؤالَ نفسَه في اللحظة نفسِها يأخذان جوابَ من سبق — مقبولٌ لأن
   الجواب واحد، والفارقُ سقفُ انتظارٍ لا صحّةُ بيانات. */
const railTmdb = <T,>(path: string, params: Record<string, string> = {}) =>
  tmdb<T>(path, params, true);

function matchScore(names: string[], term: string) {
  let best = 0;
  for (const n of names) {
    if (n === term) return 3;
    if (n.startsWith(term)) best = Math.max(best, 2);
    else if (n.includes(term)) best = Math.max(best, 1);
  }
  return best;
}

export async function searchMulti(query: string): Promise<SearchResult[]> {
  const raw = query.trim();
  if (!raw) return [];
  const data = await tmdb<{ results: SearchResult[] }>("/search/multi", {
    query: raw,
    include_adult: "false",
  });
  const rows = (data.results ?? []).filter(
    (r) => (r.media_type === "tv" || r.media_type === "movie") && r.poster_path,
  );

  const term = normalizeTerm(raw);
  if (!term) return rows;

  return rows
    .map((r, i) => ({
      r,
      i,
      score: matchScore(
        [r.title, r.name, r.original_title, r.original_name]
          .filter((n): n is string => !!n)
          .map(normalizeTerm),
        term,
      ),
    }))
    .sort(
      (a, b) =>
        b.score - a.score ||
        (b.r.popularity ?? 0) - (a.r.popularity ?? 0) ||
        // ترتيب TMDB يفصل عند تساوي كل شيء — لا ترتيبٌ عشوائي
        a.i - b.i,
    )
    .map((x) => x.r);
}

/**
 * 🆕 T746 — **المسلسلاتُ والأفلامُ كلٌّ في بحثه** (أحمد ٣ ديسمبر: عضوٌ بحث «Revenant» يريد المسلسلَ الكوريّ فوجد أفلاماً):
 * `/search/multi` عشرون صفّاً يتقاسمها الأشخاصُ والأفلامُ والمسلسلات، فاسمٌ مشهورٌ في الأفلام يدفع المسلسلَ خارج الصفحة. هنا
 * نداءان بالتوازي (لا يزيد الانتظار) فيصل من كلِّ نوعٍ عشرون، ثمّ الترتيبُ نفسُه (`matchScore` ثمّ الشهرة). `pages` صفحتان
 * حين يُصفّى بنوعٍ أو لغة — التصفيةُ تُسقط كثيراً فتحتاج بِركةً أوسع.
 */
export async function searchTitlesBoth(query: string, pages = 1): Promise<SearchResult[]> {
  const raw = query.trim();
  if (!raw) return [];
  const one = (path: "/search/tv" | "/search/movie", page: number) =>
    tmdb<{ results: SearchResult[] }>(path, { query: raw, include_adult: "false", ...(page > 1 ? { page: String(page) } : {}) })
      .then((d) => (d.results ?? []).map((r) => ({ ...r, media_type: (path === "/search/tv" ? "tv" : "movie") as MediaType })))
      .catch(() => [] as SearchResult[]);
  const calls: Promise<SearchResult[]>[] = [];
  for (let p = 1; p <= Math.max(1, Math.min(2, pages)); p++) calls.push(one("/search/tv", p), one("/search/movie", p));
  const seen = new Set<string>();
  const rows = (await Promise.all(calls)).flat().filter((r) => {
    const k = `${r.media_type}-${r.id}`;
    if (!r.poster_path || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  const term = normalizeTerm(raw);
  if (!term) return rows;
  return rows
    .map((r, i) => ({
      r,
      i,
      score: matchScore([r.title, r.name, r.original_title, r.original_name].filter((n): n is string => !!n).map(normalizeTerm), term),
    }))
    .sort((a, b) => b.score - a.score || (b.r.popularity ?? 0) - (a.r.popularity ?? 0) || a.i - b.i)
    .map((x) => x.r);
}

/**
 * 🆕 **مغلَّفةٌ بـ`cache()`** (D-844 · قاعدةُ D-470): **صار لها قارئان في
 * الطلب نفسِه** — جدارُ ملصقات `LandingHero` وشاشاتُ `LandingShowcase` —
 * **ونداءان لبِركةٍ واحدةٍ في صفحةٍ واحدة كلفةٌ بلا مقابل.** والتغليفُ
 * يُلغي التكرار داخل الطلب وحدَه، فلا يمسّ خبيئةَ `railTmdb` ولا مهلتَها.
 */
export const trending = cache(async function trending(): Promise<SearchResult[]> {
  const data = await railTmdb<{ results: SearchResult[] }>("/trending/all/week");
  return data.results.filter(
    (r) => (r.media_type === "tv" || r.media_type === "movie") && r.poster_path,
  );
});

/**
 * 🆕 **رائجُ اليوم** — `/trending/all/day`: أفلامٌ ومسلسلاتٌ (والأنمي منها) في ترتيبٍ واحد.
 *
 * **ولماذا دالّةٌ ثانيةٌ بجانب `trending()`**: تلك نافذتُها أسبوعٌ ولها قرّاؤها (الرئيسيّةُ وصفحةُ
 * الهبوط)، وهذه نافذتُها يومٌ بقرار أحمد لشاشة البحث — نافذتان لسؤالين، لا علَمٌ يقلب معنى الأولى.
 * **وبلا تفضيلاتِ المحتوى عمداً** («لا، لأنه ترند»): الرائجُ يُعرض كما هو، لا كما يفضّله القارئ.
 */
export async function trendingToday(): Promise<SearchResult[]> {
  const data = await railTmdb<{ results: SearchResult[] }>("/trending/all/day");
  /* D-1285 — والتوك شو والأخبار تسقط هنا أيضاً (قرارُه: «رائج ايه يشمله») — تعديلٌ على «بلا
     تفضيلاتٍ» أعلاه في هذه النقطة وحدَها: تفضيلاتُ القارئ ما زالت لا تمسّ الرائج. */
  return (data.results ?? []).filter(
    (r) => (r.media_type === "tv" || r.media_type === "movie") && r.poster_path && !isTalkOrNews(r),
  );
}

/**
 * 🆕 D-1442 — **الفنانون الرائجون اليوم** (`/trending/person/day`): ما تعرضه رقاقةُ «فنانون» في البحث قبل أن يُكتب حرف
 * (أحمد ١٦ أكتوبر: «إذا ضغطت الفلاتر القائمة تحت تتغيّر بناءً على الفلتر»). بلا صورةٍ لا يُعرض — كنتيجة البحث نفسِها.
 */
export async function trendingPeopleToday(): Promise<PersonResult[]> {
  const data = await railTmdb<{ results: PersonResult[] }>("/trending/person/day");
  return (data.results ?? []).filter((p) => p.profile_path);
}

// أخبار: أفلام قادمة قريباً + مسلسلات تُعرض حالياً
/**
 * أدنى ما يليق بصفّ «قادم قريباً».
 *
 * **بلاغ أحمد ٩ Aug: «خليه يعرض أقرب ١٠ أقل شي عشان يكون متناسق مع
 * البقية».** كان الصفّ يعرض ثلاث بطاقات بجانب صفوفٍ من عشرة وخمسين،
 * فيُقرأ عطلاً لا ندرة. والسبب أن `/movie/upcoming` و`/tv/on_the_air`
 * نافذتاهما فضفاضتان: أكثر ما تُرجعانه **قد صدر فعلاً**، فيسقط عند
 * تصفية «القادم فقط» ولا يبقى إلا نَفَر.
 */
const SOON_MIN = 12;

/**
 * يُكمل صفَّ «القادم» من `/discover` حين تقصّر النافذة الجاهزة.
 *
 * `/movie/upcoming` أفضل ما يُبدأ به لأنه **يعرف بلدك**: مواعيد دور
 * العرض تختلف بين البلدان، و`/discover` لا يعرفها. فنبدأ به ونكمل من
 * `discover` بترتيب الشعبية — أدقُّ ما نملك أوّلاً، ثم ما يملأ الصفّ.
 */
async function fillSoon(
  mediaType: MediaType,
  have: SearchResult[],
): Promise<SearchResult[]> {
  const today = new Date().toISOString().slice(0, 10);
  const future = have.filter((r) => ((r.release_date ?? r.first_air_date) ?? "") >= today);
  if (future.length >= SOON_MIN) return future;

  const more = await upcomingByFilter(mediaType, {} as DiscoverFilter).catch(
    () => [] as SearchResult[],
  );
  const seen = new Set(future.map((r) => r.id));
  for (const r of more) {
    if (seen.has(r.id)) continue;
    seen.add(r.id);
    future.push(r);
  }
  return future;
}

export async function upcomingMovies(): Promise<SearchResult[]> {
  const data = await railTmdb<{ results: SearchResult[] }>("/movie/upcoming", {
    region: await watchRegion(),
  });
  return fillSoon(
    "movie",
    data.results
      .filter((r) => r.poster_path)
      .map((r) => ({ ...r, media_type: "movie" as const })),
  );
}

/**
 * يُعرض الآن في دور السينما.
 *
 * TMDB تحصر النتيجة بمنطقة، والتوفّر يختلف بين البلدان — نبدأ ببلد
 * المستخدم ثم جيرانه ثم أمريكا حتى لا يعود القسم فارغاً لمن ليس في بلدٍ
 * مغطّى، والصفّ يسمّي البلد الذي أجاب عنه.
 */
export async function nowPlayingMovies(
  regions?: string[],
): Promise<{ region: string; results: SearchResult[] } | null> {
  const chain = regions ?? regionChain(await watchRegion());
  for (const region of chain) {
    try {
      const data = await railTmdb<{ results: SearchResult[] }>("/movie/now_playing", { region });
      const rows = (data.results ?? [])
        .filter((r) => r.poster_path)
        .map((r) => ({ ...r, media_type: "movie" as const }));
      if (rows.length) return { region, results: rows.slice(0, 15) };
    } catch {
      /* نجرّب المنطقة التالية */
    }
  }
  return null;
}

/**
 * 🆕 T512 — **بحثُ أفلامٍ بالاسم الإنجليزيّ لمطابقة قسم السينما**: الصالاتُ تكتب الاسمَ بالإنجليزيّة (أو بحروفٍ لاتينيّة
 * لاسمٍ عربيّ)، فالسؤالُ بالإنجليزيّة ثابتاً — ومفتاحُ تخبئةٍ واحدٌ للقارئين. المطابقةُ الصارمة عند المستدعي
 * (`pickCinemaMatch`): هذا يعيد المرشّحين فقط.
 */
export async function searchMovieTitles(
  query: string,
  year?: number,
): Promise<{ id: number; title?: string; original_title?: string; release_date?: string | null; popularity?: number }[]> {
  const q = query.trim();
  if (!q) return [];
  const params: Record<string, string> = { query: q, include_adult: "false", language: "en-US" };
  if (year) params.primary_release_year = String(year);
  const data = await railTmdb<{ results?: { id: number; title?: string; original_title?: string; release_date?: string | null; popularity?: number }[] }>(
    "/search/movie",
    params,
  );
  return data.results ?? [];
}

export async function airingTv(): Promise<SearchResult[]> {
  const data = await railTmdb<{ results: SearchResult[] }>("/tv/on_the_air");
  return fillSoon(
    "tv",
    data.results
      .filter((r) => r.poster_path)
      .map((r) => ({ ...r, media_type: "tv" as const })),
  );
}

/**
 * 🆕 T722 — **ملصقاتُ «الأشهر» لشرطٍ واحد**: صورُ دوائر ورقة «التصفية» في «اكتشف» (الموضوعُ والبلدُ والحقبة، والتصنيفُ لمن
 * لم يشاهد منه شيئاً). نداءُ صفٍّ (`railTmdb`) فيُخبَّأ كأخواته، وبلغةٍ ثابتة (`en-US`) كي لا يمرّ بخرائط الأسماء — الحاجةُ
 * صورةٌ لا اسم. حاجزُ أصواتٍ صغيرٌ يُسقط المجهولَ فتكون الصورةُ عملاً يعرفه الناس.
 */
export async function topPostersFor(kind: "tv" | "movie", params: Record<string, string>, n = 6): Promise<string[]> {
  const data = await railTmdb<{ results?: SearchResult[] }>(`/discover/${kind}`, {
    sort_by: "popularity.desc",
    include_adult: "false",
    "vote_count.gte": "150",
    language: "en-US",
    ...params,
  }).catch(() => ({ results: [] as SearchResult[] }));
  return (data.results ?? []).map((r) => r.poster_path).filter((p): p is string => !!p).slice(0, n);
}

// اقتراحات حسب الأنواع المفضّلة في البروفايل
export async function discoverByGenres(
  genreIds: number[],
  mediaType: MediaType = "tv",
): Promise<SearchResult[]> {
  if (!genreIds.length) return [];
  /* ثلاث صفحات (~٦٠) — الرافد العريض لبِركة الاقتراحات (D-064) */
  const fetched = await Promise.all(
    [1, 2, 3].map((page) =>
      railTmdb<{ results: SearchResult[] }>(`/discover/${mediaType}`, {
        with_genres: genreIds.join("|"),
        sort_by: "popularity.desc",
        include_adult: "false",
        page: String(page),
      }).catch(() => ({ results: [] as SearchResult[] })),
    ),
  );
  const seen = new Set<number>();
  const rows: SearchResult[] = [];
  for (const d of fetched)
    for (const r of d.results ?? []) {
      if (!r.poster_path || seen.has(r.id)) continue;
      seen.add(r.id);
      rows.push({ ...r, media_type: mediaType });
    }
  return rows;
}


/**
 * 🆕 **أفلامٌ قويّةٌ ومعروفة** — مصدرُ «فيلم الليلة» حين تخلو «للمشاهدة» (خطّةُ الودجتات W12).
 *
 * 🔑 **الحاجزان معاً لا التقييمُ وحدَه** (أحمد: «ابغى تجيه اشياء جامدة وتكون شهيرة ومعروفه»):
 * تقييمُ فيلمٍ مجهولٍ قيّمه عشرةٌ قد يبلغ ٩، **فالشهرةُ عددُ المقيّمين** — ٥٠٠٠ صوتٍ يُبقي ما يعرفه الناس.
 * ⚖️ **ولا سلّمَ نزولٍ هنا** بخلاف `popularWellKnown` (D-378): الحاجزُ هو الطلبُ نفسُه؛ والبِركةُ الضيّقة
 * يُكملها المستدعي من كلِّ الأنواع بالحاجزين نفسيهما (قرارُه «٢ أ»)، لا بخفضهما.
 */
export async function wellKnownMovies({
  genres,
  withoutGenres,
  minRate = 7.5,
  minVotes = 5000,
  pages = 2,
}: {
  genres: number[];
  withoutGenres: number[];
  minRate?: number;
  minVotes?: number;
  pages?: number;
}): Promise<SearchResult[]> {
  const fetched = await Promise.all(
    Array.from({ length: Math.max(1, Math.min(pages, 3)) }, (_, i) =>
      railTmdb<{ results: SearchResult[] }>("/discover/movie", {
        ...(genres.length ? { with_genres: genres.join("|") } : {}),
        ...(withoutGenres.length ? { without_genres: withoutGenres.join(",") } : {}),
        "vote_average.gte": String(minRate),
        "vote_count.gte": String(minVotes),
        sort_by: "popularity.desc",
        include_adult: "false",
        page: String(i + 1),
      }).catch(() => ({ results: [] as SearchResult[] })),
    ),
  );
  const seen = new Set<number>();
  const rows: SearchResult[] = [];
  for (const d of fetched)
    for (const r of d.results ?? []) {
      if (!r.poster_path || seen.has(r.id)) continue;
      seen.add(r.id);
      rows.push({ ...r, media_type: "movie" });
    }
  return rows;
}

// ترشيحات TMDB المبنية على عمل معيّن (تُستخدم كبذور لمحرّك الاقتراحات)
export async function recommendationsFor(
  mediaType: MediaType,
  id: number,
  /* صفحتان للبذرة الواحدة: ~٤٠ مرشّحاً بدل ٢٠ — طلبُ المالك بِركةً كبيرة
     تكفي تحديثاً عشوائياً لا يكرّر نفسه (D-064) */
  pages = 1,
): Promise<SearchResult[]> {
  const fetched = await Promise.all(
    Array.from({ length: Math.min(pages, 3) }, (_, i) =>
      railTmdb<{ results: SearchResult[] }>(`/${mediaType}/${id}/recommendations`, {
        page: String(i + 1),
      }).catch(() => ({ results: [] as SearchResult[] })),
    ),
  );
  const seen = new Set<number>();
  const rows: SearchResult[] = [];
  for (const d of fetched)
    for (const r of d.results ?? []) {
      if (!r.poster_path || seen.has(r.id)) continue;
      seen.add(r.id);
      rows.push({ ...r, media_type: mediaType });
    }
  return rows;
}

// ============================================================
//  الأشخاص — ممثلون ومخرجون
// ============================================================

export interface PersonResult {
  id: number;
  name: string;
  profile_path: string | null;
  /** «Acting» أو «Directing» … — يُترجَم عندنا لا عند TMDB */
  known_for_department?: string | null;
  popularity?: number;
  /** 🆕 T929 — ١ أنثى · ٢ ذكر · ٠ غير محدَّد (TMDB) — «أعمالها» أو «أعماله» */
  gender?: number;
  /** أشهر أعماله — تأتي مع نتيجة البحث بلا طلبٍ إضافي */
  known_for?: SearchResult[];
}

/**
 * 🆕 T929 — **الشخصُ بلا نبذة**: فنانٌ وجده البحثُ باسمه العربيّ (`person_aliases`) ولم يجده TMDB — يُرسم صفُّه من هنا. نداءٌ واحد
 * (`getPerson` قد ينادي ثانيةً للنبذة الإنجليزيّة، والبحثُ لا يحتاجها) مخبّأٌ ساعةً كغيره.
 */
export async function getPersonLite(id: number): Promise<PersonResult | null> {
  try {
    const d = await tmdb<PersonResult & { also_known_as?: string[] }>(`/person/${id}`);
    return { id: d.id, name: d.name, profile_path: d.profile_path ?? null, known_for_department: d.known_for_department ?? null, popularity: d.popularity, gender: d.gender };
  } catch {
    return null;
  }
}

export interface PersonDetails {
  id: number;
  name: string;
  biography: string;
  birthday: string | null;
  deathday: string | null;
  place_of_birth: string | null;
  profile_path: string | null;
  known_for_department: string | null;
  /** 🆕 T929 — أسماؤه الأخرى بكلِّ اللغات (يُحفظ عربيُّها في `person_aliases` فيُبحث عنه بها) */
  also_known_as?: string[];
  /**
   * هل النبذة المعروضة إنجليزية رغم أن الواجهة عربية؟
   *
   * TMDB قاعدةٌ يحرّرها متطوّعون، والنبذ العربية شحيحة جداً خارج الأعمال
   * العربية. فبدل صفحةٍ نصفها فارغ، نسقط إلى الإنجليزية ونقولها للقارئ
   * صراحةً — لا نترجم ولا ندّعي.
   */
  biographyIsFallback: boolean;
}

/** البحث عن الأشخاص وحدهم — لصفّ «أشخاص» فوق نتائج البحث */
export async function searchPeople(query: string, limit = 12): Promise<PersonResult[]> {
  const q = query.trim();
  if (!q) return [];
  try {
    const data = await tmdb<{ results: PersonResult[] }>("/search/person", {
      query: q,
      include_adult: "false",
    });
    return (data.results ?? [])
      .filter((p) => p.profile_path)
      .slice(0, limit);
  } catch {
    return [];
  }
}

/**
 * تفاصيل شخص، مع سقوطٍ للنبذة الإنجليزية عند فراغ العربية.
 *
 * الطلب الثاني لا يُرسَل إلا عند الحاجة، وهو مخبّأ ساعةً كغيره.
 */
export async function getPerson(id: number): Promise<PersonDetails | null> {
  try {
    const d = await tmdb<Omit<PersonDetails, "biographyIsFallback">>(`/person/${id}`);
    let biography = (d.biography ?? "").trim();
    let biographyIsFallback = false;

    if (!biography) {
      try {
        const en = await tmdb<{ biography?: string }>(`/person/${id}`, { language: "en-US" });
        const fallback = (en.biography ?? "").trim();
        if (fallback) {
          biography = fallback;
          biographyIsFallback = true;
        }
      } catch {
        /* بلا نبذة — الصفحة تبقى صالحة بأعماله */
      }
    }

    return { ...d, biography, biographyIsFallback };
  } catch {
    return null;
  }
}


/** أنواع «البرامج» عند TMDB: أخبار، واقع، توك شو — ليست دراما تُتابع */
const PROGRAM_TV_GENRES = new Set([10763, 10764, 10767]);

/**
 * 🆕 D-1285 — **التوك شو والأخبار خارج رفوف «اكتشف» و«رائج اليوم»** (بلاغُ أحمد، ٥ أكتوبر:
 * «كونان و دايلي شو و ذا تونايت شو و ذا ليت شو .. ليش تجي فالمسلسلات؟»). TMDB يسجّلها `tv`
 * بنوعَين معاً (Talk + Comedy) ولها حلقةٌ كلَّ يوم فشهرتُها عاليةٌ دائماً — فتتصدّر أيَّ صفٍّ
 * مرتَّبٍ بالشهرة. ⚖️ **وبرامجُ الواقع باقية** (قرارُه: «برامج الواقع لا»): لها نوعٌ في الفلتر
 * وفي «صفوفك»، فهي أضيقُ من `PROGRAM_TV_GENRES` أعلاه (تلك لتقسيم صفحة الممثّل).
 * المعرّفان خاصّان بالتلفزيون عند TMDB، فلا يطابقان فيلماً.
 */
export const TALK_NEWS_GENRES: readonly number[] = [10767, 10763];
export function isTalkOrNews(r: { genre_ids?: number[] }): boolean {
  return (r.genre_ids ?? []).some((g) => TALK_NEWS_GENRES.includes(g));
}

/**
 * 🆕 D-1287 → D-1288 → ⚖️ D-1289 — **نوعُ Kids كلُّه خارج رفوف «اكتشف»، وما يبقى يُسمّى بالاسم.**
 * بلاغُ أحمد (٥ أكتوبر): «في كوميدي فيه للاطفال .. ماي لتل بوني و روقراتس سيسيم ستريت .. ما ابغاها».
 * **ثلاثُ محاولاتٍ في يومٍ واحد، وتُكتب كي لا تُعاد**:
 * ١) D-1287 أسقطت النوعَ كلَّه — فاعترض على أمثلةٍ (Avatar · Gravity Falls · Adventure Time): «عادي تبقى».
 * ٢) D-1288 حكّمت التصنيفَ العمريَّ (`TV-Y` يسقط) — فبقي Rugrats، ثمّ طلب إسقاطَ خمسةٍ بالاسم
 *    (Adventure Time · Dexter's Laboratory · Ninjago · Regular Show · Gravity Falls) **ومنها ما قال إنّه يبقى**.
 * ٣) فعُرض عليه: قائمةُ إسقاطٍ تُلاحق عملاً عملاً، أو النوعُ كلُّه يسقط وقائمةُ إبقاء — فاختار:
 *    «الثانية ويبقى باتمان».
 * 🔑 **والدرسُ**: ذوقٌ لا تحمله بياناتُ TMDB (لا النوعُ ولا التصنيفُ العمريّ) — فالقاعدةُ الواسعةُ
 * مع استثناءٍ مسمّىً أصدقُ من قاعدةٍ دقيقةٍ تدّعي أنّها تعرف الفرق (حجّةُ `RAIL_EXCLUDED` — D-170).
 * ⚠️ **ولا استبعادَ عند المصدر** (`without_genres`): كان سيُسقط المُبقى معه؛ الحارسُ وحدَه يحكم.
 * ⚠️ **وتبويبُ الأنمي مستثنىً** (قرارُه: «استثني انمي») — المستدعي لا ينادي هذا الحارسَ هناك.
 * ⚠️ **ولا استثناءَ لصفٍّ نوعُه «عائلي»/«رسوم متحرّكة»** (سقط مع D-1288 ولم يُطلب ردُّه).
 */
export const KIDS_TV_GENRE = 10762;
/**
 * **ما يبقى من حاملي نوع Kids** — بالمعرّف، وكلُّ سطرٍ يحمل اسمَه ومن طلبه (شرطُ `RAIL_EXCLUDED`).
 * **ولا يُضاف إليها إلّا بطلبٍ صريحٍ من أحمد.**
 */
const KIDS_KEEP: { id: number; name: string; why: string }[] = [
  { id: 2098, name: "Batman: The Animated Series", why: "أحمد، ٥ أكتوبر ٢٠٢٦: «الثانية ويبقى باتمان»" },
];
const KIDS_KEEP_IDS: ReadonlySet<number> = new Set(KIDS_KEEP.map((k) => k.id));
/**
 * 🆕 D-1290 — **مسلسلاتٌ تُسقَط من رفوف «اكتشف» بالاسم** (قائمةُ الإسقاط، أختُ قائمة الإبقاء).
 * D-1289 أسقطت نوعَ Kids — **وقِيس على المنشور فبقيت هذه**: TMDB لا يسجّلها بنوع Kids أصلاً
 * (Adventure Time: رسومٌ وكوميديا فقط). **فلا نوعَ ولا تصنيفَ عمريّاً يحمل ذوقَه فيها؛ الاسمُ وحدَه.**
 * الأربعةُ الأولى سمّاها بنفسه («شيلها»)، والأربعةُ التالية عُرضت عليه فقال: «واستبعد الاربع اللي لم
 * اسمها». **ولا يُضاف إليها إلّا بطلبٍ صريحٍ منه** — وإلّا صارت ذوقَ من كتب الشيفرة (شرطُ D-170).
 * المعرّفاتُ من روابط `/show/<id>` في الصفحة المنشورة (٥ أكتوبر). تبقى في البحث وفي مكتبة من أضافها.
 */
const DISCOVER_DROP_TV: { id: number; name: string; why: string }[] = [
  { id: 15260, name: "Adventure Time", why: "أحمد، ٥ أكتوبر ٢٠٢٦: «شيلها»" },
  { id: 4229, name: "Dexter's Laboratory", why: "أحمد، ٥ أكتوبر ٢٠٢٦: «شيلها»" },
  { id: 31132, name: "Regular Show", why: "أحمد، ٥ أكتوبر ٢٠٢٦: «شيلها»" },
  { id: 40075, name: "Gravity Falls", why: "أحمد، ٥ أكتوبر ٢٠٢٦: «شيلها»" },
  { id: 45140, name: "Teen Titans Go!", why: "أحمد، ٥ أكتوبر ٢٠٢٦: «استبعد الاربع اللي لم اسمها»" },
  { id: 1877, name: "Phineas and Ferb", why: "أحمد، ٥ أكتوبر ٢٠٢٦: «استبعد الاربع اللي لم اسمها»" },
  { id: 37606, name: "The Amazing World of Gumball", why: "أحمد، ٥ أكتوبر ٢٠٢٦: «استبعد الاربع اللي لم اسمها»" },
  { id: 61175, name: "Steven Universe", why: "أحمد، ٥ أكتوبر ٢٠٢٦: «استبعد الاربع اللي لم اسمها»" },
];
const DISCOVER_DROP_TV_IDS: ReadonlySet<number> = new Set(DISCOVER_DROP_TV.map((k) => k.id));
/** هل يُسقَط **مسلسلٌ**؟ — مسمّىً في قائمة الإسقاط، أو يحمل نوعَ Kids وليس في قائمة الإبقاء */
export function isDroppedKidsTv(id: number, genreIds?: readonly number[] | null): boolean {
  if (DISCOVER_DROP_TV_IDS.has(id)) return true;
  return (genreIds ?? []).includes(KIDS_TV_GENRE) && !KIDS_KEEP_IDS.has(id);
}
/**
 * **حارسُ الأطفال لرفٍّ كامل** — لرفوف «اكتشف» خارج تبويب الأنمي.
 * ⚠️ **`media` لازمةٌ لقائمة الإسقاط**: المعرّفُ `15260` مسلسلٌ هنا وقد يكون فيلماً آخر عند TMDB —
 * فالإسقاطُ بالاسم للمسلسل وحدَه (`media_type` الصفِّ إن وُجد، وإلّا جهةُ الرفّ). نوعُ Kids تلفزيونيٌّ
 * بطبعه فلا يحتاج الجهة.
 */
export function dropKids<T extends { id: number; genre_ids?: number[]; media_type?: string }>(
  rows: T[],
  media: "tv" | "movie",
): T[] {
  return rows.filter((r) =>
    (r.media_type ?? media) === "tv"
      ? !isDroppedKidsTv(r.id, r.genre_ids)
      : !(r.genre_ids ?? []).includes(KIDS_TV_GENRE),
  );
}

/**
 * هل هذا الظهور برنامجٌ تلفزيوني لا عملاً درامياً؟ (دفعة أحمد الثالثة)
 * ظهورات الممثلين في التوك شو تُغرق سيرتهم وقوائمهم (قائمة توم هانكس
 * كانت أغلبها برامج) — التصنيف بأنواع TMDB الثابتة لا بالاسم.
 */
export function isTvProgram(r: { media_type?: string; genre_ids?: number[] }): boolean {
  return r.media_type === "tv" && (r.genre_ids ?? []).some((g) => PROGRAM_TV_GENRES.has(g));
}

/**
 * كل أعمال الشخص، تمثيلاً وإخراجاً، أفلاماً ومسلسلات.
 *
 * `combined_credits` تُرجع كل ظهورٍ مسجَّل — بما فيه حلقةُ برنامجٍ حواري
 * ودورٌ بلا اسم. فيُصفّى ما لا ملصق له، وتُدمج الأدوار المتكرّرة لنفس
 * العمل (الممثل الذي أخرج فيلمه يظهر في `cast` و`crew` معاً)، ويُرتَّب
 * بالشعبية: صفحة الممثل سيرةٌ تبدأ بما يُعرف به، لا أرشيفٌ بترتيب TMDB.
 */
export async function getPersonCredits(id: number): Promise<SearchResult[]> {
  try {
    const data = await tmdb<{
      cast?: (SearchResult & { media_type?: string })[];
      crew?: (SearchResult & { media_type?: string; job?: string })[];
    }>(`/person/${id}/combined_credits`);

    const seen = new Set<string>();
    const out: SearchResult[] = [];
    for (const r of [...(data.cast ?? []), ...(data.crew ?? [])]) {
      if (!r.poster_path) continue;
      if (r.media_type !== "tv" && r.media_type !== "movie") continue;
      const key = `${r.media_type}-${r.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ ...r, media_type: r.media_type });
    }
    return out.sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0));
  } catch {
    return [];
  }
}

/**
 * 🆕 T929 — **أعمالُ الشخص ومعها دورُه في كلٍّ منها** (`core/personWorks.ts`): ما يحتاجه ترتيبُ «الأدوار الكبيرة أوّلاً» وسطرُ
 * الدور. النداءُ نداءُ `getPersonCredits` نفسُه (`combined_credits`، مخبّأٌ ساعة) — والفرقُ أنّ سطرَي التمثيل والإخراج للعمل
 * الواحد يُدمجان في دورٍ واحد بدل أن يُرمى الثاني. والترتيبُ يتركه لقارئه.
 */
export type PersonCredit = SearchResult & { media_type: MediaType; role: WorkRole };

export async function getPersonWorks(id: number): Promise<PersonCredit[]> {
  type Row = SearchResult & { media_type?: string; character?: string | null; episode_count?: number; order?: number; job?: string | null; department?: string | null };
  try {
    const data = await tmdb<{ cast?: Row[]; crew?: Row[] }>(`/person/${id}/combined_credits`);
    const byKey = new Map<string, PersonCredit>();
    const at = (r: Row): PersonCredit | null => {
      if (!r.poster_path) return null;
      if (r.media_type !== "tv" && r.media_type !== "movie") return null;
      const key = `${r.media_type}-${r.id}`;
      let w = byKey.get(key);
      if (!w) {
        w = { ...r, media_type: r.media_type, role: { ...NO_ROLE } };
        byKey.set(key, w);
      }
      return w;
    };
    for (const r of data.cast ?? []) {
      const w = at(r);
      if (!w) continue;
      const role = w.role;
      role.acted = true;
      /* ممثّلٌ بدورين في العمل نفسِه (TMDB يكرّر السطر): الأكثرُ حلقاتٍ والأعلى في الطاقم */
      if (!role.character || (r.episode_count ?? 0) > (role.episodes ?? 0)) role.character = r.character?.trim() || role.character;
      if (typeof r.episode_count === "number") role.episodes = Math.max(role.episodes ?? 0, r.episode_count);
      if (typeof r.order === "number") role.order = role.order === null ? r.order : Math.min(role.order, r.order);
    }
    for (const r of data.crew ?? []) {
      const w = at(r);
      if (!w) continue;
      const role = w.role;
      const job = r.job ?? "";
      if (job === "Director") {
        role.directed = true;
        if (typeof r.episode_count === "number") role.directedEpisodes = Math.max(role.directedEpisodes ?? 0, r.episode_count);
      } else if (job === "Creator") role.created = true;
      else if (r.department === "Writing") role.wrote = true;
      else if (r.department === "Production") role.produced = true;
    }
    return [...byKey.values()];
  } catch {
    return [];
  }
}

export interface CastMember {
  id: number;
  name: string;
  character: string | null;
  profile_path: string | null;
}

export interface CrewMember {
  id: number;
  name: string;
  job: string;
  profile_path: string | null;
}

/**
 * طاقم العمل — الممثلون وأهمّ من خلف الكاميرا.
 *
 * هذا الصفّ هو الباب الوحيد العملي إلى صفحات الأشخاص: بلا اسمٍ قابلٍ
 * للنقر تحت العمل، لن يصل أحدٌ إلى صفحة ممثل إلا بالبحث عنه بالاسم —
 * وهو ما لا يفعله إلا من يعرفه أصلاً.
 *
 * ومن خلف الكاميرا نأخذ المخرج والكاتب والمنتج المنفّذ وحدهم: قائمة
 * `crew` الكاملة تبلغ مئتَي اسمٍ فيها منسّق الأزياء ومساعد المونتاج،
 * وهي أرشيفٌ لا معلومة.
 */
const KEY_JOBS = ["Director", "Creator", "Writer", "Screenplay", "Executive Producer"];

export async function getCredits(
  mediaType: MediaType,
  id: number,
  /** 🆕 D-702: لغةٌ صريحةٌ لكتابة الكتالوج — الغيابُ يُبقي لغةَ القارئ */
  language?: "ar-SA" | "en-US",
): Promise<{ cast: CastMember[]; crew: CrewMember[] }> {
  try {
    const data = await tmdb<{
      cast?: (CastMember & { order?: number })[];
      crew?: CrewMember[];
    }>(`/${mediaType}/${id}/credits`, language ? { language } : {});

    const cast = (data.cast ?? [])
      .slice()
      .sort((a, b) => (a.order ?? 999) - (b.order ?? 999))
      .slice(0, 20);

    const seen = new Set<number>();
    const crew: CrewMember[] = [];
    for (const job of KEY_JOBS) {
      for (const c of data.crew ?? []) {
        if (c.job !== job || seen.has(c.id)) continue;
        seen.add(c.id);
        crew.push(c);
        if (crew.length >= 6) break;
      }
      if (crew.length >= 6) break;
    }

    return { cast, crew };
  } catch {
    return { cast: [], crew: [] };
  }
}

// ============================================================
//  الأجزاء والأعمال المرتبطة
// ============================================================

export interface Collection {
  id: number;
  name: string;
  poster_path: string | null;
  /** أجزاء السلسلة مرتّبةً بتاريخ الصدور — لا بشعبيتها */
  parts: SearchResult[];
}

/**
 * أجزاء السلسلة التي ينتمي إليها فيلم.
 *
 * هذه العلاقة الوحيدة التي يمثّلها TMDB تمثيلاً صريحاً: `belongs_to_collection`
 * في تفاصيل الفيلم يعطي معرّف السلسلة، و`/collection/{id}` يعطي أجزاءها.
 * فالصفّ هنا دقيقٌ لا تخمين فيه — ولذلك يُعرض وحده فوق «أعمال مرتبطة».
 *
 * والترتيب بتاريخ الصدور تصاعدياً: من يفتح الجزء الثالث يريد أن يرى أين
 * موقعه من السلسلة، والشعبية تُقدّم الجزء الأشهر فتُخفي الترتيب الذي جاء
 * يبحث عنه.
 */
export async function getCollection(id: number): Promise<Collection | null> {
  try {
    const data = await tmdb<{
      id: number;
      name: string;
      poster_path: string | null;
      parts?: (SearchResult & { release_date?: string })[];
    }>(`/collection/${id}`);

    const parts = (data.parts ?? [])
      .filter((p) => p.poster_path)
      .map((p) => ({ ...p, media_type: "movie" as const }))
      .sort((a, b) => (a.release_date ?? "9999").localeCompare(b.release_date ?? "9999"));

    if (!parts.length) return null;
    return { id: data.id, name: data.name, poster_path: data.poster_path, parts };
  } catch {
    return null;
  }
}

/**
 * معرّفات مجموعةٍ منسّقة (دفعة القوائم الثالثة).
 *
 * المكتوبة يدوياً (movieIds — ترتيب أحداث) تُعاد كما هي؛ ومجموعةُ
 * collectionId تُحلّ من سلسلة TMDB بترتيب الإصدار — فتتحدّث بالأجزاء
 * الجديدة وحدها بلا صيانة قاموسٍ يدوي.
 */
export async function resolveSetIds(
  u: {
    movieIds?: number[];
    collectionId?: number;
    titles?: { title: string; year: number }[];
    director?: string;
    directorSkip?: number[];
  },
  /**
   * 🆕 **حدُّ البطاقة** (D-388): بطاقةُ الرفّ تعرض ثلاثةَ ملصقات،
   * **وحلُّ مئةِ عنوانٍ لأجلها مئةُ نداءٍ لثلاث صور** — نفسُ حجّة `limit`
   * في `awardWinners` حرفاً. **والقائمةُ الكاملة تُحلّ عند الفتح أو
   * البناء.**
   */
  limit?: number,
): Promise<number[]> {
  if (u.movieIds?.length) return limit ? u.movieIds.slice(0, limit) : u.movieIds;
  /* 🆕 T517 — **قائمةُ مخرجٍ تُحلّ من رصيده في TMDB** (أحمد: «٢ ب»): الجديدُ يدخلها وحدَه يومَ يُعلَن */
  if (u.director) return directorFilmIds(u.director, limit, u.directorSkip);
  /* 🆕 **قائمةٌ مشهورةٌ مكتوبةٌ بالأسماء** (D-388): **الاسمُ والسنةُ لا
     المعرّف** — **ومعرّفاتُ TMDB لا تُكتب باليد لمئة عملٍ بلا خطأ**
     (نصُّ `awards.ts` حرفاً)، **ومن لا يُطابَق يسقط بصمتٍ بدل أن يكسر
     القائمة.** ⚠️ **والترتيبُ ترتيبُ القاموس** — هو رتبةُ القائمة نفسُها،
     **فلا يُفرز بالسنة كالجوائز** (تلك تُرتَّب بالسنة لأن السنةَ معناها). */
  if (u.titles?.length) {
    const want = limit ? u.titles.slice(0, limit) : u.titles;
    const out: number[] = [];
    const CHUNK = 20;
    for (let i = 0; i < want.length; i += CHUNK) {
      const found = await Promise.all(
        want.slice(i, i + CHUNK).map((w) =>
          searchByName(w.title, "movie", w.year).catch(() => null),
        ),
      );
      for (const r of found) if (r) out.push(r.id);
    }
    return out;
  }
  if (!u.collectionId) return [];
  const c = await getCollection(u.collectionId).catch(() => null);
  const ids = (c?.parts ?? []).map((p) => p.id);
  return limit ? ids.slice(0, limit) : ids;
}

/**
 * 🆕 T517 — **أفلامُ المخرج الطويلة التي أخرجها بنفسه، بترتيب صدورها** (`core/directors.ts` يحمل القواعد).
 *
 * - **الشخصُ بالاسم لا بالمعرّف** (D-388): بحثٌ واحد، **ولا مطابقةَ تامّة = قائمةٌ فارغة** لا قائمةُ شخصٍ آخر —
 *   والفراغُ لا يُكتب (`buildCuratedList`).
 * - **الطولُ من تفاصيل كلِّ فيلم**: رصيدُ الشخص لا يحمله، **والتفاصيلُ مخبَّأةٌ ساعةً ويقرؤها `moviesByIds` بعدها
 *   من الخبيئة نفسِها** — فلا يُدفع النداءُ مرّتين عند البناء.
 * - **وحدُّ البطاقة يقطع الدورة** (`limit`، حجّةُ D-388): أربعةُ ملصقاتٍ لا تحتاج تفاصيلَ خمسين فيلماً لهيتشكوك.
 * - **وفيلمٌ تعثّرت تفاصيلُه يسقط** — لا يُعرف أطويلٌ هو أم قصير، والقائمةُ أصدقُ بدونه (D-074).
 */
async function directorFilmIds(name: string, limit?: number, skip: readonly number[] = []): Promise<number[]> {
  /* 🔴 T520 — **البحثُ بالإنجليزيّة صراحةً**: TMDB يردّ اسمَ الشخص بلغة الطلب («كريستوفر نولان» لجلسةٍ عربيّة —
     رُئي على الإنتاج: القوائمُ العشر بُنيت فارغة)، والقاموسُ يكتبه بالإنجليزيّة. `language` تُبقي الردَّ كما هو (`tmdb()`) */
  const hits = await tmdb<{
    results?: { id: number; name: string; original_name?: string; known_for_department?: string; popularity?: number }[];
  }>("/search/person", { query: name, include_adult: "false", language: "en-US" }).catch(() => null);
  const who = pickDirector(hits?.results ?? [], name);
  if (!who) return [];
  const credits = await tmdb<{ crew?: { id: number; job?: string; release_date?: string; video?: boolean }[] }>(
    `/person/${who.id}/movie_credits`,
  ).catch(() => null);
  const films = directedFilms(credits?.crew ?? [], skip);
  const today = new Date().toISOString().slice(0, 10);
  const out: number[] = [];
  const CHUNK = 10;
  for (let i = 0; i < films.length && (!limit || out.length < limit); i += CHUNK) {
    const part = films.slice(i, i + CHUNK);
    /* 🆕 T521 — **والمجمَّعُ يسقط** (`isAnthology`): طاقمُ الفيلم يعرف مخرجيه كلَّهم، ورصيدُ الشخص لا يعرف إلّا نفسَه.
       `/credits` بلا أعمالٍ في ردِّها فلا يُسأل مرّتين (`NO_WORKS`)، ومخبَّأٌ ساعةً كالتفاصيل؛ **وتعثُّرُه لا يُسقط الفيلم** —
       الطولُ وحدَه شرطُ البقاء، والمجمَّعُ استبعادٌ لا يُبنى على غياب */
    const facts = await Promise.all(
      part.map((f) =>
        Promise.all([
          tmdb<{ runtime?: number | null }>(`/movie/${f.id}`)
            .then((m) => m.runtime ?? null)
            .catch(() => undefined),
          tmdb<{ crew?: { id: number; job?: string }[] }>(`/movie/${f.id}/credits`)
            .then((c) => isAnthology(c.crew ?? []))
            .catch(() => false),
        ]),
      ),
    );
    part.forEach((f, k) => {
      const [rt, anthology] = facts[k];
      if (rt !== undefined && !anthology && isFeature(rt, f.release_date, today)) out.push(f.id);
    });
  }
  return limit ? out.slice(0, limit) : out;
}

/**
 * أفلامٌ بمعرّفاتها، بترتيب المعرّفات نفسه — لقوائم العوالم (D-074).
 *
 * العالم قاموسُ معرّفاتٍ مرتّبةٍ عندنا (universes.ts)، وTMDB لا يجمعه في
 * طلبٍ واحد — فتُجلب التفاصيل بالتوازي (مخبّأةً ساعةً ككل طلبات tmdb)،
 * والمعرّفُ الفاشل يسقط بصمت بدل أن يُفشل القائمة كلّها: قائمةُ ٣٦ فيلماً
 * أصدق من لا قائمة لأن فيلماً واحداً تعثّر.
 */
export async function moviesByIds(
  ids: number[],
): Promise<{ id: number; title: string; poster_path: string | null; release_date?: string | null }[]> {
  const rows = await Promise.all(
    ids.map((id) =>
      tmdb<{ id: number; title: string; poster_path: string | null; release_date?: string | null }>(`/movie/${id}`)
        .then((m) => ({ id: m.id, title: m.title, poster_path: m.poster_path, release_date: m.release_date ?? null }))
        .catch(() => null),
    ),
  );
  return rows.filter((r): r is NonNullable<typeof r> => r !== null);
}

/**
 * 🆕 D-1486 — **أعمالٌ بمعرّفاتها في شكل صفِّ البحث** (`SearchResult`): للدرجة الثالثة من الاقتراحات — «الأكثرُ إضافةً
 * في Loopz» تعطي أرقاماً فقط، والبطاقةُ والتريلرُ والحرّاسُ تقرأ صفّاً كاملاً (الأنواع · اللغة · الخلفيّة · التقييم).
 * بالتوازي ومخبّأةٌ ساعةً كأختها `moviesByIds`، **والمعرّفُ الفاشل يسقط وحدَه**.
 */
export async function resultsByIds(mediaType: MediaType, ids: number[]): Promise<SearchResult[]> {
  type Detail = {
    id: number;
    title?: string;
    name?: string;
    original_title?: string;
    original_name?: string;
    poster_path: string | null;
    backdrop_path: string | null;
    overview?: string;
    release_date?: string;
    first_air_date?: string;
    vote_average?: number;
    vote_count?: number;
    popularity?: number;
    genres?: { id: number }[];
    origin_country?: string[];
    original_language?: string;
  };
  const rows = await Promise.all(
    ids.map((id) =>
      tmdb<Detail>(`/${mediaType}/${id}`)
        .then((d): SearchResult => ({
          id: d.id,
          media_type: mediaType,
          title: d.title,
          name: d.name,
          original_title: d.original_title,
          original_name: d.original_name,
          poster_path: d.poster_path ?? null,
          backdrop_path: d.backdrop_path ?? null,
          overview: d.overview ?? "",
          release_date: d.release_date,
          first_air_date: d.first_air_date,
          vote_average: d.vote_average ?? 0,
          vote_count: d.vote_count,
          popularity: d.popularity,
          genre_ids: (d.genres ?? []).map((g) => g.id),
          origin_country: d.origin_country,
          original_language: d.original_language,
        }))
        .catch(() => null),
    ),
  );
  return rows.filter((r): r is SearchResult => r !== null && !!r.poster_path);
}

/** 🆕 D-1486 — **رائجُ الأسبوع لجهةٍ واحدة** (`/trending/{movie|tv}/week`) كما يعطيه TMDB، بلا عتبةٍ ولا ترتيبٍ ثانٍ —
    آخرُ ما تكمّل به الاقتراحات («رائج الآن»). الحرّاسُ والاستبعادُ عند المستدعي. */
export async function trendingWeekOf(mediaType: MediaType): Promise<SearchResult[]> {
  const data = await railTmdb<{ results: SearchResult[] }>(`/trending/${mediaType}/week`);
  return (data.results ?? []).filter((r) => r.poster_path).map((r) => ({ ...r, media_type: mediaType }));
}

/**
 * أعمال مرتبطة.
 *
 * TMDB لا يمثّل «العمل المشتقّ» علاقةً — لا حقل له ولا مسار. فأقرب ما يُنال
 * مصدران: `/recommendations` (مبنيّ على سلوك المستخدمين، وهو الأدقّ) ثم
 * `/similar` (مبنيّ على الأنواع والكلمات المفتاحية، وهو الأوسع). نبدأ
 * بالأول ونُكمل بالثاني عند القصور، فلا يعود الصفّ فارغاً لعملٍ قليل
 * المشاهدة — ولذلك يُسمّى الصفّ «أعمال مرتبطة» لا «مشتقّة»: العنوان لا
 * يَعِد بما لا نملكه.
 */
export async function relatedTitles(
  mediaType: MediaType,
  id: number,
  limit = 20,
  /**
   * 🆕 **بصمةُ العمل نفسِه — لغتُه وأنواعُه** (D-410، بلاغُ أحمد على
   * مسلسلٍ مصريّ: «هذي القائمة أبداً ما لها علاقة بالفلم»).
   *
   * **والمستدعي يملكها ولا تُجلب هنا**: تفاصيلُ العمل مقروءةٌ أصلاً في
   * الصفحة، **ونداءٌ ثانٍ لجلب ما بين يديها إسرافٌ** (D-198).
   */
  like?: { language?: string | null; genreIds?: number[] },
): Promise<SearchResult[]> {
  const seen = new Set<number>([id]);
  const pool: SearchResult[] = [];

  /* 🆕 **المصدران يُطلبان معاً لا واحداً بعد الآخر** (D-891، ذيلُ
     `LOOPZ-AUD-0074`). كانت الحلقةُ تنتظر `/recommendations` ثمّ تسأل
     `/similar` — رحلتان متسلسلتان من `bom1` ≈ +615…+700 ms بعد الترويسة،
     **وهما آخرُ ما يصل في بثّ الصفحة كلِّها** (القياس: Phase 10D §١١).
     **الترتيبُ محفوظ**: الدمجُ يمرّ على النتيجتين بترتيب المصدرين نفسِه،
     فالتوصياتُ أوّلاً ثمّ المشابهات كما كان، ومصدرٌ يفشل يُهمَل وحدَه
     كما كان (`catch` لكلِّ رحلة). لا مفتاحَ كاشٍ ولا مهلةَ ولا عددَ
     رحلاتٍ يتغيّر. */
  const sources = await Promise.all(
    (["recommendations", "similar"] as const).map((path) =>
      railTmdb<{ results: SearchResult[] }>(`/${mediaType}/${id}/${path}`).catch(
        () => ({ results: [] as SearchResult[] }),
      ),
    ),
  );
  for (const data of sources) {
    for (const r of data.results ?? []) {
      if (!r.poster_path || seen.has(r.id)) continue;
      seen.add(r.id);
      pool.push({ ...r, media_type: mediaType });
    }
  }

  const lang = (like?.language ?? "").toLowerCase();
  /* **والإنجليزيّةُ تُترك على حالها**: TMDB يخدمها بسلوكِ ملايين
     المشاهدين، **وترتيبُنا فوق ترتيبِه لا يزيده صحّةً** — والعطلُ
     المُبلَّغُ عنه في غيرها. */
  if (!lang || lang === "en") return pool.slice(0, limit);

  const genres = new Set(like?.genreIds ?? []);
  const langOf = (r: SearchResult) => (r.original_language ?? "").toLowerCase();
  const score = (r: SearchResult) => {
    const shared = (r.genre_ids ?? []).filter((g) => genres.has(g)).length;
    /* **اللغةُ أوّلُ الفرز لا آخرُه**: من يشاهد عملاً مصريّاً يبحث عن
       عملٍ يفهمه، **وكوميديا أمريكيّةٌ تشترك في «النوع» لا في شيءٍ آخر.** */
    return (langOf(r) === lang ? 1000 : 0) + shared * 10 + Math.min(r.popularity ?? 0, 100) / 100;
  };
  const ranked = [...pool].sort((a, b) => score(b) - score(a));
  const same = ranked.filter((r) => langOf(r) === lang);

  /* **وإن جفّت لغتُه في نتائج TMDB نستدعي من `/discover` بلغته وأنواعه**
     — **وهو ما يفعله قارئٌ عاقلٌ حين لا يجد جواباً**: يوسّع السؤال ولا
     يقبل جواباً عن سؤالٍ آخر. **والسقفُ نداءٌ واحد.** */
  if (same.length < 6) {
    try {
      const params: Record<string, string> = {
        with_original_language: lang,
        sort_by: "popularity.desc",
        "vote_count.gte": "5",
        page: "1",
      };
      if (genres.size) params.with_genres = [...genres].slice(0, 3).join(",");
      const data = await railTmdb<{ results: SearchResult[] }>(`/discover/${mediaType}`, params);
      for (const r of data.results ?? []) {
        if (!r.poster_path || seen.has(r.id)) continue;
        seen.add(r.id);
        same.push({ ...r, media_type: mediaType });
      }
    } catch {
      /* يبقى ما جُمع */
    }
  }

  /* **ثم البقيّةُ خلفَهم لا مكانَهم**: نتائجُ TMDB ليست خطأً، **هي جوابُ
     سؤالٍ أعمّ** — فتُؤخَّر ولا تُحذف، فلا يعود الصفُّ فارغاً. */
  const rest = ranked.filter((r) => langOf(r) !== lang);
  const out: SearchResult[] = [];
  const push = (r: SearchResult) => {
    if (out.length < limit && !out.some((x) => x.id === r.id)) out.push(r);
  };
  same.forEach(push);
  rest.forEach(push);
  return out;
}

/** صورةٌ واحدة من `/images` — المسار ولغتُه وعدد أصواتها */
export interface ArtImage {
  file_path: string;
  iso_639_1: string | null;
  vote_count: number;
  vote_average: number;
}

/**
 * كل ملصقات العمل وخلفياته (D-131).
 *
 * **الترتيب هو الميزة لا العدد** (ق٧): TMDB يعطي ١٥–٤٠ صورة، وعرضُها
 * بترتيبه يضع لغاتٍ لا يقرؤها المستخدم في الصدر. فالفرز هنا:
 *   ١) لغة المستخدم   ٢) الإنجليزية   ٣) **بلا نصّ** (`iso_639_1 = null`)
 *   ٤) ثم بعدد الأصوات تنازلياً.
 * و«بلا نصّ» ثالثةً لا أخيرةً عن قصد: الملصق النظيف يصلح لأي لغة، وهو
 * أجمل ما في الشبكة لمن لا يجد لغته.
 *
 * `include_image_language` يطلب من TMDB أن يضمّ الثلاثة معاً — بدونه
 * يردّ لغة الطلب وحدها فتعود الشبكة بصورتين.
 */
export async function titleImages(
  media: MediaType,
  id: number,
  locale: "ar" | "en",
): Promise<{ posters: ArtImage[]; backdrops: ArtImage[] }> {
  const lang = locale === "en" ? "en" : "ar";
  try {
    const data = await tmdb<{ posters?: ArtImage[]; backdrops?: ArtImage[] }>(
      `/${media}/${id}/images`,
      { include_image_language: `${lang},en,null` },
    );
    const rank = (im: ArtImage) => {
      if (im.iso_639_1 === lang) return 0;
      if (im.iso_639_1 === "en") return 1;
      if (!im.iso_639_1) return 2;
      return 3;
    };
    const sortArt = (rows: ArtImage[] = []) =>
      [...rows]
        .filter((im) => !!im.file_path)
        .sort((a, b) => rank(a) - rank(b) || (b.vote_count ?? 0) - (a.vote_count ?? 0));
    return { posters: sortArt(data.posters), backdrops: sortArt(data.backdrops) };
  } catch {
    return { posters: [], backdrops: [] };
  }
}

/**
 * ملصقٌ احتياطيّ حين تُفرغه اللغة (D-148).
 *
 * `poster_path` في TMDB **مُرشَّحٌ باللغة**: عملٌ بلا ملصقٍ عربيّ يعود
 * `null` تماماً حين نسأل بالعربية — لا يعود إلى الإنجليزي وحده. فبطاقةٌ
 * سليمةٌ في الإنجليزية تصير أيقونةَ فيلمٍ رمادية في العربية («Peninsula»
 * في لقطة أحمد). والقارئ يقرأها «العمل ناقص» لا «الصورة بلغةٍ أخرى».
 *
 * والعلاج نداءٌ ثانٍ **لمن فرغ ملصقُه وحده**: `language=en-US`. من له
 * ملصقٌ بلغته لا يدفع شيئاً، والنداء الثاني مخبّأ ساعةً كغيره — فالثمن
 * يُدفع مرّةً لكل عملٍ ناقص لا مرّةً لكل فتح صفحة.
 *
 * ولماذا هنا لا في `localizeRows` وحدها: الفراغ يقع في **كل** قارئٍ
 * للتفاصيل — صفحةُ العمل والمكتبة والاقتراحات — فإصلاحُه عند المصدر
 * إصلاحٌ واحد، وإصلاحُه عند كل قارئٍ ستُّ نسخٍ تنحرف.
 */
async function withPoster<T extends { poster_path?: string | null }>(
  row: T,
  path: string,
): Promise<T> {
  if (row.poster_path) return row;
  try {
    const en = await tmdb<{ poster_path?: string | null }>(path, {
      language: "en-US",
    });
    return en.poster_path ? { ...row, poster_path: en.poster_path } : row;
  } catch {
    return row;
  }
}

/**
 * **التاريخُ الرسميّ في الصالات** (D-212) — طلبُ أحمد بالاسم: «رسمياً موعد
 * فِلم كذا في السينما».
 *
 * `release_date` في تفاصيل الفيلم **تاريخٌ أوّليّ واحد** قد يكون رقميّاً أو
 * مهرجانياً؛ و`/release_dates` تعطي التواريخَ **بنوعها وبلدها**: ٢ عرضٌ
 * محدود و٣ عرضٌ في الصالات. **والأولويةُ: السعودية ثم أمريكا ثم أبكرُ
 * تاريخٍ في الدنيا** — فمن يقرأ بالعربية يرى موعدَ صالاته إن وُجد.
 */
export async function movieTheatricalDate(id: number): Promise<string | null> {
  try {
    const data = await tmdb<{
      results?: { iso_3166_1: string; release_dates?: { type: number; release_date: string }[] }[];
    }>(`/movie/${id}/release_dates`);
    const pick = (rows: { type: number; release_date: string }[] = []) =>
      rows
        .filter((r) => (r.type === 2 || r.type === 3) && typeof r.release_date === "string")
        .map((r) => r.release_date.slice(0, 10))
        .sort()[0] ?? null;
    const byCountry = new Map(
      (data.results ?? []).map((r) => [r.iso_3166_1, pick(r.release_dates)]),
    );
    const preferred = byCountry.get("SA") || byCountry.get("US");
    if (preferred) return preferred;
    const all = [...byCountry.values()].filter(Boolean) as string[];
    return all.sort()[0] ?? null;
  } catch {
    return null;
  }
}

export async function getTv(id: number): Promise<TvDetails> {
  return settleAired(await withPoster(await tmdb<TvDetails>(`/tv/${id}`), `/tv/${id}`));
}

/**
 * 🔴 🆕 T960 — **ما نزل فعلاً، لا ما لحق به TMDB** (أحمد ١٢ ديسمبر بلقطة Tantara: «هنا رقم ١ والحلقات ٨»).
 * TMDB يتأخّر في نقل `next_episode_to_air` إلى `last` — وفي دفعةٍ تنزل يوماً واحداً (٨ حلقات) كان العدُّ ١ في الترويسة
 * والنسبة وشريط الموسم والرئيسية والودجت معاً. **لا نداءَ زائداً إلّا في تلك الفجوة وحدَها** (`airedLagSeason`):
 * سؤالُ الموسم مخبّأٌ ساعةً كباقي TMDB، ويُعاد استعمالُه حين تفتح القائمةُ الموسمَ نفسَه. فشلُه ⇐ القيمُ كما جاءت.
 */
async function settleAired<T extends TvDetails>(tv: T): Promise<T> {
  const season = airedLagSeason(tv);
  if (season == null) return tv;
  try {
    const s = await tmdb<SeasonDetails>(`/tv/${tv.id}/season/${season}`);
    return settleAiredFromSeason(tv, s.episodes ?? []);
  } catch {
    return tv;
  }
}

export async function getMovie(id: number): Promise<MovieDetails> {
  return withPoster(await tmdb<MovieDetails>(`/movie/${id}`), `/movie/${id}`);
}

/**
 * 🆕 T367 — **تفاصيلُ بلغة العضو لا بلغة الطلب** حين لا يحمل الطلبُ لغةَ أحد: Kodi وPlex وJellyfin وEmby وStremio يطرقون الخادمَ
 * بلا كوكي ولا ترويسة لغة، فكانت `tmdbLanguage` ترجع إلى العربيّة — ودخل «Bohemian Rhapsody» مكتبةَ عضوٍ إنجليزيّ بملصقه
 * العربيّ (أحمد ١٠ نوفمبر: «ليه بوستر الاعمال يظهر عندي بالعربي وحسابي انجليزي؟»). بلا لغةٍ = الدالّةُ القديمةُ نفسُها،
 * والملصقُ الاحتياطيُّ (`withPoster`) كما هو.
 */
export async function getTvFor(id: number, language?: "ar-SA" | "en-US" | null): Promise<TvDetails> {
  return language ? settleAired(await withPoster(await tmdb<TvDetails>(`/tv/${id}`, { language }), `/tv/${id}`)) : getTv(id);
}

export async function getMovieFor(id: number, language?: "ar-SA" | "en-US" | null): Promise<MovieDetails> {
  return language ? withPoster(await tmdb<MovieDetails>(`/movie/${id}`, { language }), `/movie/${id}`) : getMovie(id);
}

/**
 * **تفاصيلُ مسلسلٍ بلغةٍ مطلوبةٍ صراحةً** (D-261).
 *
 * `getTv` تسأل TMDB **بلغة القارئ** (`tmdbLanguage`) — وهو الصواب لكل
 * سطحٍ يقرؤه إنسانٌ الآن. **ونشرةُ Loopz تُكتب مرّةً وتُقرأ باللغتين**،
 * فتحتاج النصَّين معاً وقتَ الكتابة لا وقتَ القراءة (D-211).
 *
 * ⚠️ **ولا نداءَ ثالثاً للغةٍ ثالثة**: اللغتان هما لغتا التطبيق، ولا
 * ثالثةَ — **وحين تُضاف لغةٌ تُضاف هنا سطراً** لا يُعاد بناءُ المولِّد.
 * **ولا `withPoster`**: النشرةُ تأخذ ملصقَها من الصفّ لا من هذا النداء،
 * **ونداءُ صورٍ إضافيٌّ لكل مرشَّحٍ هو بعينه ما تمنعه D-164.**
 */
export async function getTvIn(id: number, language: "ar-SA" | "en-US"): Promise<TvDetails> {
  return tmdb<TvDetails>(`/tv/${id}`, { language });
}

/** 🆕 D-702: نظيرُ `getTvIn` للفيلم — كتالوجُ `title_meta` يُكتب بالإنجليزيّة
    مهما كانت لغةُ الجلسة الإداريّة التي شغّلت التعبئة */
export async function getMovieIn(id: number, language: "ar-SA" | "en-US"): Promise<MovieDetails> {
  return tmdb<MovieDetails>(`/movie/${id}`, { language });
}


/** معرّف IMDb لمسلسل — من /external_ids؛ جسر تقييمات OMDb (مخبّأ ساعةً) */
export async function tvImdbId(id: number): Promise<string | null> {
  try {
    return await tvImdbIdStrict(id);
  } catch {
    return null;
  }
}

/**
 * A-27 (المدقّق ٢٧ أكتوبر) — **نظيرُ `tvImdbId` يرمي حين يفشل النداء بدل أن يعود `null`.**
 * `null` هنا تعني «TMDB أجاب: لا معرّفَ IMDb» — غيابٌ يقين؛ وفشلُ الشبكة جهلٌ لا غياب.
 * مسارا الموسم يحتاجان الفرق: `seasonImdbRatings(null)` تعود `{}` («عرفنا ولا رقم»)
 * فيُفتح بديلُ TMDB لموسمٍ كاملٍ له تقييماتُ IMDb (يكسر الشرطَ ٢ من D-1554).
 */
export async function tvImdbIdStrict(id: number): Promise<string | null> {
  const data = await tmdb<{ imdb_id?: string | null }>(`/tv/${id}/external_ids`);
  return data.imdb_id ?? null;
}

/** معرّف IMDb لفيلم — نتائج /discover لا تحمله فنسأل /external_ids؛
    نظير tvImdbId حرفياً حتى تبقى صفوف ديسكفري المرتّبة بمصدر واحد */
export async function movieImdbId(id: number): Promise<string | null> {
  try {
    const data = await tmdb<{ imdb_id?: string | null }>(`/movie/${id}/external_ids`);
    return data.imdb_id ?? null;
  } catch {
    return null;
  }
}

/**
 * 🆕 **IMDb ⇢ TMDB** (خطّةُ Stremio، ٢٢ أكتوبر): Stremio يسأل بـ`tt…` ونحن نحفظ بمعرّف TMDB. `/find` يجيب بقوائمَ
 * لكلِّ نوع، ونأخذ النوعَ الذي سأل عنه Stremio وحدَه — فيلمٌ ومسلسلٌ بالرقم نفسِه لا يختلطان. مخبَّأٌ ساعةً كسائر TMDB،
 * واللغةُ ثابتةٌ (`en-US`) لأنّ المطلوبَ رقمٌ لا اسم: لا نداءَ ثانياً لأسماء Loopz. الفشلُ `null` — لا إشارة، لا سقوط.
 */
export async function findByImdb(imdb: string, kind: "movie" | "tv"): Promise<number | null> {
  if (!/^tt\d{5,10}$/.test(imdb)) return null;
  try {
    const data = await tmdbRaw<{ movie_results?: { id?: number }[]; tv_results?: { id?: number }[] }>(`/find/${imdb}`, {
      external_source: "imdb_id",
      language: "en-US",
    });
    const id = (kind === "movie" ? data.movie_results : data.tv_results)?.[0]?.id;
    return Number.isInteger(id) && (id as number) > 0 ? (id as number) : null;
  } catch {
    return null;
  }
}

/**
 * 🆕 T675 — **مرشّحو عملٍ حذفه TMDB أو دمجه برقمٍ جديد** (`src/lib/titleMoves.ts`): بحثٌ بالاسم مقيَّدٌ بالسنة، بلغةٍ ثابتة
 * (`en-US`) لأنّ المطلوبَ رقمٌ لا اسمٌ معروض، و`original_title` يحمل الاسمَ الأصليَّ للمطابقة.
 * ⚠️ **عطلُ الشبكة يُرمى لا يصير «لا نتائج»** (مراجعةُ T675): «لم نجد بديلاً» يوقف المحاولةَ أسبوعاً، فلا يُقال إلّا حين أجاب TMDB.
 */
export async function titleCandidates(
  kind: "movie" | "tv",
  query: string,
  year: number,
): Promise<{ id: number; title: string; original_title: string; year: number | null; lang: string | null }[]> {
  const q = query.trim();
  if (!q || !Number.isInteger(year)) return [];
  const data = await tmdbRaw<{
    results?: {
      id?: number;
      title?: string;
      name?: string;
      original_title?: string;
      original_name?: string;
      release_date?: string;
      first_air_date?: string;
      original_language?: string;
    }[];
  }>(`/search/${kind}`, {
    query: q,
    [kind === "movie" ? "primary_release_year" : "first_air_date_year"]: String(year),
    include_adult: "false",
    language: "en-US",
  });
  return (data.results ?? [])
    .filter((r) => Number.isInteger(r.id) && (r.id as number) > 0)
    .map((r) => {
      const d = (kind === "movie" ? r.release_date : r.first_air_date) ?? "";
      const y = Number(d.slice(0, 4));
      return {
        id: r.id as number,
        title: (kind === "movie" ? r.title : r.name) ?? "",
        original_title: (kind === "movie" ? r.original_title : r.original_name) ?? "",
        year: Number.isInteger(y) && y > 0 ? y : null,
        lang: r.original_language ?? null,
      };
    });
}

/**
 * 🆕 T675 — **صانعُ العمل** بالقاعدة نفسِها التي كتبت `title_meta.director` (`/api/title-meta`): مخرجُ الفيلم من الطاقم، وصانعُ
 * المسلسل من `created_by` — فالمقارنةُ تقارن الشيءَ بمثله. عطلُ الشبكة يُرمى (انظر `titleCandidates`).
 */
export async function titleMakers(kind: "movie" | "tv", id: number): Promise<string[] | null> {
  if (!Number.isInteger(id) || id <= 0) return null;
  if (kind === "tv") {
    const d = await tmdbRaw<{ created_by?: { name?: string }[] }>(`/tv/${id}`, { language: "en-US" });
    return (d.created_by ?? []).map((c) => c.name ?? "").filter(Boolean);
  }
  const c = await tmdbRaw<{ crew?: { job?: string; name?: string }[] }>(`/movie/${id}/credits`, { language: "en-US" });
  return (c.crew ?? []).filter((x) => x.job === "Director").map((x) => x.name ?? "").filter(Boolean);
}

/**
 * 🆕 T675 — **هدفُ النقل حيٌّ في TMDB؟ وسنتُه** (يُتحقَّق قبل أن تُنقل إليه صفوفُ أحد). `null` = TMDB قال «غير موجود»؛ وعطلُ الشبكة
 * يُرمى (انظر `titleCandidates`).
 */
export async function titleProbe(kind: "movie" | "tv", id: number): Promise<{ year: number | null } | null> {
  if (!Number.isInteger(id) || id <= 0) return null;
  try {
    const d = await tmdbRaw<{ id?: number; release_date?: string; first_air_date?: string }>(`/${kind}/${id}`, { language: "en-US" });
    if (d.id !== id) return null;
    const y = Number(((kind === "movie" ? d.release_date : d.first_air_date) ?? "").slice(0, 4));
    return { year: Number.isInteger(y) && y > 0 ? y : null };
  } catch (e) {
    if (isTmdbNotFound(e)) return null;
    throw e;
  }
}

/** 🆕 T675 — `findByImdb` بلا ابتلاع العطل: `null` = TMDB أجاب ولا عملَ بهذا الرقم، والعطلُ يُرمى (انظر `titleCandidates`) */
export async function imdbToTmdb(imdb: string, kind: "movie" | "tv"): Promise<number | null> {
  if (!/^tt\d{5,10}$/.test(imdb)) return null;
  const data = await tmdbRaw<{ movie_results?: { id?: number }[]; tv_results?: { id?: number }[] }>(`/find/${imdb}`, {
    external_source: "imdb_id",
    language: "en-US",
  });
  const id = (kind === "movie" ? data.movie_results : data.tv_results)?.[0]?.id;
  return Number.isInteger(id) && (id as number) > 0 ? (id as number) : null;
}

/**
 * 🆕 **مواسمُ مسلسلٍ وعددُ حلقاتها** (Stremio · أنمي Kitsu، ٢٢ أكتوبر): ما يحتاجه `placeKitsuEpisode` ليضع حلقةَ Kitsu
 * في موسمها عند TMDB. النداءُ نفسُه المخبَّأُ لصفحة المسلسل (`/tv/{id}`)، والفشلُ قائمةٌ فارغة ⇐ لا إشارة.
 */
export async function tvSeasonCounts(tmdbId: number): Promise<{ season_number?: number; episode_count?: number }[]> {
  if (!Number.isInteger(tmdbId) || tmdbId <= 0) return [];
  try {
    const data = await tmdbRaw<{ seasons?: { season_number?: number; episode_count?: number }[] }>(`/tv/${tmdbId}`);
    return Array.isArray(data.seasons) ? data.seasons : [];
  } catch {
    return [];
  }
}

/**
 * 🔴 🆕 **صيغُ اسمِ العمل كلُّها — الجسرُ الثالثُ إلى IMDb** (D-430،
 * دَينُ D-414 المعلَن).
 *
 * ================= لماذا احتجناه =================
 *
 * **جسران سقطا على عملٍ عربيٍّ واحد**: TMDB لا تحمل له `imdb_id`
 * (الجسرُ الأوّل)، **والبحثُ بالاسم في OMDb لا يطابق** (الجسرُ الثاني)
 * **لأن الحرفَ يختلف**: TMDB تكتبه `Fi El La La Land` وIMDb تكتبه
 * `Fi Al La La Land` — **وحرفٌ واحدٌ يمنع المطابقة.**
 *
 * **والاسمُ المنقولُ عن العربيّة لا صيغةَ واحدةَ له أصلاً** (`El`/`Al`،
 * `Ain`/`Ayn`، `Mohamed`/`Muhammad`) — **فالبحثُ بصيغةٍ واحدةٍ رهانٌ
 * على أن يكون اختيارُ TMDB هو اختيارَ IMDb**، وهو رهانٌ يخسر كثيراً.
 *
 * **وTMDB تحمل الصيغَ كلَّها** في `/alternative_titles` — **بيانٌ عندنا
 * لم نكن نسأل عنه** (سيرةُ `Rated` في D-286 و`votes` في D-132).
 *
 * ================= وحدودُه =================
 *
 * ⚠️ **ولا يقع هذا النداءُ إلّا بعد سقوط الجسرين** (D-152): أكثرُ
 * الأعمال يصلها معرّفُها من TMDB مباشرةً، **فالكلفةُ صفرٌ لها.**
 * ⚠️ **والمسارُ يختلف بين فيلمٍ ومسلسل**: الفيلمُ يعيد `titles` والمسلسلُ
 * يعيد `results` — **وقارئٌ يفترض مفتاحاً واحداً يعود فارغاً بصمت.**
 * ⚠️ **وسقفٌ على الصيغ**: كلُّ صيغةٍ رحلةُ OMDb، **وعملٌ بأربعين صيغةً
 * أربعون رحلة** — **فالسقفُ ستٌّ**، وتُرتَّب الإنجليزيّةُ أوّلاً لأن
 * IMDb تكتب بالحروف اللاتينيّة.
 * **والمكرَّرُ يسقط** (حسّاسيّةُ الحالة ملغاة) فلا نسأل مرّتين عن اسمٍ
 * واحد.
 */
export async function altTitles(
  mediaType: "tv" | "movie",
  id: number,
  limit = 6,
): Promise<string[]> {
  try {
    const data = await tmdb<{
      titles?: { iso_3166_1?: string; title?: string }[];
      results?: { iso_3166_1?: string; title?: string }[];
    }>(`/${mediaType}/${id}/alternative_titles`);
    const rows = data.titles ?? data.results ?? [];
    /* **الإنجليزيّةُ أوّلاً**: IMDb عنوانُها لاتينيٌّ، **وصيغةٌ عربيّةٌ
       تُبحث في OMDb رحلةٌ ضائعة** — لكنها لا تُحذف، تُؤخَّر (D-063). */
    const en = rows.filter((r) => /^(US|GB|CA|AU)$/i.test(r.iso_3166_1 ?? ""));
    const rest = rows.filter((r) => !en.includes(r));
    const out: string[] = [];
    const seen = new Set<string>();
    for (const r of [...en, ...rest]) {
      const t = (r.title ?? "").trim();
      if (t.length < 3) continue;
      const k = t.toLowerCase();
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(t);
      if (out.length >= limit) break;
    }
    return out;
  } catch {
    /* **الغيابُ يعني «لا صيغةَ أخرى» لا عطلاً** (D-063) */
    return [];
  }
}

/**
 * 🔴 🆕 **قائمةٌ فارغةٌ بلغة القارئ تُجلب باللغة الأخرى** (D-1254، بلاغُ أحمد بلقطة على Black Clover،
 * ٣ أكتوبر ٢٠٢٦: «لكن الحلقة مهي ظاهرة؟»).
 *
 * **المقيس من متصفّحه في اللحظة نفسِها**: `/tv/73223/season/2` بـ`en-US` يعيد `episodes: []` وبـ`ar-SA`
 * يعيد الحلقةَ الأولى بتاريخها — لكلِّ لغةٍ نسخةٌ مستقلّةٌ عند TMDB (وفي خبيئتنا)، وقد تتأخّر إحداهما
 * ساعات. فالموسمُ كان يُفتح فارغاً لمن واجهتُه إنجليزيّة.
 *
 * **والأصلُ لغةُ القارئ دائماً**: البديلةُ تُسأل حين تخلو قائمتُه وحدَه، ولا يُحفظ منها شيء — فمتى
 * عادت نسختُه عادت أسماؤها (أحمد: «وإذا جاء بالإنجليزي ترجع إنجليزي صح؟»). والتأشيرُ برقم الموسم
 * والحلقة لا بالاسم، فما عُلِّم والاسمُ بلغةٍ أخرى يبقى معلَّماً. فشلُ البديلة يعيد الأصلَ كما هو.
 */
/**
 * 🆕 D-1614b — **حلقةٌ واحدة** (`/tv/{id}/season/{s}/episode/{e}`) — لجدول المسلسل الطويل في التقويم: موسمُ كونان في TMDB
 * قرابةَ ١٢٠٠ حلقة في ملفٍّ واحد يتجاوز سقفَ الخبيئة ومهلةَ التقويم، والحكمُ على الإيقاع يحتاج تاريخَ حلقةٍ واحدةٍ قبل الأخيرة لا الموسم.
 */
export async function getEpisode(tvId: number, seasonNumber: number, episodeNumber: number): Promise<Episode> {
  return tmdb<Episode>(`/tv/${tvId}/season/${seasonNumber}/episode/${episodeNumber}`);
}

/** 🆕 D-1618 — مجموعاتُ الحلقات البديلة لعمل (آركات · مواسمُ بثّ · إنتاج) — رؤوسُها بلا حلقات */
export interface EpisodeGroupSummary {
  id: string;
  name: string;
  type: number;
  group_count: number;
  episode_count: number;
}

export async function getEpisodeGroups(tvId: number): Promise<EpisodeGroupSummary[]> {
  /* اللغةُ صريحةٌ: أسماءُ المجموعات لا تُترجم، والنداءُ يُنادى داخل خبيئةٍ (`lib/seasonParts`) لا تقرأ الكوكي */
  const r = await tmdb<{ results?: EpisodeGroupSummary[] }>(`/tv/${tvId}/episode_groups`, { language: "en-US" });
  return r.results ?? [];
}

/** 🆕 D-1618 — مجموعةٌ واحدة بحلقاتها (الموسمُ والرقم يكفيان الأجزاء) */
export async function getEpisodeGroup(id: string): Promise<{
  id: string;
  type: number;
  groups: { name: string; order: number; episodes: { season_number: number; episode_number: number }[] }[];
}> {
  return tmdb(`/tv/episode_group/${encodeURIComponent(id)}`, { language: "en-US" });
}

/**
 * 🆕 T799 — **أسماءُ حلقات موسمٍ بلغةٍ بعينها** لسطر «اسم الحلقة» في بطاقة رأي الحلقة بالمجتمع (أحمد ٦ ديسمبر: «عنوان الحلقة كذلك»).
 * اللغةُ يختارها السائل (قاعدةُ الأسماء: الإنجليزيُّ إلّا لعملٍ عربيّ) فلا يمرّ بخريطة أسماء الأعمال. الاسمُ العامّ («Episode 3» ·
 * «الحلقة ٣») ليس اسماً — لا يُعاد. والفشلُ خريطةٌ فارغة: البطاقةُ تُرسم بلا السطر.
 */
export async function episodeNames(tvId: number, seasonNumber: number, language: "en-US" | "ar-SA"): Promise<Map<number, string>> {
  const out = new Map<number, string>();
  try {
    /* `rail`: محاولةٌ واحدةٌ قصيرة — سطرٌ تجميليّ لا يؤخّر خطَّ المجتمع (مراجعةُ T799) */
    const s = await tmdbRaw<SeasonDetails>(`/tv/${tvId}/season/${seasonNumber}`, { language }, true);
    for (const e of s.episodes ?? []) {
      const n = (e.name ?? "").trim();
      if (!n || /^(?:episode|ep\.?|الحلق[ةه]|حلق[ةه])\s*(?:#|رقم\s*)?[\d٠-٩۰-۹]+\.?$/i.test(n)) continue;
      out.set(e.episode_number, n);
    }
  } catch {
    /* بلا اسم — السطرُ يغيب */
  }
  return out;
}

export async function getSeason(tvId: number, seasonNumber: number): Promise<SeasonDetails> {
  const path = `/tv/${tvId}/season/${seasonNumber}`;
  const season = await tmdb<SeasonDetails>(path);
  if (season.episodes?.length) return season;
  const other = (await tmdbLanguage()) === "en-US" ? "ar-SA" : "en-US";
  const alt = await tmdb<SeasonDetails>(path, { language: other }).catch(() => null);
  return alt?.episodes?.length ? { ...season, episodes: alt.episodes } : season;
}

/**
 * الأعلى تقييماً عالمياً هذا الأسبوع.
 *
 * TMDB لا يوفّر «أعلى تقييماً لهذا الأسبوع» جاهزاً — قائمة top_rated عنده
 * تاريخية لا أسبوعية. فالمعيار هنا: رائج هذا الأسبوع + تجاوز عتبة أصوات
 * تمنع عملاً بثلاثة أصوات من التصدّر.
 */
export async function topRatedThisWeek(minVotes = 150): Promise<SearchResult[]> {
  const rows = await trending();
  return rows
    .filter((r) => (r.vote_count ?? 0) >= minVotes && r.vote_average > 0)
    .sort((a, b) => b.vote_average - a.vote_average);
}

/** معرّف كلمة «anime» المفتاحية في TMDB — أدقّ من الاعتماد على نوع الرسوم وحده */
export const ANIME_KEYWORD = "210024";

/**
 * هل هذا العمل أنمي؟
 *
 * المعيار: رسوم متحركة (النوع ١٦) + بلد المنشأ اليابان. الاكتفاء بنوع
 * الرسوم كان يصنّف «عائلة سمبسون» أنمي، والاكتفاء باليابان يصنّف كل دراما
 * يابانية أنمي.
 */
/**
 * A-68 (المدقّق ١٩ نوفمبر) — **عملٌ حذفه TMDB** يرمي `TMDB /tv/<id> failed: 404` (نصُّ الخطأ يُبنى في `tmdbFetch` أعلاه بهذا الشكل).
 * يعرفه مسارُ العمل في الواجهة فيجيب «غير موجود» بدل خطأٍ عامٍّ يُسجَّل في مجموعات الأخطاء.
 * الشكلُ هنا مقرونٌ بنصّ الرمي: إن تغيّر أحدهما فليتغيّر الآخر.
 */
export function isTmdbNotFound(e: unknown): boolean {
  return e instanceof Error && /^TMDB \/(?:tv|movie)\/\d+ failed: 404$/.test(e.message);
}

/**
 * A-79 (المدقّق ٢٤ نوفمبر) — **موسمٌ حذفه TMDB** يرمي `TMDB /tv/<id>/season/<n> failed: 404`. دالّةٌ منفصلة لا توسيعٌ
 * لـ`isTmdbNotFound`: موسمٌ مفقود داخل صفحة عملٍ موجود لا يجعل العملَ كلَّه «غير موجود».
 */
export function isTmdbSeasonNotFound(e: unknown): boolean {
  return e instanceof Error && /^TMDB \/tv\/\d+\/season\/\d+ failed: 404$/.test(e.message);
}

export function isAnime(tv: {
  genres?: { id: number }[];
  origin_country?: string[];
}): boolean {
  const animated = (tv.genres ?? []).some((g) => g.id === 16);
  const japanese = (tv.origin_country ?? []).includes("JP");
  return animated && japanese;
}

/**
 * أفضل عشرة أنمي هذا الأسبوع.
 *
 * لا يوجد «رائج» مقصور على الأنمي في TMDB، فنستخدم الاستكشاف بكلمة الأنمي
 * المفتاحية مرتّباً بالرواج، ثم نرتّب بالتقييم بنفس منطق القائمتين
 * الأخريين — لتبقى الصفوف الثلاثة متّسقة في معناها.
 */
export async function topTenAnimeThisWeek(
  limit = 10,
  /** نافذة زمنية اختيارية (D-099): شهر/سنة = أنمي بدأ بثّه في المدى،
      مرتّباً بالشعبية — نفس دلالة نافذتَي الأفلام والمسلسلات */
  range?: { from: string; to: string },
): Promise<SearchResult[]> {
  const data = await railTmdb<{ results: SearchResult[] }>("/discover/tv", {
    with_keywords: ANIME_KEYWORD,
    sort_by: "popularity.desc",
    include_adult: "false",
    "vote_count.gte": "50",
    ...(range ? { "first_air_date.gte": range.from, "first_air_date.lte": range.to } : {}),
  });
  const rows = (data.results ?? [])
    .filter((r) => r.poster_path && r.vote_average > 0)
    .map((r) => ({ ...r, media_type: "tv" as const }));

  return pickByVotes(rows, limit);
}

/**
 * سُلّمُ عتبات الأصوات — يُنزِل العتبة حتى يمتلئ الصفّ.
 *
 * كانت منسوخةً حرفياً في صفَّي «أفضل ١٠»، فجاء صفُّ أفلام الأنمي يطلب
 * ثالثة — وسلسلةٌ منسوخة في ثلاثة مواضع عيبٌ لا أسلوب (D-145).
 * عتبةٌ ثابتة تُفرغ الصفّ في أسبوعٍ هادئ، ومنخفضةٌ تُدخل ما لا يستحقّ،
 * فالسلّم يأخذ أعلى عتبةٍ تملأ الصفّ.
 */
function pickByVotes(rows: SearchResult[], limit: number): SearchResult[] {
  for (const floor of [300, 100, 25, 0]) {
    const picked = rows
      .filter((r) => (r.vote_count ?? 0) >= floor)
      .sort((a, b) => b.vote_average - a.vote_average);
    if (picked.length >= limit || floor === 0) return picked.slice(0, limit);
  }
  return [];
}

/**
 * أفضل عشرة **أفلام** أنمي — نظيرُ صفّ المسلسلات على جهة الأفلام (D-169).
 *
 * **ولماذا دالّةٌ ثانية لا معاملٌ في الأولى:** مدى المسلسل
 * `first_air_date` ومدى الفيلم `primary_release_date`، والمسار مختلف
 * (`/discover/tv` و`/discover/movie`). دمجُهما ثلاثةُ فروعٍ داخل دالّةٍ
 * واحدة تُقرأ أسوأ من نسختين صريحتين — والمشترك مُستخرَجٌ فعلاً في
 * `ANIME_KEYWORD` و`pickByVotes`.
 */
export async function topTenAnimeMoviesThisWeek(
  limit = 10,
  range?: { from: string; to: string },
): Promise<SearchResult[]> {
  const data = await railTmdb<{ results: SearchResult[] }>("/discover/movie", {
    with_keywords: ANIME_KEYWORD,
    sort_by: "popularity.desc",
    include_adult: "false",
    "vote_count.gte": "50",
    ...(range
      ? { "primary_release_date.gte": range.from, "primary_release_date.lte": range.to }
      : {}),
  });
  const rows = (data.results ?? [])
    .filter((r) => r.poster_path && r.vote_average > 0)
    .map((r) => ({ ...r, media_type: "movie" as const }));
  return pickByVotes(rows, limit);
}

/**
 * أفضل عشرة من نوع واحد هذا الأسبوع.
 *
 * الرائج أسبوعياً مُرشَّحاً بعتبة أصوات ثم مرتَّباً بالتقييم. العتبة تنزل
 * تدريجياً إن لم تكتمل العشرة، فالقائمة لا تعود ناقصة في أسبوع هادئ.
 */
export async function topTenThisWeek(
  mediaType: MediaType,
  limit = 10,
): Promise<SearchResult[]> {
  /* 🆕 **صفحةٌ ثانيةٌ حين يُطلب أكثرُ من صفحة** (D-322): صفحةُ الرائج
     عشرون صفّاً، **ومن يطلب خمسةً وعشرين لا يستطيع أن يعطيه أحدٌ أكثرَ
     ممّا جلب.** والمستدعي يطلب هامشاً لأن حارسَه يُسقط (D-185/D-189)،
     **فبِركةٌ بحجم الحدّ تُفسد الحارسَ الذي فوقها.** */
  const pages = limit > 20 ? [1, 2] : [1];
  const got = await Promise.all(
    pages.map((page) =>
      railTmdb<{ results: SearchResult[] }>(`/trending/${mediaType}/week`, {
        page: String(page),
      }).catch(() => ({ results: [] as SearchResult[] })),
    ),
  );
  const data = { results: got.flatMap((d) => d.results ?? []) };
  const rows = (data.results ?? [])
    .filter((r) => r.poster_path && r.vote_average > 0)
    /* **ولا تصفيةَ أنميٍ هنا بعد اليوم (D-175).** كانت هنا: تُسقط من
       المسلسلات كلَّ ما نوعُه «رسوم» (١٦). وسقطت لسببين:

       ١) **كانت تعمل في مسارٍ واحدٍ من ثلاثة.** هذه الدالة مسارُ «هذا
          الأسبوع بلا فلتر» وحده — وبمجرّد اختيار نوعٍ أو نافذةِ شهرٍ أو
          سنة تُنادى `topTenGenreThisWeek` أو `topByFilter` بدلاً منها،
          **فيعود الأنمي**. («المحقّق كونان» رابعَ «أفضل ١٠ مسلسلات» في
          «جريمة · التسعينات» على الموقع الحيّ، ١١ أغسطس.)
       ٢) **وكانت تُسقط ما لا يُراد إسقاطه.** النوع ١٦ وحدَه يشمل
          «ريك آند مورتي»، **وأحمد طلب بقاءه صراحةً**: «إزالة الأنمي
          **الياباني**… فيه قائمة للإنمي الياباني». والقاعدةُ الصحيحة
          (نوع ١٦ **ولغةٌ يابانية**) مكتوبةٌ في `looksAnime` وفي
          `topChart.filterRail` — فكانت هذه نسخةً ثالثةً تخالفهما.

       فالتصفيةُ صعدت إلى موضع النداء في `news/page.tsx` بـ`looksAnime`،
       **حيث تمرّ المساراتُ الثلاثة كلُّها**، وحيث يقف رفُّ الأفلام أصلاً. */
    .map((r) => ({ ...r, media_type: mediaType }));

  return pickByVotes(rows, limit);
}

/** الأكثر رواجاً عالمياً هذا الأسبوع — ترتيب TMDB نفسه */
export async function mostPopularThisWeek(): Promise<SearchResult[]> {
  const rows = await trending();
  return [...rows].sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0));
}

/**
 * **الأكثرُ شعبيةً ممّا يُعرف فعلاً** — شعبيةٌ بحاجزِ جودةٍ وحاجزِ أصوات
 * (D-202، بلاغ أحمد بلقطة: صفُّ «الأكثر شعبية» كان **Secret Story ٤٫٦ ·
 * Paradise Hotel ٤٫٣ · Paradise Hotel ٤٫١ · Big Brother**).
 *
 * **والسببُ في المقياس لا في التطبيق:** `popularity` عند TMDB **رقمُ حركةٍ
 * لا رقمُ جودة** — يُحسب من المشاهدات والبحث والإضافات في اليوم. وبرامجُ
 * الواقع الأوروبية تُنتج نسخةً وطنيةً كلَّ موسم، **فتتصدّر الحركةَ يومياً
 * بأصواتٍ قليلةٍ وتقييماتٍ متدنّية**. فقائمةُ `/popular` العارية تُعطي
 * «الأكثرَ حركةً»، **وأحمد يطلب «الأكثرَ شعبيةً ومعروفاً جداً» — وهما
 * ليسا الشيءَ نفسه.**
 *
 * **فحاجزان، وكلُّ واحدٍ يقتل نصفَ المشكلة:**
 * - `vote_count.gte` — **«معروفٌ جداً» تعني أن كثيرين قيّموه**، لا أن
 *   كثيرين فتحوه أمس. وهو ما يُسقط النسخَ الوطنية: لكلٍّ صفٌّ منفصل عند
 *   TMDB بأصواتٍ معدودة (**ولهذا ظهر «Paradise Hotel» مرّتين**).
 * - `vote_average.gte` — حاجزُ جودةٍ صريح. **٦٫٥ لا ٧٫٥:** الأعلى يُسقط
 *   أعمالاً جماهيريةً حقيقية، والصفُّ ليس «أفضل ٢٥٠» — له رفُّه.
 *
 * **والصفحتان لا واحدة:** الحاجزان يُسقطان كثيراً، فبِركةٌ بحجم المطلوب
 * تعود ناقصة — **وهو درسُ D-185 حرفياً** (بِركةٌ بحجم الحدّ تُفسد الحاجز
 * الذي فوقها).
 */
export async function popularWellKnown(
  mediaType: MediaType,
  f: DiscoverFilter,
  pages = 2,
  minVotes = 1500,
  minRate = 6.5,
  /**
   * 🆕 **كم صفّاً يكفي قبل النزول درجةً؟** (D-378) — الحدُّ الذي يطلبه
   * المستدعي؛ **وصفرٌ يعني «لا تنزل»** (السلوكُ القديم حرفاً).
   */
  want = 0,
): Promise<SearchResult[]> {
  /**
   * 🆕 **سُلَّمُ حواجز، لا حاجزٌ واحد** (D-378، بلاغُ أحمد: «مو معقول
   * أفلتر على العربية ويجيب لي top 10 فقط»).
   *
   * **المقيس:** الحاجزان ١٥٠٠ صوتاً و٦٫٥ **مكتوبان لبِركةٍ عالميّة**
   * (D-202: «Paradise Hotel» بأصواتٍ قليلة). **وبِركةُ لغةٍ بعينها لا
   * تبلغهما**: العربيُّ والكوريُّ القديم وأيُّ نوعٍ ضيّق — **فيعود الصفُّ
   * فارغاً، ويقرأ القارئُ «لا يوجد» بينما الجواب موجودٌ تحت الحاجز.**
   *
   * **والعلاجُ هو علاجُ `topByFilter` نفسُه** (السطور أدناه): يُجرَّب
   * الأعلى، **فإن لم يبلغ المطلوبَ نزلنا درجةً** — **فالصفُّ يبقى
   * «الأكثرَ شعبيةً فيما اخترتَه» لا فيما اخترناه نحن.**
   * ⚠️ **ولا يُدهس حاجزُ المستخدم إن كان أعلى** في أيّ درجة.
   */
  const rungs: { votes: number; rate: number }[] = [
    { votes: minVotes, rate: minRate },
    { votes: 300, rate: 6 },
    { votes: 50, rate: 0 },
    /* 🔴 **ودرجةٌ بلا حاجزِ أصوات — للبِرَك الضيّقة وحدَها** (D-378،
       قِيس على الموقع: «الأكثر شعبية» بالعربية أعطت **أربعة** عند
       `vote_count >= 50`). **والحاجزُ وُضع ليمنع نكرةً من تصدّر رفٍّ
       عالميّ** (D-202)، **وفي بِركةٍ لغتُها مختارةٌ يمنع الجوابَ نفسَه**
       — **و«الأكثر شعبيةً بالعربية» يعني ترتيبَ العربيّ بالشعبية، لا
       العربيَّ الذي بلغ حاجزاً عالميّاً.**
       ⚠️ **ولا تُبلَغ إلا بعد أن تعجز الثلاثُ فوقها**، فالرفُّ العالميُّ
       لا يمرّ بها أصلاً. */
    { votes: 0, rate: 0 },
  ];

  let best: SearchResult[] = [];
  for (const rung of rungs) {
    /* 🆕 **صفحاتُ الدرجة الواحدة تُجلب معاً لا واحدةً فواحدة** (جولة
       /news، D-515): كانت `await` داخل الحلقة — ثلاثُ رحلاتٍ متتاليات
       في المسار البارد لبياناتٍ مستقلّةٍ تماماً. **النتيجةُ نفسُها
       حرفاً**: الترتيبُ ترتيبُ الصفحات (الدمجُ بالفهرس)، **وفشلُ صفحةٍ
       يُسقطها وما بعدها** كما كان يفعل `break` — لا أقلَّ ولا أكثر.
       والدرجاتُ تبقى سلّماً متتالياً: نزولُها قرارٌ لا يوازى. */
    const fetched = await Promise.all(
      Array.from({ length: Math.max(1, pages) }, (_, i) => i + 1).map((page) =>
        railTmdb<{ results: SearchResult[] }>(`/discover/${mediaType}`, {
          ...discoverParams(mediaType, f),
          sort_by: "popularity.desc",
          "vote_count.gte": String(rung.votes),
          /* **ولا يُدهس حاجزُ المستخدم إن كان أعلى**: من اختار «٨ فأعلى» في
             الفلتر لا يُخفَّض له إلى ٦٫٥ (`discoverParams` كتبها قبلنا). */
          ...(rung.rate && !(f.minRate && f.minRate >= rung.rate)
            ? { "vote_average.gte": String(rung.rate) }
            : {}),
          page: String(page),
        }).catch(() => null),
      ),
    );
    const out: SearchResult[] = [];
    for (const data of fetched) {
      if (data === null) break; // صفحةٌ سقطت: ما بعدها يسقط كسلوك break القديم
      out.push(
        ...(data.results ?? [])
          .filter((r) => r.poster_path)
          .map((r) => ({ ...r, media_type: mediaType })),
      );
    }
    if (out.length > best.length) best = out;
    /* **الدرجةُ الأولى تكفي في البِركة العالميّة فلا يُدفع نداءٌ ثانٍ** */
    if (!want || best.length >= want) break;
  }
  return best;
}

// ============================================================
//  الترايلر وأين تشاهده
// ============================================================

export interface Video {
  key: string;
  site: string;
  type: string;
  name: string;
  official: boolean;
  size: number;
  /** لغةُ المقطع (ISO 639-1) — بها يُفرَز الردُّ الواحد إلى محلّيٍّ وإنجليزيّ (D-896) */
  iso_639_1?: string;
}

/**
 * 🆕 **مقاطعُ العمل برحلةٍ واحدة** (D-896، ذيلُ `LOOPZ-AUD-0074` للقارئ
 * العربيّ). كان الترايلرُ يُطلب بالعربيّة **ثمّ** — حين لا مقطعَ عربيّاً،
 * وهي الحالُ الغالبة — بالإنجليزيّة: رحلتان متسلسلتان من `bom1`، فكان
 * الترايلرُ آخرَ ما يصل في بثّ الصفحة (+250…+360 ms بعد الترويسة حتى
 * بعد D-889). TMDB تقبل `include_video_language` فيعود الردُّ الواحد
 * بالعربيّ والإنجليزيّ معاً، **والتفضيلُ كما كان**: مقاطعُ لغة القارئ
 * أوّلاً، فإن خلت فالإنجليزيّة. بالإنجليزيّة نداءٌ واحدٌ كما كان.
 * (مفتاحُ الكاش يتغيّر بالمعامل الجديد — مدخلٌ جديد لكلِّ عمل عربيّاً.)
 */
async function readVideosOnce(
  mediaType: MediaType,
  id: number,
): Promise<{ local: Video[]; en: Video[] }> {
  const lang = await tmdbLanguage();
  if (lang === "en-US") {
    const r = await tmdb<{ results: Video[] }>(`/${mediaType}/${id}/videos`);
    return { local: r.results ?? [], en: [] };
  }
  const r = await tmdb<{ results: Video[] }>(`/${mediaType}/${id}/videos`, {
    include_video_language: "ar,en",
  });
  const all = r.results ?? [];
  return {
    local: all.filter((v) => v.iso_639_1 === "ar"),
    en: all.filter((v) => v.iso_639_1 !== "ar"),
  };
}

/**
 * أفضل ترايلر متاح لعمل معيّن.
 *
 * الترتيب: ترايلر رسمي ← ترايلر ← تيزر ← أي مقطع يوتيوب. ويُطلب باللغة
 * المختارة أولاً، فإن لم يوجد مقطع عربي رجعنا للإنجليزية — أغلب الأعمال
 * الأجنبية ليس لها ترايلر مرفوع بالعربية.
 */
/**
 * 🆕 **ومعه بدائلُه مرتّبةً** (D-743، بلاغُ أحمد بلقطة: «الفيديو يقول ما
 * هو مسموح في دولتك»).
 *
 * 🔑 **ولا سبيلَ إلى معرفة الحجب قبل التشغيل**: **TMDB لا تعرف أين
 * يُحجب المقطع، ويوتيوب لا يقول إلّا للمشغّل نفسِه** — **فالحجبُ لا
 * يُتوقّع، يُكتشف.** **والمقطعُ الواحدُ يعني أنّ اكتشافَه نهايةُ
 * الطريق؛ والقائمةُ تعني أنّه بدايةُ المحاولة الثانية.**
 * ⚠️ **ولا نداءَ إضافيّ**: **القائمةُ في الردّ نفسِه الذي كنّا نقرأ
 * منه واحداً ونرمي الباقي** — **الثمنُ حقلٌ في الذاكرة لا رحلةُ شبكة.**
 * ⚠️ **وخمسةٌ سقفاً**: **ما بعد الخامس ليس تريلراً غالباً** (مقاطعُ
 * وراء الكواليس ولقطاتٌ قصيرة)، **وقائمةٌ بلا سقفٍ تحمل رديئاً باسم
 * الاحتياط.**
 */
/**
 * 🆕 **مقطعٌ واحدٌ بهويّته** (D-772) — **الاسمُ والنوعُ يُحملان مع
 * المفتاح لا يُرميان**: العلفُ صار يعرض بطاقةً لكلِّ مقطعٍ لا لكلِّ
 * عمل، **وبطاقةٌ بلا وسمٍ يقول «تشويقة» أو «الإعلان ٢» تُقرأ تكراراً
 * لا تنويعاً.** **وردُّ TMDB يحملهما مجّاناً** — الرميُ كان اختياراً.
 */
export interface TrailerVideo {
  key: string;
  name: string;
  type: string;
  official: boolean;
}

export async function getTrailerKeys(
  mediaType: MediaType,
  id: number,
): Promise<{ keys: string[]; name: string; videos: TrailerVideo[] } | null> {
  /* **والترتيبُ ترتيبُ `pick` نفسُه ممدوداً** (القاعدة ٦): الرسميُّ ثمّ
     التريلر ثمّ التشويقة ثمّ ما بقي — **ومعيارُ الأوّل هو معيارُ
     البديل، وإلّا صار البديلُ تنازلاً لا احتياطاً.** */
  const rank = (v: Video) =>
    v.type === "Trailer" && v.official ? 0 : v.type === "Trailer" ? 1 : v.type === "Teaser" ? 2 : 3;
  const order = (vids: Video[]) => {
    const yt = vids.filter((v) => v.site === "YouTube" && v.key);
    const seen = new Set<string>();
    return yt
      .slice()
      .sort((a2, b2) => rank(a2) - rank(b2))
      .filter((v) => (seen.has(v.key) ? false : (seen.add(v.key), true)))
      /* 🆕 **والسقفُ ثمانٍ لا خمس** (D-772): **قِيس على المنشور أنّ
         عشرةً من أربعةَ عشرَ عملاً كانت تبلغ الخمسةَ بالضبط** — **رقمٌ
         يبلغه أغلبُ الصفّ سقفٌ يقصّ لا حدٌّ يصف.** **ولا نداءَ جديد**:
         الردُّ نفسُه يحملها، **والقصُّ كان عندنا لا عندهم.** */
      .slice(0, 8);
  };


  const out = (vids: Video[]) => ({
    keys: vids.map((v) => v.key),
    name: vids[0].name,
    videos: vids.map((v) => ({
      key: v.key,
      name: v.name,
      type: v.type,
      official: !!v.official,
    })),
  });

  /* D-896: رحلةٌ واحدة بدل رحلتين — الترتيبُ نفسُه: المحلّيُّ ثمّ الإنجليزيّ */
  let sets: { local: Video[]; en: Video[] };
  try {
    sets = await readVideosOnce(mediaType, id);
  } catch {
    return null;
  }
  const local = order(sets.local);
  if (local.length) return out(local);
  const en = order(sets.en);
  return en.length ? out(en) : null;
}

export async function getTrailer(
  mediaType: MediaType,
  id: number,
): Promise<{ key: string; name: string } | null> {
  const pick = (vids: Video[]) => {
    const yt = vids.filter((v) => v.site === "YouTube" && v.key);
    return (
      yt.find((v) => v.type === "Trailer" && v.official) ??
      yt.find((v) => v.type === "Trailer") ??
      yt.find((v) => v.type === "Teaser") ??
      yt[0] ??
      null
    );
  };

  /* D-896: رحلةٌ واحدة بدل رحلتين — التفضيلُ نفسُه: المحلّيُّ ثمّ الإنجليزيّ */
  try {
    const { local, en } = await readVideosOnce(mediaType, id);
    const found = pick(local) ?? pick(en);
    return found ? { key: found.key, name: found.name } : null;
  } catch {
    return null;
  }
}

export interface Provider {
  provider_id: number;
  provider_name: string;
  logo_path: string | null;
  /** أولوية العرض العالمية — تقريبيةٌ ولا تصلح وحدها لترتيب قائمة بلد */
  display_priority?: number;
  /** أولوية العرض داخل كل بلد — هي الصحيحة عند ترتيب قائمة بلدٍ بعينه */
  display_priorities?: Record<string, number>;
}

export interface WatchOptions {
  /** اشتراك — نتفلكس وشاهد وغيرها */
  flatrate: Provider[];
  /** إيجار */
  rent: Provider[];
  /** شراء */
  buy: Provider[];
  /** مجاني بإعلانات */
  free: Provider[];
  /**
   * 🔴 🆕 **الطبقةُ الخامسة: مجّانيٌّ بإعلانات عند JustWatch** (D-415،
   * بلاغُ أحمد بثلاث لقطات: Google وJustWatch كلاهما يقول «شاهد —
   * مجّاناً» لعملٍ صفحتُنا تقول عنه لا شيء).
   *
   * **وTMDB تفصل `free` عن `ads`**: الأولى بلا مقابلٍ ولا إعلان،
   * **والثانية مجّانيّةٌ بفواصلَ إعلانيّة** — **وهي التي تعيش فيها أكثرُ
   * المنصّات العربيّة** (شاهد · Yango Play). **وقارئُنا كان يقرأ أربعاً
   * من خمس**، **فعملٌ كلُّ مشاهديه يجدونه مجّاناً كان يُقرأ عندنا بلا
   * منصّة.**
   */
  ads: Provider[];
  /** رابط JustWatch الرسمي — TMDB تشترط عرضه مع البيانات */
  link: string | null;
}

/**
 * منصّات المشاهدة في بلد المستخدم.
 *
 * TMDB تُرجع خريطة بكل الدول؛ نأخذ بلد المستخدم أولاً ثم جيرانه ثم
 * أمريكا، لأن كثيراً من الأعمال غير مُدرجة تحت بلدٍ بعينه فتظهر الصفحة
 * بلا فائدة. والبلد المُجيب يعود مع النتيجة كي تسمّيه الواجهة حين يختلف
 * عن بلد المستخدم — إجابةٌ عن الجوار مقبولة، وإجابةٌ صامتة عنه ليست.
 */
export async function getWatchProviders(
  mediaType: MediaType,
  id: number,
  regions?: string[],
): Promise<{ region: string; options: WatchOptions } | null> {
  const chain = regions ?? regionChain(await watchRegion());
  try {
    const data = await tmdb<{
      results: Record<
        string,
        {
          link?: string;
          flatrate?: Provider[];
          rent?: Provider[];
          buy?: Provider[];
          free?: Provider[];
          ads?: Provider[];
        }
      >;
    }>(`/${mediaType}/${id}/watch/providers`);

    for (const region of chain) {
      const r = data.results?.[region];
      if (!r) continue;
      const options: WatchOptions = {
        flatrate: r.flatrate ?? [],
        rent: r.rent ?? [],
        buy: r.buy ?? [],
        free: r.free ?? [],
        ads: r.ads ?? [],
        link: r.link ?? null,
      };
      const any =
        options.flatrate.length ||
        options.rent.length ||
        options.buy.length ||
        options.free.length ||
        options.ads.length;
      if (any) return { region, options };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * أفضل عشرة من نوعٍ درامي محدّد هذا الأسبوع.
 *
 * الرائج أسبوعياً صفحةٌ واحدة (عشرون عملاً)، وتصفيتها بنوعٍ ضيّق كالغربيّ
 * قد تُخرج صفّاً من عملين. فإن لم تكتمل العشرة أكملناها من `discover`
 * بالنوع نفسه مرتّباً بالشعبية: الصفّ يبقى ممتلئاً، وصدارته تبقى لِما
 * يروج فعلاً هذا الأسبوع لأن الرائج يُوضع أوّلاً.
 */
export async function topTenGenreThisWeek(
  mediaType: MediaType,
  genreIds: number[],
  limit = 10,
): Promise<SearchResult[]> {
  if (!genreIds.length) return [];

  let picked: SearchResult[] = [];
  try {
    const data = await railTmdb<{ results: SearchResult[] }>(`/trending/${mediaType}/week`);
    picked = (data.results ?? [])
      .filter((r) => r.poster_path && r.vote_average > 0)
      .filter((r) => (r.genre_ids ?? []).some((id) => genreIds.includes(id)))
      .map((r) => ({ ...r, media_type: mediaType }))
      .sort((a, b) => b.vote_average - a.vote_average);
  } catch {
    /* تعذّر الرائج — نكمل من discover وحده */
  }
  if (picked.length >= limit) return picked.slice(0, limit);

  try {
    const data = await railTmdb<{ results: SearchResult[] }>(`/discover/${mediaType}`, {
      with_genres: genreIds.join("|"),
      sort_by: "popularity.desc",
      include_adult: "false",
      "vote_count.gte": mediaType === "movie" ? "50" : "20",
    });
    const seen = new Set(picked.map((r) => r.id));
    const extra = (data.results ?? [])
      .filter((r) => r.poster_path && !seen.has(r.id))
      .map((r) => ({ ...r, media_type: mediaType }));
    return [...picked, ...extra].slice(0, limit);
  } catch {
    return picked.slice(0, limit);
  }
}

/**
 * القادم قريباً من نوعٍ درامي محدّد.
 *
 * `upcoming` و`on_the_air` لا يقبلان نوعاً درامياً، فنطلب `discover`
 * بتاريخٍ مستقبليّ مرتّباً تصاعدياً — الأقرب صدوراً أوّلاً، كما يُقرأ صفّ
 * العدّ التنازلي.
 */
export async function upcomingByGenre(
  genreIds: number[],
  mediaType: MediaType,
): Promise<SearchResult[]> {
  if (!genreIds.length) return [];
  const today = new Date().toISOString().slice(0, 10);

  const params: Record<string, string> = {
    with_genres: genreIds.join("|"),
    include_adult: "false",
  };
  if (mediaType === "movie") {
    params.sort_by = "primary_release_date.asc";
    params["primary_release_date.gte"] = today;
  } else {
    params.sort_by = "first_air_date.asc";
    params["first_air_date.gte"] = today;
    params.include_null_first_air_dates = "false";
  }

  try {
    const data = await railTmdb<{ results: SearchResult[] }>(`/discover/${mediaType}`, params);
    return (data.results ?? [])
      .filter((r) => r.poster_path)
      .map((r) => ({ ...r, media_type: mediaType }));
  } catch {
    return [];
  }
}

// ============================================================
//  التصفّح بالفلتر الكامل — لغة، حقبة، تقييم
// ============================================================

/**
 * فلترُ تصفّحٍ كما يفهمه TMDB.
 *
 * حقولٌ خام لا كائنات `browse.ts`: هذه الطبقة لا تعرف الرقائق ولا الروابط،
 * تعرف معاملات `/discover` وحدها — فتبقى قابلةً للاستعمال من أي شاشة.
 */
export interface DiscoverFilter {
  /** معرّفات النوع الدرامي — تُجمع بـ«أو» */
  genreIds?: number[];
  /** لغة العمل الأصلية (ISO 639-1) */
  lang?: string | null;
  /** بلد الإنتاج (ISO 3166-1) — هو وحده ما يفصل السعوديّ عن المصريّ */
  country?: string | null;
  /** معرّف منصّة اشتراك عند TMDB — يلزمه `watch_region`. 🆕 T723 — أو عدّةُ معرّفاتٍ بـ«أو» (`8|1715`) */
  provider?: number | string | null;
  /** بلد المشاهدة الذي يُقاس عليه توفّر المنصّة */
  watchRegion?: string | null;
  /** أوّل تاريخ إصدارٍ مقبول (شامل) */
  from?: string | null;
  /** آخر تاريخ إصدارٍ مقبول (شامل) */
  to?: string | null;
  /** أدنى متوسّط تقييم */
  minRate?: number | null;
  /**
   * معرّفات كلماتٍ مفتاحية — **تُجمع بـ«و» لا بـ«أو»**.
   *
   * لأن مستدعيها يضع فيها شيئين مختلفَين في المعنى: مفتاحَ الأنمي
   * (شرطُ التبويب) ووسمَ الموضوع الذي اختاره الشخص. «أو» بينهما تعني
   * «أنمي **أو** زومبي» — أي كلَّ الأنمي وكلَّ أفلام الزومبي معاً،
   * وهو نقيضُ ما طُلب.
   */
  keywords?: string[];
  /**
   * حالةُ المسلسل عند TMDB — `with_status` (D-196، مواصفةُ أحمد: «Status»
   * محورٌ في تبويب المسلسلات وحده).
   *
   * **ورقمُ الحالة عند TMDB ثابتٌ موثَّق لا مخمَّن:** 0 قيدَ الإنتاج ·
   * 1 مخطَّط · 2 قيدَ الإنتاج · 3 مُنتهٍ · 4 مُلغى · 5 يُبثّ.
   * **ولا معنى له في الأفلام** — فـ`discoverParams` لا يُرسله إلا لـ`tv`،
   * وإرسالُه إلى `/discover/movie` يُرجع خطأً لا صفراً.
   */
  status?: string | null;
  /**
   * معرّفاتُ شركاتِ الإنتاج — `with_companies`، تُجمع بـ«أو» (D-196،
   * محورُ «Studio» في تبويب الأنمي).
   *
   * **والمعرّفُ يُحَلُّ عند الطلب لا يُكتب في الشيفرة** — نفسُ نمط
   * `keywordId` حرفياً، **ولنفس سبب D-144:** معرّفٌ مكتوبٌ بالحدس يُنتج
   * صفّاً خاطئاً يبدو صحيحاً. فالقاموسُ أسماءٌ، والاسمُ يُسأل عنه TMDB.
   */
  companies?: string[];
  /**
   * 🆕 T934 — معرّفاتُ الشبكات — `with_networks` بـ«أو»: «الأعمالُ الأصليّة» (شبكةُ العرض الأوّل). للمسلسلات وحدَها.
   */
  networks?: string[];
  /**
   * 🆕 D-1551 — **طولُ العمل** (`BrowseLength.spec`: `s:1-1` مواسم، `e:13-26` حلقات). TMDB لا يقبله معاملاً، فهو
   * لا يُرسل إليه: `discoverParams` يضعه في `LEN_PARAM` و`tmdb()` يصفّي النتائجَ بتفاصيل كلِّ عمل. للمسلسلات وحدَها.
   */
  length?: string | null;
}

/**
 * معرّف كلمةٍ مفتاحية من نصّها الإنجليزيّ.
 *
 * **يُحلّ عند الطلب ولا يُكتب في الشيفرة:** معرّفات كلمات TMDB لا تُنشر
 * في وثيقةٍ، وتخمينُ رقمٍ يعني صفّاً فارغاً بلا رسالة خطأ. والنداء مخبّأ
 * ساعةً في `railTmdb()` كسائر النداءات، فثمنُه نداءٌ واحد لكل وسمٍ في الساعة.
 *
 * **والمطابقة الحرفية أوّلاً:** `/search/keyword?query=space` يعيد
 * «space opera» و«space marine» قبل «space» أحياناً — والأوّلُ الأعمى
 * كان سيقلب معنى الوسم بلا أن يقول.
 */
export async function keywordId(q: string): Promise<string | null> {
  try {
    const data = await railTmdb<{ results?: { id: number; name: string }[] }>(
      "/search/keyword",
      { query: q },
    );
    const rows = data.results ?? [];
    const exact = rows.find((r) => r.name.toLowerCase() === q.toLowerCase());
    const hit = exact ?? rows[0];
    return hit ? String(hit.id) : null;
  } catch {
    /* تعذّر الحلّ — الوسم يسقط بصمت بدل أن يُفرغ الصفحة بمعرّفٍ خاطئ */
    return null;
  }
}

/**
 * معرّفُ شركةِ إنتاجٍ من اسمها — **توأمُ `keywordId` بحرفيّته** (D-196).
 *
 * **ولماذا سؤالٌ عند الطلب لا قاموسُ معرّفات:** قاعدةُ D-144 الملزمة —
 * معرّفٌ يُكتب بالحدس يُنتج صفّاً خاطئاً **يبدو صحيحاً**، ولا يكشفه فحصٌ
 * آليّ أبداً. وأسماءُ الاستوديوهات مستقرّة، ومعرّفاتُها ليست معرفتَنا.
 *
 * **والتطابقُ التامّ يُقدَّم على الأوّل:** بحثُ «Bones» عند TMDB يعيد
 * شركاتٍ كثيرةً تحمل الكلمة، **والاستوديو المقصود هو من اسمُه الاسمُ**.
 * وتعذُّرُ الحلّ يُسقط المحور بصمت — كالوسم — لا يُفرغ الصفحة بمعرّفٍ خطأ.
 */
export async function companyId(name: string): Promise<string | null> {
  try {
    const data = await railTmdb<{ results?: { id: number; name: string }[] }>(
      "/search/company",
      { query: name },
    );
    const rows = data.results ?? [];
    const exact = rows.find((r) => r.name.toLowerCase() === name.toLowerCase());
    const hit = exact ?? rows[0];
    return hit ? String(hit.id) : null;
  } catch {
    return null;
  }
}

/**
 * فلتر المنصّات: منطقةٌ واحدة لا تسلسل.
 *
 * `with_watch_providers` لا يعمل بلا `watch_region`. وهنا — بخلاف صفحة
 * العمل — لا سقوطَ إلى بلدٍ آخر: الفلتر يجيب «ما الذي أستطيع مشاهدته
 * باشتراكي؟»، وقائمةٌ من نتفلكس الأمريكية جوابٌ لا يستطيع صاحب السؤال
 * فتحه. البلد بلدُ المستخدم، ويُكتب في عنوان المجموعة كي لا تُقرأ
 * القائمة عالمية.
 */
export interface ProviderOption {
  id: number;
  name: string;
  logo_path: string | null;
}

/**
 * 🆕 T723 — منصّاتُ السعوديّة بترتيب شهرتها، وما ليس هنا لا يُعرض في التصفية. **مطابقةٌ تامّةٌ بأسماءٍ بديلةٍ معدودة** لا بالبداية:
 * «Apple TV Store» (شراءٌ لا اشتراك) كانت تأخذ مكانَ Apple TV+ ببادئة «appletv» (مراجعةُ الوكيل).
 */
const SAUDI_PROVIDER_ORDER: string[][] = [
  ["netflix"],
  ["shahidvip", "shahid"],
  ["osn", "osnplus"],
  ["amazonprimevideo", "primevideo"],
  ["disneyplus"],
  ["appletv", "appletvplus"],
  ["starzplay"],
  ["tod", "todtv"],
  ["crunchyroll"],
  ["mubi"],
  ["rakutenviki", "viki"],
  ["viu"],
  ["weyyak"],
  ["youtubepremium"],
  ["paramountplus"],
];
const providerKey = (name: string) => name.toLowerCase().replace(/\+/g, "plus").replace(/[^a-z0-9]/g, "");
function saudiProviders<T extends { provider_name: string }>(list: T[]): T[] {
  const at = (p: T) => {
    const k = providerKey(p.provider_name);
    return SAUDI_PROVIDER_ORDER.findIndex((names) => names.includes(k));
  };
  const seen = new Set<number>();
  return list
    .filter((p) => at(p) >= 0)
    .sort((a, b) => at(a) - at(b))
    .filter((p) => {
      const i = at(p);
      if (seen.has(i)) return false;
      seen.add(i);
      return true;
    });
}

/**
 * منصّات الاشتراك المتاحة في المنطقة، **كاملةً** ومرتّبةً بأولوية البلد.
 *
 * القائمة تُجلب من TMDB ولا تُكتب عندنا: معرّفات المنصّات تتغيّر وتُدمَج
 * (شاهد و OSN غيّرا هويّتهما مرّتين)، وقائمةٌ مكتوبةٌ بخطّ اليد تصمت يوم
 * تتغيّر بدل أن تُخطئ بصوتٍ مسموع.
 *
 * **الترتيب بأولوية البلد لا بالعالمية.** `display_priority` رقمٌ عالميّ،
 * وترتيبُ قائمة السعودية به كان يرفع FlixOlé الإسبانية و iWant الفلبينية
 * و Sun Nxt الهندية فوق ما يشترك فيه الناس هنا فعلاً. TMDB يعطي
 * `display_priorities` مفهرسةً بالبلد، وهي الرقم الصحيح لهذا السؤال.
 *
 * **وبلا سقف.** كان اثنَي عشر، فكانت القائمة تقصّ نصف السوق بلا أن تقول.
 * الاثنا عشر كانا حدّاً لعرضٍ برقائق تلتفّ في جدار؛ وبعد أن صارت قائمةً
 * منسدلة لم يعد للحدّ سبب — والقائمة الكاملة هي الجواب الصادق عن «ما
 * المتاح في بلدي».
 */
export async function listWatchProviders(
  mediaType: MediaType = "movie",
): Promise<ProviderOption[]> {
  try {
    const region = await watchRegion();
    const data = await railTmdb<{ results?: Provider[] }>(`/watch/providers/${mediaType}`, {
      watch_region: region,
    });
    const rank = (p: Provider) =>
      p.display_priorities?.[region] ?? p.display_priority ?? 9999;
    const sorted = (data.results ?? [])
      .slice()
      .sort((a, b) => rank(a) - rank(b) || a.provider_name.localeCompare(b.provider_name));
    /* 🆕 T723 — **السعوديّة: الأشهرُ هنا أوّلاً، والنادرُ يُخفى** (أحمد ٣ ديسمبر: «ترتيب المنصّات حسب الأكثر شهرة» ثمّ «١ب»):
       أولويّةُ TMDB للبلد ما زالت ترفع JustWatch TV Beta وFlixOlé فوق شاهد وOSN+. القائمةُ بالأسماء لا بالمعرّفات (المعرّفاتُ تتبدّل
       بالدمج — أعلاه)، فإن غيّرت منصّةٌ اسمَها غابت من القائمة بدل أن تظهر في غير مكانها؛ ومنطقةٌ غيرُ السعوديّة تبقى كما كانت */
    const out = region === "SA" ? saudiProviders(sorted) : sorted;
    return out.map((p) => ({ id: p.provider_id, name: p.provider_name, logo_path: p.logo_path }));
  } catch {
    return [];
  }
}

/** أسماء حقول التاريخ تختلف بين الأفلام والمسلسلات في `/discover` */
function dateKeys(mediaType: MediaType) {
  return mediaType === "movie"
    ? { gte: "primary_release_date.gte", lte: "primary_release_date.lte" }
    : { gte: "first_air_date.gte", lte: "first_air_date.lte" };
}

/**
 * 🆕 T934 — ملصقاتُ بطاقة استوديو أو «أعمال أصليّة» في «اكتشف › القوائم» وعددُ أعمالها: الأشهرُ أوّلاً بعتبة أصواتٍ صغيرة
 * (عملٌ بلا أصواتٍ ملصقُه غالباً فارغٌ أو مؤقّت). العددُ `total_results` بالعتبة نفسِها — ما يراه القارئ إن فتح البطاقة.
 */
/**
 * 🆕 T934 — أنواعُ عملٍ واحد (معرّفاتُ TMDB) لورقة «تصفية القوائم»: تُقرأ من عيّنة كلِّ قائمة. نداءُ رفٍّ مخبّأ — العملُ نفسُه
 * في عشرات القوائم يُطلب مرّةً. والفشلُ قائمةٌ فارغة: العملُ لا يُحسب لنوعٍ ولا ضدّه.
 */
export async function titleGenreIds(mediaType: "movie" | "tv", id: number): Promise<number[]> {
  const d = await railTmdb<{ genres?: { id: number }[] }>(`/${mediaType}/${id}`).catch(() => null);
  return (d?.genres ?? []).map((g) => g.id);
}

export async function studioCardTitles(
  mediaType: "movie" | "tv",
  f: { companies?: string[]; networks?: string[] },
): Promise<{ posters: string[]; total: number }> {
  const d = await railTmdb<{ results?: SearchResult[]; total_results?: number }>(`/discover/${mediaType}`, {
    ...discoverParams(mediaType, f),
    sort_by: "popularity.desc",
    "vote_count.gte": "20",
  });
  const posters = (d.results ?? []).map((r) => r.poster_path).filter((x): x is string => !!x).slice(0, 4);
  return { posters, total: d.total_results ?? 0 };
}

function discoverParams(mediaType: MediaType, f: DiscoverFilter) {
  const p: Record<string, string> = { include_adult: "false" };
  if (f.genreIds?.length) p.with_genres = f.genreIds.join("|");
  if (f.lang) p.with_original_language = f.lang;
  if (f.country) p.with_origin_country = f.country;
  if (f.provider) {
    p.with_watch_providers = String(f.provider);
    p.watch_region = f.watchRegion ?? DEFAULT_REGION;
    // الاشتراك وحده: الإيجار والشراء متاحان للجميع، فإدراجهما يُفرغ الفلتر من معناه
    p.with_watch_monetization_types = "flatrate";
  }
  const k = dateKeys(mediaType);
  if (f.from) p[k.gte] = f.from;
  if (f.to) p[k.lte] = f.to;
  if (f.minRate) p["vote_average.gte"] = String(f.minRate);
  /* الفاصلة «و» عند TMDB والشرطة العمودية «أو» — انظر تعليق `keywords` */
  if (f.keywords?.length) p.with_keywords = f.keywords.join(",");
  /* الحالةُ للمسلسلات وحدها: `/discover/movie` لا يعرف `with_status`
     **ويردّ خطأً** لا صفراً — فحارسُ النوع هنا لا عند المستدعي */
  if (f.status && mediaType === "tv") p.with_status = f.status;
  /* الشركاتُ بـ«أو»: من اختار «MAPPA» لا يقصد «MAPPA **و** يوفوتيبل» */
  if (f.companies?.length) p.with_companies = f.companies.join("|");
  /* 🆕 T934 — الشبكةُ للمسلسلات وحدَها (`/discover/movie` لا يعرفها) — و`parseBrowse` يُسقطها من تبويب الأفلام قبل هنا */
  if (f.networks?.length && mediaType === "tv") p.with_networks = f.networks.join("|");
  /* D-1551 — الطولُ للمسلسلات وحدَها، ومفتاحُه خاصٌّ يُنزع قبل TMDB (`tmdb()`) */
  if (f.length && mediaType === "tv") p[LEN_PARAM] = f.length;
  /* D-1285 — التوك شو والأخبار تُستبعد عند المصدر كي يبقى الرفُّ ممتلئاً (الحارسُ `railGuard`
     يُسقطها أيضاً، وهو الضمان؛ هذا السطرُ يمنع رفّاً ناقصاً فقط). للتلفزيون وحدَه. */
  /* نوعُ Kids لا يُستبعد عند المصدر (كان في D-1287): قائمةُ الإبقاء تحتاجه — الحارسُ `dropKids` يحكم (D-1289) */
  if (mediaType === "tv") p.without_genres = TALK_NEWS_GENRES.join(",");
  return p;
}

/**
 * أفضل ما يطابق الفلتر.
 *
 * `vote_average.desc` وحده يُصعّد أعمالاً بصوتين إلى القمّة، فتُقرن دائماً
 * بعتبة أصوات. والعتبة تنزل درجةً درجة: «عربي، تسعينات، ٨ فما فوق» لا يجد
 * عشرة أعمالٍ بمئتَي صوت، وصفٌّ من ثلاثة أصدق من صفٍّ فارغ. ونتوقّف عند
 * أوّل عتبةٍ تكفي فلا نطلب ما لا نحتاج.
 */
export async function topByFilter(
  mediaType: MediaType,
  f: DiscoverFilter,
  limit = 10,
  /* الترتيب حسب نافذة «اكتشف»: `vote_average.desc` للأفضل تقييماً (أسبوعي
     المُصفّى)، `popularity.desc` لأعلى سنةٍ، `vote_count.desc` للأعلى
     تاريخياً (الأكثر أصواتاً = الأكثر مشاهدةً). العتبةُ تبقى شرطاً في
     الأحوال كي لا يتصدّر عملٌ بصوتين. */
  sort: "vote_average.desc" | "popularity.desc" | "vote_count.desc" | "release.desc" = "vote_average.desc",
): Promise<SearchResult[]> {
  /* 🆕 T450 — «الأحدث» للقائمة الذكيّة: تاريخُ العرض بحقل جهته (الأفلامُ `primary_release_date`، والمسلسلاتُ
     `first_air_date`) — اسمٌ واحدٌ عند المنادي لا اثنان يُنسى أحدُهما. */
  const sortBy =
    sort === "release.desc" ? (mediaType === "movie" ? "primary_release_date.desc" : "first_air_date.desc") : sort;
  let best: SearchResult[] = [];
  /* 🆕 **والصفحاتُ بقدر ما يُطلب لا صفحتان** (D-378، طلبُ أحمد: «اضغط
     المزيد إلى أن ترضى، ما يوقفني»): كان السقفُ صفحتين (٤٠ صفّاً) **فأيُّ
     طلبٍ فوقها يعود ناقصاً بصمت** — وصفحةُ القسم تطلب ستّين. **والحدُّ
     عشرُ صفحاتٍ** (٢٠٠ صفّاً) — **سقفٌ يُقال ولا يُخفى**، وTMDB يقبل
     أكثرَ منه لكنّ صفحةً تعرض مئتين هي عشرُ شاشاتٍ تمريراً. */
  const pages = Array.from({ length: Math.min(10, Math.max(1, Math.ceil(limit / 20))) }, (_, i) => i + 1);
  for (const floor of [200, 50, 10]) {
    try {
      const got = await Promise.all(
        pages.map((page) =>
          railTmdb<{ results: SearchResult[] }>(`/discover/${mediaType}`, {
            ...discoverParams(mediaType, f),
            sort_by: sortBy,
            "vote_count.gte": String(floor),
            page: String(page),
          }).catch(() => ({ results: [] as SearchResult[] })),
        ),
      );
      const data = { results: got.flatMap((d) => d.results ?? []) };
      const rows = (data.results ?? [])
        .filter((r) => r.poster_path)
        .map((r) => ({ ...r, media_type: mediaType }));
      if (rows.length > best.length) best = rows;
      if (rows.length >= limit) break;
    } catch {
      /* عتبةٌ فشلت — نجرّب الأدنى منها */
    }
  }
  return best.slice(0, limit);
}

/* حُذفت `top50` و`top50Anime` (D-164).
   كانتا تبنيان «أفضل ٥٠» من `/discover` مرتَّبةً بـ`vote_count.desc` — أي
   الأكثر تصويتاً لا الأفضل — فسقطت أعمالٌ أعلى تقييماً وأقلُّ أصواتاً، ودخل
   الأنمي صفَّ المسلسلات. الرفوف الثلاثة تقرأ الآن من `imdb_chart` نفسها التي
   تبني «أفضل ٢٥٠» (`topChartRail`)، فلا بِركةَ ثانية تفترق عن الأولى. */

/**
 * الأعلى تقييماً على الإطلاق — لقوائم TOP 250 (طلب أحمد 9 Aug).
 *
 * **TMDB هنا بِركةُ مرشّحين لا مصدرَ ترتيب** (D-132 يُصلح D-116).
 * كان الترتيب بتقييم TMDB لأن «٢٥٠ ×٣ بترتيب IMDb تعني حرق حصة OMDb
 * كلها» — وقد سقط هذا العذر بالمخزن ذي العمر المتدرّج، وبقيت نتيجته:
 * قائمةٌ فيها أعمالٌ ضعيفة وغيرُ مقيَّمة، وهو ما أُبلغنا به.
 *
 * فالدالّة تعيد **بِركةً أوسع ممّا يُطلب** (`pool`)، ويقع الترتيب
 * والاقتطاع عند المستدعي بعد `withImdbRatings` + `rankByImdb`: أعلى
 * ٢٥٠ بالصيغة البايزيّة من بين ٤٠٠ مرشّح، وغيرُ المقيَّم خارجٌ تماماً.
 *
 * الأفلام والمسلسلات من قوائم TMDB الرسمية `top_rated` (عتبات أصواتها
 * مبنية فيها)، والأنمي — لا top_rated له — من `/discover` بمفتاح الأنمي
 * فوق عتبة أصوات. الصفحات متوازية ومخبّأة ساعةً في طبقة railTmdb().
 */
export async function topRatedRows(
  media: "movie" | "tv" | "anime" | "anime-movie",
  limit = 250,
): Promise<SearchResult[]> {
  const pageCount = Math.min(25, Math.ceil(limit / 20));
  const pageNums = Array.from({ length: pageCount }, (_, i) => i + 1);
  const mt: MediaType = media === "movie" || media === "anime-movie" ? "movie" : "tv";
  /* **أفلام الأنمي بِركتُها هنا وحدها، ويُقال لماذا (D-169):**
     `imdb_chart` لا تعرفها أصلاً — عمود `is_anime` في `imdb_pool` يشترط
     `media_type='tv'` (انظر `resolveOne`)، فـ«روح الربيع» و«اسمك» تسكنان
     بِركة الأفلام العامّة مختلطتين بغيرهما ولا تُستخرَجان منها. فالبِركة
     من `/discover` بكلمة الأنمي ثم يرتّبها IMDb عند المستدعي (مسار
     D-132) — أضعفُ من القائمة، لا مكسور.
     ⚠️ **والحلّ النهائيّ رفعُ شرط `tv` عن `is_anime`** — هجرةٌ يشغّلها
     أحمد وإعادةُ ملءٍ للبِركة؛ دَينٌ مُعلَن في `05_Todo`. */
  const animeKeyword = media === "anime" || media === "anime-movie";

  const pages = await Promise.all(
    pageNums.map((page) =>
      (animeKeyword
        ? tmdb<{ results: SearchResult[] }>(`/discover/${mt}`, {
            with_keywords: ANIME_KEYWORD,
            sort_by: "vote_average.desc",
            "vote_count.gte": "200",
            include_adult: "false",
            page: String(page),
          })
        : tmdb<{ results: SearchResult[] }>(`/${mt}/top_rated`, {
            page: String(page),
          })
      ).catch(() => ({ results: [] as SearchResult[] })),
    ),
  );

  const seen = new Set<number>();
  const rows: SearchResult[] = [];
  for (const p of pages) {
    for (const r of p.results ?? []) {
      if (!r.poster_path || seen.has(r.id)) continue;
      seen.add(r.id);
      rows.push({ ...r, media_type: mt });
    }
  }
  return rows.slice(0, limit);
}

/**
 * بحثٌ بالكلمات المفتاحية — بديل بحث الذكاء حين لا مفتاح للنموذج
 * (طلب أحمد 9 Aug: «الـAI ما زال سيء جداً»).
 *
 * TMDB يحمل قاموس كلماتٍ مفتاحية ضخماً («time loop»، «heist»، «amnesia»…)
 * وهو أقرب ما عنده إلى الفهم الدلاليّ: نحوّل كلمات الوصف إلى معرّفات
 * كلمات، ثم نطلب `/discover` بها. ليس ذكاءً — لكنه يجيب «فيلم عن سرقة
 * بنك» بأفلام سرقةٍ فعلية بدل مطابقة عناوين. الكلمات إنجليزية عند TMDB،
 * فالوصف العربي يعتمد المسار الآخر (النوع والحقبة) في actions.
 */
export async function keywordDiscover(
  words: string[],
  media: MediaType,
  limit = 12,
): Promise<SearchResult[]> {
  const terms = words.filter((w) => /^[a-z][a-z' -]{2,}$/i.test(w)).slice(0, 4);
  if (!terms.length) return [];

  const ids: string[] = [];
  await Promise.all(
    terms.map(async (w) => {
      try {
        const data = await tmdb<{ results: { id: number; name: string }[] }>("/search/keyword", {
          query: w,
        });
        const hit = (data.results ?? [])[0];
        if (hit) ids.push(String(hit.id));
      } catch {
        /* كلمةٌ بلا مفتاح — تسقط وحدها */
      }
    }),
  );
  if (!ids.length) return [];

  try {
    const data = await tmdb<{ results: SearchResult[] }>(`/discover/${media}`, {
      // «أو» بين الكلمات: التقاطع الصارم يُفرغ النتيجة غالباً
      with_keywords: ids.join("|"),
      sort_by: "vote_count.desc",
      "vote_count.gte": "80",
      include_adult: "false",
    });
    return (data.results ?? [])
      .filter((r) => r.poster_path)
      .map((r) => ({ ...r, media_type: media }))
      .slice(0, limit);
  } catch {
    return [];
  }
}

/**
 * الفائزون بجائزةٍ — مثبَّتين على TMDB، الأحدث أولاً (طلب أحمد 9 Aug).
 *
 * القاموس يحمل الاسم والسنة (awards.ts)، وهذه الدالة تثبّت كل سطرٍ
 * بنتيجة TMDB حقيقية — نفس مثبِّت بحث الذكاء (`searchByName`). السنة
 * تقيّد بحث الأفلام ولا تقيّد المسلسلات: سنة الإيمي سنةُ حفلٍ لا سنةُ
 * أول بثّ. وما لا يُطابَق يسقط بصمت.
 *
 * `awarded` سنةُ الفوز — تُعرض في صدر الصفّ وتُرتَّب بها القائمة، ولا
 * تُستبدل بسنة الإصدار (فيلمٌ فاز متأخراً يبقى في موضع فوزه).
 */
export interface AwardRow extends SearchResult {
  awarded: number;
}

export async function awardWinners(slug: string, limit?: number): Promise<AwardRow[]> {
  const [{ awardBySlug }, { awardWins }] = await Promise.all([
    import("@/core/awards"),
    import("@/core/awardsWins"),
  ]);
  const award = awardBySlug(slug);
  if (!award) return [];
  /* `limit` للبطاقة وحدها (أربعة ملصقات): تثبيت خمسةٍ وثلاثين فائزاً
     لبطاقةٍ تعرض أربعة إسرافٌ في طلبات TMDB — والقائمة الكاملة تُحلّ
     عند الفتح أو الحفظ */
  const wins = limit ? awardWins(award).slice(0, limit) : awardWins(award);

  const rows: AwardRow[] = [];
  /* رُفعت من ١٢ مع تمديد القوائم (D-144): أطولُها صارت ٩٨ صفّاً، أي
     تسع جولاتٍ متتابعة بدل ثلاث. عشرون طلباً متوازياً دون حدّ TMDB
     بمراحل، والجولات تنزل إلى خمس. (والنتيجة مخبّأةٌ ساعةً في طبقة
     fetch، فأوّلُ زائرٍ وحده يدفع.) */
  const CHUNK = 20;
  for (let i = 0; i < wins.length; i += CHUNK) {
    const found = await Promise.all(
      wins.slice(i, i + CHUNK).map((w) =>
        /* سنةُ البحث ليست سنةَ العرض: `tmdbYear` — إن كُتبت — سنةُ
           الإصدار في TMDB أو سنةُ أوّل بثٍّ للمسلسل، وهي التي تفكّ
           الالتباس («شوغن» ١٩٨٠ أم ٢٠٢٤؟ «ذا أوفيس» البريطاني أم
           الأمريكي؟). وبدونها: سنةُ الجائزة للأفلام، ولا سنةَ للمسلسلات. */
        searchByName(
          w.title,
          award.kind,
          w.tmdbYear ?? (award.kind === "movie" ? w.year : undefined),
        )
          .then((r) => (r ? { ...r, awarded: w.year } : null))
          .catch(() => null),
      ),
    );
    for (const r of found) if (r) rows.push(r);
  }
  return rows.sort((a, b) => b.awarded - a.awarded);
}

/**
 * أعمال فنّانيك — لصفّ «من فنّانيك» في اكتشف (person_follows.sql).
 *
 * `/discover/movie` بـ`with_people` (الشرطة العمودية = «أو»). أفلامٌ فقط:
 * TMDB لا يدعم `with_people` في `/discover/tv` — قيدُ المصدر لا اختيارنا.
 * الأحدث إصداراً أولاً (السؤال «ما جديد فنّاني؟» لا «ما أشهر أعمالهم؟» —
 * الأشهر يعرفه المتابع أصلاً)، مع عتبة أصواتٍ صغيرة تُسقط مشاريعَ لم
 * تُعرض بعد، وقصٌّ بتاريخ اليوم للسبب نفسه. عشرون فنّاناً حدّاً أعلى:
 * رابط أطول من ذلك يعود خطأً من TMDB.
 */
export async function worksByPeople(personIds: number[], limit = 20): Promise<SearchResult[]> {
  if (!personIds.length) return [];
  const today = new Date().toISOString().slice(0, 10);
  try {
    const data = await railTmdb<{ results: SearchResult[] }>("/discover/movie", {
      with_people: personIds.slice(0, 20).join("|"),
      sort_by: "primary_release_date.desc",
      "vote_count.gte": "20",
      "primary_release_date.lte": today,
    });
    return (data.results ?? [])
      .filter((r) => r.poster_path)
      .map((r) => ({ ...r, media_type: "movie" as const }))
      .slice(0, limit);
  } catch {
    return [];
  }
}

/**
 * القادم قريباً ضمن الفلتر.
 *
 * الحقبة تُقصّ بـ«اليوم» لا تُلغيه: من اختار «٢٠٢٠ فما بعد» يريد قادمها،
 * ومن اختار حقبةً منتهية لا قادمَ فيها أصلاً — فيُترك الصفّ فارغاً بلا
 * طلبٍ يُهدر. والتقييم يُتجاهل هنا عمداً: العمل الذي لم يصدر لا أصوات له،
 * فعتبةُ ٨ تُفرغ الصفّ لا تُجوّده.
 *
 * والانتقاء بالترقّب لا بقُرب الموعد: الترتيب الزمني التصاعدي يملأ
 * الصفّ بإصدارات اليوم المغمورة (لا جمهور لها فلا بديل عن الشعبية
 * مقياساً)، والصفحة تعيد ترتيب ما انتُقي بالتاريخ قبل العرض — فيبقى
 * العدّ التنازلي زمنياً والوجوه فيه معروفة.
 */
export async function upcomingByFilter(
  mediaType: MediaType,
  f: DiscoverFilter,
): Promise<SearchResult[]> {
  const today = new Date().toISOString().slice(0, 10);
  if (f.to && f.to < today) return [];

  const from = f.from && f.from > today ? f.from : today;
  const k = dateKeys(mediaType);
  const params: Record<string, string> = {
    ...discoverParams(mediaType, { ...f, from, minRate: null }),
    sort_by: "popularity.desc",
  };
  delete params["vote_average.gte"];
  params[k.gte] = from;
  if (mediaType === "tv") params.include_null_first_air_dates = "false";

  try {
    const data = await railTmdb<{ results: SearchResult[] }>(`/discover/${mediaType}`, params);
    return (data.results ?? [])
      .filter((r) => r.poster_path)
      .map((r) => ({ ...r, media_type: mediaType }));
  } catch {
    return [];
  }
}

/**
 * 🆕 T639 — **صفحةُ `/discover` لتقويم لوبز** (`lib/loopzCalendar.ts`): أعمالٌ تبدأ بين يومين، بالشعبيّة، بلغةٍ مطلوبةٍ صراحةً.
 * بخلاف `upcomingByFilter`: **لا يُقصّ المدى باليوم** (الشهرُ السابقُ يُبنى أيضاً — «يرى شهره السابق»)، **ولا يُمسّ الاسم**
 * (لغةٌ صريحة ⇒ ردُّ TMDB كما هو — التقويمُ يحفظ الاسمين والأصلَ ويختار عند القراءة بوضع القارئ). يرمي إن تعثّر النداء
 * ليعرف البنّاءُ أنّ شهراً لم يكتمل.
 */
export async function discoverForCalendar(
  mediaType: MediaType,
  o: { from: string; to: string; page: number; language: "ar-SA" | "en-US"; genreIds?: number[] },
): Promise<SearchResult[]> {
  const k = dateKeys(mediaType);
  const params: Record<string, string> = {
    include_adult: "false",
    sort_by: "popularity.desc",
    page: String(o.page),
    language: o.language,
    [k.gte]: o.from,
    [k.lte]: o.to,
  };
  if (o.genreIds?.length) params.with_genres = o.genreIds.join("|");
  if (mediaType === "tv") params.include_null_first_air_dates = "false";
  const data = await tmdb<{ results?: SearchResult[] }>(`/discover/${mediaType}`, params);
  return (data.results ?? []).map((r) => ({ ...r, media_type: mediaType }));
}

/**
 * 🆕 T700 — **صفحةٌ من الأعمال العربيّة الأصل** لتحديث السينما.كوم اليوميّ (`lib/elcinemaDaily.ts`): بعدد الأصوات (ترتيبٌ ثابتٌ
 * لا يتقلّب كالشعبيّة يوماً بيوم، فموضعُ القراءة المحفوظُ يبقى صحيحاً)، باللغة العربيّة صراحةً (الاسمُ العربيُّ للبحث). يرمي
 * إن تعثّر النداء فلا يتقدّم موضعُ القراءة على صفحةٍ لم تُقرأ.
 */
export async function discoverArabicOriginals(
  mediaType: MediaType,
  page: number,
): Promise<{ results: SearchResult[]; totalPages: number }> {
  const params: Record<string, string> = {
    include_adult: "false",
    with_original_language: "ar",
    sort_by: "vote_count.desc",
    page: String(page),
    language: "ar-SA",
  };
  const data = await tmdb<{ results?: SearchResult[]; total_pages?: number }>(`/discover/${mediaType}`, params);
  return { results: (data.results ?? []).map((r) => ({ ...r, media_type: mediaType })), totalPages: Math.min(500, data.total_pages ?? 1) };
}

/** 🆕 T639 — **فيلمٌ واحدٌ بلغةٍ صريحة** لصفوف السينما في تقويم لوبز (الاسمُ والملصقُ باللغتين) — `null` إن تعثّر */
export async function movieForCalendar(
  id: number,
  language: "ar-SA" | "en-US",
): Promise<{ title?: string; original_title?: string; poster_path: string | null; genres?: { id: number }[]; original_language?: string; popularity?: number } | null> {
  try {
    return await tmdb(`/movie/${id}`, { language });
  } catch {
    return null;
  }
}

// ============================================================
//  المطابقة الخارجية — للاستيراد من TV Time و Trakt
// ============================================================

interface FindResponse {
  tv_results?: SearchResult[];
  movie_results?: SearchResult[];
  tv_episode_results?: {
    id: number;
    show_id: number;
    season_number: number;
    episode_number: number;
    name?: string;
  }[];
}

/**
 * مطابقة معرّفٍ خارجي (TVDB/IMDb) بمعرّف TMDB.
 *
 * `/find` مسارٌ رخيص ودقيق: لا يخمّن بالاسم بل يعبر الجسر الذي بنته
 * TMDB بين قواعد المعرّفات. تصديرُ TV Time القديم يحمل معرّفات TVDB
 * وحدها، و Trakt يحمل الثلاثة — فما وُجد له معرّف لا يُبحث باسمه.
 */
export async function findByExternalId(
  id: string,
  source: "tvdb_id" | "imdb_id",
): Promise<FindResponse | null> {
  try {
    return await tmdb<FindResponse>(`/find/${encodeURIComponent(id)}`, {
      external_source: source,
    });
  } catch {
    return null;
  }
}

/**
 * البحث بالاسم — آخر ما يُلجأ إليه.
 *
 * السنة تُمرَّر حين تُعرف: «The Office» ثلاثة مسلسلات، والسنة تفصل.
 * والاختيار أوّلُ نتيجةٍ لها ملصق: ترتيب TMDB للبحث بالاسم مبنيٌّ على
 * الشعبية، وهي في الاستيراد الترجيح الأصدق — من شاهد «Friends» شاهد
 * المشهور لا وثائقياً بالاسم نفسه.
 */
export async function searchByName(
  name: string,
  media: "tv" | "movie",
  year?: number,
): Promise<SearchResult | null> {
  return (await searchByNameBoth(name, media, year)).hit;
}

/**
 * 🆕 **مسلسلٌ بحلقةٍ منه** — مزامنةُ نتفليكس (`core/netflix.ts`): الاسمُ وحده يخطئ حين يتشارك عملان اسماً («One Piece» الحيّ ٢٠٢٣
 * و«One Piece» الأنمي ١٩٩٩)، ونتفليكس تعطينا مع الاسم حلقةً بموسمها ورقمها واسمها الإنجليزيّ. فمن أوّل خمس نتائج يُختار ما في
 * موسمه حلقةٌ بهذا الرقم وهذا الاسم. لا مطابقَ ⇐ `null`، والمنادي يرجع إلى البحث بالاسم (`searchByNameBoth`).
 * الصفُّ المُعاد بلغة الواجهة إن وُجد في ردِّها (الاسمُ والملصقُ كما يراهما العضو)، وإلّا الإنجليزيّ.
 */
export async function tvByEpisode(name: string, season: number, episode: number, episodeTitle: string): Promise<SearchResult | null> {
  const q = name.trim();
  const want = normTitle(episodeTitle);
  if (!q || !want || !Number.isInteger(season) || !Number.isInteger(episode)) return null;
  try {
    const params = { query: q, include_adult: "false" };
    const [own, en] = await Promise.all([
      tmdb<{ results: SearchResult[] }>("/search/tv", params).then((d) => d.results ?? []).catch(() => [] as SearchResult[]),
      tmdb<{ results: SearchResult[] }>("/search/tv", { ...params, language: "en-US" }).then((d) => d.results ?? []),
    ]);
    const same = (a: string, b: string) => a === b || (a.length >= 4 && b.length >= 4 && (a.startsWith(b) || b.startsWith(a)));
    for (const c of en.slice(0, 5)) {
      const s = await tmdb<SeasonDetails>(`/tv/${c.id}/season/${season}`, { language: "en-US" }).catch(() => null);
      const ep = s?.episodes?.find((x) => x.episode_number === episode);
      if (ep && same(normTitle(ep.name), want)) return { ...(own.find((r) => r.id === c.id) ?? c), media_type: "tv" };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * 🆕 T869 — **المرشّحون باسمٍ واحدٍ تماماً** (خالد ٨ ديسمبر «اعتمد»): كلُّ ما يطابق اسمُه (أو اسمُه الأصليّ) الاسمَ المطلوب بعد
 * التطبيع، من بحثَي لغة الواجهة والإنجليزيّة، ومن بحث السنة حين تُعرف (عملٌ مغمورٌ بسنته قد لا يظهر في أوائل البحث بلا سنة).
 * الصفُّ بلغة الواجهة إن وُجد. لا ترتيبَ بالشهرة يحكم هنا — الحكمُ في `core/evidenceMatch.ts`.
 */
export async function exactNameCandidates(name: string, media: "tv" | "movie", year?: number | null): Promise<{ exact: SearchResult[]; any: SearchResult[] }> {
  const q = name.trim();
  if (!q) return { exact: [], any: [] };
  const base = { query: q, include_adult: "false" };
  const run = async (extra: Record<string, string>) => ((await tmdb<{ results: SearchResult[] }>(`/search/${media}`, { ...base, ...extra })).results ?? []).map((r) => ({ ...r, media_type: media }) as SearchResult);
  const key = media === "tv" ? "first_air_date_year" : "year";
  const hasYear = !!year && year > 1870 && year < 2200;
  const [own, en, dated] = await Promise.all([
    run({}),
    run({ language: "en-US" }).catch(() => [] as SearchResult[]),
    hasYear ? run({ [key]: String(year), language: "en-US" }).catch(() => [] as SearchResult[]) : Promise.resolve([] as SearchResult[]),
  ]);
  const ownById = new Map(own.map((r) => [r.id, r]));
  const seen = new Set<number>();
  const exact: SearchResult[] = [];
  /* بحثُ السنة أوّلاً: عملُ سنة المنصّة لا يُقطع حين يكثر المرشّحون (المراجعةُ المستقلّة) */
  for (const r of [...dated, ...en, ...own]) {
    if (seen.has(r.id) || !titleMatches(r, q)) continue;
    seen.add(r.id);
    exact.push(ownById.get(r.id) ?? r);
  }
  return { exact, any: own.length ? own : en };
}

/** 🆕 T869 — ممثّلو العمل بالإنجليزيّة، الأهمُّ أوّلاً (المسلسلُ بمواسمه كلِّها: `aggregate_credits`) — `null`: تعذّر */
export async function castNamesEn(media: "tv" | "movie", id: number): Promise<string[] | null> {
  if (!Number.isInteger(id) || id <= 0) return null;
  try {
    const path = media === "tv" ? `/tv/${id}/aggregate_credits` : `/movie/${id}/credits`;
    const d = await tmdb<{ cast?: { name?: string; order?: number }[] }>(path, { language: "en-US" });
    return (d.cast ?? [])
      .slice()
      .sort((a, b) => (a.order ?? 999) - (b.order ?? 999))
      .slice(0, 20)
      .map((c) => c.name ?? "")
      .filter(Boolean);
  } catch {
    return null;
  }
}

/**
 * 🆕 T869 — **حلقاتُ نتفليكس ⇐ حلقاتُ TMDB** (خالد «اعتمد»، الخطوةُ الثانية للحلقة): نتفليكس قد ترقّم مواسمَ مسلسلٍ قديمٍ من جديد
 * (سبونج بوب: «الموسم ١» عندها هو التاسع، «Extreme Spots» حلقتُه الأولى) — فرقمُها وحده يكتب حلقةً أخرى من ١٩٩٩.
 * لكلِّ حلقة: ① الموسمُ والرقمُ نفسُهما في TMDB **واسمُها نفسُه** ⇐ هي. ② اسمُها في موسمٍ آخر **مرّةً واحدة** ⇐ تلك. ③ المسلسلُ
 * تأكّد بحلقةٍ منه برقمها واسمها (`aligned`) والرقمُ موجودٌ في TMDB ⇐ الرقمُ يُصدَّق (أسماءُ الحلقات تختلف بين الترجمات). وغيرُ ذلك
 * `null`: لا تُكتب. المواسمُ تُقرأ حين تُحتاج وحدها: ما ذكرته حلقاتُ نتفليكس أوّلاً، والبقيّةُ حين يُبحث عن اسمٍ في كلِّ المواسم.
 */
export async function netflixEpisodeMap(tvId: number, eps: { s: number; e: number; t: string }[], aligned: boolean): Promise<Record<string, [number, number] | null>> {
  const out: Record<string, [number, number] | null> = {};
  const list = eps.filter((x) => Number.isInteger(x.s) && Number.isInteger(x.e) && x.s >= 0 && x.e > 0).slice(0, 400);
  if (!list.length) return out;
  const same = (a: string, b: string) => !!a && !!b && (a === b || (a.length >= 6 && b.length >= 6 && (a.startsWith(b) || b.startsWith(a))));
  const seasons = new Map<number, { e: number; n: string }[] | null>();
  const load = async (nums: number[]) => {
    const todo = nums.filter((n) => !seasons.has(n));
    for (let i = 0; i < todo.length; i += 6) {
      await Promise.all(
        todo.slice(i, i + 6).map(async (n) => {
          const s = await getSeasonIn(tvId, n, "en-US").catch(() => null);
          seasons.set(n, s ? (s.episodes ?? []).map((x) => ({ e: x.episode_number, n: normTitle(x.name) })) : null);
        }),
      );
    }
  };
  await load([...new Set(list.map((x) => x.s))]);
  /* اسمٌ عامٌّ في TMDB («Episode 5»): لا اسمَ يُقارَن — فالرقمُ يُصدَّق، ولا تضيع حلقاتُ مسلسلٍ لم تُكتب أسماءُ حلقاته (المراجعةُ المستقلّة) */
  const generic = (n: string) => /^(episode|ep|chapter|الحلقة|حلقة)\s*\d+$/.test(n);
  const needAll: typeof list = [];
  for (const x of list) {
    const key = `${x.s}:${x.e}`;
    /* موسمُها لم يُقرأ (TMDB تعثّر): لا حكم — المفتاحُ يغيب فيُكتب رقمُ نتفليكس كما كان، ولا تضيع الحلقةُ لعطلٍ عابر */
    if (seasons.get(x.s) == null) continue;
    const row = seasons.get(x.s)?.find((y) => y.e === x.e);
    if (row && (same(row.n, normTitle(x.t)) || generic(row.n))) out[key] = [x.s, x.e];
    else needAll.push(x);
  }
  if (needAll.length) {
    /* tvSeasonCounts تُرجع [] عند العطل — وقائمةٌ فارغةٌ لمسلسلٍ له حلقاتٌ عطلٌ لا حقيقة */
    const counts = await tvSeasonCounts(tvId).catch(() => []);
    /* قائمةُ المواسم لم تُقرأ ⇒ لا بحثَ في كلِّ المواسم: هذه الحلقاتُ بلا حكم (رقمُ نتفليكس) لا «لم تُعرف» */
    if (!counts.length) return out;
    const nums = counts.map((c) => c.season_number ?? -1).filter((n) => n >= 0).slice(0, 60);
    await load(nums);
    /* موسمٌ من مواسمه لم يُقرأ ⇒ «مرّةً واحدة» لا تُعرف: الحكمُ يُترك لا يُخمَّن */
    const partial = nums.some((n) => seasons.get(n) == null);
    for (const x of needAll) {
      const key = `${x.s}:${x.e}`;
      const want = normTitle(x.t);
      const hits: [number, number][] = [];
      if (want.length >= 3) for (const [sn, rows] of seasons) for (const r of rows ?? []) if (r.n === want) hits.push([sn, r.e]);
      if (hits.length === 1 && !partial) out[key] = hits[0];
      else if (!hits.length && aligned && seasons.get(x.s)?.some((y) => y.e === x.e)) out[key] = [x.s, x.e];
      else if (partial) continue;
      else out[key] = null;
    }
  }
  return out;
}

/**
 * 🆕 T537 — **الاختيارُ الجديد ومعه ما كانت القاعدةُ القديمة ستختاره** (`legacy`) من الردّ نفسِه — بلا طلبٍ زائد.
 * لماذا: استيرادٌ سابقٌ بالاسم أدخل «Harmony and Me» مكان «Harmony» ٢٠١٠؛ والقاعدةُ القديمة ثابتة (أوّلُ نتيجةٍ بملصقٍ بلغة
 * الواجهة)، فإعادةُ الاستيراد تعرف أين أخطأت المرّةُ السابقة حين يختلف الاختياران — وتعرضه على صاحبه ليصحّحه (أحمد ٢٤ نوفمبر «١أ»).
 */
export async function searchByNameBoth(
  name: string,
  media: "tv" | "movie",
  year?: number,
): Promise<{ hit: SearchResult | null; legacy: SearchResult | null; failed?: true }> {
  const none = { hit: null, legacy: null };
  const q = name.trim();
  if (!q) return none;
  const base: Record<string, string> = { query: q, include_adult: "false" };
  const hasYear = !!year && year > 1870 && year < 2200;
  const run = async (params: Record<string, string>) => {
    const data = await tmdb<{ results: SearchResult[] }>(`/search/${media}`, params);
    return (data.results ?? []).map((r) => ({ ...r, media_type: media }));
  };
  /* 🆕 T536 — **الاسمُ المطابقُ يتقدّم على الأشهر** (`core/nameMatch`، أحمد ٢٤ نوفمبر «٢أ»): «Harmony» ٢٠١٠ صار «Harmony and Me».
     والمطابقةُ على الإنجليزيّة أيضاً: الملفّاتُ تكتب الاسمَ إنجليزيّاً أو أصليّاً، وصفُّ الواجهة قد يحمل اسماً معرَّباً لا يطابق
     شيئاً — فتُسأل TMDB بالإنجليزيّة معاً، ويُختار المعرّفُ بالمطابقة، ويعود صفُّه بلغة الواجهة إن وُجد. لا مطابقَ ⇐ القاعدةُ القديمة */
  const runBoth = async (params: Record<string, string>) => {
    const [own, en] = await Promise.all([run(params), run({ ...params, language: "en-US" }).catch(() => [] as SearchResult[])]);
    return { own, en };
  };
  const choose = (own: SearchResult[], en: SearchResult[]): SearchResult | null => {
    const hit = exactByTitle(en, q) ?? exactByTitle(own, q);
    if (hit) return own.find((r) => r.id === hit.id) ?? hit;
    return pickByTitle(own, q);
  };
  /* القاعدةُ قبل T536 حرفاً: أوّلُ نتيجةٍ بملصقٍ من ردِّ لغة الواجهة، ثمّ الأولى */
  const old = (own: SearchResult[]) => own.find((r) => r.poster_path) ?? own[0] ?? null;

  try {
    if (!hasYear) {
      const { own, en } = await runBoth(base);
      return { hit: choose(own, en), legacy: old(own) };
    }

    const key = media === "tv" ? "first_air_date_year" : "year";
    const inYear = await runBoth({ ...base, [key]: String(year) });
    const exact = choose(inYear.own, inYear.en);
    if (exact) return { hit: exact, legacy: old(inYear.own) };

    /* السنة مُرشِّحٌ صارم في TMDB: لا نتيجة = صفٌّ يسقط **بصمت**. وهذا
       يقع كثيراً في الجوائز لأن سنة الجائزة ليست دائماً سنة الإصدار —
       «سينما باراديزو» جائزةُ ١٩٨٩ وإصدارُه ١٩٨٨، و«لا سترادا» جائزةُ
       ١٩٥٦ وإصدارُه ١٩٥٤، وفائزُ كان يُعرض في المهرجان قبل إصداره.
       فبدل السقوط: بحثٌ بلا سنة، ثم **أقرب إصدارٍ داخل ثلاث سنوات**.
       والحدُّ مقصود — بلا سقفٍ يصير «هاملت ١٩٤٨» أيَّ هاملت. */
    const all = await runBoth(base);
    const yearOf = (r: SearchResult) =>
      Number((r.release_date || r.first_air_date || "").slice(0, 4)) || 0;
    const nearOf = (rows: SearchResult[]) =>
      rows
        .filter((r) => yearOf(r) && Math.abs(yearOf(r) - year!) <= 3)
        .sort((a, b) => Math.abs(yearOf(a) - year!) - Math.abs(yearOf(b) - year!));
    return { hit: choose(nearOf(all.own), nearOf(all.en)), legacy: old(nearOf(all.own)) };
  } catch {
    /* 🆕 T848 — «تعذّر» غيرُ «لم يجد»: احتياطُ الاستيراد لا يعمل على خدمةٍ متعثّرة */
    return { ...none, failed: true };
  }
}

/**
 * 🆕 T825 — **مرشّحو الاسم** لمن يحكم بينهم بأدلّةٍ أخرى (`core/positionMatch.ts`): اختيارُ النظام القائم أوّلاً (`searchByNameBoth`
 * بلا سنة — فبلا دليلٍ يبقى هو)، ثمّ اختيارُه **بالسنة** حين تقولها المنصّة (طريقُ الاستيراد نفسُه: «Harmony» ٢٠١٠ لا يظهر في
 * أوائل البحث بلا سنته)، ثمّ **المطابقون بالاسم تماماً** قبل الأشهر غيرِ المطابق — المراجعةُ المستقلّة: البديلُ عن اختيارٍ سقط
 * يجب أن يكون عملاً آخر بالاسم نفسِه لا أشهرَ نتيجةٍ تالية. `exact`: اسمُه أو اسمُه الأصليّ يطابق تماماً في إحدى اللغتين.
 * يرمي إن تعذّر TMDB — المنادي يفرّق «تعذّر» من «لا يوجد».
 */
export async function searchNameCandidates(name: string, media: "tv" | "movie", max = 3, year?: number): Promise<{ id: number; exact: boolean; year: number | null }[]> {
  const q = name.trim();
  if (!q) return [];
  const params = { query: q, include_adult: "false" };
  const run = async (extra: Record<string, string>) => (await tmdb<{ results: SearchResult[] }>(`/search/${media}`, { ...params, ...extra })).results ?? [];
  const [own, en, pick, dated] = await Promise.all([
    run({}),
    run({ language: "en-US" }).catch(() => [] as SearchResult[]),
    searchByNameBoth(q, media),
    year ? searchByNameBoth(q, media, year).catch(() => null) : null,
  ]);
  const isExact = (r: SearchResult) => titleMatches(r, q);
  const exactIds = new Set([...own, ...en].filter(isExact).map((r) => r.id));
  const rest = [...en.slice(0, 5), ...own.slice(0, 5)];
  const out: { id: number; exact: boolean; year: number | null }[] = [];
  for (const r of [...(pick.hit ? [pick.hit] : []), ...(dated?.hit ? [dated.hit] : []), ...rest.filter((x) => exactIds.has(x.id)), ...rest]) {
    if (out.some((x) => x.id === r.id)) continue;
    const y = Number((r.release_date || r.first_air_date || "").slice(0, 4));
    out.push({ id: r.id, exact: exactIds.has(r.id) || isExact(r), year: y > 1870 ? y : null });
    if (out.length >= max) break;
  }
  return out;
}

/** 🆕 T825 — موسمٌ بلغةٍ مطلوبةٍ صراحةً: أسماءُ الحلقات تُقارَن بما تكتبه المنصّة (إنجليزيٌّ غالباً) لا بلغة الواجهة */
export async function getSeasonIn(tvId: number, seasonNumber: number, language: "ar-SA" | "en-US"): Promise<SeasonDetails> {
  return tmdb<SeasonDetails>(`/tv/${tvId}/season/${seasonNumber}`, { language });
}

/**
 * 🆕 **تثبيتُ ترشيحِ النموذج** (D-1260) — أختُ `searchByName` لبابِ الوصف وحدَه.
 *
 * 🔑 **لماذا لا تُشدَّد `searchByName` نفسُها**: قرّاؤها الآخرون (الاستيراد، الجوائز) يريدون
 * «أشهرَ عملٍ بهذا الاسم» — وهنا السؤالُ «هل هذا هو العملُ الذي كُتب له السبب؟». قاعدتان
 * لسؤالين، والحكمُ في `core/aiGround.ts` (نقيٌّ ومختبَر).
 *
 * 🔑 **المطابقةُ بالإنجليزيّة والعرضُ بلغة القارئ**: النموذجُ يكتب الاسمَ إنجليزيّاً أو أصليّاً،
 * وصفُّ TMDB بالعربيّة يحمل اسماً معرَّباً لا يطابق شيئاً. فيُبحث بـ`en-US` (مقيَّداً بالسنة
 * وحرّاً، معاً) ويُختار المعرّف، ثمّ يُجلب الصفُّ نفسُه بلغة الواجهة — نداءٌ ثالثٌ للعربيّ وحدَه.
 */
export async function groundByName(
  wanted: { title: string; original?: string; year?: number },
  media: "tv" | "movie",
): Promise<SearchResult | null> {
  const q = wanted.title.trim();
  if (!q) return null;
  const { pickGrounded } = await import("@/core/aiGround");
  const base: Record<string, string> = { query: q, include_adult: "false" };
  const hasYear = !!wanted.year && wanted.year > 1870 && wanted.year < 2200;
  const yearKey = media === "tv" ? "first_air_date_year" : "year";
  const yearParams = hasYear ? { ...base, [yearKey]: String(wanted.year) } : null;
  const run = async (params: Record<string, string>) => {
    const data = await tmdb<{ results: SearchResult[] }>(`/search/${media}`, params);
    return (data.results ?? []).map((r) => ({ ...r, media_type: media }));
  };
  const yearOf = (r: SearchResult) => Number((r.release_date || r.first_air_date || "").slice(0, 4)) || 0;

  try {
    const en = { language: "en-US" };
    const [inYear, free] = await Promise.all([
      yearParams ? run({ ...yearParams, ...en }).catch(() => []) : Promise.resolve([] as SearchResult[]),
      run({ ...base, ...en }).catch(() => []),
    ]);
    const seen = new Set<number>();
    const rows: SearchResult[] = [];
    for (const r of [...inYear, ...free]) {
      if (seen.has(r.id)) continue;
      seen.add(r.id);
      rows.push(r);
    }
    const id = pickGrounded(
      wanted,
      rows.map((r) => ({
        id: r.id,
        names: [r.title, r.name, r.original_title, r.original_name].filter((x): x is string => !!x),
        year: yearOf(r),
        poster: !!r.poster_path,
        yearRank: inYear.findIndex((x) => x.id === r.id),
      })),
    );
    if (id === null) return null;
    const found = rows.find((r) => r.id === id)!;
    /* 🔴 D-1303 (بلاغُ أحمد بلقطة، ٦ أكتوبر: «مرجان احمد مرجان فالبحث ظاهر بالانجليزي .. اذا دخلت عليه بالعربي» ووضعُه
       «Loopz») — **الصفُّ الإنجليزيُّ يتخطّى تصحيحَ الأسماء**: `tmdb()` لا يصحّح نداءً طلب لغةً بعينها، والمطابقةُ
       تطلب `en-US` كي تقارن الأسماء. فمن واجهتُه إنجليزيّةٌ كان يُعاد له هذا الصفُّ كما هو، والعملُ العربيُّ فيه
       باسمه الإنجليزيّ — وصفحتُه (نداءٌ عاديّ) باسمه العربيّ. القاعدةُ نفسُها تُطبَّق هنا على الصفِّ المختار وحدَه،
       بلا نداءٍ جديد. **وإن سقط التصحيحُ عاد الصفُّ كما كان** (طلبُه: «حط خيار رجعه عنه اذا فشل») — اسمٌ بلغةٍ
       أخرى أهونُ من نتيجةٍ تسقط من القائمة. */
    let enRow = found;
    try {
      if ((await titleModeNow()) === "loopz") enRow = applyLoopzNames(found, null);
    } catch {
      enRow = found;
    }
    if ((await tmdbLanguage()).startsWith("en")) return enRow;
    /* الصفُّ نفسُه بلغة الواجهة: السؤالُ نفسُه بلا `language` (فيأخذ لغةَ القارئ)؛
       إن غاب المعرّفُ عن صفحته الأولى فالإنجليزيُّ أصدقُ من لا شيء */
    const fromYear = inYear.some((r) => r.id === id);
    const local = await run(fromYear && yearParams ? yearParams : base).catch(() => []);
    return local.find((r) => r.id === id) ?? enRow;
  } catch {
    return null;
  }
}

/**
 * ====== 🆕 T454 — لا أنمي فاضحاً في التريلرات و«اخترناه لك» وصفوف الأنمي ======
 *
 * أحمد ١٩ نوفمبر بلقطة («So, I Can't Play H!» في «تريلرات لك»): «دايم اشوف انمي زي ذا مقترح — العري الزائد لا يطلع».
 * `include_adult=false` يمنع الإباحيَّ الصريح وحده، **وهذه أعمالٌ مصنَّفةٌ أنمي عاديّاً** تحمل عند TMDB كلمةَ «ecchi» أو
 * «hentai» (حكمُه «٢ أ»: هاتان وحدهما — لا harem ولا fan service). فالكلماتُ تُسأل **للأنمي وحدَه** (رسومٌ يابانيّة) — بنداءٍ مخبَّأ ساعةً (`tmdbRaw`) وثمانيةٍ متوازية. **والفشلُ يُبقي العمل**: صفٌّ يفرغ كلُّه حين
 * يتعثّر TMDB أسوأُ من عملٍ لم يُفحص.
 */
const EXPLICIT_KEYWORD_RE = /\b(ecchi|hentai)\b/i;
const EXPLICIT_CONCURRENCY = 8;

export async function dropExplicitAnime<T>(rows: T[], pick: (row: T) => SearchResult = (r) => r as unknown as SearchResult): Promise<T[]> {
  const checks = rows.map((row) => {
    const r = pick(row);
    /* الأنمي وحدَه: رسومٌ يابانيّةُ المنشأ أو اللغة — Pixar وأخواتُها لا تُسأل */
    return (r.genre_ids ?? []).includes(16) && ((r.origin_country ?? []).includes("JP") || r.original_language === "ja") ? r : null;
  });
  if (!checks.some(Boolean)) return rows;
  const explicit: boolean[] = new Array(rows.length).fill(false);
  let next = 0;
  const worker = async () => {
    while (next < rows.length) {
      const i = next++;
      const r = checks[i];
      if (!r) continue;
      const kind = r.media_type === "movie" ? "movie" : "tv";
      try {
        const d = await tmdbRaw<{ keywords?: { name?: string }[]; results?: { name?: string }[] }>(`/${kind}/${r.id}/keywords`, { language: "en-US" }, true);
        explicit[i] = (d.keywords ?? d.results ?? []).some((k) => EXPLICIT_KEYWORD_RE.test(k.name ?? ""));
      } catch {
        /* لم يُفحص — يبقى */
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(EXPLICIT_CONCURRENCY, rows.length) }, worker));
  return rows.filter((_, i) => !explicit[i]);
}

/**
 * 🆕 T914 — **مَن يُختار شخصيّةً مفضّلة** (أحمد «١٥ ب»، وصفُّ الدوائر): للحلقة ضيوفُها وطاقمُها أوّلاً، ثمّ أبطالُ المسلسل من
 * مواسمه كلِّها مرتّبين بعدد حلقاتهم (`aggregate_credits` — `credits` وحدَه طاقمُ الموسم الأخير). للفيلم طاقمُه بترتيبه.
 * حتى ٢٤، ومن غير صورةٍ آخراً. `[]` عند أيّ خطأ — الورقةُ تخفي الصفَّ ولا تتعطّل.
 */
export async function castPicks(
  media: "tv" | "movie",
  id: number,
  ep?: { s: number; e: number },
): Promise<{ id: number; name: string; character: string | null; profile_path: string | null }[]> {
  if (!Number.isInteger(id) || id <= 0) return [];
  type P = { id?: number; name?: string; character?: string; profile_path?: string | null; order?: number; total_episode_count?: number; roles?: { character?: string; episode_count?: number }[] };
  const out = new Map<number, { id: number; name: string; character: string | null; profile_path: string | null }>();
  const add = (p: P, character?: string | null) => {
    if (!p.id || !p.name || out.has(p.id)) return;
    const ch = (character ?? p.character ?? "").trim();
    out.set(p.id, { id: p.id, name: p.name, character: ch || null, profile_path: p.profile_path ?? null });
  };
  try {
    if (media === "movie") {
      const d = await tmdb<{ cast?: P[] }>(`/movie/${id}/credits`);
      (d.cast ?? []).slice().sort((a, b) => (a.order ?? 999) - (b.order ?? 999)).forEach((p) => add(p));
    } else {
      const [epc, agg] = await Promise.all([
        ep ? tmdb<{ cast?: P[]; guest_stars?: P[] }>(`/tv/${id}/season/${ep.s}/episode/${ep.e}/credits`).catch(() => null) : Promise.resolve(null),
        tmdb<{ cast?: P[] }>(`/tv/${id}/aggregate_credits`).catch(() => null),
      ]);
      /* طاقمُ الحلقة نفسِها أوّلاً بترتيبه، ثمّ ضيوفُها، ثمّ الباقون بعدد حلقاتهم */
      (epc?.cast ?? []).slice().sort((a, b) => (a.order ?? 999) - (b.order ?? 999)).forEach((p) => add(p));
      (epc?.guest_stars ?? []).slice().sort((a, b) => (a.order ?? 999) - (b.order ?? 999)).forEach((p) => add(p));
      (agg?.cast ?? [])
        .slice()
        .sort((a, b) => (b.total_episode_count ?? 0) - (a.total_episode_count ?? 0))
        .forEach((p) => add(p, [...(p.roles ?? [])].sort((a, b) => (b.episode_count ?? 0) - (a.episode_count ?? 0))[0]?.character ?? null));
    }
  } catch {
    return [];
  }
  const all = [...out.values()];
  return [...all.filter((p) => p.profile_path), ...all.filter((p) => !p.profile_path)].slice(0, 24);
}
