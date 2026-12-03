import React from "react";
import { useLocalSearchParams } from "expo-router";
import { StatsStory } from "../src/member/StatsStory";
import { ErrorBoundary } from "../src/ErrorBoundary";
import { originOf } from "../src/thread/route";

/** 🆕 قصّةُ «إحصائياتك» (ت٤ «ج») — تُفتح من الباب الواحد (`statsDoor`) أوّلَ مرّةٍ في الشهر، ومن زرّ الحصاد؛ و`scope=year` حصادُ السنة،
 *  و🆕 T744 `scope=month` حصادُ الشهر الماضي */
export default function StatsStoryRoute() {
  const { from, scope, member } = useLocalSearchParams<{ from?: string; scope?: string; member?: string }>();
  return (
    <ErrorBoundary screen="profile">
      {/* T747 — `member`: حصادُ شهر عضوٍ آخر من صورته (الشهرُ وحدَه) */}
      <StatsStory from={originOf(from)} scope={member ? "month" : scope === "year" ? "year" : scope === "month" ? "month" : "all"} member={member || undefined} />
    </ErrorBoundary>
  );
}
