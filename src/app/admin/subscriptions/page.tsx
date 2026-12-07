import { notFound } from "next/navigation";
import Link from "next/link";
import { getAmAdmin } from "@/lib/data";
import { getAdminBilling, getAdminSubscribers, PROVIDERS, type AdminBilling } from "@/lib/admin";
import { pillClass, type PillTone } from "@/components/admin/style";
import { Avatar } from "@/components/Avatar";
import { Icon } from "@/components/Icon";
import { buttonClass } from "@/components/ui/Button";
import {
  groupSubscribers,
  isTrial,
  planLabel,
  subscriberLine,
  type AdminSubscriber,
  type AdminSubscribers,
} from "@/core/adminSubscribers";

/**
 * 🆕 **الاشتراكات** (المهمّة ٦٠١ · أحمد ٢٧ نوفمبر: «ملخّص الاشتراكات مستقلّ»).
 *
 * 🔴 **الفجوةُ التي تسدّها**: المتجرُ والعمولةُ يعملان منذ نوفمبر (الهجرة ٢٣٨) ولا صفحةَ في الإدارة تقرأ
 * `subscriptions` أو `billing_events` أو `partner_commissions` — فلا يُعرف كم مشتركاً حقيقيّاً، ولا أحداثَ دفعٍ عالقة.
 *
 * 🔑 **ثلاثةُ أصنافٍ لا تُجمع أبداً** (الحقيقيُّ من المتجر · المنحُ اليدويّة · تجاربُ sandbox): جمعُها جعل ثمانيةَ
 * صفوفٍ تُقرأ «ثمانيةَ مشتركين» في مراجعة اليوم وليس بينها شراءٌ واحد. والتصنيفُ في القاعدة (`admin_billing_summary`).
 *
 * 🔑 **وأوّلُ اشتراكٍ حقيقيٍّ بابُ تذكير** (أحمد: «ذكرني بالرخصة مع اول اشتراك حقيقي»): مفتاحُ TMDB غيرُ تجاريّ،
 * فيظهر التنبيهُ هنا وفي النظرة العامّة يومَ يصل — ويختفي حين يُحدَّث سطرُ TMDB في `PROVIDERS`.
 *
 * 🆕 **والمشتركون أنفسُهم** (المهمّة ٧١٨ · أحمد ٢ ديسمبر: «حدث صفحة الادمن بحيث اشوف المشتركين»، واختار التصميم «ج»):
 * الصفحةُ كانت أعداداً، و«١ مشترك حقيقيّ» بلا اسمٍ خلفه سؤالٌ لا جواب — فسأل «من المشترك؟». فصارت الأسماءُ أوّلَ ما يُقرأ،
 * **مرتَّبةً بما يحتاج نظرَه**: من ألغى التجديد أو تعذّر دفعُه، ثمّ النشِط، ثمّ من انتهى، والمنحُ اليدويّةُ مطويّةٌ آخراً
 * لأنّها ليست دفعاً. والتصنيفُ في القاعدة (`admin_subscribers` · الهجرة ٢٩٦) بالحدِّ الذي تعدّ به الأعدادُ أدناه.
 *
 * 🔑 **بلا شريط تقدّم**: القاعدةُ لا تحفظ بدايةَ الفترة، وشريطٌ يُرسم من نهايتها وحدَها قرأه المراجعُ معكوساً
 * (شبهُ الفارغ = «يكاد ينتهي»). «بعد 29 يوماً» تقول الشيءَ نفسَه بلا التباس.
 * 🔑 **وبطاقةٌ واحدةٌ لكلِّ مشترك** (المراجعةُ المستقلّة): الأعدادُ أدناه تعدّ الصفوف، ومن رقّى خطّتَه يحمل صفَّين يومين —
 * فقد يزيد عددٌ هناك واحداً عن البطاقات هنا، والبطاقاتُ هي الأصدق. و«تعذّر الدفع» هنا يُعدّ هناك مع «يتجدّد».
 * 🔑 **والبطاقةُ بابٌ إلى صفحة المستخدمين** لا نافذةٌ ثانية: «أظهر البريد» المسجَّلُ في سجلّ الإدارة هناك، ونسخةٌ ثانيةٌ منه هنا خطأ.
 */
export const dynamic = "force-dynamic";

const fmt = (n: number | null | undefined) => (n ?? 0).toLocaleString("en-US");
const sar = (n: number | null | undefined) => `${(n ?? 0).toFixed(2)} ر.س`;
const riyadh = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("ar-SA", { timeZone: "Asia/Riyadh", dateStyle: "medium", timeStyle: "short" }) : "—";

const STORE_AR: Record<string, string> = { app_store: "App Store", play_store: "Google Play", stripe: "الويب" };
const PLAN_AR: Record<string, string> = { plus: "Plus", gold: "Gold" };

function Stat({ label, value, sub, warn }: { label: string; value: string; sub?: string; warn?: boolean }) {
  return (
    <div className="rounded-control bg-surface-2 px-3 py-2.5">
      <p className="text-12 text-muted">{label}</p>
      <p className={`mt-0.5 text-20 font-bold tabular-nums${warn ? " text-error" : ""}`} dir="ltr">
        {value}
      </p>
      {sub ? <p className="text-12 text-muted">{sub}</p> : null}
    </div>
  );
}

/** أوّلُ ما يُرسم من كلِّ مجموعة — والباقي خلف «اعرض الباقي»: مئتا مشتركٍ لا يصيرون مئتَي بطاقةٍ قبل الأعداد */
const FIRST = 10;

function SubCard({ r, now }: { r: AdminSubscriber; now: number }) {
  const name = r.nickname || r.username || "عضو";
  const line = subscriberLine(r, now);
  const plan = planLabel(r.plan, r.product_id);
  /* البحثُ بالمعرّف لا بالاسم: الاسمُ يطابق جزئيّاً («ali» تجلب خمسةً وعشرين حساباً أحدثَ منه) والنافذةُ لا تُفتح
     إلّا لصفٍّ في النتائج — والمعرّفُ يطابق صاحبَه وحدَه */
  const href = `/admin/users?${new URLSearchParams({ q: r.user_id, u: r.user_id }).toString()}`;
  return (
    <Link
      href={href}
      aria-label={`افتح حساب ${name}`}
      className="block rounded-control bg-surface-2 p-3 space-y-2.5 hover:brightness-110"
    >
      <div className="flex items-center gap-2.5">
        <Avatar src={r.avatar_url} name={name} size={38} alt="" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-14 font-bold">{name}</p>
          {r.username ? (
            /* `dir="ltr"` يحفظ «@» قبل الاسم، و`text-right` تُبقي السطرَ تحت الاسم لا في الطرف الآخر من البطاقة */
            <p className="truncate text-right text-12 text-muted" dir="ltr">
              @{r.username}
            </p>
          ) : null}
        </div>
        {r.grp === "attention" ? (
          <span className={pillClass(r.why === "payment" ? "bad" : "warn")}>
            {r.why === "payment" ? "تعذّر الدفع" : isTrial(r) ? "ألغى في التجربة" : "ألغى التجديد"}
          </span>
        ) : (
          /* الشارةُ الصامتةُ بلون البطاقة نفسِه — فالحدُّ هو ما يرسمها */
          <span className={pillClass("mute", "border border-border")}>{plan}</span>
        )}
        <Icon name="chevron-down" size={14} className="shrink-0 -rotate-90 rtl:rotate-90 text-muted" />
      </div>
      <div className="flex items-baseline justify-between gap-3 text-12 text-muted">
        <span className="min-w-0">
          {/* من يحتاج نظراً شارتُه حالُه، فتُكتب خطّتُه في السطر كي لا تضيع */}
          {r.grp === "attention" ? `${plan} · ` : ""}
          {line.text}
        </span>
        {line.aside ? <span className="shrink-0 whitespace-nowrap text-foreground">{line.aside}</span> : null}
      </div>
    </Link>
  );
}

/** زرُّ الطيّ: `<details>` بلا سكربت — الصفحةُ خادميّةٌ كلُّها، وزرٌّ يحتاج حالةً يجرّ مكوّناً عميلاً لأجل سطر */
const foldClass = `${buttonClass({ variant: "surface", size: "sm" })} min-h-11 cursor-pointer list-none [&::-webkit-details-marker]:hidden`;

function Cards({ rows, now }: { rows: AdminSubscriber[]; now: number }) {
  const rest = rows.slice(FIRST);
  return (
    <div className="space-y-2">
      {rows.slice(0, FIRST).map((r) => (
        <SubCard key={r.id} r={r} now={now} />
      ))}
      {rest.length > 0 ? (
        /* مجموعةٌ مسمّاة: هذا الطيُّ يسكن داخل طيِّ المنح، و`group-open` بلا اسمٍ تقرأ أيَّ أبٍ مفتوح */
        <details className="group/more space-y-2">
          <summary className={`${foldClass} w-full`}>
            <span className="group-open/more:hidden">
              اعرض الباقي · <span dir="ltr">{fmt(rest.length)}</span>
            </span>
            <span className="hidden group-open/more:inline">اطوِ الباقي</span>
          </summary>
          {rest.map((r) => (
            <SubCard key={r.id} r={r} now={now} />
          ))}
        </details>
      ) : null}
    </div>
  );
}

function Group({
  title,
  tone,
  rows,
  empty,
  now,
}: {
  title: string;
  tone: PillTone;
  rows: AdminSubscriber[];
  empty: string;
  now: number;
}) {
  return (
    <section className="rounded-xl bg-surface p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-14 font-bold">{title}</h2>
        <span className={pillClass(rows.length > 0 ? tone : "mute")} dir="ltr">
          {fmt(rows.length)}
        </span>
      </div>
      {rows.length === 0 ? <p className="text-13 text-muted leading-relaxed">{empty}</p> : <Cards rows={rows} now={now} />}
    </section>
  );
}

function Subscribers({ subs }: { subs: AdminSubscribers | null }) {
  if (!subs) {
    return (
      <p className="text-12 text-muted leading-relaxed">
        تعذّر عرضُ أسماء المشتركين الآن — إن لم تُشغَّل الهجرة ٢٩٦ بعدُ فستظهر بعدها. الأعدادُ أدناه من قراءةٍ مستقلّةٍ وهي سليمة.
      </p>
    );
  }
  /* ساعةُ القاعدة لا ساعةُ الخادم: «بعد 29 يوماً» تُعدّ من اللحظة التي صُنّفت فيها الصفوف */
  const now = Date.parse(subs.at);
  const g = groupSubscribers(subs.rows);
  return (
    <>
      <Group
        title="يحتاج نظرك"
        tone="warn"
        rows={g.attention}
        now={now}
        empty="لا أحد اليوم. يظهر هنا من ألغى التجديد أو تعذّر دفعُ تجديده."
      />
      <Group title="نشِط ويتجدّد" tone="ok" rows={g.active} now={now} empty="لا مشترك نشِط من المتجر الآن." />
      <Group title="انتهى في آخر ثلاثين يوماً" tone="mute" rows={g.ended} now={now} empty="لا أحد." />
      {subs.total > subs.rows.length ? (
        <p className="text-12 text-muted leading-relaxed">
          يُعرض أوّلُ <span dir="ltr">{fmt(subs.rows.length)}</span> من <span dir="ltr">{fmt(subs.total)}</span> — الأقربُ نهايةً أوّلاً.
        </p>
      ) : null}
      <section className="rounded-xl bg-surface p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-14 font-bold">منح يدويّة فعّالة</h2>
          <span className={pillClass("mute")} dir="ltr">
            {fmt(g.manual.length)}
          </span>
        </div>
        {g.manual.length === 0 ? (
          <p className="text-13 text-muted leading-relaxed">لا منحة فعّالة الآن.</p>
        ) : (
          <details className="group/manual space-y-3">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
              <span className="min-w-0 text-12 text-muted leading-relaxed">ليست اشتراكات مدفوعة، فلا تُعدّ مع المشتركين.</span>
              <span className={`${foldClass} shrink-0`}>
                <span className="group-open/manual:hidden">اعرضها</span>
                <span className="hidden group-open/manual:inline">اطوِها</span>
              </span>
            </summary>
            <Cards rows={g.manual} now={now} />
          </details>
        )}
      </section>
    </>
  );
}

function Body({ b, subs }: { b: AdminBilling; subs: AdminSubscribers | null }) {
  const tmdbFree = PROVIDERS.find((p) => p.name === "TMDB")?.paid === false;
  return (
    <>
      {/* ——— التذكيرُ الذي طلبه أحمد ——— */}
      {b.real.first_at && tmdbFree ? (
        <section className="rounded-xl border border-error/50 bg-surface p-4 space-y-1">
          <h2 className="text-14 font-bold text-error">راجع رخصة TMDB التجاريّة</h2>
          <p className="text-13 leading-relaxed">
            وصل أوّلُ اشتراكٍ حقيقيٍّ في {riyadh(b.real.first_at)}. مفتاحُ TMDB الحاليّ مجانيٌّ غيرُ تجاريّ، والرخصةُ
            التجاريّةُ شرطٌ عند تحقيق دخل — والكتالوجُ وصورُ الأعمال كلُّها منهم.
          </p>
        </section>
      ) : (
        <p className="text-12 text-muted leading-relaxed">
          تذكيرٌ مسجَّل: حين يصل أوّلُ اشتراكٍ حقيقيٍّ يظهر هنا وفي النظرة العامّة تنبيهُ رخصة TMDB التجاريّة.
        </p>
      )}

      {/* ——— المشتركون أنفسُهم، بما يحتاج نظراً أوّلاً (٧١٨) ——— */}
      <Subscribers subs={subs} />

      {/* ——— ١) المتجر ——— */}
      <section className="rounded-xl bg-surface p-4 space-y-3">
        <h2 className="text-14 font-bold">
          اشتراكاتُ المتجر الحقيقيّة{" "}
          <span className="text-12 font-normal text-muted">— دفعٌ فعليٌّ عبر RevenueCat، بلا تجارب ولا منح</span>
        </h2>
        {b.real.ever === 0 ? (
          <p className="text-14 text-muted">لم يصل أيُّ اشتراكٍ حقيقيٍّ بعد.</p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              <Stat label="نشِط الآن" value={fmt(b.real.active)} sub={`${fmt(b.real.renewing)} يتجدّد`} />
              <Stat label="ألغى ويبقى حتى نهاية فترته" value={fmt(b.real.cancel_pending)} />
              <Stat label="جديد ٣٠ يوماً" value={fmt(b.real.new_30d)} />
              <Stat label="انتهى مؤخّراً" value={fmt(b.real.ended_30d)} sub="تقريباً في ٣٠ يوماً" />
              <Stat label="منذ البداية" value={fmt(b.real.ever)} sub={`أوّلُه ${riyadh(b.real.first_at)}`} />
            </div>
            {b.real.by_product.length > 0 ? (
              <ul className="divide-y divide-border">
                {b.real.by_product.map((p, i) => (
                  <li key={i} className="flex items-center gap-2 py-2 text-13">
                    <span className={pillClass(p.plan === "gold" ? "warn" : "mute")}>
                      {PLAN_AR[p.plan ?? ""] ?? p.plan ?? "—"}
                    </span>
                    <span className="min-w-0 flex-1 truncate">
                      {STORE_AR[p.store ?? ""] ?? p.store ?? "—"} ·{" "}
                      <code className="text-12 text-muted" dir="ltr">{p.product ?? "—"}</code>
                    </span>
                    <b className="tabular-nums" dir="ltr">{fmt(p.n)}</b>
                  </li>
                ))}
              </ul>
            ) : null}
          </>
        )}
      </section>

      {/* ——— ٢) من يملك المزايا الآن ——— */}
      <section className="rounded-xl bg-surface p-4 space-y-3">
        <h2 className="text-14 font-bold">
          من يملك المزايا الآن{" "}
          <span className="text-12 font-normal text-muted">— بكلِّ مصادرها: المتجر والمنحُ والشركاء</span>
        </h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="Plus فعّال" value={fmt(b.members.plus)} />
          <Stat label="منها Gold" value={fmt(b.members.gold)} />
          <Stat label="ينتهي خلال ٧ أيام" value={fmt(b.members.plus_ending_7d)} />
          <Stat label="منحٌ يدويّةٌ فعّالة" value={fmt(b.members.manual_active)} />
        </div>
      </section>

      {/* ——— ٣) الدفعُ والعمولات ——— */}
      <section className="rounded-xl bg-surface p-4 space-y-3">
        <h2 className="text-14 font-bold">أحداثُ الدفع وعمولاتُ الشركاء</h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <Stat label="أحداثُ المتجر ٣٠ يوماً" value={fmt(b.events.received_30d)} sub={`آخرُها ${riyadh(b.events.last_at)}`} />
          <Stat
            label="عالقةٌ بلا معالجة"
            value={fmt(b.events.stuck)}
            sub={b.events.stuck > 0 ? "مشتركٌ قد لا يصله ما دفع له" : "لا شيء عالق"}
            warn={b.events.stuck > 0}
          />
          <Stat label="عمولاتٌ مستحقّة" value={sar(b.commissions.earned)} sub={`${fmt(b.commissions.partners)} شريك`} />
          <Stat label="معلّقةٌ ثلاثين يوماً" value={sar(b.commissions.on_hold)} />
          <Stat label="مسترجعة" value={sar(b.commissions.reversed)} />
          <Stat label="طلباتُ تحويلٍ تنتظر" value={fmt(b.payouts.pending)} sub={sar(b.payouts.pending_amount)} />
        </div>
        <p className="text-12 text-muted">
          صُرف للشركاء حتى الآن {sar(b.payouts.paid_amount)} ·{" "}
          <Link href="/admin/partners#payouts" className="text-accent hover:underline">طلبات التحويل</Link>
        </p>
      </section>

      <p className="text-12 text-muted leading-relaxed">
        تجاربُ sandbox لا تُحسب في شيءٍ أعلاه: {fmt(b.sandbox.subs)} اشتراك · {fmt(b.sandbox.events)} حدث.
      </p>
    </>
  );
}

export default async function AdminSubscriptionsPage() {
  const admin = await getAmAdmin();
  if (!admin) notFound();
  const [b, subs] = await Promise.all([getAdminBilling(), getAdminSubscribers()]);

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-22 font-bold">الاشتراكات</h1>
          <p className="text-12 text-muted">{b ? `مقروءةٌ الآن من القاعدة · ${riyadh(b.at)}` : "—"}</p>
        </div>
        {b ? (
          <span className={pillClass(b.real.active > 0 ? "ok" : "mute")}>
            {b.real.active > 0 ? `${fmt(b.real.active)} مشترك حقيقيّ` : "لا مشتركين من المتجر بعد"}
          </span>
        ) : null}
      </header>

      {b ? (
        <Body b={b} subs={subs} />
      ) : (
        <p className="text-14 text-muted">تعذّر القياس — إمّا أنّ الهجرة ٢٧٤ لم تُشغَّل بعد، أو أنّ القاعدة لم تُجب الآن.</p>
      )}
    </div>
  );
}
