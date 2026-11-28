import type { NextRequest } from "next/server";
import { handle, requireUser, fail } from "@/lib/v1";
import { ok } from "@/core/contracts/result";
import { peopleFollowsOf } from "@/lib/actions";
import { createClient } from "@/lib/supabase/server";
import type { FollowsPayload } from "@/core/contracts/library";

/**
 * `GET /api/v1/me/follows?dir=followers|following` — Phase 11-H: ورقةُ عدّادَي
 * المتابِعين/المتابَعين في الرئيسيّة الأصليّة (كانت تفتح الملفَّ الويبيّ — D-1066 §10).
 * **الفعلُ فعلُ الويب** (`peopleFollowsOf` — القواعدُ الأربعُ في القاعدة، D-632)؛
 * والهدفُ صاحبُ الجلسة، **أو 🆕 `?user=<id>` لملفّ شخصٍ آخر** (Phase 11-N · N1 — عدّادا ملفّه الأصليّ): القفلُ
 * (`hide_follow_lists`) والخصوصيّةُ والحظرُ في `follow_people` نفسِها — لا حارسَ ثانٍ هنا.
 */
export async function GET(req: NextRequest) {
  return handle<FollowsPayload>(async () => {
    const auth = await requireUser();
    if (!auth.ok) return auth;
    const dir = req.nextUrl.searchParams.get("dir");
    if (dir !== "followers" && dir !== "following") return fail("invalid_input");
    const user = req.nextUrl.searchParams.get("user");
    const target = user && /^[0-9a-f-]{36}$/i.test(user) ? user : auth.user.id;
    const people = await peopleFollowsOf(target, dir);
    /* 🆕 T625 (أحمد ٢٨ نوفمبر: «القائمة حسّنها») — علاقةُ القارئ بكلِّ شخص: «تابِع» لمن لا يتابعه، و«يتابعك» لمن يتابعه.
       صفوفُ القارئ نفسِه في `user_follows` (السياسةُ تفتح له طرفَيه — كـ`myFollowersList`)، على دفعاتٍ كي لا يطول عنوانُ `in` */
    const ids = people.map((p) => p.id).filter((id) => id !== auth.user.id);
    const mine = new Set<string>();
    const theirs = new Set<string>();
    const db = await createClient();
    const parts: string[][] = [];
    for (let i = 0; i < ids.length; i += 150) parts.push(ids.slice(i, i + 150));
    /* الدفعاتُ معاً لا واحدةً بعد أخرى: قائمةُ ألفٍ سبعُ دفعات (مراجعةُ أندرويد) */
    const res = await Promise.all(
      parts.map((part) =>
        Promise.all([
          db.from("user_follows").select("following_id").eq("follower_id", auth.user.id).in("following_id", part),
          db.from("user_follows").select("follower_id").eq("following_id", auth.user.id).in("follower_id", part),
        ]),
      ),
    );
    /* علاقةٌ لم تُقرأ لا تُكتب «لا يتابعه»: يُرجع الناسُ بلا علاقة فلا يظهر «تابِع» لمن تتابعه */
    if (res.some(([a, b]) => a.error || b.error)) return ok({ dir, people });
    for (const [a, b] of res) {
      for (const r of a.data ?? []) mine.add(String(r.following_id));
      for (const r of b.data ?? []) theirs.add(String(r.follower_id));
    }
    return ok({
      dir,
      people: people.map((p) => (p.id === auth.user.id ? p : { ...p, i_follow: mine.has(p.id), follows_me: theirs.has(p.id) })),
    });
  });
}
