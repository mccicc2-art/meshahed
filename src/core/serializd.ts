// قارئُ Serializd — يحوّل ما قرأه متصفّحُ التطبيق من حساب العضو هناك إلى سجلّات الاستيراد المشتركة (`RawRecord`).
//
// 🆕 T876 (خالد ٨ ديسمبر: «نستورد منه»). Serializd لا يصدّر ملفّاً، لكنّ موقعه يقرأ واجهتَه بجلسة العضو — فالتطبيقُ يفتح
// الموقعَ في متصفّحه، والعضوُ يدخل في صفحة Serializd نفسِها، وسكربتٌ في الصفحة يقرأ المكتبةَ ويعيد **بياناتها وحدها**
// (`SerializdDump`) — الرمزُ لا يغادر الصفحة. هذا الملفُّ لا يعرف شيئاً عن الصفحة: يأخذ ما وصل وينقّيه، فهو يُختبر وحده.
//
// ⚖️ **كلُّ عملٍ بمعرّف TMDB** (مقيس على حساب الاختبار): لا مطابقةَ أسماءٍ تخطئ ولا رحلةَ خادمٍ لها (`tmdb-show`، D-154).
// والموسمُ الكاملُ في Serializd سجلٌّ واحدٌ بلا حلقات — فيُرسل موسماً (`seasons`) وتُحسب حلقاتُه على الخادم.
// ⚠️ **ما لا يُقرأ**: مسلسلٌ سُجّلت منه حلقاتٌ متفرّقة بلا موسمٍ كامل ولا حالة («أشاهده» · «أوقفته» · «تركته») لا يظهر في
// أيِّ قائمةٍ هناك — ولا في صفحة Serializd نفسِها. يُقال للعضو في الحصيلة.

import { cleanReviewText, type RawRecord } from "./importParse.ts";

/** حالُ المسلسل في قوائم Serializd — من أيِّ قائمةٍ قُرئ */
export type SerializdList = "watched" | "watching" | "watchlist" | "paused" | "dropped";

/** ما يعيده سكربتُ الصفحة — **غيرُ موثوق**: يمرّ كلُّه بالتنقية هنا */
export interface SerializdDump {
  shows: {
    id: number;
    name: string;
    lists: SerializdList[];
    /** أرقامُ المواسم المكتملة (لا معرّفاتُها — السكربتُ يترجمها) */
    full: number[];
    /** يومُ إضافة المسلسل لقائمة «شاهدته» — يومُ المواسم الكاملة (Serializd لا يحفظ يوماً لكلِّ موسم) */
    at?: string;
    /** حلقاتُ المواسم غير المكتملة بأيّامها */
    eps: { s: number; e: number; at?: string }[];
  }[];
  /** مدخلاتُ اليوميّات على المسلسل كلِّه (لا موسمٍ ولا حلقة): تقييمٌ من عشرة ونصٌّ إن كُتب */
  reviews: { id: number; rating: number; text: string; spoiler: boolean; at?: string }[];
  /** 🆕 مسلسلاتٌ تعذّرت قراءةُ مواسمها (عطلٌ عندهم أو سقفُ الطلبات) — تُقال للعضو، ولا توقف الباقي */
  unread?: number;
}

/** سقوفٌ تحرس من صفحةٍ أعادت ما لا يُعقل — مكتبةُ سنواتٍ تحت هذا بكثير */
export const SD_CAPS = { shows: 5000, eps: 20000, reviews: 5000 } as const;

const iso = (v: unknown): string | undefined => {
  if (typeof v !== "string") return undefined;
  const t = Date.parse(v);
  return Number.isFinite(t) ? new Date(t).toISOString() : undefined;
};
const posInt = (v: unknown, max: number): number | null => {
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= max ? n : null;
};

/**
 * 🆕 T876 — من مكتبة Serializd إلى سجلّات الاستيراد.
 * - مسلسلٌ واحدٌ لكلِّ معرّف، ولو ورد في قائمتين («شاهدتُ موسمين» و«أوقفته»).
 * - «أنوي مشاهدته» وحدَه ⇐ يدخل المكتبةَ بلا مشاهدة (`planned`).
 * - «أوقفته» ⇐ موقوف · «تركته» ⇐ متروك.
 * - التقييمُ والرأيُ من **أحدث** مدخلٍ على المسلسل كلِّه؛ والتقييمُ من عشرة كما في Loopz (خمسُ نجومٍ = ١٠، مقيس).
 */
export function serializdRecords(dump: SerializdDump): { records: RawRecord[]; shows: number } {
  type Rec = Extract<RawRecord, { kind: "tmdb-show" }>;
  const out = new Map<number, Rec & { lists: Set<SerializdList> }>();
  let epBudget: number = SD_CAPS.eps;

  for (const raw of (Array.isArray(dump?.shows) ? dump.shows : []).slice(0, SD_CAPS.shows)) {
    const id = posInt(raw?.id, 10_000_000);
    if (!id) continue;
    const name = typeof raw.name === "string" ? raw.name.trim().slice(0, 300) : "";
    const rec = out.get(id) ?? { kind: "tmdb-show" as const, tmdbId: id, title: name, episodes: [], lists: new Set<SerializdList>() };
    if (!rec.title && name) rec.title = name;
    for (const l of Array.isArray(raw.lists) ? raw.lists : []) if (["watched", "watching", "watchlist", "paused", "dropped"].includes(l)) rec.lists.add(l);
    const at = iso(raw.at);
    const seen = new Set((rec.seasons ?? []).map((x) => x.season));
    for (const s of Array.isArray(raw.full) ? raw.full : []) {
      const n = posInt(s, 500);
      /* الموسمُ صفر («خاصّة») لا يُحسب مشاهَداً كلُّه — كقاعدة «شاهدتُه كلَّه» في Loopz */
      if (!n || seen.has(n)) continue;
      seen.add(n);
      (rec.seasons ??= []).push(at ? { season: n, at } : { season: n });
    }
    const have = new Set(rec.episodes.map((x) => `${x.s}-${x.e}`));
    for (const ep of Array.isArray(raw.eps) ? raw.eps : []) {
      if (epBudget <= 0) break;
      const s = posInt(ep?.s, 500);
      const e = posInt(ep?.e, 5000);
      /* حلقةٌ من موسمٍ مكتملٍ يحسبه الخادم — لا تُرسل مرّتين */
      if (!s || !e || seen.has(s) || have.has(`${s}-${e}`)) continue;
      have.add(`${s}-${e}`);
      const epAt = iso(ep.at);
      rec.episodes.push(epAt ? { s, e, at: epAt } : { s, e });
      epBudget--;
    }
    out.set(id, rec);
  }

  /* اليوميّاتُ من الأحدث: التقييمُ أحدثُ تقييم (رأيُه اليوم في العمل — في Loopz تقييمٌ واحدٌ للعمل)، والرأيُ أحدثُ نصّ.
     ⚖️ قد يكونان من مدخلين (قيّمه ٨ بلا نصّ بعد أن كتب رأياً بـ٦): يُكتب الرأيُ مع التقييم الأحدث — المراجعةُ المستقلّة نبّهت،
     والقرارُ أنّ التقييمَ الأحدثَ هو الصادقُ اليوم */
  const reviews = (Array.isArray(dump?.reviews) ? dump.reviews : [])
    .slice(0, SD_CAPS.reviews)
    .map((r) => ({ r, at: iso(r?.at) }))
    .sort((a, b) => (b.at ?? "").localeCompare(a.at ?? ""));
  for (const { r, at } of reviews) {
    const id = posInt(r?.id, 10_000_000);
    const rec = id ? out.get(id) : undefined;
    /* رأيٌ في مسلسلٍ لم يرد في أيِّ قائمة لا يُنشئ عملاً في المكتبة — قد يكون رأياً فيما لم يشاهده */
    if (!rec) continue;
    const rating = Number(r.rating);
    if (rec.rating == null && Number.isFinite(rating) && rating >= 1 && rating <= 10) rec.rating = Math.round(rating);
    const text = cleanReviewText(typeof r.text === "string" ? r.text : "");
    if (!rec.review && text) rec.review = { text, ...(at ? { at } : {}), spoiler: r.spoiler === true };
  }

  const records: RawRecord[] = [];
  for (const { lists, ...rec } of out.values()) {
    const watchedAny = rec.episodes.length > 0 || (rec.seasons?.length ?? 0) > 0;
    if (lists.has("dropped")) rec.state = "dropped";
    else if (lists.has("paused")) rec.state = "paused";
    if (!watchedAny && lists.has("watchlist")) rec.planned = true;
    records.push(rec);
  }
  return { records, shows: records.length };
}
