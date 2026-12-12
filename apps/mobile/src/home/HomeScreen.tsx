import { MarkLines, MarkStar } from "../member/TitleMarkBadge";
import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { AppState, BackHandler, Platform, Pressable, ScrollView, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance } from "react-native";
import { Image } from "expo-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { homeSeen, useBootRoot } from "../bootRoot";
import { useRefetchOnFocus } from "../useRefetchOnFocus";
import { useBadges } from "../messages/badges";
import { warmDiscoverOnce } from "../discover/DiscoverScreen";
import { warmMessagesOnce } from "../messages/common";
import { useQueryClient } from "@tanstack/react-query";
import { ApiError, qk, write } from "../api";
import { quickRate } from "../quickRate/QuickRate";
import { seasonQuery } from "../title/SeasonAccordion";
import { useApp } from "../state";
import { shell } from "../shell";
import { Loading, PageWash, Text, type ToastTone } from "../ui";
import { radius } from "../theme";
import { posterFor } from "../poster";
import { PosterCard, type CardAnchor, type CardItem } from "../library/PosterCard";
import { ListCard, useListCardW } from "../library/ListCard";
import { OneTimeHint } from "../library/OneTimeHint";
import { useTourAnchor } from "../tour/anchors";
import { tourStore } from "../tour/store";
import { drawerStore } from "../drawer/store";
import { DrawerSwipe } from "../drawer/DrawerSwipe";
import { PRIVACY_HINT } from "@/core/privacyNotice";
import { HoldHost, ToastHost, type HoldHostRef, type ToastHostRef } from "../HoldHost";
import { CardStoreContext, createCardStore } from "../cardStore";
import { toWatchState, useCardActs } from "../cardActs";
import type { HoldAction } from "../library/HoldMenu";
import { ReorderSheet } from "../library/ReorderSheet";
import { Sheet } from "../library/Sheet";
import { openProfile, profileHandleOf } from "../member/open";
import { warmOwnProfile } from "../member/profileData";
import { warmCalendarOnce } from "./calendarData";
import { CelebrateSheet } from "./CelebrateSheet";
import { navHeight } from "../BottomNav";
import { DockLink } from "../navDock";
import { useChromeHide } from "../ChromeHide";
import { usePullRefresh } from "../pullRefresh";
import { haptic } from "../haptics";
import { capCards } from "@/core/cardCount";
import { useHome, HOME_KEY, HOME_EXTRAS_KEY, takeHomeNet } from "./useHome";
import { afterPaint, coldStartOnce, span, tabLanded } from "../perfMarks";
import { cacheFileState } from "../cachePersist";
import { HOME_TOP_H, HomeTopBar, HomeStats, HomeViewSwitch } from "./HomeHeader";
import { WeekStrip } from "./WeekStrip";
import { RateQueueCard } from "./RateQueueCard";
import { StoppedAsk } from "./StoppedAsk";
import { RATE_QUEUE_KEY } from "../member/rateQueue";
import { opening } from "../opening/opening";
import { ContinueCard, MediaRow, mixedRowSubtitle } from "./Cards";
import { SectionHeader, Rail, Column, Gap, PAGE_PAD } from "./Section";
import type { HomePayload, HomeMixedCard, HomeViewBody, HomeQueueItem, HomeFriendCard, QueueOrderBody, ToggleEpisodeBody, TrackResult, SetDroppedBody, ShowRefBody, ToggleMovieBody, ToWatchBody, ListPlaylistBody, FollowBody, UnfollowBody, ShowWatchedResult, UnmarkEpisodesBody, WatchStateBody, ForgetPositionBody } from "../contracts";
import { nextHomeView, sanitizeHomeView, sectionView, type HomeSection, type HomeView } from "@/core/homePrefs";
import { reorderHomePayload, towatchQueueOf } from "./queueOrder";
import { movieStopCard, type MovieStopCard } from "@/core/watchPosition";
import { pickStopAsk, type StopAskTarget } from "@/core/stoppedAsk";
import type { WeekSuggestPrefs } from "@/core/weekSuggest";
import type { UiStateBody } from "@/core/contracts/library";
import { HomeAllSheet, type AllSection } from "./HomeAllSheet";
import { FriendBadge, FriendsNames, FriendsWhoLine, whoOf } from "./Friends";
import { usePosterSizes } from "../posterSizes";
import { refreshWidgets } from "../widget/feed";
import { widgetBus } from "../widget/bus";
import { aimLibrary, libraryAimOf } from "../library/aim";
import { useStremio } from "../stremio/api";
import { useStremioAnswer } from "../stremio/useAnswer";
import { StremioCard } from "../stremio/StremioCard";
import { CinemaRail } from "../cinema/CinemaRail";
import { useObserve } from "expo-observe";

/**
 * ====== الرئيسيةُ الأصليّة — `app/page.tsx` بحذافيرها (Phase 11-H · H2/H3، D-1066) ======
 *
 * الحسابُ كلُّه في الخادم (`lib/homeCore.ts` ⇐ `GET /me/home`)؛ هذه الشاشةُ ترسم
 * ما يرسمه الويب بترتيب صاحبها: الترويسةُ ثمّ الأقسامُ الاثنا عشر بـ`prefs.order`،
 * وقسمٌ فارغٌ لا يُرسم (الشرطُ شرطُ الصفحة حرفاً). عرضُ الملصق من الكثافة
 * (٩٦ · ١١٨ · ١٤٨ — D-441) وسقفُ البطاقات من `cards` (`capCards`).
 *
 * H4: قائمةُ الضغط المطوّل (مضيفان: `library` لصفوف مكتبتي و`discover` للأصدقاء
 * والرائج — القائمةُ نفسُها في كلِّ سطح، D-229)، ورقةُ ترتيب الأقسام (`home-order`)،
 * ورقةُ الأولويّة للصفوف الأربعة (`queue-order` — الأبوابُ نفسُها التي تكتبها المكتبة)،
 * وورقةُ «الكلّ» لمسلسلاتي/أفلامي (سقفُ ٥٠ ثمّ بابُ المكتبة — D-733).
 * ⚖️ ما بقي ويباً بقرار: عدّادا المتابِعين (ورقةُ `FollowCountButton` بلا باب `v1` بعد).
 */
/* D-1615 — من `HomeHeader` لا رقمٌ ثانٍ: الرأسُ ٥٦ */
const HEADER_H = HOME_TOP_H;

/** A-24 «أ» — اسمُ المسلسل من حمولة الرئيسيّة (للمشاهدة · مسلسلاتي · القادم · أسبوعك)، أو `null` */
function titleInHome(d: HomePayload | undefined, id: number): string | null {
  if (!d) return null;
  const s = d.sections;
  const tv = [...s.towatch.all, ...s.upcoming].find((c) => c.kind === "tv" && c.id === id);
  return tv?.title ?? s.shows.items.find((c) => c.id === id)?.title ?? s.week.entries.find((w) => w.show_id === id)?.title ?? null;
}

export function HomeScreen() {
  const { t, tokens, me } = useApp();
  const listW = useListCardW();
  const router = useRouter();
  const qc = useQueryClient();
  const insets = useSafeAreaInsets();
  const navH = navHeight(insets.bottom);
  const { home, extras, backdropOf } = useHome();
  const d = home.data ?? null;
  /* K1 — `home.open`: من التركيب إلى أوّل رسمٍ فيه حمولة، و`cached` يفصل الكاشَ عن الشبكة كما في المكتبة.
     والإقلاعُ صار إلى الرئيسيّة ⇒ `coldstart.home` هنا، وهو يُسكت `coldstart.library` الذي صار يقيس «متى
     فُتحت المكتبةُ أوّلَ مرّة» لا الإقلاع */
  /* 🆕 A-56 — و`file`: حالُ الملفّ المحفوظ لحظةَ التركيب (٠ لا ملفّ · ١ أُعيد · ٢ ما زال يُقرأ) — يفصل «لا كاش» عن «كاشٌ بلا رئيسيّة» */
  /* 🆕 PF-05 — `cachedAtOpen`: من فتح من الكاش لا رحلةَ تخصّه، فلا تُنسب إليه أزمنةُ جلبٍ خلفيّ */
  const [[endOpen, cachedAtOpen]] = useState(() => {
    const cached = qc.getQueryData(HOME_KEY) ? 1 : 0;
    return [span("home.open", { cached, file: cacheFileState() }), cached] as const;
  });
  /* 🆕 D-1350 — أنميشنُ الفتح ينتظر هذه: الرئيسيّةُ معها حمولتُها (أو عرفت أنّها لن تصل) */
  const openReady = !!home.data || home.isError;
  useEffect(() => {
    if (openReady) opening.ready();
  }, [openReady]);
  /* 🆕 1.14.0 — `expo-observe`: اللحظةُ نفسُها «صالحةٌ للمس» في لوحة EAS (الأولى وحدَها تُحسب في الجلسة) */
  const { markInteractive } = useObserve();
  useEffect(() => {
    if (!d) return;
    afterPaint(() => {
      /* 🆕 PF-05 (وكيل الأداء ٨ ديسمبر) — من الشبكة: الرحلةُ ومراحلُ خادم الرئيسيّة على العلامة نفسِها (`takeHomeNet`) */
      endOpen((cachedAtOpen ? null : takeHomeNet()) ?? undefined);
      coldStartOnce("coldstart.home");
      markInteractive();
    });
  }, [d, endOpen, cachedAtOpen, markInteractive]);
  /* K3 — التبويبُ ثابت: «وصلتُ» عند كلِّ ظهورٍ لا عند التركيب وحدَه — ومعه أنّ للمجموعة رئيسيّةً يُرجع إليها */
  useFocusEffect(
    useCallback(() => {
      homeSeen();
      tabLanded("home");
    }, []),
  );
  useRefetchOnFocus(["home"]);
  /* 🆕 M4-fix2 — شارتا الظرف والجرس تُسألان وحدَهما (طلبٌ خفيف) عند الظهور والعودة من الخلفيّة — لا تنتظران الحمولةَ كلَّها */
  useBadges(!!d);
  /* D-1085 — الرئيسيّةُ رسمت حمولتَها: تُسخَّن «اكتشف» (التريلرات و«قوائم» معها) مرّةً في الجلسة بعد أن تهدأ */
  useEffect(() => {
    if (d) {
      warmDiscoverOnce();
      /* 🆕 1.12.7 — والصندوقُ إن لم تكن له نسخةٌ محفوظة (الظرفُ في رأس هذه الشاشة بابُه) */
      warmMessagesOnce();
      /* 🆕 T947 — والتقويمُ إن لم تكن له نسخة (`calendarData.ts`) */
      warmCalendarOnce();
    }
  }, [d]);
  /* 🆕 D-1238 — وملفُّ صاحب الحساب: صورتُه في رأس هذه الشاشة بابُه، فيُجلب قبل الضغطة (`profileData.ts`) */
  useEffect(() => {
    if (d) warmOwnProfile(d.header.username);
  }, [d]);
  const toastHost = useRef<ToastHostRef>(null);
  /* T782 — رقمُ آخر تأشيرٍ من «أكمل المشاهدة»: سؤالُ التقييم لا يأتي عن تأشيرٍ سبقه غيرُه */
  const markSeq = useRef(0);
  const scroll = useRef<ScrollViewInstance>(null);
  /* D-1318 — خطوةُ «ملفك» في الجولة تشير إلى الصورة، والصورةُ في رأس العمود: تُصعَد الصفحةُ قبل أن تُقاس */
  const avatarAnchor = useTourAnchor("home-avatar", () => scroll.current?.scrollTo({ y: 0, animated: true }));
  /* والجولةُ على الشاشة (عرضاً أو خطوةً) تُخفي تلميحَي الرئيسيّة — مخفيّان لا منزوعان، فلا يُحسبان مقروءَين */
  const tourBusy = useSyncExternalStore(tourStore.subscribe, tourStore.busy);
  /* 🆕 T357 — خطوةُ القائمة تفتح السحبةَ (`store.ts` — `step`) */
  const tourStep = useSyncExternalStore(tourStore.subscribe, tourStore.step);
  /* وعرضُ الجولة يظهر على الرئيسيّة وحدَها — فتقول هي إنّها الظاهرة (`store.ts`: لماذا لا تكفي حالةُ التبويبات) */
  useFocusEffect(
    useCallback(() => {
      tourStore.setHome(true);
      return () => tourStore.setHome(false);
    }, []),
  );
  const onError = useCallback(
    (e: unknown) => {
      const key = e instanceof ApiError ? e.error.message_key : "apiInternal";
      const msg = (t as unknown as Record<string, unknown>)[key];
      toastHost.current?.say(typeof msg === "string" ? msg : t.apiInternal);
    },
    [t],
  );

  /* ——— الملاحة: كلُّ بابٍ من الرئيسية يعود إليها (D-949 بـ`returnTo:"home"`) ——— */
  const back = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace("/web");
  }, [router]);
  /* D-1075 — رئيسيّةٌ رُفعت عند الإقلاع (`boot=1`): زرُّ الرجوع يخرج من التطبيق كما كان يفعل من
     الويب، لا يكشف رئيسيّةَ الويب المحمَّلةَ تحتها */
  const { switchTo, bootBack } = useBootRoot();
  /* K3 — الرجوعُ للتبويب الظاهر وحدَه: الجذورُ الأربعة مركَّبةٌ معاً، ومستمعٌ في تبويبٍ مخفيّ كان سيسبق الظاهر */
  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== "android") return;
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        if (bootBack("/home")) return true;
        back();
        return true;
      });
      return () => sub.remove();
    }, [back, bootBack]),
  );
  const [leaving, setLeaving] = useState(false);
  const openWeb = useCallback(
    (path: string) => {
      /* 🆕 11-N · N1 — ملفُّ الشخص أصليٌّ: رابطُه لا يفتح الويب (`member/open.ts`) */
      { const who = profileHandleOf(path); if (who) return openProfile(router, who, "home"); }
      /* 🆕 D-1213 — «النشاط» أصليّ: دفعٌ فوق هذه الشاشة لا بابٌ ويبيّ */
      if (path === "/activity") return void router.push({ pathname: "/activity", params: { from: "home" } });
      /* 🆕 D-1214 — و«الإحصائيات» (خاناتُ بطاقة الأرقام) كذلك */
      if (path === "/stats") return void router.push({ pathname: "/stats", params: { from: "home" } });
      /* 🆕 D-1317 — و«تقويم أعمالك» (عنوانُ شريط الأسبوع) شاشةٌ أصليّةٌ كذلك */
      if (path === "/calendar") return void router.push({ pathname: "/calendar", params: { from: "home" } });
      /* 🆕 D-1357 (V-C · C1) — و«تقييماتي» (عنوانُ قسم التقييمات و«الكلّ»): آخرُ بابٍ ويبيٍّ في أقسام الرئيسيّة */
      if (path === "/ratings") return void router.push({ pathname: "/ratings", params: { from: "home" } });
      /* 🆕 D-1352 (V-A) — «المجتمع» جذرٌ أصليٌّ خامس (D-1171) والشريطُ ينتقل إليه أصليّاً؛ عنوانُ «أصدقاؤك الآن» و«عرض
         الكلّ» كانا ما زالا يفتحان صفحةَ الويب. `/people` وحدَه — بلا استعلام — هو ما يُطلب من هذه الشاشة. */
      if (path === "/people") return void switchTo("/community");
      if (leaving) return;
      setLeaving(true);
      void shell.open(path, { returnTo: "home" }).then((layered) => {
        setLeaving(false);
        /* 🆕 K3b — ظهرت طبقةً ⇒ هذه الشاشةُ تبقى تحتها كما هي (لا نزعَ ولا بناء) */
        if (!layered) back();
      });
    },
    [leaving, back, router, switchTo],
  );
  const openTitle = useCallback((kind: "tv" | "movie", id: number) => router.push({ pathname: "/title/[kind]/[id]", params: { kind, id: String(id), from: "home" } }), [router]);
  const openList = useCallback((id: string) => router.push({ pathname: "/list/[id]", params: { id, from: "home" } }), [router]);

  /* 🆕 «من Stremio» (خطّةُ Stremio، ٢٢ أكتوبر) — بعد «أكمل المشاهدة» أينما كان في ترتيب العضو. الجوابُ يُخفي الإشارةَ فوراً
     ويُرسل بعد «تراجع» (`useStremioAnswer`)، وبلا منتظرةٍ لا قسم.
     🆕 هجرة ٢٣٧ — **لكلِّ عضو**: المجانيُّ يربط جهازاً واحداً فتصله أسئلتُه (كان لـLoopz+ وحده) */
  const stremioQ = useStremio(!!me);
  const stremioAns = useStremioAnswer(toastHost, { rateInCard: true });
  const stremioNode = useMemo(() => {
    const st = stremioQ.data;
    /* T415 — ما ينتظر نجومه يُرسم من نسخته أوّلاً: بعد حفظ الجواب تغيب الإشارةُ من «المنتظرة» عند إعادة الجلب */
    const rated = [...stremioAns.rating.values()].filter((x) => !stremioAns.hidden.has(x.id));
    if (!st && !rated.length) return null;
    const ids = new Set(rated.map((x) => x.id));
    const items = [...rated, ...(st?.items ?? []).filter((x) => !stremioAns.hidden.has(x.id) && !ids.has(x.id))];
    if (!items.length) return null;
    return (
      <StremioCard
        key="stremio"
        items={items}
        count={Math.max(items.length, (st?.count ?? 0) - stremioAns.hidden.size)}
        onAnswer={stremioAns.answer}
        onAll={() => router.push("/stremio")}
        onOpen={(x) => openTitle(x.kind, x.tmdb_id)}
        rating={stremioAns.rating}
        onRate={stremioAns.rate}
        onRateEpisode={stremioAns.rateEpisode}
        onSkipRate={stremioAns.skipRate}
        onAnswerMany={stremioAns.answerMany}
      />
    );
  }, [stremioQ.data, stremioAns.hidden, stremioAns.answer, stremioAns.answerMany, stremioAns.rating, stremioAns.rate, stremioAns.rateEpisode, stremioAns.skipRate, router, openTitle]);

  const openHref = useCallback(
    (href: string) => {
      const m = /^\/(show|movie)\/(\d+)/.exec(href);
      if (m) return openTitle(m[1] === "show" ? "tv" : "movie", Number(m[2]));
      /* 🆕 T375 — خانةُ «للمشاهدة» في رأس الرئيسيّة تفتح القائمةَ التي يفتحها «الكل» في قسمها: العددُ نفسُه والأعمالُ نفسُها
         (الويبُ يتجاهل `open` فيبقى على المكتبة كما كان) */
      if (href === "/library?open=towatch") return setAllSheet("towatch");
      /* K3 — المكتبةُ والبحثُ تبويبان: انتقالٌ إليهما لا دفعٌ فوق الرئيسيّة.
         🆕 T375 — **والتبويبُ والرفُّ في الرابط يُحملان إليها** (تسجيلُ أحمد: «أفلام» فتحت «مسلسلات» — كان `?filter=` يُرمى هنا) */
      if (href.startsWith("/library")) {
        const a = libraryAimOf(href);
        if (a) aimLibrary(a);
        return switchTo("/library");
      }
      if (href === "/search" || href.startsWith("/search?")) return switchTo("/search");
      openWeb(href);
    },
    [openTitle, openWeb, switchTo],
  );

  /* ——— وضعُ العرض: الكاشُ مصدرُه، وما في الطريق يسبقه مؤقّتاً (وصفةُ `HomeViewSwitch`) ———
     🆕 D-1323 (تسجيلُ أحمد ٨ أكتوبر: حفظ «بصري» ثمّ «مختصر» من «التخصيص» والرئيسيّةُ لم تتبدّل): كان هنا
     `viewLocal` يُكتب عند أوّل ضغطةٍ على المبدّل **ولا يُمحى أبداً**، فيحجب كلَّ ما يحفظه «التخصيص» (والأجهزةُ الأخرى)
     حتى إغلاق التطبيق — التبويبُ ثابتٌ لا يُفكّ (K3). الآن القيمةُ من `prefs.view` في الكاش، و`viewPending` يسبقها
     **ما دامت كتابةٌ في الطريق فقط**: ضغطتان متلاحقتان لا تومضان بردِّ الأولى، ثمّ يعود الحكمُ إلى الخادم.
     🆕 D-1321 — والدورةُ ثلاثةُ أوضاع (بصريّ ← مختصر ← مزدوج)، والكتاباتُ طابورٌ لا تتسابق على العمود (كالويب). */
  const [viewPending, setViewPending] = useState<HomeView | null>(null);
  /* D-1425 — كاشٌ محفوظٌ من نسخةٍ سابقة قد يحمل «مختصر» الذي لم يعد وضعاً: يُقرأ «مزدوجاً» كما يقرؤه الخادم */
  const view: HomeView = viewPending ?? sanitizeHomeView(d?.prefs.view);
  const viewQueue = useRef<Promise<unknown>>(Promise.resolve());
  const viewWanted = useRef<HomeView | null>(null);
  const toggleView = useCallback(() => {
    const next = nextHomeView(view);
    haptic.pick();
    viewWanted.current = next;
    setViewPending(next);
    const stamp = (v: HomeView) => qc.setQueryData<HomePayload>(HOME_KEY, (prev) => (prev ? { ...prev, prefs: { ...prev.prefs, view: v } } : prev));
    stamp(next);
    viewQueue.current = viewQueue.current
      .catch(() => {})
      .then(() => write<{ view: HomeView }>("/api/v1/me/prefs/home-view", { view: next } satisfies HomeViewBody))
      .catch(() => toastHost.current?.say(t.errViewSave))
      .finally(() => {
        /* آخرُ ما طُلب وحدَه يُنهي الانتظار — وردُّ جلبٍ أقدمَ وصل في الأثناء يُصحَّح قبل رفع الحجاب */
        if (viewWanted.current !== next) return;
        stamp(next);
        setViewPending(null);
      });
  }, [view, qc, t]);


  /* ——— «شاهدتُها» على بطاقة «أكمل المشاهدة» (D-437) — **تفاؤلٌ ثمّ كتابةٌ ثمّ إعادةُ جلب، بهذا الترتيب** ———
     D-1088 (بلاغُ أحمد على 1.11.9 بتسجيل: «الصحّ لا يعمل»): كانت الضغطةُ تكتب ثمّ **تنتظر إعادةَ جلب الرئيسيّة
     كاملةً** قبل أن تُظهر شيئاً — والجلبُ ثوانٍ على 5G — فبدت ميّتة؛ وأثناء الانتظار قفلٌ واحد (`busyKey`)
     يُسقط ضغطاتِ البطاقات الأخرى صامتةً. الآن وصفةُ `ContinueCard.mark` الويب حرفاً: البطاقةُ تتقدّم في
     الكاش فوراً (`setQueryData`)، والتوستُ فوراً، والخادمُ يلحق في الخلفيّة ثمّ يتجدّد الجلبُ بلا انتظار؛
     والفشلُ يعيد البطاقةَ ويقول سببَه. والقفلُ **لكلِّ بطاقةٍ وحدَها** كالويب. */
  const [busyKeys, setBusyKeys] = useState<ReadonlySet<string>>(() => new Set());
  const lock = useCallback((key: string, on: boolean) => {
    setBusyKeys((prev) => {
      const next = new Set(prev);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });
  }, []);
  /** التفاؤل: يُبدّل بطاقةً واحدةً في حمولة الرئيسيّة المكاشة — الوسمُ نفسُه الذي يعيده الخادم فلا سباق */
  const patchCard = useCallback(
    (key: string, fn: (c: HomePayload["sections"]["continue"][number]) => HomePayload["sections"]["continue"][number]) =>
      qc.setQueryData<HomePayload>(HOME_KEY, (prev) => (prev ? { ...prev, sections: { ...prev.sections, continue: prev.sections.continue.map((c) => (c.key === key ? fn(c) : c)) } } : prev)),
    [qc],
  );
  const [celebrate, setCelebrate] = useState<{ tmdbId: number; title: string; posterPath: string | null; aired: number } | null>(null);
  const markNext = useCallback(
    async (card: Extract<HomePayload["sections"]["continue"][number], { type: "show" }>) => {
      if (card.season == null || card.episode == null || busyKeys.has(card.key)) return;
      lock(card.key, true);
      haptic.success();
      const cur = { season: card.season, episode: card.episode };
      const body = { showTmdbId: card.id, season: cur.season, episode: cur.episode, runtime: card.runtime, title: card.title, posterPath: card.poster_path };
      /* الحلقةُ الأخيرةُ تُنهي المسلسل ⇐ احتفالٌ بدل «تراجع» — شرطُ `finishedAll` في `ContinueCard` الويب حرفاً */
      const finishedAll = card.aired > 0 && card.watched + 1 >= card.aired;
      /* التفاؤل كالويب (`bump` + `ep.e + 1`): العدّادُ والخيطُ والحلقةُ تتقدّم قبل ردّ الخادم؛ الانتقالُ بين
         المواسم لا تعرفه البطاقةُ فيصحّحه الجلبُ حين يصل — كما في الويب */
      /* 🆕 T821 — «وقفت عند…» موضعُ الحلقة التي خُتمت الآن: لا يُحمل إلى التالية (ويعود مع التراجع) */
      const advanced = (c: typeof card) => ({ ...c, position: undefined, watched: c.watched + 1, episode: cur.episode + 1, episode_label: `S${cur.season} E${cur.episode + 1}`, progress: c.aired > 0 ? Math.round(((c.watched + 1) / c.aired) * 100) : c.progress });
      const restored = (c: typeof card) => ({ ...c, position: card.position, watched: card.watched, episode: cur.episode, episode_label: card.episode_label, progress: card.progress });
      patchCard(card.key, (c) => (c.type === "show" ? advanced(c) : c));
      if (finishedAll) setCelebrate({ tmdbId: card.id, title: card.title, posterPath: card.poster_path, aired: card.aired });
      const saved = write<TrackResult>("/api/v1/track/episode", { ...body, watched: true } satisfies ToggleEpisodeBody)
        .then(() => {
          void qc.invalidateQueries({ queryKey: HOME_KEY });
          return true;
        })
        .catch((e) => {
          patchCard(card.key, (c) => (c.type === "show" ? restored(c) : c));
          setCelebrate(null);
          onError(e);
          return false;
        })
        .finally(() => lock(card.key, false));
      if (finishedAll) return;
      /* «تراجع» يعكس الكتابةَ نفسَها — بعد أن تصل، لا قبلها */
      let undone = false;
      const undo = () => {
        undone = true;
        patchCard(card.key, (c) => (c.type === "show" ? restored(c) : c));
        void saved.then((ok) => {
          if (!ok) return;
          write<TrackResult>("/api/v1/track/episode", { ...body, watched: false } satisfies ToggleEpisodeBody)
            .then(() => qc.invalidateQueries({ queryKey: HOME_KEY }))
            .catch(onError);
        });
      };
      /* 🆕 T782 (أحمد: «التقييم السريع يظهر حتى لو اشرت شفتها من الرئيسية») — إشعارُ «تراجع» يظهر **فوراً** كما كان، ثمّ يحلّ محلَّه
         سطرُ التقييم السريع (وهو يحمل «تراجع» نفسَه) بشروطٍ ثلاثة (مراجعةُ T782): وصلت الكتابةُ فعلاً، وعُرف من الموسم أنّ الحلقة
         بلا تقييم — فإن لم يصل الموسمُ في مهلته لا نسأل عن حلقةٍ لعلّها مقيَّمة —، ولم يلمس «تراجع» ولا أشّر بعدها شيئاً آخر */
      const mine = ++markSeq.current;
      const said = `${t.seasonEpLine(cur.season, cur.episode)} ✓`;
      toastHost.current?.say(said, { label: t.undoWatched, onPress: undo }, 6000, "success");
      const season = qc.fetchQuery(seasonQuery(card.id, cur.season, true)).catch(() => null);
      const late = new Promise<null>((r) => setTimeout(() => r(null), 4000));
      const [ok, ss] = await Promise.all([saved, Promise.race([season, late])]);
      const ep = ss?.episodes.find((e) => e.episode_number === cur.episode) ?? null;
      if (!ok || undone || mine !== markSeq.current || !ep || ep.my_rating != null) return;
      if (quickRate.ask({ showId: card.id, showName: card.title, posterPath: card.poster_path, season: cur.season, episode: cur.episode, name: ep.name || t.episodeNum(cur.episode), still: ep.still_path ?? card.backdrop_path, runtime: card.runtime, onUndo: undo }))
        toastHost.current?.hide?.(said);
    },
    [busyKeys, lock, patchCard, qc, onError, t],
  );

  /* ——— D-1079 — الصحُّ على بطاقات القوائم وطابور «للمشاهدة» — `ListContinueCard.mark` الويب ———
     الفيلمُ يُعلَّم مشاهَداً؛ والمسلسلُ يُختم كلُّه كما من صفحته (D-604): متابعةٌ أوّلاً إن لم يكن في
     المكتبة، ثمّ `show-watched` الذي يعيد ما أضافه. **والرجعةُ صادقة** (D-047): «تراجع» يحذف ما أضافته
     الضغطةُ وحدَها، ومن لم يكن متابعاً قبلها لا يبقى متابعاً بعدها (D-238). الإعادةُ تقلب البطاقةَ إلى
     التالي — وهو الفعلُ نفسُه. الاتّجاهُ الثاني في الويب ضغطةٌ ثانية؛ هنا توستُ «تراجع» كجارتها (D-437).
     D-1088 — والتفاؤلُ هنا أيضاً: العدّادُ يتقدّم فوراً والتالي يبدّله الجلبُ حين يصل. */
  const markListNext = useCallback(
    async (card: Exclude<HomePayload["sections"]["continue"][number], { type: "show" }>) => {
      if (busyKeys.has(card.key)) return;
      lock(card.key, true);
      haptic.success();
      const n = card.next;
      const before = card.watched;
      patchCard(card.key, (c) => (c.type === "show" ? c : { ...c, watched: c.watched + 1 }));
      let undo: (() => Promise<unknown>) | null = null;
      const saved = (async () => {
        if (n.kind === "movie") {
          await write<TrackResult>("/api/v1/track/movie", { movieTmdbId: n.id, runtime: null, watched: true } satisfies ToggleMovieBody);
          undo = () => write<TrackResult>("/api/v1/track/movie", { movieTmdbId: n.id, runtime: null, watched: false } satisfies ToggleMovieBody);
        } else {
          const followedHere = !n.followed;
          if (followedHere) await write<TrackResult>("/api/v1/track/follow", { tmdbId: n.id, mediaType: "tv", title: n.title ?? "", posterPath: n.poster_path } satisfies FollowBody);
          const res = await write<ShowWatchedResult>("/api/v1/track/show-watched", { showTmdbId: n.id } satisfies ShowRefBody);
          const added = res?.added ?? [];
          undo = async () => {
            if (added.length) await write<TrackResult>("/api/v1/track/episodes-unmark", { showTmdbId: n.id, episodes: added } satisfies UnmarkEpisodesBody);
            if (followedHere) await write<TrackResult>("/api/v1/track/unfollow", { tmdbId: n.id, mediaType: "tv" } satisfies UnfollowBody);
          };
        }
        void qc.invalidateQueries({ queryKey: HOME_KEY });
        return true;
      })()
        .catch((e) => {
          patchCard(card.key, (c) => (c.type === "show" ? c : { ...c, watched: before }));
          onError(e);
          return false;
        })
        .finally(() => lock(card.key, false));
      toastHost.current?.say(
        `${n.title ?? card.list_name} ✓`,
        {
          label: t.undoWatched,
          onPress: () => {
            patchCard(card.key, (c) => (c.type === "show" ? c : { ...c, watched: before }));
            void saved.then((ok) => {
              if (!ok || !undo) return;
              undo()
                .then(() => qc.invalidateQueries({ queryKey: HOME_KEY }))
                .catch(onError);
            });
          },
        },
        6000,
        "success",
      );
    },
    [busyKeys, lock, patchCard, qc, onError, t],
  );

  /* ——— الضغطُ المطوّل: مضيفان بقائمتَي الويب — «مكتبتي» لصفوفي و«اكتشف» لما ليس عندي ——— */
  const holdLib = useRef<HoldHostRef<CardItem>>(null);
  const holdDisc = useRef<HoldHostRef<CardItem>>(null);
  const [store] = useState(createCardStore);
  const invalidateHome = useCallback(() => void qc.invalidateQueries({ queryKey: HOME_KEY }), [qc]);
  /* 🆕 T606 — مفتاحا «أسبوعك» الفارغ: المفتاحُ يتبدّل فوراً في الورقة، والمقترحاتُ تُعاد من الخادم بعد الحفظ */
  const setWeekPrefs = useCallback(
    (next: WeekSuggestPrefs) => {
      qc.setQueryData<HomePayload>(HOME_KEY, (prev) =>
        prev ? { ...prev, sections: { ...prev.sections, week: { ...prev.sections.week, suggest_prefs: next } } } : prev,
      );
      write<{ ok: boolean }>("/api/v1/me/prefs/ui-state", { week: next } satisfies UiStateBody)
        .then(invalidateHome)
        .catch(invalidateHome);
    },
    [qc, invalidateHome],
  );
  const actLib = useCallback(
    async (a: HoldAction, item: CardItem) => {
      if (a === "review") {
        openTitle(item.kind, item.id);
        return;
      }
      try {
        if (a === "drop" || a === "resume") await write<unknown>("/api/v1/track/dropped", { tmdbId: item.id, mediaType: item.kind, dropped: a === "drop" } satisfies SetDroppedBody);
        else if (a === "next") await write<unknown>("/api/v1/track/next-episode", { showTmdbId: item.id } satisfies ShowRefBody);
        /* 🆕 D-1280 — «ابدأ» · «إيقاف مؤقّت» · «كمّل»: كتابةٌ ثمّ قراءةُ الرئيسيّة من جديد — العملُ ينتقل بين صفَّين،
           والخادمُ وحدَه يعرف موضعَه وحلقتَه التالية */
        else if (a === "start" || a === "pause" || a === "unpause") await write<unknown>("/api/v1/track/watch-state", { showTmdbId: item.id, state: a === "start" ? "started" : a === "pause" ? "paused" : null } satisfies WatchStateBody);
        else if (a === "remove") {
          /* «إزالة» لِما لم يبدأ — حذفٌ من المكتبة، ورجعتُه متابعةٌ من جديد (لا تقدّمَ يضيع: لم يبدأ) */
          await write<unknown>("/api/v1/track/unfollow", { tmdbId: item.id, mediaType: item.kind } satisfies UnfollowBody);
          toastHost.current?.say(
            t.holdRemoved,
            {
              label: t.undoWatched,
              onPress: () =>
                void write<unknown>("/api/v1/track/follow", { tmdbId: item.id, mediaType: item.kind, title: item.title, posterPath: item.posterPath } satisfies FollowBody)
                  .then(invalidateHome)
                  .catch(onError),
            },
            6000,
            "info",
          );
        }
        /* 🆕 T822 — «انسَ موضع التوقف»: يمسح الموضعَ وحدَه؛ الرئيسيّةُ تُقرأ من جديد فتغيب بطاقةُ الفيلم أو شارةُ الحلقة */
        else if (a === "forget") {
          await write<unknown>("/api/v1/track/forget-position", { tmdbId: item.id, mediaType: item.kind, season: item.stop?.season ?? null, episode: item.stop?.episode ?? null } satisfies ForgetPositionBody);
          /* صفحةُ الحلقة تحفظ جوابَها نصف دقيقة ولا وسمَ يبلغها: تُبطَل هنا كي لا يبقى السطرُ فيها بعد «انسَ» */
          if (item.kind === "tv") void qc.invalidateQueries({ queryKey: ["episode", item.id] });
        }
        else if (a === "rewatch") await write<unknown>("/api/v1/track/rewatch", { showTmdbId: item.id } satisfies ShowRefBody);
        else if (a === "all") {
          if (item.kind === "tv") await write<unknown>("/api/v1/track/show-watched", { showTmdbId: item.id } satisfies ShowRefBody);
          else await write<unknown>("/api/v1/track/movie", { movieTmdbId: item.id, runtime: null, watched: true } satisfies ToggleMovieBody);
        }
        invalidateHome();
      } catch (e) {
        onError(e);
        return false;
      }
    },
    [openTitle, invalidateHome, onError, t, qc],
  );
  /* D-1328 — إشعارُ «للمشاهدة» من الضغط المطوّل يمرّ بمضيف الرئيسيّة نفسِه */
  const sayHome = useCallback((text: string, tone: ToastTone) => toastHost.current?.say(text, undefined, undefined, tone), []);
  const actDiscBase = useCardActs<CardItem & { poster_path: string | null }>(store, { onReview: (c) => openTitle(c.kind, c.id), onError, say: sayHome });
  const actDisc = useCallback(
    async (a: HoldAction, item: CardItem) => {
      const ok = await actDiscBase(a, { ...item, poster_path: item.posterPath });
      if (ok && a !== "review") invalidateHome();
      return ok;
    },
    [actDiscBase, invalidateHome],
  );
  const holdLibOpen = useCallback((item: CardItem, anchor: CardAnchor) => holdLib.current?.open(item, anchor), []);
  const holdDiscOpen = useCallback((item: CardItem, anchor: CardAnchor) => holdDisc.current?.open(item, anchor), []);
  const asItemSame = useCallback((item: CardItem) => item, []);
  const toWatchOf = useCallback((item: CardItem) => toWatchState(store.mark(`${item.kind}-${item.id}`)), [store]);

  /* ——— الأوراق: ترتيبُ الأقسام · أولويّةُ صفٍّ · «الكلّ» ——— */
  const [queueRow, setQueueRow] = useState<QueueOrderBody["row"] | null>(null);
  /* 🆕 D-1353 — «الكلّ» والعنوانُ في كلِّ قسمٍ يفتحان ورقةَ القسم نفسِه (`HomeAllSheet`)؛ و`who`: أسماءُ أصدقاء عملٍ من الصفّ */
  const [allSheet, setAllSheet] = useState<AllSection | null>(null);
  const [who, setWho] = useState<HomeFriendCard | null>(null);
  /* D-1094 — «تمّ» يرتّب الصفَّ **فوراً** ثمّ يكتب (تسجيلُ أحمد على 1.11.9: رتّب «للمشاهدة» وضغط «تمّ»
     فبقي الصفُّ كما كان — الترتيبُ حُفظ فعلاً في `home_prefs` لكنّ الصفَّ ينتظر إعادةَ جلب الرئيسيّة كاملةً).
     الترتيبُ هنا `applyQueueOrder` نفسُها التي يرتّب بها الخادم — فالتفاؤلُ والجلبُ اللاحقُ يتّفقان حرفاً؛
     والفشلُ يعيد الحمولةَ السابقة ويقول سببَه. `towatchlist` لا يُرسم ترتيبُه في الرئيسيّة فيكفيه الجلب. */
  const saveQueue = useCallback(
    (row: QueueOrderBody["row"], keys: string[]) => {
      setQueueRow(null);
      const prev = qc.getQueryData<HomePayload>(HOME_KEY);
      if (prev) qc.setQueryData<HomePayload>(HOME_KEY, reorderHomePayload(prev, row, keys));
      write<{ done: true }>("/api/v1/me/prefs/queue-order", { row, keys } satisfies QueueOrderBody)
        .then(invalidateHome)
        .catch((e) => {
          if (prev) qc.setQueryData<HomePayload>(HOME_KEY, prev);
          onError(e);
        });
    },
    [qc, invalidateHome, onError],
  );
  /* «للمشاهدة» في «تابِع المشاهدة» — `setToWatchQueue` الويب: تفاؤلٌ لا، كتابةٌ ثمّ إعادةُ جلب وتوست؛ الاهتزازُ من الباب الواحد */
  const [toWatchBusy, setToWatchBusy] = useState(false);
  const setToWatch = useCallback(
    async (on: boolean) => {
      if (toWatchBusy) return;
      setToWatchBusy(true);
      haptic.pick();
      try {
        await write<{ on: boolean }>("/api/v1/me/prefs/to-watch", { on } satisfies ToWatchBody);
        await qc.invalidateQueries({ queryKey: HOME_KEY });
        toastHost.current?.say(on ? t.listPlaylistOnToast : t.listPlaylistOffToast, undefined, undefined, on ? "success" : "info");
      } catch (e) {
        onError(e);
      } finally {
        setToWatchBusy(false);
      }
    },
    [toWatchBusy, qc, onError, t],
  );
  /* 🆕 T915 (بلاغُ فيديو أحمد ١١ ديسمبر: «بعضها تشغيل و ايقاف القائمة لا يعمل») — **مفتاحُ «تشغيل» على كلِّ قائمةٍ في صفّ القوائم**:
     كان «طابور الأفلام» وحده يُمرَّر له كاتب، فيُرسم مفتاحُ البقيّة معطَّلاً (`disabled` حين لا `onPlaylist`) فتعبر اللمسةُ إلى
     البطاقة وتفتح القائمة. الكاتبُ هو كاتبُ المكتبة نفسُه (`/api/v1/lists/playlist` — لقائمتي أو لمحفوظتي): تفاؤلٌ في كاش
     الرئيسيّة مع تراجُع، ثمّ إعادةُ جلبٍ لأنّ صفَّ «أكمل المشاهدة» يتبدّل معه، وحارسٌ لكلِّ قائمةٍ وحدَها */
  const [listPlayBusy, setListPlayBusy] = useState<string | null>(null);
  /* الحارسُ لكلِّ قائمةٍ وحدَها في مرجعٍ (ضغطتان في الإطار نفسِه تُصدّان قبل الرسم)، فمفتاحُ قائمةٍ أخرى لا يُبلَع أثناء كتابة الأولى */
  const listPlayInFlight = useRef(new Set<string>());
  const setListPlay = useCallback(
    async (listId: string, on: boolean) => {
      if (listPlayInFlight.current.has(listId)) return;
      listPlayInFlight.current.add(listId);
      setListPlayBusy(listId);
      haptic.pick();
      const flip = (p: HomePayload | undefined, v: boolean): HomePayload | undefined =>
        p ? { ...p, sections: { ...p.sections, lists: { ...p.sections.lists, cards: p.sections.lists.cards.map((c) => (c.id === listId ? { ...c, playlist: v } : c)) } } } : p;
      qc.setQueryData<HomePayload>(HOME_KEY, (p) => flip(p, on));
      try {
        await write<{ on: boolean }>("/api/v1/lists/playlist", { listId, on } satisfies ListPlaylistBody);
        toastHost.current?.say(on ? t.listPlaylistOnToast : t.listPlaylistOffToast, undefined, undefined, on ? "success" : "info");
        /* التوستُ فورَ الكتابة، والجلبُ بعده بلا انتظار: صفُّ «أكمل المشاهدة» يتبدّل حين يصل */
        void qc.invalidateQueries({ queryKey: HOME_KEY });
        void qc.invalidateQueries({ queryKey: qk.list(listId) });
      } catch (e) {
        qc.setQueryData<HomePayload>(HOME_KEY, (p) => flip(p, !on));
        onError(e);
      } finally {
        listPlayInFlight.current.delete(listId);
        setListPlayBusy((b) => (b === listId ? null : b));
      }
    },
    [qc, onError, t],
  );
  const queueItemsOf = useCallback((items: HomeQueueItem[]) => items.map((q) => ({ key: q.key, title: q.title ?? "", poster_path: q.poster_path, media_type: q.media_type ?? ("movie" as const) })), []);

  /* ——— 🆕 الودجتات: كلُّ تحميلٍ للرئيسيّة يجدّدها (وكلُّ فعلٍ يبطل الرئيسيّة يعيد تحميلها) — `widget/feed.ts` ——— */
  useEffect(() => {
    if (d) void refreshWidgets();
  }, [d]);

  /* ——— 🆕 ما يصل من الودجت: «الكل» يفتح ورقةَ القسم، و«ابدأ» من الخانة الباهتة يترك هنا توستَ «تراجع» ——— */
  useEffect(
    () =>
      widgetBus.subscribe((e) => {
        if (e.type === "all") {
          setAllSheet(e.section);
          return;
        }
        /* 🆕 T884 — رابطٌ من الموقع لا شاشةَ له: رسالةٌ على الرئيسيّة بدل أن يُفتح الويبُ داخل التطبيق */
        if (e.type === "link-missing") {
          toastHost.current?.say(t.linkOpenFailed);
          return;
        }
        /* A-24 «أ» — الرابطُ قد يأتي من خارج الودجت، فالسؤالُ قبل الكتابة، والعنوانُ من حمولة الرئيسيّة لا من الرابط.
           عملٌ ليس في الحمولة يُسأل عنه بلا اسم — لا نصَّ يأتي من خارج التطبيق */
        const title = titleInHome(qc.getQueryData<HomePayload>(HOME_KEY), e.id);
        const start = () =>
          void write<unknown>("/api/v1/track/watch-state", { showTmdbId: e.id, state: e.action === "start" ? "started" : null } satisfies WatchStateBody)
            .then(() => qc.invalidateQueries({ queryKey: HOME_KEY }))
            .then(() => {
              void refreshWidgets(true);
              toastHost.current?.say(
                title ? t.widgetStartedToast(title) : t.widgetStartedToastAny,
                {
                  label: t.undoWatched,
                  onPress: () =>
                    void write<unknown>("/api/v1/track/watch-state", { showTmdbId: e.id, state: e.action === "start" ? null : "paused" } satisfies WatchStateBody)
                      .then(() => qc.invalidateQueries({ queryKey: HOME_KEY }))
                      .catch(onError),
                },
                6000,
                "success",
              );
            })
            .catch(onError);
        toastHost.current?.say(title ? t.widgetStartAsk(title) : t.widgetStartAskAny, { label: t.widgetStartYes, onPress: start }, 8000);
      }),
    [t, qc, onError],
  );

  /* ——— الرأسُ يختفي بالتمرير كالويب (`chrome-top`)، والغلافُ ثابتٌ خلفه ——— */
  const chrome = useChromeHide();
  const topH = insets.top + HEADER_H;
  /* 🆕 T530 — والسحبُ يجدّد عددَ «بانتظار تقييمك» مع الرئيسيّة */
  const refresh = usePullRefresh([HOME_KEY, HOME_EXTRAS_KEY, RATE_QUEUE_KEY], topH);
  /* 🆕 D-1377 — لا خطَّ تحت رأس الرئيسيّة أبداً (أحمد: «شيل الخط»؛ كان يظهر بعد أوّل تمرير — D-1233)، فلا حالةَ تُتابَع هنا */
  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => chrome.onScroll(e), [chrome]);
  const bottomPad = navH + 24;

  /* 🆕 D-1379 — المقاساتُ من مصدرٍ واحد وبنسبة عرض الشاشة (المرجعُ جهازُ خالد ٤١٢) */
  const sizes = usePosterSizes(d?.prefs.density ?? "comfortable");
  const posterW = sizes.posterW;
  const contSize = useMemo(() => ({ w: sizes.continueW, h: sizes.continueH }), [sizes.continueW, sizes.continueH]);
  const cap = useCallback((n: number) => (d ? capCards(n, d.prefs.cards) : n), [d]);

  useEffect(() => {
    if (!d) return;
    const m = new Map<string, { saved: boolean; progress: number; completed: boolean; dropped: boolean } | null>();
    for (const r of [...d.sections.friends, ...(extras.data?.trending ?? [])]) {
      const saved = "saved" in r ? r.saved : r.added;
      m.set(`${r.kind}-${r.id}`, saved || r.watched ? { saved: saved && !r.watched, progress: r.watched ? 100 : 0, completed: r.watched, dropped: false } : null);
    }
    store.setBase(m);
  }, [d, extras.data, store]);
  const watchStates = d?.watch_states;
  const asItem = useCallback(
    /* 🆕 D-1280 — `known`: الصفُّ يعرف تقدّمَ العمل حقّاً («للمشاهدة» · «مسلسلاتي» · «أفلامي»)، فيُعلن «لم يبدأ».
       صفٌّ بلا تقدّم («تقييماتي») لا يعلنه — وإلّا عرضت القائمةُ «إزالة» فوق عملٍ مُشاهَد. و`watchStates` خريطةُ
       الخادم: «ابدأ» ضُغط أو «إيقاف مؤقّت»، في أيِّ صفٍّ ظهر العمل */
    (c: { key: string; kind: "tv" | "movie"; id: number; title: string; poster_path: string | null; progress?: number | null; count?: number | null; watched?: boolean; known?: boolean }): CardItem => {
      const completed = c.watched === true || (c.progress ?? 0) >= 100;
      const state = c.kind === "tv" ? watchStates?.[String(c.id)] : undefined;
      return {
        key: c.key,
        kind: c.kind,
        id: c.id,
        title: c.title,
        posterPath: c.poster_path,
        progress: c.progress ?? 0,
        count: c.count ?? undefined,
        completed,
        dropped: false,
        unstarted: c.known === true && !completed && !state && (c.kind === "movie" || (c.progress ?? 0) === 0),
        paused: state === "paused" && !completed,
      };
    },
    [watchStates],
  );
  const pressItem = useCallback((it: CardItem) => openTitle(it.kind, it.id), [openTitle]);
  /* 🆕 T822 — عنصرُ قائمة الضغط المطوّل لبطاقة «تابِع المشاهدة»: المسلسلُ بقائمته المعهودة (ومعها «انسَ موضع التوقف» حين لحلقته
     موضع)، والفيلمُ الواقفُ بقائمته القصيرة (`stopOnly`) */
  const holdItemOf = useCallback(
    (c: Extract<HomePayload["sections"]["continue"][number], { type: "show" }> | MovieStopCard): CardItem =>
      c.type === "movie"
        ? { key: c.key, kind: "movie", id: c.id, title: c.title, posterPath: c.poster_path, progress: 0, completed: false, dropped: false, stopOnly: true, stop: {} }
        : { key: c.key, kind: "tv", id: c.id, title: c.title, posterPath: c.poster_path, progress: c.progress, completed: false, dropped: false, noNext: true, ...(c.position && c.season != null && c.episode != null ? { stop: { season: c.season, episode: c.episode } } : {}) },
    [],
  );

  /* ——— 🆕 T839 — «كمّلت …؟»: سؤالٌ واحدٌ تحت «أكمل المشاهدة» عن توقّفٍ مرّ عليه يوم (`core/stoppedAsk`) ——— */
  /* «الآن» يُقرأ مرّةً عند فتح الشاشة: السؤالُ لا يظهر فجأةً وسط التصفّح لأنّ دقيقةً أكملت اليوم */
  const [askNow, setAskNow] = useState(() => Date.now());
  /* …لكنّ التطبيقَ يبقى حيّاً أيّاماً (مراجعةٌ مستقلّة): «الآن» مجمَّداً عند أوّل فتحٍ لا يبلغ معه توقّفٌ لاحقٌ يومَه أبداً. فيُحدَّث حين
     تعود الشاشةُ إلى الواجهة (تبويبٌ أو رجوعٌ من الخلفيّة) — لحظةٌ لا تصفّحَ فيها */
  useFocusEffect(useCallback(() => setAskNow(Date.now()), []));
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") setAskNow(Date.now());
    });
    return () => sub.remove();
  }, []);
  const [askBusy, setAskBusy] = useState(false);
  type AskCard = Extract<HomePayload["sections"]["continue"][number], { type: "show" }> | MovieStopCard;
  type Ask = StopAskTarget & { card: AskCard; ask_key: string };
  /* التفاؤل: البطاقةُ (أو شارةُ موضعها) تغيب مع الجواب فيغيب السؤالُ معها — لا ينتظر جلبَ الرئيسيّة فيُضغط مرّتين */
  const askGone = useCallback(
    (a: Ask) =>
      qc.setQueryData<HomePayload>(HOME_KEY, (prev) =>
        prev
          ? {
              ...prev,
              sections: {
                ...prev.sections,
                continue_movies: a.kind === "movie" ? (prev.sections.continue_movies ?? []).filter((m) => m.id !== a.id) : prev.sections.continue_movies,
                /* T856 — وعددُ «أفلام أشاهدها» معها، فلا تبقى البطاقةُ مجمّعةً بفيلمٍ واحد حتى تعود الرئيسيّة */
                continue_movies_total: a.kind === "movie" && prev.sections.continue_movies_total != null ? Math.max(0, prev.sections.continue_movies_total - 1) : prev.sections.continue_movies_total,
                continue: a.kind === "tv" ? prev.sections.continue.map((c) => (c.key === a.card.key && c.type === "show" ? { ...c, position: undefined } : c)) : prev.sections.continue,
              },
            }
          : prev,
      ),
    [qc],
  );
  /* 🆕 T-CHK (أحمد ١١ ديسمبر: «لا يمكن التأشير على الفلم اني شاهدته» ثمّ «أ»: زرٌّ دائريٌّ في زاوية البطاقة الفارغة، والضغطةُ المطوّلةُ
     باقية) — **فعلٌ واحدٌ لبابين**: ✓ بطاقة الفيلم الموقوف و«أكملته» في سؤال «كمّلت …؟» يكتبان الكتابةَ نفسَها بالتفاؤل نفسِه و«تراجع» نفسِه.
     كان هذا الجسمُ داخل `askDone` وحده، فلم يكن على البطاقة صحٌّ أصلاً (`onCheck` غائبٌ للفيلم) */
  const finishMovie = useCallback(
    async (card: MovieStopCard, said: string) => {
      haptic.success();
      const movie = (watched: boolean) => write<TrackResult>("/api/v1/track/movie", { movieTmdbId: card.id, runtime: null, watched } satisfies ToggleMovieBody);
      qc.setQueryData<HomePayload>(HOME_KEY, (prev) =>
        prev
          ? {
              ...prev,
              sections: {
                ...prev.sections,
                continue_movies: (prev.sections.continue_movies ?? []).filter((m) => m.id !== card.id),
                continue_movies_total: prev.sections.continue_movies_total != null ? Math.max(0, prev.sections.continue_movies_total - 1) : prev.sections.continue_movies_total,
              },
            }
          : prev,
      );
      try {
        await movie(true);
        invalidateHome();
        /* الموضعُ لا يُمسح بالتأشير (الخادمُ يُخفي بطاقةَ ما شوهد)، فـ«تراجع» يعيد البطاقةَ بموضعها كما كانت. وفيلمٌ أدخله التأشيرُ
           المكتبةَ يخرج منها (D-238: من لم يكن متابعاً قبلها لا يبقى متابعاً بعدها) — `followed` غائبٌ من خادمٍ أقدم ⇒ لا يُخرَج شيء */
        const wasOut = card.followed === false;
        const undo = () =>
          void movie(false)
            .then(() => (wasOut ? write<unknown>("/api/v1/track/unfollow", { tmdbId: card.id, mediaType: "movie" } satisfies UnfollowBody) : undefined))
            .then(invalidateHome)
            .catch(onError);
        toastHost.current?.say(said, { label: t.undoWatched, onPress: undo }, 6000, "success");
      } catch (e) {
        invalidateHome();
        onError(e);
      }
    },
    [qc, invalidateHome, onError, t],
  );
  const askDone = useCallback(
    async (a: Ask) => {
      /* الحلقة: ✓ البطاقة نفسُه (تفاؤلُه و«تراجعُه» والتقييمُ السريع) — لا طريقَ ثانٍ للتأشير */
      if (a.card.type === "show") return void markNext(a.card);
      setAskBusy(true);
      try {
        await finishMovie(a.card, t.stopAskDoneToast);
      } finally {
        setAskBusy(false);
      }
    },
    [markNext, finishMovie, t],
  );
  /* «لسا بكمّله»: يُحفظ في الحساب (لا يُسأل في جهازٍ آخر)، والبطاقةُ باقية. **الأزرارُ مقفلةٌ حتى يعود الردّ** (مراجعةٌ مستقلّة):
     السؤالُ التالي يظهر فوراً تحت الإصبع نفسِه، وضغطةٌ ثانيةٌ كانت ستجيب عن عملٍ لم يُقرأ — وكتابتان معاً تُضيع إحداهما على الخادم.
     والردُّ `ok:false` فشلٌ كغيره (الفعلُ يبتلع أخطاءَه): يُعاد السؤالُ ويُقال إنّ الحفظ تعذّر، لا يعود صامتاً */
  const askKeep = useCallback(
    async (a: Ask) => {
      setAskBusy(true);
      haptic.pick();
      qc.setQueryData<HomePayload>(HOME_KEY, (prev) => (prev ? { ...prev, stop_ask_kept: [...(prev.stop_ask_kept ?? []), a.ask_key] } : prev));
      try {
        const r = await write<{ ok: boolean }>("/api/v1/me/prefs/ui-state", { addStopAsk: a.ask_key } satisfies UiStateBody);
        if (!r.ok) throw new Error("not saved");
      } catch (e) {
        qc.setQueryData<HomePayload>(HOME_KEY, (prev) => (prev ? { ...prev, stop_ask_kept: (prev.stop_ask_kept ?? []).filter((k) => k !== a.ask_key) } : prev));
        onError(e);
      } finally {
        invalidateHome();
        setAskBusy(false);
      }
    },
    [qc, invalidateHome, onError],
  );
  /* «ما بكمّله»: «انسَ موضع التوقف» نفسُه في قائمة الضغط المطوّل (`actLib`) — فعلٌ واحدٌ ببابَين */
  const askLeave = useCallback(
    async (a: Ask) => {
      setAskBusy(true);
      haptic.pick();
      const item = holdItemOf(a.card);
      askGone(a);
      const ok = await actLib("forget", item);
      if (ok === false) invalidateHome();
      setAskBusy(false);
    },
    [holdItemOf, askGone, actLib, invalidateHome],
  );

  /* ——— الأقسام: مفتاحٌ ⇐ عقدةٌ، والغائبُ لا يُرسم (خريطةُ `sections` في الصفحة حرفاً) ——— */
  const sections = useMemo(() => {
    if (!d) return null;
    const s = d.sections;
    /* 🆕 T822 — **أفلامٌ وقف في منتصفها تتقدّم الصفّ**: أقربُ ما يُكمَل الآن، وتصل في حقلٍ بجانب `continue` (العقد) فتُضمّ هنا.
       خارج ترتيب صاحب الصفّ عمداً: تأتي وتذهب مع التشغيل، وليست في طابور «إعادة الترتيب» */
    const stoppedCards = (s.continue_movies ?? []).map(movieStopCard);
    /* 🆕 T856 — **«أفلام أشاهدها» بطاقةٌ واحدة** (خالد ٨ ديسمبر «١أ»، و«٣أ»: من فيلمين — والواحدُ ببطاقته كما كان): وجهُها أحدثُ فيلمٍ وقف
       فيه، وعددُها من الخادم (مدّةُ الحفظ كلُّها — لا الثلاثةُ التي تحملها الرئيسيّة)، وضغطتُها تفتح ورقتَها */
    const stoppedTotal = s.continue_movies_total ?? 0;
    /* العددُ غائبٌ = خادمٌ أقدمُ بلا `/me/watching` ⇒ لا تجميع: ورقةٌ بلا قائمتها تفرغ (مراجعةٌ مستقلّة) */
    const grouped = stoppedCards.length > 0 && s.continue_movies_total != null && stoppedTotal >= 2;
    const contCards = [...(grouped ? stoppedCards.slice(0, 1) : stoppedCards), ...s.continue];
    /* 🆕 T839 — من يُسأل عنه: بطاقاتُ هذا الصفّ التي لها موضع. حمولةٌ بلا `stop_ask_kept` (خادمٌ أقدم أو مخبأٌ قديم) لا يُسأل معها —
       لا يُعرف ما أُجيب عنه؛ والجولةُ لا يُزاحَم مسارُها بسؤال */
    const askTargets: (StopAskTarget & { card: AskCard })[] = [];
    /* «كمّلت …؟» يُسأل عن كلِّ فيلمٍ واقفٍ وصل، لا عن وجه البطاقة المجمّعة وحده */
    for (const c of [...stoppedCards, ...s.continue]) {
      if (c.type === "movie") askTargets.push({ kind: "movie", id: c.id, title: c.title, season: null, episode: null, position: c.position, card: c });
      else if (c.type === "show" && c.position) askTargets.push({ kind: "tv", id: c.id, title: c.title, season: c.season, episode: c.episode, position: c.position, card: c });
    }
    const ask = d.stop_ask_kept && !tourBusy ? pickStopAsk(askTargets, d.stop_ask_kept, askNow) : null;
    const mixedRow = (x: HomeMixedCard) => <MediaRow key={x.key} title={x.title} subtitle={mixedRowSubtitle(x)} posterPath={x.poster_path} progress={x.progress} onPress={() => openTitle(x.kind, x.id)} />;
    const posterRow = (items: CardItem[], hold: typeof holdLibOpen = holdLibOpen) => <Rail>{items.map((it) => <PosterCard key={it.key} item={it} width={posterW} onPress={pressItem} onHold={hold} />)}</Rail>;
    /* 🗑️ D-1488 — «رتّب الأقسام» غادر رؤوسَ الأقسام الخمسة (أحمد ٢٠ أكتوبر: «شيلها منها»)؛ البابُ صار بطاقةَ «خصّص رئيسيتك» آخرَ الصفحة والإعدادات */
    const map: Record<HomeSection, React.ReactNode> = {
      continue:
        contCards.length > 0 ? (
          <View key="continue">
            {/* 🆕 D-1507 — بطاقةُ «طابور الأفلام» تفتح ورقتَه (ترتيبُه و✓) بدل صفحة أوّل فيلمٍ فيه */}
            {/* 🆕 R266 — مبدّلُ العرض في رأس القسم الذي يغيّره وحدَه (لا بطاقةُ الأرقام ولا الرأس): يغيب مع القسم، ويُخفيه
                مفتاحُ «زر عرض أكمل المشاهدة» في التخصيص (`viewSwitch`؛ الغائبُ في حمولةٍ أقدم = ظاهر) */}
            <SectionHeader title={t.continueWatching} icon="play" onTitle={() => setAllSheet("continue")} action={d.prefs.viewSwitch !== false ? <HomeViewSwitch view={view} onToggle={toggleView} /> : undefined} seeAll={contCards.length > 1 ? t.allWord : undefined} onSeeAll={() => setAllSheet("continue")} />
            {sectionView(view, "continue") === "compact" ? (
              <Column>{contCards.map((c) => <ContinueCard key={c.key} card={c} size={contSize} variant="row" group={grouped && c.type === "movie" ? stoppedTotal : undefined} backdropPath={c.type === "show" || c.type === "movie" ? c.backdrop_path : backdropOf(c.next.kind, c.next.id)} onPress={() => (c.type === "movie" ? (grouped ? setAllSheet("watching") : openTitle("movie", c.id)) : c.type === "show" ? openTitle("tv", c.id) : c.type === "towatch" ? setAllSheet("queue") : openList(c.list_id))} onCheck={c.type === "movie" ? (grouped ? undefined : () => void finishMovie(c, `${c.title} ✓`)) : c.type === "show" ? () => void markNext(c) : () => void markListNext(c)} busy={busyKeys.has(c.key)} onHold={c.type === "show" || (c.type === "movie" && !grouped) ? (anchor) => holdLibOpen(holdItemOf(c), anchor) : undefined} />)}</Column>
            ) : (
              <Rail>{contCards.map((c) => <ContinueCard key={c.key} card={c} size={contSize} variant="card" group={grouped && c.type === "movie" ? stoppedTotal : undefined} backdropPath={c.type === "show" || c.type === "movie" ? c.backdrop_path : backdropOf(c.next.kind, c.next.id)} onPress={() => (c.type === "movie" ? (grouped ? setAllSheet("watching") : openTitle("movie", c.id)) : c.type === "show" ? openTitle("tv", c.id) : c.type === "towatch" ? setAllSheet("queue") : openList(c.list_id))} onCheck={c.type === "movie" ? (grouped ? undefined : () => void finishMovie(c, `${c.title} ✓`)) : c.type === "show" ? () => void markNext(c) : () => void markListNext(c)} busy={busyKeys.has(c.key)} onHold={c.type === "show" || (c.type === "movie" && !grouped) ? (anchor) => holdLibOpen(holdItemOf(c), anchor) : undefined} />)}</Rail>
            )}
            {ask ? <StoppedAsk target={ask} now={askNow} busy={askBusy || busyKeys.has(ask.card.key)} onDone={() => void askDone(ask)} onKeep={() => void askKeep(ask)} onLeave={() => void askLeave(ask)} /> : null}
          </View>
        ) : null,
      week: (
        <WeekStrip
          key="week"
          days={s.week.days}
          entries={s.week.entries}
          expectedLabel={s.week.expected_label}
          onDay={(id, kind) => openTitle(kind ?? "tv", id)}
          onCalendar={() => openWeb("/calendar")}
          suggest={s.week.suggest}
          suggestPrefs={s.week.suggest_prefs}
          onTitle={openTitle}
          onSuggestPrefs={setWeekPrefs}
        />
      ),
      towatch:
        s.towatch.items.length > 0 ? (
          <View key="towatch">
            <SectionHeader title={t.libToWatch} icon="bookmark" onTitle={() => setAllSheet("towatch")} seeAll={s.towatch.all.length > 1 ? t.allWord : undefined} onSeeAll={() => setAllSheet("towatch")} />
            {sectionView(view, "towatch") === "compact" ? <Column>{s.towatch.items.slice(0, cap(s.towatch.items.length)).map(mixedRow)}</Column> : posterRow(s.towatch.items.slice(0, cap(s.towatch.items.length)).map((x) => ({ ...asItem({ key: x.key, kind: x.kind, id: x.id, title: x.title, poster_path: x.poster_path, progress: x.progress, known: true }), noNext: true })))}
          </View>
        ) : null,
      upcoming:
        s.upcoming.length > 0 ? (
          <View key="upcoming">
            <SectionHeader title={t.libUpcoming} icon="hourglass" onTitle={() => setAllSheet("upcoming")} seeAll={s.upcoming.length > cap(s.upcoming.length) ? t.allWord : undefined} onSeeAll={() => setAllSheet("upcoming")} />
            <Column>
              {s.upcoming.slice(0, cap(s.upcoming.length)).map((x) => {
                const ep = extras.data?.upcoming_eps[x.key] ?? x.ep;
                /* 🆕 D-1323 (بلاغُ أحمد ٨ أكتوبر: «الصورة تجي، وإذا غيّرت الوضع ورجعت للبصري تصير رصاصيّة»): الشكلان كانا
                   بمفتاحٍ واحد، فيبقى الصفُّ حيّاً عند التبديل ويُستبدل جوفُه — وصورةٌ تُنشأ داخل صفٍّ قائمٍ تبقى بلا رسم.
                   «أكمل المشاهدة» و«للمشاهدة» يُهدمان ويُبنيان عند التبديل ولا يصيبهما ذلك؛ **فمفتاحٌ لكلِّ شكلٍ يجعل
                   «القادم» مثلَهما.** ⚠️ السببُ في مكتبة الصور غيرُ مثبتٍ من الحاوية — إن بقي الرماديّ فالتشخيصُ يُعاد. */
                return sectionView(view, "upcoming") === "compact" ? (
                  <MediaRow key={`c:${x.key}`} chip={x.badge} title={x.title} subtitle={ep ?? x.subtitle} onPress={() => openTitle(x.kind, x.id)} />
                ) : (
                  <MediaRow key={`v:${x.key}`} title={[x.badge, ep].filter(Boolean).join(" · ")} subtitle={x.title} posterPath={x.poster_path} onPress={() => openTitle(x.kind, x.id)} />
                );
              })}
            </Column>
          </View>
        ) : null,
      shows:
        s.shows.items.length > 0 ? (
          <View key="shows">
            <SectionHeader title={t.myShows} icon="tv" onTitle={() => setAllSheet("shows")} seeAll={t.allWord} onSeeAll={() => setAllSheet("shows")} />
            {posterRow(s.shows.items.slice(0, cap(s.shows.items.length)).map((i) => asItem({ key: `ms-${i.id}`, kind: "tv", id: i.id, title: i.title, poster_path: i.poster_path, progress: i.progress, count: i.count, watched: i.badge_tone === "watched", known: true })))}
          </View>
        ) : null,
      movies:
        s.movies.items.length > 0 ? (
          <View key="movies">
            <SectionHeader title={t.myMovies} icon="film" onTitle={() => setAllSheet("movies")} seeAll={t.allWord} onSeeAll={() => setAllSheet("movies")} />
            {posterRow(s.movies.items.slice(0, cap(s.movies.items.length)).map((m) => asItem({ key: `mm-${m.id}`, kind: "movie", id: m.id, title: m.title, poster_path: m.poster_path, progress: m.progress, known: true })))}
          </View>
        ) : null,
      recap: s.recap ? (
        <View key="recap">
          <SectionHeader
            title={t.recapTitle}
            icon="book"
            /* 🆕 T928 (أحمد ١١ ديسمبر بلقطة: «احذف الشير من هنا») — زرُّ المشاركة خرج من رأس «آخر ما شاهدت»؛ مشاركةُ سجلّ المشاهدة
               باقيةٌ في «النشاط» (`HistoryShareSheet`) */
            seeAll={t.seeAll}
            /* 🆕 T954 — «الكل» في «آخر ما شاهدت» يفتح «يوميات» (سجلُّ المشاهدة)، لا «النشاط» الذي صار تقييماتٍ ومراجعاتٍ وقوائم */
            onSeeAll={() => router.push({ pathname: "/diary", params: { from: "home" } })}
          />
          {s.recap.items?.length ? (
            /* 🆕 T914 (أحمد «٣٥ ب» و«٣٧ أ»: «آخر ما شاهدت» كنشاط Letterboxd) — السطرُ خافتاً تحت العنوان، ثمّ آخرُ أربعة أعمال:
               عددُ حلقات المسلسل داخل الملصق، وتقييمي وخطوطُ مراجعتي تحته (أحمد: «كلمة ٤ حلقات داخل البوستر والرموز تحت») */
            /* 🆕 T955 (أحمد ١٢ ديسمبر بلقطة: «احذف العبارة») — سطرُ الحصيلة («٧ حلقات · فيلمان · ٩ ساعة») خرج من فوق الملصقات؛
               يبقى جملةَ البطاقة الفارغة وحدَها */
            <View style={{ marginHorizontal: PAGE_PAD, gap: 10 }}>
              <View style={{ flexDirection: "row", gap: 8 }}>
                {s.recap.items.map((it) => {
                  const u = posterFor(it.poster_path, 120);
                  return (
                    <Pressable key={`${it.kind}-${it.id}`} onPress={() => openTitle(it.kind, it.id)} accessibilityRole="link" style={({ pressed }) => ({ flex: 1, maxWidth: "25%", opacity: pressed ? 0.8 : 1 })}>
                      <View style={{ aspectRatio: 2 / 3, borderRadius: radius.md, overflow: "hidden", backgroundColor: tokens.surface2, borderWidth: 1, borderColor: tokens.border }}>
                        {u ? <Image source={{ uri: u }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" /> : null}
                        {it.kind === "tv" && it.episodes > 0 ? (
                          <View style={{ position: "absolute", top: 6, start: 6, paddingHorizontal: 7, height: 22, borderRadius: 11, justifyContent: "center", backgroundColor: "rgba(0,0,0,0.68)" }}>
                            <Text size={11} weight="800" color="#fff" maxFontSizeMultiplier={1.2}>{t.recapEpisodes(it.episodes)}</Text>
                          </View>
                        ) : null}
                      </View>
                      {/* 🆕 T959 (أحمد ١٢ ديسمبر بلقطة: «تبدأ من نص الزاوية المايلة وارفعها فوق شوي») — الرموزُ تبدأ من جهة البداية عند منتصف
                          انحناءة زاوية الملصق (نصفُ `radius.md`)، لا في وسطه (T957)، وأقربُ إليه (٤ ⇐ ٢) */}
                      {/* 🆕 T975 (أحمد ١٢ ديسمبر بلقطة: «خلّها دائماً تبدأ من اليسار في أيّ لغة، النجمةُ أوّلَ شيءٍ في اليسار ثمّ الذي بعدها») —
                          الصفُّ بجهةٍ ثابتة (`direction: ltr`) فلا تقلبه العربيّة: ★ ثمّ الرقمُ ثمّ خطوطُ المراجعة، من حافّة الملصق اليسرى */}
                      <View style={{ flexDirection: "row", direction: "ltr", alignItems: "center", gap: 4, minHeight: 20, marginTop: 2, paddingLeft: radius.md / 2 }}>
                        {it.rating != null ? (
                          <>
                            <MarkStar color={tokens.accent} />
                            <Text size={13} weight="800" color={tokens.accent} style={{ fontVariant: ["tabular-nums"] }}>{String(it.rating)}</Text>
                          </>
                        ) : null}
                        {/* T959 — خطوطُ المراجعة بلون الكتابة دائماً (أبيضُ في الداكن)، لا الأصفر: النجمُ والرقمُ للتقييم وحدَه */}
                        {it.review ? <MarkLines color={tokens.fg} /> : null}
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : (
          <Pressable onPress={() => router.push({ pathname: "/diary", params: { from: "home" } })} accessibilityRole="link" style={({ pressed }) => [{ marginHorizontal: PAGE_PAD, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, borderRadius: 16, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface, padding: 16, opacity: pressed ? 0.85 : 1 }]}>
            <Text size={15} weight="700" style={{ flexShrink: 1, lineHeight: 20 }}>{s.recap.line}</Text>
            <View style={{ flexDirection: "row" }}>
              {s.recap.posters.map((p, i) => {
                const u = posterFor(p, 36);
                return (
                  <View key={i} style={{ width: 36, height: 54, borderRadius: radius.sm, overflow: "hidden", borderWidth: 2, borderColor: tokens.surface, backgroundColor: tokens.surface2, marginStart: i > 0 ? -12 : 0, zIndex: 3 - i }}>
                    {u ? <Image source={{ uri: u }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" /> : null}
                  </View>
                );
              })}
            </View>
          </Pressable>
          )}
        </View>
      ) : null,
      ratings:
        s.ratings.length > 0 ? (
          <View key="ratings">
            <SectionHeader title={t.ratingsListTitle} icon="star" onTitle={() => openWeb("/ratings")} seeAll={t.seeAll} onSeeAll={() => openWeb("/ratings")} />
            {posterRow(s.ratings.slice(0, cap(s.ratings.length)).map((r) => asItem({ key: `rt-${r.kind}-${r.id}`, kind: r.kind, id: r.id, title: `★ ${r.rating}/10 · ${r.title}`, poster_path: r.poster_path })))}
          </View>
        ) : null,
      lists:
        s.lists.cards.length > 0 || s.lists.towatch_card ? (
          <View key="lists">
            <SectionHeader title={t.listsTitle} icon="list" onTitle={() => setAllSheet("lists")} seeAll={d.queues.lists.length > 1 ? t.allWord : undefined} onSeeAll={() => setAllSheet("lists")} />
            <Rail>
              {s.lists.cards.map((c, i) => (
                <React.Fragment key={c.id}>
                  {s.lists.towatch_card && s.lists.towatch_at === i ? <ToWatchQueueCard count={s.lists.towatch_card.count} posters={s.lists.towatch_card.posters} on={s.lists.towatch_card.on} busy={toWatchBusy} onPress={() => { haptic.pick(); setQueueRow("towatchlist"); }} onToggle={(on) => void setToWatch(on)} /> : null}
                  <View style={{ width: listW }}>
                    {/* الوصفةُ نفسُها في `ListsRails` (اكتشف) — بطاقةُ القائمة الواحدة في كلِّ سطح */}
                    <ListCard
                      onError={onError}
                      card={{
                        id: c.id,
                        name: c.name,
                        icon: c.kind === "smart" || c.kind === "curated" ? "sparkle-star" : undefined,
                        owner: c.mine ? null : c.owner,
                        owner_avatar: c.owner_avatar,
                        countText: c.count_label ?? t.listCount(c.item_count),
                        count: c.item_count,
                        posters: c.posters,
                        cover: c.cover,
                        /* T624 (م٣١ «١أ») — العلاماتُ الأربع دائماً، والصفرُ لا يُطبع: فلا تُسقَط الإحصاءاتُ حين تكون أصفاراً */
                        stats: { saves: c.saves, likes: c.likes ?? 0, reviews: c.reviews, rating: c.rating },
                        playlist: c.playlist,
                        canSave: c.can_save,
                        savedByMe: c.saved_by_me,
                        likedByMe: c.liked_by_me,
                        canReview: !!c.can_review,
                        hasMyReview: !!c.my_review,
                      }}
                      busy={listPlayBusy === c.id}
                      onPlaylist={(on) => void setListPlay(c.id, on)}
                      onPress={() => openList(c.id)}
                    />
                  </View>
                </React.Fragment>
              ))}
              {s.lists.towatch_card && (s.lists.towatch_at < 0 || s.lists.towatch_at >= s.lists.cards.length) ? <ToWatchQueueCard count={s.lists.towatch_card.count} posters={s.lists.towatch_card.posters} on={s.lists.towatch_card.on} busy={toWatchBusy} onPress={() => { haptic.pick(); setQueueRow("towatchlist"); }} onToggle={(on) => void setToWatch(on)} /> : null}
            </Rail>
          </View>
        ) : null,
      friends:
        s.friends.length > 0 ? (
          <View key="friends">
            <SectionHeader title={t.railFriendsNow} icon="people" onTitle={() => setAllSheet("friends")} seeAll={s.friends.length > cap(12) ? t.allWord : undefined} onSeeAll={() => setAllSheet("friends")} />
            {/* 🆕 D-1353 — تحت كلِّ ملصقٍ سطرُ «مَن» (`Friends.tsx`): الملصقُ يفتح العمل، والسطرُ يفتح صاحبَه أو قائمةَ الأسماء */}
            <Rail>
              {s.friends.slice(0, cap(12)).map((r) => {
                const it = asItem({ key: `fw-${r.kind}-${r.id}`, kind: r.kind, id: r.id, title: r.title, poster_path: r.poster_path, watched: r.watched });
                return (
                  <View key={it.key} style={{ width: posterW }}>
                    {/* T636 (q86 «أ») — الشارةُ عادت إلى زاوية الملصق بلا إطار، فالسطرُ تحته للأسماء وحدَها (`badge`) */}
                    <View>
                      <PosterCard item={it} width={posterW} onPress={pressItem} onHold={holdDiscOpen} />
                      <FriendBadge card={r} />
                    </View>
                    <FriendsWhoLine badge card={r} onProfile={(u) => openProfile(router, u, "home")} onNames={setWho} />
                  </View>
                );
              })}
            </Rail>
          </View>
        ) : null,
      /* 🆕 T512 — «في السينما» بحالتيه (الآن · قريباً) من قراءة الصالات الأسبوعيّة: افتراضيُّ المشترك بعد «لمشاهدتها» (قرارُ أحمد
         ٢٢ نوفمبر). نداؤه وحدَه (`/api/v1/cinema`) فلا ينتظره قسمٌ آخر؛ والملصقُ ملصقُ الرئيسيّة بالاسم داخله، وتاريخُ «قريباً»
         في قرص الحلقة التالية نفسِه. والتلميحُ بعد تلميحَي الرأس («لا تلميحتان معاً») */
      cinema: d.prefs.order.includes("cinema") ? (
        <CinemaRail
          key="cinema"
          place="home"
          hintReady={!tourBusy && d.hints.includes("home-customize") && d.hints.includes(PRIVACY_HINT)}
          hintsRead={d.hints}
          renderCard={(c, badge, sub) => (
            <PosterCard
              item={{ ...asItem({ key: `cn-${c.id}`, kind: "movie", id: c.id, title: c.title, poster_path: c.poster_path }), next: badge ?? undefined, nextSub: sub ?? undefined, release: c.sa_date, rating: badge || c.sa_date ? undefined : { imdb: c.imdb_rating, tmdb: c.vote_average } }}
              width={posterW}
              onPress={pressItem}
              onHold={holdDiscOpen}
            />
          )}
        />
      ) : null,
    };
    return d.prefs.order.flatMap((k) => (k === "continue" ? [map[k], stremioNode] : [map[k]])).filter(Boolean);
  }, [d, stremioNode, extras.data, view, posterW, contSize, cap, asItem, pressItem, openTitle, openList, openWeb, t, tokens, backdropOf, markNext, markListNext, finishMovie, busyKeys, setToWatch, toWatchBusy, setListPlay, listPlayBusy, holdLibOpen, holdItemOf, holdDiscOpen, router, toggleView, tourBusy, setWeekPrefs, listW, onError, askNow, askBusy, askDone, askKeep, askLeave]);

  return (
    <CardStoreContext.Provider value={store}>
    {/* 🆕 D-1506 — سحبةٌ نحو الداخل تفتح القائمةَ الجانبيّة (يمينٌ بالإنجليزيّة، يسارٌ بالعربيّة) — والجولةُ تُطفئها ما دامت على الشاشة */}
    <DrawerSwipe from="home" enabled={!!me && (!tourBusy || tourStep === "menu")}>
    <View style={{ flex: 1, backgroundColor: tokens.bg }}>
      {/* 🆕 T708 — تدرّجُ «صمّم لونك» خلف المحتوى (`PageWash`) */}
      <PageWash />
      {/* 🆕 D-1433 — رأسُ الرئيسيّة ثابتٌ لا يصعد (أحمد ١٦ أكتوبر: «الهيدر في الهوم لا يطلع فوق، خلّه ثابت والباقي يكون
          تحته»): الصفحةُ تمرّ تحته وخلفيّتُه معتمة. الدوكُ وحده يتبع التمرير (حكمُه «١ أ») */}
      <View style={{ position: "absolute", top: 0, left: 0, right: 0, zIndex: 2, paddingTop: insets.top, backgroundColor: tokens.bg }}>
        {/* 🆕 T708 — والرأسُ يحمل التدرّجَ نفسَه مقصوصاً فلا يقطعه بلون الأرض */}
        <PageWash clip />
        {/* 🆕 D-1429 — الصورةُ والاسمُ صعدا إلى هذا الصفّ مكانَ الشعار، فالرأسُ صفٌّ واحد */}
        <HomeTopBar
          h={d?.header ?? null}
          avatarRef={avatarAnchor}
          onAvatar={() =>
            /* 🆕 D-1505 — الصورةُ بابُ القائمة الجانبيّة (والملفُّ أوّلُ ما فيها). 🆕 T357 — **وفي الجولة أيضاً**: كانت خطوةُ
               «ملفك» تجعلها بابَ الملفّ فتُعلّمه الجولةُ ما يكذب بعد دقيقة (مراجعةُ أحمد ٩ نوفمبر «١أ») — والخطوةُ صارت القائمة */
            drawerStore.open("home")
          }
          unreadSignals={d?.header.unread_signals ?? 0}
          unreadShares={d?.header.unread_shares ?? 0}
          onInbox={() => router.push({ pathname: "/messages", params: { from: "home" } })}
          onSignals={() => router.push({ pathname: "/messages", params: { tab: "alerts", from: "home" } })}
        />
      </View>
      {!d ? (
        home.isError ? (
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24 }}>
            <Text muted style={{ textAlign: "center" }}>{t.apiInternal}</Text>
          </View>
        ) : (
          <Loading />
        )
      ) : (
        /* 🆕 D-1238 — **الأقسامُ التي تحت الشاشة تُفصل عن أندرويد وهي لا تُرى** (نهجُ D-1236 في «اكتشف»: نزل وسيطُها
           ~١١٦ → ~٩١ms). مسبارُ D-1235 بعدها: الرئيسيّةُ صارت الأثقل — وقفةُ ٥٠–٨٣ms على خيط الواجهة في ٣ من ٣ عودات.
           العمودُ يحمل كلَّ الأقسام ملصوقةً، وصفوفُها تركّب كلَّ بطاقاتها (صورتان واسمٌ ماشٍ لكلٍّ). تجربةٌ تُحكم بالرقم. */
        <ScrollView ref={scroll} removeClippedSubviews refreshControl={refresh} onScroll={onScroll} scrollEventThrottle={16} contentContainerStyle={{ paddingTop: topH + 2, paddingBottom: bottomPad }}>
          {/* 🆕 D-1233 — **رأسُ الرئيسيّة صفٌّ واحد** (أحمد بثلاث لقطات، ٣ أكتوبر: شريك · بلس · غير مشترك): الصورةُ والاسمُ
              وشارةُ الاشتراك ومبدّلُ العرض. الغلافُ وسطرُ `@username • المتابعون` خرجا من هنا للجميع — مكانُهما الملفُّ
              الشخصيّ. **وبطاقةُ الأرقام باقيةٌ بشكلها لمن يريدها** («ابغاها ظاهره بنفس الشكل للي يبيها»): `show_stats`
              من تخصيص الرئيسيّة هو الذي يقرّر، كما كان. */}
          {/* 🆕 D-1429 — صفُّ الترحيب صعد إلى الرأس؛ البطاقةُ أوّلُ ما في الصفحة ومبدّلُ العرض خانتُها الأخيرة */}
          <HomeStats h={d.header} onStat={openHref} />
          {!d.hints.includes("home-customize") ? (
            <View style={{ paddingHorizontal: PAGE_PAD, marginTop: 12 }}>
              <OneTimeHint id="home-customize" text={t.hintHomeApp} hidden={tourBusy} />
            </View>
          ) : !d.hints.includes(PRIVACY_HINT) ? (
            /* 🆕 D-1273 — **السياسةُ تَعِد: «نُعلمك داخل التطبيق»** (فقرةُ «التغييرات والتواصل»)، وتغيّرت في D-1268 بلا
               إعلام. التلميحُ القائمُ نفسُه — مرّةً ثمّ يصمت، ومحفوظٌ في الحساب فلا يعود على جهازٍ ثانٍ. **وبعد تلميح
               التخصيص لا معه**: تلميحان فوق بعضٍ يُقرآن ضجيجاً، والأوّلُ للعضو الجديد. نصٌّ بلا رابط (حكمُ أحمد:
               «نصّ أفضل») — السياسةُ صفحةُ ويب، والضغطةُ تُخرج من الرئيسيّة لأجل سطر. */
            <View style={{ paddingHorizontal: PAGE_PAD, marginTop: 12 }}>
              <OneTimeHint id={PRIVACY_HINT} text={t.hintPrivacy} hidden={tourBusy} />
            </View>
          ) : null}
          {/* 🆕 T530 — «بانتظار تقييمك» تحت بطاقة الأرقام (أحمد «٢»: البطاقةُ المدمجة)، لمن ينتظره عشرةٌ فأكثر */}
          <RateQueueCard />
          {/* D-1615 — بين بطاقة الأرقام وأوّل قسمٍ أقلُّ من بين الأقسام: هي رأسُ الصفحة لا قسمٌ — والفراغُ فوق المحتوى هو ما طُلب تقليلُه (T333: بين الأقسام رجع ٢٦) */}
          <Gap size={16} />
          {sections?.map((node, i) => (
            <React.Fragment key={i}>
              {node}
              <Gap />
            </React.Fragment>
          ))}
          {/* 🆕 D-1488 — «خصّص رئيسيتك» مكانَ «اختر أنواعك» (الأنواعُ لا تُستعمل في الرئيسية؛ بطاقتُها انتقلت إلى «اكتشف»):
              لمن لم يرتّب أقسامَه بيده، وتختفي بعد أوّل ترتيب. 🆕 T765 — على تبويب «الرئيسيّة» صراحةً: الشاشةُ تفتح بلا وجهةٍ على «الملف الشخصي» */}
          {d.customize_hint ? (
            <Pressable onPress={() => router.push({ pathname: "/settings/[section]", params: { section: "home", tab: "home" } })} accessibilityRole="link" style={{ marginHorizontal: PAGE_PAD, borderWidth: 1, borderStyle: "dashed", borderColor: tokens.border, borderRadius: 12, paddingVertical: 16, paddingHorizontal: 12, alignItems: "center" }}>
              <Text size={14} muted style={{ textAlign: "center" }}>{t.customizeHomeHint}</Text>
            </Pressable>
          ) : null}
        </ScrollView>
      )}
      <HoldHost hostRef={holdLib} variant="library" toItem={asItemSame} onAction={actLib} />
      <HoldHost hostRef={holdDisc} variant="discover" toItem={asItemSame} toWatchOf={toWatchOf} onAction={actDisc} />
      {queueRow && d ? (
        <ReorderSheet
          items={queueItemsOf(queueRow === "continue" ? d.queues.continue : queueRow === "towatch" ? towatchQueueOf(d) : queueRow === "lists" ? d.queues.lists : d.queues.towatch_list)}
          onClose={() => setQueueRow(null)}
          onDone={(keys) => saveQueue(queueRow, keys)}
        />
      ) : null}
      {allSheet && d ? (
        <HomeAllSheet
          key={allSheet}
          section={allSheet}
          d={d}
          extras={extras.data ?? null}
          asItem={asItem}
          queueItemsOf={queueItemsOf}
          toWatchBusy={toWatchBusy}
          onClose={() => setAllSheet(null)}
          onTitle={openTitle}
          onList={openList}
          onProfile={(u) => openProfile(router, u, "home")}
          onReorder={saveQueue}
          onToWatchToggle={(on) => void setToWatch(on)}
          listPlayBusy={listPlayBusy}
          onListPlay={(id, on) => void setListPlay(id, on)}
          onToWatchList={() => {
            haptic.pick();
            setAllSheet(null);
            setQueueRow("towatchlist");
          }}
          onQueue={() => setAllSheet("queue")}
          onWatching={() => setAllSheet("watching")}
        />
      ) : null}
      {who ? (
        <Sheet title={who.title} onClose={() => setWho(null)}>
          <FriendsNames {...whoOf(who)} onProfile={(u) => { setWho(null); openProfile(router, u, "home"); }} />
        </Sheet>
      ) : null}
      {celebrate ? <CelebrateSheet {...celebrate} onClose={() => setCelebrate(null)} onError={onError} /> : null}
      <ToastHost hostRef={toastHost} bottom={navH} />
      <DockLink
        k="home"
        /* 🆕 D-1433 — الدوكُ في الرئيسيّة يتبع التمرير كالمكتبة واكتشف والمجتمع (حكمُ أحمد «١ أ») والرأسُ ثابت */
        hidden={chrome.hidden}
        onGo={(k) => {
          if (k === "home") {
            scroll.current?.scrollTo({ y: 0, animated: true });
            return;
          }
          /* D-1074 — الجذورُ الأربعةُ أخوةٌ لا مكدّس: `replace` كما تفعل المكتبة/اكتشف/البحث بينها؛
             `push` كان يكدّس رئيسيّةً فوق رئيسيّة عند العودة من المكتبة */
          if (k === "library") return switchTo("/library");
          if (k === "news") return switchTo("/discover");
          if (k === "search") return switchTo("/search");
          openWeb("/people");
        }}
      />
      {/* 🗑️ D-1480 — مقعدُ الشريط (D-1277) حُذف (تسجيلُ خالد ٢٠ أكتوبر: «السواد ورى الدوك»): الشريطُ مطلقُ الموضع ويهبط مع
          التمرير، والمقعدُ كان يُبقي مكانَه فراغاً أسودَ بارتفاعه فتُقصّ الصفوفُ فوقه. الآن يمرّ المحتوى تحته كبقيّة الجذور،
          وذيلُ التمرير (`bottomPad` = الشريط + ٢٤) يُبقي آخرَ بطاقةٍ فوقه. */}
    </View>
    </DrawerSwipe>
    </CardStoreContext.Provider>
  );
}

/**
 * بطاقةُ «للمشاهدة» في صفّ القوائم — `ToWatchListCard` الويب: النقرُ يفتح ترتيبَ طابورها (`towatchlist`)،
 * والشريحةُ On/Off تُدخلها «تابِع المشاهدة» (`prefs/to-watch`).
 *
 * 🔑 D-1077 — **بطاقةُ القائمة الواحدة لا نسخةٌ ثانية** (القاعدة ٣). كانت هنا بطاقةٌ مرسومةٌ باليد
 * (صفٌّ أفقيّ بملصقاتٍ مصغّرة) فتمدّدت إلى ارتفاع جارتها في الـ`Rail` فراغاً أسود، وبدت غريبةً بين
 * قوائمه — بلاغُ أحمد على 1.11.8. الويبُ يلبسها `ListCardShell` نفسَها، والمكتبةُ الأصليّة تلبسها
 * `ListCard` نفسَها (`ListsTab`) — فهنا الوصفةُ ذاتُها بحرفها: رمزُ العلامة، سطرُ «يُبنى وحده»، بلا
 * شريط حال، وإطارٌ متقطّعٌ حين تتوقّف.
 */
function ToWatchQueueCard({ count, posters, on, busy, onPress, onToggle }: { count: number; posters: (string | null)[]; on: boolean; busy: boolean; onPress: () => void; onToggle: (on: boolean) => void }) {
  const { t } = useApp();
  const listW = useListCardW();
  return (
    <View style={{ width: listW }}>
      <ListCard
        card={{
          id: "towatch",
          name: t.movieQueue,
          icon: "bookmark",
          owner: null,
          owner_avatar: null,
          countText: `${t.listCount(count)} · ${t.toWatchAutoNote}`,
          count,
          posters: posters.filter((x): x is string => !!x),
          cover: null,
          stats: null,
          playlist: on,
          dashed: !on,
        }}
        busy={busy}
        onPlaylist={onToggle}
        onPress={onPress}
      />
    </View>
  );
}
