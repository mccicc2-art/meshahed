"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { runOrQueue } from "@/lib/offline";
import { setSkipMode } from "@/lib/actions";
import { tap } from "@/lib/haptics";
import { episodeKey } from "@/core/keys";
import { getDict, type Dict, type Locale } from "@/core/i18n";
import { formatDateShort } from "@/core/when";
import { PART_WORDS, partAired, partTitle, partWatched, type SeasonPart } from "@/core/seasonParts";
import { FILLER_WORDS, HIDE_FILLER_KEY, activeMode, countKeys, fillerKeys, goldenKeys, mixedKeys, parseSkipMode, type SkipMode } from "@/core/filler";
import { IMG } from "@/core/media";
import { Icon } from "./Icon";
import { OneTimeHint } from "./OneTimeHint";
import { ImdbMark, TmdbMark } from "./RatingMarks";
import { Alert } from "./ui/Alert";
import { Dropdown, DropdownRow } from "./ui/Dropdown";
import { chipClass, segmentedItem, segmentedTrackFull } from "./ui/controls";
import { SEASON_ORDER_KEY, parseSeasonOrder, splitSeasons, type SeasonOrder } from "@/core/seasonOrder";
import dynamic from "next/dynamic";
import type { EpisodeTarget } from "./EpisodeRateSheet";
/* الورقةُ تُحمَّل عند أوّل فتحٍ لا مع الصفحة (نمطُ TitleSearchSheet في
   الشريط السفليّ): لا تُرسم إلا بضغطةٍ، فشحنُها مع أوّل رسمةٍ ثمنٌ بلا
   قارئ — و`ssr: false` لأن لا HTML لها قبل الضغطة. */
const EpisodeRateSheet = dynamic(() => import("./EpisodeRateSheet").then((m) => m.EpisodeRateSheet), { ssr: false });
/* 🆕 **ورقةُ «متى شاهدتَه؟»** (D-798) — **كسولةٌ كأختها**: لا تُرسم إلّا
   بعد تأشير موسمٍ كامل، **فشحنُها مع الصفحة ثمنٌ بلا قارئ.** */
const SeasonDateSheet = dynamic(() => import("./SeasonDateSheet").then((m) => m.SeasonDateSheet), { ssr: false });
import type { EpisodeRatingRow } from "@/lib/data";
import { hasAuthCookie, openLoginGate } from "@/lib/loginGate";

export interface TrackerEpisode {
  episode_number: number;
  name: string;
  air_date: string | null;
  runtime: number | null;
  still_path: string | null;
  /** تقييم IMDb — يصل فقط حين يُطلب الموسم بـ`r=1` (زرّ كشف التقييمات)؛
      null = طُلب فلم يوجد، undefined = لم يُطلب بعد */
  imdb_rating?: number | null;
  /** 🆕 D-1554 — تقييمُ TMDB بديلاً لما لا رقمَ له في IMDb (٣٠ صوتاً فأكثر) — يصل مع `r=1` */
  tmdb_rating?: number | null;
}

/** رأس الموسم — يصل مع الصفحة بلا حلقاته، فالحلقات تُطلب عند الفتح */
export interface SeasonSummary {
  season_number: number;
  name: string;
  episode_count: number;
  aired_count: number;
  /** D-1050 — موعدُ بدئه إن لم يُبثّ منه شيء بعد؛ اختياريٌّ فلا ينكسر منادٍ قديم */
  air_date?: string | null;
  /** 🆕 D-1618 — أجزاءُ الموسم الطويل (عملٌ كلُّه في موسمٍ واحد فوق مئة حلقة)، ونافذتُه الأولى */
  parts?: SeasonPart[];
  first_episode?: number;
}

const today = () => new Date().toISOString().slice(0, 10);

function hasAired(air_date: string | null) {
  return !!air_date && air_date <= today();
}

/** «1 يونيو · 52 د» — سطر البيانات المساعد للحلقة */
function metaLine(e: TrackerEpisode, aired: boolean, t: Dict): string {
  const parts: string[] = [];
  if (e.air_date) {
    const d = formatDateShort(e.air_date, t);
    parts.push(aired ? d : t.airsOn(d));
  }
  if (e.runtime) parts.push(t.runtimeMin(e.runtime));
  return parts.join(" · ");
}

export function EpisodeTracker({
  showTmdbId,
  showTitle,
  showPosterPath = null,
  showBackdropPath = null,
  initialFollowing = false,
  summaries,
  initialSeason,
  initialEpisodes = [],
  airedTotal,
  defaultRuntime,
  initialWatched,
  initialEpisodeRatings = [],
  absolute = false,
  locale,
  guest = false,
  accountSkipMode = null,
}: {
  showTmdbId: number;
  /* 🆕 **العنوانُ والملصقُ ورايةُ المتابعة** (D-777، حكمُ أحمد: «نعم —
     من أوّل تأشير»): **أوّلُ صحٍّ يُدخل المسلسلَ المكتبةَ**، والقاعدةُ
     تحتاج اسماً لتكتب الصفّ.
     🔑 **ويُرسلان مرّةً واحدة**: `sentMeta` يمنع تكرارَ العنوان مع كلِّ
     حلقة — **والتأشيرُ أعلى فعلٍ تكراراً في التطبيق**، فحمولةٌ زائدةٌ
     في كلِّ ضغطةٍ ثمنٌ يُدفع ألفَ مرّةٍ لأجل مرّة. */
  showTitle?: string;
  showPosterPath?: string | null;
  /** 🆕 D-1255 — خلفيّةُ العمل: بديلُ صورةِ حلقةٍ لم تُرفع بعد (باهتةً) */
  showBackdropPath?: string | null;
  initialFollowing?: boolean;
  summaries: SeasonSummary[];
  /** الموسم الذي جاء محمّلاً مع الصفحة (فيه أول حلقة غير مشاهَدة) */
  initialSeason: number | null;
  initialEpisodes?: TrackerEpisode[];
  /** إجمالي الحلقات المعروضة — نفس الرقم المستخدم في الرئيسية والمكتبة */
  airedTotal: number;
  defaultRuntime: number | null;
  initialWatched: string[];
  /**
   * 🔴 🆕 **العملُ مرقَّمٌ ترقيماً مطلقاً** (D-603 — One Piece): حلقاتُ
   * كلِّ موسمٍ تحمل أرقامَها في العمل كلِّه (١١٥٦..١١٨١) لا ١..٢٦.
   * **ومع إعادةِ هيكلة TMDB تبقى في القاعدة صفوفٌ بأرقامٍ قديمةٍ لا
   * تُعرض ولا تُلغى** — **فتُسقَط من كلِّ عدٍّ** (D-374: العدّادُ يعدّ
   * ما يعرضه جسمُه): صفٌّ خارجَ نافذةِ موسمه شبحٌ لا مشاهدة.
   */
  absolute?: boolean;
  /** تقييماتي في هذا المسلسل (D-139) — مفتاحُها «موسم-حلقة» */
  initialEpisodeRatings?: EpisodeRatingRow[];
  locale: Locale;
  /**
   * 🆕 **زائر؟** (D-892، `LOOPZ-AUD-0078`): `/api/season` يردّ 401 لمن لا
   * جلسةَ له، **وكان المتتبّع يطلبه عند الإقلاع على كلِّ صفحة مسلسل ثمّ
   * يعرض «تعذّر تحميل بيانات هذا المسلسل»** — رسالةَ فشلٍ كاذبة على أسخن
   * صفحة (مقيسٌ في Phase 10D). الزائرُ لا يطلب شيئاً ويرى سطراً صادقاً
   * واحداً. **اختياريّ**: من لا يمرّره يبقى على السلوك القديم حرفاً
   * (D-152)، **و401 يُعامَل زائراً في كلِّ حال** لا خطأً.
   */
  guest?: boolean;
  /** 🆕 D-1623 — وضعُ الإخفاء المحفوظ في الحساب (`profiles.skip_mode`)، `null` = لم يختر بعد — فيبقى ما على الجهاز */
  accountSkipMode?: string | null;
}) {
  const t = getDict(locale);
  /* 🆕 **مواسمُ تنتظر سؤالَ التاريخ** (D-798) — `null` = لا سؤال.
     **والشرطُ هنا لا في الورقة**: يُملأ من مسار «الموسم كامل» وحدَه. */
  /* 🆕 T925 — والحلقاتُ بأعيانها: التاريخُ المختارُ لا يمسّ ما شوهد قبلها في الموسم نفسِه */
  const [askWhen, setAskWhen] = useState<{ seasons: number[]; episodes: { s: number; e: number }[] } | null>(null);

  /* **رايةٌ لا حالة**: لا شيءَ يُرسم منها، **فتغييرُها لا يستحقّ رسمةً**
     — ولهذا `useRef` لا `useState` (عُرفُ `busy` في `TrailerFeed`). */
  const sentMeta = useRef(initialFollowing);
  const followMeta = () => {
    if (sentMeta.current || !showTitle) return {};
    sentMeta.current = true;
    return { title: showTitle, posterPath: showPosterPath };
  };
  const [watched, setWatched] = useState<Set<string>>(new Set(initialWatched));

  /* تقييماتي — خريطةٌ في الحالة لا قراءةٌ من الخادم عند كل حفظ: الورقة
     تُبلّغ بالنتيجة فيتحدّث الصفّ فوراً، كبقيّة أفعال هذه الشاشة */
  const [myRatings, setMyRatings] = useState<Map<string, { rating: number; review: string | null; spoiler?: boolean }>>(
    () =>
      new Map(
        initialEpisodeRatings.map((r) => [
          episodeKey(r.season_number, r.episode_number),
          { rating: r.rating, review: r.review, spoiler: !!r.has_spoiler },
        ]),
      ),
  );
  const [rateTarget, setRateTarget] = useState<EpisodeTarget | null>(null);
  /* ورقةُ التقييم لا تُركَّب قبل أوّل طلبٍ لها — فلا تُجلب كتلتُها مع
     الصفحة. وبعد أوّل فتحٍ تبقى مركَّبةً حتى لا تُقصّ حركةُ إغلاقها
     (البابُ الداخليُّ `open={!!target}` هو من يفتح ويغلق). */
  const [rateSheetMounted, setRateSheetMounted] = useState(false);
  /* تثبيتُ حالةٍ أثناء الرسم — النمطُ الموثَّق لاشتقاق حالةٍ من أخرى
     (لا `useEffect`، فذلك المنهيُّ عنه في D-434). */
  if (rateTarget !== null && !rateSheetMounted) setRateSheetMounted(true);
  const [, start] = useTransition();

  // وصلت لقطة خادمٍ جديدة (مثلاً بعد «شفته كله» من الترويسة)؟ تُعتمد هي —
  // بلا إعادة تركيبٍ تُغلق الموسم المفتوح وتضيّع موضع التمرير
  const [srvCount, setSrvCount] = useState(initialWatched.length);
  if (initialWatched.length !== srvCount) {
    setSrvCount(initialWatched.length);
    setWatched(new Set(initialWatched));
  }

  const [episodesBySeason, setEpisodesBySeason] = useState<Record<number, TrackerEpisode[]>>(
    initialSeason != null && initialEpisodes.length > 0
      ? { [initialSeason]: initialEpisodes }
      : {},
  );
  const [loading, setLoading] = useState<number | null>(null);
  const [open, setOpen] = useState<number | null>(initialSeason);
  // خطأ الكتابة يُعرض سطراً داخلياً — لا يُترك يهرب إلى error boundary
  // فيستبدل الصفحة كلها بشاشة خطأ في منتصف جلسة تأشير
  const [err, setErr] = useState<string | null>(null);

  // نفس قاعدة الرئيسية والمكتبة: ما أشّرته ÷ ما عُرض
  /* نوافذُ المواسم في الترقيم المطلق: موسمٌ سعتُه ٢٦ بعد ١١٥٥ حلقةً
     حلقاتُه ١١٥٦..١١٨١ — تُشتقّ من الرؤوس بلا تحميلِ حلقة (D-603) */
  const seasonBounds = useMemo(() => {
    const m = new Map<number, { lo: number; hi: number }>();
    let prev = 0;
    for (const s of summaries) {
      m.set(s.season_number, { lo: prev + 1, hi: prev + s.episode_count });
      prev += s.episode_count;
    }
    return m;
  }, [summaries]);

  const watchedPerSeason = useMemo(() => {
    const m = new Map<number, number>();
    for (const key of watched) {
      const [sStr, eStr] = key.split(":");
      const s = Number(sStr);
      /* 🔴 🆕 **الشبحُ لا يُعدّ** (D-603): صفٌّ برقمٍ خارجَ نافذةِ موسمه
         بقيّةُ ترقيمٍ قديمٍ — لا يُعرض ولا يُلغى، **وعدُّه هو الذي جعل
         موسماً فيه حلقتان غيرُ مشاهدتين يقول «مكتمل ✓»** (D-374). */
      if (absolute) {
        const b = seasonBounds.get(s);
        const e = Number(eStr);
        if (!b || e < b.lo || e > b.hi) continue;
      }
      m.set(s, (m.get(s) ?? 0) + 1);
    }
    return m;
  }, [watched, absolute, seasonBounds]);

  /**
   * 🆕 D-1619 — **«إخفاء الفلر»** (توأمُ التطبيق، أحمد ١ نوفمبر — «١ب · ٢ب · ٣أ»): لأعمال قائمتنا وحدَها (`core/filler`)
   * رقاقةٌ بجانب رقاقة التقييمات، تُحفظ على الجهاز. المخفيُّ لا يُرسم ولا يُعدّ، **ولا يؤشّره** «حتى هنا» ولا «الموسم/الجزء
   * كامل» (`airedUpTo` يتخطّاه — البابُ الواحد لكلِّ تأشيرٍ يختم ما قبله). الإلغاءُ كما هو.
   */
  const firstOf = useCallback((n: number) => (absolute ? (seasonBounds.get(n)?.lo ?? 1) : 1), [absolute, seasonBounds]);
  const heads = useMemo(
    () => summaries.map((x) => ({ season_number: x.season_number, episode_count: x.episode_count, first_episode: firstOf(x.season_number) })),
    [summaries, firstOf],
  );
  const filler = useMemo(() => fillerKeys(showTmdbId, heads), [showTmdbId, heads]);
  /* 🆕 D-1620 — «المسار الذهبي» (توأمُ التطبيق — «١أ · ٢ب»): الفلرُ والمختلطة معاً، وشريحتان لا تجتمعان */
  const mixed = useMemo(() => mixedKeys(showTmdbId, heads), [showTmdbId, heads]);
  /* D-1621 — لعملٍ حلقاتُه قضايا (كونان) الذهبيُّ هو القصّةُ الأساسيّة وحدَها (`goldenKeys`) */
  const golden = useMemo(() => goldenKeys(showTmdbId, heads), [showTmdbId, heads]);
  const [saved, setMode] = useState<SkipMode>("all");
  /* D-1622 — المحفوظُ للأعمال كلِّها، والنافذُ هنا ما له شريحةٌ في هذا العمل (`activeMode`) */
  const mode = activeMode(saved, filler, golden);
  useEffect(() => {
    try {
      /* D-1623 — الحسابُ أوّلاً (ما اختاره في أيِّ جهاز)، والجهازُ لمن لم يختر في حسابه */
      // eslint-disable-next-line react-hooks/set-state-in-effect -- قراءةُ الجهاز بعد الترطيب: الخادمُ لا يعرفها
      setMode(parseSkipMode(accountSkipMode ?? window.localStorage.getItem(HIDE_FILLER_KEY)));
    } catch {
      /* تخزينٌ محجوب: يبقى الظهور */
    }
  }, [accountSkipMode]);
  /* 🆕 T815 — «١أ»: مقسّمٌ لا رقاقتان (أحمد ٧ ديسمبر «هذي مالها مكان أفضل؟»): ثلاثُ حالاتٍ لا تجتمع = عائلةُ المقسّم،
     و«كل الحلقات» خيارٌ ظاهرٌ بدل إطفاء الرقاقة المضغوطة */
  const applyMode = (v: SkipMode) => {
    if (v === mode) return;
    tap(6);
    setMode(v);
    try {
      window.localStorage.setItem(HIDE_FILLER_KEY, v);
    } catch {
      /* الحفظُ راحةٌ لا شرط */
    }
    /* D-1623 — والحسابُ يحفظه فتعدّ به الرئيسيّةُ والمكتبةُ والودجت؛ الزائرُ يبقى على جهازه */
    if (!guestRef.current) void setSkipMode(v).catch(() => undefined);
  };
  const skip = mode === "filler" ? filler : mode === "golden" ? golden : null;
  /* 🆕 D-1620 — عملٌ كلُّه موسمٌ واحدٌ مقسَّمٌ أجزاءً؛ T815 — يُرسم بطاقةً لكلِّ جزءٍ برأس الموسم (الفرعُ في `seasonCard`) */
  const solo = summaries.length === 1 && !!summaries[0].parts?.length;
  const airedSkip = (x: SeasonSummary) => (skip ? countKeys(skip, x.season_number, firstOf(x.season_number), firstOf(x.season_number) + x.aired_count - 1) : 0);
  const watchedSkip = (n: number) => (skip ? countKeys([...watched].filter((k) => skip.has(k)), n, firstOf(n), firstOf(n) + (summaries.find((x) => x.season_number === n)?.episode_count ?? 0) - 1) : 0);

  /**
   * 🆕 D-1500 — **المتابَعةُ أوّلاً** (`core/seasonOrder`، توأمُ التطبيق): المكتملةُ تحت غير المكتملة، ومن ستّةٍ تنطوي.
   * المكتملُ يُجمَّد عند فتح الصفحة (المُهيِّئُ يجري مرّةً) — موسمٌ يكتمل تحت المؤشّر لا يقفز من مكانه.
   * والاختيارُ من الجهاز بعد الرسم الأوّل (الخادمُ لا يعرفه) — فمن اختار «الأصلي» يرى الأصلَ بعد لحظة.
   */
  const [doneSet] = useState(
    () => new Set(summaries.filter((x) => x.aired_count > 0 && (watchedPerSeason.get(x.season_number) ?? 0) >= x.aired_count).map((x) => x.season_number)),
  );
  const split = useMemo(() => splitSeasons(summaries, (x) => doneSet.has(x.season_number), (x) => x.aired_count > 0), [summaries, doneSet]);
  const [order, setOrder] = useState<SeasonOrder>("progress");
  const [foldOpen, setFoldOpen] = useState(false);
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- قراءةُ الجهاز بعد الترطيب: الخادمُ لا يعرفها
      setOrder(parseSeasonOrder(window.localStorage.getItem(SEASON_ORDER_KEY)));
    } catch {
      /* تخزينٌ محجوب: يبقى الافتراض */
    }
  }, []);
  const pickOrder = (v: SeasonOrder) => {
    tap(6);
    setOrder(v);
    try {
      window.localStorage.setItem(SEASON_ORDER_KEY, v);
    } catch {
      /* الحفظُ راحةٌ لا شرط */
    }
  };

  /* 🔴 🆕 **والعدّادُ الأعلى من الصفوف الصحيحة وحدَها** (D-603): في
     الترقيم المطلق `watched.size` يحمل الأشباحَ فيقول «أنهيتَ كلَّ
     شيء» وعملُك ناقص — **وهو الذي كان يُخفي العملَ من «أكمل
     المشاهدة».** */
  const validWatched = absolute
    ? [...watchedPerSeason.values()].reduce((a, b) => a + b, 0)
    : watched.size;
  /* D-1619 — «٢ب»: الفلرُ المخفيُّ خارجَ العدّ — من المبثوث ومن المشاهَد */
  const shownTotal = airedTotal - (skip ? summaries.reduce((n, x) => n + airedSkip(x), 0) : 0);
  const shownWatched = validWatched - (skip ? summaries.reduce((n, x) => n + watchedSkip(x.season_number), 0) : 0);
  const watchedAired = Math.min(shownWatched, shownTotal || shownWatched);
  const progress = shownTotal ? Math.round((watchedAired / shownTotal) * 100) : 0;

  /* ===== تقييمات الحلقات — مخفية افتراضياً (طلب أحمد: «بعض الأحيان
     تعتبر حرق») ===== تُجلب عند أول ضغطة كشفٍ وحدها: جلبها مع كل موسم
     كان سيحرق حصة OMDb على من لا يريدها. طلبٌ واحد للموسم كله (OMDb
     يعيد الموسم بحلقاته)، والردّ يستبدل حلقات الموسم بنسختها المقيَّمة */
  const [showRatings, setShowRatings] = useState(false);
  const showRatingsRef = useRef(false);
  const ratedRef = useRef<Set<number>>(new Set());

  const loadRatings = useCallback(
    async (n: number) => {
      if (ratedRef.current.has(n)) return;
      ratedRef.current.add(n); // يمنع طلباً مكرّراً أثناء الرحلة
      try {
        const res = await fetch(`/api/season?tv=${showTmdbId}&s=${n}&r=1`);
        if (!res.ok) throw new Error(`season ${res.status}`);
        const json = (await res.json()) as { episodes: TrackerEpisode[] };
        const eps = json.episodes ?? [];
        if (eps.length) setEpisodesBySeason((prev) => ({ ...prev, [n]: eps }));
      } catch {
        // فشل صامت — الرقم زينة اختيارية؛ يُعاد السعي عند ضغطةٍ قادمة
        ratedRef.current.delete(n);
      }
    },
    [showTmdbId],
  );

  /* 🆕 D-1501 — **IMDb للمشاهَدة تلقائياً** (توأمُ التطبيق، اختيارُ أحمد «٢ ج»): الموسمُ المفتوحُ الذي فيه حلقةٌ مشاهَدة
     يُطلب بأرقامه مرّةً واحدة (`ratedRef` يمنع التكرار، وOMDb مخبَّأٌ يوماً)؛ والرقمُ يُرسم على المشاهَدة وحدَها حتى تُكشف البقيّة */
  useEffect(() => {
    if (open == null || !episodesBySeason[open]) return;
    const n = open;
    /* تأجيلُ microtask كإقلاع الموسم أعلاه: الحالةُ لا تتغيّر متزامنةً داخل جسد الـeffect */
    if ((watchedPerSeason.get(n) ?? 0) > 0) void Promise.resolve().then(() => loadRatings(n));
  }, [open, episodesBySeason, watchedPerSeason, loadRatings]);

  function toggleRatings() {
    const next = !showRatings;
    showRatingsRef.current = next;
    setShowRatings(next);
    tap(8);
    if (next) {
      for (const k of Object.keys(episodesBySeason)) void loadRatings(Number(k));
    }
  }

  /* D-892: راية الزائر — من الخاصيّة أوّلاً، وتُرفع أيضاً إن ردّ الخادم 401
     (جلسةٌ انتهت في أثناء التصفّح) فلا تُعاد المحاولةُ موسماً موسماً. */
  const guestRef = useRef(guest);
  const [guestSeen, setGuestSeen] = useState(guest);

  /* 🆕 D-1623 — موسمٌ فشلت جلبتُه: العملُ المقسَّمُ أجزاءً بلا رأسِ موسم (`solo`) لا بابَ فيه لإعادة الفتح — فزرُّ «حاول مجدداً» مكانَ الهيكل */
  const [failedSeason, setFailedSeason] = useState<number | null>(null);
  const loadSeason = useCallback(
    async (n: number): Promise<TrackerEpisode[]> => {
      const have = episodesBySeason[n];
      if (have) return have;
      /* الزائرُ لا يملك حلقات: لا طلبَ ولا رسالة (D-892) */
      if (guestRef.current) return [];
      setLoading(n);
      try {
        const res = await fetch(`/api/season?tv=${showTmdbId}&s=${n}`);
        if (res.status === 401) {
          guestRef.current = true;
          setGuestSeen(true);
          return [];
        }
        // فشل الطلب (429 أو 502) لا يُخزَّن قائمةً فارغة — التخزين كان
        // يجعل الموسم يبدو «بلا حلقات» إلى أن يُعاد تحميل الصفحة
        if (!res.ok) throw new Error(`season ${res.status}`);
        const json = (await res.json()) as { episodes: TrackerEpisode[] };
        const eps = json.episodes ?? [];
        setEpisodesBySeason((prev) => ({ ...prev, [n]: eps }));
        // التقييمات مكشوفة؟ موسمٌ يُفتح لاحقاً يلحق بها من نفس الضغطة
        if (showRatingsRef.current) void loadRatings(n);
        return eps;
      } catch {
        setErr(t.showLoadFailed);
        setFailedSeason(n);
        return [];
      } finally {
        setLoading(null);
      }
    },
    [episodesBySeason, showTmdbId, t.showLoadFailed, loadRatings],
  );

  // الموسم المفتوح افتراضياً يُحمَّل من هنا لا من الخادم: الصفحة كانت
  // تنتظر رحلة TMDB تسلسلية له قبل أول بايت — الآن الترويسة ترسم فوراً
  // وهيكل الحلقات يظهر ريثما يصل الموسم
  const bootRef = useRef(false);
  useEffect(() => {
    if (bootRef.current) return;
    bootRef.current = true;
    if (open != null && !episodesBySeason[open] && !guestRef.current) {
      // تأجيلُ microtask واحد: تغيير الحالة لا يقع متزامناً داخل جسد
      // الـeffect فلا يفتح سلسلة رسمٍ متتابعة — والجلب يبدأ في نفس اللحظة
      void Promise.resolve().then(() => loadSeason(open));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function toggleOpen(n: number) {
    if (open === n) {
      setOpen(null);
      return;
    }
    /* D-1058 — موسمٌ بلا حلقاتٍ معلَنة ولا مبثوثة لا يُفتح: لا شيءَ يُجلب ولا صندوقَ فارغاً يُرسم — سطرُه يكفي */
    const sum = summaries.find((s) => s.season_number === n);
    if (sum && sum.episode_count === 0 && sum.aired_count === 0) return;
    setOpen(n);
    if (!episodesBySeason[n]) void loadSeason(n);
  }

  /**
   * كل الحلقات المعروضة حتى حلقة معيّنة، مرتّبة زمنياً.
   * المواسم السابقة تُشتقّ من عدد حلقاتها المعروضة (بلا تحميل)، والموسم
   * الحالي من حلقاته المحمّلة فعلاً.
   */
  const airedUpTo = useCallback(
    (season: number, episode: number) => {
      const list: { season: number; episode: number; runtime: number | null }[] = [];
      for (const s of summaries) {
        if (s.season_number > season) break;
        const loaded = episodesBySeason[s.season_number];
        // فهرسة الحلقات المحمّلة مرة واحدة بدل بحثٍ خطّي داخل حلقة —
        // كانت O(n²) على مواسم الأنمي الطويلة
        const byNum = loaded ? new Map(loaded.map((x) => [x.episode_number, x])) : null;
        /* 🔴 🆕 **وأرقامُ المواسم غير المحمّلة من نافذتها لا من ١**
           (D-603): في الترقيم المطلق كان هذا المسارُ يكتب للمواسم
           السابقة صفوفاً بأرقامٍ نسبيّةٍ (١..١٩٧ لوانو) **لا تطابق
           حلقةً معروضةً أبداً** — **وهو بالضبط ما زرع أشباحَ بيانات
           خالد.** النافذةُ من `seasonBounds`، والعدُّ كما كان. */
        const b = seasonBounds.get(s.season_number);
        const first = absolute && b ? b.lo : 1;
        const count =
          s.season_number === season
            ? episode - first + 1
            : Math.min(s.aired_count, s.episode_count);
        for (let i = 0; i < count; i++) {
          const e = first + i;
          const ep = byNum?.get(e);
          if (s.season_number === season && ep && !hasAired(ep.air_date)) continue;
          /* D-1619 — «٣أ»: الفلرُ المخفيُّ لا يُختم — هنا البابُ الواحد لـ«حتى هنا» و«الموسم/الجزء كامل» */
          if (skip?.has(episodeKey(s.season_number, e))) continue;
          list.push({ season: s.season_number, episode: e, runtime: ep?.runtime ?? defaultRuntime });
        }
      }
      return list;
    },
    [summaries, episodesBySeason, defaultRuntime, absolute, seasonBounds, skip],
  );

  // مواسم بمئات الحلقات لا تُرسم دفعة واحدة: ١٥٠ صفاً ثم زرّ للبقية
  const CHUNK = 150;
  const [shownAll, setShownAll] = useState<Set<number>>(new Set());

  function toggleOne(season: number, ep: TrackerEpisode) {
    /* 🆕 T598 — زائرٌ بلا جلسة يُدعى إلى الدخول قبل أن يتحرّك شيء: كان الفعلُ يُرسَم ثمّ يتراجع بخطأٍ قد يُقنَّع في الإنتاج */
    if (!hasAuthCookie()) return void openLoginGate();
    const key = episodeKey(season, ep.episode_number);
    const next = !watched.has(key);
    tap(10);

    setErr(null);

    // عند التأشير: تُعتبر كل الحلقات السابقة مشاهَدة أيضاً
    if (next) {
      const upTo = airedUpTo(season, ep.episode_number);
      const toMark = upTo.filter((o) => !watched.has(episodeKey(o.season, o.episode)));
      const before = watched;

      setWatched((prev) => {
        const s = new Set(prev);
        for (const o of upTo) s.add(episodeKey(o.season, o.episode));
        return s;
      });

      // فشل الكتابة (حدّ المعدّل مثلاً) يعيد العلامات لحالها ويقول لماذا —
      // كان الاستثناء يهرب من startTransition إلى error boundary فتُستبدل
      // الصفحة كلها بشاشة خطأ، والعلامة المتفائلة تبقى كاذبة للجلسة كلها
      start(async () => {
        try {
          if (toMark.length > 1) {
            await runOrQueue("watchUpTo", { showTmdbId, episodes: toMark, ...followMeta() });
          } else {
            await runOrQueue("toggleEpisode", {
              showTmdbId,
              season,
              episode: ep.episode_number,
              runtime: ep.runtime,
              watched: true,
              ...followMeta(),
            });
          }
          /* **ورقةُ «ما تقييمك لها؟» فور التأشير** (D-192 — توسيعُ D-158
             إلى الحلقات، طلب أحمد: «أي وقت أحطّ علامة صحّ على فيلم أو
             حلقة تطلع فوجهي رسالة التقييم والتعليق، بحيث نساعدهم على
             التفاعل»).

             **وأربعةُ قيودٍ ترثها عن D-158 حرفاً بحرف، وهي ما يجعلها
             عوناً لا مضايقة:**
             ١) **بعد الختم لا قبله** — لو سبقت الكتابة لصارت شرطاً
                للمشاهدة، والمشاهدةُ لا تنتظر رأياً.
             ٢) **عرضٌ لا تأكيد** — الورقة تُغلق بلا حفظٍ ولا يتغيّر شيء،
                فلا تنقض D-047 («لا حوارَ تأكيدٍ على فعلٍ قابلٍ للعكس»).
             ٣) **ومن قيّمها من قبلُ لا يُسأل** — إعادةُ السؤال عن رأيٍ
                مكتوبٍ إهانةٌ صغيرة، والشرطُ أدناه هو كلُّ الفرق.
             ٤) **ولا تُفتح عند إلغاء التأشير** — الفرعُ الآخر أدناه.

             **وحدُّها الخامس يخصّ الحلقات وحدها:** التأشير قد يختم
             حلقاتٍ سابقةً معه (`watchUpTo`)، **والسؤالُ عن التي لمسها
             هو وحدها** — لا عن عشرٍ ختمها المرورُ. */
          if (!myRatings.has(key)) {
            setRateTarget({
              season,
              episode: ep.episode_number,
              name: ep.name,
              runtime: ep.runtime ?? defaultRuntime,
              rating: null,
              review: null,
            });
          }
        } catch (e) {
          setWatched(before);
          setErr((e as Error).message);
        }
      });
      return;
    }

    /* 🔴 D-1149 — **عند إلغاء التأشير: هذه الحلقةُ وكلُّ ما بعدها — في موسمها وفي المواسم التالية** (طلبُ أحمد
       بتسجيل، ٢٧ سبتمبر: «إذا شلت حلقة ١ كل اللي تحتها تنشال»، ثمّ «أريده يعبر المواسم») — عكسُ `airedUpTo`: «لم
       أشاهد من هنا». والخاصّاتُ (الموسم ٠) لا تُمسّ من موسمٍ عاديّ كما لا يختمها التأشير. ⚠️ ضغطةٌ على الحلقة ١
       من الموسم الأوّل تمسح المسلسلَ كلَّه — اختيارُه بعد أن عُرض عليه. والتطبيقُ مثلُها (`SeasonAccordion`). */
    const later: { s: number; e: number }[] = [];
    for (const k of watched) {
      const [ks, ke] = k.split(":").map(Number);
      if (!Number.isFinite(ks) || !Number.isFinite(ke)) continue;
      if ((ks === season && ke >= ep.episode_number) || (season !== 0 && ks > season)) later.push({ s: ks, e: ke });
    }
    const beforeUnmark = watched;
    setWatched((prev) => {
      const s = new Set(prev);
      s.delete(key);
      for (const o of later) s.delete(episodeKey(o.s, o.e));
      return s;
    });
    start(async () => {
      try {
        if (later.length > 1) {
          await runOrQueue("unmarkEpisodes", { showTmdbId, episodes: later });
          return;
        }
        await runOrQueue("toggleEpisode", {
          showTmdbId,
          season,
          episode: ep.episode_number,
          runtime: ep.runtime,
          watched: false,
        });
      } catch (e) {
        setWatched(beforeUnmark);
        setErr((e as Error).message);
      }
    });
  }

  function toggleSeason(s: SeasonSummary, mark: boolean) {
    if (!hasAuthCookie()) return void openLoginGate();
    setErr(null);
    start(async () => {
      const eps = await loadSeason(s.season_number);
      const aired = eps.filter((e) => hasAired(e.air_date) && !(mark && skip?.has(episodeKey(s.season_number, e.episode_number))));
      if (!aired.length) return;
      const before = watched;
      /* 🆕 **«الموسم كله» يختم ما قبله أيضاً** (D-785، طلبُ أحمد: «إذا
         حطيت صح على جزء كل الي قبله ينحط صح عليها، وبعدها بكيفي أقدر
         أشيل الصح من الثاني لو ماشفته أو حاب أعيده»).
         🔑 **والقاعدةُ قائمةٌ لا مخترعة**: تأشيرُ الحلقةِ يختم سابقاتها
         منذ يومه (`airedUpTo` — والجملةُ فوق القائمة تقولها) — **وكان
         زرُّ الموسم البابَ الوحيدَ الذي لا يطيعها**: بابان لفعلِ
         «شاهدتُ حتى هنا» بقاعدتين (D-145).
         ⚠️ **والقائمةُ نفسُها لا نسخةٌ منها**: السابقون من `airedUpTo`
         بحدِّ «قبل أوّل حلقات هذا الموسم» (صفرُ حلقاتٍ منه — والنافذةُ
         من `seasonBounds` للترقيم المطلق، درسُ D-603)، وحلقاتُ الموسم
         نفسِه من جلبته الطازجة بأزمانها الحقيقيّة.
         ⚠️ **والإزالةُ تبقى موسمَها وحدَه** (الفرعُ الآخر لم يُمسّ) —
         وهو نصُّ طلبه الثاني حرفاً. */
      const b = seasonBounds.get(s.season_number);
      const first = absolute && b ? b.lo : 1;
      const prior = mark
        ? airedUpTo(s.season_number, first - 1).filter(
            (o) =>
              o.season !== s.season_number &&
              !watched.has(episodeKey(o.season, o.episode)),
          )
        : [];
      setWatched((prev) => {
        const set = new Set(prev);
        for (const o of prior) set.add(episodeKey(o.season, o.episode));
        for (const e of aired) {
          const key = episodeKey(s.season_number, e.episode_number);
          if (mark) set.add(key);
          else set.delete(key);
        }
        return set;
      });
      try {
        await runOrQueue("setSeasonWatched", {
          showTmdbId,
          ...(mark ? followMeta() : {}),
          episodes: [
            ...prior,
            ...aired.map((e) => ({
              season: s.season_number,
              episode: e.episode_number,
              runtime: e.runtime,
            })),
          ],
          watched: mark,
        });
        /* 🆕 **والسؤالُ بعد الفعل** (D-798، حكمُ أحمد): **التأشيرُ وقع
           فوراً** — والورقةُ تصحّح التاريخَ لا تحجزه. **ولا تظهر عند
           الإزالة** (`mark`)، **ولا لحلقةٍ واحدة**: هذا مسارُ الموسم
           الكامل وحدَه، وهو نصُّ شرطه. */
        if (mark) {
          const touched = [
            ...new Set([s.season_number, ...prior.map((o) => o.season)]),
          ].sort((a, b) => a - b);
          setAskWhen({
            seasons: touched,
            episodes: [...prior.map((o) => ({ s: o.season, e: o.episode })), ...aired.map((e) => ({ s: s.season_number, e: e.episode_number }))],
          });
        }
      } catch (e) {
        setWatched(before);
        setErr((e as Error).message);
      }
    });
  }


  /* 🆕 D-1618 — الجزءُ المفتوح لكلِّ موسمٍ مقسَّم (غيابُ المفتاح = الافتراض: أوّلُ جزءٍ لم يكتمل — حيث يقف القارئ) */
  const [partOpen, setPartOpen] = useState<Record<number, number | null>>({});
  /* T815 — قائمةُ ⋯ المفتوحة على رأس جزءٍ («موسم:جزء») — واحدةٌ في كلِّ لحظة */
  const [partMenu, setPartMenu] = useState<string | null>(null);
  /* D-1622 — عدّاداتُ الجزء بعد المخفيّ: رأسُه والافتراضُ بالعدّ نفسِه (وإلّا فتح الذهبيُّ جزءاً يقول رأسُه إنّه كامل) */
  const partCounts = (s: SeasonSummary, p: SeasonPart) => {
    const pf = s.first_episode ?? 1;
    const pa = partAired(p, pf, s.aired_count) - (skip ? countKeys(skip, s.season_number, p.first, Math.min(p.last, pf + s.aired_count - 1)) : 0);
    const pw = Math.min(
      partWatched(p, s.season_number, watched) - (skip ? countKeys([...watched].filter((k) => skip.has(k)), s.season_number, p.first, p.last) : 0),
      pa || p.last - p.first + 1,
    );
    return { pa, pw };
  };
  const defaultPart = (s: SeasonSummary): number | null => {
    const i = (s.parts ?? []).findIndex((p) => {
      const { pa, pw } = partCounts(s, p);
      return pw < pa;
    });
    return i >= 0 ? i : null;
  };

  /**
   * 🆕 D-1618 — **«الجزء كامل»**: حلقاتُ الجزء المبثوثة. ولا ورقةَ «متى شاهدتها» (D-798): تلك تؤرّخ موسماً كاملاً.
   * 🆕 D-1623 — **الجزءُ وحدَه لا ما قبله** (أحمد ٢ نوفمبر — «٢ب»، توحيداً على التطبيق): كان يختم ما قبله كـ«الموسم كامل» (D-785)
   * فضغطةٌ على الجزء ١٣ من كونان تؤشّر ١٣٠٠ حلقة. «حتى هنا» على الحلقة يبقى بابَ «شاهدتُ كلَّ ما قبل».
   */
  function togglePart(s: SeasonSummary, part: SeasonPart, mark: boolean) {
    if (!hasAuthCookie()) return void openLoginGate();
    setErr(null);
    start(async () => {
      const eps = await loadSeason(s.season_number);
      const own = eps.filter((e) => e.episode_number >= part.first && e.episode_number <= part.last && hasAired(e.air_date) && !(mark && skip?.has(episodeKey(s.season_number, e.episode_number))));
      if (!own.length) return;
      const before = watched;
      setWatched((prev) => {
        const set = new Set(prev);
        for (const e of own) {
          const key = episodeKey(s.season_number, e.episode_number);
          if (mark) set.add(key);
          else set.delete(key);
        }
        return set;
      });
      try {
        await runOrQueue("setSeasonWatched", {
          showTmdbId,
          ...(mark ? followMeta() : {}),
          episodes: own.map((e) => ({ season: s.season_number, episode: e.episode_number, runtime: e.runtime })),
          watched: mark,
        });
      } catch (e) {
        setWatched(before);
        setErr((e as Error).message);
      }
    });
  }

  /* بطاقةُ الموسم — `flat` داخل صندوق «مواسم شاهدتها» (بلا إطارٍ ثانٍ) — D-1500 */
  const seasonCard = (s: SeasonSummary, flat = false) => {
          const isOpen = open === s.season_number;
          const episodes = episodesBySeason[s.season_number];
          /* D-1619 — المبثوثُ والمشاهَدُ بلا الفلر المخفيّ */
          const sAired = s.aired_count - airedSkip(s);
          const seasonWatched = Math.min(
            (watchedPerSeason.get(s.season_number) ?? 0) - watchedSkip(s.season_number),
            sAired || s.episode_count,
          );
          const allWatched = sAired > 0 && seasonWatched >= sAired;

          /* صفُّ الحلقة — للقائمة الواحدة ولحلقات الجزء المفتوح (D-1618) */
          const epRow = (e: TrackerEpisode) => {
            const key = episodeKey(s.season_number, e.episode_number);
            const isWatched = watched.has(key);
            const epAired = hasAired(e.air_date);
            return (
              <li
                key={e.episode_number}
                className={`flex items-center gap-3 px-3.5 py-2.5 transition-colors ${
                  !epAired ? "opacity-50" : "active:bg-surface-2"
                }`}
              >
                <button
                  disabled={!epAired}
                  onClick={() => toggleOne(s.season_number, e)}
  /* مساحة اللمس ٤٤ بكسلاً والمربّع المرئي ٢٠: الإصبع لا يصيب
     مربّعاً بعرض ٢٠ بكسلاً في صفٍّ مزدحم، والهامش السالب يمنع
     الحشوة من إزاحة الصف */
                  className={`shrink-0 w-11 h-11 -my-2.5 -ms-2.5 grid place-items-center ${
                    !epAired ? "cursor-not-allowed" : ""
                  }`}
                  aria-pressed={isWatched}
                  aria-label={`${t.markWatchedAria} — ${e.episode_number}. ${e.name}`}
                >
                  {/* صحٌّ رفيع داخل دائرة تختفي عند التأشير — أخفّ
                      بصرياً من مربّع مملوء يتكرّر مئات المرّات */}
                  <span
                    className={`w-[22px] h-[22px] rounded-full border-[1.5px] grid place-items-center transition-colors ${
                      isWatched
                        ? "border-transparent text-[color:var(--success)]"
                        : "border-border text-transparent hover:border-accent/50"
                    }`}
                  >
                    {isWatched && (
                      <Icon
                        name="check-line"
                        size={16}
                        strokeWidth={2.2}
                        className="check-pop"
                      />
                    )}
                  </span>
                </button>

                {/* صورة أصغر: كانت ٦٤ بكسلاً عرضاً فيصير الصف ١٢٦ بكسلاً،
                    واثنتا عشرة حلقة = ألف ونصف بكسل من التمرير.
                    المصغّرة هنا للتعرّف لا للمشاهدة. */}
                {/* `next/image` لا وسمَ صورةٍ خام: الخام يطلب TMDB
                    من المتصفّح مباشرةً وكان لا يظهر عند المستخدم،
                    بينما بقيّةُ صور التطبيق تمرّ به من نطاقنا */}
                {/* 🆕 T815 — **أكبر وفيها IMDb** (أحمد ٧ ديسمبر «ل» و«IMDB وسط الصورة اعتمده»، والويبُ مع التطبيق «٤ب»):
                    ١٠٨ بدل ٥٦ على الهاتف و١٢٨ بدل ٨٠ على الواسع، و`w300` تكفيهما */}
                <span className="relative shrink-0 w-[108px] sm:w-32 aspect-video rounded-lg overflow-hidden bg-surface-2 border border-white/[0.06]">
                  {e.still_path ? (
                    <Image
                      src={`${IMG}/w300${e.still_path}`}
                      alt=""
                      fill
                      sizes="(max-width: 640px) 108px, 128px"
                      className="object-cover"
                    />
                  ) : showBackdropPath ? (
                    /* 🆕 D-1255 — حلقةٌ بلا صورة تلبس خلفيّةَ العمل **باهتةً** (طلبُ أحمد واختيارُه):
                       نصفُ شفافيّةٍ يقول «بديلٌ لا صورةُ الحلقة». بلا خلفيّةٍ يبقى رمزُ الفيلم. */
                    <Image
                      src={`${IMG}/w300${showBackdropPath}`}
                      alt=""
                      fill
                      sizes="(max-width: 640px) 108px, 128px"
                      className="object-cover opacity-50"
                    />
                  ) : (
                    <span
                      className="w-full h-full grid place-items-center text-muted text-sm"
                      aria-hidden
                    >
                      <Icon name="film" size={14} />
                    </span>
                  )}
                  {/* القاعدةُ كما كانت (D-1501 · D-093): الرقمُ على المشاهَدة أو بعد الكشف، بشعاره — وTMDB رماديٌّ حين لا IMDb (D-1554) */}
                  {(showRatings || isWatched) && (typeof e.imdb_rating === "number" || typeof e.tmdb_rating === "number") && (
                    /* بلا `dir="ltr"` على الشارة: كان يقلب `end-0` إلى اليمين في العربيّة (مراجعةُ الوكيل) — فتجلس في الزاوية
                       المقابلة للبداية في الاتّجاهين، وترتيبُها «8.7 IMDb» كالتطبيق */
                    <span
                      className="absolute bottom-0 end-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-ss-lg bg-black/80 text-[11px] font-bold tabular-nums text-white"
                      role="img"
                      aria-label={typeof e.imdb_rating === "number" ? `IMDb ${e.imdb_rating.toFixed(1)}` : `TMDB ${(e.tmdb_rating as number).toFixed(1)}`}
                    >
                      {typeof e.imdb_rating === "number" ? (
                        <>
                          <ImdbMark className="text-[8px]" />
                          {e.imdb_rating.toFixed(1)}
                        </>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-white/70">
                          <TmdbMark muted className="text-[8px]" />
                          {(e.tmdb_rating as number).toFixed(1)}
                        </span>
                      )}
                    </span>
                  )}
                </span>

                <div className="flex-1 min-w-0">
                  {/* 🆕 T815 — «ب»: العنوانُ سطرٌ واحدٌ يُقصّ بلا نقاط (أحمد ٧ ديسمبر «سطر واحد بدون نقاط») — النقاطُ تقول
                      «هناك المزيد» ولا مزيدَ يُفتح هنا؛ والقصُّ الصامتُ يُبقي الصفَّ بارتفاعٍ واحد مهما طال الاسم */}
                  <p className="text-14 font-semibold leading-snug whitespace-nowrap overflow-hidden">
                    <span className="text-muted font-medium tabular-nums">
                      {e.episode_number}.
                    </span>{" "}
                    {e.name}
                  </p>
                  {/* 🆕 T815 — «١ب»: النجمةُ في آخر سطر التاريخ (توأمُ التطبيق)، ووسمُ الفلر بينهما (D-1619) */}
                  <div className="mt-1 flex items-center gap-2 min-h-6">
                    <span className="min-w-0 truncate text-12 text-muted tabular-nums">{metaLine(e, epAired, t)}</span>
                    {filler?.has(key) ? (
                      <span className="shrink-0 text-[10px] font-bold text-accent-2">{FILLER_WORDS[locale].tag}</span>
                    ) : mixed?.has(key) ? (
                      <span className="shrink-0 text-[10px] font-bold text-muted">{FILLER_WORDS[locale].mixedTag}</span>
                    ) : null}
                    {/* **تقييمي أنا — بابٌ دائم لا يظهر بضغطة كشف** (D-139): زرّ كشف التقييمات يخصّ أرقام IMDb لأنها حرقٌ
                        محتمل لحلقةٍ لم تُشاهَد؛ أما رأيك أنت فليس حرقاً عليك. والحلقة التي لم تُبثّ لا تُقيَّم. */}
                    {epAired && (() => {
                      const mine = myRatings.get(key);
                      return (
                        <button
                          type="button"
                          onClick={() => {
                            tap(8);
                            setRateTarget({
                              season: s.season_number,
                              episode: e.episode_number,
                              name: e.name,
                              runtime: e.runtime ?? defaultRuntime,
                              rating: mine?.rating ?? null,
                              review: mine?.review ?? null,
                              spoiler: !!mine?.spoiler,
                            });
                          }}
                          aria-label={mine ? `${t.myRatingRow} ${mine.rating}` : t.epRateAria(s.season_number, e.episode_number)}
                          /* مساحةُ لمسٍ ٤٠ بهامشٍ سالب: السطرُ يبقى ٢٤ والإصبعُ يصيب */
                          className="ms-auto shrink-0 -my-2 -me-2 inline-flex items-center justify-center gap-1 min-w-10 min-h-10 px-1.5 font-bold tabular-nums rounded-lg hover:bg-surface-2 transition"
                        >
                          {/* نجمةُ صفحة العمل (T731): ممتلئةٌ ورقمي، ومجوّفةٌ بلون التمييز لحلقةٍ شاهدتها ولم تقيّمها
                              («يوضح هل قيّمت الحلقة أو لا»)؛ وغيرُ المشاهَدة تبقى بابَها الباهت الدائم (D-139) */}
                          {mine ? (
                            <>
                              <Icon name="star" size={14} className="fill-current text-accent" />
                              <span className="text-14 text-accent">{mine.rating}</span>
                            </>
                          ) : (
                            <Icon
                              name="star"
                              size={17}
                              strokeWidth={1.8}
                              className={isWatched ? "text-accent" : "text-muted/40 hover:text-muted transition"}
                            />
                          )}
                        </button>
                      );
                    })()}
                  </div>
                </div>
              </li>
            );
          };

          /* 🆕 T815 — «٢»: عملٌ كلُّه موسمٌ واحدٌ مقسَّمٌ أجزاءً (كونان) يُرتَّب كالمسلسلات (أحمد ٧ ديسمبر «الانميات ماترتب
             مثل المسلسلات»): كلُّ جزءٍ بطاقةٌ برأس الموسم نفسِه — العنوانُ والعدُّ و«شاهدت الجزء» — وحلقاتُه داخلها.
             ⚖️ «٢أ»: الجزءُ المكتمل يقول «✓ مكتمل» والإلغاءُ في قائمة ⋯ — زرُّ إلغاءٍ ظاهرٌ على عشرات الأجزاء المكتملة
             يدعو إلى ضغطةٍ تمحو مئات الحلقات */
          if (solo && s.parts?.length) {
            const cur = partOpen[s.season_number] === undefined ? defaultPart(s) : partOpen[s.season_number];
            return (
              <div key={s.season_number} className="space-y-3">
                {s.parts.map((p, i) => {
                  const { pa, pw } = partCounts(s, p);
                  const pDone = pa > 0 && pw >= pa;
                  const pOpen = cur === i;
                  const menuKey = `${s.season_number}:${i}`;
                  return (
                    <div key={p.first} className="rounded-2xl border border-border bg-surface overflow-hidden">
                      <div className="flex items-center gap-2 px-3.5 py-1">
                        <button
                          type="button"
                          onClick={() => {
                            setPartOpen((prev) => ({ ...prev, [s.season_number]: pOpen ? null : i }));
                            /* فتحُ جزءٍ والموسمُ لم يُجلب (كلُّ الأجزاء كانت مكتملةً فلم يُفتح شيء) يجلبه — وإلّا بقي الهيكل */
                            if (!pOpen && !episodes && loading !== s.season_number) void loadSeason(s.season_number);
                          }}
                          aria-expanded={pOpen}
                          className="flex-1 min-w-0 flex items-center gap-2.5 text-start py-2.5 -my-1"
                        >
                          <Icon
                            name="chevron-down"
                            size={16}
                            className={`shrink-0 text-muted transition-transform duration-300 ${pOpen ? "" : "-rotate-90 rtl:rotate-90"}`}
                          />
                          <span className="min-w-0 truncate font-semibold text-15">{partTitle(p, i, locale)}</span>
                          <span className="shrink-0 text-xs text-muted tabular-nums" dir="ltr">
                            {pa > 0 ? `${pw}/${pa}` : `${p.first}–${p.last}`}
                          </span>
                          {pOpen && loading === s.season_number && <span className="text-xs text-muted">{t.loadingLabel}</span>}
                        </button>
                        {pDone ? (
                          <span className="shrink-0 inline-flex items-center gap-1 text-xs font-semibold text-[color:var(--success)] px-1">
                            <Icon name="check-line" size={16} strokeWidth={2.2} />
                            {t.seasonDoneTag}
                          </span>
                        ) : pa > 0 ? (
                          <button
                            type="button"
                            onClick={() => togglePart(s, p, true)}
                            className="shrink-0 text-xs font-semibold px-2.5 py-2 rounded-lg transition text-accent-2 hover:bg-accent-2/10"
                          >
                            {PART_WORDS[locale].mark}
                          </button>
                        ) : null}
                        {pw > 0 && (
                          <span className="relative shrink-0">
                            <button
                              type="button"
                              aria-haspopup="menu"
                              aria-expanded={partMenu === menuKey}
                              aria-label={`${partTitle(p, i, locale)} — ${PART_WORDS[locale].menu}`}
                              onClick={() => setPartMenu((m) => (m === menuKey ? null : menuKey))}
                              className="-me-2 w-10 h-10 grid place-items-center rounded-lg text-muted hover:text-foreground hover:bg-surface-2 transition"
                            >
                              <Icon name="dots" size={18} />
                            </button>
                            <Dropdown open={partMenu === menuKey} onClose={() => setPartMenu(null)} align="end">
                              <DropdownRow
                                icon="trash"
                                tone="danger"
                                label={t.seasonUndo}
                                onClick={() => {
                                  setPartMenu(null);
                                  togglePart(s, p, false);
                                }}
                              />
                            </Dropdown>
                          </span>
                        )}
                      </div>
                      {pOpen && (
                        <div className="acc-in">
                          {!episodes && failedSeason === s.season_number && loading !== s.season_number ? (
                            <div className="flex justify-center border-t border-border px-3.5 py-4">
                              <button
                                type="button"
                                onClick={() => {
                                  setFailedSeason(null);
                                  setErr(null);
                                  void loadSeason(s.season_number);
                                }}
                                className={chipClass(false, "sm")}
                              >
                                {t.errorRetry}
                              </button>
                            </div>
                          ) : (
                            <ul className="divide-y divide-[color:var(--divider)] border-t border-border">
                              {episodes
                                ? episodes
                                    .filter((e) => e.episode_number >= p.first && e.episode_number <= p.last && !skip?.has(episodeKey(s.season_number, e.episode_number)))
                                    .map(epRow)
                                : Array.from({ length: Math.min(p.last - p.first + 1, 6) }, (_, k) => (
                                    <li key={k} className="flex items-center gap-3 px-3.5 py-2.5">
                                      <span className="skeleton shrink-0 w-[22px] h-[22px] rounded-full" />
                                      <span className="skeleton shrink-0 w-[108px] sm:w-32 aspect-video rounded-lg" />
                                      <span className="skeleton h-3 flex-1 rounded" />
                                    </li>
                                  ))}
                            </ul>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          }

          return (
            <div
              key={s.season_number}
              className={flat ? "border-t border-border" : "rounded-2xl border border-border bg-surface overflow-hidden"}
            >
              <div className="flex items-center gap-2 px-3.5 py-1">
                  <button
                    onClick={() => toggleOpen(s.season_number)}
                    aria-expanded={isOpen}
                    aria-label={t.seasonToggleAria(s.season_number)}
                    className="flex-1 flex items-center gap-2.5 text-start py-2.5 -my-1"
                  >
                    <Icon
                      name="chevron-down"
                      size={16}
                      className={`text-muted transition-transform duration-300 ${isOpen ? "" : "-rotate-90 rtl:rotate-90"}`}
                    />
                    <span className="font-semibold text-15">
                      {s.name || t.seasonLabel(s.season_number)}
                    </span>
                    {/* 🔴 D-1050 — **موسمٌ لم يُبثّ منه شيء لا يُكتب «0/0»** (تكافؤُ التطبيق: D-1029 ثمّ D-1039 بعد بلاغ أحمد
                        «وصل ولم تُعالَج»): «٠ من ٠» كسرٌ بلا معنى يُقرأ عطلاً. مكانَه **عددُ حلقاته المعلَن**، وفي طرف السطر
                        (حيث «الموسم كامل» الغائبُ أصلاً) **موعدُه، وإلّا «قريباً»** — السطرُ يقول دائماً لماذا هو فارغ. */}
                    {s.aired_count > 0 ? (
                      <span className="text-xs text-muted tabular-nums" dir="ltr">
                        {seasonWatched}/{sAired}
                      </span>
                    ) : s.episode_count > 0 ? (
                      <span className="text-xs text-muted tabular-nums">{t.episodesCount(s.episode_count)}</span>
                    ) : null /* D-1058 — صفرُ حلقاتٍ لا يُكتب «٠ حلقات»؛ طرفُ السطر يقول الموعدَ أو «قريباً» */}
                    {loading === s.season_number && (
                      <span className="text-xs text-muted">{t.loadingLabel}</span>
                    )}
                    {/* الموسم المكتمل يحمل صحّاً رفيعاً هادئاً في طرفه */}
                    {allWatched && (
                      <Icon
                        name="check-line"
                        size={16}
                        strokeWidth={2.2}
                        className="ms-auto text-[color:var(--success)]"
                      />
                    )}
                  </button>
                  {s.aired_count === 0 && (
                    <span className="shrink-0 text-xs text-muted tabular-nums px-2.5 py-2">
                      {s.air_date
                        ? s.air_date > today()
                          ? t.airsOn(formatDateShort(s.air_date, t))
                          : formatDateShort(s.air_date, t)
                        : t.comingSoon}
                    </span>
                  )}
                  {s.aired_count > 0 && (
                    <button
                      onClick={() => toggleSeason(s, !allWatched)}
                      className={`shrink-0 text-xs font-semibold px-2.5 py-2 rounded-lg transition ${
                        allWatched
                          ? "text-muted hover:text-foreground hover:bg-surface-2"
                          : "text-accent-2 hover:bg-accent-2/10"
                      }`}
                    >
                      {allWatched ? t.seasonUndo : t.seasonAll}
                    </button>
                  )}
                </div>

              {/* ⚖️ D-1251 — خيطُ تقدّم الموسم حُذف بكلمة أحمد («الخط الأصفر على كل سيزون ما أبغاه»، التطبيقُ
                  والويبُ معاً): العدُّ بجانب الاسم والصحُّ الأخضرُ يقولان ما كان يقوله، وشريطُ التقدّم الكلّيِّ فوق باقٍ. */}

              {isOpen && (
                <div className="acc-in">
                  {!episodes && failedSeason === s.season_number && loading !== s.season_number ? (
                    <div className="flex justify-center border-t border-border px-3.5 py-4">
                      <button
                        type="button"
                        onClick={() => {
                          setFailedSeason(null);
                          setErr(null);
                          void loadSeason(s.season_number);
                        }}
                        className={chipClass(false, "sm")}
                      >
                        {t.errorRetry}
                      </button>
                    </div>
                  ) : !episodes ? (
                    <ul className="divide-y divide-[color:var(--divider)] border-t border-border">
                      {Array.from({ length: Math.min(s.episode_count, 6) }, (_, i) => (
                        <li key={i} className="flex items-center gap-3 px-3.5 py-2.5">
                          <span className="skeleton shrink-0 w-[22px] h-[22px] rounded-full" />
                          <span className="skeleton shrink-0 w-[108px] sm:w-32 aspect-video rounded-lg" />
                          <span className="skeleton h-3 flex-1 rounded" />
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <ul className="divide-y divide-[color:var(--divider)] border-t border-border">
                      {s.parts?.length
                        ? s.parts.map((p, i) => {
                            /* 🆕 D-1618 — الجزءُ رأسٌ كرأس الموسم يُفتح على حلقاته وحدَها (تكافؤُ التطبيق) */
                            const { pa, pw } = partCounts(s, p);
                            const pDone = pa > 0 && pw >= pa;
                            const pOpen = (partOpen[s.season_number] === undefined ? defaultPart(s) : partOpen[s.season_number]) === i;
                            return (
                              <li key={p.first}>
                                <div className="flex items-center gap-2 px-3.5">
                                  <button
                                    onClick={() => setPartOpen((prev) => ({ ...prev, [s.season_number]: pOpen ? null : i }))}
                                    aria-expanded={pOpen}
                                    className="flex-1 min-w-0 flex items-center gap-2.5 text-start py-2.5"
                                  >
                                    <Icon
                                      name="chevron-down"
                                      size={14}
                                      className={`shrink-0 text-muted transition-transform duration-300 ${pOpen ? "" : "-rotate-90 rtl:rotate-90"}`}
                                    />
                                    <span className="min-w-0 flex flex-col">
                                      <span className="truncate font-semibold text-sm">{partTitle(p, i, locale)}</span>
                                      <span className="text-xs text-muted tabular-nums" dir="ltr">
                                        {`${p.first}–${p.last}`}
                                        {pa > 0 ? ` · ${pw}/${pa}` : ""}
                                      </span>
                                    </span>
                                  </button>
                                  {pa > 0 && (
                                    <button
                                      onClick={() => togglePart(s, p, !pDone)}
                                      className={`shrink-0 text-xs font-semibold px-2.5 py-2 rounded-lg transition ${
                                        pDone ? "text-muted hover:text-foreground hover:bg-surface-2" : "text-accent-2 hover:bg-accent-2/10"
                                      }`}
                                    >
                                      {pDone ? PART_WORDS[locale].undo : PART_WORDS[locale].all}
                                    </button>
                                  )}
                                </div>
                                {pOpen && (
                                  <ul className="divide-y divide-[color:var(--divider)] border-t border-border">
                                    {episodes.filter((e) => e.episode_number >= p.first && e.episode_number <= p.last && !skip?.has(episodeKey(s.season_number, e.episode_number))).map(epRow)}
                                  </ul>
                                )}
                              </li>
                            );
                          })
                        : (shownAll.has(s.season_number) ? episodes : episodes.slice(0, CHUNK)).filter((e) => !skip?.has(episodeKey(s.season_number, e.episode_number))).map(epRow)}
                      {!s.parts?.length && !shownAll.has(s.season_number) && episodes.length > CHUNK && (
                        <li>
                          <button
                            onClick={() =>
                              setShownAll((prev) => new Set(prev).add(s.season_number))
                            }
                            className="w-full py-3 text-14 font-bold text-accent hover:bg-surface-2 transition"
                          >
                            {t.showRestEps(episodes.length - CHUNK)}
                          </button>
                        </li>
                      )}
                    </ul>
                  )}
                </div>
              )}
            </div>
          );
  };

  return (
    <div>
      {/* 🆕 **التلميحُ الأوّلُ في الترتيب لأنّه أقوى ما يُجهَل** (D-852):
          **«شاهدتُ حتى هنا» والموسمُ الكامل يختصران عشراتِ الضغطات** —
          **ومن لا يعرفهما يؤشّر حلقةً حلقة** ويظنّ التطبيقَ بطيئاً.
          ⚠️ **ويُقرأ مرّةً ثمّ يصمت للأبد** (`OneTimeHint`) — لا صفٌّ
          دائمٌ يشرح، **وشرحٌ لا يصمت يصير أثاثاً.** */}
      <OneTimeHint id="episode-bulk" text={t.hintEpisodeBulk} closeLabel={t.closeLabel} />
      <div className="mb-5">
        <div className="flex items-center justify-between text-sm mb-2">
          <span className="text-muted">{t.watchedOf(watchedAired, shownTotal)}</span>
          <span className="font-semibold text-accent-2">{progress}%</span>
        </div>
        <div className="h-1.5 rounded-full bg-surface-2 overflow-hidden">
          {/* scaleX لا width: تحريك width يعيد التخطيط كل إطار — التحويل
              يجري على المركّب. نقطة الأصل من جهة البداية في الاتجاهين */}
          <div
            className="h-full w-full rounded-full bg-accent origin-left rtl:origin-right transition-transform duration-500"
            style={{ transform: `scaleX(${progress / 100})` }}
          />
        </div>
        {/* 🆕 D-1549 — **النجمةُ صارت رقاقةً باسمها في مكان سطر القاعدة** (أحمد ٢٦ أكتوبر على لقطته: «النجمة مهي
            واضحة»): زرٌّ دائريٌّ بلا كلمةٍ آخرَ صفِّ النسبة لا يُعرف ما يفعل (كان هناك منذ D-413). **رقاقةُ العائلة
            نفسُها** (`chipClass` sm ≈ ٢٤) باسمٍ يقول فعلَه في الحالتين، **ومساحةُ لمسها ٤٤** بحاشيةٍ شفّافة (`before:`)
            لا بحشوٍ يكبّر شكلها.
            ⚖️ **وسطرُ القاعدة صار تلميحاً لمرّةٍ واحدة** («١ أ»): سلوكٌ مفاجئٌ يُقال مرّةً ثمّ يصمت (D-852) — **ودورُه
            بعد تلميح «حتى هنا»** أعلاه، فلا يُقرأ تلميحان معاً (D-1273). */}
        <button
          type="button"
          onClick={toggleRatings}
          aria-pressed={showRatings}
          className={chipClass(
            showRatings,
            "sm",
            "relative mt-2.5 inline-flex items-center gap-1.5 before:absolute before:-inset-x-1 before:-inset-y-2.5 before:content-['']",
          )}
        >
          <Icon
            name="star"
            size={12}
            strokeWidth={2.2}
            className={showRatings ? "fill-current" : "text-accent"}
          />
          {showRatings ? t.epRatingsHide : t.epRatingsShow}
        </button>
        {/* 🆕 D-1619/D-1620 — للأعمال التي في قائمتنا وحدَها؛ T815 «١أ» — مقسّمٌ بخياراتٍ ما لها شريحةٌ في هذا العمل */}
        {(!!filler?.size || !!golden?.size) && (
          <div className={`${segmentedTrackFull} mt-3`} role="group" aria-label={FILLER_WORDS[locale].view}>
            {(
              [
                ["all", FILLER_WORDS[locale].all],
                ...(filler?.size ? [["filler", FILLER_WORDS[locale].noFiller]] : []),
                ...(golden?.size ? [["golden", FILLER_WORDS[locale].golden]] : []),
              ] as [SkipMode, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => applyMode(id)}
                aria-pressed={mode === id}
                /* `basis-0 min-w-0 truncate`: ثلاثُ كلماتٍ إنجليزيّة لا تدفع الصفحةَ جانباً على هاتفٍ عرضُه ٣٢٠ (مراجعةُ الوكيل) */
                className={segmentedItem(mode === id, "flex-1 basis-0 min-w-0 truncate !px-2")}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        <OneTimeHint id="episode-cascade" after="episode-bulk" text={t.cascadeHint} closeLabel={t.closeLabel} className="mt-2" />
        {guestSeen && <p className="text-xs text-muted mt-1">{t.episodesGuestHint}</p>}
        {err && (
          <Alert inline className="mt-2.5">
            {err}
          </Alert>
        )}
      </div>

      <div className="space-y-3">
        {(order === "original" || !split.differs ? summaries : split.active).map((s) => seasonCard(s))}
        {order === "progress" && split.differs && !split.fold ? split.done.map((s) => seasonCard(s)) : null}
        {order === "progress" && split.fold && (
          /* 🆕 D-1500 — ستّةُ مواسم مكتملة فأكثر: صندوقٌ واحد يُفتح صفوفاً قصيرة، ولمسةُ صفٍّ تفتح الموسمَ داخله (توأمُ التطبيق) */
          <div className="rounded-2xl border border-border bg-surface overflow-hidden">
            <button
              type="button"
              onClick={() => setFoldOpen((v) => !v)}
              aria-expanded={foldOpen}
              className="w-full flex items-center gap-2.5 px-3.5 py-3.5 text-start"
            >
              <Icon
                name="chevron-down"
                size={16}
                className={`text-muted transition-transform duration-300 ${foldOpen ? "" : "-rotate-90 rtl:rotate-90"}`}
              />
              <Icon name="check-line" size={16} strokeWidth={2.2} className="text-[color:var(--success)]" />
              <span className="font-semibold text-15">{t.seasonsWatchedFold}</span>
              <span className="text-xs text-muted tabular-nums">{split.done.length}</span>
            </button>
            {foldOpen &&
              split.done.map((s) =>
                open === s.season_number ? (
                  seasonCard(s, true)
                ) : (
                  <button
                    key={s.season_number}
                    type="button"
                    onClick={() => toggleOpen(s.season_number)}
                    aria-label={t.seasonToggleAria(s.season_number)}
                    className="w-full flex items-center gap-2.5 px-3.5 min-h-11 border-t border-border text-start hover:bg-surface-2 transition"
                  >
                    <Icon name="chevron-down" size={14} className="text-muted -rotate-90 rtl:rotate-90" />
                    <span className="flex-1 min-w-0 truncate font-semibold text-sm">{s.name || t.seasonLabel(s.season_number)}</span>
                    <span className="text-xs text-muted tabular-nums" dir="ltr">
                      {s.aired_count}/{s.aired_count}
                    </span>
                    <Icon name="check-line" size={14} strokeWidth={2.2} className="text-[color:var(--success)]" />
                  </button>
                ),
              )}
          </div>
        )}
        {split.differs && (
          /* 🆕 D-1500 — «ترتيب المواسم» في آخر القائمة: رقاقتان (`chipClass`)، للأعمال كلِّها، محفوظٌ على الجهاز */
          <div className="mt-1.5 pt-3 border-t border-[color:var(--divider)]">
            <p className="px-1 mb-2 text-xs font-semibold text-muted">{t.seasonOrderLabel}</p>
            {/* «ت٥أ» (أحمد ٢٦ نوفمبر): خيارٌ من اثنين = عائلةُ المقسّم لا كبسولتان */}
            <div className={segmentedTrackFull}>
              <button type="button" onClick={() => pickOrder("progress")} aria-pressed={order === "progress"} className={segmentedItem(order === "progress", "flex-1")}>
                {t.seasonOrderProgress}
              </button>
              <button type="button" onClick={() => pickOrder("original")} aria-pressed={order === "original"} className={segmentedItem(order === "original", "flex-1")}>
                {t.seasonOrderOriginal}
              </button>
            </div>
          </div>
        )}
      </div>

      {(rateTarget !== null || rateSheetMounted) && (
      <EpisodeRateSheet
        showTmdbId={showTmdbId}
        target={rateTarget}
        locale={locale}
        onClose={() => setRateTarget(null)}
        onSaved={(season, episode, rating, review, spoiler) => {
          const k = episodeKey(season, episode);
          setMyRatings((prev) => {
            const next = new Map(prev);
            if (rating === null) next.delete(k);
            else next.set(k, { rating, review, spoiler: !!spoiler });
            return next;
          });
          /* التقييم يعني المشاهدة (قرار أحمد): الصفّ يعلّم نفسه فوراً
             بدل انتظار جولةٍ إلى الخادم — والقاعدة كتبتهما معاً أصلاً */
          if (rating !== null) {
            setWatched((prev) => (prev.has(k) ? prev : new Set(prev).add(k)));
          }
        }}
      />
      )}

      {askWhen && askWhen.seasons.length > 0 && (
        <SeasonDateSheet
          showTmdbId={showTmdbId}
          seasons={askWhen.seasons}
          episodes={askWhen.episodes}
          locale={locale}
          onClose={() => setAskWhen(null)}
        />
      )}
    </div>
  );
}
