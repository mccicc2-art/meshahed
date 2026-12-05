import React, { useCallback, useEffect, useRef, useState } from "react";
import { BackHandler, Linking, PanResponder, Platform, Pressable, ScrollView, View, useWindowDimensions, type ScrollViewInstance } from "react-native";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, write } from "../api";
import { useApp } from "../state";
import { Button, Text, TopBar } from "../ui";
import { Sheet } from "../library/Sheet";
import { ToastHost, type ToastHostRef } from "../HoldHost";
import { LinkCard } from "../settings/LinkCard";
import { Icon } from "../icons";
import { radius, statusBarStyleOf } from "../theme";
import { Chip } from "../library/Chip";
import { shell, type NativeRoot } from "../shell";
import { haptic } from "../haptics";
import { posterFor } from "../poster";
import { usePullRefresh } from "../pullRefresh";
import { OneTimeHint } from "../library/OneTimeHint";
import type { CalendarFeedPayload, CalendarPayload } from "@/core/contracts/calendar";
import { useHomeDoor } from "../homeDoor";
import { Segmented } from "../library/ToolsSheet";
import { Toggle } from "../settings/ui";
import { HOME_KEY } from "./useHome";
import { mark } from "../perfMarks";
import type { UiStateBody } from "@/core/contracts/library";
import { tp, useLayout } from "../layout";
import { num } from "@/core/i18n";
import { ReadingRow } from "../ReadingRow";
import { DayTile } from "./DayTile";

/**
 * 🆕 **تقويمُ أعمالك شاشةً أصليّة** (D-1317، طلبُ أحمد: «حول التقويم لاصلية») — كانت بابَ ويبٍ يُفتح من عنوان
 * شريط الأسبوع في الرئيسيّة.
 *
 * 🔑 **الميزاتُ ميزاتُ الويب والمقاساتُ مقاساتُ التطبيق** (حكمُه ٢٢ سبتمبر): شبكةُ الشهر، ضغطةُ يومٍ فيه
 * شيءٌ تنزل إلى قائمته، قائمةُ الأيّام بملصقها واسمها، تقليبُ الأشهر بحدَّيه، وقاعدةُ البلس نفسُها (الشهرُ
 * الحاليُّ للجميع وما بعده باهتٌ تحت البوّابة). **والحسابُ كلُّه في الخادم** (`/api/v1/me/calendar`) من
 * `core/calendar.ts` التي تبني صفحةَ الويب — فلا يفترق يومٌ بين السطحين.
 * ⚠️ **والخانةُ خانةُ «أسبوعك» بحرفها** (D-1616: ملصقُ العمل · `+N` · المتوقَّعُ باهت): علامةٌ واحدةٌ
 * تعني الشيءَ نفسَه في الرئيسيّة وهنا (القاعدة ٣).
 * ⚠️ **والشهرُ السابقُ يبقى مرسوماً حتى يصل التالي** (`keepPreviousData`): تقليبٌ يمحو الشبكةَ ثمّ يرسمها
 * يُقرأ رمشة.
 */
/* 🆕 T727 — حشوةُ الصفحة ٣٦ على الآيباد (المرحلة الثالثة: الصفحاتُ الداخليّة)، والجوالُ ١٦ كما هو */
const PAGE_PAD = tp(16, 36);
const GAP = 4;

/** 🆕 T781 — مهلةُ إعادة الطلب حين يقول الخادمُ إنّ ما يقترب تأخّر: تكفي القراءةَ لتكمل خلف ردّه */
const LATE_RETRY_MS = 4000;
const LATE_RETRIES = 2;

export const calendarKey = (month: string | null) => ["me:calendar", month ?? "now"] as const;

export function CalendarScreen({ from }: { from: NativeRoot | "web" }) {
  const { t, tokens, locale, themeId } = useApp();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [month, setMonth] = useState<string | null>(null);
  const key = calendarKey(month);
  const qc = useQueryClient();
  const fetchMonth = useCallback(async (m: string | null) => (await api<CalendarPayload>(m ? `/api/v1/me/calendar?m=${m}` : "/api/v1/me/calendar")).data, []);
  const q = useQuery({
    queryKey: key,
    queryFn: () => fetchMonth(month),
    staleTime: 5 * 60_000,
    placeholderData: keepPreviousData,
  });
  const d = q.data ?? null;

  /* 🆕 T781 (أحمد بتسجيل: «اول ما ادخل ماتظهر افلام السنما و ذوقك») — الخادمُ البارد بعد رفعٍ فاته سقفُ قراءة ما يقترب فأرسل الشهرَ
     بلا اقتراحات وقال ذلك (`suggest_late`)، والقراءةُ تكمل عنده: يُعاد الطلبُ بعد ثوانٍ (٤ ثمّ ٨) لكلِّ شهر، فتظهر وحدَها بلا ضغط.
     مرّتان لا أكثر: خادمٌ ما زال متعثّراً لا يُطرق في حلقة. والعدُّ يُحسب حين يُطلق الطلبُ لا حين يُجدول: تغييرُ الشهر قبله لا يضيّعه */
  const lateTried = useRef(new Map<string, number>());
  const refetch = q.refetch;
  const shown = month ?? "now";
  useEffect(() => {
    const n = lateTried.current.get(shown) ?? 0;
    if (!d?.suggest_late || q.isPlaceholderData || q.isFetching || n >= LATE_RETRIES) return;
    const timer = setTimeout(() => {
      lateTried.current.set(shown, n + 1);
      void refetch();
    }, LATE_RETRY_MS * (n + 1));
    return () => clearTimeout(timer);
  }, [d, shown, q.isPlaceholderData, q.isFetching, refetch]);

  /* 🆕 T643 (أحمد ٢٩ نوفمبر: «فيها ثقل وقت الفتح و التنقل» — «ب») — **الأشهرُ الأخرى تُجلب في الخلفيّة بعد أوّل رسم**، واحداً بعد
     الآخر لا معاً، فالضغطُ على الشريط يجدها حاضرة. والشهرُ المرسومُ يُحفظ بمفتاحه الصريح أيضاً: ضغطُ اسمه في الشريط لا يطلبه ثانية.
     والتقويمُ في ملفّ الذاكرة (`cachePersist`) فيُفتح من آخر نسخةٍ ثمّ يتجدّد */
  /* مراجعةُ T643 — بعد جلبٍ من الشبكة وحدَه (لا من نسخة الملفّ: أشهرُها قد تكون قديمة)، والجاران فقط (السابقُ والتالي لما يُعرض)
     لا الأربعة: كلُّ طلبٍ تقويمٌ كامل. ويتوقّف إن أُغلقت الشاشة */
  const warmedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!d?.months?.length || q.isPlaceholderData || !q.isFetchedAfterMount || q.isFetching || warmedFor.current === d.month) return;
    warmedFor.current = d.month;
    /* 🆕 T781 (المراجعة) — جوابٌ تأخّرت اقتراحاتُه لا يُنسخ إلى مفتاح شهره الصريح: إعادةُ «now» تصلحه هو وحدَه فتبقى النسخةُ ناقصة */
    if (!d.suggest_late && !qc.getQueryData(calendarKey(d.month))) qc.setQueryData(calendarKey(d.month), d, { updatedAt: q.dataUpdatedAt });
    const rest = [d.prev, d.next].filter((m): m is string => !!m && !qc.getQueryData(calendarKey(m)));
    let gone = false;
    void (async () => {
      for (const m of rest) {
        if (gone) return;
        await qc.prefetchQuery({ queryKey: calendarKey(m), queryFn: () => fetchMonth(m), staleTime: 5 * 60_000 }).catch(() => undefined);
      }
    })();
    return () => {
      gone = true;
    };
  }, [d, q.isPlaceholderData, q.isFetchedAfterMount, q.isFetching, q.dataUpdatedAt, qc, fetchMonth]);

  /* 🆕 T643 («ج») — `calendar.open`: من تركيب الشاشة (أو ضغط شهرٍ في الشريط) إلى أوّل رسمٍ بمحتوى الشهر المطلوب. `cached` ١ = رُسم
     من الذاكرة (ملفُّ الجهاز أو جلبٌ مسبق)، و`src` open · month */
  const markFrom = useRef<{ t0: number; src: "open" | "month"; want: string | null } | null>({ t0: Date.now(), src: "open", want: null });
  useEffect(() => {
    const m = markFrom.current;
    if (!m || !d || q.isPlaceholderData || (m.want && d.month !== m.want)) return;
    markFrom.current = null;
    mark("calendar.open", Date.now() - m.t0, { src: m.src, cached: q.isFetching || q.dataUpdatedAt < m.t0 ? 1 : 0 });
  }, [d, q.isPlaceholderData, q.isFetching, q.dataUpdatedAt]);

  /* 🆕 T643 — **اليومُ المختار**: القائمةُ تحت الشبكة لا تظهر إلّا لليوم الذي ضغطتَه، وبمحتواه وحدَه (أحمد: «القائمة الطويله الي تحت
     ماتظهر فقط في حال اخترت اليوم»). ضغطُه ثانيةً يُغلقها، وتغييرُ الشهر يُفرغها */
  const [picked, setPicked] = useState<string | null>(null);
  /* 🆕 T643 — مفتاحا الاقتراح تحت الشبكة: يتبدّلان فوراً هنا، ثمّ يُحفظان (`ui_state.week`، الإعدادُ نفسُه في «أسبوعك») ويُعاد الجلب */
  const [prefsDraft, setPrefsDraft] = useState<{ cinema: boolean; taste: boolean } | null>(null);
  /* مراجعةُ T643 — الكتاباتُ متسلسلة: لمستان سريعتان كانتا قد تصلان بغير ترتيبهما فيحفظ الخادمُ الأقدم */
  const prefsChain = useRef<Promise<unknown>>(Promise.resolve());
  const shownPrefs = prefsDraft ?? d?.suggest_prefs ?? null;
  /* 🆕 T761 — **مفتاحُ التقويم** (أحمد ٥ ديسمبر: «١أ · ٢ب · ٣ب · ب»): ثلاثُ رقائق في سطرٍ بدل جملة «متى تنزل حلقاتُك…» — أعمالك ·
     سينما · لذوقك، كلٌّ بنقطة لونها. لمسةٌ تصفّي الشبكة (ما سواها يخفت ويرمدّ إطارُه)، ولمسةٌ ثانيةٌ تلغيها.
     الألوانُ هادئة (أحمد: «الألوان القويّة سيّئة»): إطارُ مكتبتك كهرمانيٌّ كما كان، وإطارُ الاقتراح رماديٌّ كما كان — اللونُ في النقاط
     ووسمِ الملصق ونقطةِ الرقاقة فقط. وفي النهاريّ أغمقُ قليلاً لتُقرأ على الأبيض. شريطُ الوسم داكنٌ في كلِّ ثيم فلونُه الفاتحُ ثابت */
  const [only, setOnly] = useState<"mine" | "cinema" | "taste" | null>(null);
  /* ثيمٌ فاتح ⇐ شريطُ حالةٍ داكن — المصدرُ نفسُه الذي يقرّر لونَ شريط الحالة */
  const day = statusBarStyleOf(themeId) === "dark";
  const CAT = { mine: tokens.accent2, cinema: day ? "#DB2777" : "#E879AA", taste: day ? "#0284C7" : "#60B4E6" };
  const STRIP = { cinema: "#E879AA", taste: "#60B4E6" };
  const catOf = (tag: "cinema" | "release" | "starts") => (tag === "cinema" ? ("cinema" as const) : ("taste" as const));
  const flipPref = (k: "cinema" | "taste") => {
    if (!shownPrefs) return;
    haptic.pick();
    const next = { ...shownPrefs, [k]: !shownPrefs[k] };
    setPrefsDraft(next);
    const done = () => {
      void qc.invalidateQueries({ queryKey: ["me:calendar"] });
      void qc.invalidateQueries({ queryKey: HOME_KEY });
    };
    prefsChain.current = prefsChain.current
      .then(() => write<{ ok: boolean }>("/api/v1/me/prefs/ui-state", { week: next } satisfies UiStateBody))
      .then(done)
      .catch(() => {
        setPrefsDraft(null);
        done();
        toast.current?.say(t.apiUpstream);
      });
  };
  const refresh = usePullRefresh([key], 0);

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

  const openTitle = useCallback(
    (kind: "tv" | "movie", id: number) => router.push({ pathname: "/title/[kind]/[id]", params: { kind, id: String(id), from } }),
    [router, from],
  );
  const openWeb = useCallback((path: string) => void shell.open(path, from === "web" ? undefined : { returnTo: from }), [from]);

  /*
   * 🆕 T621 (س٧٢ «أ») — **«أضف تقويمك إلى تقويم جهازك»**: اشتراكٌ برابطٍ خاصّ (`/api/v1/me/calendar/feed`) لا تصديرٌ لمرّة،
   * فما يُضاف إلى المكتبة يصل وحدَه. آيفون: `webcal://` يفتح «اشترك» في التقويم مباشرةً.
   * ⚠️ أندرويد: تقويمُ Google **لا يقبل الاشتراك من الجوّال أصلاً** (مساعدةُ Google: «من متصفّح حاسوب»؛ مراجعةُ أندرويد) — فلا نخرج
   * إلى صفحةٍ لا تشترك. ورقةٌ فيها الرابطُ (`LinkCard`: نسخٌ ومشاركة)، و«افتح في تطبيق تقويم» لما يقبل `webcal` (ICSx⁵ · Outlook)،
   * وخطوةُ الحاسوب مكتوبة. والآيفونُ إن رُفض عنده المخطّطُ يجد الورقةَ نفسَها.
   * «أعد تعيين الرابط» يبدّل الرمزَ فيموت القديمُ في كلِّ تقويمٍ اشترك به؛ وخطؤه يُقال داخل ورقته (الورقةُ نافذةٌ فوق الشاشة).
   */
  const toast = useRef<ToastHostRef>(null);
  const sheetToast = useRef<ToastHostRef>(null);
  const [feedBusy, setFeedBusy] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [feed, setFeed] = useState<CalendarFeedPayload | null>(null);
  const getFeed = async (rotate: boolean) => (await api<CalendarFeedPayload>("/api/v1/me/calendar/feed", rotate ? { method: "POST", body: { rotate: true } } : undefined)).data;
  const subscribe = async () => {
    if (feedBusy) return;
    haptic.pick();
    setFeedBusy(true);
    let f: CalendarFeedPayload;
    try {
      f = await getFeed(false);
    } catch {
      toast.current?.say(t.apiUpstream);
      setFeedBusy(false);
      return;
    }
    setFeedBusy(false);
    if (Platform.OS === "ios") {
      try {
        await Linking.openURL(f.webcal);
        return;
      } catch {
        /* المخطّطُ مرفوض ⇐ الورقةُ نفسُها بالرابط */
      }
    }
    setFeed(f);
  };
  const openInApp = async () => {
    if (!feed) return;
    haptic.pick();
    try {
      await Linking.openURL(feed.webcal);
    } catch {
      sheetToast.current?.say(t.calFeedNoApp, undefined, 5000, "info");
    }
  };
  const reset = async () => {
    if (feedBusy) return;
    haptic.pick();
    setFeedBusy(true);
    try {
      await getFeed(true);
      setResetOpen(false);
      toast.current?.say(t.calFeedResetDone, undefined, 5000, "success");
    } catch {
      sheetToast.current?.say(t.apiUpstream);
    } finally {
      setFeedBusy(false);
    }
  };

  const go = (m: string | null) => {
    if (!m) return;
    haptic.pick();
    if (m !== d?.month) markFrom.current = { t0: Date.now(), src: "month", want: m };
    setPicked(null);
    setMonth(m);
  };

  /* 🆕 T642 («أ») — **السحبُ على الشبكة يقلّب الشهر**: سحبٌ أفقيٌّ واضح (٦٠ فأكثر، وأفقيٌّ أكثرَ منه عموديّاً) — والتمريرُ العموديُّ
     للصفحة لا يُمسّ (لا يُطلب الإمساكُ إلّا لحركةٍ أفقيّة). في العربيّة السحبُ نحو اليمين يأتي بالتالي (الصفحاتُ تتقدّم يساراً) */
  const nav = useRef({ prev: null as string | null, next: null as string | null, rtl: true });
  nav.current = { prev: d?.prev ?? null, next: d?.next ?? null, rtl: locale !== "en" };
  const swipe = useRef(
    (() => {
      const end = (g: { dx: number; dy: number }) => {
        if (Math.abs(g.dx) < 60 || Math.abs(g.dx) < Math.abs(g.dy) * 1.5) return;
        const n = nav.current;
        const forward = n.rtl ? g.dx > 0 : g.dx < 0;
        const to = forward ? n.next : n.prev;
        if (to) {
          haptic.pick();
          markFrom.current = { t0: Date.now(), src: "month", want: to };
          setPicked(null);
          setMonth(to);
        }
      };
      return PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 14 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
        onPanResponderRelease: (_, g) => end(g),
        /* التمريرُ الأصليُّ قد ينتزع اللمسةَ قبل الإفلات (أندرويد بعد انحرافٍ عموديٍّ صغير، وآيفون عند بدء التمرير) — يُحكم بها أيضاً */
        onPanResponderTerminate: (_, g) => end(g),
      });
    })(),
  ).current;

  const scroller = useRef<ScrollViewInstance>(null);

  const { tablet, tier } = useLayout();
  /* ↪️ T752 (الصورةُ المعتمدة v2-calendar عموديّاً) — العمودُ الجانبيُّ أفقياً وحده: عموديّاً الشبكةُ بعرض الصفحة وتحتها اليومُ المختار، ثمّ
     مفتاحا الاقتراح وبطاقةُ تقويم الجهاز جنباً إلى جنب — كان العمودُ في العموديّ يضيّق الخانات (٤٤ في الميني ٧٤٤) */
  const sideW = tier === "tabletLandscape" ? Math.round(Math.min(380, Math.max(300, width * 0.3))) : 0;
  const portraitTab = tablet && !sideW;
  /* 🆕 T776 — ملصقُ شريط اليوم: نحو خُمسَي العرض (يظهر الثالثُ طرفاً فيُعرف أنّ الشريطَ يُسحب)، وفي عمود الآيباد نصفُه */
  const tileW = sideW ? Math.round(sideW * 0.44) : Math.min(tp(168, 200), Math.round((width - PAGE_PAD) * 0.4));
  const SIDE_GAP = 24;
  const cellW = Math.floor((width - PAGE_PAD * 2 - (sideW ? sideW + SIDE_GAP : 0) - GAP * 6) / 7);
  /* D-1616 — ملصقُ الخانة: عرضُها بلا حشوتها، ونسبةُ ٢:٣ كملصقات «أسبوعك» */
  /* D-1623 — الحاشيةُ ٤+٤ والإطارُ ١+١: البوستر كان يتجاوز إطارَ الخانة بنقطةٍ من كلِّ جانب */
  const posterW = cellW - 10;
  const posterH = Math.round(posterW * 1.5);
  const arrow = (m: string | null, glyph: string, label: string) =>
    m ? (
      <Pressable onPress={() => go(m)} accessibilityRole="button" accessibilityLabel={label} hitSlop={6} style={({ pressed }) => ({ width: 36, height: 40, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.6 : 1 })}>
        <Text size={20} muted style={{ lineHeight: 22 }}>{glyph}</Text>
      </Pressable>
    ) : (
      <View style={{ width: 36, height: 40 }} />
    );

  /* 🆕 T623 (أحمد «أ») — ما يقترب في أيّامه كـ«أسبوعك». 🆕 T639 — من تقويم لوبز في كلِّ يومٍ بلا شيءٍ من مكتبتك، والشهرُ السابقُ معه */
  const sugByDay = new Map<string, NonNullable<CalendarPayload["suggest"]>>();
  for (const x of d?.suggest ?? []) sugByDay.set(x.date, [...(sugByDay.get(x.date) ?? []), x]);
  /* وسمُ الاقتراح: كلمةُ الخادم القصيرة («سينما» · «لذوقك»)، وخادمٌ أقدم ⇐ وسمُ «أسبوعك» */
  const tagOf = (tag: "cinema" | "release" | "starts") => d?.words?.tag[tag] ?? t.weekSuggestTag[tag];
  const pickedGroup = picked ? d?.groups.find((g) => g.date === picked) : undefined;
  const pickedSug = picked ? (sugByDay.get(picked) ?? []) : [];
  const monthHasAny = !!d && (d.groups.length > 0 || sugByDay.size > 0);

  /* 🆕 T730 (التقويم على الآيباد — التصميمُ المعتمد) — **الشبكةُ وبجانبها لوحةٌ**: شبكةُ الشهر في جهة البداية بعرضٍ يُحسب لها وحدَها،
     وما كان تحتها (قائمةُ اليوم المختار · ما يقترحه لوبز · «أضف تقويمك إلى جهازك») عمودٌ في جهة النهاية (٣٠٠–٣٨٠) — فلا يُدفع تحت
     شبكةٍ تملأ الشاشة. والجوالُ كما كان: الشبكةُ ثمّ ما تحتها */
  /* المفتاحُ بكلمات الخادم (وسمُ الملصق نفسُه) — خادمٌ أقدمُ بلا `words` أو اقتراحاتٌ مطفأةٌ كلُّها ⇐ لا مفتاح (رقاقةٌ وحيدةٌ لا تصفّي شيئاً) */
  const legend0 = d?.words
    ? (["mine", "cinema", "taste"] as const).filter((k) => k === "mine" || (k === "cinema" ? shownPrefs?.cinema !== false : shownPrefs?.taste !== false))
    : [];
  const legend = legend0.length > 1 ? legend0 : [];
  /* تصفيةٌ على رقاقةٍ اختفت (أُطفئ نوعُها من الإعداد) تسقط وحدها — وإلّا بقيت الشبكةُ باهتةً بلا رقاقةٍ تُلغيها */
  const onlyOn = only && (legend as readonly string[]).includes(only) ? only : null;
  const grid = d ? (
    <>
      {legend.length ? (
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
        {legend.map((k) => {
          const label = k === "mine" ? t.calLegendMine : tagOf(k === "cinema" ? "cinema" : "release");
          return (
            /* تتمدّد بالتساوي على الجوال، وتلتفّ سطراً ثانياً في الشاشة الضيّقة والخطِّ المكبَّر بدل قصِّ الكلمة */
            <View key={k} style={{ flexGrow: 1 }}>
              <Chip
                size="md"
                block
                label={label}
                active={onlyOn === k}
                a11yLabel={t.calLegendFilter(label)}
                leading={<View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: CAT[k] }} />}
                hitSlop={{ top: 6, bottom: 6 }}
                onPress={() => {
                  haptic.pick();
                  setOnly(only === k ? null : k);
                }}
              />
            </View>
          );
        })}
      </View>
      ) : null}
      <View style={{ flexDirection: "row", gap: GAP, marginBottom: 4 }}>
        {d.weekdays.map((h, i) => (
          <Text key={i} size={10} muted style={{ width: cellW, textAlign: "center", lineHeight: 14 }} numberOfLines={1}>{h}</Text>
        ))}
      </View>
      {/* 🆕 D-1616 — **الخانةُ ملصقُ عملها كـ«أسبوعك»** (أحمد ١ نوفمبر: «التقويم عدله مثل أسبوعك» — «١أ»).
         ⚠️ **الصفوفُ سبعاً سبعاً** (لا لفٌّ واحد): أسبوعٌ بلا عملٍ يبقى قصيراً، وأسبوعٌ فيه عملٌ تأخذ كلُّ خاناته طولَ الملصق.
         🆕 T643 (أحمد ٢٩ نوفمبر: «فيها أشياء ماهي واضحه مثل الأرقام و الشفافية» — «ج» و«أ»):
         - **نقطةٌ لكلِّ عمل** تحت الملصق، حتى ثلاث، بدل «+N» فوقه: صفراءُ لما في مكتبتك ورماديّةٌ لما يقترحه لوبز.
         - **لا خفوت**: ملصقُ الاقتراح كاملُ اللون بإطارٍ رماديّ ووسمٍ صغيرٍ أسفله («لذوقك» · «سينما»)؛ إطارُ مكتبتك أصفر، والمتوقَّعُ
           من مكتبتك أصفرُ متقطّع. الخفوتُ كان يُقرأ «معطّلاً».
         - **اليومُ المختار** بإطارٍ أعرض بلون التمييز، وقائمتُه وحدَها تحت الشبكة. */}
      <View style={{ gap: GAP }} {...swipe.panHandlers}>
        {Array.from({ length: Math.ceil(d.cells.length / 7) }, (_, r) => d.cells.slice(r * 7, r * 7 + 7)).map((row) => {
          const tall = row.some((c) => c.count > 0 || (c.in_month && sugByDay.has(c.date)));
          return (
            <View key={row[0]?.date} style={{ flexDirection: "row", gap: GAP }}>
              {row.map((c) => {
                const sug0 = c.in_month && c.count === 0 ? sugByDay.get(c.date) : undefined;
                /* تحت التصفية يتقدّم ما يطابقها: الملصقُ والوسمُ من النوع المختار لا من غيره */
                const sug = sug0 && onlyOn && onlyOn !== "mine" ? [...sug0].sort((a, b) => Number(catOf(b.tag) === onlyOn) - Number(catOf(a.tag) === onlyOn)) : sug0;
                const has = c.count > 0 || !!sug;
                const first = c.count > 0 ? d.groups.find((g) => g.date === c.date)?.items[0] : sug ? { title: sug[0].title, poster_path: sug[0].poster_path, media: sug[0].kind } : undefined;
                const total = c.count + (sug?.length ?? 0);
                const libDots = Math.min(c.count, 3);
                const sugDots = Math.min(sug?.length ?? 0, 3 - libDots);
                const url = first ? posterFor(first.poster_path, posterW) : null;
                const on = picked === c.date;
                const face = (
                  <>
                    <Text size={14} weight="700" color={c.is_today ? tokens.accent : c.in_month ? tokens.fg : tokens.muted} style={{ lineHeight: 16, opacity: c.in_month ? 1 : 0.5 }}>{c.day}</Text>
                    {tall ? (
                      <>
                        {has ? (
                          <View style={{ marginTop: 6, width: posterW, height: posterH, borderRadius: 6, overflow: "hidden", backgroundColor: tokens.surface2, alignItems: "center", justifyContent: "center" }}>
                            {url ? <Image source={{ uri: url }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" /> : <Icon name={first?.media === "movie" ? "film" : "tv"} size={16} color={tokens.muted} />}
                            {sug ? (
                              <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, paddingVertical: 2, backgroundColor: "rgba(0,0,0,0.72)", alignItems: "center" }}>
                                {/* الشريطُ داكنٌ في كلِّ ثيم، فالوسمُ أصفرُ فاتحٌ ثابت (أصفرُ النهار الداكن يضعف عليه) */}
                                <Text size={10} weight="700" color={STRIP[catOf(sug[0].tag)]} numberOfLines={1} adjustsFontSizeToFit style={{ lineHeight: 12 }}>{tagOf(sug[0].tag)}</Text>
                              </View>
                            ) : null}
                          </View>
                        ) : (
                          <View style={{ marginTop: 6, width: posterW, height: posterH }} />
                        )}
                        <View style={{ flexDirection: "row", gap: 3, height: 5, marginTop: 5 }}>
                          {Array.from({ length: libDots }, (_, i) => <View key={`l${i}`} style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: tokens.accent2 }} />)}
                          {Array.from({ length: sugDots }, (_, i) => <View key={`s${i}`} style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: sug?.[i] ? CAT[catOf(sug[i].tag)] : tokens.muted }} />)}
                        </View>
                      </>
                    ) : (
                      <View style={{ marginTop: 6, height: 4, borderRadius: 2, alignSelf: "stretch", backgroundColor: c.in_month ? tokens.border : "transparent" }} />
                    )}
                  </>
                );
                /* الإطارُ الأعرضُ للمختار يأكل من الحشوة لا من الملصق (D-1623) — فلا تقفز الشبكةُ عند الضغط */
                const base = { width: cellW, borderRadius: 10, paddingHorizontal: on ? 3 : 4, paddingVertical: on ? 7 : 8, alignItems: "center" as const, borderWidth: on ? 2 : 1 };
                /* T761 — خارجَ التصفية: يخفت (٠٫٣) وإطارُه رماديّ — غيرُ «الباهت» المتقطّع الذي يعني موعداً متوقَّعاً */
                const match = !onlyOn || (onlyOn === "mine" ? c.count > 0 : !!sug?.some((x) => catOf(x.tag) === onlyOn));
                const tone = !match
                  ? { borderColor: on ? tokens.accent : tokens.border, backgroundColor: tokens.surface }
                  : sug
                  ? { borderColor: on ? tokens.accent : tokens.border, backgroundColor: tokens.surface }
                  : c.expected
                    ? { borderColor: on ? tokens.accent : tokens.accent2 + "8C", borderStyle: "dashed" as const }
                    : { borderColor: on ? tokens.accent : tokens.accent2 + "8C", backgroundColor: tokens.accent2 + "0F" };
                return has ? (
                  <Pressable
                    key={c.date}
                    onPress={() => {
                      haptic.pick();
                      setPicked(on ? null : c.date);
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={`${c.day} · ${first?.title ?? ""}${sug ? ` · ${tagOf(sug[0].tag)}` : ""}${total > 1 ? ` · ${total}` : ""}`}
                    style={({ pressed }) => [base, tone, { opacity: (match || on ? 1 : 0.3) * (pressed ? 0.7 : 1) }]}
                  >
                    {face}
                  </Pressable>
                ) : (
                  <View key={c.date} style={[base, c.in_month ? { borderColor: tokens.border, backgroundColor: tokens.surface, opacity: onlyOn ? 0.3 : 0.6 } : { borderColor: "transparent" }]}>{face}</View>
                );
              })}
            </View>
          );
        })}
      </View>

    </>
  ) : null;
  const dayList = d ? (
    <>
      {/* 🆕 T643 — **قائمةُ اليوم المختار وحدَه** تحت الشبكة (كانت قائمةَ الشهر كلِّه)، وبلا اختيارٍ سطرٌ يدلّ على الضغط */}
      <View style={{ marginTop: 16 }}>
        {!monthHasAny ? (
          <Text size={14} muted style={{ textAlign: "center", paddingVertical: 16 }}>{t.calEmpty}</Text>
        ) : picked && (pickedGroup || pickedSug.length) ? (
          /* 🆕 T776 (أحمد ٥ ديسمبر «ج · بوسترات كبيرة» و«أ»: مع المنصّة) — **اليومُ شريطُ ملصقاتٍ كبيرة** يُسحب جانباً، لأعمال مكتبتك
             وما يقترحه لوبز معاً: على الملصق أين يُعرض («صالات السينما» · «على Netflix»)، وتحته الاسمُ ونوعُه أو حلقتُه. كان صفوفاً
             صغيرةً بكلمةٍ صفراءَ واحدة وفراغٍ أكثرَ من المحتوى */
          <View>
            <Text size={13} weight="700" muted style={{ marginBottom: 10 }}>
              {(pickedGroup?.is_today ?? d.cells.find((c) => c.date === picked)?.is_today) ? `${locale === "en" ? "Today" : "اليوم"} · ` : ""}
              {pickedGroup?.label ?? pickedSug[0]?.label}
              {`  ·  ${num((pickedGroup?.items.length ?? 0) + pickedSug.length, locale)}`}
            </Text>
            {/* الجوالُ: الشريطُ بعرض الشاشة (حاشيتُه داخله)؛ والآيبادُ بالعرض: بعرض عموده */}
            {/* لكلِّ يومٍ صفُّه (`key`): يبدأ من جهة القراءة، لا من حيث تُرك صفُّ اليوم السابق (مراجعةُ الوكيل) */}
            <ReadingRow
              key={picked}
              style={sideW ? undefined : { marginHorizontal: -PAGE_PAD }}
              contentContainerStyle={{ gap: 12, paddingHorizontal: sideW ? 0 : PAGE_PAD }}
            >
              {(pickedGroup?.items ?? []).map((e) => (
                /* 🆕 T641 — ما نزل في يومٍ مضى يحمل رقمَ حلقته («S2 E6») مكانَ «حلقة جديدة»، و✓ بلون النجاح إن شاهدتَها */
                <DayTile
                  key={e.key}
                  w={tileW}
                  media={e.media}
                  title={e.title}
                  poster={e.poster_path}
                  dashed={!!e.expected}
                  meta={e.ep ?? (e.expected ? (d.expected_label ?? t.calEpisode) : e.media === "tv" ? (d.words?.newEp ?? t.calEpisode) : t.calRelease)}
                  metaLatin={!!e.ep}
                  watched={!!e.watched}
                  on={e.where ? { text: `${d.words?.on ?? (locale === "en" ? "On" : "على")} ${e.where}`, color: "#FFFFFF" } : null}
                  onPress={() => openTitle(e.media, e.tmdb_id)}
                />
              ))}
              {pickedSug.map((e) => {
                const cinema = e.tag === "cinema";
                const kindWord = e.kind === "tv" ? (d.words?.tv ?? "") : (d.words?.movie ?? "");
                const second = e.tag === "starts" ? d.words?.premiere : e.genre;
                return (
                  <DayTile
                    key={`${e.kind}-${e.id}`}
                    w={tileW}
                    media={e.kind}
                    title={e.title}
                    poster={e.poster_path}
                    meta={[kindWord, second].filter(Boolean).join(" · ") || tagOf(e.tag)}
                    on={{ icon: cinema ? "film" : "sparkle-star", text: cinema ? (d.words?.cinemaWhere ?? tagOf(e.tag)) : tagOf(e.tag), color: STRIP[catOf(e.tag)] }}
                    on2={!cinema && e.where ? `${d.words?.on ?? (locale === "en" ? "On" : "على")} ${e.where}` : null}
                    onPress={() => openTitle(e.kind, e.id)}
                  />
                );
              })}
            </ReadingRow>
            {pickedSug.some((x) => x.tag !== "cinema") && d.words?.tasteNote ? (
              <Text size={12} muted style={{ textAlign: "center", marginTop: 12 }}>{d.words.tasteNote}</Text>
            ) : null}
          </View>
        ) : d.words ? (
          <Text size={13} muted style={{ textAlign: "center", paddingVertical: 8 }}>{d.words.pick}</Text>
        ) : null}
      </View>
    </>
  ) : null;
  const prefsBlock = d ? (
    <>
      {/* 🆕 T643 (أحمد: «ضيف خيار تحت الجدول إلغاء أعمال السينما و خيار إلغاء القادم على ذوقك») — مفتاحا ما يقترحه لوبز، الإعدادُ نفسُه في
          «أسبوعك» (`ui_state.week`): يُطفأ هنا فيُطفأ هناك. خادمٌ أقدمُ بلا `suggest_prefs` لا تُرسم */}
      {shownPrefs && d.words ? (
        /* 🆕 T775 (أحمد ٥ ديسمبر: «الكلام ذا احذفه») — بلا عنوانٍ ولا شرحٍ فوق المفتاحين: اسمُ كلِّ مفتاحٍ وسطرُه يكفيان */
        <View style={{ marginTop: 20 }}>
          <View style={{ borderRadius: radius.card, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface, overflow: "hidden" }}>
            <Toggle icon="film" label={d.words.cinema} hint={d.words.cinemaHint} checked={shownPrefs.cinema} onChange={() => flipPref("cinema")} />
            <Toggle icon="sparkle-star" label={d.words.taste} hint={d.words.tasteHint} checked={shownPrefs.taste} onChange={() => flipPref("taste")} />
          </View>
        </View>
      ) : null}
    </>
  ) : null;
  const feedBlock = d ? (
    <>
      {/* 🆕 T621 (س٧٢ «أ») — البطاقةُ تحت الشبكة كما في اللوحة المعتمدة: الكلامُ في البداية والرمزُ في الطرف */}
      {d.feed ? (<>
      <Pressable
        onPress={() => void subscribe()}
        disabled={feedBusy}
        accessibilityRole="button"
        accessibilityLabel={t.calFeedTitle}
        style={({ pressed }) => ({ marginTop: 16, flexDirection: "row", alignItems: "center", gap: 12, borderRadius: radius.card, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface, paddingHorizontal: 14, paddingVertical: 12, opacity: pressed || feedBusy ? 0.6 : 1 })}
      >
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text size={14} weight="700" numberOfLines={1}>{t.calFeedTitle}</Text>
          <Text size={12} muted numberOfLines={2}>{t.calFeedSub}</Text>
        </View>
        <Icon name="calendar" size={22} color={tokens.accent} />
      </Pressable>
      <Pressable onPress={() => setResetOpen(true)} accessibilityRole="button" hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }} style={{ alignSelf: "flex-end", marginTop: 4, paddingVertical: 4 }}>
        <Text size={12} muted style={{ textDecorationLine: "underline" }}>{t.calFeedReset}</Text>
      </Pressable>
      </>) : null}
    </>
  ) : null;
  const below = (
    <>
      {dayList}
      {prefsBlock}
      {feedBlock}
    </>
  );
  const body = d ? (
    sideW ? (
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: SIDE_GAP }}>
        <View style={{ width: width - PAGE_PAD * 2 - sideW - SIDE_GAP }}>{grid}</View>
        <View style={{ width: sideW, marginTop: -16 }}>{below}</View>
      </View>
    ) : portraitTab && shownPrefs && d.words && d.feed ? (
      <>
        {grid}
        {dayList}
        {/* عموديّاً: مفتاحا الاقتراح في البداية وبطاقةُ تقويم الجهاز في الطرف (المرسوم) — وحين يغيب أحدُهما (خادمٌ أقدم) يبقيان مكدّسَين بعرضهما.
            الحاشيةُ العليا للصفّ، فيبدآن من خطٍّ واحد */}
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: SIDE_GAP, marginTop: 20 }}>
          <View style={{ flex: 1, minWidth: 0, marginTop: -20 }}>{prefsBlock}</View>
          <View style={{ flex: 1, minWidth: 0, marginTop: -16 }}>{feedBlock}</View>
        </View>
      </>
    ) : (
      <>
        {grid}
        {below}
      </>
    )
  ) : null;

  return (
    <View style={{ flex: 1, backgroundColor: tokens.bg }}>
      {/* D-1624 — الشريطُ الواحد؛ **الشهرُ وسهماه في طرفه** كما في الويب — والسهمُ يغيب عند حدِّ المدى ويبقى مكانُه فلا يقفز الاسم */}
      <View style={{ paddingTop: insets.top }}>
        <TopBar
          title={t.calTitle}
          onBack={back}
          onBackLong={home}
          backLabel={t.closeLabel}
          end={
            /* 🆕 T642 («أ») — مع شريط الأشهر يبقى في الطرف اسمُ الشهر بسنته وحدَه؛ خادمٌ أقدمُ بلا `months` ⇐ السهمان كما كانا */
            d?.months?.length ? (
              <Text size={13} weight="600" muted numberOfLines={1}>{d.label}</Text>
            ) : d ? (
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                {arrow(d.prev, "‹", locale === "en" ? "Previous month" : "الشهر السابق")}
                <Text size={13} weight="600" numberOfLines={1} style={{ minWidth: 92, textAlign: "center" }}>{d.label}</Text>
                {arrow(d.next, "›", locale === "en" ? "Next month" : "الشهر التالي")}
              </View>
            ) : undefined
          }
        />
      </View>

      {/* 🆕 T642 (أحمد ٢٩ نوفمبر: «تغيير الشهر ماهو واضح» — «أ») — **شريطُ الأشهر بدل السهمين الصغيرين**: المدى خمسةُ أشهرٍ فقط
          (السابقُ إلى آخر المدى)، فتُعرض كلُّها خاناتٍ من العائلة المقسّمة الواحدة (`Segmented`) — ضغطةٌ لأيّها */}
      {d?.months?.length ? (
        <View style={{ paddingHorizontal: PAGE_PAD, marginBottom: 12 }}>
          <Segmented items={d.months.map((m) => ({ id: m.month, label: m.label }))} value={d.month} onChange={(m) => go(m)} />
        </View>
      ) : null}
      {!d ? (
        q.isError ? (
          <View style={{ alignItems: "center", gap: 12, paddingTop: 48, paddingHorizontal: PAGE_PAD }}>
            <Text muted style={{ textAlign: "center" }}>{t.apiInternal}</Text>
            <Button label={t.errorRetry} variant="ghost" onPress={() => void q.refetch()} />
          </View>
        ) : (
          <View style={{ paddingHorizontal: PAGE_PAD, gap: 16 }}>
            <View style={{ height: 300, borderRadius: radius.card, backgroundColor: tokens.surface2 }} />
            <View style={{ height: 70, borderRadius: 12, backgroundColor: tokens.surface2 }} />
            <View style={{ height: 70, borderRadius: 12, backgroundColor: tokens.surface2 }} />
          </View>
        )
      ) : (
        <ScrollView ref={scroller} refreshControl={refresh} contentContainerStyle={{ paddingHorizontal: PAGE_PAD, paddingBottom: insets.bottom + 40 }}>
          {d.intro_hint ? (
            <View style={{ marginBottom: 12 }}>
              <OneTimeHint id="calendar-intro" text={t.hintCalendar} />
            </View>
          ) : null}
          {/* 🗑️ T761 — جملةُ «متى تنزل حلقاتُك… والباهتُ متوقَّع» حُذفت (أحمد ٥ ديسمبر «٢ب»): مكانها مفتاحُ التقويم أعلى الشبكة */}
          {d.locked ? (
            /* 🔒 بوّابةُ البلس بوصفة `StatsScreen`: المحتوى باهتٌ تحتها — لا ضبابَ في التطبيق فالخفوتُ يقوم مقامه */
            <View>
              <View pointerEvents="none" style={{ opacity: 0.18, maxHeight: 360, overflow: "hidden" }}>{body}</View>
              <View style={{ alignItems: "center", gap: 8, marginTop: 16 }}>
                <Icon name="star" size={24} color={tokens.accent} />
                <Text size={15} weight="700" style={{ textAlign: "center" }}>{t.plusGateTitle}</Text>
                <Button size="sm" label={t.plusLearnMore} onPress={() => openWeb("/plus")} />
              </View>
            </View>
          ) : (
            body
          )}
        </ScrollView>
      )}
      {feed ? (
        <Sheet title={t.calFeedTitle} onClose={() => setFeed(null)} toast={sheetToast}>
          <View style={{ gap: 14 }}>
            <Text size={14} muted style={{ lineHeight: 21 }}>{t.calFeedPhoneLead}</Text>
            <LinkCard url={feed.url} toast={sheetToast} />
            <Button variant="ghost" label={t.calFeedOpenApp} onPress={() => void openInApp()} />
          </View>
        </Sheet>
      ) : null}
      {resetOpen ? (
        <Sheet title={t.calFeedReset} onClose={() => setResetOpen(false)} toast={sheetToast}>
          <View style={{ gap: 16 }}>
            <Text size={14} muted style={{ lineHeight: 20 }}>{t.calFeedResetSub}</Text>
            <Button variant="danger" label={t.calFeedReset} onPress={() => void reset()} busy={feedBusy} disabled={feedBusy} />
          </View>
        </Sheet>
      ) : null}
      <ToastHost hostRef={toast} bottom={insets.bottom} />
    </View>
  );
}
