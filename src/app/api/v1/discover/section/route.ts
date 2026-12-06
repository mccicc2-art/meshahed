import type { NextRequest } from "next/server";
import { buildSection, isSectionKey, isSectionMedia, type SectionMedia } from "@/lib/sections";
import { browseToFilter } from "@/lib/smartLists";
import { parseBrowse, parseRailWin } from "@/core/browse";
import { getLocale, getWatchRegion } from "@/lib/locale";
import { dateOfResult } from "@/lib/discoverRails";
import { handle, limited, fail } from "@/lib/v1";
import { routeName } from "@/lib/reqTrace";
import { ok } from "@/core/contracts/result";
import { titleOf } from "@/core/media";
import { attachImdbRatings, withImdbRatings } from "@/lib/omdb";
import type { CuratedCard, SectionPayload } from "@/core/contracts/discover";

const LIMIT = 60;
const MAX_PAGES = 5;
/** 🆕 T810 — سقفُ انتظار تقييمات IMDb: مخزنٌ باردٌ يسأل OMDb عمّا غاب عنه (قد يبلغ ١٢–١٥ث لستّين عملاً، مراجعةُ الوكيل)،
    والقسمُ لا يُحبس عليه — يعود بما وصل، والمخزنُ يمتلئ للفتح التالي */
const IMDB_WAIT_MS = 2500;
const within = <T,>(p: Promise<T>, fallback: T): Promise<T> =>
  Promise.race([p.catch(() => fallback), new Promise<T>((resolve) => setTimeout(() => resolve(fallback), IMDB_WAIT_MS))]);

/**
 * `GET /api/v1/discover/section?s=&m=&pg=&…` — «الكلّ ←» أصليّاً (D-994، Phase 11-C4).
 *
 * **الوصفةُ وصفةُ `discover/[section]/page.tsx` حرفاً**: `browseToFilter` للقاعدة، `buildSection`
 * بحدٍّ أكبر (`LIMIT × pg`)، والنافذةُ `w`. المعاملاتُ هي التي يحملها `see_all` في ردّ الصفّ،
 * فالتطبيقُ يمرّرها كما هي ولا يعرف عن الأقسام شيئاً.
 */
export async function GET(req: NextRequest) {
  return handle(
    async () => {
      routeName("discover/section");
      const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";
      const lim = limited(`v1:discover:section:${ip}`, 60, 60_000);
      if (lim) return lim;
      const sp = req.nextUrl.searchParams;
      const section = sp.get("s") ?? "";
      if (!isSectionKey(section)) return fail("invalid_input", { field: "s" });
      const mRaw = sp.get("m") ?? undefined;
      const media: SectionMedia = isSectionMedia(mRaw) ? mRaw : "movie";
      const params = Object.fromEntries(sp.entries());
      const browse = parseBrowse({ ...params, type: media === "anime" ? "all" : media });
      const [locale, region] = await Promise.all([getLocale(), getWatchRegion()]);
      const { base, genreIds } = await browseToFilter(browse, { media, watchRegion: region });
      const page = Math.min(MAX_PAGES, Math.max(1, Number(sp.get("pg")) || 1));
      const want = LIMIT * page;
      const win = parseRailWin(sp.get("w") ?? undefined);
      const todayStr = new Date().toISOString().slice(0, 10);
      const back30 = new Date();
      back30.setUTCDate(back30.getUTCDate() - 30);
      const winRange = win === "month" ? { from: back30.toISOString().slice(0, 10), to: todayStr } : null;
      /* 🆕 T512 — حالةُ قسم السينما من رابط «الكل» (`cs=soon`) */
      const cinemaState = sp.get("cs") === "soon" ? ("soon" as const) : ("now" as const);
      const rows = await buildSection(section, { media, base, genreIds, active: browse.active, win, winRange, locale, cinemaState }, want);
      /* 🔴 D-1046 (Phase 11-F · F5) — **الردُّ شريحةُ الصفحة لا ما تراكم قبلها**: البنّاءُ يحتاج `want = LIMIT × pg`
         صفّاً ليصل إلى الصفحة (وصفتُه تُعيد الترتيبَ من أوّلها)، **لكنّ الردَّ كان يحمل الصفوفَ كلَّها** — الصفحةُ
         الخامسةُ ٣٠٠ عنصرٍ لأجل ٦٠ جديدة، والتطبيقُ يُسقط المكرَّر. الآن تُقصّ هنا. **التطبيقُ وحدَه ينادي هذا
         المسار** (تحقّقٌ بالبحث)، وإصداراتُه القديمة تُسقط المكرَّر بمفتاحه فتعمل مع الشريحة كما هي. */
      /* 🆕 T810 (مراجعةُ الوكيل) — **«أفضل ١٠» يُرتَّب بتقييم IMDb قبل القصّ كما يرتّبه صفُّه** (`discoverRails`: `withImdbRatings`):
         بِركةُ القسم مرتّبةٌ بالتصويت في TMDB، وصفُّ «اكتشف» يعيد ترتيبها بـIMDb — فلو رُقّمت هنا بترتيب البِركة لكان رقمُ ١
         غيرَ رقمِ ١ في الصفّ. البِركةُ ستّون عملاً (صفحةٌ واحدة) والصفُّ يرى خمسةً وعشرين قبل الحاجز، فقد يختلف عملٌ أو اثنان
         في الذيل، والرأسُ واحد */
      const ordered = section === "top-ten" ? await within(withImdbRatings(rows), rows) : rows;
      const slice = ordered.slice(LIMIT * (page - 1));
      /* 🆕 T810 (أحمد ٦ ديسمبر «حط تقييم IMDB» · «أ») — **تقييمُ IMDb على كلِّ بطاقة كما في صفّ «اكتشف»**: «الأكثر شعبية» كان
         يصل بلا رقم فتغيب الشارة. يُلحق **بلا إعادة ترتيب** (`attachImdbRatings`: ترتيبُ الشعبيّة معناها) وللشريحة وحدَها —
         من المخزن، وما غاب عنه وحدَه يُسأل عنه، وبسقف انتظار. رقمٌ غائبٌ خيرٌ من قسمٍ لا يُفتح */
      const fresh = slice.some((r) => typeof r.imdb_rating !== "number") ? await within(attachImdbRatings(slice), slice) : slice;
      const items: CuratedCard[] = fresh
        .filter((r) => r.media_type === "tv" || r.media_type === "movie")
        .map((r) => ({
          kind: r.media_type === "tv" ? "tv" : "movie",
          id: r.id,
          title: titleOf(r),
          poster_path: r.poster_path,
          vote_average: r.vote_average ?? 0,
          year: dateOfResult(r).slice(0, 4) || null,
          imdb_rating: typeof r.imdb_rating === "number" ? r.imdb_rating : null,
          date: dateOfResult(r) || null,
          backdrop_path: r.backdrop_path ?? null,
        }));
      const payload: SectionPayload = {
        section,
        media,
        page,
        /* 🆕 T810 («أ»: الأرقامُ في المرتَّب وحدَه) — أفضل ١٠ وأفضل ٢٥/٥٠ كما يقرّر صفُّهما في «اكتشف» (`ranked`)؛
           و«الأكثر شعبية» بلا أرقام: ترتيبُها يتبدّل كلَّ ساعة، والرقمُ يعِد بثباتٍ ليس فيها */
        ranked: section === "top-ten" || section === "top-25",
        /* كما في الصفحة: صفحةٌ تالية إن بقي نصفُ الحدّ على الأقلّ ولم نبلغ السقف */
        /* «أفضل ١٠» صفحةٌ واحدة (بِركتُه ستّون): كان يقول «المزيد» فيطلب التطبيقُ صفحةً ثانيةً تُبنى كلُّها وتعود فارغة */
        has_more: section !== "top-ten" && page < MAX_PAGES && rows.length - LIMIT * (page - 1) >= LIMIT / 2,
        items,
      };
      return ok(payload);
    },
    { cacheControl: "private, max-age=300" },
  );
}
