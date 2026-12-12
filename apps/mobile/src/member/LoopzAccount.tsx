import React, { useCallback, useMemo, useState } from "react";
import { FlatList, I18nManager, Pressable, RefreshControl, ScrollView, View } from "react-native";
import { ReadingRow } from "../ReadingRow";
import { Image } from "expo-image";
import * as SecureStore from "expo-secure-store";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, write } from "../api";
import { useApp } from "../state";
import { BackChevron, Button, Text } from "../ui";
import { Icon } from "../icons";
import { radius } from "../theme";
import { haptic } from "../haptics";
import { CONFIG } from "../config";
import { posterFor } from "../poster";
import { Segmented } from "../library/ToolsSheet";
import { ListCard } from "../library/ListCard";
import { openThreadPath } from "../thread/route";
import type { NativeRoot } from "../shell";
import { fetchProfile, profileKey } from "./profileData";
import { listCardOf } from "./profileListCard";
import { LoopzNewsCard, toneColor } from "./LoopzNewsCard";
import { LoopzStoryViewer } from "./LoopzStory";
import { shortPath } from "@/core/shareLink";
import { LinkSharePreview } from "../share/LinkSharePreview";
import { isLightTheme } from "@/core/themes";
import { compactNum, num } from "@/core/i18n";
import { newsTone, type LoopzAccountPayload, type LoopzNewsRow, type LoopzStory } from "@/core/contracts/loopzAccount";
import type { FollowUserResult, LikeBody } from "@/core/communityActs";
import type { ProfilePayload } from "@/core/contracts/profile";
import type { FollowBody } from "../contracts";
import { tp, useLayout } from "../layout";

/**
 * ====== 🆕 T690 — صفحةُ حساب لوبز (التصميم «د» المعتمد، أحمد ١ ديسمبر «١د» + «اعتمد شريط الأحداث و شاشة القصة») ======
 * كان الحسابُ ملفّاً عاديّاً لا يُتابَع ولا يشرح نفسه (أحمد: «لا يمكن متابعته ولا له بايو»). الآن:
 * الهويّةُ ونبذتُها · **«تابِع»** (يضع أخبارَ أعمال قائمتك في المجتمع — بلا إشعارات، قرارُه «بلا إشعارات») · شريطُ **«الأحدث»**
 * (قصصُ آخر ثلاثة أيّام بحلقةٍ بلون نوعها، والمقروءةُ رماديّة) · تبويباتُ **الأخبار · القوائم · حول** · وفي الأخبار شريحتا
 * **«أخبار قائمتي» / «كلّ الأخبار»** و**«قادم في التقويم»**.
 * المتابعةُ والقوائمُ من حمولة الملفّ نفسِها (`fetchProfile`)، والأخبارُ من `/api/v1/loopz/account`.
 */
const ACCOUNT_KEY = ["loopz:account"] as const;
const SEEN_KEY = "loopz.storySeen";
/* أربعون مفتاحاً تكفي (القصصُ ثلاثةُ أيّام) وتبقى تحت حدّ SecureStore (٢٠٤٨ بايت) — مراجعتا آيفون وأندرويد */
const SEEN_MAX = 40;
const RING = 66;
/* 🆕 T727 — حشوةُ الصفحة ٣٦ على الآيباد (المرحلة الثالثة: الصفحاتُ الداخليّة)، والجوالُ ١٦ كما هو */
const PAD = tp(16, 36);

function readSeen(): string[] {
  try {
    const v = SecureStore.getItem(SEEN_KEY);
    const a = v ? (JSON.parse(v) as unknown) : [];
    return Array.isArray(a) ? a.filter((x): x is string => typeof x === "string").slice(-SEEN_MAX) : [];
  } catch {
    return [];
  }
}

type Tab = "news" | "lists" | "about";
/* 🆕 T753 — `pair`: خبران في سطرٍ واحد على الآيباد (شبكةُ عمودين — r15-loopz-L) */
type Row = { k: "news"; row: LoopzNewsRow } | { k: "pair"; rows: LoopzNewsRow[] } | { k: "list"; id: string } | { k: "about" } | { k: "empty"; text: string };

export function LoopzAccountScreen({ username, from }: { username: string; from: NativeRoot | "web" }) {
  const { t, tokens, locale, themeId } = useApp();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  /* 🆕 T753 — الآيباد: الأخبارُ شبكةُ عمودين، وبالعرض تنتقل الهويّةُ و«تابِع» إلى عمودٍ جانبيّ (r15-loopz-L) */
  const lay = useLayout();
  const side = lay.tier === "tabletLandscape";
  const cols = lay.tablet ? 2 : 1;
  const qc = useQueryClient();
  const key = useMemo(() => profileKey(username), [username]);
  const prof = useQuery({ queryKey: key, queryFn: () => fetchProfile(username, "acct"), staleTime: 60_000 });
  const acc = useQuery({ queryKey: ACCOUNT_KEY, queryFn: async () => (await api<LoopzAccountPayload>("/api/v1/loopz/account")).data, staleTime: 60_000 });
  const d = prof.data ?? null;
  const a = acc.data ?? null;
  const [tab, setTab] = useState<Tab>("news");
  const [scope, setScope] = useState<"mine" | "all" | null>(null);
  const [story, setStory] = useState<number | null>(null);
  const [seen, setSeen] = useState<string[]>(readSeen);
  const [refreshing, setRefreshing] = useState(false);
  void from;

  /* الشريحةُ الأولى: «أخبار قائمتي» حين يكون فيها شيء، وإلّا «كلّ الأخبار» — واختيارُك يبقى بعدها */
  const sc = scope ?? (a && a.mine_count > 0 ? "mine" : "all");

  const back = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace("/web");
  }, [router]);

  const follow = useMutation({
    mutationFn: async (on: boolean) => (d ? write<FollowUserResult>("/api/v1/community/follow", { user_id: d.person.id, on }) : null),
    onMutate: (on) => {
      haptic.pick();
      qc.setQueryData<ProfilePayload>(key, (p) => (p ? { ...p, relation: { ...p.relation, following: on }, counts: { ...p.counts, followers: Math.max(0, p.counts.followers + (on ? 1 : -1)) } } : p));
    },
    onSettled: () => {
      void prof.refetch();
      /* المجتمعُ يقرأ متابعتَك للوبز (أخبارُ أعمال قائمتك) — يُعاد بناؤه في زيارته التالية */
      void qc.invalidateQueries({ queryKey: ["community"] });
    },
  });

  const patchRow = (rk: string, fn: (r: LoopzNewsRow) => LoopzNewsRow) =>
    qc.setQueryData<LoopzAccountPayload>(ACCOUNT_KEY, (p) => (p ? { ...p, news: p.news.map((r) => (r.key === rk ? fn(r) : r)) } : p));

  const like = useCallback(
    (row: LoopzNewsRow) => {
      if (!d?.viewer.signed_in) return router.push("/sign-in");
      const on = !row.liked_by_me;
      haptic.pick();
      patchRow(row.key, (r) => ({ ...r, liked_by_me: on, likes: Math.max(0, r.likes + (on ? 1 : -1)) }));
      write<{ done: true }>("/api/v1/community/like", { target: "news", post_key: row.item.key, on } satisfies LikeBody).catch(() =>
        patchRow(row.key, (r) => ({ ...r, liked_by_me: !on, likes: Math.max(0, r.likes + (on ? -1 : 1)) })),
      );
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [d?.viewer.signed_in, router],
  );

  const openTitle = useCallback((kind: "tv" | "movie", id: number) => router.push({ pathname: "/title/[kind]/[id]", params: { kind, id: String(id), from: "community" } }), [router]);
  const openThread = useCallback((row: LoopzNewsRow) => void openThreadPath(router, `/post/${encodeURIComponent(row.item.key)}`, "community"), [router]);
  /* أفعالُ البطاقة ثابتةُ الهويّة فلا يُعاد رسمُ البطاقات (`memo`) حين تتغيّر حالةٌ لا تخصّها — مراجعةُ أندرويد */
  const cardTitle = useCallback((r: LoopzNewsRow) => openTitle(r.item.media_type, r.item.tmdb_id), [openTitle]);
  /* 🆕 T976 — المعاينةُ أوّلاً (أحمد ١٢ ديسمبر «اي موقع فيه مشاركة لازم يكون فيه معاينة»): بطاقةُ العمل كما تصل ثمّ الرابطُ أو الصورة.
     القصّةُ وحدَها تبقى مباشرة: عارضُها ملءُ الشاشة ويحفظ صورتَه بنفسه، وورقةٌ فوقه تكسر توقّفَه واستئنافَه */
  const [linkShare, setLinkShare] = useState<{ name: string; url: string; og: string; done?: () => void } | null>(null);
  const cardShare = useCallback(
    (r: LoopzNewsRow) =>
      setLinkShare({
        name: r.copy?.h ?? r.item.title,
        url: `${CONFIG.apiBase}${shortPath(`/${r.item.media_type === "tv" ? "show" : "movie"}/${r.item.tmdb_id}`, { lang: locale })}`,
        og: `/api/og/${r.item.media_type}/${r.item.tmdb_id}`,
      }),
    [locale],
  );
  const openCalendar = useCallback(() => router.push("/calendar"), [router]);
  /* 🆕 T718 — «أضِف لقائمتي» على بطاقة الخبر: الحفظُ نفسُه في القصّة (`saveStory`)، والبطاقةُ تتبدّل فوراً إلى ما يناسب الحدث */
  const addNews = useCallback(
    (row: LoopzNewsRow) => {
      if (!d?.viewer.signed_in) return router.push("/sign-in");
      haptic.success();
      const n = row.item;
      /* كلُّ أخبار العمل وقصّتُه تتبدّل معاً — لا الصفُّ المضغوطُ وحدَه (المراجعة) */
      const mark = (on: boolean) =>
        qc.setQueryData<LoopzAccountPayload>(ACCOUNT_KEY, (p) =>
          p
            ? {
                ...p,
                news: p.news.map((r) => (r.item.tmdb_id === n.tmdb_id && r.item.media_type === n.media_type ? { ...r, mine: on, lib: { ...r.lib, added: on } } : r)),
                stories: p.stories.map((x) => (x.tmdb_id === n.tmdb_id && x.media_type === n.media_type ? { ...x, lib: { ...x.lib, added: on } } : x)),
              }
            : p,
        );
      mark(true);
      write<unknown>("/api/v1/track/follow", { tmdbId: n.tmdb_id, mediaType: n.media_type, title: n.title, posterPath: n.poster_path } satisfies FollowBody).catch(() => mark(false));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [d?.viewer.signed_in, router],
  );

  const markSeen = useCallback((k: string) => {
    setSeen((s) => {
      if (s.includes(k)) return s;
      const next = [...s, k].slice(-SEEN_MAX);
      SecureStore.setItemAsync(SEEN_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const saveStory = useCallback(
    (s: LoopzStory) => {
      /* شاشةٌ تُفتح من القصّة تُغلق القصّةَ أوّلاً — وإلّا فُتحت خلفها (مراجعتا آيفون وأندرويد) */
      if (!d?.viewer.signed_in) {
        setStory(null);
        return router.push("/sign-in");
      }
      if (s.lib.added) {
        setStory(null);
        return openTitle(s.media_type, s.tmdb_id);
      }
      haptic.success();
      qc.setQueryData<LoopzAccountPayload>(ACCOUNT_KEY, (p) => (p ? { ...p, stories: p.stories.map((x) => (x.key === s.key ? { ...x, lib: { ...x.lib, added: true } } : x)) } : p));
      write<unknown>("/api/v1/track/follow", { tmdbId: s.tmdb_id, mediaType: s.media_type, title: s.title, posterPath: s.poster_path } satisfies FollowBody).catch(() =>
        qc.setQueryData<LoopzAccountPayload>(ACCOUNT_KEY, (p) => (p ? { ...p, stories: p.stories.map((x) => (x.key === s.key ? { ...x, lib: { ...x.lib, added: false } } : x)) } : p)),
      );
    },
    [d?.viewer.signed_in, router, openTitle, qc],
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([prof.refetch(), acc.refetch()]).catch(() => {});
    setRefreshing(false);
  };

  const rows: Row[] = useMemo(() => {
    if (tab === "about") return [{ k: "about" }];
    if (tab === "lists") {
      const ls = d?.lists.public ?? [];
      return ls.length ? ls.map((l) => ({ k: "list" as const, id: l.id })) : [{ k: "empty", text: t.profileEmptyLists }];
    }
    const ns = (a?.news ?? []).filter((r) => sc === "all" || r.mine);
    if (!ns.length) return a ? [{ k: "empty", text: sc === "mine" ? t.loopzEmptyMine : t.loopzEmptyAll }] : [];
    if (cols === 2) {
      const out: Row[] = [];
      for (let i = 0; i < ns.length; i += 2) out.push({ k: "pair", rows: ns.slice(i, i + 2) });
      return out;
    }
    return ns.map((row) => ({ k: "news" as const, row }));
  }, [tab, sc, a, d, t, cols]);

  const listsById = useMemo(() => new Map((d?.lists.public ?? []).map((l) => [l.id, l])), [d]);
  const following = !!d?.relation.following;

  const identity = (
    <View>
      {/* الهويّة: الشعارُ ثمّ الاسمُ وختمُه ثمّ «@loopz · ٦٠ قائمة مختارة» */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: PAD, marginTop: 4 }}>
        <View style={{ width: 72, height: 72, borderRadius: 36, overflow: "hidden", backgroundColor: "#000", borderWidth: 1, borderColor: tokens.border }}>
          <Image source={require("../../assets/loopz-mark.png")} style={{ width: "100%", height: "100%" }} contentFit="cover" />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Text size={24} weight="800" style={{ writingDirection: "ltr" }}>Loopz</Text>
            <Image source={require("../../assets/icons/verified-badge.png")} style={{ width: 20, height: 20 }} contentFit="contain" accessibilityLabel={t.verifiedBadge} />
          </View>
          <Text size={13} muted style={{ marginTop: 2 }}>
            @loopz{d ? ` · ${t.loopzListsCount(num(d.lists.public.length, locale))}` : ""}
          </Text>
        </View>
      </View>
      {d?.person.bio ? <Text size={14} style={{ paddingHorizontal: PAD, marginTop: 12, lineHeight: 22 }}>{d.person.bio}</Text> : null}
      {d && !d.viewer.is_me ? (
        <View style={{ paddingHorizontal: PAD, marginTop: 14 }}>
          <Button
            label={following ? `✓ ${t.loopzFollowing}` : t.loopzFollow}
            variant={following ? "ghost" : "primary"}
            busy={follow.isPending}
            onPress={() => (d.viewer.signed_in ? follow.mutate(!following) : router.push("/sign-in"))}
            style={following ? { borderWidth: 1, borderColor: tokens.border } : undefined}
          />
          <Text size={12} muted style={{ marginTop: 8, lineHeight: 18 }}>{t.loopzFollowHint}</Text>
        </View>
      ) : null}
    </View>
  );

  const header = (
    <View>
      {side ? null : identity}

      {/* «الأحدث» — قصصُ آخر ثلاثة أيّام */}
      {a && a.stories.length ? (
        <View style={{ marginTop: side ? 4 : 20 }}>
          <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8, paddingHorizontal: PAD, marginBottom: 10 }}>
            <Text size={16} weight="800">{t.loopzLatest}</Text>
            <Text size={12} muted>{t.loopzLatestSub}</Text>
          </View>
          <ReadingRow horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: PAD, gap: 14 }}>
            {a.stories.map((s, i) => {
              const read = seen.includes(s.key);
              const ring = read ? tokens.border : toneColor(newsTone(s.type), tokens, isLightTheme(themeId));
              const img = posterFor(s.poster_path, RING);
              return (
                <Pressable key={s.key} onPress={() => setStory(i)} accessibilityRole="button" accessibilityLabel={t.loopzStoryA11y(s.title)} style={{ width: RING + 6, alignItems: "center", gap: 6 }}>
                  <View style={{ width: RING + 6, height: RING + 6, borderRadius: (RING + 6) / 2, borderWidth: 2.5, borderColor: ring, alignItems: "center", justifyContent: "center" }}>
                    <View style={{ width: RING - 2, height: RING - 2, borderRadius: (RING - 2) / 2, overflow: "hidden", backgroundColor: tokens.surface2 }}>
                      {img ? <Image source={{ uri: img }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" /> : null}
                    </View>
                  </View>
                  <Text size={12} weight={read ? "500" : "700"} muted={read} numberOfLines={1}>{t.newsChip(s.type)}</Text>
                </Pressable>
              );
            })}
          </ReadingRow>
        </View>
      ) : null}

      <View style={{ marginTop: 18 }}>
        <Segmented
          items={[
            { id: "news", label: t.loopzTabNews },
            { id: "lists", label: t.loopzTabLists },
            { id: "about", label: t.loopzTabAbout },
          ]}
          value={tab}
          onChange={(v) => setTab(v as Tab)}
        />
      </View>

      {tab === "news" && a ? (
        <View style={{ paddingHorizontal: PAD, paddingTop: 14 }}>
          {d?.viewer.signed_in ? (
            <Segmented
              items={[
                { id: "mine", label: t.loopzMyNews, ...(a.mine_count > 0 ? { count: compactNum(a.mine_count, locale) } : {}) },
                { id: "all", label: t.loopzAllNews },
              ]}
              value={sc}
              onChange={(v) => setScope(v as "mine" | "all")}
            />
          ) : null}

          {/* «قادم في التقويم» — مواعيدُ أعمال قائمتك التي لم تأتِ */}
          {a.upcoming.length ? (
            <View style={{ marginTop: 18 }}>
              <Pressable onPress={() => router.push("/calendar")} accessibilityRole="link" style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 10 }}>
                <Icon name="calendar" size={16} color={tokens.fg} />
                <Text size={16} weight="800">{t.loopzUpcoming}</Text>
                <View style={{ transform: [{ rotate: I18nManager.isRTL ? "90deg" : "-90deg" }] }}>
                  <Icon name="chevron-down" size={14} color={tokens.muted} />
                </View>
              </Pressable>
              <ReadingRow horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
                {a.upcoming.map((u) => (
                  <Pressable key={u.key} onPress={() => openTitle(u.media_type, u.tmdb_id)} accessibilityRole="link" accessibilityLabel={`${u.title} · ${u.weekday} ${u.day_label}`} style={({ pressed }) => ({ width: 112, padding: 8, gap: 8, borderRadius: radius.card, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface, opacity: pressed ? 0.85 : 1 })}>
                    <Text size={12} muted numberOfLines={1}>
                      {u.weekday} <Text size={14} weight="800" color={tokens.accent}>{u.day_label}</Text>
                    </Text>
                    <View style={{ width: "100%", aspectRatio: 2 / 3, borderRadius: radius.sm, overflow: "hidden", backgroundColor: tokens.surface2 }}>
                      {u.poster_path ? <Image source={{ uri: posterFor(u.poster_path, 96) ?? undefined }} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" /> : null}
                    </View>
                  </Pressable>
                ))}
              </ReadingRow>
            </View>
          ) : null}
        </View>
      ) : null}
      {tab === "news" && !a ? <Text muted style={{ textAlign: "center", paddingTop: 32 }}>{acc.isError ? t.apiInternal : "…"}</Text> : null}
    </View>
  );

  const render = ({ item }: { item: Row }) => {
    if (item.k === "pair")
      return (
        <View style={{ flexDirection: "row", gap: 14, paddingHorizontal: PAD }}>
          {item.rows.map((row) => (
            <View key={row.key} style={{ flex: 1, minWidth: 0 }}>
              <LoopzNewsCard row={row} onTitle={cardTitle} onThread={openThread} onLike={like} onShare={cardShare} onCalendar={openCalendar} onAdd={addNews} />
            </View>
          ))}
          {/* خبرٌ وحيدٌ في آخر سطر يبقى بعرض نصف — لا يتمدّد على السطر كلِّه */}
          {item.rows.length === 1 ? <View style={{ flex: 1 }} /> : null}
        </View>
      );
    if (item.k === "news")
      return (
        <View style={{ paddingHorizontal: PAD }}>
          <LoopzNewsCard row={item.row} onTitle={cardTitle} onThread={openThread} onLike={like} onShare={cardShare} onCalendar={openCalendar} onAdd={addNews} />
        </View>
      );
    if (item.k === "list") {
      const l = listsById.get(item.id);
      return l ? (
        <View style={{ paddingHorizontal: PAD, paddingTop: 12 }}>
          <ListCard wide card={listCardOf(l, t)} onPress={() => router.push({ pathname: "/list/[id]", params: { id: l.id, from: "community" } })} />
        </View>
      ) : null;
    }
    if (item.k === "about")
      return (
        <View style={{ paddingHorizontal: PAD, paddingTop: 18, gap: 10 }}>
          <Text size={16} weight="800">{t.loopzAboutWhat}</Text>
          {t.loopzAboutItems.map((line) => (
            <View key={line} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: tokens.accent }} />
              <Text size={14} style={{ flex: 1 }}>{line}</Text>
            </View>
          ))}
          <Text size={13} muted style={{ marginTop: 6, lineHeight: 20 }}>{t.loopzAboutHow}</Text>
          {d ? (
            <Text size={13} muted style={{ marginTop: 4 }}>
              {num(d.counts.followers, locale)} {t.followersLabel}
            </Text>
          ) : null}
        </View>
      );
    return <Text muted style={{ textAlign: "center", paddingTop: 32, paddingHorizontal: PAD, lineHeight: 21 }}>{item.text}</Text>;
  };

  return (
    <View style={{ flex: 1, backgroundColor: tokens.bg }}>
      <View style={{ paddingTop: insets.top, height: insets.top + 52, flexDirection: "row", alignItems: "center", paddingHorizontal: 8 }}>
        <Pressable onPress={back} accessibilityRole="button" accessibilityLabel={t.backAria} hitSlop={4} style={{ width: 40, height: 40, alignItems: "center", justifyContent: "center" }}>
          <BackChevron color={tokens.fg} />
        </Pressable>
        <View style={{ flex: 1 }} />
        <Pressable
          onPress={() => setLinkShare({ name: "Loopz", url: `${CONFIG.apiBase}${shortPath("/u/loopz", { lang: locale })}`, og: "/api/og/u/loopz" })}
          accessibilityRole="button"
          accessibilityLabel={t.shareLinkLabel}
          hitSlop={4}
          style={{ width: 40, height: 40, alignItems: "center", justifyContent: "center" }}
        >
          <Icon name="share" size={20} color={tokens.fg} />
        </Pressable>
      </View>
      <View style={{ flex: 1, flexDirection: side ? "row" : "column" }}>
      {side ? (
        /* العمودُ الجانبيّ: الهويّةُ ونبذتُها و«تابِع» ثابتةٌ وأنت تتصفّح الأخبار */
        <ScrollView style={{ width: 340, flexGrow: 0, borderEndWidth: 1, borderEndColor: tokens.divider }} contentContainerStyle={{ paddingBottom: insets.bottom + 40 }} showsVerticalScrollIndicator={false}>
          {identity}
        </ScrollView>
      ) : null}
      <FlatList
        style={{ flex: 1 }}
        data={rows}
        keyExtractor={(r, i) => (r.k === "news" ? r.row.key : r.k === "pair" ? `p-${r.rows[0].key}` : r.k === "list" ? `l-${r.id}` : `${r.k}-${i}`)}
        renderItem={render}
        ListHeaderComponent={header}
        contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={tokens.muted} />}
        initialNumToRender={6}
        windowSize={7}
      />
      </View>
      {story !== null && a ? (
        <LoopzStoryViewer
          stories={a.stories}
          start={story}
          onClose={() => {
            /* المعاينةُ تُفكّ مع نافذة القصّة — وعدُها يُحلّ وحالتُها تُمحى فلا تعطّل مشاركةَ البطاقات بعدها (المراجع) */
            linkShare?.done?.();
            setLinkShare(null);
            setStory(null);
          }}
          onSeen={markSeen}
          onOpenTitle={(s) => {
            setStory(null);
            openTitle(s.media_type, s.tmdb_id);
          }}
          onSave={saveStory}
          /* 🆕 T976 (أحمد ١٢ ديسمبر «نفذها») — القصّةُ تعاين بطاقةَ العمل أيضاً: الوعدُ لا يُحلّ حتى تُغلق المعاينة، فيبقى العارضُ
             متوقّفاً تحتها ويُستأنف بعدها (`resume("share")` في `finally`) — والمعاينةُ تُرسم بعده فتعلوه */
          overlay={
            linkShare?.done ? (
              <LinkSharePreview
                name={linkShare.name}
                url={linkShare.url}
                og={linkShare.og}
                onClose={() => {
                  linkShare.done?.();
                  setLinkShare(null);
                }}
              />
            ) : null
          }
          onShare={(s) =>
            new Promise<void>((done) =>
              setLinkShare({ name: s.h, url: `${CONFIG.apiBase}${shortPath(`/${s.media_type === "tv" ? "show" : "movie"}/${s.tmdb_id}`, { lang: locale })}`, og: `/api/og/${s.media_type}/${s.tmdb_id}`, done }),
            )
          }
        />
      ) : null}
      {/* بطاقاتُ الأخبار وزرُّ الحساب — أمّا مشاركةُ القصّة فمعاينتُها داخل نافذة العارض (`overlay`) */}
      {linkShare && !linkShare.done ? <LinkSharePreview name={linkShare.name} url={linkShare.url} og={linkShare.og} onClose={() => setLinkShare(null)} /> : null}
    </View>
  );
}
