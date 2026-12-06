import React from "react";
import type { useRouter } from "expo-router";
import { ThreadScreen, threadQuery, type ThreadRoute } from "./ThreadScreen";
import { queryClient } from "../api";
import { ErrorBoundary } from "../ErrorBoundary";
import type { NativeRoot } from "../shell";

/** مِن أين فُتح النقاش — إليه يعود بابُ الويب (`returnTo`)، و`web` بلا عودة (نهجُ صفحة العمل D-949) */
export function originOf(from: string | undefined): NativeRoot | "web" {
  return from === "discover" || from === "search" || from === "home" || from === "community" || from === "library" ? from : "web";
}

/**
 * الأبوابُ الثلاثة إلى شاشةٍ واحدة (Phase 11-M · M3). V-B (D-1356) — وإن سقطت فرسالةٌ و«حاول مجدداً» يعيد تركيبَها؛ لا صفحةَ ويبٍ بديلة.
 */
export function ThreadRouteScreen({ route, from, compose = false, focus = null, episode = null }: { route: ThreadRoute; from: string | undefined; compose?: boolean; focus?: string | null; /** 🆕 T782 */ episode?: { season: number; episode: number } | null }) {
  const origin = originOf(from);
  return (
    <ErrorBoundary screen="thread">
      <ThreadScreen route={route} from={origin} compose={compose} focus={focus} episode={episode} />
    </ErrorBoundary>
  );
}

/**
 * 🆕 T753 — **قراءةُ مسار النقاش وحدَها** (بلا دفع): `openThreadPath` يدفعها صفحةً، ولوحةُ الرسائل على الآيباد تفتحها بجانب
 * الإشعارات (r15-notif-L). الشكلُ شكلُ روابط الويب نفسِها، فلا جدولَ مساراتٍ ثانٍ. `focus` = `?r=<id>` الردُّ الذي جاء من أجله الإشعار.
 */
export function threadRouteOf(path: string): { route: ThreadRoute; focus: string | null } | null {
  /* 🆕 R55 — `?r=<id>` صفحةُ منشورٍ أو ردٍّ في الغرفة · 🆕 R58 — و«النقاش العام» `/talk/general/0` */
  let m = /^\/talk\/(tv|movie|general)\/(\d+)\/?(?:\?r=([0-9a-f-]{36}))?$/i.exec(path);
  if (m) {
    const k = m[1].toLowerCase() === "movie" ? "movie" : m[1].toLowerCase() === "general" ? "general" : "tv";
    if (k === "general" && m[2] !== "0") return null;
    return { route: { t: "talk", kind: k, id: Number(m[2]) }, focus: m[3] ?? null };
  }
  /* 🆕 T509 — و`?r=<id>` في المراجعة والخبر: الشاشةُ تنزل إلى الردِّ وتُضيئه (وجهةُ الإشعار، «١٤ ب») */
  /* 🆕 T811 — ومراجعةُ الحلقة `?s=&e=` (وجهةُ جرسها، الهجرة ٣٠٥) — الرقمان معاً أو مراجعةُ العمل كما كانت */
  m = /^\/review\/(tv|movie)\/(\d+)\/([0-9a-f-]{36})\/?(?:\?([^#]*))?$/i.exec(path);
  if (m) {
    const q = new Map((m[4] ?? "").split("&").filter(Boolean).map((kv) => kv.split("=") as [string, string]));
    const r = q.get("r");
    const focus = r && /^[0-9a-f-]{36}$/i.test(r) ? r : null;
    const s = q.get("s");
    const e = q.get("e");
    const ep = s && e && /^\d{1,4}$/.test(s) && /^\d{1,4}$/.test(e) ? { s: Number(s), e: Number(e) } : {};
    return { route: { t: "review", kind: m[1].toLowerCase() === "movie" ? "movie" : "tv", id: Number(m[2]), user: m[3], ...ep }, focus };
  }
  m = /^\/post\/([^/?#]+)\/?(?:\?r=([0-9a-f-]{36}))?$/i.exec(path);
  if (m) return { route: { t: "post", key: decodeURIComponent(m[1]) }, focus: m[2] ?? null };
  return null;
}

/**
 * 🆕 11-M · M3 — **مسارُ ويبٍ للنقاش ⇐ دفعٌ أصليّ** (خطّة §٣: «النقاش ↗» وأبوابُ المجتمع). يعيد `false` لما ليس
 * نقاشاً فيبقى بابَ ويبٍ كما كان.
 */
export function openThreadPath(router: ReturnType<typeof useRouter>, path: string, from: NativeRoot | "web"): boolean {
  const hit = threadRouteOf(path);
  if (!hit) return false;
  const { route: r, focus } = hit;
  warm(r);
  const rp = focus ? { r: focus } : {};
  if (r.t === "talk") router.push({ pathname: "/talk/[kind]/[id]", params: { kind: r.kind, id: String(r.id), from, ...rp } });
  else if (r.t === "review")
    router.push({ pathname: "/review/[kind]/[id]/[user]", params: { kind: r.kind, id: String(r.id), user: r.user, from, ...rp, ...(r.s != null && r.e != null ? { s: String(r.s), e: String(r.e) } : {}) } });
  else router.push({ pathname: "/post/[key]", params: { key: r.key, from, ...rp } });
  return true;
}

/**
 * 🆕 1.12.7 — **الغرفةُ تُطلب قبل الدفع لا بعد تركيب شاشتها** (`thread.open` ٦٣٣ms على آيفون): الطلبُ كان يخرج من `useQuery`
 * بعد أن يرسم المتنقّلُ الشاشةَ الجديدة؛ الآن يخرج مع الضغطة، والشاشةُ تجده في الطريق (المفتاحُ والدالّةُ `threadQuery` نفسُهما).
 * غرفةٌ في الكاش طازجةٌ لا تُطلب ثانيةً (`staleTime`).
 */
export function warm(r: ThreadRoute) {
  void queryClient.prefetchQuery(threadQuery(r));
}
