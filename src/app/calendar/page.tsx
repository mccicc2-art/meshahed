import { redirect } from "next/navigation";
import Link from "next/link";
import { getFollows, getProfile, getUser } from "@/lib/data";
import { getT } from "@/lib/locale";
import { getDict } from "@/core/i18n";
import { hasFullStats } from "@/core/plan";
import { asTimeZone } from "@/core/zone";
import {
  MONTHS_AHEAD,
  asMonth,
  CAL_HORIZON,
  calendarEntries,
  groupByDate,
  monthDays,
  monthEnd,
  monthLabel,
  monthName,
  monthOf,
  monthShift,
  todayIn,
} from "@/core/calendar";
import { CalendarMonth } from "@/components/CalendarMonth";
import { openingMonth } from "@/core/calendarOpen";
import { getMovie, getTv } from "@/lib/tmdb";
import { airPlans } from "@/lib/airSchedule";
import { readLibraryAired } from "@/lib/loopzCalendar";
import { shiftDay } from "@/core/loopzCalendar";
import { freshenFollows } from "@/lib/homeCore";
import { ShowStatsSync } from "@/components/ShowStatsSync";
import { CalendarSwipe } from "@/components/CalendarSwipe";
import { segmentedItem, segmentedTrackFull } from "@/components/ui/controls";
import { OneTimeHint } from "@/components/OneTimeHint";
import { SettingsHeader } from "@/components/settings/SettingsHeader";
import { PlusPreview } from "@/components/stats/PlusPreview";

/**
 * ============ تقويمُ أعمالك (D-828) ============
 *
 * **الصفحةُ عمقُ شريط الأسبوع لا صفٌّ ثانٍ عنه** (D-199): الشريطُ في
 * الرئيسية يعطي أربعةَ عشرَ يوماً **من المسلسلات وحدَها وباسمٍ واحدٍ
 * لليوم**، **وهذه تعطي الشهرَ كلَّه بأفلامه وأسمائه** — **وثلاثةَ
 * أشهرٍ إلى الأمام.**
 *
 * 🔒 **والشهرُ الحاليُّ مفتوحٌ للجميع، والأشهرُ التالية بلس.**
 * **والسببُ قاعدةُ أحمد نفسُها** («ما منعتُ خدمةً مجّانيّةً عن
 * الأعضاء»، D-633): **شريطُ الأسبوعين يجيب سؤالَ هذا الشهر أصلاً
 * ومجّاناً** — **فمنعُه أخذُ ما بيده لا بيعُ ما ليس بيده.**
 * **والمبيعُ هو العمق**: أن ترى أبعدَ من أسبوعين.
 * **والمقفولُ يُموَّه ولا يُخفى** (D-809): **بياناتُه هو خلف الضباب لا
 * أرقامٌ مخترعة** — **ومن رأى ما يشتريه اشتراه.**
 *
 * ⚠️ **والبابُ نفسُه مفتوحٌ لغير المشترك**: **صفحةٌ تُقفل عند عتبتها
 * تعلّم قارئَها ألّا يطرقها** (درسُ D-628: تبويبٌ يبتلع شريطَه فخّ).
 *
 * ⚠️ **ولا نداءَ TMDB واحد**: المصدرُ صفوفُ `follows` المخزَّنة —
 * **والصفحةُ تُرسم من قراءةٍ واحدةٍ للقاعدة** (D-509/D-580).
 */

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ m?: string }>;
}) {
  const user = await getUser();
  if (!user) redirect("/login");

  const [{ locale }, params, profile, storedFollows] = await Promise.all([
    getT(),
    searchParams,
    getProfile(),
    getFollows(),
  ]);
  /* 🆕 T642 — موعدُ القادمة المخزَّنُ إن فات يُقرأ قبل الرسم (`freshenFollows`، كالرئيسيّة)، ويُكتب بعدها (`ShowStatsSync`) */
  const { followRows: follows, freshStats } = await freshenFollows(storedFollows);
  const t = getDict(locale);
  const ar = locale !== "en";
  /* 🆕 T540 — **التقويمُ لكلِّ الشهور للجميع** (أحمد ٢٤ نوفمبر): `hasFullStats` لا `isPlus` */
  const full = hasFullStats(profile);

  /* 🆕 **وتقويمُ الصفحة تقويمُ القارئ** (D-806) — والغائبُ غرينتش */
  const tz = asTimeZone(profile?.timezone);
  const today = todayIn(tz);
  const now = monthOf(today);
  /* 🆕 T621 (س٧٣ «أ») — بلا `?m=`: الجاري ما بقي فيه موعد وإلّا التالي (`openingMonth`، المسارُ نفسُه في `/api/v1/me/calendar`) */
  const nextOk = !params.m && full && monthShift(now, 1) <= monthShift(now, MONTHS_AHEAD) ? monthShift(now, 1) : null;
  /* 🆕 T641 — الشهرُ السابقُ يُفتح كما في التطبيق (`/api/v1/me/calendar`): `asMonth` يقصّ ما قبل الجاري، فالسابقُ يُقبل هنا وحدَه */
  const prevOk = monthShift(now, -1);
  const first = params.m === prevOk ? prevOk : asMonth(params.m, today);
  const past = first < now;

  /* 🆕 D-1614 — مواعيدُ الموسم المعلنة والإيقاعُ الأسبوعيّ لما يُعرض (`airPlans`) — والشهرُ المقفول للزائر بلا بلس يبقى بلا نداء،
     والشهرُ السابقُ بلا نداء (القادمُ من اليوم فصاعداً) */
  const until = monthEnd(nextOk ?? first);
  const plans = past || (!full && first !== now) ? undefined : await airPlans(follows, { today, until, limit: 40 });
  const entries = past ? [] : calendarEntries(follows, { today, until, plans });
  const month = nextOk ? openingMonth(entries.map((e) => e.date), now, nextOk) : first;
  const locked = !full && month !== now;
  const days = monthDays(month, today);
  /* 🆕 T641 (أحمد «١أ ٢أ ٣أ») — ما نزل من مكتبتك في الأيّام التي مضت من الشهر، برقم الحلقة وعلامة ما شاهدتَه */
  const pastTo = monthEnd(month) < shiftDay(today, -1) ? monthEnd(month) : shiftDay(today, -1);
  const aired = locked ? [] : await readLibraryAired(follows, `${month}-01`, pastTo);
  const monthEntries = [...aired, ...entries.filter((e) => monthOf(e.date) === month)];
  const byDay = groupByDate(monthEntries);

  /* 🆕 T621 — الشهرُ في الرابط دائماً: «/calendar» العارية قد تفتح التالي (`openingMonth`)، فسهمُ الرجوع إلى الجاري يسمّيه */
  const href = (m: string) => `/calendar?m=${m}`;
  const prev = monthShift(month, -1);
  const next = monthShift(month, 1);
  const canPrev = prev >= prevOk;
  const canNext = next <= monthShift(now, MONTHS_AHEAD);

  /* 🆕 T642 (أحمد ٢٩ نوفمبر: «تغيير الشهر ماهو واضح» — «أ») — **شريطُ الأشهر بدل السهمين**: السهمان كانا حرفين رماديّين صغيرين
     في زاوية الترويسة لا يُقرأان زرّين. المدى خمسةُ أشهرٍ فقط (السابقُ إلى آخر `MONTHS_AHEAD`)، فتُعرض كلُّها خاناتٍ من العائلة
     المقسّمة الواحدة (`segmentedItem`) — ضغطةٌ لأيّها — والسنةُ في الترويسة. والسحبُ على الشبكة يقلّب أيضاً (`CalendarSwipe`).
     ⚠️ **و`replace` لا دفع** (D-805): الشهرُ في الرابط، فالرجوعُ يخرج من الصفحة لا يمشي في الأشهر. */
  const monthList = Array.from({ length: MONTHS_AHEAD + 2 }, (_, i) => monthShift(prevOk, i));
  const monthStrip = (
    <nav aria-label={ar ? "الأشهر" : "Months"} className={`${segmentedTrackFull} mb-4`}>
      {monthList.map((m) => (
        <Link
          key={m}
          href={href(m)}
          scroll={false}
          replace
          aria-current={m === month ? "page" : undefined}
          className={segmentedItem(m === month, "flex-1 text-center !px-1")}
        >
          {monthName(m, locale)}
        </Link>
      ))}
    </nav>
  );

  /* 🆕 R268 — خلفيّاتُ أعمال الشهر لصفوف الحاسوب العريضة (كما يفعل «أسبوعك» في الرئيسيّة — `getTv`/`getMovie` مخبّآن).
     عملٌ مختلفٌ مرّةً واحدة، والفشلُ يُبقي الملصق. والشهرُ المقفول لا يُرسم فلا تُطلب خلفيّاتُه. */
  const backdrops: Record<string, string | null> = {};
  if (!locked) {
    const uniq = [...new Map(monthEntries.map((e) => [`${e.media}-${e.tmdbId}`, e])).values()].slice(0, 30);
    await Promise.all(
      uniq.map(async (e) => {
        const d = await (e.media === "tv" ? getTv(e.tmdbId) : getMovie(e.tmdbId)).catch(() => null);
        backdrops[`${e.media}-${e.tmdbId}`] = (d as { backdrop_path?: string | null } | null)?.backdrop_path ?? null;
      }),
    );
  }

  const body = (
    <CalendarMonth
      backdrops={backdrops}
      days={days}
      byDay={byDay}
      locale={locale}
      todayLabelText={ar ? "اليوم" : "Today"}
    />
  );

  return (
    <div>
      <SettingsHeader
        title={t.calTitle}
        fallbackHref="/"
        action={<span className="text-12 font-semibold whitespace-nowrap text-muted">{monthLabel(month, locale)}</span>}
      />

      <div className="mt-2">
        {/* 🆕 **تلميحُ الصفحة** (D-852): **بابُ التقويم عنوانُ شريط
            الأسبوع في الرئيسيّة** — **وصفحةٌ يُوصَل إليها من عنوانٍ
            صغيرٍ تُفتح مرّةً وتُنسى** إن لم تقل ما تعطيه. */}
        <OneTimeHint id="calendar-intro" text={t.hintCalendar} closeLabel={t.closeLabel} />
        <p className="text-12 text-muted mb-4" dir="auto">
          {t.calSub}{" "}
          {/* ⚠️ **وسقفُ معرفتنا مكتوبٌ في الصفحة لا في تعليقٍ وحدَه**
              (D-063): **شهرٌ شبهُ فارغٍ يُقرأ عطلاً ما لم يُقل سببُه.** */}
          <span className="opacity-80">{CAL_HORIZON[ar ? "ar" : "en"]}</span>
        </p>

        {monthStrip}
        {freshStats.length ? <ShowStatsSync stats={freshStats} /> : null}
        <CalendarSwipe prev={canPrev ? href(prev) : null} next={canNext ? href(next) : null} rtl={ar}>
          {locked ? <PlusPreview locale={locale} locked={body} /> : body}
        </CalendarSwipe>
      </div>
    </div>
  );
}
