-- ====== 281 — رسمُ التقييمات في ملفّ الشخص (T636 · q87 «خليط» · q88 «أ» · q89 «ب») ======
--
-- أحمد ٢٩ نوفمبر ٢٠٢٦ (بتسجيلٍ وشاشة): «احتاج أضيف شارت … يكون في التقييمات وأقدر أضغط على أي عامود ويظهر تحت الأعمال
-- اللي أخذت هذا التقييم». واختار:
--   q88 «أ» — العدُّ من الخادم على **كلّ** التقييمات: `user_ratings` مسقوفةٌ بـ٢٠٠ مرتّبةً من الأعلى، فعضوٌ له ٨٧٩ تقييماً كان
--             سيرى عموداً للعشرة ممتلئاً وأعمدةً دنيا فارغة — رسمٌ كاذب.
--   q89 «ب» — التبويبُ «التقييمات» هو النجومُ بلا نصّ، فالعدُّ لها وحدَها (المكتوبةُ لها تبويبُها).
--
-- 🔒 الحارسُ نفسُه في الدالّتين: `can_view_profile(target)` — الحسابُ الخاصُّ والموقوفُ يعودان فارغين كما في `user_ratings`.
-- ⚡ الفهرسُ موجود: `ratings_user_rating_idx (user_id, rating desc, updated_at desc)` يخدم العدَّ والصفحةَ معاً — لا فهرسَ جديد.
-- ➕ إضافيّةٌ وحدَها: دالّتان جديدتان، لا حذفَ ولا سحبَ صلاحيّة.

-- «بلا نصّ» = لا محرفَ غيرَ مسافة (`!~ '\S'`) — شرطُ `isWritten` في `core/profileReviews` معكوساً، فلا يفترق العدُّ عن القسمة
create or replace function public.rating_histogram(target uuid)
returns table (grade smallint, n integer)
language sql
stable
security definer
set search_path = public
as $$
  select r.rating as grade, count(*)::integer as n
  from public.ratings r
  where r.user_id = target
    and public.can_view_profile(target)
    and (r.review is null or r.review !~ '\S')
  group by r.rating
  order by r.rating;
$$;
revoke all on function public.rating_histogram(uuid) from public;
grant execute on function public.rating_histogram(uuid) to anon, authenticated;

-- أعمالُ درجةٍ واحدة، الأحدثُ أوّلاً، بمؤشّرٍ ثابت (updated_at, tmdb_id, media_type) — الشكلُ شكلُ `user_ratings` فلا عقدَ جديداً للصفّ
create or replace function public.ratings_by_grade(
  target uuid,
  g smallint,
  before timestamptz default null,
  before_id integer default null,
  before_type text default null,
  lim integer default 60
)
returns table (
  user_id uuid, tmdb_id integer, media_type text, rating smallint, review text,
  title text, poster_path text, updated_at timestamptz, has_spoiler boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select r.user_id, r.tmdb_id, r.media_type, r.rating, r.review,
         r.title, r.poster_path, r.updated_at, coalesce(r.has_spoiler, false)
  from public.ratings r
  where r.user_id = target
    and public.can_view_profile(target)
    and r.rating = g
    and (r.review is null or r.review !~ '\S')
    and (before is null
         or (r.updated_at, r.tmdb_id, r.media_type) < (before, coalesce(before_id, 2147483647), coalesce(before_type, '~')))
  order by r.updated_at desc, r.tmdb_id desc, r.media_type desc
  limit least(greatest(coalesce(lim, 60), 1), 200);
$$;
revoke all on function public.ratings_by_grade(uuid, smallint, timestamptz, integer, text, integer) from public;
grant execute on function public.ratings_by_grade(uuid, smallint, timestamptz, integer, text, integer) to anon, authenticated;
