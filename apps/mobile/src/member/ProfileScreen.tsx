import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useReducer } from "react";
import { ActivityIndicator, Animated, BackHandler, FlatList, I18nManager, PixelRatio, Platform, Pressable, RefreshControl, ScrollView, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance, type ViewInstance } from "react-native";
import { ReadingRow } from "../ReadingRow";
import { PhotoViewer } from "../messages/PhotoViewer";
import { railGrow, useRtlRailPin } from "../rtlRailPin";
import { PersonaAltButton } from "../title/TitleCommunity";
import { TabSlide, tabSwipeBlocksPress, useTabAim } from "../TabSlide";
import { useTabTrack } from "../TabUnderline";
import { FOLLOW_REQUESTS_KEY, prefetchFollows } from "./FollowsScreen";
import { themeById, themeScheme } from "@/core/themes";
import { nameIsRtl } from "../nameDir";
import { Image } from "expo-image";
import { useFocusEffect, useNavigation, useNavigationContainerRef, useRouter } from "expo-router";
import { memberHarvestKey, openStats } from "../statsDoor";
import type { MemberHarvestPayload } from "@/core/contracts/report";
import { useSafeAreaFrame, useSafeAreaInsets } from "react-native-safe-area-context";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, api, write } from "../api";
import type { FriendsPayload, UiStateBody } from "../contracts";
import { StatusPill } from "../settings/ui";
import { afterPaint, mark } from "../perfMarks";
import { ThemeScope, useApp } from "../state";
import { PosterFxScope } from "../posterFx";
import { LoopzAccountScreen } from "./LoopzAccount";
import { LOOPZ_USERNAME } from "@/core/loopz";
import { listCardOf } from "./profileListCard";
import { ArtSheet, useArtUpload } from "../title/ArtSheet";
import { BackChevron, Button, PageWash, Text, Toast, toastReducer, TextInput } from "../ui";
import { Icon, iconOr } from "../icons";
import { radius, statusBarStyleOf } from "../theme";
import { StatusBar } from "expo-status-bar";
import { CONFIG } from "../config";
import { shortPath } from "@/core/shareLink";
import { haptic } from "../haptics";
import { shell, type NativeRoot } from "../shell";
import { stackAboveRoots } from "../nativeStack";
import { usePullRefresh } from "../pullRefresh";
import { IdentityBadges, NameRow, XMark, identityFlags } from "../IdentityBadges";
import { COVER_VEIL, CoverArt, HomeCover, StatsCard, coverFadeSpan, type StatCell } from "../home/HomeHeader";
import { PosterCard, type CardItem } from "../library/PosterCard";
import { ListCard, PlayPill, useListCardW } from "../library/ListCard";
import { ReorderSheet } from "../library/ReorderSheet";
import { Sheet } from "../library/Sheet";
import { DropMenu, measureAnchor, type Anchor } from "../library/HoldMenu";
import { openProfile } from "./open";
import { completeProfile, fetchProfile, headMemo, profileKey, rememberHead } from "./profileData";
import { ActivityList } from "./ActivityList";
import { afterInteractions } from "../afterInteractions";
import { GradesChart, gradeRowsQuery, gradesKey, patchGradeRows, useGradeBins, useGradeRows } from "./GradesChart";
import { HIST_MIN, PROFILE_RATINGS_CAP, gradeCountsOf, gradeHistogram, gradeIsLocal, ratingsFloor, splitReviews } from "@/core/profileReviews";
import { displayNameOf } from "@/core/people";
import { compactNum, num } from "@/core/i18n";
import { countNoun } from "@/core/countNoun";
import { KIND_SECTIONS, PROFILE_NUDGE_HINT, PROFILE_SECTIONS, profileSectionMeta, profileTabMeta, sectionKeyOf, type ProfileKind } from "@/core/profilePrefs";
import { profileUrl } from "@/core/media";
import { browseGenreName, groupByGenre } from "@/core/browse";
import { activityCaption, marksOf, topGenres, type TitleMark } from "@/core/profileKinds";
import Svg, { Path, Polygon } from "react-native-svg";
import type {
  ProfileActivity,
  ProfileList,
  ProfilePayload,
  ProfileReview,
  ProfileSectionKey,
  ProfileShow,
  ProfileTabKey,
  ProfileTitle,
} from "@/core/contracts/profile";
import type { FollowUserResult, LikeBody } from "@/core/communityActs";
import { REPORT_REASON_MAX, type ProfileReportBody, type ProfileSavedListsBody, type ProfileSectionOrderBody } from "@/core/contracts/profile";
import type { ListReorderBody, QueueItem } from "@/core/contracts/library";
import { SYSTEM_FONT_CAP } from "../fontScale";
import { usePosterSizes } from "../posterSizes";
import { useHomeDoor } from "../homeDoor";
import { avatarSource } from "../avatarSource";
import { shareLink } from "../shareSheet";
import { PROFILE_COVER_MAX, profileCoverMax, profileCoverRatio, tp, useTabletUI } from "../layout";

/**
 * ====== ملفُّ الشخص أصليّاً — Phase 11-N · N1 (٢٩ سبتمبر ٢٠٢٦) ======
 *
 * **قرارُ أحمد: «ابدا خطة ملف الشخص اصلية»** — كان أكثرَ بابٍ ويبيٍّ يُضغط في التطبيق (كلُّ صورة شخص). **الحمولةُ ما تقرؤه
 * صفحةُ `/u/{username}` حرفاً** (`GET /api/v1/profile/{username}` فوق `lib/profileCore.ts` — N0)، **والشاشةُ ترسم ولا تصوغ**.
 *
 * 🔑 **الرأسُ رأسُ الرئيسيّة** كما في الويب («صفحة المستخدم بهيئة الرئيسية نفسها»): الغلافُ (`HomeCover`) · الصورةُ والاسمُ
 * والشارات · صفُّ «متابِع/يتابع» · بطاقةُ الأرقام (`StatsCard` — مكوّنٌ واحدٌ للاثنين). **مكانُ أدوات المالك زرُّ المتابعة.**
 * 🔑 **التبويباتُ الخمسة بترتيب صاحبها وما أخفاه** (من الخادم) — **بالضغط كما في الويب** (`PageTabs` روابطُ لا سحب)، والشريطُ
 * يلتصق أعلى الشاشة عند التمرير.
 * 🔑 **حجمُ الملصق حجمُ القارئ** (قرارُ أحمد ٢٩ سبتمبر: «بحجمك انت») — `viewer.density`؛ الترتيبُ والإخفاءُ لصاحب الملفّ.
 * 🔑 **لا ويبَ إلّا ما لم يُنقل**: الأعمالُ والقوائمُ وملفّاتُ الناس أصليّة؛ «الإحصاءات» بابٌ ويبيٌّ حتى N4 — يظهر فوق الشاشة
 * طبقةً (K3b) فتبقى هذه تحتها كما تُركت.
 * ⏭️ **N2**: قائمةُ ⋯ (رسالة · بلاغ · حظر) وقلوبُ المراجعات وردودُها · **N3**: أدواتُ المالك (الترتيب · راية المحفوظات).
 *
 * 🆕 **N3 — أدواتُ صاحب الملفّ** (ما يرسمه الويبُ لـ`isMe` حرفاً، بلا شكلٍ جديد):
 * - **مقبضُ الترتيب** على عنوان كلِّ صفٍّ فيه عملان فأكثر — صفوفُ «المفضّلة» (`FavoritesRail`: قائمةٌ حقيقيّة ⇐
 *   `POST /api/v1/lists/reorder`، والدمجُ في خانات النوع نفسِه — D-567) · وأقسامُ «نظرة عامّة» الخمسة (`SectionReorderButton`
 *   ⇐ `profile_prefs.sectionOrder` — D-581). **ورقةُ `ReorderSheet` نفسُها** التي ترتّب طوابيرَ الرئيسيّة والقائمة.
 * - **رايةُ «القوائم المحفوظة»** On/Off على عنوان قسمها في «قوائم» (`SavedListsToggle` — D-594؛ من البلس — D-791).
 * - **ما أخفيتَه تراه أنت وحدك** في «نظرة عامّة» (D-152) · **وبابُ «التخصيص»** حين تُطفأ التبويباتُ كلُّها (D-672).
 * - **صورتي تفتح «تعديل الملفّ»** الأصليّة (D-571) · **و«الإحصاءات» صفحتي أنا** (`/stats` — D-650).
 * الترتيبُ يُرسم فوراً في الكاش (نهجُ D-1094) ثمّ يُكتب؛ الفشلُ يعيد الجلبَ ويقول سببه (D-1179).
 */
const HEADER_H = 56;
/**
 * 🆕 D-1427 — **رأسُ الملفّ الجديد** (أحمد ١٦ أكتوبر بأربع لقطات: «كبّر الصورة ونزّلهم تحت بحيث يوضح الهيدر … خلّ الفريز
 * إلى الكارد»، ثمّ صحّح بلقطة: «الكارد يختفي، أهمّ شي الصورة والبايو ما تختفي»).
 * الصورةُ ٨٤ لا ٦٠، ونزلت (T629: مركزُها على آخر الغلاف — `drop`) فصار الغلافُ يُرى فوقها كاملاً ومركزُها على حدّ ذوبانه — فالاسمُ والنبذةُ على خلفيّة الصفحة.
 * عند التمرير تصغر إلى `AV_MIN` ويصعد الفراغُ فوقها، وتبقى هي والاسمُ والنبذةُ ثابتةً، وما تحتها (الحقائقُ وبطاقةُ الأرقام)
 * ينزلق تحتها حتى تلتصق التبويباتُ أسفلَها. كلُّه تحويلاتٌ (`transform`) لا تغييرُ مقاسات — فلا يُعاد التخطيطُ مع كلِّ إطار.
 */
/** 🆕 T712 — حيث يبلغ تدرّجُ السمة الشفافية (٪ من ارتفاع الإطار) — `washCss` في النواة: الشريطُ ثمّ الشفّافُ عند ٦٥٪ */
const WASH_REACH = 65;
const hexRgb = (hex: string): [number, number, number] | null => {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
/** مزجُ لونين `#rrggbb` بنسبة `k` (٠ = الأوّل) — وما ليس بهذا الشكل يُعاد الأوّلُ كما هو */
const mixHex = (a: string, b: string, k: number): string => {
  const x = hexRgb(a);
  const y = hexRgb(b);
  if (!x || !y) return a;
  const c = (i: number) => Math.round(x[i] + (y[i] - x[i]) * k).toString(16).padStart(2, "0");
  return `#${c(0)}${c(1)}${c(2)}`;
};
/* 🆕 T732 — على الآيباد الصورةُ ١١٢ والاسمُ ٢٦ والنبذةُ ١٥ بعرضٍ أقصاه ٦٨٠ («ملفّك» المعتمد في الاستوديو) — والجوالُ كما هو */
const AV_MAX = tp(84, 112);
const NAME_SIZE = tp(20, 26);
/* ↪️ T778 — ١٣ في الجهازين: سلّمُ الآيباد في `Text` يجعله ١٥ كما كان */
const BIO_SIZE = 13;
const BIO_MAX_W = tp<number | undefined>(undefined, 680);
const AV_MIN = 40;
/** بلا غلاف لا شيءَ يُكشف فوق الصورة: تنزل قليلاً عن شريط الأزرار فقط */
const AV_DROP_BARE = 8;
/** 🆕 T629 — أقصى نزولٍ للصورة تحت الغلاف: الهاتفُ بين ٨ و٥٠، وما فوقه لوحٌ عريض */
const AV_DROP_MAX = 96;
/** D-1431 — طولُ ذوبان الغلاف في الرأس المطويّ: يمرّ خلف الصورة والاسم ويصير أسودَ قبل النبذة */
const VEIL_FADE = 48;
/** انزياحُ مركز الصورة لتصغر من ركنها: نصفُ ما نقص من قطرها */
const AV_SHIFT = (AV_MAX - AV_MIN) / 2;
/** 🆕 T627 — بُعدُ الأيقونتين و«يتابعك» عن حافّة الصورة، مقيساً إلى الرسم لا إلى خانة اللمس (أحمد ٢٩ نوفمبر: «بعّدها شوي عن الصورة،
 *  قريبة مرّة») — ٢٠ كما في التصميم المعتمد. 🆕 T630 — ٣٢ (أحمد ٢٩ نوفمبر بعد رؤيتها: «ابعد شوي عن مكانها الحالي»، لا على الحافّة) */
const SIDE_GAP = 32;
/** نسبةُ الطيّ التي يغيب عندها سطرُ الأعداد */
const COUNTS_FADE = 0.3;
/** 🆕 T741 — أقصى ما يُمدّ به الغلافُ عند السحب على الآيفون (نقاط) — بعده يبقى على أكبره */
const PULL_MAX = 400;
/**
 * 🆕 D-1607 — **الاسمُ يتوسّط ارتفاعَ الصورة** (أحمد ٣٠ أكتوبر بلقطتين ومربّعاتٍ زرقاء: «الاسم و الي معه خلها يتوسط ارتفاع الصوره»)
 * — كان على نصفها السفليّ (D-1427). فصار نصفُه الأعلى على الغلاف، والغلافُ يمتدّ تحته `COVER_BELOW` من مركز الصورة ويذوب على
 * `COVER_FADE`: «تظليلٌ متوسّط تقدر تقرا وتشوف الغلاف، بحيث ما يتسرّب في قصّة» (أحمد). في النهاريّ يبدأ الذوبانُ من تحت شريط الأزرار
 * (`COVER_FADE_LIGHT`) — فالنصُّ الداكنُ يقف على لون الصفحة الفاتح أكثرَ من الصورة (درسُ D-1427: الأبيضُ كان يضيع في «النهاري»).
 * ⚖️ T492 — **طولُ الغلاف صار من نسبته** (`COVER_RATIO`) لا من موضع الاسم (`COVER_BELOW` حُذف): صندوقُ التعديل وصندوقُ الملفّ واحد.
 */
const COVER_FADE = 100;
/** 🆕 D-1607b — طولُ التدرّج الذي يسبق لونَ الصفحة فوق الطبقة السفلى في الطيّ */
const UNDER_FADE = 72;
/* 🆕 T727 — حشوةُ الصفحة ٣٦ على الآيباد (المرحلة الثالثة: الصفحاتُ الداخليّة)، والجوالُ ١٦ كما هو */
const PAGE_PAD = tp(16, 36);
/* T637 — دفعةُ شبكة «التقييمات» */
const GRID_PAGE = 60;
/* 🆕 T687 («٤ب») — ملصقاتُ صفّ «التقييمات» في تبويب المراجعات قبل «الكل» */
const RATED_RAIL = 20;
const GAP = 10;


/* 🆕 D-1238 — المفتاحُ في `profileData.ts` (الرئيسيّةُ تسخّن به ملفَّ صاحبها)؛ يُعاد تصديرُه لمن يستورده من هنا */
export { profileKey };

type Grid = "shows" | "movies" | "anime";

/* 🆕 T636 — تبويبُ المراجعات أمامه الآن (أو يتّجه إليه)؟ سياقٌ لا خاصّيّة: الألواحُ تُبنى مرّةً (`panes`، N3-fix2) فلا يُعاد بناؤها
   مع كلِّ تبديل، ويستمع إليه `ReviewsPane` وحدَه */
const ReviewsLive = createContext(false);

/**
 * 🆕 T690 — **الملفُّ بثيم صاحبه وفلاتر ملصقاته** (أحمد ٢ ديسمبر «٣أ حتى ثيم الحساب يراه من يزور حسابه»): الغلافُ يقرأ
 * الحمولةَ من الكاش نفسِه (مراقبٌ بلا جلب) ويلفّ الشاشةَ بسياقين — `ThemeScope` لملفّ غيري، و`PosterFxScope` لكلّ ملفّ.
 * وحسابُ لوبز صفحتُه الخاصّة (`LoopzAccountScreen` — التصميم «د»).
 */
export function ProfileScreen({ username, from }: { username: string; from: NativeRoot | "web" }) {
  const key = useMemo(() => profileKey(username), [username]);
  const { data } = useQuery({ queryKey: key, queryFn: () => fetchProfile(username), staleTime: 60_000, enabled: false });
  const animeIds = useMemo(() => (data ? [...data.overview.anime, ...data.favorites.anime].map((x) => x.tmdb_id) : []), [data]);
  const ownTheme = data && !data.viewer.is_me && data.person.theme ? data.person.theme : null;
  /* شريطُ الحالة بلون صاحب الملفّ والملفُّ في الواجهة وحده — شاشةٌ تُدفع فوقه لا ترثه (مراجعتا آيفون وأندرويد؛ وصفةُ `TitleScreen`) */
  const [focused, setFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  if (username.replace(/^@/, "").toLowerCase() === LOOPZ_USERNAME) return <LoopzAccountScreen username={username} from={from} />;
  return (
    <ThemeScope themeId={data && !data.viewer.is_me ? data.person.theme : null}>
      {/* شريطُ الحالة بلون ثيم صاحب الملفّ (فاتحٌ على أرضٍ فاتحة) — ويعود لثيمك حين تغادر (مكدّسُ `StatusBar`) */}
      {ownTheme && focused ? <StatusBar style={statusBarStyleOf(ownTheme)} /> : null}
      <PosterFxScope fx={data?.poster_fx} animeIds={animeIds}>
        <ProfileInner username={username} from={from} />
      </PosterFxScope>
    </ThemeScope>
  );
}

function ProfileInner({ username, from }: { username: string; from: NativeRoot | "web" }) {
  const { t, tokens, locale, themeId } = useApp();
  const router = useRouter();
  const nav = useNavigationContainerRef();
  const qc = useQueryClient();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  /* 🆕 N3-fix2 — مفتاحٌ ثابتُ الهويّة: كان مصفوفةً جديدةً كلَّ رسمة فيُبطل كلَّ `useCallback`/`useMemo` يعتمد عليه */
  const key = useMemo(() => profileKey(username), [username]);

  const q = useQuery({
    queryKey: key,
    queryFn: () => fetchProfile(username),
    staleTime: 60_000,
  });
  const d = q.data ?? null;

  /* `profile.open`: من التركيب إلى أوّل رسمٍ فيه حمولة — `cached` يفصل الكاشَ عن الشبكة (نهجُ «المجتمع») */
  const [cachedAtMount] = useState(() => !!qc.getQueryData(key));
  const openMark = useRef<{ t0: number } | null>({ t0: performance.now() });
  const alive = useRef(true);
  useEffect(() => () => void (alive.current = false), []);
  useLayoutEffect(() => {
    if (!d || !openMark.current) return;
    const { t0 } = openMark.current;
    openMark.current = null;
    /* شاشةٌ أُغلقت قبل الإطارين لا تكتب شيئاً */
    afterPaint(() => {
      if (alive.current) mark("profile.open", performance.now() - t0, { cached: cachedAtMount ? 1 : 0 });
    });
  }, [d, cachedAtMount]);

  /* 🆕 T663 — **الحمولةُ الأولى خفيفة، وتتمّتُها تُطلب بعد أوّل رسمٍ بها** (`profileData.fetchProfile`): الرأسُ والتبويبُ
     الأوّل يُرسمان فوراً، وألواحُ النشاط والمراجعات تصل بعدها بطلبٍ ثانٍ — قبل أن يصلها الإصبعُ في الغالب. والضغطُ على
     تبويبٍ يطلبها فوراً إن لم تكن بدأت (`needRest`؛ الطلبُ واحدٌ مهما تعدّد مناديه). */
  const isLight = !!d?.partial;
  /* تتمّةٌ تعذّرت ثلاثاً (لا شبكة · حدُّ المعدّل): اللوحُ يقول ذلك ويعرض «حاول مجدداً» — لا دوّاراً بلا نهاية */
  const [restFailed, setRestFailed] = useState(false);
  const needRest = useCallback(() => {
    setRestFailed(false);
    void completeProfile(username).then((ok) => {
      if (!ok && alive.current) setRestFailed(true);
    });
  }, [username]);
  /* `dataUpdatedAt`: كلُّ حمولةٍ خفيفةٍ جديدة (سحبُ التحديث بعد تعذّر) تطلب تتمّتَها من جديد */
  const lightAt = isLight ? q.dataUpdatedAt : 0;
  useEffect(() => {
    if (!lightAt) return;
    const idle = afterInteractions(needRest);
    return () => idle.cancel();
  }, [lightAt, needRest]);

  const [tab, setTab] = useState<ProfileTabKey | null>(null);
  /* 🆕 T892 — `tab_keys` التبويباتُ كلُّها (والأنواعُ منها)؛ `tabs` القديمةُ وحدَها لخادمٍ أقدم */
  const shown = useMemo(() => d?.tab_keys ?? d?.tabs ?? [], [d?.tab_keys, d?.tabs]);
  const active: ProfileTabKey | null = tab && shown.includes(tab) ? tab : (shown[0] ?? null);
  /* 🗑️ T631 — ورقةُ المتابعين (D-1325) وإعادتُها بموضعها ذهبتا: الرقمُ يفتح صفحةً كاملة (`/follows`) يعود إليها الرجوعُ بنفسه */
  const afterBack = useAfterBack();
  const [grid, setGrid] = useState<Grid | null>(null);
  /* 🆕 T602 (تسجيلُ أحمد ٢٧ نوفمبر: «اختار فلم … ثم اطلع يطلعني للبروفايل مو صفحة الافلام») — **ورقةُ الأفلام والمسلسلات
     والأنمي تعود حيث كانت**، بوصفة ورقة المتابعين (D-1325) حرفاً: الورقةُ `Modal` تُغلق عند فتح العمل، فيُحفظ نوعُها وموضعُ
     تمريرها، وحين يعود التركيزُ إلى الملف تُفتح عليهما بعد حركة الرجوع */
  const gridBack = useRef<{ which: Grid; y: number } | null>(null);
  const [gridY, setGridY] = useState(0);
  useFocusEffect(
    useCallback(() => {
      const keep = gridBack.current;
      if (!keep) return;
      gridBack.current = null;
      return afterBack(() => {
        setGridY(keep.y);
        setGrid(keep.which);
      });
    }, [afterBack]),
  );
  /* D-1326 — النغمةُ تُعلَن حيث يُعرف المعنى: نجاحٌ أخضر · معلومةٌ محايدة · والغائبُ خطأٌ كما كان */
  const [toast, setToast] = useReducer(toastReducer, null);
  const [leaving, setLeaving] = useState(false);
  /* 🆕 N2 — ورقةُ ⋯ ثمّ ورقتا البلاغ وتأكيد الحظر (الويبُ: قائمةٌ ثمّ ورقتان — `ProfileMenu`) */
  const [menu, setMenu] = useState<null | "menu" | "report" | "block" | "unfollow">(null);
  /* 🆕 T744 (أحمد ٣ ديسمبر: «اقدر اضغط على صورة الشخص و أشوفه» ثمّ «٤أ») — صورةُ ملفِّ غيري تُفتح بملء الشاشة في عارض الرسائل
     نفسِه (`PhotoViewer`: قرصٌ ولمستان وسحبٌ لتحت يقفل)، **عرضاً فقط** — لا حفظَ ولا مشاركة */
  const [avatarOpen, setAvatarOpen] = useState(false);
  /* 🆕 D-1626 — مكانُ ⋯ حين فُتحت القائمة */
  const [menuAt, setMenuAt] = useState<Anchor | null>(null);
  const dotsRef = useRef<ViewInstance>(null);
  const [reason, setReason] = useState("");
  const [reported, setReported] = useState(false);
  /* 🆕 N3 — ورقةُ الترتيب: صفٌّ من «المفضّلة» أو قسمٌ من «نظرة عامّة» */
  const [sorting, setSorting] = useState<null | { fav: FavRow } | { sec: SortSec }>(null);
  useEffect(() => {
    if (!toast) return;
    const h = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(h);
  }, [toast]);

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

  /* الأبواب — الأصليُّ دفعٌ بـ`from` من فتح الملفّ، والويبيُّ (الإحصاءات حتى N4) طبقةٌ فوق الشاشة (K3b) */
  const fromOut = from;
  const openTitle = useCallback(
    (kind: "tv" | "movie", id: number) => {
      if (tabSwipeBlocksPress()) return; // D-1497 — لا يُفتح ما تحت إصبعٍ أنهى سحبةً بين التبويبات
      router.push({ pathname: "/title/[kind]/[id]", params: { kind, id: String(id), from: fromOut } });
    },
    [router, fromOut],
  );
  const openList = useCallback((id: string) => {
    if (tabSwipeBlocksPress()) return;
    router.push({ pathname: "/list/[id]", params: { id, from: fromOut } });
  }, [router, fromOut]);
  const openPerson = useCallback((id: number) => router.push({ pathname: "/person/[id]", params: { id: String(id), from: fromOut } }), [router, fromOut]);
  const openMember = useCallback((name: string) => openProfile(router, name, fromOut), [router, fromOut]);
  /* 🆕 T631 (س٨٢) — صفحةُ المتابعين الكاملة: عددا التبويبين قبل وصول القائمة، و«الطلبات» لحسابي الخاصّ */
  const openFollows = useCallback(() => {
    if (!d) return;
    /* T-FOLLOWS — القائمةُ تُطلب الآن والصفحةُ تنزلق في الوقت نفسِه */
    prefetchFollows("followers", d.viewer.is_me ? undefined : d.person.id);
    router.push({
      pathname: "/follows",
      params: {
        dir: "followers",
        name: d.person.hide_name ? "" : (d.person.nickname || d.person.username || ""),
        followers: String(d.counts.followers),
        following: String(d.counts.following),
        priv: d.viewer.is_me && d.person.is_private ? "1" : "0",
        from: fromOut,
        ...(d.viewer.is_me ? {} : { user: d.person.id }),
      },
    });
  }, [d, router, fromOut]);
  /* نقطةُ الطلبات على الرقم في ملفّي — القائمةُ نفسُها التي يقرؤها تبويبُ «الطلبات» */
  const reqQ = useQuery({
    queryKey: FOLLOW_REQUESTS_KEY,
    queryFn: async () => (await api<FriendsPayload>("/api/v1/me/follow-requests")).data.people,
    enabled: !!d?.viewer.is_me,
    staleTime: 30_000,
  });
  const pendingRequests = reqQ.data?.length ?? 0;
  const openWeb = useCallback(
    (path: string) => {
      if (leaving) return;
      setLeaving(true);
      void shell
        .open(path, fromOut === "web" ? undefined : { returnTo: fromOut, resume: stackAboveRoots(nav.getRootState()) })
        .then((layered) => {
          setLeaving(false);
          if (layered) return;
          if (router.canDismiss()) router.dismissAll();
          else router.replace("/web");
        });
    },
    [leaving, fromOut, nav, router],
  );
  const share = useCallback(() => {
    if (!d?.person.username) return;
    /* 🆕 T647 — `loopztv.com/s/ahmed`: بطاقةُ الملفّ تصل إلى واتساب الآيفون من مسار المشاركة القصير (`core/shareLink`) */
    const url = `${CONFIG.apiBase}${shortPath(`/u/${d.person.username}`, { lang: locale })}`;
    /* 🆕 T650 (تسجيلُ أحمد ٢٩ نوفمبر: «الرابط في المشاركة ينكتب مرتين») — آيفون يضمّ `url` إلى `message` فكان الرابطُ نفسُه في الاثنين
       يُرسل مرّتين («2 Links»). الوصفةُ وصفةُ صفحة العمل: آيفون الاسمُ نصّاً والرابطُ في خانته، وأندرويد يتجاهل `url` فيحمله النصّ */
    /* من أخفى اسمَه يُشارَك بمعرّفه لا بـ«مستخدم» (معرّفُه في الرابط نفسِه أصلاً) */
    const name = d.person.hide_name ? `@${d.person.username}` : displayNameOf(d.person, t.anonymousUser);
    void shareLink(name, url).catch(() => {});
  }, [d, locale, t]);

  /* المتابعةُ — `POST /api/v1/community/follow` نفسُه (M2)، تفاؤليّةً في كاش الملفّ؛ الحسابُ الخاصُّ يعيد «طلبتَ» */
  const follow = useMutation({
    mutationFn: async (on: boolean) => (d ? write<FollowUserResult>("/api/v1/community/follow", { user_id: d.person.id, on }) : null),
    onMutate: (on) => {
      haptic.pick();
      qc.setQueryData<ProfilePayload>(key, (p) => (p ? { ...p, relation: { ...p.relation, following: on && !p.person.is_private, requested: on && p.person.is_private } } : p));
    },
    onSuccess: (r) => {
      if (!r) return;
      qc.setQueryData<ProfilePayload>(key, (p) =>
        p
          ? {
              ...p,
              relation: { ...p.relation, following: r.state === "following", requested: r.state === "requested" },
              counts: { ...p.counts, followers: Math.max(0, p.counts.followers + (r.state === "following" && !p.relation.following ? 1 : 0)) },
            }
          : p,
      );
      if (r.state === "requested") setToast({ text: t.followRequestSent, tone: "success" });
      /* المتابعةُ تفتح المحتوى (أو تغلقه) — الحمولةُ من الخادم لا تخمين */
      void q.refetch();
    },
    onError: (e) => {
      const k = e instanceof ApiError ? e.error.message_key : "apiInternal";
      const msg = (t as unknown as Record<string, unknown>)[k];
      setToast(typeof msg === "string" ? msg : t.apiInternal);
      void q.refetch();
    },
  });

  const failText = useCallback(
    (e: unknown) => {
      const k = e instanceof ApiError ? e.error.message_key : "apiInternal";
      const msg = (t as unknown as Record<string, unknown>)[k];
      return typeof msg === "string" ? msg : t.apiInternal;
    },
    [t],
  );
  /* 🆕 D-1380 (ينقض D-051 وشرطَ المتابعة المتبادلة) — «رسالة» تفتح الخيطَ لأيِّ شخص؛ ومن قفل الخاص (`can_message: false`)
     توستٌ يقول ذلك قبل الرحلة. لا يُعرف الحكمُ؟ الخيطُ نفسُه يقوله */
  const message = useCallback(() => {
    if (!d) return;
    setMenu(null);
    if (d.viewer.can_message === false) return setToast({ text: t.msgNotAcceptingOf(displayNameOf(d.person, t.anonymousUser)), tone: "info" });
    haptic.pick();
    router.push({ pathname: "/messages/[peer]", params: { peer: d.person.id, from: fromOut } });
  }, [d, router, fromOut, t]);
  /* 🆕 T510 — شارةُ GOLD بابُ لوحة الداعمين (بدلَ سطر «داعم لوبز منذ» المحذوف) */
  const openSupporters = useCallback(() => router.push({ pathname: "/settings/[section]", params: { section: "supporters" } }), [router]);
  const report = useMutation({
    mutationFn: async () => (d ? write<{ done: true }>("/api/v1/profile/report", { user_id: d.person.id, reason: reason.trim() || null } satisfies ProfileReportBody) : null),
    onSuccess: () => {
      setMenu(null);
      setReason("");
      setReported(true);
      setToast({ text: t.reportDone, tone: "success" });
    },
    onError: (e) => setToast(failText(e)),
  });
  /* الحظرُ فعلُ M4 نفسُه (`/me/messages/block`: يفكّ المتابعة ويُخفي المحادثة) — ثمّ يُغادَر الملفّ: لا شيءَ فيه يخصّك بعده */
  const block = useMutation({
    mutationFn: async () => (d ? write<{ done: true }>("/api/v1/me/messages/block", { person_id: d.person.id }) : null),
    /* 🆕 N2-fix2 — بعد الحظر يبقى الملفُّ مفتوحاً ويقول إنّه محظور (ومعه رفعُ الحظر) — كان يُغلق فلا يُعرف أين يُرفع */
    onSuccess: () => {
      setMenu(null);
      haptic.pick();
      setToast({ text: t.blockedToast, tone: "info" });
      void q.refetch();
    },
    onError: (e) => setToast(failText(e)),
  });
  /* 🆕 N2-fix2 — رفعُ الحظر من الملفّ نفسِه (فعلُ الإعدادات ← الخصوصيّة ← المحظورون نفسُه) */
  const unblock = useMutation({
    mutationFn: async () => (d ? write<{ done: true }>("/api/v1/me/settings/blocked", { user_id: d.person.id }) : null),
    onSuccess: () => {
      setMenu(null);
      haptic.pick();
      setToast({ text: t.unblockedToast, tone: "info" });
      void qc.invalidateQueries({ queryKey: ["me:settings"] });
      void q.refetch();
    },
    onError: (e) => setToast(failText(e)),
  });
  /* 🆕 N2 — قلبُ المراجعة (`LikeButton` الويب): تفاؤليٌّ في كاش الملفّ، ويعود إن رفض الخادم */
  const likeReview = useCallback(
    (r: ProfileReview) => {
      if (!d || !d.viewer.signed_in) return;
      haptic.pick();
      const on = !r.liked_by_me;
      const flip = (want: boolean) => {
        qc.setQueryData<ProfilePayload>(key, (p) => {
          if (!p) return p;
          const patch = (x: ProfileReview) =>
            x.tmdb_id === r.tmdb_id && x.media_type === r.media_type && x.liked_by_me !== want ? { ...x, liked_by_me: want, likes: Math.max(0, x.likes + (want ? 1 : -1)) } : x;
          return { ...p, reviews: p.reviews.map(patch), overview: { ...p.overview, ratings: p.overview.ratings.map(patch) } };
        });
        /* T636 — والصفُّ الظاهرُ من الرسم يتبدّل قلبُه في صفحاته هو أيضاً */
        patchGradeRows(qc, username, (x) =>
          x.tmdb_id === r.tmdb_id && x.media_type === r.media_type && x.liked_by_me !== want ? { ...x, liked_by_me: want, likes: Math.max(0, x.likes + (want ? 1 : -1)) } : x,
        );
      };
      flip(on);
      void write<unknown>("/api/v1/community/like", { target: "review", user_id: d.person.id, tmdb_id: r.tmdb_id, media_type: r.media_type, on } satisfies LikeBody).catch((e) => {
        flip(!on);
        setToast(failText(e));
      });
    },
    [d, qc, key, failText, username],
  );
  /* «تعليق» ⇐ خيطُ الرأي أصليّاً (M3: `/review/[kind]/[id]/[user]`) — الردودُ تُكتب هناك كما في الويب */
  const openReview = useCallback(
    (r: ProfileReview) => {
      if (!d) return;
      router.push({ pathname: "/review/[kind]/[id]/[user]", params: { kind: r.media_type, id: String(r.tmdb_id), user: d.person.id, from: fromOut, compose: "1" } });
    },
    [d, router, fromOut],
  );
  /* 🆕 T525 — صفُّ «راجع» في النشاط يفتح المراجعةَ للقراءة («٣أ») — بلا `compose`: الضغطُ على نصٍّ قراءةٌ لا ردّ */
  const openWrittenReview = useCallback(
    (kind: "tv" | "movie", id: number) => {
      if (!d) return;
      router.push({ pathname: "/review/[kind]/[id]/[user]", params: { kind, id: String(id), user: d.person.id, from: fromOut } });
    },
    [d, router, fromOut],
  );

  /* 🆕 N2-fix — قبولُ طلب متابعته أو رفضُه (الفعلُ نفسُه الذي في صفّ الإشعار) */
  const request = useMutation({
    mutationFn: async (accept: boolean) => (d ? write<{ done: true }>("/api/v1/me/follow-requests", { person_id: d.person.id, accept }) : null),
    onSuccess: () => {
      haptic.pick();
      void q.refetch();
    },
    onError: (e) => setToast(failText(e)),
  });

  /* ——— 🆕 N3 — أدواتُ صاحب الملفّ ——— */
  const patch = useCallback((f: (p: ProfilePayload) => ProfilePayload) => qc.setQueryData<ProfilePayload>(key, (p) => (p ? f(p) : p)), [qc, key]);
  /** صفوفُ المفضّلة: الورقةُ ترتّب نوعاً واحداً، والقائمةُ واحدةٌ للأنواع — خاناتُ النوع تُملأ بترتيبه الجديد وما سواه يثبت (D-567) */
  const saveFav = useCallback(
    (row: FavRow, keys: string[]) => {
      setSorting(null);
      if (!d?.owner?.fav_list_id) return;
      const listId = d.owner.fav_list_id;
      const mine = new Set(d.favorites[row].map(favKey));
      let i = 0;
      const merged = d.owner.fav_keys.map((k) => (mine.has(k) ? (keys[i++] ?? k) : k));
      haptic.pick();
      patch((p) => ({ ...p, favorites: { ...p.favorites, [row]: byKeys(p.favorites[row], favKey, keys) }, owner: p.owner ? { ...p.owner, fav_keys: merged } : p.owner }));
      void write<{ done: true }>("/api/v1/lists/reorder", { listId, keys: merged } satisfies ListReorderBody).catch((e) => {
        setToast(failText(e));
        void q.refetch();
      });
    },
    [d, patch, failText, q],
  );
  /** قسمُ «نظرة عامّة»: `profile_prefs.sectionOrder` — والقوائمُ مصفوفةٌ واحدةٌ للقسم وللتبويب (`listsOrdered` — D-152) */
  const saveSec = useCallback(
    (sec: SortSec, keys: string[]) => {
      setSorting(null);
      if (!d?.owner) return;
      haptic.pick();
      patch((p) => {
        const o = p.overview;
        const ov =
          sec === "shows" ? { ...o, shows: byKeys(o.shows, showKey, keys) }
          : sec === "anime" ? { ...o, anime: byKeys(o.anime, showKey, keys) }
          : sec === "movies" ? { ...o, movies: byKeys(o.movies, (x) => sectionKeyOf.movie(x.tmdb_id), keys) }
          : sec === "artists" ? { ...o, artists: byKeys(o.artists, (a) => sectionKeyOf.artist(a.person_id), keys) }
          : { ...o, lists: byKeys(o.lists, listKey, keys) };
        return {
          ...p,
          overview: ov,
          lists: sec === "lists" ? { ...p.lists, public: byKeys(p.lists.public, listKey, keys) } : p.lists,
          owner: p.owner ? { ...p.owner, section_order: { ...p.owner.section_order, [sec]: keys } } : p.owner,
        };
      });
      /* T-EDIT — مسودّةُ «التخصيص» في الكاش صارت قديمة: تُنسى فتُجلب من جديد حين تُفتح (لا يعيد حفظُها الترتيبَ القديم) */
      qc.removeQueries({ queryKey: ["me:customize"] });
      void write<{ done: true }>("/api/v1/me/prefs/profile-order", { section: sec, keys } satisfies ProfileSectionOrderBody).catch((e) => {
        setToast(failText(e));
        void q.refetch();
      });
    },
    [d, patch, failText, q, qc],
  );
  /** رايةُ المحفوظات — متفائلةٌ بارتداد (`SavedListsToggle`)؛ غيرُ المشترك يُعاد ويُفتح له «بلس» (نهجُ ترتيب الرئيسيّة) */
  const setSaved = useCallback(
    (on: boolean) => {
      haptic.pick();
      const flip = (v: boolean) => patch((p) => (p.owner ? { ...p, owner: { ...p.owner, saved_lists: v } } : p));
      flip(on);
      qc.removeQueries({ queryKey: ["me:customize"] });
      void write<{ ok: boolean; needsPlus?: true }>("/api/v1/me/prefs/profile-saved-lists", { on } satisfies ProfileSavedListsBody)
        .then((r) => {
          if (!r.needsPlus) return;
          flip(!on);
          openWeb("/plus");
        })
        .catch((e) => {
          flip(!on);
          setToast(failText(e));
        });
    },
    [patch, failText, openWeb, qc],
  );
  const sortItems: QueueItem[] = useMemo(() => {
    if (!d || !sorting) return [];
    if ("fav" in sorting) return d.favorites[sorting.fav].map((x) => ({ key: favKey(x), title: x.title, poster_path: x.poster_path, media_type: x.media_type }));
    const o = d.overview;
    switch (sorting.sec) {
      case "shows":
        return o.shows.map((x) => ({ key: showKey(x), title: x.title, poster_path: x.poster_path, media_type: "tv" }));
      case "anime":
        return o.anime.map((x) => ({ key: showKey(x), title: x.title, poster_path: x.poster_path, media_type: "tv" }));
      case "movies":
        return o.movies.map((x) => ({ key: sectionKeyOf.movie(x.tmdb_id), title: x.title, poster_path: x.poster_path, media_type: "movie" }));
      /* الورقةُ لا تقرأ `media_type` (مفتاحٌ وملصقٌ واسم) — الفنّانُ والقائمةُ يحملانه لأنّ النوعَ يطلبه */
      case "artists":
        return o.artists.map((a) => ({ key: sectionKeyOf.artist(a.person_id), title: a.name ?? "—", poster_path: a.profile_path, media_type: "movie" }));
      case "lists":
        return o.lists.map((l) => ({ key: listKey(l), title: l.name, poster_path: l.posters[0] ?? null, media_type: "movie" }));
    }
  }, [d, sorting]);

  const posterW = usePosterSizes(d?.viewer.density ?? "comfortable").posterW; /* D-1379 — مصدرُ الرئيسيّة نفسُه */
  const name = d ? displayNameOf(d.person, t.anonymousUser) : "";
  /* T744 — تُفتح صورةُ غيري إن كانت صورةً حقيقيّة: لا اسمَ مخفيّاً (الصورةُ تُرسم دائرةً فارغة) ولا شعارَ لوبز المحلّيّ */
  const avatarViewable = !!d && !d.viewer.is_me && !d.person.hide_name && !!d.person.avatar_url && !/(^|\/)loopz-mark\.png(\?|#|$)/.test(d.person.avatar_url);
  /* 🆕 T747 (أحمد ٣ ديسمبر: «ابغا اضغط على صوره الشخص و أشوفه حصاد الشهر له و ليس صورته» · «١أ ٢أ ٣أ») — **حلقةٌ بلون الهويّة حول
     صورة غيري حين له حصادٌ للشهر الماضي** (كقصص انستقرام)، والضغطُ يفتح قصّته. بلا حصاد ⇒ الصورةُ بملء الشاشة كما كانت («٢أ»).
     السؤالُ خفيف (`peek`: الأرقامُ بلا أعمال) ويُخبّأ عشرَ دقائق — ملفٌّ يُزار مراراً لا يعيده */
  /* لا حصادَ لملفٍّ مقفل ولا بين محظورَين (المراجعةُ المستقلّة) — الخادمُ والدالّةُ يفحصان أيضاً، وهذا يوفّر النداء */
  /* 🆕 T760 — حسابٌ خاصٌّ مغلقٌ دوني (لا حظر): العددُ مخفيٌّ من الخادم — أمّا المحظورُ العامُّ فعددُه حقيقيٌّ ويبقى كما كان */
  const privateHidden = !!d && d.locked && !d.viewer.is_me && !d.relation.blocked_by_me && !d.relation.blocked_me;
  const harvestFor = d && !d.viewer.is_me && d.viewer.signed_in && !d.locked && !d.relation.blocked_by_me && !d.relation.blocked_me && d.person.username ? d.person.username : null;
  const harvest = useQuery({
    queryKey: memberHarvestKey(harvestFor ?? "", true),
    queryFn: async () => (await api<MemberHarvestPayload>(`/api/v1/profile/${encodeURIComponent(harvestFor ?? "")}/harvest?peek=1`)).data,
    enabled: !!harvestFor,
    staleTime: 10 * 60_000,
    retry: 0,
  });
  const hasHarvest = !!harvestFor && harvest.data?.available === true;

  const stats: StatCell[] = useMemo(() => {
    if (!d || !d.display.stats || d.locked) return [];
    /* 🆕 T469 — اسمُ المعدود يتبع العدد كما في بطاقة الرئيسيّة («65 مسلسل» لا «65 مسلسلات» المقصوصة) — `countNoun` */
    const all: Record<"shows" | "movies" | "anime" | "stats", StatCell | null> = {
      shows: { key: "shows", icon: "tv", value: num(d.counts.shows, locale), label: countNoun(locale, "shows", d.counts.shows, t.shortShows), href: "#shows" },
      movies: { key: "movies", icon: "film", value: num(d.counts.movies, locale), label: countNoun(locale, "movies", d.counts.movies, t.shortMovies), href: "#movies" },
      /* الأنمي بلا أعمالٍ لا يُرسم صفراً — كما كان */
      anime: d.counts.anime > 0 ? { key: "anime", icon: "torii", value: num(d.counts.anime, locale), label: t.discoverTabAnime, href: "#anime" } : null,
      /* 🆕 N3 — بابي أنا `/stats` بمداها الكامل، ولزائري سطحُ العضو (D-650: `/stats` تقرأ صاحبَ الجلسة)
         🆕 T731 (أحمد ٣ ديسمبر «١أ ٢أ») — **وبابي أنا صار صفحتي كما يراها الناس** باسمها نفسِه «الإحصائيات»؛ التقريرُ والقصّةُ
         في القائمة الجانبية باسمٍ آخر («التقارير» — T744). بلا اسمِ مستخدمٍ بعد ⇒ الباب القديم */
      stats: d.viewer.is_me || d.person.username ? { key: "stats", icon: "chart", value: "", label: t.statsPageTitle, href: d.viewer.is_me && !d.person.username ? "/stats" : `/u/${d.person.username}/stats` } : null,
    };
    /* 🆕 D-1630 — الخاناتُ وترتيبُها اختيارُ صاحب الملفّ (`stats_pick`)؛ خادمٌ أقدم بلا الحقل ⇒ الترتيبُ القديمُ وبابُ الإحصائيات برايته */
    const pick = d.display.stats_pick ?? (["shows", "movies", "anime", ...(d.display.stats_link ? (["stats"] as const) : [])] as const);
    return pick.map((k) => all[k]).filter((c): c is StatCell => !!c);
  }, [d, t, locale]);
  /* 🆕 N4 — «الإحصائيات» في ملفّ غيري شاشةٌ أصليّة (D-1192)؛ 🆕 D-1214 — وإحصائياتي أنا (`/stats` بمداها الكامل) أصليّةٌ أيضاً */
  const onStat = useCallback(
    (href: string) => {
      if (href.startsWith("#")) return setGrid(href.slice(1) as Grid);
      /* 🆕 ت٤ «ج» — خانتي «إحصائياتك» تمرّ من الباب الواحد (القصّةُ أوّلَ مرّةٍ في الأسبوع) */
      if (href === "/stats") return openStats(router, fromOut);
      const m = /^\/u\/([^/]+)\/stats$/.exec(href);
      if (m) return router.push({ pathname: "/member-stats/[username]", params: { username: decodeURIComponent(m[1]), from: fromOut } });
      openWeb(href);
    },
    [openWeb, router, fromOut],
  );

  const tabMeta = profileTabMeta(t);

  /**
   * 🔴 N1-fix4 — **السحبُ بنظام المكتبة واكتشف والمجتمع** (أحمد ٢٩ سبتمبر: «خلي الايماءات نفس نظامها فالمكتبة و اكتشف و المجتمع»):
   * كانت سحبةً تُقلب عند الرفع والجسمُ يدخل بعدها — الآن **`TabSlide` نفسُه**: اللوحُ يتبع الإصبع، والجارُ حاضرٌ مسخَّنٌ (K2)، والطيرانُ
   * والعتباتُ والاهتزازُ أرقامُه. ولكي يبقى رأسُ الملفّ فوق التبويبات **وصفةُ الملفّات الاجتماعيّة**: الرأسُ طبقةٌ فوق اللوحات تُطوى مع
   * تمرير اللوح النشط حتى يلتصق شريطُها أعلى الشاشة، وكلُّ لوحٍ يبدأ بفراغٍ بطول الرأس. والرأسُ **لا يحبس اللمس** إلّا على أزراره
   * (`box-none`): السحبُ والتمريرُ من فوقه يصلان اللوحَ تحته. تبديلُ التبويب يُبقي الرأسَ حيث هو (الجارُ يُزامَن قبل أن يُرى) —
   * فلا قفزةَ (يحلّ محلَّ N1-fix2).
   */
  /* 🆕 D-1539 — **الرأسُ يتبع اللوحَ على الخيط الأصليّ** (تسجيلُ أحمد ٢٣ أكتوبر: «اذا دخلت الملف ورفعت مباشرة شوف كيف تسير» و«الطلوع
     والنزول… كنه تقطع فريمات»): كان `onScroll` يصل JS ثمّ `collapse.setValue` — فالقائمةُ يحرّكها النظامُ والرأسُ ينتظر خيطَ JS. أوّلَ
     الدخول وJS يرسم الألواح وقف الرأسُ ثلاثة إطاراتٍ والقائمةُ تمرّ تحته (الصورةُ والاسمُ فوق «Shows»)، ثمّ قفز؛ وبعده يتأخّر إطاراً.
     الآن لكلِّ لوحٍ قيمةٌ يكتبها `Animated.event` بالمحرّك الأصليّ، والطيُّ قصُّها إلى `[0, maxC]` من لوح التبويب النشط — في الإطار
     نفسِه الذي تتحرّك فيه القائمة. `collapseNow` ومواضعُ الألواح ما زالت تُقرأ في JS (للمزامنة) عبر `listener` لا يحرّك شيئاً. */
  const paneY = useRef(new Map<ProfileTabKey, Animated.Value>()).current;
  const yOf = useCallback(
    (k: ProfileTabKey) => {
      let v = paneY.get(k);
      if (!v) {
        v = new Animated.Value(0);
        paneY.set(k, v);
      }
      return v;
    },
    [paneY],
  );
  const zero = useRef(new Animated.Value(0)).current;
  const collapseNow = useRef(0);
  /* 🆕 D-1222 — **الألواحُ تُرسم مع الرأس لا بعده** (تسجيلُ أحمد ١ أكتوبر: الرأسُ يظهر ثمّ الصفوفُ بعده بنحو ٤٠٠ms): الألواحُ تنتظر
     `headH > 0`، والرقمُ لا يُعرف إلّا بعد أن يُرسم الرأسُ ويُقاس — فالرسمُ الثقيل (الصفوفُ وملصقاتُها) يقع في التزامٍ ثانٍ بعد الأوّل.
     الآن الطولان المقيسان يُحفظان لكلِّ ملفٍّ في الذاكرة (`headMemo`)، والزيارةُ التالية تبدأ بهما فتُرسم الألواحُ في التزام الرأس
     نفسِه؛ والقياسُ يصحّحهما إن تغيّرا (سيرةٌ عُدّلت). الزيارةُ الأولى في الجلسة كما كانت. */
  /* 🆕 T629 — المفتاحُ الاسمُ والعرض: نزولُ الصورة صار من الغلاف (`drop`)، فطولُ الرأس يتبع عرضَ الشاشة (طيُّ الجهاز القابل للطيّ) */
  const headKey = `${username}@${Math.round(width)}`;
  const memo0 = headMemo.get(headKey);
  const [headH, setHeadH] = useState(memo0?.head ?? 0);
  const [barH, setBarH] = useState(memo0?.bar ?? 0);
  useEffect(() => {
    /* 🆕 D-1243 — ويُحفظان بين الجلسات (`profileData.ts`): أوّلُ دخولٍ بعد التشغيل يُرسم في التزامٍ واحد أيضاً */
    if (headH > 0 && barH > 0) rememberHead(headKey, headH, barH);
  }, [headKey, headH, barH]);
  /* 🔴 D-1241 — **الجسمُ يُرسم دفعةً واحدة** (أحمد بعد تجربة D-1240، ٣ أكتوبر: «حلو إنه يفكّ على طول بس ما أقدر أتحكّم على
     طول… ابغاها تنفكّ سوى»). الرسمُ على مراحل أنزل أوّلَ ظهورٍ من ~٦١٥ إلى ~٩٥ms، لكنّه أجّل العملَ الثقيل إلى ما بعد الظهور:
     اكتمالُ الشاشة صار ٨٣٠–١٥٧٠ms وخيطُ الواجهة يقف والإصبعُ على الشاشة. **انتظارٌ قصيرٌ قبل الظهور خيرٌ من شاشةٍ ظهرت ولا
     تستجيب.** بقي من D-1240 فصلُ ما تحت الشاشة عن أندرويد (عدّادُ خيط الواجهة أُزيل مع المسابير، D-1265). */
  /* D-1427 — الرأسُ العلويُّ (الصورة · الاسم · النبذة) يُقاس وحدَه: بعد طيِّه يبقى منه `topH - shrink`، والتبويباتُ تلتصق تحته */
  const [topH, setTopH] = useState(0);
  /* 🆕 T708 — التدرّجُ خلف الملفّ (انظر `PageWash` أسفل) — والحجابان يحملانه مثبّتاً بالشاشة فلا يصير الرأسُ المطويُّ لوناً مسطّحاً.
     🆕 T712 (أحمد ٢ ديسمبر بلقطة: «اللون ليه ما وصل للبروفايل؟» ثمّ «لا يبدأ عادي لاكن حتى الضلام هذا ياخذ نفس اللون»، و«١أ») — كان
     يغيب كلُّه حين يكون للعضو غلاف. الآن: تدرّجٌ من الأسفل لا يلتقي بالغلاف فيُرسم كما هو (`washOn`)؛ وتدرّجٌ من الأعلى يُرسم **فوق
     الغلاف** (`coverWash`) شفّافاً حتى يبدأ ذوبانُه، ثمّ يعلو مع الذوبان حتى يبلغ عند آخره لونَ التدرّج في ذلك الموضع — فالظلامُ تحت
     الغلاف يصير لونَ السمة لا سواداً ثمّ لوناً، وما تحته التدرّجُ نفسُه. `washPage` = في الصفحة تدرّجٌ بأيِّ الطريقين */
  const hasCover = !!d?.person.cover_url;
  const washTop = !!tokens.wash && tokens.washFrom !== "bottom";
  const washOn = !!tokens.wash && (!hasCover || !washTop);
  const coverWash = washTop && hasCover;
  const washPage = washOn || coverWash;
  /* ارتفاعُ إطار التطبيق كـ`PageWash` نفسِه — فتتطابق نسختا الحجابين مع طبقة الصفحة */
  const frameH = useSafeAreaFrame().height;
  /* 🆕 D-1607 — الغلافُ ينزل حتى أسفل سطر الاسم (تحت الحافّة الآمنة)، والذوبانُ يمرّ خلف الاسم — أطولُ في النهاريّ */
  /* 🆕 T492 — **صورةُ الغلاف بنسبة صندوق التعديل** (`COVER_RATIO` — بلاغُ خالد بلقطتين: «ابعاد الغلاف ف الملف غير عن ابعاد الغلاف ف
     التعديل»، وأحمد «بعد ١»): كانت تملأ الرأسَ كلَّه (~١٫٦ إلى ١ مع الحافّة الآمنة) فتُكبَّر ~١٫٧ مرّةً عمّا ضبطه صاحبُه. الآن
     صندوقُها من أعلى الشاشة بعرضها ÷ ٢٫٤ — **القصُّ نفسُه الذي رآه في التعديل** — وأسفلُه يذوب إلى لون الصفحة كما كان، والرأسُ
     (الصورةُ والاسمُ والأزرار) في أماكنه. الذوبانُ يبدأ تحت شريط الأزرار في الثيمين (درسُ D-1427 للنهاريّ) ولا يقصر عن `COVER_FADE`
     إن طال الصندوق. والأرقامُ تحت الحافّة الآمنة كما يقرؤها `HomeCover` */
  /* 🆕 T732 — النسبةُ من `profileCoverRatio`: ٢٫٤ على الجوال، وعلى الآيباد أقصرُ (٢٣٢ أقصى) — وصندوقُ التعديل يقرأ الدالّةَ نفسَها */
  const coverBox = Math.round(width / profileCoverRatio(width));
  const coverArtH = Math.max(HEADER_H + 1, coverBox - insets.top);
  /* 🆕 T630 — **الذوبانُ أطول** (أحمد ٢٩ نوفمبر بلقطة: «الصورة ما تنرد للاختفاء… اختفاء سريع وفيها خط أسود، خلها تدرج»): بعد T629 صار
     الغلافُ يذوب في ٤٩ نقطة فقط على آيفونات الجزيرة. في الداكن يبدأ من منتصف شريط الأزرار (الأزرارُ البيضُ على تظليلٍ أغمق — لا ضرر)،
     وفي «النهاري» من أسفله كما كان (درسُ D-1427: حجابٌ أبيضُ تحت الأزرار البيض يخفيها — مراجعةُ أندرويد)؛ و`HomeCover` يذوب بمنحنًى
     ناعمٍ يبلغ لونَ الصفحة تماماً بلا خطّ */
  const lightTheme = themeScheme(themeById(themeId)) === "light";
  const coverFadeFrom = Math.max(lightTheme ? HEADER_H : Math.round(HEADER_H * 0.6), coverArtH - COVER_FADE);
  /* 🆕 T629 — **الغلافُ يصل إلى منتصف الصورة** (أحمد ٢٩ نوفمبر بلقطة التطبيق بجانب التصميم المعتمد: «الهيدر أبغاه نفس التصميم إلى
     منتصف الصورة»، ثمّ «١ أ»): كان نزولُ الصورة ثابتاً ٦٤ تحت شريط الأزرار، فيبدأ أعلاها بعد آخر الغلاف (صندوقُه بنسبة التعديل — T492).
     الآن يُحسب من الغلاف نفسِه: مركزُ الصورة على آخر ذوبانه في كلِّ جهاز، والقصُّ كما يراه صاحبُه في التعديل لا يتغيّر.
     ولا يقلّ عن `AV_DROP_BARE` فلا تلتصق بشريط الأزرار تحت حافّةٍ آمنةٍ طويلة، ولا يزيد على `AV_DROP_MAX` فلا يطول الرأسُ في لوحٍ عريض
     (مراجعةُ أندرويد: ٨٠٠ نقطة كانت تُنزلها ٢١١) */
  const dropMax = AV_DROP_MAX + Math.max(0, profileCoverMax(width) - PROFILE_COVER_MAX);
  const drop = d?.person.cover_url ? Math.min(dropMax, Math.max(AV_DROP_BARE, Math.round(coverArtH - HEADER_H - AV_MAX / 2))) : AV_DROP_BARE;
  /* 🆕 T640 (أحمد ٢٩ نوفمبر بخطٍّ أزرق تحت الصورة الشخصية: «الظلام ينزل إلى الخط الأزرق»، ثمّ «أ») — **الغلافُ يمتدّ تحت إطاره إلى
     نحو سبعة أثمان الصورة الشخصية** (خطُّ أحمد الأزرق في لقطته — المقترحُ «أ» المرسوم) ويذوب على مسافته الطويلة (`COVER_FADE`): الإطارُ (ما ضبطه صاحبُه) لا يتغيّر ولا يتكبّر، وما تحته يظهر من
     الصورة نفسها إن كان فيها (`HomeCover.extend`). الصورةُ وموضعُها لا يتحرّكان (`drop` من الإطار كما في T629).
     ⚖️ T709 (أحمد ٢ ديسمبر بلقطتين: «ليه حساب mesh الهيدر مرتفع شوي؟» ثمّ «أ») — **والامتدادُ في الثيمات الفاتحة أيضاً**: كان «النهاري»
     وحده بلا امتداد (نصٌّ داكنٌ فوق صورةٍ تذوب إلى الأبيض لا يُقرأ)، ومع «صمّم لونك» (T695) صار كلُّ ملفٍّ أرضُه فاتحةٌ يظهر غلافُه أقصرَ من
     غيره. فالامتدادُ واحدٌ في كلِّ الثيمات. 🆕 T710 — وما يقف عليه في الفاتح (العددُ والأيقونتان) حبرُ الصفحة الداكنُ بإطارٍ أبيضَ خفيف
     بلا غشاوة (أحمد: «خلها سودا و إطار ابيض خفيف ضل»)، ويسقط الإطارُ مع الطيّ (`InkSwap`) حين يصير ما تحته لونَ الصفحة */
  /* ما امتدّ فعلاً (من `HomeCover`): الظلُّ والغشاوةُ للعدد حين يقف على صورةٍ حقّاً — لا على غلافٍ لم تُعرف نسبتُه أو لا شيءَ تحت إطاره */
  const [coverBelow, setCoverBelow] = useState(0);
  const coverExt = d?.person.cover_url ? Math.max(0, HEADER_H + drop + Math.round(AV_MAX * 0.875) - coverArtH) : 0;
  /** T709/T710 — في الثيم الفاتح ما يقف على الغلاف الممتدّ يلبس إطاراً أبيض (في الداكن الحبرُ أبيضُ بغشاوته كما كان) */
  const artInk = lightTheme && coverExt > 0 && coverBelow > 0;
  /* 🆕 T712 — حدّا ذوبان الغلاف على الشاشة، بحساب `HomeCover` نفسِه (`coverFadeSpan`)، فيبدأ اللونُ حيث يبدأ الظلامُ وينتهي معه */
  const [cvFadeTop, cvFadeEnd] = coverFadeSpan(insets.top, coverArtH, coverFadeFrom, COVER_FADE, coverBelow);
  /** التدرّجُ فوق الغلاف: شفّافٌ حتى أوّل الذوبان، ثمّ يعلو خطّيّاً إلى قيمة التدرّج عند آخره، ثمّ التدرّجُ نفسُه إلى ٦٥٪ */
  const coverWashCss = useMemo(() => {
    if (!coverWash || !tokens.washBand) return null;
    const rgb = hexRgb(tokens.washBand);
    if (!rgb || frameH <= 0) return null;
    const pct = (y: number) => Math.max(0, Math.min(100, (y / frameH) * 100));
    const s0 = pct(cvFadeTop);
    const e0 = Math.max(s0, pct(cvFadeEnd));
    const aEnd = Math.max(0, 1 - e0 / WASH_REACH);
    const c = (a: number) => `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${a.toFixed(3)})`;
    if (aEnd <= 0) return null;
    return `linear-gradient(to bottom, ${c(0)} 0%, ${c(0)} ${s0.toFixed(2)}%, ${c(aEnd)} ${e0.toFixed(2)}%, ${c(0)} ${WASH_REACH}%)`;
  }, [coverWash, tokens.washBand, frameH, cvFadeTop, cvFadeEnd]);
  /** طبقةُ الصفحة الواحدة التي تنسخها الحجبُ: تدرّجُ السمة، أو هو فوق الغلاف */
  const pageWash = coverWash ? coverWashCss ?? undefined : tokens.wash;
  /**
   * 🆕 T712 — **قوّةُ التدرّج المرسوم فعلاً عند سطرٍ من الشاشة** (٠ ⇠ ١): فوق الغلاف هو منحدرُ `coverWashCss` نفسُه (صفرٌ قبل الذوبان ثمّ
   * يعلو إلى قيمته عند آخره)، وإلّا تدرّجُ السمة. منها لونُ إطار الصورة وحجابُ الطبقة السفلى — فلا يكونان أفتح ولا أغمق ممّا حولهما (المراجعة)
   */
  const washAlphaAt = useCallback(
    (y: number) => {
      if (!washPage || !tokens.washBand || frameH <= 0) return 0;
      const reach = (WASH_REACH / 100) * frameH;
      const plain = (yy: number) => Math.max(0, Math.min(1, 1 - (tokens.washFrom === "bottom" ? frameH - yy : yy) / reach));
      if (!coverWash) return plain(y);
      if (!coverWashCss) return 0;
      const e = Math.max(cvFadeTop, cvFadeEnd);
      if (y <= cvFadeTop) return 0;
      if (y < e) return plain(e) * ((y - cvFadeTop) / Math.max(1, e - cvFadeTop));
      return plain(y);
    },
    [washPage, tokens.washBand, tokens.washFrom, frameH, coverWash, coverWashCss, cvFadeTop, cvFadeEnd],
  );
  const washTint = (y: number) => (tokens.washBand ? mixHex(tokens.bg, tokens.washBand, washAlphaAt(y)) : tokens.bg);
  /* 🆕 T712 (أحمد: «و إطار الصورة ياخذ نفس اللون كذلك») — إطارُ الصورة الشخصيّة لونُ التدرّج المرسوم عند مركزها من الشاشة لا لونُ الأرض */
  const avatarRing = washTint(insets.top + HEADER_H + drop + AV_MAX / 2);
  /** ما يطويه الرأسُ العلويُّ من طوله: الفراغُ فوق الصورة + فرقُ قطرها */
  /* 🆕 T627 — وما تحت الاسم (الأعدادُ والنبذة) يطويه الرأسُ ويتلاشى: الرأسُ المطويُّ صورةٌ صغيرةٌ واسمٌ تحتها (التصميمُ المعتمد في q78) */
  const [belowH, setBelowH] = useState(0);
  const shrink = drop + (AV_MAX - AV_MIN) + belowH;
  const topMin = topH > 0 ? Math.max(0, topH - shrink) : 0;
  const maxC = Math.max(0, headH - barH - topMin);
  /* الطيُّ = موضعُ اللوح النشط مقصوصاً — بلا سالبٍ (السحبُ للتحديث) ولا أبعدَ من الالتصاق */
  const collapse = useMemo(
    () => (active ? yOf(active) : zero).interpolate({ inputRange: [0, Math.max(1, maxC)], outputRange: [0, maxC], extrapolate: "clamp" }),
    [active, maxC, yOf, zero],
  );
  /* 🆕 T741 — **مدُّ الغلاف** (الآيفون): ما يتجاوز به اللوحُ أوّلَه عند السحب (الموضعُ السالب الذي يقصّه الطيّ) يُقرأ هنا موجباً — فيكبر
     الغلافُ من حافّته العليا نزولاً ويتبعه الرأسُ كلُّه، فلا فجوةَ بين التبويبات والمحتوى. بالمحرّك الأصليّ كالطيّ نفسِه */
  const pull = useMemo(
    () => (Platform.OS === "ios" && active ? yOf(active) : zero).interpolate({ inputRange: [-PULL_MAX, 0], outputRange: [PULL_MAX, 0], extrapolate: "clamp" }),
    [active, yOf, zero],
  );
  const coverScale = useMemo(
    () => pull.interpolate({ inputRange: [0, PULL_MAX], outputRange: [1, 1 + PULL_MAX / Math.max(1, insets.top + coverArtH)], extrapolate: "clamp" }),
    [pull, insets.top, coverArtH],
  );
  /* التحويلاتُ تُبنى مرّةً لكلِّ مقاس: كلُّها نسبةٌ من الطيّ (٠ ⇠ ١) */
  const fold = useMemo(() => {
    const at = (to: number, from = 0) => collapse.interpolate({ inputRange: [0, shrink], outputRange: [from, to], extrapolate: "clamp" });
    const side = I18nManager.isRTL ? 1 : -1;
    return {
      top: at(-drop),
      veil: at(1),
      /* نسخةُ الغلاف داخل الحجاب تبقى في موضع الغلاف الحقيقيّ من الشاشة مهما تحرّك الحجاب — فلا ظلَّ مزدوج */
      coverY: at(drop),
      avY: at(-AV_SHIFT),
      avScale: at(AV_MIN / AV_MAX, 1),
      /* 🆕 T627 — الطرفان يقتربان من الصورة بقدر ما نقص من نصف قطرها، فيبقى البُعدُ بينهما وبينها كما هو */
      startX: at(-AV_SHIFT * side),
      endX: at(AV_SHIFT * side),
      /* الاسمُ وما تحته يصعدون بقدر ما نقص من الصورة (حافّتُها العليا ثابتة) */
      nameY: at(-(AV_MAX - AV_MIN)),
    };
  }, [collapse, shrink, drop]);
  /* 🆕 T502 — سطرُ الأعداد يتلاشى مع أوّل الطيّ، ولا يلتقط لمساً بعده.
     🆕 T510 — في ٠٫٣ من الطيّ لا نصفه: النبذةُ تصعد إلى مكانه أسرعَ منه، فيغيب قبل أن تبلغه */
  /* 🆕 T627 — **ويغيب قبل أن يبلغه شريطُ التبويبات** (مراجعةُ الآيفون): بلا بطاقة أرقامٍ يبدأ الشريطُ تحت النبذة مباشرةً ويقترب منها
     بنسبة `belowH ÷ shrink` من الطيّ — فالتلاشي ينتهي حين يصلها لا في ٠٫٣ من الطيّ (والنبذةُ لا تُرسم فوق أسماء التبويبات) */
  const gapAbove = Math.max(0, headH - topH - barH);
  const countsEnd = Math.max(1, Math.min(shrink * COUNTS_FADE, belowH > 0 ? (gapAbove * shrink) / belowH : shrink * COUNTS_FADE));
  const countsFade = useMemo(
    () => collapse.interpolate({ inputRange: [0, countsEnd], outputRange: [1, 0], extrapolate: "clamp" }),
    [collapse, countsEnd],
  );
  const countsEndRef = useRef(countsEnd);
  countsEndRef.current = countsEnd;
  const [countsLive, setCountsLive] = useState(true);
  const countsLiveRef = useRef(true);
  const syncCountsLive = useCallback((c: number) => {
    const live = c < countsEndRef.current;
    if (live === countsLiveRef.current) return;
    countsLiveRef.current = live;
    setCountsLive(live);
  }, []);
  /* D-1542 — شفافيّةُ ما تحت النبذة: كاملةٌ مفكوكاً، صفرٌ قبل أن تدخل تحت النبذة.
     🆕 D-1607b — **أبكرُ: في نصف طيّ الصورة** (لقطةُ أحمد ٣٠ أكتوبر في منتصف الطيّ: الأرقامُ شبحٌ تحت النبذة، ثمّ «أ»). الطبقةُ السفلى
     تصعد بقدر الطيّ والعليا بـ`drop/shrink` منه — فالبطاقةُ تنزلق تحت النبذة من أوّل الطيّ؛ ثلاثةُ أخماس الطيّ كلِّه كانت تتركها
     ظاهرةً تحت الكلام. الحدُّ الأقربُ من الاثنين (ملفٌّ قصيرُ الرأس لا يتأخّر) */
  const fadeEnd = Math.max(1, Math.min(maxC * 0.6, shrink * 0.5));
  const statsFade = useMemo(
    () => collapse.interpolate({ inputRange: [0, fadeEnd], outputRange: [1, 0], extrapolate: "clamp" }),
    [collapse, fadeEnd],
  );
  /* 🆕 D-1607 — عكسُ `statsFade`: لونُ الصفحة خلف البطاقة وهي تتلاشى (انظر الحجاب في الطبقة السفلى) */
  const underVeil = useMemo(
    () => collapse.interpolate({ inputRange: [0, fadeEnd], outputRange: [0, 1], extrapolate: "clamp" }),
    [collapse, fadeEnd],
  );
  const maxCRef = useRef(0);
  maxCRef.current = maxC;
  /* D-1541 — وجهةٌ أحدثُ لا يمسحها سحبٌ أقدمُ استقرّ بعدها (`useTabAim`) — كانت `pick` تمسحها مع كلِّ قلب */
  const [aim, setAim] = useTabAim<ProfileTabKey>(active);
  /* 🆕 T628 — خطُّ التبويب يمشي مع اللوح (كمنصّة X — انظر `useTabTrack`) */
  const tabTrack = useTabTrack(shown.length, active ? shown.indexOf(active) : -1);
  const activeRef = useRef<ProfileTabKey | null>(active);
  activeRef.current = active;
  const panes = useRef(new Map<ProfileTabKey, { ref: ScrollViewInstance | null; y: number }>()).current;
  /* لوحٌ يُرى الآن أو يُسلَّح: يبدأ حيث الرأسُ الآن — مطويٌّ جزئيّاً ⇐ الموضعُ نفسُه؛ ملتصقٌ ⇐ موضعُه هو إن نزل أبعد، وإلّا حدُّ الالتصاق */
  const syncPane = useCallback(
    (k: ProfileTabKey) => {
      const p = panes.get(k);
      if (!p?.ref || k === activeRef.current) return;
      const c = collapseNow.current;
      const target = c < maxCRef.current ? c : Math.max(p.y, maxCRef.current);
      if (Math.abs(target - p.y) < 1) return;
      p.y = target;
      p.ref.scrollTo({ y: target, animated: false });
    },
    [panes],
  );
  const syncOthers = useCallback(() => {
    for (const k of panes.keys()) syncPane(k);
  }, [panes, syncPane]);
  const pick = useCallback(
    (k: ProfileTabKey) => {
      needRest();
      syncPane(k);
      setTab(k);
    },
    [syncPane, needRest],
  );
  /* 🆕 D-1544 — **اللوحُ القادم يُضبط قبل أن ينزلق** (تسجيلُ أحمد ١٣:٤٣، الثانية ١٣٫٥: فكّ الرأسَ في «المراجعات» وسحب إلى «المفضّلة»
     قبل أن يهدأ اللوح، فظهرت «المفضّلة» بموضعها القديم وعنوانُ «Shows» خلف «Joined» نصفَ ثانية حتى جاء القلب). `onSettle` لم يكن
     قد جرى، و`pick` يأتي بعد الطيران. الآن يُضبط الجارُ أوّلَ السحب (`onArm`) ومرّةً ثانيةً لحظةَ رفع الإصبع (`onAim`) */
  const aimTo = useCallback(
    (k: ProfileTabKey) => {
      needRest();
      syncPane(k);
      setAim(k);
    },
    [syncPane, setAim, needRest],
  );
  const onPaneScroll = useCallback(
    (k: ProfileTabKey, y: number) => {
      const p = panes.get(k);
      if (p) p.y = y;
      if (k !== activeRef.current) return;
      collapseNow.current = Math.max(0, Math.min(y, maxCRef.current));
      syncCountsLive(collapseNow.current);
    },
    [panes, syncCountsLive],
  );
  /* التبويبُ النشطُ تغيّر (سحبٌ أو ضغطة): الرأسُ يأخذ موضعَ لوحه الجديد، وسائرُ اللوحات تُزامَن معه */
  useEffect(() => {
    if (!active) return;
    const p = panes.get(active);
    collapseNow.current = Math.max(0, Math.min(p?.y ?? collapseNow.current, maxC));
    syncCountsLive(collapseNow.current);
    syncOthers();
  }, [active, maxC, panes, syncOthers, syncCountsLive]);
  const viewportH = height - insets.top - HEADER_H;
  /* 🆕 N3-fix — **اسحب للتحديث** (أحمد ٣٠ سبتمبر: «خليه فيه ريفريش اذا سحبته على تحت») — `usePullRefresh` نفسُه الذي في المكتبة
     واكتشف والمجتمع؛ كلُّ الألواح من حمولةٍ واحدة فمفتاحٌ واحد. الدوّارُ تحت الرأس (`headH`) لا خلفه. */
  /* T636 — السحبُ يجدّد رسمَ التقييمات وأعمالَ درجته مع الملفّ */
  const pullRefresh = usePullRefresh([key, gradesKey(username)], headH);
  /* 🆕 T741 (أحمد ٣ ديسمبر بتسجيلين: «في البروفايل ما له فايدة التحديث، أبغى أقدر أسحب مثل الفيديو الثاني بحيث أشوف الهيدر المرفوع كامل»،
     ثمّ «ب») — **على الآيفون السحبُ يمدّ الغلاف بدل التحديث**: الملفُّ يتجدّد حين يُفتح، والدوّارُ تحت التبويبات لم يكن يفيد. وأندرويد لا يتجاوز
     أوّلَ الصفحة بنفسه (لا ارتداد) فيبقى عليه السحبُ للتحديث كما كان */
  const refresh = Platform.OS === "ios" ? undefined : pullRefresh;
  /**
   * 🔴 N3-fix2 — **الضغطُ على تبويبٍ كان أبطأَ من «اكتشف»** (تسجيلُ أحمد ٣٠ سبتمبر: «اكتشف اسلس واسرع»): الخطُّ ينتقل والجسمُ يتبعه
   * بعد ٠٫٥–٠٫٨ث، وفي «اكتشف» ٠٫٣ث. **العلّة**: كلُّ ضغطةٍ (`setTab`) كانت تعيد رسمَ الألواح الخمسة كلِّها — `warmAll` يُبقيها
   * مركّبةً، وأجسامُها (سجلُّ النشاط · المراجعات · الصفوف) تُبنى من جديد لأنّ كلَّ خاصّيّةٍ فيها دالّةٌ أو عنصرٌ يولد مع الرسمة.
   * «اكتشف» ألواحُه مكوّناتٌ مستقلّةٌ لا تتغيّر خصائصُها بالضغط. **الآن مثلُه**: الأجسامُ تُبنى مرّةً لكلِّ حمولة (`useMemo` على `d`)،
   * والغلافُ `ProfilePane` مذكَّرٌ (`memo`) بخصائصَ ثابتةِ الهويّة (دوالُّ لكلِّ مفتاحٍ تُحفظ مرّةً) — فالضغطةُ تحرّك الخطَّ واللوحَ
   * ولا تمسّ ما في داخلهما. الشكلُ والحركةُ والأرقامُ كما هي.
   */
  /* 🗑️ T892 — عدّادُ «المراجعات» (T687) ذهب مع أعداد التبويبات (أحمد: «الصف بدون ارقام») — والرسمُ في لوحه كما هو */
  /* 🆕 T892 — **«صفحتك صارت أقساماً»** لصاحب الملفّ بعد التحديث: أوّلَ لوحِه الأوّل. «لاحقاً» و✕ يطويانها للأبد (في كلِّ جهاز —
     `ui_state.hints`)، و«خصّص صفحتك» يفتح وجهَ التخصيص في «تعديل الملف». الكاشُ يُرقَّع فوراً فلا تعود البطاقةُ قبل ردّ الخادم */
  const [nudgeGone, setNudgeGone] = useState(false);
  const nudgeOn = !!d?.viewer.is_me && !!d.nudge && !nudgeGone;
  const nudgeSeen = useCallback(() => {
    setNudgeGone(true);
    qc.setQueryData<ProfilePayload>(key, (p) => (p ? { ...p, nudge: false } : p));
    void write<{ ok: boolean }>("/api/v1/me/prefs/ui-state", { addHints: [PROFILE_NUDGE_HINT] } satisfies UiStateBody).catch(() => {});
  }, [qc, key]);
  const nudgeLater = useCallback(() => {
    haptic.pick();
    nudgeSeen();
  }, [nudgeSeen]);
  const nudgeGo = useCallback(() => {
    nudgeSeen();
    router.push({ pathname: "/settings/[section]", params: { section: "profile", seg: "custom" } });
  }, [nudgeSeen, router]);
  /* 🆕 T895 — «غلاف العمل» من ملفّي: الورقةُ نفسُها (`ArtSheet`) ومسارُ «من صورك» المشترك (`useArtUpload`)؛ والحفظُ يجدّد الملفّ */
  const [artFor, setArtFor] = useState<{ kind: "tv" | "movie"; id: number } | null>(null);
  const isMe = !!d?.viewer.is_me;
  const artHold = useMemo(() => (isMe ? (kind: "tv" | "movie", id: number) => setArtFor({ kind, id }) : null), [isMe]);
  const artSaved = useCallback(() => void qc.invalidateQueries({ queryKey: key }), [qc, key]);
  const artUp = useArtUpload((text, tone) => setToast({ text, tone }), artSaved);
  /* 🆕 T892 — شاراتُ الملصقات: تقييماتُه ومراجعاتُه المكتوبة (المكتوبةُ تصل مع التتمّة فتظهر خطوطُها بعدها) */
  const marks = useMemo(() => (d ? marksOf([...d.overview.ratings, ...d.reviews]) : new Map<string, TitleMark>()), [d]);
  const bodies = useMemo(() => {
    if (!d) return null;
    const o = d.viewer.is_me ? d.owner : null;
    const wait = d.partial?.withheld ?? [];
    return {
      favorites: <Favorites d={d} posterW={posterW} onTitle={openTitle} onSort={o?.fav_list_id ? (fav) => setSorting({ fav }) : undefined} />,
      overview: <Overview d={d} posterW={posterW} onTitle={openTitle} onList={openList} onPerson={openPerson} onSort={o ? (sec) => setSorting({ sec }) : undefined} />,
      /* T619 (س٦٣ «أ») — بلا خيارات: المراجعاتُ والتقييماتُ في تبويبها */
      /* 🆕 T663 — لوحٌ لم تصل صفوفُه بعدُ يُرسم انتظاراً لا فراغاً: «لا نشاط» كذبةٌ لثانية، ومجاميعُ الأسبوع ومخطّطُ الدرجات
         تُحسب من الصفوف كاملةً فلا تُرسم من بعضها */
      activity: wait.includes("activity") ? <PaneWait failed={restFailed} onRetry={needRest} /> : <ActivityList rows={d.activity} onTitle={openTitle} onReview={openWrittenReview} emptyText={t.profileEmptyActivity} bare />,
      reviews: wait.includes("reviews") ? <PaneWait failed={restFailed} onRetry={needRest} /> : <ReviewsPane username={username} posterW={posterW} rows={d.reviews} onTitle={openTitle} onLike={d.viewer.signed_in ? likeReview : undefined} onComment={openReview} onRead={openWrittenReview} />,
      lists: <ListsPane d={d} onList={openList} onMember={openMember} savedFlag={o ? { on: o.saved_lists, onToggle: setSaved } : undefined} />,
      /* 🆕 T892 — تبويباتُ الأنواع؛ «الكلّ» في «بقية الأعمال» يفتح ورقةَ الشبكة القائمة */
      series: <KindPane d={d} kind="series" posterW={posterW} onTitle={openTitle} onAll={setGrid} favTab={shown.includes("favorites")} />,
      movies: <KindPane d={d} kind="movies" posterW={posterW} onTitle={openTitle} onAll={setGrid} favTab={shown.includes("favorites")} />,
      anime: <KindPane d={d} kind="anime" posterW={posterW} onTitle={openTitle} onAll={setGrid} favTab={shown.includes("favorites")} />,
    } satisfies Record<ProfileTabKey, React.ReactNode>;
  }, [d, username, posterW, openTitle, openList, openPerson, openMember, likeReview, openReview, openWrittenReview, setSaved, t.profileEmptyActivity, restFailed, needRest, setGrid, shown]);
  /* دوالُّ كلِّ لوحٍ تُصنع مرّةً لعمر الشاشة — `panes`/`syncPane`/`onPaneScroll` ثابتةٌ أصلاً */
  const paneFns = useRef(new Map<ProfileTabKey, { register: (ref: ScrollViewInstance | null) => void; onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => void; keep: Animated.AnimatedInterpolation<number> }>()).current;
  const fnsOf = (k: ProfileTabKey) => {
    let f = paneFns.get(k);
    if (!f) {
      f = {
        register: (ref) => {
          /* المرجعُ يُعاد مع كلِّ رسم (`null` ثمّ العقدة) — الموضعُ المحفوظُ لا يُمحى معه، والمزامنةُ لعقدةٍ جديدةٍ وحدَها */
          const cur = panes.get(k);
          if (!ref) {
            if (cur) cur.ref = null;
            return;
          }
          const fresh = cur?.ref !== ref;
          panes.set(k, { ref, y: cur?.y ?? 0 });
          if (fresh && !cur) syncPane(k);
        },
        /* 🆕 D-1539 — المحرّكُ الأصليُّ يكتب القيمة؛ و`listener` يُبلغ JS بالموضع للمزامنة وحدَها */
        onScroll: Animated.event([{ nativeEvent: { contentOffset: { y: yOf(k) } } }], {
          useNativeDriver: true,
          listener: (e: NativeSyntheticEvent<NativeScrollEvent>) => onPaneScroll(k, e.nativeEvent.contentOffset.y),
        }),
        /* 🆕 D-1543 — **قارئٌ دائمٌ لقيمة اللوح** (تسجيلُ أحمد ١٣:١٧: من «المراجعات» إلى «نظرة عامّة» انفتح الرأسُ والقائمةُ نازلة،
           ثمّ لا يتحرّك): حين يترك الرأسُ قيمةَ لوحٍ لم يبقَ لها قارئ، فيحذف React Native عقدتَها من المحرّك الأصليّ
           (`__removeChild` ⇠ `__detach` ⇠ `dropAnimatedNode`)، وتمريرُ اللوح باقٍ مربوطاً بالعقدة المحذوفة؛ والعودةُ تبني عقدةً
           جديدةً لا يكتبها شيء. هذا القارئُ (شفافيّةٌ ثابتةٌ ١ على عنصرٍ بلا حجم) يُبقي للقيمة ابناً ما دام اللوحُ مرسوماً */
        keep: yOf(k).interpolate({ inputRange: [0, 1], outputRange: [1, 1] }),
      };
      paneFns.set(k, f);
    }
    return f;
  };
  const renderPane = (k: ProfileTabKey) =>
    bodies ? (
      <ProfilePane
        k={k}
        topPad={headH}
        minH={viewportH + maxC}
        bottomPad={insets.bottom + 40}
        register={fnsOf(k).register}
        onScroll={fnsOf(k).onScroll}
        keep={fnsOf(k).keep}
        onSettle={syncOthers}
        refreshControl={refresh}
      >
        {nudgeOn && k === shown[0] ? <NudgeCard onGo={nudgeGo} onLater={nudgeLater} /> : null}
        <ArtHoldCtx.Provider value={artHold}>
          <MarksCtx.Provider value={marks}>{bodies[k]}</MarksCtx.Provider>
        </ArtHoldCtx.Provider>
      </ProfilePane>
    ) : null;

  return (
    <View style={{ flex: 1, backgroundColor: tokens.bg }}>
      {/* 🆕 T708 — تدرّجُ «صمّم لونك» خلف الملفّ (أحمد: «و صفحة البروفايل») — **ما لم يكن للعضو غلاف**: الغلافُ هو رأسُ الملفّ ويذوب
          في لون الصفحة، وتدرّجٌ تحته يصنع درجةً حيث ينتهي (مراجعةُ الآيفون والأندرويد) */}
      {washOn ? <PageWash /> : null}
      {d ? (
        /* 🆕 T741 — الغلافُ يكبر من حافّته العليا بقدر السحب (`transformOrigin` أعلى): أعلاه ثابتٌ تحت الساعة وأسفلُه ينزل مع الرأس */
        <Animated.View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, height: frameH, transformOrigin: "top", transform: [{ scale: coverScale }] }}>
          <HomeCover url={d.person.cover_url} pos={d.person.cover_pos} height={coverArtH} fadeFrom={coverFadeFrom} extend={coverExt} fade={COVER_FADE} onExtent={setCoverBelow} />
        </Animated.View>
      ) : null}
      {coverWashCss ? <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, height: frameH, experimental_backgroundImage: coverWashCss }} /> : null}
      <View style={{ paddingTop: insets.top, height: insets.top + HEADER_H, flexDirection: "row", alignItems: "center", paddingHorizontal: 8 }}>
        <RoundBtn icon="back" label={t.closeLabel} onPress={back} onLongPress={home} onArt={!!d?.person.cover_url} />
        <View style={{ flex: 1 }} />
        {/* 🆕 T640 (أحمد ٢٩ نوفمبر بلقطة: «تعديل الملف تحذف والعلامة تحطه في الزاوية مكان المشاركة، والمشاركة تكون مكان الإعدادات وتحذف
            الإعدادات من هنا») — في ملفّي: القلمُ ثمّ المشاركةُ في الزاوية؛ الإعداداتُ في القائمة الجانبيّة وحدَها. ملفُّ غيري كما كان */}
        {/* 🆕 T712 (أحمد ٢ ديسمبر: «هذي احذفها من البروفايل»، و«٢أ») — ذهب زرُّ فلاتر البوسترات من هنا إلى «المظهر واللغة»: إعدادُ شكلٍ مكانُه مع السمة */}
        {d?.viewer.is_me ? <RoundBtn icon="edit" label={t.setEditProfile} /* T893 — القلمُ يفتح «التخصيص» (أحمد بلقطة القلم: «وهذا يفتح التخصيص»)، و«البيانات» بجانبه في المقسّم */
          onPress={() => router.push({ pathname: "/settings/[section]", params: { section: "profile", seg: "custom" } })} onArt={!!d.person.cover_url} dot={!!d.nudge_dot} /> : null}
        {d?.person.username ? <RoundBtn icon="share" label={t.shareLinkLabel} onPress={share} onArt={!!d.person.cover_url} /> : null}
        {/* 🆕 N2 — ⋯ ملفّ غيرك (`ProfileMenu`): رسالة · بلاغ · حظر */}
        {d && !d.viewer.is_me && d.viewer.signed_in ? <RoundBtn icon="dots" label={t.profileMenuAria} btnRef={dotsRef} onPress={() => measureAnchor(dotsRef.current, (a) => { setMenuAt(a); setMenu("menu"); })} onArt={!!d.person.cover_url} /> : null}
      </View>

      {!d ? (
        q.isError ? (
          <View style={{ alignItems: "center", gap: 12, paddingTop: 48, paddingHorizontal: PAGE_PAD }}>
            <Text muted style={{ textAlign: "center" }}>{q.error instanceof ApiError && q.error.status === 404 ? t.userNotFound : t.apiInternal}</Text>
            <Button label={t.errorRetry} variant="ghost" onPress={() => void q.refetch()} />
          </View>
        ) : (
          <View style={{ paddingHorizontal: PAGE_PAD, paddingTop: AV_DROP_BARE, gap: 12 }}>
            {/* 🆕 T627 — الهيكلُ بشكل الرأس المعتمد: الصورةُ ٨٤ في المنتصف، والاسمُ والأعدادُ تحتها في المنتصف */}
            <View style={{ alignItems: "center", gap: 8 }}>
              <View style={{ width: AV_MAX, height: AV_MAX, borderRadius: AV_MAX / 2, backgroundColor: tokens.surface2 }} />
              <View style={{ height: 20, width: "45%", borderRadius: 6, backgroundColor: tokens.surface2 }} />
              <View style={{ height: 14, width: "40%", borderRadius: 6, backgroundColor: tokens.surface2 }} />
            </View>
            <View style={{ height: 60, borderRadius: 16, backgroundColor: tokens.surface2 }} />
          </View>
        )
      ) : (
        <View style={{ flex: 1, overflow: "hidden" }}>
          {headH > 0 && !d.locked && shown.length > 0 && active ? (
            <ReviewsLive.Provider value={active === "reviews" || aim === "reviews"}>
              <TabSlide order={shown} tab={active} onTab={pick} onAim={aimTo} onArm={syncPane} perfScreen="profile" warmAll progress={tabTrack.progress} render={(k) => renderPane(k)} />
            </ReviewsLive.Provider>
          ) : headH > 0 ? (
            <ScrollView refreshControl={refresh} contentContainerStyle={{ paddingTop: headH, paddingBottom: insets.bottom + 40 }}>
              {!d.locked && shown.length === 0 ? (
                <View style={{ alignItems: "center", gap: 8, paddingVertical: 40 }}>
                  <Text muted style={{ textAlign: "center" }}>{t.profileNoTabs}</Text>
                  {/* 🆕 N3 — من أطفأ تبويباتِه كلَّها يجد بابَ مفاتيحها هنا (D-672) — «التخصيص» الأصليّة (D-1112) */}
                  {d.viewer.is_me ? (
                    <Pressable onPress={() => router.push("/settings/home")} accessibilityRole="link" hitSlop={8}>
                      <Text size={14} weight="700" color={tokens.accent} style={{ textDecorationLine: "underline" }}>{t.custTitle}</Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}
            </ScrollView>
          ) : null}
          {/* ——— الرأسُ طبقةٌ فوق اللوحات، ولا يحبس اللمسَ إلّا على أزراره ———
              🆕 D-1427 — طبقتان: العلويّةُ (الصورة · الاسم · النبذة) تُطوى ولا تغادر، والسفليّةُ (الحقائق · الأرقام · التبويبات)
              تتحرّك مع المحتوى وتنزلق تحت العلويّة حتى تلتصق التبويباتُ أسفلَها. العلويّةُ فوق السفليّة (`zIndex`) */}
          <Animated.View pointerEvents="box-none" onLayout={(e) => setHeadH(Math.round(e.nativeEvent.layout.height))} style={{ position: "absolute", top: 0, left: 0, right: 0, transform: [{ translateY: pull }] }}>
            <Animated.View
              pointerEvents="box-none"
              onLayout={(e) => setTopH(Math.round(e.nativeEvent.layout.height))}
              style={{ zIndex: 2, paddingTop: drop, transform: [{ translateY: fold.top }] }}
            >
              {/* خلفيّةُ الصفحة تظهر مع الطيّ: ما ينزلق تحت الرأس لا يُرى من خلاله.
                  🆕 D-1431 — والغلافُ يمتدّ تحتها ويذوب إلى الأسود (أحمد ١٦ أكتوبر بلقطة: «مو عاجبني اللون الأسود، خلّها فيها تدرّج
                  و يوح شوي مع الهيدر»): كان شريطُ الأزرار ينتهي بحدٍّ قاطعٍ فوق سوادٍ مسطّح. نسخةُ الغلاف مرسومةٌ في موضعه من الشاشة
                  (`coverY`)، وفوقها حجابُ الملصق بلون الصفحة يذوب في `VEIL_FADE` — والطبقةُ كلُّها معتمةٌ فلا يظهر ما ينزلق تحتها */}
              <Animated.View pointerEvents="none" style={{ position: "absolute", top: drop, left: 0, right: 0, height: topMin, overflow: "hidden", backgroundColor: tokens.bg, opacity: fold.veil }}>
                {/* 🆕 T708 — التدرّجُ نفسُه بموضعه من الشاشة: يُعاد الحجابُ إلى أعلاها ويُلغى انزياحُه (`-fold.top`) كنسخة الغلاف تحته */}
                {washOn ? <Animated.View style={{ position: "absolute", left: 0, right: 0, top: -(insets.top + HEADER_H + drop), height: frameH, experimental_backgroundImage: tokens.wash, transform: [{ translateY: Animated.multiply(fold.top, -1) }] }} /> : null}
                {d.person.cover_url ? (
                  <>
                    <Animated.View style={{ position: "absolute", left: 0, right: 0, top: -(insets.top + HEADER_H + drop), height: insets.top + coverArtH, transform: [{ translateY: fold.coverY }] }}>
                      <CoverArt url={d.person.cover_url} pos={d.person.cover_pos} />
                    </Animated.View>
                    {/* T630 — حجابُ الغلاف الناعم (`COVER_VEIL`) لا حجابُ الملصق: لا خطَّ في منتصف الطيّ (مراجعةُ الآيفون) */}
                    <Image source={COVER_VEIL} tintColor={tokens.bg} style={{ position: "absolute", left: 0, right: 0, top: 0, height: VEIL_FADE }} contentFit="fill" />
                    <View style={{ position: "absolute", left: 0, right: 0, top: VEIL_FADE, bottom: 0, backgroundColor: tokens.bg }} />
                  </>
                ) : null}
                {/* 🆕 T712 — والتدرّجُ فوق الغلاف بموضعه من الشاشة كطبقة الصفحة — فوق نسخة الغلاف وذوبانها كما هو هناك */}
                {coverWashCss ? <Animated.View style={{ position: "absolute", left: 0, right: 0, top: -(insets.top + HEADER_H + drop), height: frameH, experimental_backgroundImage: coverWashCss, transform: [{ translateY: Animated.multiply(fold.top, -1) }] }} /> : null}
              </Animated.View>
              {/* 🆕 T627 — **رأسُ «ج»: الصورةُ في الوسط** (أحمد ٢٨–٢٩ نوفمبر، الاستوديو q78 بستّ جولات ثمّ «اعتمد — والقاعدةُ في كلّ مكان»).
                  ثلاثُ خاناتٍ في صفٍّ واحد: [البداية] [الصورة] [النهاية] — الطرفان متساويان (`flex: 1`) فتبقى الصورةُ في المنتصف مهما طال
                  ما فيهما. في البداية (يمينُ العربيّة) أيقونتا الرسالة والمتابعة بلا دوائر، مقابلَ منتصف الصورة وبعيدتين عنها قليلاً (`SIDE_GAP`)؛
                  وفي ملفّي «تعديل الملفّ» على حافّة الصفحة بعيداً عن الصورة. وفي النهاية «يتابعك» كلمةً باهتةً بلا إطار. ذهب المعرّفُ (@)
                  وسطرُ الحقائق (الكأس · X · الانضمام) وإطاراتُ الأزرار — بيد صاحبها. كلُّه بالبداية والنهاية، فينعكس في الإنجليزيّة */}
              <View pointerEvents="box-none" style={{ paddingHorizontal: PAGE_PAD, flexDirection: "row", alignItems: "center" }}>
                <Animated.View
                  pointerEvents="box-none"
                  style={{
                    flex: 1,
                    minWidth: 0,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "flex-end",
                    /* الطيُّ: يبقى مقابلَ منتصف الصورة وهي تصغر من أعلاها، ويقترب منها بقدر ما نقص من نصف قطرها */
                    transform: [{ translateX: fold.startX }, { translateY: fold.avY }],
                  }}
                >
                  {/* T640 — «تعديل الملفّ» خرج من هنا (القلمُ في الشريط أعلاه)، فخانةُ البداية في ملفّي فارغة.
                      ⚖️ **والهوامشُ داخل الخانة لا عليها**: هامشُ خانةٍ مرنةٍ يُحسب من عرضها، فكانت خانةُ المتابِعين أعرضَ بـ٢٤ وتُزيح الصورةَ
                      ١٢ نقطةً عن منتصف الاسم (لقطةُ أحمد) — الآن الخانتان متساويتان حرفاً والهامشُ في غلافٍ داخليّ */}
                  {d.viewer.is_me || !d.viewer.signed_in || d.person.system || d.relation.blocked_by_me || d.relation.blocked_me ? null : (
                    /* 🆕 D-1380 → T627 — الرسالةُ ثمّ المتابعة، بلا دوائر: المتابعةُ صفراءُ قبلها وبيضاءُ بصحٍّ بعدها، وإلغاؤها يُسأل عنه.
                       خانةُ الأيقونة أعرضُ من رسمها (`BARE_W`): يُطرح نصفُ الفرق كي يبقى البُعدُ المرئيُّ `SIDE_GAP` */
                    /* 🆕 T753 — **«متابعة» بنصّها** (r2-board-follow المعتمد — الجوّالُ والآيباد): زرٌّ أصفرُ «＋ متابعة»، وبعدها «✓ تتابعه»
                       بإطار، ولحسابٍ خاصٍّ «طلبتَ» باهتة؛ والرسالةُ أيقونتُها بجانبه كما كانت. الأيقونةُ وحدها كانت لا تُقرأ فعلاً */
                    <View style={{ flexShrink: 1, minWidth: 0, flexDirection: "row", alignItems: "center", marginEnd: 8 }}>
                      <BareBtn icon="mail" label={t.msgOpenAria(name)} dim={d.viewer.can_message === false} locked={d.viewer.can_message === false} onPress={message} ink={artInk} inkFade={fold.veil} />
                      <FollowPill
                        room={Math.floor((width - PAGE_PAD * 2 - AV_MAX) / 2) - 8 - BARE_W}
                        state={d.relation.following ? "following" : d.relation.requested ? "requested" : "none"}
                        label={d.relation.following ? t.unfollowAria(name) : d.relation.requested ? t.followRequested : t.followAria(name)}
                        busy={follow.isPending}
                        onPress={() => (d.relation.following ? setMenu("unfollow") : follow.mutate(!d.relation.requested))}
                      />
                    </View>
                  )}
                </Animated.View>
                {/* 🆕 N3 — صورةُ ملفّي بابُ تعديله (D-571)؛ ولزائري لا رابط.
                    T627 — تصغر من حافّتها العليا وهي في المنتصف: المركزُ يصعد بنصف ما نقص ثمّ تُصغَّر حوله (لا انزياحَ جانبيّ بعد اليوم) */}
                <Animated.View pointerEvents="box-none" style={{ transform: [{ translateY: fold.avY }, { scale: fold.avScale }] }}>
                  <Pressable
                    /* لزائري الصورةُ صورة: لا تحبس اللمس فيصل التمريرُ من فوقها إلى اللوح (كما كانت).
                       T744 — إلّا أن تكون له صورةٌ تُعرض: عندها تُلمس فتُفتح (`Pressable` لا يمنع السحبَ الذي يبدأ عليه) */
                    pointerEvents={d.viewer.is_me || avatarViewable || hasHarvest ? "auto" : "none"}
                    disabled={!d.viewer.is_me && !avatarViewable && !hasHarvest}
                    onPress={() =>
                      d.viewer.is_me
                        ? router.push("/settings/profile")
                        : hasHarvest && harvestFor
                          ? router.push({ pathname: "/stats-story", params: { from: "profile", scope: "month", member: harvestFor } })
                          : setAvatarOpen(true)
                    }
                    accessibilityRole={d.viewer.is_me || avatarViewable || hasHarvest ? "button" : undefined}
                    accessibilityLabel={d.viewer.is_me ? t.setEditProfile : hasHarvest ? (locale === "en" ? "Monthly wrapped" : "ملخص الشهر") : avatarViewable ? t.profileViewPhoto : undefined}
                    /* T747 — الحلقةُ بلون الهويّة تقول «هنا قصّة» قبل الضغط */
                    style={({ pressed }) => ({ width: AV_MAX, height: AV_MAX, borderRadius: AV_MAX / 2, overflow: "hidden", borderWidth: 3, borderColor: hasHarvest ? tokens.accent : avatarRing, backgroundColor: tokens.surface2, alignItems: "center", justifyContent: "center", transform: [{ scale: pressed ? 0.95 : 1 }] })}
                  >
                    {!d.person.hide_name && d.person.avatar_url ? (
                      <Image source={avatarSource(d.person.avatar_url)} style={{ width: "100%", height: "100%" }} contentFit="cover" contentPosition={{ top: `${d.person.avatar_pos ?? 50}%`, left: "50%" }} cachePolicy="memory-disk" /* D-1243 — قبل ملصقات الصفوف: كانت تنتظر دورَها خلف ~٢٠ ملصقاً فتظهر دائرةً رماديّةً ~٠٫٣ث */ priority="high" />
                    ) : (
                      <Icon name="people" size={Math.round(AV_MAX * 0.36)} color={tokens.muted} />
                    )}
                  </Pressable>
                </Animated.View>
                <Animated.View
                  pointerEvents="box-none"
                  style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", justifyContent: "flex-start", transform: [{ translateX: fold.endX }, { translateY: fold.avY }] }}
                >
                  <View style={{ width: Math.max(0, SIDE_GAP - 8) }} />
                  {/* 🆕 T631 (س٨٢ — أحمد ٢٩ نوفمبر: «احذف المتابعون ومتابَع، واكتفِ بهذه العلامة، وتكون يسار الشخص: أيقونة ورقم الذين يتابعونه
                      فقط») — رمزُ الأشخاص وعددُ المتابِعين مقابلَ الأيقونتين، وضغطُه يفتح صفحةَ المتابعين الكاملة. وفي ملفّي نقطةٌ صفراء حين
                      تنتظرني طلبات؛ ومن أخفى قوائمَه: الرقمُ بقفلٍ ولا يُفتح (`hide_follow_lists` — وصاحبُ الملفّ يفتح قوائمَه دائماً) */}
                  {/* 🆕 T760 (أحمد ٤ ديسمبر «١أ»): الحسابُ الخاصُّ المغلقُ دوني — الخادمُ يخفي العددَ فيصل صفراً (`follow_stats` تحترم
                      `can_view_profile`)، فكان «👥 0» كاذباً. الآن علامةُ الأشخاص والقفلُ مكانَ الرقم، ولا تُفتح */}
                  <FollowersBtn
                    onArt={coverExt > 0 && coverBelow > 0}
                    ink={artInk}
                    artFade={fold.veil}
                    value={d.counts.followers}
                    hidden={privateHidden}
                    locked={(d.person.hide_follow_lists || privateHidden) && !d.viewer.is_me}
                    dot={d.viewer.is_me && pendingRequests > 0}
                    label={privateHidden ? t.privateFollowersAria : `${num(d.counts.followers, locale)} ${countNoun(locale, "followers", d.counts.followers, t.followersLabel)}`}
                    onPress={openFollows}
                  />
                </Animated.View>
                {/* 🆕 T631 (س٨٢ «و» — أحمد اختار من ستّة أماكن) — **«يتابعك» شارةٌ على أسفل الصورة**، وسطَها. خارجَ الصورة المصغَّرة (لا
                    تصغر معها إلى ٨ عند الطيّ — مراجعةُ الهندسة)، تصعد مع مركزها وتتلاشى أوّلَ الطيّ كالأعداد والنبذة. أرضيّتُها لونُ الصفحة
                    تحت الرقاقة الشفّافة فلا يُرى الوجهُ من خلالها */}
                {!d.viewer.is_me && d.relation.follows_me ? (
                  <Animated.View
                    pointerEvents="none"
                    style={{ position: "absolute", left: 0, right: 0, top: AV_MAX - 12, alignItems: "center", opacity: countsFade, transform: [{ translateY: fold.nameY }] }}
                  >
                    <View style={{ borderRadius: radius.pill, backgroundColor: tokens.bg }}>
                      <StatusPill size="sm" label={t.followsYouTag} color={tokens.muted} />
                    </View>
                  </Animated.View>
                ) : null}
              </View>
              {/* الاسمُ في المنتصف تحت الصورة، ويصعد معها بقدر ما نقص منها. الشارةُ تتبع خطَّ الاسم لا لغةَ الجهاز (`NameRow`):
                  يمينَه للاسم الإنجليزيّ ويسارَه للعربيّ (أحمد: «مو مهم لغة الجهاز، الأهم لغة الاسم») */}
              {/* T631 — شارةُ «يتابعك» تنزل ١٠ تحت الصورة: الاسمُ ينزل معها كي لا تلامسه */}
              <Animated.View pointerEvents="box-none" style={{ paddingHorizontal: PAGE_PAD, marginTop: !d.viewer.is_me && d.relation.follows_me ? 16 : 8, alignItems: "center", transform: [{ translateY: fold.nameY }] }}>
                <View pointerEvents="box-none" style={{ maxWidth: "100%" }}>
                  <NameRow name={name} gap={4}>
                    {/* 🆕 D-1381 — الاسمُ الطويلُ يصغر حتى ٠٫٦٥ ليظهر كاملاً مع الشارة؛ T510 — والسطرُ ٢٨ كي لا تُقصّ العلامات */}
                    <View pointerEvents="none" style={{ flexShrink: 1, minWidth: 0 }}>
                      <Text fixed size={NAME_SIZE} weight="700" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.65} style={{ lineHeight: NAME_SIZE + 8, textAlign: "center" }}>{name}</Text>
                    </View>
                    {d.person.hide_name ? null : (
                      /* T510 — الصفُّ يمرّر اللمسَ إلى شارة GOLD وحدها (تفتح لوحةَ الداعمين) */
                      /* ترتيبُ الشارات بينها يتبع خطَّ الاسم أيضاً كبقيّة المواضع (مراجعةُ أندرويد) */
                      /* T855 — وعلامةُ X بعدها (حسابٌ وثّق X) تلتقط ضغطتَها كذلك */
                      <View pointerEvents={identityFlags(d.person).gold || d.person.x ? "box-none" : "none"} style={{ flexDirection: nameIsRtl(name) !== I18nManager.isRTL ? "row-reverse" : "row", alignItems: "center", gap: 4 }}>
                        <IdentityBadges flags={identityFlags(d.person)} nameSize={NAME_SIZE} nameFixed onGold={openSupporters} />
                        {d.person.x ? <XMark nameSize={NAME_SIZE} nameFixed handle={d.person.x.handle} url={d.person.x.url} /> : null}
                      </View>
                    )}
                  </NameRow>
                </View>
              </Animated.View>
              {/* 🆕 T627 — الأعدادُ ثمّ النبذةُ في المنتصف. يصعدان مع الاسم ويتلاشيان أوّلَ الطيّ (`countsFade`) ولا يلتقطان لمساً مطويّاً،
                  ويطوي الرأسُ ارتفاعَهما (`belowH` في `shrink`) — فالرأسُ المطويُّ صورةٌ صغيرةٌ واسمٌ تحتها كما في التصميم المعتمد */}
              <Animated.View
                pointerEvents={countsLive ? "box-none" : "none"}
                /* مطويّاً لا يُقرأ ما لا يُرى (مراجعةُ الآيفون) */
                accessibilityElementsHidden={!countsLive}
                importantForAccessibility={countsLive ? "auto" : "no-hide-descendants"}
                onLayout={(e) => setBelowH(Math.round(e.nativeEvent.layout.height))}
                style={{ opacity: countsFade, transform: [{ translateY: fold.nameY }] }}
              >
                {/* 🗑️ T631 — سطرُ «N المتابِعون · N متابَع» حُذف (س٨٢): الرقمُ صار بجانب الصورة، وعددُ من يتابعهم في صفحة المتابعين */}
                {d.person.bio ? <Text autoDir size={BIO_SIZE} pointerEvents="none" style={{ paddingHorizontal: PAGE_PAD, marginTop: 6, lineHeight: BIO_SIZE + 6, textAlign: "center", maxWidth: BIO_MAX_W, alignSelf: BIO_MAX_W ? "center" : undefined }}>{d.person.bio}</Text> : null}
              </Animated.View>
              {/* 🆕 T510 — **سطرُ «♡ داعم لوبز منذ …» حُذف** (أحمد ٢٢ نوفمبر: «سطر الداعمين الذهبي احذفه .. إذا أحد ضغط على قولد يوديه
                  لصفحة الداعمين»): نقضٌ لـD-gold-perks «٣ ب» بيد صاحبه — والبابُ إلى اللوحة صار شارةَ GOLD نفسَها (`onGold`) */}
              {/* ما تحت النبذة يبدأ بعدها بقليل: فراغٌ ثابتٌ يطويه انزياحُ النبذة نفسُه */}
              {/* 🆕 T731 — ١٢ لا ٤ (أحمد «زيد الهامش بين النص والجدول زيادة بسيطة»): النبذةُ كانت تلاصق إطارَ الأرقام */}
              <View pointerEvents="none" style={{ height: 12 }} />
            </Animated.View>

            <Animated.View pointerEvents="box-none" style={{ zIndex: 1, transform: [{ translateY: Animated.multiply(collapse, -1) }] }}>
            {/* 🆕 D-1607 — **لونُ الصفحة يحلّ محلَّ ما يتلاشى** (تسجيلُ أحمد ٣٠ أكتوبر: الرأسُ مطويٌّ وهو يرفع اللوحَ قليلاً، فانفتح بين
                الرأس والتبويبات شقٌّ يُرى منه الغلاف). الطبقةُ السفلى بلا خلفيّة، وبطاقةُ الأرقام تصير شفّافةً عند ثلاثة أخماس الطيّ
                (D-1542) — فما بين ثلاثة الأخماس والالتصاق فراغٌ يكشف الغلافَ المرسومَ خلف كلِّ شيء. هذا الحجابُ يظهر بالقدر الذي تختفي
                به البطاقة: مفكوكاً لا يُرى (ذوبانُ الغلاف كما هو)، ومطويّاً لونُ الصفحة. على المحرّك الأصليّ كأخيه `statsFade` */}
            {/* 🆕 D-1607b — **ويمتدّ فوق الطبقة بتدرّجٍ لا بحافّة** (لقطةُ أحمد ٣٠ أكتوبر: شريطٌ رماديٌّ بحدٍّ واضحٍ خلف النبذة في منتصف
                الطيّ). الغلافُ صار يمتدّ حتى النبذة (D-1607)، والطبقةُ العليا شفّافةٌ فيُرى من خلفها كما هو، والسفلى بلون الصفحة — فالتقاؤهما
                خطّ. الآن يسبقها `UNDER_FADE` من حجاب الملصق نفسِه (`VEIL`) يذوب من الشفّاف إلى لون الصفحة: الغلافُ يعتم خلف النبذة شيئاً
                فشيئاً ولا حدّ */}
            <Animated.View pointerEvents="none" style={{ position: "absolute", top: -UNDER_FADE, bottom: 0, left: 0, right: 0, opacity: underVeil, ...(washPage && !hasCover ? { overflow: "hidden" as const, backgroundColor: tokens.bg } : null) }}>
              {washPage && hasCover ? (
                /* 🆕 T712 — **مع غلافٍ يبقى رأسُ الحجاب ناعماً** (المراجعة: صندوقٌ معتمٌ بحافّةٍ قاطعة كان سيعود خلف النبذة في منتصف الطيّ —
                   ما أصلحه D-1607b): الذوبانُ نفسُه ملوّناً بلون التدرّج حيث يبلغ الحجابُ تمامَه (`fadeEnd`) — أقربُ موضعٍ يُرى فيه —  ثمّ أرضُ الصفحة بتدرّجها المثبّت بالشاشة */
                <>
                  <Image source={COVER_VEIL} tintColor={washTint(insets.top + HEADER_H + topH - fadeEnd)} style={{ position: "absolute", left: 0, right: 0, top: 0, height: UNDER_FADE }} contentFit="fill" />
                  <View style={{ position: "absolute", left: 0, right: 0, top: UNDER_FADE - 1, bottom: 0, overflow: "hidden", backgroundColor: tokens.bg }}>
                    {pageWash ? <Animated.View style={{ position: "absolute", left: 0, right: 0, top: -(insets.top + HEADER_H + topH - 1), height: frameH, experimental_backgroundImage: pageWash, transform: [{ translateY: collapse }] }} /> : null}
                  </View>
                </>
              ) : washPage ? (
                /* 🆕 T708 — بلا غلافٍ لا ذوبانَ يُحتاج: الحجابُ لونُ الصفحة بتدرّجها، والتدرّجُ مثبّتٌ بالشاشة — الطبقةُ السفلى تبدأ بعد العليا
                   (`topH`) وتصعد بالطيّ (`-collapse`)، فيُعاد إلى أعلى الشاشة ويُلغى صعودُه */
                <Animated.View style={{ position: "absolute", left: 0, right: 0, top: -(insets.top + HEADER_H + topH - UNDER_FADE), height: frameH, experimental_backgroundImage: pageWash, transform: [{ translateY: collapse }] }} />
              ) : (
                <>
                  <Image source={COVER_VEIL} tintColor={tokens.bg} style={{ position: "absolute", left: 0, right: 0, top: 0, height: UNDER_FADE }} contentFit="fill" />
                  <View style={{ position: "absolute", left: 0, right: 0, top: UNDER_FADE - 1, bottom: 0, backgroundColor: tokens.bg }} />
                </>
              )}
            </Animated.View>
            <View pointerEvents="box-none">
            {/* 🆕 N2-fix — طلب متابعتي وطلبُه قائم: القرارُ هنا أيضاً (الإشعارُ يفتح هذا الملفّ) */}
            {d.relation.requested_me ? (
              <View style={{ marginHorizontal: PAGE_PAD, marginTop: 12, padding: 12, borderRadius: radius.card, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.bg, flexDirection: "row", alignItems: "center", gap: 10 }}>
                <Icon name="people" size={18} color={tokens.accent} />
                <Text size={13} style={{ flex: 1 }} numberOfLines={2}>{t.notifRequest(name)}</Text>
                <Button size="sm" label={t.requestAccept} busy={request.isPending && request.variables === true} onPress={() => request.mutate(true)} />
                <Button size="sm" variant="ghost" label={t.requestReject} busy={request.isPending && request.variables === false} onPress={() => request.mutate(false)} />
              </View>
            ) : null}
            {/* 🆕 D-1542 — **يتلاشى وهو يدخل تحت الرأس** (أحمد ٢٣ أكتوبر: «بعد ما انزل تحت واطلع فوق… زي القطعه»): الرأسُ العلويُّ
                فوقه فيقصّه بحدٍّ حادّ؛ يختفي قبل أن يبلغ الحدّ (ثلاثةُ أخماس الطيّ) ويعود حين يُفكّ — على المحرّك الأصليّ. الضغطُ لا يتغيّر */}
            <Animated.View pointerEvents="box-none" style={{ opacity: statsFade }}>
              <StatsCard stats={stats} onStat={onStat} />
            </Animated.View>

            {/* 🆕 N2-fix2 — الحظرُ يُقال صريحاً: من حظرتُه (ومعه رفعُ الحظر) · ومن حظرني «غير متاح» */}
            {d.relation.blocked_by_me || d.relation.blocked_me ? (
              <View pointerEvents="box-none" style={{ margin: PAGE_PAD, marginTop: 20, padding: 20, borderRadius: radius.card, borderWidth: 1, borderColor: tokens.border, alignItems: "center", gap: 10 }}>
                <Icon name="shield" size={24} color={d.relation.blocked_by_me ? tokens.error : tokens.muted} />
                <Text size={14} style={{ textAlign: "center", lineHeight: 20 }}>{d.relation.blocked_by_me ? t.profileBlockedByMe : t.profileBlockedMe}</Text>
                {d.relation.blocked_by_me ? <Button size="sm" variant="ghost" label={t.unblockButton} busy={unblock.isPending} onPress={() => unblock.mutate()} /> : null}
              </View>
            ) : d.locked ? (
              <View pointerEvents="none" style={{ margin: PAGE_PAD, marginTop: 20, padding: 20, borderRadius: radius.card, borderWidth: 1, borderColor: tokens.border, alignItems: "center", gap: 8 }}>
                <Icon name="shield" size={24} color={tokens.muted} />
                <Text size={15} weight="700">{t.privateCoverTitle}</Text>
                <Text size={13} muted style={{ textAlign: "center" }}>{d.relation.requested ? t.privateCoverHintRequested : t.privateCoverHint}</Text>
              </View>
            ) : null}
          </View>

            {/* 🆕 T708 — مع التدرّج يكون شريطُ التبويبات شفّافاً: خلفه حجابُ الطبقة السفلى (`underVeil`) يحمل التدرّجَ ويعتم بقدر الطيّ —
                فلا خطَّ عرضيّاً بلون الأرض مفكوكاً، ولا يُرى ما ينزلق تحته مطويّاً (المراجعة: يبلغ الحجابُ تمامَه قبل الالتصاق) */}
            <View style={{ backgroundColor: washPage ? undefined : tokens.bg }} onLayout={(e) => setBarH(Math.round(e.nativeEvent.layout.height))}>
            {!d.locked && shown.length > 0 ? (
              /* 🔴 N1-fix3 — **التبويباتُ تملأ العرضَ حتى الحافّة** (أحمد بلقطة ٢٩ سبتمبر: «أماكنها لاصقة في بعض.. المفترض مالية المكان لين
                 أقصى اليمين»): كانت متلاصقةً في البداية وفراغٌ بعدها. الآن كلُّ تبويبٍ يأخذ نصيبَه من العرض (`flexGrow`) والخطُّ تحت
                 نصيبه كلِّه — ويبقى الصفُّ قابلاً للتمرير إن ضاق العرضُ عن خمسةٍ بأعدادها (خطٌّ كبير · شاشةٌ صغيرة). */
              <ReadingRow showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 8 }} style={{ borderBottomWidth: 1, borderBottomColor: tokens.divider, marginTop: 14 }}>
                {shown.map((k, i) => {
                  const on = k === (aim ?? active);
                  return (
                    <Pressable
                      key={k}
                      onPress={() => {
                        if (k === active) return;
                        /* 🔴 N3-fix2 — بلا اهتزاز (أحمد ٣٠ سبتمبر: «فيها ثقل حتى فالاحساس .. مع اهتزاز»): شريطُ «اكتشف» والمكتبة
                           والمجتمع لا يهتزّ عند الضغط — كان هذا الشريطُ وحدَه يهتزّ، فتُحسّ الضغطةُ أثقلَ من أخواتها */
                        pick(k);
                      }}
                      onLayout={tabTrack.onTabLayout(i)}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: on }}
                      style={{ flexGrow: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5, paddingVertical: 11, paddingHorizontal: 8, borderBottomWidth: 2, borderBottomColor: on && !tabTrack.ready ? tokens.accent : "transparent" }}
                    >
                      {/* 🆕 T892 — الاسمُ وحده بلا عدد (أحمد ٩ ديسمبر: «الصف بدون ارقام») — الأعدادُ في بطاقة الأرقام فوقه */}
                      <Text size={14} weight={on ? "700" : "600"} color={on ? tokens.fg : tokens.muted}>{tabMeta[k].label}</Text>
                    </Pressable>
                  );
                })}
                {tabTrack.underline(tokens.accent)}
              </ReadingRow>
            ) : null}
            </View>
            </Animated.View>
          </Animated.View>
        </View>
      )}

      {grid && d ? (
        <GridSheet
          d={d}
          which={grid}
          posterW={posterW}
          width={width}
          startY={gridY}
          onClose={() => {
            setGridY(0);
            setGrid(null);
          }}
          onTitle={(k, id, y) => {
            gridBack.current = { which: grid, y };
            setGrid(null);
            openTitle(k, id);
          }}
        />
      ) : null}
      {sorting && d && sortItems.length > 1 ? (
        <ReorderSheet items={sortItems} onClose={() => setSorting(null)} onDone={(keys) => ("fav" in sorting ? saveFav(sorting.fav, keys) : saveSec(sorting.sec, keys))} />
      ) : null}
      {menu === "unfollow" && d ? (
        <Sheet title={t.unfollowConfirm(name)} onClose={() => setMenu(null)}>
          <Button
            label={t.unfollowConfirmGo}
            variant="ghost"
            onPress={() => {
              setMenu(null);
              follow.mutate(false);
            }}
          />
        </Sheet>
      ) : null}
      {avatarOpen && d && avatarViewable && d.person.avatar_url ? (
        <PhotoViewer image={{ url: d.person.avatar_url, key: d.person.avatar_url }} who={name} onClose={() => setAvatarOpen(false)} />
      ) : null}
      {menu === "menu" && menuAt && d ? (
        /* 🆕 D-1626 — تنسدل من ⋯ في الرأس (`DropMenu`) لا من أسفل الشاشة. «رسالة» خرجت من القائمة إلى دائرتها في صفِّ
           الهويّة (D-1380). البلاغُ نموذجٌ والحظرُ تأكيد — يبقيان ورقتين بعد القائمة («٢أ») */
        <DropMenu
          anchor={menuAt}
          onClose={() => setMenu(null)}
          rows={[
            ...(d.person.system
              ? []
              : [{ key: "report", icon: "shield" as const, label: reported ? t.reportDone : t.reportUserOption, tone: "accent" as const, dim: reported, onPress: () => (reported ? setMenu(null) : setMenu("report")) }]),
            d.relation.blocked_by_me
              ? { key: "unblock", icon: "shield", label: t.unblockButton, tone: "accent", onPress: () => { setMenu(null); unblock.mutate(); } }
              : { key: "block", icon: "close", label: t.blockOption, tone: "danger", tint: true, onPress: () => setMenu("block") },
          ]}
        />
      ) : null}
      {menu === "report" && d ? (
        <Sheet title={t.reportUserTitle} onClose={() => setMenu(null)}>
          <Text size={12} muted style={{ lineHeight: 18, marginBottom: 10 }}>{t.reportUserBody}</Text>
          <TextInput maxFontSizeMultiplier={SYSTEM_FONT_CAP}
            value={reason}
            onChangeText={(v) => setReason(v.slice(0, REPORT_REASON_MAX))}
            placeholder={t.reportReasonPlaceholder}
            accessibilityLabel={t.reportReasonPlaceholder}
            placeholderTextColor={tokens.muted}
            multiline
            maxLength={REPORT_REASON_MAX}
            textAlignVertical="top"
            style={{ minHeight: 80, backgroundColor: tokens.surface2, borderWidth: 1, borderColor: tokens.border, borderRadius: radius.control, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: tokens.fg, textAlign: I18nManager.isRTL ? "right" : "left" }}
          />
          <Button style={{ marginTop: 12 }} label={t.reportSend} busy={report.isPending} onPress={() => report.mutate()} />
        </Sheet>
      ) : null}
      {menu === "block" && d ? (
        <Sheet title={t.blockConfirmTitle} onClose={() => setMenu(null)}>
          <Text size={13} muted style={{ lineHeight: 19, marginBottom: 14 }}>{t.blockConfirmBody}</Text>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Button style={{ flex: 1 }} variant="ghost" label={t.cancelLabel} onPress={() => setMenu(null)} />
            <Button style={{ flex: 1 }} variant="danger" label={t.blockConfirmButton} busy={block.isPending} onPress={() => block.mutate()} />
          </View>
        </Sheet>
      ) : null}
      {/* 🆕 T895 — «غلاف العمل» بضغطةٍ طويلةٍ على ملصقٍ في ملفّي */}
      {artFor ? (
        <ArtSheet
          kind={artFor.kind}
          id={artFor.id}
          onPlus={() => setArtFor(null)}
          onClose={() => setArtFor(null)}
          onSaved={artSaved}
          onUpload={(w, cur) => void artUp.upload(artFor.kind, artFor.id, w, cur, () => setArtFor(null))}
        />
      ) : null}
      {artUp.cropUi}
      {toast ? <Toast text={toast.text} tone={toast.tone} bottom={insets.bottom + 16} /> : null}
    </View>
  );
}

/* ——————————————————— أجزاءُ الرأس ——————————————————— */

function RoundBtn({ icon, label, onPress, onLongPress, onArt, btnRef, dot = false }: { icon: "back" | "share" | "edit" | "dots" | "palette"; label: string; onPress: () => void; onLongPress?: () => void; onArt: boolean; btnRef?: React.RefObject<ViewInstance | null>; /** 🆕 T892 — نقطةٌ ذهبيّةٌ على القلم حتى يُفتح «التخصيص» */ dot?: boolean }) {
  const { tokens } = useApp();
  const fg = onArt ? "#fff" : tokens.fg;
  return (
    <Pressable ref={btnRef} onPress={onPress} onLongPress={onLongPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={4} style={({ pressed }) => [{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.7 : 1 }]}>
      {icon === "back" ? (
        <BackChevron color={fg} />
      ) : (
        <Icon name={icon} size={20} color={fg} />
      )}
      {dot ? <View pointerEvents="none" style={{ position: "absolute", top: 7, end: 7, width: 9, height: 9, borderRadius: 5, backgroundColor: tokens.accent, borderWidth: 1.5, borderColor: onArt ? "rgba(0,0,0,0.35)" : tokens.bg }} /> : null}
    </Pressable>
  );
}

/** لوحُ تبويبٍ في `TabSlide`: تمريرٌ رأسيٌّ خاصٌّ به، يبدأ بفراغٍ بطول الرأس، وطولُه يكفي ليلتصق الشريطُ أيّاً كان محتواه */
const ProfilePane = React.memo(function ProfilePane({
  topPad,
  minH,
  bottomPad,
  register,
  onScroll,
  keep,
  onSettle,
  refreshControl,
  children,
}: {
  k: ProfileTabKey;
  topPad: number;
  minH: number;
  bottomPad: number;
  register: (ref: ScrollViewInstance | null) => void;
  onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
  keep: Animated.AnimatedInterpolation<number>;
  onSettle: () => void;
  refreshControl?: React.ReactElement<React.ComponentProps<typeof RefreshControl>>;
  children: React.ReactNode;
}) {
  return (
    <Animated.ScrollView
      ref={register}
      refreshControl={refreshControl}
      onScroll={onScroll}
      scrollEventThrottle={16}
      onScrollEndDrag={onSettle}
      onMomentumScrollEnd={onSettle}
      showsVerticalScrollIndicator={false}
      /* 🔴 D-1245 — **بلا فصلِ ما تحت الشاشة هنا** (تجربةٌ تُحكم بالتسجيل): D-1240 أضافه لهذا اللوح ولجذرَي «نظرة عامّة»
         و«المفضّلة»، وتسجيلُ أحمد ٣ أكتوبر (بعد D-1244) يُظهر الصفَّ الذي يقطعه طرفُ الشاشة السفليّ — وحدَه — بصناديقَ فارغةٍ
         وبلا أيقونة عنوانه ٤ إطارات في كلِّ دخول، والصفّان فوقه حاضران من أوّل إطار. الظنّ: أندرويد يعدّه خارج الشاشة في
         الرسمة الأولى ويلصقه في التالية. الفصلُ باقٍ في الرئيسيّة و«اكتشف» (D-1236/D-1238) حيث قيس نفعُه. */
      contentContainerStyle={{ paddingTop: topPad, paddingBottom: bottomPad, minHeight: minH + bottomPad }}
    >
      <Animated.View pointerEvents="none" style={{ position: "absolute", width: 0, height: 0, opacity: keep }} />
      {children}
    </Animated.ScrollView>
  );
});

/** 🆕 D-1380 → T627 — **فعلٌ في صفِّ الصورة بلا دائرة** (أحمد ٢٩ نوفمبر: «شيل الإطار من الأيقونات»): رمزٌ ٢٠ ولمسُه ٤٤ بالهامش.
 *  المتابعةُ قبلها بلون التمييز وحدها (الدعوةُ الوحيدة في الصفّ)، والخاصُّ المقفل باهتٌ بقفلٍ صغير */
/** خانةُ الأيقونة ٤٤×٤٤ بنفسها لا بالهامش: الآيفون لا يمدّ `hitSlop` خارجَ حدود الأب (صفٌّ ارتفاعُه ٣٠) — مراجعةُ الآيفون.
 *  والاثنتان متلاصقتان فلا يتداخل لمسُهما، ومركزاهما على ٤٤ */
const BARE_W = 44;
/* 🆕 T640 — ظلُّ نصٍّ فوق الغلاف وغشاوتُه (`assets/text-scrim.png`: أسودُ ٠٫٤٠ في الوسط يذوب إلى صفر) */
const ART_SHADOW = { textShadowColor: "rgba(0,0,0,0.6)", textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 } as const;
const TEXT_SCRIM = require("../../assets/text-scrim.png");
/* 🆕 T710 — **في الثيم الفاتح: حبرٌ داكنٌ بإطارٍ أبيضَ خفيف بدل الأبيض على غشاوةٍ داكنة** (أحمد ٢ ديسمبر بلقطة «12»: «خلها سودا و إطار
   ابيض خفيف ضل» — «١أ» الفاتح وحده): الغلافُ في الفاتح يذوب إلى الأبيض تحت العدد تماماً، فالأبيضُ يختفي فيه والغشاوةُ الداكنةُ بقعةٌ
   رماديّة. الظلُّ الأبيضُ يفصل الحرفَ الداكن عن أسفلِ غلافٍ داكن */
const INK_HALO = { textShadowColor: "rgba(255,255,255,0.9)", textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 3 } as const;
/** الأيقونةُ صورةٌ لا نصّ فلا ظلَّ لها: أربعُ نسخٍ بيضاءُ مزاحةٌ بنقطةٍ خلفها ترسم الإطار */
function HaloIcon({ name, size, color }: { name: React.ComponentProps<typeof Icon>["name"]; size: number; color: string }) {
  return (
    <View style={{ width: size, height: size }}>
      {[[-1, 0], [1, 0], [0, -1], [0, 1]].map(([x, y]) => (
        <View key={`${x}${y}`} pointerEvents="none" style={{ position: "absolute", left: x, top: y }}>
          <Icon name={name} size={size} color="rgba(255,255,255,0.85)" />
        </View>
      ))}
      <Icon name={name} size={size} color={color} />
    </View>
  );
}
/** T709 — عكسُ حجاب الطيّ: ١ والرأسُ مفكوك (الغلافُ تحته)، ٠ مطويّاً (لونُ الصفحة تحته) */
function inkOut(fade?: Animated.AnimatedInterpolation<number>) {
  return fade ? fade.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) : 1;
}

/**
 * T709 — **نسختان تتبادلان مع الطيّ** للثيم الفاتح: نسخةٌ بحبر الصفحة تظهر مطويّاً، وفوقها نسخةُ الغلاف (🆕 T710: الحبرُ نفسُه بإطاره
 * الأبيض) تظهر مفكوكاً. لونٌ لا يُحرَّك على المحرّك الأصليّ، فالتبادلُ بالشفافيّة كالغشاوة (`artFade`). الطبقةُ العليا لا تلتقط لمساً.
 * 🆕 T710 — **السفلى ثابتةٌ لا تتلاشى** (مراجعةُ الآيفون والأندرويد): النسختان صارتا حبراً واحداً، وتلاشيهما معاً كان يُبهت العددَ في
 * منتصف الطيّ (نصفٌ فوق نصفٍ ≈ ثلاثةُ أرباع). العليا تطابق السفلى مفكوكاً، فلا يتغيّر غيرُ ذلك.
 */
function InkSwap({ fade, row = false, children }: { fade?: Animated.AnimatedInterpolation<number>; row?: boolean; children: (art: boolean) => React.ReactNode }) {
  const lay = row ? ({ flexDirection: "row", alignItems: "center", gap: 5, flexShrink: 1 } as const) : ({ alignItems: "center", justifyContent: "center" } as const);
  return (
    <View style={row ? { flexShrink: 1 } : null}>
      <Animated.View style={lay}>{children(false)}</Animated.View>
      <Animated.View pointerEvents="none" style={[lay, { position: "absolute", left: 0, right: 0, top: 0, bottom: 0, opacity: inkOut(fade) }]}>{children(true)}</Animated.View>
    </View>
  );
}

function BareBtn({ icon, label, onPress, accent = false, dim = false, locked = false, busy = false, ink = false, inkFade }: { icon: "mail" | "chat" | "person-plus" | "person-check" | "clock"; label: string; onPress: () => void; accent?: boolean; dim?: boolean; locked?: boolean; busy?: boolean; /** T709/T710 — فوق الغلاف الممتدّ في الثيم الفاتح: حبرُ الصفحة بإطارٍ أبيض، ويسقط الإطارُ مع الطيّ */ ink?: boolean; inkFade?: Animated.AnimatedInterpolation<number> }) {
  const { tokens } = useApp();
  const base = accent ? tokens.accent : dim ? tokens.muted : tokens.fg;
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy, disabled: busy }}
      style={({ pressed }) => ({ width: BARE_W, height: BARE_W, alignItems: "center", justifyContent: "center", opacity: busy ? 0.6 : pressed ? 0.6 : 1, transform: [{ scale: pressed ? 0.92 : 1 }] })}
    >
      {ink ? (
        /* 🆕 T710 — كجاره العدد: في الفاتح حبرُ الصفحة بإطارٍ أبيضَ فوق الغلاف بلا غشاوة، فلا يختلف طرفا الصورة */
        <InkSwap fade={inkFade}>{(art) => (art ? <HaloIcon name={icon} size={20} color={base} /> : <Icon name={icon} size={20} color={base} />)}</InkSwap>
      ) : (
        <Icon name={icon} size={20} color={base} />
      )}
      {locked ? (
        <View style={{ position: "absolute", bottom: 8, end: 7, width: 11, height: 11, borderRadius: 6, backgroundColor: tokens.bg, alignItems: "center", justifyContent: "center" }}>
          <Icon name="lock" size={8} color={tokens.muted} />
        </View>
      ) : null}
    </Pressable>
  );
}

/**
 * 🆕 T753 — زرُّ المتابعة بنصّه (r2-board-follow): ٣٦ ارتفاعاً لا ٤٤ كي يتّسع مع الرسالة في خانةٍ نصفُها عرضُ الشاشة بلا الصورة
 * (٣٧٥ ⇐ ~١٣٠)، وبعد المتابعة رمزٌ وحده حين لا تتّسع الكلمة، وخلفيّةٌ معتمةٌ دائماً فيُقرأ فوق الغلاف في الثيمين. النصُّ بسطرٍ واحدٍ يُختصر ولا يدفع الصورةَ عن الوسط.
 */
function FollowPill({ state, label, busy, onPress, room }: { state: "none" | "following" | "requested"; label: string; busy: boolean; onPress: () => void; /** العرضُ المتاح للزرّ في خانته (بعد الرسالة والهامش) */ room: number }) {
  const { t, tokens } = useApp();
  const on = state === "none";
  /* «تابِع» أقصرُ من «متابعة» (الكلمةُ نفسُها في بطاقات البحث). وبعد المتابعة أو الطلب في خانةٍ لا تتّسع لكلمتها (٣٧٥ — مراجعةُ الوكيل)
     يبقى الرمزُ وحده (✓ · ساعة) واسمُه للقارئ الآليّ — الدعوةُ إلى المتابعة وحدها تُكتب دائماً */
  const word = state === "following" ? t.followingPill : state === "requested" ? t.followRequestedPill : t.followPill;
  /* 🆕 T892 — بعد المتابعة رمزُ شخصٍ مع صحٍّ وحده دائماً (أحمد ٩ ديسمبر: «بدون كلمة تتابعه فقط ايقونه شخص مع صح») — واسمُه للقارئ الآليّ */
  const bare = state === "following" || (!on && room < 82);
  /* T892 — رمزُ «تتابعه» بلون التمييز كما في التصميم المعتمد (الحدُّ والخلفيّةُ كما هما) */
  const ink = on ? tokens.onAccent : state === "requested" ? tokens.muted : tokens.accent;
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy, disabled: busy, selected: state === "following" }}
      hitSlop={4}
      style={({ pressed }) => ({
        flexShrink: 1,
        height: 36,
        minWidth: 36,
        paddingHorizontal: bare ? 0 : 10,
        borderRadius: radius.md,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 4,
        backgroundColor: on ? tokens.accent : tokens.surface,
        borderWidth: on ? 0 : 1,
        borderColor: tokens.border,
        opacity: busy ? 0.6 : pressed ? 0.8 : 1,
      })}
    >
      <Icon name={state === "following" ? "person-check" : state === "requested" ? "clock" : "plus"} size={state === "following" ? 18 : 14} color={ink} />
      {bare ? null : (
        <Text size={13} weight={on ? "800" : "700"} color={ink} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={{ flexShrink: 1 }}>{word}</Text>
      )}
    </Pressable>
  );
}

/* 🗑️ T640 — `EditLink` («تعديل الملفّ» بجانب الصورة) حُذف: القلمُ في شريط الأعلى مكانَ المشاركة (أحمد ٢٩ نوفمبر) */

/**
 * 🆕 T631 (س٨٢) — **رقمُ المتابِعين بجانب الصورة**: رمزُ الأشخاص والعدد (مختصرٌ من الألف)، لمسُه ٤٤×٤٤ بنفسه (الآيفون لا يمدّ
 * `hitSlop` خارج أبيه — درسُ T627). يحلّ محلّ سطر الأعداد بكلماته (`CountBtn` — T502 · T625 · T630). القفلُ رمزٌ صغيرٌ على الرمز
 * (كالرسالة المقفلة)، والنقطةُ الصفراءُ طلباتٌ تنتظر صاحبَ الملفّ.
 */
function FollowersBtn({ value, label, locked, hidden = false, dot, onPress, onArt = false, ink = false, artFade }: { value: number; label: string; locked: boolean; /** 🆕 T760 — العددُ مخفيٌّ (حسابٌ خاصٌّ مغلق): القفلُ مكانَ الرقم بعد العلامة */ hidden?: boolean; dot: boolean; onPress: () => void; /** 🆕 T640 — فوق الغلاف الممتدّ: ظلٌّ وغشاوة */ onArt?: boolean; /** T709/T710 — الثيمُ فاتح: العددُ بإطارٍ أبيض فوق الغلاف، ويسقط الإطارُ مع الطيّ */ ink?: boolean; /** حجابُ الطيّ (٠ → ١): الغشاوةُ تختفي حين يصير ما تحت العدد لونَ الصفحة */ artFade?: Animated.AnimatedInterpolation<number> }) {
  const { t, tokens, locale } = useApp();
  /* ⚖️ T644 (أحمد ٢٩ نوفمبر: «هذي العلامة رجعها بدال كلمة متابع») — نقضُ T636 «بلا أيقونة»: علامةُ الأشخاص ثمّ الرقم، بلا كلمة.
     القفلُ قبلهما لمن أخفى قوائمه، ونقطةُ الطلبات على طرف الرقم. السطرُ يُختصر ولا يخرج عن الحافّة (٣٢٠ مع «999K») */
  /* `art`: فوق الغلاف (علامةٌ بيضاءُ وظلّ) · `white`: والرقمُ أبيضُ أيضاً (الثيمُ الفاتح — في الداكن حبرُ الصفحة أبيضُ أصلاً) */
  /* `art`: فوق الغلاف في الداكن (علامةٌ بيضاءُ وظلّ) · 🆕 T710 `halo`: فوقه في الفاتح — حبرُ الصفحة الداكنُ بإطارٍ أبيض (`INK_HALO`) */
  const body = (art: boolean, halo = false) => (
    <>
      {locked && !hidden ? (halo ? <HaloIcon name="lock" size={12} color={tokens.muted} /> : <Icon name="lock" size={12} color={tokens.muted} />) : null}
      {/* 🆕 T644 (أحمد ٢٩ نوفمبر بلقطة «👥 17»: «هذي العلامة رجعها بدال كلمة متابع» ← «نفذ»): علامةُ الأشخاص في البداية بدل الكلمة —
          بلون الرقم نفسِه، والكلمةُ تبقى لقارئ الشاشة في `accessibilityLabel` */}
      {halo ? <HaloIcon name="people" size={18} color={tokens.fg} /> : <Icon name="people" size={18} color={art ? "rgba(255,255,255,0.92)" : tokens.fg} />}
      {hidden ? (
        /* القفلُ بحجم الرقم وبلون الحبر الخافت — يقرأ «مخفيّ» لا «صفر» */
        halo ? <HaloIcon name="lock" size={16} color={tokens.muted} /> : <Icon name="lock" size={16} color={art ? "rgba(255,255,255,0.85)" : tokens.muted} />
      ) : (
      <View style={{ flexShrink: 1 }}>
        <Text size={15} weight="700" numberOfLines={1} maxFontSizeMultiplier={1.15} style={[{ flexShrink: 1 }, halo ? INK_HALO : art ? ART_SHADOW : null]}>
          {/* السقفُ على الابنين أيضاً: `Text` يضع سقفَه الافتراضيّ على كلِّ ابنٍ فيغلب سقفَ الأب (مراجعةُ أندرويد) */}
          <Text size={15} weight="700" maxFontSizeMultiplier={1.15} style={{ fontVariant: ["tabular-nums"] }}>{compactNum(value, locale)}</Text>
          {/* 🗑️ T644 — كلمةُ «متابع» بعد الرقم (T636/T640): العلامةُ قبله تقولها */}
        </Text>
        {dot ? <View style={{ position: "absolute", top: -1, end: -8, width: 7, height: 7, borderRadius: 4, backgroundColor: tokens.accent }} /> : null}
      </View>
      )}
    </>
  );
  return (
    <Pressable
      onPress={onPress}
      disabled={locked}
      accessibilityRole="button"
      accessibilityLabel={dot ? `${label} · ${t.followsPendingAria}` : label}
      accessibilityState={{ disabled: locked }}
      style={({ pressed }) => ({ minHeight: 44, minWidth: 44, paddingHorizontal: 8, flexDirection: "row", alignItems: "center", gap: 5, flexShrink: 1, opacity: pressed ? 0.6 : 1 })}
    >
      {/* 🆕 T640 («النص تبع متابع يكون خلفه ظل» — «أ»): فوق الغلاف ظلُّ نصٍّ ناعم (0 1 3 · ٠٫٦) وغشاوةٌ بيضاويّةٌ داكنةٌ تذوب حوله —
          الظلُّ وحده لا يكفي فوق غلافٍ فاتح (مراجعةُ التصميم). بلا غلاف: حبرٌ عاديّ */}
      {/* 🆕 T710 — الغشاوةُ الداكنةُ للداكن وحده: في الفاتح يقرأ الحبرُ الداكنُ بإطاره على ذوبان الغلاف الأبيض */}
      {onArt && !ink ? (
        <Animated.View pointerEvents="none" style={{ position: "absolute", left: -18, right: -18, top: -8, bottom: -8, opacity: artFade ? artFade.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) : 1 }}>
          <Image source={TEXT_SCRIM} style={{ width: "100%", height: "100%" }} contentFit="fill" />
        </Animated.View>
      ) : null}
      {ink ? <InkSwap fade={artFade} row>{(art) => body(false, art)}</InkSwap> : body(onArt)}
    </Pressable>
  );
}

/* 🗑️ T627 — **سطرُ الهويّة حُذف ثانيةً** (الكأسُ · X · الانضمام — أحمد ٢٩ نوفمبر في الاستوديو q78: «احذف علامة الكاس و احذف علامة اكس»،
   ثمّ «اعتمد»). نقضٌ لـT625 بيد صاحبه؛ البياناتُ باقيةٌ في الحمولة والويبُ كما هو. */
/* 🗑️ D-1607 — **سطرُ الحقائق حُذف** (أحمد ٣٠ أكتوبر: «الصف الي فيه الانضمام و تويتر و ٣ أسابيع في التوب احذفه بالكامل»، ثمّ «١ أ»):
   «عضو منذ» وعلامةُ X الموثَّقة والمراتبُ الأسبوعيّة وورقتُها خرجت من الملفّ في التطبيق — لا تنتقل إلى مكانٍ آخر. البياناتُ باقيةٌ في
   الحمولة (`weekly_ranks` · `person.x` · `joined_at`) والويبُ كما هو. */

/* ——————————————————— التبويبات ——————————————————— */

const asItem = (x: ProfileTitle | ProfileShow): CardItem => ({
  key: `${x.media_type}-${x.tmdb_id}`,
  kind: x.media_type,
  id: x.tmdb_id,
  title: x.title,
  posterPath: x.poster_path,
  /* تقدّمُ صاحب الملفّ على ملصقه (`PosterCard.progress` في الويب) — الخيطُ خيطُه لا القارئ */
  progress: "progress" in x ? x.progress : 0,
  completed: "progress" in x ? x.progress >= 100 : false,
  dropped: false,
  /* 🆕 T523 — قرصُ الحلقة التالية كالمكتبة («١٩ مثل ف المكتبة»): «وين واصل» صاحبُ الملفّ — صيغتُها في المكتبة حرفاً */
  next: "next" in x && x.next ? `S${x.next.s} E${x.next.e}` : undefined,
});

/* 🆕 N3 — مفاتيحُ الترتيب بصيغة الويب (`sectionKeyOf` · `listItemKey`) — ما تكتبه الورقةُ هو ما يقرؤه الخادمُ بحرفه */
type FavRow = "shows" | "movies" | "anime";
type SortSec = ProfileSectionOrderBody["section"];
const favKey = (x: ProfileTitle) => `${x.media_type}-${x.tmdb_id}`;
const showKey = (x: ProfileShow) => sectionKeyOf.show(x.tmdb_id);
const listKey = (l: ProfileList) => sectionKeyOf.list(l.id);
/** يرتّب بالمفاتيح، وما لم تذكره يُذيَّل بترتيبه (`applySectionOrder` نفسُها) — فالتفاؤلُ والجلبُ اللاحقُ يتّفقان */
function byKeys<T>(xs: T[], keyOf: (x: T) => string, keys: string[]): T[] {
  const at = new Map(keys.map((k, i) => [k, i] as const));
  const ranked = xs.filter((x) => at.has(keyOf(x))).sort((a, b) => at.get(keyOf(a))! - at.get(keyOf(b))!);
  return [...ranked, ...xs.filter((x) => !at.has(keyOf(x)))];
}

/**
 * عنوانُ صفّ — 🆕 N3: **ومقبضُ الترتيب في طرفه لصاحب الملفّ** (`onSort` — الويب: زرُّ `grip` ١٨ في خانة `action`)، أو ما يُمرَّر
 * مكانَه (`action` — رايةُ المحفوظات). المقبضُ لا يرفع الصفّ: هامشُه السالبُ يُبقي العنوانَ على ارتفاعه.
 */
function SectionHead({ icon, label, onSort, action, top = 22 }: { icon: string; label: string; onSort?: () => void; action?: React.ReactNode; /** 🆕 T687 — رأسُ صفّ «التقييمات» في المراجعات يلي خطَّه الفاصل */ top?: number }) {
  const { t, tokens } = useApp();
  const sort = onSort
    ? () => {
        haptic.pick();
        onSort();
      }
    : undefined;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: PAGE_PAD, marginTop: top, marginBottom: 10 }}>
      <Pressable onPress={sort} disabled={!sort} style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Icon name={iconOr(icon, "list")} size={16} color={tokens.accent} />
        <Text size={17} weight="700" numberOfLines={1} style={{ flexShrink: 1 }}>{label}</Text>
      </Pressable>
      {action ??
        (sort ? (
          <Pressable
            onPress={sort}
            accessibilityRole="button"
            accessibilityLabel={t.listReorder}
            hitSlop={4}
            style={({ pressed }) => ({ width: 36, height: 36, marginVertical: -9, marginEnd: -8, borderRadius: 18, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.6 : 1 })}
          >
            <Icon name="grip" size={18} color={tokens.muted} />
          </Pressable>
        ) : null)}
    </View>
  );
}

/**
 * 🆕 D-1325 — **صفُّ الملفّ يبني ما يظهر منه لا كلَّه** (تسجيلان من أحمد ٨ أكتوبر على ملفّات الأعضاء: ثِقلٌ عند الدخول،
 * والخروجُ «سريعٌ مزعج»). المقيسُ إطاراً بإطار: الرجوعُ يقف ٢٢٠–٢٥٠ms ثمّ يُرسم من حركة الـ٢٠٠ms إطارٌ واحد (الخروجُ
 * من الإعدادات: ١٢ إطاراً بلا توقّف)؛ والدخولُ يقف ٢٠٠ms ويُرسم من انزلاقه إطاران.
 *
 * **السبب في العدّ**: كان الصفُّ `ScrollView` يركّب بطاقاتِه كلَّها — وسقفُ البطاقات الافتراضيُّ «الكلّ» — فملفٌّ فيه ٧٩
 * مسلسلاً و٦٤ فيلماً يركّب فوق ١٥٠ بطاقةً بصورها والظاهرُ منها ثلاثٌ ونصفٌ في كلِّ صفّ؛ وهي نفسُها ما يعيد أندرويد
 * وصلَه حين يُكشف الملفُّ الذي تحت. **الآن قائمةٌ أفقيّةٌ افتراضيّة**: ما يملأ العرضَ وواحدة، والباقي عند السحب.
 *
 * ⚖️ **لا ينقض «تنفكّ سوى»** (D-1240/D-1241): المؤجَّلُ خارج الشاشة أفقيّاً، والشاشةُ الأولى تُرسم كاملةً في التزامٍ
 * واحد كما كانت. ولا فصلَ رأسيّاً (D-1245 باقٍ). ⚠️ مبنيٌّ على العدّ لا على قياسِ جهاز — الحَكَمُ تسجيلٌ بعده.
 */
function useRailLayout(posterW: number) {
  const { width } = useWindowDimensions();
  const step = posterW + GAP;
  return {
    first: Math.ceil(width / step) + 1,
    getItemLayout: (_: unknown, index: number) => ({ length: step, offset: PAGE_PAD + step * index, index }),
  };
}
/* كلُّ خانةٍ تحمل فجوتَها بعدها (ليطابق `getItemLayout` حرفاً) — فالطرفُ الأخيرُ ينقص فجوة */
const RAIL_PAD = { paddingStart: PAGE_PAD, paddingEnd: PAGE_PAD - GAP } as const;
/* 🆕 T606 — والصفُّ القصيرُ يبدأ من اليمين على الآيفون بالعربيّ (`railGrow`) */
const RAIL_PAD_GROW = railGrow(RAIL_PAD);

function Rail({ items, posterW, onTitle }: { items: (ProfileTitle | ProfileShow)[]; posterW: number; onTitle: (k: "tv" | "movie", id: number) => void }) {
  const { first, getItemLayout } = useRailLayout(posterW);
  /* 🆕 D-1478 — على الآيفون بالعربيّ يقف الصفُّ في غير أوّله فيبدو فارغاً (لقطةُ أحمد ١٩ أكتوبر) — التثبيتُ المشترك */
  const { props: pinProps } = useRtlRailPin<ProfileTitle | ProfileShow>();
  const press = useCallback((it: CardItem) => onTitle(it.kind, it.id), [onTitle]);
  const renderItem = useCallback(
    ({ item }: { item: ProfileTitle | ProfileShow }) => (
      <View style={{ width: posterW + GAP }}>
        {/* 🆕 T892 — شارةُ التقييم والمراجعة على كلِّ ملصقٍ في الملفّ */}
        <MarkedPoster item={asItem(item)} width={posterW} onPress={press} />
      </View>
    ),
    [posterW, press],
  );
  return (
    <FlatList
      horizontal
      data={items}
      renderItem={renderItem}
      keyExtractor={railKey}
      getItemLayout={getItemLayout}
      initialNumToRender={first}
      maxToRenderPerBatch={first}
      windowSize={3}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={RAIL_PAD_GROW}
      {...pinProps}
    />
  );
}
const railKey = (x: { media_type: string; tmdb_id: number }) => `${x.media_type}-${x.tmdb_id}`;

/**
 * 🆕 T663 — لوحٌ ينتظر تتمّةَ الحمولة (`partial.withheld`) — دوّارٌ هادئٌ بلون النصّ الخافت، كانتظار مخطّط الدرجات.
 * وإن تعذّرت التتمّة: «حاول مجدداً» بشكلها في مخطّط الدرجات (T645) — الكلمةُ نفسُها والشكلُ نفسُه.
 */
function PaneWait({ failed, onRetry }: { failed: boolean; onRetry: () => void }) {
  const { t, tokens } = useApp();
  if (!failed) return <ActivityIndicator color={tokens.muted} style={{ paddingVertical: 40 }} />;
  return (
    <View style={{ alignItems: "center", paddingVertical: 40 }}>
      <Pressable onPress={onRetry} accessibilityRole="button" hitSlop={12}>
        <Text size={14} weight="700" color={tokens.accent}>{t.errorRetry}</Text>
      </Pressable>
    </View>
  );
}

function Empty({ text }: { text: string }) {
  return <Text muted style={{ textAlign: "center", paddingVertical: 40, paddingHorizontal: PAGE_PAD }}>{text}</Text>;
}

/** المفضّلة: مسلسلاتُه وأفلامُه بترتيبه (`favorites.order` — D-564) ثمّ الأنمي يذيّلهما (D-941) */
function Favorites({ d, posterW, onTitle, onSort }: { d: ProfilePayload; posterW: number; onTitle: (k: "tv" | "movie", id: number) => void; onSort?: (row: FavRow) => void }) {
  const { t } = useApp();
  const f = d.favorites;
  if (!f.shows.length && !f.movies.length && !f.anime.length) return <Empty text={t.profileEmptyFavorites} />;
  const rows: { key: FavRow; icon: string; label: string; items: ProfileTitle[] }[] = [
    ...f.order.map((k) => (k === "shows" ? { key: k, icon: "tv", label: t.shortShows, items: f.shows } : { key: k, icon: "film", label: t.shortMovies, items: f.movies })),
    { key: "anime" as const, icon: "torii", label: t.discoverTabAnime, items: f.anime },
  ];
  return (
    <View>
      {rows.filter((r) => r.items.length).map((r) => (
        <View key={r.key}>
          {/* 🆕 N3 — «صفُّ مفضّلةٍ يُرتَّب من عنوانه» (`FavoritesRail` — D-567): العنوانُ والمقبضُ يفتحان الورقة */}
          <SectionHead icon={r.icon} label={r.label} onSort={onSort && r.items.length > 1 ? () => onSort(r.key) : undefined} />
          <Rail items={r.items} posterW={posterW} onTitle={onTitle} />
        </View>
      ))}
    </View>
  );
}

/** نظرةٌ عامّة: أقسامُه بترتيبه (`sections` — D-581)، وسقفُ البطاقات في الصفّ تفضيلُه (`display.cards` — D-152) */
function Overview({
  d,
  posterW,
  onTitle,
  onList,
  onPerson,
  onSort,
}: {
  d: ProfilePayload;
  posterW: number;
  onTitle: (k: "tv" | "movie", id: number) => void;
  onList: (id: string) => void;
  onPerson: (id: number) => void;
  /** 🆕 N3 — لصاحب الملفّ: مقبضُ ترتيب الأقسام الخمسة (`SectionReorderButton` — «التقييمات» لا تُرتَّب في الويب) */
  onSort?: (sec: SortSec) => void;
}) {
  const { t, tokens } = useApp();
  const listW = useListCardW();
  const router = useRouter(); // D-1488 — بطاقةُ «خصّص ملفك»
  const meta = profileSectionMeta(t);
  const cap = <T,>(xs: T[]) => (d.display.cards == null ? xs : xs.slice(0, d.display.cards));
  const o = d.overview;
  const body = (s: ProfileSectionKey): React.ReactNode => {
    switch (s) {
      case "shows":
        return o.shows.length ? <Rail items={cap(o.shows)} posterW={posterW} onTitle={onTitle} /> : null;
      case "movies":
        return o.movies.length ? <Rail items={cap(o.movies)} posterW={posterW} onTitle={onTitle} /> : null;
      case "anime":
        return o.anime.length ? <Rail items={cap(o.anime)} posterW={posterW} onTitle={onTitle} /> : null;
      case "artists":
        return o.artists.length ? (
          <ReadingRow showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: PAGE_PAD, gap: 14 }}>
            {cap(o.artists).map((a) => {
              const img = profileUrl(a.profile_path, "w185");
              return (
                <Pressable key={a.person_id} onPress={() => onPerson(a.person_id)} accessibilityRole="link" style={{ width: 78, alignItems: "center", gap: 6 }}>
                  <View style={{ width: 72, height: 72, borderRadius: 36, overflow: "hidden", backgroundColor: tokens.surface2, alignItems: "center", justifyContent: "center" }}>
                    {img ? <Image source={{ uri: img }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" /> : <Icon name="people" size={24} color={tokens.muted} />}
                  </View>
                  <Text size={11} numberOfLines={2} style={{ textAlign: "center" }}>{a.name ?? ""}</Text>
                </Pressable>
              );
            })}
          </ReadingRow>
        ) : null;
      case "lists":
        return o.lists.length ? (
          <ReadingRow showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: PAGE_PAD, gap: GAP }}>
            {cap(o.lists).map((l) => (
              <View key={l.id} style={{ width: listW }}>
                <ListCard card={listCardOf(l, t)} onPress={() => onList(l.id)} />
              </View>
            ))}
          </ReadingRow>
        ) : null;
      case "ratings":
        /* T892 — شارةُ الملصق بدل «حبّة» التقييم (`RatingPill`) */
        return o.ratings.length ? <MarkedRail items={cap(o.ratings).map(reviewItem)} posterW={posterW} onTitle={onTitle} /> : null;
      case "activity":
        /* 🆕 T892 — «النشاط» أوّلَ النظرة العامّة: آخرُ ما شاهده (حتى الحلقة) أو قيّمه أو راجعه، وسطرٌ تحت كلِّ ملصق */
        return o.activity?.length ? <MarkedRail items={o.activity.map((r) => activityItem(r, t, false))} posterW={posterW} onTitle={onTitle} /> : null;
    }
  };
  const blocks = d.sections.map((s) => ({ s, node: body(s) })).filter((b) => b.node);
  const countOf = (s: ProfileSectionKey) => (s === "ratings" || s === "activity" ? 0 : o[s].length);
  /* 🆕 N3 — ما أخفيتَه تراه أنت وحدك (D-152): ما ليس في ترتيبك يُرسم صفّاً منقّطاً بشارته — الويبُ تحت الأقسام */
  const hidden = d.viewer.is_me ? PROFILE_SECTIONS.filter((s) => !d.sections.includes(s)) : [];
  return (
    <View>
      {blocks.length ? (
        blocks.map(({ s, node }) => (
          <View key={s}>
            <SectionHead
              icon={meta[s].icon}
              label={s === "ratings" ? t.profileTopRated : meta[s].label}
              onSort={onSort && s !== "ratings" && s !== "activity" && countOf(s) > 1 ? () => onSort(s as SortSec) : undefined}
            />
            {node}
          </View>
        ))
      ) : (
        <Empty text={t.profileEmptyOverview} />
      )}
      {hidden.length ? (
        <View style={{ paddingHorizontal: PAGE_PAD, marginTop: 20, gap: 10 }}>
          {hidden.map((s) => (
            <View key={s} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 14, borderRadius: radius.card, borderWidth: 1, borderStyle: "dashed", borderColor: tokens.border }}>
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Icon name={iconOr(meta[s].icon, "list")} size={16} color={tokens.muted} />
                  <Text size={14} weight="700" muted numberOfLines={1} style={{ flexShrink: 1 }}>{meta[s].label}</Text>
                </View>
                <Text size={12} muted>{t.profileHiddenHint}</Text>
              </View>
              <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, borderWidth: 1, borderColor: tokens.border }}>
                <Text size={12} muted>{t.profileHiddenBadge}</Text>
              </View>
            </View>
          ))}
        </View>
      ) : null}
      {/* 🆕 D-1488 — «خصّص ملفك» آخرَ «نظرة عامة»: لصاحب الملفّ ما لم يرتّب؛ تفتح «الرئيسيّة والملفّ» على تبويب الملفّ */}
      {/* T892 — وبطاقةُ «صفحتك صارت أقساماً» قائمةٌ: دعوتان إلى الشيء نفسِه في صفحةٍ واحدة تكرار */}
      {d.viewer.is_me && d.customize_hint && !d.nudge ? (
        <Pressable
          onPress={() => router.push({ pathname: "/settings/[section]", params: { section: "home", tab: "profile" } })}
          accessibilityRole="link"
          style={{ marginHorizontal: PAGE_PAD, marginTop: 20, borderWidth: 1, borderStyle: "dashed", borderColor: tokens.border, borderRadius: 12, paddingVertical: 16, paddingHorizontal: 12, alignItems: "center" }}
        >
          <Text size={14} muted style={{ textAlign: "center" }}>{t.customizeProfileHint}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/* ——————————————————— T892: شارةُ الملصق وتبويباتُ الأنواع ——————————————————— */

/**
 * 🆕 T892 — بطاقةُ التنبيه بعد التحديث (التصميمُ المعتمد): عنوانٌ وسطرٌ وزرّان و✕. **الأزرارُ من مصنع الأزرار** (`Button` —
 * أساسيٌّ و«شبحيّ») والإطارُ بلون العلامة الخفيف كتلميح المرّة الواحدة (`OneTimeHint`) — لا شكلٌ ثالث.
 */
function NudgeCard({ onGo, onLater }: { onGo: () => void; onLater: () => void }) {
  const { t, tokens } = useApp();
  return (
    <View style={{ marginHorizontal: PAGE_PAD, marginTop: 16, borderRadius: radius.card, borderWidth: 1, borderColor: tokens.accent + "40", backgroundColor: tokens.accent + "0D", padding: 14, gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
        <Icon name="sparkle-star" size={18} color={tokens.accent} />
        <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
          <Text size={15} weight="700">{t.profileNudgeTitle}</Text>
          <Text size={13} muted style={{ lineHeight: 19 }}>{t.profileNudgeBody}</Text>
        </View>
        <Pressable onPress={onLater} accessibilityRole="button" accessibilityLabel={t.closeLabel} hitSlop={10} style={{ width: 28, height: 28, marginTop: -4, marginEnd: -6, alignItems: "center", justifyContent: "center" }}>
          <Icon name="close" size={16} color={tokens.muted} />
        </Pressable>
      </View>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Button label={t.profileNudgeGo} size="sm" onPress={onGo} style={{ flex: 1 }} />
        <Button label={t.profileNudgeLater} size="sm" variant="ghost" onPress={onLater} style={{ flex: 1 }} />
      </View>
    </View>
  );
}

/**
 * 🆕 T892 — **شارةُ الملصق** (تصميمُ أحمد «٢»: خلفيّةٌ سوداءُ وكلُّ ما فيها بلون العلامة والنجمةُ ممتلئة) — بدل `RatingPill`.
 * تقييمٌ ومراجعة: الرقمُ والنجمةُ والخطوط؛ تقييمٌ وحدَه: الرقمُ والنجمة؛ مراجعةٌ وحدَها: الخطوط. لا هذا ولا ذاك: لا شارة.
 * **الرسمُ بـSvg لا بأيقونات الصور**: أحمد اشترط أن «أعلاها مساوٍ لبعض وأسفلها مساوٍ لبعض» — والنجمةُ والخطوطُ ارتفاعُهما ١٠ بالضبط
 * كارتفاع أرقام خطّ ١٤، وأيقونةُ PNG تحمل هامشاً داخليّاً يكسر المحاذاة.
 */
/** 🆕 T899 (أحمد ٩ ديسمبر: «صغّر التقييم والنجمة والخطوط درجة») — ٩ بعد ١٠، ومقاسُ الرقم ١٣ بعد ١٤ */
const MARK_H = 9;
const MARK_DIGIT = 13;
/** 🆕 T898 — نزولُ رقم الشارة على الآيفون، من مقاس خطّه (انظر `TitleMarkBadge`) */
const MARK_DIGIT_DROP = 0.18;
function MarkStar({ color }: { color: string }) {
  return (
    <Svg width={MARK_H} height={MARK_H} viewBox="3 3 18 17.5">
      <Polygon points="12 3 14.8 9 21 9.7 16.4 14 17.7 20.5 12 17.3 6.3 20.5 7.6 14 3 9.7 9.2 9" fill={color} stroke={color} strokeWidth={1.2} strokeLinejoin="round" />
    </Svg>
  );
}
function MarkLines({ color }: { color: string }) {
  /* الخطوطُ «حقّ الرفيو» — الثلاثةُ تبدأ وتنتهي داخل المربّع نفسِه فلا يزيد ارتفاعُها على النجمة */
  return (
    <Svg width={10} height={MARK_H} viewBox="0 0 22 20">
      <Path d="M2 2.5h18M2 10h18M2 17.5h12" stroke={color} strokeWidth={4} strokeLinecap="round" fill="none" />
    </Svg>
  );
}
/**
 * 🆕 T899 (لقطةُ أحمد ٩ ديسمبر: «نزّل التقييم خلّه على نفس الخطّ معها بالمسطرة») — **الشارةُ على خطّ قرص الحلقة «S2 E1»**: القرصُ
 * داخل الملصق (أعلى ٨ وارتفاع ٢٤ من داخل حدّه ١)، والشارةُ فوق غلافه الخارجيّ — فبُعدُها ٩ = ٨ + الحدّ، وارتفاعُها ٢٤ مثله،
 * فأعلاهما وأسفلهما على خطٍّ واحد. والزجاجُ أخفُّ درجةً (٠٫٦٨ بعد ٠٫٨٢ — «ودرجة بسيطة شفافية»)
 */
function TitleMarkBadge({ mark }: { mark: TitleMark | undefined }) {
  const { tokens, locale } = useApp();
  if (!mark || (mark.rating == null && !mark.review)) return null;
  return (
    <View
      pointerEvents="none"
      style={{ position: "absolute", top: 9, start: 9, height: 24, flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, borderRadius: 12, backgroundColor: "rgba(0,0,0,0.68)", borderWidth: 1, borderColor: withAlpha(tokens.accent, 0.45) }}
    >
      {mark.rating != null ? (
        <>
          {/* 🆕 T898 (لقطةُ أحمد ٩ ديسمبر: «هذي لازم تكون على صفّ واحد») — **الرقمُ ينزل إلى خطّ النجمة على الآيفون**: صعودُ Poppins
              أطولُ من هبوطه، والسطرُ مقصوصٌ إلى ١٦، فيقع الرقمُ فوق وسط الشارة — قيس في اللقطة نحو ٢٫٥ نقطة (٠٫١٨ من مقاس الخطّ).
              الإزاحةُ نسبةٌ من المقاس كي تبقى صحيحةً مع خطّ النظام الأكبر، والشارةُ بحجمها. أندرويد يحسب سطرَه بغير هذا ولم يُقَس — لا يُمسّ */}
          <Text size={MARK_DIGIT} weight="800" color={tokens.accent} style={{ lineHeight: 15, includeFontPadding: false, fontVariant: ["tabular-nums"], ...(Platform.OS === "ios" ? { transform: [{ translateY: MARK_DIGIT * MARK_DIGIT_DROP * Math.min(PixelRatio.getFontScale(), SYSTEM_FONT_CAP) }] } : null) }}>{num(mark.rating, locale)}</Text>
          <MarkStar color={tokens.accent} />
        </>
      ) : null}
      {mark.review ? <MarkLines color={tokens.accent} /> : null}
    </View>
  );
}
/** لونٌ بشفافيّة — رموزُ الثيم سداسيّة (`#rrggbb`)، وما سواها يمرّ كما هو */
function withAlpha(hex: string, a: number) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** شاراتُ صاحب الملفّ بمفتاح العمل — تقرؤها الصفوفُ كلُّها من سياقٍ واحد فلا تُمرَّر خاصّيّةً في كلِّ لوح */
const MarksCtx = createContext<Map<string, TitleMark>>(new Map());
/** 🆕 T895 — **ضغطةٌ طويلةٌ على ملصقٍ في ملفّي تفتح «غلاف العمل»** (أحمد ٩ ديسمبر: «لو عملت هولد على الصوره من البروفايل يظهر لي هذي
 *  مباشره» · «أ»: التطبيق وحدَه). لصاحب الملفّ وحدَه — `null` لزائره فلا تفعل الضغطةُ شيئاً كما كانت */
const ArtHoldCtx = createContext<((kind: "tv" | "movie", id: number) => void) | null>(null);

/** ملصقٌ في صفٍّ أو شبكة: البطاقةُ وشارتُها، وسطرٌ تحته إن كان («شاهد · ٣ س» · «S2 E6») */
type MarkedItem = CardItem & { caption?: string };
const MarkedPoster = React.memo(function MarkedPoster({ item, width, onPress }: { item: MarkedItem; width: number; onPress: (it: CardItem) => void }) {
  const marks = useContext(MarksCtx);
  const artHold = useContext(ArtHoldCtx);
  return (
    <View style={{ width }}>
      <View>
        <PosterCard item={item} width={width} fade={false} marquee={false} onPress={onPress} onHold={artHold ? (it) => { haptic.pick(); artHold(it.kind, it.id); } : undefined} />
        <TitleMarkBadge mark={marks.get(item.key)} />
      </View>
      {item.caption ? (
        <Text size={12} muted numberOfLines={1} style={{ marginTop: 5, textAlign: "center" }}>{item.caption}</Text>
      ) : null}
    </View>
  );
});

/** صفُّ ملصقاتٍ بشاراتها — القائمةُ الأفقيّةُ الافتراضيّةُ نفسُها (D-1325) والتثبيتُ نفسُه (D-1478) */
function MarkedRail({ items, posterW, onTitle }: { items: MarkedItem[]; posterW: number; onTitle: (k: "tv" | "movie", id: number) => void }) {
  const { first, getItemLayout } = useRailLayout(posterW);
  const { props: pinProps } = useRtlRailPin<MarkedItem>();
  const press = useCallback((it: CardItem) => onTitle(it.kind, it.id), [onTitle]);
  const renderItem = useCallback(
    ({ item }: { item: MarkedItem }) => (
      <View style={{ width: posterW + GAP }}>
        <MarkedPoster item={item} width={posterW} onPress={press} />
      </View>
    ),
    [posterW, press],
  );
  return (
    <FlatList
      horizontal
      data={items}
      renderItem={renderItem}
      keyExtractor={markedKey}
      getItemLayout={getItemLayout}
      initialNumToRender={first}
      maxToRenderPerBatch={first}
      windowSize={3}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={RAIL_PAD_GROW}
      {...pinProps}
    />
  );
}
const markedKey = (x: MarkedItem) => x.key;

/** صفُّ نشاطٍ ⇠ ملصقٌ بسطره — `recent`: «آخر المشاهدات» (الحلقةُ أو التاريخ وحدَه، أحمد «٣أ») */
function activityItem(r: ProfileActivity, t: ReturnType<typeof useApp>["t"], recent: boolean, progress = 0): MarkedItem {
  return {
    key: `${r.media_type}-${r.tmdb_id}`,
    kind: r.media_type,
    id: r.tmdb_id,
    title: r.title,
    posterPath: r.poster,
    progress,
    completed: progress >= 100,
    dropped: false,
    caption: activityCaption(r, t, recent),
  };
}
const reviewItem = (r: ProfileReview): MarkedItem => ({ key: `${r.media_type}-${r.tmdb_id}`, kind: r.media_type, id: r.tmdb_id, title: r.title ?? "", posterPath: r.poster_path, progress: 0, completed: false, dropped: false });


/**
 * 🆕 T892 — **تبويبُ نوع** (مسلسلات · أفلام · أنمي) — تصميمُ أحمد ٩ ديسمبر: «المفضلة، آخر ما شاهد، أعلى تصنيف عنده … ثاني أعلى
 * تصنيف، أعلى التقييمات، بقية الأعمال — وكلُّ وحدةٍ فيها اللي تخصّ قسمها». الأقسامُ بترتيب صاحبها (`kind_sections`) وما أطفأه لا
 * يُرسم؛ والقسمُ الفارغُ يسقط كلُّه (رأسٌ بلا صفٍّ وعدٌ لا يُوفى). «بقية الأعمال» شبكةٌ بسقفٍ، والكلُّ في ورقة الشبكة القائمة.
 */
const REST_CAP = 30;
/* 🆕 T-FAV (أحمد ١١ ديسمبر: «في حال شخص أضاف تبويب المفضلة صف المفضلة في تبويب المسلسلات والأنمي والأفلام يختفي بحيث ما يكون فيه
   تكرار») — `favTab`: تبويبُ «المفضّلة» ظاهرٌ في صفحته، فقسمُ المفضّلة في تبويبات الأنواع لا يُرسم. اختيارُه في التخصيص يبقى كما هو
   فيعود القسمُ وحدَه إن أُخفي التبويب */
function KindPane({ d, kind, posterW, onTitle, onAll, favTab = false }: { d: ProfilePayload; kind: ProfileKind; posterW: number; onTitle: (k: "tv" | "movie", id: number) => void; onAll: (g: Grid) => void; favTab?: boolean }) {
  const { t, locale } = useApp();
  const { width } = useWindowDimensions();
  const o = d.overview;
  const items: (ProfileTitle | ProfileShow)[] = kind === "series" ? o.shows : kind === "movies" ? o.movies : o.anime;
  const favs = kind === "series" ? d.favorites.shows : kind === "movies" ? d.favorites.movies : d.favorites.anime;
  const order = d.kind_sections?.[kind] ?? KIND_SECTIONS;
  const blocks = useMemo(() => {
    const prog = new Map(items.map((x) => [`${x.media_type}-${x.tmdb_id}`, "progress" in x ? x.progress : 0] as const));
    const asMarked = (x: ProfileTitle | ProfileShow): MarkedItem => asItem(x);
    const genres = topGenres(items, locale === "ar" ? "ar" : "en");
    /* T893 («ب») — النسبةُ وسببُها: «٤٠٪ · ٢٠ من ٥٠ مسلسل» — العملُ في تصنيفه الأساسيّ وحدَه فالعددُ عددُ الصفّ */
    const share = (g: (typeof genres)[number]) => t.profileGenreShare(`${num(g.pct, locale)}${locale === "ar" ? "٪" : "%"}`, num(g.count, locale), num(g.total, locale), kind);
    const out: { key: string; icon: string; label: string; side?: string; node: React.ReactNode }[] = [];
    for (const s of order) {
      if (s === "favorites" && favs.length && !favTab) out.push({ key: s, icon: "heart", label: t.profileTabFavorites, node: <MarkedRail items={favs.map(asMarked)} posterW={posterW} onTitle={onTitle} /> });
      if (s === "recent") {
        const rows = d.recent?.[kind] ?? [];
        if (rows.length) out.push({ key: s, icon: "clock", label: t.profileRecentWatched, node: <MarkedRail items={rows.map((r) => activityItem(r, t, true, prog.get(`${r.media_type}-${r.tmdb_id}`) ?? 0))} posterW={posterW} onTitle={onTitle} /> });
      }
      if (s === "genre1" || s === "genre2") {
        const g = genres[s === "genre1" ? 0 : 1];
        if (g?.items.length) out.push({ key: s, icon: "sparkles", label: g.name, side: share(g), node: <MarkedRail items={g.items.map(asMarked)} posterW={posterW} onTitle={onTitle} /> });
      }
      if (s === "rest" && items.length) out.push({ key: s, icon: "grid", label: t.profileRestOf, node: null });
    }
    return out;
  }, [d, kind, items, favs, order, locale, t, posterW, onTitle, favTab]);
  if (!blocks.length) return <Empty text={t.profileEmptyKind} />;
  /* الشبكةُ بأعمدة ورقة «الكلّ» نفسِها — الملصقُ في اللوح وفي الورقة بعرضٍ واحد */
  const cols = Math.max(3, Math.floor((width - PAGE_PAD * 2 + GAP) / (posterW + GAP)));
  const w = Math.floor((width - PAGE_PAD * 2 - GAP * (cols - 1)) / cols);
  const press = (it: CardItem) => onTitle(it.kind, it.id);
  const grid: Grid = kind === "series" ? "shows" : kind;
  return (
    <View>
      {blocks.map((b) => (
        <View key={b.key}>
          <SectionHead
            icon={b.icon}
            label={b.label}
            action={
              b.key === "rest" && items.length > REST_CAP ? (
                <Pressable onPress={() => onAll(grid)} accessibilityRole="button" hitSlop={8}>
                  <Text size={14} weight="700" muted>{t.seeAll}</Text>
                </Pressable>
              ) : b.side ? (
                <Text size={13} weight="600" muted numberOfLines={1} style={{ fontVariant: ["tabular-nums"] }}>{b.side}</Text>
              ) : undefined
            }
          />
          {b.key === "rest" ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: GAP, paddingHorizontal: PAGE_PAD }}>
              {items.slice(0, REST_CAP).map((x) => (
                <MarkedPoster key={`${x.media_type}-${x.tmdb_id}`} item={asItem(x)} width={w} onPress={press} />
              ))}
            </View>
          ) : (
            b.node
          )}
        </View>
      ))}
    </View>
  );
}

/** 🆕 T687 — صفُّ «التقييمات» في تبويب المراجعات: القائمةُ الأفقيّةُ نفسُها (D-1325) بعشرين ملصقاً ونجومها */
const RatedRail = React.memo(function RatedRail({ rows, posterW, cardOf, onOpen }: { rows: ProfileReview[]; posterW: number; cardOf: (r: ProfileReview) => CardItem; onOpen: (it: CardItem) => void }) {
  const rail = useRailLayout(posterW);
  const { props: pin } = useRtlRailPin<ProfileReview>();
  const renderItem = useCallback(
    ({ item: r }: { item: ProfileReview }) => (
      <View style={{ width: posterW + GAP }}>
        <PosterCard item={cardOf(r)} width={posterW} marquee={false} onPress={onOpen} />
      </View>
    ),
    [posterW, cardOf, onOpen],
  );
  return (
    <FlatList
      {...pin}
      horizontal
      data={rows}
      keyExtractor={railKey}
      getItemLayout={rail.getItemLayout}
      initialNumToRender={rail.first}
      maxToRenderPerBatch={rail.first}
      windowSize={3}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={RAIL_PAD_GROW}
      renderItem={renderItem}
    />
  );
});

/**
 * المراجعات: الأحدثُ أوّلاً، والتقييمُ بلا متنٍ يظهر أيضاً (D-583)؛ الحرقُ مغطّى حتى يُكشف. قلوبُها تُرى — والضغطُ في N2.
 *
 * 🆕 T687 — **تبويبٌ واحدٌ كتبويب مراجعات العمل** (أحمد ١ ديسمبر بلقطتين: «اعملها نفس صفحات العمل … اجمعها في تبويب واحد و تحت
 * آخر شي صوره العمل و تقييم الشخص يتكرر في صف واحد» ثمّ «٢ب ٣ب ٤ب نفذ»). كان مقسّمُ «المراجعات | التقييمات» يخفي نصفَ الذائقة
 * خلف ضغطة (T525)، وصفحةُ العمل جمعتهما (T681) فصار الملفُّ وحدَه بطريقتين. الآن بترتيب صفحة العمل نفسِه:
 * ١) الرسمُ بلا رأس (`bare starAxis`) على **كلّ** التقييمات — المكتوبةُ تُضاف إلى أعداد الخادم (`rating_histogram` يعدّ ما بلا نصٍّ
 *    وحدَه) فلا يقول الرسمُ أقلَّ ممّا في التبويب؛
 * ٢) المكتوبةُ بملصقٍ كبيرٍ بجانب النصّ («٢ب»)؛
 * ٣) صفٌّ واحدٌ أفقيٌّ لأوّل عشرين ملصقاً بنجمته، ورأسُه «التقييمات N» يفتحها كلَّها شبكةً في مكانها («٤ب»).
 * والعمودُ الملموسُ يصفّي المكتوبةَ والصفَّ معاً.
 */
function ReviewsPane({
  username,
  posterW,
  rows,
  onTitle,
  onLike,
  onComment,
  onRead,
}: {
  /** 🆕 T636 — لرسم التقييمات وأعمالِ الدرجة (`GradesChart`) */
  username: string;
  /** 🆕 T637 — عرضُ الملصق المرجعيّ (`usePosterSizes`) — للصفّ وللشبكة */
  posterW: number;
  rows: ProfileReview[];
  onTitle: (k: "tv" | "movie", id: number) => void;
  onLike?: (r: ProfileReview) => void;
  onComment: (r: ProfileReview) => void;
  /** 🆕 T606 — نصُّ المراجعة يفتحها للقراءة */
  onRead: (k: "tv" | "movie", id: number) => void;
}) {
  const { t, tokens, locale } = useApp();
  const tabUI = useTabletUI();
  const [shown, setShown] = useState<ReadonlySet<string>>(() => new Set());
  /* 🆕 T383 — مراجعاتُ الشخصيّة التي قُلبت إلى نصّها الآخر (مفتاحُ الصفّ نفسُه) */
  const [flipped, setFlipped] = useState<ReadonlySet<string>>(() => new Set());
  /* القسمةُ في `core/profileReviews` — قاعدةُ الويب نفسُها: المكتوبةُ صفوفاً، وما بلا نصٍّ ملصقات */
  const split = useMemo(() => splitReviews(rows), [rows]);
  /* 🆕 T636 — درجةٌ ملموسةٌ تصفّي ما تحت الرسم */
  const [grade, setGrade] = useState<number | null>(null);
  /* 🆕 T645 — **صفوفُ الملفّ تكفي غالباً**: دون السقف هي كلُّ نجومه، فالرسمُ يُعدّ منها والعمودُ يصفّيها فوراً بلا نداء. والحكمُ
     **درجةً درجة** (`gradeIsLocal`): ما خالف الخادمُ عددَه يُطلب وحدَه. والرسمُ يُطلب من أوّل ما يُرى التبويب (`ReviewsLive`) —
     صار يُرسم دائماً هنا (T687) فلا ينتظر عرضاً بعينه */
  const live = useContext(ReviewsLive);
  const capped = rows.length >= PROFILE_RATINGS_CAP;
  const [woke, setWoke] = useState(false);
  if (live && !woke) setWoke(true);
  const bins = useGradeBins(username, woke);
  const localBins = useMemo(() => gradeCountsOf(split.ratings), [split.ratings]);
  const writtenBins = useMemo(() => gradeCountsOf(split.written), [split.written]);
  const floor = useMemo(() => (capped ? ratingsFloor(rows) : null), [capped, rows]);
  const serverBins = bins.data?.bins;
  const isLocal = useCallback((g: number) => gradeIsLocal(g, localBins, serverBins, capped, floor), [localBins, serverBins, capped, floor]);
  /* أعدادُ ما بلا نصّ: الخادمُ، أو الصفوفُ حين تكون كلَّها. والخطأُ يرجع إلى الصفوف — الرسمُ بلا رأسٍ لا مكانَ فيه لـ«أعد المحاولة»،
     وهيكلٌ صفريٌّ عالقٌ أسوأُ من أعدادٍ أقلَّ قليلاً */
  const starBins = serverBins ?? (capped && !bins.isError ? undefined : localBins);
  /* `gradeHistogram` يجمع المكرَّرَ من الدرجة — فالقائمتان تُوصلان كما هما */
  const chartBins = useMemo(() => (starBins ? [...starBins, ...writtenBins] : undefined), [starBins, writtenBins]);
  const chartPending = !starBins && rows.length >= HIST_MIN;
  /* عمودٌ صار صفراً بعد جلبٍ لا يبقى مختاراً — لا شيءَ على الشاشة يلغي تصفيةً عالقة (درسُ T681) */
  const g = grade != null && (gradeHistogram(chartBins).bins[grade - 1] ?? 0) > 0 ? grade : chartBins ? null : grade;
  const exact = g != null && isLocal(g);
  const localGrade = useMemo(() => (g == null ? [] : split.ratings.filter((r) => r.rating === g)), [split.ratings, g]);
  const byGrade = useGradeRows(username, g != null && !exact ? g : null);
  /* صفحاتُ الدرجة السابقة (`keepPreviousData`) لا تُرسم — ما عندنا من الدرجة الجديدة أصدقُ منها حتى يصل الخادم */
  const fresh = byGrade.data && !byGrade.isPlaceholderData ? byGrade.data : null;
  const gradeRows = useMemo(() => fresh?.pages.flatMap((p) => p.rows) ?? null, [fresh]);
  const written = useMemo(() => (g == null ? split.written : split.written.filter((r) => r.rating === g)), [split.written, g]);
  const stars = g == null ? split.ratings : exact ? localGrade : gradeRows ?? localGrade;
  const gradeWait = g != null && !exact && !gradeRows && !localGrade.length;
  const gradeFailed = gradeWait && byGrade.isError;
  const qc = useQueryClient();
  /* أوّلُ لمسةٍ على عمودٍ تجهّز أعمالَه — إلّا ما يُصفّى محلّيّاً، أو المحدَّدَ نفسَه، أو ما في الكاش */
  const peek = useCallback(
    (n: number) => {
      if (n === g || isLocal(n)) return;
      const q = gradeRowsQuery(username, n);
      if (qc.getQueryData(q.queryKey) !== undefined) return;
      void qc.prefetchInfiniteQuery(q);
    },
    [g, isLocal, qc, username],
  );
  /* بطاقةٌ واحدةٌ لكلّ صفّ: `PosterCard` مذكَّرٌ، وكائنٌ جديدٌ في كلّ رسمٍ كان يعيد رسمَ الملصقات كلِّها مع كلّ ضغطة عمود */
  const [cards] = useState(() => new WeakMap<ProfileReview, CardItem>());
  const cardOf = useCallback(
    (r: ProfileReview): CardItem => {
      let c = cards.get(r);
      if (!c) {
        c = { key: `${r.media_type}-${r.tmdb_id}`, kind: r.media_type, id: r.tmdb_id, title: r.title ?? "", posterPath: r.poster_path, progress: r.mine.progress, completed: r.mine.watched, dropped: r.mine.dropped, stars: r.rating == null ? undefined : r.rating };
        cards.set(r, c);
      }
      return c;
    },
    [cards],
  );
  /* ملصقُ المراجعة المكتوبة بلا نجمة (النجمةُ في سطر العنوان) — مخزَّنٌ كذلك فلا تعيد ضغطةُ العمود رسمَ كلِّ ملصق */
  const [plain] = useState(() => new WeakMap<ProfileReview, CardItem>());
  const plainOf = (r: ProfileReview): CardItem => {
    let c = plain.get(r);
    if (!c) {
      c = { key: `${r.media_type}-${r.tmdb_id}`, kind: r.media_type, id: r.tmdb_id, title: r.title ?? "", posterPath: r.poster_path, progress: r.mine.progress, completed: r.mine.watched, dropped: r.mine.dropped };
      plain.set(r, c);
    }
    return c;
  };
  const openCard = useCallback(
    (it: CardItem) => {
      if (tabSwipeBlocksPress()) return; // D-1497
      onTitle(it.kind, it.id);
    },
    [onTitle],
  );
  /* عددُ الملصقات في رأس صفّها: من الخادم حين يصل — صفوفُ الملفّ مسقوفةٌ بمئتين فكانت تقول أقلَّ من الحقيقة */
  const starHist = gradeHistogram(starBins);
  const starCount = g == null ? starHist.total || split.ratings.length : starHist.bins[g - 1] || stars.length;
  /* 🆕 T687 («٤ب») — عشرون في الصفّ، ورأسُه يفتح الكلَّ شبكةً في مكانه (معادلةُ `GridSheet` — ثلاثةٌ على الأقلّ) */
  const [all, setAll] = useState(false);
  const more = starCount > RATED_RAIL || (byGrade.hasNextPage ?? false);
  const grid = all && more;
  const { width: winW } = useWindowDimensions();
  const cols = Math.max(3, Math.floor((winW - PAGE_PAD * 2 + GAP) / (posterW + GAP)));
  const cellW = Math.floor((winW - PAGE_PAD * 2 - GAP * (cols - 1)) / cols);
  /* ستّون ملصقاً في الدفعة («المزيد» يزيد) — مئتا ملصقٍ دفعةً بلا قائمةٍ افتراضيّة ثقيلةٌ على ذاكرة أندرويد */
  const [cap, setCap] = useState(GRID_PAGE);
  const [capFor, setCapFor] = useState<number | null>(null);
  /* درجةٌ جديدةٌ تبدأ بصفّها لا بشبكةٍ مفتوحة، وبستّين — مراجعتا آيفون وأندرويد */
  if (capFor !== g) {
    setCapFor(g);
    setCap(GRID_PAGE);
    setAll(false);
  }
  const railRows = useMemo(() => stars.slice(0, RATED_RAIL), [stars]);
  if (!rows.length) return <Empty text={t.profileEmptyReviews} />;
  return (
    /* T608 (q48) — ٤ لا ١٤: الرسمُ يلي شريطَ التبويبات مباشرةً */
    <View style={{ paddingTop: 4 }}>
      <View style={{ paddingHorizontal: PAGE_PAD }}>
        <GradesChart bins={chartBins} grade={g} onGrade={setGrade} pending={chartPending} onPeek={peek} bare starAxis />
      </View>
      {/* ٢ — المكتوبةُ: العنوانُ والنجمةُ والنصُّ، والملصقُ آخرَ الصفّ (T731 — يساراً بالعربيّة) */}
      {written.length ? (
        /* 🆕 T778 — على الآيباد عمودُ قراءةٍ ٧٢٠ (كان السطرُ يمتدّ إلى ١٢٢٨) والملصقُ ٩٢ — مراجعةُ الأحجام */
        <View style={{ paddingHorizontal: PAGE_PAD, ...(tabUI ? { maxWidth: 720 + PAGE_PAD * 2, width: "100%", alignSelf: "center" as const } : null) }}>
          {written.map((r, i) => {
            const k = `${r.media_type}-${r.tmdb_id}`;
            const hidden = r.has_spoiler && !shown.has(k);
            return (
              <View key={k} style={{ flexDirection: "row", gap: 12, paddingVertical: 14, borderTopWidth: i ? 1 : 0, borderTopColor: tokens.divider }}>
                <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
                  <Pressable onPress={() => { if (!tabSwipeBlocksPress()) onTitle(r.media_type, r.tmdb_id); }} accessibilityRole="link" style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    {/* 🆕 T731 — الخطُّ أكبرُ درجةً (العنوانُ ١٥ والنصُّ ١٤ · أحمد «كبّر الخط درجة»)، **والنجمةُ ممتلئة**: هي تقييمُه هو،
                        والمجوّفةُ صارت تعني «لم تقيّمه أنت» (صفحةُ العمل) */}
                    <Text size={15} weight="700" numberOfLines={1} style={{ flexShrink: 1 }}>{r.title ?? ""}</Text>
                    {r.rating != null ? (
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
                        <Icon name="star-filled" size={13} color={tokens.accent} />
                        <Text size={13} weight="700" color={tokens.accent} style={{ fontVariant: ["tabular-nums"] }}>{num(r.rating, locale)}</Text>
                      </View>
                    ) : null}
                  </Pressable>
                  {hidden ? (
                    <Pressable onPress={() => setShown((s) => new Set(s).add(k))} accessibilityRole="button" style={{ padding: 10, borderRadius: radius.control, backgroundColor: tokens.surface2 }}>
                      <Text size={12} muted>{`${t.spoilerMark} · ${t.spoilerShow}`}</Text>
                    </Pressable>
                  ) : (
                    <View style={{ gap: 4 }}>
                      {/* 🆕 T606 (q43 «أ») — **الكلامُ يفتح المراجعةَ للقراءة**، والعنوانُ والملصقُ يبقيان بابَ العمل */}
                      <Pressable
                        onPress={() => {
                          if (tabSwipeBlocksPress()) return; // D-1497
                          onRead(r.media_type, r.tmdb_id);
                        }}
                        accessibilityRole="link"
                      >
                        <Text autoDir size={14} style={{ lineHeight: 21 }}>{r.review_alt && flipped.has(k) ? r.review_alt.text : r.review}</Text>
                      </Pressable>
                      {r.review_alt ? (
                        <PersonaAltButton
                          alt={r.review_alt}
                          flip={flipped.has(k)}
                          onFlip={() => setFlipped((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; })}
                        />
                      ) : null}
                    </View>
                  )}
                  {/* 🆕 N2 — القلبُ فعلٌ و«تعليق» يفتح خيطَ الرأي (`LikeButton` · `RowComment` في الويب).
                      T744 (أحمد ٣ ديسمبر: «الشريط السفلي … مرتب و فيه التاريخ أقصى اليسار … لا يرتفع يكون ثابت … مساوي البوستر»):
                      **الشريطُ في قاع الصفّ** (`marginTop: "auto"` والعمودُ ممدودٌ بطول الملصق) فلا يصعد تحت مراجعةٍ من سطر، ويلي
                      الكلامَ إن طال عن الملصق؛ **والتاريخُ في آخر السطر** كصفّ مراجعات العمل (`ReviewRow`) — شريطٌ واحدٌ في الصفحتين */}
                  <View style={{ marginTop: "auto", flexDirection: "row", alignItems: "center", gap: 18 }}>
                    <Pressable onPress={onLike ? () => onLike(r) : undefined} disabled={!onLike} hitSlop={8} accessibilityRole="button" accessibilityLabel={t.likesLabel} accessibilityState={{ selected: r.liked_by_me }} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                      <Icon name="heart" size={14} color={r.liked_by_me ? tokens.accent : tokens.muted} />
                      {r.likes > 0 ? <Text size={12} muted style={{ fontVariant: ["tabular-nums"] }}>{num(r.likes, locale)}</Text> : null}
                    </Pressable>
                    <Pressable onPress={() => onComment(r)} hitSlop={8} accessibilityRole="button" accessibilityLabel={t.actionComment} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                      <Icon name="comment" size={14} color={tokens.muted} />
                    </Pressable>
                    {r.updated_at ? (
                      <Text size={12} muted style={{ marginStart: "auto", fontVariant: ["tabular-nums"] }}>{r.updated_at.slice(0, 10)}</Text>
                    ) : null}
                  </View>
                </View>
                {/* 🆕 T731 — **الملصقُ آخرَ الصفّ** (يساراً بالعربيّة · أحمد ٣ ديسمبر: «البوستر يكون يسار لأن الكلام يبدأ من اليمين»):
                    ينقض «٢ب» — العينُ تبدأ بالكلام لا بالصورة، كبطاقة المراجعة في المجتمع (`TopReviewCard`) */}
                <PosterCard
                  item={plainOf(r)}
                  width={tabUI ? 92 : 64}
                  marquee={false}
                  onPress={openCard}
                />
              </View>
            );
          })}
        </View>
      ) : null}
      {/* ٣ — الملصقاتُ بنجومها («٤ب»): رأسٌ بعددها، وصفٌّ واحد؛ ورأسُه يفتح الكلَّ شبكةً ويطويها */}
      {stars.length || gradeWait ? (
        <View style={{ marginTop: written.length ? 8 : 12, paddingTop: written.length ? 14 : 0, borderTopWidth: written.length ? 1 : 0, borderTopColor: tokens.divider }}>
          {/* رأسُ أقسام الملفّ نفسُه (`SectionHead`) — العددُ و«الكل» في خانة الفعل؛ والطيُّ يعيد الستّين */}
          <SectionHead
            icon="star"
            label={t.reviewsRatingsOnly}
            top={0}
            action={
              more ? (
                <Pressable
                  onPress={() => {
                    if (tabSwipeBlocksPress()) return;
                    if (grid) setCap(GRID_PAGE);
                    setAll(!grid);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: grid }}
                  hitSlop={8}
                  style={{ flexShrink: 0, flexDirection: "row", alignItems: "center", gap: 8 }}
                >
                  <Text size={13} muted maxFontSizeMultiplier={1.3} style={{ fontVariant: ["tabular-nums"] }}>{num(starCount, locale)}</Text>
                  <Text size={13} weight="700" color={tokens.accent} maxFontSizeMultiplier={1.3}>{grid ? t.showLess : t.seeAll}</Text>
                </Pressable>
              ) : (
                <Text size={13} muted maxFontSizeMultiplier={1.3} style={{ fontVariant: ["tabular-nums"] }}>{num(starCount, locale)}</Text>
              )
            }
          />
          {gradeWait && !gradeFailed ? <ActivityIndicator color={tokens.muted} style={{ paddingVertical: 24 }} /> : null}
          {gradeFailed ? (
            <Pressable onPress={() => void byGrade.refetch()} accessibilityRole="button" style={{ alignSelf: "center", paddingVertical: 20 }}>
              <Text size={13} weight="700" color={tokens.accent}>{t.errorRetry}</Text>
            </Pressable>
          ) : null}
          {grid ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: GAP, paddingHorizontal: PAGE_PAD }}>
              {stars.slice(0, cap).map((r) => (
                <PosterCard key={`${r.media_type}-${r.tmdb_id}`} item={cardOf(r)} width={cellW} marquee={false} onPress={openCard} />
              ))}
            </View>
          ) : railRows.length ? (
            /* مفتاحُ الدرجة على المكوّن لا على القائمة: يعيد الصفَّ إلى أوّله (أندرويد بالعربيّة يُبقي إزاحتَه) ويعيد معه تثبيتَ
               آيفون (`useRtlRailPin` داخله) — كان خارجه فتبقى مراجعُه من الصفّ الأوّل ولا يُثبَّت ما بعده (مراجعةُ آيفون — D-1478) */
            <RatedRail key={g ?? "all"} rows={railRows} posterW={posterW} cardOf={cardOf} onOpen={openCard} />
          ) : null}
        </View>
      ) : null}
      {g != null && !written.length && !stars.length && !gradeWait ? <Empty text={t.profileEmptyReviews} /> : null}
      {grid && stars.length > cap ? (
        <Pressable onPress={() => { if (!tabSwipeBlocksPress()) setCap((c) => c + GRID_PAGE); }} accessibilityRole="button" style={{ alignSelf: "center", paddingVertical: 12, paddingHorizontal: 18 }}>
          <Text size={13} weight="700" color={tokens.accent}>{t.showMore}</Text>
        </Pressable>
      ) : null}
      {/* أعمالُ الدرجة ستّون في الصفحة — «المزيد» يجلب ما بعدها (لا تمريرَ لا نهائيّ داخل لوحٍ يتشارك تمريرَه مع الرأس) */}
      {grid && g != null && !exact && gradeRows && byGrade.hasNextPage && stars.length <= cap ? (
        <Pressable
          onPress={() => {
            if (tabSwipeBlocksPress() || byGrade.isFetchingNextPage) return;
            /* السقفُ يكبر مع الصفحة — وإلّا بقيت الستّون الجديدةُ مخفيّةً خلف «المزيد» المحلّيّ فبدت الضغطةُ الأولى بلا أثر */
            setCap((c) => c + GRID_PAGE);
            void byGrade.fetchNextPage();
          }}
          accessibilityRole="button"
          style={{ alignSelf: "center", paddingVertical: 12, paddingHorizontal: 18, opacity: byGrade.isFetchingNextPage ? 0.5 : 1 }}
        >
          <Text size={13} weight="700" color={tokens.accent}>{t.showMore}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** القوائم: المعلنةُ ثمّ المحفوظة (رايتُها لصاحبها — D-594؛ فراغُها يُسقط قسمَها) */
function ListsPane({
  d,
  onList,
  onMember,
  savedFlag,
}: {
  d: ProfilePayload;
  onList: (id: string) => void;
  onMember: (name: string) => void;
  /** 🆕 N3 — لصاحب الملفّ: رايةُ قسم المحفوظات (`SavedListsToggle` — D-594): هو يراه دائماً وعليه الرقاقة، والزائرُ حين «تعمل» */
  savedFlag?: { on: boolean; onToggle: (on: boolean) => void };
}) {
  const { t } = useApp();
  void onMember;
  const { public: pub, saved } = d.lists;
  if (!pub.length && !saved.length) return <Empty text={t.profileEmptyLists} />;
  const block = (label: string, icon: string, ls: ProfileList[], action?: React.ReactNode) =>
    ls.length ? (
      <View>
        <SectionHead icon={icon} label={label} action={action} />
        <View style={{ paddingHorizontal: PAGE_PAD, gap: GAP }}>
          {ls.map((l) => (
            /* T630 (س٨٠ «أ») — بعرض الشاشة: ملصقٌ ثالث من ٤٠٠ فأعرض (`wide`) */
            <ListCard key={l.id} wide card={listCardOf(l, t)} onPress={() => onList(l.id)} />
          ))}
        </View>
      </View>
    ) : null;
  return (
    <View>
      {block(t.profileListsRail, "list", pub)}
      {block(t.savedListsSection, "bookmark", saved, savedFlag ? <PlayPill on={savedFlag.on} label={t.savedListsSection} onToggle={savedFlag.onToggle} /> : undefined)}
    </View>
  );
}

/**
 * ورقةُ خانةِ الأرقام: الصفُّ كاملاً مجمَّعاً بالتصنيف كالويب (`ProfileStatSheet` · D-645 — أبجديٌّ داخل التصنيف).
 *
 * 🆕 D-1324 (تسجيلُ أحمد ٨ أكتوبر على ملفِّ عضو: فتحُ «مسلسلات · ٧٩» و«أفلام · ٦٤» بطيءٌ ومتقطّع): كانت الورقةُ
 * `ScrollView` تركّب **كلَّ البطاقات دفعةً** — ٧٩ بطاقةً بصورها أثناء حركة الصعود نفسِها، فالورقةُ تظهر فارغةً
 * وتكبر على مراحل ثمّ تمتلئ، والتمريرُ يتعثّر والصورُ تُفكّ معاً. **الآن قائمةٌ افتراضيّة بصفوف** (رأسُ تصنيفٍ ·
 * صفُّ ملصقات): تُركَّب أربعةُ صفوفٍ أوّلاً والباقي عند الاقتراب، **والارتفاعُ يُحسب قبل الرسم** فلا تقفز الورقة.
 * الترتيبُ والتجميعُ والمقاسُ كما كانت حرفاً. ⚠️ لم يُقَس على جهاز — الحَكَمُ تسجيلٌ بعده.
 */
/** حركةُ الرجوع ٢٠٠ms على أندرويد (`_layout.tsx`) — الورقةُ تُفتح بعدها بهامش */
const REOPEN_AFTER_BACK_MS = 260;
/** 🆕 T606 — على الآيفون حركةُ الرجوع أطول (~٣٥٠ms، وأطولُ بالسحب)، فالموعدُ الاحتياطيُّ أبعد */
const REOPEN_FALLBACK_IOS_MS = 700;

/**
 * 🆕 T606 (أحمد ٢٨ نوفمبر: «ما ترجع الأفلام إلّا إذا لمست الشاشة») — **الورقةُ تُفتح حين تنتهي حركةُ الرجوع فعلاً**.
 * كانت تُفتح بعد ٢٦٠ms ثابتة، والآيفون ما زال في حركة الرجوع (٣٥٠ms، وأطولُ بالسحب) فيرفض عرضَ `Modal` ويؤجّله إلى أوّل لمسة.
 * الآن ننتظر `transitionEnd` (الشاشةُ ظاهرةٌ لا مغادرة)، ومعه موعدٌ احتياطيّ لرجوعٍ بالسحب أُلغي أو حدثٍ لم يصل — **مرّةً واحدة**.
 * يعيد دالّةَ التنظيف لـ`useFocusEffect`.
 */
function useAfterBack() {
  const navigation = useNavigation();
  /* 🆕 (مراجعةُ وكيل الآيفون) — **الرجوعُ بالسحب يُنهي حركتَه قبل أن تعود الشاشةُ مركَّزة**: `transitionEnd` يصل من `onAppear` قبل
     التركيز، فلا يجد مستمعاً أُضيف عند التركيز. فمستمعٌ دائمٌ من التركيب يسجّل وقتَ آخر نهاية، وعند التركيز إن كانت قريبةً فُتحت الورقة */
  const lastEnd = useRef(0);
  useEffect(
    () =>
      navigation.addListener("transitionEnd" as never, ((e: { data?: { closing?: boolean } }) => {
        if (!e?.data?.closing) lastEnd.current = Date.now();
      }) as never),
    [navigation],
  );
  return useCallback(
    (open: () => void) => {
      let done = false;
      let nudge: ReturnType<typeof setTimeout> | null = null;
      const run = () => {
        if (done) return;
        done = true;
        open();
      };
      /* هامشٌ قصيرٌ بعد النهاية: الطبقةُ الأصليّة تُسلَّم بعد الحدث بلحظة */
      if (Date.now() - lastEnd.current < 400) nudge = setTimeout(run, 60);
      const unsub = navigation.addListener("transitionEnd" as never, ((e: { data?: { closing?: boolean } }) => {
        if (!e?.data?.closing && !nudge) nudge = setTimeout(run, 60);
      }) as never);
      const id = setTimeout(run, Platform.OS === "ios" ? REOPEN_FALLBACK_IOS_MS : REOPEN_AFTER_BACK_MS);
      return () => {
        done = true;
        unsub();
        clearTimeout(id);
        if (nudge) clearTimeout(nudge);
      };
    },
    [navigation],
  );
}
const GRID_HEAD_H = 34;
type GridRow = { t: "head"; key: string; label: string } | { t: "row"; key: string; items: (ProfileTitle | ProfileShow)[] };

function GridSheet({
  d,
  which,
  posterW,
  width,
  startY = 0,
  onClose,
  onTitle,
}: {
  d: ProfilePayload;
  which: Grid;
  posterW: number;
  width: number;
  /** T602 — موضعُ التمرير الذي تُفتح عليه بعد الرجوع من عمل */
  startY?: number;
  onClose: () => void;
  onTitle: (k: "tv" | "movie", id: number, y: number) => void;
}) {
  const y = useRef(startY);
  const { t, locale } = useApp();
  const { height: winH } = useWindowDimensions();
  const rows: (ProfileTitle | ProfileShow)[] = which === "shows" ? d.overview.shows : which === "movies" ? d.overview.movies : d.overview.anime;
  const cols = Math.max(3, Math.floor((width - PAGE_PAD * 2 + GAP) / (posterW + GAP)));
  const w = Math.floor((width - PAGE_PAD * 2 - GAP * (cols - 1)) / cols);
  const rowH = w * 1.5 + GAP;
  const title = which === "shows" ? t.shortShows : which === "movies" ? t.shortMovies : t.discoverTabAnime;
  const { data, offsets, total } = useMemo(() => {
    const collator = new Intl.Collator(locale === "ar" ? "ar" : "en", { sensitivity: "base", numeric: true });
    const sortKey = (s: string) => s.trim().replace(/^(the|a|an)\s+/i, "");
    const byTitle = (a: ProfileTitle, b: ProfileTitle) => collator.compare(sortKey(a.title), sortKey(b.title));
    const groups = groupByGenre(rows, (r) => r.genres, byTitle);
    const out: GridRow[] = [];
    const chunk = (id: string, xs: (ProfileTitle | ProfileShow)[]) => {
      for (let i = 0; i < xs.length; i += cols) out.push({ t: "row", key: `${id}:${i}`, items: xs.slice(i, i + cols) });
    };
    if (groups.length <= 1) chunk("all", [...rows].sort(byTitle));
    else
      for (const g of groups) {
        const id = g.genre?.slug ?? "other";
        out.push({ t: "head", key: `h:${id}`, label: g.genre ? browseGenreName(g.genre, locale) : t.genreOther });
        chunk(id, g.rows);
      }
    const offs: number[] = [];
    let y = 0;
    for (const r of out) {
      offs.push(y);
      y += r.t === "head" ? GRID_HEAD_H : rowH;
    }
    return { data: out, offsets: offs, total: y };
  }, [rows, cols, rowH, locale, t]);
  const press = useCallback((it: CardItem) => onTitle(it.kind, it.id, y.current), [onTitle]);
  const renderRow = useCallback(
    ({ item }: { item: GridRow }) =>
      item.t === "head" ? (
        <View style={{ height: GRID_HEAD_H, justifyContent: "center" }}>
          <Text size={14} weight="700" muted numberOfLines={1}>{item.label}</Text>
        </View>
      ) : (
        <View style={{ height: rowH, flexDirection: "row", gap: GAP }}>
          {item.items.map((x) => (
            <PosterCard key={`${x.media_type}-${x.tmdb_id}`} item={asItem(x)} width={w} marquee={false} onPress={press} />
          ))}
        </View>
      ),
    [rowH, w, press],
  );
  /* سقفُ الورقة ٨٨٪ من الشاشة (`Sheet`) — والقائمةُ تأخذ ما يبقى تحت رأسها، وحدُّها ٥٦٠ كما كان */
  const maxH = Math.max(240, Math.min(560, Math.round(winH * 0.88) - 150));
  return (
    <Sheet title={`${title} · ${num(rows.length, locale)}`} onClose={onClose}>
      <FlatList
        data={data}
        renderItem={renderRow}
        keyExtractor={(r) => r.key}
        getItemLayout={(_, index) => ({ length: data[index]?.t === "head" ? GRID_HEAD_H : rowH, offset: offsets[index] ?? 0, index })}
        style={{ height: Math.min(maxH, total) }}
        contentOffset={{ x: 0, y: Math.min(startY, Math.max(0, total - Math.min(maxH, total))) }}
        onScroll={(e) => {
          y.current = e.nativeEvent.contentOffset.y;
        }}
        scrollEventThrottle={64}
        initialNumToRender={5 + Math.ceil(startY / rowH)}
        maxToRenderPerBatch={3}
        windowSize={5}
        removeClippedSubviews
        showsVerticalScrollIndicator={false}
      />
    </Sheet>
  );
}
