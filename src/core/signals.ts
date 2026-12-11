/**
 * ====== الإشعارات — الجملةُ والوجهة، قاعدةٌ واحدةٌ للويب والتطبيق (Phase 11-M · M4) ======
 *
 * 🔑 **منقولةٌ بحرفها من `NotificationList`** (D-218 · D-257 · D-259 · D-343 · D-775 · D-899) — **نقلٌ لا إعادةُ كتابة**:
 * الويبُ يرسم منها، والتطبيقُ الأصليُّ يرسم منها، فلا وجهتان تفترقان يوماً لإشعارٍ واحد.
 */
import type { Dict } from "./i18n.ts";
import type { PersonLite } from "./people.ts";
import { profileHref } from "./people.ts";

/** أنواعُ `SignalKind` في `lib/actions` (شروحُها هناك) — `like_review`/`like_activity` جملتُهما «أعجبه» */
export type SignalKind =
  | "follow"
  | "request"
  /* 🆕 T496 (الهجرة ٢٥٥) — قبل طلبَ متابعتك */
  | "request_accepted"
  /* 🆕 T496 — منحك الاطلاعَ على مكتبته (الإعدادات › «من يرى مكتبتي») */
  | "library_grant"
  /* `like_review` = تعليقٌ فيه نصّ · 🆕 `like_rating` = نجومٌ وحدها (T496) */
  | "like_review"
  | "like_rating"
  | "like_activity"
  /* `reply` = ردٌّ على تعليقك · 🆕 `reply_reply` = ردٌّ على ردّك في تعليق غيرك (T496) */
  | "reply"
  | "reply_reply"
  | "talk_reply"
  /* 🆕 T496 — أعجب بمشاركتك في نقاش */
  | "talk_like"
  | "list_review"
  | "like_list_review"
  | "list_reply"
  /* 🆕 T496 — ردٌّ على ردّك في قائمة */
  | "list_reply_reply"
  | "list_copy"
  | "list_invite"
  | "list_like"
  /* 🆕 T498 (الهجرة ٢٥٦) — ما لم يكن يُشعَر به بين شخصين */
  | "list_save"
  | "list_invite_accepted"
  | "list_invite_declined"
  | "list_removed"
  | "news_reply"
  | "mention_reply"
  | "mention_list"
  | "mention_talk"
  /* 🆕 T509 (الهجرة ٢٥٩) — أعجب بردّك تحت تعليق · أعجب بردّك تحت خبر · ذكرك في ردٍّ تحت خبر */
  | "reply_like"
  | "news_reply_like"
  | "mention_news"
  /* 🆕 T811 (الهجرة ٣٠٥ — `my_signals_v5`) — أعجبه رأيك في حلقة · ردّ على رأيك في حلقة · ردّ على ردّك تحت رأيٍ في حلقة.
     `ref` = «الموسم:الحلقة» و`ownerId` صاحبُ المراجعة و`item` الردّ */
  | "ep_like"
  | "ep_reply"
  | "ep_reply_reply"
  | "ep_mention"
  /* 🆕 T924 — ذكرك في مراجعته (عملٍ أو حلقة — `ref` «الموسم:الحلقة» للحلقة) */
  | "mention_review";

/** سطرُ الجرس كما تعيده `mySignals` — الشكلُ نفسُه (`Signal` في `lib/actions`) */
export type SignalRow = {
  kind: SignalKind;
  person: PersonLite;
  tmdbId: number | null;
  mediaType: "tv" | "movie" | null;
  title: string | null;
  at: string;
  isNew: boolean;
  listId?: string | null;
  listSlug?: string | null;
  /**
   * 🆕 T496 — **صاحبُ التعليق الذي جرى فيه الردّ** (`owner_id` في `my_signals_v2`). 🔴 لماذا: الردُّ على ردّك يقع في
   * تعليق غيرك، والوجهةُ كانت تُبنى بمعرّفك فتفتح صفحةً ليس فيها ما رُدَّ عليك. يغيب ⇒ معرّفُك كما كان.
   */
  ownerId?: string | null;
  /** 🆕 T498 — مفتاحُ خبر Loopz لسطر «ردّ على ردّك في الخبر» (`ref` في `my_signals_v3`) — الضغطةُ تفتح `/post/<key>` */
  ref?: string | null;
  /**
   * 🆕 T509 — **الردُّ أو المشاركةُ التي جرى فيها التفاعل** (`item` في `my_signals_v4`). 🔴 لماذا: أحمد ٢٢ نوفمبر «اذا عالكلام
   * يودي لمكان الرد او اللايك اللي سواه» — الوجهةُ كانت الصفحةَ كلَّها، فيبحث القارئ عن الردِّ بين عشرات. يغيب ⇒ الصفحةُ كما كانت.
   */
  item?: string | null;
};

/**
 * 🆕 **علامةٌ مؤقّتةٌ مكانَ الاسم، ثمّ تُشقُّ الجملةُ عندها** (D-775): القاموسُ يبني الجملةَ بالاسم في وسطها، فيُمرَّر
 * محرفٌ لا يظهر في أيِّ ترجمة (`U+0000`) مكانَه وتعود الجملةُ مشقوقةً عند موضعه — **فالشارةُ تقف بجانب الاسم**.
 * وإن أسقطت ترجمةٌ الاسمَ يُرسم النصُّ كما هو والاسمُ بعده — **فلا سطرَ يضيع لأنّ حيلةً لم تنجح.**
 */
const NAME_SLOT = "\u0000";

/**
 * `listName`: اسمُ القائمة بلغة القارئ — **بوّابةٌ واحدةٌ لثلاثة أنواع** (D-343)، يمرّره المستدعي من `curatedName`
 * (`core/universes` يجرّ جداولَ ثقيلةً لا يحتاجها اختبارُ هذا الملفّ ولا تُحمَّل إلّا حيث تُرسم القوائم).
 */
export function signalParts(s: SignalRow, t: Dict, listName: string): { pre: string; who: string; post: string } {
  const who = s.person.hide_name ? t.anonymousUser : s.person.nickname || s.person.username || t.anonymousUser;
  const title = s.title ?? "";
  const text = ((): string => {
    switch (s.kind) {
      case "follow": return t.notifFollow(NAME_SLOT);
      case "request": return t.notifRequest(NAME_SLOT);
      case "request_accepted": return t.notifRequestAccepted(NAME_SLOT);
      case "library_grant": return t.notifLibraryGrant(NAME_SLOT);
      case "like_review": return t.notifCommentLike(NAME_SLOT, title);
      case "like_rating": return t.notifRatingLike(NAME_SLOT, title);
      case "like_activity": return t.notifWatchLike(NAME_SLOT, title);
      case "reply": return t.notifReply(NAME_SLOT, title);
      case "reply_reply": return t.notifReplyReply(NAME_SLOT, title);
      case "talk_reply": return t.notifTalkReply(NAME_SLOT, title);
      case "talk_like": return t.notifTalkLike(NAME_SLOT, title);
      case "list_review": return t.notifListReview(NAME_SLOT, listName);
      case "like_list_review": return t.notifListReviewLike(NAME_SLOT, listName);
      case "list_reply": return t.notifListReply(NAME_SLOT, listName);
      case "list_reply_reply": return t.notifListReplyReply(NAME_SLOT, listName);
      case "list_copy": return t.notifListCopy(NAME_SLOT, listName);
      case "list_invite": return t.notifListInvite(NAME_SLOT, listName);
      case "list_like": return t.notifListLike(NAME_SLOT, listName);
      case "list_save": return t.notifListSave(NAME_SLOT, listName);
      case "list_invite_accepted": return t.notifListInviteAccepted(NAME_SLOT, listName);
      case "list_invite_declined": return t.notifListInviteDeclined(NAME_SLOT, listName);
      case "list_removed": return t.notifListRemoved(NAME_SLOT, listName);
      case "news_reply": return t.notifNewsReply(NAME_SLOT, title);
      case "mention_reply": return t.notifMentionReply(NAME_SLOT, title);
      case "mention_list": return t.notifMentionList(NAME_SLOT, listName);
      case "reply_like": return t.notifReplyLike(NAME_SLOT, title);
      case "news_reply_like": return t.notifNewsReplyLike(NAME_SLOT, title);
      case "mention_news": return t.notifMentionNews(NAME_SLOT, title);
      case "ep_like": return t.notifEpLike(NAME_SLOT, title, epLabel(s, t));
      case "ep_reply": return t.notifEpReply(NAME_SLOT, title, epLabel(s, t));
      case "ep_reply_reply": return t.notifReplyReply(NAME_SLOT, title);
      case "ep_mention": return t.notifMentionReply(NAME_SLOT, title);
      case "mention_review": return t.notifMentionReview(NAME_SLOT, title);
      /* النقاشُ العامّ (`tmdb_id = 0`) بلا عنوانِ عمل: جملتُه تسمّيه */
      case "mention_talk": return isGeneralTalk(s) ? t.notifMentionGeneral(NAME_SLOT) : t.notifMentionTalk(NAME_SLOT, title);
      /* نوعٌ أحدثُ من هذا الإصدار (خادمٌ سبق التطبيق): جملةٌ محايدة لا جملةُ نوعٍ آخر */
      default: return t.notifLike(NAME_SLOT, title);
    }
  })();
  const at = text.indexOf(NAME_SLOT);
  if (at < 0) return { pre: text, who, post: "" };
  return { pre: text.slice(0, at), who, post: text.slice(at + NAME_SLOT.length) };
}

/* 🆕 T498 — `list_removed` ليس هنا عمداً: من أُخرج من قائمةٍ خاصّة لا يراها، فوجهتُه ملفُّ من أخرجه */
const LIST_KINDS = new Set<SignalKind>(["list_review", "like_list_review", "list_reply", "list_reply_reply", "list_copy", "list_invite", "list_like", "list_save", "list_invite_accepted", "list_invite_declined", "mention_list"]);
const REVIEW_KINDS = new Set<SignalKind>(["reply", "reply_reply", "like_review", "like_rating", "mention_reply", "reply_like", "mention_review"]);
/* 🆕 T509 — ما يقع تحت خبرٍ من Loopz: الوجهةُ الخبرُ بمفتاحه (`ref`) */
const NEWS_KINDS = new Set<SignalKind>(["news_reply", "news_reply_like", "mention_news"]);
const TALK_KINDS = new Set<SignalKind>(["talk_reply", "talk_like", "mention_talk"]);

/* 🆕 T811 — مراجعةُ الحلقة: الوجهةُ خيطُها (`/review/tv/<مسلسل>/<صاحبها>?s=&e=`) لا مراجعةُ العمل */
const EP_KINDS = new Set<SignalKind>(["ep_like", "ep_reply", "ep_reply_reply", "ep_mention"]);

/** «الموسم:الحلقة» من `ref` — `null` لشكلٍ غيرِه */
export function epRefOf(ref: string | null | undefined): { season: number; episode: number } | null {
  const m = /^(\d{1,4}):(\d{1,4})$/.exec(ref ?? "");
  return m ? { season: Number(m[1]), episode: Number(m[2]) } : null;
}

/** «الموسم ١ · الحلقة ٢» للجملة — فراغٌ إن لم يُعرف */
function epLabel(s: SignalRow, t: Dict): string {
  const ep = epRefOf(s.ref);
  return ep ? t.seasonEpLine(ep.season, ep.episode) : "";
}

/** النقاشُ العامّ: صفوفُه `tmdb_id = 0` و`media_type = 'general'` (الهجرة ٢١٩) */
function isGeneralTalk(s: SignalRow): boolean {
  return s.tmdbId === 0 || (s.mediaType as string | null) === "general";
}

/**
 * 🔑 **الوجهةُ هي الشيءُ نفسُه لا صاحبُه** (D-218): القائمةُ أوّلاً (لا `tmdb_id` لها أصلاً)، ثمّ الغرفةُ، ثمّ صفحةُ
 * تعليقك — **بمعرّفك لا باسمك** (D-899: الاسمُ كان يفتح 404)، للردِّ والإعجاب معاً (D-1460) — ثمّ العمل لإعجاب النشاط،
 * ثمّ ملفُّ الفاعل (المتابعةُ وطلبُها).
 */
export function signalHref(s: SignalRow, myId: string | null): string | null {
  const titleHref = s.tmdbId ? `/${s.mediaType === "tv" ? "show" : "movie"}/${s.tmdbId}` : null;
  /* 🆕 T509 — `?r=<معرّف>`: الصفحةُ تفتح على الردِّ نفسِه — في الغرفة صفحةُ المشاركة (R55)، وفي المراجعة والخبر تنزل إليه وتُضيئه */
  const at = s.item && /^[0-9a-f-]{36}$/i.test(s.item) ? `?r=${s.item}` : "";
  if (LIST_KINDS.has(s.kind) && s.listId) return `/lists/${s.listId}`;
  if (TALK_KINDS.has(s.kind)) {
    if (s.tmdbId) return `/talk/${s.mediaType ?? "movie"}/${s.tmdbId}${at}`;
    /* 🆕 T496 — **النقاشُ العامّ** (`tmdb_id = 0`، الهجرة ٢١٩): الشرطُ أعلاه يُسقط الصفر، فكان الردُّ فيه يفتح ملفَّ الفاعل */
    if (isGeneralTalk(s)) return `/talk/general/0${at}`;
  }
  /* 🆕 T811 — ما جرى تحت مراجعة حلقة: خيطُها، ومعه الردُّ (`r`) إن كان */
  if ((EP_KINDS.has(s.kind) || (s.kind === "mention_review" && epRefOf(s.ref))) && s.tmdbId) {
    const ep = epRefOf(s.ref);
    const owner = s.ownerId || myId;
    if (ep && owner) return `/review/tv/${s.tmdbId}/${owner}?s=${ep.season}&e=${ep.episode}${at ? `&r=${s.item}` : ""}`;
    return titleHref;
  }
  /* 🆕 T498 — ردٌّ على ردّك تحت خبر: الخبرُ نفسُه */
  if (NEWS_KINDS.has(s.kind) && s.ref) return `/post/${encodeURIComponent(s.ref)}${at}`;
  /* 🆕 D-1460 — **الإعجابُ يفتح ما أُعجب به لا من أعجبه** (أحمد ١٨ أكتوبر: «المفروض يفتح لي مكان التفاعل مايفتح لي حساب
     الشخص»). إعجابُ رأيك ⇐ صفحةُ رأيك كالردّ عليه؛ إعجابُ نشاطك (حلقةٌ أنهيتها — لا صفحةَ له) ⇐ صفحةُ العمل. */
  if (REVIEW_KINDS.has(s.kind) && s.tmdbId) {
    /* 🆕 T496 — صفحةُ التعليق الذي جرى فيه التفاعل: صاحبُه إن عُرف، وإلّا أنا (إعجابُ تعليقي وردٌّ عليه) */
    const owner = s.ownerId || myId;
    return owner ? `/review/${s.mediaType ?? "movie"}/${s.tmdbId}/${owner}${at}` : titleHref;
  }
  if (s.kind === "like_activity" && titleHref) return titleHref;
  return profileHref(s.person) ?? titleHref;
}

/**
 * 🆕 T509 — **صورةُ الفاعل تفتح حسابَه** (أحمد ٢٢ نوفمبر «١٤ ب»: «اذا ضغطت على افتار الشخص يوديني حسابه»)، والسطرُ يفتح
 * مكانَ التفاعل (`signalHref`). من أخفى اسمه لا حسابَ يُفتح — فتبقى صورتُه جزءاً من السطر.
 */
export function signalPersonHref(s: SignalRow): string | null {
  return s.person.hide_name ? null : profileHref(s.person);
}
