-- ============================================================
--  ٣١١ — صورُ مراجعة العمل في الخطّ (T833 · أحمد ٧ ديسمبر بتسجيل شاشة: «المفروض الصوره تكون برا بدل البوستر و غلاف صحيح؟
--  ليه ماظهرت و ظهرت فقط وقت فتح المراجعه؟» ثمّ «١أ ٢أ نفذ»)
--
--  T790 جعل صورةَ مراجعة **الحلقة** غلافَ بطاقتها في الخطّ (`feed_episode_images`، الهجرة ٣٠٣)، ومراجعةُ **العمل** بقيت بلا صور
--  هناك: صورُها (`ratings.images`، الهجرة ٣٠٠) لا تُقرأ إلّا في صفحة العمل وصفحة المراجعة. هذه الدالّةُ أختُ تلك حرفاً لمفتاح
--  مراجعة العمل (الكاتب · العمل · نوعه): نداءٌ واحدٌ لصفوف الخطّ كلِّها، بحارس `title_review_images` نفسِه — المخفيُّ بعد البلاغات
--  لصاحبه وحده، و`can_view_profile`، والحظرُ كما في دالّة الحلقة — **ولا تعيد إلّا من له صور**.
--
--  قراءةٌ فقط: لا جدولَ ولا عمودَ يتغيّر. والكودُ يسبقها بلا ضرر — قبلها يعود الخطُّ كما هو (البطاقةُ بلافتة العمل).
--
--  الرجوع:
--    drop function if exists public.feed_review_images(jsonb);
-- ============================================================

create or replace function public.feed_review_images(p_keys jsonb)
returns table (user_id uuid, tmdb_id integer, media_type text, images jsonb)
language sql
stable
security definer
set search_path = public
as $$
  select r.user_id, r.tmdb_id, r.media_type, r.images
    from (
      select distinct k.u, k.t, k.m
        from jsonb_to_recordset(case when jsonb_typeof(p_keys) = 'array' then p_keys else '[]'::jsonb end)
             as k(u uuid, t integer, m text)
       limit 100
    ) k
    join public.ratings r
      on r.user_id = k.u and r.tmdb_id = k.t and r.media_type = k.m
   where jsonb_array_length(r.images) > 0
     and (coalesce(r.hidden, false) = false or r.user_id = auth.uid())
     and public.can_view_profile(r.user_id)
     and (auth.uid() is null or auth.uid() = r.user_id or not coalesce(public.is_blocked(auth.uid(), r.user_id), false));
$$;

revoke all on function public.feed_review_images(jsonb) from public;
grant execute on function public.feed_review_images(jsonb) to anon, authenticated;

-- تحقّق (يُشغَّل بعد الهجرة):
--   select has_function_privilege('anon', 'public.feed_review_images(jsonb)', 'execute') as anon_ok,
--          has_function_privilege('authenticated', 'public.feed_review_images(jsonb)', 'execute') as auth_ok,
--          (select count(*) from public.feed_review_images('[]'::jsonb)) = 0 as empty_ok;
