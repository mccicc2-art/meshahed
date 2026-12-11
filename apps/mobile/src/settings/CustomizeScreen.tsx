import React, { useEffect, useMemo, useRef, useState } from "react";
import { I18nManager, Pressable, View, useWindowDimensions } from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { scheduleOnRN } from "react-native-worklets";
import { useApp } from "../state";
import { Button, Text } from "../ui";
import { Icon, iconOr, type IconName } from "../icons";
import { haptic } from "../haptics";
import { api, qk, queryClient, write } from "../api";
import { Sheet } from "../library/Sheet";
import { Segmented } from "../library/ToolsSheet";
import { ArrangeList } from "../home/SectionOrderSheet";
import type { ToastHostRef } from "../HoldHost";
import type { CustomizePayload, CustomizeSaveBody, CustomizeSaveResult, HomePayload, PagesPrefs, SettingsPayload } from "../contracts";
import type { ProfilePayload } from "@/core/contracts/profile";
import { HOME_KEY } from "../home/useHome";
import { profileKey } from "../member/profileData";
import { radius } from "../theme";
import { CustomizePreview, PagePreview, previewBoxH, type PreviewArt, type PreviewWho } from "./CustomizePreview";
import { posterFor } from "../poster";
import { backdropUrl } from "@/core/media";
import { SettingsScreen, Group, Row, Toggle, RowsSkeleton, StatusPill, SplitCols, useSplitCols } from "./ui";
import { SETTINGS_KEY, messageOf, useOpenWeb } from "./api";
import {
  defaultHomePrefs,
  HEADER_STATS,
  HOME_SECTIONS,
  STATS_PICK_MAX,
  headerStatMeta,
  homeSectionMeta,
  touchesPaidHomePrefs,
  type HeaderStatKey,
  type HomePrefs,
} from "@/core/homePrefs";
import {
  defaultProfilePrefs,
  HIDEABLE_PROFILE_TABS,
  KIND_SECTIONS,
  PROFILE_SECTIONS,
  PROFILE_STATS,
  PROFILE_TABS_MAX,
  PROFILE_TABS_MIN,
  kindSectionMeta,
  kindSectionsOf,
  orderedProfileTabs,
  profileSectionMeta,
  profileTabMeta,
  touchesPaidProfilePrefs,
  type HideableProfileTab,
  type ProfilePrefs,
  type ProfileStatKey,
} from "@/core/profilePrefs";
import { DENSITIES, type Density } from "@/core/density";
import { parseTabPrefs, type TabPref } from "@/core/tabPrefs";
import { railsOf, railToken, type RailTab } from "@/core/railPrefs";
import type { Dict } from "@/core/i18n";
import { COMMUNITY_KEY } from "../community/CommunityScreen";

/**
 * 🆕 D-1630 — **«التخصيص»: كلُّ خيارٍ صورةٌ تُرى** (أحمد ٦ نوفمبر، «ب»): شبكةُ الأرقام بترتيب اللمس (لا شيء = البطاقةُ مخفيّة)،
 * الأقسامُ والتبويباتُ قوائمُ في الصفحة نفسِها (`ArrangeList`)، أحجامُ الملصق صورٌ، والاستعادةُ تسأل أوّلاً.
 * «تنسيقاتي» و«طريقة العرض» و«عدد البطاقات» حُذفت — العرضُ زرُّه في رأس الرئيسيّة، والعددُ «الكلّ» للجميع.
 *
 * 🆕 D-1640 — **ثلاثةُ تعديلاتٍ بطلب أحمد (٩ نوفمبر، بعد تجربة «المعمل»)**:
 * ١) **المعاينةُ عادت مثبّتةً وتطوى («١ب»)** — `CustomizePreview` فوق الخيارات: الصفحةُ كاملةً في صندوقٍ يتمرّر، تتبدّل مع الإصبع.
 *    بلاغُه: «مافيه محاكي يظهر كيف صار للشخص قبل يسوي حفظ».
 * ٢) **«حفظ» عاد زرّاً** («الحفظ خله يضغط زر حفظ») — نقضٌ صريحٌ للحفظ التلقائيّ في D-1630. مسودّتان (لكلِّ تبويبٍ مسودّتُه)
 *    و«حفظ» يرسل ما تغيّر منهما في نداءٍ واحد، والرجوعُ بتعديلٍ لم يُحفظ يسأل (`setUnsaved*` — نمطُ «تعديل الملفّ»).
 *    **غيرُ المشترك يجرّب كلَّ شيءٍ ويراه في المعاينة**، و«حفظ» يفتح صفحةَ بلس («اذا ضغط حفظ للغير مشترك يجيه اشترك بلس»)
 *    — حين يمسّ حقلاً مدفوعاً، والخادمُ يحكم بالقاعدة نفسِها (`touchesPaid*` · `needsPlus`).
 * ٣) **التنقّلُ بين «الرئيسيّة» و«الملفّ» بالإيماء** — سحبٌ أفقيٌّ على الخيارات (`activeOffsetX` · `failOffsetY`: العموديُّ
 *    للتمرير، والمقبضُ ≡ يمسك قبله). الاتّجاهُ اتّجاهُ القراءة: في العربيّة «الملفّ» يسار «الرئيسيّة»، فالسحبُ يميناً يأتي به.
 *
 * 🆕 T724 — **ثلاثةُ تبويباتٍ جديدة: «مكتبتي» و«اكتشف» و«المجتمع»** (أحمد ٣ ديسمبر: «احذف عرض من مكتبتي واكتشف والمجتمع» ثمّ
 * «١أ»): لوحُ «عرض» خرج من أوراق الأدوات الثلاث، وما كان فيه جاء هنا — ترتيبُ تبويبات الصفحة وإخفاؤها (`ArrangeList` كتبويبات
 * الملفّ: عائلةٌ واحدة) وصفوفُها مفاتيحَ. تُكتب بالمسارين اللذين كانت الأوراقُ تكتب بهما (`me/prefs/tabs` · `hidden-rails`)
 * عند «حفظ» مع الباقي، فالشاشةُ بقاعدةٍ واحدة. التبويباتُ مجّانيّة (T540)، والصفوفُ لبلس (حارسُ الخادم `needsPlus`).
 */
const KEY = ["me:customize"] as const;
/** 🆕 T-EDIT — خيارُ الاستعلام الواحد، يشاركه تسخينُ «تعديل الملف»؛ ونصفُ دقيقةٍ كأخيه (`profileEditQuery`) */
export const customizeQuery = {
  queryKey: KEY,
  queryFn: async () => (await api<CustomizePayload>("/api/v1/me/customize")).data,
  staleTime: 30_000,
};
type Tab = "home" | "profile" | PageTab;
type PageTab = "library" | "discover" | "community";
/* 🆕 T765 — **«الملف الشخصي» أوّلاً** (أحمد ٥ ديسمبر «٣أ»): أوّلُ ما يُخصَّص صفحتُك كما يراها غيرُك، وبها تفتح الشاشة */
const TABS: Tab[] = ["profile", "home", "library", "discover", "community"];
const isPageTab = (k: Tab): k is PageTab => k === "library" || k === "discover" || k === "community";
type Draft = { home: HomePrefs; profile: ProfilePrefs; pages: PagesPrefs | null };
/** مسافةُ السحب الأفقيّ أو سرعتُه التي تبدّل التبويب */
const SWIPE_DIST = 60;
const SWIPE_SPEED = 500;

/** النصوصُ الجديدةُ محلّيّة — `i18n.ts` محجوزٌ لمهمّة الودجت (٢٧٤) في السجلّ، كـ`RATERS_WORDS` */
const WORDS = {
  ar: {
    max: `${STATS_PICK_MAX} أرقام على الأكثر`,
    asOthers: "هذه صفحتك كما يراها غيرك",
    openPage: "افتح صفحتك",
    savedListsHint: "القوائمُ التي حفظتَها من غيرك تظهر في تبويب القوائم",
    resetTitle: "استعادة الافتراضيّ؟",
    resetBody: (tab: string) => `يعود تبويب «${tab}» كما كان أوّل مرّة — ولا يُحفظ حتى تضغط «حفظ».`,
    resetDo: "استعادة",
    cancel: "إلغاء",
    resetHint: "يعيد هذا التبويب إلى الافتراضيّ",
    resetDone: "رجع للافتراضيّ — اضغط «حفظ» لتعتمده",
    undo: "تراجع",
    pageTabs: "التبويبات",
    pageTabsHint: "رتّبها بالسحب، والمخفيُّ يغيب عن شريط الصفحة",
    rowsOf: (name: string) => `صفوف «${name}»`,
    rowsHint: "المطفأُ يغيب بعنوانه",
    noRows: "لا صفوف تُخصَّص في هذا التبويب — اختر من المعاينة تبويبًا آخر لترى صفوفه.",
    noRowsAny: "لا صفوف تُخصَّص في التبويبات الظاهرة.",
    slotTitle: (n: number) => `الخانة ${n}`,
    slotHint: "اختر ما يظهر فيها",
    inSlot: (n: number) => `الخانة ${n}`,
  },
  en: {
    max: `${STATS_PICK_MAX} numbers at most`,
    asOthers: "This is your page as others see it",
    openPage: "Open your page",
    savedListsHint: "Lists you saved from others appear in the Lists tab",
    resetTitle: "Restore defaults?",
    resetBody: (tab: string) => `The «${tab}» tab goes back to how it started — nothing is saved until you tap Save.`,
    resetDo: "Restore",
    cancel: "Cancel",
    resetHint: "Returns this tab to its defaults",
    resetDone: "Back to defaults — tap Save to keep it",
    undo: "Undo",
    pageTabs: "Tabs",
    pageTabsHint: "Drag to reorder; hidden ones leave the page's bar",
    rowsOf: (name: string) => `${name} rows`,
    rowsHint: "A row switched off goes with its heading",
    noRows: "This tab has no rows to customize — pick another tab in the preview to see its rows.",
    noRowsAny: "None of the shown tabs has rows to customize.",
    slotTitle: (n: number) => `Slot ${n}`,
    slotHint: "Choose what it shows",
    inSlot: (n: number) => `slot ${n}`,
  },
} as const;

/**
 * 🆕 T892 — **وجهُ «التخصيص» في «تعديل الملف»** (تصميمُ أحمد ٩ ديسمبر: «اذا ضغط القلم وفك القسم ذا يمينه قسم ثاني حق كوستمايز
 * البروفايل»): الشاشةُ نفسُها مقصورةً على تبويب الملفّ، ومقسّمُ «البيانات | التخصيص» مكانَ تبويباتها الخمسة. `onPick` يبدّل الوجه —
 * والتبديلُ وفي الوجه تعديلٌ لم يُحفظ يمرّ بورقة «تعديلات لم تُحفظ» نفسِها كالرجوع.
 */
export type EditSeg = { value: "data" | "custom" | "appearance"; onPick: (v: "data" | "custom" | "appearance") => void };
/** 🆕 T895 — وجوهُ «تعديل الملف» الثلاثة بترتيبها: «المظهر واللغة» ثالثُها (أحمد: «ضيف تبويب المظهر و اللغة بحيث يظهر هنا و يكون في
 *  مكانه الأصلي برضو») — الشاشةُ نفسُها في الإعدادات كما هي. سجلٌّ واحدٌ تقرؤه الوجوهُ الثلاثة */
export const editSegItems = (t: Dict) => [
  { id: "data", label: t.editSegData },
  { id: "custom", label: t.editSegCustom },
  { id: "appearance", label: t.setAppearance },
];

export function CustomizeScreen({ seg }: { seg?: EditSeg } = {}) {
  const { t, tokens, locale } = useApp();
  const w = WORDS[locale === "en" ? "en" : "ar"];
  const router = useRouter();
  const openWeb = useOpenWeb();
  const toast = useRef<ToastHostRef>(null);
  const two = useSplitCols();
  const { height: winH } = useWindowDimensions();
  const q = useQuery(customizeQuery);
  const d = q.data;

  /* 🆕 D-1488 — بطاقةُ «خصّص ملفك» تفتح الشاشةَ على تبويب الملفّ (`?tab=profile`) */
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(() => (seg ? "profile" : (TABS as string[]).includes(params.tab ?? "") ? (params.tab as Tab) : "profile"));
  const tabRef = useRef(tab);
  tabRef.current = tab;
  /* T-EDIT — المسودّةُ من الكاش في الرسمة الأولى ما دام الكاشُ طازجاً (أقلّ من نصف دقيقة) — وإلّا تنتظر الجلبَ الجديد: مسودّةٌ من كاشٍ
     قديمٍ كانت ستعيد عند الحفظ ما غيّره صاحبُه من ملفّه بعدها («المحفوظات» · ترتيبُ الأقسام) — مراجعةُ الوكيل */
  const fresh = !!d && !q.isStale;
  const [base, setBase] = useState<Draft | null>(() => (fresh && d ? { home: d.home, profile: d.profile, pages: d.pages ?? null } : null));
  const [home, setHome] = useState<HomePrefs | null>(() => (fresh ? (d?.home ?? null) : null));
  const [profile, setProfile] = useState<ProfilePrefs | null>(() => (fresh ? (d?.profile ?? null) : null));
  /* 🆕 T724 — مسودّةُ الصفحات الثلاث؛ `null` من خادمٍ أقدم بلا الحقل، فتغيب تبويباتُها */
  const [pages, setPages] = useState<PagesPrefs | null>(() => (fresh && d ? (d.pages ?? null) : null));
  useEffect(() => {
    /* كاشٌ قديمٌ يُجدَّد الآن ⇐ تُنتظر النسخةُ الجديدة؛ وإن فشل الجلبُ فالموجودُ خيرٌ من شاشةٍ فارغة */
    if (d && !base && (!q.isStale || !q.isFetching)) {
      setBase({ home: d.home, profile: d.profile, pages: d.pages ?? null });
      setHome(d.home);
      setProfile(d.profile);
      setPages(d.pages ?? null);
      /* خادمٌ أقدمُ بلا الصفحات و`?tab=library`: يعود إلى «الرئيسيّة» لا إلى لوحٍ فارغ (مراجعةُ الوكيل) */
      if (!d.pages) setTab((x) => (isPageTab(x) ? "profile" : x));
    }
  }, [d, base, q.isStale, q.isFetching]);

  /* 🆕 T796 — **المعاينةُ تفتح مطويّةً دائماً** (أحمد ٦ ديسمبر بتسجيل: «المعاينة دائماً تكون طي وأنا أقدر أوسّعها بالضغط»): لا تذكّرٌ
     بين الفتحات ولا حسبةُ طول الشاشة. والمطويّةُ تُري الغلافَ والخانات ويُمرَّر داخلها إلى الصفوف (`CustomizePreview`) */
  const [previewOpen, setPreviewOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [ask, setAsk] = useState(false);
  const [askReset, setAskReset] = useState(false);
  const [locked, setLocked] = useState(false);
  /** 🆕 T762 — الخانةُ التي فُتحت ورقةُ اختيارها (من الصفر) */
  const [slotAt, setSlotAt] = useState<number | null>(null);
  /** 🆕 T765 — التبويبُ المختار في معاينة كلِّ صفحة — صفوفُه تُرى فيها وفي قائمة الصفوف تحتها */
  const [pageActive, setPageActive] = useState<Partial<Record<PageTab, string>>>({});

  const homeDirty = !!home && !!base && JSON.stringify(home) !== JSON.stringify(base.home);
  const profileDirty = !!profile && !!base && JSON.stringify(profile) !== JSON.stringify(base.profile);
  const tabsDirty = (k: PageTab) => !!pages && !!base?.pages && JSON.stringify(pages[k]) !== JSON.stringify(base.pages[k]);
  const railsDirty = !!pages && !!base?.pages && JSON.stringify([...pages.hidden_rails].sort()) !== JSON.stringify([...base.pages.hidden_rails].sort());
  const pagesDirty = tabsDirty("library") || tabsDirty("discover") || tabsDirty("community") || railsDirty;
  const dirty = homeDirty || profileDirty || pagesDirty;
  const tabsShown: Tab[] = pages ? TABS : ["profile", "home"];

  /* السحبُ الأفقيّ يبدّل التبويب — إيماءةٌ واحدةٌ ثابتة (درسُ D-1094)، والقرارُ على خيط JS */
  const swipeTo = (forward: boolean) => {
    const order = tabsRef.current;
    const at = order.indexOf(tabRef.current);
    const next = order[Math.max(0, Math.min(order.length - 1, at + (forward ? 1 : -1)))];
    if (!next || next === tabRef.current) return;
    haptic.pick();
    setTab(next);
  };
  /* 🆕 T724 — خمسةُ تبويباتٍ لا اثنان: السحبُ يمشي إلى الجار في الترتيب */
  const tabsRef = useRef(tabsShown);
  tabsRef.current = tabsShown;
  const swipeRef = useRef(swipeTo);
  swipeRef.current = swipeTo;
  const swipe = useMemo(() => {
    const rtl = I18nManager.isRTL;
    const go = (forward: boolean) => swipeRef.current(forward);
    return Gesture.Pan()
      .activeOffsetX([-24, 24])
      .failOffsetY([-14, 14])
      .onEnd((e) => {
        if (Math.abs(e.translationX) < SWIPE_DIST && Math.abs(e.velocityX) < SWIPE_SPEED) return;
        /* التالي في اتّجاه القراءة: يسارُ الحاليّ في العربيّة فيأتي بالسحب يميناً، ويمينُه في الإنجليزيّة */
        const forward = rtl ? e.translationX > 0 : e.translationX < 0;
        scheduleOnRN(go, forward);
      });
  }, []);

  /* T892 — وجهُ الملفّ وحدَه: لا تبويبَ يُسحب إليه */
  const noSwipe = useMemo(() => Gesture.Pan().enabled(false), []);

  async function save() {
    if (!d || !home || !profile || !base || !dirty || saving) return;
    /* D-1322 — البوّابةُ على الحقل المدفوع لا على الحفظ كلِّه؛ والخادمُ يحكم بالقاعدة نفسِها (`touchesPaid*`).
       🆕 T724 — وإخفاءُ صفٍّ جديدٍ مدفوع (`setHiddenRails` يردّ `needsPlus`)، وإظهارُ المخفيّ وترتيبُ التبويبات مجّانيّان */
    const paid = (homeDirty && touchesPaidHomePrefs(base.home, home)) || (profileDirty && touchesPaidProfilePrefs(base.profile, profile)) || (railsDirty && !!pages && !!base.pages && pages.hidden_rails.some((k) => !base.pages?.hidden_rails.includes(k)));
    if (!d.plus && paid) {
      haptic.pick();
      return openWeb("/plus");
    }
    setSaving(true);
    try {
      /* 🆕 T724 — الصفحاتُ أوّلاً بكاتبَيها القديمين (الكوكيّاتُ التي تقرؤها الصفحاتُ والويب)، ثمّ الباقي؛ والردُّ الأخيرُ
         يحمل الحالةَ كلَّها فتُبنى المسودّةُ منه */
      if (pages && pagesDirty) {
        /* الصفوفُ أوّلاً: وحدَها قد تردّ `needsPlus`، فلا يُكتب نصفُ الحفظ ثمّ يقف (مراجعةُ الوكيل) */
        if (railsDirty) {
          const r = await write<{ ok: boolean; needsPlus?: true }>("/api/v1/me/prefs/hidden-rails", { keys: pages.hidden_rails });
          if (r.needsPlus) return openWeb("/plus");
        }
        for (const k of ["library", "discover", "community"] as const) {
          if (tabsDirty(k)) await write<{ ok: boolean }>("/api/v1/me/prefs/tabs", { surface: k, prefs: pages[k] });
        }
        void queryClient.invalidateQueries({ queryKey: ["discover:view"] });
        void queryClient.invalidateQueries({ queryKey: ["discover:personal"] });
        void queryClient.invalidateQueries({ queryKey: qk.tag("me:library") });
        void queryClient.invalidateQueries({ queryKey: COMMUNITY_KEY });
      }
      const body: CustomizeSaveBody = { ...(homeDirty ? { home } : {}), ...(profileDirty ? { profile } : {}) };
      const out = homeDirty || profileDirty ? await write<CustomizeSaveResult>("/api/v1/me/customize", body) : { data: (await api<CustomizePayload>("/api/v1/me/customize")).data };
      if (out.needsPlus || !out.data) return openWeb("/plus");
      queryClient.setQueryData(KEY, out.data);
      void queryClient.invalidateQueries({ queryKey: SETTINGS_KEY });
      setBase({ home: out.data.home, profile: out.data.profile, pages: out.data.pages ?? null });
      setHome(out.data.home);
      setProfile(out.data.profile);
      setPages(out.data.pages ?? null);
      /* D-1323 — الرئيسيّةُ ترسم المحفوظَ فوراً، ثمّ تُجلب لتأتي قيمُ الأرقام الجديدة المختارة */
      const saved = out.data.home;
      queryClient.setQueryData<HomePayload>(HOME_KEY, (prev) => (prev ? { ...prev, prefs: saved } : prev));
      void queryClient.invalidateQueries({ queryKey: HOME_KEY });
      if (profileDirty && username) void queryClient.invalidateQueries({ queryKey: profileKey(username) });
      haptic.success();
      toast.current?.say(t.setSaved, undefined, undefined, "success");
    } catch (e) {
      toast.current?.say(messageOf(e, t as unknown as Record<string, unknown>, t.errSaveShort), undefined, undefined, "error");
    } finally {
      setSaving(false);
    }
  }

  /* T892 — الوجهُ المطلوب بعد ورقة «تعديلات لم تُحفظ» (`null` = رجوعٌ عاديّ) */
  const [toSeg, setToSeg] = useState<EditSeg["value"] | null>(null);
  const leave = () => {
    if (toSeg && seg) {
      const v = toSeg;
      setToSeg(null);
      return seg.onPick(v);
    }
    if (router.canGoBack()) router.back();
  };
  const back = () => {
    setToSeg(null);
    if (dirty) setAsk(true);
    else if (router.canGoBack()) router.back();
  };
  const pickSeg = (v: EditSeg["value"]) => {
    if (!seg || v === seg.value) return;
    if (!dirty) return seg.onPick(v);
    setToSeg(v);
    setAsk(true);
  };

  /* اسمُ العضو ووجهُه من كاشَين قائمَين (ترويسةُ الرئيسيّة ثمّ الإعدادات) — للمعاينة ولزرّ «افتح صفحتك» */
  const homeCache = queryClient.getQueryData<HomePayload>(HOME_KEY);
  const head = homeCache?.header;
  const account = queryClient.getQueryData<SettingsPayload>(SETTINGS_KEY)?.account;
  const username = head?.username ?? account?.username ?? null;

  if (!d || !home || !profile) {
    return (
      <SettingsScreen wide title={seg ? t.setEditProfile : t.custTitle}>
        {q.isError ? <Text muted style={{ textAlign: "center", paddingVertical: 24 }}>{t.apiInternal}</Text> : <RowsSkeleton rows={6} />}
      </SettingsScreen>
    );
  }

  const locks = !d.plus;
  const posterLabel: Record<Density, string> = { compact: t.custPosterS, comfortable: t.custPosterM, large: t.custPosterL };
  const statMeta = headerStatMeta(t);
  const values = new Map((head?.stats ?? []).map((s) => [s.key as string, s.value]));
  const art = homeCache ? previewArt(homeCache) : undefined;
  const visibleTabs = orderedProfileTabs(profile).filter((k) => !profile.hiddenTabs.includes(k));
  const tabNames: Record<Tab, string> = { home: t.custTabHome, profile: t.custTabProfile, library: t.navLibrary, discover: t.navNews, community: t.navPeople };
  const who: PreviewWho = {
    name: head?.display_name ?? account?.nickname ?? account?.username ?? "",
    username,
    avatarUrl: head?.avatar_url ?? account?.avatar_url ?? null,
    avatarPos: head?.avatar_pos ?? account?.avatar_pos ?? null,
    coverUrl: head?.cover_url ?? null,
    coverPos: head?.cover_pos ?? null,
    followers: head && !head.hide_follow_lists ? head.followers : null,
    following: head && !head.hide_follow_lists ? head.following : null,
  };
  const togglePreview = () => {
    haptic.pick();
    setPreviewOpen((v) => !v);
  };

  /* «حفظ» الترويسة — زرُّ «تعديل الملفّ» نفسُه (D-1106) */
  const saveAction = (
    <Pressable onPress={() => void save()} disabled={!dirty || saving} hitSlop={10} accessibilityRole="button" accessibilityState={{ disabled: !dirty || saving }} style={{ height: 44, justifyContent: "center", paddingHorizontal: 4 }}>
      <Text size={14} weight="700" color={dirty && !saving ? tokens.accent : tokens.muted}>{saving ? t.saving : t.setSave}</Text>
    </Pressable>
  );

  /* ── الأرقام ── */
  const homePick: HeaderStatKey[] = home.stats ? home.statsPick : [];
  /* 🆕 T762 — **الخاناتُ تُحرَّر في مكانها** (أحمد ٥ ديسمبر «التخصيص ج»): عنصرٌ في خانةٍ أخرى يُبادَل معها لا يُكرَّر، وخانةٌ
     فارغةٌ تُملأ في آخر الشريط (لا ثقب). لا شيء ⇒ البطاقةُ مخفيّة، والقائمةُ المحفوظةُ تبقى عند الخادم فتعود إن رجع إليها */
  const setSlot = (at: number, k: HeaderStatKey) => {
    const cur = [...homePick];
    const from = cur.indexOf(k);
    setSlotAt(null);
    if (from === at) return;
    if (at >= cur.length) {
      if (from >= 0) cur.splice(from, 1);
      if (cur.length >= STATS_PICK_MAX) return toast.current?.say(w.max, undefined, undefined, "info");
      cur.push(k);
    } else if (from >= 0) {
      [cur[at], cur[from]] = [cur[from], cur[at]];
    } else cur[at] = k;
    haptic.pick();
    setHome({ ...home, stats: true, statsPick: cur });
  };
  const clearSlot = (at: number) => {
    const next = homePick.filter((_, i) => i !== at);
    haptic.pick();
    setHome(next.length ? { ...home, stats: true, statsPick: next } : { ...home, stats: false });
  };
  const profileStatMeta: Record<ProfileStatKey, { icon: string; label: string }> = {
    shows: { icon: "tv", label: t.shortShows },
    movies: { icon: "film", label: t.shortMovies },
    anime: { icon: "torii", label: t.discoverTabAnime },
    stats: { icon: "chart", label: t.custStatsShort },
  };
  const profilePick: ProfileStatKey[] = profile.stats ? profile.statsPick : [];
  /* 🆕 T765 — **خاناتُ الملفّ بقاعدة خانات الرئيسيّة** (`setSlot` أعلاه): مبادلةٌ لا تكرار، وإضافةٌ في الآخر، ولا شيء ⇒ مخفيّة.
     «٣ب» — بابُ «الإحصائيات» خليّةٌ منها فـ`statsLink` يتبعها */
  const putProfile = (next: ProfileStatKey[]) =>
    setProfile(next.length ? { ...profile, stats: true, statsPick: next, statsLink: next.includes("stats") } : { ...profile, stats: false });
  const setProfileSlot = (at: number, k: ProfileStatKey) => {
    const cur = [...profilePick];
    const from = cur.indexOf(k);
    setSlotAt(null);
    if (from === at) return;
    if (at >= cur.length) {
      if (from >= 0) cur.splice(from, 1);
      cur.push(k);
    } else if (from >= 0) {
      [cur[at], cur[from]] = [cur[from], cur[at]];
    } else cur[at] = k;
    haptic.pick();
    putProfile(cur);
  };
  const clearProfileSlot = (at: number) => {
    haptic.pick();
    putProfile(profilePick.filter((_, i) => i !== at));
  };
  /* أرقامُ بطاقة الملفّ من كاش صفحتك إن فُتحت — وإلّا «—» (لا نداءَ لأجل معاينة) */
  const myProfile = username ? queryClient.getQueryData<ProfilePayload>(profileKey(username)) : undefined;
  const profileValues = new Map<string, string>(
    myProfile ? (["shows", "movies", "anime"] as const).map((k) => [k, String(myProfile.counts[k])]) : [],
  );

  /**
   * 🆕 T892 — **ترتيبُ الملفّ** (تصميمُ أحمد ٩ ديسمبر): «تبويبات الصفحة» من اثنين إلى خمسة بعدّادها، ثمّ أقسامُ كلِّ تبويبٍ ظاهرٍ له
   * أقسام (النظرةُ العامّة وتبويباتُ الأنواع) — **مجّانيٌّ للجميع** (قرارُ أحمد «١ مجاني للجميع»): بلا شارة PLUS.
   */
  const tabMeta = profileTabMeta(t);
  const kMeta = kindSectionMeta(t);
  const profileArrange = (
    <>
      <Section label={`${t.custPageTabsTitle} · ${t.custTabsOf(visibleTabs.length, PROFILE_TABS_MAX)}`} hint={t.custPageTabsHint}>
        <Card>
          <ArrangeList
            all={HIDEABLE_PROFILE_TABS}
            picked={visibleTabs}
            meta={tabMeta}
            min={PROFILE_TABS_MIN}
            max={PROFILE_TABS_MAX}
            thumbs
            onDragChange={setLocked}
            onChange={(picked) => {
              /* وصفةُ `ProfileCustomize` حرفاً: الظاهرُ بترتيبه ثمّ المخفيُّ بترتيبه القديم */
              const hidden = orderedProfileTabs(profile).filter((k) => !picked.includes(k));
              setProfile({ ...profile, tabOrder: [...picked, ...hidden], hiddenTabs: HIDEABLE_PROFILE_TABS.filter((k): k is HideableProfileTab => hidden.includes(k)) });
            }}
          />
        </Card>
      </Section>
      {visibleTabs.map((k) =>
        k === "overview" ? (
          <Section key={k} label={tabMeta[k].label} hint={t.custProfileHint}>
            <Card>
              <ArrangeList all={PROFILE_SECTIONS} picked={profile.order} meta={profileSectionMeta(t)} thumbs onDragChange={setLocked} onChange={(order) => setProfile({ ...profile, order })} />
            </Card>
          </Section>
        ) : k === "series" || k === "movies" || k === "anime" ? (
          <Section key={k} label={tabMeta[k].label}>
            <Card>
              <ArrangeList
                all={KIND_SECTIONS}
                picked={kindSectionsOf(profile, k)}
                meta={kMeta}
                thumbs
                onDragChange={setLocked}
                onChange={(next) => setProfile({ ...profile, kindSections: { ...profile.kindSections, [k]: next } })}
              />
            </Card>
          </Section>
        ) : null,
      )}
    </>
  );

  const overlay = ask ? (
    <Sheet title={t.setUnsavedTitle} placement="center" onClose={() => { setAsk(false); setToSeg(null); }}>
      <Text size={14} muted style={{ lineHeight: 21 }}>{t.setUnsavedBody}</Text>
      <View style={{ flexDirection: "row", gap: 10, marginTop: 16 }}>
        <Button label={t.setKeepEditing} variant="ghost" style={{ flex: 1 }} onPress={() => { setAsk(false); setToSeg(null); }} />
        <Button
          label={t.setDiscard}
          variant="danger"
          style={{ flex: 1 }}
          onPress={() => {
            setAsk(false);
            leave();
          }}
        />
      </View>
    </Sheet>
  ) : askReset ? (
    <Sheet title={w.resetTitle} placement="center" onClose={() => setAskReset(false)}>
      <Text size={14} muted style={{ lineHeight: 21 }}>{w.resetBody(tabNames[tab])}</Text>
      <View style={{ flexDirection: "row", gap: 10, marginTop: 16 }}>
        <Button label={w.cancel} variant="ghost" style={{ flex: 1 }} onPress={() => setAskReset(false)} />
        <Button
          label={w.resetDo}
          variant="danger"
          style={{ flex: 1 }}
          onPress={() => {
            setAskReset(false);
            haptic.pick();
            /* D-1487 — افتراضيُّ خطّته؛ مسودّةٌ لا حفظ، و«تراجع» يعيد ما كان قبلها */
            if (isPageTab(tab)) {
              /* 🆕 T724 — ترتيبُ الصفحة الافتراضيُّ، وصفوفُها كلُّها ظاهرة (رموزُ نطاقها وحدَها تُرفع) */
              if (!pages) return;
              const before = pages;
              const scopes = railScopes(tab);
              const next: PagesPrefs = { ...pages, [tab]: parseTabPrefs(tab, null), hidden_rails: pages.hidden_rails.filter((k) => !scopes.some((sc) => k.startsWith(`${sc}:`))) };
              setPages(next);
              toast.current?.say(w.resetDone, { label: w.undo, onPress: () => setPages(before) }, 4500, "info");
            } else if (tab === "home") {
              const before = home;
              setHome(defaultHomePrefs(d.plus));
              toast.current?.say(w.resetDone, { label: w.undo, onPress: () => setHome(before) }, 4500, "info");
            } else {
              const before = profile;
              setProfile(defaultProfilePrefs(d.plus));
              toast.current?.say(w.resetDone, { label: w.undo, onPress: () => setProfile(before) }, 4500, "info");
            }
          }}
        />
      </View>
    </Sheet>
  ) : slotAt !== null && (tab === "home" || tab === "profile") ? (
    /* 🆕 T762 — ورقةُ الخانة: العناصرُ شبكةً، وما في خانةٍ أخرى باهتٌ برقم خانته (لمسُه يبادلهما). 🆕 T765 — وللملفّ عناصرُه الأربعة */
    <Sheet
      title={w.slotTitle(slotAt + 1)}
      onClose={() => setSlotAt(null)}
      header={
        <View>
          <Text size={15} weight="700">{w.slotTitle(slotAt + 1)}</Text>
          <Text size={12} muted style={{ marginTop: 2 }}>{w.slotHint}</Text>
        </View>
      }
    >
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {(tab === "profile" ? PROFILE_STATS : HEADER_STATS).map((k) => {
          const pick: string[] = tab === "profile" ? profilePick : homePick;
          const at = pick.indexOf(k);
          const here = at === slotAt;
          const elsewhere = at >= 0 && !here;
          const value = tab === "profile" ? profileValues.get(k) : values.get(k);
          const m = tab === "profile" ? profileStatMeta[k as ProfileStatKey] : statMeta[k as HeaderStatKey];
          return (
            <Pressable
              key={k}
              onPress={() => (tab === "profile" ? setProfileSlot(slotAt, k as ProfileStatKey) : setSlot(slotAt, k as HeaderStatKey))}
              accessibilityRole="radio"
              accessibilityState={{ selected: here }}
              accessibilityLabel={elsewhere ? `${m.label} — ${w.inSlot(at + 1)}` : m.label}
              style={({ pressed }) => ({
                /* الملفُّ أربعةُ عناصر: ٢×٢ لا ثلاثةٌ وواحدٌ بعرض الورقة */
                flexBasis: tab === "profile" ? "45%" : "30%",
                flexGrow: 1,
                minHeight: 66,
                borderRadius: radius.md,
                borderWidth: here ? 1.5 : 1,
                borderColor: here ? tokens.accent : tokens.border,
                backgroundColor: here ? tokens.accent + "1A" : tokens.surface,
                paddingVertical: 8,
                paddingHorizontal: 6,
                alignItems: "center",
                justifyContent: "center",
                gap: 4,
                opacity: pressed ? 0.7 : elsewhere ? 0.45 : 1,
              })}
            >
              <Icon name={iconOr(m.icon, "list")} size={18} color={here ? tokens.accent : tokens.fg} />
              <Text size={13} weight="700" numberOfLines={1} style={{ textAlign: "center" }}>{m.label}</Text>
              {elsewhere ? (
                <Text size={10.5} muted numberOfLines={1}>{w.inSlot(at + 1)}</Text>
              ) : value ? (
                <Text size={10.5} muted numberOfLines={1}>{value}</Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </Sheet>
  ) : null;

  const poster = (value: Density, onPick: (v: Density) => void) => (
    /* 🆕 T540 — حجمُ الملصق مجّانيّ (أحمد ٢٤ نوفمبر «٢ ب»): بلا شارة PLUS، والخادمُ لا يعدّه حقلاً مدفوعاً (`PLUS_*_FIELDS`) */
    <Section label={t.custPosterSize}>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {DENSITIES.map((k) => (
          <PosterTile
            key={k}
            size={k}
            label={posterLabel[k]}
            active={value === k}
            onPress={() => {
              haptic.pick();
              onPick(k);
            }}
          />
        ))}
      </View>
    </Section>
  );

  return (
    <SettingsScreen wide
      title={seg ? t.setEditProfile : t.custTitle}
      toast={toast}
      onBack={back}
      action={saveAction}
      gestures={{ locked }}
      pinned={
        <>
          {/* 🆕 T724 — خمسةٌ تتمرّر بعرض كلماتها (`scroll` — الشكلُ نفسُه)، والمعاينةُ للرئيسيّة والملفّ وحدهما */}
          {seg ? (
            /* T892 — من القلم: «البيانات | التخصيص» مكانَ التبويبات الخمسة (المقسّمُ نفسُه — عائلةُ التحكّم الواحدة) */
            <Segmented items={editSegItems(t)} value={seg.value} onChange={(v) => pickSeg(v as EditSeg["value"])} />
          ) : (
            <Segmented scroll={tabsShown.length > 2} items={tabsShown.map((k) => ({ id: k, label: tabNames[k] }))} value={tab} onChange={(v) => setTab(v as Tab)} />
          )}
          {tab === "home" || tab === "profile" ? (
            <CustomizePreview
              /* T796 — مثيلٌ لكلِّ تبويب: لا تنتقل إزاحةُ تمرير «الملف» ولا طولُه المقيس إلى «الرئيسيّة» */
              key={tab}
              kind={tab}
              who={who}
              home={home}
              profile={profile}
              open={previewOpen}
              onToggle={togglePreview}
              values={values}
              profileValues={profileValues}
              /* ما فوق الصندوق: شريطُ الشاشة والتبويبات ورأسُ المعاينة، ثمّ رأسُ الصفحة والخانات (الملفُّ أطول) */
              boxH={previewBoxH(winH, tab === "profile" ? 400 : 300)}
              art={art}
              onSlot={(at) => {
                haptic.pick();
                setSlotAt(at);
              }}
              onClearSlot={tab === "profile" ? clearProfileSlot : clearSlot}
            />
          ) : isPageTab(tab) && pages ? (
            /* 🆕 T765 — **المعاينةُ على الصفحات الثلاث** (أحمد ٥ ديسمبر «١أ»): الشكلُ نفسُه فوق القوائم */
            <PagePreview
              tabs={pageVisible(tab, pages, t)}
              active={activeOf(tab, pages, t, pageActive[tab])}
              onActive={(k) => {
                haptic.pick();
                setPageActive((m) => ({ ...m, [tab]: k }));
              }}
              rails={pageRails(tab, activeOf(tab, pages, t, pageActive[tab]), pages, t)}
              art={art}
              open={previewOpen}
              onToggle={togglePreview}
              boxH={previewBoxH(winH, 230)}
            />
          ) : null}
        </>
      }
      overlay={overlay}
    >
      <GestureDetector gesture={seg ? noSwipe : swipe}>
        <View collapsable={false} style={{ gap: 16 }}>
          {isPageTab(tab) ? (
            pages ? (
              <PagePrefs
                page={tab}
                active={activeOf(tab, pages, t, pageActive[tab])}
                pages={pages}
                onPages={setPages}
                locks={locks}
                onDragChange={setLocked}
                words={w}
              />
            ) : null
          ) : tab === "home" ? (
            <>
              {/* 🆕 T753 — الآيباد بالعرض: الأرقامُ والعرضُ والملصقاتُ في عمود، وترتيبُ الأقسام (أطولُها) بجانبها؛ الجوّالُ بترتيبه */}
              <SplitCols
                start={<>
              {/* 🆕 T762 — أرقامُ الترويسة صارت خاناتٍ في المعاينة نفسِها (`CustomizePreview` · `onSlot`) — مجّانيّةٌ كما كانت (T540) */}

                {two ? null : (<>
              <Section label={t.custSectionsTitle} hint={t.custSectionsHintSwitch} plus={locks}>
                <Card>
                  <ArrangeList all={HOME_SECTIONS} picked={home.order} meta={homeSectionMeta(t)} thumbs onDragChange={setLocked} onChange={(order) => setHome({ ...home, order })} />
                </Card>
              </Section>

                </>)}
              {/* 🆕 R266 — زرُّ عرض «أكمل المشاهدة» في رأس قسمه (أحمد ٢٠ نوفمبر: «يقدر يلغيها إذا عنده أكمل المشاهدة»). المفتاحُ
                  يظهر والقسمُ ظاهرٌ فقط — بغيابه يغيب الزرُّ وحدَه فلا معنى لمفتاحٍ لا أثرَ له (D-346). مجّانيٌّ كوضع العرض: بلا شارة PLUS */}
              {home.order.includes("continue") ? (
                <Section label={t.custDisplay}>
                  <Group>
                    <Toggle icon="view-cards" label={t.custViewSwitch} hint={t.custViewSwitchHint} checked={home.viewSwitch} onChange={() => setHome({ ...home, viewSwitch: !home.viewSwitch })} />
                  </Group>
                </Section>
              ) : null}

              {poster(home.density, (density) => setHome({ ...home, density }))}
                </>}
                end={two ? (<>
              <Section label={t.custSectionsTitle} hint={t.custSectionsHintSwitch} plus={locks}>
                <Card>
                  <ArrangeList all={HOME_SECTIONS} picked={home.order} meta={homeSectionMeta(t)} thumbs onDragChange={setLocked} onChange={(order) => setHome({ ...home, order })} />
                </Card>
              </Section>

                </>) : null}
              />
            </>
          ) : (
            <>
              {/* 🆕 T753 — والملفُّ كذلك: الرأسُ والقوائمُ والملصقاتُ في عمود، وترتيبُ التبويبات والنظرة العامّة بجانبها */}
              <SplitCols
                start={<>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 4 }}>
                <Text size={13} muted style={{ flex: 1 }}>{w.asOthers}</Text>
                {username ? <Button label={w.openPage} size="sm" variant="ghost" onPress={() => router.push({ pathname: "/u/[username]", params: { username } })} /> : null}
              </View>

              {/* 🆕 T765 — خاناتُ بطاقة الملفّ صارت في المعاينة نفسِها (`CustomizePreview` · `onSlot`) كخانات الرئيسيّة */}

                {two ? null : (<>
              {profileArrange}

                </>)}
              <Section label={t.custListsGroup}>
                <Group>
                  {/* 🆕 T892 — القوائمُ المنسوخةُ تظهر افتراضاً، ويطفئها من شاء (أحمد «١ بشمل ويقدر يطفيها») — مجّانيّةٌ كالتبويبات */}
                  <Toggle icon="copy" label={t.custCopiedLists} hint={t.custCopiedListsHint} checked={profile.copiedLists} onChange={() => setProfile({ ...profile, copiedLists: !profile.copiedLists })} />
                  {/* المحفوظاتُ ما زالت من Plus — القسمُ صار مجّانيّاً فالشارةُ على صفّها لا على عنوانه (مراجعةُ الوكيل) */}
                  <Toggle icon="bookmark" label={t.savedListsSection} hint={locks ? `${w.savedListsHint} · Loopz Plus` : w.savedListsHint} checked={profile.savedLists} onChange={() => setProfile({ ...profile, savedLists: !profile.savedLists })} />
                </Group>
              </Section>

              {poster(profile.density, (density) => setProfile({ ...profile, density }))}
                </>}
                end={two ? (<>
              {profileArrange}

                </>) : null}
              />
            </>
          )}

          <Group>
            <Row icon="repeat" title={t.custResetShort} subtitle={w.resetHint} trailing={null} onPress={() => setAskReset(true)} />
          </Group>
        </View>
      </GestureDetector>
    </SettingsScreen>
  );
}

/**
 * 🆕 T765 — **نطاقُ صفوف التبويب**: في «اكتشف» كلُّ تبويبٍ نطاقُه (مسلسلات · أفلام · أنمي)، وفي «مكتبتي» صفوفُ تبويب «القوائم»،
 * وفي «المجتمع» صفوفُ «الأعضاء» — وما سواها بلا صفوفٍ تُخصَّص (`null`).
 */
function railScopeOf(page: PageTab, tabKey: string): RailTab | null {
  if (page === "discover") return tabKey === "shows" || tabKey === "movies" || tabKey === "anime" ? tabKey : null;
  if (page === "library") return tabKey === "lists" ? "library" : null;
  return tabKey === "people" ? "community" : null;
}

/** التبويباتُ الظاهرةُ بترتيبها — شريطُ المعاينة */
function pageVisible(page: PageTab, pages: PagesPrefs, t: Dict): { key: string; label: string }[] {
  const meta = pageTabMeta(page, t);
  return pages[page].filter((p) => !p.hidden && p.key in meta).map((p) => ({ key: p.key, label: meta[p.key].label }));
}

/** المختارُ في المعاينة — ما لمسه صاحبُها إن بقي ظاهراً، وإلّا أوّلُ ظاهرٍ له صفوف (فيُرى الجديدُ بلا بحث)، وإلّا أوّلُ ظاهر */
function activeOf(page: PageTab, pages: PagesPrefs, t: Dict, mine?: string): string {
  const vis = pageVisible(page, pages, t).map((x) => x.key);
  if (mine && vis.includes(mine)) return mine;
  return vis.find((k) => railScopeOf(page, k) != null) ?? vis[0] ?? "";
}

/** صفوفُ التبويب المختار الظاهرةُ بترتيب السجلّ — للمعاينة */
function pageRails(page: PageTab, active: string, pages: PagesPrefs, t: Dict): { key: string; label: string; icon: IconName }[] {
  const sc = railScopeOf(page, active);
  if (!sc) return [];
  const hidden = new Set(pages.hidden_rails);
  return railsOf(sc)
    .filter((r) => !hidden.has(railToken(sc, r.key)))
    .map((r) => ({ key: r.key, label: r.label(t, sc), icon: "list" as IconName }));
}

/** 🆕 T724 — نطاقاتُ الصفوف لكلِّ صفحة (`tab:key` في `loopz_rails`): «اكتشف» ثلاثةُ تبويبات، والصفحتان الأخريان نطاقٌ واحد */
function railScopes(page: PageTab): RailTab[] {
  return page === "discover" ? ["shows", "movies", "anime"] : [page];
}

/** اسمُ تبويب الصفحة ورمزُه — أسماءُ الشريط نفسُها التي ترسمها الصفحة (القاموسُ واحد) */
function pageTabMeta(page: PageTab, t: Dict): Record<string, { icon: string; label: string }> {
  if (page === "community") {
    return { activity: { icon: "clock", label: t.communityTabMine }, talk: { icon: "chat", label: t.communityTabWorks }, people: { icon: "people", label: t.communityTabPeople } };
  }
  const base = { shows: { icon: "tv", label: t.shortShows }, movies: { icon: "film", label: t.shortMovies }, anime: { icon: "torii", label: t.discoverTabAnime } };
  return page === "library"
    ? { ...base, artists: { icon: "people", label: t.shortArtists }, lists: { icon: "list", label: t.listsTitle } }
    : { shows: { icon: "tv", label: t.discoverTabShows }, movies: { icon: "film", label: t.discoverTabMovies }, anime: { icon: "torii", label: t.discoverTabAnime }, lists: { icon: "list", label: t.discoverTabLists } };
}

/**
 * 🆕 T724 — **تبويبُ صفحةٍ في «تخصيص»**: ما كان في لوح «عرض» بورقتها — التبويباتُ (`ArrangeList` كتبويبات الملفّ: الظاهرُ بترتيبه،
 * والمخفيُّ تحته بخطٍّ عليه، ولا يُخفى الأخير — `min` ١) ثمّ صفوفُ كلِّ نطاقٍ مفاتيحَ. مسودّةٌ تُحفظ بـ«حفظ» مع الباقي.
 */
function PagePrefs({
  page,
  active,
  pages,
  onPages,
  locks,
  onDragChange,
  words,
}: {
  page: PageTab;
  /** 🆕 T765 — التبويبُ المختار في المعاينة: صفوفُه وحدَها هنا (كانت صفوفُ الصفحة كلُّها مكدّسة) */
  active: string;
  pages: PagesPrefs;
  onPages: (next: PagesPrefs) => void;
  locks: boolean;
  onDragChange: (dragging: boolean) => void;
  words: (typeof WORDS)["ar"] | (typeof WORDS)["en"];
}) {
  const { t } = useApp();
  const prefs: TabPref[] = pages[page];
  const meta = pageTabMeta(page, t);
  const all = prefs.map((p) => p.key).filter((k) => k in meta);
  const picked = prefs.filter((p) => !p.hidden && p.key in meta).map((p) => p.key);
  const hidden = new Set(pages.hidden_rails);
  const scopeName = (sc: RailTab) =>
    sc === "library" ? t.listsTitle : sc === "community" ? t.communityTabPeople : sc === "shows" ? t.discoverTabShows : sc === "movies" ? t.discoverTabMovies : t.discoverTabAnime;
  return (
    <>
      <Section label={words.pageTabs} hint={words.pageTabsHint}>
        <Card>
          <ArrangeList
            all={all}
            picked={picked}
            meta={meta}
            thumbs
            onDragChange={onDragChange}
            onChange={(next) => {
              /* الظاهرُ بترتيبه ثمّ المخفيُّ بترتيبه القديم — وصفةُ تبويبات الملفّ */
              const rest = prefs.filter((p) => !next.includes(p.key)).map((p) => ({ key: p.key, hidden: true }));
              onPages({ ...pages, [page]: [...next.map((k) => ({ key: k, hidden: false })), ...rest] });
            }}
          />
        </Card>
      </Section>
      {/* 🆕 T765 — صفوفُ التبويب المختار في المعاينة وحدَه؛ وتبويبٌ بلا صفوفٍ تُخصَّص يقول ذلك ويدلّ على مَن له صفوف */}
      {railScopeOf(page, active) == null ? (
        <Text size={12.5} muted style={{ paddingHorizontal: 4, lineHeight: 19 }}>
          {/* الدلالةُ على تبويبٍ آخر حين يوجد ظاهرٌ له صفوف — وإلّا جملةُ الحقيقة وحدَها (مراجعةُ الوكيل) */}
          {picked.some((k) => railScopeOf(page, k) != null) ? words.noRows : words.noRowsAny}
        </Text>
      ) : null}
      {railScopes(page).filter((sc) => sc === railScopeOf(page, active)).map((sc) => {
        const rails = railsOf(sc);
        if (!rails.length) return null;
        return (
          <Section key={sc} label={words.rowsOf(scopeName(sc))} hint={words.rowsHint} plus={locks}>
            <Group>
              {rails.map((r) => {
                const tok = railToken(sc, r.key);
                const off = hidden.has(tok);
                return (
                  <Toggle
                    key={r.key}
                    label={r.label(t, sc)}
                    checked={!off}
                    onChange={() => {
                      haptic.pick();
                      onPages({ ...pages, hidden_rails: off ? pages.hidden_rails.filter((k) => k !== tok) : [...pages.hidden_rails, tok] });
                    }}
                  />
                );
              })}
            </Group>
          </Section>
        );
      })}
    </>
  );
}

/** عنوانُ المجموعة بشارة بلس لغير المشترك — `Group` يأخذ نصّاً، والشارةُ تحتاج صفّاً */
function Section({ label, hint, plus, children }: { label: string; hint?: string; plus?: boolean; children: React.ReactNode }) {
  return (
    <View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 4, marginBottom: hint ? 2 : 6 }}>
        <Text size={12} weight="600" muted>{label}</Text>
        {plus ? <StatusPill label="PLUS" /> : null}
      </View>
      {hint ? <Text size={12} muted style={{ paddingHorizontal: 4, marginBottom: 8, lineHeight: 17 }}>{hint}</Text> : null}
      {children}
    </View>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  const { tokens } = useApp();
  return <View style={{ borderRadius: radius.card, backgroundColor: tokens.surface, paddingHorizontal: 8, paddingVertical: 4 }}>{children}</View>;
}


/** خانةُ حجم الملصق — ملصقاتٌ بحجمها الحقيقيّ نسبةً، فالفرقُ يُرى قبل أن يُختار */
function PosterTile({ size, label, active, onPress }: { size: Density; label: string; active: boolean; onPress: () => void }) {
  const { tokens } = useApp();
  const shape = size === "compact" ? { n: 4, w: 13 } : size === "comfortable" ? { n: 3, w: 18 } : { n: 2, w: 25 };
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: active }}
      accessibilityLabel={label}
      style={({ pressed }) => ({
        flex: 1,
        borderRadius: radius.md,
        borderWidth: 1.5,
        borderColor: active ? tokens.accent : tokens.border,
        backgroundColor: active ? tokens.accent + "1A" : tokens.surface,
        paddingVertical: 12,
        alignItems: "center",
        gap: 8,
        opacity: pressed ? 0.75 : 1,
      })}
    >
      <View style={{ flexDirection: "row", gap: 3, height: 40, alignItems: "flex-end" }}>
        {Array.from({ length: shape.n }).map((_, i) => (
          <View key={i} style={{ width: shape.w, height: shape.w * 1.5, borderRadius: 3, backgroundColor: active ? tokens.accent : tokens.surface2 }} />
        ))}
      </View>
      <Text size={13} weight={active ? "700" : "600"} color={active ? tokens.accent : tokens.fg}>{label}</Text>
    </Pressable>
  );
}

/**
 * 🆕 T762 — ملصقاتُ المعاينة من كاش الرئيسيّة (`HOME_KEY`) بلا نداء: صفوفُ الملصقات من «للمشاهدة» ومسلسلاتك وأفلامك والقادم
 * (بلا تكرار)، و«أكمل المشاهدة» بخلفيّاتها كبطاقاتها، والأسبوعُ بأوّل عملٍ في كلِّ يوم. ما غاب يبقى مستطيلاً.
 */
function previewArt(h: HomePayload): PreviewArt {
  const s = h.sections;
  const p = (path: string | null | undefined) => (path ? posterFor(path, 58) : null);
  const seen = new Set<string>();
  const posters: string[] = [];
  for (const c of [...(s?.towatch?.items ?? []), ...(s?.shows?.items ?? []), ...(s?.movies?.items ?? []), ...(s?.upcoming ?? [])]) {
    const u = p(c.poster_path);
    if (u && !seen.has(u)) {
      seen.add(u);
      posters.push(u);
    }
    if (posters.length >= 12) break;
  }
  const cards = s?.continue ?? [];
  const cont = cards
    .map((c) => (c.type === "show" ? (c.backdrop_path ? backdropUrl(c.backdrop_path, "w300") : p(c.poster_path)) : p(c.next?.poster_path)))
    .filter((u): u is string => !!u)
    .slice(0, 3);
  const contPosters = cards
    .map((c) => p(c.type === "show" ? c.poster_path : c.next?.poster_path))
    .filter((u): u is string => !!u)
    .slice(0, 3);
  const days = s?.week?.days ?? [];
  const entries = s?.week?.entries ?? [];
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = days[i];
    const e = d ? entries.find((x) => x.date === d.date && x.poster_path) : undefined;
    return e ? p(e.poster_path) : null;
  });
  return { posters, cont, contPosters, week };
}
