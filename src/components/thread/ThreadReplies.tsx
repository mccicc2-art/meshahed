"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toggleReplyLike } from "@/lib/replyLikes";
import {
  addReviewReply,
  addNewsReply,
  addTalkPost,
  addListReviewReply,
  addEpisodeReviewReply,
  deleteMyReply,
  deleteMyEpisodeReply,
  reportEpisodeReply,
  deleteMyNewsReply,
  deleteMyTalkPost,
  deleteMyListReviewReply,
  reportReply,
  reportNewsReply,
  reportTalkPost,
  reportListReviewReply,
  togglePostLike,
  toggleReviewLike,
  votePost,
  toggleEpisode,
} from "@/lib/actions";
import { getDict, type Locale } from "@/core/i18n";
import { displayNameOf } from "@/core/people";
import { tap } from "@/lib/haptics";
import { useKeyboardOpen } from "@/lib/useKeyboard";
import { KeyboardDock } from "@/components/ui/KeyboardDock";
import { THREAD_WRITE_EVENT } from "./ThreadShell";
import { Icon } from "../Icon";
import { Avatar } from "../Avatar";
import { Composer } from "../Composer";
import type { PersonLite } from "@/core/people";
import { ReplyItem, TEMP, type ThreadReply } from "./ReplyItem";
import { TalkEpisodeBar } from "./TalkEpisodeBar";
import { TalkTvBar } from "./TalkTvBar";
import { talkEpisodeKey, type EpisodeRef, type EpisodeStat } from "@/core/talkEpisodes";
import { bulletinFacts, bulletinName } from "@/core/bulletinLine";
import type { PickedTitle } from "../TitleSearchSheet";

/** 🆕 D-1443 — العملُ الملتقَط من ورقة البحث بشكل بطاقة النقاش */
const shareOfPick = (p: PickedTitle): NonNullable<ThreadReply["share"]> => ({ media_type: p.kind, tmdb_id: p.id, title: p.title, poster_path: p.posterPath });
import { isPlus } from "@/core/plan";
import { focusView } from "@/core/threadOrder";

/**
 * **خيطُ الردود — واحدٌ لكلِّ ما يُردّ عليه في Loopz** (D-242).
 *
 * ================= لماذا مكوّنٌ واحد بهدفَين =================
 *
 * كانا اثنين: `TalkThread` لرأي إنسان و`NewsThread` لنشرةٍ منّا،
 * **وكتبتُ يومها أن «ما تحتهما يفترق كلَّه»** (D-236). **وكان تبريراً
 * لا حجّة:** ما افترق **وجهةُ الكتابة وحدها** — أربعةُ أفعالٍ مقابل
 * أربعة، **وكلُّ ما فوقها واحد**: نفسُ الصفّ، ونفسُ التفاؤل، ونفسُ
 * المصالحة، ونفسُ حدِّ العمق. **ونسختان من منطقٍ واحد تفترقان عند أوّل
 * إصلاح** — وقد وقع: عيبُ «الردّ مرّتين» كان في الاثنين وأُصلح مرّتين.
 *
 * **فالهدفُ وسيطٌ لا عَلَم:** `target` يقول **إلى أين تُكتب**، ولا شيءَ
 * غيرَه يتفرّع. **وعَلَمٌ يقلب أربعةَ نداءات ليس عَلَماً، هو وسيط.**
 *
 * ================= وخيطان لا واحد، والفرقُ قرارُ أحمد =================
 *
 * **الرأيُ والنشرةُ خيطٌ مسطّحٌ كتويتر**: ردٌّ على ردٍّ **لا يُزاح** بل
 * يحمل سطرَ «رداً على فلان» (`ReplyingTo`)، والترتيبُ زمنيٌّ واحد
 * فيُقرأ نزولاً — **لا يبحث القارئُ عن مكانه في شجرة.**
 *
 * **والنقاشُ شجرةٌ كـReddit** (D-257، طلبُ أحمد بنصّه: «طريقة النقاش
 * والردود ما ألغيها، تكون مثل Reddit لا مثل تويتر»). **ولماذا يختلفان
 * وهما ردود؟** لأن السؤالَ يختلف: تحت رأيٍ واحد **الردودُ كلُّها ردٌّ
 * على ذلك الرأي** فالتسطيحُ صادق؛ **وفي غرفةٍ بلا صاحبٍ تتفرّع الجُمَل
 * إلى أحاديثَ** — ومن سطّحها خلط ثلاثةَ حواراتٍ في عمود.
 *
 * **والإزاحةُ ثلاثُ درجاتٍ ثم تقف** — لا لأن القاعدة تمنع فحسب (حارسُ
 * العمق، الهجرة ٧٨)، **بل لأن كل درجةٍ تأكل من عرض الهاتف** والرابعةُ
 * تجعل الكلمةَ في السطر. **والخطُّ الرأسيُّ على الحافّة هو ما يقول
 * «هذه تتبع تلك»** — وهو خطُّ Reddit نفسُه.
 *
 * ================= وصندوقُ الكتابة صفٌّ لا زرّ =================
 *
 * وجهُك ثم «اكتب ردّك…» بعرض الصفّ، **بهيئة صفِّ الردّ نفسِه** — فما
 * ستكتبه يبدو حيث سيقع. **وهو سطرُ تويتر تحت المنشور حرفاً.**
 */
export type ReplyTarget =
  /* 🆕 T811 — `season`/`episode` معاً: مراجعةُ حلقة — الردودُ في جدولها (الهجرة ٣٠٤) لا في ردود مراجعة العمل */
  | { kind: "review"; reviewUserId: string; tmdbId: number; mediaType: "tv" | "movie"; season?: number; episode?: number }
  | { kind: "post"; postKey: string }
  /**
   * **غرفةُ نقاشٍ** (D-257) — ولا `reviewUserId` لها: **الغرفةُ لا صاحبَ
   * لها**، ومرساتُها العملُ نفسُه. **والعنوانُ والملصقُ والغلافُ يُمرَّرون
   * ليُكتبوا مع الصفّ** (انظر `addTalkPost`).
   */
  /**
   * 🆕 **مراجعةُ قائمة** (D-370، الهجرة ١١٣) — **رابعُ ما يُردّ عليه في
   * Loopz، وأوّلُ ما لا عملَ له ولا صفحةَ خاصّة.**
   *
   * **ولا صفحةَ ثالثة**: مراجعةُ العمل تُفتح في `‎/review/…`، **ومراجعةُ
   * القائمة بيتُها تبويبُ تقييمات صفحتها** (D-333/D-334: **بابٌ واحدٌ
   * للقائمة**، وقد حُذفت المعاينةُ المنبثقة لهذا بعينه). **فالخيطُ يُفتح
   * تحت الرأي المضغوط وحدَه** — واحدٌ في الشاشة لا عشرة (علّةُ D-242).
   */
  | { kind: "listReview"; reviewUserId: string; listId: string }
  | {
      kind: "talk";
      tmdbId: number;
      /** 🆕 R60 — و`general` لـ«النقاش العام» (`tmdbId = 0`، الهجرة ٢١٩): غرفةٌ بلا عملٍ ولا حلقاتٍ ولا مراجعات */
      mediaType: "tv" | "movie" | "general";
      title?: string | null;
      posterPath?: string | null;
      backdropPath?: string | null;
    };

/** أقصى إزاحةٍ بصريّة — وحارسُ القاعدة يقف عندها أيضاً (الهجرة ٧٨) */
const MAX_DEPTH = 3;

/** 🆕 **كم ردّاً يُعرض تحت الجذر قبل «عرض المزيد»** (D-535) */
const PEEK = 3;

export function ThreadReplies({
  target,
  replies,
  me,
  locale,
  signedIn,
  likes,
  votes,
  translations,
  seasons,
  watchedEps,
  myState,
  mentioned,
}: {
  target: ReplyTarget;
  /** 🆕 T504 — أسماءُ `@` المكتوبة في الصفحة وهي حساباتٌ قائمة (`realMentions`) — تُرسم روابطَ ولو لم يكتب أصحابُها هنا */
  mentioned?: string[];
  /** 🆕 D-1495 — مواسمُ المسلسل لمنتقي الحلقة (الغرفةُ وحدَها؛ فارغةٌ للأفلام) */
  seasons?: { season: number; episodes: number }[];
  /** 🆕 D-1508 — حلقاتُ المسلسل التي شاهدها القارئ (`s:e`) — غرفةُ ما لم يشاهده مغطّاة */
  watchedEps?: string[];
  /** 🆕 R54 — «شاهدته» / «في مكتبتك» في سطر العدد (كانت شاراتٍ في الصفحة تحت الغلاف) */
  myState?: "watched" | "library" | null;
  replies: ThreadReply[];
  /**
   * 🆕 **إعجاباتُ المشاركات — عدداً وحالةً** (D-289، الهجرة ٩٠).
   * **تصل من الخادم في نداءٍ واحدٍ للغرفة** (D-205)، **وتغيب في
   * السطحين الآخرين** (الرأي والنشرة) فلا يُرسم زرّ.
   */
  likes?: { counts: Record<string, number>; mine: string[] };
  /**
   * 🆕 **أصواتُ المشاركات** (D-305، الهجرة ٩٤) — نمطُ `likes` حرفاً:
   * **من الخادم في نداءٍ واحد، وتغيب في السطحين الآخرين** فلا سهمَ
   * يُرسم. **والترتيبُ وقع في الصفحة قبل الوصول** — انظر رأسَها.
   */
  votes?: { scores: Record<string, number>; mine: Record<string, number> };
  /** 🆕 **ترجماتُ المتون بلغة القارئ** (D-307) — بمفتاح المشاركة، من الخادم */
  translations?: Record<string, string>;
  /** وجهي واسمي — **لصفّ الكتابة وللنسخة التفاؤلية** (D-241) */
  me: { name: string; avatar: string | null } | null;
  locale: Locale;
  signedIn: boolean;
}) {
  const t = getDict(locale);
  /* 🆕 D-1495/D-1496 — نقاشُ الحلقات: الحلقةُ المختارة (`null` = «الكل»، وعليها تفتح الغرفة)، «حرق الأحداث»، و«الأحدث ⌄» */
  const [pick, setPick] = useState<EpisodeRef | null>(null);
  const [revealAll, setRevealAll] = useState(false);
  const [talkSort, setTalkSort] = useState<"latest" | "active">("latest");
  /* 🆕 D-1508 — «عام» و«الحلقات» للمسلسل (أحمد ٢١ أكتوبر)، وموسمُ القائمة، وما شاهده القارئ (يُضاف إليه «شاهدتها» محلّيّاً) */
  const [talkTab, setTalkTab] = useState<"general" | "episodes">("general");
  const [epSeason, setEpSeason] = useState<number | null>(null);
  const [seenEps, setSeenEps] = useState<ReadonlySet<string>>(() => new Set(watchedEps ?? []));
  const [added, setAdded] = useState<ThreadReply[]>([]);
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  /** الصندوقُ المفتوح: `""` للمنشور نفسِه، أو معرّفُ ردٍّ يُردّ عليه */
  const [open, setOpen] = useState<string | null>(null);
  /* 🆕 T544 — زرُّ الردود في شريط أفعال المراجعة/النشرة (`ThreadReplyButton`) يفتح الصندوقَ نفسَه الذي يفتحه القلم */
  useEffect(() => {
    const onWrite = () => setOpen("");
    window.addEventListener(THREAD_WRITE_EVENT, onWrite);
    return () => window.removeEventListener(THREAD_WRITE_EVENT, onWrite);
  }, []);
  const [error, setError] = useState<string | null>(null);
  /* 🆕 **قياسٌ واحدٌ للكيبورد يقرؤه المرسى والقلم** (D-359) — خرج إلى
     `lib/useKeyboard` عند قارئه الثاني (D-002). */
  const kbOpen = useKeyboardOpen();
  /* 🆕 **مسارُ الصفحة الحيّ** (D-361) — يسافر مع الصوت ليُبطل نسخةَ هذه
     الصفحة وحدَها لا صفحةً مسمّرةً في الفعل. */
  const pathname = usePathname();
  /* 🆕 R55 — **صفحةُ المنشور / الردّ** (أحمد ٢١ أكتوبر: «اضغط عالرد ويفتح صفحة الرد واقرا الردود عليها»): `?r=<id>` في الغرفة.
     تُفتح بـ`history.pushState` لا بتنقّلٍ إلى الخادم — الخيطُ كلُّه هنا أصلاً، فالصفحةُ ترسم فوراً و«رجوع» المتصفّح خطوةٌ واحدة */
  const search = useSearchParams();
  const focusId = target.kind === "talk" ? search.get("r") : null;
  /* 🆕 T509 — **الإشعارُ يفتح على الردِّ نفسِه** (أحمد «١٤ ب»): في المراجعة والخبر والقائمة `?r=` لا صفحةَ له — الصفحةُ تنزل
     إليه وتُضيئه لحظة، فيرى القارئُ ما جاء من أجله بين عشرات الردود */
  const flashId = target.kind !== "talk" ? search.get("r") : null;
  useEffect(() => {
    if (!flashId || !/^[0-9a-f-]{36}$/i.test(flashId)) return;
    const el = document.getElementById(`reply-${flashId}`);
    if (!el) return;
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    /* الإضاءةُ صنفٌ على العنصر لا حالةٌ في المكوّن: تُرسم مرّةً ثمّ تنطفئ دون إعادة رسم الخيط */
    el.classList.add("bg-accent/10");
    const tm = window.setTimeout(() => el.classList.remove("bg-accent/10"), 1800);
    return () => window.clearTimeout(tm);
  }, [flashId]);
  const router = useRouter();
  const openRow = (id: string) => {
    if (target.kind !== "talk" || id === focusId || id.startsWith(TEMP)) return;
    tap(6);
    /* 🆕 R56 — المراجعةُ تُفتح في صفحتها؛ ردودُها هناك لا في النقاش (أحمد: «اذا كتبت ف نقاش العمل لا يظهر في ريفيو») */
    const rv = whole.find((x) => x.replyId === id)?.review;
    if (rv) {
      router.push(`/review/${target.mediaType}/${target.tmdbId}/${rv.userId}`);
      return;
    }
    setOpen(null);
    window.history.pushState(null, "", `${pathname}?r=${encodeURIComponent(id)}`);
    window.scrollTo({ top: 0 });
  };
  /**
   * 🆕 **الفروعُ مطويّةٌ حتى تُفتح** (D-284، طلبُ أحمد: «الردود الي في ردّ
   * الشخص المفروض ما تظهر على طول، لازم فيه سهم توسيع»).
   *
   * **والعطلُ الذي رآه:** خيطٌ فيه ثلاثةُ ردودٍ متداخلة يفتح الصفحةَ
   * على شجرةٍ كاملة، **فيقرأ القارئُ حواراً جانبيّاً قبل أن يرى بقيّة
   * الغرفة** — والصفحةُ صارت أطولَ مما تقول.
   * **والمطويُّ يُعلن عددَه** فلا يُخفى شيءٌ بلا إشارة (D-138: أداةٌ لا
   * تُرى لا توجد).
   * ⚠️ **وما كتبتَه أنت يُفتح فوراً**: من ردّ ثم رأى ردَّه مطويّاً ظنّ
   * أنه لم يُرسَل (D-241/D-251).
   *
   * 🆕 **ويُطوى بعد أن يُفتح** (D-287، سؤالُ أحمد: «بعد ما فتحتها وين
   * الزرُّ الي قفلها؟»). **وزرٌّ يفتح ولا يُغلق ليس مفتاحاً** — **ومن فتح
   * فرعاً بالخطأ كان عليه أن يعيد تحميل الصفحة ليخفيه** (D-047:
   * «تراجَع بعد» يقتضي وجودَ تراجُع).
   *
   * ⚠️ **والمجموعةُ تحمل «ما قلبه القارئ» لا «ما هو مفتوح»** — لأن
   * الافتراضَ نفسَه يختلف من فرعٍ لفرع (فرعٌ فيه ردُّك مفتوحٌ ابتداءً).
   * **فالمحسوبُ `toggled ? !auto : auto`** — **ومجموعةٌ تعني «مفتوح»
   * كانت ستمنع أحمد من طيّ فرعه هو**، وهو بالضبط الفرعُ الذي في لقطته.
   */
  const [toggled, setToggled] = useState<Set<string>>(new Set());

  /**
   * 🆕 **الجذورُ التي فُتحت ذرّيّتُها كاملةً** (D-535) — **ولا طيَّ
   * بعدها**: «عرض المزيد» يُكمل قائمةً، **ومن قرأ لا يُطلب منه أن
   * يُخفي ما قرأ** — والطيُّ الكاملُ باقٍ في «إخفاء الردود» فوقها.
   */
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  /**
   * 🆕 **قلبُ الإعجاب تفاؤليّاً** (D-289/D-241): الخريطةُ تحمل **الفرقَ
   * عن الخادم لا الرقمَ نفسَه** — `+1` أو `-1` — **فما يصل من الخادم
   * يبقى هو المصدر، والفرقُ يُضاف إليه.**
   * **ورقمٌ محليٌّ كاملٌ كان سيتجمّد** يوم يتغيّر الخادمُ تحته.
   */
  const [likeDelta, setLikeDelta] = useState<Record<string, number>>({});
  const serverMine = new Set(likes?.mine ?? []);
  const likedNow = (id: string) => {
    const d = likeDelta[id];
    return d === undefined ? serverMine.has(id) : d > 0;
  };
  const likesNow = (id: string) =>
    Math.max(0, (likes?.counts[id] ?? 0) + (likeDelta[id] ?? 0));

  function like(id: string) {
    const was = likedNow(id);
    tap(8);
    /* **الحالةُ تنقلب فور اللمس ثم تُكتب** — وزرٌّ لا يستجيب يُلمس
       مرّتين (سيرةُ `LikeButton`). **وإن فشلت الكتابة رجعت.** */
    setLikeDelta((d) => ({ ...d, [id]: was ? -1 : 1 }));
    /* 🆕 R56 — مراجعةُ صفحة العمل في «عام»: قلبُها في جدول المراجعات لا المنشورات */
    const rv = all.find((x) => x.replyId === id)?.review;
    /* 🆕 T509 — ردٌّ تحت تعليقٍ أو تحت خبر: جدولُه (الهجرة ٢٥٩) لا جدولُ المنشورات */
    const req =
      rv && target.kind === "talk" && target.mediaType !== "general"
        ? toggleReviewLike(rv.userId, target.tmdbId, target.mediaType, was)
        : target.kind === "review" || target.kind === "post"
          ? toggleReplyLike(target.kind === "review" ? "review" : "news", id, was)
          : togglePostLike(id, was);
    void req.catch(() => {
      setLikeDelta((d) => ({ ...d, [id]: was ? 1 : -1 }));
      setError(t.errorTitle);
    });
  }

  /**
   * 🆕 **حالةُ الصوت التفاؤليّة — قيمةٌ لا فرق** (D-305). الإعجابُ
   * ثنائيٌّ ففرقُه `±1` يكفي؛ **والصوتُ ثلاثيٌّ** (فوق/تحت/لا شيء)
   * **وفرقُ قفزةٍ من -١ إلى ١ اثنان** — فتُخزَّن **قيمتي الجديدة**
   * ويُشتقّ الفرقُ منها ومن قيمة الخادم. **والمجموعُ لا يُعاد ترتيبُ
   * الشاشة به تحت الإصبع** (D-008) — الترتيبُ للفتحة التالية.
   */
  const [voteNow, setVoteNow] = useState<Record<string, number>>({});
  const myVoteOf = (id: string) => voteNow[id] ?? votes?.mine[id] ?? 0;
  const scoreOf = (id: string) =>
    (votes?.scores[id] ?? 0) + (myVoteOf(id) - (votes?.mine[id] ?? 0));

  function vote(id: string, v: -1 | 0 | 1) {
    const was = myVoteOf(id) as -1 | 0 | 1;
    tap(8);
    setVoteNow((d) => ({ ...d, [id]: v }));
    /* 🆕 **والمسارُ يسافر مع الصوت** (D-361): الفعلُ يعرف الصفَّ ولا يعرف
       الصفحةَ التي يُقرأ فيها — **والصفوفُ الثلاثة تُقرأ من ثلاثة مسارات**
       (الغرفة · النشرة · الريفيو) — **فيُمرَّر المسارُ الحيُّ ويُحرَس في
       الخادم** (D-257: هدفٌ ثالثٌ وسيطٌ لا نسخة). */
    void votePost(id, v, pathname).catch(() => {
      setVoteNow((d) => ({ ...d, [id]: was }));
      setError(t.errorTitle);
    });
  }

  /* **الحمولةُ تغلب النسخةَ المحلّية** (D-241): ما ظهر معرّفُه من الخادم
     تسقط نسختُه هنا — فلا يظهر الردُّ مرّتين. */
  const fromServer = new Set(replies.map((r) => r.replyId));
  const whole = [...replies, ...added.filter((a) => !fromServer.has(a.replyId))].filter((r) => !removed.has(r.replyId));
  /* 🆕 D-1508 — المسلسلُ بمستويين: «عام» بلا حلقةٍ ولا نشرات، وغرفةُ الحلقة كلامُها بلا نشرتها (والردُّ على النشرة يصعد جذراً)،
     وقائمةُ «الحلقات» بلا خيط. الفيلمُ كما كان (D-1495) */
  const tvTalk = target.kind === "talk" && target.mediaType === "tv" && (seasons?.length ?? 0) > 0;
  const epList = tvTalk && talkTab === "episodes" && !pick;
  const bulletinIds = new Set(whole.filter((r) => r.kind).map((r) => r.replyId));
  const all = (focusId ? whole : whole
    .filter((r) =>
      !tvTalk
        ? !pick || (r.season === pick.season && r.episode === pick.episode)
        : pick
          ? !r.kind && r.season === pick.season && r.episode === pick.episode
          : talkTab === "general"
            ? !r.kind && (r.season == null || r.episode == null)
            : false,
    )
    .map((r) => (tvTalk && pick && r.parentId && bulletinIds.has(r.parentId) ? { ...r, parentId: null } : r)))
    /* **ترتيبٌ زمنيٌّ واحدٌ للخيط كلِّه** — لا شجرة. وصفحةُ السطر تقرأ الخيطَ كاملاً (رابطٌ مباشرٌ إلى ردٍّ في حلقةٍ لا يعرف منتقيها) */
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  /* 🆕 D-1508 — أرقامُ «الحلقات»: ما قيل في كلِّ حلقة (بلا النشرات) ووقتُ آخره، وآخرُ حلقةٍ نشرها لوبز، واسمُ كلِّ حلقة من نشرتها */
  const epStats = new Map<string, EpisodeStat>();
  let latestEp: EpisodeRef | null = null;
  const epInfo = new Map<string, { name: string | null; vote: string | null; runtime: string | null }>();
  if (tvTalk) {
    for (const r of whole) {
      if (r.season == null || r.episode == null) continue;
      const k = talkEpisodeKey(r.season, r.episode);
      if (r.kind) {
        if (!latestEp || r.season > latestEp.season || (r.season === latestEp.season && r.episode > latestEp.episode)) latestEp = { season: r.season, episode: r.episode };
        const f = bulletinFacts(r.data ?? null, t);
        epInfo.set(k, { name: bulletinName(r.kind ?? null, r.data ?? null, locale), vote: f.vote, runtime: f.runtime });
        continue;
      }
      const cur = epStats.get(k) ?? { count: 0, last: null };
      cur.count += 1;
      if (!cur.last || r.createdAt > cur.last) cur.last = r.createdAt;
      epStats.set(k, cur);
    }
  }
  const unwatchedRoom = !!pick && tvTalk && !seenEps.has(talkEpisodeKey(pick.season, pick.episode));
  function markEpWatched(ep: EpisodeRef) {
    const k = talkEpisodeKey(ep.season, ep.episode);
    const set = (on: boolean) =>
      setSeenEps((s0) => {
        const n = new Set(s0);
        if (on) n.add(k);
        else n.delete(k);
        return n;
      });
    set(true);
    if (target.kind !== "talk") return;
    void toggleEpisode({ showTmdbId: target.tmdbId, season: ep.season, episode: ep.episode, runtime: null, watched: true, title: target.title, posterPath: target.posterPath }).catch(() => {
      set(false);
      setError(t.errorTitle);
    });
  }

  /* 🆕 D-1443 — من كتب هنا يُمنشَن: `@اسمه` في متنٍ رابطٌ إلى صفحته (والخادمُ يدفع له «ذكرك») */
  /* 🆕 T504 — ومن ذُكر وهو حسابٌ قائمٌ ولم يكتب هنا (`mentioned` من الخادم — `realMentions`) رابطٌ أيضاً */
  const mentionNames = new Set([
    ...all.map((r) => r.username?.toLowerCase()).filter((n): n is string => !!n),
    ...(mentioned ?? []),
  ]);
  /* 🆕 T504 — اقتراحُ المنشن في الصندوق (أحمد «١٣ أ»): من كتبوا هنا أوّلاً (ثمّ من أتابعهم وأيُّ عضو — `MentionSuggest`) */
  const mentionPeople: PersonLite[] = [];
  {
    const seen = new Set<string>();
    for (const r of whole) {
      if (r.isMine || r.kind || !r.username || r.hide_name || seen.has(r.authorId)) continue;
      seen.add(r.authorId);
      mentionPeople.push({ id: r.authorId, nickname: r.nickname, username: r.username, avatar_url: r.avatar_url, hide_name: r.hide_name });
    }
  }

  /**
   * 🆕 **ثم الجذورُ بالأصوات حيث توجد** (D-305، نصُّ أحمد: «أكثر ردّ
   * عنده أسهم يكون فوق واللي بالسالب ينزل تحت — فهذا شي يسهّل القراءة»).
   *
   * **بأرقام الخادم لا بالحالة التفاؤليّة عمداً**: ترتيبٌ يقرأ صوتَك
   * لحظةَ ضغطه **يقفز بالرسالة من تحت إصبعك وأنت تقرؤها** (D-008/D-301)
   * — **فالصوتُ الجديد يُرى رقماً، ويُرتَّب في الفتحة التالية.** وهو
   * عقدُ الدبّوس حرفاً.
   *
   * **والفرزُ مستقرٌّ** (ضمانةُ اللغة): المتساوون — وكلُّ الأبناء —
   * **يبقون بترتيب الزمن.** **وموضعُ الابن في المصفوفة لا يغيّر أباه**:
   * الشجرةُ تُبنى من `parentId` لا من الجوار.
   */
  /**
   * 🆕 **وردُّ صاحب بلس على رأيٍ يكون من أوائل الردود** (D-834، حكمُ
   * أحمد: «رد صاحب البلس على رفيو الأشخاص يكون من أوائل الردود **فقط
   * لا غير** — وفي مكانٍ آخر لن نميّزه، يكفيك جنب اسمه مكتوب بلس»).
   *
   * 🔑 **وحدُّها خيوطُ الآراء وحدَها**: `review` و`listReview` — **وهما
   * وجهان لشيءٍ واحدٍ عند القارئ** (رأيُ شخصٍ يُردّ عليه)، **وقاعدتان
   * لشيءٍ واحدٍ خلل** (D-145). **وغرفةُ النقاش والمنشورُ لا تُمسّان**:
   * **تلك ترتّب بالأصوات بحكمه** (D-305) — **وامتيازٌ يعلو صوتَ
   * الناس يفسد الترتيبَ الذي طلبه هو.**
   *
   * ⚠️ **والجذورُ وحدَها تُقسم** (نفسُ حجّة الأصوات أدناه): **مقارنٌ
   * يمسّ الأبناءَ يكسر الشجرة** — **وموضعُ الابن في المصفوفة لا يغيّر
   * أباه، لكنّ ترتيبَ إخوته يتبع المصفوفة.**
   * ⚠️ **والفرزُ مستقرّ**: المتساوون يبقون بترتيب الزمن — **فالقاعدةُ
   * تُقدّم ولا تُعيد الترتيب.**
   * ⚠️ **و`plan` في الصفّ يكفي**: العرضُ العامُّ يخفضه إلى `free` عند
   * انقضاء المدّة (الهجرة ١٥٦) — **فلا تاريخَ يُقرأ هنا ولا نداءَ
   * ثانٍ.**
   */
  if (!votes && (target.kind === "review" || target.kind === "listReview")) {
    const roots = all.filter((r) => !r.parentId);
    const kidsOf = all.filter((r) => r.parentId);
    const first = roots.filter((r) => isPlus(r));
    const rest = roots.filter((r) => !isPlus(r));
    if (first.length > 0 && rest.length > 0) {
      all.splice(0, all.length, ...first, ...rest, ...kidsOf);
    }
  }

  if (target.kind === "talk") {
    /* 🆕 D-1496 — **الغرفةُ بزرّ «الأحدث ⌄»** (لقطةُ أحمد): الجذورُ أحدثُها أوّلاً، أو بالتفاعل (قلوبٌ وأصواتٌ وردود، بأرقام
       الخادم لا التفاؤل — فلا يقفز سطرٌ تحت الإصبع، D-008)؛ والردودُ بعدها بزمنها. يحلّ محلَّ ترتيب الأصوات وحدَها (D-305) */
    const roots = all.filter((r) => !r.parentId);
    const children = all.filter((r) => r.parentId);
    const replyN = new Map<string, number>();
    for (const c of children) if (c.parentId) replyN.set(c.parentId, (replyN.get(c.parentId) ?? 0) + 1);
    const newest = (a: ThreadReply, b: ThreadReply) => b.createdAt.localeCompare(a.createdAt);
    const weight = (r: ThreadReply) => (likes?.counts[r.replyId] ?? 0) + Math.max(0, votes?.scores[r.replyId] ?? 0) + (replyN.get(r.replyId) ?? 0);
    roots.sort(talkSort === "latest" ? newest : (a, b) => weight(b) - weight(a) || newest(a, b));
    all.splice(0, all.length, ...roots, ...children);
  } else if (votes) {
    /* ⚠️ **قسمةٌ ثم دمجٌ، لا مقارنٌ مشروط**: مقارنٌ يرجع صفراً لكلِّ
       زوجٍ فيه ابنٌ **ليس ترتيباً متعدّياً** — والفرزُ به غيرُ معرَّف.
       فتُفرز الجذورُ وحدَها ويُعاد بناءُ المصفوفة. */
    const roots = all.filter((r) => !r.parentId);
    const children = all.filter((r) => r.parentId);
    roots.sort(
      (a, b) => (votes.scores[b.replyId] ?? 0) - (votes.scores[a.replyId] ?? 0),
    );
    all.splice(0, all.length, ...roots, ...children);
  }

  const nameOf = new Map(all.map((r) => [r.replyId, displayNameOf(r, t.anonymousUser)]));

  /** شجرةٌ أم عمود؟ **القرارُ من الهدف لا من وسيطٍ يمرّره المستدعي** */
  const nested = target.kind === "talk";
  /* 🆕 R264 — كلمةُ «اكتب» واحدةٌ للقلم وللصندوق الظاهر على الحاسوب */
  const writeLabel = pick && tvTalk ? t.talkWriteAboutEpisode(pick.episode) : tvTalk ? t.talkWriteAboutShow : nested ? t.talkRoomPlaceholder : t.postReplyPlaceholder;

  /* **الشجرةُ تُبنى في تمريرةٍ واحدة** — والأبناءُ يرثون ترتيبَ `all`
     الزمنيّ، **فحديثٌ متفرّعٌ يُقرأ داخلَ فرعه بترتيب وقوعه.**
     **واليتيمُ جذر**: من حُذف أبوه محليّاً لا يختفي معه بلا أثر. */
  const byId = new Set(all.map((r) => r.replyId));
  const kids = new Map<string, ThreadReply[]>();
  const roots: ThreadReply[] = [];
  /* 🆕 **وعمقُ الحوار يُحسب هنا لا يُشتقّ من الرسم** (D-535): الرسمُ
     صار درجةً واحدة، **وحارسُ القاعدة (الهجرة ٧٨) ما زال يعدّ ثلاثاً**
     — **ورقمٌ يخدم سؤالين مختلفين يُخطئ أحدَهما.** والأبُ يسبق ابنَه
     في `all` (الترتيبُ زمنيّ، ولا يُكتب ردٌّ قبل من يردّ عليه). */
  const depthOf = new Map<string, number>();
  for (const r of all) {
    if (nested && r.parentId && byId.has(r.parentId)) {
      const list = kids.get(r.parentId);
      if (list) list.push(r);
      else kids.set(r.parentId, [r]);
      depthOf.set(r.replyId, (depthOf.get(r.parentId) ?? 0) + 1);
    } else {
      roots.push(r);
      depthOf.set(r.replyId, 0);
    }
  }
  /* 🆕 R55 — هدفُ الكتابة في صفحة السطر: السطرُ نفسُه، أو أقربُ أبٍ تحت حارس العمق (الهجرة ٧٨) — فلا تصير منشوراً في الغرفة */
  let focusTarget: string | null = null;
  if (focusId && nested) {
    const parentOf = new Map(all.map((r) => [r.replyId, r.parentId ?? null]));
    let cur: string | null = parentOf.has(focusId) ? focusId : null;
    while (cur && (depthOf.get(cur) ?? 0) >= MAX_DEPTH) cur = parentOf.get(cur) ?? null;
    focusTarget = cur;
  }

  return (
    <>
      {error && (
        <p role="alert" className="py-2 text-xs text-[color:var(--error)]">
          {error}
        </p>
      )}

      {/* 🆕 D-1495 — أدواتُ الغرفة فوق الخيط (الحلقة · «حرق الأحداث» · العددُ و«الأحدث ⌄») */}
      {tvTalk && !focusId ? (
        <TalkTvBar
          locale={locale}
          tvId={target.kind === "talk" ? target.tmdbId : 0}
          seasons={seasons ?? []}
          tab={talkTab}
          onTab={(x) => {
            setTalkTab(x);
            setPick(null);
          }}
          pick={pick}
          onPick={(p) => {
            if (p) setTalkTab("episodes");
            setPick(p);
          }}
          season={epSeason}
          onSeason={setEpSeason}
          stats={epStats}
          latest={latestEp}
          episodeOf={(p) => epInfo.get(talkEpisodeKey(p.season, p.episode)) ?? null}
          watched={seenEps}
          signedIn={signedIn}
          onWatched={markEpWatched}
        />
      ) : null}
      {target.kind === "talk" && !epList && !focusId ? (
        <TalkEpisodeBar
          locale={locale}
          seasons={tvTalk ? [] : (seasons ?? [])}
          pick={tvTalk ? null : pick}
          onPick={setPick}
          revealAll={revealAll}
          onReveal={() => setRevealAll((v) => !v)}
          count={all.filter((r) => !r.kind).length}
          sort={talkSort}
          onSort={setTalkSort}
          covered={!!pick && tvTalk && !revealAll && !seenEps.has(talkEpisodeKey(pick.season, pick.episode))}
          myState={myState ?? null}
        />
      ) : null}

      {/* 🆕 R264 — **صندوقُ الكتابة ظاهرٌ أعلى الخيط على الحاسوب** (أحمد ١٨ نوفمبر — الغرفة «أ»): ليس صندوقاً ثانياً — هو
          البابُ نفسُه الذي يفتحه القلمُ العائم (`setOpen("")`)، مرسوماً حيث تقع العينُ على الشاشة الواسعة. والقلمُ يغيب
          هناك (`desk:hidden`) فلا بابان. والجوالُ كما هو: القلمُ وحده. */}
      {signedIn && open !== "" && !focusId ? (
        <button
          type="button"
          onClick={() => setOpen("")}
          className="hidden desk:flex w-full items-center gap-3 my-3 rounded-2xl border border-border bg-surface px-3.5 py-2.5 text-start hover:border-accent transition"
        >
          <Avatar src={me?.avatar ?? null} name={me?.name ?? ""} size={32} alt="" />
          <span className="min-w-0 flex-1 truncate text-14 text-muted">{writeLabel}</span>
          <Icon name="edit" size={18} className="shrink-0 text-accent" />
        </button>
      ) : null}

      {/* ===== الردود ===== */}
      {focusId ? (
        focusPage(focusId)
      ) : epList ? null : all.length === 0 ? (
        <p className="py-10 px-5 text-center text-sm text-muted leading-relaxed">
          {pick ? t.talkEpisodeEmpty : tvTalk ? t.talkGeneralEmpty : nested ? t.talkRoomEmpty : t.postNoReplies}
        </p>
      ) : (
        roots.map((r) => node(r))
      )}

      {/* ===== صفُّ الكتابة — في قاع الصفحة (D-284) =====
          **طلبُ أحمد بلقطةٍ من X: «مكان كتابتي للتعليق خلّه تحت جدًّا في
          أسفل الصفحة».**

          **وكان فوق الردود، وهو موضعٌ يقلب معنى الصفحة**: أوّلُ ما تراه
          دعوةٌ لتكتب، **قبل أن تقرأ سطراً واحداً ممّا كُتب** — والغرفةُ
          سطحُ قراءةٍ يجوز أن يُكتب فيه، لا سطحُ كتابةٍ تحته أرشيف.
          **والقاعُ هو عُرف تويتر وX وReddit** — ولِما له عُرفٌ راسخ
          يُنسخ (D-150/D-242).

          ⚠️ **و`sticky` لا `fixed`**: `fixed` يخرج من عمود القراءة
          فيمتدّ بعرض الشاشة على اللوح، **و`sticky` يرث عرضَ أبيه**.
          ⚠️ **ويجلس فوق الشريط السفليّ لا تحته**: الشريطُ `fixed` بارتفاعٍ
          ثابتٍ زائدَ المنطقةِ الآمنة، **فالإزاحةُ تحسبه** — ويسقط
          الحسابُ من `md:` فصاعداً حيث يختفي الشريط (`md:hidden`).
          **وأداةٌ تختفي خلف أخرى أسوأُ من أداةٍ غائبة** (D-138). */}
      {/* 🔴 🆕 **زرُّ الكتابة صار علامةً عائمةً** (D-305، طلبُ أحمد
          بلقطتين: دائرةٌ على شريط «Join the discussion…» عندنا وقلمٌ
          عائمٌ من التطبيق الآخر — «احذف هذي حقّة الكتابة اللي عندنا
          وخلّها مثل الموقع الثاني، علامة بتكون أفضل»).

          **وحجّتُه تُقاس**: الشريطُ كان يحجز صفّاً كاملاً بعرض الشاشة
          **وخطَّ حدٍّ فوقه** — **دعوةٌ دائمةُ الحضور لفعلٍ نادرِ
          الوقوع**، وآخرُ رسالةٍ في الغرفة تختفي خلفه (D-266: أرخصُ
          عنصرٍ هو الذي لا يُرسم). **والقلمُ يقول «اكتب» بلا سطر.**

          ⚠️ **وإذا فُتح الصندوقُ عاد الشريطُ كما كان** — الكتابةُ نفسُها
          تحتاج العرضَ كلَّه، **والعلامةُ بابٌ لا غرفة.**
          ⚠️ **والموضعُ `end` المنطقيّ** (D-216): يمينٌ في LTR ويسارٌ في
          RTL — **فلا يغطّي بدايةَ السطور وهي جهةُ القراءة.**
          **وفوق شريط التنقّل بنفس حساب الشريط القديم** — والارتفاعُ
          `bottom` نفسُه فلا يظهر تحته فراغٌ جديد. */}
      {/* 🔴 🆕 **والصندوقُ المفتوح يرسو على حافّة النافذة المرئيّة**
          (D-320، بلاغُ أحمد بلقطتين: «إذا فتحته لا يرتفع فوق مرّة —
          خلّه قريباً من الكيبورد»).
          **`sticky` كان يسقط بنفس علّة القلم** (D-319): آخرُ عنصرٍ في
          غرفةٍ قصيرةٍ موضعُه الطبيعيُّ فوق الحافّة فلا ينعقد، **فيجلس
          الصندوقُ بعيداً عن الكيبورد وتحته فراغٌ ميّت** — وهو ما صوّره.
          **والمرسى `KeyboardDock` أسفل الملفّ**: `fixed` يُرفع بقياس
          `visualViewport` فيلتصق بالكيبورد حين يفتح وبشريط التنقّل حين
          يغيب — **والعرضُ يُقاس من عمود الصفحة لا يُفترض** (D-282):
          الغرفةُ `max-w-xl` والنشرةُ ٦٨٠px، والمرسى يخدمهما معاً. */}
      {signedIn &&
        (open === "" ? (
          <KeyboardDock>
            <Composer
              locale={locale}
              mentionPeople={mentionPeople}
              /* **والمفتاحُ حيث يُخزَّن وحدَه** (D-271): `has_spoiler`
                 عمودٌ على `title_posts` — **فلا يظهر على خيط رأيٍ ولا
                 نشرة**، وزرٌّ يُضغط بلا أثرٍ أسوأُ من زرٍّ غائب. */
              allowSpoiler={nested}
              /* **والصورةُ حيث تُخزَّن وحدَها** — `title_posts.data` (D-298) */
              allowImage={nested}
              /* 🆕 **وGIF حيث تُقبل الصورة** (D-362) — نفسُ الشرط، فالنقاشُ
                 وحدَه يخزّن حمولةً بصريّة (D-298/قرارُ ١٦ أغسطس). */
              allowGif={nested}
              /* 🆕 R55 — في صفحة السطر الكتابةُ ردٌّ عليه (أو على أقرب أبٍ يقبل الردّ) لا منشورٌ في الغرفة */
              hint={focusTarget ? t.talkReplyingTo(nameOf.get(focusTarget) ?? "") : undefined}
              onCancel={() => setOpen(null)}
              onSend={(b, sp, img, gif) => send(b, focusTarget, sp, img, gif)}
              /* 🆕 D-1443 — «بحث لوبز» حيث تُخزَّن البطاقة (الغرفةُ وحدَها، الهجرة ٢٠٩) */
              onSendTitle={nested && target.kind === "talk" ? (p) => send("", focusTarget, false, null, null, shareOfPick(p)) : undefined}
            />
          </KeyboardDock>
        ) : (
          /* 🔴 🆕 **والقلمُ `fixed` لا `sticky`** (D-319، بلاغُ أحمد
             بلقطتين: «القلم المفروض عائم، هذا ثابت!!»).
             **`sticky bottom` لا ينعقد إلا ما دام الموضعُ الطبيعيُّ
             للعنصر تحت حافّة الشاشة** — والقلمُ آخرُ عنصرٍ في الغرفة،
             **ففي غرفةٍ قصيرةٍ موضعُه الطبيعيُّ فوق الحافّة أصلاً فيجلس
             في التدفق كأيِّ صفّ** — وهو ما صوّره أحمد حرفاً.
             **وحجّةُ «لا `fixed`» أعلاه كانت حجّةَ الشريط**: شريطٌ بعرض
             العمود يحتاج وراثةَ عرض أبيه — **والقلمُ دائرةٌ ٤٨px لا
             عرضَ لها، فالحجّةُ ماتت بموت سببها** (D-250). **والعائمُ
             الحقُّ يسكن الشاشةَ لا المستند** — وهو عُرف القلم في كلِّ
             تطبيقٍ نسخنا شكلَه (D-150).
             **والفراغُ `h-14` قبله يبقى في التدفق** كي لا يختفي ذيلُ
             آخرِ صفٍّ خلف القلم (D-138: أداةٌ تخفي أخرى أسوأُ من
             غائبة).
             🔴 🆕 **ويغيب ما دام الكيبوردُ مفتوحاً** (D-359): من فتح
             ردّاً على صفٍّ بعينه **يكتب الآن**، **ودعوةٌ إلى كتابةٍ ثانية
             فوق كيبورده تُزاحم ما يكتبه** — **والفراغُ يبقى في التدفق**
             فلا يقفز ما تحته (D-046). */
          <>
            <div aria-hidden className="h-14 desk:hidden" />
            <div
              className={`${
                kbOpen ? "hidden" : ""
              } desk:hidden fixed bottom-[calc(env(safe-area-inset-bottom,0px)+4rem)] md:bottom-6 end-4 md:end-8 z-20 pointer-events-none`}
            >
            <button
              type="button"
              onClick={() => {
                tap(6);
                setOpen("");
              }}
              aria-label={writeLabel}
              title={writeLabel}
              className="pointer-events-auto w-12 h-12 rounded-full bg-surface-2 border border-border text-foreground grid place-items-center shadow-xl active:scale-95 transition hover:border-accent"
            >
              <Icon name="edit" size={20} />
            </button>
            </div>
          </>
        ))}

    </>
  );

  /**
   * **صفٌّ واحدٌ مرسوماً** — بلا إزاحةٍ ولا ذرّيّة.
   *
   * ⚖️ 🆕 **وسقطت منه الشجرةُ المرسومة** (D-535): كان يرسم أبناءَه
   * داخل صندوقِه فتتراكم الإزاحاتُ درجةً بعد درجة، **والرسمُ صار
   * مسطَّحاً بدرجةٍ واحدة** — انظر `node` أدناه. **وهو الآن يرسم صفَّه
   * وصندوقَ كتابته وحدَهما**، ويقول عمقَه الحقيقيَّ في `real` لأن
   * حارسَ القاعدة يعدّ الحوارَ لا البكسلات.
   */
  function line(r: ThreadReply, toName: string | null, real: number, extra?: { open?: boolean; link?: "up" | "down" | null }) {
    const kid = nested ? (kids.get(r.replyId) ?? []) : [];
    const kidsOpen = isOpen(r);
    return (
      <div
        key={r.replyId}
        id={`reply-${r.replyId}`}
        className="rounded-2xl transition-colors duration-700"
      >
        <ReplyItem
          /* 🆕 D-1508 — غرفةُ حلقةٍ لم يشاهدها القارئ: كلُّ سطرٍ خلف الحاجب ولو لم يعلن كاتبُه حرقاً */
          reply={(focusId ? tvTalk && r.season != null && r.episode != null && !seenEps.has(talkEpisodeKey(r.season, r.episode)) : unwatchedRoom) && !r.hasSpoiler ? { ...r, hasSpoiler: true } : r}
          revealAll={revealAll}
          /* 🆕 **وسهمُ الطيّ يركب صفَّ الأفعال** (D-288): كان سطراً
             مستقلّاً بإزاحة ٥٢px تحت الرسالة — **سطرٌ كاملٌ لأربع
             كلمات** — وطلب أحمد ضمَّه إلى صفّ العلامات. */
          fold={
            kid.length > 0 && !nested ? (
              <button
                type="button"
                onClick={() => {
                  tap(6);
                  setToggled((s2) => {
                    const n = new Set(s2);
                    if (n.has(r.replyId)) n.delete(r.replyId);
                    else n.add(r.replyId);
                    return n;
                  });
                }}
                aria-expanded={kidsOpen}
                className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-12 font-bold text-muted hover:text-accent transition"
              >
                <Icon
                  name="chevron-down"
                  size={14}
                  className={`shrink-0 transition-transform ${kidsOpen ? "rotate-180" : ""}`}
                />
                {kidsOpen ? t.talkHideReplies : t.talkShowReplies(countUnder(r.replyId))}
              </button>
            ) : null
          }
          /* ⚖️ 🆕 **و«ردّاً على فلان» صارت للاثنين** (D-535): كانت
             للمسطَّح وحدَه بحجّةِ أنّ «الأبَ فوقها بعينه في الشجرة» —
             **وقد سقطت الحجّةُ يومَ سقطت درجاتُ الإزاحة**: في عمودٍ
             بدرجةٍ واحدة **لا تقول العينُ لمن هذا الردّ**، فتقوله
             الكلمات. **والمستدعي يقرّر** لأنه وحدَه يعرف من فوقها. */
          translatedBody={translations?.[r.replyId] ?? null}
          replyingToName={toName}
          locale={locale}
          signedIn={signedIn}
          /* **وحدُّ الردّ حدُّ القاعدة نفسُه** — فلا زرَّ يعد بما تمنعه */
          /* **وحدُّ الردّ حدُّ القاعدة لا حدُّ الرسم** (الهجرة ٧٨):
             `real` عمقُ الحوار، **والرسمُ صار درجةً واحدةً لا ثلاثاً** —
             **وزرٌّ يعِد بما تمنعه القاعدة وعدٌ كاذب** (D-217). */
          /* 🆕 T509 — **وفي المسطَّح كلُّ ردٍّ يُردّ عليه** (أحمد «١٦ أ»، أسلوبُ إنستغرام): الردُّ على ردٍّ يُكتب تحت أصله الأعلى
             (حارسُ العمق في القاعدة لا يتغيّر) ويبدأ بـ«@اسم» صاحبه فيصله الإشعار — انظر صندوقَ الكتابة تحته */
          canReply={nested ? real < MAX_DEPTH : true}
          /* **والعددُ بجانب علامته** (D-284) — كلُّ الفرع لا أبناؤه وحدهم */
          replyCount={r.review ? r.review.replies : nested ? countUnder(r.replyId) : 0}
          /* **الإعجابُ في الغرفة وحدَها** (D-289): الجدولُ يشير إلى
             `title_posts`، **وسطحٌ يعرض زرّاً لا وجهةَ له يعد بما
             تمنعه القاعدة** (D-217). **ولا زرَّ على مشاركتك** — ولا
             على نسخةٍ تفاؤليّةٍ لم يصلها معرّفُها بعد (D-241). */
          likes={likes ? likesNow(r.replyId) : 0}
          likedByMe={likes ? likedNow(r.replyId) : false}
          /* 🆕 R54 — القلبُ على مشاركتك مسموح (أحمد: «نفس نظام تويتر عادي اسوي لنفسي لايك»؛ سياسةُ الجدول لا تمنعه)؛ التصويتُ يبقى لغيرك */
          onLike={
            likes && signedIn && !r.replyId.startsWith(TEMP)
              ? () => like(r.replyId)
              : undefined
          }
          /* 🆕 **والسهمان بشروط القلب نفسِها** (D-305/D-289) — سطحٌ
             واحد، ولا صوتَ على كلامك ولا على نسخةٍ لم يصل معرّفُها. */
          score={votes ? scoreOf(r.replyId) : 0}
          myVote={votes ? myVoteOf(r.replyId) : 0}
          onVote={
            votes && signedIn && !r.isMine && !r.review && !r.replyId.startsWith(TEMP)
              ? (v) => vote(r.replyId, v)
              : undefined
          }
          votesOn={!!votes && !r.review}
          onReply={() => {
            if (r.review) return openRow(r.replyId);
            tap(6);
            setOpen(open === r.replyId ? null : r.replyId);
          }}
          onDelete={() => remove(r)}
          onReport={() => report(r)}
          mentionNames={mentionNames}
          onOpen={extra?.open ? () => openRow(r.replyId) : undefined}
          link={extra?.link ?? null}
        />
        {open === r.replyId && (
          /* 🆕 **وحشوةُ الـ٥٢ سقطت** (D-296): كانت تُحاذي عمودَ النصّ
             القديم (وجهٌ ٤٠ + فجوةٌ ١٢)، **وذلك العمودُ لم يعد موجوداً** —
             **ومحاذاةٌ لعنصرٍ حُذف هي كيف تبقى الأرقامُ السحريّة** (D-214).
             **وصندوقُ الكتابة يأخذ العرضَ كما يأخذه المتنُ فوقه.** */
          <div className="pb-3 border-b border-[color:var(--divider)]">
            <Composer
              locale={locale}
              mentionPeople={mentionPeople}
              hint={t.talkReplyingTo(nameOf.get(r.replyId) ?? "")}
              allowSpoiler={nested}
              /* **والصورةُ حيث تُخزَّن وحدَها** — النقاشُ اليوم (D-298) */
              allowImage={nested}
              /* 🆕 **وGIF حيث تُقبل الصورة** (D-362) — نفسُ الشرط، فالنقاشُ
                 وحدَه يخزّن حمولةً بصريّة (D-298/قرارُ ١٦ أغسطس). */
              allowGif={nested}
              initial={!nested && r.parentId && !r.isMine && r.username ? `@${r.username} ` : undefined}
              onCancel={() => setOpen(null)}
              onSend={(b, sp, img, gif) => send(b, !nested && r.parentId ? r.parentId : r.replyId, sp, img, gif)}
              onSendTitle={nested && target.kind === "talk" ? (p) => send("", r.replyId, false, null, null, shareOfPick(p)) : undefined}
            />
          </div>
        )}
      </div>
    );
  }

  /**
   * **مفتوحٌ أم مطويّ؟** — **الافتراضُ: مفتوحٌ إن كان فيه ردُّك**
   * (D-284/D-251)، **وقلبُ القارئ يغلب الافتراضَ في الاتّجاهين**
   * (D-287). **وسؤالٌ واحدٌ في موضعٍ واحد** لأن ثلاثةَ مواضعَ تسأله
   * الآن: الصفُّ، والتسطيح، والجذر.
   */
  function isOpen(r: ThreadReply) {
    const kid = kids.get(r.replyId) ?? [];
    const auto = kid.some((c) => c.isMine);
    return toggled.has(r.replyId) ? !auto : auto;
  }

  /**
   * **ذرّيّةُ الجذر مسطَّحةً بترتيب الحوار** (D-535).
   *
   * **الشجرةُ باقيةٌ في البيانات وسقطت من الرسم**: `parentId` هو الذي
   * يبني هذا الترتيب، **فابنُ الابن يقع تحت أبيه مباشرةً** كما كان —
   * **والذي تغيّر أنّه لا يُزاح عنه.** **ومن طُوي فرعُه لا تنزل
   * ذرّيّتُه** فيبقى «إخفاء الردود» يعني ما يقوله.
   */
  function branch(
    parentId: string,
    /** **جذرُ الفرع لا أبو الصفّ** — والفرقُ بينهما هو السطر نفسُه:
        من أبوه الجذرُ يراه فوقه بعينه، ومن أبوه صفٌّ في القائمة لا
        يميّزه شيء. **ونداءٌ متكرّرٌ يمرّر أباه مكانَ جذره يُسكت السطرَ
        في كلِّ درجةٍ بعد الأولى** — وقد وقع، ورُئي على المنشور. */
    topId: string,
    out: { r: ThreadReply; toName: string | null }[] = [],
  ) {
    for (const c of kids.get(parentId) ?? []) {
      out.push({
        r: c,
        toName: c.parentId === topId ? null : (nameOf.get(c.parentId ?? "") ?? null),
      });
      if (isOpen(c)) branch(c.replyId, topId, out);
    }
    return out;
  }

  /**
   * **جذرٌ ومن تحته — درجةُ إزاحةٍ واحدةٌ مهما عمُق الحوار** (D-535،
   * تصميمُ أحمد بلقطة).
   *
   * ⚖️ **ونقضٌ مسجَّلٌ لشطرٍ من D-257** («الإزاحةُ ثلاثُ درجاتٍ ثم
   * تقف»): **حجّتُها أنّ الخطَّ الرأسيَّ يقول «هذه تتبع تلك»** —
   * **وهي صحيحةٌ على شاشةٍ عريضة.** **والمقيسُ على الهاتف أنّ الدرجة
   * الثالثة تترك للكلمة سطراً**، فيُقرأ الحوارُ العميق عموداً من
   * الحروف. **والدرجةُ الواحدة تقول «هذه ردود» وتكفي**، **واسمُ من
   * يُردّ عليه يقول الباقي** — وهو عُرفُ تويتر الذي نُسخ في D-242.
   * **والشجرةُ في القاعدة لم تُمسّ** (الهجرة ٧٨ وحارسُها).
   *
   * **وسقفُ ثلاثةٍ ثم «عرض المزيد»**: **حوارٌ من ثلاثين ردّاً تحت ردٍّ
   * واحدٍ يدفن الردَّ الذي بعده** — والقارئُ يفقد موضعَه من الخيط.
   * **والتوسيعُ في مكانه لا في صفحةٍ ثانية** (اختيارُ أحمد ٢٢ أغسطس):
   * صفحةٌ ثالثةٌ للخيط بابٌ ثالثٌ للحديث نفسِه.
   */
  function node(r: ThreadReply) {
    /* 🆕 R55 — الغرفةُ **جذورٌ وحدَها** بعدد ما تحتها، ولمستُها تفتح صفحتَها؛ الفروعُ المطويّةُ و«عرض N ردود» سقطت إليها */
    if (nested) return <div key={r.replyId}>{line(r, null, 0, { open: true })}</div>;
    const flat = nested ? branch(r.replyId, r.replyId) : [];
    const all3 = expanded.has(r.replyId);
    const shown = all3 ? flat : flat.slice(0, PEEK);
    const rest = flat.length - shown.length;
    return (
      <div key={r.replyId}>
        {line(r, !nested && r.parentId ? (nameOf.get(r.parentId) ?? null) : null, 0)}
        {isOpen(r) && flat.length > 0 && (
          /* **الخطُّ الرأسيُّ على حافّة البداية** — هو ما يقول «تابعةٌ لما
             فوقها»، و`ps-3` تفصل النصَّ عنه. **ولا خطَّ للجذر**: خطٌّ بلا
             أبٍ يعد بشيءٍ فوقه وليس فوقه شيء. **وهو الآن صندوقٌ واحدٌ
             للفرع كلِّه لا صندوقٌ لكلِّ درجة.** */
          <div
            className="border-s border-[color:var(--divider)] ps-3"
            style={{ marginInlineStart: 20 }}
          >
            {shown.map((x) => line(x.r, x.toName, depthOf.get(x.r.replyId) ?? 1))}
            {rest > 0 && (
              <button
                type="button"
                onClick={() => {
                  tap(6);
                  setExpanded((s2) => new Set(s2).add(r.replyId));
                }}
                className="w-full flex items-center gap-2 py-2.5 text-12 font-bold text-accent hover:opacity-80 transition"
              >
                <Icon name="comment" size={16} className="shrink-0" />
                {t.talkMoreReplies(rest)}
                <span className="ms-auto shrink-0" aria-hidden>
                  <Icon name="chevron-down" size={14} className="-rotate-90 rtl:rotate-90" />
                </span>
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  /**
   * 🆕 R55 — **صفحةُ السطر** (أحمد ٢١ أكتوبر، «١ أ»؛ ثمّ بلقطة تويتر: «صاحب التغريدة الاساسية تظهر رده على الرد اللي جاء على
   * بوسته»؛ «١ ب» بلا شارة، «٢ أ» أوّلُ ردٍّ ثمّ «عرض رد آخر»): «ردّاً على فلان» فوقه يفتح أباه، ثمّ السطرُ نفسُه، ثمّ ردودُه
   * المباشرةُ بترتيب الغرفة، وتحت كلٍّ منها أوّلُ ردٍّ لصاحب الصفحة موصولاً بخطّ. القاعدةُ كلُّها في `focusView` (النواة)
   */
  function focusPage(id: string) {
    const rows = all.map((r) => ({ id: r.replyId, parent_id: r.parentId ?? null, created_at: r.createdAt, score: votes ? scoreOf(r.replyId) : 0, likes: likes ? likesNow(r.replyId) : 0, ref: r }));
    const fv = focusView(rows, id, (x) => x.ref.authorId ?? x.ref.replyId, talkSort);
    if (!fv.focus) return <p className="py-10 px-5 text-center text-sm text-muted leading-relaxed">{t.talkRoomEmpty}</p>;
    const parent = fv.parent && !fv.parent.ref.kind ? fv.parent.ref : null;
    const covered = !!parent && tvTalk && parent.season != null && parent.episode != null && !seenEps.has(talkEpisodeKey(parent.season, parent.episode));
    const snippet = parent && !parent.hasSpoiler && !covered ? (parent.body ?? "").replace(/\s+/g, " ").trim().slice(0, 80) : "";
    return (
      <>
        {parent ? (
          <button type="button" onClick={() => openRow(parent.replyId)} className="w-full flex items-center gap-1.5 pt-3 text-13 text-muted text-start hover:text-foreground transition">
            <Icon name="comment" size={14} className="shrink-0" />
            <span className="truncate">
              {t.talkReplyingTo(nameOf.get(parent.replyId) ?? "")}
              {snippet ? `: «${snippet}»` : ""}
            </span>
          </button>
        ) : null}
        {line(fv.focus.ref, null, depthOf.get(id) ?? 0)}
        {fv.count > 0 ? <p className="pt-4 pb-1 text-13 font-bold text-muted">{t.talkRepliesHeading(fv.count)}</p> : null}
        {fv.items.map((x) =>
          x.kind === "more" ? (
            <button
              key={`more:${x.parentId}`}
              type="button"
              onClick={() => openRow(x.parentId)}
              className="w-full flex items-center py-2.5 ps-[42px] text-12 font-bold text-accent border-b border-[color:var(--divider)] hover:opacity-80 transition"
            >
              {t.talkMoreReplies(1)}
            </button>
          ) : (
            <div key={x.row.id}>{line(x.row.ref, null, depthOf.get(x.row.id) ?? 1, { open: true, link: x.link })}</div>
          ),
        )}
      </>
    );
  }

  /** **كلُّ ما تحته لا أبناؤه المباشرون** — العددُ يعد الفرعَ كلَّه */
  function countUnder(id: string): number {
    const direct = kids.get(id) ?? [];
    return direct.reduce((n, c) => n + 1 + countUnder(c.replyId), 0);
  }

  /** إرسالٌ تفاؤليّ — ثم مصالحةٌ بالمعرّف الحقيقيّ (D-241) */
  /**
   * 🆕 **والصورةُ تسافر مع المتن** (D-298) — **لا حالةٌ ثانيةٌ هنا تفترق
   * عنه** (نفسُ حجّة `hasSpoiler` في D-271).
   */
  function send(
    body: string,
    parentId: string | null,
    hasSpoiler = false,
    imageUrl?: string | null,
    /* 🆕 **معرّفُ GIF لا رابطُه** (D-362) */
    gifId?: string | null,
    /* 🆕 D-1443 — بطاقةُ عملٍ من «بحث لوبز» */
    share?: ThreadReply["share"],
  ) {
    const temp = `${TEMP}${parentId ?? ""}:${body.length}:${all.length}`;
    setAdded((a) => [
      ...a,
      {
        replyId: temp,
        authorId: "",
        nickname: me?.name ?? null,
        username: null,
        avatar_url: me?.avatar ?? null,
        hide_name: !me,
        parentId,
        body,
        createdAt: new Date().toISOString(),
        isMine: true,
        /* **والنسخةُ التفاؤلية تحمل العَلَم** (D-241): من أعلن الحرقَ
           يرى سطرَه محجوباً فوراً — **ولو ظهر مكشوفاً ثم انحجب بعد
           المصالحة لظنَّ أن الزرّ لم يعمل.** */
        hasSpoiler,
        /* **والنسخةُ التفاؤليّة تحمل الصورةَ أيضاً** (D-241): من رفع
           صورةً ثم لم يرها في الحال ظنَّ الرفعَ سقط — **والرابطُ بيدنا
           أصلاً فلا انتظارَ لمصالحة.** **وفي حقلها الحقيقيّ** (D-312). */
        imagePath: imageUrl ?? null,
        /* 🆕 **والنسخةُ التفاؤليّةُ تحمله كما سيقرؤه الصفُّ الحقيقيّ**
           (D-241/D-312 حرفاً) */
        gifId: gifId ?? null,
        share: share ?? null,
        /* 🆕 D-1495 — الحلقةُ: الردُّ يرث أصلَه، والجديدةُ حلقةَ المنتقي — فيبقى السطرُ في التصفية الحاليّة */
        season: parentId ? (all.find((x) => x.replyId === parentId)?.season ?? null) : (pick?.season ?? null),
        episode: parentId ? (all.find((x) => x.replyId === parentId)?.episode ?? null) : (pick?.episode ?? null),
      },
    ]);
    setOpen(null);
    setError(null);
    void (async () => {
      try {
        const real =
          target.kind === "review" && target.season != null && target.episode != null
            ? await addEpisodeReviewReply({
                reviewUserId: target.reviewUserId,
                showId: target.tmdbId,
                season: target.season,
                episode: target.episode,
                body,
                parentId,
              })
            : target.kind === "review"
            ? await addReviewReply({
                reviewUserId: target.reviewUserId,
                tmdbId: target.tmdbId,
                mediaType: target.mediaType,
                body,
                parentId,
              })
            : target.kind === "talk"
              ? await addTalkPost({
                  tmdbId: target.tmdbId,
                  mediaType: target.mediaType,
                  body,
                  parentId,
                  hasSpoiler,
                  imageUrl,
                  gifId,
                  share: share ?? null,
                  ...(!parentId && pick ? { season: pick.season, episode: pick.episode } : {}),
                  title: target.title,
                  posterPath: target.posterPath,
                  backdropPath: target.backdropPath,
                })
              : target.kind === "listReview"
                ? await addListReviewReply({
                    reviewUserId: target.reviewUserId,
                    listId: target.listId,
                    body,
                    parentId,
                  })
                : await addNewsReply({ postKey: target.postKey, body, parentId });
        if (real) {
          setAdded((a) =>
            a.map((x) =>
              x.replyId === temp
                ? {
                    ...x,
                    replyId: real.replyId,
                    createdAt: real.createdAt,
                    nickname: real.nickname,
                    username: real.username,
                    avatar_url: real.avatar_url,
                    hide_name: real.hide_name,
                  }
                : x,
            ),
          );
        }
      } catch (e) {
        setAdded((a) => a.filter((x) => x.replyId !== temp));
        /* 🔴 **ونصُّ الخطأ لنا لا للقارئ** (D-302، لقطةُ أحمد: سطرٌ أحمر
           في وسط الغرفة يقول «Minified React error #441; visit
           react.dev/errors/441…»).
           **وNext تُخفي رسائلَ أخطاء الخادم في الإنتاج عمداً** لئلّا
           تُسرّب تفاصيل — **فما يصل العميلَ ليس سببَ العطل، هو رقمُ
           عطلٍ في React ورابطُ توثيق.** **وعرضُه كما هو يعطي القارئَ
           نصّاً لا يفهمه ولا يستطيع فعلَ شيءٍ به** (D-077/D-181: الرسالةُ
           تقول ما جرى وما العمل، **ورقمٌ إنجليزيٌّ في سطحٍ عربيٍّ يُقرأ
           عطلاً في التطبيق نفسِه**).
           **فالمعروضُ جملتُنا، والتفصيلُ إلى `console`** — حيث يقرؤه من
           يصلح لا من يكتب. */
        console.error("thread send failed", e);
        setError(t.errorTitle);
      }
    })();
  }

  function remove(x: ThreadReply) {
    setRemoved((s) => new Set(s).add(x.replyId));
    if (x.replyId.startsWith(TEMP)) return;
    void (async () => {
      try {
        if (target.kind === "review" && target.season != null && target.episode != null) {
          await deleteMyEpisodeReply({ replyId: x.replyId });
        } else if (target.kind === "review") {
          await deleteMyReply({
            replyId: x.replyId,
            tmdbId: target.tmdbId,
            mediaType: target.mediaType,
          });
        } else if (target.kind === "talk") {
          await deleteMyTalkPost({
            postId: x.replyId,
            tmdbId: target.tmdbId,
            mediaType: target.mediaType,
          });
        } else if (target.kind === "listReview") {
          await deleteMyListReviewReply({ replyId: x.replyId, listId: target.listId });
        } else {
          await deleteMyNewsReply({ replyId: x.replyId });
        }
      } catch (e) {
        setRemoved((s) => {
          const n = new Set(s);
          n.delete(x.replyId);
          return n;
        });
        /* **ونفسُ حجّة D-302 أعلاه** — **ونسخةٌ ثانيةٌ من العلاج في
           الملفّ نفسِه تُصلَح معه لا بعده** (D-145). */
        console.error("thread delete failed", e);
        setError(t.errorTitle);
      }
    })();
  }

  function report(x: ThreadReply) {
    void (target.kind === "review" && target.season != null && target.episode != null
      ? reportEpisodeReply({ replyId: x.replyId })
      : target.kind === "review"
      ? reportReply({ replyId: x.replyId })
      : target.kind === "talk"
        ? reportTalkPost({ postId: x.replyId })
        : target.kind === "listReview"
          ? reportListReviewReply({ replyId: x.replyId })
          : reportNewsReply({ replyId: x.replyId }));
  }
}
