"use client";

import { BROWSE_COMPANIES, BROWSE_NETWORKS, companyName } from "@/core/studios";
import { Fragment, useState } from "react";
import { getDict, num, type Locale } from "@/core/i18n";
import {
  BROWSE_COUNTRIES,
  BROWSE_LENGTHS,
  browseLengthName,
  splitCountries,
  BROWSE_STATUSES,
  BROWSE_SEASONS,
  BROWSE_STUDIOS,
  browseStatusName,
  browseSeasonName,
  browseStudioName,
  BROWSE_ERAS,
  BROWSE_GENRES,
  BROWSE_LANGS,
  BROWSE_RATES,
  BROWSE_TAGS,
  browseCountryName,
  browseEraName,
  browseGenreName,
  browseLangName,
  browseTagName,
  genreFitsType,
  type BrowseRate,
  type BrowseType,
} from "@/core/browse";
import { AWARDS, awardName } from "@/core/awards";
import { regionName } from "@/core/region";
import { tap } from "@/lib/haptics";
import { Icon } from "./Icon";
import { Sheet, SheetHeader } from "./ui/Sheet";
import { buttonClass } from "./ui/Button";
import { chipClass, sheetScroll } from "./ui/controls";

export interface FilterDraft {
  /** slug النوع الدرامي — انتقل من صفّ التبويبات إلى قائمةٍ هنا (طلب المالك).
      جهةُ المحتوى غادرت المسوّدة كلياً: صارت تبويبات الرأس (أفلام/مسلسلات) */
  genre: string | null;
  lang: string | null;
  /** بلد الإنتاج — تابعٌ للعربية، ويسقط معها */
  country: string | null;
  /** معرّف منصّة الاشتراك عند TMDB */
  provider: number | null;
  era: string | null;
  rate: BrowseRate | null;
  /** slug وسم الموضوع — «عن ماذا؟» بجانب «من أيّ نوع؟» (طلب أحمد ١١ أغسطس) */
  tag: string | null;
  /** slug جائزة — الصفوف تصير فائزيها (طلب أحمد 9 Aug) */
  award: string | null;
  /** slug حالةِ المسلسل — تبويبُ المسلسلات وحده (D-196) */
  status: string | null;
  /** slug موسمِ الأنمي — تبويبُ الأنمي وحده (D-196) */
  season: string | null;
  /** slug استوديو الأنمي — تبويبُ الأنمي وحده (D-196) */
  studio: string | null;
  /** 🆕 D-1551 — slug طولِ العمل: مواسمُ المسلسلات أو حلقاتُ الأنمي */
  length: string | null;
  /** 🆕 T934 — slug الاستوديو (المسلسلات والأفلام) — اختيارٌ واحدٌ في الويب كبقيّة محاوره، والرابطُ يقبل أكثر */
  company?: string | null;
  /** 🆕 T934 — slug «الأعمال الأصليّة» (المسلسلات وحدَها) */
  network?: string | null;
}

/**
 * ورقة فلاتر «اكتشف».
 *
 * لماذا ورقةٌ لا صفوفُ رقائقٍ في الصفحة: الفلاتر ستة محاور؛ لو فُرشت
 * كلّها لأكلت الشاشة الأولى كاملةً وصار المحتوى — وهو سبب الزيارة — تحت
 * الطيّة. والتطبيق دفعةً واحدة لا عند كل لمسة: كل تغييرٍ يعيد رسم الصفحة
 * على الخادم ويطلب TMDB، ومن يريد «تركي + ٢٠٢٠ + ٨ فأعلى» كان سيدفع
 * ثلاث جولاتٍ يرى في اثنتين منها نتائج لا يريدها. المسوّدة محليّة،
 * و«عرض النتائج» وحده يمسّ الرابط.
 *
 * **الشكل شبكةُ منسدلاتٍ بعمودين — قرار المالك (لقطة TMDB مرجعاً):**
 * كل محاور القوائم صارت `<select>` أصلية متراصّةً بعمودين، فقصُرت الورقة
 * من شاشات تمريرٍ عدّة إلى شاشةٍ واحدة. والأصلية لا المصنوعة للأسباب
 * القائمة (D-016/D-018/D-033: مُنتقي النظام على الجوال، قارئ الشاشة،
 * وخط ١٦ حتى لا يكبّر سفاري). **واستُبقي المقسّمان** — نافذة الترتيب
 * وجهة المحتوى — لأن ثلاثة خياراتٍ ظاهرةً تُلمس لمسةً واحدة، ومنسدلةٌ
 * لثلاثة خيارات ضغطةٌ إضافية بلا مقابل (نفس منطق لقطة TMDB التي أبقت
 * Simple/Advanced مقسّماً).
 *
 * 🆕 **D-1550 نقض المنسدلات**: الشبكةُ بعمودين باقية، **لكنّ الخليّةَ صارت بطاقةً تفتح رقائقَ خياراتها تحت صفّها**
 * (`AxisGrid`) — المنسدلةُ تُخفي ما يمكن اختيارُه حتى تُفتح. (🗑️ T724 — و`SelectField` سقط مع محرّر صفوفك في «عرض».)
 */
export function DiscoverFilterSheet({
  locale,
  type,
  initial,
  providers,
  region,
  axes,
  onApply,
  onClose,
}: {
  locale: Locale;
  /** جهة التبويب المفتوح (أفلام/مسلسلات) — تقصّ قائمة الأنواع وحدها؛
      ليست خياراً هنا: الجهة صعدت إلى تبويبات الرأس (طلب أحمد 9 Aug) */
  type: BrowseType;
  initial: FilterDraft;
  /** منصّات المنطقة كما جاءت من TMDB — فارغةً حين يتعذّر جلبها */
  providers: { id: number; name: string }[];
  /** بلد المشاهدة — يُكتب في عنوان المجموعة فلا تُقرأ القائمة عالمية */
  region: string;
  /**
   * أيّ محاورَ تفتحها الورقة (D-180، طلب أحمد ١١ أغسطس):
   *
   * - `full` — الأعمال: المحاور السبعة كلّها.
   * - `anime` — أربعةٌ: النوع والحقبة والتقييم والمنصّة، ومعها الوسم.
   *   **وثلاثةٌ تغيب لأنها تكذب لا لأنها تزحم:** اللغةُ والجنسية
   *   جوابهما محسومٌ في تبويبٍ كلُّه يابانيّ، وقوائمُ الجوائز عندنا
   *   للأفلام والمسلسلات لا للأنمي — فخانةٌ تعود فارغةً دائماً خيارٌ كاذب.
   * - `none` — القوائم: تفضيلاتُ التبويبات وحدها؛ فلاترُ القوائم في
   *   ورقتها هي.
   *
   * **والباب لا يُغلق في وجه أيّ تبويب:** قسمُ التبويبات يظهر في الأحوال
   * الثلاثة، وهو سببُ ظهور الرمز في التبويبات الأربعة.
   */
  axes: "full" | "anime" | "none";
  /* 🗑️ T724 — تفضيلاتُ التبويبات والصفوفُ المخفيّة وصفوفُك خرجت مع لوح «عرض» إلى «التخصيص» (وصفوفُك دائمة) */
  onApply: (next: FilterDraft) => void;
  onClose: () => void;
}) {
  const t = getDict(locale);
  const lang = locale === "en" ? "en" : "ar";
  const [draft, setDraft] = useState<FilterDraft>(initial);
  const showFilters = axes !== "none";
  /* 🗑️ T724 — **الورقةُ لوحٌ واحد** (أحمد ٣ ديسمبر: «احذف عرض من مكتبتي واكتشف والمجتمع»، «١أ»): تبويبا «أدوات | عرض» (D-325)
     سقطا مع خروج «عرض» إلى «التخصيص» — ترتيبُ التبويبات وصفوفُها هناك، و«صفوفك الخاصة» دائمةٌ بلا محرّر (`permanentMyRows`). */
  /**
   * **اللغةُ والجنسيةُ والجائزةُ صارت في التبويبات الثلاثة — نقضٌ صريح
   * لـD-180** (مواصفةُ أحمد ١٢ أغسطس: التبويبات الثلاثة تحمل
   * `Original Language` و`Country of Origin` و`Award`).
   *
   * **وD-180 رفضها في الأنمي بحجّةٍ كانت معقولةً وصارت خطأً:** «الأنمي
   * يابانيٌّ بطبعه فمحورُ اللغة فيه بلا معنى». **والواقع أن الرسومَ
   * الآسيوية ليست يابانيةً كلَّها** — الصينيّة (donghua) والكوريّة صنفٌ
   * قائمٌ له جمهوره، **ومحورُ اللغة هو البابُ الوحيد إليه** بعد أن صار
   * الحارسُ يكتم ما لم يُطلب (D-194). فالمحورُ الذي كان زينةً صار طريقاً.
   *
   * **والجائزةُ أضعفُها ويُقال:** جوائزُ `awards.ts` أوسكارٌ وإيميٌّ وسعفة
   * — يفوز بها الأنمي نادراً، فالصفُّ قد يعود قصيراً. **لكنه قرارُ أحمد
   * الصريح، وقصرُ صفٍّ أهونُ من محورٍ يغيب بلا سبب مرئيّ.**
   */
  const wide = showFilters;
  const isAnime = axes === "anime";

  function set(patch: Partial<FilterDraft>) {
    tap(6);
    setDraft((d) => ({ ...d, ...patch }));
  }

  // الأنواع المتاحة لجهة التبويب — «رعب/رومانسي» للأفلام، «واقع» للمسلسلات
  const genres = BROWSE_GENRES.filter((g) => genreFitsType(g, type));

  const cleared: FilterDraft = {
    genre: null,
    lang: null,
    country: null,
    provider: null,
    era: null,
    rate: null,
    tag: null,
    award: null,
    status: null,
    season: null,
    studio: null,
    length: null,
    company: null,
    network: null,
  };
  const dirty =
    draft.genre !== null ||
    draft.lang !== null ||
    draft.country !== null ||
    draft.provider !== null ||
    draft.era !== null ||
    draft.rate !== null ||
    draft.tag !== null ||
    draft.award !== null ||
    draft.status !== null ||
    draft.season !== null ||
    draft.studio !== null ||
    draft.length !== null ||
    !!draft.company ||
    !!draft.network;

  /* 🆕 D-1550 — المحاورُ بترتيب الشبكة القديمة وشروطِها حرفاً، وصفاً لا رسماً — `AxisGrid` يرسمها */
  const axisList: AxisSpec[] = [
    { id: "genre", label: t.browseGenreGroup, anyLabel: t.browseAllGenres, value: draft.genre, options: genres.map((g) => ({ value: g.slug, label: browseGenreName(g, lang) })), onPick: (v) => set({ genre: v }) },
    { id: "tag", label: t.browseTagGroup, anyLabel: t.browseAnyTag, value: draft.tag, options: BROWSE_TAGS.map((x) => ({ value: x.slug, label: browseTagName(x, lang) })), onPick: (v) => set({ tag: v }) },
    ...(wide
      ? [
          { id: "lang", label: t.browseLangGroup, anyLabel: t.browseAnyLang, value: draft.lang, options: BROWSE_LANGS.map((l) => ({ value: l.code, label: browseLangName(l, lang) })), onPick: (v: string | null) => set({ lang: v }) },
          { id: "country", label: t.browseCountryGroup, anyLabel: t.browseAnyCountry, value: draft.country, options: BROWSE_COUNTRIES.map((c) => ({ value: c.code, label: browseCountryName(c, lang) })), onPick: (v: string | null) => set({ country: v }), country: true },
        ]
      : []),
    ...(providers.length > 0
      ? [{ id: "provider", label: t.browseProviderGroup(regionName(region, lang)), anyLabel: t.browseAnyProvider, value: draft.provider ? String(draft.provider) : null, options: providers.map((pr) => ({ value: String(pr.id), label: pr.name })), onPick: (v: string | null) => set({ provider: v ? Number(v) : null }) }]
      : []),
    /* 🆕 T934 — «الأعمالُ الأصليّة» للمسلسلات وحدَها (`with_networks` لا يعرفه `/discover/movie`)، والاستوديوهات للجهتين — بعد المنصّات */
    ...(type === "tv" && !isAnime
      ? [{ id: "network", label: t.browseNetworkGroup, anyLabel: t.browseAnyNetwork, value: draft.network ?? null, options: BROWSE_NETWORKS.map((x) => ({ value: x.slug, label: t.browseNetworkName(companyName(x, lang)) })), onPick: (v: string | null) => set({ network: v }) }]
      : []),
    ...(!isAnime
      ? [{ id: "company", label: t.browseCompanyGroup, anyLabel: t.browseAnyCompany, value: draft.company ?? null, options: BROWSE_COMPANIES.map((x) => ({ value: x.slug, label: companyName(x, lang) })), onPick: (v: string | null) => set({ company: v }) }]
      : []),
    { id: "era", label: t.browseEraGroup, anyLabel: t.browseAnyEra, value: draft.era, options: BROWSE_ERAS.map((e) => ({ value: e.slug, label: browseEraName(e, lang) })), onPick: (v) => set({ era: v }) },
    {
      id: "rate",
      label: t.browseRateGroup,
      anyLabel: t.browseAnyRate,
      value: draft.rate ? String(draft.rate) : null,
      options: BROWSE_RATES.map((r) => ({ value: String(r), label: t.browseRateFrom(num(r, locale)) })),
      onPick: (v) => {
        const n = Number(v);
        set({ rate: v && (BROWSE_RATES as readonly number[]).includes(n) ? (n as BrowseRate) : null });
      },
    },
    ...(wide
      ? [{ id: "award", label: t.browseAwardGroup, anyLabel: t.browseAnyAward, value: draft.award, options: AWARDS.filter((a) => a.kind === (type === "tv" ? "tv" : "movie")).map((a) => ({ value: a.slug, label: awardName(a, lang) })), onPick: (v: string | null) => set({ award: v }) }]
      : []),
    ...(type === "tv" && !isAnime
      ? [{ id: "status", label: t.browseStatusGroup, anyLabel: t.browseAnyStatus, value: draft.status, options: BROWSE_STATUSES.map((x) => ({ value: x.slug, label: browseStatusName(x, lang) })), onPick: (v: string | null) => set({ status: v }) }]
      : []),
    ...(isAnime
      ? [
          { id: "season", label: t.browseSeasonGroup, anyLabel: t.browseAnySeason, value: draft.season, options: BROWSE_SEASONS.map((x) => ({ value: x.slug, label: browseSeasonName(x, lang) })), onPick: (v: string | null) => set({ season: v }) },
          { id: "studio", label: t.browseStudioGroup, anyLabel: t.browseAnyStudio, value: draft.studio, options: BROWSE_STUDIOS.map((x) => ({ value: x.slug, label: browseStudioName(x, lang) })), onPick: (v: string | null) => set({ studio: v }) },
        ]
      : []),
    /* 🆕 D-1551 — **الخانةُ الفارغة في الشبكة**: المسلسلاتُ بالمواسم والأنمي بالحلقات، والأفلامُ بلا طول (عددُها زوجيّ) */
    ...((type === "tv" && !isAnime) || isAnime
      ? [
          {
            id: "length",
            label: isAnime ? t.browseEpisodesGroup : t.browseSeasonsGroup,
            anyLabel: isAnime ? t.browseAnyEpisodes : t.browseAnySeasons,
            value: draft.length,
            options: BROWSE_LENGTHS.filter((x) => x.kind === (isAnime ? "episodes" : "seasons")).map((x) => ({ value: x.slug, label: browseLengthName(x, lang) })),
            onPick: (v: string | null) => set({ length: v }),
          },
        ]
      : []),
  ];

  return (
    /* سفليّةٌ لا علويّة: هذه ورقةُ لمسٍ لا كتابة — لا لوحة مفاتيح تدفعها،
       والخيارات تُلمس بالإبهام فتُقرَّب منه. (العلويّة للبحث وحده.) */
    <Sheet
      open
      variant="bottom"
      onClose={onClose}
      closeLabel={t.closeLabel}
      labelledBy="discover-filters-title"
    >
      <SheetHeader
        id="discover-filters-title"
        title={t.discoverToolsTitle}
        closeLabel={t.closeLabel}
        onClose={onClose}
      >
        {showFilters && (
          <p className="text-xs text-muted mt-0.5">{t.browseFiltersHint}</p>
        )}
      </SheetHeader>

      <div className={`${sheetScroll} py-4 space-y-5`}>
        {showFilters && (
        <div className="px-5 space-y-4">
          <p className="text-12 font-bold text-muted">{t.browseFiltersGroup}</p>
        {/* نافذة الترتيب غادرت الورقة (D-099) والجهة لحقت بها (تبويبات
            الرأس — طلب أحمد 9 Aug): أداتان على نفس السؤال لبس */}
        {/* ===== 🆕 D-1550 — بطاقتان في الصفّ، والخياراتُ تنفتح تحت صفّها =====
            (أحمد ٢٦ أكتوبر على لقطة التطبيق: «مهي سهلة للمستخدم الجديد وسريعة للوصول للي يبيه» — «بطاقتين في الصف ..
            i1»، والويبُ معه: «أ»). **كانت المنسدلاتُ الأصليّةُ تُخفي خياراتها حتى تُفتح** (D-016/D-018/D-033 اختارتها
            لمُنتقي النظام وقارئ الشاشة) — **ونقضُ ذلك صريحٌ بطلبه**: القارئُ يرى الآن ما يمكن اختيارُه ضغطةً واحدة،
            والفلاترُ الأخرى أمامه وهو يختار. والوصولُ باقٍ: البطاقةُ زرٌّ بـ`aria-expanded`، والخياراتُ أزرارٌ بـ`aria-pressed`.
            **والمحاورُ وشروطُها والمسودّةُ كما هي** — الذي تبدّل طريقةُ الاختيار وحدَها. */}
        <AxisGrid axes={axisList} lang={lang} t={t} />
      </div>
        )}

      </div>
      {/* ===== الأفعال =====
          ملتصقةٌ بأسفل الورقة لا في نهاية التمرير: الورقة قد تُمرَّر على
          شاشةٍ قصيرة، وزرُّ التطبيق لا يجوز أن يُبحث عنه */}
      {/* **وتغيب مع الفلاتر:** «مسح الكل» و«عرض النتائج» فعلا فلترة،
          وتفضيلاتُ التبويبات تُحفظ عند اللمس بلا زرّ تطبيق — فشريطٌ
          يقول «عرض النتائج» في ورقةٍ بلا فلاتر يَعِد بفعلٍ لا يقع */}
      {showFilters && (
      <div className="shrink-0 flex items-center gap-3 px-5 py-3 border-t border-[color:var(--divider)] bg-[color:var(--elevated)]">
        <button
          type="button"
          disabled={!dirty}
          onClick={() => {
            tap(6);
            setDraft(cleared);
          }}
          className={buttonClass({ variant: "ghost", size: "md" })}
        >
          {t.browseClearAll}
        </button>
        <button
          type="button"
          onClick={() => {
            tap(10);
            onApply(draft);
          }}
          className={buttonClass({ variant: "primary", size: "md", className: "flex-1" })}
        >
          {t.browseApply}
        </button>
      </div>
          )}
        </Sheet>
  );
}


interface AxisSpec {
  id: string;
  label: string;
  anyLabel: string;
  /** القيمةُ المختارة نصّاً (`null` = الكلّ) */
  value: string | null;
  options: { value: string; label: string }[];
  onPick: (v: string | null) => void;
  /** لوحةُ البلد: بحثٌ و«الأكثر استخداماً» بدل الرقائق كلِّها */
  country?: boolean;
}

/**
 * 🆕 D-1550 — **شبكةُ البطاقات ولوحتُها** — بطاقتان في الصفّ، والضغطةُ تفتح لوحةَ خياراتٍ بعرض الشبكة تحت صفّها
 * (`col-span-2`) وسهمٌ صغيرٌ يشير إلى بطاقتها. ضغطةٌ على خيارٍ تختار وتطوي؛ لوحةٌ واحدةٌ في كلِّ وقت. **الرقائقُ
 * `chipClass` نفسُها** (القاعدة ٣) — لا عائلةَ ثالثة.
 */
function AxisGrid({ axes, lang, t }: { axes: AxisSpec[]; lang: "ar" | "en"; t: ReturnType<typeof getDict> }) {
  const [open, setOpen] = useState<string | null>(null);
  const rows: AxisSpec[][] = [];
  for (let i = 0; i < axes.length; i += 2) rows.push(axes.slice(i, i + 2));
  return (
    <div className="grid grid-cols-2 gap-3">
      {rows.map((row) => {
        const col = row.findIndex((a) => a.id === open);
        const ax = col >= 0 ? row[col] : null;
        return (
          <Fragment key={row.map((a) => a.id).join("-")}>
            {row.map((a) => {
              const isOpen = open === a.id;
              const chosen = a.value !== null ? (a.options.find((o) => o.value === a.value)?.label ?? a.value) : null;
              return (
                <button
                  key={a.id}
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={`axis-panel-${a.id}`}
                  onClick={() => {
                    tap(6);
                    setOpen(isOpen ? null : a.id);
                  }}
                  className={`min-w-0 flex items-center gap-2 rounded-control border bg-surface-2 ps-3.5 pe-3 py-2.5 text-start transition ${
                    chosen || isOpen ? "border-accent" : "border-border hover:border-accent/50"
                  }`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs text-muted truncate">{a.label}</span>
                    <span className={`block text-15 font-semibold truncate ${chosen ? "text-accent" : "text-foreground"}`}>
                      {chosen ?? a.anyLabel}
                    </span>
                  </span>
                  <Icon
                    name="chevron-down"
                    size={16}
                    strokeWidth={2.2}
                    className={`transition-transform ${isOpen ? "rotate-180 text-accent" : "text-muted"}`}
                  />
                </button>
              );
            })}
            {ax && (
              <div
                id={`axis-panel-${ax.id}`}
                className="col-span-2 relative rounded-control border border-border bg-surface-2 p-3 space-y-2.5"
              >
                {/* السهمُ يشير إلى بطاقته: مربّعٌ مُدارٌ بحدّين يلتحم بحدّ اللوحة */}
                <span
                  aria-hidden
                  className={`pointer-events-none absolute -top-[7px] size-3 rotate-45 border-t border-l border-border bg-surface-2 ${
                    col === 0 ? "start-[calc(25%-6px)]" : "start-[calc(75%-6px)]"
                  }`}
                />
                {ax.country ? (
                  <CountryPanel axis={ax} lang={lang} t={t} onDone={() => setOpen(null)} />
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {[{ value: "", label: ax.anyLabel }, ...ax.options].map((o) => {
                      const sel = o.value === "" ? ax.value === null : ax.value === o.value;
                      return (
                        <button
                          key={o.value || "any"}
                          type="button"
                          aria-pressed={sel}
                          onClick={() => {
                            ax.onPick(o.value || null);
                            setOpen(null);
                          }}
                          className={chipClass(sel, "sm")}
                        >
                          {o.label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </Fragment>
        );
      })}
    </div>
  );
}

/**
 * 🆕 D-1551 — **لوحةُ البلد: الأشهرُ ثمّ «+ المزيد»** (أحمد: «حط الاشهر اولا بعدين مور وتظهر الباقية») — ينقض بحثَ
 * D-1550: إحدى وثلاثون دولةً لا تحتاج حقلاً. **والمختارُ من الباقية يفتح اللوحةَ كاملةً** فلا يختفي اختيارُه.
 */
function CountryPanel({
  axis,
  lang,
  t,
  onDone,
}: {
  axis: AxisSpec;
  lang: "ar" | "en";
  t: ReturnType<typeof getDict>;
  onDone: () => void;
}) {
  const { top, rest } = splitCountries();
  const cur = axis.value;
  const [more, setMore] = useState(() => !!cur && rest.some((c) => c.code === cur));
  const pick = (v: string | null) => {
    axis.onPick(v);
    onDone();
  };
  const chip = (code: string, label: string) => (
    <button key={code} type="button" aria-pressed={cur === code} onClick={() => pick(code)} className={chipClass(cur === code, "sm")}>
      {label}
    </button>
  );
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <button type="button" aria-pressed={cur === null} onClick={() => pick(null)} className={chipClass(cur === null, "sm")}>
          {axis.anyLabel}
        </button>
        {top.map((c) => chip(c.code, browseCountryName(c, lang)))}
        {!more && (
          <button type="button" aria-expanded={false} onClick={() => setMore(true)} className={chipClass(false, "sm")}>
            {t.browseMoreCount(num(rest.length, lang))}
          </button>
        )}
      </div>
      {more && (
        <>
          <p className="text-xs text-muted">{t.browseAllCountries}</p>
          <div className="flex flex-wrap gap-2">{rest.map((c) => chip(c.code, browseCountryName(c, lang)))}</div>
        </>
      )}
    </>
  );
}
