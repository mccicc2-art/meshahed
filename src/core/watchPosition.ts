/**
 * ====== 🆕 T821 — موضعُ المشاهدة كما يُعرض («وقفت عند 23:10 · Plex») ======
 *
 * وحدةٌ نقيّة يقرؤها الخادمُ والتطبيقُ والويب: شكلُ الموضع في العقود، وساعتُه، ونسبتُه.
 * ⚖️ الموضعُ **خاصٌّ بصاحبه** (هجرة ٣٠٧): لا يدخل عقداً يراه غيرُه.
 */
import type { HomeStoppedMovie } from "./contracts/home";

export type WatchPositionView = {
  /** أين وقف، بالثواني */
  seconds: number;
  /** مدّةُ العمل بالثواني — `null`: المصدرُ لم يرسلها (لا نسبة) */
  duration: number | null;
  /** من أين وصل: `plex` · `jellyfin` · `emby` … (مفاتيحُ `SIGNAL_SOURCES`) */
  source: string;
  /** متى، ISO */
  at: string;
};

/** «23:10» · «1:02:05» — أرقامٌ لاتينيّة بنقطتين في اللغتين، كعدّاد المشغّل نفسِه */
export function positionClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const two = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
}

/** نسبةُ ما قُطع (٠–١٠٠)، أو `null` بلا مدّة */
export function positionPct(p: Pick<WatchPositionView, "seconds" | "duration">): number | null {
  if (!p.duration || p.duration <= 0) return null;
  return Math.max(0, Math.min(100, Math.round((p.seconds / p.duration) * 100)));
}

/** اسمُ المصدر كما يُكتب — الأسماءُ أعلامٌ لا تُترجم */
const SOURCE_NAMES: Record<string, string> = {
  plex: "Plex",
  jellyfin: "Jellyfin",
  emby: "Emby",
  kodi: "Kodi",
  netflix: "Netflix",
  prime: "Prime Video",
  disney: "Disney+",
  osn: "OSN+",
  shahid: "Shahid",
  appletv: "Apple TV",
  stremio: "Stremio",
  nuvio: "Nuvio",
};
export const positionSourceName = (source: string): string => SOURCE_NAMES[source] ?? source;

/** 🆕 T822 — بطاقةُ «تابِع المشاهدة» لفيلمٍ وقف في منتصفه. مفتاحُها ببادئةٍ لا يحملها نوعٌ آخر (`c-` عمل · `lc-`/`pl-` قوائم) */
export type MovieStopCard = { type: "movie"; key: string } & HomeStoppedMovie;
export const movieStopCard = (m: HomeStoppedMovie): MovieStopCard => ({ type: "movie", key: `m-${m.id}`, ...m });
