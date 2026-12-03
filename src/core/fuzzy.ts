/**
 * ====== 🆕 T746 — خطأُ حرفٍ في البحث بالاسم (أحمد ٣ ديسمبر: «حتى لو اخطأ في حرف يقبل معه») ======
 *
 * **لماذا هنا لا في TMDB**: بحثُ TMDB يطابق الكلمات وبداياتها ولا يسامح في حرفٍ خاطئ — «Revenent» لا تجد «Revenant».
 * لكنّه يجد بدايةَ الكلمة، فالطريقُ: نبحث ثانيةً **ببدايات الكلمات** («Reven») ثمّ نُبقي ما يبعد عن المكتوب بحرفٍ أو حرفين
 * (`nameDistance`)، فلا تتسرّب أعمالٌ تشترك في البداية وحدَها. نقيٌّ بلا استيراد (يُختبر بـ`node --test` وحدَه)، فالمنادي
 * يمرّر النصّين **مطبَّعين** (`normalizeTerm`: الهمزاتُ والتاءُ المربوطة والترقيم).
 */

/** مسافةُ التحرير مع التبديل المتجاور («Reveanant» ↔ «Revenant» خطوةٌ واحدة) — `cap` يقطع الحساب حين يتجاوزه كلُّ الصفّ */
export function editDistance(a: string, b: string, cap = 8): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > cap) return cap + 1;
  const n = b.length;
  let prev2: number[] = [];
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      cur.push(v);
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > cap) return cap + 1;
    prev2 = prev;
    prev = cur;
  }
  return prev[n];
}

/** الأخطاءُ المقبولة بطول المكتوب: لا شيءَ تحت خمسة أحرف (كلمتان قصيرتان تتقاربان صدفةً)، وحرفٌ حتى سبعة، وحرفان بعدها، وثلاثةٌ للطويل */
export function allowedTypos(len: number): number {
  return len < 5 ? 0 : len < 8 ? 1 : len < 13 ? 2 : 3;
}

/**
 * أقربُ ما في الاسم إلى المكتوب: الاسمُ كلُّه، أو كلماتٌ متتاليةٌ منه بعدد كلمات المكتوب («revenent» قريبةٌ من «the revenant»
 * بكلمتها الثانية) — والاسمان مطبَّعان سلفاً.
 */
export function nameDistance(q: string, n: string): number {
  if (!q || !n) return 99;
  let best = editDistance(q, n);
  const qw = q.split(" ").length;
  const words = n.split(" ");
  for (let i = 0; i + qw <= words.length; i++) {
    best = Math.min(best, editDistance(q, words.slice(i, i + qw).join(" ")));
    if (best === 0) break;
  }
  return best;
}

/**
 * المكتوبُ ببدايات كلماته — ما يكفي TMDB ليجد العملَ رغم الخطأ بعده: كلُّ كلمةٍ أطولَ من أربعة أحرف تُقصّ إلى ستّين بالمئة منها
 * (أربعةٌ حدُّها الأدنى). `null` إن لم يتغيّر شيء — لا بحثَ ثانٍ بالسؤال نفسِه.
 */
export function shortenQuery(query: string): string | null {
  const words = query.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return null;
  const cut = words.map((w) => {
    const chars = [...w];
    return chars.length > 4 ? chars.slice(0, Math.max(4, Math.ceil(chars.length * 0.6))).join("") : w;
  });
  const out = cut.join(" ");
  return out === words.join(" ") ? null : out;
}
