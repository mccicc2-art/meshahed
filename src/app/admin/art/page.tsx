import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { getAmAdmin } from "@/lib/data";
import { adminChanged } from "@/lib/admin";
import { adminWhen } from "@/components/admin/when";
import { AdminNotice } from "@/components/admin/AdminNotice";
import { pillClass, type PillTone } from "@/components/admin/style";
import { buttonClass } from "@/components/ui/Button";
import { chipClass, chipRow } from "@/components/ui/controls";
import { createClient } from "@/lib/supabase/server";

/**
 * 🆕 المهمّة ٩٩٣ — **صور الأغلفة** (أحمد ١٢ ديسمبر: «إذا رأى أنها لا تمتّ للعمل بصلة تظهر في الإدارة للفحص اليدوي»، و«أنا أستطيع الدخول
 * للإدارة وأوافق قبل كلود — يا أنا أو كلود حسب من يسبق»).
 *
 * ما لم يعتمده الفحصُ الآليّ ينتظر هنا، ومعه سببُ الفحص إن وُجد. جلسةُ كلود المجدولة كلَّ ستّ ساعات تقرّر في الصور التي ما زالت تنتظر؛
 * وقرارُك هنا يقلب أيَّ قرارٍ سبق (كلود أو Gemini). الرفضُ يُبقي الصورةَ عند صاحبها وحده ويُعلمه («١أ»)؛ الاعتمادُ يعرضها للناس.
 * القراءةُ والقرارُ بدالّتين يحرسهما `am_admin()` (الهجرة ٣٣٥).
 */
export const dynamic = "force-dynamic";

const STATES = [
  { key: "pending", label: "بانتظار المراجعة" },
  { key: "approved", label: "معتمدة" },
  { key: "rejected", label: "مرفوضة" },
  { key: "all", label: "الكل" },
] as const;
type State = (typeof STATES)[number]["key"];

const TONE: Record<string, PillTone> = { pending: "warn", approved: "ok", rejected: "bad" };
const STATUS: Record<string, string> = { pending: "بانتظار المراجعة", approved: "معتمدة — يراها الناس", rejected: "مرفوضة — عند صاحبها وحده" };
const BY: Record<string, string> = { gemini: "الفحص الآلي (Gemini)", claude: "كلود", admin: "أنت" };

type Row = {
  id: string;
  user_id: string;
  username: string | null;
  display_name: string | null;
  tmdb_id: number;
  media_type: "tv" | "movie";
  kind: "poster" | "backdrop";
  url: string;
  status: "pending" | "approved" | "rejected";
  reason: string | null;
  decided_by: string | null;
  decided_at: string | null;
  created_at: string;
};

async function decide(formData: FormData) {
  "use server";
  const id = String(formData.get("id") ?? "");
  const to = String(formData.get("to") ?? "");
  const back = String(formData.get("back") ?? "/admin/art");
  const safeBack = back.startsWith("/admin/art") ? back : "/admin/art";
  const join = safeBack.includes("?") ? "&" : "?";
  if (to !== "approved" && to !== "rejected") redirect(safeBack);
  try {
    const supabase = await createClient();
    const { error } = await supabase.rpc("admin_art_decide", { p_id: id, p_status: to, p_reason: null });
    if (error) throw new Error(error.message);
  } catch (e) {
    const m = (e as Error).message;
    redirect(`${safeBack}${join}err=${encodeURIComponent(m.includes("not_admin") ? "هذا القرار للمدير وحده." : m.includes("no_such_upload") ? "لم تعد هذه الصورة موجودة." : m.slice(0, 140))}`);
  }
  adminChanged();
  redirect(`${safeBack}${join}ok=${to}`);
}

function okText(to: string | undefined): string | undefined {
  if (to === "approved") return "اعتُمدت الصورة، ويراها الناس الآن في ملفه.";
  if (to === "rejected") return "رُفضت الصورة: تبقى عند صاحبها وحده، ويصله إشعار بذلك خلال دقائق.";
  return undefined;
}

function Card({ r, back }: { r: Row; back: string }) {
  const who = r.username ? `@${r.username}` : (r.display_name ?? "عضو");
  const work = `/${r.media_type === "tv" ? "show" : "movie"}/${r.tmdb_id}`;
  return (
    <section className="rounded-card border border-border bg-surface p-4">
      <div className="flex gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element -- الصورةُ المرفوعةُ كما هي، لا تحسينَ في صفحة مدير */}
        <img src={r.url} alt="" className={`shrink-0 rounded-md bg-surface-2 object-cover ${r.kind === "poster" ? "h-40 w-[6.7rem]" : "h-24 w-40"}`} />
        <div className="min-w-0 flex-1 space-y-1 text-14 leading-relaxed">
          <Link href={`/admin/users?q=${r.user_id}`} className="block truncate font-bold hover:underline" dir="auto">
            {who}
          </Link>
          <p>
            {r.kind === "poster" ? "غلاف" : "خلفية"} لـ{" "}
            <a href={work} target="_blank" rel="noreferrer" className="font-bold text-accent hover:underline">
              {r.media_type === "tv" ? "المسلسل" : "الفيلم"} {r.tmdb_id}
            </a>
          </p>
          <p className="text-12 text-muted">رُفعت {adminWhen(r.created_at)}</p>
          {r.reason ? (
            <p className="text-12 text-muted" dir="auto">
              {r.reason}
            </p>
          ) : null}
          {r.decided_by && r.decided_at ? (
            <p className="text-12 text-muted">
              القرار: {BY[r.decided_by] ?? r.decided_by} · {adminWhen(r.decided_at)}
            </p>
          ) : null}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <span className={pillClass(TONE[r.status] ?? "mute")}>{STATUS[r.status] ?? r.status}</span>
        <div className="flex flex-wrap gap-2">
          {r.status !== "rejected" ? <Decide id={r.id} to="rejected" back={back} label="رفض" variant="surface" /> : null}
          {r.status !== "approved" ? <Decide id={r.id} to="approved" back={back} label="اعتماد" variant="primary" /> : null}
        </div>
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

export default async function AdminArtPage({ searchParams }: { searchParams: Promise<{ state?: string; err?: string; ok?: string }> }) {
  const admin = await getAmAdmin();
  if (!admin) notFound();
  const sp = await searchParams;
  const state: State = STATES.some((s) => s.key === sp.state) ? (sp.state as State) : "pending";
  const back = `/admin/art?state=${state}`;
  let rows: Row[] | null = null;
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("admin_art_uploads", { p_state: state });
    rows = error ? null : ((data ?? []) as Row[]);
  } catch {
    rows = null;
  }
  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-22 font-bold">صور الأغلفة</h1>
        <p className="text-12 text-muted">
          أغلفة رفعها الأعضاء ولم يعتمدها الفحص الآلي. يراها صاحبها فورًا، ويراها الناس بعد الاعتماد. كلود يراجع ما ينتظر كل ست ساعات،
          وقرارك هنا يسبقه ويقلب أي قرار.
        </p>
      </header>
      <AdminNotice err={sp.err} ok={sp.ok} okText={okText(sp.ok)} />
      <div className={chipRow}>
        {STATES.map((s) => (
          <Link key={s.key} href={`/admin/art?state=${s.key}`} className={chipClass(state === s.key)}>
            {s.label}
          </Link>
        ))}
      </div>
      {rows === null ? (
        <p className="text-14 text-muted">تعذّرت القراءة الآن.</p>
      ) : rows.length === 0 ? (
        <p className="text-14 text-muted">{state === "pending" ? "لا صورة تنتظر." : "لا صور هنا."}</p>
      ) : (
        <div className="space-y-3">
          {rows.map((r) => (
            <Card key={r.id} r={r} back={back} />
          ))}
        </div>
      )}
    </div>
  );
}
