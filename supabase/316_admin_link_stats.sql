-- MIGRATION 316 — admin_link_stats (task 861 · Ahmed 8 Dec 2026: «كيف أعرف كم شخص عمل مزامنة منصّة وكم شخص عمل استيراد
-- ووش المنصّات المستخدمة والمشغّلات وجهات الاستيراد», then «1أ … نفذ»).
-- What: ONE new read-only function for the admin «المؤشّرات» page. No table, no row and no existing object changes.
-- Why:  the linking tables (platform_links, home_server_links, kodi_links, stremio_links, nuvio_links) and import_runs are
--       written but nothing in admin reads them, so «how many members use each» had no answer.
-- Returns counts only — per sync platform, device/player and import source: members with a link row now (unlinking deletes
--       the row, so this is «linked now»; `live` excludes links stopped after a downgrade), members active in the last 7 days,
--       and what was recorded (sync: episodes + movies from link_adds; imports: shows + movies of finished runs; devices: null,
--       not logged). Imports count finished runs only.
--       No names, no ids. Team accounts (is_admin / is_system) are excluded, as everywhere in the indicators.
-- Who:  admins only (`am_admin()`; anyone else gets NULL), like admin_pulse (310) and admin_screen_opens (313).
-- Run:  production, outside 13:00–20:00 UTC. The body was run read-only on production on 8 Dec (11:41 UTC) and returned
--       the expected counts (28 members of 266; sync 6, devices 14, imports 8).
-- Roll back: drop function public.admin_link_stats();   (the admin block then says the count is not set up; nothing else uses it)

set lock_timeout = '3s';
set statement_timeout = '60s';

create or replace function public.admin_link_stats()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select case when public.am_admin() then (
with team as (select id from public.profiles where coalesce(is_admin,false) or coalesce(is_system,false)),
links as (
  select 'sync'::text as grp, l.platform as key, l.user_id, l.stopped_at is null as live,
         greatest(l.last_item_at, l.last_used_at) > now() - interval '7 days' as week
    from public.platform_links l
  -- a link made by app 1.13.x carries no server kind (server is null): counted as «home», not dropped and not a null key
  union all select 'device', coalesce(h.server, 'home'), h.user_id, h.stopped_at is null, h.last_used_at > now() - interval '7 days' from public.home_server_links h
  union all select 'device', 'kodi', k.user_id, k.stopped_at is null, k.last_used_at > now() - interval '7 days' from public.kodi_links k
  union all select 'device', 'stremio', s.user_id, s.stopped_at is null, s.last_used_at > now() - interval '7 days' from public.stremio_links s
  union all select 'device', 'nuvio', n.user_id, n.stopped_at is null, n.last_used_at > now() - interval '7 days' from public.nuvio_links n
  -- finished imports only: a cancelled run is not «imported their history»
  union all select 'import', r.source, r.user_id, true, r.created_at > now() - interval '7 days' from public.import_runs r where r.status = 'done'
),
m as (select * from links where user_id not in (select id from team)),
per as (
  select grp, key, count(distinct user_id)::int as members,
         count(distinct user_id) filter (where live)::int as live,
         count(distinct user_id) filter (where week)::int as week
    from m group by grp, key
),
adds as (
  -- episodes + movies recorded (not `works`, which repeats a series on every batch it appears in)
  select a.source as key, sum(coalesce(a.episodes,0) + coalesce(a.movies,0))::int as items,
         coalesce(sum(coalesce(a.episodes,0) + coalesce(a.movies,0)) filter (where a.at > now() - interval '7 days'), 0)::int as items_week
    from public.link_adds a where a.user_id not in (select id from team) group by 1
),
imp as (
  select r.source as key, sum(coalesce(r.shows,0) + coalesce(r.movies,0))::int as items,
         coalesce(sum(coalesce(r.shows,0) + coalesce(r.movies,0)) filter (where r.created_at > now() - interval '7 days'), 0)::int as items_week
    from public.import_runs r where r.status = 'done' and r.user_id not in (select id from team) group by 1
)
select jsonb_build_object(
  'at', now(),
  'members', (select count(*) from public.profiles p where p.id not in (select id from team)),
  'any', (select count(distinct user_id) from m),
  'groups', coalesce((select jsonb_object_agg(grp, n) from (select grp, count(distinct user_id) as n from m group by grp) g), '{}'::jsonb),
  'rows', coalesce((select jsonb_agg(jsonb_build_object(
      'group', p.grp, 'key', p.key, 'members', p.members, 'live', p.live, 'week', p.week,
      -- the devices log no per-link «added» count: null, not a zero that reads «added nothing»
      'items', case when p.grp = 'import' then coalesce(i.items, 0) when p.grp = 'sync' then coalesce(a.items, 0) end,
      'items_week', case when p.grp = 'import' then coalesce(i.items_week, 0) when p.grp = 'sync' then coalesce(a.items_week, 0) end)
      order by p.grp, p.members desc)
    from per p left join adds a on p.grp = 'sync' and a.key = p.key left join imp i on p.grp = 'import' and i.key = p.key), '[]'::jsonb)
)
  ) end;
$$;

revoke all on function public.admin_link_stats() from public, anon;
grant execute on function public.admin_link_stats() to authenticated, service_role;

-- Check after running:
--   select public.admin_link_stats();   -- SQL editor has no session ⇒ NULL (the guard works)
--   then open /admin/home: «الربط والاستيراد» shows the numbers
