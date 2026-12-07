-- 308 — T822 (أحمد ٧ ديسمبر «2 أ وااذن لك»): حدودُ «كمّل من حيث وقفت» الأربعة التي تركتها 307
--
-- لماذا: مراجعةُ 307 وجدت أربعةَ مواضعَ يقول فيها الموضعُ المحفوظ غيرَ ما فعله العضو:
-- ١) **آخرُ كتابةٍ هي المعتمدة**: حارسُ الثلاثين ثانية كان يرمي الكتابةَ الثانية — «إيقافٌ مؤقّت» عند ١٠:٠٠ ثمّ «خروج»
--    عند ١٠:٢٠ يُبقي ١٠:٠٠. الآن تُكتب كلُّ قراءةٍ تغيّر شيئاً، وما لا يغيّر شيئاً لا يلمس الصفَّ (`kept`).
-- ٢) **سقفٌ لكلِّ عضو**: أحدثُ ٣٠٠ موضع — مكتبةُ بيتٍ تُقلَّب عشوائيّاً لا تملأ الجدول.
-- ٣) **أعاده من أوّله**: تشغيلٌ دون دقيقتين يمسح موضعَه القديم بدل أن يتركه يقول «وقفت عند ٤٠:٠٠».
-- ٤) **إعادةُ المشاهدة**: الحلقةُ «مشاهَدة» في دورتها الحاليّة وحدَها (`follows.rewatch_started_at`، شرطُ 142 و262 نفسُه)،
--    فمن يعيد مسلسلاً يُحفظ له موضعُه؛ وتعليمُها من جديد (تحديثُ `watched_at`) يمسحه كما يمسحه الإدراج.
-- ومعها: الزنادان صارا بمستوى العبارة بجدول الانتقال (نمطُ 194) — «شاهدته كلّه» لمئتَي حلقةٍ حذفٌ واحد لا مئتان.
--
-- يستبدل الدوالَّ والزنادات وحدَها؛ الجدولُ وسياساتُه ومنحُه كما في 307، ولا صفَّ يُمسّ.
-- ⚠️ الإنتاج: يُشغَّل بإذن أحمد (DDL) بعد تجربته على مشروع المعاينة.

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
  v_rows    integer;
begin
  if p_user is null or p_type not in ('movie', 'episode') or p_tmdb is null or p_tmdb <= 0
     or p_position is null or p_position < 0 or coalesce(p_source, '') = '' then
    return 'bad';
  end if;
  if p_type = 'episode' and (v_season is null or v_season < 0 or v_episode is null or v_episode < 1) then
    return 'bad';
  end if;

  delete from public.watch_positions where user_id = p_user and updated_at < now() - interval '180 days';

  -- ما شوهد **في دورته الحاليّة** لا «يُكمَل»؛ ما شوهد قبل بدء الإعادة يُكمَل (الإعادةُ للمسلسلات وحدَها)
  if p_type = 'episode' and exists (
       select 1
         from public.watched_episodes w
         left join public.follows f
           on f.user_id = w.user_id and f.tmdb_id = w.show_tmdb_id and f.media_type = 'tv'
        where w.user_id = p_user and w.show_tmdb_id = p_tmdb and w.season_number = v_season and w.episode_number = v_episode
          and (f.rewatch_started_at is null or w.watched_at >= f.rewatch_started_at)) then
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

  -- تشغيلٌ عابر — وإن كان له موضعٌ قديم فقد أعاده من أوّله: القديمُ لم يعد صحيحاً
  if p_position < 120 then
    delete from public.watch_positions
     where user_id = p_user and media_type = p_type and tmdb_id = p_tmdb and season = v_season and episode = v_episode;
    return 'short';
  end if;

  -- آخرُ كتابةٍ هي المعتمدة؛ القراءةُ المكرَّرة (الموضعُ نفسُه من المصدر نفسِه) لا تلمس الصفَّ ولا ترفعه في الترتيب
  insert into public.watch_positions as wp (user_id, media_type, tmdb_id, season, episode, position_s, duration_s, source, updated_at)
  values (p_user, p_type, p_tmdb, v_season, v_episode, p_position, v_dur, left(p_source, 24), now())
  on conflict (user_id, media_type, tmdb_id, season, episode) do update
     set position_s = excluded.position_s,
         duration_s = coalesce(excluded.duration_s, wp.duration_s),
         source     = excluded.source,
         updated_at = excluded.updated_at
   where wp.position_s is distinct from excluded.position_s
      or wp.source is distinct from excluded.source
      or (excluded.duration_s is not null and wp.duration_s is distinct from excluded.duration_s);
  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    return 'kept';
  end if;

  -- السقف: أحدثُ ٣٠٠ موضعٍ للعضو (فهرسُ `watch_positions_recent` يخدمه)
  delete from public.watch_positions d
   using (select media_type, tmdb_id, season, episode
            from public.watch_positions
           where user_id = p_user
           order by updated_at desc
          offset 300) o
   where d.user_id = p_user and d.media_type = o.media_type and d.tmdb_id = o.tmdb_id
     and d.season = o.season and d.episode = o.episode;
  return 'saved';
end;
$$;

revoke all on function public.record_watch_position(uuid, text, integer, integer, integer, integer, integer, text) from public, anon, authenticated;
grant execute on function public.record_watch_position(uuid, text, integer, integer, integer, integer, integer, text) to service_role;

-- ─── سُجِّل مشاهَداً ⇐ يُمسح موضعُه (مستوى العبارة، للإدراج والتحديث) ─────────────
-- الشرطُ هو شرطُ الكتابة نفسُه: يُمسح ما صار «مشاهَداً في دورته الحاليّة» وحدَه — صفٌّ قديمٌ حُدِّث فيه غيرُ `watched_at`
-- أثناء إعادةٍ لا يمسح موضعَ الإعادة.
create or replace function public.clear_position_on_episode_watch()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.watch_positions p
   using new_rows n
    left join public.follows f
      on f.user_id = n.user_id and f.tmdb_id = n.show_tmdb_id and f.media_type = 'tv'
   where p.user_id = n.user_id and p.media_type = 'episode' and p.tmdb_id = n.show_tmdb_id
     and p.season = n.season_number and p.episode = n.episode_number
     and (f.rewatch_started_at is null or n.watched_at >= f.rewatch_started_at);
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
  delete from public.watch_positions p
   using new_rows n
   where p.user_id = n.user_id and p.media_type = 'movie' and p.tmdb_id = n.movie_tmdb_id;
  return null;
end;
$$;

revoke all on function public.clear_position_on_episode_watch() from public, anon, authenticated;
revoke all on function public.clear_position_on_movie_watch() from public, anon, authenticated;

drop trigger if exists watch_positions_clear_episode on public.watched_episodes;
create trigger watch_positions_clear_episode
  after insert on public.watched_episodes
  referencing new table as new_rows
  for each statement execute function public.clear_position_on_episode_watch();

drop trigger if exists watch_positions_clear_episode_upd on public.watched_episodes;
create trigger watch_positions_clear_episode_upd
  after update on public.watched_episodes
  referencing new table as new_rows
  for each statement execute function public.clear_position_on_episode_watch();

drop trigger if exists watch_positions_clear_movie on public.watched_movies;
create trigger watch_positions_clear_movie
  after insert on public.watched_movies
  referencing new table as new_rows
  for each statement execute function public.clear_position_on_movie_watch();

drop trigger if exists watch_positions_clear_movie_upd on public.watched_movies;
create trigger watch_positions_clear_movie_upd
  after update on public.watched_movies
  referencing new table as new_rows
  for each statement execute function public.clear_position_on_movie_watch();
