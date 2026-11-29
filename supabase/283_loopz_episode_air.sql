-- ============================================================
--  ٢٨٣ — loopz_episode_air · **مواعيدُ ما نزل من حلقات المكتبات، محفوظةٌ لا تُحذف** (T641)
--
--  أحمد ٢٩ نوفمبر ٢٠٢٦ بعد R359: «الشهر السابق … لا يعرض مانزل من مكتبتي» — ثمّ «١أ ٢أ ٣أ».
--
--  **لماذا**: التقويمُ يعرف من المكتبة موعدَ الحلقة القادمة وحدَه (`follows.next_air_date`) ومواعيدَ الموسم الجاري من
--  TMDB في الطلب، فاليومُ الذي مضى يخلو منها: لا الشهرُ السابق ولا أيّامُ الشهر الجاري قبل اليوم تُظهر ما نزل.
--  والتاريخُ الذي مضى لا يتغيّر، فيكفي أن يُحفظ مرّةً للجميع ويقرأه كلُّ عضوٍ بمسلسلات مكتبته.
--
--  - `loopz_episode_air` — صفٌّ لكلِّ حلقةٍ نزلت (مسلسل · موسم · حلقة) بتاريخ نزولها. **لا يُحذف صفٌّ أبداً**: إعادةُ
--    الفحص تحدّث التاريخَ في مكانه (حلقةٌ نُقل موعدُها لا تظهر مرّتين) و`last_seen`.
--  - `loopz_episode_shows` — حالُ كلِّ مسلسلٍ في أيِّ مكتبة: متى فُحص، وآخرُ ما نزل منه وقادمُه، ومن حجزه للفحص الآن.
--  - `loopz_episode_claim(p_today, p_limit)` — يضيف ما جدّ من مسلسلات المكتبات ثمّ يحجز ما حان فحصُه (`skip locked`)
--    فلا يفحص نسختان المسلسلَ نفسَه معاً: ما لم يُفحص قطّ أوّلاً، ثمّ ما يُعرض الآن (يومياً)، ثمّ الباقي كلَّ ١٤ يوماً.
--    حجزٌ لم يُكمَل يُفكّ بعد ربع ساعة؛ والمسلسلُ الذي تعثّر فحصُه يحجزه الخادمُ إلى الغد (`claimed_at` في المستقبل).
--
--  **لا يقرؤه ولا يكتبه إلّا الخادم**: RLS مفعّلةٌ بلا سياسة، ولا منحَ لـ`anon` ولا لـ`authenticated` (نهجُ ٢٨٢)،
--  والدالّةُ لعميل الخدمة وحدَه.
--
--  إضافيّةٌ كلُّها: جدولان ودالّةٌ جديدة لا تمسّ غيرَها، والكودُ يتحمّل غيابَها (التقويمُ كما كان قبلها).
--
--  الرجوع: drop function if exists public.loopz_episode_claim(date, integer);
--          drop table if exists public.loopz_episode_air; drop table if exists public.loopz_episode_shows;
-- ============================================================

set lock_timeout = '3s';
set statement_timeout = '60s';

create table if not exists public.loopz_episode_air (
  show_tmdb_id integer not null check (show_tmdb_id > 0),
  season_number integer not null check (season_number >= 0),
  episode_number integer not null check (episode_number >= 0),
  air_date date not null,
  first_seen date not null default (now() at time zone 'Asia/Riyadh')::date,
  last_seen date not null default (now() at time zone 'Asia/Riyadh')::date,
  primary key (show_tmdb_id, season_number, episode_number)
);

comment on table public.loopz_episode_air is
  'T641 — air date of every aired episode of a show in any Loopz library, shared by all members. Rows are never deleted. Service role only.';

create index if not exists loopz_episode_air_show_date_idx on public.loopz_episode_air (show_tmdb_id, air_date);

alter table public.loopz_episode_air enable row level security;
revoke all on public.loopz_episode_air from anon, authenticated;

create table if not exists public.loopz_episode_shows (
  show_tmdb_id integer primary key check (show_tmdb_id > 0),
  checked_on date,
  claimed_at timestamptz,
  last_air date,
  next_air date
);

comment on table public.loopz_episode_shows is
  'T641 — per show in any library: when its aired episodes were last read from TMDB, its latest and next air dates, and the current sweep claim. Service role only.';

alter table public.loopz_episode_shows enable row level security;
revoke all on public.loopz_episode_shows from anon, authenticated;

create or replace function public.loopz_episode_claim(p_today date, p_limit integer)
returns setof integer
language plpgsql
set search_path = public
as $$
begin
  insert into public.loopz_episode_shows (show_tmdb_id)
  select distinct f.tmdb_id
  from public.follows f
  where f.media_type = 'tv' and f.tmdb_id > 0 and not coalesce(f.dropped, false)
  on conflict (show_tmdb_id) do nothing;

  return query
  with due as (
    select s.show_tmdb_id
    from public.loopz_episode_shows s
    where (s.claimed_at is null or s.claimed_at < now() - interval '15 minutes')
      and (
        s.checked_on is null
        or (s.checked_on < p_today
            and ((s.next_air is not null and s.next_air between p_today - 7 and p_today + 7)
                 or (s.last_air is not null and s.last_air >= p_today - 7)
                 -- موسمٌ عاد ولم يكن معلناً يوم فُحص: المكتبةُ تعرف قادمَه (`follows.next_air_date` تحدّثه الرئيسيّة)
                 or exists (
                   select 1 from public.follows f
                   where f.tmdb_id = s.show_tmdb_id and f.media_type = 'tv'
                     and f.next_air_date between p_today - 7 and p_today + 7
                 )))
        or s.checked_on <= p_today - 14
      )
      and exists (
        select 1 from public.follows f
        where f.tmdb_id = s.show_tmdb_id and f.media_type = 'tv' and not coalesce(f.dropped, false)
      )
    order by s.checked_on nulls first, s.show_tmdb_id
    limit greatest(0, least(p_limit, 1000))
    for update of s skip locked
  )
  update public.loopz_episode_shows s
  set claimed_at = now()
  from due
  where s.show_tmdb_id = due.show_tmdb_id
  returning s.show_tmdb_id;
end;
$$;

revoke all on function public.loopz_episode_claim(date, integer) from public, anon, authenticated;
grant execute on function public.loopz_episode_claim(date, integer) to service_role;
