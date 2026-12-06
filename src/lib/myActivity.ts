import { createClient } from "@/lib/supabase/server";
import { getUserId } from "@/lib/data";
import { asSource, type WatchSource } from "@/lib/watchSource";
import { reviewExcerpt } from "@/core/profileReviews";

/**
 * **نشاطُك أنت — أربعةُ مصادرَ في خيطٍ واحد** (D-537، تصميمُ أحمد).
 *
 * ================= ولماذا ملفٌّ لا دالّةٌ في `data.ts` =================
 *
 * `data.ts` يقارب المئة كيلوبايت، **وكلُّ تعديلٍ فيه يرفع الملفَّ كلَّه
 * ويخاطر بما لا علاقةَ له بالجولة** (سقفُ الرفع وقاعدةُ المقارنة
 * البايتيّة في `19`). **وهذه قراءةٌ واحدةٌ لسطحٍ واحد** — فبيتُها ملفُّها.
 *
 * ================= ولماذا لا دالّةَ SQL جديدة =================
 *
 * **`following_activity_v2` تجيب سؤالاً آخر**: «ماذا فعل من أتابعهم؟» —
 * **وهي مجمَّعةٌ ومرشَّحةٌ بمن تتابع**، فلا تصلح لسؤال «ماذا فعلتُ أنا؟».
 * **وأربعةُ استعلاماتٍ متوازيةٍ على جداولَ مفهرسةٍ بمالكها أرخصُ من
 * هجرةٍ ودالّةٍ تُصان** (القاعدة ١٠: لا هجرةَ بلا أثرٍ مثبت) — **والدمجُ
 * والفرزُ عملُ صفحةٍ لا عملُ قاعدة.**
 *
 * ⚠️ **والحارسُ RLS كما هو**، **وشرطُ المالك مكتوبٌ في الاستعلام أيضاً**
 * — دفاعٌ طبقتان لا واحدة (سابقةُ `getWatchHistory`).
 */

/** ما جرى — أربعةُ أفعالٍ لا أكثر */
export type ActivityKind = "watch" | "rate" | "review" | "list";

export interface ActivityRow {
  kind: ActivityKind;
  /** لحظةُ الفعل — ISO */
  at: string;
  mediaType: "tv" | "movie";
  tmdbId: number;
  /** ما نعرفه من الاسم والملصق وقتَ الكتابة — قد يغيب فتكمله الصفحة */
  title: string | null;
  posterPath: string | null;
  /** الحلقة — للمشاهدة التلفزيونيّة، ولمراجعة الحلقة (T790) */
  season?: number | null;
  episode?: number | null;
  /** التقييم من عشرة — للتقييم والرأي */
  rating?: number | null;
  /** اسمُ القائمة — للإضافة وحدَها */
  listName?: string | null;
  /** 🆕 D-1504 — مدّةُ المشاهدة بالدقائق (للمشاهدة وحدَها) — ساعاتُ «هذا الأسبوع» في سجلّ المشاهدة */
  runtime?: number | null;
  /** 🆕 D-1505 — من سجّل (`watchSource`) — `null` بيده أو قبل العمود */
  source?: WatchSource | null;
  /** 🆕 T525 — مقتطفُ المراجعة (`reviewExcerpt`) وعلامةُ الحرق — لصفِّ «راجع» وحدَه */
  review?: string | null;
  spoiler?: boolean;
}

interface EpReviewRow {
  show_tmdb_id: number;
  season_number: number;
  episode_number: number;
  rating: number | null;
  review: string | null;
  has_spoiler: boolean | null;
  images: unknown[] | null;
  updated_at: string;
}

interface EpRow {
  source?: string | null;
  show_tmdb_id: number;
  season_number: number | null;
  episode_number: number | null;
  watched_at: string;
  runtime: number | null;
}
interface MovieRow {
  source?: string | null;
  movie_tmdb_id: number;
  watched_at: string;
  runtime: number | null;
}
interface RateRow {
  tmdb_id: number;
  media_type: string;
  rating: number | null;
  review: string | null;
  has_spoiler?: boolean | null;
  title: string | null;
  poster_path: string | null;
  created_at: string;
  updated_at: string | null;
}
interface ItemRow {
  list_id: string;
  tmdb_id: number;
  media_type: string;
  title: string | null;
  poster_path: string | null;
  added_at: string;
}

/**
 * **آخرُ ما فعلتَه، مفروزاً بالزمن.**
 *
 * **والسقفُ لكلِّ مصدرٍ لا للمجموع**: من أشّر مئةَ حلقةٍ أمس **لا يبتلع
 * تقييماتِه** — **وسقفٌ واحدٌ على المجموع كان سيجعل الشاشةَ تعرض نوعاً
 * واحداً** ويظنّ القارئُ أنه لم يفعل غيره.
 */
export async function getMyActivity(perSource = 200, episodes = true): Promise<ActivityRow[]> {
  try {
    const supabase = await createClient();
    const uid = await getUserId();
    if (!uid) return [];

    /* **قوائمي أوّلاً**: `user_list_items` لا تحمل `user_id` — حارسُها
       قائمتُها. **فالمعرّفاتُ تُقرأ ثم تُسأل بها الصفوف**، ولا تُبنى
       علاقةٌ مضمّنة يصعب قراءةُ خطّتها. */
    const listRows = await supabase
      .from("user_lists")
      .select("id, name")
      .eq("user_id", uid);
    const listName = new Map<string, string>(
      ((listRows.data ?? []) as { id: string; name: string }[]).map((l) => [l.id, l.name]),
    );
    const listIds = [...listName.keys()];

    /* 🆕 D-1505 — **المصدرُ يُطلب ثمّ يُتخلّى عنه إن لم يوجد العمود**: الصفحةُ تُرفع قبل أن يُضاف (`watchSource`)، وسؤالٌ
       عن عمودٍ غائبٍ يُسقط الاستعلامَ كلَّه — فيفرغ السجلّ. المحاولةُ الثانيةُ بلا العمود تكلّف نداءً واحداً حتى يُضاف. */
    const watchRows = async (table: "watched_episodes" | "watched_movies", cols: string) => {
      const ask = (c: string) => supabase.from(table).select(c).eq("user_id", uid).order("watched_at", { ascending: false }).limit(perSource);
      const first = await ask(`${cols}, source`);
      return first.error ? ask(cols) : first;
    };
    const [eps, movies, rates, items, epReviews] = await Promise.all([
      watchRows("watched_episodes", "show_tmdb_id, season_number, episode_number, watched_at, runtime"),
      watchRows("watched_movies", "movie_tmdb_id, watched_at, runtime"),
      supabase
        .from("ratings")
        .select("tmdb_id, media_type, rating, review, has_spoiler, title, poster_path, created_at, updated_at")
        .eq("user_id", uid)
        .order("updated_at", { ascending: false })
        .limit(perSource),
      listIds.length
        ? supabase
            .from("user_list_items")
            .select("list_id, tmdb_id, media_type, title, poster_path, added_at")
            .in("list_id", listIds)
            .order("added_at", { ascending: false })
            .limit(perSource)
        : Promise.resolve({ data: [] as ItemRow[] }),
      /* 🆕 T790 — **مراجعاتُ الحلقات** (أحمد ٦ ديسمبر «١أ»: «مراجعة الحلقة تظهر … في سجل المراجعات»): صفوفُ صاحبها وحدَه
         (سياسةُ «own episode ratings»)، ويُرشَّح ما فيه نصٌّ أو صورٌ في الشيفرة — النجمةُ المجرّدةُ للحلقة لا تُغرق السجلّ */
      /* ⚠️ النجومُ المجرّدةُ (التقييمُ السريع) أكثرُ بكثيرٍ من المراجعات، والترشيحُ في الشيفرة — فالسقفُ هنا خمسةُ أضعافٍ كي لا
         تدفع مراجعةً أقدمَ خارجَ السجلّ (مراجعةُ T790). والصفوفُ صغيرة */
      episodes
        ? supabase
            .from("episode_ratings")
            .select("show_tmdb_id, season_number, episode_number, rating, review, has_spoiler, images, updated_at")
            .eq("user_id", uid)
            .order("updated_at", { ascending: false })
            .limit(perSource * 5)
        : Promise.resolve({ data: [] as EpReviewRow[] }),
    ]);

    const out: ActivityRow[] = [];

    for (const e of (eps.data ?? []) as unknown as EpRow[]) {
      out.push({
        kind: "watch",
        at: e.watched_at,
        mediaType: "tv",
        tmdbId: e.show_tmdb_id,
        title: null,
        posterPath: null,
        season: e.season_number,
        episode: e.episode_number,
        runtime: e.runtime,
        source: asSource(e.source),
      });
    }

    for (const m of (movies.data ?? []) as unknown as MovieRow[]) {
      out.push({
        kind: "watch",
        at: m.watched_at,
        mediaType: "movie",
        tmdbId: m.movie_tmdb_id,
        title: null,
        posterPath: null,
        runtime: m.runtime,
        source: asSource(m.source),
      });
    }

    /* 🔑 **صفٌّ واحدٌ لا صفّان**: الجدولُ يخزّن التقييمَ والرأيَ معاً،
       **وسطران بالطابع الزمنيّ نفسِه يُقرآن تكراراً لا فعلين.**
       **فمن كتب رأياً فهو «راجَع»، ومن اكتفى بالنجمة فهو «قيّم»** —
       **والرقاقتان تريان الصفَّ نفسَه من بابين** (رأيٌ له نجمةٌ يظهر
       تحت «تقييمات» أيضاً، وهو صادق). */
    for (const r of (rates.data ?? []) as RateRow[]) {
      const hasReview = !!r.review?.trim();
      if (!hasReview && !r.rating) continue;
      out.push({
        kind: hasReview ? "review" : "rate",
        /* **آخرُ لمسةٍ لا أوّلُها**: من عدّل تقييمَه اليوم فعل شيئاً
           اليوم — **والصفُّ يقول متى صار على ما هو عليه.** */
        at: r.updated_at ?? r.created_at,
        mediaType: r.media_type === "tv" ? "tv" : "movie",
        tmdbId: r.tmdb_id,
        title: r.title,
        posterPath: r.poster_path,
        rating: r.rating,
        /* 🆕 T525 — نصُّ «راجَع» يُرى تحت صفِّه («٣أ»)؛ مقتطفٌ لا النصُّ كلُّه، والضغطُ يفتح المراجعة */
        ...(hasReview ? { review: reviewExcerpt(r.review), spoiler: !!r.has_spoiler } : {}),
      });
    }

    /* 🆕 T790 — صفُّ «راجَع» لكلِّ حلقة: موسمُها وحلقتُها في قرص الصفّ، والضغطُ يفتح صفحتَها (التطبيق) أو المسلسلَ (الويب) */
    for (const r of (epReviews.data ?? []) as EpReviewRow[]) {
      const text = r.review?.trim() ?? "";
      const pics = Array.isArray(r.images) ? r.images.length : 0;
      if (!text && !pics) continue;
      out.push({
        kind: "review",
        at: r.updated_at,
        mediaType: "tv",
        tmdbId: r.show_tmdb_id,
        title: null,
        posterPath: null,
        season: r.season_number,
        episode: r.episode_number,
        rating: r.rating,
        review: text ? reviewExcerpt(text) : null,
        spoiler: !!r.has_spoiler,
      });
    }

    for (const it of (items.data ?? []) as ItemRow[]) {
      out.push({
        kind: "list",
        at: it.added_at,
        mediaType: it.media_type === "tv" ? "tv" : "movie",
        tmdbId: it.tmdb_id,
        title: it.title,
        posterPath: it.poster_path,
        listName: listName.get(it.list_id) ?? null,
      });
    }

    out.sort((a, b) => b.at.localeCompare(a.at));
    return out;
  } catch {
    /* **وسقوطُها شاشةٌ فارغةٌ لا شاشةُ خطأ** (سابقةُ `getLibState`) */
    return [];
  }
}


/**
 * 🆕 **نشاطُ صاحبِ ملفٍّ أزوره** (D-586، طلبُ أحمد: «الاكتيفتي حطّ فيه
 * كامل الاكتيفتي، نفس طريقة العرض الي بالمكتبة») — **سدادُ الدَّين
 * المعلَن في D-438 §12.**
 *
 * **القارئُ دالّةُ definer واحدة** (`profile_activity`، الهجرة ١٣٠)
 * **محروسةٌ بـ`can_view_profile`** — أربعةُ استعلامات `getMyActivity`
 * تقرأ جداولَ «صفوفِ صاحبها وحدَه» **فتصلح لصاحبها ولا تصلح لملفِّ
 * غيره.** والشكلُ `ActivityRow` نفسُه **فتلبسه شاشةُ `/activity` كما
 * هي.**
 *
 * ⚠️ **وما يخرج للزائر أضيقُ مما يخرج لصاحبه بحكم الدالّة لا الشيفرة**:
 * التقييماتُ غيرُ المحجوبة وحدَها، **وإضافاتُ القوائم المعلنةِ وحدَها**
 * — إضافةٌ لقائمةٍ خاصّةٍ سرُّ صاحبها.
 */
export async function getProfileActivity(userId: string): Promise<ActivityRow[]> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("profile_activity", { p_user: userId });
    if (error || !data) return [];
    type Row = {
      kind: string;
      happened_at: string;
      media_type: string;
      tmdb_id: number;
      season: number | null;
      episode: number | null;
      rating: number | null;
      has_review: boolean;
      title: string | null;
      poster_path: string | null;
      list_name: string | null;
    };
    return (data as Row[]).map((r) => ({
      kind: (["watch", "rate", "review", "list"].includes(r.kind)
        ? r.kind
        : "watch") as ActivityKind,
      at: r.happened_at,
      mediaType: r.media_type === "tv" ? "tv" : "movie",
      tmdbId: r.tmdb_id,
      title: r.title,
      posterPath: r.poster_path,
      season: r.season,
      episode: r.episode,
      rating: r.rating,
      listName: r.list_name,
    }));
  } catch {
    /* **وسقوطُها شاشةٌ فارغةٌ لا شاشةُ خطأ** — عُرفُ الملفّ نفسُه */
    return [];
  }
}
