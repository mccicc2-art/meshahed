import { BROWSE_GENRES } from "./browse.ts";

/**
 * ====== 🆕 T776 — **أين يُعرض، ومن أيّ نوع** — قائمةُ اليوم في التقويم (أحمد ٥ ديسمبر: «اكتب اسم السينما الي بتعرض فيها او
 * المنصه»، واختار «ج» و«أ»: المنصّةُ مع التصميم) ======
 *
 * قراءةٌ خالصة (بلا تبعيّات) يختبرها `node --test`، والقراءةُ من TMDB في `lib/calendarWhere.ts`.
 *
 * - **المنصّةُ من توفّر المنطقة العربيّة وحدها** (`watch/providers` لـSA · AE · EG، بلا أمريكا): «على Netflix» تقولها لوبز لمن
 *   يستطيع أن يشاهده هناك فعلاً. الاشتراكُ أوّلاً، ثمّ المجّانيّ، ثمّ المجّانيُّ بإعلانات (حيث تعيش شاهد) — لا شراءَ ولا إيجار.
 * - **مسلسلٌ لم يبدأ بعد** لا توفّرَ له في TMDB؛ فشبكتُه الأصليّة تُقال **إن كانت منصّةً تعمل في المنطقة** (`STREAMERS`) — عملٌ أصليٌّ
 *   لنتفليكس ينزل فيها يومَ بدايته. وشبكةٌ لا تعمل هنا (قناةٌ أمريكيّة، Paramount+) لا تُقال: سطرٌ فارغٌ أصدقُ من منصّةٍ لا يجدها.
 * - **اسمُ الصالة لا يُقال** (قرارُ أحمد ٢٢ نوفمبر: حتى توافق كلُّ صالة) — السينما «صالات السينما» من كلمات الخادم.
 */

/** المنصّاتُ العاملةُ في المنطقة باسمها المختصر كما يعرفه الناس (TMDB تكتب «Disney Plus» و«Amazon Prime Video» و«Shahid VIP») */
export const STREAMERS: readonly { match: RegExp; name: string }[] = [
  { match: /^netflix/i, name: "Netflix" },
  { match: /(amazon )?prime video|^amazon$/i, name: "Prime Video" },
  { match: /^disney/i, name: "Disney+" },
  { match: /^apple tv/i, name: "Apple TV+" },
  { match: /^shahid/i, name: "Shahid" },
  { match: /^osn/i, name: "OSN+" },
  { match: /^starz ?play/i, name: "STARZPLAY" },
  { match: /^yango/i, name: "Yango Play" },
  { match: /^tod\b/i, name: "TOD" },
];

/** ⚠️ اسمُ صالةٍ لا يُكتب أبداً (قرارُ أحمد ٢٢ نوفمبر) — حارسٌ رخيصٌ لو حمل سجلُّ منصّةٍ اسمَ صالة */
const CINEMA = /\b(vox|muvi|empire|reel|amc|novo)\b|cinema|سينما/i;

/** اسمُ المنصّة المختصر — ما لا نعرفه يبقى باسمه كما جاء (منصّةٌ عربيّةٌ صغيرةٌ صحيحةٌ وإن لم تكن في القائمة). اسمُ صالةٍ ⇐ `null` */
export function shortProvider(name: string): string | null {
  const n = name.trim();
  if (!n || CINEMA.test(n)) return null;
  return STREAMERS.find((s) => s.match.test(n))?.name ?? n;
}

type ProviderLike = { provider_name: string };

/**
 * المنصّةُ التي تُكتب على الملصق، أو `null`:
 * `options` توفّرُ المنطقة (أو `null` لا شيء)، و`networks` شبكاتُ المسلسل الأصليّة، و`premiere` مسلسلٌ يبدأ (لا توفّرَ له بعد).
 */
export function pickWhere(
  options: { flatrate?: ProviderLike[]; free?: ProviderLike[]; ads?: ProviderLike[] } | null,
  networks: readonly { name: string }[] | null,
  premiere: boolean,
): string | null {
  for (const p of [...(options?.flatrate ?? []), ...(options?.free ?? []), ...(options?.ads ?? [])]) {
    const name = shortProvider(p.provider_name ?? "");
    if (name) return name;
  }
  if (!premiere || !networks?.length) return null;
  for (const n of networks) {
    const hit = STREAMERS.find((s) => s.match.test(n.name.trim()));
    if (hit) return hit.name;
  }
  return null;
}

/**
 * اسمُ النوع على الملصق: **نوعٌ من مفضّلاتك أوّلاً** (هو سببُ الاقتراح حقّاً — «لذوقك»)، وإلّا أوّلُ أنواعه. معرّفاتُ TMDB للنوع
 * تختلف بين الفيلم والمسلسل (أكشن ٢٨ ⇐ ١٠٧٥٩)، فيُقرأ كلٌّ بعمود نوعه في قاموس التصفّح الواحد.
 */
export function genreName(ids: readonly number[] | null | undefined, kind: "movie" | "tv", favs: ReadonlySet<number>, locale: "ar" | "en"): string | null {
  const list = ids ?? [];
  const ordered = [...list.filter((g) => favs.has(g)), ...list.filter((g) => !favs.has(g))];
  for (const id of ordered) {
    const g = BROWSE_GENRES.find((x) => x[kind].includes(id));
    if (g) return locale === "en" ? g.en : g.ar;
  }
  return null;
}
