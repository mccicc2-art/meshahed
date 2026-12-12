import { ReviewText } from "../title/ReviewText";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ReviewImageCarousel } from "../reviewImages/ReviewImages";
import { useMessagesPane } from "../messages/pane";
import { ActivityIndicator, BackHandler, FlatList, I18nManager, Keyboard, Platform, Pressable, ScrollView, StyleSheet, View, type TextInputInstance, type ViewInstance } from "react-native";
import Svg, { Defs, LinearGradient as SvgGradient, Rect, Stop } from "react-native-svg";
import { Image } from "expo-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigationContainerRef, useRouter } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, isGuest, qk, softGet, useGuestUpgrade, write } from "../api";
import { CONFIG } from "../config";
import { shortPath } from "@/core/shareLink";
import { LinkSharePreview } from "../share/LinkSharePreview";
import { ReviewShareSheet, episodeReviewPath, ratingOnlyPath, shareReviewImage } from "../community/ReviewShareSheet";
import { useApp } from "../state";
import { shell, type NativeRoot } from "../shell";
import { BackChevron, Button, Text, TopBar, TOP_BAR_H, type ToastTone } from "../ui";
import { Icon, STAR } from "../icons";
import { radius, statusBarStyleOf } from "../theme";
import { useLayout } from "../layout";
import { haptic } from "../haptics";
import { posterFor } from "../poster";
import { ToastHost, type ToastHostRef } from "../HoldHost";
import { IdentityBadges, NameRow, identityFlags } from "../IdentityBadges";
import { Sheet } from "../library/Sheet";
import { DropMenu, measureAnchor, type Anchor } from "../library/HoldMenu";
import { afterPaint, span } from "../perfMarks";
import { takeNetOf, timeNet } from "../title/netTiming";
import { errorText, mirrorFeedLike, mirrorThreadLike, type LikeRef } from "../community/communityActs";
import { type Draft } from "./Composer";
import { ChatDock, useKeyboardInset, usePicUpload } from "../messages/chatDock";
import { ReplyQuote, TitleQuote } from "../messages/ReplyQuote";
import { MentionList, useMentions } from "../messages/mentions";
import { Chip } from "../library/Chip";
import { SortCycle } from "../library/SortCycle";
import { airedEpisodes, episodeBulletin, episodeRoomRows, episodeStats, episodeTitle, generalRows, latestBulletin, talkEpisodeKey, type EpisodeRef, type EpisodeStat } from "@/core/talkEpisodes";
import { seasonQuery } from "../title/SeasonAccordion";
import { PersonaAltButton, ReviewSheet, communityKey } from "../title/TitleCommunity";
import { episodeKeyQ } from "../title/EpisodeScreen";
import { extrasKey } from "../title/TitleExtras";
import { askTitleTab, previousRoute } from "../title/tabAsk";
import { rememberRoom } from "./recentRooms";
import { Segmented } from "../library/ToolsSheet";
import { formatDateShort, timeAgoShort } from "@/core/when";
import type { PersonLite } from "@/core/people";
import type { FollowsPayload, SearchTitle } from "../contracts";
import { ReplyItem, TEMP } from "./ReplyItem";
import { backdropUrl } from "@/core/media";
import { num } from "@/core/i18n";
import { displayNameOf, profileHref } from "@/core/people";
import { stackAboveRoots } from "../nativeStack";
import { orderThread, orderTalk, buildTree, countUnder, canReplyTo, focusView, PEEK } from "@/core/threadOrder";
import type { ThreadPayload, ThreadRow, ThreadTarget, ThreadReplyResult, LikeBody, ToggleEpisodeBody, TrackResult, RateBody, EpisodeRateBody } from "../contracts";
import type { ReviewImage } from "@/core/reviewImages";
import { openProfile as pushProfile, profileHandleOf } from "../member/open";
import { useHomeDoor } from "../homeDoor";
import { shareLink } from "../shareSheet";

/**
 * ====== «النقاش» أصليّاً — شاشةٌ واحدةٌ لثلاثة أبواب · Phase 11-M · M3 (خطّة §٣) ======
 *
 * 🔑 **غرفةُ العمل · منشورُ لوبز · الرأيُ** من حمولةٍ واحدة (`GET /api/v1/thread`) تقرؤها صفحاتُ الويب الثلاث نفسُها،
 * **وخيطٌ واحدٌ بقواعد `ThreadReplies`** (`core/threadOrder.ts` — الترتيبُ والشجرةُ والعمقُ ٣ في الطرفين): الغرفةُ
 * متداخلةٌ بالأصوات والقلوب والصورة والـGIF و«فيها حرق»؛ المنشورُ والرأيُ ردٌّ تحت الجذر. **والرابعُ (مراجعاتُ القائمة)
 * أصليٌّ منذ L2**. الويبُ يبقى صاحبَ الرابط العامّ ووصف البحث (D-221) — والمشاركةُ تشاركه.
 *
 * 🔑 **الكتابةُ تفاؤليّةٌ في الكاش** (نهجُ `communityActs`): الردُّ يُدرج باهتاً بمعرّفٍ مؤقّتٍ ثمّ يأخذ معرّفَه وصاحبَه
 * (D-241) · القلبُ والصوتُ ينقلبان فورَ اللمس (D-305) · الحذفُ يُسحب من مكانه (D-047) — **والفشلُ يُرجع ويقول السبب**
 * بالرسالة العابرة الواحدة. **والترتيبُ لا يتحرّك تحت الإصبع**: الأصواتُ تُعيد الترتيبَ في الفتحة التالية (D-008)،
 * والردُّ الجديدُ يقع في موضعه الزمنيّ كما في الويب.
 *
 * ⚖️ **الصندوقُ ورقةٌ وسطى لا حقلٌ تحت السطر** (حجّتُها في رأس `Composer`)، **و⋯ ورقةٌ سفليّةٌ لا قائمةٌ منسدلة** —
 * الورقةُ الواحدةُ في التطبيق (القاعدة ٣).
 */
export type ThreadRoute =
  | { t: "talk"; kind: "tv" | "movie" | "general"; id: number }
  | { t: "post"; key: string }
  /* 🆕 T807 — `s`/`e` معاً: خيطُ مراجعة حلقة (الهجرة ٣٠٤) — الشاشةُ نفسُها برأسٍ يقول موسمَها وحلقتَها */
  | { t: "review"; kind: "tv" | "movie"; id: number; user: string; s?: number; e?: number };

const epOf = (r: ThreadRoute): { s: number; e: number } | null => (r.t === "review" && r.s != null && r.e != null ? { s: r.s, e: r.e } : null);

export const threadKey = (r: ThreadRoute) => {
  const ep = epOf(r);
  return (
    r.t === "post" ? ["thread", "post", r.key] : r.t === "talk" ? ["thread", "talk", r.kind, r.id] : ep ? ["thread", "review", r.kind, r.id, r.user, ep.s, ep.e] : ["thread", "review", r.kind, r.id, r.user]
  ) as readonly unknown[];
};

/** 🆕 1.12.7 — الاستعلامُ الواحد: الشاشةُ وبابُها (`openThreadPath` يبدأ الجلبَ قبل الدفع) يطلبان بالمفتاح والدالّة نفسيهما */
export const threadQuery = (r: ThreadRoute) => ({
  queryKey: threadKey(r),
  /* 🆕 R53 — **الغرفةُ لا تنتظر الجلسة** (فيديو أحمد ٢١ أكتوبر: بعد إقفال التطبيق «الدخول للنقاش جدا طوّل .. مره يطول مره لا»):
     علاماتُ جواله في الدقيقة نفسِها — `token.wait=21139 why=noack` ثمّ `thread.open=3319`: الشاشةُ انتظرت ٢١ ثانيةً رمزاً لم يصل
     (تجديدٌ علق على أوّل اتّصال، ثمّ جسرٌ لم يردّ). والنقاشُ عامٌّ يقرؤه الزائر: **`softGet`** (D-1141) يجلبه زائراً فوراً،
     و`useGuestUpgrade` يعيد الجلبَ لحظةَ يصل الرمز. وردُّ الزائر آمنٌ للحرق: لا حلقاتٍ مشاهَدة ⇒ كلُّ غرفةِ حلقةٍ مغطّاة */
  /* 🆕 PF-05 (وكيل الأداء ٨ ديسمبر) — الرحلةُ وحصّةُ الخادم (`Server-Timing` · `total`) تُحفظ للغرفة، و`thread.open` يأخذها حين يُرسم
     من الشبكة — والطلبُ الذي بدأ قبل الدفع (`openThreadPath`) يُحسب كما هو: الرحلةُ رحلتُه لا انتظارُ الشاشة */
  queryFn: async () => softGet<ThreadPayload>(`/api/v1/thread?${query(r)}`, undefined, timeNet(threadNetKey(r))),
  staleTime: 30_000,
});

/** 🆕 PF-05 — مفتاحُ رحلة الغرفة في `netTiming` (يقرؤه `thread.open`): استعلامُها نفسُه، فلا تُنسب رحلةُ غرفةٍ لأخرى */
const threadNetKey = (r: ThreadRoute) => `thread:${query(r)}`;

function query(r: ThreadRoute): string {
  if (r.t === "post") return `t=post&key=${encodeURIComponent(r.key)}`;
  if (r.t === "talk") return `t=talk&kind=${r.kind}&id=${r.id}`;
  const ep = epOf(r);
  return `t=review&kind=${r.kind}&id=${r.id}&user=${r.user}${ep ? `&s=${ep.s}&e=${ep.e}` : ""}`;
}

function targetOf(r: ThreadRoute): ThreadTarget {
  if (r.t === "post") return { kind: "post", key: r.key };
  if (r.t === "talk") return { kind: "talk", tmdb_id: r.id, media_type: r.kind };
  const ep = epOf(r);
  return ep ? { kind: "review", user_id: r.user, tmdb_id: r.id, media_type: "tv", season: ep.s, episode: ep.e } : { kind: "review", user_id: r.user, tmdb_id: r.id, media_type: r.kind };
}

type Item =
  | { type: "row"; row: ThreadRow; depth: number; indented: boolean; toName: string | null; link?: "up" | "down" | null; open?: boolean }
  | { type: "more"; rootId: string; rest: number }
  /* 🆕 R55 — صفحةُ السطر: «ردّاً على فلان» فوقه، وعنوانُ قسم ردوده، و«عرض رد آخر» تحت ردِّ صاحبها */
  | { type: "parent"; row: ThreadRow }
  | { type: "heading"; count: number }
  | { type: "author-more"; parentId: string };

/**
 * 🆕 M3-fix — **ذاكرةُ الغرفة عند الخروج إلى بابٍ ويبيّ** (أحمد: «المفترض يرجعني مكان ما كنت بالضبط»): الشاشةُ تُنزَل
 * لتظهر الصفحة ثمّ تُدفع ثانيةً عند العودة (`nativeStack.ts`)، فحالتُها تُحفظ هنا لا في الشاشة. تُكتب عند الخروج
 * وتُستهلك في التركيب التالي، **وتشيخ بعد عشر دقائق** — فتحٌ لاحقٌ للغرفة نفسِها من مكانٍ آخر يبدأ من أعلاها.
 */
const threadView = new Map<string, { y: number; toggled: string[]; expanded: string[]; at: number }>();
const VIEW_TTL_MS = 10 * 60_000;

export function ThreadScreen({ route, from, compose = false, focus = null, episode = null }: { route: ThreadRoute; from: NativeRoot | "web"; compose?: boolean; focus?: string | null; /** 🆕 T782 — غرفةُ حلقةٍ بعينها من صفحة الحلقة */ episode?: EpisodeRef | null }) {
  const { t, tokens, locale, themeId: themeIdForHero } = useApp();
  const router = useRouter();
  const nav = useNavigationContainerRef();
  const qc = useQueryClient();
  const safe = useSafeAreaInsets();
  /* 🆕 T753 — في لوحة الرسائل (وجهةُ إشعارٍ بجانب القائمة): الشريطُ العلويُّ للّوحتين فلا حاشيةَ ساعةٍ، والرجوعُ يطوي اللوحة */
  const pane = useMessagesPane();
  const inPane = pane?.role === "page";
  const insets = useMemo(() => (inPane ? { ...safe, top: 0 } : safe), [inPane, safe]);
  const { tier } = useLayout();
  const key = useMemo(() => threadKey(route), [route]);
  const q = useQuery({ ...threadQuery(route), queryKey: key });
  const d = q.data ?? null;
  const guest = isGuest(d);
  const up = useGuestUpgrade(guest, q.refetch);
  /* 🆕 D-1495/D-1496 — نقاشُ الحلقات (أحمد ٢٠ أكتوبر): الحلقةُ المختارة (`null` = «الكل» — والغرفةُ تفتح عليها: «خليها الكل»)،
     وترتيبُ «الأحدث ⌄»، ومفتاحُ «حرق الأحداث». حالةُ عرضٍ في الشاشة — التصفيةُ في اليد والخيطُ كاملٌ من الخادم */
  /* 🆕 T782 — صفحةُ الحلقة تفتح غرفتَها مباشرةً («نقاش الحلقة»): تبويبُ «الحلقات» وغرفتُها، والرجوعُ منها إلى القائمة كما كان */
  const [pick, setPick] = useState<EpisodeRef | null>(episode);
  const [talkSort, setTalkSort] = useState<"latest" | "active">("latest");
  const [revealAll, setRevealAll] = useState(false);
  /* 🆕 D-1508 — **«عام» و«الحلقات»** (أحمد ٢١ أكتوبر): المسلسلُ وحدَه بمستويين — «عام» كلامُ الناس عنه كلِّه، و«الحلقات»
     قائمةٌ تفتح غرفةَ كلِّ حلقة (`pick`). منتقيا الموسم والحلقة (D-1495) سقطا: القائمةُ نفسُها هي المنتقي، والفيلمُ بلا تبويب */
  const [tab, setTab] = useState<"general" | "episodes">(episode ? "episodes" : "general");
  const [epSeason, setEpSeason] = useState<number | null>(episode ? episode.season : null);

  /* `thread.open`: من التركيب إلى أوّل رسمٍ فيه حمولة — `cached` يفصل الكاش عن الشبكة (نهجُ `community.open`) */
  const [[endOpen, openedCached]] = useState(() => {
    const cached = qc.getQueryData(key) ? 1 : 0;
    return [span("thread.open", { cached, screen: route.t }), cached] as const;
  });
  const opened = useRef(false);
  useEffect(() => {
    if (!d || opened.current) return;
    opened.current = true;
    /* 🆕 PF-05 — من الشبكة: `rtt` و`srv` (نهجُ `title.open`)؛ من الكاش لا رحلةَ تخصّه */
    afterPaint(() => endOpen((openedCached ? null : takeNetOf(threadNetKey(route))) ?? undefined));
  }, [d, endOpen, openedCached, route]);
  /* 🆕 R56 — «زرتها مؤخراً» في بحث «Discussions»: الغرفةُ نفسُها لا صفحاتُ أسطرها */
  const remembered = useRef(false);
  useEffect(() => {
    /* 🆕 R58 — «النقاش العام» مثبّتٌ فوق القائمة أصلاً: لا يُحفظ في «زرتها مؤخراً» */
    if (!d || remembered.current || route.t !== "talk" || route.kind === "general" || focus) return;
    remembered.current = true;
    rememberRoom({ kind: route.kind, id: route.id, title: d.work.title, poster: d.work.poster_path });
  }, [d, route, focus]);

  const toastHost = useRef<ToastHostRef>(null);
  /* D-1326 — النغمةُ تُعلَن حيث يُعرف المعنى: نجاحٌ أخضر · معلومةٌ محايدة · والغائبُ خطأٌ كما كان */
  const say = useCallback((text: string, tone?: ToastTone) => toastHost.current?.say(text, undefined, undefined, tone), []);
  const fail = useCallback((e: unknown) => say(errorText(t, e)), [say, t]);

  /* ——— 🆕 D-1443 — خانةُ الرسائل في النقاش (أحمد ١٦ أكتوبر: «كل المزايا اللي عملناها في الرسائل الخاصة اعملها في المناقشات حتى
     طريقة الكيبورد»، «١ أ»): الحقلُ ثابتٌ تحت الغرفة بدل الورقة الوسطى وزرِّ ✎ (D-1032 منقوض)، و«+» يفتح لوحةً مكانَ لوحة
     المفاتيح (صورة · GIF · بحث لوبز) والحقلُ يصير بحثَها، و«رد» يضع «ردّاً على فلان» فوقه، و`@` يكمل أسماءَ من كتبوا هنا ——— */
  const rootRef = useRef<ViewInstance>(null);
  const kb = useKeyboardInset(rootRef);
  const inputRef = useRef<TextInputInstance>(null);
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState<ThreadRow | null>(null);
  const [spoiler, setSpoiler] = useState(false);
  const [attach, setAttach] = useState(false);
  const attachRef = useRef(false);
  attachRef.current = attach;
  const closeAttach = useCallback(() => setAttach(false), []);
  const toggleAttach = useCallback(() => {
    if (attachRef.current) {
      setAttach(false);
      inputRef.current?.focus();
    } else {
      Keyboard.dismiss();
      setAttach(true);
    }
  }, []);
  const { pic, setPic, pickImage } = usePicUpload(say, { thread: true });
  const pickRef = useRef<EpisodeRef | null>(null);
  pickRef.current = pick;

  /* ——— الملاحة ——— */
  /* 🆕 D-1611 — ضغطةٌ مطوّلةٌ على الرجوع ترجع إلى أوّل التبويب (`useHomeDoor`) */
  const home = useHomeDoor();
  const back = useCallback(() => {
    if (inPane) return pane.closePage();
    if (router.canGoBack()) router.back();
    else router.replace("/web");
  }, [router, inPane, pane]);
  useEffect(() => {
    if (Platform.OS !== "android") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      /* 🆕 D-1443 — لوحةُ «+» مفتوحة ⇒ الرجوعُ يغلقها أوّلاً (كالرسائل) */
      if (attachRef.current) {
        setAttach(false);
        return true;
      }
      /* 🆕 D-1508 — غرفةُ حلقةٍ مفتوحة ⇒ الرجوعُ إلى قائمة «الحلقات» لا خروجٌ من النقاش */
      if (pickRef.current) {
        setPick(null);
        return true;
      }
      back();
      return true;
    });
    return () => sub.remove();
  }, [back]);
  const leave = useCallback(() => {
    if (router.canDismiss()) router.dismissAll();
    else router.replace("/web");
  }, [router]);
  const [leaving, setLeaving] = useState(false);
  const openWeb = useCallback(
    (path: string) => {
      /* 🆕 11-N · N1 — ملفُّ الشخص أصليٌّ: رابطُه لا يفتح الويب (`member/open.ts`) */
      { const who = profileHandleOf(path); if (who) return pushProfile(router, who, from); }
      if (leaving) return;
      setLeaving(true);
      /* M3-fix — موضعُ القراءة والشجرةُ المفتوحة تُحفظ، وما فوق الجذر يُلتقط، فالرجوعُ من الصفحة يعيد الغرفةَ كما تُركت */
      threadView.set(JSON.stringify([key, focus]), { y: scrollY.current, toggled: [...openNow.current.toggled], expanded: [...openNow.current.expanded], at: Date.now() });
      const resume = from === "web" ? undefined : stackAboveRoots(nav.getRootState());
      void shell.open(path, from === "web" ? undefined : { returnTo: from, resume }).then((layered) => {
        setLeaving(false);
        /* 🆕 K3b — ظهرت طبقةً فوق الغرفة ⇒ الغرفةُ تبقى تحتها (موضعُ القراءة حيٌّ لا يُستعاد) */
        if (layered) return;
        /* 🔴 M3-fix — **تُنزَل الشاشاتُ كلُّها لا هذه وحدَها** (بلاغُ خالد بتسجيل ٢٨ سبتمبر: صورةُ الشخص في غرفةٍ فُتحت
           من «المجتمع» أعادته إلى «المجتمع» لا إلى ملفّه). الـWebView جذرُ المكدّس (D-1075)، والغرفةُ من جذرٍ فوق
           مجموعة التبويبات لا فوق الويب — `back()` كان يكشف «المجتمع» والصفحةُ فُتحت تحته لا تُرى. والعودةُ من الملفّ
           إلى الجذر بـ`returnTo` كما في كلِّ باب. */
        leave();
      });
    },
    [leaving, from, leave, key, nav, router, focus],
  );
  const openTitle = useCallback(() => {
    /* 🆕 R58 — «النقاش العام» بلا عملٍ تُفتح صفحتُه */
    if (!d || d.work.media_type === "general") return;
    router.push({ pathname: "/title/[kind]/[id]", params: { kind: d.work.media_type, id: String(d.work.tmdb_id), from: from === "web" ? "web" : from } });
  }, [router, d, from]);
  /* 🆕 T502 — صفُّ «المراجعات» يفتح تبويبَها في صفحة العمل (أحمد «٥ أ»): إن كانت صفحةُ العمل نفسُها تحت الغرفة رجع إليها
     وتحوّل تبويبُها، وإلّا دُفعت مفتوحةً عليه — لا نسخةَ ثانيةً من الصفحة فوق الأولى (`tabAsk.ts`) */
  const openReviews = useCallback(() => {
    if (!d || d.work.media_type === "general") return;
    const kind = d.work.media_type;
    const id = d.work.tmdb_id;
    haptic.pick();
    askTitleTab(kind, id, "community");
    const prev = previousRoute(nav.getRootState());
    if (prev && prev.name === "title/[kind]/[id]" && prev.params.kind === kind && Number(prev.params.id) === id && router.canGoBack()) {
      router.back();
      return;
    }
    router.push({ pathname: "/title/[kind]/[id]", params: { kind, id: String(id), from: from === "web" ? "web" : from } });
  }, [d, nav, router, from]);
  /* 🆕 R55 — صفحةُ السطر شاشةٌ فوق الغرفة (`?r=`)، فالرجوعُ خطوةٌ واحدة كتويتر؛ والمفتاحُ واحدٌ فالصفحةُ ترسم من الكاش فوراً */
  const openRow = useCallback(
    (row: ThreadRow) => {
      if (route.t !== "talk" || row.id === focus) return;
      haptic.pick();
      /* 🆕 R56 — المراجعةُ تُفتح في صفحتها (ردودُها هناك؛ أحمد: «اذا كتبت ف نقاش العمل لا يظهر في ريفيو») */
      if (row.review) {
        router.push({ pathname: "/review/[kind]/[id]/[user]", params: { kind: route.kind, id: String(route.id), user: row.review.user_id, from: from === "web" ? "web" : from } });
        return;
      }
      router.push({ pathname: "/talk/[kind]/[id]", params: { kind: route.kind, id: String(route.id), r: row.id, from: from === "web" ? "web" : from } });
    },
    [route, focus, router, from],
  );
  /* 🆕 T530 — مراجعةٌ فيها نصٌّ: «المراجعة كاملة» أم «التقييم فقط» قبل المشاركة (`ReviewShareSheet`) */
  const [sharePick, setSharePick] = useState(false);
  const [linkPrev, setLinkPrev] = useState(false);
  /* 🆕 T917 — مسارُ الرأي: رأيُ الحلقة رابطُه رابطُ الحلقة (`?s=&e=`) — كان `share_path` يشارك المسلسلَ كلَّه */
  const reviewPath = d
    ? d.head.kind === "review" && d.head.episode
      ? episodeReviewPath(d.work.tmdb_id, d.head.author.id, d.head.episode.season, d.head.episode.episode)
      : d.share_path
    : null;
  const shareNow = useCallback(
    (ratingOnly: boolean) => {
      if (!d || !reviewPath) return Promise.resolve();
      /* 🆕 T647 — الرابطُ القصير (`/s/ahmed/t4607`): المسارُ الأصليُّ يبقى لصورة الرأي (`…/card`) */
      const author = d.head.kind === "review" ? d.head.author.username : null;
      const path = shortPath(ratingOnly ? ratingOnlyPath(reviewPath) : reviewPath, { author, lang: locale });
      const url = `${CONFIG.apiBase}${path}`;
      /* 🆕 T976 — من داخل المعاينة: الرفضُ يُعاد فتكتبه المعاينةُ فيها */
      return shareLink(d.work.title, url).then(() => undefined);
    },
    [d, reviewPath, locale],
  );
  const share = useCallback(() => {
    if (!d) return;
    /* 🆕 T917 (أحمد ١١ ديسمبر «س٤٠ أ») — كلُّ رأيٍ له درجةٌ (عملاً أو حلقةً) يفتح ورقةَ الخطوتين: «مشاركة رابط» أم «تصدير صورة».
       وشخصيّةُ AI بلا درجةٍ وما ليس رأياً يُشارَك رابطُه مباشرة */
    /* رأيُ حلقةٍ لغيري بلا نصٍّ لا صورةَ عامّةً له (`episode_review_of` يطلب نصّاً) ⇐ رابطُه وحده */
    const imageless = d.head.kind === "review" && !!d.head.episode && !d.head.mine && !d.head.review?.trim();
    if (d.head.kind === "review" && d.head.rating != null && !imageless) setSharePick(true);
    /* 🆕 T976 — وما سواه يعاين بطاقةَ العمل قبل رابطه (أحمد ١٢ ديسمبر)؛ والنقاشُ العامُّ بلا عملٍ لا بطاقةَ له فيُشارك رابطُه مباشرة */
    else if (d.work.media_type !== "general" && reviewPath) setLinkPrev(true);
    else void shareNow(false).catch(() => say(t.shareLinkFailed, "error"));
  }, [d, shareNow, say, t, reviewPath]);

  /* ——— الكاش: كلُّ فعلٍ يعدّل الحمولةَ ويُرجعها عند الفشل ——— */
  const patch = useCallback((fn: (p: ThreadPayload) => ThreadPayload) => qc.setQueryData<ThreadPayload>(key, (p) => (p ? fn(p) : p)), [qc, key]);
  const patchRow = useCallback((id: string, fn: (r: ThreadRow) => ThreadRow) => patch((p) => ({ ...p, rows: p.rows.map((r) => (r.id === id ? fn(r) : r)) })), [patch]);
  const busy = useRef(new Set<string>());

  /* ——— الشجرة ——— */
  /* 🆕 M3-fix — عودةٌ من بابٍ ويبيّ (ملفُّ شخص): الشجرةُ كما تُركت وموضعُ القراءة نفسُه — تُستهلك الذاكرةُ مرّةً */
  const [restored] = useState(() => {
    const k = JSON.stringify([key, focus]);
    const v = threadView.get(k);
    threadView.delete(k);
    return v && Date.now() - v.at < VIEW_TTL_MS ? v : null;
  });
  const [toggled, setToggled] = useState<ReadonlySet<string>>(() => new Set(restored?.toggled));
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set(restored?.expanded));
  /* يقرؤه `openWeb` (معرَّفٌ فوق) لحظةَ الخروج — مرجعٌ لا تبعيّة، فلا يُعاد بناءُ الباب مع كلِّ طيّ */
  const openNow = useRef({ toggled, expanded });
  openNow.current = { toggled, expanded };
  const listRef = useRef<FlatList<Item>>(null);
  const scrollY = useRef(0);
  const pendingY = useRef(restored && restored.y > 0 ? restored.y : null);
  const restoreTo = useCallback((contentH: number) => {
    const y = pendingY.current;
    if (y == null || contentH < y) return;
    pendingY.current = null;
    listRef.current?.scrollToOffset({ offset: y, animated: false });
  }, []);
  const nested = !!d?.nested;
  /* 🆕 D-1508 — مسلسلٌ في غرفته ⇒ المستويان؛ والحلقاتُ التي شاهدها القارئ تقرّر الغطاء والقفل */
  const tvTalk = d?.head.kind === "talk" && d.work.media_type === "tv" && (d.head.seasons ?? []).length > 0;
  const watchedEps = useMemo(() => new Set(d?.head.kind === "talk" ? d.head.watched_eps ?? [] : []), [d]);
  const epList = tvTalk && tab === "episodes" && !pick;
  const unwatchedRoom = !!pick && !watchedEps.has(talkEpisodeKey(pick.season, pick.episode));
  const { items, tree, nameOf, postCount } = useMemo(() => {
    const talk = d?.head.kind === "talk";
    const base = d ? (talk ? (tvTalk ? (pick ? episodeRoomRows(d.rows, pick) : tab === "general" ? generalRows(d.rows) : []) : d.rows) : d.rows) : [];
    const rows = d ? (talk ? orderTalk(base, talkSort) : orderThread(base, { votes: d.has_votes, plusFirst: !d.has_votes && d.head.kind === "review" })) : [];
    const tr = buildTree(rows, nested);
    const names = new Map(rows.map((r) => [r.id, displayNameOf(r.person, t.anonymousUser)]));
    const isOpen = (id: string) => {
      const auto = (tr.kids.get(id) ?? []).some((c) => c.mine);
      return toggled.has(id) ? !auto : auto;
    };
    const branch = (parent: string, top: string, out: { r: ThreadRow; toName: string | null }[] = []) => {
      for (const c of tr.kids.get(parent) ?? []) {
        out.push({ r: c, toName: c.parent_id === top ? null : names.get(c.parent_id ?? "") ?? null });
        if (isOpen(c.id)) branch(c.id, top, out);
      }
      return out;
    };
    const out: Item[] = [];
    /* 🆕 R55 — **صفحةُ السطر** (أحمد ٢١ أكتوبر، «١ أ»): السطرُ نفسُه، ثمّ ردودُه المباشرةُ بترتيب الغرفة، وتحت كلٍّ منها أوّلُ ردٍّ
       لصاحب الصفحة موصولاً بخطّ و«عرض رد آخر» إن زاد (`focusView`). الحمولةُ حمولةُ الغرفة نفسُها (المفتاحُ واحد)، فلا جلبَ ثانياً */
    if (nested && focus && d) {
      const all = buildTree(d.rows, true);
      const fv = focusView(d.rows, focus, (r) => r.person.id, talkSort);
      if (fv.focus) {
        /* النشرةُ أبٌ تقنيٌّ لمنشور الحلقة (`episodeRoomRows` يرفعه جذراً) — فلا «ردّاً على» فوقه */
        if (fv.parent && !fv.parent.bulletin) out.push({ type: "parent", row: fv.parent });
        out.push({ type: "row", row: fv.focus, depth: all.depth.get(fv.focus.id) ?? 0, indented: false, toName: null });
        if (fv.count) out.push({ type: "heading", count: fv.count });
        for (const x of fv.items) {
          if (x.kind === "more") out.push({ type: "author-more", parentId: x.parentId });
          else out.push({ type: "row", row: x.row, depth: all.depth.get(x.row.id) ?? 1, indented: false, toName: null, link: x.link, open: true });
        }
      }
      return { items: out, tree: all, nameOf: new Map(d.rows.map((r) => [r.id, displayNameOf(r.person, t.anonymousUser)])), postCount: 0 };
    }
    /* 🆕 R55 — والغرفةُ **جذورٌ وحدَها** بعدد ما تحتها؛ الفروعُ المطويّةُ و«عرض N ردود» سقطت إلى صفحة كلِّ سطر */
    if (nested) {
      for (const r of tr.roots) out.push({ type: "row", row: r, depth: 0, indented: false, toName: null, open: true });
      return { items: out, tree: tr, nameOf: names, postCount: base.filter((r) => !r.bulletin).length };
    }
    for (const r of tr.roots) {
      out.push({ type: "row", row: r, depth: 0, indented: false, toName: !nested && r.parent_id ? names.get(r.parent_id) ?? null : null });
      if (!nested || !isOpen(r.id)) continue;
      const flat = branch(r.id, r.id);
      const shown = expanded.has(r.id) ? flat : flat.slice(0, PEEK);
      for (const x of shown) out.push({ type: "row", row: x.r, depth: tr.depth.get(x.r.id) ?? 1, indented: true, toName: x.toName });
      if (flat.length > shown.length) out.push({ type: "more", rootId: r.id, rest: flat.length - shown.length });
    }
    return { items: out, tree: tr, nameOf: names, postCount: base.filter((r) => !r.bulletin).length };
  }, [d, nested, toggled, expanded, t.anonymousUser, pick, talkSort, tvTalk, tab, focus]);
  /* 🆕 T509 — **الإشعارُ يفتح على الردِّ نفسِه** (أحمد «١٤ ب»): في المراجعة والخبر `?r=` لا صفحةَ له (الغرفةُ وحدَها لها صفحةُ
     السطر، R55) — الشاشةُ تنزل إليه مرّةً وتُضيئه لحظة. ضغطٌ مؤجَّل: القائمةُ تحتاج رسمَ الصفوف قبل أن تقفز إليها */
  const [lit, setLit] = useState<string | null>(null);
  const flashed = useRef(false);
  useEffect(() => {
    if (nested || !focus || flashed.current) return;
    const index = items.findIndex((it) => it.type === "row" && it.row.id === focus);
    if (index < 0) return;
    flashed.current = true;
    const go = setTimeout(() => {
      pendingY.current = null;
      listRef.current?.scrollToIndex({ index, viewPosition: 0.35, animated: true });
      setLit(focus);
    }, 250);
    const off = setTimeout(() => setLit(null), 2200);
    return () => {
      clearTimeout(go);
      clearTimeout(off);
    };
  }, [nested, focus, items]);
  const toggle = useCallback((id: string) => {
    haptic.pick();
    setToggled((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }, []);

  /* ——— الأفعال على السطر ——— */
  const like = useCallback(
    (row: ThreadRow) => {
      const k = `like:${row.id}`;
      if (busy.current.has(k)) return;
      busy.current.add(k);
      haptic.pick();
      const was = row.liked_by_me;
      /* 🆕 D-1612 — والخطُّ والخيوطُ الأخرى المحفوظةُ لهذا الشيء ترى القلبَ نفسَه (`mirror*` في `communityActs`) */
      const ref: LikeRef | null =
        row.review && d && d.work.media_type !== "general"
          ? { t: "review", user: row.review.user_id, tmdb: d.work.tmdb_id, media: d.work.media_type }
          : row.id.startsWith(TEMP) ? null : { t: "post", id: row.id };
      const set = (on: boolean) => {
        patchRow(row.id, (r) => ({ ...r, liked_by_me: on, likes: Math.max(0, r.likes + (on ? 1 : -1)) }));
        if (ref) {
          mirrorFeedLike(ref, on);
          mirrorThreadLike(ref, on);
        }
      };
      set(!was);
      /* 🆕 R56 — مراجعةُ صفحة العمل: قلبُها قلبُ المراجعة نفسِها (المسارُ الذي تكتبه صفحتُها) لا جدولُ المنشورات */
      const req = row.review && d && d.work.media_type !== "general"
        ? write("/api/v1/community/like", { target: "review", user_id: row.review.user_id, tmdb_id: d.work.tmdb_id, media_type: d.work.media_type, on: !was } satisfies LikeBody)
        : write("/api/v1/thread/like", { post_id: row.id, on: !was, ...(route.t === "review" ? { scope: "review" as const } : route.t === "post" ? { scope: "news" as const } : {}) });
      req
        .catch((e: unknown) => {
          set(was);
          fail(e);
        })
        .finally(() => busy.current.delete(k));
    },
    [patchRow, fail, d, route],
  );
  const vote = useCallback(
    (row: ThreadRow, v: -1 | 0 | 1) => {
      if (route.t !== "talk") return;
      const k = `vote:${row.id}`;
      if (busy.current.has(k)) return;
      busy.current.add(k);
      haptic.pick();
      const was = row.my_vote;
      const set = (to: -1 | 0 | 1, from0: -1 | 0 | 1) => patchRow(row.id, (r) => ({ ...r, my_vote: to, score: r.score + to - from0 }));
      set(v, was);
      write("/api/v1/thread/vote", { post_id: row.id, vote: v, tmdb_id: route.id, media_type: route.kind })
        .catch((e: unknown) => {
          set(was, v);
          fail(e);
        })
        .finally(() => busy.current.delete(k));
    },
    [route, patchRow, fail],
  );

  /* ——— الكتابة ——— */
  /**
   * 🆕 N2-fix — **«تعليق» يفتح حقلَ الكتابة لا الخيطَ وحدَه** (أحمد ٢٩ سبتمبر: «ضغطت كومنت.. وداني صفحة ولا أعتقد أقدر أكتب فيها»):
   * زرُّ ✎ العائم كان البابَ الوحيد، ولا يُرى أنّه للكتابة. من جاء بـ`compose` يجد الحقلَ مفتوحاً مرّةً حين يصل الخيط.
   */
  const composeOnce = useRef(compose);
  const send = useCallback(
    async (parent: ThreadRow | null, draft: Draft): Promise<boolean> => {
      if (!d) return false;
      const temp = `${TEMP}${Date.now()}`;
      /* 🆕 T509 — **ردٌّ على ردٍّ في المسطَّح يُكتب تحت أصله الأعلى** (أحمد «١٦ أ»، أسلوبُ إنستغرام): حارسُ القاعدة يقبل ردّاً على
         ردٍّ أعلى وحدَه، والنصُّ يبدأ بـ«@اسم» صاحبه (`beginReply`) فيصله الإشعار */
      const parentId = !nested && parent?.parent_id ? parent.parent_id : parent?.id ?? null;
      const me = d.viewer.me;
      const row: ThreadRow = {
        id: temp,
        person: { id: d.viewer.me_id ?? "", nickname: me?.name ?? null, username: null, avatar_url: me?.avatar ?? null, hide_name: !me },
        parent_id: parentId,
        body: draft.body,
        created_at: new Date().toISOString(),
        mine: true,
        bulletin: null,
        bulletin_vote: null,
        bulletin_spoiler: null,
        has_spoiler: nested && draft.spoiler,
        image: nested ? draft.image : null,
        gif_id: nested ? draft.gif : null,
        ...(nested && draft.share ? { share: draft.share } : {}),
        translated: null,
        likes: 0,
        liked_by_me: false,
        score: 0,
        my_vote: 0,
        /* 🆕 D-1495 — الردُّ يرث حلقةَ أصله، والمشاركةُ الجديدةُ حلقةَ المنتقي — فيبقى السطرُ المتفائلُ في التصفية الحاليّة */
        season: parent ? parent.season ?? null : pick?.season ?? null,
        episode: parent ? parent.episode ?? null : pick?.episode ?? null,
      };
      patch((p) => ({ ...p, rows: [...p.rows, row] }));
      try {
        const r = await write<ThreadReplyResult>("/api/v1/thread/reply", {
          target: targetOf(route),
          body: draft.body,
          parent_id: parentId,
          has_spoiler: row.has_spoiler,
          image_url: row.image,
          gif_id: row.gif_id,
          ...(row.share ? { share: row.share } : {}),
          ...(route.t === "talk" && !parent && pick ? { season: pick.season, episode: pick.episode } : {}),
        });
        if (r) {
          patchRow(temp, (x) => ({ ...x, id: r.reply_id, created_at: r.created_at, person: { ...x.person, ...r.author } }));
        } else {
          patch((p) => ({ ...p, rows: p.rows.filter((x) => x.id !== temp) }));
        }
        haptic.success();
        return true;
      } catch (e) {
        patch((p) => ({ ...p, rows: p.rows.filter((x) => x.id !== temp) }));
        fail(e);
        return false;
      }
    },
    [d, nested, route, patch, patchRow, fail, pick],
  );

  /* 🆕 R55 — في صفحة السطر الكتابةُ ردٌّ عليه ما لم يُختر غيرُه؛ وسطرٌ بلغ العمقَ ٣ (حارسُ القاعدة `title_posts_depth`) يُردّ
     على أبيه — أقربُ سطرٍ فوقه يقبل الردّ — فلا تصير الكتابةُ منشوراً في الغرفة من صفحة ردّ */
  const focusTarget = useMemo(() => {
    if (!focus || !nested || !d) return null;
    const byId = new Map(d.rows.map((r) => [r.id, r]));
    let cur = byId.get(focus) ?? null;
    while (cur && !canReplyTo(cur, tree.depth.get(cur.id) ?? 0, true)) cur = cur.parent_id ? byId.get(cur.parent_id) ?? null : null;
    return cur;
  }, [focus, nested, d, tree]);
  const target = replyTo ?? focusTarget;
  /* 🆕 D-1443 — «أرسل» من الخانة: متفائلٌ (الحقلُ يُفرغ فوراً)، والفشلُ يعيد النصَّ والصورةَ والاقتباس */
  const [sending, setSending] = useState(false);
  const [picked, setPicked] = useState<SearchTitle | null>(null);
  const sendDock = useCallback(() => {
    const body = text.trim();
    if (sending) return;
    if (!picked && ((!body && !pic?.path) || (pic && !pic.path))) return;
    const was = { text, pic, replyTo, spoiler, target, picked };
    const share = picked ? { media_type: picked.mediaType, tmdb_id: picked.id, title: picked.title, poster_path: picked.posterPath ?? null } : null;
    setText("");
    setReplyTo(null);
    setSpoiler(false);
    setSending(true);
    /* العملُ المختارُ يُنشر مع النصّ وحدَه؛ الصورةُ (إن كانت) تبقى في الخانة لمنشورٍ بعده */
    if (share) setPicked(null);
    else setPic(null);
    void send(was.target, { body, spoiler: was.spoiler, image: share ? null : was.pic?.path ?? null, gif: null, ...(share ? { share } : {}) }).then((ok) => {
      setSending(false);
      if (ok) return;
      setText((cur) => cur || was.text);
      if (share) setPicked((cur) => cur ?? was.picked);
      else setPic((cur) => cur ?? was.pic);
      setReplyTo((cur) => cur ?? was.replyTo);
      setSpoiler(was.spoiler);
    });
  }, [text, pic, replyTo, spoiler, sending, send, setPic, target, picked]);
  /* الـGIF والعملُ يُرسلان بلمستهما (كالرسائل)، ردّاً على المقتبَس إن كان — وما في الحقل يبقى لرسالةٍ بعده */
  const sendGif = useCallback(
    (id: string) => {
      const parent = replyTo;
      setReplyTo(null);
      void send(parent ?? focusTarget, { body: "", spoiler: false, image: null, gif: id }).then((ok) => {
        if (!ok) setReplyTo((cur) => cur ?? parent);
      });
    },
    [replyTo, send, focusTarget],
  );
  /* 🆕 R57 — العملُ **يتعلّق فوق الخانة** ولا يُنشر بلمسته (أحمد: «ابغى اقدر اضيف رسالة مع العمل»؛ «١ أ ٢ أ»): لوحةُ المفاتيح تُفتح،
     و«أرسل» ينشره ومعه ما كُتب (`body` + `share` في المنشور نفسِه)، ردّاً على المقتبَس إن كان */
  const sendTitle = useCallback((r: SearchTitle) => {
    haptic.pick();
    setPicked(r);
    setAttach(false);
    setTimeout(() => inputRef.current?.focus(), 120);
  }, []);
  const beginReply = useCallback((row: ThreadRow) => {
    if (row.review) return openRow(row);
    haptic.pick();
    setReplyTo(row);
    /* 🆕 T509 — الردُّ على ردٍّ في المسطَّح يبدأ بـ«@اسم» صاحبه (إنستغرام، «١٦ أ»): ردُّك يقع تحت أصله الأعلى، والاسمُ يوصل له الإشعار */
    const handle = !nested && row.parent_id && !row.mine ? row.person.username : null;
    if (handle) setText((cur) => (new RegExp(`(^|\\s)@${handle}(\\s|$)`, "i").test(cur) ? cur : `@${handle} ${cur.trimStart()}`));
    setAttach(false);
    setTimeout(() => inputRef.current?.focus(), 120);
  }, [openRow, nested]);
  /* المنشن: من كتب هنا (غيري)، ثمّ — 🆕 T504 («١٢ أ») — من أتابعهم، ثمّ أيُّ عضوٍ بالبحث (`useMentions` `search`). صاحبُ الرأي
     في صفحة مراجعته أوّلُهم: هو المخاطَبُ الأوّلُ فيها وليس سطراً في الردود */
  const following = useQuery({
    queryKey: ["me:follows", "following", "me"],
    queryFn: async () => (await api<FollowsPayload>("/api/v1/me/follows?dir=following")).data.people as PersonLite[],
    staleTime: 60_000,
    enabled: !!d?.viewer.signed_in,
  });
  const people = useMemo(() => {
    const seen = new Map<string, PersonLite>();
    if (d?.head.kind === "review" && !d.head.mine && d.head.author.username) seen.set(d.head.author.id, d.head.author);
    for (const r of d?.rows ?? []) if (!r.mine && !r.bulletin && r.person.username && !seen.has(r.person.id)) seen.set(r.person.id, r.person);
    for (const p of following.data ?? []) if (p.username && !seen.has(p.id)) seen.set(p.id, p);
    return [...seen.values()];
  }, [d?.rows, d?.head, following.data]);
  const { names: suggestedNames, hits: mentionHits, pick: pickMention } = useMentions(text, setText, people, inputRef, { search: !!d?.viewer.signed_in, exclude: d?.viewer.me_id ?? null });
  /* 🆕 T504 — الرابطُ لكلِّ اسمٍ حقيقيّ: من اقتُرح + ما أكّده الخادمُ من أسماء الصفحة (`mentioned`) */
  const mentionNames = useMemo(() => new Set([...suggestedNames, ...(d?.mentioned ?? [])]), [suggestedNames, d?.mentioned]);

  /* ——— ⋯: احذف ردّي · إبلاغ ——— */
  const [menu, setMenu] = useState<{ row: ThreadRow; anchor: Anchor } | null>(null);
  /* 🆕 T544 — «⋯» رأسِ المراجعة (البلاغُ انتقل إليه من شريط الأزرار) */
  const [headMenu, setHeadMenu] = useState<Anchor | null>(null);
  const [reported, setReported] = useState<ReadonlySet<string>>(() => new Set());
  const remove = useCallback(
    (row: ThreadRow) => {
      const snapshot = qc.getQueryData<ThreadPayload>(key);
      patch((p) => ({ ...p, rows: p.rows.filter((x) => x.id !== row.id) }));
      write("/api/v1/thread/delete", { target: targetOf(route), reply_id: row.id }).catch((e: unknown) => {
        if (snapshot) qc.setQueryData(key, snapshot);
        fail(e);
      });
    },
    [qc, key, patch, route, fail],
  );
  const report = useCallback(
    (body: { reply_id?: string; what?: "reply" | "review" }, mark: string) => {
      setReported((s) => new Set(s).add(mark));
      write("/api/v1/thread/report", { target: targetOf(route), ...body })
        .then(() => say(t.reportDone, "success"))
        .catch(fail);
    },
    [route, say, t.reportDone, fail],
  );

  /* ——— 🆕 T830 — «⋯» على مراجعتي: تعديلٌ وحذف (أحمد ٧ ديسمبر «١أ ٢أ ٣أ نفذ») ———
     كان «⋯» يُخفى عن صاحب المراجعة لأنّ فيه البلاغَ وحدَه، فلا يُعدَّل الرأيُ إلّا من صفحة العمل. الآن فيه للصاحب:
     - **التعديل** ورقةُ التقييم نفسُها (`ReviewSheet`) بما كُتب — لا مؤلّفٌ ثانٍ.
     - **الحذف يمحو النصَّ والصورَ ويُبقي الدرجة** («١أ»): الدرجةُ تدخل المتوسّطَ والإحصاء، ومن حذف كلامَه لم يتراجع عن رقمه.
       وتأكيدٌ قبله («٢أ»): النصُّ لا يُستردّ. مراجعةُ العمل تبقى صفحتُها درجةً بلا نصّ، ومراجعةُ الحلقة لا صفحةَ لها بلا نصّ
       (`episode_review_of` يشترطه) فنرجع منها. */
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const saveMine = useCallback(
    async (v: { rating: number; review: string | null; has_spoiler: boolean; images?: ReviewImage[] }) => {
      if (!d || d.head.kind !== "review" || d.work.media_type === "general") return;
      const ep = d.head.episode;
      const id = d.work.tmdb_id;
      if (ep) {
        await write<TrackResult>("/api/v1/track/episode-rate", {
          showTmdbId: id,
          season: ep.season,
          episode: ep.episode,
          rating: v.rating,
          review: v.review,
          spoiler: v.has_spoiler,
          ...(v.images ? { images: v.images } : {}),
        } satisfies EpisodeRateBody);
        void qc.invalidateQueries({ queryKey: episodeKeyQ(id, ep.season, ep.episode) });
        void qc.invalidateQueries({ queryKey: qk.season(id, ep.season) });
      } else {
        const kind = d.work.media_type;
        await write<TrackResult>("/api/v1/track/rate", {
          tmdbId: id,
          mediaType: kind,
          rating: v.rating,
          review: v.review ?? "",
          hasSpoiler: v.has_spoiler,
          title: d.work.title,
          posterPath: d.work.poster_path,
          ...(v.images ? { images: v.images } : {}),
        } satisfies RateBody);
        void qc.invalidateQueries({ queryKey: communityKey(kind, id) });
        void qc.invalidateQueries({ queryKey: extrasKey(kind, id) });
      }
      /* ما يعرض الرأيَ أو نجومَه خارج هذه الشاشة — كما بعد النشر من «+» (`NewPostScreen`): الخطُّ وصفحةُ العمل وبقيّةُ الغرف */
      void qc.invalidateQueries({ queryKey: qk.title(d.work.media_type, id) });
      void qc.invalidateQueries({ queryKey: ["community"] });
      void qc.invalidateQueries({ queryKey: ["thread"] });
    },
    [d, qc],
  );
  const editMine = useCallback(
    (v: { rating: number; review: string | null; has_spoiler: boolean; images?: ReviewImage[] }) => {
      const emptied = !v.review?.trim() && !(v.images ?? (d?.head.kind === "review" ? d.head.images : undefined) ?? []).length;
      const episodeReview = d?.head.kind === "review" && !!d.head.episode;
      setSaving(true);
      saveMine(v)
        .then(() => {
          setEditing(false);
          /* مراجعةُ حلقةٍ أُفرغت من التعديل لا صفحةَ لها بعده (كالحذف) — فنرجع بدل غرفةٍ تقول «غير موجود» */
          if (episodeReview && emptied) return back();
          say(t.savedToast, "success");
        })
        .catch(fail)
        .finally(() => setSaving(false));
    },
    [d, saveMine, back, say, t.savedToast, fail],
  );
  /* التأكيدُ ورقةٌ وسطيّةٌ كتأكيد حذف المنشور (`FeedMenu`، D-1626 «٢أ») — لا نافذةُ النظام: تأكيدٌ واحدٌ بشكلٍ واحد */
  const [confirmDelete, setConfirmDelete] = useState(false);
  const deleteMine = useCallback(() => {
    if (!d || d.head.kind !== "review" || d.head.rating == null) return;
    const rating = d.head.rating;
    const episodeReview = !!d.head.episode;
    setSaving(true);
    saveMine({ rating, review: null, has_spoiler: false, images: [] })
      .then(() => {
        haptic.pick();
        setConfirmDelete(false);
        if (episodeReview) return back();
        /* النصُّ يغيب من الشاشة فوراً — فتعديلٌ يُفتح قبل وصول الجلب لا يعيد ما حُذف (مراجعةُ الوكيل) */
        patch((p) => (p.head.kind === "review" ? { ...p, head: { ...p.head, review: null, images: [], has_spoiler: false } } : p));
        say(t.reviewDeleted, "success");
      })
      .catch(fail)
      .finally(() => setSaving(false));
  }, [d, saveMine, back, patch, say, t.reviewDeleted, fail]);

  /* ——— رأسُ المنشور والرأي: القلب ——— */
  const likeHead = useCallback(() => {
    if (!d || (d.head.kind !== "post" && d.head.kind !== "review")) return;
    if (busy.current.has("head")) return;
    busy.current.add("head");
    haptic.pick();
    const h = d.head;
    const was = h.liked_by_me;
    /* الخبرُ والرأيُ لعملٍ دائماً — «النقاش العام» غرفةٌ لا رأسَ «خبرٍ» أو «رأيٍ» لها */
    const wk = d.work.media_type === "movie" ? "movie" : "tv";
    /* 🆕 D-1612 — بطاقتُه في الخطّ وسطرُه في غرفة العمل (R56) يريان القلبَ نفسَه */
    /* 🆕 T807 — رأسُ مراجعة الحلقة قلبُه في جدولها، ومرآتُه بطاقتُها في الخطّ لا مراجعةُ العمل */
    const ep = h.kind === "review" ? h.episode : null;
    const ref: LikeRef =
      h.kind === "post"
        ? { t: "news", key: h.key, tmdb: d.work.tmdb_id, media: wk }
        : ep
          ? { t: "ep", user: h.author.id, tmdb: d.work.tmdb_id, season: ep.season, episode: ep.episode }
          : { t: "review", user: h.author.id, tmdb: d.work.tmdb_id, media: wk };
    const set = (on: boolean) => {
      patch((p) => (p.head.kind === "post" || p.head.kind === "review" ? { ...p, head: { ...p.head, liked_by_me: on, likes: Math.max(0, p.head.likes + (on ? 1 : -1)) } } : p));
      mirrorFeedLike(ref, on);
      mirrorThreadLike(ref, on);
    };
    set(!was);
    const body: LikeBody =
      h.kind === "post"
        ? { target: "news", post_key: h.key, on: !was }
        : ep
          ? { target: "ep_review", user_id: h.author.id, tmdb_id: d.work.tmdb_id, season: ep.season, episode: ep.episode, on: !was }
          : { target: "review", user_id: h.author.id, tmdb_id: d.work.tmdb_id, media_type: wk, on: !was };
    write("/api/v1/community/like", body)
      .catch((e: unknown) => {
        set(was);
        fail(e);
      })
      .finally(() => busy.current.delete("head"));
  }, [d, patch, fail]);

  const [image, setImage] = useState<string | null>(null);
  const openProfile = useCallback(
    (p: { username: string | null; hide_name: boolean; id: string; nickname: string | null; avatar_url: string | null }) => {
      const path = profileHref(p);
      if (path) openWeb(path);
    },
    [openWeb],
  );

  /* ——— الرسم ——— */
  const signedIn = !!d?.viewer.signed_in;
  useEffect(() => {
    if (!composeOnce.current || !d || !signedIn) return;
    composeOnce.current = false;
    /* من جاء بـ`compose` («اكتب ردك» من إشعار) يجد الحقلَ مركَّزاً */
    setTimeout(() => inputRef.current?.focus(), 250);
  }, [d, signedIn]);
  const renderItem = useCallback(
    ({ item }: { item: Item }) => {
      if (item.type === "parent") {
        const pr = item.row;
        const snippet = (pr.body || "").replace(/\s+/g, " ").trim();
        return (
          <Pressable onPress={() => openRow(pr)} accessibilityRole="link" style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingTop: 12 }}>
            <Icon name="comment" size={14} color={tokens.muted} />
            <Text size={13} muted numberOfLines={1} style={{ flexShrink: 1 }}>
              {t.talkReplyingTo(nameOf.get(pr.id) ?? "")}
              {snippet && !pr.has_spoiler && !(pr.season != null && pr.episode != null && !watchedEps.has(talkEpisodeKey(pr.season, pr.episode))) ? `: «${snippet.slice(0, 80)}»` : ""}
            </Text>
          </Pressable>
        );
      }
      if (item.type === "heading") {
        return (
          <View style={{ paddingTop: 16, paddingBottom: 4 }}>
            <Text size={13} weight="700" muted>{t.talkRepliesHeading(item.count)}</Text>
          </View>
        );
      }
      if (item.type === "author-more") {
        const pr = d?.rows.find((x) => x.id === item.parentId);
        return (
          <Pressable
            onPress={() => pr && openRow(pr)}
            style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 10, paddingStart: 42, borderBottomWidth: 1, borderBottomColor: tokens.divider }}
          >
            <Text size={12} weight="700" color={tokens.accent}>{t.talkMoreReplies(1)}</Text>
          </Pressable>
        );
      }
      if (item.type === "more") {
        return (
          <Pressable
            onPress={() => {
              haptic.pick();
              setExpanded((s) => new Set(s).add(item.rootId));
            }}
            style={{ marginStart: 20, paddingStart: 12, borderStartWidth: 1, borderStartColor: tokens.divider, flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 10 }}
          >
            <Icon name="comment" size={16} color={tokens.accent} />
            <Text size={12} weight="700" color={tokens.accent}>{t.talkMoreReplies(item.rest)}</Text>
          </Pressable>
        );
      }
      const r = item.row;
      const kids = nested ? tree.kids.get(r.id) ?? [] : [];
      const open = (() => {
        const auto = kids.some((c) => c.mine);
        return toggled.has(r.id) ? !auto : auto;
      })();
      const body = (
        <ReplyItem
          row={r}
          revealAll={revealAll}
          unwatched={focus && nested ? r.season != null && r.episode != null && !watchedEps.has(talkEpisodeKey(r.season, r.episode)) : unwatchedRoom}
          signedIn={signedIn}
          replyingTo={item.toName}
          canReply={canReplyTo(r, item.depth, nested)}
          replyCount={nested ? countUnder(tree, r.id) : 0}
          fold={kids.length && !item.open && !focus ? { open, count: countUnder(tree, r.id), onToggle: () => toggle(r.id) } : null}
          onOpen={item.open ? openRow : undefined}
          link={item.link ?? null}
          showLikes={!!d?.has_likes}
          showVotes={!!d?.has_votes}
          onLike={like}
          onVote={vote}
          onReply={beginReply}
          onMenu={(row, anchor) => setMenu({ row, anchor })}
          onImage={setImage}
          onProfile={(row) => openProfile(row.person)}
          mentions={mentionNames}
          onMention={(u) => openWeb(`/u/${u}`)}
          onPath={openWeb}
          onTitle={(kind, id) => router.push({ pathname: "/title/[kind]/[id]", params: { kind, id: String(id), from: from === "web" ? "web" : from } })}
        />
      );
      const shown = item.indented ? <View style={{ marginStart: 20, paddingStart: 12, borderStartWidth: 1, borderStartColor: tokens.divider }}>{body}</View> : body;
      /* 🆕 T509 — الردُّ الذي جاء من أجله الإشعار يُضاء لحظة (لونُ الثيم نفسُه بشفافية) */
      return r.id === lit ? <View style={{ backgroundColor: `${tokens.accent}26`, borderRadius: radius.md, marginHorizontal: -8, paddingHorizontal: 8 }}>{shown}</View> : shown;
    },
    [tokens, t, nested, tree, toggled, signedIn, d?.has_likes, d?.has_votes, like, vote, toggle, openProfile, beginReply, mentionNames, openWeb, router, from, revealAll, unwatchedRoom, openRow, focus, nameOf, d?.rows, watchedEps, lit],
  );

  /* 🆕 D-1508 — «شاهدتها» من غرفة الحلقة: الكتابةُ نفسُها في صفحة العمل (`track/episode`)، والغطاءُ ينزل فوراً */
  const markEpWatched = useCallback(
    (ep: EpisodeRef) => {
      if (!d || busy.current.has("ep")) return;
      busy.current.add("ep");
      haptic.success();
      const k = talkEpisodeKey(ep.season, ep.episode);
      const set = (on: boolean) =>
        patch((p) => (p.head.kind === "talk" ? { ...p, head: { ...p.head, watched_eps: on ? [...(p.head.watched_eps ?? []), k] : (p.head.watched_eps ?? []).filter((x) => x !== k) } } : p));
      set(true);
      write<TrackResult>("/api/v1/track/episode", { showTmdbId: d.work.tmdb_id, season: ep.season, episode: ep.episode, runtime: null, watched: true, title: d.work.title, posterPath: d.work.poster_path } satisfies ToggleEpisodeBody)
        .catch((e: unknown) => {
          set(false);
          fail(e);
        })
        .finally(() => busy.current.delete("ep"));
    },
    [d, patch, fail],
  );
  const stats = useMemo(() => (tvTalk && d ? episodeStats(d.rows) : new Map<string, EpisodeStat>()), [tvTalk, d]);
  const latest = useMemo(() => (tvTalk && d ? latestBulletin(d.rows) : null), [tvTalk, d]);
  const pickBulletin = useMemo(() => (d && pick ? episodeBulletin(d.rows, pick) : null), [d, pick]);

  /* 🆕 T750 — **غرفةُ النقاش بلوحين على الآيباد أفقيّاً** (r15-room المعتمدة): الكلامُ وخانةُ الكتابة تحته في البداية، وفي جهة
     النهاية عمودٌ ٣٦٠ يتمرّر وحدَه بالغلاف والمراجعات و«عام | الحلقات» وآخر حلقة — وقائمةُ الحلقات فيه، والوسطُ ينتظر اختيارك.
     الرأسُ نفسُه (`Head`) مقسوماً بـ`part` لا نسخةٌ ثانية. المراجعةُ والخبرُ وصفحةُ الردّ بعمودٍ واحدٍ كما هي */
  /* 🆕 T753 — والمراجعةُ والخبرُ كذلك بالعرض (r15-thread-L): بطاقةُ العمل (وصورةُ الخبر) في العمود الجانبيّ، والنصُّ والردودُ في الوسط */
  const split = tier === "tabletLandscape" && !!d && !(focus && nested) && !inPane;
  /* 🆕 T773 — الآيباد بالاتّجاهين: هامشٌ أعرض ومقاساتٌ أكبر في الغلاف والردود */
  const wideUI = tier !== "phone";
  /* اللوحان بلا شريطٍ علويّ لغرف النقاش وحدَها — المراجعةُ والخبرُ باللوحين يبقى لهما شريطُهما (لا زرَّي رجوعٍ على بطاقتهما) */
  const sideHead = split && d?.head.kind === "talk";
  const sideBg = sideHead && !!d && d.work.media_type !== "general" && !!backdropUrl(d.work.backdrop_path, "w780");
  /* 🆕 T766 — الغلافُ الجديد للغرفة على الجوّال (والآيباد بعمودٍ واحد): لا شريطَ علويّ؛ وحين يخرج الغلافُ من الشاشة يظهر شريطٌ
     رفيعٌ ثابتٌ بالرجوع واسم الغرفة والمشاركة، فلا يضيع الرجوعُ في نقاشٍ طويل (مراجعةُ الواجهة) */
  const coverMode = !!d && d.head.kind === "talk" && !split && !(focus && nested) && !inPane;
  /* 🆕 T938 (أحمد ١٢ ديسمبر بلقطة المراجعة: «أماكن كثيرة فيها لون أسود ابغاه ينحذف ويكون نفس الحلقة») — المراجعةُ والخبرُ: صورةُ العمل
     تمتدّ تحت شريط الحالة والشريطُ شفّافٌ فوقها بأيقوناتٍ بيضاء، ويصير بلون الصفحة حين تصعد الصورةُ تحته (طريقةُ صفحة الحلقة) */
  /* الثيمُ الفاتح: الصورةُ باهتةٌ على صفحةٍ فاتحة — فالأيقوناتُ بلون الحبر لا بيضاء */
  const heroLight = statusBarStyleOf(themeIdForHero) === "dark";
  /* المراجعةُ تُعرف من مسارها قبل الجلب فلا يقفز الشريطُ حين تصل؛ الخبرُ (`post`) لا يُعرف إلّا بعده */
  const heroMode = (route.t === "review" || (!!d && d.head.kind !== "talk")) && !split && !(focus && nested) && !inPane && !sideHead;
  const coverH = useRef(0);
  const [slimBar, setSlimBar] = useState(false);
  const slimRef = useRef(false);
  /* يُحسب من موضع التمرير وارتفاع الغلاف معاً — عند التمرير، وعند تغيّر ارتفاع الغلاف (شريحةٌ ظهرت بعد الجلب، أو موضعٌ استُعيد) */
  const syncSlim = useCallback(() => {
    const on = (coverMode || heroMode) && coverH.current > 0 && scrollY.current > coverH.current - (insets.top + TOP_BAR_H + 1);
    if (on !== slimRef.current) {
      slimRef.current = on;
      setSlimBar(on);
    }
  }, [coverMode, heroMode, insets.top]);
  /* الآيباد يدور بين اللوحين والعمود الواحد: لا يبقى شريطٌ رفيعٌ من وضعٍ سابق فوق الغلاف */
  useEffect(() => {
    if (!coverMode && !heroMode && slimRef.current) {
      slimRef.current = false;
      setSlimBar(false);
    }
  }, [coverMode, heroMode]);
  const header = d && !(focus && nested) ? (
    <Head
      part={split ? "main" : undefined}
      hero={
        heroMode
          ? {
              top: insets.top + TOP_BAR_H,
              onHeight: (hh) => {
                coverH.current = hh;
                syncSlim();
              },
            }
          : undefined
      }
      cover={
        coverMode
          ? {
              top: insets.top,
              onBack: back,
              onBackLong: home,
              onShare: share,
              onHeight: (hh) => {
                coverH.current = hh;
                syncSlim();
              },
            }
          : undefined
      }
      d={d}
      onTitle={openTitle}
      onReviews={openReviews}
      onLike={likeHead}
      onShare={share}
      onHeadMenu={setHeadMenu}
      onReply={
        d.viewer.signed_in
          ? () => {
              setReplyTo(null);
              setAttach(false);
              setTimeout(() => inputRef.current?.focus(), 120);
            }
          : null
      }
      onProfile={openProfile}
      talk={{
        pick,
        sort: talkSort,
        onSort: setTalkSort,
        revealAll,
        onReveal: () => setRevealAll((v) => !v),
        count: postCount,
        tv: tvTalk
          ? {
              tab,
              onTab: (x) => {
                haptic.pick();
                setTab(x);
                setPick(null);
              },
              onPick: (ep) => {
                haptic.pick();
                setTab("episodes");
                setPick(ep);
              },
              stats,
              latest,
              pickBulletin,
              watchedEps,
              season: epSeason,
              onSeason: setEpSeason,
              onWatched: markEpWatched,
            }
          : null,
      }}
    />
  ) : null;
  const side = split && header ? React.cloneElement(header, { part: "side" }) : null;

  return (
    <View ref={rootRef} style={{ flex: 1, backgroundColor: tokens.bg }}>
      {/* 🆕 T773 — خلفيّةٌ تحت شريط الحالة في اللوحين بلا شريطٍ علويّ: الكلامُ وقائمةُ الحلقات يمرّان تحت الساعة والبطّاريّة وهما يتمرّران (مراجعةُ الوكيل) */}
      {sideHead ? <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, height: insets.top, zIndex: 5, elevation: 5, backgroundColor: tokens.bg }} /> : null}
      {/* 🆕 T773 — **ولا شريطَ علويَّ في اللوحين أيضاً** (أحمد ٥ ديسمبر «يسار كافي مثل اول»): الرجوعُ والمشاركةُ على صورة العمل في
          العمود الجانبيّ، والكلامُ يبدأ من أعلى الشاشة — كان الشريطُ الأسودُ يأخذ سطراً فوق الرسائل ويكرّر الاسمَ الذي في العمود */}
      {coverMode || sideHead || heroMode ? null : (
      <View style={{ paddingTop: insets.top, borderBottomWidth: 1, borderBottomColor: tokens.border, backgroundColor: tokens.bg }}>
        {/* 🆕 D-1624 — الشريطُ الواحد (أحمد ٢ نوفمبر — «١أ»): الرجوعُ في مكانه في كلِّ صفحة بالسهم الواحد، والاسمُ في الوسط */}
        <TopBar
          title={d ? (focus && nested ? (items.some((x) => x.type === "parent") ? t.talkReplyPage : t.talkPostPage) : d.work.media_type === "general" ? t.talkGeneralTitle : d.head.kind === "talk" ? t.talkRoomTitle(d.work.title, d.work.media_type === "tv") : d.work.title) : ""}
          onBack={back}
          onBackLong={home}
          backLabel={t.backAria}
          end={
            /* 🆕 T539 (أحمد ٢٤ نوفمبر — «أ»): المراجعةُ والخبرُ يحملان زرَّ المشاركة في شريطهما بجانب الإعجاب،
               فزرُّ الشريط العلويّ معه تكرارٌ لنفس الفعل — يبقى حيث لا شريطَ للمنشور: غرفُ النقاش وصفحةُ الردّ،
               ولا يظهر قبل وصول الصفحة كي لا يومض ثم يختفي في المراجعة */
            !d || (header && d.head.kind !== "talk") ? null : (
              <Pressable onPress={share} hitSlop={8} accessibilityLabel={t.shareLinkLabel} style={{ width: 40, height: 40, alignItems: "center", justifyContent: "center" }}>
                <Icon name="share" size={18} color={tokens.fg} />
              </Pressable>
            )
          }
        />
      </View>
      )}
      {/* 🆕 T938 — شريطُ المراجعة والخبر فوق الصورة: شفّافٌ بأيقوناتٍ بيضاء، ويصير بلون الصفحة وعنوانِ العمل حين تصعد الصورة */}
      {heroMode ? (
        <View pointerEvents="box-none" style={{ position: "absolute", top: 0, left: 0, right: 0, zIndex: 10, elevation: 6, paddingTop: insets.top, backgroundColor: slimBar ? tokens.bg : "transparent", borderBottomWidth: slimBar ? 1 : 0, borderBottomColor: tokens.border }}>
          <TopBar title={slimBar && d ? d.work.title : ""} onBack={back} onBackLong={home} backLabel={t.backAria} color={slimBar || heroLight ? undefined : "#fff"} />
        </View>
      ) : null}
      {/* 🆕 T766 — الشريطُ الرفيع فوق الكلام حين يغيب الغلاف: الرجوعُ واسمُ الغرفة والمشاركة (`zIndex` فوق القائمة) */}
      {coverMode && slimBar && d ? (
        <View style={{ position: "absolute", top: 0, left: 0, right: 0, zIndex: 10, elevation: 6, paddingTop: insets.top, backgroundColor: tokens.bg, borderBottomWidth: 1, borderBottomColor: tokens.border }}>
          <TopBar
            title={d.work.media_type === "general" ? t.talkGeneralTitle : `${t.talkCoverKind} · ${d.work.title}`}
            onBack={back}
            onBackLong={home}
            backLabel={t.backAria}
            end={
              <Pressable onPress={share} hitSlop={8} accessibilityLabel={t.shareLinkLabel} style={{ width: 40, height: 40, alignItems: "center", justifyContent: "center" }}>
                <Icon name="share" size={18} color={tokens.fg} />
              </Pressable>
            }
          />
        </View>
      ) : null}

      <View style={{ flex: 1, flexDirection: split ? "row" : "column" }}>
      <View style={{ flex: 1 }}>
      {!d ? (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 24 }}>
          {q.isError ? (
            <>
              <Text muted style={{ textAlign: "center" }}>{t.apiInternal}</Text>
              <Button label={t.errorRetry} onPress={() => void q.refetch()} />
            </>
          ) : (
            <ActivityIndicator color={tokens.accent} />
          )}
        </View>
      ) : (
        <FlatList
          ref={listRef}
          onScroll={(e) => {
            scrollY.current = e.nativeEvent.contentOffset.y;
            /* الشريطُ الرفيعُ حين يغيب أسفلُ الغلاف تحت مكان الشريط — والحالةُ تُكتب عند العبور وحده */
            syncSlim();
          }}
          scrollEventThrottle={64}
          onContentSizeChange={(_, h) => restoreTo(h)}
          /* 🆕 T509 — القفزةُ إلى ردٍّ لم يُرسم بعد: تقريبٌ ثمّ محاولةٌ ثانية (`scrollToIndex` لا يعرف ارتفاعَ ما لم يُقس) */
          onScrollToIndexFailed={(info) => {
            listRef.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: false });
            setTimeout(() => listRef.current?.scrollToIndex({ index: info.index, viewPosition: 0.35, animated: true }), 120);
          }}
          data={epList ? [] : items}
          keyExtractor={(it) => (it.type === "row" ? it.row.id : it.type === "more" ? `more:${it.rootId}` : it.type === "parent" ? `parent:${it.row.id}` : it.type === "heading" ? "heading" : `author-more:${it.parentId}`)}
          renderItem={renderItem}
          ListHeaderComponent={header ?? undefined}
          ListEmptyComponent={(epList ? (split ? (
            <View style={{ alignItems: "center", gap: 8, paddingVertical: 96, paddingHorizontal: 24 }}>
              <Icon name="comment" size={26} color={tokens.fg} />
              <Text size={16} weight="700" style={{ textAlign: "center" }}>{t.talkPickFromList}</Text>
              <Text size={13} muted style={{ textAlign: "center", lineHeight: 20 }}>{t.talkPickFromListHint}</Text>
            </View>
          ) : null) : <Text size={14} muted style={{ textAlign: "center", paddingVertical: 40, paddingHorizontal: 20, lineHeight: 21 }}>{pick ? t.talkEpisodeEmpty : tvTalk ? t.talkGeneralEmpty : nested ? t.talkRoomEmpty : t.postNoReplies}</Text>) ?? undefined}
          /* T773 — هامشُ الآيباد ٢٤ (الرسائلُ بكامل العرض بلا عمودٍ ضيّق — «فيه فراغ يمين الرسايل لا يكون موجود»)، وفي اللوحين
             يبدأ الكلامُ تحت شريط الحالة مباشرةً بعد أن غاب الشريطُ العلويّ */
          contentContainerStyle={{ paddingHorizontal: wideUI ? 24 : 16, paddingTop: sideHead ? insets.top + 8 : 0, paddingBottom: signedIn ? 16 : insets.bottom + 24 }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          onTouchStart={() => attachRef.current && setAttach(false)}
          initialNumToRender={10}
          windowSize={9}
        />
      )}

      {/* 🆕 R53 — الرمزُ لم يصل بعد ردِّ الزائر: قلها وأعطِ زرّاً (D-1144) بدل خانةِ كتابةٍ غائبةٍ بلا تفسير */}
      {d && guest && up.failed ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingTop: 8, paddingBottom: insets.bottom + 8, borderTopWidth: 1, borderTopColor: tokens.divider }}>
          <Text size={13} muted style={{ flex: 1 }} numberOfLines={2}>{t.myStateUnavailable}</Text>
          <Button size="sm" variant="ghost" label={t.errorRetry} onPress={up.retry} />
        </View>
      ) : null}
      {d && signedIn ? <MentionList hits={mentionHits} onPick={pickMention} /> : null}
      {d && signedIn ? (
        <ChatDock
          text={text}
          onText={setText}
          pic={pic}
          onClearPic={() => setPic(null)}
          quote={
            replyTo || picked || (nested && (text.trim() || pic)) ? (
              <View style={{ gap: 8 }}>
                {replyTo ? (
                  <ReplyQuote
                    r={{ id: replyTo.id, mine: replyTo.mine, kind: replyTo.image ? "image" : replyTo.gif_id ? "gif" : "text", body: replyTo.body.replace(/\s+/g, " ").trim().slice(0, 140), ...(replyTo.image ? { image: { url: replyTo.image, key: replyTo.image } } : {}), ...(replyTo.gif_id ? { gif_id: replyTo.gif_id } : {}) }}
                    peerName={nameOf.get(replyTo.id) ?? ""}
                    onClear={() => setReplyTo(null)}
                  />
                ) : null}
                {picked ? <TitleQuote title={picked.title} kind={picked.mediaType} poster={picked.poster ?? null} onClear={() => setPicked(null)} /> : null}
                {/* «فيها حرق» حيث يُخزَّن (الغرفةُ وحدَها) — يظهر حين يكون في الخانة ما يُرسل */}
                {nested && (text.trim() || pic || picked) ? (
                  <View style={{ alignSelf: "flex-start" }}>
                    <Chip label={t.spoilerMark} active={spoiler} onPress={() => setSpoiler((v) => !v)} leading={<Icon name={spoiler ? "eye-off" : "eye"} size={14} color={spoiler ? tokens.onAccent : tokens.muted} />} />
                  </View>
                ) : null}
              </View>
            ) : null
          }
          inputRef={inputRef}
          kb={kb}
          bottomInset={insets.bottom}
          sending={sending}
          canSend={picked ? !sending : (!!text.trim() || !!pic) && !(pic && !pic.path) && !sending}
          onAttach={nested ? toggleAttach : undefined}
          attach={attach}
          onAttachClose={closeAttach}
          onImage={() => void pickImage()}
          onGif={nested ? sendGif : undefined}
          onLoopz={route.t === "talk" ? sendTitle : undefined}
          onSend={sendDock}
          placeholder={picked && !target ? t.msgAddNote : target ? t.talkReplyingTo(nameOf.get(target.id) ?? "") : pick ? t.talkWriteAboutEpisode(pick.episode) : tvTalk ? (d?.work.anime ? t.talkWriteAboutAnime : t.talkWriteAboutShow) : nested ? t.talkRoomPlaceholder : t.postReplyPlaceholder}
        />
      ) : null}
      </View>
      {side ? (
        <View style={{ width: 360, borderStartWidth: 1, borderStartColor: tokens.border }}>
        <ScrollView
          style={{ flex: 1 }}
          /* فوق لوحة المفاتيح وأنت تكتب: آخرُ القائمة يبقى ممكنَ الوصول (مراجعةُ الوكيل) */
          contentContainerStyle={{ paddingHorizontal: 16, paddingTop: sideHead ? insets.top : 0, paddingBottom: Math.max(insets.bottom, kb) + 24 }}
          showsVerticalScrollIndicator={false}
        >
          {side}
        </ScrollView>
        {/* 🆕 T773 — **زرّا الرجوع والمشاركة مثبّتان** فوق العمود لا داخل ما يتمرّر (مراجعةُ الوكيل): قائمةُ «الحلقات» تطول فكان الرجوعُ يخرج
            من الشاشة ولا شريطَ رفيعَ هنا. مكانُهما أوّلَ مرّةٍ على صورة العمل تماماً، و`box-none` يترك ما بينهما يفتح العمل */}
        {sideHead ? (
          <View pointerEvents="box-none" style={{ position: "absolute", top: insets.top + 12 + (sideBg ? 10 : 0), start: 16 + (sideBg ? 10 : 0), end: 16 + (sideBg ? 10 : 0) }}>
            <SideNavButtons onBack={back} onBackLong={home} onShare={share} />
          </View>
        ) : null}
        </View>
      ) : null}
      </View>

      {menu ? (
        /* 🆕 D-1626 — اللوحُ المنسدلُ من ⋯ الردّ (`DropMenu`) لا الورقةُ السفليّة؛ الصفُّ نفسُه */
        <DropMenu
          anchor={menu.anchor}
          onClose={() => setMenu(null)}
          rows={
            menu.row.mine
              ? [{ key: "delete", icon: "trash", label: t.talkDeleteReply, tone: "danger", tint: true, onPress: () => {
                  const r = menu.row;
                  setMenu(null);
                  remove(r);
                } }]
              : [{ key: "report", icon: "shield", label: reported.has(menu.row.id) ? t.reportDone : t.reportLabel, dim: reported.has(menu.row.id), disabled: reported.has(menu.row.id), onPress: () => {
                  const r = menu.row;
                  setMenu(null);
                  report({ reply_id: r.id, what: "reply" }, r.id);
                } }]
          }
        />
      ) : null}

      {headMenu && d?.head.kind === "review" ? (
        <DropMenu
          anchor={headMenu}
          onClose={() => setHeadMenu(null)}
          rows={
            d.head.mine && d.head.rating != null
              ? [
                  { key: "edit", icon: "edit", label: t.reviewMenuEdit, disabled: saving, onPress: () => {
                    setHeadMenu(null);
                    setEditing(true);
                  } },
                  /* لا «حذف» لدرجةٍ بلا نصٍّ ولا صور: لا شيءَ يُحذف، وحذفُ الدرجة نفسِها من لوحة التقييم */
                  ...(d.head.review?.trim() || d.head.images?.length
                    ? [{ key: "delete", icon: "trash" as const, label: t.reviewMenuDelete, tone: "danger" as const, tint: true, divider: true, disabled: saving, onPress: () => {
                        setHeadMenu(null);
                        setConfirmDelete(true);
                      } }]
                    : []),
                ]
              : d.head.mine
                ? []
                : [{ key: "report", icon: "shield", label: reported.has("head") ? t.reportDone : t.reportLabel, dim: reported.has("head"), disabled: reported.has("head"), onPress: () => {
                  setHeadMenu(null);
                  report({ what: "review" }, "head");
                } }]
          }
        />
      ) : null}

      {confirmDelete ? (
        <Sheet title={t.reviewDeleteAsk} onClose={() => setConfirmDelete(false)} placement="center">
          <Text size={13} muted style={{ lineHeight: 20, marginBottom: 16 }}>{t.reviewDeleteBody}</Text>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Button label={t.cancelLabel} variant="ghost" onPress={() => setConfirmDelete(false)} />
            <View style={{ flex: 1 }}>
              <Button label={t.reviewDeleteConfirm} variant="danger" busy={saving} onPress={deleteMine} />
            </View>
          </View>
        </Sheet>
      ) : null}

      {editing && d?.head.kind === "review" && d.head.mine && d.head.rating != null && d.work.media_type !== "general" ? (
        <ReviewSheet
          title={d.head.episode ? t.seasonEpLine(d.head.episode.season, d.head.episode.episode) : undefined}
          head={{ name: d.work.title, posterPath: d.work.poster_path }}
          initial={{ rating: d.head.rating, review: d.head.review, has_spoiler: d.head.has_spoiler, images: d.head.images ?? [] }}
          /* منتقي الصور: صورُ الحلقة وحدَها لمراجعة الحلقة (T788)، وفنُّ العمل لمراجعته — المواسمُ لا تصل هذه الشاشة فلا صورَ حلقاتٍ هنا */
          images={{ kind: d.work.media_type, id: d.work.tmdb_id, seasons: [], ...(d.head.episode ? { episode: { s: d.head.episode.season, e: d.head.episode.episode } } : {}) }}
          busy={saving}
          onClose={() => setEditing(false)}
          onSave={editMine}
        />
      ) : null}

      {image ? (
        <Sheet title={t.talkImageAlt} onClose={() => setImage(null)} placement="center">
          <Image source={{ uri: image }} style={{ width: "100%", aspectRatio: 3 / 4 }} contentFit="contain" cachePolicy="memory-disk" />
        </Sheet>
      ) : null}

      {leaving ? (
        <View pointerEvents="auto" style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0, alignItems: "center", justifyContent: "center" }}>
          <ActivityIndicator color={tokens.accent} />
        </View>
      ) : null}
      <ToastHost hostRef={toastHost} bottom={insets.bottom + 84} />
      {sharePick ? (
        <ReviewShareSheet
          onClose={() => setSharePick(false)}
          choose={d?.head.kind === "review" && !!d.head.review?.trim() && !d.head.has_spoiler}
          /* 🆕 T976 — شاشةُ المعاينة بالمقاسات الأربعة (أحمد «معاينة المشاركة أ») */
          source={
            d && reviewPath
              ? { path: reviewPath, title: d.work.title, own: d.head.kind === "review" && d.head.episode && d.head.mine ? { id: d.work.tmdb_id, season: d.head.episode.season, episode: d.head.episode.episode } : null }
              : undefined
          }
          /* صاحبُ رأي الحلقة يصدّرها من بابه (يعمل لملفّه الخاصّ)؛ وما سواه من صورة الرأي العامّة */
          onImage={(ratingOnly) =>
            d && reviewPath
              ? shareReviewImage(
                  reviewPath,
                  ratingOnly,
                  d.work.title,
                  d.head.kind === "review" && d.head.episode && d.head.mine ? { id: d.work.tmdb_id, season: d.head.episode.season, episode: d.head.episode.episode } : null,
                )
                  .then(() => setSharePick(false))
                  .catch(() => say(t.shareFailed, "error"))
              : Promise.resolve()
          }
          /* 🆕 T626 — تُعرض ورقةُ النظام فوق الورقة ثمّ تُغلق هي: إغلاقُها أوّلاً كان يُسقط المشاركةَ في آيفون (نافذتان في لحظة) */
          /* 🆕 T976 — ضغطتان سريعتان تمنعهما المعاينةُ (تنتظر الوعد)، وتبقى مفتوحةً بعد الرابط كصفحة العمل */
          onLink={(ratingOnly) => shareNow(ratingOnly)}
        />
      ) : null}
      {linkPrev && d && reviewPath && d.work.media_type !== "general" ? (
        <LinkSharePreview
          name={d.work.title}
          url={`${CONFIG.apiBase}${shortPath(reviewPath, { author: d.head.kind === "review" ? d.head.author.username : null, lang: locale })}`}
          og={`/api/og/${d.work.media_type}/${d.work.tmdb_id}`}
          onClose={() => setLinkPrev(false)}
        />
      ) : null}
    </View>
  );
}

/** رأسُ الباب — `TitleHero` مصغّراً ثمّ ما يخصّ كلَّ باب (نبذةُ الغرفة · جملةُ لوبز · الرأيُ بصاحبه) */
function Head({
  d,
  onTitle,
  onLike,
  onShare,
  onHeadMenu,
  onReply,
  onProfile,
  onReviews,
  talk,
  part,
  cover,
  hero,
}: {
  d: ThreadPayload;
  /** 🆕 T938 — المراجعةُ والخبر: الصورةُ تبدأ من أعلى الشاشة تحت الشريط الشفّاف، و`top` قدرُ الشريط وشريط الحالة فوق المحتوى */
  hero?: { top: number; onHeight: (h: number) => void };
  /** 🆕 T750 — غرفةُ النقاش على الآيباد أفقيّاً بلوحين: `side` الغلافُ والمراجعاتُ و«عام | الحلقات» (العمودُ الجانبيّ)، و`main`
   *  سطرُ العدد وأدواتُه فوق الكلام. بلا قيمةٍ الرأسُ كلُّه كما هو (الجوالُ وما ليس غرفة) */
  part?: "side" | "main";
  /** 🆕 T502 — صفُّ «المراجعات» تحت رأس الغرفة يفتح تبويبَها في صفحة العمل */
  onReviews: () => void;
  /**
   * 🆕 T766 — **غلافُ الغرفة بلا شريطٍ علويّ** (أحمد ٥ ديسمبر بلقطة: «توسّع مساحة النقاش»، ثمّ «احذف البوستر وارفع العنوان»):
   * الغلافُ يمتدّ تحت شريط الحالة، والرجوعُ والمشاركةُ زرّان دائريّان عليه، والعنوانُ بينهما. `top` حاشيةُ شريط الحالة، و`onHeight`
   * يخبر الشاشةَ بارتفاعه فيظهر الشريطُ الرفيع حين يخرج من الشاشة. غيابُه = الرأسُ القديم (الآيباد بلوحين · صفحةُ الردّ · اللوح)
   */
  cover?: { top: number; onBack: () => void; onBackLong: () => void; onShare: () => void; onHeight: (h: number) => void };
  /** 🆕 D-1495/D-1496 — أدواتُ الغرفة: منتقي الحلقة · «حرق الأحداث» · العددُ و«الأحدث ⌄» */
  talk: {
    pick: EpisodeRef | null;
    sort: "latest" | "active";
    onSort: (s: "latest" | "active") => void;
    revealAll: boolean;
    onReveal: () => void;
    count: number;
    /** 🆕 D-1508 — المسلسلُ بمستوييه («عام» · «الحلقات» وغرفةُ الحلقة) — `null` للفيلم */
    tv: {
      tab: "general" | "episodes";
      onTab: (x: "general" | "episodes") => void;
      onPick: (ep: EpisodeRef | null) => void;
      stats: Map<string, EpisodeStat>;
      latest: ThreadRow | null;
      pickBulletin: ThreadRow | null;
      watchedEps: ReadonlySet<string>;
      season: number | null;
      onSeason: (n: number) => void;
      onWatched: (ep: EpisodeRef) => void;
    } | null;
  };
  onTitle: () => void;
  onLike: () => void;
  onShare: () => void;
  /** 🆕 T544 — «⋯» رأسِ المراجعة: البلاغُ فيه (`DropMenu` الردود نفسُه) */
  onHeadMenu: (a: Anchor) => void;
  /** 🆕 T544 — زرُّ الردود: يفتح الخانةَ؛ `null` للزائر */
  onReply: (() => void) | null;
  onProfile: (p: ThreadPayload["rows"][number]["person"]) => void;
}) {
  const { t, tokens, locale } = useApp();
  const padX = useLayout().tier !== "phone" ? 24 : 16;
  const [reveal, setReveal] = useState(false);
  /* 🆕 T383 — رأسُ خيطِ مراجعةِ شخصيّة: نصُّها الآخرُ بالزرّ نفسِه */
  const [flip, setFlip] = useState(false);
  const w = d.work;
  const bg = backdropUrl(w.backdrop_path, "w780");
  const poster = posterFor(w.poster_path, d.head.kind === "talk" ? 104 : 78);
  const h = d.head;
  const signedIn = d.viewer.signed_in;

  /* 🆕 T544 (أحمد ٢٥ نوفمبر — «نفس الترتيب هنا»، «1أ 1أ»): رأسُ المراجعة والخبر بترتيب بطاقة المجتمع (`CommunityCards` `Tail`) —
     إعجابٌ · ردودٌ · مشاهداتٌ بعلامة الأعمدة · مشاركةٌ، موزَّعةً على السطر **بأماكنَ ثابتة**: كان البلاغُ زرّاً ثالثاً يظهر لغيرك ويغيب
     في مراجعتك والخبر، فتنتقل المشاركةُ بين الوسط والطرف. البلاغُ صار في «⋯» بجانب الاسم كالردود، والوقتُ نسبيٌّ بجانبه كالبطاقة،
     وسطرُ التاريخ المستقلّ («… شاهدوا المنشور» نصّاً) حُذف */
  const pad = { flexDirection: "row" as const, alignItems: "center" as const, gap: 6, paddingVertical: 8, paddingHorizontal: 10, minHeight: 36 };
  const dotsRef = useRef<ViewInstance>(null);
  const actionBar = (likes: number, liked: boolean, canLike: boolean, views: number) => {
    const heart = liked ? tokens.accent : tokens.muted;
    return (
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 12, paddingVertical: 4, paddingHorizontal: 0, borderTopWidth: 1, borderBottomWidth: 1, borderColor: tokens.divider }}>
        {canLike ? (
          <Pressable onPress={onLike} hitSlop={4} accessibilityRole="button" accessibilityLabel={t.likesLabel} accessibilityState={{ selected: liked }} style={pad}>
            <Icon name={liked ? "heart-filled" : "heart"} size={16} color={heart} />
            {likes > 0 ? <Text size={12} color={heart} style={{ fontVariant: ["tabular-nums"] }}>{num(likes, locale)}</Text> : null}
          </Pressable>
        ) : (
          /* القلبُ يبقى في مكانه ولو لم يُضغط (صاحبُ الرأي، الزائر) — غيابُه كان سيُزيح ما بعده */
          <View accessibilityLabel={likes > 0 ? `${t.likesLabel}: ${likes}` : undefined} style={pad}>
            <Icon name="heart" size={16} color={tokens.muted} />
            {likes > 0 ? <Text size={12} muted style={{ fontVariant: ["tabular-nums"] }}>{num(likes, locale)}</Text> : null}
          </View>
        )}
        <Pressable onPress={onReply ?? undefined} disabled={!onReply} hitSlop={4} accessibilityRole="button" accessibilityLabel={t.actionComment} style={pad}>
          <Icon name="comment" size={15} color={tokens.muted} />
          {talk.count > 0 ? <Text size={12} muted style={{ fontVariant: ["tabular-nums"] }}>{num(talk.count, locale)}</Text> : null}
        </Pressable>
        {/* 🆕 T606 (س٤٦ «أ») — كبطاقة الخطّ: العدّادُ ظاهرٌ وأقلُّه واحد (صاحبُ المنشور رآه) */}
        <View style={[pad, { gap: 4 }]} accessibilityLabel={`${t.postViewsHint}: ${Math.max(1, views)}`}>
          <Icon name="chart" size={14} color={tokens.muted} />
          <Text size={12} muted style={{ fontVariant: ["tabular-nums"] }}>{num(Math.max(1, views), locale)}</Text>
        </View>
        <Pressable onPress={onShare} hitSlop={4} accessibilityRole="button" accessibilityLabel={t.shareLinkLabel} style={pad}>
          <Icon name="share" size={16} color={tokens.muted} />
        </Pressable>
      </View>
    );
  };

  return (
    <View>
      {h.kind === "talk" && cover && !part ? (
        <TalkCover d={d} cover={cover} onTitle={onTitle} onReviews={onReviews} talk={talk} />
      ) : h.kind === "talk" && part === "side" ? (
        <TalkSideCard d={d} onTitle={onTitle} talk={talk} />
      ) : h.kind === "talk" ? (
        /* 🆕 D-1495 — **غلافُ الغرفة الجديد** (لقطةُ أحمد ٢٠ أكتوبر): الغلافُ ظاهرٌ تحت ظلٍّ في البداية والقاع، بوسترٌ أكبر،
           «مسلسل» فوق الاسم، والنبذةُ سطرٌ واحدٌ داخل الغلاف مع «المزيد» — كانت ثلاثةَ أسطرٍ تحته */
        part === "main" ? null : (
        <Pressable onPress={onTitle} disabled={w.media_type === "general"} accessibilityRole="link" style={{ marginHorizontal: -padX, overflow: "hidden", backgroundColor: tokens.surface }}>
          {bg ? (
            <View pointerEvents="none" style={StyleSheet.absoluteFill}>
              <Image source={{ uri: bg }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" />
              <Svg style={StyleSheet.absoluteFill} preserveAspectRatio="none" viewBox="0 0 100 100">
                <Defs>
                  <SvgGradient id="talk-cover-side" x1={I18nManager.isRTL ? "1" : "0"} y1="0" x2={I18nManager.isRTL ? "0" : "1"} y2="0">
                    <Stop offset="0" stopColor={tokens.bg} stopOpacity={0.75} />
                    <Stop offset="1" stopColor={tokens.bg} stopOpacity={0.1} />
                  </SvgGradient>
                  <SvgGradient id="talk-cover-foot" x1="0" y1="0" x2="0" y2="1">
                    <Stop offset="0.45" stopColor={tokens.bg} stopOpacity={0} />
                    <Stop offset="1" stopColor={tokens.bg} stopOpacity={0.95} />
                  </SvgGradient>
                </Defs>
                <Rect x="0" y="0" width="100" height="100" fill="url(#talk-cover-side)" />
                <Rect x="0" y="0" width="100" height="100" fill="url(#talk-cover-foot)" />
              </Svg>
            </View>
          ) : null}
          {/* 🆕 R53 — **الغلافُ المتوسّط بلا نبذة** (أحمد ٢١ أكتوبر: «احذف وصف العمل ما يحتاج»، وصورتُه المعتمدة): الغلافُ
              الكبيرُ كان نصفَ الشاشة فلا يظهر كلامٌ إلّا بالنزول. بوسترٌ ٥٨ واسمٌ وسطرُ النوع والتقييم — واللمسةُ تفتح صفحةَ العمل
              كما كانت؛ وهو نفسُه في «عام» وفي غرفة الحلقة كي لا يقفز الحجمُ بين الاثنين */}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12 }}>
            {/* 🆕 R58 — «النقاش العام» (الصورة ⑰): شعارُ لوبز في مربّعٍ مكانَ الملصق، وسطرُه مكانَ النوع */}
            <View style={{ width: 58, aspectRatio: w.media_type === "general" ? 1 : 2 / 3, borderRadius: radius.poster, overflow: "hidden", backgroundColor: tokens.surface2, borderWidth: 1, borderColor: tokens.border, alignItems: "center", justifyContent: "center" }}>
              {w.media_type === "general" ? (
                <Image source={require("../../assets/loopz-mark.png")} style={{ width: 36, height: 36, borderRadius: 18 }} contentFit="cover" />
              ) : poster ? <Image source={{ uri: poster }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" /> : null}
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
              <Text size={19} weight="700" numberOfLines={2}>{w.title}</Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 4, flexWrap: "wrap" }}>
                <Text size={12} muted={w.media_type === "general"}>{w.media_type === "general" ? (h.overview || t.talkGeneralSub) : w.media_type === "tv" ? t.typeSeries : t.typeMovie}</Text>
                {w.community.count > 0 ? (
                  <>
                    <Text size={12} muted>·</Text>
                    <Icon name="star-filled" size={12} color={STAR} />
                    <Text size={12} weight="700" color={tokens.accent}>{w.community.avg.toFixed(1)}</Text>
                    <Text size={12} muted>({num(w.community.count, locale)})</Text>
                  </>
                ) : null}
              </View>
            </View>
          </View>
        </Pressable>
        )
      ) : part === "main" ? null : part === "side" ? (
        /* 🆕 T753 — بطاقةُ العمل في العمود الجانبيّ: الصورةُ العريضةُ فوق (صورةُ الخبر في الخبر) ثمّ الملصقُ والاسمُ والتقييم */
        <Pressable onPress={onTitle} accessibilityRole="link" style={{ marginTop: 12, borderRadius: radius.card, borderWidth: 1, borderColor: tokens.border, overflow: "hidden", backgroundColor: tokens.surface }}>
          {bg ? <Image source={{ uri: bg }} style={{ width: "100%", aspectRatio: 16 / 9 }} contentFit="cover" cachePolicy="memory-disk" /> : null}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14 }}>
            <View style={{ width: 58, aspectRatio: 2 / 3, borderRadius: radius.poster, overflow: "hidden", backgroundColor: tokens.surface2, borderWidth: 1, borderColor: tokens.border }}>
              {poster ? <Image source={{ uri: poster }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" /> : null}
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
              <Text size={17} weight="700" numberOfLines={2}>{w.title}</Text>
              <Text size={12} muted>{w.media_type === "tv" ? t.typeSeries : t.typeMovie}</Text>
              {w.community.count > 0 ? (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <Icon name="star-filled" size={13} color={STAR} />
                  <Text size={13} weight="700" color={tokens.accent}>{w.community.avg.toFixed(1)}</Text>
                  <Text size={12} muted>· {t.communityRating} ({num(w.community.count, locale)})</Text>
                </View>
              ) : null}
            </View>
          </View>
        </Pressable>
      ) : (
      <Pressable onPress={onTitle} accessibilityRole="link" onLayout={hero ? (e) => hero.onHeight(e.nativeEvent.layout.height) : undefined} style={{ marginHorizontal: -padX, flexDirection: "row", gap: 14, padding: padX, paddingTop: padX + (hero?.top ?? 0), overflow: "hidden" }}>
        {bg ? <Image source={{ uri: bg }} style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0, opacity: 0.35 }} contentFit="cover" cachePolicy="memory-disk" /> : null}
        <View style={{ width: 78, aspectRatio: 2 / 3, borderRadius: radius.poster, overflow: "hidden", backgroundColor: tokens.surface2 }}>
          {poster ? <Image source={{ uri: poster }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" /> : null}
        </View>
        <View style={{ flex: 1, minWidth: 0, justifyContent: "flex-end", gap: 4 }}>
          <Text size={18} weight="700" numberOfLines={2}>{w.title}</Text>
          {w.community.count > 0 ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <Icon name="star-filled" size={13} color={STAR} />
              <Text size={13} weight="700" color={tokens.accent}>{w.community.avg.toFixed(1)}</Text>
              <Text size={12} muted>· {t.communityRating} ({num(w.community.count, locale)})</Text>
            </View>
          ) : null}
          <Text size={12} muted>{w.media_type === "tv" ? t.typeSeries : t.typeMovie}</Text>
        </View>
      </Pressable>
      )}

      {h.kind === "talk" ? (
        <View>
          {/* 🆕 T502 — **المراجعاتُ لحالها والنقاشُ لحاله** (أحمد ٢٢ نوفمبر، «٢ ب ٣ أ ٤ أ»): خرجت المراجعاتُ من الغرفة، وبقي لها
              صفٌّ واحدٌ تحت الرأس — عددُها وثلاثةُ وجوهٍ وسهم — يفتح تبويبَها. يغيب عند الصفر، وفي غرفة الحلقة (المراجعةُ عن العمل كلِّه) */}
          {/* 🆕 T766 — في الغلاف الجديد المراجعاتُ وأحدثُ حلقةٍ شريحتان على الغلاف نفسِه */}
          {part !== "main" && !cover && h.reviews && h.reviews.count > 0 && !talk.pick ? <ReviewsRow count={h.reviews.count} faces={h.reviews.faces} onPress={onReviews} /> : null}
          {part !== "main" && talk.tv ? <TvTalkHead d={d} talk={talk} tv={talk.tv} keepList={part === "side"} noLatest={!!cover && !part} /> : null}
          {/* 🆕 R53 — **سطرٌ واحد: العددُ في البداية، و«حرق» و«الأحدث ⌄» في الطرف** (صورةُ أحمد المعتمدة ٢١ أكتوبر): كان «حرق
              الأحداث» صفّاً وحدَه فوق سطر العدد — صفٌّ كاملٌ يدفع الكلامَ للأسفل. وفي غرفة حلقةٍ لم تُشاهَد يقول العددُ «مغطّاة»
              فلا يحتاج شريطاً منفصلاً. وفي قائمة «الحلقات» لا كلامَ يُكشف ولا يُرتَّب فلا سطر */}
          {/* 🆕 T766 — وسطرُ العدد و«حرق» و«الأحدث» حُذف في الغلاف الجديد (أحمد ٥ ديسمبر «١أ»: «الحرق مخفيّ والأحدث احذفها»):
              الحرقُ يُكشف بلمس كلِّ مشاركةٍ مغطّاة كما كان، والترتيبُ بالأحدث، و«في مكتبتك» صارت في سطر الغلاف */}
          {/* 🆕 T773 — ولا سطرَ عددٍ وحرقٍ وترتيبٍ في لوح الكلام بالعرض أيضاً، كالجوال (أحمد ٥ ديسمبر) */}
          {part === "side" || part === "main" || (cover && !part) || (talk.tv && talk.tv.tab === "episodes" && !talk.pick) ? null : (
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: tokens.divider }}>
              {/* 🆕 R54 — «في مكتبتك» / «شاهدته» في سطر العدد نفسِه (أحمد ٢١ أكتوبر بلقطة: «ادمجه مع الخط اللي فيه ٣ بوست») — كان صفّاً وحدَه تحته */}
              <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Text size={13} muted numberOfLines={1} style={{ flexShrink: 1, fontVariant: ["tabular-nums"] }}>
                  {talk.tv && talk.pick && !talk.revealAll && !talk.tv.watchedEps.has(talkEpisodeKey(talk.pick.season, talk.pick.episode)) && talk.count > 0
                    ? `${t.talkRoomPosts(talk.count)} · ${t.talkCovered}`
                    : t.talkRoomPosts(talk.count)}
                </Text>
                {h.watched || h.in_library ? (
                  <>
                    <Text size={13} muted>·</Text>
                    <Icon name={h.watched ? "check" : "bookmark"} size={13} color={tokens.accent} />
                    <Text size={13} muted numberOfLines={1} style={{ flexShrink: 1 }}>{h.watched ? t.talkWatchedIt : t.talkInLibrary}</Text>
                  </>
                ) : null}
              </View>
              <Chip label={t.talkSpoilersToggle} active={talk.revealAll} onPress={talk.onReveal} leading={<Icon name={talk.revealAll ? "eye" : "eye-off"} size={13} color={talk.revealAll ? tokens.onAccent : tokens.muted} />} />
              <SortCycle
                label={t.talkSortAria}
                value={talk.sort}
                onChange={talk.onSort}
                options={[
                  { key: "latest", label: t.talkSortLatest },
                  { key: "active", label: t.talkSortActive },
                ]}
              />
            </View>
          )}
          {part !== "side" && !signedIn && !isGuest(d) ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingTop: 8 }}>
              <Icon name="comment" size={13} color={tokens.accent} />
              <Text size={12} weight="700">{t.talkSignInToWrite}</Text>
            </View>
          ) : null}
        </View>
      ) : part === "side" ? null : h.kind === "post" ? (
        <View style={{ paddingTop: 12 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <View style={{ width: 44, height: 44, borderRadius: 22, overflow: "hidden", backgroundColor: tokens.surface2 }}>
              <Image source={require("../../assets/loopz-mark.png")} style={{ width: "100%", height: "100%" }} contentFit="cover" />
            </View>
            <Text size={15} weight="700" style={{ writingDirection: "ltr" }}>Loopz</Text>
            <Text size={12} muted>· {timeAgoShort(h.published_at, t)}</Text>
          </View>
          <Text size={15} weight="600" style={{ marginTop: 12, lineHeight: 23 }}>{h.line}</Text>
          {h.source ? <Text size={12} muted style={{ marginTop: 6 }}>{t.newsPerSource(h.source.name)}</Text> : null}
          {actionBar(h.likes, h.liked_by_me, signedIn, h.views)}
        </View>
      ) : (
        <View style={{ paddingTop: 16 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Pressable onPress={() => onProfile(h.author)} disabled={h.author.hide_name}>
              <View style={{ width: 44, height: 44, borderRadius: 22, overflow: "hidden", backgroundColor: tokens.surface2, alignItems: "center", justifyContent: "center" }}>
                {h.author.avatar_url && !h.author.hide_name ? <Image source={{ uri: h.author.avatar_url }} style={{ width: "100%", height: "100%" }} contentFit="cover" /> : <Icon name="people" size={18} color={tokens.muted} />}
              </View>
            </Pressable>
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                <NameRow name={displayNameOf(h.author, t.anonymousUser)}>
                <Text size={15} weight="700" numberOfLines={1} style={{ flexShrink: 1 }}>{displayNameOf(h.author, t.anonymousUser)}</Text>
                {h.author.hide_name ? null : <IdentityBadges flags={identityFlags(h.author)} nameSize={15} />}
                </NameRow>
                <Text size={12} muted style={{ marginStart: "auto", paddingStart: 8 }}>{timeAgoShort(h.updated_at, t)}</Text>
                {/* 🆕 T807 — لا «إبلاغ» على رأس مراجعة الحلقة: لا جدولَ بلاغاتٍ لها بعد، و«تمّ» على فعلٍ لم يُكتب كذب.
                    🆕 T830 — ولصاحب المراجعة «⋯» بالتعديل والحذف، في مراجعة العمل والحلقة */}
                {signedIn && (h.mine ? h.rating != null : !h.episode) ? (
                  <Pressable ref={dotsRef} onPress={() => measureAnchor(dotsRef.current, onHeadMenu)} hitSlop={8} accessibilityLabel={t.moreMenuTitle} style={{ width: 32, height: 24, alignItems: "center", justifyContent: "center" }}>
                    <Icon name="dots" size={16} color={tokens.muted} />
                  </Pressable>
                ) : null}
              </View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                {/* 🆕 T807 — مراجعةُ الحلقة: «الموسم ١ · الحلقة ٢» بعد اسم المسلسل، كما في بطاقتها */}
                <Text size={12} muted numberOfLines={1} style={{ flexShrink: 1 }}>{h.episode ? `${w.title} · ${t.seasonEpLine(h.episode.season, h.episode.episode)}` : w.title}</Text>
                {h.rating != null ? (
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
                    <Icon name="star-filled" size={12} color={STAR} />
                    <Text size={14} weight="700" color={tokens.accent} style={{ writingDirection: "ltr" }}>{h.rating.toFixed(1)}</Text>
                  </View>
                ) : null}
              </View>
              {/* وعنوانُ الحلقة تحته إن عُرف — كما تحت بطاقتها في الخطّ (T799) */}
              {h.episode?.title ? <Text size={12} muted numberOfLines={1} style={{ writingDirection: "auto" }}>{h.episode.title}</Text> : null}
            </View>
          </View>
          {h.review?.trim() || h.images?.length ? (
            h.has_spoiler && !reveal ? (
              <Pressable onPress={() => setReveal(true)} style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 12, alignSelf: "flex-start", paddingVertical: 6, paddingHorizontal: 10, borderRadius: radius.pill, backgroundColor: tokens.surface2 }}>
                <Icon name="eye-off" size={14} color={tokens.muted} />
                <Text size={13} muted>{t.spoilerShow}</Text>
              </Pressable>
            ) : (
              <View style={{ marginTop: 12, gap: 6 }}>
                {h.review?.trim() ? <ReviewText text={h.review_alt && flip ? h.review_alt.text : h.review} size={15} lineHeight={23} /> : null}
                {h.review_alt ? <PersonaAltButton alt={h.review_alt} flip={flip} onFlip={() => setFlip((v) => !v)} /> : null}
                {/* 🆕 T784 — صورُ الرأي تتبدّل وحدها، وتُحجب مع النصّ حين فيه حرق */}
                {h.images?.length ? <ReviewImageCarousel images={h.images} /> : null}
              </View>
            )
          ) : null}
          {/* T610 (س٤٧ «ب») — صاحبُ الرأي يُعجب به أيضاً (الهجرة ٢٧٧) */}
          {actionBar(h.likes, h.liked_by_me, signedIn, h.views)}
        </View>
      )}
    </View>
  );
}

/**
 * 🆕 D-1508 — **رأسُ غرفة المسلسل بمستوييه** (أحمد ٢١ أكتوبر، صورتُه المعتمدة):
 * - «عام» | «الحلقات» — المتحكّمُ المقسَّم نفسُه (القاعدة: عائلتان للتحكّم).
 * - **«عام»**: سطرُ «آخر حلقة» بدل نشرات لوبز في الخيط — لمستُه تفتح غرفتَها.
 * - **«الحلقات»**: شرائحُ المواسم، ثمّ الحلقاتُ من الأحدث بعدد ما قيل وآخره؛ ما لم يشاهده القارئُ مقفل 🔒.
 * - **غرفةُ الحلقة**: «‹ كل الحلقات»، وبطاقتُها (الاسم · التقييم · المدّة) مكانَ النشرة، وشريطُ «لم تشاهدها» بزرِّ «شاهدتها».
 */
/** 🆕 T502 — صفُّ «المراجعات» في الغرفة: شكلُ بطاقة «آخر حلقة» نفسُه (حدٌّ بلون الإطار لا بلون التمييز — بابٌ لا خبر) */
/**
 * 🆕 T766 — **غلافُ الغرفة** (أحمد ٥ ديسمبر، «ج» ثمّ تعديلاته، وراجعه وكلاءُ التصميم والواجهة والمحتوى): بلا شريطٍ علويّ ولا
 * بوستر — الغلافُ تحت شريط الحالة بظلٍّ ثابتٍ في أعلاه (يُقرأ العنوانُ وشريطُ الحالة على أيِّ غلاف) وذوبانٍ في القاع، والرجوعُ
 * والمشاركةُ دائريّان في طرفيه والعنوانُ بينهما بسطرٍ واحد، وتحته «نقاش · نوعُ العمل · في مكتبتك». ثمّ شريحتان في الوسط:
 * المراجعاتُ وأحدثُ حلقة (الأصفرُ لرقمها وحده). كان الرأسُ ٤٦٪ من الشاشة قبل أوّل سطر نقاش، وصار نحو الربع.
 */
function TalkCover({
  d,
  cover,
  onTitle,
  onReviews,
  talk,
}: {
  d: ThreadPayload;
  cover: NonNullable<Parameters<typeof Head>[0]["cover"]>;
  onTitle: () => void;
  onReviews: () => void;
  talk: Parameters<typeof Head>[0]["talk"];
}) {
  const { t, tokens } = useApp();
  /* 🆕 T773 (أحمد ٥ ديسمبر «كبر الهيدر شوي» على الصورة المعتمدة) — **الغلافُ نفسُه على الآيباد بمقاساتٍ أكبر درجة**: الاسمُ ٢٣ (كان ١٨)
     والسطرُ ١٤ والزرّان ٤٤ والشريحتان ٣٨ — ارتفاعُه يتبع محتواه فيطول قليلاً. **والصورةُ مرفوعةٌ إلى ٢٥٪ من أعلاها** («بطل العمل مو
     ظاهر»): في شريطٍ عرضُه ٨٠٠ وقامتُه ~٢٠٠ كان الوسطُ يُري الأكتافَ والبدلات؛ وجوهُ خلفيّات TMDB في ثلثها الأعلى غالباً. الجوالُ كما هو */
  const big = useLayout().tier !== "phone";
  /* 🆕 T778 — رأسُ الغرفة رُسم للآيباد بيده واعتُمد كما هو (T773: «كبر الهيدر شوي»): نصوصُه ورموزُه `fixed` فلا يكبّرها سلّمُ الآيباد مرّةً ثانية */
  const w = d.work;
  const h = d.head;
  if (h.kind !== "talk") return null;
  const bg = backdropUrl(w.backdrop_path, "w780");
  const general = w.media_type === "general";
  const tv = talk.tv;
  /* غرفةُ حلقةٍ لم تُشاهَد: «مغطّاة» في السطر — كانت في سطر العدد الذي حُذف (مراجعةُ الوكيل)، وهي إشارةُ الحرق الوحيدة للغرفة (`talkCoverSub`) */
  const sub = talkCoverSub(d, talk, t);
  const latest = tv && tv.tab === "general" && !talk.pick && tv.latest && tv.latest.season != null && tv.latest.episode != null ? tv.latest : null;
  const reviews = h.reviews && h.reviews.count > 0 && !talk.pick ? h.reviews : null;
  const fwd = I18nManager.isRTL ? "90deg" : "-90deg";
  const RB = big ? 44 : 40;
  const chipText = big ? 14 : 13;
  const face = big ? 22 : 20;
  const round = { width: RB, height: RB, borderRadius: RB / 2, backgroundColor: "rgba(5,5,5,0.55)", borderWidth: 1, borderColor: "rgba(255,255,255,0.16)", alignItems: "center" as const, justifyContent: "center" as const };
  /* الشريحةُ بخلفيّةٍ صمّاء (لا شفّافة): تُقرأ على الغلاف الفاتح كما على الداكن */
  const chip = { flexDirection: "row" as const, alignItems: "center" as const, gap: big ? 7 : 6, height: big ? 38 : 34, paddingHorizontal: big ? 14 : 12, borderRadius: radius.pill, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.bg };
  return (
    <View onLayout={(e) => cover.onHeight(e.nativeEvent.layout.height)} style={{ marginHorizontal: big ? -24 : -16, overflow: "hidden", backgroundColor: tokens.surface }}>
      {bg ? (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Image source={{ uri: bg }} style={{ width: "100%", height: "100%" }} contentFit="cover" contentPosition={big ? { top: "25%", left: "50%" } : undefined} cachePolicy="memory-disk" />
          <Svg style={StyleSheet.absoluteFill} preserveAspectRatio="none" viewBox="0 0 100 100">
            <Defs>
              <SvgGradient id="talk-cover-v2" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={tokens.bg} stopOpacity={0.62} />
                <Stop offset="0.45" stopColor={tokens.bg} stopOpacity={0.5} />
                <Stop offset="1" stopColor={tokens.bg} stopOpacity={1} />
              </SvgGradient>
            </Defs>
            <Rect x="0" y="0" width="100" height="100" fill="url(#talk-cover-v2)" />
          </Svg>
        </View>
      ) : null}
      <View style={{ paddingTop: cover.top + (big ? 14 : 6), paddingHorizontal: big ? 16 : 12, paddingBottom: big ? 20 : 14, gap: big ? 16 : 12 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Pressable onPress={cover.onBack} onLongPress={cover.onBackLong} hitSlop={6} accessibilityRole="button" accessibilityLabel={t.backAria} style={round}>
            {/* رمزُ الرجوع الواحد (D-1624) في زرٍّ دائريّ */}
            <BackChevron color="#F7F7F7" />
          </Pressable>
          <Pressable onPress={onTitle} disabled={general} accessibilityRole={general ? "header" : "link"} style={({ pressed }) => ({ flex: 1, minWidth: 0, alignItems: "center", opacity: pressed ? 0.75 : 1 })}>
            <Text fixed size={big ? 23 : 18} weight="700" numberOfLines={1} style={{ textAlign: "center", ...(big ? { lineHeight: 30 } : null) }}>{general ? t.talkGeneralTitle : w.title}</Text>
            <Text fixed size={big ? 14 : 12} muted numberOfLines={1} style={{ textAlign: "center", marginTop: big ? 3 : 1 }}>{sub}</Text>
          </Pressable>
          <Pressable onPress={cover.onShare} hitSlop={6} accessibilityRole="button" accessibilityLabel={t.shareLinkLabel} style={round}>
            <Icon fixed name="share" size={big ? 19 : 17} color="#F7F7F7" />
          </Pressable>
        </View>
        {reviews || latest ? (
          <View style={{ flexDirection: "row", justifyContent: "center", gap: 8 }}>
            {reviews ? (
              <Pressable onPress={onReviews} hitSlop={5} accessibilityRole="link" accessibilityLabel={`${t.tabTitleReviews} ${reviews.count}`} style={({ pressed }) => ({ ...chip, flexShrink: 0, opacity: pressed ? 0.8 : 1 })}>
                {reviews.faces.length ? (
                  <View style={{ flexDirection: "row" }}>
                    {reviews.faces.slice(0, 2).map((uri, i) => (
                      <View key={i} style={{ width: face, height: face, borderRadius: face / 2, marginStart: i ? -6 : 0, borderWidth: 1.5, borderColor: tokens.bg, overflow: "hidden", backgroundColor: tokens.surface2 }}>
                        {uri ? <Image source={{ uri }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" /> : null}
                      </View>
                    ))}
                  </View>
                ) : (
                  <Icon fixed name="people" size={big ? 16 : 14} color={tokens.accent} />
                )}
                <Text fixed size={chipText} weight="700" numberOfLines={1}>{t.tabTitleReviews}</Text>
                <Text fixed size={chipText} weight="600" muted style={{ fontVariant: ["tabular-nums"] }}>{reviews.count}</Text>
                <View style={{ transform: [{ rotate: fwd }] }}>
                  <Icon fixed name="chevron-down" size={big ? 14 : 12} color={tokens.muted} />
                </View>
              </Pressable>
            ) : null}
            {latest && tv ? (
              <Pressable
                onPress={() => tv.onPick({ season: latest.season!, episode: latest.episode! })}
                hitSlop={5}
                accessibilityRole="button"
                accessibilityLabel={`${t.talkLatestLead} ${t.talkEpPlain(latest.season!, latest.episode!)}`}
                style={({ pressed }) => ({ ...chip, flexShrink: 1, minWidth: 0, opacity: pressed ? 0.8 : 1 })}
              >
                <Text fixed size={chipText} weight="700" numberOfLines={1} style={{ flexShrink: 1 }}>
                  {t.talkLatestLead} <Text fixed size={chipText} weight="700" color={tokens.accent} style={{ writingDirection: I18nManager.isRTL ? "rtl" : "ltr" }}>{t.talkEpPlain(latest.season!, latest.episode!)}</Text>
                </Text>
                <View style={{ transform: [{ rotate: fwd }] }}>
                  <Icon fixed name="chevron-down" size={big ? 14 : 12} color={tokens.muted} />
                </View>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** سطرُ الغلاف: «نقاش · مسلسل/أنمي/فيلم · في مكتبتك/شاهدته/مغطّاة» — واحدٌ للغلاف وبطاقة العمود الجانبيّ */
function talkCoverSub(d: ThreadPayload, talk: Parameters<typeof Head>[0]["talk"], t: ReturnType<typeof useApp>["t"]): string {
  const w = d.work;
  const h = d.head;
  if (h.kind !== "talk") return "";
  if (w.media_type === "general") return h.overview || t.talkGeneralSub;
  const kind = w.media_type === "tv" ? (w.anime ? t.animeBadge : t.typeSeries) : t.typeMovie;
  const tv = talk.tv;
  const covered = !!talk.pick && !!tv && !talk.revealAll && !tv.watchedEps.has(talkEpisodeKey(talk.pick.season, talk.pick.episode)) && talk.count > 0;
  return [t.talkCoverKind, kind, covered ? t.talkCovered : h.watched ? t.talkWatchedIt : h.in_library ? t.talkInLibrary : null].filter(Boolean).join(" · ");
}

/**
 * 🆕 T773 — **بطاقةُ العمل في العمود الجانبيّ صارت رأسَ الغرفة** على الآيباد بالعرض (أحمد ٥ ديسمبر: «الافقي ليش حاد هيدر فوق الرسايل؟
 * يسار كافي مثل اول»): صورةُ العمل كاملةً ١٦:٩ (الوجوهُ ظاهرة) وعليها زرّا الرجوع والمشاركة بدل الشريط العلويّ الذي حُذف، وتحتها
 * الملصقُ والاسمُ وسطرُ الغلاف والتقييم. النقاشُ العامّ بلا صورة: الزرّان في صفٍّ فوق البطاقة
 */
/** زرّا الرجوع والمشاركة الدائريّان للعمود الجانبيّ (T773) — مثبّتان فوق ما يتمرّر */
function SideNavButtons({ onBack, onBackLong, onShare }: { onBack: () => void; onBackLong: () => void; onShare: () => void }) {
  const { t } = useApp();
  const round = { width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(5,5,5,0.55)", borderWidth: 1, borderColor: "rgba(255,255,255,0.16)", alignItems: "center" as const, justifyContent: "center" as const };
  return (
    <View pointerEvents="box-none" style={{ flexDirection: "row", justifyContent: "space-between" }}>
      <Pressable onPress={onBack} onLongPress={onBackLong} hitSlop={6} accessibilityRole="button" accessibilityLabel={t.backAria} style={round}>
        <BackChevron color="#F7F7F7" />
      </Pressable>
      <Pressable onPress={onShare} hitSlop={6} accessibilityRole="button" accessibilityLabel={t.shareLinkLabel} style={round}>
        {/* T778 — زرّا اللوح الجانبيّ كزرَّي الرأس (`fixed` ١٩) */}
        <Icon fixed name="share" size={19} color="#F7F7F7" />
      </Pressable>
    </View>
  );
}

function TalkSideCard({ d, onTitle, talk }: { d: ThreadPayload; onTitle: () => void; talk: Parameters<typeof Head>[0]["talk"] }) {
  const { t, tokens, locale } = useApp();
  const w = d.work;
  const general = w.media_type === "general";
  const bg = general ? null : backdropUrl(w.backdrop_path, "w780");
  const poster = posterFor(w.poster_path, 104);
  /* الزرّان مثبّتان فوق العمود (`SideNavButtons` في الشاشة)؛ هنا مكانُهما: على الصورة، أو صفٌّ فارغٌ فوق بطاقة النقاش العامّ */
  return (
    <View style={{ marginTop: 12, gap: 12 }}>
      {bg ? null : <View style={{ height: 40 }} />}
      <View style={{ borderRadius: radius.card, borderWidth: 1, borderColor: tokens.border, overflow: "hidden", backgroundColor: tokens.surface }}>
        {bg ? (
          <View style={{ width: "100%", aspectRatio: 16 / 9 }}>
            {/* الصورةُ والصفُّ تحتها رابطٌ واحدٌ لقارئ الشاشة: الصورةُ تُلمس ولا تُقرأ مرّتين */}
            <Pressable onPress={onTitle} accessible={false} style={StyleSheet.absoluteFill}>
              <Image source={{ uri: bg }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" />
              {/* ظلٌّ خفيفٌ أعلى الصورة وحدَه ليُقرأ الزرّان فوق صورةٍ فاتحة */}
              <Svg style={StyleSheet.absoluteFill} preserveAspectRatio="none" viewBox="0 0 100 100" pointerEvents="none">
                <Defs>
                  <SvgGradient id="talk-side-top" x1="0" y1="0" x2="0" y2="1">
                    <Stop offset="0" stopColor="#050505" stopOpacity={0.45} />
                    <Stop offset="0.35" stopColor="#050505" stopOpacity={0} />
                  </SvgGradient>
                </Defs>
                <Rect x="0" y="0" width="100" height="100" fill="url(#talk-side-top)" />
              </Svg>
            </Pressable>
          </View>
        ) : null}
        <Pressable onPress={onTitle} disabled={general} accessibilityRole={general ? "header" : "link"} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14 }}>
          <View style={{ width: 58, aspectRatio: general ? 1 : 2 / 3, borderRadius: radius.poster, overflow: "hidden", backgroundColor: tokens.surface2, borderWidth: 1, borderColor: tokens.border, alignItems: "center", justifyContent: "center" }}>
            {general ? (
              <Image source={require("../../assets/loopz-mark.png")} style={{ width: 36, height: 36, borderRadius: 18 }} contentFit="cover" />
            ) : poster ? <Image source={{ uri: poster }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" /> : null}
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
            <Text size={17} weight="700" numberOfLines={2}>{general ? t.talkGeneralTitle : w.title}</Text>
            <Text size={12} muted numberOfLines={2}>{talkCoverSub(d, talk, t)}</Text>
            {!general && w.community.count > 0 ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                <Icon name="star-filled" size={13} color={STAR} />
                <Text size={13} weight="700" color={tokens.accent}>{w.community.avg.toFixed(1)}</Text>
                <Text size={12} muted>· {t.communityRating} ({num(w.community.count, locale)})</Text>
              </View>
            ) : null}
          </View>
        </Pressable>
      </View>
    </View>
  );
}

function ReviewsRow({ count, faces, onPress }: { count: number; faces: (string | null)[]; onPress: () => void }) {
  const { t, tokens, locale } = useApp();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={`${t.tabTitleReviews} ${count}`}
      style={({ pressed }) => ({ marginTop: 12, flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: radius.card, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface, opacity: pressed ? 0.8 : 1 })}
    >
      {/* أيقونةُ تبويب المراجعات نفسُها (`people`) فيُعرف أنه البابُ نفسُه */}
      <Icon name="people" size={16} color={tokens.accent} />
      <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Text size={14} weight="700" numberOfLines={1} style={{ flexShrink: 1 }}>{t.tabTitleReviews}</Text>
        <Text size={13} weight="600" color={tokens.muted} style={{ fontVariant: ["tabular-nums"] }}>{num(count, locale)}</Text>
      </View>
      {faces.length ? (
        <View style={{ flexDirection: "row" }}>
          {faces.map((uri, i) => (
            <View key={i} style={{ width: 26, height: 26, borderRadius: 13, marginStart: i ? -8 : 0, borderWidth: 2, borderColor: tokens.surface, overflow: "hidden", backgroundColor: tokens.surface2 }}>
              {uri ? <Image source={{ uri }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" /> : null}
            </View>
          ))}
        </View>
      ) : null}
      <View style={{ transform: [{ rotate: I18nManager.isRTL ? "90deg" : "-90deg" }] }}>
        <Icon name="chevron-down" size={14} color={tokens.muted} />
      </View>
    </Pressable>
  );
}

/** `keepList` — 🆕 T750: في العمود الجانبيّ (iPad أفقيّاً) تبقى قائمةُ الحلقات تحت صفِّ الحلقة المختارة وهي مضاءةٌ فيها،
 *  فتنتقل بين الحلقات من القائمة نفسِها بجانب الكلام بلا رجوع. الجوالُ كما هو: الحلقةُ المختارةُ صفٌّ واحدٌ مكانَ القائمة */
function TvTalkHead({ d, talk, tv, keepList = false, noLatest = false }: { d: ThreadPayload; talk: { pick: EpisodeRef | null }; tv: NonNullable<Parameters<typeof Head>[0]["talk"]["tv"]>; keepList?: boolean; /** 🆕 T766 — أحدثُ حلقةٍ شريحةٌ على الغلاف */ noLatest?: boolean }) {
  const { t, tokens } = useApp();
  const seasons = d.head.kind === "talk" ? d.head.seasons ?? [] : [];
  const signedIn = d.viewer.signed_in;
  const pick = talk.pick;
  const season = tv.season ?? tv.latest?.season ?? seasons[seasons.length - 1]?.season ?? 1;
  const seasonInfo = seasons.find((x) => x.season === season) ?? null;
  /* 🆕 R56 — حلقاتُ الموسم من مسار صفحة العمل نفسِه (`seasonQuery` — الكاشُ مشترك): رقمُ TMDB والعنوانُ والصورة */
  const sq = useQuery({ ...seasonQuery(d.work.tmdb_id, season), enabled: tv.tab === "episodes" && (!pick || keepList) && !!seasonInfo });
  const aired = useMemo(() => (sq.data ? airedEpisodes(sq.data.episodes) : null), [sq.data]);

  let pickRow: React.ReactNode = null;
  if (pick) {
    const b = tv.pickBulletin;
    const watched = tv.watchedEps.has(talkEpisodeKey(pick.season, pick.episode));
    const facts = [t.talkEpShort(pick.season, pick.episode), b?.bulletin_vote ? `★ ${b.bulletin_vote}` : null, b?.bulletin_runtime ?? null].filter(Boolean).join(" · ");
    /* 🆕 R53 — **غرفةُ الحلقة صفٌّ واحد** (أحمد ٢١ أكتوبر بفيديو: «ماخذ مساحة كبيرة ولازم انزل تحت اشوف الكتابات»؛ «ب» المعتمد):
       كانت أربعةَ صفوف — «‹ كل الحلقات» وبطاقةُ الحلقة وشريطُ «لم تشاهدها» وزرُّ الحرق — ~٣٠٠ نقطة قبل أوّل تعليق.
       الآن: رجوعٌ دائريّ · «م٢ · ح٣ · ★ · المدّة» فوق الاسم · «شاهدتها» في الطرف (أو ✓ أخضر بعدها). و«مغطّاة» انتقلت لسطر العدد */
    pickRow = (
      /* 🆕 R54 — بلون الصفحة لا السطحِ الرماديّ (أحمد ٢١ أكتوبر «أ»: «لون خلفية الحلقة يناسب لون الثيم») والإطارُ الرفيع وحده — كصفوف «تابِع
         المشاهدة» (D-1089). و«شاهدتها» لا تنكمش ولا تُدفع: لقطتُه أظهرتها مقصوصةً خارج الكرت، فالوسطُ هو الذي يتنازل ويقصّ اسمَه */
      <View style={{ marginTop: 12, flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderColor: tokens.border, borderRadius: radius.card, backgroundColor: tokens.bg, padding: 10, overflow: "hidden" }}>
        <Pressable
          onPress={() => tv.onPick(null)}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={t.talkAllEpisodes}
          style={({ pressed }) => ({ width: 34, height: 34, borderRadius: 17, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface2, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.7 : 1 })}
        >
          <View style={{ transform: [{ rotate: I18nManager.isRTL ? "-90deg" : "90deg" }] }}>
            <Icon name="chevron-down" size={15} color={tokens.fg} />
          </View>
        </Pressable>
        <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0, gap: 2 }}>
          <Text size={11} weight="700" color={tokens.accent} numberOfLines={1}>{facts}</Text>
          <Text size={15} weight="700" numberOfLines={1}>{b?.bulletin_name ?? t.talkEpisodeLabel(pick.episode)}</Text>
        </View>
        {watched ? (
          <View style={{ flexShrink: 0, flexDirection: "row", alignItems: "center", gap: 4 }}>
            <Icon name="check" size={13} color={tokens.success} />
            <Text size={12} weight="700" color={tokens.success}>{t.talkEpWatched}</Text>
          </View>
        ) : signedIn ? (
          <View style={{ flexShrink: 0 }}>
            <Chip label={t.talkMarkEpWatched} active onPress={() => tv.onWatched(pick)} leading={<Icon name="check" size={13} color={tokens.onAccent} />} />
          </View>
        ) : null}
      </View>
    );
    if (!keepList) return pickRow;
  }

  return (
    <View>
      {pickRow}
      <View style={{ paddingTop: 12 }}>
        <Segmented
          items={[
            { id: "general", label: t.talkTabGeneral },
            { id: "episodes", label: t.talkTabEpisodes },
          ]}
          value={tv.tab}
          onChange={(v) => tv.onTab(v === "episodes" ? "episodes" : "general")}
        />
      </View>
      {tv.tab === "general" ? (
        !noLatest && tv.latest && tv.latest.season != null && tv.latest.episode != null ? (
          <Pressable
            onPress={() => tv.onPick({ season: tv.latest!.season!, episode: tv.latest!.episode! })}
            accessibilityRole="button"
            style={({ pressed }) => ({ marginTop: 12, flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: radius.card, borderWidth: 1, borderColor: tokens.accent, backgroundColor: tokens.surface, opacity: pressed ? 0.8 : 1 })}
          >
            <Text size={13} numberOfLines={1} style={{ flex: 1 }}>
              <Text size={13} weight="700" color={tokens.accent}>{t.talkLatestEpisode(tv.latest.season, tv.latest.episode)}</Text>
              {tv.latest.bulletin_name ? ` «${tv.latest.bulletin_name}»` : ""}
              {tv.latest.bulletin_vote ? ` · ★ ${tv.latest.bulletin_vote}` : ""}
            </Text>
            <Text size={12} muted>{t.talkComments(tv.stats.get(talkEpisodeKey(tv.latest.season, tv.latest.episode))?.count ?? 0)}</Text>
            <View style={{ transform: [{ rotate: I18nManager.isRTL ? "90deg" : "-90deg" }] }}>
              <Icon name="chevron-down" size={14} color={tokens.muted} />
            </View>
          </Pressable>
        ) : null
      ) : (
        <View>
          {/* «ت٥أ» (أحمد ٢٦ نوفمبر): المواسمُ عائلةُ المقسّم بخطٍّ أصفر تتمرّر — لا كبسولات */}
          <View style={{ paddingVertical: 8 }}>
            <Segmented
              scroll
              items={[...seasons].reverse().map((x) => ({ id: String(x.season), label: t.talkSeasonLabel(x.season) }))}
              value={String(season)}
              onChange={(v) => tv.onSeason(Number(v))}
            />
          </View>
          {/* 🆕 R56 — الحلقاتُ بأرقام TMDB وعناوينها وصورها (أحمد: «١ أ» الصورةُ مغبّشةٌ لما لم تشاهده لأنّ صورَ الحلقات تحرق،
              «٢ ب» العنوانُ المكرّرُ من الرقم لا يُعرض). وقبل وصول الموسم مؤشّرٌ لا أرقامٌ تخمينيّة؛ وإن فشل فالعددُ القديم كما كان */}
          {!seasonInfo ? null : aired ? (
            aired.map((e) => {
              const n = e.episode_number;
              const k = talkEpisodeKey(season, n);
              const st = tv.stats.get(k);
              const watched = tv.watchedEps.has(k);
              const name = episodeTitle(e.name) ?? episodeBulletin(d.rows, { season, episode: n })?.bulletin_name ?? null;
              const still = e.still_path ? backdropUrl(e.still_path, "w300") : null;
              const on = !!pick && pick.season === season && pick.episode === n;
              return (
                <Pressable
                  key={k}
                  onPress={() => tv.onPick({ season, episode: n })}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={[t.talkEpisodeLabel(n), name].filter(Boolean).join(" · ")}
                  style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, paddingHorizontal: on ? 8 : 0, marginHorizontal: on ? -8 : 0, borderRadius: on ? radius.md : 0, backgroundColor: on ? tokens.surface : undefined, borderBottomWidth: 1, borderBottomColor: tokens.divider, opacity: pressed ? 0.7 : 1 })}
                >
                  <View style={{ width: 112, height: 63, borderRadius: radius.md, overflow: "hidden", backgroundColor: tokens.surface2, alignItems: "center", justifyContent: "center" }}>
                    {still ? <Image source={{ uri: still }} style={{ position: "absolute", width: "100%", height: "100%" }} contentFit="cover" blurRadius={watched ? 0 : 18} cachePolicy="memory-disk" recyclingKey={k} /> : null}
                    {watched ? (
                      <View style={{ position: "absolute", bottom: 5, end: 5, width: 20, height: 20, borderRadius: 10, backgroundColor: tokens.success, alignItems: "center", justifyContent: "center" }}>
                        <Icon name="check" size={12} color={tokens.bg} />
                      </View>
                    ) : (
                      <>
                        {still ? <View style={{ position: "absolute", width: "100%", height: "100%", backgroundColor: "rgba(0,0,0,0.35)" }} /> : null}
                        <Icon name="eye-off" size={18} color={still ? "#fff" : tokens.muted} />
                      </>
                    )}
                  </View>
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                      <Text size={14} weight="700" numberOfLines={1} style={{ flexShrink: 1 }}>{t.talkEpisodeLabel(n)}</Text>
                      <Text size={12} weight="700" color={st?.count ? tokens.accent : tokens.muted} style={{ marginStart: "auto" }}>{t.talkComments(st?.count ?? 0)}</Text>
                    </View>
                    {name ? <Text size={13} numberOfLines={1}>{name}</Text> : null}
                    <Text size={12} muted numberOfLines={1}>{[e.air_date ? formatDateShort(e.air_date, t) : null, watched ? t.talkEpWatched : null, st?.last ? timeAgoShort(st.last, t) : null].filter(Boolean).join(" · ") || " "}</Text>
                  </View>
                </Pressable>
              );
            })
          ) : sq.isError ? (
            Array.from({ length: seasonInfo.episodes }, (_, i) => seasonInfo.episodes - i).map((n) => {
              const k = talkEpisodeKey(season, n);
              const st = tv.stats.get(k);
              return (
                <Pressable key={k} onPress={() => tv.onPick({ season, episode: n })} accessibilityRole="button" style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: tokens.divider, opacity: pressed ? 0.7 : 1 })}>
                  <Text size={14} weight="700" style={{ flex: 1 }}>{t.talkEpisodeLabel(n)}</Text>
                  <Text size={12} weight="700" color={st?.count ? tokens.accent : tokens.muted}>{t.talkComments(st?.count ?? 0)}</Text>
                </Pressable>
              );
            })
          ) : (
            <ActivityIndicator color={tokens.accent} style={{ paddingVertical: 24 }} />
          )}
        </View>
      )}
    </View>
  );
}
