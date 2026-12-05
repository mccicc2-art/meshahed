"use client";

import { useEffect, useState } from "react";
import { reviewImageKey, type ReviewImage } from "@/core/reviewImages";
import { reviewImageUrl } from "@/core/reviewImageUrl";
import { Icon } from "./Icon";

/**
 * 🆕 T784 — **صورُ الرأي في الويب** (أحمد ٥ ديسمبر «١ أ» تتبدّل وحدها · «٤ أ» التطبيقُ والموقع): صورةٌ ١٦:٩ تتبدّل كلَّ ثلاث ثوانٍ
 * وتبدأ من الأولى، وتقف لمن طلب حركةً أقلّ (`prefers-reduced-motion`) وحين تُخفى الصفحة. النقرةُ تنقل للتالية. `<img>` لا `next/image`:
 * الـGIF يتحرّك والعنوانُ من قالبٍ ثابت (D-362).
 */
export function ReviewImageCarousel({ images, className = "", veil }: { images: ReviewImage[]; className?: string; /** رأيٌ فيه حرق: زرٌّ يكشف الصورَ بضغطة القارئ (D-063) */ veil?: string }) {
  const [i, setI] = useState(0);
  const [shown, setShown] = useState(!veil);
  const n = images.length;
  useEffect(() => {
    if (n < 2) return;
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") setI((x) => (x + 1) % n);
    }, 3000);
    return () => clearInterval(timer);
  }, [n]);
  if (!n) return null;
  if (!shown)
    return (
      <button type="button" onClick={() => setShown(true)} className={`mt-2 inline-flex items-center gap-1.5 rounded-full bg-surface-2 px-3 py-1.5 text-12 text-muted ${className}`}>
        <Icon name="eye-off" size={14} />
        {veil}
      </button>
    );
  const cur = images[i % n];
  const src = reviewImageUrl(cur, "full");
  return (
    <button
      type="button"
      onClick={() => n > 1 && setI((x) => (x + 1) % n)}
      aria-label={`${(i % n) + 1} / ${n}`}
      className={`relative mt-2 block w-full max-w-[560px] overflow-hidden rounded-xl bg-surface-2 aspect-video ${className}`}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={reviewImageKey(cur)} src={src} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
      ) : null}
      {n > 1 ? (
        <span className="absolute inset-x-0 bottom-2 flex justify-center gap-1.5">
          {images.map((im, k) => (
            <span key={reviewImageKey(im)} className={`h-[5px] rounded-full ${k === i % n ? "w-4 bg-accent" : "w-[5px] bg-white/60"}`} />
          ))}
        </span>
      ) : null}
    </button>
  );
}

/** المصغّراتُ المختارة في صندوق الرأي بزرِّ حذف — شكلُ مرفقات مؤلّف النقاش */
export function ReviewImageThumbs({ items, onRemove, removeLabel }: { items: ReviewImage[]; onRemove: (im: ReviewImage) => void; removeLabel: string }) {
  if (!items.length) return null;
  return (
    <div className="mt-2.5 flex gap-2">
      {items.map((im) => {
        const src = reviewImageUrl(im, "small");
        return (
          <span key={reviewImageKey(im)} className="relative w-1/4 max-w-[140px] overflow-hidden rounded-lg bg-surface-2 aspect-video">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {src ? <img src={src} alt="" className="absolute inset-0 h-full w-full object-cover" /> : null}
            {im.k === "gif" ? <span className="absolute bottom-1 end-1 rounded bg-black/70 px-1 text-[9.5px] font-bold text-white">GIF</span> : null}
            <button
              type="button"
              onClick={() => onRemove(im)}
              aria-label={removeLabel}
              className="absolute top-1 end-1 grid h-5 w-5 place-items-center rounded-full bg-black/70 text-white"
            >
              <Icon name="close" size={11} />
            </button>
          </span>
        );
      })}
    </div>
  );
}
