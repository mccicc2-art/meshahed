-- ============================================================
--  ٣٠٣ — مراجعةُ الحلقة بالصور في نشاط المجتمع (T790 · أحمد ٦ ديسمبر: «مراجعه الحلقة تظهر في المجتمع و في النشاط» · «٣أ» · «نفذ»)
--
--  ١) `following_activity_v2` (الشكلان: الخطُّ القديمُ بلا وسيط، والصفحاتُ `p_before/p_limit` من الهجرة ٢٢٧):
--     صفُّ `ep_rate` كان يشترط النصّ؛ صار **نصّاً أو صوراً** (`episode_ratings.images`، الهجرة ٣٠٢) — فمراجعةُ الحلقة بصورها
--     وحدَها تظهر لمن يتابعك. لا شيءَ غيرُ هذا الشرط تغيّر في الدالّتين، ولا نوعُ الإرجاع (فـ«create or replace» يكفي).
--  ٢) `feed_episode_images(p_keys jsonb)`: صورُ صفوف `ep_rate` الظاهرة في الخطّ — نداءٌ واحدٌ للخطّ كلِّه، بمفاتيح
--     `[{u, s, se, e}]` (الكاتب · المسلسل · الموسم · الحلقة)، بحارس `episode_image_reviews` (الهجرة ٣٠٢) حرفاً:
--     ملفُّه يُرى ولا حظر — وصاحبُها يرى صوره. حتى مئة مفتاح.
--
--  ٣) `community_episode_reviews(p_before, p_limit)`: **مراجعاتُ الحلقات في «النشاط» للمجتمع كلِّه** — خطُّ التطبيق يقرأ
--     `community_activity` (مراجعاتُ الأعمال والقوائم وحدَها، بلا عمود `kind`)، فلم يصله صفُّ `ep_rate` قطّ؛ ومفتاحُ «من أتابع»
--     ترشيحٌ في التطبيق فوقه. دالّةٌ ثالثةٌ بشكل صفِّ `following_activity_v2` حرفاً تُدمج في الخطّ بمؤشّره (`mergeFeedStreams`)
--     بدل تغيير نوع إرجاع `community_activity` (يحتاج حذفَها). الحارسُ حارسُ ٣٠٢: ملفُّه يُرى ولا حظر؛ والزائرُ يقرؤها كما يقرأ
--     `community_activity` (الهجرة ١٣٥). صفٌّ لكلّ (شخص + مسلسل + يوم) — الأحدثُ ممثِّلُه والعددُ معه — آخرَ ثلاثين يوماً.
--
--  الرجوع:
--    drop function if exists public.community_episode_reviews(timestamp with time zone, integer);
--    drop function if exists public.feed_episode_images(jsonb);
--    والدالّتان بشرط النصّ وحدَه: أعد `nullif(btrim(coalesce(er.review, '')), '') is not null` مكانَ الشرط الجديد.
-- ============================================================

create or replace function public.following_activity_v2(p_before timestamp with time zone, p_limit integer default 30)
returns table(id uuid, nickname text, username text, avatar_url text, hide_name boolean, kind text, tmdb_id integer, media_type text, rating smallint, review text, title text, poster_path text, day date, episode_count integer, top_season integer, at timestamp with time zone, has_spoiler boolean, ep_season integer, ep_episode integer, ep_count integer)
language sql
stable security definer
set search_path to 'public'
as $function$
with bounds as (
  select coalesce(p_before, now()) as hi, coalesce(p_before, now()) - interval '30 days' as lo
),
circle as (
  select uf.following_id as uid
  from public.user_follows uf
  where auth.uid() is not null
    and uf.follower_id = auth.uid()
    and public.can_view_profile(uf.following_id)
    and not public.is_blocked(auth.uid(), uf.following_id)
),
eprs as (
  select er.user_id, er.show_tmdb_id, (er.updated_at)::date as day, er.season_number, er.episode_number, er.rating,
         er.review, er.has_spoiler, er.updated_at,
         row_number() over (partition by er.user_id, er.show_tmdb_id, (er.updated_at)::date order by er.updated_at desc) as rn,
         count(*) over (partition by er.user_id, er.show_tmdb_id, (er.updated_at)::date) as n
  from public.episode_ratings er
  join circle c on c.uid = er.user_id, bounds b
  where er.updated_at >= b.lo and er.updated_at < b.hi
    and (nullif(btrim(coalesce(er.review, '')), '') is not null or jsonb_array_length(er.images) > 0)
),
ev as (
  select r.user_id as uid, 4 as pri, 'rate'::text as kind, r.tmdb_id, r.media_type, r.rating, r.review, r.title, r.poster_path,
         (r.updated_at)::date as day, 0 as episode_count, 0 as top_season, r.updated_at as at,
         coalesce(r.has_spoiler, false) as has_spoiler,
         null::integer as ep_season, null::integer as ep_episode, null::integer as ep_count
  from public.ratings r
  join circle c on c.uid = r.user_id, bounds b
  where r.updated_at >= b.lo and r.updated_at < b.hi and coalesce(r.hidden, false) = false and r.imported_from is null
    and nullif(btrim(coalesce(r.review, '')), '') is not null
  union all
  select e.user_id, 3, 'ep_rate', e.show_tmdb_id, 'tv', e.rating, e.review, f.title, f.poster_path, e.day, 0,
         e.season_number::integer, e.updated_at,
         e.has_spoiler and not exists (
           select 1 from public.watched_episodes me
           where me.user_id = auth.uid() and me.show_tmdb_id = e.show_tmdb_id
             and me.season_number = e.season_number and me.episode_number = e.episode_number
         ),
         e.season_number::integer, e.episode_number::integer, e.n::integer
  from eprs e
  join public.follows f on f.user_id = e.user_id and f.tmdb_id = e.show_tmdb_id and f.media_type = 'tv'
  where e.rn = 1
)
select
  e.uid,
  case when coalesce(p.hide_name, false) then null else p.nickname end,
  case when coalesce(p.hide_name, false) then null else p.username end,
  case when coalesce(p.hide_name, false) then null else p.avatar_url end,
  coalesce(p.hide_name, false),
  e.kind, e.tmdb_id, e.media_type, e.rating, e.review, e.title, e.poster_path, e.day,
  e.episode_count, e.top_season, e.at, e.has_spoiler, e.ep_season, e.ep_episode, e.ep_count
from ev e
join public.profiles p on p.id = e.uid
order by e.at desc
limit least(greatest(coalesce(p_limit, 30), 1), 60);
$function$;

create or replace function public.following_activity_v2()
returns table(id uuid, nickname text, username text, avatar_url text, hide_name boolean, kind text, tmdb_id integer, media_type text, rating smallint, review text, title text, poster_path text, day date, episode_count integer, top_season integer, at timestamp with time zone, has_spoiler boolean, ep_season integer, ep_episode integer, ep_count integer)
language sql
stable security definer
set search_path to 'public'
as $function$
with circle as (
  select uf.following_id as uid
  from public.user_follows uf
  where auth.uid() is not null
    and uf.follower_id = auth.uid()
    and public.can_view_profile(uf.following_id)
    and not public.is_blocked(auth.uid(), uf.following_id)
),
adds as (
  select f.user_id, f.tmdb_id, f.media_type, f.title, f.poster_path, f.added_at,
         count(*) over (partition by f.user_id, (f.added_at)::date) as day_adds
  from public.follows f
  join circle c on c.uid = f.user_id
  where f.added_at >= now() - interval '30 days' and coalesce(f.dropped, false) = false
),
/* تقييماتُ الحلقات المكتوبة أو المصوّرة — الأحدثُ في اليوم يمثّله، والعددُ معه */
eprs as (
  select er.user_id, er.show_tmdb_id, (er.updated_at)::date as day, er.season_number, er.episode_number, er.rating,
         er.review, er.has_spoiler, er.updated_at,
         row_number() over (partition by er.user_id, er.show_tmdb_id, (er.updated_at)::date order by er.updated_at desc) as rn,
         count(*) over (partition by er.user_id, er.show_tmdb_id, (er.updated_at)::date) as n
  from public.episode_ratings er
  join circle c on c.uid = er.user_id
  where er.updated_at >= now() - interval '30 days'
    and (nullif(btrim(coalesce(er.review, '')), '') is not null or jsonb_array_length(er.images) > 0)
),
ev as (
  select r.user_id as uid, 4 as pri, 'rate'::text as kind, r.tmdb_id, r.media_type, r.rating, r.review, r.title, r.poster_path,
         (r.updated_at)::date as day, 0 as episode_count, 0 as top_season, r.updated_at as at,
         coalesce(r.has_spoiler, false) as has_spoiler,
         null::integer as ep_season, null::integer as ep_episode, null::integer as ep_count
  from public.ratings r
  join circle c on c.uid = r.user_id
  where r.updated_at >= now() - interval '30 days' and coalesce(r.hidden, false) = false and r.imported_from is null
  union all
  select e.user_id, 3, 'ep_rate', e.show_tmdb_id, 'tv', e.rating, e.review, f.title, f.poster_path, e.day, 0,
         e.season_number::integer, e.updated_at,
         e.has_spoiler and not exists (
           select 1 from public.watched_episodes me
           where me.user_id = auth.uid() and me.show_tmdb_id = e.show_tmdb_id
             and me.season_number = e.season_number and me.episode_number = e.episode_number
         ),
         e.season_number::integer, e.episode_number::integer, e.n::integer
  from eprs e
  join public.follows f on f.user_id = e.user_id and f.tmdb_id = e.show_tmdb_id and f.media_type = 'tv'
  where e.rn = 1
  union all
  select w.user_id, 3, 'movie', w.movie_tmdb_id, 'movie', null::smallint, null::text, f.title, f.poster_path,
         (w.watched_at)::date, 0, 0, w.watched_at, false, null, null, null
  from public.watched_movies w
  join circle c on c.uid = w.user_id
  join public.follows f on f.user_id = w.user_id and f.tmdb_id = w.movie_tmdb_id and f.media_type = 'movie'
  where w.watched_at >= now() - interval '30 days'
  union all
  select w.user_id, 2, 'episodes', w.show_tmdb_id, 'tv', null::smallint, null::text, f.title, f.poster_path,
         (w.watched_at)::date, count(*)::integer, max(w.season_number)::integer, max(w.watched_at), false, null, null, null
  from public.watched_episodes w
  join circle c on c.uid = w.user_id
  join public.follows f on f.user_id = w.user_id and f.tmdb_id = w.show_tmdb_id and f.media_type = 'tv'
  where w.watched_at >= now() - interval '30 days'
  group by w.user_id, w.show_tmdb_id, f.title, f.poster_path, (w.watched_at)::date
  union all
  select a.user_id, 1, 'add', a.tmdb_id, a.media_type, null::smallint, null::text, a.title, a.poster_path,
         (a.added_at)::date, 0, 0, a.added_at, false, null, null, null
  from adds a
  where a.day_adds <= 20
)
select r.id, r.nickname, r.username, r.avatar_url, r.hide_name, r.kind, r.tmdb_id, r.media_type, r.rating, r.review,
       r.title, r.poster_path, r.day, r.episode_count, r.top_season, r.at, r.has_spoiler,
       r.ep_season, r.ep_episode, r.ep_count
from (
  select x.*, row_number() over (partition by x.id, x.day order by x.pri desc, x.raw_at desc) as rn
  from (
    select distinct on (e.uid, e.tmdb_id, e.media_type, e.day)
      e.uid as id,
      case when coalesce(p.hide_name, false) then null else p.nickname end as nickname,
      case when coalesce(p.hide_name, false) then null else p.username end as username,
      case when coalesce(p.hide_name, false) then null else p.avatar_url end as avatar_url,
      coalesce(p.hide_name, false) as hide_name,
      e.kind, e.tmdb_id, e.media_type, e.rating, e.review, e.title, e.poster_path, e.day,
      max(e.episode_count) over w as episode_count,
      max(e.top_season) over w as top_season,
      max(e.at) over w as at,
      e.has_spoiler as has_spoiler,
      e.ep_season, e.ep_episode, e.ep_count,
      e.pri as pri, e.at as raw_at
    from ev e
    join public.profiles p on p.id = e.uid
    window w as (partition by e.uid, e.tmdb_id, e.media_type, e.day)
    order by e.uid, e.tmdb_id, e.media_type, e.day, e.pri desc, e.at desc
  ) x
) r
where r.rn <= 5
order by r.at desc
limit 60;
$function$;

create or replace function public.feed_episode_images(p_keys jsonb)
returns table (user_id uuid, show_tmdb_id integer, season_number integer, episode_number integer, images jsonb)
language sql
stable
security definer
set search_path = public
as $$
  select r.user_id, r.show_tmdb_id, r.season_number, r.episode_number, r.images
    from (
      select distinct k.u, k.s, k.se, k.e
        from jsonb_to_recordset(case when jsonb_typeof(p_keys) = 'array' then p_keys else '[]'::jsonb end)
             as k(u uuid, s integer, se integer, e integer)
       limit 100
    ) k
    join public.episode_ratings r
      on r.user_id = k.u and r.show_tmdb_id = k.s and r.season_number = k.se and r.episode_number = k.e
   where jsonb_array_length(r.images) > 0
     and public.can_view_profile(r.user_id)
     and (auth.uid() is null or auth.uid() = r.user_id or not coalesce(public.is_blocked(auth.uid(), r.user_id), false));
$$;

revoke all on function public.feed_episode_images(jsonb) from public;
grant execute on function public.feed_episode_images(jsonb) to anon, authenticated;

create or replace function public.community_episode_reviews(p_before timestamp with time zone default null, p_limit integer default 30)
returns table(id uuid, nickname text, username text, avatar_url text, hide_name boolean, kind text, tmdb_id integer, media_type text, rating smallint, review text, title text, poster_path text, day date, episode_count integer, top_season integer, at timestamp with time zone, has_spoiler boolean, ep_season integer, ep_episode integer, ep_count integer)
language sql
stable security definer
set search_path to 'public'
as $function$
with bounds as (
  select coalesce(p_before, now()) as hi, coalesce(p_before, now()) - interval '30 days' as lo
),
eprs as (
  select er.user_id, er.show_tmdb_id, (er.updated_at)::date as day, er.season_number, er.episode_number, er.rating,
         er.review, er.has_spoiler, er.updated_at,
         row_number() over (partition by er.user_id, er.show_tmdb_id, (er.updated_at)::date order by er.updated_at desc) as rn,
         count(*) over (partition by er.user_id, er.show_tmdb_id, (er.updated_at)::date) as n
  from public.episode_ratings er, bounds b
  where er.updated_at >= b.lo and er.updated_at < b.hi
    and (nullif(btrim(coalesce(er.review, '')), '') is not null or jsonb_array_length(er.images) > 0)
    and public.can_view_profile(er.user_id)
    and (auth.uid() is null or auth.uid() = er.user_id or not coalesce(public.is_blocked(auth.uid(), er.user_id), false))
)
select
  e.user_id,
  case when coalesce(p.hide_name, false) then null else p.nickname end,
  case when coalesce(p.hide_name, false) then null else p.username end,
  case when coalesce(p.hide_name, false) then null else p.avatar_url end,
  coalesce(p.hide_name, false),
  'ep_rate'::text, e.show_tmdb_id, 'tv'::text, e.rating, e.review, f.title, f.poster_path, e.day, 0,
  e.season_number::integer, e.updated_at,
  e.has_spoiler and not exists (
    select 1 from public.watched_episodes me
    where me.user_id = auth.uid() and me.show_tmdb_id = e.show_tmdb_id
      and me.season_number = e.season_number and me.episode_number = e.episode_number
  ),
  e.season_number::integer, e.episode_number::integer, e.n::integer
from eprs e
join public.profiles p on p.id = e.user_id
join public.follows f on f.user_id = e.user_id and f.tmdb_id = e.show_tmdb_id and f.media_type = 'tv'
where e.rn = 1
order by e.updated_at desc
limit least(greatest(coalesce(p_limit, 30), 1), 60);
$function$;

revoke all on function public.community_episode_reviews(timestamp with time zone, integer) from public;
grant execute on function public.community_episode_reviews(timestamp with time zone, integer) to anon, authenticated;
