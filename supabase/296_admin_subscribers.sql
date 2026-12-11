-- MIGRATION 296 — 296_admin_subscribers — 📄 توثيقٌ لا تشغيل (A-99، محادثةُ عمل ١١ ديسمبر ٢٠٢٦، أحمد «نفذ كل الجاهز»).
-- شُغِّلت على الإنتاج في 2026-12-02 20:07:06 UTC وسطرُها في سجلّ الهجرات: الإصدار 20261202200706 باسم `296_admin_subscribers`.
-- لماذا الملفّ: كان السطرُ في السجلّ بلا ملفٍّ في المستودع، فلا يُراجَع ما شُغِّل ولا يُعاد بناءُ القاعدة منه.
-- ما تحت هذا الرأس منسوخٌ حرفاً من `statements` في سطر السجلّ (md5 `3d3c2df39c6e14dd2c0816ef62a962da` = ما على الإنتاج).
-- سطرا سجلٍّ بالاسم نفسه: 20261202200057 (الجسمُ نفسُه بلا التعليقات) ثمّ 20261202200706 (هذا النصّ كاملاً بتعليقاته).
-- ⚠️ لا تُعِد تشغيلَه: الإنتاجُ فيه هذا الجسمُ.

-- MIGRATION 296 — admin_subscribers (task 718 · Ahmed 2 Dec 2026: «حدث صفحة الادمن بحيث اشوف المشتركين», design «ج»).
-- What: ONE new read-only function. No table, column, index, policy or data changes.
-- Why:  /admin/subscriptions shows counts only (`admin_billing_summary`); the owner asked to see WHO the subscribers are.
-- Who:  admins only — `am_admin()` in the body (the same guard as every `admin_*` reader); anyone else gets NULL.
-- Privacy: returns username, nickname and avatar only. NO email, NO external store ids, NO partner identity (a boolean).
-- Same definition of «real» as `admin_billing_summary`: provider = 'revenuecat' AND environment = 'production'.
-- Sandbox rows are never returned. Manual grants come back as their own group and are never mixed with paid ones.
-- One row per store subscriber (their best row), so a plan upgrade does not show the same person as cancelled or ended.
-- Run: production, outside 13:00–20:00 UTC, one statement batch. Roll back: `drop function public.admin_subscribers();`
--      (the page then says the list is unavailable and keeps its counts — nothing else reads this function).

set lock_timeout = '3s';
set statement_timeout = '60s';

create or replace function public.admin_subscribers()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with base as (
    select s.*,
           /* `coalesce`: صفٌّ بلا تاريخ نهايةٍ يُقرأ NULL لا false، وNULL يتصدّر الترتيبَ التنازليَّ فيُختار مكانَ الصفِّ الحيّ */
           coalesce(s.status <> 'expired' and s.current_period_end > now(), false) as live
      from public.subscriptions s
     where s.environment = 'production'
       and s.provider in ('revenuecat', 'manual')
  ),
  /* صفٌّ واحدٌ لكلِّ مشتركٍ من المتجر: من رقّى خطّتَه في Google Play يبقى صفُّه القديمُ «ملغًى» ٤٨ ساعةً ثمّ بلا حدث
     انتهاء — فيُقرأ «ألغى التجديد» ثمّ «انتهى» وهو مشتركٌ نشِط. يُؤخذ أحسنُ صفوفه: الحيُّ المتجدّد، ثمّ الحيّ، ثمّ الأحدث */
  store as (
    select distinct on (coalesce(b.user_id::text, b.id::text)) b.*
      from base b
     where b.provider = 'revenuecat'
     order by coalesce(b.user_id::text, b.id::text),
              (b.live and not coalesce(b.cancel_at_period_end, false) and b.status = 'active') desc,
              b.live desc,
              b.current_period_end desc nulls last,
              b.id
  ),
  tagged as (
    select x.*,
           case
             when x.live and (coalesce(x.cancel_at_period_end, false) or x.status in ('canceled', 'past_due'))
                    then 'attention'
             when x.live then 'active'
             /* انتهى فعلاً (لا صفٌّ بلا تاريخ) وفي آخر ثلاثين يوماً — بنهاية فترته، وإن غابت فبآخر تحديثٍ لصفّه */
             when (x.status = 'expired' or x.current_period_end <= now())
                  and coalesce(x.current_period_end, x.updated_at) > now() - interval '30 days' then 'ended'
           end as grp
      from store x
    union all
    select m.*,
           case when m.status <> 'expired' and (m.current_period_end is null or m.current_period_end > now())
                then 'manual' end as grp
      from base m
     where m.provider = 'manual'
  ),
  ranked as (
    select g.*,
           case g.grp when 'attention' then 0 when 'active' then 1 when 'ended' then 2 else 3 end as rk,
           case when g.grp = 'ended' then -extract(epoch from coalesce(g.current_period_end, g.updated_at))
                else extract(epoch from g.current_period_end) end as ord
      from tagged g
     where g.grp is not null
  )
  select case when not public.am_admin() then null else jsonb_build_object(
    'at', now(),
    /* العددُ كلُّه قبل الحدّ — كي تقول الصفحةُ «يُعرض أوّلُ ألف» ولا تقطع صامتةً */
    'total', (select count(*) from ranked),
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id',          t.id,
               'grp',         t.grp,
               'why',         case when t.grp = 'attention'
                                   then case when t.status = 'past_due' then 'payment' else 'cancelled' end end,
               'user_id',     t.user_id,
               'username',    p.username,
               'nickname',    p.nickname,
               'avatar_url',  p.avatar_url,
               'plan',        t.plan,
               'product_id',  t.product_id,
               'store',       t.store,
               'period_type', t.period_type,
               'period_end',  t.current_period_end,
               'via_partner', t.partner_id is not null
             )
             /* ما يحتاج نظراً ثمّ النشِط ثمّ المنتهي ثمّ المنح؛ وداخل كلٍّ: الأقربُ نهايةً أوّلاً، وفي المنتهي الأحدثُ انتهاءً أوّلاً */
             order by t.rk, t.ord asc nulls last, t.id)
        from (select * from ranked order by rk, ord asc nulls last, id limit 1000) t
        left join public.profiles p on p.id = t.user_id
    ), '[]'::jsonb)
  ) end;
$$;

revoke all on function public.admin_subscribers() from public, anon;
grant execute on function public.admin_subscribers() to authenticated, service_role;
