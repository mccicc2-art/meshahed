/**
 * 🆕 **تاريخُ الإدارة الواحد** (المهمّة ٨٤٣ — مراجعةُ الأقسام بعد شكوى أحمد ٨ ديسمبر من «الحوسة»).
 *
 * 🔴 **ما كان**: ستُّ صفحاتٍ تكتب `toLocaleString("ar-SA")` — تاريخٌ هجريٌّ بأرقامٍ هنديّة («١٧/٦/١٤٤٨ هـ ٩:١٢ ص») وسط أرقامٍ
 * لاتينيّةٍ ميلاديّة في السطر نفسِه، وصفحاتُ «المؤشّرات» و«القرارات» بصيغةٍ ثالثة. ثلاثُ صيغٍ لتاريخٍ واحد.
 * 🔑 **الآن صيغةٌ واحدة**: «8 ديسمبر، 9:12 ص» بتوقيت الرياض — ميلاديٌّ بأرقامٍ لاتينيّة كما في باقي لوبز.
 */
const FMT = new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", {
  timeZone: "Asia/Riyadh",
  day: "numeric",
  month: "long",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

export function adminWhen(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : FMT.format(d);
}
