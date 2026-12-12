import type { RatingExtras } from "@/core/ratingExtras";
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useReducer } from "react";
import type { ReviewImage } from "@/core/reviewImages";
import { AccessibilityInfo, Animated, AppState, BackHandler, Linking, Platform, Pressable, StyleSheet, View, useWindowDimensions, type ViewInstance, type ScrollViewInstance } from "react-native";
import { Image } from "expo-image";
import Svg, { Defs, LinearGradient as SvgGradient, Rect, Stop } from "react-native-svg";
import { useFocusEffect, useNavigationContainerRef, useRouter } from "expo-router";
import { stackAboveRoots } from "../nativeStack";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, qk, write, ApiError, isGuest, useGuestUpgrade } from "../api";
import { session } from "../session";
import { useApp } from "../state";
import { haptic } from "../haptics";
import { openThreadPath } from "../thread/route";
import { shell, type NativeRoot } from "../shell";
import { Button, Text, Toast, TopBar, TOP_BAR_H, toastReducer } from "../ui";
import { Icon, STAR } from "../icons";
import { useFontScale } from "../fontScale";
import { Chip } from "../library/Chip";
import { radius, statusBarStyleOf } from "../theme";
import { StatusBar } from "expo-status-bar";
import { CONFIG } from "../config";
import { shortPath } from "@/core/shareLink";
import { backdropUrl, posterUrl } from "@/core/media";
import { num } from "@/core/i18n";
import { movieOut } from "@/core/release";
import { episodeKey } from "@/core/keys";
import { positionMark, positionSourceName } from "@/core/watchPosition";
import { formatDateShort } from "@/core/when";
import { SeasonAccordion, firstOpenSeason, seasonQuery } from "./SeasonAccordion";
import { WhenSheet, type WhenTarget } from "./WhenSheet";
import { WatchedHowSheet, type HowPlan } from "./WatchedHowSheet";
import { titleSeed, prefetchFirstSeason, titleQuery, takePress, seedSrc, takeNet } from "./seed";
import { mark } from "../perfMarks";
import { TrailerPlayer } from "../trailers/TrailerPlayer";
import { ActionRow } from "./ActionRow";
import { Sheet } from "../library/Sheet";
import { DropMenu, measureAnchor, type Anchor } from "../library/HoldMenu";
import { SendTitleSheet } from "../messages/SendSheets";
import { ArtSheet, useArtUpload } from "./ArtSheet";
import { Clipboard } from "react-native";
import { useExtras, AgeMark, WatchWhere, WatchCard, SideCard, SIDE_PAD, RailEndBleed, ListSheet, CastRail, RelatedRails, extrasKey, SectionBar, CrewRail, DetailsCard, elcinemaRows, AwardsCard, VideoRail, type InfoSection } from "./TitleExtras";
import { useCommunity, CommunityTab, ReviewSheet, communityKey } from "./TitleCommunity";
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
  UnmarkEpisodesBody,
  UnrateBody,
  WatchUpToBody,
} from "../contracts";
import type { SeasonDatesBody, SeasonDatesResult } from "@/core/contracts/track";
import { openProfile, profileHandleOf } from "../member/open";
import { useHomeDoor } from "../homeDoor";
import { tabletUiAllowed, tp, useLayout, useTabletUI } from "../layout";
import { shareLink } from "../shareSheet";
import { SharePreview } from "../share/SharePreview";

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
/* 🆕 T727 — حشوةُ الصفحة ٣٦ على الآيباد (المرحلة الثالثة: الصفحاتُ الداخليّة)، والجوالُ ١٦ كما هو */
const PAGE_PAD = tp(16, 36);

/** D-1000 — `from="web"`: فُتحت من صفحةٍ ويبيّة؛ أبوابُها بلا `returnTo` والرجوعُ إلى تلك الصفحة */
export function TitleScreen({ kind, id, from = "library" }: { kind: "tv" | "movie"; id: number; from?: NativeRoot | "web" }) {
  const { t, tokens, locale, themeId } = useApp();
  const router = useRouter();
  const nav = useNavigationContainerRef();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const { width } = useWindowDimensions();
  /* 🆕 T728 (صفحةُ العمل «أ» على الآيباد — أحمد في الاستوديو) — **عمودٌ جانبيٌّ في جهة النهاية** تحت صفّ الأفعال: «أين أشاهده» مفتوحةً
     وطاقمُ العمل والأعمالُ المرتبطة، والتبويباتُ ومحتواها بجانبه. عرضُه ربعُ النافذة تقريباً (٢٨٠–٣٦٠)، والفاصلُ ٢٠. والنافذةُ الضيّقة
     (الشاشةُ المقسومة تحت ٧٠٠) والجوالُ بلا عمود — كما هي */
  const { tablet } = useLayout();
  const sideW = tablet ? Math.round(Math.min(360, Math.max(280, width * 0.27))) : 0;
  const SIDE_GAP = 20;
  const sideRoom = sideW ? sideW + SIDE_GAP : 0;
  const [sideTop, setSideTop] = useState(0);
  const [sideH, setSideH] = useState(0);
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
  const whenDone = useCallback(
    (n: number | null) =>
      setToast(
        n == null
          ? { text: t.seasonWhenSaveFailed, tone: "error" }
          : n > 0
            ? { text: `${t.seasonWhenDone} · ${num(n, locale)}`, tone: "success" }
            : { text: t.impossibleStuck, tone: "info" },
      ),
    [t, locale],
  );
  /**
   * 🆕 T925 — السؤالُ يصل بردّ الخادم (الحلقاتُ المضافة) والانبثاقُ صعد قبله تفاؤلاً: إن أُغلق الانبثاقُ قبل الردّ فقد أُجيب السؤال
   * («اليوم» ما لم يُختر غيرُه) — فلا تصعد بعده ورقةٌ ثانية تسأله (مراجعةُ الوكيل). المهلةُ تحصر ذلك في ردِّ الفعل نفسِه.
   */
  const promptClosedAt = useRef(0);
  const offerWhen = useCallback((target: WhenTarget) => {
    if (Date.now() - promptClosedAt.current < 20_000) return;
    setAskWhen(target);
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
  /* 🆕 T690 — **النجمةُ تفتح لوحةَ التقييم للجميع** (أحمد ١ ديسمبر «١أ»): من قيّم يعدّل منها، ومن لم يقيّم يقيّم — عُدولٌ عن D-1628
     (قائمةُ «من قيّم» لمن قيّم): تبويبُ المراجعات صار يعرض المقيِّمين كلَّهم، وسطرُ المجتمع في اللوحة بابُه. والحسابُ الذي لم
     يُستردّ رمزُه بعد (`guest`) لا يفتح لوحةً لا يُحفظ منها شيء */
  const openPulse = () => {
    if (!d || guest) return;
    editReview();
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
    /* 🆕 PF-04 (الأداء ٨ ديسمبر) — **بمفتاح القائمة نفسِه**: القائمةُ تطلب الموسمَ الذي فيه حلقةٌ مشاهَدة بأرقامه (`r=1`، D-1501)،
       والجلبُ المسبقُ كان يطلبه بلا أرقام ⇒ مفتاحان، فلا يُستعمل المسبَق ويخرج طلبٌ ثانٍ بعد رسم القائمة (482 فتحةً بلا كاش في أسبوع) */
    if (n !== null) void qc.prefetchQuery(seasonQuery(d.id, n, d.me.watched.some((k) => k.startsWith(`${n}:`))));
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
  /* 🆕 T682 — الشريطُ العلويُّ يطفو فوق الصفحة الآن (التصميم ب): التبويباتُ اللاصقةُ تقف تحته، فكلُّ حسابٍ لـ«أعلى ما يُرى» يزيد بارتفاعه */
  const barH = insets.top + TOP_BAR_H;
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
    /* T728 — في الآيباد الطاقمُ والمرتبطةُ في العمود الجانبيّ، فلا قسمَ لهما في شريط الأقسام */
    if (x?.cast.length && !sideW) out.push("cast");
    if (x?.crew?.length) out.push("crew");
    /* T695 — صفوفُ السينما.كوم وحدَها تكفي القسمَ (عملٌ عربيٌّ قليلُ التفاصيل في TMDB) */
    if (x?.details?.length || elcinemaRows(kind, x, t, locale).length) out.push("details");
    if (x?.awards && (x.awards.top || x.awards.wins || x.awards.nominations)) out.push("awards");
    if (x && (x.collection || x.related.length) && !sideW) out.push("related");
    return out;
  }, [d, x, trailerKey, kind, t, locale, sideW]);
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
      const line = y + barH + stickyH.current + 12;
      let cur: InfoSection | null = sections[0] ?? null;
      for (const k of sections) {
        const top = secY.current[k];
        if (top != null && bodyY.current + top <= line) cur = k;
      }
      /* القسمُ الأخيرُ القصير لا يبلغ أعلى الشاشة أبداً — آخرُ الصفحة يضيئه */
      if (contentH > 0 && y + viewH.current >= contentH - 8) cur = sections[sections.length - 1] ?? cur;
      if (cur) setSection((p) => (p === cur ? p : cur));
    },
    [showBar, sections, barH],
  );
  const jump = useCallback((k: InfoSection) => {
    const top = secY.current[k];
    setSection(k);
    if (top == null) return;
    /* قفلٌ قصيرٌ بالوقت: النزولُ البرمجيّ يمرّ بالأقسام فيضيئها واحداً واحداً، والأندرويدُ لا يُطلق نهايةَ زخمٍ له دائماً */
    spyLock.current = Date.now() + 500;
    scrollRef.current?.scrollTo({ y: Math.max(0, bodyY.current + top - barH - stickyH.current - 8), animated: true });
  }, [barH]);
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
    onMutate: () => {
      /* T925 — فعلٌ جديد: انبثاقٌ أُغلق قبله لا يُسقط سؤالَه */
      promptClosedAt.current = 0;
      return patchMe((me) => (d?.kind === "tv" && "watched_count" in me ? { watched_count: d.aired_total } : {}) as Partial<TitlePayload["me"]>);
    },
    onSuccess: (r) => {
      /* D-1034 — من لم يقيّم يرى الانبثاقَ (وفيه «أُشّر كمُشاهَد»)؛ الإشعارُ لمن قيّم فلا انبثاقَ له */
      /* T649 — ما أضافه «شاهدته» بعينه (الناقصُ وحدَه)؛ ولا سؤالَ إن لم يُضف شيء. ومع السؤال لا إشعار: يُرسم تحت نافذة الورقة
         فلا يُرى (المراجعة الثانية) — والعدّادُ الممتلئُ والورقةُ نفسُها يقولان إنّه عُلّم */
      const added = Array.isArray(r?.added) ? r.added : [];
      if (d?.me.rating != null && !added.length) setToast({ text: t.watchedMarked, tone: "success" });
      settle();
      if (added.length) offerWhen({ episodes: added });
    },
    onError: (e) => {
      /* التفاؤلُ رفع العدّادَ فصعد الانبثاق؛ فشلُ الكتابة يُنزله مع العدّاد — لا نسأل عن مشاهدةٍ لم تقع */
      setReviewOpen((v) => (v === "prompt" ? false : v));
      fail(e);
    },
  });
  /* التقييمُ السريع (رقاقةٌ) يحفظ النصَّ القائم؛ ورقةُ الرأي تحفظ الثلاثة معاً */
  const rate = useMutation({
    mutationFn: (v: { rating: number | null; review?: string | null; has_spoiler?: boolean; images?: ReviewImage[]; extras?: RatingExtras }) =>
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
            /* 🆕 T784 — غائبةٌ إلّا من لوحة الرأي: النجمةُ السريعةُ لا تمحو صوراً اختارها (الخادمُ لا يكتب الغائب) */
            ...(v.images ? { images: v.images } : {}),
            /* 🆕 T914 — الشعورُ والشخصيّةُ (ووقتُ مشاهدة الفيلم ومنصّتُها) — ما تغيّر وحدَه */
            ...(v.extras ? { extras: v.extras } : {}),
          } satisfies RateBody),
    onMutate: (v) => patchMe(() => ({ rating: v.rating })),
    onSuccess: () => {
      settle();
      void qc.invalidateQueries({ queryKey: communityKey(kind, id) });
      void qc.invalidateQueries({ queryKey: ["rate-extras", kind, id] });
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
  /* 🆕 T842 — **العودةُ من الخلفيّة تجدّد صفحةَ العمل إن شاخت** (تسجيلُ خالد ٨ ديسمبر): ما يُكتب والتطبيقُ في الخلفيّة — مشاهدةٌ
     سجّلها جهازُ البيت أو منصّةٌ، أو استيرادٌ أُكمل في المتصفّح — لا يصل التطبيقَ بوسم، والصفحةُ المفتوحةُ لا تُعيد الجلبَ من
     نفسها (`refetchOnWindowFocus` مطفأ). `stale` يحصر الجلبَ فيما مضى عليه `staleTime` (دقيقة)، فتبديلٌ سريعٌ بين تطبيقين
     لا يكلّف طلباً؛ و`inactive` العابرة (مركزُ الإشعارات في الآيفون) ليست خلفيّة. المفتاحُ بادئةٌ فتدخل المواسمُ المفتوحة،
     ومعها «رأيي» والنبض (`title:community`/`title:extras`) — التعليقُ المستوردُ فيهما لا في استعلام الصفحة.
     ⚠️ **الرمزُ أوّلاً**: العودةُ بعد ساعةٍ تجد الرمزَ منتهياً، و`softGet` بلا رمزٍ يجلب ردَّ زائر — فكانت صفحةٌ صحيحةٌ ستنقلب
     هيكلاً معطَّلاً حتى يصل الرمز. يُطلب الرمزُ ثمّ يُجلب؛ وإن تعذّر بقيت الصفحةُ على ما فيها (قديمٌ صحيحٌ خيرٌ من زائر). */
  useEffect(() => {
    let wasBg = false;
    let gone = false;
    const mine = [qk.title(kind, id), communityKey(kind, id), extrasKey(kind, id)] as const;
    const sub = AppState.addEventListener("change", (st) => {
      if (st === "background") wasBg = true;
      else if (st === "active" && wasBg) {
        wasBg = false;
        void (session.has() ? Promise.resolve(true) : session.request().then((t) => !!t, () => false)).then((ready) => {
          if (!ready || gone) return;
          for (const queryKey of mine) void qc.refetchQueries({ queryKey, type: "active", stale: true });
        });
      }
    });
    return () => {
      gone = true;
      sub.remove();
    };
  }, [qc, kind, id]);

  const webPath = `/${kind === "tv" ? "show" : "movie"}/${id}`;
  /* 🆕 T647 — ما يخرج من التطبيق الرابطُ القصير `/s/t4607` (`core/shareLink`): بطاقتُه تمرّ من جدار البوتات إلى واتساب الآيفون.
     والتنقّلُ داخل التطبيق يبقى على `webPath` — القصيرُ للمشاركة وحدَها */
  const sharePath = shortPath(webPath, { lang: locale });
  /* ضغطتان سريعتان لا تفتحان ورقتين: `SharePreview` تنتظر وعدَ `shareLink` (T976) */
  /* 🆕 T782/T792 — بطاقةُ «رأيي حلقة حلقة» (تقييمي · IMDb) تُرسم في شاشة المعاينة الآن (`SharePreview`، T976) لا من صفٍّ مستقلّ */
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
  /**
   * 🆕 T988 — **«كم شاهدت منه؟»** (أحمد ١٢ ديسمبر «أ» «نفذ»): «لم أبدأ» و«أشاهده» يفتحان الورقة، و«شاهدته» المكتملُ قلّابٌ كما كان.
   * الورقةُ تُغلق فوراً والكتابةُ بعدها (الفعلُ يقع أوّلاً، D-1034): تفاؤلٌ في العدّاد، ثمّ الحلقاتُ، ثمّ تاريخُها إن اختير غيرُ «اليوم» —
   * لما عُلّم الآن وحدَه. والاكتمالُ يصعد انبثاقَ التقييم بمساره نفسِه (انتقالُ «غير منتهٍ ⇒ منتهٍ»)، فلا إشعارَ معه.
   */
  const [howOpen, setHowOpen] = useState(false);
  /** الكتابةُ جاريةٌ: الخانةُ تبهت ولا تُلمس — لمسةٌ ثانيةٌ على «شاهدته» المتفائل كانت تلغي ما لم يُكتب بعد (مراجعةُ الوكيل) */
  const [howBusy, setHowBusy] = useState(false);
  const saveHow = (plan: HowPlan) => {
    if (d?.kind !== "tv") return;
    const show = d;
    setHowOpen(false);
    setHowBusy(true);
    /* نافذةُ الورقة تنسحب: الانبثاقُ الذي يصعد بالاكتمال ينتظر انسحابَها (مهلةُ `closeWhen` نفسُها) */
    setWhenHold(true);
    setTimeout(() => setWhenHold(false), Platform.OS === "ios" ? 700 : 260);
    promptClosedAt.current = 0;
    let completes = plan.whole;
    if (plan.whole) patchMe(() => ({ watched_count: show.aired_total }) as Partial<TitlePayload["me"]>);
    else {
      const set = new Set(show.me.watched);
      for (const x of plan.remove) set.delete(episodeKey(x.s, x.e));
      for (const x of plan.add) set.add(episodeKey(x.season, x.episode));
      completes = show.aired_total > 0 && set.size >= show.aired_total;
      patchMe(() => ({ watched: [...set], watched_count: set.size, following: true }) as Partial<TitlePayload["me"]>);
    }
    void (async () => {
      try {
        let eps: { s: number; e: number }[];
        if (plan.whole) {
          const r = await write<Partial<ShowWatchedResult>>("/api/v1/track/show-watched", { showTmdbId: show.id } satisfies ShowRefBody);
          eps = Array.isArray(r?.added) ? r.added : [];
        } else {
          if (plan.remove.length) await write<TrackResult>("/api/v1/track/episodes-unmark", { showTmdbId: show.id, episodes: plan.remove } satisfies UnmarkEpisodesBody);
          if (plan.add.length)
            await write<TrackResult>("/api/v1/track/watch-up-to", { showTmdbId: show.id, episodes: plan.add, title: show.name, posterPath: show.poster_path } satisfies WatchUpToBody);
          eps = plan.add.map((x) => ({ s: x.season, e: x.episode }));
        }
        /* الحلقاتُ كُتبت: فشلُ التاريخ بعدها يُقال وحدَه (المشاهدةُ محفوظةٌ بتاريخ اليوم) ولا يُسقط انبثاقَ التقييم */
        let datesFailed = false;
        const c = plan.choice;
        if (c.kind !== "now" && eps.length) {
          /* ستّون موسماً في الطلب — حدُّ الخادم (`SEASONS_PER_CALL` في `commitSeasonDates`) */
          const ss = [...new Set(eps.map((x) => x.s))];
          try {
            for (let i = 0; i < ss.length; i += 60) {
              const part = new Set(ss.slice(i, i + 60));
              await write<SeasonDatesResult>("/api/v1/track/season-dates", {
                showTmdbId: show.id,
                seasons: c.kind === "aired" ? [...part] : [],
                at: c.kind === "at" ? [...part].map((s) => ({ s, at: c.at })) : [],
                episodes: eps.filter((x) => part.has(x.s)),
              } satisfies SeasonDatesBody);
            }
          } catch {
            datesFailed = true;
          }
        }
        if (datesFailed) setToast({ text: t.seasonWhenSaveFailed, tone: "error" });
        else if (!(completes && show.me.rating == null)) setToast({ text: t.howMuchSaved, tone: "success" });
        settle();
      } catch (e) {
        setReviewOpen((v) => (v === "prompt" ? false : v));
        fail(e);
      } finally {
        setHowBusy(false);
      }
    })();
  };
  /* D-1014 — ورقةُ القوائم وورقةُ البطاقة الحمراء يفتحهما صفُّ الأفعال */
  const [listOpen, setListOpen] = useState(false);
  /* 🆕 D-1626 — مكانُ ⋯ حين فُتحت (القائمةُ تنسدل منه) */
  const [menuOpen, setMenuOpen] = useState<Anchor | null>(null);
  /* 🆕 T976 — «مشاركة» واحدةٌ تفتح المعاينة (أحمد ١٢ ديسمبر: «اي موقع فيه اكثر من خيار مشاركة مثل مشاركة تقييمي و مشاركة تقييم IMDB تكون زر واحد و يفتح المعاينه») */
  const [shareOpen, setShareOpen] = useState(false);
  const dotsRef = useRef<ViewInstance>(null);
  const [art, setArt] = useState(false);
  /* 🆕 T894 — صورةٌ من مكتبة الهاتف غلافاً للعمل — المسارُ المشتركُ مع ملفّي (`useArtUpload`) */
  const artUp = useArtUpload((text, tone) => setToast({ text, tone }));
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
  /* ====== 🆕 T682 — **التصميم ب لرأس صفحة العمل** (أحمد ١ ديسمبر: «بنعتمد ذي» ثمّ «نفذ»؛ المواصفة في `DESIGN-B-title-hero`) ======
     ⚖️ يحلّ محلَّ ترتيب D-1020/D-1040 (ملصقٌ في الطرف واسمٌ بجانبه فوق الصورة). من الأعلى:
     - **الشريطُ فوق الخلفيّة** (موجزُ الجولة ٤: «مثل شريط صفحة القائمة — الخلفيّةُ تحته، بلا شعار لوبز، بلا تكرار الاسم، و⋯ مكانَ
       المشاركة»): رجوعٌ في البداية، وفي الطرف أيقونةُ «وين أشاهده» بعددها ثمّ ⋯. شفّافٌ وأبيض، فإذا صعدت الخلفيّةُ تحته صار بلون
       الصفحة واسمِ العمل (`ListScreen` نفسُه).
     - **الملصقُ وسطاً بنسبة ٢:٣ تماماً** — «الحجمُ المتوسّط» الذي اختاره من ثلاثة (٢٦٪ من عرض الشاشة ≈ ١١٢ على آيفون ٤٣٠).
     - **الاسمُ وسطاً بسطرٍ واحد** لا ينتهي بـ«…» («الاسم هنا المفروض يكون في سطر واحد»): يصغر خطُّه حتى يتّسع، وبُعدُه عن الملصق كبُعده
       في لقطته (١٩ نقطة إلى رأس الحرف).
     - سطرُ «مسلسل · السنة · المواسم» وشارةُ العمر الرسميّة في طرفه، ثمّ **سطرُ الجنسيّة والأنواع بالأصفر** (الجولة ٦).
     - **صفُّ الأرقام بلا إطار ولا فواصل** (رفض الإطارَ والخانةَ المضيئة): ★ تقييمُ لوبز · 👁 من شاهده من أعضاء لوبز · 🕐 مدّةُ الحلقة أو
       الفلم · IMDb — **كلُّ رقمٍ فوق زرّ صفّ الأفعال الذي تحته تماماً** («خلها مساوية للي تحتها»): أربعُ خاناتٍ متساوية بحاشية الصفّ
       وحدِّه، فيقع المركزان على خطٍّ واحد في كلِّ عرض. بلا تسمياتٍ («الرموز تكفي»)، ولا عددَ مقيّمين بجانب النجمة.
     الخلفيّةُ والملصقُ ما زالا عنصرين ثابتين من البذرة ثمّ العمل (D-1227)، وكلُّ سطرٍ بارتفاعٍ ثابت ولو غابت معلومتُه (D-1625). */
  /* T728 — ملصقُ البطل ١٩٠ على الآيباد (التصميمُ المعتمد)؛ والجوالُ بقاعدته */
  const POSTER_W = tablet ? 190 : Math.round(Math.min(140, Math.max(96, width * 0.261)));
  const POSTER_H = Math.round(POSTER_W * 1.5);
  /* الملصقُ يبدأ تحت الشريط بسبع نقاط، والخلفيّةُ تنتهي تحته باثنتي عشرة ثمّ يبدأ الاسم */
  const posterTop = barH + 7;
  const heroH = posterTop + POSTER_H + 12;
  /* D-1227 — البطلُ والملصقُ من البذرة حتى يصل العمل، ثمّ منه — العنصران نفسُهما فلا يُعاد تحميلُهما */
  /* 🆕 D-1498 — غلافي المختار (`me.art`) يسبق صورةَ TMDB في البطل كما في صفحة الويب (`getMyArtFor`);
     و`d.poster_path` نفسُه يبقى الأصليَّ لأنّ المتابعةَ والمفضّلةَ والمشاركةَ تكتبه */
  const heroBd = d ? (d.me.art?.backdrop ?? d.backdrop_path) : (seed?.backdrop_path ?? null);
  const heroPoster = d ? (d.me.art?.poster ?? d.poster_path) : (seed?.poster_path ?? null);
  const watchedSet = useMemo(() => new Set(d?.kind === "tv" ? d.me.watched : []), [d]);
  /* 🆕 T821 — سطرُ «وقفت عند…» (هجرة ٣٠٧): الفيلمُ غيرُ المشاهَد بموضعه، والمسلسلُ بآخر حلقةٍ وقف فيها */
  const stop = useMemo(() => {
    if (!d) return null;
    if (d.kind === "movie") return d.me.position && !d.me.watched ? t.stoppedAtFrom(positionMark(d.me.position), positionSourceName(d.me.position.source)) : null;
    /* حلقةٌ خُتمت للتوّ في هذه الصفحة لا يبقى سطرُها حتى يعود الجلب */
    const p = d.me.positions?.find((x) => !watchedSet.has(episodeKey(x.season, x.episode)));
    return p ? `${t.seasonEpLine(p.season, p.episode)} · ${t.stoppedAtFrom(positionMark(p), positionSourceName(p.source))}` : null;
  }, [d, t, watchedSet]);
  /* الشريطُ يصير بلون الصفحة حين تصعد الخلفيّةُ كلُّها تحته (عتبةُ `ListScreen`). ⚖️ في الثيم الفاتح أبكر — حين يبلغ الشريطَ منتصفُ
     الحجاب السفليّ (مراجعتا آيفون وأندرويد): الحجابُ يذوب إلى لون الصفحة الفاتح، فالأيقوناتُ البيضاء كانت تقع على أبيضَ تقريباً */
  const light = statusBarStyleOf(themeId) === "dark";
  const veilH = Math.round(heroH * 0.62);
  const solidAt = light ? heroH - veilH / 2 - barH : heroH - barH - 8;
  const [solid, setSolid] = useState(false);
  const solidRef = useRef(false);
  const pullY = useRef(new Animated.Value(0)).current;
  const barInk = solid ? tokens.fg : "#fff";
  const onScroll = useCallback(
    (e: { nativeEvent: { contentOffset: { y: number }; contentSize: { height: number } } }) => {
      const y = e.nativeEvent.contentOffset.y;
      const next = y > solidAt;
      /* الحالةُ لا تُلمس إلّا حين تتغيّر — الحدثُ يصل كلَّ إطار (`stickyHeaderIndices`) */
      if (next !== solidRef.current) {
        solidRef.current = next;
        setSolid(next);
      }
      if (showBar) spy(y, e.nativeEvent.contentSize.height);
    },
    [solidAt, showBar, spy],
  );
  /* 🆕 T682 — ساعةُ الجوال فوق الخلفيّة الداكنة بيضاءُ في كلِّ ثيم حتى يصير الشريطُ بلون الصفحة (مراجعتا آيفون وأندرويد: في الثيم الفاتح
     كانت داكنةً على صورةٍ داكنة). مكوّنٌ لا نداءٌ مباشر: يدخل مكدّسَ شريط الحالة ويخرج منه فيعود لونُ الثيم وحدَه — ولا يُرسم إلّا والصفحةُ
     في الواجهة، فشاشةٌ تُدفع فوقها (والصفحةُ باقيةٌ في المكدّس) لا ترث الأبيض */
  const [focused, setFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  const name = d?.name ?? seed?.name ?? "";
  const meta = d
    ? [d.anime ? t.animeBadge : d.kind === "tv" ? t.typeSeries : t.typeMovie, year, d.kind === "tv" && d.seasons.length ? t.seasonsCount(d.seasons.filter((s) => s.season_number > 0).length) : null].filter(Boolean).join("  ·  ")
    : "";
  /* الجنسيّةُ أوّلاً ثمّ الأنواع (والأنمي لا يكرّر «رسوم متحركة» — D-1504) */
  const genresLine = d ? [...(d.origins ?? []).slice(0, 1), ...(d.anime ? d.genres.filter((g) => g.id !== 16) : d.genres).slice(0, 3).map((g) => g.name)].join("  ·  ") : "";
  const runtime = d ? (d.kind === "tv" ? d.episode_run_time : d.runtime) : null;

  return (
    <View style={{ flex: 1, backgroundColor: tokens.bg }}>
      {/* 🔴 D-1227 — **شجرةٌ واحدةٌ للبذرة وللعمل** (تسجيلُ أحمد: «رمشة إذا دخلت صفحة الفلم»): البطلُ والملصقُ عنصران ثابتان مصدرُهما
          البذرةُ ثمّ العمل، وما يحتاج العملَ يُرسم في مكانه حين يصل — فلا شيءَ يُعاد تركيبه. 🆕 D-1627 — وبلا بذرةٍ أيضاً */}
      {(
        /* 🆕 D-1133 — **شريطُ التبويبات يلتصق** (الابنُ الرابع: البطل · الاسم والأرقام · الأفعال · **التبويبات** · المحتوى).
           🆕 T682 — الشريطُ العلويُّ صار فوق الصفحة لا فوقها خارجها، فالابنُ اللاصقُ يحمل فوقه حاشيةً شفّافةً بارتفاع الشريط وهامشاً
           سالباً بقدرها (`box-none` فلا تحجب اللمس عمّا تحتها): يلتصق حين تبلغ الحاشيةُ أعلى الشاشة، فتقف التبويباتُ تحت الشريط تماماً */
        <Animated.ScrollView
          ref={scrollRef as never}
          /* T728 — المحتوى لا يقصر عن العمود الجانبيّ (موضوعٌ مطلقاً فلا يمدّ التمريرَ بنفسه) */
          contentContainerStyle={{ paddingBottom: insets.bottom + 32, minHeight: sideW && sideH ? sideTop + sideH + insets.bottom + 32 : undefined }}
          showsVerticalScrollIndicator={false}
          stickyHeaderIndices={[3]}
          onLayout={(e) => (viewH.current = e.nativeEvent.layout.height)}
          /* لا `scrollEventThrottle`: مع `stickyHeaderIndices` يفرض RN قيمةَ ١ (حدثٌ لكلّ إطار) — والحسابُ رخيص، والحالتان لا ترسمان
             إلّا حين تتغيّران */
          onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: pullY } } }], { useNativeDriver: true, listener: onScroll as never })}
        >
          {/* البطل — الخلفيّةُ من أعلى الشاشة إلى تحت الملصق، والملصقُ وسطاً */}
          {/* 🆕 D-1506 — الخلفيّةُ داكنةٌ في كلِّ ثيم؛ و🆕 T682 — حجابُها الأسفلُ بلون الصفحة فتذوب فيها (النصُّ صار تحتها على لون الصفحة) */}
          {/* بلا `overflow: hidden`: كان يقصّ ظلَّ الملصق بخطٍّ مستقيم ١٢ نقطةً تحته (مراجعةُ آيفون) — ولا شيءَ في البطل يحتاج القصّ */}
          <View style={{ height: heroH, backgroundColor: "#0b0b0b" }}>
            {/* 🆕 T938 (أحمد ١٢ ديسمبر: «العمل إذا نزلته تحت … يكون نفس البروفايل ما يظهر اللون الأسود فوق») — سحبُ الصفحة لأسفل على آيفون
                يمدّ الخلفيّةَ من حافّتها السفلى بقدر السحب (طريقةُ غلاف الملفّ) فلا يظهر فوقها فراغٌ أسود؛ أندرويد بلا ارتدادٍ فلا يتغيّر */}
            <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: "#0b0b0b", transformOrigin: "bottom", transform: [{ scale: pullY.interpolate({ inputRange: [-heroH, 0], outputRange: [2, 1], extrapolate: "clamp" }) }] }]}>
              {heroBd ? <Image source={{ uri: backdropUrl(heroBd, "w780") ?? undefined }} style={[StyleSheet.absoluteFill, { opacity: 0.7 }]} contentFit="cover" cachePolicy="memory-disk" transition={seed?.backdrop_path === heroBd ? 0 : 200} /> : null}
              {/* ظلٌّ أعلى الصورة تحت الشريط وساعة الجوال (`ListScreen`) — داخل الممدود فيبقى تحت الساعة وقتَ السحب */}
              <Image source={VEIL} style={{ position: "absolute", left: 0, right: 0, top: 0, height: insets.top + 96, opacity: 0.55, transform: [{ rotate: "180deg" }] }} contentFit="fill" />
            </Animated.View>
            {/* آخرُ سطرٍ في صورة الحجاب ٩٠٪ لا ١٠٠٪ — فتحتها شريطٌ صلبٌ بلون الصفحة يُتمّه، وإلّا بقي خطٌّ رماديٌّ فوق الاسم في الثيم الفاتح */}
            <Image source={VEIL} tintColor={tokens.bg} style={{ position: "absolute", left: 0, right: 0, bottom: 10, height: veilH }} contentFit="fill" />
            <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 10, backgroundColor: tokens.bg }} />
            {/* D-1479 — ظلٌّ تحت الملصق كالويب — الظلُّ على غلافٍ لا يقصّ، والقصُّ داخله */}
            <View style={{ position: "absolute", top: posterTop, alignSelf: "center", width: POSTER_W, borderRadius: radius.poster, shadowColor: "#000", shadowOpacity: 0.55, shadowRadius: 22, shadowOffset: { width: 0, height: 18 }, elevation: 12 }}>
              <View style={{ width: POSTER_W, height: POSTER_H, borderRadius: radius.poster, overflow: "hidden", backgroundColor: tokens.surface, borderWidth: 1, borderColor: "rgba(255,255,255,0.18)" }}>
                {heroPoster ? <Image source={{ uri: posterUrl(heroPoster, tablet ? "w500" : "w342") ?? undefined }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" /> : null}
              </View>
            </View>
          </View>

          {/* الاسمُ والتفاصيلُ والأرقام — على لون الصفحة بثيمها. **ابنٌ واحد** ليبقى ترتيبُ الأبناء (التبويباتُ رابعُها — `stickyHeaderIndices`) */}
          <View>
          <View style={{ paddingHorizontal: PAGE_PAD, alignItems: "center" }}>
            {/* خانةٌ بارتفاعٍ ثابت (D-1625): اسمٌ لم يصل لا يطوي السطر، والاسمُ الذي صغر خطُّه يبقى وسطَها */}
            <View style={{ height: 34, justifyContent: "center", alignSelf: "stretch" }}>
              {/* 🆕 T760 (أحمد ٤ ديسمبر «٢ب — اللمس وليس الضغط المطوّل»): لمسةٌ على الاسم تنسخه، باهتزاز النجاح وإشعار «تم نسخ الاسم».
                  والإشعارُ كإشعار «نسخ الرابط» في قائمة المشاركة نفسِها */}
              <Pressable
                disabled={!name}
                onPress={() => {
                  Clipboard.setString(name);
                  /* نسخٌ نجح = «نجاح» (D-1043: الاهتزازان وحدهما — لا اهتزازَ جديد) */
                  haptic.success();
                  setToast({ text: t.titleCopied, tone: "success" });
                }}
                accessibilityRole="button"
                accessibilityHint={t.titleCopyHint}
                hitSlop={6}
                style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
              >
                <Text size={26} weight="700" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.4} style={{ textAlign: "center" }}>{name}</Text>
              </Pressable>
            </View>
            <View style={{ minHeight: 22, marginTop: 4, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, maxWidth: "100%" }}>
              {d ? (
                <>
                  <Text size={14} muted numberOfLines={1} style={{ flexShrink: 1 }}>{meta}</Text>
                  {x?.ratings?.rated ? <AgeMark x={x} /> : null}
                </>
              ) : null}
            </View>
            <View style={{ minHeight: 24, marginTop: 6, justifyContent: "center", alignSelf: "stretch" }}>
              {genresLine ? <Text size={15} weight="700" color={tokens.accent} numberOfLines={1} style={{ textAlign: "center" }}>{genresLine}</Text> : null}
            </View>
          </View>
          {/* صفُّ الأرقام: الحاشيةُ وحدُّ صفّ الأفعال نفساهما (١٦ + ١) فتتوسّط كلُّ خانةٍ زرَّها.
              🆕 T684 (أحمد ١ ديسمبر) — **تحت كلِّ رقمٍ سطرُ وصفٍ محجوزٌ (١٤)** يظهر فيه وصفُ الخانة الملموسة بالأصفر.
              أُخذ من الهامش العلويّ (٣٢ → ٢٤) ومن فراغ الأزرار (١٢ → ٢): صفُّ الأفعال يرتفع ٤ نقاطٍ فقط ولا يقفز حين يظهر الوصف */}
          <StatsRow kind={kind} d={d} x={x} runtime={runtime} srOn={srOn} openPulse={openPulse} />
          </View>
          {/* D-1014 — صفُّ الأفعال الأربعة في إطارٍ واحد (تصميمُ أحمد) بدل أربعة أزرارٍ في صفَّين */}
          {d ? (
          <View style={{ paddingHorizontal: PAGE_PAD, marginTop: 2, paddingBottom: 6, gap: 10 }}>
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
                : movieWatched.isPending || showWatched.isPending || showUnwatched.isPending || howBusy ? "watched"
                : null
              }
              onPress={(k) => {
                /* 🆕 T914 (أحمد ١١ ديسمبر: «لما اضغط على أي واحد منهم يجي إحساس التقييم» — النقرة) — بابُ الاهتزاز الواحد */
                haptic.pick();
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
                else if (howBusy) return;
                else if (done) showUnwatched.mutate();
                else setHowOpen(true);
              }}
              onHoldWatch={d.kind === "tv" ? () => setRedCard(true) : undefined}
              /* 🆕 T988 — ثلاثُ كلمات للمسلسل: «لم أبدأ · أشاهده · شاهدته» */
              progress={d.kind === "tv" ? (d.aired_total > 0 ? Math.min(1, d.me.watched_count / d.aired_total) : 0) : undefined}
              lockedLabel={
                d.kind === "movie" && unreleased && !d.me.watched
                  ? d.release_date ? formatDateShort(d.release_date, t) : t.trailerReleaseSoon
                  : undefined
              }
            />
            </View>
            {/* 🆕 T821 — **«وقفت عند 23:10 · Plex»**: سيرفرُ العضو أرسل أين وقف — للفيلم موضعُه، وللمسلسل آخرُ حلقةٍ وقف فيها
                (موسمُها ورقمُها قبل الساعة). سطرٌ خافتٌ تحت الأفعال: خبرٌ لا زرّ، ويغيب حين لا موضع */}
            {stop ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Icon name="pause" size={14} color={tokens.muted} />
                <Text size={13} muted numberOfLines={1} style={{ flexShrink: 1 }}>{stop}</Text>
              </View>
            ) : null}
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
          <View style={{ paddingHorizontal: PAGE_PAD, marginTop: 2, paddingBottom: 6, gap: 10 }}>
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
          {/* 🆕 T682 — حاشيةٌ شفّافةٌ بارتفاع الشريط العلويّ فوق التبويبات (انظر تعليقَ `ScrollView`) */}
          {/* `pointerEvents` في النمط لا خاصّيّةً: RN ينقل نمطَ الابن اللاصق إلى غلافه هو (`ScrollViewStickyHeader`) ولا ينقل الخاصّيّة —
              فبقي الغلافُ يأكل لمسَ صفّ الأفعال تحته (مراجعتا آيفون وأندرويد) */}
          <View style={{ marginTop: -barH, paddingTop: barH, pointerEvents: "box-none" }} onLayout={tabletUiAllowed() ? (e) => setSideTop(e.nativeEvent.layout.y + barH) : undefined}>
          {/* T728 — في الآيباد أرضيّةُ اللاصق بعرض عمود المحتوى وحدَه: لا تمرّ على العمود الجانبيّ حين تلتصق */}
          <View style={{ backgroundColor: tokens.bg, marginEnd: sideRoom ? sideRoom + PAGE_PAD : 0 }} onLayout={(e) => (stickyH.current = e.nativeEvent.layout.height)}>
          <View style={{ flexDirection: "row", borderBottomWidth: 1, borderBottomColor: tokens.divider, paddingStart: PAGE_PAD, paddingEnd: sideRoom ? 0 : PAGE_PAD, backgroundColor: tokens.bg }}>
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
              <RailEndBleed.Provider value={sideRoom ? 0 : PAGE_PAD}>
                <SectionBar sections={sections} active={activeSec} onPick={jump} />
              </RailEndBleed.Provider>
            </View>
          ) : null}
          </View>
          </View>

          {d ? (
          <RailEndBleed.Provider value={sideRoom ? 0 : PAGE_PAD}>
          <View style={{ paddingStart: PAGE_PAD, paddingEnd: PAGE_PAD + sideRoom, paddingTop: 16, gap: 16 }} onLayout={(e) => (bodyY.current = e.nativeEvent.layout.y)}>
            {tab === "community" ? (
              <CommunityTab key={`${kind}:${id}`} data={community.data} myRating={d.me.rating} onEditReview={editReview} onQuickRate={guest ? undefined : quickRate} locked={unreleased} onOpenPerson={(u) => openProfile(router, u, from)} onOpenTalk={(p) => { const who = profileHandleOf(p); if (who) return openProfile(router, who, from); return openThreadPath(router, p, from) || openWeb("", p); }} onOpenReview={(user) => openThreadPath(router, `/review/${kind}/${id}/${user}`, from)} onLikeReview={likeReview} />
            ) : tab === "episodes" && d.kind === "tv" ? (
              <SeasonAccordion show={d} watched={watchedSet} onError={fail} onSettled={settle} onWholeMarked={offerWhen} pending={guest} from={from} />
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
                      {/* 🆕 T778 — عمودُ قراءةٍ ٧٢٠ على الآيباد: كان سطرُ القصّة يمتدّ إلى ٩٢٤ (مراجعةُ الأحجام) */}
                      <Text size={14} muted autoDir numberOfLines={more ? undefined : 4} style={{ lineHeight: 22, ...(tablet ? { maxWidth: 720 } : null) }}>{d.overview}</Text>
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
                      width={width - PAGE_PAD * 2 - sideRoom}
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
                    <DetailsCard x={x} kind={kind} />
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
          </RailEndBleed.Provider>
          ) : null}
          {/* 🆕 T728 — العمودُ الجانبيّ: آخرُ أبناء التمرير كي لا يتغيّر ترتيبُ اللاصق (`stickyHeaderIndices`)، موضوعٌ بقياس رأس التبويبات
              فيبدأ معها، ويمرّ مع الصفحة. والمحتوى بجانبه لا يقصر عنه (`minHeight`) فلا يُقصّ آخرُه */}
          {sideW && d ? (
            <View
              style={{ position: "absolute", top: sideTop, end: PAGE_PAD, width: sideW, gap: 16, opacity: sideTop ? 1 : 0 }}
              onLayout={(e) => setSideH(e.nativeEvent.layout.height)}
            >
              <WatchCard x={x} />
              {x?.cast.length ? (
                <SideCard>
                  <CastRail x={x} bleed={SIDE_PAD} onPerson={(pid) => router.push({ pathname: "/person/[id]", params: { id: String(pid), from } })} />
                </SideCard>
              ) : null}
              {x && (x.collection || x.related.length) ? (
                <SideCard>
                  <RelatedRails x={x} bleed={SIDE_PAD} onOpen={openTitle} />
                </SideCard>
              ) : null}
            </View>
          ) : null}
        </Animated.ScrollView>
      )}

      {/* 🆕 T682 — **الشريطُ الواحد فوق الخلفيّة** (التصميم ب · شريطُ `ListScreen`): رجوعٌ في البداية؛ وفي الطرف «وين أشاهده» ثمّ ⋯ في
          أقصاه (لقطتُه المعتمدة). شفّافٌ وأبيض فوق الصورة، فإذا صعدت كلُّها صار بلون الصفحة واسمِ العمل. ⋯ معطَّلٌ حتى يصل العمل
          (D-1625) والقائمةُ تنسدل منه (D-1626) */}
      {focused && !solid ? <StatusBar style="light" /> : null}
      {/* `box-none`: سحبٌ يبدأ على أعلى الخلفيّة يحرّك الصفحة (مراجعةُ أندرويد) — الأزرارُ وحدَها تلتقط اللمس */}
      <View pointerEvents="box-none" style={{ position: "absolute", top: 0, left: 0, right: 0, paddingTop: insets.top, backgroundColor: solid ? tokens.bg : "transparent", borderBottomWidth: solid ? 1 : 0, borderBottomColor: tokens.border }}>
        <TopBar
          title={solid ? name : ""}
          onBack={back}
          onBackLong={home}
          backLabel={t.closeLabel}
          color={barInk}
          end={
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              {/* T728 — في الآيباد «أين أشاهده» بطاقةٌ مفتوحةٌ في العمود الجانبيّ، فلا زرَّ لها في الشريط (التصميمُ المعتمد: ⋯ والرجوع وحدَهما) */}
              {sideW ? null : <View style={{ width: 40, height: 40 }}>{x ? <WatchWhere x={x} bar={barInk} /> : null}</View>}
              <Pressable ref={dotsRef} disabled={guest || !d} onPress={() => measureAnchor(dotsRef.current, setMenuOpen)} hitSlop={{ top: 8, bottom: 8 }} accessibilityLabel={t.moreMenuTitle} style={({ pressed }) => ({ width: 40, height: 40, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: DOT_GAP, opacity: guest || !d ? 0.5 : pressed ? 0.7 : 1 })}>
                {[0, 1, 2].map((i) => (
                  <View key={i} style={{ width: DOT, height: DOT, borderRadius: DOT / 2, backgroundColor: barInk }} />
                ))}
              </Pressable>
            </View>
          }
        />
      </View>

      {howOpen && d?.kind === "tv" ? <WatchedHowSheet show={d} watched={watchedSet} onClose={() => setHowOpen(false)} onSave={saveHow} /> : null}
      {askWhen && d && whenReady ? (
        <WhenSheet
          showTmdbId={d.id}
          target={askWhen}
          onClose={closeWhen}
          onDone={whenDone}
        />
      ) : null}
      {reviewOpen && d && !(askWhen && whenReady) && !whenHold ? (
        <ReviewSheet
          /* 🆕 T784 — لوحةٌ فُتحت قبل وصول رأيي (النصّ والصور) تُبنى من جديد حين يصل، فلا يمحو الحفظُ صوراً لم تُحمَّل بعد */
          key={community.data ? "ready" : "wait"}
          initial={{ rating: d.me.rating, review: community.data?.my_review?.review ?? null, has_spoiler: community.data?.my_review?.has_spoiler ?? false, images: community.data?.my_review?.images ?? [] }}
          /* 🆕 T784 — صورُ الرأي (تصميمُ «أ»): خلفيّاتُ العمل وصورُ حلقات مواسمه المبثوثة — والسؤالُ بعد «شاهدته» بلا صور (سؤالٌ سريع) */
          images={reviewOpen === "prompt" ? undefined : { kind, id, seasons: d.kind === "tv" ? d.seasons.filter((s) => s.season_number > 0 && s.aired > 0).map((s) => s.season_number) : [] }}
          head={{ name: d.name, posterPath: d.poster_path, sub: [d.anime ? t.animeBadge : d.kind === "tv" ? t.typeSeries : t.typeMovie, year].filter(Boolean).join(" · ") }}
          liked={x ? { on: !!x.favorite, onToggle: () => favorite.mutate() } : undefined}
          prompt={reviewOpen === "prompt"}
          /* 🆕 T914 (أحمد «١٥ ب»: «للحلقات والأفلام») — الفيلمُ وحدَه هنا؛ المسلسلُ كاملاً بلا شعورٍ ولا شخصيّة */
          extras={kind === "movie" ? { kind: "movie", id, watch: true } : undefined}
          busy={rate.isPending}
          /* 🆕 T925 («س٥١ د») — تاريخُ ما عُلّم للتوّ في الورقة نفسِها: يظهر حين يصل ردُّ «شاهدته» (الحلقاتُ المضافة)، والورقةُ
             الثانية لا تصعد بعدها — إغلاقُ هذه (حفظاً أو تركاً) يُسقط السؤال، فالتاريخُ اليومُ ما لم يُختر غيرُه */
          seasonWhen={reviewOpen === "prompt" && d.kind === "tv" ? { showTmdbId: d.id, target: askWhen, onDone: whenDone } : undefined}
          onClose={() => {
            if (reviewOpen === "prompt") {
              promptClosedAt.current = Date.now();
              setAskWhen(null);
            }
            setReviewOpen(false);
          }}
          /* الإغلاقُ بيد الحفظ الذي طلبه الانبثاق — لا بأيِّ حفظٍ ينتهي وهو مفتوح (مراجعةُ آيفون ٣) */
          onSave={(v) =>
            rate.mutate(v, {
              onSuccess: () => {
                if (reviewOpen === "prompt") {
                  promptClosedAt.current = Date.now();
                  setAskWhen(null);
                }
                setReviewOpen(false);
              },
            })
          }
          onRemove={() => rate.mutate({ rating: null }, { onSuccess: () => setReviewOpen(false) })}
          /* 🆕 T690 — سطرُ مجتمع لوبز بابُ تبويب المراجعات (مكانَ «عرض جميع التقييمات» — أحمد: «موجود في المراجعات») */
          community={x && x.pulse.votes > 0 ? { avg: x.pulse.avg, votes: x.pulse.votes, onOpen: () => { setReviewOpen(false); setTab("community"); /* التبويبُ يتبدّل تحت الطيّة فتبدو اللمسةُ ميتة — ننزل إليه (مراجعتا آيفون وأندرويد) */ scrollRef.current?.scrollTo({ y: Math.max(0, bodyY.current - 8), animated: true }); } } : undefined}
        />
      ) : null}
      {shareOpen && d ? (
        <SharePreview
          title={t.shareLinkLabel}
          formats={[
            { id: "link", label: t.shareLinkCard, ratio: 1200 / 630, variantless: true },
            ...(d.kind === "tv" ? [{ id: "episodes", label: t.shareEpisodesAction }] : []),
          ]}
          variants={d.kind === "tv" && (d.me.episodes_rated ?? 0) >= 1 ? [{ id: "mine", label: t.shareEpisodesMine }, { id: "imdb", label: t.shareEpisodesImdb }] : undefined}
          /* بطاقةُ الرابط هي ما يراه المستلمُ في واتساب وإكس (`/api/og`)، وبطاقةُ الحلقات بمصدرها (`episode-card`) */
          imagePath={(f, v) => (f === "link" ? `/api/og/${kind}/${id}?l=${locale === "en" ? "en" : "ar"}` : `/api/v1/me/episode-card/image?id=${id}${v === "mine" ? "" : "&src=imdb"}`)}
          /* الخطأُ يُكتب في المعاينة نفسِها — `share()` تبلعه إلى إشعارٍ تغطّيه المعاينة (المراجع) */
          onLink={() => shareLink(d.name, `${CONFIG.apiBase}${sharePath}`)}
          dialogTitle={d.name}
          errorText={(st, _f, v) => (st === 409 && v !== "mine" ? t.shareEpisodesNoImdb : null)}
          onClose={() => setShareOpen(false)}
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
            /* 🆕 T923 (أحمد ١١ ديسمبر بلقطةٍ مرقّمة) — الترتيبُ: غلافُ العمل · أرسِله لـ… · مشاركة (T976: صفٌّ واحدٌ يفتح المعاينة)، ثمّ البطاقةُ الحمراء */
            { key: "art", icon: "palette", label: t.artTitle, onPress: () => { setMenuOpen(null); setArt(true); } },
            /* 🆕 11-M · M5 — «أرسِله لـ…» ورقةٌ أصليّة (`SendTitleSheet`) لا بابُ `/people?send=` */
            { key: "send", icon: "send", label: t.shareSendTitle, tone: "accent", onPress: () => { setMenuOpen(null); setSendOpen(true); } },
            /* 🆕 T792 — حُذف «نسخ الرابط» (أحمد ٦ ديسمبر «٢ب»): «مشاركة» تحته تفتح المعاينة (T976)، وورقةُ النظام فيها «نسخ» */
            /* 🆕 T626 (أحمد ٢٩ نوفمبر: «زر المشاركة ليش ما هو شغّال؟») — **المشاركةُ قبل الإغلاق لا بعده**: اللوحُ نافذةٌ (`Modal`)، وإغلاقُه
               ثمّ طلبُ ورقة النظام في اللحظة نفسِها يُرفض في آيفون (لا تُعرض ورقةٌ والنافذةُ تختفي) والرفضُ كان يُبلع. الورقةُ تُعرض فوق اللوح
               ثمّ يُغلق حين تُغلق. والاسمُ «مشاركة الرابط» («١أ»): الفعلُ رابطٌ لا صورةُ بطاقة */
            /* 🆕 T976 — «شارك تقييم الحلقات» و«مشاركة الرابط» صارا صفّاً واحداً «مشاركة» يفتح المعاينة: بطاقةُ الرابط، وللمسلسل
               بطاقةُ الحلقات بـ«تقييمي · تقييم IMDb» فوقها. اللوحُ يُغلق أوّلاً — المعاينةُ شاشةٌ كاملةٌ لا ورقةُ نظام (T626 لا ينطبق) */
            { key: "share", icon: "share", label: t.shareLinkLabel, onPress: () => { setMenuOpen(null); setShareOpen(true); } },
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
        <ArtSheet kind={kind} id={id} current={d.me.art ?? { poster: null, backdrop: null }} onPlus={() => { setArt(false); openWeb("", "/plus"); }} onClose={() => setArt(false)} onUpload={(w, cur) => void artUp.upload(kind, id, w, cur, () => setArt(false))} />
      ) : null}
      {artUp.cropUi}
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
/** T492 — نقاطُ ⋯ مرسومةٌ لا صورة: قطرُ ٤ بخطوة ٨ (🆕 T682 — صارت في الشريط العلويّ بلا مربّع، بلون الشريط) */
const DOT = 4;
const DOT_GAP = 4;

/**
 * 🆕 T684 — **صفُّ الأرقام مكوّناً وحده** كي لا تُعيد لمسةُ خانةٍ ومؤقّتُ وصفها رسمَ الشاشة كلِّها (مراجعةُ أندرويد).
 * أيُّ خانةٍ لُمست ظهر وصفُها تحتها بالأصفر (أحمد ١ ديسمبر)، ويزول وحدَه بعد أربع ثوانٍ أو بلمسةٍ ثانية.
 * والنوعُ من خاصّيّة الشاشة لا من البيانات: الخانةُ الثالثة لا تتبدّل من مدّةٍ إلى حلقاتٍ حين يصل العمل
 */
function StatsRow({ kind, d, x, runtime, srOn, openPulse }: {
  kind: "tv" | "movie";
  d: TitlePayload | undefined;
  x: TitleExtrasPayload | undefined;
  runtime: number | null;
  srOn: boolean;
  openPulse: () => void;
}) {
  const { t, tokens, locale } = useApp();
  const [tip, setTip] = useState<StatKey | null>(null);
  useEffect(() => {
    if (!tip) return;
    const id = setTimeout(() => setTip(null), 4000);
    return () => clearTimeout(id);
  }, [tip]);
  const toggleTip = (k: StatKey) => setTip((cur) => (cur === k ? null : k));
  const eps = d?.kind === "tv" ? d.aired_total : 0;
  /* 🆕 T695 — **مدّةُ الفيلم من السينما.كوم حين لا يعرفها TMDB** (أفلامٌ عربيّةٌ كثيرةٌ بمدّة صفر هناك) */
  const mins = runtime || x?.elcinema?.minutes || null;
  const elc = x?.elcinema?.rating ? x.elcinema : null;
  const openElc = () => {
    if (elc && /^https:\/\/elcinema\.com\//.test(elc.url)) void Linking.openURL(elc.url);
  };
  return (
    <View style={{ flexDirection: "row", marginTop: 24, marginHorizontal: PAGE_PAD + 1 }}>
      {/* 🆕 T695 — **النجمةُ لمسةٌ واحدةٌ تفتح التقييم ولا وصفَ تحتها** (أحمد ٢ ديسمبر بلقطة «☆ قيّمه»: «زر النجمه اي وقت شخص يضغط
          يفتح له التقييم مايحتاج يضغط مرتين و العبارة الي تحت مايحتاج احذفها») — ينقض لمستَي T690: الرقمُ أو «قيّمه» يقول ما هي */}
      <StatCell caption={null} tip={tip} srOn={srOn}
        onPress={!d ? undefined : openPulse}
        label={!d ? undefined : x && x.pulse.votes > 0 ? `${t.statCommunity} ${x.pulse.avg.toFixed(1)} · ${t.rateTitle}` : t.rateTitle}>
        {!d || !x ? (
          /* ما زال يُحمَّل: نجمةٌ باهتةٌ وشرطة — لا دعوةَ «قيّمه» تنقلب رقماً بعد لحظة (مراجعةُ T693) */
          <>
            <Icon name="star" size={18} color={tokens.muted} />
            <Dash />
          </>
        ) : x.pulse.votes > 0 ? (
          <>
            {/* 🆕 T731 — **النجمةُ تقول هل قيّمتَه أنت** (أحمد ٣ ديسمبر بلقطة «★ 9.0»: «إذا العمل أنا ماقيمته تكون نجمة مجوفة»):
                الرقمُ متوسّطُ الناس في الحالين، والامتلاءُ تقييمُك — كدعوة «☆ قيّمه» تحتها بعينها */}
            <Icon name={d.me.rating != null ? "star-filled" : "star"} size={18} color={STAR} />
            <Text size={21} weight="700" color={tokens.accent} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={styles.num}>{x.pulse.avg.toFixed(1)}</Text>
          </>
        ) : (
          /* 🆕 T693 — **بلا تقييمٍ بعد: «☆ قيّمه» بلون التمييز** (أحمد ٢ ديسمبر بلقطة IMDb «☆ Rate»: «والنجمة مثل كذا») — دعوةٌ
             تُقرأ لا نجمةٌ وحيدة. ومن قيّم وحده (ولم يصل العدُّ إلى النبض بعد) يرى نجمتَه ممتلئة */
          <>
            <Icon name={d.me.rating != null ? "star-filled" : "star"} size={18} color={STAR} />
            <Text size={16} weight="700" color={tokens.accent} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} maxFontSizeMultiplier={1} style={{ flexShrink: 1 }}>
              {d.me.rating != null ? t.myRatingRow : t.rateItRow}
            </Text>
          </>
        )}
      </StatCell>
      <StatCell caption={t.statViewers} tip={tip} k="viewers" srOn={srOn} onTip={toggleTip}
        label={x?.pulse.viewers ? t.heroViewersA11y(num(x.pulse.viewers, locale)) : `${t.statViewers}: ${t.statNone}`}>
        <Icon name="eye" size={18} color={tokens.muted} />
        {x?.pulse.viewers ? (
          <Text size={21} weight="700" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={[styles.num, { flexShrink: 1 }]}>{num(x.pulse.viewers, locale)}</Text>
        ) : (
          <Dash />
        )}
      </StatCell>
      {/* 🆕 T684 — **المسلسلُ يعرض عددَ حلقاته المعروضة** بدل المدّة (أحمد «أيقونة فقط»)، والفيلمُ مدّتَه و«د» باقية («٤ يبقى»).
          العددُ `aired_total` — نفسُ عدد شريحة «N حلقة» وحساب «أكملته»، فلا يختلف رقمان في صفحةٍ واحدة */}
      {kind === "tv" ? (
        <StatCell caption={t.statEpisodes} tip={tip} k="episodes" srOn={srOn} onTip={toggleTip}
          label={eps > 0 ? t.heroEpisodesA11y(num(eps, locale)) : `${t.statEpisodes}: ${t.statNone}`}>
          {/* أيقونةُ التشغيل لا التلفاز: التلفازُ زرُّ «أين أشاهده» في الشريط العلويّ نفسِه (أحمد «ب») */}
          <Icon name="play" size={18} color={tokens.muted} />
          {eps > 0 ? (
            <Text size={21} weight="700" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={[styles.num, { flexShrink: 1 }]}>{num(eps, locale)}</Text>
          ) : (
            <Dash />
          )}
        </StatCell>
      ) : (
        <StatCell caption={t.statRuntime} tip={tip} k="runtime" srOn={srOn} onTip={toggleTip}
          label={mins ? t.heroRuntimeA11y(num(mins, locale)) : `${t.statRuntime}: ${t.statNone}`}>
          <Icon name="clock" size={18} color={tokens.muted} />
          {mins ? (
            <>
              <Text size={21} weight="700" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={[styles.num, { flexShrink: 1 }]}>{num(mins, locale)}</Text>
              <Text size={13} muted>{locale === "en" ? "min" : "د"}</Text>
            </>
          ) : (
            <Dash />
          )}
        </StatCell>
      )}
      {x?.ratings?.imdb ? (
        <StatCell caption={t.statImdb} tip={tip} k="imdb" srOn={srOn} onTip={toggleTip} label={`IMDb ${x.ratings.imdb}`}>
          {/* D-1479 — شارةُ IMDb الصفراء بخطٍّ أسود */}
          <View style={{ backgroundColor: "#F5C518", borderRadius: 5, paddingHorizontal: 5, paddingVertical: 1 }}>
            <Text size={12} weight="800" color="#000" maxFontSizeMultiplier={1}>IMDb</Text>
          </View>
          <Text size={21} weight="700" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={[styles.num, { flexShrink: 1 }]}>{x.ratings.imdb}</Text>
        </StatCell>
      ) : elc ? (
        /* 🆕 T695 — **تقييمُ السينما.كوم قبل TMDB** (أحمد ٢ ديسمبر «١ ج»: «قسمة العدل» 6.9 هناك وصوتان في TMDB) — للعربيّ
           يُعرف رقمُه هناك لا هنا. **باسمهم دائماً، واللمسةُ الثانيةُ تفتح صفحةَ العمل عندهم** (كالنجمة: الأولى وصفٌ) */
        <StatCell caption={t.statImdb} tip={tip} k="elcinema" srOn={srOn}
          onPress={srOn ? openElc : () => (tip === "elcinema" ? (setTip(null), openElc()) : setTip("elcinema"))}
          label={t.heroElcinemaA11y(elc.rating!)}>
          <ElcinemaBadge />
          <Text size={21} weight="700" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={[styles.num, { flexShrink: 1 }]}>{elc.rating}</Text>
        </StatCell>
      ) : x?.ratings?.tmdb ? (
        /* 🆕 T684 — **بديلُ TMDB حين يُتيقَّن غيابُ IMDb** (أحمد «٢ب»؛ شرطُ الخادم D-172 وعشرون صوتاً) — بشارة TMDB
           بألوانها كالويب (`TmdbMark`): الشكلُ نفسُه والألوانُ مختلفة، والوصفُ تحته يسمّي المصدر */
        <StatCell caption={t.statTmdb} tip={tip} k="tmdb" srOn={srOn} onTip={toggleTip} label={t.heroTmdbA11y(x.ratings.tmdb)}>
          <TmdbBadge />
          <Text size={21} weight="700" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={[styles.num, { flexShrink: 1 }]}>{x.ratings.tmdb}</Text>
        </StatCell>
      ) : (
        /* 🆕 T693 — **ولا تقييمَ عالميّاً: الشارةُ مفرّغةً وشرطة** (لقطةُ أحمد) — الخانةُ في مكانها لا فراغ */
        <StatCell caption={t.statImdb} tip={tip} k="imdb" srOn={srOn} onTip={toggleTip} label={`IMDb: ${t.statNone}`}>
          <View style={{ borderWidth: 1, borderColor: tokens.muted, borderRadius: 5, paddingHorizontal: 4, paddingVertical: 0 }}>
            <Text size={12} weight="800" muted maxFontSizeMultiplier={1}>IMDb</Text>
          </View>
          <Dash />
        </StatCell>
      )}
    </View>
  );
}

/**
 * 🆕 T693 — **الشرطةُ مكانَ رقمٍ غائب** (أحمد ٢ ديسمبر: «هذي لا تكون فاضي حط العلامات و شرطه عادي» — «١أ» في الخانات كلِّها):
 * خطٌّ قصيرٌ باهتٌ بارتفاع الرقم — الصفُّ ثابتُ الخانات من عملٍ لآخر، والفراغُ كان يُقرأ خللاً.
 */
function Dash() {
  const { tokens } = useApp();
  return <View accessibilityElementsHidden importantForAccessibility="no" style={{ width: 18, height: 3, borderRadius: 2, backgroundColor: tokens.muted, opacity: 0.8 }} />;
}

type StatKey = "community" | "viewers" | "episodes" | "runtime" | "imdb" | "elcinema" | "tmdb";

/**
 * 🆕 T684 — **خانةٌ من صفّ الأرقام**: الرقمُ في سطرٍ بارتفاع ٣٢، وتحته سطرُ وصفٍ **محجوزٌ دائماً** (١٤) يظهر فيه
 * وصفُها بالأصفر حين تُلمس (أحمد ١ ديسمبر) — محجوزٌ كي لا يقفز صفُّ الأفعال تحته. ليست زرّاً ثانياً في النظام:
 * تخطيطُ خانةٍ واحدةٍ في هذا الصفّ وحدَه. مع قارئ الشاشة لا يُرسم الوصف — `label` يقوله كاملاً
 */
function StatCell({ children, caption, tip, k, srOn = false, onTip, onPress, label }: {
  children: React.ReactNode;
  caption: string | null;
  tip: StatKey | null;
  k?: StatKey;
  srOn?: boolean;
  onTip?: (k: StatKey) => void;
  onPress?: () => void;
  label?: string;
}) {
  const { tokens } = useApp();
  /* سطرُ الوصف يتّسع بمقياس خطّ التطبيق نفسِه، ولا يكبر بمقياس النظام فوقه (`maxFontSizeMultiplier` ١): ١٤ نقطةً
     ثابتةً مع خطٍّ مضاعَفٍ كانت تُفيض على إطار الأزرار تحتها (مراجعةُ آيفون) */
  /* 🆕 T778 — على الآيباد الوصفُ ١٤ بسلّم الخطّ فخانتُه ١٦ (كانت ١٤ فيُفيض على الأزرار تحتها — مراجعةُ الوكيل) */
  const tabUI = useTabletUI();
  const capH = Math.ceil((tabUI ? 16 : 14) * useFontScale());
  const shown = !!k && tip === k && !!caption && !srOn;
  /* مع قارئ الشاشة لا لمسةَ وصفٍ («انقر مرّتين» بلا أثر)؛ والخانةُ بلا لمسةٍ عنصرٌ مقروءٌ لا زرٌّ «معطَّل» (مراجعةُ أندرويد) */
  const press = onPress ?? (k && onTip && !srOn ? () => onTip(k) : undefined);
  const cap = (
    <View style={{ height: capH, alignSelf: "stretch", justifyContent: "center" }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {shown ? (
        <Text size={12} weight="700" color={tokens.accent} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1} style={{ textAlign: "center" }}>
          {caption}
        </Text>
      ) : null}
    </View>
  );
  const top = <View style={{ height: 32, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, maxWidth: "100%" }}>{children}</View>;
  if (!press) {
    return (
      <View accessible={!!label} accessibilityLabel={label} style={{ flex: 1, alignItems: "center" }}>
        {top}
        {cap}
      </View>
    );
  }
  return (
    <Pressable
      onPress={press}
      hitSlop={6}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={label}
      style={({ pressed }) => ({ flex: 1, alignItems: "center", opacity: pressed ? 0.7 : 1 })}
    >
      {top}
      {cap}
    </Pressable>
  );
}

/**
 * 🆕 T695 — **شارةُ السينما.كوم**: اسمُهم اللاتينيُّ بالأبيض على رماديِّ شريطهم (`#555`) — الشكلُ شكلُ أختيها (IMDb · TMDB)
 * والألوانُ ألوانُ الموقع لا الثيم، فتُقرأ مصدراً ثالثاً لا نسخةً منهما. ثابتةُ المقاس مع الخطّ الكبير (`maxFontSizeMultiplier` ١)
 */
function ElcinemaBadge() {
  return (
    <View style={{ backgroundColor: "#555555", borderRadius: 5, paddingHorizontal: 5, paddingVertical: 1 }}>
      <Text size={12} weight="800" color="#FFFFFF" maxFontSizeMultiplier={1}>elCinema</Text>
    </View>
  );
}

/** 🆕 T684 — شارةُ TMDB بألوان العلامة كالويب (`TmdbMark`: `#0D253F` على تدرّج `#90CEA1→#01B4E4`) لا ألوانِ الثيم — كشارة IMDb */
function TmdbBadge() {
  return (
    <View style={{ borderRadius: 5, overflow: "hidden", paddingHorizontal: 5, paddingVertical: 1 }}>
      <Svg style={StyleSheet.absoluteFill} preserveAspectRatio="none" viewBox="0 0 1 1">
        <Defs>
          <SvgGradient id="tmdb" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#90CEA1" />
            <Stop offset="1" stopColor="#01B4E4" />
          </SvgGradient>
        </Defs>
        <Rect x="0" y="0" width="1" height="1" fill="url(#tmdb)" />
      </Svg>
      <Text size={12} weight="800" color="#0D253F">TMDB</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  /* 🆕 T682 — أرقامُ صفّ الأرقام بعرضٍ ثابت للخانة الرقميّة: «8.8» و«9.5» يأخذان العرضَ نفسَه فلا تتراقص الخانةُ حين يتغيّر الرقم */
  /* 🆕 T694 — **الرقمُ على منتصف أيقونته** (لقطةُ أحمد ٢ ديسمبر على أندرويد: الأرقامُ الأربعة أعلى من أيقوناتها بنحو نقطتين — مقيسةٌ
     ٥ بكسلات على شاشةٍ بكثافة ٢٫٦): أرقامُ Poppins اللاتينيّة يرسمها أندرويد بفراغٍ زائدٍ تحتها فيرتفع الحرفُ عن منتصف سطره. إزاحةٌ
     في الرسم لا في التخطيط فلا يتحرّك الصفُّ ولا ما تحته؛ والآيفونُ كما هو (أحمد: «الآيفون أعتقد ممتاز») */
  num: { fontVariant: ["tabular-nums"], ...(Platform.OS === "android" ? { transform: [{ translateY: 2 }] } : null) },
});
