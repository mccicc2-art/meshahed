import { redirect } from "next/navigation";
import { adminChanged } from "@/lib/admin";
import { getAdminPartnerApplications } from "@/lib/data";
import { adminDecidePartner } from "@/lib/actions";
import { displayNameOf } from "@/core/people";
import { getDict } from "@/core/i18n";
import { AccountBadges } from "@/components/AccountIdentity";
import { Avatar } from "@/components/Avatar";
import { buttonClass } from "@/components/ui/Button";
import { pillClass } from "@/components/admin/style";
import { partnerWords } from "@/core/partnerWords";

/**
 * 🆕 **لوحةُ طلبات الشركاء** (D-770) — نمطُ `/admin/links` حرفاً (D-608):
 * صفحةٌ واحدةٌ بصلاحيّة `am_admin()` القائمة، غيرُ الإداريِّ يرى 404،
 * **والحارسُ الحقيقيُّ في جسم `admin_decide_partner`** — يرمي
 * `forbidden` لغير الإداريّ مهما فعلت هذه القشرة (D-011).
 *
 * المعلّقةُ أوّلاً (ترتيبُ الدالّة نفسِها)، والموافقةُ تولّد كودَ
 * `/p/<CODE>` في القاعدة وتُدخل الشريكَ — فلا خطوةَ يدٍ ثانية تُنسى.
 * عربيّةٌ صرفةٌ بلا i18n كأختها: صفحةُ مشغّلٍ لا مستخدمين.
 */

async function decide(formData: FormData) {
  "use server";
  try {
    await adminDecidePartner(
      String(formData.get("user") ?? ""),
      formData.get("approve") === "1",
    );
  } catch (e) {
    redirect(`/admin/partners?at=apps&err=${encodeURIComponent((e as Error).message.slice(0, 120))}`);
  }
  adminChanged();
  redirect("/admin/partners?at=apps&ok=1");
}

/** 🆕 T871 — الطلبُ الجديدُ حسابُ X الموثّق نفسُه؛ وغيرُه (طلبٌ قديم) «القناة» */
const isXLink = (url: string) => /^https:\/\/(www\.)?(x|twitter)\.com\//i.test(url);
/** 🆕 T921 — طلبٌ بقناة يوتيوب (الهجرة ٣٢٤) */
const isYoutube = (a: { source: string | null; channelUrl: string }) => a.source === "youtube" || /youtube\.com\//i.test(a.channelUrl);

const STATUS_AR: Record<string, string> = {
  pending: "معلّق",
  approved: "موافَق عليه",
  rejected: "مرفوض",
  /* 🆕 T853 — شراكةٌ انتهت (الهجرة ٣١٤) */
  ended: "انتهت الشراكة",
};

/** جزءٌ من قسم «الشركاء والتوثيق» (٨٢٩): كان صفحةً مستقلّةً بصفِّ تبويباتٍ ثالث — والحارسُ في الصفحة التي تجمع الثلاثة */
export async function PartnerApplications() {
  const apps = await getAdminPartnerApplications();
  /* **والصفحةُ عربيّةٌ ثابتة** (`dir="rtl"` ونصوصُها مكتوبةٌ لا مترجمة)،
     **فملصقاتُ الشارة تُقرأ من العربيّة** لا من لغة الزائر. */
  const badgeLabels = getDict("ar");
  const w = partnerWords("ar");

  return (
    <section id="applications" className="space-y-6 scroll-mt-32">
      <h2 className="text-15 font-bold">طلبات الشراكة</h2>


      {apps.length === 0 && (
        <p className="text-14 text-muted">لا طلبات بعد.</p>
      )}

      {apps.map((a) => {
        const name = displayNameOf(a.person, "مستخدم");
        return (
          <section
            key={a.userId}
            className="rounded-card border border-border bg-surface p-4 space-y-2.5"
          >
            <div className="flex items-center gap-3">
              <Avatar src={a.person?.avatar_url ?? null} name={name} size={40} alt="" />
              <div className="min-w-0 flex-1">
                {/* 🆕 **ولوحُ الإدارة يقرأ حالةَ مقدّم الطلب قبل قراره**
                    (D-773ب): **هل هو موثَّقٌ أصلاً؟ أهو بلس؟** — سؤالٌ
                    يُسأل هنا كلَّ مرّة، **وقاموسُه عربيٌّ ثابتٌ كالصفحة**
                    فهي لوحٌ لا يُترجَم. */}
                <p className="flex items-center min-w-0" style={{ gap: 4 }}>
                  <span className="min-w-0 truncate text-14 font-bold">{name}</span>
                  {a.person?.hide_name ? null : (
                    <AccountBadges profile={a.person} t={badgeLabels} />
                  )}
                </p>
                <p className="text-12 text-muted" dir="ltr">
                  {a.person?.username ? `@${a.person.username} · ` : ""}
                  {a.createdAt.slice(0, 10)}
                </p>
              </div>
              <span className={pillClass(a.status === "pending" ? "warn" : a.status === "approved" ? "ok" : "mute")}>
                {STATUS_AR[a.status] ?? a.status}
              </span>
            </div>

            {/* 🆕 T871 — الطلبُ صار حسابَ X الموثّقَ وحدَه (أحمد ٨ ديسمبر) والتحقّقُ هنا: الرابطُ أوّلاً بمنصّته، والخاناتُ القديمةُ
                تُرسم حين تحمل شيئاً فقط (طلباتٌ سابقةٌ أو نسخُ تطبيقٍ أقدم) — لا صفوفَ «—» فارغة */}
            <dl className="text-14 space-y-1.5">
              <div className="flex gap-2">
                <dt className="shrink-0 text-muted">{isXLink(a.channelUrl) ? "حساب X" : isYoutube(a) ? "قناة يوتيوب" : "القناة"}:</dt>
                <dd className="min-w-0 truncate" dir="ltr">
                  <a
                    href={a.channelUrl}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="text-accent"
                  >
                    {a.channelUrl}
                  </a>
                </dd>
              </div>
              {/* 🆕 T921 (أحمد «٢ب») — رمزُ التحقّق: يُطابَق بالعين مع وصف القناة قبل الموافقة */}
              {isYoutube(a) && a.verifyCode ? (
                <div className="space-y-1 rounded-control border border-accent/60 bg-surface-2 p-2.5">
                  <div className="flex items-center gap-2">
                    <dt className="shrink-0 text-muted">{w.adminYtCode}:</dt>
                    <dd className="select-all font-bold tracking-widest" dir="ltr">{a.verifyCode}</dd>
                  </div>
                  {a.status === "pending" ? <p className="text-12 text-muted">{w.adminYtCheck}</p> : null}
                </div>
              ) : null}
              {(
                [
                  ["المحتوى", a.contentType],
                  ["المنصات", isYoutube(a) && a.platforms === "youtube" ? "" : a.platforms],
                  ["المتابعون", a.followersRange],
                  ["الدولة واللغة", [a.country, a.contentLanguage].filter(Boolean).join(" · ")],
                  ["السبب", a.reason],
                ] as const
              ).map(([label, value]) =>
                value ? (
                  <div key={label} className="flex gap-2">
                    <dt className="shrink-0 text-muted">{label}:</dt>
                    <dd className="min-w-0 leading-relaxed">{value}</dd>
                  </div>
                ) : null,
              )}
            </dl>

            {a.status === "pending" && (
              <div className="flex items-center gap-2 pt-1">
                <form action={decide}>
                  <input type="hidden" name="user" value={a.userId} />
                  <input type="hidden" name="approve" value="1" />
                  <button type="submit" className={buttonClass({ size: "sm" })}>
                    موافقة
                  </button>
                </form>
                <form action={decide}>
                  <input type="hidden" name="user" value={a.userId} />
                  <input type="hidden" name="approve" value="0" />
                  <button
                    type="submit"
                    className={buttonClass({ variant: "surface", size: "sm" })}
                  >
                    رفض
                  </button>
                </form>
              </div>
            )}
          </section>
        );
      })}
    </section>
  );
}
