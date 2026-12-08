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

            <dl className="text-14 space-y-1.5">
              <div className="flex gap-2">
                <dt className="shrink-0 text-muted">القناة:</dt>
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
              <div className="flex gap-2">
                <dt className="shrink-0 text-muted">المحتوى:</dt>
                <dd className="min-w-0">{a.contentType || "—"}</dd>
              </div>
              <div className="flex gap-2">
                <dt className="shrink-0 text-muted">المنصات:</dt>
                <dd className="min-w-0">{a.platforms || "—"}</dd>
              </div>
              <div className="flex gap-2">
                <dt className="shrink-0 text-muted">المتابعون:</dt>
                <dd className="min-w-0">{a.followersRange || "—"}</dd>
                <dt className="shrink-0 text-muted ms-3">الدولة واللغة:</dt>
                <dd className="min-w-0">
                  {[a.country, a.contentLanguage].filter(Boolean).join(" · ") || "—"}
                </dd>
              </div>
              {a.reason && (
                <div className="flex gap-2">
                  <dt className="shrink-0 text-muted">السبب:</dt>
                  <dd className="min-w-0 leading-relaxed">{a.reason}</dd>
                </div>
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
