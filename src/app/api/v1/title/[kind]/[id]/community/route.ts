import type { NextRequest } from "next/server";
import { mergeBins } from "@/lib/personaPulse";
import { getMyRating, getMyReviewImages, getTitleReviews, getTitleReplies, getTitleThread, getUserId } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { displayNameOf } from "@/core/people";
import { getDict } from "@/core/i18n";
import { getLocale } from "@/lib/locale";
import { handle, limited, fail, positiveInt, personasAware } from "@/lib/v1";
import { ok } from "@/core/contracts/result";
import type { TitleCommunityPayload } from "@/core/contracts/title";
import { compareReviews } from "@/core/reviewOrder";

/**
 * `GET /api/v1/title/{kind}/{id}/community` — تبويبُ المجتمع للقراءة (Phase 11-D ·
 * D3 · D-956): الآراءُ (بردودها عدّاً) · نشراتُ لوبز وأخبارُه مصوغةً بلغة القارئ
 * (`bulletinLine`/`newsLine` — الدوالُّ نفسُها التي تصوغها للصفحة) · رأيي.
 * **الكتابةُ (رأيٌ نصّيٌّ، ردٌّ، نقاش) في الويب**: `/talk/{kind}/{id}` بابٌ، ورأيي
 * عبر `track/rate` بحقل `review`.
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ kind: string; id: string }> }) {
  return handle(async () => {
    const { kind, id } = await ctx.params;
    const tmdbId = positiveInt(id);
    if (!tmdbId || (kind !== "tv" && kind !== "movie")) return fail("invalid_input");
    const uid = await getUserId();
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";
    const lim = limited(`v1:title:community:${uid ?? ip}`, 60, 60_000);
    if (lim) return lim;
    const [locale, my, reviews, replies, thread, personas, bins, myImages] = await Promise.all([
      getLocale(),
      uid ? getMyRating(tmdbId, kind).catch(() => null) : null,
      getTitleReviews(tmdbId, kind).catch(() => []),
      getTitleReplies(tmdbId, kind).catch(() => []),
      getTitleThread(tmdbId, kind).catch(() => []),
      personasAware(),
      ratingBins(tmdbId, kind),
      uid ? getMyReviewImages(tmdbId, kind) : Promise.resolve([]),
    ]);
    const t = getDict(locale);
    const replyCounts = new Map<string, number>();
    for (const r of replies) replyCounts.set(r.reviewUserId, (replyCounts.get(r.reviewUserId) ?? 0) + 1);
    const kids = new Map<string, number>();
    for (const p of thread) if (p.parentId) kids.set(p.parentId, (kids.get(p.parentId) ?? 0) + 1);
    const payload: TitleCommunityPayload = {
      my_review: my
        ? { rating: my.rating, review: my.review, has_spoiler: !!my.has_spoiler, images: myImages }
        : null,
      reviews: reviews
        /* 🆕 D-1565 — **مراجعاتُ الشخصيّات لمن يعرفها وحدَه** (`personasAware`) — تطبيقٌ أقدم كانت تنهار عنده الشاشة */
        /* 🆕 T784 — رأيٌ بصورٍ بلا نصٍّ يظهر أيضاً: الصورُ قولٌ */
        .filter((r) => (personas || !r.persona) && (r.review?.trim() || r.images?.length || replyCounts.has(r.id)))
        .map((r) => ({
          user_id: r.id,
          name: displayNameOf(r, t.anonymousUser),
          username: r.username,
          avatar_url: r.avatar_url,
          rating: r.rating,
          review: r.review,
          has_spoiler: !!r.has_spoiler,
          ...(r.images?.length ? { images: r.images } : {}),
          updated_at: r.updated_at,
          likes: r.likes,
          replies: replyCounts.get(r.id) ?? 0,
          mine: r.isMine,
          /* 🆕 D-1567 — قلبُ الصفّ في التطبيق يبدأ من حالتي، وشاراتُ الحساب (PLUS · شريك · موثّق) كما في صفحة الردود (`person`) */
          liked_by_me: r.likedByMe,
          plan: r.plan ?? null,
          founder: r.founder ?? null,
          verified_at: r.verified_at ?? null,
          /* 🆕 T336 — `withIdentities` يُلحق الرايةَ مع الخطّة */
          gold: r.gold ?? null,
          ...(r.persona ? { persona: r.persona } : {}),
        }))
        /* 🆕 D-1567 — مراجعتي أوّلاً، ثمّ الأعضاءُ بالإعجاب، ثمّ شخصيّاتُ لوبز تحتهم (`compareReviews` — القاعدةُ نفسُها في الويب) */
        .sort((a, b) => compareReviews({ mine: a.mine, ai: !!a.persona, likes: a.likes, at: a.updated_at }, { mine: b.mine, ai: !!b.persona, likes: b.likes, at: b.updated_at })),
      signed_in: !!uid,
      /* 🆕 D-1628 — «من قيّم»: الصفوفُ نفسُها بلا شرط النصّ (من قيّم برقمٍ وحده لم يكن يظهر في أيِّ مكان) */
      raters: reviews
        .filter((r) => !r.persona && typeof r.rating === "number")
        .map((r) => ({
          user_id: r.id,
          name: displayNameOf(r, t.anonymousUser),
          username: r.username,
          avatar_url: r.avatar_url,
          rating: r.rating as number,
          has_review: !!r.review?.trim(),
          mine: r.isMine,
          /* 🆕 T532 — تاريخُ التقييم: صفُّ «قيّمه» في تبويب المراجعات يقول متى (أحمد «أ») */
          updated_at: r.updated_at,
        }))
        .sort((a, b) => Number(b.mine) - Number(a.mine)),
      /* 🗑️ T683 — أخبارُ لوبز ونشراتُه خرجت من تبويب المراجعات (أحمد ١ ديسمبر: «هذي احذفها»): فارغةٌ لكلّ نسخ التطبيق، والحقلُ باقٍ
         لأنّ النسخَ الأقدم تنتظره. النشراتُ في «نقاش العمل»، والأخبارُ في حساب لوبز */
      bulletins: [],
      talk_path: `/talk/${kind}/${tmdbId}`,
    };
    /* 🆕 T681 — الأعمدةُ من الدالّة (كلُّ التقييمات)، وإلّا من الصفوف المرئيّة — لا رسمَ أقلّ من رأس الصفحة متى وُجدت الدالّة */
    /* 🆕 T690 — ودرجاتُ شخصيّات لوبز المنشورة تُعدّ في الأعمدة (أحمد: «يدخلون في تقييم المجتمع») — من صفوفها هنا نفسِها */
    const personaGrades = reviews
      .filter((r) => !!r.persona && typeof r.rating === "number")
      .map((r) => Math.round(r.rating as number))
      .filter((g) => g >= 1 && g <= 10);
    payload.bins = mergeBins(bins ?? countBins(payload.raters ?? []), personaGrades);
    payload.persona_votes = personaGrades.length;
    return ok(payload);
  });
}

/** 🆕 T681 — عددُ تقييمات العمل لكلّ درجة (هجرة 288). `null` حين تغيب الدالّة أو يتعثّر النداء — فيُعدّ من الصفوف */
async function ratingBins(tmdbId: number, kind: "tv" | "movie"): Promise<{ grade: number; n: number }[] | null> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("title_rating_bins", { t_id: tmdbId, m_type: kind });
    if (error || !Array.isArray(data)) return null;
    return (data as { grade: number; n: number }[]).map((r) => ({ grade: Number(r.grade), n: Number(r.n) || 0 }));
  } catch {
    return null;
  }
}

function countBins(raters: { rating: number }[]): { grade: number; n: number }[] {
  const m = new Map<number, number>();
  for (const r of raters) m.set(r.rating, (m.get(r.rating) ?? 0) + 1);
  return [...m].map(([grade, n]) => ({ grade, n })).sort((a, b) => a.grade - b.grade);
}
