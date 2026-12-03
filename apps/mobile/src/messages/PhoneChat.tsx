import React from "react";
import { ConversationScreen } from "./ConversationScreen";
import { GroupScreen } from "./GroupScreen";
import type { Origin } from "./common";
import type { ChatRef } from "./pane";

/**
 * 🆕 T752 — **المحادثةُ بعرض الجوال على مسارَي `/messages/[peer]` و`/messages/group/[id]`**: المحادثةُ المفتوحةُ في لوح الآيباد تُكتب في
 * `?open=` (`MessagesSplit`)، فإذا ضاقت النافذةُ تحت ٧٠٠ تُفتح هي لا محادثةُ الرابط الأولى — ومسوّدتُها معها (`useDraft`).
 * بلا `open` (أو لوحٍ بلا محادثة) فمحادثةُ الرابط كما كانت.
 */
export function PhoneChat({ open, fallback, from }: { open: ChatRef | null | undefined; fallback: ChatRef; from: Origin }) {
  const chat = open ?? fallback;
  /* المفتاحُ المحادثة (كلوح `MessagesSplit`): محادثةٌ أخرى تُركَّب من جديد فلا تنتقل مسوّدةُ هذه إليها */
  const key = `${chat.kind}:${chat.id}`;
  return chat.kind === "group" ? <GroupScreen key={key} id={chat.id} from={from} /> : <ConversationScreen key={key} peer={chat.id} from={from} />;
}
