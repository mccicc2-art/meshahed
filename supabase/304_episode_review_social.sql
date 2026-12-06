-- ============================================================
--  ٣٠٤ — الإعجابُ والردُّ على مراجعة الحلقة (T800)
--
--  أحمد ٦ ديسمبر ٢٠٢٦: «تحت حط شريط المراجعات قلب رد و مشاهده و نشر عشان الكل يكون نفس التناسق» ثمّ «٣ أ» (الميزةُ
--  كاملة) و«نفذ». مراجعةُ الحلقة كانت بطاقةً بلا قلبٍ ولا ردّ (D-1503): لا جدولَ في القاعدة يحمل إعجاباً أو ردّاً
--  على حلقة، و`review_likes` مفتاحُه العملُ كلُّه.
--
--  لماذا جدولان جديدان لا عمودان في `review_likes`/`review_replies`: مفتاحُهما (صاحبُ الرأي + العمل) يقيّده مفتاحٌ أجنبيّ
--  إلى `ratings`، ورأيُ الحلقة صفٌّ في `episode_ratings` بمفتاحٍ آخر (الموسم والحلقة). جدولٌ بمفتاحه ومفتاحٍ أجنبيٍّ إلى صفّه
--  يعني أنّ حذفَ المراجعة يحذف إعجاباتها وردودَها معها (`on delete cascade`)، بلا حارسٍ يدويّ.
--
--  ما فيها:
--   ١) `episode_review_likes` — قلبٌ لكلّ (قارئ × مراجعة حلقة). الكتابةُ باسمك وحدَك، وإعجابُك بمراجعتك مسموحٌ كما في
--      مراجعة العمل منذ ٢٧٧. لا إعجابَ بمن بينك وبينه حظر (حارسٌ في المُطلِق).
--   ٢) `episode_review_replies` — ردودٌ بعمقٍ واحد (ردٌّ على الردّ يتبع الأوّل، كما `review_replies`)، نصٌّ ١..١٠٠٠، وراية
--      `hidden` للإدارة. الكتابةُ باسمك وحدَك، والقراءةُ عبر دالّةٍ بحارس الحظر لا بفتح الجدول.
--   ٣) `episode_reply_reports` — بلاغٌ على ردّ، كأخواته (`reply_reports` · `list_reply_reports` · `news_reply_reports`).
--   ٤) `episode_review_social(keys)` — للخطّ: عددُ القلوب · هل أعجبك · عددُ الردود لكلّ مفتاح `e:<صاحب>:<مسلسل>:<موسم>:<حلقة>`.
--      المفتاحُ نفسُه مفتاحُ عدّاد المشاهدات في `post_views` — فالمشاهداتُ بلا جدولٍ جديد.
--   ٥) `episode_replies(show, season, episode, reviewer)` — خيطُ الردود على مراجعةٍ واحدة، بحارس الحظر و`hide_name`.
--
--  ما ليس فيها (مرحلةٌ تالية): جرسُ «أعجبه رأيك في الحلقة / ردّ عليك» (يمسّ `my_signals_v4`)، وطابورُ بلاغات الإدارة.
--
--  الرجوع (لا يمسّ شيئاً قائماً):
--    drop function if exists public.episode_replies(integer, integer, integer, uuid);
--    drop function if exists public.episode_review_social(text[]);
--    drop table if exists public.episode_reply_reports;
--    drop table if exists public.episode_review_replies;
--    drop table if exists public.episode_review_likes;
--    drop function if exists public.episode_review_social_guard();
-- ============================================================

-- ------------------------------------------------------------
--  ١) القلوب
-- ------------------------------------------------------------
create table if not exists public.episode_review_likes (
  review_user_id uuid not null,
  show_tmdb_id   integer not null,
  season_number  smallint not null,
  episode_number smallint not null,
  liker_id       uuid not null references auth.users (id) on delete cascade,
  created_at     timestamptz not null default now(),
  primary key (review_user_id, show_tmdb_id, season_number, episode_number, liker_id),
  /* حذفُ المراجعة (أو صاحبِها) يحذف قلوبَها */
  foreign key (review_user_id, show_tmdb_id, season_number, episode_number)
    references public.episode_ratings (user_id, show_tmdb_id, season_number, episode_number) on delete cascade
);
/* «من أعجبه ماذا» يُقرأ بالقارئ (`liked`)، والمفتاحُ الأساسيّ يبدأ بالصاحب — فهرسٌ للقارئ */
create index if not exists episode_review_likes_liker_idx on public.episode_review_likes (liker_id);

alter table public.episode_review_likes enable row level security;
drop policy if exists "insert own episode review like" on public.episode_review_likes;
create policy "insert own episode review like" on public.episode_review_likes
  for insert to authenticated with check ((select auth.uid()) = liker_id);
drop policy if exists "delete own episode review like" on public.episode_review_likes;
create policy "delete own episode review like" on public.episode_review_likes
  for delete to authenticated using ((select auth.uid()) = liker_id);
drop policy if exists "read own episode review likes" on public.episode_review_likes;
create policy "read own episode review likes" on public.episode_review_likes
  for select to authenticated using ((select auth.uid()) = liker_id or (select auth.uid()) = review_user_id);

-- ------------------------------------------------------------
--  ٢) الردود
-- ------------------------------------------------------------
create table if not exists public.episode_review_replies (
  id             uuid primary key default gen_random_uuid(),
  review_user_id uuid not null,
  show_tmdb_id   integer not null,
  season_number  smallint not null,
  episode_number smallint not null,
  user_id        uuid not null references auth.users (id) on delete cascade,
  body           text not null check (length(btrim(body)) between 1 and 1000),
  parent_id      uuid references public.episode_review_replies (id) on delete cascade,
  hidden         boolean not null default false,
  created_at     timestamptz not null default now(),
  foreign key (review_user_id, show_tmdb_id, season_number, episode_number)
    references public.episode_ratings (user_id, show_tmdb_id, season_number, episode_number) on delete cascade
);
/* الخيطُ يُقرأ بالمراجعة، والعدُّ بالمراجعة — فهرسٌ واحدٌ يخدمهما */
create index if not exists episode_review_replies_review_idx
  on public.episode_review_replies (review_user_id, show_tmdb_id, season_number, episode_number, created_at);
create index if not exists episode_review_replies_user_idx on public.episode_review_replies (user_id);

alter table public.episode_review_replies enable row level security;
drop policy if exists "reply to episode review as self" on public.episode_review_replies;
create policy "reply to episode review as self" on public.episode_review_replies
  for insert to authenticated with check ((select auth.uid()) = user_id and hidden = false);
drop policy if exists "delete own episode reply" on public.episode_review_replies;
create policy "delete own episode reply" on public.episode_review_replies
  for delete to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "read own episode replies" on public.episode_review_replies;
create policy "read own episode replies" on public.episode_review_replies
  for select to authenticated using ((select auth.uid()) = user_id);

-- ------------------------------------------------------------
--  الحارس: لا قلبَ ولا ردَّ على مراجعةٍ بلا نصّ، ولا بين محظورَين، وعمقٌ واحدٌ للردود
--  (مُطلِقٌ واحدٌ للجدولين: الشرطان الأوّلان مشتركان، والثالثُ للردود وحدها)
-- ------------------------------------------------------------
create or replace function public.episode_review_social_guard()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  /* الحقلُ يُقرأ من صورة الصفّ لا بالاسم: `new.user_id` على جدول القلوب خطأٌ وإن كان في فرعٍ لا يُسلك
     (وُجد في البروفة على قاعدة التجربة) */
  actor uuid := coalesce((to_jsonb(new) ->> 'liker_id')::uuid, (to_jsonb(new) ->> 'user_id')::uuid);
begin
  /* القلبُ والردُّ لمراجعةٍ مكتوبة — الرقمُ المجرّد ليس منشوراً يُعلَّق عليه */
  if not exists (
    select 1 from public.episode_ratings r
     where r.user_id = new.review_user_id and r.show_tmdb_id = new.show_tmdb_id
       and r.season_number = new.season_number and r.episode_number = new.episode_number
       and nullif(btrim(coalesce(r.review, '')), '') is not null
  ) then
    raise exception 'episode review social: no written review for this key' using errcode = '23503';
  end if;
  if actor <> new.review_user_id and coalesce(public.is_blocked(actor, new.review_user_id), false) then
    raise exception 'episode review social: blocked' using errcode = '42501';
  end if;
  /* عمقٌ واحد للردود — و`parent_id` من صورة الصفّ للسبب نفسِه */
  if tg_table_name = 'episode_review_replies' then
    if (to_jsonb(new) ->> 'parent_id') is not null and not exists (
      select 1 from public.episode_review_replies p
       where p.id = (to_jsonb(new) ->> 'parent_id')::uuid and p.parent_id is null
         and p.review_user_id = new.review_user_id and p.show_tmdb_id = new.show_tmdb_id
         and p.season_number = new.season_number and p.episode_number = new.episode_number
    ) then
      raise exception 'reply depth or target mismatch';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists episode_review_likes_guard on public.episode_review_likes;
create trigger episode_review_likes_guard before insert on public.episode_review_likes
  for each row execute function public.episode_review_social_guard();
drop trigger if exists episode_review_replies_guard on public.episode_review_replies;
create trigger episode_review_replies_guard before insert on public.episode_review_replies
  for each row execute function public.episode_review_social_guard();

-- ------------------------------------------------------------
--  ٣) بلاغُ الردّ
-- ------------------------------------------------------------
create table if not exists public.episode_reply_reports (
  reply_id    uuid not null references public.episode_review_replies (id) on delete cascade,
  reporter_id uuid not null references auth.users (id) on delete cascade,
  reason      text check (reason is null or length(btrim(reason)) <= 300),
  created_at  timestamptz not null default now(),
  primary key (reply_id, reporter_id)
);
alter table public.episode_reply_reports enable row level security;
drop policy if exists "report episode reply as self" on public.episode_reply_reports;
create policy "report episode reply as self" on public.episode_reply_reports
  for insert to authenticated with check ((select auth.uid()) = reporter_id);

-- ------------------------------------------------------------
--  ٤) أعدادُ الخطّ — مفتاحُ `e:<صاحب>:<مسلسل>:<موسم>:<حلقة>` (مفتاحُ المشاهدات نفسُه)
--  الزائرُ يرى الأعداد (`anon`) كما يرى قلوبَ مراجعات العمل، و`liked` له دائماً خطأ
-- ------------------------------------------------------------
create or replace function public.episode_review_social(keys text[])
returns table (post_key text, likes integer, liked boolean, replies integer)
language sql
stable
security definer
set search_path to 'public'
as $$
  with k as (
    select distinct key,
           split_part(key, ':', 2)::uuid      as uid,
           split_part(key, ':', 3)::integer   as show,
           split_part(key, ':', 4)::smallint  as season,
           split_part(key, ':', 5)::smallint  as episode
      from unnest(keys[1:120]) as key
     where key ~ '^e:[0-9a-f-]{36}:[0-9]{1,9}:[0-9]{1,4}:[0-9]{1,4}$'
  )
  select k.key,
         (select count(*)::integer from public.episode_review_likes l
           where l.review_user_id = k.uid and l.show_tmdb_id = k.show
             and l.season_number = k.season and l.episode_number = k.episode),
         coalesce((select true from public.episode_review_likes l
           where l.review_user_id = k.uid and l.show_tmdb_id = k.show
             and l.season_number = k.season and l.episode_number = k.episode
             and l.liker_id = auth.uid()), false),
         (select count(*)::integer from public.episode_review_replies r
           where r.review_user_id = k.uid and r.show_tmdb_id = k.show
             and r.season_number = k.season and r.episode_number = k.episode
             and r.hidden = false
             and (auth.uid() is null or not coalesce(public.is_blocked(auth.uid(), r.user_id), false)))
    from k;
$$;
revoke all on function public.episode_review_social(text[]) from public;
grant execute on function public.episode_review_social(text[]) to anon, authenticated;

-- ------------------------------------------------------------
--  ٥) خيطُ الردود على مراجعةٍ واحدة — بحارس `title_replies` حرفاً (الحظرُ في الاتّجاهين · `hide_name`)
--  ويُقرأ لمن يرى صاحبَ المراجعة (`can_view_profile`) كما تُقرأ المراجعةُ نفسُها في ٢٩٩
-- ------------------------------------------------------------
create or replace function public.episode_replies(p_show integer, p_season integer, p_episode integer, p_reviewer uuid)
returns table (id uuid, parent_id uuid, author_id uuid, nickname text, username text, avatar_url text, hide_name boolean, body text, created_at timestamptz)
language sql
stable
security definer
set search_path to 'public'
as $$
  select r.id,
         r.parent_id,
         r.user_id,
         case when coalesce(p.hide_name, false) then null else p.nickname end,
         case when coalesce(p.hide_name, false) then null else p.username end,
         case when coalesce(p.hide_name, false) then null else p.avatar_url end,
         coalesce(p.hide_name, false),
         r.body,
         r.created_at
    from public.episode_review_replies r
    join public.profiles p on p.id = r.user_id
   where auth.uid() is not null
     and r.review_user_id = p_reviewer
     and r.show_tmdb_id = p_show
     and r.season_number = p_season
     and r.episode_number = p_episode
     and r.hidden = false
     and public.can_view_profile(p_reviewer)
     and not coalesce(public.is_blocked(auth.uid(), r.user_id), false)
   order by r.created_at asc
   limit 300;
$$;
/* `anon` صراحةً: صلاحياتُ Supabase الافتراضيّة تمنحه كلَّ دالّةٍ جديدة، و`from public` لا تسحبها (البروفة). الدالّةُ لا تُعيد
   للزائر شيئاً على أيّ حال (`auth.uid() is not null`)، والسحبُ يجعل الرفضَ صريحاً كما قُصد */
revoke all on function public.episode_replies(integer, integer, integer, uuid) from public, anon;
grant execute on function public.episode_replies(integer, integer, integer, uuid) to authenticated;
