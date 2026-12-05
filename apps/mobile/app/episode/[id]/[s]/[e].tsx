import React from "react";
import { useLocalSearchParams } from "expo-router";
import { EpisodeScreen } from "../../../../src/title/EpisodeScreen";
import { ErrorBoundary } from "../../../../src/ErrorBoundary";

/**
 * 🆕 T782 — `/episode/[id]/[s]/[e]` — صفحةُ الحلقة أصليّةً: تُدفع من صفِّ الحلقة في تبويب «الحلقات»، ومن «اكتب رأيك» في التقييم
 * السريع (`?write=1` يفتح ورقةَ التقييم). السابقةُ والتالية تستبدلها في المكدّس فلا يطول الرجوع.
 */
export default function Episode() {
  const { id, s, e, from, write } = useLocalSearchParams<{ id: string; s: string; e: string; from?: string; write?: string }>();
  const origin = from === "discover" ? "discover" : from === "search" ? "search" : from === "home" ? "home" : from === "community" ? "community" : from === "web" ? "web" : "library";
  return (
    <ErrorBoundary screen="title">
      <EpisodeScreen key={`${id}:${s}:${e}`} id={Number(id)} season={Number(s)} episode={Number(e)} from={origin} write={write === "1"} />
    </ErrorBoundary>
  );
}
