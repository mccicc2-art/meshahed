import type { NextRequest } from "next/server";
import { handle, requireUser, fail } from "@/lib/v1";
import { ok } from "@/core/contracts/result";
import { peopleFollowsOf, peopleFollowsPage } from "@/lib/actions";
import { createClient } from "@/lib/supabase/server";
import { getOutgoingRequestIds } from "@/lib/data";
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
    /* 🆕 T633 — بالصفحات (هجرة ٢٨٠): كانت تقف عند ٢٠٠ بصمت. `before` + `before_id` مؤشّرُ الصفحة التالية كما أعادته السابقة */
    const before = req.nextUrl.searchParams.get("before");
    const beforeId = req.nextUrl.searchParams.get("before_id");
    /* مؤشّرٌ حاضرٌ معطوبٌ خطأٌ لا صفحةٌ أولى: لو أعدناها لدار التطبيقُ عليها بلا نهاية بمفاتيحَ مكرّرة (مراجعةُ أندرويد) */
    if ((before || beforeId) && !(before && beforeId && !Number.isNaN(Date.parse(before)) && /^[0-9a-f-]{36}$/i.test(beforeId))) return fail("invalid_input");
    const cursor = before && beforeId ? { before, before_id: beforeId } : null;
    /* الصفحاتُ لمن طلبها (`paged=1` — صفحةُ المتابعين الأصليّة). والباقون (محادثةٌ جديدة · دعوةُ قائمة · الإشارات · الخصوصيّة · التطبيقُ
       القديم) يأخذون القائمةَ كلَّها كما كانوا — والآن بلا حدِّ ٢٠٠ — فلا يتغيّر شكلُ ما يقرؤونه */
    const paged = req.nextUrl.searchParams.get("paged") === "1";
    /* 🆕 T751 — القائمةُ الكاملةُ لمن أتابع (لي) تحمل معها من طلبتُ متابعتهم ولم يقبلوا: زرُّ «طلبتَ المتابعة» في بطاقة العضو من أوّل فتح */
    const withAsked = dir === "following" && target === auth.user.id && !paged;
    const [{ people, next }, askedOut] = await Promise.all([
      paged ? peopleFollowsPage(target, dir, cursor) : peopleFollowsOf(target, dir).then((p) => ({ people: p, next: null })),
      withAsked ? getOutgoingRequestIds() : Promise.resolve(null),
    ]);
    const requested_ids = askedOut ? [...askedOut] : undefined; /* فشلُ القراءة أو غيرُ قائمتي = غائب («لا نعرف») */
    /* 🆕 T625 (أحمد ٢٨ نوفمبر: «القائمة حسّنها») — علاقةُ القارئ بكلِّ شخص: «تابِع» لمن لا يتابعه، و«يتابعك» لمن يتابعه.
       صفوفُ القارئ نفسِه في `user_follows` (السياسةُ تفتح له طرفَيه — كـ`myFollowersList`)، على دفعاتٍ كي لا يطول عنوانُ `in` */
    const ids = people.map((p) => p.id).filter((id) => id !== auth.user.id);
    const mine = new Set<string>();
    const theirs = new Set<string>();
    const asked = new Set<string>();
    const bios = new Map<string, string | null>();
    const db = await createClient();
    const parts: string[][] = [];
    for (let i = 0; i < ids.length; i += 150) parts.push(ids.slice(i, i + 150));
    /* الدفعاتُ معاً لا واحدةً بعد أخرى: صفحةُ مئةٍ دفعةٌ واحدة */
    /* 🆕 T633 (س٨٣ «أ» — الصفحةُ مثل X): النبذةُ تحت كلِّ شخص من العرض العامّ (يُخفيها لمن أخفى اسمه)، وطلبي المعلّقُ لحسابٍ خاصٍّ
       («طلبتَ» — كان يُعرف في الجلسة وحدها فيعود «ردّ المتابعة» بعد إعادة الفتح · مراجعةُ الهندسة) */
    const all = paged ? people.map((p) => p.id) : [];
    const bioParts: string[][] = [];
    for (let i = 0; i < all.length; i += 150) bioParts.push(all.slice(i, i + 150));
    const [res, bioRes] = await Promise.all([
      Promise.all(
        parts.map((part) =>
          Promise.all([
            db.from("user_follows").select("following_id").eq("follower_id", auth.user.id).in("following_id", part),
            db.from("user_follows").select("follower_id").eq("following_id", auth.user.id).in("follower_id", part),
            /* «طلبتَ» لصفحة المتابعين وحدَها — غيرُها لا يقرؤه فلا يُسأل عنه */
            paged ? db.from("follow_requests").select("target_id").eq("requester_id", auth.user.id).in("target_id", part) : Promise.resolve({ data: [] as { target_id: string }[], error: null }),
          ]),
        ),
      ),
      Promise.all(bioParts.map((part) => db.from("public_profiles").select("id, bio").in("id", part))),
    ]);
    for (const b of bioRes) for (const r of b.data ?? []) bios.set(String(r.id), (r.bio as string | null) ?? null);
    const withBio = paged ? people.map((p) => ({ ...p, bio: bios.get(p.id) ?? null })) : people;
    /* علاقةٌ لم تُقرأ لا تُكتب «لا يتابعه»: يُرجع الناسُ بلا علاقة فلا يظهر «تابِع» لمن تتابعه */
    if (res.some(([a, b]) => a.error || b.error)) return ok({ dir, people: withBio, next, requested_ids });
    for (const [a, b, c] of res) {
      for (const r of a.data ?? []) mine.add(String(r.following_id));
      for (const r of b.data ?? []) theirs.add(String(r.follower_id));
      for (const r of c.data ?? []) asked.add(String(r.target_id));
    }
    return ok({
      dir,
      next,
      requested_ids,
      people: withBio.map((p) => (p.id === auth.user.id ? p : { ...p, i_follow: mine.has(p.id), follows_me: theirs.has(p.id), requested: asked.has(p.id) })),
    });
  });
}
