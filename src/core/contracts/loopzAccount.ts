import type { CommunityFeedRow } from "./community";

/**
 * ====== 🆕 T690 — حسابُ لوبز (الدفعة الثالثة من إعادة تصميم الأخبار: التصميم «د» المعتمد + شريط «الأحدث» + شاشة القصّة) ======
 * `GET /api/v1/loopz/account` — ما ترسمه صفحةُ @loopz فوق رأس الملفّ العاديّ (المتابعةُ والقوائمُ من حمولة الملفّ نفسِها).
 * الخبرُ صفٌّ واحدٌ بمشكِّل المجتمع (`newsRowOf`) — لا دمجَ يوميّاً هنا: الصفحةُ هي حيث تُقرأ الأخبارُ كلُّها.
 */

export type LoopzNewsRow = Extract<CommunityFeedRow, { kind: "news" }> & {
  /** العملُ في مكتبة القارئ ⇒ في «أخبار قائمتي» */
  mine: boolean;
  /** سطرُ حالتك منه بلغة القارئ — «تتابعه» · «شاهدته» · «في قائمتك» — أو `null` */
  mine_line: string | null;
};

/** قصّةٌ في شريط «الأحدث» (آخرُ ثلاثة أيّام) — تُفتح في شاشة القصّة */
export type LoopzStory = {
  key: string;
  tmdb_id: number;
  media_type: "tv" | "movie";
  title: string;
  poster_path: string | null;
  backdrop_path: string | null;
  /** نوعُ الخبر (`newsType`) — لونُ الحلقة ورقاقتُها */
  type: string;
  /** العنوانُ والمقدّمةُ بلغة القارئ (نصُّ المحرّر، وإلّا سطرُ القالب وحده) */
  h: string;
  k: string | null;
  source: string | null;
  published_at: string;
  /** الخبرُ الكبير بشرائحه الثلاث (بالعربيّة) — غائبٌ ⇒ شريحةٌ واحدة */
  slides?: { h: string; k: string }[];
  lib: { added: boolean; watched: boolean };
};

/** موعدٌ قادمٌ لعملٍ في قائمتك («قادم في التقويم») */
export type LoopzUpcoming = {
  key: string;
  tmdb_id: number;
  media_type: "tv" | "movie";
  title: string;
  poster_path: string | null;
  /** YYYY-MM-DD */
  date: string;
  /** «الخميس» · «Thu» */
  weekday: string;
  /** «7 يناير» · «Jan 7» */
  day_label: string;
  days_until: number;
};

export type LoopzAccountPayload = {
  stories: LoopzStory[];
  upcoming: LoopzUpcoming[];
  news: LoopzNewsRow[];
  /** كم خبراً في «أخبار قائمتي» — رقمُ الشريحة */
  mine_count: number;
};

/** لونُ نوع الخبر — حلقةُ القصّة ورقاقةُ البطاقة. المعنى ثابتٌ عبر الثيمات؛ الأخضرُ والأحمرُ من رموز الثيم (`success` · `error`) */
export type NewsTone = "success" | "error" | "warn" | "info" | "accent" | "muted" | "violet";
export function newsTone(type: string): NewsTone {
  switch (type) {
    case "renewed":
    case "returning":
    case "released":
      return "success";
    case "canceled":
      return "error";
    case "delayed":
    case "date_moved":
      return "warn";
    case "date_set":
    case "season_date":
    case "season":
    case "provider":
      return "info";
    case "theatrical":
      return "violet";
    case "ended":
      return "muted";
    default:
      return "accent";
  }
}
