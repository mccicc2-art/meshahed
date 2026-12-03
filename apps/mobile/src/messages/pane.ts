import { createContext, useContext } from "react";
import type { ThreadRoute } from "../thread/ThreadScreen";

/**
 * 🆕 T729 (الرسائلُ على الآيباد — التصميمُ المعتمد، المرحلة الثالثة «ج») — **اللوحتان**: صندوقُ الرسائل (`list`) والمحادثةُ (`chat`) جنباً
 * إلى جنب تحت شريطٍ واحد يملكه `MessagesSplit`. الصندوقُ يفتح المحادثةَ في اللوحة المجاورة بدل أن يدفع صفحة ويضيء صفَّها، والمحادثةُ
 * بلا زرّ رجوعها ولا حاشية الساعة، ومغادرتُها (إخفاءٌ · حظرٌ · خروجٌ من قروب · خيطٌ زال) تُفرغ اللوحةَ بدل أن تستبدل الصفحة.
 * خارجَ اللوحتين (الجوال) السياقُ فارغٌ وكلُّ شيءٍ كما كان.
 */
export type ChatRef = { kind: "peer" | "group"; id: string };
/** 🆕 T750 — صفحةٌ تُفتح في لوحة المحادثة بجانب الصندوق (r15-new-chat · r15-new-group · r15-group-info المعتمدة) بدل أن تُدفع فوق
 *  اللوحتين: «محادثة جديدة»، وإنشاءُ القروب، وإضافةُ أعضاءٍ إليه، ومعلوماتُه */
export type PanePage =
  | { kind: "new" }
  | { kind: "create" }
  | { kind: "add"; id: string }
  | { kind: "info"; id: string }
  /** 🆕 T753 — وجهةُ إشعارٍ هي نقاشٌ (غرفةٌ · مراجعةٌ · خبر) تُفتح بجانب الإشعارات (r15-notif-L) لا فوق اللوحتين */
  | { kind: "thread"; route: ThreadRoute; focus: string | null };
export type MessagesPaneCtx = {
  /** `page` — «محادثة جديدة» أو معلوماتُ القروب داخل لوحة المحادثة (T750) */
  role: "list" | "chat" | "page";
  active: ChatRef | null;
  open: (ref: ChatRef) => void;
  close: () => void;
  openPage: (p: PanePage) => void;
  closePage: () => void;
  /** فُتحت محادثةٌ مرّةً في هذه اللوحة — «أوّلُ محادثةٍ مفتوحة» للبداية وحدَها، لا بعد كلِّ إغلاق (مراجعةُ الوكيل: الإخفاءُ كان يعيد فتحَها) */
  everOpened: boolean;
};
/** `?open=peer:<id>` · `group:<id>` — المفتوحةُ في رابط صفحة اللوحتين */
export function chatParam(ref: ChatRef | null): string {
  return ref ? `${ref.kind}:${ref.id}` : "";
}
export function chatFromParam(v: string | undefined): ChatRef | null | undefined {
  if (v === undefined) return undefined;
  const m = /^(peer|group):(.+)$/.exec(v);
  return m ? { kind: m[1] as ChatRef["kind"], id: m[2] } : null;
}
export const MessagesPane = createContext<MessagesPaneCtx | null>(null);
export function useMessagesPane(): MessagesPaneCtx | null {
  return useContext(MessagesPane);
}

/**
 * 🆕 T729 (مراجعةُ أحمد: «ليش تؤجله؟») — **الصفحاتُ فوق اللوحتين تعود إليهما**: «محادثة جديدة» وإنشاءُ القروب ومعلوماتُ القروب تُدفع فوق
 * `MessagesSplit`، وكانت تفتح المحادثةَ بدفع صفحة لوحتين ثانية فوقها. الآن تطلب من اللوحتين المركَّبتين فتحَها (أو إفراغَها) ثمّ تُنزل
 * ما فوقهما بعددهم من حالة المكدّس (`dismiss(n)` — نهجُ `useHomeDoor`). بلا لوحتين مركَّبتين في المكدّس: كما كان.
 */
/** `close`: تُفرغ اللوحةُ إن كانت المحادثةُ المفتوحةُ هي هذه وحدَها (مراجعةُ الوكيل) */
type SplitReq = { open: ChatRef } | { close: ChatRef };
type NavLike = { getState: () => { index: number; routes: { key: string }[] } | undefined };
let bound: { key: string; handle: (r: SplitReq) => void } | null = null;
export function bindSplit(key: string, handle: (r: SplitReq) => void): () => void {
  const b = { key, handle };
  bound = b;
  return () => {
    if (bound === b) bound = null;
  };
}
/** يُرجع `true` إن عاد إلى اللوحتين ونفّذ الطلب؛ وإلّا فعلى المستدعي سلوكُه القديم */
export function backToSplit(navigation: NavLike, dismiss: (n: number) => void, req: SplitReq): boolean {
  if (!bound) return false;
  const st = navigation.getState();
  const at = st ? st.routes.findIndex((r) => r.key === bound!.key) : -1;
  const above = st && at >= 0 ? st.index - at : 0;
  if (above <= 0) return false;
  bound.handle(req);
  dismiss(above);
  return true;
}

/**
 * 🆕 T750 — **الصفحةُ داخل اللوحة تنفّذ طلبَها هنا**: «محادثة جديدة» ومعلوماتُ القروب صارتا تُفتحان في لوحة المحادثة على الآيباد
 * (لا فوق اللوحتين)، فطلبُ فتح محادثةٍ أو إفراغِ قروبٍ خرجتَ منه يذهب إلى اللوحتين مباشرةً وتُطوى الصفحة. يُرجع `true` إن نفّذه.
 */
export function paneGo(pane: MessagesPaneCtx | null, req: SplitReq): boolean {
  if (!pane || pane.role !== "page") return false;
  if ("open" in req) pane.open(req.open);
  else {
    if (pane.active && pane.active.kind === req.close.kind && pane.active.id === req.close.id) pane.close();
    pane.closePage();
  }
  return true;
}
