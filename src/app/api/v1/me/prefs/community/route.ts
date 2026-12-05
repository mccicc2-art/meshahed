import type { NextRequest } from "next/server";
import { setFeedStrangers, setFeedSort, setTalkFollowedOnly, setTalkSort, setTranslateEnabled, setFeedRatings, updateUiState } from "@/lib/actions";
import { parseCommunityPrefsBody } from "@/core/communityParams";
import { handle, requireUser, fail } from "@/lib/v1";
import { ok } from "@/core/contracts/result";

/**
 * `POST /api/v1/me/prefs/community` — مفاتيحُ ورقة أدوات المجتمع (Phase 11-M · M0):
 * `{strangers?, sort?, talk_followed?, translate?, ratings?}` — جسمٌ جزئيّ، والمجهولُ يسقط.
 *
 * 🔑 **الأفعالُ نفسُها التي تكتبها `CommunityTools` في الويب** (D-255/D-306/D-309) — كوكيزٌ
 * يقرؤها الخادمُ قبل أوّل رسمة؛ وجرّةُ الكوكي مشتركةٌ في أندرويد (D-997)، فما يُضبط في
 * التطبيق يراه الويبُ والعكس (قائمةُ خالد M2). ترتيبُ التبويبات في `me/prefs/tabs`
 * (`surface: "community"`) والصفوفُ في `me/prefs/hidden-rails` — لا بابَ ثالث.
 */
export async function POST(req: NextRequest) {
  return handle(async () => {
    const auth = await requireUser();
    if (!auth.ok) return auth;
    let raw: unknown;
    try {
      raw = await req.json();
    } catch {
      return fail("invalid_input");
    }
    const b = parseCommunityPrefsBody(raw);
    if (!b) return fail("invalid_input");
    await Promise.all([
      b.strangers !== undefined ? setFeedStrangers(b.strangers) : null,
      b.sort !== undefined ? setFeedSort(b.sort) : null,
      b.talk_followed !== undefined ? setTalkFollowedOnly(b.talk_followed) : null,
      b.talk_sort !== undefined ? setTalkSort(b.talk_sort) : null,
      b.translate !== undefined ? setTranslateEnabled(b.translate, { account: false }) : null,
      b.ratings !== undefined ? setFeedRatings(b.ratings, { account: false }) : null,
    ]);
    /* 🆕 T763 — المفتاحان في الحساب **بكتابةٍ واحدة** («مسح الكل» يرسلهما معاً، وكتابتان متوازيتان تمحو إحداهما الأخرى)؛
       وفشلُها يُردّ فشلاً: التطبيقُ يتراجع ويقول، لا يبقى مفتاحٌ مضاءٌ يرتدّ مطفأً بعد الجلب */
    if (b.translate !== undefined || b.ratings !== undefined) {
      const comm: { translate?: boolean; ratings?: boolean } = {};
      if (b.translate !== undefined) comm.translate = b.translate;
      if (b.ratings !== undefined) comm.ratings = b.ratings;
      const w = await updateUiState({ comm });
      if (!w.ok) return fail("rate_limited");
    }
    return ok({ ok: true as const }, ["people"]);
  });
}
