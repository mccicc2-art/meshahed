import type { NextRequest } from "next/server";
import { getUserId } from "@/lib/data";
import { handle, limited } from "@/lib/v1";
import { ok } from "@/core/contracts/result";
import { asExtras, asFilter, asScope, runSearch } from "@/lib/searchCore";
import type { SearchPayload } from "@/core/contracts/search";
import { warmTitles } from "@/lib/titleWarm";

/**
 * `GET /api/v1/search?q&type` — البحثُ للتطبيق الأصليّ (Phase 11-G · G0).
 *
 * 🔑 **النواةُ نواةُ `/api/search` نفسُها** (`lib/searchCore.ts`): السقوفُ والترتيبُ
 * والكتابةُ الصوتيّةُ وحقولُ `more` — حرفاً بحرف؛ الفرقُ غلافُ `{data}` وأخطاءُ
 * `v1` بمفتاحها (القاعدة ٥) بدل ردٍّ فارغٍ برمز 429.
 *
 * 🔑 **مفتوحٌ للزائر كالويب** (D-627): لا سرَّ في كتالوجٍ وملفّاتٍ عامّة؛ والحدُّ
 * ٤٠/دقيقة بالهويّة أو العنوان — الرقمُ نفسُه، فالتطبيقُ يبحث مع كلِّ ضغطةٍ بعد
 * الحرف الثاني كالويب (debounce ٣٠٠ في الطرفين).
 */
/** نتائجُ البحث الأولى التي تُسخَّن */
const SEARCH_WARM = 2;

export async function GET(req: NextRequest) {
  return handle<SearchPayload>(async () => {
    const uid = await getUserId();
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";
    const lim = limited(`search:${uid ?? ip}`, 40, 60_000);
    if (lim) return lim;

    const url = new URL(req.url);
    /* 🆕 T746 — فلترُ الأعمال (`kind` · `lang`) من التطبيق؛ غيابُه البحثُ كما كان */
    const q = url.searchParams.get("q") ?? "";
    /* 🆕 T929 — `works=1`: أعمالُ الفنان تحت صفّه (التطبيقُ الجديد) */
    const payload = await runSearch(q, asScope(url.searchParams.get("type")), asFilter(url.searchParams.get("kind"), url.searchParams.get("lang")), asExtras(url.searchParams.get("works")));
    /* 🆕 T864 — **أوّلُ النتائج تُسخَّن تفاصيلُها بعد الردّ** (`lib/titleWarm.ts`): من يبحث يضغط غالباً إحدى الأوائل، وفتحُها
       الأوّل كان ينتظر TMDB نصفَ ثانية. اثنتان فقط، ومن الحرف الثالث — البحثُ يجري مع كلِّ ضغطة، والحرفان نتائجُ عابرة */
    if (q.trim().length >= 3) warmTitles(payload.titles.map((t) => ({ kind: t.mediaType, id: t.id })), SEARCH_WARM);
    return ok(payload);
  }, { cacheControl: "private, max-age=60" });
}
