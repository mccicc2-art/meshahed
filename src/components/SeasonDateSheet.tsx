"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Sheet,
  SheetGrabHandle,
  SheetHeader,
  useSheetDragToDismiss,
} from "./ui/Sheet";
import { Icon } from "./Icon";
import { Button } from "./ui/Button";
import { chipClass, segmentedItem, segmentedTrackFull } from "./ui/controls";
import { getDict, type Locale } from "@/core/i18n";
import { backdateSeasonWatches } from "@/lib/actions";
import { coalescedRefresh } from "@/core/refresh";
import { toast, flashError } from "@/lib/toast";
import { tap } from "@/lib/haptics";

/**
 * ============ متى شاهدتَ هذا الموسم؟ (D-798 → 🆕 D-802) ============
 *
 * **حكمُ أحمد الأوّل** (D-798): «أيّ شخص يؤشّر على موسم كامل يجيه سؤال
 * بسيط بخيارات… **المهم ما يطلع إلّا للي يحدّد موسماً كاملاً**».
 * **وحكمُه الثاني** (D-802، بلقطتين): «**هذي غيّرها إلى كذا تصميم
 * ومحتوى وموقع**».
 *
 * 🔑 **والشرطُ في الباب لا في الورقة**: تُستدعى من مسار «الموسم كامل»
 * وحدَه — **وحلقةٌ واحدةٌ لا تفتحها أبداً.** **وسؤالٌ يظهر مع كلِّ ضغطة
 * تأشيرٍ يصير ضجيجاً يُغلق بلا قراءة**، وهو ما يقتل الميزةَ لا يبنيها.
 *
 * ⚖️ **والسؤالُ بعد الفعل لا قبله**: التأشيرُ وقع فوراً — **والورقةُ
 * تصحّح التاريخَ ولا تحجز الإصبع** (D-217). **ومن أغلقها بلا اختيارٍ
 * بقي على تاريخ اليوم.**
 *
 * ================= 🆕 والموضعُ والشكلُ بتصميمه (D-802) =================
 *
 * **١) ترتفع من القاع بمقبض.** ⚖️ **وهذا توسيعٌ لحدِّ D-558 لا نقضٌ
 * له**: ذلك الحدُّ لم يكن «صفحاتُ الإعدادات» بل **صنفُ الورقة** —
 * «**حوارُ التزامٍ لا لوحةُ تصفّح**» بنصّه — **وهذه حوارُ التزامٍ
 * بعينه**: سؤالٌ له جوابان يُثبِّت أحدُهما أو يُترك. **فالعضويّةُ في
 * الصنف نمت، والحدُّ نفسُه لم يتحرّك** — **والمرساةُ تبقى خاصّيّةً في
 * `Sheet` لا صنفاً يُكتب عند المستدعي.**
 *
 * **٢) والعنوانُ يلتفّ ولا يُبتر**: لقطتُه أظهرت «When did you watch
 * these sea…» — **وسؤالٌ يُقطع في منتصفه لا يُجاب.**
 *
 * **٣) وعلامةُ الصحّ تقول أين أنت الآن لا أين يُنصح بك.**
 * 🔴 **وهذا موضعُ خلافي الوحيد مع الصورة، وأقوله**: الصورةُ تضع الصحَّ
 * على «وقت عرضها» **قبل أن يُضغط شيء** — **والحلقاتُ في تلك اللحظة
 * مؤرَّخةٌ بتاريخ اليوم فعلاً.** **وصحٌّ على خيارٍ لم يُطبَّق يَعِد بما
 * لم يقع** (D-217): **من أغلق الورقةَ بالحجاب خرج وقد رأى صحّاً على
 * حالةٍ ليست حالته.** **فالصحُّ يفتح على «الآن» — وهو الصادق — وينتقل
 * في اللحظة التي يقع فيها الفعل.** **وإن أردتَها توصيةً فالتوصيةُ
 * كلمةٌ تحت الخيار لا صحٌّ في طرفه** (عرفُ D-557 في هذا التطبيق).
 *
 * ⚖️ **وبطاقتان لا صفّا راديو**: صفُّ الراديو العاري لغةُ صفحات
 * الإعدادات (D-557)، **وهذان خياران بأيقونةٍ وشرحٍ داخل بطاقةٍ محدودة**
 * — **وهو شكلُ بلاطة `SettingsPickerSheet` نفسُه** (بطاقةٌ + قرصُ صحٍّ
 * ممتلئ)، **لا عائلةٌ ثالثة.**
  *
 * ================= 🆕 T925 — تاريخٌ لكلّ موسم (أحمد ١١ ديسمبر «س٥١ د» · «س٥٢ أ») =================
 *
 * «فيه خيار تحديد تاريخ لكل موسم» — والموقعُ كالتطبيق («س٥٢ أ»). البطاقتان صارتا خانةً واحدة للكلّ: **اليوم · وقت عرضه · تاريخ آخر**،
 * وسطرٌ لكلّ موسم برقاقةٍ تفتح الخانةَ نفسَها له وحدَه، و«احفظ» يرسل ما اختير بطلبٍ واحد. ⚖️ قاعدةُ الصحّ الصادق باقية: **اليومُ مختارٌ عند
 * الفتح** لأنّه الحالُ الحقيقيّة، ولا يُرسل شيئاً — ومن أغلق بلا حفظٍ بقي على تاريخ اليوم. والتقويمُ حقلُ تاريخ المتصفّح (لا مستقبل).
 * عائلتا التحكّم وحدهما (`segmentedItem` و`chipClass`) — فسقطت بطاقةُ الخيار (`ChoiceCard`) معها.
 */
type Choice = { kind: "now" } | { kind: "aired" } | { kind: "at"; day: string };
type Kind = "now" | "aired" | "other";
const kindOf = (c: Choice): Kind => (c.kind === "at" ? "other" : c.kind);

/** يومُ الجهاز (YYYY-MM-DD) — حدُّ حقل التاريخ: لا مستقبل */
function todayLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function SeasonDateSheet({
  showTmdbId,
  seasons,
  episodes,
  locale,
  onClose,
}: {
  showTmdbId: number;
  /** أرقامُ المواسم التي عُلّمت للتوّ — والعددُ يقرّر صيغةَ السؤال */
  seasons: number[];
  /** 🆕 T925 — الحلقاتُ التي عُلّمت للتوّ: التاريخُ لها وحدَها */
  episodes?: { s: number; e: number }[];
  locale: Locale;
  onClose: () => void;
}) {
  const t = getDict(locale);
  const router = useRouter();
  const [pending, start] = useTransition();
  const list = useMemo(() => [...new Set(seasons)].sort((a, b) => a - b), [seasons]);
  /** **الحالةُ الحقيقيّةُ عند الفتح**: الصفوفُ بتاريخ اليوم */
  const [choices, setChoices] = useState<Record<number, Choice>>({});
  const [open, setOpen] = useState<number | null>(null);
  const [otherFor, setOtherFor] = useState<number | "all" | null>(null);
  const { handleProps, panelProps } = useSheetDragToDismiss(onClose);
  const of = (s: number): Choice => choices[s] ?? { kind: "now" };
  const many = list.length > 1;
  const common = list.every((s) => kindOf(of(s)) === kindOf(of(list[0]!))) ? of(list[0]!) : null;
  const dirty = list.some((s) => of(s).kind !== "now");
  const max = todayLocal();
  const dayLabel = (day: string) =>
    new Date(`${day}T12:00:00`).toLocaleDateString(locale === "ar" ? "ar-SA-u-ca-gregory-nu-latn" : "en-GB", { day: "numeric", month: "short", year: day.slice(0, 4) === max.slice(0, 4) ? undefined : "numeric" });
  const label = (c: Choice) => (c.kind === "now" ? t.seasonWhenToday : c.kind === "aired" ? t.seasonWhenAiredShort : dayLabel(c.day));

  function apply(who: number | "all", c: Choice) {
    setChoices((m) => (who === "all" ? Object.fromEntries(list.map((s) => [s, c])) : { ...m, [who]: c }));
  }

  function save() {
    if (pending) return;
    if (!dirty) return onClose();
    tap(8);
    start(async () => {
      try {
        const { updated } = await backdateSeasonWatches({
          showTmdbId,
          seasons: list.filter((s) => of(s).kind === "aired"),
          episodes: episodes?.length ? episodes : undefined,
          /* اليومُ المختارُ مساءً بتوقيت الجهاز (عرفُ لوحة التطبيق) — والخادمُ يقصّ المستقبل */
          at: list.flatMap((s) => {
            const c = of(s);
            return c.kind === "at" ? [{ s, at: new Date(`${c.day}T20:00:30`).toISOString() }] : [];
          }),
        });
        /* **والحصيلةُ تُقال بالعدد** — **«تمّ» بلا رقمٍ لا يُطمئن من علّم مئتَي حلقة**، ومن لم يتغيّر عنده شيءٌ يستحقّ أن يعرف. */
        toast(updated > 0 ? t.seasonWhenDone : t.impossibleStuck, { tone: updated > 0 ? "success" : "info" });
        coalescedRefresh(router);
      } catch (e) {
        flashError((e as Error).message);
      } finally {
        onClose();
      }
    });
  }

  /** خانةُ الاختيار وحقلُ يومها — للكلّ ولكلّ موسم */
  function picker(who: number | "all") {
    const cur = who === "all" ? common : of(who);
    const k: Kind | "" = otherFor === who ? "other" : cur ? kindOf(cur) : "";
    const items: { id: Kind; label: string }[] = [
      { id: "now", label: t.seasonWhenToday },
      { id: "aired", label: t.seasonWhenAiredShort },
      { id: "other", label: t.seasonWhenOther },
    ];
    return (
      <div className="flex flex-col gap-3">
        <div className={segmentedTrackFull}>
          {items.map((it) => (
            <button
              key={it.id}
              type="button"
              aria-pressed={k === it.id}
              disabled={pending}
              onClick={() => {
                tap(6);
                if (it.id === "other") return setOtherFor(who);
                setOtherFor(null);
                apply(who, { kind: it.id });
              }}
              className={segmentedItem(k === it.id, "flex-1 basis-0 min-w-0 truncate !px-2")}
            >
              {it.label}
            </button>
          ))}
        </div>
        {k === "other" ? (
          <input
            type="date"
            max={max}
            min="1900-01-01"
            disabled={pending}
            aria-label={t.seasonWhenOther}
            defaultValue={cur?.kind === "at" ? cur.day : ""}
            onChange={(e) => {
              const day = e.currentTarget.value;
              /* سنةٌ تُكتب رقماً رقماً («0002-…») ليست تاريخاً بعد */
              if (!day || day > max || day < "1900-01-01") return;
              setOtherFor(null);
              apply(who, { kind: "at", day });
            }}
            className="h-11 w-full rounded-control border border-border bg-surface px-3 text-15 text-foreground"
          />
        ) : null}
      </div>
    );
  }

  return (
    <Sheet
      open
      onClose={onClose}
      closeLabel={t.closeLabel}
      anchor="bottom"
      labelledBy="season-when-title"
      className={panelProps.className}
      panelStyle={panelProps.panelStyle}
    >
      <SheetGrabHandle {...handleProps} />

      <SheetHeader
        id="season-when-title"
        title={many ? t.seasonWhenTitleMany : t.seasonWhenTitle}
        closeLabel={t.closeLabel}
        onClose={onClose}
        divider={false}
      >
        <p className="text-12 text-muted leading-relaxed mt-1">{t.seasonWhenHint}</p>
      </SheetHeader>

      <div className="px-4 pt-1 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] flex flex-col gap-4 overflow-y-auto">
        {picker("all")}
        {many ? (
          <div className="flex flex-col">
            {list.map((s, i) => {
              const c = of(s);
              const on = open === s;
              return (
                <div key={s} className={`flex flex-col gap-3 py-2.5 ${i ? "border-t border-border" : ""}`}>
                  <div className="flex items-center gap-3 min-h-10">
                    <span className="flex-1 min-w-0 text-14 font-bold truncate">{t.seasonLabel(s)}</span>
                    <button
                      type="button"
                      aria-expanded={on}
                      disabled={pending}
                      onClick={() => {
                        tap(6);
                        setOtherFor(null);
                        setOpen(on ? null : s);
                      }}
                      className={chipClass(on || c.kind !== "now", "sm", "inline-flex items-center gap-1")}
                    >
                      {label(c)}
                      <Icon name="chevron-down" size={12} />
                    </button>
                  </div>
                  {on ? picker(s) : null}
                </div>
              );
            })}
            <p className="text-12 text-muted mt-1">{t.seasonWhenRowsHint}</p>
          </div>
        ) : null}
        <Button full disabled={pending} onClick={save}>
          {pending ? (
            <span className="w-4 h-4 rounded-full border-2 border-[color:var(--on-accent)] border-t-transparent animate-spin" />
          ) : (
            t.seasonWhenSave
          )}
        </Button>
      </div>
    </Sheet>
  );
}
