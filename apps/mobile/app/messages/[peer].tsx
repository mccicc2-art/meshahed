import React from "react";
import { useLocalSearchParams } from "expo-router";
import { ConversationScreen } from "../../src/messages/ConversationScreen";
import { originOf } from "../../src/messages/common";
import { ErrorBoundary } from "../../src/ErrorBoundary";
import { MessagesSplit } from "../../src/messages/MessagesSplit";
import { chatFromParam } from "../../src/messages/pane";
import { useLayout } from "../../src/layout";

/** `/messages/[peer]` — خيطُ محادثةٍ أصليّاً (Phase 11-M · M4)؛ `?with=` الويب يصل هنا. V-B (D-1356) — وإن سقطت فرسالةٌ و«حاول مجدداً» يعيد تركيبَها؛ لا صفحةَ ويبٍ بديلة */
export default function Conversation() {
  const { peer, from, open } = useLocalSearchParams<{ peer: string; from?: string; open?: string }>();
  const origin = originOf(from);
  /* 🆕 T729 — على الآيباد المحادثةُ تُفتح بجانب الصندوق */
  const { tablet } = useLayout();
  return (
    <ErrorBoundary screen="messages">
      {tablet ? <MessagesSplit initialTab="inbox" from={origin} initialChat={chatFromParam(open) === undefined ? { kind: "peer", id: String(peer) } : (chatFromParam(open) ?? null)} /> : <ConversationScreen peer={String(peer)} from={origin} />}
    </ErrorBoundary>
  );
}
