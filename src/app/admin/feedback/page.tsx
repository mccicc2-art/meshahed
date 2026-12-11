import { notFound, redirect } from "next/navigation";
import { adminWhen } from "@/components/admin/when";
import { adminChanged } from "@/lib/admin";
import Link from "next/link";
import { getAmAdmin } from "@/lib/data";
import { getAdminFeedback, adminFeedbackDone, type AdminFeedbackRow } from "@/lib/feedback";
import { buttonClass } from "@/components/ui/Button";
import { chipClass, chipRow } from "@/components/ui/controls";
import { AdminNotice } from "@/components/admin/AdminNotice";
import { pillClass } from "@/components/admin/style";
import { thankFeedback } from "@/lib/feedbackThanks";
import { giftUntilPreview, thanksDay, thanksText } from "@/core/reportThanks";
import { FeedbackClose } from "./FeedbackClose";

/**
 * 🆕 **الملاحظات** (D-1499، أحمد ٢١ أكتوبر: «نبي مكان يقدر الشخص يكتب مشكلة او اقتراح ويرفعها بشكل سريع»).
 *
 * ما يكتبه المستخدمون من «أرسل مشكلة أو اقتراح» — الأحدثُ أوّلاً، ومع كلٍّ ما يعيد المشكلة:
 * المنصّةُ والنسخةُ والجهازُ والشاشة. **«تمّت» تُغلق ولا تحذف** (تُقرأ في «تمّت» وتُعاد بزرّ).
 * والقراءةُ والحكمُ بدالّتين يحرسهما `am_admin()` في الجسم (216) — كصفحة «البلاغات».
 * ولا تنبيهَ فوريّ (اختيارُ أحمد «٤ أ»): هذه الصفحةُ وتقريرُ الوكلاء اليوميّ يكفيان.
 */
export const dynamic = "force-dynamic";

const STATES = [
  { key: "open", label: "جديدة" },
  { key: "bug", label: "مشاكل" },
  { key: "idea", label: "اقتراحات" },
  { key: "done", label: "تمّت" },
] as const;
type State = (typeof STATES)[number]["key"];

const PLATFORM_AR: Record<string, string> = { android: "أندرويد", ios: "iOS", web: "الويب" };
const SCREEN_AR: Record<string, string> = { settings: "الإعدادات" };

const riyadh = (iso: string | null) =>
  adminWhen(iso);

async function done(formData: FormData) {
  "use server";
  const id = String(formData.get("id") ?? "");
  const back = String(formData.get("state") ?? "open");
  const value = formData.get("done") === "1";
  try {
    await adminFeedbackDone(id, value);
  } catch (e) {
    redirect(`/admin/feedback?state=${back}&err=${encodeURIComponent((e as Error).message.slice(0, 140))}`);
  }
  adminChanged();
  redirect(`/admin/feedback?state=${back}`);
}

/**
 * 🆕 T921 — **«نفّذناه — أرسل الشكر»** (التصميم «أ»، أحمد ١١ ديسمبر «٥أ .. ٦ب»): لكلِّ ملاحظةٍ مفتوحةٍ لها صاحب، مشكلةً كانت أو
 * اقتراحاً. الإغلاقُ والهديّةُ في خطوةٍ واحدةٍ في القاعدة، ثمّ الإشعار. يخلف «حُلّت؟ اشكره» (T903) الذي كان للمشكلة وحدها.
 */
async function thank(formData: FormData) {
  "use server";
  const back = String(formData.get("state") ?? "open");
  let res: { devices: number; gift: string };
  try {
    res = await thankFeedback(String(formData.get("id") ?? ""), formData.get("gift") === "1");
  } catch (e) {
    redirect(`/admin/feedback?state=${back}&err=${encodeURIComponent(errText((e as Error).message))}`);
  }
  adminChanged();
  redirect(`/admin/feedback?state=${back}&ok=thanks&g=${res.gift}&dev=${res.devices}`);
}

/** أسبابُ الرفض بكلامٍ يُفهم — الباقي يمرّ كما هو */
function errText(m: string): string {
  if (m.includes("gift_not_applicable")) return "لا تنطبق الهديّة على هذا الحساب (شريك لديه Gold).";
  if (m.includes("feedback_closed")) return "أُغلقت هذه الملاحظة من قبل.";
  if (m.includes("already_thanked")) return "أُرسل الشكر عن هذه الملاحظة من قبل.";
  if (m.includes("user_suspended")) return "الحساب موقوف، فلا هديّة له.";
  if (m.includes("system_account")) return "حساب نظام — لا يُشكر ولا يُهدى.";
  if (m.includes("no_such_user") || m.includes("no_author")) return "لم يعد لصاحب الملاحظة حساب.";
  return m.slice(0, 140);
}

/** نهايةُ الهديّة لو أُرسلت الآن — للمعاينة وحدها؛ القاعدةُ تحسبها بنفسها ساعةَ الإرسال */
const previewFor = (plusUntil: string | null) => giftUntilPreview(Date.now(), plusUntil);

const PLAN_AR = (r: AdminFeedbackRow) =>
  r.plan === "plus" ? (r.plusUntil ? `Plus حتى ${thanksDay(r.plusUntil, "ar")}` : "Plus دائم") : r.plan === "partner" ? "شريك · Gold" : "مجاني";

function Row({ r, state }: { r: AdminFeedbackRow; state: State }) {
  const who = r.username ? `@${r.username}` : (r.nickname ?? "—");
  const tech = [r.screen ? `من: ${SCREEN_AR[r.screen] ?? r.screen}` : null, PLATFORM_AR[r.platform] ?? r.platform, r.device, r.appVersion]
    .filter(Boolean)
    .join(" · ");
  const open = !r.doneAt;
  /* الشكرُ لمن له حساب، ولم يُشكر من قبل (ملاحظةٌ أُعيد فتحها بعد شكرها تُغلق بصمتٍ وحده) */
  const canThank = open && !!r.author && !r.thankedAt;
  const kind = r.kind === "idea" ? "idea" : "bug";
  const preview = previewFor(r.plan === "plus" ? r.plusUntil : null);
  const day = thanksDay(preview.until, "ar");
  /* الشريكُ (Gold) وPlus بلا نهاية: لا تنطبق الهديّة (والقاعدةُ ترفضها بـ`gift_not_applicable`) */
  const noGift = r.plan === "partner" ? "شريك لديه Gold — لا تنطبق الهديّة، ويصله الشكر وحده" : r.plan === "plus" && !r.plusUntil ? "Plus بلا نهاية — لا تنطبق الهديّة، ويصله الشكر وحده" : null;
  return (
    <section className={`rounded-card border border-border bg-surface p-4${open ? "" : " opacity-70"}`}>
      <div className="flex flex-wrap items-center gap-2 text-12 text-muted">
        <span className={pillClass(r.kind === "bug" ? "bad" : "warn")}>{r.kind === "bug" ? "مشكلة" : "اقتراح"}</span>
        {r.author ? (
          <Link href={`/admin/users?q=${r.author}`} className="text-accent hover:underline" dir="auto">
            {who}
          </Link>
        ) : (
          <span>{who}</span>
        )}
        {r.author ? <span className="rounded-full border border-border px-2 py-px text-12">{PLAN_AR(r)}</span> : null}
        <span>{riyadh(r.createdAt)}</span>
      </div>
      <p className="mt-2 whitespace-pre-wrap text-15 leading-relaxed">{r.body}</p>
      <p className="mt-1 text-12 text-muted">{tech}</p>

      {canThank ? (
        <FeedbackClose
          id={r.id}
          state={state}
          thank={thank}
          close={done}
          plain={thanksText("ar", kind, "none", "")}
          withGift={thanksText("ar", kind, preview.gift, day)}
          giftLabel={preview.gift === "extend" ? "مدّد اشتراكه 7 أيام" : "أهدِه 7 أيام من Plus"}
          giftSub={preview.gift === "extend" ? `يصير اشتراكه حتى ${day} · تُضاف جملتها إلى الإشعار` : `تنتهي في ${day} · تُضاف جملتها إلى الإشعار`}
          giftDisabled={noGift}
          sendLabel={kind === "bug" ? "✓ أصلحناها — أرسل الشكر" : "✓ نفّذناه — أرسل الشكر"}
        />
      ) : (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
          <p className="text-12 text-muted">
            {r.thankedAt
              ? r.giftUntil
                ? `أُرسل الشكر · ${r.plan === "plus" ? "Plus" : "هديّة"} حتى ${thanksDay(r.giftUntil, "ar")}`
                : "أُرسل الشكر دون هديّة"
              : open
                ? "أُرسل الشكر عنها من قبل"
                : "أُغلقت دون إشعار"}
          </p>
          <form action={done}>
            <input type="hidden" name="id" value={r.id} />
            <input type="hidden" name="state" value={state} />
            <input type="hidden" name="done" value={open ? "1" : "0"} />
            <button type="submit" className={buttonClass({ variant: "surface", size: "sm" })}>
              {open ? "أغلقها" : "أعِد فتحها"}
            </button>
          </form>
        </div>
      )}
    </section>
  );
}

function thanksNotice(g: string | undefined, reached: boolean): string {
  const what = g === "extend" ? "مُدّد اشتراكه 7 أيام، و" : g === "new" ? "مُنح 7 أيام Plus، و" : "";
  return reached
    ? `${what}أُرسل إشعار الشكر، وأُغلقت الملاحظة.`
    : `${what}أُغلقت الملاحظة، ولم يصله إشعار: لا جهاز مسجّل له أو تعذّر الإرسال.`;
}

export default async function AdminFeedbackPage({
  searchParams,
}: {
  searchParams: Promise<{ state?: string; err?: string; ok?: string; g?: string; dev?: string }>;
}) {
  const admin = await getAmAdmin();
  if (!admin) notFound();
  const sp = await searchParams;
  const state: State = STATES.some((s) => s.key === sp.state) ? (sp.state as State) : "open";
  const rows = await getAdminFeedback(state);

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-22 font-bold">الملاحظات</h1>
          <p className="text-12 text-muted">ما يكتبه المستخدمون من «أرسل مشكلة أو اقتراح» — الأحدثُ أوّلاً</p>
        </div>
      </header>

      <AdminNotice
        err={sp.err}
        ok={sp.ok}
        okText={sp.ok === "thanks" ? thanksNotice(sp.g, Number(sp.dev) > 0) : undefined}
      />

      <nav className={`${chipRow} flex gap-2`} aria-label="تصفية الملاحظات">
        {STATES.map((s) => (
          <Link key={s.key} href={`/admin/feedback?state=${s.key}`} className={chipClass(s.key === state)}>
            {s.label}
            {/* 🆕 T921 — العددُ في دائرته لا بعد نقطة: «جديدة · ١» كانت تُقرأ «جديدة ١٠» (النقطةُ بجوار الرقم الهنديّ تشبه الصفر) */}
            {s.key === "open" && state === "open" && rows.length ? (
              <span className="ms-1.5 inline-grid min-w-5 h-5 place-items-center rounded-full bg-[color:var(--on-accent)] px-1 text-12 text-accent">{rows.length}</span>
            ) : null}
          </Link>
        ))}
      </nav>

      {rows.length === 0 ? (
        <p className="text-14 text-muted">{state === "done" ? "لا شيء أُغلق بعد." : "لا شيء ينتظر."}</p>
      ) : (
        <div className="space-y-3">
          {rows.map((r) => (
            <Row key={r.id} r={r} state={state} />
          ))}
        </div>
      )}
    </div>
  );
}
