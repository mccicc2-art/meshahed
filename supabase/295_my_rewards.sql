-- ============================================================
--  ٢٩٥ — my_week_standing() · my_invite_progress() — **صفحةُ «المكافآت»** (T715)
--
--  أحمد ٢ ديسمبر ٢٠٢٦: صفحةُ «المكافآت» تجمع طرقَ كسب Plus، ثمّ على ما كشفته
--  مراجعةُ الوكيل الثاني: «١ و٢ رتّبها وضِف ما تحتاج لتفعيلها».
--
--  ١) `my_week_standing()` — **ترتيبُ الجائزة لا ترتيبُ اللوحة**: كان «ترتيبك
--     هذا الأسبوع» يُقرأ من `people_leaderboard`، وتلك تُسقط الموقوفين ومن
--     حظرهم القارئ، و`award_weekly_top` لا تُسقطهما — فقد يرى العضوُ «الثالث»
--     وجائزتُه صفر. هنا **عدُّ `award_weekly_top` نفسُه حرفاً** (منشوراتُ
--     النقاش الظاهرة + المراجعاتُ ذاتُ النصّ غيرُ المستوردة، بلا الحسابات
--     النظاميّة) للأسبوع الجاري من السبت بتوقيت الرياض، **وأيّامُ الجائزة من
--     `weekly_top.days` نفسِها** لا من جدولٍ يُنسخ في الشيفرة.
--     ⚠️ إن تغيّر عدُّ `award_weekly_top` يتغيّر هنا معه (ابحث عن «T715» فيها).
--
--  ٢) `my_invite_progress()` — **تقدّمُ الصديق نحو الاحتساب**: شرطا
--     `qualify_referral` نفسُهما (٥ أعمالٍ في مكتبته · ٣ أيّامٍ نشطةٍ خلال
--     أوّل ١٤ يوماً)، **مسقوفَين بحدّهما** (٥ و٣) — فلا يعرف الداعي حجمَ مكتبة
--     صديقه ولا عددَ أيّامه، بل كم بقي له فقط. لمن لم يُحتسب ولم يُرفض وحدَه.
--
--  قراءتان لصاحبهما (`auth.uid()`) — لا معرّفَ في الطلب، ولا كتابة.
--
--  الرجوع:
--    drop function if exists public.my_week_standing();
--    drop function if exists public.my_invite_progress();
-- ============================================================

create or replace function public.my_week_standing()
returns table (week_rank integer, award_days integer)
language sql
stable
security definer
set search_path = public
as $$
  with b as (
    select (
      date_trunc('week', (now() at time zone 'Asia/Riyadh') + interval '2 days')
      - interval '2 days'
    ) at time zone 'Asia/Riyadh' as w_begin
  ),
  posts_w as (
    select r.user_id, count(*)::int c
      from public.title_posts r, b
     where r.kind is null and r.hidden = false
       and r.created_at >= b.w_begin and r.created_at < b.w_begin + interval '7 days'
     group by r.user_id
  ),
  reviews_w as (
    select g.user_id, count(*)::int c
      from public.ratings g, b
     where g.review is not null and length(btrim(g.review)) > 0 and g.imported_from is null
       and g.updated_at >= b.w_begin and g.updated_at < b.w_begin + interval '7 days'
     group by g.user_id
  ),
  tally as (
    select u.user_id, sum(u.c)::int as total
      from (select * from posts_w union all select * from reviews_w) u
      join public.profiles p on p.id = u.user_id and coalesce(p.is_system, false) = false
     group by u.user_id
  ),
  ranked as (
    select user_id, row_number() over (order by total desc, user_id) as rk
      from tally
     where total > 0
  )
  select
    (select rk::int from ranked where user_id = auth.uid()),
    (select coalesce(sum(w.days), 0)::int from public.weekly_top w where w.user_id = auth.uid())
  where auth.uid() is not null;
$$;

revoke all on function public.my_week_standing() from public, anon;
grant execute on function public.my_week_standing() to authenticated;

-- `window_open`: مهلةُ الأيّام الثلاثة (أوّلُ ١٤ يوماً) ما زالت مفتوحة — من فاتته لن يُحتسب، فلا يُعرض له تقدّمٌ لا يكتمل
drop function if exists public.my_invite_progress();
create function public.my_invite_progress()
returns table (person uuid, works integer, days integer, window_open boolean)
language sql
stable
security definer
set search_path = public
as $$
  select r.invitee_id,
         (select count(*)::int from (select 1 from public.follows f where f.user_id = r.invitee_id limit 5) s),
         (select count(*)::int from (
            select 1 from public.user_active_days d
              join auth.users u on u.id = r.invitee_id
             where d.user_id = r.invitee_id and d.day <= (u.created_at + interval '14 days')::date
             limit 3) s),
         (select current_date <= (u.created_at + interval '14 days')::date from auth.users u where u.id = r.invitee_id)
    from public.referrals r
   where r.inviter_id = auth.uid() and r.source = 'friend'
     and r.qualified_at is null and r.rejected_at is null
   order by r.created_at desc
   limit 500;
$$;

revoke all on function public.my_invite_progress() from public, anon;
grant execute on function public.my_invite_progress() to authenticated;

-- فحصُ صحّة:
--   select proname, prosecdef from pg_proc where proname in ('my_week_standing', 'my_invite_progress');  -- صفّان، true
--   select * from public.my_week_standing();   -- بلا جلسة: لا صفّ
