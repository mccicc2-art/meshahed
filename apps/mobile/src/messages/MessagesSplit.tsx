import React, { useCallback, useEffect, useMemo, useState } from "react";
import { BackHandler, Platform, View } from "react-native";
import { useNavigation, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useApp } from "../state";
import { Text, TopBar } from "../ui";
import { Icon } from "../icons";
import { useLayout } from "../layout";
import { ErrorBoundary } from "../ErrorBoundary";
import { MessagesScreen } from "./MessagesScreen";
import { ConversationScreen } from "./ConversationScreen";
import { GroupScreen } from "./GroupScreen";
import { MessagesPane, bindSplit, chatParam, type ChatRef, type MessagesPaneCtx } from "./pane";
import type { Origin } from "./common";

/**
 * ====== 🆕 T729 — الرسائلُ على الآيباد: المحادثةُ بجانب الصندوق (التصميمُ المعتمد، المرحلة الثالثة «ج») ======
 *
 * شريطٌ واحدٌ برجوعه فوق لوحتين: الصندوقُ (الرسائل · الإشعارات) في جهة البداية بعرض ربع النافذة تقريباً (٣٢٠–٤٠٠)، والمحادثةُ بجانبه.
 * لمسُ محادثةٍ **يبدّل اللوحةَ في مكانها** (حالةٌ لا مسار)، فالرجوعُ يخرج من الرسائل كلِّها. الشاشاتُ نفسُها تُرسم في اللوحتين (تقرأ
 * `MessagesPane`) — لا نسخةٌ ثانية. ومفتاحُ اللوحة المحادثةُ نفسُها: كلُّ محادثةٍ تبدأ بحالتها (مسوّدةٌ · تحديد · ردّ) من جديد.
 */
export function MessagesSplit({ initialTab, from, initialChat }: { initialTab: "inbox" | "alerts"; from: Origin; initialChat: ChatRef | null }) {
  const { t, tokens } = useApp();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { width } = useLayout();
  const [active, setActive] = useState<ChatRef | null>(initialChat);
  const [everOpened, setEverOpened] = useState(!!initialChat);
  /* 🆕 T729 — المفتوحةُ في رابط الصفحة (`?open=`): تبقى حين تضيق النافذةُ تحت ٧٠٠ (شكلُ الجوال) ثمّ تتّسع ثانيةً */
  /* `navigation` الشاشةِ نفسِها لا `router`: ذاك يكتب في الشاشة التي في القمّة — وقد تكون «معلومات القروب» فوقنا (مراجعةُ الوكيل) */
  const navigation = useNavigation();
  useEffect(() => {
    navigation.setParams({ open: chatParam(active) } as never);
  }, [active, navigation]);
  /* 🆕 T729 — الصفحاتُ المدفوعةُ فوقنا («محادثة جديدة» · معلوماتُ القروب) تفتح هنا وتعود (`backToSplit`) */
  useEffect(() => {
    const st = navigation.getState();
    const key = st?.routes[st.index]?.key;
    if (!key) return;
    return bindSplit(key, (r) => {
      if ("open" in r) {
        setActive(r.open);
        setEverOpened(true);
      } else setActive((a) => (a && a.kind === r.close.kind && a.id === r.close.id ? null : a));
    });
  }, [navigation]);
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
  const open = useCallback((ref: ChatRef) => {
    setActive(ref);
    setEverOpened(true);
  }, []);
  const close = useCallback(() => setActive(null), []);
  const list = useMemo<MessagesPaneCtx>(() => ({ role: "list", active, open, close, everOpened }), [active, open, close, everOpened]);
  const chat = useMemo<MessagesPaneCtx>(() => ({ role: "chat", active, open, close, everOpened }), [active, open, close, everOpened]);
  const listW = Math.round(Math.min(400, Math.max(320, width * 0.28)));
  return (
    <View style={{ flex: 1, backgroundColor: tokens.bg, paddingTop: insets.top }}>
      <TopBar title="" onBack={back} backLabel={t.backAria} />
      <View style={{ flex: 1, flexDirection: "row", borderTopWidth: 1, borderTopColor: tokens.divider }}>
        <View style={{ width: listW, borderEndWidth: 1, borderEndColor: tokens.divider }}>
          <MessagesPane.Provider value={list}>
            <MessagesScreen initialTab={initialTab} from={from} />
          </MessagesPane.Provider>
        </View>
        <View style={{ flex: 1 }}>
          {active ? (
            <MessagesPane.Provider value={chat}>
              <ErrorBoundary key={`${active.kind}:${active.id}`} screen="messages">
                {active.kind === "peer" ? <ConversationScreen peer={active.id} from={from} /> : <GroupScreen id={active.id} from={from} />}
              </ErrorBoundary>
            </MessagesPane.Provider>
          ) : (
            /* 🆕 T729 — لوحةٌ فارغة (تبويبُ الإشعارات · صندوقٌ فارغ · محادثةٌ أُغلقت) تقول ما تنتظره لا بياضاً */
            <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 24 }}>
              <Icon name="mail" size={34} color={tokens.muted} />
              <Text size={15} muted style={{ textAlign: "center" }}>{t.msgPickChat}</Text>
            </View>
          )}
        </View>
      </View>
    </View>
  );
}
