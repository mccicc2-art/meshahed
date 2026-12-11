-- MIGRATION 297 — 297_people_to_follow_v2 — 📄 توثيقٌ لا تشغيل (A-99، محادثةُ عمل ١١ ديسمبر ٢٠٢٦، أحمد «نفذ كل الجاهز»).
-- شُغِّلت على الإنتاج في 2026-12-03 06:26:04 UTC وسطرُها في سجلّ الهجرات: الإصدار 20261203062604 باسم `people_to_follow_v2`.
-- لماذا الملفّ: كان السطرُ في السجلّ بلا ملفٍّ في المستودع، فلا يُراجَع ما شُغِّل ولا يُعاد بناءُ القاعدة منه.
-- ما تحت هذا الرأس منسوخٌ حرفاً من `statements` في سطر السجلّ (md5 `15a98042038cd5891f407e1f4093121f` = ما على الإنتاج).
-- «أشخاصٌ قد تتابعهم» v2: من يشاركك أعمالاً ثمّ الأكثرُ متابعةً، للعضو المسجّل وحدَه، بحرّاس الخصوصيّة والحظر.
-- ⚠️ لا تُعِد تشغيلَه: الإنتاجُ فيه هذا الجسمُ.

create or replace function public.people_to_follow_v2(seed_keys text[] default null, want integer default 6)
returns table(id uuid, nickname text, username text, avatar_url text, hide_name boolean, shared integer, followers integer)
language sql
stable security definer
set search_path to 'public'
as $function$
with me as (
  select auth.uid() as uid
),
seeds as (
  select distinct split_part(k, '-', 1) as media_type, nullif(split_part(k, '-', 2), '')::integer as tmdb_id
  from unnest(
    coalesce(
      seed_keys,
      array(
        select f.media_type || '-' || f.tmdb_id
        from public.follows f, me
        where me.uid is not null and f.user_id = me.uid
        order by f.added_at desc
        limit 40
      )
    )
  ) as s(k)
  where k ~ '^(tv|movie)-[0-9]{1,9}$'
),
overlap as (
  select f.user_id as id, count(*)::integer as shared
  from public.follows f
  join seeds s on s.tmdb_id = f.tmdb_id and s.media_type = f.media_type, me
  where me.uid is not null
    and f.user_id <> me.uid
  group by f.user_id
  order by count(*) desc
  limit 50
),
popular as (
  select uf.following_id as id, count(*)::integer as followers
  from public.user_follows uf
  group by uf.following_id
  order by count(*) desc
  limit 50
),
pool as (
  select id from overlap
  union
  select id from popular
)
select
  p.id, p.nickname, p.username, p.avatar_url,
  false as hide_name,
  coalesce(o.shared, 0) as shared,
  coalesce(pp.followers, 0) as followers
from pool x
join public.profiles p on p.id = x.id
left join overlap o on o.id = x.id
left join popular pp on pp.id = x.id, me
where me.uid is not null
  and p.id <> me.uid
  and not coalesce(p.is_system, false)
  and coalesce(p.hide_name, false) = false
  and public.can_view_profile(p.id)
  and not public.is_blocked(me.uid, p.id)
  and not exists (select 1 from public.user_follows uf where uf.follower_id = me.uid and uf.following_id = p.id)
  and not exists (select 1 from public.follow_requests fr where fr.requester_id = me.uid and fr.target_id = p.id)
order by coalesce(o.shared, 0) desc, coalesce(pp.followers, 0) desc, p.id
limit least(greatest(coalesce(want, 6), 1), 12);
$function$;

revoke all on function public.people_to_follow_v2(text[], integer) from public, anon;
grant execute on function public.people_to_follow_v2(text[], integer) to authenticated;
