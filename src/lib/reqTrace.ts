import { AsyncLocalStorage } from "node:async_hooks";

/**
 * ====== أثرُ الطلب البطيء — D-1336 ======
 *
 * **لماذا**: طلباتُ `/api/v1/discover/lists` و`/api/v1/me/home` تعلّق حتى يقطعها Vercel عند ٣٠٠ ثانية (٩ و١٠ أكتوبر
 * ٢٠٢٦، حسابان وجهازان)، وكلُّ ما في السجلّ سطرٌ واحد: «Task timed out after 300 seconds». سجلُّ قاعدة البيانات
 * أثبت أنّ مرحلتها تنتهي في أقلَّ من ثانية، وستُّ تجاربَ محلّيّة (مصدرٌ لا يردّ · يردّ نصفَ ردّ · يردّ ببطء — كلٌّ
 * منها مع عميلٍ يقطع اتّصالَه ومن دونه) لم تُعد التعليق. **فالنداءُ العالقُ لا يُعرف إلّا من داخل الإنتاج** —
 * وأحمد: «ما أبغى استنتاجات».
 *
 * 🔑 **قياسٌ لا إصلاح**: لا يغيّر ردّاً ولا مهلةً ولا ترتيباً. طلبٌ يتجاوز ١٠ث يكتب سطراً واحداً (ثمّ عند ٦٠ث
 * و٢٤٠ث — الأخيرُ قبل القطع بدقيقة): في أيِّ مرحلةٍ هو، وكم نداءً فتح وكم أُغلق، **وأيُّ النداءات ما زال مفتوحاً
 * وعمرُ كلٍّ منها**. الطلبُ السليم لا يكتب شيئاً ولا يدفع إلّا مؤقّتاً واحداً يُلغى.
 *
 * 🔑 **السياقُ من `AsyncLocalStorage`**: الطبقاتُ السفلى (`tmdb.ts`، عميلُ القاعدة) تسجّل نداءها بـ`op()` ولا تعرف
 * أيَّ مسارٍ ناداها — فلا يُمرَّر شيءٌ عبر ١٦٤ دالّة. خارج طلبِ `/api/v1` (صفحةٌ تُرسم، مهمّةٌ مجدولة) `op()` لا
 * تفعل شيئاً.
 *
 * ⚖️ **صفرُ هويّةٍ وصفرُ سرّ**: التسمياتُ اسمُ مضيفٍ ومسار — **الاستعلامُ يُحذف دائماً** (فيه مفتاحُ TMDB ونصُّ
 * البحث). لا معرّفَ مستخدمٍ ولا عنوان.
 *
 * ⚖️ **والفشلُ صمت**: بابُ تشخيصٍ يرمي استثناءً يضيف عطلاً إلى العطل (درسُ `instrumentation.ts`).
 */
const MARKS_MS = [10_000, 60_000, 240_000];
const OPEN_SHOWN = 12;
const LINE_MAX = 1900;

type Op = { label: string; t0: number };
export type Trace = {
  route: string;
  t0: number;
  ops: Map<number, Op>;
  /** كم نداءً بدأ وكم انتهى — الفرقُ هو المفتوح */
  seq: number;
  done: number;
  stage: string;
  stageAt: number;
  slow: boolean;
  /** 🆕 T786 — ذاكرةُ الطلب (`requestCache.ts`): تُنشأ عند أوّل قارئٍ مخبَّأ، وتُفرَّغ مع كلِّ كتابةٍ إلى القاعدة */
  memo?: Map<unknown, unknown>;
  /** انتهى المعالج: تُرمى الذاكرةُ ولا تُنشأ ثانيةً */
  closed?: boolean;
};

const als = new AsyncLocalStorage<Trace>();
/** هويّةُ نسخة الدالّة — عشوائيّةٌ لكلِّ تحميل: تقول هل الطلباتُ العالقةُ كلُّها في نسخةٍ واحدة */
const INSTANCE = Math.random().toString(36).slice(2, 8);
const BOOT = Date.now();
const active = new Set<Trace>();
const gauges = new Map<string, () => string>();

/** رقمٌ حيٌّ من طبقةٍ أخرى يُكتب مع كلِّ سطر (مثل عدد نداءات TMDB المشتركة العالقة) */
export function gauge(name: string, read: () => string) {
  gauges.set(name, read);
}

/** اسمُ المسار كما يُقرأ في السجلّ — يُنادى أوّلَ المعالج */
export function routeName(name: string) {
  const t = als.getStore();
  if (t) t.route = name;
}

/** المرحلةُ التي دخلها الطلبُ الآن */
export function stage(name: string) {
  const t = als.getStore();
  if (!t) return;
  t.stage = name;
  t.stageAt = Date.now();
}

const NOOP = () => {};
/** نداءٌ بدأ — تُعاد دالّةُ إغلاقه (تُنادى مرّةً، والثانيةُ لا تفعل شيئاً) */
export function op(label: string): () => void {
  const t = als.getStore();
  if (!t) return NOOP;
  const id = ++t.seq;
  t.ops.set(id, { label, t0: Date.now() });
  let ended = false;
  return () => {
    if (ended) return;
    ended = true;
    t.ops.delete(id);
    t.done += 1;
  };
}

/**
 * 🆕 T786 — **ذاكرةُ الطلب الجاري** لقرّاء `requestCache` — أو `null` خارج طلبات `/api/v1` (صفحةٌ تُرسم، مهمّةٌ مجدولة)، وهناك
 * تبقى `cache()` من React كما كانت. السياقُ نفسُه الذي يحمل أثرَ الطلب البطيء، فلا يُمرَّر شيءٌ عبر الدوالّ.
 */
export function requestMemo(): Map<unknown, unknown> | null {
  const t = als.getStore();
  /* انتهى الطلب (ما يجري في `after()` أو مؤقّتٌ بقي حيّاً): لا ذاكرة — تُقرأ القاعدةُ كما قبل T786، ولا يُمسك السياقُ صفوفاً */
  if (!t || t.closed) return null;
  if (!t.memo) t.memo = new Map();
  return t.memo;
}

/**
 * 🆕 T786 — **دوالُّ القاعدة التي لا تكتب**: معلَنةٌ `STABLE`/`IMMUTABLE` في الإنتاج (`pg_proc.provolatile`، ٥ ديسمبر ٢٠٢٦) —
 * وPostgres نفسُه يرفض الكتابةَ داخل دالّةٍ كهذه. `supabase-js` يرسل كلَّ `.rpc()` بـPOST، فلولا هذه القائمة لأفرغت قراءةٌ
 * مثل `watch_summary` ذاكرةَ الطلب في أوّل الرئيسيّة (ملاحظةُ المراجع المستقلّ). **اسمٌ غائبٌ عنها يُعامل كاتباً**: دالّةٌ جديدةٌ
 * لم تُضف تكلّف قراءةً زائدةً لا بياناتٍ قديمة. تُحدَّث من الاستعلام نفسِه مع كلِّ هجرةٍ تضيف دالّةً قارئة.
 * 🆕 PF-06 (قياس الأداء ٨ ديسمبر) — ستُّ دوالٍّ لخطّ الحلقات وصوره غابت عنها (`STABLE` في الإنتاج، ٩ ديسمبر)، فكانت
 * تُفرغ الذاكرةَ وسطَ «المجتمع» وتُقرأ غرفُ النقاش مرّتين في الطلب الواحد.
 */
const READ_RPCS: ReadonlySet<string> = new Set([
  "active_streak", "admin_android_candidates", "admin_audit_log", "admin_audit_recent", "admin_billing_summary",
  "admin_feedback_queue", "admin_health", "admin_keyholders", "admin_nav_counts", "admin_official_title_names",
  "admin_overview", "admin_partner_applications", "admin_payout_queue", "admin_persona_reviews",
  "admin_persona_settings", "admin_provider_links", "admin_reports_queue", "admin_subscribers", "admin_testers",
  "admin_testers_daily", "admin_testers_summary", "admin_titles_missing_genres", "admin_titles_missing_meta",
  "admin_user_content", "admin_users_search", "admin_verification_queue", "am_admin", "are_mutual",
  "calendar_feed", "can_like_news_reply", "can_like_post", "can_like_review_reply", "can_message",
  "can_touch_post", "can_view_profile", "community_activity", "community_episode_reviews", "community_member_count", "community_rating",
  "curated_list_counts", "curated_list_ids", "curated_slug_of", "dm_group_can_add", "dm_group_joined_at",
  "dm_group_rank", "elcinema_library_candidates", "episode_ratings_of", "episode_replies", "episode_review_of",
  "episode_review_social", "episode_reviews", "featured_list_ids", "feed_activity_likes", "feed_episode_images",
  "feed_review_images", "feed_review_likes", "follow_people", "follow_people_page", "follow_stats",
  "followed_persona_reviews", "following_activity", "following_activity_v2", "for_you_lists",
  "friends_title_state", "global_room_pins", "gold_real", "gold_since", "gold_supporters", "have_conversation",
  "is_blocked", "is_community_member", "is_dm_group_admin", "is_open_title_room", "is_suspended", "last_seen_of",
  "linked_providers", "list_card_faces", "list_card_stats", "list_member_status", "list_owned",
  "list_review_replies_of", "list_review_social", "list_review_stats", "list_reviews_of", "loopz_news",
  "loopz_popular_titles", "loopz_today", "match_card_name_ok", "member_hidden_reviews", "member_watch_window",
  "most_watched_period", "my_blocks", "my_communities", "my_community_invites", "my_favorites", "my_feed_seen",
  "my_invite_list", "my_invite_progress", "my_invite_stats", "my_link_signals", "my_lists",
  "my_partner_earnings", "my_partner_state", "my_payout_requests", "my_referral_count", "my_referral_list",
  "my_signals", "my_signals_v2", "my_signals_v3", "my_signals_v4", "my_supporter_state", "my_verification_state",
  "my_week_standing", "new_feed_count", "news_copy_of", "news_gen_stale", "news_host_ok", "news_like_counts",
  "news_post_thread", "news_reply_counts", "news_watch_slice", "partner_balance", "pending_follow_requests",
  "people_all_totals", "people_featured", "people_veteran_writers", "people_leaderboard", "people_rising", "people_to_follow",
  "people_to_follow_v2", "people_top_review", "persona_board", "persona_candidates", "persona_review_visible",
  "persona_reviews_of", "post_like_counts", "post_view_counts", "post_vote_scores", "profile_activity",
  "profile_anime_flags", "profile_artists", "profile_episode_keys", "profile_favorites", "profile_saved_lists",
  "profile_title_art", "profile_view_count", "provider_links_for", "public_list", "rating_histogram",
  "ratings_by_grade", "reaction_counts", "received_likes", "reply_likes_of", "review_reply_counts",
  "search_communities", "search_people", "supporter_since", "talk_bulletin_slice", "talk_bulletin_stale",
  "talk_bulletin_unflagged", "talk_feed", "title_circle", "title_persona_reviews", "title_pulse",
  "title_rating_bins", "title_replies", "title_review_images", "title_review_likes", "title_reviews",
  "title_room_of", "title_rooms", "title_talk_rooms", "title_thread", "title_viewers", "top_rated_period",
  "top_saved_lists", "unread_shares", "unread_signals", "user_follow_genres", "user_movie_stats",
  "user_public_follows", "user_ratings", "user_watch_overview", "user_watch_stats", "user_watched_movie_ids",
  "username_available", "username_reserved", "verification_eligibility", "watch_summary", "weekly_top_of",
]);

/** نداءٌ يكتب؟ — كلُّ ما ليس GET/HEAD، إلّا دالّةَ قراءةٍ معروفة. مُصدَّرٌ للاختبار */
export function isWriteCall(label: string): boolean {
  if (!label.startsWith("sb ")) return false;
  if (/^sb (GET|HEAD) /.test(label)) return false;
  const rpc = /^sb POST \/rest\/v1\/rpc\/([a-z0-9_]+)$/.exec(label);
  return !(rpc && READ_RPCS.has(rpc[1]));
}

/** 🆕 T786 — كتابةٌ إلى القاعدة في هذا الطلب: ما قُرئ قبلها قد تغيّر، فتُنسى الذاكرةُ كلُّها (القراءةُ التالية تذهب إلى القاعدة) */
export function forgetRequestMemo() {
  als.getStore()?.memo?.clear();
}

/** السطرُ المكتوب — مُصدَّرٌ للاختبار */
export function describe(t: Trace, now: number): string {
  const open = [...t.ops.values()].sort((a, b) => a.t0 - b.t0);
  const shown = open.slice(0, OPEN_SHOWN).map((o) => `${o.label} +${now - o.t0}`);
  const more = open.length > OPEN_SHOWN ? ` (+${open.length - OPEN_SHOWN} more)` : "";
  const g = [...gauges].map(([k, read]) => {
    try {
      return ` ${k}=${read()}`;
    } catch {
      return "";
    }
  });
  const line =
    `[slow] r=${t.route} age=${now - t.t0} stage=${t.stage}+${now - t.stageAt} ops=${t.seq}/${t.done}` +
    ` inst=${INSTANCE} up=${Math.round((now - BOOT) / 1000)}s act=${active.size}${g.join("")}` +
    ` open=[${shown.join("; ")}]${more}`;
  return line.length > LINE_MAX ? `${line.slice(0, LINE_MAX)}…` : line;
}

/** يشغّل معالجَ مسارٍ تحت الأثر. لا يغيّر ما يعيده ولا ما يرميه. */
export async function traced<T>(fn: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const t: Trace = { route: "v1", t0: now, ops: new Map(), seq: 0, done: 0, stage: "start", stageAt: now, slow: false };
  const timers = MARKS_MS.map((ms) => {
    const h = setTimeout(() => {
      t.slow = true;
      try {
        console.warn(describe(t, Date.now()));
      } catch {
        /* لا شيء */
      }
    }, ms);
    /* المؤقّتُ لا يُبقي نسخةَ الدالّة حيّةً لأجله */
    (h as { unref?: () => void }).unref?.();
    return h;
  });
  active.add(t);
  try {
    return await als.run(t, fn);
  } finally {
    for (const h of timers) clearTimeout(h);
    active.delete(t);
    /* 🆕 T786 — الذاكرةُ للطلب وحدَه: سياقُه قد يبقى حيّاً بعده (`after()`، مقابسُ مجمَّعة) فلا يُمسك المكتبةَ والملفَّ معه */
    t.memo = undefined;
    t.closed = true;
    if (t.slow) {
      try {
        console.warn(`[slow-done] r=${t.route} ms=${Date.now() - t.t0} ops=${t.seq}/${t.done} inst=${INSTANCE}`);
      } catch {
        /* لا شيء */
      }
    }
  }
}

/** مضيفٌ ومسارٌ بلا استعلام — عنوانُ القاعدة يُختصر `sb` */
function fetchLabel(input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]): string {
  try {
    const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const u = new URL(raw);
    const method = (init?.method ?? (typeof input === "object" && "method" in input ? input.method : "GET")).toUpperCase();
    const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const host = base && raw.startsWith(base) ? "sb" : u.hostname;
    return `${host} ${method} ${u.pathname}`;
  } catch {
    return "fetch ?";
  }
}

/**
 * `fetch` نفسُها، ونداؤها مسجَّلٌ في أثر الطلب من الإرسال إلى وصول الرأس. الوعدُ المُعاد هو وعدُ `fetch` بعينه —
 * لا يتغيّر نجاحٌ ولا فشل.
 */
export const tracedFetch: typeof fetch = (input, init) => {
  const label = fetchLabel(input, init);
  const end = op(label);
  /* 🆕 T786 — كلُّ نداءٍ يكتب إلى القاعدة (POST · PATCH · PUT · DELETE، والـRPC إلّا دوالَّ القراءة) يُفرغ ذاكرةَ الطلب عند
     إرساله وعند ردّه: لا يقرأ معالجٌ بعد كتابته صفّاً حفظه قبلها */
  const writes = isWriteCall(label);
  if (writes) forgetRequestMemo();
  let p: Promise<Response>;
  try {
    p = fetch(input, init);
  } catch (e) {
    end();
    throw e;
  }
  p.then(
    () => {
      end();
      if (writes) forgetRequestMemo();
    },
    () => {
      end();
      if (writes) forgetRequestMemo();
    },
  );
  return p;
};
