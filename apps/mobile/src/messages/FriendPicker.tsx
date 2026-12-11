import React, { useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { api, qk } from "../api";
import { useApp } from "../state";
import { Button, Text, TextInput } from "../ui";
import { Icon } from "../icons";
import { radius } from "../theme";
import { haptic } from "../haptics";
import { IdentityBadges, NameRow, identityFlags } from "../IdentityBadges";
import { Avatar } from "../community/CommunityCards";
import { displayNameOf } from "@/core/people";
import { MSG_NOTE_MAX, MSG_SHARE_MAX } from "@/core/contracts/messages";
import { Chip } from "../library/Chip";
import type { FriendsPayload } from "../contracts";
import { SYSTEM_FONT_CAP } from "../fontScale";

/**
 * ====== منتقي صديقٍ للإرسال — `FriendPicker` الواحد (G6 ثمّ Phase 11-M · M5) ======
 *
 * 🔑 **وُلد في ورقة مشاركة القائمة (G6) ونُقل هنا في M5** لأنّ «أرسِله لـ…» في صفحة العمل هو الشيءُ نفسُه: اختيارٌ واحدٌ من
 * المتابعة المتبادلة (`/api/v1/me/friends` ⇐ `myMutualFollows` — القاعدةُ تردّ ما سواهم) + ملاحظةٌ حتّى ٢٨٠ حرفاً ثمّ «أرسل».
 * **منتقٍ واحدٌ لبابين** (القاعدة ٣) — ما يُرسَل (قائمةٌ أو عمل) يقرّره `onSend` عند صاحبه.
 * والشارةُ بجانب الاسم كما في `SendShareSheet` الويب (D-773ب): من يُرسَل إليه يُعرَف كما يُعرَف في كلِّ سطح.
 */
export type SendOutcome = { sent: number; total: number };

/**
 * 🆕 T-MULTI (أحمد ١١ ديسمبر: «اذا بشير لصديقاتي … ما اقدر ارسله لهم مره وحده» ثمّ «١١ أ») — **صديقٌ أو أكثر** حتّى `MSG_SHARE_MAX`:
 * الصفُّ نفسُه بدائرة الاختيار نفسِها (تقبل أكثر من واحد — كدعوة القائمة `ListInviteSheet`)، وخانةُ بحثٍ فوقها، والمختارون رقائقُ
 * (`Chip` الواحدة) تُحذف بلمسة، والزرُّ يقول العدد. طلبٌ واحدٌ للجميع (`recipient_ids`)، والخادمُ يقول من وصلهم.
 */
export function FriendPicker({ onSend, onError }: { onSend: (recipientIds: string[], note: string | null) => Promise<SendOutcome | void>; onError: (e: unknown) => void }) {
  const { t, tokens } = useApp();
  const q = useQuery({
    queryKey: qk.tag("me:friends"),
    queryFn: async () => (await api<FriendsPayload>("/api/v1/me/friends")).data.people,
    staleTime: 5 * 60_000,
  });
  const [picked, setPicked] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (!picked.length || busy) return;
    setBusy(true);
    try {
      await onSend(picked, note.trim() || null);
      haptic.success();
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  };
  const toggle = (id: string) => {
    haptic.pick();
    setPicked((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : cur.length >= MSG_SHARE_MAX ? cur : [...cur, id]));
  };
  const all = q.data;
  const n = query.trim().toLowerCase();
  const people = useMemo(
    () => (all && n ? all.filter((p) => !p.hide_name && `${p.nickname ?? ""} ${p.username ?? ""}`.toLowerCase().includes(n)) : all),
    [all, n],
  );
  const chosen = useMemo(() => (all ? picked.map((id) => all.find((p) => p.id === id)).filter((p): p is NonNullable<typeof p> => !!p) : []), [all, picked]);
  return (
    <View style={{ gap: 12 }}>
      {!all ? (
        <Text size={13} muted style={{ textAlign: "center", paddingVertical: 24 }}>{q.isError ? t.apiInternal : t.shareLoadingPeople}</Text>
      ) : all.length === 0 ? (
        <Text size={13} muted style={{ textAlign: "center", paddingVertical: 24 }}>{t.shareNoMutual}</Text>
      ) : (
        <>
          <Text size={12} muted>{t.shareSendPickHintMany(MSG_SHARE_MAX)}</Text>
          {/* البحثُ بخانة دعوة القائمة نفسِها — تظهر حين تطول القائمة */}
          {all.length > 6 ? (
            <TextInput
              maxFontSizeMultiplier={SYSTEM_FONT_CAP}
              value={query}
              onChangeText={setQuery}
              placeholder={t.listInviteSearch}
              placeholderTextColor={tokens.muted}
              accessibilityLabel={t.listInviteSearch}
              returnKeyType="search"
              style={{ height: 44, borderRadius: radius.md, borderWidth: 1, borderColor: tokens.border, backgroundColor: tokens.bg, paddingHorizontal: 14, fontSize: 15, color: tokens.fg }}
            />
          ) : null}
          <ScrollView nestedScrollEnabled /* T-KB — داخل ورقةٍ تُمرَّر: أندرويد يعطي السحبَ للخارجيّة بلا هذا */ style={{ maxHeight: 280 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            {(people ?? []).map((p, i) => {
              const on = picked.includes(p.id);
              const full = !on && picked.length >= MSG_SHARE_MAX;
              const label = displayNameOf(p, t.anonymousUser);
              return (
                <Pressable
                  key={p.id}
                  onPress={() => toggle(p.id)}
                  disabled={full}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on, disabled: full }}
                  style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, borderTopWidth: i > 0 ? 1 : 0, borderTopColor: tokens.divider, opacity: full ? 0.4 : 1 }}
                >
                  <Avatar uri={p.hide_name ? null : p.avatar_url} size={36} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                      <NameRow name={label}>
                      <Text size={14} weight="600" numberOfLines={1} style={{ flexShrink: 1 }}>{label}</Text>
                      {p.hide_name ? null : <IdentityBadges flags={identityFlags(p)} nameSize={14} />}
                      </NameRow>
                    </View>
                    {p.username && !p.hide_name ? <Text size={12} muted numberOfLines={1}>@{p.username}</Text> : null}
                  </View>
                  {/* الاختيارُ: دائرةٌ بحدٍّ تمتلئ بلون التمييز — نمطُ دعوة القائمة، لا عنصرَ اختيارٍ ثانٍ */}
                  <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: on ? tokens.accent : tokens.border, backgroundColor: on ? tokens.accent : "transparent", alignItems: "center", justifyContent: "center" }}>
                    {on ? <Icon name="check-line" size={12} color={tokens.onAccent} /> : null}
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>
          {chosen.length ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {chosen.map((p) => {
                const label = displayNameOf(p, t.anonymousUser);
                return (
                  <Chip
                    key={p.id}
                    label={label}
                    active={false}
                    onPress={() => toggle(p.id)}
                    a11yLabel={t.shareRemoveFriend(label)}
                    leading={<Avatar uri={p.hide_name ? null : p.avatar_url} size={20} />}
                    trailing={<Icon name="close" size={12} color={tokens.muted} />}
                  />
                );
              })}
            </View>
          ) : null}
          <NoteField value={note} onChange={setNote} />
          <Button label={t.shareSendToMany(picked.length)} busy={busy} disabled={!picked.length} onPress={() => void send()} />
        </>
      )}
    </View>
  );
}

/** سطرُ الملاحظة الاختياريّ — حدُّ `sendShare`/`sendListShare` (٢٨٠) */
export function NoteField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { t, tokens } = useApp();
  return (
    <TextInput maxFontSizeMultiplier={SYSTEM_FONT_CAP}
      value={value}
      onChangeText={(v) => onChange(v.slice(0, MSG_NOTE_MAX))}
      placeholder={t.shareSendNotePlaceholder}
      accessibilityLabel={t.shareSendNotePlaceholder}
      placeholderTextColor={tokens.muted}
      multiline
      maxLength={MSG_NOTE_MAX}
      /* 🆕 T-KB (أحمد ١١ ديسمبر: «اذا بعمل شير و بكتب كلام … الكيبورد ما ينزل أبدا») — كانت «عودة» تضيف سطراً ولا شيءَ يُنزل
         اللوحة (اللمسُ خارج الورقة يغلقها كلَّها)، فيبقى «أرسل» تحتها. الملاحظةُ سطرٌ قصير (٢٨٠): «تمّ» تُنزل اللوحة وتُظهر الزرّ */
      returnKeyType="done"
      submitBehavior="blurAndSubmit"
      textAlignVertical="top"
      style={{ minHeight: 72, backgroundColor: tokens.surface2, borderWidth: 1, borderColor: tokens.border, borderRadius: radius.control, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: tokens.fg, textAlign: "left" }}
    />
  );
}
