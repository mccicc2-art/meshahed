/**
 * 🆕 **عدّادُ فتح الشاشات** (المهمّة ٨٥٠ — أحمد ٨ ديسمبر: «وش أكثر صفحة يدخلونها؟ الرئيسيّة، المكتبة، المجتمع، البحث؟ وأيّ
 * وحدةٍ منها تحتاج تحسين؟»، ثمّ «نفّذ»).
 *
 * 🔴 **ما كان**: الموقعُ لا يعدّ زيارةَ أيِّ صفحة، والتطبيقُ يرسل علاماتِ سرعةٍ لكلِّ شاشة — ٩٥٪ منها من جهازَي أحمد وخالد
 * (١٣٬٣٥٧ من الآيفون و٢٬٩٦٥ من جوال خالد من ~١٦٬٨٠٠ في ثلاثين يوماً). فالجوابُ كان «كيف يستعمله الفريق» لا الأعضاء.
 *
 * 🔑 **عدٌّ يوميٌّ مجمَّعٌ لكلِّ شاشةٍ ومنصّة — بلا هويّة** (نهجُ `visit_langs` وD-881): يومٌ واسمُ شاشةٍ من قائمةٍ مغلقةٍ ومنصّةٌ
 * وعدد. لا اسمَ ولا جهازَ ولا مسارَ كاملاً. **وحساباتُ الفريق (`is_admin` · `is_system`) لا تُعدّ** — تُستبعد في القاعدة ولا تُكتب.
 * 🔑 **مصدران ومعنًى واحدٌ معلَن**: التطبيقُ من علاماته (`tab.land` للتبويبات · `*.open` لغيرها — تحديثٌ هوائيٌّ لا بناءٌ مدفوع)،
 * والموقعُ من نبضةٍ صغيرةٍ عند كلِّ تنقّل. التبويباتُ الخمسة **مرّةً لكلِّ تشغيلٍ للتطبيق أو جلسةٍ في الموقع**، وصفحاتُ الأعمال
 * والملفّات وغيرُها **كلَّ فتحة** في الاثنين. والإدارةُ تكتب المعنى تحت الأرقام.
 */

export type Screen =
  | "home"
  | "library"
  | "discover"
  | "community"
  | "search"
  | "title"
  | "profile"
  | "thread"
  | "messages"
  | "calendar"
  | "stats"
  | "links"
  | "lists"
  | "trailers";

export type ScreenPlatform = "web" | "ios" | "android";

/** التبويباتُ الخمسة — تُعدّ مرّةً لكلِّ جلسة؛ وغيرُها كلَّ فتحة */
export const TAB_SCREENS: ReadonlySet<Screen> = new Set(["home", "library", "discover", "community", "search"]);

export const SCREEN_AR: Record<Screen, string> = {
  home: "الرئيسيّة",
  library: "المكتبة",
  discover: "اكتشف",
  community: "المجتمع",
  search: "البحث",
  title: "صفحة العمل",
  profile: "الملفّات الشخصيّة",
  thread: "النقاشات",
  messages: "الرسائل",
  calendar: "التقويم",
  stats: "الإحصاءات",
  links: "الربط",
  lists: "القوائم",
  trailers: "الإعلانات",
};

/** ترتيبُ العرض حين يتساوى العدد — التبويباتُ أوّلاً */
export const SCREEN_ORDER = Object.keys(SCREEN_AR) as Screen[];

/**
 * علامةٌ من التطبيق ← شاشة تُعدّ، أو `null`.
 * 🔑 **التبويباتُ الخمسة من `tab.land` وحدَها** (أوّلُ وصولٍ في التشغيل، المهمّة ٨٥٠): `library.open` و`discover.open` تُطلقان من
 * التركيب المسبق في الخلفيّة — ٩٧٪ و٩٤٪ منها `pre:1` في أسبوعَين — فعدُّهما كان سيقول إنّ كلَّ من فتح التطبيق زار المكتبة.
 * نسخةٌ من التطبيق قبل `tab.land` لا تُعدّ تبويباتُها (لا تُخمَّن)، وتصلها مع التحديث الهوائيّ.
 * 🔑 **والتقويمُ عند فتحه لا عند تقليب أشهره** (`src=month`)، والموسمُ ليس شاشةً في الموقع فلا يُعدّ (يُطلق من فتح قسمٍ في صفحة العمل).
 */
const TAB_KEYS: Record<string, Screen> = { home: "home", library: "library", news: "discover", people: "community", search: "search" };
const APP_MARKS: Record<string, Screen> = {
  "title.open": "title",
  "profile.open": "profile",
  "thread.open": "thread",
  "messages.open": "messages",
  "calendar.open": "calendar",
  "stats.open": "stats",
  "links.open": "links",
};

export function screenOfMark(name: string, extra?: Record<string, unknown>): Screen | null {
  if (name === "tab.land") {
    const tab = extra?.tab;
    return typeof tab === "string" && Object.hasOwn(TAB_KEYS, tab) ? TAB_KEYS[tab] : null;
  }
  if (name === "calendar.open" && extra?.src === "month") return null;
  return Object.hasOwn(APP_MARKS, name) ? APP_MARKS[name] : null;
}

/** طرازُ الجهاز كما يرسله التطبيق (`ios` في الآيفون، واسمُ الطراز في أندرويد) ← المنصّة */
export function platformOfModel(model: string): ScreenPlatform {
  return /^(ios|iphone|ipad)/i.test(model) ? "ios" : "android";
}

/**
 * مسارُ صفحةٍ في الموقع ← شاشة، و`null` لما لا يُعدّ (الإدارة · الدخول · الصفحات القانونيّة · …).
 * أسماءُ المسارات من `BottomNav`: «اكتشف» هي `/news` و«المجتمع» هي `/people`.
 */
export function screenOfPath(path: string): Screen | null {
  const p = path.split(/[?#]/)[0].replace(/\/+$/, "") || "/";
  if (p === "/") return "home";
  const first = p.split("/")[1];
  switch (first) {
    case "library":
      return "library";
    case "news":
    case "discover":
      return "discover";
    case "people":
      return "community";
    case "search":
      return "search";
    case "movie":
    case "show":
      return "title";
    case "u":
      return /^\/u\/[^/]+\/stats/.test(p) ? "stats" : "profile";
    case "profile":
      return p === "/profile" ? "profile" : null;
    case "talk":
    case "post":
      return "thread";
    case "messages":
      return "messages";
    case "calendar":
      return "calendar";
    case "stats":
    case "statistics":
      return "stats";
    case "links":
      return "links";
    case "lists":
      return "lists";
    case "trailers":
      return "trailers";
    default:
      return null;
  }
}

export function isScreen(s: unknown): s is Screen {
  return typeof s === "string" && Object.hasOwn(SCREEN_AR, s);
}

/* ——— القراءة في الإدارة ——— */

export interface ScreenRow {
  screen: string;
  platform: string;
  n: number;
}

export interface ScreenTotal {
  screen: Screen;
  web: number;
  app: number;
  total: number;
}

/** صفوفُ القاعدة ← مجموعٌ لكلِّ شاشة، الأكثرُ أوّلاً. اسمٌ لا تعرفه هذه النسخةُ يُتخطّى (كودٌ أقدمُ من الصفوف) */
export function totalsOf(rows: ScreenRow[]): ScreenTotal[] {
  const by = new Map<Screen, ScreenTotal>();
  for (const r of rows) {
    if (!isScreen(r.screen) || !Number.isFinite(r.n)) continue;
    const t = by.get(r.screen) ?? { screen: r.screen, web: 0, app: 0, total: 0 };
    if (r.platform === "web") t.web += r.n;
    else t.app += r.n;
    t.total += r.n;
    by.set(r.screen, t);
  }
  return [...by.values()].sort((a, b) => b.total - a.total || SCREEN_ORDER.indexOf(a.screen) - SCREEN_ORDER.indexOf(b.screen));
}
