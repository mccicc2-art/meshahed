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
import { weekSuggestions } from "@/lib/weekSuggest";
import { readLibraryAired, refreshLoopzCalendar } from "@/lib/loopzCalendar";
import { shiftDay } from "@/core/loopzCalendar";
import { freshenFollows } from "@/lib/homeCore";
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
const SUGGEST_CAP = 93;

/** الأيّامُ من `from` إلى `to` شاملةً (`YYYY-MM-DD`) */
function daysFrom(from: string, to: string): string[] {
  const out: string[] = [];
  for (let t = Date.parse(`${from}T00:00:00Z`); t <= Date.parse(`${to}T00:00:00Z`); t += 86_400_000) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
}

export async function GET(req: NextRequest) {
  return handle<CalendarPayload>(
    async () => {
      const auth = await requireUser();
      if (!auth.ok) return auth;
      const lim = limited(`v1:calendar:${auth.user.id}`, 60, 60_000);
      if (lim) return lim;

      const [locale, profile, storedFollows, feed] = await Promise.all([getLocale(), getProfile(), getFollows(), calendarFeedReady().catch(() => false)]);
      /* 🆕 T642 (أحمد ٢٩ نوفمبر: «بلاك كلوفر حلقة في ٥ ديسمبر … كونان؟») — موعدُ القادمة المخزَّنُ إن فات يُقرأ قبل الرسم كما في الرئيسيّة
         (`freshenFollows`) ويُكتب بعد الردّ: التقويمُ يُسقط ما قادمُه في الماضي، فلا يعتمد على أنّ الرئيسيّةَ فُتحت قبله */
      const { followRows: follows, freshStats } = await freshenFollows(storedFollows);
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
      const plans = lockedFirst || past ? undefined : await airPlans(follows, { today, until, limit: CAL_PLAN_LIMIT });
      const entries = past ? [] : calendarEntries(follows, { today, until, plans });

      /* 🆕 T639 — **تقويمُ لوبز** لكلِّ يومٍ ليس فيه شيءٌ من مكتبتك (كـ«أسبوعك» منذ T625) — قراءةٌ من المحفوظ لا نداءٌ لـTMDB.
         ما في المكتبة وما شوهد من الأفلام لا يُقترح (المجموعةُ نفسُها في «أسبوعك»)، والمشاهَدةُ تُقرأ مرّةً عند الحاجة */
      let known: Set<string> | null = null;
      const knownSet = async () =>
        (known ??= new Set([
          ...follows.map((f) => `${f.media_type}-${f.tmdb_id}`),
          ...(await getWatchedMovies().catch(() => [])).map((m) => `movie-${m.id}`),
        ]));
      const entryDays = new Set(entries.map((e) => e.date));
      const suggestOn = async (dates: string[]) =>
        dates.length
          ? ((
              await weekSuggestions({
                dates,
                favGenres: profile?.favorite_genres ?? [],
                prefs: (profile?.ui_state as { week?: unknown } | null | undefined)?.week,
                known: await knownSet(),
                perDay: SUGGEST_PER_DAY,
                cap: SUGGEST_CAP,
              }).catch(() => null)
            )?.items ?? [])
          : [];

      /* 🆕 T639 («٢أ») — **الشهرُ الذي يُفتح عليه يحسب ما يقترب أيضاً** (`openingMonth`): آخرَ الشهر لا يبقى فيه من المكتبة ولا من
         تقويم لوبز شيءٌ غالباً، فيُفتح التالي إن كان فيه أحدُهما */
      const ahead = nextOk ? await suggestOn(daysFrom(today, monthEnd(nextOk)).filter((d) => !entryDays.has(d))) : [];
      const month = nextOk ? openingMonth([...entries.map((e) => e.date), ...ahead.map((x) => x.date)], now, nextOk) : first;
      const locked = !hasFullStats(profile) && month !== now;
      /* 🆕 T641 (أحمد «١أ ٢أ ٣أ») — **ما نزل من مكتبتك** في أيّام الشهر التي مضت (السابقُ كلُّه، والجاري قبل اليوم) من الجدول المشترك
         (`readLibraryAired`)، برقم الحلقة وعلامة ما شاهدتَه. القادمُ من اليوم فصاعداً (`entries`)، فلا يلتقيان في يوم */
      const pastTo = monthEnd(month) < shiftDay(today, -1) ? monthEnd(month) : shiftDay(today, -1);
      const aired = locked ? [] : await readLibraryAired(follows, `${month}-01`, pastTo);
      const byDay = groupByDate([...aired, ...entries.filter((e) => monthOf(e.date) === month)]);
      const days = monthDays(month, today);
      const suggest = locked ? [] : await suggestOn(days.filter((d) => d.inMonth && !byDay.has(d.date)).map((d) => d.date));
      after(() => refreshLoopzCalendar());
      const prev = monthShift(month, -1);
      const next = monthShift(month, 1);

      return ok({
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
            })),
          })),
        horizon: CAL_HORIZON[locale === "en" ? "en" : "ar"],
        expected_label: CAL_EXPECTED[locale === "en" ? "en" : "ar"],
        intro_hint: !sanitizeUiState(profile?.ui_state).hints.includes("calendar-intro"),
        ...(feed ? { feed: true } : {}),
        ...(suggest.length ? { suggest: suggest.map((x) => ({ ...x, label: dayLabel(x.date, locale) })) } : {}),
      });
    },
    { cacheControl: "private, no-store" },
  );
}
