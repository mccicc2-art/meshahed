-- 309 — T825 (خالد ٧ ديسمبر «ااذن لك بالهجره» ثمّ «نفذ»): مواضعُ المنصّات وKodi في «كمّل من حيث وقفت»
--
-- لماذا: المنصّاتُ الستّ (Netflix · Prime · Disney+ · OSN+ · Shahid · Apple TV) تعطي **نسبةً** لما بدأه العضو لا دقيقة، وتصل
-- قوائمُها مع المزامنة (كلَّ ساعتين والتطبيقُ مفتوح) لا لحظةَ التوقّف. فلزم أمران:
-- ١) `approx`: الموضعُ مقدَّرٌ من النسبة ومدّة العمل في TMDB — الواجهةُ تعرضه «٤٠٪» لا ساعةً لم يقلها أحد.
-- ٢) `p_at`: **وقتُ التوقّف عند المصدر**. الدالّةُ كانت تختم بـ`now()`، فخبرٌ قديمٌ من منصّة كان سيمحو موضعاً أحدثَ من Plex.
--    الآن الأحدثُ توقّفاً يغلب، وخبرٌ أقدمُ مما عندنا لا يكتب ولا يمسح (`kept`).
-- المعاملان اختياريّان بقيمتَيهما القديمتَين: الخادمُ المنشورُ اليوم ينادي بالأسماء الثمانية فيبقى يعمل كما كان.
-- ⚠️ الإنتاج: يُشغَّل بإذنه (DDL) بعد تجربته على مشروع المعاينة. تغييرُ قائمة المعاملات يلزمه إسقاطُ الدالّة ثمّ إنشاؤها — في معاملةٍ واحدة.

alter table public.watch_positions
  add column if not exists approx boolean not null default false;

drop function if exists public.record_watch_position(uuid, text, integer, integer, integer, integer, integer, text);

create function public.record_watch_position(
  p_user     uuid,
  p_type     text,
  p_tmdb     integer,
  p_season   integer,
  p_episode  integer,
  p_position integer,
  p_duration integer,
  p_source   text,
  p_at       timestamptz default null,
  p_approx   boolean default false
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
  -- متى وقف فعلاً: ما يقوله المصدر، ولا يسبق الآن (ساعةُ جهازٍ متقدّمة لا تجعل موضعَه «الأحدث» إلى الأبد)
  v_at      timestamptz := least(coalesce(p_at, now()), now());
begin
  if p_user is null or p_type not in ('movie', 'episode') or p_tmdb is null or p_tmdb <= 0
     or p_position is null or p_position < 0 or coalesce(p_source, '') = '' then
    return 'bad';
  end if;
  if p_type = 'episode' and (v_season is null or v_season < 0 or v_episode is null or v_episode < 1) then
    return 'bad';
  end if;

  delete from public.watch_positions where user_id = p_user and updated_at < now() - interval '180 days';
  -- خبرٌ أقدمُ من مدّة الحفظ لا يُكتب ليُمسح
  if v_at < now() - interval '180 days' then
    return 'old';
  end if;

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
     where user_id = p_user and media_type = p_type and tmdb_id = p_tmdb and season = v_season and episode = v_episode
       and updated_at <= v_at;
    return 'done';
  end if;

  -- تشغيلٌ عابر — وإن كان له موضعٌ قديم فقد أعاده من أوّله: القديمُ لم يعد صحيحاً
  if p_position < 120 then
    delete from public.watch_positions
     where user_id = p_user and media_type = p_type and tmdb_id = p_tmdb and season = v_season and episode = v_episode
       and updated_at <= v_at;
    return 'short';
  end if;

  -- **آخرُ توقّفٍ** هو المعتمد (بوقته عند المصدر لا بوقت وصوله)؛ والقراءةُ المكرَّرة وخبرٌ أقدمُ مما عندنا لا يلمسان الصفّ
  insert into public.watch_positions as wp (user_id, media_type, tmdb_id, season, episode, position_s, duration_s, source, updated_at, approx)
  values (p_user, p_type, p_tmdb, v_season, v_episode, p_position, v_dur, left(p_source, 24), v_at, coalesce(p_approx, false))
  on conflict (user_id, media_type, tmdb_id, season, episode) do update
     set position_s = excluded.position_s,
         duration_s = coalesce(excluded.duration_s, wp.duration_s),
         source     = excluded.source,
         updated_at = excluded.updated_at,
         approx     = excluded.approx
   where wp.updated_at <= excluded.updated_at
     and (wp.position_s is distinct from excluded.position_s
       or wp.source is distinct from excluded.source
       or wp.approx is distinct from excluded.approx
       or (excluded.duration_s is not null and wp.duration_s is distinct from excluded.duration_s));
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

revoke all on function public.record_watch_position(uuid, text, integer, integer, integer, integer, integer, text, timestamptz, boolean) from public, anon, authenticated;
grant execute on function public.record_watch_position(uuid, text, integer, integer, integer, integer, integer, text, timestamptz, boolean) to service_role;
