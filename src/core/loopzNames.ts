/**
 * ====== أسماءُ «Loopz» تُصحَّح عند مصدر TMDB — D-1266 ======
 *
 * **القاعدة** (أحمد، ٤ أكتوبر ٢٠٢٦): كلُّ عملٍ باسمه الإنجليزيّ، والعملُ العربيُّ باسمه العربيّ.
 *
 * **لماذا عند المصدر لا عند كلِّ سطح**: طريقةُ العرض كانت تُطبَّق على الصفوف المخزَّنة والبحث وحدَهما؛
 * صفوفُ «اكتشف» وصفحةُ العمل والمقترحاتُ والطاقمُ تأخذ اسمَ TMDB بلغة الواجهة مباشرةً. ووضعٌ صار افتراضَ
 * الجميع لا يصحّ أن يغيّر نصفَ الشاشة ويترك نصفَها — اسمان لعملٍ واحدٍ في شاشةٍ واحدة هو العطلُ الذي
 * عالجته D-147/D-273. فالتصحيحُ يقع مرّةً في `tmdb()`، وكلُّ قارئٍ يأخذ الاسمَ الصحيح بلا أن يتغيّر فيه حرف.
 *
 * **دالّتان خالصتان** (لا Supabase ولا `next/headers` — تُختبران بلا شبكة):
 * - `collectEnglish` تجمع أسماءَ الردِّ الإنجليزيّ بمفتاح العمل.
 * - `applyLoopzNames` تعيد **نسخةً** من الردِّ وقد صُحّحت أسماءُ صفوف الأعمال فيه. نسخةٌ لأنّ الردَّ
 *   الأصليَّ مشتركٌ بين طلباتٍ متزامنة (`inFlight`) ومحفوظٌ احتياطاً (`lastGood`) — وقارئٌ بوضعٍ آخر
 *   لا يجوز أن يرى ما صُحّح لغيره.
 *
 * **«صفُّ عملٍ»** = كائنٌ فيه `id` و`original_language` واسمٌ مع أصله (`title`+`original_title` أو
 * `name`+`original_name`). الحلقاتُ والمواسمُ والأشخاصُ والفيديوهاتُ لا تحمل الأصلَ فلا تُمسّ.
 */

type Json = unknown;

const MAX_DEPTH = 8;

function workKind(o: Record<string, unknown>): "m" | "t" | null {
  if (typeof o.id !== "number" || typeof o.original_language !== "string") return null;
  if (typeof o.title === "string" && typeof o.original_title === "string") return "m";
  if (typeof o.name === "string" && typeof o.original_name === "string") return "t";
  return null;
}

function walk(node: Json, visit: (o: Record<string, unknown>, kind: "m" | "t") => void, depth = 0): void {
  if (!node || typeof node !== "object" || depth > MAX_DEPTH) return;
  if (Array.isArray(node)) {
    for (const x of node) walk(x, visit, depth + 1);
    return;
  }
  const o = node as Record<string, unknown>;
  const kind = workKind(o);
  if (kind) visit(o, kind);
  for (const v of Object.values(o)) if (v && typeof v === "object") walk(v, visit, depth + 1);
}

const keyOf = (kind: "m" | "t", id: unknown) => `${kind}:${String(id)}`;

/** أسماءُ الأعمال في ردٍّ إنجليزيّ (`language=en-US`) — مفتاحُها `m:<id>` أو `t:<id>` */
export function collectEnglish(json: Json): Map<string, string> {
  const out = new Map<string, string>();
  walk(json, (o, kind) => {
    const name = (kind === "m" ? o.title : o.name) as string;
    if (name && name.trim()) out.set(keyOf(kind, o.id), name);
  });
  return out;
}

/**
 * 🆕 T768 (أحمد ٥ ديسمبر «٢ ب» بلقطة The Amazing Digital Circus بملصق «السيرك» من شاهد) — **الملصقُ يتبع الاسم**: العملُ
 * الأجنبيُّ يُعرض باسمه الإنجليزيّ، فملصقُه الإنجليزيُّ معه. كان الردُّ العربيُّ يُبقي `poster_path` العربيّ — وهو ما يرفعه
 * مساهمو TMDB للعمل بلغتنا، فوصل ملصقُ مسلسلٍ سعوديٍّ آخرَ على صفحة عملٍ أستراليّ. مفتاحُها كمفتاح الأسماء، وما لا ملصقَ له في
 * الردّ الإنجليزيّ لا يدخل (يبقى ما في الصفّ — ملصقٌ بلغةٍ أخرى أهونُ من فراغ).
 */
export function collectEnglishPosters(json: Json): Map<string, string> {
  const out = new Map<string, string>();
  walk(json, (o, kind) => {
    const p = o.poster_path;
    if (typeof p === "string" && p) out.set(keyOf(kind, o.id), p);
  });
  return out;
}

/**
 * 🔴 D-1267 — **أعمالٌ في الردِّ تحتاج اسماً إنجليزيّاً وليس لها واحدٌ في `english`**.
 *
 * رُصد على الإنتاج بعد D-1266 بدقائق: «رائجُ اليوم» أعاد صفّين من عشرةٍ بلا تصحيح («الملكة الحمراء» وهو
 * Red Queen، و«ロメリア戦記» وهو Romelia War Chronicle) وصفحتاهما صحيحتان. السبب: القائمةُ تُسأل بلغتين
 * وكلُّ ردٍّ يُخبَّأ ساعةً **على حدة**، فقائمةٌ متغيّرةٌ يكون ردُّها العربيُّ أقدمَ من الإنجليزيِّ بدقائق —
 * وما دخلها أو خرج منها بينهما لا اسمَ له في الخريطة. فهذه يُسأل عن كلٍّ منها وحدَه (تفصيلُه بـ`en-US`،
 * وهو نداءُ صفحةِ العمل نفسُه فيتشاركان التخبئة).
 */
export function missingEnglish(json: Json, english: Map<string, string>): { kind: "m" | "t"; id: number; key: string }[] {
  const out = new Map<string, { kind: "m" | "t"; id: number; key: string }>();
  walk(json, (o, kind) => {
    const lang = o.original_language as string;
    if (lang === "ar" || lang === "en") return;
    const key = keyOf(kind, o.id);
    if (!english.has(key) && !out.has(key)) out.set(key, { kind, id: o.id as number, key });
  });
  return [...out.values()];
}

/**
 * يعيد نسخةً من `json` بأسماء Loopz.
 * - لغةُ العمل `ar` أو `en` ⇒ اسمُه الأصليّ (وهو ما في الصفّ نفسِه — بلا نداء).
 * - غيرُهما ⇒ الاسمُ الإنجليزيُّ من `english` إن وُجد؛ وإلّا يبقى ما في الصفّ: هو الإنجليزيُّ أصلاً حين
 *   يكون الردُّ نفسُه بـ`en-US` (`english = null`)، واسمُ لغة الواجهة حين يسقط النداءُ الإنجليزيّ.
 *   (TMDB يعيد الأصليَّ مكانَ الإنجليزيِّ الغائب — فعملٌ بلا اسمٍ إنجليزيٍّ يبقى بأصله.)
 */
export function applyLoopzNames<T>(
  json: T,
  english: Map<string, string> | null,
  /** 🆕 الاسمُ العربيُّ الرسميّ من منصّة العمل (`officialNames`) — يُطبَّق في المرور نفسِه فلا نسخةَ ثانية */
  official: ReadonlyMap<string, string> | null = null,
  /** 🆕 T768 — ملصقاتُ الردّ الإنجليزيّ (`collectEnglishPosters`): العملُ الذي يُعرض بالإنجليزيّة يأخذ ملصقَه الإنجليزيّ */
  posters: ReadonlyMap<string, string> | null = null,
): T {
  if (!json || typeof json !== "object") return json;
  const copy = structuredClone(json);
  walk(copy, (o, kind) => {
    const field = kind === "m" ? "title" : "name";
    const original = (kind === "m" ? o.original_title : o.original_name) as string;
    const lang = o.original_language as string;
    if (lang === "ar") {
      if (original && original.trim()) o[field] = original;
      return;
    }
    /* 🆕 قرارُ أحمد ١ ديسمبر ٢٠٢٦ («١ أ ٢ أ»): العملُ الأجنبيُّ الذي سجّلنا اسمَه العربيَّ كما تكتبه منصّتُه
       (ديزني+، نتفليكس…) يُعرض به في الواجهة العربيّة — يسبق الإنجليزيَّ ولا يسبق أصلَ العمل العربيّ.
       وملصقُه العربيُّ يبقى معه: الاسمُ العربيُّ الرسميُّ وملصقُ منصّته العربيُّ وجهان لقرارٍ واحد */
    const named = official?.get(keyOf(kind, o.id));
    if (named) {
      o[field] = named;
      return;
    }
    /* T768 — من هنا يُعرض العملُ بالإنجليزيّة، فملصقُه الإنجليزيّ */
    const poster = posters?.get(keyOf(kind, o.id));
    if (poster && "poster_path" in o) o.poster_path = poster;
    if (lang === "en") {
      if (original && original.trim()) o[field] = original;
      return;
    }
    const en = english?.get(keyOf(kind, o.id));
    if (en) o[field] = en;
  });
  return copy;
}

/**
 * 🆕 **الأسماءُ العربيّةُ الرسميّة وحدَها** — لوضع «حسب لغة التطبيق» في الواجهة العربيّة: اسمُ TMDB العربيُّ
 * يكتبه مساهموه فيأتي ترجمةً اجتهاديّة، والاسمُ الذي سجّلناه من منصّة العمل يسبقه. والعملُ العربيُّ لا يُمسّ.
 * خريطةٌ فارغةٌ ⇒ الردُّ نفسُه بلا نسخ (الافتراضُ لا يدفع شيئاً).
 */
export function applyOfficialNames<T>(json: T, official: ReadonlyMap<string, string>): T {
  if (!json || typeof json !== "object" || official.size === 0) return json;
  let hit = false;
  walk(json, (o, kind) => {
    if (!hit && o.original_language !== "ar" && official.has(keyOf(kind, o.id))) hit = true;
  });
  if (!hit) return json;
  const copy = structuredClone(json);
  walk(copy, (o, kind) => {
    if (o.original_language === "ar") return;
    const named = official.get(keyOf(kind, o.id));
    if (named) o[kind === "m" ? "title" : "name"] = named;
  });
  return copy;
}

/** مفتاحُ العمل في خرائط الأسماء — `m:<id>` للفيلم و`t:<id>` للمسلسل */
export function workKey(media: "movie" | "tv", id: number): string {
  return keyOf(media === "movie" ? "m" : "t", id);
}

/**
 * 🆕 D-1275 — **وضعُ «الاسم الأصلي» عند المصدر أيضاً**: نسخةٌ من `json` وكلُّ صفِّ عملٍ فيها باسمه الأصليّ.
 *
 * الوضعُ كان يُطبَّق على المكتبة والقوائم والبحث وحدَها (حيث يمرّ الاسمُ بـ`resolveMediaTitle`)؛ صفوفُ «اكتشف»
 * والمقترحاتُ وأعمالُ الشخص والتريلراتُ وعنوانُ صفحة العمل تأخذ اسمَ TMDB بلغة الواجهة — فمن اختاره رأى
 * «هجوم العمالقة» في رفٍّ و«進撃の巨人» في مكتبته. العطلُ نفسُه الذي أغلقته D-1266 لوضع «Loopz»، بالعلاج نفسِه.
 * **وهو مجّانيّ**: الأصلُ في الصفِّ نفسِه (`original_title`/`original_name`) — لا نداءَ ثانياً ولا خريطة.
 * صفٌّ أصلُه فارغٌ يبقى باسمه. («الكتابةُ الصوتيّة» ليست هنا: أسماؤها في قاعدتنا لا في ردِّ TMDB.)
 */
export function applyOriginalNames<T>(json: T): T {
  if (!json || typeof json !== "object") return json;
  const copy = structuredClone(json);
  walk(copy, (o, kind) => {
    const original = (kind === "m" ? o.original_title : o.original_name) as string;
    if (original && original.trim()) o[kind === "m" ? "title" : "name"] = original;
  });
  return copy;
}
