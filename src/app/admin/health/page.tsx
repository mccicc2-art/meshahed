import { notFound } from "next/navigation";
import { adminWhen } from "@/components/admin/when";
import { getAmAdmin } from "@/lib/data";
import { DATA_MAP, KIND_AR, SEV_AR, findingsOf, getAdminHealth, type DataKind } from "@/lib/admin";
import { getLiveInbox } from "@/lib/adminLive";
import { settingsCard, settingsCardRows } from "@/components/settings/SettingsGroup";
import { pillClass, type PillTone } from "@/components/admin/style";
import { Fold } from "@/components/admin/Fold";
import { InboxLink, StatusLines, type LineTone, type StatusRow } from "@/components/admin/StatusLines";
import { directedAr } from "@/core/adminInbox";

/**
 * 🆕 **الأداء والحماية** (D-924 · أُعيدت كتابتُه للمالك في المهمّة ٨٤٣ — أحمد ٨ ديسمبر: «مليئة بالطلاسم والمشاكل التي لا يمكن
 * التعامل معها»).
 *
 * 🔴 **ما كان**: «الثغرات والتوصيات» أوّلَ الصفحة بلغة من كتب الشيفرة — «4 سياسةً تُعيد تقييم auth.uid() لكلِّ صفّ · العلاج:
 * تغليفُه بـselect في security*.sql» — بلا زرّ، فلا تُفهم ولا يُفعل بها شيء.
 *
 * 🔑 **الآن: «الحال الآن» سطورٌ بالعربيّة** — السرعةُ، والحمايةُ، وكلُّ توصيةٍ بعنوانها المفهوم وحالها («تنتظر كلمتك» · «وجّهت بها»).
 * القرارُ فيها في «صندوق القرارات» (رابطٌ واحد)، والأصلُ التقنيُّ كاملاً مطويٌّ تحتها.
 * 🔑 **والتوصياتُ ما زالت مشتقّةً من الأرقام** (`findingsOf`) فتختفي وحدَها متى عولج سببُها؛ تغيّر عرضُها لا مصدرُها.
 * 🔑 **صفحةٌ تعرض رقماً لا تقيسه أسوأُ من صفحةٍ لا تعرضه** (D-063/D-219): كلُّ رقمٍ هنا من `admin_health()` (الهجرة ١٨٤).
 * ⚖️ زمنُ الشبكة والتصيير عند Vercel ليس هنا — أدواتُه ترفض هذا المشروع (403)، وصفرٌ مكانه كذب.
 */
export const dynamic = "force-dynamic";

const fmt = (n: number | null | undefined) => (n ?? 0).toLocaleString("en-US");
const mb = (n: number) => `${(n / 1048576).toFixed(1)} MB`;
const riyadh = adminWhen;

/* ٦٠١ — شارةُ الإدارة الواحدة (`pillClass`) بدل ألوانٍ مرسومةٍ باليد */
const KIND_TONE: Record<DataKind, PillTone> = {
  identity: "warn",
  financial: "bad",
  credential: "bad",
  private: "warn",
  behaviour: "mute",
  technical: "mute",
};
const SEV_TONE: Record<"high" | "med" | "low", PillTone> = { high: "bad", med: "warn", low: "mute" };

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl bg-surface-2 px-3 py-2.5">
      <p className="text-12 text-muted">{label}</p>
      <p className="mt-0.5 text-20 font-bold tabular-nums" dir="ltr">{value}</p>
      {sub && <p className="text-12 text-muted">{sub}</p>}
    </div>
  );
}

export default async function AdminHealthPage() {
  const admin = await getAmAdmin();
  if (!admin) notFound();
  const [h, live] = await Promise.all([getAdminHealth(), getLiveInbox()]);
  if (!h) {
    return <p className="text-14 text-muted">تعذّرت قراءة الأداء والحماية الآن. أعد التحميل بعد قليل.</p>;
  }

  const findings = findingsOf(h);
  const recs = live.all.filter((p) => p.key.startsWith("health:"));
  const recsWaiting = live.canRaise ? live.pending.filter((p) => p.key.startsWith("health:")).length : 0;

  const rows: StatusRow[] = [];
  /* عتبتان تقريبيّتان لزمن القاعدة وحدَه: دون 20 لا يشعر به أحد، وفوق 100 يُحَسّ في كلِّ صفحة */
  const slow: LineTone = h.perf.avg_ms >= 100 ? "bad" : h.perf.avg_ms >= 20 ? "warn" : "ok";
  rows.push({
    tone: slow,
    text: slow === "ok" ? "قاعدة البيانات سريعة." : slow === "warn" ? "قاعدة البيانات أبطأ من المعتاد." : "قاعدة البيانات بطيئة.",
    sub: `متوسّط ردّها ${h.perf.avg_ms} ملّي ثانية.`,
  });
  rows.push(
    h.sec.rls_off === 0
      ? { tone: "ok", text: "كلّ جداول البيانات محميّة.", sub: `عددها ${h.sec.tables}.` }
      : { tone: "bad", text: `جداول بلا حماية: ${h.sec.rls_off}`, sub: "قل في محادثة التطوير: «جدول بلا حماية صفوف»." },
  );
  if (recs.length === 0 && findings.every((f) => f.id === "idx")) rows.push({ tone: "ok", text: "لا توصيات مفتوحة." });
  for (const p of recs) {
    const st = live.directed.get(p.key)?.status;
    rows.push({ tone: st ? "mute" : p.tone === "urgent" ? "bad" : "warn", text: p.title, sub: p.what, state: live.canRaise ? { text: directedAr(st), waiting: !st } : undefined });
  }
  /* توصيةُ الفهارس قرارُها مكتوب («لا يُحذف شيءٌ الآن»): تُذكر كي لا تُظنّ منسيّة، ولا بطاقةَ لها ولا لون */
  if (findings.some((f) => f.id === "idx"))
    rows.push({ tone: "mute", text: `فهارس غير مستعملة: ${h.perf.unused_indexes}`, sub: "لا إجراء الآن. تُراجَع عند ألف عضو." });

  const flagged = rows.filter((r) => r.tone === "bad" || r.tone === "warn").length;
  const worst: PillTone = rows.some((r) => r.tone === "bad") ? "bad" : flagged ? "warn" : "ok";

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-22 font-bold">الأداء والحماية</h1>
          <p className="text-12 text-muted">قُرئ في {riyadh(h.at)}</p>
        </div>
        <span className={pillClass(worst)}>{flagged === 0 ? "لا شيء يحتاج نظرك" : flagged === 1 ? "أمر واحد يحتاج نظرك" : `تحتاج نظرك: ${flagged}`}</span>
      </header>

      {/* ——— ١) الحال الآن ——— */}
      <section className={`${settingsCard} space-y-3 p-4`}>
        <h2 className="text-15 font-bold">الحال الآن</h2>
        <StatusLines rows={rows} />
        <InboxLink n={recsWaiting} />
      </section>

      {/* ——— ٢) تفاصيل السرعة ——— */}
      <Fold title="تفاصيل السرعة" note={`زمن قاعدة البيانات وحدَه، مقيس منذ ${h.perf.since?.slice(0, 10) ?? "—"}`}>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="متوسّط الردّ" value={`${h.perf.avg_ms} ms`} sub="لكلّ طلب من القاعدة" />
          <Stat label="عدد الطلبات" value={fmt(h.perf.calls)} sub={`مجموعها ${fmt(h.perf.total_s)} ثانية`} />
          <Stat label="من الذاكرة" value={`${h.perf.cache_hit}%`} sub="بلا قراءة من القرص" />
          <Stat label="حجم القاعدة" value={mb(h.perf.db_bytes)} sub={`فهارس غير مستعملة: ${fmt(h.perf.unused_indexes)}`} />
        </div>
        <div className="space-y-1.5">
          <p className="text-12 text-muted">أثقل العمليّات بنصيبها من زمن القاعدة</p>
          {(h.perf.top ?? []).map((t) => (
            <div key={t.name} className="flex items-center gap-2 text-12">
              <code className="w-32 shrink-0 truncate" dir="ltr">
                {t.name}
              </code>
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
                <div className="h-full rounded-full" style={{ width: `${t.pct}%`, background: t.pct >= 20 ? "var(--error)" : "var(--accent)" }} />
              </div>
              <span className="w-40 shrink-0 text-end tabular-nums text-muted" dir="ltr">
                {t.pct}% · {fmt(t.calls)} × {t.mean_ms}ms
              </span>
            </div>
          ))}
        </div>
        <p className="text-12 leading-relaxed text-muted">هذا زمن القاعدة لا زمن فتح الصفحة: زمن الشبكة والعرض يُقاس عند Vercel ولا تقرؤه هذه الصفحة، فلا رقم له هنا.</p>
      </Fold>

      {/* ——— ٣) تفاصيل الحماية — الحكمُ في القاعدة لا في الصفحة (D-011) ——— */}
      <Fold title="تفاصيل الحماية" note="أرقام قواعد الحماية وطرق الدخول ومخازن الملفّات">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="جداول محميّة" value={`${h.sec.tables - h.sec.rls_off} / ${h.sec.tables}`} sub={h.sec.rls_off === 0 ? "لا جدول مكشوف" : `مكشوفة: ${h.sec.rls_off}`} />
          <Stat label="قواعد مفتوحة للجميع" value={`${h.sec.open_policies} / ${h.sec.policies}`} sub="عامّة بقصد" />
          <Stat label="وظائف يشغّلها الزائر" value={`${h.sec.definer_anon} / ${h.sec.definer}`} sub="من وظائف الصلاحية العالية" />
          <Stat label="قواعد تتحقّق لكلّ سجلّ" value={fmt(h.sec.initplan)} sub="بدل مرّة واحدة" />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <p className="mb-1.5 text-12 text-muted">طرق تسجيل الدخول وعدد حساباتها</p>
            <div className="flex flex-wrap gap-1.5">
              {(h.sec.providers ?? []).map((p) => (
                <span key={p.provider} className={pillClass("mute")} dir="ltr">
                  {p.provider} · {p.n}
                </span>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-1.5 text-12 text-muted">مخازن الملفّات</p>
            <div className="flex flex-wrap gap-1.5">
              {(h.sec.buckets ?? []).map((b) => (
                <span key={b.id} className={pillClass(b.public ? "mute" : "ok")}>
                  <bdi dir="ltr">{b.id}</bdi> · {b.public ? "عامّ" : "خاصّ"} · <bdi dir="ltr">{b.objects}</bdi>
                </span>
              ))}
            </div>
          </div>
        </div>
      </Fold>

      {/* ——— ٤) ما نجمعه وكم نحفظه — القاعدةُ تقول كم، والشيفرةُ تقول ما هو ——— */}
      <Fold title="ما نجمعه من بيانات وكم نحفظه" note="كلّ جدول: ما فيه، ونوعه، ومدّة الاحتفاظ به">
        <div className={settingsCardRows}>
          {DATA_MAP.map((d) => {
            const g = h.data?.[d.table];
            return (
              <div key={d.table} className="px-3 py-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={pillClass(KIND_TONE[d.kind])}>{KIND_AR[d.kind]}</span>
                  <p className="text-14">{d.what}</p>
                </div>
                <p className="mt-0.5 text-12 text-muted">
                  الاحتفاظ: {d.keep}
                  {!d.pruned && (g?.rows ?? 0) > 0 ? " · بلا حذف دوريّ" : ""}
                </p>
                <p className="text-12 text-muted">
                  <code dir="ltr">{d.table}</code>
                  {/* ٦٠١ — جدولٌ لا تقيسه القاعدةُ بعد يقول ذلك ولا يرسم صفراً كاذباً */}
                  {g ? (
                    <>
                      {" · سجلّات: "}
                      <bdi dir="ltr">{fmt(g.rows)}</bdi>
                      {g.oldest ? (
                        <>
                          {" · أقدمها "}
                          <bdi dir="ltr">{g.oldest}</bdi>
                        </>
                      ) : null}
                    </>
                  ) : (
                    " · لم يُقَس بعد"
                  )}
                </p>
              </div>
            );
          })}
        </div>
        <p className="text-12 leading-relaxed text-muted">
          وخارج هذا الجدول: بريد الحساب وصورته، ووثيقة هويّة الشريك في مخزن خاصّ. حذف الحساب يمحوها كلّها فوراً بلا نسخة احتياطيّة، وهو ما تعلنه صفحة حذف
          الحساب. ولا نخزّن عنوان الجهاز على الشبكة ولا الموقع الجغرافيّ ولا بيانات المتصفّح كاملة.
        </p>
      </Fold>

      {/* ——— ٥) التوصيات بصيغتها التقنيّة — الأصلُ الذي كُتبت منه سطورُ «الحال الآن» ——— */}
      {findings.length > 0 && (
        <Fold title="التوصيات بصيغتها التقنيّة" note="للمنفّذ ومحادثة التطوير">
          <div className={settingsCardRows}>
            {findings.map((x) => (
              <div key={x.id} className="space-y-1 px-3 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={pillClass(SEV_TONE[x.sev])}>{SEV_AR[x.sev]}</span>
                  <p className="text-14 font-bold" dir="auto">
                    {x.title}
                  </p>
                </div>
                <p className="text-12 leading-relaxed text-muted" dir="auto">
                  {x.why}
                </p>
                <p className="text-12 leading-relaxed" dir="auto">
                  <b className="text-accent">العلاج: </b>
                  {x.fix}
                </p>
              </div>
            ))}
          </div>
        </Fold>
      )}
    </div>
  );
}
