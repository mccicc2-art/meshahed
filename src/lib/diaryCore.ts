import { createClient } from "@/lib/supabase/server";
import { getUserId, getFollows } from "@/lib/data";
import { localizeFollows } from "@/lib/localize";
import { posterUrl } from "@/core/media";
import { ALL_FEELINGS, type Feeling } from "@/core/ratingExtras";
import type { Locale } from "@/core/i18n";
import type { DiaryPayload, DiaryWire } from "@/core/diary";

/**
 * ====== نواةُ «يوميات» (🆕 T936) — صفحاتٌ من سجلّ المشاهدة بما يخصّ كلَّ مشاهدةٍ من رأي العضو ======
 *
 * **لماذا لا تكفي `/me/activity`**: تلك سقفُها ٢٠٠ صفٍّ لكلِّ جدولٍ بلا صفحات — من شاهد ٢٠٠ حلقةٍ في شهرٍ لا يرى ما قبله،
 * ولا تحمل صفوفُ المشاهدة رأيَ صاحبها (الشعور · القلب · المراجعة · الإعادة) وهو ما رسمه التصميمُ المعتمد بجانب التقييم.
 *
 * **والصفحةُ بمؤشّر الزمن**: الجدولان يُسألان بالسقف نفسِه قبل المؤشّر، ويُدمجان، ويؤخذ أحدثُ `limit`، **ثمّ تُكمَل اللحظةُ
 * الأخيرةُ كلُّها** (دفعةُ التأشير تتشارك لحظةً واحدة)، والتاليةُ تبدأ بعدها بـ`lt`. (`le:` مقروءٌ لمؤشّرٍ قديمٍ في جهاز.)
 */
const LIMIT = 150;

/* 🆕 T975 — `gt:` لترتيب «الأقدم أوّلاً» (`order=asc`): الصفحةُ التالية بعد اللحظة لا قبلها */
type Cursor = { op: "lt" | "lte" | "gt"; at: string } | null;
function parseCursor(raw: string | null): Cursor {
  if (!raw) return null;
  const m = /^(lt|le|gt):(.+)$/.exec(raw);
  if (!m || Number.isNaN(Date.parse(m[2]))) return null;
  /* النصُّ كما جاء: `watched_at` بالميكروثانية، وتحويلُه إلى `Date` يقصّه إلى المللي فتضيع صفوفُ الحدّ */
  return { op: m[1] === "le" ? "lte" : m[1] === "gt" ? "gt" : "lt", at: m[2] };
}

/** 🆕 T975 — ما يطلبه فلترُ «يوميات» من الخادم: سنةٌ واحدة (بتوقيت غرينتش — والجهازُ يصفّي حدَّيها بساعته) وجهةُ الترتيب */
export type DiaryQuery = { year: number | null; asc: boolean };

const asFeeling = (v: unknown): Feeling | null => (typeof v === "string" && (ALL_FEELINGS as readonly string[]).includes(v) ? (v as Feeling) : null);

/** PostgREST يقصّ كلَّ ردٍّ عند ألف صفّ مهما كان `limit` — فالجداولُ التي قد تتجاوزه تُقرأ صفحاتٍ */
async function pageAll<T>(ask: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>, max = 10_000): Promise<{ rows: T[]; error: boolean }> {
  const rows: T[] = [];
  for (let from = 0; from < max; from += 1000) {
    const r = await ask(from, from + 999);
    if (r.error) return { rows, error: true };
    const got = (r.data ?? []) as T[];
    rows.push(...got);
    if (got.length < 1000) break;
  }
  return { rows, error: false };
}

export async function getDiaryPage(locale: Locale, rawCursor: string | null, opt: DiaryQuery = { year: null, asc: false }): Promise<DiaryPayload> {
  const supabase = await createClient();
  const uid = await getUserId();
  if (!uid) return { items: [], next: null };
  const cur = parseCursor(rawCursor);
  /* مؤشّرٌ تالفٌ لا يُعيد الصفحةَ الأولى (فتتكرّر صفوفُها في الجهاز) — بل نهايةُ السجلّ */
  if (rawCursor && !cur) return { items: [], next: null };

  const page = <T,>(table: "watched_episodes" | "watched_movies", cols: string) => {
    let q = supabase.from(table).select(cols).eq("user_id", uid);
    if (cur) q = cur.op === "lt" ? q.lt("watched_at", cur.at) : cur.op === "gt" ? q.gt("watched_at", cur.at) : q.lte("watched_at", cur.at);
    /* يومُ غرينتش قد يخالف يومَ القارئ بساعاتٍ عند رأس السنة: الحدّان أوسعُ بيومٍ، والجهازُ يُسقط ما خارج سنته (`keepWire`) */
    if (opt.year != null) q = q.gte("watched_at", `${opt.year - 1}-12-31T00:00:00Z`).lt("watched_at", `${opt.year + 1}-01-02T00:00:00Z`);
    return q.order("watched_at", { ascending: opt.asc }).limit(LIMIT) as unknown as Promise<{ data: T[] | null; error: unknown }>;
  };
  type Ep = { show_tmdb_id: number; season_number: number | null; episode_number: number | null; watched_at: string; runtime: number | null };
  type Mv = { movie_tmdb_id: number; watched_at: string; runtime: number | null };
  const [eps, mvs] = await Promise.all([
    page<Ep>("watched_episodes", "show_tmdb_id, season_number, episode_number, watched_at, runtime"),
    page<Mv>("watched_movies", "movie_tmdb_id, watched_at, runtime"),
  ]);
  /* A-112 (المدقّق ١٢ ديسمبر) — قراءةٌ فشلت ليست «سجلّاً فارغاً»: إعادةُ `{items: [], next: null}` تُظهر صفحةً فارغةً
     وتُنهي التمرير كأنّ السجلّ انتهى. الرميُ يصل إلى `handle` فيردّ خطأً، ويُظهر التطبيقُ زرَّ «أعد المحاولة» القائم */
  if (eps.error || mvs.error) throw new Error("diary: watch history read failed");
  const epRows = eps.data ?? [];
  const mvRows = mvs.data ?? [];

  type Raw = { at: string; kind: "tv" | "movie"; id: number; s: number | null; e: number | null; runtime: number | null };
  const merged: Raw[] = [
    ...epRows.map((r) => ({ at: r.watched_at, kind: "tv" as const, id: r.show_tmdb_id, s: r.season_number, e: r.episode_number, runtime: r.runtime })),
    ...mvRows.map((r) => ({ at: r.watched_at, kind: "movie" as const, id: r.movie_tmdb_id, s: null, e: null, runtime: r.runtime })),
  ].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0) * (opt.asc ? -1 : 1));

  const more = epRows.length === LIMIT || mvRows.length === LIMIT || merged.length > LIMIT;
  let rows = merged.slice(0, LIMIT);
  let next: string | null = null;
  if (more && rows.length) {
    /* **اللحظةُ الأخيرةُ كاملةً في هذه الصفحة**: «علّم الموسمَ كلَّه» والاستيرادُ يكتبان مئاتِ الصفوف بلحظةٍ واحدة، وقطعُها
       في الوسط يُضيع باقيها. فما قبلها يبقى، وصفوفُها كلُّها من الجدولين تُقرأ (صفحاتٍ)، والتاليةُ تبدأ بعدها (`lt`) */
    const lastAt = rows[rows.length - 1].at;
    const before = rows.filter((r) => r.at !== lastAt);
    const [ae, am] = await Promise.all([
      pageAll<Ep>((a, b) => supabase.from("watched_episodes").select("show_tmdb_id, season_number, episode_number, watched_at, runtime").eq("user_id", uid).eq("watched_at", lastAt).order("show_tmdb_id").range(a, b)),
      pageAll<Mv>((a, b) => supabase.from("watched_movies").select("movie_tmdb_id, watched_at, runtime").eq("user_id", uid).eq("watched_at", lastAt).order("movie_tmdb_id").range(a, b)),
    ]);
    /* A-112 — وإكمالُ اللحظة الأخيرة إن فشل لا يُقطع في الوسط: المؤشّرُ التالي يبدأ بعدها فتضيع صفوفُها الباقية */
    if (ae.error || am.error) throw new Error("diary: watch history read failed");
    rows = [
      ...before,
      ...ae.rows.map((r) => ({ at: r.watched_at, kind: "tv" as const, id: r.show_tmdb_id, s: r.season_number, e: r.episode_number, runtime: r.runtime })),
      ...am.rows.map((r) => ({ at: r.watched_at, kind: "movie" as const, id: r.movie_tmdb_id, s: null, e: null, runtime: r.runtime })),
    ];
    next = `${opt.asc ? "gt" : "lt"}:${lastAt}`;
  }
  if (!rows.length) return { items: [], next: null };

  const showIds = [...new Set(rows.filter((r) => r.kind === "tv").map((r) => r.id))];
  const movieIds = [...new Set(rows.filter((r) => r.kind === "movie").map((r) => r.id))];

  /* الشعورُ عمودٌ من الهجرة ٣٢٣ — إن غاب تُعاد المحاولةُ بلا عمود كي لا يفرغ السجلّ (نهجُ `watchRows` في `myActivity`) */
  const withFallback = async <T,>(ask: (cols: string) => PromiseLike<{ data: unknown; error: unknown }>, cols: string, bare: string): Promise<T[]> => {
    const first = await ask(cols);
    if (!first.error) return (first.data ?? []) as T[];
    const second = await ask(bare);
    return ((second.error ? [] : second.data) ?? []) as T[];
  };
  type EpR = { show_tmdb_id: number; season_number: number; episode_number: number; rating: number | null; feeling?: string | null; review: string | null; images: unknown[] | null };
  type TitleR = { tmdb_id: number; media_type: string; rating: number | null; feeling?: string | null; review: string | null; title: string | null; poster_path: string | null };
  const seasons = [...new Set(rows.filter((r) => r.kind === "tv" && r.s != null).map((r) => r.s as number))];
  const epCols = "show_tmdb_id, season_number, episode_number, rating, feeling, review, images";
  const epBare = "show_tmdb_id, season_number, episode_number, rating, review, images";
  const askEp = (cols: string) =>
    pageAll<EpR>((a, b) => supabase.from("episode_ratings").select(cols).eq("user_id", uid).in("show_tmdb_id", showIds).in("season_number", seasons.length ? seasons : [0]).order("show_tmdb_id").range(a, b));
  const ids = [...showIds, ...movieIds];
  const [epRates, titleRates, favIds, rawFollows, movieProgress, animeRows] = await Promise.all([
    showIds.length
      ? askEp(epCols).then(async (r) => (r.error ? (await askEp(epBare)).rows : r.rows))
      : Promise.resolve([] as EpR[]),
    movieIds.length
      ? withFallback<TitleR>(
          (c) => supabase.from("ratings").select(c).eq("user_id", uid).eq("media_type", "movie").in("tmdb_id", movieIds),
          "tmdb_id, media_type, rating, feeling, review, title, poster_path",
          "tmdb_id, media_type, rating, review, title, poster_path",
        )
      : Promise.resolve([] as TitleR[]),
    (async () => {
      const { data: fav } = await supabase.from("user_lists").select("id").eq("user_id", uid).eq("kind", "favorites").maybeSingle();
      if (!fav) return new Set<string>();
      const { data } = await supabase.from("user_list_items").select("tmdb_id, media_type").eq("list_id", (fav as { id: string }).id).in("tmdb_id", ids);
      return new Set(((data ?? []) as { tmdb_id: number; media_type: string }[]).map((r) => `${r.media_type}-${r.tmdb_id}`));
    })(),
    getFollows(),
    movieIds.length
      ? supabase.from("movie_progress").select("movie_tmdb_id, title, poster_path").eq("user_id", uid).in("movie_tmdb_id", movieIds).then((r) => (r.data ?? []) as { movie_tmdb_id: number; title: string | null; poster_path: string | null }[])
      : Promise.resolve([] as { movie_tmdb_id: number; title: string | null; poster_path: string | null }[]),
    /* علَمُ الأنمي لأعمال الصفحة وحدَها (عمودُ الهجرة ٦١ — غيابُه خريطةٌ فارغة) */
    supabase.from("follows").select("tmdb_id, media_type, is_anime").eq("user_id", uid).in("tmdb_id", ids).then((r) => (r.error ? [] : ((r.data ?? []) as { tmdb_id: number; media_type: string; is_anime: boolean | null }[]))),
  ]);
  const anime = new Set(animeRows.filter((r) => r.is_anime).map((r) => `${r.media_type}-${r.tmdb_id}`));

  /* الترجمةُ لأعمال الصفحة وحدَها لا للمكتبة كلِّها في كلِّ صفحة */
  const pageKeys = new Set(rows.map((r) => `${r.kind}-${r.id}`));
  const follows = await localizeFollows(rawFollows.filter((f) => pageKeys.has(`${f.media_type}-${f.tmdb_id}`)), locale);
  const meta = new Map<string, { title: string; poster: string | null; since: string | null }>();
  for (const f of follows) {
    meta.set(`${f.media_type}-${f.tmdb_id}`, {
      title: f.title,
      poster: f.poster_path,
      since: (f.rewatch_count ?? 0) > 0 ? (f.rewatch_started_at ?? null) : null,
    });
  }
  for (const m of movieProgress) {
    const k = `movie-${m.movie_tmdb_id}`;
    if (!meta.has(k) && m.title) meta.set(k, { title: m.title, poster: m.poster_path, since: null });
  }
  const movieRate = new Map<number, TitleR>();
  for (const r of titleRates) {
    movieRate.set(r.tmdb_id, r);
    const k = `movie-${r.tmdb_id}`;
    if (!meta.has(k) && r.title) meta.set(k, { title: r.title, poster: r.poster_path, since: null });
  }
  const epRate = new Map<string, EpR>();
  for (const r of epRates) epRate.set(`${r.show_tmdb_id}-${r.season_number}-${r.episode_number}`, r);

  const items: DiaryWire[] = rows.map((r) => {
    const k = `${r.kind}-${r.id}`;
    const info = meta.get(k);
    const rate = r.kind === "tv" ? (r.s != null && r.e != null ? epRate.get(`${r.id}-${r.s}-${r.e}`) : undefined) : movieRate.get(r.id);
    const imgs = rate && "images" in rate ? rate.images : null;
    const pics = Array.isArray(imgs) ? imgs.length : 0;
    return {
      at: r.at,
      media_type: r.kind,
      tmdb_id: r.id,
      title: info?.title ?? `#${r.id}`,
      poster: posterUrl(info?.poster ?? null, "w185"),
      season: r.s,
      episode: r.e,
      runtime: r.runtime,
      rating: rate?.rating ?? null,
      feeling: asFeeling(rate?.feeling),
      reviewed: !!rate?.review?.trim() || pics > 0,
      fav: favIds.has(k),
      rewatch: r.kind === "tv" && !!info?.since && Date.parse(r.at) >= Date.parse(info.since),
      anime: anime.has(k),
    };
  });
  return { items, next };
}

/**
 * 🆕 T975 (المراجع) — **السنواتُ التي فيها مشاهدةٌ فعلاً** لدوائر «السنة» في فلتر «يوميات» — لا كلُّ سنةٍ بين أقدم مشاهدةٍ واليوم
 * (عملٌ واحدٌ مستورَدٌ من ٢٠٠٨ كان سيرسم تسع عشرة دائرةً فارغة). **قفزٌ على الفهرس** `(user_id, watched_at)`: أحدثُ مشاهدةٍ، ثمّ
 * أحدثُ ما قبل أوّل يناير من سنتها، وهكذا — صفٌّ واحدٌ من كلِّ جدولٍ لكلِّ سنةٍ فيها مشاهدة. تُطلب حين تُفتح الورقة وحدَها،
 * بسقف ثلاثين سنة. السنةُ بتوقيت غرينتش، والجهازُ يضمّ سنتَه الحاليّة.
 */
export async function getDiaryYears(): Promise<number[]> {
  const supabase = await createClient();
  const uid = await getUserId();
  if (!uid) return [];
  const newestBefore = async (bound: string | null): Promise<string | null> => {
    const one = (t: "watched_episodes" | "watched_movies") => {
      let q = supabase.from(t).select("watched_at").eq("user_id", uid);
      if (bound) q = q.lt("watched_at", bound);
      return q.order("watched_at", { ascending: false }).limit(1).then((r) => ((r.data ?? []) as { watched_at: string }[])[0]?.watched_at ?? null);
    };
    const [a, b] = await Promise.all([one("watched_episodes"), one("watched_movies")]);
    return a && b ? (a > b ? a : b) : (a ?? b);
  };
  const out: number[] = [];
  let bound: string | null = null;
  for (let i = 0; i < 30; i++) {
    const at = await newestBefore(bound);
    if (!at) break;
    const y = new Date(at).getUTCFullYear();
    out.push(y);
    bound = `${y}-01-01T00:00:00Z`;
  }
  return out;
}
