import { notFound } from "next/navigation";
import Link from "next/link";
import { getAmAdmin } from "@/lib/data";
import { getAdminNavCounts, getAdminPulse, getLinkStats, getScreenOpens } from "@/lib/admin";
import { GROUP_AR, detailOf, membersAr, nameOf, sectionsOf } from "@/core/linkStats";
import { SCREEN_AR, totalsOf } from "@/core/screens";
import { getLiveInbox } from "@/lib/adminLive";
import { getAgentScores, getCommandBoard, getReleaseQueue, getScorecards } from "@/lib/command";
import { Icon } from "@/components/Icon";
import { Ar } from "@/components/admin/Ar";
import { buttonClass } from "@/components/ui/Button";
import { dayMonthAr } from "@/core/adminSubscribers";
import {
  buildPulseGroups,
  decisionsLine,
  judgeAgent,
  POINTS_NOISE,
  tally,
  type AgentScore,
  type PulseTile,
  type Verdict,
} from "@/core/adminPulse";
import { countDecisions } from "@/core/adminNav";

export const dynamic = "force-dynamic";

/**
 * 🆕 **الصفحةُ الأولى في الإدارة** (المهمّة ٨٢٩ · أحمد ٧ ديسمبر، بعد تسجيلٍ لتنقّله بين الصفحات: «صفحة الادمن عشوائية و صعب
 * الوصول للمعلومه و صعب اتخاذ القرار»، ثمّ اختار التصميم «ب»: «ابغا كل المؤشرات قدامي … ابغا اول صفحه كل مؤشر يعلمني
 * هل هو متحسن او ساء»، و«ابغى مؤشر اداء لكل وكيل: قرارات مطلوبه، تحسينات تمت»).
 *
 * 🔴 **ما كان**: ثماني عشرة صفحةً تحت ستّة عشر تبويباً، مرتّبةً بمن كتب المعلومة لا بما يحتاجه قارئُها. الرقمُ الواحد
 * (العودةُ في اليوم التالي) في ثلاث صفحات، ولا واحدةَ تقول أتحسّن أم ساء، والبابُ يفتح على غرفة القيادة لا على الحال.
 *
 * 🆕 **وهي الآن قسمُ «المؤشّرات» من تبويب «المتابعة»** (الطريقة ١): سطرُ القسم يحمل اسمَها فعنوانُها يُخفى عن العين، و«الأهداف»
 * دُمجت فيها («ماذا فعل القادم الجديد»)، وشبكةُ «الأقسام» في آخرها حُذفت — العناوينُ نفسُها صارت هي التنقّل.
 *
 * 🔑 **هذه صفحةُ قراءةٍ لا صفحةُ قرار**: كلُّ مربّعٍ بابٌ إلى صفحته، والقراراتُ في شريطٍ واحدٍ يفتح غرفةَ القيادة — نسخةٌ
 * ثانيةٌ من بطاقة القرار هنا هي «أماكن تقدر تتخذ قرار وأماكن لا» التي اشتكى منها. والحكمُ («تحسّن» · «ساء») في
 * `core/adminPulse` بقواعده الثلاث؛ هنا الرسمُ وحدَه.
 * 🔑 **وكلُّ قراءةٍ مستقلّة**: المقارنةُ من الإنتاج (`admin_pulse` · الهجرة ٣١٠)، وبطاقةُ المنتج وأداءُ الوكلاء والقراراتُ
 * من المعاينة. ما غاب منها يُقال باسمه — «لم تُقرأ» — ولا يُكتب صفراً يُقرأ «لا شيء» (D-063).
 */

const TONE: Record<Verdict, string> = {
  better: "text-success",
  worse: "text-error",
  flat: "text-muted",
  pending: "text-muted",
  none: "text-muted",
};

function Trend({ arrow, delta, word, base, verdict }: Pick<PulseTile, "arrow" | "delta" | "word" | "base" | "verdict">) {
  return (
    <p className="flex flex-wrap items-center gap-x-1.5 text-12 font-bold">
      <span className={`inline-flex items-center gap-1 ${TONE[verdict]}`}>
        {arrow ? <Icon name={arrow === "up" ? "chevron-up" : "chevron-down"} size={14} strokeWidth={3} /> : null}
        {delta ? <span dir="ltr">{delta}</span> : null}
        <span>{word}</span>
      </span>
      {base ? (
        <span className="font-normal text-muted">
          <Ar>{base}</Ar>
        </span>
      ) : null}
    </p>
  );
}

function Tile({ t }: { t: PulseTile }) {
  const box = "flex min-h-24 flex-col gap-1 rounded-xl bg-surface p-3";
  const body = (
    <>
      <span className="text-12 leading-snug text-foreground/85">{t.label}</span>
      <span className="flex items-baseline justify-between gap-2">
        <bdi className="text-24 font-bold leading-tight" dir="ltr">
          {t.value}
        </bdi>
        {t.goal ? (
          <span className="shrink-0 text-12 text-muted">
            <Ar>{t.goal}</Ar>
          </span>
        ) : null}
      </span>
      <Trend arrow={t.arrow} delta={t.delta} word={t.word} base={t.base} verdict={t.verdict} />
      {/* القربُ من الهدف بلونٍ محايد: الأخضرُ والأحمرُ للحكم على التغيّر وحدَه، وشريطٌ ملوَّنٌ يحكم مرّتين */}
      {t.pct !== undefined ? (
        <span className="mt-1 block h-1 overflow-hidden rounded-full bg-surface-2" aria-hidden>
          <span className="block h-full rounded-full bg-foreground/70" style={{ width: `${Math.max(2, t.pct)}%` }} />
        </span>
      ) : null}
    </>
  );
  /* مربّعٌ بلا قسمٍ يفصّله ليس رابطاً: رابطٌ إلى الصفحة نفسِها ضغطةٌ لا تفعل شيئاً */
  return t.href ? (
    <Link href={t.href} prefetch={false} className={`${box} hover:brightness-110`}>
      {body}
    </Link>
  ) : (
    <div className={box}>{body}</div>
  );
}

function AgentRow({ a }: { a: AgentScore }) {
  const j = judgeAgent(a);
  const other = Math.max(0, a.raised - a.waiting - a.approved - a.done - a.rejected);
  return (
    <Link href="/admin/agents" className="block space-y-2 rounded-xl bg-surface p-3 hover:brightness-110">
      <p className="flex items-center justify-between gap-2 text-14 font-bold">
        <span className="min-w-0 truncate">{a.name}</span>
        {a.paused ? <span className="shrink-0 text-12 font-normal text-muted">موقوف</span> : null}
      </p>
      <div className="grid grid-cols-3 gap-2">
        <div>
          <p className="text-12 text-muted">قرارات مطلوبة</p>
          <p className={`text-20 font-bold ${a.waiting > 0 ? "text-accent" : ""}`}>
            <bdi dir="ltr">{a.waiting}</bdi>
          </p>
        </div>
        <div>
          <p className="text-12 text-muted">تحسينات تمّت</p>
          <p className="text-20 font-bold">
            <bdi dir="ltr">{a.done}</bdi>
          </p>
        </div>
        <div>
          <p className="text-12 text-muted">تنتظر البناء</p>
          <p className="text-20 font-bold text-muted">
            <bdi dir="ltr">{a.approved}</bdi>
          </p>
        </div>
      </div>
      <Trend arrow={j.arrow} delta={j.delta} word={j.word} verdict={j.verdict} base={`رُفع هذا الأسبوع ${a.done_7d} · قبله ${a.done_prev_7d}`} />
      {/* ما لا تجمعه الخاناتُ الثلاث: بندٌ أُغلق بلا بناء (حُلَّ وحدَه أو أُغلق بدليل) أو رُفض — كي يُفهم لماذا رفع اثنَي عشر وتمّ صفر */}
      {other > 0 || a.rejected > 0 ? (
        <p className="text-12 text-muted">
          <Ar>{[`البنود التي رفعها: ${a.raised}`, other > 0 ? `أُغلق بلا بناء: ${other}` : "", a.rejected > 0 ? `رُفض: ${a.rejected}` : ""].filter(Boolean).join(" · ")}</Ar>
        </p>
      ) : null}
    </Link>
  );
}

const clock = (iso: string) =>
  new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { timeZone: "Asia/Riyadh", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(iso));

/* «8 ديسمبر» ليومٍ بلا ساعة (`2026-12-08`): منتصفُ نهاره بالتوقيت العالميّ كي لا يقفز يوماً في الرياض */
const dayAr = (d: string) =>
  new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { timeZone: "UTC", day: "numeric", month: "long" }).format(new Date(`${d}T12:00:00Z`));

/**
 * 🆕 **أين يدخل الأعضاء** (المهمّة ٨٥٠ — أحمد ٨ ديسمبر: «وش أكثر صفحة يدخلونها؟»). مجموعُ آخر سبعة أيّامٍ كاملة لكلِّ شاشة،
 * الأكثرُ أوّلاً، بشريطٍ نسبةً إلى أكثرها وسطرٍ يفصل الموقعَ عن التطبيق. على نهج قسم «ماذا فعل القادم الجديد» فوقه — لا عنصرَ جديد.
 * 🔑 **المعنى مكتوبٌ تحت الأرقام**: التبويباتُ الخمسة مرّةً لكلِّ جلسة وما سواها كلَّ فتحة، وحساباتُ الفريق لا تُعدّ — بلا هذا السطر
 * يُقرأ «الرئيسيّة ٤٠ وصفحة العمل ٣٠٠» تفضيلاً وهو اختلافُ عدٍّ.
 */
function ScreensBlock({ opens }: { opens: Awaited<ReturnType<typeof getScreenOpens>> }) {
  const head = (
    <div>
      <h2 className="text-14 font-bold">أين يدخل الأعضاء</h2>
      <p className="text-12 leading-relaxed text-muted">
        {opens && opens !== "missing" && opens.first
          ? `آخر سبعة أيّام كاملة${opens.first > opens.from ? `، منذ بدء العدّ في ${dayAr(opens.first)}` : ""}. حسابات الإدارة (أنت وخالد) لا تُعدّ.`
          : "عدد مرّات فتح كلّ شاشة في الموقع والتطبيق. حسابات الإدارة (أنت وخالد) لا تُعدّ."}
      </p>
    </div>
  );
  if (opens === "missing")
    return (
      <section className="space-y-2">
        {head}
        <p className="text-12 leading-relaxed text-muted">يبدأ العدّ بعد تشغيل ملفّ قاعدة البيانات الخاصّ بالعدّاد في لوحة Supabase.</p>
      </section>
    );
  if (!opens)
    return (
      <section className="space-y-2">
        {head}
        <p className="text-12 leading-relaxed text-muted">تعذّرت قراءة العدّاد الآن.</p>
      </section>
    );
  const totals = totalsOf(opens.rows);
  if (totals.length === 0)
    return (
      <section className="space-y-2">
        {head}
        <p className="text-12 leading-relaxed text-muted">
          {opens.first ? `بدأ العدّ في ${dayAr(opens.first)}. تظهر الأرقام بعد أوّل يوم كامل.` : "لم يصل أيّ عدّ بعد. إن بقي هذا السطر بعد يوم من تشغيل الملفّ فالعدّاد لا يكتب."}
        </p>
      </section>
    );
  const max = totals[0].total || 1;
  return (
    <section className="space-y-2">
      {head}
      <ul className="space-y-2.5 rounded-xl bg-surface p-3">
        {totals.map((t) => (
          <li key={t.screen}>
            <div className="flex items-center gap-2">
              <span className="w-28 shrink-0 text-14 leading-snug">{SCREEN_AR[t.screen]}</span>
              <span className="block h-1 flex-1 overflow-hidden rounded-full bg-surface-2" aria-hidden>
                <span className="block h-full rounded-full bg-foreground/70" style={{ width: `${Math.max(2, Math.round((100 * t.total) / max))}%` }} />
              </span>
              <bdi dir="ltr" className="w-12 shrink-0 text-end text-12 tabular-nums">
                {t.total.toLocaleString("en-US")}
              </bdi>
            </div>
            <p className="mt-0.5 text-12 leading-relaxed text-muted">
              <Ar>
                {t.screen === "lists" || t.screen === "trailers"
                  ? `في الموقع ${t.web.toLocaleString("en-US")} · لا يُعدّ داخل التطبيق`
                  : `في الموقع ${t.web.toLocaleString("en-US")} · في التطبيق ${t.app.toLocaleString("en-US")}`}
              </Ar>
            </p>
          </li>
        ))}
      </ul>
      <p className="text-12 leading-relaxed text-muted">
        الرئيسيّة والمكتبة واكتشف والمجتمع والبحث تُعدّ مرّة في كلّ تشغيل للتطبيق أو جلسة في الموقع، وباقي الصفحات تُعدّ كلّ فتحة.
        وتبويبات التطبيق تُعدّ في نسخته بعد التحديث القادم.
      </p>
    </section>
  );
}

/**
 * 🆕 **الربطُ والاستيراد** (المهمّة ٨٦١ — أحمد ٨ ديسمبر: «كم شخص عمل مزامنة منصّة، وكم شخص عمل استيراد، ووش المنصّات والمشغّلات
 * وجهاتُ الاستيراد؟»). ثلاثةُ أقسامٍ بنهج «أين يدخل الأعضاء» فوقه — لا عنصرَ جديد: الاسمُ والعدد، وسطرٌ خافتٌ بما وراء العدد.
 * 🔑 **القائمةُ كاملةٌ بأصفارها** (`sectionsOf`): «OSN+ — لم يربطها أحد» جوابٌ عن «وش المنصّات المستخدمة» مثلُ «نتفليكس ٤».
 * 🔑 **رأسُ كلِّ قسمٍ عددُ الأعضاء المختلفين** لا مجموعُ السطور: عضوٌ ربط نتفليكس وديزني+ واحدٌ لا اثنان.
 */
function LinksBlock({ links }: { links: Awaited<ReturnType<typeof getLinkStats>> }) {
  const head = (
    <div>
      <h2 className="text-14 font-bold">الربط والاستيراد</h2>
      <p className="text-12 leading-relaxed text-muted">
        {links && links !== "missing"
          ? `${links.any} من ${links.members} عضواً مرتبطون الآن بمنصّة أو جهاز، أو أتمّوا استيراد سجلّهم. حسابات الإدارة (أنت وخالد) لا تُعدّ.`
          : "من ربط منصّة أو جهازاً أو استورد سجلّه. حسابات الإدارة (أنت وخالد) لا تُعدّ."}
      </p>
    </div>
  );
  if (links === "missing" || !links)
    return (
      <section className="space-y-2">
        {head}
        <p className="text-12 leading-relaxed text-muted">
          {links === "missing" ? "تظهر الأرقام بعد تشغيل ملفّ قاعدة البيانات الخاصّ بها في لوحة Supabase." : "تعذّرت القراءة الآن."}
        </p>
      </section>
    );
  return (
    <section className="space-y-2">
      {head}
      {sectionsOf(links).map((s) => (
        <div key={s.group} className="space-y-2 rounded-xl bg-surface p-3">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-14 font-bold">{GROUP_AR[s.group]}</h3>
            <span className="text-12 text-muted">
              <Ar>{membersAr(s.members)}</Ar>
            </span>
          </div>
          <ul className="space-y-2">
            {s.rows.map((r) => (
              <li key={r.key}>
                <div className="flex items-baseline justify-between gap-2">
                  {/* `bdi`: «OSN+» اسمٌ لاتينيٌّ يُقلب في سطرٍ عربيّ («+OSN») بلا عزل */}
                  <bdi className={`text-14 ${r.members === 0 ? "text-muted" : ""}`}>{nameOf(r.key)}</bdi>
                  <bdi dir="ltr" className={`text-14 tabular-nums ${r.members === 0 ? "text-muted" : "font-bold"}`}>
                    {r.members}
                  </bdi>
                </div>
                {r.members > 0 && (
                  <p className="text-12 leading-relaxed text-muted">
                    <Ar>{detailOf(r)}</Ar>
                  </p>
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

export default async function AdminHomePage() {
  const admin = await getAmAdmin();
  if (!admin) notFound();

  const [pulse, cards, scores, board, queue, live, counts, opens, links] = await Promise.all([
    getAdminPulse(),
    getScorecards(),
    getAgentScores(),
    getCommandBoard(),
    getReleaseQueue(),
    /* ٨٤٣ — الشريطُ الأصفر يعدّ بطاقاتِ الصندوق كلَّها، والقراءتان يشاركهما الغلافُ الطلبَ نفسَه (`cache()`) */
    getLiveInbox(),
    getAdminNavCounts(),
    /* ٨٥٠ — أين يدخل الأعضاء */
    getScreenOpens(7),
    /* ٨٦١ — الربطُ والاستيراد */
    getLinkStats(),
  ]);

  const groups = buildPulseGroups(pulse, cards.now, cards.prev);
  const funnel = cards.funnel?.data ?? null;
  const sum = tally(groups);
  /* ساعةُ القراءة من القاعدة لا من الخادم — وبها تُكتب التواريخ */
  const at = pulse?.at ?? scores?.at ?? board?.generated_at ?? null;
  const nowMs = at ? Date.parse(at) : 0;

  /* العددُ هو ما يعرضه صندوقُ القرارات حين يفتحه الشريط، وهو ما يكتبه سطرُ قسمها وشارةُ تبويبها — من `countDecisions` الواحدة */
  const okBoard = board && Array.isArray(board.items_open) && Array.isArray(board.agents) ? board : null;
  const decisions = countDecisions(okBoard, queue, live.canRaise ? live.pending.length : null, counts);
  /* «11:10 م» داخل سطرٍ عربيّ: الساعةُ وحدَها تُعزل، واللاحقةُ تتبعها — عزلُ الجملة كلِّها يقلبها «م 11:10» */
  const [, hm, ampm] = (at ? /^(\d{1,2}:\d{2})\s*(.*)$/.exec(clock(at)) : null) ?? [null, at ? clock(at) : "", ""];

  const productNote =
    cards.now && nowMs
      ? `قيس في ${dayMonthAr(cards.now.at, nowMs)}${cards.prev ? `، مقارنةً بقياس ${dayMonthAr(cards.prev.at, nowMs)}` : ""}. الفرق في النِّسب بالنقاط، ودون ${POINTS_NOISE} نقاط يُكتب «شبه ثابت».`
      : "";

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-2">
        <h1 className="text-22 font-bold">مؤشّرات لوبز</h1>
        {at && nowMs ? (
          <p className="text-12 text-muted">
            {dayMonthAr(at, nowMs)} · <bdi dir="ltr">{hm}</bdi> {ampm}
          </p>
        ) : null}
      </header>

      <Link
        href="/admin/command"
        className={`${buttonClass({ variant: decisions && decisions > 0 ? "primary" : "surface", full: true })} min-h-12 gap-2`}
      >
        <span>
          <Ar>{decisions === null ? "تعذّرت قراءة القرارات — افتح صندوق القرارات" : decisionsLine(decisions)}</Ar>
        </span>
        <Icon name="chevron-down" size={16} className="-rotate-90 rtl:rotate-90" />
      </Link>

      {groups.length > 0 ? (
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-12 font-bold">
          <span className="text-success">
            تحسّن <span dir="ltr">{sum.better}</span>
          </span>
          <span className="text-error">
            ساء <span dir="ltr">{sum.worse}</span>
          </span>
          <span className="text-muted">
            بلا حكم <span dir="ltr">{sum.rest}</span>
          </span>
          <span className="font-normal text-muted">السهم اتّجاه التغيّر، واللون حكمه.</span>
        </p>
      ) : null}

      {!pulse ? (
        <p className="text-12 leading-relaxed text-muted">
          لم تُقرأ مقارنةُ اليوم والأسبوع — تظهر مربّعاتُها هنا بعد تشغيل الهجرة ٣١٠.
        </p>
      ) : null}

      {groups.map((g) => (
        <section key={g.key} className="space-y-2">
          <div>
            <h2 className="text-14 font-bold">{g.title}</h2>
            <p className="text-12 leading-relaxed text-muted">
              <Ar>{g.key === "product" ? productNote : g.note}</Ar>
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2 [&>*:last-child:nth-child(odd)]:col-span-2">
            {g.tiles.map((t) => (
              <Tile key={t.key} t={t} />
            ))}
          </div>
        </section>
      ))}

      {!cards.now ? <p className="text-12 leading-relaxed text-muted">لم تُقرأ بطاقةُ محلّل المنتج الأسبوعيّة.</p> : null}

      {/* 🆕 من صفحة «الأهداف» التي دُمجت هنا: بطاقتُها هي مربّعاتُ المنتج أعلاه، وهذا ما انفردت به */}
      {funnel ? (
        <section className="space-y-2">
          <div>
            <h2 className="text-14 font-bold">ماذا فعل القادم الجديد</h2>
            <p className="text-12 leading-relaxed text-muted">
              <Ar>{`الأعضاء الذين سجّلوا قبل ${funnel.from_days} إلى ${funnel.to_days} يوماً، وعددهم ${funnel.cohort_n}.${cards.funnel && nowMs ? ` قيس في ${dayMonthAr(cards.funnel.at, nowMs)}.` : ""}`}</Ar>
            </p>
          </div>
          <ul className="space-y-2.5 rounded-xl bg-surface p-3">
            {funnel.steps.map((st) => {
              const pct = funnel.cohort_n ? Math.round((100 * st.n) / funnel.cohort_n) : 0;
              return (
                <li key={st.label}>
                  <div className="flex items-center gap-2">
                    <span className="w-36 shrink-0 text-14 leading-snug">{st.label}</span>
                    <span className="block h-1 flex-1 overflow-hidden rounded-full bg-surface-2" aria-hidden>
                      <span className="block h-full rounded-full bg-foreground/70" style={{ width: `${Math.max(2, pct)}%` }} />
                    </span>
                    <bdi dir="ltr" className="w-16 shrink-0 text-end text-12 tabular-nums">
                      {st.n} · {pct}%
                    </bdi>
                  </div>
                  {st.split ? (
                    <p className="mt-0.5 text-12 leading-relaxed text-muted">
                      <Ar>{`عاد منهم في الأسبوع الثاني ${st.split.returned_pct}% (${st.split.returned_n} من ${st.split.n}) مقابل ${st.split.others_pct}% لغيرهم${st.split.n < 30 ? " — عيّنة صغيرة" : ""}`}</Ar>
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      ) : cards.now ? (
        /* تقريرٌ بلا قمع (أقدمُ من القمع أو ناقص) يُقال، لا يُسكت عنه: القسمُ كان صفحةً تقول «يُملأ من أوّل تقرير» */
        <p className="text-12 leading-relaxed text-muted">لم يكتب محلّلُ المنتج «ماذا فعل القادم الجديد» في تقاريره الأخيرة.</p>
      ) : null}

      <ScreensBlock opens={opens} />

      <LinksBlock links={links} />

      <section className="space-y-2">
        <div>
          <h2 className="text-14 font-bold">أداء الوكلاء</h2>
          <p className="text-12 leading-relaxed text-muted">ما يطلبه كلُّ وكيلٍ من قرارك الآن، وما رُفع من تحسيناته، مقارنةً بالأسبوع الذي قبله.</p>
        </div>
        {!scores ? (
          <p className="text-12 leading-relaxed text-muted">تعذّرت قراءة أداء الوكلاء الآن.</p>
        ) : scores.agents.length === 0 ? (
          <p className="text-12 leading-relaxed text-muted">لم يرفع أيُّ وكيلٍ بنداً بعد.</p>
        ) : (
          <div className="space-y-2">
            {scores.agents.map((a) => (
              <AgentRow key={a.key} a={a} />
            ))}
            <p className="text-12 leading-relaxed text-muted">الوكلاءُ الذين لا يرفعون بنوداً (كتّابُ المحتوى والمنفّذ والمجلس) في قسم «الوكلاء» من تبويب «القرارات».</p>
          </div>
        )}
      </section>
    </div>
  );
}
