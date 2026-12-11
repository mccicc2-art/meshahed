import React from "react";
import { Redirect, useLocalSearchParams } from "expo-router";
import { ActivityFeedScreen } from "../src/member/ActivityFeedScreen";
import { ErrorBoundary } from "../src/ErrorBoundary";
import { originOf } from "../src/thread/route";

/**
 * `/activity` — «النشاط» (🆕 D-1213؛ 🆕 T937 سجلّاً زمنيّاً بأزرار التقويم — أحمد ١٢ ديسمبر «٦٦ ل١ … نفذ»).
 * المشاهداتُ صارت «يوميات» (T936): بابُ `scope=watch` القديمُ (إشعارٌ أو رابطٌ محفوظ) يذهب إليها.
 */
export default function Activity() {
  const { from, scope } = useLocalSearchParams<{ from?: string; scope?: string }>();
  if (scope === "watch") return <Redirect href={{ pathname: "/diary", params: from ? { from } : {} }} />;
  return (
    <ErrorBoundary screen="profile">
      <ActivityFeedScreen from={originOf(from)} />
    </ErrorBoundary>
  );
}
