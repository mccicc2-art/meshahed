import { num, type Dict, type Locale } from "@/core/i18n";
import { partnerWords } from "@/core/partnerWords";
import { partnerExample, partnerMoney, PARTNER_EXAMPLE_PRICE } from "@/core/billing";
import { Icon } from "@/components/Icon";
import { SettingsGroup, settingsCard, settingsCardRows } from "@/components/settings/SettingsGroup";
import { SettingsRow } from "@/components/settings/SettingsRow";

/**
 * 🆕 T853 — **وجهُ Loopz Partners قبل التقديم، قطعةٌ واحدةٌ لموضعين** (أحمد ٨ ديسمبر «٣أ … الصفحة تفتح له نفس الصفحة»):
 * تبويبُ الشركاء في الإعدادات (`/profile/settings/invites?tab=partners`) والصفحةُ العامّةُ التي تُرسَل لصنّاع المحتوى (`/partners`).
 * كانت في صفحة الإعدادات وحدها؛ ونسخُها للصفحة العامّة كان سيُنبت نسختين تفترقان مع أوّل تعديلٍ في النسب أو الشروط (القاعدة ٣).
 * الفرقُ بين الموضعين يدخل من الخارج: الزرّ (أو لا زرّ لمن لم يستوفِ)، وما تحت البطاقة، وخطواتُ التقديم بدل «كيف يعمل» للزائر.
 */

/** عنوانُ قسمٍ بنمط النموذج — نصٌّ عريضٌ خارج البطاقة لا تسميةُ مجموعة */
export function SectionTitle({ children, end }: { children: React.ReactNode; end?: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between px-1 -mb-1">
      <h2 className="text-15 font-bold">{children}</h2>
      {end}
    </div>
  );
}

/** «الشروط» خلف سطرٍ مسطَّرٍ يتوسّط الصفحة — كما في النموذج، والمتنُ حاضرٌ بلمسة */
export function Disclosure({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <details>
      <summary className="block w-fit mx-auto text-14 text-muted underline underline-offset-4 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
        {label}
      </summary>
      <div className="mt-3 text-start">{children}</div>
    </details>
  );
}

/** 🆕 مثالُ «شروط العمولة» من السعر في الكود (`partnerExample`) — لا رقمٌ منسوخٌ بيد يفترق عن الحساب يومَ يتبدّل */
function exampleOf(price: number, locale: Locale): [string, string, string] {
  const { net, commission } = partnerExample(price);
  return [partnerMoney(price, locale), partnerMoney(net, locale), partnerMoney(commission, locale)];
}

export function TermsCard({ t }: { t: Dict }) {
  return (
    <SettingsGroup label={t.prtTermsTitle}>
      {[t.prtTermRate, t.prtTermExample(...exampleOf(PARTNER_EXAMPLE_PRICE, t.code)), t.prtTermDirect, t.prtTermHold, t.prtTermRefund, t.prtTermMin, t.prtTermNature].map(
        (line) => (
          <p key={line} className="flex items-center gap-2.5 p-3.5 text-14 leading-relaxed">
            <Icon name="shield" size={15} className="shrink-0 text-accent" />
            {line}
          </p>
        ),
      )}
      {/* الصدقُ في وجه الصفحة: لا مالَ قبل فتح الاشتراكات (حكمُه + D-217) */}
      <p className="flex items-center gap-2.5 p-3.5 text-14 leading-relaxed text-muted">
        <Icon name="clock" size={15} className="shrink-0" />
        {t.prtMoneyLater}
      </p>
    </SettingsGroup>
  );
}

/** خطوةٌ مرقّمة — «كيف يعمل» في التبويب و«ثلاث خطوات للتقديم» في الصفحة العامّة صفٌّ واحد */
function Steps({ title, steps, locale }: { title: string; steps: readonly (readonly [string, string])[]; locale: Locale }) {
  return (
    <section className="space-y-3">
      <SectionTitle>{title}</SectionTitle>
      <div className={settingsCardRows}>
        {steps.map(([head, sub], i) => (
          <p key={head} className="flex items-center gap-3 p-3.5">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-surface-2 text-14 font-bold text-accent tabular-nums">
              {num(i + 1, locale)}
            </span>
            {/* 🗑️ ولا سهمَ في الخطوات (D-849): شرحٌ لا أبواب — السهمُ يقول «بابٌ يُفتح» */}
            <span className="min-w-0 flex-1">
              <span className="block text-14 font-bold">{head}</span>
              <span className="block text-12 text-muted mt-0.5">{sub}</span>
            </span>
          </p>
        ))}
      </div>
    </section>
  );
}

export function PartnerIntro({
  t,
  locale,
  cta,
  kicker,
  hint,
  afterHero,
  steps,
}: {
  t: Dict;
  locale: Locale;
  /** زرُّ التقديم — `null` لمن لم يستوفِ الشرط (بطاقتُه في `afterHero` تشرح ما ينقص، D-855) */
  cta: React.ReactNode;
  kicker?: string;
  /** سطرٌ تحت الزرّ العلويّ — للزائر: «تسجّل الدخول بحساب Google…» */
  hint?: string;
  afterHero?: React.ReactNode;
  /** خطواتٌ بدل «كيف يعمل» — للزائر خطواتُ التقديم نفسُها */
  steps?: { title: string; rows: readonly (readonly [string, string])[] };
}) {
  return (
    <>
      <div className={`${settingsCard} p-6 text-center`}>
        {kicker ? (
          <span className="inline-block rounded-full border border-accent/30 bg-accent/10 px-2.5 py-0.5 text-12 font-bold text-accent">
            {kicker}
          </span>
        ) : (
          <Icon name="people" size={40} className="mx-auto text-accent" strokeWidth={1.4} />
        )}
        <h2 className="mt-3 text-24 font-extrabold leading-tight">
          {t.prtHeroTitle1}
          <br />
          {t.prtHeroTitle2}
        </h2>
        <p className="mt-2 text-14 text-muted leading-relaxed">{t.prtHeroBody}</p>
        {cta ? <div className="mt-4">{cta}</div> : null}
        {cta && hint ? <p className="mt-2 text-12 text-muted">{hint}</p> : null}
      </div>

      {afterHero}

      {/* T818 — «٢٥–٣٥٪ · سنة · ١٠٠ ريال» (D-782): اسمُ المفتاح يصف موضعَ الخانة لا قيمتَها، فقيمتُها تبدّلت مرّتين في ساعة */}
      <div className={`${settingsCard} grid grid-cols-3 divide-x divide-[color:var(--divider)] rtl:divide-x-reverse text-center`}>
        {(
          [
            [t.prtValRate, t.prtStatCommission],
            [t.prtValPeriod, t.prtStatPeriod],
            [t.prtValMin, t.prtStatMin],
          ] as const
        ).map(([v, label]) => (
          <div key={label} className="py-3.5 px-1">
            <span className="block text-22 font-extrabold tabular-nums text-accent">{v}</span>
            <span className="block text-12 text-muted mt-0.5">{label}</span>
          </div>
        ))}
      </div>

      {/* T818 — «ماذا تحصل كشريك» (أحمد «١أ»: المزايا قائمةً قبل التقديم) — صفوفُ الإعدادات نفسُها بلا سهم: شرحٌ لا أبواب */}
      <section className="space-y-3">
        <SectionTitle>{t.prtPerksTitle}</SectionTitle>
        <div className={settingsCardRows}>
          <SettingsRow icon="trending" title={t.prtPerkTier} subtitle={t.prtPerkTierSub} />
          <SettingsRow icon="sparkle-star" title={t.prtPerkPlus} subtitle={t.prtPerkPlusSub} />
          <SettingsRow icon="person-plus" title={t.prtPerkGift} subtitle={t.prtPerkGiftSub} />
          <SettingsRow icon="chart" title={t.prtPerkBadge} subtitle={t.prtPerkBadgeSub} />
        </div>
      </section>

      <Steps
        title={steps?.title ?? t.prtHowTitle}
        steps={
          steps?.rows ??
          ([
            /* 🆕 T871 — الطلبُ صار ضغطةً بحساب X الموثّق، فلا «أخبرنا أين تنشر» */
            [t.prtStep1, partnerWords(locale).step1Sub],
            [t.prtStep2, t.prtStep2Sub],
            [t.prtStep3, t.prtStep3Sub],
          ] as const)
        }
        locale={locale}
      />

      <section className="space-y-3">
        <SectionTitle>{t.prtWhoTitle}</SectionTitle>
        <div className={settingsCardRows}>
          <p className="p-3.5 text-14 font-bold">{t.prtWhoHead}</p>
          {[t.prtWho1, t.prtWho2, t.prtWho3].map((line) => (
            <p key={line} className="flex items-center gap-2.5 p-3.5 text-14">
              <span className="grid size-5 shrink-0 place-items-center rounded-full border-[1.5px] border-accent">
                <Icon name="check" size={11} className="text-accent" strokeWidth={2.2} />
              </span>
              {line}
            </p>
          ))}
        </div>
      </section>

      {cta}

      <Disclosure label={t.prtTermsLink}>
        <TermsCard t={t} />
      </Disclosure>

      <p className="text-center text-12 text-muted">{t.prtReviewNote}</p>
    </>
  );
}
