import { useEffect, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { AppState } from "react-native";
import { Image } from "expo-image";
import { api, queryClient } from "../api";
import type { SearchPayload, SearchScope, SearchTrendingPayload } from "../contracts";

/** حرفان كالويب (`MIN = 2` في `SearchScreen.tsx`) — «IT» و«٢٤» و«لو» أعمالٌ حقيقيّة */
export const MIN_QUERY = 2;
/** debounce الويب نفسُه (٣٠٠ م.ث) — والحدُّ الخادميّ ٤٠/دقيقة محسوبٌ عليه */
const DEBOUNCE_MS = 300;

/**
 * ====== خطّافُ البحث الواحد — Phase 11-G ======
 *
 * 🔑 **قارئٌ واحدٌ لبابين**: شاشةُ البحث ومنتقي «أضف إلى القائمة» (G4) يقرآن `/api/v1/search`
 * من هنا — تأخيرٌ واحد، مفتاحُ كاشٍ واحد (`search:<scope>:<q>`)، فالبحثُ عن «Dark» في الشاشة ثمّ في
 * المنتقي نداءٌ واحد. **والنتيجةُ السابقةُ تبقى مرسومةً حتى تصل الجديدة** (`keepPreviousData`) — كالويب
 * الذي يُبقي `data` القديمة ويُظهر `loading` وحدَه؛ قائمةٌ تُمحى وتُعاد مع كلِّ حرفٍ ترتجف.
 *
 * 🔑 **الإلغاءُ بالمفتاح لا بـAbortController**: استعلامُ React Query لحرفٍ سابق يبقى في الكاش ولا يُرسم،
 * وهو ما كان `AbortController` يفعله في الويب بنتيجةٍ واحدة — لا حاجةَ لنسخِه.
 */
export function useDebounced(value: string, ms = DEBOUNCE_MS): string {
  const [v, setV] = useState(value);
  useEffect(() => {
    const h = setTimeout(() => setV(value), ms);
    return () => clearTimeout(h);
  }, [value, ms]);
  return v;
}

/* ↪️ T636 — `on`: ألواحُ البحث متجاورةٌ مركّبة (`TabSlide`)، فاللوحُ الذي ليس أمامه ولا يتّجه إليه لا يجلب — كلُّ حرفٍ كان ثلاثَ
   نداءاتٍ على سقف الأربعين في الدقيقة */
/** 🆕 T746 — فلترُ الأعمال: النوعُ واللغاتُ (رموزُ `BROWSE_LANGS`) — يمرّ مع «أعمال» وحدَها */
export type TitleFilter = { kind: "tv" | "movie" | "anime" | null; langs: string[] };
export const NO_FILTER: TitleFilter = { kind: null, langs: [] };

export function useSearch(term: string, scope: SearchScope, on = true, filter: TitleFilter = NO_FILTER) {
  const q = term.trim();
  const enabled = on && q.length >= MIN_QUERY;
  /* 🆕 T929 — `works=1`: «الكل» يعرض أعمالَ الفنان الذي كُتب اسمُه تحت صفّه؛ الخادمُ لا يرسلها لمن لا يطلبها (النسخُ القديمة) */
  const extra = `${filter.kind ? `&kind=${filter.kind}` : ""}${filter.langs.length ? `&lang=${filter.langs.join(",")}` : ""}${scope === "all" ? "&works=1" : ""}`;
  return useQuery({
    queryKey: [`search:${scope}:${q}${extra}`] as const,
    queryFn: async () => (await api<SearchPayload>(`/api/v1/search?q=${encodeURIComponent(q)}&type=${scope}${extra}`)).data,
    enabled,
    /* الويبُ يخزّن دقيقةً في المتصفّح (`max-age=60`) — الرقمُ نفسُه هنا */
    staleTime: 60_000,
    placeholderData: keepPreviousData,
    retry: 0,
  });
}

/**
 * 🆕 «رائج اليوم» — ما تعرضه الشاشةُ قبل أن يُكتب حرف (قرارُ أحمد ٣ أكتوبر ٢٠٢٦).
 *
 * عشرةٌ بترتيب الخادم (`/api/v1/search/trending`، نواةُ صفحة الويب نفسُها). **عشرُ دقائقَ طازجةً** كعمر
 * ردِّ الخادم في الجهاز: الترتيبُ يوميٌّ فلا يُسأل عنه مع كلِّ عودةٍ للتبويب. وبلا إعادةِ محاولة —
 * إن فشل عادت الشاشةُ لنصّ «ابدأ» القديم، ولا تُعلَّق على هيكل.
 */
export const trendingQuery = {
  queryKey: ["search:trending"] as const,
  queryFn: async () => (await api<SearchTrendingPayload>("/api/v1/search/trending")).data.items,
  staleTime: 600_000,
  retry: 0,
};

/**
 * 🆕 D-1263 — **القائمةُ تُجلب قبل أن يُفتح التبويب، ولا تتبدّل تحت العين** (أحمد ٤ أكتوبر: «فيه تأخير خفيف في ظهور
 * الترند… لاكن ما ابغى حركة يظهر القديم ثم تتجدد»). كانت تُطلب لحظةَ تركيب الشاشة، فيُرى الهيكلُ حتى يعود الخادم.
 *
 * 🔑 **الخطّافُ لا يجلب من نفسه إلّا إن لم يكن في الذاكرة شيء** (`refetchOnMount: false`): التجديدُ كلُّه من
 * `refreshTrending` — بعد أن تهدأ الرئيسيّة، وعند عودة التطبيق من الخلفيّة، وعند مغادرة التبويب — وكلُّها لحظاتٌ
 * لا تُرى فيها القائمة. ⚖️ **ولا تُحفظ على القرص**: قائمةُ الأمس تُرسم عند الإقلاع ثمّ تتبدّل، وهو عينُ المرفوض.
 */
export function useTrending() {
  return useQuery({ ...trendingQuery, refetchOnMount: false, refetchOnReconnect: false });
}

/**
 * 🆕 D-1442 — **ما تحت «فنانون/أعضاء/قوائم» قبل الكتابة** (أحمد ١٦ أكتوبر: «إذا ضغطت الفلاتر القائمة تحت تتغيّر بناءً على
 * الفلتر»): يُطلب حين تُختار الرقاقةُ أوّلَ مرّة ويبقى عشرَ دقائق كـ«رائج اليوم». الكلُّ والأعمالُ لا يطلبان شيئاً هنا.
 */
export function useScopedTrending(scope: SearchScope, enabled: boolean) {
  /* ↪️ T751 — «قوائم» خرجت من رقاقات البحث (أحمد ٣ ديسمبر) كما خرجت «نقاشات» قبلها: لا يُطلب لهما شيء */
  /* 🆕 T949 — «قوائم» عادت تبويباً (T934)، فقبل الكتابة «قوائم شائعة» وقائمةُ الحدث من لوبز أوّلها (أحمد ١٢ ديسمبر «٢أ») */
  const pre = scope === "artists" || scope === "members" || scope === "lists";
  return useQuery({
    queryKey: ["search:trending", scope] as const,
    queryFn: async () => (await api<SearchTrendingPayload>(`/api/v1/search/trending?scope=${scope}`)).data,
    enabled: enabled && pre,
    staleTime: 600_000,
    retry: 0,
  });
}

/** التبويبُ ظاهرٌ الآن؟ — الشاشةُ تعلنه (`useFocusEffect`)، والتجديدُ لا يبدأ وهي ظاهرة */
let searchShown = false;
export function trendingShown(on: boolean) {
  searchShown = on;
}

/** يجلب إن غابت أو مضت عشرُ دقائق (`fetchQuery` يحترم `staleTime`)؛ وملصقاتُها معها فتُرسم الصفوفُ بصورها */
export function refreshTrending(): void {
  if (searchShown) return;
  void queryClient
    .fetchQuery(trendingQuery)
    .then((items) => {
      const urls = items.map((r) => r.poster).filter((u): u is string => !!u);
      if (urls.length) void Image.prefetch(urls, "memory-disk");
    })
    .catch(() => {});
}

let warmedTrend = false;
/** مرّةً لكلِّ جلسة، من تسخين الرئيسيّة (`warmDiscoverOnce`): الجلبُ الأوّل، ثمّ مستمعُ العودة من الخلفيّة */
export function warmTrendingOnce(): void {
  if (warmedTrend) return;
  warmedTrend = true;
  refreshTrending();
  AppState.addEventListener("change", (st) => {
    if (st === "active") refreshTrending();
  });
}
