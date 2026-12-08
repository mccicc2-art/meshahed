import { notFound } from "next/navigation";
import { adminWhen } from "@/components/admin/when";
import { getAmAdmin } from "@/lib/data";
import {
  AUDIT_AR,
  getAdminAudit,
  getAdminBilling,
  getAdminKeyholders,
  getAdminOverview,
  getAdminTestersSummary,
  getDeployState,
  LIVE_SHA,
  LIMITS,
  PROVIDERS,
} from "@/lib/admin";
import { getLiveInbox } from "@/lib/adminLive";
import { settingsCard, settingsCardRows } from "@/components/settings/SettingsGroup";
import { PLATFORM_AR, type Platform } from "@/core/platform";
import { directedAr, isNoise } from "@/core/adminInbox";
import { pillClass } from "@/components/admin/style";
import { Fold } from "@/components/admin/Fold";
import { InboxLink, StatusLines, type StatusRow } from "@/components/admin/StatusLines";

/**
 * 🆕 **الاستقرار** (D-901 «نظرةُ الإدارة» · أُعيدت كتابتُه للمالك في المهمّة ٨٤٣ — أحمد ٨ ديسمبر، بعد تسجيل شاشة:
 * «مليئة بالطلاسم والمشاكل التي لا يمكن التعامل معها … أيُّ شيءٍ أشوفه يكون مرتّب وواضح وأقدر أستفيد منه»).
 *
 * 🔴 **ما كان**: تنبيهاتٌ بلغة من كتب الشيفرة («الإنتاج (a1b64b4) متأخّرٌ عن رأس main») أحدُها كاذب، وقائمةُ أعطالٍ خام
 * (`link:trakt · LinkFail · invalid_grant`) نصفُها زياراتٌ بلا تسجيل دخول، وطوابيرُ «الناس» مكرَّرةً، وتواريخُ هجريّة بأرقامٍ هنديّة
 * — ولا زرَّ في شيءٍ منها.
 *
 * 🔑 **الآن: «الحال الآن» سطورٌ بالعربيّة بنقطة لون، ثمّ كلُّ ما عداها مطويٌّ بعنوانه.** هذا قسمُ متابعةٍ يُقرأ ولا يُقرَّر فيه:
 * المشكلةُ التي تحتاج كلمةً تُكتب هنا بحالها («تنتظر كلمتك» · «وجّهت بها») وزرُّها في «صندوق القرارات» — رابطٌ واحدٌ إليه.
 * 🔑 **والأعطالُ هي ما يحسبه الصندوقُ مشكلةً** (`getLiveInbox`) لا عدّادُ السجلّ: رقمان مختلفان لشيءٍ واحدٍ في صفحتَين متجاورتَين
 * هما «الحوسة» بعينها. والسجلُّ الخام يبقى كاملاً تحت «التفاصيل التقنيّة».
 * ⚖️ **ما لا يُقرأ يُقال بلا صفرٍ يكذب** (D-063/D-219): قراءةٌ تعذّرت تُكتب «تعذّر»، لا أخضرَ يطمئن.
 */
export const dynamic = "force-dynamic";

const fmt = (n: number | null | undefined) => (n ?? 0).toLocaleString("en-US");
const bytes = (n: number) => {
  const u = ["B", "KB", "MB", "GB"]; let i = 0, v = n;
  while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
  return `${v < 10 && i > 0 ? v.toFixed(1) : Math.round(v)} ${u[i]}`;
};
const pct = (used: number, total: number) => Math.min(100, (used / total) * 100);
const tone = (p: number) => (p >= 85 ? "var(--error)" : p >= 60 ? "var(--accent)" : "var(--success)");
const riyadh = adminWhen;

/** كم فعلاً يُعرض من سجلّ الإدارة — يُقرأ بالنظر لا يُبحث فيه. */
const AUDIT_N = 12;


function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-control bg-surface-2 px-3 py-2.5">
      <p className="text-12 text-muted">{label}</p>
      <p className="mt-0.5 text-20 font-bold tabular-nums" dir="ltr">{value}</p>
      {sub && <p className="text-12 text-muted">{sub}</p>}
    </div>
  );
}

function Meter({ label, used, total, note }: { label: string; used: number; total: number; note?: string }) {
  const p = pct(used, total);
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between text-12">
        <span>{label}</span>
        <span className="tabular-nums text-muted" dir="ltr">
          {bytes(used)} / {bytes(total)} · <b style={{ color: tone(p) }}>{p.toFixed(1)}%</b>
        </span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-2">
        <div className="h-full rounded-full" style={{ width: `${Math.max(p, 0.5)}%`, background: tone(p) }} />
      </div>
      {note && <p className="mt-1 text-12 text-muted">{note}</p>}
    </div>
  );
}

function Bars({ rows, height = 96 }: { rows: { k: string; n: number }[]; height?: number }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  const peak = rows.reduce((a, b) => (b.n > a.n ? b : a), rows[0] ?? { k: "", n: 0 });
  return (
    <div dir="ltr" className="flex items-end gap-[3px]" style={{ height }}>
      {rows.map((r) => (
        <div key={r.k} className="flex-1 rounded-t-[3px]" title={`${r.k}: ${r.n}`}
             style={{ height: `${Math.max((r.n / max) * (height - 8), r.n > 0 ? 3 : 1)}px`,
                      background: r.n === peak.n && r.n > 0 ? "var(--accent)" : "var(--divider)" }} />
      ))}
    </div>
  );
}

export default async function AdminIndexPage() {
  const admin = await getAmAdmin();
  if (!admin) notFound();

  const [o, ts, deploy, audit, keys, bill, live] = await Promise.all([
    getAdminOverview(),
    getAdminTestersSummary(),
    getDeployState(),
    getAdminAudit(AUDIT_N),
    getAdminKeyholders(),
    getAdminBilling(),
    getLiveInbox(),
  ]);
  if (!o) notFound();

  /* ——— الحال الآن: كلُّ سطرٍ جملةٌ يفهمها المالك؛ الأحمرُ والأصفرُ وحدَهما يُعدّان ——— */
  const rows: StatusRow[] = [];

  rows.push(
    deploy === "current"
      ? { tone: "ok", text: "الموقع يعمل بآخر نسخة مرفوعة." }
      : deploy === "deploying"
        ? { tone: "mute", text: "رفعٌ جديد في طريقه إلى الموقع.", sub: "يصل خلال دقائق، ولا يحتاج منك شيئاً." }
        : deploy === "behind"
          ? { tone: "bad", text: "آخر رفع لم يصل إلى الموقع.", sub: "مضى عليه أكثر من ربع ساعة. قل في محادثة التطوير: «آخر رفع لم يصل»." }
          : { tone: "mute", text: "تعذّر التحقّق من وصول آخر رفع الآن." },
  );

  const errs = live.all.filter((p) => p.key.startsWith("err:"));
  if (errs.length === 0) rows.push({ tone: "ok", text: "لا أعطال تحتاج نظرك هذا الأسبوع." });
  for (const p of errs) {
    const st = live.directed.get(p.key)?.status;
    /* ما وُجّه فيه خرج من يده: يبقى مكتوباً بحاله ولا يلوَّن إنذاراً */
    rows.push({ tone: st ? "mute" : p.tone === "urgent" ? "bad" : "warn", text: p.title, sub: p.what, state: live.canRaise ? { text: directedAr(st), waiting: !st } : undefined });
  }
  const errsWaiting = live.canRaise ? live.pending.filter((p) => p.key.startsWith("err:")).length : 0;

  const dbP = pct(o.db.db_bytes, LIMITS.supabaseDbBytes);
  const stP = pct(o.db.storage_bytes, LIMITS.supabaseStorageBytes);
  const roomP = Math.max(dbP, stP);
  rows.push({
    tone: roomP >= 85 ? "bad" : roomP >= 60 ? "warn" : "ok",
    text: roomP >= 60 ? "المساحة تقترب من حدّها." : "المساحة كافية.",
    sub: `قاعدة البيانات ${dbP.toFixed(0)}% والملفّات ${stP.toFixed(0)}% من المتاح.${roomP >= 60 ? " امتلاؤها يوقف الخدمة — يحتاج ترقية الخطّة." : ""}`,
  });

  const policiesOk = o.health.open_policies === LIMITS.expectedOpenPolicies;
  rows.push(
    policiesOk
      ? { tone: "ok", text: "إعدادات حماية البيانات كما هي متوقَّعة." }
      : { tone: "bad", text: "تغيّر في إعدادات حماية البيانات.", sub: "قل في محادثة التطوير: «تغيّرت السياسات المفتوحة». التفصيل تحت «التفاصيل التقنيّة»." },
  );

  const activeCron = o.health.cron.filter((c) => c.active).length;
  rows.push(
    activeCron === LIMITS.expectedActiveCron
      ? { tone: "ok", text: "المهامّ الدوريّة تعمل." }
      : { tone: "warn", text: "مهمّة دوريّة لا تعمل كما يُتوقَّع.", sub: `يعمل منها ${activeCron} والمتوقَّع ${LIMITS.expectedActiveCron}. قل في محادثة التطوير: «مهمّة دوريّة متوقّفة».` },
  );

  if (bill && bill.events.stuck > 0)
    rows.push({ tone: "bad", text: `عمليّات دفع لم تُعالَج: ${bill.events.stuck}`, sub: "مشترك قد لا يصله ما دفع له. افتح «الاشتراكات».", href: "/admin/subscriptions" });
  /* ٦٠١ — أحمد ٢٧ نوفمبر: «ذكرني بالرخصة مع اول اشتراك حقيقي». يظهر يومَ يصل، ويبقى حتى يُحدَّث سطرُ TMDB في `PROVIDERS` */
  const tmdb = PROVIDERS.find((p) => p.name === "TMDB");
  if (bill?.real.first_at && tmdb?.paid === false)
    rows.push({
      tone: "bad",
      text: "وصل أوّل اشتراك حقيقيّ: رخصة TMDB التجاريّة صارت مطلوبة.",
      sub: `وصل في ${riyadh(bill.real.first_at)}. المفتاح الحاليّ لغير الاستعمال التجاريّ.`,
      href: "/admin/subscriptions",
    });

  const flagged = rows.filter((r) => r.tone === "bad" || r.tone === "warn").length;
  const worst = rows.some((r) => r.tone === "bad") ? "bad" : flagged ? "warn" : "ok";
  const ring = worst === "bad" ? "border-[color:var(--error)]/50" : worst === "warn" ? "border-accent/50" : "border-[color:var(--success)]/40";

  const u = o.users;
  const retention = u.total ? Math.round(((u.total - u.never_returned) / u.total) * 100) : 0;
  const peakHour = o.logins_hourly.reduce((a, b) => (b.n > a.n ? b : a), { h: 0, n: 0 });
  const langTotal = o.visit_langs.reduce((sum, l) => sum + l.hits, 0) || 1;
  /* D-909 — الكودُ قد يسبق الهجرة: `admin_testers_summary` غائبةً تُقرأ `null` فأصفاراً، لا شاشةً بيضاء */
  const tst = ts?.testers ?? { total: 0, with_account: 0, signed_in: 0, active_7d: 0 };
  const plats = ts?.platforms ?? [];
  const platTotal = plats.reduce((sum, p) => sum + p.users, 0) || 1;
  const noise = o.errors.top.filter(isNoise);

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-22 font-bold">الاستقرار</h1>
          <p className="text-12 text-muted">قُرئ في {riyadh(o.generated_at)}</p>
        </div>
        <span className={pillClass(worst)}>{worst === "ok" ? "كلّ شيء مستقرّ" : flagged === 1 ? "أمر واحد يحتاج نظرك" : `تحتاج نظرك: ${flagged}`}</span>
      </header>

      {/* ——— ١) الحال الآن ——— */}
      <section className={`${settingsCard} border ${ring} space-y-3 p-4`}>
        <h2 className="text-15 font-bold">الحال الآن</h2>
        <StatusLines rows={rows} />
        <InboxLink n={errsWaiting} />
      </section>

      {/* ——— ٢) أرقام الأعضاء والزوّار ——— */}
      <Fold title="أرقام الأعضاء والزوّار" note={`الأعضاء ${fmt(u.total)} · استعملوه اليوم ${fmt(u.active_24h)}`}>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="كلّ الأعضاء" value={fmt(u.total)} />
          {/* ٢٧٤ — النشاطُ استعمالٌ (نبضاتُ يوم الرياض) لا «آخرُ تسجيل دخول»: جلسةُ التطبيق تتجدّد بلا تسجيل */}
          <Stat label="استعملوه اليوم" value={fmt(u.active_24h)} />
          <Stat label="استعملوه في 7 أيّام" value={fmt(u.active_7d)} />
          <Stat label="استعملوه في 30 يوماً" value={fmt(u.active_30d)} />
          <Stat label="جدد في 24 ساعة" value={fmt(u.new_24h)} />
          <Stat label="جدد في 7 أيّام" value={fmt(u.new_7d)} />
          <Stat label="جدد في 30 يوماً" value={fmt(u.new_30d)} />
          {/* ٢٧٤ — «عادوا في يومٍ آخر» عبر العمر كلِّه، و«عودةُ اليوم التالي» في المؤشّرات نسبةُ دفعة — اسمان لسؤالين */}
          <Stat label="عادوا في يوم آخر" value={`${retention}%`} sub={`لم يعد ${fmt(u.never_returned)}`} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <p className="mb-1.5 text-12 text-muted">حسابات جديدة كلّ يوم — 30 يوماً</p>
            <Bars rows={o.signups_daily.map((d) => ({ k: d.d, n: d.n }))} height={72} />
          </div>
          <div>
            <p className="mb-1.5 text-12 text-muted">
              ساعات الدخول بتوقيت الرياض · الذروة{" "}
              <b className="tabular-nums text-accent" dir="ltr">
                {String(peakHour.h).padStart(2, "0")}:00
              </b>
            </p>
            <Bars rows={o.logins_hourly.map((h) => ({ k: `${String(h.h).padStart(2, "0")}:00`, n: h.n }))} height={72} />
            <p className="mt-1 text-12 text-muted">محسوبة من آخر دخول لكلّ عضو.</p>
          </div>
        </div>
        {o.visit_langs.length > 0 && (
          <div>
            <p className="mb-1.5 text-12 text-muted">لغة متصفّح الزوّار — 30 يوماً (لا نخزّن بلد الزائر)</p>
            <div className="space-y-1.5">
              {o.visit_langs.map((l) => (
                <div key={l.lang} className="flex items-center gap-2 text-12">
                  <span className="w-10 shrink-0" dir="ltr">
                    {l.lang}
                  </span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
                    <div className="h-full rounded-full bg-accent" style={{ width: `${(l.hits / langTotal) * 100}%` }} />
                  </div>
                  <span className="w-16 shrink-0 text-end tabular-nums text-muted" dir="ltr">
                    {fmt(l.hits)} · {Math.round((l.hits / langTotal) * 100)}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
        {/* D-909 — الاختبار المغلق: Play يعرف من دُعي، وهذه تعرف من دخل. التفصيلُ بالأسماء في قسم «المختبرون» */}
        <div className="space-y-2 border-t border-border pt-3">
          <p className="text-14 font-bold">الاختبار المغلق</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat label="في قائمة الدعوة" value={fmt(tst.total)} sub="المطلوب 12" />
            <Stat label="لهم حساب" value={fmt(tst.with_account)} />
            <Stat label="دخلوا فعلاً" value={fmt(tst.signed_in)} />
            <Stat label="نشطون في 7 أيّام" value={fmt(tst.active_7d)} />
          </div>
          {plats.length > 0 ? (
            <div className="space-y-1.5">
              <p className="text-12 text-muted">من أين يدخل الأعضاء — 30 يوماً</p>
              {plats.map((pf) => (
                <div key={pf.platform} className="flex items-center gap-2 text-12">
                  <span className="w-14 shrink-0">{PLATFORM_AR[pf.platform as Platform] ?? pf.platform}</span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
                    <div className="h-full rounded-full bg-accent" style={{ width: `${(pf.users / platTotal) * 100}%` }} />
                  </div>
                  <span className="w-28 shrink-0 text-end tabular-nums text-muted">
                    <bdi dir="ltr">{fmt(pf.users)}</bdi>
                    {pf.app_users > 0 ? (
                      <>
                        {" · في التطبيق "}
                        <bdi dir="ltr">{fmt(pf.app_users)}</bdi>
                      </>
                    ) : null}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-12 text-muted">لا بيانات منصّات بعد.</p>
          )}
        </div>
      </Fold>

      {/* ——— ٣) من يملك صلاحية الإدارة (D-963) — «من يستطيع أن يفعل» قبل «من فعل ماذا» ——— */}
      <Fold title="من يملك صلاحية الإدارة" note={keys.length ? `حسابات: ${fmt(keys.length)}` : undefined}>
        {keys.length === 0 ? (
          <p className="text-14 text-muted">تعذّرت القراءة الآن.</p>
        ) : (
          <div className={settingsCardRows}>
            {keys.map((k) => (
              <div key={k.id} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 px-3 py-2.5">
                <b className="text-14">{k.nickname || k.username || k.id.slice(0, 8)}</b>
                <span className={pillClass(k.isSystem ? "bad" : "warn")}>{k.isSystem ? "حساب النظام" : "مدير"}</span>
                {/* 🔑 السؤالُ «هل يدخل؟» لا «هل له صفّ؟»: وجودُ الحساب لا يقول شيئاً، وطريقةُ الدخول تقول */}
                <span className="text-12 text-muted">{k.canSignIn ? "يستطيع الدخول" : "لا يستطيع الدخول"}</span>
                <span className="ms-auto shrink-0 text-12 text-muted">{k.lastSignInAt ? `آخر دخول ${riyadh(k.lastSignInAt)}` : "لم يدخل"}</span>
              </div>
            ))}
          </div>
        )}
        <p className="text-12 leading-relaxed text-muted">
          حساب النظام لا تُمنح صلاحيته ولا تُسحب ولا يُوقَف من هذه اللوحة؛ تغييرها يحتاج محادثة تطوير. و«لا يستطيع الدخول» تعني أنّه بلا كلمة مرور
          ولا حساب خارجيّ مربوط، فلا يدخل به أحد اليوم.
        </p>
      </Fold>

      {/* ——— ٤) سجلّ أفعال الإدارة — من فعل ماذا ومتى (D-923) ——— */}
      <Fold title="سجلّ أفعال الإدارة" note={`آخر ${AUDIT_N} فعلاً: من فعل ماذا ومتى`}>
        {audit.length === 0 ? (
          <p className="text-14 text-muted">لا أفعال مسجَّلة بعد.</p>
        ) : (
          <div className={settingsCardRows}>
            {audit.map((a, i) => (
              <div key={`${a.at}-${i}`} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 px-3 py-2.5">
                <b className="text-14">{AUDIT_AR[a.action] ?? a.action}</b>
                {a.targetName && <span className="text-12 text-muted">← {a.targetName}</span>}
                <span className="text-12 text-muted">بيد {a.actorName ?? "—"}</span>
                <span className="ms-auto shrink-0 text-12 text-muted">{riyadh(a.at)}</span>
                {/* D-962 — السببُ يُعرض لا يُخزَّن وحدَه: حقلٌ إلزاميٌّ لا يُقرأ في أيِّ شاشةٍ حقلٌ يُملأ بحرفٍ واحد */}
                {typeof a.detail?.reason === "string" && a.detail.reason.trim() !== "" && (
                  <p className="w-full text-12 leading-relaxed text-muted">السبب: {a.detail.reason}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </Fold>

      {/* ——— ٥) الخدمات التي يعتمد عليها لوبز ——— */}
      <Fold title="الخدمات التي يعتمد عليها لوبز" note="خطّة كلّ خدمة وما يهدّدها">
        <div className="grid gap-2 sm:grid-cols-2">
          {PROVIDERS.map((p) => (
            <div key={p.name} className="rounded-control bg-surface-2 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-14 font-bold">{p.name}</span>
                <span className={pillClass(p.paid ? "ok" : "mute")}>{p.plan}</span>
              </div>
              <p className="mt-1 text-12 text-muted">{p.what}</p>
              <p className="mt-1.5 text-12">
                <b className="text-accent">الخطر: </b>
                <span className="text-muted">{p.risk}</span>
              </p>
              <a href={p.dashboard} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-12 text-accent hover:underline">
                افتح لوحتها ↗
              </a>
            </div>
          ))}
        </div>
      </Fold>

      {/* ——— ٦) التفاصيل التقنيّة — الأصلُ الخام لكلِّ ما فوق، لمن يحتاجه ——— */}
      <Fold title="التفاصيل التقنيّة" note="السجلّ الخام للأعطال، والمساحة، وفحوص القاعدة">
        <div className="space-y-2">
          <p className="text-14 font-bold">سجلّ الأعطال الخام</p>
          <div className="grid grid-cols-2 gap-2">
            <Stat label="سطور في 24 ساعة" value={fmt(o.errors.count_24h)} />
            <Stat label="سطور في 7 أيّام" value={fmt(o.errors.count_7d)} />
          </div>
          {noise.length > 0 && (
            <p className="text-12 leading-relaxed text-muted">
              منها زيارات بلا تسجيل دخول سُجّلت أخطاءً وليست أعطالاً: <bdi dir="ltr">{fmt(noise.reduce((sum, e) => sum + e.n, 0))}</bdi>. لذلك لا تُعدّ في «الحال الآن».
            </p>
          )}
          {o.errors.top.length === 0 ? (
            <p className="text-14 text-muted">لا سطور في 7 أيّام.</p>
          ) : (
            <div className={settingsCardRows}>
              {o.errors.top.map((e, i) => (
                <div key={i} className="px-3 py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <code className="truncate text-12" dir="ltr">
                      {e.route}
                    </code>
                    <span className={pillClass(isNoise(e) ? "mute" : "bad", "tabular-nums")} dir="ltr">
                      ×{fmt(e.n)}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-12 text-muted" dir="auto">
                    {e.kind} · {e.sample}
                  </p>
                  <p className="text-12 text-muted">آخر مرّة: {riyadh(e.last_at)}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-3 border-t border-border pt-3">
          <p className="text-14 font-bold">المساحة</p>
          <Meter label="قاعدة البيانات" used={o.db.db_bytes} total={LIMITS.supabaseDbBytes} />
          <Meter label={`الملفّات (${fmt(o.db.storage_objects)})`} used={o.db.storage_bytes} total={LIMITS.supabaseStorageBytes} />
          <div className="grid grid-cols-3 gap-2 text-center sm:grid-cols-6">
            {(
              [
                ["متابَعات", o.content.follows],
                ["تقييمات", o.content.ratings],
                ["قوائم", o.content.lists],
                ["منشورات", o.content.posts],
                ["رسائل", o.content.messages],
                ["مجتمعات", o.content.communities],
              ] as const
            ).map(([l, n]) => (
              <div key={l} className="rounded-control bg-surface-2 py-2">
                <p className="text-15 font-bold tabular-nums" dir="ltr">
                  {fmt(n)}
                </p>
                <p className="text-12 text-muted">{l}</p>
              </div>
            ))}
          </div>
          <table className="w-full text-12">
            <caption className="pb-1 text-start text-muted">أكبر الجداول</caption>
            <tbody>
              {o.db.tables.map((t) => (
                <tr key={t.name} className="border-t border-[color:var(--divider)]">
                  <td className="py-1 font-mono" dir="ltr">
                    {t.name}
                  </td>
                  <td className="py-1 text-end tabular-nums text-muted" dir="ltr">
                    {fmt(t.rows)}
                  </td>
                  <td className="py-1 text-end tabular-nums" dir="ltr">
                    {bytes(t.bytes)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="space-y-1.5 border-t border-border pt-3 text-12 leading-relaxed text-muted">
          <p className="text-14 font-bold text-foreground">فحوص القاعدة</p>
          <p>
            السياسات المفتوحة: <bdi dir="ltr">{o.health.open_policies}</bdi> من <bdi dir="ltr">{LIMITS.expectedOpenPolicies}</bdi> متوقَّعة
            {o.health.open_policy_tables.length > 0 && (
              <>
                {" — "}
                <bdi dir="ltr">{o.health.open_policy_tables.join(" · ")}</bdi>
              </>
            )}
          </p>
          <p>
            المهامّ الدوريّة:{" "}
            {o.health.cron.map((c) => (
              <code key={c.job} className="me-2" dir="ltr">
                {c.job} {c.active ? "✓" : "✕"} {c.schedule}
              </code>
            ))}
          </p>
          <p>
            النسخة الحيّة: <bdi dir="ltr">{LIVE_SHA?.slice(0, 7) ?? "dev"}</bdi>
          </p>
        </div>
      </Fold>
    </div>
  );
}
