-- MIGRATION 280b — 280b_follow_people_page_v2 — 📄 توثيقٌ لا تشغيل (A-91، محادثةُ عمل ١١ ديسمبر ٢٠٢٦، أحمد «نفذ كل الجاهز»).
-- شُغِّلت على الإنتاج في 2026-11-29 08:09:04 UTC وسطرُها في سجلّ الهجرات: الإصدار 20261129080904 باسم `follow_people_page_v2`.
-- لماذا الملفّ: كان السطرُ في السجلّ بلا ملفٍّ في المستودع، فلا يُراجَع ما شُغِّل ولا يُعاد بناءُ القاعدة منه.
-- ما تحت هذا الرأس منسوخٌ حرفاً من `statements` في سطر السجلّ (md5 `b70cf4c64eca1d840913f9672309ff26` = ما على الإنتاج).
-- النسخةُ الثانية من صفحة المتابِعين/المتابَعين (280): فهرسان للترتيب الزمنيّ ومؤشّرُ صفحةٍ ثابت بالوقت والمعرّف، حتى ٥٠٠ في الصفحة.
-- ⚠️ لا تُعِد تشغيلَه: الإنتاجُ فيه هذا الجسمُ.

create index if not exists user_follows_following_recent_idx on public.user_follows (following_id, created_at desc, follower_id desc);
create index if not exists user_follows_follower_recent_idx on public.user_follows (follower_id, created_at desc, following_id desc);

create or replace function public.follow_people_page(
  target uuid,
  dir text,
  before timestamptz default null,
  before_id uuid default null,
  lim int default 100
)
 returns table(id uuid, nickname text, username text, avatar_url text, hide_name boolean, followed_at timestamptz)
 language sql stable security definer
 set search_path to 'public'
as $function$
  with allowed as (
    select
      case
        when target = auth.uid() then true
        when coalesce((select hide_follow_lists from public.profiles where id = target), false) then false
        else public.can_view_profile(target)
      end as ok
  ),
  edges as (
    select uf.follower_id as person_id, uf.created_at
    from public.user_follows uf
    where dir = 'followers' and uf.following_id = target
    union all
    select uf.following_id as person_id, uf.created_at
    from public.user_follows uf
    where dir = 'following' and uf.follower_id = target
  ),
  page as (
    select e.person_id, e.created_at, p.nickname, p.username, p.avatar_url, coalesce(p.hide_name, false) as hidden
    from edges e
    join public.profiles p on p.id = e.person_id
    where (select ok from allowed)
      and (before is null
           or e.created_at < before
           or (e.created_at = before and before_id is not null and e.person_id < before_id))
      and not exists (
        select 1 from public.blocks b
        where (b.blocker_id = auth.uid() and b.blocked_id = e.person_id)
           or (b.blocker_id = e.person_id and b.blocked_id = auth.uid())
      )
    order by e.created_at desc, e.person_id desc
    limit least(greatest(coalesce(lim, 100), 1), 500)
  )
  select
    d.person_id,
    case when d.hidden then null else d.nickname end,
    case when d.hidden then null else d.username end,
    case when d.hidden then null else d.avatar_url end,
    d.hidden,
    d.created_at
  from page d
  order by d.created_at desc, d.person_id desc;
$function$;

grant execute on function public.follow_people_page(uuid, text, timestamptz, uuid, int) to anon, authenticated;
