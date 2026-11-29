/**
 * ====== 🆕 T644 — حكمُ تطابق الذوق من النسبة (أحمد ٢٩ نوفمبر: «ب») ======
 *
 * **لماذا سبعُ درجاتٍ لا أربع**: الجدولُ القديمُ كان يقول لمن نسبتُه ٤٩٪ «نختلف في كلّ شيء» — ونصفُ الذوق مشترك.
 * فالدرجاتُ صارت أقصرَ ولكلٍّ جملتُها، **بلهجةٍ خفيفةٍ وبلا ضمير** فتصلح لبطاقة القصّة (يشاركها صاحبُها) ولصفحة الإحصاءات
 * (يقرؤها الزائرُ عن غيره) معاً، **وبلا تنوين** (D-R344).
 * **ومكانُه `core` لا `lib`**: بطاقةُ الصورة على الخادم وورقةُ «أنت وهو» في التطبيق تقرآن الجدولَ نفسَه — نسختان تفترقان.
 * `except` أكثرُ عملٍ شاهدتماه معاً؛ يدخل الحكمَ في درجة ٢٥–٣٩ وحدَها («… إلا Interstellar»).
 */
export type VerdictLocale = "ar" | "en";

export function matchVerdict(pct: number, locale: VerdictLocale, except: string | null = null): string {
  const en = locale === "en";
  const p = Math.round(pct);
  if (p >= 95) return en ? "Almost identical taste" : "ذوقكما شبه متطابق"; // T646 — أحمد «٦ ب»: «بالضبط» مبالغةٌ تحت ١٠٠٪
  if (p >= 85) return en ? "Taste twins" : "توأم ذوق";
  if (p >= 70) return en ? "On the same wave" : "على نفس الموجة";
  if (p >= 55) return en ? "Agree on what matters" : "متفقين على الزين";
  if (p >= 40) return en ? "Half and half" : "نص ونص";
  if (p >= 25) {
    if (except) return en ? `Different roads… except ${except}` : `كل واحد بطريق… إلا ${except}`;
    return en ? "Different roads" : "كل واحد بطريق";
  }
  return en ? "Worlds apart" : "ما فيه شي مشترك… للحين";
}
