-- ====== 333 — سجلُّ فشل الربط بحساب صاحبه (المهمّة ٩٨٠) ======
--
-- أحمد ١٢ ديسمبر ٢٠٢٦: «تكون صفحة فالادارة حقت فشل اي ربط، وايضا اذا فشل يجيه تنبيه بسبب الفشل … ونبغى قياس نعرف حساب
-- من اللي سار عنده العطل»، ثمّ «نفذها كلها … واذن لك بتشغيل الهجرة».
--
-- 🔴 ما كان: عضوٌ على آيفون حاول ربطَ برايم ستَّ مرّاتٍ في ١١ ديسمبر وعلق في صفحة أمازون، ولم يعرف أحد: علاماتُ القياس بلا هويّة
--    (`runtime_errors`، D-881)، ومنبّهُ فشل الربط (T836) لا يعدّ الدخولَ فشلاً ولا يحمل حساباً.
--
-- 🔑 جدولٌ مستقلٌّ لا عمودٌ في `runtime_errors`: سجلُّ الأداء يبقى بلا هويّة كما قُرّر، وهذا وحدَه يحمل الحساب — لغرضٍ واحد
--    (أن نعرف صاحبَ العطل ونبلغه)، ويُحذف بعد ثلاثين يوماً.
-- 🔑 حالةٌ مفتوحةٌ واحدةٌ لكلِّ عضوٍ ومنصّة (فهرسٌ فريدٌ جزئيّ): المحاولاتُ المتكرّرة تزيد `attempts` ولا تملأ الصفحةَ صفوفاً.
-- 🔑 الكتابةُ من الخادم بمفتاح الخدمة وحدَه (`record_link_failure`)، والقراءةُ والقرارُ لمديرٍ (`am_admin()` في جسم الدالّة، D-011).
--    لا سياسةَ على الجدول: العضوُ لا يقرؤه ولا يكتبه مباشرة.
-- 🔑 الحذفُ بعد ٣٠ يوماً داخل دالّة الكتابة نفسِها لا في pg_cron: عددُ وظائف cron المتوقّع تراقبه بطاقةُ الاستقرار.
--
-- ✅ شُغِّلت على المعاينة zzrbebfuzfimrrutefeg ثمّ الإنتاج uvgmvrdrxzpudoldjxaa — ١٢ ديسمبر ٢٠٢٦ بإذن أحمد («اذن لك بتشغيل الهجرة»).
--
-- للرجوع: drop function public.admin_link_failures(int), public.admin_link_failure_set(uuid, text),
--          public.record_link_failure(uuid, text, text, text, text, text, int, text, text, text),
--          public.link_failure_noticed(uuid, text), public.admin_link_failure_counts(); drop table public.link_failures;

set lock_timeout = '3s';
set statement_timeout = '60s';

begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';

create table if not exists public.link_failures (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  /* المنصّةُ أو الجهازُ أو مصدرُ الاستيراد — كلمةٌ من التطبيق أو الخادم */
  platform    text not null check (platform ~ '^[a-z0-9_]{2,16}$'),
  /* link: نافذةُ الربط · manual · auto · import: مزامنة · server: خطوةٌ في الخادم (رابطُ جهاز، استيراد، تسجيلُ حدث) */
  kind        text not null check (kind in ('link', 'manual', 'auto', 'import', 'server')),
  /* أين وقف: كلمةٌ (signin · amazon.mfa · gate · page · reading …) */
  stage       text not null default '-' check (stage ~ '^[\w.-]{1,24}$'),
  /* closed: أغلق قبل أن يكتمل · method: طريقةٌ لا تعمل في التطبيق · ours: عطلٌ عندنا أو عند المنصّة */
  reason      text not null check (reason in ('closed', 'method', 'ours')),
  detail      text check (detail is null or detail ~ '^[\w.-]{1,40}$'),
  attempts    int not null default 1 check (attempts between 1 and 100000),
  ms          int check (ms is null or ms between 0 and 3600000),
  device      text check (device is null or device ~ '^[\w-]{1,24}$'),
  version     text check (version is null or version ~ '^[\w.]{1,24}$'),
  lang        text check (lang is null or lang in ('ar', 'en')),
  /* ما أُرسل للعضو: wait · method · ours · fixed — أو لا شيء */
  notice      text check (notice is null or notice in ('wait', 'method', 'ours', 'fixed')),
  noticed_at  timestamptz,
  status      text not null default 'open' check (status in ('open', 'working', 'fixed', 'dismissed')),
  first_at    timestamptz not null default now(),
  last_at     timestamptz not null default now(),
  closed_at   timestamptz,
  closed_by   uuid
);

create unique index if not exists link_failures_open_one on public.link_failures (user_id, platform) where status in ('open', 'working');
create index if not exists link_failures_last on public.link_failures (last_at desc);

alter table public.link_failures enable row level security;
revoke all on table public.link_failures from public, anon, authenticated;

-- ─── الكتابة: الخادمُ وحدَه ───────────────────────────────────────────────────────
create or replace function public.record_link_failure(
  p_user uuid, p_platform text, p_kind text, p_stage text, p_reason text, p_detail text,
  p_ms int, p_device text, p_version text, p_lang text
) returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_id uuid;
  v_attempts int;
  v_status text;
  v_notice text;
  v_new boolean := false;
begin
  if p_user is null then raise exception 'no_user'; end if;
  /* ثلاثون يوماً — والحالةُ المفتوحةُ تبقى ما دامت مفتوحة (`last_at` يتجدّد بكلِّ محاولة) */
  delete from public.link_failures where last_at < now() - interval '30 days';

  select id, attempts, status, notice into v_id, v_attempts, v_status, v_notice
    from public.link_failures
   where user_id = p_user and platform = p_platform and status in ('open', 'working')
   for update;

  if v_id is null then
    insert into public.link_failures (user_id, platform, kind, stage, reason, detail, ms, device, version, lang)
    values (p_user, p_platform, p_kind, coalesce(nullif(p_stage, ''), '-'), p_reason, nullif(p_detail, ''), p_ms, nullif(p_device, ''), nullif(p_version, ''), nullif(p_lang, ''))
    returning id, attempts, status, notice into v_id, v_attempts, v_status, v_notice;
    v_new := true;
  else
    /* العطلُ عندنا لا يُستبدل بإغلاقٍ لاحق: السببُ الأثقلُ يبقى ظاهراً للمدير */
    update public.link_failures
       set attempts = least(attempts + 1, 100000),
           kind     = p_kind,
           stage    = coalesce(nullif(p_stage, ''), '-'),
           reason   = case when reason = 'ours' then reason else p_reason end,
           detail   = coalesce(nullif(p_detail, ''), detail),
           ms       = coalesce(p_ms, ms),
           device   = coalesce(nullif(p_device, ''), device),
           version  = coalesce(nullif(p_version, ''), version),
           lang     = coalesce(nullif(p_lang, ''), lang),
           last_at  = now()
     where id = v_id
     returning attempts, status, notice into v_attempts, v_status, v_notice;
  end if;

  return jsonb_build_object('id', v_id, 'attempts', v_attempts, 'status', v_status, 'notice', v_notice, 'new', v_new);
end $$;
revoke all on function public.record_link_failure(uuid, text, text, text, text, text, int, text, text, text) from public, anon, authenticated;
grant execute on function public.record_link_failure(uuid, text, text, text, text, text, int, text, text, text) to service_role;

/* ما أُرسل للعضو — مرّةً لكلِّ نوع؛ و«ours» يجعل الحالةَ «نعمل على حلّها» */
create or replace function public.link_failure_noticed(p_id uuid, p_notice text)
returns void
language sql
security definer
set search_path to 'public', 'pg_temp'
as $$
  update public.link_failures
     set notice = p_notice, noticed_at = now(),
         status = case when p_notice = 'ours' and status = 'open' then 'working' else status end
   where id = p_id;
$$;
revoke all on function public.link_failure_noticed(uuid, text) from public, anon, authenticated;
grant execute on function public.link_failure_noticed(uuid, text) to service_role;

-- ─── القراءة والقرار: مديرٌ ───────────────────────────────────────────────────────
create or replace function public.admin_link_failures(p_days int default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_since timestamptz := now() - make_interval(days => greatest(1, least(coalesce(p_days, 30), 30)));
  v_day   timestamptz := ((now() at time zone 'Asia/Riyadh')::date)::timestamp at time zone 'Asia/Riyadh';
begin
  if not public.am_admin() then raise exception 'not_admin'; end if;
  return jsonb_build_object(
    'today',   (select count(*) from public.link_failures where last_at >= v_day),
    'week',    (select count(*) from public.link_failures where last_at >= now() - interval '7 days'),
    'waiting', (select count(*) from public.link_failures where status in ('open', 'working')),
    'rows', coalesce((
      select jsonb_agg(r order by r.sort desc)
        from (
          select jsonb_build_object(
                   'id', f.id, 'user', f.user_id, 'username', p.username, 'nickname', p.nickname, 'avatar', p.avatar_url,
                   'platform', f.platform, 'kind', f.kind, 'stage', f.stage, 'reason', f.reason, 'detail', f.detail,
                   'attempts', f.attempts, 'ms', f.ms, 'device', f.device, 'version', f.version, 'lang', f.lang,
                   'notice', f.notice, 'noticed_at', f.noticed_at, 'status', f.status,
                   'first_at', f.first_at, 'last_at', f.last_at, 'closed_at', f.closed_at
                 ) as r,
                 f.last_at as sort
            from public.link_failures f
            left join public.profiles p on p.id = f.user_id
           where f.last_at >= v_since
           order by f.last_at desc
           limit 300
        ) x
    ), '[]'::jsonb)
  );
end $$;
revoke all on function public.admin_link_failures(int) from public, anon;
grant execute on function public.admin_link_failures(int) to authenticated;

/* working: «نعمل على حلّها» · fixed: «حُلّت» · dismissed: «ليست عطلاً» — يعيد صاحبَ الحالة ومنصّتَها وما أُرسل له قبل */
create or replace function public.admin_link_failure_set(p_id uuid, p_status text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_user uuid;
  v_platform text;
  v_status text;
  v_notice text;
begin
  if not public.am_admin() then raise exception 'not_admin'; end if;
  if p_status not in ('working', 'fixed', 'dismissed') then raise exception 'bad_status'; end if;
  select user_id, platform, status, notice into v_user, v_platform, v_status, v_notice
    from public.link_failures where id = p_id for update;
  if not found then raise exception 'no_such_failure'; end if;
  if v_status in ('fixed', 'dismissed') then raise exception 'already_closed'; end if;

  update public.link_failures
     set status = p_status,
         closed_at = case when p_status in ('fixed', 'dismissed') then now() else null end,
         closed_by = case when p_status in ('fixed', 'dismissed') then auth.uid() else null end
   where id = p_id;

  perform public.log_admin('link_failure_' || p_status, v_user, jsonb_build_object('failure', p_id, 'platform', v_platform));
  return jsonb_build_object('user', v_user, 'platform', v_platform, 'notice', v_notice);
end $$;
revoke all on function public.admin_link_failure_set(uuid, text) from public, anon;
grant execute on function public.admin_link_failure_set(uuid, text) to authenticated;

/* عدُّ سطر القسم في غلاف الإدارة — رخيصٌ ولا يقرأ الصفوف */
create or replace function public.admin_link_failure_counts()
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_day timestamptz := ((now() at time zone 'Asia/Riyadh')::date)::timestamp at time zone 'Asia/Riyadh';
begin
  if not public.am_admin() then raise exception 'not_admin'; end if;
  return jsonb_build_object(
    'today',   (select count(*) from public.link_failures where last_at >= v_day),
    'waiting', (select count(*) from public.link_failures where status in ('open', 'working'))
  );
end $$;
revoke all on function public.admin_link_failure_counts() from public, anon;
grant execute on function public.admin_link_failure_counts() to authenticated;

commit;
