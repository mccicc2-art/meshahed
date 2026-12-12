/**
 * ====== «النشاط» سجلّاً زمنيّاً (🆕 T937 — أحمد ١٢ ديسمبر: «٦٦ ل١» ثمّ «نفذ»، التصميم activity5) ======
 *
 * ما ليس مشاهدةً وحدَه (المشاهداتُ صارت «يوميات» — T936): التقييمات · المراجعات · الإضافةُ إلى القوائم. فوقها أزرارُ التقويم
 * نفسُها بنقاطها ولا «الكل» («هذي اعملها نفس بدون زر الكل»): لا شيءَ مختارٌ = الكل، ولمسةٌ تختار نوعاً ولمسةٌ ثانيةٌ تلغيه.
 * والقواعدُ هنا خالصةٌ لتُختبر وحدَها: الدمجُ، ورأسُ اليوم، وسطرُ الوقت.
 */
import type { Locale } from "./i18n";
import type { Feeling } from "./ratingExtras";

export type FeedKind = "rate" | "review" | "list";
export const FEED_KINDS: FeedKind[] = ["rate", "review", "list"];

export type FeedWire = {
  at: string;
  kind: FeedKind;
  media_type: "tv" | "movie";
  tmdb_id: number;
  title: string;
  poster: string | null;
  /** مراجعةُ حلقة */
  season: number | null;
  episode: number | null;
  rating: number | null;
  feeling: Feeling | null;
  /** مقتطفُ المراجعة (`reviewExcerpt`) */
  review: string | null;
  spoiler: boolean;
  list_id: string | null;
  list_name: string | null;
};

export type FeedCounts = Record<FeedKind, number>;
/** `GET /api/v1/me/activity-feed?kind=&before=` — `counts` في الصفحة الأولى وحدَها (أعدادُ الأزرار من الجدول كلِّه لا ممّا حُمِّل) */
export type FeedPayload = { items: FeedWire[]; next: string | null; counts?: FeedCounts };

export type FeedWork = { mediaType: "tv" | "movie"; tmdbId: number; title: string; poster: string | null };
export type FeedEvent = {
  key: string;
  day: string;
  at: string;
  kind: FeedKind;
  mediaType: "tv" | "movie";
  tmdbId: number;
  title: string;
  poster: string | null;
  season: number | null;
  episode: number | null;
  rating: number | null;
  feeling: Feeling | null;
  review: string | null;
  spoiler: boolean;
  listId: string | null;
  listName: string | null;
  /** الإضافاتُ المتتاليةُ إلى قائمةٍ واحدةٍ في يومٍ واحد حدثٌ واحد: «أضفت 3 أعمال إلى …» */
  works: FeedWork[];
};

export function localDay(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function shiftDayKey(key: string, by: number): string {
  const [y, m, d] = key.split("-").map(Number);
  const x = new Date(y, (m ?? 1) - 1, (d ?? 1) + by);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
}

/** الأحدثُ أوّلاً؛ إضافاتُ القائمة الواحدة المتجاورةُ في اليوم الواحد تُجمع */
export function buildFeed(rows: FeedWire[]): FeedEvent[] {
  const out: FeedEvent[] = [];
  for (const r of rows) {
    const day = localDay(r.at);
    const work: FeedWork = { mediaType: r.media_type, tmdbId: r.tmdb_id, title: r.title, poster: r.poster };
    const last = out[out.length - 1];
    if (r.kind === "list" && last && last.kind === "list" && last.day === day && last.listId === r.list_id) {
      if (!last.works.some((w) => w.mediaType === work.mediaType && w.tmdbId === work.tmdbId)) last.works.push(work);
      continue;
    }
    out.push({
      key: `${r.kind}|${r.media_type}|${r.tmdb_id}|${r.season ?? ""}|${r.episode ?? ""}|${r.at}|${out.length}`,
      day,
      at: r.at,
      kind: r.kind,
      mediaType: r.media_type,
      tmdbId: r.tmdb_id,
      title: r.title,
      poster: r.poster,
      season: r.season,
      episode: r.episode,
      rating: r.rating,
      feeling: r.feeling,
      review: r.review,
      spoiler: r.spoiler,
      listId: r.list_id,
      listName: r.list_name,
      works: [work],
    });
  }
  return out;
}

export function groupFeedDays(events: FeedEvent[]): { key: string; events: FeedEvent[] }[] {
  const out: { key: string; events: FeedEvent[] }[] = [];
  for (const e of events) {
    const g = out[out.length - 1];
    if (g && g.key === e.day) g.events.push(e);
    else out.push({ key: e.day, events: [e] });
  }
  return out;
}

const fmt = (locale: Locale, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale === "ar" ? "ar-u-nu-latn" : "en", o);

/** رأسُ اليوم: «اليوم · الجمعة 11 ديسمبر» — وما قبل أمس: اسمُ اليوم ثمّ تاريخُه */
export function dayHead(key: string, today: string, locale: Locale): { label: string; sub: string } {
  const [y, m, d] = key.split("-").map(Number);
  const date = new Date(y, (m ?? 1) - 1, d ?? 1);
  const en = locale === "en";
  const wd = fmt(locale, { weekday: "long" }).format(date);
  const dm = fmt(locale, { day: "numeric", month: "long", ...(y !== Number(today.slice(0, 4)) ? { year: "numeric" } : {}) }).format(date);
  if (key === today) return { label: en ? "Today" : "اليوم", sub: `${wd} ${dm}` };
  if (key === shiftDayKey(today, -1)) return { label: en ? "Yesterday" : "أمس", sub: `${wd} ${dm}` };
  return { label: wd, sub: dm };
}

/** سطرُ الوقت تحت الحدث — شكلٌ واحد: «اليوم 3:10 م» · «أمس 9:40 م» · «الاثنين 10:15 م» */
/* 🆕 T975 (أحمد ١٢ ديسمبر بلقطة: «التاريخ مكتوب مرتين احذف الي مع العمل») — رأسُ اليوم فوق البطاقات يقول اليومَ («اليوم · السبت ١٢ ديسمبر»)،
   فالبطاقةُ تكتب الساعةَ وحدَها؛ و`today` باقٍ في التوقيع كي لا يتبدّل نداؤه */
export function timeLine(e: FeedEvent, _today: string, locale: Locale): string {
  return fmt(locale, { hour: "numeric", minute: "2-digit" }).format(new Date(e.at));
}

/** «الحلقة 5» / «S2 · E3» لمراجعة الحلقة */
export function episodeTag(e: FeedEvent, locale: Locale): string | null {
  if (e.season == null || e.episode == null) return null;
  return locale === "en" ? `S${e.season} · E${e.episode}` : `الموسم ${e.season} · الحلقة ${e.episode}`;
}

/** «أضفت 3 أعمال إلى» — العددُ بمعدوده بلا تنوين (أحمد ٢٨ نوفمبر)؛ والعملُ الواحدُ يُكتب باسمه لا بعدده */
export function worksWord(n: number, locale: Locale): string {
  if (locale === "en") return n === 1 ? "1 title" : `${n} titles`;
  if (n === 1) return "عمل واحد";
  if (n === 2) return "عملين";
  const r = n % 100;
  return `${n} ${r >= 3 && r <= 10 ? "أعمال" : "عمل"}`;
}
