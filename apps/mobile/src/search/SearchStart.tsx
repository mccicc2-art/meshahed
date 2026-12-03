import React from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Image } from "expo-image";
import { useApp } from "../state";
import { Button, Text } from "../ui";
import { Icon } from "../icons";
import { radius } from "../theme";
import { Avatar } from "../community/CommunityCards";
import { displayNameOf, profileHref, type PersonLite } from "@/core/people";
import type { SearchTrendingItem } from "../contracts";
import { RowsSkeleton, Tail, type MemberFollow } from "./SearchRows";

const POSTER_W = 128;

/**
 * 🆕 T753 (الصورةُ المعتمدة r15-search-start) — **بدايةُ «الكل» على الآيباد**: «الرائج اليوم» شريطُ ملصقاتٍ ١٢٨ برقم الترتيب كبيراً في زاويته
 * (الثلاثةُ الأولى بلون الهويّة كصفّ الجوال)، و«أعضاء مميّزون» وجوهٌ بأزرار المتابعة (فعلُ المتابعة الواحد عبر `follow`)، وبطاقةُ «ما تعرف
 * الاسم؟» تفتح البحثَ بالوصف. كانت صفوفاً ممدودةً بعرض الشاشة. المكوّناتُ مكوّناتُ التطبيق نفسُها (الزرُّ الواحد · `Avatar` · `Tail`).
 */
export function SearchStart({
  shown,
  pending,
  members,
  follow,
  onTitle,
  onMember,
  onDesc,
}: {
  shown: SearchTrendingItem[];
  pending: boolean;
  members: PersonLite[];
  follow: (userId: string) => MemberFollow;
  onTitle: (r: SearchTrendingItem) => void;
  onMember: (href: string) => void;
  onDesc: () => void;
}) {
  const { t, tokens } = useApp();
  const head = (icon: "trending" | "people", title: string) => (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 }}>
      <Icon name={icon} size={18} color={tokens.accent} />
      <Text size={18} weight="800">{title}</Text>
    </View>
  );
  return (
    <View style={{ gap: 28 }}>
      {shown.length ? (
        <View>
          {head("trending", t.searchTrendingToday)}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14 }} keyboardShouldPersistTaps="handled">
            {shown.map((r, i) => (
              <Pressable
                key={`${r.mediaType}-${r.id}`}
                onPress={() => onTitle(r)}
                accessibilityRole="button"
                accessibilityLabel={`${i + 1} · ${r.title}`}
                style={({ pressed }) => ({ width: POSTER_W, gap: 6, opacity: pressed ? 0.75 : 1 })}
              >
                <View style={{ width: POSTER_W, height: POSTER_W * 1.5, borderRadius: radius.md, overflow: "hidden", backgroundColor: tokens.surface2 }}>
                  {r.poster ? <Image source={{ uri: r.poster }} style={{ width: "100%", height: "100%" }} contentFit="cover" transition={120} /> : null}
                  {/* الرقمُ لاتينيٌّ في زاوية البداية السفلى بظلٍّ يفصله عن الصورة (العموديُّ وحده كي لا ينقلب في RTL) */}
                  <Text
                    size={34}
                    weight="800"
                    color={i < 3 ? tokens.accent : "#fff"}
                    maxFontSizeMultiplier={1}
                    style={{ position: "absolute", bottom: 4, start: 10, fontVariant: ["tabular-nums"], textShadowColor: "rgba(0,0,0,0.85)", textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 8 }}
                  >
                    {String(i + 1)}
                  </Text>
                </View>
                <Text size={13} numberOfLines={1}>{r.title}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : pending ? (
        <RowsSkeleton rows={2} />
      ) : null}
      {members.length ? (
        <View>
          {head("people", t.searchFeaturedMembers)}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 20 }} keyboardShouldPersistTaps="handled">
            {members.map((m) => {
              const href = profileHref(m);
              const open = href && !m.hide_name ? href : null;
              const f = follow(m.id);
              const name = displayNameOf(m, t.anonymousUser);
              return (
                <View key={m.id} style={{ width: 104, alignItems: "center", gap: 6 }}>
                  <Pressable onPress={open ? () => onMember(open) : undefined} disabled={!open} accessibilityRole={open ? "button" : undefined} accessibilityLabel={name} style={{ alignItems: "center", gap: 6 }}>
                    <Avatar uri={m.hide_name ? null : m.avatar_url} size={76} />
                    <Text size={14} weight="700" numberOfLines={1} style={{ maxWidth: 104 }}>{name}</Text>
                  </Pressable>
                  {f ? (
                    <Button
                      size="sm"
                      variant={f.state === "none" ? "primary" : "ghost"}
                      label={f.state === "following" ? t.followingPill : f.state === "requested" ? t.followRequested : t.followPill}
                      accessibilityLabel={f.state === "none" ? t.followAria(name) : undefined}
                      busy={f.busy}
                      onPress={f.onPress}
                      style={{ minHeight: 30, minWidth: 88, paddingHorizontal: 10 }}
                    />
                  ) : null}
                </View>
              );
            })}
          </ScrollView>
        </View>
      ) : null}
      <Pressable
        onPress={onDesc}
        accessibilityRole="button"
        accessibilityLabel={t.searchByDesc}
        style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 16, paddingHorizontal: 18, borderRadius: radius.card, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.surface, opacity: pressed ? 0.8 : 1 })}
      >
        <Icon name="sparkles" size={22} color={tokens.accent} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text size={16} weight="700">{t.searchNoName}</Text>
          <Text size={13} muted>{t.searchByDescSub}</Text>
        </View>
        <Tail color={tokens.muted} />
      </Pressable>
    </View>
  );
}
