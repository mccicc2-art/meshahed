/**
 * 🆕 **عقدُ التقويم الأصليّ** (D-1317، طلبُ أحمد: «حول التقويم لاصلية») — `GET /api/v1/me/calendar?m=YYYY-MM`.
 *
 * 🔑 **الخادمُ يحسب ويسمّي، والتطبيقُ يرسم**: الشهرُ وأيّامُه ومداخلُه من `core/calendar.ts` نفسِها التي
 * تبني صفحةَ الويب — وأسماءُ الشهر والأيّام تُصاغ هنا بـ`Intl` الخادم، فلا يفترق السطحان عند محرّكِ
 * جافاسكربت هاتفٍ لا يحمل بياناتِ اللغة كاملة.
 */
import type { HomeWeekSuggest } from "./home.ts";

export interface CalendarCell {
  /** `YYYY-MM-DD` */
  date: string;
  day: number;
  in_month: boolean;
  is_today: boolean;
  /** كم مدخلاً في هذا اليوم — صفرٌ خانةٌ هادئة */
  count: number;
  /** 🆕 D-1614 — كلُّ ما في اليوم متوقَّعٌ لا معلَن — خانةٌ باهتة. غائبٌ من خادمٍ أقدم */
  expected?: boolean;
}

export interface CalendarItem {
  key: string;
  tmdb_id: number;
  media: "tv" | "movie";
  title: string;
  poster_path: string | null;
  /** 🆕 D-1614 — موعدٌ متوقَّعٌ من الإيقاع الأسبوعيّ — يُرسم باهتاً ومعه `expected_label` */
  expected?: boolean;
  /** 🆕 T641 — حلقةٌ نزلت في يومٍ مضى: رقمُها «S2 E6» (أو «S1 E1–8») مكانَ «حلقة جديدة». غائبٌ للقادم ومن خادمٍ أقدم */
  ep?: string;
  /** 🆕 T641 — شاهدتَ حلقاتِ هذا اليوم كلَّها — علامةُ ✓ بلون النجاح */
  watched?: boolean;
  /** 🆕 T776 — منصّتُه في المنطقة العربيّة («Netflix») — غائبٌ ما لم تُعرف ومن خادمٍ أقدم */
  where?: string;
}

export interface CalendarGroup {
  date: string;
  /** «الخميس ٨ أكتوبر» بلغة القارئ */
  label: string;
  is_today: boolean;
  items: CalendarItem[];
}

export interface CalendarPayload {
  /** `YYYY-MM` — الشهرُ المعروض بعد التحقّق (مجهولٌ أو خارجَ المدى يسقط إلى الحاليّ) */
  month: string;
  /** «أكتوبر ٢٠٢٦» */
  label: string;
  /** الشهرُ السابق والتالي — `null` عند حدِّ المدى (لا ماضٍ، ولا أبعدَ من `MONTHS_AHEAD`) */
  prev: string | null;
  next: string | null;
  /** 🆕 T642 («أ») — شريطُ الأشهر: كلُّ شهرٍ يُفتح (السابقُ إلى آخر المدى) باسمه وحدَه. غائبٌ من خادمٍ أقدم ⇒ السهمان كما كانا */
  months?: { month: string; label: string }[];
  plus: boolean;
  /** شهرٌ غيرُ الحاليّ لغير المشترك — يُرسم باهتاً تحت بوّابة البلس كما في الويب */
  locked: boolean;
  /** سبعةُ أسماءٍ قصيرة، الأحدُ أوّلاً */
  weekdays: string[];
  cells: CalendarCell[];
  groups: CalendarGroup[];
  /** تلميحُ المرّة الواحدة `calendar-intro` لم يُرَ بعد */
  intro_hint: boolean;
  /** 🆕 D-1614 — سطرُ أفق التقويم بلغة القارئ (يحلّ محلّ `calHorizon` المحفوظ في التطبيق) — غائبٌ من خادمٍ أقدم */
  horizon?: string;
  /** 🆕 D-1614 — «حلقة متوقّعة» تحت اسم المدخل المتوقَّع */
  expected_label?: string;
  /** 🆕 T623 (أحمد ٢٨ نوفمبر بتسجيل: «أفلام اللي ظاهرة في أسبوعي ما هي ظاهرة في التقويم»، اختار «أ») — **شهرٌ ليس فيه شيءٌ من مكتبتك**
   *  يُعرض فيه ما يقترب كما في «أسبوعك» (`weekSuggestions` نفسُها، بتفضيلاتها): السينما ولذوقك، باهتاً بوسمه. غائبٌ ما دام في الشهر شيءٌ لك */
  suggest?: (HomeWeekSuggest & { label: string })[];
  /** 🆕 T643 — مفتاحا ما يقترحه لوبز (`ui_state.week`) — غائبان من خادمٍ أقدم فلا تُرسم المفاتيحُ تحت الشبكة */
  suggest_prefs?: { cinema: boolean; taste: boolean };
  /** 🆕 T781 — ما يقترب لم يُقرأ في وقته (لا أنّه فارغ): الجوالُ يعيد الطلبَ مرّةً بعد ثوانٍ ولا يحفظ الجواب. غائبٌ إن قُرئ */
  suggest_late?: boolean;
  /** 🆕 T643 — كلماتُ ما تحت الشبكة ووسمُ الاقتراح على ملصقه، بلغة القارئ */
  words?: {
    pick: string;
    suggestTitle: string;
    suggestHint: string;
    cinema: string;
    cinemaHint: string;
    taste: string;
    tasteHint: string;
    tag: { cinema: string; release: string; starts: string };
    /** 🆕 T776 — كلماتُ شريط اليوم: مكانُ السينما · «على» قبل المنصّة · نوعا العمل · بدايةُ المسلسل · سطرُ «لذوقك» تحت الشريط.
     *  غائبةٌ من خادمٍ أقدم */
    cinemaWhere?: string;
    on?: string;
    movie?: string;
    tv?: string;
    premiere?: string;
    newEp?: string;
    tasteNote?: string;
  };
  /** 🆕 T621 — الخادمُ يملك رابطَ الاشتراك (`/api/v1/me/calendar/feed`) — غائبٌ من خادمٍ أقدم فلا تُرسم بطاقةُ «أضف تقويمك» */
  feed?: boolean;
}

/** 🆕 T621 (س٧٢ «أ») — `GET|POST /api/v1/me/calendar/feed`: رابطُ الاشتراك من تقويم الجهاز (`https` لـGoogle و`webcal` لآيفون) */
export interface CalendarFeedPayload {
  url: string;
  webcal: string;
}
