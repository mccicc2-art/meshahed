"use client";

import { useState, useTransition } from "react";
import { flashError } from "@/lib/toast";
import {
  toggleActivityLike,
  toggleReviewLike,
  toggleEpisodeReviewLike,
  toggleReaction,
  toggleNewsLike,
  toggleListReviewLike,
  togglePostLike,
} from "@/lib/actions";
import { getDict, type Locale } from "@/core/i18n";
import { tap } from "@/lib/haptics";
import { Icon } from "./Icon";
import { actionTailItem } from "./ui/controls";

/**
 * إعجابٌ بمراجعة، أو **بحدثِ مشاهدة** (D-124).
 *
 * الحالة تنقلب فور اللمس ثم تُكتب: الشبكة قد تأخذ نصف ثانية، والزرّ الذي
 * لا يستجيب يُلمس مرّتين. وإن فشلت الكتابة رجعت الحالة إلى ما كانت —
 * التفاؤل هنا وعدٌ لا كذب.
 *
 * ومراجعتك أنت تعرض العدد بلا زرّ: لا يُعجب المرء بنفسه، والقاعدة تمنعه
 * أصلاً في سياسة الإدراج.
 *
 * **زرٌّ واحد، وجهتان** (`target`): الصفُّ الذي يحمل تقييماً يكتب في
 * `review_likes`، وحدثُ المشاهدة في `activity_likes` بمفتاحٍ فيه يوم.
 * زرّان متطابقان شكلاً لمعنًى واحد كانا سيصيران عائلةً ثانية بلا سبب —
 * والفرق كلّه في أي فعلٍ يُنادى.
 */
export function LikeButton({
  reviewUserId = "",
  tmdbId = 0,
  mediaType = "movie",
  listId,
  postId,
  postKey,
  likes,
  likedByMe,
  isMine,
  readOnly = false,
  target = "review",
  day,
  season,
  episode,
  locale,
}: {
  /** صاحبُ الرأي — لوجهتَي المراجعة والنشاط؛ **وخبرُنا لا صاحبَ له** */
  reviewUserId?: string;
  /**
   * العملُ المُعجَبُ برأيه.
   *
   * ⚠️ **واختياريٌّ منذ D-370**: مراجعةُ قائمةٍ لا عملَ لها، **وتمريرُ
   * صفرٍ ليرضى النوعُ كذبةٌ تُقرأ معرّفاً** (D-181) — **فالوجهةُ هي التي
   * تقول أيَّ المفاتيح يُقرأ**، والافتراضُ لا يُستعمل في وجهة القائمة.
   */
  tmdbId?: number;
  mediaType?: "tv" | "movie";
  /** 🆕 **القائمةُ المُعجَبُ برأيها** (D-370) — لوجهة `listReview` وحدَها */
  listId?: string;
  /** 🆕 R255 — **منشورُ نقاشٍ في خطّ النشاط** (`talk`): قلبُه في `title_post_likes` بمعرّفه — كقلب الخيط في الغرفة */
  postId?: string;
  /** 🆕 T686 — مفتاحُ خبر لوبز: قلبُه للخبر نفسِه (الهجرة ٢٩١) لا للعمل */
  postKey?: string;
  likes: number;
  likedByMe: boolean;
  isMine: boolean;
  /**
   * **رقمٌ بلا زرّ** (D-221) — للزائر بلا حساب.
   *
   * **ولم يُعَد استعمالُ `isMine` لهذا** وإن كان السلوكُ نفسَه: **معنَيان
   * في علمٍ واحد يجعلان أوّلَ تعديلٍ غداً يمسّ الحالتين معاً**. علمٌ لكل
   * معنى، والسلوكُ يتشاركانه.
   */
  readOnly?: boolean;
  /**
   * وجهة الكتابة — الافتراضي المراجعة كي لا يتغيّر أي نداءٍ قائم.
   *
   * **و`post` هو خبرُنا نحن** (`post_reactions`، D-224): لا كاتبَ له فلا
   * `review_likes` تسعه. **وهذا هو قرار 🔥 المرفوض وقد صُحِّح لا نُقض:**
   * الرفضُ كان أن «🔥 هي الإعجابُ نفسه بأيقونةٍ أخرى» — **فالعلاجُ أن
   * تُرسم بأيقونة الإعجاب**، لا أن يُهجر الجدول. عائلةُ تفاعلٍ واحدة،
   * ورمزٌ واحد، وجدولان لأن الشيء المُعجَب به يختلف.
   */
  /**
   * 🆕 **و`listReview` رابعُها** (D-370، الهجرة ١١٣): **الشيءُ المُعجَبُ
   * به يختلف فيختلف الجدول** — `list_review_likes` بمفتاح (صاحبُ الرأي +
   * القائمة). **ورمزٌ واحدٌ وعائلةٌ واحدة** (القاعدة ٦)، والفرقُ كلُّه
   * في أيِّ فعلٍ يُنادى.
   */
  target?: "review" | "activity" | "post" | "listReview" | "talk" | "episode";
  /** 🆕 T811 — وجهةُ `episode`: موسمُ المراجعة وحلقتُها (`episode_review_likes`، الهجرة ٣٠٤) */
  season?: number;
  episode?: number;
  /** يوم الحدث (YYYY-MM-DD) — لازمٌ لوجهة النشاط وحدها */
  day?: string;
  locale: Locale;
}) {
  const t = getDict(locale);
  const [liked, setLiked] = useState(likedByMe);
  const [count, setCount] = useState(likes);
  const [pending, start] = useTransition();

  /**
   * **والصفرُ يُخفى** (D-219/D-134/D-216) — كان كلُّ صفٍّ في الخطّ يحمل
   * «❤ ٠»، **فتُقرأ الصفحةُ جداراً من أصفار** بينما جارُه `WorksTalk`
   * يُخفيها من أوّل يوم: **لغتان لرقمٍ واحد في صفحةٍ واحدة**.
   * **ورقمٌ يُقرأ خطأً أسوأ من لا رقم** — والصفرُ هنا لا يقول «لم يُعجب
   * أحد»، يقول «هذا التطبيق فارغ».
   */
  /* T610 (س٤٧ «ب» — الهجرة ٢٧٧) — رأيُك ورأيُك في قائمةٍ تُعجب بهما كأيّ إعجاب؛ `isMine` يبقى رقماً ساكناً لما سواهما (النشاط) */
  if (readOnly || (isMine && target !== "review" && target !== "listReview")) {
    /* صفرٌ بلا زرّ لا يقول شيئاً ولا يُضغط — **وأداةٌ لا تفعل ولا تخبر
       تُحذف من الصفّ** (D-138/D-142) */
    if (count === 0) return null;
    return (
      <span className="flex items-center gap-1.5 text-12 text-muted" title={t.likesLabel}>
        <Icon name="heart" size={16} />
        {/* 🆕 D-1485 (ينقض «رجّعها») — الرمزُ والرقمُ بلا كلمة: الرمزان مختلفان (قلبٌ وفقاعة) فيقول كلٌّ منهما أيَّ رقمٍ هو */}
        <span className="tabular-nums">{count}</span>
      </span>
    );
  }

  function toggle() {
    if (pending) return;
    tap(8);
    const was = liked;
    setLiked(!was);
    setCount((c) => c + (was ? -1 : 1));
    start(async () => {
      try {
        if (target === "post" && postKey) {
          await toggleNewsLike({ key: postKey, on: !was });
        } else if (target === "post") {
          await toggleReaction({ tmdbId, mediaType, on: !was });
        } else if (target === "talk") {
          await togglePostLike(postId ?? "", was);
        } else if (target === "listReview") {
          await toggleListReviewLike(reviewUserId, listId ?? "", was);
        } else if (target === "episode") {
          await toggleEpisodeReviewLike({ reviewUserId, showId: tmdbId, season: season ?? 0, episode: episode ?? 0, liked: was });
        } else if (target === "activity") {
          await toggleActivityLike(reviewUserId, tmdbId, mediaType, day ?? "", was);
        } else {
          await toggleReviewLike(reviewUserId, tmdbId, mediaType, was);
        }
      } catch (e) {
        flashError((e as Error).message);
        setLiked(was);
        setCount((c) => c + (was ? 1 : -1));
      }
    });
  }

  /* **حشوةٌ بهامشٍ سالبٍ يقابلها**: الرقمُ حين يغيب يترك رمزاً بعرض ١٦
     بكسل هدفَ لمسٍ وحيداً — **فالزرُّ يُوسَّع ولا يتحرّك**، والهامشُ متماثلُ
     الطرفين فلا ينقلب في RTL (D-033/D-216) */
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={liked}
      aria-label={t.likesLabel}
      title={t.likesLabel}
      className={actionTailItem(liked)}
    >
      {/* 🆕 **القلبُ لا الإبهام** (D-294، طلبُ أحمد: «ماتبغى علامة لايك
          ولا كلمة لايك، فقط نستخدم القلب عشان نوحّد»). **ورمزان لفعلٍ
          واحدٍ في صفحةٍ واحدة هو ما تمنعه القاعدة ٣** — الخطُّ كان
          بالإبهام والغرفةُ بالقلب. ⚖️ 🆕 **وشطرُ «لا كلمةَ بجانبه» نُقض
          بحكم أحمد** («رجّعها») — **الرمزُ باقٍ واحداً، وعادت كلمتُه**؛
          الحجّةُ كاملةً في وصفة `actionTailItem`. */}
      <Icon name={liked ? "heart-filled" : "heart"} size={16} />
      {/* **والزرُّ يبقى وإن غاب رقمُه** — الكلمةُ وحدَها فعلٌ مفهوم */}
      {count > 0 && <span className="tabular-nums">{count}</span>}
    </button>
  );
}
