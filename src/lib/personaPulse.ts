import "server-only";
import { createClient } from "@/lib/supabase/server";
import { getTitlePulse } from "@/lib/data";

/**
 * ====== 🆕 T690 — درجاتُ شخصيّات لوبز AI تدخل تقييمَ المجتمع (أحمد ١ ديسمبر: «تقييم الـ AI تبع لوبز يدخلون في تقييم المجتمع») ======
 *
 * كانت درجةُ الشخصيّة تُرسم على مراجعتها ولا تُحسب (D-1565، الهجرة ٢٢٦): `title_pulse` و`title_rating_bins` يعدّان `ratings` وحدَه،
 * والشخصيّاتُ في `persona_reviews`. عُدولٌ صريحٌ عنه: النجمةُ في رأس العمل ورسمُ المراجعات يعدّانها كأيّ عضو.
 * 🔑 **في الخادم لا في القاعدة**: `title_persona_reviews` (الهجرة ٢٢٥) تعيد ما حان ظهورُه وحدَه بدرجته — فما لم يُنشر لا يُعدّ، ولا
 * هجرةَ جديدة. الدالّتان القديمتان كما هما (التطبيقُ الأقدمُ يقرأ ردّ الخادم نفسِه فيأخذ العدَّ الجديد بلا تحديث).
 */

/** درجاتُ الشخصيّات المنشورة لعملٍ واحد (١–١٠) — صامتةٌ عند الخطأ: لا شخصيّات = العدُّ القديم */
export async function personaGrades(tmdbId: number, mediaType: "tv" | "movie"): Promise<number[]> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("title_persona_reviews", { t_id: tmdbId, m_type: mediaType });
    if (error || !Array.isArray(data)) return [];
    return (data as { rating?: number | null }[])
      .map((r) => Math.round(Number(r.rating)))
      .filter((g) => Number.isFinite(g) && g >= 1 && g <= 10);
  } catch {
    return [];
  }
}

/** نبضُ العمل ودرجاتُ الشخصيّات فيه: العددُ يزيد بها والمتوسّطُ موزونٌ بها */
export async function getTitlePulseWithPersonas(
  tmdbId: number,
  mediaType: "tv" | "movie",
  withViewers = false,
): Promise<{ hearts: number; votes: number; avg: number; viewers: number }> {
  const [pulse, grades] = await Promise.all([getTitlePulse(tmdbId, mediaType, withViewers), personaGrades(tmdbId, mediaType)]);
  return mergePulse(pulse, grades);
}

export function mergePulse<T extends { votes: number; avg: number }>(pulse: T, grades: number[]): T {
  if (!grades.length) return pulse;
  const votes = pulse.votes + grades.length;
  const sum = pulse.avg * pulse.votes + grades.reduce((a, b) => a + b, 0);
  return { ...pulse, votes, avg: votes ? sum / votes : 0 };
}

/** أعمدةُ الرسم ودرجاتُ الشخصيّات فيها — `null` يبقى `null` (الرسمُ يُعدّ حينها من الصفوف) */
export function mergeBins(bins: { grade: number; n: number }[], grades: number[]): { grade: number; n: number }[] {
  if (!grades.length) return bins;
  const m = new Map<number, number>();
  for (const b of bins) m.set(b.grade, (m.get(b.grade) ?? 0) + b.n);
  for (const g of grades) m.set(g, (m.get(g) ?? 0) + 1);
  return [...m].map(([grade, n]) => ({ grade, n })).sort((a, b) => a.grade - b.grade);
}
