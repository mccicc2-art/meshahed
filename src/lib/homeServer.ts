import "server-only";
import { notifyAutoTracked, runLinkAskPush } from "@/lib/push";
import { autoMarkSignal, clearWatchPosition, issueLinkToken, linkOwner, linkStateOf, recordSignal, recordWatchPosition, revokeLinkToken, watchPositionOf, type LinkOwner } from "@/lib/linkTokens";
import { findByExternalId, searchByName } from "@/lib/tmdb";
import { HOME_SERVER_TOKEN_RE, KODI_TOKEN_RE, type HomeEvent, type HomeServer } from "@/core/homeServer";
import type { HomeKind } from "@/core/deviceLinks";
import { positionSourceName } from "@/core/watchPosition";

/**
 * ====== 🆕 سيرفراتُ البيت — الرابطُ والمطابقةُ والتسجيل (هجرة ٢٣٥) ======
 *
 * 🔑 **رابطٌ واحدٌ لكلِّ عضو للسيرفرات الثلاثة** (`home_server_links`) بقواعد رابط Stremio نفسِها (`linkTokens.ts`):
 * يظهر مرّةً واحدة، و«رابطٌ جديد» يُسقط القديم، ويموت إن نام ٩٠ يوماً، ولـLoopz+ وحده («ونعم فقط للمشتركين»).
 *
 * ⚖️ **المطابقة بالمعرّف أوّلاً** ثمّ بالاسم:
 * - الفيلم: رقمُ TMDB كما هو ⇐ IMDb ⇐ الاسمُ والسنة.
 * - الحلقة: IMDb الحلقة ⇐ TVDB الحلقة (كلاهما يعيد المسلسلَ وموسمَ الحلقة ورقمَها في TMDB) ⇐ اسمُ المسلسل مع الموسم والحلقة
 *   كما أرسلهما السيرفر. ورقمُ TMDB للحلقة لا يُبحث به: `/find` لا يقبله.
 * والخطأُ هنا ثمنُه سؤالٌ يُجاب بـ✕ — لا حلقةٌ تُعلَّم (السؤالُ قبل التعليم، «٢ أ»).
 */

/* 🆕 هجرة ٢٣٧ — **رابطٌ لكلِّ نوع** (`server`)، والطلبُ بلا نوعٍ (تطبيقُ 1.13.x) يُصدر الرابطَ القديمَ المشترك */
export async function issueHomeServerToken(userId: string, server?: HomeKind | null) {
  return issueLinkToken("home_server_links", "lh_", userId, server);
}
export async function revokeHomeServerToken(userId: string, server?: HomeKind | null) {
  return revokeLinkToken("home_server_links", userId, server);
}
export async function homeServerLinkOf(userId: string) {
  return linkStateOf("home_server_links", userId);
}
/** صاحبُ الرابط — ونوعُ السيرفر المرسِل (`server`) يُطابق رابطَ نوعه، ويُربط به الرابطُ القديمُ أوّلَ مرّة (هجرة ٢٣٧) */
export async function homeServerOwner(token: string, server?: HomeServer, finished = false) {
  /* 🆕 هجرة ٢٣٦ — البابُ واحدٌ والجدولُ من سابقة الرمز: `lk_` رابطُ Kodi، و`lh_` رابطُ السيرفرات الثلاثة */
  /* 🆕 T361 — `finished`: حدثُ «انتهت» يكتب وقتَ آخرِ حدثٍ الآن (`linkOwner` → `fresh`) */
  if (KODI_TOKEN_RE.test(token)) return linkOwner("kodi_links", token, KODI_TOKEN_RE, undefined, finished);
  return linkOwner("home_server_links", token, HOME_SERVER_TOKEN_RE, server === "kodi" || !server ? undefined : server, finished);
}
export async function kodiLinkOf(userId: string) {
  return linkStateOf("kodi_links", userId);
}
export async function revokeKodiToken(userId: string) {
  return revokeLinkToken("kodi_links", userId);
}

/** `byName`: وُجد بالاسم لا بمعرّف — قد يكون عملاً آخر بالاسم نفسِه، فلا يُعلَّم بلا سؤال (هجرة ٢٣٧) */
export type HomeHit = { kind: "tv" | "movie"; tmdbId: number; season: number | null; episode: number | null; byName?: boolean };

/** 🆕 T821 — `idsOnly`: حدثُ الموضع يأتي مع كلِّ إيقاف، ومطابقتُه بالاسم لا تُحفظ أصلاً — فلا يُبحث له بالاسم في TMDB */
export async function resolveHomeEvent(ev: HomeEvent, idsOnly = false): Promise<HomeHit | null> {
  if (ev.kind === "movie") {
    if (ev.ids.tmdb) return { kind: "movie", tmdbId: ev.ids.tmdb, season: null, episode: null };
    if (ev.ids.imdb) {
      const m = (await findByExternalId(ev.ids.imdb, "imdb_id"))?.movie_results?.[0];
      if (m) return { kind: "movie", tmdbId: m.id, season: null, episode: null };
    }
    if (!ev.title || idsOnly) return null;
    const hit = await searchByName(ev.title.slice(0, 200), "movie", ev.year);
    return hit ? { kind: "movie", tmdbId: hit.id, season: null, episode: null, byName: true } : null;
  }

  /* 🆕 Kodi — مكتبتُه تعرف المسلسلَ نفسَه: رقمُه في TMDB مع موسم الحلقة ورقمها كما في المكتبة (ترقيمُ TMDB في سكرابر Kodi الافتراضيّ) */
  if (ev.series?.tmdb && ev.season != null && ev.episode) return { kind: "tv", tmdbId: ev.series.tmdb, season: ev.season, episode: ev.episode };
  for (const [id, source] of [
    [ev.series?.imdb, "imdb_id"],
    [ev.series?.tvdb, "tvdb_id"],
  ] as const) {
    if (!id || ev.season == null || !ev.episode) continue;
    const show = (await findByExternalId(String(id), source))?.tv_results?.[0];
    if (show) return { kind: "tv", tmdbId: show.id, season: ev.season, episode: ev.episode };
  }
  for (const [id, source] of [
    [ev.ids.imdb, "imdb_id"],
    [ev.ids.tvdb, "tvdb_id"],
  ] as const) {
    if (!id) continue;
    const ep = (await findByExternalId(String(id), source))?.tv_episode_results?.[0];
    if (ep?.show_id && Number.isInteger(ep.season_number) && Number.isInteger(ep.episode_number) && ep.episode_number >= 1) {
      return { kind: "tv", tmdbId: ep.show_id, season: ep.season_number, episode: ep.episode_number };
    }
  }
  if (!ev.title || ev.season == null || !ev.episode || idsOnly) return null;
  const show = await searchByName(ev.title.slice(0, 200), "tv");
  return show ? { kind: "tv", tmdbId: show.id, season: ev.season, episode: ev.episode, byName: true } : null;
}

/**
 * يُسجَّل «أنهاها في سيرفره» سؤالاً منتظراً (`played` = نعم: انتهى، فهو يُعرض فوراً) — صامتٌ إن فشل.
 * 🆕 هجرة ٢٣٧ — **ولمن فعّل «سجّل بلا سؤال»** (Loopz+) يُجاب ✓ في الحال: الحلقةُ تُعلَّم بشارة سيرفرها ولا يُسأل عنها.
 */
export async function recordHomeSignal(owner: LinkOwner, ev: HomeEvent, hit: HomeHit) {
  const r = await recordSignal(owner.userId, ev.server, hit.kind, hit.tmdbId, hit.season, hit.episode, true);
  /* 🆕 T825 — أنهاه: موضعُه القديم («وقفت عند 25:10» من إيقافٍ مؤقّتٍ سبق) يُمسح الآن لا حين يجيب عن السؤال. بالمعرّف وحدَه */
  if (!hit.byName) await clearWatchPosition(owner.userId, ev.server, hit.kind, hit.tmdbId, hit.season, hit.episode);
  /* ⚖️ **بالمعرّف وحده**: مطابقةٌ بالاسم قد تكون مسلسلاً آخر، و«حتى هنا» يعلّم ما قبلها كلَّه بلا تراجع — فتبقى سؤالاً */
  if (owner.autoMark && !hit.byName && (r === "added" || r === "touched")) {
    const id = await autoMarkSignal(owner.userId, ev.server, hit.kind, hit.tmdbId, hit.season, hit.episode);
    /* 🆕 T361 — «وصل من Kodi» (أحمد ١٠ نوفمبر): التسجيلُ الصامتُ يُقال لصاحبه، وللفيلم دعوةٌ للتقييم — بعد الختم وحدَه */
    if (id != null) await notifyAutoTracked({ to: owner.userId, source: ev.server, kind: hit.kind, tmdbId: hit.tmdbId, season: hit.season, episode: hit.episode });
    if (id != null) return r;
  }
  /* 🆕 T794 — بقي سؤالاً («أنهاها» ولم يُسجَّل وحده): **يرنّ «شاهدتها؟» الآن** لا بعد دورةٍ — قاعدةُ العاشرة صباحاً ومفتاحُ
     السؤال الواحد كما هما في `runLinkAskPush` (السؤالُ المرسَل لا يُعاد) */
  if (r === "added" || r === "touched") await runLinkAskPush(Date.now(), { user: owner.userId }).catch(() => undefined);
  return r;
}

/**
 * 🆕 T821 (هجرة ٣٠٧) — **«وقف هنا»**: إيقافٌ مؤقّتٌ أو توقّفٌ قبل الاكتمال يُحفظ موضعُه لصاحب الرابط — صامتٌ إن فشل.
 * ⚖️ **بالمعرّف وحده** (كالتسجيل بلا سؤال): مطابقةٌ بالاسم قد تكون عملاً آخر، والموضعُ يُكتب بلا سؤالٍ فلا يُخاطَر به.
 */
export async function recordHomePosition(owner: LinkOwner, ev: HomeEvent, hit: HomeHit) {
  if (!ev.position || hit.byName) return null;
  return recordWatchPosition(owner.userId, ev.server, hit.kind, hit.tmdbId, hit.season, hit.episode, ev.position);
}

/**
 * 🆕 T825 — **جوابُ «أين وقف؟» لإضافة Kodi**: موضعُ صاحب الرابط في هذا العمل، بالثواني، واسمُ مصدره كما يُكتب. الإضافةُ تسأل صاحبَها
 * حين يكون **أبعدَ** مما يعرفه Kodi ومما يُعرض — لا تُرجعه إلى الوراء. ⚖️ **الدقيقُ وحدَه**: موضعُ منصّةٍ مقدَّرٌ من نسبتها («40%»)
 * لا يُعرض ساعةً يُقفز إليها.
 * ⚖️ **الرابطُ صار يقرأ موضعَ صاحبه** بعد أن كان يكتب وحدَه: موضعُ عملٍ واحدٍ يُسأل عنه بمعرّفه، لصاحب الرابط لا لغيره، وبحدِّ
 * المعدّل — والرابطُ نفسُه سرُّ صاحبه كما كان.
 */
export async function homeResumePoint(owner: LinkOwner, hit: HomeHit): Promise<{ seconds: number; source: string } | null> {
  if (hit.byName) return null;
  const p = await watchPositionOf(owner.userId, hit.kind, hit.tmdbId, hit.season, hit.episode);
  if (!p || p.approx || p.seconds < 120) return null;
  return { seconds: p.seconds, source: positionSourceName(p.source) };
}
