import "server-only";
import { createServiceClient } from "@/lib/supabase/service";
import { discoverForCalendar, movieForCalendar, type SearchResult } from "@/lib/tmdb";
import { railGuard } from "@/lib/topChart";
import { cinemaFresh, riyadhToday } from "@/core/cinema";
import { BROWSE_GENRES } from "@/core/browse";
import { MONTHS_AHEAD } from "@/core/calendar";
import { SLACK_DAYS, buildWindow, shiftDay, type LoopzCalendarRow, type LoopzCalendarTag } from "@/core/loopzCalendar";

/**
 * ====== 🆕 T639 — تقويمُ لوبز: البناءُ اليوميّ والقراءة (الجدولان في ٢٨٢) ======
 *
 * **لماذا** (تسجيلُ أحمد ٢٩ نوفمبر: «أسبوعك» والتقويم فارغان والصالاتُ فيها تسعةُ أفلامٍ قادمة): الاقتراحاتُ كانت تُحسب
 * في الطلب نفسِه من TMDB وقائمة الصالات بميزانيّة ٠٫٩ ثانية، وما لم يصل يرجع فارغاً بلا أثر — وطلباتُ الرئيسيّة يومَها
 * ١١–٧٣ ثانية. أحمد: «تحسب مسبقا … و كل المستخدمين يسحب منه حسب اهتمامه و تقويم لوبز يتحدث يوميا و البيانات تبقى».
 *
 * - **البناءُ مرّةً في اليوم للجميع** (`refreshLoopzCalendar`): يُستدعى بعد ردِّ الرئيسيّة والتقويم (`after`)، فأوّلُ طلبٍ في اليوم
 *   يحجزه بصفِّ `loopz_calendar_runs` (مفتاحٌ أساسيّ: لا يبني اثنان معاً) والباقي يمرّ بلا شيء. بناءٌ انقطع (حدُّ الدالّة · TMDB)
 *   يُعاد بعد نصف ساعة، وما كتبه قبل انقطاعه باقٍ. لا مهمّةَ مجدولةَ ولا سرَّ جديداً: المستودعُ بلا cron، والطلباتُ يوميّة.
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

const CHECK_EVERY_MS = 10 * 60_000;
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

/** بعد الردّ: يبني تقويمَ اليوم إن لم يُبنَ — نداءٌ واحدٌ للقاعدة كلَّ عشر دقائق في النسخة الواحدة على الأكثر */
export async function refreshLoopzCalendar(): Promise<void> {
  const today = riyadhToday();
  if (checkedDay === today && Date.now() - checkedAt < CHECK_EVERY_MS) return;
  checkedDay = today;
  checkedAt = Date.now();
  const sb = await createServiceClient();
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
      drafts.push({
        date: r.release_date,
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

/**
 * **القراءة** — آخرُ بناءٍ مختومٍ أوّلاً، ثمّ صفوفُ الأيّام المطلوبة **بقاعدة الصحّة في الاستعلام نفسِه** (الماضي كلُّه · والقادمُ ممّا
 * رآه بناءٌ في مهلة `SLACK_DAYS`) بالشعبيّة، وبالصفحات: حدُّ الألف في PostgREST يقصّ بلا خطأ (مراجعةُ T639). بلا بناءٍ مختومٍ بعدُ
 * (أوّلُ يوم) ⇒ اليوم. سقفُ وقتٍ يحمي الرئيسيّةَ من قاعدةٍ بطيئة — **ويُكتب في السجلّ إن بلغه** (كان الفراغُ صامتاً).
 */
export async function readLoopzCalendar(
  from: string,
  to: string,
): Promise<{ rows: LoopzCalendarRow[]; latest: string; seen: Pick<LoopzCalendarRow, "kind" | "tmdb_id" | "tag" | "last_seen">[] } | null> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const work = (async () => {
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
    const seen: Pick<LoopzCalendarRow, "kind" | "tmdb_id" | "tag" | "last_seen">[] = [];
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
  })().catch(() => null);
  const timeout = new Promise<"timeout">((res) => {
    timer = setTimeout(() => res("timeout"), READ_BUDGET_MS);
  });
  const out = await Promise.race([work, timeout]);
  if (timer) clearTimeout(timer);
  if (out === "timeout") {
    console.warn(`[loopz-cal] read timeout ${READ_BUDGET_MS}ms from=${from} to=${to}`);
    return null;
  }
  return out;
}
