import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";
import { getEpisodeReviewOf, getTitleReviews } from "@/lib/data";
import { displayNameOf } from "@/core/people";
import { getEpisode, getMovieIn, getTvIn } from "@/lib/tmdb";
import { backdropUrl, posterUrl } from "@/core/media";
import { getT } from "@/lib/locale";
import { ogFonts } from "@/lib/og";
import { REVIEW_OG, isReviewShareFormat, reviewImage, reviewOgElement, type ReviewShareInput } from "@/lib/reviewPost";
import { SITE_URL } from "@/lib/site";
import { dataUrl } from "@/lib/fetchableImage";
import { plainReview } from "@/core/reviewMarkup";

/* الصورةُ تُرسم بـ`ImageResponse` وتقرأ خطوطَها وعلامةَ لوبز من القرص */
export const runtime = "nodejs";

/**
 * `GET /review/{type}/{id}/{user}/card` — **صورتا مشاركة الرأي** (`lib/reviewPost`؛ T530 ثمّ 🆕 T917):
 * - **بلا `format`** ⇐ معاينةُ الرابط ١٢٠٠×٦٣٠ («س٣٩ ج») — توضع في `og:image` من `generateMetadata` وفي `/s/rc/…`.
 * - **`?format=post`** ⇐ الصورةُ المصدَّرة («س٣٨ أ») — عرضُها ١٠٨٠ وطولُها بطول المحتوى. يجلبها التطبيقُ حين يُختار «تصدير صورة».
 * - **`?s=&e=`** ⇐ رأيُ الحلقة لا العمل (🆕 T917 — كانت صفحتُها بلا `og:image` فيظهر رابطُها بصورة الموقع العامّة). الحارسُ واحد:
 *   `episode_review_of` لا يُرجع رأيَ من لا يُرى.
 * - **`?card=rating`** ⇐ التقييمُ وحده («التقييم فقط»). **وما فيه حرقٌ أو بلا نصٍّ تقييمٌ وحده دائماً**، وحلقةٌ حارقةٌ صورتُها خلفيّةُ
 *   المسلسل لا لقطتُها (لقطةُ حلقةٍ متأخّرة قد تحرق بنفسها — T812).
 * - **`?format=post45|story|square|wide`** (🆕 T976) ⇐ مقاساتُ شاشة المعاينة الأربعة (`reviewImage`). القصّةُ عادت بقرار أحمد ١٢ ديسمبر.
 * - **اسمُ العمل بقاعدة لوبز**: إنجليزيٌّ إلّا العربيَّ الأصل. **و`hide_name` يُحترم** (`displayNameOf`، ولا صورةَ لمن أخفى اسمَه).
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ type: string; id: string; user: string }> }) {
  const { type, id, user } = await params;
  if (type !== "tv" && type !== "movie") return new Response("not found", { status: 404 });
  const tmdbId = Number(id);
  if (!Number.isInteger(tmdbId) || tmdbId <= 0) return new Response("not found", { status: 404 });
  const q = req.nextUrl.searchParams;
  const sRaw = q.get("s") ?? "";
  const eRaw = q.get("e") ?? "";
  /* الموسمُ صفرٌ مقبول (الحلقاتُ الخاصّة)؛ والاثنان معاً أو لا حلقة */
  const ep = type === "tv" && /^\d{1,4}$/.test(sRaw) && /^[1-9]\d{0,3}$/.test(eRaw) ? { s: Number(sRaw), e: Number(eRaw) } : null;
  if ((sRaw || eRaw) && !ep) return new Response("not found", { status: 404 });
  if (ep && !/^[0-9a-f-]{36}$/i.test(user)) return new Response("not found", { status: 404 });

  const { t, locale } = await getT();
  const r = ep
    ? await getEpisodeReviewOf(tmdbId, ep.s, ep.e, user)
    : (await getTitleReviews(tmdbId, type).catch(() => [])).find((x) => x.id === user);
  if (!r || r.rating == null) return new Response("not found", { status: 404 });
  const said = r.review?.trim() || null;
  const ratingOnly = q.get("card") === "rating" || !said || !!r.has_spoiler;

  const en = await (type === "tv" ? getTvIn(tmdbId, "en-US") : getMovieIn(tmdbId, "en-US")).catch(() => null);
  const d = en as {
    name?: string;
    title?: string;
    original_language?: string;
    original_name?: string;
    original_title?: string;
    poster_path?: string | null;
    backdrop_path?: string | null;
    first_air_date?: string;
    release_date?: string;
  } | null;
  const arabicWork = d?.original_language === "ar";
  const ar = arabicWork ? ((await (type === "tv" ? getTvIn(tmdbId, "ar-SA") : getMovieIn(tmdbId, "ar-SA")).catch(() => null)) as typeof d) : null;
  const work = arabicWork ? (d?.original_name ?? d?.original_title ?? ar?.name ?? ar?.title ?? "") : (d?.name ?? d?.title ?? "");
  const date = d?.first_air_date || d?.release_date || "";
  const year = /^\d{4}/.test(date) ? date.slice(0, 4) : null;
  const rtl = locale !== "en";

  let line: string;
  let artUrl: string | null;
  if (ep) {
    const e = await getEpisode(tmdbId, ep.s, ep.e).catch(() => null);
    const raw = e?.name?.trim() || null;
    /* عنوانٌ يكرّر «الحلقة 8» لا يُكتب (TMDB يملأ ما لم يُترجم به) */
    const epTitle = raw && !/^(episode|الحلقة)\s*\d+$/i.test(raw) ? raw : null;
    const base = rtl ? `الموسم ${ep.s} · الحلقة ${ep.e}` : `Season ${ep.s} · Episode ${ep.e}`;
    line = epTitle ? `${base} — ${epTitle}` : base;
    const still = !r.has_spoiler && e?.still_path ? backdropUrl(e.still_path, "w1280") : null;
    artUrl = still ?? (d?.backdrop_path ? backdropUrl(d.backdrop_path, "w1280") : null);
  } else {
    const kind = type === "tv" ? (rtl ? "مسلسل" : "Series") : rtl ? "فيلم" : "Movie";
    line = year ? `${kind} · ${year}` : kind;
    /* الخلفيّةُ العريضة أوّلاً (تملأ أعلى الصورة)، والملصقُ إن غابت */
    const bd = ar?.backdrop_path || d?.backdrop_path || null;
    artUrl = bd ? backdropUrl(bd, "w1280") : posterUrl((ar?.poster_path || d?.poster_path) ?? null, "w780");
  }

  /* A-80 — الصورُ البعيدة تمرّ بقائمة مضيفي صورنا وبمهلة؛ صورةٌ لا تُجلب تُترك فيُرسم الحرفُ أو الأرضيّة */
  const [art, avatar] = await Promise.all([
    dataUrl(artUrl),
    r.hide_name || !r.avatar_url
      ? Promise.resolve(null)
      : r.avatar_url.startsWith("/")
        ? Promise.resolve(`${SITE_URL}${r.avatar_url}`)
        : dataUrl(r.avatar_url),
  ]);
  const input: ReviewShareInput = {
    rtl,
    name: displayNameOf(r, t.anonymousUser),
    initial: (!r.hide_name && r.username ? r.username : "L").replace(/[^A-Za-z0-9]/g, "").slice(0, 1).toUpperCase() || "L",
    avatar,
    work: work || "Loopz",
    line,
    art,
    rating: r.rating,
    /* 🆕 T924 — الصورةُ نصٌّ بلا رموز، والحرقُ الجزئيُّ يُكتب «(حرق)» لا نصَّه */
    review: ratingOnly ? null : plainReview(said ?? "", { mark: locale === "en" ? "(spoiler)" : "(حرق)" }) || null,
  };
  const fmt = q.get("format");
  /* 🔴 مراجعةُ الوكيل (T530 ٢، البند ١): المفتاحُ بحروفٍ صغيرة — `ImageResponse` يكتب `cache-control` سنةً، والمفتاحُ الكبيرُ يُضاف
     ولا يحلّ محلّه. والرابطُ يحمل `v` (تاريخ التعديل) فالتعديلُ رابطٌ جديد */
  const headers = { "cache-control": "public, max-age=600, s-maxage=3600, stale-while-revalidate=86400" };
  /* 🆕 T976 — مقاساتُ المعاينة الأربعة (`post45 · story · square · wide`) و`post` القديم: كلُّها للتصدير بجلسة صاحبها، فلا تخزينَ
     مشترك (مراجعةُ T917، البند ٢). `story` القديمُ صار القصّةَ ٩:١٦ الحقيقيّة بعد أن عادت (أحمد ١٢ ديسمبر «معاينة المشاركة أ»). */
  if (fmt && isReviewShareFormat(fmt)) {
    const img = await reviewImage(input, fmt);
    return new ImageResponse(img.el, { width: img.width, height: img.height, fonts: await ogFonts(), headers: { "cache-control": "private, no-store" } });
  }
  return new ImageResponse(await reviewOgElement(input), { ...REVIEW_OG, fonts: await ogFonts(), headers });
}
