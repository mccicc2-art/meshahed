import Link from "next/link";
import { Ar } from "./Ar";

/**
 * 🆕 **سطرُ الحال في أقسام المتابعة** (المهمّة ٨٤٣ — أحمد ٨ ديسمبر: «مليئة بالطلاسم والمشاكل التي لا يمكن التعامل معها»).
 *
 * 🔑 **قسمُ المتابعة يُقرأ ولا يُقرَّر فيه**: كلُّ سطرٍ نقطةٌ بلونها وجملةٌ بالعربيّة، بلا زرّ. ما يحتاج كلمةً بطاقتُه في «صندوق
 * القرارات»، وهنا رابطٌ واحدٌ إليه — زرّان لقرارٍ واحدٍ هما «أكثر من مكان لاتخاذ القرار» الذي اشتكى منه.
 * واحدٌ لـ«الاستقرار» و«الأداء والحماية»: نقطتان بقياسَين في قسمَين متجاورَين لهجتان لعنصرٍ واحد (القاعدة ٣).
 */
export type LineTone = "ok" | "warn" | "bad" | "mute";

const DOT: Record<LineTone, string> = {
  ok: "var(--success)",
  warn: "var(--accent)",
  bad: "var(--error)",
  /* «غير مستعجل» ما زال شيئاً يُقرأ: نقطةٌ بلون الفاصل كانت لا تُرى على السطح الداكن */
  mute: "var(--muted)",
};

export interface StatusRow {
  tone: LineTone;
  text: string;
  /** سطرٌ ثانٍ خافت: الرقمُ أو ما يحدث */
  sub?: string;
  /** ما آل إليه التوجيه («تنتظر كلمتك» · «وجّهت بها») — كلمةٌ مستقلّةٌ بلونها، لا ذيلٌ في جملة */
  state?: { text: string; waiting: boolean };
  href?: string;
}

export function StatusLines({ rows }: { rows: StatusRow[] }) {
  return (
    <ul className="space-y-2.5">
      {rows.map((r, i) => {
        const body = (
          <>
            <span className="block text-14 leading-relaxed">
              <Ar>{r.text}</Ar>
            </span>
            {r.sub && (
              <span className="block text-12 leading-relaxed text-muted">
                <Ar>{r.sub}</Ar>
              </span>
            )}
            {r.state && <span className={`block text-12 font-bold ${r.state.waiting ? "text-accent" : "text-muted"}`}>{r.state.text}</span>}
          </>
        );
        return (
          <li key={i} className="flex items-start gap-2.5">
            <span className="mt-[9px] size-2 shrink-0 rounded-full" style={{ background: DOT[r.tone] }} aria-hidden />
            {r.href ? (
              <Link href={r.href} prefetch={false} className="min-w-0 hover:underline">
                {body}
              </Link>
            ) : (
              <span className="min-w-0">{body}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** الرابطُ الواحد من قسم المتابعة إلى الصندوق — يُرسم حين ينتظر شيءٌ كلمتَه وحدَه */
export function InboxLink({ n }: { n: number }) {
  if (n <= 0) return null;
  return (
    <Link href="/admin/command" prefetch={false} className="block text-14 text-accent">
      <Ar>{n === 1 ? "واحدة منها تنتظر كلمتك في «صندوق القرارات»\u00a0←" : n === 2 ? "اثنتان منها تنتظران كلمتك في «صندوق القرارات»\u00a0←" : `${n} منها تنتظر كلمتك في «صندوق القرارات»\u00a0←`}</Ar>
    </Link>
  );
}
