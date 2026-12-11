import React from "react";
import { useLocalSearchParams } from "expo-router";
import { DiaryScreen } from "../src/member/DiaryScreen";
import { ErrorBoundary } from "../src/ErrorBoundary";
import { originOf } from "../src/thread/route";

/** `/diary` — «يوميات» (🆕 T936): سجلُّ المشاهدة قائمةً بالأيّام، بابُه «سجلّ المشاهدة» في القائمة الجانبيّة */
export default function Diary() {
  const { from } = useLocalSearchParams<{ from?: string }>();
  return (
    <ErrorBoundary screen="profile">
      <DiaryScreen from={originOf(from)} />
    </ErrorBoundary>
  );
}
