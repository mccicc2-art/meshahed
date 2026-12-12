/**
 * ====== 🆕 T914 — ما حول التقييم (أحمد ١١ ديسمبر، المرحلةُ الرابعة: «١٥ ب» ثمّ «١٨ ب» و«٣٢ أ») ======
 *
 * شعورُك بالحلقة أو الفيلم (خمسةُ وجوهٍ كتي في تايم)، وشخصيّتُك المفضّلة (ممثّلٌ من TMDB واسمُ دوره)، ووقتُ المشاهدة،
 * والمنصّةُ التي شاهدتَ عليها. كلُّها اختياريّة، و**الغيابُ (`undefined`) لا يكتب شيئاً** (D-152) — نسخةٌ أقدم لا تمحو ما
 * اختاره صاحبه من نسخةٍ أحدث. و`null` يمسح صراحةً. القواعدُ هنا مشتركةٌ بين الخادم والتطبيق فلا يختلفان.
 */

/**
 * 🆕 T975 (أحمد ١٢ ديسمبر: «وين حزين و مؤثر؟» ثمّ «المشاعر أ») — **ستّةُ مشاعر لا درجات**: النجومُ تقول كم أعجبك، والشعورُ يقول
 * كيف أحسستَ — «سيئ · عادي · جيد» كانت تكرّر النجوم. «مذهل» و«ممتع» بقيا بمفتاحيهما، والثلاثةُ القديمةُ **تُقرأ ولا تُعرض**:
 * ما اختاره الناسُ قبلُ يبقى ظاهراً بوجهه واسمه، ولا يُعرض للاختيار بعد اليوم. والوجوهُ إيموجي الجهاز («مثل المتعارف عليه»).
 */
export const FEELINGS = ["wow", "fun", "moved", "sad", "scary", "bored"] as const;
/** كلُّ ما يُقرأ من القاعدة: الستّةُ ثمّ القديمةُ الثلاثة (هجرة ٣٣٢) */
export const ALL_FEELINGS = [...FEELINGS, "good", "meh", "bad"] as const;
export type Feeling = (typeof ALL_FEELINGS)[number];
export const FEELING_EMOJI: Record<Feeling, string> = { wow: "🤯", fun: "😄", moved: "🥹", sad: "😢", scary: "😱", bored: "🥱", good: "🙂", meh: "😕", bad: "😡" };

/**
 * المنصّاتُ المعروفة — المعرّفُ نفسُه في `watched_*.source` لما تزامنه «مزامنة المشاهدة»، فيُقترح منه. «السينما» أوّلُ
 * الأفلام (أحمد «٣٢ أ»: «مع السينما أولًا في الأفلام»)، و`other` لما سواها.
 */
export const PLATFORMS = ["netflix", "shahid", "osn", "prime", "disney", "appletv", "cinema"] as const;
/** معرّفٌ معروف، أو اسمٌ يكتبه العضو بيده بعد «أخرى» (أحمد: «إذا ضغط أخرى يكتب أي المنصة») — حتى ٤٠ حرفاً */
export type Platform = string;
export const PLATFORM_MAX = 40;

export type FavCharacter = { person_id: number; character: string | null };

export type RatingExtras = {
  feeling?: Feeling | null;
  fav?: FavCharacter | null;
  /** ISO — يُقصّ إلى «الآن» على الخادم: لا مشاهدةَ في المستقبل */
  watched_at?: string | null;
  platform?: Platform | null;
  /** 🆕 T951 (أحمد ١٢ ديسمبر «القلب ج … في الأفلام والحلقات») — قلبُ الحلقة (`episode_ratings.favorite`، الهجرة ٣٣٠). العملُ قلبُه «المفضّلة» */
  liked?: boolean;
};

/** ممثّلٌ يُختار في الورقة: صورتُه واسمُه واسمُ دوره */
export type CastPick = { id: number; name: string; character: string | null; profile_path: string | null };

/** `GET /api/v1/title/{kind}/{id}/rate-extras?s=&e=` — الطاقمُ وما اخترتُه من قبل */
export type RateExtrasPayload = {
  cast: CastPick[];
  mine: { feeling: Feeling | null; fav: FavCharacter | null; watched_at: string | null; platform: Platform | null; source: string | null; /** 🆕 T951 — قلبُ الحلقة؛ غائبٌ للعمل */ liked?: boolean };
};

/** تصويتُ المجتمع لحلقةٍ أو فيلم — من `episode_reactions`/`title_reactions` (هجرة ٣٢٣) */
export type Reactions = {
  feelings: Partial<Record<Feeling, number>>;
  characters: { person_id: number; character: string | null; n: number }[];
};
/** أقلُّ عددٍ يُعرض عنده التوزيع: صوتان أو ثلاثة تكشف اختيارَ شخصٍ بعينه */
export const REACTIONS_MIN = 20;

export const isFeeling = (v: unknown): v is Feeling => typeof v === "string" && (ALL_FEELINGS as readonly string[]).includes(v);
export const isKnownPlatform = (v: unknown): v is (typeof PLATFORMS)[number] => typeof v === "string" && (PLATFORMS as readonly string[]).includes(v);
/** منصّةٌ صالحةٌ للحفظ: معرّفٌ معروف أو اسمٌ مكتوب (يُقصّ ويُنظَّف من أسطره) — `null` لغيرها */
export function cleanPlatform(v: unknown): Platform | null {
  if (typeof v !== "string") return null;
  const x = v.replace(/\s+/g, " ").trim().slice(0, PLATFORM_MAX);
  return x || null;
}

/** منصّةٌ مقترحةٌ من مصدر المشاهدة — المزامنةُ تكتب اسمَ المنصّة، والاستيرادُ والودجت لا يقولان شيئاً */
export function platformFromSource(source: string | null | undefined): Platform | null {
  if (!source) return null;
  if (source === "apple" || source === "appletv") return "appletv";
  return isKnownPlatform(source) && source !== "cinema" ? source : null;
}

/** يقرأ ما جاء من العميل: الغائبُ يبقى غائباً، والفاسدُ يُسقط (لا يُكتب) — لا يرمي */
export function cleanRatingExtras(raw: unknown): RatingExtras | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const out: RatingExtras = {};
  if (r.feeling === null || isFeeling(r.feeling)) out.feeling = r.feeling as Feeling | null;
  if (typeof r.liked === "boolean") out.liked = r.liked;
  if (r.fav === null) out.fav = null;
  else if (r.fav && typeof r.fav === "object") {
    const f = r.fav as Record<string, unknown>;
    const id = Number(f.person_id);
    if (Number.isInteger(id) && id > 0) {
      const ch = typeof f.character === "string" ? f.character.trim().slice(0, 120) : "";
      out.fav = { person_id: id, character: ch || null };
    }
  }
  if (r.watched_at === null) out.watched_at = null;
  else if (typeof r.watched_at === "string") {
    const ms = Date.parse(r.watched_at);
    /* لا قبل ١٩٧٠ ولا في المستقبل (هامشُ دقيقتين لساعةِ الجهاز) */
    if (Number.isFinite(ms) && ms > 0) out.watched_at = new Date(Math.min(ms, Date.now() + 120_000)).toISOString();
  }
  if (r.platform === null) out.platform = null;
  else if (cleanPlatform(r.platform)) out.platform = cleanPlatform(r.platform);
  return Object.keys(out).length ? out : undefined;
}
