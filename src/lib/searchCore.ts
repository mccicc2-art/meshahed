import "server-only";
import { searchPeople as searchMembers, searchPublicLists, getPeopleFeatured, getTopSavedListCards, getPublicListsFeed, getTalkRooms, type TalkRoom } from "@/lib/data";
import { localizeTalkRooms } from "@/lib/localize";
import { searchTitlesBoth, searchPeople, yearOf, getTv, getMovie, trendingToday, trendingPeopleToday, type SearchResult } from "@/lib/tmdb";
import { looksAnime } from "@/lib/topChart";
import { normalizeTerm, resolveTmdbTitle } from "@/core/media";
import { allowedTypos, nameDistance, shortenQuery } from "@/core/fuzzy";
import { posterUrl, profileUrl } from "@/core/media";
import { getT, getTitleMode } from "@/lib/locale";
import { roleName } from "@/core/i18n";
import { curatedName } from "@/core/universes";
import { getTranslits, searchTranslits } from "@/lib/titleAliases";
import { needsTranslit } from "@/core/titleMode";
import type { SearchPayload, SearchScope, SearchTalk, SearchTrendingItem, SearchTrendingPayload } from "@/core/searchTypes";

/**
 * ====== نواةُ البحث — منطقٌ واحدٌ لبابين (Phase 11-G · G0) ======
 *
 * 🔑 **لماذا خرج من `api/search/route.ts`**: صار للبحث قارئان — صفحةُ الويب
 * تقرأ `/api/search` عارياً كما كانت، **والتطبيقُ الأصليّ يقرأ `/api/v1/search`
 * بغلاف `{data}`** كبقيّة شاشاته. ونسختان من خلّاط الكتابة الصوتيّة وسقوفِ
 * الأقسام تفترقان في صمت (القاعدة ٦)؛ **فالمنطقُ هنا مرّةً، والمساران غلافان**.
 * لا حرفَ تغيّر في السلوك: السقوفُ والترتيبُ و`more` كما كانت (D-534 · D-710 · D-544).
 */

/** رؤوسُ الأقسام في «الكل» — ثلاثةُ صفوفٍ لكلٍّ (تصميمُ أحمد) */
export const PEEK = 3;
/** والأعمالُ عشرةٌ لا ثلاثة (D-710، بلاغُ أحمد: «١٠ نتائج أقل شي») */
export const PEEK_TITLES = 10;
/** والسقفُ حين تُختار الرقاقة — قائمةٌ تُمرَّر لا معاينة */
export const FULL = 24;
/** حرفان لا ثلاثة — «IT» و«٢٤» و«لو» أعمالٌ حقيقيّة (سابقةُ `suggest`) */
export const MIN_QUERY = 2;

/**
 * 🆕 T746 — **فلترُ الأعمال في البحث** (أحمد ٣ ديسمبر: «في البحث ما قدرت احدد هو مسلسل او فلم و وش جنسيته»): النوعُ (مسلسل · فيلم ·
 * أنمي) واللغةُ الأصليّة — محورُ «اكتشف» نفسُه (`BROWSE_LANGS`: «كوري» لغةٌ لا بلد، D-545 — اللغةُ أصدقُ من بلد الإنتاج).
 * يُصفّى في الخادم بعد البحث لا قبله: TMDB لا يقبل فلترَ لغةٍ في `/search`. والويبُ لا يرسله فيبقى كما كان.
 */
export type SearchFilter = { kind?: "tv" | "movie" | "anime" | null; langs?: string[] | null };

export function asFilter(kind: string | null | undefined, lang: string | null | undefined): SearchFilter {
  const k = kind === "tv" || kind === "movie" || kind === "anime" ? kind : null;
  const langs = (lang ?? "").split(",").map((x) => x.trim().toLowerCase()).filter((x) => /^[a-z]{2}$/.test(x)).slice(0, 8);
  return { kind: k, langs: langs.length ? langs : null };
}

function passes(r: { media_type?: string; genre_ids?: number[]; original_language?: string }, f: SearchFilter): boolean {
  const anime = looksAnime(r);
  if (f.kind === "anime" && !anime) return false;
  if ((f.kind === "tv" || f.kind === "movie") && (anime || r.media_type !== f.kind)) return false;
  if (f.langs?.length && !f.langs.includes(r.original_language ?? "")) return false;
  return true;
}

/**
 * 🆕 T746 — **«هل تقصد؟»**: المكتوبُ لم يطابق اسماً (ولا بعضَ اسم) في النتائج ⇒ نبحث ثانيةً ببدايات كلماته (`shortenQuery`) ونُبقي
 * ما يبعد عنه بحرفٍ أو حرفين (`nameDistance` · `allowedTypos`). الأقربُ أوّلاً ثمّ الأشهر. نداءان زائدان فقط حين يخطئ المكتوب.
 */
async function typoRescue(q: string, rows: SearchResult[]): Promise<{ rows: SearchResult[]; meant: string } | null> {
  const term = normalizeTerm(q);
  const max = allowedTypos(term.length);
  if (!max) return null;
  /* خمسُ نتائج فأكثر ⇒ TMDB فهم المكتوب (ولو طابق ترجمةً لا نراها: الأسماءُ هنا إنجليزيّةٌ بقاعدة لوبز فلا تحتوي كلمةً عربيّة) —
     لا نداءَ زائد. الإنقاذُ للمكتوب الذي لم يجد شيئاً تقريباً (المراجعةُ المستقلّة: كان يركض مع كلِّ بحثٍ عربيّ) */
  if (rows.length >= 5) return null;
  const names = (r: SearchResult) => [r.title, r.name, r.original_title, r.original_name].filter((n): n is string => !!n);
  if (rows.some((r) => names(r).some((n) => normalizeTerm(n).includes(term)))) return null;
  const short = shortenQuery(q);
  if (!short) return null;
  /* صفحةٌ واحدة: الإنقاذُ يطلب الأقربَ لا بِركةً للفلتر — والفلترُ يُطبَّق بعده على ما وُجد */
  const alt = await searchTitlesBoth(short, 1).catch(() => [] as SearchResult[]);
  const scored = alt
    .map((r) => {
      let best = 99;
      let meant = "";
      for (const n of names(r)) {
        const d = nameDistance(term, normalizeTerm(n));
        if (d < best) {
          best = d;
          meant = n;
        }
      }
      return { r, d: best, meant };
    })
    .filter((x) => x.d <= max)
    .sort((a, b) => a.d - b.d || (b.r.popularity ?? 0) - (a.r.popularity ?? 0));
  if (!scored.length) return null;
  /* الاسمُ المقترح كلماتُ الاسم القريبةُ لا الاسمُ كلُّه حين يطول («Revenant» لا «The Revenant: …») — يكفي ما يُكتب في الخانة */
  const top = scored[0];
  const words = top.meant.split(/\s+/);
  const qw = term.split(" ").length;
  let meant = top.meant;
  if (words.length > qw) {
    for (let i = 0; i + qw <= words.length; i++) {
      const run = words.slice(i, i + qw).join(" ");
      if (nameDistance(term, normalizeTerm(run)) === top.d) {
        meant = run;
        break;
      }
    }
  }
  const keep = new Set(scored.map((x) => `${x.r.media_type}-${x.r.id}`));
  return { rows: [...scored.map((x) => x.r), ...rows.filter((r) => !keep.has(`${r.media_type}-${r.id}`))], meant };
}

export function asScope(raw: string | null | undefined): SearchScope {
  return raw === "titles" || raw === "artists" || raw === "members" || raw === "lists" || raw === "talk" ? raw : "all";
}

export function emptySearch(): SearchPayload {
  return {
    titles: [],
    artists: [],
    members: [],
    lists: [],
    talk: [],
    more: { titles: false, artists: false, members: false, lists: false, talk: false },
  };
}

/**
 * البحثُ الواحدُ للأنواع الأربعة. **النطاقُ يقرّر ما يُطلب لا ما يُعرض** (D-510):
 * «الكل» يجلب رؤوسَ الأقسام، ورقاقةٌ بعينها تجلب قسمَها وحدَه بسقفٍ أوسع.
 * لا يرمي: أيُّ فشلٍ خارجيٍّ يعود ردّاً فارغاً (كما كان المسارُ يفعل).
 */
export async function runSearch(rawQ: string, scope: SearchScope, filter: SearchFilter = {}): Promise<SearchPayload> {
  const q = rawQ.trim();
  if (q.length < MIN_QUERY) return emptySearch();

  const want = (s: SearchScope) =>
    scope === "all" ? (s === "titles" ? PEEK_TITLES : PEEK) : scope === s ? FULL : 0;
  const { locale, t } = await getT();
  const mode = await getTitleMode();

  try {
    /* 🆕 T621 — النقاشاتُ أعمالُ البحث نفسُها مقرونةً بغرفها (`title_talk_rooms` — خمسون غرفةً اليوم، نداءٌ واحد): الاسمُ يُطابَق
       بلغتيه وبالكتابة الصوتيّة كأيّ عمل، والغرفةُ تُعرف بمفتاح العمل لا باسمها المخزَّن (اسمُ آخر مشاركة) */
    const wantTalk = want("talk");
    const filtered = !!filter.kind || !!filter.langs?.length;
    const pages = filtered ? 2 : 1;
    const [found, artists, members, lists, rooms] = await Promise.all([
      /* T746 — المسلسلاتُ والأفلامُ كلٌّ في بحثه (`searchTitlesBoth`) لا عشرون مشتركة */
      want("titles") || wantTalk ? searchTitlesBoth(q, pages).catch(() => [] as SearchResult[]) : ([] as SearchResult[]),
      want("artists") ? searchPeople(q, want("artists")).catch(() => []) : [],
      want("members") ? searchMembers(q).catch(() => []) : [],
      want("lists") ? searchPublicLists(q, want("lists")).catch(() => []) : [],
      wantTalk ? getTalkRooms(200).catch(() => [] as TalkRoom[]) : ([] as TalkRoom[]),
    ]);

    /* البحثُ يعرف الأسماءَ الثلاثةَ مهما كان وضعُ العرض (D-544): TMDB يطابق الأصليَّ
       والمترجَم، **والكتابةُ الصوتيّةُ عندنا** — وما وجدَته يُثبَّت بـTMDB ويُقدَّم. */
    const wantTitles = want("titles");
    const extra = wantTitles || wantTalk ? await byTranslit(q, Math.max(wantTitles, wantTalk)) : [];
    /* T746 — المكتوبُ لم يطابق شيئاً ولا كتابةً صوتيّة ⇒ «هل تقصد؟» */
    const rescue = wantTitles && !extra.length ? await typoRescue(q, found).catch(() => null) : null;
    const titles = rescue ? rescue.rows : found;
    const known = new Set(titles.map((r) => `${r.media_type}-${r.id}`));
    const merged = [...extra.filter((r) => !known.has(`${r.media_type}-${r.id}`)), ...titles].filter((r) => !filtered || passes(r, filter));

    const shown = merged.slice(0, wantTitles);
    /* «الكل»: ما عليه كلامٌ وحدَه (فلا يتكرّر قسمُ الأعمال)؛ «نقاشات»: كلُّ عملٍ مطابق — ما عليه كلامٌ أوّلاً، والباقي يُفتح نقاشُه الأوّل */
    const roomOf = new Map(rooms.map((r) => [`${r.mediaType}-${r.tmdbId}`, r]));
    const keyOf = (r: (typeof merged)[number]) => `${r.media_type === "tv" ? "tv" : "movie"}-${r.id}`;
    const talkPool = wantTalk
      ? merged
          .filter((r) => r.media_type === "tv" || r.media_type === "movie")
          .filter((r) => scope === "talk" || (roomOf.get(keyOf(r))?.posts ?? 0) > 0)
          .map((r, i) => ({ r, i, posts: roomOf.get(keyOf(r))?.posts ?? 0 }))
          .sort((a, b) => (b.posts > 0 ? 1 : 0) - (a.posts > 0 ? 1 : 0) || a.i - b.i)
      : [];
    const talkShown = talkPool.slice(0, wantTalk);
    const translits = needsTranslit(mode)
      ? await getTranslits(
          [...shown, ...talkShown.map((x) => x.r)].map((r) => ({ tmdb_id: r.id, media_type: r.media_type === "tv" ? "tv" : "movie" })),
        )
      : new Map<string, string>();

    return {
      titles: shown.map((r) => {
        const mediaType = r.media_type === "tv" ? "tv" : "movie";
        const name = resolveTmdbTitle(r, mode, translits.get(`${mediaType}-${r.id}`) ?? null);
        return {
          id: r.id,
          mediaType,
          title: name.primary,
          titleSecondary: name.secondary,
          year: yearOf(r) ?? null,
          poster: posterUrl(r.poster_path ?? null, "w185"),
          posterPath: r.poster_path ?? null,
          /* T746 — لغتُه الأصليّة وهل هو أنمي: سطرُ الصفّ يقول «2023 · مسلسل · كوري» فيُعرف العملُ قبل فتحه */
          lang: r.original_language ?? null,
          anime: looksAnime(r),
        };
      }),
      ...(rescue ? { didYouMean: rescue.meant } : {}),
      artists: artists.slice(0, want("artists")).map((p) => ({
        id: p.id,
        name: p.name,
        role: roleName(p.known_for_department, t),
        photo: profileUrl(p.profile_path ?? null, "w185"),
      })),
      /* من أخفى اسمه يمرّ كما هو — `PersonName` وحدَها تقرّر (D-011/D-193) */
      members: members.slice(0, want("members")),
      lists: lists.slice(0, want("lists")).map((l) => ({
        id: l.id,
        name: curatedName(l.source_slug, l.name, locale === "en" ? "en" : "ar"),
        count: l.item_count,
        poster: posterUrl(l.posters?.[0] ?? null, "w185"),
      })),
      talk: talkShown.map(({ r, posts }): SearchTalk => {
        const mediaType = r.media_type === "tv" ? "tv" : "movie";
        return {
          id: r.id,
          mediaType,
          title: resolveTmdbTitle(r, mode, translits.get(`${mediaType}-${r.id}`) ?? null).primary,
          poster: posterUrl(r.poster_path ?? null, "w185"),
          posts,
          postsWeek: roomOf.get(`${mediaType}-${r.id}`)?.postsWeek ?? 0,
        };
      }),
      more: {
        talk: talkPool.length > wantTalk,
        titles: merged.length > want("titles"),
        artists: artists.length > want("artists"),
        members: members.length > want("members"),
        lists: lists.length > want("lists"),
      },
    };
  } catch {
    return emptySearch();
  }
}

/** أعمالُ الكتابة الصوتيّة مثبَّتةً بـTMDB — بشكل نتيجة البحث نفسِه (D-145). */
async function byTranslit(q: string, limit: number) {
  const hits = await searchTranslits(q, limit).catch(() => []);
  if (!hits.length) return [];
  const rows = await Promise.all(
    hits.map(async (h) => {
      try {
        const d = (await (h.media_type === "tv" ? getTv(h.tmdb_id) : getMovie(h.tmdb_id))) as {
          name?: string;
          title?: string;
          original_name?: string;
          original_title?: string;
          poster_path?: string | null;
          first_air_date?: string | null;
          release_date?: string | null;
          genres?: { id: number }[];
          original_language?: string;
        };
        /* T746 — نوعُه بأرقامه كصفِّ البحث: الأنمي والفلترُ يقرآنها */
        return { ...d, id: h.tmdb_id, media_type: h.media_type, genre_ids: (d.genres ?? []).map((g) => g.id) };
      } catch {
        return null;
      }
    }),
  );
  return rows.filter((r): r is NonNullable<typeof r> => r !== null);
}

/** عشرةٌ لا أكثر — قرارُ أحمد («١٠ أفلام ومسلسلات تكون الترند حالياً») */
export const TRENDING_LIMIT = 10;

/**
 * ====== «رائج اليوم» — ما تعرضه شاشةُ البحث قبل الكتابة (٣ أكتوبر ٢٠٢٦) ======
 *
 * 🔑 **دالّةٌ واحدةٌ لبابين** كالبحث نفسِه: صفحةُ الويب تناديها في الخادم، والتطبيقُ يقرؤها من
 * `/api/v1/search/trending` — فلا يفترق ترتيبٌ بين المنصّتين (القاعدة ٦).
 * 🔑 **والصفُّ صفُّ نتيجةِ البحث**: الاسمُ يمرّ بوضع العرض والكتابةِ الصوتيّة كما تمرّ النتائج (D-544)،
 * فلا يتبدّل اسمُ العمل حين يكتب القارئُ حرفَه الأوّل.
 * لا ترمي: فشلُ TMDB يعود قائمةً فارغة، والشاشةُ تعود لنصّ «ابدأ» القديم.
 */
export async function trendingSearch(): Promise<SearchTrendingItem[]> {
  try {
    const rows = (await trendingToday()).slice(0, TRENDING_LIMIT);
    const mode = await getTitleMode();
    const translits = needsTranslit(mode)
      ? await getTranslits(
          rows.map((r) => ({ tmdb_id: r.id, media_type: r.media_type === "tv" ? "tv" : "movie" })),
        )
      : new Map<string, string>();
    return rows.map((r) => {
      const mediaType = r.media_type === "tv" ? "tv" : "movie";
      const name = resolveTmdbTitle(r, mode, translits.get(`${mediaType}-${r.id}`) ?? null);
      return {
        id: r.id,
        mediaType,
        title: name.primary,
        titleSecondary: name.secondary,
        year: yearOf(r) ?? null,
        poster: posterUrl(r.poster_path ?? null, "w185"),
        posterPath: r.poster_path ?? null,
        anime: looksAnime(r),
      };
    });
  } catch {
    return [];
  }
}

/**
 * 🆕 D-1442 — **ما تحت الرقاقات قبل الكتابة يتبع الرقاقة** (أحمد ١٦ أكتوبر، لقطةُ «فنانون» فوق «رائج اليوم» من الأعمال):
 * - الكلُّ والأعمال ⇒ «رائج اليوم» كما كان (`items`).
 * - فنانون ⇒ الرائجون اليوم في TMDB. أعضاء ⇒ المميَّزون في المجتمع آخرَ ثلاثين يوماً (`people_featured` نفسُها).
 * - قوائم ⇒ الأكثرُ حفظاً آخرَ ثلاثين يوماً، وإن قلّت فأحدثُ القوائم المعلنة.
 * لا يرمي: فشلُ مصدرٍ يعيد قائمتَه فارغةً فتقول الشاشةُ «ابدأ الكتابة» كما كانت.
 */
export async function trendingFor(scope: SearchScope): Promise<SearchTrendingPayload> {
  if (scope === "all" || scope === "titles") return { items: await trendingSearch() };
  const { locale, t } = await getT();
  try {
    if (scope === "artists") {
      const rows = (await trendingPeopleToday().catch(() => [])).slice(0, TRENDING_LIMIT * 2);
      return {
        items: [],
        artists: rows.map((p) => ({ id: p.id, name: p.name, role: roleName(p.known_for_department, t), photo: profileUrl(p.profile_path ?? null, "w185") })),
      };
    }
    if (scope === "members") {
      const rows = await getPeopleFeatured(30, 12).catch(() => []);
      /* الحقولُ الزائدة (المجاميع) تسقط: الشكلُ شكلُ عضو البحث حرفاً */
      return {
        items: [],
        members: rows.map((r) => ({ id: r.id, nickname: r.nickname, username: r.username, avatar_url: r.avatar_url, hide_name: r.hide_name, plan: r.plan ?? null, founder: r.founder ?? null, verified_at: r.verified_at ?? null, /* T336 — `getPeopleFeatured` يُلحق الرايةَ (`withIdentities`) */ gold: r.gold ?? null })),
      };
    }
    if (scope === "talk") {
      /* 🆕 T621 — ما كان تحت بحث «نقاش ⌄» قبل الكتابة: الأنشطُ هذا الأسبوع (ثمّ الأكثرُ كلاماً)؛ «زرتها مؤخراً» من الجهاز في التطبيق */
      const rooms = (await getTalkRooms(40).catch(() => [] as TalkRoom[]))
        .filter((r) => r.posts > 0 && !!r.title?.trim())
        .sort((x, y) => y.postsWeek - x.postsWeek || y.posts - x.posts)
        .slice(0, 12);
      const named = await localizeTalkRooms(rooms, locale).catch(() => rooms);
      return {
        items: [],
        talk: named.map((r) => ({
          id: r.tmdbId,
          mediaType: r.mediaType,
          title: r.title ?? "",
          poster: posterUrl(r.posterPath ?? null, "w185"),
          posts: r.posts,
          postsWeek: r.postsWeek,
        })),
      };
    }
    let lists = await getTopSavedListCards(30, 12).catch(() => []);
    if (lists.length < 4) {
      const seen = new Set(lists.map((l) => l.id));
      lists = [...lists, ...(await getPublicListsFeed(12).catch(() => [])).filter((l) => !seen.has(l.id))].slice(0, 12);
    }
    return {
      items: [],
      lists: lists.map((l) => ({
        id: l.id,
        name: curatedName(l.source_slug, l.name, locale === "en" ? "en" : "ar"),
        count: l.item_count,
        poster: posterUrl(l.posters?.[0] ?? null, "w185"),
      })),
    };
  } catch {
    return { items: [] };
  }
}
