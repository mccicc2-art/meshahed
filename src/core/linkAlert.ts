/**
 * ====== 🆕 T836 — **منبّهُ فشل الربط** (خالد ٨ ديسمبر: «اي عضو يجيه فشل في الربط لازم يوصل لنا ونعرف بسرعه … من اي منصة مو شرط تراكت») ======
 *
 * استيرادُ Trakt تعطّل من ٢٢ نوفمبر إلى ٧ ديسمبر ولم يعرف أحدٌ: الفشلُ كان سطراً في سجلّ الخادم يُمحى بعد يوم. هنا **ما يُعدّ فشلَ
 * ربطٍ** ونصُّ تنبيهه — وحدةٌ نقيّة؛ والكتابةُ والدفعُ في `lib/push.ts` (`notifyLinkFailure`):
 * - **من الخادم**: Trakt (صرفُ الرمز، الاستيراد) وربطُ المنصّات (`platformRoute`).
 * - **من الهاتف بلا تحديثٍ للتطبيق**: كلُّ مزامنةٍ ترسل نتيجتَها أصلاً (`nfx.sync` في `app/perf`، T552) — تُقرأ هنا.
 * ⚖️ **ما ليس فشلاً لا ينبّه**: «خرج من حسابه عند المنصّة» و«اختر ملفّك» و«أوقفها» حالاتٌ يعالجها العضوُ بنفسه وتتكرّر كلَّ يوم.
 * ⚖️ **بلا هويّة**: المنصّةُ ونوعُ الفشل وحدَهما — لا عضوَ ولا جهازَ في التنبيه ولا في مفتاحه.
 */

const PLATFORMS = ["netflix", "prime", "disney", "osn", "shahid", "appletv"] as const;

/** اسمُ الجهة كما يُكتب في التنبيه */
const NAMES: Record<string, string> = {
  trakt: "Trakt",
  netflix: "Netflix",
  prime: "Prime Video",
  disney: "Disney+",
  osn: "OSN+",
  shahid: "Shahid",
  appletv: "Apple TV",
};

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
 * الحسابُ المجانيّ في Trakt يربط تطبيقاً واحداً، ورمزٌ قديمٌ يُعاد يردّ الردَّ نفسَه. ينبّه **مرّةً في اليوم** لا في الساعة، وبنصٍّ
 * يقول ذلك. **وكثرتُه في ساعةٍ عطلٌ محتمل** (`BURST`، المراجعةُ المستقلّة: عطلُ نوفمبر كان بهذا الردِّ نفسِه لكلِّ الحسابات): حين
 * تبلغ صفوفُه في السجلّ هذا العدد في ساعةٍ يعود التنبيهُ ساعيّاً بنصِّ «قد يكون عطلاً».
 */
export const memberSide = (a: LinkAlert): boolean => a.what === "trakt" && a.code === "invalid_grant";
/** كم رفضاً في ساعةٍ يجعله «قد يكون عطلاً»: عضوٌ واحدٌ يعيد المحاولة مرّتين أو ثلاثاً، لا خمساً */
export const BURST = 5;

/** نصُّ التنبيه — عربيٌّ ثابتٌ كلوحة الإدارة (لا يصل إلّا لمديريها) */
export function linkAlertText(a: LinkAlert, burst = false): { title: string; body: string } {
  const name = NAMES[a.what] ?? a.what;
  if (memberSide(a) && burst) return { title: `${name} يرفض الربط بكثرة`, body: `${BURST} مرات أو أكثر في ساعة (${a.code}). قد يكون عطلاً عندنا أو عند ${name}.` };
  if (memberSide(a)) return { title: `${name} رفض ربط عضو`, body: `${a.code}: غالباً حسابه المجاني مربوط بتطبيق آخر. لا تنبيه آخر لهذا النوع اليوم.` };
  return {
    title: `فشل ربط ${name}`,
    body: a.hands ? `عضو يربط الآن وفشل: ${a.code}. لا تنبيه آخر لهذا النوع قبل ساعة.` : `مزامنة خلفية فشلت: ${a.code}. لا تنبيه آخر لهذا النوع اليوم.`,
  };
}
