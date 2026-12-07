import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { WatchPositionView } from "@/core/watchPosition";

/**
 * ====== 🆕 T821 — موضعُ المشاهدة: كتابةُ الخادم وقراءةُ صاحبه (هجرة ٣٠٧) ======
 *
 * 🔑 **الكتابةُ للخادم وحدَه** — `recordWatchPosition` في `lib/linkTokens.ts` (داخل سياج مفتاح الخدمة، D-898) بجانب
 * `recordSignal`: كلاهما ما يكتبه رابطُ جهازٍ لصاحبه.
 * 🔑 **القراءةُ بجلسة العضو** (RLS: صفوفُه وحدَه) — لا بابَ يقرأ موضعَ غيرِه.
 * وكلُّها صامتةُ الفشل: موضعٌ لا يُقرأ لا يكسر الرئيسيّة ولا صفحةَ العمل.
 */
export type PositionRow = WatchPositionView & { kind: "movie" | "episode"; tmdb_id: number; season: number | null; episode: number | null };

type Raw = { media_type: string; tmdb_id: number; season: number; episode: number; position_s: number; duration_s: number | null; source: string; updated_at: string };
const COLS = "media_type, tmdb_id, season, episode, position_s, duration_s, source, updated_at";
const shape = (r: Raw): PositionRow => ({
  kind: r.media_type === "movie" ? "movie" : "episode",
  tmdb_id: r.tmdb_id,
  season: r.media_type === "movie" ? null : r.season,
  episode: r.media_type === "movie" ? null : r.episode,
  seconds: r.position_s,
  duration: r.duration_s,
  source: r.source,
  at: r.updated_at,
});
/** ما مضى عليه أكثرُ من هذا لا يُعرض (والكتابةُ التالية تنظّفه) */
const FRESH_DAYS = 180;
const since = () => new Date(Date.now() - FRESH_DAYS * 86_400_000).toISOString();

/** مواضعُ صاحب الجلسة كلُّها، الأحدثُ أوّلاً — للرئيسيّة */
export async function myWatchPositions(limit = 200): Promise<PositionRow[]> {
  try {
    const db = await createClient();
    const { data } = await db.from("watch_positions").select(COLS).gte("updated_at", since()).order("updated_at", { ascending: false }).limit(limit);
    return ((data ?? []) as Raw[]).map(shape);
  } catch {
    return [];
  }
}

/** مواضعُه في عملٍ واحد: الفيلمُ صفٌّ على الأكثر، والمسلسلُ صفٌّ لكلِّ حلقةٍ وقف فيها */
export async function myPositionsFor(kind: "tv" | "movie", tmdbId: number): Promise<PositionRow[]> {
  try {
    const db = await createClient();
    const { data } = await db
      .from("watch_positions")
      .select(COLS)
      .eq("media_type", kind === "tv" ? "episode" : "movie")
      .eq("tmdb_id", tmdbId)
      .gte("updated_at", since())
      .order("updated_at", { ascending: false })
      .limit(50);
    return ((data ?? []) as Raw[]).map(shape);
  } catch {
    return [];
  }
}

/** شكلُ العقد: بلا مفاتيح العمل (حاملُه يعرفها) */
export const positionView = (r: PositionRow): WatchPositionView => ({ seconds: r.seconds, duration: r.duration, source: r.source, at: r.at });
