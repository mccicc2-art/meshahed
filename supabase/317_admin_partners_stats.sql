-- 317 — T863 (أحمد ٨ ديسمبر ١٥:٢٥ «نعم»): **قائمةُ الشركاء تقول ما جاء به كلُّ شريك** — النقراتُ والمشتركون والعمولة.
--
-- ⚠️ ما كان: `admin_partners()` (الهجرة ٣١٤) تعيد الاسمَ والكودَ والتاريخَ وعددَ المنضمّين فقط، والأرقامُ الثلاثة الباقية
--    في جداولها (`partner_clicks` و`referrals.subscribed_at` و`partner_commissions`) لا تُرى في اللوحة — المشرفُ لا يعرف
--    أيَّ شريكٍ يأتي بنتيجة.
--
-- ١) **`clicks`** — مجموعُ `partner_clicks.hits` (نقراتُ رابطه، مجمَّعةً يوميّاً — الهجرة ١٥٥).
-- ٢) **`subscribed`** — من انضمّ عبره ثمّ اشترك فعلاً (`subscribed_at`) — التعريفُ نفسُه في `my_partner_earnings` (٢٣٨).
-- ٣) **`earned`** — صافي العمولة بالريال: المكسوبُ ناقصاً المستردّ (`reversed` سالبة) — كـ`total` في لوحة الشريك نفسِه،
--    فيرى المشرفُ الرقمَ الذي يراه الشريك.
--
-- 📌 تغييرُ أعمدة `returns table` لا يتمّ بـ`create or replace` — تُسقَط الدالةُ وتُبنى في المعاملة نفسِها، والصلاحياتُ تُعاد.
--    الحارسُ كما هو: `am_admin()` في جسمها، وEXECUTE للمسجَّلين وحدهم.
-- ⚠️ الترتيب: بعد ٣١٤ (يقرأ `partners.ended_at`) — وهي حيّةٌ في الإنتاج منذ ٨ ديسمبر.
-- ⚠️ الإنتاج: يُشغَّل بإذن أحمد (DDL) بعد تجربته على مشروع المعاينة.
set lock_timeout = '3s';
set statement_timeout = '60s';

begin;

drop function if exists public.admin_partners();

create function public.admin_partners()
returns table (user_id uuid, username text, code text, approved_at timestamptz, ended_at timestamptz, joined integer,
               clicks integer, subscribed integer, earned numeric)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p.user_id, pr.username, p.code, p.approved_at, p.ended_at,
         (select count(*)::int from public.referrals r where r.inviter_id = p.user_id and r.source = 'partner'),
         /* ٣١٧ */
         coalesce((select sum(c.hits)::int from public.partner_clicks c where c.partner_id = p.user_id), 0),
         (select count(*)::int from public.referrals r
           where r.inviter_id = p.user_id and r.source = 'partner' and r.subscribed_at is not null),
         coalesce((select sum(c.amount) from public.partner_commissions c where c.partner_id = p.user_id), 0)::numeric
    from public.partners p
    left join public.profiles pr on pr.id = p.user_id
   where public.am_admin()
   order by (p.ended_at is null) desc, coalesce(p.ended_at, p.approved_at) desc
   limit 200;
$$;
revoke all on function public.admin_partners() from public, anon;
grant execute on function public.admin_partners() to authenticated;

commit;
