import { buttonClass } from "@/components/ui/Button";
import {
  COMMAND_APPROVERS,
  type CommandAgent,
  type CommandItem,
  type DecisionOption,
  type RunStatus,
} from "@/lib/command";
import { getUser } from "@/lib/data";
import { decideItemAction } from "@/lib/commandActions";
import { fieldClass, pillClass } from "@/components/admin/style";
import { TONE_AR, type InboxTone } from "@/core/adminInbox";

/**
 * ====== أجزاءُ غرفة القيادة المشتركة (التصميم «ب — خريطة الأقسام»، اختيارُ أحمد ٢٧ نوفمبر) ======
 * تُستعمل في «غرفة القيادة» و«البنود» و«الوكلاء» — نسخةٌ واحدةٌ لكلّ شيء.
 */

export const DEPT_AR: Record<CommandAgent["department"], string> = {
  ops: "التشغيل",
  security: "الأمان والكود",
  execution: "التنفيذ",
  review: "المراجعة",
  content: "المحتوى",
  product: "المنتج والنمو",
  market: "السوق",
  strategy: "الاستراتيجية",
};

export const DEPT_ORDER: CommandAgent["department"][] = [
  "ops",
  "security",
  "execution",
  "review",
  "content",
  "market",
  "product",
  "strategy",
];

export const SEV_AR: Record<CommandItem["severity"], string> = {
  critical: "حرج",
  high: "عالٍ",
  medium: "متوسّط",
  low: "منخفض",
};

export const STATUS_AR: Record<RunStatus, string> = {
  ok: "سليم",
  warn: "يحتاج نظرة",
  critical: "حرج",
  failed: "فشل التشغيل",
  skipped: "تخطّى",
};

/** لونُ النقطة: الأخضرُ والأحمرُ ثابتان، والأصفرُ هو `accent` فيتبع الثيم (daylight يغمّقه) */
export function dotColor(s: RunStatus | null): string {
  if (s === "ok" || s === "skipped") return "var(--success)";
  if (s === "warn") return "var(--accent)";
  if (s === "critical" || s === "failed") return "var(--error)";
  return "var(--divider)";
}

/** وقتُ الرياض بـ«ص/م» دائماً — مراجعةُ ٢٧ نوفمبر: وقتٌ بلا «ص» يُقرأ ملتبساً */
export function riyadhTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString("ar-SA-u-nu-latn", {
    timeZone: "Asia/Riyadh",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function riyadhDay(iso: string): string {
  return new Date(iso).toLocaleDateString("ar-SA-u-nu-latn", {
    timeZone: "Asia/Riyadh",
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

/** عمرُ البند بعربيّةٍ تُقرأ: «منذ يومين» لا «منذ 2 يوم» */
export function ageAr(d: number): string {
  if (d <= 0) return "اليوم";
  if (d === 1) return "منذ أمس";
  if (d === 2) return "منذ يومين";
  if (d <= 10) return `منذ ${d} أيام`;
  return `منذ ${d} يوماً`;
}

/**
 * 🆕 ٨٤٣ — **شارةُ البند بمفردات الصندوق نفسِها** («عاجل» · «مهمّ» · «غير مستعجل»): بندُ الوكيل والمشكلةُ الحيّة بطاقتان متجاورتان
 * في «المطلوب منك»، وكانت الأولى تقول «عالٍ» والثانيةُ «عاجل» — مقياسان لشيءٍ واحد. «حرج» و«عالٍ» كلاهما «عاجل» للمالك.
 */
const SEV_TONE_AR: Record<CommandItem["severity"], InboxTone> = { critical: "urgent", high: "urgent", medium: "important", low: "later" };
export function SevBadge({ s }: { s: CommandItem["severity"] }) {
  const t = SEV_TONE_AR[s];
  return <span className={pillClass(t === "urgent" ? "bad" : t === "important" ? "warn" : "mute")}>{TONE_AR[t]}</span>;
}

const OPTION_AR: Record<DecisionOption["key"], string> = { a: "أ", b: "ب", c: "ج" };

/**
 * **«إدخال» في حقل الملاحظة لا يختار شيئاً** (المراجعةُ الخارجيّة ٣٠ نوفمبر): النموذجُ يُرسَل ضمنيّاً بأوّل زرِّ
 * إرسالٍ فيه — وهو «اختر أ» — فمن كتب سببَ إغلاقٍ وضغط «إدخال» وافق على الخيار الأوّل. زرٌّ أوّلُ معطَّلٌ
 * يجعل الإرسالَ الضمنيَّ لا يحدث (معيارُ HTML)، والقرارُ يبقى ضغطةً على زرِّه.
 */
function NoEnterSubmit() {
  return <button type="submit" disabled hidden aria-hidden tabIndex={-1} />;
}

/** سطرٌ من ثلاثةٍ في الخيار: «ماذا يحدث» · «الفائدة» · «الكلفة» — العنوانُ خافتٌ والجوابُ بلون النصّ */
function OptionLine({ k, v }: { k: string; v: string }) {
  return (
    <p className="text-12 leading-relaxed">
      <span className="text-muted">{k}: </span>
      {v}
    </p>
  );
}

/**
 * **بطاقةُ قرارٍ على بند** — نسخةٌ واحدةٌ في «غرفة القيادة» و«البنود».
 *
 * 🆕 مهمّة ٦٦٢ (أحمد ٣٠ نوفمبر: «بعضُها غيرُ مفهوم … خيارات واضحة وبسيطة ومختصرة، وأثرُ وفائدةُ كلِّ قرار»):
 * بندٌ يحمل `card` يُرسم **سؤالاً في سطر، ثمّ خياراته** — لكلِّ خيارٍ ماذا يحدث وفائدتُه وكلفتُه وزرُّه —
 * **وترشيحُ الوكيل وسببُه داخل الخيار المرشَّح** لا بعد الخيارات (مراجعتا ٣٠ نوفمبر: سطرٌ في الذيل يُقرأ سبباً
 * لآخر خيار). والعنوانُ والدليلُ والمقترحُ التقنيّة مطويّةٌ تحت «التفاصيل التقنيّة»: تبقى لمن يريدها ولا تقف بين
 * أحمد وقراره. **الزرُّ الأساسيّ للخيار المرشَّح وحدَه** — أساسيٌّ واحدٌ في البطاقة، والأصفرُ له لا لشارة الترشيح
 * (شارةُ الخطورة صفراء أصلاً؛ لونٌ واحدٌ لمعنيين لبس). والخياراتُ بفواصلَ لا بصناديق: صندوقٌ داخل بطاقةٍ داخل
 * صفحةٍ يأكل عرضَ السطر على ٣٩٠. **وأزرارُ القرار ٤٤ نقطة** (D-033)، و«أجّل» و«أغلقه» خفيفان لا يزاحمان الخيار.
 * بندٌ بلا بطاقة (كُتب قبل الهجرة ٠٤) يُرسم بصيغته القديمة ويقول ذلك.
 *
 * **والملاحظةُ اختياريّة** إلّا عند «أغلقه دون تنفيذ» (أحمد ٢٧ نوفمبر «أ») — والحكمُ في `commandActions`.
 * «أغلقه دون تنفيذ» لا «اقبله كما هو» (مراجعةُ ٢٧ نوفمبر: الثانيةُ لا تقول ماذا يحدث).
 */
export function DecideForm({
  item,
  back,
  agentName,
  canDecide,
}: {
  item: CommandItem;
  back: string;
  agentName?: string;
  /** حسابُ أحمد أو خالد — غيرُهما يرى البندَ ولا يرى أزراره */
  canDecide: boolean;
}) {
  const card = item.card?.options?.length ? item.card : null;
  const chosen = card?.options.find((o) => o.key === item.chosen) ?? null;
  const decidable = (item.status === "open" || item.status === "deferred") && canDecide;
  const many = (card?.options.length ?? 0) > 1;
  /* خيارُ «يبقى كما هو» هو الإغلاقُ نفسُه بكلفته مكتوبةً — فزرٌّ ثانٍ للإغلاق تكرار */
  const closable = !card?.options.some((o) => o.noop);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-12 text-muted">
        <SevBadge s={item.severity} />
        {agentName && <span>{agentName}</span>}
        <span>· {ageAr(item.age_days)}</span>
        {/* بنودُ المالك (`OW-`) بلا بطاقةٍ عمداً: كلامُها في «التفاصيل»، وليست «بصيغةٍ قديمة» */}
        {!card && !item.id.startsWith("OW-") && <span className={pillClass("mute")}>بصيغةٍ قديمة</span>}
      </div>

      {card ? (
        <>
          <div className="space-y-1">
            <p className="text-15 font-bold leading-relaxed">{card.question}</p>
            {card.why && <p className="text-12 text-muted leading-relaxed">{card.why}</p>}
          </div>
          <form action={decideItemAction} className="space-y-3">
            <NoEnterSubmit />
            <input type="hidden" name="item" value={item.id} />
            <input type="hidden" name="back" value={back} />
            {item.card_sig && <input type="hidden" name="sig" value={item.card_sig} />}
            <ul>
              {card.options.map((o) => {
                const pick = o.key === card.recommend;
                return (
                  <li key={o.key} className="space-y-1 border-t border-border py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-14 font-bold">
                        {many && `${OPTION_AR[o.key]}. `}
                        {o.label}
                      </p>
                      {pick && many && <span className={pillClass("mute")}>ترشيح الوكيل</span>}
                    </div>
                    <OptionLine k="ماذا يحدث" v={o.effect} />
                    <OptionLine k="الفائدة" v={o.benefit} />
                    <OptionLine k="الكلفة" v={o.cost} />
                    {pick && <OptionLine k={many ? "لماذا رشّحه الوكيل" : "رأي الوكيل"} v={card.recommend_why} />}
                    {decidable && (
                      <button
                        name="decision"
                        value={`option:${o.key}`}
                        className={buttonClass({
                          variant: pick ? "primary" : "surface",
                          full: true,
                          className: "mt-2 min-h-11",
                        })}
                      >
                        {many ? `اختر ${OPTION_AR[o.key]}` : "وافق"}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
            {decidable && (
              <div className="space-y-2 border-t border-border pt-3">
                <label className="block space-y-1 text-12 text-muted">
                  <span>{closable ? "ملاحظة (اختياريّة) — والإغلاقُ يحتاج سبباً هنا" : "ملاحظة (اختياريّة)"}</span>
                  <input name="reason" maxLength={500} className={`w-full ${fieldClass}`} />
                </label>
                <div className="flex flex-wrap gap-2">
                  {item.status === "open" && (
                    <button name="decision" value="defer" className={buttonClass({ variant: "ghost", className: "min-h-11" })}>
                      أجّل
                    </button>
                  )}
                  {closable && (
                    <button name="decision" value="reject" className={buttonClass({ variant: "ghost", className: "min-h-11" })}>
                      أغلقه دون تنفيذ
                    </button>
                  )}
                </div>
              </div>
            )}
          </form>
        </>
      ) : (
        <>
          <p className="text-14 font-medium leading-relaxed">{item.title}</p>
          {item.proposal && (
            <p className="text-12 text-muted leading-relaxed">{item.proposal}</p>
          )}
        </>
      )}

      {item.status === "approved" ? (
        <p className="text-12 text-success">
          {chosen
            ? `✓ اختير «${chosen.label}» — يأخذه المنفّذ في دورته القادمة.`
            : "✓ موافَقٌ عليه — يأخذه المنفّذ في دورته القادمة."}
        </p>
      ) : item.status === "in_queue" ? (
        <p className="text-12 text-muted">
          في طابور الرفع — ينتظر «وافق على الرفع».
        </p>
      ) : !canDecide ? (
        <p className="text-12 text-muted">القرارُ في هذا البند لأحمد وخالد.</p>
      ) : card ? null : (
        <form action={decideItemAction} className="space-y-2">
          <NoEnterSubmit />
          <input type="hidden" name="item" value={item.id} />
          <input type="hidden" name="back" value={back} />
          <input
            name="reason"
            maxLength={500}
            placeholder="ملاحظة — اختياريّة، ومطلوبةٌ عند الإغلاق"
            className={`w-full ${fieldClass}`}
          />
          <div className="flex flex-wrap gap-2">
            <button
              name="decision"
              value="approve"
              className={buttonClass({ size: "sm", className: "flex-1" })}
            >
              وافق على التنفيذ
            </button>
            {item.status === "open" && (
              <button
                name="decision"
                value="defer"
                className={buttonClass({ variant: "surface", size: "sm" })}
              >
                أجّل
              </button>
            )}
            <button
              name="decision"
              value="reject"
              className={buttonClass({ variant: "surface", size: "sm" })}
            >
              أغلقه دون تنفيذ
            </button>
          </div>
        </form>
      )}

      {card && (
        <details className="text-12 text-muted">
          <summary className="cursor-pointer py-1">التفاصيل التقنيّة</summary>
          <div className="space-y-2 pt-1 leading-relaxed">
            <p>
              {item.title}{" "}
              <span dir="ltr" className="tabular-nums">
                {item.id}
              </span>
            </p>
            {item.evidence && <p>{item.evidence}</p>}
            {item.proposal && <p>{item.proposal}</p>}
          </div>
        </details>
      )}
    </div>
  );
}

/** هل الحسابُ الحاليّ أحمدُ أو خالد؟ — يُخفي الأزرارَ عن غيرهما، والحكمُ النهائيّ في `commandActions` */
export async function canDecideNow(): Promise<boolean> {
  const user = await getUser();
  return !!user && user.id in COMMAND_APPROVERS;
}

const SEV_RANK: Record<CommandItem["severity"], number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
};

/** الأخطرُ أوّلاً، ثمّ الأقدم — بندٌ عالٍ عمرُه أسبوعٌ قبل بندٍ عالٍ وُلد اليوم */
export function byUrgency(a: CommandItem, b: CommandItem): number {
  return SEV_RANK[a.severity] - SEV_RANK[b.severity] || b.age_days - a.age_days;
}

/** أسوأُ حالةٍ بين وكلاء القسم — القسمُ بلونِ أضعفِ حلقاته */
export function worst(agents: CommandAgent[]): RunStatus | null {
  const order: RunStatus[] = ["failed", "critical", "warn", "ok", "skipped"];
  const got = agents
    .map((a) => a.last_run?.status)
    .filter(Boolean) as RunStatus[];
  return order.find((s) => got.includes(s)) ?? null;
}
