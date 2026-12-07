-- 307 — T821 (أحمد ٧ ديسمبر «نفذ» · «ااذن لك بالهجره»): «كمّل من حيث وقفت» — موضعُ المشاهدة
--
-- لماذا: موضعُ التشغيل يصلنا اليوم من سيرفرات البيت (Plex · Emby · Jellyfin) مع كلِّ إيقافٍ ونرميه — «انتهى» وحدَه كان يُقرأ.
-- هنا يُحفظ: أين وقف العضوُ في حلقةٍ أو فيلم، ومتى، ومن أيِّ مصدر — لتقوله بطاقةُ «تابِع المشاهدة» وصفحةُ العمل.
--
-- ١) `watch_positions`: صفٌّ واحدٌ لكلِّ (عضو · حلقة/فيلم). **خاصٌّ بصاحبه**: يقرأ صفوفَه ويحذفها، ولا يكتبها إلّا الخادم.
-- ٢) `record_watch_position`: كتابةُ الخادم وحدَها (service_role) — آخرُ كتابةٍ هي المعتمدة، وقواعدُها فيها:
--    ما شوهد لا يُحفظ له موضع · ٩٠٪ فأكثر يُمسح (انتهى) · دون دقيقتين لا يُحفظ · كتابةٌ واحدةٌ للعمل كلَّ ٣٠ ثانية ·
--    وما مضى عليه ١٨٠ يوماً يُنظَّف مع كلِّ كتابة.
-- ٣) زنادان: حين تُسجَّل الحلقةُ أو الفيلمُ مشاهَداً — من أيِّ طريق — يُمسح موضعُه.
--
-- ⚠️ الإنتاج: يُشغَّل بإذن أحمد (DDL) بعد تجربته على مشروع المعاينة.

create table if not exists public.watch_positions (
  user_id     uuid        not null references auth.users (id) on delete cascade,
  media_type  text        not null check (media_type in ('movie', 'episode')),
  -- رقمُ الفيلم، أو رقمُ **المسلسل** للحلقة
  tmdb_id     integer     not null check (tmdb_id > 0),
  -- للفيلم −١ في الاثنين (الموسمُ صفر موسمٌ حقيقيّ: الحلقاتُ الخاصّة)
  season      integer     not null default -1,
  episode     integer     not null default -1,
  position_s  integer     not null check (position_s >= 0),
  -- قد لا يرسل المصدرُ المدّة (Plex أحياناً): الموضعُ يُحفظ بلا نسبة
  duration_s  integer     check (duration_s is null or duration_s > 0),
  source      text        not null check (char_length(source) between 1 and 24),
  updated_at  timestamptz not null default now(),
  primary key (user_id, media_type, tmdb_id, season, episode)
);

create index if not exists watch_positions_recent on public.watch_positions (user_id, updated_at desc);

alter table public.watch_positions enable row level security;

drop policy if exists watch_positions_select_own on public.watch_positions;
create policy watch_positions_select_own on public.watch_positions
  for select to authenticated using (user_id = auth.uid());

-- «ليس هذا» · «انسَ موضعي»: صاحبُه يمسحه
drop policy if exists watch_positions_delete_own on public.watch_positions;
create policy watch_positions_delete_own on public.watch_positions
  for delete to authenticated using (user_id = auth.uid());

revoke all on public.watch_positions from anon, authenticated;
grant select, delete on public.watch_positions to authenticated;

-- ─── الكتابة: الخادمُ وحدَه ─────────────────────────────────────────────
create or replace function public.record_watch_position(
  p_user     uuid,
  p_type     text,
  p_tmdb     integer,
  p_season   integer,
  p_episode  integer,
  p_position integer,
  p_duration integer,
  p_source   text
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_season  integer := case when p_type = 'episode' then p_season else -1 end;
  v_episode integer := case when p_type = 'episode' then p_episode else -1 end;
  v_dur     integer := case when p_duration is not null and p_duration > 0 then p_duration else null end;
begin
  if p_user is null or p_type not in ('movie', 'episode') or p_tmdb is null or p_tmdb <= 0
     or p_position is null or p_position < 0 or coalesce(p_source, '') = '' then
    return 'bad';
  end if;
  if p_type = 'episode' and (v_season is null or v_season < 0 or v_episode is null or v_episode < 1) then
    return 'bad';
  end if;

  delete from public.watch_positions where user_id = p_user and updated_at < now() - interval '180 days';

  -- ما شوهد لا «يُكمَل»: إعادةُ المشاهدة لا تُرجعه إلى «تابِع»
  if p_type = 'episode' and exists (
       select 1 from public.watched_episodes w
        where w.user_id = p_user and w.show_tmdb_id = p_tmdb and w.season_number = v_season and w.episode_number = v_episode) then
    return 'watched';
  end if;
  if p_type = 'movie' and exists (
       select 1 from public.watched_movies w where w.user_id = p_user and w.movie_tmdb_id = p_tmdb) then
    return 'watched';
  end if;

  -- بلغ آخرَه: «انتهى» طريقُه غيرُ هذا، والموضعُ يُمسح
  if v_dur is not null and p_position::numeric / v_dur >= 0.9 then
    delete from public.watch_positions
     where user_id = p_user and media_type = p_type and tmdb_id = p_tmdb and season = v_season and episode = v_episode;
    return 'done';
  end if;

  -- تشغيلٌ عابر
  if p_position < 120 then
    return 'short';
  end if;

  insert into public.watch_positions as wp (user_id, media_type, tmdb_id, season, episode, position_s, duration_s, source, updated_at)
  values (p_user, p_type, p_tmdb, v_season, v_episode, p_position, v_dur, left(p_source, 24), now())
  on conflict (user_id, media_type, tmdb_id, season, episode) do update
     set position_s = excluded.position_s,
         duration_s = coalesce(excluded.duration_s, wp.duration_s),
         source     = excluded.source,
         updated_at = excluded.updated_at
   where wp.updated_at < now() - interval '30 seconds';
  return 'saved';
end;
$$;

revoke all on function public.record_watch_position(uuid, text, integer, integer, integer, integer, integer, text) from public, anon, authenticated;
grant execute on function public.record_watch_position(uuid, text, integer, integer, integer, integer, integer, text) to service_role;

-- ─── سُجِّل مشاهَداً ⇐ يُمسح موضعُه ───────────────────────────────────────
create or replace function public.clear_position_on_episode_watch()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.watch_positions
   where user_id = new.user_id and media_type = 'episode' and tmdb_id = new.show_tmdb_id
     and season = new.season_number and episode = new.episode_number;
  return null;
end;
$$;

create or replace function public.clear_position_on_movie_watch()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.watch_positions
   where user_id = new.user_id and media_type = 'movie' and tmdb_id = new.movie_tmdb_id;
  return null;
end;
$$;

revoke all on function public.clear_position_on_episode_watch() from public, anon, authenticated;
revoke all on function public.clear_position_on_movie_watch() from public, anon, authenticated;

drop trigger if exists watch_positions_clear_episode on public.watched_episodes;
create trigger watch_positions_clear_episode
  after insert on public.watched_episodes
  for each row execute function public.clear_position_on_episode_watch();

drop trigger if exists watch_positions_clear_movie on public.watched_movies;
create trigger watch_positions_clear_movie
  after insert on public.watched_movies
  for each row execute function public.clear_position_on_movie_watch();
