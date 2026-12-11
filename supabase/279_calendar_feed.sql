-- MIGRATION 279 — 279_calendar_feed — 📄 توثيقٌ لا تشغيل (A-91، محادثةُ عمل ١١ ديسمبر ٢٠٢٦، أحمد «نفذ كل الجاهز»).
-- شُغِّلت على الإنتاج في 2026-11-28 18:37:38 UTC وسطرُها في سجلّ الهجرات: الإصدار 20261128183738 باسم `279_calendar_feed`.
-- لماذا الملفّ: كان السطرُ في السجلّ بلا ملفٍّ في المستودع، فلا يُراجَع ما شُغِّل ولا يُعاد بناءُ القاعدة منه.
-- ما تحت هذا الرأس منسوخٌ حرفاً من `statements` في سطر السجلّ (md5 `90bf27fd49ec6460055c89deb50a1940` = ما على الإنتاج).
-- رابطُ التقويم الخارجيّ: جدولُ رموزٍ للخادم وحده، ورمزُ العضو لنفسه، والقارئُ بالرمز (٤٨ حرفاً) للزائر. شُغِّلت داخل ١٣–٢٠ UTC بلا مهلة قفل (M-20).
-- ⚠️ لا تُعِد تشغيلَه: الإنتاجُ فيه هذا الجسمُ.

create table if not exists public.calendar_feeds (
  user_id uuid primary key references auth.users (id) on delete cascade,
  token text not null unique,
  created_at timestamptz not null default now()
);
alter table public.calendar_feeds enable row level security;
revoke all on public.calendar_feeds from anon, authenticated;

create or replace function public.calendar_feed_token(p_rotate boolean default false)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  uid uuid := auth.uid();
  tok text;
begin
  if uid is null then
    raise exception 'not_signed_in' using errcode = '28000';
  end if;
  if p_rotate then
    delete from public.calendar_feeds where user_id = uid;
  end if;
  select token into tok from public.calendar_feeds where user_id = uid;
  if tok is null then
    insert into public.calendar_feeds (user_id, token)
    values (uid, encode(extensions.gen_random_bytes(24), 'hex'))
    on conflict (user_id) do update set token = public.calendar_feeds.token
    returning token into tok;
  end if;
  return tok;
end;
$$;
revoke all on function public.calendar_feed_token(boolean) from public, anon;
grant execute on function public.calendar_feed_token(boolean) to authenticated;

create or replace function public.calendar_feed(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'tz', p.timezone,
    'follows', coalesce((
      select jsonb_agg(jsonb_build_object(
        'tmdb_id', f.tmdb_id, 'media_type', f.media_type, 'title', f.title, 'poster_path', f.poster_path,
        'added_at', f.added_at, 'next_air_date', f.next_air_date, 'dropped', f.dropped
      ) order by f.added_at desc)
      from public.follows f
      where f.user_id = c.user_id
    ), '[]'::jsonb)
  )
  from public.calendar_feeds c
  left join public.profiles p on p.id = c.user_id
  where length(p_token) = 48 and c.token = p_token;
$$;
revoke all on function public.calendar_feed(text) from public;
grant execute on function public.calendar_feed(text) to anon, authenticated;
