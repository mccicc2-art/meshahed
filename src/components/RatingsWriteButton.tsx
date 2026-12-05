"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { getDict, type Locale } from "@/core/i18n";
import type { MediaType } from "@/core/media";
import { Sheet, SheetHeader } from "./ui/Sheet";
import { buttonClass } from "./ui/Button";
import { RatingBox } from "./RatingBox";

/**
 * 🆕 T784 — **«اكتب رأيك» في صفّ «بلا مراجعة»** (أحمد ٥ ديسمبر «٢ أ»): الورقةُ نفسُها (`Sheet`) وصندوقُ الرأي نفسُه
 * (`RatingBox` بوجه «review») — لا مؤلّفٌ ثانٍ. التقييمُ القائمُ يصله فلا يُعاد اختياره، وبعد الحفظ تُجدَّد الصفحةُ
 * فيغادر الصفُّ «بلا مراجعة» ويزيد عدُّ «بمراجعة».
 */
export function RatingsWriteButton({
  tmdbId,
  mediaType,
  title,
  posterPath,
  rating,
  locale,
}: {
  tmdbId: number;
  mediaType: MediaType;
  title: string;
  posterPath: string | null;
  rating: number;
  locale: Locale;
}) {
  const t = getDict(locale);
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const id = `write-${mediaType}-${tmdbId}`;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={buttonClass({ variant: "surface", size: "sm", className: "shrink-0 self-center" })}>
        {t.epWriteReview}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} closeLabel={t.closeLabel} labelledBy={id}>
        {open ? (
          <>
            <SheetHeader title={title} closeLabel={t.closeLabel} onClose={() => setOpen(false)} id={id} />
            <div className="px-5 py-4">
              <RatingBox
                variant="review"
                tmdbId={tmdbId}
                mediaType={mediaType}
                title={title}
                posterPath={posterPath}
                locale={locale}
                initialRating={rating}
                initialReview={null}
                images={{ initial: [], seasons: [] }}
                onSaved={() => {
                  setOpen(false);
                  router.refresh();
                }}
              />
            </div>
          </>
        ) : null}
      </Sheet>
    </>
  );
}
