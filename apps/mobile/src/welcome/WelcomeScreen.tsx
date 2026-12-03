import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BackHandler, KeyboardAvoidingView, Platform, Pressable, ScrollView, View, useWindowDimensions, type ScrollViewInstance } from "react-native";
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
import { DeviceMark, PlatformMark } from "../links/DeviceMark";
import { LINKS_KEY, linksQueryFn } from "../links/api";
import { mark } from "../perfMarks";
import { posterFor } from "../poster";
import { session } from "../session";
import { Field, Group } from "../settings/ui";
import { messageOf } from "../settings/api";
import { shell } from "../shell";
import { useApp } from "../state";
import { radius, space } from "../theme";
import { BackButton, Button, Loading, Text } from "../ui";
import { useDebounced } from "../search/useSearch";
import { SearchField } from "../search/SearchField";
import { isLightTheme } from "@/core/themes";
import { EpisodeSheet } from "./EpisodeSheet";
import { InviteCard } from "./InviteCard";
import { pendingInvite } from "../invite/pending";
import { Preparing, type PrepStage } from "./Preparing";
import { homeReady } from "../home/useHome";
import { WELCOME_KEY } from "../prime";
import { opening } from "../opening/opening";

/**
 * ====== الترحيبُ أصليّاً (D-1347) — 🆕 T731: سبعُ صفحات (أحمد ٣ ديسمبر) ======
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
const LINK = 2;
const WATCHED = 3;
const NOW = 4;
const PLAN = 5;
const PEOPLE = 6;
/** شريطُ التقدّم يعدّ الصفحاتِ الستَّ الأولى — السابعةُ شاشةُ التجهيز */
const BAR = 6;

const PAD = space.lg;
const GRID_GAP = space.md;
const COLS = 3;
const KEY = WELCOME_KEY;

/** المنصّاتُ الخمس بترتيب صفحة الربط (Apple TV مخفيّة) */
const PLATFORMS: PlatformKind[] = ["netflix", "shahid", "osn", "prime", "disney"];
const platformName = (p: PlatformKind, ar: boolean): string =>
  p === "netflix" ? "Netflix" : p === "shahid" ? (ar ? "شاهد" : "Shahid") : p === "osn" ? "OSN+" : p === "prime" ? "Prime Video" : p === "disney" ? "Disney+" : "Apple TV";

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
/** حالُ كلِّ صفحة: «شاهدته» · «أشاهده» · «أنوي» */
const STATE_OF: Record<number, WelcomeLibraryState> = { [WATCHED]: "done", [NOW]: "some", [PLAN]: "none" };

export function WelcomeScreen() {
  const { t, tokens, locale, me } = useApp();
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
  /* مدارُ الربط نفسُه (`useLinks`) — مُطفأٌ قبل الصفحة الثانية: قبل حفظ الهويّة يُرفض السؤالُ ولا معنى له */
  const links = useQuery({ queryKey: LINKS_KEY, queryFn: linksQueryFn, staleTime: 30_000, enabled: step >= LINK && !nameOnlyMode(data) });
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

  /* ===== ٣–٥ الاختيار ===== كلُّ عملٍ في حالٍ واحدة (`sel`)، ومعه مصدرُه إن نقلته منصّة */
  const [sel, setSel] = useState<Record<string, Sel>>({});
  /** ما نُقل وبحاله — لا يُعاد كتابتُه إن لم يتغيّر، ويُحذف إن ألغاه */
  const imported = useRef<Record<string, { state: WelcomeLibraryState; upTo: WelcomeUpTo | null }>>({});
  const dropped = useRef<Set<string>>(new Set());
  const total = Object.keys(sel).length;

  /* ما في المكتبة الآن (ما نقلته منصّة) يُحدَّد مسبقاً — عند كلِّ دخولٍ لصفحات الاختيار، فالنقلُ الجاري يلحق */
  const picking = step === WATCHED || step === NOW || step === PLAN;
  /* 🆕 مراجعةُ T731 — يُقرأ دائماً لا بعد الربط وحدَه: من أُغلق التطبيقُ عليه بعد كتابةٍ سابقة يرى ما كُتب ويقدر يلغيه.
     والشارةُ باسم المنصّة حين تكون واحدة — منصّتان لا يُعرف لأيِّهما العمل */
  const soleSource = linked.length === 1 ? (linkedNames[0] ?? null) : null;
  useEffect(() => {
    if (!picking) return;
    let alive = true;
    api<WelcomeLibraryPayload>("/api/v1/welcome/library")
      .then((r) => {
        if (!alive) return;
        const from = soleSource;
        setSel((prev) => {
          let next = prev;
          for (const it of r.data.items) {
            const k = keyOf(it);
            if (k in imported.current || dropped.current.has(k)) continue;
            imported.current[k] = { state: it.state, upTo: it.upTo ?? null };
            if (k in next) continue;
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picking, step, soleSource]);

  const [sheet, setSheet] = useState<WelcomeSeedItem | null>(null);
  const toggle = useCallback(
    (it: WelcomeSeedItem, state: WelcomeLibraryState) => {
      haptic.pick();
      const k = keyOf(it);
      const cur = sel[k];
      if (cur && cur.state === state) {
        setSel((p) => {
          const n = { ...p };
          delete n[k];
          return n;
        });
        if (k in imported.current) dropped.current.add(k);
        return;
      }
      dropped.current.delete(k);
      setSel((p) => ({ ...p, [k]: { item: it, state, upTo: state === "some" ? (cur?.state === "some" ? cur.upTo : null) : null, from: cur?.from ?? null } }));
      /* «أشاهده» على مسلسلٍ يفتح ورقةَ الحلقات — ولا يُلزم بها */
      if (state === "some" && it.mediaType === "tv") setSheet(it);
    },
    [sel],
  );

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
          go(LINK);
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
      const body: WelcomeFinishBody = { nickname: name, username: cleanHandle, avatarUrl: photo, genres: [], titles, people: [...toFollow], library: !legacy.current };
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
        setStep(WATCHED);
      } else setError(t.obFinishFailed);
    } catch {
      setError(t.obFinishFailed);
    } finally {
      busy.current = false;
      if (!stay) setPending(false);
    }
  }, [pending, writeLibrary, name, cleanHandle, photo, toFollow, total, enterHome, t, seedKeys]);

  /* رجوعُ النظام: صفحةٌ إلى الخلف، ومن الأولى يخرج من التطبيق */
  /* مرتبطٌ بظهور الشاشة (مراجعةُ T731): صفحةُ منصّةٍ مفتوحةٌ فوقها تأخذ زرَّ الرجوع لنفسها */
  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== "android") return;
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        if (pending || saving) return true;
        if (step > ME) go(step - 1);
        else BackHandler.exitApp();
        return true;
      });
      return () => sub.remove();
    }, [step, pending, saving, go]),
  );

  const switchAccount = useCallback(() => {
    shell.post("/auth/signout");
  }, []);

  const tile = Math.floor((width - PAD * 2 - GRID_GAP * (COLS - 1)) / COLS);

  if (already) return <Preparing label={t.obSaving} />;
  if (pending) {
    const libCount = total;
    const stages: PrepStage[] = [
      { label: t.ob2PrepLib(libCount), done: prep.lib },
      { label: t.ob2PrepNow, done: prep.lib },
      { label: t.ob2PrepHome, done: prep.done },
      { label: t.ob2PrepPicks, done: prep.home },
    ];
    return <Preparing label={t.obSaving} title={nameOnly ? undefined : t.ob2PrepTitle} sub={t.ob2PrepSub} percent={nameOnly ? undefined : prep.pct} stages={nameOnly ? undefined : stages} />;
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
    step === ME ? t.obMeTitle : step === LINK ? t.ob2LinkTitle : step === WATCHED ? t.ob2WatchedTitle : step === NOW ? t.ob2NowTitle : step === PLAN ? t.ob2PlanTitle : t.ob2PeopleTitle;
  const hint = nameOnly
    ? t.obNameOnlyHint
    : step === ME
      ? t.ob2MeHint
      : step === LINK
        ? linked.length
          ? t.ob2LinkHintOn(linkedNames.join(" · "))
          : t.ob2LinkHint
        : step === WATCHED
          ? t.ob2WatchedHint
          : step === NOW
            ? t.ob2NowHint
            : step === PLAN
              ? t.ob2PlanHint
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

  const onPage = (s: number) => Object.values(sel).filter((x) => x.state === STATE_OF[s]).length;
  const pageCount = step === WATCHED || step === NOW || step === PLAN ? onPage(step) : 0;
  const nameBlocked = step === ME && (!cleanHandle || !handleOk);
  const minBlocked = step === PLAN && total === 0;
  const locked = saving || uploading || nameBlocked || minBlocked;
  /* 🆕 الزرُّ المعطَّلُ يقول سببَه (أحمد: «لم يكن واضحاً لماذا لا أستطيع ضغط كمّل») */
  const why = nameBlocked && check !== "checking" ? (!cleanHandle ? t.ob2NeedName : t.ob2NeedFree) : minBlocked ? t.ob2MinOne : null;
  const cta = nameOnly
    ? t.setSave
    : step === PEOPLE
      ? toFollow.size > 0
        ? t.ob2StartN(toFollow.size)
        : t.ob2Start
      : pageCount > 0
        ? t.ob2NextN(pageCount)
        : t.ob2Next;
  const onCta = () => {
    if (nameOnly) return void saveIdentity("leave");
    if (step === ME) return void saveIdentity("next");
    if (step === PLAN) {
      /* ٥أ — المكتبةُ تبدأ كتابتَها الآن وهو في صفحة الأشخاص */
      void writeLibrary();
      return go(PEOPLE);
    }
    if (step === PEOPLE) return void finish();
    go(step + 1);
  };
  /* «تخطّي» في الصفحات الاختياريّة — ولا يتخطّى الحدَّ الأدنى في الخامسة */
  const canSkip = !nameOnly && (step === LINK || step === WATCHED || step === NOW || (step === PLAN && total > 0));
  const skip = () => {
    if (step === PLAN) void writeLibrary();
    go(step + 1, "skip");
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1, backgroundColor: tokens.bg, paddingTop: insets.top }}>
      {/* الرأس: رجوعٌ في البداية · شريطُ الصفحات · «تخطّي» في النهاية — بخاناتٍ ثابتةٍ فلا يقفز الشريط */}
      {nameOnly ? null : (
        <View style={{ height: 52, flexDirection: "row", alignItems: "center", paddingHorizontal: space.sm, gap: space.sm }}>
          <View style={{ width: 44, alignItems: "center" }}>{step > ME ? <BackButton onPress={() => go(step - 1)} label={t.obBack} /> : null}</View>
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

      <ScrollView
        ref={scroll}
        keyboardShouldPersistTaps="handled"
        alwaysBounceVertical={false}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: PAD, paddingTop: space.md, paddingBottom: space.xl }}
      >
        <View style={{ alignItems: "center", marginBottom: space.lg }}>
          <Text size={26} weight="800" style={{ textAlign: "center", lineHeight: 36 }}>{title}</Text>
          <Text size={15} muted style={{ textAlign: "center", marginTop: space.sm, lineHeight: 23 }}>{hint}</Text>
        </View>

        {error ? (
          <View style={{ borderWidth: 1, borderColor: tokens.error, borderRadius: radius.card, paddingHorizontal: space.md, paddingVertical: space.md, marginBottom: space.lg }}>
            <Text size={13} color={tokens.error} style={{ textAlign: "center", lineHeight: 20 }}>{error}</Text>
          </View>
        ) : null}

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
                      <Icon name="check-line" size={12} color="#fff" />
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

        {/* ٢ — اربط منصّاتك */}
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
                {PLATFORMS.map((p) => {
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
            <View>
              <Text size={15} weight="800" style={{ marginBottom: space.md }}>{t.ob2Others}</Text>
              <View style={{ backgroundColor: tokens.surface, borderRadius: radius.card, padding: space.lg, overflow: "hidden" }}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.md }}>
                  {OTHERS.map((o) => (
                    <View key={o.name} style={{ width: 64, alignItems: "center", gap: 6 }}>
                      {o.device ? <DeviceMark kind={o.device} size={56} /> : <NameMark name={o.name} color={o.color} />}
                      <Text size={11} muted numberOfLines={1} style={{ writingDirection: "ltr" }}>{o.name}</Text>
                    </View>
                  ))}
                </ScrollView>
                <View style={{ height: 1, backgroundColor: tokens.divider, marginVertical: space.lg }} />
                <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
                  <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: tokens.surface2, alignItems: "center", justifyContent: "center" }}>
                    <Icon name="download" size={18} color={tokens.success} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text size={14} weight="700">{t.ob2File}</Text>
                    <Text size={12} muted style={{ marginTop: 2 }}>{t.ob2FileSub}</Text>
                  </View>
                </View>
              </View>
            </View>
          </View>
        ) : null}

        {/* ٣–٥ — الاختيار */}
        {step === WATCHED || step === NOW || step === PLAN ? (
          <PickPage
            key={step}
            page={step}
            tile={tile}
            sel={sel}
            onToggle={toggle}
            onEpisodes={(it) => setSheet(it)}
            importedFrom={soleSource}
            fallback={data.seeds}
          />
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
                            const url = posterFor(pp, 18);
                            return url ? <Image key={pp} source={{ uri: url }} style={{ width: 18, height: 27, borderRadius: 3 }} contentFit="cover" cachePolicy="memory-disk" /> : null;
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

      {/* الشريطُ الثابت: سببُ التعطيل فوق الزرّ، والزرُّ، وتحت زرِّ الصفحة الأولى «ليس حسابك؟ · بدّل الحساب» */}
      <View style={{ paddingHorizontal: PAD + 4, paddingTop: space.md, paddingBottom: Math.max(insets.bottom, space.lg) + space.sm, borderTopWidth: 1, borderTopColor: tokens.divider, backgroundColor: tokens.bg }}>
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

/* ===== شريطُ «وغيرها من الإعدادات» =====
   قاعدةُ الشعارات: Plex وKodi بشعارهما المأذون (`DeviceMark`)، وJellyfin وStremio برمزٍ عامٍّ بلونهما (`DeviceMark` أيضاً)،
   والبقيّةُ اسمٌ مكتوبٌ في الإطار نفسِه (`NameMark`) — لا شعارَ بلا إذن */
const OTHERS: { name: string; device?: "plex" | "kodi" | "jellyfin" | "stremio"; color?: string }[] = [
  { name: "IMDb", color: "#F5C518" },
  { name: "Trakt" },
  { name: "Letterboxd" },
  { name: "Plex", device: "plex" },
  { name: "TV Time", color: "#FFD000" },
  { name: "Kodi", device: "kodi" },
  { name: "Simkl" },
  { name: "MyAnimeList", color: "#6B8DE3" },
  { name: "Jellyfin", device: "jellyfin" },
  { name: "Stremio", device: "stremio" },
  { name: "Bingers" },
];

/** اسمُ خدمةٍ في إطار `PlatformMark` نفسِه (السطحُ والحدُّ والزاوية) — كتابةٌ لا شعار */
function NameMark({ name, color }: { name: string; color?: string }) {
  const { tokens, themeId } = useApp();
  /* الأصفرُ لا يُقرأ على السطح الفاتح (`daylight`) — هناك بلون النصّ */
  const ink = color && !isLightTheme(themeId) ? color : undefined;
  const short = name === "MyAnimeList" ? "MAL" : name;
  return (
    <View style={{ width: 56, height: 56, borderRadius: radius.md, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface2, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 }}>
      <Text size={short.length > 6 ? 10 : 13} weight="800" color={ink} numberOfLines={2} style={{ textAlign: "center", writingDirection: "ltr" }}>{short}</Text>
    </View>
  );
}

/* ===== صفحاتُ الاختيار الثلاث ===== */
const TABS: Record<number, { id: WelcomeTitlesTab; label: (t: ReturnType<typeof useApp>["t"]) => string }[]> = {
  [WATCHED]: [
    { id: "shows", label: (t) => t.ob2TabShows },
    { id: "movies", label: (t) => t.ob2TabMovies },
    { id: "anime", label: (t) => t.ob2TabAnime },
  ],
  [NOW]: [
    { id: "shows", label: (t) => t.ob2TabShows },
    { id: "anime", label: (t) => t.ob2TabAnime },
    { id: "now", label: (t) => t.ob2TabAiring },
  ],
  [PLAN]: [
    { id: "now", label: (t) => t.ob2TabNow },
    { id: "cinema", label: (t) => t.ob2TabCinema },
    { id: "soon", label: (t) => t.ob2TabSoon },
  ],
};

function PickPage({
  page,
  tile,
  sel,
  onToggle,
  onEpisodes,
  importedFrom,
  fallback,
}: {
  page: number;
  tile: number;
  sel: Record<string, Sel>;
  onToggle: (it: WelcomeSeedItem, state: WelcomeLibraryState) => void;
  onEpisodes: (it: WelcomeSeedItem) => void;
  importedFrom: string | null;
  /** أعمالُ الترحيب من `GET /welcome` — إن لم يعرف الخادمُ مسارَ القوائم بعد (تحديثُ الجوال سبق الموقع) */
  fallback: WelcomeSeedItem[];
}) {
  const { t, tokens } = useApp();
  const tabs = TABS[page];
  const [tab, setTab] = useState<WelcomeTitlesTab>(tabs[0].id);
  const [q, setQ] = useState("");
  const term = useDebounced(q.trim());
  const searching = term.length >= 2;
  const kind = page === NOW ? "tv" : "all";
  const state = STATE_OF[page];
  const list = useQuery({
    queryKey: ["welcome:titles", searching ? "q" : tab, searching ? term : "", kind] as const,
    queryFn: async () => {
      try {
        return (await api<WelcomeTitlesPayload>(`/api/v1/welcome/titles?tab=${tab}&kind=${kind}${searching ? `&q=${encodeURIComponent(term)}` : ""}`)).data.items;
      } catch (e) {
        if (!(e instanceof ApiError && e.status === 404)) throw e;
        const shelf = tab === "movies" ? "movie" : tab === "anime" ? "anime" : "show";
        return searching ? [] : fallback.filter((x) => (kind === "tv" ? x.mediaType === "tv" : !x.shelf || x.shelf === shelf || page === PLAN));
      }
    },
    staleTime: 10 * 60_000,
  });

  /* ما اختاره في هذه الصفحة أوّلاً (ومنه ما نُقل)، ثمّ القائمة — فلا يضيع اختيارٌ خارج التبويب الظاهر */
  const mine = Object.values(sel).filter((s) => s.state === state);
  const fromCount = mine.filter((s) => s.from).length;
  const shown = useMemo(() => {
    const rows = list.data ?? [];
    if (searching) return rows;
    const keys = new Set(rows.map(keyOf));
    return [...mine.filter((s) => !keys.has(keyOf(s.item))).map((s) => s.item), ...rows];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list.data, searching, mine.length]);

  return (
    <View>
      {fromCount > 0 && importedFrom ? (
        <Text size={13} weight="600" muted style={{ marginBottom: space.md }}>{t.ob2From(importedFrom, fromCount)}</Text>
      ) : null}
      <View style={{ marginBottom: space.sm }}>
        <SearchField value={q} onChange={setQ} placeholder={page === NOW ? t.ob2SearchShows : t.ob2Search} />
      </View>
      {searching ? null : (
        <View style={{ marginBottom: space.md }}>
          <Segmented items={tabs.map((x) => ({ id: x.id, label: x.label(t) }))} value={tab} onChange={(v) => setTab(v as WelcomeTitlesTab)} />
        </View>
      )}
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
            const on = cur?.state === state;
            const url = posterFor(s.posterPath, tile);
            return (
              <Pressable key={keyOf(s)} onPress={() => onToggle(s, state)} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={s.title} style={{ width: tile }}>
                <View style={{ width: tile, height: Math.round(tile * 1.5), borderRadius: radius.poster, overflow: "hidden", backgroundColor: tokens.surface2, borderWidth: 2, borderColor: on ? tokens.accent : tokens.border, alignItems: "center", justifyContent: "center" }}>
                  {url ? <Image source={{ uri: url }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" /> : <Icon name="film" size={22} color={tokens.muted} />}
                  {on ? (
                    <View style={{ position: "absolute", top: 6, start: 6, width: 24, height: 24, borderRadius: 12, backgroundColor: tokens.accent, alignItems: "center", justifyContent: "center" }}>
                      <Icon name={state === "none" ? "plus" : "check-line"} size={14} color={tokens.onAccent} />
                    </View>
                  ) : null}
                  {on && cur?.from ? (
                    <View style={{ position: "absolute", bottom: 6, end: 6, backgroundColor: "rgba(0,0,0,0.72)", borderRadius: 5, paddingHorizontal: 5, paddingVertical: 2 }}>
                      <Text size={9} weight="800" color="#fff" numberOfLines={1} style={{ writingDirection: "ltr" }}>{cur.from}</Text>
                    </View>
                  ) : null}
                </View>
                <Text size={12} numberOfLines={2} style={{ marginTop: 6, lineHeight: 17 }}>{s.title}</Text>
                {page === NOW && on ? (
                  <Pressable onPress={() => onEpisodes(s)} hitSlop={6} accessibilityRole="button">
                    <Text size={11.5} weight="700" color={cur?.upTo ? tokens.fg : tokens.accent} numberOfLines={1} style={{ marginTop: 2 }}>
                      {cur?.upTo ? t.ob2AtEp(cur.upTo.season, cur.upTo.episode) : `${t.ob2SetEp} ›`}
                    </Text>
                  </Pressable>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}
