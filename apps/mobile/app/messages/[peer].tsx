import React from "react";
import { useLocalSearchParams } from "expo-router";
import { originOf } from "../../src/messages/common";
import { ErrorBoundary } from "../../src/ErrorBoundary";
import { MessagesSplit } from "../../src/messages/MessagesSplit";
import { chatFromParam } from "../../src/messages/pane";
import { useLayout } from "../../src/layout";
import { PhoneChat } from "../../src/messages/PhoneChat";

/** `/messages/[peer]` — خيطُ محادثةٍ أصليّاً (Phase 11-M · M4)؛ `?with=` الويب يصل هنا. V-B (D-1356) — وإن سقطت فرسالةٌ و«حاول مجدداً» يعيد تركيبَها؛ لا صفحةَ ويبٍ بديلة */
export default function Conversation() {
  const { peer, from, open } = useLocalSearchParams<{ peer: string; from?: string; open?: string }>();
  const origin = originOf(from);
  /* 🆕 T729 — على الآيباد المحادثةُ تُفتح بجانب الصندوق */
  const { tablet } = useLayout();
  return (
    <ErrorBoundary screen="messages">
      {tablet ? (
        <MessagesSplit initialTab="inbox" from={origin} initialChat={chatFromParam(open) === undefined ? { kind: "peer", id: String(peer) } : (chatFromParam(open) ?? null)} />
      ) : (
        /* T752 — النافذةُ ضاقت تحت ٧٠٠ والمحادثةُ المفتوحةُ في اللوح غيرُ محادثة الرابط (`?open=`): تُفتح هي لا الأولى — ومسوّدتُها معها */
        <PhoneChat open={chatFromParam(open)} fallback={{ kind: "peer", id: String(peer) }} from={origin} />
      )}
    </ErrorBoundary>
  );
}
