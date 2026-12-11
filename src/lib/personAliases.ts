import "server-only";
import { after } from "next/server";
import { cache } from "@/lib/requestCache";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { personNorm } from "@/core/personNorm";

/**
 * ====== 🆕 T929 — أسماءُ الأشخاص البديلة (الهجرة ٣٢٩) ======
 *
 * ثلاثةُ أبواب لجدولٍ واحد:
 *  - `searchPersonAliases`: البحثُ بالاسم العربيّ («جوني ديب»)، وبالإنجليزيّ حين يخطئه TMDB («johnny deep»).
 *  - `arabicLabels`: الاسمُ العربيُّ لعدّة فنانين في نداءٍ واحد — صفُّ الفنانين في البحث يكتب «جوني ديب · Johnny Depp».
 *  - `rememberAka`: ما في `also_known_as` من TMDB يُحفظ حين تُفتح صفحةُ الشخص، فيُوجد بعدها بالاسم نفسِه.
 *
 * والفشلُ صامتٌ في الثلاثة: جدولٌ لم يُنشأ بعد (الهجرةُ لم تُشغَّل) أو نداءٌ فشل ⇒ البحثُ كما كان قبلها حرفاً.
 */

export type AliasHit = { tmdb_id: number; name: string; locale: "ar" | "en"; score: number; rank: number };

/** الدرجةُ التي يُعدّ بها المكتوبُ اسمَ الشخص نفسَه مع خطأٍ يسير — ما دونها «يشبهه» فقط (تجربةُ preview: «جوني دب» ٠٫٥٥ · «johnny deep» ٠٫٦) */
export const ALIAS_SAME = 0.5;

export async function searchPersonAliases(query: string, limit = 8): Promise<AliasHit[]> {
  /* القاعدةُ تطبّع بنفسها (`person_norm`)؛ والشرطُ هنا يوفّر نداءً لا يجد شيئاً */
  const q = query.trim();
  if (personNorm(q).length < 2) return [];
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("search_person_aliases", { q, lim: limit });
    if (error || !Array.isArray(data)) return [];
    return (data as AliasHit[]).map((r) => ({ ...r, score: Number(r.score) || 0, rank: Number(r.rank) || 0 }));
  } catch {
    return [];
  }
}

/**
 * الاسمُ العربيُّ الأساسيُّ لكلِّ فنانٍ له اسمٌ في الجدول — خريطةٌ بالمعرّف. نداءٌ واحدٌ لمجموعةٍ كاملة (D-205)، والمفتاحُ نصٌّ مرتَّب
 * كي يُعاد استعمالُ النتيجة داخل الطلب الواحد (`cache` يقارن الوسائطَ بالمرجع).
 */
const labelsFor = cache(async (key: string): Promise<Map<number, string>> => {
  const ids = key.split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0);
  const out = new Map<number, string>();
  if (!ids.length) return out;
  try {
    const supabase = await createClient();
    const { data } = await supabase
      .from("person_aliases")
      .select("tmdb_id, name, rank, source")
      .eq("locale", "ar")
      .eq("is_label", true)
      .in("tmdb_id", ids)
      .limit(ids.length * 3);
    /* اسمُ ويكي‑بيانات يتقدّم ما أُخذ من TMDB: الأوّلُ يحرّره من يكتب الموسوعة، والثاني قد يكون كتابةً مصريّةً لاسمٍ واحد */
    const rows = ((data ?? []) as { tmdb_id: number; name: string; source: string }[]).sort((a, b) => (a.source === "wikidata" ? 0 : 1) - (b.source === "wikidata" ? 0 : 1));
    for (const r of rows) if (!out.has(r.tmdb_id)) out.set(r.tmdb_id, r.name);
  } catch {
    /* لا أسماء ⇒ يبقى اسمُ TMDB */
  }
  return out;
});

export async function arabicLabels(ids: number[]): Promise<Map<number, string>> {
  const key = [...new Set(ids.filter((n) => Number.isInteger(n) && n > 0))].sort((a, b) => a - b).join(",");
  return key ? labelsFor(key) : new Map();
}

const ARABIC = /[؀-ۿ]/;
/** حروفٌ فارسيّةٌ أو أرديّة — `also_known_as` يجمع كلَّ اللغات، والاسمُ الفارسيُّ ليس ما يكتبه القارئُ العربيّ (`historyShare.ts`) */
const NOT_ARABIC = /[پچژگکیۀ]/;
/** ما حُفظ في هذه النسخة من الخادم — لا يُكتب الشخصُ نفسُه مع كلِّ فتحٍ لصفحته */
const remembered = new Set<number>();

/**
 * يحفظ الأسماءَ العربيّةَ من `also_known_as` (وأوّلُها يصير اسمَه الأساسيّ إن لم يكن له اسمٌ من ويكي‑بيانات). يُنادى بلا انتظار.
 * يكتب بمفتاح الخدمة وحدَه (الجدولُ بلا سياسة كتابة)؛ وإن غاب المفتاحُ رفض RLS الكتابةَ بصمت.
 */
export async function rememberAka(tmdbId: number, names: readonly string[] | null | undefined): Promise<void> {
  if (!Number.isInteger(tmdbId) || tmdbId <= 0 || remembered.has(tmdbId)) return;
  const seen = new Set<string>();
  /* `norm` تحسبه القاعدة (عمودٌ مولَّد بـ`person_norm`)؛ هنا للتمييز بين الأسماء وحدَه */
  const rows: { tmdb_id: number; locale: "ar"; name: string; source: "tmdb"; is_label: boolean }[] = [];
  for (const raw of names ?? []) {
    const name = raw.trim();
    if (!name || name.length > 60 || !ARABIC.test(name) || NOT_ARABIC.test(name)) continue;
    const norm = personNorm(name);
    if (!norm || seen.has(norm)) continue;
    seen.add(norm);
    rows.push({ tmdb_id: tmdbId, locale: "ar", name, source: "tmdb", is_label: false });
    if (rows.length >= 6) break;
  }
  if (!rows.length) return;
  try {
    /* بعد الردّ لا جلسةَ ولا كوكي (`after`) — فالسؤالُ عن الاسم الأساسيّ بعميل الخدمة نفسِه لا بعميل الجلسة (المراجعةُ المستقلّة) */
    const supabase = await createServiceClient();
    const { data: has, error: readErr } = await supabase.from("person_aliases").select("tmdb_id").eq("tmdb_id", tmdbId).eq("locale", "ar").eq("is_label", true).limit(1);
    if (readErr) return;
    if (!has?.length) rows[0].is_label = true;
    /* الموجودُ يبقى كما هو (اسمُ ويكي‑بيانات لا يُستبدل بنسخة TMDB) */
    const { error } = await supabase.from("person_aliases").upsert(rows, { onConflict: "tmdb_id,locale,norm", ignoreDuplicates: true });
    /* يُذكر بعد النجاح وحدَه: كتابةٌ فشلت (جدولٌ لم يُنشأ بعد) تُعاد في الفتحة التالية */
    if (!error) {
      if (remembered.size > 5000) remembered.clear();
      remembered.add(tmdbId);
    }
  } catch {
    /* صامت */
  }
}

/** بعد الردّ (`after`) — الصفحةُ لا تنتظر كتابةً لا تعنيها؛ وخارجَ طلبٍ (اختبار) تجري مباشرةً */
export function rememberAkaLater(tmdbId: number, names: readonly string[] | null | undefined): void {
  if (!names?.length) return;
  try {
    after(() => rememberAka(tmdbId, names));
  } catch {
    void rememberAka(tmdbId, names);
  }
}
