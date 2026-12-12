/**
 * ====== 🆕 T836 — **منبّهُ فشل الربط** (خالد ٨ ديسمبر: «اي عضو يجيه فشل في الربط لازم يوصل لنا ونعرف بسرعه … من اي منصة مو شرط تراكت») ======
 *
 * استيرادُ Trakt تعطّل من ٢٢ نوفمبر إلى ٧ ديسمبر ولم يعرف أحدٌ: الفشلُ كان سطراً في سجلّ الخادم يُمحى بعد يوم. هنا **ما يُعدّ فشلَ
 * ربطٍ** ونصُّ تنبيهه — وحدةٌ نقيّة؛ والكتابةُ والدفعُ في `lib/push.ts` (`notifyLinkFailure`):
 * - **من الخادم**: Trakt (صرفُ الرمز، الاستيراد) وربطُ المنصّات (`platformRoute`).
 * - 🆕 T839 (خالد «٢») — **وأجهزةُ البيت واستيرادُ الملفّات**: إصدارُ رابط Plex · Jellyfin · Emby · Kodi · Stremio · Nuvio حين يفشل عندنا،
 *   ورسالةٌ من الجهاز لم تُسجَّل (سؤالُ «شفتها؟» أو الموضع)، وكتابةُ استيرادِ ملفٍّ تعثّرت. كانت كلُّها تسقط صامتة.
 * - **من الهاتف بلا تحديثٍ للتطبيق**: كلُّ مزامنةٍ ترسل نتيجتَها أصلاً (`nfx.sync` في `app/perf`، T552) — تُقرأ هنا.
 * ⚖️ **ما ليس فشلاً لا ينبّه**: «خرج من حسابه عند المنصّة» و«اختر ملفّك» و«أوقفها» حالاتٌ يعالجها العضوُ بنفسه وتتكرّر كلَّ يوم.
 * ⚖️ **بلا هويّة**: المنصّةُ ونوعُ الفشل وحدَهما — لا عضوَ ولا جهازَ في التنبيه ولا في مفتاحه.
 */

const PLATFORMS = ["netflix", "prime", "disney", "osn", "shahid", "appletv", "crunchyroll"] as const;

/** اسمُ الجهة كما يُكتب في التنبيه */
const NAMES: Record<string, string> = {
  trakt: "Trakt",
  netflix: "Netflix",
  prime: "Prime Video",
  disney: "Disney+",
  crunchyroll: "Crunchyroll",
  osn: "OSN+",
  shahid: "Shahid",
  appletv: "Apple TV",
  plex: "Plex",
  jellyfin: "Jellyfin",
  emby: "Emby",
  kodi: "Kodi",
  stremio: "Stremio",
  nuvio: "Nuvio",
  /* رابطُ سيرفر البيت القديمُ المشترك (قبل هجرة ٢٣٧) لا يعرف نوعَه */
  home: "سيرفر البيت",
  file: "ملف",
};

/** 🆕 المهمّة ٩٨٠ — اسمُ الجهة لصفحة «فشل الربط» وإشعار العضو (المفتاحُ نفسُه إن لم يُعرف) */
export const linkTargetName = (what: string): string => NAMES[what] ?? what;

/** أجهزةٌ ترسل إلينا من تلقاء نفسها (Webhook · إضافة) — «الخلفيّةُ» عندها رسالةٌ لم تُسجَّل لا مزامنة */
const DEVICES = new Set(["plex", "jellyfin", "emby", "kodi", "stremio", "nuvio", "home"]);

/** نتائجُ مزامنةٍ هي عطلٌ عندنا أو عند المنصّة — لا حالٌ يعالجه العضو */
const FAILED = new Set(["unreadable", "server"]);

export type LinkAlert = {
  /** الجهة: `trakt` أو مفتاحُ منصّة */
  what: string;
  /** نوعُ الفشل: كلمةٌ من أبجديّةٍ ضيّقة (`invalid_grant` · `unreadable` · `import`…) */
  code: string;
  /** العضوُ كان يربط بيده (ربطٌ أو مزامنةٌ يدويّة أو استيراد) — لا مزامنةٌ خلفيّة */
  hands: boolean;
};

/** كلمةٌ آمنةٌ للسجلّ والتنبيه: حروفٌ صغيرةٌ وأرقامٌ وشرطات، وإلّا `-` — لا نصَّ حرٌّ يدخل تنبيهاً */
export const alertWord = (v: unknown): string => (typeof v === "string" && /^[a-z0-9_.-]{1,40}$/.test(v) ? v : "-");

/**
 * علامةُ مزامنةٍ من الهاتف ⇢ تنبيهٌ أو لا شيء. `kind`: `auto` · `manual` · `import` لنتفليكس، وبسابقة المنصّة لغيرها
 * (`disney.manual` · `osn.auto`). علاماتُ التشخيص (`disney.read` · `gate` · خطواتُ الدخول) نتائجُها ليست في `FAILED` فتسقط.
 */
export function linkAlertOfSync(extra: Record<string, unknown> | null | undefined): LinkAlert | null {
  const kind = alertWord(extra?.kind);
  const result = alertWord(extra?.result);
  if (!FAILED.has(result)) return null;
  const dot = kind.indexOf(".");
  const head = dot > 0 ? kind.slice(0, dot) : "netflix";
  const step = dot > 0 ? kind.slice(dot + 1) : kind;
  if (!(PLATFORMS as readonly string[]).includes(head)) return null;
  /* خطواتُ الدخول (`disney.login` وأخواتها) ليست نتيجةَ مزامنة: `blocked` فيها صفحةٌ حاولت فتحَ تطبيقٍ فمُنعت والدخولُ يكمل */
  if (!["auto", "manual", "import"].includes(step)) return null;
  return { what: head, code: result, hands: step !== "auto" };
}

/**
 * مفتاحُ «مرّةً لكلِّ نافذة»: فشلٌ والعضوُ يربط بيده ينبّه مرّةً في الساعة لكلِّ جهةٍ ونوع؛ ومزامنةٌ خلفيّةٌ مرّةً في اليوم
 * (تفشل وتنجح في التالية — ثلاثٌ في اليوم لنتفليكس وحدها — فلا تُغرق الهاتف). الوقتُ UTC.
 */
export function linkAlertKey(a: LinkAlert, nowMs: number, burst = false): string {
  const iso = new Date(nowMs).toISOString();
  if (memberSide(a)) return burst ? `linkfail:${a.what}:${a.code}:burst:${iso.slice(0, 13)}` : `linkfail:${a.what}:${a.code}:day:${iso.slice(0, 10)}`;
  return `linkfail:${a.what}:${a.code}:${a.hands ? iso.slice(0, 13) : `bg:${iso.slice(0, 10)}`}`;
}

/**
 * 🆕 T837 — **رفضٌ من حساب العضو لا عطلٌ عندنا**: `invalid_grant` من Trakt. ٨ ديسمبر: حسابٌ ينجح وحسابٌ يفشل على الخادم نفسِه —
 * ورمزٌ قديمٌ يُعاد يردّ الردَّ نفسَه. ينبّه **مرّةً في اليوم** لا في الساعة. 🆕 T901 — **والنصُّ ينقل سببَ Trakt كما وصل ولا يخمّن**:
 * كان يقول «غالباً حسابه مربوط بتطبيق آخر» والسببُ عندنا (معرّفُ تطبيق التطوير لا يدخله إلّا المدعوّون) فتأخّر كشفُه. **وكثرتُه في ساعةٍ عطلٌ محتمل** (`BURST`، المراجعةُ المستقلّة: عطلُ نوفمبر كان بهذا الردِّ نفسِه لكلِّ الحسابات): حين
 * تبلغ صفوفُه في السجلّ هذا العدد في ساعةٍ يعود التنبيهُ ساعيّاً بنصِّ «قد يكون عطلاً».
 */
export const memberSide = (a: LinkAlert): boolean => a.what === "trakt" && a.code === "invalid_grant";
/** كم رفضاً في ساعةٍ يجعله «قد يكون عطلاً»: عضوٌ واحدٌ يعيد المحاولة مرّتين أو ثلاثاً، لا خمساً */
export const BURST = 5;

/** وصفُ السبب كما ينقّيه `pickOAuthReason` (كلماتٌ بشرطاتٍ سفليّة) ⇢ جملةٌ تُقرأ؛ وما سواه لا يدخل التنبيه */
const reasonText = (note: string | undefined): string | null => (note && /^[a-z0-9_]{3,120}$/.test(note) ? note.replace(/_+/g, " ").trim() || null : null);

/** نصُّ التنبيه — عربيٌّ ثابتٌ كلوحة الإدارة (لا يصل إلّا لمديريها). `note`: سببُ Trakt المنقّى، لرفضِه وحدَه (T901) */
export function linkAlertText(a: LinkAlert, burst = false, note?: string): { title: string; body: string } {
  const name = NAMES[a.what] ?? a.what;
  /* 🆕 T839 — Trakt **استيرادٌ** لا ربط (نجلب مرّةً ونفكّ الإذن): التنبيهُ يسمّيه باسمه كي لا يُظنّ اتصالٌ دائمٌ انقطع */
  /* 🆕 T839 — واستيرادُ الملفّ مثلُه: «فشل استيراد ملف» */
  const trakt = a.what === "trakt" || a.what === "file";
  const noun = trakt ? "استيراد" : "ربط";
  const device = DEVICES.has(a.what);
  /* موضعُ توقّفٍ من منصّةٍ لم يُكتب: الربطُ والمزامنةُ سليمان والذي تعثّر حفظُ «أين وقف» — لا يُسمّى «فشل ربط» */
  const spot = !device && !a.hands && a.code === "position";
  /* 🆕 T848 — الاستيرادُ وصل وجزءٌ منه ردّته قاعدةُ البيانات: ليس «فشل ربط» ولا «فشل استيراد» — كُتب بعضُه */
  if (a.code === "write")
    return {
      title: `${a.what === "file" ? "استيراد ملف" : name}: صفوف لم تُحفظ`,
      body: a.hands
        ? "عضو يستورد الآن ورفضت قاعدة البيانات جزءاً مما أرسله فلم يُكتب. السبب في سجل الأخطاء. لا تنبيه آخر لهذا النوع قبل ساعة."
        : "مزامنة عضو كُتب بعضها ورفضت قاعدة البيانات الباقي. السبب في سجل الأخطاء. لا تنبيه آخر لهذا النوع اليوم.",
    };
  const reason = reasonText(note);
  const why = reason ? `السبب من ${name}: «${reason}».` : `لم يذكر ${name} السبب (${a.code}).`;
  if (memberSide(a) && burst) return { title: `${name} يرفض ${trakt ? "الاستيراد" : "الربط"} بكثرة`, body: `${BURST} مرات أو أكثر في ساعة. ${why} قد يكون عطلاً عندنا أو عند ${name}.` };
  if (memberSide(a)) return { title: `${name} رفض ${noun} عضو`, body: `${why} لا تنبيه آخر لهذا النوع اليوم.` };
  return {
    /* رسالةُ جهازٍ لم تُسجَّل ليست «فشل ربط»: الرابطُ قائمٌ والذي تعثّر تسجيلُ ما أرسله */
    title: device && !a.hands ? `${name}: رسالة لم تُسجَّل` : spot ? `${name}: موضع لم يُحفظ` : `فشل ${noun} ${name}`,
    body: device && !a.hands ? `وصلت من جهاز عضو ولم تُحفظ عندنا: ${a.code}. لا تنبيه آخر لهذا النوع اليوم.` : spot ? `موضع توقف من مزامنة عضو لم يُحفظ عندنا. الربط نفسه سليم. لا تنبيه آخر لهذا النوع اليوم.` : a.hands ? `عضو ${trakt ? "يستورد" : "يربط"} الآن وفشل: ${a.code}. لا تنبيه آخر لهذا النوع قبل ساعة.` : `مزامنة خلفية فشلت: ${a.code}. لا تنبيه آخر لهذا النوع اليوم.`,
  };
}
