import React from "react";
import { useLocalSearchParams } from "expo-router";
import { ThreadRouteScreen } from "../../../../src/thread/route";

/** `/review/[kind]/[id]/[user]` — الرأيُ وخيطُه أصليّاً (Phase 11-M · M3) */
export default function Review() {
  const { kind, id, user, from, compose, r, s, e } = useLocalSearchParams<{ kind: string; id: string; user: string; from?: string; compose?: string; r?: string; s?: string; e?: string }>();
  /* 🆕 T807 — `s`/`e`: مراجعةُ حلقةٍ وخيطُها (من «تعليق» تحت بطاقتها في الخطّ) — الرقمان معاً أو مراجعةُ العمل كما كانت */
  const sn = s != null && s !== "" ? Number(s) : NaN;
  const en = e != null && e !== "" ? Number(e) : NaN;
  const ep = Number.isInteger(sn) && Number.isInteger(en) && sn >= 0 && en >= 0 ? { s: sn, e: en } : {};
  /* 🆕 N2-fix — `compose=1`: جاء من «تعليق» — يُفتح حقلُ الردّ مباشرةً */
  return <ThreadRouteScreen route={{ t: "review", kind: kind === "movie" ? "movie" : "tv", id: Number(id), user: String(user), ...ep }} from={from} compose={compose === "1"} focus={r ?? null} />;
}
