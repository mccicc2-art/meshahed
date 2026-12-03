import React from "react";
import { useLocalSearchParams } from "expo-router";
import { GroupScreen } from "../../../../src/messages/GroupScreen";
import { originOf } from "../../../../src/messages/common";
import { ErrorBoundary } from "../../../../src/ErrorBoundary";
import { MessagesSplit } from "../../../../src/messages/MessagesSplit";
import { chatFromParam } from "../../../../src/messages/pane";
import { useLayout } from "../../../../src/layout";

/** 🆕 `/messages/group/[id]` — خيطُ القروب (الهجرة ٢٠٥)؛ وإشعارُه (`/messages?group=`) يصل هنا */
export default function Group() {
  const { id, from, open } = useLocalSearchParams<{ id: string; from?: string; open?: string }>();
  /* 🆕 T729 — على الآيباد القروبُ يُفتح بجانب الصندوق */
  const { tablet } = useLayout();
  return (
    <ErrorBoundary screen="messages">
      {tablet ? <MessagesSplit initialTab="inbox" from={originOf(from)} initialChat={chatFromParam(open) === undefined ? { kind: "group", id: String(id) } : (chatFromParam(open) ?? null)} /> : <GroupScreen id={String(id)} from={originOf(from)} />}
    </ErrorBoundary>
  );
}
