import React, { useCallback, useEffect, useMemo, useState } from "react";
import { BackHandler, FlatList, Keyboard, Platform, Pressable, TextInput, View } from "react-native";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, write } from "../api";
import { useApp } from "../state";
import { Button, Text, TopBar } from "../ui";
import { radius } from "../theme";
import { SYSTEM_FONT_CAP } from "../fontScale";
import { Segmented } from "../library/ToolsSheet";
import { StatusPill } from "../settings/ui";
import { IdentityBadges, NameRow, identityFlags } from "../IdentityBadges";
import { Icon } from "../icons";
import { haptic } from "../haptics";
import { ToastHost, type ToastHostRef } from "../HoldHost";
import { useHomeDoor } from "../homeDoor";
import { openProfile } from "./open";
import { SIGNALS_KEY } from "../messages/MessagesScreen";
import { displayNameOf } from "@/core/people";
import { compactNum } from "@/core/i18n";
import type { FollowsPayload, FollowUserResult, FriendsPayload, SignalsPayload } from "../contracts";
import { avatarSource } from "../avatarSource";
import type { NativeRoot } from "../shell";

/**
 * 🆕 T631 — **صفحةُ المتابعين الكاملة** (أحمد ٢٩ نوفمبر، س٨٢: «إذا ضغطت عليه تفتح لي صفحة فيها المتابعين والمتابعون وطلبات المتابعة ٣
 * تبويبات … ما يحتاج تكون فيه شاشة منبثقة»). كانت ورقةً (`FollowsSheet`، D-1325 · T625) تُغلق عند فتح ملفّ وتُعاد بموضعها؛ الصفحةُ
 * تبقى في المكدّس فيعود إليها الرجوعُ بموضعها بلا حيلة.
 * - التبويبان «يتابعونني · أتابعهم» (أو «المتابِعون · يتابعهم» لملفّ غيري) — الصفُّ صفُّ الورقة نفسُه حرفاً: الصورة ٤٠، الاسمُ بشارته،
 *   «تابِع» لمن لا أتابعه و«يتابعك» لمن يتابعني، والبحثُ فوق عشرين.
 * - و«الطلبات» تبويبٌ ثالثٌ في ملفّي وحدَه حين يكون حسابي خاصّاً **أو** عندي طلباتٌ معلّقة (من صار عامّاً وبقيت له طلبات — مراجعةُ
 *   التصميم): قبولٌ ورفضٌ في كلِّ صفّ، والقرارُ يُسقط الصفَّ ويُحدّث شارةَ الإشعارات وعدّادَ الملفّ.
 */
const ROW_H = 58;
const AV = 40;
const SEARCH_FROM = 20;
const PAGE_PAD = 16;
type Person = FollowsPayload["people"][number];
type Dir = "followers" | "following" | "requests";
export const FOLLOW_REQUESTS_KEY = ["me:follow-requests"] as const;

export function FollowsScreen({ dir: dir0, userId, name, counts: counts0, priv, from }: { dir: Dir; userId?: string; name: string; counts: { followers: number; following: number } | null; priv: boolean; from: NativeRoot | "web" }) {
  const { t, tokens, locale } = useApp();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const toast = React.useRef<ToastHostRef>(null);
  const mine = !userId;
  const [dir, setDir] = useState<Dir>(dir0);
  const [needle, setNeedle] = useState("");
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set());
  const [requested, setRequested] = useState<ReadonlySet<string>>(new Set());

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
  /* الأعدادُ من الرابط ثمّ تُحدَّث هنا: قبولُ طلبٍ يزيد «يتابعونني» واحداً بلا إعادة فتح الصفحة (مراجعةُ الآيفون) */
  const [counts, setCounts] = useState(counts0);
  const showRequests = mine && (priv || pending > 0 || dir0 === "requests" || dir === "requests");

  const listKey = useMemo(() => ["me:follows", dir, userId ?? "me"], [dir, userId]);
  const listQ = useQuery({
    queryKey: listKey,
    queryFn: async () => (await api<FollowsPayload>(`/api/v1/me/follows?dir=${dir}${userId ? `&user=${userId}` : ""}`)).data.people,
    enabled: dir !== "requests",
    staleTime: 60_000,
  });
  const all: Person[] | undefined = dir === "requests" ? reqQ.data : listQ.data;
  const n = needle.trim().toLowerCase();
  const people = useMemo(
    () => (all && n ? all.filter((p) => !p.hide_name && `${p.nickname ?? ""} ${p.username ?? ""}`.toLowerCase().includes(n)) : all),
    [all, n],
  );

  const mark = (id: string, on: boolean) =>
    setBusy((s) => {
      const next = new Set(s);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  /* المتابعةُ من الصفّ: تفاؤليّةٌ في الكاش ثمّ حالُ الخادم (حسابٌ خاصٌّ يصير «طلبتَ المتابعة») — كما كانت في الورقة */
  const follow = useCallback(
    async (p: Person) => {
      if (busy.has(p.id)) return;
      haptic.pick();
      mark(p.id, true);
      const set = (on: boolean) => qc.setQueryData<Person[]>(listKey, (xs) => xs?.map((x) => (x.id === p.id ? { ...x, i_follow: on } : x)));
      set(true);
      try {
        const r = await write<FollowUserResult>("/api/v1/community/follow", { user_id: p.id, on: true });
        if (r.state !== "following") set(false);
        if (r.state === "requested") setRequested((s) => new Set(s).add(p.id));
        void qc.invalidateQueries({ queryKey: ["me:follows"], refetchType: "none" });
      } catch {
        set(false);
        toast.current?.say(t.apiInternal, undefined, undefined, "error");
      } finally {
        mark(p.id, false);
      }
    },
    [busy, qc, listKey, t],
  );

  /* القبولُ والرفض: الصفُّ يسقط فوراً، وشارةُ الإشعارات (`pending_requests`) تسقط معه، وقائمةُ «يتابعونني» وعدّادُ الملفّ يُقرآن من جديد */
  const decide = useCallback(
    async (p: Person, accept: boolean) => {
      if (busy.has(p.id)) return;
      haptic.pick();
      mark(p.id, true);
      try {
        await write<{ done: true }>("/api/v1/me/follow-requests", { person_id: p.id, accept });
        qc.setQueryData<Person[]>(FOLLOW_REQUESTS_KEY, (xs) => xs?.filter((x) => x.id !== p.id));
        if (accept) setCounts((c) => (c ? { ...c, followers: c.followers + 1 } : c));
        qc.setQueryData<SignalsPayload>(SIGNALS_KEY, (x) => (x ? { ...x, pending_requests: (x.pending_requests ?? []).filter((id) => id !== p.id) } : x));
        void qc.invalidateQueries({ queryKey: ["me:follows", "followers", "me"] });
        void qc.invalidateQueries({ predicate: (q) => typeof q.queryKey[0] === "string" && (q.queryKey[0] as string).startsWith("profile:") });
      } catch {
        toast.current?.say(t.apiInternal, undefined, undefined, "error");
      } finally {
        mark(p.id, false);
      }
    },
    [busy, qc, t],
  );

  const renderItem = useCallback(
    ({ item: p, index }: { item: Person; index: number }) => {
      const label = displayNameOf(p, t.anonymousUser);
      /* N1-fix4 — من لا اسمَ مستخدمٍ له يُفتح بمعرّفه (`profileHref`) */
      const href = p.username?.trim() || p.id || null;
      return (
        <Pressable
          disabled={!href}
          onPress={() => {
            if (!href) return;
            haptic.pick();
            openProfile(router, href, from);
          }}
          accessibilityRole={href ? "link" : undefined}
          style={({ pressed }) => [{ height: ROW_H, paddingHorizontal: PAGE_PAD, flexDirection: "row", alignItems: "center", gap: 12, borderTopWidth: 1, borderTopColor: index > 0 ? tokens.divider : "transparent", opacity: pressed ? 0.7 : 1 }]}
        >
          <View style={{ width: AV, height: AV, borderRadius: AV / 2, overflow: "hidden", backgroundColor: tokens.surface2, alignItems: "center", justifyContent: "center" }}>
            {!p.hide_name && p.avatar_url ? <Image source={avatarSource(p.avatar_url)} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" /> : <Icon name="people" size={16} color={tokens.muted} />}
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <NameRow name={label}>
                <Text size={14} weight="600" numberOfLines={1} style={{ flexShrink: 1 }}>{label}</Text>
                {p.hide_name ? null : <IdentityBadges flags={identityFlags(p)} nameSize={14} />}
              </NameRow>
            </View>
            {p.username && !p.hide_name ? <Text size={12} muted numberOfLines={1}>@{p.username}</Text> : null}
          </View>
          {dir === "requests" ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <Button size="sm" label={t.requestAccept} hitSlop={{ top: 7, bottom: 7 }} busy={busy.has(p.id)} onPress={() => void decide(p, true)} style={{ minHeight: 30, paddingHorizontal: 14 }} />
              <Button size="sm" variant="ghost" label={t.requestReject} hitSlop={{ top: 7, bottom: 7 }} disabled={busy.has(p.id)} onPress={() => void decide(p, false)} style={{ minHeight: 30, paddingHorizontal: 14 }} />
            </View>
          ) : p.i_follow === false ? (
            requested.has(p.id) ? (
              <StatusPill size="sm" label={t.followRequested} color={tokens.muted} />
            ) : (
              <Button size="sm" label={t.followPill} busy={busy.has(p.id)} onPress={() => void follow(p)} style={{ minHeight: 30, paddingHorizontal: 14 }} />
            )
          ) : p.follows_me && !(dir === "followers" && mine) ? (
            <StatusPill size="sm" label={t.followsYouTag} color={tokens.muted} />
          ) : null}
        </Pressable>
      );
    },
    [t, tokens, router, from, dir, mine, requested, busy, follow, decide],
  );

  const tabs = [
    { id: "followers", count: counts ? compactNum(counts.followers, locale) : undefined, label: mine ? t.followsTabFollowers : t.followsTabTheirFollowers },
    { id: "following", count: counts ? compactNum(counts.following, locale) : undefined, label: mine ? t.followsTabFollowing : t.followsTabTheirFollowing },
    ...(showRequests ? [{ id: "requests", count: pending > 0 ? compactNum(pending, locale) : undefined, label: t.followsTabRequests }] : []),
  ];
  const loading = dir === "requests" ? reqQ.isPending : listQ.isPending;
  const failed = dir === "requests" ? reqQ.isError : listQ.isError;

  return (
    <View style={{ flex: 1, backgroundColor: tokens.bg }}>
      <View style={{ paddingTop: insets.top }}>
        <TopBar title={name} onBack={back} onBackLong={home} backLabel={t.closeLabel} />
      </View>
      <View style={{ paddingHorizontal: PAGE_PAD }}>
        <Segmented
          items={tabs}
          value={dir}
          onChange={(v) => {
            haptic.pick();
            Keyboard.dismiss();
            setNeedle("");
            setDir(v as Dir);
          }}
        />
      </View>
      {all && all.length > SEARCH_FROM ? (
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
          automaticallyAdjustKeyboardInsets
          key={dir}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          data={people}
          renderItem={renderItem}
          keyExtractor={(p) => p.id}
          getItemLayout={(_, index) => ({ length: ROW_H, offset: ROW_H * index, index })}
          contentContainerStyle={{ paddingTop: 8, paddingBottom: insets.bottom + 40 }}
          initialNumToRender={14}
          maxToRenderPerBatch={10}
          windowSize={7}
          showsVerticalScrollIndicator={false}
        />
      )}
      <ToastHost hostRef={toast} bottom={insets.bottom + 24} />
    </View>
  );
}
