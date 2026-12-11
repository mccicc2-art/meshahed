import React, { useCallback, useEffect, useMemo, useState } from "react";
import { BackHandler, FlatList, Keyboard, Platform, Pressable, View } from "react-native";
import { Image } from "expo-image";
import { useFocusEffect, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useInfiniteQuery, useQuery, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { api, queryClient, write } from "../api";
import { useApp } from "../state";
import { Button, Text, TopBar, TextInput } from "../ui";
import { radius } from "../theme";
import { SYSTEM_FONT_CAP } from "../fontScale";
import { StatusPill } from "../settings/ui";
import { IdentityBadges, NameRow, identityFlags } from "../IdentityBadges";
import { Icon } from "../icons";
import { haptic } from "../haptics";
import { ToastHost, type ToastHostRef } from "../HoldHost";
import { useHomeDoor } from "../homeDoor";
import { Sheet } from "../library/Sheet";
import { TabSlide, tabSwipeBlocksPress, useTabAim } from "../TabSlide";
import { useTabTrack } from "../TabUnderline";
import { openProfile } from "./open";
import { SIGNALS_KEY } from "../messages/MessagesScreen";
import { displayNameOf } from "@/core/people";
import { compactNum } from "@/core/i18n";
import type { FollowsPayload, FollowUserResult, FriendsPayload, SignalsPayload } from "../contracts";
import { avatarSource } from "../avatarSource";
import type { NativeRoot } from "../shell";
import { tp, useLayout } from "../layout";

/**
 * 🆕 T631 — **صفحةُ المتابعين الكاملة** (أحمد ٢٩ نوفمبر، س٨٢: «إذا ضغطت عليه تفتح لي صفحة فيها المتابعين والمتابعون وطلبات المتابعة ٣
 * تبويبات … ما يحتاج تكون فيه شاشة منبثقة»). الصفحةُ تبقى في المكدّس فيعود إليها الرجوعُ بموضعها بلا حيلة.
 *
 * 🆕 T633 — **مثل X** (أحمد بلقطةٍ من X: «ابغاها مثل كذا» · س٨٣ «أ» · س٨٤ «ب» بلا ＋):
 * - التبويباتُ خطٌّ تحت الكلمة يتبع الإصبع والسحبُ يقلب بينها — **شريطُ المكتبة والملفّ نفسُه** (`useTabTrack` + `TabSlide`)، لا
 *   `Segmented`: صفحةُ تبويباتٍ تُقرأ لا أداةُ ترشيح.
 * - الصفُّ: الصورة، الاسمُ بشارته، و`@المستخدم` وبجانبه «يتابعك»، والنبذةُ تحته حتى سطرين، وزرٌّ بعرضٍ واحد في كلِّ سطر:
 *   «تتابعه» (لمسُه يسأل قبل الإلغاء) · «ردّ المتابعة» · «تابِع» · «طلبتَ المتابعة» (لمسُه يلغي الطلب).
 * - القائمةُ بالصفحات (هجرة ٢٨٠ — كانت تقف عند ٢٠٠ بصمت): مئةٌ ثمّ مئةٌ عند الاقتراب من آخرها.
 * - «الطلبات» تبويبٌ ثالثٌ في ملفّي وحدَه حين يكون حسابي خاصّاً **أو** عندي طلباتٌ معلّقة.
 */
const AV = 40;
const SEARCH_FROM = 20;
/* 🆕 T727 — حشوةُ الصفحة ٣٦ على الآيباد (المرحلة الثالثة: الصفحاتُ الداخليّة)، والجوالُ ١٦ كما هو */
const PAGE_PAD = tp(16, 36);
/** الأزرارُ بعرضٍ واحدٍ أدنى (مراجعةُ التصميم: عرضٌ يتبع الكلمةَ يجعل عمودَ الأزرار متعرّجاً) — أدنى لا ثابت: الخطُّ الكبير يكبّره
    بدل أن يكسر الكلمةَ في سطرين (مراجعةُ أندرويد) */
const BTN_W = 100;
type Person = FollowsPayload["people"][number];
type Dir = "followers" | "following" | "requests";
type Page = { people: Person[]; next: FollowsPayload["next"] };
export const FOLLOW_REQUESTS_KEY = ["me:follow-requests"] as const;
/** مفتاحُ الصفحات — غيرُ `["me:follows", …]` الذي تقرؤه المحادثةُ الجديدة ودعوةُ القائمة قائمةً كاملة: شكلان لا يتشاركان كاشاً */
const pagesKey = (dir: Dir, userId?: string) => ["me:follows-pages", dir, userId ?? "me"] as const;
/** 🆕 T-FOLLOWS — خيارُ القائمة الواحد، تشاركه الشاشةُ وتسخينُها من الملفّ (`prefetchFollows`) */
function followsPagesQuery(k: Dir, userId?: string) {
  return {
    queryKey: pagesKey(k, userId),
    initialPageParam: null as FollowsPayload["next"],
    queryFn: async ({ pageParam }: { pageParam: FollowsPayload["next"] }) => {
      const cur = pageParam ? `&before=${encodeURIComponent(pageParam.before)}&before_id=${pageParam.before_id}` : "";
      const r = (await api<FollowsPayload>(`/api/v1/me/follows?paged=1&dir=${k}${userId ? `&user=${userId}` : ""}${cur}`)).data;
      return { people: r.people, next: r.next ?? null } satisfies Page;
    },
    getNextPageParam: (last: Page) => last.next ?? undefined,
    staleTime: 60_000,
  };
}
/**
 * 🆕 T-FOLLOWS (تسجيلُ أحمد ١١ ديسمبر: ضغطُ رقم المتابعين يفتح صفحةً تقول «جارٍ التحميل») — **الصفحةُ الأولى تُطلب لحظةَ الضغط** لا بعد
 * أن تنزلق الصفحة وتُركَّب: زمنُ الانتقال (~٣٠٠ms) يذهب في الطلب نفسِه. صفحةٌ واحدةٌ لاتّجاهٍ واحد، ولا شيءَ إن كانت في الكاش منذ دقيقة
 */
export function prefetchFollows(dir: Exclude<Dir, "requests">, userId?: string) {
  void queryClient.prefetchInfiniteQuery(followsPagesQuery(dir, userId));
}
/** الشخصُ نفسُه في كلِّ قائمةٍ محمَّلة (يتابعونني · أتابعهم · قائمتا ملفِّ غيري): صديقٌ في القائمتين لا يظهر بزرّين مختلفين (مراجعةُ الآيفون) */
function patchFollowPages(qc: ReturnType<typeof useQueryClient>, id: string, patch: Partial<Person>) {
  qc.setQueriesData<InfiniteData<Page>>({ queryKey: ["me:follows-pages"] }, (x) =>
    x ? { ...x, pages: x.pages.map((pg) => ({ ...pg, people: pg.people.map((p) => (p.id === id ? { ...p, ...patch } : p)) })) } : x,
  );
}
/** ما تغيّر خارج القائمة (متابعتي أو عدّادُ ملفّي) يُقرأ من جديد */
function refreshAround(qc: ReturnType<typeof useQueryClient>, mine: boolean) {
  void qc.invalidateQueries({ queryKey: ["me:follows"], refetchType: "none" });
  if (mine) void qc.invalidateQueries({ queryKey: pagesKey("following") });
  void qc.invalidateQueries({ predicate: (q) => typeof q.queryKey[0] === "string" && (q.queryKey[0] as string).startsWith("profile:") });
}

export function FollowsScreen({ dir: dir0, userId, name, counts: counts0, priv, from }: { dir: Dir; userId?: string; name: string; counts: { followers: number; following: number } | null; priv: boolean; from: NativeRoot | "web" }) {
  const { t, tokens, locale } = useApp();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const toast = React.useRef<ToastHostRef>(null);
  const mine = !userId;
  const [dir, setDir] = useState<Dir>(dir0);
  const [aim, setAim] = useTabAim<Dir>(dir);
  const [unfollowing, setUnfollowing] = useState<Person | null>(null);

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

  /* الطلباتُ: لملفّي وحدَه — تُقرأ دائماً فيه كي يظهر التبويبُ لمن صار عامّاً وبقيت له طلبات */
  const reqQ = useQuery({
    queryKey: FOLLOW_REQUESTS_KEY,
    queryFn: async () => (await api<FriendsPayload>("/api/v1/me/follow-requests")).data.people,
    enabled: mine,
    staleTime: 30_000,
  });
  const pending = reqQ.data?.length ?? 0;
  /* الأعدادُ من الرابط ثمّ تُحدَّث هنا: قبولُ طلبٍ يزيد «يتابعونني» واحداً، وإلغاءُ متابعةٍ في ملفّي ينقص «أتابعهم» */
  const [counts, setCounts] = useState(counts0);
  const showRequests = mine && (priv || pending > 0 || dir0 === "requests" || dir === "requests");
  const order = useMemo<Dir[]>(() => (showRequests ? ["followers", "following", "requests"] : ["followers", "following"]), [showRequests]);
  const lit = aim ?? dir;
  const tabTrack = useTabTrack(order.length, order.indexOf(dir));

  const pick = useCallback(
    (k: Dir) => {
      Keyboard.dismiss();
      setDir(k);
    },
    [],
  );

  /* إلغاءُ المتابعة بعد التأكيد (ورقةُ الملفّ نفسُها وكلماتُها): الصفُّ يصير «تابِع» في كلِّ تبويبٍ فيه */
  const patchEverywhere = useCallback((id: string, patch: Partial<Person>) => patchFollowPages(qc, id, patch), [qc]);
  /* متابعةٌ أو إلغاءٌ من ملفٍّ فُتح من هنا ثمّ رجعتُ: الصفحةُ باقيةٌ في المكدّس فلا تُركَّب من جديد — تُقرأ عند العودة إليها */
  const firstFocus = React.useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      void qc.invalidateQueries({ queryKey: ["me:follows-pages"] });
    }, [qc]),
  );
  const confirmUnfollow = useCallback(async () => {
    const p = unfollowing;
    setUnfollowing(null);
    if (!p) return;
    patchEverywhere(p.id, { i_follow: false });
    try {
      await write<FollowUserResult>("/api/v1/community/follow", { user_id: p.id, on: false });
      if (mine) setCounts((c) => (c ? { ...c, following: Math.max(0, c.following - 1) } : c));
      refreshAround(qc, mine);
    } catch {
      patchEverywhere(p.id, { i_follow: true });
      toast.current?.say(t.apiInternal, undefined, undefined, "error");
    }
  }, [unfollowing, patchEverywhere, mine, qc, t]);

  const tabs: { id: Dir; label: string; count: string | null; hot?: boolean }[] = order.map((id) =>
    id === "followers"
      ? { id, label: mine ? t.followsTabFollowers : t.followsTabTheirFollowers, count: counts ? compactNum(counts.followers, locale) : null }
      : id === "following"
        ? { id, label: mine ? t.followsTabFollowing : t.followsTabTheirFollowing, count: counts ? compactNum(counts.following, locale) : null }
        : { id, label: t.followsTabRequests, count: pending > 0 ? compactNum(pending, locale) : null, hot: true },
  );

  return (
    <View style={{ flex: 1, backgroundColor: tokens.bg }}>
      <View style={{ paddingTop: insets.top }}>
        <TopBar title={name} onBack={back} onBackLong={home} backLabel={t.closeLabel} />
      </View>
      {/* شريطُ المكتبة حرفاً (D-1076): أعمدةٌ متساوية، والخطُّ يمشي مع اللوح (T628). العددُ صغيرٌ بجوار الاسم، وعددُ الطلبات بلون التمييز
          لأنّه ما ينتظر فعلاً (مراجعةُ التصميم) */}
      <View style={{ flexDirection: "row", borderBottomWidth: 1, borderBottomColor: tokens.divider, paddingHorizontal: 8 }}>
        {tabs.map((tb, i) => {
          const on = tb.id === lit;
          return (
            <Pressable
              key={tb.id}
              onPress={() => {
                if (tb.id === dir) return;
                pick(tb.id);
              }}
              onLayout={tabTrack.onTabLayout(i)}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={[tb.label, tb.count, tb.id === "requests" && pending > 0 ? t.followsPendingAria : null].filter(Boolean).join(" · ")}
              style={{ flexGrow: 1, flexBasis: 0, flexShrink: 0, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5, paddingVertical: 12, paddingHorizontal: 6, borderBottomWidth: 2, borderBottomColor: on && !tabTrack.ready ? tokens.accent : "transparent" }}
            >
              <Text size={14} weight={on ? "700" : "600"} color={on ? tokens.fg : tokens.muted} numberOfLines={1} style={{ flexShrink: 1, minWidth: 0 }}>{tb.label}</Text>
              {tb.count ? <Text size={12} weight={tb.hot ? "700" : "400"} color={tb.hot ? tokens.accent : on ? tokens.accent : tokens.muted + "B3"} style={{ fontVariant: ["tabular-nums"] }}>{tb.count}</Text> : null}
            </Pressable>
          );
        })}
        {tabTrack.underline(tokens.accent)}
      </View>
      <TabSlide
        order={order}
        tab={dir}
        onTab={pick}
        onAim={setAim}
        progress={tabTrack.progress}
        /* D-1540 — كلُّ لوحٍ يجلب صفحاته بنفسه، فاللوحُ المزورُ يبقى مركّباً بموضعه وبحثِه (مراجعةُ أندرويد) */
        keepVisited
        render={(k) => (
          <FollowsPane
            k={k}
            userId={userId}
            mine={mine}
            from={from}
            requests={reqQ.data}
            requestsPending={reqQ.isPending}
            requestsFailed={reqQ.isError}
            onAccepted={() => setCounts((c) => (c ? { ...c, followers: c.followers + 1 } : c))}
            onAskUnfollow={setUnfollowing}
            onFollowed={() => {
              if (mine) setCounts((c) => (c ? { ...c, following: c.following + 1 } : c));
            }}
            toast={toast}
            bottomPad={insets.bottom + 40}
          />
        )}
      />
      {unfollowing ? (
        <Sheet title={t.unfollowConfirm(displayNameOf(unfollowing, t.anonymousUser))} onClose={() => setUnfollowing(null)}>
          <Button label={t.unfollowConfirmGo} variant="ghost" onPress={() => void confirmUnfollow()} />
        </Sheet>
      ) : null}
      <ToastHost hostRef={toast} bottom={insets.bottom + 24} />
    </View>
  );
}

/** لوحُ تبويب — يجلب بياناته بنفسه (صفحاتٌ للقائمتين، والطلباتُ من الأب)، وبحثُه له وحدَه (يبقى بتقليب الألواح — `keepVisited`) */
function FollowsPane({
  k,
  userId,
  mine,
  from,
  requests,
  requestsPending,
  requestsFailed,
  onAccepted,
  onAskUnfollow,
  onFollowed,
  toast,
  bottomPad,
}: {
  k: Dir;
  userId?: string;
  mine: boolean;
  from: NativeRoot | "web";
  requests: Person[] | undefined;
  requestsPending: boolean;
  requestsFailed: boolean;
  onAccepted: () => void;
  onAskUnfollow: (p: Person) => void;
  onFollowed: () => void;
  toast: React.RefObject<ToastHostRef | null>;
  bottomPad: number;
}) {
  const { t, tokens } = useApp();
  const router = useRouter();
  const qc = useQueryClient();
  const [needle, setNeedle] = useState("");
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set());
  const key = useMemo(() => pagesKey(k, userId), [k, userId]);

  const listQ = useInfiniteQuery({ ...followsPagesQuery(k as Dir, userId), queryKey: key, enabled: k !== "requests" });
  const loaded = useMemo(() => (k === "requests" ? requests : listQ.data?.pages.flatMap((p) => p.people)), [k, requests, listQ.data]);
  const n = needle.trim().toLowerCase();
  /* البحثُ في القائمة كلِّها لا في المحمَّل وحده (مراجعةُ الآيفون): ما دام فيه بحثٌ تُجلب الصفحاتُ الباقية واحدةً بعد أخرى */
  const { hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } = listQ;
  useEffect(() => {
    if (k !== "requests" && n && hasNextPage && !isFetchingNextPage && !isFetchNextPageError) void fetchNextPage();
  }, [k, n, hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage]);
  const people = useMemo(
    () => (loaded && n ? loaded.filter((p) => !p.hide_name && `${p.nickname ?? ""} ${p.username ?? ""}`.toLowerCase().includes(n)) : loaded),
    [loaded, n],
  );

  const mark = (id: string, on: boolean) =>
    setBusy((s) => {
      const next = new Set(s);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  const patch = useCallback((id: string, p: Partial<Person>) => patchFollowPages(qc, id, p), [qc]);

  /* المتابعةُ وإلغاءُ الطلب من الصفّ: تفاؤليّةٌ في الكاش ثمّ حالُ الخادم (حسابٌ خاصٌّ يصير «طلبتَ المتابعة») */
  const follow = useCallback(
    async (p: Person, on: boolean) => {
      /* D-1497 — سحبةٌ بين التبويبات بدأت على الزرّ لا تتابع أحداً */
      if (busy.has(p.id) || tabSwipeBlocksPress()) return;
      haptic.pick();
      mark(p.id, true);
      /* المتابعةُ لا تُفترض قبل الردّ (حسابٌ خاصٌّ كان يظهر «تتابعه» ثمّ «طلبتَ» — مراجعةُ الآيفون): الدوّارةُ تكفي حتى يردّ الخادم */
      if (!on) patch(p.id, { requested: false });
      try {
        const r = await write<FollowUserResult>("/api/v1/community/follow", { user_id: p.id, on });
        if (on) {
          patch(p.id, { i_follow: r.state === "following", requested: r.state === "requested" });
          if (r.state === "following") onFollowed();
        }
        refreshAround(qc, mine);
      } catch {
        if (!on) patch(p.id, { requested: true });
        toast.current?.say(t.apiInternal, undefined, undefined, "error");
      } finally {
        mark(p.id, false);
      }
    },
    [busy, patch, onFollowed, qc, mine, toast, t],
  );

  /* القبولُ والرفض: الصفُّ يسقط فوراً، وشارةُ الإشعارات (`pending_requests`) تسقط معه، وقائمةُ «يتابعونني» وعدّادُ ملفّي يُقرآن من جديد */
  const decide = useCallback(
    async (p: Person, accept: boolean) => {
      if (busy.has(p.id) || tabSwipeBlocksPress()) return;
      haptic.pick();
      mark(p.id, true);
      try {
        await write<{ done: true }>("/api/v1/me/follow-requests", { person_id: p.id, accept });
        qc.setQueryData<Person[]>(FOLLOW_REQUESTS_KEY, (xs) => xs?.filter((x) => x.id !== p.id));
        if (accept) onAccepted();
        qc.setQueryData<SignalsPayload>(SIGNALS_KEY, (x) => (x ? { ...x, pending_requests: (x.pending_requests ?? []).filter((id) => id !== p.id) } : x));
        void qc.invalidateQueries({ queryKey: pagesKey("followers") });
        void qc.invalidateQueries({ queryKey: ["me:follows", "followers"] });
        void qc.invalidateQueries({ predicate: (q) => typeof q.queryKey[0] === "string" && (q.queryKey[0] as string).startsWith("profile:") });
      } catch {
        toast.current?.say(t.apiInternal, undefined, undefined, "error");
      } finally {
        mark(p.id, false);
      }
    },
    [busy, qc, onAccepted, toast, t],
  );

  /* 🆕 T730 (المتابعون على الآيباد — التصميمُ المعتمد «بطاقات») — **شبكةُ بطاقات**: ثلاثٌ في الصفّ أفقيّاً (١٠٠٠ فأعرض) واثنتان عموديّاً، كلُّ
     عضوٍ في بطاقةٍ بإطار؛ والصفُّ نفسُه داخلها بلا نسخةٍ ثانية. والجوالُ عمودٌ كما كان */
  const { tablet, width } = useLayout();
  const cols = tablet ? (width >= 1000 ? 3 : 2) : 1;
  const CARD_GAP = 14;
  const cardW = cols > 1 ? Math.floor((width - PAGE_PAD * 2 - CARD_GAP * (cols - 1)) / cols) : 0;
  const renderItem = useCallback(
    ({ item: p }: { item: Person }) => {
      const label = displayNameOf(p, t.anonymousUser);
      /* N1-fix4 — من لا اسمَ مستخدمٍ له يُفتح بمعرّفه (`profileHref`) */
      const href = p.username?.trim() || p.id || null;
      /* «يتابعك» لا تتكرّر في «يتابعونني» في ملفّي: كلُّهم يتابعونني (س٨٣) */
      const pill = p.follows_me && !(k === "followers" && mine);
      const bio = !p.hide_name ? p.bio?.trim() : "";
      const btn = { minHeight: 32, minWidth: BTN_W, paddingHorizontal: 10 } as const;
      /* T730 — في بطاقة الآيباد الفعلُ زرٌّ بعرض البطاقة تحت النبذة (التصميمُ المعتمد)؛ وعلى الجوال في طرف السطر كما كان */
      const wide = cols > 1 ? ({ flex: 1, minHeight: 40 } as const) : null;
      const action = k === "requests" ? (
                <View style={[{ flexDirection: "row", alignItems: "center", gap: 10 }, wide]}>
                  <Button size="sm" label={t.requestAccept} hitSlop={{ top: 7, bottom: 7 }} busy={busy.has(p.id)} onPress={() => void decide(p, true)} style={[{ minHeight: 32, paddingHorizontal: 14 }, wide ? { flex: 1, minHeight: 40 } : null]} />
                  <Button size="sm" variant="ghost" label={t.requestReject} hitSlop={{ top: 7, bottom: 7 }} disabled={busy.has(p.id)} onPress={() => void decide(p, false)} style={[{ minHeight: 32, paddingHorizontal: 14 }, wide ? { flex: 1, minHeight: 40 } : null]} />
                </View>
              ) : p.i_follow === undefined ? null : p.i_follow ? (
                <Button size="sm" variant="ghost" label={t.followingPill} accessibilityLabel={t.unfollowAria(label)} hitSlop={{ top: 6, bottom: 6 }} onPress={() => {
                  if (!tabSwipeBlocksPress()) onAskUnfollow(p);
                }} style={[btn, wide]} />
              ) : p.requested ? (
                <Button size="sm" variant="ghost" label={t.followRequestedPill} hitSlop={{ top: 6, bottom: 6 }} busy={busy.has(p.id)} onPress={() => void follow(p, false)} style={[btn, wide]} />
              ) : (
                <Button size="sm" label={p.follows_me ? t.followBackPill : t.followPill} accessibilityLabel={t.followAria(label)} hitSlop={{ top: 6, bottom: 6 }} busy={busy.has(p.id)} onPress={() => void follow(p, true)} style={[btn, wide]} />
              );
      return (
        <Pressable
          disabled={!href}
          onPress={() => {
            if (!href || tabSwipeBlocksPress()) return;
            haptic.pick();
            openProfile(router, href, from);
          }}
          /* الصفُّ كلُّه يُلمس، لكنّه ليس عنصراً واحداً لقارئ الشاشة: لو كان لابتلع أزرارَه (مراجعةُ الآيفون) — الرابطُ كتلةُ الاسم وحدَها */
          accessible={false}
          style={({ pressed }) => [
            { paddingHorizontal: PAGE_PAD, paddingVertical: 10, flexDirection: "row", alignItems: "flex-start", gap: 12, opacity: pressed ? 0.7 : 1 },
            cols > 1 ? { width: cardW, paddingHorizontal: 16, paddingVertical: 16, borderWidth: 1, borderColor: tokens.border, borderRadius: radius.card, backgroundColor: tokens.surface } : null,
          ]}
        >
          <View style={{ width: AV, height: AV, borderRadius: AV / 2, overflow: "hidden", backgroundColor: tokens.surface2, alignItems: "center", justifyContent: "center", marginTop: 1 }}>
            {!p.hide_name && p.avatar_url ? <Image source={avatarSource(p.avatar_url)} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" /> : <Icon name="people" size={16} color={tokens.muted} />}
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            {/* الزرُّ في وسط السطرين معاً لا محاذياً لأعلى الاسم (مراجعةُ التصميم) */}
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <View
                style={{ flex: 1, minWidth: 0 }}
                accessible={!!href}
                accessibilityRole={href ? "link" : undefined}
                accessibilityLabel={[label, p.username && !p.hide_name ? `@${p.username}` : null, pill ? t.followsYouTag : null, bio || null].filter(Boolean).join(" · ")}
                accessibilityActions={href ? [{ name: "activate" }] : undefined}
                onAccessibilityAction={() => {
                  if (href) openProfile(router, href, from);
                }}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <NameRow name={label}>
                    <Text size={15} weight="700" numberOfLines={1} style={{ flexShrink: 1 }}>{label}</Text>
                    {p.hide_name ? null : <IdentityBadges flags={identityFlags(p)} nameSize={15} />}
                  </NameRow>
                </View>
                {(p.username && !p.hide_name) || pill ? (
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 }}>
                    {p.username && !p.hide_name ? <Text size={13} muted numberOfLines={1} style={{ flexShrink: 1 }}>@{p.username}</Text> : null}
                    {pill ? <StatusPill size="sm" label={t.followsYouTag} color={tokens.muted} /> : null}
                  </View>
                ) : null}
              </View>
              {cols > 1 ? null : action}
            </View>
            {bio ? (
              /* النبذةُ تُصفّ بلغتها لا بلغة الواجهة (كـX) — `autoDir` (D-1234) */
              <Text size={14} autoDir numberOfLines={2} style={{ marginTop: 6, lineHeight: 20 }}>
                {bio}
              </Text>
            ) : null}
            {/* يمتدّ تحت الصورة أيضاً (بقدرها والفاصل) فيأخذ عرضَ البطاقة كلَّه */}
            {cols > 1 && action ? <View style={{ marginTop: 12, marginStart: -(AV + 12), flexDirection: "row", gap: 10 }}>{action}</View> : null}
          </View>
        </Pressable>
      );
    },
    [t, tokens, router, from, k, mine, busy, follow, decide, onAskUnfollow, cols, cardW],
  );

  const loading = k === "requests" ? requestsPending : listQ.isPending;
  const failed = k === "requests" ? requestsFailed : listQ.isError;

  return (
    <View style={{ flex: 1 }}>
      {loaded && loaded.length > SEARCH_FROM ? (
        <View style={{ justifyContent: "center", marginHorizontal: PAGE_PAD, marginTop: 12 }}>
          <View pointerEvents="none" style={{ position: "absolute", start: 12, zIndex: 1 }}>
            <Icon name="search" size={16} color={tokens.muted} />
          </View>
          <TextInput
            maxFontSizeMultiplier={SYSTEM_FONT_CAP}
            value={needle}
            onChangeText={setNeedle}
            returnKeyType="search"
            placeholder={t.followsSearch}
            placeholderTextColor={tokens.muted}
            autoCorrect={false}
            autoCapitalize="none"
            style={{ minHeight: 48, backgroundColor: tokens.surface2, borderWidth: 1, borderColor: tokens.border, borderRadius: radius.md, paddingStart: 36, paddingEnd: 12, paddingVertical: 10, fontSize: 16, color: tokens.fg, textAlign: "left" }}
          />
        </View>
      ) : null}
      {!people ? (
        <Text size={13} muted style={{ textAlign: "center", paddingTop: 40 }}>{failed ? t.apiInternal : loading ? t.shareLoadingPeople : t.followListEmpty}</Text>
      ) : people.length === 0 ? (
        <Text size={13} muted style={{ textAlign: "center", paddingTop: 40 }}>{n ? t.followsNoMatch : t.followListEmpty}</Text>
      ) : (
        <FlatList
          /* T730 — عددُ الأعمدة يتبدّل مع النافذة (التدوير): `FlatList` لا يقبل تغييرَه حيّاً فيُعاد تركيبُه بمفتاحه */
          key={`cols-${cols}`}
          numColumns={cols}
          columnWrapperStyle={cols > 1 ? { gap: CARD_GAP, paddingHorizontal: PAGE_PAD, marginBottom: CARD_GAP } : undefined}
          automaticallyAdjustKeyboardInsets
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          data={people}
          renderItem={renderItem}
          keyExtractor={(p) => p.id}
          contentContainerStyle={{ paddingTop: 6, paddingBottom: bottomPad }}
          initialNumToRender={12}
          maxToRenderPerBatch={10}
          windowSize={7}
          showsVerticalScrollIndicator={false}
          /* الصفحةُ التالية قبل أن يبلغ الإصبعُ آخرَ المحمَّل — والبحثُ لا يجلب: يُرشّح ما وصل */
          onEndReachedThreshold={0.6}
          onEndReached={() => {
            if (k !== "requests" && !n && listQ.hasNextPage && !listQ.isFetchingNextPage) void listQ.fetchNextPage();
          }}
          ListFooterComponent={
            listQ.isFetchingNextPage ? (
              <Text size={12} muted style={{ textAlign: "center", paddingVertical: 14 }}>{t.shareLoadingPeople}</Text>
            ) : listQ.isFetchNextPageError ? (
              /* صفحةٌ تالية فشلت: لا يُترك آخرُ القائمة صامتاً كأنّها انتهت — إعادةٌ بلمسة */
              <View style={{ alignItems: "center", paddingVertical: 12 }}>
                <Button size="sm" variant="ghost" label={t.errorRetry} onPress={() => void listQ.fetchNextPage()} />
              </View>
            ) : undefined
          }
        />
      )}
    </View>
  );
}
