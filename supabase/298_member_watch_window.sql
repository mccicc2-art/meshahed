-- ============================================================
--  ٢٩٨ — member_watch_window(target, since, until) — **حصادُ شهر عضوٍ آخر** (T747)
--
--  أحمد ٣ ديسمبر ٢٠٢٦: «ابغا اضغط على صوره الشخص و أشوفه حصاد الشهر له و ليس
--  صورته» ثمّ «١أ ٢أ ٣أ» و«نفذ الكل».
--
--  لماذا دالّة: سجلُّ المشاهدة (`watched_episodes` · `watched_movies`) سياستُه
--  «صاحبه وحدَه»، و`buildPeriodStats` يقرؤه من جلسة القارئ — فحصادُ غيرك يحتاج
--  بابَ قراءةٍ بحارس. **الحارسُ حارسُ `profile_activity` حرفاً**
--  (`can_view_profile`: الحسابُ العامّ، أو تتابعه، أو منحك مكتبته، أو هو أنت؛
--  والموقوفُ لصاحبه وللمشرف) — والنشاطُ يكشف اليومَ الحلقاتِ نفسَها بأوقاتها
--  لمن يرى الملفّ، فلا كشفَ جديد. **والحظرُ في الاتّجاهين يُسقطه** (`is_blocked`
--  كصفحة الإحصائيات). **راية «الإحصائيات» في تفضيلات الملفّ
--  (`statsLink`) يفحصها الخادم** قبل أن ينادي هنا.
--
--  حدودٌ تمنع الإسراف: نافذةٌ لا تتجاوز ٦٢ يوماً (شهرٌ وما قبله للمقارنة)،
--  وعشرةُ آلاف صفٍّ سقفاً. قراءةٌ وحدَها، بلا كتابة.
--
--  الرجوع:
--    drop function if exists public.member_watch_window(uuid, timestamptz, timestamptz);
--    drop function if exists public.member_hidden_reviews(uuid);
-- ============================================================

create or replace function public.member_watch_window(target uuid, since timestamptz, until timestamptz)
returns table (
  kind text,
  tmdb_id integer,
  season integer,
  episode integer,
  watched_at timestamptz,
  runtime integer,
  source text
)
language sql
stable
security definer
set search_path = public
as $$
  select * from (
    select 'episode'::text, e.show_tmdb_id, e.season_number, e.episode_number, e.watched_at, e.runtime, e.source
      from public.watched_episodes e
     where e.user_id = target
       and e.watched_at >= since and e.watched_at < until
    union all
    select 'movie'::text, m.movie_tmdb_id, null::integer, null::integer, m.watched_at, m.runtime, null::text
      from public.watched_movies m
     where m.user_id = target
       and m.watched_at >= since and m.watched_at < until
  ) w
  where auth.uid() is not null
    and public.can_view_profile(target)
    -- الحظرُ في الاتّجاهين كصفحة الإحصائيات: من حظرته أو حظرك لا يرى شهرك
    and (auth.uid() = target or not coalesce(public.is_blocked(auth.uid(), target), false))
    -- من أخفى «الإحصائيات» في ملفّه لا يُقرأ شهرُه ولو نودِيت الدالّةُ مباشرةً (المراجعةُ المستقلّة)
    and (auth.uid() = target or coalesce((select p.profile_prefs ->> 'statsLink' from public.profiles p where p.id = target), 'true') <> 'false')
    -- الحصادُ للأشهر القريبة: لا يُقلَّب بها السجلُّ كلُّه شهرين شهرين إلى الوراء
    and since >= date_trunc('month', now()) - interval '3 months'
    and until > since
    and until - since <= interval '62 days'
  order by 5 desc
  limit 10000;
$$;

revoke all on function public.member_watch_window(uuid, timestamptz, timestamptz) from public, anon;
grant execute on function public.member_watch_window(uuid, timestamptz, timestamptz) to authenticated;

-- ٢) المراجعاتُ المخفيّةُ بالإشراف لعضوٍ آخر — `user_ratings` تعيدها لمن يرى الملفّ (لا عمودَ `hidden` فيها)،
--    والحصادُ لا يجعل مخفيّاً «المراجعةَ الأبرز». مفاتيحُها وحدَها، بالحارس نفسِه.
create or replace function public.member_hidden_reviews(target uuid)
returns table (tmdb_id integer, media_type text)
language sql
stable
security definer
set search_path = public
as $$
  select r.tmdb_id, r.media_type
    from public.ratings r
   where r.user_id = target
     and coalesce(r.hidden, false)
     and auth.uid() is not null
     and public.can_view_profile(target);
$$;

revoke all on function public.member_hidden_reviews(uuid) from public, anon;
grant execute on function public.member_hidden_reviews(uuid) to authenticated;

-- فحصُ صحّة:
--   select proname, prosecdef from pg_proc where proname = 'member_watch_window';  -- صفٌّ واحد، true
--   select count(*) from public.member_watch_window('<uuid>', now() - interval '30 days', now());  -- بلا جلسة: 0
