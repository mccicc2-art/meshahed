/**
 * ====== أيّامُ النشاط — قواعدُ شاشة `/activity` الخالصة (🆕 Phase 11-N · N1) ======
 *
 * نُقلت من `components/ActivityScreen.tsx` حرفاً كي يقرأها التطبيقُ (تبويبُ «النشاط» في ملفّ الشخص الأصليّ) والويبُ معاً:
 * الرقاقاتُ وشرطُها، ومفاتيحُ الأيّام بتوقيت القارئ، ودمجُ حلقات اليوم الواحد في مدى، والساعة — **قاعدةٌ واحدةٌ لقارئَين**
 * (القاعدة ٣). لا استيرادَ هنا إلّا القاموس.
 */
import type { Dict, Locale } from "./i18n";
export type ActivityKind = "watch" | "rate" | "review" | "list";
/** 🆕 D-1505 — من سجّل المشاهدة (`lib/watchSource`) — وغيابُه «بيده» */
/* 🆕 هجرة ٢٣٥ — سيرفراتُ البيت: ما أجاب عنه العضو من سؤال Plex أو Jellyfin أو Emby */
/* 🆕 `netflix` — مزامنةُ نتفليكس (هجرة ٢٦٥) */
/* 🆕 `nuvio` — إضافةُ Stremio في Nuvio برابطه (هجرة ٢٦٧) */
/* 🆕 `osn` — مزامنةُ OSN+ (هجرة ٢٦٨) */
export type WatchSource = "stremio" | "nuvio" | "widget" | "import" | "auto" | "plex" | "jellyfin" | "emby" | "kodi" | "netflix" | "osn" | "shahid" | "prime" | "appletv" | "disney" | "crunchyroll";

export interface ActivityItem {
  id: string;
  kind: ActivityKind;
  /** لحظةُ الفعل — ISO من الخادم */
  at: string;
  mediaType: "tv" | "movie";
  tmdbId: number;
  title: string;
  /** رابطٌ جاهز — العميلُ لا يعرف قاعدةَ صور TMDB */
  poster: string | null;
  season?: number | null;
  episode?: number | null;
  rating?: number | null;
  listName?: string | null;
  /** 🆕 D-1504 — مدّةُ المشاهدة بالدقائق (من جدولَي المشاهدة) — لساعات «هذا الأسبوع»؛ تغيب في نشاط غيرك */
  runtime?: number | null;
  /** 🆕 D-1504 — حلقاتُ الصفِّ المدموج بعينها: عددُها يُكتب، وحذفُها من السجلّ يرسلها كما هي (`episodes-unmark`) */
  eps?: { s: number; e: number }[];
  /** 🆕 D-1505 — من سجّل المشاهدة: `stremio` · `widget` · `import` · `auto` — `null` بيده (شارةُ السجلّ) */
  source?: WatchSource | null;
  /** 🆕 T525 — مقتطفُ المراجعة لصفِّ «راجع» (`reviewExcerpt`، «٣أ»: سطران والضغطُ يفتحها) — يغيب عن غيره وعن خادمٍ أقدم */
  review?: string | null;
  /** 🆕 T525 — المراجعةُ فيها حرق: يُرسم «فيها حرق» لا النصّ */
  spoiler?: boolean;
}

export type Scope = "all" | "watch" | "rate" | "review" | "list";
export const SCOPES: Scope[] = ["all", "watch", "rate", "review", "list"];


export function label(s: Scope, t: Dict): string {
  return s === "all"
    ? t.searchTabAll
    : s === "watch"
      ? t.activityTabWatched
      : s === "rate"
        ? t.activityTabRatings
        : s === "review"
          ? t.activityTabReviews
          : t.searchTabLists;
}

/**
 * **الرقاقةُ تسأل «ما نوعُ هذا الفعل؟»** — **و«تقييمات» تشمل الرأيَ ذا
 * النجمة**: من كتب رأياً وأعطى تسعةً **قيّم فعلاً**، **وإخفاؤه عن
 * رقاقة التقييمات كذبٌ صغير** (D-374). **و«آراء» وحدَها النصّ.**
 */
export function keep(it: ActivityItem, scope: Scope): boolean {
  if (scope === "all") return true;
  /* T790 — «تقييمات» للأعمال: مراجعةُ الحلقة في «مراجعات» وحدَها (النجمةُ المجرّدةُ للحلقة لا تدخل السجلَّ أصلاً) */
  if (scope === "rate") return it.rating != null && (it.kind === "rate" || it.kind === "review") && !isEpisodeReview(it);
  return it.kind === scope;
}

/**
 * 🔴 🆕 **مفتاحُ يومِ القارئ الآن** (D-656، بلاغُ أحمد: «فيه أشياء
 * عملتها قبل أسبوع وموجودة إني عملتها اليوم»).
 *
 * 🔴 **والعطلُ كان أن الشاشةَ بلا «الآن»**: «اليوم» كانت تُعرَّف **يومَ
 * أحدثِ صفٍّ معروض** — **فأحدثُ صفٍّ يُوسَم «اليوم» مهما شاخ**، ورأيٌ
 * كُتب في ١٨ أغسطس قُرئ «اليوم» في ٢٦ منه. **وتحته «هذا الأسبوع: صفر
 * نشاط»** لأن العدّادَ كان يقيس من أحدثِ صفٍّ **غيرِ مصفّى** —
 * **مبدآن للزمن في شاشةٍ واحدةٍ يتناقضان أمام القارئ** (D-145/D-374).
 *
 * 🔑 **والقاعدةُ «لا `Date.now()` في مكوّن» صحيحةٌ وسببُها الترطيب** —
 * **والعلاجُ ليس التخلّي عن «الآن» بل قراءتُه بالآلة التي في الملفّ
 * أصلاً**: `useSyncExternalStore` تعطي الخادمَ لقطةً والمتصفّحَ أخرى
 * بلا تحذيرِ ترطيب — **وهي بعينها ما يُقسَم بها اليومُ هنا منذ يومه.**
 * **فالخادمُ يحسب بـUTC والمتصفّحُ بساعة صاحبه، وكلاهما «الآن».**
 */
export function nowDayKey(local: boolean): string {
  return dayKey(new Date().toISOString(), local);
}

export interface DayGroup {
  key: string;
  label: string;
  rows: ActivityItem[];
}

/**
 * **يومٌ لكلِّ مجموعة، وحلقاتُ المسلسل الواحد فيه صفٌّ واحد.**
 *
 * **والدمجُ هنا لا في الخادم** لأن حدَّ اليوم نفسَه يتبدّل بالترطيب —
 * **ودمجٌ محسوبٌ على يومٍ خاطئ يُخرج مدًى خاطئاً.**
 */
export function groupDays(
  items: ActivityItem[],
  local: boolean,
  t: Dict,
  locale: Locale,
  todayKey: string,
): DayGroup[] {
  const byDay = new Map<string, ActivityItem[]>();
  for (const it of items) {
    const key = dayKey(it.at, local);
    const list = byDay.get(key);
    if (list) list.push(it);
    else byDay.set(key, [it]);
  }

  /* 🔴 **«اليوم» يومُ القارئ لا يومُ أحدثِ صفّ** (D-656): **كان
     `items[0]`** — **فأحدثُ صفٍّ يلبس «اليوم» ولو مضى عليه شهر**،
     **ورقاقةٌ تُبدِّل المعروضَ كانت تُبدِّل معنى «اليوم» نفسَه.** */
  const today = todayKey;
  const yesterday = shiftDay(today, -1);

  return [...byDay.entries()].map(([key, rows]) => ({
    key,
    label:
      key === today
        ? t.diaryToday
        : key === yesterday
          ? t.diaryYesterday
          : dayLabel(key, locale),
    rows: mergeEpisodes(rows, t),
  }));
}

/** مفتاحُ اليوم — بساعة القارئ بعد الترطيب، وبـUTC قبله */
export function dayKey(iso: string, local: boolean): string {
  const d = new Date(iso);
  if (!local) return iso.slice(0, 10);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function shiftDay(key: string, by: number): string {
  if (!key) return "";
  const [y, m, d] = key.split("-").map(Number);
  const date = new Date(y, (m ?? 1) - 1, (d ?? 1) + by);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate(),
  ).padStart(2, "0")}`;
}

export function dayLabel(key: string, locale: Locale): string {
  const [y, m, d] = key.split("-").map(Number);
  const date = new Date(y, (m ?? 1) - 1, d ?? 1);
  return new Intl.DateTimeFormat(locale === "ar" ? "ar" : "en", {
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(date);
}

/** حلقاتُ مسلسلٍ واحدٍ في يومٍ واحد → صفٌّ واحدٌ بمداه (وصفةُ اليوميات) */
export function mergeEpisodes(rows: ActivityItem[], t: Dict): ActivityItem[] {
  const out: ActivityItem[] = [];
  const seen = new Map<number, number>();
  for (const r of rows) {
    if (r.kind !== "watch" || r.mediaType !== "tv" || r.episode == null) {
      out.push(r);
      continue;
    }
    const at = seen.get(r.tmdbId);
    const ep = { s: r.season ?? 0, e: r.episode };
    if (at === undefined) {
      seen.set(r.tmdbId, out.length);
      out.push({ ...r, eps: [ep] });
      continue;
    }
    const head = out[at];
    const from = Math.min(head.episode ?? 0, r.episode);
    const to = Math.max(head.episode ?? 0, r.episode);
    /* **والموسمُ موسمُ الرأس** — ومن شاهد موسمين في يوم يرى مداً واحداً
       بموسم الأحدث؛ **وهو ما كانت تفعله اليومياتُ حرفاً.** */
    out[at] = {
      ...head,
      episode: to,
      season: head.season,
      listName: t.actEpisodeRange(head.season ?? 0, from, to),
      /* 🆕 D-1504 — **والمدّةُ تُجمع**: صفٌّ واحدٌ لثلاث حلقاتٍ يحمل وقتَها كلَّه */
      runtime: head.runtime != null || r.runtime != null ? (head.runtime ?? 0) + (r.runtime ?? 0) : null,
      eps: [...(head.eps ?? []), ep],
    };
  }
  return out;
}

/** الساعةُ بتوقيت القارئ بعد الترطيب — وبـUTC في أوّل رسمةِ خادم */
export function clock(iso: string, locale: Locale, local: boolean): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat(locale === "ar" ? "ar" : "en", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: local ? undefined : "UTC",
  }).format(d);
}

/** فعلُ الصفّ («أنهى» · «شاهد» · «قيّم» · «راجع» · «أضاف») — `Row` الويب */
export function verbOf(item: ActivityItem, t: Dict): string {
  /* 🆕 T526 — «شاهدت» للحلقة أيضاً: «أنهيت House» كانت توحي بأنّ المسلسل كلَّه انتهى، والصفُّ حلقتان */
  return item.kind === "watch"
    ? t.actVerbWatched
    : item.kind === "rate"
      ? t.actVerbRated
      : item.kind === "review"
        ? t.actVerbReviewed
        : t.actVerbAdded;
}

/** مدى الحلقات يسكن `listName` بعد الدمج — وإلّا فحلقةٌ واحدة */
export function episodeOf(item: ActivityItem, t: Dict): string | null {
  /* 🆕 T790 — مراجعةُ الحلقة تحمل قرصَها كالمشاهدة («S1 · E3»)، ومراجعةُ العمل بلا موسمٍ فلا قرص */
  if (item.kind === "review") return item.season != null && item.episode != null ? t.diaryEpisode(item.season, item.episode) : null;
  return item.kind === "watch" && item.mediaType === "tv"
    ? (item.listName ?? (item.season != null && item.episode != null ? t.diaryEpisode(item.season, item.episode) : null))
    : null;
}

/** 🆕 T790 — صفُّ «راجَع» لحلقةٍ لا لعمل: وجهتُه صفحةُ الحلقة لا صفحةُ المراجعة */
export function isEpisodeReview(item: Pick<ActivityItem, "kind" | "season" | "episode">): boolean {
  return item.kind === "review" && item.season != null && item.episode != null;
}

/**
 * 🆕 D-1504 — **حصيلةُ المشاهدة: حلقاتٌ وأفلامٌ وساعات** (تصميمُ «سجلّ المشاهدة»، اختيارُ أحمد ٢٧ أكتوبر: «أ»).
 * تُحسب من الصفوف **قبل الدمج** — فثلاثُ حلقاتٍ في صفٍّ واحدٍ تُعدّ ثلاثاً. **والساعاتُ `null` إن لم تصل مدّةٌ
 * واحدة** (نشاطُ غيرك، أو خادمٌ أقدمُ من التطبيق) — رقمٌ صفريٌّ كاذبٌ أسوأُ من غيابه.
 */
export function watchSummary(items: ActivityItem[]): { episodes: number; movies: number; hours: number | null } {
  let episodes = 0;
  let movies = 0;
  let minutes = 0;
  let known = false;
  for (const it of items) {
    if (it.kind !== "watch") continue;
    if (it.mediaType === "tv") episodes++;
    else movies++;
    if (it.runtime != null) {
      known = true;
      minutes += it.runtime;
    }
  }
  return { episodes, movies, hours: known ? Math.round(minutes / 60) : null };
}


/**
 * ====== 🆕 T526 — السجلُّ بالأسابيع (أحمد ٢٣ نوفمبر: «١أ» السحبُ بين الرقاقات · «ج» نصُّ المراجعة تحت العنوان · «نفذ وارفع») ======
 *
 * الأسبوعُ **سبعةُ أيّامٍ تنتهي باليوم** لا أسبوعُ تقويم: «هذا الأسبوع» هنا هو «هذا الأسبوع» في بطاقة الحصيلة منذ D-1504
 * (`shiftDay(today, -6)`) — ومبدآن للأسبوع في شاشةٍ واحدةٍ يتناقضان أمام القارئ (D-374). وبه لا نسأل: أيبدأ الأسبوعُ بالأحد أم الإثنين.
 * والعنوانُ يحمل حصيلتَه من صفوفه **قبل الدمج** (ثلاثُ حلقاتٍ في صفٍّ واحدٍ تُعدّ ثلاثاً — قاعدةُ `watchSummary`).
 */
export interface WeekTotals {
  episodes: number;
  movies: number;
  /** مسلسلاتٌ مختلفةٌ شوهدت منها حلقة */
  shows: number;
  ratings: number;
  reviews: number;
  lists: number;
}

export interface WeekGroup {
  /** `0` هذا الأسبوع · `1` الماضي · … */
  index: number;
  label: string;
  totals: WeekTotals;
  days: DayGroup[];
}

export function weekTotals(items: ActivityItem[]): WeekTotals {
  const shows = new Set<number>();
  const out: WeekTotals = { episodes: 0, movies: 0, shows: 0, ratings: 0, reviews: 0, lists: 0 };
  for (const it of items) {
    if (it.kind === "watch") {
      if (it.mediaType === "tv") {
        out.episodes++;
        shows.add(it.tmdbId);
      } else out.movies++;
    } else if (it.kind === "rate") out.ratings++;
    else if (it.kind === "review") out.reviews++;
    else out.lists++;
  }
  out.shows = shows.size;
  return out;
}

/** سطرُ الحصيلة: ما ليس صفراً وحدَه — «مراجعة واحدة · ٣ حلقات» — وصفرٌ كلُّه ⇒ فراغ */
export function totalsLine(x: WeekTotals, t: Dict): string {
  const parts: string[] = [];
  if (x.reviews) parts.push(t.actNReviews(x.reviews));
  if (x.ratings) parts.push(t.actNRatings(x.ratings));
  if (x.episodes) parts.push(t.actNEpisodes(x.episodes));
  if (x.movies) parts.push(t.actNMovies(x.movies));
  if (x.lists) parts.push(t.actNListAdds(x.lists));
  return parts.join(" · ");
}

/** كم يوماً بين مفتاحين (`YYYY-MM-DD`) — بالأيّام التقويميّة لا بالساعات، فلا يُخطئ يومُ تغيير الساعة */
function daysBetween(from: string, to: string): number {
  const at = (k: string) => {
    const [y, m, d] = k.split("-").map(Number);
    return Date.UTC(y, (m ?? 1) - 1, d ?? 1);
  };
  return Math.round((at(to) - at(from)) / 86_400_000);
}

/**
 * 🆕 **أحدُ الأسبوع الذي فيه اليوم** — الأسبوعُ يبدأ بالأحد (قرارُ أحمد ٢٦ نوفمبر، استوديو المشاركة «ق٢أ»)، كأسبوع الإحصائيات
 * (`statsRange`) وبطاقة السجلّ — فلا يقول السجلُّ «هذا الأسبوع» عن سبعة أيّامٍ وتقول البطاقةُ عن أسبوعٍ آخر.
 */
export function weekStartKey(dayKeyStr: string): string {
  const [y, m, d] = dayKeyStr.split("-").map(Number);
  const dow = new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1)).getUTCDay();
  return shiftDay(dayKeyStr, -dow);
}

/** رقمُ أسبوعٍ تقويميّ (من الأحد): ٠ هذا الأسبوع، ١ الذي قبله… — وما بعد اليوم (ساعةُ جهازٍ متأخّرة) من هذا الأسبوع */
export function weekIndexOf(key: string, todayKey: string): number {
  const d = daysBetween(key, weekStartKey(todayKey));
  return d <= 0 ? 0 : Math.floor((d - 1) / 7) + 1;
}

/** مدى الأسبوع رقم `index` — من الأحد إلى السبت: «٢٢ – ٢٨ نوفمبر» */
export function weekRange(todayKey: string, index: number, locale: Locale): string {
  const start = shiftDay(weekStartKey(todayKey), -7 * index);
  const end = shiftDay(start, 6);
  const fmt = (k: string) => {
    const [y, m, d] = k.split("-").map(Number);
    return new Intl.DateTimeFormat(locale === "ar" ? "ar" : "en", { day: "numeric", month: "short" }).format(new Date(y, (m ?? 1) - 1, d ?? 1));
  };
  return `${fmt(start)} – ${fmt(end)}`;
}

export function groupWeeks(
  items: ActivityItem[],
  local: boolean,
  t: Dict,
  locale: Locale,
  todayKey: string,
): WeekGroup[] {
  const byWeek = new Map<number, ActivityItem[]>();
  for (const it of items) {
    /* أسابيعُ تقويميّةٌ من الأحد (ق٢أ)؛ وصفٌّ بتاريخٍ بعد «اليوم» يُعدّ من هذا الأسبوع لا أسبوعاً سالباً */
    const idx = weekIndexOf(dayKey(it.at, local), todayKey);
    const list = byWeek.get(idx);
    if (list) list.push(it);
    else byWeek.set(idx, [it]);
  }
  return [...byWeek.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([index, rows]) => ({
      index,
      label: index === 0 ? t.activityThisWeek : index === 1 ? t.activityLastWeek : weekRange(todayKey, index, locale),
      totals: weekTotals(rows),
      days: groupDays(rows, local, t, locale, todayKey),
    }));
}
