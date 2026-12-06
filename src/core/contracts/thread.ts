import type { ReviewImage } from "@/core/reviewImages";
/**
 * ====== عقدُ «النقاش» في التطبيق — `GET /api/v1/thread` وأفعالُه (Phase 11-M · M3) ======
 *
 * 🔑 **شاشةٌ واحدةٌ لثلاثة أبواب** (خطّة §٣): غرفةُ العمل `/talk/{kind}/{id}` · منشورُ لوبز `/post/{key}` ·
 * الرأيُ `/review/{kind}/{id}/{user}` — **والرابعُ (مراجعاتُ القائمة) أصليٌّ منذ L2 في `ListScreen`**. الرأسُ يختلف،
 * والخيطُ واحد: `ThreadReplies`/`ReplyItem` في الويب بقواعدها (العمقُ ٣ في الغرفة · ردٌّ واحدٌ تحت الجذر في الباقي ·
 * القلبُ والتصويتُ للغرفة · الصورةُ والـGIF و«فيها حرق» للغرفة).
 *
 * 🔑 **الحمولةُ تصل مصوغة** (نهجُ D-1172): سطرُ النشرة وتقييمُها ومحجوبُها بلغة القارئ (`bulletinLine` · `bulletinFacts` ·
 * `bulletinSpoiler`)، والترجمةُ الدفعيّة، والصورةُ رابطاً آمناً (`https://` وحدَه) — **والتطبيقُ يرسم ولا يصوغ.**
 * **والترتيبُ وحدَه يُحسب في الطرفين** (`orderThread` في `core/threadOrder.ts`) لأنّ الردَّ المتفائلَ يُدرج قبل رحلة الخادم.
 */
import type { PersonLite } from "../people.ts";
import type { GroupTitleRef } from "./groups.ts";

export type ThreadKind = "talk" | "post" | "review";

/** سطرٌ في الخيط — `ThreadReply` الويب مصوغاً */
export type ThreadRow = {
  id: string;
  /** الكاتبُ بشاراته (`id` هنا معرّفُ الكاتب لا الردّ) */
  person: PersonLite;
  parent_id: string | null;
  body: string;
  created_at: string;
  mine: boolean;
  /** نشرةُ لوبز (D-261): السطرُ مصوغاً، و`null` لكلام البشر */
  bulletin: string | null;
  /** تقييمُ الحلقة `9.9` — يغيب على الصفر (D-219) */
  bulletin_vote: string | null;
  /** النثرُ المحجوبُ تحت النشرة بلغة القارئ */
  bulletin_spoiler: string | null;
  /** 🆕 D-1508 — اسمُ حلقة النشرة ومدّتُها مصوغةً («٥٢ د») — رأسُ غرفة الحلقة. غائبان في غير النشرة ومن خادمٍ أقدم */
  bulletin_name?: string | null;
  bulletin_runtime?: string | null;
  /** أعلن كاتبُه أنّ فيه حرقاً (D-268) */
  has_spoiler: boolean;
  /** صورةٌ مرفوعة — `https://` وحدَه (D-298) */
  image: string | null;
  /** معرّفُ Giphy لا رابط (D-362) — الرابطُ يُبنى من `gifUrl` */
  gif_id: string | null;
  /** 🆕 D-1443 — بطاقةُ عملٍ من «بحث لوبز» (الهجرة ٢٠٩) — شكلُ بطاقة القروب نفسُه؛ غائبٌ قبل الهجرة وفي غير الغرفة */
  share?: GroupTitleRef | null;
  /** ترجمتُه بلغة القارئ إن فُعّلت (D-307) */
  translated: string | null;
  likes: number;
  liked_by_me: boolean;
  score: number;
  my_vote: -1 | 0 | 1;
  /**
   * 🆕 D-1495 — **حلقةُ السطر** في نقاش الحلقات: ما كُتبت فيه المشاركة، والردُّ يرث جذرَه، والنشرةُ حلقتَها (`data.s/e`).
   * `null` ⇒ بلا حلقة (القديمُ والأفلام) فيظهر في «الكل» وحدَه. غائبٌ في غير الغرفة ومن خادمٍ أقدم.
   */
  season?: number | null;
  episode?: number | null;
  /**
   * 🆕 R56 — **مراجعةُ صفحة العمل في «عام»** (أحمد ٢١ أكتوبر: «اذا كتبت ريفيو يظهر ايضا في عام نقاش العمل · لاكن اذا كتبت ف نقاش
   * العمل لا يظهر في ريفيو»). السطرُ ليس منشوراً: `id` = `review:<صاحبها>`، والقلبُ قلبُ المراجعة، والردودُ في صفحتها
   * (`/review/…`). غائبٌ في كلِّ ما عداها ومن خادمٍ أقدم.
   */
  /** 🆕 D-1563 — `rating: null` لمراجعة شخصيّةٍ من شخصيّات لوبز AI (رأيٌ بلا درجة) */
  /** ⚠️ T502 — **لم يعد يُرسل** (المراجعاتُ خرجت من الغرفة إلى صفِّ `head.reviews`)؛ باقٍ في العقد لأن قارئيه في التطبيق والويب
   *  يتجاهلون غيابَه، ويُحذف معهم لاحقاً */
  review?: { user_id: string; rating: number | null; replies: number } | null;
};

/** 🆕 D-1495 — موسمٌ في منتقي الحلقة: رقمُه وعددُ حلقاته (TMDB؛ والموسمُ صفر «الحلقاتُ الخاصّة» خارجه) */
export type TalkSeason = { season: number; episodes: number };

/** رأسُ الصفحة — العملُ في الثلاثة (الغلافُ والملصقُ والاسمُ بلغة القارئ) وما يخصّ كلَّ باب */
/** 🆕 R58 — «النقاش العام» نوعٌ ثالثٌ للغرفة (`tmdb_id = 0`، الهجرة ٢١٩) — بلا عملٍ ولا TMDB */
export type TalkKind = "tv" | "movie" | "general";

export type ThreadWork = {
  tmdb_id: number;
  media_type: TalkKind;
  title: string;
  poster_path: string | null;
  backdrop_path: string | null;
  /** تقييمُ المجتمع (`getCommunityRating`) — `count = 0` لا يُرسم */
  community: { avg: number; count: number };
  /** 🆕 T766 — أنمي (رسومٌ متحرّكة يابانيّة، `isAnime`): رأسُ الغرفة يقول «أنمي» لا «مسلسل» (أحمد ٥ ديسمبر «٢أ»). اختياريٌّ: خادمٌ أقدم لا يرسله */
  anime?: boolean;
};

export type ThreadHead =
  | {
      kind: "talk";
      overview: string;
      watched: boolean;
      in_library: boolean;
      /** 🆕 D-1495 — مواسمُ المسلسل لمنتقي الحلقة (فارغةٌ للأفلام فلا منتقي) — غائبةٌ من خادمٍ أقدم */
      seasons?: TalkSeason[];
      /** 🆕 D-1508 — حلقاتُ المسلسل التي شاهدها القارئ (`s:e`) — تُغطّى غرفةُ ما لم يشاهده. غائبةٌ من خادمٍ أقدم */
      watched_eps?: string[];
      /**
       * 🆕 T502 — **صفُّ «المراجعات» تحت الرأس** (المراجعاتُ خرجت من الغرفة — نقضُ D-1518): عددُ المراجعات المكتوبة وأوّلُ ثلاثةِ
       * وجوهٍ بترتيب تبويبها. غائبٌ في «النقاش العام» ومن خادمٍ أقدم؛ `count = 0` لا يُرسم.
       */
      reviews?: { count: number; faces: (string | null)[] };
    }
  | {
      kind: "post";
      key: string;
      line: string;
      source: { name: string; url: string | null } | null;
      published_at: string;
      views: number;
      likes: number;
      liked_by_me: boolean;
    }
  | {
      kind: "review";
      author: PersonLite;
      rating: number | null;
      review: string | null;
      /** 🆕 T383 — مراجعةُ شخصيّةٍ AI: نصُّها الآخر (عربيٌّ لواجهةٍ إنجليزيّة أو العكس) — غائبٌ لرأي إنسان ومن خادمٍ أقدم */
      review_alt?: { text: string; lang: "ar" | "en" } | null;
      has_spoiler: boolean;
      /** 🆕 T784 — صورُ الرأي (حتى أربع) — تغيب حين لا صور */
      images?: ReviewImage[];
      updated_at: string;
      views: number;
      likes: number;
      liked_by_me: boolean;
      mine: boolean;
      /** 🆕 T807 — مراجعةُ حلقة: موسمُها وحلقتُها (وعنوانُها إن عُرف) — غائبٌ لمراجعة العمل ومن خادمٍ أقدم */
      episode?: { season: number; episode: number; title: string | null } | null;
    };

export type ThreadPayload = {
  /** `me` = اسمي وصورتي لسطر الردّ المتفائل قبل أن يعود الخادمُ بصاحبه (`getMyProfileLite`) */
  viewer: { signed_in: boolean; me_id: string | null; me: { name: string; avatar: string | null } | null };
  work: ThreadWork;
  head: ThreadHead;
  rows: ThreadRow[];
  /** غرفةٌ متداخلةٌ بعمق ٣ (`talk`) أم ردٌّ تحت جذرٍ واحد */
  nested: boolean;
  /** القلوبُ والأصواتُ للغرفة وحدَها (`likes`/`votes` في الويب) */
  has_likes: boolean;
  has_votes: boolean;
  /** الرابطُ العامُّ للمشاركة — الويبُ صاحبُه (D-221) */
  share_path: string;
  /**
   * 🆕 T504 — **أسماءُ `@` المكتوبة في الصفحة وهي حساباتٌ قائمة** (بالحروف الصغيرة) — تُرسم روابطَ إلى ملفّاتها ولو لم يكتب
   * أصحابُها هنا. غائبٌ حين لا ذكرَ، ومن خادمٍ أقدم (فتبقى أسماءُ المشاركين وحدَها كما كانت).
   */
  mentioned?: string[];
};

/** الهدفُ الذي يُكتب عليه — `ReplyTarget` الويب بلا المراجعة القائمة (أصليّةٌ في `ListScreen`) */
export type ThreadTarget =
  | { kind: "talk"; tmdb_id: number; media_type: TalkKind }
  | { kind: "post"; key: string }
  /* 🆕 T807 — `season`/`episode` معاً: مراجعةُ حلقةٍ لا مراجعةُ العمل (جدولا الهجرة ٣٠٤) */
  | { kind: "review"; user_id: string; tmdb_id: number; media_type: "tv" | "movie"; season?: number; episode?: number };

/** `POST /api/v1/thread/reply` */
export type ThreadReplyBody = {
  target: ThreadTarget;
  body: string;
  parent_id?: string | null;
  /** للغرفة وحدَها — والخادمُ يُسقطها لغيرها */
  has_spoiler?: boolean;
  image_url?: string | null;
  gif_id?: string | null;
  /** 🆕 D-1443 — عملٌ من «بحث لوبز» (للغرفة وحدَها، ولا يجتمع مع صورةٍ أو GIF) */
  share?: GroupTitleRef | null;
  /** 🆕 D-1495 — الحلقةُ المختارةُ حين كُتبت المشاركة (مشاركةٌ جديدةٌ في غرفة مسلسل وحدَها؛ «الكل» ⇒ بلا حلقة) */
  season?: number | null;
  episode?: number | null;
  /** 🆕 R58 — `pen`: جذرٌ كُتب من «بوست جديد» فيظهر في الأنشطة (أحمد «٤ أ»)؛ ومع حلقةٍ تُعلَّم مشاهدتُها وما قبلها */
  via?: "pen" | null;
};
/** والكاتبُ كما يُرسم (`replyAuthor`) — يستبدل السطرَ المتفائلَ بصاحبه الحقيقيّ (D-241) */
export type ThreadReplyResult = {
  reply_id: string;
  created_at: string;
  author: { nickname: string | null; username: string | null; avatar_url: string | null; hide_name: boolean };
} | null;

/** `POST /api/v1/thread/delete` · `/report` — ردّي أو ردٌّ يُبلَّغ عنه؛ و`what: "review"` بلاغٌ على الرأي نفسِه */
export type ThreadRowBody = { target: ThreadTarget; reply_id: string };
export type ThreadReportBody = { target: ThreadTarget; reply_id?: string; what?: "reply" | "review" };

/** `POST /api/v1/thread/like` · `/vote` — منشوراتُ الغرفة وحدَها */
/**
 * 🆕 T509 — `scope`: أيُّ جدولٍ يُقصد — مشاركةُ الغرفة (غائبٌ = `talk` كما كان، فالإصداراتُ القديمةُ لا تنكسر) أو ردٌّ تحت تعليق
 * (`review`) أو تحت خبر (`news`)، الهجرة ٢٥٩. والمعرّفُ معرّفُ السطر في الخيط أيّاً كان جدولُه.
 */
export type ThreadLikeBody = { post_id: string; on: boolean; scope?: "talk" | "review" | "news" };
export type ThreadVoteBody = { post_id: string; vote: -1 | 0 | 1; tmdb_id: number; media_type: TalkKind };

/** `POST /api/v1/thread/image` (multipart) — رابطُ الصورة العامّ من مخزننا (نمطُ `Composer`) */
export type ThreadImagePayload = { url: string };

/** `GET /api/v1/gif?q=&offset=` — معرّفاتٌ لا روابط (D-362)، والتطبيقُ يبني `webp` من القالب */
export type GifHitLite = { id: string; ratio: number; alt: string };
export type GifPayload = { hits: GifHitLite[]; next: number | null };
