import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getUser } from "@/lib/data";
import { allow, retryAfter } from "@/core/ratelimit";
import { getTvIn, getMovieIn, getCredits, isTmdbNotFound } from "@/lib/tmdb";

/** خمسةٌ وعشرون عملاً في الدفعة = خمسون نداءَ TMDB (تفاصيلُ + طاقمٌ لكلٍّ) */
export const maxDuration = 60;

/**
 * 🆕 **تعبئةُ بطاقة هويّة الأعمال** (D-700) — بابُ تشغيلٍ لا ميزة،
 * **ووصفةُ `/api/genres` (D-648) حرفاً**: القاعدةُ تجمع الأعمالَ
 * الفريدةَ الناقصة (`admin_titles_missing_meta` — الأكثرُ تكراراً
 * أوّلاً)، والحارسُ الحقيقيُّ في جسم `set_title_meta` (`am_admin()`)،
 * ومسجَّلٌ عاديٌّ يأخذ خطأً لا صفّاً.
 *
 * **والمكتوبُ صفٌّ واحدٌ للعمل يقرؤه الجميع** (`title_meta` — الهجرة
 * ١٥٠): سنةُ الإصدار واللغةُ الأصليّة وبلدانُ المنشأ والمخرجُ (أو صانعُ
 * المسلسل) وأوّلُ ثلاثةِ ممثلين — **حقائقُ كتالوجٍ تُغذّي بطاقةَ «ذوقك»
 * بلا نداء TMDB واحدٍ وقتَ العرض** (درسُ D-649).
 *
 * الاستعمال (من تبويبٍ مسجَّلٍ بحساب الإدارة):
 *   let r; do { r = await (await fetch('/api/title-meta?n=25')).json(); console.log(r); }
 *   while (r.titles > 0 && r.rows > 0);
 * ⚠️ **وشرطُ الخروج `rows` مع `titles`**: عملٌ حُذف من TMDB يفشل في
 * كلِّ دفعةٍ — وصفرُ صفوفٍ مكتوبةٍ نهايةٌ صادقة (نصُّ `/api/genres`).
 */
export async function GET(request: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "auth" }, { status: 401 });

  const key = `titlemeta:${user.id}`;
  if (!allow(key, 40, 60_000)) {
    return NextResponse.json(
      { error: "rate" },
      { status: 429, headers: { "Retry-After": String(retryAfter(key)) } },
    );
  }

  const url = new URL(request.url);
  const n = Math.max(1, Math.min(Number(url.searchParams.get("n") ?? 25) || 25, 50));

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_titles_missing_meta", { lim: n });
  if (error) return NextResponse.json({ error: error.message }, { status: 403 });

  const titles = (data ?? []) as { tmdb_id: number; media_type: string }[];
  if (!titles.length) return NextResponse.json({ titles: 0, rows: 0, failed: 0 });

  const rows: Record<string, unknown>[] = [];
  let failed = 0;
  let gone = 0;
  for (const it of titles) {
    try {
      const tv = it.media_type === "tv";
      /* 🆕 D-702 (حكمُه: «الأسماء خلها تظهر بالإنجلش»): الكتالوجُ يُكتب
         بالإنجليزيّة صراحةً — التعبئةُ الأولى جرت من جلسةٍ عربيّةٍ
         فخُزّن «جورج ر. ر. مارتن»، **ولغةُ الكتالوج قرارُ الكتالوج لا
         لغةُ من شغّل الدورة.** */
      const [d, credits] = await Promise.all([
        tv ? getTvIn(it.tmdb_id, "en-US") : getMovieIn(it.tmdb_id, "en-US"),
        getCredits(tv ? "tv" : "movie", it.tmdb_id, "en-US"),
      ]);
      const date = tv
        ? (d as { first_air_date?: string | null }).first_air_date
        : (d as { release_date?: string | null }).release_date;
      const year = date ? Number(String(date).slice(0, 4)) : null;
      /* **بلدُ المنشأ أوّلاً** (D-562: أحدثُ من بلدان الإنتاج) والإنتاجُ سدُّه */
      const countries =
        (d as { origin_country?: string[] }).origin_country?.filter(Boolean) ??
        (d as { production_countries?: { iso_3166_1: string }[] }).production_countries?.map(
          (c) => c.iso_3166_1,
        ) ??
        [];
      /* مخرجُ الفيلم من الطاقم — وصانعُ المسلسل من `created_by` (طاقمُ
         المسلسل في TMDB نادراً ما يحمل «Director» على مستوى العمل) */
      /* 🆕 **والوجهُ يُقرأ مع الاسم لا بعده** (D-718): مسارُ الصورة
         موجودٌ في الجواب نفسِه — **ونداءٌ ثانٍ لِما جاء في الأوّل
         ضريبةٌ بلا مقابل.** */
      const dirPerson = tv
        ? ((d as { created_by?: { name: string; profile_path?: string | null }[] })
            .created_by?.[0] ?? null)
        : (credits.crew.find((c) => c.job === "Director") ?? null);
      const cast = credits.cast.slice(0, 3);
      rows.push({
        media_type: it.media_type,
        tmdb_id: it.tmdb_id,
        release_year: Number.isFinite(year) && year ? year : null,
        original_language:
          (d as { original_language?: string }).original_language ?? null,
        origin_countries: countries.slice(0, 6),
        director: dirPerson?.name ?? null,
        director_profile: dirPerson?.profile_path ?? null,
        top_cast: cast.map((c) => c.name),
        /* **موازيةٌ بالترتيب** — و`null` لمن لا صورةَ له، **لأن حذفَها
           يُزحزح المحاذاةَ فيُلبَس وجهُ فلانٍ اسمَ غيره.** */
        cast_profiles: cast.map((c) => c.profile_path ?? null),
      });
    } catch (e) {
      /* عملٌ ميّتٌ في TMDB لا يوقف الدورةَ (D-063). 🆕 T698 — **و«لا يوجد» يُكتب صفّاً فارغاً** (كلُّ حقوله فارغة): الباحثُ
         يطلب الناقصَ بالأكثر تكراراً ثمّ بالرقم، فبقيت الأعمالُ الميّتةُ أوّلَ كلِّ دفعةٍ إلى الأبد وتوقّفت الدورةُ عند ألفٍ وأربعمئة
         عملٍ حيٍّ خلفها لا تصلها. الصفُّ الفارغُ «فُحص ولا شيء» — والخطأُ العابرُ (مهلةٌ أو حدٌّ) لا يُكتب فيُعاد */
      if (isTmdbNotFound(e)) {
        rows.push({ media_type: it.media_type, tmdb_id: it.tmdb_id, release_year: null, original_language: null, origin_countries: [], director: null, director_profile: null, top_cast: [], cast_profiles: [] });
        gone++;
      }
      failed++;
    }
  }

  let wrote = 0;
  if (rows.length) {
    const { data: w, error: werr } = await supabase.rpc("set_title_meta", {
      p_rows: rows,
    });
    if (werr) return NextResponse.json({ error: werr.message }, { status: 403 });
    wrote = Number(w ?? 0);
  }

  return NextResponse.json({ titles: titles.length, rows: wrote, failed, gone });
}
