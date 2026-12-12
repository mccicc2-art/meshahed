"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Sheet, SheetHeader } from "./ui/Sheet";
import { FilterIconButton } from "./ui/FilterIconButton";
import { Icon } from "./Icon";
import { Button } from "./ui/Button";
import { segmentedItem, segmentedTrack, chipClass } from "./ui/controls";
/* تبويب القوائم له بابُه هنا لا في ورقة اكتشف — رمزٌ واحد لكل تبويب (D-179) */
import { getDict, num, type Locale } from "@/core/i18n";
import { EMPTY_LISTS_FILTER, lfToggleMany, listsFilterActive, listsFilterCount, listsFilterUrlQs, type ListsFilterQuery, type ListsFilterType } from "@/core/contracts/discover";

/**
 * فلاتر تبويب القوائم (طلب أحمد: «زر فلتر مثل الموجود في الأفلام»).
 *
 * محوران فقط — العالم والمصدر — منسدلان أصليان في ورقةٍ سفلية (شكل
 * D-076 نفسه)، والحالة في الرابط (`?fr=` و`?lsrc=`) كتبويبات اكتشف
 * كلها. ما اختير يعود رقاقةً قابلة للإزالة تحت الزر — الزرّ الذي يخفي
 * فلتراً بلا أثرٍ ظاهر يكذب (شكل D-030 المعدَّل).
 * هذا غير رقائق المصدر التي حذفها D-084: تلك كانت صفاً دائماً يشغل
 * السطر؛ هذه خلف زرٍّ ولا تظهر إلا مختارةً — بنية تبويب الأفلام حرفياً.
 */

/* **`friends` لم يبقَ خياراً معروضاً (D-195، مواصفةُ أحمد):** صفُّ «من
   أتابعهم» حُذف من تبويب القوائم — **وخيارُ فلترٍ بلا صفٍّ يُرشِّحه يُفرغ
   الشاشة بصمت**، وهو أسوأ من غياب الخيار.

   ⚠️ **ويبقى في النوع، ولا يُحذف منه:** الرابطُ المحفوظ `?lsrc=friends`
   يجب أن يُقرأ ويُهدى إلى «الكل» لا أن يسقط، **والنشرُ هنا يقع مجلّداً
   مجلّداً وكلُّ رفعةٍ تُبنى وحدها** (`19_Tools_And_Access.md`) — فتضييقُ
   النوع في رفعة `components` كان يكسر البناءَ قبل أن تصل رفعةُ `app`.
   **ونفسُ السبب يجعل `labels.friends` اختياريّةً.** */
export type ListsSource = "all" | "curated" | "friends" | "community";

/** 🆕 T934 — خياراتُ ورقة «تصفية القوائم» تُبنى على الخادم (أسماءٌ بلغة القارئ) فلا تدخل تعريفاتُ القوائم حزمةَ المتصفّح */
export type ListsFilterOptions = {
  worlds: { slug: string; label: string }[];
  directors: { slug: string; label: string }[];
  awards: { slug: string; label: string }[];
  networks: { slug: string; label: string }[];
  studios: { slug: string; label: string }[];
  genres: { slug: string; label: string }[];
};

export type ListsFiltersProps = {
  fr: string | null;
  lsrc: ListsSource;
  /** 🆕 T934 — محاورُ الورقة الجديدة من الرابط، وخياراتُها */
  lf?: ListsFilterQuery;
  lfOptions?: ListsFilterOptions;
  franchises: { slug: string; label: string }[];
  labels: ListsFiltersLabels;
};

type ListsFiltersLabels = {
  button: string;
  title: string;
  world: string;
  source: string;
  all: string;
  curated: string;
  /** لم تُعرض بعد D-195 — تبقى اختياريّةً لأجل الرابط المحفوظ */
  friends?: string;
  community: string;
  apply: string;
  close: string;
};

export function ListsFilters({
  fr,
  lsrc,
  franchises,
  labels,
  lf = EMPTY_LISTS_FILTER,
  lfOptions,
  variant = "full",
  locale,
}: ListsFiltersProps & {
  /** 🆕 لغةُ القارئ — **لرقم العدّاد وحدَه** (D-452). **اختياريّةٌ لأن
      صيغة `chips` لا زرَّ فيها**، ولأن الدفعات تُرفع مجلّداً مجلّداً
      (D-028): الصفحةُ التي تمرّرها تُبنى بعد هذا المجلَّد. */
  locale?: Locale;
  /** button: الزرّ وورقته في سطر التبويبات (طلب أحمد: مكان زرّ الأفلام
      نفسه) · chips: المختار وحده فوق الصفوف · full: الاثنان معاً */
  variant?: "full" | "button" | "chips";
  /* 🗑️ T724 — `tabsPrefs` سقط: ترتيبُ تبويبات اكتشف خرج من أوراق الأدوات إلى «التخصيص» (تبويبُ «اكتشف») */
}) {

  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [draftFr, setDraftFr] = useState(fr ?? "");
  const [draftSrc, setDraftSrc] = useState<ListsSource>(lsrc);
  const [draft, setDraft] = useState<ListsFilterQuery>(lf);

  const lfCount = listsFilterCount(lf);
  const count = (fr ? 1 : 0) + (lsrc !== "all" ? 1 : 0) + lfCount;
  /* 🆕 T934 — الورقةُ الجديدة تكتب محاورَها وتُسقط `fr`/`lsrc` القديمين: «النوع» و«سياقُه» يحلّان محلَّ «العالم» و«المصدر» */
  function pushLf(next: ListsFilterQuery) {
    const qs = listsFilterUrlQs(next);
    router.replace(`/news?tab=lists${qs ? `&${qs}` : ""}`, { scroll: false });
  }

  function push(nextFr: string, nextSrc: ListsSource) {
    const p = new URLSearchParams({ tab: "lists" });
    if (nextFr) p.set("fr", nextFr);
    if (nextSrc !== "all") p.set("lsrc", nextSrc);
    router.replace(`/news?${p.toString()}`, { scroll: false });
  }

  const srcLabel: Record<ListsSource, string> = {
    all: labels.all,
    curated: labels.curated,
    /* رقاقةُ الرابط المحفوظ تُسمّى «الكل» — لا فراغاً بلا اسم */
    friends: labels.all,
    community: labels.community,
  };

  /* **نفس زرّ اكتشف والمكتبة والمجتمع (D-177، طلب أحمد):** كان هنا زرٌّ
     بكلمةٍ وعدّاد — «الاختلاف في التصميم في كل موقع لازم ما يتكرّر، هذي
     هوية ولازم تكون موحّدة».
     🆕 ⚖️ **والعدّادُ عاد بلا الكلمة** (D-452، امتدادُ D-447 إلى الأسطح
     الأربعة): **`count` كان محسوباً هنا منذ اليوم الأوّل ويُلقى** —
     `active={count > 0}` تعرف الرقمَ ثم تنساه. **وهويّةٌ موحَّدة تعني
     أن يقول الزرُّ الشيءَ نفسَه في الأربعة**، لا أن يصمت في ثلاثةٍ
     ويتكلّم في واحد. */
  const filterButton = (
    <FilterIconButton
      onClick={() => {
        setDraftFr(fr ?? "");
        setDraftSrc(lsrc);
        setDraft(lf);
        setOpen(true);
      }}
      label={labels.button}
      active={count > 0}
      count={count > 0 && locale ? num(count, locale) : null}
      expanded={open}
    />
  );

  {/* المختار يظهر ويُزال من مكانه — كصفّ رقائق تبويب الأفلام */}
  const chips = count > 0 && (
    <div className="flex items-center gap-2 flex-wrap mb-2">
      {fr && (
        <button
          type="button"
          className={chipClass(true, "sm")}
          onClick={() => push("", lsrc)}
        >
          <span className="inline-flex items-center gap-1">
            {franchises.find((f) => f.slug === fr)?.label ?? fr}
            <Icon name="close" size={12} />
          </span>
        </button>
      )}
      {lsrc !== "all" && (
        <button
          type="button"
          className={chipClass(true, "sm")}
          onClick={() => push(fr ?? "", "all")}
        >
          <span className="inline-flex items-center gap-1">
            {srcLabel[lsrc]}
            <Icon name="close" size={12} />
          </span>
        </button>
      )}
    </div>
  );

  /* 🆕 T473 — **رقائقُ المصدر الثلاث ظاهرةٌ دائماً فوق الصفوف** كتطبيق «اكتشف ← القوائم» (`ListsRails`: الكل · قوائم لوبز
     · من المجتمع) — أحمد «أ». كانت هنا رقاقةُ «المختار وحده» تظهر بعد أن تختار من الورقة، فلا يعرف القارئُ أنّ المصدرَ
     يُختار أصلاً. **وعالَمٌ مختارٌ يبقى رقاقةً تُزال بجانبها** كما كان؛ والورقةُ باقيةٌ للعوالم وترتيب التبويبات */
  if (variant === "chips") {
    const isOn = (k: "all" | "curated" | "community") => (k === "all" ? lsrc === "all" || lsrc === "friends" : lsrc === k);
    return (
      <div className="flex items-end gap-2 flex-wrap mb-2">
        {/* «ت٥أ» (أحمد ٢٦ نوفمبر): المصدرُ عائلةُ المقسّم بخطٍّ أصفر — والعالَمُ المختارُ يبقى رقاقةً تُزال (زرٌّ لا فلتر) */}
        <span className={segmentedTrack}>
          {(["all", "curated", "community"] as const).map((k) => (
            <button key={k} type="button" aria-pressed={isOn(k)} className={segmentedItem(isOn(k))} onClick={() => push(fr ?? "", k)}>
              {srcLabel[k]}
            </button>
          ))}
        </span>
        {fr && (
          <button type="button" className={chipClass(true, "sm")} onClick={() => push("", lsrc)}>
            <span className="inline-flex items-center gap-1">
              {franchises.find((f) => f.slug === fr)?.label ?? fr}
              <Icon name="close" size={12} />
            </span>
          </button>
        )}
      </div>
    );
  }

  /* بلا `createPortal` هنا (D-166): `Sheet` نفسها تُرسم في `document.body`
     منذ D-159، فبوّابةٌ حول بوّابة. وهذا اللفّ من ٨ أغسطس كان **علاج
     العَرَض عند المستدعي** قبل أن يُعرف السبب — بقي بعد أن عولج السبب. */
  const sheet = open ? (
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        closeLabel={labels.close}
        labelledBy="lists-filters-title"
      >
        <SheetHeader
          id="lists-filters-title"
          title={labels.title}
          closeLabel={labels.close}
          onClose={() => setOpen(false)}
        />
        {/* حشوٌ جانبيّ كان ناقصاً: لوح الورقة بلا `px` (الترويسة وحدها
            تحمله)، فكانت المنسدلتان تلتصقان بإطار الورقة — ظهر بوضوح حين
            نزل قسمُ التبويبات تحتهما بحشوه الصحيح */}
        {lfOptions && locale ? (
          <LfSheetBody
            draft={draft}
            setDraft={setDraft}
            options={lfOptions}
            locale={locale}
            onApply={() => {
              pushLf(draft);
              setOpen(false);
            }}
          />
        ) : (
        <>
        <div className="grid grid-cols-2 gap-3 px-5 py-2">
          <SelectField
            label={labels.world}
            value={draftFr}
            onChange={setDraftFr}
            options={[{ value: "", label: labels.all }, ...franchises.map((f) => ({ value: f.slug, label: f.label }))]}
          />
          <SelectField
            label={labels.source}
            value={draftSrc}
            onChange={(v) => setDraftSrc(v as ListsSource)}
            options={[
              { value: "all", label: labels.all },
              { value: "curated", label: labels.curated },
              { value: "community", label: labels.community },
            ]}
          />
        </div>
        {/* 🆕 **«مسح الكل» بجوار «تطبيق»** (D-457، توحيدُ المرحلة ٨) —
            **نفسُ ترتيب ورقة اكتشف**: الشبحيُّ يسبق والأوّليُّ يمتدّ.
            **ويغيب حين لا شيءَ مختار** (D-044)، **ويمسح المسوّدةَ لا
            الرابط** — فالمسحُ اختيارٌ يُراجَع، **و«تطبيق» هو الذي
            يُنفّذ** (وإلا صار للورقة فعلان يكتبان الرابط). */}
        <div className="px-5 pt-2 pb-1 flex items-center gap-3">
          {locale && (draftFr || draftSrc !== "all") && (
            <Button
              variant="ghost"
              onClick={() => {
                setDraftFr("");
                setDraftSrc("all");
              }}
            >
              {getDict(locale).browseClearAll}
            </Button>
          )}
          <Button
            variant="primary"
            className="flex-1"
            onClick={() => {
              push(draftFr, draftSrc);
              setOpen(false);
            }}
          >
            {labels.apply}
          </Button>
        </div>
        </>
        )}
      </Sheet>
  ) : null;

  if (variant === "button") {
    return (
      <>
        {filterButton}
        {sheet}
      </>
    );
  }

  return (
    <div className="mb-2">
      <div className="flex items-center gap-2 flex-wrap">{filterButton}</div>
      {chips}
      {sheet}
    </div>
  );
}

/* نفس تشريح منسدل ورقة فلاتر الأفلام (D-076): عنوان فوق select أصلي
   بخط ١٦ بكسل (D-033) — مساعدٌ محلي لا عائلة تحكم ثالثة */
function SelectField({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <label className="block">
      <span className="block text-12 font-semibold text-muted mb-1">{label}</span>
      <span className="relative block">
        <select
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full appearance-none rounded-xl border border-border bg-surface px-3 py-2.5 pe-8 text-[16px] font-semibold"
        >
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <Icon
          name="chevron-down"
          size={16}
          className="pointer-events-none absolute end-2.5 top-1/2 -translate-y-1/2 text-muted"
        />
      </span>
    </label>
  );
}

/**
 * 🆕 T934 — جسمُ ورقة «تصفية القوائم» في الويب: المحاورُ نفسُها بترتيب التطبيق (اللوحة b12/b13 «أ»)، **بعائلة الرقائق** التي تستعملها
 * ورقةُ اكتشف في الويب (`chipClass` — القاعدة ٣): لا دوائرَ في الويب أصلاً، والسطرُ يقرأ كسطور ورقة الأعمال.
 */
function LfSheetBody({
  draft,
  setDraft,
  options,
  locale,
  onApply,
}: {
  draft: ListsFilterQuery;
  setDraft: (q: ListsFilterQuery) => void;
  options: ListsFilterOptions;
  locale: Locale;
  onApply: () => void;
}) {
  const t = getDict(locale);
  const set = (patch: Partial<ListsFilterQuery>) => setDraft({ ...draft, ...patch });
  const types: { id: ListsFilterType; label: string }[] = [
    { id: "curated", label: t.lfCurated },
    { id: "community", label: t.lfCommunity },
    { id: "top", label: t.lfTop },
    { id: "worlds", label: t.lfWorlds },
    { id: "awards", label: t.lfAwards },
    { id: "directors", label: t.lfDirectors },
    { id: "originals", label: t.browseNetworkGroup },
    { id: "studios", label: t.browseCompanyGroup },
  ];
  const ctx =
    draft.type === "worlds" ? { title: t.listsFilterWorld, items: options.worlds }
    : draft.type === "directors" ? { title: t.lfDirector, items: options.directors }
    : draft.type === "awards" ? { title: t.lfAward, items: options.awards }
    : draft.type === "originals" ? { title: t.lfPlatform, items: options.networks }
    : draft.type === "studios" ? { title: t.lfStudio, items: options.studios }
    : null;
  const listAxes = draft.type !== "originals" && draft.type !== "studios";
  const row = <K extends keyof ListsFilterQuery>(title: string, k: K, items: { v: ListsFilterQuery[K]; label: string }[], any = true) => (
    <div className="space-y-2">
      <div className="text-14 font-bold">{title}</div>
      <div className="flex flex-wrap gap-2">
        {any && (
          <button type="button" aria-pressed={!draft[k]} className={chipClass(!draft[k], "sm")} onClick={() => set({ [k]: null } as Partial<ListsFilterQuery>)}>
            {t.browseAll}
          </button>
        )}
        {items.map((o) => (
          <button
            key={String(o.v)}
            type="button"
            aria-pressed={draft[k] === o.v}
            className={chipClass(draft[k] === o.v, "sm")}
            onClick={() => set({ [k]: draft[k] === o.v ? null : o.v, ...(k === "type" ? { ctx: null } : {}) } as Partial<ListsFilterQuery>)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
  /* 🆕 T966 — سطرٌ يقبل أكثرَ من خيار: «الكل» تُفرغه، والضغطُ على المختار يُلغيه، واكتمالُ الخيارات يعود إلى «الكل» */
  type ManyKey = "g" | "has" | "prog" | "size";
  const manyRow = <K extends ManyKey>(title: string, k: K, items: { v: ListsFilterQuery[K][number]; label: string }[]) => {
    const cur = draft[k] as string[];
    return (
      <div className="space-y-2">
        <div className="text-14 font-bold">{title}</div>
        <div className="flex flex-wrap gap-2">
          <button type="button" aria-pressed={!cur.length} className={chipClass(!cur.length, "sm")} onClick={() => set({ [k]: [] } as Partial<ListsFilterQuery>)}>
            {t.browseAll}
          </button>
          {items.map((o) => (
            <button
              key={o.v}
              type="button"
              aria-pressed={cur.includes(o.v)}
              className={chipClass(cur.includes(o.v), "sm")}
              onClick={() => set({ [k]: lfToggleMany(cur, o.v, k === "g" ? undefined : items.map((x) => x.v)) } as Partial<ListsFilterQuery>)}
            >
              {o.label}
            </button>
          ))}
        </div>
      </div>
    );
  };
  return (
    <>
      <div className="space-y-5 px-5 py-2 max-h-[60vh] overflow-y-auto">
        {row(t.lfType, "type", types.map((x) => ({ v: x.id, label: x.label })))}
        {ctx && row(ctx.title, "ctx", ctx.items.map((x) => ({ v: x.slug, label: x.label })))}
        {listAxes && (
          <>
            {manyRow(t.browseGenreGroup, "g", options.genres.map((x) => ({ v: x.slug, label: x.label })))}
            {row(t.lfSource, "src", [{ v: "following", label: t.lfFollowing }, { v: "saved", label: t.lfSaved }])}
            {manyRow(t.lfHas, "has", [{ v: "tv", label: t.lfShows }, { v: "movie", label: t.lfMovies }, { v: "anime", label: t.lfAnime }])}
            {manyRow(t.lfProg, "prog", [{ v: "started", label: t.lfStarted }, { v: "not", label: t.lfNotStarted }, { v: "finished", label: t.lfFinished }])}
            {manyRow(t.lfSize, "size", [{ v: "s", label: t.lfSizeS }, { v: "m", label: t.lfSizeM }, { v: "l", label: t.lfSizeL }])}
            {row(t.lfSort, "sort", [{ v: "saved", label: t.lfMostSaved }, { v: "active", label: t.lfMostActive }, { v: "newest", label: t.lfNewest }, { v: "rated", label: t.lfTopRated }], false)}
          </>
        )}
      </div>
      <div className="px-5 pt-2 pb-1 flex items-center gap-3">
        {listsFilterActive(draft) && (
          <Button variant="ghost" onClick={() => setDraft(EMPTY_LISTS_FILTER)}>
            {t.browseClearAll}
          </Button>
        )}
        <Button variant="primary" className="flex-1" onClick={onApply}>
          {t.browseApply}
        </Button>
      </div>
    </>
  );
}
