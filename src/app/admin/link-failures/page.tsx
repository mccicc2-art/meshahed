import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { getAmAdmin } from "@/lib/data";
import { adminChanged } from "@/lib/admin";
import { adminWhen } from "@/components/admin/when";
import { AdminNotice } from "@/components/admin/AdminNotice";
import { pillClass, type PillTone } from "@/components/admin/style";
import { buttonClass } from "@/components/ui/Button";
import { chipClass, chipRow } from "@/components/ui/controls";
import { getAdminLinkFailures, setAdminLinkFailure, type AdminLinkFailure } from "@/lib/linkFailures";
import { durationLabel, fromLabel, kindLabel, memberName, noticeLine, reasonLabel, stageLabel, statusLabel } from "@/core/linkFailures";

/**
 * 🆕 المهمّة ٩٨٠ — **فشلُ الربط** (أحمد ١٢ ديسمبر: «تكون صفحة فالادارة حقت فشل اي ربط … ونبغى قياس نعرف حساب من اللي سار
 * عنده العطل»، واعتمد التصميمَ المرسوم ثمّ «نفذها كلها وحسّنها»).
 *
 * كلُّ ربطٍ أو مزامنةٍ أو استيرادٍ لم ينجح — لأيِّ منصّةٍ أو جهاز — بحساب صاحبه: أين وقف، ولماذا، وماذا وصله. حالةٌ واحدةٌ لكلِّ
 * عضوٍ ومنصّةٍ تجمع محاولاتِه، والقرارُ في البطاقة نفسِها: «نعمل على حلّها» (يُبلغه بأنّا رصدناها) · «حُلّت — أبلغه» · «ليست عطلاً».
 * القراءةُ والقرارُ بدالّتين يحرسهما `am_admin()` (الهجرة ٣٣٣)، والصفوفُ تُحذف بعد ثلاثين يوماً.
 */
export const dynamic = "force-dynamic";

const STATES = [
  { key: "waiting", label: "بانتظار الحل" },
  { key: "all", label: "الكل" },
  { key: "closed", label: "أُغلقت" },
] as const;
type State = (typeof STATES)[number]["key"];

const TONE: Record<string, PillTone> = { open: "bad", working: "warn", fixed: "ok", dismissed: "mute" };

async function decide(formData: FormData) {
  "use server";
  const id = String(formData.get("id") ?? "");
  const to = String(formData.get("to") ?? "");
  const back = String(formData.get("back") ?? "/admin/link-failures");
  const safeBack = back.startsWith("/admin/link-failures") ? back : "/admin/link-failures";
  const join = safeBack.includes("?") ? "&" : "?";
  if (to !== "working" && to !== "fixed" && to !== "dismissed") redirect(safeBack);
  let sent = 0;
  try {
    sent = await setAdminLinkFailure(id, to);
  } catch (e) {
    redirect(`${safeBack}${join}err=${encodeURIComponent(errText((e as Error).message))}`);
  }
  adminChanged();
  redirect(`${safeBack}${join}ok=${to}&dev=${sent}`);
}

function errText(m: string): string {
  if (m.includes("already_closed")) return "أُغلقت هذه الحالة من قبل.";
  if (m.includes("no_such_failure")) return "لم تعد هذه الحالة موجودة (تُحذف بعد ثلاثين يوماً).";
  if (m.includes("not_admin")) return "هذا القرار للمدير وحده.";
  return m.slice(0, 140);
}

function okText(to: string | undefined, dev: number): string | undefined {
  if (to === "dismissed") return "أُغلقت الحالة دون إشعار.";
  if (to === "fixed") return dev > 0 ? "أُغلقت الحالة وأُبلغ العضو أنها حُلّت." : "أُغلقت الحالة، ولم يصله إشعار: لا جهاز مسجّل له.";
  if (to === "working") return dev > 0 ? "صارت «نعمل على حلها» وأُبلغ العضو." : "صارت «نعمل على حلها». لم يُرسل إشعار: وصله من قبل أو لا جهاز له.";
  return undefined;
}

const DEVICE_AR = (d: string | null) => (!d ? null : /^iPhone|^iPad|^ios$/i.test(d) ? "آيفون" : d.replace(/_/g, " "));

function Card({ r, back }: { r: AdminLinkFailure; back: string }) {
  const who = r.username ? `@${r.username}` : (r.nickname ?? "عضو");
  const initial = (r.nickname || r.username || "؟").trim().charAt(0);
  const open = r.status === "open" || r.status === "working";
  const took = durationLabel(r.ms);
  const tech = [DEVICE_AR(r.device), r.lang === "ar" ? "عربي" : r.lang === "en" ? "إنجليزي" : null, r.version].filter(Boolean).join(" · ");
  return (
    <section className={`rounded-card border border-border bg-surface p-4${open ? "" : " opacity-70"}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          {r.avatar ? (
            // eslint-disable-next-line @next/next/no-img-element -- صورةُ حسابٍ صغيرةٌ في صفحة مدير، لا تحسينَ يستحقّ
            <img src={r.avatar} alt="" className="size-9 shrink-0 rounded-full object-cover" />
          ) : (
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-surface-2 text-14 font-bold">{initial}</span>
          )}
          <div className="min-w-0">
            <Link href={`/admin/users?q=${r.user}`} className="block truncate text-15 font-bold text-foreground hover:underline" dir="auto">
              {who}
            </Link>
            {tech ? <p className="truncate text-12 text-muted" dir="auto">{tech}</p> : null}
          </div>
        </div>
        <span className="shrink-0 rounded-md border border-border px-2 py-0.5 text-12 font-bold" dir="ltr">
          {memberName(r.platform, "en")}
        </span>
      </div>

      <dl className="mt-3 space-y-1 text-14 leading-relaxed">
        <div className="flex gap-1.5">
          <dt className="shrink-0 text-muted">المرحلة:</dt>
          <dd>
            {kindLabel(r.kind)}
            {r.kind === "link" && fromLabel(r.detail) ? ` (${fromLabel(r.detail)})` : null} — {stageLabel(r.stage)}
          </dd>
        </div>
        <div className="flex gap-1.5">
          <dt className="shrink-0 text-muted">السبب:</dt>
          <dd>
            {reasonLabel(r.reason, r.kind)}
            {r.detail && r.kind !== "link" ? <span className="text-muted" dir="ltr"> ({r.detail})</span> : null}
            {r.attempts > 1 ? ` · ${r.attempts} محاولات` : null}
          </dd>
        </div>
        <div className="flex gap-1.5">
          <dt className="shrink-0 text-muted">الوقت:</dt>
          <dd>
            {adminWhen(r.lastAt)}
            {took ? ` · ${took}` : null}
            {r.attempts > 1 && r.firstAt !== r.lastAt ? <span className="text-muted"> · أوّلها {adminWhen(r.firstAt)}</span> : null}
          </dd>
        </div>
      </dl>

      <p className="mt-3 rounded-control border border-dashed border-border bg-background/40 px-3 py-2 text-12 leading-relaxed text-muted">
        {noticeLine(r.notice, r.platform, r.status, r.kind)}
      </p>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <span className={pillClass(TONE[r.status] ?? "mute")}>{statusLabel(r.status)}</span>
        {open ? (
          <div className="flex flex-wrap gap-2">
            {r.status === "open" ? <Decide id={r.id} to="dismissed" back={back} label="ليست عطلًا" variant="surface" /> : null}
            {r.status === "open" ? <Decide id={r.id} to="working" back={back} label="نعمل على حلها" variant="surface" /> : null}
            <Decide id={r.id} to="fixed" back={back} label="حُلّت — أبلغه" variant="primary" />
          </div>
        ) : r.closedAt ? (
          <span className="text-12 text-muted">أُغلقت {adminWhen(r.closedAt)}</span>
        ) : null}
      </div>
    </section>
  );
}

function Decide({ id, to, back, label, variant }: { id: string; to: string; back: string; label: string; variant: "primary" | "surface" }) {
  return (
    <form action={decide}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="to" value={to} />
      <input type="hidden" name="back" value={back} />
      <button type="submit" className={buttonClass({ variant, size: "sm" })}>
        {label}
      </button>
    </form>
  );
}

export default async function AdminLinkFailuresPage({
  searchParams,
}: {
  searchParams: Promise<{ state?: string; p?: string; err?: string; ok?: string; dev?: string }>;
}) {
  const admin = await getAmAdmin();
  if (!admin) notFound();
  const sp = await searchParams;
  const state: State = STATES.some((s) => s.key === sp.state) ? (sp.state as State) : "waiting";
  const data = await getAdminLinkFailures(30);
  const platform = sp.p && /^[a-z0-9_]{2,16}$/.test(sp.p) ? sp.p : null;
  const href = (st: State, p: string | null) => `/admin/link-failures?state=${st}${p ? `&p=${p}` : ""}`;
  const back = href(state, platform);

  const inState = (data?.rows ?? []).filter((r) =>
    state === "waiting" ? r.status === "open" || r.status === "working" : state === "closed" ? r.status === "fixed" || r.status === "dismissed" : true,
  );
  /* المنصّاتُ الحاضرةُ وحدَها، بأكثرها أوّلاً — لا رقاقةَ لمنصّةٍ بلا حالة */
  const counts = new Map<string, number>();
  for (const r of inState) counts.set(r.platform, (counts.get(r.platform) ?? 0) + 1);
  const platforms = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([p]) => p);
  const rows = platform ? inState.filter((r) => r.platform === platform) : inState;

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-22 font-bold">فشل الربط</h1>
        <p className="text-12 text-muted">كل ربط أو مزامنة أو استيراد لم ينجح، لأي منصة أو جهاز، بحساب صاحبه. تُحذف بعد ثلاثين يومًا.</p>
      </header>

      <AdminNotice err={sp.err} ok={sp.ok} okText={okText(sp.ok, Number(sp.dev) || 0)} />

      {data === null ? (
        <p className="text-14 text-muted">تعذّرت القراءة الآن.</p>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2">
            {[
              { n: data.today, l: "اليوم" },
              { n: data.week, l: "آخر 7 أيام" },
              { n: data.waiting, l: "بانتظار الحل", hot: data.waiting > 0 },
            ].map((k) => (
              <div key={k.l} className="rounded-card border border-border bg-surface px-2 py-3 text-center">
                <b className={`block text-22 tabular-nums ${k.hot ? "text-accent" : ""}`}>{k.n}</b>
                <span className="text-12 text-muted">{k.l}</span>
              </div>
            ))}
          </div>

          <nav className={`${chipRow} flex gap-2`} aria-label="تصفية حالات فشل الربط">
            {STATES.map((s) => (
              <Link key={s.key} href={href(s.key, null)} className={chipClass(s.key === state && !platform)}>
                {s.label}
              </Link>
            ))}
            {platforms.map((p) => (
              <Link key={p} href={href(state, p === platform ? null : p)} className={chipClass(p === platform)} dir="ltr">
                {memberName(p, "en")} · {counts.get(p)}
              </Link>
            ))}
          </nav>

          {rows.length === 0 ? (
            <p className="text-14 text-muted">{state === "waiting" ? "لا حالة تنتظر حلًّا." : "لا شيء في الثلاثين يومًا الأخيرة."}</p>
          ) : (
            <div className="space-y-3">
              {rows.map((r) => (
                <Card key={r.id} r={r} back={back} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
