import Link from "next/link";
import { getDict, type Locale } from "@/core/i18n";
import { timeAgoShort } from "@/core/when";
import { LOOPZ_ID, LOOPZ_USERNAME, LOOPZ_PERSON } from "@/core/loopz";
import {
  displayNameOf,
  listReviewKey,
  type FeedItem,
  type LoopzNewsItem,
  type ListReviewSocial,
  type TalkFeedPost,
} from "@/lib/data";
import { newsLine, newsSource } from "@/core/newsLine";
import { commentViewKey, episodeReviewKey, newsViewKey } from "@/core/postKeys";
import { orderCommunityFeed, groupBareRatings, type RatingsGroup } from "@/core/communityFeed";
import { curatedName } from "@/core/universes";
import { profileHref } from "@/core/people";
import { backdropUrl } from "@/core/media";
import { AccountBadges } from "./AccountIdentity";
import { Avatar } from "./Avatar";
import { Icon } from "./Icon";
import { QuietHint } from "./QuietHint";
import { LikeButton } from "./LikeButton";
import { PosterCard } from "./PosterCard";
import type { LibState, TitleState } from "@/lib/libState";
import { ShareTitleButton } from "./ShareTitleButton";
import { ProfileMenu } from "./ProfileMenu";
import { RowComment } from "./RowComment";
import { FeedReviewText } from "./FeedReviewText";
import { ReviewImageCarousel } from "./ReviewImages";
import { NewsComment } from "./NewsComment";
import { PostViews } from "./PostViews";
import { actionTailItem } from "./ui/controls";
import { FeedTalkRow } from "./FeedTalkRow";
import { FeedFreshMark, FeedFreshSeen } from "./FeedFresh";

/**
 * **تبويب «النشاط»** — التعليقاتُ وأخبارُنا في خطٍّ واحدٍ مرتَّبٍ بالزمن
 * (طلبُ أحمد: «اكتيفتي هو تعليقات وأخبارنا البسيطة… الأخبار تُدمج معه»).
 *
 * **وهو نقضٌ صريحٌ لجزءٍ من D-219** — كانت «تعليقات» و«خبر» تبويبين
 * منفصلين — **ونقضُ صاحب القرار قرارَه ليس تناقضاً**: التبويبان كانا
 * يقتسمان قارئاً واحداً ومحتوًى شحيحاً، **وخطّان رفيعان يجعلان كليهما
 * يبدو ميّتاً** (نفسُ حجّة رقاقتَي النطاق في D-187).
 *
 * ================= هندسةُ الصفّ (D-223/D-224) =================
 *
 * **ثلاثةُ أعمدةٍ للنوعين معاً** — عائلةُ صفٍّ واحدة:
 *
 * ```
 * [الوجه ٤٤]  اسمٌ ★تقييمُه          ← ثابتٌ في القمّة
 *             النصُّ / جملةُ الخبر      [ملصقٌ ٨٤×١٢٦]
 *             «بحسب X»                 الاسمُ داخله
 *             متى · ❤ · تعليق · 🔖   ← ثابتٌ في القاع
 * ```
 *
 * **والهويّةُ في البداية والملصقُ في النهاية** — لا «يمين» و«يسار»
 * (D-216): بالعربية ينقلب الصفُّ من نفسه.
 *
 * **١ · الاسمُ في القمّة والذيلُ في القاع، ثابتين** (بلاغُ أحمد: «مرّةً
 * الاسمُ فوق ومرّةً نازل وهذا يشوّه المنظر»). **وهذا نقضٌ لتوسيطٍ شحنتُه
 * قبله بساعة** — كنتُ وزّعتُ الفراغ على الطرفين ليبدو الصفُّ متوازناً،
 * **فصار موضعُ الاسم يتبع طولَ التعليق**: سطرٌ واحدٌ يُنزله وثلاثةٌ
 * ترفعه. **والقائمةُ تُقرأ بالمَسح لا بالصفّ الواحد** — وعمودٌ لا يستقرّ
 * فيه شيء يُتعب العين أكثر مما يريحها توازنُ صفٍّ منفرد.
 * **والقاعدة: في قائمةٍ، ثباتُ المِرساة يغلب توازنَ العنصر.**
 *
 * **٢ · اسمُ العمل داخل ملصقه لا فوق النصّ** (طلبُ أحمد). **والمكسبُ
 * سطرٌ كامل يُستردّ**: كان الصفُّ يحمل الاسمَ مرّتين — مكتوباً وفي
 * الصورة. **ولا بطاقةَ ثانية تُخترع لذلك:** `PosterCard` هي التي تكتب
 * الاسم على حجابٍ متدرّج في ثمانية أسطحٍ أخرى.
 *
 * **٣ · ★ بجانب الاسم لا بجانب العنوان.** كان بجوار اسم العمل **فيُقرأ
 * تقييمَ العمل**، وهو تقييمُ صاحبِ التعليق وحده — **ورقمٌ يُقرأ خطأً أسوأ
 * من لا رقم** (D-134). وموضعُه بعد الاسم يقول الجملة كاملة: «فلانٌ أعطاه
 * ٩». **ولا مقامَ له لأنه ليس متوسّطاً** (D-216 تخصّ المتوسّطات).
 *
 * **٤ · الذيلُ: متى · إعجاب · تعليق · حفظ** (ترتيبُ أحمد نصّاً).
 * **ولا قلبَ مع الإعجاب** — سألتُ لأن «عائلةَ تفاعلٍ ثانية» مرفوضة،
 * **وحكمُ أحمد: «صادق، اللايك يكفي حالياً بدون قلب»**.
 *
 * **٥ · ولا «نوع» في الذيل** (طلبُ أحمد: «Series أو Movie تدخل في نفس
 * محتوى الخبر لا تكون لحالها»). **وهو صحيح:** جملةُ الخبر تقولها أصلاً
 * («موسم ٢»، «في الصالات») — **وكلمةٌ تكرّر ما قرأه القارئ للتوّ ضجيج.**
 *
 * ================= ما لم يُنقض =================
 *
 * **خطٌّ فاصل لا إطار** (D-220، حكمُ أحمد) · **💬 بلا رقم** (عددُ الردود
 * لا نملكه لكلِّ تعليق) · **ولا علامةَ حفظٍ للتعليق** — المِرجَعيةُ هنا
 * تحفظ **العمل** لا الكلام، و«حفظُ تعليق» فعلٌ غيرُ مبنيّ (D-217).
 */

/** صفٌّ في الخطّ: تعليقُ إنسانٍ أو خبرٌ من عندنا — **والزمنُ يرتّبهما معاً** */
type TalkRowItem = TalkFeedPost & { created_at: string };
type Row =
  | { at: number; kind: "comment"; item: FeedItem }
  | { at: number; kind: "news"; item: LoopzNewsItem }
  | { at: number; kind: "talk"; item: TalkRowItem }
  /* 🆕 T457 — بطاقةُ «التقييمات بلا كتابة»: متابَعٌ واحدٌ ويومٌ واحد، ثلاثةُ تقييماتٍ فأكثر */
  | { at: number; kind: "ratings"; item: RatingsGroup<FeedItem> };

/**
 * ارتفاعُ الصفّ = ارتفاعُ الملصق: عرضٌ ثابت ونسبة `2:3` (٩٢ × ١٣٨).
 *
 * **رحلةُ رقمين تُقال لأنها تشرح القاعدة:** ٨٤ ← ٧٢ ← ٩٢. ضُيِّق أوّلاً
 * لأن الصفَّ كان يبدو فارغاً، **ثم وُسِّع لمّا صار النصُّ يمرّ تحت الوجه
 * بعرض العمود كلِّه** (D-228) فامتلأ الصفُّ من نفسه.
 * **والقاعدة: مقاسُ الملصق يتبع كثافةَ الصفّ لا ذوقاً في المقاس** —
 * وكلُّ تغييرٍ في تدفّق النصّ يعيد فتح السؤال.
 */
const POSTER_W = "w-[92px]";
const ROW_MIN_H = "min-h-[138px]";

/** إعجاباتُ خبرِنا — عددٌ لكلّ عمل، وما أعجبتُ به أنا (`post_reactions`) */
export type PostLikes = { counts: Record<string, number>; mine: ReadonlySet<string> };

/* ⚠️ **وسقط نوعُ الفرز كلُّه — الخطُّ زمنٌ خالصٌ لا غير** (D-280، طلبُ
   أحمد «أحتاج أتخلّص من الفلاتر الثلاث»).
   **والحجّةُ بالرقم في `app/people/page.tsx`**: «لك» كانت تطرح صفّين من
   أربعةٍ وأربعين وتكلّف ٥٤px من الرأس اللاصق في كلِّ تمريرة.
   **وبقي `showStrangers` وحدَه** (D-255) — مفتاحٌ في الإعدادات لا رقاقة. */

export function ActivityFeed({
  comments,
  talk,
  fresh = null,
  news,
  meId,
  followed = new Set<string>(),
  libState,
  postLikes,
  views,
  followingIds,
  showStrangers = true,
  showRatings = true,
  sort = "smart",
  translations,
  newsReplies,
  reviewReplies,
  epSocial,
  listSocial,
  emptyText,
  locale,
  limit,
  moreHref,
}: {
  comments: FeedItem[];
  /** 🆕 R255 — منشوراتُ النقاش (جذورُ القلم والغرفُ النشطة) — كانت للتطبيق وحدَه (R58)، والآن في خطّ الويب بالترتيب نفسِه */
  talk?: TalkFeedPost[];
  /** 🆕 R255 — فاصلُ «↑ N منشورات جديدة» (D-1613b) — مفتاحُ الشريحة، وغيابُه لا فاصل: «الأحدث» وحدَه للعضو، والصفحةُ تقرّره */
  fresh?: string | null;
  /** أخبارُنا — **تُمرَّر فارغةً في نطاق «من أتابع»**، انظر الصفحة */
  news: LoopzNewsItem[];
  /** لتمييز تعليقي: مراجعتُك تعرض العدد بلا زرّ إعجاب */
  meId: string;
  /**
   * مفاتيحُ `"<media>-<tmdb>"` لما في مكتبة القارئ — حالةُ المِرجَعية.
   *
   * **اختياريٌّ لأن المكوّن يُشحن قبل مستهلكه** (D-028)، **والغيابُ يُظهر
   * «احفظ» لا «محفوظ»** — وهو الاتجاه الآمن: أوّلُ لمسةٍ تُصلحه بـ`upsert`.
   */
  followed?: ReadonlySet<string>;
  /**
   * 🆕 **حالةُ مكتبتك للأعمال المعروضة** (D-850) — **`getLibState`
   * نفسُها التي تقرؤها ستّةُ أسطحٍ أخرى** (D-322)، **لا مجموعةٌ ثانية.**
   * ⚠️ **واختياريّةٌ**: **غيابُها يُبقي `followed` وحدَها** — سماويٌّ
   * كما كان — **فمستدعٍ لم يلحق لا ينكسر** (D-152).
   */
  libState?: LibState;
  /** إعجاباتُ الأخبار — تُقرأ في الصفحة بنداءٍ واحدٍ للقائمة كلِّها */
  postLikes?: PostLikes;
  /**
   * **كم شخصاً رأى كلَّ منشور** — بمفتاح `postKeys`، نداءٌ واحد للخطّ (D-237).
   *
   * ⚠️ **وكان `stats.watchers` فسقط**: ذاك «كم شاهد **العمل**»، فيظهر
   * الرقمُ نفسُه تحت كلِّ صفٍّ يتكلّم عن «Se7en» — **رقمٌ لا يخصّ الصفَّ
   * الذي تحته أسوأ من لا رقم** (D-134، وبلاغُ أحمد نصّاً).
   */
  views?: Map<string, number>;
  /** مَن أتابعهم — لصفّ المتابعة في قائمة النقاط (نداءٌ واحدٌ مخزَّن) */
  followingIds?: ReadonlySet<string>;
  /**
   * **هل يُعرض كلامُ من لا تتابعهم؟** (D-255، طلبُ أحمد) — **يُرشِّح
   * «الأحدث» و«الأكثر تفاعلاً» وحدهما**: «لك» تُرشّح أصلاً بأوسع منه.
   * **وافتراضُه `true`** لأن افتراضَ أي تفضيلٍ جديد هو السلوكُ القائم
   * (D-152)، **ولأن مكوّناً يسبق مستهلكَه يأخذ حقلاً اختيارياً** (D-028).
   */
  showStrangers?: boolean;
  /** 🆕 T457 — **بطاقاتُ «التقييمات بلا كتابة»** — مفتاحٌ في أدوات النشاط، مفعّلٌ افتراضاً (أحمد) */
  showRatings?: boolean;
  /**
   * 🆕 **ترتيبُ الخطّ** (D-306، طلبُ أحمد: «الترتيب بآخر منشور أو ترتيب
   * ذكي مثل الحالي»). **و«آخر منشور» تخطٍّ للساعة المصحَّحة لا صيغةٌ
   * ثانية**: الصفوفُ مرتّبةٌ بالزمن أصلاً عند بنائها.
   */
  /* 🆕 و«الأفضل» (`top`) وجهُ الزائر وحدَه (D-629) — لا خيارَ ثالثاً
     في ورقة العضو: الصفحةُ تمرّره ولا أحدَ ينتقيه */
  sort?: "smart" | "latest" | "top";
  /** 🆕 **ترجماتُ المراجعات بلغة القارئ** (D-307) — بمفتاح `commentViewKey` */
  translations?: Record<string, string>;
  /** ردودُ نشراتنا — بمفتاح المنشور، نداءٌ واحد للخطّ كلِّه (D-236) */
  newsReplies?: Map<string, number>;
  /**
   * 🆕 **ردودُ آراءِ الناس** (D-289، الهجرة ٨٩) — **النصفُ الذي كان
   * معلَّقاً في D-283.** مفتاحُها `commentViewKey`.
   */
  reviewReplies?: Map<string, number>;
  /** 🆕 T811 — قلوبُ مراجعات الحلقات وردودُها بمفتاح `episodeReviewKey` (الهجرة ٣٠٤) — غيابُها ذيلُ المشاركة وحدَه كما كان */
  epSocial?: Map<string, { likes: number; liked: boolean; replies: number }>;
  /**
   * 🆕 **قلوبُ آراء القوائم وعددُ ردودها** (D-370، الهجرة ١١٣) —
   * بمفتاح `listId|userId` من `listReviewKey`.
   *
   * **واختياريّةٌ لأن غيابَها يعني «لا قلوبَ بعد» لا «تعذّرت القراءة»**
   * (D-028/D-063): القارئُ يُرجع خريطةً فارغةً عند الفشل، **فيُرسم
   * الذيلُ بصفرٍ ويبقى الخطُّ مقروءاً.**
   */
  listSocial?: Map<string, ListReviewSocial>;
  /** **وفراغُ «الكل» غيرُ فراغ «من أتابع»** — الصفحةُ تملك النطاق فتملك جملته */
  emptyText: string;
  locale: Locale;
  /**
   * 🆕 **سقفُ الرسم الخادميّ** (D-884 · `LOOPZ-AUD-0069`): الخطُّ كان
   * يُرسم كاملاً (٦٥ صفّاً للزائر ≈ 455 KB markup + مثلُها في حمولة RSC)
   * فصارت وثيقةُ `/people` مليون بايتٍ مفكوكةً. **السقفُ بعد الترشيح
   * والفرز لا قبلهما** — فالصفوفُ الأولى هي نفسُها التي كانت تتصدّر،
   * **ولا يتغيّر ترتيبٌ ولا ترشيح**. ⚠️ **واختياريّ**: غيابُه يرسم الكلَّ
   * كما كان — **فورقةُ العضو وكلُّ مستدعٍ لم يلحق لا ينكسر** (D-152).
   */
  limit?: number;
  /**
   * رابطُ «المزيد» حين يُقصّ الخطُّ — **الحالةُ في الرابط لا في عميل**
   * (D-051/D-054 · نفسُ نحو `?tab=`): يفتح الصفحةَ نفسَها بلا سقف،
   * فالرجوعُ والمشاركةُ يحفظان ما رآه القارئ، **ولا جزيرةَ ولا إجراءَ
   * خادمٍ يعيد بناءَ الخطّ بصفٍّ ثانٍ من النداءات.**
   */
  moreHref?: string | null;
}) {
  const t = getDict(locale);

  /* 🆕 **الترشيحُ والترتيبُ في `core/communityFeed.ts`** (Phase 11-M · M0): خرجا من هنا
     حرفاً كي يقرأهما `/api/v1/community` — صيغةُ أحمد (D-283) ومفتاحُ الغرباء (D-900)
     وترتيبا D-306/D-629 نصٌّ واحدٌ لسطحين. **وحججُها الكاملةُ في تاريخ هذا الملفّ.**
     وخبرٌ بلا صيغةٍ يسقط هنا لا عند الرسم (D-181) — `newsLine` يحتاج القاموس. */
  /* 🆕 D-1207 — «الأكثر تفاعلاً» يقول إن كان شهرُه صامتاً (فالخطُّ بالأحدث) */
  const report = { quiet: false };
  /* 🆕 R255 — منشوراتُ النقاش في خطّ الويب أيضاً (كانت للتطبيق وحدَه منذ R58) — الترتيبُ والترشيحُ نفسُهما */
  /* 🆕 T811 — ترتيبُ «الأكثر تفاعلاً» يقرأ قلوبَ مراجعة الحلقة وردودَها من جدولَيها (كخطّ التطبيق — `feedRows`) */
  const epReplies = new Map<string, number>();
  const ordered = comments.map((a) => {
    if (a.kind !== "ep_rate" || a.epSeason == null || a.epEpisode == null) return a;
    const k = episodeReviewKey(a.person.id, a.tmdb_id, a.epSeason, a.epEpisode);
    const soc = epSocial?.get(k);
    if (soc) epReplies.set(k, soc.replies);
    return { ...a, likes: soc?.likes ?? 0, likedByMe: soc?.liked ?? false };
  });
  let shown: Row[] = orderCommunityFeed<FeedItem, LoopzNewsItem, TalkRowItem, RatingsGroup<FeedItem>>({
    comments: ordered,
    /* 🆕 T457 — التجميعُ نفسُه الذي يرسله `/api/v1/community` للتطبيق (`core/communityFeed`) */
    ratings: showRatings ? groupBareRatings(comments, { meId, followingIds }) : [],
    talk: (talk ?? []).map((p) => ({ ...p, created_at: p.createdAt })),
    news: news.filter((n) => newsLine(n, t, locale) !== null),
    meId,
    followingIds,
    showStrangers,
    sort,
    reviewReplies,
    epReplies,
    newsLikes: postLikes?.counts,
    newsReplies,
    report,
  });

  if (shown.length === 0) {
    return (
      <p className="text-sm text-muted bg-surface border border-dashed border-border rounded-xl py-10 px-5 text-center leading-relaxed">
        {emptyText}
      </p>
    );
  }

  /* 🆕 **القصُّ آخرَ خطوة** (D-884): بعد الترشيح والفرز — فما يُرسم هو
     رأسُ الخطّ نفسُه، **والباقي خلف «المزيد» لا محذوف.** */
  const hidden = limit && shown.length > limit ? shown.length - limit : 0;
  if (hidden) shown = shown.slice(0, limit);

  /* 🆕 R255 — **مفتاحُ الصفّ نفسُه في التطبيق** (`communityPayload`): `c-…` · `t-…` · `n-…` — فما رآه على جواله يعدّه هنا */
  const keyOf = (row: Row): string =>
    row.kind === "talk"
      ? `t-${row.item.id}`
      : row.kind === "ratings"
        ? row.item.key
      : row.kind === "news"
        ? `n-${row.item.key}`
        : `c-${row.item.person.id}-${row.item.listId ?? `${row.item.media_type}-${row.item.tmdb_id}`}-${row.item.day}`;
  /* منشوري لا يُعدّ في الفاصل — هو من كتبه (D-1613) */
  const freshRows = fresh ? shown.map((row) => ({ key: keyOf(row), mine: !!meId && row.kind !== "news" && row.item.person.id === meId })) : null;

  return (
    <>
    {sort === "smart" && report.quiet ? <QuietHint text={t.activeQuietHint} /> : null}
    {freshRows ? <FeedFreshSeen rows={freshRows} slice={fresh ?? ""} /> : null}
    <div className="divide-y divide-[color:var(--divider)]">
      {/* `flatMap` — الفاصلُ ابنٌ مفتاحيٌّ بجانب صفّه لا غلافاً حوله، فلا يمسّ `divide-y` ولا `first:pt-0` */}
      {shown.flatMap((row) => {
        const fk = keyOf(row);
        const mark = freshRows ? <FeedFreshMark key={`f-${fk}`} at={fk} locale={locale} /> : null;
        if (row.kind === "ratings") {
          return [mark, <RatingsRow key={fk} g={row.item} followed={followed} libState={libState} locale={locale} />];
        }
        if (row.kind === "talk") {
          const tk = `${row.item.mediaType}-${row.item.tmdbId}`;
          return [
            mark,
            <FeedTalkRow
              key={fk}
              p={row.item}
              meId={meId}
              added={followed.has(tk)}
              state={row.item.mediaType === "general" ? undefined : libState?.of(row.item.tmdbId, row.item.mediaType)}
              locale={locale}
            />,
          ];
        }
        const key = `${row.item.media_type}-${row.item.tmdb_id}`;
        return [mark, row.kind === "comment" ? (
          <CommentRow
            key={`c-${row.item.person.id}-${row.item.listId ?? key}-${row.item.day}${row.item.kind === "ep_rate" ? "-ep" : ""}`}
            a={row.item}
            meId={meId}
            added={followed.has(key)}
            state={libState?.of(row.item.tmdb_id, row.item.media_type)}
            viewKey={commentViewKey(row.item.person.id, row.item.media_type, row.item.tmdb_id)}
            views={views}
            iFollowThem={followingIds?.has(row.item.person.id) ?? false}
            listSocial={listSocial}
            epReplies={epReplies}
            locale={locale}
            translated={translations?.[commentViewKey(row.item.person.id, row.item.media_type, row.item.tmdb_id)] ?? null}
          />
        ) : (
          <NewsRow
            key={`n-${row.item.key}`}
            n={row.item}
            added={followed.has(key)}
            state={libState?.of(row.item.tmdb_id, row.item.media_type)}
            viewKey={newsViewKey(row.item.key)}
            views={views}
            likes={postLikes?.counts[row.item.key] ?? 0}
            likedByMe={postLikes?.mine.has(row.item.key) ?? false}
            replies={newsReplies?.get(row.item.key) ?? 0}
            followLoopz={followingIds?.has(LOOPZ_ID) ?? false}
            locale={locale}
          />
        )];
      })}
      {/* **جزيرةٌ واحدة تعدّ الخطَّ كلَّه** (D-237): تلتقط الصفوفَ من
          سِمَتها `data-post-key` — **فلا عميلَ في كل صفّ** ولا نداءَ
          لكل صفّ. */}
      <PostViews />
      {/* **«المزيد» بنفس صفِّ D-535** («عرض N ردوداً أخرى» في الخيط):
          رابطٌ لا زرّ — **يحمل الحالةَ في العنوان**، و`scroll={false}`
          يُبقي القارئَ حيث كان، **و`prefetch={false}` لأنّ الحمولةَ خلفه
          هي الخطُّ كلُّه** (ما جئنا نوفّره لا يُجلب سلفاً). */}
      {hidden > 0 && moreHref ? (
        <Link
          href={moreHref}
          scroll={false}
          prefetch={false}
          className="w-full flex items-center gap-2 py-2.5 text-12 font-bold text-accent hover:opacity-80 transition"
        >
          <Icon name="comment" size={16} className="shrink-0" />
          {t.feedMorePosts(hidden)}
          <span className="ms-auto shrink-0" aria-hidden>
            <Icon name="chevron-down" size={14} className="-rotate-90 rtl:rotate-90" />
          </span>
        </Link>
      ) : null}
    </div>
    </>
  );
}

/**
 * 🆕 **بطاقةُ «التقييمات بلا كتابة»** (T457، الاقتراح «أ» على لقطة أحمد).
 *
 * **التقييمُ العاري كان يسقط من الخطّ** (`orderCommunityFeed` يشترط الكلام) — **وأحمد أراده يظهر
 * «لاكن ما ابغاها تكون مزعجه»**: فبطاقةٌ واحدةٌ لكلّ متابَعٍ في يومه، **ولا تُرسم إلا لثلاثةٍ فأكثر**
 * («لا يظهر اذا الشخص قيم عملين»)، **ولا ذيلَ أفعال** — لا كلامَ يُعجَب به أو يُردّ عليه.
 * ⚖️ **وأربعةُ ملصقاتٍ ثمّ «+N»** — إلا الخامسَ وحدَه: خانةُ «+1» تأكل مكانَ الملصق الذي تخفيه.
 */
const RATINGS_SHOWN = 4;

function RatingsRow({
  g,
  followed,
  libState,
  locale,
}: {
  g: RatingsGroup<FeedItem>;
  followed: ReadonlySet<string>;
  libState?: LibState;
  locale: Locale;
}) {
  const t = getDict(locale);
  const who = displayNameOf(g.person, t.anonymousUser);
  const whoHref = profileHref(g.person) ?? "/people";
  const n = g.items.length;
  const cut = n > RATINGS_SHOWN + 1 ? RATINGS_SHOWN : n;
  const rest = n - cut;
  return (
    <article className="py-4 first:pt-0">
      <div className="flex items-center gap-2.5">
        <Link href={whoHref} prefetch={false} className="shrink-0 active:opacity-80 transition">
          <Avatar src={g.person.hide_name ? null : g.person.avatar_url} name={who} size={36} alt="" />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="flex items-center min-w-0" style={{ gap: 4 }}>
              <Link
                href={whoHref}
                prefetch={false}
                className="min-w-0 truncate font-bold text-14 leading-tight text-foreground hover:text-accent transition"
              >
                <bdi>{who}</bdi>
              </Link>
              {g.person.hide_name ? null : <AccountBadges profile={g.person} t={t} />}
            </span>
            <span className="shrink-0 text-14 text-foreground/85">{t.feedRatedN(n)}</span>
            <span className="ms-auto shrink-0 text-12 text-muted tabular-nums">{timeAgoShort(g.updated_at, t)}</span>
          </div>
          <p className="mt-px text-12 text-muted">{t.feedRatingsOnly}</p>
        </div>
      </div>
      {/* **الشريطُ يبدأ من حافّة الوجه** — البطاقةُ قصيرةٌ فلا عمودَ ملصقٍ في طرفها كصفّ الكلام */}
      <ul className="mt-2.5 flex items-start gap-2">
        {g.items.slice(0, cut).map((it) => {
          const st = libState?.of(it.tmdb_id, it.media_type);
          const added = followed.has(`${it.media_type}-${it.tmdb_id}`);
          const r = it.rating ?? 0;
          return (
            <li key={`${it.media_type}-${it.tmdb_id}`} className="w-[52px] shrink-0">
              <PosterCard
                href={`/${it.media_type === "tv" ? "show" : "movie"}/${it.tmdb_id}`}
                title={it.title ?? ""}
                posterPath={it.poster_path}
                posterSize="w185"
                fallbackIcon={it.media_type === "tv" ? "tv" : "film"}
                hideTitle
                saved={st?.added ?? added}
                watched={st?.watched ?? false}
                progress={st?.progress ?? 0}
                dropped={st?.dropped ?? false}
              />
              <p className="mt-1 text-center text-12 font-bold text-accent tabular-nums" title={t.rateOutOf(r)}>
                ★ <span dir="ltr">{Number.isInteger(r) ? r : r.toFixed(1)}</span>
              </p>
            </li>
          );
        })}
        {rest > 0 && (
          <li className="w-[52px] shrink-0">
            <Link
              href={whoHref}
              prefetch={false}
              className="aspect-[2/3] flex items-center justify-center rounded-poster bg-surface-2 border border-border text-14 font-bold text-muted tabular-nums hover:text-accent transition"
            >
              <span dir="ltr">{t.feedRatingsMore(rest)}</span>
            </Link>
          </li>
        )}
      </ul>
    </article>
  );
}

/* ============================ قطعُ الصفّ ============================
   **وصفةٌ لا مكوّن** (D-145): الهيكلُ واحدٌ للنوعين، فيُكتب مرّةً هنا
   ولا تُنسخ سلسلةُ الأصناف في موضعين. */

/**
 * عمودُ الملصق — **`PosterCard` كما هي**: الاسمُ داخلها على حجابٍ متدرّج.
 *
 * **ولا `+` في زاويتها** (طلبُ أحمد): الحفظُ نزل إلى ذيل الصفّ مِرجَعيةً
 * بين الأفعال.
 *
 * 🆕 **وصار مُصدَّراً** (D-583): تبويبُ «مراجعات» في ملفّ المستخدم يلبس
 * بطاقةَ المجتمع نفسَها — **والعمودُ يُستورد من هنا لا يُنسخ** (القاعدة ٦). **والحجّةُ تُقال:** على ملصقٍ عرضُه ٨٤px كان القرصُ ٣٢px
 * يأكل ثلثَ العرض ويجلس على وجه العمل — **وفي شبكة اكتشف عرضُ البطاقة
 * ضِعفُ هذا فلا يزاحم.** موضعٌ ثانٍ لأن المقاس ثانٍ، لا لأن الفعل ثانٍ.
 */
export function RowPoster({
  tmdbId,
  mediaType,
  title,
  posterPath,
  added,
  state,
  locale,
}: {
  tmdbId: number;
  mediaType: "tv" | "movie";
  title: string;
  posterPath: string | null;
  added: boolean;
  /**
   * ✅ 🆕 **الحالةُ الكاملةُ للعمل — والدَّينُ سُدَّ** (D-850، بلاغُ أحمد
   * بلقطةٍ محوَّطة: «هذا أنا شايفه، المفروض الخط أخضر»).
   *
   * 🔴 **وكان دَيناً معلَناً في هذا الملفّ منذ D-229 بنصِّه**: «الأخضرُ
   * لا يُرسم هنا لأن الخطَّ لا يقرأ شوهد كاملاً؛ **يعود يوم يقرؤه**».
   * **وقد صار يقرؤه منذ D-322** (`StatusThread` بحالاته الأربع)
   * **و`getLibState` تحسبها لستّة أسطحٍ أخرى** — **وبقي هذا السطحُ
   * وحدَه يرسل `added` عارياً.**
   *
   * 📏 **والمقيسُ في القاعدة يوم البلاغ**: `Heroes` (1639) **٧٨ من ٧٨
   * حلقة** — **والبطاقةُ ترسم سماويَّ «عندك ولم يبدأ» فوق مراجعةٍ كتبها
   * صاحبُها بعشرةٍ من عشرة.** **وحالةٌ تناقض ما تحتها ليست حالةً هادئة.**
   *
   * ⚠️ **واختياريّةٌ لرفعةٍ واحدة** (`19` §٢): **قارئاها في مجلّدين
   * آخرين** — **فتُقبل ولا تُفرض حتّى يلحقا، ثمّ يسقط `added`.**
   */
  state?: TitleState;
  locale: Locale;
}) {
  /* **والغيابُ يعني السلوكَ القديمَ حرفاً** (D-152): مستدعٍ لم يلحق
     بعدُ يرسل `added` وحدَه فيرى السماويَّ كما كان. */
  const st = state ?? { added, watched: false, progress: 0, dropped: false };
  return (
    <div className={`${POSTER_W} shrink-0`}>
      {/* **`hideTitle`** (D-225، بلاغُ أحمد): فنُّ الملصق يحمل العنوان في
          تصميمه، **فحجابُنا كان يكتبه ثانيةً على وجهه**. والاسمُ انتقل
          إلى سطر الترويسة للتعليق، **وجملةُ الخبر تقوله أصلاً للخبر** —
          فلا ملصقَ بلا اسمٍ في سياقٍ بلا اسم. */}
      <PosterCard
        href={`/${mediaType === "tv" ? "show" : "movie"}/${tmdbId}`}
        title={title}
        posterPath={posterPath}
        posterSize="w185"
        fallbackIcon={mediaType === "tv" ? "tv" : "film"}
        hideTitle
        /* ✅ **والحالاتُ الأربعُ كلُّها تُرسم اليوم** (D-850): سماويٌّ
           «عندك» · أصفرُ بمقدار التقدّم · أخضرُ للمنتهي · أحمرُ
           للموقوف — **وصفةُ `StatusThread` نفسُها التي يلبسها كلُّ
           ملصقٍ في التطبيق** (D-322)، لا ثانيةٌ تُخترع. */
        saved={st.added}
        watched={st.watched}
        progress={st.progress}
        dropped={st.dropped}
        /* **الضغطُ المطوَّل بأفعاله الثلاثة** — وهو بديلُ المِرجَعية التي
           غادرت الذيل (D-229، طلبُ أحمد).
           🔴 **و`watched` هنا كان مسمَّراً على `false`** فكان الضغطُ
           المطوَّل يعرض «أشِّر مشاهَداً» على عملٍ انتهيتَ منه. */
        hold={{ tmdbId, mediaType, added: st.added, watched: st.watched, locale }}
      />
    </div>
  );
}

/**
 * **خانةُ الإحصاء — تُحجَز وإن كان العدد صفراً** (D-234، بلاغُ أحمد:
 * «شكلٌ مختلف!»).
 *
 * **والعلّةُ كانت في `justify-between` لا في الرقم:** شريطٌ موزَّعٌ يعيد
 * توزيعَ عناصره كلَّما نقص واحد — **فصفٌّ بلا إحصاءٍ تنزلق رموزُه كلُّها**
 * ولا يحاذي جارَه. **والقائمةُ تُقرأ بالمَسح**، فأعمدةٌ تتحرّك بين صفٍّ
 * وصفّ فوضى ولو كان كلُّ صفٍّ صحيحاً وحده.
 *
 * **فتُحجَز الخانة ويُخفى رقمُها** — **والصفرُ يبقى غيرَ مرسوم**
 * (D-222): **الحجزُ للتخطيط والإخفاءُ للصدق**، ولا يتنازعان.
 * (D-046 نفسُها: لا شيء يتغيّر موضعُه بعد أن يُرسم.)
 */
/** 🆕 T544 — يُصدَّر لشريط أفعال صفحتي المراجعة والنشرة (علامةُ المشاهدات الواحدة) */
export function StatChip({ icon, n, label }: { icon: "chart"; n: number; label: string }) {
  const has = n > 0;
  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 text-12 tabular-nums ${
        has ? "text-muted" : "text-muted/35"
      }`}
      title={has ? label : undefined}
      aria-label={has ? `${label}: ${n}` : undefined}
      aria-hidden={!has}
    >
      <Icon name={icon} size={14} />
      {has && n}
    </span>
  );
}

function CommentRow({
  a,
  meId,
  added,
  state,
  viewKey,
  views,
  iFollowThem,
  listSocial,
  epReplies,
  locale,
  translated,
}: {
  a: FeedItem;
  /** 🆕 T811 — ردودُ مراجعة الحلقة بمفتاحها (قلبُها في `a.likes` بعد ترقيعه أعلاه) */
  epReplies?: Map<string, number>;
  /** 🆕 **ترجمةُ المراجعة بلغة القارئ** (D-307) — غيابُها «لا ترجمةَ لازمة» */
  translated?: string | null;
  meId: string;
  added: boolean;
  /** 🆕 حالةُ العمل في مكتبتك (D-850) — تمرُّ إلى `RowPoster` كما هي */
  state?: TitleState;
  viewKey: string;
  views?: Map<string, number>;
  iFollowThem: boolean;
  /** 🆕 **قلوبُ آراء القوائم وردودُها** (D-370) — لذيل صفِّ القائمة وحدَه */
  listSocial?: Map<string, ListReviewSocial>;
  locale: Locale;
}) {
  const t = getDict(locale);
  /* 🆕 **صفُّ قائمةٍ لا صفُّ عمل** (الهجرة ١٠٦ — الخيطُ الثالث): **كلُّ ما
     في هذا الصفّ يتبدّل بحضور `listId`** — الوجهةُ والعنوانُ والذيل.
     ⚠️ **وهذا هو الحارسُ الذي وُعد به**: صفُّ قائمةٍ بلا `tmdb_id` كان
     سيُرسم رابطاً إلى `/movie/0` — **ورابطٌ ميّتٌ في خطٍّ اجتماعيّ أسوأُ
     من صفٍّ غائب** (D-181/D-063). */
  const isList = !!a.listId;
  /* 🆕 D-1503 — **صفُّ تقييم الحلقة** (`ep_rate`): لا صفحةَ مراجعةٍ له ولا ردودَ ولا قلبَ بعد — نصُّه يفتح العمل، وذيلُه مشاركةٌ وحدَها */
  const isEp = a.kind === "ep_rate";
  /* 🆕 T811 — مراجعةُ الحلقة المكتوبة لها مفتاحُها: قلبٌ وردودٌ ومشاهداتٌ كمراجعة العمل (الهجرة ٣٠٤)؛ الرقمُ المجرّد بلا نصٍّ لا */
  const epKey = isEp && a.review?.trim() && a.epSeason != null && a.epEpisode != null ? episodeReviewKey(a.person.id, a.tmdb_id, a.epSeason, a.epEpisode) : null;
  const epHref = epKey ? `/review/tv/${a.tmdb_id}/${a.person.id}?s=${a.epSeason}&e=${a.epEpisode}` : null;
  /* **وضغطةُ الصفّ تفتح التعليقَ نفسَه لا غرفةَ العمل** (D-242، طلبُ
     أحمد: «وحتى طريقة الفتح نفس الصورة»). **كانت تفتح `/talk`** — فتضغط
     كلامَ خالد فتصل إلى صفحةٍ فيها كلامُ عشرة وتبحث عن سطره.
     **ومراجعةُ القائمة ليس لها صفحةٌ خاصّة** (D-334: بابٌ واحدٌ للقائمة)
     — **فالوجهتان واحدةٌ: صفحتُها وفيها تبويبُ التقييمات** (D-333). */
  const listHref = a.listId ? `/lists/${a.listId}` : null;
  const titleHref = listHref ?? `/${a.media_type === "tv" ? "show" : "movie"}/${a.tmdb_id}`;
  const reviewHref = listHref ?? (isEp ? titleHref : `/review/${a.media_type}/${a.tmdb_id}/${a.person.id}`);
  /* **واسمُ قائمةِ لوبز بلغة القارئ** (دَينُ D-328) — البوّابةُ نفسُها */
  const rowTitle = isList
    ? curatedName(a.listSlug, a.title ?? "", locale === "en" ? "en" : "ar")
    : a.title;
  const who = displayNameOf(a.person, t.anonymousUser);
  /* ⚖️ 🆕 **وصار الملفُّ دائماً** (D-655): كان «إن كان له `@handle`
     وإلّا فالغرفة» — **وصفٌّ باسم شخصٍ يفتح صفحةَ عملٍ يكذب على
     ضاغطه** (D-217/D-030: الوجهةُ تتبع ما ضُغط). **والمعرّفُ يكفي.** */
  const whoHref = profileHref(a.person) ?? reviewHref;

  return (
    /* **`data-post-key` هي عقدُ العدّ** (D-237): `PostViews` تراقب هذه
       السِّمة وحدها — **فالصفُّ الذي لا يحملها لا يُعدّ**، والعقدُ ظاهرٌ
       في الترميز لا مخبوءٌ في مكوّن. */
    /* ⚠️ **وصفُّ القائمة لا يُعدّ**: مفتاحُ العدّ `(شخص، عمل)` **ولا عملَ
       فيه** — فكلُّ صفوف القوائم كانت ستشترك في مفتاحٍ واحد (D-237). */
    <article className="py-4 first:pt-0 flex gap-3" data-post-key={isList ? undefined : isEp ? (epKey ?? undefined) : viewKey}>
      {/* **العمودُ الأيسر يحمل الصفَّ كلَّه، والملصقُ وحده خارجه** (D-228).
          **والنصُّ يمرّ تحت الوجه لا بجانبه** (بلاغُ أحمد: «المساحة تحت
          صورة الشخص نحتاجها ضمن مساحة التعليق») — **فالوجهُ يجاور
          الترويسةَ وحدها**، وما تحته عرضٌ يُستردّ للكلام. */}
      <div className={`min-w-0 flex-1 flex flex-col ${ROW_MIN_H}`}>
        {/* ===== الترويسة: وجهٌ · اسمٌ / عملٌ ★ · عمرٌ · نقاط ===== */}
        <div className="flex items-center gap-2.5">
          <Link
            href={whoHref}
            prefetch={false}
            className="shrink-0 active:opacity-80 transition"
          >
            <Avatar
              src={a.person.hide_name ? null : a.person.avatar_url}
              name={who}
              size={44}
              alt=""
            />
          </Link>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              {/* ⚠️ **ولا `dir="auto"` على الاسم** — كان عليه فطار اسمٌ
                  لاتينيّ إلى الطرف المقابل في الواجهة العربية (بلاغُ
                  أحمد). **`bdi` هي الأداة**: تعزل اتّجاهَ الاسم داخلَه
                  ولا تمسّ محاذاةَ السطر. */}
              {/* 🆕 **والشاراتُ خارجَ الرابط لا داخلَه** (D-773ب): **رابطٌ
                  داخل رابطٍ ترميزٌ باطل** — والشارةُ ليست باباً إلى أحد.
                  **والاسمُ وحدَه يُقصّ** فلا شارةَ تختفي بطول اسم. */}
              <span className="flex items-center min-w-0" style={{ gap: 4 }}>
                <Link
                  href={whoHref}
                  prefetch={false}
                  className="min-w-0 truncate font-bold text-14 leading-tight text-foreground hover:text-accent transition"
                >
                  <bdi>{who}</bdi>
                </Link>
                {a.person.hide_name ? null : (
                  <AccountBadges profile={a.person} t={t} />
                )}
              </span>
              {/* **العمرُ مختصرٌ ملاصقٌ للنقاط** (طلبُ أحمد): `6d` لا «قبل
                  ستّة أيام» — **جملةٌ في موضعِ وسمٍ تسرق العرضَ من الاسم
                  فيُقصّ**، والترويسةُ تحمل أربعةَ أشياء في سطر. */}
              {/* **والعمرُ بابٌ ثانٍ إلى الصفحة** — عادةُ تويتر نفسُها،
                  ونفسُ ما فُعل بصفّ النشرة في D-239. */}
              <Link
                href={reviewHref}
                prefetch={false}
                className="ms-auto shrink-0 text-12 text-muted tabular-nums hover:text-accent transition"
              >
                {timeAgoShort(a.updated_at, t)}
              </Link>
              {/* **والغلافُ حاويةُ مرونةٍ أيضاً** — حارسٌ ثانٍ على نفس
                  العلّة: لا صندوقَ سطرٍ يُعيد فراغَ النوازل من الباب الآخر.
                  ⚠️ **ولا نقاطَ على صفّك أنت** (D-251): القائمةُ متابعةٌ
                  وحظرٌ وبلاغٌ ورسالة — **وكلُّها على نفسك عبثٌ يُقرأ
                  عطلاً** (D-217). **وصفُّك يبقى كصفّ الناس في كل شيءٍ
                  آخر**، والحذفُ والتعديل لهما بيتٌ في صفحة العمل. */}
              {a.person.id !== meId && (
                <span className="shrink-0 flex items-center">
                  <ProfileMenu
                    person={a.person}
                    follow={{ following: iFollowThem }}
                    variant="plain"
                    locale={locale}
                  />
                </span>
              )}
            </div>

            {/* **اسمُ العمل سطرٌ ثانٍ، والتقييمُ بعده** (طلبُ أحمد):
                **عنوانٌ طويل كان يزاحم الاسمَ فيُقصّان معاً**، وسطرٌ
                خاصّ به يحلّها بلا قصّ.
                **و★ بعد العنوان لا بعد الاسم** — حكمُ أحمد بعد أربعة
                مواضع جُرِّبت. **والخطرُ الذي أخرجه من هنا أوّلَ مرّة**
                (أن يُقرأ تقييمَ العمل) **زال بأن صار للعمل سطرٌ يملكه
                صاحبُ الصفّ**: الترويسةُ كلُّها كلامُ خالد، فالنجمةُ فيها
                نجمتُه. */}
            <div className="mt-px flex items-center gap-1.5">
              <Link
                href={titleHref}
                prefetch={false}
                className="min-w-0 flex items-center gap-1 truncate text-12 text-muted hover:text-accent transition"
              >
                {/* **ورمزُ القائمة قبل اسمها** — السطرُ نفسُه يحمل عملاً
                    مرّةً وقائمةً مرّة، **والقارئُ يجب أن يعرف أيّهما قبل
                    أن يضغط** (D-294: رمزٌ واحدٌ لمعنًى واحد). */}
                {isList && <Icon name="list" size={13} className="shrink-0" />}
                <bdi className="truncate">{rowTitle}</bdi>
              </Link>
              {/* 🆕 D-1503 — الحلقةُ بين العمل والنجمة — ↪️ T799 (أحمد ٦ ديسمبر «٣أ»): «الموسم ١ · الحلقة ٢» بالكلمتين كالتطبيق، و«+ن» خرج:
                  الرأيُ والنجمةُ للحلقة المذكورة وحدَها، و«+١» لا يقول أيّ حلقةٍ قُيّمت معها */}
              {isEp && a.epSeason != null && a.epEpisode != null && (
                <span className="shrink-0 text-12 font-bold tabular-nums">
                  {t.seasonEpLine(a.epSeason, a.epEpisode)}
                </span>
              )}
              {a.rating != null && (
                <span
                  className="shrink-0 text-14 font-bold text-accent tabular-nums"
                  title={t.rateOutOf(a.rating)}
                >
                  ★ <span dir="ltr">{a.rating.toFixed(1)}</span>
                </span>
              )}
            </div>
            {/* 🆕 T799 — اسمُ الحلقة سطرٌ تحته حين يعرفه الخادم. ترتيبُ الويب: سطرُ العمل (اسمُه والحلقةُ والنجمة) ثمّ اسمُ الحلقة —
                التطبيقُ اسمُ العمل وحدَه في سطر فيأتي اسمُ الحلقة قبل «الموسم · الحلقة»؛ المعنى واحد والسطرُ يختلف */}
            {isEp && a.epTitle?.trim() ? (
              <div className="mt-px truncate text-12 text-muted">
                <bdi>{a.epTitle}</bdi>
              </div>
            ) : null}
          </div>
        </div>

        {/* ===== الكلام — بعرض العمود كلِّه، تحت الوجه =====
            **اتّجاهُ الكلام من الكلام لا من الصفحة** (طلبُ أحمد): تعليقٌ
            عربيّ داخل واجهةٍ إنجليزية يُرسم من اليمين ونقطتُه في مكانها.
            **وأصحُّ من قراءة لغة الحساب**: الكاتبُ قد يكتب بغير لغة
            واجهته، **والنصُّ يعرف نفسَه ولا يحتاج من يخبره.** */}
        {/* ⚠️ **و`dir` على الرابط لا على الفقرة** (D-282): الفقرةُ تحمل
            `line-clamp` وهي `display: -webkit-box`، **وصندوقُ WebKit يحلّ
            `text-align: start` حلّاً آخر** — فيُرسم العربيُّ يساراً على
            iPhone ويميناً على سطح المكتب. **فصلُ الاتّجاه عن الصندوق
            المقصوص، ومحاذاةٌ صريحة فوقه.** */}
        {/* 🆕 **المتنُ في جزيرةِ عميلٍ صغيرة** (D-307) — الخطُّ مكوّنُ
            خادمٍ وزرُّ «النص الأصلي» حالةُ ضغطة؛ الحجّةُ كاملةً في رأس
            `FeedReviewText`. **والاتّجاهُ من النصّ المعروض لا الأصل.** */}
        {/* T790 — مراجعةُ الحلقة بصورها وحدَها بلا فقرةٍ فارغة */}
        {a.review?.trim() ? (
          <FeedReviewText
            href={reviewHref}
            review={a.review ?? ""}
            /* **وترجمةُ صفِّ القائمة تُتجاهَل**: خريطةُ الترجمات مفتاحُها
               `(كاتب، عمل)` — **ومفتاحٌ يشترك فيه صفّان يعطي أحدَهما كلامَ
               الآخر** (D-237). */
            translated={isList ? null : translated}
            /* 🆕 T383 — مراجعةُ شخصيّةٍ AI: نصُّها الآخر بزرِّ «اقرأ بالعربية / Read in English» */
            alt={isList ? null : a.reviewAlt ?? null}
            locale={locale}
            hasSpoiler={a.hasSpoiler}
          />
        ) : null}
        {/* 🆕 T790 (أحمد ٦ ديسمبر «٣أ») — صورُ مراجعة الحلقة داخل الصفّ بقطعة صفحة العمل نفسِها؛ والحرقُ يحجبها بزرّ.
            🆕 T833 (أحمد ٧ ديسمبر «١أ») — وصورُ مراجعة العمل كذلك: كانت لا تُرى إلّا بعد فتح المراجعة */}
        {(isEp || a.kind === "rate") && a.images?.length ? (
          <ReviewImageCarousel images={a.images} veil={a.hasSpoiler ? (isEp ? t.epSpoilerUnwatched : t.spoilerShow) : undefined} />
        ) : null}

        {/* **الذيلُ كلُّه في `RowComment`** لأن صندوق الكتابة يحتاج عرضَ
            الصفّ والمقبضَ يسكن شريطاً مسقوفاً — حالةٌ واحدة لعنصرين
            يحملها مكوّنٌ واحد (D-227). و`mt-auto` يُنزله إلى القاع فيثبت
            موضعُه بين الصفوف (D-224). */}
        {/* ⚖️ **وذيلُ صفِّ القائمة وُلد اليوم** (D-370، الهجرة ١١٣):
            **كان يُحذف عمداً** لأن «الإعجابَ والردَّ مفتاحُهما (كاتب،
            عمل، وسيط) ولا عملَ هنا — وزرٌّ لا يكتب شيئاً أسوأُ من غيابه»
            (D-123). **والذي تغيّر أن الجدولَ وُجد**: `list_review_likes`
            بمفتاح (صاحبُ الرأي + القائمة)، **فصار الزرُّ يكتب.**
            ⚠️ **وذيلُه ليس ذيلَ العمل**: **لا صندوقَ كتابةٍ في الخطّ**
            (`RowComment` يكتب في `review_replies` بمفتاح العمل)، **ولا
            عدّادَ مشاهدات** (صفُّ القائمة لا يُعدّ — D-237)، **ولا
            مشاركةَ عملٍ لا عملَ له**. **قلبٌ يكتب، ورقمُ ردودٍ يفتح
            صفحتَها** — **وما لا يُنفَّذ هنا يُشار إلى حيث يُنفَّذ**
            (D-155). */}
        {isList && a.listId && (
          <div className="mt-auto -mx-0.5 flex items-center gap-1">
            <LikeButton
              target="listReview"
              reviewUserId={a.person.id}
              listId={a.listId}
              likes={listSocial?.get(listReviewKey(a.listId, a.person.id))?.likes ?? 0}
              likedByMe={
                listSocial?.get(listReviewKey(a.listId, a.person.id))?.likedByMe ?? false
              }
              isMine={a.person.id === meId}
              locale={locale}
            />
            {/* **رابطٌ لا زرّ**: الخيطُ يسكن تبويبَ تقييمات القائمة
                (D-333/D-334)، **والرقمُ يجاور صاحبَه** (D-223). */}
            <Link
              href={listHref ?? "#"}
              prefetch={false}
              aria-label={t.talkReply}
              title={t.talkReply}
              className={actionTailItem(false)}
            >
              <Icon name="comment" size={15} />
              {/* **والصفرُ لا يُرسم** (D-222) */}
              {(listSocial?.get(listReviewKey(a.listId, a.person.id))?.replies ?? 0) > 0 && (
                <span className="tabular-nums">
                  {listSocial!.get(listReviewKey(a.listId, a.person.id))!.replies}
                </span>
              )}
            </Link>
          </div>
        )}

        {isEp && epKey && epHref ? (
          /* 🆕 T811 — ذيلُ مراجعة الحلقة كذيل مراجعة العمل: قلبٌ يكتب في جدولها · «تعليق» يفتح خيطَها · المشاهدات · المشاركة */
          <div className="mt-auto -mx-0.5 flex items-center justify-between gap-1">
            <LikeButton
              target="episode"
              reviewUserId={a.person.id}
              tmdbId={a.tmdb_id}
              season={a.epSeason ?? 0}
              episode={a.epEpisode ?? 0}
              likes={a.likes}
              likedByMe={a.likedByMe}
              isMine={a.person.id === meId}
              readOnly={!meId}
              locale={locale}
            />
            <Link href={epHref} prefetch={false} aria-label={t.actionComment} title={t.actionComment} className={actionTailItem(false)}>
              <Icon name="comment" size={15} />
              {(epReplies?.get(epKey) ?? 0) > 0 && <span className="tabular-nums">{epReplies!.get(epKey)}</span>}
            </Link>
            <StatChip icon="chart" n={views?.get(epKey) ?? 0} label={t.postViewsHint} />
            <ShareTitleButton path={titleHref} title={a.title ?? ""} locale={locale} />
          </div>
        ) : isEp ? (
          <div className="mt-auto -mx-0.5 flex items-center justify-end gap-1">
            <ShareTitleButton path={titleHref} title={a.title ?? ""} locale={locale} />
          </div>
        ) : null}

        {!isList && !isEp && (
        <div className="mt-auto">
          <RowComment
            reviewUserId={a.person.id}
            tmdbId={a.tmdb_id}
            mediaType={a.media_type}
            label={t.actionComment}
            locale={locale}
            before={
              <LikeButton
                reviewUserId={a.person.id}
                tmdbId={a.tmdb_id}
                mediaType={a.media_type}
                likes={a.likes}
                likedByMe={a.likedByMe}
                isMine={a.person.id === meId}
                locale={locale}
              />
            }
            after={
              <>
                <StatChip icon="chart" n={views?.get(viewKey) ?? 0} label={t.postViewsHint} />
                <ShareTitleButton path={titleHref} title={a.title ?? ""} locale={locale} />
              </>
            }
          />
        </div>
        )}
      </div>

      {/* **ولا عمودَ ملصقٍ لقائمة** — لا ملصقَ لها أصلاً، **وإطارٌ فارغٌ
          بعرض ٨٤px يُقرأ صورةً لم تُحمَّل** (D-181).
          🔴 🆕 **وللقائمة غلافُها اليوم** (D-425، بلاغُ أحمد: «Mesh علّقت
          على لسته المفروض صورة اللستة تطلع هنا»): **الحجّةُ أعلاه ماتت
          يومَ صار للقائمة غلافٌ مختار** (D-208) — **والفراغُ لم يعد
          صدقاً، صار بياناً عندنا لا نعرضه.**
          **وشكلُه عريضٌ لا ملصق**: الغلافُ ١٦:٩ **وقصُّه إلى ٢:٣ يأكل
          ثلثيه**، **واختلافُ الشكل نفسُه يقول «هذه قائمةٌ لا عمل»** —
          فرقٌ يُقرأ بلا كلمة (D-002 معكوسةً: مقاسان لأن المعنيين اثنان).
          **وقائمةٌ بلا غلافٍ تبقى بلا عمود** حرفاً كما كانت. */}
      {!isList ? (
        <RowPoster
          tmdbId={a.tmdb_id}
          mediaType={a.media_type}
          title={a.title ?? ""}
          posterPath={a.poster_path}
          added={added}
          state={state}
          locale={locale}
        />
      ) : (
        a.listCover && (
          <Link
            href={listHref ?? "#"}
            className={`${POSTER_W} shrink-0 block rounded-xl overflow-hidden border border-border bg-surface-2 relative aspect-video active:scale-[.98] transition`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={backdropUrl(a.listCover, "w300") ?? ""}
              alt=""
              loading="lazy"
              className="w-full h-full object-cover"
            />
          </Link>
        )
      )}
    </article>
  );
}

function NewsRow({
  n,
  added,
  state,
  viewKey,
  views,
  likes,
  likedByMe,
  replies,
  followLoopz,
  locale,
}: {
  n: LoopzNewsItem;
  added: boolean;
  /** 🆕 حالةُ العمل في مكتبتك (D-850) — تمرُّ إلى `RowPoster` كما هي */
  state?: TitleState;
  viewKey: string;
  views?: Map<string, number>;
  likes: number;
  likedByMe: boolean;
  replies: number;
  /** هل يتابع القارئُ حسابَ Loopz؟ — حالةُ صفّ المتابعة في ⋯ (D-252) */
  followLoopz: boolean;
  locale: Locale;
}) {
  const t = getDict(locale);
  const text = newsLine(n, t, locale);
  if (!text) return null;
  const titleHref = `/${n.media_type === "tv" ? "show" : "movie"}/${n.tmdb_id}`;
  /* **مفتاحُ النشرة مُرمَّزٌ في المسار** (D-239): `key` نصٌّ مركَّب
     `kind:media:id:dedupe` — والترميزُ عقدٌ لا احتياط. */
  const postHref = `/post/${encodeURIComponent(n.key)}`;
  const src = newsSource(n);

  return (
    /* **`data-post-key` هي عقدُ العدّ** (D-237): `PostViews` تراقب هذه
       السِّمة وحدها — **فالصفُّ الذي لا يحملها لا يُعدّ**، والعقدُ ظاهرٌ
       في الترميز لا مخبوءٌ في مكوّن. */
    <article className="py-4 first:pt-0 flex gap-3" data-post-key={viewKey}>
      {/* **هيكلُ صفّ التعليق نفسُه حرفاً** (D-232، بلاغُ أحمد: «ليه الفوضى
          هذي… وشكلٌ مختلف!»). **والعلّةُ كانت بنيويةً لا تنسيقاً:** صفُّ
          التعليق نُقل ليمرّ نصُّه تحت الوجه (D-228) **ولم يُنقل معه صفُّ
          الخبر** — فبقي ذيلُه مزاحاً بعرض الوجه بينما ذيلُ جاره على الحافة.
          **وصفّان بهيكلين في قائمةٍ واحدة يُقرآن تطبيقين.**
          **والقاعدة: تغييرُ هيكلِ صفٍّ في عائلةٍ يُطبَّق على العائلة كلِّها
          في الدفعة نفسِها** — وإلا فالعائلةُ انقسمت. */}
      <div className={`min-w-0 flex-1 flex flex-col ${ROW_MIN_H}`}>
        {/* ===== الترويسة: ختمٌ · اسمٌ / عملٌ · نوعٌ · عمرٌ ===== */}
        <div className="flex items-center gap-2.5">
          {/* **ختمُ Loopz في موضع الوجه** — الأيقونةُ الرسمية نفسُها، لا
              مونوغرام جديد: **الوردمارك هو الشعار** (D-039).
              **🆕 وصار باباً** (D-252): الوجهُ في صفّ التعليق يفتح صاحبَه،
              **والختمُ صار له صاحبٌ حقيقيّ** — فعائلةُ الصفّ الواحدة
              تقتضي أن يفتح مثلَه. */}
          <Link
            href={`/u/${LOOPZ_USERNAME}`}
            prefetch={false}
            className="shrink-0 active:opacity-80 transition"
          >
            <Avatar src="/loopz-mark.png" name="Loopz" size={44} alt="" />
          </Link>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <Link
                href={`/u/${LOOPZ_USERNAME}`}
                prefetch={false}
                className="shrink-0 font-bold text-14 leading-tight text-foreground hover:text-accent transition"
                dir="ltr"
              >
                Loopz
              </Link>
              {/* 🆕 T713 (أحمد ٢ ديسمبر: «علامة التوثيق جنب ايقونه لوبز تظهر في المجتمع») — حسابُ Loopz موثَّقٌ بمعرّفه (`isVerified`) */}
              <AccountBadges profile={LOOPZ_PERSON} t={t} />
              {/* **العمرُ رابطٌ إلى صفحة النشرة** (D-239) — **عادةُ تويتر
                  نفسُها**: الوسمُ الزمنيّ يفتح المنشورَ وحدَه. */}
              <Link
                href={postHref}
                prefetch={false}
                className="ms-auto shrink-0 text-12 text-muted tabular-nums hover:text-accent transition"
              >
                {timeAgoShort(n.published_at, t)}
              </Link>
              {/* **⋯ عادت إلى صفّ النشرة** (D-252 — بلاغُ أحمد: «لوبز لازم
                  يكون له ٣ نقاط»). **حجّةُ غيابها ماتت بموت سببها** (نفسُ
                  حكم D-250): «لا إنسانَ في خبرنا» كانت صحيحةً يومَ كان
                  الختمُ صورةً — **وصار خلفَه حسابٌ يُتابَع ويُحظَر.**
                  والقائمةُ مرشَّحةٌ بـ`system`: لا رسالةَ ولا بلاغ. */}
              <span className="shrink-0 flex items-center">
                <ProfileMenu
                  person={LOOPZ_PERSON}
                  follow={{ following: followLoopz }}
                  variant="plain"
                  system
                  locale={locale}
                />
              </span>
            </div>

            {/* **اسمُ العمل ونوعُه تحت الاسم** (طلبُ أحمد) — موضعُ «اسمِ
                العمل و★» في صفّ التعليق بعينه. **والنوعُ عاد ملتصقاً
                بالعنوان لا وحده في الذيل**: هناك كان يكرّر ما تقوله الجملة،
                **وهنا يعرّف العملَ الذي يتكلّم عنه الخبر.** */}
            <div className="mt-px flex items-center gap-1.5">
              <Link
                href={titleHref}
                prefetch={false}
                className="min-w-0 truncate text-12 text-muted hover:text-accent transition"
              >
                <bdi>{n.title}</bdi>
              </Link>
              <span aria-hidden className="shrink-0 text-muted text-12">
                ·
              </span>
              <span className="shrink-0 text-12 text-muted">
                {n.media_type === "tv" ? t.typeSeries : t.typeMovie}
              </span>
            </div>
          </div>
        </div>

        {/* ===== الجملة — بعرض العمود كلِّه، تحت الختم =====
            **وصوتُنا لا يعلو على صوت الناس**: بمقاس نصّ التعليق نفسِه.
            **ولا رابطَ خارجيّ فيها** (طلبُ أحمد الصريح): الضغطُ يبقى داخل
            التطبيق.
            **⚖️ ونقضٌ مُسجَّل — الوجهةُ صارت صفحةَ النشرة لا صفحةَ العمل**
            (بلاغُ أحمد: «نشرات لوبز إذا ضغطت النص يوديني على صفحة الفلم،
            والمفروض يوديني في صفحة التعليقات على نشرته مثل باقي النشرات»).
            **والحجّةُ الأولى ماتت بموتِ سببها**: يومَ كُتبت لم تكن
            `/post/[key]` موجودة (وُلدت في D-239)، **فكانت صفحةُ العمل
            أقربَ ما يوجد**. والآن **للنشرة عنوانٌ يخصّها**، وضغطُ نصِّ
            المنشور في كل خطٍّ في الدنيا يفتح المنشورَ لا موضوعَه —
            **وصفُّ التعليق المجاور يفعلها بالضبط** (نصُّه يفتح
            `/review/…`)، **فعائلةُ الصفّ الواحدة تقتضيها.** */}
        <Link
          href={postHref}
          prefetch={false}
          className="block mt-2 text-14 leading-relaxed font-semibold hover:text-accent transition line-clamp-3"
        >
          {text}
        </Link>

        {/* **سطرُ النسبة** (D-213): الحدثُ من الصحافة والجملةُ من عندنا */}
        {src && (
          <p className="mt-1 text-12 text-muted">
            {src.url ? (
              <a
                href={src.url}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="underline decoration-dotted underline-offset-2 hover:text-accent transition"
              >
                {t.newsPerSource(src.name)}
              </a>
            ) : (
              t.newsPerSource(src.name)
            )}
          </p>
        )}

        {/* **وبابٌ صريحٌ حين يكون هناك ما يُقرأ** (D-239): الوسمُ الزمنيّ
            يعرفه من يعرف تويتر، **ومن لا يعرفه لا يجد الردودَ أبداً**.
            **ولا يظهر على صفرٍ** (D-222) — ولا رقمَ فيه لأن 💬 يحمله:
            **رقمٌ مرّتين في شريطٍ واحد ضجيج.** */}
        {replies > 0 && (
          <Link
            href={postHref}
            prefetch={false}
            className="mt-1 inline-block text-12 font-semibold text-accent hover:underline"
          >
            {t.postOpenReplies}
          </Link>
        )}

        {/* **الذيلُ في `NewsComment`** لأن صندوق الكتابة يحتاج عرضَ الصفّ
            والمقبضَ يسكن الشريط — حالةٌ واحدة لعنصرين (D-236). */}
        <div className="mt-auto">
          <NewsComment
            postKey={n.key}
            replies={replies}
            label={t.actionComment}
            locale={locale}
            before={
              /* **إعجابٌ على خبرِنا** — `post_reactions` القائم منذ
                 `news.sql` (D-224). **وهو قرارُ 🔥 المرفوض وقد صُحِّح لا
                 نُقض:** الرفضُ كان أن «🔥 هي الإعجابُ نفسه بأيقونةٍ أخرى»
                 — **فرُسمت بأيقونة الإعجاب**، عائلةً واحدة برمزٍ واحد. */
              <LikeButton
                target="post"
                postKey={n.key}
                tmdbId={n.tmdb_id}
                mediaType={n.media_type}
                likes={likes}
                likedByMe={likedByMe}
                isMine={false}
                locale={locale}
              />
            }
            after={
              <>
                <StatChip icon="chart" n={views?.get(viewKey) ?? 0} label={t.postViewsHint} />
                <ShareTitleButton path={titleHref} title={n.title} locale={locale} />
              </>
            }
          />
        </div>
      </div>

      <RowPoster
        tmdbId={n.tmdb_id}
        mediaType={n.media_type}
        title={n.title}
        posterPath={n.poster_path}
        added={added}
        state={state}
        locale={locale}
      />
    </article>
  );
}

