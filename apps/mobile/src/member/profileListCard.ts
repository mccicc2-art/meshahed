import type { useApp } from "../state";
import type { ProfileList } from "@/core/contracts/profile";

/** بطاقةُ قائمةٍ في الملفّ (`ListCard`) — في ملفٍّ صغيرٍ مستقلّ لأنّ صفحةَ حساب لوبز (T690) ترسمها أيضاً */
export const listCardOf = (l: ProfileList, t: ReturnType<typeof useApp>["t"]) => ({
  id: l.id,
  name: l.name,
  owner: l.owner,
  owner_avatar: l.owner_avatar,
  countText: t.listCount(l.item_count),
  count: l.item_count,
  posters: l.posters,
  cover: null,
  stats: { saves: l.saves, likes: l.likes ?? 0, reviews: l.reviews, rating: l.rating },
  playlist: null,
});
