/**
 * 🆕 T764 — اسمُ الشهر المختصر بالإنجليزيّة الأمريكيّة («Sep» لا «Sept»).
 *
 * الواجهةُ الإنجليزيّة تكتب التاريخ بترتيب en-GB («5 Sep 2026»: اليومُ قبل الشهر)،
 * و**بيانات CLDR الحديثة تختصر سبتمبر في en-GB «Sept»** — وحده بين الأشهر الاثني عشر —
 * فظهر «Sept» في شبكة أشهر التقرير وشريط أشهر التقويم، وقرأه المراجع خطأً في صور المتجر الأمريكي.
 * لا نغيّر الترتيب (تغييرُه يمسّ كلّ تاريخٍ في الواجهة)؛ **نبدّل قطعةَ الشهر وحدها إلى صيغة en-US**،
 * عبر `formatToParts` لا بالبحث في النص كلّه، فيبقى كلُّ ما عداها كما تخرجه en-GB.
 * غيرُ الإنجليزيّة، أو صيغةٌ ليس فيها شهرٌ مختصر: المنسِّق الأصليّ نفسه بلا أيّ تغيير.
 */

/* شكلٌ صريحٌ لا `Pick<Intl.DateTimeFormat>`: مكتبة أنواع التطبيق فيها تحميلٌ إضافيٌّ لـ`formatRange` (Temporal)
   لا يطابقه غلافٌ يدويّ، وكلُّ ما نستعمله هو هذان */
export interface DateFmt {
  format(date?: Date | number): string;
  formatRange(start: Date | number, end: Date | number): string;
}

export function dateFmt(locale: string, opts: Intl.DateTimeFormatOptions): DateFmt {
  const base = new Intl.DateTimeFormat(locale, opts);
  if (!locale.startsWith("en") || opts.month !== "short") return base;
  /* بيئةٌ بلا `formatToParts` (محرّكٌ قديم): نُبقي صيغة en-GB كما هي — لا تخمين */
  if (typeof base.formatToParts !== "function") return base;
  /* نبدّل قطعة الشهر **حين تكون «Sept» تحديداً** لا كلَّ قطعةٍ موسومةٍ «month»:
     Hermes على iOS يسمّي القطع بموقعها في النمط، فلو أخطأ الوسمَ لم نُفسد يوماً أو ساعة
     (مراجعة T764). «Sep» هي صيغة en-US نفسها، والأشهر الأحد عشر الباقية متطابقةٌ بين اللغتين. */
  const join = (parts: Intl.DateTimeFormatPart[]) =>
    parts.map((p) => (p.type === "month" && p.value === "Sept" ? "Sep" : p.value)).join("");
  return {
    format: (d?: Date | number) => join(base.formatToParts(d === undefined ? new Date() : d)),
    formatRange: (a: Date | number, b: Date | number) =>
      typeof base.formatRangeToParts === "function" ? join(base.formatRangeToParts(a, b)) : base.formatRange(a, b),
  };
}
