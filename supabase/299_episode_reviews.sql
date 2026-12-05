-- ============================================================
--  ٢٩٩ — episode_reviews(show, season, episode) — **مراجعاتُ الحلقة في صفحتها** (T782)
--
--  أحمد ٥ ديسمبر ٢٠٢٦: «الحلقات مالها تقييم مجتمع و لا لها صفحة خاصة بالحلقة
--  فماتقدر تشوف آراء الناس عن الحلقة» ثمّ «١ب» (صفحةٌ كاملة) و«نفذ».
--
--  لماذا دالّة: سياسةُ `episode_ratings` «صاحبه وحدَه» (own episode ratings)، فمراجعاتُ
--  غيرك عن الحلقة تحتاج بابَ قراءةٍ بحارس. **الحارسُ حارسُ `title_reviews` حرفاً**:
--  `can_view_profile` (الحسابُ العامّ، أو تتابعه، أو هو أنت) و`hide_name` يُخفي الاسمَ والصورة،
--  ويزيد عليه الحظرُ في الاتّجاهين (`is_blocked`، كقراءات المجتمع في ١٣٥).
--  **ما يُعاد**: من كتب نصّاً (التقييمُ برقمٍ وحده لا يظهر هنا — الصفحةُ للمراجعات)، والكاشفةُ
--  تُعاد بنصّها ورايتها والتطبيقُ يخفيها حتى يؤشّر القارئُ الحلقة (كمراجعات العمل).
--  قراءةٌ وحدَها، خمسون صفّاً سقفاً.
--
--  الفهرس: المفتاحُ الأساسيّ يبدأ بـ`user_id`، فقراءةُ «كلِّ من راجع هذه الحلقة» كانت ستمسح الجدولَ كلَّه.
--  فهرسٌ على الحلقة يجعلها قفزةً واحدة مهما كبر الجدول (مراجعةُ T782).
--
--  الرجوع:
--    drop function if exists public.episode_reviews(integer, integer, integer);
--    drop index if exists public.episode_ratings_episode_idx;
-- ============================================================

create index if not exists episode_ratings_episode_idx
  on public.episode_ratings (show_tmdb_id, season_number, episode_number, updated_at desc);

create or replace function public.episode_reviews(p_show integer, p_season integer, p_episode integer)
returns table (
  id uuid,
  nickname text,
  username text,
  avatar_url text,
  hide_name boolean,
  rating smallint,
  review text,
  updated_at timestamptz,
  has_spoiler boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select r.user_id,
         case when coalesce(p.hide_name, false) then null else p.nickname end,
         case when coalesce(p.hide_name, false) then null else p.username end,
         case when coalesce(p.hide_name, false) then null else p.avatar_url end,
         coalesce(p.hide_name, false),
         r.rating,
         r.review,
         r.updated_at,
         coalesce(r.has_spoiler, false)
    from public.episode_ratings r
    join public.profiles p on p.id = r.user_id
   where r.show_tmdb_id = p_show
     and r.season_number = p_season
     and r.episode_number = p_episode
     and nullif(btrim(coalesce(r.review, '')), '') is not null
     and public.can_view_profile(r.user_id)
     and (auth.uid() is null or auth.uid() = r.user_id or not coalesce(public.is_blocked(auth.uid(), r.user_id), false))
   order by r.updated_at desc
   limit 50;
$$;

revoke all on function public.episode_reviews(integer, integer, integer) from public;
grant execute on function public.episode_reviews(integer, integer, integer) to anon, authenticated;
