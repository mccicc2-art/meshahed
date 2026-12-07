import type { NextRequest } from "next/server";
import { getUserId } from "@/lib/data";
import { episodePage } from "@/lib/episodePage";
import { getDict } from "@/core/i18n";
import { getLocale } from "@/lib/locale";
import { handle, positiveInt, limited, fail } from "@/lib/v1";
import { ok } from "@/core/contracts/result";
import { myEpisodePosition } from "@/lib/watchPositions";

/**
 * 🆕 T782 — `GET /api/v1/title/tv/{id}/episode/{s}/{e}` — صفحةُ الحلقة (`lib/episodePage`): الحلقةُ وحالتي ومراجعاتُ من كتب عنها
 * وعددُ غرفة نقاشها والسابقةُ والتالية. الموسمُ صفر (الخاصّات) مباحٌ كمسار الموسم.
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string; s: string; e: string }> }) {
  return handle(
    async () => {
      const { id, s, e } = await ctx.params;
      const tvId = positiveInt(id);
      const season = Number(s);
      const episode = Number(e);
      if (!tvId || !Number.isInteger(season) || season < 0 || !Number.isInteger(episode) || episode < 1) return fail("invalid_input");
      const uid = await getUserId();
      const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";
      const lim = limited(`v1:episode:${uid ?? ip}`, 60, 60_000);
      if (lim) return lim;
      const t = getDict(await getLocale());
      /* 🆕 T822 — أين وقف في هذه الحلقة (هجرة ٣٠٧): قراءةٌ بجلسته بجانب الصفحة لا بعدها، والزائرُ لا يُسأل عنه */
      const [page, position] = await Promise.all([episodePage(tvId, season, episode, t.anonymousUser), uid ? myEpisodePosition(tvId, season, episode) : null]);
      if (!page) return fail("not_found");
      /* ما شوهد لا «يُكمَل» — الزنادُ يمسحه، وهذا حارسُ قراءةٍ سبقت المسح */
      return ok(position && !page.watched ? { ...page, position } : page);
    },
    { cacheControl: "private, no-store" },
  );
}
