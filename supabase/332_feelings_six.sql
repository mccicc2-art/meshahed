-- 332: six feelings instead of five quality faces (Ahmed 12 Dec 2026: «وين حزين و مؤثر؟» then «المشاعر أ»)
-- Why: the feeling row repeated the stars (bad/meh/good/fun/wow). It is now six real feelings:
--      wow · fun · moved · sad · scary · bored. «wow» and «fun» keep their keys; «good/meh/bad» stay VALID so
--      existing ratings keep their value and old app versions can still save — the new app just stops offering them.
-- Safe: widens a CHECK only. No row changes, no data loss. Reversible (narrow it back if no new value was written).
-- Must run BEFORE the app update that offers the new feelings, or saving «moved/sad/scary/bored» fails the old check.

begin;

alter table public.episode_ratings drop constraint if exists episode_ratings_feeling_check;
alter table public.episode_ratings add constraint episode_ratings_feeling_check
  check (feeling in ('wow','fun','moved','sad','scary','bored','good','meh','bad'));

alter table public.ratings drop constraint if exists ratings_feeling_check;
alter table public.ratings add constraint ratings_feeling_check
  check (feeling in ('wow','fun','moved','sad','scary','bored','good','meh','bad'));

commit;

-- Check after running:
-- select conrelid::regclass, pg_get_constraintdef(oid) from pg_constraint where conname in ('episode_ratings_feeling_check','ratings_feeling_check');
