import "server-only";
import { createClient } from "@/lib/supabase/server";
import { markLinkFailureNoticed, notifyLinkFailureMember } from "@/lib/push";

/**
 * ====== 🆕 المهمّة ٩٨٠ — **فشلُ الربط في الإدارة**: القراءةُ والقرار بجلسة المدير ======
 * الكتابةُ وإشعارُ العضو بمفتاح الخدمة في `lib/push.ts` (`recordLinkFailure`) — سياجُ مفتاح الخدمة (D-898) لا يُفتح لملفٍّ جديد.
 */

/* ——— الإدارة: القراءةُ والقرار بجلسة المدير (`am_admin()` في جسم الدالّتين، D-011) ——— */

export type AdminLinkFailure = {
  id: string;
  user: string;
  username: string | null;
  nickname: string | null;
  avatar: string | null;
  platform: string;
  kind: string;
  stage: string;
  reason: string;
  detail: string | null;
  attempts: number;
  ms: number | null;
  device: string | null;
  version: string | null;
  lang: string | null;
  notice: string | null;
  noticedAt: string | null;
  status: string;
  firstAt: string;
  lastAt: string;
  closedAt: string | null;
};
export type AdminLinkFailures = { today: number; week: number; waiting: number; rows: AdminLinkFailure[] };

const str = (v: unknown): string | null => (typeof v === "string" && v ? v : null);

/** `null` = تعذّرت القراءة (قبل الهجرة ٣٣٣ أو خطأ) — يُرسم «تعذّرت القراءة» لا «لا شيء» (D-063) */
export async function getAdminLinkFailures(days = 30): Promise<AdminLinkFailures | null> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("admin_link_failures", { p_days: days });
    if (error || !data) return null;
    const d = data as { today?: number; week?: number; waiting?: number; rows?: Record<string, unknown>[] };
    return {
      today: Number(d.today ?? 0),
      week: Number(d.week ?? 0),
      waiting: Number(d.waiting ?? 0),
      rows: (d.rows ?? []).map((r) => ({
        id: String(r.id),
        user: String(r.user),
        username: str(r.username),
        nickname: str(r.nickname),
        avatar: str(r.avatar),
        platform: String(r.platform ?? ""),
        kind: String(r.kind ?? ""),
        stage: String(r.stage ?? "-"),
        reason: String(r.reason ?? ""),
        detail: str(r.detail),
        attempts: Number(r.attempts ?? 1),
        ms: typeof r.ms === "number" ? r.ms : null,
        device: str(r.device),
        version: str(r.version),
        lang: str(r.lang),
        notice: str(r.notice),
        noticedAt: str(r.noticed_at),
        status: String(r.status ?? "open"),
        firstAt: String(r.first_at ?? ""),
        lastAt: String(r.last_at ?? ""),
        closedAt: str(r.closed_at),
      })),
    };
  } catch {
    return null;
  }
}

/** سطرُ القسم في غلاف الإدارة — `null` قبل الهجرة أو عند تعذّر القراءة */
export async function getAdminLinkFailureCounts(): Promise<{ today: number; waiting: number } | null> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("admin_link_failure_counts");
    if (error || !data) return null;
    const d = data as { today?: number; waiting?: number };
    return { today: Number(d.today ?? 0), waiting: Number(d.waiting ?? 0) };
  } catch {
    return null;
  }
}

/**
 * قرارُ المدير ثمّ إشعارُ العضو: «نعمل على حلّها» يرسل «رصدنا المشكلة» إن لم يصله، و«حُلّت» يرسل «حُلّت» دائماً،
 * و«ليست عطلاً» لا يرسل شيئاً. يعيد عددَ الأجهزة التي وصلها الإشعار (صفرٌ = لم يصل أحداً).
 */
export async function setAdminLinkFailure(id: string, status: "working" | "fixed" | "dismissed"): Promise<number> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_link_failure_set", { p_id: id, p_status: status });
  if (error) throw new Error(error.message);
  const r = data as { user?: string; platform?: string; notice?: string | null };
  if (!r?.user || !r.platform || status === "dismissed") return 0;
  if (status === "working" && r.notice === "ours") return 0;
  const notice = status === "fixed" ? "fixed" : "ours";
  const sent = await notifyLinkFailureMember({ to: r.user, platform: r.platform, notice, caseId: id });
  if (sent > 0) await markLinkFailureNoticed(id, notice);
  return sent;
}
