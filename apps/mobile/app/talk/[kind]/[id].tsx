import React from "react";
import { useLocalSearchParams } from "expo-router";
import { ThreadRouteScreen } from "../../../src/thread/route";

/** `/talk/[kind]/[id]` — غرفةُ نقاش العمل أصليّةً (Phase 11-M · M3)؛ و`?r=` صفحةُ منشورٍ أو ردٍّ فيها (R55)؛ و`?s=&e=` غرفةُ حلقة (T782) */
export default function Talk() {
  const { kind, id, from, r, s, e } = useLocalSearchParams<{ kind: string; id: string; from?: string; r?: string; s?: string; e?: string }>();
  /* 🆕 T782 — `?s=&e=`: غرفةُ حلقةٍ بعينها (من «نقاش الحلقة» في صفحة الحلقة) */
  const season = Number(s);
  const ep = Number(e);
  const episode = kind === "tv" && Number.isInteger(season) && season >= 0 && Number.isInteger(ep) && ep >= 1 ? { season, episode: ep } : null;
  /* 🆕 R58 — «النقاش العام»: `/talk/general/0` */
  const k = kind === "movie" ? "movie" : kind === "general" ? "general" : "tv";
  return <ThreadRouteScreen route={{ t: "talk", kind: k, id: k === "general" ? 0 : Number(id) }} from={from} focus={r ?? null} episode={episode} />;
}
