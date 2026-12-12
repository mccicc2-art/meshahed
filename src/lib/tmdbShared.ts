/**
 * ====== أجوبةُ TMDB تبقى بعد الإصدار — T950 (البند ٩، أحمد ١٢ ديسمبر «٧٢ د») ======
 *
 * **لماذا**: سجلّاتُ ١١ ديسمبر — أوّلُ دقائقَ بعد كلِّ إصدارٍ (١٠:٠٥ · ١٦:٣٤ · ١٧:٤٦ · ١٨:٤١ بتوقيت الرياض) تجاوز فيها `me/home` و`me/widget`
 * و`discover/personal` و`discover/trailers` و`me/library` والملفّاتُ عشرَ ثوانٍ (حتى ٢٨ث)، بخمسمئة إلى تسعمئة نداءٍ إلى TMDB لكلِّ طلب، كلٌّ
 * منها رحلةٌ كاملة (`tmdb fetch … +1200ms`). ذاكرةُ `fetch` في Next (`revalidate: 3600`) لم تُغنِ عنها بعد الإصدار. هنا طبقتان أمام الشبكة:
 *  1. **ذاكرةُ النسخة** (ساعة، آخرُ ٦٠٠ جواب): الطلبُ الثاني في النسخة نفسِها لا يخرج.
 *  2. **ذاكرةُ Vercel التشغيليّة** (`getCache`، ستُّ ساعات) — **مفتاحُها مفتاحُنا لا رقمُ البناء**، فتبقى بعد الإصدار (نهجُ T795 لبطاقات
 *     «قوائم لوبز»). تُسأل حين تخلو الأولى، بسقف ٣٥٠ms: ذاكرةٌ بطيئةٌ لا تحبس طلباً — الشبكةُ بعدها كما كانت.
 *
 * 🔑 **نصٌّ لا كائن**: يُحفظ الجوابُ نصّاً ويُقرأ بـ`JSON.parse` عند كلِّ إصابة — مستدعٍ يعدّل مصفوفةً في الجواب (ترتيبٌ في مكانه) لا يُفسد
 *    الجوابَ المحفوظ لطلبٍ آخر.
 * 🔑 **مفتاحٌ بلا `api_key`** ومعاملاتُه مرتّبة: الرابطُ نفسُه بترتيبٍ آخر جوابٌ واحد، والمفتاحُ السرّيّ لا يُكتب في أيِّ ذاكرةٍ مشتركة.
 * ⚖️ **البحثُ وما يتبدّل في اليوم لا يدخل المشتركة** (`/search` · `/trending` · `/discover`): نصُّ البحث مفاتيحُ لا تتكرّر، والرائجُ يتغيّر —
 *    يكفيهما ساعةُ النسخة. والجوابُ فوق ٤٠٠ك.ب لا يُحفظ في المشتركة.
 * ⚖️ **الثمن**: تفاصيلُ عملٍ عُدّلت في TMDB تظهر بعد ستِّ ساعاتٍ على الأكثر (كانت ساعة).
 */

export const MEM_TTL_MS = 60 * 60_000;
/** ↪️ مراجعةُ T950 — السقفُ بالحجم لا بالعدد: طلبٌ باردٌ واحدٌ يسأل ٥٠٠–٩٠٠ جواب، فستُّمئة جوابٍ كانت تُخرج أوّلَه قبل آخره */
export const MEM_MAX_CHARS = 24_000_000;
/** ↪️ مراجعةُ T950 — عملٌ تُعرض حلقتُه اليوم أو غداً: نصفُ ساعةٍ في النسخة ولا مشتركة (التقويمُ و«التالي» وإشعارُ الحلقة يقرؤون التاريخ) */
export const AIRING_TTL_MS = 30 * 60_000;
export const SHARED_TTL_S = 6 * 60 * 60;
export const SHARED_WAIT_MS = 350;
export const SHARED_MAX_BYTES = 400_000;

export type SharedStore = {
  get: (key: string) => Promise<unknown | null>;
  set: (key: string, value: unknown, options?: { ttl?: number }) => Promise<void>;
};

/** مفتاحُ الجواب: المسارُ ومعاملاتُه مرتّبةً، بلا `api_key` */
export function tmdbCacheKey(href: string): string {
  const u = new URL(href);
  u.searchParams.delete("api_key");
  const params = [...u.searchParams.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `tmdb:v1:${u.pathname}?${params.map(([k, v]) => `${k}=${v}`).join("&")}`;
}

/** يدخل الذاكرةَ المشتركة؟ — التفاصيلُ والمواسمُ والتوصياتُ والأشخاص نعم؛ البحثُ والرائجُ والاستكشافُ لا */
export function sharedEligible(path: string): boolean {
  const p = path.replace(/^\/3(?=\/)/, "");
  if (/^\/(search|trending|discover)\b/.test(p)) return false;
  /* ↪️ مراجعةُ T950 — قوائمُ تتبدّل يوميّاً وأماكنُ المشاهدة: ساعةُ النسخة تكفيها */
  if (/^\/(movie\/(upcoming|now_playing)|tv\/(on_the_air|airing_today))\b/.test(p)) return false;
  if (/\/(popular|top_rated|watch\/providers)\b/.test(p) || /^\/watch\/providers\b/.test(p)) return false;
  return true;
}

/**
 * ↪️ مراجعةُ T950 — **قريبُ العرض لا يُحفظ طويلاً**: مسلسلٌ حلقتُه التاليةُ اليومَ أو غداً، أو موسمٌ فيه حلقةٌ تُعرض خلال يومين (قبلها أو
 * بعدها) ⇐ نصفُ ساعةٍ في النسخة وبلا مشتركة. `today` بصيغة YYYY-MM-DD (UTC).
 */
export function airingSoon(json: unknown, today: string): boolean {
  if (!json || typeof json !== "object") return false;
  const o = json as { next_episode_to_air?: { air_date?: string | null } | null; episodes?: { air_date?: string | null }[] };
  const near = (d: string | null | undefined) => {
    if (!d || !/^\d{4}-\d{2}-\d{2}/.test(d)) return false;
    const diff = (Date.parse(d.slice(0, 10)) - Date.parse(today)) / 86_400_000;
    return diff >= -2 && diff <= 2;
  };
  if (near(o.next_episode_to_air?.air_date)) return true;
  return Array.isArray(o.episodes) && o.episodes.some((e) => near(e?.air_date));
}

/** ذاكرةُ النسخة: نصوصٌ بمدّةٍ لكلٍّ منها، والأقدمُ استعمالاً يخرج أوّلاً حين يتجاوز المجموعُ سقفَه */
export function createTextMemo(ttlMs = MEM_TTL_MS, maxChars = MEM_MAX_CHARS, now: () => number = Date.now) {
  const m = new Map<string, { until: number; text: string }>();
  let chars = 0;
  const drop = (key: string) => {
    const e = m.get(key);
    if (!e) return;
    chars -= e.text.length;
    m.delete(key);
  };
  return {
    get(key: string): string | undefined {
      const e = m.get(key);
      if (!e) return undefined;
      if (now() > e.until) {
        drop(key);
        return undefined;
      }
      m.delete(key);
      m.set(key, e);
      return e.text;
    },
    set(key: string, text: string, ttl = ttlMs): void {
      if (text.length > maxChars) return;
      drop(key);
      m.set(key, { until: now() + ttl, text });
      chars += text.length;
      while (chars > maxChars) {
        const old = m.keys().next().value;
        if (old === undefined) break;
        drop(old);
      }
    },
    get size() {
      return m.size;
    },
  };
}

/** قراءةٌ من المشتركة بسقف — ما لم يصل في وقته أو لم يكن نصّاً صالحاً = لا شيء */
export async function sharedRead(store: SharedStore | null, key: string, waitMs = SHARED_WAIT_MS): Promise<string | null> {
  if (!store) return null;
  try {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const v = await Promise.race([store.get(key), new Promise<null>((r) => (timer = setTimeout(() => r(null), waitMs)))]).finally(() => clearTimeout(timer));
    return typeof v === "string" && v.length > 1 ? v : null;
  } catch {
    return null;
  }
}

/** كتابةٌ صامتةُ الفشل لا تُنتظر في طريق الطلب — و`keep` (`waitUntil`) يُبقي الدالّةَ حيّةً حتى تتمّ بعد الردّ (مراجعةُ T950) */
export function sharedWrite(store: SharedStore | null, key: string, text: string, keep?: (p: Promise<unknown>) => void): void {
  if (!store || Buffer.byteLength(text, "utf8") > SHARED_MAX_BYTES) return;
  const p = store.set(key, text, { ttl: SHARED_TTL_S }).catch(() => {});
  try {
    keep?.(p);
  } catch {
    /* خارجَ طلب — الكتابةُ تمضي بلا حارس */
  }
}
