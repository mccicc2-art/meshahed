import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, BackHandler, I18nManager, Platform, Pressable, View, type GestureResponderEvent } from "react-native";
import { Image } from "expo-image";
import { File, Paths } from "expo-file-system";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import Animated, { FadeIn, useReducedMotion } from "react-native-reanimated";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import { api, downloadTo } from "../api";
import { ThemeScope, useApp } from "../state";
import { Button, Text } from "../ui";
import { Icon } from "../icons";
import { radius, statusBarStyleOf } from "../theme";
import { StatusBar } from "expo-status-bar";
import { haptic } from "../haptics";
import { posterFor } from "../poster";
import { NoTabletScale, useLayout } from "../layout";
import { profileUrl } from "@/core/media";
import { HARVEST_OFFSET, HARVEST_REPORT_URL, harvestMonth, harvestReportKey, harvestWorthy, markStorySeen, memberHarvestKey } from "../statsDoor";
import type { NativeRoot } from "../shell";
import { REPORT_STALE, SvgGuard, bucketName, myReportKey } from "./ReportScreen";
import { rhythmLabel } from "./FullStatsScreen";
import { countedUnit, monthName, yearPersona } from "@/core/yearPersona";
import { primeLabel } from "@/core/statsFormat";
import { num } from "@/core/i18n";
import { HIntro, HRated, HReview, HTaste, HTime, HTop, HVisitorCard, HarvestHead, Tile, W, bulkNote, counted, hasTaste, storyTime } from "./HarvestPages";
import type { MemberHarvestPayload, MyReportPayload, ReportStats, ReportTitle, StoryTitle, StoryTitlesPayload } from "@/core/contracts/report";

/**
 * ====== 🆕 قصّةُ «إحصائياتك» (ت٤ «ج» · أحمد ٢٦ نوفمبر ٢٠٢٦: «١أ ٢أ ٣ب») ======
 *
 * **لماذا قصّة**: الأرقامُ في صفحةٍ تُقرأ ولا تُشارَك؛ والقصّةُ تقول عن صاحبها جملةً («محقّق الجرائم») ثمّ تسندها بأرقامه، وآخرُها
 * بطاقةٌ جاهزةٌ للمشاركة — قاعدةُ بطاقات لوبز: الهويّةُ أوّلاً. تُفتح أوّلَ مرّةٍ في الأسبوع من الباب الواحد (`statsDoor`)،
 * و«شاهد قصّتك» في صفحة «إحصائياتك» يعيدها.
 * 🔑 **خمسُ صفحاتٍ تُقلَّب باللمس** («١أ»): وقتُك · أكثرُ عملٍ شاهدته · بصمةُ ذائقتك · عاداتُك · البطاقة. **كلُّ الأوقات** («٢أ»).
 * **بلا مؤقّت**: من يقرأ رقمَه لا يُسحب منه. الضغطُ في طرف البداية يرجع، وفي غيره يتقدّم (الاتّجاهُ يتبع اللغة).
 * 🔑 **حمولةٌ واحدة**: تقريرُ «كلّ الأوقات» (`/api/v1/me/report?p=all`) بمفتاحه — الصفحةُ التي تفتحها «كلّ الأرقام والتقارير»
 * ترسم من الكاش نفسِه فلا تقول القصّةُ رقماً غيرَ ما تقوله الصفحة. والبطاقةُ بطاقةُ «حصاد 2026» نفسُها بوسم «كلّ الأوقات»
 * (`/api/v1/me/report/image?p=all`) — راسمٌ واحدٌ لا راسمان.
 * ⚖️ **بثيم التطبيق لا داكنةً دائماً**: الأزرارُ والنصوصُ من نظام التصميم نفسِه فتصحّ في «النهاري»، والوهجُ الأصفرُ خلفها لونُ التمييز.
 * ⚖️ **نصوصُها في الملفّ** (`en ? … : …`) كأختها `FullStatsScreen` — عائلةُ «إحصائياتك» كلُّها هكذا منذ نُقلت من الويب.
 */
/* 🆕 حصاد 2026 («ن٦ · ق٧»): ستُّ صفحاتٍ لسنتك — المدخلُ · وقتُك · مسلسلُ سنتك · بصمةُ ذائقتك · أكثرُ ما أحببت · البطاقة.
   و«أكثرُ ما أحببت» يسقط لمن لم يقيّم شيئاً شاهده هذه السنة — صفحةٌ فارغةٌ لا تُروى */
/* 🆕 T744 — **حصادُ الشهر** (أحمد ٣ ديسمبر: «حصاد الشهر كل بداية شهر ينعمل تبع الشهر اللي فات» · «من ضمن الصفحات … افضل مراجعه
   بناء على التفاعل · تقييماته اكثر شي أعجبه و اقل شي»): المدخلُ · وقتُك · مسلسلُ شهرك · تقييماتُك (الأعلى والأدنى) · مراجعتُك الأبرز ·
   بصمتُك · البطاقة. صفحتا التقييمات والمراجعة تسقطان حين لا شيءَ يُروى فيهما (أقلُّ من تقييمين · مراجعةٌ لم يتفاعل معها أحد) */
type Page = "intro" | "time" | "top" | "taste" | "habits" | "loved" | "rated" | "review" | "card";
const ALL_PAGES: Page[] = ["time", "top", "taste", "habits", "card"];
const SHARE_PAGES: Partial<Record<Page, string>> = { time: "time", top: "top", taste: "taste", loved: "loved" };
export type StoryScope = "all" | "year" | "month";

/* iPad — الحكايةُ عمودٌ في الوسط، والوهجُ يبقى بعرض الشاشة. كلُّ ما يحسب من العرض يحسبه من العمود.
   🆕 T753 (r28-story-m-* · r2-story-*2-L المعتمدة): بالطول العمودُ عرضُ الشاشة ناقص ٩٦ (كان ٦٠٠ يترك نصفَها فارغاً)، وبالعرض ٦٠٠ —
   إلّا **حصادُ السنة** فصفحاتُه نصفان بعرض الشاشة (الرقمُ الكبيرُ في البداية والمروحةُ أو الأعمدةُ في النهاية، وحاشيةٌ ٧٠) */
const STORY_COL_W = 600;
const WIDE_PAD = 70;
const WideCtx = React.createContext(false);
/** صفحاتُ حصاد السنة بالعرض على الآيباد: نصفان */
const useWide = () => React.useContext(WideCtx);
function useStoryWidth(): number {
  const { tier, width } = useLayout();
  const wide = useWide();
  if (tier === "tabletPortrait") return Math.max(320, width - 96);
  if (tier === "tabletLandscape") return wide ? width - WIDE_PAD * 2 : Math.min(STORY_COL_W, width);
  return width;
}

/** 🆕 T753 — نصفا الصفحة العريضة: البدايةُ والنهايةُ متساويتان، وكلٌّ يتوسّط قامتَه */
function Halves({ start, end }: { start: React.ReactNode; end: React.ReactNode }) {
  return (
    <View style={{ flex: 1, flexDirection: "row", alignItems: "stretch", gap: 48 }}>
      <View style={{ flex: 1, minWidth: 0, justifyContent: "center" }}>{start}</View>
      <View style={{ flex: 1, minWidth: 0, justifyContent: "center" }}>{end}</View>
    </View>
  );
}

const PAD = 24;

type Words = Parameters<typeof countedUnit>[1];

/**
 * 🆕 T747 — **حصادُ عضوٍ آخر** (صورتُه في ملفّه تفتحه — أحمد ٣ ديسمبر «١أ ٢أ ٣أ»): الصفحاتُ نفسُها بلا ضمير المخاطَب («مسلسل الشهر»
 * لا «مسلسل شهرك» — الكلامُ عن غيرك، والعربيّةُ لا تعرف ضميراً غائباً بلا جنس)، **وبلا مشاركة ولا بطاقة** («٣أ»: بطاقةُ الحصاد لصاحبها).
 */
const ThemCtx = React.createContext(false);
const useThem = () => React.useContext(ThemCtx);

/* 🆕 T778 — القصّةُ لوحٌ بمقاساتٍ محسوبةٍ بيدها (ميزانيّاتُ ارتفاع الصفحات · عمودُ ٦٠٠ على الآيباد): سلّمُ الآيباد لا يمسّها،
   وإلّا قُصّت علامةُ الاقتباس وطالت الصفحاتُ عن ميزانيّتها (مراجعةُ الوكيل) */
export function StatsStory(props: { from: NativeRoot | "web"; scope?: StoryScope; member?: string }) {
  return (
    <NoTabletScale>
      {props.member ? (
        <MemberTheme member={props.member}>
          <StatsStoryInner {...props} />
        </MemberTheme>
      ) : (
        <StatsStoryInner {...props} />
      )}
    </NoTabletScale>
  );
}

/* 🆕 T854 — **حصادُ غيرك بثيمه** (أحمد ٨ ديسمبر «احتاج الحصاد يكون بنفس لون الشخص إذا فتحته»): الحلقةُ حول صورته بلونه وملفُّه بثيمه
   (`ThemeScope`، T690) — والقصّةُ شاشةٌ مستقلّةٌ كانت تأخذ ثيمَ القارئ. النداءُ نفسُه الذي تقرؤه القصّة (المفتاحُ واحد فلا يُجلب مرّتين)،
   والثيمُ يصل معه؛ قبل وصوله أو من خادمٍ أقدم ⇒ ثيمُ القارئ كما كان */
function MemberTheme({ member, children }: { member: string; children: React.ReactNode }) {
  const mq = useQuery({
    queryKey: memberHarvestKey(member, false),
    queryFn: () => fetchMemberHarvest(member),
    staleTime: REPORT_STALE,
  });
  /* سؤالُ الحلقة حول صورته (`peek`) في الكاش من ملفّه، ويحمل الثيمَ نفسَه — فلا تومض شاشةُ التحميل بثيمك قبل ثيمه (مراجعةُ الوكيل) */
  const peek = useQuery<MemberHarvestPayload>({ queryKey: memberHarvestKey(member, true), enabled: false });
  const full = mq.data && mq.data.available ? mq.data : null;
  const cached = peek.data && peek.data.available ? peek.data : null;
  const theme = full?.person.theme ?? cached?.person.theme ?? null;
  return (
    <ThemeScope themeId={theme}>
      {/* شريطُ الحالة بثيمه كما في ملفّه: ساعةٌ بيضاءُ على أرضٍ فاتحةٍ لا تُرى (مراجعةُ الوكيل) */}
      {theme ? <StatusBar style={statusBarStyleOf(theme)} /> : null}
      {children}
    </ThemeScope>
  );
}

async function fetchMemberHarvest(member: string): Promise<MemberHarvestPayload> {
  return (await api<MemberHarvestPayload>(`/api/v1/profile/${encodeURIComponent(member)}/harvest`)).data;
}

function StatsStoryInner({ from, scope = "all", member }: { from: NativeRoot | "web"; scope?: StoryScope; member?: string }) {
  const { t, tokens, locale, me } = useApp();
  const en = locale === "en";
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { tier, width: winW } = useLayout();
  const wide = scope === "year" && tier === "tabletLandscape";
  const width = wide ? winW - WIDE_PAD * 2 : tier === "tabletPortrait" ? Math.max(320, winW - 96) : tier === "tabletLandscape" ? Math.min(STORY_COL_W, winW) : winW;
  const [page, setPage] = useState(0);

  /* T744 — الشهرُ بإزاحته (الماضي) ومفتاحِه في كاش الصفحة نفسِه: «السابق» على مدّة الشهر يرسم من هنا فوراً */
  const off = scope === "month" ? HARVEST_OFFSET : 0;
  const them = !!member;
  /* 🆕 T767 — الحصادُ بلا الحلقات المعلَّمة دفعةً واحدة (`h=1`)، فمفتاحُه غيرُ مفتاح صفحة التقرير: الصفحةُ تعرض الدفعاتِ وتنقلها */
  const month = scope === "month";
  const q = useQuery({
    queryKey: month ? harvestReportKey() : myReportKey(scope, off),
    queryFn: async () => (await api<MyReportPayload>(month ? HARVEST_REPORT_URL : `/api/v1/me/report?p=${scope}${off ? `&o=${off}` : ""}`)).data,
    staleTime: REPORT_STALE,
    enabled: !them,
  });
  /* T747 — حصادُ غيرك: أرقامُه وأعمالُه في نداءٍ واحد بحارس ملفّه */
  const mq = useQuery({
    queryKey: memberHarvestKey(member ?? "", false),
    queryFn: () => fetchMemberHarvest(member ?? ""),
    staleTime: REPORT_STALE,
    enabled: them,
  });
  const theirs = mq.data && mq.data.available ? mq.data : null;
  const s = them ? (theirs?.stats ?? null) : (q.data?.stats ?? null);
  /* الأسماءُ بقاعدة لوبز وتقييماتُك — ما لا يحمله التقرير؛ وحتى تصل تُرسم صفحةُ «الأكثر» من التقرير */
  const tq = useQuery({
    queryKey: ["me:story-titles", scope, off, "v2"],
    queryFn: async () => (await api<StoryTitlesPayload>(`/api/v1/me/story-titles?p=${scope}${off ? `&o=${off}` : ""}`)).data,
    staleTime: REPORT_STALE,
    enabled: !them,
  });
  const titles = them ? (theirs?.titles ?? null) : (tq.data ?? null);
  /* T774 — «في القمة» بلا أعلى لا يُرسم: قاعٌ وحدَه لا يصنع الصفحة (مراجعةُ الوكيل) */
  const hasRated = !!titles?.rated && (titles.rated.top.length >= 2 || (titles.rated.top.length >= 1 && !!titles.rated.low));
  const hasReview = !!titles?.review;
  /* 🆕 T774 — البصمةُ بلا وجهٍ ولا أنواعٍ صفةٌ وحدَها وصفحةٌ فارغة: تسقط، والصفةُ باقيةٌ في البطاقة */
  const tasteOk = !!s && hasTaste(s, titles);
  /* T774 — حصادُك ينتظر أعمالَه قبل أن يُروى: قائمةُ الصفحات تكبر حين تصل، فلا يُنقل القارئُ من صفحةٍ إلى أخرى تحت إصبعه */
  const titlesReady = them || scope !== "month" || tq.isSuccess || tq.isError;
  const PAGES: Page[] = useMemo(
    () =>
      scope === "year"
        ? ["intro", "time", "top", "taste", ...(titles?.loved.length ? (["loved"] as Page[]) : []), "card"]
        : scope === "month"
          ? /* 🆕 T767 (المقترحُ المعتمد «١أ»): المدخل · الوقتُ والأيّام · مسلسلاتُ الشهر · التقييمات · البصمة (الذروة) · المراجعة · البطاقة.
               والزائرُ بلا صفحة الوقت (تقويمُ غيرك لا يُروى) وبطاقتُه تنتهي بـ«اصنع حصادك» */
            ["intro", ...(them ? [] : (["time"] as Page[])), "top", ...(hasRated ? (["rated"] as Page[]) : []), ...(tasteOk ? (["taste"] as Page[]) : []), ...(hasReview ? (["review"] as Page[]) : []), "card"]
          : ALL_PAGES,
    [scope, titles?.loved.length, hasRated, hasReview, tasteOk, them],
  );
  const monthLabel = theirs ? monthName(theirs.month, locale) : harvestMonth(locale);
  /* الاسمُ المخفيُّ يبقى مخفيّاً كما في ملفّه («مجهول») لا معرّفاً */
  /* سنةُ الشهر المحصود — يناير يحصد ديسمبرَ السنةِ الماضية */
  const harvestYear = theirs && theirs.month > new Date().getMonth() ? new Date().getFullYear() - 1 : new Date().getFullYear();
  const theirName = theirs ? (theirs.person.hide_name ? t.anonymousUser : theirs.person.nickname || theirs.person.username || "") : "";
  const headName = them ? theirName : me?.nickname || me?.username || "";
  const headAvatar = them ? (theirs?.person.hide_name ? null : (theirs?.person.avatar_url ?? null)) : (me?.avatar_url ?? null);
  /* 🆕 T767 — صفحةُ التقييمات تكشف قاعَها بضغطةٍ ثانية؛ وتعود مطويّةً كلّما تُركت */
  const [revealed, setRevealed] = useState(false);
  /* 🆕 T774 — **قامةُ الصفحة تُقاس مرّةً للقصّة كلّها** لا في كلِّ صفحة: كلُّ صفحةٍ كانت تُرسم فارغةً ثمّ تقيس نفسها فتظهر فجأةً
     أو يقفز عنوانُها (مراجعةُ الوكيل) — حركةٌ لم يطلبها أحد. الصفحاتُ تُرسم بعد القياس الأوّل وحدَه، ساكنةً من أوّل إطار */
  const [boxH, setBoxH] = useState(0);
  const reduced = useReducedMotion();
  const year = new Date().getFullYear();

  /* رآها هذا الأسبوع حين فُتحت — لا حين أُكملت: من أغلقها في الصفحة الأولى لا يريدها مرّةً ثانيةً اليوم */
  /* T747 — حصادُ غيرك لا يُعدّ رؤيةً لحصادك */
  useEffect(() => {
    if (!them) markStorySeen();
  }, [them]);

  const close = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace("/web");
  }, [router]);
  const toPage = useCallback(() => router.replace({ pathname: "/statistics", params: { from } }), [router, from]);
  useEffect(() => {
    if (Platform.OS !== "android") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      close();
      return true;
    });
    return () => sub.remove();
  }, [close]);
  /* لا شيءَ يُروى ⇒ الصفحةُ نفسُها تقول فراغَها بنصّها */
  /* T744 — وحصادُ شهرٍ خفيفٍ (دون خمس ساعاتٍ أو عملين) لا يُروى: الصفحةُ مباشرة */
  const thin = scope === "month" && !!s && !s.empty && !harvestWorthy(s);
  useEffect(() => {
    if (them) return;
    if (s?.empty || thin) toPage();
  }, [s?.empty, thin, toPage, them]);
  /* T747 — حصادُ غيرك غابَ (أخفاه أو صار خاصّاً منذ رأيتَ الحلقة) ⇒ يُغلق إلى ملفّه، لا صفحةَ أرقامٍ لك */
  useEffect(() => {
    if (them && mq.data && !mq.data.available) close();
  }, [them, mq.data, close]);

  const card = useStoryCard(!!s && !s.empty && !them, scope);
  const last = PAGES.length - 1;
  const cur: Page = PAGES[Math.min(page, PAGES.length - 1)];
  useEffect(() => setRevealed(false), [page]);
  const tap = useCallback(
    (e: GestureResponderEvent) => {
      /* T854 — **من حافّة الشاشة لا من العنصر الملموس** (مراجعةُ الوكيل): `locationX` يُقاس من أصغر عنصرٍ تحت الإصبع (ملصقٌ، عنوانٌ،
         قرص) لا من الصفحة — فضغطةٌ على يسار ملصقٍ في الوسط كانت «رجوعاً» في الإنجليزيّة، وضغطةُ الرجوع في العربيّة لا تقع أبداً
         على عنصرٍ ضيّق. `pageX` من حافّة الشاشة، والصفحةُ الملموسةُ بعرض الشاشة كلِّها (`winW`) */
      const x = e.nativeEvent.pageX;
      /* طرفُ البداية (يمينٌ في العربيّة) يرجع، وما سواه يتقدّم — كما تُقلَّب صفحاتُ كتابٍ بلغته */
      const back = I18nManager.isRTL ? x > winW * 0.7 : x < winW * 0.3;
      if (month && cur === "rated" && titles?.rated?.low && !revealed) {
        /* T767 — الضغطةُ الأولى تكشف القاعَ في الصفحة نفسِها، والثانيةُ تتقدّم.
           T854 — **وفي أيِّ مكانٍ من الشاشة، طرفُ الرجوع أيضاً** (تسجيلُ أحمد ٨ ديسمبر: ضغط ليكشف فرجعت الصفحة): ما دام الملصقُ
           مخفيّاً فالضغطةُ له، ثمّ يعود التقليبُ كما كان */
        haptic.pick();
        setRevealed(true);
      } else if (back) {
        if (page > 0) {
          haptic.pick();
          setPage(page - 1);
        }
      } else if (page < last) {
        haptic.pick();
        setPage(page + 1);
      } else if (them) {
        /* T747 — آخرُ صفحةٍ في حصاد غيرك لا بطاقةَ بعدها: اللمسةُ تعيدك إلى ملفّه */
        close();
      }
    },
    [page, last, winW, them, close, month, cur, titles?.rated?.low, revealed],
  );

  const id: Page = cur;
  /* 🆕 T753 — في حصاد السنة العريض: ما لم يُبنَ نصفين (المدخلُ · ما أحببت · العادات · البطاقة) يبقى عموداً ٦٠٠ في الوسط — صفوفُه بعرض ١٢٠٠
     كانت تتباعد (مراجعةُ الوكيل) */
  const narrowIn = wide && id !== "time" && id !== "top" && id !== "taste" ? { width: "100%" as const, maxWidth: STORY_COL_W, alignSelf: "center" as const } : null;
  return (
    <ThemCtx.Provider value={them}>
    <WideCtx.Provider value={wide}>
    <View style={{ flex: 1, backgroundColor: tokens.bg }}>
      {/* الوهجُ الأصفرُ أعلى الصفحة — لونُ التمييز بشفافيّته، فيصحّ في الثيمين */}
      <SvgGuard fallback={null}>
        <Svg width="100%" height="60%" style={{ position: "absolute", top: 0, left: 0 }} pointerEvents="none">
          <Defs>
            <RadialGradient id="glow" cx="50%" cy="0%" rx="80%" ry="90%">
              <Stop offset="0" stopColor={tokens.accent} stopOpacity={0.22} />
              <Stop offset="1" stopColor={tokens.accent} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#glow)" />
        </Svg>
      </SvgGuard>

      <View style={{ flex: 1, width, alignSelf: "center" }}>
      {/* T774 — الرأسُ فوق المحتوى: جدارُ المدخل يمتدّ تحته حتى أعلى الشاشة كما في اللوحة */}
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 12, zIndex: 2, elevation: 2 }}>
        {/* أشرطةُ التقدّم — ما مضى وما أنت فيه بلون التمييز، وما بقي بلون السطح */}
        <View style={{ flexDirection: "row", gap: 4 }}>
          {PAGES.map((p, i) => (
            <View key={p} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: i <= page ? tokens.accent : tokens.surface2 }} />
          ))}
        </View>
        <View style={{ height: 48, flexDirection: "row", alignItems: "center" }}>
          <Pressable onPress={close} hitSlop={8} accessibilityRole="button" accessibilityLabel={en ? "Close" : "إغلاق"} style={{ width: 40, height: 40, alignItems: "center", justifyContent: "center" }}>
            <Icon name="close" size={20} color={tokens.fg} />
          </Pressable>
          {/* 🆕 T767 — حصادُ الشهر: صورةُ صاحبه واسمُه في رأس كلِّ صفحة (الهويّةُ أوّلاً) */}
          {month ? (
            <HarvestHead name={headName} avatar={headAvatar} month={monthLabel} />
          ) : (
          <Text size={13} weight="600" muted numberOfLines={1} style={{ flex: 1, textAlign: "center" }}>
            {scope === "year" ? (en ? `${year} Wrapped` : `ملخص ${year}`) : en ? "Your stats · All time" : "إحصائياتك · كلّ الأوقات"}
          </Text>
          )}
          {/* 🆕 الحصاد: كلُّ صفحةٍ تُشارَك صورتَها هي (وقتُك · مسلسلُ سنتك · بصمتُك · ما أحببت)، والمدخلُ والأخيرةُ البطاقة.
              T747 — حصادُ غيرك بلا مشاركة («٣أ»): مكانُ الزرّ محجوزٌ فيبقى العنوانُ في الوسط */}
          {them ? <View style={{ width: 40, height: 40 }} /> : (
          <Pressable onPress={() => void (scope === "year" && SHARE_PAGES[id] ? card.sharePage(SHARE_PAGES[id]!) : card.share())} disabled={!card.ready || card.busy} hitSlop={8} accessibilityRole="button" accessibilityLabel={en ? "Share" : "شارك"} style={{ width: 40, height: 40, alignItems: "center", justifyContent: "center", opacity: card.ready ? 1 : 0.4 }}>
            <Icon name="share" size={20} color={tokens.fg} />
          </Pressable>
          )}
        </View>
      </View>

      {!s || s.empty || !titlesReady ? (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 12 }}>
          {(them ? mq.isError : q.isError) ? (
            <>
              <Text muted>{en ? "Couldn't load the stats." : "تعذّر جلب الأرقام."}</Text>
              <Button label={en ? "Try again" : "أعد المحاولة"} variant="ghost" onPress={() => void (them ? mq.refetch() : q.refetch())} />
            </>
          ) : (
            <ActivityIndicator color={tokens.accent} />
          )}
        </View>
      ) : id === "card" ? (
        /* حصادُ الشهر: عناصرُ صفحته تحمل دخولَها، وتلاشي الصفحة فوقها كان يضاعفه فتومض فارغةً بعد الضغطة (مراجعةُ مصمّم الحركة) */
        <Animated.View key={id} entering={reduced || month ? undefined : FadeIn.duration(220)} style={[{ flex: 1 }, narrowIn]}>
          {them ? (
            <View style={{ flex: 1, paddingHorizontal: PAD, paddingTop: 8, paddingBottom: insets.bottom + 16 }}>
              <HVisitorCard
                width={width - PAD * 2}
                s={s}
                titles={titles}
                name={headName}
                avatar={headAvatar}
                month={monthLabel}
                year={harvestYear}
                onMine={() => router.replace({ pathname: "/stats-story", params: { scope: "month", from } })}
              />
            </View>
          ) : (
            <CardPage card={card} onAll={toPage} month={month} />
          )}
        </Animated.View>
      ) : month ? (
        /* 🆕 T767 — صفحاتُ حصاد الشهر (`HarvestPages`) */
        <Pressable onPress={tap} style={{ flex: 1 }} accessibilityHint={en ? "Tap to continue" : "اضغط للتالي"}>
          <View style={{ flex: 1, paddingHorizontal: PAD, paddingBottom: insets.bottom + 12 }}>
            <View style={{ flex: 1 }} onLayout={(ev) => setBoxH(Math.round(ev.nativeEvent.layout.height))}>
              {/* T774 — كلُّ صفحةٍ تدخل بعناصرها (`In` في HarvestPages) لا بتلاشٍ فوقها يضاعفه؛ والقامةُ مقيسةٌ قبلها فلا قفز */}
              {!boxH ? null : (
              <View key={id} style={{ flex: 1 }}>
              {id === "intro" ? (
                <HIntro key={id} s={s} titles={titles} month={monthLabel} width={width} boxH={boxH} bleed={insets.top + 8 + 3 + 48} />
              ) : id === "time" ? (
                <HTime key={id} s={s} monthName={monthLabel} width={width - PAD * 2} boxH={boxH} />
              ) : id === "top" ? (
                <HTop key={id} s={s} titles={titles} width={width - PAD * 2} boxH={boxH} note={them ? bulkNote(s, monthLabel, locale) : null} />
              ) : id === "rated" && titles?.rated ? (
                <HRated key={id} top={titles.rated.top} low={titles.rated.low} revealed={revealed} boxH={boxH} />
              ) : id === "review" && titles?.review ? (
                <HReview key={id} r={titles.review} activity={them ? null : (titles.activity ?? null)} boxH={boxH} />
              ) : (
                <HTaste key={id} s={s} titles={titles} width={width - PAD * 2} />
              )}
              </View>
              )}
            </View>
            {/* التلميحُ في الصفحة الأولى وحدَها — بعدها يعرف القارئُ اللعبة (مراجعةُ خبير عدم الملل) */}
            <View style={{ height: 36, alignItems: "center", justifyContent: "center" }}>
              {page === 0 ? (
                <Text size={15} weight="700" muted>
                  {en ? "Tap for next ›" : "اضغط للتالي ‹"}
                </Text>
              ) : null}
            </View>
          </View>
        </Pressable>
      ) : (
        <Pressable onPress={tap} style={{ flex: 1 }} accessibilityHint={en ? "Tap to continue" : "اضغط للمتابعة"}>
          <Animated.View key={id} entering={FadeIn.duration(220)} style={[{ flex: 1, paddingHorizontal: PAD, paddingBottom: insets.bottom + 16 }, narrowIn]}>
            {id === "intro" ? (
              <IntroPage name={them ? theirName : me?.nickname || me?.username || ""} year={year} month={null} />
            ) : id === "time" ? (
              scope === "year" ? <YearTimePage s={s} /> : <TimePage s={s} />
            ) : id === "top" ? (
              <TopPage s={s} titles={titles} scope={scope} />
            ) : id === "taste" ? (
              <TastePage s={s} scope={scope} />
            ) : id === "loved" ? (
              <LovedPage items={titles?.loved ?? []} />
            ) : (
              <HabitsPage s={s} />
            )}
            {/* T744 (مراجعةُ خبير المحتوى) — «اضغط» كما تقولها تطبيقاتُ الخليج، لا «المس» المترجَمة حرفاً */}
            <Text size={12} muted style={{ textAlign: "center", marginTop: 12 }}>{en ? "Tap to continue" : "اضغط للمتابعة"}</Text>
          </Animated.View>
        </Pressable>
      )}
      </View>
    </View>
    </WideCtx.Provider>
    </ThemCtx.Provider>
  );
}

/* ══════════════════════ الصفحات ══════════════════════ */

/** رقمٌ كبيرٌ وتمييزُه تحته — المعدودُ بقاعدته: الواحدُ والاثنان كلمةٌ بلا رقم */
function Big({ n, w, tail }: { n: number; w: Words; tail?: string }) {
  const { tokens, locale } = useApp();
  const c = countedUnit(n, w, locale);
  return (
    <View style={{ alignItems: "center" }}>
      {c.value ? <Text size={96} weight="800" color={tokens.accent} style={{ lineHeight: 104, fontVariant: ["tabular-nums"] }}>{num(n, locale)}</Text> : null}
      <Text size={c.value ? 24 : 44} weight="700" color={c.value ? tokens.fg : tokens.accent} style={{ textAlign: "center" }}>{tail ? `${c.unit} ${tail}` : c.unit}</Text>
    </View>
  );
}

function Kicker({ children }: { children: string }) {
  return (
    <Text size={15} weight="600" muted style={{ textAlign: "center", marginTop: 24, marginBottom: 12 }}>
      {children}
    </Text>
  );
}

function TimePage({ s }: { s: ReportStats }) {
  const { tokens, locale } = useApp();
  const en = locale === "en";
  const days = Math.floor(s.minutes / 1440);
  const shows = s.titles - s.movies;
  const line = [s.episodes > 0 ? counted(s.episodes, W.ep, locale) : null, shows > 0 ? counted(shows, W.tv, locale) : null, s.movies > 0 ? counted(s.movies, W.mv, locale) : null]
    .filter(Boolean)
    .join(" · ");
  const posters = s.topTitles.filter((x) => x.poster).slice(0, 3);
  /* الأوسطُ أوّلُها، والجانبيّان خلفه مائلان — مروحةُ الصورة المعتمدة */
  const order = posters.length === 3 ? [posters[1], posters[0], posters[2]] : posters;
  return (
    <View style={{ flex: 1 }}>
      <Kicker>{en ? "Your time on Loopz" : "وقتك في لوبز"}</Kicker>
      {days > 0 ? <Big n={days} w={W.day} tail={en ? "of watching" : "من المشاهدة"} /> : <Big n={Math.max(1, Math.round(s.minutes / 60))} w={W.hour} tail={en ? "of watching" : "من المشاهدة"} />}
      {line ? <Text size={15} muted style={{ textAlign: "center", marginTop: 10, fontVariant: ["tabular-nums"] }}>{line}</Text> : null}
      <View style={{ flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", marginTop: 16 }}>
        {order.map((t, i) => {
          const mid = order.length === 3 ? i === 1 : i === 0;
          const w = mid ? 168 : 128;
          const uri = posterFor(t.poster, w);
          return (
            <View
              key={t.key}
              style={{
                width: w,
                aspectRatio: 2 / 3,
                borderRadius: radius.md,
                overflow: "hidden",
                backgroundColor: tokens.surface2,
                zIndex: mid ? 2 : 1,
                marginHorizontal: mid ? -18 : 0,
                transform: [{ rotate: mid ? "0deg" : i === 0 ? "-8deg" : "8deg" }, { translateY: mid ? 0 : 14 }],
                opacity: mid ? 1 : 0.85,
              }}
            >
              {uri ? <Image source={{ uri }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" /> : null}
            </View>
          );
        })}
      </View>
    </View>
  );
}

function TopPage({ s, titles, scope }: { s: ReportStats; titles: StoryTitlesPayload | null; scope: StoryScope }) {
  const { tokens, locale } = useApp();
  const them = useThem();
  const wide = useWide();
  /* T602 — قامةُ الصفحة الفعليّة (بعد الشريط والتلميح والحوافّ الآمنة) لا قامةُ الشاشة: المقاساتُ منها كي لا تفيض المنصّة */
  const [box, setBox] = useState(0);
  const en = locale === "en";
  /* الاسمُ بقاعدة لوبز من `story-titles` (إنجليزيٌّ إلّا العربيَّ الأصل)، وحتى يصل فاسمُ التقرير */
  const pick = (x: StoryTitle | ReportTitle | undefined) =>
    x ? ("poster_path" in x ? { key: x.key, title: x.title, poster: x.poster_path, minutes: x.minutes, episodes: x.episodes, movie: x.kind === "movie" } : { key: x.key, title: x.title, poster: x.poster, minutes: x.minutes, episodes: x.episodes, movie: x.mediaType === "movie" }) : undefined;
  const list = titles?.top.length ? titles.top.map(pick) : s.topTitles.slice(0, 3).map(pick);
  const top = list[0];
  const next = list.slice(1, 3).filter((x): x is NonNullable<typeof x> => !!x);
  if (!top) return <View style={{ flex: 1 }} />;
  /* 🆕 T602 (q30 «ب») — **منصّةٌ في منتصف الشاشة**: كان الثاني والثالث مدفوعَين إلى القاع (`marginTop: "auto"`) فيكبر الفراغُ تحت
     الاسم كلّما طال الهاتف. الآن كتلةٌ واحدةٌ تتوسّط، والملصقاتُ تُقاس من ارتفاع الشاشة من قامة الصفحة نفسِها فتصغر في القصير (iPhone SE) ولا يفيض شيء */
  const share = shareLine(top.minutes, s.minutes, s.titles, en, them);
  /* الثابتُ: العنوانُ الصغير ٥٦ · الاسمُ بسطرين ٦٨+١٦ · السطرُ تحته ٢٤ · سطرُ النصيب ٢٤ · المنصّةُ بلا ملصقيها (فراغٌ ورقمٌ واسمٌ وساعات) ٨١.
     الباقي يتقاسمه ملصقُ الأوّل (×١٫٥) وملصقا المنصّة (٠٫٤٨ من عرضه ×١٫٥) */
  /* 🆕 T753 — بالعرض الاسمُ وسطورُه في نصف البداية، فعمودُ الملصقات لا يحمل إلّا المنصّة */
  const fixed = wide ? 24 + (next.length ? 81 + 22 : 0) : 56 + 84 + 24 + (share ? 24 : 0) + (next.length ? 81 : 0);
  const k = next.length ? 1.5 + 1.5 * 0.48 : 1.5;
  const heroW = box ? Math.max(96, Math.min(wide ? 260 : 200, Math.floor((box - fixed) / k))) : 0;
  const sideW = Math.round(heroW * 0.48);
  const uri = heroW ? posterFor(top.poster, heroW) : null;
  const sub = [top.episodes > 1 ? counted(top.episodes, W.ep, locale) : null, storyTime(top.minutes, locale)].filter(Boolean).join(" · ");
  if (!box) return <View style={{ flex: 1 }} onLayout={(e) => setBox(Math.round(e.nativeEvent.layout.height))} />;
  const kicker = (
    <Kicker>
      {scope === "year"
        ? top.movie ? (en ? "Your movie of the year" : "فيلم سنتك") : en ? "Your show of the year" : "مسلسل سنتك"
        : scope === "month"
          ? them
            ? top.movie ? (en ? "Movie of the month" : "فيلم الشهر") : en ? "Show of the month" : "مسلسل الشهر"
            : top.movie ? (en ? "Your movie of the month" : "فيلم شهرك") : en ? "Your show of the month" : "مسلسل شهرك"
          : en ? "Your most watched" : "أكثر عملٍ شاهدته"}
    </Kicker>
  );
  const hero = (
    <View style={{ width: heroW, aspectRatio: 2 / 3, borderRadius: radius.card, overflow: "hidden", backgroundColor: tokens.surface2, borderWidth: 2, borderColor: tokens.accent }}>
      {uri ? <Image source={{ uri }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" /> : null}
    </View>
  );
  const words = (
    <>
    <Text size={26} weight="800" numberOfLines={2} autoDir style={{ textAlign: "center", marginTop: 16, lineHeight: 34 }}>{top.title}</Text>
    <Text size={15} muted style={{ textAlign: "center", marginTop: 4, fontVariant: ["tabular-nums"] }}>{sub}</Text>
    {share ? <Text size={13} weight="600" color={tokens.accent} style={{ textAlign: "center", marginTop: 6 }}>{share}</Text> : null}
    </>
  );
  const podium = (
    next.length ? (
      <View style={{ flexDirection: "row", justifyContent: "center", gap: 28, marginTop: 22 }}>
        {next.map((t, i) => (
          <View key={t.key} style={{ width: sideW + 22, alignItems: "center" }}>
            <View style={{ width: sideW, aspectRatio: 2 / 3, borderRadius: radius.md, overflow: "hidden", backgroundColor: tokens.surface2 }}>
              {t.poster ? <Image source={{ uri: posterFor(t.poster, sideW) ?? undefined }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" /> : null}
            </View>
            {/* رقمُ المنصّة تحت الملصق لا فوقه — لا كلامَ فوق صورة (q27) */}
            <Text size={16} weight="800" color={tokens.accent} style={{ marginTop: 6 }}>{num(i + 2, locale)}</Text>
            <Text size={12} weight="700" numberOfLines={1} autoDir style={{ textAlign: "center", alignSelf: "stretch" }}>{t.title}</Text>
            <Text size={11} muted style={{ fontVariant: ["tabular-nums"] }}>{storyTime(t.minutes, locale)}</Text>
          </View>
        ))}
      </View>
    ) : null
  );
  if (wide)
    return (
      <View style={{ flex: 1 }} onLayout={(e) => setBox(Math.round(e.nativeEvent.layout.height))}>
        <Halves
          start={
            <>
              {kicker}
              {words}
            </>
          }
          end={
            <View style={{ alignItems: "center" }}>
              {hero}
              {podium}
            </View>
          }
        />
      </View>
    );
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }} onLayout={(e) => setBox(Math.round(e.nativeEvent.layout.height))}>
      {kicker}
      {hero}
      {words}
      {podium}
    </View>
  );
}

/**
 * 🆕 T602 (q30 «ب») — **نصيبُ الأوّل من وقتك** سطراً تحت اسمه: نصف/ثلث/ربع حين يقرب الكسرُ (±3 نقاط) وإلّا نسبةٌ صريحة.
 * لا يظهر لعملٍ وحيد (100% لا تقول شيئاً) ولا تحت 10%.
 */
function shareLine(topMin: number, totalMin: number, titles: number, en: boolean, them = false): string | null {
  if (titles < 2 || totalMin <= 0) return null;
  const pct = Math.round((topMin / totalMin) * 100);
  if (pct < 10 || pct >= 100) return null;
  const near = (x: number) => Math.abs(pct - x) <= 3;
  /* T747 — عن غيرك: «وقت المشاهدة» بلا ضمير */
  const yours = en ? (them ? "the watch time" : "your watch time") : them ? "وقت المشاهدة" : "وقت مشاهدتك";
  if (near(50)) return en ? `About half ${yours}` : `نحو نصف ${yours}`;
  if (near(33)) return en ? `About a third of ${yours}` : `نحو ثلث ${yours}`;
  if (near(25)) return en ? `About a quarter of ${yours}` : `نحو ربع ${yours}`;
  return en ? `${pct}% of ${yours}` : `${pct}% من ${yours}`;
}

function TastePage({ s, scope }: { s: ReportStats; scope: StoryScope }) {
  const { tokens, locale } = useApp();
  const them = useThem();
  const wide = useWide();
  const width = useStoryWidth();
  const en = locale === "en";
  const anime = s.mix.find((m) => m.key === "anime")?.pct ?? 0;
  const persona = yearPersona({ genres: s.taste.genres, animePct: anime, thin: s.taste.thin }, en ? "en" : "ar", scope);
  const genres = s.taste.genres.slice(0, 3);
  const artist = s.taste.artists[0] ?? null;
  const decade = s.releaseYears.reduce<{ decade: number; pct: number } | null>((b, x) => (!b || x.pct > b.pct ? x : b), null);
  /* 🆕 T602 (q24 «أ») — **الفراغُ يمتلئ بأعمالك**: الرابعُ إلى السادس من أكثر ما شاهدت (الثلاثةُ الأولى في صفحة «أكثر عملٍ شاهدته»
     قبلها فلا تتكرّر). أقلُّ من أربعة أعمال: لا قسم، ولا خانةَ فارغة */
  const [box, setBox] = useState(0);
  /* الملصقاتُ تأخذ ما بقي من قامة الصفحة بعد ما فوقها (نحو ٤٢٠ بشخصيّةٍ في سطرين)، وتحت ٦٤ لا قسم — لا فيضَ في iPhone SE */
  /* 🆕 T753 — بالعرض: الشخصيّةُ وحدها في نصف البداية، فعمودُ النهاية يحمل المربّعاتِ والملصقاتِ بنصف العرض */
  const room = box ? Math.floor((box - (wide ? 280 : 420)) / 1.5) : 0;
  const colW = wide ? Math.floor((width - 48) / 2) : width - PAD * 2;
  const posterW = Math.min(wide ? 140 : 108, Math.floor((colW - 20) / 3), room);
  const more = posterW >= 64 ? s.topTitles.slice(3, 6).filter((x) => !!x.poster) : [];
  const photo = artist ? profileUrl(artist.photo, "w185") : null;
  const head = (
    <>
      <Kicker>{them ? (en ? "Taste fingerprint" : "بصمة الذائقة") : en ? "Your taste fingerprint" : "بصمة ذائقتك"}</Kicker>
      <Text size={40} weight="800" color={tokens.accent} style={{ textAlign: "center", lineHeight: 52 }}>{persona}</Text>
    </>
  );
  const body = (
    <>
      {/* 🆕 T602 (q24 «أ») — الأنواعُ الثلاثة مربّعاتٌ كالتي تحتها بدل الأشرطة: الرقمُ يُقرأ من بعيد والاسمُ تحته بسطرين */}
      {genres.length ? (
        <View style={{ flexDirection: "row", gap: 10, marginTop: 28 }}>
          {genres.map((g) => (
            <Tile key={g.slug} label={g.name} value={`${g.pct}%`} big />
          ))}
        </View>
      ) : null}
      <View style={{ flexDirection: "row", gap: 10, marginTop: 10 }}>
        {decade ? <Tile label={en ? `From the ${decade.decade}s` : `من أعمال عقد ${decade.decade}`} value={`${decade.pct}%`} big /> : null}
        {artist ? (
          <View style={{ flex: 2, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: radius.card, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface }}>
            <View style={{ width: 44, height: 44, borderRadius: 22, overflow: "hidden", backgroundColor: tokens.surface2 }}>
              {photo ? <Image source={{ uri: photo }} style={{ width: "100%", height: "100%" }} contentFit="cover" /> : null}
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text size={12} muted numberOfLines={1}>{en ? "Most present" : "الأكثر حضوراً"}</Text>
              {/* الاسمُ كاملاً بسطرين لا «Minami Takaya…» */}
              <Text size={15} weight="800" color={tokens.accent} numberOfLines={2} autoDir style={{ lineHeight: 20 }}>{artist.name}</Text>
            </View>
          </View>
        ) : null}
      </View>
      {more.length ? (
        <>
          <Text size={15} weight="700" style={{ textAlign: "center", marginTop: 28, marginBottom: 12 }}>{them ? (en ? "From the fingerprint" : "أعمالٌ من البصمة") : en ? "From your fingerprint" : "أعمالٌ من بصمتك"}</Text>
          <View style={{ flexDirection: "row", gap: 10, justifyContent: "center" }}>
            {more.map((x) => (
              <View key={x.key} style={{ width: posterW, aspectRatio: 2 / 3, borderRadius: radius.poster, overflow: "hidden", backgroundColor: tokens.surface2 }}>
                <Image source={{ uri: posterFor(x.poster, posterW) ?? undefined }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" />
              </View>
            ))}
          </View>
        </>
      ) : null}
    </>
  );
  if (wide)
    return (
      <View style={{ flex: 1 }} onLayout={(e) => setBox(Math.round(e.nativeEvent.layout.height))}>
        <Halves start={head} end={body} />
      </View>
    );
  return (
    <View style={{ flex: 1, justifyContent: "center" }} onLayout={(e) => setBox(Math.round(e.nativeEvent.layout.height))}>
      {head}
      {body}
    </View>
  );
}

function HabitsPage({ s }: { s: ReportStats }) {
  const { tokens, locale } = useApp();
  const en = locale === "en";
  const h = s.habits;
  const tod = h.timeOfDay.reduce<(typeof h.timeOfDay)[number] | null>((b, x) => (!b || x.pct > b.pct ? x : b), null);
  const todLabel: Record<string, string> = en
    ? { morning: "Mornings", afternoon: "Afternoons", evening: "Evenings", night: "Nights" }
    : { morning: "الصباح", afternoon: "الظهيرة", evening: "المساء", night: "الليل" };
  return (
    <View style={{ flex: 1 }}>
      <Kicker>{en ? "Your habits" : "عاداتك"}</Kicker>
      <Text size={40} weight="800" color={tokens.accent} style={{ textAlign: "center", lineHeight: 52 }}>{rhythmLabel(h.rhythm, en)}</Text>
      {h.primeHours ? (
        <View style={{ flexDirection: "row", justifyContent: "center", flexWrap: "wrap", columnGap: 5, marginTop: 6 }}>
          <Text size={15} muted>{en ? "Most active around" : "أنشط ما تكون عند"}</Text>
          <Text size={15} muted style={{ writingDirection: "ltr" }}>{primeLabel(h.primeHours)}</Text>
        </View>
      ) : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 36 }}>
        {s.streak > 0 ? <Stat label={en ? "Longest streak" : "أطول سلسلة"} value={counted(s.streak, W.streak, locale)} /> : null}
        {s.activeDays > 0 ? <Stat label={en ? "Days you watched" : "أيامٌ شاهدت فيها"} value={counted(s.activeDays, W.day, locale)} /> : null}
        {h.longestSessionMin > 0 ? <Stat label={en ? "Longest sitting" : "أطول جلسة"} value={storyTime(h.longestSessionMin, locale)} /> : null}
        {tod && tod.pct > 0 ? <Stat label={en ? "Your time of day" : "وقتك المفضّل"} value={`${todLabel[tod.key]} · ${tod.pct}%`} /> : null}
      </View>
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  const { tokens } = useApp();
  return (
    <View style={{ width: "48%", flexGrow: 1, padding: 14, borderRadius: radius.card, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface, gap: 4 }}>
      <Text size={12} muted numberOfLines={1}>{label}</Text>
      <Text size={18} weight="800" numberOfLines={1} style={{ fontVariant: ["tabular-nums"] }}>{value}</Text>
    </View>
  );
}

/* ══════════════════════ صفحاتُ الحصاد ══════════════════════ */

/** المدخل — «حصادك في 2026» على وهج التمييز */
function IntroPage({ name, year, month }: { name: string; year: number; month: string | null }) {
  const { tokens, locale } = useApp();
  const en = locale === "en";
  /* 🆕 T744 — حصادُ الشهر: اسمُ الشهر مكانَ السنة، **وبلا عددِ صفحات** (مراجعةُ خبير المحتوى): صفحتا التقييمات والمراجعة قد
     تسقطان فيكذب «سبع صفحات» */
  const them = useThem();
  if (month) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 6 }}>
        {name ? <Text size={16} weight="700" muted>{name}</Text> : null}
        {/* T747 — حصادُ غيرك: «حصاد» بلا ضمير، واسمُه فوقها يقول لمن */}
        <Text size={44} weight="800" style={{ textAlign: "center", lineHeight: 56 }}>{en ? (them ? "Their" : "Your") : them ? "ملخص" : "ملخصك في"}</Text>
        {/* T819 — سطرٌ واحدٌ يصغر ليتّسع، كغلاف الحصاد (`HIntro`): ٧٢ ثابتةٌ تكسر September وNovember وDecember و«أغسطس» */}
        <Text size={72} weight="800" color={tokens.accent} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.4} style={{ lineHeight: 88, textAlign: "center", alignSelf: "stretch" }}>{month}</Text>
        {en ? <Text size={44} weight="800" style={{ lineHeight: 56 }}>Wrapped</Text> : null}
        <Text size={15} muted style={{ textAlign: "center", marginTop: 18 }}>
          {them ? (en ? `Their ${month} on Loopz` : `مشاهدات ${month} في لوبز`) : en ? `Here's your ${month} on Loopz` : `هذا ما شاهدته في ${month}`}
        </Text>
      </View>
    );
  }
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 6 }}>
      {name ? <Text size={16} weight="700" muted>{name}</Text> : null}
      <Text size={44} weight="800" style={{ textAlign: "center", lineHeight: 56 }}>{en ? "Your" : "ملخصك في"}</Text>
      <Text size={84} weight="800" color={tokens.accent} style={{ lineHeight: 96, fontVariant: ["tabular-nums"] }}>{String(year)}</Text>
      {en ? <Text size={44} weight="800" style={{ lineHeight: 56 }}>Wrapped</Text> : null}
      <Text size={15} muted style={{ textAlign: "center", marginTop: 18 }}>{en ? "Your year on Loopz, in six pages" : "سنتك في لوبز في ستّ صفحات"}</Text>
    </View>
  );
}

/** وقتُ السنة — الساعاتُ كبيرةً وأيّامُها، ثمّ أعمدةُ الشهور وأعلاها بلون التمييز */
function YearTimePage({ s, month = false }: { s: ReportStats; month?: boolean }) {
  const { tokens, locale } = useApp();
  const them = useThem();
  const wide = useWide();
  const en = locale === "en";
  const hours = Math.round(s.minutes / 60);
  const days = Math.floor(s.minutes / 1440);
  const peak = Math.max(1, ...s.buckets.map((b) => b.minutes));
  const best = s.buckets.reduce((b, x, i) => (x.minutes > (s.buckets[b]?.minutes ?? -1) ? i : b), 0);
  const dayLine = en ? `That's ${days} full day${days === 1 ? "" : "s"}` : days === 1 ? "أي يومٌ كامل" : days === 2 ? "أي يومان كاملان" : `أي ${counted(days, W.day, locale)} كاملة`;
  /* 🆕 T744 — الشهرُ (مراجعةُ خبير المحتوى): «شاهدت هذا الشهر» لا «قضيت مع الشاشة» (تُقرأ تقريرَ وقتِ شاشةٍ يلوم)، والأيّامُ **مقرَّبةً
     بـ«نحو»** لا مقطوعة (٤٦ ساعة «نحو يومين» لا «يومٌ واحد») — وتحت يومٍ لا سطر */
  const roundDays = Math.round(s.minutes / 1440);
  const monthDays = en
    ? `About ${roundDays} full day${roundDays === 1 ? "" : "s"}`
    : roundDays === 1 ? "نحو يومٍ كامل" : roundDays === 2 ? "نحو يومين كاملين" : roundDays <= 10 ? `نحو ${num(roundDays, locale)} أيام كاملة` : `نحو ${num(roundDays, locale)} يوماً كاملاً`;
  const peakLine = s.buckets[best]?.minutes ? (
    <Text size={13} muted style={{ textAlign: "center", marginTop: 10 }}>
      {month
        ? en
          ? `${them ? "Biggest day" : "Your biggest day"}: ${bucketName(s.buckets[best], "month", locale)} · ${storyTime(s.buckets[best].minutes, locale)}`
          : `${them ? "أكثر الأيام مشاهدةً" : "أكثر أيامك مشاهدةً"}: ${bucketName(s.buckets[best], "month", locale)} · ${storyTime(s.buckets[best].minutes, locale)}`
        : en ? `${s.buckets[best].label} was your peak` : `${s.buckets[best].label} شهرك الأعلى`}
    </Text>
  ) : null;
  /* 🆕 T753 — حصادُ السنة بالعرض: الساعاتُ في البداية والأعمدةُ في النهاية */
  if (wide && !month)
    return (
      <Halves
        start={
          <>
            <Kicker>{en ? "You spent with the screen" : "قضيت مع الشاشة"}</Kicker>
            <Big n={Math.max(1, hours)} w={W.hour} />
            {days > 0 ? <Text size={15} muted style={{ textAlign: "center", marginTop: 8 }}>{dayLine}</Text> : null}
          </>
        }
        end={
          <>
            <View style={{ height: 260, flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
              {s.buckets.map((b, i) => (
                <View key={i} style={{ flex: 1, height: `${Math.max(4, (b.minutes / peak) * 100)}%`, borderRadius: 6, backgroundColor: i === best ? tokens.accent : tokens.surface2 }} />
              ))}
            </View>
            {peakLine}
          </>
        }
      />
    );
  return (
    <View style={{ flex: 1 }}>
      <Kicker>{month ? (them ? (en ? "Watch time this month" : "وقت المشاهدة هذا الشهر") : en ? "You watched" : "شاهدت هذا الشهر") : en ? "You spent with the screen" : "قضيت مع الشاشة"}</Kicker>
      <Big n={Math.max(1, hours)} w={W.hour} />
      {month ? (
        hours >= 24 ? <Text size={15} muted style={{ textAlign: "center", marginTop: 8 }}>{monthDays}</Text> : null
      ) : days > 0 ? (
        <Text size={15} muted style={{ textAlign: "center", marginTop: 8 }}>{dayLine}</Text>
      ) : null}
      {/* T744 — الشهرُ ثلاثون عموداً لا اثنا عشر: الفجوةُ أضيق كي لا تصير الأعمدةُ خيوطاً */}
      <View style={{ flex: 1, flexDirection: "row", alignItems: "flex-end", gap: month ? 3 : 6, marginTop: 24, maxHeight: 220 }}>
        {s.buckets.map((b, i) => (
          <View key={i} style={{ flex: 1, height: `${Math.max(4, (b.minutes / peak) * 100)}%`, borderRadius: 5, backgroundColor: i === best ? tokens.accent : tokens.surface2 }} />
        ))}
      </View>
      {peakLine}
    </View>
  );
}

/** أكثرُ ما أحببت — أعلى ما قيّمتَه ممّا شاهدته هذه السنة */
function LovedPage({ items }: { items: StoryTitle[] }) {
  const { tokens, locale } = useApp();
  const en = locale === "en";
  return (
    <View style={{ flex: 1 }}>
      <Kicker>{en ? "What you loved most" : "أكثر ما أحببت"}</Kicker>
      <View style={{ gap: 14, marginTop: 8 }}>
        {items.slice(0, 4).map((t, i) => (
          <View key={t.key} style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
            <Text size={28} weight="800" color={tokens.accent} style={{ width: 26, textAlign: "center" }}>{num(i + 1, locale)}</Text>
            <View style={{ width: 64, aspectRatio: 2 / 3, borderRadius: 8, overflow: "hidden", backgroundColor: tokens.surface2 }}>
              {t.poster_path ? <Image source={{ uri: posterFor(t.poster_path, 64) ?? undefined }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" /> : null}
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
              <Text size={18} weight="800" numberOfLines={2} autoDir>{t.title}</Text>
              <Text size={15} weight="700" color={tokens.accent} style={{ writingDirection: "ltr", fontVariant: ["tabular-nums"] }}>{`${t.rating ?? 0}/10`}</Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

function CardPage({ card, onAll, month }: { card: StoryCard; onAll: () => void; /** T774 — حصادُ الشهر كما في اللوحة: البطاقةُ وزرّاها وحدَهم */ month?: boolean }) {
  const { tokens, locale } = useApp();
  const en = locale === "en";
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, paddingHorizontal: PAD, paddingBottom: insets.bottom + 16, gap: 12 }}>
      {month ? <View style={{ height: 8 }} /> : <Kicker>{en ? "Your card is ready" : "بطاقتك جاهزة"}</Kicker>}
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <View style={{ height: "100%", aspectRatio: 9 / 16, maxWidth: "100%", borderRadius: radius.card, overflow: "hidden", backgroundColor: tokens.surface, borderWidth: 1, borderColor: tokens.border, alignItems: "center", justifyContent: "center" }}>
          {card.uri ? (
            <Image source={{ uri: card.uri }} style={{ width: "100%", height: "100%" }} contentFit="contain" transition={200} />
          ) : card.failed ? (
            <Text size={13} muted style={{ textAlign: "center", padding: 16 }}>{en ? "Couldn't draw your card." : "تعذّر رسم بطاقتك."}</Text>
          ) : (
            <ActivityIndicator color={tokens.accent} />
          )}
        </View>
      </View>
      {/* 🆕 T767 — «مشاركة» و«حفظ الصورة» جنباً إلى جنب (المقترحُ المعتمد): الصورةُ نفسُها في الحالين */}
      <View style={{ flexDirection: "row", gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Button label={en ? "Share" : "مشاركة"} busy={card.busy} disabled={!card.ready} onPress={() => void card.share()} />
        </View>
        <View style={{ flex: 1 }}>
          <Button label={card.saved ? (en ? "Saved" : "حُفظت") : en ? "Save image" : "حفظ الصورة"} variant="ghost" disabled={!card.ready || card.saved} onPress={() => void card.save()} />
        </View>
      </View>
      {card.note ? <Text size={13} muted style={{ textAlign: "center" }}>{card.note}</Text> : null}
      {month ? null : <Button label={en ? "All numbers and reports" : "كلّ الأرقام والتقارير"} variant="ghost" onPress={onAll} />}
    </View>
  );
}

/* ══════════════════════ البطاقة ══════════════════════ */

type StoryCard = { uri: string | null; ready: boolean; failed: boolean; busy: boolean; saved: boolean; note: string | null; share: () => Promise<void>; save: () => Promise<void>; sharePage: (page: string) => Promise<void> };

/**
 * البطاقةُ تُرسم مرّةً حين تُفتح القصّة (لا حين تصل صفحتُها — فتكون جاهزةً هناك)، وتُحفظ في الكاش باسمٍ موقوت يُمسح سابقُه
 * (وصفةُ `useShareReport`)؛ والمشاركةُ الملفُّ نفسُه الذي تراه، لا رسمٌ ثانٍ.
 */
function useStoryCard(enabled: boolean, scope: StoryScope): StoryCard {
  const { t } = useApp();
  const [uri, setUri] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const started = useRef(false);
  useEffect(() => {
    if (!enabled || started.current) return;
    started.current = true;
    void (async () => {
      try {
        for (const f of Paths.cache.list()) {
          if (f instanceof File && f.name.startsWith("loopz-story-")) f.delete();
        }
        const file = new File(Paths.cache, `loopz-story-${Date.now()}.png`);
        /* T744 — حصادُ الشهر: بطاقةُ القصّة للشهر الماضي (`story=1`) لا صورةُ تقرير الشهر الجاري العريضة */
        await downloadTo(scope === "month" ? `/api/v1/me/report/image?p=month&o=${HARVEST_OFFSET}&story=1` : `/api/v1/me/report/image?p=${scope}`, file);
        setUri(file.uri);
      } catch {
        setFailed(true);
      }
    })();
  }, [enabled, scope]);
  const share = useCallback(async () => {
    if (!uri || busy) return;
    haptic.pick();
    setBusy(true);
    try {
      const Sharing = await import("expo-sharing");
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: "image/png", UTI: "public.png", dialogTitle: t.storyShareTitle });
    } catch {
      /* أُغلقت ورقةُ المشاركة أو غابت الوحدة — لا شيءَ يُقال فوق قصّة */
    } finally {
      setBusy(false);
    }
  }, [uri, busy, t]);
  /* 🆕 T767 — **حفظُ الصورة في المعرض** بوصفة عارض الصور (`PhotoViewer`): إذنُ «الحفظ فقط» ثمّ `Asset.create` (SDK 58) */
  const [saved, setSaved] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const save = useCallback(async () => {
    if (!uri || saved) return;
    haptic.pick();
    try {
      const Media = await import("expo-media-library");
      const perm = await Media.requestPermissionsAsync(true);
      if (!perm.granted) {
        setNote(t.msgSaveDenied);
        return;
      }
      await Media.Asset.create(uri);
      haptic.success();
      setSaved(true);
      setNote(null);
    } catch {
      setNote(t.apiInternal);
    }
  }, [uri, saved, t]);
  /* 🆕 الحصاد — صورةُ الصفحة نفسِها تُرسم حين تُطلب (لا قبلها: أربعُ صورٍ لا يشاركها أكثرُ الناس) ثمّ تُشارَك */
  const sharePage = useCallback(
    async (page: string) => {
      if (busy) return;
      haptic.pick();
      setBusy(true);
      try {
        const file = new File(Paths.cache, `loopz-story-${page}-${Date.now()}.png`);
        await downloadTo(`/api/v1/me/report/image?p=year&page=${page}`, file);
        const Sharing = await import("expo-sharing");
        if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(file.uri, { mimeType: "image/png", UTI: "public.png", dialogTitle: t.storySharePage });
      } catch {
        /* لم تُرسم أو أُغلقت الورقة — لا شيءَ يُقال فوق قصّة */
      } finally {
        setBusy(false);
      }
    },
    [busy, t],
  );
  return useMemo(() => ({ uri, ready: !!uri, failed, busy, saved, note, share, save, sharePage }), [uri, failed, busy, saved, note, share, save, sharePage]);
}
