import { handle, limited, requireUser } from "@/lib/v1";
import { ok } from "@/core/contracts/result";
import { getMyReferralCode, getMyInviteStats, getMyInviteList, getMyInviteProgress, getMyWeekStanding, getProfile, getWeeklyRanks } from "@/lib/data";
import { siteUrl } from "@/lib/site";
import { isPlus, isVerified } from "@/core/plan";
import type { MyInvitesPayload } from "@/core/contracts/profile";

/**
 * `GET /api/v1/me/invites` — **دعوةُ الأصدقاء** (🆕 D-1360 · Phase 11-V · V-C · C4، قرارُ أحمد ١١ أكتوبر: «نفذ»). كان صفُّ
 * «الدعوات والمكافآت» في الإعدادات الأصليّة يفتح صفحةَ الويب.
 * **الحمولةُ ما يرسمه تبويبُ «الأصدقاء» حرفاً**: الدوالُّ الثلاث نفسُها (`my_referral_code` · `my_invite_stats` · `my_invite_list`)،
 * والرابطُ جاهزٌ من `siteUrl` (D-064). قراءةٌ لصاحبها وحدَه — لا معرّفَ في الطلب.
 * 🔴 **من أخفى اسمَه يصل `person: null`**: الصفحةُ تحجب اسمَه وصورتَه ومعرّفَه في الرسم؛ والجهازُ لا يُرسل إليه ما لا يُرسم.
 * تبويبُ الشركاء ليس هنا — موقوفٌ بقرار ٨ في خطّة 11-V.
 */
export async function GET() {
  return handle<MyInvitesPayload>(async () => {
    const auth = await requireUser();
    if (!auth.ok) return auth;
    const lim = limited(`v1:invites:${auth.user.id}`, 30, 60_000);
    if (lim) return lim;
    const uid = auth.user.id;
    const [code, stats, invites, standing, progress, me] = await Promise.all([
      getMyReferralCode(),
      getMyInviteStats(),
      getMyInviteList(),
      getMyWeekStanding(),
      getMyInviteProgress(),
      getProfile(),
    ]);
    /* 🆕 T715 — **ما كسبه كلُّه في رقمٍ واحد**: أيّامُ الدعوات + أيّامُ جوائز أوائل الأسبوع (`weekly_top.days` نفسُها). والترتيبُ
       ترتيبُ الجائزة لا لوحةُ المجتمع (الهجرة ٢٩٥ — المراجعة). قبل تشغيل الهجرة: الأيّامُ بمرتبتها (٣٠ · ١٤ · ٧ كما تمنحها
       `award_weekly_top`) **ولا ترتيبَ يُعرض** — رقمٌ قد يَعِد بجائزةٍ لا تأتي أسوأُ من غيابه */
    const awardDays =
      standing?.awardDays ??
      (await getWeeklyRanks(uid)).reduce((sum, r) => sum + (r.rank === 1 ? 30 : r.rank === 2 ? 14 : r.rank === 3 ? 7 : 0), 0);
    const plusUntil = me && isPlus(me) && me.plus_until && Date.parse(me.plus_until) > Date.now() ? me.plus_until : null;
    return ok({
      earned_days: stats.rewardDays + awardDays,
      /* العشرةُ الأوائل وحدَهم: ترتيبٌ مؤقّتٌ يتبدّل حتى الجمعة، و«الثلاثمئة» لا يخبر بشيء (المراجعة) */
      week_rank: standing?.rank != null && standing.rank <= 10 ? standing.rank : null,
      plus_until: plusUntil,
      url: code ? siteUrl(`/join/${code}`) : null,
      stats: { joined: stats.joined, qualified: stats.qualified, subscribed: stats.subscribed, reward_days: stats.rewardDays },
      items: invites.map((r) => ({
        id: r.id,
        person:
          r.person && !r.person.hide_name
            ? { nickname: r.person.nickname, username: r.person.username, avatar_url: r.person.avatar_url, verified: isVerified(r.person) }
            : null,
        joined_at: r.joinedAt,
        status: r.status,
        /* 🆕 T715 — كم بقي للصديق ليُحتسب: شرطا `qualify_referral` مسقوفَين (٥ أعمال · ٣ أيّام) — لا حجمُ مكتبته */
        /* ومن فاتته مهلةُ الأيّام الثلاثة (أوّلُ ١٤ يوماً) لا يُعرض له تقدّمٌ لا يكتمل (المراجعة) */
        progress: (() => {
          const g = progress.get(r.id);
          return g && (g.open || g.days >= 3) ? { works: g.works, days: g.days } : null;
        })(),
      })),
    });
  });
}
