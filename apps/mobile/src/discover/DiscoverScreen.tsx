import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { EMPTY_LISTS_FILTER, listsFilterActive, type ListsFilterQuery } from "@/core/contracts/discover";
import { ListsFilterSheet } from "./ListsFilterSheet";
import { ActivityIndicator, BackHandler, FlatList, Platform, Pressable, ScrollView, View, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { ReadingRow } from "../ReadingRow";
import { afterInteractions } from "../afterInteractions";
import { Image } from "expo-image";
import { IOS_RTL, railGrow, useRtlRailPin } from "../rtlRailPin";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { useRefetchOnFocus } from "../useRefetchOnFocus";
import { useBootRoot } from "../bootRoot";
import { useIsFetching, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError, qk, write, queryClient } from "../api";
import { session } from "../session";
import { takeDiscoverAim } from "./aim";
import { prefetchLibrary } from "../library/LibraryScreen";
import { prefetchCommunity } from "../community/CommunityScreen";
import { useApp } from "../state";
import { shell } from "../shell";
import { nativeListId } from "../list/route";
import { PageWash, Text, type ToastTone } from "../ui";
import { Icon } from "../icons";
import { RailCard, RAIL_CARD_W, type LibMark } from "./RailCard";
import { CinemaRail, cinemaQuery } from "../cinema/CinemaRail";
import { posterFor } from "../poster";
import { HoldHost, ToastHost, type HoldHostRef, type ToastHostRef } from "../HoldHost";
import { CardStoreContext, createCardStore } from "../cardStore";
import { toWatchState, useCardActs } from "../cardActs";
import type { CardAnchor, CardItem } from "../library/PosterCard";
import { Chip } from "../library/Chip";
import { ListsRails, listsQuery } from "./ListsRails";
import { TrailersRail, trailersQuery, thumbOf } from "./TrailersRail";
import { warmTrendingOnce } from "../search/useSearch";
import { FilterSheet, providersQuery } from "./FilterSheet";
import { HeaderEdges } from "../HeaderEnd";
import { haptic } from "../haptics";
import { controlSize } from "../theme";
import { NameSheet } from "./NameSheet";
import { afterPaint, coldStartVoid, mark, span, tabLanded } from "../perfMarks";
import { usePullRefresh } from "../pullRefresh";
import { scrollJank } from "../scrollJank";
import { dismissed, useDismissed } from "./dismissed";
import { railsHiddenFor, type RailKey } from "@/core/railPrefs";
import { sectionToRuleType } from "@/core/smartListKeys";
import { axisValueLabel, browseActive, browseFromQuery, browseQuery, EMPTY_BROWSE, type AxisKey, type BrowseState } from "./browseState";
import { takeDiscoverEdit, type SmartEdit } from "./aim";
import { TabSlide, tabSwipeBlocksPress, useTabAim } from "../TabSlide";
import { useTabTrack } from "../TabUnderline";
import { ChromeTop, useChromeHide } from "../ChromeHide";
import { useTourAnchor } from "../tour/anchors";
import { tourStore } from "../tour/store";
import { OneTimeHint } from "../library/OneTimeHint";
import { useHintTurn } from "../library/useHintTurn";
import { libraryQuery } from "../library/LibraryScreen";
import { navHeight } from "../BottomNav";
import { DockLink } from "../navDock";
import { regionName } from "@/core/region";
import type { CuratedCard, CuratedRailKey, CuratedRailPayload, CuratedTab, LibraryPayload, PersonalRailsPayload, SavedFilterBody, SavedFilterResult, SmartListBody, SmartRuleBody, DiscoverViewPayload } from "../contracts";
import { openProfile, profileHandleOf } from "../member/open";
import { tp } from "../layout";

/**
 * ====== «اكتشف» أصليّةً — Phase 11-C · C1 (D-955) ======
 *
 * 🔑 **الشكلُ شكلُ الصفحة** (`news/page.tsx`): ترويسةٌ ٦٤ وشريطُ تبويباتٍ
 * (segmented) ثمّ صفوفٌ منسَّقةٌ تُقرأ بالتمرير — في السينما · الأكثرُ شعبيّة ·
 * أفضلُ ١٠ · أفضلُ ٢٥ هذي السنة · القادمُ قريباً — **كلُّ صفٍّ نداءٌ مستقلٌّ
 * يُرسم حين يصل** (`/api/v1/discover/rail`)، وهو ما تفعله الصفحةُ بـ`Suspense`.
 * **والوصفةُ وصفةُ الصفحة حرفاً** (`src/lib/discoverRails.ts` — مصدرٌ واحد).
 *
 * ⚖️ **حدودُ C1–C3 معلَنة** (خطّة 11-C §٢): التبويباتُ الأربعةُ أصليّةٌ — مسلسلات/
 * أفلام/أنمي بصفوفها المنسَّقة والشخصيّة (`/api/v1/discover/rail` · `/personal`)،
 * والقوائمُ بموجتها (`/api/v1/discover/lists`، `ListsRails`)؛ **ورقةُ الفلاتر
 * (`/news?tab=&filters=1` تفتحها من أوّل رسمة) والتريلراتُ و«عرض الكلّ» وصفحةُ
 * القائمة أبوابٌ ويبيّة** بالرجوع إلى هذه الشاشة (D-949/D-951). **ولا نموذجَ
 * فلاترَ ثانياً** (D-145).
 *
 * 🔑 **حالةُ «عندك» من كاش المكتبة** (`me:library`) — الخريطةُ في الذاكرة لا
 * نداءٌ لكلِّ بطاقة (D-322)، وهي نفسُها التي تملؤها شاشةُ المكتبة.
 */
type Tab = "shows" | "movies" | "anime" | "lists";
const HEADER_H = 64;
/* 🆕 T726 — حشوةُ الصفحة ٣٦ على الآيباد كما في التصاميم المعتمدة (لا عمودَ ضيّقٌ وفراغان)، والجوالُ ١٦ كما هو */
const PAGE_PAD = tp(16, 36);
/** تلميحاتُ «اكتشف» بترتيب ظهورها — واحدةٌ في الزيارة (`useHintTurn`) */
const DISCOVER_HINTS = ["library-hold", "swipe-tabs"] as const;
const GAP = 12;
/** 🆕 T806 — مرجعٌ ثابتٌ للقائمة الفارغة قبل وصول المنصّات (لا مصفوفةً جديدةً كلَّ رسمة) */
const NO_PROVIDERS: { id: number; name: string }[] = [];
/* D-965 — موضعُ التمرير لكلِّ تبويب: الجارُ المسلَّح يُرسم بموضعه هو */
const memory: { tab: Tab; y: Partial<Record<Tab, number>> } = { tab: "shows", y: {} };

/**
 * 🆕 D-1003 — **تسخينُ «اكتشف» قبل فتحها** (بلاغُ أحمد: «بطء في اكتشف أوّل ما تدخل»):
 * الغلافُ يناديها حين تجهز الجلسةُ والويبُ يحمّل الرئيسيّة — فتصل الشاشةُ إلى كاش
 * `react-query` مملوءاً بصفوف التبويب الذي سيُفتح (الشخصيّ + الأربعة/الخمسة المنسَّقة +
 * تفضيلاتُ العرض). المفاتيحُ مفاتيحُ `Rail`/`DiscoverPane` حرفاً فلا نداءَ يتكرّر.
 */

export function prefetchDiscover(): void {
  const tab = memory.tab === "lists" ? "shows" : memory.tab;
  void queryClient.prefetchQuery({ queryKey: ["discover:view"] as const, queryFn: async () => (await api<DiscoverViewPayload>("/api/v1/discover/view")).data, staleTime: 5 * 60_000 });
  /* 🆕 D-1248 — **وملصقاتُ «مقترحٌ لك» الأولى مع حمولتها** (تسجيلُ أحمد ٣ أكتوبر، بعد انتظار ١١ث: «اكتشف» كاملةٌ من أوّل
     إطار إلّا هذا الصفّ — صناديقُ فارغةٌ إطاراً ثمّ تمتلئ؛ ومصغّرةُ التريلر المسخَّنةُ أدناه حاضرة). الصورُ لا تُحمَّل
     والشاشةُ مركَّبةٌ مخفيّة، فتُجلب إلى الكاش هنا بالرابط الذي ترسمه البطاقةُ حرفاً (`posterFor` بعرض `RAIL_CARD_W`). */
  void queryClient
    .fetchQuery({
      queryKey: ["discover:personal", tab, ""] as const,
      queryFn: async () => (await api<PersonalRailsPayload>(`/api/v1/discover/personal?tab=${tab}`)).data,
      staleTime: 5 * 60_000,
    })
    .then((d) => {
      const urls = (d?.foryou ?? []).slice(0, 4).map((c) => posterFor(c.poster_path, RAIL_CARD_W)).filter((u): u is string => !!u);
      if (urls.length) void Image.prefetch(urls, "memory-disk");
    })
    .catch(() => {});
  for (const key of RAILS[tab]) {
    /* T512 — صفُّ سينما الأفلام صار قسمَ `CinemaRail` بنداءٍ واحد (`/api/v1/cinema`): يُسخَّن هو لا الصفُّ القديم */
    if (tab === "movies" && key === "cinemas") {
      void queryClient.prefetchQuery(cinemaQuery);
      continue;
    }
    void queryClient.prefetchQuery({
      queryKey: ["discover:rail", tab, key, ""] as const,
      queryFn: async () => (await api<CuratedRailPayload>(`/api/v1/discover/rail?tab=${tab}&key=${key}`)).data,
      staleTime: 10 * 60_000,
    });
  }
  /* 🆕 D-1085 — **والتريلراتُ و«قوائم» أيضاً** (بلاغُ أحمد بتسجيل على 1.11.8: «أوّل ما أدخل اكتشف يتأخّر
     ظهور الفيديو، وقوائم كذلك»): كانا خارج التسخين، فيبدأ طلبُهما عند فتح الشاشة — والتريلراتُ أبطأُ
     صفوفها (TMDB لكلِّ عمل) فظهرت بعد ~٧ث. ومصغّرةُ أوّل تريلرين تُجلب إلى كاش الصور فتُرسم البطاقةُ
     فوراً ويركب المشغّلُ فوقها كما كان (D-987) — لا تغييرَ في عمل المشغّل نفسِه. */
  /* 🆕 D-1486 — **والتريلراتُ لا تُسخَّن بلا رمزٍ صالح** (تسجيلُ أحمد ٢٠ أكتوبر: صفُّ الأفلام والمسلسلات غائبٌ والأنمي حاضر):
     تسخينٌ سبق الرمزَ وصل الخادمَ ضيفاً، فعادت قائمةٌ فارغةٌ ناجحةٌ حُفظت في ملفّ الكاش أيّاماً. الخادمُ صار يردّه «غير مسجّل»
     أيضاً — وهذا حزامُ الجهاز: بلا رمزٍ يجلبه الصفُّ نفسُه حين يُفتح، وبالرمز. */
  if (session.has())
    void queryClient
      .fetchQuery(trailersQuery(tab))
      .then((d) => {
        const urls = (d?.items ?? []).slice(0, 2).map(thumbOf);
        if (urls.length) void Image.prefetch(urls, "memory-disk");
      })
      .catch(() => {});
  void queryClient.prefetchQuery(listsQuery);
}

/** D-1085 — تسخينٌ واحدٌ لكلِّ جلسةٍ من الرئيسيّة، بعد أن تهدأ — لا مع أوّل رسمةٍ لها.
    D-1092 — والمكتبةُ معها (تسجيلُ أحمد على 1.11.9: المكتبةُ فارغةٌ ٣ث أوّلَ فتح): طلبٌ واحد
    `me/library`، **قبل** صفوف «اكتشف» التسعة لا بعدها — أقربُ خانةٍ للإبهام تُسخَّن أوّلاً. */
let warmed = false;
export function warmDiscoverOnce(): void {
  if (warmed) return;
  warmed = true;
  afterInteractions(() => {
    setTimeout(() => {
      prefetchLibrary();
      prefetchDiscover();
      /* 🆕 D-1263 — و«رائج اليوم» في البحث: طلبٌ واحدٌ خفيف، فيجده التبويبُ جاهزاً من أوّل إطار */
      warmTrendingOnce();
      /* 🆕 T339 — **والمجتمعُ أخيراً** (أحمد ٦ نوفمبر بتسجيل: «أوّل مرّة أدخل المجتمع يكون بطيء» — بعد تغيير اللغة وأوّلَ فتحٍ للتطبيق):
         `prefetchCommunity` كُتبت ولم يُنادِها أحد، فكان أوّلُ دخولٍ يجلب الحمولةَ كلَّها تحت الإصبع (`community.open` بلا كاشٍ ٣٫٤ث
         وسيطاً). طلبٌ واحدٌ بمفتاح الشاشة نفسِه (≈١٠٨ ك.ب) في كلِّ جلسة — آخرَ الأربعة لأنّه أثقلُها، فلا يزاحم ما هو أقربُ للإبهام */
      prefetchCommunity();
    }, 1500);
  });
}

/** ترتيبُ الصفوف كما في `CuratedRails` للحالة الافتراضيّة */
const RAILS: Record<CuratedTab, CuratedRailKey[]> = {
  movies: ["cinemas", "popular", "top10-movie", "top50-movie", "soon"],
  shows: ["popular", "top10-tv", "top50-tv", "soon"],
  /* ترتيبُ `AnimeRails` حرفاً — و«يُعرض الآن» خرج منه (D-1217)، و«أفضل ٥٠» بصفَّيه (D-1283) */
  anime: ["cinemas", "popular", "top10-movie", "top10-tv", "soon"],
};
/**
 * 🆕 D-1283 — **رأسُ العمود العامّ**: «السينما» و«الأكثر شهرة» يسبقان صفوفَك (ترتيبُ أحمد،
 * ٥ أكتوبر: اخترناه لك · [السينما] · الأكثر شهرة · Row 1–3 · ثمّ الباقي). الباقي ما سواهما.
 */
const HEAD: readonly CuratedRailKey[] = ["cinemas", "popular"];
/** D-1284 — وما يسبق «من فنّانيك» من الرأس: «السينما» وحدَها (حكمُ D-735 عاد بنصّه) */
const BEFORE_ARTISTS: readonly CuratedRailKey[] = ["cinemas"];

export function DiscoverScreen() {
  const { t, tokens, locale } = useApp();
  const router = useRouter();
  const qc = useQueryClient();
  const insets = useSafeAreaInsets();
  const ar = locale !== "en";
  const navH = navHeight(insets.bottom);
  const [tab, setTab] = useState<Tab>(memory.tab);
  useEffect(() => {
    memory.tab = tab;
  }, [tab]);
  /* F0 (D-1024) — `discover.open`: من تركيب الشاشة إلى وصول آخر صفٍّ منسَّقٍ في تبويب الفتح.
     و«اكتشف» فُتحت أوّلاً ⇒ الإقلاعُ البارد ليس «إلى المكتبة» فلا يُسجَّل باسمها. */
  const [openTab] = useState<Tab>(memory.tab);
  /* K3 — «وصلتُ» عند كلِّ ظهورٍ للتبويب الثابت، والشائخُ من صفوفه يُجدَّد */
  useFocusEffect(useCallback(() => tabLanded("news"), []));
  /* 🆕 D-1352 — تبويبٌ طُلب من خارج الشاشة (`aimDiscoverTab`) يُؤخذ عند الظهور، مرّةً */
  useFocusEffect(
    useCallback(() => {
      const next = takeDiscoverAim();
      if (next) setTab(next);
    }, []),
  );
  /* 🆕 «لا ويب في التطبيق» ٣ — قائمةٌ ذكيّةٌ من الكتالوج تُعدَّل هنا: تبويبُ شرطها وفلاترُه ووضعُ التعديل («حدِّث» بدل «قائمة ذكيّة»).
     النوعُ إلى التبويب عكسُ `sectionToRuleType`: `movie` أفلام · `tv` مسلسلات · `all` أنمي (التبويبُ الوحيدُ الذي يكتبه) */
  const [smartEdit, setSmartEdit] = useState<SmartEdit | null>(null);
  useFocusEffect(
    useCallback(() => {
      const e = takeDiscoverEdit();
      if (!e) return;
      const { type, ...rest } = e.rule;
      setTab(type === "movie" ? "movies" : type === "tv" ? "shows" : "anime");
      setBrowse(browseFromQuery(new URLSearchParams(rest).toString()));
      setSmartEdit(e);
    }, []),
  );
  useRefetchOnFocus(["discover:"]);
  const [openCached] = useState(() => qc.getQueryCache().findAll({ queryKey: ["discover:rail", memory.tab] }).some((q) => q.state.data !== undefined));
  const [endOpen] = useState(() => {
    coldStartVoid();
    /* 🆕 1.12.7 — `cached` كأخواتها (`messages.open` · `thread.open`): ١ إن كان في الكاش صفٌّ لتبويب الفتح لحظةَ التركيب. العلامةُ
       تنتهي حين يهدأ **كلُّ** جلبٍ لصفوفه — ومع الكاش ترى العينُ الصفوفَ من أوّل إطارٍ والجلبُ تجديدٌ خلفها؛ بلا هذا الوسم
       يختلط الفتحُ البارد (شبكةٌ ورمزٌ وTMDB) بالدافئ في رقمٍ واحد (p50 ٣٨٨ms · p95 ~٥ث في 1.12.6). */
    return span("discover.open", { tab: memory.tab, cached: openCached ? 1 : 0 });
  });
  /* 🆕 المهمّة ٣١٩ (تقييمُ ٥ نوفمبر ٣أ) — **`discover.open` تجديدٌ خلف ما تراه العين، لا ما تراه**: عيّناتُ الآيفون الظاهرةُ بين ٤ و٢٠ثانية
     جاءت في دفعاتٍ دخل فيها المستخدمُ «اكتشف» في ٥٨–١١٦ms من الكاش. فعلامتان: `discover.paint` من التركيب إلى أوّل إطارٍ فيه صفّ
     (ما تراه العين)، و`discover.open` كما كانت ومعها `away` — كم كان التبويبُ غيرَ ظاهرٍ في أثنائها (من غادر قبل أن ينتهي التجديد،
     أو المركَّبُ مسبقاً قبل أوّل زيارة). الاسمُ القديمُ باقٍ كي لا ينقطع خطُّه في السجلّ. قياسٌ لا يغيّر شيئاً */
  const [mountAt] = useState(() => performance.now());
  const away = useRef({ ms: 0, since: mountAt as number | null });
  useFocusEffect(
    useCallback(() => {
      const a = away.current;
      if (a.since !== null) a.ms += performance.now() - a.since;
      a.since = null;
      return () => {
        away.current.since = performance.now();
      };
    }, []),
  );
  const awayNow = useCallback(() => {
    const a = away.current;
    return Math.round(a.ms + (a.since !== null ? performance.now() - a.since : 0));
  }, []);
  const finishOpen = useCallback(() => endOpen({ away: awayNow() }), [endOpen, awayNow]);
  const painted = useRef(false);
  const onPaint = useCallback(() => {
    if (painted.current) return;
    painted.current = true;
    afterPaint(() => mark("discover.paint", performance.now() - mountAt, { tab: openTab, cached: openCached ? 1 : 0, away: awayNow() }));
  }, [mountAt, openTab, openCached, awayNow]);

  const back = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace("/web");
  }, [router]);
  /* D-1078 — جذرٌ وُلد من الإقلاع: رجوعُ النظام إلى الرئيسيّة الأصليّة، لا يكشف رئيسيّةَ الويب تحته */
  const { switchTo, bootBack } = useBootRoot();
  /* K3 — الرجوعُ للتبويب الظاهر وحدَه (الجذورُ مركَّبةٌ معاً) */
  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== "android") return;
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        if (bootBack("/discover")) return true;
        back();
        return true;
      });
      return () => sub.remove();
    }, [back, bootBack]),
  );

  /* الخروجُ إلى صفحةٍ ويبيّة — الشاشةُ تبقى حتّى تصل (D-951) وتعود إليها (D-949) */
  const [leaving, setLeaving] = useState(false);
  const leaveTo = useCallback(
    (path: string) => {
      /* 🆕 11-N · N1 — ملفُّ الشخص أصليٌّ: رابطُه لا يفتح الويب (`member/open.ts`) */
      { const who = profileHandleOf(path); if (who) return openProfile(router, who, "discover"); }
      if (leaving) return;
      /* D-1036 — صفحةُ القائمة أصليّةٌ الآن: دفعٌ في المكدّس لا بابٌ ويبيّ، والشاشةُ تبقى تحتها (نهجُ D-956).
         القرارُ هنا لا في كلِّ منادٍ — كلُّ من يفتح قائمةً يمرّ من هذا الباب */
      const listId = nativeListId(path);
      if (listId) {
        router.push({ pathname: "/list/[id]", params: { id: listId, from: "discover" } });
        return;
      }
      setLeaving(true);
      void shell.open(path, { returnTo: "discover" }).then((layered) => {
        setLeaving(false);
        /* 🆕 K3b — ظهرت طبقةً ⇒ هذه الشاشةُ تبقى تحتها كما هي (لا نزعَ ولا بناء) */
        if (!layered) back();
      });
    },
    [leaving, back, router],
  );
  /* D-958 — خطأُ «مكتبتي» من صفّ التريلرات: مضيفُ الإشعار الواحد كما في المكتبة */
  /* ⚖️ D-1028 (F4) — الإشعارُ في مضيفه (`ToastHost`) لا في حالة الشاشة؛ و`setToast` ثابتةُ المرجع */
  const toastHost = useRef<ToastHostRef>(null);
  /* D-1326 — النغمةُ تُعلَن حيث يُعرف المعنى: نجاحٌ أخضر · معلومةٌ محايدة · والغائبُ خطأٌ كما كان */
  const setToast = useCallback((text: string, tone?: ToastTone) => toastHost.current?.say(text, undefined, undefined, tone), []);
  /**
   * 🆕 D-1047 (Phase 11-F · F5) — **حذفٌ بلا تأكيدٍ يحتاج «تراجع»** (دَينٌ معلَنٌ في `05`: «حذفُ فلترٍ محفوظ بضغطةٍ
   * مطوّلة بلا تأكيدٍ ولا تراجع»). الحذفُ يُرى فوراً، **والكتابةُ تُؤجَّل أربعَ ثوانٍ** يعرض فيها الإشعارُ «تراجع»:
   * الضغطُ يعيد ما حُذف ولا يصل الخادمَ شيء؛ وانقضاءُ المهلة يكتب. **ما عُلِّق لا يضيع**: حذفٌ ثانٍ، أو مغادرةُ
   * الشاشة، يكتبان المعلَّقَ فوراً — «تراجع» يؤخّر الكتابةَ ولا يُسقطها.
   */
  const pending = useRef<{ id: ReturnType<typeof setTimeout>; commit: () => void } | null>(null);
  const flushPending = useCallback(() => {
    const p = pending.current;
    if (!p) return;
    pending.current = null;
    clearTimeout(p.id);
    p.commit();
  }, []);
  const undoable = useCallback(
    (text: string, commit: () => void, undo: () => void) => {
      flushPending();
      const id = setTimeout(flushPending, 4000);
      pending.current = { id, commit };
      toastHost.current?.say(
        text,
        {
          label: t.undoWatched,
          onPress: () => {
            if (pending.current?.id !== id) return;
            clearTimeout(id);
            pending.current = null;
            undo();
          },
        },
        4000,
        "info",
      );
    },
    [flushPending, t],
  );
  useEffect(() => flushPending, [flushPending]);

  const onError = useCallback(
    (e: unknown) => {
      const key = e instanceof ApiError ? e.error.message_key : "apiInternal";
      const msg = (t as unknown as Record<string, unknown>)[key];
      setToast(typeof msg === "string" ? msg : t.apiInternal);
    },
    [t, setToast],
  );
  /* D-956 — صفحةُ العمل أصليّةٌ: دفعٌ في المكدّس، و«اكتشف» تبقى تحتها */
  const openCard = useCallback((c: CuratedCard) => {
    if (tabSwipeBlocksPress()) return; // D-1497 — لا يُفتح ما تحت إصبعٍ أنهى سحبةً بين التبويبات
    router.push({ pathname: "/title/[kind]/[id]", params: { kind: c.kind, id: String(c.id), from: "discover" } });
  }, [router]);

  /* «عندك» — خريطةٌ من كاش المكتبة نفسِه (المفتاحُ والجالبُ كما في `LibraryScreen`) */
  const lib = useQuery({
    queryKey: qk.tag("me:library"),
    queryFn: async () => (await api<LibraryPayload>("/api/v1/me/library")).data,
    staleTime: 60_000,
  });
  const marks = useMemo(() => {
    const m = new Map<string, LibMark>();
    for (const x of lib.data?.items ?? []) {
      const aired = x.aired;
      const watched = Math.min(x.watched, aired || Infinity);
      const done = x.status === "completed";
      const progress = x.kind === "tv" ? (aired > 0 ? Math.round((watched / aired) * 100) : 0) : done ? 100 : 0;
      m.set(`${x.kind}-${x.id}`, { saved: x.status === "unstarted", progress, completed: done, dropped: x.status === "dropped" });
    }
    return m;
  }, [lib.data]);

  /**
   * 🆕 D-978 — **الضغطُ المطوَّل على أيّ بطاقةٍ في «اكتشف»** (بلاغُ أحمد بلقطة: «في
   * الويب إذا ضغطت مطوّلاً تظهر خيارات، في الأصليّة لا تظهر»): `HoldMenu` المكتبةِ
   * نفسُها بصفوف `PosterHold` الويب — للمشاهدة · شاهدته كلّه · تعليقك · غير مهتمّ.
   * **الحالةُ تفاؤليّة**: الخيطُ يتبدّل تحت الإصبع من طبقةٍ فوق كاش المكتبة
   * (`overrides`)، والكتابةُ تُبطل `me:library` فتحلّ الحقيقةُ محلّ التفاؤل. «غير
   * مهتمّ» يُخفي البطاقةَ فوراً (`hidden`) ويكتب في `dismissed_titles` عبر
   * `/api/v1/track/dismiss`، ولا يُعرض في هذه الجلسة بعدها.
   */
  /**
   * 🆕 D-992 (Phase 11-C4) — **الفلترُ أصليٌّ وينزلق مع التبويبات**: حالةٌ واحدة كما في رابط
   * الويب (`browseState`)، تُفتح ورقتُها من الرأس وتُطبَّق دفعةً واحدة، والصفوفُ تطلب
   * `/api/v1/discover/{rail,personal}` بالمعاملات نفسِها فتعود مفلترة. رقاقاتُ الفلاتر
   * المحفوظة تطبّق `q` هنا بدل أن تفتح الويب.
   */
  const [browse, setBrowse] = useState<BrowseState>(EMPTY_BROWSE);
  const [sheet, setSheet] = useState(false);
  /* 🆕 T934 — تصفيةُ «القوائم»: حالتُها وورقتُها مستقلّتان عن فلتر الأعمال (محاورُ أخرى تماماً) */
  const [listsFilter, setListsFilter] = useState<ListsFilterQuery>(EMPTY_LISTS_FILTER);
  const [listsSheet, setListsSheet] = useState(false);
  /* ثابتةٌ (مراجعةُ الوكيل): دالّةٌ جديدةٌ في كلِّ رسمةٍ كانت تكسر `memo` الألواح كلِّها (D-1219) */
  const clearListsFilter = useCallback(() => setListsFilter(EMPTY_LISTS_FILTER), []);
  /* D-994 ⇒ ⚖️ D-1046 (F5): «الكلّ ←» كانت ورقةً سفليّةً بزرّ «المزيد»؛ صارت **شاشةً كاملة** تُدفع فوق «اكتشف»
     بتمريرٍ لا نهائيّ (`SectionScreen`). `see_all` يحمل `/discover/<s>?m=…` فيُحوَّل إلى استعلام القسم كما كان */
  const openAll = useCallback(
    (title: string, path: string) => {
      const m = /^\/discover\/([^/?]+)\??(.*)$/.exec(path);
      if (!m) return;
      const p = new URLSearchParams(m[2] ?? "");
      p.set("s", m[1]);
      router.push({ pathname: "/section", params: { title, query: p.toString(), path } });
    },
    [router],
  );
  const bq = browseQuery(browse);
  /* ⚖️ D-1028 (F4) — `held`/`busy`/`overrides` خرجت من جذر الشاشة: القائمةُ في `HoldHost`، والإطارُ
     الذهبيُّ والخيطُ التفاؤليُّ في `cardStore` تقرؤهما **البطاقةُ المعنيّةُ وحدَها**. كانت ضغطةٌ
     مطوّلةٌ تعيد رسمَ الجذر فاللوح فكلِّ صفّ. المنطقُ نفسُه حرفاً: تفاؤلٌ ثمّ كتابةٌ ثمّ تراجعٌ عند الفشل. */
  const [store] = useState(createCardStore);
  useEffect(() => store.setBase(marks), [store, marks]);
  const holdHost = useRef<HoldHostRef<CuratedCard>>(null);
  /* D-1053 — المخفيُّ في الجلسة مخزنٌ تشترك فيه «اكتشف» و«الكلّ ←» */
  const hidden = useDismissed();
  const hold = useCallback((card: CuratedCard, anchor: CardAnchor) => holdHost.current?.open(card, anchor), []);
  const onHeld = useCallback((c: CuratedCard | null) => store.setHeld(c ? `${c.kind}-${c.id}` : null), [store]);
  /* D-1036 — الأفعالُ نفسُها صارت في `useCardActs` (تقرؤها صفحةُ القائمة الأصليّة أيضاً) */
  const onDismiss = useCallback(
    (key: string, hide: boolean) => {
      if (hide) dismissed.add(key);
      else dismissed.restore(key);
      if (hide) setToast(t.dismissedToast, "info");
    },
    [t, setToast],
  );
  const act = useCardActs<CuratedCard>(store, { onReview: openCard, onError, onDismiss, say: setToast });
  /** بطاقةُ القائمة بشكل `CardItem` — الحقولُ التي تقرؤها `HoldMenu` وحدَها؛ تُحسب لحظةَ الفتح */
  const heldItemOf = useCallback(
    (c: CuratedCard): CardItem => {
      const m = store.mark(`${c.kind}-${c.id}`);
      return { key: `${c.kind}-${c.id}`, kind: c.kind, id: c.id, title: c.title, posterPath: c.poster_path, progress: m?.progress ?? 0, completed: !!m?.completed, dropped: !!m?.dropped };
    },
    [store],
  );
  const toWatchOf = useCallback((c: CuratedCard) => toWatchState(store.mark(`${c.kind}-${c.id}`)), [store]);

  /* D-953 → ⚖️ D-961: السحبُ صار انزلاقاً — الإيماءةُ والعتباتُ انتقلت إلى
     `TabSlide` (مصنعٌ واحدٌ تقرؤه المكتبةُ و«اكتشف»)، **والترتيبُ هنا لأنّه
     ترتيبُ هذه الشاشة.** */
  /**
   * 🆕 D-997 — **تفضيلاتُ «عرض»** من `/api/v1/discover/view` (كوكيُّ الويب نفسُه): ترتيبُ
   * التبويبات وإظهارُها يحكمان الشريطَ والانزلاق؛ الصفوفُ المخفيّة تُطوى في اللوح؛ صفوفُك
   * تصل ضمن `personal.myrows`. 🆕 T724 — **القراءةُ هنا والكتابةُ في «تخصيص»** (تبويبُ «اكتشف»): خرج لوحُ «عرض» من ورقة
   * التصفية، فهذه الشاشةُ لا تكتب تفضيلاً بعد اليوم — و«تخصيص» يُبطل هذا المفتاحَ بعد الحفظ.
   */
  const viewQ = useQuery({
    queryKey: ["discover:view"] as const,
    queryFn: async () => (await api<DiscoverViewPayload>("/api/v1/discover/view")).data,
    staleTime: 5 * 60_000,
  });
  const view = viewQ.data ?? null;
  const ALL_TABS: Tab[] = ["shows", "movies", "anime", "lists"];
  const tabsOrder: Tab[] = useMemo(() => {
    const prefs = view?.tabs ?? [];
    const ordered = prefs.filter((p) => !p.hidden && (ALL_TABS as string[]).includes(p.key)).map((p) => p.key as Tab);
    return ordered.length ? ordered : ALL_TABS;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);
  const hiddenRails = useMemo(() => new Set(view?.hidden_rails ?? []), [view]);
  /* تبويبٌ أُخفي وأنت فيه: الانتقالُ إلى أوّل ظاهرٍ (كما يفعل الويب بإعادة الرسم) */
  useEffect(() => {
    if (!tabsOrder.includes(tab)) setTab(tabsOrder[0]);
  }, [tabsOrder, tab]);
  const goTab = useCallback((next: Tab) => {
    setTab(next);
    /* 🆕 T934 (مراجعةُ الوكيل) — «الأصليّةُ» للمسلسلات وحدَها والاستوديو لغير الأنمي: يسقطان عند تبويبٍ لا يقبلهما — كما يفعل الويب
       (`DiscoverFilters.goTab`). وإلّا بقيت رقاقةُ «إنتاج Netflix» فوق صفوفٍ لم تُصفَّ (الخادمُ يُسقطها للأفلام) */
    setBrowse((b) => {
      const net = next === "shows" ? b.net : null;
      const cmp = next === "anime" ? null : b.cmp;
      return net === b.net && cmp === b.cmp ? b : { ...b, net, cmp };
    });
  }, []);
  /* 11-M · M1-fix — الخطُّ يُضيء وجهةَ السحب لحظةَ رفع الإصبع (`TabSlide.onAim`)، والقلبُ بعد الطيران */
  /* D-1541 — وجهةٌ أحدثُ لا يمسحها سحبٌ أقدمُ استقرّ بعدها (`useTabAim`) */
  const [aim, setAim] = useTabAim<Tab>(tab);
  const lit = aim ?? tab;
  /* 🆕 T628 — خطُّ التبويب يمشي مع اللوح كمنصّة X (`useTabTrack`) */
  const tabTrack = useTabTrack(tabsOrder.length, tabsOrder.indexOf(tab));

  /* D-966 — الكسوةُ الذكيّة كما في المكتبة: الورقةُ (رأسٌ + ألواح) تصعد بارتفاع الرأس
     وتمتدّ تحته، والشريطُ يهبط؛ وقلبُ التبويب يُعيدها (`reveal`). */
  const chrome = useChromeHide();
  /* تقديرٌ أوّليٌّ قبل القياس (ترويسة + تبويبات) — فلا يقفز المحتوى في أوّل إطار */
  const [topH, setTopH] = useState(insets.top + HEADER_H + 46);
  const bottomPad = navH + 24;
  const { reveal } = chrome;
  /* D-1318 — أوّلُ خطوةٍ في الجولة تشير إلى زرّ الفلتر، والزرُّ في رأسٍ يختفي مع التمرير: يُعاد الرأسُ قبل القياس */
  const filterAnchor = useTourAnchor("discover-filter", reveal);
  /* 🆕 D-1318 (T2) — **تلميحتا «اكتشف»، واحدةٌ في الزيارة** (حكمُ أحمد: الضغطُ المطوّل أوّلاً ثمّ السحب). `library-hold`
     معرّفُ المكتبة نفسُه: من قرأه هناك لا يقرؤه هنا. المقروءُ من كاش المكتبة **بلا نداء** (نهجُ البحث — D-1259). */
  const hintsRead = useQuery({ ...libraryQuery, enabled: false }).data?.hints;
  const hintTurn = useHintTurn(DISCOVER_HINTS, hintsRead);
  useEffect(() => {
    reveal();
  }, [tab, reveal]);

  /* الصفوفُ الشخصيّة والمنسَّقة صارت في `DiscoverPane` (D-965): لوحٌ لكلِّ تبويب */

  const tabLabel = (k: Tab) =>
    k === "shows" ? t.discoverTabShows : k === "movies" ? t.discoverTabMovies : k === "anime" ? t.discoverTabAnime : t.discoverTabLists;

  return (
    /* D-1028 (F4) — المخزنُ ثابتُ المرجع: السياقُ يوصله ولا يعيد رسمَ أحد */
    <CardStoreContext.Provider value={store}>
    <View style={{ flex: 1, backgroundColor: tokens.bg }}>
    {/* 🆕 T708 — تدرّجُ «صمّم لونك» خلف المحتوى (`PageWash`) */}
    <PageWash />
    {/* ⚖️ D-969 — الرأسُ وحدَه يتحرّك والمحتوى ثابت، كالويب (انظر `LibraryScreen`) */}
    <ChromeTop
      hidden={chrome.hidden}
      lift={topH}
      onLayout={(e) => setTopH(Math.round(e.nativeEvent.layout.height))}
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        zIndex: 2,
        paddingTop: insets.top,
        backgroundColor: tokens.bg,
      }}
    >
    {/* 🆕 T708 — والرأسُ يحمل التدرّجَ نفسَه مقصوصاً فلا يقطعه بلون الأرض */}
    <PageWash clip />
    <View>
      <View style={{ height: HEADER_H, borderBottomWidth: 1, borderBottomColor: tokens.border, alignItems: "center", justifyContent: "center" }}>
        {/* ⚖️ D-980 — بلا سهمِ رجوع (انظر `LibraryScreen`): الشريطُ السفليّ هو المخرج */}
        <Text size={15} weight="700">{t.newsTitle}</Text>
        {/* 🆕 D-1569 — صورةُ الحساب في البداية كالرئيسيّة، وشعارُ Loopz في الطرف، والجرسُ في الرئيسيّة وحدَها (أحمد ٢٩ أكتوبر) */}
        {/* 🆕 T746 (أحمد ٣ ديسمبر: «في اكتشف ما قدرت ابحث بالاسم») — أيقونةُ بحثٍ في الرأس تفتح البحثَ الواحد ومعه ما اختاره هنا:
            التبويبُ نوعاً ولغةُ العمل لغةً («مسلسلات + كوري»)، والمؤشّرُ في الخانة. لا خانةَ بحثٍ ثانيةً في «اكتشف»، وفي الرأس لا في
            صفّ التبويبات: دائرةٌ ثانيةٌ هناك تضيّق «القوائم» */}
        <HeaderEdges
          from="discover"
          search={{
            label: t.navSearch,
            onPress: () => {
              haptic.pick();
              const kind = tab === "shows" ? "tv" : tab === "movies" ? "movie" : tab === "anime" ? "anime" : "";
              router.navigate({ pathname: "/search", params: { focus: String(Date.now()), scope: "titles", kind, lang: browse.lang ?? "" } });
            },
          }}
        />
      </View>

      {/* شريطُ التبويبات — عائلةُ segmented نفسُها كما في المكتبة؛ D-1009 — زرُّ الأدوات في طرفه
          كما في المكتبة لا في الرأس (طلبُ أحمد بلقطتين: «مكان الفلتر خلّه جنب كلمة ليست») */}
      <View style={{ flexDirection: "row", alignItems: "stretch", borderBottomWidth: 1, borderBottomColor: tokens.divider, paddingHorizontal: PAGE_PAD }}>
        {tabsOrder.map((k, i) => {
          const on = k === lit;
          return (
            <Pressable key={k} onPress={() => goTab(k)} onLayout={tabTrack.onTabLayout(i)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={{ flex: 1, alignItems: "center", paddingVertical: 12, borderBottomWidth: 2, borderBottomColor: on && !tabTrack.ready ? tokens.accent : "transparent" }}>
              <Text size={14} weight={on ? "700" : "600"} color={on ? tokens.fg : tokens.muted}>{tabLabel(k)}</Text>
            </Pressable>
          );
        })}
        {/* 🆕 T724 — زرُّ الأدوات غاب في «القوائم» (ورقتُها كانت «عرض» وحدَه)؛ ⚖️ T934 — **وعاد بورقة «تصفية القوائم»** (أحمد ١٢ ديسمبر) */}
        {(() => {
          const on = tab === "lists" ? listsFilterActive(listsFilter) : browseActive(browse);
          return (
        <Pressable
          ref={filterAnchor}
          onPress={() => (tab === "lists" ? setListsSheet(true) : setSheet(true))}
          hitSlop={controlSize.filterSlop}
          accessibilityLabel={t.browseFilters}
          style={{ alignSelf: "center", marginBottom: 4, width: controlSize.filterBtn, height: controlSize.filterBtn, borderRadius: controlSize.filterBtn / 2, borderWidth: 1, borderColor: on ? tokens.accent : tokens.border, backgroundColor: on ? tokens.accent : "transparent", alignItems: "center", justifyContent: "center", marginStart: 8 }}
        >
          <Icon name="sliders" size={controlSize.filterIcon} color={on ? tokens.onAccent : tokens.fg} />
        </Pressable>
          );
        })()}
        {tabTrack.underline(tokens.accent)}
      </View>
      {/* تحت شريط التبويبات وفوق أوّل صفّ (موضعُ تلميح المكتبة) — داخل الرأس، فارتفاعُه يُقاس والألواحُ تُحشى به */}
      {hintTurn ? (
        <OneTimeHint
          key={hintTurn}
          id={hintTurn}
          text={hintTurn === "swipe-tabs" ? t.hintSwipeTabs : t.longPressHint}
          style={{ marginHorizontal: PAGE_PAD, marginTop: 10, marginBottom: 6 }}
        />
      ) : null}
    </View>
    </ChromeTop>

      {/* ⚖️ D-961 → D-965 — اللوحُ ينزلق، **والجارُ يُرسم حيّاً** تحت الإصبع لحظةَ قفل السحب */}
      {openTab !== "lists" ? <OpenMark tab={openTab} onDone={finishOpen} onPaint={onPaint} /> : null}
      <TabSlide
        order={tabsOrder}
        tab={tab}
        onTab={goTab}
        onAim={setAim}
        progress={tabTrack.progress}
        perfScreen="discover"
        /* 🆕 D-1540 — التبويبُ الذي زرتَه يبقى مركّباً: التنقّلُ السريع لا يعيد بناءَه (انظر `keepVisited`) */
        keepVisited
        render={(k, active) => (
          <DiscoverPane
            tab={k}
            active={active}
            browse={browse}
            listsFilter={listsFilter}
            onClearListsFilter={clearListsFilter}
            bq={bq}
            onBrowse={setBrowse}
            hiddenRails={hiddenRails}
            genresHint={!!view?.pick_genres_hint}
            hidden={hidden}
            onHold={hold}
            topPad={topH}
            bottomPad={bottomPad}
            onScroll={chrome.onScroll}
            ar={ar}
            onOpen={openCard}
            onLeave={leaveTo}
            onError={onError}
            onToast={(s) => setToast(s, "success")}
            onUndoable={undoable}
            onSeeAll={openAll}
            smartEdit={smartEdit}
            onSmartEditDone={setSmartEdit}
          />
        )}
      />
      {/* D-961 — الشريطُ الخماسيُّ كما في كلِّ صفحةٍ ويبيّة؛ «اكتشف» هي الخانةُ المضيئة — D-966: يهبط بارتفاعه مع النزول */}
      <DockLink
        k="news"
        hidden={chrome.hidden}
        locked={!!leaving}
        onGo={(k) => {
          if (k === "news") return;
          if (k === "library") {
            switchTo("/library");
            return;
          }
          /* Phase 11-G — البحثُ أصليّ: تبديلٌ كأخويه لا بابٌ ويبيّ */
          if (k === "search") {
            switchTo("/search");
            return;
          }
          /* D-1074 — الرئيسيّةُ أصليّة (11-H): تبديلٌ بين الجذور كأخويها، لا رحلةٌ إلى `/` الويبيّة ثمّ ارتداد */
          if (k === "home") {
            switchTo("/home");
            return;
          }
          leaveTo("/people");
        }}
      />
      <ToastHost hostRef={toastHost} bottom={navH + 16} />
      {/* 🆕 T724 — «القوائم» كانت تفتح الورقةَ على «عرض» وحدَه؛ بخروجه لا ورقةَ لها ولا زرّ */}
      {sheet && tab !== "lists" ? (
        <FilterSheet
          tab={tab}
          value={browse}
          onApply={(next) => {
            setBrowse(next);
            setSheet(false);
          }}
          onClose={() => setSheet(false)}
        />
      ) : null}
      {listsSheet && tab === "lists" ? (
        <ListsFilterSheet
          value={listsFilter}
          onApply={(next) => {
            setListsFilter(next);
            setListsSheet(false);
          }}
          onClose={() => setListsSheet(false)}
        />
      ) : null}
      <HoldHost hostRef={holdHost} variant="discover" toItem={heldItemOf} toWatchOf={toWatchOf} onAction={act} onHeld={onHeld} />
      {leaving ? (
        <View pointerEvents="auto" style={{ position: "absolute", inset: 0, alignItems: "center", justifyContent: "center" }}>
          <ActivityIndicator color={tokens.accent} />
        </View>
      ) : null}
    </View>
    </CardStoreContext.Provider>
  );
}

/**
 * لوحُ تبويبٍ — D-965. **كلُّ ما يخصّ تبويباً واحداً يعيش هنا** (الصفوفُ الشخصيّة
 * والمنسَّقة وموضعُ التمرير) ليستطيع `TabSlide` رسمَ لوحين جنباً إلى جنب في أثناء
 * السحب. **نداءاتُ الجار تُطلق لحظةَ تركيبه** (قفلُ الإيماءة — تسليحُ D-523)،
 * وكلُّ صفٍّ يحمل هيكلَه الخاصّ (`Rail`) فيبدو اللوحُ مبنيّاً وتمتلئ صفوفُه تباعاً؛
 * و`staleTime` يجعل الزيارةَ التالية فوريّة.
 */
/** «مقترحٌ لك»: عشرةٌ في المرّة — `PAGE` في `PickedForYou` الويب */
const PICKED_PAGE = 10;

/**
 * 🆕 D-1219 — **`memo`** (قياسُ D-1218a على جوال خالد: كلُّ عودةٍ إلى «اكتشف» تعيد رسمَ الجذر مرّةً — المتنقّلُ
 * يرسم شاشاته عند كلِّ تبديل — **فيُعاد رسمُ اللوحين وكلُّ صفوفهما: `rails=20` في كلِّ تبديل**، والبطاقاتُ وحدَها
 * تنجو (`cards=0`). خاصّيّاتُ اللوح من الجذر ثابتةُ المرجع كلُّها (حالةٌ أو `useCallback`)، فالرسمةُ تقف هنا.
 */
const DiscoverPane = memo(function DiscoverPane({
  tab,
  active,
  browse,
  listsFilter,
  onClearListsFilter,
  bq,
  onBrowse,
  hiddenRails,
  genresHint,
  hidden,
  onHold,
  topPad,
  bottomPad,
  onScroll,
  ar,
  onOpen,
  onLeave,
  onError,
  onToast,
  onUndoable,
  onSeeAll,
  smartEdit,
  onSmartEditDone,
}: {
  tab: Tab;
  /** هل هذا اللوحُ هو النشط؟ الجارُ المسلَّح يُرسم حيّاً لكنّه لا يحمّي مشغّلاً (D-975) */
  active: boolean;
  /** D-992 — الفلترُ النشط واستعلامُه الجاهز، وتبديلُه (الرقاقات) */
  browse: BrowseState;
  /** 🆕 T934 — تصفيةُ تبويب «القوائم» */
  listsFilter: ListsFilterQuery;
  onClearListsFilter: () => void;
  bq: string;
  onBrowse: (next: BrowseState) => void;
  /** D-997 — رموزُ الصفوف المخفيّة (`tab:key`) */
  hiddenRails: ReadonlySet<string>;
  /** 🆕 D-1488 — بطاقةُ «اختر أنواعك المفضّلة» آخرَ اللوح (انتقلت من الرئيسية) */
  genresHint: boolean;
  /** D-978 — بطاقاتٌ أُخفيت بـ«غير مهتمّ» في هذه الجلسة */
  hidden: ReadonlySet<string>;
  onHold: (c: CuratedCard, anchor: CardAnchor) => void;
  /** ارتفاعُ الرأس المطلق فوق اللوح (D-969) */
  topPad: number;
  bottomPad: number;
  /** الكسوةُ الذكيّة تقرأ التمرير (D-966) */
  onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
  ar: boolean;
  onOpen: (c: CuratedCard) => void;
  onLeave: (path: string) => void;
  onError: (e: unknown) => void;
  /** D-993 — توستٌ من اللوح (قائمةٌ ذكيّةٌ أُنشئت) */
  onToast: (text: string) => void;
  /** D-1047 — فعلٌ يُرى فوراً وتُؤجَّل كتابتُه بإشعار «تراجع» */
  onUndoable: (text: string, commit: () => void, undo: () => void) => void;
  /** D-994 — «الكلّ» لصفّ: العنوانُ ومسارُ `see_all` */
  onSeeAll: (title: string, path: string) => void;
  /** 🆕 «لا ويب في التطبيق» ٣ — قائمةٌ ذكيّةٌ يُعدَّل شرطُها هنا (`aimDiscoverEdit`)، و`null` حين يُحدَّث أو يُترك */
  smartEdit: SmartEdit | null;
  onSmartEditDone: (e: SmartEdit | null) => void;
}) {
  const { t, tokens } = useApp();
  const router = useRouter();
  /* C2 — الصفوفُ الشخصيّة في ردٍّ واحد؛ «لا صفَّ بلا شيءٍ يقوله» (D-219) */
  const railTab: CuratedTab = tab === "lists" ? "shows" : tab;
  const personal = useQuery({
    queryKey: ["discover:personal", railTab, bq] as const,
    queryFn: async () => (await api<PersonalRailsPayload>(`/api/v1/discover/personal?tab=${railTab}${bq ? `&${bq}` : ""}`)).data,
    staleTime: 5 * 60_000,
    enabled: tab !== "lists",
  });
  const ps = personal.data;
  const lists = tab === "lists";
  /* 🆕 T512 — تلميحُ السينما بعد تلميحَي «اكتشف» («لا تلميحتان معاً»، D-1273): المقروءُ من كاش المكتبة كجذر الشاشة */
  const hintsRead = useQuery({ ...libraryQuery, enabled: false }).data?.hints;
  /* تلميحا الشاشة وحدهما (لا «discover-rows» — ذاك داخل ورقة الفلتر، ومن لا يفتحها لن يراه أبداً: مراجعةُ T512) */
  const cinemaHint = !!hintsRead && DISCOVER_HINTS.every((h) => hintsRead.includes(h)) && !tourStore.busy();
  const filtering = browseActive(browse);
  /* 🆕 T806 — أسماءُ المنصّات لرقاقة المحور «p»: الاستعلامُ نفسُه الذي في الورقة (كاشٌ واحد)، ولا يُطلب إلّا حين تُختار منصّة */
  const provs = useQuery({ ...providersQuery(railTab), enabled: !lists && browse.p !== null }).data?.providers ?? NO_PROVIDERS;
  /* D-997 — الصفوفُ المخفيّة لهذا التبويب بمفاتيح `railPrefs` (top10/top50 تجمع نسختَي الصفّ) */
  const off = tab === "lists" ? new Set<string>() : railsHiddenFor(hiddenRails, tab);
  const railOff = (key: CuratedRailKey): boolean => {
    const anime = tab === "anime";
    const k: RailKey =
      key === "top10-movie" ? (anime ? "top10a-movies" : "top10")
      : key === "top10-tv" ? (anime ? "top10a-shows" : "top10")
      : key === "top50-movie" ? (anime ? "top50a-movies" : "top50")
      : key === "top50-tv" ? (anime ? "top50a-shows" : "top50")
      : key;
    return off.has(k);
  };
  /**
   * 🆕 D-993 — **«احفظ الفلتر» و«قائمة ذكيّة» أصليّان** (تتمّةُ C4): الأوّل يُدرج في
   * `ui_state.filters` عبر `/api/v1/me/prefs/saved-filters` (الخادمُ يقرأ القائمةَ ويُدرج — التطبيقُ
   * لا يحملها)، والثاني `createSmartList(…, "catalog")` عبر `/api/v1/lists/smart-catalog` بالشرط
   * نفسِه الذي يبنيه `SavedFiltersRow` (`q` + `type`). **بلس شرطُهما** كالويب: `needsPlus`
   * يفتح صفحةَ بلس. الضغطُ المطوّل على فلترٍ محفوظ يحذفه (كما في الويب).
   */
  const qc = useQueryClient();
  const [naming, setNaming] = useState<null | "filter" | "smart">(null);
  const [savingName, setSavingName] = useState(false);
  const saveNamed = useCallback(
    async (name: string) => {
      if (!naming || tab === "lists") return;
      setSavingName(true);
      try {
        if (naming === "filter") {
          const r = await write<SavedFilterResult>("/api/v1/me/prefs/saved-filters", { name, section: tab, q: bq } satisfies SavedFilterBody);
          if (r.needsPlus) {
            onLeave("/plus");
            return;
          }
          qc.setQueryData<PersonalRailsPayload>(["discover:personal", railTab, bq], (prev) => (prev ? { ...prev, filters: r.filters.filter((f) => f.section === tab).map((f) => ({ name: f.name, q: f.q })) } : prev));
          void qc.invalidateQueries({ queryKey: ["discover:personal"] });
        } else {
          const type = sectionToRuleType(tab) ?? "all";
          const r = await write<{ id: string | null; needsPlus?: true }>("/api/v1/lists/smart-catalog", { name, rule: { ...Object.fromEntries(new URLSearchParams(bq)), type } } satisfies SmartListBody);
          if (r.needsPlus) {
            onLeave("/plus");
            return;
          }
          onToast(t.listMadeToast(name));
        }
        setNaming(null);
      } catch (e) {
        onError(e);
      } finally {
        setSavingName(false);
      }
    },
    [naming, tab, bq, qc, railTab, onLeave, onError, onToast, t],
  );
  /* 🆕 «لا ويب في التطبيق» ٣ — «حدِّث» شرطَ القائمة الذكيّة بالفلاتر الظاهرة (الشكلُ نفسُه الذي ينشئها: `q` + `type`) */
  const updateSmart = useCallback(async () => {
    if (!smartEdit || tab === "lists") return;
    try {
      const type = sectionToRuleType(tab) ?? "all";
      const r = await write<{ ok: boolean; needsPlus?: true }>("/api/v1/lists/smart-rule", { listId: smartEdit.listId, rule: { ...Object.fromEntries(new URLSearchParams(bq)), type } } satisfies SmartRuleBody);
      if (r.needsPlus) {
        onLeave("/plus");
        return;
      }
      onToast(t.appSmartUpdated(smartEdit.name));
      onSmartEditDone(null);
    } catch (e) {
      onError(e);
    }
  }, [smartEdit, tab, bq, onLeave, onToast, onError, onSmartEditDone, t]);
  const removeSaved = useCallback(
    (f: { name: string; q: string }) => {
      const key = ["discover:personal", railTab, bq] as const;
      const before = qc.getQueryData<PersonalRailsPayload>(key);
      /* D-1047 — يختفي الآن، ويُكتب بعد مهلة «تراجع»: الرقاقةُ تعود من اللقطة إن ضُغط */
      qc.setQueryData<PersonalRailsPayload>(key, (prev) => (prev ? { ...prev, filters: prev.filters.filter((x) => x.q !== f.q) } : prev));
      onUndoable(
        t.browseRemoveFilter(f.name),
        () => {
          /* الردُّ العامّ يحمل الاسمَ والاستعلامَ لا المعرّف — فالحذفُ بالاستعلام والقسم ويقرّره الخادم */
          write<SavedFilterResult>("/api/v1/me/prefs/saved-filters", { remove: f.q, section: tab } satisfies SavedFilterBody)
            .then(() => void qc.invalidateQueries({ queryKey: ["discover:personal"] }))
            .catch((e) => {
              if (before) qc.setQueryData<PersonalRailsPayload>(key, before);
              onError(e);
            });
        },
        () => {
          if (before) qc.setQueryData<PersonalRailsPayload>(key, before);
        },
      );
    },
    [railTab, tab, bq, qc, onUndoable, onError, t],
  );
  /**
   * 🆕 D-979 — **«اقتراحات أخرى» كما في الويب** (طلبُ أحمد: «في الويب فيه more picks،
   * في الأصليّة ما فيه»): الردُّ يحمل البِركةَ كلَّها مخلوطةً (`personalRails`)، والصفُّ
   * يعرض عشراً — والزرُّ يسحب عشراً عشوائيّةً من البِركة مستبعداً المعروضَ الآن ما
   * دامت البِركةُ تسمح (وصفةُ `PickedForYou` حرفاً، D-064). **لا نداءَ للخادم**: البِركةُ
   * عندنا، والنداءُ الثاني كان سيعيد الوجوهَ نفسَها بترتيبٍ آخر.
   */
  const [picked, setPicked] = useState<ReadonlySet<string> | null>(null);
  const foryouPool = useMemo(() => (ps?.foryou ?? []).filter((c) => !hidden.has(`${c.kind}-${c.id}`)), [ps, hidden]);
  const foryou = useMemo(
    () => (picked === null ? foryouPool.slice(0, PICKED_PAGE) : foryouPool.filter((c) => picked.has(`${c.kind}-${c.id}`)).slice(0, PICKED_PAGE)),
    [foryouPool, picked],
  );
  const morePicks = useCallback(() => {
    const keyOf = (c: CuratedCard) => `${c.kind}-${c.id}`;
    const current = new Set(foryou.map(keyOf));
    const source = foryouPool.length > PICKED_PAGE * 2 ? foryouPool.filter((c) => !current.has(keyOf(c))) : foryouPool;
    const arr = [...source];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    setPicked(new Set(arr.slice(0, PICKED_PAGE).map(keyOf)));
  }, [foryou, foryouPool]);
  /* D-1028 (F4) — كائنٌ محفوظ: كان جديداً في كلِّ رسمة فيكسر `memo` كلِّ صفّ */
  const railProps = useMemo(() => ({ hidden, onHold, onOpen }), [hidden, onHold, onOpen]);
  /* 🆕 D-1471 — اللوحُ صار نشطاً: صفوفُه غيرُ الملموسة تُثبَّت على أوّل بطاقة (الآيفون بالعربيّ وحدَه — انظر `pinDiscoverRails`).
     🆕 D-1475 — **صفوفُ هذا اللوح وحدَه، وبعد أن تهدأ الحركة** (أحمد ١٩ أكتوبر على آيفون أحمد: «الصور سارت تظهر لكن فيه تهنيق
     وبطء إذا غيرت بسرعة» — `gesture.jank` حتى ١٨ إطاراً). كان كلُّ لوحٍ ينشط يحرّك صفوفَ الألواح كلِّها في إطار نهاية السحبة نفسِه،
     فتتراكم الأعمالُ فوق الحركة مع كلِّ سحبةٍ سريعة. الآن: ما بعد التفاعلات (`runAfterInteractions`) ومهلةٌ قصيرة، والسحبةُ التالية
     تُلغي ما لم يقع — فيقع مرّةً على التبويب الذي وقف عنده الإصبع. */
  useEffect(() => {
    if (!active || !IOS_RTL) return;
    let job: { cancel: () => void } | null = null;
    const timer = setTimeout(() => {
      job = afterInteractions(() => pinDiscoverRails(tab));
    }, PIN_SETTLE_MS);
    return () => {
      clearTimeout(timer);
      job?.cancel();
    };
  }, [active, tab]);
  /* D-994 — أقسامُ «اكتشف» تُفتح ورقةً أصليّة؛ ما سواها (رابطٌ خارج `/discover/`) يبقى باباً */
  /* 🆕 D-1219 — ثابتةُ المرجع: كانت دالّةً جديدةً في كلِّ رسمةٍ فتكسر `memo` كلِّ `Rail` و`CardsRail` يحملها */
  const seeAll = useCallback((path: string, title: string) => (path.startsWith("/discover/") ? onSeeAll(title, path) : onLeave(path)), [onSeeAll, onLeave]);
  const openTitle = useCallback((c: { kind: "tv" | "movie"; id: number }) => {
    if (tabSwipeBlocksPress()) return;
    router.push({ pathname: "/title/[kind]/[id]", params: { kind: c.kind, id: String(c.id), from: "discover" } });
  }, [router]);
  /* D-1044 (F5) — السحبُ يعيد جلبَ صفوف **هذا التبويب وحدَه** (المفاتيحُ تبدأ بالتبويب)؛ «قوائم» لها مفتاحُها */
  const refreshControl = usePullRefresh(
    lists ? [["discover:lists"], ["discover:lists-filter"]] : [["discover:rail", tab], ["discover:personal", tab], ["discover:trailers", tab]],
    topPad,
  );
  return (
    <RailPane.Provider value={tab}>
    <ScrollView
      refreshControl={refreshControl}
      /* 🆕 D-1236 — **الصفوفُ التي تحت الشاشة تُفصل عن أندرويد وهي لا تُرى**. مسبارُ D-1235 (٣ أكتوبر، SM-S928B): كلُّ
         عودةٍ إلى «اكتشف» توقف خيطَ الواجهة ٣٣–٥٠ms عند الظهور (`ud` ١–٢ في ٦ من ٦) وبقيّةُ الجذور صفر — العمودُ يحمل
         ~١٠ صفوف يُرى منها اثنان أو ثلاثة، وأندرويد يُلصق الشجرةَ كلَّها بالنافذة عند فكّ التجميد. المفصولُ يبقى
         مركَّباً في React (بياناتُه وموضعُ تمريره) ويُلصق حين يقترب من الشاشة.
         ⚖️ **العمودُ وحدَه**: القصُّ الرأسيُّ لا يتعلّق باتّجاه اللغة (أخطاءُ هذه الخاصيّة المعروفةُ في الأفقيّ مع RTL)،
         والصفوفُ الأفقيّةُ عليها أصلاً افتراضُ `FlatList` في أندرويد. تجربةٌ تُحكم بالرقم: إن لم ينزل `ud` تُحذف.
         🗑️ D-1457 أُرجع (D-1466): جُرّب على آيفون مشعل فبقي الفراغ — الخاصيّةُ بريئة، والعلّةُ في الصفّ الأفقيّ نفسِه (تحت). */
      removeClippedSubviews
      contentContainerStyle={{ paddingTop: topPad + 12, paddingBottom: bottomPad, gap: 24 }}
      showsVerticalScrollIndicator={false}
      contentOffset={{ x: 0, y: memory.y[tab] ?? 0 }}
      onScroll={(e) => { memory.y[tab] = e.nativeEvent.contentOffset.y; onScroll(e); }}
      scrollEventThrottle={16}
      /* 🆕 D-1334 — إطاراتُ تمرير العمود تُعدّ (`scroll.jank`، قياسٌ لا يغيّر سلوكاً) */
      {...scrollJank("discover", "v", tab)}
    >
      {lists ? <ListsRails onOpenWeb={onLeave} filter={listsFilter} onClearFilter={onClearListsFilter} /> : null}
      {/* رقاقاتُ الفلاتر المحفوظة — D-992: تطبّق `q` هنا (كانت تفتح `/news?<q>` باباً) */}
      {!lists && ps && ps.filters.length > 0 && !filtering ? (
        <ReadingRow showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: PAGE_PAD, gap: 8 }}>
          {ps.filters.map((f) => (
            <Chip key={f.q} label={f.name} active={false} onPress={() => onBrowse(browseFromQuery(f.q))} onLongPress={() => removeSaved(f)} />
          ))}
        </ReadingRow>
      ) : null}
      {/* D-992 — الفلاترُ المفعّلة كما `ActiveFilters` الويب: رقاقةٌ لكلِّ محور بعلامة ×، و«مسح الكلّ» */}
      {!lists && filtering ? (
        <ReadingRow showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: PAGE_PAD, gap: 8, alignItems: "center" }}>
          {(Object.keys(browse) as AxisKey[])
            .filter((k) => browse[k] !== null)
            .map((k) => {
              /* 🆕 T806 — قبل وصول الأسماء (أوّلُ فتحٍ من فلترٍ محفوظ أو رابط) لا تُكتب المعرّفاتُ الخام: عنوانُ المحور حتى تصل */
              const label = k === "p" && provs === NO_PROVIDERS
                ? t.browseProviderGroup("…")
                : axisValueLabel(k, browse[k] as string | number, ar ? "ar" : "en", provs, t);
              return (
                <Chip
                  key={k}
                  label={`${label}  ×`}
                  active
                  onPress={() => onBrowse({ ...browse, [k]: null } as BrowseState)}
                />
              );
            })}
          <Chip label={t.browseClearAll} active={false} onPress={() => onBrowse(EMPTY_BROWSE)} />
          {/* D-993 — «＋ احفظ الفلتر» لا يظهر لفلترٍ محفوظٍ أصلاً (D-217) */}
          {!(ps?.filters ?? []).some((f) => f.q === bq) ? (
            <Chip label={ar ? "＋ احفظ الفلتر" : "＋ Save filter"} active={false} onPress={() => setNaming("filter")} />
          ) : null}
          {smartEdit ? (
            <>
              <Chip label={t.smartListUpdate(smartEdit.name)} active onPress={() => void updateSmart()} />
              <Chip label="×" active={false} onPress={() => onSmartEditDone(null)} />
            </>
          ) : (
            <Chip label={t.smartListLabel} active={false} onPress={() => setNaming("smart")} />
          )}
        </ReadingRow>
      ) : null}
      {naming ? (
        <NameSheet
          title={naming === "filter" ? (ar ? "احفظ الفلتر" : "Save filter") : t.smartListLabel}
          placeholder={naming === "filter" ? (ar ? "سمِّ الفلتر" : "Name this filter") : ar ? "سمِّ القائمة الذكيّة" : "Name this smart list"}
          busy={savingName}
          onSubmit={(n) => void saveNamed(n)}
          onClose={() => setNaming(null)}
        />
      ) : null}
      {/* D-958 — صفُّ التريلرات أوّلاً كما في الصفحة (قبل `PersonalRails`)؛ ويصمت بفلترٍ نشط كما في الصفحة */}
      {!lists && !filtering && !off.has("trailers") ? <TrailersRail tab={tab} active={active} onOpenWeb={onLeave} onOpenTitle={openTitle} onError={onError} /> : null}
      {/* D-1283 → D-1284 — الترتيب: مقترحٌ لك · (السينما) · من فنّانيك · الأكثر شهرة · صفوفي · ثمّ الباقي
          (تصحيحُ أحمد، ٥ أكتوبر: «من فنانيك يكون بعد اخترناه لك .. وبعد السينما فالافلام والانمي») */}
      {!lists && foryou.length > 0 && !off.has("foryou") ? (
        <CardsRail
          title={t.suggestedForYou}
          icon="sparkle-star"
          items={foryou}
          ranked={false}
          {...railProps}
          notes
          /* الزرُّ يظهر حين توجد صفحةٌ ثانية فقط — زرٌّ لا يغيّر شيئاً كذبة (D-979) */
          action={foryouPool.length > PICKED_PAGE ? { label: t.pickedRefresh, aria: t.pickedRefreshAria, icon: "repeat", onPress: morePicks } : null}
        />
      ) : null}
      {!lists ? RAILS[tab].filter((key) => BEFORE_ARTISTS.includes(key) && !railOff(key)).map((key) =>
        /* 🆕 T512 — **«في السينما» للأفلام صار القسمَ نفسَه الذي في الرئيسيّة** (الآن · قريباً · المنشأ)، والاسمُ تحت الملصق كسائر
           صفوف «اكتشف». وتحت الفلتر يبقى الصفُّ القديم — يغيب كما كان (`buildSection` يعيد صفراً، D-075). والأنمي على حاله */
        tab === "movies" && key === "cinemas" && !bq ? (
          <CinemaRail
            key={`${tab}-${key}`}
            place="discover"
            hintReady={cinemaHint}
            hintsRead={hintsRead}
            renderCard={(c, badge, sub) => <RailCard card={c} rank={null} lib={null} onPress={onOpen} onHold={onHold} badge={badge} badgeSub={sub} />}
          />
        ) : (
          <Rail key={`${tab}-${key}`} tab={tab} railKey={key} bq={bq} {...railProps} onSeeAll={seeAll} ar={ar} />
        ),
      ) : null}
      {!lists && ps && ps.artists.length > 0 && !off.has("artists") ? (
        <CardsRail title={t.artistsRail} icon="people" items={ps.artists} ranked={false} {...railProps} seeAll={ps.artists_see_all} onSeeAll={seeAll} />
      ) : null}
      {!lists ? RAILS[tab].filter((key) => HEAD.includes(key) && !BEFORE_ARTISTS.includes(key) && !railOff(key)).map((key) => (
        <Rail key={`${tab}-${key}`} tab={tab} railKey={key} bq={bq} {...railProps} onSeeAll={seeAll} ar={ar} />
      )) : null}
      {!lists ? ps?.myrows.map((m) => (
        <CardsRail key={`myrow-${m.key}`} title={m.title} icon="sparkle-star" items={m.items} ranked={false} {...railProps} seeAll={m.see_all} onSeeAll={seeAll} />
      )) : null}
      {!lists ? RAILS[tab].filter((key) => !HEAD.includes(key) && !railOff(key)).map((key) => (
        <Rail key={`${tab}-${key}`} tab={tab} railKey={key} bq={bq} {...railProps} onSeeAll={seeAll} ar={ar} />
      )) : null}
      {/* 🆕 D-1488 — «اختر أنواعك المفضّلة» آخرَ كلِّ تبويب: الأنواعُ تُستعمل في اقتراحات «اكتشف» (لا الرئيسية) — لمن لم يختر */}
      {genresHint ? (
        <Pressable onPress={() => router.push({ pathname: "/settings/[section]", params: { section: "content" } })} accessibilityRole="link" style={{ marginHorizontal: PAGE_PAD, borderWidth: 1, borderStyle: "dashed", borderColor: tokens.border, borderRadius: 12, paddingVertical: 16, paddingHorizontal: 12, alignItems: "center" }}>
          <Text size={14} muted style={{ textAlign: "center" }}>{t.pickGenresHint}</Text>
        </Pressable>
      ) : null}
    </ScrollView>
    </RailPane.Provider>
  );
});

/**
 * F0 (D-1024) — مراقبُ `discover.open`: **لا يرسم شيئاً ولا يجلب شيئاً**. يعدّ ما يُجلب
 * الآن تحت `discover:rail/<tab>` (`useIsFetching` قراءةٌ للكاش لا مشترِكٌ فيه)، وينادي
 * `onDone` حين لا يبقى جلبٌ وفي الكاش صفٌّ واحدٌ ناجحٌ على الأقلّ. **لماذا لا `useQueries`
 * بمفاتيح الصفوف**: مشترِكٌ بمفتاح صفٍّ مخفيّ (D-997) أو بلا فلترٍ والشاشةُ مفلترة كان
 * سيجلب ما لا تعرضه الشاشة — قياسٌ يثقل ما يقيسه قياسٌ فاسد. ومكوّنٌ مستقلّ كي لا
 * تعيد وصولاتُ الصفوف رسمَ الشاشة كلِّها.
 */
function OpenMark({ tab, onDone, onPaint }: { tab: CuratedTab; onDone: () => void; /** 🆕 المهمّة ٣١٩ — أوّلُ صفٍّ له بيانات (من الكاش أو الشبكة) */ onPaint: () => void }) {
  const qc = useQueryClient();
  const fetching = useIsFetching({ queryKey: ["discover:rail", tab] });
  useEffect(() => {
    const rails = qc.getQueryCache().findAll({ queryKey: ["discover:rail", tab] });
    /* 🆕 المهمّة ٣١٩ — صفٌّ له بيانات ⇒ تُرسم في هذا الالتزام: `onPaint` ينتظر إطارين (`afterPaint`) ثمّ يكتب `discover.paint` مرّةً */
    if (rails.some((q) => q.state.data !== undefined)) onPaint();
    if (fetching > 0) return;
    if (rails.some((q) => q.state.status === "success")) onDone();
  }, [fetching, qc, tab, onDone, onPaint]);
  return null;
}

type RailShared = {
  hidden: ReadonlySet<string>;
  onHold: (c: CuratedCard, anchor: CardAnchor) => void;
  onOpen: (c: CuratedCard) => void;
};

/* D-1028 (F4) — `memo`: خاصّيّاتُه كلُّها ثابتةُ المرجع الآن، فرسمةُ اللوح لا تعيد رسمَ صفٍّ لم يتغيّر */
const Rail = memo(function Rail({
  tab,
  railKey,
  bq,
  onSeeAll,
  ar,
  ...shared
}: RailShared & {
  tab: CuratedTab;
  railKey: CuratedRailKey;
  /** D-992 — استعلامُ الفلتر (فارغٌ بلا فلتر) */
  bq: string;
  onSeeAll: (path: string, title: string) => void;
  ar: boolean;
}) {
  const { t, tokens } = useApp();
  const q = useQuery({
    queryKey: ["discover:rail", tab, railKey, bq] as const,
    queryFn: async () => (await api<CuratedRailPayload>(`/api/v1/discover/rail?tab=${tab}&key=${railKey}${bq ? `&${bq}` : ""}`)).data,
    staleTime: 10 * 60_000,
  });
  const p = q.data;
  const anime = tab === "anime";
  /* عنوانُ الصفّ كما تكتبه الصفحة — المفاتيحُ نفسُها من القاموس الواحد (والأنمي بعناوينه) */
  /* D-992 — عنوانٌ يفرضه الخادم (صفُّ الجائزة باسمها) يسبق عنوانَ المفتاح */
  const title = p?.title ? p.title :
    railKey === "cinemas"
      ? anime ? t.animeInCinemas : t.inCinemas
      : railKey === "airing"
        ? t.airingNowAnime
        : railKey === "popular"
          ? anime ? t.mostPopularAnime : tab === "movies" ? t.mostPopularMovies : t.mostPopularSeries
          : railKey === "top10-movie"
            ? t.top10Win(anime ? t.top10AnimeMovies : t.top10Movies, "week")
            : railKey === "top10-tv"
              ? t.top10Win(anime ? t.top10AnimeSeries : t.top10Series, "week")
              : railKey === "top50-movie"
                ? anime ? t.top50AnimeMovies : t.top50Movies
                : railKey === "top50-tv"
                  ? anime ? t.top50AnimeSeries : t.top50Series
                  : anime ? t.upcomingAnime : t.comingSoon;
  const icon = railKey === "top50-movie" || railKey === "top10-movie" || railKey === "cinemas" ? "card" : railKey === "soon" ? "clock" : railKey === "popular" ? "chart" : anime ? "sparkle-star" : "list";

  if (q.isError || (p && p.items.length === 0)) return null; // رفٌّ فارغٌ لا يُرسم — كما في الصفحة
  if (!p) {
    return (
      <View>
        <View style={{ height: 22, marginHorizontal: PAGE_PAD, marginBottom: 10, width: 160, borderRadius: 6, backgroundColor: tokens.surface2 }} />
        <View style={{ flexDirection: "row", gap: GAP, paddingHorizontal: PAGE_PAD }}>
          {Array.from({ length: 4 }, (_, i) => (
            <View key={i} style={{ width: RAIL_CARD_W, aspectRatio: 2 / 3, borderRadius: 12, backgroundColor: tokens.surface2 }} />
          ))}
        </View>
      </View>
    );
  }
  return (
    <CardsRail
      title={title}
      icon={icon}
      note={p.region ? t.inCinemasRegion(regionName(p.region, ar ? "ar" : "en")) : null}
      items={p.items}
      ranked={p.ranked}
      {...shared}
      seeAll={p.see_all}
      onSeeAll={onSeeAll}
    />
  );
});

/** الرفُّ المرسوم — عنوانٌ بأيقونةٍ و«الكل» وسطرُ ملاحظةٍ ثمّ `FlatList` أفقيّ (نسخةُ `RankedRail`) */
const cardKey = (c: CuratedCard) => `${c.kind}-${c.id}`;
/* عرضُ البطاقة ثابت ⇒ الموضعُ يُحسب ولا يُقاس؛ الحشوةُ قبل أوّل بطاقة */
const cardLayout = (_: unknown, index: number) => ({ length: RAIL_CARD_W + GAP, offset: PAGE_PAD + (RAIL_CARD_W + GAP) * index, index });

const RAIL_JANK = scrollJank("discover", "h");

/**
 * 🆕 D-1471 — **صفوفُ «اكتشف» على الآيفون بالعربيّ تُثبَّت على أوّل بطاقة** (تسجيلُ مشعل ١٩ أكتوبر بعد D-1470: بعد السحب بين
 * التبويبات ترجع صفوفٌ فارغةً بطرفِ ملصقٍ عند الحافّة، ولا تعود إلّا بتحريكٍ رأسيّ). العائلةُ نفسُها التي أصلحها D-1459 في صفِّ
 * الرئيسيّة: Fabric في iOS يقلب الصفَّ بالعربيّ (scaleX ‎-1) ويحوّل الإزاحة (JS ‏x = المحتوى − الإطار − الأصليّة)، فالصفُّ
 * المركَّبُ من جديد يقف عند طرفه الآخر — وهنا لا يُرسم إلّا ما حول الإزاحة المظنونة، فيبدو فارغاً. ما رسمه D-1466 كلَّه أخفى
 * العرضَ لا العلّة، وكان ثقيلاً.
 *  - **عند التركيب** (`onContentSizeChange` الأوّل) و**كلّما صار لوحُه النشط** (هذا البثّ): الإزاحةُ صفر = أوّلُ بطاقة، وفي صفٍّ
 *    سليمٍ لا يحرّك شيئاً؛ والتمريرُ نفسُه يعيد حسابَ ما يُرسم كما كان يفعل التحريكُ الرأسيّ.
 *  - 🆕 D-1476 — **صفرٌ لا `scrollToEnd`** (أحمد ١٩ أكتوبر على آيفون أحمد: «المكتبة والهوم أول بطاقة صحيحة، لكن في اكتشف يظهر
 *    العكس»). قلبُ الإحداثيّات الذي يجعل «النهاية» بدايةً في `ScrollView` الرئيسيّة (D-1459) لا يقع في `FlatList` هنا: `scrollToEnd`
 *    كان يذهب إلى آخر الصفّ حقّاً، فظهرت الصورُ مقلوبةَ الترتيب ورُسمت نافذتان (البدايةُ الثابتة والنهاية) فثقل التركيب.
 *  - **صفٌّ سحبه المستخدمُ لا يُمسّ** — لا نُرجعه إلى أوّله.
 *  - الأندرويد والآيفون بالإنجليزيّ لا يمرّون هنا أصلاً.
 */
/* D-1475 — دبابيسُ كلِّ لوحٍ على حدة (المفتاحُ تبويبُه من `RailPane`)، ومهلةُ الاستقرار بعد السحب */
const railPins = new Map<string, Set<() => void>>();
const RailPane = React.createContext("");
const PIN_SETTLE_MS = 180;
function pinDiscoverRails(pane: string): void {
  const pins = railPins.get(pane);
  if (pins) for (const pin of pins) pin();
}

const CardsRail = memo(function CardsRail({
  title,
  icon,
  note,
  items,
  ranked,
  hidden,
  onHold,
  onOpen,
  seeAll,
  onSeeAll,
  notes = false,
  action = null,
}: RailShared & {
  title: string;
  icon: Parameters<typeof Icon>[0]["name"];
  note?: string | null;
  items: (CuratedCard & { note?: string | null })[];
  ranked: boolean;
  seeAll?: string | null;
  onSeeAll?: (path: string, title: string) => void;
  /** «مقترحٌ لك»: سطرُ السبب تحت كلِّ بطاقة */
  notes?: boolean;
  /** فعلُ الصفّ في طرف العنوان (رقاقةٌ بحدٍّ كـ«اقتراحات أخرى» الويب) — بدل «الكلّ» */
  action?: { label: string; aria: string; icon: Parameters<typeof Icon>[0]["name"]; onPress: () => void } | null;
}) {
  const { t, tokens } = useApp();
  const shown = useMemo(() => (hidden.size === 0 ? items : items.filter((c) => !hidden.has(`${c.kind}-${c.id}`))), [items, hidden]);
  /* D-1028 (F4) — `renderItem` ثابتة، وبلا `extraData`: الإطارُ والخيطُ تقرؤهما البطاقةُ من
     `cardStore` بنفسها، فلا سببَ يعيد مرورَ القائمة على بطاقاتها عند ضغطةٍ مطوّلة */
  const renderItem = useCallback(
    ({ item, index }: { item: CuratedCard & { note?: string | null }; index: number }) => (
      <RailCard card={item} rank={ranked ? index + 1 : null} lib={null} onPress={onOpen} note={notes ? item.note ?? null : null} onHold={onHold} />
    ),
    [ranked, notes, onOpen, onHold],
  );
  /* D-1471/D-1478 — التثبيتُ على أوّل بطاقة: الخطّافُ المشترك (`rtlRailPin.ts`)، ولوحُه يثبّته حين ينشط (`pinDiscoverRails`) */
  const { pin, props: pinProps } = useRtlRailPin<CuratedCard & { note?: string | null }>(RAIL_JANK.onScrollBeginDrag, RAIL_JANK.onMomentumScrollBegin);
  const pane = React.useContext(RailPane);
  useEffect(() => {
    if (!IOS_RTL) return;
    let pins = railPins.get(pane);
    if (!pins) railPins.set(pane, (pins = new Set()));
    const own = pins;
    own.add(pin);
    return () => {
      own.delete(pin);
    };
  }, [pin, pane]);
  if (shown.length === 0) return null;
  return (
    <View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: PAGE_PAD, marginBottom: 10 }}>
        <Icon name={icon} size={16} color={tokens.accent} />
        <Text size={17} weight="700" style={{ flex: 1 }} numberOfLines={1}>{title}</Text>
        {action ? (
          /* `rounded-full border px-2.5 py-1 text-12 font-semibold text-muted` — الرقاقةُ نفسُها (D-732) */
          <Pressable onPress={action.onPress} hitSlop={6} accessibilityRole="button" accessibilityLabel={action.aria} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 4, borderWidth: 1, borderColor: tokens.border, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, opacity: pressed ? 0.7 : 1 })}>
            <Icon name={action.icon} size={13} color={tokens.muted} />
            <Text size={12} weight="600" muted>{action.label}</Text>
          </Pressable>
        ) : seeAll && onSeeAll ? (
          <Pressable onPress={() => onSeeAll(seeAll, title)} hitSlop={8}>
            <Text size={12} weight="600" color={tokens.accent}>{t.seeAll}</Text>
          </Pressable>
        ) : null}
      </View>
      {note ? (
        <Text size={12} muted style={{ paddingHorizontal: PAGE_PAD, marginTop: -6, marginBottom: 8 }}>{note}</Text>
      ) : null}
      <FlatList
        horizontal
        data={shown}
        keyExtractor={cardKey}
        renderItem={renderItem}
        getItemLayout={cardLayout}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={railGrow({ paddingHorizontal: PAGE_PAD, gap: GAP })}
        initialNumToRender={5}
        /* 🆕 D-1219 — نافذةُ ثلاث شاشاتٍ لا خمس: الصفُّ الأفقيُّ كان يركّب ~١٥ بطاقةً لا يُرى منها إلّا ثلاث، و«اكتشف»
           تحمل ~١١٠ بطاقةً مركّبةً في لوحين (`live` في D-1218a) — وفكُّ التجميد يمرّ عليها كلِّها. العرضُ ثابت
           (`getItemLayout`) فما يقترب من الحافّة يُركَّب قبل أن يُرى. */
        windowSize={3}
        /* 🗑️ D-1470 — أُلغي D-1466 وD-1469 (تركيبُ الصفِّ كلِّه على الآيفون بالعربيّ، ثمّ على دفعات): ملأ الصفوفَ الفارغة عند مشعل
           لكنّه أثقل «اكتشف» حتى بعد الدفعات («لسى فيه ثقل»، ١٩ أكتوبر). الفراغُ عاد، وعلاجُه التثبيتُ لا التركيب (D-1471 — تحت). */
        /* 🆕 D-1334 — وتمريرُ الصفِّ الأفقيّ كذلك */
        {...RAIL_JANK}
        {...pinProps}
      />
    </View>
  );
});

