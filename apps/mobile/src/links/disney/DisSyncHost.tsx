import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useApp } from "../../state";
import { mark } from "../../perfMarks";
import { afterOf, fetchLinks, syncDue, type SyncOutcome } from "../netflix/sync";
import type { NfxSyncState } from "../netflix/NetflixSyncHost";
import { DISNEY_HOME, DisWeb, type DisPageState, type DisSeen, type DisWebRef } from "./bridge";
import { disOf, readDisLocal, runDisSync, takeDisRead, writeDisLocal, type DisRead } from "./sync";
import { afterOpen, queueAuto, trackJob } from "../syncGate";
import { beating, DONE_HOLD_MS, linksForJob, makeSyncLine, sessionReady, watchSync, type SyncWatch } from "../syncRun";

/**
 * ====== 🆕 مضيفُ مزامنة Disney+ — مرّةً فوق المكدّس (المهمّة ٦٥٤، أخو مضيف برايم بحرفه) ======
 *
 * مزامنةٌ واحدةٌ في وقتٍ واحد ومن مكانٍ واحد (`requestDisSync`)، وصامتةٌ عند الفتح إن مضت المدّة (`syncDue`)، ومهلةُ أربع دقائق.
 * الصفحةُ المخفيّةُ رئيسيّةُ Disney+، ثمّ تنتقل الصفحةُ نفسُها إلى صفحات الأعمال وتُقرأ كما رُسمت (`read`).
 * - لا جلسة ⇐ «انتهت الجلسة» على الجهاز، ولا محاولةَ تالية حتى يعيد العضوُ الدخول.
 * - صفحةٌ بلا زرِّ دخولٍ ولا حسابٍ ظاهرٍ بعد نصف دقيقة ⇐ «لم تُقرأ» وسببُها في القياس (`why`: ما رآه السكربت) — لا انتظارَ المهلة كلِّها.
 * - «مَن يشاهد؟» ⇐ «اختر ملفك من جديد» — المزامنةُ الصامتة لا تختار عن العضو.
 * - الخروجُ عند الفكّ: تُمسح كوكياتُ الصفحة التي يصلها سكربت.
 */
export type DisJob = NfxSyncState["job"];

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

export function useDisSync(): NfxSyncState {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => state,
  );
}

export function requestDisSync(kind: "auto" | "manual" | "import"): boolean {
  /* 🆕 المهمّة ٧٣٨ (البند ٣) — «زامن الآن» وتلقائيّةٌ لم تفتح صفحتَها بعد: العضوُ ينتظر عينَه، فتُلغى وتبدأ مهمّتُه فوراً (كان يُتجاهل) */
  if (state.job && (kind === "auto" || state.job.kind !== "auto" || opened)) return false;
  opened = false;
  line.start();
  set({ job: { kind }, phase: "reading", pct: 0 });
  return true;
}

/** يمسح جلسةَ Disney+ من متصفّح هذا الجهاز (فكُّ الربط) — يُحلّ حين تنتهي الصفحة أو مهلتُها */
export function requestDisSignOut(): Promise<void> {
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

/** كم تُنتظر الصفحةُ حتى تُظهر حسابَها أو زرَّ دخولها */
const READY_MS = 30_000;
const CHECK_GAP_MS = 10 * 60_000;
/** 🆕 T656 — كم تُنتظر صفحةٌ خارج الموقع قبل أن تُعدّ صفحةَ دخول */
const OFF_SITE_MS = 12_000;
/**
 * 🆕 T822 (خالد ٧ ديسمبر «٣ أ») — **مزامنتان متتاليتان انتهتا عند صفحة دخول Disney+ ⇐ «انتهت الجلسة» ويُطلب الدخول**.
 * T662 (٣٠ نوفمبر) منع الحكمَ من فشلٍ واحد: صفحةٌ مخفيّةٌ حُوّلت إلى الدخول مرّةً وصاحبُها داخل. لكنّ جلسةً ذهبت فعلاً (حذفُ التطبيق
 * وإعادةُ تنزيله تمسح كوكياتِه — ٦ ديسمبر) كانت تفشل كلَّ ساعتين بصمتٍ والربطُ يقول «مربوط». الثانيةُ على التوالي تحسم؛ ونجاحٌ أو
 * دخولٌ جديدٌ يصفّر العدّ.
 */
const LOGIN_FAILS_MAX = 2;
/** فشلٌ عند صفحة الدخول: يُعدّ، والثاني على التوالي يعلّم الجهاز ويُخرج النتيجةَ «خرجت» (تنبيهُها وزرُّها في بطاقة المزامنة) */
function loginFailed(uid: string | null): SyncOutcome {
  /* لا عدَّ بلا مهمّة مزامنةٍ جارية: فكُّ الربط يمرّ بصفحة الدخول عمداً، ومهمّةٌ انتهت لا تُعدّ مرّتين */
  if (!uid || !state.job || state.job.kind === "signout" || ending) return { ok: false, reason: "unreadable", why: "login" };
  const n = (readDisLocal(uid).loginFails ?? 0) + 1;
  writeDisLocal(uid, { loginFails: n, ...(n >= LOGIN_FAILS_MAX ? { expired: true } : {}) });
  return n >= LOGIN_FAILS_MAX ? { ok: false, reason: "signed-out" } : { ok: false, reason: "unreadable", why: "login" };
}
/* 🆕 T822 («١ أ») — كم تُتوقَّع القراءة حين لا قراءةَ سابقة تُقاس عليها، وحدّاها */
const READ_EXPECT_MS = 90_000;
const READ_EXPECT_MIN_MS = 20_000;
const READ_EXPECT_MAX_MS = 200_000;

/** اسمُ النطاق كلمةً تقبلها علامةُ القياس (`[\w.-]`، ١٦ حرفاً) — بلا «www.» ولا ما بعد الاسم */
const hostWord = (h: string) => h.replace(/^www\./i, "").replace(/[^\w.-]+/g, ".").slice(0, 12) || "-";

export function DisSyncHost() {
  const { me } = useApp();
  const st = useDisSync();
  const web = useRef<DisWebRef>(null);
  const [after, setAfter] = useState<number | null | undefined>(undefined);
  /* 🆕 T579 — «إضافة مشاهداتي تلقائياً» مطفأ ⇒ هذه المزامنةُ تسأل ولا تكتب (يُقرأ مع حدِّها من الخادم) */
  const ask = useRef(false);
  const busy = useRef(false);
  const lastCheck = useRef(0);
  const startedAt = useRef(0);
  /* 🆕 T869 — حارسُ المهمّة الجارية: نبضةٌ عند كلِّ ردٍّ من صفحة المنصّة أو من خادم Loopz (طورٌ أو تقدّم) */
  const watch = useRef<SyncWatch | null>(null);
  /* ما رآه السكربتُ آخرَ مرّة — سببُ «لم تُقرأ» حين لا تُظهر الصفحةُ حساباً ولا زرَّ دخول (`h` ترويسات · `u` حساب · `b` زرّ · من أين) */
  const waitWhy = useRef("");
  /* 🆕 T659 — قراءةُ نافذة الدخول الجاهزة: الاستيرادُ يجري بها بلا صفحةٍ مخفيّة */
  const pre = useRef<DisRead | null>(null);
  const off = useRef<ReturnType<typeof setTimeout> | null>(null);
  const uid = me?.id ?? null;

  const check = useCallback(async () => {
    if (!uid || state.job) return;
    /* 🆕 المهمّة ٧٣٨ (البند ١) — لا تلقائيّةَ قبل أن تجهز جلسةُ Loopz (دخولٌ أو تبديلُ حسابٍ للتوّ): تُعاد حين تصل */
    if (!(await sessionReady("disney", () => void checkRef.current()))) return;
    if (state.job) return;
    const now = Date.now();
    if (now - lastCheck.current < CHECK_GAP_MS) return;
    lastCheck.current = now;
    const p = disOf(await fetchLinks());
    let loc = readDisLocal(uid);
    /* 🆕 T662 — علامةُ «انتهت الجلسة» القديمة تُرفع (وُسم بها مستخدمُ الآيفون من فشلٍ واحد). ↪️ T822: التي جاءت من فشلين متتاليين
       عند صفحة الدخول تبقى حتى يدخل من جديد — ولا تلقائيّةَ معها (كنتفليكس) */
    if (loc.expired && (loc.loginFails ?? 0) < LOGIN_FAILS_MAX) loc = writeDisLocal(uid, { expired: false });
    if (!syncDue(p) || loc.profile || loc.expired) return;
    /* 🆕 المهمّة ٦٧٩ (أحمد «٢أ») — تصطفّ خلف أيِّ مزامنةٍ جارية لمنصّةٍ أخرى (`../syncGate.ts`) */
    queueAuto("disney", () => requestDisSync("auto"));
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
  useEffect(() => trackJob("disney", busyNow), [busyNow]);

  const finish = useCallback(
    (outcome: SyncOutcome) => {
      const kind = state.job?.kind;
      if (!kind || ending) return;
      if (kind !== "signout") {
        const s = outcome.ok ? outcome.stats : undefined;
        /* قياسُ نتفليكس نفسُه بنوعٍ يسبقه `disney.` — لا اسمَ جديدَ في قائمة الخادم */
        mark("nfx.sync", Math.max(0, Date.now() - startedAt.current), {
          /* 🆕 المهمّة ٥٦٨ — نقطةٌ لا نقطتان: القياسُ يقبل `[\w.-]` وحدها، فكان النوعُ بنقطتين يسقط من الصفّ بصمت */
          kind: `disney.${kind}`,
          result: outcome.ok ? "ok" : outcome.reason,
          /* 🆕 المهمّة ٧٣٨ — أين وقفت حين فشلت: الخادم · الصفحة · القراءة · المطابقة · الكتابة */
          ...(outcome.ok ? {} : { stg: line.at() }),
          /* 🆕 المهمّة ٥٧١ — لماذا لم تُقرأ: ردُّ Disney أو انتقالُ الصفحة أو المهلة (قياسُ أحمد بعد R319: `unreadable` بلا سبب) */
          ...(!outcome.ok && outcome.reason === "unreadable" ? { why: waitWhy.current || web.current?.why() || "job" } : {}),
          ...(!outcome.ok && outcome.why ? { src: outcome.why } : {}),
          /* 🆕 T656 — «خرجت» يقول ما رأت الصفحة (زرّ · ملفّ · نطاق)، فلا يُخمَّن سببُه كما خُمّن في ٣٠ نوفمبر */
          ...(!outcome.ok && outcome.reason === "signed-out" ? { why: waitWhy.current || "-" } : {}),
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

  const job = st.job;
  useEffect(() => {
    if (!job || job.kind === "signout") return;
    startedAt.current = Date.now();
    pre.current = job.kind === "import" ? takeDisRead() : null;
    let alive = true;
    /* 🆕 المهمّة ٧٣٨ (البند ٢) — «من أين أكمل؟» يُعاد كلَّ ثانيتين حتى عشرين ثانية، ثمّ تنتهي المهمّةُ بسببها — لا انتظارَ ثلاث دقائق بلا صفحة */
    void linksForJob(() => alive).then((d) => {
      /* مهمّةٌ استُبدلت قبل أن يُنظَّف أثرُها لا تمسّ التي بعدها */
      if (!alive || state.job !== job) return;
      const p = disOf(d);
      if (!p || p.stopped) {
        finish({ ok: false, reason: "server" });
        return;
      }
      ask.current = p.auto_add === false;
      opened = true;
      wait = setTimeout(noReady, READY_MS);
      line.stage("page");
      setAfter(afterOf(p));
    });
    waitWhy.current = "";
    /* 🆕 T869 — لا مهلةَ ثابتةً للمهمّة: تُقطع حين تصمت ثلاثَ دقائق بلا ردٍّ أو تبلغ عشرَ دقائق (`watchSync`، خالد ٨ ديسمبر) */
    watch.current?.stop();
    watch.current = watchSync(() => finish({ ok: false, reason: "unreadable" }));
    /* 🆕 المهمّة ٧٣٨ — مهلةُ ظهور الحساب تبدأ حين تُفتح الصفحة لا حين تبدأ المهمّة: انتظارُ الخادم لا يأكل منها */
    let wait: ReturnType<typeof setTimeout> | null = null;
    const noReady = () => {
      if (busy.current || !state.job) return;
      waitWhy.current = waitWhy.current || "noready";
      finish({ ok: false, reason: "unreadable", why: "time" });
    };
    return () => {
      alive = false;
      watch.current?.stop();
      if (wait) clearTimeout(wait);
      if (off.current) clearTimeout(off.current);
      off.current = null;
      setAfter(undefined);
      busy.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job]);

  const onReady = useCallback(async () => {
    /* عادت الصفحةُ إلى الموقع بحسابها — ليست صفحةَ دخول */
    if (off.current) clearTimeout(off.current);
    off.current = null;
    if (!uid || busy.current || ending || !state.job || after === undefined) return;
    if (state.job.kind === "signout") {
      setTimeout(() => set({ job: null, phase: null }), 300);
      return;
    }
    busy.current = true;
    try {
      const outcome = await runDisSync(pre.current ? null : (web.current ? beating(web.current as DisWebRef, () => watch.current?.beat()) : null), uid, after, {
        auto: state.job?.kind === "auto",
        ask: ask.current,
        stopped: () => !state.job || ending,
        phase: (phase) => {
          watch.current?.beat();
          line.stage(phase);
          /* 🆕 T822 («١ أ») — القراءةُ أطولُ ما في المهمّة (دقيقةٌ إلى ثلاث): خطُّها يزحف بحسب مدّة آخر قراءةٍ ناجحة لا يقف عند آخر حصّتها */
          if (phase === "reading") line.expect(Math.min(READ_EXPECT_MAX_MS, Math.max(READ_EXPECT_MIN_MS, readDisLocal(uid).readMs ?? READ_EXPECT_MS)));
          set({ phase });
        },
        pct: (pct) => {
          watch.current?.beat();
          line.frac(pct / 100);
        },
      }, pre.current);
      /* 🆕 T662 (أحمد ٣٠ نوفمبر: «اذا فيه فشل بدل ما يسجل خروج خلنا نعرف وش السبب»): فشلُ المزامنة لا يحكم بأنّ الجلسة انتهت ولا يطلب
         الدخول — الربطُ يبقى، والتنبيهُ يقول السبب، والعلامةُ تحفظ تفصيلَه. (مستخدمُ آيفون حُوّلت صفحتُه المخفيّة إلى دخول Disney فطُلب منه الدخول) */
      /* ↪️ T822 («٣ أ») — والثانيةُ على التوالي تطلبه (`loginFailed`) */
      finish(!outcome.ok && outcome.reason === "signed-out" ? loginFailed(uid) : outcome);
    } catch {
      finish({ ok: false, reason: "unreadable" });
    } finally {
      busy.current = false;
    }
  }, [uid, after, finish]);

  const onPageState = useCallback(
    (s: DisPageState, path: string, seen: DisSeen | null) => {
      /* لحظةُ المئة: المهمّةُ اكتملت — ما تقوله الصفحةُ بعدها لا يعلّم الجهازَ «انتهت الجلسة» ولا يبدأ قراءةً ثانية */
      if (!state.job || ending) return;
      if (seen && path !== "blank") waitWhy.current = `p${seen.pg}b${seen.b}k${seen.k}`;
      /* 🆕 T656 — صفحةٌ خارج disneyplus.com (مسارُها اسمُ نطاقٍ لا «/…») في المزامنة المخفيّة ليست خروجاً: الموقعُ يمرّ عند الفتح بنطاق
         دخوله ليتحقّق بصمتٍ ثمّ يعود (قياسُ أحمد ٣٠ نوفمبر: «خرجت» بعد ثانيتين من قراءةٍ ناجحة في النافذة الظاهرة، فعاد التطبيقُ يفتح الموقع).
         تُنتظر كـ«تُحمَّل»؛ والباقي هناك ١٢ ثانيةً صفحةُ دخولٍ حقيقيّة («خرجت» باسم نطاقه). وعلى الموقع نفسِه: زرُّ الدخول أربعَ ثوانٍ */
      if (off.current) clearTimeout(off.current);
      off.current = null;
      if (s === "signed-out" && !path.startsWith("/")) {
        waitWhy.current = `off.${hostWord(path)}`;
        /* بقيت هناك ١٢ ثانية ⇐ صفحةُ دخول: تنتهي المزامنةُ بسببها (`login`) — ولا يُطلب الدخول من مرّةٍ واحدة (T662)؛ ↪️ T822: الثانيةُ
           على التوالي تطلبه (`loginFailed`) */
        off.current = setTimeout(() => {
          off.current = null;
          if (!state.job || busy.current) return;
          finish(loginFailed(uid));
        }, OFF_SITE_MS);
        return;
      }
      if (state.job.kind === "signout") {
        set({ job: null, phase: null });
        return;
      }
      if (s === "signed-out") {
        waitWhy.current = `in.${waitWhy.current}`.slice(0, 16);
        finish(loginFailed(uid));
      } else if (s === "gate") {
        /* «مَن يشاهد؟» لا تظهر إلّا لداخل: الجلسةُ حيّة (T822) */
        if (uid) writeDisLocal(uid, { profile: true, loginFails: 0 });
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

  const mounted = job ? (job.kind === "signout" || (after !== undefined && !pre.current) ? DISNEY_HOME : null) : null;

  return (
    <>
      {mounted ? <DisWeb key={job?.kind ?? "-"} ref={web} url={mounted} mode="hidden" onReady={() => void onReady()} onPageState={onPageState} onBlocked={(scheme, to) => { waitWhy.current = `blk.${to}`.slice(0, 16); }} signOut={job?.kind === "signout"} /> : null}
    </>
  );
}
