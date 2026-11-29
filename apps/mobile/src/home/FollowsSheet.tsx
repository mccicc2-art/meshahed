import React, { useCallback, useMemo, useRef, useState } from "react";
import { FlatList, Keyboard, Pressable, TextInput, View } from "react-native";
import { Image } from "expo-image";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, write } from "../api";
import { useApp } from "../state";
import { Button, Text } from "../ui";
import { radius } from "../theme";
import { SYSTEM_FONT_CAP } from "../fontScale";
import { Segmented } from "../library/ToolsSheet";
import { StatusPill } from "../settings/ui";
import { IdentityBadges, NameRow, identityFlags } from "../IdentityBadges";
import { Icon } from "../icons";
import { Sheet } from "../library/Sheet";
import { haptic } from "../haptics";
import { displayNameOf } from "@/core/people";
import { compactNum } from "@/core/i18n";
import type { FollowsPayload, FollowUserResult } from "../contracts";
import { avatarSource } from "../avatarSource";
import type { ToastHostRef } from "../HoldHost";

/**
 * ورقةُ «يتابعونني / أتابعهم» — `FollowCountButton` الويب (Phase 11-H، تقفل D-1066 §10).
 * **الصفُّ صفُّ `FriendPicker` نفسُه** (الأفاتار ٣٦ + الاسم + `@username`) لأنّ الويب يرسم
 * القائمتين بـ`PersonRowLink` واحد (D-565) — لا صفَّ ثانياً. النقرُ يفتح ملفَّ الشخص (🆕 11-N · N1: أصليّاً — `onOpen`
 * باسمه)؛ والمخفي الاسمُ بلا رابط (قاعدةُ `displayNameOf`).
 * 🆕 N1 — `userId`: قائمتا شخصٍ آخر (عدّادا ملفّه) — القفلُ والخصوصيّةُ في القاعدة (`follow_people`)، والمفتاحُ يحمله.
 */
/**
 * 🆕 D-1325 — **قائمةٌ افتراضيّةٌ بارتفاعٍ معلوم، وموضعٌ يُستعاد** (تسجيلُ أحمد ٨ أكتوبر):
 * - كانت `ScrollView` تركّب كلَّ الصفوف، والورقةُ تظهر قصيرةً («جارٍ التحميل») ثمّ تطول حين تصل الأسماء. الآن الصفُّ
 *   بارتفاعٍ ثابت (`ROW_H`)، والورقةُ تأخذ ارتفاعَها من **العدّاد الذي ضُغط** (`count`) قبل وصول القائمة فلا تقفز،
 *   وتُركَّب الصفوفُ الظاهرةُ وحدَها — عشرةُ متابعين ومئاتٌ سواء.
 * - `startY` و`onOpen(href, y)`: من فتح ملفّاً منها يعود فيجدها حيث تركها (الفاتحُ يحفظ الموضعَ ويعيده — `ProfileScreen`).
 */
/* 🆕 T625 (أحمد ٢٨ نوفمبر بلقطة الورقة: «القائمة حسّنها، وضيف البادج تبع بلس جنب اسم الناس») — ٥٧ ⇐ ٥٤ والصورةُ ٣٦ ⇐ ٤٠:
   صفٌّ أقصرُ قليلاً بوجهٍ أوضح. وفي الفراغ الذي كان في آخر الصفّ: «تابِع» لمن لا تتابعه، و«يتابعك» لمن يتابعك (١أ) */
const ROW_H = 54;
const AV = 40;
const MAX_H = 420;
/** بحثُ الورقة يظهر حين تطول القائمة (٢أ) */
const SEARCH_FROM = 20;
type Person = FollowsPayload["people"][number];

export function FollowsSheet({
  dir: dir0,
  userId,
  count,
  counts,
  startY = 0,
  onClose,
  onOpen,
}: {
  dir: "followers" | "following";
  userId?: string;
  /** العدّادُ المضغوط — ارتفاعُ الورقة قبل وصول القائمة */
  count?: number;
  /** 🆕 T625 — العدّادان معاً لشريط التبديل أعلى الورقة (بلا عددٍ إن غابا) */
  counts?: { followers: number; following: number };
  startY?: number;
  onClose: () => void;
  onOpen: (username: string, y: number, dir: "followers" | "following") => void;
}) {
  const { t, tokens, locale } = useApp();
  const qc = useQueryClient();
  /* 🆕 T625 — القائمتان في ورقةٍ واحدة: الشريطُ يبدّل بينهما بلا إغلاق (يبدأ بالعدّاد المضغوط) */
  const [dir, setDir] = useState(dir0);
  const [needle, setNeedle] = useState("");
  /* صفوفٌ تتابع معاً: كلُّ صفٍّ بانشغاله (كان الانشغالُ واحداً فتضيع ضغطةُ صفٍّ ثانٍ — مراجعةُ أندرويد) */
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set());
  const toast = useRef<ToastHostRef>(null);
  const qKey = useMemo(() => ["me:follows", dir, userId ?? "me"], [dir, userId]);
  const q = useQuery({
    /* مفتاحٌ بلا وسمٍ من `tags.ts`: لا كتابةَ في التطبيق تُبطل هذه القائمة، و`staleTime` دقيقةٌ تكفي */
    queryKey: qKey,
    queryFn: async () => (await api<FollowsPayload>(`/api/v1/me/follows?dir=${dir}${userId ? `&user=${userId}` : ""}`)).data.people,
    staleTime: 60_000,
  });
  const all = q.data;
  const y = useRef(dir === dir0 ? startY : 0);
  const n = needle.trim().toLowerCase();
  const people = useMemo(
    () => (all && n ? all.filter((p) => !p.hide_name && `${p.nickname ?? ""} ${p.username ?? ""}`.toLowerCase().includes(n)) : all),
    [all, n],
  );
  /* المتابعةُ من الصفّ: تفاؤليّةٌ في الكاش ثمّ حالُ الخادم (حسابٌ خاصٌّ يصير «طلبتَ المتابعة») — الكاتبُ كاتبُ الملفّ نفسُه */
  const [requested, setRequested] = useState<ReadonlySet<string>>(new Set());
  const follow = useCallback(
    async (p: Person) => {
      if (busy.has(p.id)) return;
      haptic.pick();
      setBusy((s) => new Set(s).add(p.id));
      const set = (on: boolean) => qc.setQueryData<Person[]>(qKey, (xs) => xs?.map((x) => (x.id === p.id ? { ...x, i_follow: on } : x)));
      set(true);
      try {
        const r = await write<FollowUserResult>("/api/v1/community/follow", { user_id: p.id, on: true });
        if (r.state !== "following") set(false);
        if (r.state === "requested") setRequested((s) => new Set(s).add(p.id));
        /* القائمةُ الأخرى تقرأ العلاقةَ من جديد حين تُفتح (الورقةُ الحاليّةُ صحيحةٌ من الكاش) */
        void qc.invalidateQueries({ queryKey: ["me:follows"], refetchType: "none" });
      } catch {
        set(false);
        toast.current?.say(t.apiInternal, undefined, undefined, "error");
      } finally {
        setBusy((s) => {
          const n2 = new Set(s);
          n2.delete(p.id);
          return n2;
        });
      }
    },
    [busy, qc, qKey, t],
  );
  const heightOf = (n: number) => Math.min(MAX_H, Math.max(1, n) * ROW_H);
  const renderItem = useCallback(
    ({ item: p, index }: { item: Person; index: number }) => {
      const label = displayNameOf(p, t.anonymousUser);
      /* 🔴 N1-fix4 — **من لا اسمَ مستخدمٍ له يُفتح بمعرّفه** (أحمد ٢٩ سبتمبر: «فيه كم شخص ما أقدر أدخل البروفايل حقه»): قاعدةُ الويب
         نفسُها (`PeopleFollowList`: `username ?? id` — و`profileHref`): نصفُ الأعضاء بلا اسم مستخدم، فكان صفُّهم ميّتاً هنا وحدَه */
      const href = p.username?.trim() || p.id || null;
      return (
        <Pressable
          disabled={!href}
          onPress={() => {
            if (!href) return;
            haptic.pick();
            onClose();
            onOpen(href, y.current, dir);
          }}
          accessibilityRole={href ? "link" : undefined}
          style={({ pressed }) => [{ height: ROW_H, flexDirection: "row", alignItems: "center", gap: 12, borderTopWidth: 1, borderTopColor: index > 0 ? tokens.divider : "transparent", opacity: pressed ? 0.7 : 1 }]}
        >
          <View style={{ width: AV, height: AV, borderRadius: AV / 2, overflow: "hidden", backgroundColor: tokens.surface2, alignItems: "center", justifyContent: "center" }}>
            {!p.hide_name && p.avatar_url ? <Image source={avatarSource(p.avatar_url)} style={{ width: "100%", height: "100%" }} contentFit="cover" cachePolicy="memory-disk" /> : <Icon name="people" size={16} color={tokens.muted} />}
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            {/* 🆕 T625 — شارةُ الحساب بجانب الاسم (GOLD · PLUS · الموثَّق…) — المكوّنُ الواحد نفسُه في كلِّ سطح */}
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <NameRow name={label}>
              <Text size={14} weight="600" numberOfLines={1} style={{ flexShrink: 1 }}>{label}</Text>
              {p.hide_name ? null : <IdentityBadges flags={identityFlags(p)} nameSize={14} />}
              </NameRow>
            </View>
            {p.username && !p.hide_name ? <Text size={12} muted numberOfLines={1}>@{p.username}</Text> : null}
          </View>
          {/* «تابِع» لمن لا تتابعه (الزرُّ الصغيرُ نفسُه في صفّ الأعضاء — T603)، و«يتابعك» لمن يتابعك وأنت تتابعه؛ وفي قائمة متابِعيّ
              كلُّهم يتابعونني فلا تُكتب. وصفُّك أنت بلا شيء (الخادمُ لا يضع له علاقة) */}
          {p.i_follow === false ? (
            requested.has(p.id) ? (
              <StatusPill size="sm" label={t.followRequested} color={tokens.muted} />
            ) : (
              <Button size="sm" label={t.followPill} busy={busy.has(p.id)} onPress={() => void follow(p)} style={{ minHeight: 28, paddingHorizontal: 14 }} />
            )
          ) : p.follows_me && !(dir === "followers" && !userId) ? (
            <StatusPill size="sm" label={t.followsYouTag} color={tokens.muted} />
          ) : null}
        </Pressable>
      );
    },
    [t, tokens, onClose, onOpen, dir, userId, requested, busy, follow],
  );
  const mine = !userId;
  const tabs = [
    /* العددُ أوّلاً ومختصراً: الخليّةُ تقصّ آخرَها، والكلمةُ المقصوصةُ تُفهم والرقمُ المقصوصُ يكذب (مراجعة) */
    /* T630 — العددُ نصٌّ أخٌ للكلمة لا داخلَها (`Segmented.count`): الآيفون كان يقصّ أسفلَ «يتابعونني» */
    { id: "followers", count: counts ? compactNum(counts.followers, locale) : undefined, label: mine ? t.followsTabFollowers : t.followsTabTheirFollowers },
    { id: "following", count: counts ? compactNum(counts.following, locale) : undefined, label: mine ? t.followsTabFollowing : t.followsTabTheirFollowing },
  ];
  return (
    <Sheet
      title={dir === "followers" ? (mine ? t.followsTabFollowers : t.followsTabTheirFollowers) : mine ? t.followsTabFollowing : t.followsTabTheirFollowing}
      header={
        <View style={{ flex: 1 }}>
          {/* بخلاياه المرنة (لا `bare`): الاسمان والعددان يُقصّان داخل خليّتهما ولا يدخلان تحت زرّ الإغلاق (مراجعةُ أندرويد) */}
          <Segmented
            items={tabs}
            value={dir}
            onChange={(v) => {
              haptic.pick();
              Keyboard.dismiss();
              setNeedle("");
              y.current = 0;
              setDir(v as "followers" | "following");
            }}
          />
        </View>
      }
      onClose={onClose}
      toast={toast}
    >
      {all && all.length > SEARCH_FROM ? (
        <View style={{ justifyContent: "center" }}>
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
            /* حقلُ البحث بمقاس حقل صفحة البحث (٤٨ · `radius.md` · ١٦) — لا مقاسٌ ثانٍ (مراجعةُ آيفون) */
            style={{ minHeight: 48, backgroundColor: tokens.surface2, borderWidth: 1, borderColor: tokens.border, borderRadius: radius.md, paddingStart: 36, paddingEnd: 12, paddingVertical: 10, fontSize: 16, color: tokens.fg, textAlign: "left" }}
          />
        </View>
      ) : null}
      {!people ? (
        <View style={{ height: heightOf((dir === dir0 ? count : counts?.[dir]) ?? 1), alignItems: "center", justifyContent: "center" }}>
          <Text size={13} muted style={{ textAlign: "center" }}>{q.isError ? t.apiInternal : t.shareLoadingPeople}</Text>
        </View>
      ) : people.length === 0 ? (
        n && all ? (
          /* لا نتيجة: الورقةُ بطولها لا تنكمش تحت الإصبع */
          <View style={{ height: heightOf(all.length), alignItems: "center", justifyContent: "center" }}>
            <Text size={13} muted style={{ textAlign: "center" }}>{t.followsNoMatch}</Text>
          </View>
        ) : (
          <Text size={13} muted style={{ textAlign: "center", paddingVertical: 24 }}>{t.followListEmpty}</Text>
        )
      ) : (
        <FlatList
          key={dir}
          keyboardShouldPersistTaps="handled"
          data={people}
          renderItem={renderItem}
          keyExtractor={(p) => p.id}
          getItemLayout={(_, index) => ({ length: ROW_H, offset: ROW_H * index, index })}
          /* الارتفاعُ من القائمة كاملةً لا المُصفّاة: الورقةُ لا تنكمش مع كلِّ حرف. والنتائجُ تبدأ من الأعلى فتبقى ظاهرةً فوق لوحة المفاتيح */
          style={{ height: heightOf(all?.length ?? people.length) }}
          keyboardDismissMode="on-drag"
          contentOffset={{ x: 0, y: dir === dir0 && !n ? Math.min(startY, Math.max(0, people.length * ROW_H - heightOf(all?.length ?? people.length))) : 0 }}
          onScroll={(e) => {
            /* موضعُ قائمةٍ مُصفّاةٍ لا يُعاد إلى القائمة كاملة */
            y.current = n ? 0 : e.nativeEvent.contentOffset.y;
          }}
          scrollEventThrottle={32}
          initialNumToRender={Math.ceil(MAX_H / ROW_H) + 1 + (dir === dir0 ? Math.ceil(startY / ROW_H) : 0)}
          maxToRenderPerBatch={8}
          windowSize={5}
          showsVerticalScrollIndicator={false}
        />
      )}
    </Sheet>
  );
}
