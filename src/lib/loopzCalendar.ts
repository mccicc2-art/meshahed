import "server-only";
import { after } from "next/server";
import { createServiceClient } from "@/lib/supabase/service";
import { createClient } from "@/lib/supabase/server";
import { getUserId, type FollowRow } from "@/lib/data";
import { discoverForCalendar, getEpisode, getSeason, getTvFor, movieForCalendar, type Episode, type SearchResult } from "@/lib/tmdb";
import { railGuard } from "@/lib/topChart";
import { cinemaFresh, riyadhToday } from "@/core/cinema";
import { BROWSE_GENRES } from "@/core/browse";
import { MONTHS_AHEAD, type CalendarEntry } from "@/core/calendar";
import { airReadPlan, airedEntries, watchedKey, type AiredEpisode, type AiredShow } from "@/core/airedEntries";
import { SLACK_DAYS, buildWindow, shiftDay, type LoopzCalendarRow, type LoopzCalendarTag } from "@/core/loopzCalendar";

/**
 * ====== 🆕 T639 — تقويمُ لوبز: البناءُ اليوميّ والقراءة (الجدولان في ٢٨٢) ======
 *
 * **لماذا** (تسجيلُ أحمد ٢٩ نوفمبر: «أسبوعك» والتقويم فارغان والصالاتُ فيها تسعةُ أفلامٍ قادمة): الاقتراحاتُ كانت تُحسب
 * في الطلب نفسِه من TMDB وقائمة الصالات بميزانيّة ٠٫٩ ثانية، وما لم يصل يرجع فارغاً بلا أثر — وطلباتُ الرئيسيّة يومَها
 * ١١–٧٣ ثانية. أحمد: «تحسب مسبقا … و كل المستخدمين يسحب منه حسب اهتمامه و تقويم لوبز يتحدث يوميا و البيانات تبقى».
 *
 * - **البناءُ مرّةً في اليوم للجميع** (`refreshLoopzCalendar`): 🆕 T794/T798 — تستدعيه جدولةُ Vercel كلَّ عشر دقائق
 *   (`/api/v1/cron/jobs`، قرارُ أحمد ٥ ديسمبر «٣أ»)، لا ردُّ الرئيسيّة والتقويم كما كان. أوّلُ دورةٍ في اليوم تحجزه بصفِّ
 *   `loopz_calendar_runs` (مفتاحٌ أساسيّ: لا يبني اثنان معاً) والباقي يمرّ بلا شيء. بناءٌ انقطع (حدُّ الدالّة · TMDB)
 *   يُعاد بعد نصف ساعة، وما كتبه قبل انقطاعه باقٍ.
 * - **ما يُبنى** من أوّل الشهر السابق إلى آخر المسموح (`buildWindow`):
 *   - `release` · `starts` — أشهرُ ما يبدأ في كلِّ شهر (أفلامٌ ثلاثُ صفحاتٍ ومسلسلاتٌ صفحتان)، **ومعه** صفحةٌ لكلِّ نوعٍ من أنواع
 *     التصفّح في الشهرين القريبين — كي يجد صاحبُ «الجريمة والغموض» عملَه وإن لم يكن في الأشهر عامّةً.
 *   - `cinema` — صفوفُ `cinema_titles` المطابَقةُ بتاريخ نزولها في الصالات؛ المستقبلُ ممّا قرأه الوكيلُ في آخر قراءته (`cinemaFresh`).
 *   كلُّ عملٍ باسميه وملصقيه وأصله (القارئُ يختار بلغته ووضع أسمائه)، وأنواعِه ولغتِه للتصفية. الحارسُ نفسُه: التوك شو والأخبار
 *   تسقط، والأنمي يسقط من السينما وحدها (كقسم «في السينما»).
 * - **لا حذف**: يُحدَّث `last_seen` وحده، والقراءةُ تختار ما زال صحيحاً (`stillTrue` في `core/loopzCalendar.ts`).
 * - **مراجعةُ T639**: السينما تُكتب أوّلاً (هي لبُّ الطلب)، ثمّ «لذوقك» دفعةً دفعة بالأقرب فالأبعد، وسقفُ وقتٍ للبناء كلِّه — فبناءٌ
 *   قطعه حدُّ الدالّة لا يضيع كلُّه. ويُختم البناءُ ما لم يتعثّر أكثرُ من ربع صفحات TMDB أو كتابةٌ: فيلمٌ حُذف من TMDB يُتخطّى ولا
 *   يمنع الختم (كان سيُعيد البناءَ كلَّ نصف ساعةٍ أبداً). والقراءةُ تطبّق قاعدةَ الصحّة في الاستعلام نفسِه وتقرأ بالصفحات (حدُّ
 *   الألف في PostgREST يقصّ بلا خطأ).
 */

/** 🆕 T798 (المراجعُ المستقلّ) — **خمسُ دقائق لا عشر**: الجدولةُ تنادي كلَّ عشر دقائق، وبوّابةٌ بطولها في نسخةٍ دافئة تُسقط دورةً
 *  وصلت قبل موعدها بثوانٍ، فيصير البناءُ وفحصُ الحلقات كلَّ عشرين دقيقة. نصفُ الفترة يُبقي البوّابةَ حارسةً من التكرار ولا يُسقط دورة */
const CHECK_EVERY_MS = 5 * 60_000;
const STALE_CLAIM_MS = 30 * 60_000;
const CONCURRENCY = 8;
const MOVIE_PAGES = 3;
const TV_PAGES = 2;
const CHUNK = 400;
/** سقفُ وقت البناء كلِّه — ما لم يُسأل قبله يبقى بآخر ما رُئي (مهلةُ `SLACK_DAYS`)، وما جُمع يُكتب */
const BUILD_BUDGET_MS = 90_000;
/** نسبةُ صفحات TMDB المتعثّرة التي لا يُختم بعدها البناء (يُعاد بعد نصف ساعة) */
const MAX_FAILED_SHARE = 0.25;
/** قراءةُ الوكيل أقدمُ من هذا ⇒ قائمةُ «قريباً» لا يُعتمد عليها (عتبةُ `getCinema` نفسُها) */
const CINEMA_STALE_DAYS = 10;
const READ_BUDGET_MS = 3000;
const READ_PAGE = 1000;
const READ_PAGES = 6;
const TITLE_MAX = 300;
const IDS_CHUNK = 200;

let checkedDay = "";
let checkedAt = 0;

type Sb = Awaited<ReturnType<typeof createServiceClient>>;

/** من الجدولة: يبني تقويمَ اليوم إن لم يُبنَ — نداءٌ واحدٌ للقاعدة كلَّ خمس دقائق في النسخة الواحدة على الأكثر.
 *  🆕 T641 — ومعه فحصُ ما نزل من حلقات المكتبات (`sweepEpisodes`): مستقلٌّ عنه، فتعثّرُ أحدهما لا يوقف الآخر */
export async function refreshLoopzCalendar(): Promise<void> {
  const today = riyadhToday();
  if (checkedDay === today && Date.now() - checkedAt < CHECK_EVERY_MS) return;
  checkedDay = today;
  checkedAt = Date.now();
  const sb = await createServiceClient();
  await Promise.allSettled([buildDay(sb, today), sweepEpisodes(sb, today)]);
}

async function buildDay(sb: Sb, today: string): Promise<void> {
  const cur = await sb.from("loopz_calendar_runs").select("day,started_at,finished_at").eq("day", today).maybeSingle();
  if (cur.error) {
    console.warn(`[loopz-cal] runs read failed: ${cur.error.code ?? cur.error.message}`);
    return;
  }
  if (cur.data?.finished_at) return;
  let claimed = false;
  if (!cur.data) {
    const ins = await sb.from("loopz_calendar_runs").insert({ day: today }).select("day");
    claimed = !ins.error && (ins.data?.length ?? 0) > 0;
  } else if (Date.parse(cur.data.started_at as string) < Date.now() - STALE_CLAIM_MS) {
    const up = await sb
      .from("loopz_calendar_runs")
      .update({ started_at: new Date().toISOString() })
      .eq("day", today)
      .is("finished_at", null)
      .lt("started_at", new Date(Date.now() - STALE_CLAIM_MS).toISOString())
      .select("day");
    claimed = !up.error && (up.data?.length ?? 0) > 0;
  }
  if (!claimed) return;
  const t0 = Date.now();
  const r = await build(sb, today, t0 + BUILD_BUDGET_MS);
  /* يُختم البناءُ إذا جرى كلُّه: صفحاتٌ تخطّاها سقفُ الوقت تعني محاولةً بعد نصف ساعة (ما كُتب باقٍ)، والتعثّرُ يُقاس بما جرى فعلاً */
  const ran = r.pagesAsked - r.pagesSkipped;
  const ok = r.writeFailed === 0 && r.cinemaOk && r.pagesSkipped === 0 && r.pagesFailed <= ran * MAX_FAILED_SHARE;
  if (ok) await sb.from("loopz_calendar_runs").update({ finished_at: new Date().toISOString(), rows: r.rows }).eq("day", today);
  /* 🆕 T781 — بناءُ اليوم كُتب: ما حُفظ من القراءة قبله لا يُعاد */
  if (r.rows) readMemo.clear();
  console.warn(
    `[loopz-cal] day=${today} ok=${ok ? 1 : 0} rows=${r.rows} pages=${r.pagesAsked - r.pagesSkipped}/${r.pagesAsked} pageFail=${r.pagesFailed} ` +
      `missingFilms=${r.missingFilms} writeFail=${r.writeFailed} cinema=${r.cinemaOk ? 1 : 0} ms=${Date.now() - t0}`,
  );
}

type Draft = Omit<LoopzCalendarRow, "last_seen">;
type BuildResult = { rows: number; pagesAsked: number; pagesFailed: number; pagesSkipped: number; missingFilms: number; writeFailed: number; cinemaOk: boolean };

async function build(sb: Sb, today: string, deadline: number): Promise<BuildResult> {
  const w = buildWindow(today, MONTHS_AHEAD);
  const res: BuildResult = { rows: 0, pagesAsked: 0, pagesFailed: 0, pagesSkipped: 0, missingFilms: 0, writeFailed: 0, cinemaOk: false };
  const write = async (drafts: Draft[]) => {
    const all = drafts.map((d) => ({ ...d, last_seen: today }));
    for (let i = 0; i < all.length; i += CHUNK) {
      /* `first_seen` لا يُرسل فيبقى أوّلَ يومٍ رُئي فيه الصفّ */
      const { error } = await sb.from("loopz_calendar").upsert(all.slice(i, i + CHUNK), { onConflict: "date,kind,tmdb_id,tag" });
      if (error) {
        res.writeFailed++;
        console.warn(`[loopz-cal] write failed: ${error.code ?? error.message}`);
      } else res.rows += Math.min(CHUNK, all.length - i);
    }
  };

  /* ——— ١ · السينما أوّلاً: تاريخُ النزول في صالات السعوديّة ——— */
  try {
    const { data, error } = await sb
      .from("cinema_titles")
      .select("tmdb_id,release_date,last_seen")
      .not("tmdb_id", "is", null)
      .gte("release_date", w.from)
      .lte("release_date", w.to)
      .limit(1000);
    if (error) throw error;
    const rows = (data ?? []) as { tmdb_id: number; release_date: string; last_seen: string }[];
    const latestRead = rows.reduce((m, r) => (r.last_seen > m ? r.last_seen : m), "");
    const stale = !latestRead || (Date.parse(today) - Date.parse(latestRead)) / 86_400_000 > CINEMA_STALE_DAYS;
    /* الماضي كما قرأه الوكيل؛ والمستقبلُ ممّا في آخر قراءته وحدَه (فيلمٌ أُزيل من «قريباً» لا يبقى في يومه) */
    const keep = rows.filter((r) => (r.release_date < today ? true : !stale && cinemaFresh(r.last_seen, latestRead)));
    const ids = [...new Set(keep.map((r) => r.tmdb_id))];
    const details = new Map<number, { ar: Awaited<ReturnType<typeof movieForCalendar>>; en: Awaited<ReturnType<typeof movieForCalendar>> }>();
    await pool(ids, async (id) => {
      const [ar, en] = await Promise.all([movieForCalendar(id, "ar-SA"), movieForCalendar(id, "en-US")]);
      /* فيلمٌ لا يجيب عنه TMDB (حُذف · للكبار) يُتخطّى ويُعدّ — لا يمنع ختمَ البناء */
      if (!ar && !en) res.missingFilms++;
      details.set(id, { ar, en });
    });
    const drafts: Draft[] = [];
    for (const r of keep) {
      const d = details.get(r.tmdb_id);
      const base = d?.en ?? d?.ar;
      if (!base) continue;
      const genre_ids = (base.genres ?? []).map((g) => g.id);
      /* حارسُ قسم «في السينما» نفسُه: الأنمي يغادر إلى تبويبه، والتوك شو والأخبار ليست هنا */
      if (railGuard([{ genre_ids, original_language: base.original_language }], { anime: "drop", unmute: true }).length === 0) continue;
      /* 🆕 T933 (أحمد ١١ ديسمبر بلقطتين: «ليه كل شخص عنده تاريخ مختلف؟» ثمّ «س٥٩: العرض الأبكر من TMDB») — يومُ الفيلم في التقويم
         يومُه في TMDB (أوّلُ عرضٍ في العالم) لا يومُ صالات السعوديّة: كان العضوُ الذي يرى الفيلمَ من مكتبته أو «لذوقك» يراه في يومٍ،
         ومن يراه في «أفلام السينما» في يومٍ آخر (Avengers ١٥ و١٦). وإن لم يكن لـTMDB يومٌ صالحٌ داخل مدى البناء بقي يومُ الصالات —
         فيلمٌ عُرض في الخارج قبل شهورٍ ونزل صالاتنا الآن لا يسقط من التقويم */
      const tmdbDay = (d?.en as { release_date?: string } | null)?.release_date ?? (d?.ar as { release_date?: string } | null)?.release_date ?? "";
      const day = /^\d{4}-\d{2}-\d{2}$/.test(tmdbDay) && tmdbDay >= w.from && tmdbDay <= w.to ? tmdbDay : r.release_date;
      drafts.push({
        date: day,
        kind: "movie",
        tmdb_id: r.tmdb_id,
        tag: "cinema",
        title_ar: clip(d?.ar?.title),
        title_en: clip(d?.en?.title),
        title_orig: clip(base.original_title),
        poster_ar: d?.ar?.poster_path ?? null,
        poster_en: d?.en?.poster_path ?? null,
        genre_ids: genre_ids.slice(0, 20),
        lang: (base.original_language ?? "").slice(0, 8) || null,
        popularity: base.popularity ?? 0,
      });
    }
    await write(dedupe(drafts));
    res.cinemaOk = true;
  } catch (e) {
    console.warn(`[loopz-cal] cinema failed: ${(e as { code?: string; message?: string })?.code ?? (e as Error)?.message}`);
  }

  /* ——— ٢ · «لذوقك»: دفعاتٌ بالأقرب فالأبعد، تُكتب كلُّ دفعةٍ حين تكتمل ——— */
  const [prev, current, next, ...far] = w.months;
  type Ask = { kind: "movie" | "tv"; from: string; to: string; page: number; genreIds?: number[] };
  const monthAsks = (m: { from: string; to: string }): Ask[] => [
    ...Array.from({ length: MOVIE_PAGES }, (_, i) => ({ kind: "movie" as const, ...m, page: i + 1 })),
    ...Array.from({ length: TV_PAGES }, (_, i) => ({ kind: "tv" as const, ...m, page: i + 1 })),
  ];
  const near = { from: current.from, to: (next ?? current).to };
  const genreAsks: Ask[] = BROWSE_GENRES.flatMap((g) => [
    ...(g.movie.length ? [{ kind: "movie" as const, ...near, page: 1, genreIds: g.movie }] : []),
    ...(g.tv.length ? [{ kind: "tv" as const, ...near, page: 1, genreIds: g.tv }] : []),
  ]);
  const batches: Ask[][] = [monthAsks(current), ...(next ? [monthAsks(next)] : []), genreAsks, ...far.map(monthAsks), monthAsks(prev)];
  for (const batch of batches) {
    res.pagesAsked += batch.length * 2;
    if (Date.now() > deadline) {
      res.pagesSkipped += batch.length * 2;
      continue;
    }
    const works = new Map<string, { kind: "movie" | "tv"; ar?: SearchResult; en?: SearchResult }>();
    await pool(
      batch.flatMap((a) => (["ar-SA", "en-US"] as const).map((language) => ({ ...a, language }))),
      async (a) => {
        if (Date.now() > deadline) {
          res.pagesSkipped++;
          return;
        }
        try {
          const found = await discoverForCalendar(a.kind, { from: a.from, to: a.to, page: a.page, language: a.language, genreIds: a.genreIds });
          for (const r of railGuard(found, { anime: "keep", unmute: true })) {
            const k = `${a.kind}-${r.id}`;
            const cur = works.get(k) ?? { kind: a.kind };
            if (a.language === "ar-SA") cur.ar = r;
            else cur.en = r;
            works.set(k, cur);
          }
        } catch {
          res.pagesFailed++;
        }
      },
    );
    const drafts: Draft[] = [];
    for (const v of works.values()) {
      const base = v.en ?? v.ar;
      if (!base) continue;
      const date = (v.kind === "movie" ? base.release_date : base.first_air_date) ?? "";
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < w.from || date > w.to) continue;
      /* بلا ملصقٍ بلغتيه لا يُحفظ — الخانةُ ملصقُها هو المحتوى (`upcomingByFilter` كان يُسقطه) */
      if (!v.ar?.poster_path && !v.en?.poster_path) continue;
      drafts.push({
        date,
        kind: v.kind,
        tmdb_id: base.id,
        tag: (v.kind === "tv" ? "starts" : "release") as LoopzCalendarTag,
        title_ar: clip(v.ar?.title ?? v.ar?.name),
        title_en: clip(v.en?.title ?? v.en?.name),
        title_orig: clip(v.kind === "movie" ? base.original_title : base.original_name),
        poster_ar: v.ar?.poster_path ?? null,
        poster_en: v.en?.poster_path ?? null,
        genre_ids: (base.genre_ids ?? []).slice(0, 20),
        lang: (base.original_language ?? "").slice(0, 8) || null,
        popularity: base.popularity ?? 0,
      });
    }
    await write(dedupe(drafts));
  }
  return res;
}

/** صفٌّ واحدٌ لكلِّ مفتاح — دفعةٌ فيها المفتاحُ مرّتين تُرفض كلُّها («cannot affect row a second time») */
function dedupe(drafts: Draft[]): Draft[] {
  const m = new Map<string, Draft>();
  for (const d of drafts) m.set(`${d.date}|${d.kind}|${d.tmdb_id}|${d.tag}`, d);
  return [...m.values()];
}

/** اسمٌ منظَّفٌ بسقف القاعدة — اسمٌ أطولُ كان سيُسقط دفعتَه كلَّها بقيد الجدول */
function clip(v: string | null | undefined): string | null {
  const t = (v ?? "").trim();
  return t ? t.slice(0, TITLE_MAX) : null;
}

async function pool<T>(items: T[], run: (x: T) => Promise<void>): Promise<void> {
  let next = 0;
  const worker = async () => {
    while (next < items.length) await run(items[next++]);
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, items.length) }, worker));
}

const COLUMNS = "date,kind,tmdb_id,tag,title_ar,title_en,title_orig,poster_ar,poster_en,genre_ids,lang,popularity,last_seen";

type LoopzCalendarRead = { rows: LoopzCalendarRow[]; latest: string; seen: Pick<LoopzCalendarRow, "kind" | "tmdb_id" | "tag" | "last_seen">[] };

/* 🆕 T781 (أحمد بتسجيل: «اول ما ادخل ماتظهر افلام السنما و ذوقك») — **القراءةُ واحدةٌ للأعضاء كلِّهم فتُحفظ في النسخة عشرَ دقائق**:
   بعد كلِّ رفعٍ تبدأ النسخُ باردةً ويطلب التطبيقُ نحو خمسة عشر طلباً معاً، فتجاوزت القراءةُ سقفَها (سجلُّ ٥ ديسمبر: الرئيسيّةُ
   ١١ مرّةً في يومٍ والتقويمُ في طلب أحمد نفسِه) وخرج التقويمُ بلا اقتراحات. الآن ما قُرئ مرّةً يُعاد بلا قاعدة، والطلباتُ المتزامنةُ
   على المدى نفسِه (أعضاءٌ يفتحون التقويمَ معاً) تتشارك قراءةً واحدة — الرئيسيّةُ تقرأ أسبوعين والتقويمُ شهرين فلكلٍّ مفتاحُه، وما فاته السقفُ يكمل خلف الردّ ويملأ الحفظ للطلب التالي.
   مفتاحُه اليومُ مع المدى: منتصفُ الليل يبدأ صفحةً جديدة، وبناءٌ يُختم يمسحه (`buildDay`) */
const READ_MEMO_MS = 10 * 60_000;
const READ_MEMO_MAX = 24;
const readMemo = new Map<string, { at: number; p: Promise<LoopzCalendarRead | null> }>();

/**
 * **القراءة** — آخرُ بناءٍ مختومٍ أوّلاً، ثمّ صفوفُ الأيّام المطلوبة **بقاعدة الصحّة في الاستعلام نفسِه** (الماضي كلُّه · والقادمُ ممّا
 * رآه بناءٌ في مهلة `SLACK_DAYS`) بالشعبيّة، وبالصفحات: حدُّ الألف في PostgREST يقصّ بلا خطأ (مراجعةُ T639). بلا بناءٍ مختومٍ بعدُ
 * (أوّلُ يوم) ⇒ اليوم. سقفُ وقتٍ يحمي الرئيسيّةَ من قاعدةٍ بطيئة — **ويُكتب في السجلّ إن بلغه** (كان الفراغُ صامتاً).
 * 🆕 T781 — `late` يقول إنّ السقفَ هو سببُ الفراغ لا القاعدة، فيعرف المنادي أنّ طلباً بعد ثوانٍ سيجدها.
 */
export async function readLoopzCalendarTimed(from: string, to: string): Promise<{ read: LoopzCalendarRead | null; late: boolean }> {
  const key = `${riyadhToday()}|${from}|${to}`;
  const hit = readMemo.get(key);
  let work: Promise<LoopzCalendarRead | null>;
  if (hit && Date.now() - hit.at < READ_MEMO_MS) work = hit.p;
  else {
    work = readFromDb(from, to);
    readMemo.set(key, { at: Date.now(), p: work });
    /* الفشلُ لا يُحفظ: الطلبُ التالي يحاول من جديد */
    void work.then((r) => {
      if (!r && readMemo.get(key)?.p === work) readMemo.delete(key);
    });
    if (readMemo.size > READ_MEMO_MAX) readMemo.delete(readMemo.keys().next().value as string);
  }
  let timer: ReturnType<typeof setTimeout> | null = null;
  const timeout = new Promise<"timeout">((res) => {
    timer = setTimeout(() => res("timeout"), READ_BUDGET_MS);
  });
  const out = await Promise.race([work, timeout]);
  if (timer) clearTimeout(timer);
  if (out === "timeout") {
    console.warn(`[loopz-cal] read timeout ${READ_BUDGET_MS}ms from=${from} to=${to}`);
    /* القراءةُ تكمل بعد الردّ فتملأ الحفظ — خارج طلبٍ (نداءٌ من غير مسار) لا يوجد `after` فتكمل ما دامت النسخةُ حيّة */
    try {
      after(() => work.then(() => undefined));
    } catch {
      /* خارج طلب */
    }
    return { read: null, late: true };
  }
  return { read: out, late: false };
}

export async function readLoopzCalendar(from: string, to: string): Promise<LoopzCalendarRead | null> {
  return (await readLoopzCalendarTimed(from, to)).read;
}

async function readFromDb(from: string, to: string): Promise<LoopzCalendarRead | null> {
  try {
    const sb = await createServiceClient();
    const runs = await sb.from("loopz_calendar_runs").select("day").not("finished_at", "is", null).order("day", { ascending: false }).limit(1);
    const today = riyadhToday();
    const latest = (runs.data?.[0]?.day as string | undefined) ?? today;
    const floor = shiftDay(latest, -SLACK_DAYS);
    const rows: LoopzCalendarRow[] = [];
    for (let p = 0; p < READ_PAGES; p++) {
      const page = await sb
        .from("loopz_calendar")
        .select(COLUMNS)
        .gte("date", from)
        .lte("date", to)
        .or(`date.lt.${today},last_seen.gte.${floor}`)
        .order("popularity", { ascending: false })
        .order("date", { ascending: true })
        .order("kind", { ascending: true })
        .order("tmdb_id", { ascending: true })
        .order("tag", { ascending: true })
        .range(p * READ_PAGE, p * READ_PAGE + READ_PAGE - 1);
      if (page.error) {
        console.warn(`[loopz-cal] read failed: ${page.error.code ?? page.error.message}`);
        return rows.length ? { rows, latest, seen: [] } : null;
      }
      const got = (page.data ?? []) as LoopzCalendarRow[];
      rows.push(...got);
      if (got.length < READ_PAGE) break;
    }
    /* مراجعةُ T639 — **موعدٌ نُقل خارج الأيّام المطلوبة**: صفوفُ المعرّفات نفسِها في كلِّ يومٍ من اليوم فصاعداً (بلا مدى)، فيعرف القارئُ
       أنّ للعمل صفّاً أحدثَ في يومٍ آخر. دفعاتٌ من مئتين (`in` يُبنى في الرابط) — وسقوطُها لا يُسقط القراءة */
    const ids = [...new Set(rows.map((r) => r.tmdb_id))];
    const seen: LoopzCalendarRead["seen"] = [];
    const parts = await Promise.all(
      Array.from({ length: Math.ceil(ids.length / IDS_CHUNK) }, (_, i) =>
        sb
          .from("loopz_calendar")
          .select("kind,tmdb_id,tag,last_seen")
          .in("tmdb_id", ids.slice(i * IDS_CHUNK, (i + 1) * IDS_CHUNK))
          .gte("date", today)
          .gte("last_seen", floor)
          .limit(READ_PAGE),
      ),
    );
    for (const p of parts) if (!p.error) seen.push(...((p.data ?? []) as typeof seen));
    return { rows, latest, seen };
  } catch {
    return null;
  }
}

/* ═══════════════ 🆕 T641 — ما نزل من حلقات المكتبات (`loopz_episode_air`، ٢٨٣) ═══════════════
 *
 * أحمد ٢٩ نوفمبر: «الشهر السابق … لا يعرض مانزل من مكتبتي» — «١أ ٢أ ٣أ». التاريخُ الذي مضى لا يتغيّر، فيُقرأ من TMDB مرّةً
 * للجميع ويُحفظ ولا يُحذف، ويقرؤه كلُّ عضوٍ بمسلسلات مكتبته بلا نداءٍ واحدٍ لـTMDB.
 *
 * - **الفحص** (`sweepEpisodes`): الدالّةُ `loopz_episode_claim` تضيف ما جدّ من مسلسلات المكتبات وتحجز ما حان فحصُه (لم يُفحص
 *   قطّ أوّلاً — المسلسلاتُ كلُّها في أوّل يومٍ أو يومين —، ثمّ ما يُعرض الآن يومياً، والباقي كلَّ ١٤ يوماً). لكلِّ مسلسلٍ
 *   تفاصيلُه (مخبّأةٌ ساعة) ثمّ موسمُ آخرِ حلقةٍ إن نزلت داخل النافذة (`airReadPlan`). تعثّرُ مسلسلٍ يُعيده غداً لا بعد أسبوعين.
 * - **القراءة** (`readLibraryAired`): حلقاتُ مسلسلات المكتبة في الأيّام المطلوبة من الجدول، ومشاهداتُ العضو لها بعميله هو
 *   (RLS)، ثمّ `airedEntries`. سقفُ وقتٍ يحمي التقويم؛ وغيابُ الجدول (قبل ٢٨٣) يرجع فارغاً — التقويمُ كما كان.
 */

const EP_BATCH = 300;
const EP_BUDGET_MS = 60_000;
const EP_READ_BUDGET_MS = 2500;
/** مراجعةُ T641 — فشلٌ ⇒ يُعاد غداً لا بعد ربع ساعة: الحجزُ يُمدّ يوماً (شرطُ الحجز `claimed_at < now() - 15 min`)، و`checked_on`
 *  لا يُمسّ — كان «اليوم − ١٣» يُبقيه مستحقّاً عبر شرط «يُعرض الآن» فيُطلب من TMDB في كلِّ دورة (مسلسلٌ حُذف من TMDB مثلاً) */
const EP_RETRY_MS = 24 * 3600_000 - 15 * 60_000;
/** أكثرُ من هذا من أرقام الحلقات لا يُرسل في الرابط — تُقرأ المشاهداتُ بالمواسم وحدَها */
const EP_NUMS_MAX = 300;

async function sweepEpisodes(sb: Sb, today: string): Promise<void> {
  const t0 = Date.now();
  const deadline = t0 + EP_BUDGET_MS;
  const claim = await sb.rpc("loopz_episode_claim", { p_today: today, p_limit: EP_BATCH });
  if (claim.error) {
    console.warn(`[loopz-eps] claim failed: ${claim.error.code ?? claim.error.message}`);
    return;
  }
  const ids = ((claim.data ?? []) as unknown[])
    .map((x) => (typeof x === "number" ? x : Number(Object.values(x as Record<string, unknown>)[0])))
    .filter((n) => Number.isInteger(n) && n > 0);
  if (!ids.length) return;
  /* النافذة: من أوّل الشهر السابق (أبعدُ ما يفتحه التقويم) إلى اليوم — وما حُفظ قبلها يبقى */
  const from = buildWindow(today, MONTHS_AHEAD).from;
  const r = { done: 0, failed: 0, skipped: 0, rows: 0, writeFailed: 0 };
  await pool(ids, async (id) => {
    /* ما تخطّاه سقفُ الوقت يبقى محجوزاً ربعَ ساعةٍ ثمّ يُحجز من جديد */
    if (Date.now() > deadline) {
      r.skipped++;
      return;
    }
    try {
      const got = await airedOf(id, from, today);
      if (got.eps.length) {
        const { error } = await sb.from("loopz_episode_air").upsert(
          got.eps.map((e) => ({ show_tmdb_id: id, season_number: e.season, episode_number: e.episode, air_date: e.date, last_seen: today })),
          { onConflict: "show_tmdb_id,season_number,episode_number" },
        );
        if (error) {
          r.writeFailed++;
          throw error;
        }
        r.rows += got.eps.length;
      }
      await sb.from("loopz_episode_shows").update({ checked_on: today, claimed_at: null, last_air: got.last, next_air: got.next }).eq("show_tmdb_id", id);
      r.done++;
    } catch {
      r.failed++;
      await sb.from("loopz_episode_shows").update({ claimed_at: new Date(Date.now() + EP_RETRY_MS).toISOString() }).eq("show_tmdb_id", id);
    }
  });
  console.warn(
    `[loopz-eps] day=${today} shows=${r.done}/${ids.length} fail=${r.failed} skipped=${r.skipped} rows=${r.rows} writeFail=${r.writeFailed} ms=${Date.now() - t0}`,
  );
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** حلقاتُ مسلسلٍ نزلت بين `from` واليوم، وآخرُ ما نزل منه وقادمُه */
async function airedOf(id: number, from: string, today: string): Promise<{ eps: Omit<AiredEpisode, "show">[]; last: string | null; next: string | null }> {
  /* اللغةُ صريحة: لا تهمّ المواعيد، وتُبقي مفتاحَ الخبيئة واحداً أيّاً كان الطلبُ الذي شغّل الفحص */
  const tv = await getTvFor(id, "en-US");
  const last = tv.last_episode_to_air;
  const plan = airReadPlan(
    {
      last: last ? { season: last.season_number, episode: last.episode_number, date: last.air_date || null } : null,
      seasons: (tv.seasons ?? []).map((s) => ({ season: s.season_number, count: s.episode_count ?? 0, date: s.air_date || null })),
    },
    from,
  );
  let eps: Episode[] = [];
  if (plan.kind === "seasons") {
    /* موسمُ آخرِ حلقةٍ أساسٌ (فشلُه فشلُ المسلسل)، والسابقُ إضافة */
    const [main, ...rest] = plan.seasons;
    eps = (await getSeason(id, main)).episodes ?? [];
    for (const s of rest) eps.push(...(((await getSeason(id, s).catch(() => null))?.episodes ?? [])));
  } else if (plan.kind === "episodes") {
    const got = await Promise.all(plan.episodes.map((n) => (n === last?.episode_number ? Promise.resolve(last) : getEpisode(id, plan.season, n).catch(() => null))));
    eps = got.filter((e): e is Episode => !!e);
  }
  const out = new Map<string, Omit<AiredEpisode, "show">>();
  for (const e of eps) {
    const date = e.air_date ?? "";
    if (!DATE_RE.test(date) || date < from || date > today || e.season_number < 1 || e.episode_number < 1) continue;
    out.set(`${e.season_number}-${e.episode_number}`, { season: e.season_number, episode: e.episode_number, date });
  }
  return { eps: [...out.values()], last: last?.air_date && DATE_RE.test(last.air_date) ? last.air_date : null, next: tv.next_episode_to_air?.air_date && DATE_RE.test(tv.next_episode_to_air.air_date) ? tv.next_episode_to_air.air_date : null };
}

/** ما نزل من مسلسلات مكتبتك بين `from` و`to` (يومان مضيا) مدخلاً لكلِّ مسلسلٍ في يومه، بعلامة ما شاهدتَه */
export async function readLibraryAired(follows: readonly FollowRow[], from: string, to: string): Promise<CalendarEntry[]> {
  if (from > to) return [];
  const shows = new Map<number, AiredShow>();
  for (const f of follows) {
    if (f.media_type !== "tv" || f.dropped) continue;
    shows.set(f.tmdb_id, { tmdbId: f.tmdb_id, title: f.title, posterPath: f.poster_path });
  }
  if (!shows.size) return [];
  let timer: ReturnType<typeof setTimeout> | null = null;
  const work = (async () => {
    const sb = await createServiceClient();
    const ids = [...shows.keys()];
    const aired: AiredEpisode[] = [];
    const parts = await Promise.all(
      Array.from({ length: Math.ceil(ids.length / IDS_CHUNK) }, async (_, i) => {
        const chunk = ids.slice(i * IDS_CHUNK, (i + 1) * IDS_CHUNK);
        const got: AiredEpisode[] = [];
        for (let p = 0; p < 3; p++) {
          const page = await sb
            .from("loopz_episode_air")
            .select("show_tmdb_id,season_number,episode_number,air_date")
            .in("show_tmdb_id", chunk)
            .gte("air_date", from)
            .lte("air_date", to)
            .order("show_tmdb_id", { ascending: true })
            .order("season_number", { ascending: true })
            .order("episode_number", { ascending: true })
            .range(p * READ_PAGE, p * READ_PAGE + READ_PAGE - 1);
          if (page.error) {
            console.warn(`[loopz-eps] read failed: ${page.error.code ?? page.error.message}`);
            break;
          }
          const rows = (page.data ?? []) as { show_tmdb_id: number; season_number: number; episode_number: number; air_date: string }[];
          for (const x of rows) got.push({ show: x.show_tmdb_id, season: x.season_number, episode: x.episode_number, date: x.air_date });
          if (rows.length < READ_PAGE) break;
        }
        return got;
      }),
    );
    for (const p of parts) aired.push(...p);
    if (!aired.length) return [];
    /* مشاهداتُك لهذه المسلسلات في مواسمها وحدَها — بعميلك أنت (RLS)، وفشلُها يُسقط العلامةَ لا الحلقات */
    const watched = new Set<string>();
    const uid = await getUserId();
    if (uid) {
      const user = await createClient();
      const airedShows = [...new Set(aired.map((a) => a.show))];
      const seasons = [...new Set(aired.map((a) => a.season))];
      /* مراجعةُ T641 — وبأرقام حلقات النافذة أيضاً: سجلُّ مشاهِدٍ كثيرِ المسلسلات كان يتجاوز سقفَ الصفحات فتسقط العلامة */
      const nums = [...new Set(aired.map((a) => a.episode))];
      await Promise.all(
        Array.from({ length: Math.ceil(airedShows.length / IDS_CHUNK) }, async (_, i) => {
          const chunk = airedShows.slice(i * IDS_CHUNK, (i + 1) * IDS_CHUNK);
          for (let p = 0; p < 5; p++) {
            const base = user
              .from("watched_episodes")
              .select("show_tmdb_id,season_number,episode_number")
              .eq("user_id", uid)
              .in("show_tmdb_id", chunk)
              .in("season_number", seasons);
            const page = await (nums.length <= EP_NUMS_MAX ? base.in("episode_number", nums) : base)
              .order("show_tmdb_id", { ascending: true })
              .order("season_number", { ascending: true })
              .order("episode_number", { ascending: true })
              .range(p * READ_PAGE, p * READ_PAGE + READ_PAGE - 1);
            if (page.error) break;
            const rows = (page.data ?? []) as { show_tmdb_id: number; season_number: number; episode_number: number }[];
            for (const w of rows) watched.add(watchedKey(w.show_tmdb_id, w.season_number, w.episode_number));
            if (rows.length < READ_PAGE) break;
          }
        }),
      );
    }
    return airedEntries(aired, shows, watched, { from, to });
  })().catch(() => [] as CalendarEntry[]);
  const timeout = new Promise<"timeout">((res) => {
    timer = setTimeout(() => res("timeout"), EP_READ_BUDGET_MS);
  });
  const out = await Promise.race([work, timeout]);
  if (timer) clearTimeout(timer);
  if (out === "timeout") {
    console.warn(`[loopz-eps] read timeout ${EP_READ_BUDGET_MS}ms from=${from} to=${to}`);
    return [];
  }
  return out;
}
