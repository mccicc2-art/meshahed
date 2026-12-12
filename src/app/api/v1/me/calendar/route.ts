import { after, type NextRequest } from "next/server";
import { handle, limited, requireUser } from "@/lib/v1";
import { ok } from "@/core/contracts/result";
import { getLocale } from "@/lib/locale";
import { getFollows, getProfile, getWatchedMovies } from "@/lib/data";
import { hasFullStats, isPlus } from "@/core/plan";
import { asTimeZone } from "@/core/zone";
import { sanitizeUiState } from "@/lib/uiState";
import { airPlans } from "@/lib/airSchedule";
import {
  CAL_EXPECTED,
  CAL_HORIZON,
  CAL_WORDS,
  MONTHS_AHEAD,
  asMonth,
  calendarEntries,
  dayLabel,
  groupByDate,
  monthDays,
  monthEnd,
  monthLabel,
  monthName,
  monthOf,
  monthShift,
  todayIn,
  weekdayLabels,
} from "@/core/calendar";
import type { CalendarPayload } from "@/core/contracts/calendar";
import { openingMonth } from "@/core/calendarOpen";
import { calendarFeedReady } from "@/lib/calendarFeed";
import { weekSuggestReader } from "@/lib/weekSuggest";
import { readLibraryAired } from "@/lib/loopzCalendar";
import { sanitizeWeekSuggest } from "@/core/weekSuggest";
import { shiftDay } from "@/core/loopzCalendar";
import { freshenFollows } from "@/lib/homeCore";
import { whereOf } from "@/lib/calendarWhere";
import { cacheShowStats } from "@/lib/actions";

/** 🆕 T642 — كم مسلسلاً تُحسب خطّتُه الأسبوعيّة في التقويم (الرئيسيّةُ ٢٤): «أيُّ حلقةٍ تنزل في الشهرين القادمين تظهر» (أحمد) */
const CAL_PLAN_LIMIT = 40;

/**
 * 🆕 `GET /api/v1/me/calendar?m=YYYY-MM` — **تقويمُ الأعمال للتطبيق** (D-1317).
 *
 * 🔑 **حسابُ صفحة `/calendar` بحرفه لا نسخةٌ ثانية** (D-145) — عدا «ما يقترب» (`suggest`، T623 ⇐ T639 من تقويم لوبز المحفوظ، في كلِّ يومٍ
 * بلا شيءٍ من مكتبتك والشهرُ السابقُ معه) فهو للتطبيق وحده كـ«أسبوعك»: المنطقةُ الزمنيّةُ من الملفّ، والمدخلُ يُحسب مرّةً ثمّ يُقصّ بشهره — وقاعدةُ البلس قاعدتُها: غيرُ المشترك يرى
 * شهرَه الحاليَّ، وما عداه يُرسل ومعه `locked` فيُرسم باهتاً تحت البوّابة (الويبُ يرسله تحت الضباب كذلك).
 */
/** 🆕 T639 — ما يُعرض من تقويم لوبز في اليوم الواحد وفي الشهر كلِّه */
const SUGGEST_PER_DAY = 3;

/** الأيّامُ من `from` إلى `to` شاملةً (`YYYY-MM-DD`) */
function daysFrom(from: string, to: string): string[] {
  const out: string[] = [];
  for (let t = Date.parse(`${from}T00:00:00Z`); t <= Date.parse(`${to}T00:00:00Z`); t += 86_400_000) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
}

export async function GET(req: NextRequest) {
  /* 🆕 PF-05 (وكيل الأداء ٨ ديسمبر: التقويمُ بلا رقمٍ من داخل الخادم، فلا يُعرف أين يذهب وقتُه) — **مراحلُ الطلب في `Server-Timing`**
     كما في الرئيسيّة (PF-01)، تفصل الانتظارَ عن الحساب: `auth` · `wave1` القراءاتُ الأولى · `fresh` تحديثُ ما فات موعدُه ·
     `wave2` المواعيدُ وما نزل وتقويمُ لوبز · `where` المنصّات · `build` بناءُ الردّ. أسماءُ مراحلَ ومددٌ فقط — لا هويّةَ ولا نصّ */
  const t0 = performance.now();
  let last = t0;
  const laps: string[] = [];
  const lap = (stage: string) => {
    const now = performance.now();
    laps.push(`${stage};dur=${Math.round(now - last)}`);
    last = now;
  };
  const res = await handle<CalendarPayload>(
    async () => {
      const auth = await requireUser();
      lap("auth");
      if (!auth.ok) return auth;
      const lim = limited(`v1:calendar:${auth.user.id}`, 60, 60_000);
      if (lim) return lim;

      /* 🆕 T643 — المشاهَدةُ تُقرأ مع البداية لا بعدها: «ما في مكتبتك وما شاهدتَه لا يُقترح» يحتاجها قبل القراءات المتوازية تحت */
      const [locale, profile, storedFollows, feed, watchedMovies] = await Promise.all([
        getLocale(),
        getProfile(),
        getFollows(),
        calendarFeedReady().catch(() => false),
        getWatchedMovies().catch(() => []),
      ]);
      lap("wave1");
      /* 🆕 T642 (أحمد ٢٩ نوفمبر: «بلاك كلوفر حلقة في ٥ ديسمبر … كونان؟») — موعدُ القادمة المخزَّنُ إن فات يُقرأ قبل الرسم كما في الرئيسيّة
         (`freshenFollows`) ويُكتب بعد الردّ: التقويمُ يُسقط ما قادمُه في الماضي، فلا يعتمد على أنّ الرئيسيّةَ فُتحت قبله */
      const { followRows: follows, freshStats } = await freshenFollows(storedFollows);
      lap("fresh");
      /* يُسجَّل قبل ما بعده: سقوطُ قراءةٍ لاحقةٍ لا يُضيّع الكتابة (مراجعةُ T642) */
      if (freshStats.length) after(() => cacheShowStats(freshStats).catch(() => undefined));
      /* 🆕 T540 — كلُّ الشهور للجميع (`hasFullStats`)؛ و`plus` في الجواب يبقى خطّتَه الحقيقيّة لمن يقرؤه */
      const plus = isPlus(profile);
      const today = todayIn(asTimeZone(profile?.timezone));
      const now = monthOf(today);
      const asked = req.nextUrl.searchParams.get("m");
      /* 🆕 T621 (س٧٣ «أ») — بلا شهرٍ مطلوب: الجاري ما بقي فيه موعد، وإلّا التالي إن كان فيه (`openingMonth`). يُحسب المدى
         إلى آخر التالي مرّةً واحدة (نداءُ `airPlans` واحد)، والشهرُ المطلوبُ صراحةً — سهمُ الرجوع إلى الجاري — لا يقفز */
      const nextOk = !asked && hasFullStats(profile) && monthShift(now, 1) <= monthShift(now, MONTHS_AHEAD) ? monthShift(now, 1) : null;
      /* 🆕 T639 (أحمد ٢٩ نوفمبر: «يستطيع الشخص يرى شهره السابق و يرى شهره القادم») — الشهرُ السابقُ يُفتح أيضاً: فيه ما نزل من تقويم
         لوبز المحفوظ (لا يُحذف). `asMonth` يقصّ ما قبل الجاري (صفحةُ الويب تقرؤه كما هو)، فالسابقُ يُقبل هنا وحدَه */
      const prevOk = monthShift(now, -1);
      const first = asked === prevOk ? prevOk : asMonth(asked, today);

      /* 🆕 D-1614 — مواعيدُ الموسم المعلنة والإيقاعُ الأسبوعيّ (`airPlans`) — والشهرُ المقفولُ لغير المشترك بلا نداء.
         الشهرُ السابقُ بلا نداء: القادمُ من اليوم فصاعداً، وما نزل فيه من الجدول المحفوظ (T641، تحت) */
      const until = monthEnd(nextOk ?? first);
      const lockedFirst = !hasFullStats(profile) && first !== now;
      const past = first < now;
      const yesterday = shiftDay(today, -1);
      const pastTo = (m: string) => (monthEnd(m) < yesterday ? monthEnd(m) : yesterday);

      /* 🆕 T643 (أحمد ٢٩ نوفمبر: «فيها ثقل وقت الفتح و التنقل» — «أ») — **القراءاتُ الثلاث معاً لا واحدةً بعد الأخرى**: مواعيدُ TMDB
         (`airPlans`) · ما نزل من مكتبتك (`readLibraryAired`) · تقويمُ لوبز (`weekSuggestions`) — لكلٍّ سقفُه (٢٫٥–٣ ث) فكان الانتظارُ
         مجموعَها. وتقويمُ لوبز يُقرأ **مرّةً** لكلِّ الأيّام الممكنة (أيّامُ الشهر المطلوب، ومن اليوم إلى آخر التالي حين قد يُفتح عليه)
         بدل قراءتين، ثمّ يُرتَّب بأيّام الشهر الحرّة بعد معرفتها (`weekSuggestReader` — الترتيبُ قبلها كان يُسقط عملاً). وما نزل يُقرأ للشهر المطلوب: القفزُ إلى التالي لا ماضيَ فيه */
      const prefs = sanitizeWeekSuggest((profile?.ui_state as { week?: unknown } | null | undefined)?.week);
      const known = new Set([...follows.map((f) => `${f.media_type}-${f.tmdb_id}`), ...watchedMovies.map((m) => `movie-${m.id}`)]);
      const firstDays = monthDays(first, today).filter((d) => d.inMonth).map((d) => d.date);
      const sugDates = [...new Set([...firstDays, ...(nextOk ? daysFrom(today, monthEnd(nextOk)) : [])])].sort();
      const [plans, airedFirst, { rank, late: suggestLate }] = await Promise.all([
        lockedFirst || past ? Promise.resolve(undefined) : airPlans(follows, { today, until, limit: CAL_PLAN_LIMIT }),
        lockedFirst ? Promise.resolve([]) : readLibraryAired(follows, `${first}-01`, pastTo(first)),
        weekSuggestReader({ dates: sugDates, favGenres: profile?.favorite_genres ?? [], prefs, known }).catch(() => ({ rank: () => [], late: false })),
      ]);
      lap("wave2");
      const suggestOn = (dates: string[]) => rank(dates, SUGGEST_PER_DAY, SUGGEST_PER_DAY * Math.max(1, dates.length));
      const entries = past ? [] : calendarEntries(follows, { today, until, plans });
      const entryDays = new Set(entries.map((e) => e.date));

      /* 🆕 T639 («٢أ») — **الشهرُ الذي يُفتح عليه يحسب ما يقترب أيضاً** (`openingMonth`): آخرَ الشهر لا يبقى فيه من المكتبة ولا من
         تقويم لوبز شيءٌ غالباً، فيُفتح التالي إن كان فيه أحدُهما */
      const ahead = nextOk ? suggestOn(daysFrom(today, monthEnd(nextOk)).filter((d) => !entryDays.has(d))) : [];
      const month = nextOk ? openingMonth([...entries.map((e) => e.date), ...ahead.map((x) => x.date)], now, nextOk) : first;
      const locked = !hasFullStats(profile) && month !== now;
      /* 🆕 T641 (أحمد «١أ ٢أ ٣أ») — **ما نزل من مكتبتك** في أيّام الشهر التي مضت (السابقُ كلُّه، والجاري قبل اليوم) من الجدول المشترك
         (`readLibraryAired`)، برقم الحلقة وعلامة ما شاهدتَه. القادمُ من اليوم فصاعداً (`entries`)، فلا يلتقيان في يوم */
      const aired = locked || month !== first ? [] : airedFirst;
      const byDay = groupByDate([...aired, ...entries.filter((e) => monthOf(e.date) === month)]);
      const days = monthDays(month, today);
      const suggest = locked ? [] : suggestOn(days.filter((d) => d.inMonth && !byDay.has(d.date)).map((d) => d.date));
      /* 🆕 T798 — بناءُ تقويم لوبز اليوميّ صار بجدولة Vercel (`/api/v1/cron/jobs`، T794)، لا بعد ردّ هذا المسار */
      /* 🆕 T776 (أحمد: «اكتب اسم … المنصه») — **منصّةُ كلِّ عملٍ في الشهر** من توفّر المنطقة العربيّة، بميزانيّة وقتٍ لا ينتظر التقويمُ
         بعدها. السينما لا تُسأل (مكانُها الصالات)، والمسلسلُ الذي يبدأ يُقال عن شبكته إن كانت منصّةً تعمل هنا */
      const monthItems = [...byDay.values()].flat();
      const where = locked
        ? new Map<string, string>()
        : await whereOf(
            /* الاقتراحاتُ أوّلاً — هي ما جاءت المنصّةُ لأجله، والسقفُ لا يُسقطها خلف أعمال المكتبة */
            [
              ...suggest.filter((x) => x.tag !== "cinema").map((x) => ({ kind: x.kind, id: x.id, premiere: x.tag === "starts" })),
              ...monthItems.map((e) => ({ kind: e.media, id: e.tmdbId })),
            ],
          ).catch(() => new Map<string, string>());
      lap("where");
      const prev = monthShift(month, -1);
      const next = monthShift(month, 1);

      const payload: CalendarPayload = {
        month,
        label: monthLabel(month, locale),
        prev: prev >= prevOk ? prev : null,
        next: next <= monthShift(now, MONTHS_AHEAD) ? next : null,
        /* 🆕 T642 («أ») — شريطُ الأشهر: كلُّ ما يُفتح من السابق إلى آخر المدى، باسم الشهر وحدَه */
        months: Array.from({ length: MONTHS_AHEAD + 2 }, (_, i) => monthShift(prevOk, i)).map((m) => ({ month: m, label: monthName(m, locale) })),
        plus,
        locked,
        weekdays: weekdayLabels(locale),
        cells: days.map((d) => ({
          date: d.date,
          day: d.day,
          in_month: d.inMonth,
          is_today: d.isToday,
          count: d.inMonth ? (byDay.get(d.date)?.length ?? 0) : 0,
          ...(d.inMonth && (byDay.get(d.date) ?? []).length && (byDay.get(d.date) ?? []).every((e) => e.expected) ? { expected: true } : {}),
        })),
        groups: days
          .filter((d) => d.inMonth && (byDay.get(d.date)?.length ?? 0) > 0)
          .map((d) => ({
            date: d.date,
            label: dayLabel(d.date, locale),
            is_today: d.isToday,
            items: (byDay.get(d.date) ?? []).map((e) => ({
              key: e.key,
              tmdb_id: e.tmdbId,
              media: e.media,
              title: e.title,
              poster_path: e.posterPath,
              ...(e.expected ? { expected: true } : {}),
              ...(e.ep ? { ep: e.ep } : {}),
              ...(e.watched ? { watched: true } : {}),
              ...(where.get(`${e.media}-${e.tmdbId}`) ? { where: where.get(`${e.media}-${e.tmdbId}`) } : {}),
            })),
          })),
        horizon: CAL_HORIZON[locale === "en" ? "en" : "ar"],
        expected_label: CAL_EXPECTED[locale === "en" ? "en" : "ar"],
        intro_hint: !sanitizeUiState(profile?.ui_state).hints.includes("calendar-intro"),
        ...(feed ? { feed: true } : {}),
        ...(suggest.length
          ? { suggest: suggest.map((x) => ({ ...x, label: dayLabel(x.date, locale), ...(x.tag !== "cinema" && where.get(`${x.kind}-${x.id}`) ? { where: where.get(`${x.kind}-${x.id}`) } : {}) })) }
          : {}),
        /* 🆕 T781 — قراءةُ تقويم لوبز فاتها سقفُ الوقت (نسخةٌ باردةٌ بعد رفع) فخرج الشهرُ بلا اقتراحات: الجوالُ يعيد الطلبَ مرّةً بعد
           ثوانٍ ولا يحفظ هذا الجوابَ في ملفّه، والقراءةُ تكمل خلف الردّ فتجدها الإعادة */
        ...(suggestLate && !locked ? { suggest_late: true } : {}),
        /* 🆕 T643 (أحمد: «خيار تحت الجدول إلغاء أعمال السينما و … القادم على ذوقك») — مفتاحا ما يقترحه لوبز (`ui_state.week`، الإعدادُ
           نفسُه في «أسبوعك») وكلماتُ ما تحت الشبكة من الخادم: `i18n.ts` محجوزٌ لمهمّة البناء المدفوع (انظر `CAL_HORIZON`) */
        suggest_prefs: prefs,
        words: CAL_WORDS[locale === "en" ? "en" : "ar"],
      };
      lap("build");
      return ok(payload);
    },
    { cacheControl: "private, no-store" },
  );
  /* الترويسةُ قياسٌ لا يُكسر به ردّ */
  try {
    res.headers.set("Server-Timing", [...laps, `total;dur=${Math.round(performance.now() - t0)}`].join(", "));
  } catch {}
  return res;
}
