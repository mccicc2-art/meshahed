/**
 * ====== ذاكرةُ التحقّق القصيرة بمفتاح رمز الوصول — T785 ======
 *
 * **لماذا** (تشخيصُ بطء الخادم، ٥ ديسمبر ٢٠٢٦ — `claude/PERF-SERVER-SLOWNESS-2026-12-05.md`): بعد الإصدار ٤٤٢ أرسل خادمُنا
 * ٣٨٩ نداءَ `GET /auth/v1/user` لعضوين في عشر دقائق، وطلبٌ واحدٌ لصفحة عمل فتح **ثلاثةً منها معاً**. `cache()` من React لا
 * يجمعها في معالج مسارات الـAPI (لا تعمل إلّا داخل رسم React)، والتطبيقُ يفتح خمسة عشر مساراً معاً عند الإقلاع — كلٌّ يسأل خادمَ
 * الدخول عن الرمز نفسِه. وحين ازدحم Supabase وقف كلُّ مسارٍ عشرَ ثوانٍ عند خطوته الأولى.
 *
 * 🔑 **الرمزُ نفسُه هو المفتاح**: نداءان بالرمز نفسِه في الثواني نفسِها جوابُهما واحد — فالثاني ينتظر وعدَ الأوّل ولا يفتح
 * رحلة. **والنداءُ الجاري يُشارَك ما دام جارياً** (المراجعُ ٥ ديسمبر: في الزحام يطول النداءُ عشرَ ثوانٍ فأكثر — وهي اللحظةُ التي
 * تنفع فيها المشاركة)، **ومدّةُ البقاء تُحسب من وصول الجواب** لا من بدء السؤال. الفشلُ وغيابُ المستخدم لا يُحفظان (`null` أو
 * استثناء): رمزٌ رُفض الآن يُسأل عنه ثانيةً في الطلب التالي.
 *
 * ⚖️ **وحدٌّ للذاكرة**: نسخةُ الدالّة تخدم أعضاءً كثيرين — فإذا بلغت السقفَ تُكنس القديمةُ، وإلّا تُفرَّغ كلُّها.
 *
 * ملفٌّ خالصٌ بلا اعتماداتٍ ليُختبر وحده (`authMemo.test.ts`).
 */
export type Clock = () => number;

type Entry<T> = { at: number | null; p: Promise<T> };

export function createTokenMemo<T>(ttlMs: number, max = 500, now: Clock = Date.now) {
  const entries = new Map<string, Entry<T>>();
  const fresh = (e: Entry<T>, t: number) => e.at === null || t - e.at < ttlMs;
  const sweep = (t: number) => {
    for (const [k, v] of entries) if (!fresh(v, t)) entries.delete(k);
    if (entries.size >= max) entries.clear();
  };
  const run = (key: string, load: () => Promise<T>): Promise<T> => {
    const t = now();
    const hit = entries.get(key);
    if (hit && fresh(hit, t)) return hit.p;
    if (entries.size >= max) sweep(t);
    const p = load();
    const entry: Entry<T> = { at: null, p };
    entries.set(key, entry);
    const forget = () => {
      if (entries.get(key) === entry) entries.delete(key);
    };
    p.then((v) => {
      if (v == null) forget();
      else entry.at = now();
    }, forget);
    return p;
  };
  return Object.assign(run, { size: () => entries.size });
}
