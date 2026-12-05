import { AppState } from "react-native";
import { afterInteractions } from "./afterInteractions";
import { clearDrafts } from "./messages/drafts";
import { dehydrate, hydrate, type DehydratedState, type Query } from "@tanstack/react-query";
import { File, Paths } from "expo-file-system";
import { queryClient } from "./api";
import { session } from "./session";
import { currentLocale, webLocale } from "./i18n";

/**
 * ====== كاشُ الاستعلامات يعيش بين فتحتين — D-1026 (Phase 11-F · F2) ======
 *
 * **لماذا**: كلُّ إقلاعٍ بارد كان يفتح «المكتبة» على هيكلٍ رماديّ وينتظر الشبكة، مع أنّ
 * ما سيُعرض هو ما عُرض أمس بفارق حلقة. الآن آخرُ ردٍّ ناجحٍ يُكتب في ملفٍّ واحد ويُعاد عند
 * الإقلاع: الشاشةُ ترسم فوراً ثمّ تجدّد نفسَها في الخلفيّة (البياناتُ تعود «قديمة» بطابعها
 * الزمنيّ فيُعاد جلبُها — لا قاعدةَ تجديدٍ ثانية).
 *
 * 🔑 **`dehydrate`/`hydrate` من `react-query` نفسِها فوق `expo-file-system` المثبَّتة** — بلا
 * `persist-client` ولا AsyncStorage/MMKV: تبعيّةٌ أصليّةٌ جديدة بناءٌ جديد، وحزمتان لعملِ ستّين
 * سطراً ثمنٌ بلا مقابل. و`hydrate` لا تكتب فوق بياناتٍ أحدث في الذاكرة، فلا سباقَ مع جلبٍ سبقها.
 *
 * 🔑 **أربعُ عائلاتٍ لا غير**: `me:library` · `discover:view` · `discover:rail` · `discover:personal`
 * — **وبلا فلتر** (المفتاحُ الأخيرُ فارغ): صفوفُ الفلاتر لا حدَّ لعددها. (و«من أنا» منذ T634 · وصفحاتُ الأعمال — آخرُ ثلاثين
 *   بمواسمها — منذ D-1118.)
 *
 * 🔴 **حسابٌ آخر لا يرى هذا الكاش أبداً**:
 *  ١ · الملفُّ يحمل `sub` صاحبه (من الرمز) ونسخةَ العقد (D-1091) ولغتَه وعمرَه (٧ أيام) — اختلافُ
 *      أيٍّ منها عند القراءة ⇒ يُحذف ولا يُقرأ.
 *  ٢ · الخروجُ (`session.signOut`: رسالةُ `session:clear` من الصفحة، أو عنوانُ `/auth/signout`
 *      أو `/login` في الـWebView) ⇒ `queryClient.clear()` وحذفُ الملف **قبل** أن يدخل أحد —
 *      والدخولُ Google وحدَه ويمرُّ بـ`/login` حتماً.
 *  ٣ · وأوّلُ رمزٍ يصل بـ`sub` غيرِ صاحب الملف ⇒ المسحُ نفسُه (حزامٌ ثانٍ).
 *  ⚖️ **`session.clear()` العاديّةُ لا تمسح**: الرمزُ يشيخ كلَّ ساعة ويُمسح بعد خمس دقائق في
 *  الخلفيّة — وهذا ليس خروجاً؛ لو مسحنا معه لما عاش الكاشُ يوماً.
 *  ٤ · تبدّلُ اللغة ⇒ حذفُ الملف وإبطالُ العائلات الأربع فتُجلب بلغتها.
 *  ٥ · 🆕 T349 — وأوّلُ صاحبٍ يصل بعد الخروج ⇒ إبطالُ كلِّ ما في الذاكرة فيُعاد المعروضُ برمزه (ما جُلب بين الخروج وأوّل
 *      رمزٍ للجسر أو للجلسة المملوكة)؛ ورمزُ الخارج نفسُه لا يُرسل أصلاً (`auth.tsx`).
 */
/* 🆕 D-1083 — و`home` و`home:extras`: الرئيسيّةُ الأصليّة صارت شاشةَ الإقلاع (D-1075)، فتُرسم من
   آخر حمولةٍ محفوظة فورَ الفتح ثمّ تتجدّد حين يصل الرمز — بدل هيكلٍ فارغٍ ينتظر الجلسة. الملكيّةُ
   والعمرُ والإصدارُ واللغةُ تُفحص كما لأخواتها، والخروجُ يمسحها معها */
/* 🆕 T634 — **و«من أنا» (`user:me:profile`)** (تسجيلُ أحمد ٢٩ نوفمبر: ضغط صورتَه في الرئيسيّة فلم تنفتح القائمة): كانت خارجَ
   الملفّ، فكلُّ إقلاعٍ — وكلُّ إعادةِ تحميلٍ لتحديثٍ يصل، وهي تمسح رمزَ الوصول — يرسم الرئيسيّةَ وصورتَها من الملفّ، و«من أنا»
   تنتظر رمزاً ثمّ الشبكة؛ و`DrawerHost` لا يرسم شيئاً بلاها والسحبةُ معطّلةٌ معها، فالصورةُ تُضغط ولا شيء. الآن تعود مع الملفّ
   فتجهز القائمةُ مع أوّل إطار، ثمّ تتجدّد حين يصل الرمز كأخواتها. الحمايةُ نفسُها: صاحبُ الملفّ (`sub`) وعمرُه ولغتُه، والخروجُ
   يمسحها (`forgetCache`). ⚠️ **عقدُ `Me` صار محفوظاً**: حقلٌ يُضاف لا يضرّ (يغيب حتّى التجديد)، أمّا حقلٌ يُحذف أو يتبدّل
   معناه ⇒ ارفع `CACHE_SCHEMA`. عائلةٌ جديدةٌ لا عقدٌ تغيّر، فلا يُرفع الآن */
const FAMILIES = new Set(["me:library", "discover:view", "discover:rail", "discover:personal", "home", "home:extras", "discover:trailers", "discover:lists", "community", "me:messages", "me:stats", "me:activity", "user:me:profile", "me:calendar", "me:links"]);
/* 🆕 المهمّة ٦٧٤ (فحصُ السلاسة، ١ ديسمبر) — و`me:links` (حالُ «الربط»، المفتاحُ الجذر وحدَه — لا قوائمُ «ما أُضيف» تحته): الصفحةُ
   كانت تنتظر في كلِّ فتحٍ بارد مساراً يعدّ أعمالَ كلِّ مصدرٍ في المكتبة ويسأل TMDB؛ الآن تُرسم من آخر حالٍ ثمّ تتجدّد كأخواتها
   (الشاشاتُ المحفوظةُ تُفتح بـ٥٠–٩٠ms مقابل ~١ث من الشبكة: `profile.open` · `stats.open` · `community.open`). عائلةٌ جديدةٌ لا عقدٌ
   تغيّر، فلا يُرفع `CACHE_SCHEMA` — ⚠️ لكنّ عقدَ `DeviceLinksState` صار محفوظاً: حقلٌ يُحذف أو يتبدّل معناه ⇒ ارفعه */
/* 🆕 T643 — و`me:calendar` (أحمد ٢٩ نوفمبر: «فيها ثقل وقت الفتح و التنقل»): التقويمُ يُرسم من آخر أشهرٍ محفوظة ثمّ يتجدّد، والأشهرُ
   التي جُلبت مسبقاً في الخلفيّة تُحفظ معه. عائلةٌ جديدةٌ لا عقدٌ تغيّر، فلا يُرفع `CACHE_SCHEMA` */
/* D-1091 — **سبعةُ أيام لا يوم، ونسخةُ العقد لا نسخةُ التطبيق** (أحمد: الفتحُ الأوّل بعد كلِّ تحديثٍ
   يعود دوّامةً): كان الملفُّ يُرفض إن اختلف `app.json` أو مضى يوم — فكلُّ إصدارٍ (وهي شبهُ يوميّة) يعيد
   الهيكلَ الفارغ. الهيكلُ لا يتغيّر بتغيّر الإصدار بل بتغيّر **عقود** الحمولات المحفوظة؛ فالمفتاحُ
   الآن `CACHE_SCHEMA` **ويُرفع باليد** مع أيِّ تغييرٍ في عقود `home` · `home:extras` · `me:library` ·
   `discover:*` (`src/core/contracts`). والبياناتُ تعود «قديمة» بطابعها فتُجلب من جديد فوراً كما كانت. */
/* 🆕 M4-fix — و`me:messages`: «الرسائل» تُرسم من آخر صندوقٍ محفوظ فورَ الفتح ثمّ تتجدّد حين يصل الرمز (تسجيلُ أحمد:
   ستُّ ثوانٍ دوّامةً بعد إقلاعٍ بارد) — عائلةٌ جديدةٌ لا عقدٌ تغيّر، فلا يُرفع `CACHE_SCHEMA` */
/* 🆕 D-1215 — و`me:stats` (المدياتُ الثلاثة): أوّلُ فتحٍ لـ«الإحصائيات» بعد إقلاعٍ بارد كان ينتظر الخادمَ يحسب المكتبةَ كلَّها
   (قياسُ جوال خالد: ٥٦١–١٠٢٠ms، والمحفوظُ ١٠٨–١٣١) — الآن يُرسم من آخر أرقامٍ ثمّ يتجدّد. عائلةٌ جديدةٌ لا عقدٌ تغيّر، فلا يُرفع `CACHE_SCHEMA` */
/* 🆕 D-1216 — و`me:activity` للسبب نفسِه (طلبُ أحمد: «سوّ نفس الشيء في النشاط»): السجلُّ كلُّه بلا سقف (D-710) يُحسب في الخادم
   عند كلِّ فتحٍ بارد — الآن يُرسم من آخر سجلٍّ محفوظ ثمّ يتجدّد. عائلةٌ جديدةٌ لا عقدٌ تغيّر، فلا يُرفع `CACHE_SCHEMA` */
const CACHE_SCHEMA = "2026-09-24";
const MAX_AGE_MS = 7 * 24 * 60 * 60_000;
/* ⚖️ مراجعةُ ما قبل الرفع (D-1026): الكتابةُ `dehydrate` + `JSON.stringify` لمكتبةٍ كاملة + كتابةُ ملفٍّ
   **متزامنة** على خيط JS. بخنقِ ثانيةٍ واحدة كانت تقع مرّتين أو ثلاثاً **في أثناء فتح «اكتشف»** (صفوفُه
   تصل تباعاً) والإصبعُ يمرّر — والحزمةُ كلُّها لأجل السلاسة. فصارت: **هدوءٌ ٤ ثوانٍ بعد
   آخر وصول** (وسقفٌ ٢٠ ثانية كي لا تؤجَّل إلى الأبد)، **وبعد انتهاء الإيماءات والحركات**، وفوراً
   عند نزول التطبيق إلى الخلفيّة — وهي اللحظةُ التي يهمّ فيها الملفُّ فعلاً. */
const WRITE_QUIET_MS = 4_000;
const WRITE_MAX_WAIT_MS = 20_000;

type Stored = { v: string; sub: string; locale: string; at: number; state: DehydratedState };

const file = () => new File(Paths.document, "query-cache.json");

/** صاحبُ الكاش الذي في الذاكرة الآن — من ملفٍّ أُعيد، أو من أوّل رمز */
let owner: string | null = null;
let writeTimer: ReturnType<typeof setTimeout> | null = null;
let dirtySince = 0;

/* 🆕 D-1118 — **صفحاتُ الأعمال ومواسمُها تُحفظ، آخرُ ثلاثين عملاً فُتح لا كلُّها** (أحمد: «التحميل بطيء إذا دخلت
   البوستر… وظهور السيزون»): كانت خارج الملفّ عمداً («لا صفحاتِ أعمال») خشيةَ أن يكبر بلا سقف — **والسقفُ يحلّ
   ذلك**. الفتحُ الثاني لعملٍ فُتح أمس يرسم فوراً ثمّ يتجدّد كأخواته، والموسمُ المفتوحُ يبدأ جلبُه مع الصفحة لا بعدها.
   الموسمُ بتقييمات IMDb (`r`) لا يُحفظ — رحلةٌ اختياريّة. ⚠️ عقدُ `title`/`season` صار محفوظاً: غيّره ⇒ ارفع `CACHE_SCHEMA`. */
const TITLES_KEPT = 30;
let keptTitles = new Set<string>();

function pickRecentTitles() {
  const latest = new Map<string, number>();
  for (const q of queryClient.getQueryCache().getAll()) {
    const k = q.queryKey[0];
    if (typeof k !== "string" || !k.startsWith("title:") || q.state.status !== "success") continue;
    latest.set(k, Math.max(latest.get(k) ?? 0, q.state.dataUpdatedAt));
  }
  keptTitles = new Set([...latest.entries()].sort((a, b) => b[1] - a[1]).slice(0, TITLES_KEPT).map(([k]) => k));
}

/* 🆕 A-56 (المدقّق ١١–١٤ نوفمبر) — **تحديثٌ فشل لا يمحو آخرَ حمولةٍ سليمة**: كان الشرطُ `success` وحدَه، وجلبٌ عند العودة
   يفشل (الرمزُ يتجدّد · لا شبكة) يترك الاستعلامَ `error` ومعه بياناتُه — الشاشةُ ما زالت ترسمها، لكنّ كتابةَ النزول إلى
   الخلفيّة تُسقطها من الملفّ. فالإقلاعُ التالي يفتح الرئيسيّةَ بلا كاش (`home.open … cached=0`) وينتظر الشبكةَ ٢–٣ث، و«اكتشف»
   في الملفّ نفسِه تُرسم فوراً (١٤ من ٢٢ فتحةً باردة في أسبوعين). الآن ما معه بياناتٌ يُحفظ بآخر بياناته (`asLastGood`) */
function hasData(q: Query): boolean {
  return q.state.status === "success" || (q.state.status === "error" && q.state.data !== undefined);
}

/**
 * 🆕 T663 — **ملفُّ صاحب الحساب يُحفظ مع أخواته** (تسجيلُ أحمد ٣٠ نوفمبر: ضغط «الملف الشخصي» من القائمة فانتظر هيكلاً
 * ~٣ث). أرقامُ ٧ أيّام: فتحُ الملفّ من الكاش وسيطُه ٠٫٠٩ث، ومن الشبكة ١٫٠ث وخُمسُ عُشرِه فوق ٤٫٥ث — والتسخينُ (D-1238)
 * يعيش في الذاكرة وحدَها، فكلُّ إقلاعٍ وكلُّ تحديثٍ هوائيٍّ يبدأ بلاه. الآن يعود مع الملفّ فيُرسم من آخر نسخةٍ فوراً ثمّ
 * يتجدّد (`staleTime` دقيقة). **ملفّي أنا وحدَه**: ملفّاتُ غيري تحمل علاقتي بهم وتكبر بلا حدّ. الحمايةُ نفسُها: صاحبُ
 * الملفّ (`sub`) وعمرُه ولغتُه، والخروجُ يمسحه. ⚠️ عقدُ `ProfilePayload` صار محفوظاً: حقلٌ يُحذف أو يتبدّل معناه ⇒ `CACHE_SCHEMA`.
 */
let ownProfile: string | null = null;
/**
 * **اسمُ صاحب الحساب من «من أنا» وحدَها** (`user:me:profile`، وهي محفوظةٌ فتعود مع الملفّ) — لا من أيِّ منادٍ: فتحُ ملفِّ
 * غيري يسخّنه بالباب نفسِه (`warmProfile`)، ومفتاحٌ يأتي من هناك كان سيحفظ ملفَّه هو ويُسقط ملفّي (المراجعةُ الخارجيّة).
 * وحين يُعرف المفتاحُ أوّلَ مرّةٍ أو يتبدّل: عمرُه في الذاكرة عمرُ الملفّ — والاستعلامُ العائدُ من الملفّ بُني قبل أن
 * يُعرف الاسمُ فأخذ الثلاثين دقيقة، فيُمدّ هنا.
 */
function ownProfileKey(): string | null {
  const me = queryClient.getQueryData<{ username?: string | null }>(["user:me:profile"]);
  const key = me?.username ? `profile:${me.username.toLowerCase()}` : null;
  if (key && key !== ownProfile) {
    queryClient.setQueryDefaults([key], { gcTime: MAX_AGE_MS });
    const q = queryClient.getQueryCache().find({ queryKey: [key], exact: true });
    if (q) q.setOptions({ ...q.options, gcTime: MAX_AGE_MS });
  }
  ownProfile = key;
  return key;
}

function persistable(q: Query, checkKept = true): boolean {
  const key = q.queryKey;
  if (!hasData(q) || typeof key[0] !== "string") return false;
  /* ملفّي أنا، **ومكتملاً**: حمولةٌ خفيفةٌ في الملفّ يقرؤها تطبيقٌ أقدمُ (تراجعُ تحديثٍ هوائيّ) «لا نشاط» حتّى يتجدّد */
  if (key[0].startsWith("profile:")) return key.length === 1 && key[0] === ownProfileKey() && !(q.state.data as { partial?: unknown } | undefined)?.partial;
  if (key[0].startsWith("title:")) {
    if (checkKept && !keptTitles.has(key[0])) return false;
    /* `[title:k:id]` الصفحة · `[title:tv:id, "season", n, ""]` الموسمُ بلا تقييمات — لا الإضافاتُ ولا المجتمع */
    return key.length === 1 || (key[1] === "season" && key[3] === "");
  }
  if (!FAMILIES.has(key[0])) return false;
  /* `discover:rail` ⇒ [_, tab, key, bq] · `discover:personal` ⇒ [_, tab, bq] — الفلترُ لا يُحفظ */
  if (key[0] === "discover:rail") return key[3] === "";
  if (key[0] === "discover:personal") return key[2] === "";
  if (key[0] === "me:links") return key.length === 1;
  /* 🆕 T781 — شهرٌ خرج بلا اقتراحاتٍ لأنّ الخادمَ تأخّر (`suggest_late`) لا يُحفظ: الإقلاعُ التالي كان سيرسمه ناقصاً */
  if (key[0] === "me:calendar") return !(q.state.data as { suggest_late?: unknown } | undefined)?.suggest_late;
  return true;
}

/** `sub` من حمولة الرمز — يُقرأ ولا يُتحقَّق: الخادمُ هو من يتحقّق، وهنا مفتاحُ ملكيّةٍ لا صلاحيّة */
function subOf(token: string | null): string | null {
  if (!token) return null;
  try {
    const b64 = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const json = JSON.parse(globalThis.atob(b64)) as { sub?: unknown };
    return typeof json.sub === "string" ? json.sub : null;
  } catch {
    return null;
  }
}

function dropFile() {
  try {
    const f = file();
    if (f.exists) f.delete();
  } catch {
    /* ملفٌّ لم يُحذف يُرفض عند القراءة بصاحبه وعمره */
  }
}

export function forgetCache() {
  if (writeTimer) clearTimeout(writeTimer);
  writeTimer = null;
  dirtySince = 0;
  owner = null;
  ownProfile = null;
  queryClient.clear();
  dropFile();
  /* T752 — ومسوّداتُ الرسائل غير المرسلة (ذاكرةٌ لا قرص) */
  clearDrafts();
}

/**
 * 🆕 V-B (D-1356) — **شاشةٌ سقطت مرّتين: الحمولاتُ نفسُها مشتبهٌ بها** (`ErrorBoundary.retry`). الملفُّ يُحذف كي لا يعيدها
 * الإقلاعُ القادم، والاستعلاماتُ تعود إلى أوّلها فتُجلب من جديد — وما يُجلب يُكتب ملفّاً جديداً كعادته.
 * ⚖️ **`resetQueries` لا `forgetCache`**: `clear()` ينزع الاستعلاماتِ من تحت شاشاتٍ ما زالت مركَّبة (بقيّةُ التبويبات) فلا
 * تُبلَّغ ولا تُجلب؛ ذاك طريقُ الخروج حيث لا شاشةَ تبقى. والصاحبُ (`owner`) لم يتبدّل فلا يُمسّ.
 * ⚖️ **و«من أنا» خارجه**: تصفيرُه يرمش الثيمَ والترويسةَ في كلِّ شاشة. (منذ T634 صارت في الملفّ؛ حذفُ الملفّ هنا يُسقطها منه حتّى
 *    الكتابةِ التالية — وهي تكتب الكاشَ كلَّه، فتعود «من أنا» معها من الذاكرة.)
 */
export function dropAfterCrash() {
  if (writeTimer) clearTimeout(writeTimer);
  writeTimer = null;
  dirtySince = 0;
  dropFile();
  void queryClient.resetQueries({ predicate: (q) => q.queryKey[0] !== "user:me:profile" });
}

/** A-56 — ما فشل تحديثُه الأخير يُكتب نجاحاً بآخر بياناته وطابعِها القديم: يُعاد عند الإقلاع «قديماً» فيُجلب كأخواته،
 *  ولا يحمل خطأً (ولا كائنَ خطأٍ لا يُسلسَل) إلى الفتحة التالية */
function asLastGood(state: DehydratedState): DehydratedState {
  return {
    ...state,
    queries: state.queries.map((q) =>
      q.state.status === "error" ? { ...q, state: { ...q.state, status: "success", error: null, fetchFailureCount: 0, fetchFailureReason: null } } : q,
    ),
  };
}

/** 🆕 A-56 — حالُ الملفّ لحظةَ السؤال (تقرؤه `home.open`): ٠ لا ملفّ · ١ أُعيد · ٢ ما زال يُقرأ.
 *  🆕 A-69 (المدقّق ١٩ نوفمبر، أحمد «٢ أ») — **وسببُ الرفض بدل صفرٍ واحد**: الرئيسيّةُ الباردةُ على آيفون فُتحت بلا ملفٍّ ١٣ مرّةً
 *  بعد R228 (أندرويد مرّتين) والصفرُ يجمع أسباباً: ٣ رُفض لقِدَمه أو نسخته · ٤ لصاحبٍ آخر · ٥ تعذّرت قراءتُه · ٦ لغتُه غيرُ لغة التطبيق */
type FileState = 0 | 1 | 2 | 3 | 4 | 5 | 6;
let fileState: FileState = 2;
export function cacheFileState(): FileState {
  return fileState;
}

function writeNow() {
  if (writeTimer) clearTimeout(writeTimer);
  writeTimer = null;
  if (!owner || !dirtySince) return;
  dirtySince = 0;
  try {
    pickRecentTitles();
    const state = asLastGood(dehydrate(queryClient, { shouldDehydrateQuery: (q) => persistable(q) }));
    const body: Stored = { v: CACHE_SCHEMA, sub: owner, locale: currentLocale(), at: Date.now(), state };
    const f = file();
    if (!f.exists) f.create();
    f.write(JSON.stringify(body));
  } catch {
    /* كتابةٌ ضاعت تعني هيكلاً رماديّاً في الفتح القادم — كما كان قبل F2 */
  }
}

let started = false;
/** يُنادى مرّةً من الجذر قبل أوّل شاشة: يعيد الملفَّ إن صحّ، ثمّ يبدأ الحفظ */
export function startCachePersist() {
  if (started) return;
  started = true;

  /* العائلاتُ المحفوظة تعيش في الذاكرة بقدر ما تعيش في الملفّ — وإلّا جُمعت بعد خمس دقائق من
     مغادرة شاشتها فخرجت من الكتابة التالية */
  for (const fam of FAMILIES) queryClient.setQueryDefaults([fam], { gcTime: MAX_AGE_MS });

  void (async () => {
    try {
      const f = file();
      if (!f.exists) {
        fileState = 0;
        return;
      }
      const s = JSON.parse(await f.text()) as Partial<Stored>;
      const ok = s.v === CACHE_SCHEMA && s.locale === currentLocale() && typeof s.sub === "string" && typeof s.at === "number" && Date.now() - s.at <= MAX_AGE_MS && !!s.state;
      /* رمزٌ وصل قبل انتهاء القراءة يحسم الملكيّةَ هنا لا بعدها */
      if (!ok || (owner !== null && owner !== s.sub)) {
        fileState = s.locale !== currentLocale() && s.v === CACHE_SCHEMA ? 6 : !ok ? 3 : 4;
        dropFile();
        return;
      }
      owner = s.sub as string;
      hydrate(queryClient, s.state as DehydratedState);
      ownProfileKey(); // 🆕 T663 — ملفّي العائدُ من الملفّ يأخذ عمرَه الآن وقد عُرف اسمي
      fileState = 1;
    } catch {
      fileState = 5;
      dropFile();
    }
  })();

  /* 🆕 T349 — **أوّلُ صاحبٍ بعد الخروج يُعاد له ما في الذاكرة** (تسجيلاتُ خالد: خطّةُ الحساب السابق في القائمة الجانبيّة).
     المسحُ يقع لحظةَ الخروج، وما جُلب بعده وقبل أوّل رمزٍ للجسر أو للجلسة المملوكة لا يُطلب ثانيةً بنفسه: زائراً (ردٌّ ناجحٌ
     يبقى «حديثاً» دقيقة)، أو مرفوضاً بـ401 (خطأٌ يبقى حتّى يُطلب)، أو برمز الدخول الأصليّ الجديد قبل أن يُسكّ رمزُ التطبيق
     (هويّتُه صحيحة ويُجلب مرّةً أخرى فقط). هذا ما يُبطل هنا. أمّا ما كان في الطريق ساعةَ الخروج فـ`clear()` يُلغيه بصمت
     (`remove` ⇒ `destroy`) فلا يصل ردُّه الكاش، ورمزُ الخارج لا يُرسل أصلاً (`auth.tsx`). يُعاد المركَّبُ وحدَه (`active`)،
     والباقي يُوسم قديماً فيُجلب حين يُفتح. */
  let afterSignOut = false;
  session.subscribe(() => {
    const sub = subOf(session.get());
    if (!sub) return;
    if (owner !== null && owner !== sub) forgetCache();
    const fresh = owner === null && afterSignOut;
    owner = sub;
    if (fresh) {
      afterSignOut = false;
      void queryClient.invalidateQueries();
    }
  });
  session.onSignOut(() => {
    forgetCache();
    afterSignOut = true;
  });

  webLocale.subscribe(() => {
    dropFile();
    for (const fam of FAMILIES) void queryClient.invalidateQueries({ queryKey: [fam] });
  });

  queryClient.getQueryCache().subscribe((e) => {
    /* الثلاثون تُحسب عند الكتابة؛ هنا يكفي أن يكون الشكلُ محفوظاً — عملٌ فُتح للتوّ هو أحدثُها */
    if (e.type !== "updated" || e.action.type !== "success" || !persistable(e.query, false)) return;
    const now = Date.now();
    if (!dirtySince) dirtySince = now;
    if (writeTimer) clearTimeout(writeTimer);
    const wait = Math.max(0, Math.min(WRITE_QUIET_MS, dirtySince + WRITE_MAX_WAIT_MS - now));
    writeTimer = setTimeout(() => {
      writeTimer = null;
      afterInteractions(writeNow);
    }, wait);
  });

  AppState.addEventListener("change", (st) => {
    if (st !== "active") writeNow();
  });
}
