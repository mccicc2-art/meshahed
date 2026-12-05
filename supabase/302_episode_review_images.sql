-- ============================================================
--  ٣٠٢ — صورُ مراجعة الحلقة وتقييمُ لوبز للحلقة (T788 · أحمد ٥ ديسمبر:
--  «في الصور إذا بحط صوره في مراجعه حلقة فقط يظهر لي صور من تلك الحلقة» ·
--  «صفحة المسلسل … لازم فيه تقييم المجتمع يظهر للحلقة» · «أ» · «نفذ»)
--
--  ١) `episode_ratings.images` كـ`ratings.images` (الهجرة ٣٠٠) حرفاً: حتى أربع، مسارُ صورةٍ من TMDB أو معرّفُ GIF —
--     والكاتبُ (`/api/v1/track/episode-rate`) يفحص الشكلَ والعدد؛ ولوحةُ الاختيار تعرض صورَ تلك الحلقة وحدها.
--  ٢) `episode_image_reviews` بحارس `episode_reviews` (الهجرة ٢٩٩) حرفاً، تعيد مَن له صورٌ فقط بأعمدتها
--     وصورِه، فمراجعةُ الصور بلا نصّ تُدمج في القائمة — دالّةٌ ثانيةٌ لا تعديلُ أعمدة الأولى (تغييرُها يحتاج حذفها).
--  ٣) `episode_rating_stats`: **متوسّطٌ وعددٌ لا صفوف** — تقييماتُ الناس محميّةٌ بسياسة الصفّ فلا تُقرأ مباشرة، والمجموعُ لا يكشف أحداً.
--     الحسابُ الخاصّ يُحسب في المجموع كما في متوسّط العمل (`title_rating_bins`) — رقمٌ بلا اسم.
--
--  الرجوع:
--    drop function if exists public.episode_rating_stats(integer, integer, integer);
--    drop function if exists public.episode_image_reviews(integer, integer, integer);
--    alter table public.episode_ratings drop constraint if exists episode_ratings_images_shape;
--    alter table public.episode_ratings drop column if exists images;
-- ============================================================

alter table public.episode_ratings
  add column if not exists images jsonb not null default '[]'::jsonb;

alter table public.episode_ratings drop constraint if exists episode_ratings_images_shape;
alter table public.episode_ratings
  add constraint episode_ratings_images_shape
  check (jsonb_typeof(images) = 'array' and jsonb_array_length(images) <= 4);

-- أعمدةُ `episode_reviews` نفسُها ثمّ الصور: مراجعةٌ بصورٍ بلا نصّ تظهر في القائمة كذلك (مراجعةُ T788).
create or replace function public.episode_image_reviews(p_show integer, p_season integer, p_episode integer)
returns table (
  id uuid,
  nickname text,
  username text,
  avatar_url text,
  hide_name boolean,
  rating smallint,
  review text,
  updated_at timestamptz,
  has_spoiler boolean,
  images jsonb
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
         coalesce(r.review, ''),
         r.updated_at,
         coalesce(r.has_spoiler, false),
         r.images
    from public.episode_ratings r
    join public.profiles p on p.id = r.user_id
   where r.show_tmdb_id = p_show
     and r.season_number = p_season
     and r.episode_number = p_episode
     and jsonb_array_length(r.images) > 0
     and public.can_view_profile(r.user_id)
     and (auth.uid() is null or auth.uid() = r.user_id or not coalesce(public.is_blocked(auth.uid(), r.user_id), false))
   order by r.updated_at desc
   limit 50;
$$;

create or replace function public.episode_rating_stats(p_show integer, p_season integer, p_episode integer)
returns table (avg numeric, votes integer)
language sql
stable
security definer
set search_path = public
as $$
  select round(avg(r.rating)::numeric, 1), count(*)::integer
    from public.episode_ratings r
   where r.show_tmdb_id = p_show
     and r.season_number = p_season
     and r.episode_number = p_episode
     and r.rating is not null;
$$;

revoke all on function public.episode_image_reviews(integer, integer, integer) from public;
revoke all on function public.episode_rating_stats(integer, integer, integer) from public;
grant execute on function public.episode_image_reviews(integer, integer, integer) to anon, authenticated;
grant execute on function public.episode_rating_stats(integer, integer, integer) to anon, authenticated;
