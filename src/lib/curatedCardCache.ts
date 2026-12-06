/**
 * ====== هيكلُ بطاقات القوائم الجاهزة في ذاكرة Vercel المشتركة — T795 ======
 *
 * **لماذا** (تشخيصُ بطء الخادم، ٦ ديسمبر ٢٠٢٦ — `claude/PERF-SERVER-SLOWNESS-2026-12-05.md`): «قوائمُ لوبز» في «اكتشف» ٦٣ قائمةً في
 * ١٢ سلسلة، وكلُّ طلبٍ كان يبني ملصقاتِها الأربعة وعددَ أعمالها من TMDB — بحثٌ عن كلِّ اسم، ورصيدُ كلِّ مخرجٍ وتفاصيلُ أفلامه، وقوائمُ
 * الجوائز والأعلى تقييماً. نتائجُ TMDB محفوظةٌ ساعةً، لكنّ الطلبَ الواحد يقرؤها واحدةً واحدة: **١٨٩٦ نداءً و١٥٫٨ ثانية** في أوّل طلبٍ بعد
 * إصدار ٥ ديسمبر. قرارُ أحمد ٦ ديسمبر «١أ ٢أ»: يُحفظ **الهيكلُ** ستَّ ساعات.
 *
 * 🔑 **ما يُحفظ هو ما لا يخصّ أحداً**: ملصقاتُ البطاقة وعددُ أعمال قائمتها، **بلغة القارئ** (مفتاحٌ لكلِّ لغة — ملصقُ TMDB يتبعها). أمّا
 * الحفظُ والإعجابُ والمراجعةُ وعدّادُ القاعدة فتُقرأ في كلِّ طلبٍ كما كانت. **قراءةٌ واحدةٌ** لكلِّ طلب بدل قرابة ألفين.
 *
 * ⚖️ **ذاكرةُ Vercel التشغيليّة** (`getCache` من `@vercel/functions`): تبقى بعد الإصدار لأنّ مفتاحها مفتاحُنا لا رقمُ البناء، وتنقضي
 * بمدّتها. وإن تعذّرت (محلّيّاً، أو عطلٌ) يُبنى الهيكلُ كما كان — **لا تتوقّف الصفحةُ على الذاكرة**. ورقمُ النسخة في المفتاح يُغيَّر
 * إن تغيّر شكلُ الهيكل، فلا يُقرأ قديمٌ بشكلٍ جديد.
 */
export type CardSkeleton = { posters: string[]; setCount: number };
export type Skeletons = Record<string, CardSkeleton>;

/** ستُّ ساعات (أحمد «٢أ»): فيلمٌ جديدٌ لمخرجٍ أو تغيّرُ قائمة جائزةٍ يظهر خلالها */
export const SKELETON_TTL_S = 6 * 60 * 60;
/** هيكلٌ فيه بطاقةٌ بلا ملصقات (TMDB تعثّر في البناء البارد) يُحفظ عشرَ دقائق فقط — يُشفى قريباً بدل أن يبقى ناقصاً ستَّ ساعات */
export const PARTIAL_TTL_S = 10 * 60;
const KEY_VERSION = 2;

/**
 * بصمةٌ قصيرةٌ لتعريف القوائم (`FRANCHISES`): تعديلُ عناوين قائمةٍ أو مخرجها يغيّر المفتاحَ فيُبنى من جديد في الإصدار نفسِه، وإصدارٌ
 * لا يمسّها يبقي الذاكرة (ملاحظةُ المراجع المستقلّ). djb2 — يكفي للتمييز، لا للأمان.
 */
export function defsHash(defs: unknown): string {
  const text = JSON.stringify(defs);
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

export type SkeletonStore = {
  get: (key: string) => Promise<unknown | null>;
  set: (key: string, value: unknown, options?: { ttl?: number }) => Promise<void>;
};

export const skeletonKey = (lang: "ar" | "en", hash: string) => `discover:curated-skeleton:v${KEY_VERSION}:${hash}:${lang}`;

/** بناءٌ جارٍ لكلِّ مفتاح في هذه النسخة: طلباتٌ متزامنةٌ على مفتاحٍ بارد تنتظر البناءَ نفسَه بدل أن يبني كلٌّ منها ألفَي نداء */
const building = new Map<string, Promise<Skeletons>>();

function valid(v: unknown): v is Skeletons {
  if (!v || typeof v !== "object" || Array.isArray(v)) return false;
  return Object.values(v as Record<string, unknown>).every(
    (s) => !!s && typeof s === "object" && Array.isArray((s as CardSkeleton).posters) && typeof (s as CardSkeleton).setCount === "number",
  );
}

/**
 * الهيكلُ من الذاكرة، أو يُبنى (`build`) ويُحفظ. **هيكلٌ فارغٌ لا يُحفظ** (TMDB معطّلٌ لحظتها): يُعاد بناؤه في الطلب التالي بدل أن
 * تبقى البطاقاتُ بلا ملصقاتٍ ستَّ ساعات.
 */
export async function curatedSkeletons(
  lang: "ar" | "en",
  hash: string,
  build: () => Promise<Skeletons>,
  store: SkeletonStore | null,
  onPath?: (path: "hit" | "miss") => void,
): Promise<Skeletons> {
  const key = skeletonKey(lang, hash);
  if (store) {
    try {
      const hit = await store.get(key);
      if (valid(hit) && Object.keys(hit).length) {
        onPath?.("hit");
        return hit;
      }
    } catch {
      /* الذاكرةُ تعذّرت — يُبنى كما كان */
    }
  }
  onPath?.("miss");
  const running = building.get(key);
  if (running) return running;
  const p = (async () => {
    const fresh = await build();
    const all = Object.values(fresh);
    const withPosters = all.filter((s) => s.posters.length).length;
    if (store && all.length && withPosters > all.length / 2) {
      const ttl = withPosters === all.length ? SKELETON_TTL_S : PARTIAL_TTL_S;
      await store.set(key, fresh, { ttl }).catch(() => undefined);
    }
    return fresh;
  })();
  building.set(key, p);
  try {
    return await p;
  } finally {
    building.delete(key);
  }
}
