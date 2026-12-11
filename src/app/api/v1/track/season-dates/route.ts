import { backdateSeasonWatches } from "@/lib/actions";
import { bodyRoute } from "@/lib/v1body";
import { titleTag } from "@/core/contracts/tags";
import type { SeasonDatesBody, SeasonDatesResult } from "@/core/contracts/track";

/**
 * 🆕 T649 — `POST /api/v1/track/season-dates` — «وقت عرضها» من ورقة «متى شاهدتها؟» في التطبيق: الفعلُ فعلُ ورقة الويب نفسُه
 * (`backdateSeasonWatches` — يعقّم المعرّفَ والمواسمَ ويقصّ المستقبل، وحدُّه فيه). والوسومُ ما يُحسب من طابع المشاهدة: الرئيسيّة
 * (حصيلةُ الأسبوع) والمكتبة والإحصائيات والتقرير وصفحةُ العمل.
 */
export const POST = bodyRoute<SeasonDatesBody, SeasonDatesResult>(
  (b) =>
    backdateSeasonWatches({
      showTmdbId: b.showTmdbId,
      seasons: Array.isArray(b.seasons) ? b.seasons : [],
      episodes: Array.isArray(b.episodes) ? b.episodes : undefined,
      /* T925 — تاريخٌ مختارٌ لكلّ موسم */
      at: Array.isArray(b.at) ? b.at : undefined,
    }),
  (b) => ["home", "me:library", "me:stats", "me:reports", titleTag("tv", b.showTmdbId)],
);
