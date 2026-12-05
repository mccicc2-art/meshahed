-- ============================================================
--  ٣٠٠ — صورُ المراجعة (T784 · أحمد ٥ ديسمبر: «هل نستطيع اضافه رفع صوره في المراجعه و يظهر له صور العمل و يختار منها؟»
--  ثمّ «١ أ» صورُ العمل والحلقات وحدها · «٢ ب» حتى أربع · «و يقدر كذلك يضيف gif» · «١ أ» تتبدّل وحدها · «نفذ»)
--
--  لماذا عمودٌ في `ratings` لا جدول: الصورُ جزءٌ من الرأي — تُخفى معه (`hidden` بعد البلاغات) وتُحذف معه
--  وتُقرأ بسياساته. **ولا ملفَّ يُرفع ولا رابطَ يُخزَّن**: كلُّ عنصرٍ مسارُ صورةٍ من TMDB أو معرّفُ GIF من GIPHY،
--  والعنوانُ يُبنى في القارئ من قالبٍ ثابت (D-362) — فلا مخزنَ ولا مراجعةَ محتوى.
--  العنصر: {"k":"tmdb","p":"/abc.jpg"} أو {"k":"gif","id":"xyz"} — والكاتبُ (`saveRating`) يتحقّق من الشكل.
--
--  ولماذا دالّةٌ ثانية لا تعديلُ `title_reviews`: تغييرُ أعمدة دالّةٍ قائمة يحتاج حذفها وإعادتها، وقرّاؤها كثر.
--  `title_review_images` بحارسها حرفاً (المخفيُّ لصاحبه وحده، `can_view_profile`) وتعيد مَن له صورٌ فقط.
--
--  الرجوع:
--    drop function if exists public.title_review_images(integer, text);
--    alter table public.ratings drop constraint if exists ratings_images_shape;
--    alter table public.ratings drop column if exists images;
-- ============================================================

alter table public.ratings
  add column if not exists images jsonb not null default '[]'::jsonb;

alter table public.ratings drop constraint if exists ratings_images_shape;
alter table public.ratings
  add constraint ratings_images_shape
  check (jsonb_typeof(images) = 'array' and jsonb_array_length(images) <= 4);

create or replace function public.title_review_images(t_id integer, m_type text)
returns table (id uuid, images jsonb)
language sql
stable
security definer
set search_path = public
as $$
  select r.user_id, r.images
    from public.ratings r
   where r.tmdb_id = t_id
     and r.media_type = m_type
     and jsonb_array_length(r.images) > 0
     and (coalesce(r.hidden, false) = false or r.user_id = auth.uid())
     and public.can_view_profile(r.user_id)
   order by r.updated_at desc
   limit 50;
$$;

revoke all on function public.title_review_images(integer, text) from public;
grant execute on function public.title_review_images(integer, text) to anon, authenticated;
