import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useApp } from "../../state";
import { NETFLIX_SIGNOUT, NETFLIX_VIEWED, NetflixWeb, type NetflixWebRef, type NfxReady } from "./bridge";
import { afterOf, fetchLinks, netflixOf, readLocal, runNetflixSync, syncDue, writeLocal, type SyncOutcome, type SyncPhase } from "./sync";
import { mark } from "../../perfMarks";
import { AppState } from "react-native";
import { afterOpen, queueAuto, trackJob } from "../syncGate";
import { beating, DONE_HOLD_MS, linksForJob, makeSyncLine, sessionReady, watchSync, type SyncWatch } from "../syncRun";

/**
 * ====== 🆕 مضيفُ مزامنة نتفليكس — مرّةً فوق المكدّس (خطّة `PLAN-NETFLIX-SYNC.md`، أحمد «٢ب» و«٣ب») ======
 *
 * 🔑 **مزامنةٌ واحدةٌ في وقتٍ واحد، ومن مكانٍ واحد**: «زامن الآن» في صفحة نتفليكس، والضغطُ المطوَّل في المدار، والفتحُ بعد ستّ
 * ساعات — كلُّها تطلب هنا (`requestNetflixSync`)، وهنا متصفّحٌ مخفيٌّ واحدٌ يُركَّب للمهمّة ويُهدم بعدها.
 * - **عند فتح التطبيق** (أحمد «٢ب»): مشتركُ Loopz+ ونتفليكس مربوطةٌ شغّالة ومضت ستُّ ساعات ⇐ مزامنةٌ صامتة، ورسالةٌ قصيرةٌ إن أُضيف
 *   جديدٌ وحده («٣ب»). **ولا جدولةَ في الخلفيّة** (القرار نفسُه): الآيفون لا يضمن وقتها.
 * - **انتهاءُ الجلسة** (تحويلٌ إلى صفحة الدخول): يُعلَّم على الجهاز، ولا محاولةَ تالية حتى يعيد العضوُ الدخول بنفسه.
 * - **مهلةُ ثلاث دقائق** للمهمّة كلِّها: صفحةٌ لا تجيب لا تُبقي متصفّحاً مخفيّاً حيّاً.
 */
export type NfxJob = { kind: "auto" | "manual" | "import" } | { kind: "signout" };
export type NfxSyncState = {
  job: NfxJob | null;
  phase: SyncPhase | null;
  pct: number;
  /** آخرُ نتيجة — تقرؤها صفحةُ نتفليكس لرسالتها */
  last: { at: number; kind: NfxJob["kind"]; outcome: SyncOutcome } | null;
};

let state: NfxSyncState = { job: null, phase: null, pct: 0, last: null };
const subs = new Set<() => void>();
const set = (patch: Partial<NfxSyncState>) => {
  state = { ...state, ...patch };
  for (const f of subs) f();
};
/* 🆕 المهمّة ٧٣٨ — خطُّ المهمّة كلِّها (`../syncRun.ts`): مراحلُ بحصصٍ لا طورٌ يعدّ من صفر. `opened`: عُرف حدُّ المزامنة وفُتحت الصفحة —
   قبلها يستبدل طلبُ العضو تلقائيّةً لم تبدأ؛ `ending`: اكتملت والخطُّ على مئة لحظةً قبل أن تُطوى البطاقة */
const line = makeSyncLine((pct) => {
  if (state.job && state.job.kind !== "signout") set({ pct });
});
let opened = false;
let ending = false;

export function useNetflixSync(): NfxSyncState {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => state,
  );
}

/** يطلب مزامنة — يعيد `false` إن كانت أخرى جارية */
export function requestNetflixSync(kind: "auto" | "manual" | "import"): boolean {
  /* 🆕 المهمّة ٧٣٨ (البند ٣) — «زامن الآن» وتلقائيّةٌ لم تفتح صفحتَها بعد: العضوُ ينتظر عينَه، فتُلغى وتبدأ مهمّتُه فوراً (كان يُتجاهل) */
  if (state.job && (kind === "auto" || state.job.kind !== "auto" || opened)) return false;
  opened = false;
  line.start();
  set({ job: { kind }, phase: "reading", pct: 0 });
  return true;
}

/** يُخرج جلسةَ نتفليكس من هذا الجهاز (فكُّ الربط) — يعيد وعداً يُحلّ حين تنتهي الصفحة أو مهلتُها */
export function requestNetflixSignOut(): Promise<void> {
  return new Promise((resolve) => {
    const start = () => {
      set({ job: { kind: "signout" }, phase: null, pct: 0 });
      const unsub = (() => {
        const f = () => {
          if (!state.job) {
            subs.delete(f);
            resolve();
          }
        };
        subs.add(f);
        return () => subs.delete(f);
      })();
      setTimeout(() => {
        unsub();
        if (state.job?.kind === "signout") set({ job: null, phase: null });
        resolve();
      }, 15_000);
    };
    if (!state.job) start();
    else {
      /* مزامنةٌ جارية تُنهى أوّلاً — ثمّ الخروج */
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

/** 🆕 المهمّة ٧٥٩ — من فتح الصفحة حتى تبدأ القراءة */
const PAGE_MS = 30_000;
/** ومن بدء القارئ في الصفحة حتى يجد مفاتيحَها */
const BOOT_MS = 60_000;
const CHECK_GAP_MS = 10 * 60_000;

export function NetflixSyncHost() {
  const { me } = useApp();
  const st = useNetflixSync();
  const web = useRef<NetflixWebRef>(null);
  const [after, setAfter] = useState<number | null | undefined>(undefined);
  /* 🆕 T579 — «إضافة مشاهداتي تلقائياً» مطفأ ⇒ هذه المزامنةُ تسأل ولا تكتب (يُقرأ مع حدِّها من الخادم) */
  const ask = useRef(false);
  const busy = useRef(false);
  const lastCheck = useRef(0);
  const uid = me?.id ?? null;
  /* 🆕 T551 — المزامنةُ الصامتةُ للجميع (أحمد «أ»): المجّانيُّ الذي ربط نتفليكس في خانته تتزامن كالمشترك */

  /* ───── المزامنةُ الصامتة عند الفتح ───── */
  const check = useCallback(async () => {
    if (!uid || state.job) return;
    /* 🆕 المهمّة ٧٣٨ (البند ١) — لا تلقائيّةَ قبل أن تجهز جلسةُ Loopz (دخولٌ أو تبديلُ حسابٍ للتوّ): تُعاد حين تصل */
    if (!(await sessionReady("netflix", () => void checkRef.current()))) return;
    if (state.job) return;
    const now = Date.now();
    if (now - lastCheck.current < CHECK_GAP_MS) return;
    lastCheck.current = now;
    const d = await fetchLinks();
    const p = netflixOf(d);
    const loc = readLocal(uid);
    /* 🆕 T552 — ملفٌّ لم يُختر («مَن يشاهد؟») كانتهاء الجلسة: لا محاولةَ صامتةً حتى يختاره العضوُ بنفسه */
    if (!syncDue(p) || loc.expired || loc.profile) return;
    /* 🆕 المهمّة ٦٧٩ (أحمد «٢أ») — تصطفّ خلف أيِّ مزامنةٍ جارية لمنصّةٍ أخرى (`../syncGate.ts`) */
    queueAuto("netflix", () => requestNetflixSync("auto"));
  }, [uid]);

  /* 🆕 المهمّة ٦٧٩ (أحمد «٢أ») — بعد عشر ثوانٍ من الفتح ومن كلِّ عودة، لا لحظتَهما: الشاشةُ الأولى تأخذ الشبكةَ وحدَها */
  useEffect(() => afterOpen(() => void check()), [check]);
  /* من ينتظر الجلسةَ ينادي آخرَ `check` (صاحبُ الحساب قد تبدّل وهو ينتظر) */
  const checkRef = useRef(check);
  useEffect(() => {
    checkRef.current = check;
  }, [check]);
  /* والبوّابةُ تعرف متى تجري مهمّةُ هذه المنصّة ومتى تنتهي — فلا تبدأ تلقائيّةٌ أخرى معها */
  const busyNow = !!st.job;
  useEffect(() => trackJob("netflix", busyNow), [busyNow]);

  /* ───── المهمّة: الحدُّ من الخادم أوّلاً، ثمّ يُركَّب المتصفّحُ المخفيّ ───── */
  const job = st.job;
  useEffect(() => {
    if (!job || job.kind === "signout") return;
    let alive = true;
    /* 🆕 المهمّة ٧٣٨ (البند ٢) — «من أين أكمل؟» يُعاد كلَّ ثانيتين حتى عشرين ثانية، ثمّ تنتهي المهمّةُ بسببها — لا انتظارَ ثلاث دقائق بلا صفحة */
    void linksForJob(() => alive).then((d) => {
      /* مهمّةٌ استُبدلت قبل أن يُنظَّف أثرُها لا تمسّ التي بعدها */
      if (!alive || state.job !== job) return;
      const p = netflixOf(d);
      if (!p || p.stopped) {
        finish({ ok: false, reason: "server" });
        return;
      }
      ask.current = p.auto_add === false;
      opened = true;
      arm(PAGE_MS);
      line.stage("page");
      setAfter(afterOf(p));
    });
    /* 🆕 T869 — لا مهلةَ ثابتةً للمهمّة: تُقطع حين تصمت ثلاثَ دقائق بلا ردٍّ أو تبلغ عشرَ دقائق (`watchSync`، خالد ٨ ديسمبر) */
    watch.current?.stop();
    watch.current = watchSync(() => finish({ ok: false, reason: "unreadable" }));
    /* 🆕 المهمّة ٧٥٩ (أحمد ٤ ديسمبر «١أ») — للصفحة مهلتُها: ثلاثون ثانيةً من فتحها حتى تبدأ القراءة، لا مهلةُ المهمّة كلِّها (ثلاث دقائق
       ثمّ «حاول لاحقاً» بلا سبب: اثنتا عشرة مزامنةً على iOS في يومٍ وقفت كلُّها هنا، `stg=page`) */
    seen.current = { state: "", path: "" };
    let wait: ReturnType<typeof setTimeout> | null = null;
    let armedAt = 0;
    const arm = (ms: number) => {
      if (wait) clearTimeout(wait);
      armedAt = Date.now();
      armedFor = ms;
      wait = setTimeout(noPage, ms);
    };
    let armedFor = PAGE_MS;
    const noPage = () => {
      if (busy.current || state.job !== job) return;
      /* التطبيقُ في الخلفيّة (أو عاد منها للتوّ فأطلق مؤقّتاً فات موعدُه): الصفحةُ كانت واقفةً معه لا عالقة — تُعطى مهلتَها من جديد */
      if (AppState.currentState !== "active" || Date.now() - armedAt > armedFor * 1.5) return arm(PAGE_MS);
      finish({ ok: false, reason: "unreadable", why: "page" });
    };
    pageArm.current = arm;
    return () => {
      alive = false;
      watch.current?.stop();
      if (wait) clearTimeout(wait);
      pageArm.current = null;
      setAfter(undefined);
      busy.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job]);

  const startedAt = useRef(0);
  /* 🆕 T869 — حارسُ المهمّة الجارية: نبضةٌ عند كلِّ ردٍّ من صفحة المنصّة أو من خادم Loopz (طورٌ أو تقدّم) */
  const watch = useRef<SyncWatch | null>(null);
  /* آخرُ ما قالته الصفحةُ في هذه المهمّة — لعلامة القياس حين تنتهي مهلتُها */
  const seen = useRef({ state: "", path: "" });
  const pageArm = useRef<((ms: number) => void) | null>(null);
  useEffect(() => {
    if (job && job.kind !== "signout") startedAt.current = Date.now();
  }, [job]);

  const finish = useCallback(
    (outcome: SyncOutcome) => {
      const kind = state.job?.kind;
      if (!kind || ending) return;
      /* 🆕 T552 — كلُّ مزامنةٍ تُقاس: نتيجتُها وسببُها وأعدادُها — فشلٌ صامتٌ (كاستيراد ٢٥ نوفمبر) يُقرأ لا يُخمَّن */
      if (kind !== "signout") {
        const s = outcome.ok ? outcome.stats : undefined;
        mark("nfx.sync", Math.max(0, Date.now() - startedAt.current), {
          kind,
          result: outcome.ok ? "ok" : outcome.reason,
          /* 🆕 المهمّة ٧٣٨ — أين وقفت حين فشلت: الخادم · الصفحة · القراءة · المطابقة · الكتابة */
          ...(outcome.ok ? {} : { stg: line.at() }),
          /* 🆕 المهمّة ٧٥٩ — صفحةٌ لم تفتح: آخرُ ما قالته ومسارُها (`noboot` = لم يعمل القارئُ فيها أصلاً) — السببُ يُقرأ من أوّل مرّة */
          /* وخروجٌ من الحساب يحمل مسارَه: أيُّ صفحةٍ عُدّت «صفحةَ دخول» */
          ...(!outcome.ok && outcome.reason === "signed-out" ? { go: seen.current.path.replace(/[^\w.-]+/g, ".").replace(/^\.+/, "").slice(0, 16) || "-" } : {}),
          ...(!outcome.ok && outcome.why === "page" ? { why: seen.current.state || "noboot", go: seen.current.path.replace(/[^\w.-]+/g, ".").replace(/^\.+/, "").slice(0, 16) || "-" } : {}),
          ...(outcome.ok ? { ep: outcome.episodes, mv: outcome.movies } : {}),
          ...(s ? { items: s.items, rec: s.rec, part: s.part, skip: s.skip, unm: s.unm } : {}),
          /* 🆕 T869 — أطولُ صمتٍ بين ردّين (`worst`، ms) وسببُ القطع إن قُطعت (`why`: idle · total) — آخراً: سببُ القطع يغلب سببَ الصفحة */
          ...(watch.current?.fields() ?? {}),
        });
      }
      const end = () => {
        ending = false;
        set({ job: null, phase: null, pct: 0, last: { at: Date.now(), kind, outcome } });
      };
      /* 🆕 المهمّة ٧٣٨ — اكتملت: الخطُّ يبلغ مئةً ويُرى لحظةً ثمّ تُطوى البطاقة. فشلت: يقف حيث هو ولا يقفز */
      if (outcome.ok && kind !== "signout") {
        ending = true;
        line.done();
        setTimeout(end, DONE_HOLD_MS);
      } else {
        line.stop();
        end();
      }
      /* 🆕 المهمّة ٥٦١ — لا شريطَ لمزامنة الفتح: الخادمُ يرسل إشعارَ الجوال ويكتب سطرَ الجرس (أحمد «٢ب»: الاثنان في الثانية نفسِها تكرار) */
    },
    [],
  );

  const onReady = useCallback(
    async (ready: NfxReady) => {
      if (!uid || busy.current || ending || !state.job || state.job.kind === "signout" || after === undefined) return;
      busy.current = true;
      try {
        const outcome = await runNetflixSync(beating(web.current as NetflixWebRef, () => watch.current?.beat()), ready, uid, after, {
          auto: state.job?.kind === "auto",
          ask: ask.current,
          stopped: () => !state.job || ending,
          phase: (phase) => {
            watch.current?.beat();
            line.stage(phase);
            set({ phase });
          },
          pct: (pct) => {
            watch.current?.beat();
            line.frac(pct / 100);
          },
        });
        finish(outcome);
      } catch {
        finish({ ok: false, reason: "unreadable" });
      } finally {
        busy.current = false;
      }
    },
    [uid, after, finish],
  );

  const onPageState = useCallback(
    (s: string, path: string) => {
      /* لحظةُ المئة: المهمّةُ اكتملت — ما تقوله الصفحةُ بعدها لا يعلّم الجهازَ «انتهت الجلسة» ولا يبدأ قراءةً ثانية */
      if (!state.job || ending) return;
      if (state.job.kind === "signout") {
        set({ job: null, phase: null });
        return;
      }
      seen.current = { state: s, path };
      /* `boot`: الصفحةُ فُتحت والقارئُ يبحث عن مفاتيحها (ملفّاتٌ تُجلب واحداً واحداً) — له مهلتُه، فلا يُحسب بحثُه «صفحةً لم تفتح» */
      if (s === "boot" && !busy.current) pageArm.current?.(BOOT_MS);
      if (s === "signed-out") {
        if (uid) writeLocal(uid, { expired: true });
        finish({ ok: false, reason: "signed-out" });
      } else if (s === "gate" || s === "pin") {
        /* 🆕 «gate»: نتفليكس تسأل «مَن يشاهد؟» بدل السجلّ — لا ملفَّ مختاراً؛ المزامنةُ الصامتة لا تختار عن العضو.
           🆕 T552: يُعلَّم على الجهاز فتقول صفحةُ نتفليكس «اختر ملفك من جديد» بزرّ — لا توقّفَ صامت */
        if (uid) writeLocal(uid, { profile: true });
        finish({ ok: false, reason: "profile" });
      } else if (s === "no-profile" || s === "error") {
        finish({ ok: false, reason: "unreadable" });
      }
    },
    [uid, finish],
  );

  const mounted = job ? (job.kind === "signout" ? NETFLIX_SIGNOUT : after !== undefined ? NETFLIX_VIEWED : null) : null;

  return (
    <>
      {mounted ? <NetflixWeb ref={web} url={mounted} mode="hidden" onReady={(r) => void onReady(r)} onPageState={onPageState} /> : null}
    </>
  );
}
