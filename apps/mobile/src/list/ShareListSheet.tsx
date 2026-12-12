import React, { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Image } from "expo-image";
import { useQuery } from "@tanstack/react-query";
import { api, qk, write } from "../api";
import { CONFIG } from "../config";
import { shortPath } from "@/core/shareLink";
import { useApp } from "../state";
import { Button, Text } from "../ui";
import { Icon } from "../icons";
import { Sheet } from "../library/Sheet";
import { haptic } from "../haptics";
import { FriendPicker } from "../messages/FriendPicker";
import { num } from "@/core/i18n";
import type { CommunitiesPayload, CommunityPostBody, ListUpdateBody, ShareFriendBody, MsgShareResult } from "../contracts";
import { LinkSharePreview } from "../share/LinkSharePreview";

/**
 * ====== ورقةُ مشاركة القائمة — `ShareListSheet` (الويب) بالبكسل (Phase 11-G · G6) ======
 *
 * 🔑 **كانت آخرَ بابٍ ويبيٍّ في صفحة القائمة الأصليّة** (`?share=1`، D-952): قائمةٌ خاصّةٌ تُشارَك = تحميلُ مستند.
 * الآن ورقةٌ واحدةٌ بثلاثِ رؤى في حالةٍ محلّيّة (`main` · `friend` · `community`) **لا ورقاتٌ متراكبة** — وصفةُ الويب
 * حرفاً. **معلنةٌ**: إلى صديق (أساسيّ) · إلى مجتمع · مشاركةُ الرابط (ورقةُ النظام؛ 🆕 T792: بلا زرّ «نسخ الرابط» — أحمد «٢ب»: ورقةُ النظام فيها نسخ). **خاصّة**: زرٌّ واحد
 * «أعلنها وشارك الرابط» (`lists/update` بـ`isPublic:true` ثمّ ورقةُ المشاركة — 🆕 T792).
 *
 * 🔑 **الرابطُ الرسميّ دائماً** (`CONFIG.apiBase`، مقابلُ `siteUrl` في الويب) — لا عنوانٌ من نافذةٍ.
 * 🔑 **الأصدقاءُ = متابعةٌ متبادلة** (`/api/v1/me/friends` ⇐ `myMutualFollows`)، **والمجتمعاتُ** من `my_communities`؛
 * الإرسالُ يكتب `list_shares` (يصل صندوقَ المتلقّي) والنشرُ رسالةً نصُّها الرابط (فقاعةُ المجتمع تحوّله رابطاً).
 */
type View3 = "main" | "friend" | "community";

export function ShareListSheet({
  listId,
  name,
  isPublic,
  mine,
  onClose,
  onChanged,
  onToast,
  onError,
}: {
  listId: string;
  name: string;
  isPublic: boolean;
  /**
   * ⚖️ افتراقٌ محصورٌ عن الويب: «إلى صديق» **للمالك وحدَه** — `sendListShare` يطابق `user_id = me` فيرمي «القائمة غير
   * موجودة» لغيره؛ الويبُ يرسم الزرَّ لكلِّ معلنةٍ ويفشل عند الضغط. زرٌّ يفشل دائماً عيبٌ لا تكافؤ. المجتمعُ والرابطُ للكلّ.
   */
  mine: boolean;
  onClose: () => void;
  /** بعد الإعلان — صاحبُ الورقة يُعيد جلبَ القائمة */
  onChanged: () => void;
  onToast: (text: string) => void;
  onError: (e: unknown) => void;
}) {
  const { t, tokens, locale } = useApp();
  const [view, setView] = useState<View3>("main");
  const [busy, setBusy] = useState(false);
  /* 🆕 T647 — `loopztv.com/s/l2f1c9a7b3e` بدل المعرّف الكامل: أقصر، وبطاقتُه تمرّ من جدار البوتات (`core/shareLink`) */
  const url = `${CONFIG.apiBase}${shortPath(`/lists/${listId}`, { lang: locale })}`;

  /* 🆕 T976 — «شارك الرابط» يفتح المعاينة أوّلاً (أحمد ١٢ ديسمبر «اي موقع فيه مشاركة لازم يكون فيه معاينة»): بطاقةُ القائمة
     (`/api/og/list`) كما تصل، ثمّ الرابطُ أو الصورة. المعاينةُ نافذةٌ فوق الورقة، والورقةُ تبقى تحتها حتى تُغلق (T626) */
  const [preview, setPreview] = useState<null | "link" | "public">(null);
  const systemShare = () => setPreview("link");
  /* 🆕 T792 — «اجعلها معلنة وشارك الرابط» (أحمد «٣ب»): الإعلانُ ثمّ المعاينة فوق الورقة؛ والإبلاغُ والإشعارُ والإغلاقُ حين تُغلق
     المعاينة — `onChanged` في «قوائمي» يُغلق الورقةَ نفسَها، وإغلاقُها تحت نافذةٍ تُعرض يُسقطها في آيفون (مراجعةُ الوكيل) */
  const makePublicThenShare = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await write<{ done: true }>("/api/v1/lists/update", { listId, name, isPublic: true } satisfies ListUpdateBody);
      haptic.success();
      setPreview("public");
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  };
  const closePreview = () => {
    const was = preview;
    setPreview(null);
    if (was !== "public") return;
    /* الورقةُ تُغلق بعد أن تنتهي حركةُ إغلاق المعاينة فوقها: إغلاقُ الأب وابنُه يُغلق في اللحظة نفسها يرفضه آيفون (المراجع) */
    setTimeout(() => {
      onChanged();
      onToast(t.listMadePublic);
      onClose();
    }, 350);
  };

  const title = view === "friend" ? t.listShareToFriend : view === "community" ? t.listShareToCommunity : t.listShareSheetTitle;
  return (
    <Sheet title={title} onClose={onClose} scroll /* T-KB — المحتوى يُمرَّر فوق اللوحة وسحبُه يُنزلها، فـ«أرسل» يُبلَغ دائماً */>
      {view !== "main" ? (
        <Pressable onPress={() => setView("main")} hitSlop={8} accessibilityRole="button" accessibilityLabel={t.convBackAria} style={{ flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start", marginBottom: 8 }}>
          <View style={{ transform: [{ rotate: "90deg" }] }}>
            <Icon name="chevron-down" size={14} color={tokens.muted} />
          </View>
          <Text size={12} weight="600" muted>{t.listShareSheetTitle}</Text>
        </Pressable>
      ) : null}

      {view === "main" ? (
        <View style={{ gap: 10 }}>
          <Text size={13} muted style={{ lineHeight: 20 }}>{isPublic ? t.listSharePublicHint : t.listSharePrivateHint}</Text>
          {isPublic ? (
            <>
              {mine ? <Button label={t.listShareToFriend} onPress={() => setView("friend")} /> : null}
              <Button label={t.listShareToCommunity} variant={mine ? "ghost" : "primary"} onPress={() => setView("community")} />
              <Button label={t.listShareLinkBtn} variant="ghost" onPress={systemShare} />
            </>
          ) : (
            <Button label={t.listMakePublicShare} busy={busy} onPress={() => void makePublicThenShare()} />
          )}
        </View>
      ) : view === "friend" ? (
        /* 🆕 M5 — المنتقي نفسُه صار مشتركاً (`messages/FriendPicker`) — «أرسِله لـ…» في صفحة العمل يرسم منه أيضاً */
        <FriendPicker
          onSend={async (recipientIds, note) => {
            /* 🆕 T-MULTI — حتّى عشرة أصدقاء في طلبٍ واحد؛ `recipientId` للخادم الأقدم */
            const r = await write<MsgShareResult>("/api/v1/lists/share-friend", { listId, recipientId: recipientIds[0], recipientIds, note } satisfies ShareFriendBody);
            const sent = r?.sent?.length ?? 1;
            onToast(sent < recipientIds.length ? t.shareSentPartial(sent, recipientIds.length) : t.shareSentToMany(sent));
            onClose();
          }}
          onError={onError}
        />
      ) : (
        <CommunityPicker listUrl={url} onDone={onClose} onToast={onToast} onError={onError} />
      )}
      {preview ? <LinkSharePreview name={name} url={url} og={`/api/og/list/${encodeURIComponent(listId)}`} onClose={closePreview} /> : null}
    </Sheet>
  );
}

/** مجتمعاتي — الضغطُ ينشر الرابطَ في المجتمع فوراً (كالويب: لا خطوةَ تأكيدٍ ثانية) */
function CommunityPicker({ listUrl, onDone, onToast, onError }: { listUrl: string; onDone: () => void; onToast: (s: string) => void; onError: (e: unknown) => void }) {
  const { t, tokens, locale } = useApp();
  const q = useQuery({
    queryKey: qk.tag("me:communities"),
    queryFn: async () => (await api<CommunitiesPayload>("/api/v1/me/communities")).data.rooms,
    staleTime: 5 * 60_000,
  });
  const [busyId, setBusyId] = useState<string | null>(null);
  const post = async (id: string) => {
    if (busyId) return;
    setBusyId(id);
    try {
      await write<{ done: true }>("/api/v1/communities/post", { communityId: id, body: listUrl } satisfies CommunityPostBody);
      haptic.success();
      onToast(t.listSharePostedToast);
      onDone();
    } catch (e) {
      onError(e);
    } finally {
      setBusyId(null);
    }
  };
  const rooms = q.data;
  return (
    <View style={{ gap: 12 }}>
      {!rooms ? (
        <Text size={13} muted style={{ textAlign: "center", paddingVertical: 24 }}>{q.isError ? t.apiInternal : t.loadingLabel}</Text>
      ) : rooms.length === 0 ? (
        <Text size={13} muted style={{ textAlign: "center", paddingVertical: 24 }}>{t.listShareNoCommunities}</Text>
      ) : (
        <>
          <Text size={12} muted>{t.listSharePickCommunity}</Text>
          <ScrollView nestedScrollEnabled /* T-KB — داخل ورقةٍ تُمرَّر: أندرويد يعطي السحبَ للخارجيّة بلا هذا */ style={{ maxHeight: 320 }} showsVerticalScrollIndicator={false}>
            {rooms.map((c, i) => (
              <Pressable key={c.id} onPress={() => void post(c.id)} accessibilityRole="button" disabled={!!busyId} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, borderTopWidth: i > 0 ? 1 : 0, borderTopColor: tokens.divider, opacity: pressed || busyId === c.id ? 0.6 : 1 })}>
                <View style={{ width: 36, height: 36, borderRadius: 18, overflow: "hidden", backgroundColor: tokens.surface2, alignItems: "center", justifyContent: "center" }}>
                  {c.photo_url ? <Image source={{ uri: c.photo_url }} style={{ width: "100%", height: "100%" }} contentFit="cover" /> : <Icon name="people" size={16} color={tokens.muted} />}
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text size={14} weight="600" numberOfLines={1}>{c.name}</Text>
                  <Text size={12} muted numberOfLines={1}>{t.commMembers(num(c.member_count, locale))}</Text>
                </View>
                <Icon name="send" size={16} color={tokens.muted} />
              </Pressable>
            ))}
          </ScrollView>
        </>
      )}
    </View>
  );
}
