"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { updateUiState } from "@/lib/actions";
import { PROFILE_NUDGE_DOT_HINT, PROFILE_NUDGE_HINT } from "@/core/profilePrefs";
import { buttonClass } from "./ui/Button";
import { Icon } from "./Icon";

/**
 * 🆕 T892 — **«صفحتك صارت أقساماً»** لصاحب الملفّ بعد التحديث — توأمُ `NudgeCard` في التطبيق: عنوانٌ وسطرٌ وزرّان و✕، بإطار تلميح
 * المرّة الواحدة (`OneTimeHint`) نفسِه. «لاحقاً» و✕ يطويانها للأبد في كلِّ جهاز (`ui_state.hints`)، و«خصّص صفحتك» يفتح التخصيص
 * ويطفئ معها نقطةَ الترس. الخادمُ يقرّر ظهورَها (`show`)، والإخفاءُ هنا فوريٌّ قبل ردّه.
 */
export function ProfileNudge({ title, body, go, later, closeLabel, href }: { title: string; body: string; go: string; later: string; closeLabel: string; href: string }) {
  const [gone, setGone] = useState(false);
  const router = useRouter();
  if (gone) return null;
  const dismiss = () => {
    setGone(true);
    void updateUiState({ addHints: [PROFILE_NUDGE_HINT] }).catch(() => {});
  };
  const open = () => {
    setGone(true);
    void updateUiState({ addHints: [PROFILE_NUDGE_HINT, PROFILE_NUDGE_DOT_HINT] }).catch(() => {});
    router.push(href);
  };
  return (
    <div className="rounded-2xl border border-accent/25 bg-accent/5 p-3.5 space-y-2.5">
      <div className="flex items-start gap-2.5">
        <Icon name="sparkles" size={18} className="text-accent shrink-0 mt-0.5" />
        <div className="flex-1 min-w-0 space-y-1">
          <p className="text-15 font-bold">{title}</p>
          <p className="text-13 text-muted leading-relaxed">{body}</p>
        </div>
        <button type="button" onClick={dismiss} aria-label={closeLabel} className="-mt-1 -me-1.5 w-7 h-7 grid place-items-center text-muted hover:text-foreground shrink-0">
          <Icon name="close" size={16} />
        </button>
      </div>
      <div className="flex gap-2">
        <button type="button" onClick={open} className={buttonClass({ size: "sm", className: "flex-1" })}>
          {go}
        </button>
        <button type="button" onClick={dismiss} className={buttonClass({ size: "sm", variant: "ghost", className: "flex-1" })}>
          {later}
        </button>
      </div>
    </div>
  );
}
