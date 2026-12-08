import "server-only";
import { after } from "next/server";
import { getMovie, getTv } from "@/lib/tmdb";
import { getLocale, getTitleMode } from "@/lib/locale";
import { pickWarm, warmKey, type WarmItem } from "@/core/titleWarm";

/**
 * 🆕 T864 — **تسخينُ تفاصيل الأعمال بعد الردّ** (الحجّةُ والسقوفُ في `core/titleWarm.ts`).
 *
 * 🔑 **`getTv`/`getMovie` نفسُهما لا نداءٌ موازٍ**: صفحةُ العمل تقرأ التفاصيلَ بهما، فالتسخينُ يملأ المفاتيحَ نفسَها في كاش
 * البيانات (اللغةُ ووضعُ الأسماء من الطلب نفسِه، والنداءُ الإنجليزيُّ الموازي في وضع «Loopz» معهما) — لا نسخةَ ثانيةً تنحرف.
 * 🔑 **بعد الردّ (`after`)**: البطاقاتُ لا تنتظر شيئاً، وفشلُ التسخين صامتٌ — أسوأُ حالاته فتحٌ كما كان قبله.
 */
const seen = new Map<string, number>();
/** نداءان أو ثلاثةٌ معاً لا عشرون: صفٌّ يُسخَّن لا يزاحم TMDB على نداءات الصفحات الحيّة في النسخة نفسِها */
const CONCURRENCY = 3;
/**
 * سقفُ انتظار التسخين الواحد (مراجعةُ T864): نداءُ التفاصيل له محاولتان بمهلتهما (~١١ث) — وTMDB المتعطّلُ كان سيُبقي النسخةَ
 * نصفَ دقيقةٍ على تسخينٍ لا ينتظره أحد. بعد السقف يُترك (يكمل وحدَه إن عاد TMDB) ويُمحى من الذاكرة فيُعاد لاحقاً
 */
const WARM_WAIT_MS = 4_000;
const GAVE_UP = Symbol("gave-up");

export function warmTitles(items: readonly WarmItem[], limit: number): void {
  if (items.length === 0 || limit <= 0) return;
  try {
    after(async () => {
      try {
        const [locale, mode] = await Promise.all([getLocale(), getTitleMode()]);
        const variant = `${locale}:${mode}`;
        const picks = pickWarm(items, variant, seen, Date.now(), limit);
        let next = 0;
        const worker = async () => {
          while (next < picks.length) {
            const it = picks[next++];
            let timer: ReturnType<typeof setTimeout> | undefined;
            const r = await Promise.race([
              (it.kind === "tv" ? getTv(it.id) : getMovie(it.id)).then(
                () => true,
                () => false,
              ),
              new Promise<typeof GAVE_UP>((res) => (timer = setTimeout(() => res(GAVE_UP), WARM_WAIT_MS))),
            ]);
            clearTimeout(timer);
            /* لم يُسخَّن ⇒ لا يُحسب مسخَّناً — الطلبُ التالي يحاول */
            if (r !== true) seen.delete(warmKey(variant, it));
          }
        };
        await Promise.all(Array.from({ length: Math.min(CONCURRENCY, picks.length) }, worker));
      } catch {
        /* تسخينٌ لا ردّ — لا شيءَ يُكسر */
      }
    });
  } catch {
    /* `after` خارجَ طلبٍ يرمي — لا تسخينَ ولا عطل */
  }
}
