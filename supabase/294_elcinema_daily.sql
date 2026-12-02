-- ============================================================
--  ٢٩٤ — elcinema_runs + elcinema_library_candidates · **تحديثُ السينما.كوم
--  يوميّاً، وأربعون عملاً عربيّاً جديداً كلَّ يوم** (T700)
--
--  أحمد ٢ ديسمبر ٢٠٢٦: «أ و كذلك يضيف ٤٠ عمل جديد غير موجود بحيث بعد مرور
--  ٣٠ يوم يكون قدر يسجل ١٢٠٠ عمل عربي»، ثمّ «١ نفذ ٢ نعم» (الإذنُ بهذه الهجرة).
--
--  لماذا جدولُ تشغيلات: المستودعُ بلا cron (كتقويم لوبز، ٢٨٢)، فالعملُ يجري
--  بعد ردِّ الرئيسيّة (`after`) دفعةً صغيرةً كلَّ نصف ساعة. **صفٌّ لكلِّ نصف
--  ساعة** (`slot` مفتاحٌ أساسيّ): أوّلُ طلبٍ في النصف يحجزه بإدراجه، والباقي
--  يرتدّ عن المفتاح — فلا تجري دفعتان معاً، ولا يُسأل الموقعُ مرّتين. والصفُّ
--  يحمل ما فعلته الدفعة (جديد · تحديث · من المكتبات · لم يُطابَق) فحصّةُ اليوم
--  تُجمع من صفوفه، ويحمل موضعَ القراءة في قائمة TMDB العربيّة (`movie_page` ·
--  `tv_page`) فتكمل الدفعةُ التالية من حيث وقفت لا من الصفحة الأولى.
--
--  ودالّةُ `elcinema_library_candidates`: الأعمالُ العربيّةُ في مكتبات الأعضاء
--  التي لم تُفحص في السينما.كوم بعد (لغتُها من `title_meta`) — **تُقدَّم على
--  الأربعين** فما يضيفه عضوٌ اليوم يأخذ تقييمه اليوم. تُرجع معرّفاتِ أعمالٍ فقط
--  (لا مستخدمين)، وللخادم وحده.
--
--  **لا يقرؤه ولا يكتبه إلا الخادم**: RLS بلا سياسة، ولا منحَ لـ`anon` ولا
--  لـ`authenticated`، والدالّةُ لـ`service_role` وحده — فـ`open_policies` باقيةٌ.
--  إضافيّةٌ كلُّها والكودُ يتحمّل غيابها (الدفعةُ لا تجري، والصفحةُ كما كانت).
--
--  الرجوع:
--    drop function if exists public.elcinema_library_candidates(integer);
--    drop table if exists public.elcinema_runs;
-- ============================================================

set lock_timeout = '3s';
set statement_timeout = '60s';

create table if not exists public.elcinema_runs (
  slot timestamptz primary key,
  day date not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  added integer not null default 0 check (added >= 0),
  refreshed integer not null default 0 check (refreshed >= 0),
  library integer not null default 0 check (library >= 0),
  missed integer not null default 0 check (missed >= 0),
  movie_page integer not null default 1 check (movie_page between 1 and 500),
  tv_page integer not null default 1 check (tv_page between 1 and 500),
  note text check (note is null or char_length(note) <= 200)
);

create index if not exists elcinema_runs_day on public.elcinema_runs (day);

comment on table public.elcinema_runs is
  'T700 — one row per half-hour batch of the daily elCinema refresh (claim by primary key). Counts per batch; the day''s quota is summed from the rows; movie_page/tv_page = where the walk through TMDB Arabic titles continues. Service role only.';

alter table public.elcinema_runs enable row level security;
revoke all on public.elcinema_runs from anon, authenticated;

create or replace function public.elcinema_library_candidates(p_limit integer)
returns table (media_type text, tmdb_id integer)
language sql
stable
security invoker
set search_path = public
as $$
  select distinct m.media_type, m.tmdb_id
  from public.title_meta m
  join public.follows f on f.media_type = m.media_type and f.tmdb_id = m.tmdb_id
  where m.original_language = 'ar'
    and not exists (
      select 1 from public.elcinema_titles e
      where e.media_type = m.media_type and e.tmdb_id = m.tmdb_id
    )
  limit greatest(0, least(coalesce(p_limit, 0), 50));
$$;

revoke all on function public.elcinema_library_candidates(integer) from public, anon, authenticated;
grant execute on function public.elcinema_library_candidates(integer) to service_role;

comment on function public.elcinema_library_candidates(integer) is
  'T700 — Arabic-original titles in members'' libraries not yet checked on elCinema (title ids only). Service role only.';
