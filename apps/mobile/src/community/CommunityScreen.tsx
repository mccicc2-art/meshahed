import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ActivityIndicator, BackHandler, FlatList, Platform, Pressable, ScrollView, View, type NativeScrollEvent, type NativeSyntheticEvent, type ViewInstance } from "react-native";
import { ReadingRow } from "../ReadingRow";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, queryClient, write } from "../api";
import { CONFIG } from "../config";
import { haptic } from "../haptics";
import { ToastHost, type ToastHostRef } from "../HoldHost";
import { Composer } from "../thread/Composer";
import { openThreadPath, warm } from "../thread/route";
import { useApp } from "../state";
import { shell } from "../shell";
import { Button, PageWash, Text, type ToastTone } from "../ui";
import { Icon, type IconName } from "../icons";
import { controlSize, radius } from "../theme";
import { HeaderEdges } from "../HeaderEnd";
import { TabSlide, tabSwipeBlocksPress, useTabAim } from "../TabSlide";
import { useTabTrack } from "../TabUnderline";
import { ChromeTop, useChromeHide, type ChromeHidden } from "../ChromeHide";
import Reanimated, { useAnimatedStyle } from "react-native-reanimated";
import { navHeight } from "../BottomNav";
import { DockLink } from "../navDock";
import { useBootRoot } from "../bootRoot";
import { useRefetchOnFocus } from "../useRefetchOnFocus";
import { usePullRefresh } from "../pullRefresh";
import { afterPaint, coldStartVoid, span, tabLanded } from "../perfMarks";
import { takeNetOf, timeNet } from "../title/netTiming";
import { ListCard, useListCardW } from "../library/ListCard";
import { Avatar, FaceCell, FeedCard, LeaderCard, RoomCard, TopReviewCard, type CardActs, type CardDoors, type LeaderMode, type RoomPin } from "./CommunityCards";
import { PERSONA_BOARD, personaLang, personaOf, personaReviewsLabel } from "@/core/personas";
import { num } from "@/core/i18n";
import { errorText, isEpReview, likeOf, useCommunityActs, useViewCounter, type CommunityActs, type FeedItem } from "./communityActs";
import { CommunityTools, toolsOnFor } from "./CommunityTools";
import { FeedMenu } from "./FeedMenu";
import { ReviewShareSheet, episodeReviewPath, ratingOnlyPath, shareReviewImage } from "./ReviewShareSheet";
import { shortPath } from "@/core/shareLink";
import { DropMenu, measureAnchor, type Anchor, type DropRow } from "../library/HoldMenu";
import { communityLayout, rememberFeedChoice, rememberLayout, subscribeLayout, withFeedChoice } from "./feedChoice";
import { Segmented } from "../library/ToolsSheet";
import { SortCycle } from "../library/SortCycle";
import { lastSeen, rememberSeen } from "./feedSeen";
import { FloatButton } from "../FloatButton";
import { sortTalkRooms, talkQuiet, type TalkSort } from "@/core/talkSort";
import { type BoardSection, type CommunityPagerTab, type CommunityPrefsBody } from "@/core/communityParams";
import { displayNameOf, profileHref } from "@/core/people";
import type { CommunityFeedPagePayload, CommunityFeedRow, CommunityPostRow, CommunityLeaderRow, CommunityListCard, CommunityPayload, CommunityPeopleAllPayload, CommunityPrefs } from "../contracts";
import { openProfile, profileHandleOf } from "../member/open";
import { notePeople } from "../member/profileData";
import { shareLink } from "../shareSheet";
import { LinkSharePreview, ogOfSharePath } from "../share/LinkSharePreview";
import { tp, useLayout } from "../layout";
import { Image } from "expo-image";
import { posterFor } from "../poster";

/**
 * ====== «المجتمع» أصليّاً — Phase 11-M · M1 (D-1168 · D-1171) ======
 *
 * 🔑 **الصفحةُ نفسُها بتبويباتها الثلاثة** (`app/people/page.tsx`): «مجتمعي» (الخطّ) · «الأعمال» (غرفُ النقاش) · «الناس»
 * (اللوحة و«عرض الكل») — **من حمولةٍ واحدة** (`GET /api/v1/community`) تقرؤها الصفحةُ من النواة نفسِها (D-1172)، فالخطُّ
 * يصل مرشَّحاً ومرتَّباً وبلغة القارئ، والتطبيقُ يرسم ولا يحسب. التبويباتُ الظاهرةُ وترتيبُها والمفتوحُ أوّلاً من
 * تفضيلاتك (D-1171). والانزلاقُ `TabSlide` نفسُه (الجارُ مسخَّنٌ، K2)، والكسوةُ الذكيّةُ كأخواتها (D-966).
 *
 * ⚖️ **قراءةٌ وحدَها في M1** (خطّة §٣): العملُ والقائمةُ ⇐ صفحتاهما الأصليّتان؛ الشخصُ والرأيُ والنشرةُ والغرفة ⇐ بابٌ
 * ويبيٌّ يعود رجوعُه إلى هنا (`returnTo: "community"`).
 *
 * 🆕 **M2 — التفاعل**: القلبُ · «تعليق» بصندوق الردّ الواحد (`thread/Composer`) · المشاهداتُ تُعدّ (`PostViews`) · المشاركةُ بورقة
 * النظام · دبّوسُ الغرف · زاويةُ المتابعة في «عرض الكل» · **ورقةُ الأدوات** (`CommunityTools`) بزرّها في طرف الترويسة كالويب.
 * الحالةُ في الكاش (`communityActs`)، والرسالةُ العابرةُ من المضيف الواحد (`ToastHost`).
 */
type Tab = CommunityPagerTab;
/* 🆕 T624 (أحمد ٢٨ نوفمبر: «رجّع النشاط مثل السابق») — الترتيبُ كما اختير في الشريط؛ والشريطُ مخفيّاً (`bar_hidden`) الخطُّ بالأحدث
   دائماً و«الأبرز اليوم» فوق «لك» (خيارُ «أ» في م٢٤) */
/* ↪️ T636 (q90) — و«لك» (الكل بالشريط مخفيّاً) شريحةُ `foryou`: الأحدثُ مدفوعاً بالتفاعل من الخادم (`orderCommunityFeed`)؛
   «من أتابعهم» بالأحدث كما كان */
const feedSort = (p: CommunityPrefs, barHidden = false): "latest" | "smart" | "foryou" =>
  barHidden ? (p.strangers ? "foryou" : "latest") : p.sort === "smart" ? "smart" : "latest";
const HEADER_H = 64;
/* 🆕 T726 — حشوةُ الصفحة ٣٦ على الآيباد كما في التصاميم المعتمدة (لا عمودَ ضيّقٌ وفراغان)، والجوالُ ١٦ كما هو */
const PAGE_PAD = tp(16, 36);
const ALL_TABS: Tab[] = ["activity", "talk", "people"];
export const COMMUNITY_KEY = ["community"] as const;
/** 🆕 PF-05 — مفتاحُ رحلة الخطّ في `netTiming` */
const COMMUNITY_NET = "community";
/** D-1613b — أكثرُ من هذا جديداً منذ آخر زيارة ⇐ الخطُّ يفتح من أعلاه بلا فاصل («ب») */
const FRESH_OPEN_MAX = 50;

/* الشاشةُ ثابتةٌ في مجموعة التبويبات (K3)؛ هذه ذاكرتُها إن أُعيد بناؤها بعد بابٍ ويبيّ (K3b) */
const memory: { tab: Tab | null; all: BoardSection | null } = { tab: null, all: null };

async function fetchCommunity() {
  /* 🆕 D-1461 — اختيارُ الجهاز يلبس كلَّ ردٍّ قبل الكاش: الخادمُ لا يرى كوكيز التطبيق فيعيد الأصل («الكل» + «الأكثر تفاعلاً») */
  /* 🆕 R58 — `talk=1`: منشوراتُ النقاش في الخطّ و«النقاش العام» (الخادمُ لا يرسلهما لنسخةٍ لا تعرفهما)
     🆕 T457 — `ratings=1`: بطاقاتُ «التقييمات بلا كتابة» بالنهج نفسِه — والمفتاحُ يُخفيها في اليد (`feedView`) */
  /* 🆕 PF-05 (وكيل الأداء ٨ ديسمبر) — الرحلةُ وحصّةُ الخادم (`Server-Timing` · `total`) تُحفظ، و`community.open` يأخذها حين يُرسم من
     الشبكة: المسارُ يطلب عضواً داخلاً فلا يقيسه الوكيلُ من خارجه، ورقمُ الخادم الحقيقيُّ يأتي من جوالات الأعضاء */
  return withFeedChoice((await api<CommunityPayload>("/api/v1/community?talk=1&ratings=1&rows=10", { onTiming: timeNet(COMMUNITY_NET) })).data);
}

/** تسخينٌ اختياريّ — المفتاحُ مفتاحُ الشاشة فلا نداءَ يتكرّر */
export function prefetchCommunity(): void {
  void queryClient.prefetchQuery({ queryKey: COMMUNITY_KEY, queryFn: fetchCommunity, staleTime: 60_000 });
}

/** T606 — أعلى المراجعات إعجاباً: ثلاثٌ في صفحة الأعضاء، والبقيّةُ في «الكل» */
const REVIEWS_PREVIEW = 3;
/** T608 — مهلةُ سكون الخطّ بعد تبديل الشريحة قبل أن يعود التثبيت (تُمدَّد مع كلِّ وصولٍ للصفوف) */
const SLICE_SETTLE_MS = 700;

export function CommunityScreen() {
  const { t, tokens, locale } = useApp();
  const router = useRouter();
  const qc = useQueryClient();
  const insets = useSafeAreaInsets();
  const navH = navHeight(insets.bottom);

  const q = useQuery({ queryKey: COMMUNITY_KEY, queryFn: fetchCommunity, staleTime: 60_000 });
  const d = q.data ?? null;
  /* 🆕 T947 — أشخاصُ الخطّ لمحةٌ لملفّاتهم (`profileData.notePeople`): ملفٌّ يُفتح من هنا يرسم صورتَه واسمَه قبل أن يصل */
  useEffect(() => {
    if (d) notePeople(d.feed.rows.map((r) => (r.kind === "news" ? null : r.item.person)));
  }, [d]);

  /* `community.open`: من التركيب إلى أوّل رسمٍ فيه حمولة — و`cached` يفصل الكاشَ المحفوظ عن الشبكة (نهجُ الرئيسيّة) */
  const [[endOpen, openedCached]] = useState(() => {
    coldStartVoid();
    const cached = qc.getQueryData(COMMUNITY_KEY) ? 1 : 0;
    return [span("community.open", { cached }), cached] as const;
  });
  const opened = useRef(false);
  useEffect(() => {
    if (!d || opened.current) return;
    opened.current = true;
    /* 🆕 PF-05 — من الشبكة: `rtt` و`srv` (نهجُ `title.open`)؛ من الكاش لا رحلةَ تخصّه */
    afterPaint(() => endOpen((openedCached ? null : takeNetOf(COMMUNITY_NET)) ?? undefined));
  }, [d, endOpen, openedCached]);
  useFocusEffect(useCallback(() => tabLanded("people"), []));
  useRefetchOnFocus(["community"]);

  /* ——— M2: الأفعال ——— */
  const toastHost = useRef<ToastHostRef>(null);
  /* D-1326 — النغمةُ تُعلَن حيث يُعرف المعنى: نجاحٌ أخضر · معلومةٌ محايدة · والغائبُ خطأٌ كما كان */
  const say = useCallback((text: string, tone?: ToastTone) => toastHost.current?.say(text, undefined, undefined, tone), []);
  const acts = useCommunityActs(d, t, say);
  const [composing, setComposing] = useState<CommunityPostRow | null>(null);
  const [tools, setTools] = useState(false);
  const share = useCallback((path: string, title: string) => {
    const url = `${CONFIG.apiBase}${path}`;
    /* 🆕 T626 — يُعاد الوعدُ: اللوحُ يُغلق بعد أن تُغلق ورقةُ النظام (آيفون). وإغلاقُ الورقة ليس خطأً؛ الرفضُ يُقال بدل أن يُبلع */
    /* 🆕 T976 — كلُّ مشاركة رابطٍ هنا من داخل المعاينة الآن، وهي تكتب الخطأَ فيها (إشعارُ الشاشة تغطّيه المعاينة) — فالرفضُ يُعاد لا يُبلع */
    return shareLink(title, url).then(() => undefined);
  }, []);
  /* 🆕 T976 — ذيلُ البطاقة (غرفةٌ · خبرٌ · رأي) يعاين بطاقةَ رابطه أوّلاً (أحمد ١٢ ديسمبر «اي موقع فيه مشاركة لازم يكون فيه معاينة») —
     كان يشارك مباشرةً ويبلع الرفض (المراجع) */
  const [linkShare, setLinkShare] = useState<{ name: string; url: string; og: string } | null>(null);
  /* الرابطُ القصير كأخواته (`shortPath`) حيث له بابٌ قصير؛ والبطاقةُ من المسار الأصليّ (المراجع). غرفُ النقاش والأخبار لا تُختصر
     فتُرسم صورتُها بلغة جهاز المستلم */
  const cardShare = useCallback(
    (path: string, title: string) => setLinkShare({ name: title, url: `${CONFIG.apiBase}${shortPath(path, { lang: locale })}`, og: ogOfSharePath(path) }),
    [locale],
  );
  /* 🆕 T887 — ذيلُ مراجعة حلقتي يشارك الحلقةَ لا العمل (القائمةُ ⋯ تفعل الشيءَ نفسَه في `FeedMenu`).
     🆕 T917 (أحمد ١١ ديسمبر «س٤٠ أ») — يفتح ورقةَ الخطوتين نفسَها: «مشاركة رابط» أم «تصدير صورة» ثمّ «كاملة» أم «التقييم فقط» */
  const [epShare, setEpShare] = useState<CommunityPostRow | null>(null);
  const shareEpCard = useCallback((row: CommunityPostRow) => {
    if (row.kind !== "comment" || row.item.epSeason == null || row.item.epEpisode == null) return;
    setEpShare(row);
  }, []);
  /* 🆕 D-1448 — ورقةُ ⋯ في زاوية البطاقة */
  /* 🆕 D-1626 — ومعه مكانُ النقاط: القائمةُ تنسدل منها */
  const [menuRow, setMenuRow] = useState<{ row: CommunityPostRow; anchor: Anchor } | null>(null);
  const openMenu = useCallback((row: CommunityPostRow, anchor: Anchor) => setMenuRow({ row, anchor }), []);
  /* 🆕 T807 — «تعليق» على مراجعة حلقةٍ يفتح خيطَها وحقلُ الردّ مفتوح: لا صفحةَ أخرى تُرى فيها ردودُها (بطاقتُها تفتح الحلقة)،
     فالردُّ من الخطّ وحدَه كان سيُرسل إلى مكانٍ لا يُرى */
  const comment = useCallback(
    (row: CommunityPostRow) => {
      if (row.kind === "comment" && isEpReview(row)) {
        const a = row.item;
        /* الخيطُ يُطلب مع الضغطة لا بعد تركيب الشاشة — كبقيّة أبواب النقاش (`warm`) */
        warm({ t: "review", kind: "tv", id: a.tmdb_id, user: a.person.id, s: a.epSeason as number, e: a.epEpisode as number });
        router.push({ pathname: "/review/[kind]/[id]/[user]", params: { kind: "tv", id: String(a.tmdb_id), user: a.person.id, s: String(a.epSeason), e: String(a.epEpisode), compose: "1", from: "community" } });
        return;
      }
      setComposing(row);
    },
    [router],
  );
  const cardActs: CardActs = useMemo(
    () => ({ like: acts.like, signedIn: acts.signedIn, meId: acts.meId, comment, share: cardShare, shareEpCard, menu: openMenu }),
    [acts.like, acts.signedIn, acts.meId, comment, cardShare, shareEpCard, openMenu],
  );

  /* التبويباتُ الظاهرةُ بترتيبك، والمفتوحُ أوّلاً من تفضيلك (D-1171) — ما لم يكن للشاشة تبويبٌ تذكره */
  const order: Tab[] = useMemo(() => {
    const v = (d?.tabs.visible ?? []).filter((k): k is Tab => (ALL_TABS as string[]).includes(k));
    return v.length ? v : ALL_TABS;
  }, [d]);
  const [tab, setTab] = useState<Tab>(memory.tab ?? "activity");
  const chose = useRef(memory.tab !== null);
  useEffect(() => {
    if (!d || chose.current) return;
    chose.current = true;
    setTab(d.tabs.initial);
  }, [d]);
  useEffect(() => {
    if (!order.includes(tab)) setTab(order[0]);
  }, [order, tab]);
  const goTab = useCallback((next: Tab) => {
    chose.current = true;
    memory.tab = next;
    setTab(next);
  }, []);
  /* 🆕 T715 — بابٌ إلى تبويبٍ بعينه (`/community?tab=people`): صفُّ «أوائل الأسبوع» في «المكافآت» يفتح الأعضاءَ حيث الترتيب */
  const entry = useLocalSearchParams<{ tab?: string }>().tab;
  useEffect(() => {
    if (!entry) return;
    if ((ALL_TABS as string[]).includes(entry)) goTab(entry as Tab);
    /* يُمحى بعد قراءته فيعمل البابُ نفسُه في المرّة الثانية (المراجعة) */
    router.setParams({ tab: undefined });
  }, [entry, goTab, router]);
  /* M1-fix — الخطُّ يُضيء وجهةَ السحب لحظةَ رفع الإصبع (`onAim`)، والقلبُ بعد الطيران */
  /* D-1541 — وجهةٌ أحدثُ لا يمسحها سحبٌ أقدمُ استقرّ بعدها (`useTabAim`) */
  const [aim, setAim] = useTabAim<Tab>(tab);
  const lit = aim ?? tab;
  /* 🆕 T628 — خطُّ التبويب يمشي مع اللوح كمنصّة X (`useTabTrack`) */
  const tabTrack = useTabTrack(order.length, order.indexOf(tab));
  const [all, setAllState] = useState<BoardSection | null>(memory.all);
  const setAll = useCallback((s: BoardSection | null) => {
    memory.all = s;
    setAllState(s);
  }, []);

  /* ——— الملاحة ——— */
  const back = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace("/web");
  }, [router]);
  const { switchTo, bootBack } = useBootRoot();
  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== "android") return;
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        /* «عرض الكل» طبقةٌ داخل التبويب: الرجوعُ يطويها أوّلاً (بابُ الرجوع النصّيّ في الويب) */
        if (tab === "people" && memory.all) {
          setAll(null);
          return true;
        }
        if (bootBack("/community")) return true;
        back();
        return true;
      });
      return () => sub.remove();
    }, [back, bootBack, tab, setAll]),
  );
  const [leaving, setLeaving] = useState(false);
  const doors: CardDoors = useMemo(
    () => ({
      onTitle: (kind, id) => {
        if (tabSwipeBlocksPress()) return; // D-1497 — لا يُفتح ما تحت إصبعٍ أنهى سحبةً بين التبويبات
        router.push({ pathname: "/title/[kind]/[id]", params: { kind, id: String(id), from: "community" } });
      },
      onList: (id) => {
        if (tabSwipeBlocksPress()) return;
        router.push({ pathname: "/list/[id]", params: { id, from: "community" } });
      },
      onWeb: (path) => {
        if (tabSwipeBlocksPress()) return;
        /* 🆕 11-N · N1 — ملفُّ الشخص أصليٌّ: رابطُه لا يفتح الويب (`member/open.ts`) */
        { const who = profileHandleOf(path); if (who) return openProfile(router, who, "community"); }
        /* 🆕 M3 — الغرفةُ والمنشورُ والرأيُ أصليّةٌ الآن؛ الملفُّ `/u/…` وحدَه يبقى باباً ويبيّاً */
        if (openThreadPath(router, path, "community")) return;
        if (leaving) return;
        setLeaving(true);
        void shell.open(path, { returnTo: "community" }).then((layered) => {
          setLeaving(false);
          /* 🆕 K3b — ظهرت طبقةً ⇒ هذه الشاشةُ تبقى تحتها كما هي (لا نزعَ ولا بناء) */
          if (!layered) back();
        });
      },
    }),
    [router, leaving, back],
  );

  /* ——— الكسوة ——— */
  const chrome = useChromeHide();
  const [topH, setTopH] = useState(insets.top + HEADER_H + 46);
  /* 🆕 D-1448 — زرُّ القلم العائم للعضو: مسافةٌ تحت آخر بطاقةٍ بقدره فلا يغطّي ذيلَها */
  const canPost = !!d?.viewer.signed_in;
  const bottomPad = navH + 24 + (canPost && tab !== "people" ? 72 : 0);
  const { reveal } = chrome;
  useEffect(() => {
    reveal();
  }, [tab, all, reveal]);

  const label = (k: Tab) => (k === "activity" ? t.communityTabMine : k === "talk" ? t.communityTabWorks : t.communityTabPeople);
  /* 🆕 T624 — شكلُ المجتمع على الجهاز (مفتاحا الأدوات) */
  const layout = useSyncExternalStore(subscribeLayout, communityLayout);
  /* 🆕 T624 (أحمد ٢٨ نوفمبر: «رجّع النشاط مثل السابق») — «النشاط» باسمه الثابت وشريطُه فوق الخطّ؛ ومن أخفى الشريطَ من الأدوات صار اسمُ
     التبويب اختيارَه «لك ⌄ / من أتابعهم ⌄» (خيارُ «أ» في م٢٤، T620). و«نقاش ⌄» على حاله («ممتاز لا تعدّل فيه») */
  const feedName = (p: CommunityPrefs) => (p.strangers ? t.feedTabForYou : t.feedTabFollowing);
  const barLabel = (k: Tab) => (k === "activity" && layout.bar_hidden && d?.prefs ? feedName(d.prefs) : label(k));
  const [tabMenu, setTabMenu] = useState<{ k: Tab; anchor: Anchor } | null>(null);
  const tabDoors = useRef<Partial<Record<Tab, ViewInstance | null>>>({});
  /* صفوفُ اختيارٍ بوصفة قائمة «السينما» (T512): الصحُّ على المختار وحدَه وخانتُه فارغةٌ في غيره. والكتابةُ حين يتغيّر شيءٌ فقط */
  const tabMenuRows = (k: Tab, p: CommunityPrefs): DropRow[] => {
    const pick = (row: Omit<DropRow, "onPress" | "tone">, on: boolean, patch: CommunityPrefsBody | null): DropRow => ({
      ...row,
      icon: on ? "check" : undefined,
      tone: "accent",
      selected: on,
      onPress: () => {
        setTabMenu(null);
        if (patch) onPrefs(patch);
      },
    });
    if (k === "activity") {
      /* T624 — الشريطُ مخفيّاً: «لك» و«من أتابعهم» وحدهما (T636: «لك» بالأحدث مدفوعاً بالتفاعل، و«من أتابعهم» بالأحدث — `feedSort`) */
      return [
        pick({ key: "foryou", label: t.feedTabForYou }, p.strangers, p.strangers ? null : { strangers: true }),
        pick({ key: "following", label: t.feedTabFollowing }, !p.strangers, p.strangers ? { strangers: false } : null),
      ];
    }
    /* س٦٩ — «أعمالي ⌄ / الرائجة» والترتيبُ بالتفاعل في الاثنين (أحمد: «و الترتيب حسب التفاعل») */
    const want = (followed: boolean) => (p.talk_followed === followed && p.talk_sort === "active" ? null : { talk_followed: followed, talk_sort: "active" as const });
    /* T621 (س٧٤ «أ») — صفُّ البحث خرج من القائمة: النقاشاتُ تُبحث من «بحث» في الشريط السفليّ (تبويبُ «نقاشات») */
    return [
      pick({ key: "mine", label: t.talkScopeMine }, p.talk_followed, want(true)),
      pick({ key: "trending", label: t.talkScopeTrending }, !p.talk_followed, want(false)),
    ];
  };

  /* ——— M2: ورقةُ الأدوات — تفاؤليّةٌ في الكاش ثمّ `me/prefs/*` (كوكيزُ الويب نفسُها)، ثمّ يُعاد الخطّ كـ`router.refresh()` ——— */
  const patchPrefs = useCallback(
    (fn: (p: CommunityPrefs) => CommunityPrefs, extra?: (d: CommunityPayload, p: CommunityPrefs) => Partial<CommunityPayload>) =>
      qc.setQueryData<CommunityPayload>(COMMUNITY_KEY, (prev) => {
        if (!prev?.prefs) return prev;
        const p = fn(prev.prefs);
        return { ...prev, prefs: p, ...(extra ? extra(prev, p) : {}) };
      }),
    [qc],
  );
  const savePrefs = useCallback(
    async (path: string, body: unknown, undo: CommunityPrefs | null, refetch: boolean) => {
      try {
        const r = await write<{ ok?: boolean; needsPlus?: true }>(path, body);
        if (r && r.needsPlus) {
          if (undo) patchPrefs(() => undo);
          doors.onWeb("/plus");
          return;
        }
        if (refetch) void qc.invalidateQueries({ queryKey: COMMUNITY_KEY, exact: true });
      } catch (e) {
        if (undo) patchPrefs(() => undo);
        /* D-1461 — التراجعُ يعود بالجهاز معه، فلا يبقى محفوظاً ما لم يُرَ */
        if (undo) rememberFeedChoice(undo);
        say(errorText(t, e));
      }
    },
    [qc, patchPrefs, doors, say, t],
  );
  const onPrefs = useCallback(
    (patch: CommunityPrefsBody) => {
      haptic.pick();
      const undo = d?.prefs ?? null;
      patchPrefs((p) => ({ ...p, ...patch }));
      rememberFeedChoice(patch);
      /* 🆕 D-1228 — الشرائحُ والترتيبُ (الخطّ والنقاشات) تُرسم في اليد: الكتابةُ تحفظ التفضيلَ ولا تعيد الجلب — إلّا الترجمة
         (نصوصٌ من الخادم)، أو ردٌّ بلا شرائح الخطّ */
      const local = !("translate" in patch) && (("strangers" in patch || "sort" in patch) ? !!d?.feed.variants : true);
      void savePrefs("/api/v1/me/prefs/community", patch, undo, !local);
    },
    [d, patchPrefs, savePrefs],
  );
  const toolsOn = toolsOnFor(lit, d?.prefs ?? null);

  return (
    <View style={{ flex: 1, backgroundColor: tokens.bg }}>
      {/* 🆕 T708 — تدرّجُ «صمّم لونك» خلف المحتوى (`PageWash`) */}
      <PageWash />
      <ChromeTop
        hidden={chrome.hidden}
        lift={topH}
        onLayout={(e) => setTopH(Math.round(e.nativeEvent.layout.height))}
        style={{ position: "absolute", top: 0, left: 0, right: 0, zIndex: 2, paddingTop: insets.top, backgroundColor: tokens.bg }}
      >
        {/* 🆕 T708 — والرأسُ يحمل التدرّجَ نفسَه مقصوصاً فلا يقطعه بلون الأرض */}
        <PageWash clip />
        <View style={{ height: HEADER_H, borderBottomWidth: 1, borderBottomColor: tokens.border, alignItems: "center", justifyContent: "center" }}>
          <Text size={15} weight="700">{t.peopleTitle}</Text>
          {/* 🆕 D-1569 — صورةُ الحساب في البداية كالرئيسيّة، وشعارُ Loopz في الطرف، والجرسُ في الرئيسيّة وحدَها (أحمد ٢٩ أكتوبر)
              🆕 T362 — **وزرُّ الرسائل بجانب الشعار هنا** (أحمد ١٠ نوفمبر «١أ وتبقى فالرئيسية ايضا»)
              ↪️ T608 (q58 — لقطةُ أحمد ٢٨ نوفمبر: «احذف علامة البحث من فوق موجودة تحت») — سقط زرُّ البحث من رأس «الأعضاء»: «بحث» في الشريط السفليّ */}
          <HeaderEdges
            from="community"
            messages
          />
        </View>
        {/* 🆕 D-1237 — زرُّ الأدوات في طرف شريط التبويبات كما في «المكتبة» و«اكتشف» (D-1009) لا في الرأس (طلبُ أحمد
            بلقطتين، ٣ أكتوبر): ثلاثةُ جذورٍ بمكانين للزرّ نفسِه عيبٌ (القاعدة ٣). الهندسةُ هندسةُ المكتبة حرفاً. */}
        <View style={{ flexDirection: "row", alignItems: "stretch", borderBottomWidth: 1, borderBottomColor: tokens.divider, paddingHorizontal: PAGE_PAD }}>
          {order.map((k, i) => {
            const on = k === lit;
            /* T620 — التبويبُ المفتوحُ (النشاط · نقاش) يفتح قائمتَه بضغطةٍ ثانية؛ غيرُ المفتوح ينتقل إليه كما كان */
            const menu = on && !!d?.prefs && ((k === "activity" && layout.bar_hidden) || k === "talk");
            return (
              <Pressable
                key={k}
                ref={(n) => {
                  tabDoors.current[k] = n;
                }}
                onPress={() => (menu ? measureAnchor(tabDoors.current[k] ?? null, (anchor) => setTabMenu({ k, anchor })) : goTab(k))}
                onLayout={tabTrack.onTabLayout(i)}
                accessibilityRole="tab"
                accessibilityState={menu ? { selected: on, expanded: tabMenu?.k === k } : { selected: on }}
                style={{ flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, paddingVertical: 12, borderBottomWidth: 2, borderBottomColor: on && !tabTrack.ready ? tokens.accent : "transparent" }}
              >
                <Text size={14} weight={on ? "700" : "600"} color={on ? tokens.fg : tokens.muted} numberOfLines={1} style={{ flexShrink: 1 }}>{barLabel(k)}</Text>
                {menu ? <Icon name="chevron-down-bold" size={12} color={tokens.accent} /> : null}
              </Pressable>
            );
          })}
          {d?.prefs ? (
            /* زرُّ الأدوات (`FilterIconButton`) — **بلا رقمٍ ولا نقطة** في المجتمع (D-554/D-592)، والحالةُ في لون الرمز وحدَه */
            <Pressable
              onPress={() => setTools(true)}
              hitSlop={controlSize.filterSlop}
              accessibilityRole="button"
              accessibilityLabel={t.communityToolsTitle}
              accessibilityState={{ expanded: tools }}
              style={{ alignSelf: "center", marginBottom: 4, width: controlSize.filterBtn, height: controlSize.filterBtn, borderRadius: controlSize.filterBtn / 2, borderWidth: 1, borderColor: tokens.border, alignItems: "center", justifyContent: "center", marginStart: 8 }}
            >
              <Icon name="sliders" size={controlSize.filterIcon} color={toolsOn > 0 ? tokens.fg : tokens.muted} />
            </Pressable>
          ) : (
            /* مكانُ الزرّ محجوزٌ قبل وصول التفضيلات: التبويباتُ لا تقفز حين يظهر */
            <View style={{ width: controlSize.filterBtn, marginStart: 8 }} />
          )}
          {tabTrack.underline(tokens.accent)}
        </View>
      </ChromeTop>

      {!d ? (
        <View style={{ flex: 1, paddingTop: topH + 12, paddingHorizontal: PAGE_PAD, gap: 12 }}>
          {q.isError ? (
            <View style={{ alignItems: "center", gap: 12, paddingTop: 40 }}>
              <Text muted style={{ textAlign: "center" }}>{t.apiInternal}</Text>
              <Button label={t.errorRetry} onPress={() => void q.refetch()} />
            </View>
          ) : (
            [0, 1, 2, 3].map((i) => <View key={i} style={{ height: 120, borderRadius: radius.card, backgroundColor: tokens.surface2 }} />)
          )}
        </View>
      ) : (
        <TabSlide
          order={order}
          tab={tab}
          onTab={goTab}
          onAim={setAim}
          progress={tabTrack.progress}
          perfScreen="community"
          /* 🆕 D-1598 — **ما زرتَه يبقى مركَّباً** (تسجيلُ أحمد ٣٠ أكتوبر: «ثقلٌ من النقاش إلى النشاط … ما يجي إلّا إذا مرّيت الأعضاء»).
             حدُّ الألواح الثلاثة (K2) كان ينزع «النشاط» حين تقف على «الأعضاء» (بعيدٌ بلوحين) — فالعودةُ إليه تبنيه من الصفر تحت الإصبع:
             `tab.arm` للنشاط من الصفر ٤٢ مرّةً في أسبوعين، الوسيطُ ٨٣ms و٩٠٪ ≤ ١٦٦ms (≈ عشرةُ إطاراتٍ تسقط). التبويباتُ ثلاثةٌ من حمولةٍ
             واحدة، فإبقاؤها لا يجلب شيئاً — ثمنُه ذاكرةُ الخطّ وأنت في «الأعضاء» وحدَه (`keepVisited` نفسُه في «اكتشف»، D-1540) */
          keepVisited
          render={(k) => (
            <Pane k={k} d={d} doors={doors} acts={acts} cardActs={cardActs} live={tab === k} topPad={topH} bottomPad={bottomPad} onScroll={chrome.onScroll} all={all} onAll={setAll} onPrefs={onPrefs} tabs={order} onTab={goTab} chromeHidden={chrome.hidden} barHidden={layout.bar_hidden} generalHidden={layout.general_hidden} />
          )}
        />
      )}

      <DockLink
        k="people"
        hidden={chrome.hidden}
        locked={!!leaving}
        onGo={(k) => {
          if (k === "people") {
            if (tab === "people" && all) setAll(null);
            return;
          }
          if (k === "library") return switchTo("/library");
          if (k === "news") return switchTo("/discover");
          if (k === "search") return switchTo("/search");
          switchTo("/home");
        }}
      />
      {leaving ? (
        <View pointerEvents="auto" style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0, alignItems: "center", justifyContent: "center" }}>
          <ActivityIndicator color={tokens.accent} />
        </View>
      ) : null}
      {composing ? (
        <Composer
          title={t.actionComment}
          hint={composing.kind === "news" ? `Loopz · ${composing.item.title}` : `${displayNameOf(composing.item.person, t.anonymousUser)} · ${composing.item.title ?? ""}`}
          onSend={(draft) => acts.reply(composing, draft.body)}
          onClose={() => setComposing(null)}
        />
      ) : null}
      {/* 🆕 T602 (q27) — **لا زرَّ عائماً فوق المحتوى في «الأعضاء»**: «ابحث عن عضو» صار أيقونةً في الرأس بجانب الرسائل
          (كان يغطّي بطاقةَ المراجعة الأخيرة). والقلمُ في «النشاط» و«النقاشات» باقٍ لأنّه فعلُ الصفحة الأوّل (D-1448) */}
      {tab === "people" ? null : canPost ? (
        /* 🆕 D-1448 — «بوست جديد» (لقطةُ أحمد الرابعة): القلمُ فوق شريط التبويب، بالزرّ العائم الواحد (`FloatButton`) */
        <FloatButton icon="edit" label={t.newPostTitle} showLabel={false} onPress={() => router.push("/new-post")} style={{ bottom: navH + 16 }} hidden={chrome.hidden} drop={navH + 16 + 48 + 8} />
      ) : null}
      {epShare && epShare.kind === "comment" && epShare.item.epSeason != null && epShare.item.epEpisode != null ? (() => {
        const a = epShare.item;
        const path = episodeReviewPath(a.tmdb_id, a.person.id, a.epSeason as number, a.epEpisode as number);
        const own = acts.meId && a.person.id === acts.meId ? { id: a.tmdb_id, season: a.epSeason as number, episode: a.epEpisode as number } : null;
        return (
          <ReviewShareSheet
            onClose={() => setEpShare(null)}
            choose={!!a.review?.trim() && !a.hasSpoiler}
            /* 🆕 T976 — شاشةُ المعاينة بالمقاسات الأربعة */
            source={{ path, title: a.title ?? "", own }}
            onImage={(ratingOnly) =>
              shareReviewImage(path, ratingOnly, a.title ?? "", own)
                .then(() => setEpShare(null))
                .catch(() => say(t.shareFailed, "error"))
            }
            onLink={(ratingOnly) => {
              const out = shortPath(ratingOnly ? ratingOnlyPath(path) : path, { author: a.person.username ?? null, lang: locale });
              return share(out, a.title ?? "");
            }}
          />
        );
      })() : null}
      {menuRow && menuRow.row.kind !== "talk" ? (
        <FeedMenu
          row={menuRow.row}
          anchor={menuRow.anchor}
          meId={acts.meId}
          doors={doors}
          onShare={share}
          onClose={() => setMenuRow(null)}
          onDeleted={() => {
            setMenuRow(null);
            say(t.postDeleted, "success");
            void qc.invalidateQueries({ queryKey: COMMUNITY_KEY });
          }}
          onReported={() => say(t.reportDone, "success")}
          onError={(e) => {
            setMenuRow(null);
            say(errorText(t, e));
          }}
        />
      ) : null}
      {tabMenu && d?.prefs ? (
        <DropMenu anchor={tabMenu.anchor} onClose={() => setTabMenu(null)} rows={tabMenuRows(tabMenu.k, d.prefs)} />
      ) : null}
      {tools && d?.prefs ? (
        <CommunityTools
          tab={lit}
          tabTitle={label(lit)}
          prefs={d.prefs}
          onPrefs={onPrefs}
          onMessage={() => {
            setTools(false);
            /* 🆕 11-M · M4 — «راسل صديقاً» يفتح «الرسائل» الأصليّة فوق المجتمع، والرجوعُ إليه */
            router.push({ pathname: "/messages", params: { from: "community" } });
          }}
          onClose={() => setTools(false)}
          layout={layout}
          onLayout={rememberLayout}
        />
      ) : null}
      {linkShare ? <LinkSharePreview {...linkShare} onClose={() => setLinkShare(null)} /> : null}
      <ToastHost hostRef={toastHost} bottom={navH + 16 + (canPost ? 68 : 0)} />
    </View>
  );
}

/**
 * 🆕 D-1201/D-1207 — **شريطُ النشاط فوق الخطّ** «من أتابعهم · الكل» و«الأحدث ⌄» — عاد بكلمة أحمد (٢٨ نوفمبر: «رجّع النشاط مثل السابق»)،
 * ويُخفى من الأدوات (`bar_hidden`). «أعمالي · الكل» في النقاش لا يعود: «نقاش ⌄» على حاله («ممتاز لا تعدّل فيه»).
 */
function FeedHead({ mine, sort, quiet, onPrefs }: { mine: boolean; sort: TalkSort; quiet: boolean; onPrefs: (patch: CommunityPrefsBody) => void }) {
  const { t, tokens } = useApp();
  return (
    <View style={{ marginBottom: 12 }}>
      {/* D-1234 — صفٌّ واحد: الشريحتان في البداية والترتيبُ في الطرف والخطُّ تحتهما؛ `flexWrap` ينزل بالترتيب سطراً إن ضاق */}
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", columnGap: 12, rowGap: 8, borderBottomWidth: 1, borderBottomColor: tokens.divider }}>
        {/* D-1493 — «من أتابعهم» أوّلاً ثمّ «الكل»؛ «ت٥أ»: عائلةُ المقسّم بلا خطِّها (`bare`) فيجلس الأصفرُ على خطِّ الصفّ */}
        <Segmented
          bare
          items={[
            { id: "mine", label: t.feedScopeFollowing },
            { id: "all", label: t.allWord },
          ]}
          value={mine ? "mine" : "all"}
          onChange={(v) => (v === "mine" ? (mine ? undefined : onPrefs({ strangers: false })) : mine ? onPrefs({ strangers: true }) : undefined)}
        />
        <View style={{ paddingBottom: 6 }}>
          <SortCycle
            label={t.talkSortAria}
            value={sort}
            onChange={(k) => onPrefs({ sort: k === "active" ? "smart" : "latest" })}
            options={[
              { key: "latest", label: t.talkSortLatest },
              { key: "active", label: t.talkSortActive },
            ]}
          />
        </View>
      </View>
      {/* D-1207 — شهرٌ بلا تفاعل: «الأكثر تفاعلاً» صار «الأحدث» ويُقال ذلك (يختفي بأوّل تفاعل) */}
      {quiet ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingTop: 8 }}>
          <Icon name="info" size={14} color={tokens.muted} />
          <Text size={12} muted style={{ flex: 1 }}>{t.activeQuietHint}</Text>
        </View>
      ) : null}
    </View>
  );
}

/**
 * 🆕 T636 (q90 — أحمد ٢٩ نوفمبر: «كلمة بارز اليوم حطها يمين الوقت وما تكون دائماً فوق … وعادي تظهر عدّة مراجعات بارزة») —
 * **ينقض رأسَ T620 المثبّت**: كلُّ منشورٍ في يوم الخطّ الأخير بثلاثة تفاعلاتٍ فأكثر (إعجاباتٌ + ردود) يحمل وسمَ «الأبرز اليوم»
 * بجوار وقته، في موضعه من الخطّ. اليومُ يُقاس من أحدث صفٍّ في الخطّ لا من ساعة الجهاز (الرسمُ لا يقرأ الوقت — قاعدةُ النقاء).
 */
const TOP_TODAY_MIN = 3;
function rowAt(r: Exclude<CommunityFeedRow, { kind: "ratings" }>): number {
  return Date.parse(r.kind === "comment" ? r.item.updated_at : r.kind === "news" ? r.item.published_at : r.item.created_at) || 0;
}
/** العدّان كما يرسمهما ذيلُ البطاقة نفسُها (`likeOf`): رأيُ القائمة من `list_social`، وغيرُه من الصفّ — فلا يختلف الوسمُ عن العدّ تحته */
function heatOf(r: Exclude<CommunityFeedRow, { kind: "ratings" }>): { likes: number; replies: number } {
  return { likes: likeOf(r).likes, replies: r.kind === "comment" && r.item.listId ? (r.list_social?.replies ?? 0) : r.replies };
}
function hotKeysOf(rows: readonly CommunityFeedRow[]): ReadonlySet<string> {
  const real = rows.filter((r): r is Exclude<CommunityFeedRow, { kind: "ratings" }> => r.kind !== "ratings");
  const out = new Set<string>();
  if (!real.length) return out;
  const since = Math.max(...real.map(rowAt)) - 86_400_000;
  for (const r of real) {
    if (rowAt(r) < since) continue;
    const { likes, replies } = heatOf(r);
    if (likes + replies >= TOP_TODAY_MIN) out.add(r.key);
  }
  return out;
}

type PaneProps = {
  k: Tab;
  d: CommunityPayload;
  doors: CardDoors;
  acts: CommunityActs;
  cardActs: CardActs;
  /** اللوحُ المفتوح — المشاهداتُ تُعدّ فيه وحدَه (الجارُ المسخَّن خارج الشاشة) */
  live: boolean;
  topPad: number;
  bottomPad: number;
  onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
  all: BoardSection | null;
  onAll: (s: BoardSection | null) => void;
  /** 🆕 D-1201 — شريحتا «النقاشات» وترتيبُها تفضيلاتٌ تُكتب كأخواتها (`/me/prefs/community`) */
  onPrefs: (patch: CommunityPrefsBody) => void;
  /** 🆕 T624 — شكلُ المجتمع (الأدوات): الشريطُ فوق النشاط مخفيّ، و«النقاش العام» مخفيّ */
  barHidden: boolean;
  generalHidden: boolean;
  /** 🆕 T750 — أبوابُ العمود الجانبيّ في «لك» (iPad أفقيّاً): التبويباتُ الظاهرة، والانتقالُ إليها */
  tabs: readonly Tab[];
  onTab: (k: Tab) => void;
  /** حالُ الرأس المختبئ — العمودُ الجانبيُّ يصعد معه فلا يبقى فوقه شريطٌ فارغ */
  chromeHidden: ChromeHidden;
};

/** لوحُ تبويب — كلُّ ما يخصّ تبويباً واحداً هنا ليرسم `TabSlide` لوحين جنباً إلى جنب في أثناء السحب.
 *  🆕 D-1598 — **`memo`**: الشاشةُ تُعاد رسمتُها مع كلِّ سحبة (إضاءةُ الوجهة `aim` لحظةَ رفع الإصبع، ثمّ مسحُها) — وبلا `memo` كانت
 *  الألواحُ المركَّبةُ كلُّها (الخطُّ بقائمته معها) تُعاد معها والطيرانُ جارٍ. خصائصُه ثابتةٌ (`useMemo`/`useCallback`)، فلا يُعاد إلّا
 *  اللوحُ الذي تبدّل `live` له أو بياناتُه */
const Pane = React.memo(function Pane({ k, d, doors, acts, cardActs, live, topPad, bottomPad, onScroll, all, onAll, onPrefs, barHidden, generalHidden, tabs, onTab, chromeHidden }: PaneProps) {
  const lay = useLayout();
  const side = lay.tier === "tabletLandscape" && k === "activity";
  const { t, tokens, locale } = useApp();
  const refresh = usePullRefresh([COMMUNITY_KEY], topPad);
  const views = useViewCounter(live && k === "activity" && acts.signedIn);
  const roomPin: RoomPin = useMemo(() => ({ admin: acts.admin, readOnly: !acts.signedIn, onPin: acts.pin }), [acts.admin, acts.signedIn, acts.pin]);
  /* 🆕 D-1201 — **الشريحةُ والترتيبُ في اليد** (بلا جلب): الخادمُ يرسل الغرفَ كلَّها وكلٌّ يحمل `mine`، والترتيبُ `sortTalkRooms`
     نفسُها التي يرتّب بها الويب — فالضغطةُ تُرى في الإطار نفسِه، والكتابةُ تلحقها. الزائرُ بلا تفضيلات: الغرفُ كما أرسلها الخادم. */
  const talkPrefs = d.prefs;
  /* 🆕 R56 — **«أعمالي» بقسمين** (أحمد ٢١ أكتوبر «١ أ»: لا شريحةَ ثالثة): «يعرض الآن» — غرفُ مكتبتي التي عليها الشارة —
     ثمّ «مكتبتي»: بقيّةُ غرفها وأعمالُها التي لا غرفةَ لها بعد (الأحدثُ إضافةً). كلُّ قسمٍ بالتفاعل (T620)، و🔍 أوّلُ قائمة «نقاش ⌄» */
  /* 🆕 D-1596 — **«٠ مشاركة» لا يُرسم في القائمة** (أحمد ٣٠ أكتوبر «٣ أ»): غرفةٌ بلا مشاركةٍ ولا نشرةٍ ولا تثبيتٍ تُفتح من 🔍
     وصفحة العمل، لا تزحم القائمة. الخادمُ لم يعد يرسل غرفَ المكتبة الفارغة؛ وهذا يُسقط ما بقي منها في حمولةٍ محفوظةٍ أقدم */
  const liveRooms = useMemo(() => d.rooms.filter((r) => r.posts > 0 || !!r.bulletin_line || r.pin > 0), [d.rooms]);
  const talkRooms = useMemo(() => {
    const allWorthy = (r: CommunityPayload["rooms"][number]) => r.posts > 0 || (!!r.airing && !r.airing.pause);
    if (!talkPrefs) return liveRooms.filter(allWorthy);
    /* 🆕 T620 (س٦٩ — أحمد: «و الترتيب حسب التفاعل») — الترتيبُ بالتفاعل دائماً: «الأحدث ⌄» خرج من الرأس، والتفضيلُ القديمُ لا يُقرأ */
    const sort: TalkSort = "active";
    /* 🆕 D-1603 — **«الكل»: ما يُعرض الآن أو ما عليه كلام** (أحمد ٣٠ أكتوبر: «خلي فقط الايرينغ ناو و اللي عليها تفاعل، لا تخلي
       شيء بوستاته 0 موجود الا اذا كان ايرينغ ناو»): النشرةُ وحدَها والتثبيتُ وحدَه لا يُبقيان غرفةً صامتة، و«On break» ليست «يعرض الآن».
       «أعمالي» على حالها */
    if (!talkPrefs.talk_followed) return sortTalkRooms(liveRooms.filter(allWorthy), sort, (r) => r.pin);
    return sortTalkRooms(liveRooms.filter((r) => r.mine), sort, (r) => r.pin);
  }, [liveRooms, talkPrefs]);
  type TalkItem =
    | { kind: "head"; key: string; label: string; count: number }
    | { kind: "room"; key: string; room: CommunityPayload["rooms"][number]; general?: boolean };
  const talkItems = useMemo((): TalkItem[] => {
    const asRoom = (r: CommunityPayload["rooms"][number]): TalkItem => ({ kind: "room", key: `${r.mediaType}-${r.tmdbId}`, room: r });
    /* 🆕 T624 (س٦٥ «ب» — أحمد ٢٨ نوفمبر: «صفحة النقاش العام رجّعها») — «النقاش العام» أوّلُ بطاقةٍ في الشريحتين كما كان (R58)،
       ولمن لا يريدها مفتاحٌ في الأدوات (`general_hidden`) */
    const g = generalHidden ? null : d.general_room;
    const general: TalkItem[] = g
      ? [{ kind: "room", key: "general-0", general: true, room: { tmdbId: 0, mediaType: "movie", title: null, posterPath: null, backdropPath: null, posts: g.posts, postsWeek: 0, postsMonth: 0, likesMonth: 0, lastPostAt: g.last_at, lastAt: g.last_at ?? "", faces: g.faces, bulletin: null, bulletin_line: null, episode_line: null, pin: 2, mine: false, airing: null } }]
      : [];
    if (!talkPrefs?.talk_followed) return [...general, ...talkRooms.map(asRoom)];
    const airing = talkRooms.filter((r) => r.airing);
    const rest = talkRooms.filter((r) => !r.airing);
    const out: TalkItem[] = [...general];
    if (airing.length) out.push({ kind: "head", key: "h-airing", label: t.talkAiringNow, count: airing.length }, ...airing.map(asRoom));
    if (rest.length) out.push({ kind: "head", key: "h-library", label: t.talkScopeLibrary, count: rest.length }, ...rest.map(asRoom));
    return out;
  }, [talkRooms, talkPrefs, d.general_room, generalHidden, t.talkAiringNow, t.talkScopeLibrary]);
  /* 🆕 D-1207 — شهرٌ بلا تفاعلٍ في كلِّ ما يُعرض: البطاقاتُ بسطرها العادي والسطرُ الخافتُ يقول لماذا */
  const talkActive = !!talkPrefs;
  const talkIsQuiet = talkActive && talkQuiet(talkRooms);
  /* 🆕 D-1228 — **شريحةُ الخطّ في اليد**: الخادمُ يرسل الشرائحَ الأربع مرتّبةً بمفاتيح الصفوف (`feed.variants`) والصفوفَ كلَّها مرّةً
     (`rows` + `extra`)، فـ«الكل · من أتابعهم» و«الأحدث · الأكثر تفاعلاً» تُرى في الإطار نفسِه — كانت تكتب ثمّ تعيد جلبَ المجتمع (~٢ث).
     ردٌّ بلا شرائح (زائرٌ أو خادمٌ أقدم) يُرسم كما كان. */
  const feedView = useMemo(() => {
    const p = d.prefs;
    /* T623 (س٦٨ «ج») — الشريحةُ «مَن» × «الترتيب» كما اختيرا (والأوّلُ مرّةً ما كان يُرى: `feedChoice.settled`) */
    const want = p ? feedSort(p, barHidden) : null;
    /* T636 — خادمٌ قبل `foryou` لا يرسلها: «لك» يُرسم بالأحدث كما كان */
    const v = p
      ? (d.feed.variants?.find((x) => x.strangers === p.strangers && x.sort === want) ??
        (want === "foryou" ? d.feed.variants?.find((x) => x.strangers === p.strangers && x.sort === "latest") : undefined))
      : undefined;
    /* 🆕 T457 — مفتاحُ «التقييمات بلا كتابة» يُطبَّق هنا بلا جلب: الخادمُ يرسلها دائماً لمن طلبها، والغيابُ (خادمٌ أقدم) إظهار */
    const keep = (r: CommunityFeedRow) => r.kind !== "ratings" || p?.ratings !== false;
    if (!v) return { rows: d.feed.rows.filter(keep), quiet: !!d.feed.quiet };
    const byKey = new Map<string, CommunityFeedRow>();
    for (const r of d.feed.rows) byKey.set(r.key, r);
    for (const r of d.feed.extra ?? []) byKey.set(r.key, r);
    const rows: CommunityFeedRow[] = [];
    for (const k of v.keys) {
      const r = byKey.get(k);
      if (r && keep(r)) rows.push(r);
    }
    return { rows, quiet: v.quiet };
  }, [d.feed, d.prefs, barHidden]);
  /* 🆕 D-1461 — **الخطُّ لا يتزحزح تحت القارئ** (أحمد ١٨ أكتوبر: «ومايبدأ دائماً من فوق»).
     🆕 D-1613 — **والجديدُ يدخل وحده فوق فاصل** (فيديو أحمد ١ نوفمبر: «يعطيني ٨ منشورات جديدة و لازم اضغط عليها و بعدين يحدث…
     ابغا نفس العباره و المنشورات الجديد تكون موجودة بالأعلى فوق العبارة بحيث اسحب الشاشه و اقرأها بالترتيب» — «١ أ · ٢ أ · ٣ أ»).
     كانت حبّةٌ عائمةٌ تحبس الجديدَ وضغطتُها تُظهره وتصعد إلى أوّل الخطّ. الآن تحديثُ الخلفيّة يُرسم كلُّه فوراً، و**القائمةُ
     تثبت على البطاقة التي أمامه** (`maintainVisibleContentPosition`) فيقع الجديدُ فوقها خارجَ الشاشة، وسطرُ «↑ ٨ منشورات جديدة»
     فاصلٌ بينه وبين ما رآه — يسحب للأعلى فيقرؤه بالترتيب. `seen` لقطةُ ما رآه: أوّلُ رسمة · تبديلُ الشريحة · سحبُ التحديث باليد
     (وفيها يسقط الفاصل — «٣ أ»)، وجديدٌ يصل بعد جديدٍ يقع فوق الفاصل ويزيد عددَه. ومنشوري لا يُعدّ في الفاصل (هو من كتبه). */
  const sliceKey = d.prefs ? `${d.prefs.strangers}|${feedSort(d.prefs, barHidden)}` : "";
  const pulling = !!(refresh.props as { refreshing?: boolean }).refreshing;
  const mineKey = acts.meId ? `c-${acts.meId}-` : null;
  const [seen, setSeen] = useState<{ slice: string; keys: ReadonlySet<string> } | null>(null);
  const feedRef = useRef<FlatList<FeedItem>>(null);
  /* 🆕 D-1613b — **الفتحةُ الأولى تعرف ما رآه في زيارته السابقة** (أحمد ١ نوفمبر: «ابغاه يفتح صفحة النشاط كذا مثل الصوره و أنا
     بنفسي اطلع اشوف المنشورات الجديدة» — «ب»): `lastSeen` (على الجهاز) يضع الفاصلَ فوق أعلى ما رآه، فيُحسب الجديدُ منذ آخر
     زيارة لا منذ تركيب الشاشة. **وأكثرُ من خمسين جديداً — أو لا شيءَ ممّا رآه في الصفحة الأولى — يفتح من الأعلى بلا فاصل**:
     قراءةُ خمسين صعوداً أثقلُ من البدء من رأس الخطّ. تبديلُ الشريحة يمحو الفاصلَ كما كان («٣ أ»).
     🆕 D-1613c — **وسحبُ التحديث لا يمحوه** (فيديو أحمد ١ نوفمبر: «وين الجديدة؟» — سحب فنزل الجديدُ بلا علامة — «٢ أ»):
     ما جاء بالسحب جديدٌ فوق الفاصل كغيره، والفاصلُ يسقط حين يصعد بنفسه إلى أعلى الخطّ بعد أن نزل عنه (`onFeedScroll`). */
  useEffect(() => {
    if (k !== "activity") return;
    setSeen((prev) => {
      const all = () => new Set(feedView.rows.map((r) => r.key));
      if (prev && prev.slice === sliceKey) return prev;
      if (prev) return { slice: sliceKey, keys: all() };
      const saved = lastSeen(sliceKey);
      const at = saved.length ? feedView.rows.findIndex((r) => saved.includes(r.key)) : -1;
      const count = at > 0 ? feedView.rows.slice(0, at).filter((r) => !(mineKey && r.key.startsWith(mineKey)) && !(r.kind === "talk" && r.item.person.id === acts.meId)).length : 0;
      return { slice: sliceKey, keys: at > 0 && count <= FRESH_OPEN_MAX ? new Set(feedView.rows.slice(at).map((r) => r.key)) : all() };
    });
  }, [k, feedView.rows, sliceKey, mineKey, acts.meId]);
  const held = seen && seen.slice === sliceKey ? seen.keys : null;
  /* D-1623 — **الفاصلُ في الأحدث وحدَه**: «الأكثر تفاعلاً» يرتّب بالإعجابات فلا يصحّ أنّ ما فوق أوّلِ مَرئيٍّ هو الجديد */
  /* T623 — و«الأكثر تفاعلاً» في شهرٍ صامتٍ مرتّبٌ بالأحدث فعلاً (`quiet`)، فالفاصلُ يصدق فيه — ودوائرُ «من أتابعهم» صغيرةٌ تصمت كثيراً */
  /* 🔴 T637 (تسجيلُ أحمد ٢٩ نوفمبر: «إذا فتحت المجتمع ينزلني تحت») — **«لك» بلا فاصلٍ ولا قفزٍ ولا إعادةِ ترتيب**: خطٌّ مرتَّبٌ بالتفاعل
     لا يصدق فيه «ما فوق أوّلِ ما رأيت هو الجديد» — وكلُّ محاولةٍ لترقيعه (رفعُ ما لم يره فوق ما رآه في T636، ثمّ الحكمُ بالزمن) كانت
     تنزله عند الفتح بطريقٍ آخر (ذاكرةُ الجهاز عشرةُ مفاتيح، والأوّلُ المدفوعُ لا يتغيّر فلا تُكتب). «لك» يُفتح من أعلاه كـ«For You»
     في X، والجديدُ فيه أعلى أصلاً (الدفعةُ ستُّ ساعاتٍ على الأكثر). الفاصلُ باقٍ في «الأحدث» و«من أتابعهم» كما كان */
  const forYou = !!d.prefs && feedSort(d.prefs, barHidden) === "foryou";
  const latest = !d.prefs || feedSort(d.prefs, barHidden) === "latest" || (feedSort(d.prefs, barHidden) === "smart" && !!feedView.quiet);
  const shownRows = feedView.rows;
  const fresh = useMemo(() => {
    if (!held || !latest) return null;
    /* الفاصلُ فوق أوّل ما رآه؛ لا شيءَ ممّا رآه باقٍ ⇐ لا فاصل */
    const at = shownRows.findIndex((r) => held.has(r.key));
    if (at <= 0) return null;
    const count = shownRows.slice(0, at).filter((r) => !(mineKey && r.key.startsWith(mineKey)) && !(r.kind === "talk" && r.item.person.id === acts.meId)).length;
    return count ? { at, count } : null;
  }, [held, latest, shownRows, mineKey, acts.meId]);
  /* D-1613b — **ما رآه يُحفظ حين يراه**: لا فاصلَ (رأى كلَّ ما في الخطّ)، أو بلغ أعلى الخطّ بنفسه فقرأ الجديد. والفاصلُ في الشاشة
     يبقى كما هو إلى السحب أو التبديل («٣ أ») — الحفظُ للزيارة التالية وحدَها */
  const markSeen = useCallback(() => {
    if (k === "activity" && sliceKey) rememberSeen(sliceKey, feedView.rows.map((r) => r.key));
  }, [k, sliceKey, feedView.rows]);
  useEffect(() => {
    if (held && latest && !fresh) markSeen();
  }, [held, latest, fresh, markSeen]);
  /* الفتحةُ تقف عند الفاصل — مرّةً لكلِّ تركيب، وما لم يلمس الخطَّ بإصبعه (من سحب لا يُنقل) */
  const touched = useRef(false);
  const jumped = useRef(false);
  const jumpTries = useRef(0);
  const jumpTo = useCallback(
    (index: number) => feedRef.current?.scrollToIndex({ index, viewPosition: 0, viewOffset: topPad + 8, animated: false }),
    [topPad],
  );
  useEffect(() => {
    /* T637 — وفوق الخمسين لا قفز (فتحةٌ من الكاش ثمّ شبكةٌ بعد غيابٍ طويل كانت تُنزله أكثر من خمسين صفّاً — مراجعةُ T637) */
    if (k !== "activity" || !fresh || fresh.count > FRESH_OPEN_MAX || jumped.current || touched.current) return;
    jumped.current = true;
    requestAnimationFrame(() => jumpTo(fresh.at));
  }, [k, fresh, jumpTo]);
  /* D-1613c — الفاصلُ في الشاشة يسقط حين يبلغ أعلى الخطّ صاعداً من تحت (لا وهو واقفٌ في أعلاه يسحب): قرأ ما فوقه */
  const wasDown = useRef(false);
  const onFeedScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      onScroll(e);
      const y = e.nativeEvent.contentOffset.y;
      /* 🆕 D-1623 — «٣»: جديدٌ قصير (منشوران) يزيح الخطَّ أقلَّ من ٣٠٠ — ومع فاصلٍ في الشاشة يكفي أن ينزل عن رأس الخطّ */
      if (y > 300 || (fresh && y > 60)) wasDown.current = true;
      if (y < 60) {
        /* T623 — ذاكرةُ «ما رأيت» للأحدث وحدَه (لا تُقرأ في غيره): أربعُ شرائحَ تُحفظ كلُّها تتجاوز سعةَ SecureStore */
        if (latest) markSeen();
        if (wasDown.current && fresh) setSeen({ slice: sliceKey, keys: new Set(feedView.rows.map((r) => r.key)) });
        wasDown.current = false;
      }
    },
    [onScroll, markSeen, fresh, sliceKey, feedView.rows, latest],
  );
  /* تبديلُ الشريحة خطٌّ آخر: يبدأ من أعلاه — والتثبيتُ كان سيلحق بطاقةً مشتركةً بين الشريحتين إلى موضعها الجديد */
  /* 🆕 T608 (q52 — تسجيلُ أحمد: «إذا ضغطت على الكل ينزلني تحت» · «الكل دائماً يبدأ من الأعلى») — **التثبيتُ معطَّلٌ طوال التبديل**:
     الشريحةُ تتبدّل قبل أن تصل صفوفُها، فكان الرجوعُ إلى الأعلى يقع ثمّ يصل الخطُّ الجديد فيثبّت `maintainVisibleContentPosition`
     على بطاقةٍ مشتركةٍ وينزل إلى موضعها. الآن «الشريحةُ المستقرّة» تتأخّر عن المختارة: ما داما مختلفين فالتثبيتُ مرفوع (من نفس الرسمة
     التي تبدّلت فيها)، ويُعاد الرجوعُ إلى الأعلى مع كلِّ وصولٍ للصفوف، وتستقرّ بعد سكون الخطّ — وكلُّ تبديلٍ جديد يبدأ المهلةَ من أوّلها */
  /* كلُّ تبديلٍ يُعدّ (ولو رجع إلى ما كان قبل أن يسكن الخطّ: الكل ← من أتابعهم ← الكل)، والتثبيتُ مرفوعٌ ما دام العدُّ أمامَ المستقرّ.
     وأوّلُ وصولٍ للتفضيلات («» ← شريحة) ليس تبديلاً: هناك تقف الفتحةُ عند فاصل الجديد (D-1613) فلا تُرجَع إلى الأعلى */
  const [prevSlice, setPrevSlice] = useState(sliceKey);
  const [switchSeq, setSwitchSeq] = useState(0);
  const [settledSeq, setSettledSeq] = useState(0);
  if (prevSlice !== sliceKey) {
    setPrevSlice(sliceKey);
    if (prevSlice) setSwitchSeq((n) => n + 1);
  }
  const switching = switchSeq !== settledSeq;
  useEffect(() => {
    if (!switching) return;
    feedRef.current?.scrollToOffset({ offset: 0, animated: false });
    const raf = requestAnimationFrame(() => feedRef.current?.scrollToOffset({ offset: 0, animated: false }));
    const done = setTimeout(() => setSettledSeq(switchSeq), SLICE_SETTLE_MS);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(done);
    };
  }, [switching, switchSeq, feedView.rows]);
  /* 🆕 D-1596 — **«الأقدم» صفحةً صفحة** (أحمد ٣٠ أكتوبر: «كل مانزل يعرض زيادة» — «٤ أ»): الحمولةُ الأولى تحمل آخرَ ستين، وحين
     يقترب القاعُ تُطلب ثلاثون أقدم من أقدم رأيٍ وصل (`/api/v1/community/feed?before=`) وتُلحق تحت ما يُرى. تُصفَّر مع تبديل الشريحة
     وسحب التحديث — الصفحةُ الأولى تتغيّر فيهما. صفحةٌ رشّحها «الغرباء» فارغةً تُتبَع بالتالية (حتى خمسٍ في الضغطة الواحدة) كي
     لا يقف الخطُّ وتحته المزيد. خادمٌ قبل الهجرة ٢٢٧ يقول «انتهى» فلا يُطلب شيء. */
  const [older, setOlder] = useState<{ slice: string; rows: CommunityFeedRow[]; before: string | null | undefined; busy: boolean }>({ slice: "", rows: [], before: undefined, busy: false });
  const olderNow = useMemo(
    () => (older.slice === sliceKey && !pulling ? older : { slice: sliceKey, rows: [] as CommunityFeedRow[], before: undefined, busy: false }),
    [older, sliceKey, pulling],
  );
  const firstCursor = useMemo(() => {
    let min: string | null = null;
    for (const r of feedView.rows) if (r.kind === "comment" && (min === null || r.item.updated_at < min)) min = r.item.updated_at;
    return min;
  }, [feedView.rows]);
  /* سحبُ التحديث يبدأ الخطَّ من جديد: الصفحاتُ الأقدم المحفوظة تسقط لا تعود تحت صفحةٍ أولى تغيّرت */
  useEffect(() => {
    if (pulling) setOlder({ slice: "", rows: [], before: undefined, busy: false });
  }, [pulling]);
  const loadingOlder = useRef(false);
  const moreFeed = useCallback(async () => {
    if (loadingOlder.current) return;
    let cursor = olderNow.before === undefined ? firstCursor : olderNow.before;
    if (!cursor) return;
    loadingOlder.current = true;
    setOlder({ ...olderNow, busy: true });
    const seenKeys = new Set([...feedView.rows.map((r) => r.key), ...olderNow.rows.map((r) => r.key)]);
    const got: CommunityFeedRow[] = [];
    try {
      for (let i = 0; i < 5 && cursor; i++) {
        const page: CommunityFeedPagePayload = (await api<CommunityFeedPagePayload>(`/api/v1/community/feed?before=${encodeURIComponent(cursor)}`)).data;
        for (const r of page.rows)
          if (!seenKeys.has(r.key)) {
            seenKeys.add(r.key);
            got.push(r);
          }
        cursor = page.next_before;
        if (got.length) break;
      }
      setOlder({ slice: sliceKey, rows: [...olderNow.rows, ...got], before: cursor ?? null, busy: false });
    } catch {
      setOlder({ ...olderNow, busy: false });
    } finally {
      loadingOlder.current = false;
    }
  }, [olderNow, firstCursor, feedView.rows, sliceKey]);
  const feedData = useMemo<FeedItem[]>(() => {
    const top: FeedItem[] = fresh ? [...shownRows.slice(0, fresh.at), { kind: "fresh", key: "fresh-mark", count: fresh.count }, ...shownRows.slice(fresh.at)] : shownRows;
    return olderNow.rows.length ? [...top, ...olderNow.rows] : top;
  }, [fresh, shownRows, olderNow.rows]);
  /* D-1613 — التثبيتُ على أوّل بطاقةٍ ظاهرة (١ = بعد رأس الشرائح، فالرأسُ لا يكون المرساة) — ويُرفع في سحب التحديث باليد:
     هناك يُراد الجديدُ في أعلى الشاشة لا فوقها (يُرفع لحظةَ يبدأ السحب، قبل أن يصل الردّ) */
  /* T636 — وسمُ «الأبرز اليوم» على كلِّ منشورٍ يستحقّه في «لك» (لا رأسٌ مثبّت) — والصفحاتُ الأقدم خارجَ يوم الخطّ فلا تُوسم */
  const hotKeys = useMemo(() => (forYou ? hotKeysOf(feedView.rows) : new Set<string>()), [forYou, feedView.rows]);
  /* D-1613 — التثبيتُ على أوّل بطاقةٍ بعد الرأس (الشريط) */
  const headed = !barHidden && !!d.prefs;
  /* T637 — في «لك» من كان في أعلى الخطّ يبقى في أعلاه حين يصل جديد (`autoscrollToTopThreshold`) — بلا فاصلٍ يقول إنّ فوقه شيئاً، كان
     التثبيتُ على أوّل بطاقةٍ يدفع الجديدَ خارج الشاشة فيبدو أنّه فتح من تحت؛ ومن يقرأ في وسط الخطّ لا يتزحزح كما كان */
  const keepPlace = useMemo(
    () => (pulling || switching ? undefined : forYou ? { minIndexForVisible: headed ? 1 : 0, autoscrollToTopThreshold: 48 } : { minIndexForVisible: headed ? 1 : 0 }),
    [pulling, switching, headed, forYou],
  );
  const empty = (text: string) => (
    <View style={{ marginTop: 8, paddingVertical: 36, paddingHorizontal: 20, borderRadius: radius.card, borderWidth: 1, borderStyle: "dashed", borderColor: tokens.border, backgroundColor: tokens.surface }}>
      <Text size={14} muted style={{ textAlign: "center", lineHeight: 21 }}>{text}</Text>
    </View>
  );

  if (k === "activity") {
    return (
      <View style={{ flex: 1, flexDirection: side ? "row" : "column" }}>
        <FlatList
          ref={feedRef}
          style={{ flex: 1 }}
          data={feedData}
          keyExtractor={(r) => r.key}
          renderItem={({ item }) =>
            item.kind === "fresh" ? <FreshMark count={item.count} /> : <FeedCard row={item} doors={doors} acts={cardActs} hot={hotKeys.has(item.key)} />
          }
          /* 🆕 T624 — الشريطُ فوق الخطّ كما كان (D-1207)؛ ومخفيّاً من الأدوات لا رأسَ (T636: «الأبرز اليوم» وسمٌ بجوار الوقت) */
          ListHeaderComponent={
            !barHidden && d.prefs ? (
              <FeedHead mine={!d.prefs.strangers} sort={d.prefs.sort === "smart" ? "active" : "latest"} quiet={d.prefs.sort === "smart" && feedView.quiet} onPrefs={onPrefs} />
            ) : undefined
          }
          onViewableItemsChanged={views.onViewableItemsChanged}
          viewabilityConfig={views.viewabilityConfig}
          ListEmptyComponent={empty(d.feed.empty_text)}
          /* 🔴 D-1207-fix — **رأسُ النشاط على شطر النقاشات حرفاً** (لقطتا أحمد: الشرائحُ أعلى بـ٨ والسطرُ بلا عدد): الحشوةُ العليا
             `topPad + 12` كالنقاشات (كانت `+ 4` قبل أن يكون للخطّ رأس)، والعددُ على يسار السطر */
          contentContainerStyle={{ paddingTop: topPad + 12, paddingBottom: bottomPad, paddingHorizontal: PAGE_PAD }}
          onScroll={onFeedScroll}
          onScrollBeginDrag={() => {
            touched.current = true;
            /* T608 — لمسُ الخطّ ينهي التبديل: ردٌّ متأخّرٌ لا يعيد من يقرأ إلى الأعلى */
            if (switching) setSettledSeq(switchSeq);
          }}
          /* الفاصلُ خارج ما رُسم بعد (أوّلُ ستّ بطاقات): قفزةٌ تقريبيّةٌ بمتوسّط الارتفاع ثمّ المحاولةُ ثانيةً — مرّتين على الأكثر */
          onScrollToIndexFailed={(info) => {
            if (jumpTries.current >= 2) return;
            jumpTries.current += 1;
            feedRef.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: false });
            setTimeout(() => jumpTo(info.index), 80);
          }}
          scrollEventThrottle={16}
          refreshControl={refresh}
          maintainVisibleContentPosition={keepPlace}
          initialNumToRender={6}
          windowSize={7}
          removeClippedSubviews
          onEndReached={() => void moreFeed()}
          onEndReachedThreshold={0.6}
          ListFooterComponent={olderNow.busy ? <ActivityIndicator color={tokens.accent} style={{ paddingVertical: 20 }} /> : undefined}
        />
        {side ? (
          <ForYouSide
            d={d}
            doors={doors}
            hidden={chromeHidden}
            topPad={topPad}
            bottomPad={bottomPad}
            onTalk={tabs.includes("talk") ? () => onTab("talk") : undefined}
            onTop={tabs.includes("people") ? () => { onAll("top"); onTab("people"); } : undefined}
          />
        ) : null}
      </View>
    );
  }

  if (k === "talk" && lay.tablet) {
    /* 🆕 T753 (الصورةُ المعتمدة r14-talk، أفقياً وعموديّاً) — **«نقاش» بعمودين على الآيباد**: «النقاش العام» بعرض الصفحة أعلاها، ثمّ «يعرض الآن»
       في جهة البداية و«مكتبتي» في النهاية بينهما فاصل — كانت بطاقاتُ الغرف بعرض ١٢٩٤. و«الرائجة» (بلا تقسيم) شبكةٌ بعمودين بالبطاقة نفسِها */
    const roomOf = (item: Extract<TalkItem, { kind: "room" }>) => (
      <RoomCard key={item.key} room={item.room} doors={doors} pin={item.general ? null : roomPin} activity={!item.general && talkActive && !talkIsQuiet} general={item.general} />
    );
    const general = talkItems.filter((x): x is Extract<TalkItem, { kind: "room" }> => x.kind === "room" && !!x.general);
    const groups: { head: Extract<TalkItem, { kind: "head" }> | null; rooms: Extract<TalkItem, { kind: "room" }>[] }[] = [];
    for (const x of talkItems) {
      if (x.kind === "head") groups.push({ head: x, rooms: [] });
      else if (!x.general) {
        if (!groups.length) groups.push({ head: null, rooms: [] });
        groups[groups.length - 1].rooms.push(x);
      }
    }
    const headOf = (h: Extract<TalkItem, { kind: "head" }>) => (
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8, paddingTop: 6, paddingBottom: 2 }}>
        <Text size={17} weight="700">{h.label}</Text>
        <Text size={13} muted>{num(h.count, locale)}</Text>
      </View>
    );
    const col = (g: (typeof groups)[number] | undefined) => (g ? <View style={{ gap: 10 }}>{g.head ? headOf(g.head) : null}{g.rooms.map(roomOf)}</View> : null);
    const twoGroups = groups.length === 2 && groups.every((g) => g.head);
    /* بلا عناوين (الرائجة): الغرفُ اثنتين اثنتين */
    const flat = groups.flatMap((g) => g.rooms);
    const pairs: (typeof flat)[] = [];
    for (let i = 0; i < flat.length; i += 2) pairs.push(flat.slice(i, i + 2));
    return (
      <ScrollView
        contentContainerStyle={{ paddingTop: topPad + 12, paddingBottom: bottomPad, paddingHorizontal: PAGE_PAD, gap: 16 }}
        onScroll={onScroll}
        scrollEventThrottle={16}
        refreshControl={refresh}
      >
        {general.map(roomOf)}
        {!talkItems.length ? (
          empty(d.rooms.length ? t.talkMineEmpty : t.talkRoomsEmpty)
        ) : twoGroups ? (
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 20 }}>
            <View style={{ flex: 1, minWidth: 0 }}>{col(groups[0])}</View>
            <View style={{ width: 1, alignSelf: "stretch", backgroundColor: tokens.divider }} />
            <View style={{ flex: 1, minWidth: 0 }}>{col(groups[1])}</View>
          </View>
        ) : groups.some((g) => g.head) ? (
          /* قسمٌ واحدٌ بعنوانه (لا شيءَ يعرض الآن مثلاً): عنوانُه ثمّ غرفُه بعمودين */
          groups.map((g, gi) => (
            <View key={gi} style={{ gap: 10 }}>
              {g.head ? headOf(g.head) : null}
              {Array.from({ length: Math.ceil(g.rooms.length / 2) }, (_, i) => (
                <View key={i} style={{ flexDirection: "row", gap: 16 }}>
                  <View style={{ flex: 1, minWidth: 0 }}>{g.rooms[i * 2] ? roomOf(g.rooms[i * 2]) : null}</View>
                  <View style={{ flex: 1, minWidth: 0 }}>{g.rooms[i * 2 + 1] ? roomOf(g.rooms[i * 2 + 1]) : null}</View>
                </View>
              ))}
            </View>
          ))
        ) : (
          pairs.map((pr, i) => (
            <View key={i} style={{ flexDirection: "row", gap: 16 }}>
              <View style={{ flex: 1, minWidth: 0 }}>{pr[0] ? roomOf(pr[0]) : null}</View>
              <View style={{ flex: 1, minWidth: 0 }}>{pr[1] ? roomOf(pr[1]) : null}</View>
            </View>
          ))
        )}
      </ScrollView>
    );
  }

  if (k === "talk") {
    return (
      <FlatList
        data={talkItems}
        keyExtractor={(x) => x.key}
        renderItem={({ item }) =>
          item.kind === "head" ? (
            <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8, paddingTop: 6 }}>
              <Text size={15} weight="700">{item.label}</Text>
              <Text size={12} muted>{num(item.count, locale)}</Text>
            </View>
          ) : (
            <RoomCard room={item.room} doors={doors} pin={item.general ? null : roomPin} activity={!item.general && talkActive && !talkIsQuiet} general={item.general} />
          )
        }
        ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
        /* 🆕 T621 (س٧٤ «أ») — «نقاش ⌄» فيها «أعمالي / الرائجة» وحدهما: البحثُ انتقل إلى رقاقة «نقاشات» في صفحة البحث وسطرُ الشهر الهادئ حُذف */
        ListEmptyComponent={empty(d.rooms.length ? t.talkMineEmpty : t.talkRoomsEmpty)}
        contentContainerStyle={{ paddingTop: topPad + 12, paddingBottom: bottomPad, paddingHorizontal: PAGE_PAD }}
        onScroll={onScroll}
        scrollEventThrottle={16}
        refreshControl={refresh}
        initialNumToRender={6}
        windowSize={7}
      />
    );
  }

  return (
    <ScrollView
      contentContainerStyle={{ paddingTop: topPad + 12, paddingBottom: bottomPad, paddingHorizontal: PAGE_PAD }}
      onScroll={onScroll}
      scrollEventThrottle={16}
      refreshControl={refresh}
    >
      {all ? <BoardAll section={all} doors={doors} acts={acts} onBack={() => onAll(null)} /> : d.board.empty ? empty(t.peopleTabEmpty) : <Board d={d} doors={doors} acts={acts} onAll={onAll} />}
    </ScrollView>
  );
});

/**
 * 🆕 D-1613 — **فاصلُ الجديد** في الخطّ: «↑ ٨ منشورات جديدة» بين ما وصل وما رآه القارئ — العبارةُ نفسُها التي كانت على الحبّة
 * العائمة («ابغا نفس العباره»)، سطراً لا زرّاً: لا شيءَ يُضغط، فالجديدُ ظاهرٌ فوقه. خطّا اللون الأساس على جانبيه كي يُرى وسط البطاقات.
 */
function FreshMark({ count }: { count: number }) {
  const { t, tokens } = useApp();
  const line = { flex: 1, height: 1, backgroundColor: tokens.accent + "59" } as const;
  return (
    <View accessible accessibilityLabel={t.feedNewPosts(count)} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 12 }}>
      <View style={line} />
      <Text size={12} weight="700" color={tokens.accent}>{`↑ ${t.feedNewPosts(count)}`}</Text>
      <View style={line} />
    </View>
  );
}

/* رموزُ الأقسام وألوانُها — `SECTION_TONE` الويب حرفاً (D-268: فهرسٌ بصريّ لا ألوانُ حالة) */
/** 🆕 D-1608b — عرضُ بطاقة الشخصيّة في صفّها الأفقيّ: ثلاثٌ ونصفٌ على عرض الهاتف */
const PERSONA_CARD_W = 112;

const TONE = { veterans: "#F472B6", featured: "#A78BFA", reviews: "#F26D6D", rising: "#FB923C", talked: "#2DD4BF", lists: "#60A5FA" } as const;

/**
 * 🆕 T750 — **«لك» على الآيباد أفقيّاً: عمودٌ جانبيٌّ ثابت** («ج» المعتمدة، r23-comm-lk-side): الخطُّ في البداية، وفي جهة النهاية
 * عمودٌ ٣٦٠ ببطاقتين سوداوين — «الأكثر نقاشاً هذا الأسبوع» (غرفُ الأسبوع بعدد مشاركاتها، و«الكل» يفتح «نقاش») ثمّ «الأكثر مشاركةً
 * هذا الأسبوع» (الثلاثةُ الأوائل من اللوحة نفسِها، وسطرُ الجائزة يفتح «المكافآت»، و«الكل» يفتح ترتيبَ «الأعضاء»). من الحمولة نفسِها
 * بلا جلبٍ زائد؛ وما لا بيانَ له لا يُرسم. العموديُّ والجوالُ بلا عمود
 */
const SIDE_W = 360;
function ForYouSide({ d, doors, hidden, topPad, bottomPad, onTalk, onTop }: { d: CommunityPayload; doors: CardDoors; hidden: ChromeHidden; topPad: number; bottomPad: number; onTalk?: () => void; onTop?: () => void }) {
  const { t, tokens, locale } = useApp();
  const router = useRouter();
  /* يصعد العمودُ مع الرأس المختبئ (حتى حاشية الساعة) فلا يبقى فوق البطاقتين شريطٌ فارغٌ بارتفاع الرأس (مراجعةُ الوكيل) */
  const safeTop = useSafeAreaInsets().top;
  const lift = Math.max(0, topPad - safeTop);
  const follow = useAnimatedStyle(() => ({ transform: [{ translateY: -hidden.value * lift }] }), [hidden, lift]);
  const rooms = useMemo(() => d.rooms.filter((r) => r.postsWeek > 0).sort((a, b) => b.postsWeek - a.postsWeek).slice(0, 4), [d.rooms]);
  const top = (d.board.top ?? []).slice(0, 3);
  if (!rooms.length && !top.length) return null;
  const card = { paddingVertical: 14, paddingHorizontal: 16, borderRadius: radius.card, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.bg } as const;
  return (
    /* الإطارُ أطولُ بمقدار الصعود (`marginBottom` سالبة) فيبلغ أسفلَ الشاشة والرأسُ مختبئ، والزائدُ تحت الحافّة حين يظهر */
    <Reanimated.View style={[{ width: SIDE_W + PAGE_PAD, marginBottom: -lift }, follow]}>
    <ScrollView contentContainerStyle={{ paddingTop: topPad + 12, paddingBottom: bottomPad + lift, paddingEnd: PAGE_PAD, gap: 14 }} showsVerticalScrollIndicator={false}>
      {rooms.length ? (
        <View style={card}>
          <SectionHead icon="comment" color={TONE.talked} title={t.peopleBoardTalked} onAll={onTalk} />
          {rooms.map((r, i) => {
            const uri = posterFor(r.posterPath, 40);
            return (
              <Pressable
                key={`${r.mediaType}-${r.tmdbId}`}
                onPress={() => doors.onWeb(`/talk/${r.mediaType}/${r.tmdbId}`)}
                accessibilityRole="link"
                style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: tokens.divider, opacity: pressed ? 0.7 : 1 })}
              >
                <View style={{ width: 40, aspectRatio: 2 / 3, borderRadius: radius.poster, overflow: "hidden", backgroundColor: tokens.surface2 }}>
                  {uri ? <Image source={{ uri }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" /> : null}
                </View>
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Text size={14} weight="700" numberOfLines={1} autoDir>{r.title?.trim() || ""}</Text>
                  {r.episode_line ? <Text size={12} muted numberOfLines={1}>{r.episode_line}</Text> : null}
                  <Text size={12} muted numberOfLines={1}>{t.talkRoomPostsWeek(r.postsWeek)}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      {top.length ? (
        <View style={card}>
          <SectionHead icon="chart" color={tokens.accent} title={t.peopleBoardTop} onAll={onTop} />
          <Pressable onPress={() => router.push("/settings/invites")} accessibilityRole="button" hitSlop={8} style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: -4, marginBottom: 4, alignSelf: "flex-start" }}>
            <Icon name="trophy" size={14} color={tokens.accent} />
            <Text size={12} weight="700" color={tokens.accent}>{t.rwCommunityLine}</Text>
          </Pressable>
          {top.map((p, i) => {
            const who = displayNameOf(p, t.anonymousUser);
            const path = profileHref(p);
            const stat = p.posts <= 0 ? t.peopleFaceReviews(p.reviews) : t.peopleFaceActions(p.total);
            return (
              <Pressable
                key={p.id}
                onPress={() => path && doors.onWeb(path)}
                disabled={!path}
                accessibilityRole="link"
                accessibilityLabel={`${num(i + 1, locale)} · ${who} · ${stat}`}
                style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8, opacity: pressed ? 0.7 : 1 })}
              >
                <Text size={15} weight="800" color={tokens.accent} style={{ width: 18, textAlign: "center", fontVariant: ["tabular-nums"] }}>{num(i + 1, locale)}</Text>
                <Avatar uri={p.hide_name ? null : p.avatar_url} size={32} />
                <Text size={14} weight="700" numberOfLines={1} style={{ flex: 1 }}>{who}</Text>
                <Text size={12} muted numberOfLines={1} style={{ fontVariant: ["tabular-nums"] }}>{stat}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </ScrollView>
    </Reanimated.View>
  );
}

function SectionHead({ icon, color, title, onAll }: { icon: IconName; color: string; title: string; onAll?: () => void }) {
  const { t, tokens } = useApp();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 10 }}>
      <Icon name={icon} size={17} color={color} />
      <Text size={15} weight="700" numberOfLines={1} style={{ flex: 1 }}>{title}</Text>
      {onAll ? (
        <Pressable onPress={onAll} hitSlop={8} accessibilityRole="button">
          <Text size={12} color={tokens.muted}>{t.seeAll}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function Grid({ rows, mode, doors, follow }: { rows: CommunityLeaderRow[]; mode: LeaderMode; doors: CardDoors; follow?: { acts: CommunityActs; ids: ReadonlySet<string>; asked: ReadonlySet<string> } }) {
  const lines: CommunityLeaderRow[][] = [];
  for (let i = 0; i < rows.length; i += 3) lines.push(rows.slice(i, i + 3));
  return (
    <View style={{ gap: 10 }}>
      {lines.map((line, li) => (
        <View key={li} style={{ flexDirection: "row", gap: 10 }}>
          {line.map((p, i) => (
            <LeaderCard
              key={p.id}
              p={p}
              mode={mode}
              rank={li * 3 + i + 1}
              doors={doors}
              follow={
                follow && follow.acts.signedIn && follow.acts.meId && p.id !== follow.acts.meId
                  ? { state: follow.acts.followState(p.id, follow.ids.has(p.id), follow.asked.has(p.id)), onPress: () => follow.acts.follow(p.id, follow.ids.has(p.id), follow.asked.has(p.id)) }
                  : null
              }
            />
          ))}
          {/* خاناتٌ فارغةٌ تُبقي العرضَ ثلاثاً (شبكةُ `grid-cols-3`) */}
          {Array.from({ length: 3 - line.length }, (_, j) => <View key={`x${j}`} style={{ flex: 1 }} />)}
        </View>
      ))}
    </View>
  );
}

/** 🆕 T619 — صفُّ الوجوه (س٦١ «ب»): يلامس حافّتي الشاشة كصفّ القوائم، ويُرى منه خمسةٌ ونصف */
function FaceRow({ rows, mode, doors, inset = false }: { rows: CommunityLeaderRow[]; mode: LeaderMode; doors: CardDoors; /** 🆕 T753 — داخل عمود (لوحةُ الأعضاء أفقياً على الآيباد): لا يلامس حافّتي الشاشة */ inset?: boolean }) {
  return (
    /* 🔴 T755 — **`flexGrow: 0` في العمود** (لقطةُ الآيباد أفقياً: فراغٌ ~١٣٠ تحت «أعضاء مميّزون» قبل «الأكثر مشاركة»): الصفُّ الأفقيُّ
       `ScrollView` قاعدتُه `flexGrow: 1`، وعمودُ الوجوه يُمدّ إلى قامة عمود المراجعات المجاور فيبتلع الصفُّ الأوّلُ الفرقَ فراغاً تحته.
       صفرٌ يُبقيه بقامة وجوهه؛ والعمودُ الواحدُ (الجوال والعموديّ) بلا قامةٍ محدّدةٍ فلا يتغيّر فيه شيء */
    <ReadingRow showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={inset ? { flexGrow: 0 } : { marginHorizontal: -PAGE_PAD }}>
      <View style={{ width: inset ? 0 : PAGE_PAD - 8 }} />
      {rows.map((p) => (
        <FaceCell key={p.id} p={p} mode={mode} doors={doors} />
      ))}
      <View style={{ width: inset ? 0 : PAGE_PAD - 8 }} />
    </ReadingRow>
  );
}

function ListsRow({ cards, doors }: { cards: CommunityListCard[]; doors: CardDoors }) {
  const { t } = useApp();
  const listW = useListCardW();
  return (
    <ReadingRow showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }} style={{ marginHorizontal: -PAGE_PAD }}>
      <View style={{ width: PAGE_PAD - 10 }} />
      {cards.map((item) => (
        <View key={item.id} style={{ width: listW }}>
          <ListCard
            card={{
              id: item.id,
              name: item.name,
              icon: item.kind === "smart" || item.kind === "curated" ? "sparkle-star" : undefined,
              owner: item.owner,
              owner_avatar: item.owner_avatar,
              countText: item.count_label ?? t.listCount(item.item_count),
              count: item.item_count,
              posters: item.posters,
              cover: item.cover,
              stats: { saves: item.saves, likes: item.likes ?? 0, reviews: item.reviews, rating: item.rating },
              playlist: null,
              canSave: item.can_save,
              savedByMe: item.saved_by_me,
              likedByMe: item.liked_by_me,
              canReview: !!item.can_review,
              hasMyReview: !!item.my_review,
            }}
            onPress={() => doors.onList(item.id)}
          />
        </View>
      ))}
      <View style={{ width: PAGE_PAD - 10 }} />
    </ReadingRow>
  );
}

/** اللوحةُ بترتيب أحمد (T603 ثمّ D-289/D-291، و T619، و🆕 T625): مميّزون · الصاعدون · الأكثر · أعلى التعليقات · العملُ الذي يدور حوله الكلام · القوائم */
function Board({ d, doors, acts, onAll }: { d: CommunityPayload; doors: CardDoors; acts: CommunityActs; onAll: (s: BoardSection) => void }) {
  const { t, tokens, locale } = useApp();
  const router = useRouter();
  const b = d.board;
  const gap = <View style={{ height: 26 }} />;
  /* 🆕 D-1608 — الشخصيّاتُ بشكل صفِّ اللوحة (`LeaderCard` نفسُها) — والسطران تحت الاسم عددُ مراجعاتها وأنواعُها («٣ أ») */
  const personaIds = useMemo(() => new Set(d.following_ids), [d.following_ids]);
  /* 🆕 T751 — طلباتي المعلّقة من الخادم: «طلبتَ المتابعة» من أوّل فتح */
  const personaAsked = useMemo(() => new Set(d.requested_ids ?? []), [d.requested_ids]);
  const personaRows = useMemo<CommunityLeaderRow[]>(
    () => (b.personas ?? []).map((p) => ({ ...p, posts: 0, total: 0, prevTotal: 0 })),
    [b.personas],
  );
  const lang = personaLang(locale);
  /* 🆕 T753 (الصورةُ المعتمدة r15-comm-members أفقياً) — **عمودان أفقياً على الآيباد**: صفوفُ الوجوه الثلاثة في جهة البداية، والمراجعاتُ الأعلى
     والأكثرُ نقاشاً في النهاية؛ والقوائمُ والشخصيّاتُ بعرض الصفحة تحتهما. عموديّاً والجوالُ عمودٌ واحدٌ كما كان */
  const cols = useLayout().tier === "tabletLandscape";
  const faces = (
    <>
      {/* 🆕 T896 (أحمد ٩ ديسمبر: «كتّاب مخضرمون … تكون فوق أوّل شي») — عشرةٌ والرقمُ عددُ مراجعاتهم كلِّها، و«الكل» القائمةُ كاملة */}
      {b.veterans?.length ? (
        <>
          <SectionHead icon="edit" color={TONE.veterans} title={t.peopleBoardVeterans} onAll={() => onAll("veterans")} />
          <FaceRow rows={b.veterans} mode="veterans" doors={doors} inset={cols} />
          {gap}
        </>
      ) : null}
      {b.featured?.length ? (
        <>
          <SectionHead icon="sparkle-star" color={TONE.featured} title={t.peopleBoardFeatured} onAll={() => onAll("featured")} />
          <FaceRow rows={b.featured} mode="featured" doors={doors} inset={cols} />
          {gap}
        </>
      ) : null}
      {b.rising?.length ? (
        <>
          <SectionHead icon="trending" color={TONE.rising} title={t.peopleBoardRising} onAll={() => onAll("rising")} />
          <FaceRow rows={b.rising} mode="rising" doors={doors} inset={cols} />
          {gap}
        </>
      ) : null}
      {b.top?.length ? (
        <>
          <SectionHead icon="chart" color={tokens.accent} title={t.peopleBoardTop} onAll={() => onAll("top")} />
          <Pressable onPress={() => router.push("/settings/invites")} accessibilityRole="button" hitSlop={12} style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: -4, marginBottom: 10, alignSelf: "flex-start" }}>
            <Icon name="trophy" size={14} color={tokens.accent} />
            <Text size={12} weight="700" color={tokens.accent}>{t.rwCommunityLine}</Text>
          </Pressable>
          <FaceRow rows={b.top} mode="top" doors={doors} inset={cols} />
          {gap}
        </>
      ) : null}
    </>
  );
  const talkSide = (
    <>
      {b.reviews?.length ? (
        <>
          <SectionHead icon="heart-filled" color={TONE.reviews} title={t.peopleBoardTopReview} onAll={() => onAll("reviews")} />
          <View style={{ gap: 10 }}>
            {b.reviews.slice(0, REVIEWS_PREVIEW).map((r) => (
              <TopReviewCard key={`${r.id}-${r.mediaType}-${r.tmdbId}`} r={r} doors={doors} />
            ))}
          </View>
          {gap}
        </>
      ) : null}
      {b.talked_about ? (
        <>
          <SectionHead icon="comment" color={TONE.talked} title={t.peopleBoardTalked} />
          <RoomCard room={b.talked_about} doors={doors} hero />
          {gap}
        </>
      ) : null}
    </>
  );
  if (cols) {
    return (
      <View>
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 28 }}>
          <View style={{ flex: 1, minWidth: 0 }}>{faces}</View>
          <View style={{ flex: 1, minWidth: 0 }}>{talkSide}</View>
        </View>
        {b.lists?.length ? (
          <>
            <SectionHead icon="bookmark" color={TONE.lists} title={t.peopleBoardSavedLists} onAll={() => onAll("lists")} />
            <ListsRow cards={b.lists} doors={doors} />
            {gap}
          </>
        ) : null}
        {personaRows.length ? <PersonaBoard rows={personaRows} doors={doors} acts={acts} ids={personaIds} asked={personaAsked} lang={lang} /> : null}
      </View>
    );
  }
  return (
    <View>
      {/* 🆕 T625 (أحمد ٢٨ نوفمبر): مميّزون · صاعدون · أكثرُ مشاركة صفوفُ وجوهٍ واحدةُ الشكل (`FaceRow`)؛ T715 «٣أ»: سطرُ الجائزة تحت «الأكثر»؛
          T606 (q36 «أ»): المراجعاتُ عموديّةٌ ثلاثٌ ثمّ «الكل». ↪️ T753 — الأقسامُ قطعتان (`faces` · `talkSide`) يرسمهما العمودُ الواحد والعمودان */}
      {faces}
      {talkSide}
      {b.lists?.length ? (
        <>
          <SectionHead icon="bookmark" color={TONE.lists} title={t.peopleBoardSavedLists} onAll={() => onAll("lists")} />
          <ListsRow cards={b.lists} doors={doors} />
          {gap}
        </>
      ) : null}
      {personaRows.length ? <PersonaBoard rows={personaRows} doors={doors} acts={acts} ids={personaIds} asked={personaAsked} lang={lang} /> : null}
    </View>
  );
}

/** 🆕 T753 — قسمُ شخصيات لوبز AI خرج مكوّناً: تقرؤه اللوحةُ بعمودها الواحد وبعمودَيها (الآيباد أفقياً) — لا نسخةٌ ثانية */
function PersonaBoard({ rows, doors, acts, ids, asked, lang }: { rows: CommunityLeaderRow[]; doors: CardDoors; acts: CommunityActs; ids: ReadonlySet<string>; asked: ReadonlySet<string>; lang: ReturnType<typeof personaLang> }) {
  const { tokens, locale } = useApp();
  return (
    <>
      {/* 🆕 D-1608 — **آخرُ قسم: شخصيات لوبز AI** (أحمد ٣١ أكتوبر: «الأعضاء فقط» ثمّ «في آخر قسم») — بابُ متابعتها، ومراجعاتُها
         تظهر في «النشاط» بعدها (D-1605). **والمتابعةُ على حافّة الوجه هنا في اللوحة** خلافاً لأقسامها: القسمُ خمسةٌ لا «كلَّ» لها */}
      <SectionHead icon="sparkle-star" color={tokens.accent} title={PERSONA_BOARD.title[lang]} />
      <Text size={12} muted style={{ marginTop: -6, marginBottom: 10 }}>{PERSONA_BOARD.hint[lang]}</Text>
      {/* 🆕 D-1608b — **صفٌّ واحدٌ يُمرَّر** (أحمد ٣١ أكتوبر: «خلها صف واحد و تمرر فيه») بدل شبكة ٣+٢: نصفُ الارتفاع ولا خانةَ
          فارغة. الصفُّ الأفقيُّ نفسُه الذي تحمله القوائمُ في هذه اللوحة (`ListsRow`): يلامس حافّتي الشاشة، والبطاقةُ ١١٢ فتظهر
          ثلاثٌ ونصف — النصفُ يقول إنّ وراءها المزيد */}
      <ReadingRow showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }} style={{ marginHorizontal: -PAGE_PAD }}>
        <View style={{ width: PAGE_PAD - 10 }} />
        {rows.map((p, i) => (
          <View key={p.id} style={{ width: PERSONA_CARD_W, flexDirection: "row" }}>
            <LeaderCard
              p={p}
              mode="featured"
              rank={i + 1}
              doors={doors}
              follow={
                acts.signedIn && acts.meId && p.id !== acts.meId
                  ? { state: acts.followState(p.id, ids.has(p.id), asked.has(p.id)), onPress: () => acts.follow(p.id, ids.has(p.id), asked.has(p.id)) }
                  : null
            }
              stats={{ main: personaReviewsLabel(p.reviews, locale), sub: personaOf(p.id)?.tastes[lang] ?? "" }}
            />
          </View>
        ))}
        <View style={{ width: PAGE_PAD - 10 }} />
      </ReadingRow>
    </>
  );
}

/** «عرض الكل» — قسمٌ واحدٌ بعشرة (D-264)، وبابُ رجوعٍ نصّيٌّ فوقه كالويب */
function BoardAll({ section, doors, acts, onBack }: { section: BoardSection; doors: CardDoors; acts: CommunityActs; onBack: () => void }) {
  const { t, tokens } = useApp();
  const q = useQuery({
    queryKey: ["community", "people", section] as const,
    queryFn: async () => (await api<CommunityPeopleAllPayload>(`/api/v1/community/people?all=${section}`)).data,
    staleTime: 60_000,
  });
  const x = q.data;
  const ids = useMemo(() => new Set(x?.following_ids ?? []), [x]);
  const asked = useMemo(() => new Set(x?.requested_ids ?? []), [x]);
  const title =
    section === "veterans" ? t.peopleBoardVeterans
    : section === "featured" ? t.peopleBoardFeatured
    : section === "top" ? t.peopleBoardTop
    : section === "rising" ? t.peopleBoardRising
    : section === "reviews" ? t.peopleBoardTopReview
    : t.peopleBoardSavedLists;
  return (
    <View>
      <Pressable onPress={onBack} hitSlop={8} style={{ alignSelf: "flex-start", marginBottom: 14 }}>
        <Text size={12} muted>‹ {t.backAria}</Text>
      </Pressable>
      <Text size={15} weight="700" style={{ marginBottom: 10 }}>{title}</Text>
      {!x ? (
        <ActivityIndicator color={tokens.accent} style={{ marginTop: 24 }} />
      ) : x.leaders && x.leaders.length ? (
        <Grid rows={x.leaders} mode={section === "veterans" ? "veterans" : section === "featured" ? "featured" : section === "rising" ? "rising" : "top"} doors={doors} follow={{ acts, ids, asked }} />
      ) : x.reviews && x.reviews.length ? (
        <View style={{ gap: 10 }}>{x.reviews.map((r) => <TopReviewCard key={`${r.id}-${r.mediaType}-${r.tmdbId}`} r={r} doors={doors} />)}</View>
      ) : x.lists && x.lists.length ? (
        <View style={{ gap: 12 }}>
          {x.lists.map((l) => (
            <ListCard
              key={l.id}
              /* T630 (س٨٠ «أ») — «الكل» بعرض الشاشة: ملصقٌ ثالث من ٤٠٠ فأعرض */
              wide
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
              }}
              onPress={() => doors.onList(l.id)}
            />
          ))}
        </View>
      ) : (
        <Text size={14} muted style={{ textAlign: "center", paddingVertical: 32 }}>{t.peopleTabEmpty}</Text>
      )}
    </View>
  );
}
