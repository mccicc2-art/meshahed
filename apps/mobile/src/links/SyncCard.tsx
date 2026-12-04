import React, { useEffect, useMemo } from "react";
import { Pressable, View } from "react-native";
import { useApp } from "../state";
import { Button, Text } from "../ui";
import { radius } from "../theme";
import { Chevron } from "../settings/ui";
import { timeAgo } from "@/core/when";
import { PLATFORM_KINDS } from "@/core/deviceLinks";
import type { DeviceLinksState, PlatformKind } from "@/core/contracts/deviceLinks";
import { platformName } from "./api";
import { READ_LOCAL, REQUEST_SYNC, useAllSyncs } from "./hub";
import { queueAuto } from "./syncGate";

/**
 * ====== 🆕 T758 — **بطاقةُ المزامنة في صفحة الربط** (التصاميمُ المعتمدة ٤ ديسمبر: أربعُ حالاتٍ لمنصّةٍ واحدة، وأربعٌ لأكثر) ======
 * سطران وزرٌّ أو سهمٌ في وسط ارتفاعها، بحشوة صفّ «التسجيل التلقائي» نفسِها (١٢ × ١٤) — وارتفاعُها واحدٌ في كلِّ حالة: شريطُ التقدّم
 * خطٌّ رفيعٌ على حافّتها السفلى لا سطرٌ ثالث، فلا تقفز الصفحةُ حين تبدأ المزامنةُ أو تنتهي (أحمد: «الهوامش… مثل التسجيل التلقائي»).
 * الأولويّة: تُزامن الآن ⇐ فشلت (فشلُ واحدةٍ يُقال قبل نجاح غيرها) ⇐ انتهت للتوّ وأضافت ⇐ ساكنة.
 */

/** ما أُضيف للتوّ يبقى في البطاقة نصفَ ساعة، ثمّ تعود ساكنةً بـ«آخر مزامنة» */
const DONE_FOR_MS = 30 * 60_000;

export type PlatformHealth = {
  linked: PlatformKind[];
  running: PlatformKind[];
  failed: { p: PlatformKind; why: "expired" | "profile" | "error" }[];
  done: { p: PlatformKind; episodes: number; movies: number; auto: boolean; at: number }[];
  lastSync: string | null;
};

export function usePlatformHealth(d: DeviceLinksState | undefined): PlatformHealth {
  const { me } = useApp();
  const syncs = useAllSyncs();
  const uid = me?.id ?? "";
  const platforms = d?.platforms;
  const linked = useMemo(() => PLATFORM_KINDS.filter((k) => platforms?.some((p) => p.platform === k && !p.stopped)), [platforms]);
  /* ملفُّ كلِّ منصّةٍ على الجهاز («انتهت الجلسة» · «اختر ملفك») يُقرأ من جديد كلّما انتهت مزامنةٌ في أيٍّ منها */
  const stamp = linked.map((k) => syncs[k].last?.at ?? 0).join(",");
  const locals = useMemo(
    () => Object.fromEntries(linked.map((k) => [k, uid ? READ_LOCAL[k](uid) : {}])) as Record<PlatformKind, { expired?: boolean; profile?: boolean }>,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `stamp` يتبدّل بانتهاء أيِّ مزامنة، وهو ما يستحقّ القراءة من جديد
    [linked, uid, stamp],
  );
  const now = Date.now();
  const running = linked.filter((k) => !!syncs[k].job && syncs[k].job?.kind !== "signout");
  const failed: PlatformHealth["failed"] = [];
  const done: PlatformHealth["done"] = [];
  for (const k of linked) {
    const l = locals[k];
    const last = syncs[k].last;
    if (l?.expired) failed.push({ p: k, why: "expired" });
    else if (l?.profile) failed.push({ p: k, why: "profile" });
    else if (last && !last.outcome.ok && (last.outcome.reason === "unreadable" || last.outcome.reason === "server") && now - last.at < DONE_FOR_MS) failed.push({ p: k, why: "error" });
    else if (last && last.outcome.ok && last.outcome.episodes + last.outcome.movies > 0 && now - last.at < DONE_FOR_MS)
      done.push({ p: k, episodes: last.outcome.episodes, movies: last.outcome.movies, auto: last.kind === "auto", at: last.at });
  }
  const lastSync = linked
    .map((k) => platforms?.find((p) => p.platform === k)?.synced_at ?? null)
    .filter((x): x is string => !!x)
    .sort()
    .pop() ?? null;
  return { linked, running, failed, done, lastSync };
}

/**
 * ⚖️ **الحالُ هنا لا في الصفحة** (مراجعةُ الوكيل): نسبةُ المزامنة تتبدّل كلَّ ~١٥٠ms، فلو قُرئت في صفحة الربط لأعادت رسمَ المدار
 * وإيماءات السحب كلَّها مئةَ مرّةٍ في المزامنة الواحدة. الصفحةُ تُبلَّغ بما يغيّرها وحدَه (`onHealth`): أيُّ المنصّات تعذّرت (علامةُ
 * المدار)، والمربوطةُ، وهل في البطاقة «أُضيفت…» (فتُجلب قائمتُها) — مفتاحٌ نصّيٌّ لا يتبدّل مع النسبة.
 */
export function SyncCard({
  d,
  onOpen,
  onAdded,
  onHealth,
}: {
  d: DeviceLinksState;
  onOpen: (p: PlatformKind, act?: "relogin" | "profile") => void;
  onAdded: () => void;
  onHealth: (h: { alerts: PlatformKind[]; linked: PlatformKind[]; done: boolean }) => void;
}) {
  const { t, tokens } = useApp();
  const syncs = useAllSyncs();
  const health = usePlatformHealth(d);
  const { linked, running, failed, done, lastSync } = health;
  const key = `${failed.map((f) => f.p).join(",")}|${linked.join(",")}|${done.length > 0 ? 1 : 0}`;
  useEffect(() => {
    const [a, l, x] = key.split("|");
    onHealth({ alerts: (a ? a.split(",") : []) as PlatformKind[], linked: (l ? l.split(",") : []) as PlatformKind[], done: x === "1" });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- يُبلَّغ حين يتبدّل المفتاحُ وحدَه
  }, [key]);
  if (!linked.length) return null;
  const name = (p: PlatformKind) => platformName(p, t);
  const agoOf = (p: PlatformKind) => {
    const at = d.platforms?.find((x) => x.platform === p)?.synced_at;
    return at ? t.nfxLastSync(timeAgo(at, t)) : t.nfxNeverSynced;
  };

  let title = "";
  let sub = "";
  let dot: string | null = null;
  let action: React.ReactNode = null;
  let pct: number | null = null;
  let press: (() => void) | undefined;
  let warn = false;

  if (running.length) {
    const r = running[0];
    pct = Math.round(running.reduce((n, k) => n + syncs[k].pct, 0) / running.length);
    title = running.length > 1 ? t.syncRunningMany(running.length) : t.syncRunningOf(name(r));
    const stage = syncs[r].phase === "reading" ? t.syncReadingOf(name(r)) : t.syncMatching;
    sub = [...done.filter((x) => !running.includes(x.p)).map((x) => t.syncDoneOf(name(x.p))), stage].join(" · ");
  } else if (failed.length) {
    const f = failed[0];
    warn = true;
    dot = tokens.accent2;
    title = t.syncFailedOf(name(f.p));
    const other = done.find((x) => x.p !== f.p);
    sub = other
      ? t.syncOtherOk(name(other.p), other.episodes, other.movies)
      : `${f.why === "expired" ? t.syncExpiredOf(name(f.p)) : f.why === "profile" ? t.syncProfileOf(name(f.p)) : t.syncRetrySoon} · ${agoOf(f.p)}`;
    action =
      f.why === "error" ? (
        <Button size="sm" variant="ghost" label={t.nfxSyncNow} onPress={() => REQUEST_SYNC[f.p]("manual")} />
      ) : (
        <Button size="sm" label={f.why === "expired" ? t.nfxRelogin : t.nfxPickProfile} onPress={() => onOpen(f.p, f.why === "expired" ? "relogin" : "profile")} />
      );
  } else if (done.length) {
    dot = tokens.success;
    const latest = Math.max(...done.map((x) => x.at));
    const ago = timeAgo(new Date(latest).toISOString(), t);
    if (done.length === 1) {
      const x = done[0];
      title = t.syncAddedOf(name(x.p), x.episodes, x.movies);
      sub = `${x.auto ? t.syncAuto : t.syncManual} · ${ago}`;
    } else {
      title = t.syncAddedMany(done.length, done.reduce((n, x) => n + x.episodes, 0), done.reduce((n, x) => n + x.movies, 0));
      sub = [...done.map((x) => `${name(x.p)} ${x.episodes + x.movies}`), ago].join(" · ");
    }
    press = onAdded;
    action = <Chevron />;
  } else {
    title = lastSync ? t.nfxLastSync(timeAgo(lastSync, t)) : t.nfxNeverSynced;
    /* سطرٌ واحدٌ للمنصّة الواحدة ولأكثر: «للتطبيقين ·» قبله كان يقصّ آخرَه («تطبيق لوبز» قرارُ أحمد ٢٦ نوفمبر) */
    sub = t.nfxNextSync;
    action = (
      <Button
        size="sm"
        variant="ghost"
        label={t.nfxSyncNow}
        onPress={() => {
          /* الأولى فوراً (طلبُ العضو لا ينتظر)، والبقيّةُ في طابور البوّابة واحدةً بعد الأخرى — ستُّ متصفّحاتٍ مخفيّةٍ معاً تُثقل
             الأجهزةَ الأضعف (المهمّة ٦٧٩) */
          const [first, ...rest] = linked;
          REQUEST_SYNC[first]("manual");
          for (const k of rest) queueAuto(k, () => REQUEST_SYNC[k]("manual"));
        }}
      />
    );
  }

  const body = (
    <>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Text size={15} weight="800" numberOfLines={1} style={{ flexShrink: 1 }}>{title}</Text>
          {pct != null ? <Text size={13} weight="700" color={tokens.accent} style={{ marginStart: "auto", writingDirection: "ltr" }}>{`${pct}%`}</Text> : null}
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          {dot ? <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: dot }} /> : null}
          <Text size={12.5} muted numberOfLines={1} style={{ flexShrink: 1 }}>{sub}</Text>
        </View>
      </View>
      {action}
      {pct != null ? (
        /* شريطُ التقدّم على الحافّة السفلى — لا يزيد البطاقةَ سطراً */
        <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 3, backgroundColor: tokens.border }}>
          <View style={{ position: "absolute", top: 0, bottom: 0, start: 0, width: `${Math.max(4, pct)}%`, backgroundColor: tokens.accent }} />
        </View>
      ) : null}
    </>
  );
  const style = {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: 10,
    minHeight: 66,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: warn ? tokens.accent2 + "59" : tokens.border,
    backgroundColor: tokens.surface,
    overflow: "hidden" as const,
  };
  if (press) {
    return (
      <Pressable onPress={press} accessibilityRole="button" style={({ pressed }) => [style, pressed ? { backgroundColor: tokens.surface2 } : null]}>
        {body}
      </Pressable>
    );
  }
  return <View style={style}>{body}</View>;
}
