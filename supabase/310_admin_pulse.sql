-- MIGRATION 310 — admin_pulse (task 829 · Ahmed 7 Dec 2026: «ابغا كل المؤشرات قدامي … كل مؤشر يعلمني هل هو متحسن او ساء», «أ نفذ»).
-- What: ONE new read-only function. No table, column, index, policy or data changes.
-- Why:  the admin home shows every indicator with «improved / worse». `admin_overview` has today's numbers but
--       not what they are compared with: yesterday up to the same hour, yesterday's active members, the previous
--       seven days, the previous 24 hours of errors, paid subscribers a week ago.
-- Who:  admins only — `am_admin()` in the body; anyone else gets NULL. Counts only: no row, name or email leaves.
-- Same definitions as `admin_overview` (auth.users not deleted · Riyadh day via `loopz_today()` · the same error kinds
--       left out) and as `admin_billing_summary` (real = revenuecat + production; live = not expired and not ended),
--       except that free trials are left out of «paid». The two 7-day active windows are COMPLETED days only.
-- Run: production, outside 13:00–20:00 UTC, one batch. Roll back: `drop function public.admin_pulse();`
--      (the home page then says the comparison is unavailable; nothing else reads this function).

set lock_timeout = '3s';
set statement_timeout = '60s';

create or replace function public.admin_pulse()
returns jsonb
language sql
stable
security definer
set search_path = public, auth, pg_temp
as $$
  with t as (
    select now() as ts,
           public.loopz_today() as today,
           /* منتصفُ ليل الرياض لحظةً مطلقة — «اليوم» في كلِّ عدٍّ هنا يبدأ منها */
           (public.loopz_today()::timestamp at time zone 'Asia/Riyadh') as day_start
  ),
  /* «مدفوعة» لا تشمل التجربةَ المجّانيّة: صاحبُها لم يدفع بعد */
  real as (
    select * from public.subscriptions
     where provider = 'revenuecat' and environment = 'production'
       and upper(coalesce(period_type, '')) <> 'TRIAL'
  )
  select case when not public.am_admin() then null else (
    select jsonb_build_object(
      'at', t.ts,
      'signups', (select jsonb_build_object(
          'today',     count(*) filter (where u.created_at >= t.day_start),
          /* أمس حتى الساعة نفسها: مقارنةُ يومٍ لم ينتهِ بيومٍ كاملٍ تُظهر كلَّ صباحٍ هبوطاً لم يقع */
          'yday_same', count(*) filter (where u.created_at >= t.day_start - interval '1 day'
                                          and u.created_at <  t.ts - interval '1 day'),
          'yday',      count(*) filter (where u.created_at >= t.day_start - interval '1 day'
                                          and u.created_at <  t.day_start))
        from auth.users u where u.deleted_at is null and u.created_at >= t.day_start - interval '1 day'),
      /* فرقُ المجموع عن أمس هو `signups.today` نفسُه — عدٌّ ثانٍ «عند منتصف الليل» يختلف عنه بحسابٍ بلا تاريخ إنشاء */
      'members', (select jsonb_build_object('total', count(*)) from auth.users u where u.deleted_at is null),
      /* `user_active_days` يحفظ اليومَ لا الساعة — فلا «أمس حتى الساعة نفسها» هنا، والصفحةُ تعرف ذلك */
      /* الأسبوعان أيّامٌ مكتملةٌ كلُّها (حتى أمس): سبعةٌ فيها يومٌ لم ينتهِ مقابل سبعةٍ كاملة تُظهر كلَّ صباحٍ هبوطاً لم يقع */
      'active', (select jsonb_build_object(
          'today', count(distinct d.user_id) filter (where d.day = t.today),
          'yday',  count(distinct d.user_id) filter (where d.day = t.today - 1),
          'd7',    count(distinct d.user_id) filter (where d.day between t.today - 7 and t.today - 1),
          'prev7', count(distinct d.user_id) filter (where d.day between t.today - 14 and t.today - 8))
        from public.user_active_days d where d.day >= t.today - 14),
      'errors', (select jsonb_build_object(
          'h24',    count(*) filter (where e.at >  t.ts - interval '24 hours'),
          'prev24', count(*) filter (where e.at <= t.ts - interval '24 hours'))
        from public.runtime_errors e
       where e.at > t.ts - interval '48 hours'
         and coalesce(e.kind, '') not in ('perf', 'AppDiag', 'TrailerSignal', 'NativeGate')),
      /* الجدولُ يحفظ الحالَ الآن لا تاريخَها: «قبل أسبوع» = الآن − من اشترك في الأسبوع + من انتهى فيه (تقريب، والصفحةُ تقوله) */
      'paid', (select jsonb_build_object(
          'now',      count(*) filter (where r.status <> 'expired' and r.current_period_end > t.ts),
          'new_7d',   count(*) filter (where coalesce(r.first_purchase_at, r.created_at) > t.ts - interval '7 days'),
          'ended_7d', count(*) filter (where (r.status = 'expired' or r.current_period_end <= t.ts)
                                         and coalesce(r.current_period_end, r.updated_at) > t.ts - interval '7 days'))
        from real r)
    ) from t
  ) end;
$$;

revoke all on function public.admin_pulse() from public, anon;
grant execute on function public.admin_pulse() to authenticated, service_role;

-- Checks after running:
--   select proacl from pg_proc where proname = 'admin_pulse';   -- {postgres, authenticated, service_role}; no «=X», no anon
--   select public.admin_pulse();                                -- SQL editor has no session ⇒ NULL (the guard works)
