import { cache as reactCache } from "react";
/* مسارٌ نسبيٌّ بامتداده: يُختبر الملفُّ بـ`node --test` بلا محلِّل `@/` */
import { requestMemo } from "./reqTrace.ts";

/**
 * ====== `cache()` يعمل في مسارات الـAPI أيضاً — T786 ======
 *
 * **لماذا** (تشخيصُ بطء الخادم، ٥ ديسمبر ٢٠٢٦ — `claude/PERF-SERVER-SLOWNESS-2026-12-05.md` §9): `cache()` من React لا تجمع
 * النداءاتِ إلّا داخل رسم صفحة. في معالج مسارات `/api/v1` كلُّ نداءٍ رحلةٌ جديدة — فقُرئ ملفُّ العضو الكامل ٤٥٤١ مرّةً في يومٍ
 * لأربعة عشر عضواً (حتى ٢٣ مرّةً في الثانية للعضو الواحد): `getLocale` يقرؤه في كلِّ مسار، ثمّ المسارُ نفسُه، ثمّ مكتباتُه.
 * ومثلُه المكتبةُ كاملةً (`getFollows`) ٢١٧٦ مرّة.
 *
 * 🔑 **البديلُ بالتوقيع نفسِه**: داخل طلب `/api/v1` (سياقُ `reqTrace`) تُحفظ النتيجةُ في ذاكرة ذلك الطلب وحدَه؛ وخارجَه (صفحاتُ
 * الويب، المهامّ) هي `cache()` من React كما كانت حرفاً. **فلا بياناتَ قديمة**: الذاكرةُ تموت مع الطلب، **وتُفرَّغ مع كلِّ كتابةٍ
 * إلى القاعدة داخله** (`tracedFetch`) — قارئٌ بعد كتابةٍ يذهب إلى القاعدة.
 *
 * ⚖️ **المطابقةُ كما في React**: المعاملاتُ تُقارن بقيمتها إن كانت بدائيّة وبهويّتها إن كانت كائنات (شجرةُ `Map` لكلِّ موضع).
 * والوعدُ المرفوضُ يبقى محفوظاً للطلب كما تفعل React — المستدعي هو من يقرّر الإعادة.
 */
const LEAF = Symbol("leaf");
type Node = Map<unknown, unknown>;

/** يحفظ نتيجةَ `fn` لكلِّ معاملاتٍ في الطلب الجاري — `store` تُمرَّر في الاختبار وحدَه */
/* التوقيعُ توقيعُ `cache` في React (`F` يعود كما هو): المعاملاتُ ذاتُ القيم الافتراضيّة تبقى بأنواعها */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function requestCache<F extends (...args: any[]) => any>(fn: F, store: () => Map<unknown, unknown> | null = requestMemo): F {
  type A = Parameters<F>;
  type R = ReturnType<F>;
  const outside = reactCache(fn);
  const id = {};
  const wrapped = (...args: A): R => {
    const memo = store();
    if (!memo) return outside(...args);
    let node = memo.get(id) as Node | undefined;
    if (!node) memo.set(id, (node = new Map()));
    for (const a of args) {
      let next = node.get(a) as Node | undefined;
      if (!next) node.set(a, (next = new Map()));
      node = next;
    }
    if (node.has(LEAF)) return node.get(LEAF) as R;
    const r = fn(...args) as R;
    node.set(LEAF, r);
    return r;
  };
  return wrapped as F;
}

/** الاسمُ الذي تستورده القرّاءُ بدل `cache` من React — سطرُ الاستيراد وحدَه يتغيّر */
export { requestCache as cache };
