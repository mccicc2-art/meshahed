-- MIGRATION 278 — 278_members_rising_alltotals — 📄 توثيقٌ لا تشغيل (A-91، محادثةُ عمل ١١ ديسمبر ٢٠٢٦، أحمد «نفذ كل الجاهز»).
-- شُغِّلت على الإنتاج في 2026-11-28 10:49:15 UTC وسطرُها في سجلّ الهجرات: الإصدار 20261128104915 باسم `m278_members_rising_alltotals`.
-- لماذا الملفّ: كان السطرُ في السجلّ بلا ملفٍّ في المستودع، فلا يُراجَع ما شُغِّل ولا يُعاد بناءُ القاعدة منه.
-- ما تحت هذا الرأس منسوخٌ حرفاً من `statements` في سطر السجلّ (md5 `d8f77514a6c364333f1333ef6cf5ba85` = ما على الإنتاج).
-- قارئا لوحة الأعضاء: المجاميعُ الكلّيّة لخمسين عضواً على الأكثر، و«الصاعدون» (هذه الفترة مقابل السابقة) — بلا الحسابات المحظورة ولا النظام ولا الموقوفة.
-- ⚠️ لا تُعِد تشغيلَه: الإنتاجُ فيه هذا الجسمُ.

create or replace function public.people_all_totals(p_ids uuid[])
 returns table(user_id uuid, posts integer, reviews integer)
 language sql
 stable security definer
 set search_path to 'public'
as $function$
 with ids as (
   select distinct p.id
   from unnest(p_ids[1:50]) as u(id)
   join public.profiles p on p.id = u.id
   where coalesce(p.is_system, false) = false
     and p.suspended_at is null
     and not exists (
       select 1 from public.blocks b
       where (b.blocker_id = auth.uid() and b.blocked_id = p.id)
          or (b.blocker_id = p.id and b.blocked_id = auth.uid())
     )
 ),
 posts_all as ( select r.user_id, count(*)::int c from public.title_posts r join ids on ids.id = r.user_id where r.kind is null and r.hidden = false group by r.user_id ),
 reviews_all as ( select g.user_id, count(*)::int c from public.ratings g join ids on ids.id = g.user_id where g.review is not null and length(btrim(g.review)) > 0 and g.imported_from is null group by g.user_id )
 select ids.id, coalesce(pa.c, 0), coalesce(ra.c, 0)
 from ids
 left join posts_all pa on pa.user_id = ids.id
 left join reviews_all ra on ra.user_id = ids.id;
$function$;

create or replace function public.people_rising(p_days integer default 7, p_limit integer default 20)
 returns table(user_id uuid, nickname text, username text, avatar_url text, hide_name boolean, posts integer, reviews integer, total integer, prev_total integer)
 language sql
 stable security definer
 set search_path to 'public'
as $function$
 with win as ( select make_interval(days => least(greatest(coalesce(p_days, 7), 1), 30)) as w ),
 bounds as ( select now() - win.w as t0, now() - win.w * 2 as t_prev from win ),
 people as (
   select p.id, p.nickname, p.username, p.avatar_url, coalesce(p.hide_name, false) as hide_name
   from public.profiles p
   where coalesce(p.is_system, false) = false
     and p.suspended_at is null
     and not exists (
       select 1 from public.blocks b
       where (b.blocker_id = auth.uid() and b.blocked_id = p.id)
          or (b.blocker_id = p.id and b.blocked_id = auth.uid())
     )
 ),
 posts_now as ( select r.user_id, count(*)::int c from public.title_posts r, bounds where r.kind is null and r.hidden = false and r.created_at >= bounds.t0 group by r.user_id ),
 posts_prev as ( select r.user_id, count(*)::int c from public.title_posts r, bounds where r.kind is null and r.hidden = false and r.created_at >= bounds.t_prev and r.created_at < bounds.t0 group by r.user_id ),
 reviews_now as ( select g.user_id, count(*)::int c from public.ratings g, bounds where g.review is not null and length(btrim(g.review)) > 0 and g.imported_from is null and g.updated_at >= bounds.t0 group by g.user_id ),
 reviews_prev as ( select g.user_id, count(*)::int c from public.ratings g, bounds where g.review is not null and length(btrim(g.review)) > 0 and g.imported_from is null and g.updated_at >= bounds.t_prev and g.updated_at < bounds.t0 group by g.user_id )
 select pe.id,
   case when pe.hide_name then null else pe.nickname end,
   case when pe.hide_name then null else pe.username end,
   case when pe.hide_name then null else pe.avatar_url end,
   pe.hide_name,
   coalesce(pn.c, 0), coalesce(rn.c, 0),
   (coalesce(pn.c, 0) + coalesce(rn.c, 0))::int,
   (coalesce(pp.c, 0) + coalesce(rp.c, 0))::int
 from people pe
 left join posts_now pn on pn.user_id = pe.id
 left join posts_prev pp on pp.user_id = pe.id
 left join reviews_now rn on rn.user_id = pe.id
 left join reviews_prev rp on rp.user_id = pe.id
 where (coalesce(pn.c, 0) + coalesce(rn.c, 0)) > (coalesce(pp.c, 0) + coalesce(rp.c, 0))
 order by ((coalesce(pn.c, 0) + coalesce(rn.c, 0)) - (coalesce(pp.c, 0) + coalesce(rp.c, 0))) desc, pe.id
 limit least(greatest(coalesce(p_limit, 20), 1), 50);
$function$;

revoke all on function public.people_all_totals(uuid[]) from public;
revoke all on function public.people_rising(integer, integer) from public;
grant execute on function public.people_all_totals(uuid[]) to anon, authenticated, service_role;
grant execute on function public.people_rising(integer, integer) to anon, authenticated, service_role;

notify pgrst, 'reload schema';
