import type { NextRequest } from "next/server";
import { getTabPrefs, getHiddenRails } from "@/lib/locale";
import { getProfile } from "@/lib/data";
import { permanentMyRows } from "@/core/myRows";
import { handle, limited } from "@/lib/v1";
import { routeName } from "@/lib/reqTrace";
import { ok } from "@/core/contracts/result";
import type { DiscoverViewPayload } from "@/core/contracts/discover";

/**
 * `GET /api/v1/discover/view` — تفضيلاتُ «عرض» في «اكتشف» (D-997): ترتيبُ التبويبات وظهورُها،
 * الصفوفُ المخفيّة، وصفوفُ المستخدم (نوع + موضوع). **كوكيٌّ لا عمود** كما في الويب (D-179/D-826):
 * `fetch` الأصليّ في أندرويد يشترك في جرّة الكوكي مع WebView، فالتطبيقُ يقرأ ما كتبه الويبُ
 * والعكس — ولا تفضيلَ يُكتب مرّتين.
 */
export async function GET(req: NextRequest) {
  return handle(
    async () => {
      routeName("discover/view");
      const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";
      const lim = limited(`v1:discover:view:${ip}`, 120, 60_000);
      if (lim) return lim;
      const [tabs, hidden, profile] = await Promise.all([getTabPrefs("discover"), getHiddenRails(), getProfile().catch(() => null)]);
      /* 🆕 T724 — صفوفُك دائمةٌ للجميع: تبقى في الردّ لنُسخِ التطبيق القديمة */
      const rowsByTab = permanentMyRows();
      const payload: DiscoverViewPayload = {
        tabs,
        hidden_rails: [...hidden],
        my_rows: rowsByTab.shows,
        my_rows_by_tab: rowsByTab,
        /* D-1488 — الأنواعُ المفضّلة تُستعمل في اقتراحات «اكتشف» (لا الرئيسية)، فبطاقتُها هنا */
        pick_genres_hint: !!profile && (profile.favorite_genres ?? []).length === 0,
      };
      return ok(payload);
    },
    { cacheControl: "private, no-store" },
  );
}
