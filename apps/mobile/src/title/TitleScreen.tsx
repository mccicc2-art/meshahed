import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useReducer } from "react";
import { AccessibilityInfo, AppState, BackHandler, Platform, Pressable, ScrollView, Share, StyleSheet, View, useWindowDimensions, type ViewInstance, type ScrollViewInstance } from "react-native";
import { Image } from "expo-image";
import { useFocusEffect, useNavigationContainerRef, useRouter } from "expo-router";
import { stackAboveRoots } from "../nativeStack";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, qk, write, ApiError, isGuest, useGuestUpgrade } from "../api";
import { useApp } from "../state";
import { openThreadPath } from "../thread/route";
import { shell, type NativeRoot } from "../shell";
import { Button, Text, Toast, TopBar, toastReducer } from "../ui";
import { Icon } from "../icons";
import { Chip } from "../library/Chip";
import { radius } from "../theme";
import { CONFIG } from "../config";
import { shortPath } from "@/core/shareLink";
import { backdropUrl, posterUrl } from "@/core/media";
import { num } from "@/core/i18n";
import { movieOut } from "@/core/release";
import { formatDateShort } from "@/core/when";
import { SeasonAccordion, firstOpenSeason, seasonQuery } from "./SeasonAccordion";
import { WhenSheet, type WhenTarget } from "./WhenSheet";
import { titleSeed, prefetchFirstSeason, titleQuery, takePress, seedSrc, takeNet } from "./seed";
import { mark } from "../perfMarks";
import { TrailerPlayer } from "../trailers/TrailerPlayer";
import { ActionRow } from "./ActionRow";
import { Sheet } from "../library/Sheet";
import { DropMenu, measureAnchor, type Anchor } from "../library/HoldMenu";
import { SendTitleSheet } from "../messages/SendSheets";
import { ArtSheet } from "./ArtSheet";
import { HomeLogo } from "../Logo";
import { Clipboard } from "react-native";
import { useExtras, RatingsLine, Pulse, WatchWhere, ListSheet, CastRail, RelatedRails, extrasKey, SectionBar, CrewRail, DetailsCard, AwardsCard, VideoRail, type InfoSection } from "./TitleExtras";
import { useCommunity, CommunityTab, ReviewSheet, RatersSheet, RATERS_WORDS, communityKey } from "./TitleCommunity";
import { takeTitleTab } from "./tabAsk";
import type { TitleTrailerPayload } from "@/core/contracts/title";
import type {
  FavoriteBody,
  FollowBody,
  LikeBody,
  TitleCommunityPayload,
  RateBody,
  SetDroppedBody,
  ShowRefBody,
  ShowWatchedResult,
  TitleExtrasPayload,
  TitlePayload,
  ToggleMovieBody,
  TrackResult,
  UnfollowBody,
  UnrateBody,
} from "../contracts";
import { openProfile, profileHandleOf } from "../member/open";
import { useHomeDoor } from "../homeDoor";

/**
 * ====== صفحةُ العمل أصليّةً — Phase 11-D · D1 (D-956) ======
 *
 * 🔑 **الأصلُ شاشةُ v1.1 القديمة** (`app/title/[kind]/[id].tsx` في `07939101`، D-916/
 * D-919) **فوق العقد نفسِه** `GET /api/v1/title/{kind}/{id}` ومساراتِ `track/*` —
 * أُعيدت بلباس نظام التصميم الحاليّ (الترويسةُ ٦٤ · segmented · الرقاقاتُ ·
 * `Button` الواحد) **وبتشريح الصفحة الويبيّة**: ترويسةٌ بالرجوع والمشاركة ·
 * الخلفيّةُ والملصقُ والاسمُ والسنةُ والأنواعُ · الأفعالُ (أتابع · شاهدته · أوقفت)
 * · التقييمُ من ١٠ · تبويبا **الحلقات** و**المعلومات**.
 *
 * 🆕 **D2/D3 في الشاشة نفسِها** (`TitleExtras` · `TitleCommunity`): IMDb/RT/العمر
 * والنبضُ · أين أشاهده · المفضّلُ · «إلى قائمة» · الطاقمُ · السلسلةُ والمشابهات ·
 * تبويبُ المجتمع (آراءٌ ونشرات) · ورقةُ رأيي بنصّه و«فيها حرق». **ما بقي باباً
 * ويبيّاً بقرار**: التريلرُ (مشغّلُ الصفحة بصوته D-933) · النقاشُ المتشعّب (`/talk`) ·
 * صفحةُ الشخص · إنشاءُ قائمةٍ جديدة · قائمةُ ⋮ (الغلاف · الإبلاغ). **لا يُفتح من
 * الويب** حتى B6: الوصولُ من المكتبة و«اكتشف» الأصليّتين (دفعٌ في المكدّس).
 *
 * 🔑 **الكتابةُ تفاؤليّةٌ ثمّ إعادةُ جلب**: مساراتُ `track/*` تُبطل `home`/`me:library`/
 * `me:stats` لا `title:*` — فالشاشةُ تعدّل كاشَها فوراً ثمّ تعيد الجلبَ لتأكيد
 * الخادم (كما `TitleActions` في الويب: التفاؤلُ ثمّ الارتداد عند الفشل).
 */
const PAGE_PAD = 16;

/** D-1000 — `from="web"`: فُتحت من صفحةٍ ويبيّة؛ أبوابُها بلا `returnTo` والرجوعُ إلى تلك الصفحة */
export function TitleScreen({ kind, id, from = "library" }: { kind: "tv" | "movie"; id: number; from?: NativeRoot | "web" }) {
  const { t, tokens, locale } = useApp();
  const router = useRouter();
  const nav = useNavigationContainerRef();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const { width } = useWindowDimensions();
  /* 🆕 T502 — صفُّ «المراجعات» في غرفة النقاش يطلب تبويبَها (`tabAsk.ts`): يُؤخذ عند التركيب إن دُفعت الصفحة، وعند عودة
     التركيز إن رجع إليها من الغرفة */
  const [tab, setTab] = useState<"episodes" | "info" | "community">(() => takeTitleTab(kind, id) ?? (kind === "tv" ? "episodes" : "info"));
  useFocusEffect(
    useCallback(() => {
      const asked = takeTitleTab(kind, id);
      if (asked) setTab(asked);
    }, [kind, id]),
  );
  /* D-1326 — النغمةُ تُعلَن حيث يُعرف المعنى: نجاحٌ أخضر · معلومةٌ محايدة · والغائبُ خطأٌ كما كان */
  const [toast, setToast] = useReducer(toastReducer, null);
  /* 🆕 T681 — توستُ «قيّمته ٨ · تراجع» بعد نجمةٍ تحفظ مباشرةً («١أ»). حالةٌ مستقلّةٌ لا داخل `toastReducer` لأنّ له زرّاً */
  const [undoRate, setUndoRate] = useState<{ n: number; prev: number | null } | null>(null);
  /* قارئُ الشاشة لا يلحق توستاً بأربع ثوانٍ: مهلةُ التراجع معه عشر (مراجعةُ آيفون ٧) */
  const [srOn, setSrOn] = useState(false);
  useEffect(() => {
    void AccessibilityInfo.isScreenReaderEnabled().then(setSrOn);
    const sub = AccessibilityInfo.addEventListener("screenReaderChanged", setSrOn);
    return () => sub.remove();
  }, []);
  const [more, setMore] = useState(false);
  /* D-1034 — انبثاقُ التقييم بحالتين: `edit` فتحه صاحبُه · `prompt` صعد بعد «شاهدته»/آخر حلقة */
  const [reviewOpen, setReviewOpen] = useState<false | "edit" | "prompt">(false);
  /**
   * 🆕 T649 — «متى شاهدتها؟» بعد «الموسم كامل» و«شاهدته» للمسلسل (أحمد ٢٩ نوفمبر — «١ أ»، `WhenSheet`). وإن صادف انبثاقَ التقييم
   * (آخرُ موسمٍ يُنهي المسلسل — والانبثاقُ يُفتح مع التفاؤل قبل ردِّ الخادم) فالتقييمُ أوّلاً والسؤالُ بعده: نافذتان معاً على آيفون
   * لا تُعرض الثانية. **والسؤالُ لا يُرسم إلّا من مؤقِّت** (`whenReady`، المراجعة الثانية): حالةٌ تُضبط في أثرٍ بعد الرسم كانت تترك
   * إطاراً واحداً تُركَّب فيه الورقةُ والانبثاقُ ينسحب. المهلةُ بعد إغلاق الانبثاق عرفُ D-R338-10 (آيفون ٧٠٠ · أندرويد ٢٦٠)
   */
  const [askWhen, setAskWhen] = useState<WhenTarget | null>(null);
  /* والعكسُ أيضاً (المراجعة الثانية): انبثاقٌ يُطلب والورقةُ معروضة (إعادةُ جلبٍ قلبت «منتهٍ») ينتظر إغلاقَها ومهلتَها — والإمساكُ يُضبط
     في الضغطة نفسها التي تُغلقها، فلا إطارَ تُركَّب فيه نافذةٌ والأخرى تنسحب */
  const [whenHold, setWhenHold] = useState(false);
  const closeWhen = useCallback(() => {
    setAskWhen(null);
    setWhenHold(true);
    setTimeout(() => setWhenHold(false), Platform.OS === "ios" ? 700 : 260);
  }, []);
  const [whenReady, setWhenReady] = useState(false);
  const reviewClosedAt = useRef(0);
  const reviewWas = useRef(reviewOpen);
  useEffect(() => {
    if (reviewWas.current && !reviewOpen) reviewClosedAt.current = Date.now();
    reviewWas.current = reviewOpen;
  }, [reviewOpen]);
  useEffect(() => {
    if (!askWhen) {
      setWhenReady(false);
      return;
    }
    /* المعروضةُ تبقى: انبثاقٌ طُلب بعدها ينتظرها هو (شرطُ رسمه أدناه) لا العكس */
    if (whenReady || reviewOpen) return;
    const hold = Platform.OS === "ios" ? 700 : 260;
    const h = setTimeout(() => setWhenReady(true), Math.max(0, reviewClosedAt.current + hold - Date.now()));
    return () => clearTimeout(h);
  }, [askWhen, reviewOpen, whenReady]);
  /* D-959 — التريلرُ يعمل في الصفحة: تشغيلٌ صريحٌ بضغطة، **ومغادرةُ التبويب توقفه**
     فلا يعود صوتٌ من نفسه حين يرجع القارئُ إلى «المعلومات».
     🆕 D-964 — **والرغبةُ والكتمُ هنا لا في المشغّل**: حالةٌ داخلَه تموت مع إعادة
     التركيب فيستأنف ما أوقفه صاحبُه (حجّةُ الصفِّ نفسُها، `TrailersRail`). */
  const [trailerOn, setTrailerOn] = useState(false);
  const [trailerWant, setTrailerWant] = useState(true);
  const [trailerMuted, setTrailerMuted] = useState(false);

  /* D-1141 — العملُ عامٌّ: لا ينتظر الرمز (كان ٦ث في تسجيل خالد). 🆕 D-1224 — الجالبُ في `seed.ts` لأنّ لمسَ البطاقة يبدؤه قبل الصفحة */
  const q = useQuery(titleQuery(kind, id));
  const d = q.data;
  /* 🆕 T675 — **الخادمُ أعطى صفحةَ رقمٍ جديد**: عملٌ حذفه TMDB أو دمجه، ووجدنا رقمَه الجديد ونقلنا إليه صفوفَ الأعضاء
     (`src/lib/titleMoves.ts`). الشاشةُ تنتقل إليه بصمتٍ ومعها ردُّه (فلا طلبَ ثانياً)، لأنّ كلَّ فعلٍ هنا — المتابعة والتقييم والمشاهدة —
     يُكتب برقم الشاشة: لو بقيت على القديم لكتبت إلى رقمٍ لم يعد موجوداً. لا رسالةَ للعضو (أحمد ١ ديسمبر: «ما يطلع رسالة … ولا فشل») */
  useEffect(() => {
    if (!d || d.id === id || d.kind !== kind) return;
    qc.setQueryData(qk.title(kind, d.id), d);
    router.replace({ pathname: "/title/[kind]/[id]", params: { kind, id: String(d.id), from } });
  }, [d, id, kind, from, qc, router]);
  /* 🆕 D-1221 — الاسمُ والملصقُ من البطاقة التي فُتحت منها الصفحة (كاشُ `react-query`)، يُرسمان فوراً بدل الهيكل الفارغ حتى يصل
     العمل؛ ويُحسب مرّةً عند الفتح وحده (`seed.ts`). ومسلسلٌ لم يُشاهَد منه شيءٌ يطلب حلقاتِ موسمه الأوّل الآن لا بعد الردّ. */
  const [seed] = useState(() => (q.data ? null : titleSeed(qc, kind, id)));
  /* 🆕 D-1224 — `title.tap`: من لمس البطاقة إلى أوّل التزامٍ للصفحة — هذا ما ينتظره النظامُ قبل أن يبدأ الانزلاق */
  useLayoutEffect(() => {
    const at = takePress(kind, id);
    if (at !== null) mark("title.tap", performance.now() - at, { screen: kind, src: seed ? seedSrc() : q.data ? "cached" : "none" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (kind === "tv" && !qc.getQueryData(qk.title(kind, id))) prefetchFirstSeason(qc, id);
  }, [qc, kind, id]);
  /** 🆕 D-1141 — ردُّ زائر: حالتي مجهولة — الأفعالُ والعدّاداتُ هيكلٌ معطَّل حتى الترقية */
  const guest = isGuest(d);
  const up = useGuestUpgrade(guest, q.refetch);
  /* 🆕 D-1628 — **النجمةُ بابان** (أحمد ٢ نوفمبر: «بالأول يظهر له قيم و زر عرض جميع التقييمات و إذا كان قيمها يظهر له القائمة و زر
     تقيمي»): من لم يقيّم يفتح التقييمَ وتحته «عرض جميع التقييمات»؛ من قيّم — والزائرُ — يفتح «من قيّم» وفيه زرُّ تقييمي */
  const [ratersOpen, setRatersOpen] = useState(false);
  /* 🆕 T474 — **فيلمٌ لم يُعرض** (`core/release.ts` — القاعدةُ نفسُها في الخادم والويب): لا «شاهدته» ولا تقييم، وكلُّ بابٍ
     للتقييم يقول متى يُفتح بدل ورقةٍ يردّها الخادم. ومن أشّره قبل الحارس يبقى له التراجع */
  const unreleased = d?.kind === "movie" && !movieOut(d.release_date, d.status);
  const editReview = () => {
    if (unreleased) setToast({ text: t.rateOpensOnRelease, tone: "info" });
    else {
      flushQuick(); // 🆕 T681 — نجمةٌ تنتظر مهلتَها تُكتب قبل الانبثاق: يفتح على رقمها ويحفظ فوقها
      setReviewOpen("edit");
    }
  };
  const openPulse = () => {
    if (!d) return;
    if (guest || d.me.rating != null) setRatersOpen(true);
    else editReview();
  };
  /* 🆕 D-1118 — `title.open`: من فتح الشاشة إلى أوّل بيانات (`cached=1` إن رُسمت من الكاش/الملفّ) */
  const openMark = useRef<{ t0: number; cached: number } | null>({ t0: performance.now(), cached: q.data ? 1 : 0 });
  useEffect(() => {
    if (!d || !openMark.current) return;
    /* 🆕 المهمّة ٣١٩ — من الشبكة: زمنُ الرحلة وحصّةُ الخادم بمراحلها (`takeNet`)؛ من الكاش لا رحلةَ فلا شيء */
    const net = openMark.current.cached ? null : takeNet(kind, id);
    /* 🆕 المهمّة ٦٧٤ — `tl=1`: الردُّ جاء بلا مقطعه (لم يجهز في مهلته) — يُقرأ بجانب `strl` */
    mark("title.open", performance.now() - openMark.current.t0, { cached: openMark.current.cached, screen: kind, guest: isGuest(d) ? 1 : 0, ...(d.trailer_late ? { tl: 1 } : {}), ...(net ?? {}) });
    openMark.current = null;
  }, [d, kind, id]);
  /* 🆕 D-1118 — **الموسمُ المفتوحُ يُجلب مع الصفحة لا بعد رسم قائمتها**: ما إن تُعرف الصفحةُ (من الكاش أو
     الشبكة) يبدأ جلبُ حلقات أوّل موسمٍ لم يكتمل — والقائمةُ حين تُرسم تجده في الطريق أو واصلاً (المفتاحُ واحد). */
  useEffect(() => {
    if (!d || d.kind !== "tv") return;
    const n = firstOpenSeason(d);
    if (n !== null) void qc.prefetchQuery(seasonQuery(d.id, n));
  }, [d, qc]);
  const extras = useExtras(kind, id);
  const x = extras.data;
  /* 🆕 المهمّة ٦٧٤ — ردُّ العمل لم ينتظر مقطعَه (`trailer_late`) ⇒ يُطلب وحدَه هنا، عامّاً بلا رمز. مكانُه تحت النبذة في «المعلومات»
     وما تحته (الطاقمُ والمشابهات) يصل مع «الإضافات» في الوقت نفسِه تقريباً — فلا قفزةَ تُرى غالباً */
  const lateTrailer = useQuery({
    queryKey: ["title:trailer", kind, id],
    queryFn: async () => (await api<TitleTrailerPayload>(`/api/v1/title/${kind}/${id}/trailer`, { auth: false })).data,
    enabled: !!d?.trailer_late,
    staleTime: 60 * 60_000,
  });
  /* 🆕 T680 — مقطعٌ اختاره القارئُ من صفّ «المقاطع» يحلّ في المشغّل الواحد محلَّ الأوّل */
  const [pickedVideo, setPickedVideo] = useState<string | null>(null);
  const trailerKey = pickedVideo ?? d?.trailer_key ?? (d?.trailer_late ? (lateTrailer.data?.trailer_key ?? null) : null);
  /* مصفوفةٌ ثابتةُ الهويّة: المشغّلُ يعيد الحياةَ لمقطعٍ رُفض كلّما تغيّرت (`setDead(false)`)، والشاشةُ تُرسم الآن مع كلِّ قسمٍ
     يضيء — فمصفوفةٌ جديدةٌ في كلِّ رسمٍ كانت تُحيي المرفوضَ أثناء التمرير (مراجعةُ وكيل الأندرويد) */
  const trailerKeys = useMemo(() => (trailerKey ? [trailerKey] : []), [trailerKey]);
  const upX = useGuestUpgrade(isGuest(x), extras.refetch);
  /* قوائمي ومفضّلتي من الإضافات، والباقي من العمل — أيُّهما زائرٌ يعطّل صفَّ الأفعال */
  const pending = guest || isGuest(x);
  /* 🆕 D-1566 — **تُجلب مع العمل لا مع فتح التبويب** (أحمد ٢٩ أكتوبر: «هنا احتاج يظهر عدد المراجعات الموجودة»): عددُها يُكتب
     بجانب اسم التبويب، والتبويبُ يفتح على قائمةٍ حاضرة. الطلبُ نفسُه الذي كان يُرسل عند فتحه، مخبّأً دقيقة */
  const community = useCommunity(kind, id, !!d);
  const reviewsCount = community.data?.reviews.length ?? 0;

  /* 🆕 D-1611 — ضغطةٌ مطوّلةٌ على الرجوع ترجع إلى أوّل التبويب (`useHomeDoor`) */
  const home = useHomeDoor();
  const back = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace("/web");
  }, [router]);
  useEffect(() => {
    if (Platform.OS !== "android") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      back();
      return true;
    });
    return () => sub.remove();
  }, [back]);

  const fail = useCallback(
    (e: unknown) => {
      const key = e instanceof ApiError ? e.error.message_key : "apiInternal";
      const msg = (t as unknown as Record<string, unknown>)[key];
      setToast(typeof msg === "string" ? msg : t.apiInternal);
      void q.refetch();
    },
    [t, q],
  );
  /* 🆕 D-1567 — **قلبُ المراجعة من التبويب نفسِه** (أحمد ٢٩ أكتوبر: «امكانية وضع قلب للمراجعات من هنا»): يتبدّل فوراً في الكاش
     ويعود إن رُفض — المسارُ الذي يكتبه خيطُ المراجعة (`community/like`) فالعدُّ عدٌّ واحد. **والزائرُ إلى تسجيل الدخول** («٣أ») */
  const likeBusy = useRef(new Set<string>());
  const likeReview = useCallback(
    (r: TitleCommunityPayload["reviews"][number]) => {
      if (community.data?.signed_in === false) {
        router.push("/sign-in");
        return;
      }
      if (likeBusy.current.has(r.user_id)) return;
      likeBusy.current.add(r.user_id);
      const was = !!r.liked_by_me;
      const set = (on: boolean) =>
        qc.setQueryData<TitleCommunityPayload>(communityKey(kind, id), (prev) =>
          prev
            ? { ...prev, reviews: prev.reviews.map((x) => (x.user_id === r.user_id ? { ...x, liked_by_me: on, likes: Math.max(0, x.likes + (on === !!x.liked_by_me ? 0 : on ? 1 : -1)) } : x)) }
            : prev,
        );
      set(!was);
      write("/api/v1/community/like", { target: "review", user_id: r.user_id, tmdb_id: id, media_type: kind, on: !was } satisfies LikeBody)
        .catch((e: unknown) => {
          set(was);
          fail(e);
        })
        .finally(() => likeBusy.current.delete(r.user_id));
    },
    [community.data?.signed_in, router, qc, kind, id, fail],
  );
  /* ====== 🆕 T680 — شريطُ أقسام «معلومات» (أحمد ١ ديسمبر: «إذا نزلت تحت هذي تتحرّك وينوّر اللي وصلت عنده، وأقدر أختار
     وينزلني مباشرة») ======
     القسمُ يُكتب في الشريط حين يكون له محتوى فقط (لا رقاقةَ لقسمٍ فارغ). المواضعُ تُقاس بـ`onLayout` وتُحدَّث كلّما تغيّر
     ارتفاعُ قسمٍ وصل متأخّراً (المقطعُ والإضافات) — فالحسابُ يقرأ آخرَ قياسٍ دائماً لا قياساً قديماً. */
  const scrollRef = useRef<ScrollViewInstance>(null);
  const bodyY = useRef(0);
  const secY = useRef<Partial<Record<InfoSection, number>>>({});
  const stickyH = useRef(0);
  const viewH = useRef(0);
  const spyLock = useRef(0);
  const [section, setSection] = useState<InfoSection>("story");
  const sections = useMemo<InfoSection[]>(() => {
    if (!d) return [];
    const out: InfoSection[] = [];
    if (d.overview) out.push("story");
    if (trailerKey) out.push("videos");
    if (x?.cast.length) out.push("cast");
    if (x?.crew?.length) out.push("crew");
    if (x?.details?.length) out.push("details");
    if (x?.awards && (x.awards.top || x.awards.wins || x.awards.nominations)) out.push("awards");
    if (x && (x.collection || x.related.length)) out.push("related");
    return out;
  }, [d, x, trailerKey]);
  /* الشريطُ لقسمين فأكثر — قسمٌ واحدٌ لا يحتاج دليلاً. وما دامت الإضافاتُ في الطريق يُحجز مكانُه، وإلّا ظهر متأخّراً ودفع
     ما يقرؤه القارئ ٥٦ نقطة (مراجعةُ وكيل الآيفون) */
  const showBar = tab === "info" && !!d && (sections.length > 1 || extras.isPending);
  /* «القصة» مضيئةٌ بالبداية — عملٌ بلا نبذةٍ يضيء أوّلَ ما عنده لا لا شيء */
  const activeSec = sections.includes(section) ? section : (sections[0] ?? section);
  const at = useCallback((k: InfoSection) => (e: { nativeEvent: { layout: { y: number } } }) => {
    secY.current[k] = e.nativeEvent.layout.y;
  }, []);
  const spy = useCallback(
    (y: number, contentH: number) => {
      if (!showBar || Date.now() < spyLock.current) return;
      const line = y + stickyH.current + 12;
      let cur: InfoSection | null = sections[0] ?? null;
      for (const k of sections) {
        const top = secY.current[k];
        if (top != null && bodyY.current + top <= line) cur = k;
      }
      /* القسمُ الأخيرُ القصير لا يبلغ أعلى الشاشة أبداً — آخرُ الصفحة يضيئه */
      if (contentH > 0 && y + viewH.current >= contentH - 8) cur = sections[sections.length - 1] ?? cur;
      if (cur) setSection((p) => (p === cur ? p : cur));
    },
    [showBar, sections],
  );
  const jump = useCallback((k: InfoSection) => {
    const top = secY.current[k];
    setSection(k);
    if (top == null) return;
    /* قفلٌ قصيرٌ بالوقت: النزولُ البرمجيّ يمرّ بالأقسام فيضيئها واحداً واحداً، والأندرويدُ لا يُطلق نهايةَ زخمٍ له دائماً */
    spyLock.current = Date.now() + 500;
    scrollRef.current?.scrollTo({ y: Math.max(0, bodyY.current + top - stickyH.current - 8), animated: true });
  }, []);
  /* عملٌ آخر (دفعٌ داخل الشاشة نفسِها) أو تبويبٌ آخر ⇒ الشريطُ يبدأ من أوّله والمقطعُ المختارُ يُنسى */
  /* المواضعُ القديمةُ لا تُمحى: `onLayout` لا يُطلق لقسمٍ بقي في موضعه، والقديمُ لا يضرّ لأنّ الأقسامَ تُصفّى بما عند العمل */
  useEffect(() => {
    setSection("story");
    setPickedVideo(null);
  }, [kind, id]);

  /* D-959: تركُ تبويب «المعلومات» يهدم المشغّل — لا صوتَ خلف تبويبٍ آخر */
  useEffect(() => {
    if (tab !== "info") setTrailerOn(false);
  }, [tab]);
  useEffect(() => {
    if (!toast) return;
    const h = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(h);
  }, [toast]);

  /* تعديلٌ تفاؤليٌّ في كاش العنوان — `me` وحدَها */
  const patchMe = useCallback(
    (fn: (me: TitlePayload["me"]) => Partial<TitlePayload["me"]>) => {
      qc.setQueryData<TitlePayload>(qk.title(kind, id), (prev) => (prev ? ({ ...prev, me: { ...prev.me, ...fn(prev.me) } } as TitlePayload) : prev));
    },
    [qc, kind, id],
  );
  const settle = () => void q.refetch();

  const follow = useMutation({
    mutationFn: (following: boolean) =>
      following
        ? write<TrackResult>("/api/v1/track/follow", { tmdbId: id, mediaType: kind, title: d?.name ?? "", posterPath: d?.poster_path ?? null } satisfies FollowBody)
        : write<TrackResult>("/api/v1/track/unfollow", { tmdbId: id, mediaType: kind } satisfies UnfollowBody),
    onMutate: (following) => patchMe(() => ({ following, dropped: false })),
    /* D-1328 — الإضافةُ نجاحٌ أخضر، والإزالةُ خبرٌ محايد (التقدّمُ محفوظٌ، لا شيءَ ضاع) */
    onSuccess: (_r, following) => {
      setToast(following ? { text: t.quickAddDone, tone: "success" } : { text: t.toWatchRemoved, tone: "info" });
      settle();
    },
    onError: fail,
  });
  const drop = useMutation({
    mutationFn: (dropped: boolean) => write<TrackResult>("/api/v1/track/dropped", { tmdbId: id, mediaType: kind, dropped } satisfies SetDroppedBody),
    onMutate: (dropped) => patchMe(() => ({ dropped })),
    onSuccess: settle,
    onError: fail,
  });
  const movieWatched = useMutation({
    mutationFn: (watched: boolean) =>
      write<TrackResult>("/api/v1/track/movie", { movieTmdbId: id, runtime: d?.kind === "movie" ? d.runtime : null, watched } satisfies ToggleMovieBody),
    onMutate: (watched) => patchMe(() => ({ watched, following: true }) as Partial<TitlePayload["me"]>),
    onSuccess: (_r, watched) => {
      /* D-1034 — الانبثاقُ يقول «أُشّر كمُشاهَد» بنفسه، فلا إشعارَ تحته يكرّره */
      if (watched && d?.me.rating == null) setReviewOpen("prompt");
      else setToast({ text: t.watchedMarked, tone: "success" });
      settle();
    },
    onError: fail,
  });
  /**
   * 🔴 D-989 — **«منتهٍ ✓» يُضغط فيرجع «علّمه مشاهَداً» وتُمسح المشاهدة** (طلبُ أحمد بتسجيل،
   * ١٦ سبتمبر): كانت الضغطةُ على «منتهٍ» تفتح الصفحةَ الويبيّة. الآن الزرُّ مفتاحٌ بالاتّجاهين
   * كما للفيلم: `show-unwatched` يمسح حلقاتِ المسلسل كلَّها (`unmarkShow` الويب)، والعدّادُ
   * يصفّر فوراً تفاؤلاً. المتابعةُ لا تُمسّ — من أنهى ثمّ تراجع ما زال يتابع.
   */
  const showUnwatched = useMutation({
    mutationFn: () => write<TrackResult>("/api/v1/track/show-unwatched", { showTmdbId: id } satisfies ShowRefBody),
    onMutate: () => patchMe((me) => ("watched_count" in me ? { watched_count: 0, watched: [] } : {}) as Partial<TitlePayload["me"]>),
    onSuccess: settle,
    onError: fail,
  });
  const showWatched = useMutation({
    mutationFn: () => write<Partial<ShowWatchedResult>>("/api/v1/track/show-watched", { showTmdbId: id } satisfies ShowRefBody),
    /* D-986 — تفاؤلٌ هنا أيضاً: تعليمُ مسلسلٍ بمئات الحلقات يكتبها كلَّها على الخادم (ثوانٍ)،
       والزرُّ الذي يدور بلا أثرٍ يُقرأ تعليقاً (بلاغُ أحمد: «ضغطت مشاهدة يعلق»). العدّادُ يمتلئ
       فوراً، والحقيقةُ تصل مع `settle` — التي لم تعد تكذب بعد `no-store`. */
    /* التفاؤلُ يقول ما يفعله الخادم فقط: `markShowWatched` لا يتابع (المسلسلُ المنتهي في المكتبة
       بمشاهدته لا بمتابعته) — فلا `following: true` هنا (كانت تُدّعى ثمّ تُنقض) */
    onMutate: () => patchMe((me) => (d?.kind === "tv" && "watched_count" in me ? { watched_count: d.aired_total } : {}) as Partial<TitlePayload["me"]>),
    onSuccess: (r) => {
      /* D-1034 — من لم يقيّم يرى الانبثاقَ (وفيه «أُشّر كمُشاهَد»)؛ الإشعارُ لمن قيّم فلا انبثاقَ له */
      /* T649 — ما أضافه «شاهدته» بعينه (الناقصُ وحدَه)؛ ولا سؤالَ إن لم يُضف شيء. ومع السؤال لا إشعار: يُرسم تحت نافذة الورقة
         فلا يُرى (المراجعة الثانية) — والعدّادُ الممتلئُ والورقةُ نفسُها يقولان إنّه عُلّم */
      const added = Array.isArray(r?.added) ? r.added : [];
      if (d?.me.rating != null && !added.length) setToast({ text: t.watchedMarked, tone: "success" });
      settle();
      if (added.length) setAskWhen({ episodes: added });
    },
    onError: (e) => {
      /* التفاؤلُ رفع العدّادَ فصعد الانبثاق؛ فشلُ الكتابة يُنزله مع العدّاد — لا نسأل عن مشاهدةٍ لم تقع */
      setReviewOpen((v) => (v === "prompt" ? false : v));
      fail(e);
    },
  });
  /* التقييمُ السريع (رقاقةٌ) يحفظ النصَّ القائم؛ ورقةُ الرأي تحفظ الثلاثة معاً */
  const rate = useMutation({
    mutationFn: (v: { rating: number | null; review?: string | null; has_spoiler?: boolean }) =>
      v.rating === null
        ? write<TrackResult>("/api/v1/track/unrate", { tmdbId: id, mediaType: kind } satisfies UnrateBody)
        : write<TrackResult>("/api/v1/track/rate", {
            tmdbId: id,
            mediaType: kind,
            rating: v.rating,
            review: v.review === undefined ? (community.data?.my_review?.review ?? "") : (v.review ?? ""),
            hasSpoiler: v.has_spoiler ?? community.data?.my_review?.has_spoiler ?? false,
            title: d?.name ?? "",
            posterPath: d?.poster_path ?? null,
          } satisfies RateBody),
    onMutate: (v) => patchMe(() => ({ rating: v.rating })),
    onSuccess: () => {
      settle();
      void qc.invalidateQueries({ queryKey: communityKey(kind, id) });
      /* 🆕 D-1628 — والنبضُ معه: متوسّطُ الترويسة وعددُها (ومنه عدُّ الخاصّ في «من قيّم») يشملان تقييمي الآن */
      void qc.invalidateQueries({ queryKey: extrasKey(kind, id) });
    },
    onError: fail,
  });

  /**
   * 🆕 T681 — **نجمةُ صفّ «قيّمه» تحفظ بلا انبثاق** (أحمد ١ ديسمبر «١أ»)، **والكتابةُ بعد مهلة التراجع لا قبلها** (مراجعةُ آيفون ١):
   * أوّلُ تقييمٍ يختم الفيلمَ مُشاهَداً ويعلّم حلقاتِ المسلسل كلَّها (D-1467)، و`unrate` لا يُرجع ذلك — فنجمةٌ لُمست خطأً في تمرير
   * كانت تختم ٣٠٠ حلقة. الآن النجومُ تتبدّل فوراً (تفاؤلاً)، و«تراجع» يعيدها ولا يصل الخادمَ شيء، والطلبُ يُرسل حين تنقضي المهلة —
   * أو قبلها إن فُتح الانبثاقُ أو غادر الشاشةَ أو ذهب التطبيقُ للخلفيّة. نجمةٌ ثانيةٌ في المهلة تحلّ محلَّ الأولى (الأخيرةُ تغلب).
   * 🔑 الجسمُ لقطةٌ وقتَ الضغط (العملُ ونصُّ الرأي): الإرسالُ قد يجري والشاشةُ تعرض عملاً آخر أو بعد إزالتها — فلا يقرأ `id` الحاليّ.
   */
  const quickRef = useRef<{ n: number; prev: number | null; kind: "tv" | "movie"; id: number; body: RateBody; timer: ReturnType<typeof setTimeout> } | null>(null);
  const here = useRef({ kind, id });
  const failRef = useRef(fail);
  useEffect(() => {
    here.current = { kind, id };
    failRef.current = fail;
  });
  const flushQuick = useCallback(() => {
    const p = quickRef.current;
    if (!p) return;
    quickRef.current = null;
    clearTimeout(p.timer);
    setUndoRate(null);
    void write<TrackResult>("/api/v1/track/rate", p.body)
      .then(() => {
        void qc.invalidateQueries({ queryKey: qk.title(p.kind, p.id) });
        void qc.invalidateQueries({ queryKey: communityKey(p.kind, p.id) });
        void qc.invalidateQueries({ queryKey: extrasKey(p.kind, p.id) });
      })
      .catch((e: unknown) => {
        if (here.current.kind === p.kind && here.current.id === p.id) failRef.current(e);
        else void qc.invalidateQueries({ queryKey: qk.title(p.kind, p.id) });
      });
  }, [qc]);
  const quickRate = (n: number) => {
    if (unreleased) return setToast({ text: t.rateOpensOnRelease, tone: "info" });
    if (!d) return;
    const cur = quickRef.current;
    if (cur) clearTimeout(cur.timer);
    const prev = cur ? cur.prev : (d.me.rating ?? null);
    if (n === prev) {
      /* رجع إلى ما كان قبل المهلة = لا شيءَ يُكتب */
      quickRef.current = null;
      patchMe(() => ({ rating: prev }));
      setUndoRate(null);
      return;
    }
    if (!cur && n === d.me.rating) return;
    void qc.cancelQueries({ queryKey: qk.title(kind, id) }); // جلبٌ في الطريق لا يردّ النجومَ القديمة فوق التفاؤل
    patchMe(() => ({ rating: n }));
    const body: RateBody = {
      tmdbId: id,
      mediaType: kind,
      rating: n,
      review: community.data?.my_review?.review ?? "",
      hasSpoiler: community.data?.my_review?.has_spoiler ?? false,
      title: d.name ?? "",
      posterPath: d.poster_path ?? null,
    };
    quickRef.current = { n, prev, kind, id, body, timer: setTimeout(flushQuick, srOn ? 10_000 : 4_000) };
    setToast(null);
    setUndoRate({ n, prev });
    AccessibilityInfo.announceForAccessibility(t.quickRated(num(n, locale)));
  };
  const undoQuick = () => {
    const p = quickRef.current;
    setUndoRate(null);
    if (!p) return;
    clearTimeout(p.timer);
    quickRef.current = null;
    patchMe(() => ({ rating: p.prev }));
  };
  /* المغادرةُ تُرسل ما ينتظر: تبويبٌ آخر في المكدّس (blur) · إزالةُ الشاشة · التطبيقُ للخلفيّة · عملٌ آخر في الشاشة نفسِها */
  useFocusEffect(useCallback(() => () => flushQuick(), [flushQuick]));
  useEffect(() => () => flushQuick(), [flushQuick]);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (st) => {
      if (st !== "active") flushQuick();
    });
    return () => sub.remove();
  }, [flushQuick]);
  useEffect(() => flushQuick, [kind, id, flushQuick]);

  const webPath = `/${kind === "tv" ? "show" : "movie"}/${id}`;
  /* 🆕 T647 — ما يخرج من التطبيق الرابطُ القصير `/s/t4607` (`core/shareLink`): بطاقتُه تمرّ من جدار البوتات إلى واتساب الآيفون.
     والتنقّلُ داخل التطبيق يبقى على `webPath` — القصيرُ للمشاركة وحدَها */
  const sharePath = shortPath(webPath, { lang: locale });
  /* ضغطتان سريعتان لا تفتحان ورقتين: اللوحُ يبقى حتى تُغلق ورقةُ النظام */
  const sharing = useRef(false);
  const share = useCallback(async () => {
    if (sharing.current) return;
    sharing.current = true;
    const url = `${CONFIG.apiBase}${sharePath}`;
    try {
      /* آيفون يضمّ `url` إلى الرسالة فلا يتكرّر الرابط، وأندرويد يتجاهل `url` فيحمله النصّ */
      await Share.share(Platform.OS === "ios" ? { message: d?.name ?? "", url } : { message: `${d?.name ?? ""} — ${url}` });
    } catch {
      setToast({ text: t.shareLinkFailed, tone: "error" });
    }
    sharing.current = false;
  }, [d?.name, sharePath, t]);
  /* «المزيد في الويب» — الصفحةُ نفسُها؛ الرجوعُ منها يعود إلى الشاشة الأصليّة التي سبقتنا (D-949) */
  const openWeb = useCallback(
    /* 🔴 M3-fix — تُنزَل الشاشاتُ كلُّها (`dismissAll`) لا هذه وحدَها: من جذرٍ نحن فوق مجموعة التبويبات، و`back()` كان يكشف
       الجذرَ والصفحةُ فُتحت تحته في الـWebView لا تُرى (العلّةُ نفسُها التي ظهرت في صورة الشخص بالغرفة) */
    (suffix = "", absolute?: string) =>
      void shell
        .open(absolute ?? `${webPath}${suffix}`, from === "web" ? undefined : { returnTo: from, resume: stackAboveRoots(nav.getRootState()) })
        /* 🆕 K3b — ظهرت طبقةً ⇒ صفحةُ العمل تبقى تحتها (والمواسمُ المفتوحة) */
        .then((layered) => (layered ? undefined : router.canDismiss() ? router.dismissAll() : router.replace("/web"))),
    [webPath, router, from, nav],
  );
  const openTitle = useCallback((k: "tv" | "movie", tid: number) => router.push({ pathname: "/title/[kind]/[id]", params: { kind: k, id: String(tid), from } }), [router, from]);

  const tvDone = d?.kind === "tv" ? d.aired_total > 0 && d.me.watched_count >= d.aired_total : false;
  /**
   * 🆕 D-1034 — **«شاهدته» يسأل عن التقييم، وصفُّ النجوم تحت الأفعال حُذف** (طلبُ أحمد بلقطة: «مكان التقييم
   * بحذفه، أبغى إذا ضغطت على واتشيد يطلع لي تقييم» ثمّ «إذا ضغط آخر حلقة يطلع له التقييم») — وهو سلوكُ
   * الويب منذ D-158. القواعدُ قواعدُه: **الفعلُ يقع أوّلاً** وإغلاقُ الانبثاق لا يتراجع عنه · **من قيّم
   * لا يُسأل** · إلغاءُ المشاهدة لا يفتح شيئاً.
   * 🔑 **للمسلسل يُراقَب الانتقالُ «غير منتهٍ ⇒ منتهٍ» لا الزرّ**: فيغطّي «شاهدته» و«الموسم كامل» و«حتّى
   * هنا» **وآخرَ حلقةٍ تُعلَّم باليد** بمسارٍ واحد. والمرجعُ يُهيَّأ عند وصول البيانات: مسلسلٌ فُتح منتهياً
   * لا يسأل. ⚖️ «شاهدته» قلّاب فلا يصلح باباً للتعديل — بابُه الدائم نجمةُ سطر الاسم وبطاقةُ تبويب المجتمع.
   */
  const wasDone = useRef<boolean | null>(null);
  useEffect(() => {
    /* D-1141 — ردُّ الزائر «غيرُ منتهٍ» دائماً: لو هيّأ المرجعَ لكانت الترقيةُ انتقالاً إلى «منتهٍ» فتسأل عن تقييمٍ لم يُطلب */
    if (d?.kind !== "tv" || guest) return;
    const prev = wasDone.current;
    wasDone.current = tvDone;
    if (prev === false && tvDone && d.me.rating == null) setReviewOpen("prompt");
  }, [d, tvDone, guest]);
  const done = d?.kind === "movie" ? d.me.watched : tvDone;
  /* D-1014 — ورقةُ القوائم وورقةُ البطاقة الحمراء يفتحهما صفُّ الأفعال */
  const [listOpen, setListOpen] = useState(false);
  /* 🆕 D-1626 — مكانُ ⋯ حين فُتحت (القائمةُ تنسدل منه) */
  const [menuOpen, setMenuOpen] = useState<Anchor | null>(null);
  const dotsRef = useRef<ViewInstance>(null);
  const [art, setArt] = useState(false);
  const [sendOpen, setSendOpen] = useState(false);
  const [redCard, setRedCard] = useState(false);
  const favorite = useMutation({
    mutationFn: () => write<{ favorite: boolean }>("/api/v1/track/favorite", { tmdbId: id, mediaType: kind, title: d?.name ?? "", posterPath: d?.poster_path ?? null } satisfies FavoriteBody),
    onMutate: () => qc.setQueryData<TitleExtrasPayload>(extrasKey(kind, id), (prev) => (prev ? { ...prev, favorite: !prev.favorite } : prev)),
    onSuccess: (r) => qc.setQueryData<TitleExtrasPayload>(extrasKey(kind, id), (prev) => (prev ? { ...prev, favorite: r.favorite } : prev)),
    onError: (e) => {
      qc.setQueryData<TitleExtrasPayload>(extrasKey(kind, id), (prev) => (prev ? { ...prev, favorite: !prev.favorite } : prev));
      fail(e);
    },
  });
  const year = (d?.kind === "tv" ? d.first_air_date : d?.release_date)?.slice(0, 4) ?? "";
  const heroH = Math.round(width * 9 / 16);
  /* 🔴 D-1040 — **أسفلُ الملصق = أسفلُ الخلفيّة** (طلبُ أحمد بخطٍّ أحمر على لقطة 1.11.0: «اجعل أسفل البوستر = أسفل
     الهيدر، ولا تنسَ ترفع البقيّة معها، اسمُ الفلم = أعلى البوستر»): الصفُّ كلُّه يصعد بارتفاع الملصق (١٦٨)، فيجلس
     الملصقُ والاسمُ والتفاصيلُ والرقاقاتُ **داخل** الصورة، وصفُّ الأفعال يبدأ تحتها مباشرة.
     ⚖️ **سقفٌ واحد**: على شاشةٍ ضيّقة (٣٦٠dp ⇒ خلفيّةٌ ٢٠٢) كان الملصقُ سيصعد تحت زرّ الرجوع (ينتهي عند ٤٤)؛
     فالرفعُ `min(168, heroH − 52)` — يتطابق الأسفلان على هاتفه (٤١٢dp) وعلى كلِّ شاشةٍ تتّسع، وينزل الملصقُ
     قليلاً عن الحافّة حيث لا تتّسع بدل أن يصطدم بالزرّ. */
  /* 🆕 D-1479 — الملصقُ ١٢٨ عرضاً كالويب (`w-32`، D-501) ⇒ ١٩٢ ارتفاعاً؛ السقفُ نفسُه يحميه من زرّ الرجوع */
  const POSTER_W = 128;
  const POSTER_H = 192;
  const lift = Math.min(POSTER_H, heroH - 52);
  /* 🆕 D-1506 — **الخلفيّةُ تنزل إلى أسفل الملصق** (أحمد بلقطة Lost ٢١ أكتوبر: «الخلفية من تحت مطها خليها تغطي كامل البوستر»):
     كانت تنتهي فوق أسفل الملصق فتقع الأنواعُ و«وين أشاهده» نصفُها على الصورة ونصفُها على الصفحة. تطول البطلُ بما بقي
     من الملصق تحتها (+١٢)، ويصعد صفُّ الملصق بالقدر نفسِه فلا يتحرّك شيءٌ عن مكانه */
  const below = Math.max(0, POSTER_H - lift) + 12;
  /* D-1227 — البطلُ والملصقُ من البذرة حتى يصل العمل، ثمّ منه — العنصران نفسُهما فلا يُعاد تحميلُهما */
  /* 🆕 D-1498 — غلافي المختار (`me.art`) يسبق صورةَ TMDB في البطل كما في صفحة الويب (`getMyArtFor`)؛
     و`d.poster_path` نفسُه يبقى الأصليَّ لأنّ المتابعةَ والمفضّلةَ والمشاركةَ تكتبه */
  const heroBd = d ? (d.me.art?.backdrop ?? d.backdrop_path) : (seed?.backdrop_path ?? null);
  const heroPoster = d ? (d.me.art?.poster ?? d.poster_path) : (seed?.poster_path ?? null);
  const watchedSet = useMemo(() => new Set(d?.kind === "tv" ? d.me.watched : []), [d]);

  return (
    <View style={{ flex: 1, backgroundColor: tokens.bg, paddingTop: insets.top }}>
      {/* الترويسة — `DetailTopBar`: رجوعٌ · الاسمُ · مشاركة */}
      {/* D-1022 — الشريطُ العلويّ: شعارُ Loopz، الاسمُ وسطاً، **والطرفُ الآخر فارغٌ عمداً**
          (قرارُ أحمد: يُترك حتى تُنقل الرئيسيّةُ والإعداداتُ فيُوضع فيه بابُ الإعدادات). السهمُ
          و⋯ على الخلفيّة (D-1020). */}
      {/* 🆕 D-1624 — **الرجوعُ صعد إلى الشريط** (أحمد ٢ نوفمبر بلقطة Fargo: «كل مكان فيه سهم الرجوع يكون فوق في المنطقة السوداء»):
          كان على صورة الخلفيّة وحدَه بين الصفحات. الآن الشريطُ الواحد (`TopBar`): الرجوعُ في البداية، الاسمُ وسطاً، و🆕 D-1569 الشعارُ
          في الطرف كترويسات التبويبات. ⋯ بقي على الصورة («٢أ») */}
      <TopBar title={d?.name ?? seed?.name ?? ""} onBack={back} onBackLong={home} backLabel={t.closeLabel} end={<HomeLogo size={28} />} />

      {/* 🔴 D-1227 — **شجرةٌ واحدةٌ للبذرة وللعمل** (تسجيلُ أحمد: «رمشة إذا دخلت صفحة الفلم»): كانت البذرةُ (D-1221) شجرةً مستقلّةً
          تُستبدل كلُّها حين يصل العمل، فتُركَّب صورتا الخلفيّة والملصق من جديد ويبقى مكانُهما فارغاً إطاراً أو اثنين ثمّ يعودان.
          الآن صفحةٌ واحدة: البطلُ والملصقُ عنصران ثابتان مصدرُهما البذرةُ ثمّ العمل، وما يحتاج العملَ يُرسم هيكلاً في مكانه
          حتى يصل — فلا شيءَ يُعاد تركيبه. */}
      {/* 🆕 D-1627 — وبلا بذرةٍ أيضاً (رابطٌ من خارج التطبيق) الشجرةُ نفسُها بخاناتها الفارغة — كانت ثلاثةَ مستطيلاتٍ رماديّة */}
      {(
        /* 🆕 D-1133 — **شريطُ التبويبات يلتصق تحت الترويسة** (أحمد بتسجيلين، ويبٌ وتطبيق: «وأنا نازل تحت تبقى
           الحلقات وعن وكومنتي فوق، لا يكون فيه فراغ أسود فوقها»): الابنُ الرابع (البطل · الملصق · الأفعال ·
           **التبويبات** · المحتوى) لاصق. الترويسةُ خارج `ScrollView` فيلتصق تحتها بلا فجوة — لا `top` يُحسب. */
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
          showsVerticalScrollIndicator={false}
          stickyHeaderIndices={[3]}
          onLayout={(e) => (viewH.current = e.nativeEvent.layout.height)}
          /* لا `scrollEventThrottle`: مع `stickyHeaderIndices` يفرض RN قيمةَ ١ (حدثٌ لكلّ إطار) — والحسابُ رخيص، و`setSection`
             لا يرسم إلا حين يتغيّر القسم */
          onScroll={showBar ? (e) => spy(e.nativeEvent.contentOffset.y, e.nativeEvent.contentSize.height) : undefined}
        >
          {/* البطل — الخلفيّةُ ١٦:٩ والملصقُ يعلوها من الطرف كما في الصفحة (`-mt-16`) */}
          {/* 🆕 D-1506 — **البطلُ داكنٌ في كلِّ ثيم والكتابةُ فوقه بيضاء** (أحمد «١ أ»): في الثيم الفاتح كانت الصورةُ معتّمةً
              إلى لون الصفحة والحجابُ أسود — فيقع النصُّ الداكنُ على رماديٍّ غامق ولا يُقرأ. الصورةُ في أغلب الأعمال داكنة،
              فرأسٌ داكنٌ ثابتٌ يُقرأ على كلِّ صورةٍ وكلِّ ثيم؛ والصفحةُ تحته تبقى بثيمها */}
          <View style={{ height: heroH + below, backgroundColor: "#0b0b0b" }}>
            {/* D-1226 — بلا تلاشٍ إن رسمتها البذرةُ قبلُ: الصورةُ نفسُها حاضرةٌ في الذاكرة، والتلاشي كان يضيف ٢٠٠ms */}
            {/* 🆕 D-1479 — **الغلافُ معتَّمٌ كالويب** (`opacity-45` فوق لون الخلفية — لقطةُ أحمد من نسخة الجوال ١٩ أكتوبر): الاسمُ
                والتفاصيلُ تُقرأ على أيِّ صورة، والثيمُ الفاتح يعتّم إلى لونه هو */}
            {heroBd ? <Image source={{ uri: backdropUrl(heroBd, "w780") ?? undefined }} style={[StyleSheet.absoluteFill, { opacity: 0.7 }]} contentFit="cover" cachePolicy="memory-disk" transition={seed?.backdrop_path === heroBd ? 0 : 200} /> : null}
            {/* D-1479 — ظلٌّ أعلى الصورة بدل دائرتَي الزرّين (الويب: `from-black/50` في أعلى الترويسة) */}
            <Image source={VEIL} style={{ position: "absolute", left: 0, right: 0, top: 0, height: 96, opacity: 0.55, transform: [{ rotate: "180deg" }] }} contentFit="fill" />
            {/* D-1040 → 🆕 D-1594 — **الحجابُ خلف الكتابة وحدَها**: الاسمُ نزل إلى فوق الأنواع، فالظلُّ يبدأ من أعلى كتلة الكتابة
                لا من أعلى الملصق — والغلافُ فوقها يُرى (٧٠٪ بدل ٤٥٪، أحمد «٢ أ»). الكتابةُ تبقى على أغمق جزءٍ من التدرّج */}
            <Image source={VEIL} style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: Math.min(heroH + below, below + TEXT_VEIL) }} contentFit="fill" />
            {/* D-1020/D-1022 — ⋯ في زاوية الخلفيّة. 🆕 D-1479 — **بلا دائرة** كالويب: الظلُّ أعلاه يكفيه. (الرجوعُ في الشريط — D-1624) */}
            {/* 🆕 D-1625 — ⋯ في مكانه من أوّل إطار (معطَّلٌ حتى يصل العمل) — لا زرَّ يظهر فجأة */}
            {/* 🆕 T492 — **مربّعُ ⋯ توأمُ مربّع «وين تشاهد»** (شكوى «النقاط مهي واضحة»، أحمد ٢٠ نوفمبر: «خل حجم المربع نفس حجم
                المربع… وخله مساوي له فالموضع قيس بخط»): ٤٠ بزجاجه وحدِّه وزاويته (`WatchWhere`)، وعلى `PAGE_PAD` نفسِه فيقع الطرفان
                على خطٍّ واحد. مركزُه حيث كان مركزُ الزرّ القديم (١٠ + ٣٤/٢ = ٢٧). النقاطُ مرسومةٌ لا صورة: قطرُ ٤ (≈١٠ بكسل على
                جوال خالد) بخطوة ٨ — عرضُها ٢٠ وسطَ الأربعين فتبدأ على ١٠ من الحافّة، وهو `PULSE_INSET` فتبقى النجمةُ على خطّها */}
            <Pressable ref={dotsRef} disabled={guest || !d} onPress={() => measureAnchor(dotsRef.current, setMenuOpen)} hitSlop={10} accessibilityLabel={t.moreMenuTitle} style={({ pressed }) => ({ position: "absolute", top: 27 - DOTS_BOX / 2, end: PAGE_PAD, width: DOTS_BOX, height: DOTS_BOX, borderRadius: radius.control, backgroundColor: "rgba(0,0,0,0.45)", borderWidth: 1, borderColor: "rgba(255,255,255,0.28)", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: DOT_GAP, opacity: !d ? 0.5 : pressed ? 0.7 : 1 })}>
              {[0, 1, 2].map((i) => (
                <View key={i} style={{ width: DOT, height: DOT, borderRadius: DOT / 2, backgroundColor: "#fff" }} />
              ))}
            </Pressable>
          </View>
          {/* 🔴 D-1014 — **الملصقُ يعلو إلى حافّة الخلفيّة** (طلبُ أحمد بخطٍّ أحمر على لقطة الويب):
              كان يهبط ٥٦ تحتها فتطول الترويسةُ بلا سبب؛ الآن يرتفع بقدر ارتفاعه تقريباً
              (`-96`) فينتهي طرفُه العلويّ عند الخطّ، ويصعد ما تحته معه. */}
          {/* 🔴 D-1020 — **الترويسةُ بترتيب الويب** (طلبُ أحمد بثلاث لقطات): الملصقُ والاسمُ يبدآن من
              السطر نفسِه (لا الاسمُ في أسفل الملصق)، تحت الاسم سطرُ التفاصيل ثمّ IMDb، وفي أسفل
              الملصق يمينَ العمود رقاقاتُ التصنيف والنوع، **وشعارُ المنصّة أيقونةً** في أقصى اليمين
              بدل زرّ «أين تشاهد». الملصقُ يعلو إلى حافّة الخلفيّة (D-1014). */}
          {/* 🔴 D-1031 — **الملصقُ والاسمُ يعلوان ٣٦ أخرى معاً** (طلبُ أحمد بخطٍّ أحمر على لقطة 1.10.0، ثمّ
              حكمُه على المسوّدة: «ارفعها نفس سطر البوستر» — كنتُ رفعتُ الملصقَ وحدَه فسبق الاسمَ): السطرُ
              الواحد عقدُ D-1020 ويبقى. **والحجابُ يطول معهما** (٩٦ ⇒ ١٤٤): الاسمُ صار أعلى من الحجاب القديم،
              وبدونه يُقرأ على الصورة العارية فيضيع على خلفيّةٍ فاتحة. */}
          <View style={{ flexDirection: "row", gap: 12, paddingHorizontal: PAGE_PAD, marginTop: -(lift + below), alignItems: "flex-start" }}>
            {/* D-1479 — ١٢٨ وظلٌّ تحته كالويب (`shadow-[0_18px_44px_rgba(0,0,0,0.55)]`) — الظلُّ على غلافٍ لا يقصّ، والقصُّ داخله */}
            <View style={{ width: POSTER_W, borderRadius: radius.poster, shadowColor: "#000", shadowOpacity: 0.55, shadowRadius: 22, shadowOffset: { width: 0, height: 18 }, elevation: 12 }}>
              <View style={{ width: POSTER_W, aspectRatio: 2 / 3, borderRadius: radius.poster, overflow: "hidden", backgroundColor: tokens.surface, borderWidth: 1, borderColor: tokens.border }}>
                {heroPoster ? <Image source={{ uri: posterUrl(heroPoster, "w342") ?? undefined }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" /> : null}
              </View>
            </View>
            {/* 🆕 D-1625 — **شجرةٌ واحدةٌ بخاناتٍ ثابتة** (أحمد ٢ نوفمبر بتسجيل A Knight of the Seven Kingdoms: «اسم الفلم اول ما افتحه
                يظهر في النص بعدين يتغير مكانه… ابغا كل شي له مكان ثابت سواءا المعلومة موجودة او لا» — «١أ · ٢ب»). كانت الكتلةُ تُرسم ثلاثَ
                مرّات: البذرةُ (الاسمُ وحدَه بعرضٍ كامل فوق ارتفاعٍ مقدَّر) ثمّ العملُ (شجرةٌ ثانية) ثمّ الإضافات (النجمةُ تأخذ من عرض الاسم
                فينكسر سطرُه، وسطرُ IMDb يدفعه للأعلى). الآن الخاناتُ كلُّها من أوّل إطار بمقاساتٍ ثابتة: خانةُ النجمة بعرضها، سطرُ التفاصيل
                سطرٌ واحد («…» إن طال)، سطرُ IMDb بارتفاعه ولو غاب، وصفُّ الأنواع سطرٌ واحد بجانب مربّع المشاهدة. ما لم يصل هيكلٌ رماديّ في
                مكانه، وما لا معلومةَ له يبقى فارغاً بمقاسه — يتغيّر ما داخل الخانة لا مكانُها */}
            <View style={{ flex: 1, minWidth: 0, gap: 10, alignSelf: "stretch", justifyContent: "flex-end" }}>
              <View style={{ gap: 4 }}>
                {/* D-1030 — نبضُ المجتمع في طرف سطر الاسم كما في الويب؛ الاسمُ يأخذ ما بقي ويلتفّ تحته — وخانتُه بعرضها دائماً */}
                <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
                  <Text size={22} weight="700" color="#fff" numberOfLines={2} style={[{ flex: 1, lineHeight: 28 }, styles.onArt]}>{d?.name ?? seed?.name ?? ""}</Text>
                  {/* 🆕 D-1628 — **طرفُ النجمة على خطِّ ⋯ فوقها** (أحمد ٢ نوفمبر بلقطة: «خلها موازيه للثلاث نقاط» — «١أ»): كانت تلتصق
                      بجهة الاسم فيتغيّر طرفُها بطول رقمها. الآن تلتصق بالحافّة الخارجيّة وتبتعد عنها `PULSE_INSET` — حيث يبدأ رسمُ النقاط
                      (T492: مربّعٌ ٤٠ على `PAGE_PAD`، والنقاطُ تبدأ على ١٠ من حافّته — `PULSE_INSET` محسوبٌ منها) — فيبقى الخطُّ واحداً مهما طال العدد */}
                  <View style={{ width: PULSE_W, height: 28, justifyContent: "center", alignItems: "flex-end", paddingEnd: PULSE_INSET }}>
                    {d ? <Pulse x={x} mine={d.me.rating} onPress={openPulse} /> : null}
                  </View>
                </View>
                <View style={{ height: 17, justifyContent: "center" }}>
                  {d ? (
                    <Text size={12} color="rgba(255,255,255,0.8)" numberOfLines={1} style={styles.onArt}>
                      {/* ⚖️ D-1504 — النوعُ · السنة · المواسم · الدولة؛ الأنواعُ نزلت إلى إطاراتها تحت (أحمد بلقطةٍ ٢١ أكتوبر: «الازرق شيله خلاص موجوده تحت») */}
                      {[d.anime ? t.animeBadge : d.kind === "tv" ? t.typeSeries : t.typeMovie, year, d.kind === "tv" && d.seasons.length ? t.seasonsCount(d.seasons.filter((s) => s.season_number > 0).length) : null, d.kind === "movie" && d.runtime ? `${num(d.runtime, locale)} ${locale === "en" ? "min" : "د"}` : null, ...(d.origins ?? []).slice(0, 1)].filter(Boolean).join("  ·  ")}
                    </Text>
                  ) : null}
                </View>
                <View style={{ height: RATINGS_H, justifyContent: "center" }}>
                  {x ? <RatingsLine x={x} compact onArt /> : null}
                </View>
              </View>
              <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8, height: GENRE_ROW_H }}>
                {/* ⚖️ D-1504 — الأنواعُ رجعت هنا وحدَها (العمرُ يبقى بجانب IMDb في `RatingsLine`)، كلُّ نوعٍ في إطارٍ بحدود صفّ
                    الأفعال وخلفيّة `surface2` (اختيارُ أحمد «أ»). الأسماءُ كما تأتي من TMDB («Action & Adventure» نوعٌ واحدٌ للمسلسلات) */}
                {d ? (
                  <GenreFrames genres={d.anime ? d.genres.filter((g) => g.id !== 16) : d.genres} />
                ) : (
                  <View style={{ flex: 1 }} />
                )}
                <View style={{ width: 40, height: 40, alignItems: "center", justifyContent: "center" }}>
                  {x ? <WatchWhere x={x} icon /> : null}
                </View>
              </View>
            </View>
          </View>

          {/* D-1014 — صفُّ الأفعال الأربعة في إطارٍ واحد (تصميمُ أحمد) بدل أربعة أزرارٍ في صفَّين */}
          {d ? (
          <View style={{ paddingHorizontal: PAGE_PAD, marginTop: 16, paddingBottom: 16, gap: 10 }}>
            {/* D-1141 — حالتي لم تصل: الصفُّ يُرسم خافتاً ولا يُضغط (لا فعلَ على حالٍ لا نعرفها) */}
            <View pointerEvents={pending ? "none" : "auto"} style={{ opacity: pending ? 0.4 : 1 }}>
            <ActionRow
              /* ⚖️ D-1251 — «للمشاهدة» = أريد مشاهدتَه ولم أُنهِه (أحمد: «يبقى في المكتبة بس ما يبقى في تو واتش»).
                 كانت تضيء بـ`following` وحدَه فتبقى مضيئةً بجانب «شاهدته». العملُ باقٍ في المكتبة (المتابعةُ لا تُمسّ)،
                 فموسمٌ جديدٌ يعيد الإضاءةَ من نفسه: `done` يسقط حين يزيد المبثوثُ عن المُشاهَد. */
              inWatch={d.me.following && !done}
              inList={(x?.containing.length ?? 0) > 0}
              favorite={!!x?.favorite}
              watched={done}
              busy={
                follow.isPending ? "watch"
                : movieWatched.isPending || showWatched.isPending || showUnwatched.isPending ? "watched"
                : null
              }
              onPress={(k) => {
                /* D-1251 — المكتملُ: الخانةُ مطفأةٌ وضغطتُها لا تحذف من المكتبة (كانت تفعل) — تقول لماذا وتقف.
                   من أراد إخراجَه يلغي «شاهدته» أوّلاً. */
                if (k === "watch") {
                  if (done) setToast({ text: t.toWatchDone, tone: "info" }); // D-1328 — خبرٌ لا نجاح
                  else follow.mutate(!d.me.following);
                }
                else if (k === "list") setListOpen(true);
                else if (k === "favorite") favorite.mutate();
                else if (d.kind === "movie") {
                  if (unreleased && !d.me.watched) setToast({ text: t.releaseLockedToast, tone: "info" });
                  else movieWatched.mutate(!d.me.watched);
                }
                else if (done) showUnwatched.mutate();
                else showWatched.mutate();
              }}
              onHoldWatch={d.kind === "tv" ? () => setRedCard(true) : undefined}
              lockedLabel={
                d.kind === "movie" && unreleased && !d.me.watched
                  ? d.release_date ? formatDateShort(d.release_date, t) : t.trailerReleaseSoon
                  : undefined
              }
            />
            </View>
            {/* 🆕 D-1144 — الرمزُ لم يصل: قلها وأعطِ زرّاً، لا صفّاً خافتاً صامتاً */}
            {up.failed || upX.failed ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 10 }}>
                <Text size={13} muted style={{ flex: 1 }} numberOfLines={2}>{t.myStateUnavailable}</Text>
                <Button size="sm" variant="ghost" label={t.errorRetry} onPress={() => { up.retry(); upX.retry(); }} />
              </View>
            ) : null}
            {/* D-1021 — شريطُ التقدّم مرّةً واحدة في رأس تبويب الحلقات (طلبُ أحمد: «شيل واتشد ذي لأنّها موجودة تحت») */}

            {/* ⚖️ D-1034 — صفُّ «قيّم هذا العمل» (D-1006) **حُذف من هنا**: التقييمُ يصعد انبثاقاً بعد «شاهدته»
                وآخر حلقة، وبابُه الدائم نجمةُ سطر الاسم. الويبُ لم يحمل هذا الصفَّ أصلاً. */}
          </View>
          ) : (
          /* D-1227 — صفُّ الأفعال حتى يصل العمل في مكانه. 🆕 D-1625 — **الصفُّ نفسُه خافتاً** لا مستطيلٌ بارتفاعٍ مقدَّر (٦٤ والصفُّ
             الحقيقيّ أقصر فيقفز ما تحته): المكوّنُ ذاتُه بمقاسه ذاته، ولا يُلمس حتى تصل الحالة */
          <View style={{ paddingHorizontal: PAGE_PAD, marginTop: 16, paddingBottom: 16, gap: 10 }}>
            <View pointerEvents="none" style={{ opacity: 0.4 }}>
              <ActionRow inWatch={false} inList={false} favorite={false} watched={false} busy={null} onPress={() => undefined} />
            </View>
          </View>
          )}

          {/* التبويبات — segmented: الحلقات (مسلسل) · المعلومات · المزيد في الويب */}
          {/* D-1133 — لاصقٌ فخلفيّتُه لونُ الصفحة (وإلّا مرّت الحلقاتُ تحته ظاهرة)؛ ومسافةُ الـ١٦ فوقه انتقلت
              إلى ذيل صفِّ الأفعال — لو بقيت فيه لالتصق ومعه شريطٌ أسودُ فارغ، وهو ما طُلب ألّا يكون */}
          {/* 🔴 D-1138 — **غلافٌ بلا نمط حول الشريط** (أحمد بلقطة: «وش بها جايه فوق بعض!!!» — الثلاثةُ عموديّة):
              `ScrollViewStickyHeader` في RN **ينقل نمطَ الابن اللاصق إلى غلافه ويستنسخ الابنَ بـ`{ flex: 1 }` وحدَه**
              (`cloneElement(child, { style: styles.fill })`) — فضاع `flexDirection: "row"` واصطفّت الخاناتُ عموداً.
              الابنُ اللاصقُ الآن غلافٌ خلفيّتُه لونُ الصفحة، والصفُّ داخله بنمطه كاملاً. */}
          {/* 🆕 D-1625 — الشريطُ من أوّل إطار: نوعُ العمل معروفٌ من الرابط (`kind`) فلا ينتظر العمل — كان مستطيلاً فارغاً بارتفاعٍ مقدَّر */}
          {/* 🆕 T680 — شريطُ الأقسام **داخل الابن اللاصق نفسِه** تحت التبويبات لا ابنٌ لاصقٌ ثانٍ: الثاني في RN يدفع الأوّلَ خارج
              الشاشة فتضيع التبويبات؛ هكذا يلتصقان معاً وتبقى «الحلقات» و«المراجعات» في متناول الإصبع */}
          <View style={{ backgroundColor: tokens.bg }} onLayout={(e) => (stickyH.current = e.nativeEvent.layout.height)}>
          <View style={{ flexDirection: "row", borderBottomWidth: 1, borderBottomColor: tokens.divider, paddingHorizontal: PAGE_PAD, backgroundColor: tokens.bg }}>
            {(kind === "tv" ? (["episodes", "info", "community"] as const) : (["info", "community"] as const)).map((k) => {
              const on = tab === k;
              return (
                <Pressable key={k} onPress={() => setTab(k)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={{ flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 12, borderBottomWidth: 2, borderBottomColor: on ? tokens.accent : "transparent" }}>
                  {/* D-1133 — أيقوناتُ الويب نفسُها (`DetailTabs`: list · info · people، ١٦، ذهبيّةٌ للنشط) */}
                  <Icon name={k === "episodes" ? "list" : k === "info" ? "info" : "people"} size={16} color={on ? tokens.accent : tokens.muted} />
                  <Text size={14} weight={on ? "700" : "600"} color={on ? tokens.fg : tokens.muted} numberOfLines={1}>{k === "episodes" ? t.tabEpisodes : k === "info" ? t.tabInfo : t.tabTitleReviews}</Text>
                  {/* 🆕 D-1566 — عددُ المراجعات المكتوبة كما يعرضها التبويب (الأعضاءُ والشخصيّات) — خفيفٌ، ويغيب عند الصفر */}
                  {k === "community" && reviewsCount > 0 ? (
                    <Text size={13} weight="600" color={tokens.muted} style={{ fontVariant: ["tabular-nums"] }}>{num(reviewsCount, locale)}</Text>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
          {showBar ? (
            <View style={{ borderBottomWidth: 1, borderBottomColor: tokens.divider }}>
              <SectionBar sections={sections} active={activeSec} onPick={jump} />
            </View>
          ) : null}
          </View>

          {d ? (
          <View style={{ paddingHorizontal: PAGE_PAD, paddingTop: 16, gap: 16 }} onLayout={(e) => (bodyY.current = e.nativeEvent.layout.y)}>
            {tab === "community" ? (
              <CommunityTab key={`${kind}:${id}`} data={community.data} myRating={d.me.rating} onEditReview={editReview} onQuickRate={guest ? undefined : quickRate} locked={unreleased} onOpenPerson={(u) => openProfile(router, u, from)} onOpenTalk={(p) => { const who = profileHandleOf(p); if (who) return openProfile(router, who, from); return openThreadPath(router, p, from) || openWeb("", p); }} onOpenReview={(user) => openThreadPath(router, `/review/${kind}/${id}/${user}`, from)} onLikeReview={likeReview} />
            ) : tab === "episodes" && d.kind === "tv" ? (
              <SeasonAccordion show={d} watched={watchedSet} onError={fail} onSettled={settle} onWholeMarked={setAskWhen} pending={guest} />
            ) : (
              <>
                {/* 🆕 D-1501 — النبذةُ تبدأ من جهة لغتها (`autoDir`): عربيّةٌ يمينٌ في أيِّ واجهة — TMDB يعيدها أحياناً بلغةٍ غير لغة التطبيق */}
                {/* 🆕 T680 — القسمُ «القصة» مقيسٌ للشريط؛ وعنوانُه يغيب حين يظهر الشريط (أحمد: «ما يحتاج تكتب القصة تحت لأنها مكتوبة فوق») */}
                {d.overview || (d.kind === "tv" && d.aired_total > 0) ? (
                <View onLayout={at("story")} style={{ gap: 16 }}>
                {d.overview ? (
                  <View style={{ gap: 6 }}>
                    {showBar ? null : (
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                        <Icon name="list" size={14} color={tokens.accent} />
                        <Text size={15} weight="700">{t.storyTitle}</Text>
                      </View>
                    )}
                    <Pressable onPress={() => setMore((v) => !v)}>
                      <Text size={14} muted autoDir numberOfLines={more ? undefined : 4} style={{ lineHeight: 22 }}>{d.overview}</Text>
                    </Pressable>
                  </View>
                ) : null}
                {d.kind === "tv" && d.aired_total > 0 ? (
                  <View style={{ flexDirection: "row" }}>
                    <Chip label={t.episodesCount(d.aired_total)} active={false} onPress={() => setTab("episodes")} />
                  </View>
                ) : null}
                </View>
                ) : null}
                {/* ⚖️ D-959 — التريلرُ كان باباً ويبيّاً بقرار (خطّةُ 11-D §٢)، وصار
                    يعمل في مكانه بأمر أحمد: الزرُّ يفتح المشغّلَ الأصليَّ تحته
                    **في الصفحة نفسِها**، والفشلُ الكاملُ يسقط إلى الباب القديم. */}
                {/* 🔴 D-1004 — **المشغّلُ خاملٌ في مكانه واللمسةُ الحقيقيّةُ تشغّله** (بلاغُ أحمد
                    بتسجيل على 1.9.1: «إذا أشغّل إعلاناً من داخل الفلم ما يشتغل، وأحياناً يحدّث
                    الصفحة ويدخلني ويب»): كان الزرُّ يركّب المشغّلَ حيّاً بتشغيلٍ برمجيّ — وهو ما
                    لا ينفّذه يوتيوب على الجوّال بلا لمسةٍ في مستنده (D-982)، فيقف، ويسقط حارسُ
                    التعليق إلى `openWeb` **بصفحة العمل كلِّها**. الآن كما في «اكتشف»: البطاقةُ
                    مركّبةٌ خاملةً بصورتها وثقب ▶، اللمسةُ فيه تصل الإطارَ فيشغّل يوتيوب بنفسه،
                    والمرفوضُ لا يفتح باباً إلا بلمسة (D-984) — وبابُه صفحةُ التريلرات لا صفحةُ
                    العمل. */}
                {/* 🆕 المهمّة ٦٧٤ — مقطعٌ لم ينتظره ردُّ العمل يصل من طلبه الخاصّ (`lateTrailer` أعلاه) */}
                {trailerKey ? (
                  <View onLayout={at("videos")} style={{ gap: 10 }}>
                  <View style={{ borderRadius: radius.card, overflow: "hidden", backgroundColor: tokens.surface2 }}>
                    <TrailerPlayer
                      videoKeys={trailerKeys}
                      width={width - PAGE_PAD * 2}
                      poster={pickedVideo ? `https://i.ytimg.com/vi/${pickedVideo}/hqdefault.jpg` : backdropUrl(d.backdrop_path, "w780")}
                      label={d.name}
                      idle={!trailerOn}
                      onWake={() => {
                        setTrailerWant(true);
                        setTrailerOn(true);
                      }}
                      wantPlay={trailerWant}
                      onWantPlay={setTrailerWant}
                      muted={trailerMuted}
                      onMuted={setTrailerMuted}
                      onExhausted={() => {
                        setTrailerOn(false);
                        /* 🆕 T680 — مقطعٌ اخترتُه من الصفّ ورفض يوتيوب تضمينَه (اللقطاتُ الخاصّة كثيراً) ⇒ يعود الإعلانُ الأوّل بخبر،
                           لا صفحةُ التريلرات كلُّها */
                        if (pickedVideo) {
                          setPickedVideo(null);
                          setToast({ text: t.trailerUnavailable, tone: "info" });
                          return;
                        }
                        openWeb("", `/trailers?from=${encodeURIComponent(webPath)}&at=${kind}-${id}`);
                      }}
                    />
                  </View>
                  {/* 🆕 T680 — بقيّةُ المقاطع صورٌ مصغّرة؛ المختارُ يدخل المشغّلَ خاملاً بثقبه ▶ (التشغيلُ بلمسةٍ فيه، D-1004) */}
                  <VideoRail
                    x={x}
                    current={trailerKey}
                    onPick={(k) => {
                      setTrailerOn(false);
                      setTrailerWant(true);
                      setPickedVideo(k);
                    }}
                  />
                  </View>
                ) : null}
                {/* D-983 — الممثّلُ شاشةٌ أصليّة؛ `from` يبقى شاشةَ البداية فتعود السلسلةُ كلُّها إليها */}
                {sections.includes("cast") ? (
                  <View onLayout={at("cast")}>
                    <CastRail x={x} onPerson={(pid) => router.push({ pathname: "/person/[id]", params: { id: String(pid), from } })} />
                  </View>
                ) : null}
                {/* 🆕 T680 — «خلف الكاميرا» · «التفاصيل» · «الجوائز»: ما كان يصلنا ونرميه */}
                {sections.includes("crew") ? (
                  <View onLayout={at("crew")}>
                    <CrewRail x={x} onPerson={(pid) => router.push({ pathname: "/person/[id]", params: { id: String(pid), from } })} />
                  </View>
                ) : null}
                {sections.includes("details") ? (
                  <View onLayout={at("details")}>
                    <DetailsCard x={x} />
                  </View>
                ) : null}
                {sections.includes("awards") ? (
                  <View onLayout={at("awards")}>
                    <AwardsCard x={x} />
                  </View>
                ) : null}
                {sections.includes("related") ? (
                  <View onLayout={at("related")} style={{ gap: 16 }}>
                    <RelatedRails x={x} onOpen={openTitle} />
                  </View>
                ) : null}
              </>
            )}
          </View>
          ) : null}
        </ScrollView>
      )}

      {askWhen && d && whenReady ? (
        <WhenSheet
          showTmdbId={d.id}
          target={askWhen}
          onClose={closeWhen}
          onDone={(n) =>
            setToast(
              n == null
                ? { text: t.apiInternal, tone: "error" }
                : n > 0
                  ? { text: `${t.seasonWhenDone} · ${num(n, locale)}`, tone: "success" }
                  : { text: t.impossibleStuck, tone: "info" },
            )
          }
        />
      ) : null}
      {reviewOpen && d && !(askWhen && whenReady) && !whenHold ? (
        <ReviewSheet
          initial={{ rating: d.me.rating, review: community.data?.my_review?.review ?? null, has_spoiler: community.data?.my_review?.has_spoiler ?? false }}
          head={{ name: d.name, posterPath: d.poster_path }}
          prompt={reviewOpen === "prompt"}
          busy={rate.isPending}
          onClose={() => setReviewOpen(false)}
          /* الإغلاقُ بيد الحفظ الذي طلبه الانبثاق — لا بأيِّ حفظٍ ينتهي وهو مفتوح (مراجعةُ آيفون ٣) */
          onSave={(v) => rate.mutate(v, { onSuccess: () => setReviewOpen(false) })}
          onRemove={() => rate.mutate({ rating: null }, { onSuccess: () => setReviewOpen(false) })}
          allRatings={
            (x?.pulse.votes ?? 0) > 0
              ? { label: RATERS_WORDS[locale === "en" ? "en" : "ar"].all, onPress: () => { setReviewOpen(false); setRatersOpen(true); } }
              : undefined
          }
        />
      ) : null}
      {ratersOpen && d ? (
        <RatersSheet
          data={community.data}
          votes={x?.pulse.votes ?? 0}
          myRating={guest ? undefined : d.me.rating}
          onRate={() => { setRatersOpen(false); editReview(); }}
          onOpen={(u) => { setRatersOpen(false); openProfile(router, u, from); }}
          onClose={() => setRatersOpen(false)}
        />
      ) : null}
      {listOpen && d ? (
        <ListSheet kind={kind} id={id} name={d.name} posterPath={d.poster_path} x={x} onClose={() => setListOpen(false)} />
      ) : null}
      {/* D-1020 — ورقةُ «المزيد» كـ`DetailTopBar` الويب */}
      {menuOpen && d ? (
        /* 🆕 D-1626 — تنسدل من ⋯ في زاوية الخلفيّة (`DropMenu`) لا من أسفل الشاشة؛ الصفوفُ وألوانُها كما كانت */
        <DropMenu
          anchor={menuOpen}
          onClose={() => setMenuOpen(null)}
          rows={[
            /* 🆕 11-M · M5 — «أرسِله لـ…» ورقةٌ أصليّة (`SendTitleSheet`) لا بابُ `/people?send=` */
            { key: "send", icon: "send", label: t.shareSendTitle, tone: "accent", onPress: () => { setMenuOpen(null); setSendOpen(true); } },
            { key: "link", icon: "link", label: t.shareCopyLink, onPress: () => { setMenuOpen(null); Clipboard.setString(`${CONFIG.apiBase}${sharePath}`); setToast({ text: t.linkCopied, tone: "success" }); } },
            /* 🆕 T626 (أحمد ٢٩ نوفمبر: «زر المشاركة ليش ما هو شغّال؟») — **المشاركةُ قبل الإغلاق لا بعده**: اللوحُ نافذةٌ (`Modal`)، وإغلاقُه
               ثمّ طلبُ ورقة النظام في اللحظة نفسِها يُرفض في آيفون (لا تُعرض ورقةٌ والنافذةُ تختفي) والرفضُ كان يُبلع. الورقةُ تُعرض فوق اللوح
               ثمّ يُغلق حين تُغلق. والاسمُ «مشاركة الرابط» («١أ»): الفعلُ رابطٌ لا صورةُ بطاقة */
            { key: "share", icon: "share", label: t.shareLinkAction, onPress: () => void share().finally(() => setMenuOpen(null)) },
            { key: "art", icon: "palette", label: t.artTitle, onPress: () => { setMenuOpen(null); setArt(true); } },
            ...(d.kind === "tv"
              ? [d.me.dropped
                  ? { key: "drop", icon: "play" as const, label: t.resumeWatching, tone: "accent" as const, divider: true, onPress: () => { setMenuOpen(null); drop.mutate(!d.me.dropped); } }
                  : { key: "drop", icon: "red-card" as const, label: t.redCardAction, tone: "danger" as const, tint: true, divider: true, onPress: () => { setMenuOpen(null); drop.mutate(!d.me.dropped); } }]
              : []),
          ]}
        />
      ) : null}
      {sendOpen && d ? (
        <SendTitleSheet
          share={{ tmdb_id: id, media_type: kind, title: d.name, poster_path: d.poster_path }}
          onClose={() => setSendOpen(false)}
          onToast={(s) => setToast({ text: s, tone: "success" })}
          onError={(e) => {
            const key = e instanceof ApiError ? e.error.message_key : "apiInternal";
            const msg = (t as unknown as Record<string, unknown>)[key];
            setToast(typeof msg === "string" ? msg : t.apiInternal);
          }}
        />
      ) : null}
      {art && d ? (
        <ArtSheet kind={kind} id={id} current={d.me.art ?? { poster: null, backdrop: null }} onPlus={() => { setArt(false); openWeb("", "/plus"); }} onClose={() => setArt(false)} />
      ) : null}
      {/* D-1014 — البطاقةُ الحمراء وحدَها في الضغطة المطوّلة على العين */}
      {redCard && d ? (
        <Sheet title={d.name} onClose={() => setRedCard(false)}>
          <Pressable
            onPress={() => {
              drop.mutate(!d.me.dropped);
              setRedCard(false);
            }}
            style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 }}
          >
            <Icon name={d.me.dropped ? "play" : "red-card"} size={19} color={d.me.dropped ? tokens.accent : tokens.error} />
            <View style={{ flex: 1 }}>
              <Text size={14} color={d.me.dropped ? tokens.fg : tokens.error}>{d.me.dropped ? t.resumeWatching : t.redCardAction}</Text>
              <Text size={11} muted>{t.redCardHint}</Text>
            </View>
          </Pressable>
        </Sheet>
      ) : null}
      {/* D-1326 — **الإشعارُ الواحد** (القاعدة ٣): كانت هذه الشاشةُ ترسم حبّةً بيضاءَ خاصّةً بها لكلِّ رسالةٍ نجاحاً أو خطأً —
          شكلٌ ثانٍ للإشعار. الآن `Toast` المشترك بنغماته، وعلى ارتفاع ملفّ الشخص وصفحة الفنّان. */}
      {undoRate && toast?.tone !== "error" ? (
        <Toast
          text={t.quickRated(num(undoRate.n, locale))}
          tone="success"
          bottom={insets.bottom + 16}
          action={{ label: t.undoWatched, onPress: undoQuick }}
        />
      ) : toast ? (
        <Toast text={toast.text} tone={toast.tone} bottom={insets.bottom + 16} />
      ) : null}
    </View>
  );
}

const VEIL = require("../../assets/poster-veil.png");
/* D-1594 — ارتفاعُ الحجاب فوق أسفل الملصق: يغطّي كتلةَ الكتابة (اسمٌ بسطرين + تفاصيل + IMDb + الأنواع ≈ ١٥٠) ويبدأ تدرّجُه فوقها */
const TEXT_VEIL = 180;
/* 🆕 D-1625 — مقاساتُ الخانات الثابتة في كتلة الاسم: عرضُ النجمة (★ 9.0 (999))، سطرُ IMDb، وصفُّ الأنواع بمربّع المشاهدة (٤٠) */
/** T492 — مربّعُ ⋯ بمقاس مربّع «وين تشاهد»، ونقاطُه */
const DOTS_BOX = 40;
const DOT = 4;
const DOT_GAP = 4;
const PULSE_INSET = (DOTS_BOX - (DOT * 3 + DOT_GAP * 2)) / 2;
const PULSE_W = 68 + PULSE_INSET;
const RATINGS_H = 22;
const GENRE_ROW_H = 40;
/* 🆕 D-1627 — **لا رماديَّ ينتظر** (أحمد بلقطةٍ ٢ نوفمبر: «مو لازم شي رمادي يخليك تنتظر خلها بدون»): الخاناتُ تبقى
   بمقاسها (D-1625 — لا شيءَ يتحرّك) لكنّها فارغةٌ حتى تصل معلومتُها، لا مستطيلاتٍ باهتة */


/* D-1040 — الاسمُ وسطرُ التفاصيل فوق الصورة مباشرةً الآن: ظلٌّ خفيفٌ كظلِّ أسماء الملصقات (`PosterCard.shadow`)،
   فيُقرآن على خلفيّةٍ فاتحة حيث يرقّ الحجابُ في أعلاه. لا لونَ ولا مقاسَ تغيّر. */
const styles = StyleSheet.create({
  onArt: { textShadowColor: "rgba(0,0,0,0.85)", textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 4 },
});

/**
 * D-1504 — إطاراتُ الأنواع في رأس العمل: ثلاثةٌ إن اتّسعت في سطرٍ واحد، وإلّا اثنان (والثاني ينزل سطراً إن طال —
 * أحمد: «يظهر اثنين فقط دام ما يكفي»). القياسُ بصفٍّ خفيٍّ للثلاثة الأولى لأنّ عرضَ الاسم لا يُعرف قبل رسمه.
 * لا تُضغط: النوعُ هنا وصفٌ لا رابط. 🆕 D-1506 — على البطل الداكن دائماً: إطارٌ أبيضُ شفّافٌ ونصٌّ أبيض في كلِّ ثيم.
 */
function GenreFrames({ genres }: { genres: { id: number; name: string }[] }) {
  const GAP = 6;
  const first = genres.slice(0, 3);
  const [boxW, setBoxW] = useState(0);
  const [widths, setWidths] = useState<Record<number, number>>({});
  const measured = first.every((g) => widths[g.id] != null) && boxW > 0;
  const allThree = first.length === 3 && measured && first.reduce((a, g) => a + widths[g.id], 0) + GAP * 2 <= boxW;
  const shown = first.length === 3 ? (allThree ? first : first.slice(0, 2)) : first;
  const frame = (g: { id: number; name: string }, onLayout?: (w: number) => void, shrink = false) => (
    <View
      key={g.id}
      onLayout={onLayout ? (e) => onLayout(Math.ceil(e.nativeEvent.layout.width)) : undefined}
      style={{ borderWidth: 1, borderColor: "rgba(255,255,255,0.22)", backgroundColor: "rgba(255,255,255,0.12)", borderRadius: radius.card, paddingHorizontal: 10, paddingVertical: 6, flexShrink: shrink ? 1 : 0, minWidth: shrink ? 0 : undefined }}
    >
      <Text size={11} weight="600" color="#fff" numberOfLines={1}>{g.name}</Text>
    </View>
  );
  return (
    <View style={{ flex: 1, minWidth: 0 }} onLayout={(e) => setBoxW(Math.floor(e.nativeEvent.layout.width))}>
      {/* صفُّ القياس: خفيٌّ ولا يأخذ مكاناً ولا يُلمس */}
      <View pointerEvents="none" style={{ position: "absolute", opacity: 0, flexDirection: "row" }}>
        {first.map((g) => frame(g, (w) => setWidths((m) => (m[g.id] === w ? m : { ...m, [g.id]: w }))))}
      </View>
      {/* قبل القياس لا نرسم شيئاً: لا يقفز صفٌّ من ثلاثةٍ إلى اثنين أمام العين */}
      {first.length === 3 && !measured ? null : (
        /* 🆕 D-1625 — **سطرٌ واحدٌ دائماً** («١أ»): كان الثاني ينزل سطراً إن طال فيطول الصفُّ ويصعد الاسم — الآن يضيق بـ«…» */
        <View style={{ flexDirection: "row", flexWrap: "nowrap", gap: GAP, alignItems: "flex-end", overflow: "hidden" }}>
          {shown.map((g) => frame(g, undefined, true))}
        </View>
      )}
    </View>
  );
}
