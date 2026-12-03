import React from "react";
import { useLocalSearchParams } from "expo-router";
import { MessagesScreen } from "../../src/messages/MessagesScreen";
import { originOf } from "../../src/messages/common";
import { ErrorBoundary } from "../../src/ErrorBoundary";
import { MessagesSplit } from "../../src/messages/MessagesSplit";
import { chatFromParam } from "../../src/messages/pane";
import { useLayout } from "../../src/layout";

/**
 * `/messages` — «الرسائل والإشعارات» أصليّةً (Phase 11-M · M4): تُدفع فوق الجذور لا تبويباً (خطّة §٥)، من ظرف الرئيسيّة
 * وجرسها ومن «مراسلة» في أدوات المجتمع ومن روابط الويب (`native {route:"messages"}`). V-B (D-1356) — وإن سقطت فرسالةٌ و«حاول مجدداً» يعيد تركيبَها؛ لا صفحةَ ويبٍ بديلة.
 */
export default function Messages() {
  const { tab, from, open } = useLocalSearchParams<{ tab?: string; from?: string; open?: string }>();
  const origin = originOf(from);
  const initial = tab === "alerts" ? "alerts" : "inbox";
  /* 🆕 T729 — على الآيباد الصندوقُ والمحادثةُ جنباً إلى جنب */
  const { tablet } = useLayout();
  return (
    <ErrorBoundary screen="messages">
      {tablet ? <MessagesSplit initialTab={initial} from={origin} initialChat={chatFromParam(open) ?? null} /> : <MessagesScreen initialTab={initial} from={origin} />}
    </ErrorBoundary>
  );
}
