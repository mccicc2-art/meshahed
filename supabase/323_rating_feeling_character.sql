-- 323: rating feeling + favourite character + episode watch time (Phase 4, Ahmed 11 Dec 2026, answers 14/15/18/19)
-- Why: the big rating sheet gains a five-face feeling (bad/meh/good/fun/wow), a favourite character
--      (TMDB person id + character name), editing the watch time, and «على: المنصة» (answer 32 أ); the episode page shows the
--      community split of feelings and the best-character vote.
-- Safe to run before or after the app update: only nullable columns and two NEW read functions.
-- The app writes the new columns with a second update after set_episode_rating / the ratings upsert,
-- and ignores "column does not exist" until this runs — nothing existing changes.
-- ✅ Run on preview and production 11 Dec 2026 (by Claude, at Ahmed's «شغل الهجرة»).

begin;

alter table public.episode_ratings
  add column if not exists feeling text check (feeling in ('bad','meh','good','fun','wow')),
  add column if not exists fav_person_id integer check (fav_person_id > 0),
  add column if not exists fav_character text check (char_length(fav_character) <= 120);

-- المنصة التي شاهد عليها (يختارها العضو؛ تُقترح من `source` إن كانت منصة مزامنة). عمود منفصل لأن `source` يخلط الأصل (import/widget) بالمنصة
alter table public.watched_episodes add column if not exists platform text check (char_length(platform) between 1 and 40);
alter table public.watched_movies   add column if not exists platform text check (char_length(platform) between 1 and 40);

alter table public.ratings
  add column if not exists feeling text check (feeling in ('bad','meh','good','fun','wow')),
  add column if not exists fav_person_id integer check (fav_person_id > 0),
  add column if not exists fav_character text check (char_length(fav_character) <= 120);

-- توزيع المشاعر وأفضل شخصية لحلقة: استعلام واحد مجمّع، تُخفيه الواجهة تحت ٢٠ صوتًا
create or replace function public.episode_reactions(p_show integer, p_season integer, p_episode integer)
returns jsonb
language sql stable security definer set search_path to 'public' as $$
  with r as (
    select feeling, fav_person_id, fav_character from public.episode_ratings
     where show_tmdb_id = p_show and season_number = p_season and episode_number = p_episode)
  select jsonb_build_object(
    -- أقلُّ من ٢٠ صوتاً لا يُعاد شيء: العددُ الصغيرُ يكشف اختيارَ شخصٍ بعينه، والحارسُ هنا لا في التطبيق (الدالّةُ مفتوحةٌ لـanon)
    'feelings', case when (select count(*) from r where feeling is not null) < 20 then '{}'::jsonb else
      coalesce((select jsonb_object_agg(feeling, n) from (select feeling, count(*) n from r where feeling is not null group by feeling) f), '{}'::jsonb) end,
    'characters', case when (select count(*) from r where fav_person_id is not null) < 20 then '[]'::jsonb else
      coalesce((select jsonb_agg(jsonb_build_object('person_id', fav_person_id, 'character', ch, 'n', n) order by n desc)
                              from (select fav_person_id, max(fav_character) ch, count(*) n from r where fav_person_id is not null
                                     group by fav_person_id order by count(*) desc limit 5) c), '[]'::jsonb) end);
$$;
revoke all on function public.episode_reactions(integer,integer,integer) from public;
grant execute on function public.episode_reactions(integer,integer,integer) to anon, authenticated;

-- نفس التوزيع للفيلم (التقييمات المخفية لا تُحسب)
create or replace function public.title_reactions(p_tmdb integer, p_media text)
returns jsonb
language sql stable security definer set search_path to 'public' as $$
  with r as (
    select feeling, fav_person_id, fav_character from public.ratings
     where tmdb_id = p_tmdb and media_type = p_media and not hidden)
  select jsonb_build_object(
    -- أقلُّ من ٢٠ صوتاً لا يُعاد شيء: العددُ الصغيرُ يكشف اختيارَ شخصٍ بعينه، والحارسُ هنا لا في التطبيق (الدالّةُ مفتوحةٌ لـanon)
    'feelings', case when (select count(*) from r where feeling is not null) < 20 then '{}'::jsonb else
      coalesce((select jsonb_object_agg(feeling, n) from (select feeling, count(*) n from r where feeling is not null group by feeling) f), '{}'::jsonb) end,
    'characters', case when (select count(*) from r where fav_person_id is not null) < 20 then '[]'::jsonb else
      coalesce((select jsonb_agg(jsonb_build_object('person_id', fav_person_id, 'character', ch, 'n', n) order by n desc)
                              from (select fav_person_id, max(fav_character) ch, count(*) n from r where fav_person_id is not null
                                     group by fav_person_id order by count(*) desc limit 5) c), '[]'::jsonb) end);
$$;
revoke all on function public.title_reactions(integer,text) from public;
grant execute on function public.title_reactions(integer,text) to anon, authenticated;

commit;

-- Check after running:
-- select table_name, column_name from information_schema.columns where table_name in ('ratings','episode_ratings','watched_episodes','watched_movies') and column_name in ('feeling','fav_person_id','fav_character','platform');
-- select public.episode_reactions(60059, 6, 9);
