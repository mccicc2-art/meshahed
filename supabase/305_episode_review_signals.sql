-- ============================================================
--  ٣٠٥ — جرسُ مراجعة الحلقة + قراءتُها بصفٍّ واحد (T811)
--
--  أحمد ٦ ديسمبر ٢٠٢٦: «نفذ و اصلح المتبقي بدون رفع» — ما بقي من شريط مراجعة الحلقة (T807، الهجرة ٣٠٤):
--
--  ١) `my_signals_v5()` — **جرسُ v4 كما هو ومعه أربعةُ أنواع**: أعجبه رأيك في الحلقة (`ep_like`) · ردّ على رأيك في الحلقة
--     (`ep_reply`) · ردّ على ردّك تحت رأيٍ في حلقة (`ep_reply_reply`) · ذكرك بـ@ في ردٍّ تحت رأيٍ في حلقة (`ep_mention`).
--     صاحبُ المراجعة يقرأ «ردّ على رأيك» دائماً ولو كان الردُّ على ردّه (كالدفع — مراجعةُ الوكيل)، وما بين صاحب المراجعة وغيره
--     حظرٌ أو حسابٌ خاصّ لا يصله ما لا يستطيع فتحه. لماذا دالّةٌ تلفّ v4 لا نسخةٌ معدَّلةٌ منها: v4 ثلاثةَ
--     عشرَ ألفَ حرف، ونسخُها لإضافة ثلاثة فروعٍ يفتح باباً لخطأٍ في سطرٍ لم يُقصد مسُّه. الشكلُ نفسُه (الأعمدةُ نفسُها)،
--     فالتطبيقُ والويبُ يقرآنها كما يقرآن v4: `owner_id` صاحبُ المراجعة، و`ref` = «الموسم:الحلقة»، و`item` الردّ.
--     الحارسُ حارسُ v4: من حظرته أو حظرك لا يُرى، والاسمُ يُخفى بـ`hide_name`، وثلاثون يوماً، وثلاثون سطراً.
--  ٢) `unread_signals()` تعدّ من v5 — فالرقمُ على الجرس يعرف الأنواعَ الجديدة.
--  ٣) `episode_review_of(show, season, episode, user)` — مراجعةُ حلقةٍ واحدة لصاحبها بحارس `episode_reviews` (٢٩٩) ومعها صورُها.
--     لماذا: خيطُ المراجعة كان يقرؤها من `episode_reviews` (أحدثُ خمسين)، فمراجعةٌ أقدمُ في حلقةٍ مزدحمة لا يُفتح خيطُها.
--
--  الرجوع:
--    create or replace function public.unread_signals() returns integer language sql stable security definer
--      set search_path to 'public' as $$ select count(*)::integer from public.my_signals_v4() s where s.is_new; $$;
--    drop function if exists public.my_signals_v5();
--    drop function if exists public.episode_review_of(integer, integer, integer, uuid);
-- ============================================================

create or replace function public.my_signals_v5()
returns table (kind text, actor_id uuid, nickname text, username text, avatar_url text, hide_name boolean, tmdb_id integer, media_type text, title text, at timestamptz, is_new boolean, list_id uuid, list_slug text, owner_id uuid, ref text, item uuid)
language sql
stable
security definer
set search_path to 'public'
as $$
with me as (
  select auth.uid() as uid,
         (select p.notif_seen_at from public.profiles p where p.id = auth.uid()) as seen,
         (select '(^|[^A-Za-z0-9_@])@' || lower(p.username) || '([^A-Za-z0-9_]|$)'
            from public.profiles p where p.id = auth.uid() and p.username ~ '^[A-Za-z0-9_]{3,24}$') as mention_re
),
ep as (
  select 'ep_like'::text as kind, l.liker_id as actor_id, l.show_tmdb_id as tmdb_id, fo.title, l.created_at as at,
         l.review_user_id as owner_id, (l.season_number || ':' || l.episode_number) as ref, null::uuid as item
    from public.episode_review_likes l
    left join public.follows fo on fo.user_id = l.review_user_id and fo.tmdb_id = l.show_tmdb_id and fo.media_type = 'tv'
   cross join me
   where l.review_user_id = me.uid
     and l.liker_id <> me.uid
     and l.created_at >= now() - interval '30 days'
  union all
  select case when r.review_user_id <> me.uid
               and exists (select 1 from public.episode_review_replies p where p.id = r.parent_id and p.user_id = me.uid)
              then 'ep_reply_reply' else 'ep_reply' end,
         r.user_id, r.show_tmdb_id, fo.title, r.created_at,
         r.review_user_id, (r.season_number || ':' || r.episode_number), r.id
    from public.episode_review_replies r
    left join public.follows fo on fo.user_id = r.review_user_id and fo.tmdb_id = r.show_tmdb_id and fo.media_type = 'tv'
   cross join me
   where r.hidden = false
     and r.user_id <> me.uid
     and r.created_at >= now() - interval '30 days'
     and (
       r.review_user_id = me.uid
       or (exists (select 1 from public.episode_review_replies p where p.id = r.parent_id and p.user_id = me.uid)
           and public.can_view_profile(r.review_user_id)
           and not coalesce(public.is_blocked(me.uid, r.review_user_id), false))
     )
  union all
  select 'ep_mention', r.user_id, r.show_tmdb_id, fo.title, r.created_at,
         r.review_user_id, (r.season_number || ':' || r.episode_number), r.id
    from public.episode_review_replies r
    left join public.follows fo on fo.user_id = r.review_user_id and fo.tmdb_id = r.show_tmdb_id and fo.media_type = 'tv'
   cross join me
   where me.mention_re is not null
     and r.hidden = false
     and r.user_id <> me.uid
     and r.review_user_id <> me.uid
     and r.created_at >= now() - interval '30 days'
     and position('@' in r.body) > 0
     and r.body ~* me.mention_re
     and (select count(distinct lower(m[2]))
            from regexp_matches(r.body, '(^|[^A-Za-z0-9_@])@([A-Za-z0-9_]{3,24})(?![A-Za-z0-9_])', 'g') m) <= 12
     and public.can_view_profile(r.review_user_id)
     and not coalesce(public.is_blocked(me.uid, r.review_user_id), false)
     and not exists (select 1 from public.episode_review_replies q where q.id = r.parent_id and q.user_id = me.uid)
)
select s.* from (
  select * from public.my_signals_v4()
  union all
  select e.kind,
         e.actor_id,
         case when coalesce(pr.hide_name, false) then null else pr.nickname end,
         case when coalesce(pr.hide_name, false) then null else pr.username end,
         case when coalesce(pr.hide_name, false) then null else pr.avatar_url end,
         coalesce(pr.hide_name, false),
         e.tmdb_id, 'tv'::text, e.title, e.at,
         (me.seen is null or e.at > me.seen),
         null::uuid, null::text, e.owner_id, e.ref, e.item
    from ep e
    join public.profiles pr on pr.id = e.actor_id
   cross join me
   where not public.is_blocked(me.uid, e.actor_id)
) s
order by s.at desc
limit 30;
$$;
revoke all on function public.my_signals_v5() from public, anon;
grant execute on function public.my_signals_v5() to authenticated;

create or replace function public.unread_signals()
returns integer
language sql
stable
security definer
set search_path to 'public'
as $$
  select count(*)::integer from public.my_signals_v5() s where s.is_new;
$$;

create or replace function public.episode_review_of(p_show integer, p_season integer, p_episode integer, p_user uuid)
returns table (id uuid, nickname text, username text, avatar_url text, hide_name boolean, rating smallint, review text, updated_at timestamptz, has_spoiler boolean, images jsonb)
language sql
stable
security definer
set search_path = public
as $$
  select r.user_id,
         case when coalesce(p.hide_name, false) then null else p.nickname end,
         case when coalesce(p.hide_name, false) then null else p.username end,
         case when coalesce(p.hide_name, false) then null else p.avatar_url end,
         coalesce(p.hide_name, false),
         r.rating,
         r.review,
         r.updated_at,
         coalesce(r.has_spoiler, false),
         r.images
    from public.episode_ratings r
    join public.profiles p on p.id = r.user_id
   where r.user_id = p_user
     and r.show_tmdb_id = p_show
     and r.season_number = p_season
     and r.episode_number = p_episode
     and nullif(btrim(coalesce(r.review, '')), '') is not null
     and public.can_view_profile(r.user_id)
     and (auth.uid() is null or auth.uid() = r.user_id or not coalesce(public.is_blocked(auth.uid(), r.user_id), false));
$$;
revoke all on function public.episode_review_of(integer, integer, integer, uuid) from public;
grant execute on function public.episode_review_of(integer, integer, integer, uuid) to anon, authenticated;
