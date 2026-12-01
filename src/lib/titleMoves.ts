import "server-only";
import { createServiceClient } from "@/lib/supabase/service";
import { imdbToTmdb, titleCandidates, titleMakers, titleProbe } from "@/lib/tmdb";
import { makerMatches, pickMoveCandidates, type MoveCandidate } from "@/core/titleMoves";

/**
 * ====== عملٌ حذفه TMDB أو دمجه برقمٍ جديد — T675 (أحمد ١ ديسمبر ٢٠٢٦: «نفذ مع مراجعة من وكيل خارجي») ======
 *
 * البلاغ: «خروج آمن» في «للمشاهدة» يفتح ثمّ «غير موجود» — TMDB صار يردّ 404 على رقمه. والطلب: **لا رسالةَ ولا فشلَ ولا بطء.**
 * فحين يقول TMDB «غير موجود» عن عملٍ نعرفه:
 * ١) نجد رقمَه الجديد: رقمُ IMDb المحفوظ عندنا (`imdb_ratings`) ⇢ `/find`؛ وإلّا الاسمُ والسنةُ واللغةُ ثمّ الصانعُ معاً
 *    (`core/titleMoves.ts` — مرشّحٌ واحدٌ أو لا شيء). والهدفُ يُتحقَّق أنّه حيٌّ قبل أيِّ نقل.
 * ٢) ننقل إليه صفوفَ الأعضاء كلَّها (`move_title`، الهجرة 286) ونحفظ الربطَ في `title_moves`.
 * ٣) من يفتح الرقمَ القديم بعدها يُعطى صفحةَ الجديد مباشرةً (`movedTo` — قراءةٌ واحدةٌ مفهرسة، ولا تحدث إلّا بعد 404).
 * يجري في المرور اليوميّ على الأعمال (`runNewsSlice`) فيُصلَح غالباً قبل أن يفتحه أحد، وفي الفتح إن سبقه العضو.
 *
 * 🔒 لا يكتب إلّا لعملٍ **نعرفه** (في مكتبةٍ أو تقييمٍ أو كتالوجنا): رقمٌ عشوائيٌّ من زائرٍ لا يُكلّف بحثاً ولا صفّاً.
 * ⏳ ما لم نجد له بديلاً يُعاد بعد أسبوع (`RETRY_MS`) لا مع كلِّ فتح — فلا يتكرّر البحثُ على TMDB.
 * 🧯 كلُّ عطلٍ هنا (جدولٌ لم يُنشأ بعد، شبكة) يعيد `null` بصمت: الصفحةُ تُبنى ممّا عندنا كما يقرّر المسار. **وعطلُ TMDB لا يُكتب
 *    «لا بديل»** (يُرمى من دوالّه فلا يُختم الصفّ) — فلا يُحبس عملٌ أسبوعاً بسبب دقيقة انقطاع (مراجعةُ T675).
 * 🔀 **التحويلُ لا يكون إلّا لنقلٍ تمّ** (`moved` بلا خطأ): نقلٌ تعثّر يُبقي صفوفَ العضو على الرقم القديم، فتحويلُه إلى الجديد يريه
 *    عملاً لا يتابعه ولا قيّمه. حتى يتمّ النقلُ تُبنى الصفحةُ من الرقم القديم بحالته (مراجعةُ T675).
 */

type Kind = "movie" | "tv";
const RETRY_MS = 7 * 24 * 3600_000;
/** إعادةُ نقلٍ تعثّر أو صفوفٍ وصلت الرقمَ القديم بعده — ساعةٌ بين محاولتين */
const MOVE_RETRY_MS = 3600_000;
const inFlight = new Map<string, Promise<number | null>>();

/** ربطٌ مؤكَّدٌ سابق — `null` إن لم يكن */
export async function movedTo(kind: Kind, oldId: number): Promise<number | null> {
  try {
    const db = await createServiceClient();
    const { data } = await db
      .from("title_moves")
      .select("new_id, moved")
      .eq("media_type", kind)
      .eq("old_id", oldId)
      .not("new_id", "is", null)
      .maybeSingle();
    const row = data as { new_id?: number | null; moved?: Record<string, unknown> | null } | null;
    if (!row?.moved || "error" in row.moved) return null;
    const id = row.new_id;
    return Number.isInteger(id) && (id as number) > 0 ? (id as number) : null;
  } catch {
    return null;
  }
}

/** يجد الرقمَ الجديد وينقل إليه، مرّةً واحدةً لكلِّ عملٍ في الوقت نفسِه */
export function resolveMoved(kind: Kind, oldId: number): Promise<number | null> {
  const k = `${kind}:${oldId}`;
  const busy = inFlight.get(k);
  if (busy) return busy;
  const run = resolve(kind, oldId)
    .catch((e: unknown) => {
      console.warn(`[titleMoves] ${k} ${e instanceof Error ? e.message : String(e)}`);
      return null;
    })
    .finally(() => inFlight.delete(k));
  inFlight.set(k, run);
  return run;
}

async function resolve(kind: Kind, oldId: number): Promise<number | null> {
  if (!Number.isInteger(oldId) || oldId <= 0) return null;
  const db = await createServiceClient();

  /* عملٌ نعرفه؟ في مكتبةٍ أو تقييم (فهرسان على الرقم) — وإلّا لا بحثَ ولا كتابة: رقمٌ عشوائيٌّ لا يكلّف شيئاً */
  const [inLib, inRated] = await Promise.all([
    db.from("follows").select("title").eq("media_type", kind).eq("tmdb_id", oldId).not("title", "is", null).limit(3),
    db.from("ratings").select("title").eq("media_type", kind).eq("tmdb_id", oldId).not("title", "is", null).limit(3),
  ]);
  if (inLib.error || inRated.error) return null;
  const names = [
    ...new Set(
      [...(inLib.data ?? []), ...(inRated.data ?? [])]
        .map((r) => (r as { title?: string | null }).title?.trim() ?? "")
        .filter(Boolean),
    ),
  ].slice(0, 3);
  if (!names.length) return null;

  const { data: prev, error: prevErr } = await db
    .from("title_moves")
    .select("new_id, tried_at, moved")
    .eq("media_type", kind)
    .eq("old_id", oldId)
    .maybeSingle();
  if (prevErr) return null; // الجدولُ لم يُنشأ بعد — لا شيءَ نفعله
  const row = prev as { new_id: number | null; tried_at: string; moved: Record<string, unknown> | null } | null;
  if (row?.new_id) {
    /* ربطٌ قائمٌ وما زالت صفوفٌ على الرقم القديم (وصلنا هنا لأنّ مكتبةً أو تقييماً يحمله): نقلٌ تعثّر، أو كتابةٌ وصلت بعده (هاتفٌ بلا
       التحديث، أو صفحةٌ مؤقّتةٌ قبل تمام النقل). الدالّةُ مُعادةُ التشغيل فتُعاد — **مرّةً في الساعة على الأكثر** (`tried_at` يُختم
       في الحالين) فلا يتكرّر نقلٌ ثقيلٌ مع كلِّ فتح. والتحويلُ لا يكون إلّا لنقلٍ تمّ (مراجعةُ T675) */
    const clean = !!row.moved && !("error" in row.moved);
    if (Date.now() - new Date(row.tried_at).getTime() < MOVE_RETRY_MS) return clean ? row.new_id : null;
    const { data: again } = await db.rpc("move_title", { p_kind: kind, p_old: oldId, p_new: row.new_id, p_how: "imdb" });
    return (again as { ok?: boolean } | null)?.ok ? row.new_id : clean ? row.new_id : null;
  }
  if (row && Date.now() - new Date(row.tried_at).getTime() < RETRY_MS) return null;

  const [imdbQ, metaQ] = await Promise.all([
    db.from("imdb_ratings").select("imdb_id").eq("media_type", kind).eq("tmdb_id", oldId).maybeSingle(),
    db.from("title_meta").select("release_year, original_language, director").eq("media_type", kind).eq("tmdb_id", oldId).maybeSingle(),
  ]);
  const imdb = (imdbQ.data as { imdb_id?: string | null } | null)?.imdb_id ?? null;
  const meta = metaQ.data as { release_year: number | null; original_language: string | null; director: string | null } | null;

  /* «لم نجد» يُختم فلا يُعاد قبل أسبوع — ولا يُختم صفٌّ فيه ربطٌ مؤكَّد (`ignoreDuplicates` حين لا صفّ، و`new_id is null` حين يوجد) */
  const stampNone = async () => {
    const at = new Date().toISOString();
    if (row) await db.from("title_moves").update({ tried_at: at }).eq("media_type", kind).eq("old_id", oldId).is("new_id", null);
    else
      await db
        .from("title_moves")
        .upsert({ media_type: kind, old_id: oldId, new_id: null, how: "none", tried_at: at }, { onConflict: "media_type,old_id", ignoreDuplicates: true });
  };

  /* ما يلي يرمي عند عطل TMDB (لا «لم نجد») فيخرج بلا ختم */
  let target: number | null = null;
  let how: "imdb" | "search" = "imdb";

  if (imdb) {
    const id = await imdbToTmdb(imdb, kind);
    if (id && id !== oldId) {
      const probe = await titleProbe(kind, id);
      /* إدخالاتُ TMDB المحذوفة كثيراً ما تحمل رقمَ IMDb خاطئاً: السنةُ المحفوظة (±١) حارسٌ رخيص قبل نقل مكتبة (مراجعةُ T675) */
      const yearOk = !meta?.release_year || !probe?.year || Math.abs(probe.year - meta.release_year) <= 1;
      if (probe && yearOk) target = id;
    }
  }
  if (!target && meta?.release_year) {
    const found: MoveCandidate[] = [];
    for (const n of names) found.push(...(await titleCandidates(kind, n, meta.release_year)));
    const picks = pickMoveCandidates(found, { names, year: meta.release_year, lang: meta.original_language }, oldId);
    if (picks.length === 1 && makerMatches(meta.director, await titleMakers(kind, picks[0].id)) && (await titleProbe(kind, picks[0].id))) {
      target = picks[0].id;
      how = "search";
    }
  }

  if (!target) {
    await stampNone();
    return null;
  }

  const { data: res, error } = await db.rpc("move_title", { p_kind: kind, p_old: oldId, p_new: target, p_how: how });
  if (error) {
    /* النداءُ نفسُه تعثّر (مهلة) — ربما تمّ وربما لا: ختمٌ لا يمسّ ربطاً إن وُجد، والتحويلُ ينتظر قراءةً تؤكّده */
    await stampNone();
    return null;
  }
  const r = res as { ok?: boolean; error?: string } | null;
  if (r?.ok) return target;
  /* الهدفُ رقمٌ نُقل عنه — لا سلاسل: يُختم ويُعاد بعد أسبوع. وتعثّرُ النقل مكتوبٌ في صفّه ويُعاد في المرور التالي */
  if (r?.error === "target_moved") await stampNone();
  return null;
}

/**
 * 🆕 T675 — **ما نعرفه عن عملٍ لم نجد له بديلاً** ليُبنى منه رأسُ صفحته بدل «غير موجود»: الاسمُ والملصقُ كما حُفظا في مكتبات
 * الأعضاء، وتاريخُ الصدور من لقطة العمل اليوميّة. كتالوجٌ لا بياناتٌ شخصيّة (لا عضوَ يُسمّى). `null` = لا نعرفه ⇒ «غير موجود» كما كان.
 */
export async function storedTitle(
  kind: Kind,
  id: number,
): Promise<{ name: string; poster_path: string | null; date: string | null; status: string | null } | null> {
  try {
    const db = await createServiceClient();
    const [f, r, s] = await Promise.all([
      db.from("follows").select("title, poster_path").eq("media_type", kind).eq("tmdb_id", id).not("title", "is", null).limit(1).maybeSingle(),
      db.from("ratings").select("title").eq("media_type", kind).eq("tmdb_id", id).not("title", "is", null).limit(1).maybeSingle(),
      db.from("title_snapshots").select("release_date, status").eq("media_type", kind).eq("tmdb_id", id).maybeSingle(),
    ]);
    const fr = f.data as { title?: string | null; poster_path?: string | null } | null;
    const name = fr?.title?.trim() || (r.data as { title?: string | null } | null)?.title?.trim() || "";
    if (!name) return null;
    return {
      name,
      poster_path: fr?.poster_path ?? null,
      date: (s.data as { release_date?: string | null } | null)?.release_date ?? null,
      status: (s.data as { status?: string | null } | null)?.status ?? null,
    };
  } catch {
    return null;
  }
}
