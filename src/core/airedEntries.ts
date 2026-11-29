import type { CalendarEntry } from "./calendar.ts";

/**
 * ====== 🆕 T641 — ما نزل من مكتبتك في التقويم: منطقٌ نقيّ ======
 *
 * أحمد ٢٩ نوفمبر بعد R359: «الشهر السابق … لا يعرض مانزل من مكتبتي» — ثمّ «١أ ٢أ ٣أ»: جدولٌ مشتركٌ لمواعيد الحلقات
 * (`loopz_episode_air`، ٢٨٣) يملؤه البناءُ اليوميّ، والشهرُ السابقُ وأيّامُ الشهر الجاري الماضية تُظهر ما نزل، وعلامةُ ✓
 * على ما شاهدتَه.
 *
 * - `airReadPlan` — **ما يُطلب من TMDB لمسلسلٍ واحد**: لا شيء إن كان آخرُ ما نزل منه قبل أوّل النافذة؛ وإلّا موسمُ آخرِ
 *   حلقةٍ (ومعه السابقُ إن بدأ الموسمُ داخل النافذة — موسمٌ انتهى وبدأ تاليه في الشهر نفسِه)؛ والموسمُ الطويلُ (كونان:
 *   ~١٢٠٠ حلقةٍ في موسم) حلقاتُه الأخيرةُ وحدَها، كما في `airSchedule` (D-1614b).
 * - `airedEntries` — **مدخلٌ واحدٌ لكلِّ مسلسلٍ في يومه** كمداخل القادم (`calendarEntries`)، برقم حلقته بصيغة لوبز
 *   (`S2 E6` كشارة المكتبة) — وحلقاتُ يومٍ واحدٍ متتاليةً `S1 E1–8`. و`watched` حين شوهدت حلقاتُ اليوم كلُّها.
 *
 * ⚠️ بلا مساراتٍ مستعارة (`@/`): يُختبر بـ`node --test` مباشرةً.
 */

export interface AiredEpisode {
  show: number;
  season: number;
  episode: number;
  /** `YYYY-MM-DD` */
  date: string;
}

export interface AiredShow {
  tmdbId: number;
  title: string;
  posterPath: string | null;
}

/** موسمٌ أطولُ من هذا لا يُجلب كاملاً (حدُّ `airSchedule` نفسُه) */
export const LONG_SEASON = 60;
/** كم حلقةً أخيرةً تُقرأ من الموسم الطويل — شهرٌ من حلقةٍ يوميّة (مراجعةُ T641: كانت ١٢ فلا يصل الفحصُ الأوّلُ إلى الشهر السابق)،
 *  وما بعد الفحص الأوّل يُقرأ يوماً بيوم */
export const LONG_BACK = 30;

export interface TvAirInfo {
  last: { season: number; episode: number; date: string | null } | null;
  seasons: { season: number; count: number; date: string | null }[];
}

export type AirRead = { kind: "none" } | { kind: "seasons"; seasons: number[] } | { kind: "episodes"; season: number; episodes: number[] };

export function airReadPlan(info: TvAirInfo, from: string): AirRead {
  const last = info.last;
  if (!last?.date || last.date < from || last.season < 1 || last.episode < 1) return { kind: "none" };
  const season = info.seasons.find((s) => s.season === last.season);
  if ((season?.count ?? 0) > LONG_SEASON) {
    const episodes = Array.from({ length: Math.min(LONG_BACK, last.episode) }, (_, i) => last.episode - i);
    return { kind: "episodes", season: last.season, episodes };
  }
  /* الموسمُ بدأ داخل النافذة (أو تاريخُه مجهول) ⇒ ما قبله قد نزل فيها أيضاً */
  const startedInside = !season?.date || season.date > from;
  const seasons = startedInside && last.season > 1 ? [last.season, last.season - 1] : [last.season];
  return { kind: "seasons", seasons };
}

export const watchedKey = (show: number, season: number, episode: number) => `${show}-${season}-${episode}`;

/** «S2 E6» — وحلقاتُ يومٍ واحد: متتاليةٌ «S1 E1–8»، ومتفرّقةٌ «S1 E1, E3»، ومن موسمين «S1 E10 – S2 E1» */
export function episodeSpan(eps: readonly { season: number; episode: number }[]): string {
  const sorted = [...eps].sort((a, b) => a.season - b.season || a.episode - b.episode);
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  if (!first) return "";
  if (sorted.length === 1) return `S${first.season} E${first.episode}`;
  if (first.season !== last.season) return `S${first.season} E${first.episode} – S${last.season} E${last.episode}`;
  const nums = [...new Set(sorted.map((e) => e.episode))];
  if (nums.length === 1) return `S${first.season} E${nums[0]}`;
  const contiguous = nums.every((n, i) => i === 0 || n === nums[i - 1] + 1);
  if (contiguous) return `S${first.season} E${nums[0]}–${nums[nums.length - 1]}`;
  const shown = nums.slice(0, 3).map((n) => `E${n}`).join(", ");
  return `S${first.season} ${shown}${nums.length > 3 ? ` +${nums.length - 3}` : ""}`;
}

export function airedEntries(
  aired: readonly AiredEpisode[],
  shows: ReadonlyMap<number, AiredShow>,
  watched: ReadonlySet<string>,
  { from, to }: { from: string; to: string },
): CalendarEntry[] {
  const groups = new Map<string, AiredEpisode[]>();
  for (const a of aired) {
    if (a.date < from || a.date > to || !shows.has(a.show)) continue;
    const k = `${a.show}|${a.date}`;
    const list = groups.get(k);
    if (list) list.push(a);
    else groups.set(k, [a]);
  }
  const out: CalendarEntry[] = [];
  for (const list of groups.values()) {
    const show = shows.get(list[0].show);
    if (!show) continue;
    const all = list.every((a) => watched.has(watchedKey(a.show, a.season, a.episode)));
    out.push({
      key: `tv-${show.tmdbId}`,
      tmdbId: show.tmdbId,
      media: "tv",
      title: show.title,
      posterPath: show.posterPath,
      date: list[0].date,
      ep: episodeSpan(list),
      eps: new Set(list.map((a) => `${a.season}-${a.episode}`)).size,
      ...(all ? { watched: true } : {}),
    });
  }
  /* ترتيبُ `calendarEntries` نفسُه: بالتاريخ ثمّ بالاسم */
  out.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
  return out;
}
