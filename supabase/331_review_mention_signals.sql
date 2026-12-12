-- 331 — «ذكرك في مراجعته» سطراً دائماً في الجرس (T951، أحمد ١٢ ديسمبر «نفذ»)
-- منذ T924 يُدفع إشعارُ `mention_review` حين يُذكر عضوٌ بـ@ في مراجعة عملٍ أو حلقة، لكنّ الجرس لا يعرفه: يختفي بعد الدفع.
-- `my_signals_v6` = `my_signals_v5` + فرعُ المراجعات بشروط الإشارات القائمة نفسِها: نمطُ @الاسم بحدوده، ١٢ اسماً على الأكثر،
-- المراجعةُ ظاهرة، صاحبُها يراه القارئ (`can_view_profile`) ولا حظرَ بينهما، وخلال ٣٠ يوماً. `owner_id` صاحبُ المراجعة، و`ref`
-- «الموسم:الحلقة» لمراجعة الحلقة (كما يدفعه `notifyReviewMentions`). و`unread_signals` تعدّ v6.
create or replace function public.my_signals_v6()
returns table(kind text, actor_id uuid, nickname text, username text, avatar_url text, hide_name boolean, tmdb_id integer, media_type text, title text, at timestamp with time zone, is_new boolean, list_id uuid, list_slug text, owner_id uuid, ref text, item uuid)
language sql
stable security definer
set search_path to 'public'
as $function$
with me as (
  select auth.uid() as uid,
         (select p.notif_seen_at from public.profiles p where p.id = auth.uid()) as seen,
         (select '(^|[^A-Za-z0-9_@])@' || lower(p.username) || '([^A-Za-z0-9_]|$)'
            from public.profiles p where p.id = auth.uid() and p.username ~ '^[A-Za-z0-9_]{3,24}$') as mention_re
),
mr as (
  select r.user_id as actor_id, r.tmdb_id, r.media_type, r.title, r.updated_at as at, null::text as ref, r.review as body
    from public.ratings r, me
   where me.mention_re is not null
     and r.user_id <> me.uid
     and coalesce(r.hidden, false) = false
     and r.updated_at >= now() - interval '30 days'
     and position('@' in coalesce(r.review, '')) > 0
     and r.review ~* me.mention_re
  union all
  select e.user_id, e.show_tmdb_id, 'tv', fo.title, e.updated_at, (e.season_number || ':' || e.episode_number), e.review
    from public.episode_ratings e
    left join public.follows fo on fo.user_id = e.user_id and fo.tmdb_id = e.show_tmdb_id and fo.media_type = 'tv'
   cross join me
   where me.mention_re is not null
     and e.user_id <> me.uid
     and e.updated_at >= now() - interval '30 days'
     and position('@' in coalesce(e.review, '')) > 0
     and e.review ~* me.mention_re
)
select s.* from (
  select * from public.my_signals_v5()
  union all
  select 'mention_review'::text,
         m.actor_id,
         case when coalesce(pr.hide_name, false) then null else pr.nickname end,
         case when coalesce(pr.hide_name, false) then null else pr.username end,
         case when coalesce(pr.hide_name, false) then null else pr.avatar_url end,
         coalesce(pr.hide_name, false),
         m.tmdb_id, m.media_type, m.title, m.at,
         (me.seen is null or m.at > me.seen),
         null::uuid, null::text, m.actor_id, m.ref, null::uuid
    from mr m
    join public.profiles pr on pr.id = m.actor_id
   cross join me
   where (select count(distinct lower(x[2]))
            from regexp_matches(m.body, '(^|[^A-Za-z0-9_@])@([A-Za-z0-9_]{3,24})(?![A-Za-z0-9_])', 'g') x) <= 12
     and public.can_view_profile(m.actor_id)
     and not coalesce(public.is_blocked(me.uid, m.actor_id), false)
) s
order by s.at desc
limit 30;
$function$;

revoke all on function public.my_signals_v6() from public, anon;
grant execute on function public.my_signals_v6() to authenticated, service_role;

create or replace function public.unread_signals()
returns integer
language sql
stable security definer
set search_path to 'public'
as $function$
  select count(*)::integer from public.my_signals_v6() s where s.is_new;
$function$;

do $$
begin
  perform * from public.my_signals_v6() limit 1;
  perform public.unread_signals();
end $$;
