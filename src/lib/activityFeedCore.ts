import { createClient } from "@/lib/supabase/server";
import { getUserId, getFollows } from "@/lib/data";
import { localizeFollows } from "@/lib/localize";
import { posterUrl } from "@/core/media";
import { reviewExcerpt } from "@/core/profileReviews";
import { ALL_FEELINGS, type Feeling } from "@/core/ratingExtras";
import type { Locale } from "@/core/i18n";
import type { FeedCounts, FeedKind, FeedPayload, FeedWire } from "@/core/activityFeed";

/**
 * ====== نواةُ «النشاط» سجلّاً زمنيّاً (🆕 T937) ======
 *
 * ثلاثةُ مصادر: `ratings` (تقييمٌ أو مراجعةٌ لعمل — صفٌّ واحدٌ يحملهما، ونوعُه «مراجعة» إن كان فيه نصّ، كما في `myActivity`)،
 * و`episode_ratings` ذاتُ النصّ أو الصور (مراجعةُ الحلقة — T790)، و`user_list_items` في قوائمك.
 * **صفحاتٌ بمؤشّر الزمن** كـ«يوميات»: كلُّ مصدرٍ يُسأل بالسقف قبل المؤشّر، وتُدمج، ويؤخذ أحدثُ `LIMIT`، ثمّ تُكمَل اللحظةُ
 * الأخيرةُ من كلِّ مصدر (إضافةُ عشرين عملاً إلى قائمةٍ دفعةً لحظةٌ واحدة)، والتاليةُ تبدأ بعدها.
 * **و`kind` يُصفّي في الخادم** — زرُّ «قوائم» لا يمشي على مئات التقييمات ليجد إضافةً واحدة.
 * **والأعدادُ للأزرار** في الصفحة الأولى من الجداول كلِّها (`count: exact, head`) لا ممّا حُمّل.
 */
const LIMIT = 60;
const asFeeling = (v: unknown): Feeling | null => (typeof v === "string" && (ALL_FEELINGS as readonly string[]).includes(v) ? (v as Feeling) : null);

type RateRow = { tmdb_id: number; media_type: string; rating: number | null; feeling?: string | null; review: string | null; has_spoiler: boolean | null; title: string | null; poster_path: string | null; updated_at: string };
type EpRow = { show_tmdb_id: number; season_number: number; episode_number: number; rating: number | null; feeling?: string | null; review: string | null; has_spoiler: boolean | null; images: unknown[] | null; updated_at: string };
type ItemRow = { list_id: string; tmdb_id: number; media_type: string; title: string | null; poster_path: string | null; added_at: string };

export function parseKind(v: string | null): FeedKind | null {
  return v === "rate" || v === "review" || v === "list" ? v : null;
}

export async function getActivityFeed(locale: Locale, kind: FeedKind | null, rawCursor: string | null): Promise<FeedPayload> {
  const supabase = await createClient();
  const uid = await getUserId();
  if (!uid) return { items: [], next: null };
  /* النصُّ كما جاء (الميكروثانية) — وتالفُه نهايةُ السجلّ لا الصفحةُ الأولى من جديد */
  const m = rawCursor ? /^lt:(.+)$/.exec(rawCursor) : null;
  if (rawCursor && (!m || Number.isNaN(Date.parse(m[1])))) return { items: [], next: null };
  const before = m ? m[1] : null;

  const lists = await supabase.from("user_lists").select("id, name").eq("user_id", uid);
  const listName = new Map(((lists.data ?? []) as { id: string; name: string }[]).map((l) => [l.id, l.name]));
  const listIds = [...listName.keys()];

  const wantRates = kind !== "list";
  const wantEps = kind === null || kind === "review";
  const wantItems = (kind === null || kind === "list") && listIds.length > 0;

  /* الشعورُ عمودُ الهجرة ٣٢٣ — غيابُه لا يُفرغ السجلّ */
  const rateCols = "tmdb_id, media_type, rating, feeling, review, has_spoiler, title, poster_path, updated_at";
  const epCols = "show_tmdb_id, season_number, episode_number, rating, feeling, review, has_spoiler, images, updated_at";
  const bare = (c: string) => c.replace(" feeling,", "");

  const askRates = (cols: string, at?: { eq?: string; lt?: string | null }) => {
    let q = supabase.from("ratings").select(cols).eq("user_id", uid);
    if (kind === "rate") q = q.not("rating", "is", null);
    if (kind === "review") q = q.not("review", "is", null);
    if (at?.eq) q = q.eq("updated_at", at.eq);
    else if (at?.lt) q = q.lt("updated_at", at.lt);
    return q.order("updated_at", { ascending: false }).limit(at?.eq ? 1000 : LIMIT);
  };
  const askEps = (cols: string, at?: { eq?: string; lt?: string | null }) => {
    /* النجمةُ المجرّدةُ للحلقة لا تدخل (أكثرُ من المراجعات بكثير) — النصُّ أو الصورُ وحدَهما */
    /* `images` عمودُ jsonb غيرُ فارغٍ افتراضيُّه `[]` (الهجرة ٣٠٢) — فـ«ليس null» يُدخل كلَّ نجمة؛ المقارنةُ بـ`[]` هي الشرط */
    let q = supabase.from("episode_ratings").select(cols).eq("user_id", uid).or("review.not.is.null,images.neq.[]");
    if (at?.eq) q = q.eq("updated_at", at.eq);
    else if (at?.lt) q = q.lt("updated_at", at.lt);
    return q.order("updated_at", { ascending: false }).limit(at?.eq ? 1000 : LIMIT);
  };
  const askItems = (at?: { eq?: string; lt?: string | null }) => {
    let q = supabase.from("user_list_items").select("list_id, tmdb_id, media_type, title, poster_path, added_at").in("list_id", listIds);
    if (at?.eq) q = q.eq("added_at", at.eq);
    else if (at?.lt) q = q.lt("added_at", at.lt);
    return q.order("added_at", { ascending: false }).limit(at?.eq ? 1000 : LIMIT);
  };
  const tryCols = async <T,>(ask: (c: string) => PromiseLike<{ data: unknown; error: unknown }>, cols: string): Promise<T[]> => {
    const a = await ask(cols);
    if (!a.error) return (a.data ?? []) as T[];
    const b = await ask(bare(cols));
    return ((b.error ? [] : b.data) ?? []) as T[];
  };
  const fetchAll = (at?: { eq?: string; lt?: string | null }) =>
    Promise.all([
      wantRates ? tryCols<RateRow>((c) => askRates(c, at), rateCols) : Promise.resolve([] as RateRow[]),
      wantEps ? tryCols<EpRow>((c) => askEps(c, at), epCols) : Promise.resolve([] as EpRow[]),
      wantItems ? askItems(at).then((r) => (r.data ?? []) as ItemRow[]) : Promise.resolve([] as ItemRow[]),
    ]);

  const toWire = ([rates, eps, items]: [RateRow[], EpRow[], ItemRow[]]): FeedWire[] => {
    const out: FeedWire[] = [];
    for (const r of rates) {
      const text = reviewExcerpt(r.review);
      if (!text && r.rating == null) continue;
      if (kind === "review" && !text) continue;
      /* تحت زرِّ «تقييمات» الصفُّ تقييمٌ ولو كان معه نصّ — لونُه وعلامتُه لونُ الزرّ المختار (مراجعةُ T937) */
      const asRate = kind === "rate" || !text;
      if (asRate && r.rating == null) continue;
      out.push({
        at: r.updated_at,
        kind: asRate ? "rate" : "review",
        media_type: r.media_type === "tv" ? "tv" : "movie",
        tmdb_id: r.tmdb_id,
        title: r.title ?? "",
        poster: r.poster_path,
        season: null,
        episode: null,
        rating: r.rating,
        feeling: asFeeling(r.feeling),
        review: asRate ? null : text,
        spoiler: !asRate && !!r.has_spoiler,
        list_id: null,
        list_name: null,
      });
    }
    for (const r of eps) {
      const text = reviewExcerpt(r.review);
      const pics = Array.isArray(r.images) ? r.images.length : 0;
      if (!text && !pics) continue;
      out.push({
        at: r.updated_at,
        kind: "review",
        media_type: "tv",
        tmdb_id: r.show_tmdb_id,
        title: "",
        poster: null,
        season: r.season_number,
        episode: r.episode_number,
        rating: r.rating,
        feeling: asFeeling(r.feeling),
        review: text,
        spoiler: !!r.has_spoiler,
        list_id: null,
        list_name: null,
      });
    }
    for (const r of items) {
      out.push({
        at: r.added_at,
        kind: "list",
        media_type: r.media_type === "tv" ? "tv" : "movie",
        tmdb_id: r.tmdb_id,
        title: r.title ?? "",
        poster: r.poster_path,
        season: null,
        episode: null,
        rating: null,
        feeling: null,
        review: null,
        spoiler: false,
        list_id: r.list_id,
        list_name: listName.get(r.list_id) ?? null,
      });
    }
    return out;
  };

  const first = await fetchAll({ lt: before });
  /* **حدُّ الصفحة من الصفوف الخام لا ممّا بقي بعد الترشيح** (مراجعةُ T937): كلُّ مصدرٍ امتلأ يقول «ما بعد آخر صفٍّ لي لم يُقرأ»،
     فالحدُّ أحدثُ تلك اللحظات — ما قبله قد يكون ناقصاً في مصدرٍ ممتلئ. ما بعده يبقى، ولحظتُه تُكمَل من الجداول، والتاليةُ قبلها */
  const [fr, fe, fi] = first;
  const ends = [
    fr.length === LIMIT ? fr[fr.length - 1].updated_at : null,
    fe.length === LIMIT ? fe[fe.length - 1].updated_at : null,
    fi.length === LIMIT ? fi[fi.length - 1].added_at : null,
  ].filter((x): x is string => !!x);
  let rows = toWire(first);
  let next: string | null = null;
  if (ends.length) {
    const floor = ends.reduce((a, b) => (Date.parse(a) >= Date.parse(b) ? a : b));
    const fl = Date.parse(floor);
    rows = [...rows.filter((r) => Date.parse(r.at) > fl), ...toWire(await fetchAll({ eq: floor }))];
    next = `lt:${floor}`;
  }
  rows.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));

  /* الاسمُ والملصقُ: صفُّ التقييم والقائمة يحملانهما، ومراجعةُ الحلقة تأخذهما من المتابعة (مترجمةً لأعمال الصفحة وحدَها) */
  const keys = new Set(rows.map((r) => `${r.media_type}-${r.tmdb_id}`));
  const follows = await localizeFollows((await getFollows()).filter((f) => keys.has(`${f.media_type}-${f.tmdb_id}`)), locale);
  const meta = new Map(follows.map((f) => [`${f.media_type}-${f.tmdb_id}`, { title: f.title, poster: f.poster_path }]));
  for (const r of rows) {
    const k = `${r.media_type}-${r.tmdb_id}`;
    if (!meta.has(k) && r.title) meta.set(k, { title: r.title, poster: r.poster });
  }
  /* مراجعةُ حلقةٍ لمسلسلٍ لا تتابعه: اسمُه من صفِّ تقييمك له إن وُجد، وإلّا بقي بمعرّفه (لا نداءَ TMDB لصفّ — D-164) */
  const missing = [...new Set(rows.filter((r) => r.media_type === "tv" && !meta.has(`tv-${r.tmdb_id}`)).map((r) => r.tmdb_id))];
  if (missing.length) {
    const { data } = await supabase.from("ratings").select("tmdb_id, title, poster_path").eq("user_id", uid).eq("media_type", "tv").in("tmdb_id", missing);
    for (const r of (data ?? []) as { tmdb_id: number; title: string | null; poster_path: string | null }[])
      if (r.title) meta.set(`tv-${r.tmdb_id}`, { title: r.title, poster: r.poster_path });
  }
  const items = rows.map((r) => {
    const info = meta.get(`${r.media_type}-${r.tmdb_id}`);
    /* اسمُ المتابعة مترجمٌ بلغة القارئ فيُقدَّم على المخزَّن وقتَ الكتابة */
    return { ...r, title: info?.title || r.title || `#${r.tmdb_id}`, poster: posterUrl(info?.poster ?? r.poster ?? null, "w185") };
  });

  let counts: FeedCounts | undefined;
  if (!before) {
    const head = { count: "exact" as const, head: true };
    const [rate, revT, revE, list] = await Promise.all([
      supabase.from("ratings").select("tmdb_id", head).eq("user_id", uid).not("rating", "is", null),
      supabase.from("ratings").select("tmdb_id", head).eq("user_id", uid).not("review", "is", null).neq("review", ""),
      supabase.from("episode_ratings").select("show_tmdb_id", head).eq("user_id", uid).or("review.not.is.null,images.neq.[]"),
      listIds.length ? supabase.from("user_list_items").select("tmdb_id", head).in("list_id", listIds) : Promise.resolve({ count: 0 }),
    ]);
    counts = { rate: rate.count ?? 0, review: (revT.count ?? 0) + (revE.count ?? 0), list: list.count ?? 0 };
  }
  return { items, next, ...(counts ? { counts } : {}) };
}
