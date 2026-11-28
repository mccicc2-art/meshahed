import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore, useReducer } from "react";
import { BackHandler, Keyboard, Platform, Pressable, ScrollView, TextInput, View, type TextInputInstance } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useBootRoot } from "../bootRoot";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ApiError, api, queryClient } from "../api";
import { useApp } from "../state";
import { shell } from "../shell";
import { Button, Text, Toast, toastReducer } from "../ui";
import { Icon } from "../icons";
import { radius } from "../theme";
import { Segmented } from "../library/ToolsSheet";
import { OneTimeHint } from "../library/OneTimeHint";
import { libraryQuery } from "../library/LibraryScreen";
import { navHeight } from "../BottomNav";
import { DockLink } from "../navDock";
import { haptic } from "../haptics";
import { nativeListId } from "../list/route";
import { profileHref } from "@/core/people";
import { ArtistRow, Divided, ListRow, MemberRow, RowsSkeleton, TalkRow, TitleRow } from "./SearchRows";
import { recentRooms, type RecentRoom } from "../thread/recentRooms";
import { posterFor } from "../poster";
import { HeaderEdges } from "../HeaderEnd";
import { MIN_QUERY, refreshTrending, trendingShown, useDebounced, useScopedTrending, useSearch, useTrending } from "./useSearch";
import { afterPaint, coldStartVoid, mark, span, tabLanded } from "../perfMarks";
import type { SearchScope, SearchStoryBody, SearchStoryItem, SearchStoryPayload, SearchStoryTrialsPayload } from "../contracts";
import { STORY_DAILY_FREE, storyResetHours } from "@/core/storyQuota";
import { openProfile, profileHandleOf } from "../member/open";
import { useTourAnchor } from "../tour/anchors";
import { tourStore } from "../tour/store";
import { SYSTEM_FONT_CAP } from "../fontScale";
import { sectionOrder, type SearchSection } from "@/core/searchOrder";

/**
 * ====== شاشةُ البحث أصليّةً — Phase 11-G · G1–G3 (٢٢ سبتمبر ٢٠٢٦) ======
 *
 * **قرارُ أحمد: «نأجّل F6 .. نبي نحوّل البحث أصليّ».** كان تبويبُ البحث — واحداً من خمسة في الشريط —
 * الوحيدَ الذي يحمّل مستنداً ويبيّاً عند كلِّ ضغطة؛ الآن شاشةٌ أصليّةٌ تُدفع فوق `/web` كالمكتبة و«اكتشف».
 *
 * 🔑 **الوصفةُ وصفةُ `src/components/SearchScreen.tsx` حرفاً** (القاعدة ٣): حقلٌ واحدٌ بتركيزٍ فوريّ ومسحٍ
 * لا يُرسم على فراغ (D-222)، **خمسُ رقاقاتٍ** من العائلة الواحدة (D-948)، بابُ «ابحث بالوصف» فوق النتائج
 * دائماً (من لا يعرف الاسمَ لا يجده أسفلَ قائمةِ من يعرفونه — ومنذ D-1252 زرٌّ بجانب الحقل)، ثمّ الأقسامُ الأربعة — **قسمٌ فارغٌ لا يُرسم**
 * و«عرض الكل» لا يُرسم إلّا وخلفه مزيد. الحالاتُ الثلاث: ابدأ · هيكل · لا نتائج.
 *
 * 🔑 **الأبواب**: عملٌ ⇒ `TitleScreen` · فنّانٌ ⇒ `PersonScreen` · قائمةٌ ⇒ `ListScreen` — أصليّةٌ كلُّها
 * بـ`from: "search"` فيعود الرجوعُ إلى هنا. **والعضوُ وحدَه ويبيّ** (صفحةُ `/u/` لم تُنقل — بابٌ معلَن).
 *
 * 🔑 **لا ميزةَ ليست في الويب**: لا بحثاتٌ أخيرة — التكافؤُ أوّلاً، والإضافةُ قرارٌ لاحق.
 *
 * 🆕 ⚖️ **«رائج اليوم» قبل الكتابة — نقضٌ بكلمة أحمد لـ«لا رائج» أعلاه (٣ أكتوبر ٢٠٢٦)**: عشرةُ أعمالٍ
 * (أفلامٌ ومسلسلاتٌ وأنمي) تملأ الفراغَ الذي كان نصَّ «ابدأ»، بصفّ النتيجة نفسِه مرقَّماً، وفي الويب مثلُها.
 * 🆕 ⚖️ **ولا لوحةَ مفاتيحٍ عند الدخول** («أوّل ما أدخل يطلع الكيبورد .. ما أبغاه يطلع»): كانت تغطّي
 * القائمةَ فلا يُرى منها إلّا صفّان. الحقلُ يُركَّز بلمسه، **أو بضغطةٍ ثانيةٍ على «بحث» في الشريط السفليّ**
 * (اختيارُ أحمد بدل فقاعةٍ عائمة: لا عنصرَ جديداً ولا شيءَ يغطّي القائمة).
 */
const PAGE_PAD = 16;
const HEADER_H = 64;
/* 🆕 T621 (س٧٤ «أ») — «نقاشات» سادسةً: بحثُ النقاش خرج من قائمة «نقاش ⌄» في المجتمع إلى هنا */
const SCOPES: SearchScope[] = ["all", "titles", "artists", "members", "lists", "talk"];
const DESC_MIN = 8;
const DESC_MAX = 600;
const STORY_TRIALS_KEY = ["search:story-trials"] as const;

/**
 * 🆕 المهمّة ٣٧٩ — **زمنُ البحث بالوصف ومراحلُه** (بلاغُ mesho ١٢ نوفمبر: «بحث ال AI بطيء جداً» — ولا رقمَ عندنا يقول أين).
 * `rtt` الرحلةُ كلُّها على الجوال، و`Server-Timing` من المسار يقسم حصّةَ الخادم: الهويّة · الذوق · Gemini · TMDB · البديل ·
 * الأسماء، ومعها أيُّ نموذجٍ أجاب وبكم نداء. فالشبكةُ = `rtt − srv`. ترويسةٌ غائبة (خادمٌ أقدم) ⇒ `rtt` وحده.
 */
const STORY_SPAN: Record<string, string> = { total: "srv", gate: "sgt", taste: "stz", ai: "sai", grd: "sgr", fb: "sfb", fin: "sfn", mdl: "mdl", try: "try" };
function markStory(t0: number, result: string, serverTiming: string | null, count?: number) {
  const rtt = performance.now() - t0;
  const extra: Record<string, number | string> = { result, rtt: Math.round(rtt) };
  if (count !== undefined) extra.count = count;
  for (const part of (serverTiming ?? "").split(",")) {
    const m = /^\s*([a-z]+)\s*;\s*dur=([0-9.]+)/.exec(part);
    const k = m ? STORY_SPAN[m[1]] : undefined;
    if (m && k) extra[k] = Math.round(Number(m[2]));
  }
  mark("story.search", rtt, extra);
}

export function SearchScreen() {
  const { t, tokens } = useApp();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const navH = navHeight(insets.bottom);
  const inputRef = useRef<TextInputInstance>(null);

  /* K1 — `search.open`: البحثُ يُفتح على حقلٍ لا بيانات، فالمقياسُ من التركيب إلى أوّل رسم */
  useEffect(() => {
    coldStartVoid();
    afterPaint(span("search.open"));
  }, []);
  /* K3 — «وصلتُ» عند كلِّ ظهورٍ للتبويب الثابت */
  useFocusEffect(useCallback(() => tabLanded("search"), []));

  const [q, setQ] = useState("");
  const [scope, setScope] = useState<SearchScope>("all");
  const term = useDebounced(q);
  const search = useSearch(term, scope);
  const trend = useTrending();
  /* 🆕 D-1442 — تحت «فنانون/أعضاء/قوائم» قبل الكتابة: ما يناسب الرقاقة (`short` يُحسب أدناه من النصّ نفسِه) */
  const scoped = useScopedTrending(scope, term.trim().length < MIN_QUERY);
  /* 🆕 D-1263 — **المعروضُ لا يتبدّل والتبويبُ ظاهر**: `shown` يأخذ القائمةَ حين لا شيءَ معروضاً، أو حين تصل
     والتبويبُ غيرُ ظاهر (الشاشةُ ثابتةٌ مركّبة فالتحديثُ لا يُرى). ما وصل وهو ظاهرٌ ينتظر المغادرة. والمغادرةُ
     تطلب التجديدَ إن مضت عشرُ دقائق — فالعودةُ تجد الجديدَ مرسوماً لا يتبدّل أمام العين. */
  const [shown, setShown] = useState(trend.data);
  const focused = useRef(false);
  const latest = useRef(trend.data);
  latest.current = trend.data;
  useEffect(() => {
    if (trend.data && (!focused.current || !shown?.length)) setShown(trend.data);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trend.data]);
  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      trendingShown(true);
      return () => {
        focused.current = false;
        trendingShown(false);
        if (latest.current) setShown(latest.current);
        refreshTrending();
      };
    }, []),
  );

  /* ================= وضعُ الوصف (G3) ================= */
  const [desc, setDesc] = useState(false);
  const [descText, setDescText] = useState("");
  /* D-1326 — النغمةُ تُعلَن حيث يُعرف المعنى: نجاحٌ أخضر · معلومةٌ محايدة · والغائبُ خطأٌ كما كان */
  const [toast, setToast] = useReducer(toastReducer, null);
  /* 🆕 هجرة ٢٤٣ · T540 — **الباقي اليوم للمجانيّ** (خمسٌ يوميّاً منذ T540، تُحسب حين يجد البحثُ نتائج). يُقرأ عند فتح وضع الوصف
     وعند كلِّ عودةٍ إلى الشاشة وهو مفتوح (`useFocusEffect` تحت — صفحةُ الاشتراك تُدفع فوقها فلا تُعاد تركيبها)،
     ويُحدَّث من جواب كلِّ بحثٍ بلا نداءٍ ثانٍ. `null` = بلا حدّ (Plus) */
  const trials = useQuery({
    queryKey: STORY_TRIALS_KEY,
    queryFn: async () => (await api<SearchStoryTrialsPayload>("/api/v1/search/story")).data.left,
    enabled: desc,
    staleTime: 0,
    retry: 0,
  });
  const story = useMutation({
    /* المهمّة ٣٧٩ — `api` لا `write`: الثانيةُ لا تمرّر `onTiming`، والمسارُ لا يُبطل شيئاً (`ok` بلا وسوم) فلا فرقَ في السلوك */
    mutationFn: async (description: string) => {
      const t0 = performance.now();
      let timing: string | null = null;
      try {
        const r = await api<SearchStoryPayload>("/api/v1/search/story", {
          method: "POST",
          body: { description } satisfies SearchStoryBody,
          onTiming: (st) => {
            timing = st;
          },
        });
        markStory(t0, r.data.reason ?? "ok", timing, r.data.items.length);
        return r.data;
      } catch (e) {
        markStory(t0, "err", null);
        throw e;
      }
    },
    onSuccess: (res) => {
      if (res.left !== undefined) queryClient.setQueryData(STORY_TRIALS_KEY, res.left);
    },
    onError: (e: unknown) => {
      const key = e instanceof ApiError ? e.error.message_key : "apiInternal";
      const msg = (t as unknown as Record<string, unknown>)[key];
      setToast(typeof msg === "string" ? msg : t.apiInternal);
    },
  });
  useEffect(() => {
    if (!toast) return;
    const h = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(h);
  }, [toast]);

  /* 🆕 ضغطةٌ ثانيةٌ على «بحث» ⇒ اكتب. **إن كانت اللوحةُ ظاهرةً فلا شيء**؛ وإلّا `blur` ثمّ `focus`:
     أندرويد يُبقي التركيزَ على الحقل بعد إغلاق اللوحة بزرّ الرجوع، و`focus()` على حقلٍ مركَّزٍ لا يفتحها. */
  const focusField = useCallback(() => {
    if (Keyboard.isVisible()) return;
    const el = inputRef.current;
    if (!el) return;
    el.blur();
    requestAnimationFrame(() => el.focus());
  }, []);

  /* 🆕 شريطُ البحث في الودجت (`focus`): الصفحةُ تُفتح واللوحةُ ظاهرةٌ للكتابة مباشرة — قرارُ أحمد «١ ب» (١٤ أكتوبر).
     كلُّ لمسةٍ رمزٌ جديد فتعمل ولو كان التبويبُ مفتوحاً؛ والمهلةُ حتّى تستقرّ الشاشة (التركيزُ قبلها لا يفتح اللوحة) */
  const { focus, q: fromSpotlight, scope: scopeParam } = useLocalSearchParams<{ focus?: string; q?: string; scope?: string }>();
  useEffect(() => {
    if (!focus || desc) return;
    /* 🆕 ١٩ نوفمبر — «ابحث عن عضو» من تبويب الأعضاء في المجتمع (أحمد «ب»): البحثُ يُفتح على رقاقة «أعضاء» واللوحةُ ظاهرة */
    if (scopeParam === "members" || scopeParam === "artists" || scopeParam === "titles" || scopeParam === "lists" || scopeParam === "talk") setScope(scopeParam);
    /* 🆕 D-1500 — من Spotlight («ابحث في Loopz»): النصُّ مكتوبٌ والنتائجُ ظاهرة — لا لوحةَ تغطّيها */
    if (fromSpotlight) {
      setQ(fromSpotlight);
      return;
    }
    const h = setTimeout(focusField, 350);
    return () => clearTimeout(h);
  }, [focus, fromSpotlight, scopeParam, desc, focusField]);

  /*
   * 🆕 ١٩ نوفمبر — **النتائجُ تُسحب فوق لوحة المفاتيح** (لقطةُ أحمد: «الكيبورد اذا كان ظاهر يغطي العضو تحت»، واختار «أ»): أندرويد
   * يرسم اللوحةَ فوق التطبيق ولا يقصّر الشاشة، فآخرُ النتائج تحتها، والقائمةُ القصيرةُ لا تُسحب أصلاً. ما دامت ظاهرةً يطول ذيلُ القائمة
   * بطولها فيصعد آخرُ قسمٍ فوقها — واللوحةُ تبقى مع السحب (لا `on-drag`) ليكمل الكتابةَ بعد أن ينظر.
   */
  const [kbH, setKbH] = useState(0);
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow", (e) => setKbH(e.endCoordinates.height));
    const hide = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide", () => setKbH(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const back = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace("/web");
  }, [router]);
  const { switchTo, bootBack } = useBootRoot();
  /* K3 — الرجوعُ للتبويب الظاهر وحدَه (الجذورُ مركَّبةٌ معاً) */
  useFocusEffect(
    useCallback(() => {
    if (Platform.OS !== "android") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      /* رجوعُ النظام في وضع الوصف يعود إلى البحث بالاسم — كزرّ «رجوع» أعلى النموذج في الويب */
      if (desc) {
        setDesc(false);
        return true;
      }
      /* D-1078 — جذرٌ وُلد من الإقلاع: إلى الرئيسيّة الأصليّة، لا يكشف رئيسيّةَ الويب تحته */
      if (bootBack("/search")) return true;
      back();
      return true;
    });
    return () => sub.remove();
    }, [back, desc, bootBack]),
  );

  /* الخروجُ إلى صفحةٍ ويبيّة — الشاشةُ تبقى حتى تصل (D-951) وتعود إليها (D-949/D-998) */
  const [leaving, setLeaving] = useState(false);
  const leaveTo = useCallback(
    (path: string) => {
      /* 🆕 11-N · N1 — ملفُّ الشخص أصليٌّ: رابطُه لا يفتح الويب (`member/open.ts`) */
      { const who = profileHandleOf(path); if (who) return openProfile(router, who, "search"); }
      if (leaving) return;
      const listId = nativeListId(path);
      if (listId) {
        router.push({ pathname: "/list/[id]", params: { id: listId, from: "search" } });
        return;
      }
      setLeaving(true);
      void shell.open(path, { returnTo: "search" }).then((layered) => {
        setLeaving(false);
        /* 🆕 K3b — ظهرت طبقةً ⇒ هذه الشاشةُ تبقى تحتها كما هي (لا نزعَ ولا بناء) */
        if (!layered) back();
      });
    },
    [leaving, back, router],
  );
  const openTitle = useCallback((kind: "tv" | "movie", id: number) => router.push({ pathname: "/title/[kind]/[id]", params: { kind, id: String(id), from: "search" } }), [router]);
  const openPerson = useCallback((id: number) => router.push({ pathname: "/person/[id]", params: { id: String(id), from: "search" } }), [router]);
  /* 🆕 T621 — الغرفةُ أصليّة (11-M)، والرجوعُ يعود إلى البحث */
  const openRoom = useCallback((kind: "tv" | "movie", id: number) => router.push({ pathname: "/talk/[kind]/[id]", params: { kind, id: String(id), from: "search" } }), [router]);
  /* «زرتها مؤخراً» من الجهاز وحده (`recentRooms`، ما كان في بحث «نقاش ⌄»): تُقرأ كلَّما اختيرت الرقاقة — الغرفةُ تُدفع فوق البحث فالعودةُ تجد الجديد */
  const [recent, setRecent] = useState<RecentRoom[]>([]);
  useFocusEffect(
    useCallback(() => {
      if (scope === "talk") void recentRooms().then(setRecent);
    }, [scope]),
  );

  const data = search.data;
  const short = term.trim().length < MIN_QUERY;
  /* 🆕 T621 — خادمٌ أقدم لا يعرف «نقاشات» (يقرؤها «الكل» ولا يرسل `talk`): أعمالُه تُرسم صفوفَ نقاشٍ تفتح الغرف، لا «لا نتائج» */
  const talkRows = data?.talk ?? (scope === "talk" ? data?.titles.map((r) => ({ id: r.id, mediaType: r.mediaType, title: r.title, poster: r.poster, posts: 0, postsWeek: 0 })) : undefined);
  const nothing = !!data && (scope === "talk" ? !talkRows?.length : !data.titles.length && !data.artists.length && !data.members.length && !data.lists.length && !data.talk?.length);
  const seeAll = (s: Exclude<SearchScope, "all">) =>
    scope === "all" && data?.more[s]
      ? () => {
          haptic.pick();
          setScope(s);
        }
      : null;

  const runDesc = () => {
    const text = descText.trim();
    if (text.length < DESC_MIN) return;
    haptic.pick();
    story.mutate(text);
  };
  const descItems: SearchStoryItem[] | null = story.data ? story.data.items : null;
  const left = trials.data;
  /* من اشترك ورجع من صفحة الاشتراك يُفتح له فوراً — لا انتظارَ لإعادة فتح وضع الوصف (المراجعة المستقلّة) */
  const refetchTrials = trials.refetch;
  useFocusEffect(
    useCallback(() => {
      if (desc) void refetchTrials();
    }, [desc, refetchTrials]),
  );
  const openPlus = () => {
    Keyboard.dismiss();
    router.push("/settings/plus");
  };
  /* نفدت التجارب: من الرصيد، أو من جوابٍ قال «plus» (خادمٌ لا يرسل `left` بعد) — ما لم يقل الرصيدُ «بلا حدّ».
     ⚠️ **ونتائجُ التجربة الأخيرة تبقى**: الثالثةُ تُرجع نتائجَ ورصيدَ صفر معاً، والبطاقةُ تنتظر البحثَ التالي */
  const showing = !!descItems?.length && !story.isPending;
  const locked = (left === 0 || (story.data?.reason === "plus" && left !== null)) && !showing;

  /* 🆕 D-1309 (طلبُ خالد بلقطة، ٦ أكتوبر) — «لا نتائج» تدلّ على البحث بالوصف (الشرحُ في `SearchScreen` الويب، والسلوكُ
     واحد): النجمةُ تُحاط وتحتها تلميحٌ خمسَ ثوانٍ، وتحت الفراغ سطرٌ ينتهي برابط؛ والثلاثةُ تفتح وضعَ الوصف حاملةً ما كُتب
     ولا تشغّل البحث. وتلميحُ المرّة الواحدة (D-1259) يتنحّى ما دام هذا ظاهراً — تلميحان للنجمة نفسِها ضجيج. */
  const empty = !short && nothing && !search.isError;
  const [tipFor, setTipFor] = useState<string | null>(null);
  const tip = empty && tipFor !== term;
  useEffect(() => {
    if (!tip) return;
    const id = setTimeout(() => setTipFor(term), 5000);
    return () => clearTimeout(id);
  }, [tip, term]);
  const openDesc = () => {
    haptic.pick();
    if (empty && !descText.trim()) setDescText(term.trim());
    setDesc(true);
  };
  /* 🆕 D-1259 — **تلميحُ النجمة لمرّةٍ واحدة**. المقروءُ في الحساب يصل مع `me:library` (D-954) — يُقرأ من
     الكاش **بلا نداء** (`enabled: false`): الرئيسيّةُ تسخّنه، وإن غاب فلا تلميح (أهونُ من تلميحٍ يعود). */
  const lib = useQuery({ ...libraryQuery, enabled: false });
  /* D-1318 — خطوةُ البحث في الجولة تحيط النجمةَ بحلقة */
  const starAnchor = useTourAnchor("search-describe");
  /* والبطاقةُ تشرح النجمةَ نفسَها في خطوتها — فالتلميحُ يُخفى (لا يُنزع) ما دامت الجولةُ على الشاشة */
  const tourBusy = useSyncExternalStore(tourStore.subscribe, tourStore.busy);
  const hintDue = !!lib.data && !(lib.data.hints ?? []).includes("search-desc");

  return (
    <View style={{ flex: 1, backgroundColor: tokens.bg, paddingTop: insets.top }}>
      {/* `SettingsHeader title={t.navSearch} fallbackHref="/"` — الترويسةُ نفسُها التي ترسمها صفحاتُ الإعدادات */}
      <View style={{ height: HEADER_H, borderBottomWidth: 1, borderBottomColor: tokens.border, alignItems: "center", justifyContent: "center", paddingHorizontal: 56 }}>
        <Text size={15} weight="700" numberOfLines={1}>{t.navSearch}</Text>
        {/* 🆕 D-1569 — صورةُ الحساب في البداية كالرئيسيّة، وشعارُ Loopz في الطرف، والجرسُ في الرئيسيّة وحدَها (أحمد ٢٩ أكتوبر).
            البحثُ تبويبٌ كالأربعة لا صفحةٌ فرعيّة (D-1424): بلا سهم رجوع، ورجوعُ النظام باقٍ (`BackHandler` أعلاه). */}
        <HeaderEdges from="search" />
      </View>

      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode={desc ? "on-drag" : "none"} contentContainerStyle={{ padding: PAGE_PAD, paddingBottom: Math.max(navH, kbH) + 24, gap: 16 }} showsVerticalScrollIndicator={false}>
        {desc ? (
          <>
            {/* 🆕 D-1556 — خالد ٢٧ أكتوبر: «اذا ضغطت عالرجوع ما يختفي الكيبورد» — الإيماءةُ تُخفيه (النظامُ يغلقه أوّلاً) والزرُّ لا؛
                حقلُ الوصف يزول من الشجرة والتركيزُ يبقى معلّقاً، فيُغلَق صراحةً قبل العودة */}
            <Pressable onPress={() => { Keyboard.dismiss(); setDesc(false); }} hitSlop={8} accessibilityRole="button" style={{ flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start" }}>
              <View style={{ transform: [{ rotate: "90deg" }] }}>
                <Icon name="chevron-down" size={14} color={tokens.muted} />
              </View>
              <Text size={12} weight="600" muted>{t.aiSearchBack}</Text>
            </Pressable>
            {/* textarea ٣ أسطر: `rounded-xl bg-surface-2 border px-4 py-3 text-base` — ١٦ بكسلاً لا أصغر */}
            {locked ? (
              /* 🆕 هجرة ٢٤٣ · T540 — **البطاقةُ مكانَ الحقل لا تحته**: حقلٌ يُكتب فيه وصفٌ لن يُبحث وعدٌ كاذب. الصورةُ التي اعتمدها
                 أحمد (٢٤ نوفمبر): ساعةٌ في دائرة · «استخدمت بحثك اليوم كاملاً» · الشرطاتُ الخمسُ منطفئة · متى يتجدّد · ومع PLUS بلا حدّ ·
                 زرّان. شكلُ بوّابة Plus نفسُها (نجمةٌ صارت ساعةً لأنّ المعنى «انتظر أو اشترك» لا «اشترك» وحدها) */
              <View style={{ alignItems: "center", gap: 10, paddingVertical: 28, paddingHorizontal: 8 }}>
                <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: tokens.accent + "1F", alignItems: "center", justifyContent: "center" }}>
                  <Icon name="clock" size={22} color={tokens.accent} />
                </View>
                <Text size={16} weight="700" style={{ textAlign: "center" }}>{t.aiSearchLimitTitle}</Text>
                <QuotaDots left={0} label={t.aiSearchOf(STORY_DAILY_FREE, STORY_DAILY_FREE)} />
                <Text size={13} muted style={{ textAlign: "center", lineHeight: 21 }}>
                  {t.aiSearchLimitBody(STORY_DAILY_FREE, storyResetHours(Date.now()))}
                  {"\n"}
                  {t.aiSearchLimitPlusA} <Text size={12} weight="700" color={tokens.accent} style={{ writingDirection: "ltr" }}>PLUS</Text> {t.aiSearchLimitPlusB}
                </Text>
                <Button size="sm" label={t.plusLearnMore} onPress={openPlus} />
                <Button size="sm" variant="ghost" label={t.aiSearchBack} onPress={() => { Keyboard.dismiss(); setDesc(false); }} />
              </View>
            ) : (
            <>
            <TextInput maxFontSizeMultiplier={SYSTEM_FONT_CAP}
              value={descText}
              onChangeText={(v) => setDescText(v.slice(0, DESC_MAX))}
              placeholder={t.aiSearchPlaceholder}
              placeholderTextColor={tokens.muted}
              multiline
              autoFocus
              textAlignVertical="top"
              style={{ minHeight: 96, backgroundColor: tokens.surface2, borderWidth: 1, borderColor: tokens.border, borderRadius: radius.md, paddingHorizontal: 16, paddingVertical: 12, fontSize: 16, color: tokens.fg, textAlign: "left" }}
            />
            {/* 🆕 T540 — **الحدُّ ظاهرٌ من أوّل مرّة** (أحمد: «لازم يظهر له ان عنده حد»): سطرٌ وشرطاتٌ خمسٌ تنطفئ مع كلِّ بحثٍ وجد
                نتائج — للمجانيّ وحدَه (`left` رقم)، والمشتركُ لا يرى شيئاً */}
            {typeof left === "number" ? (
              <QuotaDots
                left={left}
                label={left >= STORY_DAILY_FREE ? t.aiSearchDailyAll(STORY_DAILY_FREE) : left > 0 ? t.aiSearchDailyLeft(left, STORY_DAILY_FREE) : t.aiSearchDailyUsed(STORY_DAILY_FREE)}
                spread
              />
            ) : null}
            {/* نفدت والنتائجُ الأخيرةُ ظاهرة: زرُّ الاشتراك مكانَ «ابحث» — وإلّا بقي «اشترك» سطراً بلا باب حتى تُعاد الشاشة (المراجعة المستقلّة) */}
            {left === 0 ? (
              <Button size="sm" label={t.plusLearnMore} onPress={openPlus} />
            ) : (
              <Button label={story.isPending ? t.peopleSearching : t.aiSearchRun} busy={story.isPending} disabled={descText.trim().length < DESC_MIN} onPress={runDesc} />
            )}
            {story.isPending ? (
              <Text size={14} muted style={{ textAlign: "center", paddingVertical: 32 }}>{t.peopleSearching}</Text>
            ) : descItems === null ? (
              <Text size={12} muted style={{ textAlign: "center", paddingVertical: 32, lineHeight: 20 }}>
                {typeof left === "number" ? `${t.aiSearchHint}\n${t.aiSearchCountsOnResults}` : t.aiSearchHint}
              </Text>
            ) : descItems.length === 0 ? (
              <Text size={14} muted style={{ textAlign: "center", paddingVertical: 32 }}>{t.aiSearchEmpty}</Text>
            ) : (
              <>
                {/* 🆕 D-1259 — المسارُ البديل (بلا نموذج) يُسمّى: نتائجُه أضعف، وعرضُها بلا كلمةٍ يُحسب على الذكاء */}
                {story.data?.fallback ? <Text size={12} muted>{t.aiSearchFallback}</Text> : null}
                <Divided>
                  {descItems.map((r) => (
                    <TitleRow key={`${r.mediaType}-${r.id}`} r={r} note={r.reason} onPress={() => openTitle(r.mediaType, r.id)} />
                  ))}
                </Divided>
              </>
            )}
            </>
            )}
          </>
        ) : (
          <>
            {/* الحقل: `rounded-xl bg-surface-2 border ps-10 pe-11 py-3 text-base` — ولا حدَّ ذهبيّاً عند التركيز (D-539) */}
            {/* ⚖️ 🆕 D-1252 — **بابُ «بحث بالوصف» زرٌّ بجانب الحقل** لا بطاقةٌ بسطرين تحت الرقاقات (أحمد: «أحسّه ماخذ
                مساحة كبيرة»، اختار «ب» من صورتين): صفٌّ كاملٌ عاد لـ«رائج اليوم». ما زال باباً لا رقاقة (D-534).
                الزرُّ بارتفاع الحقل (`stretch`) فيكبران معاً مع حجم الخطّ. ⚠️ نجمةٌ بلا كلمة: اسمُها لقارئ الشاشة،
                وتلميحُ المرّة الواحدة (`OneTimeHint`) تحتها منذ D-1259. */}
            <View style={{ flexDirection: "row", alignItems: "stretch", gap: 8, zIndex: tip ? 5 : 0 }}>
            <View style={{ position: "relative", justifyContent: "center", flex: 1, minWidth: 0 }}>
              <View pointerEvents="none" style={{ position: "absolute", start: 14, zIndex: 1 }}>
                <Icon name="search" size={18} color={tokens.muted} />
              </View>
              <TextInput maxFontSizeMultiplier={SYSTEM_FONT_CAP}
                ref={inputRef}
                value={q}
                onChangeText={setQ}
                placeholder={scope === "all" ? t.searchPhAll : scope === "titles" ? t.searchPhTitles : scope === "artists" ? t.searchPhArtists : scope === "members" ? t.searchPhMembers : scope === "talk" ? t.searchPhTalk : t.searchPhLists}
                placeholderTextColor={tokens.muted}
                returnKeyType="search"
                autoCorrect={false}
                autoCapitalize="none"
                style={{ minHeight: 48, backgroundColor: tokens.surface2, borderWidth: 1, borderColor: tokens.border, borderRadius: radius.md, paddingStart: 40, paddingEnd: 44, paddingVertical: 12, fontSize: 16, color: tokens.fg, textAlign: "left" }}
              />
              {/* المسحُ لا يُرسم على حقلٍ فارغ (D-222) — وهدفُ اللمس ٤٤ وإن كان الرمزُ ١٨ (D-033/D-168) */}
              {q ? (
                <Pressable
                  onPress={() => {
                    setQ("");
                    inputRef.current?.focus();
                  }}
                  accessibilityLabel={t.searchClear}
                  style={{ position: "absolute", end: 0, top: 0, bottom: 0, width: 44, alignItems: "center", justifyContent: "center" }}
                >
                  <Icon name="close" size={18} color={tokens.muted} />
                </Pressable>
              ) : null}
            </View>
            <View>
              <Pressable
                ref={starAnchor}
                onPress={openDesc}
                accessibilityRole="button"
                accessibilityLabel={t.searchByDesc}
                style={({ pressed }) => ({ flex: 1, width: 48, minHeight: 48, alignItems: "center", justifyContent: "center", borderRadius: radius.md, borderWidth: empty ? 2 : 1, borderColor: pressed || empty ? tokens.accent : tokens.border, backgroundColor: tokens.surface2 })}
              >
                <Icon name="sparkles" size={18} color={tokens.accent} />
              </Pressable>
              {tip ? (
                <Pressable
                  onPress={openDesc}
                  accessibilityRole="button"
                  accessibilityLabel={t.searchTryDesc}
                  style={{ position: "absolute", end: 0, top: "100%", marginTop: 10, width: 220, alignItems: "flex-end" }}
                >
                  <View style={{ position: "absolute", top: -4, end: 19, width: 10, height: 10, backgroundColor: tokens.accent, transform: [{ rotate: "45deg" }] }} />
                  <View style={{ backgroundColor: tokens.accent, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 9 }}>
                    <Text size={12} weight="700" color={tokens.onAccent} numberOfLines={1}>{t.searchTryDesc}</Text>
                  </View>
                </Pressable>
              ) : null}
            </View>
            </View>

            {/* 🆕 D-1259 — يُعلن قراءتَه عند الإغلاق أو عند دخول وضع الوصف (هذا الفرعُ يُنزع حينها) */}
            {hintDue && !empty ? <OneTimeHint id="search-desc" text={t.hintSearchDesc} hidden={tourBusy} /> : null}

            {/* الرقاقاتُ الستّ (T621: «نقاشات» سادستها) — `chipRow`: تتمرّر أفقيّاً حتى حافّة الشاشة (`-mx-4 px-4`) */}
            {/* «ت٥أ» (أحمد ٢٦ نوفمبر): النطاقاتُ الخمسة عائلةُ المقسّم بخطٍّ أصفر تتمرّر حتى حافّة الشاشة — لا كبسولات */}
            <View style={{ marginHorizontal: -PAGE_PAD }}>
              <Segmented
                scroll
                inset={PAGE_PAD - 12}
                items={SCOPES.map((s) => ({ id: s, label: scopeLabel(s, t) }))}
                value={scope}
                onChange={(v) => {
                  const s = v as typeof scope;
                  if (s === scope) return;
                  haptic.pick();
                  setScope(s);
                }}
              />
            </View>

            {short && scope === "talk" ? (
              /* 🆕 T621 — قبل الكتابة: «زرتها مؤخراً» (الجهاز) ثمّ «الأنشط هذا الأسبوع» (الخادم) — ما كان تحت بحث «نقاش ⌄» حرفاً */
              recent.length || scoped.data?.talk?.length ? (
                <View style={{ gap: 12 }}>
                  <Section title={t.talkSearchRecent} show={recent.length > 0} seeAll={null} seeAllLabel={t.searchSeeAll}>
                    {recent.map((r) => (
                      <TalkRow key={`r-${r.kind}-${r.id}`} r={{ mediaType: r.kind, title: r.title, poster: posterFor(r.poster, 44), posts: 0, postsWeek: 0 }} sub={r.kind === "tv" ? t.typeSeries : t.typeMovie} onPress={() => openRoom(r.kind, r.id)} />
                    ))}
                  </Section>
                  <Section title={t.talkSearchActive} show={!!scoped.data?.talk?.length} seeAll={null} seeAllLabel={t.searchSeeAll}>
                    {(scoped.data?.talk ?? []).map((r) => (
                      <TalkRow key={`a-${r.mediaType}-${r.id}`} r={r} onPress={() => openRoom(r.mediaType, r.id)} />
                    ))}
                  </Section>
                </View>
              ) : scoped.isPending ? (
                <RowsSkeleton />
              ) : (
                <Text muted style={{ textAlign: "center", paddingVertical: 64 }}>{t.searchStart}</Text>
              )
            ) : short && (scope === "artists" || scope === "members" || scope === "lists") ? (
              /* 🆕 D-1442 — الرقاقةُ تقرّر ما تحتها قبل الكتابة */
              scoped.data && scope === "artists" && scoped.data.artists?.length ? (
                <Section title={t.searchTrendingArtists} show seeAll={null} seeAllLabel={t.searchSeeAll}>
                  {scoped.data.artists.map((a) => (
                    <ArtistRow key={a.id} a={a} onPress={() => openPerson(a.id)} />
                  ))}
                </Section>
              ) : scoped.data && scope === "members" && scoped.data.members?.length ? (
                <Section title={t.searchFeaturedMembers} show seeAll={null} seeAllLabel={t.searchSeeAll}>
                  {scoped.data.members.map((m) => {
                    const href = profileHref(m);
                    return <MemberRow key={m.id} m={m} onPress={href ? () => leaveTo(href) : null} />;
                  })}
                </Section>
              ) : scoped.data && scope === "lists" && scoped.data.lists?.length ? (
                <Section title={t.searchPopularLists} show seeAll={null} seeAllLabel={t.searchSeeAll}>
                  {scoped.data.lists.map((l) => (
                    <ListRow key={l.id} l={l} onPress={() => leaveTo(`/lists/${l.id}`)} />
                  ))}
                </Section>
              ) : scoped.isPending ? (
                <RowsSkeleton />
              ) : (
                <Text muted style={{ textAlign: "center", paddingVertical: 64 }}>{t.searchStart}</Text>
              )
            ) : short ? (
              /* 🆕 الفراغُ قبل الكتابة = «رائج اليوم». الهيكلُ بإيقاع الصفّ ريثما تصل، ونصُّ «ابدأ» إن لم تصل */
              shown?.length ? (
                <Section title={t.searchTrendingToday} show seeAll={null} seeAllLabel={t.searchSeeAll}>
                  {shown.map((r, i) => (
                    <TitleRow key={`${r.mediaType}-${r.id}`} r={r} rank={i + 1} kind={r.anime ? t.animeBadge : undefined} onPress={() => openTitle(r.mediaType, r.id)} />
                  ))}
                </Section>
              ) : trend.isPending ? (
                <RowsSkeleton />
              ) : (
                <Text muted style={{ textAlign: "center", paddingVertical: 64 }}>{t.searchStart}</Text>
              )
            ) : search.isError ? (
              <Text muted style={{ textAlign: "center", paddingVertical: 64 }}>{search.error instanceof ApiError && search.error.error.code === "rate_limited" ? t.apiRateLimited : t.apiUpstream}</Text>
            ) : !data ? (
              <RowsSkeleton />
            ) : nothing ? (
              <View style={{ alignItems: "center", paddingVertical: 64, gap: 10 }}>
                <Text muted>{t.searchNoResults}</Text>
                {/* البحثُ بالوصف يجد أعمالاً لا نقاشات — فلا يُعرض تحت «نقاشات» */}
                {scope === "talk" ? null : <Pressable onPress={openDesc} accessibilityRole="button" accessibilityLabel={t.searchByDesc} hitSlop={10}>
                  <Text size={13} muted style={{ textAlign: "center" }}>
                    {t.searchNoName} <Text size={13} weight="600" color={tokens.accent} style={{ textDecorationLine: "underline" }}>{t.searchByDesc}</Text>
                  </Text>
                </Pressable>}
              </View>
            ) : (
              /* 🆕 ١٩ نوفمبر — المسافةُ بين الأقسام ١٢ لا ٢٤ (أحمد: «قلل المساحة السوداء بين عنوان وفنان»)، والقسمُ الذي فيه اسمٌ
                 يساوي الكلمةَ كاملةً أوّلاً (`sectionOrder`، أحمد «ب») — بلا تطابقٍ تامٍّ يبقى الترتيبُ المعتاد */
              <View style={{ gap: 12, opacity: search.isPlaceholderData ? 0.6 : 1 }}>
                {/* 🆕 T621 — تحت «نقاشات» قسمُها وحده: خادمٌ أقدم يقرأ `talk` «الكلَّ» فيعيد أعمالاً وفنانين لا مكانَ لهم هنا */}
                {sectionOrder(data, term).filter((k) => scope !== "talk" || k === "talk").map((k: SearchSection) =>
                  k === "titles" ? (
                    <Section key={k} title={t.searchModeTitles} show={data.titles.length > 0} seeAll={seeAll("titles")} seeAllLabel={t.searchSeeAll}>
                      {data.titles.map((r) => (
                        <TitleRow key={`${r.mediaType}-${r.id}`} r={r} onPress={() => openTitle(r.mediaType, r.id)} />
                      ))}
                    </Section>
                  ) : k === "artists" ? (
                    <Section key={k} title={t.searchTabArtists} show={data.artists.length > 0} seeAll={seeAll("artists")} seeAllLabel={t.searchSeeAll}>
                      {data.artists.map((a) => (
                        <ArtistRow key={a.id} a={a} onPress={() => openPerson(a.id)} />
                      ))}
                    </Section>
                  ) : k === "members" ? (
                    <Section key={k} title={t.searchTabMembers} show={data.members.length > 0} seeAll={seeAll("members")} seeAllLabel={t.searchSeeAll}>
                      {data.members.map((m) => {
                        const href = profileHref(m);
                        return <MemberRow key={m.id} m={m} onPress={href ? () => leaveTo(href) : null} />;
                      })}
                    </Section>
                  ) : k === "lists" ? (
                    <Section key={k} title={t.searchTabLists} show={data.lists.length > 0} seeAll={seeAll("lists")} seeAllLabel={t.searchSeeAll}>
                      {data.lists.map((l) => (
                        <ListRow key={l.id} l={l} onPress={() => leaveTo(`/lists/${l.id}`)} />
                      ))}
                    </Section>
                  ) : (
                    /* 🆕 T621 — خادمٌ أقدم لا يرسل `talk` فلا يُرسم القسم */
                    <Section key={k} title={t.searchTabTalk} show={!!talkRows?.length} seeAll={seeAll("talk")} seeAllLabel={t.searchSeeAll}>
                      {(talkRows ?? []).map((r) => (
                        <TalkRow key={`${r.mediaType}-${r.id}`} r={r} sub={data.talk ? undefined : r.mediaType === "tv" ? t.typeSeries : t.typeMovie} onPress={() => openRoom(r.mediaType, r.id)} />
                      ))}
                    </Section>
                  ),
                )}
              </View>
            )}
          </>
        )}
      </ScrollView>

      {/* D-1012 — الشريطُ الخماسيُّ أصليٌّ؛ «بحث» الخانةُ المضيئة. المكتبةُ و«اكتشف» تبديلٌ لا تكديس (نهجُ المكتبة) */}
      <DockLink
        k="search"
        locked={leaving}
        onGo={(k) => {
          /* 🆕 ضغطةٌ ثانيةٌ على الخانة المضيئة تفتح اللوحة (في وضع الوصف لا شيء: حقلُه مركَّزٌ أصلاً) */
          if (k === "search") {
            if (!desc) focusField();
            return;
          }
          if (k === "library") {
            switchTo("/library");
            return;
          }
          if (k === "news") {
            switchTo("/discover");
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
      {toast ? <Toast text={toast.text} tone={toast.tone} bottom={navH + 16} /> : null}
    </View>
  );
}

function scopeLabel(s: SearchScope, t: ReturnType<typeof useApp>["t"]): string {
  return s === "all" ? t.searchTabAll : s === "titles" ? t.searchModeTitles : s === "artists" ? t.searchTabArtists : s === "members" ? t.searchTabMembers : s === "talk" ? t.searchTabTalk : t.searchTabLists;
}

/**
 * قسمٌ من أقسام «الكل» — عنوانٌ و«عرض الكل» ثمّ صفوفُه. **وقسمٌ بلا صفٍّ لا يُرسم** (D-222)، **و«عرض الكل»
 * لا يُرسم إلّا وخلفه مزيد** — وعدٌ يفتح القائمةَ نفسَها كذبةٌ صغيرة.
 */
function Section({ title, show, seeAll, seeAllLabel, children }: { title: string; show: boolean; seeAll: (() => void) | null; seeAllLabel: string; children: React.ReactNode[] }) {
  const { tokens } = useApp();
  if (!show) return null;
  return (
    <View>
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 12, marginBottom: 4 }}>
        <Text size={15} weight="700">{title}</Text>
        {seeAll ? (
          <Pressable onPress={seeAll} hitSlop={8} accessibilityRole="button" style={{ marginStart: "auto" }}>
            <Text size={12} weight="700" color={tokens.accent}>{seeAllLabel}</Text>
          </Pressable>
        ) : null}
      </View>
      <Divided>{children}</Divided>
    </View>
  );
}

/**
 * 🆕 T540 — **سطرُ الحدّ اليوميّ** (الصورةُ المعتمدة ٢٤ نوفمبر): الكلمةُ ثمّ خمسُ شرطاتٍ صغيرة — المضيئةُ ما بقي اليوم، من جهة
 * البداية (يمينُ العربيّة) فتنطفئ من الطرف الآخر مع كلِّ بحث. `spread` تحت الحقل (الكلمةُ في البداية والشرطاتُ في الطرف)،
 * وبلاها في بطاقة «استخدمت بحثك اليوم كاملاً» (متوسّطةً). ⚖️ عنصرٌ جديدٌ في التطبيق — اعتُمد في الصورة نفسِها.
 */
function QuotaDots({ left, label, spread = false }: { left: number; label: string; spread?: boolean }) {
  const { tokens } = useApp();
  return (
    <View
      accessible
      accessibilityLabel={label}
      style={{ flexDirection: "row", alignItems: "center", justifyContent: spread ? "space-between" : "center", gap: 10 }}
    >
      <Text size={12} muted style={spread ? { flexShrink: 1 } : undefined}>{label}</Text>
      <View style={{ flexDirection: "row", gap: 4 }}>
        {Array.from({ length: STORY_DAILY_FREE }, (_, i) => (
          /* 🆕 T547 — عشرُ شَرَطاتٍ لا خمس: الشرطةُ ٨ لا ١٤ فيبقى الصفُّ (١١٦ نقطة) بجانب نصِّه على أضيق هاتف */
          <View key={i} style={{ width: STORY_DAILY_FREE > 5 ? 8 : 14, height: 6, borderRadius: 3, backgroundColor: i < left ? tokens.accent : tokens.border }} />
        ))}
      </View>
    </View>
  );
}
