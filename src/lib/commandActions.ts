"use server";

import { redirect } from "next/navigation";
import { adminChanged } from "@/lib/admin";
import { getAmAdmin, getUser } from "@/lib/data";
import { COMMAND_APPROVERS, commandApproveRelease, commandDecide, commandDecideOption, commandRaise, commandRequestControl, commandSettle } from "@/lib/command";
import { getLiveInbox } from "@/lib/adminLive";

/**
 * ====== أفعالُ غرفة القيادة — كلُّها تسجيلُ قرارٍ لا تنفيذ ======
 *
 * قرارُ أحمد «٢أ» (٢٧ نوفمبر ٢٠٢٦): زرُّ الإدارة **يسجّل الموافقة فقط**؛ التنفيذُ
 * والرفعُ يقعان في محادثةٍ تقرأ الموافقات («نفّذ الموافَق عليه»). فلا فعلَ هنا
 * يبني كوداً أو يرفع أو يغيّر مهمّةً مجدولة — بل صفٌّ في سجلّ المعاينة يقرؤه
 * المجلسُ والمحادثات.
 *
 * **ومن يقرّر**: أحمد وخالد وحدهما («٣أ»)، بالمعرّف لا بالاسم، وبعد التحقّق أنّ
 * الحسابَ مديرٌ أصلاً. **والسببُ إلزاميٌّ حيث يُغلق بابٌ** (رفضُ بند · موافقةُ رفع · إيقافُ وكيل)،
 * **واختياريٌّ في «وافق» و«أجّل» واختيارِ خيار** (أحمد ٢٧ نوفمبر «أ»، بعد أن حجب الحقلُ ضغطتَه الأولى):
 * البطاقةُ نفسُها تقول ماذا اختير، فالملاحظةُ زيادةٌ لا شرط.
 */

async function approver(): Promise<{ id: string; name: string }> {
  const [user, admin] = await Promise.all([getUser(), getAmAdmin()]);
  const name = user ? COMMAND_APPROVERS[user.id] : undefined;
  if (!user || !admin || !name) throw new Error("not_approver");
  return { id: user.id, name };
}

function reasonOf(formData: FormData): string {
  const r = String(formData.get("reason") ?? "").trim();
  if (r.length < 3) throw new Error("reason_required");
  return r.slice(0, 500);
}

function back(formData: FormData): string {
  const to = String(formData.get("back") ?? "/admin/command");
  /* لا نعيد التوجيه إلا داخل الإدارة — قيمةٌ من النموذج لا يُوثق بها */
  return to.startsWith("/admin/") && !to.startsWith("//") ? to.split("?")[0] : "/admin/command";
}

const DECISIONS = ["approve", "accept", "defer", "reject"] as const;
/** سطرُ السجلّ حين لا يكتب المقرِّرُ ملاحظة — عمودُ السبب لا يقبل فراغاً */
const DEFAULT_NOTE: Partial<Record<(typeof DECISIONS)[number], string>> = { approve: "وافق على التنفيذ", defer: "أُجِّل" };

function noteOf(formData: FormData): string {
  return String(formData.get("reason") ?? "").trim().slice(0, 500);
}

export async function decideItemAction(formData: FormData) {
  const to = back(formData);
  try {
    const who = await approver();
    const item = String(formData.get("item") ?? "");
    const raw = String(formData.get("decision") ?? "");
    if (!/^[A-Z]{1,3}-\d{1,4}$/.test(item)) throw new Error("bad_decision");
    /* 🆕 مهمّة ٦٦٢ — زرُّ الخيار في بطاقة القرار: `option:a` · `option:b` · `option:c` */
    const option = /^option:([abc])$/.exec(raw)?.[1] as "a" | "b" | "c" | undefined;
    if (option) {
      const sig = String(formData.get("sig") ?? "");
      await commandDecideOption(item, option, who.name, who.id, noteOf(formData), /^[0-9a-f]{32}$/.test(sig) ? sig : null);
    } else {
      const decision = raw as (typeof DECISIONS)[number];
      if (!DECISIONS.includes(decision)) throw new Error("bad_decision");
      const note = noteOf(formData);
      await commandDecide(item, decision, who.name, who.id, note.length >= 3 ? note : (DEFAULT_NOTE[decision] ?? reasonOf(formData)));
    }
  } catch (e) {
    redirect(`${to}?err=${encodeURIComponent((e as Error).message.slice(0, 140))}`);
  }
  adminChanged();
  redirect(`${to}?ok=decided`);
}

export async function approveReleaseAction(formData: FormData) {
  const to = back(formData);
  try {
    const who = await approver();
    const ids = String(formData.get("tasks") ?? "")
      .split(",")
      .map((s) => Number(s))
      .filter((n) => Number.isInteger(n) && n > 0)
      .slice(0, 50);
    if (ids.length === 0) throw new Error("bad_decision");
    await commandApproveRelease(ids, who.name, who.id, reasonOf(formData));
  } catch (e) {
    redirect(`${to}?err=${encodeURIComponent((e as Error).message.slice(0, 140))}`);
  }
  adminChanged();
  redirect(`${to}?ok=release`);
}

export async function controlAgentAction(formData: FormData) {
  const to = back(formData);
  try {
    const who = await approver();
    const agent = String(formData.get("agent") ?? "");
    const action = String(formData.get("action") ?? "");
    if (!/^[a-z_]{2,40}$/.test(agent) || !["pause", "resume", "run_now"].includes(action)) throw new Error("bad_decision");
    await commandRequestControl(agent, action as "pause" | "resume" | "run_now", who.name, who.id, reasonOf(formData));
  } catch (e) {
    redirect(`${to}?err=${encodeURIComponent((e as Error).message.slice(0, 140))}`);
  }
  adminChanged();
  redirect(`${to}?ok=control`);
}

/**
 * 🆕 **المالكُ يوجّه في مشكلةٍ حيّة** (المهمّة ٨٤٣ — أحمد ٨ ديسمبر: «كيف أصلح الأخطاء وأوجّه بإصلاحها؟»).
 *
 * 🔑 **النموذجُ يحمل مفتاحاً لا نصّاً**: العنوانُ والدليلُ والحلُّ يُعاد حسابُها هنا من القراءة الحيّة (`getLiveInbox`) — فلا يكتب
 * أحدٌ في سجلّ المنفّذ كلاماً من حقلٍ مخفيّ، ومشكلةٌ زالت بين الرسم والضغط تُرفض ولا تُفتح بنداً عن شيءٍ لم يعد قائماً.
 * 🔑 **وهو تسجيلٌ كسائر الأفعال هنا**: «أصلِح» بندٌ موافَقٌ عليه يقرؤه المنفّذ في دورته، والرفعُ بعده بكلمة «ارفع».
 * والإغلاقُ يحتاج سبباً كإغلاق أيِّ بند (أحمد ٢٧ نوفمبر «أ»)، والتوجيهُ والتأجيلُ لا.
 */
const RAISE_NOTE: Record<string, string> = { "أصلِح": "وجّه بالإصلاح", "تحقّق منه": "وجّه بالتحقّق من السبب", "وافق": "وافق على الحلّ" };
const RAISE_OK = { approve: "raised", defer: "deferred", reject: "closed" } as const;

export async function raiseProblemAction(formData: FormData) {
  const to = back(formData);
  const decision = String(formData.get("decision") ?? "") as keyof typeof RAISE_OK;
  try {
    const who = await approver();
    if (!Object.hasOwn(RAISE_OK, decision)) throw new Error("bad_decision");
    const key = String(formData.get("key") ?? "");
    const live = await getLiveInbox();
    const p = live.pending.find((x) => x.key === key);
    if (!p) throw new Error("problem_gone");
    const note = noteOf(formData);
    const reason = decision === "reject" ? reasonOf(formData) : note.length >= 3 ? note : decision === "defer" ? "أُجِّل" : RAISE_NOTE[p.go];
    await commandRaise({
      key: p.key,
      decision,
      source: p.source,
      severity: p.severity,
      area: p.area,
      title: p.title,
      /* ما قرأه المالك ثمّ الأصلُ الخام: المنفّذُ يبدأ من الثاني، ومن يراجع يعرف ما وُعد به الأوّل */
      evidence: [p.what, `الأثر المتوقّع: ${p.effect}`, ...p.tech].join("\n").slice(0, 4000),
      proposal: p.go === "تحقّق منه" ? `تحقّق من السبب أوّلاً، ولا تبنِ قبل أن يتبيّن. ${p.fix}` : p.fix,
      kind: p.kind,
      byName: who.name,
      byUser: who.id,
      reason,
    });
  } catch (e) {
    redirect(`${to}?err=${encodeURIComponent((e as Error).message.slice(0, 140))}`);
  }
  adminChanged();
  redirect(`${to}?ok=${RAISE_OK[decision]}`);
}

/** قرارٌ مسجَّلٌ لا بناءَ فيه (نظر فيه المنفّذُ ولم يفتح له مهمّة): المالكُ يغلقه حين يُنفَّذ، وإلا بقي في القائمة إلى الأبد */
export async function settleItemAction(formData: FormData) {
  const to = back(formData);
  try {
    const who = await approver();
    const item = String(formData.get("item") ?? "");
    if (!/^[A-Z]{1,3}-\d{1,4}$/.test(item)) throw new Error("bad_decision");
    const note = noteOf(formData);
    await commandSettle(item, who.name, note.length >= 3 ? note : "نُفِّذ — أُغلق من صندوق القرارات");
  } catch (e) {
    redirect(`${to}?err=${encodeURIComponent((e as Error).message.slice(0, 140))}`);
  }
  adminChanged();
  redirect(`${to}?ok=settled`);
}
