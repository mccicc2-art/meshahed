import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PAGE_PAD, useLayout } from "../layout";
import { I18nManager, Platform, Pressable, View, useWindowDimensions } from "react-native";
import { useRouter } from "expo-router";
import { Gesture, GestureDetector, ScrollView as GHScrollView } from "react-native-gesture-handler";
import Reanimated, { measure, useAnimatedRef, useAnimatedStyle, useSharedValue, withSpring, type SharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useApp } from "../state";
import { Button, Text } from "../ui";
import { Icon } from "../icons";
import { haptic } from "../haptics";
import { radius } from "../theme";
import type { ToastHostRef } from "../HoldHost";
import { Sheet } from "../library/Sheet";
import { SettingsScreen, Group, Row, RowsSkeleton, Toggle, OptionRow, OptionList, PageSectionTitle } from "../settings/ui";
import { messageOf } from "../settings/api";
import { DeviceLabel, DeviceMark, PlatformMark } from "./DeviceMark";
import { UnlinkSheet } from "./UnlinkSheet";
import { linkedSlots as slotsOfAll, Orbit, OrbitHint, physLeft, slotPoints, slotsOf, type Slot } from "./Orbit";
import { SyncCard } from "./SyncCard";
import { AddedSheet } from "./added";
import { useAllAdded } from "./hub";
import { canLinkNetflix, canLinkNow, deviceName, linksWrite, platformName, platformsHidden, useLinks } from "./api";
import { requestNetflixSync } from "./netflix/NetflixSyncHost";
import { requestOsnSync } from "./osn/OsnSyncHost";
import { requestShahidSync } from "./shahid/ShahidSyncHost";
import { requestPrimeSync } from "./prime/PrimeSyncHost";
import { requestAtvSync } from "./appletv/AtvSyncHost";
import { requestDisSync } from "./disney/DisSyncHost";
import { requestCrSync } from "./crunchyroll/CrSyncHost";
import { mark } from "../perfMarks";
import { PLATFORM_KINDS, isPlatformKind } from "@/core/deviceLinks";
import { DEVICE_KINDS } from "@/core/deviceLinks";
import type { DeviceKind, DeviceLinksState, PlatformKind } from "@/core/contracts/deviceLinks";

/**
 * ====== 🆕 «الربط» — مدارُ الأجهزة (خطّةُ Loopz+ v2، المرحلة ٠؛ أحمد ٥ نوفمبر «اعتمدها» ثمّ «نفذ») ======
 *
 * 🔑 **مدارٌ واحدٌ يُعدّ**: المجانيُّ جهازٌ واحدٌ من «من أجهزتك»، وبلس خمسة. المربوطُ في المدار بخطٍّ إلى القلب، وما لم يُربط
 * في الصفّ تحته — **يُسحب إلى المدار** (أو يُضغط) فتُفتح صفحتُه وخطواتُه. والضغطُ المطوَّل على مربوط: «افتح صفحته · فك الربط».
 * - المجانيُّ وخانتُه ممتلئة: الصفُّ يخفت بـ«خانتك ممتلئة»، والسحبُ أو الخانةُ المقفلةُ يفتحان «اربط أجهزتك».
 * - منصّاتُ البثّ (هجرة ٢٦٥) بربطها الأصليّ داخل التطبيق — لا Younify (أُلغي ١٥ نوفمبر): الصفحةُ تعِد بما يُربط فعلاً فقط.
 * - «مع Loopz+»: «سجّل بلا سؤال» (مفعّلٌ للمشترك من البداية). 🆕 T621 (أحمد ٢٨ نوفمبر «٤أ»): «استورد تاريخك من Plex» خرج من
 *   هنا إلى صفحة Plex وحدها (`DeviceScreens` → `PlusGroup`) — هنا كان يراه من لا Plex عنده ولا يدري لِمَ هو منفصل.
 * - 🆕 T621 («٢أ»): **منصّاتُ البثّ تُسحب إلى المدار كالتطبيقات**، وورقةُ الخانة الفارغة «أضف إلى المدار» قسمان.
 * - **النزولُ لا يحذف**: ما زاد موقوف، وبطاقةُ «اختر ما يبقى» تفتح ورقتَها.
 * ⚠️ قبل الهجرة (`ready: false`) تُعرض الشاشتان القديمتان كما كانتا — لا مدارَ بلا عدّ.
 */
const LIST_TILE = 56;
/** 🆕 T621 («١أ») — أدنى عرضٍ لخانة الصفّ (الشارةُ وهامشُها): الصفُّ يُقسَم على عددٍ يترك نصفَ خانةٍ ظاهراً على الحافّة */
const SLOT_MIN = LIST_TILE + 16;
/** ما يُسحب إلى المدار: التطبيقاتُ ثمّ المنصّات — رقمُه في هذه القائمة رقمُ شبحه على خيط الواجهة */
type DragKind = DeviceKind | PlatformKind;
const DRAG_KINDS: readonly DragKind[] = [...DEVICE_KINDS, ...PLATFORM_KINDS];
/** 🆕 الشبحُ أكبرُ من شارته بربع، ويطفو فوق الإصبع بمقدار ما يُرى (أحمد ٦ نوفمبر «خل التطبيق يطلع معي بشكل واضح») */
const GHOST = 70;
const LIFT = 46;

type Rect = { x: number; y: number; w: number; h: number };

export function LinksScreen() {
  const { t, tokens, me } = useApp();
  /* 🆕 T869 — المخفيّةُ عن الربط الجديد لهذا العضو (كرنشي رول للإدارة وحدها) */
  const admin = !!me?.admin;
  const hidden = useMemo(() => platformsHidden(admin), [admin]);
  const router = useRouter();
  const { width } = useWindowDimensions();
  /* 🆕 T753 — الآيباد (r15-links-P/L المعتمدة): المدارُ أكبر (نصفُ قطره ١٥٠ — `Orbit`)، وبالعرض صفٌّ: المدارُ وعدّادُه في عمود
     والأجهزةُ والمنصّاتُ و«مع Loopz+» في الآخر. العرضُ يُقاس من الصفحة نفسِها (قد تكون لوحةَ الإعدادات بجانب القائمة) */
  const lay = useLayout();
  const [boxW, setBoxW] = useState<number | null>(null);
  const contentW = boxW ?? width - PAGE_PAD * 2;
  /* 🆕 T778 (استوديو الآيباد «ج» بلوحاتٍ سوداء، ٥ ديسمبر) — الآيبادُ لوحات: الرأسُ لوحةٌ بعرض الصفحة فيها المدارُ والعدد (بالعرض جنباً
     إلى جنب، وبالطول المدارُ فوق)، ثمّ «مشغّلات وخوادم» و«منصات البث» لوحتان متجاورتان، ثمّ «التسجيل التلقائي». كانت عموداً ضيّقاً
     بجانب المدار ونصفُ الشاشة فارغ. اللوحةُ سوداءُ بإطارٍ رماديٍّ رفيع كمنشورات المجتمع، والحشوةُ ٢٢ */
  const row = lay.tier === "tabletLandscape" && contentW >= 760;
  const PANEL_PAD = 22;
  const orbitW = !lay.tablet ? width - 32 : row ? Math.min(620, Math.floor((contentW - PANEL_PAD * 2) * 0.48)) : Math.min(contentW - PANEL_PAD * 2, 620);
  /* عرضُ صفوف الأجهزة: الجوّالُ كما كان (الشاشةُ ناقص الحاشية)، والآيبادُ نصفُ الصفحة ناقصَ حشوة اللوحة */
  const cw = !lay.tablet ? width - 32 : Math.floor((contentW - 16) / 2) - PANEL_PAD * 2;
  /* الشارةُ تحت المدار بحجم شارة المدار (T621): ٧٢ على الآيباد */
  const TILE = lay.tablet ? 72 : LIST_TILE;
  const toast = useRef<ToastHostRef>(null);
  const q = useLinks();
  const d = q.data;
  /* 🆕 المهمّة ٦٧٤ (فحصُ السلاسة) — `links.open`: من تركيب الصفحة إلى أوّل رسمٍ بحالها. `cached` ١ = الحالُ كانت حاضرةً (الملفُّ
     المحفوظ أو مزامنةٌ سبقت) · ٠ = انتظرت الشبكة. الصفحةُ لم تكن مقيسةً قطّ — وهي من مواضع البطء التي ذُكرت */
  const openMark = useRef<{ t0: number; cached: 0 | 1 } | null>({ t0: Date.now(), cached: q.data ? 1 : 0 });
  useEffect(() => {
    const m = openMark.current;
    if (!m || !d) return;
    openMark.current = null;
    mark("links.open", Date.now() - m.t0, { cached: m.cached });
  }, [d]);
  const [hold, setHold] = useState<DeviceKind | null>(null);
  /* 🆕 هجرة ٢٦٥ — الضغطُ المطوَّل على منصّةٍ في المدار */
  const [holdP, setHoldP] = useState<PlatformKind | null>(null);
  const [confirm, setConfirm] = useState<DeviceKind | null>(null);
  const [keepOpen, setKeepOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const say = (e: unknown) => toast.current?.say(messageOf(e, t as unknown as Record<string, unknown>, t.apiInternal));

  const open = useCallback((section: string) => router.push({ pathname: "/settings/[section]", params: { section } }), [router]);
  const intro = useCallback(() => open("link-intro"), [open]);
  /* البابُ الواحدُ للربط: خانةٌ أو استبدال ⇐ صفحةُ الجهاز وخطواتُه · لا خانة ⇐ «اربط أجهزتك» */
  const link = useCallback(
    (kind: DeviceKind) => {
      if (!d) return;
      haptic.pick();
      if (canLinkNow(d, kind)) open(kind);
      else intro();
    },
    [d, open, intro],
  );

  /* ───── السحب إلى المدار: شبحُ الشارة يتبع الإصبع فوق الصفحة، والإفلاتُ داخل المدار يربط ───── */
  /* المدارُ يُقاس لحظةَ يبدأ السحب (على خيط الواجهة) لا عند الرسم: الصفحةُ تتمرّر فيتبدّل مكانُه */
  const orbitRef = useAnimatedRef<Reanimated.View>();
  const orbitRect = useSharedValue<Rect>({ x: 0, y: 0, w: 0, h: 0 });
  const gx = useSharedValue(0);
  const gy = useSharedValue(0);
  /* 🆕 الشبحُ مرسومٌ من البداية لكلِّ جهاز، وما يُسحب يظهر بقيمةٍ على خيط الواجهة — لا ينتظر رسمَ React (كان يتأخّر لحظة) */
  const dragK = useSharedValue(-1);
  const lift = useSharedValue(0.8);
  /* مراكزُ الخانات الفارغة (فيزيائيّةً داخل المدار) — أقربُها إلى الإصبع يضيء «أفلت هنا» */
  const empties = useSharedValue<{ i: number; x: number; y: number }[]>([]);
  const hotS = useSharedValue(-1);
  const [ghost, setGhost] = useState<DragKind | null>(null);
  const [hot, setHot] = useState(false);
  const [hotSlot, setHotSlot] = useState<number | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  /* 🆕 T655 — «+N» في المدار الفائض يفتح كلَّ المربوط */
  const [allOpen, setAllOpen] = useState(false);
  useEffect(() => {
    if (!d?.ready) return;
    const slots = slotsOf(d, orbitW, hidden);
    const pts = slotPoints(slots.length, orbitW);
    empties.value = slots.flatMap((s, i) => (s.type === "empty" ? [{ i, x: pts[i].x, y: pts[i].y }] : []));
  }, [d, orbitW, empties, hidden]);
  /* الإيماءاتُ تُبنى مرّةً لكلِّ جهاز، والإفلاتُ يقرأ أحدثَ حالٍ من المرجع — لا الحالَ يومَ بُنيت */
  /* الإفلاتُ يسلك بابَ الضغطة نفسَه: موقوفٌ ⇐ «اختر ما يبقى»، وإلّا بابُ الربط (مراجعةُ آيفون: كان الإفلاتُ يفتح صفحةَ الموقوف) */
  const linkRef = useRef<(k: DeviceKind) => void>(link);
  linkRef.current = (k: DeviceKind) => {
    if (d?.devices.find((x) => x.kind === k)?.stopped) setKeepOpen(true);
    else link(k);
  };
  /* بابُ المنصّة يُعرَّف بعد قراءة الحال (تحت) — والإفلاتُ يقرؤه من هنا */
  const platformRef = useRef<(k: PlatformKind) => void>(() => undefined);
  const drop = useCallback((kind: DragKind, inside: boolean) => {
    setGhost(null);
    setHot(false);
    setHotSlot(null);
    if (!inside) return;
    if (isPlatformKind(kind)) platformRef.current(kind);
    else linkRef.current(kind);
  }, []);
  const lifted = useCallback((kind: DragKind) => {
    haptic.pick();
    setGhost(kind);
  }, []);
  const pans = useRef(new Map<DragKind, ReturnType<typeof Gesture.Pan>>()).current;
  const panFor = (kind: DragKind) => {
    const hit = pans.get(kind);
    if (hit) return hit;
    /*
     * 🆕 **اضغط مطوّلاً ثمّ اسحب** (أحمد ٦ نوفمبر بتسجيل: «مره يسحب ومره لا»): كان السحبُ يبدأ بأوّل ١٢ نقطةً عموديّة — وهي
     * حركةُ تمرير الصفحة نفسُها، فأيُّهما التقطها أوّلاً فاز. الآن لا يبدأ إلا بعد ربع ثانيةٍ ثابتة (اهتزازٌ يؤكّد الالتقاط)، وأيُّ
     * حركةٍ قبلها تُفشله فيأخذها التمرير — كترتيب تطبيقات الشاشة الرئيسيّة. والضغطةُ القصيرة تبقى تفتح صفحةَ الجهاز.
     */
    const idx = DRAG_KINDS.indexOf(kind);
    const inOrbit = (x: number, y: number) => {
      "worklet";
      const r = orbitRect.value;
      return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
    };
    const g = Gesture.Pan()
      .activateAfterLongPress(250)
      .onStart((e) => {
        const m = measure(orbitRef);
        if (m) orbitRect.value = { x: m.pageX, y: m.pageY, w: m.width, h: m.height };
        gx.value = e.absoluteX;
        gy.value = e.absoluteY;
        dragK.value = idx;
        lift.value = 0.8;
        lift.value = withSpring(1, { damping: 14, stiffness: 260 });
        hotS.value = -2;
        scheduleOnRN(lifted, kind);
      })
      .onUpdate((e) => {
        gx.value = e.absoluteX;
        gy.value = e.absoluteY;
        const inside = inOrbit(e.absoluteX, e.absoluteY);
        /* أقربُ خانةٍ فارغةٍ إلى الشبح (لا الإصبع — الشبحُ فوقه) داخل المدار */
        let best = -1;
        if (inside) {
          const r = orbitRect.value;
          const px = e.absoluteX - r.x;
          const py = e.absoluteY - LIFT - r.y;
          let bd = Infinity;
          for (const p of empties.value) {
            const dd = (p.x - px) * (p.x - px) + (p.y - py) * (p.y - py);
            if (dd < bd) {
              bd = dd;
              best = p.i;
            }
          }
        }
        /* يُرسل إلى React حين يتبدّل الحالُ وحده — لا في كلِّ إطار */
        const code = inside ? best + 1 : -1;
        if (code !== hotS.value) {
          hotS.value = code;
          scheduleOnRN(setHotSlot, best < 0 ? null : best);
          scheduleOnRN(setHot, inside);
        }
      })
      .onFinalize((e, ok) => {
        const inside = ok && dragK.value === idx && inOrbit(e.absoluteX, e.absoluteY);
        dragK.value = -1;
        hotS.value = -1;
        scheduleOnRN(drop, kind, inside);
      });
    pans.set(kind, g);
    return g;
  };

  const revoke = async (kind: DeviceKind) => {
    try {
      await linksWrite({ action: "revoke", kind });
      setConfirm(null);
      toast.current?.say(t.linksUnlinked(deviceName(kind)), undefined, undefined, "success");
    } catch (e) {
      say(e);
    }
  };
  const revokeLegacy = async () => {
    setBusy(true);
    try {
      await linksWrite({ action: "revoke_legacy" });
      toast.current?.say(t.stremioRevoked, undefined, undefined, "success");
    } catch (e) {
      say(e);
    } finally {
      setBusy(false);
    }
  };
  const setAuto = async (value: boolean) => {
    try {
      haptic.pick();
      await linksWrite({ action: "auto_mark", value });
    } catch (e) {
      say(e);
    }
  };

  /* صفُّ «من تطبيقاتك» يبدأ من جهة القراءة في الآيفون بالعربيّ (T625) — الخطّافاتُ قبل الرجوع المبكّر */
  const devRow = useRef<React.ElementRef<typeof GHScrollView>>(null);
  const devPinned = useRef(false);
  const rtlIos = Platform.OS === "ios" && I18nManager.isRTL;
  /* مرجعٌ ثابت: مرجعٌ مكتوبٌ في الرسم يتبدّل كلَّ رسمٍ فيُنادى بـnull ثمّ بالصفّ فيُرفع التثبيتُ ويقفز الصفُّ (مراجعةُ آيفون) —
     وnull هنا تعني أنّ الصفَّ نُزع فعلاً، فتركيبُه التالي يُثبَّت من جديد */
  const devRef = useCallback((r: React.ElementRef<typeof GHScrollView> | null) => {
    devRow.current = r;
    if (!r) devPinned.current = false;
  }, []);
  const pinDevStart = useCallback((w: number) => {
    if (devPinned.current || w <= 0) return;
    devPinned.current = true;
    devRow.current?.scrollToEnd({ animated: false });
  }, []);

  /* 🆕 T758 — حالُ المنصّات لبطاقة المزامنة وعلامات المدار، وما أُضيف منها لورقة «أُضيف إلى مكتبتك» (يُجلب حين تقول البطاقةُ
     «أُضيفت…» أو تُفتح الورقة — لا في كلِّ فتحٍ للصفحة) */
  const [health, setHealth] = useState<{ alerts: PlatformKind[]; linked: PlatformKind[]; done: boolean }>({ alerts: [], linked: [], done: false });
  const [addedOpen, setAddedOpen] = useState(false);
  const addedRows = useAllAdded((p) => health.linked.includes(p) && (addedOpen || health.done));
  /* بابُ المنصّة من البطاقة: «سجّل الدخول» و«اختر ملفك» يفتحان صفحتَها على نافذة الدخول مباشرة */
  const openPlatform = useCallback((p: PlatformKind, act?: "relogin" | "profile") => router.push({ pathname: "/settings/[section]", params: act ? { section: p, act } : { section: p } }), [router]);

  if (!d && !q.isError) {
    return (
      <SettingsScreen title={t.linksTitle} toast={toast}>
        <RowsSkeleton rows={4} />
      </SettingsScreen>
    );
  }
  /* قبل الهجرة، أو الخادمُ لم يصله هذا الباب بعد (تحديثُ الهواء قبل نشر الويب) أو فشل: الشاشتان كما كانتا، و«حاول مجدداً» */
  if (!d || !d.ready) {
    return (
      <SettingsScreen title={t.linksTitle} toast={toast}>
        <Group>
          <Row icon="link" title={t.stremioScreenTitle} onPress={() => open("stremio")} />
          <Row icon="tv" title={t.homeServersTitle} subtitle="Plex · Jellyfin · Emby · Kodi" onPress={() => open("home-servers")} />
        </Group>
        {q.isError ? <Button label={t.errorRetry} variant="ghost" onPress={() => void q.refetch()} /> : null}
      </SettingsScreen>
    );
  }

  const free = d.tier === "free";
  const full = d.limit != null && d.used >= d.limit;
  /* 🆕 المهمّة ٥٥٧ — منصّاتُ البثّ غيرُ المربوطة (نتفليكس · OSN+)، والموقوفةُ معها بعلامتها */
  const platformsOff = PLATFORM_KINDS.filter((k) => {
    const p = d.platforms?.find((x) => x.platform === k);
    /* 🆕 T657 — المخفيّةُ لا تُعرض للربط الجديد؛ والموقوفةُ منها تبقى هنا، فهي بابُها الوحيد إلى «اختر ما يبقى» (المراجعة) */
    return p ? p.stopped : !hidden.includes(k);
  });
  const platformStopped = (k: PlatformKind) => !!d.platforms?.find((x) => x.platform === k)?.stopped;
  /* بابُ المنصّة الواحد — ضغطُها وإفلاتُها في المدار واختيارُها من الورقة: موقوفةٌ ⇐ «اختر ما يبقى» · مسموحةٌ ⇐ صفحتُها · وإلّا «اربط أجهزتك» */
  const linkPlatform = (k: PlatformKind) => {
    haptic.pick();
    if (platformStopped(k)) setKeepOpen(true);
    else if (canLinkNetflix(d, k)) open(k);
    else intro();
  };
  platformRef.current = linkPlatform;
  const unlinked = DEVICE_KINDS.filter((k) => !d.devices.find((x) => x.kind === k)?.linked || d.devices.find((x) => x.kind === k)?.stopped);
  /* «١أ» — الصفُّ يمتدّ إلى حافّة الشاشة (كصفوف الرقاقات المتمرّرة) ويبدأ محاذياً للصفحة. إن فاض بعرضه الطبيعيّ (الشارةُ وهامشُها
     وفراغُ ١٤): كم خانةً تُرى كاملةً، ثمّ تُقسم المسافةُ على عددها ونصف فتظهر التاليةُ نصفاً عند حافّة الشاشة ويُفهم أنّ الصفَّ يتمرّر */
  const rowW = cw + 12;
  const peek = !lay.tablet && 8 + unlinked.length * (LIST_TILE + 8) + (unlinked.length - 1) * 14 > cw;
  const fit = Math.max(1, Math.floor((cw - 4) / SLOT_MIN));
  /* الرابطُ القديمُ قبل أوّل إرسالٍ لا يُختار في الورقة (لا جهازَ معروفاً له) — صفُّه تحت «من أجهزتك» يفكّه */
  const stopped = d.devices.filter((x) => x.stopped).length;
  /* 🆕 الخانةُ الفارغةُ تفتح «أضف جهازاً» فيختار العضو (أحمد ٦ نوفمبر: «لا تقترح بلكس») — كانت تفتح أوّلَ ما لم يُربط */
  const onSlot = (s: Slot) => {
    if (s.type === "device") return open(s.kind);
    if (s.type === "platform") return open(s.platform);
    if (s.type === "locked") return intro();
    haptic.pick();
    if (s.type === "more") return setAllOpen(true);
    setAddOpen(true);
  };
  const pickDevice = (k: DeviceKind) => {
    setAddOpen(false);
    if (d.devices.find((x) => x.kind === k)?.stopped) setKeepOpen(true);
    else link(k);
  };

  /* ───── القطع الواحدة: الجوالُ يرتّبها كما كان، والآيبادُ في لوحات (T778) ───── */
  const orbitEl = (
    <Reanimated.View ref={orbitRef} collapsable={false} style={lay.tablet ? { alignSelf: "center" } : undefined}>
      <Orbit d={d} width={orbitW} onSlot={onSlot} onHold={(k) => { haptic.pick(); setHold(k); }} onHoldPlatform={(p) => { haptic.pick(); setHoldP(p); }} hot={hot} hotSlot={hotSlot} alerts={health.alerts} />
    </Reanimated.View>
  );
  const drag = unlinked.length + platformsOff.length > 0 && !full;
  const syncEl = <SyncCard d={d} onOpen={openPlatform} onAdded={() => setAddedOpen(true)} onHealth={setHealth} />;
  const keepEl =
    stopped > 0 ? (
      <Group>
        <Row icon="pause" title={t.keepCard(stopped)} subtitle={d.limit != null ? t.keepSub(d.limit) : undefined} onPress={() => setKeepOpen(true)} />
      </Group>
    ) : null;
  const deviceTile = (k: DeviceKind, w: number) => {
    const info = d.devices.find((x) => x.kind === k);
    const paused = !!info?.stopped;
    const dim = free && full && !paused;
    /* ما يُسحب الآن يبقى مكانُه إطاراً باهتاً — الشبحُ في يدك */
    const away = ghost === k;
    return (
      <GestureDetector key={k} gesture={panFor(k)}>
        <Pressable
          onPress={() => (paused ? setKeepOpen(true) : link(k))}
          accessibilityRole="button"
          accessibilityLabel={paused ? `${deviceName(k)}، ${t.linksStopped}` : t.linksLinkAction(deviceName(k))}
          style={{ width: w, alignItems: "center", opacity: away ? 0.3 : dim ? 0.45 : 1 }}
        >
          <View>
            <DeviceMark kind={k} size={TILE} state={paused ? "paused" : "idle"} />
            {dim ? (
              <View style={{ position: "absolute", top: -4, end: -4, width: 20, height: 20, borderRadius: 10, backgroundColor: tokens.surface2, alignItems: "center", justifyContent: "center" }}>
                <Icon fixed name="lock" size={11} color={tokens.muted} />
              </View>
            ) : null}
          </View>
          <DeviceLabel name={deviceName(k)} muted={dim} />
          {paused ? <Text size={10} muted>{t.linksStopped}</Text> : null}
        </Pressable>
      </GestureDetector>
    );
  };
  const platformTile = (k: PlatformKind) => (
    /* «٢أ» — الإيماءةُ نفسُها: ضغطٌ مطوَّلٌ ثمّ سحبٌ إلى المدار، والضغطةُ القصيرةُ تفتح صفحتَها كما كانت */
    <GestureDetector key={k} gesture={panFor(k)}>
      <Pressable
        onPress={() => linkPlatform(k)}
        accessibilityRole="button"
        accessibilityLabel={t.linksLinkAction(platformName(k, t))}
        style={{ width: TILE + 8, alignItems: "center", opacity: ghost === k ? 0.3 : 1 }}
      >
        <View>
          <PlatformMark platform={k} size={TILE} state={platformStopped(k) ? "paused" : "idle"} />
        </View>
        {/* 🆕 T758 — بلا اسمٍ تحتها: الخانةُ تكتب اسمَ المنصّة (Disney+ · شاهد) فتكرّر، وانقطع «Prime Vi…». القارئُ الآليُّ يسمعه */}
        {platformStopped(k) ? <Text size={10} muted style={{ marginTop: 6 }}>{t.linksStopped}</Text> : null}
      </Pressable>
    </GestureDetector>
  );
  const devicesTitle = <PageSectionTitle title={t.linksDevices} sub={free && full && unlinked.length ? t.linksSlotFull : t.linksDevicesSub} />;
  const legacyEl = d.pending_legacy ? (
    <Group>
      <Row icon="tv" title={t.linksPendingLegacy} subtitle={t.linksPendingLegacySub} />
      <Row icon="trash" title={t.linksUnlink} danger busy={busy} onPress={() => void revokeLegacy()} />
    </Group>
  ) : null;
  const freeEl = free ? (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, borderRadius: radius.card, borderWidth: 1, borderColor: tokens.accent + "59", backgroundColor: tokens.accent + "14", padding: 14 }}>
      <Text size={13} weight="600" style={{ flex: 1, lineHeight: 20 }}>{t.linksFreeCard}</Text>
      <Button size="sm" label={t.linksLearnMore} onPress={intro} />
    </View>
  ) : null;
  /* ───── التسجيلُ التلقائيّ — 🆕 T758 (أحمد ٤ ديسمبر): تحت منصّات البثّ، بلا عنوان «مع Loopz Plus» ولا وسم؛ المجّانيُّ يرى قفلَه كما كان ───── */
  const autoEl = (
    <Group>
      {free ? (
        <Row icon="repeat" title={t.autoMarkTitle} subtitle={t.autoMarkSub} onPress={intro} trailing={<PlusLock />} />
      ) : (
        <Toggle icon="repeat" label={t.autoMarkTitle} hint={t.autoMarkSub} checked={d.auto_mark} onChange={() => void setAuto(!d.auto_mark)} />
      )}
    </Group>
  );

  /* الجوالُ كما كان حرفاً: المدارُ وسطرُه وبطاقةُ المزامنة، ثمّ «مشغّلات وخوادم» صفّاً يتمرّر، ثمّ المنصّات، ثمّ التسجيلُ التلقائيّ */
  const phoneBody = (
    <View onLayout={(e) => setBoxW(Math.round(e.nativeEvent.layout.width))} style={{ gap: 16 }}>
      {/* ───── المدار والعدّاد ───── */}
      {orbitEl}
      {/* 🆕 T758 — سطرُ المدار ثمّ بطاقةُ المزامنة، بينهما ١٠ (أحمد: «هوامش الصفحة تكون موزونة») */}
      <View style={{ gap: 10 }}>
        <OrbitHint d={d} drag={drag} />
        {syncEl}
      </View>
      {keepEl}
      {/* 🆕 T758 — ٢٤ بين الأقسام و١٠ بين العنوان ومحتواه؛ «مجاناً» حُذفت، وإرشادُ السحب صار سطراً واحداً تحت المدار */}
      <View style={{ gap: 24, marginTop: 8 }}>
        {/* ───── مشغّلات وخوادم ───── */}
        <View style={{ gap: 10 }}>
          {devicesTitle}
          {unlinked.length ? (
            /* 🆕 T625 (تسجيلُ أحمد ٢٨ نوفمبر: «المفروض تبدأ من اليمين») — في الآيفون بالعربيّ كان الصفُّ يفتح من آخره (Kodi يساراً
               وStremio مقصوصٌ يميناً): Fabric يقلب الصفَّ فتصير بدايتُه المرئيّةُ «نهايتَه» في إحداثيّات JS — فيُثبَّت عليها مرّةً
               لكلِّ تركيب كصفوف الرئيسيّة (D-1459). و`flexGrow` يبدأ الصفَّ القصيرَ من جهة القراءة (T543) */
            <GHScrollView
              ref={devRef}
              onContentSizeChange={rtlIos ? pinDevStart : undefined}
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ marginHorizontal: -16 }}
              contentContainerStyle={{ flexGrow: 1, gap: peek ? 0 : 14, paddingHorizontal: 20, paddingVertical: 4 }}
            >
              {unlinked.map((k) => deviceTile(k, peek ? rowW / (fit + 0.5) : LIST_TILE + 8))}
            </GHScrollView>
          ) : null}
          {legacyEl}
          {freeEl}
        </View>

        {/* ───── 🆕 منصّاتُ البثّ (هجرة ٢٦٥) — المربوطةُ في المدار، وغيرُها هنا. 🆕 T551 — للجميع في خاناتهم: بلا قفلٍ ولا بهتان ───── */}
        {platformsOff.length ? (
          <View style={{ gap: 10 }}>
            <PageSectionTitle title={t.nfxSection} sub={t.nfxSectionSub} />
            {/* المسافةُ ١٤ كصفّ المشغّلات حين تتّسع، وتضيق حتى ٦ كي لا تخرج الخامسةُ عن الشاشة (خمسُ منصّاتٍ على آيفون ٣٧٥ = ٣٣٥ نقطة) */}
            <View style={{ flexDirection: "row", gap: Math.max(6, Math.min(14, Math.floor((cw - 8 - platformsOff.length * (LIST_TILE + 8)) / Math.max(1, platformsOff.length - 1)))), paddingHorizontal: 4 }}>
              {platformsOff.map(platformTile)}
            </View>
          </View>
        ) : null}

        {autoEl}
      </View>
    </View>
  );

  /* ───── الآيباد — «ج»: لوحةُ الرأس (المدارُ والعدد) · لوحتا الأجهزة والمنصّات · التسجيلُ التلقائيّ ───── */
  const panel = { borderRadius: 24, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.bg, padding: PANEL_PAD } as const;
  const counter = d.limit == null ? t.linksCounterGold(d.used) : d.tier === "free" ? t.linksCounterFree(d.used) : t.linksCounterPlus(d.used, d.limit);
  /* العددُ في أوّل الجملة بالعربيّ والإنجليزيّ («٠ من ١ …» · «0 of 1 …») — يُكبَّر وحده والباقي بجانبه */
  const lead = String(d.used);
  /* نصّان متجاوران لا نصٌّ داخل نصّ: `Text` لا يضع خطَّ التطبيق على نصٍّ أبناؤه مصفوفة (مراجعةُ الوكيل) */
  const head = counter.startsWith(lead) ? (
    <View style={{ flexDirection: "row", alignItems: "baseline", flexWrap: "wrap", columnGap: 8, justifyContent: row ? undefined : "center" }}>
      <Text size={30} weight="800">{lead}</Text>
      <Text size={20} weight="800" muted>{counter.slice(lead.length).trim()}</Text>
    </View>
  ) : (
    <Text size={20} weight="800" style={{ textAlign: row ? undefined : "center" }}>{counter}</Text>
  );
  const info = (
    <View style={row ? { flex: 1, minWidth: 0, gap: 14 } : { alignSelf: "stretch", gap: 14 }}>
      {head}
      {drag ? <Text size={13} muted style={{ textAlign: row ? undefined : "center", lineHeight: 20 }}>{t.linksOrbitHint}</Text> : null}
      {freeEl}
      {syncEl}
      {keepEl}
    </View>
  );
  const wrapRow = { flexDirection: "row" as const, flexWrap: "wrap" as const, justifyContent: "center" as const, columnGap: row ? 14 : 22, rowGap: 16 };
  const tabletBody = (
    <View onLayout={(e) => setBoxW(Math.round(e.nativeEvent.layout.width))} style={{ gap: 16 }}>
      <View style={[panel, row ? { flexDirection: "row", alignItems: "center", gap: 32, paddingHorizontal: 32 } : { alignItems: "center", gap: 18 }]}>
        {orbitEl}
        {info}
      </View>
      <View style={{ flexDirection: "row", alignItems: "stretch", gap: 16 }}>
        {/* كلُّ الأجهزة مربوطةٌ ولا رابطَ قديم: لا لوحةَ بعنوانٍ وحده — المنصّاتُ تأخذ العرضَ كلَّه */}
        {unlinked.length || d.pending_legacy ? (
          <View style={[panel, { flex: 1, minWidth: 0, gap: 18 }]}>
            {devicesTitle}
            {unlinked.length ? <View style={wrapRow}>{unlinked.map((k) => deviceTile(k, TILE + 8))}</View> : null}
            {legacyEl}
          </View>
        ) : null}
        {platformsOff.length ? (
          <View style={[panel, { flex: 1, minWidth: 0, gap: 18 }]}>
            <PageSectionTitle title={t.nfxSection} sub={t.nfxSectionSub} />
            <View style={[wrapRow, { flex: 1, alignContent: "center" }]}>{platformsOff.map(platformTile)}</View>
          </View>
        ) : null}
      </View>
      {autoEl}
    </View>
  );

  return (
    <SettingsScreen
      title={t.linksTitle}
      toast={toast}
      wide
      gestures={{ locked: !!ghost }}
      overlay={
        <>
          {[...unlinked, ...platformsOff].map((k) => (
            <Ghost key={k} kind={k} idx={DRAG_KINDS.indexOf(k)} dragK={dragK} gx={gx} gy={gy} lift={lift} size={lay.tablet ? 90 : GHOST} />
          ))}
          {addOpen ? (
            <AddSheet
              kinds={unlinked}
              platforms={platformsOff}
              d={d}
              onClose={() => setAddOpen(false)}
              onPick={pickDevice}
              onPickPlatform={(k) => {
                setAddOpen(false);
                linkPlatform(k);
              }}
            />
          ) : null}
          {holdP ? (
            <PlatformHoldSheet
              platform={holdP}
              onClose={() => setHoldP(null)}
              onSync={() => {
                setHoldP(null);
                if ((holdP === "osn" ? requestOsnSync : holdP === "shahid" ? requestShahidSync : holdP === "prime" ? requestPrimeSync : holdP === "appletv" ? requestAtvSync : holdP === "disney" ? requestDisSync : holdP === "crunchyroll" ? requestCrSync : requestNetflixSync)("manual")) toast.current?.say(t.nfxSyncing);
              }}
              onOpen={() => {
                setHoldP(null);
                open(holdP);
              }}
            />
          ) : null}
          {allOpen ? (
            <LinkedSheet
              d={d}
              onClose={() => setAllOpen(false)}
              onOpen={(k) => {
                setAllOpen(false);
                open(k);
              }}
            />
          ) : null}
          {hold ? <HoldSheet kind={hold} onClose={() => setHold(null)} onOpen={() => { setHold(null); open(hold); }} onUnlink={() => { setHold(null); setConfirm(hold); }} /> : null}
          {confirm ? <UnlinkSheet kind={confirm} works={d.devices.find((x) => x.kind === confirm)?.works ?? 0} onClose={() => setConfirm(null)} onConfirm={() => revoke(confirm)} /> : null}
          {keepOpen ? <KeepSheet d={d} onClose={() => setKeepOpen(false)} onError={say} /> : null}
          {addedOpen ? <AddedSheet rows={addedRows} sub={t.addedSubAll} showSource onClose={() => setAddedOpen(false)} /> : null}
        </>
      }
    >
      {lay.tablet ? tabletBody : phoneBody}
    </SettingsScreen>
  );
}

/** 🆕 شبحُ الشارة المسحوبة: أكبرُ بربعٍ بحدٍّ ذهبيٍّ وظلّ، فوق الإصبع لا تحته، ومائلٌ قليلاً — يُرى أنّه في يدك */
function Ghost({ kind, idx, dragK, gx, gy, lift, size }: { kind: DragKind; idx: number; dragK: SharedValue<number>; gx: SharedValue<number>; gy: SharedValue<number>; lift: SharedValue<number>; size: number }) {
  const { tokens } = useApp();
  const st = useAnimatedStyle(() => {
    const on = dragK.value === idx;
    return {
      opacity: on ? 1 : 0,
      transform: [{ translateX: gx.value - size / 2 }, { translateY: gy.value - size / 2 - LIFT }, { scale: on ? lift.value : 0.8 }, { rotate: "-4deg" }],
    };
  });
  return (
    <Reanimated.View
      pointerEvents="none"
      style={[
        { position: "absolute", top: 0, ...physLeft(0), borderRadius: radius.md + 2, borderWidth: 2, borderColor: tokens.accent, shadowColor: "#000", shadowOpacity: 0.6, shadowRadius: 14, shadowOffset: { width: 0, height: 10 }, elevation: 12 },
        st,
      ]}
    >
      {isPlatformKind(kind) ? <PlatformMark platform={kind} size={size} state="idle" /> : <DeviceMark kind={kind} size={size} state="idle" />}
    </Reanimated.View>
  );
}

/**
 * 🆕 **«أضف جهازاً»** — ورقةٌ من الخانة الفارغة (أحمد ٦ نوفمبر: «اظهر التطبيقات والشخص يختار منها»، ثمّ «شعارات بدون كلام
 * جنبها · الخلفية سوداء»): شعاراتُ ما لم يُربط بأسمائها تحتها (Jellyfin وKodi بلا شعارٍ رسميٍّ بعد، فالاسمُ يعرّفهما)،
 * و🆕 T621 (أحمد ٢٨ نوفمبر «٢أ»: «منصات البث لا يمكن سحبها ولا يمكن إضافتها من المدار») منصّاتُ البثّ غيرُ المربوطة في قسمٍ ثانٍ.
 * الضغطُ يسلك باب الربط الواحد (`link` · `linkPlatform`): لا خانة ⇐ «اربط أجهزتك»، وموقوفٌ ⇐ «اختر ما يبقى».
 */
function AddSheet({
  kinds,
  platforms,
  d,
  onClose,
  onPick,
  onPickPlatform,
}: {
  kinds: DeviceKind[];
  platforms: PlatformKind[];
  d: DeviceLinksState;
  onClose: () => void;
  onPick: (k: DeviceKind) => void;
  onPickPlatform: (k: PlatformKind) => void;
}) {
  const { t, tokens } = useApp();
  const full = d.tier === "free" && d.limit != null && d.used >= d.limit;
  const grid = { flexDirection: "row" as const, flexWrap: "wrap" as const, gap: 16, justifyContent: "center" as const };
  /* 🆕 T621 («٢أ») — قسمان بعنوانَي الصفحة نفسيهما: «من تطبيقاتك» ثمّ «منصّات البثّ»؛ والعنوانُ «أضف إلى المدار» لأنّ ما فيها ليس تطبيقاتٍ وحدها */
  /* عنوانُ القسم بخطِّ عنوان `Group` نفسِه — لا عنوانٌ ثانٍ */
  const head = (label: string) => (
    <Text size={12} weight="600" muted style={{ paddingHorizontal: 4, marginBottom: 6 }}>{label}</Text>
  );
  return (
    <Sheet title={t.linksAddOrbit} onClose={onClose}>
      {kinds.length ? (
        <>
          {platforms.length ? head(t.linksDevices) : null}
          <View style={grid}>
            {kinds.map((k) => {
              const paused = !!d.devices.find((x) => x.kind === k)?.stopped;
              const dim = full && !paused;
              return (
                <Pressable key={k} onPress={() => onPick(k)} accessibilityRole="button" accessibilityLabel={t.linksLinkAction(deviceName(k))} style={{ width: 64, alignItems: "center", opacity: dim ? 0.45 : 1 }}>
                  <View>
                    <DeviceMark kind={k} size={64} state={paused ? "paused" : "idle"} />
                    {dim ? (
                      <View style={{ position: "absolute", top: -4, end: -4, width: 20, height: 20, borderRadius: 10, backgroundColor: tokens.surface2, alignItems: "center", justifyContent: "center" }}>
                        <Icon name="lock" size={11} color={tokens.muted} />
                      </View>
                    ) : null}
                  </View>
                  <DeviceLabel name={deviceName(k)} muted={dim} />
                </Pressable>
              );
            })}
          </View>
        </>
      ) : null}
      {platforms.length ? (
        <View style={{ marginTop: kinds.length ? 20 : 0 }}>
          {head(t.nfxSection)}
          <View style={grid}>
            {platforms.map((k) => {
              const paused = !!d.platforms?.find((x) => x.platform === k)?.stopped;
              return (
                <Pressable key={k} onPress={() => onPickPlatform(k)} accessibilityRole="button" accessibilityLabel={t.linksLinkAction(platformName(k, t))} style={{ width: 64, alignItems: "center" }}>
                  <PlatformMark platform={k} size={64} state={paused ? "paused" : "idle"} />
                  <DeviceLabel name={platformName(k, t)} />
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}
    </Sheet>
  );
}

/** 🆕 T655 — كلُّ ما في المدار حين يفيض عن إحدى عشرة: بشبكة «أضف إلى المدار» نفسِها، والضغطُ يفتح صفحتَه كضغطه في المدار */
function LinkedSheet({ d, onClose, onOpen }: { d: DeviceLinksState; onClose: () => void; onOpen: (k: DeviceKind | PlatformKind) => void }) {
  const { t } = useApp();
  const grid = { flexDirection: "row" as const, flexWrap: "wrap" as const, gap: 16, justifyContent: "center" as const };
  const linked = slotsOfAll(d);
  return (
    <Sheet title={t.linksRowCount(linked.length)} onClose={onClose}>
      <View style={grid}>
        {linked.map((s) =>
          s.type === "device" ? (
            <Pressable key={s.kind} onPress={() => onOpen(s.kind)} accessibilityRole="button" accessibilityLabel={deviceName(s.kind)} style={{ width: 64, alignItems: "center" }}>
              <DeviceMark kind={s.kind} size={64} state={s.waiting ? "waiting" : "on"} />
              <DeviceLabel name={deviceName(s.kind)} />
            </Pressable>
          ) : (
            <Pressable key={s.platform} onPress={() => onOpen(s.platform)} accessibilityRole="button" accessibilityLabel={platformName(s.platform, t)} style={{ width: 64, alignItems: "center" }}>
              <PlatformMark platform={s.platform} size={64} state={s.waiting ? "waiting" : "on"} />
              <DeviceLabel name={platformName(s.platform, t)} />
            </Pressable>
          ),
        )}
      </View>
    </Sheet>
  );
}

/** قفلٌ وشارةُ PLUS بدل السهم — الميزةُ تُرى ولا تعمل للمجانيّ */
function PlusLock() {
  const { tokens } = useApp();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <Icon name="lock" size={14} color={tokens.muted} />
      <View style={{ borderRadius: 5, backgroundColor: tokens.accent, paddingHorizontal: 6, paddingVertical: 1 }}>
        <Text size={10} weight="800" color={tokens.onAccent}>PLUS</Text>
      </View>
    </View>
  );
}

/** 🆕 الضغطُ المطوَّل على منصّةٍ في المدار: «زامن الآن · افتح صفحتها» (خطّةُ Loopz+ v2 §5: «حدّث الآن» للمنصّة) */
function PlatformHoldSheet({ platform, onClose, onSync, onOpen }: { platform: PlatformKind; onClose: () => void; onSync: () => void; onOpen: () => void }) {
  const { t } = useApp();
  return (
    <Sheet title={platformName(platform, t)} onClose={onClose}>
      <Group>
        <Row icon="repeat" title={t.nfxSyncNow} onPress={onSync} />
        <Row icon="link" title={t.linksOpenPage} onPress={onOpen} />
      </Group>
    </Sheet>
  );
}

/** الضغطُ المطوَّل على مربوط: «افتح صفحته · فك الربط» */
function HoldSheet({ kind, onClose, onOpen, onUnlink }: { kind: DeviceKind; onClose: () => void; onOpen: () => void; onUnlink: () => void }) {
  const { t } = useApp();
  return (
    <Sheet title={deviceName(kind)} onClose={onClose}>
      <Group>
        <Row icon="link" title={t.linksOpenPage} onPress={onOpen} />
        <Row icon="trash" title={t.linksUnlink} danger onPress={onUnlink} />
      </Group>
    </Sheet>
  );
}

/**
 * «اختر ما يبقى» — المربوطُ كلُّه (شغّالاً أو موقوفاً) باختيارٍ بحدود الخانات؛ المختارُ اليوم الشغّالُ (أحدثُها استعمالاً — حكمُ
 * الخادم عند النزول). اختيارٌ فوق الحدّ يُبدِل الأقدمَ اختياراً، فلا زرَّ معطَّلاً بلا سبب.
 */
function KeepSheet({ d, onClose, onError }: { d: DeviceLinksState; onClose: () => void; onError: (e: unknown) => void }) {
  const { t } = useApp();
  const linked = d.devices.filter((x) => x.linked);
  /* 🆕 هجرة ٢٦٥ — المنصّاتُ تُختار مع الأجهزة وتُعدّ معها */
  const plats = d.platforms ?? [];
  const limit = d.limit ?? linked.length + plats.length;
  const [pick, setPick] = useState<DeviceKind[]>(linked.filter((x) => !x.stopped).map((x) => x.kind));
  const [pickP, setPickP] = useState<PlatformKind[]>(plats.filter((p) => !p.stopped).map((p) => p.platform));
  const [busy, setBusy] = useState(false);
  /* الأجهزةُ التي تمرّ في الرابط القديم المشترك رابطٌ واحد: تُختار معاً وتُعدّ معاً — كما يعدّها الخادم */
  const shared = linked.filter((x) => x.shared).map((x) => x.kind);
  const group = (k: DeviceKind) => (shared.includes(k) ? shared : [k]);
  const toggle = (k: DeviceKind) =>
    setPick((cur) => {
      const g = group(k);
      if (cur.includes(k)) return cur.filter((x) => !g.includes(x));
      let next = [...cur.filter((x) => !g.includes(x)), ...g];
      /* فوق الحدّ: يسقط الأقدمُ اختياراً (ومجموعتُه معه) حتى يتّسع */
      while (next.length + pickP.length > limit && next.length > g.length) next = next.filter((x) => !group(next[0]).includes(x));
      return next;
    });
  const toggleP = (p: PlatformKind) => setPickP((cur) => (cur.includes(p) ? cur.filter((x) => x !== p) : pick.length + cur.length + 1 <= limit ? [...cur, p] : cur));
  const save = async () => {
    setBusy(true);
    try {
      await linksWrite({ action: "keep", kinds: pick, ...(plats.length ? { platforms: pickP } : {}) });
      haptic.pick();
      onClose();
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet title={t.keepTitle} onClose={onClose}>
      <View style={{ gap: 12 }}>
        <Text size={13} muted style={{ lineHeight: 20 }}>{t.keepSub(limit)}</Text>
        <OptionList>
          {linked.map((x) => (
            <OptionRow key={x.kind} selected={pick.includes(x.kind)} title={deviceName(x.kind)} subtitle={x.stopped ? t.linksStopped : t.stremioLinked} onSelect={() => toggle(x.kind)} />
          ))}
          {d.tier !== "free"
            ? plats.map((p) => (
                <OptionRow key={p.platform} selected={pickP.includes(p.platform)} title={platformName(p.platform, t)} subtitle={p.stopped ? t.linksStopped : t.stremioLinked} onSelect={() => toggleP(p.platform)} />
              ))
            : null}
        </OptionList>
        <Button label={t.keepSave} busy={busy} disabled={!pick.length && !pickP.length} onPress={() => void save()} />
      </View>
    </Sheet>
  );
}

