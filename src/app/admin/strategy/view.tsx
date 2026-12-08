import Link from "next/link";
import type { CommandBoard, CommandItem, CommandRun } from "@/lib/command";
import { AdminNotice } from "@/components/admin/AdminNotice";
import { riyadhDay } from "../command/parts";

/**
 * ====== 🆕 الاستراتيجية (مهمّة ٥٩٧، التصميم «ج — تقرير الأسبوع»، اختيارُ أحمد ٢٧ نوفمبر) ======
 *
 * 🎯 **الصفحةُ تقريرٌ يدلّ على قراره**: جملةُ الحال من الاستراتيجيّ، ثمّ أولويّاتُه بنوداً `ST-nn` بحال كلٍّ منها.
 * 🆕 ٨٤٣ — **القرارُ نفسُه في «صندوق القرارات»** (أحمد ٨ ديسمبر: «ليه في أكثر من مكان اتخاذ قرار؟»): كانت الأزرارُ هنا نسخةً
 * ثانيةً ممّا في غرفة القيادة والبنود — البندُ نفسُه يُقرَّر من ثلاث صفحات. الآن سطرٌ بحاله ورابطٌ واحدٌ إلى الصندوق.
 *
 * 🔑 **«السوق» قسمٌ هنا لا تبويب**: محلّلُ السوق يكتب بندين أو ثلاثة أسبوعيّاً؛ صفحةٌ لها
 * وحدَها تبقى فارغةً ستّةَ أيّامٍ من سبعة.
 *
 * ⚖️ **والتقريرُ كاملاً يُفتح بالضغط**: الأولويّاتُ هي ما يُقرَّر، والباقي دليلٌ لمن أراده.
 */
const PRIORITY_AR: Record<CommandItem["status"], string> = {
  open: "تنتظر قرارك",
  approved: "قرّرت فيها",
  in_queue: "جاهزة للرفع",
  deferred: "أجّلتها",
};

/** جسمُ الصفحة بلا جلبٍ ولا حارس — كي يُرسم ويُفحص ببياناتٍ ثابتة */
export function StrategyView({
  board,
  strategist,
  market,
  sp,
}: {
  board: CommandBoard | null;
  strategist: CommandRun | null;
  market: CommandRun | null;
  sp: { err?: string; ok?: string };
}) {
  const items = board?.items_open ?? [];
  const priorities = items.filter((i) => i.source === "strategist").sort((a, b) => a.id.localeCompare(b.id, "en", { numeric: true }));
  const marketItems = items.filter((i) => i.source === "market_analyst");
  const waiting = priorities.filter((p) => p.status === "open").length;

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-22 font-bold">تقرير الأسبوع</h1>
        <p className="text-12 text-muted">
          {strategist ? `الاستراتيجيّ · ${riyadhDay(strategist.started_at)}` : "الاستراتيجيّ · يصدر أوّل تقريرٍ يوم الأحد ٢:١١ م"}
        </p>
      </header>

      <AdminNotice err={sp.err} ok={sp.ok} />

      {strategist ? (
        <section className="rounded-xl bg-surface p-4 space-y-2">
          <p className="text-15 font-bold leading-relaxed">{strategist.summary_ar}</p>
          {strategist.report_md && (
            <details>
              <summary className="cursor-pointer text-12 text-accent">التقرير كاملاً</summary>
              <pre className="mt-2 max-h-[28rem] overflow-auto whitespace-pre-wrap rounded-lg bg-surface-2 p-3 text-12 leading-relaxed">
                {strategist.report_md}
              </pre>
            </details>
          )}
        </section>
      ) : (
        <p className="rounded-xl bg-surface p-4 text-14 text-muted">
          لم يصدر تقريرٌ بعد. يبني الاستراتيجيّ على تقريرَي المنتج (السبت) والسوق (الأحد صباحاً)، ثمّ تظهر هنا جملةُ الحال والأولويّات.
        </p>
      )}

      {priorities.length > 0 && (
        <section className="rounded-xl bg-surface p-4 space-y-2">
          <h2 className="text-14 font-bold">أولويّات الأسبوع</h2>
          <ul className="divide-y divide-border">
            {priorities.map((p, i) => (
              <li key={p.id} className="space-y-0.5 py-2.5">
                <p className="text-14 leading-relaxed">
                  <span className="text-muted">{i + 1}. </span>
                  {p.card?.question ?? p.title}
                </p>
                <p className={`text-12 ${p.status === "open" ? "text-accent" : "text-muted"}`}>{PRIORITY_AR[p.status]}</p>
              </li>
            ))}
          </ul>
          {waiting > 0 && (
            <Link href="/admin/command" prefetch={false} className="block pt-1 text-14 text-accent">
              قرّر فيها في «صندوق القرارات» ←
            </Link>
          )}
        </section>
      )}

      <section className="rounded-xl bg-surface p-4">
        <div className="flex items-baseline justify-between">
          <h2 className="text-14 font-bold">من السوق</h2>
          <Link href="/admin/command" prefetch={false} className="text-12 text-accent">
            صندوق القرارات
          </Link>
        </div>
        {market && <p className="mt-1 text-12 text-muted">{market.summary_ar}</p>}
        {marketItems.length > 0 ? (
          <ul className="mt-2 divide-y divide-border">
            {marketItems.map((m) => (
              <li key={m.id} className="py-2.5">
                <p className="text-14 leading-relaxed">{m.card?.question ?? m.title}</p>
                <p className={`text-12 ${m.status === "open" ? "text-accent" : "text-muted"}`}>{PRIORITY_AR[m.status]}</p>
              </li>
            ))}
          </ul>
        ) : (
          !market && <p className="mt-2 text-14 text-muted">يصدر أوّل تقريرٍ يوم الأحد ٩:٤١ ص.</p>
        )}
      </section>
    </div>
  );
}
