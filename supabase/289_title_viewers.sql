set lock_timeout = '3s';
set statement_timeout = '60s';

-- ====== 289 — عددُ من شاهد العمل من أعضاء لوبز (T682، أحمد ١ ديسمبر ٢٠٢٦ «نفذ» على التصميم ب) ======
--
-- رأسُ صفحة العمل (التصميم ب) فيه عينٌ برقمٍ: كم عضواً شاهد العمل. الرقمُ لا يأتي من أيِّ دالّةٍ اليوم:
-- `title_pulse` تعدّ القلوبَ والتقييمات، و`title_circle` تعدّ من تتابعهم وحدَهم.
--
-- «شاهده» = فلمٌ عُلِّم مُشاهَداً (`watched_movies`)، أو مسلسلٌ عُلِّمت منه حلقةٌ واحدةٌ على الأقلّ (`watched_episodes`) —
-- عضوٌ واحدٌ يُعدّ مرّةً مهما شاهد من الحلقات.
--
-- لماذا `definer`: سياساتُ الجدولين تُظهر صفوفَ صاحبها وحدَه، فالعدُّ من العميل يعود واحداً أو صفراً دائماً (درسُ `title_pulse`).
-- **أعدادٌ فقط** — لا من شاهد ولا هويّة، كما `title_talk_stats.watchers` منذ D-193.
--
-- ⚡ الفهرس: `watched_movies (movie_tmdb_id)` موجودٌ (`social_discovery.sql`). أمّا `watched_episodes` فكلُّ فهارسه تبدأ بـ`user_id`،
-- فعدُّ مشاهدي مسلسلٍ واحد كان سيقرأ الجدولَ كلَّه (≈ ١١٥ ألف صفّ، ٢٨ م.ب في ١ ديسمبر) في كلِّ فتحة صفحة. الفهرسُ الجديد
-- `(show_tmdb_id, user_id)` يجعله قراءةً من الفهرس وحدَه. بناؤه على هذا الحجم أقلُّ من ثانية؛ والحارسُ أعلاه يوقفه إن انتظر قفلاً.
--
-- ➕ إضافيّةٌ وحدَها: فهرسٌ ودالّةٌ جديدة — لا جدولَ ولا سياسةَ ولا تغييرَ في `title_pulse`. الكودُ يتحمّل غيابَها (الخانةُ فارغة).
-- 🔁 قاعدةُ «تغييرٌ واحدٌ في كلِّ تشغيل» (١٩ المتدحرج): الجزءُ ١ (الفهرس) وحدَه، ثمّ الجزءُ ٢ (الدالّة) وحدَها.
--
-- تحقُّقها بعد التشغيل:
--   select public.title_viewers(94997, 'tv');                         -- رقمٌ ≥ ٠
--   explain select count(distinct user_id) from public.watched_episodes where show_tmdb_id = 94997;  -- Index Only Scan
--   select has_function_privilege('anon', 'public.title_viewers(integer, text)', 'execute');      -- true (الصفحةُ عامّة)
--   select has_function_privilege('public', 'public.title_viewers(integer, text)', 'execute');    -- false
--
-- للرجوع: drop function public.title_viewers(integer, text); drop index public.watched_ep_show_user_idx;

-- ---- الجزءُ ١ — الفهرس ----
create index if not exists watched_ep_show_user_idx
  on public.watched_episodes (show_tmdb_id, user_id);

-- ---- الجزءُ ٢ — الدالّة ----
create or replace function public.title_viewers(t_id integer, m_type text)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select case
    when m_type = 'movie' then (
      select count(*)::integer from public.watched_movies w where w.movie_tmdb_id = t_id
    )
    when m_type = 'tv' then (
      select count(distinct w.user_id)::integer from public.watched_episodes w where w.show_tmdb_id = t_id
    )
    else 0
  end;
$$;

revoke all on function public.title_viewers(integer, text) from public;
grant execute on function public.title_viewers(integer, text) to anon, authenticated;
