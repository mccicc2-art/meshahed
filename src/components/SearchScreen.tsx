"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { getDict, type Locale } from "@/core/i18n";
import { aiStorySearch, storyTrialsLeft } from "@/lib/actions";
import { flashError } from "@/lib/toast";
import { tap } from "@/lib/haptics";
import { SEARCH_FOCUS_EVENT } from "@/lib/searchFocus";
import { chipRow, segmentedItem, segmentedTrack, segmentedTrackFull } from "./ui/controls";
import { Icon, type IconName } from "./Icon";
import { OneTimeHint } from "./OneTimeHint";
import { PersonName } from "./PersonRow";
import { PosterCard } from "./PosterCard";
import { SettingsHeader } from "./settings/SettingsHeader";
import { buttonClass } from "./ui/Button";
import { STORY_DAILY_FREE } from "@/core/storyQuota";
import type {
  SearchArtist,
  SearchArtistWorks,
  SearchList,
  SearchTalk,
  SearchPayload,
  SearchScope,
  SearchTitle,
  SearchTrendingItem,
  SearchTrendingPayload,
} from "@/core/searchTypes";

/**
 * **صفحةُ البحث — سطحٌ واحدٌ لكلِّ ما يُبحث عنه في Loopz** (D-534،
 * تصميمُ أحمد بلقطةٍ في ٢٢ أغسطس).
 *
 * ================= ولماذا صفحةٌ بعد أن كانت ورقة =================
 *
 * **كان البحثُ ورقةً تنبثق من الشريط السفليّ** بحجّةٍ مكتوبة: «البحثُ
 * فعلٌ لا وجهة» — **وكانت صحيحةً يومَ كان البحثُ صفّاً واحداً من
 * الأعمال.** **وقد صار أربعةَ أنواعٍ ووضعَ وصفٍ وأقساماً لكلٍّ منها
 * «عرض الكل»** — **وورقةٌ تعلو نصفَ الشاشة لا تحمل هذا**، فتصير كلُّ
 * نتيجةٍ سطراً في نافذةٍ ضيّقة. **والفعلُ حين يكبر يصير وجهة.**
 *
 * ⚖️ **وهذا نقضٌ مسجَّلٌ لقرار الورقة** — **والورقةُ لم تُحذف**: بقيت
 * لالتقاط عملٍ إلى قائمة (`onPick`)، **وذاك سؤالٌ آخر** (تختار ولا
 * تنتقل)، **ولا يصحّ فيه أن تغادر الصفحة التي تبني فيها القائمة.**
 *
 * **والرجوعُ يعيدك إلى حيث كنت** (`SettingsHeader` → `router.back()`)،
 * **ولهذا يُكتب النصُّ في الرابط بـ`replaceState` لا `pushState`**
 * (D-521): **حرفٌ واحدٌ لكلِّ ضغطةِ زرٍّ في التاريخ يجعل زرَّ الرجوع
 * يمسح ما كتبتَه حرفاً حرفاً** بدل أن يخرجك.
 *
 * ================= وخمسُ رقائقَ لا خمسُ صفحات =================
 *
 * **«الكل» ليست تجميعاً لأربع قوائم، هي القائمة** (D-398 بحرفها):
 * ثلاثةُ صفوفٍ لكلِّ قسمٍ ثم «عرض الكل» يقصر الشاشةَ على قسمه.
 * **والرقاقةُ مرشِّحٌ فوق قائمةٍ قائمة** — وهو تعريفُ عائلة `chip` في
 * `ui/controls`، **والمقسَّمُ عمودٌ ثانٍ فلا يُستعمل هنا.**
 *
 * **والبحثُ بالوصف بابٌ لا رقاقة**: يقلب الشاشةَ إلى حقلٍ آخر وزرِّ
 * تشغيل — **ورقاقةٌ بين أنواعٍ تعِد بترشيحٍ لا بوضعٍ ثانٍ.**
 */

/** حرفان — حدُّ `/api/search` نفسُه، فلا يُطلب ما يُردّ فارغاً */
const MIN = 2;

/* 🆕 T621 (س٧٤ «أ») — «نقاشات» سادسةً، كالتطبيق */
const SCOPES: SearchScope[] = ["all", "titles", "artists", "members", "lists", "talk"];

export function SearchScreen({
  locale,
  initialQ = "",
  initialScope = "all",
  trending = [],
  lib,
}: {
  locale: Locale;
  /** 🆕 R265 — مفاتيحُ مكتبتك (`tv-123`) لزرّ «+» وعلامة «شاهدته» على بوسترات الحاسوب — `undefined` للزائر فلا زرّ */
  lib?: { added: string[]; watched: string[] };
  /** نصُّ رابطٍ عميق (`?q=`) — والصفحةُ تُفتح به مكتوباً ومبحوثاً */
  initialQ?: string;
  initialScope?: SearchScope;
  /** 🆕 «رائج اليوم» — عشرةٌ من الخادم، تُرسم قبل أن يُكتب حرف وتغيب عند الحرف الثاني */
  trending?: SearchTrendingItem[];
}) {
  const t = getDict(locale);
  const libSets = useMemo(() => (lib ? { added: new Set<string>(lib.added), watched: new Set<string>(lib.watched) } : null), [lib]);
  const [q, setQ] = useState(initialQ);
  const [scope, setScope] = useState<SearchScope>(initialScope);
  const [data, setData] = useState<SearchPayload | null>(null);
  const [loading, setLoading] = useState(false);
  /** وضعُ الوصف — شاشةٌ ثانيةٌ لا رقاقةٌ سادسة */
  const [desc, setDesc] = useState(false);
  const [descText, setDescText] = useState("");
  const [descItems, setDescItems] = useState<DescHit[] | null>(null);
  /* 🆕 D-1259 — النتائجُ من المسار البديل (بلا نموذج) تُسمّى فوقها */
  const [descFallback, setDescFallback] = useState(false);
  const [descPending, startDesc] = useTransition();
  /* 🆕 T540 — **الباقي اليوم من البحث بالوصف** (خمسٌ للمجانيّ): `null` بلا حدّ (Plus)، و`undefined` لم يُعرف بعد. يُقرأ عند فتح
     وضع الوصف ويُحدَّث من جواب كلِّ بحث — السطرُ تحت الحقل كما في التطبيق («لازم يظهر له ان عنده حد») */
  const [descLeft, setDescLeft] = useState<number | null | undefined>(undefined);
  useEffect(() => {
    if (!desc) return;
    let live = true;
    storyTrialsLeft()
      .then((n) => live && setDescLeft(n))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [desc]);
  const inputRef = useRef<HTMLInputElement>(null);
  /* 🆕 D-1442 — ما تحت رقاقات «فنانون/أعضاء/قوائم» قبل الكتابة: يُطلب مرّةً لكلِّ رقاقةٍ حين تُختار ويُحفظ للجلسة */
  const [scoped, setScoped] = useState<Partial<Record<SearchScope, SearchTrendingPayload>>>({});

  /* ⚖️ 🆕 **لا لوحةَ مفاتيحٍ عند الدخول** (D-1250، قرارُ أحمد ٣ أكتوبر ٢٠٢٦: «بلا لوحة في الويب أيضاً» —
     ينقض «من فتح البحث جاء ليكتب» وتركيزَ D-711 الفوريّ). الصفحةُ تُفتح اليومَ على «رائج اليوم»،
     واللوحةُ كانت تغطّيها. **الحقلُ يُركَّز بلمسه، أو بضغطةٍ ثانيةٍ على «بحث» في الشريط السفليّ**
     (`SEARCH_FOCUS_EVENT` — يُطلَق داخل `click` فيقع التركيزُ داخل الإيماءة ويفتح iOS لوحتَه).

     **وسطحُ المكتب باقٍ على تركيزه**: لا لوحةَ هناك تغطّي شيئاً، ومن فتح الصفحةَ بفأرٍ يكتب فوراً —
     والحارسُ نوعُ المؤشّر (`hover` + `fine`) لا عرضُ الشاشة. */
  useEffect(() => {
    if (initialQ) return;
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    inputRef.current?.focus({ preventScroll: true });
  }, [initialQ]);
  useEffect(() => {
    const onFocus = () => inputRef.current?.focus({ preventScroll: true });
    window.addEventListener(SEARCH_FOCUS_EVENT, onFocus);
    return () => window.removeEventListener(SEARCH_FOCUS_EVENT, onFocus);
  }, []);

  /* **والتفريغُ عند الكتابة لا في جسد المؤثّر** (D-434، وسابقةُ
     `SearchBox`): ضبطُ الحالة داخل المؤثّر يُطلق تصييراً متتالياً. */
  function changeQ(value: string) {
    setQ(value);
    if (value.trim().length < MIN) {
      setData(null);
      setLoading(false);
    }
  }

  /* **نداءٌ واحدٌ للأنواع الأربعة** — والنطاقُ في اعتماديّاته: تبديلُ
     الرقاقة يعيد السؤالَ بسقفٍ أوسع، **ونتائجُ «الكل» تحت رقاقةٍ صارت
     تعني شيئاً آخر تكذب على القارئ.** */
  useEffect(() => {
    if (desc) return;
    const term = q.trim();
    if (term.length < MIN) return;
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/search?q=${encodeURIComponent(term)}&type=${scope}&works=1`,
          { signal: ctrl.signal },
        );
        setData((await res.json()) as SearchPayload);
      } catch {
        /* أُلغي الطلب أو فشل — تُتجاهل بصمت كسائر البحث الحيّ */
      } finally {
        setLoading(false);
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [q, scope, desc]);

  /* **والعنوانُ يصف حالةً محلّيّة، فيُكتب بـHistory API لا بتنقّل**
     (D-521) — **ولا رحلةَ خادمٍ لحرفٍ يُكتب.** */
  useEffect(() => {
    const term = q.trim();
    const sp = new URLSearchParams();
    if (term) sp.set("q", term);
    if (scope !== "all") sp.set("type", scope);
    const qs = sp.toString();
    window.history.replaceState(null, "", qs ? `/search?${qs}` : "/search");
  }, [q, scope]);

  function runDesc() {
    const text = descText.trim();
    if (text.length < 8) return;
    tap([12, 30]);
    startDesc(async () => {
      try {
        const res = await aiStorySearch(text);
        if (res.left !== undefined) setDescLeft(res.left);
        if (!res.ok) {
          /* 🆕 بوّابةُ بلس (قُلبت ١٠ نوفمبر، هجرة ٢٤٣): الويبُ لا يبيع — يدلّ على التطبيق. **ولا «لم أجد» تحتها**:
             القائمةُ الفارغةُ تقول «لا مطابقة» والتنبيهُ يقول «اشترك»، فتُترك القائمةُ كما قبل البحث */
          setDescItems(res.reason === "plus" ? null : []);
          setDescFallback(false);
          if (res.reason === "plus") flashError(t.aiSearchPlus(STORY_DAILY_FREE)); // T540 — الحدُّ اليوميّ لا «اشترك»
          return;
        }
        setDescFallback(!!res.fallback);
        setDescItems(
          res.results.map((r) => ({
            id: r.id,
            mediaType: r.kind === "tv" ? "tv" : "movie",
            title: r.title,
            titleSecondary: r.titleSecondary,
            year: r.year ?? null,
            poster: r.poster,
            reason: r.reason,
          })),
        );
      } catch (e) {
        flashError((e as Error).message);
      }
    });
  }

  const term = q.trim();
  const short = term.length < MIN;
  const pre = scope === "artists" || scope === "members" || scope === "lists" || scope === "talk" ? scope : null;
  const preData = pre ? scoped[pre] : undefined;
  const want = short && pre && !preData ? pre : null;
  useEffect(() => {
    if (!want) return;
    const ctrl = new AbortController();
    fetch(`/api/v1/search/trending?scope=${want}`, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { data?: SearchTrendingPayload } | null) => {
        const d = j?.data;
        if (d) setScoped((m) => ({ ...m, [want]: d }));
      })
      .catch(() => {});
    return () => ctrl.abort();
  }, [want]);
  const nothing =
    !!data &&
    !data.titles.length &&
    !data.artists.length &&
    !data.members.length &&
    !data.lists.length &&
    !data.talk?.length;
  /* 🆕 D-1309 (طلبُ خالد بلقطة، ٦ أكتوبر: «اذا ما جات نتائج يجيه جرب البحث بالوصف مع ضغط يودي عليه»): الفراغُ كان
     طريقاً مسدوداً والبابُ الآخر نجمةٌ بلا كلمة. عند «لا نتائج»: النجمةُ تُحاط وتحتها تلميحٌ يسمّيها، وتحت الفراغ سطرٌ
     ينتهي برابط — والثلاثةُ تفتح وضعَ الوصف **حاملةً ما كُتب** (لا يُعاد كتابتُه) ولا تشغّل البحثَ: كلمتان اسمٌ لا
     وصف، وصاحبُهما يزيد عليهما ثمّ يضغط. التلميحُ يغيب بعد خمس ثوانٍ (يغطّي آخرَ الرقاقات) والإطارُ والرابطُ باقيان. */
  const empty = !short && nothing && !(loading && !data);
  /* 🆕 T929 — أعمالُ الفنان الذي كُتب اسمُه (تصميم «ب») — «الكل» وحدَها */
  const works = scope === "all" ? data?.artistWorks : undefined;
  const female = !!data?.artists[0]?.female;
  const [tipFor, setTipFor] = useState<string | null>(null);
  const tip = empty && tipFor !== term;
  useEffect(() => {
    if (!tip) return;
    const id = window.setTimeout(() => setTipFor(term), 5000);
    return () => window.clearTimeout(id);
  }, [tip, term]);
  const openDesc = () => {
    tap(8);
    if (empty && !descText.trim()) setDescText(term.slice(0, 600));
    setDesc(true);
  };

  return (
    <div>
      <SettingsHeader title={t.navSearch} fallbackHref="/" />

      {desc ? (
        /* ================= وضعُ الوصف ================= */
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => setDesc(false)}
            className="inline-flex items-center gap-1 text-12 font-semibold text-muted hover:text-foreground transition"
          >
            <Icon name="chevron-down" size={14} className="rotate-90 rtl:-rotate-90" />
            {t.aiSearchBack}
          </button>

          <textarea
            value={descText}
            onChange={(e) => setDescText(e.target.value.slice(0, 600))}
            placeholder={t.aiSearchPlaceholder}
            aria-label={t.aiSearchPlaceholder}
            rows={3}
            /* ١٦ بكسلاً: أصغرُ منها يكبّر سفاري الصفحةَ عند التركيز */
            className="no-focus-ring w-full rounded-xl bg-surface-2 border border-border px-4 py-3 text-base outline-none transition resize-none"
          />
          <button
            type="button"
            onClick={runDesc}
            disabled={descPending || descText.trim().length < 8}
            className={buttonClass({ variant: "primary", size: "md", className: "w-full" })}
          >
            {descPending ? t.peopleSearching : t.aiSearchRun}
          </button>
          {typeof descLeft === "number" ? (
            <p className="text-12 text-muted">
              {descLeft >= STORY_DAILY_FREE
                ? `${t.aiSearchDailyAll(STORY_DAILY_FREE)} — ${t.aiSearchCountsOnResults}`
                : descLeft > 0
                  ? t.aiSearchDailyLeft(descLeft, STORY_DAILY_FREE)
                  : t.aiSearchPlus(STORY_DAILY_FREE)}
            </p>
          ) : null}

          <div className="divide-y divide-[color:var(--divider)]">
            {descPending ? (
              <p className="text-sm text-muted text-center py-8">{t.peopleSearching}</p>
            ) : descItems === null ? (
              <p className="text-xs text-muted text-center py-8">{t.aiSearchHint}</p>
            ) : descItems.length === 0 ? (
              <p className="text-sm text-muted text-center py-8">{t.aiSearchEmpty}</p>
            ) : (
              <>
                {descFallback && <p className="text-xs text-muted py-2">{t.aiSearchFallback}</p>}
                {descItems.map((r) => (
                  <TitleRow key={`${r.mediaType}-${r.id}`} r={r} t={t} note={r.reason} />
                ))}
              </>
            )}
          </div>
        </div>
      ) : (
        /* ================= البحثُ بالاسم ================= */
        <div className="space-y-4">
          {/* ⚖️ 🆕 D-1252 — **بابُ «بحث بالوصف» صار زرّاً بجانب الحقل** (أحمد: «أحسّه ماخذ مساحة كبيرة»، اختار
              «ب» من صورتين). كان بطاقةً بسطرين تحت الرقاقات تأخذ صفّاً كاملاً من «رائج اليوم». الوصفُ طريقةٌ
              ثانيةٌ للبحث فمكانُها بجانب حقله؛ **وما زال باباً لا رقاقة** (D-534: رقاقةٌ بين أنواعٍ تعِد بترشيح).
              ⚠️ **الثمن**: نجمةٌ بلا كلمة — اسمُها في `aria-label`/`title`، وتلميحُ المرّة الواحدة تحتها
              (D-1259، بعد تفعيل مفتاح Gemini). */}
          <form onSubmit={(e) => e.preventDefault()} className="flex items-stretch gap-2">
            <div className="relative flex-1 min-w-0">
              <span className="absolute inset-y-0 start-3.5 grid place-items-center text-muted pointer-events-none">
                <Icon name="search" size={18} />
              </span>
              <input
                ref={inputRef}
                value={q}
                onChange={(e) => changeQ(e.target.value)}
                /* 🆕 ١٩ نوفمبر — النصُّ يتبع الرقاقة كالتطبيق (أحمد: «ابحث عن تايتل ارتيست ممبر» ثمّ «ف الويب ايضا») */
                placeholder={phOf(scope, t)}
                aria-label={phOf(scope, t)}
                type="search"
                enterKeyHint="search"
                autoComplete="off"
                /* 🆕 **ولا حدَّ ذهبيّاً عند التركيز** (D-539، بلاغُ أحمد):
                  **حلقةُ المتصفّح وحدُّ الحقل كانا ذهبيَّين معاً** —
                  **إطارٌ داخل إطار** — **والحقلُ يُركَّز برمجيّاً عند
                  فتح الصفحة فيومضان بلا أن يلمس أحد.** **والمؤشّرُ
                  النابضُ يقول ما كانا يقولانه.** */
                className="no-focus-ring w-full rounded-xl bg-surface-2 border border-border ps-10 pe-11 py-3 text-base outline-none transition"
              />
              {/* **والمسحُ لا يُرسم على حقلٍ فارغ** (D-222) — وهدفُ اللمس
                  ٤٤ وإن كان الرمزُ ١٨ (D-033/D-168). */}
              {!!q && (
                <button
                  type="button"
                  onClick={() => {
                    changeQ("");
                    inputRef.current?.focus();
                  }}
                  aria-label={t.searchClear}
                  className="absolute inset-y-0 end-0 w-11 grid place-items-center text-muted hover:text-foreground transition"
                >
                  <Icon name="close" size={18} />
                </button>
              )}
            </div>
            <div className="relative shrink-0 flex">
              <button
                type="button"
                onClick={openDesc}
                aria-label={t.searchByDesc}
                title={t.searchByDesc}
                className={`w-12 grid place-items-center rounded-xl border bg-surface-2 text-accent transition ${
                  empty ? "border-accent ring-4 ring-accent/20" : "border-border hover:border-accent/50"
                }`}
              >
                <Icon name="sparkles" size={18} />
              </button>
              {tip ? (
                <button
                  type="button"
                  onClick={openDesc}
                  className="absolute end-0 top-[calc(100%+10px)] z-20 whitespace-nowrap rounded-xl bg-accent px-3.5 py-2 text-12 font-bold text-[color:var(--on-accent)] shadow-lg"
                >
                  <span aria-hidden className="absolute -top-1 end-[18px] h-2.5 w-2.5 rotate-45 bg-accent" />
                  {t.searchTryDesc}
                </button>
              ) : null}
            </div>
          </form>

          {/* 🆕 D-1259 — **تلميحُ المرّة الواحدة للنجمة** (كان مؤجَّلاً مع المفتاح، D-1252): زرٌّ بلا كلمةٍ
              يحتاج من يسمّيه مرّةً. `OneTimeHint` القائم — يُقرأ عند الإغلاق أو عند دخول وضع الوصف. */}
          <OneTimeHint id="search-desc" text={t.hintSearchDesc} closeLabel={t.closeLabel} />

          {/* «ت٥أ» (أحمد ٢٦ نوفمبر، استوديو المشاركة): صفُّ الفلتر عائلةُ المقسّم بخطٍّ أصفر يتمرّر — لا كبسولات */}
          <div className={chipRow}>
            <div className={segmentedTrack}>
              {SCOPES.map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={scope === s}
                  onClick={() => {
                    if (s === scope) return;
                    tap(8);
                    setScope(s);
                  }}
                  className={segmentedItem(scope === s)}
                >
                  {scopeLabel(s, t)}
                </button>
              ))}
            </div>
          </div>

          {short && pre ? (
            /* 🆕 D-1442 — تحت «فنانون/أعضاء/قوائم» قبل الكتابة: ما يناسب الرقاقةَ لا «رائج اليوم» من الأعمال */
            !preData ? (
              <Skeleton />
            ) : pre === "artists" && preData.artists?.length ? (
              <Section title={t.searchTrendingArtists} show seeAll={null} t={t}>
                {preData.artists.map((a) => (
                  <ArtistRow key={a.id} a={a} />
                ))}
              </Section>
            ) : pre === "members" && preData.members?.length ? (
              <Section title={t.searchFeaturedMembers} show seeAll={null} t={t}>
                {preData.members.map((m) => (
                  <div key={m.id} className="py-2.5">
                    <PersonName person={m} t={t} size={40} sub={t.searchMemberRole} />
                  </div>
                ))}
              </Section>
            ) : pre === "lists" && preData.lists?.length ? (
              <Section title={t.searchPopularLists} show seeAll={null} t={t}>
                {preData.lists.map((l) => (
                  <ListRow key={l.id} l={l} t={t} />
                ))}
              </Section>
            ) : pre === "talk" && preData.talk?.length ? (
              /* 🆕 T621 — الأنشطُ هذا الأسبوع (و«زرتها مؤخراً» في التطبيق وحده: ذاكرةُ جهاز) */
              <Section title={t.talkSearchActive} show seeAll={null} t={t}>
                {preData.talk.map((r) => (
                  <TalkRow key={`${r.mediaType}-${r.id}`} r={r} t={t} />
                ))}
              </Section>
            ) : (
              <p className="text-center text-muted py-16">{t.searchStart}</p>
            )
          ) : short ? (
            /* 🆕 **الفراغُ قبل الكتابة صار «رائج اليوم»** (قرارُ أحمد ٣ أكتوبر ٢٠٢٦ — ينقض «لا رائج» في
               خطّة 11-G): الصفُّ صفُّ النتيجة نفسُه برقم ترتيبه، فلا تقفز الشاشةُ حين تحلّ النتائجُ محلَّه.
               **وبلا علامةِ «عندك»** («ما يحتاج تقله عندك، هذا ترند»). وإن غابت القائمةُ عاد النصُّ القديم. */
            trending.length ? (
              <>
              <div className="desk:hidden">
              <Section title={t.searchTrendingToday} show seeAll={null} t={t}>
                {trending.map((r, i) => (
                  <TitleRow
                    key={`${r.mediaType}-${r.id}`}
                    r={r}
                    t={t}
                    rank={i + 1}
                    kind={r.anime ? t.animeBadge : undefined}
                  />
                ))}
              </Section>
              </div>
              {/* 🆕 R265 — «رائج اليوم» على الحاسوب بوسترات بأرقام الترتيب (أحمد ١٨ نوفمبر — «أ») */}
              <DeskSection title={t.searchTrendingToday} seeAll={null} t={t}>
                <DeskTitles items={trending} ranked lib={libSets} locale={locale} t={t} />
              </DeskSection>
              </>
            ) : (
              <p className="text-center text-muted py-16">{t.searchStart}</p>
            )
          ) : loading && !data ? (
            <Skeleton />
          ) : nothing ? (
            <div className="py-16 text-center">
              <p className="text-muted">{t.searchNoResults}</p>
              {/* 🆕 T621 — البحثُ بالوصف يجد أعمالاً لا نقاشات، فلا يُعرض تحت «نقاشات» */}
              {scope === "talk" ? null : (
              <p className="mt-2 text-14 text-muted">
                {t.searchNoName}{" "}
                <button type="button" onClick={openDesc} className="font-semibold text-accent underline underline-offset-4">
                  {t.searchByDesc}
                </button>
              </p>
              )}
            </div>
          ) : data ? (
            <>
            {/* 🆕 R265 — **النتائجُ على الحاسوب شبكة** (أحمد ١٨ نوفمبر — «أ»): الأعمالُ بوسترات (البحثُ غالباً تعرّفٌ على عمل،
                والبوسترُ أسرعُ من القراءة)، والفنانون صورٌ دائريّة في صفّ، والأعضاءُ والقوائمُ جنباً إلى جنب. الصفوفُ
                نفسُها (`PersonName` · `ListRow`) والبطاقةُ `PosterCard` الواحدة (القاعدة ٣). وتحت ١٢٨٠ الصفوفُ كما هي. */}
            <div className="hidden desk:block space-y-8">
              {/* 🆕 T929 — المكتوبُ اسمُ فنان ⇒ صفُّه وأعمالُه أوّلاً، ثمّ «أعمال باسمه» */}
              {works && data.artists[0] ? (
                <DeskSection title={t.searchTabArtists} seeAll={scope === "all" && data.more.artists ? () => setScope("artists") : null} t={t}>
                  <div className="max-w-[720px] space-y-5">
                    <div className="divide-y divide-[color:var(--divider)]">
                      {data.artists.map((a) => (
                        <ArtistRow key={a.id} a={a} />
                      ))}
                    </div>
                    <ArtistWorks key={`w-${works.artistId}`} data={works} female={female} t={t} />
                  </div>
                </DeskSection>
              ) : null}
              {data.titles.length ? (
                <DeskSection title={works ? t.searchNamedWorks(female) : t.searchModeTitles} seeAll={scope === "all" && data.more.titles ? () => setScope("titles") : null} t={t}>
                  <DeskTitles items={data.titles} lib={libSets} locale={locale} t={t} />
                </DeskSection>
              ) : null}
              {data.artists.length && !works ? (
                <DeskSection title={t.searchTabArtists} seeAll={scope === "all" && data.more.artists ? () => setScope("artists") : null} t={t}>
                  <div className="grid grid-cols-[repeat(auto-fill,minmax(112px,1fr))] gap-4">
                    {data.artists.map((a) => (
                      <Link key={a.id} href={`/person/${a.id}`} prefetch={false} className="group flex flex-col items-center gap-2 text-center">
                        <span className="relative block h-24 w-24 overflow-hidden rounded-full bg-surface-2 border border-border">
                          {a.photo ? <Image src={a.photo} alt="" fill sizes="96px" className="object-cover" /> : <span className="grid h-full w-full place-items-center text-muted"><Icon name="people" size={26} /></span>}
                        </span>
                        <span className="w-full truncate text-14 font-bold group-hover:text-accent transition">{a.name}</span>
                        <span className="-mt-1.5 w-full truncate text-12 text-muted">{a.role}</span>
                      </Link>
                    ))}
                  </div>
                </DeskSection>
              ) : null}
              {data.members.length ? (
                <div className="grid grid-cols-2 gap-6 items-start">
                  {data.members.length ? (
                    <DeskSection title={t.searchTabMembers} seeAll={scope === "all" && data.more.members ? () => setScope("members") : null} t={t}>
                      <div className="rounded-2xl border border-border bg-surface px-4 py-1.5 divide-y divide-[color:var(--divider)]">
                        {data.members.map((m) => (
                          <div key={m.id} className="py-2.5">
                            <PersonName person={m} t={t} size={40} sub={t.searchMemberRole} />
                          </div>
                        ))}
                      </div>
                    </DeskSection>
                  ) : <span />}
                </div>
              ) : null}
              {data.talk?.length ? (
                <DeskSection title={t.searchTabTalk} seeAll={scope === "all" && data.more.talk ? () => setScope("talk") : null} t={t}>
                  <div className="rounded-2xl border border-border bg-surface px-4 py-1.5 divide-y divide-[color:var(--divider)]">
                    {data.talk.map((r) => (
                      <TalkRow key={`${r.mediaType}-${r.id}`} r={r} t={t} />
                    ))}
                  </div>
                </DeskSection>
              ) : null}
              {/* ⚖️ T934 — **القوائمُ آخرُ «الكل»** (أحمد ١٢ ديسمبر: «فالكل تكون اخر شيء») — كانت بجوار الأعضاء */}
              {data.lists.length ? (
                <DeskSection title={t.searchTabLists} seeAll={scope === "all" && data.more.lists ? () => setScope("lists") : null} t={t}>
                  <div className="rounded-2xl border border-border bg-surface px-4 py-1.5 divide-y divide-[color:var(--divider)]">
                    {data.lists.map((l) => (
                      <ListRow key={l.id} l={l} t={t} />
                    ))}
                  </div>
                </DeskSection>
              ) : null}
            </div>
            <div className="space-y-6 desk:hidden">
              {works ? (
                <>
                  <Section title={t.searchTabArtists} show={data.artists.length > 0} seeAll={scope === "all" && data.more.artists ? () => setScope("artists") : null} t={t}>
                    {data.artists.map((a) => (
                      <ArtistRow key={a.id} a={a} />
                    ))}
                  </Section>
                  <ArtistWorks key={`w-${works.artistId}`} data={works} female={female} t={t} />
                </>
              ) : null}
              <Section
                title={works ? t.searchNamedWorks(female) : t.searchModeTitles}
                show={data.titles.length > 0}
                seeAll={scope === "all" && data.more.titles ? () => setScope("titles") : null}
                t={t}
              >
                {data.titles.map((r) => (
                  <TitleRow key={`${r.mediaType}-${r.id}`} r={r} t={t} />
                ))}
              </Section>

              <Section
                title={t.searchTabArtists}
                show={data.artists.length > 0 && !works}
                seeAll={scope === "all" && data.more.artists ? () => setScope("artists") : null}
                t={t}
              >
                {data.artists.map((a) => (
                  <ArtistRow key={a.id} a={a} />
                ))}
              </Section>

              <Section
                title={t.searchTabMembers}
                show={data.members.length > 0}
                seeAll={scope === "all" && data.more.members ? () => setScope("members") : null}
                t={t}
              >
                {data.members.map((m) => (
                  <div key={m.id} className="py-2.5">
                    <PersonName person={m} t={t} size={40} sub={t.searchMemberRole} />
                  </div>
                ))}
              </Section>

              <Section
                title={t.searchTabTalk}
                show={!!data.talk?.length}
                seeAll={scope === "all" && data.more.talk ? () => setScope("talk") : null}
                t={t}
              >
                {(data.talk ?? []).map((r) => (
                  <TalkRow key={`${r.mediaType}-${r.id}`} r={r} t={t} />
                ))}
              </Section>

              {/* ⚖️ T934 — القوائمُ آخرُ «الكل» */}
              <Section
                title={t.searchTabLists}
                show={data.lists.length > 0}
                seeAll={scope === "all" && data.more.lists ? () => setScope("lists") : null}
                t={t}
              >
                {data.lists.map((l) => (
                  <ListRow key={l.id} l={l} t={t} />
                ))}
              </Section>
            </div>
            </>
          ) : null}
        </div>
      )}
    </div>
  );
}

type Dict = ReturnType<typeof getDict>;
type DescHit = SearchTitle & { reason?: string };

function scopeLabel(s: SearchScope, t: Dict): string {
  return s === "all"
    ? t.searchTabAll
    : s === "titles"
      ? t.searchModeTitles
      : s === "artists"
        ? t.searchTabArtists
        : s === "members"
          ? t.searchTabMembers
          : s === "talk"
            ? t.searchTabTalk
            : t.searchTabLists;
}

/**
 * قسمٌ من أقسام «الكل» — **عنوانٌ و«عرض الكل» ثم صفوفُه.**
 *
 * **وقسمٌ بلا صفٍّ لا يُرسم** (D-222): عنوانٌ فوق فراغٍ يقول «بحثنا ولم
 * نجد» أربعَ مرّاتٍ في شاشةٍ واحدة. **و«عرض الكل» لا يُرسم إلا وخلفه
 * مزيد** — وعدٌ يفتح القائمةَ نفسَها كذبةٌ صغيرة.
 */
function Section({
  title,
  show,
  seeAll,
  t,
  children,
}: {
  title: string;
  show: boolean;
  seeAll: (() => void) | null;
  t: Dict;
  children: React.ReactNode;
}) {
  if (!show) return null;
  return (
    <section>
      <div className="flex items-baseline gap-3 mb-1">
        <h2 className="text-15 font-bold">{title}</h2>
        {seeAll && (
          <button
            type="button"
            onClick={() => {
              tap(6);
              seeAll();
            }}
            className="ms-auto shrink-0 text-12 font-bold text-accent hover:opacity-80 transition"
          >
            {t.searchSeeAll}
          </button>
        )}
      </div>
      <div className="divide-y divide-[color:var(--divider)]">{children}</div>
    </section>
  );
}

/** ذيلُ الصفّ — سهمٌ يقول «هذا بابٌ يُفتح»، مُدارٌ مع الاتّجاه */
/** 🆕 R265 — رأسُ قسمٍ للحاسوب: عنوانٌ أكبر و«عرض الكل» في طرفه — والقسمُ يُرسم في الحاسوب وحده */
function DeskSection({ title, seeAll, t, children }: { title: string; seeAll: (() => void) | null; t: Dict; children: React.ReactNode }) {
  return (
    <section className="hidden desk:block">
      <div className="mb-3 flex items-baseline gap-3">
        <h2 className="text-20 font-bold">{title}</h2>
        {seeAll ? (
          <button type="button" onClick={seeAll} className="ms-auto shrink-0 text-14 font-bold text-accent hover:opacity-80 transition">
            {t.searchSeeAll}
          </button>
        ) : null}
      </div>
      {children}
    </section>
  );
}

/**
 * 🆕 R265 — **أعمالُ البحث بوسترات** — `PosterCard` نفسُها بزرّ «+» حين لا يكون العملُ في مكتبتك (للعضو وحده)، وعلامةِ
 * «شاهدته». و«رائج اليوم» يحمل رقمَ ترتيبه على البوستر كما يحمله الصفُّ في الجوال.
 */
function DeskTitles({
  items,
  ranked = false,
  lib,
  locale,
  t,
}: {
  items: (SearchTitle & { anime?: boolean })[];
  ranked?: boolean;
  lib: { added: Set<string>; watched: Set<string> } | null;
  locale: Locale;
  t: Dict;
}) {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-4">
      {items.map((r, i) => {
        const key = `${r.mediaType}-${r.id}`;
        return (
          <div key={key} className="relative min-w-0">
            <PosterCard
              href={`/${r.mediaType === "tv" ? "show" : "movie"}/${r.id}`}
              title={r.title}
              titleSecondary={r.titleSecondary ?? null}
              posterPath={r.posterPath ?? null}
              posterSize="w342"
              year={[r.anime ? t.animeBadge : r.mediaType === "tv" ? t.typeSeries : t.typeMovie, r.year].filter(Boolean).join(" · ")}
              watched={!!lib?.watched.has(key)}
              quickAdd={lib ? { tmdbId: r.id, mediaType: r.mediaType, added: lib.added.has(key), locale } : undefined}
              titleBelow
            />
            {ranked ? (
              <span
                aria-hidden
                className={`pointer-events-none absolute start-2 top-[calc(100%*0.62)] text-[44px] font-black leading-none tabular-nums [text-shadow:0_2px_10px_rgba(0,0,0,.8)] ${i < 3 ? "text-accent" : "text-white"}`}
              >
                {i + 1}
              </span>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

function Tail() {
  return (
    <Icon
      name="chevron-down"
      size={16}
      className="shrink-0 text-muted -rotate-90 rtl:rotate-90"
    />
  );
}

/**
 * صورةُ الصفّ — **ملصقٌ رأسيٌّ للأعمال ودائرةٌ للأشخاص** (سابقةُ
 * `ResultRow`): **الشكلُ يقول النوعَ قبل أن يُقرأ السطرُ تحته.**
 */
function Thumb({
  src,
  shape,
  icon,
}: {
  src: string | null;
  shape: "poster" | "circle" | "square";
  icon: IconName;
}) {
  const box =
    shape === "circle"
      ? "w-10 h-10 rounded-full"
      : shape === "square"
        ? "w-11 h-11 rounded-lg"
        : "w-11 aspect-[2/3] rounded-md";
  return (
    <span className={`relative shrink-0 overflow-hidden bg-surface-2 block ${box}`}>
      {src ? (
        <Image src={src} alt="" fill sizes="44px" className="object-cover" />
      ) : (
        <span className="w-full h-full grid place-items-center text-muted" aria-hidden>
          <Icon name={icon} size={16} />
        </span>
      )}
    </span>
  );
}

function Row({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      prefetch={false}
      className="flex items-center gap-3 py-2.5 hover:bg-surface-2 transition rounded-lg"
    >
      {children}
      <Tail />
    </Link>
  );
}

function TitleRow({
  r,
  t,
  note,
  rank,
  kind,
}: {
  r: SearchTitle;
  t: Dict;
  note?: string;
  /** 🆕 رقمُ الترتيب في «رائج اليوم» — يسبق الملصق؛ الثلاثةُ الأولى بلون الهويّة */
  rank?: number;
  /** 🆕 كلمةُ النوع حين لا تكفي «مسلسل/فيلم» (الأنمي) — الصفُّ نفسُه لا صفٌّ ثانٍ */
  kind?: string;
}) {
  return (
    <Row href={`/${r.mediaType === "tv" ? "show" : "movie"}/${r.id}`}>
      {rank !== undefined && (
        <span
          className={`w-5 shrink-0 text-center text-15 font-bold tabular-nums ${rank <= 3 ? "text-accent" : "text-muted"}`}
        >
          {rank}
        </span>
      )}
      <Thumb src={r.poster} shape="poster" icon={r.mediaType === "tv" ? "tv" : "film"} />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold truncate" dir="auto">
          {r.title}
        </span>
        {/* 🆕 **الاسمُ الأصليُّ تحته** (D-544) — **قبل سطرِ السنةِ
            والنوع** لأنه اسمٌ لا وصف. */}
        {r.titleSecondary && (
          <span className="block text-[10px] text-muted truncate" dir="auto">
            {r.titleSecondary}
          </span>
        )}
        <span className="block text-12 text-muted truncate">
          {note ??
            `${r.year ? `${r.year} · ` : ""}${kind ?? (r.mediaType === "tv" ? t.typeSeries : t.typeMovie)}`}
        </span>
      </span>
    </Row>
  );
}

function ArtistRow({ a }: { a: SearchArtist }) {
  return (
    <Row href={`/person/${a.id}`}>
      <Thumb src={a.photo} shape="circle" icon="people" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold truncate">{a.name}</span>
        {/* 🆕 T929 — «ممثل · Johnny Depp» حين يُكتب الاسمُ بالعربيّة */}
        <span className="block text-12 text-muted truncate">{[a.role, a.nameSecondary].filter(Boolean).join(" · ")}</span>
      </span>
    </Row>
  );
}

/** 🆕 T929 — أوّلُ ما يُرى من أعمال الفنان (أحمد: «أشهر ١٢»)، و«عرض كل الأعمال (N)» يفتح البقيّةَ في مكانها */
const WORKS_PEEK = 12;

/**
 * 🆕 T929 — **أعمالُ الفنان تحت صفّه** (تصميم «ب» — نظيرُ `apps/mobile/src/search/SearchScreen.tsx` حرفاً): «أعماله/أعمالها»، ثمّ
 * المقسَّمُ الواحدُ «الكل · أفلام · مسلسلات» بأعداده (`segmentedTrackFull` — خطٌّ أصفرُ تحت المختار، لا كبسولة)، ثمّ الصفوف: الاسم،
 * «السنة · النوع»، سطرُ الدور بلون التمييز، والتقييمُ في أقصى الطرف. البرامجُ في «الكل» وحدَها وآخراً (الخادمُ يرتّب).
 */
function ArtistWorks({ data, female, t }: { data: SearchArtistWorks; female: boolean; t: Dict }) {
  const [tab, setTab] = useState<"all" | "movie" | "tv">("all");
  const [open, setOpen] = useState(false);
  const rows = tab === "all" ? data.works : data.works.filter((w) => w.group === tab);
  const shown = open ? rows : rows.slice(0, WORKS_PEEK);
  const tabs = ([
    ["all", t.browseAll, data.counts.all],
    ["movie", t.shortMovies, data.counts.movie],
    ["tv", t.shortShows, data.counts.tv],
  ] as const).filter(([id, , n]) => id === "all" || n > 0);
  return (
    <section>
      <h2 className="text-15 font-bold mb-1">{t.searchArtistWorks(female)}</h2>
      {tabs.length > 2 ? (
        <div className={`${segmentedTrackFull} mb-1`} role="tablist" aria-label={t.searchArtistWorks(female)}>
          {tabs.map(([id, label, n]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => {
                tap(6);
                setTab(id);
                setOpen(false);
              }}
              className={segmentedItem(tab === id, "flex-1 basis-0 min-w-0 flex items-center justify-center gap-1.5 px-2 pt-1.5 pb-3 text-14", false)}
            >
              <span className="truncate">{label}</span>
              <span className="text-12 tabular-nums opacity-75" dir="ltr">{n}</span>
            </button>
          ))}
        </div>
      ) : null}
      <div className="divide-y divide-[color:var(--divider)]">
        {shown.map((w) => {
          const kind = w.anime ? t.animeBadge : w.group === "show" ? t.typeProgram : w.mediaType === "tv" ? t.typeSeries : t.typeMovie;
          return (
            <Link key={`${w.mediaType}-${w.id}`} href={`/${w.mediaType === "tv" ? "show" : "movie"}/${w.id}`} prefetch={false} className="flex items-center gap-3 py-2.5 hover:bg-surface-2 transition rounded-lg">
              <Thumb src={w.poster} shape="poster" icon={w.mediaType === "tv" ? "tv" : "film"} />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold truncate" dir="auto">{w.title}</span>
                {w.titleSecondary ? <span className="block text-[10px] text-muted truncate" dir="auto">{w.titleSecondary}</span> : null}
                <span className="block text-12 text-muted truncate">{[w.year, kind].filter(Boolean).join(" · ")}</span>
                {w.role ? <span className="block text-12 text-accent truncate" dir="auto">{w.role}</span> : null}
              </span>
              {w.rating !== null ? (
                <span className="shrink-0 inline-flex items-center gap-1 text-14 font-bold tabular-nums">
                  <Icon name="star" size={14} className="text-accent" />
                  {w.rating.toFixed(1)}
                </span>
              ) : null}
            </Link>
          );
        })}
      </div>
      {!open && rows.length > WORKS_PEEK ? (
        <button type="button" onClick={() => setOpen(true)} className={buttonClass({ variant: "surface", size: "sm", full: true, className: "mt-2" })}>
          {t.searchAllWorks(rows.length)}
        </button>
      ) : null}
    </section>
  );
}

function ListRow({ l, t }: { l: SearchList; t: Dict }) {
  return (
    <Row href={`/lists/${l.id}`}>
      <Thumb src={l.poster} shape="square" icon="list" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold truncate">{l.name}</span>
        <span className="block text-12 text-muted truncate">{t.listCount(l.count)}</span>
      </span>
    </Row>
  );
}

/** 🆕 T621 — صفُّ النقاش: ملصقُ العمل وتحته هل في الغرفة كلام — والبابُ غرفةُ النقاش لا صفحةُ العمل */
function TalkRow({ r, t }: { r: SearchTalk; t: Dict }) {
  const line = r.postsWeek > 0 ? t.talkRoomPostsWeek(r.postsWeek) : r.posts > 0 ? t.talkRoomPosts(r.posts) : t.searchTalkNone;
  return (
    <Row href={`/talk/${r.mediaType}/${r.id}`}>
      <Thumb src={r.poster} shape="poster" icon={r.mediaType === "tv" ? "tv" : "film"} />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold truncate" dir="auto">{r.title}</span>
        <span className={`block text-12 truncate ${r.posts > 0 ? "text-accent" : "text-muted"}`}>{line}</span>
      </span>
    </Row>
  );
}

/** هيكلُ الانتظار — بإيقاع الصفّ نفسِه فلا تقفز الشاشةُ عند الوصول (D-046) */
function Skeleton() {
  return (
    <div className="space-y-3" aria-hidden>
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="flex items-center gap-3">
          <div className="skeleton w-11 aspect-[2/3] rounded-md" />
          <div className="flex-1 space-y-2">
            <div className="skeleton h-3.5 w-2/5 rounded" />
            <div className="skeleton h-3 w-1/4 rounded" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** 🆕 ١٩ نوفمبر — نصُّ حقل البحث لكلِّ رقاقة — الكلماتُ نفسُها في التطبيق (`searchPh*`) */
function phOf(scope: SearchScope, t: { searchPhAll: string; searchPhTitles: string; searchPhArtists: string; searchPhMembers: string; searchPhLists: string; searchPhTalk: string }): string {
  return scope === "all" ? t.searchPhAll : scope === "titles" ? t.searchPhTitles : scope === "artists" ? t.searchPhArtists : scope === "members" ? t.searchPhMembers : scope === "talk" ? t.searchPhTalk : t.searchPhLists;
}
