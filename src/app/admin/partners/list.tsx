import { redirect } from "next/navigation";
import { adminChanged } from "@/lib/admin";
import { createClient } from "@/lib/supabase/server";
import { siteUrl } from "@/lib/site";
import { partnerWords, PARTNERS_PATH } from "@/core/partnerWords";
import { buttonClass } from "@/components/ui/Button";
import { pillClass } from "@/components/admin/style";
import { InviteLinkCard } from "@/components/settings/InviteLinkCard";

/**
 * 🆕 T853 — **الشركاءُ أنفسُهم ورابطُ التقديم** (أحمد ٨ ديسمبر «١ب»: «كيف اخرج من البارتنر؟» و«وين صفحة التقديم … ارسلها على صناع المحتوى»).
 *
 * - **رابطُ التقديم** (`/partners`) بالبطاقة نفسِها التي ينسخ بها الشريكُ رابطَه (`InviteLinkCard`) — لا زرَّ نسخٍ ثانٍ.
 * - **قائمةُ الشركاء** من `admin_partners` (الهجرة ٣١٤): القائمون ثمّ المنتهون. طابورُ الطلبات لا يُري شريكَ Gold — ينضمّ بلا طلب —
 *   ولا الموافَقَ عليه بعد قراره، فلم يكن في اللوحة موضعٌ يُرى فيه شريكٌ قائمٌ ولا يُنهى منه.
 * - **«إنهاء الشراكة»** خلف سطرٍ مطويٍّ يقول ثمنَه، والحارسُ في جسم `admin_end_partner` (`am_admin` + سجلُّ الإدارة).
 * - 🆕 T863 (أحمد ٨ ديسمبر «نعم»): **سطرُ النتيجة** — النقراتُ فالمنضمّون فالمشتركون فالعمولة، بترتيب القمع نفسِه فيُرى أين
 *   يتسرّب كلُّ شريك. الأعمدةُ الثلاثة من الهجرة ٣١٧؛ قبل تشغيلها تغيب فيبقى السطرُ على المنضمّين وحدهم ولا يكذب بأصفار.
 * - 🆕 T921 (أحمد ١١ ديسمبر «٤أ»): حين يزيد المنضمّون على النقرات عند شريكٍ واحدٍ على الأقلّ يُكتب سطرٌ يقول السبب — من كتب الكودَ
 *   بيده انضمّ دون نقرة — فلا يُقرأ الرقمان خطأً في العدّ.
 */
type Row = {
  user_id: string;
  username: string | null;
  code: string;
  approved_at: string;
  ended_at: string | null;
  joined: number;
  clicks?: number | null;
  subscribed?: number | null;
  earned?: number | string | null;
};

/** سطرُ القمع لشريكٍ واحد — ما لم تعده الدالةُ (قبل ٣١٧) لا يُكتب صفراً */
function funnelOf(r: Row, w: ReturnType<typeof partnerWords>): string {
  const parts: string[] = [];
  if (typeof r.clicks === "number") parts.push(w.adminClicks(r.clicks));
  parts.push(w.adminJoined(r.joined));
  if (typeof r.subscribed === "number") parts.push(w.adminSubscribed(r.subscribed));
  /* `numeric` يصل رقماً، ويُقبل نصّاً احتياطاً — `Number` يوحّدهما */
  if (r.earned != null && Number.isFinite(Number(r.earned))) parts.push(w.adminEarned(Number(r.earned)));
  return parts.join(" · ");
}

async function endPartner(formData: FormData) {
  "use server";
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_end_partner", { p_user: String(formData.get("user") ?? "") });
  if (error) redirect(`/admin/partners?at=list&err=${encodeURIComponent(error.message.slice(0, 120))}`);
  adminChanged();
  redirect("/admin/partners?at=list&ok=1");
}

export async function PartnerList() {
  const w = partnerWords("ar");
  const supabase = await createClient();
  const { data } = await supabase.rpc("admin_partners");
  const rows = (data as Row[] | null) ?? [];

  return (
    <section id="list" className="space-y-4 scroll-mt-32">
      <h2 className="text-15 font-bold">{w.adminListTitle}</h2>
      <div className="space-y-1.5">
        <p className="px-1 text-12 font-semibold text-muted">{w.adminCopyLink}</p>
        <InviteLinkCard url={siteUrl(PARTNERS_PATH)} locale="ar" />
      </div>

      {rows.length === 0 ? <p className="text-14 text-muted">لا شركاء بعد.</p> : null}
      {/* 🆕 T921 (أحمد «٤أ») — سطرٌ واحدٌ يفسّر ما يبدو خطأً: المنضمّون قد يزيدون على النقرات */}
      {rows.some((r) => typeof r.clicks === "number" && r.joined > r.clicks) ? (
        <p className="px-1 text-12 text-muted leading-relaxed">{w.adminFunnelNote}</p>
      ) : null}

      {rows.map((r) => (
        <div key={r.user_id} className="rounded-card border border-border bg-surface p-4 space-y-2">
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-14 font-bold" dir="ltr">{r.username ? `@${r.username}` : r.user_id.slice(0, 8)}</p>
              <p className="text-12 text-muted" dir="ltr">
                {r.code} · {(r.ended_at ?? r.approved_at).slice(0, 10)}
              </p>
            </div>
            <span className={pillClass(r.ended_at ? "mute" : "ok")}>{r.ended_at ? w.adminEnded : w.adminActive}</span>
          </div>
          <p className="text-12 text-muted">{funnelOf(r, w)}</p>
          {r.ended_at ? null : (
            <details>
              <summary className="w-fit cursor-pointer list-none text-12 font-bold text-[color:var(--error)] [&::-webkit-details-marker]:hidden">
                {w.adminEnd}
              </summary>
              <div className="mt-2 space-y-2">
                <p className="text-12 text-muted leading-relaxed">{w.adminEndAsk}</p>
                <form action={endPartner}>
                  <input type="hidden" name="user" value={r.user_id} />
                  <button type="submit" className={buttonClass({ variant: "danger", size: "sm" })}>
                    {w.adminEnd}
                  </button>
                </form>
              </div>
            </details>
          )}
        </div>
      ))}
    </section>
  );
}
