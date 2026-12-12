import { positionLogLine } from "@/core/positionLog";
import { notifyLinkFailure } from "@/lib/push";
import type { NextRequest } from "next/server";
import { platformLinksOf, recordWatchPosition, watchPositionOf } from "@/lib/linkTokens";
import { createClient } from "@/lib/supabase/server";
import { altTitles, getMovie, getSeason, getSeasonIn, getTv, getWatchProviders, searchNameCandidates } from "@/lib/tmdb";
import { handle, requireUser, limited, fail } from "@/lib/v1";
import { ok, type Result } from "@/core/contracts/result";
import { parsePositionItems, POSITIONS_MAX, type PlatformPositionItem, type PlatformPositionsResult } from "@/core/contracts/deviceLinks";
import { isPlatformKind, type PlatformKind } from "@/core/deviceLinks";
import { normTitle } from "@/core/nameMatch";
import { contradicted, genericEpisodeName, pickMatch, runtimeSign, yearSign, type MatchEvidence } from "@/core/positionMatch";

/**
 * 🆕 T825 — `POST /api/v1/me/links/positions` — **«وقفت هنا» من المنصّات الستّ** (خالد ٧ ديسمبر «1أ 2ب 3ب» ثمّ «نفذ»؛ هجرة ٣٠٩).
 *
 * المنصّاتُ لا تقول دقيقةً بل نسبةً، ولا تقولها لحظةَ التوقّف بل مع المزامنة. فالتطبيقُ يرسل بعد كلِّ مزامنةٍ ناجحة ما تغيّر في
 * «بدأته ولم تكمله» (اسمٌ ونسبةٌ ووقتُ المشاهدة عند المنصّة، ومدّةُ العمل وسنتُه حين تعرفهما)، وهنا:
 * ١) **المنصّةُ مربوطةٌ وشغّالةٌ ومفتاحُ «إضافة مشاهداتي تلقائياً» غيرُ مطفأ** — من أطفأه قال «لا يدخل حسابي شيءٌ بلا سؤالي».
 * ٢) ما شوهد قبل «من الآن فقط» (`since_at`) لا يُقرأ، كما لا تدخل مشاهداتُه.
 * ٣) **أيُّ عملٍ هذا؟** — النظامُ القائمُ (الاسمُ المطابقُ ثمّ الأشهر) **ومعه أدلّةٌ تكمّله** (خالد: «خل النظام الحالي ونزيد عليه من
 *    الادله اللي تكمله»): مرشّحو الاسم الثلاثةُ الأوائل يُسأل عن كلٍّ منهم — في مكتبة العضو؟ في موسمه حلقةٌ بهذا الرقم وهذا الاسم؟
 *    مدّتُه وسنتُه كما تقول المنصّة؟ — وعند التعادل: معروضٌ على المنصّة نفسِها؟ الاسمُ من أسمائه البديلة؟ والحكمُ في
 *    `core/positionMatch.ts`: المناقَضُ يسقط ولو طابق اسمُه، وبلا دليلٍ يبقى اختيارُ النظام القائم، وغيرُ اختياره لا يفوز إلّا
 *    بدليلٍ قويّ. لا أحدَ يستحقّ ⇒ يُترك.
 * ٤) الموضعُ = النسبة × **مدّة العمل عند المنصّة** حين تُعرف، وإلّا مدّتُه في TMDB. بلا مدّةٍ يُترك — لا موضعَ يُخترع.
 * ٥) يُكتب **مقدَّراً وبوقت المنصّة** (`recordWatchPosition`): القاعدةُ ترفض ما هو أقدمُ مما عندها وما شوهد.
 * ٦) **التقديرُ لا يمسح**: ما قُدِّر دون دقيقتين أو فوق ٩٠٪ يُترك ولا يُنادى به — فرعا المسح في القاعدة لموضعٍ دقيقٍ من جهازٍ
 *    لا لنسبةٍ مضروبةٍ في مدّة (٥٪ من حلقةٍ قصيرة كانت ستمسح موضعَ Plex).
 * ٧) **`stale` (عمرُه مجهول)** يُكتب حيث لا موضعَ وحدَه، ولا يُقرأ لمن اختار «من الآن فقط»: Disney+ لا تقول متى شوهد.
 *    و**`floor`** (وقتُه وقتُ المزامنة، وهذه المزامنةُ التي قبلها) لا يغلب موضعاً دقيقاً كُتب بعدها.
 * ما تعذّر الآن (TMDB لم يُجب، الكتابةُ فشلت) يعود في `retry` فيعيده التطبيق؛ وما سواه حُسم فلا يُسأل عنه ثانيةً.
 * ⚖️ لا يدخل المكتبةَ شيءٌ ولا يُعلَّم شيء. والنداءُ لا يحمل من المنصّة إلّا ما يعرضه التطبيقُ لصاحبه في ورقة «بدأته ولم تكمله».
 */

/* بحثٌ وتفاصيلُ ثلاثة مرشّحين لكلِّ عمل: نداءٌ بعشرين عملاً جديداً قد يطول حين يبطؤ TMDB — والميزانيّةُ أدناه تردّ الباقي `retry` */
export const maxDuration = 60;
const BUDGET_MS = 25_000;

type Kind = "tv" | "movie";
type Candidate = { id: number; exact: boolean; year: number | null };
/** ما حُكم به: العملُ ومدّتُه في TMDB (ثوانٍ، أو `null`) */
type Hit = { kind: Kind; id: number; tmdbSeconds: number | null };

/** حدّا القاعدة نفسُهما (`record_watch_position`): دون دقيقتين «بدأ للتوّ»، و٩٠٪ فأكثر «انتهى» */
const MIN_SECONDS = 120;
const DONE_SHARE = 0.9;
/** كم مرشّحاً يُسأل عنه: لكلٍّ منهم تفاصيلُه وموسمُه — والثالثُ فما بعده نادراً ما يكون المقصود */
const CANDIDATES = 3;

/** اسمُ المنصّة كما تكتبه TMDB في «أين أشاهده» — بالاسم لا بالرقم: الأرقامُ تتعدّد للمنصّة الواحدة (باقاتٌ وقنوات) */
const PROVIDER_NAME: Record<PlatformKind, RegExp> = {
  netflix: /netflix/i,
  prime: /amazon|prime video/i,
  disney: /disney/i,
  crunchyroll: /crunchyroll/i,
  osn: /osn/i,
  shahid: /shahid/i,
  appletv: /apple tv/i,
};

/** حلقةٌ عُرضت آخرُ أخواتها خلال هذه المدّة قد لا تكون أُدرجت في TMDB بعد */
const NEW_EPISODE_DAYS = 45;

/**
 * ما يقوله TMDB عن مرشّحٍ واحدٍ لهذا العنصر: مدّتُه، وحلقتُه إن كان مسلسلاً. `sure`: المدّةُ مدّةُ هذا العمل نفسِه (الفيلم، أو
 * الحلقةُ بمدّتها) — لا «مدّةُ حلقات المسلسل المعتادة»، فتلك تصلح لحساب الموضع ولا تصلح دليلاً (حلقةٌ ختاميّةٌ بـ٧٥ دقيقةً في
 * مسلسلٍ معتادُه ٤٥ ليست عملاً آخر — المراجعةُ المستقلّة). `pending`: حلقتُه قد لا تكون أُدرجت بعد — لا يُحكم له ولا عليه الآن.
 * يرمي إن تعذّر TMDB.
 */
async function factsOf(kind: Kind, c: Candidate, it: PlatformPositionItem): Promise<{ seconds: number | null; sure: boolean; episode: MatchEvidence["episode"]; pending?: boolean }> {
  if (kind === "movie") {
    const m = (await getMovie(c.id)).runtime;
    return { seconds: m && m > 0 ? m * 60 : null, sure: true, episode: null };
  }
  const season = it.season ?? 0;
  /* موسمٌ ليس عند TMDB (٤٠٤) دليلٌ على المرشّح؛ وما سواه تعذّرٌ يُعاد — لا يُحسب «ليست فيه» لانقطاعٍ عابر */
  const own = await getSeason(c.id, season).catch((e: unknown) => {
    if (e instanceof Error && /failed: 404$/.test(e.message)) return null;
    throw e;
  });
  const ep = own?.episodes?.find((e) => e.episode_number === it.episode);
  if (!ep) {
    /* **الحلقةُ التالية لآخر ما أُدرج، وآخرُه عُرض قريباً**: حلقةُ اليوم لم تصل TMDB بعد — «معلَّق» لا «ليست فيه» (وإلّا حُسمت وضاع
       موضعُها). لهذا المرشّح وحدَه: مرشّحٌ آخر حلقتُه مدرجةٌ يُحكم له الآن (المراجعةُ المستقلّة: مسلسلٌ آخر بالاسم نفسِه كان يعلّق
       العملَ كلَّه). وإن لم يفز أحدٌ أُعيد العنصرُ في المزامنة التالية — حتى تُدرج، أو يمضي على أختها شهرٌ ونصف فتُحسم */
    const last = own?.episodes?.at(-1);
    const aired = last?.air_date ? Date.parse(last.air_date) : Number.NaN;
    if (last && it.episode === last.episode_number + 1 && Date.now() - aired < NEW_EPISODE_DAYS * 86_400_000) return { seconds: null, sure: false, episode: "no", pending: true };
    /* حلقةٌ ليست في موسمه: ترقيمُ المنصّة غيرُ ترقيمه، أو مسلسلٌ آخر — موضعُها كان سيُكتب على حلقةٍ أخرى */
    return { seconds: null, sure: false, episode: "no" };
  }
  /* اسمُ الحلقة دليلٌ حين ترسله المنصّة: Shahid وDisney+ تضعان اسمَ المسلسل مكانه، ونتفليكس تكتب «Episode 5» لما لا اسمَ له —
     لا هذا ولا ذاك اسمُ حلقة */
  const name = it.show && normTitle(it.name) !== normTitle(it.show) ? normTitle(it.name) : "";
  const want = name && !genericEpisodeName(name) ? name : "";
  let named = !!want && normTitle(ep.name) === want;
  if (want && !named) {
    const en = await getSeasonIn(c.id, season, "en-US").catch(() => null);
    named = normTitle(en?.episodes?.find((e) => e.episode_number === it.episode)?.name) === want;
  }
  if (ep.runtime && ep.runtime > 0) return { seconds: ep.runtime * 60, sure: true, episode: named ? "name" : "yes" };
  const usual = (await getTv(c.id)).episode_run_time?.[0] ?? 0;
  return { seconds: usual > 0 ? usual * 60 : null, sure: false, episode: named ? "name" : "yes" };
}

export async function POST(req: NextRequest) {
  return handle(async (): Promise<Result<PlatformPositionsResult>> => {
    const auth = await requireUser();
    if (!auth.ok) return auth;
    const uid = auth.user.id;
    /* مزامنةٌ كلَّ ساعتين لكلِّ منصّة، وستُّ منصّات: ستّةُ نداءاتٍ في الدقيقة فوق أيِّ استعمالٍ صادق */
    const lim = limited(`v1:link-positions:${uid}`, 6, 60_000);
    if (lim) return lim;
    let body: { platform?: unknown; items?: unknown };
    try {
      body = (await req.json()) as { platform?: unknown; items?: unknown };
    } catch {
      return fail("invalid_input");
    }
    const platform = body?.platform;
    if (!isPlatformKind(platform)) return fail("invalid_input");
    /* كلُّ عنصرٍ في موقعه (`null` لما لا يصحّ): `retry` يعود بمواقع ما أرسله التطبيقُ نفسِه */
    const items = Array.isArray(body.items) ? body.items.slice(0, POSITIONS_MAX).map((v) => parsePositionItems([v])[0] ?? null) : [];
    if (!items.some(Boolean)) return ok<PlatformPositionsResult>({ saved: 0 }, []);

    const link = (await platformLinksOf(uid)).find((r) => r.platform === platform);
    if (!link || link.stopped_at || link.auto_add === false) {
      /* 🆕 T839 — «لا يُحفظ لهذا العضو» سببٌ كغيره: ربطٌ موقوفٌ أو «اسألني» — يُكتب بعدد ما أُرسل */
      console.info(positionLogLine(platform, { off: items.filter(Boolean).length }));
      return ok<PlatformPositionsResult>({ saved: 0, off: true }, []);
    }
    const since = link.since_at ? Date.parse(link.since_at) : null;
    const db = await createClient();

    /* الاسمُ الواحد يُبحث مرّةً ويُسأل عن مكتبته مرّة: حلقاتُ مسلسلٍ واحدٍ في القائمة لا تسأل TMDB عنه مرّتين. `"retry"`: تعذّر الآن */
    const names = new Map<string, Promise<{ list: Candidate[]; mine: Set<number> } | "retry">>();
    const candidatesOf = (name: string, kind: Kind, year?: number) => {
      const key = `${kind}:${year ?? ""}:${name.toLowerCase()}`;
      let p = names.get(key);
      if (!p) {
        p = (async () => {
          let list: Candidate[];
          try {
            list = await searchNameCandidates(name, kind, CANDIDATES, year);
          } catch {
            return "retry" as const;
          }
          if (!list.length) return { list, mine: new Set<number>() };
          /* في مكتبته (RLS: صفوفُه وحدَه) — فشلُ القراءة «لا يُعرف» لا «ليس فيها»، والأدلّةُ الباقية تحكم */
          const { data } = await db.from("follows").select("tmdb_id").eq("user_id", uid).eq("media_type", kind).in("tmdb_id", list.map((c) => c.id));
          return { list, mine: new Set((data ?? []).map((r) => r.tmdb_id as number)) };
        })();
        names.set(key, p);
      }
      return p;
    };

    /** أيُّ عملٍ هذا؟ — `null`: لا مرشّحَ، أو كلُّهم مناقَضون */
    const matchOf = async (it: PlatformPositionItem): Promise<Hit | null | "retry"> => {
      const kind: Kind = it.show ? "tv" : "movie";
      const name = it.show ?? it.name;
      /* البحثُ بالسنة للفيلم وحدَه: سنةُ المسلسل عند المنصّة كانت تجلب مسلسلاً آخر بالاسم نفسِه عُرض في تلك السنة */
      const found = await candidatesOf(name, kind, kind === "movie" ? it.year : undefined);
      if (found === "retry") return "retry";
      if (!found.list.length) return null;
      let facts: Awaited<ReturnType<typeof factsOf>>[];
      try {
        facts = await Promise.all(found.list.map((c) => factsOf(kind, c, it)));
      } catch {
        return "retry";
      }
      const evidence: MatchEvidence[] = found.list.map((c, rank) => ({
        rank,
        exact: c.exact,
        inLibrary: found.mine.has(c.id),
        episode: facts[rank].episode,
        runtime: facts[rank].sure ? runtimeSign(it.runtime, facts[rank].seconds) : null,
        /* سنةُ المسلسل عند المنصّة لا يُوثق بها (OSN+: أقدمُ موسمٍ عندها): لا ترفع مرشّحاً غيرَ اختيار النظام */
        year: kind === "tv" && rank > 0 ? null : yearSign(it.year, c.year, kind),
        onPlatform: null,
        altName: null,
      }));
      /* أكثرُ من مرشّحٍ باقٍ ⇒ قرينتان أخريان تفصلان: العرضُ على المنصّة نفسِها، والأسماءُ البديلة. لمرشّحٍ وحيدٍ لا تغيّران شيئاً
         فلا تُطلبان. وتعذُّرهما «لا يُعرف» — قرينتان لا شرطان */
      const open = evidence.filter((e) => !contradicted(e));
      if (open.length > 1) {
        const want = normTitle(name);
        await Promise.all(
          open.map(async (e) => {
            const c = found.list[e.rank];
            const [prov, alts] = await Promise.all([getWatchProviders(kind, c.id).catch(() => null), altTitles(kind, c.id, 40).catch(() => [] as string[])]);
            if (prov) e.onPlatform = [...prov.options.flatrate, ...prov.options.free, ...prov.options.ads].some((p) => PROVIDER_NAME[platform].test(p.provider_name));
            e.altName = alts.some((t) => normTitle(t) === want);
          }),
        );
      }
      const i = pickMatch(evidence);
      if (i == null) return facts.some((f) => f.pending) ? "retry" : null;
      return { kind, id: found.list[i].id, tmdbSeconds: facts[i].seconds };
    };

    /* `"skip:<سبب>"`: حُسم بلا كتابة · `"retry"`: تعذّر الآن · وما سواهما جوابُ القاعدة. 🆕 T839 — السببُ يُكتب في السجلّ (`positionLogLine`):
       موضعٌ لم يظهر كان لا يُعرف أيُّ بابٍ من هذه ردَّه */
    const one = async (it: PlatformPositionItem | null): Promise<string> => {
      if (!it) return "skip:bad";
      if (it.share >= DONE_SHARE) return "skip:done";
      /* «من الآن فقط»: ما شوهد قبله لا يُقرأ — ولما وقتُه وقتُ المزامنة يُحكم بالمزامنة التي قبلها (قد يكون تحرّك قبل الربط) */
      if (since != null && (it.stale || Date.parse(it.floor ?? it.at) <= since)) return "skip:before";
      const hit = await matchOf(it);
      if (hit === "retry") return "retry";
      if (!hit) return "skip:nomatch";
      /* مدّةُ المنصّة أصدقُ لنسبتها (منها حُسبت النسبة)؛ ومدّةُ TMDB حين لا تقولها */
      const duration = it.runtime ?? hit.tmdbSeconds;
      if (!duration) return "skip:noduration";
      /* إلى الأسفل، ودون ٩٠٪ من المدّة حتماً: تقريبٌ إلى الأعلى كان يبلغ حدَّ «انتهى» في القاعدة فيمسح صفّاً (المراجعةُ المستقلّة) */
      const seconds = Math.min(Math.floor(it.share * duration), Math.ceil(DONE_SHARE * duration) - 1);
      if (seconds < MIN_SECONDS) return "skip:short";
      /* عمرُه مجهول: لا يغلب موضعاً عندنا — دقيقاً كان أو مقدَّراً من قراءةٍ سبقت */
      if (it.stale && (await watchPositionOf(uid, hit.kind, hit.id, it.season, it.episode))) return "skip:unknownage";
      /* وقتُه وقتُ المزامنة (`floor`: المزامنةُ التي قبلها): التوقّفُ وقع بينهما ولا يُعرف متى — فلا يغلب موضعاً **دقيقاً** كُتب
         بعد المزامنة السابقة (Disney+ الاثنين، ثمّ Plex الثلاثاء، ثمّ مزامنةُ الأربعاء: Plex هو الأحدث) */
      if (it.floor) {
        const had = await watchPositionOf(uid, hit.kind, hit.id, it.season, it.episode);
        if (had && !had.approx && Date.parse(had.at) > Date.parse(it.floor)) return "skip:exactnewer";
      }
      const wrote = await recordWatchPosition(uid, platform, hit.kind, hit.id, it.season, it.episode, { seconds, duration }, { at: it.at, approx: true });
      /* 🆕 T839 — القاعدةُ لم تُجب: يُعاد في المزامنة التالية كما كان (`retry` في الردّ)، ويُعدّ في السجلّ `error` لا `retry` عابرة */
      return wrote ?? "error";
    };

    let saved = 0;
    const retry: number[] = [];
    /* 🆕 T839 — عدُّ كلِّ جواب: سطرٌ واحدٌ لكلِّ نداءٍ في السجلّ، بلا عضوٍ ولا عمل */
    const tally: Record<string, number> = {};
    const count = (why: string, n = 1) => (tally[why] = (tally[why] ?? 0) + n);
    /* ثلاثةً ثلاثة: لكلِّ عملٍ بحثان وتفاصيلُ ثلاثة مرشّحين — عشرون معاً مئاتُ الطلبات إلى TMDB في لحظة */
    const started = Date.now();
    for (let i = 0; i < items.length; i += 3) {
      /* الميزانيّةُ نفدت: الباقي يُعاد في المزامنة التالية (وخبيئةُ TMDB تجعله أسرع) — لا نداءَ يُقطع فلا يُعرف ما كُتب منه */
      if (Date.now() - started > BUDGET_MS) {
        for (let j = i; j < items.length; j++) {
          if (!items[j]) continue;
          retry.push(j);
          count("budget");
        }
        break;
      }
      const out = await Promise.all(items.slice(i, i + 3).map(one));
      out.forEach((r, j) => {
        if (r === "saved") saved++;
        else if (r === "retry" || r === "error") retry.push(i + j);
        /* عنصرٌ لم يصحّ شكلُه (`null` في موقعه) ليس موضعاً رُدّ: لا يُعدّ */
        if (r !== "skip:bad") count(r.startsWith("skip:") ? r.slice(5) : r);
      });
    }
    /* الرئيسيّةُ تقرأ المواضعَ («تابِع المشاهدة») — تُجدَّد حين كُتب شيء وحدَه */
    /* 🆕 T842 — وصفحةُ العمل تعرض الموضعَ نفسَه (سطرُ «كمّل من…» وبطاقةُ الحلقة التالية) ⇒ `me:titles` معها */
    /* كتابةٌ لم تُجب عنها القاعدة ⇒ ينبّه المديرين مرّةً للنداء مهما تعدّدت فيه */
    if (tally.error) notifyLinkFailure({ what: platform, code: "position", hands: false }, { log: true, user: uid });
    console.info(positionLogLine(platform, tally));
    return ok<PlatformPositionsResult>({ saved, ...(retry.length ? { retry } : {}) }, saved ? ["home", "me:titles"] : []);
  });
}
