/**
 * ====== 🆕 سيرفراتُ البيت — ما يرسله Plex وJellyfin وEmby حين تنتهي حلقةٌ أو فيلم (هجرة ٢٣٥) ======
 *
 * 🔑 **رابطٌ واحدٌ يقبله الثلاثة** (`/api/v1/home-server/<token>`): لكلٍّ شكلُه، فيُعرف من الجسم نفسِه لا من الرابط —
 * - **Plex** (Plex Pass): `multipart/form-data` حقلُه `payload` (JSON)، وحدثُ الانتهاء `media.scrobble` (٩٠٪).
 *   `Metadata.Guid` معرّفاتُ **العنصر نفسِه**: للفيلم فيلمُه، وللحلقة حلقتُها (`imdb://` · `tvdb://` · `tmdb://` للحلقة لا للمسلسل).
 * - **Jellyfin** (إضافة Webhook المجانيّة): JSON **بالقالب الذي نعطيه** (`JELLYFIN_TEMPLATE`)، وحدثُ الانتهاء
 *   `PlaybackStop` مع `PlayedToCompletion`. ويُقبل أيضاً بأسماء متغيّراتها نفسِها لمن كتب قالبَه بيده.
 * - **Emby** (Premiere): JSON — أو `multipart` حقلُه `data` في الإصدارات الأقدم — وحدثُه `playback.stop` مع
 *   `PlaybackInfo.PlayedToCompletion`، أو `item.markplayed` (علّمها في Emby بيده).
 * - 🆕 **Kodi** (هجرة ٢٣٦): إضافتُنا `service.loopz` (`lib/kodiAddon.ts`) ترسل جسمَها هي `{server:"kodi", …}` برابطٍ خاصّ (`lk_`).
 *
 * ⚖️ **«انتهى» وحده يُسجَّل** (`finished`) — والتسجيلُ سؤالٌ لا تعليم («٢ أ»): العضوُ يجيب «شفتها؟» في الرئيسيّة.
 * ⚖️ **وحدةٌ نقيّة** بلا شبكة: المطابقةُ مع TMDB في `lib/homeServer.ts`.
 */

export type HomeServer = "plex" | "jellyfin" | "emby" | "kodi";
export const HOME_SERVERS: readonly HomeServer[] = ["plex", "jellyfin", "emby", "kodi"];

/** رمزُ رابط سيرفرات البيت: `lh_` + ٤٣ محرفاً (٣٢ بايتاً base64url) — شكلُ رمز Stremio بسابقةٍ أخرى */
export const HOME_SERVER_TOKEN_RE = /^lh_[A-Za-z0-9_-]{43}$/;
/** 🆕 هجرة ٢٣٦ — رمزُ رابط إضافة Kodi: `lk_` + ٤٣ — جدولُه `kodi_links`، والبابُ نفسُه يقبله */
export const KODI_TOKEN_RE = /^lk_[A-Za-z0-9_-]{43}$/;

/** 🆕 مصدرُ إضافة Kodi — يُكتب في File manager ← Add source. تحت `/api/v1/` لأن جدارَ Vercel يتحدّى Kodi في غيرها (D-945) */
export const KODI_SOURCE_URL = "https://loopztv.com/api/v1/kodi/";

export type HomeIds = { tmdb?: number; imdb?: string; tvdb?: number };

export type HomeEvent = {
  server: HomeServer;
  kind: "movie" | "episode";
  finished: boolean;
  /** اسمُ الفيلم، أو اسمُ المسلسل للحلقة — للبحث بالاسم حين لا معرّف */
  title: string;
  year?: number;
  /** معرّفاتُ العنصر نفسِه (الفيلم أو الحلقة) */
  ids: HomeIds;
  /** 🆕 Kodi — **معرّفاتُ المسلسل نفسِه** (مكتبتُه تعرفها): أدقُّ طريقٍ للحلقة — رقمُ المسلسل مع موسمها ورقمها */
  series?: HomeIds;
  season?: number;
  episode?: number;
  /**
   * 🆕 T821 (هجرة ٣٠٧) — **أين وقف**: إيقافٌ مؤقّتٌ أو توقّفٌ قبل الاكتمال يحمل موضعَه بالثواني، ومدّةَ العمل إن أرسلها
   * السيرفر. كان يُرمى («انتهى» وحدَه يُقرأ) — وهو ما تقوله «تابِع المشاهدة»: «وقفت عند 23:10». يغيب عن حدث «انتهى».
   */
  position?: { seconds: number; duration?: number };
  /**
   * 🆕 T825 — **Kodi يسأل «أين وقف؟»** عند بدء التشغيل (إضافتُنا 1.0.7، `event:"resume"`): لا يُسجَّل شيء — يُردّ عليه بموضع
   * صاحب الرابط في هذا العمل إن كان، فتسأله الإضافةُ «تكمل من 23:10؟».
   */
  ask?: boolean;
};

/**
 * 🔑 **قالبُ Jellyfin الذي ينسخه العضو** إلى «Generic Destination» — متغيّراتُ إضافة Webhook كما تسمّيها.
 * والمفتاحُ `server` يجعل الجسمَ يعرّف نفسه.
 */
export const JELLYFIN_TEMPLATE =
  '{"server":"jellyfin","event":"{{NotificationType}}","completed":"{{PlayedToCompletion}}","type":"{{ItemType}}","name":"{{Name}}","series":"{{SeriesName}}","year":"{{Year}}","season":"{{SeasonNumber}}","episode":"{{EpisodeNumber}}","tmdb":"{{Provider_tmdb}}","imdb":"{{Provider_imdb}}","tvdb":"{{Provider_tvdb}}","pos":"{{PlaybackPositionTicks}}","len":"{{RunTimeTicks}}"}';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown) => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");
const int = (v: unknown): number | undefined => {
  const t = str(v);
  if (!t) return undefined; // «{{Provider_tmdb}}» فارغاً ليس صفراً
  const n = Number(t);
  return Number.isInteger(n) && n >= 0 && n <= 1_000_000_000 ? n : undefined;
};
/** معرّفٌ خارجيٌّ: موجبٌ وحده — الصفرُ «لا معرّف» */
const extId = (v: unknown) => {
  const n = int(v);
  return n && n > 0 ? n : undefined;
};
const yes = (v: unknown) => v === true || /^(true|1|yes)$/i.test(str(v));
const imdbOf = (v: unknown) => {
  const s = str(v);
  return /^tt\d{5,12}$/.test(s) ? s : undefined;
};
/** مفتاحٌ بلا اعتبارٍ لحالة الحروف — قوالبُ Jellyfin يكتبها الناسُ بأيديهم */
const pick = (o: Obj, ...keys: string[]) => {
  const lower = new Map(Object.keys(o).map((k) => [k.toLowerCase(), k]));
  for (const k of keys) {
    const hit = lower.get(k.toLowerCase());
    const v = hit != null ? o[hit] : undefined;
    if (v != null && !(typeof v === "string" && v.trim() === "")) return v;
  }
  return undefined;
};

/**
 * 🆕 T821 — موضعٌ ومدّةٌ بالثواني من وحدة المصدر (`per` = كم منها في الثانية: Plex ملّي ثانية، Jellyfin وEmby «تِكّات» ١٠ ملايين).
 * موضعٌ غيرُ مقروءٍ أو صفرٌ ⇐ لا موضع؛ ومدّةٌ غيرُ مقروءةٍ تُترك (الموضعُ يُحفظ بلا نسبة).
 */
function positionOf(pos: unknown, len: unknown, per: number): { position?: { seconds: number; duration?: number } } {
  const n = Number(str(pos));
  if (!Number.isFinite(n) || n <= 0) return {};
  const seconds = Math.floor(n / per);
  if (seconds <= 0 || seconds > 86_400) return {};
  const d = Number(str(len));
  const duration = Number.isFinite(d) && d > 0 ? Math.floor(d / per) : 0;
  return { position: duration >= seconds && duration <= 86_400 ? { seconds, duration } : { seconds } };
}
const TICKS = 10_000_000;

/** `Guid` في Plex: `[{id:"imdb://tt…"},{id:"tmdb://123"},{id:"tvdb://456"}]` */
function plexIds(guids: unknown): HomeIds {
  const out: HomeIds = {};
  for (const g of Array.isArray(guids) ? guids : []) {
    const id = str(isObj(g) ? g.id : g);
    const m = id.match(/^(imdb|tmdb|tvdb):\/\/(.+)$/);
    if (!m) continue;
    if (m[1] === "imdb") out.imdb ??= imdbOf(m[2]);
    else if (m[1] === "tmdb") out.tmdb ??= extId(m[2]);
    else out.tvdb ??= extId(m[2]);
  }
  return out;
}

function fromPlex(p: Obj): HomeEvent | null {
  const md = isObj(p.Metadata) ? p.Metadata : null;
  if (!md) return null;
  const type = str(md.type);
  if (type !== "episode" && type !== "movie") return null;
  const ev = str(p.event);
  /* 🆕 T821 — Plex يرسل لكلِّ من يشاهد على السيرفر. `user`: المشاهِدُ نفسُه هو صاحبُ هذا الـwebhook (حسابُ العضو) — و`owner` يقول
     إن صاحبَ السيرفر أعدّه، فيصحّ مع مشاهدة ضيفٍ على سيرفره. موضعُ غيرِ صاحب الرابط ليس موضعَ العضو (من وثيقة Plex، لا من حدثٍ حيّ) */
  const stopped = (ev === "media.pause" || ev === "media.stop") && p.user !== false;
  return {
    ...(stopped ? positionOf(md.viewOffset, md.duration, 1000) : {}),
    server: "plex",
    kind: type,
    finished: ev === "media.scrobble",
    title: type === "episode" ? str(md.grandparentTitle) : str(md.title),
    year: type === "movie" ? int(md.year) : undefined,
    ids: plexIds(md.Guid),
    season: type === "episode" ? int(md.parentIndex) : undefined,
    episode: type === "episode" ? int(md.index) : undefined,
  };
}

function fromJellyfin(p: Obj): HomeEvent | null {
  const type = str(pick(p, "type", "ItemType")).toLowerCase();
  if (type !== "episode" && type !== "movie") return null;
  const ev = str(pick(p, "event", "NotificationType")).toLowerCase();
  const finished = ev === "playbackstop" && yes(pick(p, "completed", "PlayedToCompletion"));
  return {
    /* 🆕 T821 — توقّفٌ قبل الاكتمال (القالبُ الجديد يحمل `pos` و`len`؛ القديمُ بلاهما فلا موضع) */
    ...(ev === "playbackstop" && !finished ? positionOf(pick(p, "pos", "PlaybackPositionTicks"), pick(p, "len", "RunTimeTicks"), TICKS) : {}),
    server: "jellyfin",
    kind: type,
    finished,
    title: type === "episode" ? str(pick(p, "series", "SeriesName")) : str(pick(p, "name", "Name")),
    year: type === "movie" ? int(pick(p, "year", "Year")) : undefined,
    ids: { tmdb: extId(pick(p, "tmdb", "Provider_tmdb")), imdb: imdbOf(pick(p, "imdb", "Provider_imdb")), tvdb: extId(pick(p, "tvdb", "Provider_tvdb")) },
    season: type === "episode" ? int(pick(p, "season", "SeasonNumber")) : undefined,
    episode: type === "episode" ? int(pick(p, "episode", "EpisodeNumber")) : undefined,
  };
}

function fromEmby(p: Obj): HomeEvent | null {
  const item = isObj(p.Item) ? p.Item : null;
  if (!item) return null;
  const type = str(item.Type).toLowerCase();
  if (type !== "episode" && type !== "movie") return null;
  const ev = str(p.Event).toLowerCase();
  const info = isObj(p.PlaybackInfo) ? p.PlaybackInfo : {};
  const prov = isObj(item.ProviderIds) ? item.ProviderIds : {};
  const finished = ev === "item.markplayed" || (ev === "playback.stop" && yes(info.PlayedToCompletion));
  return {
    /* 🆕 T821 — `PlaybackInfo.PositionTicks` مع الإيقاف المؤقّت والتوقّف قبل الاكتمال */
    ...((ev === "playback.pause" || ev === "playback.stop") && !finished ? positionOf(info.PositionTicks, item.RunTimeTicks, TICKS) : {}),
    server: "emby",
    kind: type,
    finished,
    title: type === "episode" ? str(item.SeriesName) : str(item.Name),
    year: type === "movie" ? int(item.ProductionYear) : undefined,
    ids: { tmdb: extId(pick(prov, "Tmdb")), imdb: imdbOf(pick(prov, "Imdb")), tvdb: extId(pick(prov, "Tvdb")) },
    season: type === "episode" ? int(item.ParentIndexNumber) : undefined,
    episode: type === "episode" ? int(item.IndexNumber) : undefined,
  };
}

/**
 * 🆕 **Kodi** — الجسمُ جسمُ إضافتنا (`service.loopz`، مصدرُها `lib/kodiAddon.ts`)، فشكلُه معروف:
 * `{server:"kodi", event:"finished", type:"episode"|"movie", title, year, season, episode, ids:{tmdb,imdb,tvdb}, show:{tmdb,imdb,tvdb}}`
 * والإضافةُ ترسل «انتهى» (حين تبلغ النسبةُ حدَّها)، 🆕 T825 — ومنذ 1.0.7: `event:"position"` بـ`pos` و`len` **بالثواني** حين تتوقّف
 * قبل ذلك، و`event:"resume"` تسأل به عن موضع صاحبها عند بدء التشغيل. ما سواها لا يُقبل.
 */
function fromKodi(p: Obj): HomeEvent | null {
  const type = str(p.type).toLowerCase();
  if (type !== "episode" && type !== "movie") return null;
  const ids = isObj(p.ids) ? p.ids : {};
  const show = isObj(p.show) ? p.show : {};
  const idsOf = (o: Obj): HomeIds => ({ tmdb: extId(o.tmdb), imdb: imdbOf(o.imdb), tvdb: extId(o.tvdb) });
  const event = str(p.event);
  return {
    server: "kodi",
    kind: type,
    finished: event === "finished",
    ...(event === "position" ? positionOf(p.pos, p.len, 1) : {}),
    ...(event === "resume" ? { ask: true } : {}),
    title: str(p.title),
    year: int(p.year),
    ids: idsOf(ids),
    series: type === "episode" ? idsOf(show) : undefined,
    season: type === "episode" ? int(p.season) : undefined,
    episode: type === "episode" ? int(p.episode) : undefined,
  };
}

/** الجسمُ (بعد فكِّ JSON) ⇐ حدثٌ نفهمه، أو `null` لما ليس لنا (حدثُ تشغيلٍ لموسيقى، اختبارُ اتّصال، شكلٌ مجهول) */
export function parseHomeEvent(body: unknown): HomeEvent | null {
  if (!isObj(body)) return null;
  if (str(body.server).toLowerCase() === "kodi") return fromKodi(body);
  if (isObj(body.Metadata) && typeof body.event === "string") return fromPlex(body);
  if (isObj(body.Item) && typeof body.Event === "string") return fromEmby(body);
  if (str(body.server).toLowerCase() === "jellyfin" || pick(body, "NotificationType") != null) return fromJellyfin(body);
  return null;
}
