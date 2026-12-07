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
 *
 * 🆕 T820 — **يُعرض القديمُ ويُجدَّد بعد الردّ** (قياسُ ٧ ديسمبر: خمسُ قراءاتٍ باردةٍ في ٢٣ ساعة، كلٌّ منها ٨–١٠ ثوانٍ لعضوٍ ينتظر):
 * الستُّ ساعات صارت **عمرَ نضارة** لا عمرَ بقاء — الهيكلُ يبقى ثلاثةَ أيّام، وما تجاوز نضارتَه يُعرض فوراً ويُبنى بدله في الخلفية
 * (`defer` = `after` من المسار). والبناءُ الناقص (بطاقةٌ بلا ملصقات) **لا يحلّ محلَّ بطاقةٍ كاملة**: يُدمج بطاقةً بطاقة، فلا يرجع
 * هيكلٌ سليمٌ ناقصاً لأنّ TMDB تعثّر لحظةً. ولا ينتظر أحدٌ البناءَ إلّا أوّلَ زائرٍ لمنطقةٍ لم يُبنَ لها شيءٌ بعد (الذاكرةُ لكلِّ منطقة).
 */
export type CardSkeleton = { posters: string[]; setCount: number };
export type Skeletons = Record<string, CardSkeleton>;
/** ستُّ ساعات (أحمد «٢أ»): فيلمٌ جديدٌ لمخرجٍ أو تغيّرُ قائمة جائزةٍ يظهر خلالها — 🆕 T820: عمرُ النضارة، بعده يُجدَّد في الخلفية */
export const SKELETON_TTL_S = 6 * 60 * 60;
/** هيكلٌ فيه بطاقةٌ بلا ملصقات يُعاد بناؤه بعد عشر دقائق (في الخلفية) — يُشفى قريباً بدل أن يبقى ناقصاً ستَّ ساعات */
export const PARTIAL_TTL_S = 10 * 60;
/** 🆕 T820 — عمرُ البقاء في الذاكرة: يُعرض القديمُ خلاله وإن فاتت نضارتُه، فلا ينتظر زائرٌ البناءَ بعد كلِّ ستِّ ساعات */
export const SHELF_TTL_S = 3 * 24 * 60 * 60;
/** 🆕 T820 — قفلُ التجديد: نسخٌ كثيرةٌ ترى القديمَ معاً فلا يبني منها إلّا واحدةٌ في دقيقتين */
export const REFRESH_LOCK_S = 120;
/** 🆕 T820 — ٢ → ٣: المحفوظُ صار غلافاً `{ v, at, full }` لا الهيكلَ وحده */
const KEY_VERSION = 3;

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

/** ما يُحفظ: الهيكلُ، ومتى بُني، وهل كلُّ بطاقاته بملصقات */
type Shelf = { v: Skeletons; at: number; full: boolean };

/** بناءٌ جارٍ لكلِّ مفتاح في هذه النسخة: طلباتٌ متزامنةٌ على مفتاحٍ بارد تنتظر البناءَ نفسَه بدل أن يبني كلٌّ منها ألفَي نداء */
const building = new Map<string, Promise<Skeletons>>();

function validSkeletons(v: unknown): v is Skeletons {
  if (!v || typeof v !== "object" || Array.isArray(v)) return false;
  return Object.values(v as Record<string, unknown>).every(
    (s) => !!s && typeof s === "object" && Array.isArray((s as CardSkeleton).posters) && typeof (s as CardSkeleton).setCount === "number",
  );
}

function validShelf(v: unknown): v is Shelf {
  if (!v || typeof v !== "object") return false;
  const s = v as Shelf;
  return typeof s.at === "number" && typeof s.full === "boolean" && validSkeletons(s.v) && Object.keys(s.v).length > 0;
}

const withPosters = (v: Skeletons) => Object.values(v).filter((s) => s.posters.length).length;

/**
 * 🆕 T820 — **الجديدُ بطاقةً بطاقة، والقديمُ لما تعثّر**: بطاقةٌ بُنيت بلا ملصقاتٍ تأخذ ملصقاتِ القديم وعددَه إن كانت له، فبناءٌ تعثّر
 * فيه TMDB لا يُنقص هيكلاً كان كاملاً. وبطاقةٌ حُذفت من التعريف تسقط (الجديدُ هو المرجع في المفاتيح).
 */
export function mergeSkeletons(fresh: Skeletons, old: Skeletons | null): Skeletons {
  if (!old) return fresh;
  const out: Skeletons = {};
  for (const [slug, card] of Object.entries(fresh)) {
    const prev = old[slug];
    out[slug] = !card.posters.length && prev?.posters.length ? prev : card;
  }
  return out;
}

/** يُحفظ ما فيه ملصقاتٌ لأكثر من نصف البطاقات — هيكلٌ فارغٌ (TMDB معطّلٌ لحظتها) لا يُحفظ فيُعاد بناؤه في الطلب التالي */
async function shelve(store: SkeletonStore | null, key: string, v: Skeletons, now: number): Promise<void> {
  const all = Object.keys(v).length;
  if (!store || !all || withPosters(v) <= all / 2) return;
  const shelf: Shelf = { v, at: now, full: withPosters(v) === all };
  await store.set(key, shelf, { ttl: SHELF_TTL_S }).catch(() => undefined);
}

function once(key: string, run: () => Promise<Skeletons>): Promise<Skeletons> {
  const running = building.get(key);
  if (running) return running;
  const p = run().finally(() => building.delete(key));
  building.set(key, p);
  return p;
}

/**
 * الهيكلُ من الذاكرة، أو يُبنى (`build`) ويُحفظ.
 * - **طازج** (أحدثُ من ستِّ ساعات وكامل، أو ناقصٌ أحدثُ من عشر دقائق) ← يُعاد كما هو (`hit`).
 * - **فاتت نضارتُه** ← يُعاد فوراً (`stale`) ويُجدَّد بعد الردّ عبر `defer`، بقفلٍ في الذاكرة كي لا تبنيه نسخٌ كثيرةٌ معاً.
 *   بلا `defer` (اختبارٌ أو مسارٌ آخر) يُعاد القديمُ ولا يُجدَّد — أفضلُ من انتظار ثماني ثوانٍ.
 * - **لا شيء** ← يُبنى الآن وينتظره الطالب (`miss`) — أوّلُ زائرٍ لمنطقةٍ بلا هيكل.
 */
export async function curatedSkeletons(
  lang: "ar" | "en",
  hash: string,
  build: () => Promise<Skeletons>,
  store: SkeletonStore | null,
  onPath?: (path: "hit" | "stale" | "miss") => void,
  defer?: (task: () => Promise<void>) => void,
  now: () => number = Date.now,
): Promise<Skeletons> {
  const key = skeletonKey(lang, hash);
  let shelf: Shelf | null = null;
  if (store) {
    try {
      const got = await store.get(key);
      if (validShelf(got)) shelf = got;
    } catch {
      /* الذاكرةُ تعذّرت — يُبنى كما كان */
    }
  }

  if (shelf) {
    const age = now() - shelf.at;
    const freshFor = (shelf.full ? SKELETON_TTL_S : PARTIAL_TTL_S) * 1000;
    if (age < freshFor) {
      onPath?.("hit");
      return shelf.v;
    }
    onPath?.("stale");
    const old = shelf.v;
    const refresh = async () => {
      if (!store) return;
      const lockKey = `${key}:refreshing`;
      try {
        if (await store.get(lockKey)) return;
        await store.set(lockKey, 1, { ttl: REFRESH_LOCK_S });
      } catch {
        return;
      }
      try {
        /* مفتاحٌ مستقلٌّ للخلفية (المراجعُ المستقلّ): طلبٌ ظاهرٌ لا ينضمّ إلى تجديدٍ قد يُرفض بـ«ضاعت اللغة» فيرى خطأً */
        const fresh = await once(`bg:${key}`, build);
        await shelve(store, key, mergeSkeletons(fresh, old), now());
      } catch (e) {
        /* تجديدٌ تعثّر — القديمُ باقٍ ويُحاول طلبٌ بعد القفل. **ويُسجَّل**: فشلٌ يتكرّر لا يُخفي هيكلاً عمرُه أيّام */
        console.warn(`[skeletons] refresh failed ${key}: ${String(e).slice(0, 160)}`);
      }
    };
    /* `after` قد يرمي خارج نطاق الطلب — يُعاد القديمُ على كلِّ حال بدل خطأٍ ٥٠٠ */
    try {
      defer?.(refresh);
    } catch {
      /* لا تجديدَ هذه المرّة */
    }
    return old;
  }

  onPath?.("miss");
  return once(key, async () => {
    const fresh = await build();
    await shelve(store, key, fresh, now());
    return fresh;
  });
}
