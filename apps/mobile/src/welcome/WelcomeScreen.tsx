import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BackHandler, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions, type ScrollViewInstance } from "react-native";
import { Image } from "expo-image";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { useQuery } from "@tanstack/react-query";
import { useFocusEffect, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { cleanUsername, usernameIssue, USERNAME_MAX } from "@/core/username";
import { num } from "@/core/i18n";
import type {
  WelcomeFinishBody,
  WelcomeFinishPayload,
  WelcomeIdentityBody,
  WelcomeIdentityPayload,
  WelcomeLibraryBody,
  WelcomeLibraryPayload,
  WelcomeLibraryResult,
  WelcomeLibraryState,
  WelcomePayload,
  WelcomePeoplePayload,
  WelcomePerson,
  WelcomeSeedItem,
  WelcomeTitlesPayload,
  WelcomeTitlesTab,
  WelcomeUpTo,
  WelcomeUsernamePayload,
} from "@/core/contracts/welcome";
import type { PlatformKind } from "@/core/deviceLinks";
import { api, ApiError, filePart, postForm, queryClient } from "../api";
import { rootsBorn } from "../bootRoot";
import { Avatar } from "../community/CommunityCards";
import { haptic } from "../haptics";
import { Icon } from "../icons";
import { IdentityBadges, NameRow } from "../IdentityBadges";
import { useImageCrop } from "../imageCrop";
import { Chip } from "../library/Chip";
import { Segmented } from "../library/ToolsSheet";
import { TabSlide } from "../TabSlide";
import { PlatformMark } from "../links/DeviceMark";
import { LINKS_KEY, linksQueryFn, platformsHidden } from "../links/api";
import { mark } from "../perfMarks";
import { posterFor } from "../poster";
import { session } from "../session";
import { Field, Group } from "../settings/ui";
import { messageOf } from "../settings/api";
import { shell } from "../shell";
import { useApp } from "../state";
import { radius, space, statusBarStyleOf } from "../theme";
import { BackButton, Button, Loading, Text } from "../ui";
import { useDebounced } from "../search/useSearch";
import { SearchField } from "../search/SearchField";
import { EpisodeSheet } from "./EpisodeSheet";
import { GENRES } from "@/core/media";
import { BROWSE_GENRES } from "@/core/browse";
import { FILTER_ART } from "@/core/filterArtFixed";
import { Bubble } from "../discover/FilterBubbles";
import { ImportPage, useWelcomeImport } from "./ImportPage";
import { InviteCard } from "./InviteCard";
import { pendingInvite } from "../invite/pending";
import { Preparing, type PrepStage } from "./Preparing";
import { homeReady } from "../home/useHome";
import { WELCOME_KEY } from "../prime";
import { opening } from "../opening/opening";
import { useLayout } from "../layout";
import { Logo } from "../Logo";

/**
 * ====== الترحيبُ أصليّاً (D-1347) — 🆕 T731: سبعُ صفحات (أحمد ٣ ديسمبر) — 🆕 T735: بترتيبٍ جديد ======
 *
 * 🆕 T735 (أحمد ٣ ديسمبر بعد أن رأى T731 على جواله: «ادمج الثلاث في اختر أعمالك»، ثمّ «١أ ٢أ ٣أ ٤أ»):
 *   ١ هذا أنت · ٢ «استورد سجلّك» (Trakt بالدخول، والبقيّةُ بملفّ تصدير — `ImportPage`) · ٣ «اختر أعمالك» (شبكةٌ واحدةٌ بدل
 *   ثلاث صفحات؛ ما استورده محدَّدٌ مسبقاً) · ٤ «أين وصلت؟» (ما اختاره باليد: المسلسلُ والأنمي «أنهيته · شاهدت جزءاً · لم أبدأ»،
 *   والفيلمُ «شاهدته · لم أشاهده»، والبدايةُ «أنهيته» لكلِّها — وتُتخطّى إن لم يختر شيئاً باليد) · ٥ «اربط منصّاتك» للتتبّع
 *   من الآن · ٦ أشخاص بذوقك · ٧ نجهّز حسابك. لماذا: من يعرف سجلَّه ينقله أوّلاً ولا يبحث عنه عملاً عملاً، ومن يختار باليد يقول
 *   أين وصل مرّةً واحدةً لكلِّ عمل بدل أن يوزّعه على ثلاث صفحات. والربطُ بعدها لأنّه للجديد لا للماضي.
 *
 * ما يلي وصفُ T731 كما كُتب (الترتيبُ تغيّر، والآليّةُ — الكتابةُ في الخلفية والختمُ في آخر ضغطة — كما هي):
 *
 * «نضمن بعد ما ينتهي منها تكون رئيسيته بأفضل صورة»: الرئيسيّةُ كانت تُفتح بلا «أكمل المشاهدة» ولا ما ينوي مشاهدته، والتجهيزُ
 * سبعُ ثوانٍ بلا نسبة. الآن:
 *   ١ «هذا أنت» — كتعديل الملفّ؛ اسمُ المستخدم يقترحه الخادمُ من الاسم الأوّل وبجانبه ✓ أخضر (١ب)، والمأخوذُ يقترح بديلاً،
 *     والزرُّ المعطَّلُ يقول سببَه. «التالي» يحفظ الهويّةَ (`welcome/identity`) — شرطُ الربط في الصفحة الثانية.
 *   ٢ «اربط منصّاتك» — اختياريّة: خطواتُ الربط القائمةُ نفسُها في صفحة كلِّ منصّة، وتعود إلى هنا؛ وما نُقل يُحدَّد مسبقاً بعدها.
 *   ٣ «ماذا شاهدت؟» · ٤ «ماذا تشاهد الآن؟» (ومعها ورقةُ الحلقات) · ٥ «ماذا تنوي أن تشاهد؟» — بحثٌ وتبويبات (٣أ)، وعملٌ واحدٌ
 *     على الأقلّ في الثلاث معاً (٤أ). العملُ في حالٍ واحدة: اختيارُه في صفحةٍ ينقله إليها.
 *   ٦ «أشخاص بذوقك» — زرُّ المتابعة القائم، وملصقاتُ ما بينكما.
 *   ٧ «نجهّز حسابك» — الشعارُ وشريطُ نسبةٍ تحرّكه المراحلُ الحقيقيّة.
 * **المكتبةُ تُكتب في الخلفية** بعد الصفحة الخامسة (٥أ) وتُعاد إن رجع وغيّر؛ والختمُ في آخر ضغطة وحدَه (`welcome/finish`).
 * حُذفت صفحةُ الأنواع (٩أ): تُستنتج من الأعمال.
 *
 * ⚖️ **بابُ الخروج الوحيد «بدّل الحساب»** (D-885/D-1341) — تحت زرِّ الصفحة الأولى.
 */
const ME = 1;
const IMPORT = 2;
const PICK = 3;
const STATUS = 4;
/** 🆕 T740 — «ما الذي يعجبك؟» أُعيدت بعد «أين وصلت؟» (أحمد ٣ ديسمبر «أ» — نقضٌ لـ«٩أ» في T731): دوائرُ الأنواع محدّدةٌ مسبقاً من مكتبته */
const TASTE = 5;
const LINK = 6;
const PEOPLE = 7;
/** شريطُ التقدّم يعدّ الصفحاتِ السبعَ الأولى — الثامنةُ شاشةُ التجهيز */
const BAR = 7;

const PAD = space.lg;
const GRID_GAP = space.md;
const COLS = 3;
/** 🆕 T749 — لوحُ الخطوة في الترحيب على الآيباد أفقياً */
const RAIL_W = 420;
const KEY = WELCOME_KEY;

/** المنصّاتُ الستّ بترتيب صفحة الربط (Apple TV مخفيّة، وCrunchyroll للإدارة — `platformsHidden`) — 🆕 المهمّة ٨٥٦: Crunchyroll سادستُها */
const PLATFORMS: PlatformKind[] = ["netflix", "shahid", "osn", "prime", "disney", "crunchyroll"];
const platformName = (p: PlatformKind, ar: boolean): string =>
  p === "netflix" ? "Netflix" : p === "shahid" ? (ar ? "شاهد" : "Shahid") : p === "osn" ? "OSN+" : p === "prime" ? "Prime Video" : p === "disney" ? "Disney+" : p === "crunchyroll" ? "Crunchyroll" : "Apple TV";

const nameOnlyMode = (d: WelcomePayload | undefined) => d?.mode === "username";

function tokenReady(ms: number): Promise<void> {
  if (session.has()) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      off();
      resolve();
    };
    const timer = setTimeout(done, ms);
    const off = session.subscribe(() => {
      if (session.has()) done();
    });
  });
}

type NameState = WelcomeUsernamePayload["state"];
type NameCheck = NameState | "idle" | "checking";
type Sel = { item: WelcomeSeedItem; state: WelcomeLibraryState; upTo: WelcomeUpTo | null; from: string | null };
const keyOf = (it: { id: number; mediaType: string }) => `${it.mediaType}-${it.id}`;

export function WelcomeScreen() {
  const { t, tokens, locale, me, themeId } = useApp();
  const ar = locale !== "en";
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const scroll = useRef<ScrollViewInstance>(null);

  const stepRef = useRef(ME);
  const shownAt = useRef(Date.now());
  useEffect(() => {
    const t0 = Date.now();
    shownAt.current = t0;
    mark("welcome.show", 0);
    return () => mark("welcome.hide", Date.now() - t0, { count: stepRef.current });
  }, []);

  const boot = useQuery({
    queryKey: KEY,
    queryFn: async () => {
      await tokenReady(6000);
      return (await api<WelcomePayload>("/api/v1/welcome")).data;
    },
    staleTime: Infinity,
    gcTime: 0,
    retry: 1,
  });
  const data = boot.data;
  const openReady = !!data || boot.isError;
  useEffect(() => {
    if (openReady) opening.ready();
  }, [openReady]);

  const [step, setStep] = useState(ME);
  stepRef.current = step;
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [saving, setSaving] = useState(false);
  /** 🆕 مراجعةُ T731 — ضغطتان في الإطار نفسِه: الحالُ لم تتغيّر بعد، والمرجعُ يتغيّر فوراً */
  const busy = useRef(false);

  /* ===== ١ «هذا أنت» ===== */
  const [name, setName] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [handle, setHandle] = useState("");
  const [verdict, setVerdict] = useState<{ name: string; state: NameState; suggest: string | null }>({ name: "", state: "unknown", suggest: null });
  const filled = useRef(false);
  /** يُعيد فحصَ الاسم نفسِه (أخذه غيرُه بين الاقتراح والضغط) — فيصل معه البديل */
  const [recheck, setRecheck] = useState(0);
  useEffect(() => {
    if (!data || filled.current) return;
    filled.current = true;
    setName(data.nickname);
    setPhoto(data.avatar_url);
    /* 🆕 T731 — من لا اسمَ له يُملأ حقلُه بالمقترح، وقد فحصه الخادمُ ⇒ ✓ من أوّل رسمة */
    const suggested = !data.username && data.suggested_username ? data.suggested_username : null;
    setHandle(data.username || suggested || "");
    if (suggested) setVerdict({ name: suggested, state: "free", suggest: null });
  }, [data]);
  const [uploading, setUploading] = useState(false);
  const uploaded = useRef<string | null>(null);
  const { pickCropped, cropUi } = useImageCrop();
  const cleanHandle = cleanUsername(handle);
  const tooShort = !!cleanHandle && usernameIssue(cleanHandle) === "short";
  useEffect(() => {
    if (!cleanHandle || tooShort || verdict.name === cleanHandle) return;
    let alive = true;
    const timer = setTimeout(() => {
      api<WelcomeUsernamePayload>(`/api/v1/welcome/username?u=${encodeURIComponent(cleanHandle)}`)
        .then((r) => {
          if (alive) setVerdict({ name: cleanHandle, state: r.data.state, suggest: r.data.suggest ?? null });
        })
        .catch(() => {
          if (alive) setVerdict({ name: cleanHandle, state: "unknown", suggest: null });
        });
    }, 350);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cleanHandle, tooShort, recheck]);
  const check: NameCheck = !cleanHandle ? "idle" : tooShort ? "short" : verdict.name === cleanHandle ? verdict.state : "checking";
  const handleOk = check === "free" || check === "unknown";

  const pickPhoto = useCallback(async () => {
    if (uploading) return;
    setError(null);
    const cropped = await pickCropped("circle").catch(() => {
      setError(t.errUpload.replace(/[:：]\s*$/, ""));
      return null;
    });
    if (!cropped) return;
    setUploading(true);
    try {
      const img = await (await ImageManipulator.manipulate(cropped).renderAsync()).saveAsync({ compress: 0.85, format: SaveFormat.JPEG });
      const form = new FormData();
      form.append("kind", "avatar");
      if (uploaded.current) form.append("replaces", uploaded.current);
      form.append("file", filePart(img.uri, "avatar.jpg", "image/jpeg"));
      const out = await postForm<{ url: string }>("/api/v1/me/profile/image", form);
      uploaded.current = out.url;
      setPhoto(out.url);
      haptic.pick();
    } catch (e) {
      setError(e instanceof ApiError ? messageOf(e, t as unknown as Record<string, unknown>, t.errUpload) : t.errUpload);
    } finally {
      setUploading(false);
    }
  }, [uploading, t, pickCropped]);

  /* ===== ٢ «اربط منصّاتك» ===== الحالُ من مدار الربط نفسِه؛ يُعاد جلبُه حين يعود من صفحة المنصّة وكلَّ أربع ثوانٍ وهو هنا */
  /* مدارُ الربط نفسُه (`useLinks`) — مُطفأٌ قبل «اختر أعمالك»: قبل حفظ الهويّة يُرفض السؤال، ومنه شارةُ المنصّة لمن رجع بعد الربط */
  const links = useQuery({ queryKey: LINKS_KEY, queryFn: linksQueryFn, staleTime: 30_000, enabled: step >= PICK && !nameOnlyMode(data) });
  const linked = useMemo(() => (links.data?.platforms ?? []).filter((p) => !p.stopped), [links.data]);
  const linkedNames = linked.map((p) => platformName(p.platform, ar));
  const importing = linked.length > 0 && step === LINK;
  useEffect(() => {
    if (!importing) return;
    const id = setInterval(() => void links.refetch(), 4000);
    return () => clearInterval(id);
  }, [importing, links]);
  /* الحالُ تُقرأ حين تُفتح الصفحة (الهويّةُ حُفظت للتوّ — قبلها يُرفض السؤال) وحين يعود من صفحة المنصّة */
  const refetchLinks = links.refetch;
  useEffect(() => {
    if (step === LINK) void refetchLinks();
  }, [step, refetchLinks]);
  useFocusEffect(
    useCallback(() => {
      if (stepRef.current === LINK) void refetchLinks();
    }, [refetchLinks]),
  );
  const openPlatform = useCallback(
    (p: PlatformKind) => {
      haptic.pick();
      router.push({ pathname: "/settings/[section]", params: { section: p, from: "welcome" } });
    },
    [router],
  );

  /* ===== ٢ «استورد سجلّك» ===== الحالُ هنا لا في الصفحة: الاستيرادُ يكمل إن انتقل، وينتهي فتُقرأ المكتبةُ ثانيةً */
  const imp = useWelcomeImport();

  /* ===== ٣ «اختر أعمالك» · ٤ «أين وصلت؟» ===== كلُّ عملٍ في حالٍ واحدة (`sel`)، ومعه مصدرُه إن نُقل */
  const [sel, setSel] = useState<Record<string, Sel>>({});
  /** ما نُقل وبحاله — لا يُعاد كتابتُه إن لم يتغيّر، ويُحذف إن ألغاه */
  const imported = useRef<Record<string, { state: WelcomeLibraryState; upTo: WelcomeUpTo | null }>>({});
  const dropped = useRef<Set<string>>(new Set());
  const total = Object.keys(sel).length;
  /** 🆕 T735 — ما اختاره باليد (لا ما نُقل): هو وحدَه يُسأل عنه في «أين وصلت؟» — المنقولُ وصل بحاله وحلقاته */
  const handPicked = Object.entries(sel)
    .filter(([k]) => !(k in imported.current))
    .map(([, x]) => x);
  /** «أين وصلت؟» تُعرض حين يكون فيها ما يُسأل عنه — وإلّا فمن «اختر أعمالك» إلى «اربط منصّاتك» مباشرةً */
  const hasStatus = handPicked.length > 0;
  const nextOf = (s: number) => (s === PICK && !hasStatus ? TASTE : s + 1);
  const prevOf = (s: number) => (s === TASTE && !hasStatus ? PICK : s - 1);

  /* ما في المكتبة الآن (ما استورده أو نقلته منصّة) يُحدَّد مسبقاً — عند دخول «اختر أعمالك»، وبعد كلِّ استيرادٍ يتمّ (`imp.tick`) */
  /* 🆕 مراجعةُ T731 — يُقرأ دائماً لا بعد النقل وحدَه: من أُغلق التطبيقُ عليه بعد كتابةٍ سابقة يرى ما كُتب ويقدر يلغيه.
     والشارةُ باسم المصدر حين يكون واحداً — مصدران لا يُعرف لأيِّهما العمل */
  const soleSource = linked.length === 1 ? (linkedNames[0] ?? null) : null;
  const fromName = imp.total > 0 ? (linked.length ? null : imp.soleName) : soleSource;
  const picking = step === PICK;
  useEffect(() => {
    if (!picking) return;
    let alive = true;
    api<WelcomeLibraryPayload>("/api/v1/welcome/library")
      .then((r) => {
        if (!alive) return;
        const from = fromName;
        setSel((prev) => {
          let next = prev;
          for (const it of r.data.items) {
            const k = keyOf(it);
            if (k in imported.current || dropped.current.has(k)) continue;
            imported.current[k] = { state: it.state, upTo: it.upTo ?? null };
            /* وما اختاره باليد ثمّ وصل في الاستيراد يأخذ حالَه المنقولة (أدقُّ من «أنهيته») ولا يُسأل عنه */
            if (next === prev) next = { ...prev };
            next[k] = { item: it, state: it.state, upTo: it.upTo ?? null, from };
          }
          return next;
        });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [picking, fromName, imp.tick]);

  const [sheet, setSheet] = useState<WelcomeSeedItem | null>(null);

  /* ===== ٥ «ما الذي يعجبك؟» (🆕 T740) ===== تُحدَّد مسبقاً بما يستنتجه الخادمُ من مكتبته بعد كتابتها — ما لم يلمسها بيده.
     ومن تخطّاها أو تركها فارغةً يُستنتج له عند الختم كما كان (`welcome/finish`: أنواعٌ فارغةٌ ⇐ استنتاج) */
  const [genres, setGenres] = useState<number[]>([]);
  const [inferred, setInferred] = useState<number[]>([]);
  const tasteTouched = useRef(false);
  /** «اختر أعمالك»: ضغطةٌ تختار العملَ «أنهيته» (٣أ) وضغطةٌ ثانيةٌ تلغيه */
  const togglePick = useCallback((it: WelcomeSeedItem) => {
    haptic.pick();
    const k = keyOf(it);
    setSel((p) => {
      if (p[k]) {
        const n = { ...p };
        delete n[k];
        if (k in imported.current) dropped.current.add(k);
        return n;
      }
      dropped.current.delete(k);
      return { ...p, [k]: { item: it, state: "done", upTo: null, from: null } };
    });
  }, []);
  /** «أين وصلت؟»: الحالُ من الرقاقات — و«شاهدت جزءاً» على مسلسلٍ يفتح ورقةَ الحلقات (ولا يُلزم بها) */
  const setStatus = useCallback((it: WelcomeSeedItem, state: WelcomeLibraryState) => {
    haptic.pick();
    const k = keyOf(it);
    setSel((p) => (p[k] ? { ...p, [k]: { ...p[k], state, upTo: state === "some" ? p[k].upTo : null } } : p));
    if (state === "some" && it.mediaType === "tv") setSheet(it);
  }, []);

  /* ===== الكتابةُ في الخلفية (٥أ) =====
     🆕 مراجعةُ T731 — **كتابةٌ واحدةٌ في كلِّ وقت، بالترتيب**: كلُّ كتابةٍ تنتظر سابقتَها وتبني جسمَها من الاختيار **ساعةَ تبدأ**
     (`selRef`)، و«ما أُلغي» يُحسب من كلِّ ما أُرسل يوماً لا من آخر كتابةٍ نجحت — فلا يبقى عملٌ ألغاه في مكتبته، ولا تكتب
     حالٌ قديمةٌ فوق جديدة. والمنقولُ الذي لم يُلمس (حالُه وموضعُه كما نُقلا) لا يُرسل: لا يُعاد كتابةُ سجلّ منصّة */
  const selRef = useRef(sel);
  selRef.current = sel;
  const everSent = useRef<Set<string>>(new Set());
  /** ما كتبته آخرُ كتابةٍ نجحت لكلِّ عمل (حالُه وموضعُه) — لا يُعاد إرسالُ ما لم يتغيّر منذ ذلك (فلا تُمحى حلقاتُه ثانيةً) */
  const lastSent = useRef<Map<string, string>>(new Map());
  const lastSig = useRef<string>("");
  const chain = useRef<Promise<boolean>>(Promise.resolve(true));
  /** الخادمُ لم يُحدَّث بعد (التحديثُ وصل الجوالَ قبل الموقع): الختمُ بالطريق القديم — أعمالُ الترحيب في الجسم */
  const legacy = useRef(false);
  const bodyNow = useCallback((): WelcomeLibraryBody => {
    const cur = selRef.current;
    const same = (a: WelcomeUpTo | null, b: WelcomeUpTo | null) => (a?.season ?? 0) === (b?.season ?? 0) && (a?.episode ?? 0) === (b?.episode ?? 0);
    const sigOf = (x: Sel) => `${x.state}:${x.upTo?.season ?? 0}:${x.upTo?.episode ?? 0}`;
    const items = Object.entries(cur)
      .filter(([k, x]) => {
        const was = imported.current[k];
        if (was && was.state === x.state && same(was.upTo, x.upTo)) return false;
        return lastSent.current.get(k) !== sigOf(x);
      })
      .map(([, x]) => ({ id: x.item.id, mediaType: x.item.mediaType, state: x.state, upTo: x.upTo }));
    const keep = new Set(Object.keys(cur));
    const removed = [...new Set([...everSent.current, ...dropped.current])]
      .filter((k) => !keep.has(k))
      .map((k) => {
        const [mediaType, id] = k.split("-");
        return { id: Number(id), mediaType: mediaType as "tv" | "movie" };
      });
    return { items, removed };
  }, []);
  const writeLibrary = useCallback((): Promise<boolean> => {
    const run = async (): Promise<boolean> => {
      if (legacy.current) return true;
      const body = bodyNow();
      const sig = JSON.stringify(body);
      if (sig === lastSig.current) return true;
      for (const i of body.items) everSent.current.add(keyOf(i));
      try {
        await api<WelcomeLibraryResult>("/api/v1/welcome/library", { method: "POST", body });
        lastSig.current = sig;
        for (const i of body.items) lastSent.current.set(keyOf(i), `${i.state}:${i.upTo?.season ?? 0}:${i.upTo?.episode ?? 0}`);
        for (const r of body.removed ?? []) {
          const k = keyOf(r);
          dropped.current.delete(k);
          lastSent.current.delete(k);
          /* حُذف من المكتبة: لم يعد «منقولاً» — إن أعاد اختيارَه يُكتب من جديد */
          delete imported.current[k];
        }
        return true;
      } catch (e) {
        if (e instanceof ApiError && e.status === 404) {
          legacy.current = true;
          return true;
        }
        return false;
      }
    };
    chain.current = chain.current.then(run, run);
    return chain.current;
  }, [bodyNow]);

  /* 🆕 T740 — أنواعُ مكتبته تُقرأ حين تُفتح «ما الذي يعجبك؟» بعد أن تنتهي الكتابةُ الجارية (السلسلةُ نفسُها)، فتعكس ما اختاره للتوّ.
     معرّفاتُ الأفلام تُردّ إلى نظيرها في المسلسلات (أكشن ٢٨ ⇐ ١٠٧٥٩) لأنّ الدوائرَ والملفَّ بمعرّفات `GENRES` */
  useEffect(() => {
    if (step !== TASTE) return;
    let alive = true;
    const known = new Set(GENRES.map((g) => g.id));
    void chain.current
      .then(() => api<{ genres: number[] }>("/api/v1/welcome/genres"))
      .then((r) => {
        if (!alive) return;
        const out: number[] = [];
        for (const id of r.data.genres) {
          const tv = known.has(id) ? id : BROWSE_GENRES.find((b) => b.movie.includes(id))?.tv[0];
          if (tv && known.has(tv) && !out.includes(tv)) out.push(tv);
        }
        setInferred(out);
        if (!tasteTouched.current) setGenres(out);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [step]);

  /* ===== ٦ الأشخاص ===== */
  const [people, setPeople] = useState<WelcomePerson[]>([]);
  const [peopleFor, setPeopleFor] = useState<string | null>(null);
  const [toFollow, setToFollow] = useState<Set<string>>(new Set());
  const seedIds = useMemo(() => Object.values(sel).map((s) => s.item.id), [sel]);
  /* 🆕 T731 — المفاتيحُ بالنوع (الهجرة ٢٩٧): مسلسلٌ وفيلمٌ برقمٍ واحد لا يُعدّان عملاً مشتركاً. `seeds` باقيةٌ لخادمٍ أقدم */
  const peopleKeys = useMemo(() => Object.values(sel).map((s) => keyOf(s.item)), [sel]);
  const seedSig = peopleKeys.join(",");
  useEffect(() => {
    if (step !== PEOPLE || peopleFor === seedSig) return;
    let alive = true;
    api<WelcomePeoplePayload>("/api/v1/welcome/people", { method: "POST", body: { seeds: seedIds, keys: peopleKeys } })
      .then((r) => {
        if (alive) setPeople(r.data.people);
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setPeopleFor(seedSig);
      });
    return () => {
      alive = false;
    };
  }, [step, peopleFor, seedSig, seedIds, peopleKeys]);

  const go = useCallback((next: number, how: "next" | "back" | "skip" = next > stepRef.current ? "next" : "back") => {
    mark("welcome.step", Date.now() - shownAt.current, { count: next, src: how });
    setError(null);
    setStep(next);
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, []);

  /* ===== الخروج ===== */
  const left = useRef(false);
  const enterHome = useCallback(() => {
    if (router.canDismiss()) router.dismissAll();
    rootsBorn(true);
    router.push("/home");
  }, [router]);
  const leave = useCallback(async () => {
    if (left.current) return;
    left.current = true;
    session.welcomeDone();
    shell.webReplace("/");
    void queryClient.invalidateQueries();
    const t0 = Date.now();
    const got = await homeReady(5000);
    mark("welcome.home", Date.now() - t0, { result: got ? "ok" : "none" });
    enterHome();
  }, [enterHome]);

  const already = data?.onboarded === true;
  useEffect(() => {
    if (already) void leave();
  }, [already, leave]);

  /* ===== ١ ← ٢: الهويّةُ تُحفظ (شرطُ ربط المنصّات قبل الختم) ===== */
  const nameOnly = data?.mode === "username";
  const saveIdentity = useCallback(
    async (then: "leave" | "next") => {
      if (saving || busy.current) return;
      busy.current = true;
      setError(null);
      setSaving(true);
      let stay = false;
      try {
        const body: WelcomeIdentityBody = { nickname: name, username: cleanHandle, avatarUrl: photo };
        const r = (await api<WelcomeIdentityPayload>("/api/v1/welcome/identity", { method: "POST", body })).data;
        if (r.done) {
          haptic.pick();
          if (then === "leave") {
            stay = true;
            setPending(true);
            await leave();
            return;
          }
          go(IMPORT);
          return;
        }
        if (r.reason === "failed") setError(t.obFinishFailed);
        /* أخذه غيرُه بين الاقتراح والضغط: يُعاد الفحصُ فيصل معه بديل («استخدم ahmed_47») */
        else {
          setVerdict({ name: "", state: r.reason, suggest: null });
          setRecheck((n) => n + 1);
        }
      } catch {
        setError(t.obFinishFailed);
      } finally {
        busy.current = false;
        if (!stay) setSaving(false);
      }
    },
    [saving, name, cleanHandle, photo, leave, go, t],
  );

  /* ===== ٧ «نجهّز حسابك» ===== */
  const [prep, setPrep] = useState<{ pct: number; lib: boolean; done: boolean; home: boolean }>({ pct: 0, lib: false, done: false, home: false });
  const seedKeys = useMemo(() => new Set((data?.seeds ?? []).map(keyOf)), [data]);
  const finish = useCallback(async () => {
    if (pending || busy.current) return;
    busy.current = true;
    setError(null);
    setPending(true);
    setPrep({ pct: 8, lib: false, done: false, home: false });
    let stay = false;
    try {
      const t0 = Date.now();
      const okLib = await writeLibrary();
      if (!okLib && !(await writeLibrary())) throw new Error("library");
      setPrep({ pct: 45, lib: true, done: false, home: false });
      /* الخادمُ القديم: أعمالُ الترحيب الأربعةُ والعشرون وحدَها تُقبل في الجسم (ما سواها يُتجاهل هناك) */
      const titles = legacy.current
        ? Object.values(selRef.current)
            .filter((x) => seedKeys.has(keyOf(x.item)))
            .map((x) => ({ id: x.item.id, progress: x.state, upTo: x.upTo }))
        : [];
      const body: WelcomeFinishBody = { nickname: name, username: cleanHandle, avatarUrl: photo, genres, titles, people: [...toFollow], library: !legacy.current };
      const r = (await api<WelcomeFinishPayload>("/api/v1/welcome/finish", { method: "POST", body })).data;
      mark("welcome.finish", Date.now() - t0, { result: r.done ? "ok" : "none", count: toFollow.size, items: total });
      if (r.done) {
        haptic.success();
        void pendingInvite.clear();
        setPrep({ pct: 75, lib: true, done: true, home: false });
        stay = true;
        left.current = true;
        session.welcomeDone();
        shell.webReplace("/");
        void queryClient.invalidateQueries();
        const h0 = Date.now();
        const got = await homeReady(5000);
        mark("welcome.home", Date.now() - h0, { result: got ? "ok" : "none" });
        setPrep({ pct: 100, lib: true, done: true, home: true });
        /* لحظةٌ يُرى فيها «١٠٠٪» والعلاماتُ كلُّها — لا قفزةٌ قبل اكتمال الشريط */
        await new Promise((res) => setTimeout(res, 350));
        enterHome();
        return;
      }
      if (r.step === "me") {
        if (r.reason !== "missing") setVerdict({ name: cleanHandle, state: r.reason, suggest: null });
        else setError(t.obFinishFailed);
        setStep(ME);
      } else if (r.step === "pick") {
        setError(t.ob2MinOne);
        setStep(PICK);
      } else setError(t.obFinishFailed);
    } catch {
      setError(t.obFinishFailed);
    } finally {
      busy.current = false;
      if (!stay) setPending(false);
    }
  }, [pending, writeLibrary, name, cleanHandle, photo, genres, toFollow, total, enterHome, t, seedKeys]);

  /* رجوعُ النظام: صفحةٌ إلى الخلف، ومن الأولى يخرج من التطبيق */
  /* مرتبطٌ بظهور الشاشة (مراجعةُ T731): صفحةُ منصّةٍ مفتوحةٌ فوقها تأخذ زرَّ الرجوع لنفسها */
  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== "android") return;
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        if (pending || saving) return true;
        if (step > ME) go(step === TASTE && !hasStatus ? PICK : step - 1);
        else BackHandler.exitApp();
        return true;
      });
      return () => sub.remove();
    }, [step, pending, saving, go, hasStatus]),
  );

  const switchAccount = useCallback(() => {
    shell.post("/auth/signout");
  }, []);

  /* 🆕 T749 — **الترحيبُ على الآيباد لوحان** (الاستوديو، الجولات ٢٣–٢٦ «اعتمد»): أفقياً لوحُ الخطوة في البداية بعرض ٤٢٠ — خلفيّةٌ مموّهةٌ
     واسمُ الخطوة والعنوانُ وقائمةُ الخطوات السبع — والمحتوى في الباقي حتى ٨٦٠؛ عموديّاً رأسٌ عالٍ فوق المحتوى (٧٦٠، والشبكةُ ٩٢٨).
     الجوالُ وما دون ٧٠٠ (الشاشةُ المقسومة) كما كان تماماً: `tier` من عرض النافذة */
  const lay = useLayout();
  const wide = lay.tier === "tabletLandscape";
  const tablet = lay.tablet;
  /* مراجعةُ الوكيل: وضعُ «الاسم وحده» بلا لوح خطوة — فلا يُقتطع له عرضُه */
  const railOn = wide && !nameOnly;
  const mainW = railOn ? width - RAIL_W : width;
  const cw = tablet ? Math.min(wide ? 860 : step === PICK ? 928 : 760, mainW - (wide ? 80 : 96)) : width - PAD * 2;
  /* البوستراتُ أكبر («كبّر البوسترات»): حتى خمسةِ أعمدةٍ أفقياً وستّةٍ عموديّاً (~١٦٣ و~١٤٤) — وعددُها من العرض الفعليّ بحدٍّ أدنى ١٣٠
     للبوستر، فآيبادٌ ١٣ عموديّاً (١٠٢٤ = شكلُ الأفقيّ) أو الميني لا تصغر بوستراتُه عن الجوال (مراجعةُ الوكيل) */
  const cols = tablet ? Math.max(3, Math.min(wide ? 5 : 6, Math.floor((cw + GRID_GAP) / (130 + GRID_GAP)))) : COLS;
  const tile = Math.floor((cw - GRID_GAP * (cols - 1)) / cols);

  if (already) return <Preparing label={t.obSaving} />;
  if (pending) {
    const libCount = total;
    const stages: PrepStage[] = [
      { label: t.ob2PrepLib(libCount), done: prep.lib },
      { label: t.ob2PrepNow, done: prep.lib },
      { label: t.ob2PrepHome, done: prep.done },
      { label: t.ob2PrepPicks, done: prep.home },
    ];
    return (
      <Preparing
        label={t.obSaving}
        title={nameOnly ? undefined : t.ob2PrepTitle}
        sub={t.ob2PrepSub}
        percent={nameOnly ? undefined : prep.pct}
        stages={nameOnly ? undefined : stages}
        /* T752 — خلفيّةُ بطاقة الآيباد: ملصقُ لوح الترحيب نفسُه */
        backdrop={tablet ? posterFor(data?.seeds.find((x) => x.posterPath)?.posterPath ?? null, 92) : null}
      />
    );
  }

  if (!data) {
    return (
      <View style={{ flex: 1, backgroundColor: tokens.bg, paddingTop: insets.top, paddingBottom: insets.bottom }}>
        {boot.isError ? (
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: space.xl, gap: space.lg }}>
            <Text size={14} muted style={{ textAlign: "center", lineHeight: 22 }}>{t.obLoadFailed}</Text>
            <Button label={t.errorRetry} busy={boot.isFetching} onPress={() => void boot.refetch()} style={{ alignSelf: "stretch", minHeight: 52 }} />
            <Pressable onPress={switchAccount} hitSlop={8} accessibilityRole="button">
              <Text size={13} muted style={{ textDecorationLine: "underline" }}>{t.accountNoticeSwitch}</Text>
            </Pressable>
          </View>
        ) : (
          <Loading />
        )}
      </View>
    );
  }

  const title =
    step === ME
      ? t.obMeTitle
      : step === IMPORT
        ? t.ob3ImportTitle
        : step === PICK
          ? t.ob3PickTitle
          : step === STATUS
            ? t.ob3StatusTitle
            : step === TASTE
              ? t.obGenresTitle
              : step === LINK
                ? t.ob2LinkTitle
                : t.ob2PeopleTitle;
  const hint = nameOnly
    ? t.obNameOnlyHint
    : step === ME
      ? t.ob2MeHint
      : step === IMPORT
        ? t.ob3ImportHint
        : step === PICK
          ? t.ob3PickHint
          : step === STATUS
            ? t.ob3StatusHint
            : step === TASTE
              ? inferred.length
                ? t.ob3GenresHint
                : t.obGenresHint
              : step === LINK
              ? linked.length
                ? t.ob2LinkHintOn(linkedNames.join(" · "))
                : t.ob2LinkHint
              : t.ob2PeopleHint;

  /* الاسم: سطرٌ واحدٌ تحت الحقل يقول حالَه */
  const nameColor = check === "free" ? tokens.success : check === "taken" || check === "reserved" || check === "short" ? tokens.error : tokens.muted;
  const nameLine =
    check === "free"
      ? t.obUserFree(cleanHandle)
      : check === "taken" || check === "reserved"
        ? t.ob2UserTaken
        : check === "short"
          ? t.usernameShort
          : check === "checking"
            ? t.obUserChecking
            : cleanHandle && cleanHandle !== handle.trim().toLowerCase()
              ? t.willSaveAs(cleanHandle)
              : t.obUserRule;

  const nameBlocked = step === ME && (!cleanHandle || !handleOk);
  /* عملٌ واحدٌ على الأقلّ — اختاره أو استورده — قبل أن يترك «اختر أعمالك» (٤أ في T731) */
  const minBlocked = step === PICK && total === 0;
  const locked = saving || uploading || nameBlocked || minBlocked;
  /* 🆕 الزرُّ المعطَّلُ يقول سببَه (أحمد: «لم يكن واضحاً لماذا لا أستطيع ضغط كمّل») */
  const why =
    nameBlocked && check !== "checking" ? (!cleanHandle ? t.ob2NeedName : t.ob2NeedFree) : minBlocked ? t.ob2MinOne : step === IMPORT && imp.busy ? t.ob3ImportBg : null;
  const cta = nameOnly
    ? t.setSave
    : step === PEOPLE
      ? toFollow.size > 0
        ? t.ob2StartN(toFollow.size)
        : t.ob2Start
      : step === IMPORT && imp.total > 0
        ? t.ob3NextWorks(imp.total)
        : step === PICK && handPicked.length > 0
          ? t.ob2NextN(handPicked.length)
          : step === TASTE && genres.length > 0
            ? t.ob2NextN(genres.length)
            : t.ob2Next;
  /** إلى الأمام: والمكتبةُ تبدأ كتابتَها حين يترك صفحتَي الاختيار (٥أ في T731) — قبل «ما الذي يعجبك؟» لأنّها تُحدَّد منها — وتُعاد إن رجع وغيّر */
  const forward = (how: "next" | "skip") => {
    const next = nextOf(step);
    if (next === TASTE) void writeLibrary();
    go(next, how);
  };
  const onCta = () => {
    if (nameOnly) return void saveIdentity("leave");
    if (step === ME) return void saveIdentity("next");
    if (step === PEOPLE) return void finish();
    forward("next");
  };
  /* «تخطّي» في الصفحات الاختياريّة — ولا يتخطّى الحدَّ الأدنى في «اختر أعمالك» */
  const canSkip = !nameOnly && (step === IMPORT || step === STATUS || step === TASTE || step === LINK || (step === PICK && total > 0));
  const skip = () => forward("skip");
  /* سطرُ «اختر أعمالك»: ما استورده الآن بعدّه التامّ (قد يزيد على المئتين اللتين تُقرآن)، وإلّا فما وُجد في مكتبته */
  const importedN = imp.total > 0 ? imp.total : Object.keys(sel).filter((k) => k in imported.current).length;
  const fromLine = importedN > 0 ? (fromName ? t.ob2From(fromName, importedN) : t.ob3FromMany(importedN)) : null;

  /** العنوانُ وسطرُه، وخطأُ الصفحة إن كان — رأسُ كلِّ صفحة، داخل التمرير أو فوق شبكة «اختر أعمالك» */
  const head = (
    <>
      {/* T749 — على الآيباد العنوانُ وسطرُه في لوح الخطوة (أفقياً) أو الرأس العالي (عموديّاً) لا فوق المحتوى */}
      {tablet && !nameOnly ? null : (
        <View style={{ alignItems: "center", marginBottom: space.lg }}>
          <Text size={26} weight="800" style={{ textAlign: "center", lineHeight: 36 }}>{title}</Text>
          <Text size={15} muted style={{ textAlign: "center", marginTop: space.sm, lineHeight: 23 }}>{hint}</Text>
        </View>
      )}
      {error ? (
        <View style={{ borderWidth: 1, borderColor: tokens.error, borderRadius: radius.card, paddingHorizontal: space.md, paddingVertical: space.md, marginBottom: space.lg }}>
          <Text size={13} color={tokens.error} style={{ textAlign: "center", lineHeight: 20 }}>{error}</Text>
        </View>
      ) : null}
    </>
  );

  /* ===== T749 — قطعُ الآيباد: لوحُ الخطوة (أفقياً) والرأسُ العالي (عموديّاً) ===== */
  const names = [t.obMeTitle, t.ob3ImportTitle, t.ob3PickTitle, t.ob3StatusTitle, t.obGenresTitle, t.ob2LinkTitle, t.ob2PeopleTitle];
  /* خلفيّةُ اللوح ملصقٌ من أعمال الترحيب مموّهاً تحت غطاءٍ بلون الثيم — فالنصُّ فوقه يُقرأ في الداكن والنهاريّ معاً */
  const backdrop = tablet ? posterFor(data.seeds.find((x) => x.posterPath)?.posterPath ?? null, 92) : null;
  /* الغطاءُ أثقلُ في الثيمات الفاتحة: ٠٫٨ فوق ملصقٍ داكنٍ يُنزل تباينَ لون التمييز والخافت تحت الحدّ (مراجعةُ الوكيل) */
  const shade = (
    <>
      {backdrop ? <Image source={{ uri: backdrop }} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={40} cachePolicy="memory-disk" /> : null}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: tokens.bg, opacity: statusBarStyleOf(themeId) === "dark" ? 0.93 : 0.8 }]} />
    </>
  );
  const backBtn = step > ME ? <BackButton onPress={() => go(prevOf(step))} label={t.obBack} /> : null;
  const skipBtn = canSkip ? (
    <Pressable onPress={skip} hitSlop={10} accessibilityRole="button" style={{ paddingHorizontal: space.sm, paddingVertical: 8 }}>
      <Text size={14} muted>{t.obSkip}</Text>
    </Pressable>
  ) : null;
  const rail = railOn ? (
    <View style={{ width: RAIL_W, overflow: "hidden", borderEndWidth: 1, borderEndColor: tokens.divider }}>
      {shade}
      {/* يتمرّر: لوحةُ المفاتيح في الخطوة الأولى أو خطٌّ مكبَّرٌ لا يقصّان قائمةَ الخطوات (مراجعةُ الوكيل) */}
      <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingTop: insets.top + space.sm, paddingHorizontal: 40, paddingBottom: insets.bottom + space.xl }}>
        <View style={{ height: 44, justifyContent: "center", alignItems: "flex-start", marginStart: -8 }}>{backBtn}</View>
        <View style={{ alignItems: "flex-start", marginTop: space.md }}>
          <Logo size={36} />
        </View>
        <Text size={14} weight="700" color={tokens.accent} accessibilityElementsHidden importantForAccessibility="no" style={{ marginTop: space.xl }}>{t.obStep(step, BAR)}</Text>
        <Text size={42} weight="800" style={{ lineHeight: 54, marginTop: 6 }}>{title}</Text>
        <Text size={16} muted style={{ lineHeight: 25, marginTop: space.sm }}>{hint}</Text>
        {/* قائمةُ الخطوات بدل الشريط: ما مضى بعلامة، والحاليّةُ بحدٍّ أصفر، والآتيةُ خافتة */}
        <View accessible accessibilityRole="progressbar" accessibilityValue={{ min: 1, max: BAR, now: step }} accessibilityLabel={t.obStep(step, BAR)} style={{ marginTop: 34 }}>
          {names.map((n, i) => {
            const k = i + 1;
            const done = k < step;
            const cur = k === step;
            return (
              <View key={k} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 7 }}>
                <View style={{ width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: done ? tokens.accent : "transparent", borderWidth: done ? 0 : cur ? 2 : 1, borderColor: cur ? tokens.accent : tokens.border }}>
                  {done ? <Icon name="check-line" size={14} color={tokens.onAccent} /> : <Text size={12} weight="700" color={cur ? tokens.accent : tokens.muted} style={{ fontVariant: ["tabular-nums"] }}>{num(k, locale)}</Text>}
                </View>
                <Text size={15} weight={cur ? "800" : "500"} color={cur || done ? tokens.fg : tokens.muted} numberOfLines={1} style={{ flexShrink: 1 }}>{n}</Text>
              </View>
            );
          })}
        </View>
      </ScrollView>
    </View>
  ) : null;
  const hero = tablet && !wide ? (
    <View style={{ overflow: "hidden", paddingTop: insets.top, borderBottomWidth: 1, borderBottomColor: tokens.divider }}>
      {shade}
      <View style={{ height: 52, flexDirection: "row", alignItems: "center", paddingHorizontal: space.lg, gap: space.md }}>
        <View style={{ width: 44, alignItems: "center" }}>{backBtn}</View>
        <View accessible accessibilityRole="progressbar" accessibilityValue={{ min: 1, max: BAR, now: step }} accessibilityLabel={t.obStep(step, BAR)} style={{ flex: 1, flexDirection: "row", gap: 6 }}>
          {Array.from({ length: BAR }, (_, i) => (
            <View key={i} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i < step ? tokens.accent : tokens.divider }} />
          ))}
        </View>
        <View style={{ minWidth: 56, alignItems: "flex-end" }}>{skipBtn}</View>
      </View>
      <View style={{ alignItems: "center", paddingHorizontal: 48, paddingTop: space.xl, paddingBottom: 40 }}>
        <Text size={14} weight="700" color={tokens.accent} accessibilityElementsHidden importantForAccessibility="no">{t.obStep(step, BAR)}</Text>
        <Text size={36} weight="800" style={{ textAlign: "center", lineHeight: 48, marginTop: 6 }}>{title}</Text>
        <Text size={16} muted style={{ textAlign: "center", lineHeight: 25, marginTop: space.sm, maxWidth: 640 }}>{hint}</Text>
      </View>
    </View>
  ) : null;

  const body = (
    <>
      {/* الرأس: رجوعٌ في البداية · شريطُ الصفحات · «تخطّي» في النهاية — بخاناتٍ ثابتةٍ فلا يقفز الشريط */}
      {nameOnly ? null : tablet ? (railOn ? (
        <View style={{ height: 52, flexDirection: "row", alignItems: "center", justifyContent: "flex-end", paddingHorizontal: 40 - space.sm }}>{skipBtn}</View>
      ) : hero) : (
        <View style={{ height: 52, flexDirection: "row", alignItems: "center", paddingHorizontal: space.sm, gap: space.sm }}>
          <View style={{ width: 44, alignItems: "center" }}>{step > ME ? <BackButton onPress={() => go(prevOf(step))} label={t.obBack} /> : null}</View>
          <View accessible accessibilityRole="progressbar" accessibilityValue={{ min: 1, max: BAR, now: step }} accessibilityLabel={t.obStep(step, BAR)} style={{ flex: 1, flexDirection: "row", gap: 6 }}>
            {Array.from({ length: BAR }, (_, i) => (
              <View key={i} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i < step ? tokens.accent : tokens.divider }} />
            ))}
          </View>
          <View style={{ minWidth: 56, alignItems: "flex-end" }}>
            {canSkip ? (
              <Pressable onPress={skip} hitSlop={10} accessibilityRole="button" style={{ paddingHorizontal: space.sm, paddingVertical: 8 }}>
                <Text size={14} muted>{t.obSkip}</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      )}

      {/* 🆕 T736 — «اختر أعمالك» تمرّر شبكتَها في داخلها (أحمد ٣ ديسمبر بلقطة: «اسمح بالتمرير داخل هذه الصفحة»): العنوانُ والبحثُ
          والتبويباتُ ثابتةٌ فوقها، فيبقى البحثُ وتبديلُ الرفّ في متناوله وهو في منتصف القائمة. بقيّةُ الصفحات تمرّ كلُّها كما كانت */}
      {step === PICK ? (
        <View style={{ flex: 1, paddingHorizontal: tablet ? (mainW - cw) / 2 : PAD, paddingTop: space.md }}>
          {head}
          <PickPage tile={tile} sel={sel} pinned={handPicked} onToggle={togglePick} fromLine={fromLine} fallback={data.seeds} paneW={tablet ? cw : undefined} />
        </View>
      ) : (
      <ScrollView
        ref={scroll}
        keyboardShouldPersistTaps="handled"
        alwaysBounceVertical={false}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: tablet ? (mainW - cw) / 2 : PAD, paddingTop: tablet ? space.lg : space.md, paddingBottom: space.xl }}
      >
        {head}

        {/* ١ — هذا أنت: كتعديل الملفّ — الصورةُ وزرُّها، ثمّ الاسمُ واسمُ المستخدم وعلامتُه */}
        {step === ME ? (
          <>
            <Group>
              <View style={{ alignItems: "center", paddingVertical: space.lg + 4 }}>
                <View>
                  <Avatar uri={photo} size={96} />
                  <Pressable
                    onPress={() => void pickPhoto()}
                    disabled={uploading}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={t.setEditAvatar}
                    style={{ position: "absolute", bottom: 0, end: 0, width: 32, height: 32, borderRadius: 16, backgroundColor: tokens.accent, borderWidth: 2, borderColor: tokens.surface, alignItems: "center", justifyContent: "center", opacity: uploading ? 0.6 : 1 }}
                  >
                    <Icon name={uploading ? "hourglass" : "image"} size={14} color={tokens.onAccent} />
                  </Pressable>
                </View>
              </View>
              <Field label={t.displayNameSection} value={name} onChange={setName} maxLength={40} placeholder={t.displayNamePlaceholder} />
              <View>
                <Field label={t.usernameSection} value={handle} onChange={setHandle} maxLength={USERNAME_MAX} placeholder="username" ltr prefix="@" />
                <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: space.sm, paddingHorizontal: 14, paddingBottom: 12, marginTop: -6 }}>
                  {check === "free" ? (
                    <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: tokens.success, alignItems: "center", justifyContent: "center" }}>
                      <Icon fixed name="check-line" size={12} color="#fff" />
                    </View>
                  ) : null}
                  <Text size={12} color={nameColor} accessibilityLiveRegion="polite" style={{ lineHeight: 20, flexShrink: 1 }}>{nameLine}</Text>
                  {(check === "taken" || check === "reserved") && verdict.suggest ? (
                    <Chip
                      active={false}
                      label={t.ob2UseName(verdict.suggest)}
                      onPress={() => {
                        haptic.pick();
                        const s = verdict.suggest!;
                        setHandle(s);
                        setVerdict({ name: s, state: "free", suggest: null });
                      }}
                    />
                  ) : null}
                </View>
              </View>
            </Group>
            {nameOnly ? null : <InviteCard />}
          </>
        ) : null}

        {/* ٢ — استورد سجلّك (🆕 T735) */}
        {step === IMPORT ? <ImportPage imp={imp} /> : null}

        {/* ٣ — اختر أعمالك: شبكةٌ واحدة (🆕 T735 — كانت ثلاث صفحات) — خارجَ هذا التمرير (🆕 T736، أعلاه) */}

        {/* ٤ — أين وصلت؟ (🆕 T735) — ما اختاره باليد وحدَه، صفٌّ لكلِّ عمل */}
        {step === STATUS ? (
          <View>
            {handPicked.map((x, i) => (
              <StatusRow key={keyOf(x.item)} x={x} first={i === 0} big={tablet} onState={setStatus} onEpisodes={(it) => setSheet(it)} />
            ))}
            <Text size={12} muted style={{ textAlign: "center", marginTop: space.lg, lineHeight: 19 }}>{t.ob3PlanNote}</Text>
          </View>
        ) : null}

        {/* ٥ — ما الذي يعجبك؟ (🆕 T740): دوائرُ ورقة «التصفية» نفسُها (`Bubble`) بصورها الثابتة — أربعٌ في الصفّ، ولمسةٌ تختار وأخرى تُلغي */}
        {step === TASTE ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: tablet ? space.xl : space.lg }}>
            {GENRES.map((g) => {
              const slug = BROWSE_GENRES.find((b) => b.tv.includes(g.id))?.slug;
              const art = slug ? FILTER_ART.shows.g[slug] : null;
              const cell = Math.floor(cw / 4);
              return (
                <View key={g.id} style={{ width: cell, alignItems: "center" }}>
                  <Bubble
                    multi
                    size={Math.min(tablet ? (wide ? 150 : 164) : 72, cell - 18)}
                    on={genres.includes(g.id)}
                    label={ar ? g.ar : g.en}
                    image={art ? posterFor(art, tablet ? 185 : 72) : null}
                    icon="tv"
                    onPress={() => {
                      tasteTouched.current = true;
                      setGenres((prev) => (prev.includes(g.id) ? prev.filter((x) => x !== g.id) : [...prev, g.id]));
                    }}
                  />
                </View>
              );
            })}
          </View>
        ) : null}

        {/* ٦ — اربط منصّاتك: للتتبّع من الآن (🆕 T735 — بعد «أين وصلت؟»، و«مصادر أخرى» صارت صفحةَ الاستيراد) */}
        {step === LINK ? (
          <View style={{ gap: space.lg }}>
            {importing ? (
              <View style={{ borderRadius: radius.card, borderWidth: 1, borderColor: tokens.success, padding: space.md, gap: 8 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: tokens.success }} />
                  <Text size={14} weight="600" style={{ flex: 1 }}>{t.ob2Moving(linkedNames[0] ?? "", linked[0]?.works ?? 0)}</Text>
                </View>
                <Text size={12} muted>{t.ob2MovingBg}</Text>
              </View>
            ) : null}
            <View>
              <Text size={15} weight="800" style={{ marginBottom: space.md }}>{t.ob2Platforms}</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: space.md }}>
                {/* 🆕 T869 — كرنشي رول للإدارة وحدها حتى تنجح مزامنتُها (خالد ٨ ديسمبر «١أ»)؛ المربوطةُ تبقى ظاهرة */}
                {PLATFORMS.filter((p) => !platformsHidden(!!me?.admin).includes(p) || linked.some((x) => x.platform === p)).map((p) => {
                  const on = linked.some((x) => x.platform === p);
                  return (
                    <View key={p} style={{ width: tile, alignItems: "center", gap: space.sm }}>
                      <Pressable onPress={() => openPlatform(p)} accessibilityRole="button" accessibilityLabel={`${t.ob2Link} ${platformName(p, ar)}`}>
                        <PlatformMark platform={p} size={Math.min(tile, 84)} state={on ? "on" : "idle"} />
                      </Pressable>
                      <Button size="sm" variant="ghost" label={on ? t.ob2Linked : t.ob2Link} onPress={() => openPlatform(p)} style={{ minWidth: 76 }} />
                    </View>
                  );
                })}
              </View>
              {linked.length > 0 && !me?.plus ? <Text size={12} muted style={{ textAlign: "center", marginTop: space.md }}>{t.ob2FreeOne}</Text> : null}
            </View>
          </View>
        ) : null}

        {/* ٦ — أشخاص بذوقك: زرُّ المتابعة القائم («تابِع» / «تتابعه»)، والسببُ ملصقاتٌ وعدد */}
        {step === PEOPLE ? (
          <View style={{ gap: space.sm }}>
            {peopleFor === null ? (
              [0, 1, 2].map((i) => <View key={i} style={{ height: 76, backgroundColor: tokens.surface, borderRadius: radius.card, opacity: 0.6 }} />)
            ) : people.length === 0 ? (
              <Text size={14} muted style={{ textAlign: "center", paddingVertical: 40, lineHeight: 22 }}>{t.obPeopleNone}</Text>
            ) : (
              people.map((p) => {
                const on = toFollow.has(p.id);
                const who = p.nickname || p.username || t.anonymousUser;
                const reason = p.shared > 0 ? t.suggestShared(p.shared) : p.followers > 0 ? t.suggestFollowers(p.followers) : null;
                const match = typeof p.match === "number" ? p.match : null;
                return (
                  <View key={p.id} style={{ flexDirection: "row", alignItems: "center", gap: space.md, backgroundColor: tokens.surface, borderRadius: radius.card, padding: space.md }}>
                    <Avatar uri={p.avatar_url} size={44} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <NameRow name={who}>
                        <Text size={15} weight="700" numberOfLines={1} style={{ flexShrink: 1 }}>{who}</Text>
                        <IdentityBadges flags={p} nameSize={15} />
                      </NameRow>
                      {reason || match != null ? (
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 4 }}>
                          {(p.sharedPosters ?? []).map((pp) => {
                            const url = posterFor(pp, tablet ? 24 : 18);
                            return url ? <Image key={pp} source={{ uri: url }} style={tablet ? { width: 24, height: 36, borderRadius: 4 } : { width: 18, height: 27, borderRadius: 3 }} contentFit="cover" cachePolicy="memory-disk" /> : null;
                          })}
                          {reason ? <Text size={12} muted numberOfLines={1} style={{ flexShrink: 1, marginStart: (p.sharedPosters ?? []).length ? 4 : 0 }}>{reason}</Text> : null}
                          {/* 🆕 T731 (أحمد «اظهر نسبة تطابق الذائقة») — كلمتا رقاقة صفحة الإحصاءات نفسُهما («٨٢٪ تطابق»)، والرقمُ عريض */}
                          {match != null ? (
                            <View accessible accessibilityLabel={`${num(match, locale)}% ${t.tasteMatchLabel}`} style={{ flexDirection: "row", alignItems: "center", gap: 3, flexShrink: 0 }}>
                              {reason ? <Text size={12} muted>·</Text> : null}
                              <Text size={12} weight="700" style={{ fontVariant: ["tabular-nums"] }}>{`${num(match, locale)}%`}</Text>
                              <Text size={12} muted>{t.tasteMatchShort}</Text>
                            </View>
                          ) : null}
                        </View>
                      ) : null}
                    </View>
                    <Button
                      size="sm"
                      variant={on ? "ghost" : "primary"}
                      label={on ? t.followingPill : t.followPill}
                      onPress={() => {
                        haptic.pick();
                        setToFollow((prev) => {
                          const next = new Set(prev);
                          if (next.has(p.id)) next.delete(p.id);
                          else next.add(p.id);
                          return next;
                        });
                      }}
                      style={{ minHeight: 34, minWidth: 92 }}
                    />
                  </View>
                );
              })
            )}
          </View>
        ) : null}
      </ScrollView>
      )}

      {/* الشريطُ الثابت: سببُ التعطيل فوق الزرّ، والزرُّ، وتحت زرِّ الصفحة الأولى «ليس حسابك؟ · بدّل الحساب» */}
      <View style={{ paddingHorizontal: tablet ? Math.max(PAD, (mainW - (wide ? 480 : 520)) / 2) : PAD + 4, paddingTop: space.md, paddingBottom: Math.max(insets.bottom, space.lg) + space.sm, borderTopWidth: 1, borderTopColor: tokens.divider, backgroundColor: tokens.bg }}>
        {why ? (
          <Text size={13} muted accessibilityLiveRegion="polite" style={{ textAlign: "center", marginBottom: space.sm, lineHeight: 20 }}>{why}</Text>
        ) : step === LINK && importing ? (
          <Text size={13} muted style={{ textAlign: "center", marginBottom: space.sm }}>{t.ob2MovingBg}</Text>
        ) : null}
        <Button label={cta} busy={saving} disabled={locked} onPress={onCta} style={{ minHeight: 52 }} />
        {step === ME && data.email ? (
          <Text size={12} style={{ textAlign: "center", lineHeight: 20, marginTop: space.md }}>
            <Text size={12} muted>{`${t.ob2NotYou(data.email)} · `}</Text>
            <Text size={12} style={{ textDecorationLine: "underline" }} onPress={saving ? undefined : switchAccount}>{t.accountNoticeSwitch}</Text>
          </Text>
        ) : null}
      </View>

    </>
  );

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, backgroundColor: tokens.bg, paddingTop: tablet && !nameOnly ? 0 : insets.top }}>
      <View style={{ flex: 1, flexDirection: railOn ? "row" : "column" }}>
        {rail}
        <View style={{ flex: 1, paddingTop: railOn ? insets.top : 0 }}>{body}</View>
      </View>
      {sheet ? (
        <EpisodeSheet
          seed={sheet}
          value={sel[keyOf(sheet)]?.upTo ?? null}
          onClose={() => setSheet(null)}
          onPick={(v) => {
            const k = keyOf(sheet);
            setSel((p) => (p[k] ? { ...p, [k]: { ...p[k], upTo: v ?? null } } : p));
            setSheet(null);
          }}
        />
      ) : null}
      {cropUi}
    </KeyboardAvoidingView>
  );
}

/* ===== ٣ «اختر أعمالك» ===== تبويبٌ واحدٌ لكلِّ رفّ، و«رائج الآن» أوّلاً: ما يعرفه أكثرُ الناس قبل أن يبحثوا */
const TABS: { id: WelcomeTitlesTab; label: (t: ReturnType<typeof useApp>["t"]) => string }[] = [
  { id: "now", label: (t) => t.ob2TabNow },
  { id: "shows", label: (t) => t.ob2TabShows },
  { id: "movies", label: (t) => t.ob2TabMovies },
  { id: "anime", label: (t) => t.ob2TabAnime },
];

/* 🆕 T745 (أحمد ٣ ديسمبر: «اقصد التمرير بين التبويب لازم يكون شغال هذا من هوية التطبيق» ثمّ «نفذ و ارفع») — **التبويباتُ تُسحب**
   بـ`TabSlide` نفسِه الذي يسحب المكتبةَ واكتشف والملفّ: كلُّ تبويبٍ لوحٌ بشبكته وتمريره، والرأسُ (البحثُ والتبويبات) ثابتٌ فوقها.
   **البحثُ يوقف السحب**: نتائجُه لوحٌ واحدٌ لا رفَّ له. والألواحُ المزورةُ تبقى مركّبةً (`keepVisited`) فيرجع كلٌّ إلى موضع تمريره */
function PickPage({
  tile,
  sel,
  pinned,
  onToggle,
  fromLine,
  fallback,
  paneW,
}: {
  tile: number;
  sel: Record<string, Sel>;
  /** ما اختاره باليد — يُعرض أوّلاً فلا يضيع اختيارٌ خارج التبويب الظاهر. المنقولُ لا يُثبَّت: قد يكون مئات */
  pinned: Sel[];
  onToggle: (it: WelcomeSeedItem) => void;
  /** «حدّدنا ١٢٤ عملاً من سجلّ Trakt» — أو لا شيء */
  fromLine: string | null;
  /** أعمالُ الترحيب من `GET /welcome` — إن لم يعرف الخادمُ مسارَ القوائم بعد (تحديثُ الجوال سبق الموقع) */
  fallback: WelcomeSeedItem[];
  /** 🆕 T749 — عرضُ العمود على الآيباد: الألواحُ بعرضه لا بعرض الشاشة، ولا هامشَ سالب */
  paneW?: number;
}) {
  const { t } = useApp();
  const [tab, setTab] = useState<WelcomeTitlesTab>(TABS[0].id);
  /* الوجهةُ لحظةَ رفع الإصبع — التبويبُ يضيء مع بدء الطيران لا بعده (`onAim`، كالمكتبة) */
  const [aim, setAim] = useState<WelcomeTitlesTab | null>(null);
  const [q, setQ] = useState("");
  const term = useDebounced(q.trim());
  const searching = term.length >= 2;
  const grid = (k: WelcomeTitlesTab | "q") => (
    <PickGrid key={k} tab={k === "q" ? tab : k} term={k === "q" ? term : ""} tile={tile} sel={sel} pinned={pinned} onToggle={onToggle} fallback={fallback} />
  );

  return (
    <View style={{ flex: 1 }}>
      {fromLine ? (
        <Text size={13} weight="600" muted style={{ marginBottom: space.md }}>{fromLine}</Text>
      ) : null}
      <View style={{ marginBottom: space.sm }}>
        <SearchField value={q} onChange={setQ} placeholder={t.ob2Search} />
      </View>
      {searching ? null : (
        <View style={{ marginBottom: space.md }}>
          <Segmented
            items={TABS.map((x) => ({ id: x.id, label: x.label(t) }))}
            value={aim ?? tab}
            onChange={(v) => {
              setAim(null);
              setTab(v as WelcomeTitlesTab);
            }}
          />
        </View>
      )}
      {searching ? (
        grid("q")
      ) : (
        /* الألواحُ بعرض الشاشة (`TabSlide` يقيس بها) — الهامشُ السالبُ يمدّها خارج حشوة الصفحة، وكلُّ لوحٍ يعيد حشوتَه في داخله */
        <View style={paneW ? { flex: 1, overflow: "hidden" } : { flex: 1, marginHorizontal: -PAD }}>
          <TabSlide
            paneWidth={paneW}
            order={TABS.map((x) => x.id)}
            tab={tab}
            onTab={(k) => {
              setAim(null);
              setTab(k);
            }}
            onAim={setAim}
            keepVisited
            render={(k) => <View style={{ flex: 1, paddingHorizontal: paneW ? 0 : PAD }}>{grid(k)}</View>}
          />
        </View>
      )}
    </View>
  );
}

/** شبكةُ تبويبٍ واحد (أو نتائجُ البحث حين يُمرَّر `term`) — تجلب قائمتَها وتمرّر نفسَها */
function PickGrid({
  tab,
  term,
  tile,
  sel,
  pinned,
  onToggle,
  fallback,
}: {
  tab: WelcomeTitlesTab;
  term: string;
  tile: number;
  sel: Record<string, Sel>;
  pinned: Sel[];
  onToggle: (it: WelcomeSeedItem) => void;
  fallback: WelcomeSeedItem[];
}) {
  const { t, tokens } = useApp();
  const searching = term.length >= 2;
  const list = useQuery({
    queryKey: ["welcome:titles", searching ? "q" : tab, searching ? term : "", "all"] as const,
    queryFn: async () => {
      try {
        return (await api<WelcomeTitlesPayload>(`/api/v1/welcome/titles?tab=${tab}&kind=all${searching ? `&q=${encodeURIComponent(term)}` : ""}`)).data.items;
      } catch (e) {
        if (!(e instanceof ApiError && e.status === 404)) throw e;
        const shelf = tab === "movies" ? "movie" : tab === "anime" ? "anime" : "show";
        return searching ? [] : fallback.filter((x) => tab === "now" || !x.shelf || x.shelf === shelf);
      }
    },
    staleTime: 10 * 60_000,
  });

  const shown = useMemo(() => {
    const rows = list.data ?? [];
    if (searching) return rows;
    const keys = new Set(rows.map(keyOf));
    return [...pinned.filter((s) => !keys.has(keyOf(s.item))).map((s) => s.item), ...rows];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list.data, searching, pinned.length]);

  return (
      <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: space.xl }}>
      {list.isLoading && !shown.length ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: GRID_GAP }}>
          {Array.from({ length: 6 }, (_, i) => (
            <View key={i} style={{ width: tile, height: Math.round(tile * 1.5), borderRadius: radius.poster, backgroundColor: tokens.surface2 }} />
          ))}
        </View>
      ) : shown.length === 0 ? (
        <Text size={14} muted style={{ textAlign: "center", paddingVertical: 32 }}>{t.ob2NoResults}</Text>
      ) : (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: GRID_GAP }}>
          {shown.map((s) => {
            const cur = sel[keyOf(s)];
            const on = !!cur;
            const url = posterFor(s.posterPath, tile);
            return (
              <Pressable key={keyOf(s)} onPress={() => onToggle(s)} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={s.title} style={{ width: tile }}>
                <View style={{ width: tile, height: Math.round(tile * 1.5), borderRadius: radius.poster, overflow: "hidden", backgroundColor: tokens.surface2, borderWidth: 2, borderColor: on ? tokens.accent : tokens.border, alignItems: "center", justifyContent: "center" }}>
                  {url ? <Image source={{ uri: url }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" /> : <Icon name="film" size={22} color={tokens.muted} />}
                  {on ? (
                    <View style={{ position: "absolute", top: 6, start: 6, width: 24, height: 24, borderRadius: 12, backgroundColor: tokens.accent, alignItems: "center", justifyContent: "center" }}>
                      <Icon name="check-line" size={14} color={tokens.onAccent} />
                    </View>
                  ) : null}
                  {on && cur?.from ? (
                    <View style={{ position: "absolute", bottom: 6, end: 6, backgroundColor: "rgba(0,0,0,0.72)", borderRadius: 5, paddingHorizontal: 5, paddingVertical: 2 }}>
                      <Text size={9} weight="800" color="#fff" numberOfLines={1} style={{ writingDirection: "ltr" }}>{cur.from}</Text>
                    </View>
                  ) : null}
                </View>
                <Text size={12} numberOfLines={2} style={{ marginTop: 6, lineHeight: 17 }}>{s.title}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
      </ScrollView>
  );
}

/* ===== ٤ «أين وصلت؟» ===== صفٌّ لكلِّ عمل: ملصقٌ في البداية، والعنوانُ ونوعُه وسنتُه، ثمّ الرقاقات (عائلةُ `Chip` الواحدة بمقاسها
   الأوسط) — ثلاثٌ للمسلسل والأنمي واثنتان للفيلم (أحمد «١أ ٢أ»). و«شاهدت جزءاً» يُظهر تحته موضعَه أو «حدّد آخر حلقة ›» */
function StatusRow({
  x,
  first,
  big = false,
  onState,
  onEpisodes,
}: {
  x: Sel;
  first: boolean;
  /** 🆕 T749 — الآيباد: الملصقُ ٦٤×٩٦ بدل ٥٢×٧٨ (٢:٣ كلاهما — «كبّر البوسترات بشكل بسيط») والاسمُ ١٦ */
  big?: boolean;
  onState: (it: WelcomeSeedItem, state: WelcomeLibraryState) => void;
  onEpisodes: (it: WelcomeSeedItem) => void;
}) {
  const { t, tokens } = useApp();
  const it = x.item;
  const tv = it.mediaType === "tv";
  const pw = big ? 64 : 52;
  const url = posterFor(it.posterPath, pw);
  const kind = it.shelf === "anime" ? t.ob3KindAnime : tv ? t.ob3KindShow : t.ob3KindMovie;
  const meta = it.year ? `${kind} · ${it.year}` : kind;
  const options: { state: WelcomeLibraryState; label: string }[] = tv
    ? [
        { state: "done", label: t.ob3Finished },
        { state: "some", label: t.ob3Partway },
        { state: "none", label: t.ob3NotStarted },
      ]
    : [
        { state: "done", label: t.ob3Watched },
        { state: "none", label: t.ob3NotWatched },
      ];
  /* فيلمٌ لا «جزءَ» له: حالٌ قديمةٌ «some» عليه تُقرأ «شاهدته» */
  const current = !tv && x.state === "some" ? "done" : x.state;
  return (
    <View style={{ flexDirection: "row", gap: space.md, paddingVertical: space.md, borderTopWidth: first ? 0 : 1, borderTopColor: tokens.divider }}>
      <View style={{ width: pw, height: pw * 1.5, borderRadius: radius.sm, overflow: "hidden", backgroundColor: tokens.surface2, borderWidth: 1, borderColor: tokens.border, alignItems: "center", justifyContent: "center" }}>
        {url ? <Image source={{ uri: url }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" /> : <Icon name="film" size={18} color={tokens.muted} />}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text size={15} weight="700" numberOfLines={1}>{it.title}</Text>
        <Text size={12} muted style={{ marginTop: 1 }}>{meta}</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm, marginTop: space.sm }}>
          {options.map((o) => (
            <Chip key={o.state} size="md" active={current === o.state} label={o.label} onPress={() => onState(it, o.state)} />
          ))}
        </View>
        {tv && x.state === "some" ? (
          <Pressable onPress={() => onEpisodes(it)} hitSlop={6} accessibilityRole="button" style={{ marginTop: space.sm, alignSelf: "flex-start" }}>
            <Text size={12} weight="700" color={x.upTo ? tokens.fg : tokens.accent} numberOfLines={1}>
              {x.upTo ? `${t.ob3ReachedAt(x.upTo.season, x.upTo.episode)} ›` : `${t.ob2SetEp} ›`}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}
