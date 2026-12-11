import type { NextRequest } from "next/server";
import { getT } from "@/lib/locale";
import { getUserId, getProfile, getProfileByUsername, getIncomingFollowRequests } from "@/lib/data";
import { loadProfile } from "@/lib/profileCore";
import { canMessage } from "@/lib/actions";
import { handle, limited, fail } from "@/lib/v1";
import { ok } from "@/core/contracts/result";
import { isPlus } from "@/core/plan";
import { isLoopz } from "@/core/loopz";
import { personaOf } from "@/core/personas";
import { capCards } from "@/core/cardCount";
import { splitReviews } from "@/core/profileReviews";
import { HIDEABLE_PROFILE_TABS, PROFILE_NUDGE_DOT_HINT, PROFILE_NUDGE_HINT, kindSectionsOf, orderedProfileTabs, sanitizeProfilePrefs } from "@/core/profilePrefs";
import { activityRail, recentByKind } from "@/core/profileKinds";
import { sanitizeUiState } from "@/lib/uiState";
import {
  LEGACY_PROFILE_TAB_KEYS,
  parseProfileHandle,
  profileWithheld,
  type ProfileActivity,
  type ProfileList,
  type ProfilePayload,
  type ProfileReview,
  type ProfileSectionKey,
  type ProfileTabKey,
  type ProfileTitle,
} from "@/core/contracts/profile";
import type { PublicListCard } from "@/lib/data";

/* العقدُ والصفحةُ على سجلِّ تبويباتٍ واحد — تبويبٌ يُضاف إلى الصفحة ولا يُضاف هنا يكسر البناءَ لا التطبيق */
const TAB_KEYS_MATCH: readonly ProfileTabKey[] = HIDEABLE_PROFILE_TABS;
void TAB_KEYS_MATCH;

const listOut = (l: PublicListCard): ProfileList => ({
  id: l.id,
  name: l.name,
  kind: l.kind,
  item_count: l.item_count,
  posters: l.posters,
  owner: l.owner,
  owner_avatar: l.owner_avatar ?? null,
  saves: l.saves ?? 0,
  likes: l.likes ?? 0,
  reviews: l.reviews ?? 0,
  rating: l.rating ?? null,
});

/**
 * `GET /api/v1/profile/{username}` — ملفُّ الشخص للتطبيق في ردٍّ واحد (Phase 11-N · N0).
 *
 * 🔑 **ما تقرؤه صفحةُ `/u/{username}` حرفاً** (`lib/profileCore.ts`) — والعقدُ في `core/contracts/profile.ts`.
 * 🔑 **مفتوحٌ للزائر** (D-627) كالصفحة: العلاقةُ وقلوبُه و«عندك» فارغةٌ له (RLS).
 * 🔑 **الزيارةُ تُسجَّل هنا** لفتح التطبيق (`recordProfileView` في النواة) — والصفحةُ لفتحها؛ الفتحُ الواحدُ من مصدرٍ واحد.
 * ⚠️ **لا يُخزَّن**: يحمل علاقةَ القارئ وقلوبَه.
 * 🔴 **نشرُه تأخّر رفعتَين** (٢٩ سبتمبر): رسالتا N0 وN1 طويلتان (٦٣٧ و٨٨٤ حرفاً) و`[deploy]` في آخرهما — وVercel لم يبنِ
 *   (`ignoreCommand` في `vercel.json` يقرأ رسالةَ الالتزام)، فأجاب المسارُ 404 والتطبيقُ «حدث خطأ». كلُّ رسالةٍ بُنيت كانت ≤ ٣٣٥ حرفاً.
 *   القاعدةُ من اليوم: **`[deploy]` في أوّل الرسالة، والرسالةُ قصيرة.**
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ username: string }> }) {
  /* 🆕 T663 — **مراحلُ الطلب في ترويسة `Server-Timing`** (أحمد ٣٠ نوفمبر: فتحُ الملفّ ٣ث، ولا رقمَ يقول أين تذهب):
     `pre` ما قبل المعالج (ختمُ الترحيب) · `auth` · `who` · `wave` موجةُ القراءات · `names` الترجمةُ و«وين واصل» ·
     `tail` علاقةُ القارئ · `build` بناءُ الردّ. أسماءُ مراحلَ ومددٌ فقط — لا هويّةَ ولا نصّ. وكيلُ الأداء يقرؤها. */
  const t0 = performance.now();
  let last = t0;
  const laps: string[] = [];
  const lap = (stage: string) => {
    const now = performance.now();
    laps.push(`${stage};dur=${Math.round(now - last)}`);
    last = now;
  };
  /* `first`: الحمولةُ الخفيفة · `rest`: تتمّتُها (الحمولةُ كاملةً، ولا تُحسب زيارةً ثانية) · غيرُهما: كما كان */
  const part = req.nextUrl.searchParams.get("part");
  const res = await handle(
    async () => {
      lap("pre");
      const { username } = await ctx.params;
      const h = parseProfileHandle(username);
      if (!h) return fail("invalid_input");

      const { locale, t } = await getT();
      const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "anon";
      const uid = await getUserId();
      /* 🆕 T663 — التتمّةُ بعدّادها: فتحةٌ واحدةٌ من تطبيقٍ جديد طلبان، فلا تأكل التتمّةُ نصفَ حصّة الفتح */
      const lim = limited(`v1:profile${part === "rest" ? ":rest" : ""}:${uid ?? ip}`, 60, 60_000);
      if (lim) return lim;

      /* 🆕 PF-02 (وكيل الأداء ٢ ديسمبر) — **قراءاتُ علاقة القارئ تنطلق مع موجة الملفّ لا بعدها**: تحتاج معرّفَ القارئ ومعرّفَ
         صاحب الملفّ فقط، والنواةُ تعطيهما قبل موجتها (`onWho`). كانت رحلةً متتاليةً خامسةً في ملفّ غيري. الحكمُ والشروطُ كما كانت */
      type Tail = [Awaited<ReturnType<typeof getProfileByUsername>> | null, Awaited<ReturnType<typeof getIncomingFollowRequests>> | null, Awaited<ReturnType<typeof canMessage>> | null];
      let tailP: Promise<Tail> = Promise.resolve([null, null, null]);
      let ownP: Promise<Awaited<ReturnType<typeof getProfile>> | null> = Promise.resolve(null);
      const c = await loadProfile(h, locale, {
        lap,
        /* 🆕 T921 — جزءا مرحلة `names` (‎`nxt`‎ «وين واصل» · ‎`tr`‎ الترجمة) يُكتبان بأسمائهما بجانب المراحل */
        span: (stage, ms) => laps.push(`${stage};dur=${Math.round(ms)}`),
        recordView: part !== "rest",
        onWho: ({ meId, profileId, isMe }) => {
          const other = !!meId && !isMe;
          tailP = Promise.all([
            other ? getProfileByUsername(meId!) : null,
            other ? getIncomingFollowRequests() : null,
            other ? canMessage(profileId) : null,
          ]);
          /* 🆕 T892 — صفُّ صاحب الملفّ (مخبَّأٌ للطلب) لتنبيه «صفحتك صارت أقساماً»: هل قرأه؟ — له وحدَه */
          if (isMe) ownP = getProfile().catch(() => null);
          /* إن سقطت النواةُ قبل انتظاره فلا رفضَ يتيم — الانتظارُ أدناه يرى الخطأ كما كان */
          tailP.catch(() => {});
        },
      });
      if (!c) return fail("not_found");
      const { profile, prefs } = c;
      /* 🆕 N2-fix2 — **الحظرُ يُرى في الملفّ** (أحمد ٢٩ سبتمبر: «المفترض إذا دخل حسابي يبان إنّه محظور»): من حظرتُه يُعرض له رفعُ
         الحظر، ومن حظرني يرى «غير متاح» — وفي الحالين لا محتوى. `is_blocked` (definer) يعرف الاتّجاهين، و`blocks` بسياستها
         «read own blocks» يقول إن كنتُ أنا الحاظر. */
      /* الحظرُ من النواة الآن (`c.blocked`) — صفحةُ الويب تقرؤه أيضاً (دَينُ N2-fix2 سُدّ) */
      const blockedByMe = c.blocked.byMe;
      const blockedEither = c.blocked.byMe || c.blocked.me;
      const locked = !c.canView || blockedEither;
      const hidden = (k: string) => (prefs.hiddenTabs as readonly string[]).includes(k);
      const cardCap = capCards(999, prefs.cards);

      const genresOf = (media: "tv" | "movie", id: number) => c.followGenres.get(`${media}-${id}`) ?? null;
      const title = (f: { tmdb_id: number; media_type: "tv" | "movie"; title: string | null; poster_path: string | null }): ProfileTitle => ({
        tmdb_id: f.tmdb_id,
        media_type: f.media_type,
        title: f.title ?? `#${f.tmdb_id}`,
        poster_path: f.poster_path,
        genres: genresOf(f.media_type, f.tmdb_id),
      });
      const review = (r: (typeof c.reviewsNewest)[number]): ProfileReview => {
        const social = c.reviewLikes.get(`${r.media_type}-${r.tmdb_id}`);
        const st = c.myState?.of(r.tmdb_id, r.media_type);
        return {
          tmdb_id: r.tmdb_id,
          media_type: r.media_type,
          title: r.title,
          poster_path: r.poster_path,
          rating: r.rating ?? null,
          review: r.review?.trim() ? r.review : null,
          /* 🆕 T383 — مراجعةُ الشخصيّة: نصُّها الآخر */
          ...("review_alt" in r && r.review_alt ? { review_alt: r.review_alt } : {}),
          has_spoiler: !!r.has_spoiler,
          updated_at: r.updated_at,
          likes: social?.likes ?? 0,
          liked_by_me: !!social?.likedByMe,
          mine: {
            added: c.myLibKeys.has(`${r.media_type}-${r.tmdb_id}`),
            watched: !!st?.watched,
            progress: st?.progress ?? 0,
            dropped: !!st?.dropped,
          },
        };
      };
      /* 🆕 T663 — **الثلاثةُ معاً لا واحدةً بعد أخرى** (كانت ثلاثَ رحلاتٍ متتالية في ملفّ غيري):
         · N1 — حجمُ الملصق حجمُ القارئ: ملفُّه هو إن كان هذا ملفَّ غيره (نداءٌ واحدٌ خفيفٌ للمسجَّل وحدَه)
         · N2-fix — هل طلب صاحبُ الملفّ متابعتي؟ (قائمةُ طلباتي الواردة — قصيرةٌ، للمسجَّل وحدَه)
         · D-1380 — دائرةُ الرسائل في ملفّ غيري: حكمُ البوّاب، للمسجَّل وحدَه */
      /* 🆕 PF-02 — أُطلقت في `onWho` مع الموجة؛ هنا تُنتظر فقط */
      const [myProfile, incoming, canMsg] = await tailP;
      lap("tail");
      const density = c.isMe ? prefs.density : sanitizeProfilePrefs(myProfile?.profile_prefs ?? null).density;
      const requestedMe = incoming ? incoming.some((p) => p.id === profile.id) : false;
      const xHandle = c.xHandle && c.xUrl ? { handle: c.xHandle, url: c.xUrl } : null;

      /* 🆕 D-1563 — ملفُّ شخصيّةٍ AI: الاسمُ ووصفُها بلغة القارئ مكانَ الاسم والنبذة، وسطرُ الشرح الكامل في آخر النبذة
         («AI» بجانب الاسم يرسمها `IdentityBadges` من المعرّف)، وتبويبُ «مراجعات» وحدَه — صنوُ صفحة الويب */
      const persona = personaOf(profile.id);
      const pl = locale === "ar" ? "ar" : "en";
      const tabKeys = locked ? [] : persona ? (["reviews"] as ProfileTabKey[]) : (orderedProfileTabs(prefs).filter((k) => !hidden(k)) as ProfileTabKey[]);
      /* 🆕 T892 — نسخُ التطبيق قبل T892 لا ترسم تبويباً لا تعرفه: `tabs` منها وحدَها، و«نظرة عامة» إن لم يبقَ منها شيء —
         ملفٌّ بتبويبات الأنواع وحدَها كان سيبدو لها «لا شيء ظاهرٌ هنا» */
      const legacyTabs = tabKeys.filter((k) => LEGACY_PROFILE_TAB_KEYS.includes(k));
      const tabs = !locked && !legacyTabs.length && tabKeys.length ? (["overview"] as ProfileTabKey[]) : legacyTabs;
      /* 🆕 T892 — صفوفُ النشاط بلبوس العقد مرّةً واحدة: يقرؤها «النشاط» و«آخر المشاهدات» وتبويبُ النشاط */
      const actOut: ProfileActivity[] = locked
        ? []
        : c.activityItems.map((a) => ({
            id: a.id,
            kind: a.kind,
            at: a.at,
            media_type: a.mediaType,
            tmdb_id: a.tmdbId,
            title: a.title,
            poster: a.poster,
            season: a.season ?? null,
            episode: a.episode ?? null,
            rating: a.rating ?? null,
            list_name: a.listName ?? null,
            /* 🆕 T525 — مقتطفُ «راجع» وعلامةُ حرقه */
            review: a.review ?? null,
            spoiler: a.spoiler ?? false,
          }));
      const animeKeys = new Set([...c.animeFollows, ...c.favAnime].map((f) => `tv-${f.tmdb_id}`));
      const own = await ownP;
      const seenHints = c.isMe && !persona ? sanitizeUiState(own?.ui_state).hints : null;
      const nudge = !!seenHints && !seenHints.includes(PROFILE_NUDGE_HINT);
      const nudgeDot = !!seenHints && !seenHints.includes(PROFILE_NUDGE_DOT_HINT);
      const reviews = locked ? [] : c.reviewsNewest.map(review);
      const split = splitReviews(reviews);
      /* 🆕 T663 — الحمولةُ الخفيفة: اللوحُ الأوّل يُرسل بصفوفه دائماً (من جعل «النشاط» أوّلَ تبويباته يراه فوراً) */
      const withheld = profileWithheld(part, locked, tabKeys[0]);
      const light = (k: "activity" | "reviews") => withheld.includes(k);
      const payload: ProfilePayload = {
        viewer: { signed_in: !!c.me, is_me: c.isMe, density, can_message: canMsg },
        person: {
          id: profile.id,
          nickname: persona ? persona.name[pl] : profile.nickname,
          username: profile.username,
          avatar_url: profile.avatar_url,
          hide_name: !!profile.hide_name,
          plan: profile.plan ?? null,
          founder: profile.founder ?? null,
          verified_at: profile.verified_at ?? null,
          /* 🆕 T336 — الرايةُ العامّة من `public_profiles` (الملفُّ يقرؤها) — شارةُ GOLD في رأس الملفّ */
          gold: profile.gold === true,
          cover_url: profile.cover_url,
          cover_pos: profile.cover_pos ?? null,
          avatar_pos: profile.avatar_pos ?? null,
          bio: persona ? `${persona.tagline[pl]}\n${persona.about[pl]}\n${persona.tastes[pl]}\n\n${t.personaExplain}` : c.bioText,
          is_private: !!profile.is_private,
          hide_follow_lists: !c.isMe && !!profile.hide_follow_lists,
          joined_at: profile.joined_at && isPlus(profile) ? profile.joined_at : null,
          system: isLoopz(profile.id),
          /* 🆕 T690 — ثيمُ صاحب الملفّ يراه زائرُه (أحمد «٣أ») — من `profile_prefs.theme` (نسخةُ `updateProfile`) */
          theme: persona ? null : (prefs.theme ?? null),
          x: xHandle,
          /* 🆕 T510 — سطرُ «داعم لوبز منذ» حُذف من الملفّ (أحمد ٢٢ نوفمبر)، فلا نداءَ له؛ و`null` يُسقطه من نسخ التطبيق الأقدم أيضاً */
          supporter_since: null,
        },
        locked,
        relation: { following: c.relation.following, requested: c.relation.requested, follows_me: c.relation.followsMe, requested_me: requestedMe && !blockedEither, blocked_by_me: blockedByMe, blocked_me: blockedEither && !blockedByMe },
        counts: {
          followers: c.stats.followers,
          following: c.stats.following,
          shows: c.tvFollows.length,
          movies: c.movieFollows.length,
          anime: c.animeFollows.length,
        },
        weekly_ranks: c.weeklyRanks,
        /* 🆕 D-1617 — شخصيّةُ AI بلا بطاقة الأرقام (أحمد ١ نوفمبر بلقطةٍ محوَّطة: «و ال Ai احذف منهم الكاردات»): لا تتابع ولا
           تشاهد، فـ«٠ مسلسلات · ٠ أفلام · الإحصائيات» صفوفٌ بلا معنى — ملفُّها نبذتُها ومراجعاتُها */
        display: {
          stats: persona ? false : prefs.stats,
          stats_link: persona ? false : prefs.statsLink,
          cards: cardCap >= 999 ? null : cardCap,
          /* 🆕 D-1630 — ترتيبُ خانات البطاقة واختيارُها (التطبيقُ يقرؤه؛ الأقدمُ يكتفي بالرايتين) */
          stats_pick: persona ? [] : prefs.statsPick,
        },
        tabs,
        tab_keys: tabKeys,
        kind_sections: {
          series: kindSectionsOf(prefs, "series"),
          movies: kindSectionsOf(prefs, "movies"),
          anime: kindSectionsOf(prefs, "anime"),
        },
        /* 🆕 T892 — «آخر المشاهدات» لكلِّ نوع — صغيرةٌ (عشرون لكلّ نوع) فتصل في الحمولة الخفيفة أيضاً */
        recent: recentByKind(actOut, animeKeys),
        nudge,
        nudge_dot: nudgeDot,
        /* 🆕 T690 — فلاترُ الملصقات لكلّ نوع (`core/posterFx`) — يراها الزائر («٣أ»)، في الملفّ وحدَه («٤أ») */
        poster_fx: persona ? null : (prefs.posterFx ?? null),
        sections: prefs.order as ProfileSectionKey[],
        customize_hint: c.customizeHint,
        favorites: locked
          ? { order: [...c.favOrder], shows: [], movies: [], anime: [] }
          : { order: [...c.favOrder], shows: c.favShows.map(title), movies: c.favMovies.map(title), anime: c.favAnime.map(title) },
        overview: locked
          ? { activity: [], shows: [], anime: [], movies: [], artists: [], lists: [], ratings: [] }
          : {
              /* 🆕 T892 — صفُّ «النشاط»: عشرون فعلاً بلا تكرار — يصل في الحمولة الخفيفة لأنّه أوّلُ «نظرة عامة» */
              activity: activityRail(actOut),
              shows: c.shows.map((s) => ({ tmdb_id: s.id, media_type: "tv", title: s.title, poster_path: s.posterPath, genres: genresOf("tv", s.id), progress: s.progress, next: s.next })),
              anime: c.anime.map((s) => ({ tmdb_id: s.id, media_type: "tv", title: s.title, poster_path: s.posterPath, genres: genresOf("tv", s.id), progress: s.progress, next: s.next })),
              movies: c.movieFollows.map(title),
              artists: c.artistsOrdered.map((a) => ({ person_id: a.person_id, name: a.name, profile_path: a.profile_path })),
              lists: c.listsOrdered.map(listOut),
              ratings: c.topRated.map(review),
            },
        activity: locked || light("activity") ? [] : actOut,
        reviews: light("reviews") ? [] : reviews,
        /* 🆕 T687 — `reviews_rated`: كلُّ التقييمات مكتوبةً وبلا كتابة — عدّادُ تبويب «المراجعات» صار كلَّها («٣ب») */
        partial: part === "first" && !locked ? { withheld: [...withheld], activity: c.activityItems.length, reviews_written: split.written.length, reviews_rated: split.written.length + split.ratings.length } : null,
        lists: locked ? { public: [], saved: [] } : { public: c.listsOrdered.map(listOut), saved: c.savedLists.map(listOut) },
        owner: c.isMe
          ? {
              fav_list_id: c.favListId,
              fav_keys: c.favKeys,
              section_order: { ...prefs.sectionOrder } as Record<string, string[]>,
              /* 🆕 N3 — رايةُ المحفوظات ومفتاحُها من البلس (الفعلُ يصمت لغير المشترك — D-791) */
              saved_lists: prefs.savedLists,
              plus: isPlus(profile),
            }
          : null,
      };
      lap("build");
      return ok(payload);
    },
    { cacheControl: "private, no-store" },
  );
  /* الترويسةُ قياسٌ لا يُكسر به ردّ */
  try {
    res.headers.set("Server-Timing", [...laps, `total;dur=${Math.round(performance.now() - t0)}`].join(", "));
  } catch {}
  return res;
}
