import { File, Paths } from "expo-file-system";
import type { useRouter } from "expo-router";
import { dayKey } from "@/core/activityDays";
import { monthName } from "@/core/yearPersona";
import type { Locale } from "@/core/i18n";

/**
 * ====== 🆕 بابُ «إحصائياتك» الواحد (ت٤ «ج» · ق٣ «أ» · س٤ «أ» — أحمد ٢٦ نوفمبر ٢٠٢٦) ======
 *
 * **لماذا بابٌ واحد**: كانت صفحتان باسمين متقاربين («الإحصائيات» و«إحصائياتك») تُفتحان من القائمة الجانبيّة والمكتبة والملفّ
 * بأبوابٍ مختلفة. الآن كلُّ مدخلٍ ينادي هذه الدالّة: **أوّلَ مرّةٍ في الشهر تُفتح القصّة** (T744 — كانت في الأسبوع)، وبعدها الصفحةُ مباشرةً —
 * فلا تُتعب القصّةُ من يريد أرقامه سريعاً (س٤ «أ»).
 * ⚖️ **الشهرُ يُحفظ في ملفٍّ صغيرٍ على الجهاز** (حجّةُ `imageCacheGuard`): ليس سرّاً فلا مخزنَ آمن، ولا يستحقّ جلبةَ خادم —
 * جهازٌ جديدٌ يرى القصّةَ مرّةً زائدة، ولا ضرر.
 */
/* 🆕 T744 (أحمد ٣ ديسمبر «٢أ») — **العلامةُ شهريّةٌ لا أسبوعيّة**: القصّةُ صارت حصادَ الشهر الماضي، تُفتح أوّلَ مرّةٍ في الشهر الجديد
   وحدَها. القصّةُ الأسبوعيّةُ كانت تعيد أرقامَ «كلّ الأوقات» نفسَها كلَّ أسبوعٍ بلا جديد فأُلغيت. ملفٌّ باسمٍ جديد: العلامةُ القديمةُ
   أسبوعٌ لا يطابق شهراً، فمن ترقّى يرى الحصادَ مرّةً — وهذا المقصود */
const MARK = "stats-story-month.txt";

function thisMonth(): string {
  return dayKey(new Date().toISOString(), true).slice(0, 7);
}

/** هل رأى قصّةَ هذا الشهر؟ — خطأُ القراءة يُعدّ «لم يرَ» فتظهر مرّةً زائدة لا تختفي أبداً */
function seenThisMonth(): boolean {
  try {
    const f = new File(Paths.document, MARK);
    return f.exists && f.textSync().trim() === thisMonth();
  } catch {
    return false;
  }
}

export function markStorySeen() {
  try {
    new File(Paths.document, MARK).write(thisMonth());
  } catch {
    /* لم يُحفظ ⇒ تظهر القصّةُ في الفتح التالي مرّةً أخرى، لا ضرر */
  }
}

/**
 * المدخلُ الواحد: **حصادُ الشهر الماضي أوّلَ مرّةٍ في الشهر**، ثمّ الصفحة.
 * 🆕 **في ديسمبر قصّتُها حصادُ السنة** («ن٦ · ق٧ · ق١١»: البطاقةُ أوّلَ ديسمبر والقصّةُ كاملةً بعدها) — موسمُ الملخّصات السنويّة،
 * والبابُ نفسُه لا بابٌ ثانٍ. T744 («٣أ»): وحصادُ نوفمبر في ديسمبر من زرّه في ترويسة الصفحة.
 */
export function openStats(router: ReturnType<typeof useRouter>, from: string) {
  if (seenThisMonth()) router.push({ pathname: "/statistics", params: { from } });
  else router.push({ pathname: "/stats-story", params: { from, scope: new Date().getMonth() === 11 ? "year" : "month" } });
}

/** 🆕 T744 — الشهرُ المحصود: الماضي دائماً — الجاري لم يكتمل فلا حصادَ له */
export const HARVEST_OFFSET = -1;
/** اسمُ الشهر الماضي («نوفمبر») — لعنوان القصّة ومدخلها ورقاقة الصفحة. هنا لا في القصّة: الصفحةُ والقصّةُ تستوردانه بلا حلقة */
export function harvestMonth(locale: Locale): string {
  return monthName(new Date().getMonth() - 1, locale);
}
/** 🆕 T767 — **حصادُ الشهر الماضي بلا الحلقات المعلَّمة دفعةً واحدة** (`h=1`): مفتاحٌ واحدٌ ومسارٌ واحدٌ للرقاقة والقصّة — فلا تَعِد
 *  الرقاقةُ بحصادٍ تجده القصّةُ خفيفاً فتقفز إلى الصفحة (المراجعةُ المستقلّة)، وتبقى الرقاقةُ تُحمّل القصّةَ سلفاً */
export const harvestReportKey = () => ["me:reports", "month", HARVEST_OFFSET, "harvest"] as const;
export const HARVEST_REPORT_URL = `/api/v1/me/report?p=month&o=${HARVEST_OFFSET}&h=1`;
/** 🆕 T744 (مراجعةُ خبير المحتوى) — **شهرٌ يستحقّ حصاداً**: خمسُ ساعاتٍ وعملان فأكثر. ساعةٌ وعملٌ واحدٌ قصّةٌ حزينةٌ تُصوَّر —
 *  دونها لا رقاقةَ في الصفحة، والبابُ يذهب إلى الصفحة مباشرة */
export function harvestWorthy(s: { empty: boolean; minutes: number; titles: number } | null | undefined): boolean {
  return !!s && !s.empty && s.minutes >= 300 && s.titles >= 2;
}

/** 🆕 T747 — مفتاحُ حصاد عضوٍ آخر: `peek` للحلقة حول صورته (الأرقامُ وحدَها)، وبلاه للقصّة (ومعها الأعمال) */
export function memberHarvestKey(username: string, peek: boolean) {
  return ["member:harvest", username.toLowerCase(), peek ? "peek" : "full"] as const;
}
