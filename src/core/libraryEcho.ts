import type { Tag } from "./contracts/tags.ts";

/**
 * ====== 🆕 T903 — **صدى المكتبة**: ما يُرسم من مكتبتي ولا يسمّيه وسمُ الكتابة ======
 *
 * بلاغا @511 و@ralist (١٠ ديسمبر): «أحط مشاهدة على المسلسل ما يطلع في حسابي أو قائمتي، لازم أقفل التطبيق» و«أحذف عملاً ولا يختفي
 * حتى أعيد الفتح». كتاباتُ التتبّع تُعلن `home` و`me:library` و`me:stats` — والملفُّ الشخصيُّ (`profile:<اسم>`) وتبويبُ «القوائم»
 * (`me:lists`: «للمشاهدة» والمجموعاتُ الآليّة) والنشاطُ والتقويمُ تُبنى من المكتبة نفسِها ولا وسمَ يصلها. وشاشاتُ التطبيق تبقى
 * مركَّبةً تحت ما فوقها، فلا تركيبَ جديداً يجلب: تبقى قديمةً حتى إقلاعٍ جديد.
 *
 * ⚖️ **القاعدةُ هنا لا في كلِّ مسار**: أربعون مساراً تكتب في المكتبة، ونسيانُ وسمٍ في واحدٍ منها هو هذا العطلُ نفسُه — ونسخةُ
 * التطبيق وحدَها تعرف مفاتيحَ شاشاتها.
 * ⚖️ **ما تُرك عمداً**: `me:rate-queue` و`me:ratings` — شاشتان تثبّتان ترتيبَهما وصاحبُهما يقيّم منهما، ولهما وسومُهما.
 */
const HEADS = new Set(["me:lists", "me:activity", "me:calendar", "me:history-card"]);

/** هل بدّلت هذه الكتابةُ مكتبتي؟ */
export const touchesLibrary = (tags: readonly Tag[]): boolean => tags.some((t) => t === "me:library" || t === "me:stats");

/** رأسُ مفتاحٍ يُرسم من مكتبتي؟ `me`: اسمُ المستخدم من «من أنا» — بلاه لا يُعرف أيُّ الملفّات ملفّي فتُعدّ كلُّها */
export function isLibraryEcho(head: unknown, me: string | null | undefined): boolean {
  if (typeof head !== "string") return false;
  if (HEADS.has(head) || head.startsWith("list:")) return true;
  const m = /^(?:profile|profile-grades):([^:]+)/.exec(head);
  return !!m && (!me || m[1] === me.toLowerCase());
}
