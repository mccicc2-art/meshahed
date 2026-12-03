import type { NextRequest } from "next/server";
import { suggestPeople } from "@/lib/actions";
import { handle, requireUser } from "@/lib/v1";
import { myLibraryKeys, peopleBetween } from "@/lib/welcomeServer";
import { ok } from "@/core/contracts/result";
import { isPlus, isPartner, isVerified, isFounder, hasGoldBadge } from "@/core/plan";
import type { WelcomePeopleBody, WelcomePeoplePayload } from "@/core/contracts/welcome";

/**
 * `POST /api/v1/welcome/people` — «أشخاص قد ترغب بمتابعتهم» (D-1347). البذرةُ من الشاشة لأنّ المتابعاتِ لم
 * تُكتب بعد (كلُّ شيءٍ يُكتب في آخر خطوة — D-126)؛ التصفيةُ كلُّها في `people_to_follow` (`_v2` منذ T731). الشاراتُ تُحسب هنا
 * (`core/plan`) فلا تحمل الشاشةُ قاعدةَ الخطّة.
 */
const WANT = 6;

export async function POST(req: NextRequest) {
  return handle<WelcomePeoplePayload>(
    async () => {
      const auth = await requireUser();
      if (!auth.ok) return auth;
      const body = (await req.json().catch(() => null)) as WelcomePeopleBody | null;
      const seeds = Array.isArray(body?.seeds) ? body.seeds : [];
      /* 🆕 T731 — البذرةُ = ما اختاره في الصفحات (قد لا يكون كُتب بعد) ∪ مكتبتُه (المستورَدُ من «اربط منصّاتك» فيها وحدها).
         نسخةٌ أقدم لا ترسل `keys` فتبقى على الأرقام والدالّةِ الأولى */
      const lib = await myLibraryKeys();
      const picked = Array.isArray(body?.keys) ? body.keys.filter((k): k is string => typeof k === "string") : null;
      const keys = picked ? [...new Set([...picked, ...lib.keys])].slice(0, 60) : null;
      const rows = await suggestPeople(seeds, WANT, keys ?? undefined).catch(() => []);
      const between = await peopleBetween(
        rows.map((p) => p.id),
        new Set(keys ?? lib.keys),
        lib.genres,
      ).catch(() => new Map<string, { posters: string[]; match: number | null }>());
      return ok({
        people: rows.map((p) => ({
          id: p.id,
          nickname: p.nickname,
          username: p.username,
          avatar_url: p.avatar_url,
          shared: p.shared,
          followers: p.followers,
          partner: isPartner(p),
          plus: isPlus(p),
          founder: isFounder(p),
          verified: isVerified(p),
          /* 🆕 T336 — `getPeopleToFollow` يُلحق الرايةَ (`withIdentities`) — شارةُ الرئيسيّة نفسُها */
          gold: hasGoldBadge(p),
          /* 🆕 T731 — ملصقاتٌ ونسبةٌ من مكتبته العامّة: حسابٌ خاصٌّ يصل بلا شيءٍ منهما (الحارسُ في SQL) */
          sharedPosters: between.get(p.id)?.posters ?? [],
          match: between.get(p.id)?.match ?? null,
        })),
      });
    },
    { open: true },
  );
}
