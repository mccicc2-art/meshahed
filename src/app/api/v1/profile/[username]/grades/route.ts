import type { NextRequest } from "next/server";
import { getProfileByUsername, getRatingHistogram, getRatingsByGrade, getReviewLikesOf, getUserId } from "@/lib/data";
import { getLibState } from "@/lib/libState";
import { createClient } from "@/lib/supabase/server";
import { handle, limited, fail } from "@/lib/v1";
import { ok } from "@/core/contracts/result";
import { parseProfileHandle, type ProfileGradesPayload, type ProfileReview } from "@/core/contracts/profile";
import { gradeCursorOf, parseGrade, parseGradeCursor } from "@/core/profileReviews";

const PAGE = 60;

/**
 * 🆕 T636 — `GET /api/v1/profile/{username}/grades` — رسمُ التقييمات في تبويب «التقييمات» وأعمالُ الدرجة الملموسة
 * (q87 «خليط» · q88 «أ» · q89 «ب»). العقدُ `ProfileGradesPayload` في `core/contracts/profile.ts`.
 *
 * 🔒 **القفلُ صريحٌ كإحصاءات العضو**: `can_view_profile` و`is_blocked` — والدالّتان تحرسان أيضاً فتعودان فارغتين.
 * ⚡ **نداءٌ منفصلٌ عن الملفّ** لا داخلَه: الملفُّ يُفتح على «المكتوبة» غالباً، فلا يدفع أحدٌ ثمنَ رسمٍ لم يفتحه.
 * ⚠️ **لا يُخزَّن**: يحمل «عندك» القارئ وإعجابَه.
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ username: string }> }) {
  return handle(
    async () => {
      const { username } = await ctx.params;
      const h = parseProfileHandle(username);
      if (!h) return fail("invalid_input");
      const sp = req.nextUrl.searchParams;
      const grade = parseGrade(sp.get("grade"));
      const before = parseGradeCursor(sp.get("before"));

      const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";
      const uid = await getUserId();
      const lim = limited(`v1:profile-grades:${uid ?? ip}`, 60, 60_000);
      if (lim) return lim;

      const profile = await getProfileByUsername(h);
      if (!profile) return fail("not_found");

      const sb = await createClient();
      const [view, blocked] = await Promise.all([
        sb.rpc("can_view_profile", { target: profile.id }),
        uid && uid !== profile.id ? sb.rpc("is_blocked", { a: uid, b: profile.id }) : Promise.resolve({ data: false }),
      ]);
      const locked = uid !== profile.id && (view.data !== true || blocked.data === true);
      if (locked) return ok<ProfileGradesPayload>({ locked: true, bins: [], rows: [], next: null });

      /* الرسمُ لنداء الرسم وحدَه: صفحاتُ الدرجة لا يقرأ التطبيقُ منها الأعداد (T645 — مراجعةُ الأداء)، فلا تدفع ثمنَه في كلّ عمودٍ يُلمس */
      const [bins, raw, likes, mine] = await Promise.all([
        before || grade ? Promise.resolve([]) : getRatingHistogram(profile.id),
        grade ? getRatingsByGrade(profile.id, grade, before, PAGE) : Promise.resolve([]),
        grade ? getReviewLikesOf(profile.id) : Promise.resolve(new Map<string, { likes: number; likedByMe: boolean }>()),
        grade && uid ? getLibState().catch(() => undefined) : Promise.resolve(undefined),
      ]);
      const rows: ProfileReview[] = raw.map((r) => {
        const k = `${r.media_type}-${r.tmdb_id}`;
        const st = mine?.of(r.tmdb_id, r.media_type);
        return {
          tmdb_id: r.tmdb_id,
          media_type: r.media_type,
          title: r.title,
          poster_path: r.poster_path,
          rating: r.rating ?? null,
          review: null,
          has_spoiler: !!r.has_spoiler,
          updated_at: r.updated_at,
          likes: likes.get(k)?.likes ?? 0,
          liked_by_me: !!likes.get(k)?.likedByMe,
          mine: { added: !!st?.added, watched: !!st?.watched, progress: st?.progress ?? 0, dropped: !!st?.dropped },
        };
      });
      const last = raw.length === PAGE ? raw[raw.length - 1] : null;
      return ok<ProfileGradesPayload>({ locked: false, bins, rows, next: last ? gradeCursorOf(last) : null });
    },
    { cacheControl: "private, no-store" },
  );
}
