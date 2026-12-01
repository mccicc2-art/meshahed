"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { tap } from "@/lib/haptics";
import { Icon } from "./Icon";

/**
 * ====== 🆕 T648 — رسمُ التقييمات في الملفّ يتفاعل مع الإصبع والفأرة (أحمد ٢٩ نوفمبر «١أ ٢أ نفذ») ======
 *
 * توأمُ `GradesChart` في التطبيق: **مرورُ الفأرة** على الأعمدة يضيء العمودَ تحتها ويقول الرأسُ عددَه ورقمُه تحته، **وسحبُ الإصبع**
 * على الجوّال يفعل الشيءَ نفسَه — ورفعُه يختار العمودَ الذي وقف عليه («١أ»: اختيارٌ لا تبديل). والنقرةُ كما كانت: رابطٌ يبدّل الدرجة
 * (ونفسُها ثانيةً تُلغيها). السحبةُ العموديّةُ تبقى للصفحة (`touch-action: pan-y`)، والسحبُ لا يُحسب قبل ٨ نقاط أفقاً فلمسةٌ ثابتةٌ
 * نقرةٌ عاديّة.
 *
 * ⚖️ **النصوصُ تأتي من الخادم جاهزة** (الصفحةُ تملك القاموس): هنا الحالةُ وحدَها — أيُّ عمودٍ تحت المؤشّر — فلا قاموسَ يُرسل إلى المتصفّح.
 */
export function GradesBars({
  bins,
  max,
  picked,
  toggleHrefs,
  pickHrefs,
  counts,
  barLabels,
  works,
  avg,
  title,
  hint,
  latest,
  axis,
  bare = false,
}: {
  bins: number[];
  max: number;
  picked: number | null;
  /** النقرةُ: رابطُ تبديل كلِّ درجة (`toggleGrade`) */
  toggleHrefs: string[];
  /** رفعُ الإصبع بعد السحب: رابطُ اختيار كلِّ درجة */
  pickHrefs: string[];
  /** العددُ فوق كلِّ عمودٍ مكتوباً بأرقام اللغة */
  counts: string[];
  barLabels: string[];
  /** «١٦ عمل» لكلِّ عمود — ما يقوله الرأسُ حين يُختار أو يمرّ عليه المؤشّر */
  works: string[];
  avg: string;
  title: string;
  hint: string;
  /** «يُعرض أحدث ٢٠٠» للدرجة المختارة إن كان خلفها أكثر */
  latest: string | null;
  /** أرقامُ المحور (١…١٠) بأرقام اللغة */
  axis: string[];
  /** 🆕 T688 — توأمُ `bare starAxis` في التطبيق (تبويبُ مراجعات الملفّ كصفحة العمل): بلا رأسٍ ولا سطرِ إرشاد، ونجمةٌ بجانب
   *  أرقام المحور. العددُ تحت الإصبع يقوله المحورُ نفسُه (رقمُ العمود) وعددُه فوقه */
  bare?: boolean;
}) {
  const router = useRouter();
  const [hover, setHover] = useState<number | null>(null);
  /* `hover` في مرجعٍ أيضاً: رفعُ الإصبع قد يصل قبل أن يُرسم آخرُ تحريك — فيقرأ العمودَ الحقيقيَّ لا السابق (مراجعةُ الوكيل ٤) */
  const hoverRef = useRef<number | null>(null);
  /* الإصبعُ يضيء العمودَ كاملاً كما في التطبيق؛ والفأرةُ تُبقي ألوانَ المختار وتغيّر الرأسَ والمحورَ مع رفعةٍ خفيفةٍ للعمود تحتها —
     فلا يختفي ما اخترتَه وأنت تمرّ (مراجعةُ الوكيل ٣) */
  const [touching, setTouching] = useState(false);
  const drag = useRef<{ x: number; moved: boolean; id: number } | null>(null);
  const swallowClick = useRef(false);
  const shown = hover ?? picked;
  const lit = touching ? shown : picked;

  const gradeAt = (x: number, y: number): number | null => {
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-grade]");
    const g = Number(el?.dataset.grade);
    return Number.isInteger(g) && g >= 1 && g <= 10 ? g : null;
  };
  const show = (g: number | null) => {
    if (g === hoverRef.current) return;
    hoverRef.current = g;
    setHover(g);
    if (g != null && drag.current?.moved) tap(4);
  };
  const clear = () => {
    hoverRef.current = null;
    setHover(null);
    setTouching(false);
  };

  return (
    <section className="mb-5" aria-label={title}>
      {bare ? null : (
        <div className="mb-2 flex h-6 items-center justify-between">
          <h3 className="text-15 font-bold">{title}</h3>
          <span className="text-14 text-muted tabular-nums">{shown ? works[shown - 1] : avg}</span>
        </div>
      )}
      <div
        className="flex h-28 items-end gap-1.5 select-none"
        style={{ touchAction: "pan-y pinch-zoom" }}
        onPointerMove={(e) => {
          /* الفراغُ بين عمودين لا يُرجع الرأسَ إلى المتوسّط ثمّ يعيده (وميضٌ في كلِّ فراغ) — يبقى آخرُ عمود حتى يخرج المؤشّر */
          if (e.pointerType === "mouse") return show(gradeAt(e.clientX, e.clientY) ?? hoverRef.current);
          const d = drag.current;
          if (!d || d.id !== e.pointerId) return;
          if (!d.moved && Math.abs(e.clientX - d.x) < 8) return;
          if (!d.moved) {
            d.moved = true;
            setTouching(true);
            /* بعد أن صار سحباً: الأعمدةُ تتبع الإصبعَ ولو خرج عن عموده الأوّل */
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              /* مؤشّرٌ انتهى قبل الالتقاط — يُكمل بلا التقاط */
            }
          }
          show(gradeAt(e.clientX, e.clientY) ?? hoverRef.current);
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === "mouse") clear();
        }}
        onPointerDown={(e) => {
          if (e.pointerType === "mouse" || !e.isPrimary) return;
          drag.current = { x: e.clientX, moved: false, id: e.pointerId };
        }}
        onPointerUp={(e) => {
          const d = drag.current;
          drag.current = null;
          if (!d || d.id !== e.pointerId || !d.moved) return;
          const g = gradeAt(e.clientX, e.clientY) ?? hoverRef.current;
          clear();
          /* سحبٌ انتهى ⇒ يختار عمودَه («١أ»)، والنقرةُ التي يطلقها المتصفّحُ بعده لا تُبدّله ثانيةً */
          swallowClick.current = true;
          window.setTimeout(() => (swallowClick.current = false), 400);
          if (g != null && bins[g - 1] > 0) router.replace(pickHrefs[g - 1], { scroll: false });
        }}
        onPointerCancel={() => {
          drag.current = null;
          clear();
        }}
        onClickCapture={(e) => {
          if (swallowClick.current) {
            e.preventDefault();
            e.stopPropagation();
          }
        }}
      >
        {bins.map((n, i) => {
          const g = i + 1;
          const on = lit === g;
          const dim = lit != null && !on;
          /* الفأرةُ فوق عمودٍ خافت: رفعةٌ خفيفةٌ تقول «هذا» دون أن تسرق لونَ المختار */
          const lift = !touching && hover === g && dim;
          const tall = n > 0 ? Math.max(4, Math.round((n / Math.max(1, max)) * 92)) : 2;
          /* درجةٌ بلا أعمالٍ لا تُختار — ضغطتُها كانت تفتح «لا مراجعات»؛ والمؤشّرُ يمرّ عليها فيقول «٠» */
          if (n === 0)
            return (
              <span key={g} data-grade={g} aria-label={barLabels[i]} className="flex h-full flex-1 flex-col items-center justify-end">
                <span className="block h-[2px] w-full rounded-t-[4px] bg-surface-2" />
              </span>
            );
          return (
            <Link
              key={g}
              data-grade={g}
              href={toggleHrefs[i]}
              replace
              scroll={false}
              prefetch={false}
              draggable={false}
              aria-current={picked === g ? "true" : undefined}
              aria-label={barLabels[i]}
              className="flex h-full flex-1 flex-col items-center justify-end"
            >
              <span className={`mb-1 text-12 tabular-nums ${on || hover === g ? "font-bold text-foreground" : "text-muted"} ${dim && !lift ? "opacity-60" : ""}`}>{counts[i]}</span>
              <span className={`block w-full rounded-t-[4px] transition ${dim ? `bg-muted ${lift ? "opacity-70" : "opacity-45"}` : "bg-accent"}`} style={{ height: tall }} />
            </Link>
          );
        })}
      </div>
      <div className="mt-1.5 flex gap-1.5 border-t border-border/60 pt-1">
        {bins.map((_, i) => {
          const g = i + 1;
          /* 🆕 T688 — و٥ في المنتصف كالتطبيق (أحمد ١ ديسمبر: «ضيف كذلك رقم ٥»): بين طرفين فقط كانت العينُ تعدّ الأعمدة */
          const showNum = g === 1 || g === 5 || g === 10 || g === shown;
          return (
            <span key={g} className={`flex min-w-0 flex-1 items-center justify-center gap-0.5 text-12 tabular-nums ${g === shown ? "font-bold text-foreground" : "text-muted"}`}>
              {/* النجمةُ أوّلَ الخانة فتقع يمينَ الرقم بالعربيّة — `starAxis` في التطبيق؛ صفراءُ للمختار */}
              {showNum && bare ? <Icon name="star" size={10} className={g === shown ? "text-accent" : ""} /> : null}
              {showNum ? axis[i] : ""}
            </span>
          );
        })}
      </div>
      {/* السطران يتبعان الاختيارَ الحقيقيّ، ومكانُهما يبقى أثناء المرور (مخفيّان لا محذوفان) فلا تقفز الصفحةُ تحتهما (مراجعةُ الوكيل ١) */}
      {picked == null && !bare && <p className={`mt-2 text-center text-12 text-muted ${hover != null ? "invisible" : ""}`}>{hint}</p>}
      {latest && <p className={`mt-2 text-center text-12 text-muted ${hover != null ? "invisible" : ""}`}>{latest}</p>}
    </section>
  );
}
