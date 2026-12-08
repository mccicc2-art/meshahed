import Link from "next/link";
import type { CommandBoard, CommandItem, QueuedTask } from "@/lib/command";
import type { LiveInbox } from "@/lib/adminLive";
import { approveReleaseAction, raiseProblemAction, settleItemAction } from "@/lib/commandActions";
import { AdminNotice } from "@/components/admin/AdminNotice";
import { Ar } from "@/components/admin/Ar";
import { fieldClass, pillClass, type PillTone } from "@/components/admin/style";
import { buttonClass } from "@/components/ui/Button";
import { STAGE_AR, STAGE_ORDER, TONE_AR, thingsAr, trackOf, type InboxProblem, type InboxTone, type TrackStage } from "@/core/adminInbox";
import { countDecisions, peopleAsks, type AdminStatusInput, type PeopleAsk } from "@/core/adminNav";
import { DecideForm, byUrgency, riyadhTime } from "./parts";

/**
 * ====== 🆕 صندوقُ القرارات (المهمّة ٨٤٣، التصميم «أ»، اختيارُ أحمد ٨ ديسمبر) ======
 *
 * 🔴 **ما كان**: القرارُ في خمسة أماكن — «غرفة القيادة» (أهمُّ بندٍ واحد) و«البنود» (بقيّتُها) و«الاستراتيجيّة» (بنودُها بالأزرار
 * نفسِها مرّةً ثانية) والبلاغاتُ والطلباتُ في «الناس»، والأعطالُ والتوصياتُ في «المتابعة» **بلا زرٍّ أصلاً**. «ليه في أكثر من مكان
 * اتخاذ قرار؟ كيف أصلح الأخطاء وأوجّه بإصلاحها؟»
 *
 * 🎯 **قسمان يجيبان سؤالَين**: «المطلوب منك» — كلُّ ما ينتظر كلمتَه بطاقةً بأزرارها، الأعجلُ أوّلاً. و«ما وجّهت به» — أين وصل
 * كلُّ ما قاله، حتى الرفع. ولا شيءَ ثالث: الأقسامُ والنبضُ اللذان كانا هنا مكرَّران من «الوكلاء» و«المؤشّرات».
 *
 * 🔑 **كلُّ زرٍّ يسجّل ولا ينفّذ** (قرار «٢أ»)، والصفحةُ تقول ذلك مرّةً في رأسها بلا وعدٍ أكبر: المنفّذُ يبدأ في دورته، والرفعُ بكلمة «ارفع».
 * 🔑 **والعددُ في الرأس هو عددُ البطاقات تحته** وهو شارةُ التبويب وسطرُ القسم والشريطُ الأصفر — `countDecisions` الواحدة.
 */
const BACK = "/admin/command";

const TONE_PILL: Record<InboxTone, PillTone> = { urgent: "bad", important: "warn", later: "mute" };
const TONE_RANK: Record<InboxTone, number> = { urgent: 0, important: 1, later: 2 };
const SEV_TONE: Record<CommandItem["severity"], InboxTone> = { critical: "urgent", high: "urgent", medium: "important", low: "later" };

const ASK_AR: Record<PeopleAsk["key"], { one: string; many: (n: number) => string; open: string }> = {
  reports: { one: "بلاغ واحد ينتظر حكمك", many: (n) => `بلاغات تنتظر حكمك: ${n}`, open: "افتح البلاغات" },
  partners: { one: "طلب واحد من الشركاء ينتظر قرارك", many: (n) => `طلبات الشركاء والتوثيق التي تنتظر قرارك: ${n}`, open: "افتح الطلبات" },
  feedback: { one: "ملاحظة واحدة من الأعضاء لم تُغلق", many: (n) => `ملاحظات الأعضاء التي لم تُغلق: ${n}`, open: "افتح الملاحظات" },
};

/** سطرٌ بعنوانٍ خافتٍ وجوابٍ بلون النصّ — «الأثر المتوقّع: …» */
function Line({ k, v }: { k?: string; v: string }) {
  return (
    <p className="text-14 leading-relaxed">
      {k && <span className="text-muted">{k}: </span>}
      <Ar>{v}</Ar>
    </p>
  );
}

/**
 * **مشكلةٌ حيّة ببطاقتها**: ما يحدث · أثرُه المتوقَّع · حلُّه · زرُّه. والأصلُ الخام مطويّ.
 * «أغلقه» مطويٌّ بحقل سببه: الإغلاقُ يحتاج سبباً كإغلاق أيِّ بند، وحقلٌ ظاهرٌ في كلِّ بطاقةٍ يجعلها نموذجاً لا قراراً.
 */
function ProblemCard({ p, canAct }: { p: InboxProblem; canAct: boolean }) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className={pillClass(TONE_PILL[p.tone])}>{TONE_AR[p.tone]}</span>
        <p className="text-15 font-bold leading-relaxed">
          <Ar>{p.title}</Ar>
        </p>
      </div>
      <Line v={p.what} />
      <Line k="الأثر المتوقّع" v={p.effect} />
      <Line k={p.fixLabel} v={p.fix} />
      {canAct && (
        <>
          <form action={raiseProblemAction} className="flex flex-wrap gap-2 pt-1">
            <input type="hidden" name="key" value={p.key} />
            <input type="hidden" name="back" value={BACK} />
            <button name="decision" value="approve" className={buttonClass({ className: "min-h-11 flex-1" })}>
              {p.go}
            </button>
            <button name="decision" value="defer" className={buttonClass({ variant: "surface", className: "min-h-11" })}>
              أجّل
            </button>
          </form>
          <details className="text-12">
            <summary className="cursor-pointer py-1 text-muted">أغلقه دون إصلاح</summary>
            <form action={raiseProblemAction} className="flex flex-wrap gap-2 pt-1">
              <input type="hidden" name="key" value={p.key} />
              <input type="hidden" name="back" value={BACK} />
              <input type="hidden" name="decision" value="reject" />
              <input name="reason" required minLength={3} maxLength={500} placeholder="السبب — يُحفظ مع الإغلاق" className={`flex-1 ${fieldClass}`} />
              <button className={buttonClass({ variant: "surface", size: "sm" })}>أغلقه</button>
            </form>
            <p className="pt-1 text-muted">لا يُعرض عليك بعدها ثلاثين يوماً.</p>
          </details>
        </>
      )}
      <details className="text-12 text-muted">
        <summary className="cursor-pointer py-1">التفاصيل التقنيّة</summary>
        <div className="space-y-1 pt-1 leading-relaxed">
          {p.tech.map((t, i) => (
            <p key={i} dir="auto" className="break-words">
              {t}
            </p>
          ))}
        </div>
      </details>
    </div>
  );
}

function ReleaseCard({ queue, canDecide }: { queue: QueuedTask[]; canDecide: boolean }) {
  const paid = queue.some((q) => q.native_build);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className={pillClass("warn")}>{TONE_AR.important}</span>
        <p className="text-15 font-bold leading-relaxed">
          <Ar>{queue.length === 1 ? "تغيير واحد جاهز للرفع" : `تغييرات جاهزة للرفع: ${queue.length}`}</Ar>
        </p>
      </div>
      <ul className="space-y-1.5">
        {/* وصفُ المهمّة يكتبه السجلُّ بالإنجليزيّة غالباً: `dir="auto"` يرسمه باتّجاهه فلا يقفز «#841» إلى وسط الجملة */}
        {queue.map((q) => (
          <li key={q.task_id} className="space-y-0.5">
            <p dir="auto" className="text-14 leading-relaxed" title={`#${q.task_id}`}>
              {q.description}
            </p>
            {q.native_build && <span className={pillClass("warn")}>يحتاج بناءً مدفوعاً</span>}
          </li>
        ))}
      </ul>
      <Line k="الخطوة التالية" v={`موافقتك تُسجَّل هنا، ثمّ يُرفع حين تقول «ارفع» في محادثة.${paid ? " وفيه بناءٌ مدفوعٌ للتطبيق." : ""}`} />
      {canDecide && (
        <form action={approveReleaseAction} className="space-y-2">
          <input type="hidden" name="back" value={BACK} />
          <input type="hidden" name="tasks" value={queue.map((q) => q.task_id).join(",")} />
          <input name="reason" required minLength={3} maxLength={500} placeholder="السبب — يُحفظ مع الموافقة" className={`w-full ${fieldClass}`} />
          <button className={buttonClass({ full: true, className: "min-h-11" })}>وافق على الرفع</button>
        </form>
      )}
    </div>
  );
}

function AskCard({ a }: { a: PeopleAsk }) {
  const t = ASK_AR[a.key];
  return (
    <Link href={a.href} prefetch={false} className="flex min-h-11 flex-wrap items-center justify-between gap-2">
      <span className="text-15 font-bold leading-relaxed">
        <Ar>{a.n === 1 ? t.one : t.many(a.n)}</Ar>
      </span>
      <span className="text-14 text-accent">{t.open} ←</span>
    </Link>
  );
}

const STAGE_HINT: Record<TrackStage, string> = {
  ready: "بُنيت وفُحصت. تنتظر موافقتك على الرفع، ثمّ كلمة «ارفع» في محادثة.",
  shipped: "خرجت مهامّها من طابور الرفع: رُفعت أو أُلغيت. تبقى هنا حتى يغلقها المنفّذ بعد أن يتحقّق منها.",
  building: "فُتحت لها مهمّة عند المنفّذ أو في محادثة.",
  waiting: "يأخذها المنفّذ في دورته القادمة: كلّ ساعتين من 9 صباحاً إلى 11 مساءً.",
  deferred: "أجّلتها أنت. افتح أيّاً منها لتقرّر فيه.",
  recorded: "نظر فيها المنفّذ ولم يجد كوداً يبنيه: قرارات وتوثيق وتوجيهات تنفيذها بيدك أو في محادثة. أغلق ما نُفِّذ منها.",
};

function TrackRow({ i }: { i: CommandItem }) {
  const chosen = i.card?.options?.find((o) => o.key === i.chosen);
  return (
    <>
      {/* المعرّفُ في `title` لا في السطر: كان يلتفّ وحدَه إلى سطرٍ يبدأ برمز («A-104») */}
      <p className="text-14 leading-relaxed" title={i.task_id != null ? `${i.id} · #${i.task_id}` : i.id}>
        {i.card?.question ?? i.title}
      </p>
      {chosen && <p className="text-12 text-muted leading-relaxed">اخترت: {chosen.label}</p>}
    </>
  );
}

export function InboxView({
  board,
  queue,
  live,
  counts,
  canDecide,
  sp,
}: {
  board: CommandBoard | null;
  queue: QueuedTask[] | null;
  live: LiveInbox;
  counts: AdminStatusInput["counts"];
  canDecide: boolean;
  sp: { err?: string; ok?: string };
}) {
  const open = (board?.items_open ?? []).filter((i) => i.status === "open").sort(byUrgency);
  /* طابورٌ كلُّه في موافقةٍ لم تُستهلك = لا بطاقةَ ثانية؛ موافقتان على الشيء نفسِه ضجيج */
  const okd = new Set((board?.releases_pending ?? []).flatMap((r) => r.tasks));
  const releaseWaits = !!board && !!queue && queue.length > 0 && !queue.every((q) => okd.has(q.task_id));
  const approvedBy =
    board && queue && queue.length > 0 && !releaseWaits
      ? (board.releases_pending ?? [])
          .map((r) => r.by)
          .filter((v, i, a) => a.indexOf(v) === i)
          .join(" و")
      : null;
  const asks = peopleAsks(counts);
  const names = new Map((board?.agents ?? []).map((a) => [a.key, a.name]));

  /* بطاقاتُ «المطلوب منك» قائمةٌ واحدةٌ بترتيبٍ واحد: العاجلُ ثمّ المهمُّ ثمّ ما لا يستعجل — لا بترتيب من أين جاءت */
  const cards: { key: string; rank: number; node: React.ReactNode }[] = [
    ...open.map((i) => ({
      key: i.id,
      rank: TONE_RANK[SEV_TONE[i.severity]],
      node: <DecideForm item={i} back={BACK} canDecide={canDecide} agentName={names.get(i.source)} />,
    })),
    ...live.pending.map((p) => ({ key: p.key, rank: TONE_RANK[p.tone], node: <ProblemCard p={p} canAct={canDecide && live.canRaise} /> })),
    ...(releaseWaits && queue ? [{ key: "release", rank: TONE_RANK.important, node: <ReleaseCard queue={queue} canDecide={canDecide} /> }] : []),
    ...asks.map((a) => ({ key: a.key, rank: TONE_RANK.important, node: <AskCard a={a} /> })),
  ].sort((a, b) => a.rank - b.rank);
  /* العددُ من الدالّة التي تقرؤها الشارةُ والسطرُ والشريط — ويساوي عددَ البطاقات تحته (اختبارُه في `adminNav.test`) */
  const n = countDecisions(board, queue, live.canRaise ? live.pending.length : null, counts);
  /* كلُّ قراءةٍ تعذّرت سطرٌ يقولها — ولا «لا شيء ينتظرك» إلّا وكلُّها قُرئت */
  const misses = [
    !board && "بنود الوكلاء وما وجّهت به",
    !queue && "طابور الرفع",
    !counts && "البلاغات وطلبات الشركاء",
    !live.errorsRead && "الأعطال",
    !live.healthRead && "توصيات الحماية",
    !live.canRaise && "سجلّ توجيهاتك (فالمشاكل بلا أزرار)",
  ].filter(Boolean) as string[];

  const pendingIds = new Set((board?.approvals_pending ?? []).map((a) => a.item));
  const queued = queue ? new Set(queue.map((q) => q.task_id)) : null;
  const track = trackOf((board?.items_open ?? []).filter((i) => i.status !== "open"), pendingIds, queued);
  const tracked = STAGE_ORDER.reduce((sum, s) => sum + track[s].length, 0);

  return (
    <div className="space-y-6">
      <h1 className="text-22 font-bold">صندوق القرارات</h1>
      <AdminNotice err={sp.err} ok={sp.ok} />

      <section className="space-y-3" aria-labelledby="inbox-asks">
        <header className="space-y-1">
          <h2 id="inbox-asks" className="text-20 font-bold">
            المطلوب منك
            {n !== null && n > 0 && (
              <span className="text-14 font-normal text-muted">
                {" · "}
                <Ar>{thingsAr(n)}</Ar>
              </span>
            )}
          </h2>
          <p className="text-12 text-muted leading-relaxed">
            كلّ زرٍّ هنا يسجّل كلمتك. المنفّذ يبدأ خلال نحو ساعتين نهاراً، ولا يُرفع شيء قبل أن تقول «ارفع».
            {board ? ` آخر قراءة ${riyadhTime(board.generated_at)}.` : ""}
          </p>
        </header>

        {misses.length > 0 && (
          <p className="rounded-xl bg-surface p-4 text-14 leading-relaxed text-muted">
            تعذّرت قراءة: {misses.join("، ")}. ما يظهر هنا ليس كلّ شيء — أعد التحميل بعد قليل.
          </p>
        )}

        {cards.length === 0 ? (
          misses.length === 0 ? <p className="rounded-xl bg-surface p-4 text-15 text-success">لا شيء ينتظرك الآن.</p> : null
        ) : (
          <ul className="space-y-3">
            {cards.map((c) => (
              <li key={c.key} className="rounded-xl bg-surface p-4">
                {c.node}
              </li>
            ))}
          </ul>
        )}
        {approvedBy && (
          <p className="rounded-xl bg-surface p-4 text-14 leading-relaxed">
            <Ar>{`وافق ${approvedBy} على رفع ما في الطابور (${queue!.length}). ينتظر كلمة «ارفع» في محادثة.`}</Ar>
          </p>
        )}
      </section>

      {board && (
        <section className="space-y-3" aria-labelledby="inbox-track">
          <header className="space-y-1">
            <h2 id="inbox-track" className="text-20 font-bold">
              ما وجّهت به
            </h2>
            <p className="text-12 text-muted leading-relaxed">أين وصل كلّ ما قرّرته: وجّهت ← يُبنى ← جاهز للرفع ← رُفع.</p>
            {!queue && <p className="text-12 text-muted leading-relaxed">تعذّرت قراءة طابور الرفع، فلا تظهر هنا البنود التي في الطابور.</p>}
          </header>
          {tracked === 0 ? (
            <p className="rounded-xl bg-surface p-4 text-14 text-muted">لا شيء قيد المتابعة.</p>
          ) : (
            STAGE_ORDER.filter((s) => track[s].length > 0).map((s) => {
              const rows = track[s];
              const head = (
                <span className="flex items-baseline justify-between gap-2">
                  <span className="text-15 font-bold">{STAGE_AR[s]}</span>
                  <span dir="ltr" className="text-14 tabular-nums text-muted">
                    {rows.length}
                  </span>
                </span>
              );
              /* المرفوعُ والمسجَّلُ بلا بناءٍ لا ينتظران أحداً اليوم: مطويّان كي لا يدفنا ما يتحرّك */
              if (s === "recorded" || s === "shipped")
                return (
                  <details key={s} className="rounded-xl bg-surface p-4">
                    <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                      {head}
                      <span className="mt-1 block text-12 text-muted leading-relaxed">{STAGE_HINT[s]}</span>
                      <span className="mt-1 block text-12 text-accent">اعرضها</span>
                    </summary>
                    <ul className="mt-2 divide-y divide-border">
                      {rows.map((i) => (
                        <li key={i.id} className="space-y-1.5 py-3">
                          <TrackRow i={i} />
                          {s === "recorded" && canDecide && live.canRaise && (
                            <form action={settleItemAction}>
                              <input type="hidden" name="item" value={i.id} />
                              <input type="hidden" name="back" value={BACK} />
                              <button className={buttonClass({ variant: "surface", size: "sm" })}>نُفِّذ — أغلقه</button>
                            </form>
                          )}
                        </li>
                      ))}
                    </ul>
                  </details>
                );
              return (
                <div key={s} className="rounded-xl bg-surface p-4">
                  {head}
                  <p className="mt-1 text-12 text-muted leading-relaxed">
                    {s === "ready" && approvedBy ? "بُنيت وفُحصت ووافقت على رفعها. تنتظر كلمة «ارفع» في محادثة." : STAGE_HINT[s]}
                  </p>
                  <ul className="mt-2 divide-y divide-border">
                    {rows.map((i) =>
                      s === "deferred" ? (
                        <li key={i.id} className="py-3">
                          <details>
                            <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                              <TrackRow i={i} />
                              <span className="text-12 text-accent">قرّر فيه الآن</span>
                            </summary>
                            <div className="pt-3">
                              <DecideForm item={i} back={BACK} canDecide={canDecide} agentName={names.get(i.source)} />
                            </div>
                          </details>
                        </li>
                      ) : (
                        <li key={i.id} className="space-y-1 py-3">
                          <TrackRow i={i} />
                        </li>
                      ),
                    )}
                  </ul>
                </div>
              );
            })
          )}
        </section>
      )}
    </div>
  );
}
