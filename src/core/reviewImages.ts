/**
 * 🆕 T784 — **صورُ المراجعة** (أحمد ٥ ديسمبر: «١ أ» صورُ العمل والحلقات وحدها · «٢ ب» حتى أربع · «و يقدر كذلك يضيف gif»).
 *
 * لا ملفَّ يُرفع ولا رابطَ يُخزَّن (D-362): العنصرُ **مسارُ صورةٍ من TMDB** أو **معرّفُ GIF من GIPHY**، والعنوانُ يُبنى هنا
 * من قالبٍ ثابت — فرابطٌ يرسله عميلٌ لا يُرسم للناس أبداً. والفحصُ واحدٌ للكاتب والقارئ: ما لا يطابق الشكلَ يسقط بصمت.
 */
export type ReviewImage = { k: "tmdb"; p: string } | { k: "gif"; id: string };

export const REVIEW_IMAGES_MAX = 4;
/** معرّفُ GIPHY — شكلُ `GIF_ID_RE` في `media.ts` نفسُه؛ هذا الملفُّ بلا استيراد كي يُختبر وحدَه */
const GIF_ID_RE = /^[A-Za-z0-9]{1,64}$/;
const TMDB_PATH_RE = /^\/[A-Za-z0-9._-]{1,64}\.(?:jpg|jpeg|png|webp)$/;

/** يقبل ما يطابق الشكلَ وحدَه، بلا تكرار، وحتى أربع — للكاتب (جسمُ الطلب) والقارئ (عمودُ القاعدة) معاً */
export function cleanReviewImages(raw: unknown): ReviewImage[] {
  if (!Array.isArray(raw)) return [];
  const out: ReviewImage[] = [];
  const seen = new Set<string>();
  for (const x of raw) {
    if (!x || typeof x !== "object") continue;
    const o = x as { k?: unknown; p?: unknown; id?: unknown };
    const item: ReviewImage | null =
      o.k === "tmdb" && typeof o.p === "string" && TMDB_PATH_RE.test(o.p)
        ? { k: "tmdb", p: o.p }
        : o.k === "gif" && typeof o.id === "string" && GIF_ID_RE.test(o.id)
          ? { k: "gif", id: o.id }
          : null;
    if (!item) continue;
    const key = item.k === "tmdb" ? `t${item.p}` : `g${item.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
    if (out.length >= REVIEW_IMAGES_MAX) break;
  }
  return out;
}

export function reviewImageKey(im: ReviewImage): string {
  return im.k === "tmdb" ? `tmdb:${im.p}` : `gif:${im.id}`;
}
