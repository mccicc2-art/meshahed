-- ====== 321 — نشاطُ المجتمع لا يُظهر مراجعات الحساب الخاصّ لغير متابعيه (تمهيدٌ لـ A-108 الجزء الثاني) ======
--
-- أحمد ١١ ديسمبر ٢٠٢٦: «نفذ الخطوات الثلاثة واذن لك بالهجرة».
--
-- ✅ شُغِّلت: الإنتاج uvgmvrdrxzpudoldjxaa والمعاينة zzrbebfuzfimrrutefeg — ١١ ديسمبر ٢٠٢٦،
--    في سجلّ الهجرات باسم 321_community_activity_private.
--
-- لماذا: `community_activity` (بنسختيها) كانت تحجب المحظورين وحدَهم، فتُظهر مراجعات الحساب الخاصّ لغير متابعيه —
-- ٣ أعضاء أعجبوا يوم ١٠ ديسمبر بمراجعاتِ حسابٍ خاصٍّ لا يتابعونه. باقي دوالّ القراءة (title_reviews · episode_reviews ·
-- feed_review_images · profile_activity …) تستعمل `can_view_profile` من قبل؛ فهذه تلحق بها بالقاعدة نفسها:
-- صاحبُ الحساب، أو حسابٌ عامّ، أو متابِعٌ مقبول، أو منحةُ مكتبة؛ والموقوفُ للمشرف وحدَه.
-- `following_activity` (القديمة) لم تُلمس: لا تعرض إلّا من يتابعهم العضو، ومتابعةُ الخاصّ لا تتمّ إلّا بقبوله.
--
-- لا تغيير في الأعمدة ولا في الصلاحيّات (create or replace يُبقيها).
--
-- تحقُّقها بعد التشغيل (١١ ديسمبر على الإنتاج):
--   صاحبُ الحساب الخاصّ يرى مراجعاته الأربع في النشاط؛ أحدُ الأعضاء الثلاثة لا يرى منها شيئاً؛ ٣٠ عنصراً في ≈ ٤٠ م.ث.
--
-- للرجوع: أعد النسختين بلا سطر `where public.can_view_profile(x.id)`.

set lock_timeout = '3s';
set statement_timeout = '60s';

begin;

create or replace function public.community_activity()
 returns table(id uuid, nickname text, username text, avatar_url text, hide_name boolean, tmdb_id integer, media_type text, rating smallint, review text, title text, poster_path text, updated_at timestamp with time zone, list_id uuid, list_name text, list_slug text, has_spoiler boolean, list_cover text)
 language sql stable security definer set search_path to 'public'
as $function$
  with feed as (
    select r.user_id as id, r.tmdb_id, r.media_type, r.rating, r.review, r.title, r.poster_path, r.updated_at,
      null::uuid as list_id, null::text as list_name, null::text as list_slug,
      coalesce(r.has_spoiler, false) as has_spoiler, null::text as list_cover
    from public.ratings r
    where length(btrim(coalesce(r.review, ''))) > 0
      and coalesce(r.hidden, false) = false and r.imported_from is null
      and (auth.uid() is null or not public.is_blocked(auth.uid(), r.user_id))
    union all
    select lr.user_id, 0, 'movie', lr.rating, lr.body, ul.name, null::text, lr.updated_at, ul.id, ul.name, ul.source_slug,
      coalesce(lr.has_spoiler, false), ul.cover_backdrop
    from public.list_reviews lr
    join public.user_lists ul on ul.id = lr.list_id
    where length(btrim(coalesce(lr.body, ''))) > 0
      and coalesce(lr.hidden, false) = false
      and ul.is_public
      and (auth.uid() is null or not public.is_blocked(auth.uid(), lr.user_id))
  )
  select x.id,
    case when coalesce(p.hide_name, false) then null else p.nickname end,
    case when coalesce(p.hide_name, false) then null else p.username end,
    case when coalesce(p.hide_name, false) then null else p.avatar_url end,
    coalesce(p.hide_name, false),
    x.tmdb_id, x.media_type, x.rating, x.review, x.title, x.poster_path,
    x.updated_at, x.list_id, x.list_name, x.list_slug, x.has_spoiler, x.list_cover
  from feed x
  join public.profiles p on p.id = x.id
  where public.can_view_profile(x.id)
  order by x.updated_at desc
  limit 60;
$function$;

create or replace function public.community_activity(p_before timestamp with time zone, p_limit integer default 30)
 returns table(id uuid, nickname text, username text, avatar_url text, hide_name boolean, tmdb_id integer, media_type text, rating smallint, review text, title text, poster_path text, updated_at timestamp with time zone, list_id uuid, list_name text, list_slug text, has_spoiler boolean, list_cover text)
 language sql stable security definer set search_path to 'public'
as $function$
  with feed as (
    select r.user_id as id, r.tmdb_id, r.media_type, r.rating, r.review, r.title, r.poster_path, r.updated_at,
      null::uuid as list_id, null::text as list_name, null::text as list_slug,
      coalesce(r.has_spoiler, false) as has_spoiler, null::text as list_cover
    from public.ratings r
    where length(btrim(coalesce(r.review, ''))) > 0
      and coalesce(r.hidden, false) = false and r.imported_from is null
      and r.updated_at < coalesce(p_before, 'infinity'::timestamptz)
      and (auth.uid() is null or not public.is_blocked(auth.uid(), r.user_id))
    union all
    select lr.user_id, 0, 'movie', lr.rating, lr.body, ul.name, null::text, lr.updated_at, ul.id, ul.name, ul.source_slug,
      coalesce(lr.has_spoiler, false), ul.cover_backdrop
    from public.list_reviews lr
    join public.user_lists ul on ul.id = lr.list_id
    where length(btrim(coalesce(lr.body, ''))) > 0
      and coalesce(lr.hidden, false) = false
      and ul.is_public
      and lr.updated_at < coalesce(p_before, 'infinity'::timestamptz)
      and (auth.uid() is null or not public.is_blocked(auth.uid(), lr.user_id))
  )
  select x.id,
    case when coalesce(p.hide_name, false) then null else p.nickname end,
    case when coalesce(p.hide_name, false) then null else p.username end,
    case when coalesce(p.hide_name, false) then null else p.avatar_url end,
    coalesce(p.hide_name, false),
    x.tmdb_id, x.media_type, x.rating, x.review, x.title, x.poster_path,
    x.updated_at, x.list_id, x.list_name, x.list_slug, x.has_spoiler, x.list_cover
  from feed x
  join public.profiles p on p.id = x.id
  where public.can_view_profile(x.id)
  order by x.updated_at desc
  limit least(greatest(coalesce(p_limit, 30), 1), 60);
$function$;

commit;
