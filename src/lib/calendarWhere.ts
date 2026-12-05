import { after } from "next/server";
import { getTv, getWatchProviders } from "@/lib/tmdb";
import { getWatchRegion } from "@/lib/locale";
import { pickWhere } from "@/core/calendarWhere";

/**
 * ====== 🆕 T776 — **منصّاتُ أعمال الشهر** للتقويم (القراءةُ الخالصة في `core/calendarWhere.ts`) ======
 *
 * - **بلدُ القارئ أوّلاً ثمّ المنطقةُ العربيّة** (SA · AE · EG)، بلا أمريكا ولا بريطانيا: لوبز تنتشر في الوطن العربيّ (أحمد ٥
 *   ديسمبر)، و«على X» تُقال لمن يجده في بلده أوّلاً. كلُّ بلدٍ يُسأل وحده بالجواب نفسِه المخبّأ (`watch/providers` نداءٌ واحدٌ
 *   للعمل): بلدٌ فيه شراءٌ وإيجارٌ فقط لا يوقف السؤال عن اشتراكٍ في جاره (مراجعةُ الوكيل).
 * - **ميزانيّةُ وقت** قصيرة: ما لم يصل فيها يُرسم بلا منصّة، والبقيّةُ تُكمل بعد الردّ (`after`) فتجدها الفتحةُ التالية في التخبئة
 *   (ساعة). الاقتراحاتُ أوّلاً (هي ما جاءت المنصّةُ لأجله)، وسقفٌ لعدد الأعمال، وثمانيةُ نداءاتٍ في وقتٍ واحد.
 */
const ARAB = ["SA", "AE", "EG"];
const MAX_TITLES = 40;
const PARALLEL = 8;

export async function whereOf(items: readonly { kind: "movie" | "tv"; id: number; premiere?: boolean }[], budgetMs = 1200): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const unique = new Map<string, { kind: "movie" | "tv"; id: number; premiere: boolean }>();
  for (const x of items) {
    const k = `${x.kind}-${x.id}`;
    const cur = unique.get(k);
    unique.set(k, { kind: x.kind, id: x.id, premiere: !!x.premiere || !!cur?.premiere });
  }
  const own = await getWatchRegion().catch(() => "SA");
  const chain = [...new Set([own, ...ARAB])].filter((r) => r !== "US" && r !== "GB");
  const queue = [...unique.entries()].slice(0, MAX_TITLES);
  const one = async ([k, x]: [string, { kind: "movie" | "tv"; id: number; premiere: boolean }]) => {
    let where: string | null = null;
    for (const region of chain) {
      const found = await getWatchProviders(x.kind, x.id, [region]).catch(() => null);
      where = pickWhere(found?.options ?? null, null, false);
      if (where) break;
    }
    if (!where && x.premiere && x.kind === "tv") {
      const tv = await getTv(x.id).catch(() => null);
      where = pickWhere(null, tv?.networks ?? null, true);
    }
    if (where) out.set(k, where);
  };
  /* ثمانيةُ عمّالٍ يأخذون من الطابور — لا أربعون نداءً معاً */
  const workers = Array.from({ length: Math.min(PARALLEL, queue.length) }, async () => {
    for (let job = queue.shift(); job; job = queue.shift()) await one(job).catch(() => undefined);
  });
  const all = Promise.allSettled(workers);
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    await Promise.race([all, new Promise((r) => (timer = setTimeout(r, budgetMs)))]);
  } finally {
    if (timer) clearTimeout(timer);
  }
  /* ما بقي يُكمل بعد الردّ فيُخبَّأ للفتحة التالية — ولا يغيّر جواباً أُرسل (نسخةٌ ثابتةٌ تحت) */
  try {
    after(() => all.then(() => undefined));
  } catch {
    /* خارج طلبٍ (اختبار) — لا شيء */
  }
  return new Map(out);
}
