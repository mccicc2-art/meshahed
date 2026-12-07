import "server-only";
import { createServiceClient } from "@/lib/supabase/service";
import { discoverArabicOriginals, getMovieIn, getTvIn, type SearchResult } from "@/lib/tmdb";
import { riyadhToday } from "@/core/cinema";
import { acceptMatch, parseSearch, parseWork, type ElcinemaKind } from "@/core/elcinemaParse";

/**
 * ====== 🆕 T700 — تحديثُ السينما.كوم يوميّاً، وأربعون عملاً عربيّاً جديداً كلَّ يوم (الجدول في ٢٩٤) ======
 *
 * **لماذا** (أحمد ٢ ديسمبر: «أ و كذلك يضيف ٤٠ عمل جديد غير موجود بحيث بعد مرور ٣٠ يوم يكون قدر يسجل ١٢٠٠ عمل عربي»):
 * بذرةُ T695 جُمعت يدويّاً مرّةً، فلا تقييمٌ يتحدّث ولا عملٌ جديدٌ يدخل. وهنا يجري ذلك وحدَه بلا مهمّةٍ مجدولة (المستودعُ بلا
 * cron — كتقويم لوبز): **بعد ردِّ الرئيسيّة** (`after`) يحجز أوّلُ طلبٍ في كلِّ نصف ساعةٍ صفَّه في `elcinema_runs` ويعمل دفعةً
 * لا تتجاوز أربعين ثانية، والباقي يمرّ بلا شيء.
 *
 * - **ما في الدفعة، بالترتيب**: (١) أعمالُ المكتبات العربيّة التي لم تُفحص بعد — ما يضيفه عضوٌ اليوم يأخذ تقييمه اليوم؛
 *   (٢) أعمالٌ عربيّةٌ جديدة من قائمة TMDB بعدد الأصوات، فيلمٌ ثمّ مسلسل، من حيث وقفت الدفعةُ السابقة، حتى **أربعين مسجَّلةٍ
 *   في اليوم** (وستّين محاولةً على الأكثر)؛ (٣) **أربعون تحديثاً في اليوم** للأقدم فحصاً (أسبوعٌ فأكثر)، ومعها ما لم يُطابَق
 *   قبل شهرٍ يُبحث عنه ثانيةً (مسلسلاتُ الموسم تُضاف إلى السينما.كوم متأخّرة).
 * - **القبولُ صارمٌ** (`acceptMatch`): النوعُ والسنةُ والاسمُ العربيّ — والشكُّ يُسجَّل «لم يُطابَق» فلا يُسأل عنه كلَّ يوم.
 * - **بلطفٍ مع موقعهم**: طلبٌ واحدٌ في كلِّ مرّة، وثانيةٌ ونصفٌ بينها، وباسمٍ صريح (`LoopzBot`). وردُّ ٤٠٣/٤٢٩ يوقف اليومَ كلَّه
 *   (`note = 'blocked'`) — ما سُجّل يبقى، والصفحةُ تعرض ما عندها.
 * - 🌍 **المنصّاتُ يعرضها الموقعُ بحسب بلد الزائر** (من الخادم ظهرت «Sling TV» الأمريكيّة حيث يرى المتصفّحُ السعوديُّ «OSN+»
 *   و«شاهد» — قيس ٢ ديسمبر على «تسليم أهالي»): فالتحديثُ **لا يمسّ منصّاتِ صفٍّ موجود** (بذرةُ T695 قُرئت من متصفّحٍ في
 *   السعوديّة)، والعملُ الجديدُ يأخذ منها ما يُشاهَد في المنطقة وحده (`REGION_PLATFORMS`) — قائمةٌ ناقصةٌ أهونُ من منصّةٍ لا تعمل
 *   عند القارئ.
 * - ⚖️ **يُعرض دائماً باسم السينما.كوم ورابطٍ إلى صفحة العمل** (`lib/elcinema.ts`)، وطلبُ الترخيص مكتوبٌ إليهم (٢ ديسمبر).
 */

const NEW_PER_DAY = 40;
const NEW_TRIES_PER_DAY = 60;
const REFRESH_PER_DAY = 40;
const LIBRARY_PER_BATCH = 10;
const MISS_RETRY_PER_BATCH = 4;
const BATCH_BUDGET_MS = 40_000;
const GAP_MS = 1500;
const FETCH_TIMEOUT_MS = 10_000;
const SLOT_MS = 30 * 60_000;
const CHECK_EVERY_MS = 10 * 60_000;
const REFRESH_AFTER_MS = 7 * 86_400_000;
const MISS_RETRY_MS = 30 * 86_400_000;
const PAGE_HOPS_PER_BATCH = 5;
const SEARCH_CANDIDATES = 4;
const UA = "LoopzBot/1.0 (+https://loopztv.com)";
/** منصّاتٌ تُشاهَد في السعوديّة والخليج — ما سواها (Sling TV وأمثالُها) يظهر للخادم بحكم بلده لا بحكم القارئ */
const REGION_PLATFORMS = new Set([
  "watchit", "shahid", "netflix", "osn_plus", "youtube", "amazon", "prime_video", "tod", "yango_play", "starzplay", "viu",
  "disney_plus", "apple_tv", "weyyak", "jawwy", "stc_tv", "tabie", "aloula", "maraya", "shasha", "awaan", "dubai_plus",
]);
const BASE = "https://elcinema.com";

type Sb = Awaited<ReturnType<typeof createServiceClient>>;

class Blocked extends Error {}

let checkedAt = 0;
let lastFetch = 0;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** صفحةٌ من السينما.كوم — واحدةٌ في كلِّ مرّة وبينها مهلة. `null` = لا صفحة (٤٠٤) أو تعثّرٌ عابر؛ والحجبُ يرمي */
async function page(path: string): Promise<string | null> {
  const wait = lastFetch + GAP_MS - Date.now();
  if (wait > 0) await sleep(wait);
  lastFetch = Date.now();
  try {
    const res = await fetch(`${BASE}${path}`, {
      headers: { "user-agent": UA, "accept-language": "ar" },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      cache: "no-store",
    });
    if (res.status === 403 || res.status === 429) throw new Blocked(String(res.status));
    if (!res.ok) return null;
    return await res.text();
  } catch (e) {
    if (e instanceof Blocked) throw e;
    return null;
  }
}

const hasArabic = (s: string | undefined | null) => !!s && /[؀-ۿ]/.test(s);

/** الأسماءُ التي يُبحث بها: العربيُّ الأصليُّ أوّلاً ثمّ العربيُّ المترجَم — بلا تكرار */
function namesOf(...xs: (string | undefined | null)[]): string[] {
  const out: string[] = [];
  for (const x of xs) if (hasArabic(x) && !out.includes(x!.trim())) out.push(x!.trim());
  return out;
}

const yearOf = (d: string | null | undefined) => (d && /^\d{4}/.test(d) ? Number(d.slice(0, 4)) : null);

type Outcome = "hit" | "miss" | "error";

/** يبحث عن العمل في السينما.كوم ويكتب صفّه (مطابَقاً أو «لم يُطابَق»). تعثّرُ الشبكة لا يكتب شيئاً فيُعاد في دفعةٍ لاحقة */
async function matchAndStore(sb: Sb, kind: ElcinemaKind, tmdbId: number, names: string[], year: number | null): Promise<Outcome> {
  if (!names.length) {
    await sb.from("elcinema_titles").upsert({ media_type: kind, tmdb_id: tmdbId, elcinema_id: null, checked_at: new Date().toISOString() });
    return "miss";
  }
  const html = await page(`/search/?q=${encodeURIComponent(names[0])}`);
  if (html == null) return "error";
  for (const [rank, id] of parseSearch(html, SEARCH_CANDIDATES).entries()) {
    const w = await page(`/work/${id}/`);
    if (w == null) continue;
    const work = parseWork(w, id);
    /* T702 — الترتيبُ يُمرَّر: العملُ المسجَّلُ باسمٍ إنجليزيٍّ يُقبل أوّلَ نتيجةٍ فقط */
    if (!acceptMatch(work, { kind, year, names }, rank)) continue;
    const up = await sb.from("elcinema_titles").upsert({
      media_type: kind,
      tmdb_id: tmdbId,
      elcinema_id: id,
      rating: work.rating,
      minutes: work.minutes,
      platforms: work.platforms.filter((p) => REGION_PLATFORMS.has(p)),
      checked_at: new Date().toISOString(),
    });
    return up.error ? "error" : "hit";
  }
  const up = await sb.from("elcinema_titles").upsert({ media_type: kind, tmdb_id: tmdbId, elcinema_id: null, checked_at: new Date().toISOString() });
  return up.error ? "error" : "miss";
}

/** الاسمُ والسنةُ من TMDB لعملٍ نعرف رقمه فقط (أعمالُ المكتبات، وما لم يُطابَق من قبل) */
async function lookup(kind: ElcinemaKind, id: number): Promise<{ names: string[]; year: number | null } | null> {
  try {
    if (kind === "tv") {
      const d = await getTvIn(id, "ar-SA");
      return { names: namesOf(d.original_name, d.name), year: yearOf(d.first_air_date) };
    }
    const d = await getMovieIn(id, "ar-SA");
    return { names: namesOf(d.original_title, d.title), year: yearOf(d.release_date) };
  } catch {
    return null;
  }
}

type Counts = { added: number; refreshed: number; library: number; missed: number; newTries: number };

/** بعد الردّ: دفعةٌ من تحديث السينما.كوم إن بقي من حصّة اليوم شيءٌ ولم تُحجز هذه النصفُ ساعة — نداءٌ للقاعدة كلَّ عشر دقائق في
 *  النسخة الواحدة على الأكثر. غيابُ الجدول (قبل ٢٩٤) أو أيُّ تعثّرٍ = لا شيء، بصمت */
export async function refreshElcinema(): Promise<void> {
  if (Date.now() - checkedAt < CHECK_EVERY_MS) return;
  checkedAt = Date.now();
  const sb = await createServiceClient();
  const today = riyadhToday();
  const runs = await sb.from("elcinema_runs").select("added,refreshed,missed,note,movie_page,tv_page,slot").eq("day", today);
  if (runs.error) return;
  const rows = runs.data ?? [];
  if (rows.some((r) => r.note === "blocked")) return;
  const done: Counts = {
    added: rows.reduce((a, r) => a + (r.added ?? 0), 0),
    refreshed: rows.reduce((a, r) => a + (r.refreshed ?? 0), 0),
    library: 0,
    missed: 0,
    newTries: rows.reduce((a, r) => a + (r.added ?? 0) + (r.missed ?? 0), 0),
  };
  const lib = await sb.rpc("elcinema_library_candidates", { p_limit: LIBRARY_PER_BATCH });
  const libRows = ((lib.data ?? []) as { media_type: string; tmdb_id: number }[]).filter((r) => r.media_type === "tv" || r.media_type === "movie");
  const wantNew = done.added < NEW_PER_DAY && done.newTries < NEW_TRIES_PER_DAY;
  const wantRefresh = done.refreshed < REFRESH_PER_DAY;
  if (!libRows.length && !wantNew && !wantRefresh) return;

  /* موضعُ القراءة في قائمة TMDB: من آخر دفعةٍ في أيِّ يوم */
  const last = await sb.from("elcinema_runs").select("movie_page,tv_page").order("slot", { ascending: false }).limit(1).maybeSingle();
  const pages = { movie: last.data?.movie_page ?? 1, tv: last.data?.tv_page ?? 1 };
  const slot = new Date(Math.floor(Date.now() / SLOT_MS) * SLOT_MS).toISOString();
  /* 🆕 T820 — **حجزٌ هادئ** (`ON CONFLICT DO NOTHING`): الجدولةُ تنادي كلَّ عشر دقائق والخانةُ نصفُ ساعة، فكان إدخالٌ عاديٌّ يسجّل
     خطأَ «مفتاحٍ مكرّر» في سجلّ القاعدة مرّتين من كلِّ ثلاث (٤٦ سطراً في يوم ٧ ديسمبر) — ضجيجٌ يخفي الأعطالَ الحقيقيّة. المحجوزُ يعود
     صفّاً فارغاً بلا خطأ، والحَكَمُ هو المفتاحُ الأساسيّ نفسُه */
  const claim = await sb
    .from("elcinema_runs")
    .upsert({ slot, day: today, movie_page: pages.movie, tv_page: pages.tv }, { onConflict: "slot", ignoreDuplicates: true })
    .select("slot");
  if (claim.error || !claim.data?.length) return;

  const deadline = Date.now() + BATCH_BUDGET_MS;
  const c: Counts = { added: 0, refreshed: 0, library: 0, missed: 0, newTries: 0 };
  let note: string | null = null;
  try {
    /* ١ — أعمالُ المكتبات أوّلاً */
    for (const r of libRows) {
      if (Date.now() > deadline) break;
      const kind = r.media_type as ElcinemaKind;
      const info = await lookup(kind, r.tmdb_id);
      if (!info) continue;
      const o = await matchAndStore(sb, kind, r.tmdb_id, info.names, info.year);
      if (o === "hit") c.library++;
      else if (o === "miss") c.missed++;
    }
    /* ٢ — الجديد: فيلمٌ ثمّ مسلسل من قائمة TMDB العربيّة، من حيث وقفنا */
    const queue: Record<ElcinemaKind, SearchResult[]> = { movie: [], tv: [] };
    const ended: Record<ElcinemaKind, boolean> = { movie: false, tv: false };
    let hops = 0;
    const next = async (kind: ElcinemaKind): Promise<SearchResult | null> => {
      while (!queue[kind].length && !ended[kind] && hops < PAGE_HOPS_PER_BATCH) {
        hops++;
        const p = pages[kind];
        const got = await discoverArabicOriginals(kind, p);
        const ids = got.results.map((x) => x.id);
        const known = ids.length
          ? await sb.from("elcinema_titles").select("tmdb_id").eq("media_type", kind).in("tmdb_id", ids)
          : { data: [], error: null };
        if (known.error) return null;
        const seen = new Set((known.data ?? []).map((x) => x.tmdb_id as number));
        queue[kind] = got.results.filter((x) => !seen.has(x.id));
        /* صفحةٌ لم يبقَ فيها جديدٌ ⇒ التي بعدها؛ والصفحةُ الحاليّة تبقى موضعَ القراءة ما دام فيها ما لم يُفحص */
        if (!queue[kind].length) {
          if (p >= got.totalPages) ended[kind] = true;
          else pages[kind] = p + 1;
        }
      }
      return queue[kind].shift() ?? null;
    };
    let turn: ElcinemaKind = (done.newTries % 2 === 0 ? "movie" : "tv");
    while (
      done.added + c.added < NEW_PER_DAY &&
      done.newTries + c.newTries < NEW_TRIES_PER_DAY &&
      Date.now() < deadline &&
      !(ended.movie && ended.tv)
    ) {
      const kind = turn;
      turn = turn === "movie" ? "tv" : "movie";
      const item = await next(kind);
      if (!item) {
        if (hops >= PAGE_HOPS_PER_BATCH && !queue.movie.length && !queue.tv.length) break;
        continue;
      }
      const names = kind === "tv" ? namesOf(item.original_name, item.name) : namesOf(item.original_title, item.title);
      const year = yearOf(kind === "tv" ? item.first_air_date : item.release_date);
      const o = await matchAndStore(sb, kind, item.id, names, year);
      if (o === "error") continue;
      c.newTries++;
      if (o === "hit") c.added++;
      else c.missed++;
    }
    /* ٣ — التحديث: الأقدمُ فحصاً، وما لم يُطابَق قبل شهر */
    if (done.refreshed < REFRESH_PER_DAY && Date.now() < deadline) {
      const stale = await sb
        .from("elcinema_titles")
        .select("media_type,tmdb_id,elcinema_id")
        .not("elcinema_id", "is", null)
        .lt("checked_at", new Date(Date.now() - REFRESH_AFTER_MS).toISOString())
        .order("checked_at", { ascending: true })
        .limit(Math.min(REFRESH_PER_DAY - done.refreshed, 20));
      for (const r of stale.data ?? []) {
        if (Date.now() > deadline || done.refreshed + c.refreshed >= REFRESH_PER_DAY) break;
        const id = r.elcinema_id as number;
        const w = await page(`/work/${id}/`);
        const now = new Date().toISOString();
        if (w == null) {
          /* صفحةٌ لم تجب: يُؤجَّل أسبوعاً لا يُمسح — لعلّها عطلٌ عابر */
          await sb.from("elcinema_titles").update({ checked_at: now }).eq("media_type", r.media_type).eq("tmdb_id", r.tmdb_id);
          continue;
        }
        const work = parseWork(w, id);
        await sb
          .from("elcinema_titles")
          /* المنصّاتُ لا تُمسّ (ما يراه الخادمُ منها يتبع بلدَه)، وتقييمٌ أو مدّةٌ لم تُقرأ لا تمحو ما عُرف */
          .update({ rating: work.rating ?? undefined, minutes: work.minutes ?? undefined, checked_at: now })
          .eq("media_type", r.media_type)
          .eq("tmdb_id", r.tmdb_id);
        c.refreshed++;
      }
      const misses = await sb
        .from("elcinema_titles")
        .select("media_type,tmdb_id")
        .is("elcinema_id", null)
        .lt("checked_at", new Date(Date.now() - MISS_RETRY_MS).toISOString())
        .order("checked_at", { ascending: true })
        .limit(MISS_RETRY_PER_BATCH);
      for (const r of misses.data ?? []) {
        if (Date.now() > deadline) break;
        const kind = r.media_type as ElcinemaKind;
        const info = await lookup(kind, r.tmdb_id as number);
        if (!info) continue;
        const o = await matchAndStore(sb, kind, r.tmdb_id as number, info.names, info.year);
        if (o === "hit") c.refreshed++;
      }
    }
  } catch (e) {
    note = e instanceof Blocked ? "blocked" : "error";
  }
  await sb
    .from("elcinema_runs")
    .update({ finished_at: new Date().toISOString(), added: c.added, refreshed: c.refreshed, library: c.library, missed: c.missed, movie_page: pages.movie, tv_page: pages.tv, note })
    .eq("slot", slot);
  console.warn(
    `[elcinema] day=${today} added=${c.added} refreshed=${c.refreshed} library=${c.library} missed=${c.missed} pages=${pages.movie}/${pages.tv}${note ? ` note=${note}` : ""}`,
  );
}
