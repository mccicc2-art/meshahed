import { looksIndian } from "./indianMute.ts";
/**
 * ====== 🆕 T639 — تقويمُ لوبز: القراءةُ الخالصة (بلا تبعيّات — تختبره `node --test` مباشرة) ======
 *
 * أحمد ٢٩ نوفمبر: «تحسب مسبقا و بنعمل تقويم للوبز و تحفظ فيه و كل المستخدمين يسحب منه حسب اهتمامه و تقويم لوبز يتحدث
 * يوميا و البيانات تبقى و لا نحذف و يستطيع الشخص يرى شهره السابق و يرى شهره القادم».
 *
 * الجدولُ (`loopz_calendar`، ٢٨٢) يبنيه الخادمُ مرّةً في اليوم للجميع (`lib/loopzCalendar.ts`)؛ وهذا الملفُّ يقرّر ما يراه
 * العضوُ منه: ما زال صحيحاً · ما يناسب ذوقَه وتفضيلاتِه · ما ليس في مكتبته · كم في اليوم — ثمّ اسمُه وملصقُه بلغته ووضع أسمائه.
 */

export type LoopzCalendarTag = "cinema" | "release" | "starts";

/** صفُّ الجدول كما يُقرأ */
export type LoopzCalendarRow = {
  date: string;
  kind: "movie" | "tv";
  tmdb_id: number;
  tag: LoopzCalendarTag;
  title_ar: string | null;
  title_en: string | null;
  title_orig: string | null;
  poster_ar: string | null;
  poster_en: string | null;
  genre_ids: number[] | null;
  lang: string | null;
  popularity: number | null;
  last_seen: string;
};

export type LoopzCalendarItem = { date: string; kind: "movie" | "tv"; id: number; title: string; poster_path: string | null; tag: LoopzCalendarTag };

/**
 * **ما زال صحيحاً** — لا يُحذف صفٌّ أبداً، فالقراءةُ هي التي تختار. قاعدةٌ واحدةٌ للماضي والقادم:
 * - رآه بناءٌ في مهلة `SLACK_DAYS` قبل يومه — أو قبل آخر بناءٍ إن كان يومُه بعده: البناءُ يأخذ الأشهرَ بالشعبيّة، فعملٌ على الحافّة
 *   يغيب يوماً ثمّ يعود ولا يختفي لأجل ذلك، والشهرُ السابقُ يبقى كما عُرف (مراجعةُ T639).
 * - **وليس للعمل نفسِه صفٌّ أحدثُ في يومٍ آخر** (`newest`): موعدٌ تأجّل أو تقدّم يسقط صفُّه القديم، ماضياً كان أو قادماً.
 */
export const SLACK_DAYS = 7;

export function stillTrue(row: Pick<LoopzCalendarRow, "date" | "last_seen">, latest: string, newest = row.last_seen): boolean {
  const anchor = row.date < latest ? row.date : latest;
  return row.last_seen >= shiftDay(anchor, -SLACK_DAYS) && row.last_seen >= newest;
}

/** أحدثُ `last_seen` لكلِّ (نوع · عمل · وسم) بين الصفوف المقروءة — صفٌّ أقدمُ منه لعملٍ نُقل موعدُه */
export function newestSeen(rows: readonly Pick<LoopzCalendarRow, "kind" | "tmdb_id" | "tag" | "last_seen">[]): Map<string, string> {
  const m = new Map<string, string>();
  for (const r of rows) {
    const k = `${r.kind}-${r.tmdb_id}-${r.tag}`;
    const cur = m.get(k);
    if (!cur || r.last_seen > cur) m.set(k, r.last_seen);
  }
  return m;
}

/** يومٌ مزاحٌ بأيّام (`YYYY-MM-DD`) */
export function shiftDay(day: string, delta: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + delta * 86_400_000).toISOString().slice(0, 10);
}

export type MemberFilter = {
  /** «ما ينزل في السينما» · «القادم لذوقك» (`ui_state.week`) */
  prefs: { cinema: boolean; taste: boolean };
  /** أنواعُ المفضّلة بمعرّفات كلِّ نوع (الفيلمُ والمسلسلُ مختلفان) — فارغةٌ ⇒ الأشهرُ بلا قيد */
  genres: { movie: ReadonlySet<number>; tv: ReadonlySet<number> };
  /** ما في المكتبة وما شوهد (`movie-1` · `tv-2`) */
  known: ReadonlySet<string>;
  /** لغاتٌ استبعدها من التوصيات (`original_language`) */
  excludedLangs: readonly string[];
  /** 🆕 T987 — اختار الهنديَّ في تفضيلاته (`wantsIndian`)؟ وإلّا فالعملُ الهنديُّ لا يُقترح في «لذوقك» ولا «في السينما» */
  indianOk?: boolean;
};

/** يناسبه؟ — الوسمُ مسموحٌ في تفضيلاته، وليس عنده، ولغتُه غيرُ مستبعدة، و«لذوقك» من أنواعه إن اختار أنواعاً */
export function fitsMember(row: LoopzCalendarRow, f: MemberFilter): boolean {
  /* صفٌّ بلا ملصقٍ بلغتيه لا يُرسم في خانةٍ ملصقُها هو المحتوى (`upcomingByFilter` كان يُسقطه أيضاً) */
  if (!row.poster_ar && !row.poster_en) return false;
  if (row.tag === "cinema" ? !f.prefs.cinema : !f.prefs.taste) return false;
  if (f.known.has(`${row.kind}-${row.tmdb_id}`)) return false;
  const lang = (row.lang ?? "").toLowerCase();
  if (lang && f.excludedLangs.includes(lang)) return false;
  if (!f.indianOk && looksIndian({ original_language: lang })) return false;
  if (row.tag !== "cinema") {
    const want = f.genres[row.kind];
    if (want.size && !(row.genre_ids ?? []).some((g) => want.has(g))) return false;
  }
  return true;
}

/**
 * **الترتيب** — عملٌ واحدٌ مرّةً واحدة (السينما أوّلاً: سببُها الأوضح، ثمّ الأبكر)، ثمّ في كلِّ يومٍ: السينما أوّلاً ثمّ الأشهر،
 * و`perDay` في اليوم على الأكثر، ثمّ بالتاريخ و`cap` في المجموع.
 */
export function rankForMember(rows: readonly LoopzCalendarRow[], perDay: number, cap: number): LoopzCalendarRow[] {
  const byPriority = [...rows].sort(
    (a, b) => tagRank(a.tag) - tagRank(b.tag) || a.date.localeCompare(b.date) || (b.popularity ?? 0) - (a.popularity ?? 0),
  );
  const seen = new Set<string>();
  const unique = byPriority.filter((r) => {
    const k = `${r.kind}-${r.tmdb_id}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  const days = new Map<string, LoopzCalendarRow[]>();
  for (const r of unique) days.set(r.date, [...(days.get(r.date) ?? []), r]);
  const out: LoopzCalendarRow[] = [];
  for (const date of [...days.keys()].sort()) {
    const day = (days.get(date) ?? []).sort((a, b) => tagRank(a.tag) - tagRank(b.tag) || (b.popularity ?? 0) - (a.popularity ?? 0));
    out.push(...day.slice(0, perDay));
  }
  return out.slice(0, cap);
}

const tagRank = (t: LoopzCalendarTag) => (t === "cinema" ? 0 : 1);

/**
 * **الاسمُ بوضع أسماء القارئ** — الوصفةُ نفسُها التي يطبّقها بابُ TMDB على كلِّ صفٍّ (D-1266 · D-1275):
 * - `loopz` (الافتراض): العربيُّ والإنجليزيُّ بأصلهما، وغيرُهما بالإنجليزيّة.
 * - `original`: الأصل.
 * - `localized` · `translit`: بلغة الواجهة (أسماءُ الكتابة الصوتيّة في قاعدتنا لا في TMDB — فتأخذ لغةَ الواجهة كما في الصفوف).
 * وما غاب يأخذ أقربَ ما حضر — اسمٌ بلغةٍ أخرى أهونُ من صفٍّ بلا اسم.
 */
export function nameFor(row: Pick<LoopzCalendarRow, "title_ar" | "title_en" | "title_orig" | "lang">, locale: "ar" | "en", mode: string): string {
  const ar = row.title_ar?.trim() || null;
  const en = row.title_en?.trim() || null;
  const orig = row.title_orig?.trim() || null;
  const lang = (row.lang ?? "").toLowerCase();
  if (mode === "original") return orig ?? en ?? ar ?? "";
  if (mode === "loopz" || mode === "") {
    if (lang === "ar" || lang === "en") return orig ?? (lang === "ar" ? ar : en) ?? en ?? ar ?? "";
    /* بلا اسمٍ إنجليزيّ يبقى باسمه بلغة الواجهة — كبابِ TMDB («اسمٌ بلغةٍ أخرى أهونُ من صفٍّ بلا اسم») */
    return en ?? (locale === "ar" ? ar : null) ?? orig ?? ar ?? "";
  }
  return (locale === "ar" ? ar ?? en : en ?? ar) ?? orig ?? "";
}

/** الملصقُ بلغة التطبيق (أحمد ٢٧ نوفمبر: «لغة الملصق تتبع لغة التطبيق») والآخرُ احتياطاً */
export function posterFor(row: Pick<LoopzCalendarRow, "poster_ar" | "poster_en">, locale: "ar" | "en"): string | null {
  return (locale === "ar" ? row.poster_ar ?? row.poster_en : row.poster_en ?? row.poster_ar) ?? null;
}

/** من الصفوف المقروءة إلى ما يُرسل — الخطواتُ الأربعُ أعلاه بترتيبها */
export function itemsForMember(
  rows: readonly LoopzCalendarRow[],
  o: {
    latest: string;
    dates: ReadonlySet<string>;
    filter: MemberFilter;
    perDay: number;
    cap: number;
    locale: "ar" | "en";
    mode: string;
    /** صفوفُ المعرّفات نفسِها في كلِّ الأيّام (بلا مدى) — لمعرفة موعدٍ نُقل */
    seen?: readonly Pick<LoopzCalendarRow, "kind" | "tmdb_id" | "tag" | "last_seen">[];
  },
): LoopzCalendarItem[] {
  /* الأحدثُ من الصفوف المقروءة ومن قراءة المعرّفات بلا مدى (`seen`) — موعدٌ نُقل خارج الأيّام المطلوبة يُعرف أيضاً */
  const newest = newestSeen([...rows, ...(o.seen ?? [])]);
  const fit = rows.filter((r) => o.dates.has(r.date) && stillTrue(r, o.latest, newest.get(`${r.kind}-${r.tmdb_id}-${r.tag}`)) && fitsMember(r, o.filter));
  return rankForMember(fit, o.perDay, o.cap)
    .map((r) => ({ date: r.date, kind: r.kind, id: r.tmdb_id, title: nameFor(r, o.locale, o.mode), poster_path: posterFor(r, o.locale), tag: r.tag }))
    .filter((x) => x.title);
}

/**
 * **مدى البناء** — من أوّل الشهر السابق («يرى شهره السابق») إلى آخر ما يُسمح بفتحه من الشهور القادمة (`monthsAhead`).
 * أيّامٌ بصيغة `YYYY-MM-DD`، وشهورُ المدى بترتيبها لبنائها شهراً شهراً.
 */
export function buildWindow(today: string, monthsAhead: number): { from: string; to: string; months: { from: string; to: string }[] } {
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7)) - 1;
  const months: { from: string; to: string }[] = [];
  for (let d = -1; d <= monthsAhead; d++) {
    const first = new Date(Date.UTC(y, m + d, 1));
    const last = new Date(Date.UTC(y, m + d + 1, 0));
    months.push({ from: first.toISOString().slice(0, 10), to: last.toISOString().slice(0, 10) });
  }
  return { from: months[0].from, to: months[months.length - 1].to, months };
}
