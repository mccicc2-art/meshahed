import type { WebViewMessageEvent } from "react-native-webview";

/**
 * A-89 + A-92 (المدقّق ٢٧ و٣٠ نوفمبر) — **رسائلُ متصفّح الربط تُقبل من صفحات المنصّة وحدها**.
 * المتصفّحُ يفتح صفحاتٍ ليست من المنصّة (رابطٌ خارجيٌّ يُسمح به ويُقاس مضيفُه)، وما يصل منها لا يُجيب طلباً ولا يغيّر حالةَ
 * الربط. فحصٌ واحدٌ للمتصفّحات كلِّها كي لا يُنسى في متصفّحٍ يُضاف بعدُ — كما في إصلاح شاهد (A-84).
 */
export function fromHost(e: WebViewMessageEvent, hosts: RegExp): boolean {
  return hosts.test(e.nativeEvent.url ?? "");
}
