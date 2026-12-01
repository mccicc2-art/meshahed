-- ====== 288 — رسمُ تقييمات العمل في تبويب «المراجعات» (T681، أحمد ١ ديسمبر ٢٠٢٦ «نفذ») ======
--
-- أحمد: «تدخل ويطلع لك الشارت وتحته المراجعات والتقييمات آخر شي … وتقدر تختار ويظهر لك مراجعات وتقييمات بنفس الرقم».
--
-- لماذا دالّةٌ لا عدٌّ من صفوف «من قيّم»: صفوفُ `raters` في ردّ المجتمع تمرّ بسياسات `ratings` فتسقط منها حساباتٌ خاصّةٌ لا
-- يتابعها القارئ — فيصير مجموعُ الأعمدة أقلَّ من عدد التقييمات في رأس الصفحة (`title_pulse`)، رسمٌ يناقض الرقمَ فوقه.
-- العدُّ هنا كعدّ `title_pulse` نفسِه (`definer` على `ratings` كلِّها): **أعدادٌ فقط** — لا مَن قيّم ولا هويّة.
-- وشخصيّاتُ لوبز لا تدخل: درجاتُها في `persona_reviews` لا في `ratings` (226).
--
-- ⚡ الفهرسُ موجود على `ratings (tmdb_id, media_type)` الذي يخدم `title_pulse` — لا فهرسَ جديد.
-- ➕ إضافيّةٌ وحدَها: دالّةٌ جديدة، لا جدولَ ولا سياسةَ ولا سحبَ صلاحيّة. الكودُ يتحمّل غيابَها (يعدّ من الصفوف).
--
-- تحقُّقها بعد التشغيل:
--   select * from public.title_rating_bins(94997, 'tv');              -- درجاتٌ ١..١٠ وأعدادُها
--   select sum(n) from public.title_rating_bins(94997, 'tv');         -- يساوي votes في title_pulse(94997, 'tv')
--   select has_function_privilege('anon', 'public.title_rating_bins(integer, text)', 'execute');  -- true (الصفحةُ عامّة)

create or replace function public.title_rating_bins(t_id integer, m_type text)
returns table (grade smallint, n integer)
language sql
stable
security definer
set search_path = public
as $$
  select r.rating as grade, count(*)::integer as n
  from public.ratings r
  where r.tmdb_id = t_id and r.media_type = m_type
  group by r.rating
  order by r.rating;
$$;

revoke all on function public.title_rating_bins(integer, text) from public;
grant execute on function public.title_rating_bins(integer, text) to anon, authenticated;
