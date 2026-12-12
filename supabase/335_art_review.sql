-- ====== 335 — مراجعةُ أغلفة الأعضاء المرفوعة (المهمّة ٩٩٣) ======
--
-- أحمد ١٢ ديسمبر ٢٠٢٦: «رفع الصور وقفناه قبل فترة، نبغى نرجع نشغّله مع وضع آليّة له: يقدر الشخص يرفع صوره وتظهر عنده مباشرة،
-- ولا يراها الناس إلّا بعد ما يتمّ فحصها آليّاً والموافقة عليها … وإذا رأى أنها لا تمتّ للعمل بصلة تظهر في الإدارة للفحص اليدوي»،
-- ثمّ «١أ مع إعلامه · ٢ب · ٣أ · ٤ب»، و«اجعل من يقوم بالمراجعة كلود كل ٦ ساعات وأنا كذلك … حسب من يسبق»، و«أذن لك بتعديل القاعدة
-- وتنفيذ الهجرة».
--
-- 🔑 جدولٌ لكلّ صورةٍ مرفوعة (`url` فريد): حالتُها وسببُها ومن قرّر. `title_art` لا يتغيّر — صاحبُ الصورة يراها فوراً كما كان.
-- 🔑 **الناسُ يرون المرفوعةَ إذا اعتُمدت وحدَها** (`profile_title_art`): مسارُ TMDB يمرّ كما هو، ورابطُ المخزن يمرّ إذا كان له صفٌّ
--    معتمد، وإلّا يعود `null` فيرى الزائرُ ملصقَ TMDB الأصليّ — لا فراغ.
-- 🔑 الكتابةُ بمفتاح الخدمة من الخادم (`art_upload_register` و`art_upload_decide`)، والمديرُ بدالّتين يحرسهما `am_admin()`.
--    وجلسةُ كلود المجدولة تقرّر بالدالّة نفسِها بصفة `claude` (تنادَى من محرّر SQL بدور postgres) — لا مفتاحَ ولا بابَ جديد.
-- 🔑 «الأسبقُ يحسم»: الآليُّ وكلود يقرّران في `pending` وحدَها؛ المديرُ يقلب أيَّ قرار.
-- 🔑 الرفضُ لا يمسّ اختيارَ صاحبها (تبقى عنده وحده، «١أ»)، وإعلامُه بمهمّة الخادم كلّ عشر دقائق (`noticed_at`).
-- 🔑 «٣أ»: ما رُفع قبل الإيقاف يدخل الجدولَ `pending` — فيُخفى عن الناس حتى يُراجع.
--
-- ✅ شُغِّلت على المعاينة zzrbebfuzfimrrutefeg ١٢ ديسمبر ١٧:٤٨ (الرياض): ٥ دوالّ، ٤ سياسات مخزن، دالّةُ القرار مغلقةٌ على authenticated.
--    والإنتاج uvgmvrdrxzpudoldjxaa ١٢ ديسمبر ١٨:٢٢ (الرياض) بإذن أحمد («أذن لك بتعديل القاعدة وتنفيذ الهجرة»، واستثناءُ النافذة «أ»):
--    صفٌّ واحدٌ قديمٌ دخل المراجعة، ٤ سياسات مخزن والقديمةُ حُذفت، ٥ دوالّ.
--
-- للرجوع: أعِد `profile_title_art` إلى نصّ `title_art.sql`، وسياسةَ المخزن الواحدة «users manage own avatar» (profile.sql)، ثمّ
--   drop function public.art_upload_register(uuid, int, text, text, text), public.art_upload_decide(uuid, text, text, text),
--                 public.admin_art_uploads(text), public.admin_art_decide(uuid, text, text), public.art_upload_noticed(uuid);
--   drop table public.art_uploads;

begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';

create table if not exists public.art_uploads (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  tmdb_id     integer not null,
  media_type  text not null check (media_type in ('tv', 'movie')),
  kind        text not null check (kind in ('poster', 'backdrop')),
  url         text not null unique,
  status      text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reason      text check (reason is null or char_length(reason) <= 400),
  decided_by  text check (decided_by is null or decided_by in ('gemini', 'claude', 'admin')),
  decided_at  timestamptz,
  /* إعلامُ صاحبها بالرفض — مرّةً واحدة */
  noticed_at  timestamptz,
  created_at  timestamptz not null default now()
);
create index if not exists art_uploads_pending_idx on public.art_uploads (created_at) where status = 'pending';
create index if not exists art_uploads_user_idx on public.art_uploads (user_id);

alter table public.art_uploads enable row level security;
revoke all on table public.art_uploads from public, anon, authenticated;
/* صاحبُها يقرأ حالَ صوره (لا يكتبها): الواجهةُ قد تقول «بانتظار المراجعة» */
drop policy if exists "own art uploads read" on public.art_uploads;
create policy "own art uploads read" on public.art_uploads for select to authenticated using (auth.uid() = user_id);
grant select on table public.art_uploads to authenticated;
/* الخادمُ بمفتاح الخدمة: الفحصُ الآليُّ يكتب سببَه، ومهمّةُ الإعلام تقرأ المرفوض */
grant select, insert, update on table public.art_uploads to service_role;

-- ── تسجيلُ صورةٍ مرفوعة (الخادم بعد الرفع) ──
create or replace function public.art_upload_register(p_user uuid, p_tmdb int, p_media text, p_kind text, p_url text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare v_id uuid;
begin
  insert into public.art_uploads (user_id, tmdb_id, media_type, kind, url)
  values (p_user, p_tmdb, p_media, p_kind, p_url)
  on conflict (url) do update set url = excluded.url
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.art_upload_register(uuid, int, text, text, text) from public, anon, authenticated;
grant execute on function public.art_upload_register(uuid, int, text, text, text) to service_role;

-- ── قرارُ الآليّ أو كلود: في `pending` وحدَها (الأسبقُ يحسم) ──
create or replace function public.art_upload_decide(p_id uuid, p_status text, p_reason text, p_by text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare r public.art_uploads;
begin
  if p_status not in ('approved', 'rejected') then raise exception 'bad_status'; end if;
  if p_by not in ('gemini', 'claude') then raise exception 'bad_by'; end if;
  update public.art_uploads
     set status = p_status, reason = left(p_reason, 400), decided_by = p_by, decided_at = now()
   where id = p_id and status = 'pending'
  returning * into r;
  if r.id is null then return jsonb_build_object('ok', false, 'why', 'not_pending'); end if;
  return jsonb_build_object('ok', true, 'user', r.user_id, 'status', r.status);
end $$;
revoke all on function public.art_upload_decide(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.art_upload_decide(uuid, text, text, text) to service_role;

-- ── صفحةُ الإدارة: الصورُ بحالتها (المختارةُ ما زالت وحدَها — صورةٌ استُبدلت لا قرارَ لها) ──
create or replace function public.admin_art_uploads(p_state text default 'pending')
returns table (id uuid, user_id uuid, username text, display_name text, tmdb_id int, media_type text, kind text, url text,
               status text, reason text, decided_by text, decided_at timestamptz, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.am_admin() then raise exception 'not_admin'; end if;
  return query
    select u.id, u.user_id, p.username, p.display_name, u.tmdb_id, u.media_type, u.kind, u.url,
           u.status, u.reason, u.decided_by, u.decided_at, u.created_at
      from public.art_uploads u
      join public.profiles p on p.id = u.user_id
     where (p_state = 'all' or u.status = p_state)
       and exists (select 1 from public.title_art a
                    where a.user_id = u.user_id and a.tmdb_id = u.tmdb_id and a.media_type = u.media_type
                      and (a.poster_path = u.url or a.backdrop_path = u.url))
     order by u.created_at desc
     limit 200;
end $$;
revoke all on function public.admin_art_uploads(text) from public, anon;
grant execute on function public.admin_art_uploads(text) to authenticated;

-- ── قرارُ المدير: يقلب أيَّ قرار ──
create or replace function public.admin_art_decide(p_id uuid, p_status text, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare r public.art_uploads;
begin
  if not public.am_admin() then raise exception 'not_admin'; end if;
  if p_status not in ('approved', 'rejected') then raise exception 'bad_status'; end if;
  update public.art_uploads
     set status = p_status, reason = coalesce(left(p_reason, 400), reason), decided_by = 'admin', decided_at = now(),
         /* رفضٌ بعد اعتماد يستحقّ إعلاماً جديداً؛ واعتمادٌ بعد رفضٍ لا يحتاجه */
         noticed_at = case when p_status = 'rejected' then null else noticed_at end
   where id = p_id
  returning * into r;
  if r.id is null then raise exception 'no_such_upload'; end if;
  return jsonb_build_object('ok', true, 'user', r.user_id, 'status', r.status);
end $$;
revoke all on function public.admin_art_decide(uuid, text, text) from public, anon;
grant execute on function public.admin_art_decide(uuid, text, text) to authenticated;

-- ── الإعلامُ أُرسل ──
create or replace function public.art_upload_noticed(p_id uuid)
returns void
language sql
security definer
set search_path = public
as $$ update public.art_uploads set noticed_at = now() where id = p_id $$;
revoke all on function public.art_upload_noticed(uuid) from public, anon, authenticated;
grant execute on function public.art_upload_noticed(uuid) to service_role;

-- ── الزائرُ يرى مسارَ TMDB أو المرفوعةَ المعتمدةَ لهذا العمل وحدَها؛ وصاحبُها يرى كلَّ ما اختاره ──
-- ⚠️ المراجعةُ المستقلّة: القاعدةُ مقلوبةٌ عمداً — **ما يمرّ يُسمّى، وكلُّ ما سواه يُحجب**. «يُحجب ما بدأ بـhttp» كان يُتجاوز بمسافةٍ
--    في أوّله أو بحروفٍ كبيرة (`title_art` يُكتب مباشرةً بسياسة صاحبه). والاعتمادُ مربوطٌ بالعضو والعمل والنوع لا بالرابط وحدَه.
create or replace function public.profile_title_art(p_user uuid)
returns table (tmdb_id integer, media_type text, poster_path text, backdrop_path text)
language sql
stable
security definer
set search_path = public
as $$
  select a.tmdb_id, a.media_type,
         case when auth.uid() = p_user
                or a.poster_path ~ '^/[A-Za-z0-9_-]+\.(jpg|jpeg|png|webp)$'
                or exists (select 1 from public.art_uploads u
                            where u.url = a.poster_path and u.status = 'approved' and u.user_id = a.user_id
                              and u.tmdb_id = a.tmdb_id and u.media_type = a.media_type and u.kind = 'poster')
              then a.poster_path end,
         case when auth.uid() = p_user
                or a.backdrop_path ~ '^/[A-Za-z0-9_-]+\.(jpg|jpeg|png|webp)$'
                or exists (select 1 from public.art_uploads u
                            where u.url = a.backdrop_path and u.status = 'approved' and u.user_id = a.user_id
                              and u.tmdb_id = a.tmdb_id and u.media_type = a.media_type and u.kind = 'backdrop')
              then a.backdrop_path end
  from public.title_art a
  where a.user_id = p_user
    and (auth.uid() = p_user or public.can_view_profile(p_user))
$$;
revoke all on function public.profile_title_art(uuid) from public;
grant execute on function public.profile_title_art(uuid) to authenticated;

-- ── المخزن: صاحبُ المجلّد يقرأ ويحذف كلَّ ما فيه، ويكتب فيه إلّا `art/` (المراجعة المستقلّة: «اعتمادٌ ثمّ استبدال») ──
-- الأغلفةُ المرفوعةُ يكتبها الخادمُ بمفتاح الخدمة؛ والحذفُ باقٍ لصاحبها (استبدالُ اختياره وحذفُ حسابه يمسحان صوره).
drop policy if exists "users manage own avatar" on storage.objects;
drop policy if exists "users read own avatar files" on storage.objects;
drop policy if exists "users delete own avatar files" on storage.objects;
drop policy if exists "users add own avatar files" on storage.objects;
drop policy if exists "users update own avatar files" on storage.objects;
create policy "users read own avatar files" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "users delete own avatar files" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "users add own avatar files" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text
              and coalesce((storage.foldername(name))[2], '') <> 'art');
create policy "users update own avatar files" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text
         and coalesce((storage.foldername(name))[2], '') <> 'art')
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text
              and coalesce((storage.foldername(name))[2], '') <> 'art');

-- ── «٣أ»: ما رُفع قبل الإيقاف يُراجَع ──
insert into public.art_uploads (user_id, tmdb_id, media_type, kind, url)
select a.user_id, a.tmdb_id, a.media_type, 'poster', a.poster_path from public.title_art a
 where a.poster_path like 'http%' and exists (select 1 from public.profiles p where p.id = a.user_id)
on conflict (url) do nothing;
insert into public.art_uploads (user_id, tmdb_id, media_type, kind, url)
select a.user_id, a.tmdb_id, a.media_type, 'backdrop', a.backdrop_path from public.title_art a
 where a.backdrop_path like 'http%' and exists (select 1 from public.profiles p where p.id = a.user_id)
on conflict (url) do nothing;

commit;

-- التحقّق:
-- select status, count(*) from public.art_uploads group by 1;
-- select proname from pg_proc where proname like '%art_upload%' or proname = 'admin_art_decide';
