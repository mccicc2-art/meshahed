import type { NextRequest } from "next/server";
import { getLocale } from "@/lib/locale";
import { getProfile, getProfileByUsername } from "@/lib/data";
import { handle, limited, requireUser, fail } from "@/lib/v1";
import { ok } from "@/core/contracts/result";
import { parseProfileHandle } from "@/core/contracts/profile";
import { sanitizeProfilePrefs } from "@/core/profilePrefs";
import { hasPerks } from "@/core/plan";
import { isPersonaId } from "@/core/personas";
import { asTimeZone } from "@/core/zone";
import { buildPeriodStats, getWatchWindowOf, statsRange } from "@/lib/periodStats";
import { createClient } from "@/lib/supabase/server";
import { runtimeMinutes } from "@/core/watchTime";
import { bulkGroups } from "@/core/watchBulk";
import { storyTitles } from "@/lib/historyShare";
import type { MemberHarvestPayload } from "@/core/contracts/report";

/**
 * `GET /api/v1/profile/{username}/harvest[?peek=1]` — 🆕 T747 **حصادُ الشهر الماضي لعضوٍ آخر** (أحمد ٣ ديسمبر: «ابغا اضغط على صوره
 * الشخص و أشوفه حصاد الشهر له و ليس صورته» · «١أ ٢أ ٣أ»).
 *
 * 🔒 **ثلاثةُ حرّاس**: الجلسةُ (الدالّةُ تشترط `auth.uid()`)، و**«الإحصائيات» ظاهرةٌ في ملفّه** (`statsLink` — من أخفى بابَ أرقامه لا
 * يُروى شهرُه)، و`can_view_profile` داخل `member_watch_window` (الهجرة ٢٩٨): الحسابُ الخاصّ لغير متابعيه يعود فارغاً فيُقال
 * «لا حصاد». وشخصيّاتُ AI لا تشاهد فلا حصادَ لها.
 * - **الشهرُ الماضي وحدَه** (الجاري لم يكتمل)، **وبعتبة حصادك نفسِها**: خمسُ ساعاتٍ وعملان (`harvestWorthy` في الجهاز).
 * - `peek=1` للحلقة حول الصورة: التوفّرُ وحدَه من سجلّ الشهر مباشرةً (`stats: null`) — أخفُّ نداء.
 * - المنطقةُ الزمنيّةُ منطقةُ القارئ: «نوفمبر» عنده هو ما يراه في حصاده.
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ username: string }> }) {
  return handle<MemberHarvestPayload>(async () => {
    const auth = await requireUser();
    if (!auth.ok) return auth;
    const lim = limited(`v1:member-harvest:${auth.user.id}`, 30, 60_000);
    if (lim) return lim;
    const { username } = await ctx.params;
    const h = parseProfileHandle(username);
    if (!h) return fail("invalid_input");
    const profile = await getProfileByUsername(h);
    if (!profile) return fail("not_found");
    const none: MemberHarvestPayload = { available: false };
    if (isPersonaId(profile.id)) return ok(none);
    const prefs = sanitizeProfilePrefs(profile.profile_prefs, hasPerks(profile));
    if (!prefs.statsLink) return ok(none);
    /* 🆕 T854 — حصادُه بثيمه (أحمد ٨ ديسمبر «احتاج الحصاد يكون بنفس لون الشخص»): ثيمُ ملفّه نفسُه (`profile_prefs.theme`، T690) */
    const theme = prefs.theme ?? null;

    /* الحظرُ في الاتّجاهين كصفحة الإحصائيات (المراجعةُ المستقلّة) — والدالّةُ تفحصه أيضاً لمن يناديها مباشرة */
    const sb = await createClient();
    if (auth.user.id !== profile.id) {
      const { data: blocked } = await sb.rpc("is_blocked", { a: auth.user.id, b: profile.id });
      if (blocked === true) return ok(none);
    }

    const [locale, me] = await Promise.all([getLocale(), getProfile().catch(() => null)]);
    const tz = asTimeZone(me?.timezone);
    const peek = req.nextUrl.searchParams.get("peek") === "1";
    if (peek) {
      /* الحلقةُ حول الصورة سؤالُ «هل له حصاد؟» وحدَه: الدقائقُ والأعمالُ من سجلّ الشهر مباشرةً — بلا مكتبته ولا بيانات أعماله
         (كلُّ زيارةٍ لملفٍّ تسأله، فيبقى خفيفاً). العتبةُ نفسُها، والقصّةُ تعيد الحسابَ كاملاً حين تُفتح */
      const r = statsRange("month", -1, locale, tz);
      const rows = await getWatchWindowOf(
        profile.id,
        new Date(r.from.getTime() - r.shift).toISOString(),
        new Date(r.to.getTime() + 86_400_000 - r.shift).toISOString(),
      );
      /* 🆕 T767 — الحلقةُ تسأل عن الحصاد كما تحسبه القصّة: بلا الحلقات المعلَّمة دفعةً واحدة — وإلّا وعدت الحلقةُ بحصادٍ تُغلقه القصّة */
      const bulk = new Set([...bulkGroups(rows.filter((x) => x.kind === "episode" && !x.source), (x) => x.tmdbId, (x) => x.watchedAt).values()].flat());
      const kept = rows.filter((x) => !bulk.has(x));
      const minutes = kept.reduce((n, x) => n + runtimeMinutes(x.kind, x.runtime), 0);
      const titles = new Set(kept.map((x) => `${x.kind}-${x.tmdbId}`)).size;
      if (minutes < 300 || titles < 2) return ok(none);
      return ok({ available: true, month: r.from.getUTCMonth(), person: { ...personOf(profile), theme }, stats: null, titles: null });
    }
    const s = await buildPeriodStats("month", -1, locale, tz, { id: profile.id }, { harvest: true });
    /* عتبةُ الحصاد نفسُها في الجهاز (`harvestWorthy`): شهرٌ خفيفٌ قصّةٌ حزينة */
    if (s.empty || s.minutes < 300 || s.titles < 2) return ok(none);
    const titles = await storyTitles("month", locale, tz, -1, profile.id, s).catch(() => null);
    return ok({
      available: true,
      month: s.range.from.getUTCMonth(),
      person: { ...personOf(profile), theme },
      stats: { ...s, range: { label: s.range.label, days: s.range.days, can_go_next: s.range.canGoNext } },
      titles,
    });
  });
}

function personOf(p: { nickname: string | null; username: string | null; avatar_url: string | null; hide_name?: boolean | null }) {
  return { nickname: p.nickname, username: p.username, avatar_url: p.avatar_url, hide_name: !!p.hide_name };
}
