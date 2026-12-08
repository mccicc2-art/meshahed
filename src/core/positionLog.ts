/**
 * ====== 🆕 T839 — **لماذا لم يُحفظ الموضع؟** سطرٌ واحدٌ في سجلّ الخادم ======
 *
 * موضعٌ يصل من سيرفرٍ أو منصّةٍ ولا يظهر في «أكمل المشاهدة» كان يُرمى صامتاً: لا يُعرف أهو «دون دقيقتين» أم «لم يُطابَق» أم
 * «عندنا أحدث» أم عطلٌ في الكتابة — والتشخيصُ تخمين (خالد ٨ ديسمبر «٣»). هنا شكلُ السطر وحدَه (نقيٌّ فيُختبر)؛ والخادمُ يكتبه.
 * ⚖️ **بلا هويّة**: المصدرُ وعددُ كلِّ سبب — لا عضوَ ولا عملَ ولا اسم. والكلماتُ من أبجديّةٍ ضيّقة فلا يدخل السجلَّ نصٌّ حرّ.
 * ⚠️ سجلُّ Vercel يُحفظ يوماً واحداً: هذا للتشخيص ساعةَ البلاغ، لا أرشيف.
 */

/** أسبابٌ تعني «حُفظ» أو قرارَ قاعدةٍ سليماً — وما سواها يُنظر فيه */
const WORD = /^[a-z0-9_]{1,24}$/;

/**
 * `[position] source=netflix n=12 saved=3 kept=1 nomatch=2 retry=1` — المفاتيحُ مرتّبةٌ (المحفوظُ أوّلاً ثمّ أبجديّاً) كي يُقرأ
 * السطرُ ويُبحث عنه؛ والصفرُ لا يُكتب. مصدرٌ أو سببٌ بغير الأبجديّة يُكتب `other`.
 */
export function positionLogLine(source: string, tally: Readonly<Record<string, number>>): string {
  const safe = (w: string) => (WORD.test(w) ? w : "other");
  const sum = new Map<string, number>();
  for (const [k, v] of Object.entries(tally)) {
    if (!Number.isFinite(v) || v <= 0) continue;
    const key = safe(k);
    sum.set(key, (sum.get(key) ?? 0) + Math.floor(v));
  }
  const keys = [...sum.keys()].sort((a, b) => (a === "saved" ? -1 : b === "saved" ? 1 : a < b ? -1 : a > b ? 1 : 0));
  const n = [...sum.values()].reduce((a, b) => a + b, 0);
  return [`[position] source=${safe(source)}`, `n=${n}`, ...keys.map((k) => `${k}=${sum.get(k)}`)].join(" ");
}
