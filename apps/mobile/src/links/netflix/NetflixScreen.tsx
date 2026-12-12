import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Pressable, View, useWindowDimensions } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Image } from "expo-image";
import { useQuery } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useApp } from "../../state";
import { Button, Text } from "../../ui";
import { Icon, type IconName } from "../../icons";
import { haptic } from "../../haptics";
import { mark } from "../../perfMarks";
import { radius } from "../../theme";
import type { ToastHostRef } from "../../HoldHost";
import { Sheet } from "../../library/Sheet";
import { SettingsScreen, Group, Row, RowsSkeleton, Toggle } from "../../settings/ui";
import Svg, { Defs, RadialGradient, Rect as SvgRect, Stop } from "react-native-svg";
import { PAGE_PAD } from "../../layout";
import { SectionHeader } from "../../home/Section";
import { AddedRail, AddedSheet, addedCounts } from "../added";
import { messageOf } from "../../settings/api";
import { timeAgo } from "@/core/when";
import { api } from "../../api";
import { posterFor } from "../../poster";
import { IMPORT_CHUNK } from "@/core/importBuild";
import type { MatchCand, ResolveRequest, ResolveResult } from "@/core/importer";
import type { NetflixPartial } from "@/core/netflix";
import { PLATFORM_TINT, PlatformMark } from "../DeviceMark";
import { UnlinkSheet } from "../UnlinkSheet";
import { useLinks } from "../api";
import { Orbit } from "../Orbit";
import type { DeviceLinksState, NetflixAddedList, PlatformKind } from "@/core/contracts/deviceLinks";
import { NETFLIX_GATE, NETFLIX_LOGIN, NETFLIX_VIEWED, NetflixWeb, type NetflixWebRef, type NfxReady } from "./bridge";
import { clearLocal, linkNetflix, readHistory, readLocal, setPlatformAutoAdd, unlinkNetflix, useNetflixAdded, writeLocal, type NfxLocal } from "./sync";
import { requestNetflixSignOut, requestNetflixSync, useNetflixSync, type NfxSyncState } from "./NetflixSyncHost";
import { useLayout } from "../../layout";
import { addOneStarted, setStarted, startedKey, useStarted } from "../started";
import { addOneMyList, addPickedMyList, forgetMyListPlatform, setMyList, useMyList } from "../mylist";
import { myListKey, myListResolve, type MyListItem } from "@/core/mylist";

/**
 * ====== 🆕 صفحةُ نتفليكس — الفكرةُ «ب»، لوحةُ الملخّص (التصاميمُ المعتمدة ٢٥ نوفمبر: «اعتمد») ======
 *
 * - **غيرُ مربوطة**: ورقةُ الموافقة بنقاطها الأربع (بلا تحذير — أحمد «شيل التحذير»)، ثمّ صفحةُ دخول نتفليكس نفسُها كاملةَ الشاشة،
 *   ثمّ اختيارُ الملفّ (بلا «تم») تحت مدار الربط ⇐ يُقرأ السجلُّ ليُعدّ، ثمّ سؤالُ الاستيراد («استيراد الكل» · «من الآن فقط» بشرح كلٍّ منهما).
 * - **مربوطة**: رأسٌ في سطر، والأرقامُ الثلاثة، وبطاقةُ المزامنة (زرٌّ صغير · شريطٌ أثناءها · «توقّفت المزامنة» بعد انتهاء الجلسة)،
 *   ثمّ «السجلّ» (ما دخل · لم نطابقه · بدأته ولم تكمله) و«الربط» (غيّر الملفّ الشخصي · فك الربط).
 * - **للمجانيّ**: الربطُ لـLoopz+ (أحمد «٣ب») — بابُ الاشتراك.
 */
type Overlay = null | "consent" | "login" | "ask" | "unlink" | "added" | "unmatched" | "partial" | "mylist";
export type LoginWhy = "link" | "relogin" | "profile";

/**
 * 🆕 المهمّة ٥٥٧ — **ما يختلف بين منصّةٍ وأخرى**: صفحةُ نتفليكس صارت صفحةَ كلِّ منصّة (`PlatformScreen`) حين جاءت OSN+ — نسختان
 * منها كانتا ستتباعدان. هنا الاسمُ، ومضيفُ المزامنة، وملفُّ الجهاز، والربطُ والفكّ، وصفحةُ الدخول، والجملُ التي تسمّي المنصّة.
 */
export type PlatformLoginProps = {
  why: LoginWhy;
  d: DeviceLinksState | undefined;
  onClose: () => void;
  /** اختار ملفَّه: اسمُه، وما يعدّ ما فيه للسؤال */
  onFound: (name: string, count: () => Promise<{ episodes: number; movies: number }>) => void;
  /**
   * 🆕 المهمّة ٩٨٠ — أين بلغ العضوُ في صفحة المنصّة (كلمةٌ من `[\w.-]{1,16}`: `start` · `amazon.mfa` · `gate` · `social` …) وكم مرّةً
   * نُقل إلى صفحة الدخول. اختياريّ: منصّةٌ لا تقوله تُقاس بإغلاقها ومدّتها وحدهما.
   */
  onStage?: (stage: string, signins?: number) => void;
};
export type PlatformDriver = {
  platform: PlatformKind;
  name: string;
  useSync: () => NfxSyncState;
  requestSync: (kind: "auto" | "manual" | "import") => boolean;
  requestSignOut: () => Promise<void>;
  readLocal: (uid: string) => NfxLocal;
  writeLocal: (uid: string, patch: Partial<NfxLocal>) => NfxLocal;
  clearLocal: (uid: string) => void;
  link: (profileLabel: string, importAll: boolean) => Promise<void>;
  unlink: () => Promise<void>;
  useAdded: (enabled: boolean) => { data?: NetflixAddedList };
  Login: (p: PlatformLoginProps) => React.ReactElement;
  str: { consentLead: string; consent1Title: string; consent1Sub: string; continue_: string; importLaterNote: string; stoppedSub: string; profileSub: string; added: (episodes: number, movies: number) => string };
};

/** صفحةُ دخول نتفليكس بشكل المنصّات: تختار الملفَّ، ثمّ يُعدّ السجلُّ للسؤال */
function NetflixLogin({ why, d, onClose, onFound }: PlatformLoginProps) {
  return (
    <LoginOverlay
      start={why === "profile" ? NETFLIX_GATE : NETFLIX_LOGIN}
      d={d}
      onClose={onClose}
      onReady={async (web, ready) =>
        onFound(ready.name, async () => {
          const items = (await readHistory(web, ready, null)) ?? [];
          return { episodes: items.filter((i) => i.kind === "episode").length, movies: items.filter((i) => i.kind === "movie").length };
        })
      }
    />
  );
}

export function NetflixScreen() {
  const { t } = useApp();
  const drv = useMemo<PlatformDriver>(
    () => ({
      platform: "netflix",
      name: "Netflix",
      useSync: useNetflixSync,
      requestSync: requestNetflixSync,
      requestSignOut: requestNetflixSignOut,
      readLocal,
      writeLocal,
      clearLocal,
      link: linkNetflix,
      unlink: unlinkNetflix,
      useAdded: useNetflixAdded,
      Login: NetflixLogin,
      str: {
        consentLead: t.nfxConsentLead,
        consent1Title: t.nfxConsent1Title,
        consent1Sub: t.nfxConsent1Sub,
        continue_: t.nfxContinue,
        importLaterNote: t.nfxImportLaterNote,
        stoppedSub: t.nfxStoppedSub,
        profileSub: t.nfxProfileSub,
        added: t.nfxAdded,
      },
    }),
    [t],
  );
  return <PlatformScreen drv={drv} />;
}

export function PlatformScreen({ drv }: { drv: PlatformDriver }) {
  const { t, tokens, me } = useApp();
  const lay = useLayout();
  const router = useRouter();
  /* 🆕 T731 — فُتحت من الصفحة الثانية في الترحيب («اربط منصّاتك»): بعد الربط تعود إليها — لا تبقى في لوحة المنصّة */
  const { from, act } = useLocalSearchParams<{ from?: string; act?: string }>();
  const toast = useRef<ToastHostRef>(null);
  const q = useLinks();
  const d = q.data;
  const nfx = d?.platforms?.find((p) => p.platform === drv.platform) ?? null;
  const sync = drv.useSync();
  /* 🆕 T552 — «ما دخل» من المكتبة على الخادم، لا من ملفّ الجهاز — يطابق الأرقامَ فوقها ولا يُمسح بإعادة الربط */
  const added = drv.useAdded(!!nfx);
  const uid = me?.id ?? "";
  const [local, setLocal] = useState<NfxLocal>(() => (uid ? drv.readLocal(uid) : {}));
  /* 🆕 T851 — مع الخطّافات قبل أيِّ رجوعٍ مبكّر (قاعدةُ الخطّافات — المراجعةُ المستقلّة: كان بعدها فينهار الرسمُ حين تصل الحال) */
  const myList = useMyList(uid);
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [why, setWhy] = useState<LoginWhy>("link");
  const [found, setFound] = useState<{ name: string; episodes: number; movies: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const say = (e: unknown) => toast.current?.say(messageOf(e, t as unknown as Record<string, unknown>, t.apiInternal));
  /* 🆕 T579 — «إضافة مشاهداتي تلقائياً»: يتبدّل في الحال، ويرجع إن رفضه الخادم */
  const [autoAdd, setAutoAdd] = useState<boolean | null>(null);
  const flipAuto = async (next: boolean) => {
    setAutoAdd(next);
    try {
      await setPlatformAutoAdd(drv.platform, next);
    } catch (e) {
      setAutoAdd(!next);
      say(e);
    }
  };

  /* بعد كلِّ مزامنة: ملفُّ الجهاز يُقرأ من جديد، ونتيجةُ «زامن الآن» تُقال هنا */
  const lastAt = useRef(sync.last?.at ?? 0);
  /* 🆕 T799 — «وصل الآن: …» تحت «آخر مزامنة» في البطاقة بعد «زامن الآن» (بدل الرسالة) — يُمحى بمزامنةٍ لا جديدَ فيها أو فاشلة */
  const [arrived, setArrived] = useState<string | null>(null);
  useEffect(() => {
    if (!sync.last || sync.last.at === lastAt.current) return;
    lastAt.current = sync.last.at;
    if (uid) setLocal(drv.readLocal(uid));
    const o = sync.last.outcome;
    /* التلقائيّةُ صامتة (الخادمُ يُشعر بما أُضيف) — 🆕 المهمّة ٧٣٨: إلّا فشلاً والعضوُ في الصفحة يرى بطاقتَها تُطوى: يُقال له بالأحمر لا تختفي بصمت */
    if (sync.last.kind === "auto" && o.ok) {
      /* T799 — مزامنةُ الفتح بعد «زامن الآن» تجعل «وصل الآن» قديماً تحت «آخر مزامنة: الآن» — يُمحى */
      setArrived(null);
      return;
    }
    /* 🆕 المهمّة ٥٦١ — «زامن الآن» يسمّي ما وصل — ↪️ T799 (أحمد ٦ ديسمبر بالأحمر على الرسالة · «٣ب»): **سطرٌ أخضر في البطاقة لا رسالةٌ
       فوق الصفحة** — كانت جملةً طويلةً تغطّي «فكّ الربط» ستَّ ثوانٍ. السطرُ يبقى ما دامت الصفحةُ مفتوحة، و«آخر ما أُضيف» تحته يسمّي الأعمال */
    setArrived(o.ok && o.episodes + o.movies > 0 ? t.syncArrivedNow(o.episodes, o.movies) : null);
    if (o.ok && o.episodes + o.movies > 0) {
      /* لا رسالة — السطرُ الأخضر يقولها */
    } else if (o.ok && o.asked) toast.current?.say(t.nfxAskedToast(o.asked), undefined, 4000, "info");
    /* 🆕 T662 (أحمد ٣٠ نوفمبر: «ما لقى عمل جاي بالاحمر، المفترض بالرصاصي»): وُجد عملٌ أخضر · لا جديدَ رصاصيّ · فشلٌ أحمر —
       كان «لا جديد» بلا لونٍ فلبس لونَ الخطأ الافتراضيّ */
    else if (o.ok) toast.current?.say(t.nfxNothingNew, undefined, undefined, "info");
    /* «profile» تقوله بطاقةُ المزامنة بزرّها — لا رسالةَ فوقها. والفشلُ يقول سببَه حين يُعرف */
    else if (o.reason !== "signed-out" && o.reason !== "stopped" && o.reason !== "profile")
      toast.current?.say(o.why === "login" ? t.disneyFailLogin : o.why === "time" ? t.disneyFailTime : o.why === "page" ? t.syncFailPageOf(drv.name) : t.nfxSyncFailed, undefined, o.why ? 6000 : undefined, "error");
  }, [sync.last, uid, t, drv]);

  /* غيرُ مربوطة ⇐ ورقةُ الموافقة أوّلَ ما تُفتح الصفحة (🆕 T551 — للجميع) */
  const asked = useRef(false);
  useEffect(() => {
    if (!d || asked.current) return;
    asked.current = true;
    if (!nfx) setOverlay("consent");
  }, [d, nfx]);

  /* 🆕 المهمّة ٩٨٠ — **نافذةُ دخولٍ أُغلقت قبل أن تكتمل**: علامةٌ بنوع `<منصّة>.login` ونتيجةِ `closed`، ومعها أين وقف وكم مضى. الخادمُ يكتبها
     في «فشل الربط» باسم صاحبها إن مضى فيها (`core/linkFailures.ts`) ويُبلغه بما يفعل — عضوُ ١١ ديسمبر أغلقها ستَّ مرّاتٍ ولم يعرف أحد */
  const login = useRef({ at: 0, stage: "start", signins: 0, found: false, why: "link" as LoginWhy });
  const onStage = useCallback((stage: string, signins?: number) => {
    login.current.stage = /^[\w.-]{1,16}$/.test(stage) ? stage : "-";
    if (typeof signins === "number") login.current.signins = signins;
  }, []);
  const markClosed = useCallback(() => {
    const l = login.current;
    if (l.at && !l.found) mark("nfx.sync", Math.min(600_000, Date.now() - l.at), { kind: `${drv.platform}.login`, result: "closed", stg: l.stage, count: l.signins, src: l.why });
    l.at = 0;
  }, [drv.platform]);
  const closeLogin = useCallback(() => {
    markClosed();
    setOverlay(null);
  }, [markClosed]);
  /* والخروجُ من الصفحة كلِّها والنافذةُ مفتوحة (زرُّ الرجوع في أندرويد أو سحبةُ الرجوع) إغلاقٌ كذلك */
  const markClosedRef = useRef(markClosed);
  markClosedRef.current = markClosed;
  useEffect(() => () => markClosedRef.current(), []);

  const openLogin = (w: LoginWhy) => {
    login.current = { at: Date.now(), stage: "start", signins: 0, found: false, why: w };
    setWhy(w);
    setOverlay("login");
  };
  /* 🆕 T758 — من بطاقة المزامنة في صفحة الربط: «سجّل الدخول» و«اختر ملفك» يفتحان نافذةَ الدخول هنا مباشرة، مرّةً واحدة */
  const acted = useRef(false);
  useEffect(() => {
    if (acted.current || !nfx || (act !== "relogin" && act !== "profile")) return;
    acted.current = true;
    login.current = { at: Date.now(), stage: "start", signins: 0, found: false, why: act };
    setWhy(act);
    setOverlay("login");
  }, [act, nfx]);

  /* 🆕 T758 — «جديد» في «آخر ما أُضيف»: ما شوهد بعد آخر زيارةٍ للصفحة. العلامةُ تُقرأ مرّةً عند الفتح (فلا تختفي الأوسمةُ والعضوُ
     ينظر إليها) وتُحدَّث بأحدث ما رآه — وأوّلُ زيارةٍ بلا علامةٍ لا تَسِم القديمَ كلَّه */
  const seenAt = useRef<string | null>(null);
  const seenRead = useRef(false);
  if (!seenRead.current && uid) {
    seenRead.current = true;
    seenAt.current = drv.readLocal(uid).seen ?? null;
  }
  const newest = added.data?.items?.[0]?.at;
  useEffect(() => {
    if (!uid || !newest) return;
    const cur = drv.readLocal(uid).seen;
    if (!cur || Date.parse(newest) > Date.parse(cur)) drv.writeLocal(uid, { seen: newest });
  }, [uid, newest, drv]);

  /* الدخولُ واختيارُ الملفّ ⇐ ما فيه يُعدّ للسؤال (إعادةُ الدخول للملفّ نفسِه لا تسأل). القراءةُ للعدّ في صفحة كلِّ منصّة (`count`) */
  const onFound = useCallback(
    async (name: string, count: () => Promise<{ episodes: number; movies: number }>) => {
      login.current.found = true;
      if (uid) setLocal(drv.writeLocal(uid, { expired: false, profile: false, loginFails: 0 }));
      if (why === "relogin" && nfx?.profile_label && nfx.profile_label === name) {
        setOverlay(null);
        drv.requestSync("manual");
        return;
      }
      const n = await count();
      setFound({ name, episodes: n.episodes, movies: n.movies });
      setOverlay("ask");
    },
    [uid, why, nfx?.profile_label, drv],
  );

  const choose = async (importAll: boolean) => {
    if (!found) return;
    setBusy(true);
    try {
      await drv.link(found.name, importAll);
      haptic.pick();
      setOverlay(null);
      /* 🆕 T851 — «قائمتي» ملفٍّ سابقٍ لا تبقى لملفٍّ جديد: تُقرأ في أوّل مزامنةٍ له */
      if (uid) setLocal(drv.writeLocal(uid, { added: [], unmatched: [], partial: [], mylist: undefined, mylistMore: undefined, mylistAt: undefined }));
      if (uid) void forgetMyListPlatform(uid, drv.platform);
      if (importAll) drv.requestSync("import");
      if (from === "welcome") router.back();
    } catch (e) {
      say(e);
    } finally {
      setBusy(false);
    }
  };

  const unlink = async () => {
    try {
      await drv.requestSignOut();
      await drv.unlink();
      if (uid) drv.clearLocal(uid);
      setOverlay(null);
      router.back();
    } catch (e) {
      say(e);
    }
  };

  const sheets = (
    <>
      {overlay === "consent" ? <ConsentSheet drv={drv} onClose={() => (nfx ? setOverlay(null) : router.back())} onContinue={() => openLogin("link")} /> : null}
      {overlay === "login" ? <drv.Login why={why} d={d} onClose={closeLogin} onFound={(n, c) => void onFound(n, c)} onStage={onStage} /> : null}
      {/* 🆕 السؤالُ يطلع فوق مدار الربط نفسِه — لا تعود صفحةُ نتفليكس بينهما (التصميمُ المعتمد «و١») */}
      {overlay === "ask" && found ? <LinkingCover d={d} platform={drv.platform} reading={false} /> : null}
      {overlay === "ask" && found ? <AskSheet drv={drv} found={found} busy={busy} onClose={() => setOverlay(null)} onChoose={(a) => void choose(a)} /> : null}
      {overlay === "unlink" ? <UnlinkSheet name={drv.name} works={nfx?.works ?? 0} onClose={() => setOverlay(null)} onConfirm={unlink} /> : null}
      {overlay === "added" ? (
        (() => {
          const rows = added.data?.items ?? [];
          const c = addedCounts(rows);
          return <AddedSheet rows={rows} sub={t.addedSubCount(c.episodes, c.movies)} onClose={() => setOverlay(null)} />;
        })()
      ) : null}
      {overlay === "unmatched" ? <ListSheet title={t.nfxUnmatched} note={t.nfxUnmatchedNote} rows={(local.unmatched ?? []).map((u) => ({ title: u }))} onClose={() => setOverlay(null)} /> : null}
      {overlay === "partial" ? <StartedSheet platform={drv.platform} uid={uid} partial={local.partial ?? []} onClose={() => setOverlay(null)} /> : null}
      {overlay === "mylist" ? <MyListSheet platform={drv.platform} uid={uid} items={local.mylist ?? []} more={!!local.mylistMore} onClose={() => setOverlay(null)} /> : null}
    </>
  );

  if (!d && !q.isError) {
    return (
      <SettingsScreen title="" toast={toast}>
        <RowsSkeleton rows={3} />
      </SettingsScreen>
    );
  }
  if (!d || !d.ready) {
    return (
      <SettingsScreen title={drv.name} toast={toast}>
        <Button label={t.errorRetry} variant="ghost" onPress={() => void q.refetch()} />
      </SettingsScreen>
    );
  }

  /* 🗑️ T551 — بابُ الاشتراك للمجّانيّ خرج: نتفليكس تُربط في خانته الواحدة (أحمد ٢٥ نوفمبر)، والممتلئةُ يردّها الخادم «فك ربط تطبيقك أولاً» */

  /* غيرُ مربوطة: الموافقةُ فوق صفحةٍ فارغةٍ هادئة */
  if (!nfx) {
    return (
      <SettingsScreen title={drv.name} toast={toast} overlay={sheets}>
        <View style={{ alignItems: "center", gap: 12, paddingTop: 12 }}>
          <PlatformMark platform={drv.platform} size={64} />
          <Text size={14} muted style={{ textAlign: "center", lineHeight: 22 }}>{drv.str.consentLead}</Text>
          <Button label={drv.str.continue_} onPress={() => setOverlay("consent")} />
        </View>
      </SettingsScreen>
    );
  }

  const expired = !!local.expired;
  const needProfile = !expired && !!local.profile;
  const running = !!sync.job && sync.job.kind !== "signout";
  const counts = nfx.counts ?? { shows: 0, episodes: 0, movies: 0 };
  const wide = lay.tier === "tabletLandscape";
  const items = added.data?.items ?? [];
  const warn = expired || needProfile;

  /* ───── 🆕 T758 — **البطاقةُ الرئيسيّة** (التصميمُ المعتمد ٤ ديسمبر): الشعارُ والاسمُ والحالةُ والملخّصُ، وتحتها المزامنة —
     كانت أربعَ كتل (رأسٌ وحبّةٌ ومربّعاتُ أرقامٍ ثلاثة وبطاقةُ مزامنة) و«0 أفلام» تأخذ مكاناً بلا معنى. الصفرُ لا يُكتب ───── */
  const status = nfx.stopped
    ? { label: t.linksStopped, color: tokens.muted }
    : warn
      ? { label: t.nfxStoppedTitle, color: tokens.accent2 }
      : { label: nfx.profile_label ? t.linkedProfile(nfx.profile_label) : t.stremioLinked, color: tokens.success };
  const line2 = t.heroShowsMovies(counts.shows, counts.movies);
  const syncRow = running ? (
    <View style={{ flex: 1, minWidth: 0 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Text size={15} weight="700" style={{ flexShrink: 1 }}>{t.syncRunningOf(drv.name)}</Text>
        <Text size={13} weight="700" color={tokens.accent} style={{ marginStart: "auto", writingDirection: "ltr" }}>{`${sync.pct}%`}</Text>
      </View>
      <View style={{ height: 4, borderRadius: 2, backgroundColor: tokens.border, overflow: "hidden", marginTop: 9 }}>
        <View style={{ height: 4, width: `${Math.max(4, sync.pct)}%`, backgroundColor: tokens.accent }} />
      </View>
      <Text size={12.5} muted style={{ marginTop: 8 }}>{sync.phase === "reading" ? t.syncReadingOf(drv.name) : t.syncMatching}</Text>
    </View>
  ) : (
    <>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text size={15} weight="700">{needProfile ? t.nfxProfileTitle : expired ? t.syncExpiredOf(drv.name) : nfx.synced_at ? t.nfxLastSync(timeAgo(nfx.synced_at, t)) : t.nfxNeverSynced}</Text>
        {arrived && !needProfile && !expired ? (
          <Text size={12.5} weight="700" color={tokens.success} style={{ lineHeight: 18 }}>{arrived}</Text>
        ) : (
          <Text size={12.5} muted style={{ lineHeight: 18 }}>{needProfile ? drv.str.profileSub : expired ? (nfx.synced_at ? t.nfxLastSync(timeAgo(nfx.synced_at, t)) : drv.str.stoppedSub) : t.nfxNextSync}</Text>
        )}
      </View>
      {needProfile ? (
        <Button size="sm" label={t.nfxPickProfile} onPress={() => openLogin("profile")} />
      ) : expired ? (
        <Button size="sm" label={t.nfxRelogin} onPress={() => openLogin("relogin")} />
      ) : (
        <Button size="sm" variant="ghost" label={t.nfxSyncNow} disabled={nfx.stopped} onPress={() => drv.requestSync("manual")} />
      )}
    </>
  );
  const hero = (
    <View style={{ borderRadius: radius.card, borderWidth: 1, borderColor: warn ? tokens.accent2 + "59" : tokens.border, backgroundColor: tokens.surface, overflow: "hidden", padding: 16 }}>
      {/* وهجُ المنصّة بلونها في الزاوية — كوهجها في المدار وهي تُربط */}
      <Svg pointerEvents="none" width={260} height={200} style={{ position: "absolute", top: -60, end: -40 }}>
        <Defs>
          <RadialGradient id="tint" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={PLATFORM_TINT[drv.platform]} stopOpacity={0.26} />
            <Stop offset="1" stopColor={PLATFORM_TINT[drv.platform]} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <SvgRect x={0} y={0} width={260} height={200} fill="url(#tint)" />
      </Svg>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <PlatformMark platform={drv.platform} size={56} state={nfx.stopped ? "idle" : warn ? "alert" : "on"} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text size={22} weight="800" style={{ writingDirection: "ltr", textAlign: "left" }}>{drv.name}</Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 3 }}>
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: status.color }} />
            <Text size={13.5} muted numberOfLines={1} style={{ flexShrink: 1 }}>{status.label}</Text>
          </View>
        </View>
        {counts.episodes || line2 ? (
          <View style={{ alignItems: "flex-end", alignSelf: "flex-start", marginTop: 4 }}>
            {counts.episodes ? <Text size={15} weight="800">{t.heroEpisodes(counts.episodes)}</Text> : null}
            {line2 ? <Text size={12.5} muted>{line2}</Text> : null}
          </View>
        ) : null}
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 16, paddingTop: 14, minHeight: 44, borderTopWidth: 1, borderTopColor: tokens.divider }}>{syncRow}</View>
    </View>
  );

  /* «آخر ما أُضيف» بملصقاته — القسمُ يمتدّ إلى حافّتي الشاشة كصفوف الرئيسيّة */
  const rail = items.length ? (
    <View style={{ marginHorizontal: -PAGE_PAD, marginTop: 8 }}>
      <AddedRail rows={items} seen={seenAt.current} onAll={() => setOverlay("added")} />
    </View>
  ) : null;
  /* عنوانُ القسم كعناوين الرئيسيّة: ٢٤ فوقه (فجوةُ الصفحة ١٦ + ٨) و١٠ بينه وبين محتواه (هامشُه ٨ − ١٤ + الفجوة ١٦) */
  const heading = (title: string) => (
    <View style={{ marginHorizontal: -PAGE_PAD, marginTop: 8, marginBottom: -14 }}>
      <SectionHeader title={title} />
    </View>
  );
  const nUnmatched = local.unmatched?.length ?? 0;
  const nPartial = local.partial?.length ?? 0;
  const count = (n: number) => <Text size={14} weight="700" color={tokens.accent2}>{String(n)}</Text>;
  /* «يحتاج نظرك» لا يظهر إلّا وفيه شيء — والصفُّ الفارغ («0») لا يُرسم أبداً */
  const attention =
    nUnmatched || nPartial ? (
      <>
        {heading(t.attentionTitle)}
        <Group>
          {nUnmatched ? <Row icon="search" title={t.nfxUnmatched} subtitle={t.unmatchedSub} badge={count(nUnmatched)} onPress={() => setOverlay("unmatched")} /> : null}
          {nPartial ? <Row icon="pause" title={t.nfxPartial} subtitle={t.partialSub} badge={count(nPartial)} onPress={() => setOverlay("partial")} /> : null}
        </Group>
      </>
    ) : null;
  const settings = (
    <>
      {heading(t.nfxAutoAddGroup)}
      <Group>
        <Toggle icon="repeat" label={t.nfxAutoAdd} hint={t.nfxAutoAddHint} checked={autoAdd ?? nfx.auto_add !== false} onChange={() => void flipAuto(!(autoAdd ?? nfx.auto_add !== false))} />
        {/* 🆕 T851 — «قائمتي» في المنصّة: يظهر بعد أن تقرأها مزامنةٌ أوّلَ مرّة (المنصّاتُ التي تُقرأ قائمتُها وحدها) */}
        {local.mylist ? <Row icon="bookmark" title={t.myListRow(drv.name)} subtitle={myList.on ? t.myListSubOn : t.myListSubOff} badge={local.mylist.length ? count(local.mylist.length) : undefined} onPress={() => setOverlay("mylist")} /> : null}
        <Row icon="person" title={t.changeProfileOf(drv.name)} onPress={() => openLogin("profile")} />
        {nfx.since_at ? <Row icon="download" title={t.nfxImportPast} onPress={() => openLogin("profile")} /> : null}
      </Group>
    </>
  );
  /* فكُّ الربط نصٌّ أحمرُ في آخر الصفحة لا بطاقةٌ كاملة — لا يجذب ضغطةً بالخطأ */
  const unlinkLink = (
    <Pressable onPress={() => setOverlay("unlink")} accessibilityRole="button" hitSlop={8} style={({ pressed }) => ({ alignSelf: "center", paddingVertical: 12, paddingHorizontal: 16, opacity: pressed ? 0.6 : 1 })}>
      <Text size={15} weight="700" color={tokens.error}>{t.unlinkOf(drv.name)}</Text>
    </Pressable>
  );

  /* 🆕 T758 — بلا اسمٍ في الشريط: الاسمُ في البطاقة الرئيسيّة تحته (التصميمُ المعتمد) — والتحميلُ مثلُه فلا يظهر ثمّ يختفي */
  return (
    <SettingsScreen title="" toast={toast} overlay={sheets}>
      {wide ? (
        <>
          {hero}
          {rail}
          <View style={{ flexDirection: "row", gap: 28, alignItems: "flex-start" }}>
            <View style={{ flex: 1, minWidth: 0, gap: 16 }}>{attention ?? settings}</View>
            {attention ? <View style={{ flex: 1, minWidth: 0, gap: 16 }}>{settings}</View> : <View style={{ flex: 1 }} />}
          </View>
          {unlinkLink}
        </>
      ) : lay.tablet ? (
        /* 🆕 T752 — عمودٌ في الوسط بعرض ٧٢٠ على الآيباد عموديّاً */
        <View style={{ width: "100%", maxWidth: 720, alignSelf: "center", gap: 16 }}>
          {hero}
          {rail}
          {attention}
          {settings}
          {unlinkLink}
        </View>
      ) : (
        <>
          {hero}
          {rail}
          {attention}
          {settings}
          {unlinkLink}
        </>
      )}
    </SettingsScreen>
  );
}

/** ورقةُ الموافقة — النقاطُ الأربع كما اعتُمدت، بلا تحذير */
function ConsentSheet({ drv, onClose, onContinue }: { drv: PlatformDriver; onClose: () => void; onContinue: () => void }) {
  const { t, tokens } = useApp();
  const points: [IconName, string, string][] = [
    ["lock", drv.str.consent1Title, drv.str.consent1Sub],
    ["shield", t.nfxConsent2Title, t.nfxConsent2Sub],
    ["check", t.nfxConsent3Title, t.nfxConsent3Sub],
    ["repeat", t.nfxConsent4Title, t.nfxConsent4Sub],
  ];
  return (
    <Sheet title={`${t.linksLinkAction(drv.name)}`} onClose={onClose}>
      <View style={{ gap: 4 }}>
        <Text size={14} muted style={{ lineHeight: 21, marginBottom: 6 }}>{drv.str.consentLead}</Text>
        {points.map(([icon, title, sub]) => (
          <View key={title} style={{ flexDirection: "row", gap: 12, alignItems: "flex-start", paddingVertical: 8 }}>
            <View style={{ width: 34, height: 34, borderRadius: radius.control, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface, alignItems: "center", justifyContent: "center" }}>
              <Icon name={icon} size={17} color={tokens.fg} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text size={15} weight="700">{title}</Text>
              <Text size={13} muted style={{ lineHeight: 20, marginTop: 2 }}>{sub}</Text>
            </View>
          </View>
        ))}
        <View style={{ height: 12 }} />
        <Button label={drv.str.continue_} onPress={onContinue} />
        <Button label={t.introLater} variant="ghost" onPress={onClose} />
      </View>
    </Sheet>
  );
}

/**
 * صفحةُ دخول نتفليكس كاملةَ الشاشة — شريطٌ علويٌّ فيه الإغلاقُ وسطرُ الإرشاد، **بلا زرّ «تم»** (أحمد ٢٥ نوفمبر «٢ب»): اختيارُ الملفّ
 * الشخصيّ هو الانتهاء. السكربتُ يقول حالَ الصفحة («gate»: «مَن يشاهد؟» أو رمزُ القفل · «browse»: الرئيسيّةُ مستقرّة)، وهنا القرار:
 * - رأينا «مَن يشاهد؟» ثمّ الرئيسيّة ⇐ اختار ملفَّه: إلى صفحة السجلّ، فتقرأ الملفَّ المختار.
 * - الرئيسيّةُ بلا «مَن يشاهد؟» (كان مسجّلاً من قبل فدخلت نتفليكس بآخر ملفّ) ⇐ نفتح «مَن يشاهد؟» مرّةً، فلا يُقرأ ملفٌّ لم يختره.
 * - 🆕 T553 **لحظةَ دخول صفحاتها الداخليّة بعد الدخول** (أحمد ٢٥ نوفمبر «ما ابغاها تجي»): نتفليكس بعد الرمز تفتح رئيسيّتَها بآخر ملفّ، وكانت تبقى
 *   أمامه نحو ستّ ثوانٍ (تحميلُها الثقيل + انتظارُ استقرارها + التحويل) — فيغطّيها غطاءٌ قصيرٌ (خلفيّةُ التطبيق ومؤشّرٌ صغير) ونطلب
 *   «مَن يشاهد؟» فوراً، ويرتفع حين تظهر. وله حدٌّ (عشرُ ثوانٍ) يرتفع بعده فلا يعلق أمام شاشةٍ فارغة، ومدّتُه تُقاس.
 */
export function LoginOverlay({ start, d, onClose, onReady }: { start: string; d: DeviceLinksState | undefined; onClose: () => void; onReady: (web: NetflixWebRef, r: NfxReady) => Promise<void> }) {
  const { t, tokens } = useApp();
  const insets = useSafeAreaInsets();
  const web = useRef<NetflixWebRef>(null);
  const [waiting, setWaiting] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const gateSeen = useRef(false);
  const sentToGate = useRef(false);
  /* 🆕 شاشةُ التحميل (مدارُ الربط «و١»، أحمد ٢٥ نوفمبر): تغطّي نتفليكس لحظةَ اختفاء «مَن يشاهد؟» وتبقى حتى السؤال —
     فلا يرى المشتركُ رئيسيّةَ نتفليكس ولا صفحةَ السجلّ البيضاء. والصفحةُ تعمل تحتها كما هي */
  const [cover, setCover] = useState(false);
  /* 🆕 T553 — الغطاءُ القصير بين الدخول و«مَن يشاهد؟»: متى بدأ (لقياس مدّته)، وهل كانت آخرُ صفحةٍ داخليّة (لنعرف أنّه دخل لتوّه) */
  const [gap, setGap] = useState(false);
  const gapAt = useRef(0);
  const gapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wasInner = useRef(false);
  const endGap = useCallback((result: string) => {
    if (!gapAt.current) return;
    if (gapTimer.current) clearTimeout(gapTimer.current);
    gapTimer.current = null;
    /* داخل قياس `nfx.sync` بنوعٍ خاصّ («gate») — لا اسمَ جديدَ في قائمة الخادم، ويُفصل عن المزامنات بنوعه */
    mark("nfx.sync", Date.now() - gapAt.current, { kind: "gate", result });
    gapAt.current = 0;
    setGap(false);
  }, []);
  useEffect(
    () => () => {
      if (gapTimer.current) clearTimeout(gapTimer.current);
    },
    [],
  );
  return (
    <View style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0, backgroundColor: tokens.bg, paddingTop: insets.top }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: tokens.border }}>
        <Pressable onPress={onClose} hitSlop={8} accessibilityLabel={t.closeLabel} style={{ width: 36, height: 36, alignItems: "center", justifyContent: "center" }}>
          <Icon name="close" size={18} color={tokens.muted} />
        </Pressable>
        <Text size={13} muted style={{ flex: 1, lineHeight: 18 }}>{note ?? (cover || waiting ? "" : t.nfxLoginHint)}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <NetflixWeb
          ref={web}
          url={start}
          mode="visible"
          onNav={(u) => {
            /* 🆕 T553 — دخل لتوّه صفحةً داخليّة (الرئيسيّة أو «مَن يشاهد؟»، وقد تسبقها لغةُ البلد `/sa/…`) ولم يرَ «مَن يشاهد؟» بعد:
               غطاءٌ وطلبُها فوراً. الحكمُ بالدخول إلى الداخل لا بمغادرة صفحةٍ بعينها — مسارُ صفحة رمز البريد لم يُقَس. وإن ضاع
               الطلبُ (الصفحةُ تتبدّل) فالفرعُ القديم («browse» بلا «مَن يشاهد؟») يطلبها، والغطاءُ يحجب ما بينهما */
            /* المسارُ بنصٍّ لا بـ`URL` — `pathname` فيه ناقصٌ على بعض نسخ React Native */
            const path = u.replace(/^https?:\/\/[^/]+/i, "").split(/[?#]/)[0] || "/";
            const inner = /^(\/[a-z]{2}(-[a-z]{2})?)?\/(browse|profilesgate|profiles)(\/|$)/i.test(path);
            const entered = inner && !wasInner.current;
            wasInner.current = inner;
            if (!entered || gateSeen.current || waiting || gapAt.current) return;
            gapAt.current = Date.now();
            setGap(true);
            gapTimer.current = setTimeout(() => endGap("timeout"), 10_000);
            if (!/\/profilesgate(\/|$)/i.test(path)) web.current?.go(NETFLIX_GATE);
          }}
          onReady={(r) => {
            if (!waiting) return;
            void onReady(web.current as NetflixWebRef, r);
          }}
          onPageState={(s) => {
            if (s === "gate") {
              gateSeen.current = true;
              endGap("gate");
              /* أرسلناه إلى السجلّ فسألت نتفليكس «مَن يشاهد؟»، أو ظهرت خاناتُ الرمز: لا ملفَّ مختاراً بعد — ترتفع التغطية
                 وينتظر اختيارَه من جديد */
              if (waiting) setWaiting(false);
              setCover(false);
              return;
            }
            if (s === "pin") {
              /* رمزُ قفل الملفّ: العضوُ يكتبه بنفسه — التغطيةُ ترتفع ولا يُحسب اختيارٌ بعد */
              endGap("pin");
              if (waiting) setWaiting(false);
              setCover(false);
              return;
            }
            if (s === "left") {
              setCover(true);
              return;
            }
            if (s === "browse" && !waiting) {
              if (gateSeen.current || sentToGate.current) {
                /* «مَن يشاهد؟» لم تظهر بعد طلبها (ملفٌّ واحد؟): مدارُ القراءة يحلّ محلَّ الغطاء القصير */
                endGap("browse");
                setCover(true);
                setWaiting(true);
                setNote(null);
                web.current?.go(NETFLIX_VIEWED);
              } else {
                sentToGate.current = true;
                web.current?.go(NETFLIX_GATE);
              }
              return;
            }
            if (s === "signed-out") endGap("out");
            if (!waiting) return;
            if (s === "signed-out" || s === "no-profile") {
              /* عاد إلى الدخول أو لا ملفّ: يبدأ من جديد — والاختيارُ القادم يُرى من أوّله */
              setWaiting(false);
              setCover(false);
              gateSeen.current = false;
              sentToGate.current = false;
              setNote(t.nfxNotSignedIn);
            }
          }}
        />
        {cover ? <LinkingCover d={d} reading /> : gap ? (
          <View style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0, backgroundColor: tokens.bg, alignItems: "center", justifyContent: "center" }}>
            <ActivityIndicator size="small" color={tokens.accent} />
          </View>
        ) : null}
      </View>
    </View>
  );
}

/**
 * 🆕 **شاشةُ التحميل — مدارُ الربط** (التصميمُ «و١»، أحمد ٢٥ نوفمبر «١أ نفذ»): مدارُ المشترك كما في صفحة الربط، أجهزتُه باهتة،
 * ونتفليكس تتوهّج في خانتها بخطٍّ متقطّعٍ تجري عليه النقاط، وتحته حبّةُ «نقرأ سجلّك…». وخلف سؤال الاستيراد تبقى بلا الحبّة.
 */
export function LinkingCover({ d, reading, platform = "netflix" }: { d: DeviceLinksState | undefined; reading: boolean; platform?: PlatformKind }) {
  const { t, tokens } = useApp();
  const { width } = useWindowDimensions();
  return (
    <View style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0, backgroundColor: tokens.bg, alignItems: "center", justifyContent: "center", gap: 22 }}>
      {d ? <Orbit d={d} width={width} linking={platform} onSlot={() => undefined} onHold={() => undefined} /> : null}
      {reading ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, borderRadius: radius.pill, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface, paddingHorizontal: 14, paddingVertical: 7 }}>
          <ActivityIndicator size="small" color={tokens.accent} />
          <Text size={13} weight="700">{t.nfxReading}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** سؤالُ الاستيراد — كما اعتُمد: العددُ، وشرحُ الزرّين بخطٍّ عريضٍ لاسم كلٍّ منهما، والزرّان، والسطرُ الأخير */
function AskSheet({ drv, found, busy, onClose, onChoose }: { drv: PlatformDriver; found: { name: string; episodes: number; movies: number }; busy: boolean; onClose: () => void; onChoose: (importAll: boolean) => void }) {
  const { t, tokens } = useApp();
  return (
    <Sheet
      title={t.nfxAskTitle}
      onClose={onClose}
      header={
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <PlatformMark platform={drv.platform} size={40} state="on" />
          <View>
            <Text size={15} weight="700">{t.nfxLinkedHead}</Text>
            {found.name ? <Text size={13} muted>{t.nfxProfile(found.name)}</Text> : null}
          </View>
        </View>
      }
    >
      <View style={{ gap: 12 }}>
        <Text size={20} weight="800">{t.nfxAskTitle}</Text>
        <Text size={14} muted style={{ lineHeight: 22 }}>{t.nfxAskFound(found.episodes, found.movies)}</Text>
        <View style={{ borderRadius: radius.card, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface, padding: 14, gap: 8 }}>
          <Text size={13} muted style={{ lineHeight: 21 }}>
            <Text size={13} weight="700">{`${t.nfxImportAll}: `}</Text>
            {t.nfxAskAllLine}
          </Text>
          <Text size={13} muted style={{ lineHeight: 21 }}>
            <Text size={13} weight="700">{`${t.nfxFromNow}: `}</Text>
            {t.nfxAskNowLine}
          </Text>
        </View>
        <Button label={t.nfxImportAll} busy={busy} onPress={() => onChoose(true)} />
        <Button label={t.nfxFromNow} variant="ghost" disabled={busy} onPress={() => onChoose(false)} />
        <Text size={12} muted style={{ textAlign: "center" }}>{drv.str.importLaterNote}</Text>
      </View>
    </Sheet>
  );
}

/**
 * 🆕 T851 — **صفُّ عملٍ في ورقة** («بدأته ولم تكمله» و«قائمتي»): ملصقُه واسمُه في Loopz، وسطرُ النوع، وشريطُ ما شوهد إن عُرف، و«أضف»
 * أو «أُضيف». صفٌّ واحدٌ للورقتين (لا نسختان منه — المراجعةُ المستقلّة).
 * مراجعةُ T799 — الصفُّ `View` والجزءُ الذي يفتح العمل `Pressable` بجانب الزرّ لا حولَه: صفٌّ قابلٌ للّمس كلُّه عنصرٌ واحدٌ لقارئ الشاشة فلا
 * يبلغ «أضف» داخله. والفاصلُ بين الصفوف يرسمه `Group`.
 */
function PickRow({ hit, name, sub, show, pct, done, busy, onOpen, onAdd }: { hit: ResolveResult | null; name: string; sub: string; show: boolean; pct: number | null; done: boolean; busy: boolean; onOpen: () => void; onAdd: () => void }) {
  const { t, tokens } = useApp();
  const router = useRouter();
  const poster = hit?.posterPath ? posterFor(hit.posterPath, 42) : null;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, paddingHorizontal: 14 }}>
      <Pressable
        disabled={!hit}
        onPress={() => {
          if (!hit) return;
          onOpen();
          router.push({ pathname: "/title/[kind]/[id]", params: { kind: hit.mediaType, id: String(hit.tmdbId), from: "links" } });
        }}
        accessibilityRole={hit ? "link" : "text"}
        accessibilityLabel={`${name} · ${sub}`}
        style={({ pressed }) => ({ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 12, opacity: pressed ? 0.75 : 1 })}
      >
        <View style={{ width: 42, height: 63, borderRadius: radius.sm, overflow: "hidden", backgroundColor: tokens.surface2, alignItems: "center", justifyContent: "center" }}>
          {/* الملصقُ زينةٌ: الاسمُ في وصف الصفّ نفسِه */}
          {poster ? <Image source={{ uri: poster }} alt="" accessible={false} style={{ width: 42, height: 63 }} contentFit="cover" /> : <Icon name={show ? "tv" : "film"} size={18} color={tokens.muted} />}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text size={14} weight="700" numberOfLines={2} autoDir style={{ lineHeight: 19 }}>{name}</Text>
          <Text size={12.5} muted numberOfLines={1} style={{ marginTop: 2 }}>{sub}</Text>
          {pct != null ? (
            <View style={{ height: 4, borderRadius: 2, backgroundColor: tokens.divider, overflow: "hidden", marginTop: 6 }}>
              <View style={{ width: `${Math.max(2, Math.min(100, pct))}%`, height: "100%", backgroundColor: tokens.accent }} />
            </View>
          ) : null}
        </View>
      </Pressable>
      {done ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
          <Icon name="check" size={14} color={tokens.success} />
          <Text size={13} weight="700" color={tokens.success}>{t.startedAdded}</Text>
        </View>
      ) : busy ? (
        <ActivityIndicator size="small" color={tokens.muted} />
      ) : (
        <Button size="sm" variant="ghost" label={t.startedAdd} onPress={onAdd} />
      )}
    </View>
  );
}

/**
 * 🆕 T769 — **«بدأته ولم تكمله»** (أحمد ٥ ديسمبر «ج»): مفتاحُ «أضف ما بدأته إلى مكتبتك» فوق القائمة — لكلِّ المنصّات المربوطة ومطفأٌ حتى
 * يُشغَّل («١ب ٢ب») — وكلُّ صفٍّ أُضيف يقول «أُضيف». صفٌّ واحدٌ لكلِّ عمل (`startedKey`): حلقاتُ المسلسل الواحد صفُّه بأحدثها.
 */
/**
 * ↪️ T799 (أحمد ٦ ديسمبر: «حسّنه ووضّحه وحط صور له» · «٤أ») — **كلُّ عملٍ بملصقه واسمه في لوبز** (لا الاسم كما سمّته المنصّة — قاعدةُ
 * الأسماء)، وسطرُ «فيلم · شاهدت ٦٢٪» بشريطه، و**زرُّ «أضف»** لكلِّ عملٍ وحدَه إلى «للمشاهدة». المنصّةُ لا تعطي إلّا الاسم، فالملصقُ
 * والاسمُ من بابِ المطابقة الذي يستعمله الاستيراد (`/api/v1/me/import/resolve`) — ما لم يُطابَق يبقى باسمه وبلا ملصقٍ ولا زرّ
 * (لن يُضاف). ولمسةُ الصفّ تفتح صفحةَ العمل لمن يريد أن يكمله.
 */
function StartedSheet({ platform, uid, partial, onClose }: { platform: PlatformKind; uid: string; partial: NonNullable<NfxLocal["partial"]>; onClose: () => void }) {
  const { t } = useApp();
  const st = useStarted(uid);
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState<ReadonlySet<string>>(() => new Set());
  /* حارسُ اللمسة المزدوجة بمرجعٍ لا بحالة: لمستان قبل الرسم التالي ترى الحالةَ القديمة */
  const addingRef = useRef(new Set<string>());
  const added = new Set(st.added);
  const rows = useMemo(() => {
    const seen = new Set<string>();
    return partial
      .filter((p) => {
        const k = startedKey(platform, p);
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      })
      .slice(0, 100);
  }, [partial, platform]);
  /* الملصقُ والاسمُ: دفعةٌ واحدةٌ لكلِّ أربعين، مرّةً لكلِّ فتحٍ للورقة (والنتيجةُ في الذاكرة ما دامت القائمةُ نفسَها) */
  const art = useQuery({
    queryKey: ["started-art", platform, rows.map((p) => startedKey(platform, p)).join("|")],
    /* مراجعةُ T799 — **دفعةٌ تفشل لا تُسقط الورقة**: ما طوبق يُرسم بملصقه، وما لم يُسأل عنه يبقى باسمه وزرُّه ظاهر (`addOneStarted`
       يطابق بنفسه ويعيد `false` إن لم يجد) */
    queryFn: async () => {
      const out = new Map<string, ResolveResult>();
      const reqs: ResolveRequest[] = rows.map((p) => (p.show ? { kind: "name-tv", name: p.show } : { kind: "name-movie", name: p.title }));
      for (let i = 0; i < reqs.length; i += IMPORT_CHUNK.resolve) {
        const slice = reqs.slice(i, i + IMPORT_CHUNK.resolve);
        try {
          const res = (await api<{ results: ResolveResult[] }>("/api/v1/me/import/resolve", { method: "POST", body: { requests: slice } })).data.results;
          res.forEach((r, n) => out.set(startedKey(platform, rows[i + n]), r));
        } catch {
          /* تُترك هذه الدفعة بأسمائها */
        }
      }
      return out;
    },
    enabled: rows.length > 0,
    staleTime: Infinity,
    retry: false,
  });
  const addOne = (p: NetflixPartial) => {
    const k = startedKey(platform, p);
    if (addingRef.current.has(k)) return;
    addingRef.current.add(k);
    haptic.pick();
    setAdding((s) => new Set(s).add(k));
    /* لم يُطابَق أو فشل الطلب ⇒ يبقى الزرّ كما كان فيُعاد بلمسة؛ ونجح ⇒ «أُضيف» من ملفّ «ما أُضيف» نفسِه */
    void addOneStarted(uid, platform, p)
      .then((ok) => {
        if (ok) haptic.success();
      })
      .finally(() => {
        addingRef.current.delete(k);
        setAdding((s) => {
          const n = new Set(s);
          n.delete(k);
          return n;
        });
      });
  };
  return (
    <Sheet title={t.nfxPartial} onClose={onClose} scroll>
      <View style={{ gap: 12, paddingBottom: 8 }}>
        <Text size={13} muted style={{ lineHeight: 20 }}>{st.on ? t.startedNoteOn : t.nfxPartialNote}</Text>
        <Group>
          <Toggle
            label={t.startedAutoTitle}
            hint={t.startedAutoHint}
            checked={st.on}
            disabled={busy || !uid}
            onChange={() => {
              haptic.pick();
              setBusy(true);
              void setStarted(uid, !st.on).finally(() => setBusy(false));
            }}
          />
        </Group>
        {rows.length ? (
          <Group>
            {rows.map((p, i) => {
              const k = startedKey(platform, p);
              const hit = art.data?.get(k) ?? null;
              const pct = p.share != null ? Math.round(p.share * 100) : null;
              const sub = [p.show ? t.typeSeries : t.typeMovie, p.show && p.season != null && p.episode != null ? t.seasonEpLine(p.season, p.episode) : null, pct != null ? t.startedWatchedPct(pct) : null].filter(Boolean).join(" · ");
              const done = added.has(k);
              const name = hit?.title?.trim() || p.show || p.title;
              return (
                <PickRow
                  key={`${k}-${i}`}
                  hit={hit}
                  name={name}
                  sub={sub}
                  show={!!p.show}
                  pct={pct}
                  done={done}
                  busy={adding.has(k) || (busy && st.on) || (art.isPending && !hit)}
                  onOpen={onClose}
                  onAdd={() => addOne(p)}
                />              );
            })}
          </Group>
        ) : (
          <Text size={14} muted style={{ textAlign: "center", paddingVertical: 12 }}>{t.nfxEmpty}</Text>
        )}
      </View>
    </Sheet>
  );
}

/**
 * 🆕 T851 — **ورقةُ «قائمتي»** (خالد ٨ ديسمبر «نفذ 3»): المفتاحُ فوق القائمة، ثمّ كلُّ عملٍ بملصقه واسمه في Loopz وزرُّ «أضف» لكلٍّ
 * وحده — أختُ ورقة «بدأته ولم تكمله» بصفّها وزرّها وبابِ مطابقتها نفسِه (`/api/v1/me/import/resolve`)، بلا سطر النسبة.
 */
function MyListSheet({ platform, uid, items, more, onClose }: { platform: PlatformKind; uid: string; items: MyListItem[]; more: boolean; onClose: () => void }) {
  const { t } = useApp();
  const st = useMyList(uid);
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState<ReadonlySet<string>>(() => new Set());
  const addingRef = useRef(new Set<string>());
  const added = new Set(st.added);
  const rows = useMemo(() => items.slice(0, 100), [items]);
  /* 🆕 T869 — العملُ الذي فيه أكثرُ من عملٍ بالاسم نفسِه: ورقةُ «أيّها تقصد؟» مكانَ القائمة حتى يختار العضو أو يرجع */
  const [choosing, setChoosing] = useState<MyListItem | null>(null);
  const art = useQuery({
    queryKey: ["mylist-art", "ev", platform, rows.map((i) => `${myListKey(platform, i)}:${i.cast?.length ?? 0}`).join("|")],
    queryFn: async () => {
      const out = new Map<string, ResolveResult>();
      const cands = new Map<string, MatchCand[]>();
      /* 🆕 T869 — الطلبُ نفسُه الذي تضيف به «قائمتي» (بالأدلّة): الملصقُ هنا هو العملُ الذي سيُضاف، لا أشهرُ عملٍ بالاسم */
      const reqs: ResolveRequest[] = rows.map((i) => myListResolve(i, 0));
      for (let n = 0; n < reqs.length; n += IMPORT_CHUNK.resolve) {
        const slice = reqs.slice(n, n + IMPORT_CHUNK.resolve);
        try {
          const res = (await api<{ results: ResolveResult[]; cands?: (MatchCand[] | null)[] }>("/api/v1/me/import/resolve", { method: "POST", body: { requests: slice } })).data;
          res.results.forEach((r, k) => out.set(myListKey(platform, rows[n + k]), r));
          (res.cands ?? []).forEach((c, k) => {
            if (c?.length) cands.set(myListKey(platform, rows[n + k]), c);
          });
        } catch {
          /* تُترك هذه الدفعةُ بأسمائها — وزرُّها يطابق بنفسه */
        }
      }
      return { out, cands };
    },
    enabled: rows.length > 0,
    staleTime: Infinity,
    retry: false,
  });
  const addOne = (it: MyListItem) => {
    const k = myListKey(platform, it);
    if (addingRef.current.has(k)) return;
    /* 🆕 T869 — لم تحسمه الأدلّة وله مرشّحون: يختار العضو بنفسه — لا يُضاف الأشهرُ بالاسم */
    if (!art.data?.out.get(k) && art.data?.cands.get(k)?.length) {
      haptic.pick();
      setChoosing(it);
      return;
    }
    addingRef.current.add(k);
    haptic.pick();
    setAdding((s) => new Set(s).add(k));
    void addOneMyList(uid, platform, it)
      .then((ok) => {
        if (ok) haptic.success();
      })
      .finally(() => {
        addingRef.current.delete(k);
        setAdding((s) => {
          const n = new Set(s);
          n.delete(k);
          return n;
        });
      });
  };
  const pick = (it: MyListItem, c: MatchCand) => {
    const k = myListKey(platform, it);
    if (addingRef.current.has(k)) return;
    addingRef.current.add(k);
    haptic.pick();
    setAdding((s) => new Set(s).add(k));
    void addPickedMyList(uid, platform, it, c)
      .then((ok) => {
        if (!ok) return;
        haptic.success();
        setChoosing(null);
      })
      .finally(() => {
        addingRef.current.delete(k);
        setAdding((s) => {
          const n = new Set(s);
          n.delete(k);
          return n;
        });
      });
  };
  if (choosing) {
    const k = myListKey(platform, choosing);
    const list = art.data?.cands.get(k) ?? [];
    return (
      <Sheet title={t.myListPickTitle} onClose={onClose} scroll>
        <View style={{ gap: 12, paddingBottom: 8 }}>
          <Text size={13} muted style={{ lineHeight: 20 }}>{t.myListPickNote}</Text>
          <Text size={14} weight="700" autoDir>{choosing.title}</Text>
          <Group>
            {list.map((c) => (
              <PickRow
                key={`${c.mediaType}-${c.tmdbId}`}
                hit={{ tmdbId: c.tmdbId, mediaType: c.mediaType, title: c.title, posterPath: c.posterPath }}
                name={c.title}
                sub={[c.mediaType === "tv" ? t.typeSeries : t.typeMovie, c.year ? String(c.year) : null].filter(Boolean).join(" · ")}
                show={c.mediaType === "tv"}
                pct={null}
                done={false}
                busy={adding.has(k)}
                onOpen={onClose}
                onAdd={() => pick(choosing, c)}
              />
            ))}
          </Group>
          <Button variant="ghost" label={t.myListPickBack} onPress={() => setChoosing(null)} />
        </View>
      </Sheet>
    );
  }
  return (
    <Sheet title={t.myListTitle} onClose={onClose} scroll>
      <View style={{ gap: 12, paddingBottom: 8 }}>
        <Text size={13} muted style={{ lineHeight: 20 }}>{t.myListNote}</Text>
        <Group>
          <Toggle
            label={t.myListAutoTitle}
            hint={t.myListAutoHint}
            checked={st.on}
            disabled={busy || !uid}
            onChange={() => {
              haptic.pick();
              setBusy(true);
              void setMyList(uid, !st.on).finally(() => setBusy(false));
            }}
          />
        </Group>
        {rows.length ? (
          <Group>
            {rows.map((it, i) => {
              const k = myListKey(platform, it);
              const hit = art.data?.out.get(k) ?? null;
              const sub = [it.kind === "show" ? t.typeSeries : t.typeMovie, it.year ? String(it.year) : null].filter(Boolean).join(" · ");
              const done = added.has(k);
              const name = hit?.title?.trim() || it.title;
              return (
                <PickRow
                  key={`${k}-${i}`}
                  hit={hit}
                  name={name}
                  sub={sub}
                  show={it.kind === "show"}
                  pct={null}
                  done={done}
                  busy={adding.has(k) || (busy && st.on) || (art.isPending && !hit)}
                  onOpen={onClose}
                  onAdd={() => addOne(it)}
                />              );
            })}
          </Group>
        ) : (
          <Text size={14} muted style={{ textAlign: "center", paddingVertical: 12 }}>{t.myListEmpty}</Text>
        )}
        {more ? <Text size={12.5} muted style={{ textAlign: "center" }}>{t.myListMore}</Text> : null}
      </View>
    </Sheet>
  );
}

/** قائمةٌ بسيطةٌ في ورقة — ما دخل · لم نطابقه */
export function ListSheet({ title, note, rows, onClose }: { title: string; note?: string; rows: { title: string; sub?: string }[]; onClose: () => void }) {
  const { t } = useApp();
  /* 🆕 T758 — الورقةُ تتمرّر: مئةُ صفٍّ كانت تُقصّ عند حدّ الورقة فلا يُرى إلّا أوّلُها */
  return (
    <Sheet title={title} onClose={onClose} scroll>
      <View style={{ gap: 12, paddingBottom: 8 }}>
        {note ? <Text size={13} muted style={{ lineHeight: 20 }}>{note}</Text> : null}
        {rows.length ? (
          <Group>
            {rows.slice(0, 100).map((r, i) => (
              <Row key={`${r.title}-${i}`} title={r.title} subtitle={r.sub} />
            ))}
          </Group>
        ) : (
          <Text size={14} muted style={{ textAlign: "center", paddingVertical: 12 }}>{t.nfxEmpty}</Text>
        )}
      </View>
    </Sheet>
  );
}
