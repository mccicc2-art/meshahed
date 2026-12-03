import type { NextRequest } from "next/server";
import { welcomeShows, welcomeTitles } from "@/lib/welcomeServer";
import { handle, requireUser, limited } from "@/lib/v1";
import { ok } from "@/core/contracts/result";
import type { WelcomeTitlesPayload, WelcomeTitlesTab } from "@/core/contracts/welcome";

/**
 * 🆕 T731 — `GET /api/v1/welcome/titles?tab=&q=&kind=` — ما تعرضه صفحاتُ الاختيار الثلاث في الترحيب (أحمد ٣ ديسمبر «٣أ»:
 * البحثُ في هذه الدفعة). قراءةٌ فقط: نداءاتُ صفوفٍ مخبَّأةٌ قائمةٌ أو بحثُ TMDB — لا كتابة.
 * `kind=tv` لصفحة «ماذا تشاهد الآن؟» (المسلسلاتُ والأنمي وحدَهما).
 *
 * ⚖️ مفتوحٌ لمن لم يُتمّ الترحيب (من لم يُتمّ لا يقرأ غيرَه)، بحدِّ معدّلٍ للبحث وهو يُكتب.
 */
const TABS: WelcomeTitlesTab[] = ["seeds", "shows", "movies", "anime", "now", "cinema", "soon"];

export async function GET(req: NextRequest) {
  return handle<WelcomeTitlesPayload>(
    async () => {
      const auth = await requireUser();
      if (!auth.ok) return auth;
      const slow = limited(`v1:welcome-titles:${auth.user.id}`, 60, 60_000);
      if (slow) return slow;
      const sp = req.nextUrl.searchParams;
      const raw = sp.get("tab") as WelcomeTitlesTab | null;
      const tab: WelcomeTitlesTab = raw && TABS.includes(raw) ? raw : "seeds";
      const q = (sp.get("q") ?? "").slice(0, 80);
      const kind = sp.get("kind") === "tv" ? "tv" : "all";
      const items =
        kind === "tv" && q.trim().length < 2 && (tab === "shows" || tab === "anime" || tab === "now")
          ? await welcomeShows(tab)
          : await welcomeTitles(tab, q, kind);
      return ok({ items });
    },
    { open: true },
  );
}
