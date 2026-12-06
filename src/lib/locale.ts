import { cookies, headers } from "next/headers";
import { LOCALE_COOKIE, normalizeLocale, getDict, type Locale, type Dict } from "@/core/i18n";
import { REGION_COOKIE, DEFAULT_REGION, normalizeRegion } from "@/core/region";
import { TITLE_MODE_COOKIE, parseTitleMode, type TitleMode } from "@/core/titleMode";
import { parseHiddenRails, RAILS_COOKIE } from "@/core/railPrefs";
import {
  TAB_SURFACES,
  parseTabPrefs,
  FEED_STRANGERS_COOKIE,
  FEED_RATINGS_COOKIE,
  parseFeedStrangers,
  parseFeedRatings,
  type TabPref,
  type TabSurface,
  FEED_SORT_COOKIE,
  parseFeedSort,
  TALK_FOLLOWED_COOKIE,
  parseTalkFollowed,
  TALK_SORT_COOKIE,
  parseTalkSort,
  TRANSLATE_COOKIE,
  parseTranslate,
} from "@/core/tabPrefs";

export async function getLocale(): Promise<Locale> {
  try {
    /* 🆕 D-1463 — **لغةُ التطبيق تغلب كوكي الصفحة** في المستند الأوّل لبابٍ من الغلاف (ترويسةٌ يرسلها `WebLayer.langHeaders`):
       كوكي قديمٌ كان يرسم الصفحةَ بلغةٍ ثمّ يعيدها الغلافُ بلغته (تسجيلُ أحمد: «Trailers for you» بعد «ترايلرات لك»). القيمةُ
       تُفحص (ar/en) ولا تُكتب في شيء — الكوكي يزرعه الغلافُ قبل سكربتات الصفحة. */
    const forced = (await headers()).get("x-loopz-locale");
    if (forced === "ar" || forced === "en") return forced;
    const store = await cookies();
    const saved = store.get(LOCALE_COOKIE)?.value;
    if (saved) return normalizeLocale(saved);

    // زائرٌ جديد بلا اختيار محفوظ: لغة جهازه هي لغته الافتراضية —
    // أول وسمٍ في Accept-Language يحسم، والعربية للبقية
    const accept = (await headers()).get("accept-language") ?? "";
    const first = accept.split(",")[0]?.trim().toLowerCase() ?? "";
    return first.startsWith("en") ? "en" : "ar";
  } catch {
    return "ar";
  }
}

export async function getT(): Promise<{ locale: Locale; t: Dict }> {
  const locale = await getLocale();
  return { locale, t: getDict(locale) };
}

/**
 * بلد المشاهدة — من الكوكي، فإن لم يوجد فمن رأس `x-vercel-ip-country`.
 *
 * التخمين من عنوان الشبكة يُستعمل مرّةً كافتراضٍ أوّلي لا أكثر: الرأس يأتي
 * مجّاناً من Vercel، ويُخطئ مع VPN — ولذلك لا يُكتب في الكوكي ولا يَغلب
 * اختياراً صريحاً. من اختار بلده مرّة بقي اختياره.
 */
export async function getWatchRegion(): Promise<string> {
  try {
    const store = await cookies();
    const saved = store.get(REGION_COOKIE)?.value;
    if (saved) return normalizeRegion(saved);

    const guess = (await headers()).get("x-vercel-ip-country");
    return normalizeRegion(guess);
  } catch {
    return DEFAULT_REGION;
  }
}

/**
 * تفضيلاتُ تبويبات سطحٍ واحد (الترتيب + الإظهار) — من الكوكي، **قبل أوّل
 * رسمة**: الرأس يُرسم مرتَّباً مصفّىً من أوّل بايت، فلا يومض تبويبٌ ثم
 * يختفي ولا يقفز إلى موضعه.
 *
 * والقصُّ يتكرّر هنا عمداً (نفس ثلاثيّة D-177): العميل يُعطّل، والكاتب
 * يقصّ، والقارئ يقصّ. **حارسٌ على طرفٍ واحد ليس حارساً.**
 */
/**
 * **هل يُظهر خطُّ النشاط من لا يتابعهم؟** (D-255) — يُقرأ على الخادم
 * قبل أوّل رسمة، **فلا يومض صفُّ غريبٍ ثم يختفي.**
 */
export async function getFeedStrangers(): Promise<boolean> {
  try {
    const store = await cookies();
    return parseFeedStrangers(store.get(FEED_STRANGERS_COOKIE)?.value);
  } catch {
    return true;
  }
}

/** 🆕 T457 — التقييماتُ المجمّعةُ في النشاط (الغيابُ إظهار) */
export async function getFeedRatings(): Promise<boolean> {
  /* 🆕 T763 — الحسابُ أوّلاً: إطفاؤه في التطبيق كان يُكتب في كوكيٍّ يُرمى فيعود مفعّلاً في الفتحة التالية */
  const acc = (await accountUi())?.comm.ratings;
  if (acc != null) return acc;
  try {
    const store = await cookies();
    return parseFeedRatings(store.get(FEED_RATINGS_COOKIE)?.value);
  } catch {
    return true;
  }
}

/** 🆕 **ترتيبُ خطّ النشاط** (D-306) — من الخادم قبل أوّل رسمة */
export async function getFeedSort(): Promise<"smart" | "latest"> {
  try {
    const store = await cookies();
    return parseFeedSort(store.get(FEED_SORT_COOKIE)?.value);
  } catch {
    return "smart";
  }
}

/** 🆕 **«النقاشات»: أعمالي المتابَعة فقط؟** (D-306) */
export async function getTalkFollowedOnly(): Promise<boolean> {
  try {
    const store = await cookies();
    return parseTalkFollowed(store.get(TALK_FOLLOWED_COOKIE)?.value);
  } catch {
    return false;
  }
}

/** 🆕 D-1201 — **ترتيبُ «النقاشات»: الأحدث أم الأكثر تفاعلاً؟** */
export async function getTalkSort(): Promise<"latest" | "active"> {
  try {
    const store = await cookies();
    return parseTalkSort(store.get(TALK_SORT_COOKIE)?.value);
  } catch {
    return "latest";
  }
}

/** 🆕 **هل الترجمةُ التلقائيّة مفعّلة؟** (D-309) — 🆕 T763: الحسابُ أوّلاً ثمّ الكوكيّ (نهجُ `getTabPrefs`) */
export async function getTranslateEnabled(): Promise<boolean> {
  const acc = (await accountUi())?.comm.translate;
  if (acc != null) return acc;
  try {
    const store = await cookies();
    return parseTranslate(store.get(TRANSLATE_COOKIE)?.value);
  } catch {
    /* T790 — الغيابُ إطفاءٌ (`parseTranslate`) */
    return false;
  }
}

/**
 * 🆕 T724 — **ما ضبطه الحسابُ أوّلاً ثمّ الكوكيّ** (`ui_state.views`): نداءاتُ التطبيق بلا كوكيز (D-1409) فكان يُقرأ لها الافتراضُ
 * أبداً، والكاتبان (`setTabPrefs` · `setHiddenRails`) يكتبان الاثنين الآن. والحسابُ يغلب لأنّه آخرُ ما كتبه صاحبُه من أيِّ جهاز؛
 * ومن لم يكتب منذ اليوم (`null`) يُقرأ كوكيُّه كما كان. `getProfile` مخبّأٌ للطلب، واستيرادُه متأخّرٌ كي لا يدور `data` ↔ `locale`.
 */
async function accountUi(): Promise<import("@/lib/uiState").UiState | null> {
  try {
    const [{ getProfile }, { sanitizeUiState }] = await Promise.all([import("@/lib/data"), import("@/lib/uiState")]);
    const p = await getProfile();
    return p ? sanitizeUiState(p.ui_state) : null;
  } catch {
    return null;
  }
}
async function accountViews(): Promise<import("@/lib/uiState").PageViews | null> {
  return (await accountUi())?.views ?? null;
}

export async function getTabPrefs(surface: TabSurface): Promise<TabPref[]> {
  const spec = TAB_SURFACES[surface];
  const acc = (await accountViews())?.[surface];
  if (acc != null) return parseTabPrefs(surface, acc);
  try {
    const store = await cookies();
    return parseTabPrefs(
      surface,
      store.get(spec.cookie)?.value,
      spec.legacyHiddenCookie ? store.get(spec.legacyHiddenCookie)?.value : null,
    );
  } catch {
    return parseTabPrefs(surface, null);
  }
}

/**
 * 🆕 **صفوفُ الصفحة المخفيّة من الكوكي** (D-826 → D-874): **كانت تُقرأ في
 * `news/page.tsx` وحدَها**، **والمكتبةُ والمجتمعُ قارئان ثانٍ وثالث** —
 * **فالاستخراجُ عند القارئ الثاني** (D-376) **وإلى جانب `getTabPrefs`:
 * تفضيلُ عرضٍ من الكوكي كأخيه، ومن قرأ أحدَهما يجد الآخر.**
 * **وتعود المجموعةَ كاملةً (`tab:key`)** — **فالصفحةُ تُمرّرها إلى اللوح
 * كما هي وتقصّ نطاقَها بـ`railsHiddenFor`.**
 */
export async function getHiddenRails(): Promise<Set<string>> {
  /* 🆕 T724 — الحسابُ أوّلاً (انظر `accountViews`) */
  const acc = (await accountViews())?.rails;
  if (acc != null) return parseHiddenRails(acc);
  try {
    return parseHiddenRails((await cookies()).get(RAILS_COOKIE)?.value);
  } catch {
    return new Set();
  }
}

/**
 * 🆕 **طريقةُ عرض أسماء الأعمال** (D-544) — **تُقرأ على الخادم قبل أوّل
 * رسمة**، **فلا يومض اسمٌ بطريقةٍ ثمّ يُستبدل** ولا يختلف ما يرسمه
 * الخادمُ عمّا يرسمه العميل (`hydration mismatch`).
 *
 * **وكوكيٌّ لا عمود** — نفسُ حجّة `setWatchRegion` (D-014): **تفضيلُ
 * عرضٍ يعمل للزائر بلا حساب**، ولا يستحقّ هجرةً ولا صفّاً.
 *
 * ⚖️ 🆕 **واللغةُ خرجت من القراءة** (D-593): كانت الصوتيّةُ تُردّ إلى
 * الافتراض في الواجهة الإنجليزيّة — **وسقط القيدُ من الكاتب والقارئ
 * معاً بحكم أحمد** (نقضُ سطرِ مواصفة D-544).
 */
export async function getTitleMode(): Promise<TitleMode> {
  try {
    const store = await cookies();
    return parseTitleMode(store.get(TITLE_MODE_COOKIE)?.value);
  } catch {
    /* خارج طلبٍ (مهمّةٌ مجدولة، صورةُ مشاركة): الافتراضُ نفسُه الذي يراه من لم يختر — D-1266 */
    return parseTitleMode(undefined);
  }
}
