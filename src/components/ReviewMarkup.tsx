"use client";

import { Fragment, useState } from "react";
import { useRouter } from "next/navigation";
import { hasMarkup, parseReview, type ReviewSpan } from "@/core/reviewMarkup";
import { richTokens } from "@/core/richText";
import type { Locale } from "@/core/i18n";

/**
 * ====== 🆕 T924 — نصُّ المراجعة بتنسيقه في الويب (أحمد ١١ ديسمبر «س٤٦ أ») ======
 *
 * القارئُ نفسُه الذي في التطبيق (`core/reviewMarkup`)، فيُرى الرأيُ بالشكل نفسِه في المكانين: عريض · مائل · اقتباسٌ بشريطٍ بلون
 * التمييز · بندٌ بنقطته · **حرقٌ جزئيٌّ شارةً تُكشف بلمسة** (داخل رابط البطاقة لا تفتحه) · و`@اسم` رابطُ صاحبه.
 * مراجعةٌ بلا تنسيقٍ تُرسم نصّاً كما كانت.
 */
export function ReviewMarkup({ text, locale }: { text: string; locale: Locale }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  if (!hasMarkup(text) && !/@[A-Za-z0-9_]{3}/.test(text)) return <>{text}</>;
  const span = (sp: ReviewSpan, key: string) => {
    if (sp.spoiler && !open) {
      return (
        <button
          key={key}
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setOpen(true);
          }}
          className="mx-0.5 rounded bg-surface-2 px-1.5 text-12 font-bold text-accent align-baseline"
        >
          {locale === "en" ? "Spoiler · tap to show" : "حرق · اضغط لكشفه"}
        </button>
      );
    }
    const cls = [sp.bold ? "font-extrabold" : "", sp.italic ? "italic opacity-85" : "", sp.spoiler ? "rounded bg-surface-2 px-0.5" : ""].filter(Boolean).join(" ");
    return (
      <span key={key} className={cls || undefined}>
        {richTokens(sp.text, () => true).map((tk, i) =>
          tk.kind === "mention" ? (
            /* لا `<a>` داخل رابط البطاقة (رابطٌ داخل رابطٍ لا يصحّ في HTML): نصٌّ يفتح الملفَّ بلمسته */
            <span
              key={i}
              role="link"
              tabIndex={0}
              dir="ltr"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                router.push(`/u/${tk.name}`);
              }}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                e.preventDefault();
                e.stopPropagation();
                router.push(`/u/${tk.name}`);
              }}
              className="cursor-pointer font-bold text-accent hover:underline"
              style={{ unicodeBidi: "isolate" }}
            >
              {tk.text}
            </span>
          ) : (
            <Fragment key={i}>{tk.text}</Fragment>
          ),
        )}
      </span>
    );
  };
  const lines = parseReview(text);
  return (
    <>
      {lines.map((l, li) => (
        <Fragment key={li}>
          {li > 0 ? "\n" : null}
          {l.kind === "quote" ? <span className="font-bold text-accent">▍ </span> : l.kind === "item" ? <span className="font-bold text-accent">•  </span> : null}
          <span className={l.kind === "quote" ? "opacity-85" : undefined}>{l.spans.map((sp, si) => span(sp, `${li}-${si}`))}</span>
        </Fragment>
      ))}
    </>
  );
}
