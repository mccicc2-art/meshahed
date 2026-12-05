import "server-only";
/* 🆕 T786 — `cache` الذي يعمل في مسارات الـAPI أيضاً (`requestCache.ts`)؛ خارجها هو `cache` من React نفسُه */
import { cache } from "@/lib/requestCache";
import { unstable_cache } from "next/cache";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { workKey } from "@/core/loopzNames";

/**
 * 🆕 **الأسماءُ العربيّةُ الرسميّة للأعمال** — قرارُ أحمد ١ ديسمبر ٢٠٢٦ («١ أ ٢ أ»): العملُ الأجنبيُّ يظهر في
 * الواجهة العربيّة باسمه كما تكتبه منصّتُه (ديزني+، نتفليكس…) متى سجّلناه، وإلّا يبقى الإنجليزيّ (D-1266).
 * الصفوفُ في `title_aliases` بنوع `official` (الهجرة ٢٨٧)، والسياسةُ القائمة لا تُخرج إلّا الموثَّق.
 *
 * ================= لماذا الجدولُ كلُّه لا استعلامٌ لكلِّ بطاقة =================
 *
 * هذه الخريطةُ تُقرأ في `tmdb()` — أكثرِ مسارٍ تكراراً في الخادم: صفحةٌ واحدةٌ تناديه عشرات المرّات. والأسماءُ
 * تُسجَّل بيدٍ واحدةٍ عملاً عملاً، فالجدولُ صغيرٌ أبداً (مئاتٌ إلى آلاف، عشراتُ الكيلوبايتات). فيُقرأ كلُّه
 * **مرّةً**: مخبَّأً ساعةً في ذاكرة Next المشتركة بين الخوادم، ومرّةً لكلِّ طلبٍ داخلها (`cache`)، وحفظُ اسمٍ من
 * لوحة الإدارة يُبطل الوسمَ فيظهر فوراً. الثمنُ نداءٌ واحدٌ للقاعدة كلَّ ساعةٍ أو كلَّ حفظ — لا كلَّ زيارة.
 *
 * ================= والاستقرارُ قبل الاسم =================
 *
 * الاسمُ الرسميُّ تحسينٌ لا شرطٌ للعرض: الإنجليزيُّ جوابٌ صحيحٌ مكتوب. فلا يجوز أن تُبطئ القاعدةُ صفحةً أو تُسقطها
 * لأجله (D-063):
 * - النداءُ بسقف `READ_BUDGET_MS` لا بسقف القاعدة العامّ (١٥ ث).
 * - فشلٌ ⇒ آخرُ خريطةٍ صالحةٍ في ذاكرة هذا الخادم، أو فارغة — والفشلُ لا يُخبَّأ في Next (يُرمى)، لكنّه يُحفظ هنا
 *   `RETRY_AFTER_MS` فلا يعيد كلُّ نداءٍ لـ`tmdb()` محاولةً على قاعدةٍ متعثّرة.
 * - عميلٌ بلا كوكي (المفتاحُ العامّ): القراءةُ عامّةٌ واحدةٌ للجميع، و`cookies()` ممنوعةٌ داخل `unstable_cache`.
 */

export const OFFICIAL_NAMES_TAG = "official-names";

/** سقفُ نداء القاعدة — أطولُ منه يعني قاعدةً متعثّرة، والصفحةُ لا تنتظرها */
const READ_BUDGET_MS = 1500;
/** السقفُ الكلّيُّ للقراءة: النداءُ وانتظارُ طبقة تخبئة Next معاً (الإشارةُ لا تغطّي الثاني — D-1338) */
const TOTAL_BUDGET_MS = 2000;
/** خريطةٌ قُرئت قبل أقلَّ من هذا تُعطى من ذاكرة الخادم بلا سؤال طبقة التخبئة. لأنّ `tmdb()` يناديها عشراتِ المرّات في
    الطلب، و`cache()` لا يعمل في مسارات الـAPI (طرقُ التطبيق كلُّها) — فبدون هذا تصير قراءةً لطبقة التخبئة لكلِّ نداء.
    الثمن: حفظٌ من لوحة الإدارة يتأخّر حتى ٣٠ ثانية على الخوادم الأخرى (خادمُ الحفظ نفسُه يُبطل الوسم فوراً). */
const FRESH_MS = 30_000;
/** PostgREST يقطع الردَّ عند ألف صفٍّ بصمت (الدرسُ نفسُه في `traktRun.ts`) — فالقراءةُ صفحاتٌ مرتَّبة */
const PAGE = 1000;
/** بعد فشلٍ: لا محاولةَ جديدةَ قبل هذه المدّة (يخدم المحفوظ) */
const RETRY_AFTER_MS = 60_000;
/** سقفٌ دفاعيّ — جدولٌ يتجاوزه ليس ما صُمّمت له هذه القراءة */
const MAX_ROWS = 5000;

const EMPTY: ReadonlyMap<string, string> = new Map();

let lastGood: ReadonlyMap<string, string> | null = null;
let loadedAt = 0;
let failedAt = 0;

/** أزواجُ (مفتاح، اسم) — مصفوفةٌ لا `Map`: ذاكرةُ Next تحفظ JSON */
const load = unstable_cache(
  async (): Promise<[string, string][]> => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) return [];
    const db = createSupabaseClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    /* مهلةٌ واحدةٌ للصفحات كلِّها — لا مهلةٌ لكلِّ صفحة */
    const signal = AbortSignal.timeout(READ_BUDGET_MS);
    const out: [string, string][] = [];
    /* مرتَّبةٌ بمفتاحٍ ثابت: بلا ترتيبٍ قد تختلف الصفوفُ الساقطة بين تحديثٍ وآخر فيتراقص الاسم */
    for (let from = 0; from < MAX_ROWS; from += PAGE) {
      const { data, error } = await db
        .from("title_aliases")
        .select("media_type, tmdb_id, title")
        .eq("locale", "ar")
        .eq("alias_type", "official")
        .order("media_type")
        .order("tmdb_id")
        .range(from, from + PAGE - 1)
        .abortSignal(signal);
      /* الخطأُ يُرمى فلا يُخبَّأ ساعةً كأنّه جواب — قراءةٌ تعثّرت لا تعني «لا أسماء» */
      if (error) throw new Error(`official names: ${error.message}`);
      const rows = (data ?? []) as { media_type: string; tmdb_id: number; title: string }[];
      for (const r of rows) {
        if ((r.media_type === "movie" || r.media_type === "tv") && r.title?.trim()) {
          out.push([workKey(r.media_type, r.tmdb_id), r.title.trim()]);
        }
      }
      if (rows.length < PAGE) break;
    }
    return out;
  },
  ["official-names-1"],
  { revalidate: 3600, tags: [OFFICIAL_NAMES_TAG] },
);

function within<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    p,
    new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("official names: timeout")), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

/**
 * خريطةُ الأسماء الرسميّة بمفتاح `workKey` (`m:<id>` · `t:<id>`). لا ترمي أبداً — الفشلُ خريطةٌ محفوظةٌ أو فارغة.
 *
 * ⚠️ **داخل `unstable_cache` آخر** (مثل `seasonParts.ts`) يتخطّى Next التخبئةَ المتداخلة فتصير قراءةً مباشرة،
 * والمدخلُ الخارجيُّ لا يحمل وسمَنا فلا يُبطله الحفظ — `FRESH_MS` يحمي الأولى، والثانيةُ تنتظر عمرَ ذلك المدخل.
 */
let pending: Promise<ReadonlyMap<string, string>> | null = null;
/** بعد حفظٍ على هذا الخادم: القراءةُ التالية تُنتظر ولا يُخدم المحفوظ (اقرأ ما كتبتَ) */
let waitNext = false;

/**
 * قراءةٌ واحدةٌ مشتركة لكلِّ من يسأل في الوقت نفسه (T678، مراجعةٌ مستقلّة): `cache()` لا يعمل في مسارات الـAPI — طرقِ
 * التطبيق كلِّها — فبدون هذا تسأل كلُّ نداءات `tmdb()` المتزامنة القاعدةَ وحدَها عند أوّل تشغيلٍ بعد النشر أو بعد حفظ.
 * لا ترمي: الفشلُ يُسجَّل ويعيد المحفوظ أو الفارغ.
 */
function refresh(): Promise<ReadonlyMap<string, string>> {
  pending ??= (async () => {
    try {
      const pairs = await within(load(), TOTAL_BUDGET_MS);
      const map: ReadonlyMap<string, string> = pairs.length ? new Map(pairs) : EMPTY;
      lastGood = map;
      loadedAt = Date.now();
      failedAt = 0;
      return map;
    } catch {
      failedAt = Date.now();
      return lastGood ?? EMPTY;
    } finally {
      pending = null;
    }
  })();
  return pending;
}

export const getOfficialNames = cache(async (): Promise<ReadonlyMap<string, string>> => {
  const now = Date.now();
  if (waitNext) {
    waitNext = false;
    return refresh();
  }
  if (lastGood && now - loadedAt < FRESH_MS) return lastGood;
  if (failedAt && now - failedAt < RETRY_AFTER_MS) return lastGood ?? EMPTY;
  /* المحفوظُ القديمُ يُخدم فوراً والتجديدُ في الخلفيّة — الصفحةُ لا تنتظر القاعدةَ لأجل اسمٍ لديها جوابٌ عنه.
     أوّلُ قراءةٍ على خادمٍ جديدٍ وحدَها تُنتظر (بسقف `TOTAL_BUDGET_MS`) */
  if (lastGood) {
    void refresh();
    return lastGood;
  }
  return refresh();
});

/** بعد حفظٍ على هذا الخادم: الطلبُ التالي يقرأ من جديد وينتظر القراءة — حتى لو تعثّرت قراءةٌ قبل قليل */
export async function forgetOfficialNames(): Promise<void> {
  loadedAt = 0;
  failedAt = 0;
  waitNext = true;
}
