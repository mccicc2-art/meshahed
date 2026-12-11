"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setContentPrefs } from "@/lib/actions";
import { getDict, type Locale } from "@/core/i18n";
import {
  ALL_LANGS,
  BROWSE_COUNTRIES,
  BROWSE_GENRES,
  browseCountryName,
  browseGenreName,
  langName,
  type BrowseGenre,
} from "@/core/browse";
import { regionFlag } from "@/core/region";
import { Icon } from "../Icon";
import { sanitizeContentPrefs, type ContentPrefs } from "@/core/contentPrefs";
import { tap } from "@/lib/haptics";
import { toast } from "@/lib/toast";
import { SettingsPickerPanel } from "./SettingsPickerPanel";
import { SettingsExpandRow } from "./SettingsExpandRow";
import { SettingsBlock } from "./SettingsBlock";
import { chipTriClass } from "../ui/controls";
import { webWords } from "../webWords";

/**
 * **تخصيصُ ما يظهر لك** (D-545، مواصفةُ أحمد المكتوبة).
 *
 * ================= أربعةُ حقولٍ ومصنعٌ واحد =================
 *
 * **الأقسامُ أربعةٌ والسلوكُ واحد**: قائمةٌ فيها بحث، ورقائقُ مختارةٌ
 * تُحذف بضغطة. **فمصنعٌ واحدٌ (`SettingsPickerPanel`) يرسم الأربعة** —
 * **ورابعُ نسخةٍ من نفس الرسم هو كيف يفترق حقلٌ عن أخيه عند أوّل
 * تعديل** (D-145/القاعدة ٦).
 *
 * ⚠️ **واللغاتُ المفضّلةُ وحدَها مرتَّبة**: **ترتيبُ المصفوفة معنًى**
 * (الأولى أعلى أولويّة)، **فلها سهما رفعٍ وخفض** — **والسحبُ الحرُّ
 * تُركَ عمداً** (تنازعُ التمرير على الجوّال — حجّةُ `ListDetail`).
 *
 * ⚠️ **ومنعُ التعارض في ثلاث طبقات** (D-177): **الواجهةُ تُخفي الخيارَ
 * من القائمة المقابلة**، **والفعلُ يُنقّي قبل الكتابة**، **والقاعدةُ
 * ترفض الصفَّ بقيدٍ** (الهجرة ١٢٦). **حارسٌ على طرفٍ واحد ليس حارساً.**
 *
 * ================= 🆕 والأوراقُ صارت توسّعاً في المكان (D-590) =================
 *
 * **طلبُ أحمد بلقطتين**: صحٌّ على «حجم الواجهة» المتوسّع في مكانه،
 * وشطبٌ على ورقة «أظهر لي أقلّ» — **«كل الإعدادات خلّها مثل كذا: تضغط
 * وتنزل مكانها».**
 *
 * ⚖️ **وهو نقضٌ لشطر قاعدة D-569 بحكمه** («المتعدّدُ الذي يُبحث فيه
 * يبقى ورقةً») — **والصفوفُ الأربعةُ الآن تفتح لوحَها تحتها**:
 * الصفُّ فوق خياراته، **وقيمتُه في طرفه تتبدّل تحت عينك مع كلِّ
 * ضغطة** — وهو ما كانت الورقةُ تحجبه.
 *
 * ⚠️ **وسقوطُ المسوّدة لا يُسقط حجّتَها**: «عشرُ ضغطاتٍ عشرُ كتاباتٍ
 * إلى الخادم» (D-555) **ما زالت صحيحة** — **فالكتابةُ مؤجَّلةٌ لا
 * فوريّة**: كلُّ ضغطةٍ تُحدِّث الشاشةَ في لحظتها، **والخادمُ يُكتب
 * مرّةً واحدةً بعد سكونٍ قصير** (والطيُّ والمغادرةُ يدفعانها فوراً).
 * **فعينُ أحمد ترى كلَّ ضغطة، والخادمُ يرى حصيلتَها.**
 */

/** سكونُ الكتابة — ضغطاتٌ متتابعةٌ تُجمع في كتابةٍ واحدة */
const COMMIT_QUIET_MS = 800;

export function ContentPrefsSection({
  locale,
  initial,
  signedIn,
  layout = "row",
}: {
  locale: Locale;
  initial: ContentPrefs;
  signedIn: boolean;
  /** 🆕 R261 — `block` على الحاسوب: قائمةٌ واحدةٌ للأنواع وأخرى للّغات برقائقَ بثلاث حالات (اختيارُ أحمد «ب») */
  layout?: "row" | "block";
}) {
  const t = getDict(locale);
  const loc = locale === "en" ? "en" : "ar";
  const router = useRouter();
  const [prefs, setPrefs] = useState<ContentPrefs>(initial);
  const [, start] = useTransition();
  /** أيُّ لوحٍ مفتوح — **واحدٌ لا أربعة**، والفتحُ يطوي أخاه */
  const [open, setOpen] = useState<PanelKey | null>(null);

  /* ===== الكتابةُ المؤجَّلة — انظر رأسَ الملفّ =====
     `latest` ما تراه العين، و`saved` ما أكّده الخادم — **والفشلُ يعيد
     الشاشةَ إلى المؤكَّد** لا إلى ما قبل الضغطة الأخيرة وحدَها. */
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef<ContentPrefs>(initial);
  const saved = useRef<ContentPrefs>(initial);

  function flush() {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    const next = latest.current;
    if (next === saved.current) return;
    start(async () => {
      try {
        await setContentPrefs(next);
        saved.current = next;
        router.refresh();
      } catch {
        latest.current = saved.current;
        setPrefs(saved.current);
        toast(t.errSaveShort, { tone: "error" });
      }
    });
  }

  function commit(next: ContentPrefs) {
    const clean = sanitizeContentPrefs(next);
    setPrefs(clean);
    latest.current = clean;
    tap(6);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, COMMIT_QUIET_MS);
  }

  /* مغادرةُ الصفحة قبل السكون — تُدفع الكتابةُ المعلَّقة، ولو بلا
     انتظارِ ردٍّ: أفضلُ جهدٍ خيرٌ من ضياعِ الاختيار. */
  useEffect(() => {
    return () => {
      if (timer.current) {
        clearTimeout(timer.current);
        if (latest.current !== saved.current) {
          void setContentPrefs(latest.current).catch(() => {});
        }
      }
    };
  }, []);

  function togglePanel(key: PanelKey) {
    /* الطيُّ أو الانتقالُ للوحٍ آخر يدفع المعلَّق — فلا كتابةَ تتأخّر
       أكثرَ من عمرِ اللوح الذي وُلدت فيه */
    flush();
    setOpen((v) => (v === key ? null : key));
  }

  /** **رقمُ المفهوم القانونيّ** — أوّلُ أرقامه، وبه يُخزَّن (D-545) */
  const idOf = (g: BrowseGenre) => (g.movie[0] ?? g.tv[0])!;
  const nameOf = (id: number) => {
    const g = BROWSE_GENRES.find((x) => (x.movie[0] ?? x.tv[0]) === id)
      ?? BROWSE_GENRES.find((x) => x.movie.includes(id) || x.tv.includes(id));
    return g ? browseGenreName(g, loc) : String(id);
  };

  /** **الاختيارُ يطرد المقابل** — فلا يصل تعارضٌ إلى القاعدة أصلاً */
  function applyNums(list: "genres" | "unwantedGenres", ids: number[]) {
    const other = list === "genres" ? "unwantedGenres" : "genres";
    commit({
      ...prefs,
      [list]: ids,
      [other]: prefs[other].filter((x) => !ids.includes(x)),
    } as ContentPrefs);
  }

  function applyLangs(list: "languages" | "excludedLanguages", codes: string[]) {
    const other = list === "languages" ? "excludedLanguages" : "languages";
    commit({
      ...prefs,
      [list]: codes,
      [other]: prefs[other].filter((x) => !codes.includes(x)),
    } as ContentPrefs);
  }

  /** 🆕 T928 — والبلدُ كاللغة: الاختيارُ يطرد المقابل */
  function applyCountries(list: "countries" | "excludedCountries", codes: string[]) {
    const other = list === "countries" ? "excludedCountries" : "countries";
    commit({ ...prefs, [list]: codes, [other]: prefs[other].filter((x) => !codes.includes(x)) } as ContentPrefs);
  }
  const countryName = (code: string) => {
    const c = BROWSE_COUNTRIES.find((x) => x.code === code);
    return c ? browseCountryName(c, loc) : code;
  };
  const countryOptions = (exclude: string[]) =>
    BROWSE_COUNTRIES.filter((c) => !exclude.includes(c.code)).map((c) => ({ key: c.code, label: `${regionFlag(c.code)}  ${browseCountryName(c, loc)}` }));

  /** كلُّ الأنواع — **والمقابلُ مطروحٌ فلا يُعرض خيارٌ يصنع تعارضاً** */
  const genreOptions = (exclude: number[]) =>
    BROWSE_GENRES.map((g) => ({ key: String(idOf(g)), label: browseGenreName(g, loc), id: idOf(g) }))
      .filter((o) => !exclude.includes(o.id))
      .map(({ key, label }) => ({ key, label }));

  const langOptions = (exclude: string[]) =>
    ALL_LANGS.filter((l) => !exclude.includes(l.code)).map((l) => ({
      key: l.code,
      label: langName(l.code, loc),
    }));

  const panelLabels = {
    selected: t.cpSelected,
    clear: t.cpClear,
    all: t.cpAllCategories,
    empty: t.cpNothing,
    noMatch: t.cpNoMatch,
    remove: t.cpRemoveAria,
    add: t.cpAddAria,
    moveUp: (name: string) => `${t.cpLangUp} — ${name}`,
    moveDown: (name: string) => `${t.cpLangDown} — ${name}`,
  };

  const short = (items: string[]) => {
    if (items.length === 0) return t.cpNone;
    if (items.length === 1) return items[0];
    return `${items[0]} · +${items.length - 1}`;
  };

  /* 🆕 R261 — **رقاقةٌ تدور: عادي ← أكثر ← أقلّ ← عادي** (تفضيلاتُ المحتوى على الحاسوب، «ب»). **القائمتان في الحساب كما هما**
     (`genres`/`unwantedGenres` و`languages`/`excludedLanguages`) والدورانُ ينقل العنصرَ بينهما — فما يُحفظ هنا يقرؤه الجوّالُ
     بقائمتيه بلا ترجمة، و`commit` نفسُه بتأجيله وتراجعه. ⚠️ ترتيبُ اللغات المفضّلة هنا ترتيبُ اختيارها؛ تغييرُه بالسحب في الجوّال */
  function cycle<K extends "genres" | "languages" | "countries", V extends ContentPrefs[K][number]>(
    more: K,
    less: K extends "genres" ? "unwantedGenres" : K extends "languages" ? "excludedLanguages" : "excludedCountries",
    v: V,
  ) {
    const inMore = (prefs[more] as V[]).includes(v);
    const inLess = (prefs[less] as V[]).includes(v);
    const moreNext = inMore ? (prefs[more] as V[]).filter((x) => x !== v) : inLess ? (prefs[more] as V[]) : [...(prefs[more] as V[]), v];
    const lessNext = inMore ? [...(prefs[less] as V[]), v] : (prefs[less] as V[]).filter((x) => x !== v);
    commit({ ...prefs, [more]: moreNext, [less]: lessNext } as ContentPrefs);
  }

  if (layout === "block") {
    const w = webWords(locale);
    const legend = (
      <div className="-mt-1 mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-12 text-muted">
        <span>{w.cpTriHint}</span>
        <span className="ms-auto inline-flex items-center gap-1.5">
          <i aria-hidden className="h-2.5 w-2.5 rounded-full bg-accent" />
          {w.cpMore}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i aria-hidden className="h-2.5 w-2.5 rounded-full bg-[color:var(--error)]" />
          {w.cpLess}
        </span>
      </div>
    );
    const stateWord = (st: "more" | "less" | null) => (st === "more" ? w.cpMore : st === "less" ? w.cpLess : "");
    return (
      <>
        <SettingsBlock icon="sparkle-star" title={t.cpTaste}>
          {legend}
          <div className="flex flex-wrap gap-2">
            {BROWSE_GENRES.map((g) => {
              const id = idOf(g);
              const st = prefs.genres.includes(id) ? "more" : prefs.unwantedGenres.includes(id) ? "less" : null;
              const name = browseGenreName(g, loc);
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => cycle("genres", "unwantedGenres", id)}
                  aria-label={st ? `${name} — ${stateWord(st)}` : name}
                  className={chipTriClass(st)}
                >
                  {name}
                </button>
              );
            })}
          </div>
        </SettingsBlock>
        <SettingsBlock icon="compass" title={t.cpLangsTitle}>
          {legend}
          <div className="flex flex-wrap gap-2">
            {ALL_LANGS.map((l) => {
              const st = prefs.languages.includes(l.code) ? "more" : prefs.excludedLanguages.includes(l.code) ? "less" : null;
              const name = langName(l.code, loc);
              return (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => cycle("languages", "excludedLanguages", l.code)}
                  aria-label={st ? `${name} — ${stateWord(st)}` : name}
                  className={chipTriClass(st)}
                >
                  {name}
                </button>
              );
            })}
          </div>
        </SettingsBlock>
        {/* 🆕 T928 — البلدُ بالرقاقة ذاتِ الحالات الثلاث نفسِها */}
        <SettingsBlock icon="globe" title={t.cpCountryRow}>
          {legend}
          <div className="flex flex-wrap gap-2">
            {BROWSE_COUNTRIES.map((c) => {
              const st = prefs.countries.includes(c.code) ? "more" : prefs.excludedCountries.includes(c.code) ? "less" : null;
              const name = browseCountryName(c, loc);
              return (
                <button
                  key={c.code}
                  type="button"
                  onClick={() => cycle("countries", "excludedCountries", c.code)}
                  aria-label={st ? `${name} — ${stateWord(st)}` : name}
                  className={chipTriClass(st)}
                >
                  {regionFlag(c.code)} {name}
                </button>
              );
            })}
          </div>
        </SettingsBlock>
        {!signedIn && <p className="px-1 text-12 text-muted leading-relaxed">{t.cpGuestNote}</p>}
      </>
    );
  }

  /* 🆕 T928 (أحمد ١١ ديسمبر «س٥٤ أ»): «اعرض أكثر من» أوّلاً برأسٍ أخضر و«اعرض أقل من» تحته برأسٍ محايد — وفي كلٍّ منهما
     الأنواعُ والبلدُ واللغة. الصفوفُ نفسُها (`SettingsExpandRow` ولوحُ الاختيار)؛ تغيّر الترتيبُ لا العائلة */
  const row = (key: PanelKey, icon: "sparkle-star" | "globe" | "compass", title: string, value: string, panel: React.ReactNode) => (
    <SettingsExpandRow icon={icon} title={title} value={value} open={open === key} onToggle={() => togglePanel(key)}>
      {panel}
    </SettingsExpandRow>
  );
  return (
    <>
      <PrefCard tone="more" title={t.cpShowMore} hint={t.cpMoreHint}>
        {row("genres", "sparkle-star", t.cpGenresRow, short(prefs.genres.map(nameOf)),
          <SettingsPickerPanel options={genreOptions(prefs.unwantedGenres)} value={prefs.genres.map(String)} onChange={(next) => applyNums("genres", next.map(Number))} labels={{ ...panelLabels, search: t.cpSearchGenres }} />)}
        {row("countries", "globe", t.cpCountryRow, short(prefs.countries.map(countryName)),
          <SettingsPickerPanel options={countryOptions(prefs.excludedCountries)} value={prefs.countries} onChange={(next) => applyCountries("countries", next)} labels={{ ...panelLabels, search: t.cpPickCountry }} />)}
        {row("languages", "compass", t.cpLangRow, short(prefs.languages.map((code) => langName(code, loc))),
          <SettingsPickerPanel options={langOptions(prefs.excludedLanguages)} value={prefs.languages} ordered onChange={(next) => applyLangs("languages", next)} labels={{ ...panelLabels, search: t.cpSearchLangs }} />)}
      </PrefCard>

      <PrefCard tone="less" title={t.cpShowLess} hint={t.cpLessHint}>
        {row("unwantedGenres", "sparkle-star", t.cpGenresRow, short(prefs.unwantedGenres.map(nameOf)),
          <SettingsPickerPanel options={genreOptions(prefs.genres)} value={prefs.unwantedGenres.map(String)} onChange={(next) => applyNums("unwantedGenres", next.map(Number))} labels={{ ...panelLabels, search: t.cpSearchGenres }} />)}
        {row("excludedCountries", "globe", t.cpCountryRow, short(prefs.excludedCountries.map(countryName)),
          <SettingsPickerPanel options={countryOptions(prefs.countries)} value={prefs.excludedCountries} onChange={(next) => applyCountries("excludedCountries", next)} labels={{ ...panelLabels, search: t.cpPickCountry }} />)}
        {row("excludedLanguages", "compass", t.cpLangRow, short(prefs.excludedLanguages.map((code) => langName(code, loc))),
          <div>
            <p className="px-4 pt-2 text-12 text-muted">{t.cpLangHiddenHint}</p>
            <SettingsPickerPanel options={langOptions(prefs.languages)} value={prefs.excludedLanguages} onChange={(next) => applyLangs("excludedLanguages", next)} labels={{ ...panelLabels, search: t.cpSearchLangs }} />
          </div>)}
      </PrefCard>

      {!signedIn && (
        <p className="px-1 text-12 text-muted leading-relaxed">{t.cpGuestNote}</p>
      )}
    </>
  );
}

type PanelKey = "genres" | "unwantedGenres" | "languages" | "excludedLanguages" | "countries" | "excludedCountries";

/** 🆕 T928 — قسمُ «أكثر» أو «أقل»: بطاقةُ المجموعة نفسُها برأسٍ داخلها — الأخضرُ لونُ النجاح الواحد للأكثر، والمحايدُ للأقلّ */
function PrefCard({ tone, title, hint, children }: { tone: "more" | "less"; title: string; hint: string; children: React.ReactNode }) {
  const more = tone === "more";
  return (
    <section className={`rounded-xl bg-surface overflow-hidden border ${more ? "border-[color:var(--success)]/35" : "border-[color:var(--divider)]"}`}>
      <div className={`flex items-center gap-2 px-4 py-3 ${more ? "bg-[color:var(--success)]/10" : "bg-surface-2"}`}>
        <Icon name={more ? "plus" : "minus"} size={16} className={more ? "text-[color:var(--success)]" : "text-muted"} />
        <div className="min-w-0">
          <h2 className={`text-15 font-extrabold ${more ? "text-[color:var(--success)]" : "text-foreground"}`}>{title}</h2>
          <p className="text-12 text-muted">{hint}</p>
        </div>
      </div>
      <div className="divide-y divide-[color:var(--divider)] border-t border-[color:var(--divider)]">{children}</div>
    </section>
  );
}

/**
 * **إعادةُ ضبط كل التفضيلات** — **في القاع، وسطاً، بالأحمر** (تصميمُ
 * أحمد). **وخارج البطاقات عمداً**: فعلٌ يهدم ما فوقه كلَّه **لا يجلس
 * داخل إحدى الكتل التي يهدمها.**
 */
export function ContentPrefsReset({
  locale,
  onDone,
}: {
  locale: Locale;
  onDone?: () => void;
}) {
  const t = getDict(locale);
  const router = useRouter();
  const [, start] = useTransition();

  return (
    <button
      type="button"
      onClick={() => {
        tap(10);
        start(async () => {
          try {
            await setContentPrefs({
              genres: [],
              unwantedGenres: [],
              languages: [],
              excludedLanguages: [],
              countries: [],
              excludedCountries: [],
            });
            toast(t.cpResetDone, { tone: "success" });
            onDone?.();
            router.refresh();
          } catch {
            toast(t.errSaveShort, { tone: "error" });
          }
        });
      }}
      className="w-full min-h-14 text-14 font-semibold text-[color:var(--error)] hover:brightness-110 transition active:scale-[0.99]"
    >
      {t.cpResetAll}
    </button>
  );
}
