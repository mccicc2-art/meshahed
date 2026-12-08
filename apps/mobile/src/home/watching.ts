import { useQuery } from "@tanstack/react-query";
import { api } from "../api";
import { positionMark, positionPct, positionSourceName } from "@/core/watchPosition";
import type { HomeStoppedMovie, WatchingMoviesPayload } from "../contracts";
import type { CardItem } from "../library/PosterCard";

/**
 * ====== 🆕 T856 — «أفلام أشاهدها»: القائمةُ الواحدةُ لبابَين ======
 *
 * ورقةُ البطاقة المجمّعة في «أكمل المشاهدة» (خالد «١أ») ورفُّ «أشاهدها» في تبويب الأفلام في المكتبة («٢ب») يقرآن القائمةَ نفسَها
 * من `GET /me/watching` — فلا يقول بابٌ ثلاثةً والآخرُ خمسة.
 * 🔑 **المفتاحُ تحت «home»**: كلُّ كتابةٍ تُبطل الرئيسيّةَ (✓ فيلم · «انسَ موضع التوقف» · مزامنةٌ · موضعٌ جديدٌ من جهاز) تُبطله معها
 * بمطابقة البادئة (`invalidateTags`) — بلا وسمٍ جديدٍ يُنسى في كتابةٍ ما.
 * ⚠️ **ويُحفظ على القرص مع عائلة «home»** (`cachePersist`): يُفتح بلا شبكةٍ كالرئيسيّة — فتغييرُ شكل `WatchingMoviesPayload` يرفع
 * `CACHE_SCHEMA` كأيِّ حمولةٍ محفوظة.
 */
export const WATCHING_KEY = ["home", "watching"] as const;

export const fetchWatching = async () => (await api<WatchingMoviesPayload>("/api/v1/me/watching")).data;

/** `seed`: ما تحمله الرئيسيّةُ منها (أحدثُ ثلاثة) — يُرسم فوراً حتى تصل القائمةُ كلُّها */
/** `enabled`: المكتبةُ تبقى مركَّبةً خلف الرئيسيّة — فلا تجلب إلّا وهي ظاهرة، وإلّا جُلبت القائمةُ مع كلِّ ✓ في الرئيسيّة (مراجعةٌ مستقلّة) */
export function useWatchingMovies(enabled: boolean, seed?: HomeStoppedMovie[]) {
  return useQuery({
    queryKey: WATCHING_KEY,
    queryFn: fetchWatching,
    enabled,
    staleTime: 30_000,
    placeholderData: seed?.length ? { items: seed } : undefined,
  });
}

/**
 * ملصقُ الفيلم الواقف: شارةُ موضعه (`stopMark`) والمنصّةُ تحت اسمه (`sub`)، وخيطُه بنسبة ما قُطع (وبلا مدّةٍ لا خيط).
 * `stopOnly`: قد لا يكون في المكتبة — فقائمةُ ضغطه المطوَّل «شاهدته» و«انسَ موضع التوقف» وحدَهما (T822).
 */
export const watchingItem = (m: HomeStoppedMovie, opts: { checkGap?: boolean; group?: string } = {}): CardItem => ({
  key: `wm-${m.id}`,
  kind: "movie",
  id: m.id,
  title: m.title,
  posterPath: m.poster_path,
  progress: positionPct(m.position) ?? 0,
  completed: false,
  dropped: false,
  stopOnly: true,
  stop: {},
  stopMark: positionMark(m.position),
  sub: positionSourceName(m.position.source),
  ...(opts.checkGap ? { checkGap: true } : {}),
  ...(opts.group ? { group: opts.group } : {}),
});
