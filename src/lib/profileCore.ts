import "server-only";
/**
 * ====== نواةُ ملفّ الشخص — حسابٌ واحدٌ لقارئَين (🆕 Phase 11-N · N0) ======
 *
 * كلُّ ما كانت `app/u/[username]/page.tsx` تقرؤه وتشتقّه قبل الرسم **نُقل هنا حرفاً**: موجةُ القراءة الواحدة، والترجمةُ
 * (D-048)، وأغلفةُ صاحب الملفّ (D-131)، وقسمةُ الأنمي (D-941)، وترتيبُ صاحبه (D-581)، والنشاطُ بلبوس `/activity` (D-586).
 * **الصفحةُ ترسم منها، و`GET /api/v1/profile/{username}` يصوغ منها حمولةَ التطبيق** — فلا حسابَ ثانٍ يختلف عن الأوّل
 * (نهجُ `homeCore` · `communityCore` · `messagesCore`). لا نصَّ مترجماً هنا: ما يحتاج القاموسَ (`t`) يبقى عند من يرسم.
 */
import { hasPerks } from "@/core/plan";
import { isPersonaId, personaAlt, personaText, type PersonaAlt } from "@/core/personas";
import {
  getUser,
  getProfileByUsername,
  getWeeklyRanks,
  getRatingsOf,
  getPersonaReviewsOf,
  getFollowStats,
  getFollowRelation,
  recordProfileView,
  getFollowsOf,
  getFollowGenresOf,
  getWatchedOf,
  getPublicListsOf,
  getProfileArtists,
  getProfileFavorites,
  getProfileArt,
  getProfileAnimeFlags,
  getMyFavoritesListId,
  getReviewLikesOf,
  getSavedListsOf,
  getFollows,
  artKey,
} from "@/lib/data";
import type { Locale } from "@/core/i18n";
import { localizeRows } from "@/lib/localize";
import { sanitizeSocials, socialUrl } from "@/core/socials";
import type { ActivityItem } from "@/components/ActivityScreen";
import { getProfileActivity } from "@/lib/myActivity";
import { reviewExcerpt } from "@/core/profileReviews";
import { posterUrl } from "@/core/media";
import { getLibState } from "@/lib/libState";
import { profileNextEpisodes } from "@/lib/profileNext";
import { createClient } from "@/lib/supabase/server";
import { applySectionOrder, profileLayoutUntouched, sanitizeProfilePrefs, sectionKeyOf, type ProfileSection } from "@/core/profilePrefs";

/**
 * `handle` اسمُ المستخدم (أو معرّفُه) كما في الرابط بعد فكّ ترميزه. `null` ⇐ لا حساب.
 * ⚖️ `recordView: false` ⇐ لا تُسجَّل زيارة (للمعاينة؛ الصفحةُ والتطبيقُ يسجّلانها — كلٌّ لفتحه، فلا فتحَ يُعدّ مرّتين).
 */
export async function loadProfile(
  handle: string,
  locale: Locale,
  opts: {
    recordView?: boolean;
    lap?: (stage: string) => void;
    /** 🆕 T921 — مدّةُ جزءٍ يجري بالتوازي داخل مرحلة (لا نهايةُ مرحلة): `nxt` «وين واصل» · `tr` الترجمة */
    span?: (stage: string, ms: number) => void;
    /* 🆕 PF-02 — يُنادى مرّةً حين يُعرف القارئُ وصاحبُ الملفّ، **قبل** موجة القراءات: المسارُ يطلق فيه قراءاتِ علاقة القارئ
       فتجري مع الموجة لا بعدها. الصفحةُ لا تمرّره */
    onWho?: (who: { meId: string | null; profileId: string; isMe: boolean }) => void;
  } = {},
) {
  /* 🆕 T663 — `lap` يسمّي نهايةَ كلِّ مرحلة لترويسة `Server-Timing` (المسارُ يمرّرها؛ الصفحةُ لا) — قياسٌ لا يغيّر شيئاً */
  const lap = opts.lap ?? (() => {});
  /* 🆕 PF-02 (وكيل الأداء ٢ ديسمبر: فتحُ ملفٍّ باردٍ p75 ‏1.66ث) — **الهويّةُ وصاحبُ الملفّ معاً**: قراءةُ صاحب الملفّ لا تحتاج هويّةَ
     القارئ، فكانتا رحلتين متتاليتين بلا سبب. `isMe` وكلُّ ما يتبع الهويّةَ يُحسب بعد وصول الاثنين كما كان.
     المرحلةُ في `Server-Timing` صارت واحدةً باسم `auth` (تشمل `who`)، و`who` يبقى صفراً ليقرأ الوكيلُ الأسماءَ نفسَها */
  const [me, profile] = await Promise.all([getUser(), getProfileByUsername(handle)]);
  lap("auth");
  lap("who");
  if (!profile) return null;

  const isMe = profile.id === me?.id;
  opts.onWho?.({ meId: me?.id ?? null, profileId: profile.id, isMe });

  /* 🆕 11-N دَين — **الحظرُ يقفل صفحةَ الويب كما يقفل التطبيق** (D-1198؛ كانت الصفحةُ تعرض المحتوى لمن بينه وبين صاحبها حظر).
     `is_blocked` (definer) يعرف الاتّجاهين، و`blocks` بسياستها «read own blocks» تقول إن كنتُ أنا الحاظر — القراءتان اللتان كان
     `GET /api/v1/profile/{username}` يجريهما وحدَه، صارتا هنا فيقرؤهما السطحان. تُطلقان مع الموجة لا قبلها. */
  const blockP: Promise<{ byMe: boolean; either: boolean }> =
    me && !isMe
      ? createClient().then(async (sb) => {
          const [either, mine] = await Promise.all([
            sb.rpc("is_blocked", { a: me.id, b: profile.id }),
            sb.from("blocks").select("blocked_id").eq("blocker_id", me.id).eq("blocked_id", profile.id).maybeSingle(),
          ]);
          return { byMe: !!mine.data, either: either.data === true };
        })
      : Promise.resolve({ byMe: false, either: false });

  // تسجيل الزيارة كتابةُ تحليلاتٍ لا غير — يجري بالتوازي مع القراءات
  // بدل أن يضيف رحلة كتابةٍ كاملة قبل أول بايت من الصفحة
  /* التخصيص يُقرأ قبل الجلب لا بعده (D-129): قسمٌ أخفاه صاحبه لا يستحقّ
     نداءً — و«فنّانوك» خاصّةً دالّةٌ إضافية لا داعي لدفعها لمن أطفأها */
  /* D-1487 — افتراضيُّ الملفّ يتبع خطّةَ صاحبه */
  const prefs = sanitizeProfilePrefs(profile.profile_prefs, hasPerks(profile));

  /* 🗑️ **ولونُ صاحبِ الصفحة سقط** (D-848): **كان يُقرأ من العرض العامّ
     ويُركَّب على جذر الصفحة** — **وزائرُ ملفِّك يراه بثيمه هو منذ
     اليوم**، وهو السلوكُ الذي سبق D-825 حرفاً. */
  const wants = (s: ProfileSection) => prefs.order.includes(s);

  /* 🆕 المهمّة ٨٦٢ — **الترجمةُ تبدأ حين يصل صفُّها لا حين تنتهي الموجةُ كلُّها**. كانت مرحلةُ `names` (~١٧٠ms في قياس وكيل الأداء
     ٨ ديسمبر) تنتظر أبطأَ قراءةٍ في الموجة (~١٥٠ms) ثمّ تبدأ — والترجمةُ لا تحتاج من الموجة إلّا صفوفَها. فالتقييماتُ والمكتبةُ والمفضّلةُ
     ومراجعاتُ الشخصيّة تُترجَم فور وصولها والقراءاتُ الأخرى ما زالت في الطريق. لا تغييرَ في الناتج: الدالّةُ نفسُها على الصفوف
     نفسِها (`localizeRows` لا تعدّل صفوفَها، فما يُحسب من الخام بعد الموجة — «وين واصل» — يقرأ الخامَ كما كان).
     `catch` الفارغ لأنّ موجةً تسقط قبل أن يُنتظر الوعدُ المشتقّ تتركه بلا مستمع؛ والوعدُ نفسُه يُنتظر أدناه فيرمي كما كان */
  const ratingsP = getRatingsOf(profile.id);
  const followsP = getFollowsOf(profile.id);
  const favoritesP = getProfileFavorites(profile.id);
  const personaP = isPersonaId(profile.id) ? getPersonaReviewsOf(profile.id) : Promise.resolve([]);
  const ratingsL = ratingsP.then((rows) => localizeRows(rows, locale));
  const followsL = followsP.then((rows) => localizeRows(rows, locale));
  /* المفضّلة عناوينُها مخزّنةٌ كبقية الصفوف، فتُترجَم عند العرض (D-048) */
  const favoritesL = favoritesP.then((rows) => localizeRows(rows, locale));
  /* 🆕 D-1563 — **مراجعةُ الشخصيّة صفُّ مراجعة**: النصُّ بلغة القارئ، والعنوانُ والملصقُ من الترجمة نفسِها (الكاتبُ قد لا
     يحفظهما) — فتُرسم في تبويب «مراجعات» بالبطاقة نفسِها. 🆕 D-1565 — **ودرجتُها نجمةُ البطاقة** (الهجرة ٢٢٦)، وهي لا تدخل
     `ratings` فلا تمسّ متوسّطَ الجمهور ولا إحصاءاتِ الملفّ */
  const personaL = personaP.then((raw) =>
    localizeRows(
      raw.map((p) => ({
        user_id: profile.id,
        tmdb_id: p.tmdb_id,
        media_type: p.media_type,
        rating: (p.rating ?? null) as number | null,
        review: personaText(locale, p.body_ar, p.body_en),
        /* 🆕 T383 — نصُّها الآخرُ لزرِّ «اقرأ بالعربية / Read in English» (صفوفُ الإنسان بلا هذا الحقل) */
        review_alt: personaAlt(locale, p.body_ar, p.body_en) as PersonaAlt | null,
        title: p.title,
        poster_path: p.poster_path,
        updated_at: p.publish_at,
        has_spoiler: p.has_spoiler,
      })),
      locale,
    ),
  );
  for (const p of [ratingsL, followsL, favoritesL, personaL]) p.catch(() => {});

  const [
    rawRatings,
    stats,
    ,
    relation,
    rawFollows,
    watched,
    publicLists,
    artists,
    rawFavorites,
    profileArt,
    animeFlags,
    favListId,
    reviewLikes,
    myLibRows,
    activityRows,
    savedLists,
    followGenres,
    ,
    block,
    myState,
    weeklyRanks,
  ] = await Promise.all([
    ratingsP,
    getFollowStats(profile.id),
    /* 🆕 D-1563 — **شخصيّةُ لوبز AI مراجعاتُها من جدولها** (لا `ratings`): تُقرأ لها وحدَها، والإنسانُ لا يدفع النداء */
    personaP,
    getFollowRelation(profile.id),
    /* ⚖️ **وقراءةُ العدّاد سقطت مع عرضه** (D-584) — **نداءٌ لا يُقرأ
         ثمنٌ بلا مقابل** (D-152)؛ والتسجيلُ (`recordProfileView`) باقٍ
         أدناه. */
    followsP,
    getWatchedOf(profile.id),
    /* 🆕 **القوائمُ تُقرأ دائماً** (D-438): صارت تبويباً وعدّاداً في
         بطاقة الأرقام، **وعدّادٌ يقول صفراً لأن القسمَ مخفيٌّ كذبٌ**
         (D-374). **والنداءُ واحدٌ خفيف.** */
    getPublicListsOf(profile.id, 15, prefs.copiedLists),
    wants("artists") ? getProfileArtists(profile.id) : Promise.resolve([]),
    /* ⚖️ 🆕 **ومفضّلتُه تُقرأ دائماً** (D-658): **صارت تبويباً لا
         قسماً اختياريّاً** — **وتبويبٌ قائمٌ لا يُشترط بمفتاحِ قسمٍ
         سقط** (القاعدة ٣). والنداءُ واحدٌ خفيف. */
    favoritesP,
    /* أغلفة صاحب البروفايل (D-131) — لا تحتاج إلا معرّفَه، فمكانُها
         الموجةُ الأولى لا الثانية (كانت تُنتظر مع الترجمة بلا سبب).
         والدالّة تمرّ بـ`can_view_profile` فالحارس واحد لا اثنان. */
    getProfileArt(profile.id),
    /* 🆕 **علَمُ الأنمي** (D-561) — **نداءٌ خفيفٌ لا يُرجع إلا صفوفَ
         الأنمي**، **وقبل تشغيل الهجرة ١٢٩ يُرجع فراغاً** فيغيب صفُّ
         الأنمي ولا ينكسر شيء. */
    getProfileAnimeFlags(profile.id),
    /* 🆕 **معرّفُ قائمة مفضّلتي** (D-567) — **لصاحب الصفحة وحدَه**:
     **زرُّ ترتيبٍ في صفحةِ غيرك يكتب في قائمته** (ق٨/D-217)،
     **ونداءٌ لا يُقرأ ثمنٌ بلا مقابل** (D-152). */
    isMe ? getMyFavoritesListId() : Promise.resolve(null),
    /* 🆕 **قلوبُ مراجعاته وذخيرةُ «عندك»** (D-583) — للبطاقة وقد لبست
         شكلَ المجتمع: الأعدادُ من دالّة الخطّ نفسِها بنداءٍ واحد،
         و«عندك» من مكتبة القارئ المخبّأة (`cache`) — **وحالُ الملصق
         يُقال صدقاً لا يُفترض** (D-217). */
    getReviewLikesOf(profile.id),
    getFollows(),
    /* 🆕 **النشاطُ الكامل** (D-586) — دالّةُ definer واحدةٌ محروسةٌ
         بـ`can_view_profile` (الهجرة ١٣٠)؛ **وتُقرأ في الموجة لأن
         عدّادَ التبويب منها** (D-374: العدّادُ يعدّ ما يعرضه جسمُه). */
    getProfileActivity(profile.id),
    /* 🆕 **محفوظاتُه** (D-588) — لتبويب «قوائم»، وعدّادُه منها (D-374).
         ⚖️ 🆕 **ولها رايةٌ الآن** (D-594): زائرٌ والرايةُ مطفأةٌ لا
         يدفع النداءَ أصلاً (D-152/D-510) — **ففراغُ المصفوفة عنده يعني
         أن القسمَ والعدّادَ يسقطان معاً بلا شرطٍ ثانٍ** (D-374). */
    isMe || prefs.savedLists
      ? getSavedListsOf(profile.id)
      : Promise.resolve([]),
    /* 🆕 **تصنيفاتُ مكتبته** (D-648) — **نداءٌ خفيفٌ مفتاحٌ وقيمة**،
         **وقبل تعبئةِ `‎/api/genres` يُرجع فراغاً** فتُقرأ الشبكتان
         أبجديّتين بلا مجموعاتٍ ولا ينكسر شيء. */
    getFollowGenresOf(profile.id),
    isMe || opts.recordView === false ? Promise.resolve() : recordProfileView(profile.id),
    /* 🆕 T663 — **ثلاثُ قراءاتٍ كانت تُنتظر واحدةً بعد أخرى صارت في الموجة** (قياسُ ٣٠ نوفمبر على ملفّ أحمد: كلُّ نداءٍ
       للقاعدة دون ٨٠ms في المتوسّط، والردُّ ٠٫٨–١٫٥ث — فالثمنُ عددُ الرحلات المتتالية لا بطءُ واحدةٍ منها). لا تعتمد
       واحدةٌ منها على ناتج الموجة: الحظرُ يعرف الطرفين، وحالةُ مكتبة القارئ له وحدَه، والمراتبُ بمعرّف صاحب الملفّ. */
    blockP,
    getLibState().catch(() => undefined),
    getWeeklyRanks(profile.id),
  ]);
  lap("wave");

  /* 🆕 T663 — **«وين واصل» مع الترجمة لا بعدها**: معرّفاتُه من الصفوف الخام نفسِها (الترجمةُ تبدّل العنوانَ والملصق لا
     الصفوف)، والرؤيةُ من علاقةِ الموجة وحظرِها — فلا سببَ لرحلةٍ خامسةٍ في آخر الدالّة. */
  const canView = (isMe || !profile.is_private || relation.following) && !block.either;
  const progressOf = (f: { tmdb_id: number; aired_episodes?: number | null; total_episodes?: number | null }) => {
    const aired = f.aired_episodes ?? f.total_episodes ?? 0;
    const w = Math.min(watched.byShow.get(f.tmdb_id) ?? 0, aired || Infinity);
    return aired > 0 ? Math.round((w / aired) * 100) : 0;
  };
  /* **بترتيب العرض نفسِه** (مسلسلاتٌ بترتيب صاحبها ثمّ الأنمي): `profileNextEpisodes` يأخذ أوّلَ ٨٠ معرّفاً، فترتيبٌ
     غيرُ ترتيب الصفّ يُسقط القرصَ عن بطاقاتِ أوّله في ملفٍّ فيه أكثرُ من ٨٠ عملاً جارياً (المراجعةُ الخارجيّة ٣٠ نوفمبر) */
  const nextIds = () => {
    const tvRaw = rawFollows.filter((f) => f.media_type === "tv" && !f.dropped && (watched.byShow.get(f.tmdb_id) ?? 0) > 0);
    const anime = (f: { media_type: "tv" | "movie"; tmdb_id: number }) => !!animeFlags.get(artKey(f.media_type, f.tmdb_id));
    const key = (f: { tmdb_id: number }) => sectionKeyOf.show(f.tmdb_id);
    return [
      ...applySectionOrder(tvRaw.filter((f) => !anime(f)), prefs.sectionOrder.shows, key),
      ...applySectionOrder(tvRaw.filter(anime), prefs.sectionOrder.anime, key),
    ]
      .filter((f) => progressOf(f) < 100)
      .map((f) => f.tmdb_id);
  };
  /* 🆕 T921 («١ب») — مرحلةُ `names` تنتظر اثنين معاً، فلا يُعرف أيُّهما أبطأ: مدّةُ كلٍّ منهما من بداية الانتظار تُكتب جزءاً */
  const tNames = performance.now();
  const nextEpP = (canView
    ? profileNextEpisodes(
        profile.id,
        nextIds(),
      )
    : Promise.resolve(new Map<number, { s: number; e: number }>())
  ).finally(() => opts.span?.("nxt", performance.now() - tNames));
  void Promise.all([ratingsL, followsL, favoritesL, personaL])
    .finally(() => opts.span?.("tr", performance.now() - tNames))
    .catch(() => {});

  /* ملفّ غيرك قد يكون كُتب بلغةٍ غير لغتك — العناوين تُترجَم عند العرض
     (D-048) فلا تُقرأ صفحةٌ نصفها عربي ونصفها إنجليزي */
  /* 🆕 المهمّة ٨٦٢ — الترجمةُ بدأت مع وصول كلِّ صفٍّ في الموجة (`*L` أعلاه)؛ هنا يُنتظر ما بقي منها فقط */
  const [nextEp, ratings, follows, favorites, personaReviews] = await Promise.all([nextEpP, ratingsL, followsL, favoritesL, personaL]);
  lap("names");

  /* استبدالٌ في مصدرٍ واحد: كل أقسام البروفايل تُبنى من هذين الصفّين،
     فلا تُلمس بطاقةٌ واحدة */
  if (profileArt.size) {
    for (const f of follows) {
      const a = profileArt.get(artKey(f.media_type, f.tmdb_id));
      if (a?.poster_path) f.poster_path = a.poster_path;
    }
    for (const r of ratings) {
      const a = profileArt.get(artKey(r.media_type, r.tmdb_id));
      if (a?.poster_path) r.poster_path = a.poster_path;
    }
    for (const f of favorites) {
      const a = profileArt.get(artKey(f.media_type, f.tmdb_id));
      if (a?.poster_path) f.poster_path = a.poster_path;
    }
  }

  /* غلاف «حساب خاص»: الحارس الحقيقي في SQL (can_view_profile يفرغ الدوال
     لغير المتابِع — profile_visibility.sql)، وهذا الشرط للعرض فقط: نرسم
     قفلاً صريحاً بدل أصفارٍ تبدو عطلاً. طلبُ متابعةٍ معلّق لا يفتح شيئاً. */
  /* 🆕 والحظرُ في أيِّ اتّجاهٍ يقفل كالحساب الخاصّ — و`blocked` يقول للرسم أيَّ قفلٍ يُكتب */
  const blocked = { byMe: block.byMe, me: block.either && !block.byMe };

  /* «عندك» على ملصق المراجعة — مفاتيحُ مكتبة **القارئ** لا صاحبِ الصفحة */
  const myLibKeys = new Set(
    myLibRows.map((f) => `${f.media_type}-${f.tmdb_id}`),
  );
  /* ✅ 🆕 **والخيطُ يقول أربعةً لا واحداً** (D-850): **`myLibKeys` تجيب
     «عندك أم لا»** — **وتبويبُ المراجعات يلبس بطاقةَ المجتمع نفسَها**
     (D-583) **فيرث عطلَها نفسَه**: سماويُّ «لم يبدأ» فوق مراجعةٍ لعملٍ
     انتهيتَ منه. **والحالةُ حالةُ القارئ لا صاحبِ الصفحة**، كالمفاتيح
     فوقها حرفاً. */

  /* 🆕 **صفوفُ النشاط بلبوس شاشة `/activity`** (D-586) — **الإثراءُ
     وصفةُ صفحة النشاط حرفاً**: كلُّ صفٍّ يحمل اسمَه يتبرّع به لغيره،
     **والمتابعاتُ والتقييماتُ هنا مترجمةٌ أصلاً** (D-048) فيتقدّم
     اسمُها على المخزَّن في الصفّ. */
  const actMeta = new Map<string, { title: string; poster: string | null }>();
  for (const f of follows) {
    actMeta.set(`${f.media_type}-${f.tmdb_id}`, {
      title: f.title,
      poster: f.poster_path,
    });
  }
  for (const r of ratings) {
    const key = `${r.media_type}-${r.tmdb_id}`;
    if (!actMeta.has(key) && r.title)
      actMeta.set(key, { title: r.title, poster: r.poster_path });
  }
  /* 🆕 T525 — نصُّ «راجَع» تحت صفِّه («٣أ»): من صفوف `ratings` المقروءة أعلاه بحارسها (`user_ratings`) — **لا نداءَ ولا هجرة**:
     صفُّ النشاط نفسُه لا يحمل إلّا «فيه مراجعة»، والنصُّ هو ما يعرضه تبويبُ «المراجعات» لهذا القارئ أصلاً. والمخفيُّ لا صفَّ
     نشاطٍ له (`profile_activity` تُسقطه) فلا يُلصق نصُّه بشيء. */
  const reviewOf = new Map<string, { review: string | null; spoiler: boolean }>();
  for (const r of ratings) {
    if (r.review?.trim())
      reviewOf.set(`${r.media_type}-${r.tmdb_id}`, { review: reviewExcerpt(r.review), spoiler: !!r.has_spoiler });
  }
  const activityItems: ActivityItem[] = activityRows.map((r, i) => {
    const info = actMeta.get(`${r.mediaType}-${r.tmdbId}`);
    const written = r.kind === "review" ? reviewOf.get(`${r.mediaType}-${r.tmdbId}`) : undefined;
    return {
      id: `${r.kind}-${r.mediaType}-${r.tmdbId}-${r.at}-${i}`,
      kind: r.kind,
      at: r.at,
      mediaType: r.mediaType,
      tmdbId: r.tmdbId,
      title: info?.title ?? r.title ?? `#${r.tmdbId}`,
      poster: posterUrl(info?.poster ?? r.posterPath ?? null, "w185"),
      season: r.season ?? null,
      episode: r.episode ?? null,
      rating: r.rating ?? null,
      listName: r.listName ?? null,
      ...(written ? { review: written.review, spoiler: written.spoiler } : {}),
    };
  });
  /* النبذة تتبع الاسم في الإخفاء — والقطع منفَّذٌ في `public_profiles`
     نفسه لا هنا (profile_bio.sql)؛ هذا السطر حارسٌ ثانٍ لا أوّل */
  const bioText = profile.hide_name ? null : cleanBio(profile.bio);

  /* 🆕 **مرتبتُه في أوائل الأسبوع** (D-835) — **قراءةٌ واحدةٌ مخبَّأةٌ
     للطلب** (ثلاثةُ صفوفٍ من دالّةِ definer)، **والفراغُ يعني ألّا
     شارةَ تُرسم** لا صفراً يُعرض. */
  /* 🆕 **سجلُّ مراتبِه كلِّه لا مرتبةُ الأسبوع الأخير** (D-838):
     **الشارةُ صارت تصف حسابَه لا أسبوعَه** — والحجّةُ في
     `WeeklyRanksDoor`. */
  /* 🆕 **حسابُ X الموثَّق** (D-839) — **الموثَّقُ وحدَه يُعرض**:
     **معرّفٌ بلا `x_verified_at` كلامٌ لا دليل** — **وقد كان يُكتب
     باليد قبل اليوم**، **فصفٌّ قديمٌ لا يُرقّى بالسكوت** (D-063). */
  const xHandle = profile.x_verified_at
    ? (sanitizeSocials(profile.socials).x ?? null)
    : null;
  const xUrl = socialUrl("x", xHandle);

  /* 🆕 **وترتيبُ صاحب الصفحة يُطبَّق عند القراءة** (D-581): المحفوظُ في
     `profile_prefs.sectionOrder` أوّلاً بترتيبه، **وما أُضيف بعد آخرِ
     ترتيبٍ يُذيَّل بترتيبه الطبيعيّ** فلا يختفي. */
  const secOrder = prefs.sectionOrder;
  /* 🆕 **والأنمي يخرج من «مسلسلات» إلى قسمه** (D-941): القسمةُ بالعلَم أوّلاً
     (`animeFlags`، D-182) كما في المفضّلة — **وعملٌ واحدٌ لا يظهر في صفَّين.**
     ⚖️ 🆕 **والعدُّ انقسم مع العرض** (D-941c، طلبُ أحمد: «أضف أنمي على اليمين
     قبل الإحصائيات»): خانةُ «مسلسلات» تعدّ ما في صفّها وخانةُ «أنمي» ما في
     صفّها — **رقمٌ فوق صفٍّ لا يطابقه يكذب** (D-217). */
  /* 🆕 T523 — **الملفُّ يعرض ما شاهده لا ما ينوي مشاهدتَه** (أحمد ٢٢ نوفمبر: «تو واتش ابغى اشوف .. انا لسى ما شفته · فالملف الشخصي
     المفترض اعمال انا شفتها او قاعد اشوفها»، «١٨ أ»): المسلسلُ والأنمي بحلقةٍ واحدةٍ على الأقلّ، والفيلمُ مشاهَد — وما لم يبدأه
     يبقى في «To Watch» عنده. والخاناتُ تعدّ الصفوفَ نفسَها (D-941c: رقمٌ فوق صفٍّ لا يطابقه يكذب). */
  const tvAll = follows.filter((f) => f.media_type === "tv" && !f.dropped && (watched.byShow.get(f.tmdb_id) ?? 0) > 0);
  const isAnime = (f: { media_type: "tv" | "movie"; tmdb_id: number }) =>
    !!animeFlags.get(artKey(f.media_type, f.tmdb_id));
  const tvFollows = applySectionOrder(
    tvAll.filter((f) => !isAnime(f)),
    secOrder.shows,
    (f) => sectionKeyOf.show(f.tmdb_id),
  );
  const animeFollows = applySectionOrder(
    tvAll.filter(isAnime),
    secOrder.anime,
    (f) => sectionKeyOf.show(f.tmdb_id),
  );
  const movieFollows = applySectionOrder(
    follows.filter((f) => f.media_type === "movie" && !f.dropped && watched.movies.has(f.tmdb_id)),
    secOrder.movies,
    (f) => sectionKeyOf.movie(f.tmdb_id),
  );
  const artistsOrdered = applySectionOrder(artists, secOrder.artists, (a) =>
    sectionKeyOf.artist(a.person_id),
  );
  /* **وقوائمُه بترتيبه في البابين** — قسمُ النظرة العامّة وتبويبُ
     «قوائم» يقرآن المصفوفةَ نفسَها، **وترتيبان لشيءٍ واحدٍ خلل** (D-152) */
  const listsOrdered = applySectionOrder(publicLists, secOrder.lists, (l) =>
    sectionKeyOf.list(l.id),
  );
  /* 🗑️ ⚖️ **وسطرُ اللقب ونظامُ المستوى حُذفا بحكمه** (D-807: «احذف
     نظام الليفل بالكامل، وكذلك اللقب الي تحت الصورة — ما لهم داعي
     وزحمة على الفاضي»). ⚖️ **نقضٌ صريحٌ لـD-561** (التي وُلد فيها
     السطر) **ولـD-601** (التي وسّطته). */

  /* ⚖️ 🆕 **بابُ «وش باقي يتفرج» غادر البروفايل** (D-561، نقضٌ مُعلَنٌ
     لبقيّةِ D-438).

     **وD-438 أبقته بحجّةٍ صحيحةٍ في حينها**: «بابٌ يُفتح لا يُحذف لأن
     مكانَه تبدّل» — **يومَ لم يكن له مكانٌ آخر.** **وD-559 أعطته
     مكاناً دائماً**: «للمشاهدة» صارت **بطاقةً في قائمة الليستات**
     يُشغّلها صاحبُها ويُطفئها. **فصار البابُ الثاني نسخةً**، **ونسخةٌ
     ثانيةٌ لفعلٍ واحدٍ خللٌ** (القاعدة ٣). **والصفُّ الذي كان يحمله
     صار ثلاثةَ عناصرَ كما رسمها أحمد: اللقب · متابَعون · متابِعون.**

     🆕 **ومكانَه: المفضّلةُ تنقسم ثلاثةَ صفوفٍ** (تصميمُ أحمد:
     «Shows · Movies · Anime»). **والأنمي ليس نوعَ وسيطٍ ثالثاً عندنا**
     بل **علَمٌ على المتابعة** (D-182) — **فالقسمةُ بالعلَم أوّلاً ثم
     بالنوع**، **وعملٌ واحدٌ لا يظهر في صفَّين.** */
  const favAnime = favorites.filter((f) =>
    animeFlags.get(artKey(f.media_type, f.tmdb_id)),
  );
  const favRest = favorites.filter(
    (f) => !animeFlags.get(artKey(f.media_type, f.tmdb_id)),
  );
  const favShows = favRest.filter((f) => f.media_type === "tv");
  const favMovies = favRest.filter((f) => f.media_type === "movie");
  /* **وعاءُ الدمج** (D-567): مفاتيحُ المفضّلة كلِّها **بترتيبها الحاليّ
     كما جاءت من `profile_favorites`** (`sort_order` أوّلاً) — **فورقةُ
     نوعٍ واحدٍ تُعيد ترتيبَه داخل خاناته ولا تمسّ جيرانه.** */
  const favKeys = favorites.map((f) => `${f.media_type}-${f.tmdb_id}`);

  /* 🆕 **وأيُّهما أوّلاً — بترتيبِ صاحب الصفحة** (D-564، طلبُ أحمد:
     «أبغى أرتّب الأفلام والمسلسلات وش يظهر أوّل»).

     **ولا مفتاحَ جديد**: **`prefs.order` هو مكانُ هذا السؤال منذ
     D-129** — قائمةُ السحب في «تخصيص الصفحات ← البروفايل». **وثاني
     إعدادٍ لترتيبٍ واحدٍ خللٌ** (القاعدة ٦)، **ومن رتّب أقسامَه مرّةً
     يتوقّع أن يُطاع في كلِّ مكانٍ تُعرض فيه.**

     ⚠️ **والأنمي يذيّلهما دائماً**: **ليس قسماً في السجلّ** (لا مفتاحَ
     له في `PROFILE_SECTIONS`)، **وإقحامُه فيه كان سيُخفيه عن كلِّ من
     رتّب أقسامَه قبل اليوم** — ترتيبُه المحفوظُ لا يحوي المفتاحَ
     الجديد، **فيُقرأ الغيابُ إخفاءً** (D-152). */
  const favOrder = (["shows", "movies"] as const).slice().sort((a, b) => {
    const ia = prefs.order.indexOf(a);
    const ib = prefs.order.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });


  /* ===== ترتيبان من نفس الصفوف — بلا نداءٍ ثانٍ (D-438) =====
     **«الأعلى تقييماً» بالرقم، و«النشاط الأخير» بالزمن** — **والمصدرُ
     `ratings` نفسُه** المقروءُ أعلاه. **ونسخةٌ قبل الفرز** لأن `sort`
     تُبدّل المصفوفةَ في مكانها ويقرؤها قسمان. */
  const topRated = [...ratings].sort((a, b) => b.rating - a.rating);
  /* ⚖️ **و«النشاط الأخير» المشتقُّ من التقييمات سقط** (D-586): التبويبُ
     صار يقرأ السجلَّ الكاملَ من `profile_activity` — **وترتيبان لشيءٍ
     واحدٍ خلل** (D-152). */
  /* ⚖️ 🆕 **والتبويبُ صار يعرض التقييمَ ولو بلا سطرٍ معه** (D-587، طلبُ
     أحمد بلقطة: «وهنا اعرض كذلك التقييم حتى الي بدون تعليق») —
     **المصدرُ `ratings` كلُّه**، والنجمةُ وحدَها فعلٌ يستحقّ صفَّه
     (وهو عُرفُ خطِّ المجتمع نفسِه: صفُّ `rate` بلا متن). **والمتنُ
     يُرسم لمن كتبه وحدَه** — لا فقرةَ فارغةً تحت النجمة. */
  const reviewsNewest = [...ratings, ...personaReviews]
    .filter((r) => r.rating != null || r.review?.trim())
    .sort((a, b) => (b.updated_at ?? "").localeCompare(a.updated_at ?? ""));

  /* 🆕 T523 — **«وين واصل»: قرصُ الحلقة التالية كالمكتبة** («١٩ مثل ف المكتبة») لما لم يكتمل، بحلقات صاحب الملفّ
     (`profileNextEpisodes`، الهجرة ٢٦٢) — ولمن يرى الملفَّ وحدَه (`canView`)، فالحسابُ الخاصُّ لا يُدفع له نداء */
  const withProgress = (f: (typeof tvAll)[number]) => {
    const progress = progressOf(f);
    return {
      id: f.tmdb_id,
      title: f.title,
      posterPath: f.poster_path,
      progress,
      next: progress < 100 ? (nextEp.get(f.tmdb_id) ?? null) : null,
    };
  };
  const shows = tvFollows.map(withProgress);
  /* **والأنمي بخيط التقدّم نفسِه** — مسلسلٌ في كلِّ شيءٍ إلا الصفَّ الذي يسكنه (D-941) */
  const anime = animeFollows.map(withProgress);

  return {
    me,
    profile,
    isMe,
    prefs,
    /* 🆕 D-1488 — بطاقةُ «خصّص ملفك» آخرَ «نظرة عامة»: لصاحب الملفّ وحدَه، ما لم يرتّب تبويباتِه وأقسامَه بيده */
    customizeHint: isMe && profileLayoutUntouched(profile.profile_prefs),
    wants,
    canView,
    blocked,
    myLibKeys,
    myState,
    actMeta,
    activityItems,
    bioText,
    weeklyRanks,
    xHandle,
    xUrl,
    secOrder,
    tvAll,
    isAnime,
    tvFollows,
    animeFollows,
    movieFollows,
    artistsOrdered,
    listsOrdered,
    favAnime,
    favRest,
    favShows,
    favMovies,
    favKeys,
    favOrder,
    topRated,
    reviewsNewest,
    withProgress,
    shows,
    anime,
    rawRatings,
    stats,
    relation,
    rawFollows,
    watched,
    publicLists,
    artists,
    rawFavorites,
    profileArt,
    animeFlags,
    favListId,
    reviewLikes,
    myLibRows,
    activityRows,
    savedLists,
    followGenres,
    ratings,
    follows,
    favorites,
  };
}

export type ProfileCore = NonNullable<Awaited<ReturnType<typeof loadProfile>>>;

/**
 * 🆕 T510 — **النبذةُ بلا رموزٍ خفيّة** (لقطةُ أحمد ٢٢ نوفمبر: «Just a cinephile ￼» — مربّعُ «OBJ» في آخرها): رمزُ الكائن
 * المستبدَل (U+FFFC) يتركه لصقٌ من تطبيقٍ آخر مكانَ صورةٍ أو ملصق، فيُرسم مربّعاً. يُحذف هو والمسافاتُ الصفريّة (U+200B ·
 * U+2060 · U+FEFF) ومحارفُ التحكّم — عدا السطر الجديد. ويبقى الوصلُ والفصلُ الصفريّان (U+200C · U+200D) لأنّ الإيموجي المركّب
 * والفارسيّة يحتاجانهما. نبذةٌ لا يبقى منها شيءٌ لا تُرسم.
 */
export function cleanBio(bio: string | null | undefined): string | null {
  if (!bio) return null;
  const out = bio.replace(/[\uFFFC\u200B\u2060\uFEFF\u0000-\u0009\u000B-\u001F\u007F]/g, "").trim();
  return out || null;
}
