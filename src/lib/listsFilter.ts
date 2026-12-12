import { createClient } from "@/lib/supabase/server";
import { getFollowedPublicLists, getListCardsByIds, getMySavedListIds, getPublicListsFeed, type PublicListCard } from "@/lib/data";
import { toLibraryListCard } from "@/lib/listCard";
import { getLibState } from "@/lib/libState";
import { titleGenreIds } from "@/lib/tmdb";
import { BROWSE_GENRES } from "@/core/browse";
import { studioRails } from "@/lib/studioRails";
import { discoverListsData } from "@/lib/discoverListsCore";
import type { Locale } from "@/core/i18n";
import type { LibraryListCard } from "@/core/contracts/library";
import type { LfHas, LfProg, ListsFilterPayload, ListsFilterQuery } from "@/core/contracts/discover";

/**
 * ====== 🆕 T934 — ورقةُ «تصفية القوائم» في «اكتشف › القوائم» (أحمد ١٢ ديسمبر، اللوحتان b12/b13 «أ») ======
 *
 * المرشَّحون: **قوائمُ لوبز المنسّقة كلُّها** (البطاقاتُ نفسُها من `discoverListsData`) + **قوائمُ المجتمع** (آخرُ ستّين معلنة)
 * + **قوائمُ من تتابعهم** — أو، لنوعَي «الأعمال الأصليّة» و«الاستوديوهات»، بطاقاتُهما (`studioRails`).
 * ثمّ تُصفّى بالمحاور بترتيب الأرخص أوّلاً: النوعُ والسياقُ والمصدرُ والعددُ من البطاقة نفسِها؛ وما يحتاج أعمالَ القائمة
 * (المحتوى · تقدّمُك · التصنيف) يقرأ `user_list_items` **للباقين وحدَهم وحين يُطلب المحورُ وحدَه**.
 *
 * ⚖️ **حدودٌ تُقال لا تُخفى:**
 *  - «أنمي» = نصفُ الأعمال المعروفةِ اللغة فأكثر يابانيّة (`title_meta`)، وقوائمُ لوبز للأنمي بهويّتها — القاعدةُ لا تعرف «أنمي» صفةً للعمل.
 *  - «التصنيف» = نوعٌ يحمله عملان من أوّل أربعة أعمالٍ في القائمة (عيّنةٌ من TMDB مخبّأة): القاعدةُ لا تحفظ الأنواع،
 *    وقراءةُ كلِّ أعمال كلِّ قائمة آلافُ النداءات.
 *  - «الأكثر نشاطاً» = الآراءُ ضعفين + الإعجابُ + الحفظ: لا تاريخَ للنشاط في البطاقة.
 */
const DIRECTORS_FR = "directors";
const WORLD_FRS = ["marvel", "dcworld", "wizardingworld", "starwarsworld", "disneyworld", "anime", "minionsworld", "actionworlds", "adventure"];

type Cand = { card: LibraryListCard; franchise: string | null; slug: string | null; community: boolean; order: number };

export async function filterLists(locale: Locale, q: ListsFilterQuery): Promise<ListsFilterPayload> {
  const loc = locale === "en" ? ("en" as const) : ("ar" as const);

  /* «الأعمالُ الأصليّة» و«الاستوديوهات»: بطاقاتُهما وحدَها — المحاورُ الأخرى تخصّ القوائم */
  if (q.type === "originals" || q.type === "studios") {
    const s = await studioRails(loc).catch(() => ({ originals: [], studios: [] }));
    const cards = q.type === "originals" ? s.originals : s.studios;
    return { lists: [], studios: q.ctx ? cards.filter((c) => c.slug === q.ctx) : cards };
  }

  /* «من تتابعهم» قوائمُ أعضاءٍ وحدَها: لا يُبنى لها موجُ القوائم المنسّقة ثمّ يُرمى (مراجعةُ الوكيل) */
  const wantCurated = q.src !== "following" && (!q.type || ["curated", "top", "worlds", "awards", "directors"].includes(q.type));
  const wantCommunity = !q.type || q.type === "community";
  const none = Promise.resolve([] as PublicListCard[]);
  const [data, feed, followed, saved] = await Promise.all([
    wantCurated ? discoverListsData(locale) : null,
    wantCommunity && !q.src ? getPublicListsFeed(60).catch(() => [] as PublicListCard[]) : none,
    wantCommunity && q.src === "following" ? getFollowedPublicLists(60).catch(() => [] as PublicListCard[]) : none,
    /* «ما حفظته» من حفظك أنت لا من آخر ستّين معلنة: قائمةُ عضوٍ حفظتَها قبل شهرٍ كانت تغيب (مراجعةُ الوكيل) */
    wantCommunity && q.src === "saved"
      ? getMySavedListIds()
          .then((ids) => getListCardsByIds([...ids].slice(0, 120)))
          .catch(() => [] as PublicListCard[])
      : none,
  ]);

  let cands: Cand[] = [];
  if (data) {
    cands.push(...data.curatedCards.map((c, i) => ({ card: c.card, franchise: c.franchise, slug: c.slug, community: false, order: 1000 + i })));
  }
  const seen = new Set(cands.map((c) => c.card.id));
  for (const [i, l] of [...feed, ...followed, ...saved].entries()) {
    if (seen.has(l.id)) continue;
    /* قوائمُ لوبز المحفوظة تصل من البطاقات المنسّقة؛ ومن مصدرٍ آخرَ لا تُحسب «مجتمعاً» */
    if (l.source_slug) continue;
    seen.add(l.id);
    cands.push({ card: toLibraryListCard(l, locale), franchise: null, slug: null, community: true, order: i });
  }

  /* النوعُ وسياقُه */
  const byType: Record<string, (c: Cand) => boolean> = {
    curated: (c) => !c.community,
    community: (c) => c.community,
    top: (c) => c.franchise === "top250",
    worlds: (c) => !!c.franchise && WORLD_FRS.includes(c.franchise) && (!q.ctx || c.franchise === q.ctx),
    awards: (c) => c.franchise === "awards" && (!q.ctx || c.slug === `award-${q.ctx}`),
    directors: (c) => c.franchise === DIRECTORS_FR && (!q.ctx || c.slug === q.ctx),
  };
  if (q.type && byType[q.type]) cands = cands.filter(byType[q.type]);

  /* المصدر: «ما حفظته» من البطاقة نفسِها (`saved_by_me`)؛ «من تتابعهم» قُرئ أعلاه */
  if (q.src === "saved") cands = cands.filter((c) => c.card.saved_by_me || (c.community && saved.some((x) => x.id === c.card.id)));

  /* العدد — 🆕 T966 أيُّ مدىً من المختارة */
  if (q.size.length) {
    const fits = (n: number) => (q.size.includes("s") && n <= 10) || (q.size.includes("m") && n >= 11 && n <= 30) || (q.size.includes("l") && n > 30);
    cands = cands.filter((c) => fits(c.card.item_count));
  }

  /* ما يحتاج أعمالَ القائمة — يُقرأ للباقين وحدَهم */
  if ((q.has.length || q.prog.length || q.g.length) && cands.length) {
    const items = await listItems(cands.map((c) => c.card.id));
    if (q.has.length) {
      const wantAnime = q.has.includes("anime");
      const meta = await langKeys([...items.values()].flat());
      cands = cands.filter((c) => {
        /* قوائمُ لوبز للأنمي أنمي بهويّتها — لا تُحكم بعيّنة */
        if (c.slug === "top250-anime" || c.franchise === "anime") return wantAnime;
        const xs = items.get(c.card.id) ?? [];
        if (!xs.length) return false;
        /*
         * 🆕 T966 — **نصيبُ الأنواع المختارة مجتمعةً نصفُ الأعمال فأكثر.** فـ«مسلسلات + أفلام» تُبقي القوائمَ المختلطة
         * وتُسقط ما غلب عليه الأنمي؛ و«أنمي» وحدَه كما كان. العملُ يابانيٌّ (أنمي) أو مسلسلٌ أو فيلم — صنفٌ واحدٌ لكلّ عمل.
         * ⚖️ (مراجعةُ الوكيل، T934) `title_meta` تُملأ عند الحاجة: العملُ بلا صفٍّ «مجهولٌ» يخرج من المقام لا «ليس يابانيّاً».
         */
        const kind = (x: { media_type: string; tmdb_id: number }): LfHas | null => {
          const lang = meta.get(`${x.media_type}-${x.tmdb_id}`);
          /* لغةٌ مجهولة: حين يُسأل عن الأنمي تخرج من المقام (كما كانت)، وإلّا يُحكم بنوع العمل وحدَه كما كان قبل T966 */
          if (!lang) return wantAnime ? null : x.media_type === "tv" ? "tv" : "movie";
          return lang === "ja" ? "anime" : x.media_type === "tv" ? "tv" : "movie";
        };
        const known = xs.map(kind).filter((k): k is LfHas => k !== null);
        if (!known.length) return false;
        return known.filter((k) => q.has.includes(k)).length * 2 >= known.length;
      });
    }
    if (q.prog.length) {
      const lib = await getLibState();
      cands = cands.filter((c) => {
        const xs = items.get(c.card.id) ?? [];
        if (!xs.length) return false;
        const st = xs.map((x) => lib.of(x.tmdb_id, x.media_type));
        const done = st.filter((s) => s.watched).length;
        const touched = st.filter((s) => s.watched || s.progress > 0).length;
        const state: LfProg = done === xs.length ? "finished" : touched > 0 ? "started" : "not";
        return q.prog.includes(state);
      });
    }
    if (q.g.length) {
      const genres = BROWSE_GENRES.filter((g) => q.g.includes(g.slug));
      if (genres.length) {
        /* 🆕 T966 — أيُّ تصنيفٍ مختار: عملان من العيّنة يحملان واحداً منها (عملٌ دراما وعملٌ كوميدي يكفيان لـ«دراما + كوميدي») */
        /* ⚖️ (مراجعةُ الوكيل) عيّنةُ أربعةٍ وثمانيةُ نداءاتٍ معاً لا مئاتٌ دفعةً: TMDB يردّ ٤٢٩ فتسقط قوائمُ بصمت */
        const ids = new Set(genres.flatMap((g) => [...g.movie, ...g.tv]));
        const keep = await pool(cands, 8, async (c) => {
          const sample = (items.get(c.card.id) ?? []).slice(0, 4);
          const gs: number[][] = [];
          for (const x of sample) gs.push(await titleGenreIds(x.media_type === "tv" ? "tv" : "movie", x.tmdb_id));
          return gs.filter((g) => g.some((id) => ids.has(id))).length >= Math.min(2, sample.length || 2);
        });
        cands = cands.filter((_, i) => keep[i]);
      }
    }
  }

  /* الترتيب */
  const score = (c: Cand) => {
    const k = c.card;
    if (q.sort === "rated") return k.rating ?? 0;
    if (q.sort === "active") return (k.reviews ?? 0) * 2 + (k.likes ?? 0) + (k.saves ?? 0);
    if (q.sort === "newest") return -c.order;
    return k.saves ?? 0;
  };
  cands.sort((a, b) => score(b) - score(a));
  return { lists: cands.slice(0, 60).map((c) => c.card), studios: [] };
}

/**
 * أعمالُ القوائم — مرتّبةً بـ(القائمة، الترتيب) فالصفحاتُ ثابتة (مراجعةُ الوكيل: الترتيبُ وحدَه يتعادل بين القوائم فتتكرّر صفوفٌ وتغيب أخرى)،
 * والدفعاتُ معاً، وسقفُ كلِّ قائمةٍ أوّلُ ستّين عملاً (يُقصّ هنا لا بشرط `sort_order` — لا نضمن أنّه يبدأ من صفرٍ بلا فجوات): النسبةُ والتقدّمُ والعيّنةُ تكفيها. القائمةُ الأطولُ تُحكم بأوّلها.
 */
const PER_LIST = 60;
async function listItems(ids: string[]): Promise<Map<string, { tmdb_id: number; media_type: string }[]>> {
  const out = new Map<string, { tmdb_id: number; media_type: string }[]>();
  const supabase = await createClient();
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += 15) chunks.push(ids.slice(i, i + 15));
  await pool(chunks, 4, async (chunk) => {
    for (let from = 0; from < 15 * 400; from += 1000) {
      const { data, error } = await supabase
        .from("user_list_items")
        .select("list_id, tmdb_id, media_type, sort_order")
        .in("list_id", chunk)
        .order("list_id", { ascending: true })
        .order("sort_order", { ascending: true })
        .order("tmdb_id", { ascending: true })
        .range(from, from + 999);
      if (error || !data?.length) break;
      for (const r of data as { list_id: string; tmdb_id: number; media_type: string }[]) {
        const xs = out.get(r.list_id) ?? [];
        if (xs.length < PER_LIST) xs.push({ tmdb_id: r.tmdb_id, media_type: r.media_type });
        out.set(r.list_id, xs);
      }
      if (data.length < 1000) break;
    }
    return true;
  });
  return out;
}

/** يجري `fn` على العناصر بحدٍّ أقصى من المتزامن — والنتيجةُ بترتيب المدخل */
async function pool<T, R>(xs: T[], n: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(xs.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, xs.length) }, async () => {
      while (next < xs.length) {
        const i = next++;
        out[i] = await fn(xs[i]);
      }
    }),
  );
  return out;
}

/** لغةُ كلِّ عملٍ له صفٌّ في `title_meta` — والغائبُ يبقى غائباً (مجهولاً) */
async function langKeys(xs: { tmdb_id: number; media_type: string }[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const supabase = await createClient();
  const ids = [...new Set(xs.map((x) => x.tmdb_id))];
  for (let i = 0; i < ids.length; i += 500) {
    const { data } = await supabase.from("title_meta").select("media_type, tmdb_id, original_language").in("tmdb_id", ids.slice(i, i + 500));
    for (const r of (data ?? []) as { media_type: string; tmdb_id: number; original_language: string | null }[]) {
      if (r.original_language) out.set(`${r.media_type}-${r.tmdb_id}`, r.original_language);
    }
  }
  return out;
}
