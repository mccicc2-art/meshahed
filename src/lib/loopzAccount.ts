import "server-only";
import { getFollows, getLoopzNews, getNewsCopy, getNewsLikes, getNewsReplyCounts, getPostViewCounts, getUser } from "@/lib/data";
import { getLibState } from "@/lib/libState";
import { newsViewKey } from "@/core/postKeys";
import { newsLine, newsSource } from "@/core/newsLine";
import { daysUntil, newsType } from "@/core/newsCopy";
import { newsRowOf } from "@/lib/communityPayload";
import type { Dict, Locale } from "@/core/i18n";
import type { CommunityLibState } from "@/core/contracts/community";
import type { LoopzAccountPayload, LoopzNewsRow, LoopzStory, LoopzUpcoming } from "@/core/contracts/loopzAccount";

/**
 * ====== 🆕 T690 — حسابُ لوبز: الأخبارُ وشريطُ «الأحدث» و«قادم في التقويم» (التصميم «د»، أحمد ١ ديسمبر «١د») ======
 * قراءاتٌ موجودة كلُّها (`loopz_news` · `news_copy_of` · إعجاباتُ الخبر · ردودُه · مشاهداتُه · مكتبتي) — لا جدولَ ولا هجرة.
 * والخبرُ بمشكِّل المجتمع نفسِه (`newsRowOf`)، فالبطاقةُ هنا وهناك تقرأ الحقولَ نفسَها.
 */
const STORY_WINDOW_MS = 3 * 86_400_000;
const MAX_STORIES = 10;
const MAX_UPCOMING = 10;
const WEEKDAYS_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEKDAYS_AR = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
const MONTHS_AR = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
const MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** سطرُ حالتك من العمل — ما تقوله البطاقةُ بالأصفر تحت العنوان */
function mineLine(lib: CommunityLibState, kind: "tv" | "movie", t: Dict): string | null {
  if (lib.watched) return t.loopzMineWatched;
  if (lib.dropped) return t.loopzMineDropped;
  if (kind === "tv" && lib.progress > 0) return t.loopzMineWatching;
  return lib.added ? t.loopzMineList : null;
}

export async function buildLoopzAccount(o: { locale: Locale; t: Dict }): Promise<LoopzAccountPayload> {
  const [user, items] = await Promise.all([getUser(), getLoopzNews(80)]);
  const keys = items.map((n) => n.key);
  const [follows, libState, newsCopy, postLikes, newsReplies, viewCounts] = await Promise.all([
    user ? getFollows().catch(() => []) : Promise.resolve([]),
    user ? getLibState().catch(() => undefined) : Promise.resolve(undefined),
    getNewsCopy(keys).catch(() => new Map() as Awaited<ReturnType<typeof getNewsCopy>>),
    keys.length ? getNewsLikes(keys).catch(() => ({ counts: {} as Record<string, number>, mine: new Set<string>() })) : Promise.resolve({ counts: {} as Record<string, number>, mine: new Set<string>() }),
    keys.length ? getNewsReplyCounts(keys).catch(() => new Map<string, number>()) : Promise.resolve(new Map<string, number>()),
    keys.length ? getPostViewCounts(keys.map(newsViewKey)).catch(() => new Map<string, number>()) : Promise.resolve(new Map<string, number>()),
  ]);
  const followed = new Set(follows.map((f) => `${f.media_type}-${f.tmdb_id}`));
  const core = { newsCopy, postLikes, newsReplies, viewCounts, libState, followed };

  const news: LoopzNewsRow[] = items.map((n) => {
    const row = newsRowOf(core, { ...n, more: [] }, o);
    const mine = followed.has(`${n.media_type}-${n.tmdb_id}`);
    /* مفتاحُ الصفّ مفتاحُ الخبر هنا لا يومُه: الصفحةُ تعرض الأخبارَ واحداً واحداً */
    return { ...row, key: `n-${n.key}`, mine, mine_line: mine ? mineLine(row.lib, n.media_type, o.t) : null };
  });

  const now = Date.now();
  const stories: LoopzStory[] = [];
  for (const n of items) {
    if (stories.length >= MAX_STORIES) break;
    if (now - (Date.parse(n.published_at) || 0) > STORY_WINDOW_MS) continue;
    const ed = newsCopy.get(n.key);
    const text = ed ? (o.locale === "en" ? (ed.copy.en ?? null) : ed.copy.ar) : null;
    const h = text?.h ?? newsLine(n, o.t, o.locale) ?? n.title;
    const lib = libState?.of(n.tmdb_id, n.media_type);
    stories.push({
      key: n.key,
      tmdb_id: n.tmdb_id,
      media_type: n.media_type,
      title: n.title,
      poster_path: n.poster_path,
      backdrop_path: ed?.backdrop_path ?? null,
      type: newsType(n.kind, n.data),
      h,
      k: text?.k ?? null,
      source: newsSource(n)?.name ?? null,
      published_at: n.published_at,
      ...(ed?.copy.big && ed.copy.slides?.length === 3 && o.locale !== "en" ? { slides: ed.copy.slides } : {}),
      lib: { added: followed.has(`${n.media_type}-${n.tmdb_id}`), watched: !!lib?.watched },
    });
  }

  /* «قادم في التقويم»: مواعيدُ لم تأتِ بعد — لأعمال قائمتك، وللزائر غير المسجَّل أقربُها عموماً. العملُ مرّةً واحدة بأقرب مواعيده */
  const seen = new Set<string>();
  const upcoming: LoopzUpcoming[] = [];
  const dated = items
    .map((n) => {
      const f = newsCopy.get(n.key)?.copy.facts;
      const raw = f?.date ?? (typeof n.data?.date === "string" ? n.data.date : typeof n.data?.to === "string" ? n.data.to : null);
      const date = typeof raw === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : null;
      return date ? { n, date, d: daysUntil(date) } : null;
    })
    .filter((x): x is { n: (typeof items)[number]; date: string; d: number | undefined } => !!x && x.d !== undefined && x.d >= 0)
    .sort((a, b) => a.date.localeCompare(b.date));
  for (const { n, date, d } of dated) {
    if (upcoming.length >= MAX_UPCOMING) break;
    const k = `${n.media_type}-${n.tmdb_id}`;
    if (seen.has(k) || (user && !followed.has(k))) continue;
    seen.add(k);
    const [y, m, dd] = date.split("-").map(Number);
    const wd = new Date(Date.UTC(y, m - 1, dd)).getUTCDay();
    upcoming.push({
      key: n.key,
      tmdb_id: n.tmdb_id,
      media_type: n.media_type,
      title: n.title,
      poster_path: n.poster_path,
      date,
      weekday: o.locale === "en" ? WEEKDAYS_EN[wd] : WEEKDAYS_AR[wd],
      day_label: o.locale === "en" ? `${MONTHS_EN[m - 1]} ${dd}` : `${dd} ${MONTHS_AR[m - 1]}`,
      days_until: d ?? 0,
    });
  }

  return { stories, upcoming, news, mine_count: news.filter((r) => r.mine).length };
}
