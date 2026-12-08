/**
 * ====== «تقريرك» و«الإحصائيات الكاملة» للتطبيق — عقدُ `GET /api/v1/me/report` (🆕 D-1366 · Phase 11-V · V-C · C5) ======
 *
 * **مرآةُ `PeriodStats`** (`src/lib/periodStats.ts` — ناتجُ `buildPeriodStats` الذي ترسم منه صفحتا `/reports` و`/statistics`)،
 * حقلاً بحقل وبأسمائه: الشاشتان الأصليّتان ترجمةُ الصفحتين (D-1067) فتقرآن ما تقرآنه. ⚠️ **النوعُ مكتوبٌ هنا لا مستورد**:
 * التطبيقُ يرى `core/` وحدَه، والمسارُ يُسلّم `PeriodStats` إلى هذا النوع فيفضح `tsc` أيَّ حقلٍ افترقا فيه.
 * الفرقُ الوحيد `range`: تاريخا البداية والنهاية (`Date`) والإزاحةُ لا يعبرون — الاسمُ وعددُ الأيّام وهل يوجد «تالٍ» تكفي الرسم.
 */
export type ReportPeriod = "week" | "month" | "year" | "all";

export type ReportTitle = {
  key: string;
  tmdbId: number;
  mediaType: "tv" | "movie";
  title: string;
  poster: string | null;
  minutes: number;
  episodes: number;
  kind: "shows" | "movies" | "anime";
};

/** 🆕 D-1580 — `titles`: أكثرُ ما شوهد في هذا العمود (ثلاثة) — لمسةُ يومٍ أو شهرٍ في التطبيق تبدّل «الأكثر مشاهدة» */
export type ReportBucket = { label: string; minutes: number; prevMinutes: number; dayKey?: string; titles?: ReportTitle[] };

export type ReportStats = {
  period: ReportPeriod;
  offset: number;
  range: { label: string; days: number; can_go_next: boolean };
  empty: boolean;

  minutes: number;
  prevMinutes: number;
  deltaPct: number | null;
  dailyAvgMin: number;
  episodes: number;
  movies: number;
  titles: number;

  buckets: ReportBucket[];
  peak: { label: string; minutes: number } | null;
  streak: number;
  activeDays: number;
  elapsedDays: number;
  impossible: { days: number; worstMinutes: number };
  /** 🆕 T649 — حلقاتٌ عُلّمت دفعةً واحدة (`core/watchBulk`). اختياريٌّ: ردُّ خادمٍ أقدمَ من الحقل لا يكسر التطبيق */
  bulk?: { groups: number; episodes: number; top: { title: string; episodes: number } | null };
  /** 🆕 T767 — قصّةُ الحصاد (`h=1`): الحلقاتُ المعلَّمة دفعةً واحدة خارج الأرقام، وهذا عددُها ويومُ أكبرها (`YYYY-MM-DD`) */
  harvestBulk?: { episodes: number; minutes: number; day: string | null };

  mix: { key: "shows" | "movies" | "anime"; minutes: number; pct: number }[];
  status: { started: number; completed: number; inProgress: number; rewatched: number };
  completionPct: number;

  topTitles: ReportTitle[];
  releaseYears: { decade: number; pct: number }[];

  taste: {
    genres: { slug: string; name: string; pct: number }[];
    languages: { code: string; name: string; pct: number }[];
    countries: { code: string; name: string; pct: number }[];
    radar: { key: string; label: string; score: number }[];
    shift: { label: string; delta: number }[];
    /** 🆕 T767 — `works` و`keys` اختياريّان: ردُّ خادمٍ أقدم لا يحملهما */
    artists: { name: string; photo: string | null; minutes: number; works?: number; keys?: string[] }[];
    thin: boolean;
  };

  habits: {
    timedRows: number;
    heat: number[][];
    timeOfDay: { key: "morning" | "afternoon" | "evening" | "night"; pct: number }[];
    sessions: number;
    avgSessionMin: number;
    longestSessionMin: number;
    primeHours: [number, number] | null;
    rhythm: "weekend" | "night" | "binge" | "steady" | null;
  };
};

/** `plus` للرسم وحدَه: القفلُ قفلُ عرضٍ كما في الصفحة (`PlusPreview` — D-809)، والأرقامُ أرقامُ صاحبها */
export type MyReportPayload = { plus: boolean; stats: ReportStats };

/** `POST /api/v1/me/report/repair` — ناتجُ `repairImpossibleDays` */
export type ReportRepairPayload = { moved: number; remaining: number; stuck: number };

/**
 * 🆕 **أعمالُ القصّة** (`GET /api/v1/me/story-titles?p=year|all` — حصاد 2026 وقصّة «إحصائياتك»): الأوائلُ بالدقائق، و«أكثرُ ما
 * أحببت» من تقييماتك لما شاهدته في المدّة (الأعلى تقييماً، ثمّ الأكثرُ دقائق). **الاسمُ بقاعدة لوبز** (إنجليزيٌّ إلّا العربيَّ الأصل)
 * والملصقُ المطابق — كما تُرسم صورُ المشاركة، فلا تقول القصّةُ اسماً وصورتُها آخر.
 */
export type StoryTitle = {
  key: string;
  kind: "tv" | "movie";
  id: number;
  title: string;
  poster_path: string | null;
  minutes: number;
  episodes: number;
  /** تقييمُك ١–١٠ أو `null` */
  rating: number | null;
};
/** 🆕 T744 — عملٌ قيّمتَه في الشهر (حصادُ الشهر): بلا دقائق — التقييمُ قد يكون لعملٍ شاهدتَه قبل الشهر */
export type StoryRated = { key: string; kind: "tv" | "movie"; id: number; title: string; poster_path: string | null; rating: number };
export type StoryTitlesPayload = {
  top: StoryTitle[];
  loved: StoryTitle[];
  /** 🆕 T744 — حصادُ الشهر وحده (`p=month`): أعلى ما قيّمتَه فيه (حتى ثلاثة) وأدناه. يغيب من خادمٍ أقدم */
  rated?: { top: StoryRated[]; low: StoryRated | null };
  /** 🆕 T744 — أكثرُ مراجعةٍ كتبتَها في الشهر تفاعلاً (إعجاباتٌ + ردود)؛ `null` ⇐ لا مراجعةَ تفاعل معها أحد */
  review?: (StoryRated & { text: string; likes: number; replies: number }) | null;
  /**
   * 🆕 T767 — **وجهُ الشهر** (حصادُ الشهر): أكثرُ من ظهر في أعماله (بعدد الأعمال — T748)، باسمه العربيّ حين يُعرف (`also_known_as`
   * في TMDB) وأعمالُه هو بالاسم والملصق بقاعدة لوبز. `null` ⇐ لا أحدَ في عملين فأكثر.
   */
  face?: { name: string; photo: string | null; works: number; titles: Omit<StoryRated, "rating">[] } | null;
  /** 🆕 T767 — **النشاطُ في لوبز هذا الشهر** — لصاحبه وحدَه: تعليقاتُه في النقاشات والردود، وإعجاباتُ مراجعاته، ومتابعوه الجدد */
  activity?: { comments: number; likes: number; followers: number } | null;
  /** 🆕 T845 — **مراجعاتُ الشهر عدداً** (حصادُ الشهر): لصاحبه ما كتب فيه نصّاً على عملٍ أو حلقة (رقمُ صورته)، ولزائر حصاد عضوٍ
   *  آخر مراجعاتُ أعماله وحدَها — حلقاتُ غيرك لا تُقرأ بلا دالّةٍ في القاعدة. يغيب من خادمٍ أقدم فتسقط الخانة */
  reviews?: number | null;
};

/**
 * 🆕 T747 — **حصادُ شهر عضوٍ آخر** (`GET /api/v1/profile/{username}/harvest` — صورتُه في ملفّه تفتحه): الشهرُ الماضي بأرقام
 * `ReportStats` نفسِها وأعمالِ `StoryTitlesPayload` نفسِها، فالقصّةُ ترسمه كما ترسم حصادَك. `available: false` ⇐ لا يُرى ملفُّه،
 * أو أخفى «الإحصائيات»، أو شهرُه خفيف (دون خمس ساعاتٍ أو عملين). `peek=1` يقول التوفّرَ وحدَه (حلقةُ الصورة) بلا أعمال.
 */
export type MemberHarvestPayload =
  | { available: false }
  | {
      available: true;
      /** رقمُ الشهر المحصود ٠–١١ — اسمُه يُكتب في الجهاز (`monthName`) */
      month: number;
      /** 🆕 T854 — `theme`: ثيمُ صاحب الحصاد — القصّةُ تُرسم به كما يُرسم ملفُّه (T690). يغيب من خادمٍ أقدم ⇒ ثيمُ القارئ */
      person: { nickname: string | null; username: string | null; avatar_url: string | null; hide_name: boolean; theme?: string | null };
      /** `null` في `peek=1` — الحلقةُ تسأل عن التوفّر وحدَه */
      stats: ReportStats | null;
      titles: StoryTitlesPayload | null;
    };
