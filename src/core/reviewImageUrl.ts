import { gifUrl } from "./media";
import type { ReviewImage } from "./reviewImages";

/** عنوانُ العرض — `small` للمصغّرات، و`full` للبطاقة والعارض */
export function reviewImageUrl(im: ReviewImage, size: "small" | "full" = "full", gifFormat: "gif" | "webp" = "gif"): string | null {
  if (im.k === "tmdb") return `https://image.tmdb.org/t/p/${size === "small" ? "w300" : "w780"}${im.p}`;
  return gifUrl(im.id, size, gifFormat);
}
