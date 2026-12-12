import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, BackHandler, FlatList, Platform, Pressable, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { ReadingRow } from "../ReadingRow";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { useRefetchOnFocus } from "../useRefetchOnFocus";
import { aimDiscoverTab } from "../discover/aim";
import { takeLibraryAim } from "./aim";
import { useBootRoot } from "../bootRoot";
import { FlashList, type FlashListRef } from "@shopify/flash-list";
import { useQuery } from "@tanstack/react-query";
import type { MyRatingsPayload } from "@/core/contracts/profile";
import { api, qk, queryClient, write, ApiError } from "../api";
import { useApp } from "../state";
import { shell } from "../shell";
import { nativeListId, nativePersonId, nativeTitle } from "../list/route";
import { Button, PageWash, Text, type ToastTone } from "../ui";
import { controlSize, radius, space } from "../theme";
import { PosterCard, type CardAnchor, type CardItem } from "./PosterCard";
import type { HoldAction } from "./HoldMenu";
import { HoldHost, ToastHost, type HoldHostRef, type ToastHostRef } from "../HoldHost";
import { ToolsSheet, type LibrarySort } from "./ToolsSheet";
import { HeaderEdges } from "../HeaderEnd";
import { ArtistsTab } from "./ArtistsTab";
import { ListsTab } from "./ListsTab";
import { TabSlide, tabSwipeBlocksPress, useTabAim } from "../TabSlide";
import { useTabTrack } from "../TabUnderline";
import { ChromeTop, useChromeHide } from "../ChromeHide";
import { afterPaint, coldStartOnce, span, tabLanded } from "../perfMarks";
import { usePullRefresh } from "../pullRefresh";
import { scrollJank } from "../scrollJank";
import { navHeight } from "../BottomNav";
import { DockLink } from "../navDock";
import { OneTimeHint } from "./OneTimeHint";
import { useRateQueueSummary } from "../member/rateQueue";
import { num } from "@/core/i18n";
import { useHintTurn } from "./useHintTurn";
import { createRowSight, useRowSeen, type RowSight } from "./rowSight";
import { Icon } from "../icons";
import { byTitle, normalizeSearch } from "@/core/arabic";
import type { TabPref } from "@/core/tabPrefs";
import type { LibraryItem, LibraryPayload, LibraryStatus, LibraryTab, ShowRefBody, SetDroppedBody, ToggleMovieBody, WatchStateBody, FollowBody, UnfollowBody, ForgetPositionBody, WatchingMoviesPayload } from "../contracts";
import { useWatchingMovies, watchingItem, WATCHING_KEY } from "../home/watching";
import { openProfile, profileHandleOf } from "../member/open";
import { tp } from "../layout";

/**
 * ====== المكتبةُ أصليّةً — تجربةُ المقارنة (Phase 11 · B2، D-936) ======
 *
 * 🔑 **الشكلُ شكلُ `/library` في الويب بالبكسل، والمنطقُ منطقُه بالحرف**:
 * البياناتُ من `/api/v1/me/library` **بالحالة محسوبةً في الخادم** (الوصفةُ
 * الواحدة `core/libraryStatus.ts` — D-876) **والعنوانُ والملصقُ كما تعرضهما
 * الصفحة** (`display_title` · `display_poster_path` — قرارُ المراجع على B0).
 * **لا ترجمةَ ولا نداءَ TMDB من الشاشة**: فرقٌ يُقاس في B5 هو فرقُ تصييرٍ لا شبكة.
 *
 * 📐 **المقاسات — كلُّها بأسماء الويب** (B0 §٣): الترويسةُ `--header-h` ٦٤ ·
 * حشوةُ الصفحة `px-4` ١٦ · التبويباتُ `segmentedItem` (`pt-2 pb-3 text-14`،
 * خطٌّ سفليٌّ ٣ بلون التمييز على `--divider`) · فاصلُ الرفوف `space-y-7` ٢٨ ·
 * رأسُ الرفّ `text-22 font-bold` ثمّ `mb-1` · صفٌّ أفقيٌّ `gap-3` بعرض
 * `--poster-w` ١١٨ · **والشبكةُ المفتوحة `auto-fill minmax(96px,1fr) gap-3`**
 * — **الأعمدةُ تُحسب بالمعادلة نفسِها لا برقمٍ ثابت** (G1).
 *
 * 🔑 **التجميعُ بالحالة كما في الفرز «ذكيّ»** (G2): كلُّ حالةٍ رفٌّ أفقيٌّ
 * بعنوانٍ قابلٍ للطيّ — مغلقاً صفٌّ يُسحب، ومفتوحاً شبكةٌ كاملة، **ورفٌّ
 * بعنصرٍ واحدٍ يُرسم عنصراً لا صفّاً** (D-…: «إزالة الفراغ عند عمل واحد»).
 * والترتيبُ داخل التبويب ترتيبُ الصفحة: جارٍ ⇢ لم يبدأ ⇢ مكتمل ⇢ موقوف،
 * والجاري بتقدّمه تنازليّاً.
 *
 * 🆕 **D-947 — المكتبةُ كاملةً** (حكمُ أحمد: «كمّل بناءَ المكتبة بالكامل مثل
 * الليست وغيرها»): **التبويباتُ الخمسة** بترتيب صاحبها وإخفائه (`tabs` من
 * الردّ — كوكي `TabsPrefs` نفسُه) وعدّاداتُها (`PageTabs`: الاسمُ ورقمٌ
 * `text-12` بجانبه)، **والشريطُ يمرّر أفقيّاً حين لا يسع** (وصفةُ `PageTabs`:
 * `flex-1 shrink-0` — لا قصَّ لاسم). «فنّانون» في `ArtistsTab` و«قوائم» في
 * `ListsTab` **ببياناتٍ من مسارَيهما ولا تُجلب قبل فتحهما** (D-128/D-350:
 * الثقيلُ مشروطٌ بتبويبه). **وتصنيفُ الأنمي غيرِ المصنَّف يُطلق مرّةً عند فتح
 * تبويبه** كالويب (يسدّ KNOWN_GAP-12)، **وورقةُ الأدوات تحمل تبويبَ «عرض»**
 * (ترتيبُ التبويبات · صفوفُ الصفحة — يسدّ KNOWN_GAP-8).
 *
 * ⚠️ **ما بقي معلَناً**: كثافةُ الملصقات من تفضيل صاحبها (`home_prefs.density`
 * — الافتراضيُّ `comfortable` ١١٨، KNOWN_GAP-13) · طابورُ الأوفلاين
 * (KNOWN_GAP-14) · **وأبوابُ الأشكال الثقيلة في الويب** (نموذجُ الشروط
 * الذكيّة · ورقةُ ترتيب الطابور · إعلانُ قائمةٍ خاصّة — انظر `ListsTab`).
 *
 * 🆕 **B3 — الأفعالُ من قائمة الضغط المطوَّل، تفاؤليّةٌ بارتداد** (كما
 * `runOrQueue` في الويب، بلا طابورِ أوفلاين — KNOWN_GAP-14): الحمولةُ في
 * كاش `me:library` تُعدَّل فوراً بالوصفة نفسِها (`showStatusOf`/`movieStatusOf`
 * محسوبتان هنا من `watched/aired` لا حالةٌ مخمَّنة)، ثمّ `write()` ينادي
 * `/api/v1/track/*` ويُبطل الوسومَ فيُعاد الجلبُ ويستوي الاثنان؛ **وعند
 * الخطأ يُعاد الجلبُ فوراً وتُقال الرسالةُ** (مفتاحُ الخطأ من الخادم
 * بلغة الجهاز — كما يترجمها الويب).
 *
 * 🔁 **الضغطُ على بطاقةٍ يفتح العملَ في الـWebView** (لا صفحةَ عملٍ أصليّة —
 * التجربةُ شاشةٌ واحدة): يُوجَّه المتصفّحُ إلى `/show/:id` **ثمّ تُغلق هذه
 * الشاشة** — فالرجوعُ من العمل يعود إلى ما كان قبل المكتبة في تاريخ الويب.
 */
const HEADER_H = 64;
/* 🆕 T726 — حشوةُ الصفحة ٣٦ على الآيباد كما في التصاميم المعتمدة (لا عمودَ ضيّقٌ وفراغان)، والجوالُ ١٦ كما هو */
const PAGE_PAD = tp(16, 36);
/** تلميحاتُ المكتبة بحسب ما تعرضه — قوائمُ ثابتةُ المرجع (`useHintTurn` يقرؤها عند الزيارة) */
const HOLD_HINT = ["library-hold"] as const;
const LISTS_HINT = ["lists-tab"] as const;
const NO_HINT = [] as const;
const GAP = 12;
/* 🆕 T726 — على الآيباد ملصقُ الشبكة ١٤٠ فأعرض وملصقُ الصفّ ١٥٠ (التصميم المعتمد ١٤٩٫٥) */
const MIN_COL = tp(96, 140);
const RAIL_W = tp(118, 150);
const STATUS_ORDER: LibraryStatus[] = ["watching", "unstarted", "completed", "dropped"];
/**
 * 🆕 T952 (أحمد ١٢ ديسمبر بلقطة المكتبة: «العمل الي اعمل له إيقاف مؤقت يكون في صف هنا لوحده مايدخل مع للمشاهده» · «٧٥ أ») — **رفُّ
 * «مؤجَّلة»**: ما أوقفتَه مؤقّتاً (`paused`، D-1280) يخرج من «أشاهدها» إلى رفٍّ بين «لم أبدأها» و«أكملتها». رفٌّ للعرض وحدَه: الحالةُ في
 * الخادم «أشاهدها» كما هي، والفرزُ والمصافي لا تتغيّر.
 */
type Shelf = LibraryStatus | "paused";
const SHELF_ORDER: Shelf[] = ["watching", "unstarted", "paused", "completed", "dropped"];

type Tab = LibraryTab;

/**
 * ذاكرةُ الشاشة بين فتحتين (G8 · V3): الويبُ يحفظ التبويبَ في الرابط وموضعَ
 * التمرير في `ScrollMemory`؛ هنا الشاشةُ تُنزع عند فتح عملٍ وتُعاد من زرّ
 * المكتبة، **فتُحفظ في متغيّرِ وحدةٍ** — عقدُ المالك: الرجوعُ لا يقفز إلى الأعلى.
 */
/* D-965 — موضعُ التمرير **لكلِّ تبويب**: الجارُ المسلَّح يُرسم بموضعه هو، لا بموضع النشط */
const memory: { tab: Tab | null; open: LibraryStatus[]; y: Partial<Record<Tab, number>> } = { tab: null, open: [], y: {} };

/** D-1092 — الاستعلامُ الواحد للمكتبة، مُصدَّرٌ ليُسخَّن من الرئيسيّة (كـ`prefetchDiscover`، D-1085) فلا مفتاحَ يتكرّر */
export const libraryQuery = {
  queryKey: qk.tag("me:library"),
  queryFn: async () => (await api<LibraryPayload>("/api/v1/me/library")).data,
} as const;
export function prefetchLibrary(): void {
  void queryClient.prefetchQuery({ ...libraryQuery, staleTime: 60_000 });
}

export function LibraryScreen() {
  const { t, tokens } = useApp();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width: screenW } = useWindowDimensions();
  const navH = navHeight(insets.bottom);

  const data = useQuery(libraryQuery);

  /* F0 (D-1024) — `library.open`: من تركيب الشاشة إلى أوّل تخطيطٍ للوحٍ فيه بيانات. و`cached`
     يقول إن كانت البياناتُ في الكاش لحظةَ التركيب — فيُقرأ أثرُ F2 من الرقم نفسِه. */
  const [endOpen] = useState(() => span("library.open", { cached: queryClient.getQueryData(qk.tag("me:library")) ? 1 : 0 }));
  /* K3 — «وصلتُ» عند كلِّ ظهورٍ للتبويب الثابت، والشائخُ من بياناته يُجدَّد */
  useFocusEffect(useCallback(() => tabLanded("library"), []));
  useRefetchOnFocus(["me:library"]);
  const onPaneReady = useCallback(() => {
    endOpen();
    coldStartOnce("coldstart.library");
  }, [endOpen]);
  /* `library.flatgrid`: يبدأ حين يغيّر صاحبُها الترتيبَ أو البحث، وينتهي بعد رسم الشبكة المسطّحة */
  const flatEnd = useRef<((more?: { count: number }) => void) | null>(null);
  const onFlatPainted = useCallback((count: number) => {
    const end = flatEnd.current;
    flatEnd.current = null;
    if (end) afterPaint(() => end({ count }));
  }, []);

  const [tab, setTab] = useState<Tab | null>(memory.tab);
  const activeTab: Tab = tab ?? data.data?.default_tab ?? "shows";
  /* 11-M · M1-fix — الخطُّ يُضيء وجهةَ السحب لحظةَ رفع الإصبع (`TabSlide.onAim`)، والقلبُ بعد الطيران */
  /* D-1541 — وجهةٌ أحدثُ لا يمسحها سحبٌ أقدمُ استقرّ بعدها (`useTabAim`) */
  const [aim, setAim] = useTabAim<Tab>(activeTab);
  const lit = aim ?? activeTab;
  const [open, setOpen] = useState<Set<string>>(() => new Set(memory.open));
  useEffect(() => {
    memory.tab = tab;
    memory.open = [...open] as LibraryStatus[];
  }, [tab, open]);
  /* ⚖️ D-1028 (F4) — `held`/`busy`/`toast` خرجت من حالة الشاشة إلى مضيفَيها (`HoldHost` ·
     `ToastHost`): ضغطةٌ مطوّلةٌ أو إشعارٌ لا يعيدان رسمَ الألواح. و`say`/`hold` ثابتتا المرجع. */
  const holdHost = useRef<HoldHostRef<CardItem>>(null);
  const toastHost = useRef<ToastHostRef>(null);
  /* D-1326 — النغمةُ تُعلَن حيث يُعرف المعنى: نجاحٌ أخضر · معلومةٌ محايدة · والغائبُ خطأٌ كما كان */
  const say = useCallback((text: string, action?: { label: string; onPress: () => void }, ms?: number, tone?: ToastTone) => toastHost.current?.say(text, action, ms, tone), []);
  const sayTone = useCallback((text: string, tone?: ToastTone) => say(text, undefined, undefined, tone), [say]);
  /* B4 — أدواتُ الصفحة: بحثٌ وترتيبٌ ومفضّلة (حالةُ الشاشة كما في `LibraryGrid`) */
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<LibrarySort>("smart");
  const [fav, setFav] = useState(false);
  const [tools, setTools] = useState(false);
  /* 🆕 T375 — وجهةٌ طُلبت من خارج الشاشة (خاناتُ رأس الرئيسيّة: `aimLibrary`) تُؤخذ عند الظهور، مرّةً. والرفُّ المطلوب
     يحتاج الفرزَ «ذكيّ» بلا بحث (الرفوفُ لا تُرسم إلّا فيه)، فيُعاد إليه — وهما حالةُ شاشةٍ لا تُحفظ أصلاً.
     `jump.n` عدّادٌ لا يعود إلى الصفر (والطلبُ يُمحى بعد تنفيذه) فتنزل الضغطةُ الثانيةُ على الخانة نفسِها كالأولى. */
  const [jump, setJump] = useState<{ tab: Tab; status: LibraryStatus; n: number } | null>(null);
  const jumpSeq = useRef(0);
  useFocusEffect(
    useCallback(() => {
      const a = takeLibraryAim();
      if (!a) return;
      setTab(a.tab);
      if (!a.section) return;
      setQ("");
      setSort("smart");
      setFav(false);
      const status = a.section;
      jumpSeq.current += 1;
      setJump({ tab: a.tab, status, n: jumpSeq.current });
    }, []),
  );
  const clearJump = useCallback(() => setJump(null), []);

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
        if (bootBack("/library")) return true;
        back();
        return true;
      });
      return () => sub.remove();
    }, [back, bootBack]),
  );

  /* 🆕 D-951 — **الخروجُ إلى صفحةٍ ويبيّة يُغلق الشاشةَ بعد وصولها لا قبله**:
     `shell.open` تعِد بالوصول (أو بمهلة)، والشاشةُ تبقى فوق الـWebView حتّى
     يُحلّ الوعد — فلا تظهر الرئيسيّةُ لجزءٍ من الثانية. و`leaving` يحجب ضغطةً
     ثانيةً في أثناء الانتظار ويُظهر مؤشّراً خفيفاً إن طالت الشبكة. */
  const [leaving, setLeaving] = useState(false);
  const leaveTo = useCallback(
    (path: string) => {
      /* 🆕 11-N · N1 — ملفُّ الشخص أصليٌّ: رابطُه لا يفتح الويب (`member/open.ts`) */
      { const who = profileHandleOf(path); if (who) return openProfile(router, who, "library"); }
      /* 🆕 D-1213 — «النشاط» أصليّ: دفعٌ فوق هذه الشاشة لا بابٌ ويبيّ */
      if (path === "/activity") return void router.push({ pathname: "/activity", params: { from: "library" } });
      /* 🆕 T784 — بابُ «بلا مراجعة» (أحمد «بدل النشاط»): «تقييماتي» على فلترها الثالث */
      if (path === "/ratings?filter=none") return void router.push({ pathname: "/ratings", params: { from: "library", filter: "none" } });
      /* 🆕 T805 (أحمد ٦ ديسمبر «المكتبة أ») — «بانتظار تقييمك» صار خانةً في رأس اللوح بدل «الإحصائيات»، فالإحصائياتُ خرجت
         من المكتبة: بابُها في الملفّ الشخصيّ والقائمة الجانبية */
      if (path === "/rate-queue") return void router.push({ pathname: "/rate-queue", params: { from: "library" } });
      if (leaving) return;
      /* D-1036 — صفحةُ القائمة أصليّةٌ الآن: دفعٌ في المكدّس لا بابٌ ويبيّ، والشاشةُ تبقى تحتها (نهجُ D-956).
         القرارُ هنا لا في كلِّ منادٍ — كلُّ من يفتح قائمةً يمرّ من هذا الباب */
      const listId = nativeListId(path);
      if (listId) {
        router.push({ pathname: "/list/[id]", params: { id: listId, from: "library" } });
        return;
      }
      /* D-1074 — العملُ والشخصُ والبحثُ والرئيسيّةُ أصليّةٌ منذ D-956/D-983/11-G/11-H، وكانت ما زالت
         تُطلب هنا كمساراتِ ويب (تبويبُ الفنّانين · ورقةُ المجموعة الآليّة · زرُّ الرئيسيّة في الشريط)
         فيُفتح الـWebView ثمّ يرتدّ. العملُ والشخصُ دفعٌ فوق المكتبة (نهجُ D-956)؛ البحثُ والرئيسيّةُ
         تبديلٌ بين الجذور كأخويهما — لا ويبَ في أيٍّ منها. */
      const title = nativeTitle(path);
      if (title) {
        router.push({ pathname: "/title/[kind]/[id]", params: { kind: title.kind, id: String(title.id), from: "library" } });
        return;
      }
      const personId = nativePersonId(path);
      if (personId) {
        router.push({ pathname: "/person/[id]", params: { id: String(personId), from: "library" } });
        return;
      }
      if (path === "/search" || path.startsWith("/search?")) {
        switchTo("/search");
        return;
      }
      if (path === "/" || path === "") {
        switchTo("/home");
        return;
      }
      /* 🆕 D-1352 (V-A) — «اكتشف» أصليٌّ منذ 11-F، وزرُّ المكتبة الفارغة كان ما زال يطلبه مسارَ ويب (`/news`)
         فتُفتح صفحةُ الويب ولها توأم. الصيغتان اللتان يُنتجهما الزرّ فقط؛ ما عداهما (`/news?tab=lists&fr=…`) يبقى باباً. */
      if (path === "/news" || path === "/news?tab=anime") {
        if (path !== "/news") aimDiscoverTab("anime");
        switchTo("/discover");
        return;
      }
      setLeaving(true);
      void shell.open(path, { returnTo: "library" }).then((layered) => {
        setLeaving(false);
        /* 🆕 K3b — ظهرت طبقةً ⇒ هذه الشاشةُ تبقى تحتها كما هي (لا نزعَ ولا بناء) */
        if (!layered) back();
      });
    },
    [leaving, back, router, switchTo],
  );

  /* D-956 — صفحةُ العمل أصليّةٌ الآن: دفعٌ في المكدّس لا بابٌ ويبيّ؛ المكتبةُ تبقى تحتها */
  const openTitle = useCallback(
    (item: CardItem) => {
      if (tabSwipeBlocksPress()) return; // D-1497 — لا يُفتح ما تحت إصبعٍ أنهى سحبةً بين التبويبات
      router.push({ pathname: "/title/[kind]/[id]", params: { kind: item.kind, id: String(item.id), from: "library" } });
    },
    [router],
  );

  const hold = useCallback((item: CardItem, anchor: CardAnchor) => holdHost.current?.open(item, anchor), []);

  /** تعديلُ الكاش تفاؤليّاً — الوصفةُ الواحدة للحالة (D-876) تُعاد هنا من الرقمين */
  const patch = useCallback((key: string, fn: (x: LibraryItem) => LibraryItem) => {
    queryClient.setQueryData<LibraryPayload>(qk.tag("me:library"), (prev) => {
      if (!prev) return prev;
      const items = prev.items.map((x) => (`${x.kind === "tv" ? "tv" : "mv"}-${x.id}` === key ? fn(x) : x));
      const counts = { watching: 0, unstarted: 0, completed: 0, dropped: 0 } as LibraryPayload["counts"];
      for (const x of items) counts[x.status] += 1;
      return { ...prev, items, counts };
    });
  }, []);

  /** 🆕 T856 — الفيلمُ يغيب من رفِّ «أشاهدها» لحظةَ الفعل (القائمةُ المحفوظةُ نفسُها التي يقرؤها الرفّ) */
  const dropWatching = useCallback((id: number) => {
    queryClient.setQueryData<WatchingMoviesPayload>(WATCHING_KEY, (prev) => (prev ? { ...prev, items: prev.items.filter((m) => m.id !== id) } : prev));
  }, []);

  const act = useCallback(
    async (a: HoldAction, item: CardItem) => {
      if (a === "review") {
        openTitle(item);
        return;
      }
      const isTv = item.kind === "tv";
      const statusOf = (x: LibraryItem, watched: number, dropped: boolean): LibraryStatus => {
        if (dropped) return "dropped";
        if (!isTv) return watched > 0 ? "completed" : "unstarted";
        const aired = x.aired;
        const w = Math.min(watched, aired || Infinity);
        if (aired > 0 && w >= aired && w > 0) return "completed";
        return w > 0 ? "watching" : "unstarted";
      };
      try {
        if (a === "start" || a === "pause" || a === "unpause") {
          /* 🆕 D-1280 — «ابدأ» ينقله إلى «أتابعه» بصفر (وصفةُ `showStatusOf`: القرارُ يُحترم بلا حلقة)؛ و«إيقاف
             مؤقّت/كمّل» علَمٌ على الملصق لا يبدّل رفَّه */
          /* D-1281 — «إيقاف مؤقّت» بلا حلقةٍ تراجعٌ عن «ابدأ»: يعود «لم يبدأ» كما يكتبه الخادم (`setWatchState`) */
          patch(item.key, (x) =>
            a === "start" ? { ...x, status: "watching", paused: false } : a === "pause" && x.watched === 0 ? { ...x, status: "unstarted", paused: false } : { ...x, paused: a === "pause" },
          );
          await write<unknown>("/api/v1/track/watch-state", { showTmdbId: item.id, state: a === "start" ? "started" : a === "pause" ? "paused" : null } satisfies WatchStateBody);
        } else if (a === "remove") {
          /* «إزالة» لِما لم يبدأ: يخرج من الشبكة فوراً، و«تراجع» يعيد متابعتَه ثمّ يقرأ المكتبةَ من الخادم
             (الصفُّ الجديد يولد بتاريخ إضافةٍ جديد، فموضعُه يُقرأ ولا يُخمَّن) */
          queryClient.setQueryData<LibraryPayload>(qk.tag("me:library"), (prev) => {
            if (!prev) return prev;
            const items = prev.items.filter((x) => `${x.kind === "tv" ? "tv" : "mv"}-${x.id}` !== item.key);
            const counts = { watching: 0, unstarted: 0, completed: 0, dropped: 0 } as LibraryPayload["counts"];
            for (const x of items) counts[x.status] += 1;
            return { ...prev, items, counts };
          });
          await write<unknown>("/api/v1/track/unfollow", { tmdbId: item.id, mediaType: item.kind } satisfies UnfollowBody);
          say(
            t.holdRemoved,
            {
              label: t.undoWatched,
              onPress: () =>
                void write<unknown>("/api/v1/track/follow", { tmdbId: item.id, mediaType: item.kind, title: item.title, posterPath: item.posterPath } satisfies FollowBody)
                  .catch(() => say(t.apiInternal))
                  .finally(() => void queryClient.invalidateQueries({ queryKey: qk.tag("me:library") })),
            },
            6000,
            "info",
          );
        } else if (a === "drop" || a === "resume") {
          const dropped = a === "drop";
          /* D-1280 — البطاقةُ الحمراء ورفعُها يمسحان الإيقافَ المؤقّت كما يفعل الخادم (`setDropped`) */
          patch(item.key, (x) => ({ ...x, paused: false, status: statusOf(x, x.watched, dropped) }));
          await write<unknown>("/api/v1/track/dropped", { tmdbId: item.id, mediaType: item.kind, dropped } satisfies SetDroppedBody);
        } else if (a === "next") {
          /* T492 — القرصُ يُخفى حتى يقول الخادمُ أيُّ حلقةٍ صارت التالية: «+١» على الشاشة يخطئ عند حدّ الموسم والفلر */
          patch(item.key, (x) => ({ ...x, paused: false, watched: x.watched + 1, next_ep: x.next_ep === undefined ? undefined : null, status: statusOf(x, x.watched + 1, false) }));
          await write<unknown>("/api/v1/track/next-episode", { showTmdbId: item.id } satisfies ShowRefBody);
          void queryClient.invalidateQueries({ queryKey: qk.tag("me:library") });
        } else if (a === "rewatch") {
          patch(item.key, (x) => ({ ...x, watched: 0, rewatch_count: x.rewatch_count + 1, status: statusOf(x, 0, false) }));
          await write<unknown>("/api/v1/track/rewatch", { showTmdbId: item.id } satisfies ShowRefBody);
        } else if (a === "forget") {
          /* 🆕 T856 — «انسَ موضع التوقف» من رفِّ «أشاهدها»: يمسح الموضعَ وحدَه، فيعود الفيلمُ إلى رفِّه في المكتبة إن كان فيها.
             يغيب من الرفّ فوراً، والكتابةُ تُعلن «home» فتُجلب القائمةُ بعدها */
          dropWatching(item.id);
          await write<unknown>("/api/v1/track/forget-position", { tmdbId: item.id, mediaType: item.kind, season: item.stop?.season ?? null, episode: item.stop?.episode ?? null } satisfies ForgetPositionBody);
        } else if (a === "all") {
          if (isTv) {
            patch(item.key, (x) => ({ ...x, paused: false, watched: x.aired, status: statusOf(x, x.aired, false) }));
            await write<unknown>("/api/v1/track/show-watched", { showTmdbId: item.id } satisfies ShowRefBody);
          } else {
            /* T856 — ملصقُ رفِّ «أشاهدها» مفتاحُه `wm-` لا مفتاحُ المكتبة: يُرقَّع الصفُّ برقم الفيلم ويغيب من الرفّ فوراً */
            patch(item.stopOnly ? `mv-${item.id}` : item.key, (x) => ({ ...x, watched: 1, status: "completed" }));
            if (item.stopOnly) dropWatching(item.id);
            await write<unknown>("/api/v1/track/movie", { movieTmdbId: item.id, runtime: null, watched: true } satisfies ToggleMovieBody);
          }
        }
      } catch (e) {
        void queryClient.invalidateQueries({ queryKey: qk.tag("me:library") });
        /* التفاؤلُ في رفِّ «أشاهدها» يُعاد من الخادم */
        if (item.stopOnly) void queryClient.invalidateQueries({ queryKey: WATCHING_KEY });
        const key = e instanceof ApiError ? e.error.message_key : "apiInternal";
        const msg = (t as unknown as Record<string, unknown>)[key];
        say(typeof msg === "string" ? msg : t.apiInternal);
        /* D-1043 — الفشلُ لا يهتزّ «نجاحاً» */
        return false;
      }
    },
    [openTitle, patch, t, say, dropWatching],
  );
  const asItem = useCallback((item: CardItem) => item, []);

  /* بناءُ بطاقات التبويب — الوصفةُ في `library/page.tsx`: التقدّمُ من
     `watched/aired`، والعدُّ المتبقّي حين بدأ ولم يكتمل ولم يُوقَف. */
  const hasFav = useMemo(() => (data.data?.items ?? []).some((x) => x.is_favorite === true), [data.data]);
  /* القائمةُ والتجميعُ صارا في `LibraryPane` (D-965): لوحٌ لكلِّ تبويب، والجارُ يُرسم حيّاً بجانب النشط */

  const inner = screenW - PAGE_PAD * 2;
  const cols = Math.max(1, Math.floor((inner + GAP) / (MIN_COL + GAP)));
  const cellW = Math.floor((inner - GAP * (cols - 1)) / cols);

  const sortLabel = sort === "added" ? t.sortAdded : sort === "title" ? t.sortTitle : sort === "progress" ? t.sortProgress : t.sortSmart;
  const chips: { key: string; label: string; remove: () => void }[] = [
    ...(q.trim() ? [{ key: "q", label: `${t.librarySearchGroup}: ${q.trim()}`, remove: () => setQ("") }] : []),
    ...(fav && hasFav ? [{ key: "fav", label: t.profileFavoritesRail, remove: () => setFav(false) }] : []),
    ...(sort !== "smart" ? [{ key: "sort", label: sortLabel, remove: () => setSort("smart") }] : []),
  ];
  const toolsOn = (q.trim() ? 1 : 0) + (sort !== "smart" ? 1 : 0);

  /* D-947 — الخمسةُ بعدّاداتها كما في `LibraryGrid` (`shows.length` بعد قاطع
     D-946 · `artistCount` · `lists + saved`)، بترتيب صاحبها، والمخفيُّ يغيب
     إلّا إن كان المفتوح (`applyTabPrefs` حرفاً). */
  /* D-1028 (F4) — العدّاداتُ الثلاثة بمرورٍ واحدٍ محفوظ: كانت `nOf` تصفّي المصفوفةَ كلَّها ثلاثَ
     مرّاتٍ في **كلِّ** رسمة (وكلُّ حرفٍ في البحث رسمة). القسمةُ قسمةُ D-946 حرفاً. */
  const coreCounts = useMemo(() => {
    const n = { shows: 0, movies: 0, anime: 0 };
    for (const x of data.data?.items ?? []) {
      if (x.is_anime === true) n.anime += 1;
      else if (x.kind === "tv") n.shows += 1;
      else if (x.kind === "movie") n.movies += 1;
    }
    return n;
  }, [data.data]);
  const nOf = (k: Tab) =>
    k === "shows"
      ? coreCounts.shows
      : k === "movies"
        ? coreCounts.movies
        : k === "anime"
          ? coreCounts.anime
          : k === "artists"
            ? (data.data?.artist_count ?? 0)
            : (data.data?.list_count ?? 0);
  const labelOf = (k: Tab) =>
    k === "shows" ? t.shortShows : k === "movies" ? t.shortMovies : k === "anime" ? t.discoverTabAnime : k === "artists" ? t.shortArtists : t.listsTitle;
  const tabPrefs: TabPref[] = data.data?.tabs ?? (["shows", "movies", "anime", "artists", "lists"] as Tab[]).map((key) => ({ key, hidden: false }));
  /* D-1092 — العدّادُ يُرسم حين تصل البيانات لا قبلها: «٠» بجوار كلِّ تبويبٍ أثناء التحميل كذبةٌ تقول «مكتبتُك فارغة» */
  const tabs: { key: Tab; label: string; n: number | null }[] = tabPrefs
    .filter((p) => !p.hidden || p.key === activeTab)
    .map((p) => ({ key: p.key as Tab, label: labelOf(p.key as Tab), n: data.data ? nOf(p.key as Tab) : null }));
  const coreTab = activeTab === "shows" || activeTab === "movies" || activeTab === "anime";
  /* 🆕 D-1318 (T2) — **تلميحُ المكتبة بدوره** (`useHintTurn`): الضغطُ المطوّل في الألواح الثلاثة (معرّفُه معرّفُ «اكتشف»
     — أيُّهما وصله أوّلاً)، وتلميحُ القوائم عند أوّل فتحٍ لتبويبها. والتبديلُ بينهما زيارةٌ جديدة (`scope`). */
  const hintTurn = useHintTurn(coreTab ? HOLD_HINT : activeTab === "lists" ? LISTS_HINT : NO_HINT, data.data?.hints, coreTab ? "core" : activeTab);
  const hiddenRails = data.data?.hidden_rails ?? [];

  /* 🆕 D-953 — **السحبُ الأفقيُّ في الفراغ ينقل التبويب** (فكرةُ أحمد بتسجيل:
     «إذا حرّكت إصبعي في المكان الفاضي بين watching وnot started… ينتقل من
     shows إلى movies»). خيارٌ ثانٍ بجانب الضغط، لا بديلٌ عنه.
     🔑 **لماذا «الفراغُ» تحديداً ولا `PagerView`**: صفوفُ الحالات المطويّة
     تتمرّر أفقيّاً، وصفحةٌ تنزلق كاملةً تسرق سحبَها. فالحكمُ لنظام المستجيب
     نفسِه: الصفُّ الأفقيُّ يستولي على السحب أصليّاً بعد ٨ بكسل (Android)،
     **ونحن لا نسأل قبل ٢٠ بكسل** — فما وصلنا فهو سحبٌ لم يُرِده أحد.
     والقائمةُ العموديّة لا تعترض الأفقيّ. **والاتّجاهُ اتّجاهُ القراءة**: التالي
     في جهة النهاية (RTL: السحبُ يميناً = التالي). التبويباتُ المخفيّة لا تُزار. */
  /* ⚖️ D-961 — الإيماءةُ نفسُها (عتباتُ D-953) انتقلت إلى `TabSlide`، **ومعها
     صار للانتقال حركة**: `setTab` تبقى بابَ التبديل الوحيد، تُنادى من الضغطة
     ومن السحب معاً. */
  const tabsOrder = useMemo(() => tabs.map((x) => x.key), [tabs]);
  /* 🆕 T628 — خطُّ التبويب يمشي مع اللوح كمنصّة X (`useTabTrack`) */
  const tabTrack = useTabTrack(tabsOrder.length, tabsOrder.indexOf(activeTab));

  /* D-966 — الكسوةُ الذكيّة: الرأسُ (بتبويباته وأدواته) والشريطُ يختبئان مع النزول
     ويعودان مع الرجوع — حدودُ `ChromeAutoHide` الويب حرفاً. **الورقةُ كلُّها** (رأسٌ +
     ألواح) تصعد بارتفاع الرأس وتمتدّ تحت الشاشة بمقداره، فلا يتغيّر ارتفاعُ شيءٍ ولا
     يقفز المحتوى؛ وذيلُ التمرير يزيد بالمقدار نفسِه. وقلبُ التبويب يُعيد الكسوةَ
     (بابُ `reveal` — درسُ D-524). */
  const chrome = useChromeHide();
  /* تقديرٌ أوّليٌّ قبل القياس (ترويسة + تبويبات) — فلا يقفز المحتوى في أوّل إطار.
     🆕 D-1210 — بلا صفِّ الأدوات: خانةُ «الإحصائيات · النشاط» والرقاقاتُ نزلت إلى رأس اللوح */
  const [topH, setTopH] = useState(insets.top + HEADER_H + 46);
  const bottomPad = navH + 24;
  const { reveal } = chrome;
  useEffect(() => {
    reveal();
  }, [activeTab, reveal]);

  const openWeb = leaveTo;

  /* تصنيفُ ما لم يُصنَّف — مرّةً، عند من فتح التبويب (D-182)، كما في `LibraryGrid` */
  const [classifying, setClassifying] = useState(false);
  const askedRef = useRef(false);
  const animeUnknown = data.data?.anime_unknown ?? 0;
  useEffect(() => {
    if (activeTab !== "anime" || animeUnknown <= 0 || askedRef.current) return;
    askedRef.current = true;
    setClassifying(true);
    write<{ classified: number }>("/api/v1/me/library/classify-anime", {})
      .catch(() => null)
      .finally(() => setClassifying(false));
  }, [activeTab, animeUnknown]);

  /* 🆕 D-1210 — **خانةُ «الإحصائيات · النشاط» (والرقاقاتُ فوقها) رأسُ اللوح لا رأسُ الشاشة** (بلاغُ أحمد بتسجيل،
     ١ أكتوبر: «إذا لفّيت لليست تروح فوق سمارت ثم تختفي، شكلها مو حلو»). كانت في الرأس الثابت وتغيب في «قوائم» (D-832):
     أثناء السحب تبقى فوق لوح القوائم، ثمّ تختفي عند الوصول فيقصر الرأسُ ويقفز المحتوى — وعند الرجوع العكس. الآن
     تعيش أوّلَ محتوى الألواح التي تحتاجها (مسلسلات · أفلام · أنمي · فنّانون) فتنزلق مع لوحها، و«قوائم» تنزلق بدونها،
     والرأسُ بارتفاعٍ واحدٍ في كلِّ تبويب. ⚖️ الثمن المعلن: تتمرّر مع المحتوى بدل أن تختبئ مع الرأس عند النزول.
     القلبُ والرقاقاتُ للألواح الأساسيّة وحدَها كما كانت (`coreTab`). */
  const clearTools = useCallback(() => {
    setQ("");
    setSort("smart");
  }, []);
  const toggleFav = useCallback(() => setFav((v) => !v), []);
  const coreHead = <PaneHead chips={chips} onClearAll={clearTools} fav={fav} onFav={hasFav ? toggleFav : undefined} onLeave={leaveTo} />;
  const artistsHead = <PaneHead chips={[]} onClearAll={clearTools} fav={false} onLeave={leaveTo} />;

  return (
    <View style={{ flex: 1, backgroundColor: tokens.bg }}>
    {/* 🆕 T708 — تدرّجُ «صمّم لونك» خلف المحتوى (`PageWash`) */}
    <PageWash />
    {/* ⚖️ D-969 — **الرأسُ وحدَه يتحرّك والمحتوى ثابت** (بلاغُ أحمد بتسجيل على 1.8.2: «في الهوم
        الدوك سلس… في اكتشف والمكتبة أبغى نفس السلاسة»): D-966 رفعت الورقةَ كلَّها بارتفاع الرأس
        فقفز المحتوى معه — **والويبُ يحرّك الكسوةَ فقط والمحتوى يظهر من تحتها** (`transform`
        على `.chrome-top` وحدَه). فالرأسُ مطلقٌ فوق الألواح، والألواحُ تملأ الشاشةَ وتبدأ
        بحشوةٍ علويّة بارتفاعه — ما مرّ تحته يظهر حين يختبئ، كما في الويب حرفاً. */}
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
      {/* الترويسة: `header` ٦٤ بحدٍّ سفليّ `border-border`، الاسمُ في المنتصف `text-15 font-bold` */}
      <View
        style={{
          height: HEADER_H,
          borderBottomWidth: 1,
          borderBottomColor: tokens.border,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {/* ⚖️ D-980 — بلا سهمِ رجوع: الشريطُ السفليّ (D-961) هو المخرج كما في صفحة الويب،
            والسهمُ كان بقيّةَ زمنٍ لم يكن فيه شريط؛ زرُّ النظام للرجوع يبقى (`back`). */}
        <Text size={15} weight="700">{t.libraryTitle}</Text>
        {/* 🆕 D-1569 — صورةُ الحساب في البداية كالرئيسيّة، وشعارُ Loopz في الطرف، والجرسُ في الرئيسيّة وحدَها (أحمد ٢٩ أكتوبر) */}
        <HeaderEdges from="library" />
      </View>

      {/* التبويباتُ الثلاثة — عائلةُ segmented الواحدة، وزرُّ الأدوات في طرفها (`FilterIconButton`: `h-9 w-9 rounded-full border`) */}
      <View style={{ flexDirection: "row", alignItems: "stretch", borderBottomWidth: 1, borderBottomColor: tokens.divider, paddingHorizontal: PAGE_PAD }}>
        <ReadingRow showsHorizontalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, alignItems: "stretch" }}>
        {tabs.map((tb, i) => {
          const on = tb.key === lit;
          return (
            <Pressable
              key={tb.key}
              onPress={() => setTab(tb.key)}
              onLayout={tabTrack.onTabLayout(i)}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              /* D-1076 — هندسةُ شريط «اكتشف» حرفاً (طلبُ أحمد بلقطتين: «الخطّ الأحمر خلّ حجمه وأبعاده مثل
                 اكتشف»): أعمدةٌ متساوية (`flexBasis 0`)، `paddingVertical 12`، النشطُ وزن 700، وخطٌّ سفليّ
                 2 من `borderBottom` لا حبّةٌ مطلقة 3. العدّادُ يبقى صغيراً بجوار الاسم — وهو الفرقُ الوحيد.
                 ⚖️ شريطان لعائلةٍ واحدة بمقاسين عيبٌ (القاعدة ٣) — دُوّن للتوحيد في مكوّنٍ واحد. */
              style={{ flexGrow: 1, flexBasis: 0, flexShrink: 0, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5, paddingVertical: 12, paddingHorizontal: 8, borderBottomWidth: 2, borderBottomColor: on && !tabTrack.ready ? tokens.accent : "transparent" }}
            >
              <Text size={14} weight={on ? "700" : "600"} color={on ? tokens.fg : tokens.muted}>{tb.label}</Text>
              {tb.n !== null ? <Text size={12} color={on ? tokens.accent : tokens.muted + "B3"} style={{ fontVariant: ["tabular-nums"] }}>{String(tb.n)}</Text> : null}
            </Pressable>
          );
        })}
        {tabTrack.underline(tokens.accent)}
        </ReadingRow>
        {/* 🆕 T724 — في «فنّانون» و«قوائم» كانت الورقةُ «عرض» وحدَه، وقد خرج إلى «تخصيص»: لا زرَّ لورقةٍ فارغة */}
        {coreTab ? (
        <Pressable
          onPress={() => setTools(true)}
          accessibilityLabel={t.libraryToolsTitle}
          /* D-1376 — الدائرةُ صغرت إلى ٣٢ فصار للزرّ هامشُ لمسٍ كأخويه في «اكتشف» والمجتمع */
          hitSlop={controlSize.filterSlop}
          style={{ alignSelf: "center", marginBottom: 4, width: controlSize.filterBtn, height: controlSize.filterBtn, borderRadius: controlSize.filterBtn / 2, borderWidth: 1, borderColor: tokens.border, alignItems: "center", justifyContent: "center", marginStart: 8 }}
        >
          <Icon name="sliders" size={controlSize.filterIcon} color={toolsOn > 0 ? tokens.fg : tokens.muted} />
          {toolsOn > 0 ? (
            <View style={{ position: "absolute", top: -4, end: -4, minWidth: 17, height: 17, paddingHorizontal: 4, borderRadius: 9, backgroundColor: tokens.elevated, borderWidth: 1, borderColor: tokens.border, alignItems: "center", justifyContent: "center" }}>
              <Text fixed size={10} weight="800">{String(toolsOn)}</Text>
            </View>
          ) : null}
        </Pressable>
        ) : null}
      </View>

    </View>
    </ChromeTop>

      {/* D-965 — لوحٌ لكلِّ تبويب: `TabSlide` يرسم النشطَ، ويسلّح الجارَ حيّاً عند قفل السحب */}
      <TabSlide
        order={tabsOrder}
        tab={activeTab}
        onTab={setTab}
        onAim={setAim}
        progress={tabTrack.progress}
        perfScreen="library"
        render={(k, on) =>
          k === "artists" ? (
            <ArtistsTab onOpenWeb={openWeb} topPad={topH} bottomPad={bottomPad} onScroll={chrome.onScroll} head={artistsHead} />
          ) : k === "lists" ? (
            <ListsTab hiddenRails={hiddenRails} onOpenWeb={openWeb} say={sayTone} topPad={topH} bottomPad={bottomPad} onScroll={chrome.onScroll} hint={hintTurn === "lists-tab"} />
          ) : (
            <LibraryPane
              tab={k}
              holdHint={hintTurn === "library-hold"}
              data={data}
              q={q}
              sort={sort}
              fav={fav && hasFav}
              open={open}
              setOpen={setOpen}
              cols={cols}
              cellW={cellW}
              topPad={topH}
              bottomPad={bottomPad}
              onScroll={chrome.onScroll}
              classifying={k === "anime" && classifying}
              onOpen={openTitle}
              onHold={hold}
              onClearSearch={() => setQ("")}
              onLeave={leaveTo}
              onReady={on ? onPaneReady : undefined}
              onFlatPainted={on ? onFlatPainted : undefined}
              head={coreHead}
              jump={jump && jump.tab === k ? jump : null}
              onJumped={clearJump}
            />
          )
        }
      />
      {/* D-961 — الشريطُ الخماسيُّ كما في كلِّ صفحةٍ ويبيّة؛ «المكتبة» هي الخانةُ المضيئة — D-966: يهبط بارتفاعه مع النزول */}
      <DockLink
        k="library"
        hidden={chrome.hidden}
        locked={!!leaving}
        onGo={(k) => {
          if (k === "library") return;
          if (k === "news") {
            switchTo("/discover");
            return;
          }
          /* Phase 11-G — البحثُ أصليّ: تبديلٌ كأخويه لا بابٌ ويبيّ */
          if (k === "search") {
            switchTo("/search");
            return;
          }
          leaveTo(k === "home" ? "/" : "/people");
        }}
      />
      {/* 🆕 T724 — الورقةُ للبحث والترتيب وحدَهما، فلا تُفتح إلّا في تبويبات الأعمال */}
      {tools && coreTab ? (
        <ToolsSheet
          q={q}
          onQ={(v) => {
            if (v.trim()) flatEnd.current = span("library.flatgrid");
            setQ(v);
          }}
          sort={sort}
          onSort={(v) => {
            if (v !== "smart") flatEnd.current = span("library.flatgrid");
            setSort(v);
          }}
          onClose={() => setTools(false)}
        />
      ) : null}
      <HoldHost hostRef={holdHost} variant="library" toItem={asItem} onAction={act} />
      {leaving ? (
        /* D-951 — حجابٌ يمنع ضغطةً ثانية، ومؤشّرٌ صغيرٌ فوق المكتبة حتّى تصل الصفحة (أقلّ من ثانية عادةً) */
        <View pointerEvents="auto" style={{ position: "absolute", inset: 0, alignItems: "center", justifyContent: "center" }}>
          <ActivityIndicator color={tokens.accent} />
        </View>
      ) : null}
      <ToastHost hostRef={toastHost} bottom={navH + 16} />
    </View>
  );
}

/**
 * لوحُ تبويبٍ أساسيّ (مسلسلات · أفلام · أنمي) — D-965. **كلُّ ما يخصّ تبويباً
 * واحداً يعيش هنا** (المصافي والترتيب والتجميع وموضعُ التمرير)، فيستطيع
 * `TabSlide` أن يرسم لوحين جنباً إلى جنب في أثناء السحب. **البياناتُ واحدةٌ**
 * (`me:library` محمّلةٌ أصلاً) فالجارُ يُرسم فوراً بلا نداء.
 */
function LibraryPane({
  tab,
  holdHint,
  data,
  q,
  sort,
  fav,
  open,
  setOpen,
  cols,
  cellW,
  topPad,
  bottomPad,
  onScroll,
  classifying,
  onOpen,
  onHold,
  onClearSearch,
  onLeave,
  onReady,
  onFlatPainted,
  head,
  jump,
  onJumped,
}: {
  tab: Tab;
  /** D-1318 — دورُ تلميح الضغط المطوّل في هذه الزيارة (يحسبه الأبُ — `useHintTurn`)، لا «لم يُقرأ بعد» وحدَها */
  holdHint: boolean;
  data: { data?: LibraryPayload; isLoading: boolean; isError: boolean; refetch: () => unknown };
  q: string;
  sort: LibrarySort;
  /** المصفاةُ فعّالةٌ فقط حين لصاحبها مفضّلة (`fav && hasFav` عند المنادي) */
  fav: boolean;
  open: Set<string>;
  setOpen: React.Dispatch<React.SetStateAction<Set<string>>>;
  cols: number;
  cellW: number;
  /** ارتفاعُ الرأس المطلق فوق اللوح (D-969) — يُحشى به أوّلُ المحتوى لا اللوحُ نفسُه */
  topPad: number;
  bottomPad: number;
  /** الكسوةُ الذكيّة تقرأ التمرير (D-966) */
  onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
  classifying: boolean;
  onOpen: (item: CardItem) => void;
  onHold: (item: CardItem, anchor: CardAnchor) => void;
  onClearSearch: () => void;
  onLeave: (path: string) => void;
  /** F0 (D-1024) — أوّلُ تخطيطٍ للّوح وفيه بيانات؛ للنشط وحدَه */
  onReady?: () => void;
  /** F0 — الشبكةُ المسطّحة التزمت بهذا العدد؛ للنشط وحدَه */
  onFlatPainted?: (count: number) => void;
  /** 🆕 D-1210 — رأسُ اللوح (الرقاقات · «الإحصائيات · النشاط» · القلب): أوّلُ المحتوى فينزلق مع لوحه */
  head: React.ReactNode;
  /** 🆕 T375 — رفٌّ طُلب من خارج الشاشة: ينزل اللوحُ إلى رأسه (`n` يتبدّل مع كلِّ طلب) */
  jump: { status: LibraryStatus; n: number } | null;
  /** الطلبُ نُفِّذ: يُمحى عند الأب فلا يعود لوحٌ يُركَّب من جديد (سحبُ تبويب) إلى الرفِّ نفسِه */
  onJumped: () => void;
}) {
  const { t, locale } = useApp();
  /** القائمةُ بعد المصافي والترتيب — الوصفةُ في `LibraryGrid.tsx` (`items`) حرفاً */
  const list = useMemo(() => {
    const items = data.data?.items ?? [];
    /* 🆕 D-946 — **الأنمي في تبويبه وحدَه**: المعلَّمُ أنمياً يخرج من
       «مسلسلاتي» و«أفلامي»؛ وغيرُ المصنَّف (`null`) يبقى في تبويبه الأصليّ.
       **الوصفةُ حرفاً كما في `library/page.tsx`** (B5: تكافؤٌ لا تقريب). */
    const inTab = items.filter((x) =>
      tab === "anime"
        ? x.is_anime === true
        : x.is_anime !== true && (tab === "shows" ? x.kind === "tv" : x.kind === "movie"),
    );
    const byFav = fav ? inTab.filter((x) => x.is_favorite === true) : inTab;
    const needle = normalizeSearch(q);
    const filtered = needle ? byFav.filter((x) => normalizeSearch(x.display_title ?? x.title).includes(needle)) : byFav;
    const rank = (st: LibraryStatus) => STATUS_ORDER.indexOf(st);
    const rows = filtered.map((x, i) => ({ c: toCard(x), x, i }));
    if (sort === "added") rows.sort((a, b) => b.x.added_at.localeCompare(a.x.added_at));
    else if (sort === "title") {
      const cmp = byTitle(locale === "en" ? "en" : "ar");
      rows.sort((a, b) => cmp(a.c.title, b.c.title));
    } else if (sort === "progress")
      rows.sort((a, b) => (a.c.progress >= 100 ? 1 : 0) - (b.c.progress >= 100 ? 1 : 0) || b.c.progress - a.c.progress);
    else rows.sort((a, b) => rank(a.x.status) - rank(b.x.status) || (a.x.status === "watching" ? b.c.progress - a.c.progress : 0) || a.i - b.i);
    return rows;
  }, [data.data, tab, fav, q, sort, locale]);

  /* التجميعُ بالحالة في الفرز «ذكيّ» بلا بحث فقط (G2/G3) — غيرُه شبكةٌ مسطّحة */
  const grouped = sort === "smart" && !q.trim();
  /* 🆕 T856 — **رفُّ «أشاهدها» في الأفلام** (خالد ٨ ديسمبر «٢ب»): الفيلمُ لا حلقاتِ له، فكان ما بدأه ولم يكمله يقع في «لم أبدأها».
     الرفُّ أعلى الرفوف بقائمة «أفلام أشاهدها» نفسِها (`/me/watching` — ورقةُ الرئيسيّة تقرؤها)، وملصقُه ملصقُها: شارةُ الموضع والمنصّةُ
     تحت الاسم. وفيلمٌ فيه يخرج من «لم أبدأها». يغيب مع مصفاة المفضّلة (القائمةُ لا تعرف المفضّل) ومع الأنمي (تبويبُه وحدَه، D-946) */
  /* لا يُجلب إلّا والمكتبةُ ظاهرة: هي مركَّبةٌ خلف الرئيسيّة، وكلُّ ✓ هناك يُبطل القائمة (مراجعةٌ مستقلّة) */
  const [inFocus, setInFocus] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setInFocus(true);
      return () => setInFocus(false);
    }, []),
  );
  const watching = useWatchingMovies(inFocus && grouped && tab === "movies" && !fav);
  const groups = useMemo(() => {
    if (!grouped) return [] as { status: Shelf; items: CardItem[] }[];
    /* الأنميُّ في تبويبه، والمتروكُ في رفِّه الأحمر بقائمته («كمّل») — لا يُسحبان إلى «أشاهدها» */
    const kept = new Set((data.data?.items ?? []).filter((x) => x.kind === "movie" && (x.is_anime === true || x.status === "dropped")).map((x) => x.id));
    const started = tab === "movies" && !fav ? (watching.data?.items ?? []).filter((m) => !kept.has(m.id)) : [];
    const startedIds = new Set(started.map((m) => m.id));
    const by = new Map<Shelf, CardItem[]>();
    if (started.length) by.set("watching", started.map((m) => watchingItem(m)));
    for (const { c, x } of list) {
      /* يخرج من «لم أبدأها» وحدَه */
      if (x.kind === "movie" && x.status === "unstarted" && startedIds.has(x.id)) continue;
      const shelf: Shelf = c.paused ? "paused" : x.status;
      const b = by.get(shelf);
      if (b) b.push(c);
      else by.set(shelf, [c]);
    }
    return [...by].sort(([a], [b]) => SHELF_ORDER.indexOf(a) - SHELF_ORDER.indexOf(b)).map(([status, items]) => ({ status, items }));
  }, [grouped, list, tab, fav, watching.data, data.data]);

  /* D-1044 (F5) — السحبُ يعيد جلبَ المكتبة (كاشُها واحدٌ للتبويبات كلِّها) */
  const refreshControl = usePullRefresh([qk.tag("me:library"), WATCHING_KEY], topPad);

  /* D-1025 (F1) — الصفوفُ المسطّحة للقائمة الافتراضيّة */
  const rows = useMemo(() => buildRows(grouped, list, groups, open, cols), [grouped, list, groups, open, cols]);
  const [sight] = useState(createRowSight);
  /* F1 — الأسماءُ الماشيةُ تنطفئ حين تُغطّى الشاشةُ (صفحةُ عمل، أو تبويبٌ آخر) وتعود بظهورها.
     🆕 D-1209 — **يُبلَّغ المخزنُ مباشرةً من الظهور، بلا حالة React**: كان `useIsFocused()` في رأس الشاشة، فكلُّ دخولٍ
     إلى المكتبة وكلُّ خروجٍ منها يعيد رسمَ الشاشة كلِّها بألواحها — لأجل سطرٍ يمشي. قياسُ D-1208 (جوال خالد): المكتبةُ
     أثقلُ التبويبات (وسيطُ ١٩٠ms، منها ١٤٢ بعد الظهور و~١٠ إطاراتٍ ضائعة). الآن لا يُعاد رسمُ إلّا الصفِّ الذي تبدّلت
     رؤيتُه (`useSyncExternalStore` في `rowSight`)، والمعنى نفسُه: الظهورُ هنا هو ظهورُ التنقّل كما كان `useIsFocused`. */
  useFocusEffect(
    useCallback(() => {
      sight.setFocused(true);
      return () => sight.setFocused(false);
    }, [sight]),
  );
  const onViewable = useCallback(({ viewableItems }: { viewableItems: { item: Row }[] }) => sight.set(viewableItems.map((v) => v.item.key)), [sight]);

  const onToggle = useCallback(
    (status: Shelf, count: number, opening: boolean) => {
      /* F0 — `library.shelf.open`: من الضغطة إلى ما بعد رسم الشبكة، بعدد ما فيها */
      if (opening) afterPaint(span("library.shelf.open", { count }));
      setOpen((prev) => {
        const next = new Set(prev);
        if (next.has(status)) next.delete(status);
        else next.add(status);
        return next;
      });
    },
    [setOpen],
  );
  const renderRow = useCallback(
    ({ item: r }: { item: Row }) =>
      r.t === "grid" ? (
        <GridRow row={r} cellW={cellW} sight={sight} onOpen={onOpen} onHold={onHold} />
      ) : r.t === "header" ? (
        <HeaderRow row={r} onToggle={onToggle} />
      ) : r.t === "rail" ? (
        <RailRow row={r} sight={sight} onOpen={onOpen} onHold={onHold} />
      ) : (
        <SoloRow row={r} sight={sight} onOpen={onOpen} onHold={onHold} />
      ),
    [cellW, sight, onOpen, onHold, onToggle],
  );

  /* 🔑 **ذاكرةُ التمرير** (`memory.y[tab]` — عقدُ المالك: الرجوعُ لا يقفز إلى الأعلى): `ScrollView`
     كان يأخذ `contentOffset` ابتداءً، و`FlashList` لا يملكه — فيُستعاد الموضعُ بـ`scrollToOffset`
     عند أوّل تحميل، **واللوحُ شفّافٌ حتّى يستقرّ** فلا تُرى القفزةُ من الصفر. والموضعُ يُقرأ
     مرّةً عند التركيب: أحداثُ التمرير الأولى تكتب في `memory` قبل الاستعادة.
     ⚖️ الثمن معلن: القائمةُ الافتراضيّة تقدّر ارتفاعَ ما لم تقسه بعد، فموضعٌ عميقٌ قد يرسو
     بفارق صفّ — يُراجَع على الجهاز. وأحداثُ ما قبل الاستعادة لا تصل الكسوةَ الذكيّة: قفزةُ
     الاستعادة ليست «نزولاً» فلا تُخفي الرأس. */
  const listRef = useRef<FlashListRef<Row>>(null);
  const [startY] = useState(() => memory.y[tab] ?? 0);
  const [shown, setShown] = useState(startY <= 0);
  const restored = useRef(startY <= 0);
  const restore = useCallback(() => {
    if (restored.current) return;
    listRef.current?.scrollToOffset({ offset: startY, animated: false });
    afterPaint(() => {
      restored.current = true;
      setShown(true);
    });
  }, [startY]);
  /* حزامُ أمان: لوحٌ لم يبلّغ تحميلَه (قائمةٌ فرغت في الأثناء) لا يبقى شفّافاً */
  const waiting = data.isLoading;
  useEffect(() => {
    if (shown || waiting) return;
    const id = setTimeout(() => {
      restored.current = true;
      setShown(true);
    }, 600);
    return () => clearTimeout(id);
  }, [shown, waiting]);
  const handleScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (!restored.current) return;
      memory.y[tab] = e.nativeEvent.contentOffset.y;
      onScroll(e);
    },
    [tab, onScroll],
  );
  /* 🆕 T375 — **النزولُ إلى الرفِّ المطلوب** بعد أن يستقرّ اللوح (`shown`: استعادةُ الموضع انتهت فلا تكتب فوقه).
     الرأسُ يرسو تحت الكسوة (`viewOffset` بارتفاعها)، ورفٌّ غائبٌ (لا أعمالَ موقوفةً مثلاً) ⇒ أعلى التبويب، لا مكانٌ عشوائيّ.
     مرّةً لكلِّ طلب: تحديثُ البيانات بعده لا يسحب صاحبَ الشاشة إليه ثانيةً. */
  const jumped = useRef(0);
  useEffect(() => {
    if (!jump || !shown || jumped.current === jump.n || rows.length === 0) return;
    jumped.current = jump.n;
    onJumped();
    const index = rows.findIndex((r) => r.t === "header" && r.status === jump.status);
    afterPaint(() => {
      if (index < 0) listRef.current?.scrollToOffset({ offset: 0, animated: true });
      else listRef.current?.scrollToIndex({ index, animated: true, viewOffset: topPad + 12 });
    });
  }, [jump, shown, rows, topPad, onJumped]);
  /* D-954 — التلميحُ في رأس القائمة كما في `LibraryGrid` (فوق الشبكة، تحت الأدوات)، **ولا يُرسم
     إن قُرئ في الحساب** — على أيِّ جهاز. **رأسُ قائمةٍ لا صفٌّ فيها** (F1): الصفُّ يُنزع حين
     يبتعد، والتلميحُ يعلن قراءتَه عند نزعه — فكان التمريرُ وحدَه سيُعلنه مقروءاً. */
  const hint = useMemo(
    () => (
      <>
        <View style={{ paddingHorizontal: PAGE_PAD }}>{head}</View>
        {/* بطاقةُ «بانتظار تقييمك» المستقلّة خرجت (T805): صارت خانةً في رأس اللوح نفسِه، فلا يُقال الشيءُ مرّتين */}
        {holdHint ? <OneTimeHint id="library-hold" text={t.longPressHint} style={{ marginHorizontal: PAGE_PAD, marginBottom: SHELF_GAP }} /> : null}
      </>
    ),
    [holdHint, t, head],
  );

  /* F0 — بعد كلِّ التزامٍ لشبكةٍ مسطّحةٍ يُخبَر الأبُ؛ هو يعرف إن كان ينتظر قياساً */
  useEffect(() => {
    if (!grouped && list.length > 0) onFlatPainted?.(list.length);
  }, [grouped, list, onFlatPainted]);

  /* ملاحظةُ التصنيف تعيش فوق اللوح المطلق (تحت الرأس مباشرةً) لا داخل التمرير */
  const note = classifying ? (
    <Text size={12} muted style={{ textAlign: "center", paddingVertical: 8, position: "absolute", top: topPad, left: 0, right: 0, zIndex: 1 }}>{t.animeClassifying}</Text>
  ) : null;
  const wrap = (body: React.ReactNode, scrolls = false) => (
    <View style={{ flex: 1, paddingTop: scrolls ? 0 : topPad }}>
      {note}
      {/* D-1210 — الرأسُ في مكانه نفسِه والبياناتُ تُحمَّل أو القائمةُ فارغة: لا قفزةَ حين تصل */}
      {scrolls ? null : <View style={{ paddingHorizontal: PAGE_PAD, paddingTop: 12 }}>{head}</View>}
      {body}
    </View>
  );
  if (data.isLoading) return wrap(<Skeleton cols={cols} cellW={cellW} />);
  if (data.isError) return wrap(<Empty text={t.apiInternal} cta={t.errorRetry} onCta={() => void data.refetch()} />);
  /* T856 — رفُّ «أشاهدها» قد يحمل أفلاماً ليست في المكتبة: لا تُخفيه رسالةُ «مكتبتك فارغة» */
  if (list.length === 0 && !groups.length)
    return wrap(
      <Empty
        text={q.trim() ? t.libSearchEmpty(q.trim()) : tab === "anime" ? t.libAnimeEmpty : t.libraryEmpty}
        cta={q.trim() ? t.libSearchEmptyCta : tab === "anime" ? t.libAnimeEmptyCta : t.libraryEmptyCta}
        onCta={() => {
          if (q.trim()) {
            onClearSearch();
            return;
          }
          onLeave(tab === "anime" ? "/news?tab=anime" : "/news");
        }}
      />,
    );
  return wrap(
    <View style={{ flex: 1, opacity: shown ? 1 : 0 }}>
      <FlashList
        ref={listRef}
        data={rows}
        renderItem={renderRow}
        keyExtractor={rowKey}
        getItemType={rowType}
        /* `open` يغيّر نصَّ الرأس («إغلاق» بدل العدد) — وهو داخل الصفّ أصلاً، فلا `extraData` */
        ListHeaderComponent={hint}
        contentContainerStyle={{ paddingTop: topPad + 12, paddingBottom: bottomPad }}
        showsVerticalScrollIndicator={false}
        refreshControl={refreshControl}
        onLayout={onReady}
        onLoad={restore}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        /* 🆕 D-1334 — إطاراتُ تمرير العمود تُعدّ (`scroll.jank`، قياسٌ لا يغيّر سلوكاً) */
        {...scrollJank("library", "v", tab)}
        onViewableItemsChanged={onViewable}
        viewabilityConfig={VIEWABILITY}
        /* 🆕 D-1247 — **صفوفُ الشاشة الأولى في دفعةٍ واحدة**. القائمةُ ترسم أوّلَ بنائها على دفعاتٍ من عنصرين
           (`initialDrawBatchSize = 2` في مصدرها): ترسم وتقيس ثمّ تزيد. تسجيلُ أحمد ٣ أكتوبر بعد التركيب المسبق (D-1246):
           الشاشةُ كاملةٌ من أوّل إطار **إلّا الرفَّ الثالث** — صناديقُ فارغةٌ إطارين ثمّ تتحمّض — فدفعتُه لم تُرسم والشاشةُ
           مخفيّة، ورُسمت لحظةَ الظهور فبدأت صورُه التحميلَ حينها. ٨ تغطّي عناصرَ الشاشة الأولى (ثلاثةُ رؤوسٍ وثلاثةُ
           رفوف)، والقائمةُ لا ترسم بها إلّا **الظاهرَ** مهما كبر الرقم. تجربةٌ تُحكم بالتسجيل. */
        overrideProps={LIST_OVERRIDES}
      />
    </View>,
    true,
  );
}

/**
 * 🆕 T805 (أحمد ٦ ديسمبر «المكتبة أ») — **سطرٌ واحد: «بانتظار تقييمك» · «بلا مراجعة» · القلب**. كانت «بانتظار تقييمك» بطاقةً
 * كاملةً تحت الرأس تكرّر ما في صفّه، و«الإحصائيات» خانةً لها بابان آخران (الملفّ والقائمة الجانبية). فصار البابان اللذان يطلبان
 * فعلاً منك في الصفّ نفسِه، كلٌّ بعدده. الخاناتُ ثابتةٌ: العددُ يغيب حين يكون صفراً والخانةُ تبقى، فلا يقفز الصفّ.
 *
 * 🆕 D-1210 — رأسُ اللوح: رقاقاتُ «ما اخترتَه» ثمّ خانةُ «الإحصائيات · النشاط» والقلب — هي نفسُها التي كانت في
 * رأس الشاشة (D-453/D-671/D-1018/D-1076) بلا تغييرٍ في شكلها، نُقلت فقط. بلا حشوةٍ أفقيّة: مضيفُها يحشوها.
 * `onFav` غائبٌ ⇒ لا قلب (لا مفضّلةَ لصاحبها، أو لوحُ الفنّانين).
 */
function PaneHead({
  chips,
  onClearAll,
  fav,
  onFav,
  onLeave,
}: {
  chips: { key: string; label: string; remove: () => void }[];
  onClearAll: () => void;
  fav: boolean;
  onFav?: () => void;
  onLeave: (path: string) => void;
}) {
  const { t, tokens, locale } = useApp();
  /* 🆕 T784 — عددُ «بلا مراجعة»: صفحةٌ بصفٍّ واحد من «تقييماتي» تحمل العدّين (الكلّ − بمراجعة). مفتاحُه تحت `me:ratings`
     فحفظُ رأيٍ أو تقييمٍ في أيّ مكانٍ يجدّده — ولا يحجب الرأسَ: الرقمُ يظهر حين يصل */
  const door = useQuery({
    queryKey: ["me:ratings", "door"] as const,
    queryFn: async () => (await api<MyRatingsPayload>("/api/v1/me/ratings?limit=1&offset=0")).data,
    staleTime: 60_000,
  });
  const unreviewed = Math.max(0, (door.data?.total ?? 0) - (door.data?.with_comment ?? 0));
  /* عددُ «بانتظار تقييمك» من الملخّص نفسِه الذي تقرؤه الرئيسيّة و«تقييماتي» — مفتاحٌ واحدٌ يتجدّد حين تغادر شاشةَ التقييم */
  const queued = useRateQueueSummary().data?.total ?? 0;
  return (
    <View style={{ marginBottom: 12 }}>
      {chips.length > 0 ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, paddingBottom: 8, marginBottom: 12 }}>
          {chips.map((c) => (
            <Pressable
              key={c.key}
              onPress={c.remove}
              accessibilityLabel={t.browseRemoveFilter(c.label)}
              style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill, borderWidth: 1, borderColor: tokens.accent + "66", backgroundColor: tokens.accent + "1A" }}
            >
              <Text size={14} weight="600" color={tokens.accent} numberOfLines={1} style={{ maxWidth: 224 }}>{c.label}</Text>
              <Icon name="close" size={12} color={tokens.accent} />
            </Pressable>
          ))}
          <Pressable onPress={onClearAll} style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill, borderWidth: 1, borderColor: tokens.border }}>
            <Text size={12} weight="600" muted>{t.browseClearAll}</Text>
          </Pressable>
        </View>
      ) : null}
      {/* 🆕 T952 (أحمد ١٢ ديسمبر «٧٧ نفذ»: «هذي لونها أسود مثل الكارد») — أرضُ الصفحة (`tokens.bg`) كبطاقة الأرقام في الرئيسيّة، لا شفّافٌ يُظهر لونَ الثيم */}
      <View style={{ flexDirection: "row", borderWidth: 1, borderColor: tokens.border, borderRadius: radius.card, overflow: "hidden", backgroundColor: tokens.bg }}>
        {(
          [
            { path: "/rate-queue", icon: "star", label: t.rateQueueShort },
            /* 🆕 T784 (أحمد ٥ ديسمبر «بدل النشاط» · «١ أ» · «٣ ب») — **«بلا مراجعة» مكان «النشاط»**: ما قيّمتُه ولم أكتب فيه رأياً،
               وعددُه بجانبه كعدد التبويبات، ويغيب الرقمُ حين لا يبقى شيء. «النشاط» باقٍ في القائمة الجانبية والرئيسية */
            { path: "/ratings?filter=none", icon: "edit", label: t.ratingsNoReview },
          ] as const
        ).map((b, i) => (
          <Pressable
            key={b.path}
            onPress={() => onLeave(b.path)}
            accessibilityRole="link"
            accessibilityLabel={b.path === "/rate-queue" && queued > 0 ? `${t.rateQueueTitle} ${queued}` : b.path === "/rate-queue" ? t.rateQueueTitle : unreviewed > 0 ? `${b.label} ${unreviewed}` : b.label}
            /* خانةُ «بانتظار تقييمك» أعرضُ (اسمُها أطول ومعه حبّة): بالتساوي كانت تُقصّ على جوالٍ بعرض ٣٦٠ (مراجعةُ الوكيل) */
            style={({ pressed }) => ({ flex: b.path === "/rate-queue" ? 1.35 : 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 9, paddingHorizontal: 6, borderStartWidth: i ? 1 : 0, borderStartColor: tokens.border, opacity: pressed ? 0.6 : 1 })}
          >
            {/* D-1076 — أضيقُ قليلاً (py 12 ⇐ 9) وأصغرُ كلمةً (14 ⇐ 13، الأيقونة 17 ⇐ 16): الخانةُ بابان لا عنوان */}
            <Icon name={b.icon} size={16} color={tokens.accent} />
            <Text size={13} weight="700" numberOfLines={1} style={{ flexShrink: 1 }}>{b.label}</Text>
            {/* عددُ «بانتظار تقييمك» في حبّةٍ ممتلئة (يطلب منك فعلاً الآن)، وعددُ «بلا مراجعة» رقمٌ بلونه فقط — كما في التصميم المعتمد.
                الحبّةُ ٢٢ لا ٢٦ كحبّة بطاقة الباب (`RateQueueEntry`): الصفُّ هنا ٣٦ نقطةً فقط */}
            {b.path === "/rate-queue" && queued > 0 ? (
              <View style={{ minWidth: 22, height: 22, paddingHorizontal: 6, borderRadius: radius.pill, backgroundColor: tokens.accent, alignItems: "center", justifyContent: "center" }}>
                <Text size={12} weight="800" color={tokens.onAccent} style={{ fontVariant: ["tabular-nums"] }}>{num(queued, locale)}</Text>
              </View>
            ) : null}
            {b.path === "/ratings?filter=none" && unreviewed > 0 ? (
              <Text size={13} weight="600" color={tokens.accent} style={{ fontVariant: ["tabular-nums"] }}>{num(unreviewed, locale)}</Text>
            ) : null}
          </Pressable>
        ))}
        {onFav ? (
          <Pressable
            onPress={onFav}
            accessibilityRole="togglebutton"
            accessibilityState={{ checked: fav }}
            accessibilityLabel={t.profileFavoritesRail}
            style={({ pressed }) => ({ width: 58, alignItems: "center", justifyContent: "center", borderStartWidth: 1, borderStartColor: tokens.border, opacity: pressed ? 0.6 : 1 })}
          >
            <Icon name={fav ? "heart-filled" : "heart"} size={19} color={tokens.error} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

/**
 * ====== صفوفُ اللوح — D-1025 (Phase 11-F · F1) ======
 *
 * **لماذا**: الرفُّ المفتوح والشبكةُ المسطّحة كانا `flexWrap` + `.map()` داخل `ScrollView`:
 * رفٌّ من ٤٠٠ عمل يركّب ٤٠٠ بطاقة دفعةً (كلٌّ بصورتين وسطرٍ يقيس نفسَه ويمشي) — فيتجمّد
 * الفتح. الآن اللوحُ **قائمةٌ افتراضيّةٌ واحدة** (`FlashList`) من صفوفٍ مسطّحة: ما على الشاشة
 * وجوارُه يُركَّب، والباقي لا.
 *
 * 🔑 **يتبدّل ما يحمل القائمة لا ما تعرضه** (التصميمُ مجمَّد): الفواصلُ نفسُها بالبكسل —
 * ٢٨ بين الرفوف، ٦ بين رأس الرفّ وجسمه (`mb 2` + فاصل ٤)، ١٢ بين صفوف الشبكة — لكنّها
 * صارت `mt` على الصفّ لأنّ القائمة الافتراضيّة لا تعرف `gap`. وحشوةُ الصفحة ١٦ انتقلت
 * من الحاوية إلى كلِّ صفّ، **إلّا الرفَّ الأفقيّ** الذي كان يُلغيها بـ`-mx-4` ليلامس الحافّة.
 * والرفُّ المطويُّ `FlatList` الأفقيُّ نفسُه بلا تغيير.
 */
type Row =
  | { t: "header"; key: string; mt: number; status: Shelf; count: number; open: boolean }
  | { t: "rail"; key: string; mt: number; items: CardItem[] }
  | { t: "solo"; key: string; mt: number; item: CardItem }
  | { t: "grid"; key: string; mt: number; items: CardItem[] };

const SHELF_GAP = 28;
/* نصفُ الصفّ ظاهراً يكفي ليمشي اسمُه — وأقلُّ منه تحت الرأس أو الشريط فلا يُقرأ أصلاً */
const VIEWABILITY = { itemVisiblePercentThreshold: 50, minimumViewTime: 120 } as const;
/* D-1247 — كائنٌ ثابتُ الهويّة: خاصيّةٌ جديدةٌ في كلِّ رسمةٍ تعيد تهيئةَ القائمة */
const LIST_OVERRIDES = { initialDrawBatchSize: 8 } as const;
const rowKey = (r: Row) => r.key;
const rowType = (r: Row) => r.t;

function gridRows(prefix: string, items: CardItem[], cols: number, firstMt: number): Row[] {
  const out: Row[] = [];
  for (let i = 0; i < items.length; i += cols)
    out.push({ t: "grid", key: `${prefix}:${items[i].key}`, mt: i === 0 ? firstMt : GAP, items: items.slice(i, i + cols) });
  return out;
}

function buildRows(grouped: boolean, list: { c: CardItem }[], groups: { status: Shelf; items: CardItem[] }[], open: Set<string>, cols: number): Row[] {
  if (!grouped) return gridRows("flat", list.map((x) => x.c), cols, 0);
  const out: Row[] = [];
  for (const g of groups) {
    const isOpen = open.has(g.status);
    out.push({ t: "header", key: `h:${g.status}`, mt: out.length === 0 ? 0 : SHELF_GAP, status: g.status, count: g.items.length, open: isOpen });
    if (isOpen) out.push(...gridRows(g.status, g.items, cols, 0));
    else if (g.items.length === 1) out.push({ t: "solo", key: `s:${g.status}`, mt: 0, item: g.items[0] });
    else out.push({ t: "rail", key: `r:${g.status}`, mt: 0, items: g.items });
  }
  return out;
}

type CardHandlers = { onOpen: (item: CardItem) => void; onHold: (item: CardItem, anchor: CardAnchor) => void };

/** صفُّ شبكة: `cols` بطاقات من جهة البداية — `row` يتبع اتّجاهَ القراءة فيمتلئ RTL من اليمين */
const GridRow = memo(function GridRow({ row, cellW, sight, onOpen, onHold }: { row: Extract<Row, { t: "grid" }>; cellW: number; sight: RowSight } & CardHandlers) {
  const seen = useRowSeen(sight, row.key);
  return (
    <View style={{ flexDirection: "row", gap: GAP, paddingHorizontal: PAGE_PAD, marginTop: row.mt }}>
      {/* ⚖️ مراجعةُ ما قبل الرفع (D-1025): **المفتاحُ موضعُ الخانة لا هويّةُ العمل.** القائمةُ تعيد
          استعمالَ الصفّ لبياناتٍ أخرى؛ بمفتاح العمل كان React ينزع بطاقاتِ الصفّ الأربع ويركّبها من
          جديد مع كلِّ صفٍّ يدخل الشاشة — وهو عينُ الكلفة التي جاءت الافتراضيّةُ لإزالتها. بالموضع
          تُحدَّث البطاقةُ في مكانها، والصورةُ تتبدّل بـ`recyclingKey`. */}
      {row.items.map((it, i) => (
        <PosterCard key={i} item={it} width={cellW} onPress={onOpen} onHold={onHold} marquee={seen} />
      ))}
    </View>
  );
});

const SoloRow = memo(function SoloRow({ row, sight, onOpen, onHold }: { row: Extract<Row, { t: "solo" }>; sight: RowSight } & CardHandlers) {
  const seen = useRowSeen(sight, row.key);
  return (
    <View style={{ paddingHorizontal: PAGE_PAD, marginTop: row.mt }}>
      <PosterCard item={row.item} width={RAIL_W} onPress={onOpen} onHold={onHold} marquee={seen} />
    </View>
  );
});

const railKey = (it: CardItem) => it.key;
const railLayout = (_: unknown, index: number) => ({ length: RAIL_W + GAP, offset: PAGE_PAD + (RAIL_W + GAP) * index, index });
const RailRow = memo(function RailRow({ row, sight, onOpen, onHold }: { row: Extract<Row, { t: "rail" }>; sight: RowSight } & CardHandlers) {
  const seen = useRowSeen(sight, row.key);
  const renderItem = useCallback(
    ({ item }: { item: CardItem }) => <PosterCard item={item} width={RAIL_W} onPress={onOpen} onHold={onHold} marquee={seen} />,
    [onOpen, onHold, seen],
  );
  /* 🆕 T484 — **الرفُّ يبدأ من أوّله كلّما عاد أو تبدّلت أعمالُه** (تسجيلُ أحمد ٢٠ نوفمبر: بعد إلغاء «مفضّلاتي» عاد
     «لم أبدأها» و«موقوفة» بعنوانَيهما ومكانُهما فارغ، وسحبُ الرفِّ أظهر البوسترات — حكمُه «أ»). الرفُّ الذي غاب أثناء
     المصفاة يُركَّب من جديد داخل خليّةٍ تتحرّك، فيبقى موضعُ التمرير الأصليّ في الاتّجاه العربيّ على طرف المحتوى البعيد
     (حشوةُ ما لم يُرسم بعد)، والقائمةُ لا تعيد حسابَ ما تعرضه حتّى يتحرّك الإصبع. **العلاجُ في السبب لا في الشكل**:
     بعد أن تُقاس المحتوياتُ يُرسى الرفُّ على بدايته المنطقيّة (`scrollToOffset(0)` يحوّلها للعربيّ بنفسه، ولا يُنادى
     قبل القياس لأنّه يرفضه في العربيّ) — **مرّةً لكلِّ مجموعة أعمال**: تحديثُ البيانات بالأعمال نفسها لا يسحب من مرّر الرفّ.
     ⚠️ **والقياسان معاً**: التحويلُ للعربيّ يطرح عرضَ الرفِّ الظاهر من طول محتواه — فلا يُرسى قبل أن يُعرف الاثنان
     (`onLayout` يُعطي العرضَ و`onContentSizeChange` الطول)، وإلّا ذهب الرفُّ إلى ما وراء طرفه. */
  const railRef = useRef<FlatList<CardItem>>(null);
  const sig = useMemo(() => row.items.map(railKey).join("|"), [row.items]);
  const sized = useRef(false);
  const laid = useRef(false);
  const anchored = useRef<string | null>(null);
  const anchor = useCallback(() => {
    if (!sized.current || !laid.current || anchored.current === sig) return;
    anchored.current = sig;
    railRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [sig]);
  /* الخليّةُ نفسُها قد تُعطى رفّاً آخر (`key` يعيد تركيبَ القائمة) — فما قيس للأوّل لا يُحسب للثاني */
  useEffect(() => {
    sized.current = false;
    laid.current = false;
    anchored.current = null;
  }, [row.key]);
  useEffect(anchor, [anchor]);
  const onContentSize = useCallback(() => {
    sized.current = true;
    anchor();
  }, [anchor]);
  const onRailLayout = useCallback(() => {
    laid.current = true;
    anchor();
  }, [anchor]);
  return (
    <FlatList
      ref={railRef}
      /* مراجعةُ ما قبل الرفع: صفٌّ أُعيد استعمالُه لرفٍّ آخر لا يرث موضعَ تمريره الأفقيّ */
      key={row.key}
      horizontal
      onContentSizeChange={onContentSize}
      onLayout={onRailLayout}
      data={row.items}
      keyExtractor={railKey}
      renderItem={renderItem}
      showsHorizontalScrollIndicator={false}
      /* كان `-mx-4 px-4`: الصفُّ يلامس حافّةَ الشاشة ويبدأ من الهامش — والآن لا حشوةَ حوله أصلاً */
      style={{ marginTop: row.mt }}
      /* 🆕 T831 — **الرفُّ القصيرُ يبدأ من حيث يبدأ الطويل** (تسجيلُ أحمد ٧ ديسمبر على الآيفون: «أشاهدها» بعملَين لاصقٌ
         باليسار و«لم أبدأها» بخمسة عشر من اليمين). محتوى القائمة الأفقيّة أقصرُ من الشاشة فتضيق حاويتُه عليه، والآيفونُ
         في الاتّجاه العربيّ يضعها عند الطرف الأيسر. `flexGrow: 1` يمدّ الحاويةَ إلى عرض الرفّ على الأقلّ، فيرتّب الاتّجاهُ
         نفسُه البطاقاتِ من البداية المنطقيّة — يميناً بالعربيّة ويساراً بالإنجليزيّة — **والرفُّ الأطولُ من الشاشة لا يتغيّر**:
         النموُّ لا يُضيّق محتوى أعرضَ من حاويته، ولا يمسّ حسابَ المواضع (`railLayout`) ولا الإرساءَ على البداية */
      contentContainerStyle={{ flexGrow: 1, paddingHorizontal: PAGE_PAD, gap: GAP, paddingBottom: 4 }}
      /* D-1028 (F4) — عرضُ البطاقة ثابت ⇒ الموضعُ يُحسب ولا يُقاس (الحشوةُ قبل أوّل بطاقة) */
      getItemLayout={railLayout}
      initialNumToRender={6}
      windowSize={5}
      /* 🆕 D-1334 — وتمريرُ الرفِّ الأفقيّ كذلك */
      {...scrollJank("library", "h")}
    />
  );
});

const HeaderRow = memo(function HeaderRow({ row, onToggle }: { row: Extract<Row, { t: "header" }>; onToggle: (status: Shelf, count: number, opening: boolean) => void }) {
  const { t, locale } = useApp();
  const toggle = () => onToggle(row.status, row.count, !row.open);
  return (
    <View style={{ paddingHorizontal: PAGE_PAD, marginTop: row.mt }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 2 }}>
        <Pressable onPress={toggle} hitSlop={6}>
          {/* D-1378/D-1379 — ٢٠ كعناوين أقسام الرئيسيّة (`SectionHeader`) */}
          <Text size={20} weight="700">{statusLabel(row.status, t, locale === "en")}</Text>
        </Pressable>
        <Pressable onPress={toggle} hitSlop={8}>
          <Text size={12} muted style={{ fontVariant: ["tabular-nums"] }}>
            {row.open ? t.closeLabel : String(row.count)}
          </Text>
        </Pressable>
      </View>
      <View style={{ height: 4 }} />
    </View>
  );
});

function toCard(x: LibraryItem): CardItem {
  const isTv = x.kind === "tv";
  const aired = x.aired;
  const watched = Math.min(x.watched, aired || Infinity);
  const done = x.status === "completed";
  const progress = isTv ? (aired > 0 ? Math.round((watched / aired) * 100) : 0) : done ? 100 : 0;
  const dropped = x.status === "dropped";
  const hasLeft = isTv && !dropped && watched > 0 && aired > watched;
  return {
    key: `${isTv ? "tv" : "mv"}-${x.id}`,
    kind: x.kind,
    id: x.id,
    title: x.display_title ?? x.title,
    posterPath: x.display_poster_path === undefined ? x.poster_path : x.display_poster_path,
    progress,
    /* 🆕 T492 — حيث كانت شارةُ «كم باقي» يقف قرصُ الحلقة التالية («S2 E6»). `null` = لم تُعرف (تفاصيلٌ تأخّرت) ⇐ لا قرص؛
       وخادمٌ أقدم لا يرسل الحقل (`undefined`) ⇐ يبقى العددُ القديم حتى يصل الويب */
    next: hasLeft && x.next_ep ? `S${x.next_ep.s} E${x.next_ep.e}` : undefined,
    count: hasLeft && x.next_ep === undefined ? aired - watched : undefined,
    completed: done,
    dropped,
    /* D-1280 — حالُ القائمة: «لم يبدأ» من الوصفة الواحدة، و«موقوفٌ مؤقّتاً» لِما يُتابَع وحدَه */
    unstarted: x.status === "unstarted",
    paused: x.paused === true && x.status === "watching",
    /* 🆕 T474 — تاريخُ عرض الفيلم المخبَّأ (`next_air_date` صفِّ المتابعة) — قائمةُ الضغط المطوَّل تُخفي «شاهدته» قبله */
    release: isTv ? undefined : x.next_air_date,
  };
}

function statusLabel(s: Shelf, t: ReturnType<typeof useApp>["t"], en = false): string {
  /* 🆕 T952 — «مؤجَّلة» بلا مفتاحٍ في `i18n.ts` بعد (الملفُّ محجوزٌ كثيراً): الكلمتان هنا */
  if (s === "paused") return en ? "On hold" : "مؤجَّلة";
  return s === "watching"
    ? t.libStatusWatching
    : s === "completed"
      ? t.libStatusCompleted
      : s === "unstarted"
        ? t.libStatusUnstarted
        : t.libStatusDropped;
}

/** الهيكلُ أثناء التحميل — `aspect-[2/3] rounded-poster bg-surface border animate-pulse` (G6).
    D-1092 (تسجيلُ أحمد على 1.11.9: المكتبةُ «سوداء» ثلاثَ ثوانٍ): `surface` بشفافيّة ٠٫٧ على الأسود
    لا يُرى — بقي منه خطُّ الإطار العلويّ وحده. الآن رأسُ رفٍّ وخلايا `surface2` كهيكل «اكتشف» حرفاً
    (`DiscoverScreen` صفٌّ بلا بيانات) — هيكلٌ واحد للعائلتين. */
function Skeleton({ cols, cellW }: { cols: number; cellW: number }) {
  const { tokens } = useApp();
  return (
    <View style={{ paddingHorizontal: PAGE_PAD, paddingTop: 12 }}>
      <View style={{ height: 22, marginBottom: 10, width: 160, borderRadius: 6, backgroundColor: tokens.surface2 }} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: GAP }}>
        {Array.from({ length: cols * 2 }, (_, i) => (
          <View key={i} style={{ width: cellW, aspectRatio: 2 / 3, borderRadius: radius.poster, backgroundColor: tokens.surface2 }} />
        ))}
      </View>
    </View>
  );
}

/** الحالةُ الفارغة — `py-16` نصٌّ خافتٌ وزرٌّ `sm` (G7) */
function Empty({ text, cta, onCta }: { text: string; cta: string; onCta: () => void }) {
  return (
    <View style={{ alignItems: "center", paddingVertical: 64, paddingHorizontal: PAGE_PAD, gap: space.lg }}>
      <Text muted style={{ textAlign: "center" }}>{text}</Text>
      <Button label={cta} onPress={onCta} />
    </View>
  );
}

