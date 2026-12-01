-- ====== 292 — صفوفُ تقييمات الملفّ بلا سقف (T689، أحمد ١ ديسمبر ٢٠٢٦: «عدل الحد افتحه بدون حد») ======
--
-- `user_ratings` كانت تعيد أعلى مئتين تقييماً (`limit 200`): من قيّم أكثر رأى في تبويب «المراجعات» أعداداً أقلّ من الحقيقة، و«الكل»
-- يقف عند المئتين، ومراجعاتُه المكتوبة بدرجاتٍ منخفضةٍ تغيب. أكبرُ ملفٍّ اليوم ٨٧٩ تقييماً.
-- الآن بلا سقف، وبترتيبٍ ثابتٍ تامّ (درجة · تاريخ · عمل · نوع) لأنّ القارئ يأخذها صفحاتٍ بألف (سقفُ PostgREST للطلب الواحد).
-- تغييرُ الجسد وحدَه: التوقيعُ والأعمدةُ والصلاحيّاتُ كما هي (`create or replace` يُبقي المنح).
--
-- تحقُّقها:  select pg_get_functiondef('public.user_ratings(uuid)'::regprocedure) not like '%limit%';  -- true

create or replace function public.user_ratings(target uuid)
returns table (
  user_id uuid, tmdb_id integer, media_type text, rating smallint, review text,
  title text, poster_path text, updated_at timestamptz, has_spoiler boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select r.user_id, r.tmdb_id, r.media_type, r.rating, r.review, r.title, r.poster_path, r.updated_at, coalesce(r.has_spoiler, false)
  from public.ratings r
  where r.user_id = target
    and public.can_view_profile(target)
  order by r.rating desc, r.updated_at desc, r.tmdb_id, r.media_type;
$$;
