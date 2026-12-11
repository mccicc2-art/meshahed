import { handle, limited, requireUser } from "@/lib/v1";
import { ok } from "@/core/contracts/result";
import {
  getMyPartnerState,
  getMyPartnerApplication,
  getMyPartnerDetails,
  getMyPartnerBalance,
  getMyPayoutRequests,
  getProfile,
} from "@/lib/data";
import { isGold } from "@/core/plan";
import { siteUrl } from "@/lib/site";
import { getMyPartnerEarnings } from "@/lib/partnerEarnings";
import type { MyPartnerPayload, PartnerDashboard } from "@/core/contracts/profile";
import type { PartnerYoutube } from "@/core/partnerWords";
import { getMyYoutubeApplication, partnerViaYoutube } from "@/lib/partnerYoutube";

/**
 * `GET /api/v1/me/partner` — **حالُ الشريك** (🆕 D-1361 · Phase 11-V · V-C · C7 · الدفعة ١، قرارُ أحمد ١١ أكتوبر: «الشركاء
 * الآن» ثمّ «نفذ»). تبويبُ «Loopz Partners» كان صفحةَ ويبٍ خلف «اعرف أكثر» في شاشة الدعوات الأصليّة.
 * **القراءاتُ قراءاتُ التبويب نفسُها** (`PartnersTab`): `my_partner_state` · شرطا التقديم من ملفّي (`x_verified_at` · `isPlus` —
 * **للرسم وحدَه**، الحارسُ في جسم `apply_partner`، D-855) · وحقولُ الطلب حين يوجد طلبٌ لم يوافَق عليه (تعبئةُ النموذج).
 *
 * 🆕 D-1362 (الدفعة ٢) — **ولوحةُ الموافَق عليه** (`dashboard`): الرابطُ والعدّادان والرصيدُ وطلباتُ التحويل وبياناتُ التحويل —
 * قراءاتُ لوحة الويب نفسُها (`getMyPartnerDetails` · `partner_balance` · `my_payout_requests`)، **وكلُّها لصاحبها وحدَه بحكم RLS
 * والدوالّ** لا بحكم هذا الملفّ (لا معرّفَ في الطلب). 🆕 A-23 (المدقّق ٢٥ أكتوبر): `partner_balance` كانت تقبل أيَّ معرّف — صار
 * الحارسُ في جسمها (صاحبُ الرصيد أو الإدارة، هجرة 224)، فلا يكفي هنا أن نمرّر صاحبَ الجلسة. 🗑️ D-1364 — **ولا شيءَ عن وثيقة الهويّة**: لم تعد تُطلب (قرارُ أحمد «1 أ»).
 */
export async function GET() {
  /* 🆕 T921 — `youtube`: طلبٌ بقناة يوتيوب قيد المراجعة (الرابطُ والرمز). خانةٌ زائدةٌ تتجاهلها النسخُ الأقدم؛ نوعُها خارج
     `contracts/profile` لأنّ مجلّدَ العقود محجوزٌ لمهمّةٍ أخرى ساعةَ كُتبت */
  return handle<MyPartnerPayload & { youtube: PartnerYoutube | null; via_youtube: boolean }>(async () => {
    const auth = await requireUser();
    if (!auth.ok) return auth;
    const lim = limited(`v1:partner:${auth.user.id}`, 30, 60_000);
    if (lim) return lim;
    const [state, me] = await Promise.all([getMyPartnerState(), getProfile().catch(() => null)]);
    const [application, youtube] =
      state.appStatus === "pending" || state.appStatus === "rejected"
        ? await Promise.all([getMyPartnerApplication(), state.appStatus === "pending" ? getMyYoutubeApplication() : Promise.resolve(null)])
        : [null, null];
    let dashboard: PartnerDashboard | null = null;
    /* 🆕 T853 — المنتهيةُ شراكتُه يرى رصيدَه وتحويلاتِه كما كانت («٢أ»: ما كسبه يُصرف) — بلا رابط: الكودُ لم يعد ينسب */
    const ended = state.appStatus === "ended";
    /* 🆕 T921 — شريكٌ دخل بقناة يوتيوب: لا يُطلب منه توثيقُ X في الاستكمال (كشريك Gold) */
    const viaYoutube = (state.appStatus === "approved" && !!state.code) || ended ? await partnerViaYoutube() : false;
    if ((state.appStatus === "approved" && state.code) || ended) {
      const [details, available, payouts, earnings] = await Promise.all([
        getMyPartnerDetails(),
        getMyPartnerBalance(auth.user.id),
        getMyPayoutRequests(),
        /* 🆕 المهمة ٣٧٠ — دفترُ العمولات نفسُه الذي تقرؤه لوحةُ الويب */
        getMyPartnerEarnings(),
      ]);
      dashboard = {
        url: state.code ? siteUrl(`/p/${state.code}`) : "",
        clicks: state.clicks,
        joined: state.joined,
        available,
        pending: payouts.filter((r) => r.status === "pending" || r.status === "approved").reduce((sum, r) => sum + r.amount, 0),
        has_pending_payout: payouts.some((r) => r.status === "pending"),
        payouts: payouts.map((r) => ({ id: r.id, amount: r.amount, status: r.status, requested_at: r.requestedAt, note: r.note })),
        details: {
          iban: details?.iban ?? "",
          bank_name: details?.bank_name ?? "",
          account_name: details?.account_name ?? "",
          phone: details?.phone ?? "",
        },
        on_hold: earnings?.on_hold ?? 0,
        subscribed: earnings?.subscribed ?? 0,
        activity: earnings?.recent ?? [],
      };
    }
    return ok({
      status: state.appStatus,
      applied_at: state.appliedAt,
      /* 🆕 D-gold-perks — `gold`: عضو Gold ينضمّ مباشرة (`/me/partner/join`)، وبلس يقدّم طلباً بشرطَيه */
      /* 🆕 T818 — `plus` صادقٌ دائماً: سقط شرطُ بلس للتقديم (الهجرة ٣٠٦)، والنسخُ الأصليّةُ القديمة تحسب الأهليّةَ بـ`x && plus` */
      requirements: { x: !!me?.x_verified_at, plus: true, gold: isGold(me) },
      application,
      dashboard,
      youtube,
      via_youtube: viaYoutube,
    });
  });
}
