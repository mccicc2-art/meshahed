import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getUser, isFollowingArtist } from "@/lib/data";
import { getLibState } from "@/lib/libState";
import type { Locale } from "@/core/i18n";
import { FollowArtistButton } from "@/components/FollowArtistButton";
import { getPerson, getPersonWorks, isTvProgram, profileUrl, titleOf, yearOf } from "@/lib/tmdb";
import { asWorkSort, roleLine, roleTier, sortWorks, type WorkSort } from "@/core/personWorks";
import { rememberAkaLater } from "@/lib/personAliases";
import { WorksSort } from "@/components/person/WorksSort";
import { displayPersonName } from "@/lib/wikidata";
import { segmentedItem, segmentedTrackFull } from "@/components/ui/controls";
import { getT } from "@/lib/locale";
import { formatDate } from "@/core/when";
import { Icon, SectionTitle } from "@/components/Icon";
import { PosterCard } from "@/components/PosterCard";
import { PosterGrid } from "@/components/PosterGrid";
import { ReadMore } from "@/components/ReadMore";
import { Alert } from "@/components/ui/Alert";
import { AddWorksToList } from "@/components/AddWorksToList";
import { buttonClass } from "@/components/ui/Button";
import { PersonKnownFor } from "@/components/person/PersonKnownFor";

/**
 * صفحة ممثل أو مخرج.
 *
 * الثغرة التي تسدّها: البحث كان يجد الأعمال ولا يجد صنّاعها، فمن أحبّ أداءً
 * لم يكن أمامه طريقٌ لمعرفة أين رآه من قبل — وهو أكثر أسئلة المشاهدين
 * تكراراً بعد «ماذا أشاهد».
 *
 * ولا مكوّن جديد فيها: الترويسة تركيبُ صورةٍ ونصّ، والقصّة `ReadMore`،
 * والأعمال `PosterGrid` + `PosterCard`. الصفحة تستهلك نظام التصميم ولا
 * تضيف إليه.
 */

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const person = Number.isFinite(Number(id)) ? await getPerson(Number(id)) : null;
  if (!person) return {};
  return {
    title: person.name,
    description: person.biography.slice(0, 200) || person.name,
  };
}

export default async function PersonPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ w?: string; s?: string }>;
}) {
  /* 🆕 **صفحةُ العمل مفتوحةٌ للزائر** (D-627): البوّابةُ سقطت —
     الكتالوجُ عامٌّ، وكلُّ القراءات الشخصيّة أدناه ذاتيّةُ الحراسة
     تعود فارغةً للزائر، وأزرارُ الكتابة يردّها `requireUser`. */
  const { locale, t } = await getT();
  const { id } = await params;
  const { w, s } = await searchParams;
  /* 🆕 T929 — الترتيبُ في الرابط كالتبويب: الأدوارُ الكبيرةُ أوّلاً افتراضاً */
  const worksSort = asWorkSort(s);
  /* تبويب الأعمال في الرابط (D-031 deep-linkable): الكل الافتراضي */
  const worksTab = w === "tv" || w === "movie" || w === "show" ? w : "all";
  const personId = Number(id);
  if (!Number.isFinite(personId)) notFound();

  /* بالتوازي: صفّ المتابعة من القاعدة وبيانات الشخص من TMDB */
  const [person, following] = await Promise.all([
    getPerson(personId),
    isFollowingArtist(personId),
  ]);
  if (!person) {
    return (
      <div className="text-center py-24">
        <p className="text-muted mb-4">{t.personLoadFailed}</p>
        <Link href="/search" className={buttonClass({ size: "sm" })}>
          {t.navSearch}
        </Link>
      </div>
    );
  }

  /* الاسم بالعربية من ويكي‑بيانات إن وُجد (D-171): TMDB لا يترجم أسماء
     الأشخاص، فكانت صفحة «عادل إمام» تكتب `Adel Emam` في واجهةٍ عربية.
     والنداء لا يقع إلا إن كانت الواجهة عربية والاسمُ ليس عربياً أصلاً،
     وفشلُه صامتٌ يُبقي اسم TMDB. */
  const name = await displayPersonName(personId, person.name, locale);
  /* 🆕 T929 — أسماؤه العربيّةُ في TMDB تُحفظ للبحث بعد الردّ */
  rememberAkaLater(personId, person.also_known_as);

  const photo = profileUrl(person.profile_path, "h632");
  const facts = [
    person.known_for_department ? departmentName(person.known_for_department, t) : null,
    person.birthday ? lifeSpan(person, t) : null,
    person.place_of_birth,
  ].filter(Boolean) as string[];

  return (
    <div>
      {/* ترويسة بعمودين: الصورة إلى جانب الحقائق لا فوقها — صورةٌ بعرض
          الشاشة تدفع الاسم والأعمال تحت الطيّة، والصفحة تُفتح لتُقرأ لا
          لتُعجَب بالصورة */}
      {/* 🆕 R267 — **رأسٌ عريضٌ على الحاسوب** (أحمد ١٨ نوفمبر — «أ»): الصورةُ ٢٠٠px، والزرّان في صفٍّ لا عموداً، والنبذةُ
          بجانب الاسم مطويّةً (أحمد: «فقط بالإنجليزي» — فلا تتصدّر الصفحة). وتحت ١٢٨٠ كما كان. */}
      <div className="flex gap-4 sm:gap-5 desk:gap-8 items-start">
        <div className="w-28 sm:w-40 desk:w-[200px] shrink-0">
          <div className="relative aspect-[2/3] rounded-poster overflow-hidden bg-surface-2 border border-border">
            {photo ? (
              <Image
                src={photo}
                alt={name}
                fill
                priority
                sizes="(max-width: 640px) 112px, 160px"
                className="object-cover"
              />
            ) : (
              <span className="absolute inset-0 grid place-items-center text-muted" aria-hidden>
                <Icon name="people" size={30} />
              </span>
            )}
          </div>
        </div>

        <div className="flex-1 min-w-0 pt-1">
          <h1 className="text-22 sm:text-3xl font-bold leading-tight tracking-tight">
            {name}
          </h1>
          <div className="mt-2 space-y-1">
            {facts.map((f) => (
              <p key={f} className="text-xs sm:text-sm text-muted">
                {f}
              </p>
            ))}
          </div>

          {/* زرّ المتابعة أولاً (الفعل اليوميّ)، ثم «أضِف أعماله إلى قائمة»
              (فعل العمر) — كلاهما في ترويسة الفنان يملآن عمود البيانات */}
          <div className="desk:mt-4 desk:flex desk:gap-2">
          <FollowArtistButton
            personId={personId}
            name={name}
            profilePath={person.profile_path}
            initialFollowing={following}
            locale={locale}
            className="w-full justify-center mt-4 desk:mt-0 desk:w-auto desk:px-6"
          />
          <AddWorksToList
            id={personId}
            locale={locale}
            className="w-full justify-center mt-2 desk:mt-0 desk:w-auto desk:px-5"
          />
          </div>
          {person.biography ? (
            <div className="hidden desk:block mt-5 max-w-[860px]">
              {person.biographyIsFallback && <Alert className="mb-2">{t.personBioEnglishOnly}</Alert>}
              <div dir={person.biographyIsFallback ? "ltr" : undefined}>
                <ReadMore text={person.biography} locale={locale} short />
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {person.biography && (
        <section className="mt-7 desk:hidden">
          <SectionTitle icon="info" className="mb-2.5">
            {t.personBioTitle}
          </SectionTitle>
          {person.biographyIsFallback && (
            /* الصدق أرخص من الادّعاء: النبذة إنجليزية لأن العربية غير
               مكتوبة في TMDB، ونقولها بدل أن نترك القارئ يظنّ التطبيق
               تجاهل لغته */
            <Alert className="mb-3">{t.personBioEnglishOnly}</Alert>
          )}
          <div dir={person.biographyIsFallback ? "ltr" : undefined}>
            <ReadMore text={person.biography} locale={locale} />
          </div>
        </section>
      )}

      <Suspense fallback={null}>
        <PersonKnownFor personId={personId} locale={locale} />
      </Suspense>

      <section className="mt-8">
        {/* الزرّ انتقل إلى ترويسة الفنان (D-052)؛ هنا العنوان وحده */}
        <SectionTitle icon="film" className="mb-3">
          {t.personWorksTitle}
        </SectionTitle>
        <Suspense
          fallback={
            <div
              className="grid gap-4 grid-cols-[repeat(auto-fill,minmax(96px,1fr))] sm:grid-cols-[repeat(auto-fill,minmax(130px,1fr))]"
              aria-hidden
            >
              {Array.from({ length: 12 }, (_, i) => (
                <div key={i} className="skeleton aspect-[2/3] rounded-poster border border-border" />
              ))}
            </div>
          }
        >
          <PersonWorks personId={personId} t={t} worksTab={worksTab} worksSort={worksSort} locale={locale} />
        </Suspense>
      </section>
    </div>
  );
}

/** الأعمال تُبثّ بعد الترويسة — `combined_credits` طلبٌ ثقيل لا يؤخّر الاسم */
async function PersonWorks({
  personId,
  t,
  worksTab,
  worksSort,
  locale,
}: {
  personId: number;
  t: Awaited<ReturnType<typeof getT>>["t"];
  worksTab: "all" | "movie" | "tv" | "show";
  worksSort: WorkSort;
  locale: Locale;
}) {
  /* 🆕 R272 — حالةُ مكتبتك لزرّ «+» (للعضو وحده؛ الزائرُ بلا زرّ) — النداءُ المخبّأ نفسُه الذي تقرؤه صفحةُ القائمة */
  const [credits, lib] = await Promise.all([
    getPersonWorks(personId),
    getUser().then((u) => (u ? getLibState() : null)).catch(() => null),
  ]);
  /* 🆕 T929 («١أ») — **الأدوارُ الكبيرةُ أوّلاً** ثمّ الشهرة (أو ما اختير) — نواةُ صفحة التطبيق نفسُها (`core/personWorks.ts`)، والبرامجُ آخراً */
  const all = sortWorks(
    credits.map((w) => {
      const kind = w.media_type === "tv" ? "tv" : "movie";
      return { ...w, kind, group: kind === "tv" ? (isTvProgram(w) ? "show" : "tv") : "movie", tier: roleTier(kind, w.role), pop: w.popularity ?? 0, date: w.release_date || w.first_air_date || null, line: roleLine(kind, w.role, t) };
    }),
    worksSort,
  );
  if (all.length === 0) {
    return <p className="text-sm text-muted text-center py-10">{t.personNoWorks}</p>;
  }

  /* التصنيف الثلاثي (طلب أحمد): ظهورات التوك شو كانت تُغرق السيرة —
     البرامج (أخبار/واقع/توك شو بأنواع TMDB) تبويبٌ مستقل لا خلطٌ بالدراما */
  const groups = {
    all,
    movie: all.filter((r) => r.media_type === "movie"),
    tv: all.filter((r) => r.media_type === "tv" && !isTvProgram(r)),
    show: all.filter((r) => isTvProgram(r)),
  };
  const works = groups[worksTab];

  const tabs: { id: "all" | "movie" | "tv" | "show"; label: string; n: number }[] = [
    { id: "all", label: t.browseAll, n: groups.all.length },
    { id: "movie", label: t.shortMovies, n: groups.movie.length },
    { id: "tv", label: t.shortShows, n: groups.tv.length },
    { id: "show", label: t.personTabPrograms, n: groups.show.length },
  ];

  return (
    <>
      {/* روابط لا حالة عميل: الرابط يحمل التبويب، وكاش الراوتر (D-088)
          يجعل التنقل بينها لحظياً بعد أول زيارة */}
      <div className={`${segmentedTrackFull} mb-4`} role="tablist" aria-label={t.personWorksTitle}>
        {tabs.map(({ id, label, n }) => (
          <Link
            key={id}
            role="tab"
            aria-selected={worksTab === id}
            href={tabHref(personId, id, worksSort)}
            scroll={false}
            className={segmentedItem(
              worksTab === id,
              "flex-1 basis-0 min-w-0 flex items-center justify-center gap-1.5 px-2 pt-1.5 pb-3 text-14",
              false,
            )}
          >
            <span className="truncate">{label}</span>
            <span className="text-12 tabular-nums opacity-75" dir="ltr">{n}</span>
          </Link>
        ))}
      </div>
      {/* 🆕 T929 — العددُ وزرُّ الترتيب في سطرٍ واحد (الصورةُ المعتمدة) */}
      <div className="flex items-center justify-between gap-3 mb-3">
        <p className="text-xs text-muted">{t.personWorksCount(works.length)}</p>
        <WorksSort value={worksSort} labels={{ title: t.worksSortTitle, roles: t.worksSortRoles, popular: t.worksSortPopular, recent: t.worksSortRecent }} />
      </div>
      {/* 🆕 R272 — **على الحاسوب: زرُّ «+» وحالتُك واسمُ الدور تحت كلِّ عمل** (صورةُ «أ» المعتمدة). الزرُّ هو `QuickAdd` نفسُه
          داخل `PosterCard`، يُخفى تحت ١٢٨٠ بصنفٍ على الغلاف فلا يتغيّر الجوال؛ والدورُ سطرٌ للحاسوب وحده. */}
      <div className="[&_button.absolute]:hidden desk:[&_button.absolute]:grid">
      <PosterGrid>
        {works.map((w) => {
          return (
            <div key={`${w.media_type}-${w.id}`} className="min-w-0">
              <PosterCard
                href={`/${w.media_type === "tv" ? "show" : "movie"}/${w.id}`}
                title={titleOf(w)}
                posterPath={w.poster_path}
                year={yearOf(w)}
                badge={w.media_type === "tv" ? (isTvProgram(w) ? t.typeProgram : t.typeSeries) : t.typeMovie}
                quickAdd={lib && (w.media_type === "tv" || w.media_type === "movie") ? { tmdbId: w.id, mediaType: w.media_type, added: lib.of(w.id, w.media_type).added, locale } : undefined}
              />
              {/* 🆕 T929 — سطرُ الدور بلون التمييز في كلِّ المقاسات («بدور جاك سبارو · حلقة واحدة» · «إخراج») — كان اسمَ الشخصيّة خافتاً للحاسوب وحده */}
              {w.line ? <p className="-mt-1 truncate text-12 text-accent" dir="auto">{w.line}</p> : null}
            </div>
          );
        })}
      </PosterGrid>
      </div>
    </>
  );
}

/** 🆕 T929 — رابطُ التبويب يحمل الترتيبَ المختار معه (لا يرجع إلى «الأدوار الكبيرة» بتبديل التبويب) */
function tabHref(personId: number, tab: "all" | "movie" | "tv" | "show", sort: WorkSort): string {
  const q = new URLSearchParams();
  if (tab !== "all") q.set("w", tab);
  if (sort !== "roles") q.set("s", sort);
  const qs = q.toString();
  return qs ? `/person/${personId}?${qs}` : `/person/${personId}`;
}

/** مهنة الشخص الأساسية — TMDB يكتبها بالإنجليزية دائماً */
function departmentName(dep: string, t: Awaited<ReturnType<typeof getT>>["t"]): string {
  switch (dep) {
    case "Acting":
      return t.depActing;
    case "Directing":
      return t.depDirecting;
    case "Writing":
      return t.depWriting;
    case "Production":
      return t.depProduction;
    default:
      return dep;
  }
}

/**
 * سطر الميلاد — ومعه العمر أو سنة الوفاة.
 *
 * العمر يُحسب من تاريخي الميلاد والوفاة معاً: من مات لا يكبر، وحسابه من
 * اليوم يعطي رقماً خاطئاً بصمت.
 */
function lifeSpan(
  person: { birthday: string | null; deathday: string | null },
  t: Awaited<ReturnType<typeof getT>>["t"],
): string {
  if (!person.birthday) return "";
  const born = formatDate(person.birthday, t);
  const end = person.deathday ? new Date(person.deathday) : new Date();
  const start = new Date(person.birthday);
  let age = end.getUTCFullYear() - start.getUTCFullYear();
  const m = end.getUTCMonth() - start.getUTCMonth();
  if (m < 0 || (m === 0 && end.getUTCDate() < start.getUTCDate())) age--;

  if (person.deathday) {
    return `${born} — ${formatDate(person.deathday, t)} (${t.personAgeAtDeath(age)})`;
  }
  return `${born} · ${t.personAge(age)}`;
}
