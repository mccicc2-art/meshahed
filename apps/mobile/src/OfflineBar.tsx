import React, { useEffect, useState } from "react";
import { AccessibilityInfo, View, useWindowDimensions } from "react-native";
import { NetworkStateType, useNetworkState } from "expo-network";
import { useApp } from "./state";
import { Text, pillSurface } from "./ui";
import { Icon } from "./icons";

/**
 * ====== 🆕 T754 — **شريطُ «لا اتصال» — «ج»** (المعتمد في الاستوديو، الجولة ٢٢؛ أحمد ٣ ديسمبر: «اجله للبناء المدفوع») ======
 *
 * التطبيقُ يعرض آخرَ ما حُفظ في الجهاز أصلاً (`cachePersist`)، فلا شاشةَ خطأٍ ولا زرَّ «حاول مجدداً» يحجب ما يُقرأ: سطرٌ صغيرٌ فوق
 * الشريط السفلي يقول إنّك غير متّصل وإنّ ما تراه محفوظ — لا يُلمس (اللمسُ يمرّ إلى ما تحته)، ويختفي وحده حين تعود الشبكة.
 * - **حالةُ الشبكة من النظام** (`expo-network`، وحدةٌ أصليّة — لذلك انتظر البناءَ المدفوع): بلا اتصالٍ أو اتصالٌ بلا إنترنت.
 * - **ثانيتان قبل الظهور**: عند الإقلاع وعند التبديل بين الواي فاي والبيانات يمرّ النظامُ بلحظة «لا شبكة» — شريطٌ يومض ويختفي إزعاج.
 * - **حالةٌ مجهولة لا تُظهره**: لا نقول «غير متّصل» إلّا بيقين.
 * - 🆕 مراجعةُ T754:
 *   - **«بلا اتصال» وحدَه** (`isConnected === false`) لا «بلا إنترنت»: `isInternetReachable` على أندرويد يعني «تحقّق النظامُ من
 *     الشبكة» — كاذبٌ على شبكات الفنادق والشبكات التي تحجب فحصَ غوغل وكثيرٍ من الـVPN والتطبيقُ يعمل، فيلتصق الشريطُ كذباً. وحالُ
 *     `UNKNOWN` (خطأٌ في الوحدة الأصليّة يعيد «لا اتصال») مجهولةٌ لا يقين.
 *   - **يُرسم مع الشريط السفلي وحدَه** (`TabDock` يحمله فوق الشريط بـ`bottom`) فيهبط معه حين يختفي، ولا يغطّي مُنشئَ الرسالة ولا
 *     ذيولَ الشاشات بلا شريط. **سطرٌ واحد** (~٤٠ نقطة) تحت إشعار الجذر (`navH + 72`) فلا يصطدمان.
 *   - **سطحُ الإشعار نفسُه** (`pillSurface` في `ui.tsx`) لا كبسولةٌ ثانية، وبلا `elevation` كي لا يعلو الدُّرجَ على أندرويد.
 *   - **قارئُ الشاشة يسمعه** حين يظهر (`announceForAccessibility`) — `accessibilityLiveRegion` لأندرويد وحده ولا يُعلن ما رُكّب للتوّ.
 */
const SHOW_AFTER_MS = 2_000;

export function OfflineBar({ bottom }: { bottom: number }) {
  const { t, tokens } = useApp();
  const { width } = useWindowDimensions();
  const net = useNetworkState();
  const offline = net.isConnected === false && net.type !== undefined && net.type !== NetworkStateType.UNKNOWN;
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!offline) {
      setShown(false);
      return;
    }
    const id = setTimeout(() => setShown(true), SHOW_AFTER_MS);
    return () => clearTimeout(id);
  }, [offline]);
  useEffect(() => {
    if (shown) AccessibilityInfo.announceForAccessibility(t.offlineBar);
  }, [shown, t.offlineBar]);
  if (!shown) return null;
  return (
    <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom, alignItems: "center" }}>
      <View
        style={{
          maxWidth: Math.min(448, width - 32),
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          paddingHorizontal: 16,
          paddingVertical: 10,
          ...pillSurface(tokens, tokens.border),
        }}
      >
        <Icon name="wifi-off" size={16} color={tokens.muted} />
        <Text size={13} weight="600" numberOfLines={1} style={{ flexShrink: 1 }}>{t.offlineBar}</Text>
      </View>
    </View>
  );
}
