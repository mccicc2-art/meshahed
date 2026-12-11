import { redirect } from "next/navigation";
import Link from "next/link";
import {
  getUser,
  getMyReferralCode,
  getMyInviteStats,
  getMyInviteList,
  getMyPartnerState,
  getMyPartnerDetails,
  getMyPartnerBalance,
  getMyPayoutRequests,
  getProfile,
  getMyWeekStanding,
  getMyInviteProgress,
  type InviteStatus,
  type PartnerDetails,
} from "@/lib/data";
import { isGold, isPlus } from "@/core/plan";
import { partnerMoney, partnerRateLabel, partnerTier, PARTNER_TIERS } from "@/core/billing";
import { getMyPartnerEarnings } from "@/lib/partnerEarnings";
import { applyPartner, cancelPartnerApplication, savePartnerDetails, requestPayout } from "@/lib/actions";
import { getT } from "@/lib/locale";
import { createClient } from "@/lib/supabase/server";
import { siteUrl } from "@/lib/site";
import { num, type Dict, type Locale } from "@/core/i18n";
import { timeAgo, formatDate } from "@/core/when";
import { displayNameOf } from "@/core/people";
import { AccountBadges } from "@/components/AccountIdentity";
import { Avatar } from "@/components/Avatar";
import { Icon } from "@/components/Icon";
import { buttonClass } from "@/components/ui/Button";
import { SettingsPageLayout } from "@/components/settings/SettingsPageLayout";
import { SettingsGroup, settingsCard, settingsCardRows } from "@/components/settings/SettingsGroup";
import { SettingsRow } from "@/components/settings/SettingsRow";
import { InviteLinkCard } from "@/components/settings/InviteLinkCard";
import { Disclosure, PartnerIntro, SectionTitle, TermsCard } from "@/components/partners/PartnerIntro";
import { partnerWords } from "@/core/partnerWords";
import { applyPartnerYoutube, getMyYoutubeApplication, partnerViaYoutube } from "@/lib/partnerYoutube";
import { sanitizeSocials, socialUrl } from "@/core/socials";

export const dynamic = "force-dynamic";

/**
 * 🆕 **«المكافآت»** (T717، أحمد ٢ ديسمبر «٣ب» ثمّ «نفذ وارفع») — كانت «الدعوات والمكافآت» بتبويبين حبّتين ودرجاتٍ خمسٍ وعدّاداتٍ
 * أربعة (D-770b). صارت صفحةَ التطبيق نفسَها (`InvitesScreen`، T715): ما كسبه · «طرق الكسب» (الدعوة · أوائلُ الأسبوع · Partners صفّاً)
 * · الرابط · دعواتُك حين تكون · الشروطُ سطران. **وصفحةُ الشركاء آلةُ الحالات الأربع نفسُها** (D-770) خلف `?tab=partners`، بسطرِ
 * رجوعٍ إلى «المكافآت» فوقها. **ولا قسمَ أموالٍ حتى يُفتح الدفع** (حكمُه).
 */

const BASE = "/profile/settings/invites";

/* ============ أفعالُ النموذج — القشرةُ هنا والحكمُ في actions ============ */

async function submitApplication(formData: FormData) {
  "use server";
  const back = `${BASE}?tab=partners`;
  if (!formData.get("terms")) {
    redirect(`${back}&apply=1&err=${encodeURIComponent("الموافقة على الشروط مطلوبة / Terms agreement is required")}`);
  }
  /* 🆕 T871 (أحمد ٨ ديسمبر: «الطلبات هنا كثير، قللها» ثمّ «تويتر شرط الان») — **الطلبُ حسابُ X الموثّق نفسُه**: الرابطُ يُبنى في
     الخادم من المعرّف الذي كتبه ربطُ X (`syncXIdentity`) — لا من خانةٍ يكتبها العضو، ولا خاناتٍ غيره */
  /* ⚖️ المعرّفُ من `sync_x_identity` (هويّةُ X في `auth.identities`، بجسمٍ `definer`) لا من `profiles.socials`: العمودُ يقبل
     الكتابةَ من صاحبه مباشرةً، فمعرّفٌ يُكتب بيده يجعل الطلبَ باسم حسابِ غيره (مراجعةُ T871). والدالّةُ تعيد كتابةَ `socials.x` معه */
  const { data: verified } = await (await createClient()).rpc("sync_x_identity");
  const xUrl = socialUrl("x", typeof verified === "string" ? verified : null);
  if (!xUrl) redirect(`${back}&apply=1&err=${encodeURIComponent(partnerWords((await getT()).locale).formNoAccount)}`);
  try {
    await applyPartner({
      channelUrl: xUrl,
      contentType: "",
      platforms: "",
      followersRange: "",
      country: "",
      contentLanguage: "",
      reason: "",
    });
  } catch (e) {
    redirect(`${back}&apply=1&err=${encodeURIComponent((e as Error).message.slice(0, 120))}`);
  }
  redirect(back);
}

/** 🆕 T921 — التقديمُ بقناة يوتيوب (أحمد «٢ب»): القشرةُ هنا — الموافقةُ على الشروط وترجمةُ الرفض — والفعلُ في `lib/partnerYoutube` */
async function submitYoutube(formData: FormData) {
  "use server";
  const back = `${BASE}?tab=partners`;
  const pw = partnerWords((await getT()).locale);
  if (!formData.get("terms")) {
    redirect(`${back}&yerr=${encodeURIComponent("الموافقة على الشروط مطلوبة / Terms agreement is required")}`);
  }
  const r = await applyPartnerYoutube(String(formData.get("channel") ?? ""));
  if (!r.ok) {
    redirect(`${back}&yerr=${encodeURIComponent(r.error === "invalid_channel" ? pw.ytInvalid : "تعذّر إرسال الطلب — حاول مجدداً / Could not submit, try again")}`);
  }
  redirect(back);
}

/** رابطُ القناة للقراءة: بلا ‎https://www.‎، والاسمُ العربيُّ المرمَّز يُفكّ */
function shortChannel(url: string): string {
  let u = url.replace(/^https:\/\/www\./, "");
  try {
    u = decodeURI(u);
  } catch {}
  return u;
}

/** 🆕 T853 — إنهاءُ الشراكة: الفعلُ والحارسُ في `leave_partner` (الهجرة ٣١٤) */
async function leavePartnership() {
  "use server";
  const supabase = await createClient();
  const { error } = await supabase.rpc("leave_partner");
  if (error) redirect(`${BASE}?tab=partners&perr=${encodeURIComponent(partnerWords((await getT()).locale).leaveFailed)}`);
  redirect(`${BASE}?tab=partners`);
}

async function withdrawApplication() {
  "use server";
  await cancelPartnerApplication();
  redirect(`${BASE}?tab=partners`);
}

/* 🆕 **طلبُ تحويل** (D-901) — قشرةٌ سطريّةٌ كأخواتها: تنقل المبلغَ وترجع
   بالرسالة أو بالنجاح على نفس التبويب. */
async function requestPayoutAction(formData: FormData) {
  "use server";
  try {
    await requestPayout(Number(formData.get("amount") ?? 0));
  } catch (e) {
    redirect(`${BASE}?tab=partners&perr=${encodeURIComponent((e as Error).message.slice(0, 140))}`);
  }
  redirect(`${BASE}?tab=partners&pok=1`);
}

/* 🆕 **حفظُ بيانات التحويل** (D-858) — قشرةُ النموذج، والحكمُ في
   `savePartnerDetails` وقيودِ الجدول (D-011). الخطأُ يعود في `derr`
   فلا يختلط بخطأ نموذج التقديم (`err`). */
async function saveDetails(formData: FormData) {
  "use server";
  const back = `${BASE}?tab=partners`;
  try {
    await savePartnerDetails({
      iban: String(formData.get("iban") ?? ""),
      bankName: String(formData.get("bank") ?? ""),
      accountName: String(formData.get("holder") ?? ""),
      phone: String(formData.get("phone") ?? ""),
    });
  } catch (e) {
    redirect(`${back}&derr=${encodeURIComponent((e as Error).message.slice(0, 140))}`);
  }
  redirect(back);
}

/* ============ قطعُ العرض — دوالُّ ملفٍّ لا مكوّناتٌ متداخلة (درس D-769) ============ */

/* 🆕 T717 — الحالةُ نصٌّ بلونه لا حبّة (كالتطبيق) */
const STATUS_TONE: Record<InviteStatus, string> = {
  joined: "text-muted",
  in_progress: "text-muted",
  qualified: "text-[color:var(--success)]",
  subscribed: "text-[color:var(--success)]",
  rejected: "text-[color:var(--error)]",
};

function statusLabel(s: InviteStatus, t: Dict): string {
  switch (s) {
    case "qualified": return t.rwStQualified;
    case "subscribed": return t.rwStSubscribed;
    case "rejected": return t.rwStRejected;
    case "in_progress": return t.rwStProgress;
    default: return t.rwStJoined;
  }
}

/** حقلُ النموذج — سطرُ التسمية فوق الحقل، نسخةٌ واحدةٌ للسبعة */
function Field({
  name, label, value, required = false, dir, textarea = false, type, placeholder,
}: {
  name: string; label: string; value: string;
  required?: boolean; dir?: "ltr"; textarea?: boolean;
  /* 🆕 D-858: `dir="ltr"` كانت تعني «رابطاً» حتماً — وصار النوعُ يُصرَّح
     حين لا يكون كذلك (آيبان · جوال)، **فلا يفحص المتصفّحُ آيباناً فحصَ
     رابطٍ فيحبس النموذج.** */
  type?: string; placeholder?: string;
}) {
  const cls =
    "w-full rounded-xl border border-border bg-surface-2 px-3 py-2 text-14 placeholder:text-muted/60";
  return (
    <label className="block p-3.5 pb-0 last:pb-3.5">
      <span className="block mb-1.5 text-12 font-semibold text-muted">{label}</span>
      {textarea ? (
        <textarea name={name} defaultValue={value} rows={3} maxLength={600} className={cls} />
      ) : (
        <input
          name={name}
          defaultValue={value}
          required={required}
          type={type ?? (dir === "ltr" ? "url" : "text")}
          dir={dir}
          placeholder={placeholder ?? (!type && dir === "ltr" ? "https://…" : undefined)}
          className={cls}
        />
      )}
    </label>
  );
}

/* ============================ الصفحة ============================ */

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; edit?: string; apply?: string; all?: string; err?: string; derr?: string; perr?: string; pok?: string; yerr?: string }>;
}) {
  const user = await getUser();
  if (!user) redirect("/login");
  const { locale, t } = await getT();
  const sp = await searchParams;
  const tab = sp.tab === "partners" ? "partners" : "friends";

  return (
    <SettingsPageLayout title={tab === "partners" ? t.invTabPartners : t.setInvites}>
      {/* 🆕 T717 — لا تبويبان: Partners صفٌّ في «طرق الكسب»، وصفحتُه ترجع إلى «المكافآت» بسطرٍ فوقها */}
      {tab === "partners" ? (
        <Link href={BASE} replace className="inline-flex items-center gap-1 text-14 font-bold text-muted hover:text-foreground">
          <Icon name="chevron-down" size={16} className="rotate-90 rtl:-rotate-90" />
          {t.rwTitle}
        </Link>
      ) : null}

      {tab === "friends" ? (
        <RewardsTab t={t} locale={locale} all={sp.all === "1"} />
      ) : (
        <PartnersTab t={t} locale={locale} sp={sp} />
      )}
    </SettingsPageLayout>
  );
}

/* ============================ المكافآت ============================ */

/**
 * 🆕 T717 (أحمد ٢ ديسمبر «٣ب» ثمّ «نفذ وارفع») — **صفحةُ الويب كصفحة التطبيق** (`InvitesScreen`، T715): ما كسبه وحتى متى ·
 * «طرق الكسب» بثلاثة صفوف (الدعوةُ بشريطٍ رفيع · أوائلُ الأسبوع بجوائزهم وترتيبِك · Loopz Partners صفّاً لا تبويباً) · الرابط ·
 * دعواتُك حين تكون، بتقدّم كلِّ صديقٍ لم يُحتسب · والشروطُ سطران. حُذفت الدرجاتُ الخمس والعدّاداتُ الأربعة والحالةُ الفارغة.
 */
async function RewardsTab({ t, locale, all }: { t: Dict; locale: Locale; all: boolean }) {
  const [code, stats, invites, standing, progress, me] = await Promise.all([
    getMyReferralCode(),
    getMyInviteStats(),
    getMyInviteList(),
    getMyWeekStanding(),
    getMyInviteProgress(),
    getProfile(),
  ]);
  const url = code ? siteUrl(`/join/${code}`) : null;
  const toward = stats.qualified % 5;
  const shown = all ? invites : invites.slice(0, 6);
  /* قبل الهجرة ٢٩٥: أيّامُ الدعوات وحدَها ولا ترتيب — كالتطبيق */
  const earned = stats.rewardDays + (standing?.awardDays ?? 0);
  const rank = standing?.rank != null && standing.rank <= 10 ? standing.rank : null;
  /* `isPlus` يفحص النهايةَ نفسَها: تاريخٌ مضى لا يُعرض */
  const until = me && isPlus(me) && me.plus_until ? formatDate(me.plus_until, t) : null;
  const wayRow = (icon: "person-plus" | "trophy" | "sparkles", title: string, body: string, extra: React.ReactNode, href?: string) => {
    const inner = (
      <>
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent/12 text-accent">
          <Icon name={icon} size={20} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-15 font-bold">{title}</span>
          <span className="block mt-1 text-14 leading-relaxed text-muted">{body}</span>
          {extra}
        </span>
        {href ? <Icon name="chevron-down" size={18} className="shrink-0 self-center text-muted -rotate-90 rtl:rotate-90" /> : null}
      </>
    );
    return href ? (
      <Link href={href} className="flex items-start gap-3 p-4 transition hover:bg-surface-2">{inner}</Link>
    ) : (
      <div className="flex items-start gap-3 p-4">{inner}</div>
    );
  };

  return (
    <div className="space-y-4 desk:grid desk:grid-cols-2 desk:items-start desk:gap-5 desk:space-y-0">
      <div className="space-y-4">
        {/* فوقُ: ما كسبه كلَّه — وللجديد طريقُ الكسب بلا صفر */}
        {earned > 0 ? (
          <div className={`${settingsCard} p-5`}>
            <p className="text-14 font-bold text-muted">{t.rwEarned}</p>
            <p className="mt-1.5 flex items-baseline gap-2">
              <span className="text-4xl font-extrabold tabular-nums" dir="ltr">{earned.toLocaleString("en-US")}</span>
              <span className="text-20 font-bold text-accent">{t.invDayUnit}</span>
            </p>
            {until ? (
              <p className="mt-3 flex items-center gap-1.5 text-14">
                <Icon name="calendar" size={15} className="shrink-0 text-muted" />
                {t.rwActiveUntil(until)}
              </p>
            ) : null}
          </div>
        ) : (
          <div className={`${settingsCard} p-5`}>
            <p className="text-22 font-extrabold leading-snug">{t.rwHeroTitle}</p>
            <p className="mt-1.5 text-14 leading-relaxed text-muted">{t.rwHeroBody}</p>
          </div>
        )}

        <section className="space-y-3">
          <SectionTitle>{t.rwWays}</SectionTitle>
          <div className={settingsCardRows}>
            {wayRow(
              "person-plus",
              t.rwInviteTitle,
              t.rwInviteBody,
              <>
                <span
                  className="mt-3 block h-1.5 overflow-hidden rounded-full bg-surface-2"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={5}
                  aria-valuenow={toward}
                  aria-label={t.rwInviteTitle}
                  aria-valuetext={t.rwInviteOf(toward)}
                >
                  <span className="block h-full rounded-full bg-accent" style={{ width: `${(toward / 5) * 100}%` }} />
                </span>
                <span className="mt-1.5 flex justify-between text-12 text-muted">
                  <span className="tabular-nums">{t.rwInviteOf(toward)}</span>
                  <span>{t.rwInviteLeft(5 - toward)}</span>
                </span>
              </>,
            )}
            {wayRow(
              "trophy",
              t.rwTopTitle,
              t.rwTopBody,
              rank ? (
                <span className="mt-2 block text-12 font-bold text-accent">{t.rwTopRank(rank)}</span>
              ) : (
                <span className="mt-2 block text-12 leading-relaxed text-muted">{t.rwTopHow}</span>
              ),
              "/people?tab=people",
            )}
            {wayRow("sparkles", t.invTabPartners, t.rwPartnersBody, null, `${BASE}?tab=partners`)}
          </div>
        </section>
      </div>

      <div className="space-y-4">
        {/* الرابطُ وزرُّ المشاركة — الأصفرُ الكبيرُ الوحيد */}
        <section>
          <h2 className="px-1 mb-1.5 text-15 font-bold">{t.invYourLink}</h2>
          {url ? (
            <InviteLinkCard url={url} locale={locale} />
          ) : (
            /* بلا كودٍ (عطلُ قاعدةٍ عارض): لا بطاقةَ ميتةً — الزيارةُ التاليةُ تولّده */
            <p className={`${settingsCard} p-3.5 text-12 text-muted`}>{t.invEmpty}</p>
          )}
        </section>

        {/* دعواتُك — حين تكون فقط */}
        {invites.length > 0 ? (
          <section className="space-y-3">
            <SectionTitle
              end={
                invites.length > shown.length ? (
                  <Link href={`${BASE}?all=1`} replace className="text-14 font-bold text-accent">
                    {t.invViewAll}
                  </Link>
                ) : undefined
              }
            >
              {t.rwInvites}
            </SectionTitle>
            <ul className={settingsCardRows}>
              {shown.map((r) => {
                const name = displayNameOf(r.person, t.anonymousUser);
                const username = r.person?.hide_name ? null : r.person?.username ?? null;
                /* بابٌ للوجه وبابٌ للاسم (D-773ب): رابطٌ داخل رابطٍ ترميزٌ باطل */
                const rowClass = "flex items-center gap-3 p-3.5";
                const door = (children: React.ReactNode, cls: string) =>
                  username ? (
                    <Link href={`/u/${username}`} className={cls}>
                      {children}
                    </Link>
                  ) : (
                    <span className={cls}>{children}</span>
                  );
                const g = progress.get(r.id);
                const prog = g && (r.status === "joined" || r.status === "in_progress") && (g.open || g.days >= 3) ? g : null;
                return (
                  <li key={r.id} className={username ? `${rowClass} transition hover:bg-surface-2 active:opacity-80` : rowClass}>
                    {door(<Avatar src={r.person?.hide_name ? null : r.person?.avatar_url ?? null} name={name} size={40} alt="" />, "shrink-0")}
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center min-w-0" style={{ gap: 4 }}>
                        {door(<span className="block truncate text-sm font-semibold">{name}</span>, "min-w-0")}
                        {r.person?.hide_name ? null : <AccountBadges profile={r.person} t={t} />}
                      </span>
                      <span className="block text-12 text-muted truncate">
                        {prog ? t.rwProgress(prog.works, prog.days) : timeAgo(r.joinedAt, t)}
                      </span>
                    </span>
                    <span className={`shrink-0 text-14 font-bold ${STATUS_TONE[r.status]}`}>{statusLabel(r.status, t)}</span>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}

        {/* الشروطُ سطران في الذيل */}
        <p className="px-1 text-12 leading-relaxed text-muted">{t.rwFine}</p>
      </div>
    </div>
  );
}

/* ============================ الشركاء ============================ */

/* 🆕 **بطاقةُ شرط التقديم** (D-855؛ 🆕 T818: سقط صفُّ بلس، وبقي توثيقُ X): **صفٌّ من `SettingsRow` القائم**
   (القاعدة ٣) — **المستوفى صفٌّ ساكنٌ بعلامة صحّ**، **والناقصُ بابٌ
   يودّي إلى إكماله** (توثيقُ X ← `‎/profile/settings/verify` ·
   بلس ← `‎/plus`) — **فالشرطُ الذي لا يُرفَق ببابه لومٌ لا إرشاد.**
   **والسهمُ يظهر للناقص وحدَه** (D-030: سهمٌ بلا بابٍ وعدٌ يُخلَف). */
function PartnerReqCard({ t, xOk, locale, yerr }: { t: Dict; xOk: boolean; locale: Locale; yerr?: string }) {
  const done = (
    <span className="grid size-5 shrink-0 place-items-center rounded-full border-[1.5px] border-accent">
      <Icon name="check" size={11} className="text-accent" strokeWidth={2.2} />
    </span>
  );
  const pw = partnerWords(locale);
  return (
    <section className="space-y-3">
      <SectionTitle>{t.prtReqTitle}</SectionTitle>
      <div className={settingsCardRows}>
        <SettingsRow
          icon="person-check"
          title={t.prtReqX}
          subtitle={xOk ? undefined : t.prtReqGo}
          href={xOk ? undefined : "/profile/settings/verify"}
          trailing={xOk ? done : undefined}
        />
      </div>
      {/* 🆕 T921 (أحمد «٢ب») — **أو قناةُ يوتيوب**: رابطٌ ورمزٌ يوضع في وصفها، ولا يُشترط معها توثيقُ X */}
      {xOk ? null : (
        <form action={submitYoutube} className={`${settingsCard} space-y-3 p-3.5`}>
          <div>
            <p className="text-14 font-bold">{pw.ytOr}</p>
            <p className="mt-1 text-12 text-muted leading-relaxed">{pw.ytHint}</p>
          </div>
          {yerr ? <p className="text-12 text-[color:var(--error)]">⚠ {yerr}</p> : null}
          <input
            name="channel"
            type="text"
            inputMode="url"
            required
            dir="ltr"
            autoComplete="off"
            placeholder={pw.ytPlaceholder}
            className="w-full min-w-0 rounded-control border border-border bg-surface-2 px-3 py-2.5 text-14"
          />
          <label className="flex items-center gap-2.5 text-14">
            <input type="checkbox" name="terms" required className="size-4 accent-accent" />
            {t.prtTermsAgree}
          </label>
          <button type="submit" className={buttonClass({ full: true, variant: "surface" })}>
            {pw.ytSubmit}
          </button>
        </form>
      )}
    </section>
  );
}

/* 🆕 **كتلةُ بيانات الشريك** (D-858، حكمُ أحمد: «وين يسجّل بياناته
   البنكيّة وإرفاق الهوية وجواله») — **قطعةٌ واحدةٌ لموضعيها** (القاعدة
   ٣/٦): في رأس اللوحة ما دام فيها نقصٌ، وخلف «بيانات التحويل» بعد
   الاكتمال — **لا نسخةٌ ثانية.** صفّا حالةٍ (توثيقُ X · الهويّة) ثم
   نموذجُ البنك والجوال — **والحَكَمُ قيودُ الجدول وسياساتُ المخزن**
   (D-011)، وهذه قشرةٌ تشرح وتوصل. */
function PartnerSetupBlock({
  t, details, xDone, gold = false, derr,
}: {
  t: Dict; details: PartnerDetails | null; xDone: boolean;
  /** 🆕 المهمة ٣٧٠ (قرارُ أحمد «٣ ب فقط للقولد يسقط») — شريكُ Gold لا يُطلب منه توثيقُ X: صفُّه لا يُرسم */
  gold?: boolean; derr?: string;
}) {
  const doneMark = (
    <span className="grid size-5 shrink-0 place-items-center rounded-full border-[1.5px] border-accent">
      <Icon name="check" size={11} className="text-accent" strokeWidth={2.2} />
    </span>
  );
  return (
    <div className="space-y-3">
      {derr && <p className="text-14 text-[color:var(--error)] px-1">⚠ {derr}</p>}
      {gold ? null : (
        <div className={settingsCardRows}>
          <SettingsRow
            icon="person-check"
            title={t.prtReqX}
            href={xDone ? undefined : "/profile/settings/verify"}
            trailing={xDone ? doneMark : undefined}
          />
        </div>
      )}
      <form action={saveDetails}>
        <div className={settingsCardRows}>
          <Field name="iban" label={t.prtBankIban} value={details?.iban ?? ""} required dir="ltr" type="text" placeholder="SA0380000000608010167519" />
          <Field name="bank" label={t.prtBankName} value={details?.bank_name ?? ""} required />
          <Field name="holder" label={t.prtBankHolder} value={details?.account_name ?? ""} required />
          <Field name="phone" label={t.prtPhoneField} value={details?.phone ?? ""} required dir="ltr" type="tel" placeholder="05xxxxxxxx" />
          <div className="p-3.5">
            <button type="submit" className={buttonClass({ full: true })}>
              {t.prtSaveDetails}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

async function PartnersTab({
  t, locale, sp,
}: {
  t: Dict;
  locale: Locale;
  sp: { edit?: string; apply?: string; err?: string; derr?: string; perr?: string; pok?: string; yerr?: string };
}) {
  const state = await getMyPartnerState();
  const editing = sp.edit === "1" && state.appStatus === "pending";
  /* 🆕 T853 — ومن انتهت شراكتُه يقدّم من جديد بالنموذج نفسِه («انضم من جديد») */
  const applying = sp.apply === "1" && (state.appStatus === null || state.appStatus === "ended");
  const showForm = applying || state.appStatus === "rejected" || editing;
  /* 🆕 **شرطا التقديم** (D-855، حكمُ أحمد: «ضروري يكون رابط حساب X
     بلوبز وكذلك مشترك بلس»): **توثيقُ X** (`x_verified_at`، D-839)
     **واشتراكُ بلس** (`isPlus` — القارئُ الواحد، D-633). **والقراءةُ
     هنا للرسم وحدَها** — الحارسُ الحقيقيُّ في جسم `apply_partner`
     (D-011). **ولا تُقرأ لشريكٍ قائم**: بابُه فُتح وقُضي. */
  /* ⚖️ 🆕 **وتُقرأ للشريك أيضاً** (D-858 — نقضُ «لا تُقرأ لشريكٍ قائم»
     بيد كاتبها): **بطاقةُ الاستكمال تسأل عن توثيق X** — والقراءةُ
     `cache()` فلا رحلةَ تُدفع مرّتين. */
  const me = await getProfile().catch(() => null);
  const xOk = !!me?.x_verified_at;
  /* 🆕 T818 — التقديمُ بتوثيق X وحدَه (أحمد «٢أ»): سقط شرطُ بلس، والشراكةُ نفسُها تعطيه (الهجرة ٣٠٦) */
  const eligible = xOk;
  /* 🆕 T871 — لا تعبئةَ مسبقة: النموذجُ بلا خانات (حسابُ X يُقرأ من الملفّ) */

  /* ———— موافَقٌ عليه: لوحةُ الشريك — على نموذجه الثالث بالضبط (D-770c) ————
     حكمُه الجديد «حتى هذي الصفحة الداخلية صممها مثل كذا» نقضٌ معلَنٌ
     لحكمِ «بلا قسم الأموال مؤقتاً»: قسمُ الأموال يُرسم — **والأرقامُ
     صفرٌ بالواقع لا بالزينة** (لا عمولةَ تُستحق قبل فتح الدفع)،
     وزرّا السحب وإكمال الإعداد **معطَّلان بسطرٍ يقول متى يعملان**
     (D-217: زرٌّ يبدو حيّاً ويموت تحت الإصبع فخٌّ لا ميزة).
     قارئُ العمولات الحقيقيُّ يُبنى في جولة فتح الاشتراكات. */
  /* 🆕 T853 — **والمنتهيةُ شراكتُه يرى اللوحةَ نفسَها بلا رابطٍ ولا مستوى عمولة** («٢أ»): رصيدُه وتحويلاتُه وبياناتُ التحويل
     باقيةٌ تُصرف، وفي رأسها «انتهت شراكتك» وبابُ العودة */
  const ended = state.appStatus === "ended";
  if ((state.appStatus === "approved" && state.code) || (ended && !applying)) {
    /* 🆕 D-858: حالُ الاستكمال — أربعُ حقائقَ تُقرأ لا تُخمَّن */
    const details = await getMyPartnerDetails();
    const xDone = !!me?.x_verified_at;
    /* 🆕 المهمة ٣٧٠ (قرارُ أحمد ١٠ نوفمبر «٣ ب فقط للقولد يسقط») — توثيقُ X باقٍ في استكمال الشريك، ويسقط عن شريك Gold وحدَه */
    /* 🆕 T921 — ومن دخل بقناة يوتيوب لا يُطلب منه توثيقُ X (أحمد: «إذا دخلت اليوتيوب يسقط شرط تويتر») — صفُّه يُخفى كشريك Gold */
    const gold = isGold(me) || (await partnerViaYoutube());
    const bankDone = !!(details?.iban && details?.bank_name && details?.account_name);
    const phoneDone = !!details?.phone;
    /* 🗑️ D-1364 (١١ أكتوبر ٢٠٢٦، قرارُ أحمد «1 أ» بعد سؤاله «ما تشوف مبالغة طلب صورة هوية؟») — **الهويّةُ خرجت من الاستكمال**
       — نقضٌ معلَنٌ لشطرها في D-858 («إرفاق الـID تبعه»). لم يكن يشترطها حارسٌ واحد: لا `apply_partner` ولا `request_payout`
       (آيبانٌ واسمُ حسابٍ وحدَهما)، والتحويلاتُ لم تُفتح — **فكانت أخطرَ بياناتٍ في المنتج تُجمع بلا غرض**. يُعاد بحثُها مع فتح
       الدفع (والمرجَّحُ رقمٌ لا صورة). ⚖️ الملفُّ المرفوعُ سابقاً والعمودُ `id_file` والمخزنُ `partner-ids` باقيةٌ كما هي («2 ب»). */
    const setupDone = (xDone || gold) && bankDone && phoneDone;
    const url = state.code ? siteUrl(`/p/${state.code}`) : "";
    /* 🆕 D-901: الرصيدُ يُقرأ لا يُثبَّت — `partner_balance` صفرٌ اليوم
       **بالواقع** (لا قناةَ دفع)، وهي الموضعُ الوحيد الذي يتغيّر يومَ الفتح.
       **فالزرُّ يقول «بانتظار الربط» ما دام صفراً، ويصير طلباً حقيقيّاً
       من نفسِه حين يبلغ الحدّ** — لا ثابتَ يُنسى ولا سطرَ يُعدَّل. */
    const [available, payouts, earnings] = await Promise.all([
      me ? getMyPartnerBalance(me.id) : Promise.resolve(0),
      getMyPayoutRequests(),
      getMyPartnerEarnings(),
    ]);
    const hasPendingPayout = payouts.some((r) => r.status === "pending");
    const canRequest = available >= 100 && !hasPendingPayout;
    /* 🆕 هجرة ٢٣٨ — «قيد التعليق» عمولاتٌ في ثلاثينها الأولى (نصُّ «شروط العمولة») — كان يعرض طلباتِ الصرف المعلّقة،
       وهي في قائمتها أسفل اللوحة */
    const pending = earnings?.on_hold ?? 0;
    const payoutStatus = (st: string) =>
      st === "paid" ? t.prtPayoutStPaid
      : st === "approved" ? t.prtPayoutStApproved
      : st === "rejected" ? t.prtPayoutStRejected
      : t.prtPayoutStPending;
    /* «اشتركوا» قراءةٌ حيّة (هجرة ٢٣٨): أوّلُ اشتراكٍ حقيقيٍّ يختم `subscribed_at` — وقبل الهجرة صفرٌ كما كان */
    const paid = earnings?.subscribed ?? 0;
    const tier = partnerTier(paid);
    const conv = state.clicks > 0 ? Math.round((state.joined / state.clicks) * 100) : 0;
    /* 🆕 هجرة ٢٣٨ — الرصيدُ بهللاتٍ حقيقيّة (عمولةُ ١٨٫٤٨): رقمان بعد الفاصلة، والفاصلةُ العربيّة في العربيّة */
    const money = (n: number) => partnerMoney(n, locale);
    const outlineBtn =
      "rounded-xl border border-accent font-bold text-accent transition disabled:opacity-50 disabled:cursor-not-allowed";
    const pw = partnerWords(locale);
    return (
      <>
        {ended ? (
          <div className={`${settingsCard} p-5 text-center`}>
            <Icon name="info" size={26} className="mx-auto text-muted" />
            <h2 className="mt-2 text-15 font-bold">{pw.endedTitle}</h2>
            <p className="mt-1 text-14 text-muted leading-relaxed">{pw.endedBody}</p>
            {eligible ? (
              <Link href={`${BASE}?tab=partners&apply=1`} replace className={buttonClass({ variant: "surface", size: "sm", className: "mt-3.5" })}>
                {pw.rejoin}
              </Link>
            ) : null}
          </div>
        ) : null}
        {ended && !eligible ? <PartnerReqCard t={t} xOk={xOk} locale={locale} yerr={sp.yerr} /> : null}

        {/* 🆕 **الاستكمالُ في وجه الداخل** (D-858، حكمُه: «لازم أول ما
            يدخل صفحة البارتنر يطلب منه ربط تويتر والبيانات الي
            مااستكملوها») — **مطالبةٌ لا حجب**: يرى لوحتَه كاملةً
            والنقصُ في رأسها — **وبعد الاكتمال تختفي** (D-219) وتسكن
            الكتلةُ ذيلَ اللوحة خلف «بيانات التحويل». */}
        {!setupDone && (
          <section className="space-y-3">
            <SectionTitle>{t.prtSetupTitle}</SectionTitle>
            <p className="px-1 text-12 text-muted">{t.prtSetupBody}</p>
            <PartnerSetupBlock t={t} details={details} xDone={xDone} gold={gold} derr={sp.derr} />
          </section>
        )}

        {/* الأرباحُ المتاحة — كنموذجه: المبلغُ بلون الهوية والسحبُ في الطرف */}
        <div className={`${settingsCard} p-4`}>
          <p className="text-12 font-semibold uppercase tracking-wide text-muted">
            {t.prtEarnLabel}
          </p>
          <p className="mt-1 flex items-baseline gap-2 text-3xl font-extrabold">
            <span>{t.prtCurrency}</span>
            <span className="text-accent tabular-nums">{money(available)}</span>
          </p>
          <p className="mt-0.5 text-14 text-muted tabular-nums">
            {t.prtCurrency} {money(pending)} {t.prtPendingSuffix}
          </p>
          <div className="mt-3 flex items-center justify-between gap-3">
            <span className="text-12 text-muted">{t.prtMinPayout}</span>
            {/* 🆕 D-901: ثلاثُ حالاتٍ صادقة — **صفرٌ = «بانتظار الربط»** (طلبُ
                أحمد بنصّه، ليُرى ولا يُنسى) · دون الحدّ = «سحب» معطَّل ·
                بلغ الحدّ = طلبٌ حقيقيٌّ بالرصيد كلِّه، **والحارسُ في جسم
                `request_payout`** (D-011). */}
            {canRequest ? (
              <form action={requestPayoutAction}>
                <input type="hidden" name="amount" value={available} />
                <button type="submit" className={`${outlineBtn} px-5 py-2 text-14`}>
                  {t.prtRequestPayout}
                </button>
              </form>
            ) : (
              <button type="button" disabled className={`${outlineBtn} px-5 py-2 text-14`}
                      title={available === 0 ? t.prtAwaitingLink : t.prtMinPayout}>
                {available === 0 && !hasPendingPayout ? t.prtAwaitingLink : t.prtWithdraw}
              </button>
            )}
          </div>
          {sp.perr && <p className="mt-2 text-12 text-[color:var(--error)]">⚠ {sp.perr}</p>}
          {sp.pok && <p className="mt-2 text-12 text-[color:var(--success)]">✓ {t.prtPayoutOk}</p>}
        </div>

        {/* 🆕 D-901: طلباتُ التحويل — تظهر حين يكون لها صفٌّ واحدٌ على الأقلّ؛
            **وفراغُها اليوم حقيقيٌّ** فلا تُرسم بطاقةٌ فارغةٌ فوق بطاقةٍ فارغة. */}
        {payouts.length > 0 && (
          <section className="space-y-3">
            <SectionTitle>{t.prtPayoutsListTitle}</SectionTitle>
            <div className={settingsCardRows}>
              {payouts.map((r) => (
                <div key={r.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-14 font-bold tabular-nums" dir="ltr">
                      {t.prtCurrency} {money(r.amount)}
                    </p>
                    <p className="text-12 text-muted">
                      {r.requestedAt ? formatDate(r.requestedAt, t) : ""}
                      {r.note ? ` · ${r.note}` : ""}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-1 text-12 font-bold ${
                      r.status === "paid"
                        ? "bg-[color:var(--success)]/15 text-[color:var(--success)]"
                        : r.status === "rejected"
                          ? "bg-surface-2 text-muted"
                          : "bg-accent/15 text-accent"
                    }`}
                  >
                    {payoutStatus(r.status)}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        {url ? (
          <section>
            <h2 className="px-1 mb-1.5 text-12 font-semibold uppercase tracking-wide text-muted">
              {t.prtYourLink}
            </h2>
            <InviteLinkCard url={url} locale={locale} />
          </section>
        ) : null}

        {/* الأرقامُ الأربعة — نقرات · انضمّوا · اشتركوا · التحويل */}
        <div className={`${settingsCard} grid grid-cols-4 divide-x divide-[color:var(--divider)] rtl:divide-x-reverse text-center`}>
          {(
            [
              [num(state.clicks, locale), t.prtStatClicks, ""],
              [num(state.joined, locale), t.prtStatJoined, ""],
              [num(paid, locale), t.prtStatPaid, ""],
              [num(conv, locale), t.prtStatConv, "%"],
            ] as const
          ).map(([n, label, unit]) => (
            <div key={label} className="py-3.5 px-1">
              <span className="block text-22 font-bold tabular-nums" dir="ltr">
                {n}
                {unit && <span className="ms-0.5 text-12 font-bold text-muted">{unit}</span>}
              </span>
              <span className="block text-12 text-muted mt-0.5">{label}</span>
            </div>
          ))}
        </div>

        {ended ? null : (<>
        {/* عمولتك وثلاثُ رقائقِ شروطٍ مصغّرة كنموذجه (D-781) — 🆕 T818 (التصميم «ج»): **نسبةُ مشتركك القادم** ومسارُ المستويات
            (٢٥ ← ٣٠ ← ٣٥٪) وكم بقي — بعددِ «اشتركوا» نفسِه الذي يحسب به الخادمُ النسبة (`partnerShareFor`) */}
        <div className={`${settingsCard} p-4`}>
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-15 font-bold">{t.prtCommTitle}</h2>
            <span className="text-12 text-muted tabular-nums">{t.prtTierPaid(paid)}</span>
          </div>
          <p className="mt-1 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-accent tabular-nums">{partnerRateLabel(tier.share, locale)}</span>
            <span className="text-12 text-muted">{t.prtTierNext}</span>
          </p>
          <div className="mt-3 flex gap-1.5" aria-hidden>
            {PARTNER_TIERS.map((step, i) => {
              const end = PARTNER_TIERS[i + 1]?.from ?? step.from;
              const fill = end === step.from ? (paid + 1 >= step.from ? 1 : 0) : Math.min(1, Math.max(0, (paid + 1 - step.from) / (end - step.from)));
              return (
                <span key={step.from} className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
                  <span className="block h-full w-full origin-left rounded-full bg-accent rtl:origin-right" style={{ transform: `scaleX(${fill})` }} />
                </span>
              );
            })}
          </div>
          <div className="mt-1.5 flex gap-1.5 text-12 font-bold text-muted tabular-nums">
            {PARTNER_TIERS.map((step) => (
              <span key={step.from} className={`flex-1 text-center ${tier.share >= step.share ? "text-accent" : ""}`}>{partnerRateLabel(step.share, locale)}</span>
            ))}
          </div>
          <p className="mt-2.5 text-14 font-semibold">
            {tier.next ? t.prtTierLeft(tier.next.left, partnerRateLabel(tier.next.share, locale)) : t.prtTierTop}
          </p>
          <p className="mt-1 text-14 text-muted">{t.prtCommBody}</p>
          <div className="mt-3.5 flex items-center divide-x divide-[color:var(--divider)] rtl:divide-x-reverse">
            {(
              [
                ["people", t.prtChipDirect],
                ["calendar", t.prtChipHold],
                ["chart", t.prtChipNet],
              ] as const
            ).map(([icon, label]) => (
              <span key={label} className="flex flex-1 items-center justify-center gap-1.5 px-1 text-12 whitespace-nowrap">
                <Icon name={icon} size={15} className="shrink-0 text-muted" />
                {label}
              </span>
            ))}
          </div>
        </div>
        </>)}

        {/* حركةُ الأرباح — 🆕 هجرة ٢٣٨: سطورُ الدفتر (عمولةٌ · استرجاع) بآخرها أوّلاً، وفارغةٌ بحقٍّ حتى أوّل دفعة */}
        <section className="space-y-3">
          <SectionTitle>{t.prtActivityTitle}</SectionTitle>
          {earnings?.recent.length ? (
            <div className={settingsCardRows}>
              {earnings.recent.map((r, i) => (
                <div key={`${r.created_at}-${i}`} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-14 font-semibold">{r.kind === "reversed" ? t.prtActReversed : t.prtActEarned}</p>
                    <p className="text-12 text-muted">{timeAgo(r.created_at, t)}</p>
                  </div>
                  <span className={`text-14 font-bold tabular-nums ${r.kind === "reversed" ? "text-error" : "text-accent"}`} dir="ltr">
                    {t.prtCurrency} {money(r.amount)}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className={`${settingsCard} p-6 text-center`}>
              <span className="mx-auto grid size-14 place-items-center rounded-full bg-surface-2">
                <Icon name="card" size={24} className="text-accent" />
              </span>
              <p className="mt-3 text-15 font-bold">{t.prtNoEarnTitle}</p>
              <p className="mt-1 text-14 text-muted">{t.prtNoEarnBody}</p>
            </div>
          )}
        </section>

        {/* 🗑️ 🆕 **وسقطت بطاقةُ «إكمال الإعداد» الميّتة** (D-858 —
            نسخُ D-770c): كانت «غير محدّدة/مطلوب» وزرّاً معطّلاً صادقاً
            يومَ لا بابَ للبيانات — **وصار البابُ حقيقيّاً فبقاؤها
            سطحين لمعنًى واحد** (القاعدة ٦). **وبعد الاكتمال تسكن
            الكتلةُ هنا خلف سطرٍ مطويّ** — تعديلُ آيبانٍ فعلٌ نادرٌ لا
            بطاقةٌ دائمة. */}
        {setupDone && (
          <Disclosure label={t.prtDetailsTitle}>
            <PartnerSetupBlock t={t} details={details} xDone={xDone} gold={gold} derr={sp.derr} />
          </Disclosure>
        )}

        <Disclosure label={t.prtTermsLink}>
          <TermsCard t={t} />
        </Disclosure>

        {/* 🆕 T853 — **إنهاءُ الشراكة** في ذيل اللوحة (أحمد «١ب»): خلف سطرٍ مطويٍّ يشرح الثمنَ قبل الزرّ — فعلٌ نادرٌ لا يُضغط خطأً */}
        {ended ? null : (
          <details className="text-center">
            <summary className="mx-auto block w-fit cursor-pointer list-none text-14 font-bold text-[color:var(--error)] [&::-webkit-details-marker]:hidden">
              {pw.leave}
            </summary>
            <div className={`${settingsCard} mt-3 p-4 text-center`}>
              <p className="text-15 font-bold">{pw.leaveAsk}</p>
              <p className="mt-1 text-14 text-muted leading-relaxed">{pw.leaveBody}</p>
              <form action={leavePartnership} className="mt-3.5">
                <button type="submit" className={buttonClass({ variant: "danger", full: true })}>
                  {pw.leave}
                </button>
              </form>
            </div>
          </details>
        )}
      </>
    );
  }

  /* ———— قيدُ المراجعة (بلا تعديل): تاريخٌ ووعدُ إبلاغٍ وزرّان ———— */
  if (state.appStatus === "pending" && !editing) {
    /* 🆕 T921 — طلبٌ بقناة يوتيوب: الرمزُ الذي يوضع في وصفها، فوق بطاقة «قيد المراجعة» */
    const yt = await getMyYoutubeApplication();
    const pw = partnerWords(locale);
    return (
      <>
        {yt ? (
          <div className={`${settingsCard} space-y-2 p-4`}>
            <p className="text-14 font-bold">{pw.ytCodeTitle}</p>
            <p className="select-all rounded-control border border-accent bg-surface-2 px-3 py-2.5 text-center text-18 font-bold tracking-widest" dir="ltr">
              {yt.code}
            </p>
            <p className="text-12 text-muted leading-relaxed">{pw.ytCodeBody}</p>
            <p className="text-12 text-muted">
              {pw.ytChannel}:{" "}
              <a href={yt.channel} target="_blank" rel="noopener noreferrer nofollow" className="text-accent" dir="ltr">
                {shortChannel(yt.channel)}
              </a>
            </p>
          </div>
        ) : null}
        <div className={`${settingsCard} p-5 text-center`}>
          <Icon name="hourglass" size={26} className="mx-auto text-accent" />
          <h2 className="mt-2 text-15 font-bold">{t.prtUnderReview}</h2>
          <p className="mt-1 text-14 text-muted">{t.prtReviewBody}</p>
          {state.appliedAt && (
            <p className="mt-1 text-12 text-muted">
              {t.prtAppliedAt(formatDate(state.appliedAt, t))}
            </p>
          )}
          <div className="mt-3.5 flex items-center justify-center gap-2">
            {/* 🆕 T871 — «تعديل الطلب» سقط: الطلبُ بلا خانات، وإعادةُ إرساله كانت تمحو خاناتِ طلبٍ أُرسل بالنموذج الطويل */}
            <form action={withdrawApplication}>
              <button
                type="submit"
                className={buttonClass({ variant: "surface", size: "sm" })}
              >
                {t.prtCancelApp}
              </button>
            </form>
          </div>
        </div>
        <Disclosure label={t.prtTermsLink}>
          <TermsCard t={t} />
        </Disclosure>
      </>
    );
  }

  /* ———— النموذج: تقديمٌ جديد / تعديلٌ / إعادةُ تقديمٍ بعد رفض ———— */
  if (showForm) {
    /* 🆕 **ولا نموذجَ لمن لم يستوفِ** (D-855) — **حتى من كتب `?apply=1`
       بيده**: تُعرض البطاقةُ مكانَه، **ونموذجٌ يُملأ ثم يُرفض عند
       البابِ إهدارٌ لعشر خاناتٍ كُتبت** (روح D-217). */
    if (!eligible) {
      return (
        <>
          <PartnerReqCard t={t} xOk={xOk} locale={locale} yerr={sp.yerr} />
          <Disclosure label={t.prtTermsLink}>
            <TermsCard t={t} />
          </Disclosure>
        </>
      );
    }
    const pw = partnerWords(locale);
    const xHandle = sanitizeSocials(me?.socials).x ?? null;
    return (
      <>
        {state.appStatus === "rejected" && (
          <div className={`${settingsCard} p-4 text-center`}>
            <Icon name="info" size={24} className="mx-auto text-muted" />
            <h2 className="mt-2 text-15 font-bold">{t.prtRejectedTitle}</h2>
            <p className="mt-1 text-14 text-muted">{t.prtRejectedBody}</p>
          </div>
        )}

        {sp.err && (
          <p className="text-14 text-[color:var(--error)] px-1">⚠ {sp.err}</p>
        )}

        <form action={submitApplication}>
          <SettingsGroup label={t.prtApplyTitle}>
            <div className="pb-3.5">
              {/* 🆕 T871 — لا خانات (أحمد: «مو لازم يكتب شي غير كذا»): حسابُه في X الموثّق يُرسل مع الطلب، يُرى هنا ولا يُحرَّر */}
              <div className="p-3.5 pb-0">
                <span className="block mb-1.5 text-12 font-semibold text-muted">{pw.formAccount}</span>
                <p className="text-14 font-semibold" dir="ltr">
                  {xHandle ? `@${xHandle}` : "—"}
                </p>
                <p className="mt-1.5 text-12 text-muted leading-relaxed">{xHandle ? pw.formAccountNote : pw.formNoAccount}</p>
              </div>
              <label className="flex items-center gap-2.5 px-3.5 pt-3.5 text-14">
                <input type="checkbox" name="terms" required className="size-4 accent-accent" />
                {t.prtTermsAgree}
              </label>
              <div className="px-3.5 pt-3.5">
                <button type="submit" disabled={!xHandle} className={buttonClass({ full: true })}>
                  {t.prtSubmit}
                </button>
              </div>
            </div>
          </SettingsGroup>
        </form>

        <TermsCard t={t} />
      </>
    );
  }

  /* ———— ما قبل التقديم — وجهُ نموذجه حرفاً، والقطعةُ نفسُها في الصفحة العامّة `/partners` (T853) ———— */
  /* 🆕 الزرُّ لمن استوفى الشرطَ وحدَه (D-855) — ولغيره بطاقةُ الشرط تحت البطاقة مباشرةً، فالغائبُ يُشرَح لا يُخفى (D-063) */
  return (
    <PartnerIntro
      t={t}
      locale={locale}
      cta={
        eligible ? (
          <Link href={`${BASE}?tab=partners&apply=1`} replace className={buttonClass({ size: "lg", full: true })}>
            {t.prtApplyJoin}
          </Link>
        ) : null
      }
      afterHero={eligible ? null : <PartnerReqCard t={t} xOk={xOk} locale={locale} yerr={sp.yerr} />}
    />
  );
}


