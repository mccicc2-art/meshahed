import { commentViewKey, episodeReviewKey } from "./postKeys.ts";

/**
 * ====== ترشيحُ خطّ «مجتمعي» وترتيبُه — نصٌّ واحدٌ لسطحين (Phase 11-M · M0) ======
 *
 * 🔑 **كان هذا كلُّه داخل `ActivityFeed`** (D-283/D-306/D-629/D-900) — والمكوّنُ عميلُ عرضٍ
 * لا يستورده خادمُ `/api/v1/community`. **ونسخُه في التطبيق نسخةٌ ثانيةٌ تفترق عند أوّل
 * تعديلٍ في صيغة أحمد** («كل لايك ينقص من وقته نص ساعة وكل رد ساعة») — فخرج إلى النواة
 * حرفاً، والويبُ والبابُ يقرآنه (القاعدة ٦، نهجُ `homeCore` في 11-H).
 *
 * ⚠️ **لا سلوكَ جديداً هنا**: الترشيحُ والفرزان منقولان كما كانا، والتعليقُ الكاملُ لكلِّ
 * قرارٍ باقٍ عند موضعه الأوّل في `ActivityFeed.tsx` (تاريخُ الملفّ).
 * ⚠️ **وخبرٌ بلا صيغةٍ يُسقَط قبل الدخول** (`newsLine` يحتاج القاموس) — المستدعي يرشّحه.
 */

/** ما يلزم الترتيبَ من صفِّ الرأي — أضيقُ من `FeedItem` كي تُختبر النواةُ بلا `lib` */
export type FeedCommentLike = {
  person: { id: string };
  media_type: "tv" | "movie";
  tmdb_id: number;
  review: string | null;
  updated_at: string;
  likes?: number;
  /** 🆕 T790 — مراجعةُ الحلقة بصورها وحدَها كلامٌ أيضاً */
  images?: readonly unknown[];
  /** 🆕 T807 — مراجعةُ الحلقة تُعدّ ردودُها بمفتاحها (`epReplies`) لا بمفتاح مراجعة العمل لصاحبها */
  kind?: string;
  epSeason?: number | null;
  epEpisode?: number | null;
};

/** ما يلزمه من خبرِ لوبز */
export type FeedNewsLike = {
  key: string;
  media_type: "tv" | "movie";
  tmdb_id: number;
  published_at: string;
};

/** 🆕 R58 — منشورُ نقاشٍ (جذرٌ من القلم أو غرفةٌ نشطة) — `talk_feed` */
export type FeedTalkLike = {
  id: string;
  person: { id: string };
  created_at: string;
  likes: number;
  replies: number;
};

/** 🆕 T636 — `foryou`: «لك» بالشريط مخفيّاً — الأحدثُ بدفعةٍ للتفاعل (`FORYOU_BOOST_MS`) */
export type FeedSort = "smart" | "latest" | "top" | "foryou";

/**
 * ====== 🆕 T457 — تقييماتُ بلا كتابة: بطاقةٌ مجمّعةٌ لكلِّ شخصٍ في اليوم ======
 *
 * أحمد ١٩ نوفمبر («١ أ» على صورته): التقييمُ بلا نصٍّ كان يسقط من الخطّ كلُّه (الشرطُ أدناه)، وإظهارُه بطاقةً لكلِّ
 * تقييمٍ يُغرق الخطّ — فيُجمع: **صفٌّ واحدٌ لكلِّ شخصٍ تتابعه في اليوم** بملصقاتٍ صغيرةٍ ونجومها، **ولا يظهر إلّا من
 * ثلاثةٍ فأكثر** («لا يظهر اذا الشخص قيم عملين — ٣ و اكثر»). تقييمي أنا لا يُجمع (لا أخبرُ نفسي بما فعلت)، ولا تقييمُ
 * الحلقة (له صفُّه D-1503) ولا القائمة.
 */
export const RATINGS_GROUP_MIN = 3;

export type FeedRateLike = FeedCommentLike & {
  kind?: string;
  rating?: number | null;
  listId?: string | null;
  day?: string;
  /** 🆕 T833 — رأيٌ بصورٍ بلا نصّ ليس «تقييماً عارياً»: لا يُضمّ في الحزمة فتضيع صورُه */
  images?: readonly unknown[];
};

export type RatingsGroup<C extends FeedRateLike> = {
  /** `r-<person>-<day>` — مفتاحُ الرسم والفاصل */
  key: string;
  person: C["person"];
  day: string;
  /** أحدثُ تقييمٍ فيها — موضعُها في الخطّ */
  updated_at: string;
  /** الأحدثُ أوّلاً */
  items: C[];
};

export function groupBareRatings<C extends FeedRateLike>(
  comments: readonly C[],
  o: { meId: string; followingIds?: ReadonlySet<string> },
): RatingsGroup<C>[] {
  const by = new Map<string, C[]>();
  for (const c of comments) {
    if ((c.kind ?? "rate") !== "rate" || c.review?.trim() || c.images?.length || c.listId || c.rating == null) continue;
    if (!o.meId || c.person.id === o.meId || !o.followingIds?.has(c.person.id)) continue;
    const day = c.day ?? c.updated_at.slice(0, 10);
    const k = `${c.person.id}|${day}`;
    const arr = by.get(k);
    if (arr) arr.push(c);
    else by.set(k, [c]);
  }
  const out: RatingsGroup<C>[] = [];
  for (const [k, items] of by) {
    if (items.length < RATINGS_GROUP_MIN) continue;
    items.sort((a, b) => (Date.parse(b.updated_at) || 0) - (Date.parse(a.updated_at) || 0));
    const [pid, day] = k.split("|");
    out.push({ key: `r-${pid}-${day}`, person: items[0].person, day, updated_at: items[0].updated_at, items });
  }
  return out;
}

export type OrderedFeedRow<C, N, T = never, G = never> =
  | { at: number; kind: "comment"; item: C }
  | { at: number; kind: "news"; item: N }
  /* بلا `T` لا ذراعَ ثالثة — قارئٌ قديمٌ (الويب) لا يُطالَب بنوعٍ لا يصله */
  | ([T] extends [never] ? never : { at: number; kind: "talk"; item: T })
  /* 🆕 T457 — وبلا `G` لا ذراعَ للتقييمات المجمّعة — لمن طلبها وحدَه */
  | ([G] extends [never] ? never : { at: number; kind: "ratings"; item: G });

/** «كل لايك ينقص من وقته نص ساعة وكل رد ساعة» (D-283) — ⚠️ متروكٌ منذ D-1207 (لا قارئَ له) ويبقى لتاريخ D-283 */
export const FEED_LIKE_MS = 30 * 60 * 1000;
export const FEED_REPLY_MS = 60 * 60 * 1000;

/**
 * 🆕 D-1207 — **نافذةُ «الأكثر تفاعلاً»: آخرُ ٣٠ يوماً** (أحمد ٣٠ سبتمبر: «خليها موست اكتف لاخر شهر … حتى النقاش»).
 * كانت `smart` «الأحدث مع دفعةٍ لكلِّ إعجابٍ وردّ» (D-283) — صارت **عدّاً خالصاً داخل النافذة**: ما نُشر في آخر ٣٠ يوماً يُرتَّب
 * بإعجاباته وردوده (والتعادلُ بالأحدث)، وما هو أقدمُ يأتي تحته بالأحدث — **فلا يفرغ الخطّ**. وإن لم يتفاعل أحدٌ داخل النافذة كلِّها
 * فالخطُّ بالأحدث **ويُقال ذلك** (`report.quiet` ⇐ سطرٌ خافت) — لا ترتيبٌ يتطابق مع «الأحدث» فيبدو معطّلاً.
 * القيمةُ المخزّنة تبقى `smart` (الكوكي `loopz_feed_sort`) — الاسمُ على الشاشة «الأكثر تفاعلاً».
 * ⚖️ النافذةُ هنا **بتاريخ المنشور** (الإعجاباتُ مجموعٌ لا تواريخ) — وفي «النقاشات» بتاريخ التفاعل نفسِه (الهجرة ١٩٢).
 */
export const ACTIVE_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * 🆕 T636 (q90 — أحمد ٢٩ نوفمبر: «تنخلط مع الأحدث حسب الأولوية») — **«لك» بالأحدث مدفوعاً بالتفاعل**: كلُّ إعجابٍ أو ردٍّ يقدّم
 * المنشورَ ساعةً، **وسقفُ الدفعة ستُّ ساعات** — فالبارزُ يصعد فوق ما نُشر قبله بقليل ولا يحتلّ رأسَ الخطّ أيّاماً (عودةٌ محصورةٌ
 * إلى روح D-283 بسقف). الرأسُ المثبّتُ «الأبرز اليوم» (T620) سقط: الوسمُ صار بجوار وقت المنشور نفسِه.
 */
export const FORYOU_BOOST_MS = 60 * 60 * 1000;
export const FORYOU_BOOST_CAP = 6;
/**
 * 🆕 T-FRESH (أحمد ١١ ديسمبر «٨ ب» — مراجعتا سارة الجديدتان غابتا تحت مراجعتها الأقدم بإعجابين): **الجديدُ في ساعته الأولى أعلى «لك» دائماً**
 * بالأحدث، ثمّ يأخذ مكانَه بدفعة التفاعل. كانت ساعةٌ لكلّ إعجاب تُنزل منشوراً عمرُه دقيقةٌ تحت منشورٍ عمرُه ٣٩ دقيقةً عليه إعجابان —
 * فيبدو الجديدُ غائباً. «من أتابعهم» بالأحدث أصلاً فلا يمسّه هذا
 */
export const FORYOU_FRESH_MS = 60 * 60 * 1000;

export function orderCommunityFeed<
  C extends FeedCommentLike,
  N extends FeedNewsLike,
  T extends FeedTalkLike = never,
  G extends { person: { id: string }; updated_at: string } = never,
>(o: {
  comments: readonly C[];
  /** 🆕 T457 — بطاقاتُ التقييمات المجمّعة (`groupBareRatings`) — بلا تفاعلٍ فترتيبُها بالزمن بين ما لا تفاعلَ له */
  ratings?: readonly G[];
  /** 🆕 R58 — منشوراتُ النقاش (أحمد «٤ أ»: القلمُ دائماً، والغرفةُ إذا نشطت) — تُرشَّح بالدائرة كالآراء */
  talk?: readonly T[];
  /** أخبارٌ لها سطرٌ بلغة القارئ — المرشَّحةُ بـ`newsLine` سلفاً */
  news: readonly N[];
  /** فارغٌ للزائر */
  meId: string;
  followingIds?: ReadonlySet<string>;
  showStrangers: boolean;
  sort: FeedSort;
  /** ردودُ الآراء بمفتاح `commentViewKey` */
  reviewReplies?: ReadonlyMap<string, number>;
  /** 🆕 T807 — ردودُ مراجعات الحلقات بمفتاح `episodeReviewKey` */
  epReplies?: ReadonlyMap<string, number>;
  /** إعجاباتُ الأخبار بمفتاح `<media>-<tmdb>` */
  newsLikes?: Readonly<Record<string, number>>;
  /** ردودُ الأخبار بمفتاح المنشور */
  newsReplies?: ReadonlyMap<string, number>;
  /** 🆕 D-1207 — «الآن» للنافذة (الاختباراتُ تثبّته) */
  now?: number;
  /** 🆕 D-1207 — يُملأ مع `smart`: `quiet` ⇐ لا تفاعلَ في النافذة كلِّها فالخطُّ بالأحدث */
  report?: { quiet: boolean };
}): OrderedFeedRow<C, N, T, G>[] {
  /* المكتوبُ وحدَه يدخل — «شاهد» و«قيّم بلا نصّ» أحداثٌ بلا كلام؛ ومراجعةُ الحلقة بصورها وحدَها تدخل (T790 «٣أ») */
  const rows = [
    ...o.comments
      .filter((a) => a.review?.trim() || a.images?.length)
      .map((item) => ({ at: Date.parse(item.updated_at) || 0, kind: "comment" as const, item })),
    ...o.news.map((item) => ({ at: Date.parse(item.published_at) || 0, kind: "news" as const, item })),
    ...(o.talk ?? []).map((item) => ({ at: Date.parse(item.created_at) || 0, kind: "talk" as const, item })),
    ...(o.ratings ?? []).map((item) => ({ at: Date.parse(item.updated_at) || 0, kind: "ratings" as const, item })),
  ].sort((a, b) => b.at - a.at) as OrderedFeedRow<C, N, T, G>[];

  /* D-900: المفتاحُ هو الحكم — مفتوحٌ ⇒ المجتمعُ كلُّه؛ مغلقٌ ⇒ دائرتُك وحدَها.
     والزائرُ خارج الترشيح (D-629). */
  const guest = !o.meId;
  let shown =
    guest || o.showStrangers
      ? rows
      : rows.filter(
          (r) =>
            r.kind === "news" ||
            r.item.person.id === o.meId ||
            (o.followingIds?.has(r.item.person.id) ?? false),
        );

  const cKey = (c: FeedCommentLike) => commentViewKey(c.person.id, c.media_type, c.tmdb_id);
  /* 🆕 T807 (مراجعةُ الوكيل) — ردودُ مراجعة الحلقة من مفتاحها: مفتاحُ العمل كان يحسب لها ردودَ مراجعة صاحبها للمسلسل كلِّه */
  const replyHeat = (c: FeedCommentLike): number =>
    c.kind === "ep_rate"
      ? c.epSeason != null && c.epEpisode != null
        ? (o.epReplies?.get(episodeReviewKey(c.person.id, c.tmdb_id, c.epSeason, c.epEpisode)) ?? 0)
        : 0
      : (o.reviewReplies?.get(cKey(c)) ?? 0);

  /* العدُّ الخالص: إعجاباتٌ + ردود — «الأكثر تفاعلاً» للعضو و«الأفضل» للزائر يعدّان به */
  const heat = (r: OrderedFeedRow<C, N, T, G>): number =>
    r.kind === "ratings"
      ? 0
      : r.kind === "comment"
      ? (r.item.likes ?? 0) + replyHeat(r.item)
      : r.kind === "talk"
        ? r.item.likes + r.item.replies
        : (o.newsLikes?.[r.item.key] ?? 0) + (o.newsReplies?.get(r.item.key) ?? 0);

  /* 🆕 D-1207 — «الأكثر تفاعلاً»: عدٌّ داخل نافذة الشهر، والأقدمُ تحته بالأحدث (`shown` مرتّبٌ بالأحدث سلفاً) */
  if (o.sort === "smart") {
    const since = (o.now ?? Date.now()) - ACTIVE_WINDOW_MS;
    const inWin = shown.filter((r) => r.at >= since);
    const hot = inWin.some((r) => heat(r) > 0);
    if (o.report) o.report.quiet = !hot;
    if (hot) {
      const older = shown.filter((r) => r.at < since);
      shown = [...inWin.sort((a, b) => heat(b) - heat(a) || b.at - a.at), ...older];
    }
  }
  if (o.sort === "foryou") {
    const lead = (r: OrderedFeedRow<C, N, T, G>) => r.at + Math.min(FORYOU_BOOST_CAP, Math.max(0, heat(r))) * FORYOU_BOOST_MS;
    const freshSince = (o.now ?? Date.now()) - FORYOU_FRESH_MS;
    const fresh = shown.filter((r) => r.at >= freshSince).sort((a, b) => b.at - a.at);
    const rest = shown.filter((r) => r.at < freshSince).sort((a, b) => lead(b) - lead(a) || b.at - a.at);
    shown = [...fresh, ...rest];
  }
  /* «الأفضل» للزائر (D-629): عدٌّ خالصٌ والأحدثُ يفصل التعادل */
  if (o.sort === "top") {
    shown = [...shown].sort((a, b) => heat(b) - heat(a) || b.at - a.at);
  }
  return shown;
}

/** يومُ الخبر بتوقيت الرياض — «أخبارُ اليوم الواحد» يومٌ يراه القارئ لا يومُ UTC */
const riyadhDay = (iso: string) => new Date((Date.parse(iso) || 0) + 3 * 3_600_000).toISOString().slice(0, 10);

/**
 * 🆕 T683 — **أخبارُ اليوم الواحد بطاقةٌ واحدة** (أحمد ١ ديسمبر «٣ ب»): أحدثُ خبرٍ في اليوم يمثّله، والبقيّةُ في `more` بترتيبها
 * (الأحدثُ أوّلاً). المدخلُ مرتّبٌ أو لا — يُرتَّب هنا.
 */
export function groupNewsByDay<N extends { published_at: string }>(news: readonly N[], weight?: (n: N) => number): (N & { more: N[] })[] {
  const byDay = new Map<string, N[]>();
  for (const n of [...news].sort((a, b) => (Date.parse(b.published_at) || 0) - (Date.parse(a.published_at) || 0))) {
    const d = riyadhDay(n.published_at);
    const list = byDay.get(d);
    if (list) list.push(n);
    else byDay.set(d, [n]);
  }
  /* 🆕 T686 — **رأسُ اليوم أكثرُ أخباره تفاعلاً** ثمّ الأحدث (`weight`): القلبُ والعددُ وقاعدةُ الرائج على رأس البطاقة، فخبرٌ رائجٌ
     مطويٌّ تحت أحدثَ منه بلا تفاعلٍ كان يُظهر صفراً ويُعجَب بغيره (مراجعةُ آيفون). مفتاحُ الصفّ باليوم فلا يتبدّل */
  return [...byDay.values()].map((list) => {
    const best = weight ? list.reduce((b, n) => (weight(n) > weight(b) ? n : b), list[0]) : list[0];
    return { ...best, more: list.filter((n) => n !== best) };
  });
}

/**
 * 🆕 T686 — **الخبرُ الرائج** (أحمد ١ ديسمبر «١أ ٢أ»): خبرُ لوبز يظهر لغير متابعي لوبز — ولكلّ الناس، لا لأصحاب العمل في مكتبتهم
 * وحدَهم — حين يجمع ثلاثةَ إعجاباتٍ أو تعليقاً واحداً. التفاعلُ دليلُ أنّ الخبرَ يهمّ أحداً غيرَ متابعيه؛ والعددان هما ما تعرضه
 * بطاقةُ الخبر نفسُها، فلا يظهر خبرٌ «رائجٌ» وبطاقتُه تقول صفراً
 */
export const NEWS_TREND_LIKES = 3;
export const NEWS_TREND_REPLIES = 1;
export function isTrendingNews(likes: number, replies: number): boolean {
  return likes >= NEWS_TREND_LIKES || replies >= NEWS_TREND_REPLIES;
}

/**
 * 🆕 T683 — **خبرٌ من لوبز بعد كلّ `gap` منشوراتٍ للأعضاء** (أحمد «٢ أ»: خمسة). الخبرُ الذي يصل قبل أوانه ينتظر حتى تكتمل الخمسة
 * ثمّ يُدرج بترتيبه، وما لم يجد مكاناً في الصفحة لا يُرسل — يبقى في حساب لوبز. أوّلُ خبرٍ لا ينتظر: الخطُّ يبدأ بلا دَين.
 */
export function spaceNews<R extends { kind: string }>(rows: readonly R[], gap = 5): R[] {
  const out: R[] = [];
  const waiting: R[] = [];
  let since = gap;
  for (const r of rows) {
    if (r.kind === "news") {
      if (since >= gap) {
        out.push(r);
        since = 0;
      } else waiting.push(r);
      continue;
    }
    out.push(r);
    since += 1;
    if (since >= gap && waiting.length) {
      out.push(waiting.shift() as R);
      since = 0;
    }
  }
  return out;
}

/**
 * 🔑 **جردُ أنواع البطاقات** (خطّة 11-M §٧: «نوعٌ يُنسى يختفي من الخطّ بلا خطأ»).
 * `FeedKind` في `lib/data` و`LoopzNewsItem.kind` — **والاختبارُ يقارن هذه القائمة بهما
 * نصّاً**، فنوعٌ يُضاف هناك ولا يُضاف هنا يكسر `npm test` قبل أن يصل التطبيق. والتطبيقُ
 * يرسم ما لا يعرفه بطاقةً عامّةً لا يُسقطه.
 */
export const FEED_COMMENT_KINDS = ["rate", "movie", "episodes", "add", "list_review", "ep_rate"] as const;
export const FEED_NEWS_KINDS = [
  "trailer",
  "date",
  "season",
  "status",
  "season_date",
  "theatrical",
  "released",
  "chart",
  "provider",
  "report",
] as const;

/**
 * 🆕 **صفوفُ قسمٍ من لوحة «الناس»** — كانت في `PeopleLeaderboard` (D-216/D-264)؛ خرجت كي
 * يعيد البابُ القسمَ مقصوصاً كما يُرسم. «الصاعدون» بالفرق ومن لم يصعد لا يظهر؛ «الأكثر»
 * و«المميّزون» بالمجموع.
 */
export function boardRows<R extends { total: number; prevTotal: number }>(
  rows: readonly R[],
  mode: "top" | "rising" | "featured" | "veterans",
  limit: number,
): R[] {
  return mode === "rising"
    ? rows
        .map((r) => ({ r, delta: r.total - r.prevTotal }))
        .filter((x) => x.delta > 0)
        .sort((a, b) => b.delta - a.delta)
        .slice(0, limit)
        .map((x) => x.r)
    : /* 🆕 T630 (أحمد ٢٩ نوفمبر: «ترتيبهم بالأعلى»، ثمّ «١ أ») — «المميّزون» بالرقم المعروض تحت الوجه، الأكبرُ أوّلاً: ينقض ترتيبَ
         الدالّة في T608 (كان Mesh بـ٤٠ بعد Ameerh بـ٢٧). مَن يدخل القسمَ ما زال نشاطَ تسعين يوماً؛ الفرزُ مستقرٌّ فالتعادلُ بترتيبها */
      [...rows].sort((a, b) => b.total - a.total).slice(0, limit);
}
