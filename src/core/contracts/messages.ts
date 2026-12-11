/**
 * ====== عقدُ «الرسائل والإشعارات» في التطبيق — `/api/v1/me/messages*` و`/api/v1/me/signals*` (Phase 11-M · M4) ======
 *
 * 🔑 **سطحٌ واحدٌ بتبويبين** (D-463) كالصفحة `/messages`: الرسائلُ (محادثةٌ واحدةٌ لكلِّ شخص من المشاركات وردودها،
 * D-051/D-066) · الإشعارات (`mySignals`). **الحمولةُ ما تقرؤه الصفحةُ حرفاً** (`lib/messagesCore.ts`)، وأحداثُ المشاركة
 * مترجمةٌ بلغة القارئ (D-048) — **والتطبيقُ يرسم ولا يصوغ**.
 *
 * 🔑 **الفوريّةُ إشارةُ إيقاظٍ لا ناقل** (D-069): التطبيقُ يشترك في تغييرات الجداول الثلاثة (Realtime برمز جلسته)
 * ويعيد طلبَ هذه الحمولة — **فلا مسارَ قراءةٍ ثانٍ ولا سياسةَ تُلتفّ**. **والعدّادُ من الخادم وحدَه** (خطّة §٧).
 */
import type { PersonLite } from "../people.ts";
import type { SignalRow } from "../signals.ts";
import type { LinkSignalRow } from "../linkSignals.ts";
import type { MsgGroupConversation } from "./groups.ts";

/** عملٌ مُشارَك — بطاقةٌ بملصقه واسمه بلغة القارئ */
export type MsgShareEvent = {
  kind: "share";
  id: string;
  mine: boolean;
  tmdb_id: number;
  media_type: "tv" | "movie";
  title: string | null;
  poster_path: string | null;
  note: string | null;
  created_at: string;
  /** 🆕 D-1401 — على ما أرسلتُه وحدي: قرأه صاحبُه؟ (✓ وصلت · ✓✓ قرأها) — غائبٌ على رسائل الطرف الآخر */
  read?: boolean;
};
/** ردٌّ نصّيّ — ردٌّ قديمٌ في خيط عمل، أو 🆕 رسالةٌ مباشرةٌ بلا عمل (D-1380).
 *  🆕 D-1387 — والمباشرةُ قد تحمل **GIF** (معرّفُه وحدَه، D-362) أو **صورة** (`image`، ومعها تعليقٌ اختياريّ في `body`) */
export type MsgReplyEvent = {
  kind: "reply";
  id: string;
  mine: boolean;
  body: string;
  created_at: string;
  gif_id?: string | null;
  image?: MsgImage | null;
  /** 🆕 D-1401 — على ما أرسلتُه وحدي: قرأه صاحبُه؟ */
  read?: boolean;
  /** 🆕 D-1403 — الرسالةُ المقتبَسة فوق الردّ (الهجرة ٢٠٣) */
  reply?: MsgReplyRef | null;
  /** 🆕 D-1403 — رسالةٌ مباشرة (لا ردٌّ قديمٌ في خيط عمل): وحدها يُردّ عليها باقتباس */
  dm?: boolean;
  /** 🆕 D-1441 — حذفها صاحبُها للجميع (الهجرة ٢٠٨): المحتوى ممحوٌّ ويُرسم مكانَها «حُذفت هذه الرسالة» */
  deleted?: boolean;
};
/** 🆕 D-1403 — مختصرُ الرسالة المقتبَسة: صاحبُها ونوعُها وأوّلُ سطرها أو صورتُها؛ `gone` = لم يعد الأصلُ متاحاً */
export type MsgReplyRef = {
  id: string;
  mine: boolean;
  kind: "text" | "image" | "gif" | "gone";
  body: string;
  image?: MsgImage | null;
  gif_id?: string | null;
};
/** 🆕 D-1387 — صورةُ رسالةٍ في المخزن الخاصّ `dm-media`: `url` رابطٌ مؤقّتٌ يصنعه الخادمُ بجلسة القارئ (لا رابطَ عامّ)،
 *  و`key` مسارُها الثابت — مفتاحُ الكاش في التطبيق فلا تُنزَّل الصورةُ ثانيةً كلّما تجدّد الرابط */
export type MsgImage = { url: string; key: string };
/** قائمةٌ مُشارَكة — الاسمُ والعدّةُ لحظةَ الإرسال */
export type MsgListEvent = {
  kind: "list";
  id: string;
  mine: boolean;
  list_id: string;
  list_name: string | null;
  item_count: number | null;
  note: string | null;
  created_at: string;
  /** 🆕 D-1401 — على ما أرسلتُه وحدي: قرأه صاحبُه؟ */
  read?: boolean;
};
export type MsgEvent = MsgShareEvent | MsgReplyEvent | MsgListEvent;

export type MsgConversation = {
  person_id: string;
  person: PersonLite | null;
  /** تصاعديّاً — مشاركاتٌ وردود */
  events: MsgEvent[];
  last_at: string;
  unread: number;
  /** آخرُ عملٍ شورك — وجهةُ الردّ الجديد؛ `""` = محادثةٌ بدأت بقائمةٍ وحدها فلا ردَّ لها بعد */
  latest_share_id: string;
};

/** `GET /api/v1/me/messages` */
export type MessagesPayload = {
  me_id: string;
  conversations: MsgConversation[];
  /** متابَعون متبادلون لا خيطَ معهم بعد — «ابدأ محادثة» */
  startable: PersonLite[];
  /** شارتا التبويبين — من الخادم وحدَه (`unread_shares` · `unread_signals`) */
  unread: { messages: number; signals: number };
  /** 🆕 D-1380 — `?with=<id>`: هويّةُ صاحب خيطٍ لم يبدأ بعد (`null` إن كانت له محادثةٌ أو لم يُطلب) */
  peer?: PersonLite | null;
  /** 🆕 D-1380 — هل أقدر أن أراسل `with` الآن؟ `null` = لم يُطلب أو تعذّر الحكم */
  can_message?: boolean | null;
  /** 🆕 القروبات (الهجرة ٢٠٥) — غائبٌ قبل الهجرة، والتطبيقُ الأقدمُ يتجاهله */
  groups?: MsgGroupConversation[];
  /** 🆕 هل أقدر أن أنشئ قروباً؟ (لوبز+) — «إنشاء قروب» لغيره يفتح صفحةَ لوبز+ */
  can_create_group?: boolean;
};

/** `GET /api/v1/me/badges` — شارتا الظرف والجرس وحدَهما (M4-fix2) */
export type BadgesPayload = { messages: number; signals: number };

/** `GET /api/v1/me/messages/seen?with=<id>` — آخرُ ظهورِ صاحب الخيط (D-765)، `null` صامتة */
export type LastSeenPayload = { last_seen: string | null };

/** `POST /api/v1/me/messages/reply` */
export type MsgReplyBody = { share_id: string; body: string };
/** 🆕 D-1380 — `POST /api/v1/me/messages/text`: رسالةٌ نصّيّةٌ مباشرة (`sendDirectMessage`).
 *  🆕 D-1387 — أو GIF وحدَه (`body` فارغ)، أو صورةٌ رُفعت قبلُ (`image_path` من `/api/v1/me/messages/image`) بتعليقٍ اختياريّ */
export type MsgTextBody = { recipient_id: string; body: string; gif_id?: string | null; image_path?: string | null; reply_to?: string | null };
/** 🆕 D-1387 — `POST /api/v1/me/messages/image` (multipart `file`): الصورةُ في مجلّدك من `dm-media`، والمسارُ يعود ليُرسَل مع الرسالة */
export type MsgImagePayload = { path: string };
/** مسارُ صورة الرسالة: `<uid>/<uuid>.<ext>` — قيدُ الهجرة ٢٠٢ نفسُه (والخادمُ يشترط أن يكون المجلّدُ مجلّدَ المرسِل) */
export const DM_IMAGE_PATH_RE = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp)$/;
/** حدُّ صورة الرسالة — حدُّ المخزن `dm-media` في الهجرة ٢٠٢ */
export const DM_IMAGE_MAX_BYTES = 4 * 1024 * 1024;

/**
 * 🆕 D-1400 — ردٌّ كما يعبر إلى التطبيق: الحقولُ المنشورةُ وحدَها، **ومعها الـGIF والصورةُ إن وُجدا**.
 * قبله كان مسارُ `GET /api/v1/me/messages` يختار خمسةَ حقولٍ بيده فيُسقط `gif_id` و`image` (D-1387)،
 * فتصل رسالةُ الصورة إلى الهاتف نصّاً فارغاً وتنكمش فقاعتُها نقطةً — والويبُ سليمٌ لأنّه يقرأ `getConversations` مباشرة.
 */
export function replyEventOut(e: {
  id: string;
  mine: boolean;
  body: string;
  created_at: string;
  gif_id?: string | null;
  image?: MsgImage | null;
  read?: boolean;
  reply?: MsgReplyRef | null;
  dm?: boolean;
  deleted?: boolean;
}): MsgReplyEvent {
  return {
    kind: "reply",
    id: e.id,
    mine: e.mine,
    body: e.body,
    created_at: e.created_at,
    ...(e.gif_id ? { gif_id: e.gif_id } : {}),
    ...(e.image ? { image: { url: e.image.url, key: e.image.key } } : {}),
    /* 🆕 D-1401 — حالةُ القراءة على رسائلي وحدها: رسالةُ الطرف الآخر لا تحمل شيئاً عن قراءتي لها */
    ...(e.mine && typeof e.read === "boolean" ? { read: e.read } : {}),
    /* 🆕 D-1403 — الاقتباسُ بحقوله المنشورة وحدها */
    ...(e.reply ? { reply: replyRefOut(e.reply) } : {}),
    ...(e.dm ? { dm: true } : {}),
    ...(e.deleted ? { deleted: true } : {}),
  };
}

/** 🆕 D-1403 — مختصرُ الأصل المقتبَس كما يعبر: لا حقلَ زائد، والصورةُ رابطُها المؤقّتُ ومفتاحُها */
export function replyRefOut(r: MsgReplyRef): MsgReplyRef {
  return {
    id: r.id,
    mine: r.mine,
    kind: r.kind,
    body: r.body,
    ...(r.image ? { image: { url: r.image.url, key: r.image.key } } : {}),
    ...(r.gif_id ? { gif_id: r.gif_id } : {}),
  };
}
/** `POST /api/v1/me/messages/{read,hide,block}` */
export type MsgPeerBody = { person_id: string };

/**
 * 🆕 D-1441 — `POST /api/v1/me/messages/delete`: رسائلُ بعينها (حتى ٥٠) من الخاص أو من قروب.
 * `kind`: رسالةٌ مباشرة `dm` · بطاقةُ عملٍ `share` · قائمةٌ `list` · رسالةُ قروب `group` (ومعها `group_id`).
 * `scope`: «حذف عندي» `me` · «حذف للجميع» `all` (لرسائلي، خلال `MSG_UNSEND_WINDOW_MS` — القاعدةُ تفحصها لا الواجهة).
 */
export type MsgDeleteKind = "dm" | "share" | "list" | "group";
export type MsgDeleteBody = { scope: "me" | "all"; items: { kind: MsgDeleteKind; id: string }[]; group_id?: string | null };
/** `{ done }` — و`refused`: ما رفضته القاعدةُ (خارج المهلة أو ليس لي) فيبقى في الشاشة */
export type MsgDeletePayload = { done: string[]; refused: string[] };
/** مهلةُ «حذف للجميع» — نسخةُ `interval '2 hours'` في `message_unsend` (الهجرة ٢٠٨) للواجهة وحدَها: تُخفي الخيارَ بعدها */
export const MSG_UNSEND_WINDOW_MS = 2 * 3600 * 1000;
const DELETE_KINDS: readonly MsgDeleteKind[] = ["dm", "share", "list", "group"];
export function parseMsgDeleteBody(raw: unknown): MsgDeleteBody | null {
  if (!raw || typeof raw !== "object") return null;
  const b = raw as Record<string, unknown>;
  if (b.scope !== "me" && b.scope !== "all") return null;
  if (!Array.isArray(b.items) || !b.items.length || b.items.length > 50) return null;
  const items: MsgDeleteBody["items"] = [];
  for (const it of b.items) {
    const o = (it ?? {}) as Record<string, unknown>;
    if (typeof o.kind !== "string" || !DELETE_KINDS.includes(o.kind as MsgDeleteKind)) return null;
    if (typeof o.id !== "string" || !UUID.test(o.id)) return null;
    items.push({ kind: o.kind as MsgDeleteKind, id: o.id });
  }
  const group = typeof b.group_id === "string" && UUID.test(b.group_id) ? b.group_id : null;
  /* رسالةُ قروبٍ بلا قروبها، أو خليطٌ من القروب والخاص — يُرفض قبل الرحلة */
  const hasGroup = items.some((i) => i.kind === "group");
  if (hasGroup && (!group || items.some((i) => i.kind !== "group"))) return null;
  return { scope: b.scope, items, ...(group ? { group_id: group } : {}) };
}

/** `GET /api/v1/me/signals` — أسطرُ الجرس كما تعيدها `mySignals`، والجملةُ والوجهةُ من `core/signals.ts` في الطرفين */
/** 🆕 N2-fix — `pending_requests`: معرّفاتُ من طلبوا متابعتي وما زال طلبُهم قائماً — صفُّ «طلب المتابعة» يُرسم بزرَّي قبولٍ ورفضٍ لهم وحدَهم */
/** 🆕 المهمّة ٥٦١ — `links`: ما وصل من الربوط وسؤالُها (`my_link_signals`، الهجرة ٢٦٩) — بجانب `rows` فلا تراه نسخةٌ لا تعرفه */
export type SignalsPayload = { me_id: string; rows: SignalRow[]; pending_requests: string[]; links?: LinkSignalRow[] };

/** 🆕 N2-fix — `POST /api/v1/me/follow-requests`: قبولُ طلب متابعةٍ واردٍ أو رفضُه */
export type FollowRequestBody = { person_id: string; accept: boolean };
export function parseFollowRequestBody(raw: unknown): FollowRequestBody | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  return typeof o.person_id === "string" && UUID.test(o.person_id) && typeof o.accept === "boolean" ? { person_id: o.person_id, accept: o.accept } : null;
}

/**
 * `POST /api/v1/me/messages/share` — «أرسِله لـ…» (M5): عملٌ إلى صديقٍ من المتابعة المتبادلة، ومعه سطرٌ اختياريّ — `sendShare`
 * نفسُه (`SendShareSheet` · `StartConversationSheet` في الويب). الاسمُ والملصقُ لحظةَ الإرسال كما يرسلهما الويب (D-048).
 */
export type MsgShareBody = {
  /** الأوّل من `recipient_ids` — يبقى للتطبيق الأقدم الذي يرسل صديقاً واحداً */
  recipient_id: string;
  /** 🆕 T-MULTI (أحمد ١١ ديسمبر: «اذا بشير لصديقاتي ما اقدر ارسله لهم مره وحده») — حتّى `MSG_SHARE_MAX` صديقاً في ضغطةٍ واحدة */
  recipient_ids?: string[];
  tmdb_id: number;
  media_type: "tv" | "movie";
  title: string | null;
  poster_path: string | null;
  note: string | null;
};

/** أقصى طول الملاحظة — حدُّ `sendShare` نفسُه */
export const MSG_NOTE_MAX = 280;
/** 🆕 T-MULTI — أقصى عددٍ من الأصدقاء في إرسالٍ واحد (حدُّ «المشاركة» ٢٠ في الدقيقة يتّسع لدفعتين) */
export const MSG_SHARE_MAX = 10;
/** 🆕 T-MULTI — ردُّ الإرسال لأكثر من صديق: من وصلهم ومن تعذّر (التطبيقُ الأقدم يقرأ `done` وحده) */
export type MsgShareResult = { done: true; sent: string[]; failed: string[] };

/** 🆕 T-MULTI — قائمةُ المستلمين من الجسم: `recipient_ids` أو `recipient_id` وحده (التطبيقُ الأقدم)، بلا تكرارٍ وبالحدّ */
export function recipientsOf(raw: Record<string, unknown>, one: string, many: string): string[] | null {
  const list = Array.isArray(raw[many]) ? (raw[many] as unknown[]) : typeof raw[one] === "string" ? [raw[one]] : [];
  const ids = [...new Set(list.filter((x): x is string => typeof x === "string" && UUID.test(x)))];
  if (!ids.length || ids.length > MSG_SHARE_MAX || ids.length !== list.length) return null;
  return ids;
}

/** 🆕 D-1380 — أقصى طول الرسالة النصّيّة — قيدُ `direct_messages.body` في الهجرة ٢٠٠ (`core/dmPolicy` يقرؤه من هنا) */
export const MSG_TEXT_MAX = 1000;

/** أقصى طول الردّ — حدُّ `replyToShare` نفسُه */
export const MSG_REPLY_MAX = 500;

/** معرّفُ Giphy — `GIF_ID_RE` في `core/media.ts` (لا يُستورد من هنا: العقدُ يُقرأ في اختباراتٍ بلا أسماء المسارات `@/`) */
const GIF_RE = /^[A-Za-z0-9]{1,64}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** القارئُ متسامحٌ مع الزائد صارمٌ مع الناقص (نهجُ D-947/`communityActs`): الفراغُ يُرفض قبل الرحلة */
export function parseMsgReplyBody(raw: unknown): MsgReplyBody | null {
  if (!raw || typeof raw !== "object") return null;
  const b = raw as Record<string, unknown>;
  if (typeof b.share_id !== "string" || !UUID.test(b.share_id)) return null;
  if (typeof b.body !== "string") return null;
  const body = b.body.trim();
  if (!body || body.length > MSG_REPLY_MAX) return null;
  return { share_id: b.share_id, body };
}

export function parseMsgTextBody(raw: unknown): MsgTextBody | null {
  if (!raw || typeof raw !== "object") return null;
  const b = raw as Record<string, unknown>;
  if (typeof b.recipient_id !== "string" || !UUID.test(b.recipient_id)) return null;
  if (typeof b.body !== "string") return null;
  const body = b.body.trim();
  if (body.length > MSG_TEXT_MAX) return null;
  /* 🆕 D-1387 — GIF وحدَه، أو صورةٌ بتعليقٍ اختياريّ، أو نصّ — لا الاثنان معاً ولا رسالةٌ فارغة (قيدُ الهجرة ٢٠٢) */
  const gif = typeof b.gif_id === "string" && b.gif_id ? b.gif_id : null;
  const image = typeof b.image_path === "string" && b.image_path ? b.image_path : null;
  if (gif && !GIF_RE.test(gif)) return null;
  if (image && !DM_IMAGE_PATH_RE.test(image)) return null;
  if (gif && image) return null;
  if (gif && body) return null;
  if (!body && !gif && !image) return null;
  /* 🆕 D-1403 — الردُّ على رسالةٍ بعينها: معرّفُها وحدَه، والقاعدةُ تشترط أن تكون من المحادثة نفسِها (الهجرة ٢٠٣) */
  const replyTo = typeof b.reply_to === "string" && b.reply_to ? b.reply_to : null;
  if (replyTo && !UUID.test(replyTo)) return null;
  return {
    recipient_id: b.recipient_id,
    body,
    ...(gif ? { gif_id: gif } : {}),
    ...(image ? { image_path: image } : {}),
    ...(replyTo ? { reply_to: replyTo } : {}),
  };
}

export function parseMsgPeerBody(raw: unknown): MsgPeerBody | null {
  if (!raw || typeof raw !== "object") return null;
  const id = (raw as Record<string, unknown>).person_id;
  return typeof id === "string" && UUID.test(id) ? { person_id: id } : null;
}

export function parseMsgShareBody(raw: unknown): MsgShareBody | null {
  if (!raw || typeof raw !== "object") return null;
  const b = raw as Record<string, unknown>;
  const ids = recipientsOf(b, "recipient_id", "recipient_ids");
  if (!ids) return null;
  const id = Number(b.tmdb_id);
  if (!Number.isInteger(id) || id <= 0) return null;
  if (b.media_type !== "tv" && b.media_type !== "movie") return null;
  const title = typeof b.title === "string" && b.title.trim() ? b.title.trim().slice(0, 300) : null;
  const poster = typeof b.poster_path === "string" && b.poster_path ? b.poster_path : null;
  const note = typeof b.note === "string" ? b.note.replace(/\s+/g, " ").trim().slice(0, MSG_NOTE_MAX) || null : null;
  return { recipient_id: ids[0], recipient_ids: ids, tmdb_id: id, media_type: b.media_type, title, poster_path: poster, note };
}
