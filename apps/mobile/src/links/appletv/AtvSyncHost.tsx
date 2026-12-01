import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useApp } from "../../state";
import { mark } from "../../perfMarks";
import { afterOf, fetchLinks, syncDue, type SyncOutcome } from "../netflix/sync";
import type { NfxSyncState } from "../netflix/NetflixSyncHost";
import { ATV_HOME, AtvWeb, type AtvPageState, type AtvSeen, type AtvWebRef } from "./bridge";
import { atvOf, readAtvLocal, runAtvSync, takeAtvRead, writeAtvLocal, type AtvReadOut } from "./sync";
import { afterOpen, queueAuto, trackJob } from "../syncGate";

/**
 * ====== 🆕 مضيفُ مزامنة Apple TV — مرّةً فوق المكدّس (المهمّة ٦٥٢، أخو مضيف برايم بحرفه) ======
 *
 * مزامنةٌ واحدةٌ في وقتٍ واحد ومن مكانٍ واحد (`requestAtvSync`)، وصامتةٌ عند الفتح إن مضت المدّة (`syncDue`)، ومهلةُ ثلاث دقائق.
 * الصفحةُ المخفيّةُ رئيسيّةُ Apple TV، ثمّ تُطلب واجهتُها بترويسات الصفحة نفسِها (`api`).
 * - لا جلسة ⇐ «انتهت الجلسة» على الجهاز، ولا محاولةَ تالية حتى يعيد العضوُ الدخول.
 * - صفحةٌ بلا زرِّ دخولٍ ولا حسابٍ ظاهرٍ بعد نصف دقيقة ⇐ «لم تُقرأ» وسببُها في القياس (`why`: ما رآه السكربت) — لا انتظارَ ثلاث دقائق.
 * - الخروجُ عند الفكّ: تُمسح كوكياتُ الصفحة التي يصلها سكربت.
 */
export type AtvJob = NfxSyncState["job"];

let state: NfxSyncState = { job: null, phase: null, pct: 0, last: null };
const subs = new Set<() => void>();
const set = (patch: Partial<NfxSyncState>) => {
  state = { ...state, ...patch };
  for (const f of subs) f();
};

export function useAtvSync(): NfxSyncState {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => state,
  );
}

export function requestAtvSync(kind: "auto" | "manual" | "import"): boolean {
  if (state.job) return false;
  set({ job: { kind }, phase: "reading", pct: 0 });
  return true;
}

/** يمسح جلسةَ Apple TV من متصفّح هذا الجهاز (فكُّ الربط) — يُحلّ حين تنتهي الصفحة أو مهلتُها */
export function requestAtvSignOut(): Promise<void> {
  return new Promise((resolve) => {
    const start = () => {
      set({ job: { kind: "signout" }, phase: null, pct: 0 });
      const f = () => {
        if (!state.job) {
          subs.delete(f);
          resolve();
        }
      };
      subs.add(f);
      setTimeout(() => {
        subs.delete(f);
        if (state.job?.kind === "signout") set({ job: null, phase: null });
        resolve();
      }, 15_000);
    };
    if (!state.job) start();
    else {
      const f = () => {
        if (!state.job) {
          subs.delete(f);
          start();
        }
      };
      subs.add(f);
    }
  });
}

const JOB_MS = 3 * 60_000;
/** كم تُنتظر الصفحةُ حتى تُظهر حسابَها أو زرَّ دخولها */
const READY_MS = 30_000;
const CHECK_GAP_MS = 10 * 60_000;

export function AtvSyncHost() {
  const { me } = useApp();
  const st = useAtvSync();
  const web = useRef<AtvWebRef>(null);
  const [after, setAfter] = useState<number | null | undefined>(undefined);
  /* 🆕 T579 — «إضافة مشاهداتي تلقائياً» مطفأ ⇒ هذه المزامنةُ تسأل ولا تكتب (يُقرأ مع حدِّها من الخادم) */
  const ask = useRef(false);
  const busy = useRef(false);
  const lastCheck = useRef(0);
  const startedAt = useRef(0);
  /* ما رآه السكربتُ آخرَ مرّة — سببُ «لم تُقرأ» حين لا تُظهر الصفحةُ حساباً ولا زرَّ دخول (`h` ترويسات · `u` حساب · `b` زرّ · من أين) */
  const waitWhy = useRef("");
  /* 🆕 T659 — قراءةُ نافذة الدخول الجاهزة: الاستيرادُ يجري بها بلا صفحةٍ مخفيّة */
  const pre = useRef<AtvReadOut | null>(null);
  const uid = me?.id ?? null;

  const check = useCallback(async () => {
    if (!uid || state.job) return;
    const now = Date.now();
    if (now - lastCheck.current < CHECK_GAP_MS) return;
    lastCheck.current = now;
    const p = atvOf(await fetchLinks());
    const loc = readAtvLocal(uid);
    if (!syncDue(p) || loc.expired || loc.profile) return;
    /* 🆕 المهمّة ٦٧٩ (أحمد «٢أ») — تصطفّ خلف أيِّ مزامنةٍ جارية لمنصّةٍ أخرى (`../syncGate.ts`) */
    queueAuto("appletv", () => requestAtvSync("auto"));
  }, [uid]);

  /* 🆕 المهمّة ٦٧٩ (أحمد «٢أ») — بعد عشر ثوانٍ من الفتح ومن كلِّ عودة، لا لحظتَهما: الشاشةُ الأولى تأخذ الشبكةَ وحدَها */
  useEffect(() => afterOpen(() => void check()), [check]);
  /* والبوّابةُ تعرف متى تجري مهمّةُ هذه المنصّة ومتى تنتهي — فلا تبدأ تلقائيّةٌ أخرى معها */
  const busyNow = !!st.job;
  useEffect(() => trackJob("appletv", busyNow), [busyNow]);

  const finish = useCallback(
    (outcome: SyncOutcome) => {
      const kind = state.job?.kind;
      if (!kind) return;
      if (kind !== "signout") {
        const s = outcome.ok ? outcome.stats : undefined;
        /* قياسُ نتفليكس نفسُه بنوعٍ يسبقه `appletv.` — لا اسمَ جديدَ في قائمة الخادم */
        mark("nfx.sync", Math.max(0, Date.now() - startedAt.current), {
          /* 🆕 المهمّة ٥٦٨ — نقطةٌ لا نقطتان: القياسُ يقبل `[\w.-]` وحدها، فكان النوعُ بنقطتين يسقط من الصفّ بصمت */
          kind: `appletv.${kind}`,
          result: outcome.ok ? "ok" : outcome.reason,
          /* 🆕 المهمّة ٥٧١ — لماذا لم تُقرأ: ردُّ Apple أو انتقالُ الصفحة أو المهلة (قياسُ أحمد بعد R319: `unreadable` بلا سبب) */
          ...(!outcome.ok && outcome.reason === "unreadable" ? { why: waitWhy.current || web.current?.why() || "job" } : {}),
          ...(outcome.ok ? { ep: outcome.episodes, mv: outcome.movies } : {}),
          ...(s ? { items: s.items, rec: s.rec, part: s.part, skip: s.skip, unm: s.unm } : {}),
        });
      }
      set({ job: null, phase: null, pct: 0, last: { at: Date.now(), kind, outcome } });
      /* 🆕 المهمّة ٥٦١ — لا شريطَ لمزامنة الفتح: الخادمُ يرسل إشعارَ الجوال ويكتب سطرَ الجرس (أحمد «٢ب»: الاثنان في الثانية نفسِها تكرار) */
    },
    [],
  );

  const job = st.job;
  useEffect(() => {
    if (!job || job.kind === "signout") return;
    startedAt.current = Date.now();
    pre.current = job.kind === "import" ? takeAtvRead() : null;
    let alive = true;
    void fetchLinks().then((d) => {
      if (!alive) return;
      const p = atvOf(d);
      if (!p || p.stopped) {
        set({ job: null, phase: null, last: { at: Date.now(), kind: job.kind, outcome: { ok: false, reason: "server" } } });
        return;
      }
      ask.current = p.auto_add === false;
      setAfter(afterOf(p));
    });
    waitWhy.current = "";
    const timer = setTimeout(() => finish({ ok: false, reason: "unreadable" }), JOB_MS);
    const wait = setTimeout(() => {
      if (busy.current || !state.job) return;
      waitWhy.current = waitWhy.current || "noready";
      finish({ ok: false, reason: "unreadable" });
    }, READY_MS);
    return () => {
      alive = false;
      clearTimeout(timer);
      clearTimeout(wait);
      setAfter(undefined);
      busy.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job]);

  const onReady = useCallback(async () => {
    if (!uid || busy.current || !state.job || after === undefined) return;
    if (state.job.kind === "signout") {
      setTimeout(() => set({ job: null, phase: null }), 300);
      return;
    }
    busy.current = true;
    try {
      const outcome = await runAtvSync(pre.current ? null : (web.current as AtvWebRef), uid, after, {
        auto: state.job?.kind === "auto",
        ask: ask.current,
        stopped: () => !state.job,
        phase: (phase) => set({ phase }),
        pct: (pct) => set({ pct }),
      }, pre.current);
      if (!outcome.ok && outcome.reason === "signed-out") writeAtvLocal(uid, { expired: true });
      finish(outcome);
    } catch {
      finish({ ok: false, reason: "unreadable" });
    } finally {
      busy.current = false;
    }
  }, [uid, after, finish]);

  const onPageState = useCallback(
    (s: AtvPageState, _path: string, seen: AtvSeen | null) => {
      if (!state.job) return;
      if (seen) waitWhy.current = `h${seen.h}u${seen.u}b${seen.b}.${seen.src}`.slice(0, 16);
      if (state.job.kind === "signout") {
        set({ job: null, phase: null });
        return;
      }
      if (s === "signed-out") {
        if (uid) writeAtvLocal(uid, { expired: true });
        finish({ ok: false, reason: "signed-out" });
      } else if (s === "gate") {
        if (uid) writeAtvLocal(uid, { profile: true });
        finish({ ok: false, reason: "profile" });
      }
    },
    [uid, finish],
  );

  /* القراءةُ الجاهزة: تبدأ حين يُعرف حدُّ المزامنة من الخادم — بلا صفحة */
  useEffect(() => {
    if (job && job.kind !== "signout" && pre.current && after !== undefined) void onReady();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job, after]);

  const mounted = job ? (job.kind === "signout" || (after !== undefined && !pre.current) ? ATV_HOME : null) : null;

  return (
    <>
      {mounted ? <AtvWeb key={job?.kind ?? "-"} ref={web} url={mounted} mode="hidden" onReady={() => void onReady()} onPageState={onPageState} signOut={job?.kind === "signout"} /> : null}
    </>
  );
}
