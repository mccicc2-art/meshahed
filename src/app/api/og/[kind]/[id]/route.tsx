import type React from "react";
import { ImageResponse } from "next/og";
import rootImage from "@/app/opengraph-image";
import postImage from "@/app/post/[key]/opengraph-image";
import partnersImage from "@/app/partners/opengraph-image";
import type { NextRequest } from "next/server";
import {
  getCommunityRating,
  getFollowsOf,
  getMovieStatsOf,
  getProfileByUsername,
  getPublicList,
} from "@/lib/data";
import { getMovieIn, getTvIn } from "@/lib/tmdb";
import { backdropUrl, posterUrl } from "@/core/media";
import { displayNameOf } from "@/core/people";
import { countedUnit } from "@/core/yearPersona";
import { getProfileActivity } from "@/lib/myActivity";
import { ogFonts } from "@/lib/og";
import { dataUrl } from "@/lib/fetchableImage";
import { SITE_URL } from "@/lib/site";
import { inviterById, ownerOfCode } from "@/lib/referral";
import { limited } from "@/lib/v1";
import { invitePreview, listPreview, PREVIEW, profilePreview, studioPreview, workPreview } from "@/lib/linkPreview";
import { studioRails } from "@/lib/studioRails";
import { BROWSE_NETWORKS, companyName } from "@/core/studios";

export const runtime = "nodejs";

/**
 * `GET /api/og/{kind}/{id}?l=ar|en` — 🆕 **صورُ معاينة الروابط** (ن٨): `tv`/`movie` صفحةُ العمل، `u` الملفّ، `list` القائمة،
 * `invite` الدعوة. تضعها `generateMetadata` في `og:image` بلغة نصّ المعاينة نفسِها (`l`) فلا تختلف الصورةُ عن السطر تحتها.
 *
 * - **بلا جلسة عمداً**: برنامجُ المعاينة لا يحمل جلسة — والقراءاتُ الشخصيّةُ تمرّ بـ`can_view_profile` كالصفحة، **فالحسابُ الخاصُّ
 *   يعطي اسمَه وصورتَه فقط** ولا أرقامَ ولا ذوق. ومن أخفى اسمَه يظهر بمعرّفه (`displayNameOf`)، والدعوةُ بلا اسمه.
 * - **ولا صورةَ لما لا يُرى**: قائمةٌ خاصّةٌ أو ملفٌّ غيرُ موجود ⇒ ٤٠٤، فتعود المعاينةُ إلى صورة لوبز العامّة.
 */
const lang = (req: NextRequest): "ar" | "en" => (req.nextUrl.searchParams.get("l") === "en" ? "en" : "ar");
const abs = (u: string | null | undefined) => (!u ? null : u.startsWith("/") ? `${SITE_URL}${u}` : u);
const img = (u: string | null) => (u?.startsWith(SITE_URL) ? Promise.resolve(u) : dataUrl(u));

const SHOW = { one: "مسلسل واحد", two: "مسلسلان", few: "مسلسلات", many: "مسلسل", hundred: "مسلسل", en1: "show", enN: "shows" };
const FILM = { one: "فيلم واحد", two: "فيلمان", few: "أفلام", many: "فيلم", hundred: "فيلم", en1: "movie", enN: "movies" };
const SEASON = { one: "موسم واحد", two: "موسمان", few: "مواسم", many: "موسم", hundred: "موسم", en1: "season", enN: "seasons" };
const said = (u: { value: string | null; unit: string }) => (u.value ? `${u.value} ${u.unit}` : u.unit);

async function work(kind: "tv" | "movie", id: number, l: "ar" | "en") {
  type D = { name?: string; title?: string; original_language?: string; original_name?: string; original_title?: string; backdrop_path?: string | null; first_air_date?: string; release_date?: string; number_of_seasons?: number; runtime?: number | null; genres?: { name: string }[] };
  const fetchIn = (lg: "ar-SA" | "en-US") => (kind === "tv" ? getTvIn(id, lg) : getMovieIn(id, lg)) as Promise<D>;
  const en = await fetchIn("en-US").catch(() => null);
  if (!en) return null;
  const local = l === "ar" ? await fetchIn("ar-SA").catch(() => en) : en;
  /* قاعدةُ لوبز: الاسمُ إنجليزيٌّ إلّا العربيَّ الأصل */
  const title = en.original_language === "ar" ? (en.original_name ?? en.original_title ?? local.name ?? local.title ?? "") : (en.name ?? en.title ?? "");
  const date = en.first_air_date || en.release_date || "";
  const facts: string[] = [];
  if (/^\d{4}/.test(date)) facts.push(date.slice(0, 4));
  if (kind === "tv" && en.number_of_seasons) facts.push(said(countedUnit(en.number_of_seasons, SEASON, l)));
  if (kind === "movie" && en.runtime) facts.push(l === "ar" ? `${en.runtime} دقيقة` : `${en.runtime} min`);
  const genres = (local.genres ?? []).slice(0, 2).map((g) => g.name);
  if (genres.length) facts.push(genres.join(l === "ar" ? "، " : ", "));
  const [art, rating] = await Promise.all([dataUrl(backdropUrl(en.backdrop_path ?? null, "w1280")), getCommunityRating(id, kind)]);
  return workPreview({ lang: l, kind, title: title || "Loopz", facts: facts.join(" · "), rating, art });
}

async function profile(handle: string, l: "ar" | "en") {
  const p = await getProfileByUsername(handle);
  if (!p) return null;
  const name = displayNameOf(p, "Loopz");
  const initial = (p.username ?? "L").replace(/[^A-Za-z0-9]/g, "").slice(0, 1).toUpperCase() || "L";
  const av = p.hide_name ? null : await img(abs(p.avatar_url));
  /* الحسابُ الخاصُّ: الاسمُ والصورةُ فقط، على السواد — القراءاتُ أدناه تعود فارغةً له أصلاً، والشرطُ هنا صريحٌ فلا نداءَ بلا داعٍ */
  if (p.is_private) return profilePreview({ lang: l, name, initial, avatar: av, stats: null, art: null, artPos: null });
  /* 🆕 T948 (أحمد ١٢ ديسمبر بلقطة واتساب: «الأشياء الي شخمطتها احذفها» · «٧٣ أ» · «٧٤ ج») — **خلفيّةُ المعاينة غلافُ الملفّ**، وبلا غلافٍ
     **خلفيّةُ آخر عملٍ شاهده** (`profile_activity`، المحروسةُ بـ`can_view_profile` كالصفحة). واللقبُ الأصفر خرج (`yearPersona`) ومعه
     قراءةُ تصنيفات المكتبة التي كانت له وحدَه. المخفيُّ اسمُه لا يُرسم غلافُه — صورةٌ شخصيّةٌ كالصورة الرمزيّة — فيأخذ آخرَ عمل */
  const cover = !p.hide_name && p.cover_url ? img(abs(p.cover_url)) : Promise.resolve(null);
  const [follows, mv, coverSrc] = await Promise.all([getFollowsOf(p.id), getMovieStatsOf(p.id), cover]);
  let art = coverSrc;
  let artPos: number | null = coverSrc ? (p.cover_pos ?? 30) : null;
  if (!art) {
    const last = (await getProfileActivity(p.id).catch(() => [])).find((r) => r.kind === "watch");
    if (last) {
      const d = (await (last.mediaType === "tv" ? getTvIn(last.tmdbId, "en-US") : getMovieIn(last.tmdbId, "en-US")).catch(() => null)) as { backdrop_path?: string | null } | null;
      art = await dataUrl(backdropUrl(d?.backdrop_path ?? null, "w1280"));
      artPos = null;
    }
  }
  const shows = follows.filter((f) => f.media_type === "tv").length;
  /* T602 — معاينةُ الملف تبقى بمعدودها القديم فوق المئة (أحمد: «ماعدا الكادرات مثل الرئيسية والبروفايل») */
  const flat = { flatHundreds: true } as const;
  /* 🆕 T956 (أحمد ١٢ ديسمبر: «خلّه مسلسل و فيلم، و يوم المشاهدة حذف») — السطرُ عددُ المسلسلات والأفلام وحدَه */
  const parts = [shows ? said(countedUnit(shows, SHOW, l, flat)) : null, mv.watched ? said(countedUnit(mv.watched, FILM, l, flat)) : null].filter(Boolean);
  return profilePreview({ lang: l, name, initial, avatar: av, stats: parts.length ? parts.join(" · ") : null, art, artPos });
}

async function list(id: string, l: "ar" | "en") {
  const ls = await getPublicList(id);
  if (!ls) return null;
  const items = [...ls.items].sort((a, b) => (a.sort_order ?? 1e9) - (b.sort_order ?? 1e9));
  const watch = ls.kind === "watch_order";
  const numbered = ls.kind === "ranked" || watch;
  /* 🆕 T874 — البطلُ بنوع القائمة: ترتيبُ المشاهدة ⇐ آخرُها (الوجهة) والشريطُ أوّلُها، وغيرُها ⇐ أوّلُها والشريطُ ما بعده */
  const heroAt = items.length ? (watch ? items.length - 1 : 0) : -1;
  const stripAt = (watch ? items.slice(0, Math.max(0, items.length - 1)) : items.slice(1)).slice(0, 5).map((i) => items.indexOf(i));
  const draw = (at: number) => dataUrl(posterUrl(items[at]?.poster_path ?? null, at === heroAt ? "w500" : "w342")).then((src) => ({ src, no: numbered ? at + 1 : null }));
  const [hero, strip] = await Promise.all([heroAt >= 0 ? draw(heroAt) : Promise.resolve(null), Promise.all(stripAt.map(draw))]);
  return listPreview({
    lang: l,
    owner: ls.owner_nickname?.trim() || ls.owner_username || null,
    count: items.length,
    name: ls.name,
    subtitle: ls.subtitle,
    hero,
    strip,
    more: Math.max(0, items.length - (hero ? 1 : 0) - strip.length),
    ranked: numbered,
    smart: ls.kind === "smart",
  });
}

/** 🆕 T976 — بطاقةُ الاستوديو أو «الأعمال الأصليّة» في «اكتشف»: `id` = `net-<slug>` أو `cmp-<slug>` (معرّفُ البطاقة في التطبيق) */
async function studio(id: string, l: "ar" | "en") {
  const m = /^(net|cmp)-([a-z0-9-]{1,40})$/.exec(id);
  if (!m) return null;
  const rails = await studioRails(l);
  const c = [...rails.originals, ...rails.studios].find((x) => x.kind === m[1] && x.slug === m[2]);
  if (!c) return null;
  const posters = await Promise.all(c.posters.slice(0, 4).map((p) => dataUrl(posterUrl(p, "w342"))));
  const kicker = c.kind === "net" ? (l === "ar" ? "أعمال أصليّة" : "Originals") : l === "ar" ? "استوديو" : "Studio";
  /* الشبكةُ باسمها الخام تحت «أعمال أصليّة» — لا «Originals» فوق «Netflix Originals» (المراجع) */
  const net = c.kind === "net" ? BROWSE_NETWORKS.find((x) => x.slug === c.slug) : undefined;
  return studioPreview({ lang: l, kicker, name: net ? companyName(net, l) : c.name, count: c.count, posters });
}

async function invite(code: string, l: "ar" | "en", ip: string) {
  /* حدُّ المعاينة العامّة نفسُه في صفحة الدعوة — الصورةُ تكشف ما تكشفه الصفحة */
  const capped = limited(`v1:refog:${ip}`, 20, 60_000);
  const owner = !capped ? await ownerOfCode(code) : null;
  const inviter = owner && owner.source !== "campaign" ? await inviterById(owner.userId) : null;
  const follows = owner && inviter?.name ? await getFollowsOf(owner.userId, { firstPageOnly: true }).catch(() => []) : [];
  const posters = await Promise.all(follows.filter((f) => f.poster_path).slice(0, 4).map((f) => dataUrl(posterUrl(f.poster_path, "w342"))));
  return { el: await invitePreview({ lang: l, name: inviter?.name ?? null, posters }), capped };
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params;
  const l = lang(req);
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";
  /* A-88 (المدقّق ٢٨ نوفمبر) — كلُّ معرّفٍ لم يُخزَّن بعد يكلّف جلباً من TMDB وقراءاتٍ ورسماً، فلكلِّ عنوانٍ حدٌّ في الدقيقة
     كما في المعاينات العامّة الأخرى؛ والمخزَّنُ عند الحافّة لا يصل إلى هنا فلا يمسّه الحدّ */
  if (limited(`v1:og:${ip}`, 60, 60_000)) return new Response("too many requests", { status: 429, headers: { "retry-after": "60" } });
  /* 🆕 T976 — معاينةُ المشاركة في التطبيق تعرض ما يراه المستلم: رابطٌ بلا بطاقةٍ خاصّة (غرفةُ نقاش، رأيٌ بلا صورة) يصل بصورة لوبز
     العامّة (`/s/og/root`)، ورابطُ الخبر (`/post/<key>`) بصورة نشرته — فيُطلبان من هنا كأخواتهما */
  if (kind === "root") {
    const res = await rootImage();
    return new Response(res.body, { status: res.status, headers: { "content-type": "image/png", "cache-control": "public, max-age=3600, s-maxage=86400" } });
  }
  if (kind === "post") {
    /* `ImageResponse` يخرج بـ`max-age=0` في الإنتاج — فتُخزَّن هنا كأخواتها، والغائبُ لا يُخزَّن (المراجع) */
    const r = await postImage({ params: Promise.resolve({ key: id }) });
    return new Response(r.body, { status: r.status, headers: { "content-type": "image/png", "cache-control": r.ok ? "public, max-age=3600, s-maxage=21600, stale-while-revalidate=86400" : "no-store" } });
  }
  /* صفحةُ الشركاء لها صورتُها (`partners/opengraph-image`) — رابطُها في لوحة الشريك يُعايَن بها */
  if (kind === "partners") {
    /* عربيّةٌ دائماً (تتجاهل `l`) كما تصل المستلم — وتُخزَّن كأخواتها (المراجع) */
    const r = await partnersImage();
    return new Response(r.body, { status: r.status, headers: { "content-type": "image/png", "cache-control": "public, max-age=3600, s-maxage=86400" } });
  }
  let el: React.ReactElement | null = null;
  /* 🆕 T823 — صورةُ الدعوة التي رُسمت تحت الحدّ (بلا اسمٍ لأنّ القراءةَ لم تُجرَ) لا تُخزَّن: جالبُ X يأتي من عناوينَ قليلةٍ
     مشتركة، فساعةُ ازدحامٍ كانت ستثبّت البطاقةَ المجهولةَ عند الحافّة ستَّ ساعاتٍ لكلِّ من يشارك الرابط */
  let store = true;
  if (kind === "tv" || kind === "movie") {
    const n = Number(id);
    if (Number.isInteger(n) && n > 0) el = await work(kind, n, l);
  } else if (kind === "u") el = await profile(decodeURIComponent(id), l);
  else if (kind === "list") el = await list(id, l);
  else if (kind === "studio") el = await studio(id, l);
  else if (kind === "invite") {
    const r = await invite(id, l, ip);
    el = r.el;
    store = !r.capped;
  }
  if (!el) return new Response("not found", { status: 404 });
  return new ImageResponse(el, {
    ...PREVIEW,
    fonts: await ogFonts(),
    /* المفتاحُ بحروفٍ صغيرة (درسُ بطاقة المراجعة): يحلّ محلَّ سنةِ `ImageResponse` لا يُضاف إليها — الملفُّ والقائمةُ يتغيّران */
    headers: {
      "cache-control": store ? "public, max-age=3600, s-maxage=21600, stale-while-revalidate=86400" : "no-store",
    },
  });
}
