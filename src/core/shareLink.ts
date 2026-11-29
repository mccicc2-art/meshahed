/**
 * ====== 🆕 T647 — رابطُ المشاركة القصير `loopztv.com/s/…` (أحمد ٢٩ نوفمبر «ج» ثمّ «١أ ٢أ نفذ») ======
 *
 * 🔑 **لماذا مسارٌ واحدٌ للمشاركة**: معاينةُ واتساب على الآيفون تُجلب من جوّال المرسِل نفسِه (لا من خوادم Meta)، فيردّها تحدّي
 * Bot Protection في جدار Vercel (قيس ٢٩ نوفمبر على `/u/ahmed`: عشرُ طلباتٍ من WhatsApp/2.23 وiMessage كلُّها تحدٍّ) — واستثناءُ
 * D-T631d (الوكيل **و** شبكةُ Meta) لا يطابقها. فبدل فتح الصفحات كلِّها لكلِّ من ادّعى أنّه برنامجُ معاينة، **يُستثنى مسارٌ واحد**
 * لا يُخرج إلّا بطاقةَ المعاينة (العنوانُ والصورة) ثمّ يحوّل الإنسانَ إلى الصفحة الحقيقيّة — لا قراءةَ خاصّةً فيه ولا كتابة.
 *
 * ⚖️ **قاعدةٌ واحدةٌ يقرؤها الويبُ والتطبيقُ معاً** (لهذا هي في `core`): كلُّ زرِّ مشاركةٍ يمرّر مسارَه الأصليَّ إلى `shortPath`،
 * والمسارُ (`app/s/[...key]/route.ts`) يقرأ المفتاحَ بـ`parseShortKey` نفسِها — **شكلان للرابط في مكانين ينفصلان عند أوّل تعديل**.
 *
 * الشكلُ (أحمد «١أ» — مقروءٌ بلا جدولٍ جديد):
 * - `/s/ahmed` الملفّ · `/s/ahmed/stats` إحصائيّاتُه · `/s/t4607` مسلسل · `/s/m550` فيلم
 * - `/s/l2f1c9a7b3e` قائمة: أوّلُ ١٠ أحرفٍ من معرّفها، والخادمُ يجدها بمداها في الفهرس (بلا هجرة)
 * - `/s/ahmed/t4607` مراجعة: صاحبُها ثمّ العمل — ومن لا يُعرف اسمُه يُكتب معرّفُه مكانَ الاسم فتبقى المعاينةُ تعمل
 * - `?r=1` صورةُ التقييم وحدَه (كان `?card=rating`) · `?l=en` معاينةٌ بالإنجليزيّة حين يشارك من واجهتُه إنجليزيّة
 *
 * ⚠️ **الأسماءُ لا تلتبس بالمفاتيح**: اسمُ المستخدم ٣ أحرفٍ فأكثر من a–z و0–9 و`_`، فـ`u` و`og` و`rc` لا يكونان اسماً (محجوزةٌ
 * لهذا المسار). واسمٌ يشبه مفتاحاً (`t4607`، `m12`، `l` + ١٠ ست-عشريّة) يُكتب `/s/u/<الاسم>` فلا يُقرأ عملاً أو قائمة.
 */

export type ShortKey =
  | { kind: "work"; type: "tv" | "movie"; id: number }
  | { kind: "profile"; name: string }
  | { kind: "stats"; who: string }
  | { kind: "list"; prefix: string }
  | { kind: "review"; who: string; type: "tv" | "movie"; id: number };

const NAME = /^[a-z0-9_]{3,24}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** ما يبدو مفتاحاً من قطعةٍ واحدة — الاسمُ الذي يطابقه يمرّ عبر `/s/u/` */
const TYPED = /^(?:[tm]\d{1,9}|l[0-9a-f]{10})$/;
const WORK = /^([tm])(\d{1,9})$/;

/** صاحبُ الإحصائيّات أو المراجعة: اسمٌ أو معرّف — والمعرّفُ لا يُقصّ (لا مدى يُبحث فيه عن صاحب) */
const isWho = (s: string) => NAME.test(s) || UUID.test(s);

/**
 * المسارُ الأصليّ ⇐ القصير. ما لا شكلَ قصيراً له (نقاشٌ، منشور، دعوة…) يعود كما هو — **لا يُكسر رابطٌ لأجل قِصَره**.
 * `author` اسمُ صاحب المراجعة إن عُرف (المسارُ الأصليُّ يحمل معرّفَه فقط).
 */
export function shortPath(path: string, o: { author?: string | null; lang?: string | null } = {}): string {
  const [rawPath, rawQuery = ""] = path.split("#")[0].split("?");
  const p = rawPath.replace(/\/+$/, "") || "/";
  const q = new URLSearchParams(rawQuery);
  let s: string | null = null;
  let m: RegExpExecArray | null;
  if ((m = /^\/(show|movie)\/(\d{1,9})$/.exec(p))) {
    s = `/s/${m[1] === "show" ? "t" : "m"}${m[2]}`;
  } else if ((m = /^\/u\/([^/]+)(\/stats)?$/.exec(p))) {
    const name = safeDecode(m[1]).toLowerCase();
    if (!isWho(name)) return path;
    s = m[2] ? `/s/${name}/stats` : TYPED.test(name) || UUID.test(name) ? `/s/u/${name}` : `/s/${name}`;
  } else if ((m = /^\/lists?\/([0-9a-f]{8})-([0-9a-f]{2})[0-9a-f]{2}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.exec(p))) {
    /* `/list/` هو مسارُ شاشة التطبيق، والويبُ `/lists/` — الاثنان يصلان هنا من أزرار المشاركة */
    s = `/s/l${m[1]}${m[2]}`.toLowerCase();
  } else if ((m = /^\/review\/(tv|movie)\/(\d{1,9})\/([0-9a-f-]{36})$/i.exec(p))) {
    const author = (o.author ?? "").trim().toLowerCase();
    const who = NAME.test(author) ? author : m[3].toLowerCase();
    if (!isWho(who)) return path;
    s = `/s/${who}/${m[1].toLowerCase() === "tv" ? "t" : "m"}${m[2]}`;
  }
  if (!s) return path;
  const tail = new URLSearchParams();
  if (q.get("card") === "rating") tail.set("r", "1");
  if (o.lang === "en") tail.set("l", "en");
  const t = tail.toString();
  return t ? `${s}?${t}` : s;
}

/** قطعُ ما بعد `/s/` ⇐ المفتاح، أو `null` لما لا يُقرأ. الصورُ (`og` · `rc`) يقرؤها المسارُ قبل هذا */
export function parseShortKey(segments: readonly string[]): ShortKey | null {
  const seg = segments.map((x) => safeDecode(x).trim().toLowerCase()).filter(Boolean);
  if (seg.length === 1) {
    const [a] = seg;
    const w = WORK.exec(a);
    if (w) return workKey(w[1], w[2]);
    if (/^l[0-9a-f]{10}$/.test(a)) return { kind: "list", prefix: a.slice(1) };
    return NAME.test(a) ? { kind: "profile", name: a } : null;
  }
  if (seg.length === 2) {
    const [a, b] = seg;
    if (a === "u") return NAME.test(b) || UUID.test(b) ? { kind: "profile", name: b } : null;
    if (!isWho(a)) return null;
    if (b === "stats") return { kind: "stats", who: a };
    const w = WORK.exec(b);
    if (!w) return null;
    const k = workKey(w[1], w[2]);
    return k ? { kind: "review", who: a, type: k.type, id: k.id } : null;
  }
  return null;
}

/**
 * مدى المعرّفات التي تبدأ بهذه الأحرف العشرة — يُقرأ بالفهرس (`id >= lo and id <= hi`) لا بـ`like` على نصٍّ يُحوَّل.
 * الأحرفُ الثمانيةُ الأولى ثمّ شرطة ثمّ اثنان: ترتيبُ uuid في Postgres بايتاً بايتاً = ترتيبُ نصِّه الست-عشريّ.
 */
export function listIdRange(prefix: string): { lo: string; hi: string } | null {
  if (!/^[0-9a-f]{10}$/.test(prefix)) return null;
  const a = prefix.slice(0, 8);
  const b = prefix.slice(8);
  return { lo: `${a}-${b}00-0000-0000-000000000000`, hi: `${a}-${b}ff-ffff-ffff-ffffffffffff` };
}

/**
 * 🆕 T650 — **رابطٌ من الموقع وصل التطبيق** (رابطٌ عامٌّ يعلنه `/.well-known/` للآيفون) ⇐ أين يُفتح. قارئٌ واحدٌ يقرؤه
 * `+native-intent` و`WidgetGate` معاً (وهو المختبَر هنا): العملُ والملفُّ والإحصائيّاتُ والقائمةُ شاشاتٌ أصليّة تُدفع بطريق لمسة الودجت
 * (بعد الجذر والجلسة، لا فوق الترحيب)، وما سواها على الموقع (قائمةٌ بأحرفها العشرة، مراجعةٌ باسم صاحبها، صفحةٌ لا شاشةَ لها) يُفتح
 * في طبقة الويب على الرابط نفسِه فيحوّله الخادمُ — **لا رابطَ من الموقع ينتهي بـ«Unmatched Route»**.
 * `null` لما ليس من الموقع أصلاً (مخطّطُ التطبيق، روابطُ الودجت) — يقرؤه غيرُه.
 */
export type SiteLink =
  | { kind: "work"; type: "tv" | "movie"; id: number }
  | { kind: "profile"; name: string }
  | { kind: "stats"; who: string }
  | { kind: "list"; id: string }
  | { kind: "web"; path: string };

const SITE = /^https?:\/\/(?:www\.)?loopztv\.com(\/[^#]*)?(?:#.*)?$/i;

export function siteLinkOf(url: string | null | undefined): SiteLink | null {
  const m = SITE.exec((url ?? "").trim());
  if (!m) return null;
  const full = m[1] || "/";
  const [rawPath] = full.split("?");
  const p = rawPath.replace(/\/+$/, "") || "/";
  const web: SiteLink = { kind: "web", path: full };
  let w: RegExpExecArray | null;
  if ((w = /^\/(show|movie)\/(\d{1,9})$/i.exec(p))) {
    const id = Number(w[2]);
    return id > 0 ? { kind: "work", type: w[1].toLowerCase() === "movie" ? "movie" : "tv", id } : web;
  }
  if ((w = /^\/u\/([^/]+)(\/stats)?$/i.exec(p))) {
    const who = safeDecode(w[1]).trim().toLowerCase();
    if (!isWho(who)) return web;
    return w[2] ? { kind: "stats", who } : { kind: "profile", name: who };
  }
  if ((w = /^\/lists\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.exec(p))) return { kind: "list", id: w[1].toLowerCase() };
  if ((w = /^\/s\/(.+)$/i.exec(p))) {
    const k = parseShortKey(w[1].split("/"));
    if (k?.kind === "work") return { kind: "work", type: k.type, id: k.id };
    if (k?.kind === "profile") return { kind: "profile", name: k.name };
    if (k?.kind === "stats") return { kind: "stats", who: k.who };
    return web;
  }
  return web;
}

function workKey(letter: string, digits: string): Extract<ShortKey, { kind: "work" }> | null {
  const id = Number(digits);
  return Number.isInteger(id) && id > 0 ? { kind: "work", type: letter === "t" ? "tv" : "movie", id } : null;
}

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}
