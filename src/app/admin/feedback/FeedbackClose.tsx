"use client";

import { useState } from "react";
import { buttonClass } from "@/components/ui/Button";

type Text = { title: string; body: string };

/**
 * 🆕 T921 — **أسفلُ بطاقة الملاحظة المفتوحة** (التصميم «أ»، أحمد ١١ ديسمبر «٥أ»): الإشعارُ كما يصل، ومربّعُ الهديّة فارغاً، وزرّان.
 *
 * - المعاينةُ **فوق الزرّ** وتتبدّل مع المربّع — يُقرأ ما سيصل قبل الضغط لا بعده (ملاحظةُ المراجِع).
 * - المربّعُ **فارغٌ في البداية** كما طلب («مربع فاضي اضغط عليه صح اذا ابغى اعطيه»)، ومعطَّلٌ بسببه للشريك (Gold).
 * - الزرُّ يُقفل بعد أوّل ضغطة: الإرسالُ ضغطةٌ واحدةٌ في هذا التصميم، فلا تُرسل الثانيةُ قبل أن تعود الصفحة.
 *   والحارسُ الحقيقيُّ في القاعدة (`admin_feedback_thank` ترفض المغلقة والمشكورة).
 */
export function FeedbackClose({
  id,
  state,
  thank,
  close,
  plain,
  withGift,
  giftLabel,
  giftSub,
  giftDisabled,
  sendLabel,
}: {
  id: string;
  state: string;
  thank: (formData: FormData) => Promise<void>;
  close: (formData: FormData) => Promise<void>;
  plain: Text;
  withGift: Text;
  giftLabel: string;
  giftSub: string;
  /** سببُ تعطيل الهديّة — يُكتب مكانَ السطر الصغير */
  giftDisabled: string | null;
  sendLabel: string;
}) {
  const [gift, setGift] = useState(false);
  /* أيُّ الزرّين يُرسل الآن — يعود فارغاً بعد كلِّ ردّ: الرفضُ يعيد الصفحةَ بسطر خطأٍ والصفُّ نفسُه مفتوح، فلا يبقى الزرّان معطّلَين */
  const [busy, setBusy] = useState<"thank" | "close" | null>(null);
  const run = (which: "thank" | "close", action: (fd: FormData) => Promise<void>) => async (fd: FormData) => {
    setBusy(which);
    try {
      await action(fd);
    } finally {
      setBusy(null);
    }
  };
  const text = gift && !giftDisabled ? withGift : plain;
  return (
    <div className="mt-3 space-y-3 border-t border-border pt-3">
      <p className="text-12 font-semibold text-muted">يصله هذا الإشعار بلغة جهازه:</p>
      <div className="flex items-start gap-2.5 rounded-card bg-surface-2 p-3">
        <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-lg border border-border bg-background text-12 font-bold">
          ∞
        </span>
        <div className="min-w-0 space-y-0.5">
          <p className="text-14 font-bold">{text.title}</p>
          <p className="text-14 leading-relaxed">{text.body}</p>
        </div>
      </div>

      <label className={`flex items-start gap-2.5 ${giftDisabled ? "opacity-60" : "cursor-pointer"}`}>
        <input
          type="checkbox"
          checked={gift && !giftDisabled}
          disabled={!!giftDisabled || !!busy}
          onChange={(e) => setGift(e.target.checked)}
          className="mt-0.5 size-5 shrink-0 accent-accent"
        />
        <span className="min-w-0">
          <span className="block text-14 font-bold">{giftLabel}</span>
          <span className="block text-12 text-muted">{giftDisabled ?? giftSub}</span>
        </span>
      </label>

      <div className="flex flex-wrap items-center gap-2">
        <form action={run("thank", thank)} className="min-w-0 flex-1">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="state" value={state} />
          <input type="hidden" name="gift" value={gift && !giftDisabled ? "1" : "0"} />
          <button type="submit" disabled={!!busy} className={buttonClass({ variant: "primary", size: "sm", full: true })}>
            {busy === "thank" ? "يُرسل…" : sendLabel}
          </button>
        </form>
        <form action={run("close", close)}>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="state" value={state} />
          <input type="hidden" name="done" value="1" />
          <button type="submit" disabled={!!busy} className={buttonClass({ variant: "ghost", size: "sm" })}>
            أغلق دون إشعار
          </button>
        </form>
      </div>
    </div>
  );
}
