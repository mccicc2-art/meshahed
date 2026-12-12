"use server";
import { cleanRatingExtras } from "@/core/ratingExtras";
import { clampReview, reviewMentions } from "@/core/reviewMarkup";
import { saveRatingExtras } from "@/lib/ratingExtras";
import { cleanReviewImages } from "@/core/reviewImages";

/* المدقّق ٦ نوفمبر — النوعُ وحده: الختمُ بالمصدر انتقل إلى `watchMark.ts` (R181)، والاستيرادُ الباقي كان تحذيرَ eslint */
import type { WatchSource } from "@/lib/watchSource";
import { requalify } from "@/lib/referral";
import { closeSignal, ensureMovieInLibrary, ensureShowFollowed, markSignalWatched, markWatchedUpTo, safeImagePath } from "@/lib/watchMark";
import type { MoveWatchDayBody } from "@/core/contracts/track";
import { isPersonaId } from "@/core/personas";
import { isPlatformKind } from "@/core/deviceLinks";
import { movieOut } from "@/core/release";
import { avatarStoragePath } from "@/core/avatarPath";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { warmFeedBackdrop } from "@/lib/feedBackdrop";
import type { FixItem } from "@/core/importFix";
import { cookies, headers } from "next/headers";
import { PERSON_COLS } from "@/core/people";
import { withIdentities, withPersonIdentities } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { mentionsIn } from "@/core/contracts/groups";
import { notifyEpisodeReply, notifyLinkFailure, notifyMentions, notifyMessage, notifyNewsReply, notifyReply, notifyShareReply, notifySignal, notifyTalkMention } from "@/lib/push";
import { LOCALE_COOKIE, normalizeLocale } from "@/core/i18n";
import { REGION_COOKIE, normalizeRegion } from "@/core/region";
import { TITLE_MODE_COOKIE, parseTitleMode, accountTitleMode } from "@/core/titleMode";
import { parseSkipMode, type SkipMode } from "@/core/filler";
import {
  CONTENT_PREFS_COOKIE,
  hasAnyPrefs,
  mergeContentPrefs,
  parseContentPrefs,
  sanitizeContentPrefs,
  serializeContentPrefs,
} from "@/core/contentPrefs";
import { GENRES, type MediaType } from "@/core/media";
import { isPlus, themeNeedsPlus, hasPerks, PERKS_FREE } from "@/core/plan";
import { BROWSE_GENRES } from "@/core/browse";
import { cleanHandle } from "@/core/socials";
import { cleanUsername, isReservedUsername, usernameIssue } from "@/core/username";
import { DEFAULT_THEME, isThemeId, normalizeThemeId } from "@/core/themes";
import { sanitizePosterFx } from "@/core/posterFx";
import { RAILS_COOKIE, parseHiddenRails, serializeHiddenRails } from "@/core/railPrefs";
import {
  keepPaidHomePrefs,
  markHomeCustom,
  sanitizeHomePrefs,
  sanitizeHomeView,
  type HomePrefs,
  type HomeView,
} from "@/core/homePrefs";
import {
  keepPaidProfilePrefs,
  clampProfileTabs,
  markProfileCustom,
  sanitizeProfilePrefs,
  SORTABLE_SECTIONS,
  type ProfilePrefs,
} from "@/core/profilePrefs";
import {
  FEED_STRANGERS_COOKIE,
  FEED_RATINGS_COOKIE,
  FEED_SORT_COOKIE,
  TALK_FOLLOWED_COOKIE,
  TALK_SORT_COOKIE,
  TRANSLATE_COOKIE,
  isTabSurface,
  parseTabPrefs,
  serializeTabPrefs,
  surfaceCookie,
  type TabPref,
} from "@/core/tabPrefs";
import { allow } from "@/core/ratelimit";
import { isLoopzApp, platformFromUA } from "@/core/platform";
import {
  asTrailerScope,
  asTrailerTab,
  getTrailerTabFeed,
  type TrailerItem,
} from "@/lib/trailers";
import { parseTrailerFilter } from "@/core/trailerFilter";
import { getHiddenRails, getT } from "@/lib/locale";
import {
  FONT_UI_COOKIE,
  FONT_CONTENT_COOKIE,
  sanitizeFontSize,
} from "@/core/fontPrefs";
import {
  mergeHints,
  sanitizeTourState,
  sanitizeUiState,
  sanitizePageViews,
  sanitizeCommPrefs,
  type CommPrefs,
  type PageViews,
  type TourState,
  type UiState,
} from "@/lib/uiState";
import { tourWrite } from "@/core/tour";
import { sanitizeSavedFilters, type SavedFilter } from "@/core/savedFilters";
import { sanitizePrefTemplates, type PrefTemplate } from "@/core/prefTemplates";
import { isViewKey } from "@/core/postKeys";
import { intId, intIn, asMediaType, uuid, dateOrNull } from "@/core/validate";
import { DM_MAX, sanitizeDmPolicy, type DmPolicy } from "@/core/dmPolicy";
import { CHAT_BG_CHOICES_MAX, chatBgNeedsPlus, effectiveChatBg, sanitizeChatBg, type ChatBg } from "@/core/chatBg";
import { sanitizeStoredWidget } from "@/core/widgetFeedV2";
import { addRateSkip, sanitizeRateCard } from "@/core/rateQueue";
import { addStopAsk } from "@/core/stoppedAsk";
import { sanitizeWeekSuggest } from "@/core/weekSuggest";
import type { ChatBgChoice, ChatBgPayload, ChatBgPostersPayload } from "@/core/contracts/settings";
import { searchGifs, type GifHit } from "@/lib/gif";
import { IMPORT_CAPS, type ImportPayload, type ImportRun, type MatchCand, type ResolveRequest, type ResolveResult } from "@/core/importer";
import { readImportRuns, recordImportRun, writeImportedReviews } from "@/lib/importRuns";
import { cleanReviewText, reviewDate } from "@/core/importParse";
import { getTv, getMovie } from "@/lib/tmdb";
import type { PersonLite, CommunityLite } from "@/lib/data";
import { getUser } from "@/lib/data";

/**
 * بوابة كل فعل: هوية المستخدم ثم حدّ معدّل الطلبات.
 *
 * الحدّ لكل مستخدم لا لكل عنوان IP، ولكل «دلو» من الأفعال ميزانيته:
 * الافتراضي يتّسع لأسرع نقرٍ بشري ويقطع الحلقات البرمجية، والأفعال
 * الثقيلة (تلك التي تولّد طلبات TMDB أو آلاف الصفوف) دلوها أضيق.
 */
async function requireUser(bucket = "act", limit = 30, windowMs = 10_000) {
  const supabase = await createClient();
  /* 🆕 T785 — `getUser()` المشترك (`data.ts`): التحقّقُ الكامل نفسُه، ورحلةٌ واحدةٌ للرمز الواحد في الثواني نفسِها */
  const user = await getUser();
  if (!user) throw new Error("غير مسجّل الدخول");
  if (!allow(`${user.id}:${bucket}`, limit, windowMs)) {
    throw new Error("طلبات كثيرة متتالية — تمهّل لحظات / Too many requests, slow down.");
  }
  return { supabase, user };
}

/**
 * لا نقبل إلا روابط صور من مخزن Supabase الخاص بالمشروع.
 *
 * بدون هذا يستطيع مستخدم أن يضع رابط صورة على خادم يملكه، وبما أن الملفات
 * الشخصية عامة فإن كل من يزور صفحته يسرّب عنوان IP ونوع متصفحه لذلك الخادم.
 */
function safeImageUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const u = new URL(value);
    if (u.protocol !== "https:") return null;

    // مخزن المشروع نفسه
    const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
    if (base && u.host === new URL(base).host) {
      return u.pathname.startsWith("/storage/v1/object/public/") ? u.toString() : null;
    }

    // صورة حساب Google التي تأتي مع تسجيل الدخول
    if (u.host === "lh3.googleusercontent.com") return u.toString();

    return null;
  } catch {
    return null;
  }
}


/**
 * رسالة فشلٍ واحدة للمستخدم مهما كان الخطأ.
 *
 * نصّ خطأ Postgres يكشف أسماء الجداول والقيود ولا يفيد مستخدماً — يُسجَّل
 * للخادم ويُستبدل برسالةٍ مفهومة.
 */
function fail(error: unknown): never {
  console.error("[action]", error);
  throw new Error("تعذّر إتمام العملية، جرّب مرة أخرى / Something went wrong, try again.");
}

/**
 * ====== ربطُ حساب X وفكُّه — التوثيقُ تشتقّه القاعدةُ بنفسها (D-839) ======
 *
 * **حكمُ أحمد**: «أبغاه ربط حقيقي مو بس كتابة اسم، بحيث يعمل تسجيل
 * دخول عن طريقهم عشان يكون أكثر مصداقيّة».
 *
 * 🔴 **وهذه الصيغةُ الثانية، بعد عطلٍ حيٍّ في الأولى** (الهجرة ١٧٠):
 * كانت هذه الدالّةُ تقرأ الهويّةَ من GoTrue ثمّ تكتب الصفَّ بجلسة
 * المستخدم — **فردّت القاعدةُ `permission denied for table profiles`**:
 * **`authenticated` تملك UPDATE على ٢٦ عموداً مسمّى، و`x_verified_at`
 * ليس منها.**
 * 🔑 **ومنحُ العمود كان سيهدم الميزةَ نفسَها**: **`socials` ممنوحةٌ
 * للمستخدم** — **فمنحُ التاريخ معها يجعل الشارةَ تُزوَّر بنداءٍ مباشرٍ
 * على PostgREST بلا مرورٍ بأيِّ شاشة.**
 * ✅ **فصار الاشتقاقُ في القاعدة**: `sync_x_identity()` بـ`definer`
 * **تقرأ `auth.identities` بنفسها وتكتب** — **والعميلُ لا يمرّر شيئاً
 * أصلاً، فلا مُدخَلَ يُزوَّر.**
 *
 * 🔑 **ودالّةٌ واحدةٌ للاتّجاهين** (D-238): **وجدت الهويّةُ فتوثيق،
 * وغابت فمحو** — **فالربطُ وفكُّه ينادِيان الشيءَ نفسَه.**
 *
 * 🔴 **والخطأُ يُعاد لا يُرمى** — **وهذا عطلٌ ثانٍ ظهر في نفس الجولة**:
 * **Next تُخفي رسائلَ أخطاء أفعال الخادم في الإنتاج**، **فرأى أحمد
 * «Minified React error #441» مكانَ رسالتي العربيّة.** **ورسالةُ خطأٍ
 * لا تصل القارئ ليست رسالة** (D-063) — **فالنتيجةُ كائنٌ يُقرأ، لا
 * استثناءٌ يُلتقط.**
 */
export type XSyncResult = { handle: string | null; error?: string };

export async function syncXIdentity(): Promise<XSyncResult> {
  const { supabase } = await requireUser("xlink", 10, 60_000);

  const { data, error } = await supabase.rpc("sync_x_identity");
  if (error) return { handle: null, error: error.message };

  /* **والمصفاةُ تُطبَّق مرّتين عمداً**: في الدالّة وهنا — **بياناتُ
     طرفٍ ثالثٍ مُدخَلٌ لا ثقة**، **وحارسان أرخصُ من شارةٍ كاذبة.** */
  const handle = typeof data === "string" ? cleanHandle("x", data) : null;
  if (!handle) {
    return {
      handle: null,
      error: "لم تصل هويّة X — جرّب الربط مرّة أخرى / X identity not found",
    };
  }
  return { handle };
}

/**
 * **فكُّ الربط** — **الهويّةُ تُفكّ أوّلاً ثمّ يُمحى الأثر.**
 *
 * ⚠️ **والترتيبُ ليس ذوقاً**: **GoTrue ترفض فكَّ آخرِ هويّةٍ للحساب**
 * — **فلو مسحنا الأثرَ أوّلاً ثمّ فشل الفكُّ لبقي الحسابُ مربوطاً
 * وملفُّه يقول إنّه ليس كذلك.**
 */
export async function unlinkXIdentity(): Promise<{ error?: string }> {
  const { supabase } = await requireUser("xlink", 10, 60_000);

  const { data } = await supabase.auth.getUserIdentities();
  const ident = (data?.identities ?? []).find((i) => i.provider === "x");
  if (ident) {
    const { error } = await supabase.auth.unlinkIdentity(ident);
    if (error) return { error: error.message };
  }

  /* **والدالّةُ نفسُها تمحو** — **لأنّ الهويّةَ غابت، لا لأنّنا أمرناها** */
  const { error: rpcErr } = await supabase.rpc("sync_x_identity");
  if (rpcErr) return { error: rpcErr.message };
  return {};
}

export async function updateProfile(input: {
  nickname: string;
  username?: string;
  avatarUrl: string | null;
  coverUrl?: string | null;
  /** التموضع الرأسي للصورتين (٠–١٠٠) — انظر image_positions.sql */
  coverPos?: number;
  avatarPos?: number;
  theme?: string;
  favoriteGenres: number[];
  hideName?: boolean;
  homePrefs?: HomePrefs;
  /** تخصيص البروفايل (D-129) — غيابه يعني «اتركه كما هو» */
  profilePrefs?: ProfilePrefs;
  /** نبذةٌ قصيرة — غيابها يعني «اتركها كما هي» لا «امحُها» */
  bio?: string;
  /** حسابٌ خاص: المتابعة بطلب (follow_requests.sql) — غيابه يترك الحال */
  isPrivate?: boolean;
  /** قفل قائمتَي المتابعة في الملف العام (هجرة 43) */
  hideFollowLists?: boolean;
}) {
  const { supabase, user } = await requireUser("profile", 10, 60_000);

  const nickname = input.nickname.trim().slice(0, 40);
  /* D-1341 — التنظيفُ نفسُه حرفاً، من `core/username` (تقرؤه خطوةُ «هذا أنت» أيضاً) */
  const username = cleanUsername(input.username ?? "");

  /* الأنواع تُقصر على المعرّفات المعروفة، والصور على مخزن المشروع.
     ⚖️ 🆕 **والمعروفُ صار أوسع** (D-546، إصلاحُ أثرٍ جانبيٍّ لـD-545):
     **«المحتوى المفضّل» صار يكتب معرّفاتِ `BROWSE_GENRES`** (رعبٌ ٢٧،
     رومانسيٌّ ١٠٧٤٩، إثارةٌ ٥٣…) **وهذه المصفاةُ كانت تعرف `GENRES`
     الاثني عشر وحدَها** — **فأوّلُ حفظٍ في «تعديل الملفّ» كان يمحو
     كلَّ نوعٍ اختاره من الجديد**، **وهو محوٌ صامتٌ في نموذجٍ لا يعرض
     الحقلَ أصلاً.** **والمصفاةُ الآن اتّحادُ السجلّين، والسقفُ ٢٠
     كسقف `contentPrefs`.** */
  const knownGenre = (g: number) =>
    GENRES.some((k) => k.id === g) ||
    BROWSE_GENRES.some((k) => k.movie.includes(g) || k.tv.includes(g));
  const genres = [...new Set(input.favoriteGenres)]
    .filter((g) => Number.isInteger(g) && knownGenre(g))
    .slice(0, 20);

  const payload: Record<string, unknown> = {
    id: user.id,
    nickname: nickname || null,
    avatar_url: safeImageUrl(input.avatarUrl),
    favorite_genres: genres,
    /* 🗑️ **و`socials` خرجت من هنا** (D-839): **كاتبُها `syncXIdentity`
       وحدَها بعد ثبوت الهويّة** — **وفعلٌ عامٌّ يقبل معرّفاً نصّيّاً
       يجعل التوثيقَ قابلاً للتزوير بنداءٍ مباشرٍ بلا شاشة** (وهي حجّةُ
       D-821 بحرفها: **الحارسُ يسكن الفعل لا الشاشة**). */
    updated_at: new Date().toISOString(),
  };
  if (input.username !== undefined) payload.username = username || null;
  if (input.coverUrl !== undefined) payload.cover_url = safeImageUrl(input.coverUrl);
  // نسبةٌ مقصوصة على مداها لا قيمة حرّة: الرقم يدخل style مباشرةً عند الرسم
  const clampPos = (n: number) => Math.min(100, Math.max(0, Math.round(n)));
  if (input.coverPos !== undefined && Number.isFinite(input.coverPos))
    payload.cover_pos = clampPos(input.coverPos);
  if (input.avatarPos !== undefined && Number.isFinite(input.avatarPos))
    payload.avatar_pos = clampPos(input.avatarPos);
  /* 🔴 🆕 **حارسُ الخادم على ما تبيعه صفحةُ البلس** (D-791، حكمُ أحمد:
     «ما تبيعه الصفحة فقط»).
     🔴 **ولمَ وُلد**: أقفالُ Loopz+ كانت **في المتصفّح وحدَه** —
     **ولا شرطَ خطّةٍ واحدٌ في أيِّ فعلِ خادم** — **فكانت الثيماتُ
     والتنسيقُ تُحفظ لمن ليس مشترِكاً بنداءٍ مباشر.** **ومن يبيع ميزةً
     يقفلها في الخادم أوّلاً.**
     ⚠️ **وقراءةٌ واحدةٌ لا ثلاث**: الحكمُ والمحفوظُ في استعلامٍ واحدٍ
     **ولا يُدفع إلّا حين يُرسَل حقلٌ مقفول** — **ومن حفظ نبذتَه لا
     يدفع ثمنَ حارسٍ لا يخصّه.** */
  const gated =
    input.theme !== undefined ||
    input.homePrefs !== undefined ||
    input.profilePrefs !== undefined;
  let plus = true;
  let storedRow: { home_prefs?: unknown; profile_prefs?: unknown } | null = null;
  if (gated) {
    const { data } = await supabase
      .from("profiles")
      .select("plan, plus_until, home_prefs, profile_prefs")
      .eq("id", user.id)
      .maybeSingle();
    plus = hasPerks(data);
    storedRow = data ?? null;
  }

  if (input.theme !== undefined) {
    /* 🆕 والمجهولُ يعود إلى الافتراضيّ الواحد (`DEFAULT_THEME` = الرسميّ منذ D-939)
       — **لا نصَّ ثابتاً هنا يفترق عن `themes.ts` عند أوّل تبديل** */
    const wanted = isThemeId(input.theme) ? normalizeThemeId(input.theme) : DEFAULT_THEME.id;
    /* **والمقفولُ يُترك على حاله لا يُردّ إلى `amber`**: **من فقد
       اشتراكَه لا يُسلَب ثيمَه بحفظةِ نبذة** — **والسلبُ الصامتُ أسوأُ
       من المنع المعلن** (D-217). */
    if (plus || !themeNeedsPlus(wanted)) payload.theme = wanted;
  }
  if (input.hideName !== undefined) payload.hide_name = !!input.hideName;
  if (input.isPrivate !== undefined) payload.is_private = !!input.isPrivate;
  if (input.hideFollowLists !== undefined) payload.hide_follow_lists = !!input.hideFollowLists;
  /* النبذة تُنظَّف كما يُنظَّف سطر القائمة (D-044): المسافات تُطوى فلا تصير
     فقرةً، والحدّ ١٦٠ حرفاً مطابقٌ لقيد SQL — لا نتّكل على القيد وحده
     لأن رسالة خطأ قاعدة البيانات ليست رسالةً للمستخدم */
  if (input.bio !== undefined) {
    const bio = input.bio.replace(/\s+/g, " ").trim().slice(0, 160);
    payload.bio = bio || null;
  }
  // تُنقّى قبل الكتابة كما تُنقّى بعد القراءة: القيمة تمرّ عبر الشبكة
  /* **والحقلُ المقفولُ يعود إلى محفوظه والباقي يُكتب** — **لا رفضَ
     للنداء كلِّه**: النموذجُ يرسل الاسمَ والنبذةَ والتنسيقَ معاً،
     **ورفضُ الجميع كان سيمنع مجّانيّاً من حفظ اسمه.** */
  if (input.homePrefs !== undefined) {
    const next = sanitizeHomePrefs(input.homePrefs);
    /* D-1489 — المحمولُ لغير المشترك هو ما عُرض له (الفعّالُ لخطّته) لا المخزَّنُ الخام، ثمّ علامةُ «رتّبه بيده» */
    payload.home_prefs = markHomeCustom(
      plus ? next : keepPaidHomePrefs(sanitizeHomePrefs(storedRow?.home_prefs, false), next),
      plus,
    );
  }
  if (input.profilePrefs !== undefined) {
    /* 🆕 T892 — الظاهرُ بين تبويبين وخمسة (أحمد: «الحد الاقصى 5 · الاقل 2») — حارسُ الكاتب الواحد للويب والتطبيق */
    const next = clampProfileTabs(sanitizeProfilePrefs(input.profilePrefs));
    const marked = markProfileCustom(
      plus ? next : keepPaidProfilePrefs(sanitizeProfilePrefs(storedRow?.profile_prefs, false), next),
      plus,
    );
    /* 🆕 T690 — **الثيمُ والفلاترُ لا يكتبهما هذا الطريق**: مسوّدةُ «التخصيص» (أو نسخةٌ أقدم من التطبيق) تحمل قيمتَيهما يومَ
       فُتحت، فكانت تمحو الأحدث. يُنسخان من المحفوظ دائماً؛ كاتباهما الوحيدان مرآةُ الثيم أدناه و`savePosterFx` */
    const { theme: _t, posterFx: _f, ...rest } = marked;
    void _t;
    void _f;
    const stored = (storedRow?.profile_prefs && typeof storedRow.profile_prefs === "object" ? storedRow.profile_prefs : {}) as Record<string, unknown>;
    payload.profile_prefs = {
      ...rest,
      ...(isThemeId(stored.theme) ? { theme: stored.theme } : {}),
      ...(sanitizePosterFx(stored.posterFx) ? { posterFx: stored.posterFx } : {}),
    };
  }
  /* 🆕 T690 — **ثيمُك يراه زائرُ ملفّك** (أحمد «٣أ»): نسخةٌ منه في `profile_prefs.theme` — العمودُ الذي يقرؤه الزائر
     (`public_profiles` لا يحمل `theme`). دمجٌ فوق المحفوظ (أو فوق ما يُكتب الآن) فلا تُمحى أخواتُه */
  if (typeof payload.theme === "string") {
    const base = (payload.profile_prefs ?? storedRow?.profile_prefs) as Record<string, unknown> | null | undefined;
    payload.profile_prefs = { ...(base && typeof base === "object" ? base : {}), theme: payload.theme };
  }

  /* 🆕 D-1108 — **الصورةُ المحفوظةُ تُقرأ قبل الكتابة لتُحذف بعدها** (طلبُ أحمد ٢٣ سبتمبر: «نفّذه»).
     كان `EditProfileForm` يحذف الصورةَ القديمة **لحظةَ رفع البديلة** — فمن رفع ثمّ تراجع (أو أغلق
     الصفحة) بقي ملفُّه يشير إلى ملفٍّ محذوف: وجهٌ فارغٌ عند كلِّ من يراه. **الحذفُ مكانُه هنا بعد أن
     يثبت الحفظ** — كاتبٌ واحدٌ للويب والتطبيق (`/api/v1/me/profile` يمرّ من هنا). */
  const { data: before } = await supabase
    .from("profiles")
    .select("avatar_url, cover_url, username")
    .eq("id", user.id)
    .maybeSingle();

  /* 🆕 D-1341 — **الاسمُ المحجوز يُرفض هنا لا في الشاشة وحدَها** (قرارُ أحمد ١٦): الحارسُ يسكن الفعل (D-821).
     **ومن يحمل اسماً من القائمة يبقى له** (`loopz` لحساب النظام): المنعُ لأخذٍ جديدٍ لا لإعادة حفظِ المحفوظ —
     وإلّا انكسر كلُّ حفظٍ لملفّه. والرسالةُ رسالةُ «مأخوذ» نفسُها: للعضو المعنى واحد. */
  if (input.username !== undefined && username && isReservedUsername(username) && username !== before?.username)
    throw new Error("اسم المستخدم محجوز، جرّب غيره. / Username is taken, try another.");

  const { error } = await supabase.from("profiles").upsert(payload, { onConflict: "id" });
  if (error) {
    // 23505 = تعارض في فهرس فريد (اسم المستخدم محجوز)
    if (error.code === "23505")
      throw new Error("اسم المستخدم محجوز، جرّب غيره. / Username is taken, try another.");
    fail(error);
  }

  /* ما تركه الحفظُ من صورتيه — في مجلّد صاحبه وحدَه (`avatarStoragePath`)، والفشلُ صمت:
     ملفٌّ يتيمٌ في المخزن أهونُ من حفظٍ يُعلن فشلاً وقد نجح */
  const stale = [
    before?.avatar_url !== payload.avatar_url ? avatarStoragePath(before?.avatar_url, user.id) : null,
    "cover_url" in payload && before?.cover_url !== payload.cover_url
      ? avatarStoragePath(before?.cover_url, user.id)
      : null,
  ].filter((x): x is string => !!x);
  if (stale.length) {
    try {
      await supabase.storage.from("avatars").remove(stale);
    } catch {
      /* لا شيء */
    }
  }

  // الثيم في كوكي أيضاً: الـ layout يقرأه فورياً بلا رحلة قاعدة بيانات
  if (typeof payload.theme === "string") {
    const store = await cookies();
    store.set("theme", payload.theme, {
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
      sameSite: "lax",
      secure: true,
    });
  }

  revalidatePath("/", "layout");
}

/**
 * **وضعُ عرض الرئيسية وحدَه** (D-434).
 *
 * **ولماذا فعلٌ مستقلٌّ لا `updateProfile`**: ذاك يطلب الاسمَ والصورةَ
 * والأنواعَ المفضّلة في كل نداء — **فمبدّلٌ بضغطةٍ واحدة كان سيرسل
 * ملفَّك كلَّه ليقلب كلمة**، وأيُّ حقلٍ نسيه المُرسِل يُكتب فارغاً.
 * **وهنا حقلٌ واحدٌ يُدمج في `home_prefs` القائم** فلا يمسّ سواه.
 *
 * **والقراءةُ قبل الكتابة لازمة**: العمودُ JSON واحد، **والكتابةُ فوقه
 * بكائنٍ فيه `view` وحدَه تمحو الترتيبَ والخانات** — نفسُ درسِ
 * `create or replace` (D-380): يُقرأ الحيُّ ثم يُبنى فوقه.
 *
 * ⚖️ 🆕 **وسقطت `revalidatePath("/")` من هنا** (جولة ٢٢ أغسطس): **سطرٌ
 * واحدٌ كلفتُه رسمةُ رئيسيّةٍ كاملة** — الفعلُ الذي يُبطل مسارَه يردّ
 * حمولةَ RSC جديدةً للمسار نفسِه، **ثم كان `router.refresh()` في
 * المبدّل يجلبها ثانيةً**: **رسمتان كاملتان لتغيير شكل.**
 * 📏 **والمقيسُ في الإنتاج (٢٢ أغسطس)**: `POST /` ٣٠٤م.ث و**٥٥ ك.ب**،
 * ثمّ `GET /?_rsc=` ١٣٤م.ث و**٥٥ ك.ب أخرى — نفسُ الشجرة مرّتين** —
 * وخلفَهما ثلاثةُ نداءات تسخينٍ لِـ`/library`.
 *
 * **والشكلُ لم يعد يحتاج الخادمَ أصلاً**: الرئيسيةُ ترسم الوضعين معاً
 * و`HomeViewProvider` يختار — **فهذا الفعلُ صار حفظاً في الخلفية
 * وحدَه**: مهمّتُه أن يبقى الاختيارُ بعد إعادة الفتح وأن يتزامن بين
 * الأجهزة، **لا أن يرسم شيئاً الآن.**
 *
 * ⚠️ **وما لا يُكسَر بذلك**: الرئيسيةُ ديناميكيّةٌ تُرسم لكلِّ طلب،
 * **فأوّلُ فتحٍ يقرأ القيمةَ من القاعدة كما كان**. الذي سقط هو إبطالُ
 * كاشِ الراوتر في التبويب الحيّ (١٨٠ ثانية) — **وقد ناب عنه مخزنُ
 * التبويب في `HomeViewProvider`.**
 */
export async function setHomeView(value: string) {
  const { supabase, user } = await requireUser("homeview", 20, 10_000);
  /* 🆕 D-1321 — ثلاثةُ أوضاعٍ لا اثنان: كان كلُّ ما ليس «مختصراً» يُحفظ «بصريّاً» فيبتلع «مزدوج» */
  const view: HomeView = sanitizeHomeView(value);

  const { data } = await supabase
    .from("profiles")
    .select("home_prefs")
    .eq("id", user.id)
    .maybeSingle();

  const prefs = sanitizeHomePrefs(data?.home_prefs);
  const { error } = await supabase
    .from("profiles")
    .upsert({ id: user.id, home_prefs: { ...prefs, view } }, { onConflict: "id" });
  if (error) fail(error);

  return view;
}

/**
 * 🆕 **رايةُ طابور «للمشاهدة»** (D-559، بلاغُ أحمد: «أقدر أشغّلها
 * وأوقفها وقت ما أبغى»).
 *
 * **وهي أختُ `setListPlaylist` بالمعنى** (D-505): تلك ترفع الرايةَ على
 * قائمةٍ في `user_lists`، **وهذه على الطابور المحسوب** — **ومكانُ
 * رايته `home_prefs` لأنه لا صفَّ له في جدول القوائم** (الحجّةُ
 * كاملةً عند `HomePrefs.toWatch`).
 *
 * **والقراءةُ قبل الكتابة لازمة** — نفسُ درسِ `setHomeView` فوقه:
 * العمودُ JSON واحد، **وكتابةٌ فوقه بكائنٍ فيه `toWatch` وحدَه تمحو
 * الترتيبَ والخانات.**
 *
 * ⚠️ **و`revalidatePath("/")` هنا تلزم** — بخلاف `setHomeView`:
 * **هذه تُغيّر ما تحمله الرئيسيةُ من بيانات لا شكلَ رسمها** — بطاقةٌ
 * تظهر أو تسقط من صفّ «تابِع المشاهدة»، **ولا نسخةَ منها في العميل
 * يختار بينها.**
 */
export async function setToWatchQueue(on: boolean) {
  const { supabase, user } = await requireUser("towatch", 20, 10_000);

  const { data } = await supabase
    .from("profiles")
    .select("home_prefs")
    .eq("id", user.id)
    .maybeSingle();

  const prefs = sanitizeHomePrefs(data?.home_prefs);
  const { error } = await supabase
    .from("profiles")
    .upsert({ id: user.id, home_prefs: { ...prefs, toWatch: !!on } }, { onConflict: "id" });
  if (error) fail(error);

  revalidatePath("/");
  revalidatePath("/library");
  /* **وبابُ البطاقة الثاني** — `/lists` يرسم `ListManager` نفسَه (D-559) */
  revalidatePath("/lists");
  return !!on;
}

/**
 * 🆕 **ترتيبُ أقسام الرئيسية من عناوينها** (D-595، حكمُ أحمد بلقطةٍ
 * دوّر فيها عناوينَ الأقسام: «حتى في الهوم أي شي أضغط عليه من هذي
 * يخلّيني أرتّبها — من الأوّل ومن الثاني وكذا»).
 *
 * **الكاتبُ نفسُه الذي تكتب به شاشةُ التخصيص** (`home_prefs.order`
 * عبر التنقية نفسِها `sanitizeHomePrefs`) — **بابان لحقلٍ واحد لا
 * حقلان** (D-462)، والقراءةُ قبل الكتابة لدرس `setHomeView` نفسِه:
 * العمودُ JSON واحدٌ وكتابةُ `order` وحدَه تمحو أخوتَه.
 *
 * ⚠️ **و`revalidatePath("/")` تلزم** — الترتيبُ يقرؤه الخادمُ عند
 * الرسم، والورقةُ تنادي `router.refresh()` بعده فيصل الترتيبُ الجديد.
 */
export async function saveHomeSectionOrder(order: string[]) {
  const { supabase, user } = await requireUser("profile", 30, 60_000);

  const { data } = await supabase
    .from("profiles")
    .select("home_prefs, plan, plus_until")
    .eq("id", user.id)
    .maybeSingle();

  /* 🔴 🆕 **وترتيبُ الأقسام من البلس** (D-791) — **والحكمُ من الصفِّ
     المقروء أصلاً فلا استعلامَ ثانٍ.** **والصمتُ لا خطأ**: الواجهةُ
     تحرس قبله، **ومن بلغ هنا بنداءٍ مباشرٍ لا يستحقّ رسالةً تشرح له
     كيف يعيد المحاولة.** */
  if (!hasPerks(data)) return;

  /* D-1489 — الفعّالُ لخطّته ثمّ علامةُ «رتّبه بيده» (`markHomeCustom`) */
  const prefs = sanitizeHomePrefs(data?.home_prefs, true);
  /* **التنقيةُ بمرشِّح القراءة نفسِه**: أقسامٌ معروفةٌ بلا تكرار —
     وقيمةٌ عبرت الشبكةَ لا تُصدَّق (عُرفُ `updateProfile`) */
  const next = markHomeCustom(sanitizeHomePrefs({ ...prefs, order }), true);

  const { error } = await supabase
    .from("profiles")
    .upsert({ id: user.id, home_prefs: next }, { onConflict: "id" });
  if (error) fail(error);

  revalidatePath("/");
}

/**
 * 🆕 **أولويّةُ المشاهدة داخل صفَّي الرئيسية** (D-605، طلبُ أحمد:
 * «أرتّب الأفلام نفسها نفس الي عامله في البروفايل») — كاتبُ
 * `continueOrder`/`towatchOrder` في `home_prefs` القائم بلا هجرة،
 * **بوصفة `saveHomeSectionOrder` حرفاً**: قراءةٌ فدمجٌ فتنقيةٌ بمرشِّح
 * القراءة نفسِه (بابان لحقلٍ واحدٍ لا حقلان — D-462).
 */
export async function saveHomeQueueOrder(
  /* 🆕 **ورابعُها بطاقةُ «للمشاهدة» نفسُها** (D-719) — انظر حجّةَ
     المفتاح الرابع في `homePrefs.towatchListOrder`. */
  row: "continue" | "towatch" | "lists" | "towatchlist",
  keys: string[],
) {
  const field =
    row === "continue"
      ? "continueOrder"
      : row === "lists"
        ? "listsOrder"
        : row === "towatchlist"
          ? "towatchListOrder"
          : "towatchOrder";
  const { supabase, user } = await requireUser("profile", 30, 60_000);

  const { data } = await supabase
    .from("profiles")
    .select("home_prefs")
    .eq("id", user.id)
    .maybeSingle();

  const prefs = sanitizeHomePrefs(data?.home_prefs);
  const next = sanitizeHomePrefs({ ...prefs, [field]: keys });

  const { error } = await supabase
    .from("profiles")
    .upsert({ id: user.id, home_prefs: next }, { onConflict: "id" });
  if (error) fail(error);

  /* 🆕 **وبطاقةُ «للمشاهدة» تُرسم في ثلاثة أبواب** (D-719): الرئيسيةُ
     والمكتبةُ وصفحةُ القوائم — **وترتيبٌ يُحفظ ولا يظهر إلّا في واحدٍ
     منها يُقرأ عطلاً.** */
  revalidatePath("/");
  if (row === "towatchlist") {
    revalidatePath("/library");
    revalidatePath("/lists");
  }
}

/**
 * 🆕 **تسجيلُ حدثِ منصّةٍ — بلا هويّة** (D-608): أربعةُ أسماءٍ يحرسها
 * جسمُ الدالّة في القاعدة، **ولا `requireUser`**: الزائرُ يضغط البطاقةَ
 * أيضاً، والصفُّ لا يحمل من يكون. **والفشلُ صمتٌ** — تتبّعٌ لا يُفشل
 * ضغطةَ مستخدمٍ ولا يؤخّرها.
 */
export async function logProviderEvent(input: {
  event: string;
  tmdbId: number;
  mediaType: "tv" | "movie";
  providerId: number;
  country: string;
}) {
  try {
    // عميلُ الخدمة (D-898): الحدثُ بلا هويّةٍ أصلاً، وبابُه الخادمُ لا المفتاحُ العامّ
    const supabase = await createServiceClient();
    await supabase.rpc("log_provider_event", {
      p_event: String(input.event).slice(0, 40),
      p_tmdb: intId(input.tmdbId),
      p_media: input.mediaType === "movie" ? "movie" : "tv",
      p_provider: intId(input.providerId),
      p_country: String(input.country ?? "SA").slice(0, 2),
    });
  } catch {
    // تحسينُ قياسٍ لا شرط
  }
}

/**
 * 🆕 **كاتبُ روابط المنصّات — للإدارة وحدها** (D-608): الحارسُ الحقيقيُّ
 * `am_admin()` في جسم دالّة القاعدة (D-011)، **والتحقّقُ هنا للرسالة
 * المقروءة**: https حصراً ونطاقٌ من قائمة المنصّة الموثوقة — **رابطٌ
 * بنطاقٍ مزيّفٍ يُرفض قبل أن يبلغ القاعدة.**
 */
export async function adminSetProviderLink(input: {
  tmdbId: number;
  mediaType: "tv" | "movie";
  providerId: number;
  providerName: string;
  country: string;
  url: string;
  status: "verified" | "pending" | "disabled";
}) {
  const { isTrustedProviderUrl } = await import("@/core/providerLinks");
  const url = String(input.url ?? "").trim();
  if (!isTrustedProviderUrl(input.providerName, url)) {
    throw new Error("الرابط مرفوض: https على نطاق المنصّة الموثوق فقط");
  }
  const { supabase } = await requireUser("profile", 30, 60_000);
  const { error } = await supabase.rpc("admin_set_provider_link", {
    p_tmdb: intId(input.tmdbId),
    p_media: input.mediaType === "movie" ? "movie" : "tv",
    p_provider: intId(input.providerId),
    p_country: String(input.country ?? "SA").toUpperCase().slice(0, 2),
    p_url: url,
    p_status: input.status,
  });
  if (error) fail(error);
  revalidatePath("/admin/links");
}

/** مزامنة كوكي الثيم لمن اختار ثيمه قبل اعتماد الكوكي — تُستدعى مرة من العميل */
export async function syncThemeCookie(value: string) {
  const theme = isThemeId(value) ? normalizeThemeId(value) : DEFAULT_THEME.id;
  const store = await cookies();
  store.set("theme", theme, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
    secure: true,
  });
}


/**
 * حجم الخطّ — تفضيلان مستقلّان: واجهة النظام ومحتوى المستخدم.
 *
 * على نمط الثيم حرفاً: الكوكي للرسمة الأولى (يقرؤه layout قبل أول
 * بكسل)، والعمودان في `profiles` (هجرة 121) ليتبع الاختيارُ الحسابَ بين
 * الأجهزة. الزائر غير المسجَّل يكتفي بالكوكي — وهذا معنى «محلياً للزائر».
 *
 * الكتابة في القاعدة هنا وحدها (قاعدة D-462: حقلٌ واحد لا يملك كاتبَين
 * — `updateProfile` لا يعرف هذين العمودين عمداً)، وفشلُها لا يُسقط
 * الفعل: الكوكي كُتب والواجهة استجابت، والمزامنة بين الأجهزة رفاهية
 * تعود مع أول حفظٍ ناجح.
 */
export async function setFontPrefs(ui: string, content: string) {
  const fontUi = sanitizeFontSize(ui);
  const fontContent = sanitizeFontSize(content);
  const store = await cookies();
  const opts = { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" as const, secure: true };
  store.set(FONT_UI_COOKIE, fontUi, opts);
  store.set(FONT_CONTENT_COOKIE, fontContent, opts);

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) {
      await supabase
        .from("profiles")
        .update({ font_ui: fontUi, font_content: fontContent })
        .eq("id", user.id);
    }
  } catch {
    /* عمودٌ لم يُهاجَر بعد أو انقطاع — الكوكي يكفي لهذا الجهاز */
  }
}

/**
 * حالة الواجهة التعليمية — التلميحات المقروءة وتقدّم الجولة.
 *
 * ⚖️ بطلب أحمد (١٩ أغسطس): تُحفظ في الحساب (`profiles.ui_state`، هجرة
 * 121) لتتبع صاحبها بين أجهزته — وlocalStorage يبقى ذاكرةَ الجهاز
 * وذاكرةَ الزائر. الكاتب الوحيد للعمود هذا الفعل (قاعدة D-462: حقلٌ
 * واحدٌ لا يملك كاتبَين).
 *
 * قراءةٌ ثم دمجٌ ثم كتابة لا استبدال أعمى: جهازان متزامنان يكتبان
 * تلميحاتٍ مختلفة يجب ألّا يمحو أحدُهما قراءة الآخر — الاتحاد يضمن
 * «مقروءٌ في أي مكان مقروءٌ في كل مكان». والفشل صامتٌ عمداً: قبل
 * تشغيل الهجرة يعمل كلُّ شيء بـlocalStorage وحده، وسطرٌ إرشاديٌّ لا
 * يستحق شاشةَ خطأ.
 */
export async function updateUiState(patch: {
  /** تلميحات تُضاف إلى المقروء (اتحاد) */
  addHints?: string[];
  /** إفراغ قائمة المقروء — زرّ «إعادة عرض التلميحات» وحده */
  resetHints?: boolean;
  /** حالة الجولة الجديدة — تستبدل المخزنة (التقدم الخطي شأن الجهاز الفعال) */
  tour?: TourState;
  /**
   * 🆕 **الفلاترُ المحفوظة** (D-816) — **تستبدل المخزَّنة كاملةً لا
   * تتّحد معها**: **الحذفُ فعلٌ مقصود**، **واتحادٌ يجعل ما حُذف يعود.**
   * **والعميلُ يبني القائمةَ الجديدةَ بدوالِّ `savedFilters` ثمّ يرسلها.**
   * ⚠️ **والتطهيرُ هنا لا هناك**: **العميلُ يُقترح والخادمُ يقرّر.**
   */
  filters?: SavedFilter[];
  /**
   * 🆕 **قوالبُ التخصيص** (D-822) — **نفسُ عقد `filters` حرفاً**:
   * تستبدل المخزَّنةَ كاملةً (الحذفُ فعلٌ مقصود)، **والتطهيرُ هنا لا
   * عند المستدعي**، **والبلسُ شرطُ الكتابة.**
   */
  tpl?: PrefTemplate[];
  /** 🆕 **خلفيّةُ المحادثات** (D-1382) — تستبدل المخزَّنة؛ تُطهَّر هنا، **وخلفيّةُ العمل شرطُها البلس** */
  chatBg?: ChatBg;
  /** 🆕 **ودجت لوبز** (W40 · W41) — يستبدل المخزَّن؛ يُطهَّر هنا، **وكتابتُه شرطُها البلس** */
  widget?: unknown;
  /** 🆕 T530 — عملٌ يُضاف إلى «تخطَّ» في «بانتظار تقييمك» (اتحادٌ بسقف، `addRateSkip`) — أو دفعةٌ منها (A-109) */
  addRateSkip?: string | string[];
  /** 🆕 T530 — إخفاءُ بطاقة «بانتظار تقييمك» في الرئيسيّة حتى هذا التاريخ */
  rateCard?: string;
  /** 🆕 T839 — توقّفٌ أجاب عنه صاحبُه بـ«لسا بكمّله» (اتحادٌ بسقف، `addStopAsk`) — لا يُسأل عنه ثانيةً في أيِّ جهاز */
  addStopAsk?: string;
  /** 🆕 T606 — ما يظهر في «أسبوعك» حين يفرغ — يستبدل المخزَّن بعد تطهيره */
  week?: unknown;
  /** 🆕 T724 — تبويباتُ الصفحات وصفوفُها: الحاضرُ من المفاتيح يستبدل نظيرَه والغائبُ يبقى (كاتباها `setTabPrefs` · `setHiddenRails` وحدهما) */
  views?: Partial<PageViews>;
  /** 🆕 T763 — مفتاحا أدوات المجتمع: الحاضرُ يستبدل نظيرَه والغائبُ يبقى (كاتباها `setTranslateEnabled` · `setFeedRatings`) */
  comm?: Partial<CommPrefs>;
}): Promise<{ ok: boolean; needsPlus?: true }> {
  try {
    const { supabase, user } = await requireUser("uistate", 30, 60_000);
    /* 🔑 **والخطّةُ تُقرأ مع الحالة لا بنداءٍ ثانٍ** — `viewerIsPlus()`
       استعلامٌ كاملٌ على `profiles`، **وهذا الصفُّ مقروءٌ أصلاً** (D-515). */
    const { data, error: readError } = await supabase
      .from("profiles")
      .select("ui_state, plan, plus_until")
      .eq("id", user.id)
      .maybeSingle();
    /* 🔴 T839 (مراجعةٌ مستقلّة) — **قراءةٌ فشلت لا يُكتب فوقها**: الكتابةُ تستبدل العمودَ كلَّه بـ«المقروء + التغيير»، وقراءةٌ عثرت
       (انقطاعٌ عابر) كانت تُقرأ «لا شيء مخزَّن» فيُكتب عمودٌ شبهُ فارغ — تضيع التلميحاتُ والجولةُ والفلاترُ المحفوظةُ والودجت بنداءٍ
       واحد. الفشلُ يعود `ok:false` والمخزَّنُ كما هو */
    if (readError) return { ok: false };

    /* 🔴 **حارسُ البلس هنا لا في الرقاقة** (درسُ D-819 بحرفه): **حارسُ
       العميل زينةٌ — الفعلُ يُنادى بلا سطحِه.** **وD-816 شُحنت بحارسٍ
       في `SavedFiltersRow` وحدَه، وهذا سدُّ ثغرتها.**
       ⚠️ **والفرعُ وحدَه محروس**: **التلميحاتُ والجولةُ مجّانيّتان
       لكلِّ أحد** — **ومن قفلَ `updateUiState` كلَّها أطفأ إرشادَ
       التطبيق عن غير المشترك.** */
    if ((patch.filters !== undefined || patch.tpl !== undefined) && !hasPerks(data)) {
      return { ok: false, needsPlus: true };
    }
    /* 🆕 D-1382 — **وخلفيّةُ العمل وحدَها محروسة**: Loopz والسوداء لكلِّ أحد */
    const chatBg = patch.chatBg !== undefined ? sanitizeChatBg(patch.chatBg) : undefined;
    if (chatBg && chatBgNeedsPlus(chatBg) && !hasPerks(data)) {
      return { ok: false, needsPlus: true };
    }

    /* 🆕 W41 — **التخصيصُ للمشترك**: والحارسُ هنا لا في الشاشة (درسُ D-819). ومن انتهى اشتراكُه يبقى إعدادُه كما هو */
    if (patch.widget !== undefined && !hasPerks(data)) return { ok: false, needsPlus: true };

    const current = sanitizeUiState(data?.ui_state);
    const next: UiState = {
      hints: patch.resetHints
        ? []
        : patch.addHints
          ? mergeHints(current.hints, sanitizeUiState({ hints: patch.addHints }).hints)
          : current.hints,
      /* D-1318 — **إصدارٌ أقدمُ لا يكتب فوق أحدث** (`tourWrite`): حزمةٌ عتيقةٌ على جهازٍ آخر لا تمحو
         عرضَ الجولة الجديدة ولا تقدّمَها */
      tour: patch.tour !== undefined ? tourWrite(current.tour, sanitizeTourState(patch.tour)) : current.tour,
      filters:
        patch.filters !== undefined ? sanitizeSavedFilters(patch.filters) : current.filters,
      tpl: patch.tpl !== undefined ? sanitizePrefTemplates(patch.tpl) : current.tpl,
      chatBg: chatBg ?? current.chatBg,
      widget: patch.widget !== undefined ? sanitizeStoredWidget(patch.widget) : current.widget,
      /* 🆕 T530 — التخطّي اتحادٌ (جهازان يتخطّيان معاً لا يمحو أحدُهما الآخر)، والإخفاءُ يستبدل */
      rateSkip: patch.addRateSkip !== undefined ? addRateSkip(current.rateSkip, patch.addRateSkip) : current.rateSkip,
      rateCard: patch.rateCard !== undefined ? sanitizeRateCard(patch.rateCard) : current.rateCard,
      /* 🆕 T839 — اتحادٌ فوق المخزَّن كالتخطّي: جوابٌ من جهازٍ لا يمحو جوابَ آخر سبقه. ⚠️ القراءةُ ثمّ الكتابةُ ليستا ذرّيّتَين: كتابتان في
         اللحظة نفسِها تُضيع إحداهما (فيُسأل عنها ثانيةً لا أكثر) — والعميلُ يقفل الأزرارَ حتى يعود الردّ فلا يرسل اثنتين */
      stopAsk: typeof patch.addStopAsk === "string" ? addStopAsk(current.stopAsk, patch.addStopAsk) : current.stopAsk,
      week: patch.week !== undefined ? sanitizeWeekSuggest(patch.week) : current.week,
      views: patch.views !== undefined ? sanitizePageViews({ ...current.views, ...patch.views }) : current.views,
      comm: patch.comm !== undefined ? sanitizeCommPrefs({ ...current.comm, ...patch.comm }) : current.comm,
    };
    /* …وكتابةٌ فشلت لا تُعلَن نجاحاً: العميلُ يعيد ما أخفاه متفائلاً (سؤالُ «كمّلت …؟»، بطاقةُ «بانتظار تقييمك») */
    const { error: writeError } = await supabase.from("profiles").update({ ui_state: next }).eq("id", user.id);
    return { ok: !writeError };
  } catch {
    /* زائرٌ، أو عمودٌ لم يُهاجَر، أو انقطاع — localStorage يكفي للجهاز */
    return { ok: false };
  }
}

/**
 * 🆕 **صفوفُ اكتشف الظاهرة** (D-826).
 *
 * **حكمُ أحمد**: «يقدر يخفي أيَّ عنوانٍ من هذي العناوين، **وتكون في
 * فيو**».
 *
 * 🔑 **وكوكيٌّ لا عمود** — **نفسُ عقدِ `setTabPrefs` حرفاً** (D-179):
 * **الصفحةُ تُرسم على الخادم قبل أن تُعرف الجلسة.**
 *
 * 🔒 **وبلس** — **والحارسُ هنا لا في الورقة** (D-819/D-821):
 * **حارسُ العميل زينةٌ حين يُنادى الفعلُ بلا سطحِه.**
 * ⚠️ **والإظهارُ ليس محروساً كالإخفاء**: **قائمةٌ فارغةٌ = كلُّ شيءٍ
 * ظاهر** — **ومن انقطع اشتراكُه لا يُحبس في صفحةٍ أطفأ نصفَها ولا
 * يملك إعادتَه** (نفسُ حكم `setThemeAccent`).
 */
export async function setHiddenRails(
  keys: string[],
): Promise<{ ok: boolean; needsPlus?: true }> {
  const clean = serializeHiddenRails(Array.isArray(keys) ? keys : []);
  /* 🆕 T724 — **الحارسُ على الإخفاء الجديد لا على القائمة** (مراجعةُ الوكيل): من انتهى اشتراكُه وبقيت له صفوفٌ مطفأة كان
     يُردّ إلى بلس حين يُعيد صفّاً واحداً — والإظهارُ لا يُباع. فما زاد على المخفيّ الحاليّ وحدَه يطلب بلس */
  if (clean) {
    const before = await getHiddenRails();
    const adds = [...parseHiddenRails(clean)].some((k) => !before.has(k));
    if (adds && !(await viewerHasPerks())) return { ok: false, needsPlus: true };
  }

  const store = await cookies();
  store.set(RAILS_COOKIE, clean, {
    path: "/",
    maxAge: clean ? 60 * 60 * 24 * 365 : 0,
    sameSite: "lax",
  });
  /* 🆕 T724 — وفي الحساب: التطبيقُ لا يحمل كوكياً (D-1409)، فالحسابُ ما يقرؤه له الخادم (`getHiddenRails`) */
  await updateUiState({ views: { rails: clean } });
  return { ok: true };
}

/* 🗑️ **و`setThemeAccent` و`syncAccentCookie` سقطتا** (D-848): **لونُ
   التمييز الشخصيُّ حُذف بالكامل بحكم أحمد** — **والعمودُ `theme_accent`
   يبقى في `profiles` بلا كاتبٍ ولا قارئ**، **يُسقَط في هجرةٍ بعد أن
   يستقرّ هذا** (D-214/D-538: العمودُ بعد قرّائه لا معهم). */

/**
 * تبديل بلد المشاهدة.
 *
 * كوكي فقط، بلا عمودٍ في قاعدة البيانات: هذا تفضيل عرضٍ كالثيم واللغة
 * (D-014)، يقرؤه الخادم قبل أوّل رسمة، ولا يستحقّ هجرةً ولا صفّاً.
 */
/**
 * 🆕 **طريقةُ عرض أسماء الأعمال** (D-544) — **كوكيٌّ واحدٌ بلا زرِّ حفظ**،
 * نفسُ شكلِ `setWatchRegion` حرفاً (D-014).
 *
 * ⚠️ **ولا يُصدَّق ما يصل**: القيمةُ تمرّ بـ`parseTitleMode` نفسِها التي
 * يمرّ بها الكوكيُّ المقروء — **فالمجهولُ يسقط إلى الافتراض.**
 * ⚖️ 🆕 **وقيدُ اللغة سقط من الطرفين معاً** (D-593 — الصوتيّةُ صارت
 * للواجهتين بحكم أحمد، نقضاً لسطرِ مواصفة D-544).
 */
export async function setTitleMode(value: string) {
  const mode = parseTitleMode(value);
  const store = await cookies();
  store.set(TITLE_MODE_COOKIE, mode, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });

  /* 🆕 D-1269 — **والحسابُ يحفظه أيضاً** (طلبُ أحمد: «إذا دخل بحسابه في أيّ مكان يلقاه نفس ما هو
     حاطّه»). الكوكي يبقى ما يقرؤه الخادمُ في كلِّ طلب — عمودٌ يُقرأ هناك رحلةُ قاعدةٍ على كلِّ مسارٍ
     يحمل اسمَ عمل — والحسابُ هو المرجع الذي يُنزَّل إلى كلِّ جهازٍ يدخله صاحبُه (`TitleModeSync`).
     ⚠️ **وسقوطُ الكتابة لا يُسقط الاختيار**: الجهازُ اختار واختيارُه نافذٌ عليه، والسطرُ في السجلّ
     يقول إنّ الحسابَ لم يلحق — لا فشلٌ صامت ولا زرٌّ يُرفض. والزائرُ بلا حسابٍ لا يمرّ من هنا. */
  try {
    const supabase = await createClient();
    const { data: auth } = await supabase.auth.getUser();
    if (!auth?.user) return;
    const { error } = await supabase
      .from("profiles")
      .upsert({ id: auth.user.id, title_mode: mode }, { onConflict: "id" });
    if (error) console.error("[title-mode] account write failed:", error.message);
  } catch (e) {
    console.error("[title-mode] account write failed:", e instanceof Error ? e.message : e);
  }
}

/**
 * 🆕 D-1623 — **«إخفاء الفلر»/«المسار الذهبي» في الحساب** (أحمد ٢ نوفمبر — «٤أ»): كان على الجهاز وحده، فالرئيسيّةُ والمكتبةُ
 * والودجت تعدّ الفلرَ وصفحةُ العمل تخفيه. الآن يُكتب هنا من الويب والتطبيق، والخادمُ يعدّ به في كلِّ مكان (`lib/skipProgress`).
 * والجهازُ يبقى نسختَه السريعة. ⚠️ وسقوطُ الكتابة لا يُسقط الاختيار على هذا الجهاز — السطرُ في السجلّ يقول إنّ الحسابَ لم يلحق.
 */
export async function setSkipMode(value: string): Promise<{ mode: SkipMode }> {
  const mode = parseSkipMode(value);
  try {
    const supabase = await createClient();
    const { data: auth } = await supabase.auth.getUser();
    if (!auth?.user) return { mode };
    const { error } = await supabase.from("profiles").upsert({ id: auth.user.id, skip_mode: mode }, { onConflict: "id" });
    if (error) console.error("[skip-mode] account write failed:", error.message);
    else {
      revalidatePath("/");
      revalidatePath("/library");
    }
  } catch (e) {
    console.error("[skip-mode] account write failed:", e instanceof Error ? e.message : e);
  }
  return { mode };
}

/**
 * 🆕 D-1269 — **اختيارُ الحساب ينزل إلى كوكي هذا الجهاز** — توأمُ `syncThemeCookie` حرفاً، يُنادى من
 * `TitleModeSync` حين يخالف كوكيُّ الجهاز ما في الحساب (جهازٌ جديد، أو تغييرٌ جرى على جهازٍ آخر).
 * ⚠️ **ولا يكتب في الحساب**: القيمةُ جاءت منه، وكتابتُها إليه دورةٌ بلا معنى. والمجهولُ لا يُكتب.
 */
export async function syncTitleModeCookie(value: string) {
  const mode = accountTitleMode(value);
  if (!mode) return;
  const store = await cookies();
  store.set(TITLE_MODE_COOKIE, mode, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });
}

/**
 * 🆕 **حفظُ تفضيلات المحتوى** (D-545) — **صفُّ الملفّ للمسجَّل، والكوكي
 * للزائر.**
 *
 * ⚠️ **والتنقيةُ قبل الكتابة لا بعدها** (ثلاثيّةُ D-177): `sanitize`
 * تُسقط ما ليس في السجلّات، وتزيل التكرار، **وتحسم التعارض بأن يغلب
 * المفضَّل** — **ولولاها لرفض قيدُ الهجرة ١٢٦ الصفَّ كلَّه** فيصير
 * الحفظُ خطأً صامتاً بدل تصحيحٍ صامت.
 *
 * ⚠️ **ولا `revalidatePath`**: التوصياتُ تُقرأ على الخادم في كلِّ فتحةِ
 * صفحة، **و`router.refresh()` من الواجهة تكفي** — **وإبطالُ مسارٍ عامٍّ
 * لأجل تفضيلٍ شخصيّ يُسقط تخبئةَ غيره** (وهو نصُّ «امنع تسرّب كاش
 * توصيات مستخدم إلى مستخدم آخر» من الجهة الأخرى).
 */
export async function setContentPrefs(raw: {
  genres?: unknown;
  unwantedGenres?: unknown;
  languages?: unknown;
  excludedLanguages?: unknown;
  /** 🆕 T928 — بلدُ الإنتاج (الهجرة ٣٢٨) */
  countries?: unknown;
  excludedCountries?: unknown;
}) {
  const clean = sanitizeContentPrefs(raw ?? {});
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();

  if (!auth?.user) {
    /* **الزائرُ يختار أيضاً** — كوكيٌّ سنةً كبقيّة التفضيلات (D-014) */
    const store = await cookies();
    store.set(CONTENT_PREFS_COOKIE, serializeContentPrefs(clean), {
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
      sameSite: "lax",
    });
    return;
  }

  const { error } = await supabase
    .from("profiles")
    .update({
      favorite_genres: clean.genres,
      unwanted_genres: clean.unwantedGenres,
      preferred_languages: clean.languages,
      excluded_languages: clean.excludedLanguages,
      preferred_countries: clean.countries,
      excluded_countries: clean.excludedCountries,
    })
    .eq("id", auth.user.id);
  if (error) throw new Error(error.message);

  /* **وكوكيُّ الزائر يُمحى بعد أن يصير للحساب صفّ** — **وإلّا عاد
     يُدمج في كلِّ دخول** فيُحيي خياراً حذفه صاحبُه من حسابه. */
  const store = await cookies();
  if (store.get(CONTENT_PREFS_COOKIE)) {
    store.set(CONTENT_PREFS_COOKIE, "", { path: "/", maxAge: 0 });
  }
}

/**
 * 🆕 **دمجُ تفضيلات الزائر في الحساب عند أوّل دخول** (D-545، شرطُ
 * المواصفة: «ادعم الزائر غير المسجّل محليّاً، ثمّ ادمج تفضيلاته مع
 * الحساب بعد تسجيل الدخول دون فقدها»).
 *
 * **تُنادى من مسار OAuth بعد تبديل الرمز بجلسة** — **قبل أن يرى
 * المستخدمُ أوّلَ صفحة**، فلا يلمح توصياتٍ بلا تفضيلاته ثمّ تتبدّل.
 *
 * ⚠️ **وسقوطُها لا يُسقط الدخول**: من دخل دخل، **وتفضيلاتُ الزائر
 * أهونُ من جلسةٍ تُرفض** — والكوكي يبقى فتُدمج في المحاولة التالية.
 */
export async function absorbGuestContentPrefs(): Promise<void> {
  try {
    const store = await cookies();
    const raw = store.get(CONTENT_PREFS_COOKIE)?.value;
    if (!raw) return;
    const guest = parseContentPrefs(raw);
    if (!hasAnyPrefs(guest)) {
      store.set(CONTENT_PREFS_COOKIE, "", { path: "/", maxAge: 0 });
      return;
    }

    const supabase = await createClient();
    const { data: auth } = await supabase.auth.getUser();
    if (!auth?.user) return;

    const { data: row } = await supabase
      .from("profiles")
      .select("favorite_genres, unwanted_genres, preferred_languages, excluded_languages, preferred_countries, excluded_countries")
      .eq("id", auth.user.id)
      .maybeSingle();

    const account = sanitizeContentPrefs({
      genres: row?.favorite_genres ?? [],
      unwantedGenres: row?.unwanted_genres ?? [],
      languages: row?.preferred_languages ?? [],
      excludedLanguages: row?.excluded_languages ?? [],
      countries: row?.preferred_countries ?? [],
      excludedCountries: row?.excluded_countries ?? [],
    });
    const merged = mergeContentPrefs(account, guest);

    await supabase
      .from("profiles")
      .update({
        favorite_genres: merged.genres,
        unwanted_genres: merged.unwantedGenres,
        preferred_languages: merged.languages,
        excluded_languages: merged.excludedLanguages,
        preferred_countries: merged.countries,
        excluded_countries: merged.excludedCountries,
      })
      .eq("id", auth.user.id);

    store.set(CONTENT_PREFS_COOKIE, "", { path: "/", maxAge: 0 });
  } catch {
    /* الكوكي باقٍ — تُعاد المحاولةُ في الدخول التالي */
  }
}

export async function setWatchRegion(value: string) {
  const region = normalizeRegion(value);
  const store = await cookies();
  store.set(REGION_COOKIE, region, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });
}

/**
 * تفضيلاتُ تبويبات سطحٍ واحد — **الترتيب والإظهار في كتابةٍ واحدة**
 * (طلب أحمد ١١ أغسطس: «حطّ إمكانية أغيّر موقع التيوب… حتى في الديسكفري
 * والمكتبة حطّ خيار الإخفاء»).
 *
 * **كوكي لا عمود** — نفس حجّة `setWatchRegion` حرفاً بحرف (D-014): تفضيلُ
 * عرضٍ يقرؤه الخادم قبل أوّل رسمة، ولا يستحقّ هجرةً ولا صفّاً.
 *
 * *(حلّت محلّ `setHiddenCommunityTabs` من D-177 وحُذفت معها. وكوكيُّ
 * الإخفاء القديم `loopz_ctabs_hidden` **ما زال يُقرأ** مرّةً كترقيةٍ صامتة
 * في `parseTabPrefs` — يُقرأ ولا يُكتب، فمن أخفى تبويباً أمسِ لا يخسره.)*
 *
 * **ولا يُصدَّق ما يصل:** المصفوفة تمرّ بـ`parseTabPrefs` نفسِها التي
 * يمرّ بها الكوكي المقروء — فالمجهولُ يسقط، والناقصُ يُلحَق بحالته
 * الافتراضية، **والأخيرُ الظاهر لا يُخفى** مهما أرسل العميل.
 */
/**
 * ⚖️ **نُقض في T540** (أحمد ٢٤ نوفمبر «٢ ب»: الترتيبُ والإخفاءُ للجميع) — وما يلي تاريخُ D-819 كما كان:
 * 🔒 **وترتيبُ التبويبات وإظهارُها صارا بلس** (D-819، حكمُ أحمد:
 * «الفيو في كلّ التولز خلّها للبلس فقط»).
 *
 * 🔑 **والحارسُ هنا لا في الأوراق الأربع**: **هذا الفعلُ هو الكاتبُ
 * الوحيدُ للتفضيل** (D-462: حقلٌ واحدٌ لا يملك كاتبَين) — **وأربعُ
 * أوراقٍ تحرس ثلاثاً وتنسى واحدة.**
 *
 * 🔴 **والبديلُ المرفوض كان معاملَ `plus` يُمرَّر عبر ستّة مكوّنات**:
 * **حارسٌ في العميل زينةٌ لا قفل** (الفعلُ يُنادى بدونه)، **وكان يكلّف
 * قراءةَ ملفٍّ حاجبةً في كلِّ فتحةِ «اكتشف» و«مكتبتي»** — **ثمنٌ يدفعه
 * كلُّ زائرٍ لأجل لوحٍ لا يفتحه واحدٌ من مئة** (D-515).
 * **والجوابُ يعود من الفعل نفسِه، فتفتح الواجهةُ البوّابةَ عن حقيقةٍ لا
 * عن تخمين.**
 *
 * ⚠️ **والمناداةُ القائمةُ لا تُكسر**: **قيمةٌ راجعةٌ تُضاف ولا تُطلب**
 * — ومن كان يتجاهلها يبقى يتجاهلها (D-028).
 */
export async function setTabPrefs(
  surface: string,
  prefs: TabPref[],
): Promise<{ ok: boolean; needsPlus?: true }> {
  if (!isTabSurface(surface)) return { ok: false };
  /* 🆕 T540 — **ترتيبُ التبويبات وإخفاؤها صار للجميع** (أحمد ٢٤ نوفمبر «٢ ب»): سقط حارسُ بلس، و`needsPlus` يبقى في
     الشكل فقط لأنّ الويبَ والتطبيقَ يقرآنه — لا يعود من هنا بعد اليوم. */
  const clean = parseTabPrefs(surface, serializeTabPrefs(prefs));
  const store = await cookies();
  store.set(surfaceCookie(surface), serializeTabPrefs(clean), {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });
  /* 🆕 T724 — وفي الحساب (`ui_state.views`): التطبيقُ بلا كوكيز (D-1409)، والحسابُ يتبع صاحبَه بين أجهزته */
  await updateUiState({ views: { [surface]: serializeTabPrefs(clean) } as Partial<PageViews> });
  return { ok: true };
}

/**
 * 🆕 **صفوفُك الخاصة في اكتشف** (D-337) — كوكيزٌ كنمط `setTabPrefs`
 * حرفاً: التعقيمُ بإعادة التحليل ضدّ القاموسَين، **فلا يُخزَّن إلا ما
 * يُعرف** (slug غريبٌ يسقط صامتاً لا يفرغ الصفحة).
 */
/**
 * 🆕 **صوتُ الترايلر** (D-726) — **كوكيزٌ كنمط `setTabPrefs` حرفاً**:
 * قيمتان لا غير، **والمجهولُ يسقط إلى الصمت** لا إلى الصوت.
 * ⚠️ **ولا `revalidatePath`**: التفضيلُ يُقرأ عند الرسم القادم،
 * **وإعادةُ تصيير Discover لأجل مفتاحِ صوتٍ ثمنٌ بلا مقابل** (D-510).
 */
/* 🔴 **وفعلُ صوتِ الترايلر حُذف** (D-747): **كلُّ فعلٍ خادميٍّ يُعيد
   رسمَ الصفحة** — **فكتابةُ كوكيٍّ لا يقرؤه إلّا أوّلُ رسمٍ كانت تكلّف
   رحلةً ورسماً كاملاً.** **صار يُكتب من المتصفّح**
   (`trailerPrefs.writeTrailerSound`). ⚠️ **ولم يُترك ميّتاً**: **فعلٌ
   لا يُنادى يُقرأ باباً قائماً فيُبنى عليه.** */

/* 🆕 D-1304 — **صفوفُ تبويبٍ بعينه**: يُقرأ الكوكيُّ كلُّه ويُستبدل تبويبٌ واحد. **بلا تبويبٍ ⇒ الثلاثةُ معاً** —
   غلافٌ أقدم (ثنائيُّ 1.12.0 لم يُحدَّث من المتجر) ما زال يرسل قائمةً واحدة، وهذا سلوكُه القديمُ بحرفه. */
export async function setMyRows(raw: string, tab?: string) {
  const { parseMyRows, parseMyRowsByTab, serializeMyRowsByTab, isMyRowsTab, MY_ROWS_TABS, MY_ROWS_COOKIE } = await import("@/core/myRows");
  const store = await cookies();
  const all = parseMyRowsByTab(store.get(MY_ROWS_COOKIE)?.value);
  const rows = parseMyRows(raw);
  for (const k of isMyRowsTab(tab) ? [tab] : MY_ROWS_TABS) all[k] = rows;
  store.set(MY_ROWS_COOKIE, serializeMyRowsByTab(all), {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });
}

/**
 * **«أظهِر من لا أتابعهم» في خطّ النشاط** (D-255، طلبُ أحمد: «نحتاج
 * تضيف خيار إخفاء الأشخاص اللي ما أتابعهم من الأكتيفتي»).
 *
 * **كوكي لا عمود** — نفسُ حكم تفضيلات التبويبات المجاورة له في الورقة
 * نفسِها: **تفضيلُ عرضٍ يخصّ الجهاز، ويُقرأ على الخادم قبل أوّل رسمة**
 * فلا يومض صفٌّ ثم يختفي. ولو صار عموداً لاحتاج نداءَ قاعدةٍ في كل
 * فتحةٍ لسؤالٍ جوابُه في الكوكي.
 *
 * **وافتراضُه السلوكُ القائم** (D-152): الغرباءُ ظاهرون حتى يُطفَأوا —
 * فمن لم يفتح الورقةَ قطُّ لا يتغيّر خطُّه تحته.
 */
export async function setFeedStrangers(show: boolean) {
  const store = await cookies();
  store.set(FEED_STRANGERS_COOKIE, show ? "1" : "0", {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });
}

/** 🆕 T457 — مفتاحُ «التقييمات بلا كتابة» في أدوات المجتمع — كوكي كأخويه */
export async function setFeedRatings(show: boolean, opts?: { account?: boolean }): Promise<{ ok: boolean }> {
  const store = await cookies();
  store.set(FEED_RATINGS_COOKIE, show ? "1" : "0", {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });
  /* 🆕 T763 — وفي الحساب: التطبيقُ لا يحمل كوكياً (D-1409)، فالحسابُ ما يقرؤه له الخادم (`getFeedRatings`).
     `account: false` لمن يكتب المفتاحين معاً بكتابةٍ واحدة (`me/prefs/community`) — كتابتان متوازيتان على `ui_state` تمحو إحداهما الأخرى */
  if (opts?.account === false) return { ok: true };
  return updateUiState({ comm: { ratings: show } });
}

/** 🆕 **ترتيبُ خطّ النشاط** (D-306) — كوكي كأخيه فوقه، بالحجّة نفسِها */
export async function setFeedSort(sort: "smart" | "latest") {
  const store = await cookies();
  store.set(FEED_SORT_COOKIE, sort === "latest" ? "latest" : "smart", {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });
}

/** 🆕 **«النقاشات»: أعمالي المتابَعة فقط** (D-306) */
export async function setTalkFollowedOnly(on: boolean) {
  const store = await cookies();
  store.set(TALK_FOLLOWED_COOKIE, on ? "1" : "0", {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });
}

/** 🆕 D-1201 — **ترتيبُ «النقاشات»** (الأحدث · الأكثر تفاعلاً) — كوكي كأخيه `setFeedSort` */
export async function setTalkSort(sort: "latest" | "active") {
  const store = await cookies();
  store.set(TALK_SORT_COOKIE, sort === "active" ? "active" : "latest", {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });
}

/** 🆕 **الترجمةُ التلقائيّة — تشغيلاً وإيقافاً** (D-309) */
export async function setTranslateEnabled(on: boolean, opts?: { account?: boolean }): Promise<{ ok: boolean }> {
  const store = await cookies();
  store.set(TRANSLATE_COOKIE, on ? "1" : "0", {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });
  /* 🆕 T763 — وفي الحساب (بلاغُ أحمد ٥ ديسمبر «زر الترجمة ما يعمل»): كوكيُّ التطبيق يُرمى (D-1409) فكان المفتاحُ يرتدّ مطفأً */
  if (opts?.account === false) return { ok: true };
  return updateUiState({ comm: { translate: on } });
}

// تبديل لغة الواجهة — تُحفظ في كوكي ليقرأها الخادم وتُخزَّن في الحساب أيضاً
export async function setLocale(value: string) {
  const locale = normalizeLocale(value);

  const store = await cookies();
  store.set(LOCALE_COOKIE, locale, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user && allow(`${user.id}:pref`, 20, 60_000)) {
      await supabase
        .from("profiles")
        .upsert({ id: user.id, locale }, { onConflict: "id" });
    }
  } catch {
    // الكوكي كافٍ لعمل التبديل حتى لو تعذّر الحفظ في الحساب
  }

  revalidatePath("/", "layout");
}

// تفاعل 🔥 على منشور في صفحة الأخبار
/** 🆕 T686 — **قلبُ خبر لوبز للخبر نفسِه** (الهجرة ٢٩١): الصفُّ صفُّ صاحبه (السياسة)، ومفتاحُ الخبر يُتحقَّق منه في القاعدة
    (مفتاحٌ أجنبيّ) — فخبرٌ غيرُ موجودٍ يُرفض ولا يُكتب */
export async function toggleNewsLike(input: { key: string; on: boolean }) {
  const key = String(input.key ?? "").slice(0, 200);
  if (!key) throw new Error("مدخل غير صالح / Invalid input");
  const { supabase, user } = await requireUser();
  if (input.on) {
    const { error } = await supabase.from("news_likes").upsert({ user_id: user.id, news_key: key }, { onConflict: "user_id,news_key", ignoreDuplicates: true }); // لا سياسةَ تحديث: الموجودُ يُترك (مراجعةُ أندرويد)
    /* خبرٌ حُذف أو مفتاحٌ مختلَق: مدخلٌ غيرُ صالحٍ لا عطل (D-1403) */
    if (error?.code === "23503") throw new Error("مدخل غير صالح / Invalid input");
    if (error) fail(error);
  } else {
    const { error } = await supabase.from("news_likes").delete().match({ user_id: user.id, news_key: key });
    if (error) fail(error);
  }
}

export async function toggleReaction(input: {
  tmdbId: number;
  mediaType: MediaType;
  on: boolean;
}) {
  input = { ...input, tmdbId: intId(input.tmdbId), mediaType: asMediaType(input.mediaType) };
  const { supabase, user } = await requireUser();

  if (input.on) {
    const { error } = await supabase.from("post_reactions").upsert(
      {
        user_id: user.id,
        tmdb_id: input.tmdbId,
        media_type: input.mediaType,
        reaction: "fire",
      },
      { onConflict: "user_id,tmdb_id,media_type,reaction" },
    );
    if (error) fail(error);
  } else {
    const { error } = await supabase.from("post_reactions").delete().match({
      user_id: user.id,
      tmdb_id: input.tmdbId,
      media_type: input.mediaType,
      reaction: "fire",
    });
    if (error) fail(error);
  }

  revalidatePath("/news");
}

/**
 * 🆕 **تثبيتُ غرفةِ نقاشٍ لي أنا** (D-301، الهجرة ٩٢).
 *
 * **وتوقيعُه توقيعُ `toggleReaction` حرفاً** — `on` لا `pin`/`unpin`:
 * **فعلٌ واحدٌ باتّجاهين** (D-238)، **وفعلان بأسماء مختلفة يتعلّمهما
 * المستدعي مرّتين.**
 *
 * ⚠️ **و`upsert` لا `insert`**: ضغطتان متتاليتان على شبكةٍ بطيئة تنتجان
 * نداءين — **والثاني كان سيسقط بخطأ مفتاحٍ مكرَّر ويومض للقارئ خطأً لا
 * ذنبَ له فيه** (D-047: التراجعُ يُسحب من مكانه بلا حوار).
 *
 * ⚠️ **ولا `revalidatePath`**: تبويبُ «نقاش» يُرتَّب على الخادم،
 * **والحالةُ تفاؤليّةٌ في البطاقة** — **وتجديدُ الصفحة تحت الإصبع يُقفز
 * البطاقةَ من مكانها بينما يقرؤها صاحبُها** (D-008/D-205).
 * **والترتيبُ الجديد يظهر في الفتحة التالية، وهو ما يعنيه «تثبيت».**
 */
export async function toggleRoomPin(input: {
  tmdbId: number;
  mediaType: MediaType;
  on: boolean;
}) {
  const tmdbId = intId(input.tmdbId);
  const mediaType = asMediaType(input.mediaType);
  const { supabase, user } = await requireUser("pin", 30, 60_000);

  if (input.on) {
    const { error } = await supabase
      .from("title_room_pins")
      .upsert(
        { user_id: user.id, tmdb_id: tmdbId, media_type: mediaType },
        { onConflict: "user_id,tmdb_id,media_type" },
      );
    if (error) fail(error);
  } else {
    const { error } = await supabase
      .from("title_room_pins")
      .delete()
      .match({ user_id: user.id, tmdb_id: tmdbId, media_type: mediaType });
    if (error) fail(error);
  }
}

/**
 * 🆕 **التثبيتُ الإداريّ — للجميع** (D-314، الهجرة ٩٩).
 *
 * **الحارسُ في جسم دالّة القاعدة لا هنا** (D-011/D-193): `rpc` ترفض
 * غيرَ الإدارة بـ`forbidden` مهما قال العميل. **ولا `revalidatePath`**
 * — نفسُ حجّة الدبّوس الشخصيّ: الترتيبُ في الفتحة التالية (D-008).
 */
export async function setGlobalRoomPin(input: {
  tmdbId: number;
  mediaType: MediaType;
  on: boolean;
}) {
  const tmdbId = intId(input.tmdbId);
  const mediaType = asMediaType(input.mediaType);
  const { supabase } = await requireUser("pin", 30, 60_000);
  const { error } = await supabase.rpc("set_global_room_pin", {
    p_tmdb: tmdbId,
    p_media: mediaType,
    p_on: input.on === true,
  });
  if (error) fail(error);
}

/**
 * 🆕 **تثبيتُ قائمةٍ في صفّ «قائمةُ الأسبوع»** (D-349) — فعلٌ إداريّ.
 *
 * **والحارسُ في جسم دالّة القاعدة لا هنا** (D-011/D-193/D-314):
 * `set_featured_list` ترفع `forbidden` لغير `am_admin()`، **فزرٌّ يُخفى
 * في الواجهة ليس حارساً** — وهذا نفسُ عقد `setGlobalRoomPin` حرفاً.
 */
export async function setFeaturedList(input: { listId: string; on: boolean }) {
  const listId = uuid(input.listId);
  const { supabase } = await requireUser("pin", 30, 60_000);
  const { error } = await supabase.rpc("set_featured_list", {
    p_list: listId,
    p_on: input.on === true,
  });
  if (error) fail(error);
  /* الصفُّ يُقرأ في تبويب القوائم — والتثبيتُ يُرى في أوّل فتحةٍ له */
  revalidatePath("/news");
}

/**
 * 🆕 **معرّفاتُ تصنيفِ العملِ من TMDB** (D-648) — تُكتب في صفّ المتابعة.
 *
 * 🔑 **ولماذا هنا لا في وقت الرسم**: صفحةٌ فيها خمسون عملاً كانت
 * ستطلب خمسين تفصيلاً في كلِّ فتحة (وهو ما تمنعه D-580) — **والمتابعةُ
 * تقع مرّةً واحدةً في عمر الصفّ.**
 *
 * ⚠️ **والنداءُ مخبَّأٌ ساعةً** (`revalidate: 3600` في `tmdb()`)، **ومن
 * تابَع من صفحة العمل فتفصيلُه في الكاش أصلاً** — فالكلفةُ صفرٌ غالباً.
 *
 * ⚠️ **والفشلُ `null` لا `[]`**: `null` تعني «لم تُقرأ بعد» فيلتقطها
 * التعبئةُ الخلفيّة لاحقاً، **والفارغةُ تعني «قُرئت فلم يكن له نوع»**
 * فلا تُعاد المحاولةُ إلى الأبد.
 */
async function genreIdsOf(tmdbId: number, mediaType: MediaType): Promise<number[] | null> {
  try {
    /* ⚠️ **ومهلةٌ صريحةٌ ثانيتين ونصف**: `fetch` بلا مهلةٍ يعلّق الفعلَ
       كلَّه — **وزرُّ متابعةٍ يدور لأن TMDB بطيءٌ اليوم عطلٌ في الميزة
       لا في الشبكة.** **والتصنيفُ زينةُ ترتيبٍ لا شرطُ متابعة**، فالصفُّ
       مكتوبٌ قبل هذا السطر أصلاً **وتُكمله التعبئةُ الخلفيّة.** */
    const d = await Promise.race([
      mediaType === "tv" ? getTv(tmdbId) : getMovie(tmdbId),
      new Promise<null>((r) => setTimeout(() => r(null), 2500)),
    ]);
    if (!d) return null;
    return (d.genres ?? []).map((g) => g.id).filter((n) => Number.isInteger(n));
  } catch {
    return null;
  }
}

export async function follow(input: {
  tmdbId: number;
  mediaType: MediaType;
  title: string;
  posterPath: string | null;
}) {
  input = {
    tmdbId: intId(input.tmdbId),
    mediaType: asMediaType(input.mediaType),
    title: String(input.title ?? "").slice(0, 300),
    posterPath: safeImagePath(input.posterPath),
  };
  const { supabase, user } = await requireUser();
  await supabase.from("follows").upsert(
    {
      user_id: user.id,
      tmdb_id: input.tmdbId,
      media_type: input.mediaType,
      title: input.title,
      poster_path: input.posterPath,
    },
    { onConflict: "user_id,tmdb_id,media_type" },
  );

  /* 🆕 **والتصنيفُ يُكتب بعد المتابعة لا معها** (D-648): **المتابعةُ هي
     الفعلُ، والتصنيفُ أثرُه** — **وفشلُ نداءِ TMDB لا يجوز أن يمنع صفّاً
     طلبه المستخدم.**
     ⚠️ **و`is("genres", null)` تعبئةٌ لا استبدال**: من تابَع عملاً ثمّ
     ألغى ثمّ عاد لا يُمسح تصنيفُه المقروءُ من قبل بنداءٍ فشل اليوم. */
  const genres = await genreIdsOf(input.tmdbId, input.mediaType);
  if (genres) {
    await supabase
      .from("follows")
      .update({ genres })
      .match({ user_id: user.id, tmdb_id: input.tmdbId, media_type: input.mediaType })
      .is("genres", null);
  }
  /* 🆕 D-768: دعوةُ المدعوِّ تُحتسب عند عمله الثالث — الدالةُ تخرج
     فوراً لغير المدعوّ (قراءةُ صفٍّ مفهرسٍ واحد)، وفشلُها لا يمسّ
     المتابعةَ نفسَها فلا نقرأ نتيجتها */
  await supabase.rpc("qualify_referral");
  revalidatePath("/");
  revalidatePath("/library");
  revalidatePath(`/${input.mediaType === "tv" ? "show" : "movie"}/${input.tmdbId}`);
}

/**
 * 🆕 **«أضف الكلَّ إلى للمشاهدة» — قائمةٌ كاملةٌ في فعلٍ واحد** (D-495،
 * طلبُ أحمد: «خيار أضف اللستة تو واتش»).
 *
 * 🔑 **والعناصرُ تُقرأ هنا بمعرّف القائمة، لا تُستقبل من العميل**:
 * فعلٌ يقبل مصفوفةَ أعمالٍ من المتصفّح يقبل أيَّ مصفوفة — **والقائمةُ
 * المعلنةُ مقروءةٌ بسياستها، والخاصّةُ لصاحبها**، فالقاعدةُ نفسُها هي
 * التي تقرّر ماذا يُضاف (D-011: الحارسُ في SQL لا في الزرّ).
 *
 * **والكتابةُ صفوفٌ لا حلقة** (D-471): قائمةُ خمسة عشر عملاً كانت
 * ستكون خمسَ عشرةَ رحلة، **وهي `upsert` على مفتاحٍ فريدٍ فالمصفوفةُ
 * تكافئها أثراً** — **والتكرارُ داخل الدفعة يُطوى أوّلاً** لأن Postgres
 * يرفض إصابةَ الصفِّ مرّتين في أمرٍ واحد.
 *
 * ⚠️ **وسقفُ ثلاثمئة**: قائمةُ «أفضل ٢٥٠» موجودةٌ فعلاً، **وفعلٌ بلا
 * سقفٍ يكتب آلافَ الصفوف بضغطةٍ واحدة.**
 *
 * ⚠️ **ولا يمسّ ما شُوهد ولا ما أُوقف**: `upsert` يكتب المتابعةَ وحدَها،
 * **فعملٌ عندك أصلاً يبقى بحالته** ولا يُعاد إلى «لم يبدأ».
 */
export async function followListTitles(listId: string): Promise<number> {
  const id = String(listId ?? "").slice(0, 64);
  const { supabase, user } = await requireUser("list-add-all", 8, 60_000);

  const { data } = await supabase
    .from("user_list_items")
    .select("tmdb_id, media_type, title, poster_path")
    .eq("list_id", id)
    .limit(300);

  const items = (data ?? []) as {
    tmdb_id: number;
    media_type: MediaType;
    title: string | null;
    poster_path: string | null;
  }[];
  if (items.length === 0) return 0;

  const byKey = new Map<string, (typeof items)[number]>();
  for (const it of items) byKey.set(`${it.media_type}-${it.tmdb_id}`, it);

  const rows = [...byKey.values()].map((it) => ({
    user_id: user.id,
    tmdb_id: intId(it.tmdb_id),
    media_type: asMediaType(it.media_type),
    title: String(it.title ?? "").slice(0, 300),
    poster_path: safeImagePath(it.poster_path),
  }));

  await supabase.from("follows").upsert(rows, { onConflict: "user_id,tmdb_id,media_type" });

  /* 🆕 **والقائمةُ نفسُها تدخل** (D-496، طلبُ أحمد: «أضف اللستة تو واتش
     **و تدخل** وتظهر في كونتنيو واتشينج»): **العلامةُ هي الحفظ**، وهي
     ما تقرؤه الرئيسيةُ لترسم بطاقةَ «القائمةُ التي تتابعها».
     **ولا عمودَ جديدٌ ولا هجرة**: الحفظُ قائمٌ منذ D-068، **وما تقوله
     البياناتُ أصلاً لا يُخترع له عمودٌ ثانٍ** (D-217 معكوسةً).
     ⚠️ **ولا يُلغيه شيءٌ هنا**: من ألغى الحفظ بيده أخرج القائمةَ من
     الصفّ — **والزرُّ يُضيف ولا يقرّر بالنيابة مرّتين.** */
  await supabase
    .from("list_saves")
    .upsert({ user_id: user.id, list_id: id }, { onConflict: "user_id,list_id" });

  revalidatePath("/");
  revalidatePath("/library");
  revalidatePath(`/lists/${id}`);
  return rows.length;
}

export async function unfollow(input: { tmdbId: number; mediaType: MediaType }) {
  input = { tmdbId: intId(input.tmdbId), mediaType: asMediaType(input.mediaType) };
  const { supabase, user } = await requireUser();
  await supabase
    .from("follows")
    .delete()
    .match({ user_id: user.id, tmdb_id: input.tmdbId, media_type: input.mediaType });
  revalidatePath("/");
  revalidatePath("/library");
  revalidatePath(`/${input.mediaType === "tv" ? "show" : "movie"}/${input.tmdbId}`);
}

/**
 * تصنيفُ ما لم يُصنَّف من متابعاتك: أنمي أو لا (D-182).
 *
 * **لماذا هنا لا عند المتابعة:** لو صنّفنا وقت الضغط على «تابع» لدفع
 * المستخدم ثمنَ نداءِ TMDB في أسخن فعلٍ في التطبيق، **ولاحتجنا مسارين
 * للتصنيف** — واحدٌ للجديد وآخرُ للقديم — يتفرّقان يوم يتغيّر التعريف.
 * فالمسارُ واحد: الصفُّ يولد `null`، وأوّلُ فتحٍ لتبويب الأنمي يصنّف ما
 * لم يُصنَّف. **ويتكرّر بلا ضرر** لأن `null` وحدها تُسأل.
 *
 * **والتعريف هو نفسه في المواضع الثلاثة** (`looksAnime`، و`is_anime`
 * في البِركة، وهنا): رسومٌ متحرّكة (نوع ١٦) **ولغةٌ أصلية يابانية** —
 * فلا يتفرّق التصنيف بين مكتبةٍ وقائمةٍ ورفّ (قاعدة D-089/D-135).
 *
 * ولا يلمس صفَّ أحدٍ غيرك: كلُّ كتابةٍ مقيّدةٌ بـ`user_id` — وبـ`in`
 * صريحة، فمصيدةُ `safeupdate` (حذفٌ أو تحديثٌ بلا `where`) لا تقترب.
 */
export async function classifyMyFollows(limit = 240): Promise<number> {
  const { supabase, user } = await requireUser();
  /* حارسٌ على المعدّل: الفعل يُطلق من المتصفّح، وتكرارُه بلا داعٍ ينفق
     حصةَ TMDB لا أكثر — فالحدُّ واسعٌ ويكفي */
  if (!allow(`${user.id}:anime`, 6, 60_000)) return 0;

  const { data } = await supabase
    .from("follows")
    .select("tmdb_id, media_type")
    .eq("user_id", user.id)
    .is("is_anime", null)
    .limit(Math.min(Math.max(limit, 1), 400));
  const rows = (data ?? []) as { tmdb_id: number; media_type: "tv" | "movie" }[];
  if (rows.length === 0) return 0;

  const { getMovie, getTv } = await import("@/lib/tmdb");
  /** رقم «رسوم متحرّكة» عند TMDB — واحدٌ للأفلام والمسلسلات */
  const ANIMATION_GENRE = 16;

  const verdict = new Map<string, boolean>();
  /* خمسٌ وعشرون متوازيةً كما في `imdbChart.ts` و`topChart.ts` — نفس
     الخادم ونفس السبب، وتفاصيلُ TMDB مخبّأةٌ فالزيارة الثانية بلا نداء */
  const CHUNK = 25;
  for (let i = 0; i < rows.length; i += CHUNK) {
    await Promise.all(
      rows.slice(i, i + CHUNK).map(async (r) => {
        try {
          const d = (r.media_type === "tv"
            ? await getTv(r.tmdb_id)
            : await getMovie(r.tmdb_id)) as {
            genres?: { id: number }[];
            original_language?: string;
          } | null;
          if (!d) return;
          verdict.set(
            `${r.media_type}-${r.tmdb_id}`,
            (d.genres ?? []).some((g) => g.id === ANIMATION_GENRE) &&
              d.original_language === "ja",
          );
        } catch {
          /* لم نعرف؟ **يبقى `null`** — ويُسأل عنه في الفتحة القادمة.
             الكتابةُ بالشكّ تُخفي عملاً من تبويبه إلى الأبد بصمت. */
        }
      }),
    );
  }
  if (verdict.size === 0) return 0;

  /* أربعُ كتاباتٍ لا صفٌّ صف: (مسلسل/فيلم) × (أنمي/ليس أنمي) */
  for (const media of ["tv", "movie"] as const) {
    for (const value of [true, false]) {
      const ids = rows
        .filter(
          (r) =>
            r.media_type === media &&
            verdict.get(`${r.media_type}-${r.tmdb_id}`) === value,
        )
        .map((r) => r.tmdb_id);
      if (ids.length === 0) continue;
      await supabase
        .from("follows")
        .update({ is_anime: value })
        .eq("user_id", user.id)
        .eq("media_type", media)
        .in("tmdb_id", ids);
    }
  }

  revalidatePath("/library");
  return verdict.size;
}


export async function toggleEpisode(input: {
  showTmdbId: number;
  season: number;
  episode: number;
  runtime: number | null;
  watched: boolean;
  /** 🆕 يُرسلان في أوّل تأشيرٍ وحدَه، حين لا يكون متابِعاً (D-777) */
  title?: string | null;
  posterPath?: string | null;
}) {
  const meta = { title: input.title, posterPath: input.posterPath };
  input = {
    ...input,
    showTmdbId: intId(input.showTmdbId),
    season: intIn(input.season, 0, 1000),
    episode: intIn(input.episode, 1, 20_000),
    runtime: input.runtime == null ? null : intIn(input.runtime, 0, 10_000),
  };
  // دلو خاص بتأشير الحلقات: أعلى فعلٍ تكراراً في التطبيق — إلغاء تأشير
  // عشرين حلقة بنقرات سريعة نمطٌ مشروع، والدلو الافتراضي كان يخنقه
  const { supabase, user } = await requireUser("ep", 120, 60_000);
  if (input.watched) {
    await supabase.from("watched_episodes").upsert(
      {
        user_id: user.id,
        show_tmdb_id: input.showTmdbId,
        season_number: input.season,
        episode_number: input.episode,
        runtime: input.runtime,
        // طابعٌ جديد مع كل تأشير: إعادة تأشير حلقةٍ في دورة إعادةٍ تحسبها للدورة
        watched_at: new Date().toISOString(),
      },
      { onConflict: "user_id,show_tmdb_id,season_number,episode_number" },
    );
    await ensureShowFollowed(supabase, user.id, input.showTmdbId, meta.title, meta.posterPath);
  } else {
    await supabase.from("watched_episodes").delete().match({
      user_id: user.id,
      show_tmdb_id: input.showTmdbId,
      season_number: input.season,
      episode_number: input.episode,
    });
  }
  // لا revalidate لصفحة المسلسل: الواجهة تفاؤلية أصلاً، وكل ضغطة ✓ كانت
  // تعيد بناء الصفحة كاملة على الخادم (~15 استعلاماً وطلباً) بلا داعٍ
  revalidatePath("/");
  revalidatePath("/stats");
  /* 🆕 **والمكتبةُ تُبطَل معهما** (D-777): الصفُّ قد يكون وُلد للتوّ */
  if (input.watched) revalidatePath("/library");
}

/**
 * تقييم حلقة (D-139) — **رأيٌ ومشاهدةٌ في نداءٍ واحد**.
 *
 * قرار أحمد: التقييم يعني المشاهدة. والكتابتان تجريان داخل دالّة
 * `set_episode_rating` في القاعدة لا هنا بنداءَين: نداءان من العميل قد
 * ينجح أوّلهما ويسقط ثانيهما، فتبقى حلقةٌ مقيَّمة وغير مشاهَدة — وهي
 * الحالة التي وُجد هذا التصميم لمنعها أصلاً.
 *
 * ونفس دلو `ep`: التقييم يقع في نفس دفقة تأشير الحلقات ولا يستحقّ حدّاً
 * أضيق منه.
 */
export async function rateEpisode(input: {
  showTmdbId: number;
  season: number;
  episode: number;
  /** ١..١٠ — و`null` تعني «اسحب تقييمي»، والمشاهدة تبقى */
  rating: number | null;
  review?: string | null;
  runtime?: number | null;
  /** 🆕 D-1503 — «حرق أحداث»: الغيابُ (`undefined`/`null`) يُبقي ما في القاعدة، فلا تمحوه نسخةٌ قديمة */
  spoiler?: boolean | null;
  /** 🆕 T788 — صورُ مراجعة الحلقة: تُفحص (`cleanReviewImages`)، وغيابُها لا يكتب شيئاً */
  images?: unknown;
  /** 🆕 T914 — الشعورُ والشخصيّةُ ووقتُ المشاهدة والمنصّة */
  extras?: unknown;
}) {
  const images = input.images === undefined ? undefined : cleanReviewImages(input.images);
  const extras = cleanRatingExtras(input.extras);
  const showTmdbId = intId(input.showTmdbId);
  const season = intIn(input.season, 0, 1000);
  const episode = intIn(input.episode, 1, 20_000);
  const { supabase, user } = await requireUser("ep", 120, 60_000);

  /* **الهجرة ٥٢ لم تُشغَّل؟ رسالةٌ للمستخدم لا رسالةُ Postgres.**
     `42883` = الدالّة غير موجودة. الكود قد يسبق الهجرة بدقائق (وقع هذا
     فعلاً: تعطّلت لوحة Supabase ساعةَ الشحن)، وفي تلك الدقائق يجب أن
     يقرأ المستخدم جملةً مفهومة لا «function set_episode_rating does not
     exist». وهذا **ليس فشلاً صامتاً**: التقييم لا يُحفظ ويُقال ذلك. */
  const guard = (error: { code?: string } | null) => {
    if (!error) return;
    if (error.code === "42883")
      throw new Error("تقييم الحلقات غير مفعّل بعد. / Episode ratings aren't enabled yet.");
    fail(error);
  };

  if (input.rating === null) {
    const { error } = await supabase.rpc("clear_episode_rating", {
      p_show: showTmdbId,
      p_season: season,
      p_episode: episode,
    });
    guard(error);
  } else {
    const args = {
      p_show: showTmdbId,
      p_season: season,
      p_episode: episode,
      p_rating: intIn(input.rating, 1, 10),
      /* يُقصّ هنا كما يُقصّ في القاعدة: رسالةُ خطأٍ من Postgres ليست
         رسالةً للمستخدم (نفس قاعدة النبذة في D-044) */
      /* 🆕 T924 («س٤٨ أ») — الحدُّ ما يُرى لا الرموز (`clampReview`): ٢٠٠٠ حرفٍ ظاهرٍ وحتى ٢٦٠٠ بالرموز */
      p_review: clampReview(input.review ?? "") || null,
      p_runtime: input.runtime == null ? null : intIn(input.runtime, 0, 10_000),
      /* قبل الهجرة ٢١٧ لا مكانَ للراية: تُرسَل وحدَها حين تُعطى، فلا تفشل كتابةٌ من غير مفتاح */
    };
    let { error } = await supabase.rpc(
      "set_episode_rating",
      typeof input.spoiler === "boolean" ? { ...args, p_spoiler: input.spoiler } : args,
    );
    /* 🔴 D-1503 — **الكودُ قد يسبق الهجرة ٢١٧**: دالّةٌ بستّة معاملاتٍ لا تعرف `p_spoiler` (PGRST202) — فيُعاد النداءُ بلا الراية
       ويُحفظ التقييم، ولا يسقط حفظُ رأيٍ لأجل رايةٍ لم يُفعَّل مكانُها بعد */
    let withSpoiler = typeof input.spoiler === "boolean";
    if (error && (error as { code?: string }).code === "PGRST202" && typeof input.spoiler === "boolean") {
      withSpoiler = false;
      ({ error } = await supabase.rpc("set_episode_rating", args));
    }
    /* 🆕 T924 — قيدُ القاعدة القديم (`episode_ratings_review_check`: ٢٠٠٠ حرفٍ خامّ) يردّ رأياً منسّقاً طويلاً حتى تُشغَّل هجرةُ ٣٢٤ —
       فيُعاد بالحدّ القديم ولا يسقط الحفظ */
    if (error && (error as { code?: string }).code === "23514" && args.p_review && args.p_review.length > 2000) {
      const old = { ...args, p_review: clampReview(args.p_review, 2000) || null };
      ({ error } = await supabase.rpc("set_episode_rating", withSpoiler ? { ...old, p_spoiler: input.spoiler } : old));
    }
    guard(error);
    /* 🆕 T924 («س٤٧ أ») — من ذُكر بـ`@` في رأي الحلقة يُخبَر (الدفعُ بمفتاحه: تعديلُ الرأي لا يعيده) */
    if (args.p_review) notifyReviewMentions(supabase, { actorId: user.id, text: args.p_review, tmdbId: showTmdbId, mediaType: "tv", ep: { season, episode } });
    /* 🆕 R58 — **من قيّم حلقةً فقد شاهدها وما قبلها** (أحمد ٢١ أكتوبر «٢ أ»: «التقييم فقط للحلقة اللي قيّمها»): التقييمُ
       للحلقة وحدَها، والمشاهدةُ تُعلَّم حتى هي — في كلّ مكانٍ يُقيَّم منه (القلم وصفحة العمل، «٣ أ»). أثرٌ لا شرط. */
    /* 🆕 T788 — صورُ مراجعة الحلقة كتابةٌ ثانيةٌ على صفّي (سياسةُ «own episode ratings»)، كصور رأي العمل (T784): الرأيُ لا يسقط
       لأجل الصور، وخطؤها وحدَه يُقال (قبل الهجرة ٣٠٢ لا عمود) */
    if (images !== undefined) {
      const { error: imgError } = await supabase
        .from("episode_ratings")
        .update({ images })
        .match({ user_id: user.id, show_tmdb_id: showTmdbId, season_number: season, episode_number: episode });
      if (imgError) fail(imgError);
    }
    await markWatchedUpTo(supabase, user.id, showTmdbId, season, episode).catch(() => undefined);
    /* 🆕 T914 — بعد «حتى هنا»: صفُّ مشاهدتها موجودٌ فيُكتب وقتُه ومنصّتُه */
    try {
      await saveRatingExtras(supabase, user.id, { kind: "episode", show: showTmdbId, season, episode }, extras);
    } catch (e) {
      fail(e as { message?: string });
    }
    /* 🆕 T713 — وتقييمُ الحلقة لافتتُه خلفيّةُ مسلسلها: تُخبّأ بعد الردّ كأخيه `saveRating` */
    after(() => warmFeedBackdrop("tv", showTmdbId));
  }

  revalidatePath("/");
  revalidatePath("/ratings");
  revalidatePath("/stats");
  revalidatePath("/library");
}


/**
 * 🆕 **جوابُ إشارة Stremio** (خطّةُ Stremio، ٢٢ أكتوبر): «فتحتَ S1 E5 في Stremio — شفتها؟».
 *  - ✓ على حلقة = **«شاهدتُ حتى هنا»** (`markWatchedUpTo` بحدود A-15): مسلسلٌ جديدٌ فُتح على E5 تُعلَّم E1–E5 ويُتابَع،
 *    فيظهر في المكتبة وفي «أكمل المشاهدة» عند E6 (قرار ٩). والإشاراتُ المنتظرةُ لما قبلها في المسلسل نفسِه تُغلق معها:
 *    سؤالٌ عن E3 بعد «شاهدتُ حتى E5» سؤالٌ أُجيب عنه.
 *  - ✓ على فيلم = مشاهَدٌ ويدخل المكتبة (D-1468، قرار ٨) — في المكتبة أو لا.
 *  - ✕ = «لم أشاهدها»: تُغلق الإشارةُ ولا يُمسّ شيء.
 * 🔑 **الصفُّ يُقرأ بجلسة العضو** (RLS: صاحبُه وحده) فمعرّفُ غيره «لا وجود له»؛ والعملُ والحلقةُ من الصفّ لا من العميل.
 * إشارةٌ أُجيب عنها قبلُ (جهازان، أو ضغطتان) تعود `marked: 0` بلا كتابة.
 */
export async function answerWatchSignal(input: { id: number; watched: boolean }): Promise<{ marked: number }> {
  const id = intId(input?.id);
  const watched = input?.watched === true;
  const { supabase, user } = await requireUser("sig", 60, 60_000);
  const { data: row } = await supabase
    .from("watch_signals")
    .select("id, source, media_type, tmdb_id, season, episode, state, seen_at")
    .match({ id, user_id: user.id })
    .maybeSingle();
  const sig = row as { id: number; source?: string | null; media_type: string; tmdb_id: number; season: number | null; episode: number | null; state: string; seen_at?: string | null } | null;
  /* 🆕 هجرة ٢٣٥ — شارةُ السجلّ تقول من أين جاء السؤال (Stremio أو سيرفرُ البيت)، والغيابُ Stremio كما كان */
  /* 🆕 هجرة ٢٦٧ — و`nuvio`: ✓ على سؤالٍ جاء من Nuvio يكتب شارتَه في السجلّ */
  /* 🆕 T579 — وسؤالُ المنصّة (`netflix` · `osn` · `shahid` · `prime` · `appletv`): شارتُها، و«حتى هنا» بيوم مشاهدتها (T612، `markSignalWatched`) */
  const src: WatchSource =
    sig?.source === "plex" || sig?.source === "jellyfin" || sig?.source === "emby" || sig?.source === "kodi" || sig?.source === "nuvio" || isPlatformKind(sig?.source)
      ? (sig?.source as WatchSource)
      : "stremio";
  if (!sig || sig.state !== "pending") return { marked: 0 };
  /* 🆕 هجرة ٢٣٧ — التعليمُ نفسُه في `watchMark.ts`: يقرؤه التسجيلُ بلا سؤال أيضاً */
  if (!watched) {
    await closeSignal(supabase, user.id, sig.id, false);
    return { marked: 0 };
  }
  const marked = await markSignalWatched(supabase, user.id, sig, src);
  revalidatePath("/");
  revalidatePath("/stats");
  revalidatePath("/library");
  return { marked };
}

/**
 * 🆕 **رابطُ إضافة Stremio من صفحة الويب** (`/stremio`، D-1512 «٣ أ»): البابُ نفسُه الذي يناديه التطبيق
 * (`POST /api/v1/me/stremio/link`) — إصدارٌ بخانةٍ في المدار (هجرة ٢٣٧)، والإلغاءُ لكلِّ أحد. الرمزُ يُعاد مرّةً ولا يُحفظ عندنا.
 * الروابطُ على `SITE_URL` لا على أصل الطلب: صفحةٌ تُفتح من نسخة معاينةٍ لا تُصدر رابطاً يموت معها.
 */
export async function stremioLinkAction(action: "issue" | "revoke"): Promise<{ linked: boolean; manifest_url?: string; install_url?: string; web_install_url?: string; needsPlus?: boolean }> {
  const { supabase, user } = await requireUser("stremio", 10, 60 * 60_000);
  const { issueStremioToken, revokeStremioToken } = await import("@/lib/stremio");
  if (action === "revoke") {
    await revokeStremioToken(user.id);
    revalidatePath("/stremio");
    return { linked: false };
  }
  if (action !== "issue") throw new Error("مدخل غير صالح");
  /* 🆕 هجرة ٢٣٧ — خانةٌ في المدار بدل «بلس وحده» (والحكمُ القديمُ قبل الهجرة) — `needsPlus` = لا خانة: اشترك أو فكّ جهازك */
  const { mayLinkDevice } = await import("@/lib/linkTokens");
  const may = await mayLinkDevice(user.id, "stremio");
  if (may === false) return { linked: false, needsPlus: true };
  if (may === null) {
    const { data: p } = await supabase.from("profiles").select("plan, plus_until, founder").eq("id", user.id).maybeSingle();
    if (!isPlus(p as { plan?: unknown; plus_until?: string | null } | null)) return { linked: false, needsPlus: true };
  }
  const out = await issueStremioToken(user.id);
  if (!out.ok) {
    if (out.reason === "limit") return { linked: false, needsPlus: true };
    throw new Error("تعذّر إصدار الرابط");
  }
  const token = out.token;
  const { SITE_URL } = await import("@/lib/site");
  const manifest = `${SITE_URL}/api/v1/stremio/${token}/manifest.json`;
  revalidatePath("/stremio");
  return {
    linked: true,
    manifest_url: manifest,
    install_url: manifest.replace(/^https?:\/\//, "stremio://"),
    web_install_url: `https://web.stremio.com/#/addons?addon=${encodeURIComponent(manifest)}`,
  };
}

// تأشير حلقة وكل ما قبلها كمشاهَد (اختيار الحلقة ٥٠ يعني مشاهدة ١..٥٠)
export async function watchUpTo(input: {
  showTmdbId: number;
  episodes: { season: number; episode: number; runtime: number | null }[];
  /** 🆕 كأختها `toggleEpisode` (D-777) — **البابان يؤدّيان الفعلَ نفسَه** */
  title?: string | null;
  posterPath?: string | null;
}) {
  const meta = { title: input.title, posterPath: input.posterPath };
  input = {
    showTmdbId: intId(input.showTmdbId),
    episodes: (input.episodes ?? []).slice(0, 5000).map((e) => ({
      season: intIn(e.season, 0, 1000),
      episode: intIn(e.episode, 1, 20_000),
      runtime: e.runtime == null ? null : intIn(e.runtime, 0, 10_000),
    })),
  };
  const { supabase, user } = await requireUser("ep", 120, 60_000);
  if (!input.episodes.length) return;

  const now = new Date().toISOString();
  const rows = input.episodes.map((e) => ({
    user_id: user.id,
    show_tmdb_id: input.showTmdbId,
    season_number: e.season,
    episode_number: e.episode,
    runtime: e.runtime,
    watched_at: now,
  }));

  const { error } = await supabase
    .from("watched_episodes")
    .upsert(rows, { onConflict: "user_id,show_tmdb_id,season_number,episode_number" });
  if (error) fail(error);

  // نفس منطق toggleEpisode: التتابع السريع لا يعيد بناء صفحة المسلسل
  await ensureShowFollowed(supabase, user.id, input.showTmdbId, meta.title, meta.posterPath);

  revalidatePath("/");
  revalidatePath("/stats");
  revalidatePath("/library");
}

// حفظ موضع التوقف في فيلم لاستئنافه لاحقاً
export async function saveMovieProgress(input: {
  movieTmdbId: number;
  positionMinutes: number;
  runtimeMinutes: number | null;
  title: string;
  posterPath: string | null;
}) {
  input = {
    ...input,
    movieTmdbId: intId(input.movieTmdbId),
    positionMinutes: intIn(input.positionMinutes, 0, 10_000),
    runtimeMinutes: input.runtimeMinutes == null ? null : intIn(input.runtimeMinutes, 1, 10_000),
    title: String(input.title ?? "").slice(0, 300),
    posterPath: safeImagePath(input.posterPath),
  };
  const { supabase, user } = await requireUser();

  const max = input.runtimeMinutes ?? 600;
  const pos = Math.max(0, Math.min(Math.round(input.positionMinutes), max));

  // الوصول للنهاية يعني أن الفيلم اكتمل: يُسجَّل كمشاهَد ويُزال من "قيد المشاهدة"
  if (input.runtimeMinutes && pos >= input.runtimeMinutes) {
    await assertMovieOut(input.movieTmdbId); // 🆕 T474 — الختمُ بالوصول للنهاية «شاهدته» نفسُها
    await supabase
      .from("watched_movies")
      .upsert(
        { user_id: user.id, movie_tmdb_id: input.movieTmdbId, runtime: input.runtimeMinutes },
        { onConflict: "user_id,movie_tmdb_id" },
      );
    await supabase
      .from("movie_progress")
      .delete()
      .match({ user_id: user.id, movie_tmdb_id: input.movieTmdbId });
  } else if (pos === 0) {
    await supabase
      .from("movie_progress")
      .delete()
      .match({ user_id: user.id, movie_tmdb_id: input.movieTmdbId });
  } else {
    const { error } = await supabase.from("movie_progress").upsert(
      {
        user_id: user.id,
        movie_tmdb_id: input.movieTmdbId,
        position_minutes: pos,
        runtime_minutes: input.runtimeMinutes,
        title: input.title,
        poster_path: input.posterPath,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,movie_tmdb_id" },
    );
    if (error) fail(error);
  }

  revalidatePath("/");
  revalidatePath(`/movie/${input.movieTmdbId}`);
}

// تأشير موسم كامل كمشاهَد أو غير مشاهَد
export async function setSeasonWatched(input: {
  showTmdbId: number;
  episodes: { season: number; episode: number; runtime: number | null }[];
  watched: boolean;
  /** 🆕 كأخواتها (D-777) — **ثلاثةُ أبوابٍ للفعل نفسِه، وحارسٌ واحد** */
  title?: string | null;
  posterPath?: string | null;
}) {
  const meta = { title: input.title, posterPath: input.posterPath };
  input = {
    ...input,
    showTmdbId: intId(input.showTmdbId),
    episodes: (input.episodes ?? []).slice(0, 5000).map((e) => ({
      season: intIn(e.season, 0, 1000),
      episode: intIn(e.episode, 1, 20_000),
      runtime: e.runtime == null ? null : intIn(e.runtime, 0, 10_000),
    })),
  };
  const { supabase, user } = await requireUser("ep", 120, 60_000);
  if (input.watched) {
    const now = new Date().toISOString();
    const rows = input.episodes.map((e) => ({
      user_id: user.id,
      show_tmdb_id: input.showTmdbId,
      season_number: e.season,
      episode_number: e.episode,
      runtime: e.runtime,
      watched_at: now,
    }));
    await supabase
      .from("watched_episodes")
      .upsert(rows, { onConflict: "user_id,show_tmdb_id,season_number,episode_number" });
  } else {
    const seasons = [...new Set(input.episodes.map((e) => e.season))];
    for (const s of seasons) {
      await supabase
        .from("watched_episodes")
        .delete()
        .match({ user_id: user.id, show_tmdb_id: input.showTmdbId, season_number: s });
    }
  }
  if (input.watched) {
    await ensureShowFollowed(supabase, user.id, input.showTmdbId, meta.title, meta.posterPath);
    revalidatePath("/library");
  }

  revalidatePath("/");
  revalidatePath("/stats");
  revalidatePath(`/show/${input.showTmdbId}`);
}

/**
 * 🆕 **تأريخُ مشاهدةٍ رجعيٌّ لمواسمَ عُلّمت للتوّ** (D-798، حكمُ أحمد).
 *
 * 🔴 **العطلُ الذي يغلقه**: **Loopz يعرف لحظةَ التعليم لا لحظةَ
 * المشاهدة** — **فمن نقل مكتبتَه دفعةً واحدةً رأى ألفَ حلقةٍ في يومٍ
 * واحدٍ في تقريره** (D-797: «٨٤٢ ساعةً في يومٍ من أربعٍ وعشرين»).
 * **وهذه الدالّةُ تعطي كلَّ حلقةٍ تاريخَ عرضها الأصليَّ** فيصير التقريرُ
 * تقريرَ مشاهدةٍ بحقّ.
 *
 * ⚖️ **والتواريخُ تُقرأ في الخادم لا تُرسَل من المتصفّح**: المواسمُ
 * السابقةُ لا تكون محمّلةً عند القارئ أصلاً (`airedUpTo` تصطنع أرقامَها
 * بلا تواريخ) — **ومتصفّحٌ يُسأل عمّا لا يملك يجيب بالتخمين.**
 * **والخادمُ يملك TMDB وخبيئتَه**، فنداءُ موسمٍ مخبَّأٌ ساعةً.
 *
 * ⚡ **وكتابةٌ واحدةٌ لا ألفٌ**: `upsert` على المفتاح الفريد نفسِه —
 * **وتحديثُ صفٍّ صفٍّ كان ألفَ رحلةِ شبكةٍ لفعلٍ واحد.** **والمدّةُ
 * تُقرأ وتُعاد كما هي** فلا يمحوها التحديث.
 *
 * ⚠️ **وثلاثةُ حرّاسٍ على التاريخ**: **لا مستقبلَ** (حلقةٌ لم تُعرض بعد
 * تبقى بيومها)، **ولا ما قبل ١٩٠٠** (تاريخٌ فاسدٌ في المصدر)، **ومنتصفُ
 * النهار لا منتصفُ الليل** — **فلا ينزلق اليومُ إلى سابقه في منطقةٍ
 * زمنيّةٍ شرقيّة.**
 */
export async function backdateSeasonWatches(input: {
  showTmdbId: number;
  seasons: number[];
  /**
   * 🆕 T649 — **الحلقاتُ التي عُلّمت للتوّ وحدَها** (المراجعة الثانية): «شاهدته» للمسلسل يضيف الناقصَ فقط (`markShowWatched`)
   * ويترك ما شوهد أسبوعاً بأسبوع بتاريخه الحقيقيّ — فلا يُمسّ إلّا ما أضافه. غيابُها = المواسمُ كلُّها (ورقةُ الويب: «الموسم كامل»
   * يكتب الموسمَ كلَّه بختمٍ واحدٍ أصلاً).
   */
  episodes?: { s: number; e: number }[];
  /** 🆕 T925 — تاريخٌ يختاره العضوُ لموسمٍ بعينه (يومٌ ووقتٌ تقريبيّ) بدل تاريخ العرض — «س٥١ د» */
  at?: { s: number; at: string }[];
}): Promise<{ updated: number }> {
  const showTmdbId = intId(input.showTmdbId);
  const only = Array.isArray(input.episodes)
    ? new Set(input.episodes.slice(0, 5000).map((x) => `${intIn(x?.s, 0, 1000)}-${intIn(x?.e, 0, 20_000)}`))
    : null;
  /* T925 — التاريخُ المختارُ يُعقَّم هنا: صالحٌ، لا مستقبلَ (يُقصّ إلى الآن)، ولا ما قبل ١٩٠٠ — وموسمُه يدخل القائمةَ ولو لم يُرسَل فيها */
  const picked = new Map<number, string>();
  for (const x of (Array.isArray(input.at) ? input.at : []).slice(0, 60)) {
    const ms = Date.parse(String(x?.at ?? ""));
    if (!Number.isFinite(ms) || ms < Date.UTC(1900, 0, 1)) continue;
    picked.set(intIn(x?.s, 0, 1000), new Date(Math.min(ms, Date.now())).toISOString());
  }
  const seasons = [...new Set([...(input.seasons ?? []).slice(0, 60).map((n) => intIn(n, 0, 1000)), ...picked.keys()])].slice(0, 60);
  if (!seasons.length || (only && only.size === 0)) return { updated: 0 };

  const { supabase, user } = await requireUser("ep", 30, 60_000);

  /* T649 — صفحةً بعد صفحة: ستّون موسماً قد تتجاوز سقفَ الألف في الردّ الواحد، وما وراءه كان يُترك صامتاً على يومه */
  const rows: { season_number: number; episode_number: number; runtime: number | null }[] = [];
  for (let from = 0; from < 20_000; from += 1000) {
    const { data, error } = await supabase
      .from("watched_episodes")
      .select("season_number, episode_number, runtime")
      .eq("user_id", user.id)
      .eq("show_tmdb_id", showTmdbId)
      .in("season_number", seasons)
      .order("season_number")
      .order("episode_number")
      .range(from, from + 999);
    if (error) fail(error);
    if (!data?.length) break;
    rows.push(...(data as typeof rows));
    if (data.length < 1000) break;
  }
  if (!rows.length) return { updated: 0 };

  const { getSeason } = await import("@/lib/tmdb");
  const airOf = new Map<string, string>();
  await Promise.all(
    /* موسمٌ بتاريخٍ مختار لا يحتاج نداءَ TMDB */
    seasons.filter((s) => !picked.has(s)).map(async (s) => {
      try {
        const detail = await getSeason(showTmdbId, s);
        for (const e of detail.episodes ?? []) {
          if (e.air_date) airOf.set(`${s}-${e.episode_number}`, e.air_date);
        }
      } catch {
        /* **موسمٌ سقط نداؤه يبقى بتاريخ يومه** — ولا يُخترع له تاريخ (D-063) */
      }
    }),
  );

  const todayIso = new Date().toISOString().slice(0, 10);
  const payload: {
    user_id: string;
    show_tmdb_id: number;
    season_number: number;
    episode_number: number;
    runtime: number | null;
    watched_at: string;
  }[] = [];
  /* T925 — حلقاتُ الموسم بالتاريخ المختار لا تُختم بدقيقةٍ واحدة: تلك علامةُ «الدفعة» (`core/watchBulk`) التي ينقلها الترميمُ إلى
     تاريخ العرض فيمحو اختيارَ العضو. فكلُّ حلقةٍ قبل التالية بدقيقة، وآخرُها على الوقت المختار — اليومُ نفسُه والترتيبُ ترتيبُ الحلقات.
     والعدّادُ للتاريخ لا للموسم (مراجعةُ الوكيل): «تاريخ آخر» للكلّ يعطي المواسمَ الوقتَ نفسَه، وعدّادٌ لكلّ موسمٍ كان يضع الحلقةَ
     الأخيرةَ من ستّة مواسم في دقيقةٍ واحدة — دفعةٌ من جديد */
  const left = new Map<string, number>();
  for (const r of rows) {
    const b = picked.get(r.season_number);
    if (b && (!only || only.has(`${r.season_number}-${r.episode_number}`))) left.set(b, (left.get(b) ?? 0) + 1);
  }
  for (const r of rows) {
    if (only && !only.has(`${r.season_number}-${r.episode_number}`)) continue;
    const base = picked.get(r.season_number);
    let mine: string | null = null;
    if (base) {
      const n = (left.get(base) ?? 1) - 1;
      left.set(base, n);
      mine = new Date(Date.parse(base) - n * 60_000).toISOString();
    }
    const air = mine ? null : airOf.get(`${r.season_number}-${r.episode_number}`);
    if (!mine && (!air || air > todayIso || air < "1900-01-01")) continue;
    payload.push({
      user_id: user.id,
      show_tmdb_id: showTmdbId,
      season_number: r.season_number,
      episode_number: r.episode_number,
      runtime: r.runtime,
      watched_at: mine ?? `${air}T12:00:00Z`,
    });
  }
  if (!payload.length) return { updated: 0 };

  for (let i = 0; i < payload.length; i += 1000) {
    const { error: writeError } = await supabase
      .from("watched_episodes")
      .upsert(payload.slice(i, i + 1000), {
        onConflict: "user_id,show_tmdb_id,season_number,episode_number",
      });
    if (writeError) fail(writeError);
  }

  revalidatePath("/");
  revalidatePath("/stats");
  revalidatePath("/reports");
  revalidatePath(`/show/${showTmdbId}`);
  return { updated: payload.length };
}

/**
 * ============ ترميمُ الأيّام المستحيلة (D-801 — حكمُ أحمد) ============
 *
 * **نصُّه**: «**أيّ يوم عنده ساعات أكثر من ٢٤ ساعة معناته فيه مشكلة —
 * لازم وقت المشاهدة يتغيّر ونحطّه في نفس وقت الإصدار**».
 *
 * 🔑 **والعلّةُ واحدةٌ معروفة**: `watched_at` هو **لحظةُ التعليم** لا
 * لحظةُ المشاهدة — **ومن نقل مكتبتَه في جلسةٍ واحدة كوّم ثمانمئةَ ساعةٍ
 * على يومِ سبتٍ واحد.** **ورقمٌ يقول «٨٣٤ ساعةً في يوم» لا يُصلحه
 * تنسيقٌ ولا صياغة** — **الصفُّ نفسُه خاطئٌ فيُصلَح الصفّ.**
 *
 * ⚖️ **ولا يُمسّ إلّا ما استحال**: الصفوفُ على أيّامٍ دون ٢٤ ساعةً تبقى
 * كما هي — **فمن علّم حلقتين مساءَ أمسِ لم يكذب، ولا حقَّ لي في تاريخه.**
 * 🆕 T649 — **إلّا الدفعة**: ستُّ حلقاتٍ فأكثر من عملٍ واحدٍ بختمٍ واحد (`core/watchBulk`) تُنقل
 * ولو كان يومُها دون ٢٤ ساعة — هي أثرُ «الموسم كامل»، وحلقتا المساء لا تبلغانها.
 *
 * ⚖️ **والتاريخُ من TMDB أو لا يتغيّر** (D-063): **ما لا نعرف بثَّه يبقى
 * على يومه ويُعدُّ في `stuck`** — **واختراعُ تاريخٍ ليصغر الرقمُ كذبةٌ
 * أهدأُ من الأولى لا أصدق.**
 *
 * 🕛 **والساعةُ منتصفُ النهار بالضبط** — **وسمُ D-798 نفسُه**: هذه الصفوفُ
 * تعرف يومَها ولا تعرف ساعتَها، **فتُستبعد من خريطة الحرارة ومن وقت
 * الذروة** بدل أن تملأهما بوسمِ نظام.
 *
 * ⚙️ **وميزانيّةُ النداءات محدودةٌ في كلِّ جولة**: **مكتبةٌ من مئة موسمٍ
 * لا تُنادى دفعةً واحدةً على مهلة الخادم** — فتُصلَح الأكبرُ أوّلاً
 * ويُعاد الباقي في `remaining`، **والزرُّ يقول للقارئ أنّ عليه ضغطةً
 * أخرى** بدل أن يصمت عن نصف العمل (D-217).
 */
const DAY_MINUTES = 1440;
const SEASON_BUDGET = 40;
const MOVIE_BUDGET = 40;

/**
 * **منطقةُ القارئ الزمنيّة تُكتب مرّةً** (D-806).
 *
 * ⚠️ **ولا بياناتٍ شخصيّةً جديدة**: اسمُ منطقةٍ من قائمة IANA — **لا
 * موقعَ ولا إحداثيّاتٍ** — **وهو ما يقرؤه كلُّ موقعٍ من `Intl` أصلاً.**
 * ⚠️ **والحَكَمُ `asTimeZone`**: ما لا تقبله المنصّةُ يسقط إلى غرينتش،
 * **فلا يدخل العمودَ نصٌّ من عند المستدعي.**
 */
export async function setTimezone(raw: string): Promise<void> {
  const { supabase, user } = await requireUser("tz", 6, 60_000);
  const { asTimeZone, UTC } = await import("@/core/zone");
  const tz = asTimeZone(raw);
  if (tz === UTC) return;
  const { error } = await supabase.from("profiles").update({ timezone: tz }).eq("id", user.id);
  if (error) fail(error);
  revalidatePath("/reports");
  revalidatePath("/statistics");
}

export async function repairImpossibleDays(): Promise<{
  moved: number;
  remaining: number;
  stuck: number;
}> {
  const { supabase, user } = await requireUser("repair", 4, 60_000);
  const { runtimeMinutes } = await import("@/core/watchTime");

  /* ═══ ١ — كلُّ التاريخ، فالاستحالةُ لا تعرف حدودَ فترة ═══ */
  type Ep = {
    show_tmdb_id: number;
    season_number: number;
    episode_number: number;
    runtime: number | null;
    watched_at: string;
    /** T649 — `null` = تعليمُ لوبز؛ غيرُه تاريخٌ مقصود (منصّةٌ أو استيراد) لا يُعدّ دفعة */
    source: string | null;
  };
  type Mv = { movie_tmdb_id: number; runtime: number | null; watched_at: string };

  const eps: Ep[] = [];
  for (let from = 0; from < 100_000; from += 1000) {
    const { data, error } = await supabase
      .from("watched_episodes")
      .select("show_tmdb_id, season_number, episode_number, runtime, watched_at, source")
      .eq("user_id", user.id)
      /* **ترتيبٌ ثابتٌ للصفحات**: بلا ترتيبٍ قد تتداخل صفحتان لمن تجاوز الألفَ فيتكرّر صفٌّ،
       * فيحمل الـupsert الواحدُ المفتاحَ مرّتين ويسقط كلُّه (21000) */
      .order("id")
      .range(from, from + 999);
    if (error) fail(error);
    if (!data?.length) break;
    eps.push(...(data as Ep[]));
    if (data.length < 1000) break;
  }
  const { data: movieData, error: movieError } = await supabase
    .from("watched_movies")
    .select("movie_tmdb_id, runtime, watched_at")
    .eq("user_id", user.id);
  if (movieError) fail(movieError);
  const mvs = (movieData ?? []) as Mv[];

  /* ═══ ٢ — أيُّ يومٍ تجاوز اليومَ نفسَه ═══ */
  const byDay = new Map<string, number>();
  const add = (iso: string, mins: number) =>
    byDay.set(iso.slice(0, 10), (byDay.get(iso.slice(0, 10)) ?? 0) + mins);
  for (const e of eps) add(e.watched_at, runtimeMinutes("episode", e.runtime));
  for (const m of mvs) add(m.watched_at, runtimeMinutes("movie", m.runtime));
  const badDays = new Set([...byDay].filter(([, v]) => v > DAY_MINUTES).map(([d]) => d));
  /* 🆕 T649 (أحمد ٢٩ نوفمبر — «٢ ب») — **والدفعةُ أيضاً ولو لم يستحل يومُها**: ستُّ حلقاتٍ فأكثر من عملٍ واحدٍ بختمٍ واحد أثرُ «الموسم
     كامل» لا مشاهدة (`core/watchBulk` — القاعدةُ التي يكتشف بها التقرير، فلا تَعِد البطاقةُ بما لا ينقله الزرّ) */
  const { bulkGroups, isNoonStamp } = await import("@/core/watchBulk");
  const bulkRows = new Set<Ep>();
  for (const list of bulkGroups(eps.filter((e) => !e.source), (e) => e.show_tmdb_id, (e) => e.watched_at).values()) for (const e of list) bulkRows.add(e);
  if (badDays.size === 0 && bulkRows.size === 0) return { moved: 0, remaining: 0, stuck: 0 };

  const badEps = eps.filter((e) => badDays.has(e.watched_at.slice(0, 10)) || bulkRows.has(e));
  const badMvs = mvs.filter((m) => badDays.has(m.watched_at.slice(0, 10)));

  /* ═══ ٣ — الأكبرُ أوّلاً: موسمٌ فيه ثمانون حلقةً قبل موسمٍ فيه اثنتان ═══ */
  const seasonCount = new Map<string, number>();
  for (const e of badEps) {
    const k = `${e.show_tmdb_id}:${e.season_number}`;
    seasonCount.set(k, (seasonCount.get(k) ?? 0) + 1);
  }
  const seasonsRanked = [...seasonCount].sort((a, b) => b[1] - a[1]).map(([k]) => k);
  const seasonsNow = seasonsRanked.slice(0, SEASON_BUDGET);
  const moviesRanked = [...new Set(badMvs.map((m) => m.movie_tmdb_id))];
  const moviesNow = moviesRanked.slice(0, MOVIE_BUDGET);
  const remaining =
    seasonsRanked.length - seasonsNow.length + (moviesRanked.length - moviesNow.length);

  const { getSeason, getMovie } = await import("@/lib/tmdb");
  const airOf = new Map<string, string>();
  const releaseOf = new Map<number, string>();
  /** T649 — المواسمُ التي قُرئت فعلاً: ما لا تاريخَ له فيها لا تاريخَ له حقّاً، وما سقط نداؤه يُعاد في المرّة التالية */
  const seasonRead = new Set<string>();
  await Promise.all([
    ...seasonsNow.map(async (k) => {
      const [show, season] = k.split(":").map(Number);
      try {
        const detail = await getSeason(show, season);
        for (const e of detail.episodes ?? []) {
          if (e.air_date) airOf.set(`${show}:${season}:${e.episode_number}`, e.air_date);
        }
        seasonRead.add(k);
      } catch {
        /* **نداءٌ سقط يترك صفَّه على يومه** — ولا يُخترع له تاريخ (D-063) */
      }
    }),
    ...moviesNow.map(async (id) => {
      try {
        const m = await getMovie(id);
        if (m.release_date) releaseOf.set(id, m.release_date);
      } catch {
        /* كما فوق */
      }
    }),
  ]);

  /* ═══ ٤ — الصفوفُ الجديدة، ولا صفَّ يُكتب ليبقى مكانَه ═══ */
  const today = new Date().toISOString().slice(0, 10);
  const usable = (d: string | undefined, was: string) =>
    !!d && d <= today && d >= "1900-01-01" && d !== was.slice(0, 10);
  /**
   * T649 — **صفُّ الدفعة يخرج من الدفعة دائماً** (المراجعة الثانية): ما له تاريخُ عرضٍ صالحٌ ينتقل إليه؛ وما يومُ عرضه يومُه، أو
   * لا تاريخَ له في موسمٍ قُرئ (خاصّاتٌ وأنمي)، أو تاريخُه في المستقبل — يبقى في يومه ويأخذ ظهرَه (وسمَ «مؤرَّخ»)، فساعةٌ لا معنى
   * لها تسقط ولا تعود البطاقةُ تطلبه، ولا يدور الزرُّ على المواسم نفسِها كلَّ مرّة. وما سقط نداءُ موسمه يبقى كما هو ويُعاد.
   * وصفوفُ اليوم المستحيل خارجَ الدفعة على قاعدتها الأولى: لا تُلمس إلّا إلى يومٍ آخر (ساعةُ مشاهدةٍ حقيقيّةٍ يومَ العرض تبقى).
   */
  const bulkTarget = (e: Ep, air: string | undefined): string | null => {
    if (isNoonStamp(e.watched_at)) return null;
    const day = e.watched_at.slice(0, 10);
    if (air && air <= today && air >= "1900-01-01") return air;
    return seasonRead.has(`${e.show_tmdb_id}:${e.season_number}`) ? day : null;
  };

  const epPayload: {
    user_id: string;
    show_tmdb_id: number;
    season_number: number;
    episode_number: number;
    runtime: number | null;
    watched_at: string;
  }[] = [];
  let stuck = 0;
  for (const e of badEps) {
    const air = airOf.get(`${e.show_tmdb_id}:${e.season_number}:${e.episode_number}`);
    const target = bulkRows.has(e) ? bulkTarget(e, air) : usable(air, e.watched_at) ? air! : null;
    if (!target) {
      /* «بقيت» لما بقي فعلاً: صفُّ دفعةٍ أخذ ظهرَ يومه لا يُعدّ عالقاً */
      if (!air) stuck += 1;
      continue;
    }
    epPayload.push({
      user_id: user.id,
      show_tmdb_id: e.show_tmdb_id,
      season_number: e.season_number,
      episode_number: e.episode_number,
      runtime: e.runtime,
      watched_at: `${target}T12:00:00Z`,
    });
  }
  const mvPayload: {
    user_id: string;
    movie_tmdb_id: number;
    runtime: number | null;
    watched_at: string;
  }[] = [];
  for (const m of badMvs) {
    const rel = releaseOf.get(m.movie_tmdb_id);
    if (!usable(rel, m.watched_at)) {
      if (!rel) stuck += 1;
      continue;
    }
    mvPayload.push({
      user_id: user.id,
      movie_tmdb_id: m.movie_tmdb_id,
      runtime: m.runtime,
      watched_at: `${rel}T12:00:00Z`,
    });
  }

  for (let i = 0; i < epPayload.length; i += 1000) {
    const { error } = await supabase
      .from("watched_episodes")
      .upsert(epPayload.slice(i, i + 1000), {
        onConflict: "user_id,show_tmdb_id,season_number,episode_number",
      });
    if (error) fail(error);
  }
  if (mvPayload.length) {
    const { error } = await supabase
      .from("watched_movies")
      .upsert(mvPayload, { onConflict: "user_id,movie_tmdb_id" });
    if (error) fail(error);
  }

  revalidatePath("/");
  revalidatePath("/stats");
  revalidatePath("/reports");
  revalidatePath("/statistics");
  return { moved: epPayload.length + mvPayload.length, remaining, stuck };
}

/**
 * 🆕 T474 — **حارسُ الفيلم الذي لم يُعرض** (أحمد ١٩ نوفمبر: «افنجرز دومزداي … اقدر اعمل له مشاهدة !!!»): «شاهدته» والتقييمُ
 * والرأيُ وختمُ نهاية المشاهدة كلُّها تمرّ من هنا — **في الخادم لا في الزرّ وحدَه**، فالتطبيقُ القديم والقائمةُ المطوّلة والودجت
 * يلقون الجوابَ نفسَه. القاعدةُ في `core/release.ts` (التاريخُ الغائبُ = لم يُعرض، و«اليوم» يومُ أوّل منطقةٍ زمنيّة).
 * ⚖️ **وTMDB البطيءُ لا يُقفل شيئاً**: مهلةُ ثانيتين ونصف كـ`watchedFromRating` — ومن لم نعرف تاريخَ فيلمه لا نردّه بلا بيّنة.
 * والنصُّ ثنائيٌّ كأخواته، و`v1.ts` يترجمه للتطبيق إلى `apiNotReleased`.
 */
async function assertMovieOut(tmdbId: number): Promise<void> {
  const m = await Promise.race([
    getMovie(tmdbId).catch(() => null),
    new Promise<null>((r) => setTimeout(() => r(null), 2500)),
  ]);
  if (m && !movieOut(m.release_date, m.status)) {
    throw new Error("لم يُعرض بعد — التأشيرُ والتقييمُ يُفتحان يومَ عرضه. / Not released yet — marking and rating open on release day.");
  }
}

export async function toggleMovieWatched(input: {
  movieTmdbId: number;
  runtime: number | null;
  watched: boolean;
}) {
  input = {
    ...input,
    movieTmdbId: intId(input.movieTmdbId),
    runtime: input.runtime == null ? null : intIn(input.runtime, 0, 10_000),
  };
  const { supabase, user } = await requireUser();
  if (input.watched) {
    await assertMovieOut(input.movieTmdbId);
    await supabase.from("watched_movies").upsert(
      { user_id: user.id, movie_tmdb_id: input.movieTmdbId, runtime: input.runtime },
      { onConflict: "user_id,movie_tmdb_id" },
    );
    await ensureMovieInLibrary(supabase, user.id, input.movieTmdbId);
    revalidatePath("/library");
  } else {
    await supabase
      .from("watched_movies")
      .delete()
      .match({ user_id: user.id, movie_tmdb_id: input.movieTmdbId });
  }
  revalidatePath("/");
  revalidatePath("/stats");
  revalidatePath(`/movie/${input.movieTmdbId}`);
}


// ================= تخزين إحصاءات المسلسلات =================

/**
 * تحفظ عدد الحلقات المعروضة/الإجمالية مع صف المتابعة.
 * تُستدعى من الرئيسية وصفحة المسلسل (حيث تُطلب بيانات TMDB أصلاً)،
 * فتقرأ المكتبة بعدها من قاعدة البيانات مباشرة بلا أي طلب خارجي.
 */
export async function cacheShowStats(
  rows: { tmdbId: number; total: number; aired: number; nextAirDate: string | null }[],
) {
  if (!rows.length) return;
  try {
    rows = rows.slice(0, 100).map((r) => ({
      tmdbId: intId(r.tmdbId),
      total: intIn(r.total, 0, 100_000),
      aired: intIn(r.aired, 0, 100_000),
      nextAirDate: dateOrNull(r.nextAirDate),
    }));
    const { supabase, user } = await requireUser();
    const now = new Date().toISOString();
    await Promise.all(
      rows.slice(0, 100).map((r) =>
        supabase
          .from("follows")
          .update({
            total_episodes: r.total,
            aired_episodes: r.aired,
            next_air_date: r.nextAirDate,
            stats_updated_at: now,
          })
          .match({ user_id: user.id, tmdb_id: r.tmdbId, media_type: "tv" }),
      ),
    );
  } catch {
    // التخزين تحسين أداء فقط — فشله لا يجب أن يكسر الصفحة
  }
}

/** تاريخ عرض الفيلم يُخزَّن في صفّ المتابعة — فلا يُسأل TMDB عنه كل فتح */
export async function cacheMovieStats(rows: { tmdbId: number; releaseDate: string | null }[]) {
  if (!rows.length) return;
  try {
    rows = rows.slice(0, 100).map((r) => ({
      tmdbId: intId(r.tmdbId),
      releaseDate: dateOrNull(r.releaseDate),
    }));
    const { supabase, user } = await requireUser();
    const now = new Date().toISOString();
    await Promise.all(
      rows.slice(0, 100).map((r) =>
        supabase
          .from("follows")
          .update({ next_air_date: r.releaseDate, stats_updated_at: now })
          .match({ user_id: user.id, tmdb_id: r.tmdbId, media_type: "movie" }),
      ),
    );
  } catch {
    // تحسين أداء فقط
  }
}

/** الاسم المترجَم يُكتب مرة واحدة بدل ترجمته بطلبات TMDB في كل فتح */
export async function cacheFollowMeta(
  rows: { tmdbId: number; mediaType: MediaType; title: string; posterPath: string | null }[],
) {
  if (!rows.length) return;
  try {
    rows = rows.slice(0, 50).map((r) => ({
      tmdbId: intId(r.tmdbId),
      mediaType: asMediaType(r.mediaType),
      title: String(r.title ?? "").slice(0, 300),
      posterPath: safeImagePath(r.posterPath),
    }));
    const { supabase, user } = await requireUser();
    await Promise.all(
      rows.slice(0, 50).map((r) =>
        supabase
          .from("follows")
          .update({ title: r.title, poster_path: r.posterPath })
          .match({ user_id: user.id, tmdb_id: r.tmdbId, media_type: r.mediaType }),
      ),
    );
  } catch {
    // تحسين أداء فقط
  }
}

// ================= التقييمات والمراجعات =================

/**
 * تقييمي لعملٍ بعينه — يُقرأ **عند فتح ورقة التقييم لا مع الصفحة** (D-158).
 *
 * صفحةُ العمل تقرأ التقييم أصلاً، **لكن داخل مكوّنٍ مبثوثٍ خلف Suspense**
 * بعيداً عن `TitleActions`. وتمريرُه إليها كان يعني نقلَ القراءة إلى
 * المسار الحرج لتُدفع كلفتُها في **كل** فتحة صفحة، من أجل ورقةٍ تُفتح
 * أحياناً — وهو بالضبط ما رفضه جرسُ D-125: «الشارة رقمٌ من الخادم،
 * والأسطر تُحمَّل عند الفتح».
 *
 * ولا سياسة جديدة ولا جدول: قراءةٌ من `ratings` بمفتاحها الكامل
 * (user + tmdb + media)، فهرسيّةٌ وتخصّ صاحبها وحده (D-012).
 */
export async function myRatingFor(
  tmdbId: number,
  mediaType: MediaType,
): Promise<{ rating: number | null; review: string | null; hasSpoiler: boolean }> {
  try {
    const { getMyRating } = await import("@/lib/data");
    const row = await getMyRating(intId(tmdbId), asMediaType(mediaType));
    return {
      rating: row?.rating ?? null,
      review: row?.review ?? null,
      /* 🆕 D-315 — يعود مع الصفّ كي لا تُسقط إعادةُ الحفظ إعلاناً قائماً */
      hasSpoiler: Boolean(row?.has_spoiler),
    };
  } catch {
    // فشلُ القراءة لا يمنع التقييم — الورقة تُفتح فارغةً والحفظ يعمل
    return { rating: null, review: null, hasSpoiler: false };
  }
}

export async function saveRating(input: {
  tmdbId: number;
  mediaType: MediaType;
  rating: number;
  review: string;
  title: string;
  posterPath: string | null;
  /**
   * 🆕 **غلافُ العمل العريض** (D-313، الهجرة ٩٨) — لبطاقة «أعلى
   * التعليقات». **اختياريٌّ عمداً**: من لا يملكه (بطاقةُ المتابعة) لا
   * يُجبر عليه، **وغيابُه لا يكتب `null` فوق قيمةٍ قائمة** — انظر
   * الإدراج.
   */
  backdropPath?: string | null;
  /**
   * 🆕 **«رسالتي فيها حرق» في الريفيو** (D-315، الهجرة ١٠٠) — إعلانُ
   * الكاتب لا استنتاجُنا (D-268)، **ويُكتب دائماً**: العَلَمُ جزءُ
   * الحفظ نفسِه، ومن حفظ بلا إعلانٍ فقد أسقطه.
   */
  hasSpoiler?: boolean;
  /** 🆕 T784 — صورُ الرأي: تُفحص هنا (`cleanReviewImages`)، **وغيابُها لا يكتب شيئاً** (D-152) */
  images?: unknown;
  /** 🆕 T914 — الشعورُ والشخصيّةُ ووقتُ المشاهدة والمنصّة (`core/ratingExtras`) — الغائبُ لا يُكتب */
  extras?: unknown;
}) {
  const images = input.images === undefined ? undefined : cleanReviewImages(input.images);
  const extras = cleanRatingExtras(input.extras);
  input = {
    ...input,
    tmdbId: intId(input.tmdbId),
    mediaType: asMediaType(input.mediaType),
    title: String(input.title ?? "").slice(0, 300),
    posterPath: safeImagePath(input.posterPath),
    backdropPath:
      input.backdropPath === undefined ? undefined : safeImagePath(input.backdropPath),
  };
  /* 🆕 T530 — ٤٠ في الدقيقة لا ٢٠: «بانتظار تقييمك» قائمةٌ يُقيَّم منها عملٌ كلَّ ثانيةٍ أو ثانيتين، والتقييمُ صفٌّ واحد */
  const { supabase, user } = await requireUser("rate", 40, 60_000);
  /* 🆕 T474 — لا تقييمَ ولا رأيَ لفيلمٍ لم يُعرض (والحذفُ مفتوحٌ: `deleteRating` بلا حارس) */
  if (input.mediaType === "movie") await assertMovieOut(input.tmdbId);

  const rating = Math.max(1, Math.min(10, Math.round(Number(input.rating) || 1)));
  /* 🆕 T924 («س٤٨ أ») — الحدُّ ما يُرى لا الرموز */
  const review = clampReview(input.review);

  /* 🆕 D-1467 — نعرف قبل الكتابة هل هذا أوّلُ تقييمٍ للعمل: المشاهدةُ تُستنتج من التقييم الأوّل وحدَه،
     فتعديلُ نصِّ الرأي لاحقاً لا يعيد مشاهدةً ألغاها صاحبُها بيده */
  const { data: before } = await supabase
    .from("ratings")
    .select("rating, review")
    .match({ user_id: user.id, tmdb_id: input.tmdbId, media_type: input.mediaType })
    .maybeSingle();

  const { error } = await supabase.from("ratings").upsert(
    {
      user_id: user.id,
      tmdb_id: input.tmdbId,
      media_type: input.mediaType,
      rating,
      review: review || null,
      title: input.title,
      poster_path: input.posterPath,
      /* **حقلٌ غائبٌ لا يُكتب** (D-152): إعادةُ حفظٍ من سطحٍ لا يملك
         الغلافَ تُبقي ما كتبه سطحٌ يملكه */
      ...(input.backdropPath !== undefined ? { backdrop_path: input.backdropPath } : {}),
      /* 🆕 D-315 — والعَلَمُ يُكتب دائماً: هو جزءُ الرأي لا زينتُه */
      has_spoiler: input.hasSpoiler === true,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,tmdb_id,media_type" },
  );
  if (error) fail(error);
  /* 🆕 T784 — **صورُ الرأي كتابةٌ ثانية** (حجّةُ T507 أدناه نفسُها): حفظُ الرأي لا يتعلّق بعمودٍ جديد — قبل الهجرة ٣٠٠ يُحفظ النصُّ
     والنجومُ، وخطأُ الصور وحدَه يُقال لصاحبه */
  if (images !== undefined) {
    const { error: imgError } = await supabase
      .from("ratings")
      .update({ images })
      .match({ user_id: user.id, tmdb_id: input.tmdbId, media_type: input.mediaType });
    if (imgError) fail(imgError);
  }
  /* 🆕 T507 — **كتابةُ رأيٍ جديدٍ بيده تجعله رأيَه في Loopz**: علامةُ «مستورد» (`imported_from`، هجرة ٢٥٨) تُمحى فيدخل حيث تدخل
     آراؤه. **وتغييرُ النجوم وحدها لا يمحوها** (مراجعةُ الوكيل الثاني، البند ٢): ورقةُ التقييم ترسل النصَّ نفسَه مع كلِّ حفظ، ومحوُها
     هنا كان سينشر رأياً عمرُه سنواتٌ في نشاط الأصدقاء وأعلى المجتمع و«أفضل الأسبوع». كتابةٌ ثانيةٌ لا حقلٌ في الأولى عمداً: قبل
     الهجرة لا عمود، وحقلٌ غائبٌ في الأولى كان سيُسقط كلَّ حفظِ تقييم — هنا يُتجاهل خطؤه */
  if (review && review !== String(before?.review ?? "").trim()) {
    await supabase
      .from("ratings")
      .update({ imported_from: null })
      .match({ user_id: user.id, tmdb_id: input.tmdbId, media_type: input.mediaType })
      .not("imported_from", "is", null);
    /* 🆕 T924 («س٤٧ أ») — من ذُكر بـ`@` في الرأي يُخبَر حين يتغيّر النصّ (مفتاحُ الدفع يمنع تكراره لمن أُخبر) */
    notifyReviewMentions(supabase, { actorId: user.id, text: review, tmdbId: input.tmdbId, mediaType: input.mediaType === "tv" ? "tv" : "movie" });
  }

  if (!before) await watchedFromRating(supabase, user.id, input);
  /* 🆕 T914 — بعد صفِّ المشاهدة (التقييمُ الأوّلُ يكتبه للتوّ) فيجد وقتُ المشاهدة صفَّه */
  try {
    await saveRatingExtras(supabase, user.id, { kind: "title", tmdbId: input.tmdbId, mediaType: input.mediaType === "tv" ? "tv" : "movie" }, extras);
  } catch (e) {
    fail(e as { message?: string });
  }
  /* 🆕 T713 — خلفيّةُ العمل للافتة الرأي في المجتمع تُخبّأ الآن بعد الردّ، فيظهر أوّلُ ظهورٍ له بغلافه */
  after(() => warmFeedBackdrop(input.mediaType, input.tmdbId));

  // التقييم يظهر في صفحة العمل وصفحتي العامة فقط — لا داعي لإبطال التطبيق كاملاً
  revalidatePath(`/${input.mediaType === "tv" ? "show" : "movie"}/${input.tmdbId}`);
  revalidatePath("/");
}

/**
 * 🆕 **D-1467 — من قيّم عملاً فقد شاهده** (طلبُ أحمد ١٩ أكتوبر: «عمر قاعد يقيم أعمال لكن ما يجي عنده أنه تابعها»).
 * كان التقييمُ يكتب صفَّ `ratings` وحدَه، فمن يقيّم من صفحة العمل أو منشورِ المجتمع دون ضغط «شاهدته» يبقى عملُه
 * «لم يُشاهَد» في المكتبة والإحصاء.
 *  - **الفيلم** → صفُّ `watched_movies`، و`ignoreDuplicates` لا تمسّ مشاهدةً قائمة ولا تاريخَها.
 *  - **المسلسل** → في المكتبة دائماً (`follow`)، **وتُعلَّم حلقاتُه المعروضة كلُّها إن لم يُشاهَد منها شيء** (`markShowWatched`)؛
 *    ومن شاهد بعضَها لا نختم عنه — قيّم وهو في منتصفه، والعدّادُ الصادقُ أهمُّ من الافتراض.
 * ⚖️ **أثرٌ لا شرط**: فشلُ أيٍّ من هذا (TMDB بطيء، سقفُ «bulk») لا يُفشل التقييمَ الذي كُتب فعلاً.
 */
async function watchedFromRating(
  supabase: Awaited<ReturnType<typeof requireUser>>["supabase"],
  userId: string,
  input: { tmdbId: number; mediaType: MediaType; title: string; posterPath: string | null },
) {
  try {
    if (input.mediaType === "movie") {
      /* المدّةُ لإحصاء الساعات — بمهلة ثانيتين ونصف كـ`genreIdsOf`، وغيابُها لا يمنع الصفّ */
      const m = await Promise.race([
        getMovie(input.tmdbId).catch(() => null),
        new Promise<null>((r) => setTimeout(() => r(null), 2500)),
      ]);
      const runtime = m?.runtime ? Math.round(m.runtime) : null;
      await supabase
        .from("watched_movies")
        .upsert(
          { user_id: userId, movie_tmdb_id: input.tmdbId, runtime },
          { onConflict: "user_id,movie_tmdb_id", ignoreDuplicates: true },
        );
      /* 🆕 D-1468 — والفيلمُ المشاهَدُ في المكتبة: الملفُّ الشخصيّ يعدّ صفوفَ `follows` لا `watched_movies` */
      await ensureMovieInLibrary(supabase, userId, input.tmdbId, {
        title: input.title,
        posterPath: input.posterPath,
      });
      revalidatePath("/stats");
      revalidatePath("/library");
      return;
    }
    await follow({ tmdbId: input.tmdbId, mediaType: "tv", title: input.title, posterPath: input.posterPath });
    const { count } = await supabase
      .from("watched_episodes")
      .select("episode_number", { count: "exact", head: true })
      .match({ user_id: userId, show_tmdb_id: input.tmdbId });
    if (count === 0) await markShowWatched(input.tmdbId);
  } catch {
    /* التقييمُ محفوظ؛ المشاهدةُ تُعلَّم يدويّاً إن فشلت هنا */
  }
}

export async function deleteRating(input: { tmdbId: number; mediaType: MediaType }) {
  input = { tmdbId: intId(input.tmdbId), mediaType: asMediaType(input.mediaType) };
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from("ratings").delete().match({
    user_id: user.id,
    tmdb_id: input.tmdbId,
    media_type: input.mediaType,
  });
  if (error) fail(error);
  revalidatePath(`/${input.mediaType === "tv" ? "show" : "movie"}/${input.tmdbId}`);
  revalidatePath("/");
}

// ================= متابعة المستخدمين =================

/**
 * المتابعة مع احترام الحساب الخاص (follow_requests.sql).
 *
 * الدالّة في القاعدة تقرأ `is_private` الهدف وتقرّر: الخاصّ طلبٌ معلّق،
 * والعامّ متابعةٌ فورية — وتُرجع أيّهما وقع فيعرف الزرّ حالته بلا قراءةٍ
 * ثانية. `followUser` القديمة تبقى للمسارات الداخلية التي لا تمرّ بالخاصّ.
 */
export async function requestOrFollowUser(
  targetId: string,
): Promise<"requested" | "following" | "noop"> {
  targetId = uuid(targetId);
  const { supabase, user } = await requireUser();
  if (targetId === user.id) throw new Error("لا يمكنك متابعة نفسك / You can't follow yourself");
  const { data, error } = await supabase.rpc("request_or_follow", { target: targetId });
  if (error) fail(error);
  /* 🆕 D-1305 — دفعٌ لمن تُوبع أو طُلب؛ مفتاحُ السجلّ يمنع رنّةً ثانيةً لمتابعةٍ تُلغى وتُعاد */
  if (data === "following" || data === "requested") {
    const kind = data === "following" ? "follow" : "request";
    notifySignal({ to: targetId, kind, actorId: user.id, dedupe: `${kind}:${user.id}:${targetId}` });
  }
  revalidatePath("/");
  revalidatePath("/u/[username]", "page");
  return (data as "requested" | "following" | "noop") ?? "noop";
}

/** سحبُ طلبي قبل قبوله — حذفُ صفٍّ أملكه (سياسة cancel or reject) */
export async function cancelFollowRequest(targetId: string) {
  targetId = uuid(targetId);
  const { supabase, user } = await requireUser();
  const { error } = await supabase
    .from("follow_requests")
    .delete()
    .match({ requester_id: user.id, target_id: targetId });
  if (error) fail(error);
  revalidatePath("/u/[username]", "page");
}

/** قبول طلبٍ وارد — definer يُنشئ صفَّ متابعة الطالب لي */
export async function acceptFollowRequest(requesterId: string) {
  requesterId = uuid(requesterId);
  const { supabase, user } = await requireUser();
  /* 🆕 T496 — **الطلبُ موجودٌ قبل القبول** (سياسةُ «read own follow requests» تريه للهدف): بلا طلبٍ لا إشعارَ «قبل طلبك» —
     والدالّةُ نفسُها لا تُنشئ متابعةً بلا طلبٍ من الهجرة ٢٥٥ */
  const { data: pending } = await supabase
    .from("follow_requests")
    .select("requester_id")
    .match({ requester_id: requesterId, target_id: user.id })
    .maybeSingle();
  const { error } = await supabase.rpc("accept_follow_request", { requester: requesterId });
  if (error) fail(error);
  if (pending) notifySignal({ to: requesterId, kind: "request_accepted", actorId: user.id, dedupe: `request_accepted:${user.id}:${requesterId}` });
  revalidatePath("/people");
  revalidatePath("/");
}

/** رفضُ طلبٍ وارد — حذفُ صفٍّ هدفُه أنا */
export async function rejectFollowRequest(requesterId: string) {
  requesterId = uuid(requesterId);
  const { supabase, user } = await requireUser();
  const { error } = await supabase
    .from("follow_requests")
    .delete()
    .match({ requester_id: requesterId, target_id: user.id });
  if (error) fail(error);
  revalidatePath("/people");
}

/** إزالةُ متابِعٍ لي — definer يحذف صفّاً لا أملكه (طلب المالك) */
export async function removeFollowerUser(followerId: string) {
  followerId = uuid(followerId);
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("remove_follower", { follower: followerId });
  if (error) fail(error);
  revalidatePath("/people");
  revalidatePath("/");
}

// ============================================================
//  متابعة الفنانين (person_follows.sql)
//
//  upsert لا insert: ضغطتان متسارعتان على الزرّ المتفائل لا تصنعان خطأ
//  مفتاحٍ مكرّر. والاسم والصورة يُحفظان مع الصفّ (D-048) كي يبقى مقروءاً
//  حين يسقط TMDB.
// ============================================================

export async function followArtist(input: {
  personId: number;
  name?: string | null;
  profilePath?: string | null;
}) {
  const personId = intId(input.personId);
  const { supabase, user } = await requireUser("follow-artist", 30, 60_000);
  const { error } = await supabase.from("person_follows").upsert(
    {
      user_id: user.id,
      person_id: personId,
      name: input.name ? String(input.name).slice(0, 200) : null,
      profile_path: safeImagePath(input.profilePath ?? null),
    },
    { onConflict: "user_id,person_id" },
  );
  if (error) fail(error);
  revalidatePath("/news");
}

export async function unfollowArtist(personId: number) {
  personId = intId(personId);
  const { supabase, user } = await requireUser();
  const { error } = await supabase
    .from("person_follows")
    .delete()
    .match({ user_id: user.id, person_id: personId });
  if (error) fail(error);
  revalidatePath("/news");
}

// ============================================================
//  الحظر والإبلاغ عن حساب (blocks.sql / user_reports.sql)
//
//  الفعلان جاران في قائمة الملف لكنّهما مختلفان: الحظر يحميك أنت —
//  definer واحد يقطع الرسائل من الطرفين ويفكّ المتابعة في الاتجاهين؛
//  والبلاغ يحمي غيرَك — صفٌّ يصل لصاحب التطبيق وحده ولا يعلم به أحد.
// ============================================================

/** حظرُ حساب — block_user يفكّ المتابعة في الاتجاهين ويغلق الرسائل */
export async function blockUser(targetId: string) {
  targetId = uuid(targetId);
  const { supabase, user } = await requireUser("block", 10, 60_000);
  if (user.id === targetId) return;
  const { error } = await supabase.rpc("block_user", { target: targetId });
  if (error) fail(error);
  revalidatePath("/people");
  revalidatePath("/");
}

/** رفعُ الحظر — حذفُ صفّك؛ لا تعود المتابعة تلقائياً (قرار blocks.sql) */
export async function unblockUser(targetId: string) {
  targetId = uuid(targetId);
  const { supabase, user } = await requireUser();
  const { error } = await supabase
    .from("blocks")
    .delete()
    .match({ blocker_id: user.id, blocked_id: targetId });
  if (error) fail(error);
  revalidatePath("/people");
}

/** قائمة من حظرتُهم — لقسم «المحظورون» في الإعدادات */
/**
 * نوع إشارة الجرس — ما ترجعه `my_signals` (D-125).
 *
 * **و`reply` خامسُها** (D-218، هجرة ٧١): **من رُدَّ عليه كان لا يعلم
 * أبداً، فتموت المحادثةُ عند دورها الأول.** وتغطّي الحالتين — ردٌّ على
 * رأيك وردٌّ على ردّك — **بنوعٍ واحد لأن الجملة واحدة**.
 *
 * ⚠️ **والشيفرةُ تسبق هجرتَها بلا ضرر:** قبل ٧١ لا يعود صفُّ `reply`
 * أصلاً، **فنوعٌ زائدٌ في الشيفرة لا يُظهر شيئاً** — والخطرُ المعاكس
 * (صفٌّ بنوعٍ لا تعرفه الواجهة) هو ما يُحرس منه في الرسم.
 */
export type SignalKind =
  | "follow"
  | "request"
  /** 🆕 **قبل طلبَ متابعتك** (الهجرة ٢٥٥، T496). يفتح ملفَّ من قبِل */
  | "request_accepted"
  /** 🆕 **منحك الاطلاعَ على مكتبته** (T496). يفتح ملفَّ المانح */
  | "library_grant"
  /** إعجابٌ بتعليقٍ فيه نصّ — 🆕 T496: والتقييمُ بالنجوم وحدها صار `like_rating` (الجملةُ «تقييمك» لا «تعليقك») */
  | "like_review"
  | "like_rating"
  | "like_activity"
  /** 🆕 T496 — **ردٌّ على ردّك** في تعليق غيرك (`reply` بقي للردّ على تعليقك)، ووجهتُه صفحةُ صاحب التعليق (`ownerId`) */
  | "reply_reply"
  /** 🆕 T496 — **أعجب بمشاركتك في نقاش** (`title_post_likes`). يفتح الغرفة */
  | "talk_like"
  /** 🆕 T496 — ردٌّ على ردّك في قائمة */
  | "list_reply_reply"
  | "reply"
  /**
   * **ردٌّ عليك داخل غرفة نقاش** (D-259، الهجرة ٧٩).
   *
   * ⚠️ **ونوعٌ سادسٌ لا عَلَمٌ على `reply`**: **النوعُ في هذا الجرس وجهةٌ
   * قبل أن يكون جملة** (D-218) — `reply` تفتح صفحةَ تعليقك (`/review/…`)
   * **وهذا يفتح الغرفة**. **ونوعٌ واحدٌ بوجهتين كان سيرسل نصفَ الإشعارات
   * إلى صفحةٍ لا يوجد فيها ما رُدَّ عليه** — وهو بعينه ما صحّحته D-257.
   */
  | "talk_reply"
  /**
   * 🆕 **قيّم أحدٌ قائمتَك أو كتب عنها** (الهجرة ١٠٦ — الخيطُ الثالث).
   *
   * **ونوعٌ سابعٌ لا `like_review` بعَلَم**: النوعُ في هذا الجرس **وجهةٌ
   * قبل أن يكون جملة** (D-218/D-259) — **وهذا وحدَه يفتح `/lists/<id>`**،
   * ولا `tmdb_id` له أصلاً. **ونوعٌ واحدٌ بوجهتين يرسل نصفَ الإشعارات
   * إلى صفحةٍ لا يوجد فيها ما أُشعِر به.**
   */
  | "list_review"
  /**
   * 🆕 **أعجبه رأيُك في قائمة** (الهجرة ١١٤ — دَينُ D-370 المعلَن).
   *
   * **ونوعٌ ثامنٌ لا `like_review` بعَلَم**: النوعُ هنا **وجهةٌ قبل أن
   * يكون جملة** (D-218/D-259) — `like_review` تعرف `tmdb_id` وتفتح صفحةَ
   * العمل، **وهذا لا `tmdb_id` له أصلاً ويفتح `/lists/<id>`**.
   */
  | "like_list_review"
  /**
   * 🆕 **ردَّ أحدٌ على رأيك في قائمة** (الهجرة ١١٤).
   *
   * **ويغطّي الحالتين — ردٌّ على رأيك وردٌّ على ردّك — بنوعٍ واحدٍ لأن
   * الجملةَ واحدةٌ والوجهةَ واحدة** (نصُّ `reply` في ٧١ حرفاً).
   */
  | "list_reply"
  /**
   * 🆕 **نسخ أحدٌ قائمتَك** (الهجرة ٢٣٣ — أحمد ٤ نوفمبر، ٣أ). يفتح قائمتي أنا (الأصل)، لا نسختَه الخاصّة.
   */
  | "list_copy"
  /** 🆕 **أعجب أحدٌ بقائمتك** (الهجرة ٢٤٩ — أحمد ١٩ نوفمبر، ٤أ). يفتح القائمة */
  | "list_like"
  /** 🆕 **دعاك أحدٌ إلى قائمةٍ مشتركة** (الهجرة ٢٣٤). يفتح القائمة وفوقها «قبول · لا شكراً» — وإن كانت خاصّة */
  | "list_invite"
  /** 🆕 T498 (الهجرة ٢٥٦) — حفظ قائمتك · جوابُ دعوتك · أخرجك من قائمة · ردٌّ على ردّك تحت خبر · ذكرك في ردٍّ أو قائمةٍ أو نقاش */
  | "list_save"
  | "list_invite_accepted"
  | "list_invite_declined"
  | "list_removed"
  | "news_reply"
  | "mention_reply"
  | "mention_list"
  | "mention_talk";

export interface Signal {
  kind: SignalKind;
  person: PersonLite;
  tmdbId: number | null;
  mediaType: "tv" | "movie" | null;
  title: string | null;
  at: string;
  isNew: boolean;
  /** 🆕 وجهةُ إشعار القائمة (الهجرة ١٠٦) — تغيب لكلِّ نوعٍ آخر */
  listId?: string | null;
  /** slug قائمةِ لوبز — الاسمُ يُترجَم عند العرض (D-328) */
  listSlug?: string | null;
  /** 🆕 T496 — صاحبُ التعليق الذي جرى فيه الردّ (`owner_id` في `my_signals_v2`) — وجهةُ «ردّ على ردّك» */
  ownerId?: string | null;
  /** 🆕 T498 — مفتاحُ خبر Loopz (`ref` في `my_signals_v3`) */
  ref?: string | null;
  /** 🆕 T509 — الردُّ أو المشاركةُ التي جرى فيها التفاعل (`item` في `my_signals_v4`) — الضغطةُ تفتح عليها */
  item?: string | null;
}

/**
 * أسطر الجرس — تُطلب عند فتح الورقة وحدها (**D-125**).
 *
 * الشارة تحمل رقماً من `getUnreadSignals` في كل صفحة؛ أما الأسماء
 * والعناوين فلا تُحمَّل إلا لمن فتح — نفس تقسيم `BlockedList`.
 */
export async function mySignals(): Promise<Signal[]> {
  const { supabase } = await requireUser();
  /* 🆕 T496 — `my_signals_v2` (الهجرة ٢٥٥) تزيد `owner_id`، و🆕 T498 `my_signals_v3` (٢٥٦) تزيد `ref`. **الكودُ يسبق الهجرة**:
     غيابُ الأحدث (PGRST202 · 42883) ⇐ الذي قبله، فلا يتعطّل الجرسُ بين الرفع والتشغيل */
  const missing = (e: { code?: string } | null) => !!e && (e.code === "PGRST202" || e.code === "42883");
  /* 🆕 T509 — و`my_signals_v4` (٢٥٩) تزيد `item` */
  /* 🆕 T811 — و`my_signals_v5` (٣٠٥) تزيد أنواعَ مراجعة الحلقة بالشكل نفسِه */
  /* 🆕 T951 — و`my_signals_v6` (٣٣١) تزيد «ذكرك في مراجعته» (`mention_review`) سطراً دائماً في الجرس — كان دفعاً وحدَه */
  let { data, error } = await supabase.rpc("my_signals_v6");
  if (missing(error)) ({ data, error } = await supabase.rpc("my_signals_v5"));
  if (missing(error)) ({ data, error } = await supabase.rpc("my_signals_v4"));
  if (missing(error)) ({ data, error } = await supabase.rpc("my_signals_v3"));
  if (missing(error)) ({ data, error } = await supabase.rpc("my_signals_v2"));
  if (missing(error)) ({ data, error } = await supabase.rpc("my_signals"));
  if (error) fail(error);
  const signals = ((data ?? []) as {
    kind: SignalKind;
    actor_id: string;
    nickname: string | null;
    username: string | null;
    avatar_url: string | null;
    hide_name: boolean | null;
    tmdb_id: number | null;
    media_type: "tv" | "movie" | null;
    title: string | null;
    at: string;
    is_new: boolean;
    /* 🆕 ذيلُ الهجرة ١٠٦ — يغيب قبلها فيُقرأ `null` (D-028) */
    list_id?: string | null;
    list_slug?: string | null;
    owner_id?: string | null;
    ref?: string | null;
    item?: string | null;
  }[]).map((r) => ({
    kind: r.kind,
    person: {
      id: r.actor_id,
      nickname: r.nickname,
      username: r.username,
      avatar_url: r.avatar_url,
      hide_name: r.hide_name,
    } as PersonLite,
    tmdbId: r.tmdb_id,
    mediaType: r.media_type,
    title: r.title,
    at: r.at,
    isNew: r.is_new,
    listId: r.list_id ?? null,
    listSlug: r.list_slug ?? null,
    ownerId: r.owner_id ?? null,
    ref: r.ref ?? null,
    item: r.item ?? null,
  }));
  /* 🆕 **والشخصُ متداخلٌ هنا** (D-773ب) — فالإلحاقُ يدخل `person` نفسَه */
  return withPersonIdentities(signals);
}

/** ختمُ «رأيتُ الجرس» — يُنادى مرّةً عند الفتح فتسقط الشارة */
export async function markSignalsSeen() {
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("mark_signals_seen");
  if (error) fail(error);
}

/**
 * ختمُ «رأيتُ خطّي» (D-149) — يُنادى **بعد** رسم الصفحة لا قبله.
 *
 * الترتيب هو المعنى كلّه: لو خُتم قبل الرسم لسقط علوُّ الجديد في نفس
 * الزيارة التي جاء ليُريها. فالزيارة الحالية تراه عالياً، والتالية تراه
 * في مكانه — «مرّة وحدة ثم تنزل».
 *
 * وفشلُه صامت: ختمٌ لم يُكتب يعني صفّاً يعلو مرّةً زائدة، وهو أرخص من
 * رسالة خطأ على شاشةٍ لم يطلب صاحبها شيئاً.
 */
/** عدّادُ ما وصل بعد ختمك (D-151) — رقمٌ لا أسطر، وصفرٌ صامتٌ عند أي خلل */
export async function newFeedCount(): Promise<number> {
  try {
    const { supabase } = await requireUser();
    const { data, error } = await supabase.rpc("new_feed_count");
    if (error) return 0;
    return Number(data ?? 0);
  } catch {
    return 0;
  }
}

export async function markFeedSeen() {
  try {
    const { supabase } = await requireUser();
    await supabase.rpc("mark_feed_seen");
  } catch {
    /* لا شيء — انظر أعلاه */
  }
}

export async function myBlocksList(): Promise<PersonLite[]> {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("my_blocks");
  if (error) fail(error);
  const rows = ((data ?? []) as { user_id: string; username: string | null; nickname: string | null; avatar_url: string | null; hide_name: boolean | null }[]).map((r) => ({
    id: r.user_id,
    username: r.username,
    nickname: r.nickname,
    avatar_url: r.avatar_url,
    hide_name: r.hide_name,
  })) as PersonLite[];
  return withIdentities(rows);
}

/** الإبلاغ عن حساب — كإبلاغ المراجعة: صامتٌ، مرّةٌ واحدة، سببٌ اختياريّ */
export async function reportUser(input: { targetId: string; reason?: string }) {
  const targetId = uuid(input.targetId);
  const { supabase, user } = await requireUser("report", 10, 60_000);
  if (user.id === targetId) return;
  const reason = (input.reason ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
  const { error } = await supabase.from("user_reports").upsert(
    { target_id: targetId, reporter_id: user.id, reason: reason || null },
    { onConflict: "target_id,reporter_id", ignoreDuplicates: true },
  );
  if (error) fail(error);
}

// ============================================================
//  المجتمعات (communities.sql)
// ============================================================

/* 🔴 **حُذف `createCommunity`** (D-306، نصُّ أحمد: «احنا حاذفين الكومينتي
   فالمفروض ما أحد يقدر يأسس كومينتي جديد») — **سقط قرّاؤه فسقط** (D-214).
   **⚠️ ودالّةُ `create_community` في القاعدة بابٌ ثانٍ ما زال مفتوحاً
   تقنيّاً** — **وإغلاقُه يمسّ ما هو خارج الإذن الدائم، فيُعرض على أحمد
   قبل تشغيله.** */

/** الانضمام: مباشرةً للعامّ، وطلبٌ للخاصّ — تُرجع أيّهما وقع */
export async function joinCommunity(id: string): Promise<"joined" | "requested" | "noop"> {
  id = uuid(id);
  const { supabase } = await requireUser("community", 20, 60_000);
  const { data, error } = await supabase.rpc("join_community", { p_community: id });
  if (error) fail(error);
  revalidatePath("/people");
  return (data as "joined" | "requested" | "noop") ?? "noop";
}

/** المغادرة — حذف عضويتي (المالك لا يغادر؛ يحذف مجتمعه) */
export async function leaveCommunity(id: string) {
  id = uuid(id);
  const { supabase, user } = await requireUser("community", 20, 60_000);
  const { error } = await supabase
    .from("community_members")
    .delete()
    .match({ community_id: id, user_id: user.id });
  if (error) fail(error);
  revalidatePath("/people");
}

/** سحبُ طلب انضمامي المعلّق لمجتمعٍ خاص */
export async function cancelCommunityRequest(id: string) {
  id = uuid(id);
  const { supabase, user } = await requireUser("community", 20, 60_000);
  const { error } = await supabase
    .from("community_join_requests")
    .delete()
    .match({ community_id: id, user_id: user.id });
  if (error) fail(error);
  revalidatePath("/people");
}

/** قبول طلب انضمام — المالك وحده (definer يتحقّق) */
export async function acceptCommunityRequest(communityId: string, userId: string) {
  communityId = uuid(communityId);
  userId = uuid(userId);
  const { supabase } = await requireUser("community", 30, 60_000);
  const { error } = await supabase.rpc("accept_join_request", {
    p_community: communityId,
    p_user: userId,
  });
  if (error) fail(error);
  revalidatePath("/people");
}

/** رفض طلب انضمام — سياسة الحذف تسمح للمالك */
export async function rejectCommunityRequest(communityId: string, userId: string) {
  communityId = uuid(communityId);
  userId = uuid(userId);
  const { supabase } = await requireUser("community", 30, 60_000);
  const { error } = await supabase
    .from("community_join_requests")
    .delete()
    .match({ community_id: communityId, user_id: userId });
  if (error) fail(error);
  revalidatePath("/people");
}

/** حذف مجتمعي — يفكّ العضويات والرسائل معه (on delete cascade) */
export async function deleteCommunity(id: string) {
  id = uuid(id);
  const { supabase, user } = await requireUser("community", 5, 60_000);
  const { error } = await supabase
    .from("communities")
    .delete()
    .match({ id, owner_id: user.id });
  if (error) fail(error);
  revalidatePath("/people");
}

/**
 * صورة المجتمع (هجرة 41) — يضعها المالك أو يمسحها.
 *
 * الرابط يمرّ على `safeImageUrl` كصورة الملف الشخصي تماماً: مخزننا وحده،
 * وإلا صار الملف العام منارةَ تسريب IP لخادمٍ غريب. والملكية تحرسها
 * سياسة «owner edits community» في SQL — الـmatch هنا صدقٌ مبكر لا حارس.
 */
export async function setCommunityPhoto(communityId: string, url: string | null) {
  communityId = uuid(communityId);
  const { supabase, user } = await requireUser("community", 10, 60_000);
  const clean = url === null ? null : safeImageUrl(url);
  if (url !== null && clean === null) throw new Error("رابط صورةٍ غير مقبول");
  const { error } = await supabase
    .from("communities")
    .update({ photo_url: clean })
    .match({ id: communityId, owner_id: user.id });
  if (error) fail(error);
  revalidatePath("/people");
}

/** رسالة في غرفة مجتمع — سياسة الإدراج تشترط العضوية */
export async function postCommunityMessage(communityId: string, body: string) {
  communityId = uuid(communityId);
  const clean = String(body ?? "").trim();
  if (clean.length < 1 || clean.length > 2000) {
    throw new Error("مدخل غير صالح / Invalid input");
  }
  const { supabase, user } = await requireUser("community-msg", 30, 60_000);
  const { error } = await supabase.from("community_messages").insert({
    community_id: communityId,
    author_id: user.id,
    body: clean,
  });
  if (error) fail(error);
  revalidatePath("/people");
}

/**
 * غرفة عملٍ عند أوّل اهتمام (D-140، هجرة 53) — تُرجع معرّف الغرفة.
 *
 * ⚠️ **ولا قارئَ لها في الواجهة اليوم** (D-398): بابُها كان
 * `TitleRoomLink` في صفحة العمل، **وسقط حين صار تبويبُ المجتمع خطَّ
 * الآراء والنقاش والأخبار.** **وتُركت حيّةً عمداً لا سهواً**: حذفُها
 * يعني أن غرفَ الأعمال لا تُولد أبداً بعد اليوم، **وذاك قرارُ مالكٍ لا
 * قرارُ تنظيف** — وهو بندٌ مفتوحٌ في `05_Todo.md`.
 *
 * **الاسم والملصق يُجلبان هنا على الخادم من TMDB، لا يُرسلهما العميل.**
 * غرفةُ العمل صفٌّ لا يملكه أحد ويراه كل الناس؛ ولو قَبِل الاسمَ من
 * المتصفّح لصار أوّلُ زائرٍ قادراً على تسمية غرفة «Interstellar» بما شاء
 * للأبد. النداءُ مخبّأٌ ساعةً في طبقة TMDB، ولا يقع إلا على من ضغط.
 */
export async function openTitleRoom(tmdbId: number, mediaType: "tv" | "movie") {
  const id = intId(tmdbId);
  const type = asMediaType(mediaType);
  const { supabase } = await requireUser("title-room", 10, 60_000);

  const { getTv, getMovie } = await import("@/lib/tmdb");
  let name = "";
  let poster: string | null = null;
  try {
    if (type === "tv") {
      const tv = await getTv(id);
      name = (tv.name ?? "").trim();
      poster = tv.poster_path;
    } else {
      const mv = await getMovie(id);
      name = (mv.title ?? "").trim();
      poster = mv.poster_path;
    }
  } catch {
    throw new Error("تعذّر جلب بيانات العمل / Could not load the title");
  }
  if (name.length < 2) throw new Error("تعذّر جلب بيانات العمل / Could not load the title");

  const { data, error } = await supabase.rpc("title_community", {
    p_tmdb: id,
    p_type: type,
    p_name: name,
    p_poster: poster ? `https://image.tmdb.org/t/p/w185${poster}` : null,
  });
  // 42883 = الدالّة غير موجودة — هجرة ٥٣ لم تُشغَّل بعد. جملةٌ عربية
  // للمستخدم لا رسالةَ Postgres (درس D-139).
  if (error) {
    if ((error as { code?: string }).code === "42883") {
      throw new Error("غرف الأعمال غير مفعّلة بعد / Title rooms are not enabled yet");
    }
    fail(error);
  }
  if (!data) throw new Error("تعذّر فتح الغرفة / Could not open the room");
  revalidatePath("/people");
  return data as string;
}

export async function followUser(targetId: string) {
  targetId = uuid(targetId);
  const { supabase, user } = await requireUser();
  if (targetId === user.id) throw new Error("لا يمكنك متابعة نفسك / You can't follow yourself");
  const { error } = await supabase
    .from("user_follows")
    .upsert({ follower_id: user.id, following_id: targetId }, { onConflict: "follower_id,following_id" });
  if (error) fail(error);
  notifySignal({ to: targetId, kind: "follow", actorId: user.id, dedupe: `follow:${user.id}:${targetId}` });
  // عدّادات المتابعة تظهر في الرئيسية وصفحات المستخدمين فقط
  revalidatePath("/");
  revalidatePath("/u/[username]", "page");
}

export async function unfollowUser(targetId: string) {
  targetId = uuid(targetId);
  const { supabase, user } = await requireUser();
  const { error } = await supabase
    .from("user_follows")
    .delete()
    .match({ follower_id: user.id, following_id: targetId });
  if (error) fail(error);
  revalidatePath("/");
  revalidatePath("/u/[username]", "page");
}

// ================= الأشخاص =================

/** بحث عن أشخاص — يمرّ عبر دالة SQL تُهرِّب أحرف البحث البديلة */
export async function findPeople(q: string) {
  await requireUser("search", 15, 10_000);
  const { searchPeople } = await import("@/lib/data");
  return searchPeople(String(q ?? "").slice(0, 50));
}

/**
 * ====== 🆕 D-1341 — خطوةُ «هذا أنت» وختمُ الترحيب (Phase 11-U · U0) ======
 *
 * 🔑 **الثلاثةُ تُعيد نتيجتَها ولا ترمي**: نصُّ خطأٍ يُرمى من فعل خادمٍ يُحجب في الإنتاج
 * («Minified React error #441» — درسُ D-1340)، والشاشةُ هنا تحتاج أن تعرف **أيَّ** علّةٍ وقعت
 * (مأخوذ · محجوز · قصير) لتقولها تحت الحقل.
 */
export type UsernameState = "free" | "taken" | "reserved" | "short" | "unknown";

/**
 * فحصُ الاسم وهو يُكتب — **مجاملةٌ لا حكم**: القاضي الفهرسُ الفريد عند الحفظ.
 * `unknown` (شبكةٌ سقطت · الدالّةُ لم تُنشأ بعد · حدُّ المعدّل) لا يقفل الزرّ: الحفظُ يحسم.
 */
export async function checkUsername(raw: string): Promise<UsernameState> {
  const name = cleanUsername(String(raw ?? ""));
  const issue = usernameIssue(name);
  try {
    const { supabase, user } = await requireUser("uname", 40, 60_000);
    if (issue === "short") return "short";
    if (issue === "reserved") {
      /* من يحمل اسماً محجوزاً أصلاً (حسابُ النظام) يُعاد له كما هو */
      const { data } = await supabase.from("profiles").select("username").eq("id", user.id).maybeSingle();
      return data?.username === name ? "free" : "reserved";
    }
    const { data, error } = await supabase.rpc("username_available", { p_username: name });
    if (error) return "unknown";
    return data === true ? "free" : "taken";
  } catch {
    return "unknown";
  }
}

/** حفظُ الاسم والصورة واسم المستخدم والأنواع من الترحيب — أوّلُ كتابةٍ في «يالله نبدأ» */
export async function saveWelcomeIdentity(input: {
  nickname: string;
  username: string;
  avatarUrl: string | null;
  favoriteGenres: number[];
}): Promise<{ ok: true } | { ok: false; reason: "short" | "reserved" | "taken" | "failed" }> {
  const name = cleanUsername(String(input?.username ?? ""));
  if (name.length < 3) return { ok: false, reason: "short" };
  try {
    await updateProfile({
      nickname: String(input?.nickname ?? ""),
      username: name,
      avatarUrl: input?.avatarUrl ?? null,
      favoriteGenres: Array.isArray(input?.favoriteGenres) ? input.favoriteGenres : [],
    });
    return { ok: true };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    /* `updateProfile` يقول الجملةَ نفسَها للمحجوز وللمأخوذ (23505) — وللعضو المعنى واحد */
    if (msg.includes("Username is taken")) return { ok: false, reason: isReservedUsername(name) ? "reserved" : "taken" };
    console.error("[action] saveWelcomeIdentity", msg || "unknown");
    return { ok: false, reason: "failed" };
  }
}

/**
 * ختمُ «أتمّ الترحيب» — **آخرُ سطرٍ في الترحيب، والقاعدةُ تتحقّق بنفسها** (`complete_onboarding`،
 * الهجرة ١٩٧): اسمُ مستخدمٍ مختار وعملٌ واحدٌ على الأقلّ. فشلُها يُقال للعضو ولا يُبتلع — من لم
 * يُختم يعيده الحارسُ إلى الترحيب، وشاشةٌ تقول «تمّ» ثمّ تعود بصاحبها كذبةٌ.
 */
export async function completeOnboarding(): Promise<
  { ok: true } | { ok: false; reason: "username" | "titles" | "failed" }
> {
  try {
    const { supabase } = await requireUser("profile", 10, 60_000);
    const { error } = await supabase.rpc("complete_onboarding");
    if (error) {
      if (error.message?.includes("welcome_username_missing")) return { ok: false, reason: "username" };
      if (error.message?.includes("welcome_titles_missing")) return { ok: false, reason: "titles" };
      console.error("[action] completeOnboarding", error.code, error.message);
      return { ok: false, reason: "failed" };
    }
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (e) {
    console.error("[action] completeOnboarding: gate", e instanceof Error ? e.message : "unknown");
    return { ok: false, reason: "failed" };
  }
}

/**
 * «أشخاص لمتابعتهم» لشاشة التهيئة (D-126).
 *
 * البذرة تُمرَّر من العميل لأن المتابعات لم تُكتب بعد: شاشة الانضمام
 * تحفظ كل شيء في خطوتها الأخيرة، فقراءة المكتبة هنا تقرأ فراغاً. والحدّ
 * والتصفية كلّها في `people_to_follow` — هذا غلافُ إذنٍ لا منطق.
 */
export async function suggestPeople(seedIds: number[], want = 6, seedKeys?: string[]) {
  await requireUser("search", 15, 10_000);
  const { getPeopleToFollow } = await import("@/lib/data");
  const seeds = (Array.isArray(seedIds) ? seedIds : [])
    .map((n) => Number(n))
    .filter((n) => Number.isFinite(n) && n > 0)
    .slice(0, 40);
  /* 🆕 T731 — المفاتيحُ (رقمٌ + نوع) تُنقّى هنا قبل SQL، والدالّةُ تُعيد التنقيةَ بنمطها نفسِه — العميلُ لا يُصدَّق */
  const keys = Array.isArray(seedKeys)
    ? [...new Set(seedKeys.filter((k) => typeof k === "string" && /^(tv|movie)-[0-9]{1,9}$/.test(k)))].slice(0, 60)
    : null;
  return getPeopleToFollow(seeds.length ? seeds : null, want, keys);
}

/**
 * يطبّق اختيارات شاشة الانضمام.
 *
 * «شفته كامل» ليس مجرّد وسم: للفيلم يُسجَّل كمشاهَد، وللمسلسل تُؤشَّر كل
 * حلقاته المعروضة فعلاً — وإلا كانت الخطوة الثانية زينة بلا أثر.
 */
export async function applyOnboardingProgress(
  items: {
    tmdbId: number;
    mediaType: MediaType;
    progress: "none" | "some" | "done";
    /** 🆕 D-1347 — «بدأته» مع موضع: آخرُ حلقةٍ شاهدها (ورقةُ المواسم في الترحيب الأصليّ). غيابُه = «بدأته فقط» */
    upTo?: { season: number; episode: number } | null;
  }[],
) {
  items = (items ?? []).slice(0, 24).map((it) => {
    const progress = it.progress === "done" ? "done" : it.progress === "some" ? "some" : "none";
    return {
      tmdbId: intId(it.tmdbId),
      mediaType: asMediaType(it.mediaType),
      progress,
      upTo:
        progress === "some" && it.upTo && asMediaType(it.mediaType) === "tv"
          ? { season: intIn(it.upTo.season, 1, 1000), episode: intIn(it.upTo.episode, 1, 20_000) }
          : null,
    };
  });
  const { supabase, user } = await requireUser("bulk", 8, 60_000);
  const { getTv, getSeason } = await import("@/lib/tmdb");
  const { airedPerSeason, firstEpisodeOf } = await import("@/core/progress");

  const done = items.filter((it) => it.progress === "done");

  /* 🆕 D-1342 — **«بدأته» يكتب «ابدأ»** (تسجيلُ أحمد ١٠ أكتوبر: اختار «بدأته» لـBreaking Bad فهبط في «للمشاهدة»؛
     وقرارُه: «يدخل اكمل المشاهدة»). كان الخيارُ يُعرض ولا يكتب شيئاً — هذه الدالّةُ لم تعرف إلّا «شاهدته كاملاً».
     الحالةُ القائمةُ نفسُها التي يكتبها زرُّ «ابدأ» (`setWatchState`، D-1280): مسلسلٌ بلا حلقةٍ مشاهَدة يدخل
     «تابِع المشاهدة» — **ولا حلقةَ تُعلَّم**: لم يقل أيَّها شاهد. **للمسلسلات وحدَها** (قرارُ D-1280: الفيلمُ بلا
     حلقات فلا بدءَ له). والصفوفُ في المكتبة قبل هذا النداء (`follow` يسبقه في الترحيب)؛ ما ليس فيها لا يُنشأ. */
  const started = items.filter((it) => it.progress === "some" && it.mediaType === "tv").map((it) => it.tmdbId);
  if (started.length) {
    try {
      await supabase
        .from("follows")
        .update({ watch_state: "started" })
        .eq("user_id", user.id)
        .eq("media_type", "tv")
        .in("tmdb_id", started);
    } catch {
      // التقدّمُ اختياريّ — المتابعةُ نفسُها نجحت
    }
  }

  /* الأفلام كلُّها upsert واحد لا رحلةً لكلِّ فيلم: الصفوفُ مستقلّة
     والمفتاحُ فريد، فالدفعةُ تكافئ الأفراد أثراً وتوفّر الرحلات. */
  const movieRows = done
    .filter((it) => it.mediaType === "movie")
    .map((it) => ({ user_id: user.id, movie_tmdb_id: it.tmdbId, runtime: null }));
  if (movieRows.length) {
    await supabase
      .from("watched_movies")
      .upsert(movieRows, { onConflict: "user_id,movie_tmdb_id" });
  }

  /* المسلسلاتُ كانت تسلسلاً خالصاً: ٢٤ عملاً في كلٍّ منها `getTv` ثم
     `getSeason` **لكلِّ موسمٍ على حدة** — مئتا رحلة TMDB متعاقبة تجعل
     شاشةَ الانضمام تنتظر دقائق. الآن مواسمُ المسلسل تُجلب معاً،
     والمسلسلاتُ خمسةً خمسة (سقفُ تهذيبٍ لنقطة TMDB لا سقفُ صحّة —
     الأفعال upsert مستقلّة). وفشلُ الواحد لا يوقف البقيّة كما كان. */
  /* 🆕 D-1347 — **«بدأته» مع موضعٍ يكتب حلقاتِه** (قرارُ أحمد ١٠ أكتوبر: «يظهر له المواسم والحلقات»): ما قبل موسمِ
     الموضع كاملاً، وموسمُه حتى حلقتِه. **الطريقُ نفسُه الذي يكتب «شاهدته كاملاً»** — القاعدتان (`airedPerSeason` ·
     `firstEpisodeOf`) والدفعاتُ ومدّةُ الحلقة — بسقفٍ يُقصّ عنده؛ لا كاتبَ ثانٍ يفترق عنه. والحالةُ `started` كُتبت
     أعلاه فيبقى العملُ في «تابِع المشاهدة» ولو لم تُكتب حلقة (موضعٌ خارج ما عُرض ⇒ يُقصّ على ما عُرض). */
  const shows = items.filter((it) => it.mediaType === "tv" && (it.progress === "done" || it.upTo));
  const SHOWS_AT_ONCE = 5;
  for (let s = 0; s < shows.length; s += SHOWS_AT_ONCE) {
    await Promise.all(
      shows.slice(s, s + SHOWS_AT_ONCE).map(async (it) => {
        try {
          const tv = await getTv(it.tmdbId);
          const aired = airedPerSeason(tv);
          /* 🔴 🆕 بقيّةُ D-603 (انكشفت يومَ الهجرة ١٣٣): الاستيرادُ
             كان يكتب من ١ في كلِّ موسم — ففي العمل المطلق كان سيزرع
             أشباحاً نسبيّةً بسلالة صفوف خالد بعينها */
          const firstOf = firstEpisodeOf(tv);
          const cap = it.upTo;
          const seasons = [...aired].filter(([season, count]) => count > 0 && (!cap || season <= cap.season));
          const details = await Promise.all(
            seasons.map(([season]) => getSeason(it.tmdbId, season).catch(() => null)),
          );

          const rows: {
            user_id: string;
            show_tmdb_id: number;
            season_number: number;
            episode_number: number;
            runtime: number | null;
          }[] = [];
          seasons.forEach(([season, count], i) => {
            const detail = details[i];
            const first = firstOf.get(season) ?? 1;
            for (let k = 0; k < count; k++) {
              /* رقمُ النافذة الحقيقيّ — وتفاصيلُ الموسم في TMDB تحمل
                 الأرقامَ نفسَها فبحثُ مدّة الحلقة يصيب في الحالين */
              const e = first + k;
              if (cap && season === cap.season && e > cap.episode) break;
              const ep = detail?.episodes.find((x) => x.episode_number === e);
              rows.push({
                user_id: user.id,
                show_tmdb_id: it.tmdbId,
                season_number: season,
                episode_number: e,
                runtime: ep?.runtime ?? tv.episode_run_time?.[0] ?? null,
              });
            }
          });

          // دفعات حتى لا يُرفض الطلب لضخامته
          for (let i = 0; i < rows.length; i += 500) {
            await supabase.from("watched_episodes").upsert(rows.slice(i, i + 500), {
              onConflict: "user_id,show_tmdb_id,season_number,episode_number",
            });
          }
        } catch {
          // مسلسل واحد فشل لا يوقف البقية
        }
      }),
    );
  }

  revalidatePath("/");
  revalidatePath("/library");
}

// ============================================================
//  القوائم الشخصية
// ============================================================

/** وصفٌ قصير: سطرٌ واحد بلا أسطر جديدة، ١٢٠ حرفاً سقفاً في الكود وفي SQL */
function subtitleOf(v: unknown): string | null {
  const clean = String(v ?? "").replace(/\s+/g, " ").trim().slice(0, 120);
  return clean || null;
}

export async function createList(
  name: string,
  isPublic = false,
  subtitle?: string | null,
): Promise<string | null> {
  const clean = String(name ?? "").trim().slice(0, 60);
  if (!clean) throw new Error("empty name");
  const { supabase, user } = await requireUser("list", 10, 60_000);

  // سقف معقول: يمنع إنشاء آلاف القوائم بحلقة برمجية
  const { count } = await supabase
    .from("user_lists")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id);
  if ((count ?? 0) >= 50) throw new Error("too many lists");

  const { data, error } = await supabase
    .from("user_lists")
    .insert({ user_id: user.id, name: clean, is_public: !!isPublic, subtitle: subtitleOf(subtitle) })
    .select("id")
    .single();
  if (error) fail(error);

  revalidatePath("/lists");
  return data?.id ?? null;
}

/**
 * تعديل هويّة القائمة: الاسم والإعلان والوصف.
 *
 * `subtitle` غير مُمرَّرة تعني «لا تلمسه» لا «امحه»: زرّ معلنة/خاصة يستدعي
 * هذه الدالّة بثلاث وسائط فقط، ولو كان الغياب محواً لضاع وصف القائمة مع كل
 * تبديلٍ للإعلان. التمرير الصريح بسلسلةٍ فارغة هو المحو.
 */
/**
 * 🆕 **إنشاءُ قائمةٍ ذكيّة** (D-823 · الهجرة ١٦١) — **قائمةٌ شرطُها في
 * صفِّها تملأ نفسَها من كتالوج Loopz.**
 *
 * 🔑 **وبابُها «اكتشف» لا شاشةُ القوائم**: **الشرطُ يُبنى حيث تُبنى
 * الفلاتر** — **وشاشةُ إنشاءٍ تسأل عن نوعٍ ولغةٍ وسنةٍ هي ورقةُ فلاترَ
 * ثانيةٌ بلغةٍ ثانية** (D-145).
 *
 * ⚖️ كانت بلس (D-819/D-821) — **صارت مجّانيّةً للجميع في T450** (انظر السطرَ أدناه).
 * ⚠️ **والشرطُ يُطهَّر في الخادم**: **العميلُ يُقترح والخادمُ يقرّر.**
 */
export async function createSmartList(
  name: string,
  rule: unknown,
  /** 🆕 D-876: **مصدرُ الشرط** — `catalog` من اكتشف، و`library` من ورقة أدوات المكتبة */
  source: "catalog" | "library" = "catalog",
): Promise<{ id: string | null; needsPlus?: true }> {
  const clean = String(name ?? "").trim().slice(0, 60);
  if (!clean) throw new Error("empty name");
  const { sanitizeRule, isRuleSource } = await import("@/lib/smartLists");
  if (!isRuleSource(source)) throw new Error("bad source");
  const clean_rule = sanitizeRule(rule, source);
  /* 🔴 **وقائمةٌ ذكيّةٌ بلا شرطٍ فارغةٌ إلى الأبد** — **والقاعدةُ تمنعها
     في القاعدة (١٦١)، وهذا حارسُها قبل أن تصل إليها** (D-636). */
  if (!clean_rule) throw new Error("empty rule");

  const { supabase, user } = await requireUser("list", 10, 60_000);
  /* 🆕 T450 — **مجّانيّةٌ للجميع** (أحمد ١٩ نوفمبر: «القوائم الذكية ابغاها تسير بدون اشتراك») — سقط حارسُ بلس
     هنا وفي تعديل الشرط والمعاينة. ونوعُ الردّ يبقى يحمل `needsPlus` الاختياريّ: نسخُ التطبيق القديمة تقرؤه. */

  const { count } = await supabase
    .from("user_lists")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id);
  if ((count ?? 0) >= 50) throw new Error("too many lists");

  const { data, error } = await supabase
    .from("user_lists")
    .insert({
      user_id: user.id,
      name: clean,
      is_public: false,
      kind: "smart",
      rule: clean_rule,
      /* **والمصدرُ يُخزَّن مع الشرط** — **وكلاهما مبنيٌّ منذ D-876**: الكتالوجُ
         من اكتشف والمكتبةُ من ورقة أدواتها، **وقارئُ الصفحة يفرّق بهما.** */
      rule_source: source,
    })
    .select("id")
    .single();
  if (error) fail(error);

  revalidatePath("/lists");
  revalidatePath("/library");
  return { id: data?.id ?? null };
}

/**
 * 🆕 **تعديلُ شرط القائمة الذكيّة** (D-875 — سدادُ دَين D-823: «لا
 * تعديلَ لشرط القائمة الذكيّة بعد إنشائها — يُعاد إنشاؤها»).
 *
 * 🔑 **ومن الباب نفسِه**: **الشرطُ يُعدَّل حيث بُني — في «اكتشف»**
 * (نصُّ `ListDetail`: «من أراد تعديله يعدّله حيث بُني»)، **والرابطُ
 * يحمل `edit=<id>` فيصير زرُّ «قائمة ذكيّة» زرَّ «حدِّث «الاسم»».**
 * **ولا ورقةَ تعديلٍ ثانية** (D-145).
 *
 * ⚖️ كانت بلس كالإنشاء (D-819/D-821) — **مجّانيّةٌ منذ T450**. **والمنحُ
 * `update (rule, rule_source)` قائمٌ منذ الهجرة ١٦١** — **كُتب يومَها
 * لهذا اليوم.** ⚠️ **و`rule_source` لا يُمسّ**: **الشرطُ يتبدّل ومصدرُه
 * لا** — قائمةُ كتالوجٍ تبقى قائمةَ كتالوج.
 */
export async function updateSmartListRule(
  listId: string,
  rule: unknown,
  /** 🆕 T454 — صفحةُ التعديل ترسل الشرطَ كاملاً (الإخفاءُ والترتيبُ معه أو غيابُهما مقصود) فلا يُدمج بالقديم */
  full = false,
): Promise<{ ok: boolean; needsPlus?: true }> {
  listId = uuid(listId);
  const { sanitizeRule, isRuleSource } = await import("@/lib/smartLists");

  const { supabase, user } = await requireUser("list", 10, 60_000);
  /* 🆕 T450 — بلا حارس بلس (القائمةُ الذكيّة مجّانيّة) */

  /* 🆕 **المصدرُ يُقرأ من الصفِّ لا من العميل** (D-876): **الشرطُ يتبدّل
     ومصدرُه لا** — **وقائمةُ مكتبةٍ تُطهَّر بمفردات المكتبة** ولو أرسل
     العميلُ غيرَها. */
  const { data: row } = await supabase
    .from("user_lists")
    .select("rule_source, rule")
    .eq("id", listId)
    .eq("user_id", user.id)
    .eq("kind", "smart")
    .maybeSingle();
  if (!row) throw new Error("not your smart list");
  const source = isRuleSource(row.rule_source) ? row.rule_source : "catalog";
  /* 🆕 T450 — **الإخفاءُ والترتيبُ يبقيان** حين يأتي الشرطُ الجديد بلا ذكرهما: بابُ التعديل في «اكتشف» يحمل الفلاترَ
     وحدَها، **فتحديثُ النوع لا يمحو «أخفِ ما شاهدته» الذي اختير في صفحة الإنشاء.** */
  const prev = (row.rule && typeof row.rule === "object" ? row.rule : {}) as Record<string, unknown>;
  const incoming = (rule && typeof rule === "object" && !Array.isArray(rule) ? rule : {}) as Record<string, unknown>;
  const keep: Record<string, unknown> = {};
  if (!full) for (const k of ["hide", "sort"]) if (incoming[k] === undefined && prev[k] !== undefined) keep[k] = prev[k];
  const clean_rule = sanitizeRule({ ...incoming, ...keep }, source);
  if (!clean_rule) throw new Error("empty rule");

  const { error, count } = await supabase
    .from("user_lists")
    .update({ rule: clean_rule }, { count: "exact" })
    .eq("id", listId)
    .eq("user_id", user.id)
    .eq("kind", "smart");
  if (error) fail(error);
  /* **صفرُ صفٍّ = ليست قائمتَه أو ليست ذكيّة** — **ويُقال لا يُبتلع** */
  if (!count) throw new Error("not your smart list");

  revalidatePath(`/lists/${listId}`);
  revalidatePath("/lists");
  return { ok: true };
}

/**
 * 🆕 T450 — **معاينةُ القائمة الذكيّة قبل إنشائها** (صفحةُ «قائمة جديدة»: «ترى ما ستحصل عليه قبل أن تنشئها»).
 *
 * 🔑 **القارئُ نفسُه الذي تُفتح به القائمةُ بعد إنشائها** (`evaluateSmartRule`) — فالمعاينةُ وعدٌ يُوفى بحرفه
 * (D-145). ويُطهَّر الشرطُ هنا كما يُطهَّر عند الحفظ. **والفشلُ فراغٌ لا خطأ** (TMDB خارجُنا).
 * والعددُ عددُ ما تحمله القائمةُ فعلاً (سقفُها عددُ الشرط — `smartLimit`، وستّون لشرطٍ قديمٍ بلا عدد)، والملصقاتُ أوّلُ أربعٍ وعشرين منها.
 */
export async function previewSmartList(
  rule: unknown,
  source: "catalog" | "library" = "catalog",
): Promise<{ items: { id: number; kind: "tv" | "movie"; title: string; poster_path: string | null }[]; count: number }> {
  const { sanitizeRule, isRuleSource, smartLimit } = await import("@/lib/smartLists");
  if (!isRuleSource(source)) throw new Error("bad source");
  await requireUser("preview", 40, 60_000);
  const clean = sanitizeRule(rule, source);
  if (!clean) return { items: [], count: 0 };
  const { evaluateSmartRule } = await import("@/lib/listItems");
  const { getLocale } = await import("@/lib/locale");
  try {
    const rows = await evaluateSmartRule(clean, source, await getLocale(), smartLimit(clean));
    return {
      items: rows.slice(0, 24).map((r) => ({ id: r.tmdb_id, kind: r.media_type, title: r.title ?? "", poster_path: r.poster_path })),
      count: rows.length,
    };
  } catch {
    return { items: [], count: 0 };
  }
}

/**
 * 🆕 T454 — **اختيارُ «قائمة جديدة» من الكتالوج كلِّه** (أحمد: «نيو ليست ف اكتشف ما يظهر فيها الا اعمال المكتبة
 * وذا خطأ … ف اكتشف كل شيء يظهر»). مصدرُه رقاقةٌ (الأشهر · الأعلى تقييماً · الأحدث) وفلاترُه النوعُ والتصنيفُ والحقبةُ
 * والتقييم — **والقارئُ قارئُ القائمة الذكيّة نفسُه** (`evaluateSmartRule`): الشرطُ هنا شرطٌ لحظيٌّ لا يُخزَّن.
 * والبحثُ (`q`) يمرّ على الفلاتر نفسِها في الخادم، فلا يظهر مسلسلٌ ومختارُك «أفلام».
 * `n` يكبر بـ«المزيد» حتى ١٢٠، و`more` يقول هل بقي شيء.
 */
export async function catalogPicker(input: {
  src?: string;
  type?: string;
  g?: string;
  era?: string;
  rate?: string;
  q?: string;
  n?: number;
}): Promise<{ items: { id: number; kind: "tv" | "movie"; title: string; poster_path: string | null }[]; more: boolean }> {
  await requireUser("preview", 60, 60_000);
  const n = Math.min(120, Math.max(20, Math.floor(Number(input.n) || 40)));
  const type = input.type === "movie" || input.type === "tv" ? input.type : input.type === "anime" ? "all" : "movie,tv,all";
  const { getLocale } = await import("@/lib/locale");
  const locale = await getLocale();
  const q = String(input.q ?? "").trim().slice(0, 80);
  try {
    if (q.length >= 2) {
      const { searchMulti, titleOf, dropExplicitAnime } = await import("@/lib/tmdb");
      const { BROWSE_GENRES, BROWSE_ERAS } = await import("@/core/browse");
      const genre = input.g ? BROWSE_GENRES.find((g) => g.slug === input.g) : null;
      const era = input.era ? BROWSE_ERAS.find((e) => e.slug === input.era) : null;
      const yFrom = era?.from ? Number(era.from.slice(0, 4)) : null;
      const yTo = era?.to ? Number(era.to.slice(0, 4)) : null;
      const minRate = input.rate ? Number(input.rate) : null;
      /* البحثُ يمرّ على منع الأنمي الفاضح أيضاً — لا يُضاف بالبحث ما لا يُعرض في الصفوف */
      const rows = (await dropExplicitAnime(await searchMulti(q))).filter((r) => {
        const kind = r.media_type === "tv" ? "tv" : "movie";
        /* الأنمي: رسومٌ (١٦) يابانيّةُ المنشأ أو اللغة — تعريفُ صفوف «اكتشف» نفسُه */
        const anime = (r.genre_ids ?? []).includes(16) && ((r.origin_country ?? []).includes("JP") || r.original_language === "ja");
        if (type === "movie" && kind !== "movie") return false;
        if (type === "tv" && (kind !== "tv" || anime)) return false;
        if (type === "all" && !anime) return false;
        if (genre && !(kind === "tv" ? genre.tv : genre.movie).some((id) => (r.genre_ids ?? []).includes(id))) return false;
        const year = Number((r.release_date || r.first_air_date || "").slice(0, 4)) || null;
        if (era && (year === null || (yFrom !== null && year < yFrom) || (yTo !== null && year > yTo))) return false;
        if (minRate !== null && (r.vote_average ?? 0) < minRate) return false;
        return true;
      });
      return {
        items: rows.slice(0, n).map((r) => ({ id: r.id, kind: r.media_type === "tv" ? "tv" : "movie", title: titleOf(r) || "", poster_path: r.poster_path ?? null })),
        more: false,
      };
    }
    const { sanitizeRule } = await import("@/lib/smartLists");
    const { evaluateSmartRule } = await import("@/lib/listItems");
    const clean = sanitizeRule(
      { type, g: input.g, era: input.era, rate: input.rate, sort: input.src === "rate" ? "rate" : input.src === "new" ? "new" : undefined },
      "catalog",
    );
    if (!clean) return { items: [], more: false };
    /* هامشُ عشرين: الحراسُ (الأطفال · اللغاتُ المستبعدة · الأنمي الفاضح) تُسقط صفوفاً، و«المزيد» لا يختفي وتحته المزيد */
    const rows = await evaluateSmartRule(clean, "catalog", locale, n + 20);
    return {
      items: rows.slice(0, n).map((r) => ({ id: r.tmdb_id, kind: r.media_type, title: r.title ?? "", poster_path: r.poster_path })),
      more: rows.length > n && n < 120,
    };
  } catch {
    return { items: [], more: false };
  }
}

/**
 * 🆕 T450 — **إنشاءُ قائمةٍ بأعمالها وتفاصيلها في نداءٍ واحد** (صفحةُ «قائمة جديدة»، الخطوة الثانية).
 *
 * كان الإنشاءُ اسماً وحدَه ثمّ عملاً عملاً من صفحة القائمة (أحمد: «تعب يقعد يكتب عمل عمل»). الآن الاسمُ والوصفُ
 * والنوعُ والإعلانُ وقائمةُ التشغيل والأعمالُ المختارةُ تُكتب معاً. **ولا دمجَ بالاسم** (خلافَ `upsertListWithItems`):
 * من ضغط «أنشئ» يريد قائمةً جديدة، وقائمةٌ قديمةٌ تبتلع اختيارَه بصمتٍ مفاجأة (D-217).
 * والقائمةُ المرتّبةُ وترتيبُ المشاهدة يحفظان ترتيبَ الاختيار نفسَه (`sort_order`).
 */
export async function createListFull(input: {
  name: string;
  subtitle?: string | null;
  isPublic: boolean;
  kind: string;
  playlist: boolean;
  items: { tmdbId: number; mediaType: MediaType; title: string; posterPath: string | null }[];
}): Promise<{ id: string }> {
  const name = String(input?.name ?? "").trim().slice(0, 60);
  if (!name) throw new Error("empty name");
  const kind = ["regular", "ranked", "watch_order"].includes(String(input.kind)) ? String(input.kind) : "regular";
  const seen = new Set<string>();
  const items = (Array.isArray(input.items) ? input.items : [])
    .map((r) => ({
      tmdbId: intId(r.tmdbId),
      mediaType: asMediaType(r.mediaType),
      title: String(r.title ?? "").slice(0, 300),
      posterPath: safeImagePath(r.posterPath),
    }))
    .filter((r) => {
      const k = `${r.mediaType}-${r.tmdbId}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, 300);

  const { supabase, user } = await requireUser("list", 10, 60_000);
  const { count } = await supabase
    .from("user_lists")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id);
  if ((count ?? 0) >= 50) throw new Error("too many lists");

  const { data, error } = await supabase
    .from("user_lists")
    .insert({
      user_id: user.id,
      name,
      is_public: !!input.isPublic,
      subtitle: subtitleOf(input.subtitle),
      kind,
      is_playlist: !!input.playlist,
    })
    .select("id")
    .single();
  if (error) fail(error);
  const listId = data!.id as string;

  if (items.length) {
    const ordered = kind !== "regular";
    const { error: e2 } = await supabase.from("user_list_items").upsert(
      items.map((it, i) => ({
        list_id: listId,
        tmdb_id: it.tmdbId,
        media_type: it.mediaType,
        title: it.title,
        poster_path: it.posterPath,
        ...(ordered ? { sort_order: i } : {}),
      })),
      { onConflict: "list_id,tmdb_id,media_type", ignoreDuplicates: true },
    );
    /* فشلُ الأعمال **يُرجع الإنشاءَ كلَّه**: قائمةٌ فارغةٌ تبقى ثمّ يعيد صاحبُها المحاولةَ فتولد ثانيةٌ باسمها — نسختان */
    if (e2) {
      await supabase.from("user_lists").delete().eq("id", listId);
      fail(e2);
    }
  }

  revalidatePath("/lists");
  revalidatePath("/library");
  revalidatePath(`/lists/${listId}`);
  if (input.playlist) revalidatePath("/");
  return { id: listId };
}

/**
 * 🆕 T450 — **إضافةُ دفعةٍ إلى قائمةٍ قائمة** — زرُّ «أضف أعمالاً» في صفحة القائمة يفتح الاختيارَ نفسَه بالملصقات.
 * الإدراجُ يتجاهل الموجود (`ignoreDuplicates`) كـ`toggleInList`، **والملكيّةُ والعضويّةُ تحرسهما سياساتُ الجدول**
 * (صاحبُها وأعضاءُ القائمة المشتركة — ٢٣٤)، فلا شرطَ ثانٍ هنا. وما يُضاف إلى قائمةٍ مرتّبةٍ يلحق بآخرها.
 */
export async function addItemsToList(
  listId: string,
  rawItems: { tmdbId: number; mediaType: MediaType; title: string; posterPath: string | null }[],
): Promise<{ added: number }> {
  listId = uuid(listId);
  const items = (Array.isArray(rawItems) ? rawItems : []).slice(0, 300).map((r) => ({
    list_id: listId,
    tmdb_id: intId(r.tmdbId),
    media_type: asMediaType(r.mediaType),
    title: String(r.title ?? "").slice(0, 300),
    poster_path: safeImagePath(r.posterPath),
  }));
  if (!items.length) return { added: 0 };
  const { supabase } = await requireUser("list", 20, 60_000);
  /* القائمةُ الذكيّةُ تملأ نفسَها — صفوفٌ يدويّةٌ فيها يتيمةٌ لا يقرؤها أحد (RLS يمنع العضوَ وحدَه لا المالك) */
  const { data: host } = await supabase.from("user_lists").select("kind").eq("id", listId).maybeSingle();
  if (!host) fail({ message: "not found" });
  if (host?.kind === "smart") return { added: 0 };
  const { data: last } = await supabase
    .from("user_list_items")
    .select("sort_order")
    .eq("list_id", listId)
    .not("sort_order", "is", null)
    .order("sort_order", { ascending: false })
    .limit(1);
  const base = typeof last?.[0]?.sort_order === "number" ? (last[0].sort_order as number) + 1 : null;
  const { data, error } = await supabase
    .from("user_list_items")
    .upsert(
      items.map((it, i) => (base === null ? it : { ...it, sort_order: base + i })),
      { onConflict: "list_id,tmdb_id,media_type", ignoreDuplicates: true },
    )
    .select("tmdb_id");
  if (error) fail(error);
  revalidatePath("/lists");
  revalidatePath(`/lists/${listId}`);
  return { added: data?.length ?? 0 };
}

export async function renameList(
  listId: string,
  name: string,
  isPublic: boolean,
  subtitle?: string | null,
) {
  listId = uuid(listId);
  const clean = String(name ?? "").trim().slice(0, 60);
  if (!clean) throw new Error("empty name");
  const { supabase, user } = await requireUser();
  // شرط الملكية صريحٌ في الاستعلام لا في RLS وحدها، والصفوف المتأثرة
  // تُفحص: تعديلٌ لم يصب شيئاً (قائمة ليست لك) يفشل بصوت لا بصمت
  const { data, error } = await supabase
    .from("user_lists")
    .update({
      name: clean,
      is_public: !!isPublic,
      ...(subtitle === undefined ? {} : { subtitle: subtitleOf(subtitle) }),
      updated_at: new Date().toISOString(),
    })
    .eq("id", listId)
    .eq("user_id", user.id)
    /* 🆕 **وحاويةُ المفضّلة لا تُعاد تسميتُها** (D-860، عطلُ خالد):
       **المفضّلةُ صفٌّ في `user_lists` بعلامة `kind='favorites'`**
       (هجرة ٥٥) **واسمُها للتطبيق لا للمستخدم** — يُولَّد بلغة الواجهة
       عند أوّل قلب.
       🔴 **والعطلُ الذي أغلقه**: `listsForDisplay` تُسقط `favorites` من
       `/library` و`/lists` معاً (D-374: للمفضّلة بابُها الخاصّ)،
       **ومنتقي «أضف إلى قائمة» لا يُصفّي عمداً** — **فمن أعاد تسميتَها
       إلى اسمٍ يشبه القوائم رآها في المنتقي وفقدها من مكتبته**، وظنّ
       قائمتَه ضاعت. **والحارسُ هنا في الباب لا في القشرة** (D-011):
       صفُّ المفضّلة لا يُطابَق أصلاً فلا يُحدَّث. */
    .neq("kind", "favorites")
    .select("id");
  if (error) fail(error);
  if (!data?.length)
    throw new Error(
      "القائمة غير موجودة، أو هي قائمة المفضّلة ولا يُعاد تسميتها / List not found, or it is the favourites list which cannot be renamed",
    );
  revalidatePath("/lists");
  revalidatePath(`/lists/${listId}`);
}

/**
 * نوع القائمة: عادية / مرتّبة / ترتيب مشاهدة.
 *
 * العودة إلى «عادية» لا تمحو `sort_order` عمداً — من غيّر رأيه ثم عاد يجد
 * ترتيبه كما تركه بدل أن يعيد سحب خمسين عملاً.
 */
export async function setListKind(listId: string, kind: string) {
  listId = uuid(listId);
  const clean = ["regular", "ranked", "watch_order"].includes(kind) ? kind : "regular";
  const { supabase, user } = await requireUser();
  const { data, error } = await supabase
    .from("user_lists")
    .update({ kind: clean, updated_at: new Date().toISOString() })
    .eq("id", listId)
    .eq("user_id", user.id)
    .select("id");
  if (error) fail(error);
  if (!data?.length) throw new Error("القائمة غير موجودة / List not found");
  revalidatePath("/lists");
  revalidatePath(`/lists/${listId}`);
}

/**
 * حفظ الترتيب اليدوي — استدعاءٌ واحد لا تحديثٌ لكل عنصر.
 *
 * المفاتيح تُنخَّل قبل إرسالها: الدالّة في SQL تركّب مفتاح كل صفٍّ من
 * عموديه وتبحث عنه في المصفوفة، فالمفتاح المشوَّه لا يطابق شيئاً — والنخل
 * يمنع وصوله أصلاً. والملكية تحرسها RLS داخل الدالّة لا شرطٌ هنا.
 */
/**
 * 🆕 **رايةُ قائمة التشغيل** (D-505، طلبُ أحمد: «يعمل لليست بلاي ليست
 * وتظهر في كنتنيو واتش»). **كاتبٌ واحدٌ للعمود** (D-462)، وشرطُ
 * الملكية صريحٌ في الاستعلام كأشقّائه — تعديلٌ لم يصب شيئاً يفشل بصوت.
 */
export async function setListPlaylist(listId: string, on: boolean) {
  listId = uuid(listId);
  const { supabase, user } = await requireUser();
  const { data, error } = await supabase
    .from("user_lists")
    .update({ is_playlist: !!on, updated_at: new Date().toISOString() })
    .eq("id", listId)
    .eq("user_id", user.id)
    .select("id");
  if (error) fail(error);
  if (!data?.length) throw new Error("القائمة غير موجودة / List not found");
  revalidatePath(`/lists/${listId}`);
  /* البطاقةُ تسكن الرئيسيةَ — فتتجدّد في الضغطة نفسِها لا في زيارةٍ لاحقة */
  revalidatePath("/");
  /* 🆕 **وصار للرايةِ مفتاحٌ على البطاقة نفسِها** (D-563) — **فالسطحان
     اللذان يعرضانه يتجدّدان معه**: تبويبُ القوائم في المكتبة وصفحةُ
     `/lists`. **ومفتاحٌ يُقلَب ولا يتبدّل جارُه عند الرجوع يُقرأ عطلاً.** */
  revalidatePath("/library");
  revalidatePath("/lists");
}

/**
 * 🆕 **رايةُ التشغيل على قائمةٍ حفظتَها من غيرك** (D-674، حكمُ أحمد:
 * «نعم الكل له مفتاح تشغيل و إيقاف»، الهجرة ١٤٩).
 *
 * 🔑 **وكاتبٌ ثانٍ لا لأن الفعلَ اثنان بل لأن المالكَ اثنان** (D-462):
 * `setListPlaylist` تكتب **صفةَ القائمة** ولا يملكها إلا صاحبُها،
 * **وهذه تكتب صفَّ حفظِك أنت** — **ولو كتبنا الأولى على قائمة غيرك
 * لقلبتَ رايتَه على كلِّ الناس.** **والمعنى في الواجهة واحد**، ولذلك
 * الرقاقةُ واحدةٌ والمكوّنُ واحد.
 *
 * ⚠️ **ولا حاجةَ لشرطٍ على ملكيّة القائمة هنا**: الصفُّ لا يوجد أصلاً
 * إلا لقائمةٍ عامّةٍ ليست لك (`with check` في سياسة `list_saves`)،
 * **وتعديلٌ لم يصب شيئاً يفشل بصوت** كأشقّائه.
 */
export async function setSavedListPlaylist(listId: string, on: boolean) {
  listId = uuid(listId);
  const { supabase, user } = await requireUser();
  const { data, error } = await supabase
    .from("list_saves")
    .update({ is_playlist: !!on })
    .eq("list_id", listId)
    .eq("user_id", user.id)
    .select("list_id");
  if (error) fail(error);
  if (!data?.length) throw new Error("القائمة غير محفوظة / List not saved");
  /* **نفسُ أسطح `setListPlaylist` حرفاً** — البطاقةُ واحدةٌ فيها كلِّها */
  revalidatePath(`/lists/${listId}`);
  revalidatePath("/");
  revalidatePath("/library");
  revalidatePath("/lists");
}

export async function reorderList(listId: string, keys: string[]) {
  listId = uuid(listId);
  const clean = (Array.isArray(keys) ? keys : [])
    .slice(0, 500)
    .map((k) => String(k ?? ""))
    .filter((k) => /^(tv|movie)-\d{1,9}$/.test(k));
  const { supabase } = await requireUser("list", 30, 60_000);
  const { error } = await supabase.rpc("reorder_list", { p_list: listId, p_keys: clean });
  if (error) fail(error);
  revalidatePath(`/lists/${listId}`);
}

/**
 * 🆕 **ترتيبُ صفوف قسمٍ في ملفّك** (D-581، طلبُ أحمد: «هذي العلامة
 * حطّها في كل شي في المفضّلة — وكل شي أقدر أرتّبه»).
 *
 * **الكتابةُ في `profile_prefs.sectionOrder` لا في جداول المصدر** —
 * الحجّةُ عند الحقل في `profilePrefs.ts`. **وقراءةٌ ثم دمجٌ ثم كتابة**
 * لأن العمود jsonb واحدٌ يحمل تفضيلاتٍ أخرى، **وكتابةُ المفتاح وحدَه
 * كانت ستمحو أخوتَه.** والتنقيةُ بمرشِّح القراءة نفسِه
 * (`sanitizeProfilePrefs`) — **قيمةٌ تمرّ عبر الشبكة تُنقّى قبل الكتابة
 * كما تُنقّى بعد القراءة** (عُرفُ `updateProfile` بحرفه).
 */
export async function saveProfileSectionOrder(section: string, keys: string[]) {
  if (!(SORTABLE_SECTIONS as readonly string[]).includes(section))
    throw new Error("قسمٌ غير معروف / Unknown section");
  const { supabase, user } = await requireUser("profile", 30, 60_000);

  const { data, error } = await supabase
    .from("profiles")
    .select("profile_prefs")
    .eq("id", user.id)
    .maybeSingle();
  if (error) fail(error);

  const prefs = sanitizeProfilePrefs(data?.profile_prefs);
  prefs.sectionOrder = sanitizeProfilePrefs({
    ...prefs,
    sectionOrder: { ...prefs.sectionOrder, [section]: keys },
  }).sectionOrder;

  const { error: writeError } = await supabase
    .from("profiles")
    .update({ profile_prefs: prefs })
    .eq("id", user.id);
  if (writeError) fail(writeError);
}

/**
 * 🆕 T690 — **فلاترُ ملصقات ملفّي** (أحمد ٢ ديسمبر «نفذ»): قراءةٌ فدمجٌ فكتابة كأخواتها — العمودُ jsonb واحدٌ يحمل تفضيلاتٍ أخرى.
 * والتنقيةُ بمرشِّح القراءة نفسِه (`sanitizePosterFx`)؛ «بلا فلتر» للأنواع الثلاثة يمحو المفتاحَ كلَّه.
 */
export async function savePosterFx(fx: unknown) {
  const { supabase, user } = await requireUser("profile", 30, 60_000);
  const { data, error } = await supabase.from("profiles").select("profile_prefs").eq("id", user.id).maybeSingle();
  if (error) fail(error);
  const raw = (data?.profile_prefs && typeof data.profile_prefs === "object" ? data.profile_prefs : {}) as Record<string, unknown>;
  const clean = sanitizePosterFx(fx);
  const { posterFx: _drop, ...rest } = raw;
  void _drop;
  const next = clean ? { ...rest, posterFx: clean } : rest;
  const { error: writeError } = await supabase.from("profiles").update({ profile_prefs: next }).eq("id", user.id);
  if (writeError) fail(writeError);
  return clean ?? null;
}

/**
 * 🆕 **رايةُ قسم «القوائم المحفوظة» في ملفّك** (D-594، حكمُ أحمد:
 * «حتى هذي حطّ لها on off») — **قراءةٌ فدمجٌ فكتابة** كأختها أعلاه
 * حرفاً: العمودُ jsonb واحدٌ يحمل تفضيلاتٍ أخرى، **وكتابةُ المفتاح
 * وحدَه كانت ستمحو أخوتَه.**
 */
export async function setProfileSavedLists(on: boolean) {
  const { supabase, user } = await requireUser("profile", 30, 60_000);

  const { data, error } = await supabase
    .from("profiles")
    .select("profile_prefs, plan, plus_until")
    .eq("id", user.id)
    .maybeSingle();
  if (error) fail(error);

  /* 🔴 🆕 **وإظهارُ أقسام الملفّ من البلس** (D-791) — كأختها أعلاه */
  if (!hasPerks(data)) return;

  const prefs = sanitizeProfilePrefs(data?.profile_prefs);
  prefs.savedLists = on === true;

  const { error: writeError } = await supabase
    .from("profiles")
    .update({ profile_prefs: prefs })
    .eq("id", user.id);
  if (writeError) fail(writeError);
}

/**
 * غلافُ القائمة — خلفيّةُ عملٍ من داخلها (D-208).
 *
 * **ولماذا لا تُعيد استخدام `setTitleArt`:** تلك تكتب في `title_art`
 * وتعني «هذا العملُ بالوجه الذي أريده» في كل سطوحي؛ وهذه تعني «هذه
 * القائمةُ بهذا الوجه». صورةٌ واحدة ومعنيان مختلفان — وخلطُهما كان
 * سيجعل اختيار غلافِ قائمةٍ يبدّل وجهَ العمل في المكتبة كلها.
 *
 * **والمصدرُ محصورٌ بأعمال القائمة** لأن الطلب كذلك حرفياً («صورة من
 * هيدرات الأفلام التي ضمن اللستة») — والحصرُ يقع في المنتقي لا هنا:
 * الفعلُ يتحقّق من شكل المسار والملكية، **ولا يستعلم TMDB أصلاً** فلا
 * موضع لتحقّقٍ ثالثٍ يكلّف نداءً في كل حفظ.
 *
 * تمريرُ `backdropPath = null` يمحو الغلاف ويعيد الملصقات — نفس نمط
 * «أعِد الأصل» في D-131، بلا زرٍّ ثالثٍ لفعلٍ عكسيّ واضح.
 */
export async function setListCover(input: {
  listId: string;
  tmdbId: number | null;
  mediaType: MediaType | null;
  backdropPath: string | null;
  /**
   * 🗑️ **ولونُ الغلاف سقط** (D-848، حكمُ أحمد: «والألوان اللي عند
   * اللستة احذفها») — **والوسيطُ يُقبل ولا يُقرأ لِرفعةٍ واحدة**
   * (`19` §٢): **الورقةُ تُرسله `null` منذ اليوم**، **ويُحذف بعدها.**
   */
  color?: string | null;
}) {
  const listId = uuid(input.listId);
  const backdrop = safeImagePath(input.backdropPath);
  /* 🗑️ **والعمودُ يُكتب فارغاً دائماً** (D-848): **صفٌّ قديمٌ يحمل
     لوناً يُنظَّف عند أوّل حفظِ غلاف** — **ولا قارئَ له بعد اليوم.**
     ⚠️ **والعمودُ يبقى في الجدول**: **حذفُ عمودٍ يسبق حذفَ قرّائه من
     المنشور خسارةُ بياناتٍ بلا رجعة** (D-214/D-538) — **يُسقَط في
     هجرةٍ بعد أن يستقرّ هذا.** */
  /* لا خلفيةَ = لا نسب: الحقولُ الثلاثة تُمحى معاً فلا يبقى معرّفٌ
     معلّقٌ بلا صورة */
  const tmdbId = backdrop && input.tmdbId ? intId(input.tmdbId) : null;
  const mediaType = backdrop && input.mediaType ? asMediaType(input.mediaType) : null;

  const { supabase, user } = await requireUser("art", 30, 60_000);
  /* 🔒 **واللونُ وحدَه بلس** (قاعدةُ D-783 §٣: القائمُ مجّانيٌّ والجديدُ
     بلس) — **والغلافُ الصوريُّ يبقى مجّانيّاً كما كان منذ D-208.**
     🔑 **والحارسُ هنا لا في الورقة** (D-819/D-821): **حارسُ العميل زينةٌ
     حين يُنادى الفعلُ بلا سطحِه.** ⚠️ **والسؤالُ لا يُطرح إلّا حين
     يُطلب لون** — **فلا يدفع رافعُ صورةٍ ثمنَ استعلامٍ لا يخصّه** (D-515). */

  const { data, error } = await supabase
    .from("user_lists")
    .update({
      cover_backdrop: backdrop,
      cover_tmdb_id: tmdbId,
      cover_media_type: mediaType,
      cover_color: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", listId)
    .eq("user_id", user.id)
    .select("id");
  if (error) fail(error);
  if (!data?.length) throw new Error("القائمة غير موجودة / List not found");

  revalidatePath("/lists");
  revalidatePath(`/lists/${listId}`);
  revalidatePath("/library");
  return { ok: true as const };
}

export async function deleteList(listId: string) {
  listId = uuid(listId);
  const { supabase, user } = await requireUser();
  const { data, error } = await supabase
    .from("user_lists")
    .delete()
    .eq("id", listId)
    .eq("user_id", user.id)
    .select("id");
  if (error) fail(error);
  if (!data?.length) throw new Error("القائمة غير موجودة / List not found");
  revalidatePath("/lists");
}

export async function toggleInList(input: {
  listId: string;
  tmdbId: number;
  mediaType: MediaType;
  title: string;
  posterPath: string | null;
  add: boolean;
}) {
  input = {
    ...input,
    listId: uuid(input.listId),
    tmdbId: intId(input.tmdbId),
    mediaType: asMediaType(input.mediaType),
    title: String(input.title ?? "").slice(0, 300),
  };
  const { supabase } = await requireUser();

  if (input.add) {
    // العنوان والملصق يُخزَّنان مع العنصر حتى تُعرض القائمة بلا طلب TMDB
    const { error } = await supabase.from("user_list_items").upsert(
      {
        list_id: input.listId,
        tmdb_id: input.tmdbId,
        media_type: input.mediaType,
        title: input.title,
        poster_path: safeImagePath(input.posterPath),
      },
      /* 🆕 234 — `ignoreDuplicates`: عضوُ القائمة المشتركة يضيف ولا يعدّل (٣أ — لا سياسةَ تعديلٍ له)، و«أضِف» لعملٍ
         موجودٍ كانت تصير تعديلاً للعنوان والملصق فيُرفض. العملُ الموجودُ يبقى كما هو — وهو ما يراه الجميع أصلاً */
      { onConflict: "list_id,tmdb_id,media_type", ignoreDuplicates: true },
    );
    if (error) fail(error);
  } else {
    const { error } = await supabase
      .from("user_list_items")
      .delete()
      .eq("list_id", input.listId)
      .eq("tmdb_id", input.tmdbId)
      .eq("media_type", input.mediaType);
    if (error) fail(error);
  }

  revalidatePath("/lists");
  revalidatePath(`/lists/${input.listId}`);
}

// ============================================================
//  إنشاء قائمة من مجموعة أعمال — أعمال فنان، أو أجزاء سلسلة
//
//  محرّكٌ واحد لزرَّين: صفحة الفنان تمرّر أعماله، وصفحة الفيلم تمرّر أجزاء
//  سلسلته. القرار: **إن وُجدت قائمةٌ بنفس الاسم عندي أُضيف إليها الناقص**
//  بدل إنشاء مكرّرة — أرحم بمن ضغط الزرّ مرّتين، ويحترم ترتيبه اليدوي لأن
//  الإدراج يتجاهل المكرّر (`ignoreDuplicates`) فلا يمسّ صفّاً موجوداً.
// ============================================================

type NewItem = { tmdbId: number; mediaType: MediaType; title: string; posterPath: string | null };

/**
 * يُنشئ القائمة أو يجدها بالاسم، ثم يُدرج ما ينقص.
 *
 * القائمة الجديدة وحدها تأخذ نوعها و`sort_order` (ترتيب مشاهدةٍ للأجزاء)؛
 * الدمج في قائمةٍ قائمة لا يفرض عليها نوعاً ولا يعيد ترتيبها.
 */
async function upsertListWithItems(
  name: string,
  rawItems: NewItem[],
  kind: "regular" | "watch_order" | "ranked",
  /** 🆕 استيرادُ IMDb: **جلسةُ دفعة الاستيراد** (لا يُحسب على دلو «list» — عشرون قائمةً في استيرادٍ واحدٍ ليست عبثاً)،
   *  و**ترتيبُ المصدر** يُكتب في القائمة الجديدة أيّاً كان نوعُها (قائمةُ IMDb مرتّبةٌ عند صاحبها) */
  opts?: { session?: Awaited<ReturnType<typeof requireUser>>; ordered?: boolean },
): Promise<{ listId: string; name: string; added: number; created: boolean }> {
  const clean = String(name ?? "").trim().slice(0, 60);
  if (!clean) throw new Error("مدخل غير صالح / Invalid input");

  // تنقية وإزالة التكرار داخل الدفعة نفسها
  const seen = new Set<string>();
  const items = rawItems
    .map((r) => ({
      tmdbId: intId(r.tmdbId),
      mediaType: asMediaType(r.mediaType),
      title: String(r.title ?? "").slice(0, 300),
      posterPath: safeImagePath(r.posterPath),
    }))
    .filter((r) => {
      const k = `${r.mediaType}-${r.tmdbId}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    // السقف 300 لا 100: قوائم TOP 250 (طلب أحمد) تحتاج ٢٥٠ عنصراً —
    // ويبقى حاجزاً ضد دفعةٍ عابثة بآلاف الصفوف
    .slice(0, 300);
  if (items.length === 0) {
    throw new Error("لا أعمال لإضافتها / Nothing to add");
  }

  const { supabase, user } = opts?.session ?? (await requireUser("list", 10, 60_000));

  // قائمةٌ بنفس الاسم عندي؟ نُضيف إليها بدل التكرار
  const { data: existing } = await supabase
    .from("user_lists")
    .select("id")
    .eq("user_id", user.id)
    .eq("name", clean)
    .order("created_at", { ascending: true })
    .limit(1);

  let listId = existing?.[0]?.id as string | undefined;
  const created = !listId;

  if (!listId) {
    const { count } = await supabase
      .from("user_lists")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id);
    if ((count ?? 0) >= 50) throw new Error("too many lists");

    const { data, error } = await supabase
      .from("user_lists")
      .insert({ user_id: user.id, name: clean, kind })
      .select("id")
      .single();
    if (error) fail(error);
    listId = data!.id as string;
  }

  // القائمة الجديدة من نوع «ترتيب مشاهدة» تحمل ترتيب الدفعة؛ الدمج لا
  const rows = items.map((it, i) => ({
    list_id: listId!,
    tmdb_id: it.tmdbId,
    media_type: it.mediaType,
    title: it.title,
    poster_path: it.posterPath,
    ...(created && (kind === "watch_order" || opts?.ordered) ? { sort_order: i } : {}),
  }));

  // `ignoreDuplicates` يُبقي الصفوف الموجودة كما هي، ويعيد المُدرَج وحده
  const { data: inserted, error } = await supabase
    .from("user_list_items")
    .upsert(rows, { onConflict: "list_id,tmdb_id,media_type", ignoreDuplicates: true })
    .select("tmdb_id");
  if (error) fail(error);

  revalidatePath("/lists");
  revalidatePath(`/lists/${listId}`);
  return { listId: listId!, name: clean, added: inserted?.length ?? 0, created };
}

/** زرّ صفحة الفنان: قائمة بأشهر ٢٠ عملاً له */
export async function createListFromPerson(personId: number) {
  personId = intId(personId);
  const { getPerson, getPersonCredits, isTvProgram, titleOf } = await import("@/lib/tmdb");
  const [person, works] = await Promise.all([
    getPerson(personId),
    getPersonCredits(personId),
  ]);
  const name = person?.name?.trim();
  if (!name) throw new Error("تعذّر تحميل الفنان / Could not load this person");

  /* البرامج خارج القائمة (طلب أحمد): ظهور توك شو ليس «عملاً» يُقتنى —
     قائمة توم هانكس كانت أغلبها برامج قبل هذا الفلتر */
  const items: NewItem[] = works.filter((w) => !isTvProgram(w)).slice(0, 20).map((w) => ({
    tmdbId: w.id,
    mediaType: w.media_type as MediaType,
    title: titleOf(w),
    posterPath: w.poster_path,
  }));
  return upsertListWithItems(name, items, "regular");
}



/**
 * 🆕 **توليدُ مجموعةٍ منسّقةٍ كقائمةٍ حقيقيّةٍ بحساب لوبز** (D-328،
 * الهجرة ١٠٤ — طلبُ أحمد: «أي ليست أقدر أقسمها وأقدر أكتب عليها تعليق»).
 *
 * **ولا محرّكَ ثانياً**: نفسُ خطوات `createListFromUniverse` حرفاً
 * (D-135/D-145) — والفرقُ **مَن يملك الصفّ**: هناك القارئُ نفسُه،
 * **وهنا حسابُ لوبز عبر دالّة `definer` لأن أحداً لا يكتب في حساب غيره.**
 *
 * **وبها تصير المجموعةُ قائمةً كسائر القوائم**: صفحةٌ ورابطٌ ومشاركةٌ
 * وقلبٌ **وتقييمٌ وتعليقات** (D-327) — **بلا سطحٍ رابعٍ ولا جدولٍ ثانٍ.**
 *
 * ⚠️ **والاسمُ عربيٌّ عند التوليد** — والقائمةُ تحمل `source_slug` فيمكن
 * ترجمةُ اسمها عند العرض لاحقاً من `universes.ts` (D-147). **ودَينٌ
 * يُعلَن لا يُكتشف.**
 *
 * ⚠️ **وإداريٌّ وحدَه** — الحارسُ في جسم دالّة القاعدة (`am_admin()`
 * من D-314)، **والواجهةُ لا تعرض هذا الفعل لأحد**: يُنادى من الجلسة.
 */
export async function buildCuratedList(slug: string): Promise<{ slug: string; listId: string; items: number }> {
  const clean = String(slug ?? "").trim().toLowerCase();
  const { universeBySlug, universeName } = await import("@/core/universes");
  const u = universeBySlug(clean);
  if (!u) throw new Error("عالمٌ غير معروف / Unknown universe");

  const { supabase } = await requireUser("curated", 20, 60_000);
  const { moviesByIds, resolveSetIds, awardWinners, titleOf } = await import("@/lib/tmdb");

  let items: NewItem[] = [];
  let kind: "watch_order" | "ranked" = "watch_order";

  if (u.award) {
    const rows = await awardWinners(u.award);
    kind = "ranked";
    items = rows.map((r) => ({
      tmdbId: r.id,
      mediaType: (r.media_type === "tv" ? "tv" : "movie") as MediaType,
      title: titleOf(r),
      posterPath: r.poster_path,
    }));
  } else if (u.top) {
    const rows = await (await import("@/lib/topChart")).topChartRows(u.top, u.topLimit ?? 250);
    kind = "ranked";
    items = rows.map((r) => ({
      tmdbId: r.id,
      mediaType: (r.media_type === "tv" ? "tv" : "movie") as MediaType,
      title: titleOf(r) || r.title || r.name || "",
      posterPath: r.poster_path,
    }));
  } else {
    const ids = await resolveSetIds(u);
    /* 🆕 **والقائمةُ المشهورة مرتَّبةٌ لا مسارُ مشاهدة** (D-388): رتبتُها
       معناها، **فتُحفظ `ranked` كالجوائز و«أفضل ٢٥٠»** لا `watch_order`. */
    if (u.titles?.length) kind = "ranked";
    const movies = await moviesByIds(ids);
    items = movies.map((m) => ({
      tmdbId: m.id,
      mediaType: "movie" as MediaType,
      title: m.title,
      posterPath: m.poster_path,
    }));
  }

  /* **الفراغُ لا يُكتب**: قائمةٌ منسّقةٌ فارغةٌ بحساب لوبز أسوأ من غيابها
     — **والمصدرُ قد يسقط لحظةً** (D-063). */
  if (!items.length) throw new Error("تعذّر تحميل القائمة / Could not load this list");

  /* 🆕 T495 — **بقاعدة لوبز لا بلغة جلسة الإدارة**: بُنيت القوائمُ من جلسةٍ عربيّة فخُزّنت أسماءٌ إنجليزيّة بملصقاتٍ
     عربيّة، والقارئُ الإنجليزيُّ يراها كما خُزّنت. الأجنبيُّ ملصقُه إنجليزيّ، والعربيُّ الأصلِ اسمُه وملصقُه عربيّان */
  {
    const { loopzArtAll } = await import("@/lib/curatedArt");
    const art = await loopzArtAll(items.map((i) => ({ tmdbId: i.tmdbId, mediaType: i.mediaType === "tv" ? ("tv" as const) : ("movie" as const), title: i.title ?? null, posterPath: i.posterPath ?? null })));
    items = items.map((i, k) => ({ ...i, title: art[k]?.title ?? i.title, posterPath: art[k]?.posterPath ?? i.posterPath }));
  }

  const { data, error } = await supabase.rpc("upsert_curated_list", {
    p_slug: clean,
    p_name: universeName(u, "ar").slice(0, 60),
    p_kind: kind,
    p_items: items.map((i) => ({
      tmdbId: i.tmdbId,
      mediaType: i.mediaType,
      title: (i.title ?? "").slice(0, 200),
      posterPath: i.posterPath ?? null,
    })),
  });
  if (error) fail(error);
  revalidatePath("/news");
  return { slug: clean, listId: String(data), items: items.length };
}


/**
 * إعجابٌ بمراجعة، أو سحبه.
 *
 * المفتاح الأساسي يمنع التكرار، وسياسة الإدراج تمنع الإعجاب بمراجعة
 * النفس — فلا يحتاج هذا الفعل فحصاً قبل الكتابة، والقاعدة هي الحارس.
 */
/**
 * 🆕 **إعجابٌ بمشاركةٍ في غرفة النقاش، أو سحبُه** (D-289، الهجرة ٩٠).
 *
 * **توأمُ `toggleReviewLike` بجدولٍ ثالث** — والفرقُ كلُّه في المفتاح:
 * هناك (صاحبُ الرأي، العمل، الجهة)، **وهنا معرّفُ المشاركة وحدَه**
 * لأن المشاركةَ صفٌّ له `id` (D-254: الغرفةُ مفتاحٌ والمشاركةُ صفّ).
 *
 * ⚠️ **ولا حارسَ هنا لِما تحرسه القاعدة**: «لا تُعجب بمشاركتك» و«لا
 * تُعجب بمخفيّة» شرطان في سياسة الإدراج (D-193) — **والواجهةُ تخفي
 * الزرَّ، والقاعدةُ ترفض الصفّ.**
 *
 * ⚠️ **ولا `revalidatePath`**: صفحةُ الغرفة `force-dynamic` أصلاً،
 * **والحالةُ تنقلب تفاؤليّاً عند اللمس** (D-241) — **وتجديدُ صفحةٍ
 * كاملةٍ مع كلِّ قلبٍ هدرٌ صافٍ** (D-008).
 */
export async function togglePostLike(postId: string, liked: boolean) {
  postId = uuid(postId);
  const { supabase, user } = await requireUser();
  const key = { post_id: postId, user_id: user.id };
  const { error } = liked
    ? await supabase.from("title_post_likes").delete().match(key)
    : await supabase.from("title_post_likes").insert(key);
  /* 23505 = القلبُ موجودٌ أصلاً (نقرتان) — الحالةُ قائمة، ولا جرسَ ثانٍ (كـ`toggleReviewLike`) */
  if (error?.code === "23505") return;
  if (error) fail(error);
  /* 🆕 T496 — **أعجب بمشاركتك في نقاش** (`talk_like`): القلبُ لم يكن يُخبر صاحبَ المشاركة قط. صاحبُها وعملُها من صفّها،
     والمشاركةُ المخفيّةُ لا ترنّ (شرطُ `my_signals_v2` نفسُه)، وشخصيّاتُ لوبز AI لا تُنبَّه (D-1563) */
  if (!liked) {
    const { data: post } = await supabase
      .from("title_posts")
      .select("user_id, tmdb_id, media_type, title, hidden")
      .eq("id", postId)
      .maybeSingle();
    const p = post as { user_id: string; tmdb_id: number | null; media_type: string | null; title: string | null; hidden: boolean | null } | null;
    if (p && !p.hidden && !isPersonaId(p.user_id)) {
      const mt = p.media_type === "tv" || p.media_type === "movie" ? p.media_type : null;
      /* النقاشُ العامّ: `tmdbId = 0` فتفتح الوجهةُ `/talk/general/0` (signalHref) */
      notifySignal({ to: p.user_id, kind: "talk_like", actorId: user.id, tmdbId: mt ? p.tmdb_id : 0, mediaType: mt, title: p.title, dedupe: `talk_like:${user.id}:${postId}` });
    }
  }
}

/**
 * 🆕 **صوتُ مشاركةٍ — فوق أو تحت أو سحب** (D-305، الهجرة ٩٤).
 *
 * **`vote` ثلاثُ قيمٍ لا مفتاحُ تبديل**: ١ فوق، -١ تحت، ٠ سحبٌ —
 * **والواجهةُ ترسل الحالةَ المقصودة لا «اعكس ما عندك»**، فطلبان
 * متسابقان ينتهيان إلى ما ضُغط آخراً لا إلى انعكاسين (D-241).
 * **و`upsert` بمفتاح الصفّ**: تبديلُ الرأي تعديلٌ في مكانه،
 * **وضغطتان على شبكةٍ بطيئة لا ترفعان خطأَ مفتاحٍ مكرَّر** (D-301).
 */
/**
 * 🆕 **بحثُ الـGIF من الخادم** (D-362) — **والمفتاحُ لا يعبر إلى المتصفّح
 * أبداً** (القاعدة ١٤): الطلبُ يخرج من خادمنا، **والعائدُ معرّفاتٌ لا
 * روابطُ استعلام.**
 *
 * ⚠️ **ومعدّلٌ كأيِّ فعل**: البحثُ يُنادى مع كلِّ سكونِ كتابة، **وسطحٌ
 * يفتح خدمةً خارجيّةً بلا سقفٍ هو ما يُحرق به المفتاح** — والحدُّ في
 * `requireUser` نفسِه لا في الواجهة (D-193).
 */
export async function findGifs(query: string): Promise<GifHit[]> {
  await requireUser("gif", 40, 60_000);
  /* 🆕 11-M · M3 — بلغة القارئ (خطّة §٣-أ): الويبُ يتحسّن مع التطبيق لأنّ الحكمَ في الخادم */
  const { getLocale } = await import("@/lib/locale");
  return searchGifs(String(query ?? "").slice(0, 60), 24, { lang: (await getLocale()) === "ar" ? "ar" : "en" });
}

export async function votePost(postId: string, vote: -1 | 0 | 1, path?: string) {
  postId = uuid(postId);
  const { supabase, user } = await requireUser("vote", 60, 60_000);
  const key = { post_id: postId, user_id: user.id };
  const { error } =
    vote === 0
      ? await supabase.from("title_post_votes").delete().match(key)
      : await supabase
          .from("title_post_votes")
          .upsert({ ...key, vote }, { onConflict: "post_id,user_id" });
  if (error) fail(error);

  /* 🔴 🆕 **والصوتُ يُبطل نسخةَ الصفحة** (D-361، بلاغُ أحمد: «عطيته -١ لكن
     ماينزل، وإذا طلعت ورجعت أحصله ٠ — ما انحفظ الي سويته»).

     **والقياسُ قال إن الصوتَ محفوظ**: صفٌّ في `title_post_votes` بـ`-1`،
     **و`-1` تظهر على تحميلٍ كاملٍ طازجٍ لصفحة الغرفة.** **والذي رآه أحمد
     صفراً هو ذاكرةُ موجّه Next**: الرجوعُ يستعيد نسخةَ العميل المحفوظة،
     **فيقرأ صاحبُ الفعل أن فعلَه ضاع** — **ورقمٌ يُقرأ خطأً أسوأُ من لا
     رقم** (D-219)، **ومن يقول «لم يُحفظ» يُصدَّق ثم يُقاس** (D-152).

     ⚖️ **ونقضٌ مسجَّلٌ لبندِ «لا `revalidatePath`» في D-305 — بحجّةٍ
     قِيست لا برأي.** **وثمنُه مقصودٌ لا محتمَل**: الترتيبُ يتحرّك بعد
     التصويت، **وهو نصُّ طلبه** («ماينزل») — **وعقدُ «الترتيبُ في الفتحة
     التالية» يسقط حين لا تأتي فتحةٌ تالية أصلاً** لأن الصفحة تُستعاد من
     الذاكرة.

     ⚠️ **والمسارُ يصل من العميل فيُحرَس بشكله** (D-155/D-298: ما يصل من
     عميلٍ يُحرَس، لا يُصدَّق): مسارٌ داخليٌّ يبدأ بشرطةٍ مائلة، بلا
     بروتوكولٍ ولا مضيف، وبطولٍ محدود — **وما لا يطابق يسقط صامتاً ولا
     يُبطل شيئاً** (D-179). */
  if (path && /^\/[\w\-/[\]%.]{0,180}$/.test(path)) revalidatePath(path);
}

export async function toggleReviewLike(
  reviewUserId: string,
  tmdbId: number,
  mediaType: "tv" | "movie",
  liked: boolean,
) {
  reviewUserId = uuid(reviewUserId);
  tmdbId = intId(tmdbId);
  mediaType = asMediaType(mediaType);
  const { supabase, user } = await requireUser();
  const key = {
    review_user_id: reviewUserId,
    tmdb_id: tmdbId,
    media_type: mediaType,
    liker_id: user.id,
  };

  const { error } = liked
    ? await supabase.from("review_likes").delete().match(key)
    : await supabase.from("review_likes").insert(key);

  /* المدقّق ١ نوفمبر (A-37): 23505 = الإعجابُ موجودٌ أصلاً (نقرتان متتاليتان أو بطاقةٌ لم تعرف حالتَها) — الحالةُ المطلوبة
     قائمة، فلا خطأَ للعضو ولا جرسَ ثانٍ */
  if (error?.code === "23505") return;
  if (error) fail(error);
  /* 🆕 D-1563 — شخصيّاتُ لوبز AI لا تُنبَّه: لا أحدَ وراءها يقرأ الجرس */
  /* 🆕 T606 (س٤٧) — إعجابُك بمراجعتك لا يُنبّهك (بعد الهجرة ٢٧٧ التي تسمح به) */
  if (!liked && !isPersonaId(reviewUserId) && reviewUserId !== user.id)
    notifySignal({ to: reviewUserId, kind: "like_review", actorId: user.id, tmdbId, mediaType, dedupe: `like_review:${user.id}:${reviewUserId}:${mediaType}:${tmdbId}` });
  // لا تجديد للرئيسية: الإعجاب يُنقر من صفحات العمل والناس، وكلاهما لا
  // يرسم بيانات الرئيسية — تجديدُ أغلى صفحةٍ مع كل قلب كان هدراً صافياً
  revalidatePath(`/${mediaType === "tv" ? "show" : "movie"}/${tmdbId}`);
}

/**
 * إعجابٌ بحدثِ مشاهدة، أو سحبه (**D-124**).
 *
 * توأمُ `toggleReviewLike` بجدولٍ آخر ومفتاحٍ فيه **يوم** — لأن صفّ الخطّ
 * نفسه مفتاحُه (فاعل، عمل، جهة، يوم) منذ D-123. ولا يُستدعى لصفٍّ يحمل
 * تقييماً: ذاك إعجابُ رأيٍ ويبقى في `review_likes` كي يبقى «أعجبني رأيك»
 * رقماً واحداً أينما ظهر.
 *
 * والحراسة كلها في القاعدة كسابقتها: المفتاح الأساسي يمنع التكرار،
 * والقيد يمنع الإعجاب بحدث النفس، والسياسة تمنع الكتابة باسم غيرك.
 *
 * **بلا `revalidatePath`:** الزرّ متفائلٌ ويملك عدّاده، والخطّ يُعاد
 * قراءته في أول تنقّلٍ طبيعي — وتجديد `/people` مع كل قلبٍ يعيد بناء
 * خطٍّ من ستّين صفّاً ثمناً لرقمٍ واحدٍ رُسم أصلاً.
 */
export async function toggleActivityLike(
  actorId: string,
  tmdbId: number,
  mediaType: "tv" | "movie",
  day: string,
  liked: boolean,
) {
  actorId = uuid(actorId);
  tmdbId = intId(tmdbId);
  mediaType = asMediaType(mediaType);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error("bad day");
  const { supabase, user } = await requireUser();
  const key = {
    actor_id: actorId,
    tmdb_id: tmdbId,
    media_type: mediaType,
    day,
    liker_id: user.id,
  };

  const { error } = liked
    ? await supabase.from("activity_likes").delete().match(key)
    : await supabase.from("activity_likes").insert(key);

  if (error) fail(error);
  if (!liked)
    notifySignal({ to: actorId, kind: "like_activity", actorId: user.id, tmdbId, mediaType, dedupe: `like_activity:${user.id}:${actorId}:${mediaType}:${tmdbId}:${day}` });
}

/**
 * «شفته كله»: يعلّم كل الحلقات المعروضة دفعةً واحدة.
 *
 * **وتُرجع ما أضافته هي وحدها.** ضغطة ✓ صارت فوريّة بلا ورقة تأكيد
 * (D-047 المعدَّل)، والحماية انتقلت إلى زرّ تراجعٍ في الرسالة العابرة —
 * والتراجع لا يكون صادقاً إلا إذا حذف ما أُضيف في تلك الضغطة **دون** ما
 * كان المستخدم قد أشّره بنفسه قبلها. فتُقرأ الحلقات الموجودة أولاً،
 * ويُدرَج الناقص وحده، ويعود الناقص إلى الواجهة كي يعرف التراجع ما يحذف.
 *
 * والقراءة المسبقة ليست تكلفةً صافية: هي أيضاً تُقلّص الكتابة من «كل
 * الحلقات» إلى «ما ينقص».
 */
export async function markShowWatched(
  tmdbId: number,
): Promise<{ added: { s: number; e: number }[] }> {
  tmdbId = intId(tmdbId);
  const { supabase, user } = await requireUser("bulk", 8, 60_000);
  const { getTv } = await import("@/lib/tmdb");
  const { airedEpisodeCount, airedEpisodesAll } = await import("@/core/progress");

  const tv = await getTv(tmdbId);
  /* 🔴 🆕 **الترقيمُ المطلق** (D-603): مواسمُ-الآركات تحمل حلقاتُها
     أرقامَ العمل كلِّه («Elbaph» ١١٥٦–١١٨١ لا ١–٢٦) — **والعدُّ من ١
     كان يكتب أشباحاً نسبيّةً لا يقابلها شيءٌ يُرسم** (سلالةُ بلاغ
     خالد بعينها). ⚖️ **والحسبةُ في `airedEpisodesAll`** (نوافذُ
     `firstEpisodeOf` على `airedPerSeason`) — قارئُها الثاني استيرادُ IMDb،
     فالنسخُ الداخليُّ عطلٌ (D-145). */
  const runtime = tv.episode_run_time?.[0] ?? null;
  const now = new Date().toISOString();

  const { data: seen } = await supabase
    .from("watched_episodes")
    .select("season_number, episode_number")
    .match({ user_id: user.id, show_tmdb_id: tmdbId })
    .limit(20_000);
  const have = new Set(
    (seen ?? []).map((r) => `${r.season_number}-${r.episode_number}`),
  );

  const rows: Record<string, unknown>[] = [];
  const added: { s: number; e: number }[] = [];
  for (const { s: season, e: ep } of airedEpisodesAll(tv)) {
    if (have.has(`${season}-${ep}`)) continue;
    rows.push({
      user_id: user.id,
      show_tmdb_id: tmdbId,
      season_number: season,
      episode_number: ep,
      runtime,
      watched_at: now,
    });
    added.push({ s: season, e: ep });
  }
  if (rows.length) {
    const { error } = await supabase
      .from("watched_episodes")
      .upsert(rows, { onConflict: "user_id,show_tmdb_id,season_number,episode_number" });
    if (error) fail(error);
  }

  /* 🆕 **وإحصاءُ المتابعة يُكتب هنا لا يُنتظر** (D-604): الرئيسيةُ
     تحكم «انتهى» بـ`aired_episodes` على صفِّ المتابعة، **وصفٌّ وُلد
     للتوّ (متابعةُ صحِّ بطاقة القائمة) قيمتُه فارغةٌ حتى تُفتح صفحةُ
     العمل** — فكان المسلسلُ يُختم ولا تنقلب البطاقة. البياناتُ في
     اليد أصلاً (شكلُ `cacheShowStats` نفسُه)، والفشلُ لا يُفشل الختم
     — تحسينُ قراءةٍ لا شرطُه. */
  await supabase
    .from("follows")
    .update({
      total_episodes: tv.number_of_episodes ?? 0,
      aired_episodes: airedEpisodeCount(tv),
      next_air_date: tv.next_episode_to_air?.air_date ?? null,
      stats_updated_at: now,
    })
    .match({ user_id: user.id, tmdb_id: tmdbId, media_type: "tv" });

  revalidatePath("/");
  revalidatePath("/library");
  revalidatePath(`/show/${tmdbId}`);
  return { added };
}

/**
 * التراجع عن «شاهدتُه كله» — يحذف ما أضافته تلك الضغطة لا أكثر.
 *
 * ولذلك لا يُسمّى «إلغاء المشاهدة»: حذف كل حلقات مسلسلٍ بضغطةٍ واحدة
 * يمحو سجلّاً بناه صاحبه على سنوات، وهذا ليس تراجعاً بل إتلاف. الحذف
 * مُجمَّعٌ بالمواسم — صفٌّ لكل حلقة يعني مئتَي رحلة إلى قاعدة البيانات.
 */
export async function unmarkEpisodes(input: {
  showTmdbId: number;
  episodes: { s: number; e: number }[];
}) {
  const showTmdbId = intId(input.showTmdbId);
  const eps = (input.episodes ?? [])
    .slice(0, 5000)
    .map((x) => ({ s: intIn(x.s, 0, 1000), e: intIn(x.e, 1, 20_000) }));
  if (!eps.length) return;

  const { supabase, user } = await requireUser("ep", 120, 60_000);

  const bySeason = new Map<number, number[]>();
  for (const x of eps) {
    const list = bySeason.get(x.s);
    if (list) list.push(x.e);
    else bySeason.set(x.s, [x.e]);
  }

  for (const [season, numbers] of bySeason) {
    const { error } = await supabase
      .from("watched_episodes")
      .delete()
      .match({ user_id: user.id, show_tmdb_id: showTmdbId, season_number: season })
      .in("episode_number", numbers);
    if (error) fail(error);
  }

  revalidatePath("/");
  revalidatePath("/library");
  revalidatePath(`/show/${showTmdbId}`);
}

/**
 * 🆕 D-1505 — **«غيّر يوم المشاهدة»** من سجلّ المشاهدة (تصميمُ «أ»: «عدّل الحلقات أو الوقت»). التسجيلُ التلقائيُّ وإشاراتُ
 * Stremio تختم بلحظة الجواب لا لحظة المشاهدة — ومن شاهد أمس وأجاب اليوم يرى الحلقةَ في يومٍ خاطئ.
 *
 * - **إزاحةُ أيّامٍ لا وقتٌ جديد**: كلُّ صفٍّ يُزاح بالأيّام نفسِها فتبقى ساعتُه وترتيبُ الحلقات بينها كما كان.
 * - **لا مستقبل**: ما تجاوز الآن يُقصّ إلى الآن.
 * - الصفوفُ بمفاتيحها الطبيعيّة (الحلقةُ أو الفيلم) وبجلسة العضو — RLS تحرس، وشرطُ المالك مكتوبٌ أيضاً.
 * - **«المكتبة» و«الإحصائيات» تُبطَل** — الأسبوعُ وسلسلةُ الأيّام تُحسب من هذا الطابع.
 */
export async function moveWatchDay(input: MoveWatchDayBody) {
  const tmdbId = intId(input?.tmdbId);
  /* 🆕 T975 — «غيّر يوم المشاهدة» صار لوحةَ «متى شاهدتها؟» نفسَها (ثماني سنوات للخلف)، فالمدى بقدرها لا سنةٌ واحدة */
  const shift = intIn(input?.shiftDays, -3660, 3660);
  if (shift === 0) return;
  const movie = input?.mediaType === "movie";
  const eps = movie
    ? []
    : (input?.episodes ?? []).slice(0, 500).map((x) => ({ s: intIn(x?.s, 0, 1000), e: intIn(x?.e, 1, 20_000) }));
  if (!movie && !eps.length) return;
  const { supabase, user } = await requireUser("ep", 120, 60_000);
  const table = movie ? "watched_movies" : "watched_episodes";
  let q = supabase.from(table).select(movie ? "id, watched_at" : "id, watched_at, season_number, episode_number").eq("user_id", user.id);
  q = movie ? q.eq("movie_tmdb_id", tmdbId) : q.eq("show_tmdb_id", tmdbId).in("season_number", [...new Set(eps.map((x) => x.s))]);
  const { data, error } = await q.limit(5000);
  if (error) fail(error);
  const want = new Set(eps.map((x) => `${x.s}-${x.e}`));
  const rows = ((data ?? []) as unknown as { id: number; watched_at: string; season_number?: number; episode_number?: number }[]).filter(
    (r) => movie || want.has(`${r.season_number}-${r.episode_number}`),
  );
  const now = Date.now();
  const updates: { id: number; next: string }[] = [];
  for (const r of rows) {
    const at = new Date(r.watched_at).getTime();
    if (!Number.isFinite(at)) continue;
    updates.push({ id: r.id, next: new Date(Math.min(now, at + shift * 86_400_000)).toISOString() });
  }
  /* A-30 (المدقّق ٢٨ أكتوبر) — كان كلُّ صفٍّ ينتظر الذي قبله: موسمٌ طويلٌ مئاتُ الرحلات المتتالية، فيبطؤ الطلبُ وقد يبلغ
     حدَّ الدالّة. دفعاتٌ صغيرةٌ متوازية (عشرون معاً) تقصّر الانتظار ولا تُغرق القاعدةَ بمئات الطلبات دفعةً واحدة؛ والنتيجةُ
     نفسُها — كلُّ صفٍّ بإزاحته، بجلسة العضو وشرطِ المالك. وأوّلُ خطأٍ في الدفعة يُفشل الطلبَ كما كان. */
  const BATCH = 20;
  for (let i = 0; i < updates.length; i += BATCH) {
    const results = await Promise.all(
      updates
        .slice(i, i + BATCH)
        .map((u) => supabase.from(table).update({ watched_at: u.next }).match({ id: u.id, user_id: user.id })),
    );
    const bad = results.find((x) => x.error);
    if (bad?.error) fail(bad.error);
  }
  revalidatePath("/");
  revalidatePath("/activity");
  revalidatePath("/library");
}

/**
 * 🆕 **إلغاءُ مشاهدة المسلسل كلِّه** (D-538، تصميمُ أحمد: «اضغط زر الصح
 * مرة ثانية لإلغاء التحديد»).
 *
 * **ولماذا فعلٌ مستقلٌّ لا `unmarkEpisodes` بقائمة**: القائمةُ تُبنى
 * بقراءةِ ما شُوهد أوّلاً — **رحلةٌ كاملةٌ قبل الحذف، وسقفُ خمسةِ آلافٍ
 * قد يُجاوَز في مسلسلٍ طويل.** **وهنا شرطُ الحذف هو المسلسلُ نفسُه**،
 * فجملةٌ واحدة.
 *
 * **وتُرجع ما حذفته** كي يصحّ التراجع: **الزرُّ لا يظهر إلا والمسلسلُ
 * مُشاهَدٌ بالكامل**، **فإعادةُ الوسم تُعيد الحالَ كما كان بالضبط**
 * (D-047: «تراجَع بعد» لا «أكِّد قبل»).
 *
 * ⚠️ **ولا تمسّ المتابعة**: من ألغى تأشيرَ المشاهدة لم يقل إنه لا يتابع
 * — **وفعلٌ يفعل شيئين يُفاجئ صاحبَه** (D-238).
 */
export async function unmarkShow(showTmdbIdRaw: number): Promise<number> {
  const showTmdbId = intId(showTmdbIdRaw);
  const { supabase, user } = await requireUser("ep", 120, 60_000);

  const { data, error } = await supabase
    .from("watched_episodes")
    .delete()
    .match({ user_id: user.id, show_tmdb_id: showTmdbId })
    .select("episode_number");
  if (error) fail(error);

  revalidatePath("/");
  revalidatePath("/library");
  revalidatePath(`/show/${showTmdbId}`);
  return (data ?? []).length;
}

/**
 * الإبلاغ عن مراجعة.
 *
 * بديلٌ عن «عدم الإعجاب» لا مكمّلٌ له (review_reports.sql): الديسلايك يقع
 * على رأي شخصٍ لا على عمل، والحكم على العمل موجودٌ أدقّ منه — تقييمٌ من
 * ١ إلى ١٠.
 *
 * ولا يعود عدّاداً: الدالّة لا تُرجع كم بلاغاً على المراجعة، ولا تكشف من
 * أبلغ. البلاغ فعلٌ صامتٌ يصل إلى صاحب التطبيق، وعدّادٌ ظاهر يحوّله إلى
 * وسام عار. والإخفاء عند العاشر يجري في مُشغِّل SQL لا هنا — كي يصحّ مهما
 * كان الباب الذي دخل منه البلاغ.
 *
 * وتكرارُه بلا أثر: المفتاح الأساسي يمنع بلاغين من شخصٍ واحد على مراجعة
 * واحدة، فالضغطة الثانية `ignoreDuplicates` لا خطأً في وجه المستخدم.
 */
export async function reportReview(input: {
  reviewUserId: string;
  tmdbId: number;
  mediaType: MediaType;
  reason?: string;
}) {
  const reviewUserId = uuid(input.reviewUserId);
  const tmdbId = intId(input.tmdbId);
  const mediaType = asMediaType(input.mediaType);

  const { supabase, user } = await requireUser("report", 10, 60_000);
  if (user.id === reviewUserId) return;

  const reason = (input.reason ?? "").replace(/\s+/g, " ").trim().slice(0, 300);

  const { error } = await supabase.from("review_reports").upsert(
    {
      review_user_id: reviewUserId,
      tmdb_id: tmdbId,
      media_type: mediaType,
      reporter_id: user.id,
      reason: reason || null,
    },
    { onConflict: "review_user_id,tmdb_id,media_type,reporter_id", ignoreDuplicates: true },
  );
  if (error) fail(error);
}

// ============================================================
//  الرسائل — مشاركة عملٍ مع صديق، وردٌّ عليه
//
//  الحارس في SQL لا هنا: الإدراج يشترط متابعةً متبادلة (are_mutual)
//  والقراءة لطرفَي الخيط وحدهما (shares.sql). فمنتقي الأشخاص لا يعرض
//  إلا المتابَعين المتبادلين، والقاعدة تردّ ما سواهم.
// ============================================================

/** المتابَعون المتبادلون — من أتابعه ويتابعني — لمنتقي «أرسِله لـ…» */
export async function myMutualFollows(): Promise<PersonLite[]> {
  const { supabase, user } = await requireUser();
  const [out, inc] = await Promise.all([
    supabase.from("user_follows").select("following_id").eq("follower_id", user.id).limit(200),
    supabase.from("user_follows").select("follower_id").eq("following_id", user.id).limit(200),
  ]);
  const following = new Set((out.data ?? []).map((r) => r.following_id));
  const mutual = [
    ...new Set((inc.data ?? []).map((r) => r.follower_id)),
  ].filter((id) => following.has(id));
  if (!mutual.length) return [];
  const { data: people } = await supabase
    .from("public_profiles")
    .select(PERSON_COLS)
    .in("id", mutual);
  return (people ?? []) as PersonLite[];
}

/** إرسال عملٍ إلى صديق مع سطرٍ اختياري — القاعدة تشترط المتابعة المتبادلة */
export async function sendShare(input: {
  recipientId: string;
  tmdbId: number;
  mediaType: MediaType;
  title: string | null;
  posterPath: string | null;
  note?: string | null;
}) {
  const recipientId = uuid(input.recipientId);
  const tmdbId = intId(input.tmdbId);
  const mediaType = asMediaType(input.mediaType);
  const title = input.title ? String(input.title).slice(0, 300) : null;
  const posterPath = safeImagePath(input.posterPath);
  const note = (input.note ?? "").replace(/\s+/g, " ").trim().slice(0, 280) || null;

  const { supabase, user } = await requireUser("share", 20, 60_000);
  if (user.id === recipientId) {
    throw new Error("لا يمكنك إرسال عملٍ إلى نفسك / You can't send this to yourself");
  }

  const { error } = await supabase.from("title_shares").insert({
    sender_id: user.id,
    recipient_id: recipientId,
    tmdb_id: tmdbId,
    media_type: mediaType,
    title,
    poster_path: posterPath,
    note,
  });
  if (error) fail(error);
  notifyMessage({ to: recipientId, actorId: user.id, text: note, sharedTitle: title });
  await presenceOnSend(supabase);
  revalidatePath("/people");
}

/**
 * مشاركة قائمةٍ لصديق — صفٌّ منظَّم لا رابطٌ في نصٍّ حر (D-051/D-066).
 *
 * الاسم والعدّة يُقرآن هنا لا يُستلمان من العميل (روح D-052: الزرّ لا يحمل
 * البيانات)؛ والقاعدة تشترط المتابعة المتبادلة وأن تكون القائمة معلنةً
 * ولي — الخاصّة لا يفتحها المستلم أصلاً فمشاركتها وعدٌ كاذب.
 */
export async function sendListShare(input: {
  recipientId: string;
  listId: string;
  note?: string | null;
}) {
  const recipientId = uuid(input.recipientId);
  const listId = uuid(input.listId);
  const note = (input.note ?? "").replace(/\s+/g, " ").trim().slice(0, 280) || null;

  const { supabase, user } = await requireUser("share", 20, 60_000);
  if (user.id === recipientId) {
    throw new Error("لا يمكنك إرسال القائمة إلى نفسك / You can't send this to yourself");
  }

  const [{ data: list }, { count }] = await Promise.all([
    supabase
      .from("user_lists")
      .select("id, name, is_public")
      .match({ id: listId, user_id: user.id })
      .maybeSingle(),
    supabase
      .from("user_list_items")
      .select("*", { count: "exact", head: true })
      .eq("list_id", listId),
  ]);
  if (!list) throw new Error("القائمة غير موجودة / List not found");
  if (!list.is_public) {
    throw new Error("اجعل القائمة معلنةً أولاً / Make the list public first");
  }

  const { error } = await supabase.from("list_shares").insert({
    sender_id: user.id,
    recipient_id: recipientId,
    list_id: listId,
    list_name: String(list.name ?? "").slice(0, 300) || null,
    item_count: count ?? null,
    note,
  });
  if (error) fail(error);
  notifyMessage({ to: recipientId, actorId: user.id, text: note, sharedTitle: String(list.name ?? "").slice(0, 300) || null, isList: true });
  await presenceOnSend(supabase);
  revalidatePath("/people");
}

/** متابِعيّ — لمنتقي «من يرى مكتبتي» (D-070): من يتابعني، لا من أتابعه */

/**
 * أسماء متابعة شخصٍ ما — لورقتَي «متابِعون/متابَعون» في ملفه العام
 * (دفعة أحمد الثالثة). الصفوف عالمية القراءة (D-013) والأسماء من
 * public_profiles (إخفاء الاسم مقطوعٌ في العرض نفسه — D-011)؛ والقفل
 * (هجرة 43) يُفرغ الجواب لغير صاحب الحساب.
 */
export async function peopleFollowsOf(
  targetId: string,
  dir: "followers" | "following",
): Promise<PersonLite[]> {
  if (!/^[0-9a-f-]{36}$/i.test(targetId)) return [];

  /* ⚖️ 🆕 **والورقةُ تُفتح للزائر** (D-632، بحكم أحمد: «نعم يفتحها»):
     كان الفعلُ يبدأ بـ`requireUser` **فيرى الزائرُ العددَ ولا يرى مَن**
     — **وقائمةُ متابِعين ملفُّهم كلُّهم عامّ ليست سرّاً يُحرس بالتسجيل**
     (D-627: ما يُقرأ يُفتح، وما يُكتب يُطلب له حساب).

     🔑 **والقواعدُ الأربعُ انتقلت إلى القاعدة** (`follow_people` —
     الهجرة ١٣٩، نمطُ D-145): القفلُ (`hide_follow_lists`) وخصوصيّةُ
     الحساب والحظرُ وإخفاءُ الاسم **كانت موزّعةً بين هذا الفعل وسياسةِ
     الجدول** — **ونصٌّ واحدٌ لا يفترق عن نفسه بين قارئَين.**
     **والجدولُ `user_follows` يبقى مغلقاً على الزائر** (D-631). */
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  /* **وحدُّ الزائر بعنوانه** (سابقةُ `/api/search` في D-627): معرّفٌ لا
     يملكه لا يصلح مفتاحَ سلّة، **وسلّةٌ واحدةٌ للزوّار كلِّهم تُقفل
     الورقةَ على أوّل فضوليّ.** */
  const ip =
    (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "anon";
  if (!allow(`${user?.id ?? ip}:follows`, 30, 10_000)) return [];

  /* 🆕 T633 — الصفحاتُ (هجرة ٢٨٠) لا الدالّةُ القديمة التي تقف عند ٢٠٠ بصمت: ورقةُ الويب والإشاراتُ وأعضاءُ القائمة يرون الكلَّ
     (خمسُ صفحاتٍ من ٥٠٠ حدٌّ أعلى يحمي الطلب). والقديمةُ احتياطٌ إن غابت الجديدة */
  const all: PersonLite[] = [];
  let before: string | null = null;
  let beforeId: string | null = null;
  for (let page = 0; page < 5; page++) {
    const r = await supabase.rpc("follow_people_page", { target: targetId, dir, before, before_id: beforeId, lim: 500 });
    if (r.error) {
      if (page > 0) break;
      const { data, error } = await supabase.rpc("follow_people", { target: targetId, dir });
      if (error) return [];
      /* 🆕 **وحالةُ الحساب تُلحق** (D-773ب) — الدالّةُ لا تعيدها */
      return withIdentities((data ?? []) as PersonLite[]);
    }
    const rows = (r.data ?? []) as (PersonLite & { followed_at: string })[];
    for (const p of rows) all.push({ id: p.id, nickname: p.nickname, username: p.username, avatar_url: p.avatar_url, hide_name: p.hide_name });
    if (rows.length < 500) break;
    before = rows[rows.length - 1].followed_at;
    beforeId = rows[rows.length - 1].id;
  }
  return withIdentities(all);
}

/**
 * 🆕 T633 — **قائمةُ المتابِعين بالصفحات** (هجرة ٢٨٠ · أحمد ٢٩ نوفمبر: «اصلحها»). `follow_people` تقف عند ٢٠٠ بصمت؛
 * `follow_people_page` تمشي بمؤشّر (وقتُ المتابعة، معرّفُ الشخص) بالقواعد الأربع نفسِها. وإن غابت الدالّةُ (قاعدةٌ قبل الهجرة)
 * رجعنا إلى القديمة صفحةً واحدة — فلا يسبق الكودُ الهجرةَ بقائمةٍ فارغة.
 */
export async function peopleFollowsPage(
  targetId: string,
  dir: "followers" | "following",
  cursor: { before: string; before_id: string } | null,
  lim = 100,
): Promise<{ people: (PersonLite & { followed_at?: string })[]; next: { before: string; before_id: string } | null }> {
  if (!/^[0-9a-f-]{36}$/i.test(targetId)) return { people: [], next: null };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() || "anon";
  /* حدُّ المعدّل خطأٌ لا صفحةٌ فارغة: صفحةٌ فارغةٌ بلا مؤشّرٍ تُقرأ «انتهت القائمة» (مراجعةُ الآيفون) — `handle` يحوّلها إلى `rate_limited` */
  if (!allow(`${user?.id ?? ip}:follows`, 30, 10_000)) throw new Error("طلبات كثيرة");
  /* صفٌّ زائدٌ يقول إن بقي بعد الصفحة شيء — بلا عدٍّ ثانٍ */
  const { data, error } = await supabase.rpc("follow_people_page", {
    target: targetId,
    dir,
    before: cursor?.before ?? null,
    before_id: cursor?.before_id ?? null,
    lim: lim + 1,
  });
  if (error) {
    if (cursor) return { people: [], next: null };
    return { people: await peopleFollowsOf(targetId, dir), next: null };
  }
  const rows = (data ?? []) as (PersonLite & { followed_at: string })[];
  const page = rows.slice(0, lim);
  const last = page[page.length - 1];
  return {
    people: await withIdentities(page),
    next: rows.length > lim && last ? { before: last.followed_at, before_id: last.id } : null,
  };
}

export async function myFollowersList(): Promise<PersonLite[]> {
  const { supabase, user } = await requireUser();
  const { data } = await supabase
    .from("user_follows")
    .select("follower_id")
    .eq("following_id", user.id)
    .limit(200);
  const ids = [...new Set((data ?? []).map((r) => r.follower_id))];
  if (!ids.length) return [];
  const { data: people } = await supabase
    .from("public_profiles")
    .select(PERSON_COLS)
    .in("id", ids);
  return (people ?? []) as PersonLite[];
}

/** من أتابعهم — لورقة دعوة المجتمع (هجرة 42): «أضيف من اللي متابعهم» */
export async function myFollowingList(): Promise<PersonLite[]> {
  const { supabase, user } = await requireUser();
  const { data } = await supabase
    .from("user_follows")
    .select("following_id")
    .eq("follower_id", user.id)
    .limit(200);
  const ids = [...new Set((data ?? []).map((r) => r.following_id))];
  if (!ids.length) return [];
  const { data: people } = await supabase
    .from("public_profiles")
    .select(PERSON_COLS)
    .in("id", ids);
  return (people ?? []) as PersonLite[];
}

/* ===== دعوات المجتمعات (هجرة 42) ===== */

/** المالك يدعو شخصاً — سياسة الإدراج تتحقق من الملكية في SQL */
export async function inviteToCommunity(communityId: string, userId: string) {
  communityId = uuid(communityId);
  userId = uuid(userId);
  const { supabase, user } = await requireUser("community", 20, 60_000);
  if (userId === user.id) throw new Error("لا تدعُ نفسك");
  const { error } = await supabase
    .from("community_invites")
    .upsert({ community_id: communityId, user_id: userId });
  if (error) fail(error);
}

/** المالك يلغي دعوةً معلّقة */
export async function cancelCommunityInvite(communityId: string, userId: string) {
  communityId = uuid(communityId);
  userId = uuid(userId);
  const { supabase } = await requireUser("community", 20, 60_000);
  const { error } = await supabase
    .from("community_invites")
    .delete()
    .match({ community_id: communityId, user_id: userId });
  if (error) fail(error);
}

/** المدعوّ يقبل — الـRPC يتحقق من الدعوة ثم يُدخِله ويحذفها */
export async function acceptCommunityInvite(communityId: string) {
  communityId = uuid(communityId);
  const { supabase } = await requireUser("community", 20, 60_000);
  const { error } = await supabase.rpc("accept_community_invite", {
    p_community: communityId,
  });
  if (error) fail(error);
  revalidatePath("/people");
}

/** المدعوّ يرفض — يحذف صفّ دعوته */
export async function rejectCommunityInvite(communityId: string) {
  communityId = uuid(communityId);
  const { supabase, user } = await requireUser("community", 20, 60_000);
  const { error } = await supabase
    .from("community_invites")
    .delete()
    .match({ community_id: communityId, user_id: user.id });
  if (error) fail(error);
  revalidatePath("/people");
}

/** من منحتُهم رؤية مكتبتي — لقسم الإعدادات (D-070) */
export async function myLibraryGrants(): Promise<PersonLite[]> {
  const { supabase, user } = await requireUser();
  const { data } = await supabase
    .from("library_grants")
    .select("grantee_id, created_at")
    .eq("owner_id", user.id)
    .order("created_at", { ascending: false })
    .limit(200);
  const ids = (data ?? []).map((r) => r.grantee_id);
  if (!ids.length) return [];
  const { data: people } = await supabase
    .from("public_profiles")
    .select(PERSON_COLS)
    .in("id", ids);
  const rank = new Map(ids.map((id, i) => [id, i]));
  return ((people ?? []) as PersonLite[]).sort(
    (a, b) => (rank.get(a.id) ?? 1e9) - (rank.get(b.id) ?? 1e9),
  );
}

/**
 * منحُ رؤية مكتبتي لشخصٍ أو سحبُها (D-070) — تُطوى في can_view_profile
 * فتفتح دوال الملف الخمس نفسها بلا بابٍ جديد (library_grants.sql).
 */
export async function setLibraryGrant(granteeId: string, grant: boolean) {
  granteeId = uuid(granteeId);
  const { supabase, user } = await requireUser("share", 30, 60_000);
  if (granteeId === user.id) {
    throw new Error("مكتبتك مرئيةٌ لك دائماً / Your library is always visible to you");
  }
  if (grant) {
    const { error } = await supabase
      .from("library_grants")
      .upsert({ owner_id: user.id, grantee_id: granteeId }, { onConflict: "owner_id,grantee_id" });
    if (error) fail(error);
    /* 🆕 T496 (أحمد «نضيف إشعاره») — الممنوحُ يُخبَر؛ مفتاحُ السجلّ يمنع رنّةً ثانيةً لمنحٍ يُسحب ويُعاد */
    notifySignal({ to: granteeId, kind: "library_grant", actorId: user.id, dedupe: `library_grant:${user.id}:${granteeId}` });
  } else {
    const { error } = await supabase
      .from("library_grants")
      .delete()
      .match({ owner_id: user.id, grantee_id: granteeId });
    if (error) fail(error);
  }
}

/**
 * حفظ قائمة غيرك أو إلغاء حفظها — مرجعٌ حيّ لا نسخة (D-068).
 * الحارس في SQL: القائمة معلنةٌ وليست لي (list_saves.sql).
 */
export async function saveList(listId: string, save: boolean) {
  listId = uuid(listId);
  const { supabase, user } = await requireUser("share", 30, 60_000);
  if (save) {
    const { error } = await supabase
      .from("list_saves")
      .upsert({ user_id: user.id, list_id: listId }, { onConflict: "user_id,list_id" });
    if (error) fail(error);
    /* 🆕 T498 (البند ١٠) — صاحبُ القائمة يُخبَر بالحفظ؛ قائمةٌ خاصّة لا تُحفظ أصلاً، ومفتاحُ السجلّ يمنع رنّةً ثانية */
    const { data: l } = await supabase.from("user_lists").select("user_id").eq("id", listId).maybeSingle();
    const owner = (l as { user_id?: string } | null)?.user_id;
    if (owner) notifySignal({ to: owner, kind: "list_save", actorId: user.id, listId, dedupe: `list_save:${user.id}:${listId}` });
  } else {
    const { error } = await supabase
      .from("list_saves")
      .delete()
      .match({ user_id: user.id, list_id: listId });
    if (error) fail(error);
  }
  revalidatePath("/lists");
  revalidatePath(`/lists/${listId}`);
}

/**
 * 🆕 **إعجابٌ بقائمة غيرك أو سحبُه** (أحمد ١٩ نوفمبر ٢٠٢٦، الهجرة ٢٤٩): «لازم يكون فيه اعجاب و الاضافة للقوائم
 * منفصله عنها» — القلبُ كان الحفظ، فصار إعجاباً لا يضيف القائمةَ إلى قوائمك.
 * الحارسُ في SQL شرطُ الحفظ نفسُه: معلنةٌ وليست لي (`list_likes` في ٢٤٩). وصاحبُ القائمة يُبلَّغ بأوّل إعجابٍ (٤أ).
 */
export async function likeList(listId: string, like: boolean) {
  listId = uuid(listId);
  const { supabase, user } = await requireUser("share", 30, 60_000);
  if (like) {
    const { error } = await supabase
      .from("list_likes")
      .upsert({ user_id: user.id, list_id: listId }, { onConflict: "user_id,list_id", ignoreDuplicates: true });
    if (error) fail(error);
    const { data: l } = await supabase.from("user_lists").select("user_id").eq("id", listId).maybeSingle();
    const owner = (l as { user_id?: string } | null)?.user_id;
    if (owner) notifySignal({ to: owner, kind: "list_like", actorId: user.id, listId, dedupe: `list_like:${user.id}:${listId}` });
  } else {
    const { error } = await supabase
      .from("list_likes")
      .delete()
      .match({ user_id: user.id, list_id: listId });
    if (error) fail(error);
  }
  revalidatePath("/lists");
  revalidatePath(`/lists/${listId}`);
}

/**
 * 🆕 **القوائمُ المشتركة** (أحمد ٤ نوفمبر ٢٠٢٦ — البند ٢ · الهجرة ٢٣٤).
 *
 * ثلاثةُ أفعالٍ بثلاث دوالٍّ في القاعدة، **والحرّاسُ هناك كلُّهم** (D-302): الدعوةُ لصاحبها ولمن يتابعهم (١أ)،
 * وعشرةٌ مع صاحبها (٤ب)، والذكيّةُ وقوائمُ لوبز لا تُشارَك؛ والقبولُ للمدعوِّ وحدَه؛ والإزالةُ لصاحبها
 * والمغادرةُ للعضو. ما هنا ترجمةُ الرفض إلى سببٍ يُقرأ، والتنبيهُ للدعوة وحدَها (٦ب: لا تنبيهَ للإضافة).
 */
export type ListMembersResult = { ok: true; count: number } | { ok: false; reason: "full" | "not_allowed" };

export async function inviteListMembers(listId: string, userIds: string[]): Promise<ListMembersResult> {
  listId = uuid(listId);
  const ids = [...new Set((Array.isArray(userIds) ? userIds : []).slice(0, 20).map((u) => uuid(u)))];
  const { supabase, user } = await requireUser("list", 10, 60_000);
  if (!ids.length) return { ok: true, count: 0 };

  /* من كان مدعوّاً أو عضواً قبلُ لا يُنبَّه ثانيةً — التنبيهُ للمدعوِّين الجدد في هذه الضغطة وحدَهم */
  const { data: before } = await supabase.from("list_members").select("user_id").eq("list_id", listId);
  const had = new Set((before ?? []).map((r) => r.user_id as string));

  const { data, error } = await supabase.rpc("invite_list_members", { p_list: listId, p_users: ids });
  if (error) {
    const msg = String(error.message ?? "");
    if (msg.includes("list_members_full")) return { ok: false, reason: "full" };
    if (msg.includes("list_not_owner") || msg.includes("list_not_shareable")) return { ok: false, reason: "not_allowed" };
    fail(error);
  }
  const { data: after } = await supabase.from("list_members").select("user_id").eq("list_id", listId).eq("status", "pending");
  for (const r of after ?? []) {
    const to = r.user_id as string;
    if (!had.has(to) && ids.includes(to)) {
      notifySignal({ to, kind: "list_invite", actorId: user.id, listId, dedupe: `list_invite:${user.id}:${to}:${listId}` });
    }
  }
  revalidatePath(`/lists/${listId}`);
  return { ok: true, count: typeof data === "number" ? data : 0 };
}

export async function respondListInvite(listId: string, accept: boolean): Promise<"active" | "declined"> {
  listId = uuid(listId);
  const { supabase, user } = await requireUser("list", 20, 60_000);
  /* 🆕 T498 (البند ٨) — من دعاك يُخبَر بجوابك: يُقرأ قبل الجواب لأنّ الاعتذارَ يحذف الصفّ */
  const { data: inv } = await supabase
    .from("list_members")
    .select("invited_by")
    .match({ list_id: listId, user_id: user.id, status: "pending" })
    .maybeSingle();
  const { data, error } = await supabase.rpc("respond_list_invite", { p_list: listId, p_accept: !!accept });
  if (error) fail(error);
  const inviter = (inv as { invited_by?: string | null } | null)?.invited_by;
  if (inviter) {
    const kind = data === "active" ? "list_invite_accepted" : "list_invite_declined";
    notifySignal({ to: inviter, kind, actorId: user.id, listId, dedupe: `${kind}:${user.id}:${listId}:${new Date().toISOString().slice(0, 10)}` });
  }
  revalidatePath("/lists");
  revalidatePath(`/lists/${listId}`);
  return data === "active" ? "active" : "declined";
}

/** صاحبُها يزيل عضواً أو يلغي دعوتَه · والعضوُ يغادر (`userId` = نفسُه) — الأعمالُ التي أضافها تبقى */
export async function removeListMember(listId: string, userId: string): Promise<void> {
  listId = uuid(listId);
  userId = uuid(userId);
  const { supabase, user } = await requireUser("list", 20, 60_000);
  /* 🆕 T498 (البند ٩) — صاحبُها أخرج عضواً فعّالاً ⇒ يُخبَر؛ المغادرةُ وإلغاءُ دعوةٍ لم تُقبل صامتان (الشرطُ نفسُه في ٢٥٦) */
  let wasActive = false;
  if (userId !== user.id) {
    const { data: m } = await supabase.from("list_members").select("status").match({ list_id: listId, user_id: userId }).maybeSingle();
    wasActive = (m as { status?: string } | null)?.status === "active";
  }
  const { error } = await supabase.rpc("remove_list_member", { p_list: listId, p_user: userId });
  if (error) fail(error);
  if (wasActive) notifySignal({ to: userId, kind: "list_removed", actorId: user.id, listId, dedupe: `list_removed:${user.id}:${userId}:${listId}:${new Date().toISOString().slice(0, 10)}` });
  revalidatePath("/lists");
  revalidatePath(`/lists/${listId}`);
}

/**
 * 🆕 **حفظُ رأيك في قائمةِ غيرك** (D-327، الهجرة ١٠٣).
 *
 * **صفٌّ واحدٌ لكلِّ (قارئ، قائمة)** — والمفتاحُ المركَّب يمنع الثاني،
 * **فالتعديلُ `upsert` لا صفٌّ جديد** (D-263). **والحرّاسُ في القاعدة**:
 * قائمةٌ معلنةٌ وليست لي شرطٌ في `with check` — **وحدٌّ في الواجهة وحدَها
 * ليس حدّاً** (D-302).
 */
export async function saveListReview(input: {
  listId: string;
  rating: number;
  body?: string | null;
  hasSpoiler?: boolean;
}) {
  const listId = uuid(input.listId);
  const rating = Math.max(1, Math.min(10, Math.round(Number(input.rating) || 0)));
  const body = (input.body ?? "").trim().slice(0, 2000) || null;
  const { supabase, user } = await requireUser("review", 20, 60_000);

  const { error } = await supabase.from("list_reviews").upsert(
    {
      user_id: user.id,
      list_id: listId,
      rating,
      body,
      has_spoiler: !!input.hasSpoiler,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,list_id" },
  );
  if (error) fail(error);
  /* 🆕 D-1305 — صاحبُ القائمة يُبلَّغ مرّةً: التعديلُ `upsert` والمفتاحُ يمنع رنّةً لكلِّ حفظ */
  {
    const { data: owner } = await supabase.from("user_lists").select("user_id").eq("id", listId).maybeSingle();
    const to = (owner as { user_id?: string } | null)?.user_id;
    if (to) notifySignal({ to, kind: "list_review", actorId: user.id, listId, dedupe: `list_review:${user.id}:${listId}` });
  }
  revalidatePath(`/lists/${listId}`);
}

/** سحبُ رأيي — **يحذف صفّي وحدَه**، ولا يمسّ تقييمَ غيري (D-238) */
export async function deleteListReview(listId: string) {
  listId = uuid(listId);
  const { supabase, user } = await requireUser("review", 20, 60_000);
  const { error } = await supabase
    .from("list_reviews")
    .delete()
    .match({ user_id: user.id, list_id: listId });
  if (error) fail(error);
  revalidatePath(`/lists/${listId}`);
}

/**
 * **بابُ البلاغ** — **سطحٌ عامٌّ جديدٌ بلا بلاغ هو كيف تُولد المشكلة**
 * (D-193). وصفةُ `reportReview` حرفاً: بلاغٌ واحدٌ لكل شخصٍ (المفتاحُ
 * المركَّب)، **والإخفاءُ عند العاشر يقع في مُشغِّلٍ في القاعدة لا هنا.**
 */
export async function reportListReview(input: { listId: string; reviewUserId: string }) {
  const listId = uuid(input.listId);
  const reviewUserId = uuid(input.reviewUserId);
  const { supabase, user } = await requireUser("report", 10, 60_000);
  if (user.id === reviewUserId) return;
  const { error } = await supabase.from("list_review_reports").upsert(
    { review_user_id: reviewUserId, list_id: listId, reporter_id: user.id },
    { onConflict: "review_user_id,list_id,reporter_id" },
  );
  if (error) fail(error);
}

/**
 * 🆕 **إعجابٌ بمراجعة قائمة، أو سحبُه** (D-370، الهجرة ١١٣).
 *
 * **توأمُ `toggleReviewLike` بجدولٍ آخر ومفتاحٍ فيه قائمةٌ بدل عمل** —
 * والحراسةُ كلُّها في القاعدة كسابقتها: المفتاحُ الأساسيُّ يمنع التكرار،
 * والسياسةُ تمنع الكتابةَ باسم غيرك والإعجابَ برأي نفسك.
 *
 * **و`revalidatePath` لصفحة القائمة وحدَها**: القلبُ يُنقر من تبويب
 * تقييماتها ومن خطّ المجتمع، **والزرُّ متفائلٌ يملك عدّادَه** — فتجديدُ
 * `/people` مع كلِّ قلبٍ يعيد بناءَ خطٍّ من ستّين صفّاً ثمناً لرقمٍ رُسم
 * أصلاً (نصُّ `toggleActivityLike`).
 */
export async function toggleListReviewLike(
  reviewUserId: string,
  listId: string,
  liked: boolean,
) {
  reviewUserId = uuid(reviewUserId);
  listId = uuid(listId);
  const { supabase, user } = await requireUser();
  const key = { review_user_id: reviewUserId, list_id: listId, liker_id: user.id };

  const { error } = liked
    ? await supabase.from("list_review_likes").delete().match(key)
    : await supabase.from("list_review_likes").insert(key);

  /* A-37 — كأختها: إعجابٌ موجودٌ أصلاً ليس خطأً */
  if (error?.code === "23505") return;
  if (error) fail(error);
  if (!liked && reviewUserId !== user.id)
    notifySignal({ to: reviewUserId, kind: "like_list_review", actorId: user.id, listId, dedupe: `like_list_review:${user.id}:${reviewUserId}:${listId}` });
  revalidatePath(`/lists/${listId}`);
}

/**
 * 🆕 **ردٌّ على مراجعة قائمة** (D-370) — **نفسُ دلوِ `addReviewReply`
 * وحدودِه حرفاً**: خمسةَ عشرَ في الدقيقة وألفُ حرف، **فلا يتعلّم
 * المستخدمُ قاعدتين لفعلٍ واحد.**
 *
 * **والمعرّفُ يعود مع الكتابة** (D-241) لتُصالَح النسخةُ التفاؤلية.
 */
export async function addListReviewReply(input: {
  reviewUserId: string;
  listId: string;
  body: string;
  parentId?: string | null;
}): Promise<NewReply | null> {
  const reviewUserId = uuid(input.reviewUserId);
  const listId = uuid(input.listId);
  const parentId = input.parentId ? uuid(input.parentId) : null;

  const { supabase, user } = await requireUser("reply", 15, 60_000);

  const body = String(input.body ?? "").replace(/\s{3,}/g, "  ").trim().slice(0, 1000);
  if (!body) return null;

  const { data, error } = await supabase
    .from("list_review_replies")
    .insert({
      review_user_id: reviewUserId,
      list_id: listId,
      user_id: user.id,
      body,
      parent_id: parentId,
    })
    .select("id, created_at")
    .single();
  if (error) fail(error);
  notifyReply({ kind: "list_reply", table: "list_review_replies", actorId: user.id, ownerId: reviewUserId, parentId, listId });
  /* 🆕 T498 (البند ٥) — من ذُكر بـ`@` ولم يصله «ردّ عليك» من الردِّ نفسِه */
  notifyMentions({ kind: "mention_list", table: "list_review_replies", replyId: String(data!.id), actorId: user.id, mentions: mentionsIn(body), text: body, ownerId: reviewUserId, parentId, listId });

  revalidatePath(`/lists/${listId}`);

  const who = await replyAuthor(supabase, user.id);
  return { replyId: String(data!.id), createdAt: String(data!.created_at), ...who };
}

/** 🆕 **حذفُ ردّي أنا** (D-370) — توأمُ `deleteMyReply`، والسياسةُ تحرسه */
export async function deleteMyListReviewReply(input: {
  replyId: string;
  listId: string;
}): Promise<void> {
  const replyId = uuid(input.replyId);
  const listId = uuid(input.listId);

  const { supabase, user } = await requireUser();
  const { error } = await supabase
    .from("list_review_replies")
    .delete()
    .match({ id: replyId, user_id: user.id });
  if (error) fail(error);

  revalidatePath(`/lists/${listId}`);
}

/**
 * 🆕 **الإبلاغُ عن ردٍّ على مراجعة قائمة** (D-370) — توأمُ `reportReply`
 * بحرفيّته: صامتٌ، لا يعود بعدّاد، **والإخفاءُ عند العاشر في مُشغِّل SQL
 * لا هنا**، وتكرارُه بلا أثر.
 */
export async function reportListReviewReply(input: {
  replyId: string;
  reason?: string;
}): Promise<void> {
  const replyId = uuid(input.replyId);
  const { supabase, user } = await requireUser("report", 10, 60_000);

  const reason = (input.reason ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
  const { error } = await supabase.from("list_reply_reports").upsert(
    { reply_id: replyId, reporter_id: user.id, reason: reason || null },
    { onConflict: "reply_id,reporter_id", ignoreDuplicates: true },
  );
  if (error) fail(error);
}

/** مجتمعاتي — غلاف فعلٍ لورقة «انشرها في مجتمعي» (rpc القائمة نفسها) */
export async function myCommunitiesList(): Promise<CommunityLite[]> {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("my_communities");
  if (error) fail(error);
  return ((data ?? []) as CommunityLite[]).map((c) => ({
    ...c,
    member_count: Number(c.member_count),
  }));
}

/**
 * 🆕 D-1380 — **رسالةٌ نصّيّةٌ مباشرة** (ينقض D-051: أحمد ١٢ أكتوبر «ج» ثمّ «ب»). أيُّ مستخدمٍ يراسل أيَّ مستخدم،
 * والبوّابُ واحدٌ في القاعدة (`can_message`، الهجرة ٢٠٠): الحظرُ أوّلاً، ثمّ المحادثةُ القائمة، ثمّ إعدادُ المستلم
 * («الكلّ» · «المتبادلون» · «لا أحد»). المحادثةُ القائمة تستمرّ ولو قفل الخاص («أ»).
 */
export async function sendDirectMessage(
  recipientId: string,
  body: string,
  media?: { gif_id?: string | null; image_path?: string | null; reply_to?: string | null },
) {
  recipientId = uuid(recipientId);
  const clean = String(body ?? "").trim();
  /* 🆕 D-1387 — GIF وحدَه أو صورةٌ بتعليقٍ اختياريّ (القيدُ نفسُه في الهجرة ٢٠٢) */
  const gif = media?.gif_id || null;
  const image = media?.image_path || null;
  if (clean.length > DM_MAX || (!clean && !gif && !image) || (gif && (image || clean))) {
    throw new Error("مدخل غير صالح / Invalid input");
  }
  const { supabase, user } = await requireUser("share", 30, 60_000);
  if (user.id === recipientId) {
    throw new Error("لا يمكنك مراسلة نفسك / You can't message yourself");
  }
  /* الصورةُ من مجلّد المرسِل وحدَه — لا يُرسَل ملفُّ غيرك (القاعدةُ ترفضه أيضاً) */
  if (image && !image.startsWith(`${user.id}/`)) throw new Error("مدخل غير صالح / Invalid input");
  const { error } = await supabase.from("direct_messages").insert({
    sender_id: user.id,
    recipient_id: recipientId,
    body: clean,
    ...(gif ? { gif_id: gif } : {}),
    ...(image ? { image_path: image } : {}),
    /* 🆕 D-1403 — الاقتباس: معرّفٌ وحدَه، والقاعدةُ ترفض أصلاً من محادثةٍ أخرى (`23514`، الهجرة ٢٠٣) */
    ...(media?.reply_to ? { reply_to: uuid(media.reply_to) } : {}),
  });
  if (error) {
    /* رفضُ البوّاب (`42501`) ليس عطلاً: المستلمُ قفل الخاص أو بينهما حظر — رسالةٌ تُقرأ لا «جرّب مرّة أخرى» */
    if (error.code === "42501") throw new Error("هذا الشخص لا يستقبل رسائل / This person isn't accepting messages");
    /* 🆕 D-1403 — المقتبَسُ من محادثةٍ أخرى أو زال قبل الإرسال: مدخلٌ غيرُ صالحٍ لا عطل */
    if (error.code === "23514" || error.code === "23503") throw new Error("مدخل غير صالح / Invalid input");
    fail(error);
  }
  notifyMessage({ to: recipientId, actorId: user.id, text: clean, media: gif ? "gif" : image ? "image" : null });
  await presenceOnSend(supabase);
  revalidatePath("/people");
}

/** 🆕 D-1380 — هل أقدر أن أراسل هذا الشخص الآن؟ (`can_message` نفسُه) — يرسم الملفُّ القفلَ منه. قبل الهجرة: المتابعةُ المتبادلة */
export async function canMessage(personId: string): Promise<boolean | null> {
  try {
    personId = uuid(personId);
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return null; /* الزائرُ لا يُحكم له — بابُ الدخول يسبق الرسالة */
    const { data, error } = await supabase.rpc("can_message", { a: user.id, b: personId });
    if (!error) return data === true;
    const { data: mutual } = await supabase.rpc("are_mutual", { a: user.id, b: personId });
    return mutual === true;
  } catch {
    return null;
  }
}

/** 🆕 D-1380 — «من يقدر يراسلني» */
export async function setDmPolicy(policy: DmPolicy) {
  const next = sanitizeDmPolicy(policy);
  const { supabase, user } = await requireUser("settings", 20, 60_000);
  const { error } = await supabase.from("profiles").update({ dm_policy: next }).eq("id", user.id);
  if (error) fail(error);
  revalidatePath("/profile/settings/privacy");
  return next;
}

/**
 * 🆕 D-1382 — **خلفيّةُ المحادثات كما يقرؤها السطحان** (الويبُ من الخيط، والتطبيقُ من `GET /api/v1/me/prefs/chat-bg`).
 *
 * `bg` المحفوظ و`shown` ما يُرسم فعلاً (`effectiveChatBg`) — منفصلان لأنّ من انتهى اشتراكُه يرى Loopz **ويبقى
 * اختيارُه محفوظاً**. **والمفضّلاتُ لا تُجلب إلّا حين يُفتح المنتقي** (`withChoices`): الخيطُ يحتاج الخلفيّةَ وحدَها،
 * وجلبُ تفاصيل ثمانية عشر عملاً من TMDB في كلِّ فتحِ محادثةٍ هدرٌ صرف.
 *
 * 🖼 **وصورةُ العمل خلفيّتُه العريضة (`backdrop_path`) لا ملصقُه**: الملصقُ طوليٌّ تملؤه الكتابة، والخلفيّةُ مشهدٌ
 * بلا عنوانٍ يتمدّد على الشاشة. **والعملُ بلا خلفيّةٍ في TMDB يغيب من الشبكة** بدل مربّعٍ فارغ.
 */
export async function getChatBgState(withChoices = false): Promise<ChatBgPayload> {
  const { getProfile, getProfileFavorites } = await import("@/lib/data");
  const p = await getProfile();
  const plus = hasPerks(p);
  const bg = sanitizeUiState(p?.ui_state).chatBg;
  let choices: ChatBgChoice[] | null = null;
  if (withChoices && p) {
    /* 🆕 D-1384 — الشبكةُ ملصقاتُ المفضّلات كما هي (`profile_favorites`) — بلا نداءٍ لـTMDB لكلِّ عمل */
    const favs = (await getProfileFavorites(p.id)).slice(0, CHAT_BG_CHOICES_MAX);
    choices = favs
      .filter((f) => !!f.poster_path)
      .map((f) => ({ type: f.media_type, id: f.tmdb_id, path: f.poster_path as string, title: f.title ?? "" }));
  }
  return { bg, shown: effectiveChatBg(bg, plus), plus, choices };
}

/**
 * 🆕 D-1384 — **ملصقاتُ عملٍ واحد للمنتقي**: كلُّ ما في TMDB (`titleImages` — مرتّبةً بلغة القارئ ثمّ الإنجليزيّة ثمّ بلا
 * نصّ)، **مقسومةً نظيفاً بلا كتابة (`iso_639_1 = null`) ثمّ ما عليه العنوان** — النظيفُ خلف المحادثة لا يزاحم الكلام
 * باسمٍ كبير. و`mine` ملصقُه في مكتبته (`title_art`) إن اختاره: يُعرض أوّلاً لأنّه ما يعرفه به.
 * السقفُ ١٢ لكلِّ قسم — ورقةٌ لا معرض.
 */
export async function getChatBgPosters(type: "tv" | "movie", id: number): Promise<ChatBgPostersPayload> {
  await requireUser("chatbg", 40, 60_000);
  const media = type === "movie" ? "movie" : "tv";
  const tmdbId = intId(id);
  const [{ titleImages }, { getMyArtFor }, { getLocale }] = await Promise.all([
    import("@/lib/tmdb"),
    import("@/lib/data"),
    import("@/lib/locale"),
  ]);
  const locale = await getLocale();
  const [imgs, art] = await Promise.all([
    titleImages(media, tmdbId, locale === "en" ? "en" : "ar"),
    getMyArtFor(tmdbId, media).catch(() => null),
  ]);
  const ok = (path: string) => sanitizeChatBg({ k: "poster", type: media, id: tmdbId, path }).k === "poster";
  const clean: string[] = [];
  const titled: string[] = [];
  for (const im of imgs.posters) {
    if (!ok(im.file_path)) continue;
    if (!im.iso_639_1) {
      if (clean.length < 12) clean.push(im.file_path);
    } else if (titled.length < 12) titled.push(im.file_path);
  }
  const mine = art?.poster_path && ok(art.poster_path) ? art.poster_path : null;
  return { clean, titled, mine };
}

/** 🆕 D-1382 — **كاتبٌ واحد**: يمرّ من `updateUiState` (التطهيرُ وحارسُ البلس هناك) — الويبُ والتطبيقُ معاً */
export async function setChatBg(raw: ChatBg): Promise<{ ok: boolean; needsPlus?: true; bg: ChatBg }> {
  const bg = sanitizeChatBg(raw);
  const r = await updateUiState({ chatBg: bg });
  if (r.ok) revalidatePath("/messages");
  return { ok: r.ok, needsPlus: r.needsPlus, bg };
}

/** ردٌّ قصير على خيط مشاركة — القاعدة تشترط بقاء المتابعة المتبادلة */
export async function replyToShare(shareId: string, body: string) {
  shareId = uuid(shareId);
  const clean = String(body ?? "").trim();
  if (clean.length < 1 || clean.length > 500) {
    throw new Error("مدخل غير صالح / Invalid input");
  }
  const { supabase, user } = await requireUser("share", 30, 60_000);
  const { error } = await supabase.from("share_replies").insert({
    share_id: shareId,
    author_id: user.id,
    body: clean,
  });
  if (error) fail(error);
  notifyShareReply({ shareId, actorId: user.id, text: clean });
  await presenceOnSend(supabase);
  revalidatePath("/people");
}

/** تعليم كل الوارد مقروءاً — يُستدعى عند فتح تبويب الرسائل لا لكل صفّ */
export async function markSharesRead() {
  const { supabase, user } = await requireUser("share", 30, 60_000);
  const now = new Date().toISOString();
  const { error } = await supabase
    .from("title_shares")
    .update({ read_at: now })
    .eq("recipient_id", user.id)
    .is("read_at", null);
  // مشاركات القوائم جزءٌ من الوارد نفسه — تُقرأ معه (D-066)
  await supabase
    .from("list_shares")
    .update({ read_at: now })
    .eq("recipient_id", user.id)
    .is("read_at", null);
  if (error) fail(error);
  revalidatePath("/people");
}

/**
 * إخفاء خيطٍ من جهتي وحدها — لا حذف للصفّ.
 *
 * الطرف الآخر يبقى خيطه كما هو (shares.sql): حذف الصفّ كان سيمحو نصف
 * محادثةٍ لا أملكها وحدي. تحديثان يطابق أحدهما جهتي فقط.
 */
export async function hideShare(shareId: string) {
  shareId = uuid(shareId);
  const { supabase, user } = await requireUser("share", 30, 60_000);
  await supabase
    .from("title_shares")
    .update({ sender_hid: true })
    .match({ id: shareId, sender_id: user.id });
  await supabase
    .from("title_shares")
    .update({ recipient_hid: true })
    .match({ id: shareId, recipient_id: user.id });
  revalidatePath("/people");
}

/** تعليم كل الوارد من شخصٍ بعينه مقروءاً — عند فتح محادثته.
 *  🆕 D-765: صار بابُه دالّةَ `mark_conversation_read` (الهجرة ١٥٣) —
 *  الجداولُ صارت ثلاثةً بعد أن نالت الردودُ مقروئيّتها، وثالثُها كان
 *  سيحتاج سياسةَ update جديدةً على صفوف الغير؛ الدالّةُ definer تحصر
 *  التعديلَ في عمود القراءة ولطرف الخيط (نمط ١٢٩/١٣٨). وقبل الهجرة؟
 *  السقوطُ إلى تحديثَي المشاركات القديمَين — شارةُ الردود وحدَها تتأخّر */
export async function markConversationRead(personId: string) {
  personId = uuid(personId);
  const { supabase, user } = await requireUser("share", 30, 60_000);
  const { error } = await supabase.rpc("mark_conversation_read", { p_peer: personId });
  if (error) {
    const now = new Date().toISOString();
    await supabase
      .from("title_shares")
      .update({ read_at: now })
      .eq("recipient_id", user.id)
      .eq("sender_id", personId)
      .is("read_at", null);
    // وقوائم الشخص نفسه — الخيط واحد (D-066)
    await supabase
      .from("list_shares")
      .update({ read_at: now })
      .eq("recipient_id", user.id)
      .eq("sender_id", personId)
      .is("read_at", null);
    // 🆕 D-1380 — والرسائلُ النصّيّة (عمودُ القراءة ممنوحٌ لطرفها)
    await supabase
      .from("direct_messages")
      .update({ read_at: now })
      .eq("recipient_id", user.id)
      .eq("sender_id", personId)
      .is("read_at", null);
  }
  revalidatePath("/people");
}

/**
 * 🆕 D-768: نسبةُ الحساب الجديد إلى داعيه — يناديها ردهةُ OAuth بعد
 * تمام الدخول (جوار `absorbGuestContentPrefs` ونمطُه نفسُه: سقوطُها
 * لا يُسقط الدخول). الكوكي `loopz_ref` كتبه مسارُ `/join/<code>`،
 * والحرّاسُ كلُّهم في جسم `claim_referral` (الهجرة ١٥٤): حسابٌ عمرُه
 * ≤ ٤٨ ساعةً وبلا متابعاتٍ ولم يُنسب من قبلُ وليس داعيَ نفسِه —
 * فدخولُ عضوٍ قديمٍ بالكوكي نفسِه صفرٌ صامت. والكوكي يُمحى في الحالين:
 * نسبةٌ لا تنجح اليومَ لن تنجح غداً (الحرّاس زمنيّون).
 */
export async function claimReferralFromCookie() {
  const store = await cookies();
  const code = store.get("loopz_ref")?.value;
  if (!code) return;
  store.delete("loopz_ref");
  const { supabase } = await requireUser("ref", 5, 60_000);
  const { data } = await supabase.rpc("claim_referral", { ref_code: code });
  if (data === true) revalidatePath("/");
}

/**
 * 🆕 D-1307 (بلاغُ خالد، ٦ أكتوبر: «آخر ظهور قبل ٧ دقائق وهو قاعد يسولف معي») — **من أرسل للتوّ حاضرٌ الآن**:
 * الإرسالُ أصدقُ دليلِ حضورٍ عندنا ولم يكن يُحتسب. تُنادى بعد كتابةٍ ناجحة، وفشلُها صمت (النبضةُ ليست حَمْلَ الإرسال).
 * عميلُ التطبيق الأصليّ (`okhttp`/`CFNetwork`) يُحتسب تطبيقاً كما في `/api/v1/me` — وإلّا كُتب له صفُّ جهازٍ «متصفّح» كاذب.
 * الخنقُ في جسم `touch_presence` نفسِها (٦٠ث للظهور · ٣ دقائق لليوم · ٥ للجهاز)، فلا كتابةَ زائدة لمن يكتب سريعاً.
 */
async function presenceOnSend(supabase: Awaited<ReturnType<typeof requireUser>>["supabase"]) {
  try {
    const ua = (await headers()).get("user-agent");
    const native = /okhttp|cfnetwork/i.test(ua ?? "");
    await supabase.rpc("touch_presence", { p_platform: platformFromUA(ua), p_is_app: native || isLoopzApp(ua) });
  } catch {
    /* لا شيء */
  }
}

/**
 * 🆕 نبضةُ الحضور (D-765) — تُبقي `profiles.last_seen_at` صادقاً لعرض
 * «آخر ظهور» في ترويسة المحادثة. الخنقُ مزدوج: العميلُ يدقّ كلَّ أربع
 * دقائق والدالّةُ (الهجرة ١٥٣) لا تكتب إلا بعد ٦٠ ثانية من آخر كتابة —
 * فأسوأُ حالاتها كتابةُ صفٍّ في الدقيقة لكلِّ مستخدمٍ نشط.
 * ولا `revalidatePath`: لا شاشةَ عندي تتغيّر بنبضتي أنا (روح D-008).
 */
export async function touchPresence() {
  const { supabase } = await requireUser("presence", 5, 60_000);
  /* 🆕 D-921 (سؤالُ أحمد: «حسابات أندرويد ما ظهرت مرشّحين — وش السبب؟»):
     الجوابُ أن المنصّة كانت تُلتقط في `lang-ping` وحدَها، مرّةً في الجلسة —
     ومن يعود بجلسةٍ قائمةٍ لا يمرّ بها. **فالنبضةُ نفسُها تسمّي منصّتها**
     من ترويسة الطلب (لا من نصٍّ يرسله العميل — D-666)، و`touch_presence`
     (١٨١/١٨٢) تكتب ما كانت `touch_last_seen` تكتبه ثمّ صفَّ الجهاز
     مخنوقاً كلَّ خمس دقائق. */
  const ua = (await headers()).get("user-agent");
  // 🆕 D-922: من داخل الغلاف الهجين الوسمُ `LoopzApp/…` — فالنبضةُ نفسُها تشهد بالتثبيت
  await supabase.rpc("touch_presence", { p_platform: platformFromUA(ua), p_is_app: isLoopzApp(ua) });
  /* 🆕 المهمة ٣٧٠ (البند ٢) — الاحتسابُ يُفحص مع نبضة الحضور (يومُ النشاط كُتب للتوّ)، لا عند إضافة عملٍ وحدَها */
  await requalify();
}

/**
 * 🆕 D-770: طلبُ الانضمام إلى Loopz Partners — upsert في جسم
 * `apply_partner` (الهجرة ١٥٥): طلبٌ قائمٌ يُستبدل ما لم يوافَق عليه،
 * ومرفوضٌ يعود `pending` بتاريخٍ جديد. القصُّ هنا شكليٌّ (حدودُ الأطوال
 * قيودُ `check` في الجدول — D-011: الحكمُ حيث الباب)، والرابطُ يُشترط
 * `https` قبل الإرسال فلا يصل الإداريَّ رابطٌ لا يُفتح.
 */
export async function applyPartner(input: {
  channelUrl: string;
  contentType: string;
  platforms: string;
  followersRange: string;
  country: string;
  contentLanguage: string;
  reason: string;
}) {
  const { supabase } = await requireUser("partner", 5, 60_000);
  const channel = String(input.channelUrl ?? "").trim().slice(0, 300);
  if (!/^https:\/\/.+\..+/.test(channel)) {
    throw new Error("رابط القناة يجب أن يبدأ بـ https:// / Channel URL must start with https://");
  }
  const { error } = await supabase.rpc("apply_partner", {
    p_channel: channel,
    p_content: String(input.contentType ?? "").trim().slice(0, 120),
    p_platforms: String(input.platforms ?? "").trim().slice(0, 200),
    p_followers: String(input.followersRange ?? "").trim().slice(0, 40),
    p_country: String(input.country ?? "").trim().slice(0, 60),
    p_language: String(input.contentLanguage ?? "").trim().slice(0, 60),
    p_reason: String(input.reason ?? "").trim().slice(0, 600),
  });
  if (error) {
    /* 🆕 **شرطا التقديم في جسم الدالّة** (D-855، حكمُ أحمد: «ضروري
       يكون رابط حساب X بلوبز وكذلك مشترك بلس») — **والحارسُ الحقيقيُّ
       هناك** (D-011)، وهنا ترجمةُ رفضِه وحدَها: من تجاوز الواجهةَ
       ووصل البابَ يقرأ سببَ الردّ لا «حاول مجدداً». */
    if ((error.message ?? "").includes("partner_requirements_not_met")) {
      throw new Error(
        "شرط التقديم: حساب X موثّق في لوبز / Requirement: a verified X account on Loopz",
      );
    }
    throw new Error("تعذّر إرسال الطلب — حاول مجدداً / Could not submit, try again");
  }
  revalidatePath("/profile/settings/invites");
}

/** 🆕 D-770: سحبُ طلبٍ قيد المراجعة — الحذفُ في جسم الدالّة محصورٌ
 *  بصفّي و`pending` وحدَها، فالموافَق عليه لا يُسحب من هنا */
export async function cancelPartnerApplication() {
  const { supabase } = await requireUser("partner", 5, 60_000);
  await supabase.rpc("cancel_partner_application");
  revalidatePath("/profile/settings/invites");
}

/**
 * 🆕 **حفظُ بيانات تحويل الشريك** (D-858، حكمُ أحمد: «وين يسجّل بياناته
 * البنكيّة وجواله») — **آيبانٌ سعوديٌّ حصراً** (قرارُه: الشركاءُ
 * سعوديّون اليوم) **والجوالُ يُجمع الآن وتوثيقُ الرمز مع فتح
 * المدفوعات.** القصُّ هنا شكليٌّ — **قيودُ `check` في الجدول هي
 * الحَكَم** (D-011)، وRLS تحصر الكتابةَ بشريكٍ قائمٍ على صفّه.
 * ⚠️ **والهويّةُ ليست هنا**: ملفُّها يصعد من العميل إلى المخزن مباشرةً
 * (نمطُ `Composer`) — **فِعلا نصٍّ وملفٍّ لا يُخلطان في بابٍ واحد.**
 */
export async function savePartnerDetails(input: {
  iban: string;
  bankName: string;
  accountName: string;
  phone: string;
}) {
  const { supabase, user } = await requireUser("partner", 5, 60_000);
  const iban = String(input.iban ?? "").replace(/\s+/g, "").toUpperCase();
  if (!/^SA\d{22}$/.test(iban)) {
    throw new Error("الآيبان السعودي: SA ثم ٢٢ رقماً / Saudi IBAN: SA followed by 22 digits");
  }
  const bank = String(input.bankName ?? "").trim().slice(0, 60);
  const holder = String(input.accountName ?? "").trim().slice(0, 80);
  if (!bank || !holder) {
    throw new Error("اسمُ البنك واسمُ صاحب الحساب مطلوبان / Bank and account holder names are required");
  }
  /* `05xxxxxxxx` تُطبَّع إلى الصيغة الدوليّة — **صيغةٌ واحدةٌ في القاعدة**
     فقارئُ الغد (OTP/التحويل) لا يفكّ صيغتين */
  let phone = String(input.phone ?? "").replace(/[\s()-]/g, "");
  if (/^05\d{8}$/.test(phone)) phone = `+966${phone.slice(1)}`;
  if (/^9665\d{8}$/.test(phone)) phone = `+${phone}`;
  if (!/^\+9665\d{8}$/.test(phone)) {
    throw new Error("رقم جوال سعودي: 05xxxxxxxx أو +9665xxxxxxxx / Saudi mobile: 05xxxxxxxx or +9665xxxxxxxx");
  }
  const { error } = await supabase.from("partner_details").upsert({
    user_id: user.id,
    iban,
    bank_name: bank,
    account_name: holder,
    phone,
    updated_at: new Date().toISOString(),
  });
  if (error) throw new Error("تعذّر الحفظ — حاول مجدداً / Could not save, try again");
  revalidatePath("/profile/settings/invites");
}

/**
 * 🆕 D-770: قرارُ الإدارة في طلب شريك — الحارسُ الحقيقيُّ `am_admin()`
 * في جسم `admin_decide_partner` يرمي `forbidden` لغير الإداريّ (D-011)،
 * والموافقةُ تولّد كودَ `/p/<CODE>` مفحوصاً ضدّ جدولَي الأكواد معاً.
 */
export async function adminDecidePartner(userId: string, approve: boolean) {
  userId = uuid(userId);
  const { supabase } = await requireUser("admin", 30, 60_000);
  const { error } = await supabase.rpc("admin_decide_partner", {
    p_user: userId,
    p_approve: approve === true,
  });
  if (error) throw new Error(error.message.slice(0, 120));
  revalidatePath("/admin/partners");
}

/** إخفاء محادثةٍ كاملة من جهتي — كل مشاركاتها، والطرف الآخر يحتفظ بنسخته */
export async function hideConversation(personId: string) {
  personId = uuid(personId);
  const { supabase, user } = await requireUser("share", 30, 60_000);
  await supabase
    .from("title_shares")
    .update({ sender_hid: true })
    .match({ sender_id: user.id, recipient_id: personId });
  await supabase
    .from("title_shares")
    .update({ recipient_hid: true })
    .match({ recipient_id: user.id, sender_id: personId });
  // ومشاركات القوائم في الخيط نفسه — تُخفى معه من جهتي وحدها (D-066)
  await supabase
    .from("list_shares")
    .update({ sender_hid: true })
    .match({ sender_id: user.id, recipient_id: personId });
  await supabase
    .from("list_shares")
    .update({ recipient_hid: true })
    .match({ recipient_id: user.id, sender_id: personId });
  // 🆕 D-1380 — والرسائلُ النصّيّة من جهتي وحدها
  await supabase
    .from("direct_messages")
    .update({ sender_hid: true })
    .match({ sender_id: user.id, recipient_id: personId });
  await supabase
    .from("direct_messages")
    .update({ recipient_hid: true })
    .match({ recipient_id: user.id, sender_id: personId });
  revalidatePath("/people");
}

/**
 * البطاقة الحمراء: إيقاف عملٍ اكتفيتَ منه.
 *
 * لا يُحذف ولا يُعلَّم مشاهداً — يبقى في المكتبة بشريطٍ أحمر ويختفي من
 * صفوف الرئيسية. علامةٌ على صفّ المتابعة نفسه لا جدول جديد.
 */
export async function setDropped(tmdbId: number, mediaType: MediaType, dropped: boolean) {
  tmdbId = intId(tmdbId);
  mediaType = asMediaType(mediaType);
  const { supabase, user } = await requireUser();
  const { error } = await supabase
    .from("follows")
    /* D-1280 — البطاقةُ الحمراء ورفعُها يمسحان «بدأ/موقوف مؤقّتاً»: من رفعها قال «أعود إليه»، وعملٌ يعود
       وهو مخفيٌّ من «تابِع المشاهدة» بإيقافٍ قديم يُقرأ عطلاً */
    .update({ dropped: !!dropped, watch_state: null })
    .match({ user_id: user.id, tmdb_id: tmdbId, media_type: mediaType });
  if (error) fail(error);
  revalidatePath("/");
  revalidatePath("/library");
  // 🆕 D-916: صفحةُ العمل تحمل `me.dropped` — والوسمُ في `/api/v1` يطابق هذا السطر
  revalidatePath(`/${mediaType === "tv" ? "show" : "movie"}/${tmdbId}`);
}

/**
 * 🆕 T822 — **«انسَ موضع التوقف»** من قائمة الضغط المطوّل (خالد ٧ ديسمبر، بالصورة المعتمدة): يمسح أين وقف العضوُ في فيلمٍ أو في
 * حلقةٍ بعينها (هجرة ٣٠٧: صاحبُ الصفّ يحذفه بجلسته — `watch_positions_delete_own`). لا يسجّل مشاهدةً ولا يغيّر المكتبة؛ وموضعٌ
 * جديدٌ يصل من سيرفره يُحفظ كأيِّ موضع. صفٌّ غائبٌ ليس خطأً: «انسَ» مرّتين نتيجتُها واحدة.
 */
export async function forgetWatchPosition(mediaType: MediaType, tmdbId: number, season: number | null = null, episode: number | null = null) {
  tmdbId = intId(tmdbId);
  if (mediaType !== "movie" && mediaType !== "tv") throw new Error("مدخل غير صالح");
  const { supabase, user } = await requireUser();
  let q = supabase.from("watch_positions").delete().eq("user_id", user.id).eq("tmdb_id", tmdbId).eq("media_type", mediaType === "movie" ? "movie" : "episode");
  if (mediaType === "tv") {
    /* الموضعُ لحلقةٍ بعينها: بلا موسمٍ ورقمٍ صالحَين لا يُمسح شيء (لا «امسح كلَّ مواضع المسلسل» من مدخلٍ ناقص) */
    if (season == null || episode == null) throw new Error("مدخل غير صالح");
    q = q.eq("season", intIn(season, 0, 10_000)).eq("episode", intIn(episode, 1, 100_000));
  }
  const { error } = await q;
  if (error) fail(error);
  revalidatePath("/");
  revalidatePath(`/${mediaType === "tv" ? "show" : "movie"}/${tmdbId}`);
}

/**
 * 🆕 D-1280 — «ابدأ» · «إيقاف مؤقّت» · «كمّل» من قائمة الضغط المطوّل (هجرة ١٩٤).
 *
 * `started` يُدخل مسلسلاً لم تُشاهَد منه حلقةٌ إلى «تابِع المشاهدة»؛ `paused` يُخرج ما يُتابَع منه؛
 * `null` يردّ الحكمَ إلى الوقائع («كمّل»). **للمسلسلات وحدَها** — قرارُ أحمد: الفيلمُ بلا حلقات فلا
 * بدءَ له ولا إيقاف. والصفُّ يجب أن يكون في المكتبة: لا يُنشأ هنا (القائمةُ لا تظهر إلّا على ما فيها).
 */
export async function setWatchState(showTmdbId: number, state: "started" | "paused" | null) {
  showTmdbId = intId(showTmdbId);
  if (state !== "started" && state !== "paused" && state !== null) throw new Error("مدخل غير صالح");
  const { supabase, user } = await requireUser();
  /* D-1281 — **«إيقاف مؤقّت» بلا حلقةٍ تراجعٌ عن «ابدأ»**: يُكتب فراغاً لا `paused`. القراءةُ تنقّيه كذلك
     (`watchStateOf`)، لكنّ صفّاً يحمل `paused` بلا حلقةٍ يصير موقوفاً فعلاً عند أوّل حلقةٍ تُعلَّم من غير
     القادح (استيراد) — فلا يُكتب أصلاً. فشلُ العدِّ لا يمنع الكتابة: التنقيةُ تحرس القراءة. */
  if (state === "paused") {
    const { count } = await supabase
      .from("watched_episodes")
      .select("id", { count: "exact", head: true })
      .match({ user_id: user.id, show_tmdb_id: showTmdbId });
    if (count === 0) state = null;
  }
  const { error } = await supabase
    .from("follows")
    .update({ watch_state: state })
    .match({ user_id: user.id, tmdb_id: showTmdbId, media_type: "tv" });
  if (error) fail(error);
  revalidatePath("/");
  revalidatePath("/library");
}

/**
 * «أوقف المتابعة» من قائمة «المزيد» في صفحة العمل — نفس فعل البطاقة الحمراء.
 *
 * الإيقاف علامةٌ على صفّ المتابعة، فإن لم يكن العمل في المكتبة أُضيف أوّلاً
 * ثم أُوقف (`upsert` بعلامة الإيقاف) كي تُوقفه من صفحته مباشرةً بلا خطوة
 * إضافة. والاستئناف يرفع العلامة ويُبقيه في المكتبة.
 */
/**
 * «غير مهتم» — العمل لا يعود يظهر في «مقترح لك» (dismissed_titles.sql).
 *
 * upsert لا insert: الضغط مرّتين (أو من جهازين) لا يرفع خطأ تكرار.
 * والتراجع حذفٌ بسيط — صفوفك تحرسها سياسة `own dismissed`.
 */
export async function dismissTitle(input: { tmdbId: number; mediaType: MediaType }) {
  const tmdbId = intId(input.tmdbId);
  const mediaType = asMediaType(input.mediaType);
  const { supabase, user } = await requireUser("dismiss", 30, 60_000);
  const { error } = await supabase
    .from("dismissed_titles")
    .upsert(
      { user_id: user.id, tmdb_id: tmdbId, media_type: mediaType },
      { onConflict: "user_id,tmdb_id,media_type" },
    );
  if (error) fail(error);
  revalidatePath("/news");
}

export async function undoDismissTitle(input: { tmdbId: number; mediaType: MediaType }) {
  const tmdbId = intId(input.tmdbId);
  const mediaType = asMediaType(input.mediaType);
  const { supabase, user } = await requireUser("dismiss", 30, 60_000);
  const { error } = await supabase
    .from("dismissed_titles")
    .delete()
    .match({ user_id: user.id, tmdb_id: tmdbId, media_type: mediaType });
  if (error) fail(error);
  revalidatePath("/news");
}

/**
 * 🆕 **الدفعةُ التالية من المقاطع** (D-772، بلاغُ أحمد: «الفيديوهات
 * قليلة، ما بغا توقف») — **العلفُ يطلبها وحدَه عند بلوغ آخره.**
 *
 * 🔑 **ولا مصدرَ ثانٍ ولا جدولَ جديد**: **الدالّةُ نفسُها التي رسمت
 * الدفعةَ الأولى بنافذةٍ أبعد** — **ودفعةٌ من مصدرٍ ثانٍ كانت ستُخرج
 * أعمالاً تناقض التبويبَ الذي تُلحق به** (D-731: وراثةُ المصدر وراثةُ
 * قواعده).
 * ⚠️ **ومفتوحةٌ للزائر كالصفحة نفسِها** (D-627) — **والحدُّ بعنوانه**
 * كحدِّ البحث حرفاً (`/api/search`)، **فلا يتقاسم الزوّارُ سلّةً واحدة.**
 * ⚠️ **وسقفُ الصفحات ستٌّ**: **ما بعدها بِركةُ الاقتراحات نفسُها تنفد**
 * — **ونداءٌ يعود فارغاً أبداً حلقةٌ لا علف** (D-217).
 * ⚠️ **ولا `revalidatePath`**: **قراءةٌ خالصةٌ لا تغيّر شاشةً على الخادم**
 * — **وفعلٌ خادميٌّ يُبطل التخبئة يعيد رسمَ الصفحة كلِّها** (D-747).
 */
export async function moreTrailerClips(input: {
  tab?: string;
  scope?: string;
  page: number;
  perTitle?: number;
  limit?: number;
  /** 🆕 D-1311: فلترُ الصفحة كما يحمله الرابط — يُقرأ هنا بالحارس نفسِه ولا يُصدَّق */
  filter?: { g?: string; rel?: string; lang?: string };
}): Promise<TrailerItem[]> {
  const page = intIn(input.page, 1, 6);
  const head = await headers();
  const ip = head.get("x-forwarded-for")?.split(",")[0]?.trim() || "anon";
  if (!allow(`trailers:${ip}`, 20, 60_000)) return [];
  const { locale } = await getT();
  const tab = asTrailerTab(input.tab);
  const scope = asTrailerScope(input.scope);
  const limit = intIn(input.limit ?? 40, 1, 60);
  const perTitle = intIn(input.perTitle ?? 1, 1, 8);
  const filter = parseTrailerFilter({
    g: typeof input.filter?.g === "string" ? input.filter.g.slice(0, 200) : null,
    rel: typeof input.filter?.rel === "string" ? input.filter.rel : null,
    lang: typeof input.filter?.lang === "string" ? input.filter.lang.slice(0, 60) : null,
  });
  return getTrailerTabFeed(tab, limit, locale, { page, perTitle, scope, filter }).catch(() => []);
}

export async function stopWatching(input: {
  tmdbId: number;
  mediaType: MediaType;
  stop: boolean;
  title?: string | null;
  posterPath?: string | null;
}) {
  const tmdbId = intId(input.tmdbId);
  const mediaType = asMediaType(input.mediaType);
  const { supabase, user } = await requireUser();

  if (input.stop) {
    const { error } = await supabase.from("follows").upsert(
      {
        user_id: user.id,
        tmdb_id: tmdbId,
        media_type: mediaType,
        title: String(input.title ?? "").slice(0, 300),
        poster_path: safeImagePath(input.posterPath ?? null),
        dropped: true,
      },
      { onConflict: "user_id,tmdb_id,media_type" },
    );
    if (error) fail(error);
  } else {
    const { error } = await supabase
      .from("follows")
      .update({ dropped: false })
      .match({ user_id: user.id, tmdb_id: tmdbId, media_type: mediaType });
    if (error) fail(error);
  }
  revalidatePath("/");
  revalidatePath("/library");
  revalidatePath(`/${mediaType === "tv" ? "show" : "movie"}/${tmdbId}`);
}

/**
 * 🔁 إعادة المشاهدة: دورةٌ جديدة تُختم بلحظة بدئها.
 *
 * لا صفَّ يُحذف — اليوميات مقدّسة. التقدّم فقط يُحسب من هذه اللحظة
 * فصاعداً، فيرجع المسلسل إلى «أكمل المشاهدة» من الصفر بشارة ×٢.
 */
export async function startRewatch(tmdbId: number) {
  tmdbId = intId(tmdbId);
  const { supabase, user } = await requireUser();
  const { data: cur, error: readErr } = await supabase
    .from("follows")
    .select("rewatch_count")
    .match({ user_id: user.id, tmdb_id: tmdbId, media_type: "tv" })
    .maybeSingle();
  if (readErr) fail(readErr);
  const { error } = await supabase
    .from("follows")
    .update({
      rewatch_count: ((cur as { rewatch_count?: number | null } | null)?.rewatch_count ?? 0) + 1,
      rewatch_started_at: new Date().toISOString(),
      dropped: false,
    })
    .match({ user_id: user.id, tmdb_id: tmdbId, media_type: "tv" });
  if (error) fail(error);
  revalidatePath("/");
  revalidatePath("/library");
  revalidatePath(`/show/${tmdbId}`);
}

/**
 * «+١»: تأشير الحلقة التالية غير المشاهَدة من ضغطةٍ مطوّلة في المكتبة.
 *
 * تجلب مواسم العمل من TMDB وقائمة ما شوهد من قاعدتنا، وتؤشّر أول حلقةٍ
 * معروضة لم تُشاهد بعد — بلا فتح صفحة المسلسل. ترجع رقمها للواجهة،
 * أو null إن لم يبقَ شيء.
 */
export async function markNextEpisode(
  tmdbId: number,
): Promise<{ season: number; episode: number } | null> {
  tmdbId = intId(tmdbId);
  const { supabase, user } = await requireUser("next", 20, 60_000);
  const { getTv } = await import("@/lib/tmdb");
  const { airedPerSeason, firstEpisodeOf } = await import("@/core/progress");

  const tv = await getTv(tmdbId);
  const per = airedPerSeason(tv);
  /* 🔴 🆕 بقيّةُ D-603 (انكشفت يومَ الهجرة ١٣٣): العدُّ من ١ كان
     سيكتب في العمل المطلق شبحَ «S2 E1» من أوّل «+١» — النافذةُ
     الحقيقيّةُ من `firstEpisodeOf` كسائر قرّائها */
  const firstOf = firstEpisodeOf(tv);

  const { data: watched, error: readErr } = await supabase
    .from("watched_episodes")
    .select("season_number, episode_number")
    .eq("user_id", user.id)
    .eq("show_tmdb_id", tmdbId)
    .limit(5000);
  if (readErr) fail(readErr);

  const seen = new Set((watched ?? []).map((w) => `${w.season_number}-${w.episode_number}`));

  for (const [season, count] of per) {
    const first = firstOf.get(season) ?? 1;
    for (let i = 0; i < count; i++) {
      const ep = first + i;
      if (seen.has(`${season}-${ep}`)) continue;
      const { error } = await supabase.from("watched_episodes").upsert(
        {
          user_id: user.id,
          show_tmdb_id: tmdbId,
          season_number: season,
          episode_number: ep,
          runtime: tv.episode_run_time?.[0] ?? null,
          watched_at: new Date().toISOString(),
        },
        { onConflict: "user_id,show_tmdb_id,season_number,episode_number" },
      );
      if (error) fail(error);
      revalidatePath("/");
      revalidatePath("/library");
      revalidatePath(`/show/${tmdbId}`);
      return { season, episode: ep };
    }
  }
  return null;
}

// ============================================================
//  الخصوصية: بياناتك ملكك — تصديرها وحذفها
// ============================================================

/**
 * تصدير كل بيانات الحساب ملفَّ JSON واحداً.
 *
 * كل جدولٍ يخصّ المستخدم يُقرأ بصفوفه (تحت سياسات RLS نفسها) ويُعاد
 * نصاً — الواجهة تنزّله ملفاً. لا يمرّ شيء بخادمٍ ثالث.
 */
export async function exportMyData(): Promise<string> {
  const { supabase, user } = await requireUser("export", 3, 60_000);

  const [profile, follows, eps, movies, ratings, myLists, progress, reactions, likes, uFollows, newsLikes] =
    await Promise.all([
      supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
      supabase.from("follows").select("*").eq("user_id", user.id),
      supabase.from("watched_episodes").select("*").eq("user_id", user.id).limit(50_000),
      supabase.from("watched_movies").select("*").eq("user_id", user.id),
      supabase.from("ratings").select("*").eq("user_id", user.id),
      supabase.from("user_lists").select("*").eq("user_id", user.id),
      supabase.from("movie_progress").select("*").eq("user_id", user.id),
      supabase.from("post_reactions").select("*").eq("user_id", user.id),
      supabase.from("review_likes").select("*").eq("liker_id", user.id),
      supabase.from("user_follows").select("*").or(`follower_id.eq.${user.id},following_id.eq.${user.id}`),
      /* 🆕 T686 — قلوبُ الأخبار صارت في جدولها (الهجرة ٢٩١) */
      supabase.from("news_likes").select("*").eq("user_id", user.id),
    ]);

  /* 🆕 T507 — سجلُّ الاستيراد (هجرة ٢٥٧) بياناتُه أيضاً؛ وقبل الهجرة خطأٌ يصير قائمةً فارغة لا يُسقط التصدير */
  const importRuns = await supabase.from("import_runs").select("*").eq("user_id", user.id);
  /* 🆕 T821 — مواضعُ المشاهدة (هجرة ٣٠٧) بياناتُه أيضاً */
  const positions = await supabase.from("watch_positions").select("*").eq("user_id", user.id);

  const listIds = (myLists.data ?? []).map((l: { id: string }) => l.id);
  const items = listIds.length
    ? await supabase.from("user_list_items").select("*").in("list_id", listIds)
    : { data: [] };

  return JSON.stringify(
    {
      exported_at: new Date().toISOString(),
      user_id: user.id,
      email: user.email ?? null,
      profile: profile.data ?? null,
      follows: follows.data ?? [],
      watched_episodes: eps.data ?? [],
      watched_movies: movies.data ?? [],
      ratings: ratings.data ?? [],
      lists: myLists.data ?? [],
      list_items: items.data ?? [],
      movie_progress: progress.data ?? [],
      reactions: reactions.data ?? [],
      news_likes: newsLikes.data ?? [],
      review_likes_given: likes.data ?? [],
      user_follows: uFollows.data ?? [],
      import_runs: importRuns.data ?? [],
      watch_positions: positions.data ?? [],
    },
    null,
    2,
  );
}

/** مخازنُ الملفّات التي يملك العضوُ فيها مجلّداً باسم معرّفه (`<uid>/…`) */
/* 🆕 D-1387 — و`dm-media`: صورُ الرسائل الخاصّة (الهجرة ٢٠٢، سياسةُ الحذف لمجلّد صاحبه) */
const OWN_BUCKETS = ["avatars", "partner-ids", "dm-media"] as const;

/**
 * كلُّ ملفّات العضو في مخزنٍ واحد — مجلّدُه وما تحته.
 *
 * `list` تعيد مستوىً واحداً، والمجلّدُ فيها صفٌّ بلا `id`؛ والإنتاجُ فيه
 * عمقان اليوم (`<uid>/x` و`<uid>/y/x`)، فالنزولُ محدودٌ بأربعة لا مفتوح.
 */
async function ownStoragePaths(
  supabase: Awaited<ReturnType<typeof createClient>>,
  bucket: string,
  uid: string,
): Promise<string[]> {
  const files: string[] = [];
  const walk = async (prefix: string, depth: number): Promise<void> => {
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await supabase.storage
        .from(bucket)
        .list(prefix, { limit: 1000, offset });
      if (error) throw error;
      for (const entry of data ?? []) {
        const path = `${prefix}/${entry.name}`;
        if (entry.id) files.push(path);
        else if (depth < 4) await walk(path, depth + 1);
      }
      if ((data?.length ?? 0) < 1000) return;
    }
  };
  await walk(uid, 1);
  return files;
}

/**
 * حذف الحساب (D-1340) — **الملفّاتُ عبر Storage API ثمّ صفُّ الحساب.**
 *
 * 🔴 **العطلُ الذي وُلد منه** (١٠ أكتوبر ٢٠٢٦، من سجلّ القاعدة): الدالّةُ
 * `delete_my_account` كانت تحذف الصورَ بـ`delete from storage.objects`،
 * وSupabase أضافت تريغر `protect_objects_delete` يرفض ذلك بـ42501 —
 * فارتدّت المعاملةُ كلُّها **ولم يُحذف حسابٌ واحد**، والعضوُ يرى
 * «Minified React error #441» (Next تُخفي رسالةَ خطأ فعل الخادم).
 *
 * ✅ **فانقسم العملُ على صاحبَيه**: الملفّاتُ من هنا بجلسة العضو (سياستا
 * `avatars` و`partner-ids` تسمحان له بمجلّده وحدَه)، والدالّةُ (الهجرة ١٩٦)
 * تحذف صفَّ `auth.users` فيجرّ الباقي. **والتحايلُ على التريغر مرفوض**:
 * يمحو الصفَّ ويُبقي الملفَّ نفسَه في المخزن يتيماً.
 *
 * ⚠️ **ولم يعد معاملةً واحدة**: إن حُذفت الملفّاتُ ثمّ فشل الحساب بقي حسابٌ
 * بلا صورة — وعكسُه (حسابٌ محذوفٌ وصورُه عامّةٌ باقية) أسوأ، فهذا الترتيب.
 *
 * **ويُعيد ولا يرمي** (نمطُ `syncXIdentity`): رسالةٌ لا تصل القارئ ليست
 * رسالة. والسببُ الحقيقيُّ في سجلّ الخادم لا على شاشة العضو.
 *
 * 🆕 D-1350 — **ومن دخل بأبل يُلغى إذنُه عندها** قبل حذف الصفّ (`lib/apple.ts`).
 */
export async function deleteMyAccount(): Promise<{ error?: "busy" | "failed" }> {
  let session: Awaited<ReturnType<typeof requireUser>>;
  try {
    session = await requireUser("delete", 3, 60_000);
  } catch (e) {
    console.error("[action] deleteMyAccount: gate", e);
    return { error: "busy" };
  }
  const { supabase, user } = session;

  try {
    for (const bucket of OWN_BUCKETS) {
      const paths = await ownStoragePaths(supabase, bucket, user.id);
      for (let i = 0; i < paths.length; i += 100) {
        const { error } = await supabase.storage.from(bucket).remove(paths.slice(i, i + 100));
        if (error) throw error;
      }
      /* `remove` تسكت عمّا منعته السياسة — فالإثباتُ قراءةٌ ثانية لا ثقة */
      const left = await ownStoragePaths(supabase, bucket, user.id);
      if (left.length) throw new Error(`${bucket}: ${left.length} file(s) survived removal`);
    }

    /* 🆕 D-1350 — **إذنُ «الدخول بأبل» يُلغى عندها قبل أن يذهب الحساب** (شرطُ أبل): بعد الحذف يذهب الرمزُ المحفوظُ
       مع صفِّه فلا يبقى ما يُلغى به. لا يرمي ولا يُنتظر عليه — أبل لا تحبس حذفَ حساب؛ والنتيجةُ في السجلّ. */
    const { revokeAppleFor } = await import("@/lib/apple");
    const apple = await revokeAppleFor(user.id);
    if (apple !== "none") console.warn(`[action] deleteMyAccount: apple ${apple}`);

    const { error } = await supabase.rpc("delete_my_account");
    if (error) throw error;
  } catch (e) {
    console.error("[action] deleteMyAccount", e);
    return { error: "failed" };
  }

  await supabase.auth.signOut();
  return {};
}

// ============================================================
//  الاستيراد من الخدمات الأخرى (TV Time · Trakt)
// ============================================================

/**
 * مطابقة دفعةٍ من الأعمال بمعرّفات TMDB.
 *
 * لماذا على الخادم: مفتاح TMDB لا يغادره (قاعدةٌ ثابتة في المشروع)،
 * والمتصفّح يرسل الأسماء والمعرّفات الخارجية وحدها — ملفُّ التصدير نفسه
 * لا يُرفع إلى أي خادم، يُقرأ في جهاز صاحبه ويبقى فيه.
 *
 * الدفعة أربعون طلباً بحدٍّ أقصى، وتُنفَّذ عشرةً عشرة: مكتبةٌ فيها أربعمئة
 * مسلسل تعني أربعمئة طلبٍ خارجي، ولو انطلقت كلها معاً لخنقت حصّة TMDB
 * وعادت بأخطاء ٤٢٩ بدل نتائج.
 */
export async function resolveImportItems(
  requests: ResolveRequest[],
): Promise<ResolveResult[]> {
  return (await resolveImportItemsFull(requests)).results;
}

/**
 * 🆕 T869 — المطابقةُ ومعها **مرشّحو ما لم يُحسم** (`cands`، بترتيب الطلب): طلبُ «قائمتي» (`ev.strict`) لا يختار الأشهرَ بين أعمالٍ
 * باسمٍ واحد — يعود بلا عمل ومعه مرشّحوه ليختار العضو. الردُّ القديم (`results`) كما هو لكلِّ قارئ.
 */
export async function resolveImportItemsFull(
  requests: ResolveRequest[],
): Promise<{ results: ResolveResult[]; cands: (MatchCand[] | null)[] }> {
  const { supabase, user } = await requireUser("import-resolve", 90, 60_000);
  const list = (requests ?? []).slice(0, 40);
  const candsOut: (MatchCand[] | null)[] = list.map(() => null);
  const { findByExternalId, getMovie, getTv, searchByNameBoth, searchNameCandidates, titleOf, tvByEpisode, exactNameCandidates, castNamesEn, netflixEpisodeMap } = await import("@/lib/tmdb");
  const { decideWork, withoutTail, EV_MAX_CANDS } = await import("@/core/evidenceMatch");
  const yearOfRow = (r: { release_date?: string; first_air_date?: string }) => {
    const y = Number(((r.release_date || r.first_air_date) ?? "").slice(0, 4));
    return y > 1870 ? y : null;
  };
  const candOf = (r: { id: number; poster_path: string | null; release_date?: string; first_air_date?: string }, media: "tv" | "movie"): MatchCand => ({
    tmdbId: r.id,
    mediaType: media,
    title: titleOf(r as never),
    posterPath: safeImagePath(r.poster_path),
    year: yearOfRow(r),
  });

  /* 🆕 T869 — **الحكمُ بالأدلّة** (`core/evidenceMatch.ts`، خالد «اعتمد»): الاسمُ كما هو ثمّ بلا ما بين القوسين في آخره («The Office (U.S.)»).
     ممثّلو المرشّحين يُطلبون حين تعطي المنصّةُ ممثّلين وفي الاسم أكثرُ من عمل — أو عملٌ واحدٌ بسنةٍ غير سنتها (الحارسُ على المرشّح الوحيد).
     لا مطابقَ بالاسم تماماً ⇐ الاحتياطُ القويّ (`rescue`) وحدَه، لا «الأقربُ اسماً». تعذُّرُ TMDB ⇐ `null` بلا مرشّحين (يُعاد لاحقاً). */
  const strictResolve = async (i: number, rawName: string, media: "tv" | "movie", year: number | undefined, ev: NonNullable<Extract<ResolveRequest, { kind: "name-tv" }>["ev"]>): Promise<ResolveResult> => {
    const cast = (Array.isArray(ev.cast) ? ev.cast : []).map((x) => String(x ?? "").slice(0, 80)).filter(Boolean).slice(0, 10);
    const lang = typeof ev.lang === "string" ? ev.lang.slice(0, 5) : undefined;
    const names = [rawName, withoutTail(rawName)].filter((x): x is string => !!x);
    let shown: MatchCand[] | null = null;
    for (const name of names) {
      const { exact, any } = await exactNameCandidates(name, media, year);
      if (!exact.length) {
        if (!shown && any.length) shown = any.slice(0, 5).map((r) => candOf(r, media));
        continue;
      }
      /* أكثرُ من ستّة أعمالٍ بالاسم نفسِه («Home» · «Mother»): لا يُحكم إلّا بمرشّحٍ وحيدٍ بسنة المنصّة نفسِها (سنةٌ صارمة) — ثمّ حارسُ
         الممثّلين عليه. وغيرُ ذلك يُعرض: الخطواتُ على ستّةٍ مقطوعين قد تستبعد العملَ الصحيح ثمّ تختار غيرَه (المراجعةُ المستقلّة) */
      const crowded = exact.length > EV_MAX_CANDS;
      const sameYear = crowded && year && !ev.yearSoft ? exact.filter((r) => yearOfRow(r) === year) : [];
      if (crowded && sameYear.length !== 1) {
        candsOut[i] = exact.slice(0, EV_MAX_CANDS).map((r) => candOf(r, media));
        return null;
      }
      const pool = crowded ? sameYear : exact.slice(0, EV_MAX_CANDS);
      const cands = pool.map((r) => ({ id: r.id, year: yearOfRow(r), lang: r.original_language ?? null }));
      const needCast = cast.length > 0 && (pool.length > 1 || (!!year && cands[0].year !== year));
      const castOf = needCast ? new Map<number, string[]>() : null;
      if (castOf) {
        await Promise.all(pool.map(async (r) => {
          const names = await castNamesEn(media, r.id);
          if (names) castOf.set(r.id, names);
        }));
      }
      const v = decideWork(cands, { year: year ?? null, cast, lang, yearSoft: ev.yearSoft === true }, castOf);
      if ("pick" in v) {
        const row = pool.find((r) => r.id === v.pick);
        if (row) return { tmdbId: row.id, mediaType: media, title: titleOf(row), posterPath: safeImagePath(row.poster_path) };
      }
      const left = "left" in v ? v.left : [];
      candsOut[i] = (left.length ? pool.filter((r) => left.includes(r.id)) : pool).map((r) => candOf(r, media));
      return null;
    }
    const saved = await rescue(rawName, media, year).catch(() => null);
    if (saved) return saved;
    candsOut[i] = shown;
    return null;
  };
  const { nameVariants, rescuePick } = await import("@/core/importRescue");

  /* 🆕 T848 — **احتياطُ ما لم يجده الاسم** (خالد ٨ ديسمبر «3 … احتياط لها اذا ما عرفت عمل»): الاسمُ بلا ما أضافه الملفّ (سنةٌ
     بين قوسين · موسم · عنوانٌ فرعيّ)، ولا يُقبل مرشّحُه إلّا بدليلٍ قويّ (`core/importRescue`). يعمل لما فشل وحدَه — فلا يغيّر
     نتيجةً تجدها المطابقةُ اليوم، ولا يكلّف الاستيرادَ الناجحَ طلباً. وتعذُّرُ أيِّ خطوةٍ فيه = «لم نجد» كما كان. */
  const rescue = async (name: string, media: "tv" | "movie", year?: number) => {
    for (const q of nameVariants(name, year)) {
      const cands = await searchNameCandidates(q.name, media, 3, media === "movie" ? q.year : undefined);
      if (!cands.length) continue;
      /* في مكتبته (RLS: صفوفُه وحدَه) — فشلُ القراءة «لا يُعرف»، والسنةُ تحكم وحدَها */
      const { data } = await supabase.from("follows").select("tmdb_id").eq("user_id", user.id).eq("media_type", media).in("tmdb_id", cands.map((c) => c.id));
      const i = rescuePick(cands, { media, year: q.year, cut: q.cut === true, library: new Set((data ?? []).map((r) => r.tmdb_id as number)) });
      if (i == null) continue;
      const row = media === "tv" ? await getTv(cands[i].id) : await getMovie(cands[i].id);
      return { tmdbId: row.id, mediaType: media, title: titleOf(row), posterPath: safeImagePath(row.poster_path) };
    }
    return null;
  };

  /* 🆕 **MyAnimeList ⇐ جدولُ Fribb** (`lib/fribb.ts`): رقمُ MAL يعطي مسلسلَ TMDB وموسمَه وإزاحتَه — لا بحثَ بالاسم (موسمُ أنمي
     باسمٍ ياباني يطابق خطأً). يُحمَّل مرّةً للدفعة وحين تطلبه وحدَه. **وتعذُّرُه خطأٌ يُقال** لا «لم نجد» على كلِّ عمل: من يرى
     مكتبتَه كلَّها «لم نجدها» يظنّ ملفَّه هو المعطوب. */
  const fribb = list.some((r) => r?.kind === "mal") ? await import("@/lib/fribb") : null;
  const { malPlacementOf } = await import("@/core/kitsuEpisode");
  const malIdx = fribb ? (await fribb.fribbIndex()).idx : null;
  if (fribb && !malIdx) throw new Error("تعذّر تحميل جدول ربط الأنمي — حاول بعد دقائق / Couldn't load the anime mapping — try again in a few minutes");

  const one = async (req: ResolveRequest, idx: number): Promise<ResolveResult> => {
    try {
      if (req.kind === "mal") {
        const e = malIdx?.byMal.get(intId(req.id));
        const tv = e?.themoviedb_id?.tv;
        /* الموضعُ كلُّه في `malPlacementOf` (نقيّةٌ مُختبَرة): موسمٌ صريح، أو ترقيمٌ متّصلٌ لمسلسلٍ وحيد، أو فيلم — والخاصّاتُ لا شيء */
        const p = e ? malPlacementOf(e, typeof tv === "number" ? (malIdx?.malPerTv.get(tv) ?? 0) : 0) : null;
        if (!p) return null;
        return p.mediaType === "tv"
          ? { tmdbId: p.tmdbId, mediaType: "tv", title: "", posterPath: null, span: p.span }
          : { tmdbId: p.tmdbId, mediaType: "movie", title: "", posterPath: null };
      }

      if (req.kind === "tvdb-tv") {
        const found = await findByExternalId(String(intId(req.id)), "tvdb_id");
        const tv = found?.tv_results?.[0];
        if (!tv) return null;
        return {
          tmdbId: tv.id,
          mediaType: "tv",
          title: titleOf(tv),
          posterPath: safeImagePath(tv.poster_path),
        };
      }

      if (req.kind === "tvdb-episode") {
        // معرّف حلقةٍ في TVDB يعطينا المسلسل ورقم الموسم والحلقة معاً —
        // وهذا كل ما يلزم صفَّ المشاهدة، بلا بحثٍ بالاسم أصلاً
        const found = await findByExternalId(String(intId(req.id)), "tvdb_id");
        const ep = found?.tv_episode_results?.[0];
        if (!ep) return null;
        return {
          tmdbId: ep.show_id,
          mediaType: "tv",
          title: ep.name ?? "",
          posterPath: null,
          season: ep.season_number,
          episode: ep.episode_number,
        };
      }

      if (req.kind === "imdb") {
        const found = await findByExternalId(String(req.id).slice(0, 20), "imdb_id");
        /* 🆕 T500 — **`any`**: ملفٌّ من تطبيقٍ لا نعرفه يحمل `tt…` بلا نوع — المعرّفُ واحدٌ في IMDb فما يجده TMDB هو هو:
           فيلمٌ، أو مسلسلٌ، أو حلقةٌ (فتعود بمسلسلها وموسمها ورقمها) */
        const media: "tv" | "movie" | "episode" | null =
          req.media !== "any"
            ? req.media
            : found?.movie_results?.[0]
              ? "movie"
              : found?.tv_results?.[0]
                ? "tv"
                : found?.tv_episode_results?.[0]
                  ? "episode"
                  : null;
        if (!media) return null;
        /* 🆕 IMDb — **حلقةٌ بمعرّفها** تعطي المسلسلَ وموسمَها ورقمَها معاً، كمعرّف حلقة TVDB أعلاه */
        if (media === "episode") {
          const ep = found?.tv_episode_results?.[0];
          if (!ep) return null;
          return { tmdbId: ep.show_id, mediaType: "tv", title: ep.name ?? "", posterPath: null, season: ep.season_number, episode: ep.episode_number };
        }
        const hit =
          media === "tv" ? found?.tv_results?.[0] : found?.movie_results?.[0];
        if (!hit) return null;
        return {
          tmdbId: hit.id,
          mediaType: media,
          title: titleOf(hit),
          posterPath: safeImagePath(hit.poster_path),
        };
      }

      /* 🆕 نتفليكس — المسلسلُ بحلقةٍ منه أوّلاً (`tvByEpisode`)، ثمّ بالاسم كأيِّ ملفّ */
      if (req.kind === "netflix-tv") {
        const aligned = await tvByEpisode(String(req.name ?? "").slice(0, 200), intIn(req.s, 0, 100), intIn(req.e, 0, 20_000), String(req.title ?? "").slice(0, 300));
        const hit = aligned ?? (await searchByNameBoth(String(req.name ?? "").slice(0, 200), "tv")).hit;
        if (!hit) return null;
        /* 🆕 T869 — حلقاتُ المسلسل تُطابَق واحدةً واحدة (`netflixEpisodeMap`) حين يرسلها التطبيق — تطبيقٌ قديمٌ بلا `eps` كما كان */
        const eps = Array.isArray(req.eps) ? req.eps.slice(0, 400).map((x) => ({ s: intIn(x?.s, 0, 100), e: intIn(x?.e, 0, 20_000), t: String(x?.t ?? "").slice(0, 300) })) : null;
        const epMap = eps?.length ? await netflixEpisodeMap(hit.id, eps, !!aligned).catch(() => null) : null;
        return { tmdbId: hit.id, mediaType: "tv", title: titleOf(hit), posterPath: safeImagePath(hit.poster_path), ...(epMap ? { epMap } : {}) };
      }

      const media = req.kind === "name-tv" ? "tv" : "movie";
      if (req.ev && req.ev.strict === true) return await strictResolve(idx, String(req.name ?? "").slice(0, 200), media, typeof req.year === "number" ? req.year : undefined, req.ev);
      const { hit, legacy, failed } = await searchByNameBoth(String(req.name ?? "").slice(0, 200), media, req.year);
      /* `failed`: TMDB تعذّر لا «لم يجد» — الاحتياطُ لا يضاعف الطلبات على خدمةٍ متعثّرة */
      if (!hit) return failed ? null : await rescue(String(req.name ?? "").slice(0, 200), media, req.year).catch(() => null);
      return {
        tmdbId: hit.id,
        mediaType: media,
        title: titleOf(hit),
        posterPath: safeImagePath(hit.poster_path),
        /* 🆕 T537 — الأفلامُ وحدها: حلقاتُ مسلسلٍ لا تُنقل إلى مسلسلٍ آخر برقمها */
        ...(media === "movie" && legacy && legacy.id !== hit.id ? { was: { tmdbId: legacy.id, title: titleOf(legacy) } } : {}),
      };
    } catch {
      return null;
    }
  };

  const out: ResolveResult[] = [];
  for (let i = 0; i < list.length; i += 10) {
    out.push(...(await Promise.all(list.slice(i, i + 10).map((r, k) => one(r, i + k)))));
  }
  return { results: out, cands: candsOut };
}

/**
 * كتابة دفعةٍ مستوردة في المكتبة.
 *
 * الدفعة صغيرة عمداً (خمسة أعمال) والعميل يكرّرها: الاستيراد قد يحمل
 * عشرين ألف حلقة، وطلبٌ واحد بهذا الحجم يتجاوز حدّ جسم Server Action
 * وينهار في منتصفه بلا أثر. بالدفعات يتقدّم شريط الحالة، وما نجح قبل
 * الانقطاع يبقى مكتوباً.
 *
 * وكلّ كتابةٍ `upsert` لا `insert`: من استورد مرّتين — أو استورد ثم
 * استوردت خدمةٌ أخرى نفس العمل — لا يُنشئ صفوفاً مكرّرة ولا يفقد ما
 * أشّره بيده. والتاريخ الأصلي يُكتب في `watched_at` فتُقرأ يوميّاته
 * كما عاشها لا كما استوردها.
 */
export async function applyImportChunk(payload: ImportPayload): Promise<{
  shows: number;
  episodes: number;
  movies: number;
  /** 🆕 IMDb — قوائمُ أُنشئت أو أُضيف إليها، وما لم يدخل منها (سقفُ الخمسين قائمة) */
  lists: number;
  listsSkipped: number;
  /** 🆕 Bingers — أعمالٌ دخلت «المفضّلة» (ما كان فيها لا يُعدّ) */
  favorites: number;
  /** 🆕 T507 — آراءٌ كُتبت، وآراءٌ لم تُكتب (بلا تقييم · بلا يومٍ صحيح · تقييمُ Loopz غيرُ تقييمها) */
  reviews: number;
  reviewsSkipped: number;
}> {
  const session = await requireUser("import-apply", 90, 60_000);
  const { supabase, user } = session;

  /* ختمٌ واحد لكل دفعة يحلّ محلّ التاريخ الغائب — لسببين: PostgREST يرفض
     مصفوفةً تختلف مفاتيح كائناتها (بعضها بتاريخٍ وبعضها بلا)، فالمفتاح
     يجب أن يُكتب دائماً؛ وحلقاتٌ بلا تاريخٍ تتناثر في اليوميات لو أخذت
     كلٌّ منها لحظتها. */
  const stamp = new Date().toISOString();

  const shows = (payload?.shows ?? []).slice(0, 5);
  const movies = (payload?.movies ?? []).slice(0, 60);
  let epCount = 0;
  /* 🆕 **«ما في Loopz يبقى»** (`keep` — ملفّاتُ الاستيراد كلُّها، أحمد ٢٠ نوفمبر «١ أ»، قاعدةُ Trakt): كلُّ كتابةٍ تُضيف الناقصَ
     ولا تمسّ الموجود (`ignoreDuplicates`). وغيابُه (Plex · تطبيقٌ قديم) يُبقي الكتابةَ القديمة */
  const keep = payload?.keep === true;
  /* 🆕 مصدرُ الكتابة (هجرة ٢٦٥): مزامنةُ نتفليكس تُوسم `netflix` — الشارةُ وعدُّ ما يبقى عند الفكّ. وكلُّ شيءٍ آخر `import` كما كان */
  /* 🆕 T612 — والمنصّاتُ من قائمتها (`PLATFORM_KINDS`): كلُّ منصّةٍ تُضاف هناك تُوسم هنا دون تعديل */
  const source = isPlatformKind(payload?.source) ? payload.source : ("import" as const);
  const upsertOpts = (onConflict: string) => ({ onConflict, ...(keep ? { ignoreDuplicates: true } : {}) });
  /* 🆕 T848 — **ما ردّته القاعدةُ لا يمرّ بصمت** (خالد ٨ ديسمبر «6 نفذها»): الكتاباتُ الأربع (المتابعات · الأفلام · التقييمات ·
     الحلقات) كانت تُعدّ أقلَّ وتمضي — فالعضوُ يرى «تمّ» ونحن لا نعرف أنّ جزءاً لم يُكتب. تُجمع رموزُ الرفض هنا ويُنبَّه المديرون
     مرّةً في آخر الدفعة (بحدّ التنبيه نفسِه). الردُّ للعضو لا يتغيّر. */
  const rejected: string[] = [];
  const noteReject = (table: string) => ({ error }: { error: { code?: string } | null }) => {
    if (error) rejected.push(`${table}_${error.code || "x"}`);
  };

  /* 🆕 **IMDb — ما يُعلَّم ضمناً يُحسب هنا لا عند العميل** (R58): «المسلسلُ كلُّه» (`all`، «١ ب») و«الحلقةُ وما قبلها»
     (`upTo`، «٢ أ») يحتاجان مواسمَ العمل كما يعرفها TMDB اليوم — فتُجلب تفاصيلُه مرّةً لكلِّ مسلسلٍ منها (خمسةٌ في
     الدفعة بحدٍّ أقصى، متوازية). وفشلُ جلبٍ يُسقط الضمنيَّ لذلك المسلسل وحدَه — الصريحُ يُكتب كما هو. */
  const { getTv } = await import("@/lib/tmdb");
  const { airedEpisodeCount, impliedEpisodes, farthestEpisode } = await import("@/core/progress");
  /* 🆕 T612 — **من المنصّة: أبعدُ حلقةٍ شاهدها تعلّم كلَّ ما قبلها** (أحمد ٢٨ نوفمبر «١أ ٢أ ٤ب»، وكلُّ منصّةٍ مستقبليّة): سجلُّها يحفظ
     الأخيرَ وحدَه، فتصير أبعدُ حلقةٍ في الدفعة «حتى هنا» (`upTo`) — يحسبها الخادمُ بتفاصيل TMDB كما يحسب IMDb، **بيومها هي** فلا
     يتضخّم يومُ المزامنة، وما كان مشاهَداً يبقى بتاريخه. والصريحُ بيومه. وما استُورد قبل هذا لا يُمسّ («٤ب») */
  if (source !== "import")
    for (const sh of shows) {
      const far = farthestEpisode(Array.isArray(sh.episodes) ? sh.episodes : []);
      if (far) sh.upTo = [...(Array.isArray(sh.upTo) ? sh.upTo : []), far];
    }
  const tvOf = new Map<number, Awaited<ReturnType<typeof getTv>>>();
  await Promise.all(
    shows
      /* 🆕 ومسلسلٌ وصل بلا ملصق (MyAnimeList · Simkl · حلقاتُ TVDB) تُجلب تفاصيلُه أيضاً: اسمُه وملصقُه وإحصاؤه في الدفعة نفسِها */
      .filter((sh) => sh.all || (Array.isArray(sh.upTo) && sh.upTo.length) || (Array.isArray(sh.spans) && sh.spans.length) || !sh.posterPath)
      .map(async (sh) => {
        try {
          tvOf.set(intId(sh.tmdbId), await getTv(intId(sh.tmdbId)));
        } catch {
          /* عملٌ لا يجيب عنه TMDB الآن: صريحُه يُكتب، وضمنيُّه يُعاد باستيرادٍ ثانٍ */
        }
      }),
  );

  /* 🆕 **وفيلمٌ وصل بلا ملصق** (Simkl · Bingers · أفلامُ MyAnimeList) تُجلب تفاصيلُه كأخيه المسلسل أعلاه: التطبيقُ لا يشغّل
     مزامنةَ ملصقات الويب، فعملٌ بلا ملصقٍ يبقى فارغاً فيه (درسُ Trakt، R277). عشرةٌ في المرّة، وفشلُ واحدٍ لا يوقف الدفعة */
  /* 🔴 T922 (أحمد ١١ ديسمبر «س٤٥ أ» ثمّ «نفذ») — **الملصقاتُ لا تؤخّر الكتابة**: ستّون فيلماً بلا ملصقٍ كانت ستَّ رحلاتٍ متعاقبةٍ إلى
     TMDB قبل أن يُكتب فيلمٌ واحد، فيطول الطلبُ حتى يُقطع ويتوقّف استيرادُ Bingers كلُّه عند خطوة الأفلام («أُلغي» بلا سببٍ مسجّل —
     سبعٌ من ثماني محاولاتٍ توقّفت هناك). الآن: جلبٌ بمهلةٍ قصيرة (ما وصل خلالها يُكتب بملصقه)، وما بقي يُكتب بلا ملصقٍ فوراً
     ثمّ يُملأ ملصقُه **بعد الردّ** (`after`) — العضوُ لا ينتظره، والكتابةُ لا تسقط إن تأخّر TMDB */
  const bare = movies.filter((mv) => !mv.posterPath);
  const late: { tmdbId: number }[] = [];
  if (bare.length) {
    const { getMovie } = await import("@/lib/tmdb");
    const deadline = Date.now() + POSTER_BUDGET_MS;
    for (let i = 0; i < bare.length; i += 20) {
      if (Date.now() > deadline) {
        late.push(...bare.slice(i).map((mv) => ({ tmdbId: intId(mv.tmdbId) })));
        break;
      }
      await Promise.all(
        bare.slice(i, i + 20).map(async (mv) => {
          try {
            /* المهلةُ ما بقي من الميزانية لا أربعُ ثوانٍ لكلِّ دفعة (مراجعةُ الوكيل، البند ٢) */
            const left = Math.max(0, deadline - Date.now());
            const m = await Promise.race([getMovie(intId(mv.tmdbId)), new Promise<null>((r) => setTimeout(() => r(null), left))]);
            if (!m) return void late.push({ tmdbId: intId(mv.tmdbId) });
            mv.posterPath = m.poster_path ?? null;
            if (!mv.title) mv.title = m.title ?? "";
          } catch {
            late.push({ tmdbId: intId(mv.tmdbId) });
          }
        }),
      );
    }
  }
  if (late.length) {
    const { after } = await import("next/server");
    after(async () => {
      const { getMovie } = await import("@/lib/tmdb");
      for (let i = 0; i < late.length; i += 10) {
        await Promise.all(
          late.slice(i, i + 10).map(async ({ tmdbId }) => {
            try {
              const m = await getMovie(tmdbId);
              if (!m.poster_path) return;
              /* ما كان له ملصقٌ لا يُمسّ — الملءُ للفارغ وحدَه، في المتابعة وصفِّ التقييم كليهما (مراجعةُ الوكيل، البند ٣) */
              const fill = { poster_path: safeImagePath(m.poster_path), ...(m.title ? { title: String(m.title).slice(0, 300) } : {}) };
              await Promise.all(
                (["follows", "ratings"] as const).map((table) =>
                  supabase.from(table).update(fill).eq("user_id", user.id).eq("media_type", "movie").eq("tmdb_id", tmdbId).is("poster_path", null),
                ),
              );
            } catch {
              /* يبقى بلا ملصق — تملؤه زيارتُه الأولى */
            }
          }),
        );
      }
    });
  }
  for (const sh of shows) {
    const tv = tvOf.get(intId(sh.tmdbId));
    if (!sh.posterPath && tv?.poster_path) sh.posterPath = tv.poster_path;
  }

  /* 🆕 `keep`: ما كان في المكتبة قبل هذه الدفعة — حالتُه (متروك/موقوف) لا يكتبها الاستيراد */
  const before = new Set<string>();
  if (keep && (shows.length || movies.length)) {
    const { data: had } = await supabase
      .from("follows")
      .select("tmdb_id, media_type")
      .eq("user_id", user.id)
      .in("tmdb_id", [...new Set([...shows, ...movies].map((x) => intId(x.tmdbId)))]);
    for (const r of had ?? []) before.add(`${r.media_type}-${r.tmdb_id}`);
  }

  /* 🆕 **الدفعةُ صفوفٌ لا حلقة**: كانت الدفعةُ (٥ مسلسلات + ٦٠ فيلماً)
     تُكتب رحلةً رحلةً — حتى ١٨٠ رحلةً متعاقبةً للأفلام وحدَها — والأفعال
     كلُّها upsert على مفاتيحَ فريدةٍ فالمصفوفةُ تكافئها أثراً.
     **والتكرارُ داخل الدفعة يُطوى أوّلاً**: Postgres يرفض إصابةَ الصفِّ
     مرّتين في أمرٍ واحد («cannot affect row a second time») — والحلقةُ
     القديمة كانت تبتلعه بالكتابة الأخيرة، فالطيُّ يحفظ ذلك الأثر. */
  const dedupe = <T,>(rows: T[], key: (r: T) => string | number): T[] => {
    const m = new Map<string | number, T>();
    for (const r of rows) m.set(key(r), r); // الأخيرُ يكسب كما في الحلقة
    return [...m.values()];
  };

  const showFollowRows = dedupe(
    shows.map((sh) => {
      /* 🆕 تفاصيلُ TMDB في اليد (IMDb) ⇐ اسمُ العمل وملصقُه منها: صفُّ الحلقة في IMDb يحمل «المسلسل: الحلقة» لا ملصق */
      const tv = tvOf.get(intId(sh.tmdbId));
      return {
        user_id: user.id,
        tmdb_id: intId(sh.tmdbId),
        media_type: "tv" as const,
        title: String(tv?.name || sh.title || "").slice(0, 300),
        poster_path: safeImagePath(sh.posterPath ?? tv?.poster_path ?? null),
      };
    }),
    (r) => r.tmdb_id,
  );
  const movieFollowRows = dedupe(
    movies.map((mv) => ({
      user_id: user.id,
      tmdb_id: intId(mv.tmdbId),
      media_type: "movie" as const,
      title: String(mv.title ?? "").slice(0, 300),
      poster_path: safeImagePath(mv.posterPath),
    })),
    (r) => r.tmdb_id,
  );
  const watchedMovieRows = dedupe(
    movies
      .filter((mv) => mv.watched)
      .map((mv) => ({
        user_id: user.id,
        movie_tmdb_id: intId(mv.tmdbId),
        runtime: null as number | null,
        watched_at: mv.at ?? stamp,
        /* 🆕 T537 — المستوردُ موسومٌ (أحمد ٢٤ نوفمبر «٢أ»): تصحيحٌ قادمٌ يعرف ما جاء من ملفٍّ يقيناً لا بوقت إضافته */
        source,
      })),
    (r) => r.movie_tmdb_id,
  );
  /* 🆕 T507 — **الرأيُ المستورد يُنقّى هنا من جديد** (R58: لا يُؤتمن العميل): نصُّه (`cleanReviewText`) ويومُه (`reviewDate`).
     ورأيٌ بلا نصٍّ أو بلا يومٍ صحيحٍ كأنه لم يأتِ — فيمرّ تقييمُه في الصفوف العاديّة كما كان قبل T507 */
  const nowMs = Date.now();
  /* 🆕 T507 — **للآراء المستوردة سقفُها** (مراجعةُ الوكيل الثاني، البند ٣): هذا الفعلُ يناديه أيُّ حسابٍ بأيِّ جسم، ودفعةٌ فيها ستّون
     رأياً — وحفظُ الرأي بيده عشرون في الدقيقة. فدفعاتُ الآراء عشرون في الدقيقة ومئتان في اليوم (تصديرُ Letterboxd بألف رأيٍ سبعَ
     عشرةَ دفعة)، وما زاد يُكتب تقييماً بلا رأي ويُعدّ «لم يُستورد». والعدُّ لا يُستهلك إلّا لدفعةٍ تحمل آراءً */
  const carriesReviews = [...(payload?.shows ?? []), ...(payload?.movies ?? [])].some((it) => it?.review && typeof it.review === "object");
  const reviewsAllowed =
    !carriesReviews || (allow(`${user.id}:import-reviews`, 20, 60_000) && allow(`${user.id}:import-reviews-day`, 200, 86_400_000));
  const reviewFrom =
    reviewsAllowed && (payload?.reviewFrom === "letterboxd" || payload?.reviewFrom === "auto" || payload?.reviewFrom === "serializd") ? payload.reviewFrom : null;
  const reviewOf = (it: { review?: ImportPayload["movies"][number]["review"] }) => {
    const r = it.review;
    if (!reviewFrom) return null;
    if (!r || typeof r !== "object") return null;
    const text = cleanReviewText(typeof r.text === "string" ? r.text : "");
    const at = reviewDate(typeof r.at === "string" ? r.at : null, nowMs);
    return text && at ? { text, at, spoiler: r.spoiler === true } : null;
  };
  /* رأيٌ وصل بنصٍّ ولم يُقبل يومُه — يُعدّ «لم يُستورد» ويقوله صاحبُه في الحصيلة */
  const rawReviews = [...shows, ...movies].filter((it) => it.review && typeof it.review === "object" && String(it.review.text ?? "").trim()).length;

  const ratingRows = dedupe(
    [
      ...shows
        .filter((sh) => sh.rating != null && !reviewOf(sh))
        .map((sh) => ({
          user_id: user.id,
          tmdb_id: intId(sh.tmdbId),
          media_type: "tv" as string,
          rating: intIn(Math.round(sh.rating as number), 1, 10),
          review: null as string | null,
          title: String(sh.title ?? "").slice(0, 300),
          poster_path: safeImagePath(sh.posterPath),
          updated_at: stamp,
        })),
      ...movies
        .filter((mv) => mv.rating != null && !reviewOf(mv))
        .map((mv) => ({
          user_id: user.id,
          tmdb_id: intId(mv.tmdbId),
          media_type: "movie" as string,
          rating: intIn(Math.round(mv.rating as number), 1, 10),
          review: null as string | null,
          title: String(mv.title ?? "").slice(0, 300),
          poster_path: safeImagePath(mv.posterPath),
          updated_at: stamp,
        })),
    ],
    (r) => `${r.media_type}-${r.tmdb_id}`,
  );

  /* المتابعاتُ أوّلاً (جداول الحلقات والتقييمات تُعرض من فوقها)، ثم
     الجداولُ الثلاثةُ الباقية معاً — مستقلّةٌ تماماً بعضُها عن بعض. */
  const followRows = [...showFollowRows, ...movieFollowRows];
  if (followRows.length) {
    noteReject("follows")(
      await supabase
        .from("follows")
        .upsert(followRows, upsertOpts("user_id,tmdb_id,media_type")),
    );
  }

  /* 🆕 **الضمنيُّ لا يدهس ما عند صاحبه**: حلقةٌ أشّرها في Loopz بتاريخها الحقيقيّ تبقى كما هي — فما شوهد يُقرأ أوّلاً
     ويُستثنى (نفسُ قاعدة `markWatchedUpTo`). والصريحُ (حلقةٌ قيّمها) يُكتب بعده بتاريخه كما يُكتب كلُّ مستورد. */
  const impliedIds = [...tvOf.keys()];
  const have = new Set<string>();
  if (impliedIds.length) {
    const { data: seen } = await supabase
      .from("watched_episodes")
      .select("show_tmdb_id, season_number, episode_number")
      .eq("user_id", user.id)
      .in("show_tmdb_id", impliedIds)
      .limit(50_000);
    for (const r of seen ?? []) have.add(`${r.show_tmdb_id}-${r.season_number}-${r.episode_number}`);
  }
  const impliedRows = shows.flatMap((sh) => {
    const id = intId(sh.tmdbId);
    const tv = tvOf.get(id);
    if (!tv) return [];
    const runtime = tv.episode_run_time?.[0] ?? null;
    return impliedEpisodes(tv, {
      all: sh.all ? { at: typeof sh.all.at === "string" ? sh.all.at : undefined } : undefined,
      upTo: (Array.isArray(sh.upTo) ? sh.upTo : []).slice(0, 500).map((a) => ({ s: Number(a.s), e: Number(a.e), at: typeof a.at === "string" ? a.at : undefined })),
      spans: (Array.isArray(sh.spans) ? sh.spans : []).slice(0, 100).map((sp) => ({
        season: sp.season == null ? null : Number(sp.season),
        offset: Number(sp.offset) || 0,
        count: sp.count == null ? null : Number(sp.count),
        at: typeof sp.at === "string" ? sp.at : undefined,
      })),
    })
      .filter((ep) => !have.has(`${id}-${ep.s}-${ep.e}`))
      .slice(0, 5000)
      .map((ep) => ({
        user_id: user.id,
        show_tmdb_id: id,
        season_number: ep.s,
        episode_number: ep.e,
        runtime: runtime as number | null,
        watched_at: ep.at ?? stamp,
        source,
      }));
  });

  const episodeRows = dedupe(
    [
      ...impliedRows,
      ...shows.flatMap((sh) =>
        (sh.episodes ?? []).slice(0, IMPORT_CAPS.episodesPerShow).map((ep) => ({
          user_id: user.id,
          show_tmdb_id: intId(sh.tmdbId),
          season_number: intIn(ep.s, 0, 100),
          episode_number: intIn(ep.e, 0, 20_000),
          runtime: null as number | null,
          watched_at: ep.at ?? stamp,
          source,
        })),
      ),
    ],
    (r) => `${r.show_tmdb_id}-${r.season_number}-${r.episode_number}`,
  );

  const writes: PromiseLike<unknown>[] = [];
  if (watchedMovieRows.length) {
    writes.push(
      supabase
        .from("watched_movies")
        .upsert(watchedMovieRows, upsertOpts("user_id,movie_tmdb_id"))
        .then(noteReject("watched_movies")),
    );
  }
  if (ratingRows.length) {
    writes.push(
      supabase
        .from("ratings")
        .upsert(ratingRows, upsertOpts("user_id,tmdb_id,media_type"))
        .then(noteReject("ratings")),
    );
  }
  // دفعات حتى لا يُرفض الطلب لضخامته — كما كان
  for (let i = 0; i < episodeRows.length; i += 500) {
    const slice = episodeRows.slice(i, i + 500);
    writes.push(
      supabase
        .from("watched_episodes")
        .upsert(slice, upsertOpts("user_id,show_tmdb_id,season_number,episode_number"))
        .then(({ error }) => {
          if (!error) epCount += slice.length;
          else noteReject("watched_episodes")({ error });
        }),
    );
  }
  await Promise.all(writes);

  /* 🆕 T507 — **الآراءُ في كتابةٍ وحدَها** (مراجعةُ الوكيل، البند ٢): صفوفُها تحمل `created_at` والعاديّةُ لا — وخلطُ مفاتيح
     الصفوف في طلبٍ واحدٍ يرسل الغائبَ `null` فيرفض القيدُ الطلبَ كلَّه ومعه تقييماتُ الدفعة، بصمت */
  const { reviews, reviewsSkipped, reviewsKept } = await writeImportedReviews(supabase, user.id, [
    ...shows.map((sh) => ({ kind: "tv" as const, tmdbId: intId(sh.tmdbId), title: sh.title, posterPath: sh.posterPath, rating: sh.rating, review: reviewOf(sh) })),
    ...movies.map((mv) => ({ kind: "movie" as const, tmdbId: intId(mv.tmdbId), title: mv.title, posterPath: mv.posterPath, rating: mv.rating, review: reviewOf(mv) })),
  ], stamp, reviewFrom ?? "auto");
  /* ما لم يُكتب ولم يُردّ ولم يكن له رأيٌ قائم: وصل بنصٍّ ويومٍ لا يُقبل */
  const reviewsDropped = Math.max(0, rawReviews - reviews - reviewsSkipped - reviewsKept);

  /* 🆕 **وإحصاءُ المتابعة يُكتب لما جُلبت تفاصيلُه** — كما يكتبه «شفته كله» (D-604): الرئيسيّةُ تحكم «انتهى»
     بـ`aired_episodes`، ومسلسلٌ استُورد كاملاً يجب أن يُرى منتهياً دون أن تُفتح صفحتُه. تحسينُ قراءةٍ لا شرطُ الكتابة. */
  await Promise.all(
    [...tvOf].map(([id, tv]) =>
      supabase
        .from("follows")
        .update({
          total_episodes: tv.number_of_episodes ?? 0,
          aired_episodes: airedEpisodeCount(tv),
          next_air_date: tv.next_episode_to_air?.air_date ?? null,
          stats_updated_at: stamp,
        })
        .match({ user_id: user.id, tmdb_id: id, media_type: "tv" }),
    ),
  );

  /* 🆕 **حالةُ MyAnimeList** («١ أ»): «Dropped» ⇐ متروكٌ (`dropped`)، «On-Hold» ⇐ موقوفٌ مؤقّتاً (`watch_state`، هجرة ١٩٤) —
     العمودان اللذان تكتبهما أزرارُ المكتبة نفسُها. وما عداهما لا يُمسّ: الاستيرادُ لا يمحو «متروكاً» وضعه صاحبُه بيده. */
  /* ⚠️ **و«موقوفٌ» بلا حلقةٍ لا يُكتب** (D-1281، كـ`setWatchState`): إيقافُ ما لم يُشاهَد منه شيءٌ تراجعٌ عن «ابدأ»، وصفٌّ يحمله
     يصير موقوفاً فعلاً عند أوّل حلقةٍ تُعلَّم بعدُ. والمتروكُ يمسح «بدأ/موقوف» كما تمسحه البطاقةُ الحمراء (`setDropped`). */
  const withEpisodes = new Set([...episodeRows.map((r) => r.show_tmdb_id), ...[...have].map((k) => Number(k.split("-")[0]))]);
  await Promise.all(
    shows
      .filter((sh) => !before.has(`tv-${intId(sh.tmdbId)}`))
      .filter((sh) => sh.state === "dropped" || (sh.state === "paused" && withEpisodes.has(intId(sh.tmdbId))))
      .map((sh) =>
        supabase
          .from("follows")
          .update(sh.state === "dropped" ? { dropped: true, watch_state: null } : { watch_state: "paused" })
          .match({ user_id: user.id, tmdb_id: intId(sh.tmdbId), media_type: "tv" }),
      ),
  );

  /* 🆕 **قوائمُ IMDb** («٤ أ»): قائمةٌ خاصّةٌ باسمها وبترتيبها — **وبالطريق الذي تُبنى به كلُّ قائمةٍ من دفعة**
     (`upsertListWithItems`): قائمةٌ بالاسم نفسِه عندي يُضاف إليها ولا تُكرَّر، فالاستيرادُ الثاني لا يولّد نسخة.
     وسقفُ الخمسين قائمة يُحسب ولا يُفشل الدفعة. */
  let listCount = 0;
  let listsSkipped = 0;
  for (const l of (Array.isArray(payload?.lists) ? payload.lists : []).slice(0, 2)) {
    const items = await withPosters(
      session,
      (Array.isArray(l?.items) ? l.items : []).map((it) => ({
        tmdbId: it.tmdbId,
        mediaType: it.mediaType,
        title: it.title,
        posterPath: it.posterPath,
      })),
    );
    if (!items.length) continue;
    try {
      await upsertListWithItems(String(l.name ?? ""), items, "regular", { session, ordered: true });
      listCount++;
    } catch {
      listsSkipped++;
    }
  }

  /* 🆕 **المفضّلة** (Bingers «٢ أ»): تُضاف إلى قائمة «المفضّلة» الواحدة ولا تُقلَب — `toggle_favorite` يحذف ما كان مفضّلاً،
     والاستيرادُ لا يحذف شيئاً. والقائمةُ تولد هنا إن غابت، باسمها بلغة الواجهة كما يولّدها القلب، والفهرسُ الفريدُ حارسُها */
  let favorites = 0;
  const favIn = (Array.isArray(payload?.favorites) ? payload.favorites : []).slice(0, IMPORT_CHUNK_FAV);
  if (favIn.length) {
    const favItems = await withPosters(session, favIn);
    let { data: fav } = await supabase.from("user_lists").select("id").eq("user_id", user.id).eq("kind", "favorites").maybeSingle();
    if (!fav) {
      const name = String(payload?.favoritesName ?? "").trim().slice(0, 60) || "Favorites";
      await supabase.from("user_lists").insert({ user_id: user.id, name, kind: "favorites", is_public: false });
      ({ data: fav } = await supabase.from("user_lists").select("id").eq("user_id", user.id).eq("kind", "favorites").maybeSingle());
    }
    if (fav?.id && favItems.length) {
      const seen = new Set<string>();
      const rows = favItems
        .map((it) => ({
          list_id: fav!.id as string,
          tmdb_id: intId(it.tmdbId),
          media_type: asMediaType(it.mediaType),
          title: String(it.title ?? "").slice(0, 300),
          poster_path: safeImagePath(it.posterPath),
        }))
        .filter((r) => (seen.has(`${r.media_type}-${r.tmdb_id}`) ? false : (seen.add(`${r.media_type}-${r.tmdb_id}`), true)));
      const { data: added } = await supabase
        .from("user_list_items")
        .upsert(rows, { onConflict: "list_id,tmdb_id,media_type", ignoreDuplicates: true })
        .select("tmdb_id");
      favorites = added?.length ?? 0;
      if (favorites) await supabase.from("user_lists").update({ updated_at: stamp }).eq("id", fav.id);
    }
  }

  /* المنصّةُ باسمها ومزامنتُها خلفيّة (حدُّها مرّةً في اليوم)؛ وما سواها ملفٌّ يرفعه العضو بيده الآن (مرّةً في الساعة) */
  if (rejected.length) {
    const platform = isPlatformKind(payload?.source) ? payload.source : null;
    /* الملاحظةُ بصيغة ما يقبله السجلّ (`notifyLinkFailure`: حروفٌ صغيرةٌ وأرقامٌ و«_» وحدَها) — وإلّا سقطت بصمت ولم يجد المديرُ السببَ */
    const note = [...new Set(rejected)].map((s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "_")).join("__").slice(0, 120);
    /* 🆕 المهمّة ٩٨٢ — وباسم صاحبه في «فشل الربط»: الجلسةُ من `requireUser` مُتحقَّقٌ منها */
    notifyLinkFailure({ what: platform ?? "file", code: "write", hands: !platform }, { log: true, note, user: user.id });
  }

  return {
    shows: shows.length,
    episodes: epCount,
    movies: movies.length,
    lists: listCount,
    listsSkipped,
    favorites,
    reviews,
    reviewsSkipped: reviewsSkipped + reviewsDropped,
  };
}

/**
 * 🆕 T924 (أحمد ١١ ديسمبر «س٤٧ أ») — **من ذُكر بـ`@` في مراجعةٍ يُخبَر**: كانت الإشارةُ تعمل في الردود والنقاش وحدها. حدُّ عشرة
 * أسماء، وصاحبُ الملفّ الخاصّ لا يُخبَر بإشارته إلّا من يرى مراجعاتِه (متابِعٌ أو ممنوحٌ مكتبتَه) — شرطُ الجرس نفسُه. يُقرأ بجلسة
 * الكاتب (صفوفُه هو)، والدفعُ من `notifySignal` بمفتاحٍ يمنع تكراره حين يُعدَّل الرأي. الوجهةُ المراجعةُ نفسُها، والحلقةُ بحلقتها.
 * 🆕 T951 — وسطرُ الجرس الدائم من `my_signals_v6` (الهجرة ٣٣١) بالشروط نفسِها. الدفعُ بعد الردّ (`after`) — الحفظُ لا ينتظره.
 */
function notifyReviewMentions(
  supabase: Awaited<ReturnType<typeof requireUser>>["supabase"],
  input: { actorId: string; text: string; tmdbId: number; mediaType: "tv" | "movie"; ep?: { season: number; episode: number } },
) {
  const names = reviewMentions(input.text);
  if (!names.length) return;
  after(async () => {
    try {
      const [{ data: profs }, { data: me }] = await Promise.all([
        supabase.from("profiles").select("id").in("username", names),
        supabase.from("profiles").select("is_private").eq("id", input.actorId).maybeSingle(),
      ]);
      let to = [...new Set(((profs ?? []) as { id: string }[]).map((p) => p.id))].filter((id) => id !== input.actorId);
      if (to.length && (me as { is_private?: boolean | null } | null)?.is_private) {
        const [{ data: f }, { data: g }] = await Promise.all([
          supabase.from("user_follows").select("follower_id").eq("following_id", input.actorId).in("follower_id", to),
          supabase.from("library_grants").select("grantee_id").eq("owner_id", input.actorId).in("grantee_id", to),
        ]);
        const ok = new Set([...((f ?? []) as { follower_id: string }[]).map((r) => r.follower_id), ...((g ?? []) as { grantee_id: string }[]).map((r) => r.grantee_id)]);
        to = to.filter((id) => ok.has(id));
      }
      const ref = input.ep ? `${input.ep.season}:${input.ep.episode}` : null;
      for (const id of to)
        notifySignal({
          to: id,
          kind: "mention_review",
          actorId: input.actorId,
          tmdbId: input.tmdbId,
          mediaType: input.mediaType,
          titleOwner: input.actorId,
          reviewOwner: input.actorId,
          ref,
          dedupe: `mention_review:${input.actorId}:${input.mediaType}:${input.tmdbId}:${ref ?? "t"}:${id}`,
        });
    } catch {
      /* الإخبارُ لا يحبس الحفظ */
    }
  });
}

/** 🆕 T922 — مهلةُ جلب ملصقات الأفلام داخل طلب الكتابة؛ ما يتأخّر عنها يُملأ بعد الردّ */
const POSTER_BUDGET_MS = 4000;

/** سقفُ أعمال المفضّلة في الطلب الواحد — `IMPORT_CHUNK.favorites` في `importBuild` */
const IMPORT_CHUNK_FAV = 60;

/**
 * 🆕 **ملصقُ عملٍ في قائمةٍ مستوردة** (Bingers): المعرّفُ وصل بلا ملصق، وصفُّ القائمة لا تملؤه مزامنةٌ بعدُ — فيُؤخذ أوّلاً من
 * مكتبة صاحبه (كُتبت قبل القوائم في الاستيراد نفسه)، وما بقي من TMDB: أربعون في الطلب، عشرةٌ في المرّة. والعنوانُ معه إن غاب.
 */
async function withPosters(
  session: Awaited<ReturnType<typeof requireUser>>,
  items: { tmdbId: number; mediaType: "tv" | "movie"; title: string; posterPath: string | null }[],
) {
  const out = items.map((it) => ({ ...it }));
  const bare = out.filter((it) => !it.posterPath);
  if (!bare.length) return out;
  const { data: lib } = await session.supabase
    .from("follows")
    .select("tmdb_id, media_type, poster_path")
    .eq("user_id", session.user.id)
    .in("tmdb_id", [...new Set(bare.map((it) => intId(it.tmdbId)))]);
  const known = new Map((lib ?? []).filter((r) => r.poster_path).map((r) => [`${r.media_type}-${r.tmdb_id}`, r.poster_path as string]));
  const rest: typeof out = [];
  for (const it of bare) {
    const p = known.get(`${it.mediaType}-${intId(it.tmdbId)}`);
    if (p) it.posterPath = p;
    else rest.push(it);
  }
  const { getTv, getMovie } = await import("@/lib/tmdb");
  const capped = rest.slice(0, 40);
  for (let i = 0; i < capped.length; i += 10) {
    await Promise.all(
      capped.slice(i, i + 10).map(async (it) => {
        try {
          const d = it.mediaType === "tv" ? await getTv(intId(it.tmdbId)) : await getMovie(intId(it.tmdbId));
          it.posterPath = d.poster_path ?? null;
          if (!it.title) it.title = ("name" in d ? d.name : d.title) ?? "";
        } catch {
          /* يبقى بلا ملصق */
        }
      }),
    );
  }
  return out;
}

/** يُستدعى مرّة عند نهاية الاستيراد — لا مع كل دفعة */
/** 🆕 T537 — ما يُعرض من أخطاء استيرادٍ سابق (الشروطُ في `lib/importFix`) */
export async function findImportFixesAction(pairs: unknown): Promise<FixItem[]> {
  const { supabase, user } = await requireUser("import-fix", 20, 10 * 60_000);
  const { cleanFixPairs, findImportFixes } = await import("@/lib/importFix");
  return findImportFixes(supabase, user.id, cleanFixPairs(pairs));
}

/** 🆕 T537 — التصحيحُ بعد تأكيده — الشروطُ تُعاد على الخادم */
export async function applyImportFixesAction(pairs: unknown): Promise<{ fixed: number; failed: number }> {
  const { supabase, user } = await requireUser("import-fix", 20, 10 * 60_000);
  const { applyImportFixes, cleanFixPairs } = await import("@/lib/importFix");
  const done = await applyImportFixes(supabase, user.id, cleanFixPairs(pairs));
  revalidatePath("/");
  revalidatePath("/library");
  return done;
}

export async function finishImport(summary?: unknown) {
  const { supabase, user } = await requireUser("import-apply", 90, 60_000);
  /* 🆕 D-768: مستوردُ تاريخه تجاوز الأعمالَ الثلاثةَ دفعةً — دعوتُه
     تُحتسب هنا لا في انتظار متابعةٍ يدويّةٍ قد لا تأتي */
  await supabase.rpc("qualify_referral");
  /* 🆕 T507 — سطرُ السجلّ؛ والسطحُ يقوله الطريقُ لا العميل: هذه دالّةُ الويب، وطريقُ التطبيق ينادي `recordImportRun` بـ`app`.
     وثلاثون سطراً في اليوم سقفٌ (الختامُ فعلٌ يناديه أيُّ حساب) */
  if (summary && allow(`${user.id}:import-run-log`, 30, 86_400_000)) await recordImportRun(user.id, summary, "web");
  revalidatePath("/");
  revalidatePath("/library");
  revalidatePath("/stats");
  revalidatePath("/diary");
}

/** 🆕 T507 — «استيراداتك»: آخرُ خمسين بأحدثها، لصاحبها وحده (RLS تحرس أيضاً) */
export async function listImportRuns(): Promise<ImportRun[]> {
  const { supabase, user } = await requireUser("import-runs", 60, 60_000);
  return readImportRuns(supabase, user.id);
}

/* ============================== بحث الذكاء ============================== */

export interface AiSearchResult {
  kind: "movie" | "tv";
  id: number;
  title: string;
  /** 🆕 **السطرُ الثاني في وضع «المحلّي + الأصلي»** (D-544) — و`null` فيما سواه.
   *  ⚠️ **اختياريّةٌ لأجل ترتيب الكوميتات** (D-028) كأختها في `searchTypes`. */
  titleSecondary?: string | null;
  year?: string;
  poster: string | null;
  rating?: number | null;
  /** لماذا رُشِّح — سطرٌ من النموذج، أو وصفُ المسار البديل */
  reason?: string;
}

/**
 * 🆕 المهمّة ٣٧٩ — **مراحلُ البحث بالوصف بأزمنتها (ms)** — بلاغُ mesho (١٢ نوفمبر): «بحث ال AI بطيء جداً»، ولا رقمَ
 * واحداً يقول أين يذهب الوقت (القاعدة D-1261: لا إصلاحَ لمسارٍ بطيءٍ قبل أن تكون مراحلُه على سطرٍ واحد).
 * `gate` الهويّةُ ورصيدُ التجارب · `taste` الذوق (تقييماتٌ وملفٌّ ومكتبة) · `ai` النموذج · `grd` تثبيتُ المرشّحين في TMDB ·
 * `fb` المسارُ البديل إن نزل إليه · `fin` الأسماءُ وعدُّ التجربة. و`mdl`/`tries` من `AiAnswerInfo`.
 * **قياسٌ لا تغيير**: الترتيبُ والتوازي والنتائجُ كما كانت؛ مسارُ التطبيق يكتبها في `Server-Timing`، والويبُ يتجاهلها.
 */
export interface StoryPhases {
  gate?: number;
  taste?: number;
  ai?: number;
  grd?: number;
  fb?: number;
  fin?: number;
  mdl?: number;
  tries?: number;
}

/**
 * بحث الذكاء: وصفٌ حرّ → مرشّحون من Gemini → **تثبيتٌ عبر TMDB** (D-076).
 *
 * النموذج يقترح أسماءً والحقيقة عند TMDB: كل مرشّحٍ يمرّ على `searchByName`
 * (نفس دالّة الاستيراد — بالاسم والسنة والجهة)، وما لا يثبت يسقط بصمت.
 * فالنتيجة المعروضة دائماً عملٌ حقيقي بملصقه ورابطه، بعنوانه بلغة
 * الواجهة (D-072 — searchByName يطلب بلغة `getLocale`).
 *
 * الدلو ضيّق (٦ في الدقيقة): كل نداءٍ يكلّف طلب نموذجٍ وعشرة طلبات TMDB.
 * و`ok: false` بأسبابٍ مميّزة بدل الرمي: غياب المفتاح حالةُ منتجٍ تُشرح
 * («غير مفعّل») لا خطأُ برمجةٍ يُلوّح بأحمر.
 */
export async function aiStorySearch(
  description: string,
): Promise<
  | { ok: true; results: AiSearchResult[]; fallback?: boolean; left?: number | null; phases?: StoryPhases }
  | { ok: false; reason: "empty" | "short" | "plus"; left?: number | null; phases?: StoryPhases }
> {
  /* المهمّة ٣٧٩ — ساعةُ المراحل: `lap` يكتب ما مضى منذ آخر علامةٍ تحت اسمها ويحرّك العلامة */
  const phases: StoryPhases = {};
  let lapAt = performance.now();
  const lap = (k: "gate" | "taste" | "ai" | "grd" | "fb" | "fin") => {
    const now = performance.now();
    phases[k] = Math.round(now - lapAt);
    lapAt = now;
  };
  const { user } = await requireUser("aisearch", 6, 60_000);

  const desc = String(description ?? "").trim().slice(0, 600);
  if (desc.length < 8) return { ok: false, reason: "short" };

  /* 🆕 T540 — **البحثُ بالوصف مجّانيٌّ بحدٍّ يوميّ** (أحمد ٢٤ نوفمبر: خمسٌ في اليوم للمجانيّ، والمشتركُ بلا حدّ) — كان لبلس
     بثلاث تجاربٍ مدى الحياة (هجرة ٢٤٣). `quota: null` = بلا حدّ (Plus، أو تعذّرت القراءة). والفحصُ بعد «قصير» عمداً: الوصفُ
     الناقصُ لا يُدعى للاشتراك. `reason: "plus"` يقرؤه 1.13.x نتيجةً فارغة، والتطبيقُ بطاقةَ «استخدمت بحثك اليوم كاملاً». */
  const { STORY_DAILY_FREE, storyLeft } = await import("@/core/storyQuota");
  const quota = await storyQuota(user.id);
  if (quota !== null && quota.today >= STORY_DAILY_FREE) return { ok: false, reason: "plus", left: 0 };
  lap("gate");

  /** البحثُ يُحسب إذا رجع بنتائج فقط (١ أ) — فهذه تُنادى عند الخروج بنتائج لا قبله */
  const spend = async (): Promise<number | null> => {
    if (quota === null) return null;
    try {
      const svc = await createServiceClient();
      /* اليومُ الجديدُ يكتب ١ ولا يزيد على عدِّ أمس (`fresh`)؛ وفي اليوم نفسِه الزيادةُ الذرّيّةُ نفسُها (`ai_story_trial_bump`) */
      const { data, error } = quota.fresh
        ? await svc
            .from("ai_story_trials")
            .upsert({ user_id: user.id, used: 1, updated_at: new Date().toISOString() }, { onConflict: "user_id" })
            .select("used")
            .maybeSingle()
            .then((r) => ({ data: r.data?.used ?? null, error: r.error }))
        : await svc.rpc("ai_story_trial_bump", { p_user: user.id });
      // بلا معرّفات: الرمزُ وحدَه يكفي ليظهر في السجلّ أنّ عدّاً ضاع
      if (error) console.error("[story-trials] bump failed", error.code);
      const now = !error && typeof data === "number" ? data : quota.today + 1;
      return storyLeft(now);
    } catch {
      // العدُّ تحسينٌ لا شرط: النتائجُ وصلت، والباقي المعروضُ تقديرٌ من القراءة
      console.error("[story-trials] bump threw");
      return storyLeft(quota.today + 1);
    }
  };

  const [{ aiSuggestTitles }, { getLocale }] = await Promise.all([
    import("@/lib/ai"),
    import("@/lib/locale"),
  ]);
  const locale = await getLocale();
  const loc = locale === "en" ? ("en" as const) : ("ar" as const);

  /* ===== الذوق يُمرَّر للنموذج (إصلاح 9 Aug) =====
     الاقتراح بلا معرفةٍ بصاحبه جوابٌ لأي أحد. أعلى ما قيّمه، وأنواعه
     المفضّلة، وما في مكتبته (لاستبعاده) — ثلاثتها تُقرأ مرةً هنا.
     وفشلُ أيٍّ منها لا يمنع البحث: الذوق يرفع الدقة ولا يشترطها. */
  const { getMyRatings, getProfile, getFollows } = await import("@/lib/data");
  const [ratings, profile, follows] = await Promise.all([
    getMyRatings().catch(() => []),
    getProfile().catch(() => null),
    getFollows().catch(() => []),
  ]);
  const loved = [...ratings]
    .filter((r) => r.rating >= 8 && r.title)
    .sort((a, b) => b.rating - a.rating)
    .slice(0, 12)
    .map((r) => r.title as string);
  const { GENRES, genreName } = await import("@/core/media");
  const genres = (profile?.favorite_genres ?? [])
    .map((id: number) => GENRES.find((g) => g.id === id))
    .filter(Boolean)
    .slice(0, 6)
    .map((g) => genreName(g!, loc));
  const exclude = follows.map((f) => f.title).filter(Boolean).slice(0, 40) as string[];
  lap("taste");

  const info = { model: 0, tries: 0 };
  const candidates = await aiSuggestTitles(desc, { loved, genres, exclude, locale: loc }, info);
  lap("ai");
  phases.mdl = info.model;
  phases.tries = info.tries;

  const { groundByName, searchMulti, keywordDiscover, topByFilter, titleOf, yearOf, posterUrl } =
    await import("@/lib/tmdb");
  const { originalTitleOf } = await import("@/core/media");

  const seen = new Set<string>();
  const results: AiSearchResult[] = [];
  /** الاسمُ الأصليُّ لكلِّ نتيجة — يُلتقط عند الدفع ويُقرأ عند الخروج (D-544) */
  const originals = new Map<string, string | null>();

  /**
   * 🆕 **حلُّ الأسماء مرّةً واحدةً قبل الخروج** (D-544).
   *
   * **بابُ الوصف يتبع طريقةَ العرض كبقيّة الأبواب** — **وقائمةُ نتائجٍ
   * باسمين مختلفين حسب البابِ الذي دخلتَ منه عطلٌ لا ميزة** (القاعدة ٦).
   * **ونداءٌ واحدٌ مجمَّعٌ للكتابات الصوتيّة** لا نداءٌ لكلِّ نتيجة،
   * **ولا نداءَ إطلاقاً في الأوضاع الثلاثة الأخرى.**
   */
  const finish = async (rows: AiSearchResult[]): Promise<AiSearchResult[]> => {
    const [{ getTitleMode }, { resolveMediaTitle, needsTranslit }] = await Promise.all([
      import("@/lib/locale"),
      import("@/core/titleMode"),
    ]);
    const mode = await getTitleMode();
    if (mode === "localized") return rows;
    const { getTranslits } = await import("@/lib/titleAliases");
    const translits = needsTranslit(mode)
      ? await getTranslits(rows.map((r) => ({ tmdb_id: r.id, media_type: r.kind })))
      : new Map<string, string>();
    return rows.map((r) => {
      const key = `${r.kind}-${r.id}`;
      const out = resolveMediaTitle(
        { localized: r.title, original: originals.get(key) ?? null, translit: translits.get(key) ?? null },
        mode,
        r.title,
      );
      return { ...r, title: out.primary, titleSecondary: out.secondary };
    });
  };
  const push = (r: import("@/lib/tmdb").SearchResult, reason?: string) => {
    const kind = r.media_type === "tv" ? ("tv" as const) : ("movie" as const);
    const key = `${kind}-${r.id}`;
    if (seen.has(key)) return;
    seen.add(key);
    /* 🆕 **والاسمُ الأصليُّ يُلتقط هنا ويُحلُّ عند الخروج** (D-544):
       **`push` متزامنةٌ والكتابةُ الصوتيّةُ نداءٌ** — **ونداءٌ داخل
       حلقةِ دفعٍ هو استعلامٌ لكلِّ نتيجة**، وهو ما تمنعه المواصفة.
       **فتُجمع الأصولُ هنا، ويُحلُّ الكلُّ مرّةً واحدةً في `finish`.** */
    originals.set(key, originalTitleOf(r));
    results.push({
      kind,
      id: r.id,
      title: titleOf(r),
      titleSecondary: null,
      year: yearOf(r) || undefined,
      poster: posterUrl(r.poster_path, "w185"),
      rating: r.vote_average ? Math.round(r.vote_average * 10) / 10 : null,
      reason,
    });
  };

  if (candidates && candidates.length) {
    const grounded = await Promise.all(
      candidates.map((c) =>
        /* 🆕 D-1260 — `groundByName` لا `searchByName`: ما لا يثبت اسمُه يسقط، فلا ملصقَ تحته سببُ عملٍ آخر */
        groundByName({ title: c.title, original: c.original, year: c.year }, c.type)
          .then((r) => (r ? { row: r, reason: c.reason } : null))
          .catch(() => null),
      ),
    );
    for (const g of grounded) if (g) push(g.row, g.reason);
    lap("grd");
    if (results.length) {
      const rows = await finish(results);
      const left = await spend();
      lap("fin");
      return { ok: true, results: rows, left, phases };
    }
  }

  /* ===== المسار البديل — بلا نموذج (إصلاح 9 Aug) =====
     غياب مفتاح Gemini كان يردّ «غير مفعّل» فيبدو الذكاء معطوباً. الآن
     يجيب بما يملكه التطبيق فعلاً: نيّةُ النص (نوع درامي + حقبة) أولاً،
     ثم كلمات TMDB المفتاحية، ثم مطابقةُ الاسم. أضعف من النموذج وأصدق
     من رسالة عطل. */
  const { matchBrowseIntent } = await import("@/core/intent");
  const { BROWSE_GENRES, eraRange, BROWSE_ERAS } = await import("@/core/browse");
  const intent = matchBrowseIntent(desc, loc);
  const wantsShows = /مسلسل|أنمي|انمي|series|shows?|anime/i.test(desc);
  const media = wantsShows ? ("tv" as const) : ("movie" as const);

  if (intent) {
    const url = new URLSearchParams(intent.href.split("?")[1] ?? "");
    const g = BROWSE_GENRES.find((x) => x.slug === url.get("g"));
    const era = BROWSE_ERAS.find((x) => x.slug === url.get("era")) ?? null;
    const { from, to } = eraRange(era);
    const rows = await topByFilter(
      media,
      { genreIds: media === "tv" ? g?.tv : g?.movie, from, to },
      12,
      "vote_average.desc",
    ).catch(() => []);
    for (const r of rows) push(r, intent.label);
  }

  if (results.length < 6) {
    const words = desc.toLowerCase().split(/[^\p{L}\p{N}']+/u).filter((w) => w.length > 2);
    const rows = await keywordDiscover(words, media).catch(() => []);
    for (const r of rows) push(r);
  }

  if (results.length === 0) {
    const rows = await searchMulti(desc.slice(0, 80)).catch(() => []);
    for (const r of rows.slice(0, 10)) push(r);
  }

  lap("fb");
  if (results.length === 0) return { ok: false, reason: "empty", phases };
  /* 🆕 والمسارُ البديلُ نتائجُ أيضاً فيُحسب (١ أ — «تُحسب إذا رجع بنتائج»): وإلّا صار غيابُ النموذج بحثاً مجانيّاً بلا حدّ
     (المراجعةُ المستقلّة ١٠ نوفمبر) */
  const rows = await finish(results.slice(0, 12));
  const left = await spend();
  lap("fin");
  return { ok: true, results: rows, fallback: true, left, phases };
}

/**
 * 🆕 **كم بحثاً بالوصف استهلك المجانيُّ اليوم؟** (هجرة ٢٤٣، ويوميّاً منذ T540) — `null` = بلا حدّ.
 * `today` عدُّ اليوم (عدُّ يومٍ سابقٍ يُقرأ صفراً)، و`fresh` أنّ المحفوظَ ليس من اليوم فالبحثُ التالي يكتب ١ لا يزيد.
 *
 * الجدولُ للخادم وحده (لا يقرؤه العضوُ فلا يصفّره)، فالقراءةُ بعميل الخدمة. **وأيُّ فشلٍ يفتح البحث**:
 * لا نقفل ميزةً على عضوٍ بسبب عطلٍ عندنا — أسوأُ ما يحدث تجربةٌ زائدة. **لكنّ الفتحَ يُسجَّل** (المراجعة المستقلّة):
 * غيابُ مفتاح الخدمة يفتح البوّابةَ للجميع بصمت، فالسجلُّ هو ما يكشفه.
 * **وتعذّرُ قراءة الملفّ الشخصيّ لا يُعامَل «مجانيّاً»**: `getProfile` تبتلع أخطاءها فتردّ `null`، ومشترِكٌ يدفع لا يُخصم
 * منه ولا يُدعى للاشتراك بسبب عطلٍ عابر — فهو «بلا حدّ» كبقيّة حالات الفشل.
 */
async function storyQuota(userId: string): Promise<{ today: number; fresh: boolean } | null> {
  const [{ isPlus }, { storyUsedToday }, { getProfile: me }] = await Promise.all([import("@/core/plan"), import("@/core/storyQuota"), import("@/lib/data")]);
  const profile = await me().catch(() => null);
  if (!profile || isPlus(profile)) return null;
  try {
    const svc = await createServiceClient();
    const { data, error } = await svc.from("ai_story_trials").select("used, updated_at").eq("user_id", userId).maybeSingle();
    if (error) {
      console.error("[story-trials] read failed — gate open", error.code);
      return null;
    }
    const today = storyUsedToday(typeof data?.used === "number" ? data.used : 0, data?.updated_at ?? null, Date.now());
    /* لا صفَّ بعد ⇒ `fresh` أيضاً: الكتابةُ الأولى إدراجٌ بـ١ */
    return { today, fresh: today === 0 };
  } catch {
    console.error("[story-trials] read threw — gate open");
    return null;
  }
}

/**
 * 🆕 **الباقي اليوم من البحث بالوصف** — للسطر تحت حقل الوصف قبل أوّل بحث. `null` = بلا حدّ (Plus). يوميٌّ منذ T540.
 */
export async function storyTrialsLeft(): Promise<number | null> {
  const { user } = await requireUser();
  const quota = await storyQuota(user.id);
  if (quota === null) return null;
  const { storyLeft } = await import("@/core/storyQuota");
  return storyLeft(quota.today);
}

// ============================================================
//  أغلفة وبوسترات شخصية (title_art.sql، D-131)
// ============================================================

/**
 * 🆕 **هل صاحبُ الجلسة مشترِكٌ؟ — قراءةُ خطّةٍ واحدةٌ في الخادم** (D-786).
 *
 * 🔴 **ولماذا وُلدت هذه الدالّة أصلاً**: أقفالُ Loopz+ كلُّها كانت في
 * المتصفّح وحدَه (`ThemeSection` تقرأ `themeNeedsPlus` بمعامل `plus`)،
 * **ولا شرطَ خطّةٍ واحدٌ في أيِّ فعلِ خادم** — **وقفلٌ في الواجهة بلا
 * خادمٍ يقفل زينةٌ تُفتح بأدوات المطوّر**، وهو نصُّ التعليق في
 * `PlusGateHost` الذي كان يَعِد بحراسةٍ لم تكن موجودة. **فمَن يبيع
 * ميزةً يقفلها في الخادم أوّلاً.**
 *
 * **والقراءةُ عند الفعل لا مع الصفحة**: استعلامٌ بعمودين لا يُدفع ثمنُه
 * إلا حين يُطلب الفعلُ المقفول — **فصفحةُ العمل لا تحمل استعلاماً
 * إضافيّاً لأجل ورقةٍ قد لا تُفتح.**
 */
export async function viewerIsPlus(): Promise<boolean> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return false;
  const { data } = await supabase
    .from("profiles")
    .select("plan, plus_until")
    .eq("id", user.id)
    .maybeSingle();
  return isPlus(data);
}

/**
 * بوّابة الميزة (ق٩) — نقطةٌ واحدة.
 *
 * 🆕 **وقد أُغلقت بحكم أحمد** (٢٩ أغسطس، D-786): «يُقفل على البلس».
 * **ولا خاسرَ اليوم**: الأعضاءُ الحاليّون كلُّهم مؤسِّسون = Loopz+ مدى
 * الحياة (هجرة ١٤١)، **فقاعدةُ «لم أمنع خدماتٍ مجّانيّةً على الأعضاء»
 * محفوظةٌ حرفاً** — القفلُ يقع على جمهورٍ لم يأتِ بعد.
 *
 * ⚠️ **وشرطُ TMDB قائمٌ ولم يسقط**: شروطُهم تشترط ترخيصاً تجاريّاً حين
 * يكون توليدُ الإيراد غرضاً أساسيّاً، **والميزةُ مبنيّةٌ حرفاً على
 * صورهم** — **يُحسم قبل فتح الدفع لا بعده.**
 */
export async function canUseArt(): Promise<boolean> {
  return viewerHasPerks();
}

/** 🆕 T547 — نظيرُ `viewerIsPlus` لأقفال المزايا (`hasPerks`): البوسترُ والخلفيّة · إخفاءُ الأقسام · المكتبة — للجميع ما دامت `PERKS_FREE` */
export async function viewerHasPerks(): Promise<boolean> {
  return PERKS_FREE || viewerIsPlus();
}

/**
 * صور العمل للمنتقي — مسارات نصّية فقط، مرتَّبةً بلغة المستخدم (ق٧).
 *
 * سقفٌ معلَن: ٢٤ ملصقاً و١٢ خلفية. TMDB يعطي أربعين أحياناً، وأربعون
 * صورةً في ورقةٍ واحدة تقتل شبكة الجوال — والشبكة كسولة التحميل فوق ذلك.
 */
export async function titleArtOptions(tmdbId: number, mediaType: "tv" | "movie") {
  const id = intId(tmdbId);
  const type = asMediaType(mediaType);
  await requireUser("art", 30, 60_000);
  /* 🔴 **ولا قفلَ هنا عمداً** (D-786): **هذه الدالّة مشتركةٌ مع
     `ListCoverSheet`** (غلافُ القائمة) — **وقفلُها كان سيقفل معها ميزةً
     لم يحكم عليها أحد**، ويردّ ورقةً فارغةً بلا سببٍ مكتوب. **القفلُ
     على الكتابة (`setTitleArt`) وهي الحارس، والورقةُ تسأل `canUseArt`
     عند فتحها لتقول الثمنَ بدل أن تصمت.** */

  const [{ titleImages }, { getLocale }] = await Promise.all([
    import("@/lib/tmdb"),
    import("@/lib/locale"),
  ]);
  const locale = await getLocale();
  const { posters, backdrops } = await titleImages(type, id, locale === "en" ? "en" : "ar");
  return {
    posters: posters.map((p) => p.file_path).filter(Boolean).slice(0, 24),
    backdrops: backdrops.map((p) => p.file_path).filter(Boolean).slice(0, 12),
  };
}

/**
 * تثبيت الاختيار. `null` لحقلٍ = «أعِده للأصل»، والصفّ يُحذف حين يخلو
 * الاثنان معاً — صفٌّ بلا اختيارٍ يخالف قيد القاعدة ولا معنى له.
 */
export async function setTitleArt(input: {
  tmdbId: number;
  mediaType: "tv" | "movie";
  posterPath: string | null;
  backdropPath: string | null;
}) {
  const id = intId(input.tmdbId);
  const type = asMediaType(input.mediaType);
  const { supabase, user } = await requireUser("art", 30, 60_000);
  /* 🆕 T894 — مسارُ TMDB، **أو صورةٌ رفعها صاحبُ الحساب نفسُه** إلى مجلّده (`<uid>/art/…` في مخزن `avatars` لمشروعنا وحدَه —
     `ownArtUrl`)؛ رابطٌ غيرُ ذلك يسقط كما كان (لا صورةَ خارجيّةً ولا صورةَ غيره) */
  const poster = safeImagePath(input.posterPath) ?? ownArtUrl(input.posterPath, user.id);
  const backdrop = safeImagePath(input.backdropPath) ?? ownArtUrl(input.backdropPath, user.id);
  if (!(await canUseArt())) return;
  /* 🆕 T894 — صورةٌ مرفوعةٌ لم تعد مختارةً تُحذف من المخزن: لا يتراكم في مجلّده ما لا يُرى */
  const { data: was } = await supabase.from("title_art").select("poster_path, backdrop_path").match({ user_id: user.id, tmdb_id: id, media_type: type }).maybeSingle();
  const stale = [was?.poster_path, was?.backdrop_path]
    .filter((u): u is string => !!u && u !== poster && u !== backdrop)
    .map((u) => (ownArtUrl(u, user.id) ? avatarStoragePath(u, user.id) : null))
    .filter((x): x is string => !!x);

  if (!poster && !backdrop) {
    const { error } = await supabase
      .from("title_art")
      .delete()
      .match({ user_id: user.id, tmdb_id: id, media_type: type });
    if (error) fail(error);
  } else {
    const { error } = await supabase.from("title_art").upsert({
      user_id: user.id,
      tmdb_id: id,
      media_type: type,
      poster_path: poster,
      backdrop_path: backdrop,
      updated_at: new Date().toISOString(),
    });
    if (error) {
      if ((error as { code?: string }).code === "42P01") {
        throw new Error("الأغلفة الشخصية غير مفعّلة بعد / Custom art is not enabled yet");
      }
      fail(error);
    }
  }
  if (stale.length) await supabase.storage.from("avatars").remove(stale).catch(() => {});
  revalidatePath("/library");
  revalidatePath(`/${type === "tv" ? "show" : "movie"}/${id}`);
}

/**
 * 🆕 T894 — **صورةُ غلافٍ رفعها صاحبُ الحساب** (أحمد ٩ ديسمبر: «الشخص يقدر يرفع صوره من مكتبته للبوستر او الخلفية»): رابطُ مخزن
 * `avatars` في مشروعنا، داخل مجلّد `<uid>/art/` لصاحب الجلسة وحدَه، بأحرفٍ آمنة — وإلّا `null`. يقرؤه الحفظُ (`setTitleArt`) وحدَه.
 */
function ownArtUrl(url: string | null, uid: string): string | null {
  if (!url) return null;
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "");
  if (!base || !url.startsWith(`${base}/storage/v1/object/public/avatars/`)) return null;
  const path = avatarStoragePath(url, uid);
  return path && path.startsWith(`${uid}/art/`) && /^[A-Za-z0-9._\/-]{1,160}$/.test(path) ? url : null;
}

// ============================================================
//  المفضّلات (favorites.sql، D-130)
// ============================================================

/**
 * قلبُ عملٍ في «مفضّلاتي» — تُرجع الحالة **بعد** الفعل.
 *
 * لا جدول جديد: القائمة صفٌّ في `user_lists` بعلامة `kind='favorites'`،
 * فترث المشاركة والحفظ والترتيب والسحب من محرّك القوائم مجاناً (ب٣).
 * والاسم يُمرَّر بلغة الواجهة لأن القائمة تُولد عند أوّل قلب، ومن يقلب
 * بالعربية لا يريد قائمةً اسمها «Favorites».
 */
export async function toggleFavorite(input: {
  tmdbId: number;
  mediaType: "tv" | "movie";
  title: string;
  posterPath: string | null;
  listName: string;
}): Promise<boolean> {
  const id = intId(input.tmdbId);
  const type = asMediaType(input.mediaType);
  const { supabase } = await requireUser("fav", 30, 60_000);
  const { data, error } = await supabase.rpc("toggle_favorite", {
    p_tmdb: id,
    p_type: type,
    p_title: String(input.title ?? "").slice(0, 200),
    p_poster: safeImagePath(input.posterPath),
    p_list_name: String(input.listName ?? "").slice(0, 60),
  });
  if (error) {
    if ((error as { code?: string }).code === "42883") {
      throw new Error("المفضّلات غير مفعّلة بعد / Favorites are not enabled yet");
    }
    fail(error);
  }
  revalidatePath("/lists");
  revalidatePath(`/${type === "tv" ? "show" : "movie"}/${id}`);
  return !!data;
}

// ============================================================
//  الردودُ على الآراء (review_replies.sql — هجرة ٦٢، D-193)
//
//  **ولماذا فعلٌ ثالث لا توسيعُ `saveRating`:** الرأيُ صفٌّ واحدٌ لكل
//  شخصٍ لكل عمل (`user_id, tmdb_id, media_type`) — لا يتشعّب. فالردُّ
//  كتابةٌ في جدولٍ آخر، والحراسةُ كلُّها في القاعدة: سياسةٌ تمنع الكتابة
//  باسم غيرك، ومُشغِّلٌ يمنع العمقَ الثالث، وقيدُ طولٍ على النصّ.
//
//  والتجديدُ يُصيب صفحتين لا التطبيق: صفحةَ التعليقات وصفحةَ العمل —
//  فالردُّ يُقرأ من هذين البابين وحدهما.
// ============================================================

/** المسارُ المشترك للردّ: صفحةُ التعليقات ثم صفحةُ العمل نفسها */
function talkPaths(tmdbId: number, mediaType: "tv" | "movie" | "general") {
  if (mediaType === "general") return ["/talk/general/0", "/people"];
  return [
    `/talk/${mediaType}/${tmdbId}`,
    `/${mediaType === "tv" ? "show" : "movie"}/${tmdbId}`,
  ];
}

/**
 * ردٌّ على رأي — أو ردٌّ على ردّ (`parentId`).
 *
 * **و«تعليقٌ على العمل» ليس فعلاً رابعاً:** طلب أحمد «أقدر أردّ على نفس
 * الشخص **أو** أعلّق على الفيلم» — والثاني هو التقييمُ نفسه
 * (`saveRating`)، فمن لم يشاهد العمل يقيّمه ثم يتكلّم. وهذا يمنع أن
 * يصير للعمل خطّان: آراءٌ ولا تقييم، وتقييماتٌ بلا رأي.
 *
 * `parentId` لا يُتحقَّق منه هنا: المُشغِّل في القاعدة يرفض ردّاً على
 * ردٍّ على ردّ، **ويرفض أباً في عملٍ آخر** — والفحصُ هناك يصحّ لأي
 * مستدعٍ لا لهذا وحده.
 */
/**
 * **صاحبُ الردّ كما سيُقرأ** (D-241) — يُعاد مع كلِّ ردٍّ يُكتب.
 *
 * **والسببُ عيبان قاسهما أحمد في لقطةٍ واحدة:** الردُّ يظهر **مرّتين**،
 * وإحداهما باسم «Someone».
 *
 * **العيبُ الأوّل — النسخةُ التفاؤلية لا تُصالَح.** كانت تُضاف بمعرّفٍ
 * مؤقّت وتُحذف **عند الفشل وحده**؛ فإذا نجحت الكتابة أبطلَ الفعلُ المسارَ،
 * **فأعاد الخادمُ الردَّ الحقيقيَّ بينما المؤقّتُ لا يزال في الحالة** —
 * فصارا اثنين. **ومعرّفٌ حقيقيٌّ يعود مع الكتابة يحلّها من أصلها**:
 * الواجهةُ تُسقط نسختَها لحظةَ ظهور معرّفِها في حمولة الخادم.
 *
 * **والعيبُ الثاني — «Someone».** النسخةُ المؤقّتة كانت تُرسم `hide_name`
 * لأن «الصفحةَ لا تملك ملفّي». **وكانت حجّةً كسولة**: الخادمُ يملكه وهو من
 * يكتب. **فأن أرى كلامي باسم غريبٍ لثوانٍ أسوأُ من أن أراه بلا اسم** —
 * والاسمُ يعود مع الردّ لا بنداءٍ ثانٍ من الواجهة.
 */
async function replyAuthor(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
): Promise<{
  nickname: string | null;
  username: string | null;
  avatar_url: string | null;
  hide_name: boolean;
}> {
  const { data } = await supabase
    .from("profiles")
    .select("nickname, username, avatar_url, hide_name")
    .eq("id", userId)
    .maybeSingle();
  const hidden = !!data?.hide_name;
  /* **والإخفاءُ يُطبَّق هنا كما يُطبَّق في القارئ** (D-011): من أخفى اسمَه
     يراه مخفيّاً في نسخته أيضاً، **وإلا رأى نفسَه بشكلٍ لا يراه به أحد.** */
  return {
    nickname: hidden ? null : (data?.nickname ?? null),
    username: hidden ? null : (data?.username ?? null),
    avatar_url: hidden ? null : (data?.avatar_url ?? null),
    hide_name: hidden,
  };
}

/** ما يعود من كتابة ردّ — **يكفي لرسم الصفّ نهائياً بلا نداءٍ ثانٍ** */
export type NewReply = {
  replyId: string;
  createdAt: string;
  nickname: string | null;
  username: string | null;
  avatar_url: string | null;
  hide_name: boolean;
};

export async function addReviewReply(input: {
  reviewUserId: string;
  tmdbId: number;
  mediaType: MediaType;
  body: string;
  parentId?: string | null;
}): Promise<NewReply | null> {
  const reviewUserId = uuid(input.reviewUserId);
  const tmdbId = intId(input.tmdbId);
  const mediaType = asMediaType(input.mediaType);
  const parentId = input.parentId ? uuid(input.parentId) : null;

  /* دلوٌ أضيقُ من الافتراضي: الردُّ نصٌّ يقرؤه الناس، لا نقرةُ قلب */
  const { supabase, user } = await requireUser("reply", 15, 60_000);

  const body = String(input.body ?? "").replace(/\s{3,}/g, "  ").trim().slice(0, 1000);
  if (!body) return null;

  const { data, error } = await supabase
    .from("review_replies")
    .insert({
      review_user_id: reviewUserId,
      tmdb_id: tmdbId,
      media_type: mediaType,
      user_id: user.id,
      body,
      parent_id: parentId,
    })
    /* **والمعرّفُ يعود مع الكتابة** (D-241) — انظر `replyAuthor` */
    .select("id, created_at")
    .single();
  if (error) fail(error);
  notifyReply({ kind: "reply", table: "review_replies", actorId: user.id, ownerId: reviewUserId, parentId, tmdbId, mediaType });
  /* 🆕 T498 (البند ٥) — من ذُكر بـ`@` ولم يصله «ردّ عليك» من الردِّ نفسِه */
  notifyMentions({ kind: "mention_reply", table: "review_replies", replyId: String(data!.id), actorId: user.id, mentions: mentionsIn(body), text: body, ownerId: reviewUserId, parentId, tmdbId, mediaType });

  for (const p of talkPaths(tmdbId, mediaType)) revalidatePath(p);

  const who = await replyAuthor(supabase, user.id);
  return { replyId: String(data!.id), createdAt: String(data!.created_at), ...who };
}

/**
 * 🆕 T807 — قلبٌ على مراجعة حلقة أو سحبُه (الهجرة ٣٠٤). توأمُ `toggleReviewLike` بجدولٍ مفتاحُه الحلقة: الحارسُ في القاعدة
 * (مراجعةٌ مكتوبة · لا حظر · باسمك وحدَك)، و`23505` = القلبُ قائمٌ أصلاً (ضغطتان متتاليتان) — الحالةُ المطلوبة حاصلة.
 * 🆕 T811 — وجرسُه «أعجبه رأيك في الحلقة» (`ep_like` في `my_signals_v5`، الهجرة ٣٠٥) ودفعُه أدناه.
 */
export async function toggleEpisodeReviewLike(input: { reviewUserId: string; showId: number; season: number; episode: number; liked: boolean }) {
  const key = {
    review_user_id: uuid(input.reviewUserId),
    show_tmdb_id: intId(input.showId),
    season_number: epNum(input.season),
    episode_number: epNum(input.episode),
  };
  const { supabase, user } = await requireUser();
  const row = { ...key, liker_id: user.id };
  const { error } = input.liked
    ? await supabase.from("episode_review_likes").delete().match(row)
    : await supabase.from("episode_review_likes").insert(row);
  if (error?.code === "23505") return;
  if (error) fail(error);
  /* 🆕 T811 — الدفعُ جملةُ الجرس نفسُها (`ep_like`، الهجرة ٣٠٥) — والشخصيّاتُ وإعجابُك برأيك لا يُنبَّهان كأخيه */
  if (!input.liked && !isPersonaId(key.review_user_id) && key.review_user_id !== user.id)
    notifySignal({
      to: key.review_user_id,
      kind: "ep_like",
      actorId: user.id,
      tmdbId: key.show_tmdb_id,
      mediaType: "tv",
      reviewOwner: key.review_user_id,
      ref: `${key.season_number}:${key.episode_number}`,
      dedupe: `ep_like:${user.id}:${key.review_user_id}:${key.show_tmdb_id}:${key.season_number}:${key.episode_number}`,
    });
}

/**
 * 🆕 T807 — ردٌّ على مراجعة حلقة (الهجرة ٣٠٤) — **دلوُ `addReviewReply` وحدودُه حرفاً** (١٥ في الدقيقة · ألفُ حرف).
 * العمقُ واحد (ردٌّ على الردّ يتبع الأوّل) والحارسُ في القاعدة. 🆕 T811 — وجرسُه ودفعُه (`notifyEpisodeReply`).
 */
export async function addEpisodeReviewReply(input: {
  reviewUserId: string;
  showId: number;
  season: number;
  episode: number;
  body: string;
  parentId?: string | null;
}): Promise<NewReply | null> {
  const reviewUserId = uuid(input.reviewUserId);
  const showId = intId(input.showId);
  const season = epNum(input.season);
  const episode = epNum(input.episode);
  const parentId = input.parentId ? uuid(input.parentId) : null;
  const { supabase, user } = await requireUser("reply", 15, 60_000);
  const body = String(input.body ?? "").replace(/\s{3,}/g, "  ").trim().slice(0, 1000);
  if (!body) return null;
  const { data, error } = await supabase
    .from("episode_review_replies")
    .insert({ review_user_id: reviewUserId, show_tmdb_id: showId, season_number: season, episode_number: episode, user_id: user.id, body, parent_id: parentId })
    .select("id, created_at")
    .single();
  if (error) fail(error);
  /* 🆕 T811 — صاحبُ المراجعة يُخبَر بالردّ عليها، وصاحبُ الردّ الأب بالردّ على ردّه — كالجرس (`notifyEpisodeReply`) */
  notifyEpisodeReply({ actorId: user.id, ownerId: reviewUserId, parentId, showId, season, episode, replyId: String(data!.id), mentions: mentionsIn(body), text: body });
  const who = await replyAuthor(supabase, user.id);
  return { replyId: String(data!.id), createdAt: String(data!.created_at), ...who };
}

/** 🆕 T807 — رقمُ الموسم أو الحلقة: صحيحٌ من صفرٍ (موسمُ «الخاصّة») إلى ٩٩٩٩ — والقاعدةُ `smallint` */
function epNum(v: unknown): number {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 0 || n > 9999) throw new Error("bad episode number");
  return n;
}

/**
 * **ردٌّ على نشرةِ Loopz** (D-236) — جدولٌ ثالثٌ لأن نشرتَنا لا صاحبَ لها
 * في `auth.users`، والحجّةُ كاملةً في `supabase/news_post_replies.sql`.
 *
 * **ونفسُ دلوِ `addReviewReply` وحدودِه حرفاً** — خمسةَ عشرَ في الدقيقة
 * وألفُ حرف: **قاعدتان لفعلٍ واحد يتعلّمهما المستخدم مرّتين.**
 */
export async function addNewsReply(input: {
  postKey: string;
  body: string;
  parentId?: string | null;
}): Promise<NewReply | null> {
  const postKey = String(input.postKey ?? "").trim().slice(0, 120);
  if (!postKey) return null;
  const parentId = input.parentId ? uuid(input.parentId) : null;

  const { supabase, user } = await requireUser("reply", 15, 60_000);

  const body = String(input.body ?? "").replace(/\s{3,}/g, "  ").trim().slice(0, 1000);
  if (!body) return null;

  const { data, error } = await supabase
    .from("news_post_replies")
    .insert({
      post_key: postKey,
      user_id: user.id,
      body,
      parent_id: parentId,
    })
    .select("id, created_at")
    .single();
  if (error) fail(error);
  /* 🆕 T498 (البند ٤) — ردٌّ على ردّ ⇒ صاحبُ الردّ الأب يُخبَر (الخبرُ نفسُه لا صاحبَ له) */
  if (parentId) notifyNewsReply({ postKey, parentId, actorId: user.id, replyId: String(data!.id) });

  revalidatePath("/people");
  revalidatePath("/post/[key]", "page");

  const who = await replyAuthor(supabase, user.id);
  return { replyId: String(data!.id), createdAt: String(data!.created_at), ...who };
}

/**
 * **تسجيلُ مشاهداتِ منشورات** (D-237) — دفعةٌ واحدة لا صفٌّ صفّ.
 *
 * **ولا `revalidatePath` هنا** عن قصد: هذا **أثرٌ جانبيٌّ للقراءة**، ومن
 * أبطل مسارَ `/people` كلَّما مرّت عينُ قارئٍ على الخطّ **جعل القراءةَ
 * تكتب ثم تُعيد بناءَ نفسِها** — فالرقمُ يظهر في التحميل التالي، وهو
 * ما يكفي عدّاداً بطيءَ الأثر.
 *
 * **والسقوطُ صامتٌ**: عدّادٌ لا يُكتب لا يستحقّ أن يُفسد صفحةً تُقرأ —
 * وقبل الهجرة ٧٤ لا جدولَ أصلاً.
 */
export async function recordPostViews(keys: string[]): Promise<void> {
  const unique = [...new Set((keys ?? []).filter(isViewKey))].slice(0, 60);
  if (!unique.length) return;
  try {
    /* حدٌّ سخيّ: التمريرةُ الواحدة نداءٌ واحد، والقارئُ النهم يفتح
       الخطَّ مرّاتٍ في الدقيقة — **والخنقُ هنا يفقد عدّاداً لا يمنع أذى** */
    const { supabase, user } = await requireUser("view", 40, 60_000);
    await supabase.from("post_views").upsert(
      unique.map((post_key) => ({ post_key, user_id: user.id })),
      { onConflict: "post_key,user_id", ignoreDuplicates: true },
    );
  } catch {
    /* لا شيء — انظر أعلاه */
  }
}

/**
 * **حذفُ ردّي على نشرة** و**الإبلاغُ عن ردِّ غيري** (D-239) — توأما
 * `deleteMyReply` و`reportReply` بحرفيّتهما، على جدولِ النشرات.
 *
 * ⚠️ **ولماذا فعلان لا عَلَمٌ في الفعلين القائمين:** ذانك يشترطان
 * `tmdbId` و`mediaType` **مِرساةً لإبطال المسارات**، وهذه النشرةُ
 * مرساتُها مفتاحٌ نصّيّ. **وعَلَمٌ يقلب نصفَ الوسائط ليس عَلَماً.**
 * والمشترَكُ الحقيقيُّ بينهما — **صفُّ الردّ** — مُستخرَجٌ أصلاً
 * (`ReplyRow`).
 *
 * **وبابُ البلاغ من أوّل يوم**: سطحٌ عامٌّ جديد بلا بابِ بلاغ هو كيف
 * تُولد المشكلة (D-193).
 */
export async function deleteMyNewsReply(input: { replyId: string }): Promise<void> {
  const replyId = uuid(input.replyId);
  const { supabase, user } = await requireUser();
  const { error } = await supabase
    .from("news_post_replies")
    .delete()
    .match({ id: replyId, user_id: user.id });
  if (error) fail(error);
  revalidatePath("/people");
}

/** صامتٌ بلا عدّاد، والإخفاءُ عند العاشر في مُشغِّل SQL لا هنا */
export async function reportNewsReply(input: {
  replyId: string;
  reason?: string;
}): Promise<void> {
  const replyId = uuid(input.replyId);
  const { supabase, user } = await requireUser("report", 10, 60_000);
  const reason = (input.reason ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
  const { error } = await supabase.from("news_reply_reports").upsert(
    { reply_id: replyId, reporter_id: user.id, reason: reason || null },
    { onConflict: "reply_id,reporter_id", ignoreDuplicates: true },
  );
  if (error) fail(error);
}

/* ============================================================
 *  مشاركاتُ النقاش (D-257، الهجرة ٧٨) — **الكتابةُ في `title_posts`**
 *
 *  **ولماذا فعلٌ ثالثٌ لا عَلَمٌ في `addReviewReply`:** ذاك يشترط
 *  `reviewUserId` — **مرساةً إلى رأي إنسان**، وهذا لا مرساةَ له غيرُ
 *  الغرفة. **وفعلٌ يتجاهل نصفَ وسائطه ليس نفسَ الفعل.**
 * ============================================================ */

/**
 * **مشاركةٌ في غرفة نقاش** — جذرٌ (`parentId = null`) أو ردٌّ عليه.
 *
 * **والعنوانُ والملصقُ والغلافُ يُرسَلون مع الصفّ** لا يُقرآن من TMDB
 * لاحقاً: نمطُ `ratings` نفسُه منذ أوّل يوم (D-048) — **وبديلُه أربعون
 * نداءَ TMDB لفتحةِ تبويب** (D-164). **والغلافُ خاصّةً لخلفيّة البطاقة**
 * (طلبُ أحمد: «الخلفية تكون من غلاف الفلم»).
 *
 * **ونفسُ دلوِ الردّ وحدودِه**: خمسةَ عشرَ في الدقيقة — **قاعدتان لفعلٍ
 * واحد يتعلّمهما المستخدم مرّتين.** **والسقفُ ألفان** لأن هذا سطرُ
 * نقاشٍ لا ردّاً عابراً، **والقاعدةُ تحرسه بنفسها** (`check`).
 */
export async function addTalkPost(input: {
  tmdbId: number;
  /** 🆕 R58 — `general` = «النقاش العام» (`tmdbId = 0`، الهجرة ٢١٩) */
  mediaType: MediaType | "general";
  body: string;
  parentId?: string | null;
  title?: string | null;
  posterPath?: string | null;
  backdropPath?: string | null;
  /** **أعلن الكاتبُ أن فيها حرقاً** (D-268) — عَلَمٌ يرسله هو ولا يُستنتج */
  hasSpoiler?: boolean;
  /**
   * 🆕 **صورةٌ مرفوعةٌ مع المشاركة** (D-298) — **رابطُها العامُّ من مخزننا.**
   * **والرفعُ يقع في المتصفّح** (نمطُ صورة الملف حرفاً)، **ويصل هنا رابطاً.**
   */
  imageUrl?: string | null;
  /**
   * 🆕 **معرّفُ Giphy — لا رابط** (D-362، طلبُ أحمد: «خيار جنب الصور
   * GIF، سريع وبديل عن الصور»).
   *
   * 🔴 **ولماذا معرّفٌ لا رابط**: حارسُ D-298 يشترط بادئةَ مخزننا لأن
   * **رابطاً يصل من عميلٍ ونرسمه `<img>` للناس خطرٌ** — **والـGIF لا
   * يسكن مخزننا بحكم أنه «سريع» بلا رفع.** **فلا يعبر حدودَنا عنوانٌ
   * أصلاً**: يعبر معرّفٌ من حروفٍ وأرقام، **والرابطُ يُركَّب من قالبٍ
   * ثابتٍ عندنا** — **وحارسُه في القاعدة كذلك** (`check` في ١١١).
   */
  gifId?: string | null;
  /** 🆕 D-1443 — بطاقةُ عملٍ من «بحث لوبز» (الهجرة ٢٠٩) — لا تجتمع مع صورةٍ أو GIF */
  share?: { media_type: MediaType; tmdb_id: number; title: string | null; poster_path: string | null } | null;
  /** 🆕 D-1495 — الحلقةُ المختارةُ في نقاش الحلقات (مشاركةٌ جديدةٌ في غرفة مسلسل وحدَها) */
  season?: number | null;
  episode?: number | null;
  /** 🆕 R58 — `pen`: جذرٌ من «بوست جديد» يظهر في الأنشطة؛ ومع حلقةٍ تُعلَّم مشاهدتُها وما قبلها (أحمد «٢ أ») */
  via?: "pen" | null;
}): Promise<NewReply | null> {
  /* 🆕 R58 — «النقاش العام» يتجاوز حارسَي المعرّف والنوع بشكله الوحيد (صفرٌ و`general`)، وما سواه يُحرس كما كان */
  const general = input.mediaType === "general" && input.tmdbId === 0;
  const tmdbId = general ? 0 : intId(input.tmdbId);
  const mediaType: MediaType | "general" = general ? "general" : asMediaType(input.mediaType as MediaType);
  const parentId = input.parentId ? uuid(input.parentId) : null;

  const { supabase, user } = await requireUser("reply", 15, 60_000);

  const body = String(input.body ?? "").replace(/\s{3,}/g, "  ").trim().slice(0, 2000);

  /**
   * 🔴 **والرابطُ يُحرَس ولا يُصدَّق** (D-298).
   *
   * **الرفعُ في المتصفّح، فالرابطُ يصل من العميل** — **وعميلٌ يستطيع أن
   * يرسل أيَّ رابطٍ في الدنيا**، ونحن نرسمه `<img>` لكلِّ من يفتح الغرفة:
   * **بكسلُ تتبّعٍ من نطاقٍ غريب، أو صورةٌ تُبدَّل بعد النشر، أو محتوًى
   * لا نملك حذفَه.**
   *
   * **فالشرطُ أن يكون من مخزننا نحن وحدَه** — بادئةُ المشروع الحقيقيّة
   * من البيئة لا من نصٍّ مكتوب. **وما لم يطابق يسقط صامتاً ولا يمنع
   * المشاركة**: النصُّ حقُّ صاحبه، **وصورةٌ لا نثق بها تغيب** (D-063).
   *
   * ⚠️ **وهذا حارسُ الشكل لا حارسُ الملكيّة**: القاعدةُ التي تمنع
   * الكتابةَ في مجلّد غيرك هي سياسةُ `storage.objects` نفسُها
   * (`foldername[1] = auth.uid()`) — **والحارسان طبقتان لا بديلان**.
   */
  const base = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/+$/, "");
  const raw = typeof input.imageUrl === "string" ? input.imageUrl.trim() : "";
  const imageUrl =
    base && raw.startsWith(`${base}/storage/v1/object/public/avatars/`) && raw.length < 500
      ? raw
      : null;

  /* 🆕 **والمعرّفُ يُحرَس بشكله لا بالثقة** (D-362) — طبقةٌ أولى هنا،
     **والثانيةُ قيدُ القاعدة في الهجرة ١١١**: **حارسان طبقتان لا
     بديلان** (D-066/D-221/D-298). */
  const rawGif = typeof input.gifId === "string" ? input.gifId.trim() : "";
  const gifId = /^[A-Za-z0-9]{1,64}$/.test(rawGif) ? rawGif : null;

  /* **ومشاركةٌ بصورةٍ بلا نصٍّ مشاركة** (D-298): **الصورةُ متنٌ كالمتن** —
     **وشرطٌ يطلب نصّاً بعد أن صار للمتن شكلان يرفض نصفَ ما يُرسَل**
     (D-214: الشرطُ يُوسَّع يومَ يُضاف إليه).
     🆕 **والشكلُ الثالث GIF** — **وتُوسَّع كلُّ حراساته لا حراسةُ طبقةٍ
     واحدة** (D-302 بنصّها: الواجهةُ والفعلُ والقاعدةُ معاً). */
  /* 🆕 D-1443 — العملُ المرسَل يُحرس بشكله كبطاقة القروب (`parseTitleRef`)، والقاعدةُ تحرسه ثانيةً (قيدُ ٢٠٩) */
  const sh = input.share && !imageUrl && !gifId ? input.share : null;
  const share =
    sh && Number.isInteger(sh.tmdb_id) && sh.tmdb_id > 0 && (sh.media_type === "tv" || sh.media_type === "movie")
      ? {
          share_tmdb_id: sh.tmdb_id,
          share_media_type: sh.media_type,
          share_title: sh.title ? String(sh.title).slice(0, 300) : null,
          share_poster_path: sh.poster_path && /^\/[A-Za-z0-9_.-]{1,100}$/.test(sh.poster_path) ? sh.poster_path : null,
        }
      : null;
  if (!body && !imageUrl && !gifId && !share) return null;

  const { data, error } = await supabase
    .from("title_posts")
    .insert({
      tmdb_id: tmdbId,
      media_type: mediaType,
      user_id: user.id,
      body,
      parent_id: parentId,
      title: input.title?.slice(0, 200) || null,
      poster_path: input.posterPath || null,
      backdrop_path: input.backdropPath || null,
      /* **العَلَمُ من الكاتب وحده** (D-268): لا نستنتج الحرقَ من نصٍّ —
         **واستنتاجٌ خاطئٌ في هذا الباب يكشف ما أراد ستْرَه أو يستر ما
         أراد قولَه.** والقاعدةُ تحرس نوعَه، والافتراضُ `false`. */
      has_spoiler: input.hasSpoiler === true,
      /* 🆕 **والصورةُ في عمودها الحقيقيّ** (D-312، الهجرة ٩٧) — سكنت
         `data.img` يومَ D-298 لأن العمودَ كان يوجب `drop` خارجَ الإذن،
         **واليومَ أُذن فدارت الصفوفُ القديمة وكُتب الجديدُ في بيته**:
         `data` عادت حقيبةَ النشراتِ وحدَها (D-224: حقلٌ لمعنًى واحد). */
      image_path: imageUrl,
      /* 🆕 **والـGIF في عموده** (D-362، الهجرة ١١١) — **معرّفٌ لا رابط** */
      gif_id: gifId,
      ...(share ?? {}),
      /* 🆕 D-1495 — **الحلقةُ تُكتب حين تُعطى وحدَها** (الهجرة ٢١٥): مشاركةٌ جديدةٌ في غرفة مسلسل بحلقةٍ صحيحة الشكل.
         والردُّ لا يحمل حلقة (يرث جذرَه في القارئ) — وغيابُ المفتاحين يُبقي الكتابةَ سليمةً قبل الهجرة نفسِها. */
      ...(mediaType === "tv" && !parentId && Number.isInteger(input.season) && Number.isInteger(input.episode) &&
      (input.season as number) >= 0 && (input.season as number) <= 200 && (input.episode as number) >= 1 && (input.episode as number) <= 5000
        ? { season: input.season, episode: input.episode }
        : {}),
      /* 🆕 R58 — المصدرُ لجذرٍ وحدَه (قيدُ ٢١٩) */
      ...(input.via === "pen" && !parentId ? { via: "pen" } : {}),
      /* **ولا `depth` هنا**: المُشغِّل يحسبه ويقيّده — **ورقمٌ يكتبه
         العميل يكذب**، وقيدُ العمق في القاعدة لا في الواجهة (D-193). */
    })
    .select("id, created_at")
    .single();
  if (error) fail(error);

  /* 🆕 D-1305 — ردٌّ داخل الغرفة ⇢ صاحبُ المشاركة الأب وحدَه (`talk_reply`)؛ مشاركةٌ جديدةٌ لا تُبلِّغ أحداً */
  if (parentId) notifyReply({ kind: "talk_reply", table: "title_posts", actorId: user.id, parentId, tmdbId: general ? 0 : tmdbId, mediaType: mediaType === "general" ? null : mediaType, title: input.title?.slice(0, 200) || null });
  /* 🆕 R58 — منشورُ القلم عن حلقةٍ بلا نجوم: «شاهدها وما قبلها» (أحمد ٢١ أكتوبر). أثرٌ لا شرط */
  if (input.via === "pen" && !parentId && mediaType === "tv" && Number.isInteger(input.season) && Number.isInteger(input.episode))
    await markWatchedUpTo(supabase, user.id, tmdbId, input.season as number, input.episode as number, { title: input.title, posterPath: input.posterPath }).catch(() => 0);
  /* 🆕 D-1443 — من ذُكر بـ`@`: «ذكرك في نقاش…» (صاحبُ الأب يكفيه «ردّ عليك»). 🆕 T498 (البندان ٦ و٧) — كلُّ مذكورٍ باسمه
     لا من كتب في الغرفة وحده، والنقاشُ العامّ معها */
  const named = mentionsIn(body);
  if (named.length) notifyTalkMention({ postId: String(data!.id), actorId: user.id, tmdbId: general ? 0 : tmdbId, mediaType, title: general ? null : input.title?.slice(0, 200) || null, text: body, mentions: named, parentId, hasSpoiler: input.hasSpoiler === true });

  for (const p of talkPaths(tmdbId, mediaType)) revalidatePath(p);
  /* **وتبويبُ «نقاش» يُبطَل معها**: البطاقةُ تحمل عدّاداً ووقتَ آخر
     مشاركة، **فصفحةٌ لا تُبطَل تعرض غرفةً تحرّكت قبل دقيقةٍ ساكنةً.** */
  revalidatePath("/people");

  const who = await replyAuthor(supabase, user.id);
  return { replyId: String(data!.id), createdAt: String(data!.created_at), ...who };
}

/** حذفُ مشاركتي — والردودُ عليها تسقط معها (`on delete cascade`) */
export async function deleteMyTalkPost(input: {
  postId: string;
  tmdbId: number;
  mediaType: MediaType | "general";
}): Promise<void> {
  const postId = uuid(input.postId);
  const general = input.mediaType === "general" && input.tmdbId === 0;
  const tmdbId = general ? 0 : intId(input.tmdbId);
  const mediaType: MediaType | "general" = general ? "general" : asMediaType(input.mediaType as MediaType);

  const { supabase, user } = await requireUser();
  const { error } = await supabase
    .from("title_posts")
    .delete()
    .match({ id: postId, user_id: user.id });
  if (error) fail(error);

  for (const p of talkPaths(tmdbId, mediaType)) revalidatePath(p);
  revalidatePath("/people");
}

/** صامتٌ بلا عدّاد، والإخفاءُ عند العاشر في مُشغِّل SQL لا هنا */
export async function reportTalkPost(input: {
  postId: string;
  reason?: string;
}): Promise<void> {
  const postId = uuid(input.postId);
  const { supabase, user } = await requireUser("report", 10, 60_000);
  const reason = (input.reason ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
  const { error } = await supabase.from("title_post_reports").upsert(
    { post_id: postId, reporter_id: user.id, reason: reason || null },
    { onConflict: "post_id,reporter_id", ignoreDuplicates: true },
  );
  if (error) fail(error);
}

/**
 * حذفُ ردّي — والسياسةُ تمنع حذفَ ردِّ غيري، فلا فحصَ قبل الكتابة.
 *
 * والردودُ عليه تُحذف معه (`on delete cascade`): خيطٌ رأسُه محذوفٌ
 * وأطرافُه باقيةٌ يقرأ كحوارٍ مع فراغ.
 */
export async function deleteMyReply(input: {
  replyId: string;
  tmdbId: number;
  mediaType: MediaType;
}): Promise<void> {
  const replyId = uuid(input.replyId);
  const tmdbId = intId(input.tmdbId);
  const mediaType = asMediaType(input.mediaType);

  const { supabase, user } = await requireUser();
  const { error } = await supabase
    .from("review_replies")
    .delete()
    .match({ id: replyId, user_id: user.id });
  if (error) fail(error);

  for (const p of talkPaths(tmdbId, mediaType)) revalidatePath(p);
}

/** 🆕 T807 — «احذف ردّي» على مراجعة حلقة — الملكيّةُ في المطابقة نفسِها كأخيه `deleteMyReply` */
export async function deleteMyEpisodeReply(input: { replyId: string }): Promise<void> {
  const replyId = uuid(input.replyId);
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from("episode_review_replies").delete().match({ id: replyId, user_id: user.id });
  if (error) fail(error);
}

/** 🆕 T807 — الإبلاغُ عن ردٍّ على مراجعة حلقة — توأمُ `reportReply` في جدوله (`episode_reply_reports`) */
export async function reportEpisodeReply(input: { replyId: string; reason?: string }): Promise<void> {
  const replyId = uuid(input.replyId);
  const { supabase, user } = await requireUser("report", 10, 60_000);
  const reason = (input.reason ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
  const { error } = await supabase.from("episode_reply_reports").upsert(
    { reply_id: replyId, reporter_id: user.id, reason: reason || null },
    { onConflict: "reply_id,reporter_id", ignoreDuplicates: true },
  );
  if (error) fail(error);
}

/**
 * الإبلاغُ عن ردّ — توأمُ `reportReview` بحرفيّته: صامتٌ، لا يعود
 * بعدّاد، والإخفاءُ عند العاشر في مُشغِّل SQL لا هنا. وتكرارُه بلا أثر
 * (المفتاحُ الأساسي + `ignoreDuplicates`).
 */
export async function reportReply(input: { replyId: string; reason?: string }): Promise<void> {
  const replyId = uuid(input.replyId);
  const { supabase, user } = await requireUser("report", 10, 60_000);

  const reason = (input.reason ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
  const { error } = await supabase.from("reply_reports").upsert(
    { reply_id: replyId, reporter_id: user.id, reason: reason || null },
    { onConflict: "reply_id,reporter_id", ignoreDuplicates: true },
  );
  if (error) fail(error);
}


// ============================================================
//  التوثيق (157_verification_requests.sql · D-775)
// ============================================================

/** حالةُ الأهليّة كما تحسبها القاعدة — **لا تُحسب في الواجهة أبداً** */
export interface VerifyEligibility {
  complete: boolean;
  active: boolean;
  activeDays: number;
  needDays: number;
  clean: boolean;
  verified: boolean;
  eligible: boolean;
}

export type VerifyStatus = "pending" | "more_info" | "approved" | "rejected";

export interface VerifyState {
  status: VerifyStatus | null;
  kind: "person" | "org" | "media" | null;
  note: string | null;
  createdAt: string | null;
  decidedAt: string | null;
  nextApplyAt: string | null;
  canApply: boolean;
}

export interface LinkedProvider {
  provider: string;
  handle: string | null;
}

/**
 * 🆕 **قراءةُ شاشة التوثيق كاملةً في موجةٍ واحدة** (D-775).
 *
 * **ثلاثةُ نداءاتٍ متوازيةٍ لا متسلسلة** — والشاشةُ لا تُرسم قبل أبطئها
 * على كلّ حال، **فتسلسلُها يجمع أزمنتَها بلا فائدة** (عُرفُ D-470).
 * ⚠️ **والفشلُ يعني «غيرُ مؤهَّل» لا صفحةً مكسورة**: الأهليّةُ حارسٌ،
 * **وحارسٌ ينهار مفتوحاً أسوأُ من حارسٍ ينهار مغلقاً.**
 */
export async function getVerificationScreen(): Promise<{
  eligibility: VerifyEligibility;
  state: VerifyState;
  providers: LinkedProvider[];
}> {
  const closed: VerifyEligibility = {
    complete: false, active: false, activeDays: 0, needDays: 3,
    clean: false, verified: false, eligible: false,
  };
  const noState: VerifyState = {
    status: null, kind: null, note: null, createdAt: null,
    decidedAt: null, nextApplyAt: null, canApply: false,
  };
  try {
    const { supabase } = await requireUser("verify", 30, 60_000);
    const [e, s, p] = await Promise.all([
      supabase.rpc("verification_eligibility"),
      supabase.rpc("my_verification_state"),
      supabase.rpc("linked_providers"),
    ]);
    const ej = (e.data ?? {}) as Record<string, unknown>;
    const sj = (s.data ?? {}) as Record<string, unknown>;
    return {
      eligibility: {
        complete: !!ej.complete,
        active: !!ej.active,
        activeDays: Number(ej.activeDays ?? 0),
        needDays: Number(ej.needDays ?? 3),
        clean: !!ej.clean,
        verified: !!ej.verified,
        eligible: !!ej.eligible,
      },
      state: {
        status: (sj.status as VerifyStatus | null) ?? null,
        kind: (sj.kind as VerifyState["kind"]) ?? null,
        note: (sj.note as string | null) ?? null,
        createdAt: (sj.createdAt as string | null) ?? null,
        decidedAt: (sj.decidedAt as string | null) ?? null,
        nextApplyAt: (sj.nextApplyAt as string | null) ?? null,
        canApply: !!sj.canApply,
      },
      providers: ((p.data ?? []) as { provider: string; handle: string | null }[]).map((r) => ({
        provider: String(r.provider),
        handle: r.handle ?? null,
      })),
    };
  } catch {
    return { eligibility: closed, state: noState, providers: [] };
  }
}

/**
 * 🆕 **تقديمُ طلب التوثيق** (D-775).
 *
 * ⚠️ **ولا حارسَ أهليّةٍ هنا**: هو في جسم الدالّة (D-011) — **والواجهةُ
 * تُخفي الزرَّ، والقاعدةُ تمنع الطلب**، فمن نادى الفعلَ بلا شاشةٍ ارتدّ.
 * **والروابطُ تُنقّى قبل الإرسال**: `https` وحدَها وستّةٌ بحدٍّ أقصى —
 * **وحقلٌ حرٌّ يصل المراجعَ كما وصل يصير باباً لما ليس رابطاً.**
 */
export async function requestVerification(input: {
  kind: string;
  links: string[];
  website: string;
  sources: string;
  reason: string;
}) {
  const { supabase } = await requireUser("verify", 5, 60_000);
  const kind = ["person", "org", "media"].includes(input.kind) ? input.kind : "person";
  const links = (input.links ?? [])
    .map((l) => String(l ?? "").trim().slice(0, 300))
    .filter((l) => /^https:\/\/.+\..+/.test(l))
    .slice(0, 6);
  const website = String(input.website ?? "").trim().slice(0, 300);
  const reason = String(input.reason ?? "").trim().slice(0, 600);
  if (reason.length < 10) {
    throw new Error("اكتب سببَ الطلب بجملةٍ واضحة / Give a clear reason");
  }
  const { error } = await supabase.rpc("request_verification", {
    p_kind: kind,
    p_links: links,
    p_website: /^https:\/\/.+\..+/.test(website) ? website : null,
    p_sources: String(input.sources ?? "").trim().slice(0, 600) || null,
    p_reason: reason,
  });
  if (error) {
    /* **ورسالةُ القاعدة لا تُعرض كما هي**: `not eligible` ليست جملةً
       لقارئ. **والحالاتُ الثلاثُ تُترجم، وما عداها رسالةٌ عامّة.** */
    const m = error.message || "";
    if (m.includes("not eligible"))
      throw new Error("لم تكتمل الشروط بعد / Requirements not met yet");
    if (m.includes("cannot apply"))
      throw new Error("لا يمكن التقديم الآن / You cannot apply right now");
    throw new Error("تعذّر إرسال الطلب — حاول مجدداً / Could not submit, try again");
  }
  revalidatePath("/profile/settings/verify");
}

/** 🆕 طابورُ المراجعة — **الحارسُ في جسم الدالّة، والصفحةُ تُخفي لا تمنع** */
export async function adminVerificationQueue() {
  const { supabase } = await requireUser("adminverify", 60, 60_000);
  const { data, error } = await supabase.rpc("admin_verification_queue");
  if (error) return [];
  return (data ?? []) as {
    id: string;
    user_id: string;
    kind: "person" | "org" | "media";
    status: VerifyStatus;
    links: string[];
    website: string | null;
    sources: string | null;
    reason: string;
    proven: { provider: string; handle: string | null }[];
    created_at: string;
    note: string | null;
  }[];
}

/**
 * 🆕 **القرار** (D-775) — **وهو الطريقُ الوحيدُ إلى ختم التوثيق**:
 * لا منحةَ كتابةٍ على `profiles.verified_at` لأحد (الهجرة ١٥٦)،
 * **فالختمُ لا يُنال إلّا من مراجعٍ إنسان.**
 */
export async function adminDecideVerification(
  id: string,
  decision: "approved" | "rejected" | "more_info",
  note: string,
) {
  const { supabase } = await requireUser("adminverify", 30, 60_000);
  const { error } = await supabase.rpc("admin_decide_verification", {
    p_id: uuid(id),
    p_decision: decision,
    p_note: String(note ?? "").trim().slice(0, 400) || null,
  });
  if (error) throw new Error("تعذّر تنفيذ القرار / Could not apply the decision");
  revalidatePath("/admin/verify");
}

/**
 * 🆕 **إيقافُ حسابٍ وفكُّه** (D-901) — طلبُ أحمد: «أقدر أوقف حساب أي شخص».
 *
 * **الفعلُ كلُّه في القاعدة**: منعُ الدخول (`banned_until` + مسحُ رموز
 * التجديد، **وإلّا بقي الموقوفُ داخلاً ساعة**) وإخفاءُ المحتوى (البوّابةُ
 * `can_view_profile` + قلبُ المنشورات والقوائم) وكتابةُ `admin_audit`.
 * **وهذه القشرةُ تنقل الطلبَ لا أكثر** — الحارسُ `am_admin()` في جسم
 * الدالّة (D-011)، **والسببُ إلزاميٌّ هناك لا هنا** فلا تُخدع الواجهةُ
 * بنداءٍ مباشر.
 */
export async function adminSuspendUser(userId: string, reason: string) {
  userId = uuid(userId);
  const { supabase } = await requireUser("admin", 30, 60_000);
  const { error } = await supabase.rpc("admin_suspend_user", {
    p_user: userId,
    p_reason: String(reason ?? "").slice(0, 300),
  });
  if (error) throw new Error(error.message.slice(0, 160));
  revalidatePath("/admin/users");
}

export async function adminUnsuspendUser(userId: string) {
  userId = uuid(userId);
  const { supabase } = await requireUser("admin", 30, 60_000);
  const { error } = await supabase.rpc("admin_unsuspend_user", { p_user: userId });
  if (error) throw new Error(error.message.slice(0, 160));
  revalidatePath("/admin/users");
}

/**
 * 🆕 **قرارُ طلب تحويل** (D-901) — قشرةٌ تنقل الطلب، **والحالاتُ تمشي في
 * اتّجاهٍ واحدٍ في جسم الدالّة**: معلَّق → موافَق → مصروف، والرفضُ من
 * المعلَّق وحدَه، **ولا يُنقَض قرارٌ صُرف.**
 */
export async function adminDecidePayout(
  id: string,
  decision: "approved" | "paid" | "rejected",
  note?: string,
) {
  id = uuid(id);
  const { supabase } = await requireUser("admin", 30, 60_000);
  const { error } = await supabase.rpc("admin_decide_payout", {
    p_id: id,
    p_decision: decision,
    p_note: note ? String(note).slice(0, 300) : null,
  });
  if (error) throw new Error(error.message.slice(0, 160));
  revalidatePath("/admin/payouts");
}

/**
 * 🆕 **طلبُ تحويلٍ من الشريك** (D-901) — قشرةٌ تنقل المبلغ، **وكلُّ بوّابةٍ
 * في جسم `request_payout`**: شريكٌ قائم · بياناتٌ مكتملة · ≥ ١٠٠ · ≤ الرصيد ·
 * لا طلبَ معلَّقاً آخر (وفهرسٌ فريدٌ يحرسه حتى لو تسابق طلبان). الرسائلُ
 * الثابتةُ تُترجَم هنا — «حاول مجدداً» تكذب (D-855).
 */
const PAYOUT_ERRORS: Record<string, string> = {
  not_a_partner: "لستَ شريكاً / Not a partner",
  details_incomplete: "أكمل بيانات التحويل أولاً / Complete your payout details first",
  below_minimum: "الحدّ الأدنى ١٠٠ ريال / Minimum is SAR 100",
  insufficient_balance: "الرصيد لا يكفي / Insufficient balance",
  pending_request_exists: "لديك طلب معلّق بالفعل / You already have a pending request",
};

export async function requestPayout(amount: number) {
  const { supabase } = await requireUser("payout", 5, 60_000);
  const n = Number(amount);
  if (!Number.isFinite(n) || n <= 0) throw new Error(PAYOUT_ERRORS.below_minimum);
  const { error } = await supabase.rpc("request_payout", { p_amount: Math.floor(n * 100) / 100 });
  if (error) {
    const key = Object.keys(PAYOUT_ERRORS).find((k) => error.message.includes(k));
    throw new Error(key ? PAYOUT_ERRORS[key] : error.message.slice(0, 120));
  }
  revalidatePath("/profile/settings/invites");
}
