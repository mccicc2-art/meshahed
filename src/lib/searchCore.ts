import "server-only";
import { searchPeople as searchMembers, searchPublicLists, getPeopleFeatured, getTopSavedListCards, getPublicListsFeed, getTalkRooms, getCuratedListIds, getListCardsByIds, type TalkRoom, type PublicListCard } from "@/lib/data";
import { getActiveEventLists } from "@/lib/listEvents";
import { toLibraryListCard } from "@/lib/listCard";
import { localizeTalkRooms } from "@/lib/localize";
import { searchTitlesBoth, searchPeople, yearOf, getTv, getMovie, trendingToday, trendingPeopleToday, getPersonLite, getPersonWorks, isTvProgram, type PersonResult, type SearchResult } from "@/lib/tmdb";
import { ALIAS_SAME, arabicLabels, searchPersonAliases, type AliasHit } from "@/lib/personAliases";
import { hasArabic, namesQuery } from "@/core/personNorm";
import { normalizeName } from "@/core/searchOrder";
import { roleLine, roleTier, sortWorks } from "@/core/personWorks";
import { looksAnime } from "@/lib/topChart";
import { normalizeTerm, resolveTmdbTitle } from "@/core/media";
import { allowedTypos, nameDistance, shortenQuery } from "@/core/fuzzy";
import { posterUrl, profileUrl } from "@/core/media";
import { getT, getTitleMode } from "@/lib/locale";
import { roleName } from "@/core/i18n";
import { curatedName } from "@/core/universes";
import { getTranslits, searchTranslits } from "@/lib/titleAliases";
import { needsTranslit } from "@/core/titleMode";
import type { SearchArtist, SearchArtistWorks, SearchPayload, SearchScope, SearchTalk, SearchTrendingItem, SearchTrendingPayload, SearchWork } from "@/core/searchTypes";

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
/** 🆕 T929 — ما يطلبه القارئ زيادةً على البحث: `works` أعمالُ الفنان تحت صفّه — يطلبها التطبيقُ الجديدُ والويب، والنسخُ القديمةُ لا تعرضها فلا تُرسل إليها */
export type SearchExtras = { works?: boolean };

export function asExtras(works: string | null | undefined): SearchExtras {
  return { works: works === "1" };
}

export async function runSearch(rawQ: string, scope: SearchScope, filter: SearchFilter = {}, extras: SearchExtras = {}): Promise<SearchPayload> {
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
    const [found, tmdbArtists, aliasHits, members, lists, rooms] = await Promise.all([
      /* T746 — المسلسلاتُ والأفلامُ كلٌّ في بحثه (`searchTitlesBoth`) لا عشرون مشتركة */
      want("titles") || wantTalk ? searchTitlesBoth(q, pages).catch(() => [] as SearchResult[]) : ([] as SearchResult[]),
      want("artists") ? searchPeople(q, want("artists")).catch(() => [] as PersonResult[]) : ([] as PersonResult[]),
      /* 🆕 T929 — أسماءُ الأشخاص البديلة (الهجرة ٣٢٩): العربيّةُ («جوني ديب») والإنجليزيّةُ المخطوءة («johnny deep») — من الحرف الثالث */
      want("artists") && q.length >= 3 ? searchPersonAliases(q, 6).catch(() => [] as AliasHit[]) : ([] as AliasHit[]),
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

    /* 🆕 T929 — الفنانون: ما وجده TMDB وما وجده جدولُ الأسماء، والاسمُ العربيُّ للمعروضين، وأعمالُ الأوّل إن كان المكتوبُ اسمَه */
    const artists = await mergeArtists(q, tmdbArtists, aliasHits);
    const artistRows = artists.slice(0, want("artists"));
    /* أعمالُ الأوّل إن كان المكتوبُ اسمَه — تُجلب مع الأسماء العربيّة لا بعدها (نداءان متوازيان لا متتاليان).
       ⚖️ **والعملُ بالاسم نفسِه يتقدّم**: كلمةٌ واحدةٌ هي اسمُ عملٍ وفنانٍ معاً («Coco» · «Prince» · «Rain») تبقى بحثاً عن العمل
       وترتيبُ الأقسام كما كان (المراجعةُ المستقلّة) — إلّا أن يكون المكتوبُ اسمين أو اسمَه العربيّ في الجدول */
    const focus = extras.works && scope === "all" && !filtered ? artistRows[0] : undefined;
    const twoWords = q.includes(" ");
    const titleIsQuery = shown.some((r) => normalizeName(r.title ?? r.name) === normalizeName(q) || normalizeName(r.original_title ?? r.original_name) === normalizeName(q));
    const wantWorks = !!focus && (focus.strong || namesQuery(focus.p.name, q)) && (twoWords || hasArabic(q) || !titleIsQuery);
    const [labels, artistWorks] = await Promise.all([
      locale === "en" ? new Map<number, string>() : arabicLabels(artistRows.map((a) => a.p.id)).catch(() => new Map<number, string>()),
      wantWorks && focus ? worksOf(focus.p.id, mode, t).catch(() => null) : null,
    ]);
    const shownArtists: SearchArtist[] = artistRows.map(({ p }) => {
      const ar = labels.get(p.id);
      const useAr = !!ar && !ARABIC_NAME.test(p.name);
      return {
        id: p.id,
        name: useAr ? ar! : p.name,
        ...(useAr ? { nameSecondary: p.name } : {}),
        role: roleName(p.known_for_department, t),
        photo: profileUrl(p.profile_path ?? null, "w185"),
        ...(p.gender === 1 ? { female: true } : {}),
      };
    });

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
      artists: shownArtists,
      ...(artistWorks ? { artistWorks } : {}),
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

const ARABIC_NAME = /[\u0600-\u06FF]/;

/**
 * 🆕 T929 — **فنانو البحث من مصدرين**: TMDB يبحث بالاسم المسجَّل عنده (لاتينيٌّ غالباً)، وجدولُ `person_aliases` بالعربيّ وبالخطأ اليسير.
 *  - المكتوبُ عربيّ ⇒ ما وجده الجدولُ أوّلاً (TMDB لا يفهمه إلّا لفنانٍ عربيٍّ اسمُه عنده بالعربيّة، فيأتي بعده بلا تكرار).
 *  - المكتوبُ لاتينيّ ⇒ ما وجده TMDB أوّلاً كما كان؛ إلّا أن يكون TMDB لم يجد الاسمَ نفسَه والجدولُ وجده بخطأٍ يسير ⇒ الجدولُ أوّلاً.
 * `strong` = الجدولُ يقول إنّ المكتوبَ اسمُه (مطابقٌ، أو بخطأٍ يسير في الاسم كلِّه، أو بدايتُه من كلمتين) — شرطُ أن تُفتح أعمالُه.
 * الصفوفُ التي لم يجدها TMDB تُجلب من `getPersonLite` (ثلاثةٌ على الأكثر، مخبّأة)، وما لا صورةَ له يسقط كما يسقط من بحث TMDB.
 */
type ArtistHit = { p: PersonResult; strong: boolean };

async function mergeArtists(q: string, fromTmdb: PersonResult[], fromAliases: AliasHit[]): Promise<ArtistHit[]> {
  const twoWords = q.trim().includes(" ") && q.trim().length >= 5;
  const strongAlias = (h: AliasHit) => h.score >= 3 || (h.score >= ALIAS_SAME && h.score < 1.5) || (h.score >= 2 && twoWords);
  const strongOf = new Map(fromAliases.map((h) => [h.tmdb_id, strongAlias(h)]));
  const tmdbIds = new Set(fromTmdb.map((p) => p.id));
  const missing = fromAliases.filter((h) => !tmdbIds.has(h.tmdb_id)).slice(0, 3);
  const fetched = (await Promise.all(missing.map((h) => getPersonLite(h.tmdb_id).catch(() => null)))).filter((p): p is PersonResult => !!p?.profile_path);
  const byId = new Map<number, PersonResult>([...fromTmdb, ...fetched].map((p) => [p.id, p]));
  const aliasRows = fromAliases.map((h) => byId.get(h.tmdb_id)).filter((p): p is PersonResult => !!p);
  const tmdbExact = fromTmdb.some((p) => namesQuery(p.name, q));
  const aliasFirst = hasArabic(q) || (!tmdbExact && fromAliases.some((h) => strongOf.get(h.tmdb_id)));
  const ordered = aliasFirst ? [...aliasRows, ...fromTmdb] : [...fromTmdb, ...aliasRows];
  const seen = new Set<number>();
  const out: ArtistHit[] = [];
  for (const p of ordered) {
    if (seen.has(p.id)) continue;
    seen.add(p.id);
    out.push({ p, strong: !!strongOf.get(p.id) });
  }
  return out;
}

/** 🆕 T929 — سقفُ الأعمال في الردّ: «عرض كل الأعمال» يفتحها في مكانها بلا نداءٍ ثانٍ، وأغزرُ الممثّلين دون هذا بكثير بعد إسقاط ما لا ملصق له */
const ARTIST_WORKS_MAX = 160;
/** تقييمٌ من أقلَّ من عشرين صوتاً لا يُعرض — رقمٌ من صوتين ليس رأياً */
const RATING_MIN_VOTES = 20;

/**
 * 🆕 T929 — **أعمالُ الفنان تحت صفّه** (تصميم «ب»): نداءُ صفحته نفسُه (`getPersonWorks`، مخبّأٌ ساعة)، مرتَّبةً بالأدوار الكبيرة
 * أوّلاً ثمّ الشهرة (`core/personWorks.ts` — صفحتُه بالترتيب نفسِه)، والبرامجُ آخراً. الاسمُ يمرّ بوضع العرض والكتابة الصوتيّة كأيّ نتيجة.
 */
async function worksOf(personId: number, mode: Awaited<ReturnType<typeof getTitleMode>>, t: Awaited<ReturnType<typeof getT>>["t"]): Promise<SearchArtistWorks | null> {
  const credits = await getPersonWorks(personId);
  if (!credits.length) return null;
  const rows = sortWorks(
    credits.map((w) => {
      const kind: "tv" | "movie" = w.media_type === "tv" ? "tv" : "movie";
      return { w, kind, group: (kind === "tv" ? (isTvProgram(w) ? "show" : "tv") : "movie") as SearchWork["group"], tier: roleTier(kind, w.role), pop: w.popularity ?? 0, date: w.release_date || w.first_air_date || null };
    }),
    "roles",
  ).slice(0, ARTIST_WORKS_MAX);
  /* `getTranslits` يقرأ ١٢٠ معرّفاً على الأكثر — فالأعلى ترتيباً (ما يُرى أوّلاً) لا الأصغرُ معرّفاً */
  const translits = needsTranslit(mode)
    ? await getTranslits(rows.slice(0, 120).map((r) => ({ tmdb_id: r.w.id, media_type: r.kind }))).catch(() => new Map<string, string>())
    : new Map<string, string>();
  const works: SearchWork[] = rows.map(({ w, kind, group }) => {
    const name = resolveTmdbTitle(w, mode, translits.get(`${kind}-${w.id}`) ?? null);
    const votes = w.vote_count ?? 0;
    return {
      id: w.id,
      mediaType: kind,
      title: name.primary,
      titleSecondary: name.secondary,
      year: yearOf(w) || null,
      poster: posterUrl(w.poster_path ?? null, "w185"),
      group,
      anime: looksAnime(w),
      role: roleLine(kind, w.role, t),
      rating: votes >= RATING_MIN_VOTES && w.vote_average > 0 ? Math.round(w.vote_average * 10) / 10 : null,
    };
  });
  const counts = { all: works.length, movie: 0, tv: 0 };
  for (const x of works) if (x.group === "movie") counts.movie++;
  else if (x.group === "tv") counts.tv++;
  return { artistId: personId, works, counts };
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
    /* 🆕 T949 — **قائمةُ الحدث من لوبز أوّلاً** (أحمد ١٢ ديسمبر: «قوائم شائعة حط وحده منها من النظام .. حاليا حقت دومزداي»): الوصفةُ
       نفسُها التي تثبّتها في «تناسبك» (`getActiveEventLists`) — فحين ينتهي الحدثُ تسقط من هنا وحدَها، ويأتي التالي بلا تعديل */
    const curated = await getCuratedListIds().catch(() => new Map<string, string>());
    const pins = await getActiveEventLists(curated, locale).catch(() => []);
    const pinCards = pins.length ? await getListCardsByIds(pins.map((p) => p.listId)).catch(() => [] as PublicListCard[]) : [];
    const pinIds = new Set(pinCards.map((c) => c.id));
    const evOf = new Map(pins.map((p) => [p.listId, { poster: p.poster, badge: p.badge }]));
    const withEvent = pinCards.map((c) => {
      const ev = evOf.get(c.id)!;
      return { ...c, posters: ev.poster ? c.posters.filter((x) => x !== ev.poster) : c.posters, event: ev };
    });
    lists = [...withEvent, ...lists.filter((l) => !pinIds.has(l.id))].slice(0, 12);
    return {
      items: [],
      list_cards: lists.map((l) => toLibraryListCard(l, locale)),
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
