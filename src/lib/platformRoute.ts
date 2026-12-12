import { linkPlatform, recordLinkAdd, recordPlatformAsks, recordPlatformSync, revokePlatform, setPlatformAutoAdd } from "@/lib/linkTokens";
import { sharedLimited } from "@/lib/sharedLimit";
import { createClient } from "@/lib/supabase/server";
import { handle, requireUser, limited, fail } from "@/lib/v1";
import { ok, type Result } from "@/core/contracts/result";
import { parseAskItems, parsePlatformAdded, type NetflixAddedItem, type NetflixAddedList, type NetflixLinkBody, type PlatformLinkResult } from "@/core/contracts/deviceLinks";
import { notifyLinkFailure, notifyPlatformAdded } from "@/lib/push";
import type { PlatformKind } from "@/core/deviceLinks";

/**
 * 🆕 المهمّة ٥٥٧ — **بابُ المنصّة الواحد** لنتفليكس وOSN+ (`/api/v1/me/links/netflix` · `/api/v1/me/links/osn`): كان في مسار نتفليكس
 * وحده، ونُقل هنا بحرفه حين جاءت المنصّةُ الثانية — نسختان منه كانتا ستتباعدان. المنصّةُ وسيطٌ: وسمُ المصدر، والخانةُ، والحدّ.
 *
 * 🔑 **لا يصل هنا شيءٌ من المنصّة**: لا كلمةَ مرور ولا كوكي ولا سجلّ. الدخولُ والقراءةُ في متصفّح التطبيق على جهاز العضو،
 * وما يُطابَق ويُكتب في المكتبة يمرّ بمسار الاستيراد الواحد (`me/import/resolve` · `me/import/apply` بمصدر المنصّة). وهنا الحالُ
 * وحده: الربطُ بخانته وملفّه الشخصيّ و«من الآن فقط»، و«زامنتُ الآن حتى هذه المشاهدة»، والفكّ.
 */
const RECENT = 100;

/**
 * 🆕 T552 — `GET`: «ما دخل» من نتفليكس كما في المكتبة — حلقاتٌ وأفلامٌ وسمُها `netflix`، الأحدثُ أوّلاً، مئةٌ على الأكثر.
 * ⚖️ كانت القائمةُ ملفّاً على الجهاز يُمسح عند كلِّ ربط، والأرقامُ فوقها من الخادم — فقال العدّادُ «١» والقائمةُ فارغة (أحمد ٢٥ نوفمبر).
 * الأسماءُ من `follows` (اسمُ العمل كما في المكتبة)؛ وعملٌ أُزيل من المكتبة وبقيت حلقاتُه يُسقط اسمُه ولا يُخترع.
 */
export async function platformGET(platform: PlatformKind) {
  return handle(async (): Promise<Result<NetflixAddedList>> => {
    const auth = await requireUser();
    if (!auth.ok) return auth;
    const lim = limited(`v1:${platform}-added:${auth.user.id}`, 30, 60_000);
    if (lim) return lim;
    const db = await createClient();
    const uid = auth.user.id;
    const [eps, mvs] = await Promise.all([
      db.from("watched_episodes").select("show_tmdb_id, season_number, episode_number, watched_at").eq("user_id", uid).eq("source", platform).order("watched_at", { ascending: false }).limit(RECENT),
      db.from("watched_movies").select("movie_tmdb_id, watched_at").eq("user_id", uid).eq("source", platform).order("watched_at", { ascending: false }).limit(RECENT),
    ]);
    if (eps.error || mvs.error) return fail("upstream");
    const showIds = [...new Set((eps.data ?? []).map((r) => r.show_tmdb_id as number))];
    const movieIds = [...new Set((mvs.data ?? []).map((r) => r.movie_tmdb_id as number))];
    /* 🆕 T758 — الاسمُ والملصقُ معاً من المكتبة: بطاقاتُ «آخر ما أُضيف» وورقتُه تُرسم بملصق العمل وتفتح صفحتَه */
    const works = new Map<string, { title: string; poster: string | null }>();
    if (showIds.length || movieIds.length) {
      const { data } = await db
        .from("follows")
        .select("tmdb_id, media_type, title, poster_path")
        .eq("user_id", uid)
        .in("tmdb_id", [...showIds, ...movieIds]);
      for (const f of data ?? []) works.set(`${f.media_type}-${f.tmdb_id}`, { title: String(f.title ?? ""), poster: (f.poster_path as string | null) ?? null });
    }
    const items: NetflixAddedItem[] = [
      ...(eps.data ?? []).map((r) => {
        const w = works.get(`tv-${r.show_tmdb_id}`);
        return { title: w?.title ?? "", season: r.season_number as number, episode: r.episode_number as number, at: String(r.watched_at), tmdb_id: r.show_tmdb_id as number, kind: "tv" as const, poster: w?.poster ?? null };
      }),
      ...(mvs.data ?? []).map((r) => {
        const w = works.get(`movie-${r.movie_tmdb_id}`);
        return { title: w?.title ?? "", season: null, episode: null, at: String(r.watched_at), tmdb_id: r.movie_tmdb_id as number, kind: "movie" as const, poster: w?.poster ?? null };
      }),
    ]
      .filter((x) => x.title)
      .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
      .slice(0, RECENT);
    return ok<NetflixAddedList>({ items }, []);
    /* 🆕 T731 — ربطُ المنصّات من الصفحة الثانية في الترحيب: لمن حفظ اسمَه ولم يُتمّ بعد */
  }, { open: "named" });
}

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;

export async function platformPOST(platform: PlatformKind, req: Request) {
  return handle(async (): Promise<Result<PlatformLinkResult>> => {
    const auth = await requireUser();
    if (!auth.ok) return auth;
    let body: NetflixLinkBody;
    try {
      body = (await req.json()) as NetflixLinkBody;
    } catch {
      return fail("invalid_input");
    }
    const uid = auth.user.id;
    const tags = ["me:links"] as const;

    if (body?.action === "revoke") {
      const rl = await sharedLimited(`${platform}-link:${uid}`, 30, 60 * 60_000);
      if (rl) return rl;
      if (!(await revokePlatform(uid, platform))) return fail("upstream");
      return ok<PlatformLinkResult>({ linked: false }, [...tags]);
    }

    if (body?.action === "link") {
      if (typeof body.import_all !== "boolean") return fail("invalid_input", { field: "import_all" });
      if (body.profile_label != null && typeof body.profile_label !== "string") return fail("invalid_input", { field: "profile_label" });
      const rl = await sharedLimited(`${platform}-link:${uid}`, 30, 60 * 60_000);
      if (rl) return rl;
      const out = await linkPlatform(uid, platform, body.profile_label ?? null, body.import_all);
      if (!out.ok) {
        if (out.reason === "plus") return fail("forbidden");
        if (out.reason === "limit") return fail("conflict", { message_key: "apiLinkSlotsFull" });
        /* 🆕 T836 — ربطٌ فشل عندنا (لا خانةٌ ولا اشتراك): ينبّه المديرين ويُكتب */
        notifyLinkFailure({ what: platform, code: "link", hands: true }, { log: true, user: uid });
        return fail("upstream");
      }
      return ok<PlatformLinkResult>({ linked: true }, [...tags]);
    }

    if (body?.action === "sync") {
      const at = body.last_item_at;
      if (at !== null && (typeof at !== "string" || !ISO.test(at) || Number.isNaN(Date.parse(at)))) return fail("invalid_input", { field: "last_item_at" });
      /* لا يكتب إلا ختمَ وقت — والحدُّ في الذاكرة يكفي: المزامنةُ عند الفتح كلَّ ستِّ ساعات، و«زامن الآن» بيد العضو */
      const lim = limited(`v1:${platform}-sync:${uid}`, 20, 60_000);
      if (lim) return lim;
      if (!(await recordPlatformSync(uid, platform, at))) return fail("conflict");
      /* 🆕 المهمّة ٥٦١ — ما وصل: سطرٌ في الجرس لكلِّ دفعة، وإشعارُ جوالٍ لمزامنة الفتح الصامتة وحدَها (أحمد «٢ب») */
      const added = parsePlatformAdded(body.added);
      if (added && (await recordLinkAdd(uid, platform, added)) && added.auto) notifyPlatformAdded({ to: uid, source: platform, added });
      return ok<PlatformLinkResult>({ linked: true }, [...tags]);
    }

    /* 🆕 T579 — «إضافة مشاهداتي تلقائياً» لهذه المنصّة وحدَها */
    if (body?.action === "auto_add") {
      if (typeof body.value !== "boolean") return fail("invalid_input", { field: "value" });
      const lim = limited(`v1:${platform}-auto:${uid}`, 20, 60_000);
      if (lim) return lim;
      if (!(await setPlatformAutoAdd(uid, platform, body.value))) return fail("conflict");
      return ok<PlatformLinkResult>({ linked: true }, [...tags]);
    }

    /* 🆕 T579 — المفتاحُ مطفأ: ما ظهر في السجلّ أسئلةُ «شاهدتها؟» في الرئيسيّة والجرس (إشعارُ الجوال من `runLinkAskPush` كأسئلة Stremio) */
    if (body?.action === "ask") {
      const items = parseAskItems(body.items);
      const lim = limited(`v1:${platform}-ask:${uid}`, 20, 60_000);
      if (lim) return lim;
      const asked = await recordPlatformAsks(uid, platform, items);
      if (asked == null) return fail("upstream");
      return ok<PlatformLinkResult>({ linked: true, asked }, [...tags, "me:stremio"]);
    }

    return fail("invalid_input");
    /* 🆕 T731 — ربطُ المنصّات من الصفحة الثانية في الترحيب: لمن حفظ اسمَه ولم يُتمّ بعد */
  }, { open: "named" });
}
