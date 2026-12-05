import {
  getMyRating,
  getMyReviewImages,
  getTitleLoopzNews,
  getTitleReplies,
  getTitleReviews,
  getTitleThread,
} from "@/lib/data";
import { getDict, type Locale } from "@/core/i18n";
import { bulletinLine } from "@/core/bulletinLine";
import { newsLine, newsSource } from "@/core/newsLine";
import { RatingBox } from "./RatingBox";
import { getTv } from "@/lib/tmdb";
import { airedPerSeason } from "@/core/progress";
import { compareReviews, type RankedReview } from "@/core/reviewOrder";
import { TitleReviewRow } from "./TitleReviewRow";
import { TitleCommunityFeed, type FeedItem } from "./TitleCommunityFeed";
import { TitleJoinCard } from "./TitleJoinCard";
import { TitleRatedRow } from "./TitleRatedRow";
import { TitleNewsRow } from "./TitleNewsRow";

/**
 * **تبويبُ المجتمع — بيتٌ واحدٌ للأخبار والنقاش والآراء** (D-398، طلبُ
 * أحمد بأربع صور: «اجمع الأخبار والنقاش والراوي في مكان واحد وصممه مثل
 * الصورة»).
 *
 * ================= ما دُمج، وما نُقض باسمه =================
 *
 * **ثلاثةُ تبويباتٍ صارت واحداً**: «الأخبار» (D-300) و«التعليقات»
 * و«المجتمع» (D-191). **والحجّةُ أن الثلاثةَ جوابُ سؤالٍ واحد** — «ما
 * الذي يُقال عن هذا العمل؟» — **وسؤالٌ واحدٌ لا يُجاب في ثلاثة أمكنة**
 * (قاعدة ٦).
 *
 * ⚠️ **ونقضُ D-191 يُقال باسمه**: كان تبويبُ «المجتمع» يفتح **غرفةَ
 * العمل** (`title_rooms` — دردشةُ `CommunityRoom`)، **وصارت النقاشاتُ
 * هنا هي خيطُ `‎/talk` (`title_posts`)**. **ولم يكن للعمل حديثان، كان
 * له سطحان لحديثٍ واحد**: أحدُهما (`‎/talk`) شجرةٌ بالأصوات والإعجابات
 * والحجب والصور وتصلُه نشراتُنا (D-257/D-261/D-289/D-305)، والآخرُ دردشةٌ
 * وُلدت بـ`pg_cron`. **فبقي الأغنى، والغرفةُ تبقى في «المجتمع» حيث
 * الغرفُ تُتصفَّح** — **ولم يُحذف منها شيء، نُقل بابُها.**
 *
 * ================= وكلفتُه تُقال =================
 *
 * **ستُّ قراءاتٍ في دفعةٍ واحدة** بدل خمسٍ كانت موزّعةً على ثلاثة
 * تبويبات (`title_room_of` + قراءةُ الغرفة سقطتا، و`title_thread` حلّت
 * محلَّهما) — **فالحسابُ متعادلٌ تقريباً**، **والمكسبُ أن رزمةَ
 * `CommunityRoom` العميلة لم تعد تُحمَّل مع كلِّ صفحةِ عمل.**
 *
 * 🔴 **والنقاشاتُ خرجت من الخطّ** (D-407، نصُّ أحمد: «النقاشات مو لازم
 * تكون هنا في الكوميونتي، يكفي الصندوق اللي فوق اللي يوصل لها»).
 * **وحجّتُه أقوى من حجّةِ الجمع**: مشاركةُ الغرفة **نصفُ حوارٍ لا يُقرأ
 * خارج سياقه** — ردٌّ على ردٍّ على سؤال — **وسطرٌ منها في قائمةِ آراءٍ
 * يبدو كلاماً بلا رأس.** **والغرفةُ لها بابٌ في البطاقة فوق**، وهو
 * البابُ الوحيد. **فالخطُّ صار: آراءُ الناس ونشراتُنا** — **وكلاهما
 * يُقرأ وحدَه.**
 *
 * ⚠️ **ونشراتُ Loopz داخل الخيط أخبارٌ لا نقاشات** (`kind !== null`):
 * **تدخل رقاقةَ الأخبار لا رقاقةَ النقاشات** (D-400، حكمُ أحمد: «نشرات
 * لوبز تدخل مع المراجعة») — **فالخبرُ خبرٌ من أيِّ بابٍ وصل**، **وردودُ
 * الغرفة عليه تُعدُّ على صفّه** فلا يضيع أنه صار حواراً.
 */
export async function TitleCommunityTab({
  tmdbId,
  mediaType,
  title,
  posterPath,
  backdropPath,
  locale,
  ratingLocked = false,
}: {
  tmdbId: number;
  mediaType: "tv" | "movie";
  /** يُكتب مع التقييم عند الحفظ (D-048: العنوان يُخزَّن مع الصفّ) */
  title: string;
  posterPath: string | null;
  backdropPath?: string | null;
  locale: Locale;
  /** 🆕 T474 — فيلمٌ لم يُعرض: صندوقُ الرأي يقول متى يُفتح بدل النجوم */
  ratingLocked?: boolean;
}) {
  /* **الخمسُ معاً**: لا شيء منها يعتمد على الآخر، **والتسلسلُ كان يضيف
     رحلةً لكلِّ واحدة** (D-071). */
  const [myRating, reviews, replies, thread, news, tvForSeasons, myImages] = await Promise.all([
    getMyRating(tmdbId, mediaType),
    getTitleReviews(tmdbId, mediaType),
    getTitleReplies(tmdbId, mediaType),
    getTitleThread(tmdbId, mediaType).catch(() => []),
    getTitleLoopzNews(tmdbId, mediaType).catch(() => []),
    /* 🆕 T784 — مواسمُ المسلسل المبثوثة لصور حلقاته في منتقي صور الرأي (`getTv` مخبّأةٌ — الصفحةُ طلبتها قبلنا) */
    mediaType === "tv" ? getTv(tmdbId).catch(() => null) : Promise.resolve(null),
    getMyReviewImages(tmdbId, mediaType),
  ]);
  const seasons = tvForSeasons ? [...airedPerSeason(tvForSeasons).entries()].filter(([n, c]) => n > 0 && c > 0).map(([n]) => n).sort((a, b) => a - b) : [];

  /* عدُّ ردود كلِّ رأيٍ مرّةً واحدة — **ولو بحث كلُّ صفٍّ في المصفوفة
     كلِّها صار العملُ حاصلَ ضرب** (حارسُ `TalkThread` نفسُه) */
  const replyCounts = new Map<string, number>();
  for (const r of replies)
    replyCounts.set(r.reviewUserId, (replyCounts.get(r.reviewUserId) ?? 0) + 1);

  /* **وردودُ الغرفة تُعدُّ نزولاً لا مباشرةً**: عمقُها ثلاثةٌ (الهجرة
     ٦٢)، **وردُّ الردِّ ردٌّ على المشاركة** في عين قارئها. خريطةُ
     الأبناء تُبنى مرّةً، ثم مرورٌ واحدٌ لكلِّ جذر. */
  const kids = new Map<string, string[]>();
  for (const p of thread) {
    if (!p.parentId) continue;
    const list = kids.get(p.parentId);
    if (list) list.push(p.postId);
    else kids.set(p.parentId, [p.postId]);
  }
  const descendants = (rootId: string) => {
    let n = 0;
    const stack = [...(kids.get(rootId) ?? [])];
    while (stack.length) {
      const id = stack.pop()!;
      n++;
      const more = kids.get(id);
      if (more) stack.push(...more);
    }
    return n;
  };

  const talkHref = `/talk/${mediaType}/${tmdbId}`;
  /* **صيغةُ الجملة تُقرأ مرّةً هنا** — الصفُّ يرسم ولا يركّب */
  const t = getDict(locale);

  /* **الرأيُ يظهر إن كان مكتوباً أو إن كان له ردود** — حارسُ `TalkThread`
     نفسُه: **تقييمٌ بلا كلامٍ رقمٌ لا صفّ**، وقد أُخذ متوسّطُه في
     البطاقة فوق. */
  /** **مفتاحُ الفرز يعيش هنا وحدَه** — الخطُّ يعرض ولا يرتّب */
  type Dated = FeedItem & { at: string; rank?: RankedReview };

  const items: Dated[] = [
    ...reviews
      /* 🆕 T784 — رأيٌ بصورٍ بلا نصٍّ صفٌّ أيضاً */
      .filter((r) => r.review?.trim() || r.images?.length || replyCounts.has(r.id))
      .map((r) => ({
        /* 🆕 D-1563 — مراجعةُ شخصيّةٍ AI صنفٌ في الخطّ له رقاقتُه («شخصيات لوبز») — والصفُّ نفسُه يرسمها */
        kind: r.persona ? ("persona" as const) : ("review" as const),
        at: r.updated_at,
        rank: { mine: r.isMine, ai: !!r.persona, likes: r.likes, at: r.updated_at },
        node: (
          <TitleReviewRow
            key={`review-${r.id}`}
            r={r}
            count={replyCounts.get(r.id) ?? 0}
            tmdbId={tmdbId}
            mediaType={mediaType}
            locale={locale}
            signedIn
          />
        ),
      })),
    /* 🆕 T532 — **ومن قيّم بلا كتابةٍ صفٌّ في الخطّ** (أحمد «أ»): كانت بطاقةً فوقه (D-538)، والآن مع المراجعات ورقاقةُ «التقييمات»
       تفصلها. غيري وحدَه — تقييمي في صندوقي أعلاه — والشخصيّاتُ لا درجةَ لها */
    ...reviews
      .filter((r): r is typeof r & { rating: number } => r.rating != null && !r.persona && !r.isMine && !r.review?.trim() && !r.images?.length && !replyCounts.has(r.id))
      .map((r) => ({
        kind: "rating" as const,
        at: r.updated_at,
        node: <TitleRatedRow key={`rated-${r.id}`} r={r} locale={locale} />,
      })),
    /* **نشرةُ الغرفة خبرٌ أيضاً** (D-400): صفٌّ في `title_posts` بـ`kind`،
       **جملتُه من `bulletinLine` ووجهتُه الغرفةُ نفسُها** — وردودُه
       تُعدُّ عليه كما تُعدُّ على أيّ مشاركة. **وبلا صيغةٍ يسقط الصفّ**
       (D-179). */
    ...thread
      .filter((p) => !p.parentId && p.kind)
      .map((p) => ({ p, line: bulletinLine(p.kind, p.data, t, locale) }))
      .filter((x): x is { p: (typeof thread)[number]; line: string } => !!x.line)
      .map(({ p, line }) => ({
        kind: "news" as const,
        at: p.createdAt,
        node: (
          <TitleNewsRow
            key={`bulletin-${p.postId}`}
            line={line}
            at={p.createdAt}
            href={talkHref}
            replies={descendants(p.postId)}
            locale={locale}
          />
        ),
      })),
    /* **ونشرتُنا المولَّدة** (`loopz_news`) — **جملتُها `newsLine`
       ووجهتُها `‎/post/[key]`**. */
    ...news
      .map((n) => ({ n, line: newsLine(n, t, locale) }))
      .filter((x): x is { n: (typeof news)[number]; line: string } => !!x.line)
      .map(({ n, line }) => ({
        kind: "news" as const,
        at: n.published_at,
        node: (
          <TitleNewsRow
            key={`news-${n.key}`}
            line={line}
            at={n.published_at}
            href={`/post/${encodeURIComponent(n.key)}`}
            source={newsSource(n)?.name ?? null}
            locale={locale}
          />
        ),
      })),
  ]
    /* 🆕 D-1567 — **المراجعاتُ أوّلاً بترتيبها** (`compareReviews`: مراجعتي · الأعضاءُ بالإعجاب · شخصيّاتُ لوبز تحتهم — القاعدةُ
       نفسُها في التطبيق)، **ثمّ النشراتُ والأخبارُ الأحدثُ أوّلاً** كما كانت. والمقارنةُ نصّيةٌ لا زمنيّة: الطوابعُ ISO من الخادم
       نفسِه، فترتيبُ حروفها هو ترتيبُ زمنها. */
    /* 🆕 T532 — ثمّ التقييماتُ بلا كتابةٍ الأحدثُ أوّلاً، ثمّ النشراتُ والأخبار */
    .sort((a: Dated, b: Dated) => {
      if (a.rank && b.rank) return compareReviews(a.rank, b.rank);
      if (a.rank || b.rank) return a.rank ? -1 : 1;
      const ra = a.kind === "rating" ? 0 : 1;
      const rb = b.kind === "rating" ? 0 : 1;
      if (ra !== rb) return ra - rb;
      return a.at < b.at ? 1 : a.at > b.at ? -1 : 0;
    });

  return (
    <div>
      <TitleJoinCard
        talkHref={talkHref}
        title={title}
        locale={locale}
        composer={
          <RatingBox
            variant="review"
            tmdbId={tmdbId}
            mediaType={mediaType}
            title={title}
            posterPath={posterPath}
            backdropPath={backdropPath}
            locale={locale}
            initialRating={myRating?.rating ?? null}
            initialReview={myRating?.review ?? null}
            initialHasSpoiler={Boolean(myRating?.has_spoiler)}
            images={{ initial: myImages, seasons }}
            lockedNote={ratingLocked ? t.rateOpensOnRelease : undefined}
          />
        }
      />

      {/* 🆕 T532 — بطاقةُ «من قيّم» (D-538) غادرت: صفوفُها صارت في الخطّ نفسِه برقاقة «التقييمات» (أحمد «أ») */}
      <TitleCommunityFeed items={items} locale={locale} />
    </div>
  );
}
