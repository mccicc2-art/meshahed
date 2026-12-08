import { getFollows, getWatchedMovieIds } from "@/lib/data";
import { myMoviePositions, stoppedMovies, WATCHING_MOVIES_MAX } from "@/lib/watchPositions";
import { handle, requireUser, limited } from "@/lib/v1";
import { ok } from "@/core/contracts/result";
import type { WatchingMoviesPayload } from "@/core/contracts/home";

/**
 * 🆕 T856 — `GET /api/v1/me/watching` — **«أفلام أشاهدها»** (خالد ٨ ديسمبر: «١أ» و«٢ب» ثمّ «نفذ»).
 *
 * كلُّ فيلمٍ له موضعُ توقّفٍ ولم يُشاهَد، الأحدثُ أوّلاً، بمدّة الحفظ كلِّها (لا الثلاثين يوماً التي تحكم بطاقاتِ الرئيسيّة):
 * ورقةُ البطاقة المجمّعة في «أكمل المشاهدة» تعرضها كلَّها، ورفُّ «أشاهدها» في تبويب الأفلام في المكتبة كذلك — مصدرٌ واحدٌ للاثنين.
 * الرئيسيّةُ لا تحملها: كلُّ فيلمٍ نداءُ TMDB (مخبّأ)، والرئيسيّةُ تحتاج العددَ وحده (`continue_movies_total`).
 * الفيلمُ قد لا يكون في مكتبته (شغّله من سيرفره وحسب) — فلا يُقرأ من صفِّ المتابعة. وفشلُ القراءة قائمةٌ فارغة.
 */
/** ما ينتظره الردُّ لأسماء الأفلام وصورها من TMDB — وما تأخّر يحضر في الجلب التالي */
const WATCHING_BUDGET_MS = 6_000;

export async function GET() {
  return handle(async () => {
    const auth = await requireUser();
    if (!auth.ok) return auth;
    const lim = limited(`v1:watching:${auth.user.id}`, 30, 60_000);
    if (lim) return lim;
    const [positions, watched, follows] = await Promise.all([myMoviePositions(), getWatchedMovieIds(), getFollows()]);
    const movies = await stoppedMovies(positions, watched, { max: WATCHING_MOVIES_MAX, days: null, budgetMs: WATCHING_BUDGET_MS });
    /* `followed` كما في الرئيسيّة (T839): ✓ يُدخل الفيلمَ المكتبة، فـ«تراجع» يُخرج ما لم يكن فيها. مكتبةٌ فارغةٌ قد تكون قراءةً فشلت
       (`getFollows` يعيد `[]` عندها) ⇒ «لا يُعرف» لا «ليس فيها» — فلا يُخرَج شيء */
    const followed = new Set(follows.filter((f) => f.media_type === "movie").map((f) => f.tmdb_id));
    const items = movies.map((m) => ({ ...m, ...(follows.length ? { followed: followed.has(m.id) } : {}) }));
    return ok({ items } satisfies WatchingMoviesPayload);
  });
}
