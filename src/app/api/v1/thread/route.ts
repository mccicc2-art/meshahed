import type { NextRequest } from "next/server";
import { getUserId } from "@/lib/data";
import { talkPayload, postPayload, reviewPayload, episodeReviewPayload } from "@/lib/threadCore";
import { handle, limited, fail, positiveInt, personasAware } from "@/lib/v1";
import { ok } from "@/core/contracts/result";
import type { ThreadPayload } from "@/core/contracts/thread";

/**
 * `GET /api/v1/thread?t=talk&kind=tv&id=1` · `?t=post&key=…` · `?t=review&kind=tv&id=1&user=<uuid>` —
 * شاشةُ «النقاش» الأصليّة (Phase 11-M · M3): رأسُ الباب وخيطُه من الدوالّ التي ترسم صفحاتِ الويب الثلاث
 * (`lib/threadCore.ts`). **الزائرُ يقرأ** كما يقرأ الويبَ بلا حساب (D-221)، والكتابةُ لصاحب الجلسة.
 */
export async function GET(req: NextRequest) {
  /* 🆕 PF-05 (وكيل الأداء ٨ ديسمبر: الخيطُ بلا رقمٍ من داخل الخادم، فلا يُعرف أين يذهب وقتُه) — **مراحلُ الطلب في `Server-Timing`**
     كما في الرئيسيّة (PF-01): `auth` الهويّة · `db` رأسُ الباب وخيطُه (أيّاً كان نوعُه — النوعُ في `t` من الرابط نفسِه). أسماءُ مراحلَ ومددٌ فقط */
  const t0 = performance.now();
  let last = t0;
  const laps: string[] = [];
  const lap = (stage: string) => {
    const now = performance.now();
    laps.push(`${stage};dur=${Math.round(now - last)}`);
    last = now;
  };
  const res = await handle<ThreadPayload>(async () => {
    const sp = req.nextUrl.searchParams;
    const uid = await getUserId();
    lap("auth");
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";
    const lim = limited(`v1:thread:${uid ?? ip}`, 90, 60_000);
    if (lim) return lim;
    const t = sp.get("t");
    const kind = sp.get("kind");
    const media = kind === "tv" || kind === "movie" ? kind : null;
    if (t === "talk") {
      /* 🆕 R58 — «النقاش العام»: `kind=general&id=0` شكلُه الوحيد */
      if (kind === "general" && sp.get("id") === "0") {
        const g = await talkPayload(0, "general");
        lap("db");
        return ok(g);
      }
      const id = positiveInt(sp.get("id"));
      if (!id || !media) return fail("invalid_input");
      const tp = await talkPayload(id, media, { personas: await personasAware() });
      lap("db");
      return ok(tp);
    }
    if (t === "post") {
      const key = (sp.get("key") ?? "").trim().slice(0, 120);
      if (!key) return fail("invalid_input");
      const p = await postPayload(key);
      lap("db");
      return p ? ok(p) : fail("not_found");
    }
    if (t === "review") {
      const id = positiveInt(sp.get("id"));
      const user = (sp.get("user") ?? "").trim();
      if (!id || !media || !/^[0-9a-f-]{36}$/i.test(user)) return fail("invalid_input");
      /* 🆕 T807 — `s` و`e` معاً: مراجعةُ حلقةٍ بخيطها (الهجرة ٣٠٤) لا مراجعةُ العمل */
      const s = sp.get("s");
      const e = sp.get("e");
      if (s !== null || e !== null) {
        const sn = Number(s);
        const en = Number(e);
        if (media !== "tv" || !Number.isInteger(sn) || sn < 0 || sn > 9999 || !Number.isInteger(en) || en < 0 || en > 9999) return fail("invalid_input");
        const ep = await episodeReviewPayload(id, sn, en, user);
        lap("db");
        return ep ? ok(ep) : fail("not_found");
      }
      const p = await reviewPayload(id, media, user, { personas: await personasAware() });
      lap("db");
      return p ? ok(p) : fail("not_found");
    }
    return fail("invalid_input");
  });
  /* الترويسةُ قياسٌ لا يُكسر به ردّ */
  try {
    res.headers.set("Server-Timing", [...laps, `total;dur=${Math.round(performance.now() - t0)}`].join(", "));
  } catch {}
  return res;
}
