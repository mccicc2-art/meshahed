import type { NextRequest } from "next/server";
import { ImageResponse } from "next/og";
import { handle, limited, requireUser, positiveInt, fail } from "@/lib/v1";
import { ok } from "@/core/contracts/result";
import { getEpisodeRatings, getProfile } from "@/lib/data";
import { getEpisode, getTv } from "@/lib/tmdb";
import { loopzArt } from "@/lib/curatedArt";
import { dataUrl } from "@/lib/fetchableImage";
import { plainReview } from "@/core/reviewMarkup";
import { backdropUrl } from "@/core/media";
import { getT } from "@/lib/locale";
import { ogFonts } from "@/lib/og";
import { isReviewShareFormat, reviewImage } from "@/lib/reviewPost";

/* صورةُ البطاقة تُرسم بـ`ImageResponse` وتقرأ خطوطَها من القرص */
export const runtime = "nodejs";

/**
 * 🆕 T812 — `GET /api/v1/me/episode-review-card/image?id=&s=&e=` — **صورةُ «رأيي في الحلقة»** (`lib/reviewPost`).
 * بابٌ واحدٌ للتطبيق والويب (الجلسةُ رمزٌ أو كوكي). تقييمي وحدي (`episode_ratings_of` — صفوفي)، فلا يُرسم رأيُ غيري ولو عُرف رقمُه.
 * لم أقيّم الحلقة ⇒ `409`. **رأيٌ حارق ⇒ بطاقةُ التقييم وحده وخلفيّةُ المسلسل**: البطاقةُ تُنشر لمن لم يشاهد.
 * 🆕 T917 (أحمد ١١ ديسمبر «س٣٨ أ · احذف القصص») — **الصورةُ صورةُ الرأي الموحّدة** (`reviewPostElement`): عرضُ ١٠٨٠ وطولٌ بطول
 * المحتوى، لا قصّةَ ١٠٨٠×١٩٢٠ بفراغها — هي نفسُها صورةُ «تصدير صورة» لرأي الفيلم والمسلسل. و`?card=rating` ⇐ «التقييم فقط».
 * باقٍ بابَ صاحب الرأي (لا `/review/…/card`) لأنّه يعمل للملفّ الخاصّ أيضاً: صاحبُه يصدّر رأيَه ولو لم يُرَ.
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
  const [{ locale, t }, profile, tv, ep, a] = await Promise.all([
    getT(),
    getProfile(),
    getTv(id!).catch(() => null),
    getEpisode(id!, s, e!).catch(() => null),
    loopzArt({ tmdbId: id!, mediaType: "tv", title: null, posterPath: null }).catch(() => null),
  ]);
  /* TMDB لا يجيب ⇐ عطلٌ مؤقّت لا «غير موجود» */
  if (!tv) return new Response("catalogue unavailable", { status: 503 });

  const review = row.review?.trim() || null;
  const spoiler = !!review && !!row.has_spoiler;
  const ratingOnly = q.get("card") === "rating" || spoiler || !review;
  /* اللقطةُ إلّا أن يكون الرأيُ حارقاً أو تغيب — فخلفيّةُ المسلسل، ثمّ لا شيء (الأرضيّة) */
  const artPath = (!spoiler && ep?.still_path) || tv.backdrop_path || null;
  /* من أخفى اسمَه لا اسمَ ولا صورةَ له («٣ب») — والاسمُ وحده لا @اسم المستخدم (T917) */
  const shown = profile && !profile.hide_name ? profile : null;
  const [art, avatar] = await Promise.all([dataUrl(artPath ? backdropUrl(artPath, "w1280") : null), shown ? dataUrl(shown.avatar_url ?? null) : null]);
  /* اسمُ المسلسل بقاعدة لوبز (الإنجليزيُّ إلّا العربيَّ الأصل) — وإن لم يُجب `loopzArt` فالاسمُ الأصليُّ لا المترجَم */
  const show = a?.title || (tv.original_language === "ar" ? tv.name : tv.original_name || tv.name);
  /* عنوانٌ يكرّر سطرَ «الموسم · الحلقة» (TMDB يملأ ما لم يُترجم بـ«الحلقة 8» / «Episode 8») لا يُكتب */
  const title = ep?.name?.trim() || null;
  const episodeTitle = title && !/^(episode|الحلقة)\s*\d+$/i.test(title) ? title : null;
  const rtl = locale !== "en";
  const base = rtl ? `الموسم ${s} · الحلقة ${e}` : `Season ${s} · Episode ${e}`;

  /* 🆕 T976 — مقاساتُ المعاينة الأربعة، و`post` القديمُ لما سواها */
  const fq = q.get("format");
  const img = await reviewImage({
    rtl,
    name: shown ? shown.nickname?.trim() || shown.username || "Loopz" : t.anonymousUser,
    initial: (shown?.username ?? "L").replace(/[^A-Za-z0-9]/g, "").slice(0, 1).toUpperCase() || "L",
    avatar,
    work: show,
    line: episodeTitle ? `${base} — ${episodeTitle}` : base,
    art,
    rating: row.rating,
    /* 🆕 T924 — بلا رموز، والحرقُ الجزئيُّ «(حرق)» */
    review: ratingOnly ? null : plainReview(review ?? "", { mark: rtl ? "(حرق)" : "(spoiler)" }) || null,
  }, isReviewShareFormat(fq) ? fq : "post");
  return new ImageResponse(img.el, { width: img.width, height: img.height, fonts: await ogFonts(), headers: { "cache-control": "private, no-store" } });
}
