import { getCache } from "@vercel/functions";
import { BROWSE_COMPANIES, BROWSE_NETWORKS, companyName, studioCardHref, studioCardMedia, type BrowseCompany } from "@/core/studios";
import { curatedSkeletons, defsHash, type Skeletons } from "@/lib/curatedCardCache";
import { studioCardTitles } from "@/lib/tmdb";
import { getDict } from "@/core/i18n";
import { getLocale } from "@/lib/locale";
import type { StudioRailCard } from "@/core/contracts/discover";

/**
 * ====== 🆕 T934 — صفّا «الأعمال الأصليّة» و«الاستوديوهات» في «اكتشف › القوائم» ======
 * (أحمد ١٢ ديسمبر: «تحت توب ٢٥٠» — لا فوق الصفحة)
 *
 * البطاقةُ ليست قائمةً في `user_lists`: هي **قسمُ «الأكثر شهرة» مصفّىً بالشبكة أو الاستوديو** (`studioCardHref`) — فلا حفظَ
 * ولا إعجابَ ولا رأيَ لها، **والمشاركةُ وحدَها** (قرارُ أحمد على اللوحة). الملصقاتُ الأربع والعددُ من TMDB، **محفوظان في ذاكرة
 * Vercel المشتركة بالآليّة نفسِها التي تحفظ هيكلَ القوائم المنسّقة** (`curatedSkeletons`، طازجٌ ستَّ ساعات ويُجدَّد بعد الردّ):
 * خمسون بطاقةً خمسون نداءً، ولا تُدفع في كلِّ طلب. البصمةُ من التعريفين فتعديلُ رقمٍ في `studios.ts` يبني من جديد.
 */
const DEFS_HASH = `studios-${defsHash([BROWSE_NETWORKS, BROWSE_COMPANIES])}`;

/** حدُّ «الاستوديو الصغير» في صفّ الاستوديوهات */
const SMALL_STUDIO = 5;

const skelKey = (kind: "net" | "cmp", slug: string) => `${kind}:${slug}`;

async function buildAll(): Promise<Skeletons> {
  const one = async (kind: "net" | "cmp", x: BrowseCompany) => {
    const media = studioCardMedia(x, kind);
    const ids = x.ids.map(String);
    const got = await studioCardTitles(media, kind === "net" ? { networks: ids } : { companies: ids }).catch(() => ({ posters: [], total: 0 }));
    return [skelKey(kind, x.slug), { posters: got.posters, setCount: got.total }] as const;
  };
  const rows = await Promise.all([
    ...BROWSE_NETWORKS.map((x) => one("net", x)),
    ...BROWSE_COMPANIES.map((x) => one("cmp", x)),
  ]);
  return Object.fromEntries(rows);
}

export async function studioRails(
  loc: "ar" | "en",
  defer?: (task: () => Promise<void>) => void,
): Promise<{ originals: StudioRailCard[]; studios: StudioRailCard[] }> {
  const t = getDict(loc);
  /* التجديدُ بعد الردّ يتأكّد أنّ لغةَ الطلب ما زالت تُقرأ كما هي — كـ`rebuild` القوائم المنسّقة: وإلّا كُتب هيكلٌ عربيٌّ تحت مفتاحٍ إنجليزيّ */
  const build = async (): Promise<Skeletons> => {
    if ((await getLocale()) !== loc) throw new Error("locale lost after the reply");
    return buildAll();
  };
  const sk = await curatedSkeletons(loc, DEFS_HASH, build, getCache({ namespace: "loopz" }), undefined, defer).catch(() => ({}) as Skeletons);
  const card = (kind: "net" | "cmp", x: BrowseCompany): StudioRailCard | null => {
    const s = sk[skelKey(kind, x.slug)];
    /* بطاقةٌ بلا ملصقاتٍ تسقط (D-181): وعدٌ بلا محتوى — وتعود حين يُبنى الهيكلُ ثانيةً */
    if (!s || !s.posters.length) return null;
    const name = companyName(x, loc);
    return {
      slug: x.slug,
      kind,
      name: kind === "net" ? t.browseNetworkName(name) : name,
      logo: x.logo,
      mono: x.mono,
      cover: !!x.cover,
      media: studioCardMedia(x, kind),
      posters: s.posters,
      count: s.setCount,
      count_label: t.listCount(s.setCount),
      href: studioCardHref(x, kind),
    };
  };
  return {
    originals: BROWSE_NETWORKS.map((x) => card("net", x)).filter((c): c is StudioRailCard => !!c),
    /* 🆕 T966 — استوديوٌ بعملين أو ثلاثة يذهب إلى آخر الصفّ (أحمد: «خلّها في الخلف»)؛ والباقي بترتيب `BROWSE_COMPANIES` المقصود */
    studios: [...BROWSE_COMPANIES.map((x) => card("cmp", x)).filter((c): c is StudioRailCard => !!c)].sort((a, b) => Number(a.count <= SMALL_STUDIO) - Number(b.count <= SMALL_STUDIO)),
  };
}
