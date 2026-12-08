import "server-only";
import { cache } from "@/lib/requestCache";
import { findingsOf, getAdminHealth, getAdminOverview } from "@/lib/admin";
import { getRaised, type RaisedRow } from "@/lib/command";
import { errorProblems, healthProblems, isNoise, pendingProblems, type InboxProblem } from "@/core/adminInbox";

/**
 * 🆕 **المشاكلُ الحيّة كما يراها المالك** (المهمّة ٨٤٣): أعطالُ الأسبوع وتوصياتُ الحماية بلغته، وما وجّه فيه منها.
 *
 * 🔑 **قراءةٌ واحدةٌ يشترك فيها ثلاثة**: صندوقُ القرارات (يعرضها بأزرارها)، و«الاستقرار» و«الأداء والحماية» (يعرضانها سطوراً
 * بحالها)، وفعلُ التوجيه (يعيد حسابَها من المفتاح فلا يثق بنصٍّ من النموذج) — وغلافُ الإدارة يعدّها لشارة «القرارات».
 * لو حسبها كلٌّ بطريقته لقال الصندوقُ «ثلاثة» وقال السطرُ «تسعة»، وهو ما اشتكى منه أحمد.
 */
export interface LiveInbox {
  /** كلُّ ما يُحسب مشكلةً الآن — وُجّه فيه أم لا */
  all: InboxProblem[];
  /** ما لم يوجّه فيه المالكُ بعد: هو ما يُعرض بأزرار. إن تعذّرت قراءةُ سجلّ التوجيهات فهو كلُّ المشاكل، و`canRaise` كاذبة */
  pending: InboxProblem[];
  /** مفتاحُ المشكلة ← ما آل إليه توجيهُها */
  directed: Map<string, RaisedRow>;
  /** سجلُّ التوجيهات يُقرأ (المعاينةُ تُجيب والهجرةُ ٠٦ شُغّلت) — بدونه لا يُرسم زرّ */
  canRaise: boolean;
  errorsRead: boolean;
  healthRead: boolean;
  /** زياراتٌ بلا تسجيل دخولٍ سُجّلت أخطاءً — تُذكر رقماً في التفاصيل ولا تُعدّ أعطالاً */
  noise: number;
}

/* سجلُّ التوجيهات في المعاينة ومهلةُ عميلها ثماني ثوانٍ — و«الاستقرار» و«الأداء والحماية» لم تكونا تنتظران المعاينة قبل ٨٤٣.
   ثانيةٌ ونصف، ثمّ تُرسم المشاكلُ بلا حالِ توجيهٍ ولا أزرار ويُقال ذلك (مراجعةٌ خارجيّة) */
const soon = <T,>(p: Promise<T | null>): Promise<T | null> => Promise.race([p, new Promise<null>((r) => setTimeout(() => r(null), 1500))]);

export const getLiveInbox = cache(async function getLiveInbox(): Promise<LiveInbox> {
  const [o, h, raised] = await Promise.all([getAdminOverview(), getAdminHealth(), soon(getRaised())]);
  const top = o?.errors?.top ?? [];
  const all = [...errorProblems(top, Date.now()), ...(h ? healthProblems(findingsOf(h)) : [])];
  return {
    all,
    pending: pendingProblems(all, raised),
    directed: new Map((raised ?? []).map((r) => [r.key, r])),
    canRaise: raised !== null,
    errorsRead: !!o,
    healthRead: !!h,
    noise: top.filter(isNoise).reduce((sum, e) => sum + e.n, 0),
  };
});
