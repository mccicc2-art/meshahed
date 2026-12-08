-- MIGRATION 313 — screen_opens (task 850 · Ahmed 8 Dec 2026: «وش اكثر صفحة يدخلونها؟ … و اي وحده منهم تحتاج تحسين؟», «نفذ»).
-- What: ONE new table of daily counts + one writer + one admin reader. No change to any existing object or row.
-- Why:  nothing counts screen visits. The website logs none, and the app's speed markers come ~95 % from the two team
--       phones, so «which screen do members use most» could not be answered.
-- What is stored: (Riyadh day, screen name from a closed list, platform web|ios|android, count). No user, device, path,
--       address or free text — the same shape as `visit_langs`. Team accounts (is_admin / is_system) are not counted:
--       the writer receives the caller's id only to skip them, and never stores it.
-- Who:  writer — service_role only (the site's API routes). Reader — admins only (`am_admin()`; anyone else gets NULL).
-- Size: at most ~15 screens × 3 platforms = 45 rows a day (~16 k rows a year). Kept; no personal data to expire.
-- Run:  production, outside 13:00–20:00 UTC, one batch.
-- Roll back: drop function public.admin_screen_opens(int); drop function public.bump_screen_opens(text, text[], uuid);
--            drop table public.screen_opens;   (the admin block then says counting has not started; the site keeps working —
--            the writer is called after the response and its failure is ignored)

set lock_timeout = '3s';
set statement_timeout = '60s';

create table if not exists public.screen_opens (
  day      date    not null,
  screen   text    not null check (screen ~ '^[a-z]{2,16}$'),
  platform text    not null check (platform in ('web', 'ios', 'android')),
  n        integer not null default 0 check (n >= 0),
  primary key (day, screen, platform)
);

-- no policy: nobody reads or writes the table directly; only the two functions below
alter table public.screen_opens enable row level security;
revoke all on table public.screen_opens from public, anon, authenticated;

create or replace function public.bump_screen_opens(p_platform text, p_screens text[], p_user uuid default null)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if p_platform is null or p_platform not in ('web', 'ios', 'android') or p_screens is null then
    return;
  end if;
  -- the team's own use is not «what members do»
  if p_user is not null and exists (
       select 1 from public.profiles p
        where p.id = p_user and (coalesce(p.is_admin, false) or coalesce(p.is_system, false))) then
    return;
  end if;
  insert into public.screen_opens as s (day, screen, platform, n)
  select public.loopz_today(), x, p_platform, count(*)
    from unnest(p_screens[1:40]) as x
   where x ~ '^[a-z]{2,16}$'
   group by x
  on conflict (day, screen, platform) do update set n = s.n + excluded.n;
end;
$$;

revoke all on function public.bump_screen_opens(text, text[], uuid) from public, anon, authenticated;
grant execute on function public.bump_screen_opens(text, text[], uuid) to service_role;

-- completed Riyadh days only (yesterday back p_days days): today is still filling and would read as a drop
create or replace function public.admin_screen_opens(p_days int default 7)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select case when public.am_admin() then (
    select jsonb_build_object(
      'from',  public.loopz_today() - greatest(1, least(p_days, 90)),
      'to',    public.loopz_today() - 1,
      'first', (select min(day) from public.screen_opens),
      'rows',  coalesce((
         select jsonb_agg(jsonb_build_object('screen', screen, 'platform', platform, 'n', n))
           from (select screen, platform, sum(n)::int as n
                   from public.screen_opens
                  where day >= public.loopz_today() - greatest(1, least(p_days, 90))
                    and day <  public.loopz_today()
                  group by 1, 2) t), '[]'::jsonb))
  ) end;
$$;

revoke all on function public.admin_screen_opens(int) from public, anon;
grant execute on function public.admin_screen_opens(int) to authenticated, service_role;

-- Checks after running:
--   select relrowsecurity from pg_class where relname = 'screen_opens';          -- true
--   select proacl from pg_proc where proname = 'bump_screen_opens';             -- {postgres, service_role}; no anon/authenticated
--   select proacl from pg_proc where proname = 'admin_screen_opens';            -- {postgres, authenticated, service_role}
--   select public.admin_screen_opens(7);                                         -- SQL editor has no session ⇒ NULL (the guard works)
--   after a few minutes of use:  select screen, platform, n from public.screen_opens where day = public.loopz_today();
