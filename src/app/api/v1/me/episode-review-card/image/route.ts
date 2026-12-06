import type { NextRequest } from "next/server";
import { ImageResponse } from "next/og";
import { handle, limited, requireUser, positiveInt, fail } from "@/lib/v1";
import { ok } from "@/core/contracts/result";
import { getEpisodeRatings, getProfile } from "@/lib/data";
import { getEpisode, getTv } from "@/lib/tmdb";
import { loopzArt } from "@/lib/curatedArt";
import { dataUrl } from "@/lib/fetchableImage";
import { backdropUrl } from "@/core/media";
import { getLocale } from "@/lib/locale";
import { episodeReviewCardElement, EPISODE_REVIEW_CARD } from "@/lib/episodeReviewCard";

/* صورةُ البطاقة تُرسم بـ`ImageResponse` وتقرأ خطوطَها من القرص */
export const runtime = "nodejs";

/**
 * 🆕 T812 — `GET /api/v1/me/episode-review-card/image?id=&s=&e=` — **بطاقةُ «رأيي في الحلقة» للقصّة** (`lib/episodeReviewCard`).
 * بابٌ واحدٌ للتطبيق والويب (الجلسةُ رمزٌ أو كوكي). تقييمي وحدي (`episode_ratings_of` — صفوفي)، فلا يُرسم رأيُ غيري ولو عُرف رقمُه.
 * لم أقيّم الحلقة ⇒ `409`. **رأيٌ حارق ⇒ بطاقةُ التقييم وحده وخلفيّةُ المسلسل**: البطاقةُ تُنشر لمن لم يشاهد.
 */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const id = positiveInt(q.get("id") ?? "");
  /* الموسمُ صفرٌ مقبول (الحلقاتُ الخاصّة) — لكن لا يُفترض من غيابه: «s» الغائبُ كان يصير 0 (مراجعةُ الوكيل) */
  const sRaw = q.get("s") ?? "";
  const s = /^\d{1,3}$/.test(sRaw) ? Number(sRaw) : -1;
  const e = positiveInt(q.get("e") ?? "");
  /* هويّةُ الطلب من البوّابة تُمرَّر إلى القارئ: بلا معرّفٍ يعود `getEpisodeRatings` إلى `getUser()` — رحلةٌ كاملةٌ إلى خادم الدخول
     أزالها T785 من كلِّ مسار (مراجعةُ الوكيل) */
  let uid = "";
  const gate = await handle(async () => {
    const auth = await requireUser();
    if (!auth.ok) return auth;
    if (!id || !e || s < 0) return fail("invalid_input");
    uid = auth.user.id;
    const lim = limited(`v1:episode-review-image:${auth.user.id}`, 8, 60_000);
    if (lim) return lim;
    return ok({ done: true });
  });
  if (!gate.ok) return gate;

  /* «لم أقيّمها» يُعرف قبل أيِّ نداءٍ إلى TMDB */
  const mine = await getEpisodeRatings(id!, uid);
  const row = mine.get(`${s}-${e}`);
  if (!row || typeof row.rating !== "number") return new Response("not rated", { status: 409 });
  const [locale, profile, tv, ep, a] = await Promise.all([
    getLocale(),
    getProfile(),
    getTv(id!).catch(() => null),
    getEpisode(id!, s, e!).catch(() => null),
    loopzArt({ tmdbId: id!, mediaType: "tv", title: null, posterPath: null }).catch(() => null),
  ]);
  /* TMDB لا يجيب ⇐ عطلٌ مؤقّت لا «غير موجود» */
  if (!tv) return new Response("catalogue unavailable", { status: 503 });

  const review = row.review?.trim() || null;
  const spoiler = !!review && !!row.has_spoiler;
  /* اللقطةُ إلّا أن يكون الرأيُ حارقاً أو تغيب — فخلفيّةُ المسلسل، ثمّ لا شيء (الأرضيّةُ وتوهّجُها) */
  const artPath = (!spoiler && ep?.still_path) || tv.backdrop_path || null;
  /* «٣ب»: من أخفى اسمَه لا سطرَ هويّةٍ له — ولا سطرَ كذلك إن لم يُقرأ الملفّ (لا «Loopz» بحرف «L» مكانَ صاحب البطاقة) */
  const shown = profile && !profile.hide_name ? profile : null;
  const [art, avatar] = await Promise.all([dataUrl(artPath ? backdropUrl(artPath, "w1280") : null), shown ? dataUrl(shown.avatar_url ?? null) : null]);
  const member = shown ? { name: shown.nickname?.trim() || shown.username || "Loopz", username: shown.username ?? null, avatar } : null;
  /* اسمُ المسلسل بقاعدة لوبز (الإنجليزيُّ إلّا العربيَّ الأصل) — وإن لم يُجب `loopzArt` فالاسمُ الأصليُّ لا المترجَم */
  const show = a?.title || (tv.original_language === "ar" ? tv.name : tv.original_name || tv.name);
  /* عنوانٌ يكرّر سطرَ «الموسم · الحلقة» (TMDB يملأ ما لم يُترجم بـ«الحلقة 8» / «Episode 8») لا يُرسم */
  const title = ep?.name?.trim() || null;
  const episodeTitle = title && !/^(episode|الحلقة)\s*\d+$/i.test(title) ? title : null;

  const el = await episodeReviewCardElement({
    locale,
    member,
    art,
    show,
    season: s,
    episode: e!,
    episodeTitle,
    rating: row.rating,
    quote: spoiler ? null : review,
  });
  return new ImageResponse(el, { ...EPISODE_REVIEW_CARD, headers: { "Cache-Control": "private, no-store" } });
}
