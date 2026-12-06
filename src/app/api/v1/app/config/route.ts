import { handle } from "@/lib/v1";
import { ok } from "@/core/contracts/result";
import type { AppConfig, WhatsNewItem } from "@/core/contracts/appConfig";
import { STORE_URL } from "@/core/storeLinks";

/**
 * ====== 🆕 `GET /api/v1/app/config` — لافتةُ «حدّث التطبيق» (خطّةُ Loopz+ v2، المرحلة ٠) ======
 *
 * 🔑 **ثابتٌ في الكود** كمفاتيح `app/flags` (D-1140): التشغيلُ رقعةُ ويبٍ بسطرٍ واحد، بلا هجرةٍ ولا متغيّرِ بيئةٍ ولا بناءٍ أصليّ.
 * **مطفأةٌ اليوم** (`MIN_VERSION = null`): تُشغَّل يومَ يصير 1.14.0 في المتجرين — فيرى 1.13.x لافتةً تأخذه إليه، لأنّه لا يصله
 * تحديثٌ عبر الهواء بعد تغيّر البصمة.
 * ⚖️ **عامٌّ بلا هويّة** ويُخزَّن دقيقة: التطبيقُ يسأل قبل أن يملك رمزاً، والردُّ واحدٌ للجميع.
 */
const MIN_VERSION: string | null = null;

/**
 * 🆕 T535 — **شاشةُ التحديث الإلزاميّة، رقمٌ لكلِّ منصّة** (أحمد ٢٤ نوفمبر: «الزامية من اول مره» · «١ أ»).
 * ⚠️ **لا يُضبط رقمٌ إلّا بعد أن تظهر النسخةُ في متجر منصّته للجميع** (آبل: بعد الاعتماد · جوجل: بعد اكتمال النشر لا
 * التدريجيّ) — وبكلمة أحمد: من دونها لحظةَ التشغيل يقف كلُّ صاحب نسخةٍ أقدم أمام زرٍّ لا يجد ما يُحدِّث إليه.
 */
/* 🆕 T793 — **آبل مشغَّلة**: نُشر 1.15.0 للجميع في App Store يوم ٦ ديسمبر ٢٠٢٦ (أحمد: «نفذ وارفع»)، فكلُّ آيفونٍ أقدم يرى
 * الشاشةَ الإلزاميّة — لأنّ بصمةَ 1.15.0 الجديدة تقطع عنه تحديثاتِ الهواء، ولا طريقَ له إلى الجديد إلّا المتجر.
 * أندرويد يبقى `null` حتى يدخل التطبيقُ إنتاجَ Play (ما زال في الاختبار المغلق) — لا شاشةَ لمن لا يجد في متجره ما يُحدِّث إليه. */
const MIN_VERSIONS: AppConfig["min_versions"] = { ios: "1.15.0", android: null };

/** 🆕 T535 — «ما الجديد» في الإصدار المطلوب (الفكرة «ب»). يُكتب مع كلِّ رقم؛ فارغاً تبقى الشاشةُ بجملتها وزرّها.
 * 🆕 T793 — البنودُ الخمسة التي اعتمدها أحمد في ٤ ديسمبر («اعتمد التصميم»)؛ التحسيناتُ تبقى في نصّ المتجر لا هنا («بس من الصورة احذفها») */
const WHATS_NEW: WhatsNewItem[] = [
  {
    icon: "grid",
    title: { ar: "لوبز على الآيباد", en: "iPad is here" },
    sub: { ar: "تصميمٌ للشاشة الكبيرة بالطول والعرض", en: "Made for the big screen, both ways" },
  },
  {
    icon: "link",
    title: { ar: "مزامنة المنصّات", en: "Platform sync" },
    sub: { ar: "Netflix وOSN+ وشاهد وPrime Video تُسجَّل وحدها", en: "Netflix, OSN+, Shahid and Prime Video track themselves" },
  },
  {
    icon: "palette",
    title: { ar: "صمّم لونك", en: "Design your color" },
    sub: { ar: "اختر لون التطبيق بنفسك، ويرى زوّار ملفّك ثيمك", en: "Pick your own app color — visitors see your theme" },
  },
  {
    icon: "trophy",
    title: { ar: "المكافآت والتقارير", en: "Rewards and reports" },
    sub: { ar: "طرق كسب Loopz Plus وملخّص سنتك", en: "Earn Loopz Plus, see your year" },
  },
  {
    icon: "sparkles",
    title: { ar: "تصاميم جديدة", en: "New designs" },
    sub: { ar: "في الرئيسية والمكتبة والمجتمع والملفّ", en: "Across Home, Library, Community and Profile" },
  },
];

const CONFIG: AppConfig = {
  min_version: MIN_VERSION,
  min_versions: MIN_VERSIONS,
  whats_new: WHATS_NEW,
  /* 🆕 المهمة ٣٧٠ — الرابطان من `core/storeLinks.ts` (صفحةُ الدعوة تقرؤهما أيضاً) */
  store_url: { ...STORE_URL },
};

export async function GET() {
  return handle(async () => ok(CONFIG, []), { cacheControl: "public, max-age=60, s-maxage=60", open: true });
}
