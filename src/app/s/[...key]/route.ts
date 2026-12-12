import type { Metadata } from "next";
import { NextRequest } from "next/server";
import { episodeOf, parseShortKey, type ShortKey } from "@/core/shareLink";
import { listByPrefix } from "@/lib/shortResolve";
import { getProfileByUsername } from "@/lib/data";
import { getT } from "@/lib/locale";
import { SITE_URL } from "@/lib/site";
import { limited } from "@/lib/v1";
import { generateMetadata as profileMeta } from "@/app/u/[username]/page";
import { generateMetadata as showMeta } from "@/app/show/[id]/page";
import { generateMetadata as movieMeta } from "@/app/movie/[id]/page";
import { generateMetadata as listMeta } from "@/app/lists/[id]/page";
import { generateMetadata as reviewMeta } from "@/app/review/[type]/[id]/[user]/page";
import { GET as ogImage } from "@/app/api/og/[kind]/[id]/route";
import { GET as reviewCard } from "@/app/review/[type]/[id]/[user]/card/route";
import rootImage from "@/app/opengraph-image";

export const runtime = "nodejs";

/**
 * 🆕 T647 — **بابُ المشاركة القصير** `loopztv.com/s/…` (أحمد «ج» ثمّ «١أ ٢أ نفذ»؛ الشكلُ وسببُه في `core/shareLink.ts`).
 *
 * 🔑 **ما يخرج من هنا بطاقةٌ لا صفحة**: مستندٌ صغيرٌ فيه وسومُ المعاينة نفسُها التي تكتبها الصفحةُ الأصليّة (تُستدعى
 * `generateMetadata` الصفحة ذاتُها — **نصٌّ واحدٌ للبطاقة في الرابطين**، لا نسخةٌ تفترق) ثمّ تحويلٌ فوريّ إلى الصفحة. ولهذا وحدَه
 * يُستثنى هذا المسارُ من تحدّي البوتات في جدار Vercel: لا جلسةَ تُقرأ، ولا كتابة، ولا شيءَ خاصّ — الملفُّ الخاصّ اسمُه وصورتُه فقط
 * والقائمةُ الخاصّةُ لا تُوجد (حارسا `can_view_profile` و`public_list` كما في الصفحة). **وبقيّةُ الموقع تحت التحدّي كما هو.**
 *
 * ⚖️ **ردٌّ واحدٌ لكلِّ زائر** (برنامجُ معاينةٍ أو إنسان): لا تفريقَ بالوكيل — فيُخزَّن عند حافّة Vercel مرّةً للجميع، ولا يصل
 * التكرارُ إلى الدالّة ولا إلى القاعدة؛ والإنسانُ يرى الصفحةَ بعد لمحة (`location.replace` + `refresh`). واللغةُ من `?l=`
 * وحدَها (يضعها الوسيطُ في `x-loopz-locale`) لا من كوكي الزائر — وإلّا اختلف المخزَّنُ باختلاف أوّل من طلبه.
 *
 * والصورُ تحت المسار نفسِه (`/s/og/…` · `/s/rc/…`) لأنّ جالبَ المعاينة يجلبها من الجوّال نفسِه فيلقى التحدّيَ ذاتَه:
 * `og` و`rc` حرفان فلا يكونان اسمَ مستخدم (٣ فأكثر).
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ key: string[] }> }) {
  const { key } = await params;
  const segs = key ?? [];
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";
  /* المخزَّنُ عند الحافّة لا يصل إلى هنا؛ ما يصل كلُّه جديدٌ يكلّف TMDB وقراءاتٍ أو رسمَ صورة — فحدٌّ للعنوان **قبل كلِّ فرع** (الصورُ
     أيضاً: هي خارج تحدّي الجدار مثلُ البطاقة، مراجعةُ الوكيل ٢) */
  if (limited(`v1:short:${ip}`, 60, 60_000)) return new Response("too many requests", { status: 429, headers: { "retry-after": "60" } });
  if (segs[0] === "og") return image(req, segs.slice(1));
  if (segs[0] === "rc") return card(req, segs.slice(1));

  const k = parseShortKey(segs);
  if (!k) return Response.redirect(new URL("/", SITE_URL), 307);

  /* شكلٌ واحدٌ لكلِّ رابط (مراجعةُ الوكيل ٣): حروفٌ كبيرة أو معاملٌ زائد (`?x=<عشوائيّ>`) كان مفتاحَ تخزينٍ جديداً عند الحافّة
     يكلّف دالّةً وTMDB وقراءاتٍ في كلِّ مرّة — فيُحوَّل أوّلاً إلى شكله الوحيد بلا قراءةٍ واحدة، والتحويلُ نفسُه يُخزَّن */
  const q = req.nextUrl.searchParams;
  const rating = k.kind === "review" && (q.get("r") === "1" || q.get("card") === "rating");
  const one = new URLSearchParams();
  if (rating) one.set("r", "1");
  /* 🆕 T917 — رأيُ الحلقة يحمل حلقتَه (`?s=2&e=6`): بطاقتُها صورةُ الحلقة لا العمل */
  const ep = k.kind === "review" && k.type === "tv" ? episodeOf(q) : null;
  if (ep) {
    one.set("s", String(ep.season));
    one.set("e", String(ep.episode));
  }
  if (q.get("l") === "en") one.set("l", "en");
  const wantPath = `/s/${segs.map((s) => safeSeg(s)).join("/")}`;
  const wantSearch = one.toString() ? `?${one.toString()}` : "";
  if (req.nextUrl.pathname !== wantPath || req.nextUrl.search !== wantSearch) {
    return new Response(null, {
      status: 308,
      headers: { location: `${SITE_URL}${wantPath}${wantSearch}`, "cache-control": "public, max-age=3600, s-maxage=86400" },
    });
  }

  const target = await resolve(k, ep);
  if (!target) return Response.redirect(new URL("/", SITE_URL), 307);

  const shortUrl = `${SITE_URL}${wantPath}${wantSearch}`;
  const canonical = `${SITE_URL}${target.path}`;
  const [{ locale, t }, meta] = await Promise.all([getT(), target.meta(rating).catch(() => ({}) as Metadata)]);
  const html = page({
    lang: locale,
    title: textOf(meta.openGraph?.title) ?? textOf(meta.title) ?? t.metaTitle,
    /* 🆕 T874 — صفحةٌ تقول «بلا وصف» صراحةً (`description: null` — القائمة) تخرج بلا وصف: صندوقُ واتساب يصير سطرَ العنوان وحده.
       والغيابُ وحده (لا `null`) يبقى على وصف الموقع كما كان */
    description: meta.description === null ? "" : (textOf(meta.openGraph?.description) ?? textOf(meta.description) ?? t.metaDescription),
    siteName: t.brand,
    ogType: (meta.openGraph as { type?: string } | undefined)?.type ?? "website",
    images: imagesOf(meta, locale),
    twitterCard: (meta.twitter as { card?: string } | undefined)?.card ?? "summary_large_image",
    shortUrl,
    canonical,
  });
  /* مدّةُ التخزين بما في البطاقة:
     - عامّةٌ (تعثّر TMDB أو القاعدة فعادت الوسومُ فارغة) ⇐ دقيقة: عطلٌ عابرٌ لا يُحفظ في كلِّ معاينةٍ تالية.
     - مراجعةٌ أو قائمة ⇐ خمسُ دقائق بلا «قديمٍ أثناء التجديد»: نصٌّ حجبه صاحبُه بعد المشاركة (حرقٌ، حذفٌ، قائمةٌ صارت خاصّة) لا يبقى
       عند الحافّة ساعةً ثمّ يُخدم مرّةً بعدها (D-315؛ مراجعةُ الوكيل ٧).
     - عملٌ أو ملفّ ⇐ ساعة. */
  const generic = !meta.openGraph?.images;
  const touchy = k.kind === "review" || k.kind === "list";
  return new Response(html, {
    status: 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": generic
        ? "public, max-age=60, s-maxage=60"
        : touchy
          ? "public, max-age=60, s-maxage=300"
          : "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400",
      "x-robots-tag": "noindex",
    },
  });
}

type Target = { path: string; meta: (rating: boolean) => Promise<Metadata> };

/** المفتاح ⇐ الصفحةُ الأصليّة ووسومُها. ما لا يُوجد (أو لا يُرى) `null` فيُحوَّل الزائرُ إلى الجذر */
async function resolve(k: ShortKey, ep: { season: number; episode: number } | null = null): Promise<Target | null> {
  switch (k.kind) {
    case "work": {
      const path = `/${k.type === "tv" ? "show" : "movie"}/${k.id}`;
      const params = Promise.resolve({ id: String(k.id) });
      return { path, meta: () => (k.type === "tv" ? showMeta({ params }) : movieMeta({ params })) };
    }
    case "profile":
    case "stats": {
      const p = await getProfileByUsername(k.kind === "profile" ? k.name : k.who).catch(() => null);
      const handle = p?.username ?? p?.id;
      if (!handle) return null;
      const path = `/u/${encodeURIComponent(handle)}${k.kind === "stats" ? "/stats" : ""}`;
      /* الإحصائيّاتُ بلا بطاقةٍ خاصّة بها: بطاقةُ الملفّ (وجهُه وأرقامُه) هي ما يعرّف بها */
      return { path, meta: () => profileMeta({ params: Promise.resolve({ username: handle }) }) };
    }
    case "list": {
      const id = await listByPrefix(k.prefix);
      if (!id) return null;
      return { path: `/lists/${id}`, meta: () => listMeta({ params: Promise.resolve({ id }) }) };
    }
    case "review": {
      const p = await getProfileByUsername(k.who).catch(() => null);
      if (!p?.id) return null;
      const epQ = ep ? { s: String(ep.season), e: String(ep.episode) } : {};
      const path = `/review/${k.type}/${k.id}/${p.id}${ep ? `?s=${ep.season}&e=${ep.episode}` : ""}`;
      const params = Promise.resolve({ type: k.type, id: String(k.id), user: p.id });
      return {
        path,
        meta: (rating) => reviewMeta({ params, searchParams: Promise.resolve(rating ? { card: "rating", ...epQ } : epQ) }),
      };
    }
  }
  return null;
}

/** صورُ الصفحة ⇐ تحت `/s/` — بلا هذا تُرسم البطاقةُ ويجلب الجوّالُ صورتَها من مسارٍ تحت التحدّي فتظهر بلا صورة */
function imagesOf(meta: Metadata, locale: "ar" | "en"): { url: string; width?: number; height?: number; alt?: string }[] {
  const raw = (meta.openGraph?.images ?? []) as unknown;
  const list = (Array.isArray(raw) ? raw : [raw]).filter(Boolean) as ({ url: string | URL; width?: number; height?: number; alt?: string } | string | URL)[];
  const out = list
    .map((im) => (typeof im === "string" || im instanceof URL ? { url: String(im) } : { ...im, url: String(im.url) }))
    .map((im) => ({ ...im, url: underShare(im.url, locale) }))
    .filter((im): im is { url: string; width?: number; height?: number; alt?: string } => !!im.url);
  return out.length ? out : [{ url: `${SITE_URL}/s/og/root?l=${locale}`, width: 1200, height: 630 }];
}

function underShare(u: string, locale: "ar" | "en"): string {
  const rel = u.startsWith(SITE_URL) ? u.slice(SITE_URL.length) : u;
  if (!rel.startsWith("/")) return u;
  const og = /^\/api\/og\/([a-z]+)\/([^/?#]+)(?:\?[^#]*)?$/.exec(rel);
  if (og) return `${SITE_URL}/s/og/${og[1]}/${og[2]}${imageQuery(new URL(rel, SITE_URL).searchParams, locale, false)}`;
  /* صورةُ المراجعة تأخذ لغةَ البطاقة أيضاً (`l` ⇐ الوسيطُ ⇐ `getT`): بلاها كانت «مجهول» عربيّةً في بطاقةٍ إنجليزيّة */
  const rc = /^\/review\/(tv|movie)\/(\d+)\/([0-9a-f-]{36})\/card(?:\?[^#]*)?$/.exec(rel);
  if (rc) return `${SITE_URL}/s/rc/${rc[1]}/${rc[2]}/${rc[3]}${imageQuery(new URL(rel, SITE_URL).searchParams, locale, true)}`;
  return `${SITE_URL}${rel}`;
}

/**
 * معاملاتُ الصورة المسموحة وحدَها (مراجعةُ الوكيل ٢): ما سواها كان مفتاحَ تخزينٍ جديداً لكلِّ طلب، و`format` (الصورةُ المصدَّرة)
 * رسمٌ ثقيلٌ لا تطلبه معاينةٌ أصلاً. `l` اللغة، ولصورة المراجعة `card=rating` و`v` (ختمُ تعديلها) و🆕 T917 `s`/`e` (رأيُ الحلقة).
 */
function imageQuery(q: URLSearchParams, locale: "ar" | "en", review: boolean): string {
  const out = new URLSearchParams();
  if (review && q.get("card") === "rating") out.set("card", "rating");
  /* 🆕 T917 — صورةُ رأي الحلقة */
  const ep = review ? episodeOf(q) : null;
  if (ep) {
    out.set("s", String(ep.season));
    out.set("e", String(ep.episode));
  }
  const l = q.get("l");
  out.set("l", l === "en" || l === "ar" ? l : locale);
  if (review && /^\d{1,15}$/.test(q.get("v") ?? "")) out.set("v", q.get("v") as string);
  return `?${out.toString()}`;
}

/**
 * ما تقبله صورُ هذا المسار: صورُ المعاينة الخمس وحدَها، ولا نوعٌ مجهول.
 * 🆕 T823 — **والدعوةُ منها** (أحمد ٧ ديسمبر «ب نفذ»): رابطُ الشريك في X ظهر بعنوانه بلا صورة، لأنّ صورتَه كانت تحت `/api/`
 * و`robots.txt` يمنع `/api/` عن كلِّ زاحف — وجالبُ X يحترمه فيقرأ العنوانَ من `/invite/` ويترك الصورة. هنا تخرج من بابٍ
 * مسموحٍ للزواحف ومستثنًى من تحدّي الجدار كبقيّة صور المشاركة. ⚖️ **ولا انكشافَ جديد**: الصورةُ نفسُها (اسمُ الداعي
 * وملصقاتُ متابعاته) كانت تُخدم لكلِّ من يحمل الرمز، وحدُّها `v1:refog` (٢٠ في الدقيقة) يمرّ معها كما هو — وفضاءُ الرموز
 * (٦–١٠ من ٣٦ حرفاً) لا يُستعرض تحت هذا الحدّ.
 */
const OG_ID: Record<string, RegExp> = {
  tv: /^\d{1,9}$/,
  movie: /^\d{1,9}$/,
  u: /^(?:[a-z0-9_]{3,24}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/,
  list: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
  /* شكلُ `referral_codes.code` نفسُه (الهجرة ١٥٤)؛ ورمزُ الشريك يُكتب بالحروف ذاتها */
  invite: /^[A-Z0-9]{6,10}$/,
  /* 🆕 T976 — بطاقةُ الاستوديو: `net-<slug>` · `cmp-<slug>` (`studios.ts`) */
  studio: /^(?:net|cmp)-[a-z0-9-]{1,40}$/,
  /* 🆕 T986 — معاينةُ المشاركة في التطبيق تطلب صورَها من هنا: `/api/og` خلف تحدّي البوتات في Vercel فيفشل تنزيلُ التطبيق
     («حاول مجدداً»)، و`/s/` مفتوحٌ للجالبين. صورةُ الخبر (`/post/<key>`) وصفحةُ الشركاء معها */
  post: /^[A-Za-z0-9%:._~-]{1,200}$/,
  partners: /^0$/,
};
const UUID_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** `/s/og/<kind>/<id>` ⇐ صورةُ المعاينة نفسُها (`/api/og`)، و`/s/og/root` صورةُ لوبز العامّة */
async function image(req: NextRequest, segs: string[]): Promise<Response> {
  if (segs.length === 1 && segs[0] === "root") {
    /* صورةُ الجذر تخرج بـ`max-age=0` (ملفُّ `opengraph-image` يُخدم عادةً مبنيّاً مسبقاً) — هنا تُرسم عند الطلب فتُخزَّن عند الحافّة */
    const res = await rootImage();
    return new Response(res.body, {
      status: res.status,
      headers: { "content-type": "image/png", "cache-control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800" },
    });
  }
  if (segs.length !== 2) return new Response("not found", { status: 404 });
  const [kind, id] = segs;
  /* مفتاحُ الخبر يصل مفكوكاً (`status:tv:1:Returning Series` فيه مسافة) — يُفحص مرمَّزاً كما يُكتب في الرابط (المراجع) */
  if (!OG_ID[kind]?.test(kind === "post" ? encodeURIComponent(id) : id)) return new Response("not found", { status: 404 });
  const query = imageQuery(req.nextUrl.searchParams, "ar", false);
  const inner = new NextRequest(new URL(`/api/og/${kind}/${id}${query}`, req.url), { headers: req.headers });
  return ogImage(inner, { params: Promise.resolve({ kind, id }) });
}

/** `/s/rc/<type>/<id>/<user>` ⇐ صورةُ المراجعة (`/review/…/card`) بمعاملاتها المسموحة */
async function card(req: NextRequest, segs: string[]): Promise<Response> {
  if (segs.length !== 3) return new Response("not found", { status: 404 });
  const [type, id, user] = segs;
  if ((type !== "tv" && type !== "movie") || !/^\d{1,9}$/.test(id) || !UUID_ID.test(user)) return new Response("not found", { status: 404 });
  const query = imageQuery(req.nextUrl.searchParams, "ar", true);
  const inner = new NextRequest(new URL(`/review/${type}/${id}/${user}/card${query}`, req.url), { headers: req.headers });
  return reviewCard(inner, { params: Promise.resolve({ type, id, user }) });
}

/** قطعةُ المسار بشكلها الوحيد: مفكوكةٌ بحروفٍ صغيرة ثمّ مرمَّزة — `/s/Ahmed` و`/s/ahmed` رابطٌ واحد */
function safeSeg(s: string): string {
  let d = s;
  try {
    d = decodeURIComponent(s);
  } catch {
    /* قطعةٌ لا تُفكّ تبقى كما هي */
  }
  return encodeURIComponent(d.trim().toLowerCase());
}

function textOf(v: unknown): string | null {
  if (typeof v === "string") return v || null;
  if (v && typeof v === "object") {
    const o = v as { absolute?: string; default?: string };
    return o.absolute || o.default || null;
  }
  return null;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function page(c: {
  lang: "ar" | "en";
  title: string;
  description: string;
  siteName: string;
  ogType: string;
  images: { url: string; width?: number; height?: number; alt?: string }[];
  twitterCard: string;
  shortUrl: string;
  canonical: string;
}): string {
  const m = (prop: string, content: string | number | undefined, attr: "property" | "name" = "property") =>
    content === undefined || content === "" ? "" : `<meta ${attr}="${prop}" content="${esc(String(content))}">`;
  const imgs = c.images
    .map((im) => [m("og:image", im.url), m("og:image:width", im.width), m("og:image:height", im.height), m("og:image:alt", im.alt)].join(""))
    .join("");
  /* التحويلُ نصٌّ JSON لا قالبٌ يُلصق: المسارُ من الخادم، والهروبُ يمنع أن يُغلق `</script>` من داخله */
  const go = JSON.stringify(c.canonical).replace(/</g, "\\u003c");
  return `<!doctype html><html lang="${c.lang}" dir="${c.lang === "ar" ? "rtl" : "ltr"}"><head><meta charset="utf-8">`
    + `<meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(c.title)}</title>`
    + m("description", c.description, "name") + `<meta name="robots" content="noindex">`
    + `<link rel="canonical" href="${esc(c.canonical)}">`
    + m("og:type", c.ogType) + m("og:site_name", c.siteName) + m("og:locale", c.lang === "ar" ? "ar_SA" : "en_US")
    + m("og:title", c.title) + m("og:description", c.description) + m("og:url", c.shortUrl) + imgs
    + m("twitter:card", c.twitterCard, "name") + m("twitter:title", c.title, "name") + m("twitter:description", c.description, "name")
    + (c.images[0] ? m("twitter:image", c.images[0].url, "name") : "")
    /* لا `meta refresh` والتحويلُ مشروطٌ بالوكيل في المتصفّح نفسِه (مراجعةُ الوكيل ٤): جالبُ معاينة iMessage قد ينفّذ السكربت أو يتبع
       التحديث فيصل إلى الصفحة الأصليّة — وهي تحت التحدّي — فيعود بلا بطاقة. والمستندُ واحدٌ للجميع فيبقى مخزَّناً مرّةً واحدة */
    + `<style>html{background:#0b0b0f;color-scheme:dark}</style>`
    + `<script>if(!/facebookexternalhit|Facebot|Twitterbot|WhatsApp|TelegramBot|Slackbot|Discordbot|LinkedInBot|Applebot|bot|crawler|spider|preview/i.test(navigator.userAgent))location.replace(${go})</script>`
    + `</head><body><a href="${esc(c.canonical)}" style="color:#FFD400;font-family:system-ui">Loopz</a></body></html>`;
}
