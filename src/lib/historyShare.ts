import "server-only";

import { createClient } from "@/lib/supabase/server";
import { getRatingsOf, getReviewReplyCounts, getUserId, type RatingRow } from "@/lib/data";
import { buildPeriodStats, type PeriodStats, type StatTitle, type StatsRange } from "@/lib/periodStats";
import { commentViewKey } from "@/core/postKeys";
import type { StoryTitlesPayload } from "@/core/contracts/report";
import { loopzArt } from "@/lib/curatedArt";
import { getPerson, searchPeople } from "@/lib/tmdb";
import type { Locale } from "@/core/i18n";

/**
 * ====== 🆕 بطاقةُ سجلّ المشاهدة — بياناتُها (أحمد ٢٥ و٢٦ نوفمبر: «١ب» الأسبوعُ الحاليّ من الأحد، «٢ب» الشهرُ من يومه الأوّل،
 * «٣أ» يُخفي العضوُ عملاً قبل المشاركة، «ن٥ ب») ======
 *
 * **المحرّكُ محرّكُ صفحة الإحصائيات** (`buildPeriodStats` بمدّتي «الأسبوع» و«الشهر»؛ الأسبوعُ هناك يبدأ بالأحد) — فلا تقول البطاقةُ
 * عن الأسبوع رقماً غيرَ الصفحة. وما أخفاه صاحبُها يسقط من الأعمال ومن الأرقام معاً، فيبقى المجموعُ صادقاً.
 */
export type HistoryPeriod = "week" | "month";
export const asHistoryPeriod = (v: string | null | undefined): HistoryPeriod => (v === "month" ? "month" : "week");

/** مفاتيحُ «أخفِ» من العنوان: `tv-1,movie-2` — ما لا يطابق الشكلَ يُهمل */
export function parseHide(v: string | null | undefined): Set<string> {
  return new Set(
    String(v ?? "")
      .split(",")
      .map((x) => x.trim())
      .filter((x) => /^(tv|movie)-[1-9]\d{0,9}$/.test(x))
      .slice(0, 50),
  );
}

export type HistoryTitles = { range: string; titles: StatTitle[] };

export async function historyTitles(period: HistoryPeriod, locale: Locale, tz: string): Promise<HistoryTitles> {
  const stats = await buildPeriodStats(period, 0, locale, tz);
  return { range: stats.range.label, titles: stats.empty ? [] : stats.allTitles };
}

/** تقييماتُ صاحب الجلسة لأعمالٍ بعينها — لا كلُّها */
export async function myRatingsFor(keys: { tmdbId: number; mediaType: "tv" | "movie" }[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (!keys.length) return out;
  try {
    const uid = await getUserId();
    if (!uid) return out;
    const db = await createClient();
    const { data } = await db
      .from("ratings")
      .select("tmdb_id, media_type, rating")
      .eq("user_id", uid)
      .in("tmdb_id", keys.map((k) => k.tmdbId));
    for (const r of (data ?? []) as { tmdb_id: number; media_type: string; rating: number | null }[]) {
      if (r.rating) out.set(`${r.media_type}-${r.tmdb_id}`, r.rating);
    }
  } catch {
    /* بلا تقييمات خيرٌ من بطاقةٍ لا تُرسم */
  }
  return out;
}

/** الاسمُ بقاعدة لوبز (إنجليزيٌّ إلّا العربيَّ الأصل) والملصقُ المطابق — وما سقط نداؤه يبقى كما في المكتبة */
export async function cardArt(t: StatTitle): Promise<{ title: string; poster: string | null }> {
  const a = await loopzArt({ tmdbId: t.tmdbId, mediaType: t.mediaType, title: null, posterPath: t.poster }).catch(() => null);
  return { title: a?.title || t.title, poster: a?.posterPath ?? t.poster };
}

/**
 * 🆕 **أعمالُ القصّة** (حصاد 2026 «ن٦ · ق٧» وقصّة «إحصائياتك»): الثلاثةُ الأوائل بالدقائق، و«أكثرُ ما أحببت» — أعلى أربعةٍ قيّمتَها
 * ممّا شاهدته في المدّة (التعادلُ بالدقائق). الاسمُ والملصقُ بقاعدة لوبز (`cardArt`) للسبعة وحدَها: نداءُ TMDB مخبّأ ولا يُدفع لغيرها.
 *
 * 🆕 T744 — **حصادُ الشهر** (`month` بإزاحة، أحمد ٣ ديسمبر: «حصاد الشهر كل بداية شهر ينعمل تبع الشهر اللي فات» ثمّ «من ضمن الصفحات
 * … افضل مراجعه بناء على التفاعل · تقييماته اكثر شي أعجبه و اقل شي»): مع الشهر يعود أيضاً
 *  - `rated` — **ما قيّمتَه في الشهر** (وقتُ التقييم في المدّة، لا وقتُ المشاهدة): أعلاه حتى ثلاثة و**أدناه** واحداً. أقلُّ من
 *    تقييمين أو كلُّها درجةٌ واحدة ⇒ لا «أدنى» (لا معنى لأقلّ ما أعجبك بين متساويَين).
 *  - `review` — **أكثرُ مراجعةٍ كتبتَها في الشهر تفاعلاً**: إعجاباتُها وردودُها (`feed_review_likes` و`review_reply_counts` —
 *    الدالّتان اللتان يرسم بهما الموجزُ عدّادَيه، فلا رقمَ هنا غيرُ رقم الموجز). صفرُ تفاعل ⇒ لا صفحة: «الأفضل» بلا أحدٍ قرأها لا يُروى.
 */
export async function storyTitles(
  period: "year" | "all" | "month",
  locale: Locale,
  tz: string,
  offset = 0,
  targetId?: string,
  /** T747 — أرقامٌ حُسبت سلفاً (مسارُ الحصاد يحسبها ليقرّر التوفّر) — لا تُحسب مرّتين */
  known?: PeriodStats,
): Promise<StoryTitlesPayload> {
  /* 🆕 T747 — عضوٌ آخر (`targetId`): أرقامُه بحارس ملفّه، وتقييماتُه من `user_ratings` (ما يراه زائرُ ملفّه) لا من جدولي.
     والمخفيُّ بالإشراف يسقط (`member_hidden_reviews`): `user_ratings` تعيده بلا علامة، والحصادُ لا يُبرز ما أُخفي */
  const theirs = targetId
    ? await Promise.all([getRatingsOf(targetId).catch(() => [] as RatingRow[]), hiddenReviewsOf(targetId)]).then(([rows, hidden]) =>
        /* لا نعرف المخفيّ ⇒ النصوصُ كلُّها تسقط (تبقى الدرجات): مراجعةٌ أبرزُ قد تكون مخفيّةً أسوأُ من صفحةٍ تغيب */
        hidden ? rows.filter((r) => !hidden.has(`${r.media_type}-${r.tmdb_id}`)) : rows.map((r) => ({ ...r, review: null })),
      )
    : null;
  /* 🆕 T767 — حصادُ الشهر بلا الحلقات المعلَّمة دفعةً واحدة: أعمالُ القصّة وأرقامُها من الحساب نفسِه (`h=1`) */
  const stats =
    known ??
    (await buildPeriodStats(period, period === "month" ? offset : 0, locale, tz, targetId ? { id: targetId } : undefined, { harvest: period === "month" }));
  const [extra, face, activity, reviews] =
    period === "month"
      ? await Promise.all([
          monthExtras(stats.range, targetId && theirs ? { id: targetId, rows: theirs } : undefined),
          monthFace(stats, locale),
          targetId ? Promise.resolve(null) : monthActivity(stats.range),
          monthReviewCount(stats.range, theirs ?? undefined),
        ])
      : [null, undefined, undefined, undefined];
  const more = period === "month" ? { face: face ?? null, activity: activity ?? null, reviews: reviews ?? null } : {};
  if (stats.empty) return { top: [], loved: [], ...(extra ?? {}), ...more };
  const all = stats.allTitles;
  const rated = theirs
    ? new Map(theirs.filter((r) => r.rating > 0).map((r) => [`${r.media_type}-${r.tmdb_id}`, r.rating]))
    : await myRatingsFor(all.map((x) => ({ tmdbId: x.tmdbId, mediaType: x.mediaType })));
  const top = all.slice(0, 3);
  const loved = all
    .filter((x) => rated.has(x.key))
    .sort((a, z) => (rated.get(z.key) ?? 0) - (rated.get(a.key) ?? 0) || z.minutes - a.minutes)
    .slice(0, 4);
  const shape = async (x: StatTitle) => {
    const art = await cardArt(x);
    return {
      key: x.key,
      kind: x.mediaType,
      id: x.tmdbId,
      title: art.title,
      poster_path: art.poster,
      minutes: x.minutes,
      episodes: x.episodes,
      rating: rated.get(x.key) ?? null,
    };
  };
  const [t, l] = await Promise.all([Promise.all(top.map(shape)), Promise.all(loved.map(shape))]);
  return { top: t, loved: l, ...(extra ?? {}), ...more };
}

/**
 * 🆕 T767 — **وجهُ الشهر** (أحمد ٥ ديسمبر «١أ»): الأوّلُ في `taste.artists` (بعدد الأعمال — T748) حين ظهر في عملين فأكثر، وأعمالُه
 * هو (ثلاثةٌ بالدقائق) بالاسم والملصق بقاعدة لوبز. واسمُه العربيُّ في الواجهة العربيّة من `also_known_as` (TMDB يكتب اسمَ الشخص
 * بالإنجليزيّة في كلِّ لغة) — وما لم يُعرف يبقى كما هو. النداءان مخبَّآن ساعةً كغيرهما.
 */
async function monthFace(stats: PeriodStats, locale: Locale): Promise<StoryTitlesPayload["face"]> {
  const a = stats.taste.artists[0];
  if (!a || (a.works ?? 0) < 2) return null;
  const order = new Map(stats.allTitles.map((x, i) => [x.key, i]));
  const mine = (a.keys ?? [])
    .map((k) => stats.allTitles[order.get(k) ?? -1])
    .filter((x): x is StatTitle => !!x)
    .sort((x, z) => z.minutes - x.minutes)
    .slice(0, 3);
  const [titles, name] = await Promise.all([
    Promise.all(
      mine.map(async (x) => {
        const art = await cardArt(x);
        return { key: x.key, kind: x.mediaType, id: x.tmdbId, title: art.title, poster_path: art.poster };
      }),
    ),
    locale === "en" ? Promise.resolve(a.name) : arabicName(a.name, a.photo),
  ]);
  return { name, photo: a.photo, works: a.works ?? titles.length, titles };
}

const ARABIC = /[\u0600-\u06FF]/;
/** حروفٌ فارسيّةٌ وأرديّة — «تام هنکس» ليس اسماً عربيّاً (المراجعةُ المستقلّة) */
const NOT_ARABIC = /[پچژگکیۀ]/;

/**
 * الاسمُ العربيُّ لشخصٍ باسمه الإنجليزيّ — أوّلُ اسمٍ بحروفٍ عربيّةٍ (لا فارسيّة) في `also_known_as`، وإلّا الاسمُ نفسُه.
 * والشخصُ **بصورته أوّلاً** ثمّ باسمه: اسمان متطابقان لممثّلين مختلفين لا يتبادلان اسمَيهما العربيّين
 */
async function arabicName(name: string, photo: string | null): Promise<string> {
  try {
    const hits = await searchPeople(name, 5);
    const same = (p: { name: string }) => p.name.trim().toLowerCase() === name.trim().toLowerCase();
    const who = (photo ? hits.find((p) => p.profile_path === photo) : undefined) ?? hits.find(same);
    if (!who) return name;
    const d = (await getPerson(who.id)) as { also_known_as?: string[] } | null;
    const ar = (d?.also_known_as ?? []).map((x) => x.trim()).find((x) => ARABIC.test(x) && !NOT_ARABIC.test(x) && x.length <= 40);
    return ar || name;
  } catch {
    return name;
  }
}

/**
 * 🆕 T767 — **النشاطُ في لوبز هذا الشهر** (صفحةُ «المراجعة الأبرز» لصاحبها): تعليقاتُه في النقاشات وردودُه على المراجعات،
 * وإعجاباتُ غيره بمراجعاته، ومتابعوه الجدد. عدٌّ بلا صفوف (`head`)، وكلُّه ممّا تسمح به سياساتُ الجداول لصاحبه — فلا يُحسب لغيره.
 * السقوطُ صامت: `null` ⇒ لا صفّ.
 */
async function monthActivity(range: StatsRange): Promise<StoryTitlesPayload["activity"]> {
  try {
    const uid = await getUserId();
    if (!uid) return null;
    const db = await createClient();
    const from = new Date(range.from.getTime() - range.shift).toISOString();
    const to = new Date(range.to.getTime() + 86_400_000 - range.shift).toISOString();
    const [posts, replies, likes, followers] = await Promise.all([
      db.from("title_posts").select("id", { count: "exact", head: true }).eq("user_id", uid).eq("hidden", false).gte("created_at", from).lt("created_at", to),
      db.from("review_replies").select("id", { count: "exact", head: true }).eq("user_id", uid).eq("hidden", false).gte("created_at", from).lt("created_at", to),
      db.from("review_likes").select("liker_id", { count: "exact", head: true }).eq("review_user_id", uid).neq("liker_id", uid).gte("created_at", from).lt("created_at", to),
      db.from("user_follows").select("follower_id", { count: "exact", head: true }).eq("following_id", uid).gte("created_at", from).lt("created_at", to),
    ]);
    if (posts.error || replies.error || likes.error || followers.error) return null;
    return { comments: (posts.count ?? 0) + (replies.count ?? 0), likes: likes.count ?? 0, followers: followers.count ?? 0 };
  } catch {
    return null;
  }
}

/**
 * 🆕 T845 — **مراجعاتُ الشهر عدداً** (أحمد ٨ ديسمبر: «خلها مسلسل فلم مراجعة»): رقمُ صورة الحصاد وصفحةِ مشاركته من هنا وحدَه.
 * - **لصاحبه**: ما كتب فيه نصّاً على عملٍ (`ratings`) أو حلقةٍ (`episode_ratings`) وآخرُ تعديله داخل الشهر، بحدود `StatsRange`
 *   نفسِها التي يحسب بها `monthExtras`. المخفيُّ بالإشراف لا يُعدّ.
 * - **لعضوٍ آخر** (`rows` — صفوفُ `user_ratings` التي يراها زائرُه، والمخفيُّ أُسقط قبلها): مراجعاتُ أعماله وحدَها؛ حلقاتُه لا تُقرأ هنا.
 * الفشلُ `null` فتسقط الخانة — لا رقمٌ مخترَع.
 */
export async function monthReviewCount(range: StatsRange, rows?: RatingRow[]): Promise<number | null> {
  try {
    const from = new Date(range.from.getTime() - range.shift).toISOString();
    const to = new Date(range.to.getTime() + 86_400_000 - range.shift).toISOString();
    if (rows) {
      const a = Date.parse(from);
      const z = Date.parse(to);
      return rows.filter((r) => r.review?.trim() && Date.parse(r.updated_at) >= a && Date.parse(r.updated_at) < z).length;
    }
    const uid = await getUserId();
    if (!uid) return null;
    const db = await createClient();
    const [titles, episodes] = await Promise.all([
      db.from("ratings").select("tmdb_id", { count: "exact", head: true }).eq("user_id", uid).not("review", "is", null).neq("review", "").or("hidden.is.null,hidden.eq.false").gte("updated_at", from).lt("updated_at", to),
      db.from("episode_ratings").select("show_tmdb_id", { count: "exact", head: true }).eq("user_id", uid).not("review", "is", null).neq("review", "").gte("updated_at", from).lt("updated_at", to),
    ]);
    if (titles.error || episodes.error) return null;
    return (titles.count ?? 0) + (episodes.count ?? 0);
  } catch {
    return null;
  }
}

/** T747 — مفاتيحُ مراجعات العضو المخفيّة بالإشراف (الهجرة ٢٩٨). `null` ⇐ لم نعرف (فشلٌ أو دالّةٌ غائبة) — فلا تُروى مراجعةٌ أصلاً */
async function hiddenReviewsOf(userId: string): Promise<Set<string> | null> {
  try {
    const db = await createClient();
    const { data, error } = await db.rpc("member_hidden_reviews", { target: userId });
    if (error) return null;
    return new Set(((data ?? []) as { tmdb_id: number; media_type: string }[]).map((r) => `${r.media_type}-${r.tmdb_id}`));
  } catch {
    return null;
  }
}

type MonthRow = { tmdb_id: number; media_type: "tv" | "movie"; rating: number; review: string | null; title: string | null; poster_path: string | null; updated_at: string; hidden: boolean | null; has_spoiler: boolean | null };

/** T744 — تقييماتُ الشهر وأفضلُ مراجعاته. السقوطُ صامت: بلا تقييماتٍ خيرٌ من قصّةٍ لا تُفتح */
async function monthExtras(range: StatsRange, target?: { id: string; rows: RatingRow[] }): Promise<Pick<StoryTitlesPayload, "rated" | "review">> {
  const none = { rated: { top: [], low: null }, review: null };
  try {
    const uid = target?.id ?? (await getUserId());
    if (!uid) return none;
    const db = await createClient();
    /* المدّةُ بساعة الحائط (`StatsRange`): اللحظةُ الحقيقيّةُ = الحدُّ ناقصَ الإزاحة، والنهايةُ آخرُ يومٍ كاملاً */
    const from = new Date(range.from.getTime() - range.shift).toISOString();
    const to = new Date(range.to.getTime() + 86_400_000 - range.shift).toISOString();
    /* T747 — عضوٌ آخر: صفوفُ `user_ratings` التي يراها زائرُه (المخفيُّ بالإشراف لا يصل) مصفّاةً بالشهر هنا */
    const source: MonthRow[] = target
      ? target.rows
          .filter((r) => Date.parse(r.updated_at) >= Date.parse(from) && Date.parse(r.updated_at) < Date.parse(to))
          .map((r) => ({ tmdb_id: r.tmdb_id, media_type: r.media_type, rating: r.rating, review: r.review, title: r.title, poster_path: r.poster_path, updated_at: r.updated_at, hidden: false, has_spoiler: !!r.has_spoiler }))
      : (((
          await db
            .from("ratings")
            .select("tmdb_id, media_type, rating, review, title, poster_path, updated_at, hidden, has_spoiler")
            .eq("user_id", uid)
            .gte("updated_at", from)
            .lt("updated_at", to)
            .order("updated_at", { ascending: false })
            .limit(500)
        ).data ?? []) as MonthRow[]);
    const rows = source.filter((r) => r.rating > 0);
    if (!rows.length) return none;
    const art = async (r: MonthRow) => {
      const a = await loopzArt({ tmdbId: r.tmdb_id, mediaType: r.media_type, title: r.title, posterPath: r.poster_path }).catch(() => null);
      return { key: `${r.media_type}-${r.tmdb_id}`, kind: r.media_type, id: r.tmdb_id, title: a?.title || r.title || `#${r.tmdb_id}`, poster_path: a?.posterPath ?? r.poster_path, rating: r.rating };
    };
    /* الأعلى أوّلاً والأحدثُ عند التعادل (الصفوفُ مرتّبةٌ بالأحدث، والفرزُ ثابت) */
    const byGrade = [...rows].sort((a, z) => z.rating - a.rating);
    /* الأدنى يُروى إن نزل عن كلِّ ما فوقه — تعادلُه مع آخر الأعلى («9» تحت «الأقل» و«9» فوقه) يكذب على صاحبه */
    const last = byGrade[byGrade.length - 1];
    const above = byGrade.slice(0, Math.min(3, byGrade.length - 1));
    /* 🆕 T875 (أحمد ٨ ديسمبر: «في القاع شرط ٦ وتحت») — **والقاعُ قاعٌ حقّاً**: ٨ من ١٠ ليست قاعاً («Jumanji 8/10» تحت «وفي القاع»)،
       فلا يُروى إلّا ما قُيّم ٦ فما دون؛ وإلّا فالصفحةُ أعلاها وحده */
    const LOW_MAX = 6;
    const lowRow = byGrade.length >= 2 && last.rating <= LOW_MAX && above.every((r) => r.rating > last.rating) ? last : null;
    const topRows = lowRow ? above : byGrade.slice(0, 3);

    /* أفضلُ مراجعة: إعجاباتُها + ردودُها، والأحدثُ عند التعادل */
    /* المراجعةُ المخفيّةُ بالإشراف (`hidden`) لا تُروى — لا يراها غيرُك فلا «أفضل» فيها. **ولا ذاتُ الحرق** (مراجعةُ خبير المحتوى):
       الصفحةُ تُصوَّر وتُشارَك، ونصٌّ أعلن كاتبُه أنّه يحرق لا يخرج بلا ستار */
    const written = rows.filter((r) => r.review?.trim() && !r.hidden && !r.has_spoiler);
    let review: StoryTitlesPayload["review"] = null;
    if (written.length) {
      const [likesRes, replies] = await Promise.all([
        db.rpc("feed_review_likes", { uids: [uid] }),
        getReviewReplyCounts(written.map((r) => commentViewKey(uid, r.media_type, r.tmdb_id))),
      ]);
      const likes = new Map<string, number>();
      for (const l of (likesRes.data ?? []) as { tmdb_id: number; media_type: string; likes: number }[]) likes.set(`${l.media_type}-${l.tmdb_id}`, Number(l.likes));
      let best: { r: MonthRow; likes: number; replies: number } | null = null;
      for (const r of written) {
        const lk = likes.get(`${r.media_type}-${r.tmdb_id}`) ?? 0;
        const rp = replies.get(commentViewKey(uid, r.media_type, r.tmdb_id)) ?? 0;
        if (lk + rp > 0 && (!best || lk + rp > best.likes + best.replies)) best = { r, likes: lk, replies: rp };
      }
      if (best) {
        const a = await art(best.r);
        review = { ...a, text: (best.r.review ?? "").trim(), likes: best.likes, replies: best.replies };
      }
    }
    const [top, low] = await Promise.all([Promise.all(topRows.map(art)), lowRow ? art(lowRow) : Promise.resolve(null)]);
    return { rated: { top, low }, review };
  } catch {
    return none;
  }
}
