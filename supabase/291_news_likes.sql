-- ====== 291 — إعجابُ خبر لوبز للخبر نفسِه (T686، أحمد ١ ديسمبر ٢٠٢٦ «١ب» ثمّ «نفذ») ======
--
-- كان قلبُ بطاقة الخبر يُحفظ في `post_reactions` بمفتاح العمل (المستخدم · tmdb · النوع)، فكلُّ أخبار المسلسل الواحد
-- عدّادٌ واحد، وخبرٌ جديدٌ بلا تفاعلٍ يُعدّ «رائجاً» لأنّ عملَه أُعجب به يوماً. أحمد: «١ ب» — لكلّ خبرٍ إعجابُه.
--
-- ما تضيفه (إضافيّةٌ وحدَها — `post_reactions` باقٍ كما هو لما سواه، والتطبيقُ الأقدمُ يكتب فيه كما كان حتى يتحدّث):
--  ١) `news_likes(user_id, news_key)` — صفوفُ المالك وحدَه قراءةً وكتابةً وحذفاً؛ ويُحذف الإعجابُ بحذف الخبر.
--  ٢) `news_like_counts(keys)` — العددُ لكلّ خبر، مفتوحةٌ للزائر (قاعدةُ الخبر الرائج تقرؤها له — T686).
-- والإعجاباتُ القديمة لا تُنقل: كانت للعمل لا للخبر، ونسبتُها إلى خبرٍ بعينه تخمين.
--
-- تحقُّقها:
--   select has_function_privilege('anon', 'public.news_like_counts(text[])', 'execute');   -- true
--   select count(*) from pg_policies where tablename = 'news_likes';                       -- 3

begin;

create table if not exists public.news_likes (
  user_id    uuid not null references auth.users (id) on delete cascade,
  news_key   text not null references public.news_posts (key) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, news_key)
);

create index if not exists news_likes_key_idx on public.news_likes (news_key);

alter table public.news_likes enable row level security;
-- الزائرُ لا يكتب ولا يقرأ الجدول أصلاً (السياساتُ للمسجَّل وحدَه، وهذا يُغلق المنحةَ الافتراضيّة أيضاً)
revoke all on public.news_likes from anon;
-- والمسجَّلُ يُضيف ويحذف ويقرأ فقط — لا تحديثَ ولا تفريغَ للجدول (التفريغُ يتخطّى RLS) كما في ٢٦٩ و١٥٦
revoke update, truncate, references, trigger on public.news_likes from authenticated;

drop policy if exists "read own news like" on public.news_likes;
create policy "read own news like" on public.news_likes
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "insert own news like" on public.news_likes;
create policy "insert own news like" on public.news_likes
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "delete own news like" on public.news_likes;
create policy "delete own news like" on public.news_likes
  for delete to authenticated using ((select auth.uid()) = user_id);

-- العدُّ من دالّةٍ معرِّفة: القراءةُ المباشرة صفوفُ المالك وحدَه، فأيُّ عدٍّ محلّيٍّ ناقصٌ بصمت (كـ`reaction_counts`)
create or replace function public.news_like_counts(p_keys text[])
returns table (key text, n bigint)
language sql
stable
security definer
set search_path = public
as $$
  select l.news_key, count(*)
  from public.news_likes l
  where l.news_key = any ((coalesce(p_keys, '{}'::text[]))[1:200])
  group by l.news_key;
$$;

revoke all on function public.news_like_counts(text[]) from public;
grant execute on function public.news_like_counts(text[]) to anon, authenticated;

commit;
