import type { NextRequest } from "next/server";
import { matchesBrowse, personalRails, dateOfResult } from "@/lib/discoverRails";
import { sectionHref } from "@/lib/sections";
import { recoNote } from "@/lib/suggest";
import { getProfile } from "@/lib/data";
import { sanitizeUiState } from "@/lib/uiState";
import { filtersOf } from "@/core/savedFilters";
import { genreIdsOf, parseBrowse, localAxesOnly } from "@/core/browse";
import { permanentMyRows } from "@/core/myRows";
import { getLocale, getWatchRegion } from "@/lib/locale";
import { handle, requireUser, limited } from "@/lib/v1";
import { routeName } from "@/lib/reqTrace";
import { ok } from "@/core/contracts/result";
import { titleOf } from "@/core/media";
import type { SearchResult } from "@/lib/tmdb";
import type { PersonalRailsPayload, CuratedCard } from "@/core/contracts/discover";

/**
 * `GET /api/v1/discover/personal?tab=shows|movies|anime` — «مقترحٌ لك» · صفوفي ·
 * «من فنّانيك» · رقاقاتُ الفلاتر المحفوظة، في ردٍّ واحد (Phase 11-C · C2 · D-955).
 *
 * 🔑 **الوصفةُ وصفةُ `PersonalRails`/`MyRowsRails`/`SavedFiltersHost`** عبر
 * `personalRails` (المصدرُ الواحد). **صفوفي من كوكي `loopz-myrows` نفسِه** — يصل
 * مع `fetch` الأصليّ لأنّ الكوكي مشتركٌ مع الـWebView (D-947). **وسببُ الاقتراح
 * يُصاغ هنا بلغة القارئ** (`recoFrom`/`recoFromGenre`) لا في الشاشة.
 * **`no-store`**: شخصيٌّ ومخلوطٌ عشوائيّاً في كلِّ مرّة كما في الصفحة.
 */
export async function GET(req: NextRequest) {
  return handle(async () => {
    routeName("discover/personal");
    const auth = await requireUser();
    if (!auth.ok) return auth;
    const lim = limited(`v1:discover:personal:${auth.user.id}`, 30, 60_000);
    if (lim) return lim;
    const tabRaw = req.nextUrl.searchParams.get("tab");
    const tab = tabRaw === "movies" ? "movies" : tabRaw === "anime" ? "anime" : "shows";
    const [locale, region, profile] = await Promise.all([getLocale(), getWatchRegion(), getProfile().catch(() => null)]);
    /* D-1304 — صفوفُ هذا التبويب وحدَه؛ 🆕 T724 — دائمةٌ للجميع (`permanentMyRows`) */
    const myRows = permanentMyRows()[tab];
    const r = await personalRails(tab, { locale, region, myRows });
    /* 🆕 D-992 — الفلترُ النشط يرشّح الصفوفَ الشخصيّةَ في مكانها (كما `PersonalRails` في الصفحة):
       بمحاور محلّيّة فقط؛ وسمٌ أو جائزةٌ أو حالةٌ أو موسمٌ تُسكتها كلَّها */
    const sp = req.nextUrl.searchParams;
    const browse = parseBrowse({
      type: tab === "shows" ? "tv" : tab === "anime" ? "all" : "movie",
      g: sp.get("g") ?? undefined,
      lang: sp.get("lang") ?? undefined,
      co: sp.get("co") ?? undefined,
      p: sp.get("p") ?? undefined,
      era: sp.get("era") ?? undefined,
      rate: sp.get("rate") ?? undefined,
      tag: sp.get("tag") ?? undefined,
      award: sp.get("award") ?? undefined,
      st: sp.get("st") ?? undefined,
      se: sp.get("se") ?? undefined,
      std: sp.get("std") ?? undefined,
      len: sp.get("len") ?? undefined,
      cmp: sp.get("cmp") ?? undefined,
      net: sp.get("net") ?? undefined,
    });
    const b = browse.active ? browse : null;
    const silence = !!b && !localAxesOnly(b);
    const ids = b ? genreIdsOf(b, tab === "movies" ? "movie" : "tv") : undefined;
    const keep = (x: SearchResult) => !b || matchesBrowse(x, b, ids);
    if (silence) {
      r.foryou = [];
      r.myrows = [];
      r.artists = [];
    } else if (b) {
      r.foryou = r.foryou.filter((s) => keep(s.result));
      r.myrows = r.myrows.map((m) => ({ ...m, items: m.items.filter(keep) })).filter((m) => m.items.length > 0);
      r.artists = r.artists.filter(keep);
    }
    const card = (x: SearchResult): CuratedCard => ({
      kind: x.media_type === "tv" ? "tv" : "movie",
      id: x.id,
      title: titleOf(x),
      poster_path: x.poster_path,
      vote_average: x.vote_average ?? 0,
      year: dateOfResult(x).slice(0, 4) || null,
      imdb_rating: typeof x.imdb_rating === "number" ? x.imdb_rating : null,
      date: dateOfResult(x) || null,
      backdrop_path: x.backdrop_path ?? null,
    });
    const payload: PersonalRailsPayload = {
      tab,
      foryou: r.foryou.map((s) => ({ ...card(s.result), note: recoNote({ seedTitle: s.seedTitle ?? undefined, tier: s.tier, genreSlug: s.genreSlug }, locale) })),
      myrows: r.myrows.map((m) => ({ key: m.key, title: m.title, items: m.items.map(card), see_all: m.see_all })),
      artists: r.artists.map(card),
      artists_see_all: r.artists.length ? sectionHref("from-artists", "movie") : null,
      filters: profile ? filtersOf(sanitizeUiState(profile.ui_state).filters, tab).map((f) => ({ name: f.name, q: f.q })) : [],
    };
    return ok(payload);
  });
}
