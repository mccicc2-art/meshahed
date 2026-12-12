import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore, useReducer } from "react";
import { BackHandler, Keyboard, Platform, Pressable, ScrollView, View, useWindowDimensions, type TextInputInstance } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useBootRoot } from "../bootRoot";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ApiError, api, queryClient } from "../api";
import type { FollowsPayload } from "@/core/contracts/library";
import { useApp } from "../state";
import { shell } from "../shell";
import { Button, Text, Toast, toastReducer, type ToastNote, TextInput } from "../ui";
import { useCommunityActs } from "../community/communityActs";
import { Icon } from "../icons";
import { radius } from "../theme";
import { TabSlide, tabSwipeBlocksPress, useTabAim } from "../TabSlide";
import { useTabTrack } from "../TabUnderline";
import { OneTimeHint } from "../library/OneTimeHint";
import { libraryQuery } from "../library/LibraryScreen";
import { navHeight } from "../BottomNav";
import { DockLink } from "../navDock";
import { haptic } from "../haptics";
import { nativeListId } from "../list/route";
import { profileHref } from "@/core/people";
import { SearchStart } from "./SearchStart";
import { ListCard } from "../library/ListCard";
import { ArtistRow, ArtistTile, Divided, MemberRow, MemberTile, RowsSkeleton, TileGrid, TilesSkeleton, TitleRow, WorkRow, ListRow, type MemberFollow } from "./SearchRows";
import { Segmented } from "../library/ToolsSheet";
import { HeaderEdges } from "../HeaderEnd";
import { MIN_QUERY, NO_FILTER, refreshTrending, trendingShown, useDebounced, useScopedTrending, useSearch, useTrending, type TitleFilter } from "./useSearch";
import { Chip } from "../library/Chip";
import { Sheet } from "../library/Sheet";
import { Bubble, LANG_GLYPH } from "../discover/FilterBubbles";
import { BROWSE_LANGS, browseLangName } from "@/core/browse";
import { afterPaint, coldStartVoid, mark, span, tabLanded } from "../perfMarks";
import type { SearchArtistWorks, SearchScope, SearchStoryBody, SearchStoryItem, SearchStoryPayload, SearchStoryTrialsPayload } from "../contracts";
import { STORY_DAILY_FREE, storyResetHours } from "@/core/storyQuota";
import { openProfile, profileHandleOf } from "../member/open";
import { useTourAnchor } from "../tour/anchors";
import { tourStore } from "../tour/store";
import { SYSTEM_FONT_CAP } from "../fontScale";
import { sectionOrder, type SearchSection } from "@/core/searchOrder";
import { tp, useLayout } from "../layout";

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
/* 🆕 T726 — حشوةُ الصفحة ٣٦ على الآيباد كما في التصاميم المعتمدة (لا عمودَ ضيّقٌ وفراغان)، والجوالُ ١٦ كما هو */
const PAGE_PAD = tp(16, 36);
const HEADER_H = 64;
/* 🆕 T621 (س٧٤ «أ») — «نقاشات» سادسةً … ↪️ T636 (أحمد ٢٩ نوفمبر: «تبويب النقاش احذفها» · «١أ» ومعه قسمُه في «الكل»): خمسةٌ تملأ
   العرضَ بلا تمريرٍ أفقيّ. بحثُ الغرف باقٍ في الخادم (`type=talk`) لتطبيقٍ أقدم */
/* ↪️ T751 (الاستوديو، الجولة ٢٩ — أحمد ٣ ديسمبر: «القوائم احذفها من البحث سواء للايباد او الجوال .. ما يحتاج تكون موجوده فالبحث») —
   أربعةٌ: «قوائم» حُذفت تبويباً وقسماً في «الكل»، والخادمُ يبقى يعيدها لتطبيقٍ أقدم (والقوائمُ في «اكتشف» ومكتبتي) */
/* 🆕 T934 — «قوائم» بعد «أعضاء» (أحمد ١٢ ديسمبر): الخادمُ يبحث فيها منذ زمن (`searchPublicLists`) والويبُ يعرضها — التطبيقُ وحدَه كان بلا بابها */
const SCOPES: SearchScope[] = ["all", "titles", "artists", "members", "lists"];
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
  const { t, tokens, locale } = useApp();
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
  /* 🆕 T746 — فلترُ «أعمال» (النوعُ واللغة) وورقةُ اللغة — حالةُ الشاشة لا اللوح: يبقى حين يُسحب بين الألواح ويعود */
  const [filter, setFilter] = useState<TitleFilter>(NO_FILTER);
  const [langSheet, setLangSheet] = useState(false);
  /* 🆕 T636 — الخطُّ يمشي مع اللوح، والوجهةُ لحظةَ رفع الإصبع (`useTabAim`) — شريطُ المكتبة */
  const [aim, setAim] = useTabAim<SearchScope>(scope);
  const tabTrack = useTabTrack(SCOPES.length, SCOPES.indexOf(scope));
  const term = useDebounced(q);
  /* T746 — مفتاحُ اللوح نفسُه (بفلتره في «أعمال») — نداءٌ واحدٌ لا اثنان لسؤالٍ واحد */
  const search = useSearch(term, scope, true, scope === "titles" ? filter : NO_FILTER);
  const trend = useTrending();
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
  const { focus, q: fromSpotlight, scope: scopeParam, kind: kindParam, lang: langParam } = useLocalSearchParams<{ focus?: string; q?: string; scope?: string; kind?: string; lang?: string }>();
  useEffect(() => {
    if (!focus || desc) return;
    /* 🆕 T746 — من «اكتشف» (أيقونةُ البحث): الفلترُ الذي كان عليه يأتي معه — «مسلسلات + كوري» جاهزتان والمؤشّرُ في الخانة */
    if (kindParam !== undefined || langParam !== undefined) {
      const kind = kindParam === "tv" || kindParam === "movie" || kindParam === "anime" ? kindParam : null;
      const known = new Set(BROWSE_LANGS.map((l) => l.code));
      setFilter({ kind, langs: (langParam ?? "").split(",").filter((c) => known.has(c)) });
    }
    /* 🆕 ١٩ نوفمبر — «ابحث عن عضو» من تبويب الأعضاء في المجتمع (أحمد «ب»): البحثُ يُفتح على رقاقة «أعضاء» واللوحةُ ظاهرة */
    if (scopeParam === "members" || scopeParam === "artists" || scopeParam === "titles") setScope(scopeParam);
    /* 🆕 D-1500 — من Spotlight («ابحث في Loopz»): النصُّ مكتوبٌ والنتائجُ ظاهرة — لا لوحةَ تغطّيها */
    if (fromSpotlight) {
      setQ(fromSpotlight);
      return;
    }
    const h = setTimeout(focusField, 350);
    return () => clearTimeout(h);
  }, [focus, fromSpotlight, scopeParam, kindParam, langParam, desc, focusField]);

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
  const data = search.data;
  const short = term.trim().length < MIN_QUERY;
  /* «لا نتائج» تحت الحقل (النجمةُ وتلميحُها) — للتبويب الظاهر؛ النقاشاتُ لا تُعدّ (T636) */
  const nothing = !!data && !data.titles.length && !data.artists.length && !data.members.length;

  const runDesc = () => {
    const text = descText.trim();
    if (text.length < DESC_MIN) return;
    haptic.pick();
    story.mutate(text);
  };
  const descItems: SearchStoryItem[] | null = story.data ? story.data.items : null;
  /* 🆕 T753 (الصورتان المعتمدتان r15-search-ai و r15-search-ai-limit) — البحثُ بالوصف على الآيباد: الحقلُ في البداية وعمودُ الحدّ والزرّ (٢٢٠) بجانبه،
     والنتائجُ بعمودين؛ وبطاقةُ «استخدمت بحثك اليوم كاملاً» في الوسط بعرض ٥٢٠ — كان كلُّه ممدوداً بعرض الشاشة */
  const descTab = useLayout().tablet;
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

      {desc ? (
        <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ padding: PAGE_PAD, paddingBottom: Math.max(navH, kbH) + 24, gap: 16 }} showsVerticalScrollIndicator={false}>
          <>
            {/* 🆕 D-1556 — خالد ٢٧ أكتوبر: «اذا ضغطت عالرجوع ما يختفي الكيبورد» — الإيماءةُ تُخفيه (النظامُ يغلقه أوّلاً) والزرُّ لا؛
                حقلُ الوصف يزول من الشجرة والتركيزُ يبقى معلّقاً، فيُغلَق صراحةً قبل العودة */}
            <Pressable onPress={() => { Keyboard.dismiss(); setDesc(false); }} hitSlop={8} accessibilityRole="button" style={{ flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start" }}>
              <View style={{ transform: [{ rotate: "90deg" }] }}>
                <Icon name="chevron-down" size={14} color={tokens.muted} />
              </View>
              <Text size={13} weight="600" muted>{t.aiSearchBack}</Text>
            </Pressable>
            {/* textarea ٣ أسطر: `rounded-xl bg-surface-2 border px-4 py-3 text-base` — ١٦ بكسلاً لا أصغر */}
            {locked ? (
              /* 🆕 هجرة ٢٤٣ · T540 — **البطاقةُ مكانَ الحقل لا تحته**: حقلٌ يُكتب فيه وصفٌ لن يُبحث وعدٌ كاذب. الصورةُ التي اعتمدها
                 أحمد (٢٤ نوفمبر): ساعةٌ في دائرة · «استخدمت بحثك اليوم كاملاً» · الشرطاتُ الخمسُ منطفئة · متى يتجدّد · ومع PLUS بلا حدّ ·
                 زرّان. شكلُ بوّابة Plus نفسُها (نجمةٌ صارت ساعةً لأنّ المعنى «انتظر أو اشترك» لا «اشترك» وحدها) */
              <View style={[{ alignItems: "center", gap: 10, paddingVertical: 28, paddingHorizontal: 8 }, descTab ? { width: "100%", maxWidth: 520, alignSelf: "center" } : null]}>
                <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: tokens.accent + "1F", alignItems: "center", justifyContent: "center" }}>
                  <Icon name="clock" size={22} color={tokens.accent} />
                </View>
                <Text size={17} weight="700" style={{ textAlign: "center" }}>{t.aiSearchLimitTitle}</Text>
                <QuotaDots left={0} label={t.aiSearchOf(STORY_DAILY_FREE, STORY_DAILY_FREE)} />
                <Text size={14} muted style={{ textAlign: "center", lineHeight: 21 }}>
                  {t.aiSearchLimitBody(STORY_DAILY_FREE, storyResetHours(Date.now()))}
                  {"\n"}
                  {t.aiSearchLimitPlusA} <Text size={13} weight="700" color={tokens.accent} style={{ writingDirection: "ltr" }}>PLUS</Text> {t.aiSearchLimitPlusB}
                </Text>
                <Button size="sm" label={t.plusLearnMore} onPress={openPlus} />
                <Button size="sm" variant="ghost" label={t.aiSearchBack} onPress={() => { Keyboard.dismiss(); setDesc(false); }} />
              </View>
            ) : (
            <>
            <View style={descTab ? { flexDirection: "row", alignItems: "stretch", gap: 16 } : { gap: 16 }}>
            <TextInput maxFontSizeMultiplier={SYSTEM_FONT_CAP}
              value={descText}
              onChangeText={(v) => setDescText(v.slice(0, DESC_MAX))}
              placeholder={t.aiSearchPlaceholder}
              placeholderTextColor={tokens.muted}
              multiline
              autoFocus
              textAlignVertical="top"
              style={[{ minHeight: 96, backgroundColor: tokens.surface2, borderWidth: 1, borderColor: tokens.border, borderRadius: radius.md, paddingHorizontal: 16, paddingVertical: 12, fontSize: 17, color: tokens.fg, textAlign: "left" }, descTab ? { flex: 1, minHeight: 120 } : null]}
            />
            <View style={descTab ? { width: 220, gap: 12, justifyContent: "flex-end" } : { gap: 16 }}>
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
            </View>
            </View>
            {story.isPending ? (
              <Text size={15} muted style={{ textAlign: "center", paddingVertical: 32 }}>{t.peopleSearching}</Text>
            ) : descItems === null ? (
              <Text size={13} muted style={{ textAlign: "center", paddingVertical: 32, lineHeight: 20 }}>
                {typeof left === "number" ? `${t.aiSearchHint}\n${t.aiSearchCountsOnResults}` : t.aiSearchHint}
              </Text>
            ) : descItems.length === 0 ? (
              <Text size={15} muted style={{ textAlign: "center", paddingVertical: 32 }}>{t.aiSearchEmpty}</Text>
            ) : (
              <>
                {/* 🆕 D-1259 — المسارُ البديل (بلا نموذج) يُسمّى: نتائجُه أضعف، وعرضُها بلا كلمةٍ يُحسب على الذكاء */}
                {story.data?.fallback ? <Text size={13} muted>{t.aiSearchFallback}</Text> : null}
                <Divided cols={descTab ? 2 : 1}>
                  {descItems.map((r) => (
                    <TitleRow key={`${r.mediaType}-${r.id}`} r={r} note={r.reason} onPress={() => openTitle(r.mediaType, r.id)} />
                  ))}
                </Divided>
              </>
            )}
            </>
            )}
          </>
        </ScrollView>
      ) : (
          /* 🆕 T636 — الحقلُ والتبويباتُ ثابتةٌ فوق، والنتائجُ ألواحٌ تُسحب بينها (أحمد ٢٩ نوفمبر: «ضيف التمرير بين صفحات البحث») —
             شريطُ المكتبة والملفّ نفسُه (`useTabTrack` + `TabSlide`)، ولكلِّ تبويبٍ لوحُه وتمريرُه */
          <View style={{ flex: 1 }}>
          <View style={{ padding: PAGE_PAD, paddingBottom: 0, gap: 16 }}>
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
                placeholder={scope === "all" ? t.searchPhAll : scope === "titles" ? t.searchPhTitles : scope === "artists" ? t.searchPhArtists : t.searchPhMembers}
                placeholderTextColor={tokens.muted}
                returnKeyType="search"
                autoCorrect={false}
                autoCapitalize="none"
                style={{ minHeight: 48, backgroundColor: tokens.surface2, borderWidth: 1, borderColor: tokens.border, borderRadius: radius.md, paddingStart: 40, paddingEnd: 44, paddingVertical: 12, fontSize: 17, color: tokens.fg, textAlign: "left" }}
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
                    <Text size={13} weight="700" color={tokens.onAccent} numberOfLines={1}>{t.searchTryDesc}</Text>
                  </View>
                </Pressable>
              ) : null}
            </View>
            </View>

            {/* 🆕 D-1259 — يُعلن قراءتَه عند الإغلاق أو عند دخول وضع الوصف (هذا الفرعُ يُنزع حينها) */}
            {hintDue && !empty ? <OneTimeHint id="search-desc" text={t.hintSearchDesc} hidden={tourBusy} /> : null}

          </View>
          <View accessibilityRole="tablist" style={{ flexDirection: "row", borderBottomWidth: 1, borderBottomColor: tokens.divider, paddingHorizontal: 8, marginTop: 8 }}>
            {SCOPES.map((s, i) => {
              const on = s === (aim ?? scope);
              return (
                <Pressable
                  key={s}
                  onPress={() => {
                    if (s === scope) return;
                    haptic.pick();
                    setScope(s);
                  }}
                  onLayout={tabTrack.onTabLayout(i)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                  style={{ flexGrow: 1, flexBasis: 0, flexShrink: 0, alignItems: "center", justifyContent: "center", paddingVertical: 12, paddingHorizontal: 4, borderBottomWidth: 2, borderBottomColor: on && !tabTrack.ready ? tokens.accent : "transparent" }}
                >
                  <Text size={15} weight={on ? "700" : "600"} color={on ? tokens.fg : tokens.muted} numberOfLines={1} maxFontSizeMultiplier={1.1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ flexShrink: 1 }}>{scopeLabel(s, t)}</Text>
                </Pressable>
              );
            })}
            {tabTrack.underline(tokens.accent)}
          </View>
          <View style={{ flex: 1 }}>
            <TabSlide
              order={SCOPES}
              tab={scope}
              onTab={setScope}
              onAim={setAim}
              progress={tabTrack.progress}
              render={(k) => (
                <ScopePane
                  k={k}
                  active={k === scope || k === aim}
                  term={term}
                  shown={shown}
                  trendPending={trend.isPending}
                  onScope={(s) => {
                    haptic.pick();
                    setScope(s);
                  }}
                  openTitle={openTitle}
                  openPerson={openPerson}
                  leaveTo={leaveTo}
                  openDesc={openDesc}
                  bottomPad={Math.max(navH, kbH) + 24}
                  filter={filter}
                  onFilter={setFilter}
                  onLangs={() => {
                    Keyboard.dismiss();
                    setLangSheet(true);
                  }}
                  onMeant={setQ}
                  say={setToast}
                />
              )}
            />
          </View>
          </View>
      )}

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
      {/* 🆕 T746 — ورقةُ اللغة: دوائرُ محور «لغة العمل» في أدوات «اكتشف» نفسُها (`Bubble` · `LANG_GLYPH`)، وأكثرُ من لغة */}
      {langSheet ? (
        <Sheet title={t.browseLangGroup} onClose={() => setLangSheet(false)}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 12, paddingVertical: 8 }}>
            {BROWSE_LANGS.map((l) => {
              const on = filter.langs.includes(l.code);
              return (
                <Bubble
                  key={l.code}
                  multi
                  on={on}
                  label={browseLangName(l, locale === "en" ? "en" : "ar")}
                  glyph={LANG_GLYPH[l.code] ?? l.code.toUpperCase()}
                  onPress={() => setFilter((f) => ({ ...f, langs: on ? f.langs.filter((c) => c !== l.code) : [...f.langs, l.code] }))}
                />
              );
            })}
          </View>
          <View style={{ marginTop: 16 }}>
            <Button label={t.browseApply} onPress={() => setLangSheet(false)} />
          </View>
        </Sheet>
      ) : null}
    </View>
  );
}

/**
 * 🆕 T636 — **لوحُ تبويبٍ من البحث** (أحمد ٢٩ نوفمبر: «ضيف التمرير بين صفحات البحث»): يجلب نتائجَ تبويبه بنفسه (`useSearch` بالكلمة
 * نفسِها — الكاشُ مشتركٌ مع اللوح النشط، والجارُ يجلب حين يُسلَّح فقط) ويتمرّر وحدَه. ما كان تحت الحقل في الصفحة الواحدة حرفاً.
 */
function ScopePane({
  k,
  active,
  term,
  shown,
  trendPending,
  onScope,
  openTitle,
  openPerson,
  leaveTo,
  openDesc,
  bottomPad,
  filter,
  onFilter,
  onLangs,
  onMeant,
  say,
}: {
  k: SearchScope;
  /** اللوحُ أمامه أو يتّجه إليه — وحدَه يجلب */
  active: boolean;
  term: string;
  shown: ReturnType<typeof useTrending>["data"];
  trendPending: boolean;
  onScope: (s: SearchScope) => void;
  openTitle: (kind: "tv" | "movie", id: number) => void;
  openPerson: (id: number) => void;
  leaveTo: (path: string) => void;
  openDesc: () => void;
  bottomPad: number;
  filter: TitleFilter;
  onFilter: (f: TitleFilter) => void;
  onLangs: () => void;
  onMeant: (q: string) => void;
  /** 🆕 T751 — رسائلُ المتابعة من شبكة الآيباد (الفشلُ و«أُرسل الطلب») في مضيف الرسائل الواحد للشاشة */
  say: (note: ToastNote) => void;
}) {
  const { t, tokens } = useApp();
  const short = term.trim().length < MIN_QUERY;
  /* T746 — الفلترُ لـ«أعمال» وحدَها: «الكل» معاينةُ الأقسام كما هي */
  const titlesPane = k === "titles";
  /* 🆕 T750 — iPad أفقيّاً: نتائجُ «أعمال» عمودان (r28 المعتمدة) — اللوحُ الخاصُّ بها وحده، و«الكل» معاينةُ أقسامٍ بعمودٍ واحد */
  const { tier, width } = useLayout();
  const titleCols: 1 | 2 = titlesPane && tier === "tabletLandscape" ? 2 : 1;
  /* T949 — عرضُ بطاقة القائمة في «قوائم شائعة»: عرضُ العمود بحشوته، وسقفٌ على الآيباد كي لا تتمطّط */
  const winW = useWindowDimensions().width;
  const listW = Math.min(winW - PAGE_PAD * 2, 720);
  /* 🆕 T751 — لوحا «فنانون» و«أعضاء» على الآيباد شبكةٌ («ب» في الجولة ٢٩) — و«الكل» يبقى معاينةَ أقسامٍ بصفوفها */
  /* الأعمدةُ من عرض المحتوى لا من عتبة: خانةٌ لا تقلّ عن ١١٨ للفنان و١٢٠ للعضو فيأخذ الآيبادُ العموديُّ (٧٤٤–٨٣٤) خمساً والمقسومُ
     أربعاً — وسقفُها ما اعتُمد: ٧ و٨ أفقيّاً، و٥ عموديّاً (مراجعةُ الوكيل) */
  const gridCols =
    tier === "phone" || (k !== "artists" && k !== "members")
      ? 0
      : Math.max(4, Math.min(tier === "tabletLandscape" ? (k === "artists" ? 7 : 8) : 5, Math.floor((width - 2 * PAGE_PAD + 16) / ((k === "artists" ? 118 : 120) + 16))));
  /* 🆕 T753 (الصورةُ المعتمدة r15-search-start) — «الكل» قبل الكتابة على الآيباد (`SearchStart`): شريطُ «الرائج اليوم» بأرقامه، وأعضاء
     مميّزون بأزرار المتابعة، وبطاقةُ البحث بالوصف */
  const allStart = tier !== "phone" && k === "all";
  const featured = useScopedTrending("members", short && active && allStart);
  const memberFollow = useMemberFollow((gridCols > 0 && k === "members") || allStart, say);
  const filtering = titlesPane && (!!filter.kind || filter.langs.length > 0);
  const search = useSearch(term, k, active, titlesPane ? filter : NO_FILTER);
  const scoped = useScopedTrending(k, short && active);
  const data = search.data;
  /* 🆕 T929 — «لا نتائج» لا تُقال عن مكتوبٍ سابق (فيديو أحمد ١١ ديسمبر: «johnny dee» بلا نتائج بقيت مرسومةً تحت «johnny de» حتى وصل
     ردُّه). النتيجةُ السابقةُ تبقى مرسومةً حين لها صفوف (`keepPreviousData` — لا ارتجاف)، وإن كانت فارغةً فالهيكلُ حتى يصل الجديد */
  const nothing = !!data && !search.isPlaceholderData && !data.titles.length && !data.artists.length && !data.members.length && !data.lists?.length;
  const staleEmpty = !!data && search.isPlaceholderData && !data.titles.length && !data.artists.length && !data.members.length && !data.lists?.length;
  const seeAll = (s: Exclude<SearchScope, "all">) => (k === "all" && data?.more[s] ? () => onScope(s) : null);
  /* D-1497 — سحبةٌ بين الألواح بدأت على صفٍّ لا تفتحه */
  const go = (f: () => void) => () => {
    if (!tabSwipeBlocksPress()) f();
  };
  /* T753 — أقسامُ «الكل» بترتيبها (`sectionOrder`) قطعاً مسمّاة: يرسمها العمودُ الواحد، والعمودان على الآيباد (الأعمالُ وحدها في البداية) */
  const allCols = tier !== "phone" && k === "all";
  /* 🆕 T929 — المكتوبُ اسمُ فنان (`artistWorks`) ⇒ الفنانون أوّلاً وأعمالُه تحته، والأعمالُ التي في اسمها اسمُه بعدها («أعمال باسمه») */
  const works = k === "all" ? data?.artistWorks : undefined;
  const female = !!data?.artists[0]?.female;
  const allSections = data
    ? (works ? (["artists", ...sectionOrder(data, term).filter((x) => x !== "artists")] as SearchSection[]) : sectionOrder(data, term))
        .filter((sec): sec is SearchSection => sec !== "talk" && sec !== "lists")
        /* ⚖️ T934 — **القوائمُ آخرُ «الكل» دائماً** (أحمد: «فالكل تكون اخر شيء») — ولو طابق اسمُ قائمةٍ المكتوبَ حرفاً */
        .concat(["lists" as SearchSection])
        .map((sec: SearchSection) => ({ sec, has: sec === "titles" ? data.titles.length > 0 : sec === "artists" ? data.artists.length > 0 : sec === "members" ? data.members.length > 0 : sec === "lists" ? (data.lists?.length ?? 0) > 0 : true, el: (
          sec === "titles" ? (
            <Section key={sec} title={works ? t.searchNamedWorks(female) : t.searchModeTitles} show={data.titles.length > 0} seeAll={seeAll("titles")} seeAllLabel={t.searchSeeAll} cols={titleCols}>
              {data.titles.map((r) => (
                <TitleRow key={`${r.mediaType}-${r.id}`} r={r} onPress={go(() => openTitle(r.mediaType, r.id))} />
              ))}
            </Section>
          ) : sec === "artists" ? (
            <View key={sec} style={{ gap: 16 }}>
              <Section title={t.searchTabArtists} show={data.artists.length > 0} seeAll={seeAll("artists")} seeAllLabel={t.searchSeeAll} grid={works ? 0 : gridCols}>
                {data.artists.map((a) =>
                  gridCols && !works ? <ArtistTile key={a.id} a={a} onPress={go(() => openPerson(a.id))} /> : <ArtistRow key={a.id} a={a} onPress={go(() => openPerson(a.id))} />,
                )}
              </Section>
              {works ? <ArtistWorks key={`w-${works.artistId}`} data={works} female={female} cols={titleCols} onOpen={(w) => go(() => openTitle(w.mediaType, w.id))()} /> : null}
            </View>
          ) : sec === "members" ? (
            <Section key={sec} title={t.searchTabMembers} show={data.members.length > 0} seeAll={seeAll("members")} seeAllLabel={t.searchSeeAll} grid={gridCols}>
              {data.members.map((m) => {
                const href = profileHref(m);
                return gridCols ? (
                  <MemberTile key={m.id} m={m} onPress={href ? go(() => leaveTo(href)) : null} follow={memberFollow(m.id)} />
                ) : (
                  <MemberRow key={m.id} m={m} onPress={href ? go(() => leaveTo(href)) : null} />
                );
              })}
            </Section>
          ) : sec === "lists" ? (
            <Section key={sec} title={t.searchTabLists} show={(data.lists?.length ?? 0) > 0} seeAll={seeAll("lists")} seeAllLabel={t.searchSeeAll}>
              {(data.lists ?? []).map((l) => (
                <ListRow key={l.id} l={l} onPress={go(() => leaveTo(`/lists/${l.id}`))} />
              ))}
            </Section>
          ) : null
        ) }))
    : [];
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: PAGE_PAD, paddingTop: 14, paddingBottom: bottomPad, gap: 16 }} showsVerticalScrollIndicator={false}>
    {titlesPane ? <TitleFilterChips filter={filter} onFilter={onFilter} onLangs={onLangs} /> : null}
    {!short && data?.didYouMean && !search.isError ? (
      /* 🆕 T746 — «هل تقصد X؟»: المكتوبُ لم يطابق شيئاً فبحثنا بأقربه؛ الضغطُ يكتبه في الخانة (فيصير بحثاً مطابقاً) */
      <Pressable
        onPress={() => {
          if (!tabSwipeBlocksPress() && data.didYouMean) onMeant(data.didYouMean);
        }}
        accessibilityRole="button"
        style={{ paddingVertical: 10, paddingHorizontal: 12, borderRadius: radius.md, backgroundColor: tokens.surface, borderWidth: 1, borderColor: tokens.border }}
      >
        <Text size={14} muted>
          {`${t.searchMeantA} `}
          <Text size={14} weight="700" color={tokens.accent} style={{ writingDirection: "ltr" }}>{data.didYouMean}</Text>
          {t.searchMeantB}
        </Text>
      </Pressable>
    ) : null}
    {short && filtering ? (
      /* الفلترُ وحدَه لا يكفي بحثاً بالاسم: «رائج اليوم» لا يعرف لغةَ العمل، فالنصُّ يدعو إلى الكتابة */
      <Text size={16} muted style={{ textAlign: "center", paddingVertical: 48 }}>{t.searchStart}</Text>
    ) : short && (k === "artists" || k === "members" || k === "lists") ? (
      /* 🆕 D-1442 — الرقاقةُ تقرّر ما تحتها قبل الكتابة */
      scoped.data && k === "artists" && scoped.data.artists?.length ? (
        <Section title={t.searchTrendingArtists} show seeAll={null} seeAllLabel={t.searchSeeAll} grid={gridCols}>
          {scoped.data.artists.map((a) =>
            gridCols ? <ArtistTile key={a.id} a={a} onPress={go(() => openPerson(a.id))} /> : <ArtistRow key={a.id} a={a} onPress={go(() => openPerson(a.id))} />,
          )}
        </Section>
      ) : scoped.data && k === "members" && scoped.data.members?.length ? (
        <Section title={t.searchFeaturedMembers} show seeAll={null} seeAllLabel={t.searchSeeAll} grid={gridCols}>
          {scoped.data.members.map((m) => {
            const href = profileHref(m);
            return gridCols ? (
              <MemberTile key={m.id} m={m} onPress={href ? go(() => leaveTo(href)) : null} follow={memberFollow(m.id)} />
            ) : (
              <MemberRow key={m.id} m={m} onPress={href ? go(() => leaveTo(href)) : null} />
            );
          })}
        </Section>
      ) : scoped.data && k === "lists" && scoped.data.list_cards?.length ? (
        /* 🆕 T949 — بطاقةُ القائمة نفسُها (`ListCard`، القاعدة ٣) بعرض العمود: المروحةُ وعلاماتُها، وشارةُ الحدث على قائمته */
        <View style={{ gap: 10 }}>
          <Text size={16} weight="700">{t.searchPopularLists}</Text>
            {scoped.data.list_cards.map((l) => (
              <ListCard
                key={l.id}
                card={{
                  id: l.id,
                  name: l.name,
                  icon: l.kind === "smart" || l.kind === "curated" ? "sparkle-star" : undefined,
                  owner: l.owner,
                  owner_avatar: l.owner_avatar,
                  countText: l.count_label ?? t.listCount(l.item_count),
                  count: l.item_count,
                  posters: l.posters,
                  cover: l.cover,
                  stats: { saves: l.saves, likes: l.likes ?? 0, reviews: l.reviews, rating: l.rating },
                  playlist: null,
                  canSave: l.can_save,
                  savedByMe: l.saved_by_me,
                  likedByMe: l.liked_by_me,
                  canReview: !!l.can_review,
                  hasMyReview: !!l.my_review,
                  event: l.event,
                }}
                onPress={go(() => leaveTo(`/lists/${l.id}`))}
                wide
                widthHint={listW}
              />
            ))}
        </View>
      ) : scoped.isPending ? (
        k === "lists" ? <RowsSkeleton /> : gridCols ? <TilesSkeleton cols={gridCols} shape={k === "artists" ? "circle" : "card"} /> : <RowsSkeleton />
      ) : (
        <Text size={16} muted style={{ textAlign: "center", paddingVertical: 64 }}>{t.searchStart}</Text>
      )
    ) : short && allStart ? (
      <SearchStart
        shown={shown ?? []}
        pending={trendPending}
        members={featured.data?.members ?? []}
        follow={memberFollow}
        onTitle={(r) => go(() => openTitle(r.mediaType, r.id))()}
        onMember={(href) => go(() => leaveTo(href))()}
        onDesc={go(openDesc)}
      />
    ) : short ? (
      /* 🆕 الفراغُ قبل الكتابة = «رائج اليوم». الهيكلُ بإيقاع الصفّ ريثما تصل، ونصُّ «ابدأ» إن لم تصل */
      shown?.length ? (
        <Section title={t.searchTrendingToday} show seeAll={null} seeAllLabel={t.searchSeeAll} cols={titleCols}>
          {shown.map((r, i) => (
            <TitleRow key={`${r.mediaType}-${r.id}`} r={r} rank={i + 1} kind={r.anime ? t.animeBadge : undefined} onPress={go(() => openTitle(r.mediaType, r.id))} />
          ))}
        </Section>
      ) : trendPending ? (
        <RowsSkeleton />
      ) : (
        <Text size={16} muted style={{ textAlign: "center", paddingVertical: 64 }}>{t.searchStart}</Text>
      )
    ) : search.isError ? (
      <Text size={16} muted style={{ textAlign: "center", paddingVertical: 64 }}>{search.error instanceof ApiError && search.error.error.code === "rate_limited" ? t.apiRateLimited : t.apiUpstream}</Text>
    ) : !data || staleEmpty ? (
      gridCols ? <TilesSkeleton cols={gridCols} shape={k === "artists" ? "circle" : "card"} /> : <RowsSkeleton />
    ) : nothing ? (
      <View style={{ alignItems: "center", paddingVertical: 64, gap: 10 }}>
        <Text size={16} muted>{t.searchNoResults}</Text>
                        {<Pressable onPress={go(openDesc)} accessibilityRole="button" accessibilityLabel={t.searchByDesc} hitSlop={10}>
          <Text size={14} muted style={{ textAlign: "center" }}>
            {t.searchNoName} <Text size={14} weight="600" color={tokens.accent} style={{ textDecorationLine: "underline" }}>{t.searchByDesc}</Text>
          </Text>
        </Pressable>}
      </View>
    ) : (
      /* 🆕 ١٩ نوفمبر — المسافةُ بين الأقسام ١٢ لا ٢٤ (أحمد: «قلل المساحة السوداء بين عنوان وفنان»)، والقسمُ الذي فيه اسمٌ
         يساوي الكلمةَ كاملةً أوّلاً (`sectionOrder`، أحمد «ب») — بلا تطابقٍ تامٍّ يبقى الترتيبُ المعتاد */
      <View style={{ gap: 12, opacity: search.isPlaceholderData ? 0.6 : 1 }}>
        {/* 🆕 T636 — «نقاشات» حُذفت تبويباً وقسماً (أحمد ٢٩ نوفمبر: «تبويب النقاش احذفها» · «١أ» يُحذف مع التبويب) */}
        {/* ↪️ T751 — و«قوائم» حُذفت كذلك (أحمد: «القوائم احذفها من البحث») */}
        {/* 🆕 T929 — أعمالُ الفنان قراءةٌ واحدةٌ من أعلى إلى أسفل (الفنان ⇠ أعمالُه ⇠ «أعمال باسمه») — فلا عمودين حين تظهر */}
        {allCols && !works && allSections.some((x) => x.has && x.sec === "titles") && allSections.some((x) => x.has && x.sec !== "titles") ? (
          /* 🆕 T753 (الصورةُ المعتمدة v2-search، أفقياً وعموديّاً) — «الكل» بعمودين على الآيباد: الأعمالُ في البداية، والفنانون والأعضاءُ في النهاية
             (بترتيب `sectionOrder` بينهما) — كان عموداً واحداً بعرض ١٢٩٤. وإن غاب أحدُ الطرفين (بحثٌ عن عملٍ بلا أشخاص أو العكس)
             فعمودٌ واحد — لا نصفٌ فارغ (مراجعةُ الوكيل) */
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 28 }}>
            <View style={{ flex: 1, minWidth: 0, gap: 12 }}>{allSections.filter((x) => x.sec === "titles").map((x) => x.el)}</View>
            <View style={{ flex: 1, minWidth: 0, gap: 12 }}>{allSections.filter((x) => x.sec !== "titles").map((x) => x.el)}</View>
          </View>
        ) : (
          allSections.map((x) => x.el)
        )}
      </View>
    )}
    </ScrollView>
  );
}

/**
 * 🆕 T746 — **رقاقاتُ فلتر الأعمال** (أحمد ٣ ديسمبر: «ما قدرت احدد هو مسلسل او فلم و وش جنسيته»): النوعُ واحدٌ من أربع (الكل ·
 * مسلسلات · أفلام · أنمي)، ثمّ رقاقةُ «لغة العمل» تفتح ورقتها وتصير بأسماء ما اختير. عائلةُ `Chip` نفسُها — لا رقاقةٌ ثانية.
 * «كوري» لغةٌ لا بلد كما في «اكتشف» (D-545).
 */
function TitleFilterChips({ filter, onFilter, onLangs }: { filter: TitleFilter; onFilter: (f: TitleFilter) => void; onLangs: () => void }) {
  const { t, tokens, locale } = useApp();
  const kinds: { id: TitleFilter["kind"]; label: string }[] = [
    { id: null, label: t.searchTabAll },
    { id: "tv", label: t.discoverTabShows },
    { id: "movie", label: t.discoverTabMovies },
    { id: "anime", label: t.discoverTabAnime },
  ];
  const langNames = filter.langs
    .map((c) => BROWSE_LANGS.find((l) => l.code === c))
    .filter((l): l is NonNullable<typeof l> => !!l)
    .map((l) => browseLangName(l, locale === "en" ? "en" : "ar"));
  const go = (f: () => void) => () => {
    if (!tabSwipeBlocksPress()) f();
  };
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8, alignItems: "center" }} style={{ marginHorizontal: -PAGE_PAD }}>
      <View style={{ width: PAGE_PAD - 8 }} />
      {kinds.map((x) => (
        <Chip key={x.id ?? "all"} size="md" label={x.label} active={filter.kind === x.id} onPress={go(() => onFilter({ ...filter, kind: x.id }))} />
      ))}
      <View style={{ width: 1, height: 20, backgroundColor: tokens.border }} />
      <Chip
        size="md"
        label={langNames.length ? langNames.join("، ") : t.browseLangGroup}
        active={langNames.length > 0}
        onPress={go(onLangs)}
        trailing={<Icon name="chevron-down" size={14} color={langNames.length ? tokens.onAccent : tokens.muted} />}
      />
      {langNames.length ? (
        <Pressable onPress={go(() => onFilter({ ...filter, langs: [] }))} hitSlop={8} accessibilityRole="button" accessibilityLabel={t.searchClear}>
          <Icon name="close" size={16} color={tokens.muted} />
        </Pressable>
      ) : null}
      <View style={{ width: PAGE_PAD - 8 }} />
    </ScrollView>
  );
}

function scopeLabel(s: SearchScope, t: ReturnType<typeof useApp>["t"]): string {
  return s === "all" ? t.searchTabAll : s === "titles" ? t.searchModeTitles : s === "artists" ? t.searchTabArtists : s === "members" ? t.searchTabMembers : s === "talk" ? t.searchTabTalk : t.searchTabLists;
}

/**
 * قسمٌ من أقسام «الكل» — عنوانٌ و«عرض الكل» ثمّ صفوفُه. **وقسمٌ بلا صفٍّ لا يُرسم** (D-222)، **و«عرض الكل»
 * لا يُرسم إلّا وخلفه مزيد** — وعدٌ يفتح القائمةَ نفسَها كذبةٌ صغيرة.
 */
/** 🆕 T929 — أوّلُ ما يُرى من أعمال الفنان، و«عرض كل الأعمال (N)» يفتح البقيّةَ في مكانها (أحمد: «أشهر ١٢») */
const WORKS_PEEK = 12;

/**
 * 🆕 T929 — **أعمالُ الفنان تحت صفّه** (تصميم «ب» المعتمد، أحمد ١١ ديسمبر): العنوانُ «أعماله/أعمالها»، ثمّ صفُّ الفلتر «الكل · أفلام ·
 * مسلسلات» بأعداده — **عائلةُ `Segmented` الواحدة** (الخطُّ الأصفر تحت المختار، قرارُ ٢٦ نوفمبر: لا كبسولاتٍ صفراء في التطبيق) —
 * ثمّ الصفوفُ مرتَّبةً بالأدوار الكبيرة أوّلاً (من الخادم). البرامجُ في «الكل» وحدَها وآخراً. الفلترُ يعيد العرضَ إلى أوّل اثني عشر.
 */
function ArtistWorks({ data, female, cols, onOpen }: { data: SearchArtistWorks; female: boolean; cols: 1 | 2; onOpen: (w: SearchArtistWorks["works"][number]) => void }) {
  const { t } = useApp();
  const [tab, setTab] = useState<"all" | "movie" | "tv">("all");
  const [open, setOpen] = useState(false);
  const rows = tab === "all" ? data.works : data.works.filter((w) => w.group === tab);
  const shown = open ? rows : rows.slice(0, WORKS_PEEK);
  const items = [
    { id: "all", label: t.browseAll, count: String(data.counts.all) },
    ...(data.counts.movie ? [{ id: "movie", label: t.shortMovies, count: String(data.counts.movie) }] : []),
    ...(data.counts.tv ? [{ id: "tv", label: t.shortShows, count: String(data.counts.tv) }] : []),
  ];
  return (
    <View>
      <Text size={16} weight="700" style={{ marginBottom: 4 }}>{t.searchArtistWorks(female)}</Text>
      {items.length > 2 ? (
        <View style={{ marginBottom: 4 }}>
          <Segmented
            items={items}
            value={tab}
            onChange={(v) => {
              if (tabSwipeBlocksPress()) return;
              setTab(v as "all" | "movie" | "tv");
              setOpen(false);
            }}
          />
        </View>
      ) : null}
      <Divided cols={cols}>
        {shown.map((w) => (
          <WorkRow key={`${w.mediaType}-${w.id}`} w={w} onPress={() => onOpen(w)} />
        ))}
      </Divided>
      {!open && rows.length > WORKS_PEEK ? (
        /* مصنعُ الأزرار الواحد (`Button`)، محدَّدٌ لا ممتلئ: فعلٌ ثانويٌّ تحت قائمة */
        <Button style={{ marginTop: 8 }} label={t.searchAllWorks(rows.length)} variant="ghost" onPress={() => { if (!tabSwipeBlocksPress()) setOpen(true); }} />
      ) : null}
    </View>
  );
}

function Section({ title, show, seeAll, seeAllLabel, children, cols = 1, grid = 0 }: { title: string; show: boolean; seeAll: (() => void) | null; seeAllLabel: string; children: React.ReactNode[]; cols?: 1 | 2; /** 🆕 T751 — عددُ خانات الشبكة (الآيباد)، وصفرٌ = صفوف */ grid?: number }) {
  const { tokens } = useApp();
  if (!show) return null;
  return (
    <View>
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 12, marginBottom: 4 }}>
        <Text size={16} weight="700">{title}</Text>
        {seeAll ? (
          <Pressable onPress={() => { if (!tabSwipeBlocksPress()) seeAll(); }} hitSlop={8} accessibilityRole="button" style={{ marginStart: "auto" }}>
            <Text size={13} weight="700" color={tokens.accent}>{seeAllLabel}</Text>
          </Pressable>
        ) : null}
      </View>
      {grid > 0 ? <TileGrid cols={grid}>{children}</TileGrid> : <Divided cols={cols}>{children}</Divided>}
    </View>
  );
}

/**
 * 🆕 T751 — **زرُّ المتابعة في بطاقة العضو** (بحثُ الآيباد «ب»): **فعلُ المتابعة الواحد** (`useCommunityActs().follow` — بطاقةُ أعضاء
 * المجتمع نفسُها، فيُرقَّع `following_ids` هناك وتُقال «أُرسل الطلب» للحساب الخاصّ) لا نسخةٌ ثالثة. ومن أتابعهم من
 * `/api/v1/me/follows?dir=following` ومعه طلباتي المعلّقة (`requested_ids` — «طلبتَ المتابعة» من أوّل فتح): **لا زرَّ حتى يصل** كي لا يُعرض «تابِع» على من أتابعه،
 * والزرُّ «جارٍ» حتى يجيب الخادم. لا زرَّ للزائر ولا على وجهي.
 */
function useMemberFollow(enabled: boolean, say: (note: ToastNote) => void): (userId: string) => MemberFollow {
  const { me, t } = useApp();
  const on = enabled && !!me;
  /* مفتاحٌ أخٌ لا المفتاحُ نفسُه: ذاك تقرؤه المحادثةُ الجديدة مصفوفةَ أشخاص، وهذا يحمل معها `requested_ids` (T751) — وإبطالُ
     `["me:follows"]` يشملهما */
  const following = useQuery({
    queryKey: ["me:follows", "following", "me", "asked"],
    queryFn: async () => (await api<FollowsPayload>("/api/v1/me/follows?dir=following")).data,
    staleTime: 60_000,
    enabled: on,
    /* بلا قائمةٍ لا زرّ (لا «تابِع» على من أتابعه) — فتُعاد مرّتين قبل أن تغيب الأزرار */
    retry: 2,
  });
  const acts = useCommunityActs(null, t, (text, tone) => say({ text, tone: tone ?? "error" }));
  const [pending, setPending] = useState<ReadonlySet<string>>(() => new Set());
  const ids = new Set((following.data?.people ?? []).map((p) => p.id));
  const asked = new Set(following.data?.requested_ids ?? []);
  return (userId: string) => {
    if (!on || !me || userId === me.id || !following.data) return null;
    const base = ids.has(userId);
    const was = asked.has(userId);
    return {
      state: acts.followState(userId, base, was),
      busy: pending.has(userId),
      onPress: () => {
        if (tabSwipeBlocksPress() || pending.has(userId)) return;
        setPending((s) => new Set(s).add(userId));
        void acts.follow(userId, base, was).finally(() => {
          setPending((s) => {
            const n = new Set(s);
            n.delete(userId);
            return n;
          });
        });
      },
    };
  };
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
      <Text size={13} muted style={spread ? { flexShrink: 1 } : undefined}>{label}</Text>
      <View style={{ flexDirection: "row", gap: 4 }}>
        {Array.from({ length: STORY_DAILY_FREE }, (_, i) => (
          /* 🆕 T547 — عشرُ شَرَطاتٍ لا خمس: الشرطةُ ٨ لا ١٤ فيبقى الصفُّ (١١٦ نقطة) بجانب نصِّه على أضيق هاتف */
          <View key={i} style={{ width: STORY_DAILY_FREE > 5 ? 8 : 14, height: 6, borderRadius: 3, backgroundColor: i < left ? tokens.accent : tokens.border }} />
        ))}
      </View>
    </View>
  );
}
