-- ====== 324 — شكرُ صاحب الملاحظة بهديّةٍ اختياريّة، وطلبُ الشراكة بقناة يوتيوب، وسدُّ ثغرة رابط الطلب ======
--
-- أحمد ١١ ديسمبر ٢٠٢٦ (محادثة «الإدارة»): «٥أ .. ٦ب أذن لك بالتعديل .. نفذها ونفذ معها القرارات السابقة» —
-- والسابقةُ: «٢ب» (توثيقُ يوتيوب برمزٍ في وصف القناة يُراجَع بالعين) و«٣أ» (سدُّ ثغرة `apply_partner`).
--
-- ✅ شُغِّلت: المعاينة zzrbebfuzfimrrutefeg ثمّ الإنتاج uvgmvrdrxzpudoldjxaa — ١١ ديسمبر ٢٠٢٦ مساءً.
--    التجربةُ على المعاينة بحساباتٍ وهميّةٍ داخل كتلةٍ تتراجع: هديّةُ المجّانيّ حتى منتصف ليل ١٨ ديسمبر، والمشتركُ مُدّد ٧ أيامٍ فوق
--    آخر يومه، والشكرُ الثاني يُرفض، ويوتيوب يقبل ‎@اسم‎ بالعربيّة و‎channel/UC…‎ ويرفض ‎youtu.be‎، ورابطُ X المرسَلُ يدويّاً يُرفض.
--
-- ما تفعله:
--  ١) `feedback` يكسب عمودين: متى أُرسل الشكر (`thanked_at`) وإلى متى امتدّت الهديّة (`gift_until`) — فلا تُهدى ملاحظةٌ مرّتين،
--     وتقول صفحةُ «تمّت» ما جرى لكلِّ ملاحظة.
--  ٢) `admin_feedback_queue` تعيد خطّةَ صاحب الملاحظة وآخرَ يومٍ في Plus عنده والعمودين الجديدين (حذفٌ وإنشاءٌ في المعاملة نفسِها:
--     نوعُ الإرجاع تغيّر، والأعمدةُ الأولى بترتيبها فلا ينكسر قارئٌ قديم).
--  ٣) `admin_feedback_thank(id, gift)` — إغلاقٌ وشكرٌ وهديّةٌ في خطوةٍ واحدةٍ ذرّيّة (كانت ثلاثَ نداءاتٍ من التطبيق):
--     • المجّانيُّ: Plus حتى منتصف ليل اليوم الثامن بتوقيت الرياض (السبعةُ كاملةٌ، كما كانت `thanksLastDay`).
--     • المشتركُ في Plus («٦ب»): سبعةُ أيامٍ فوق آخر يومٍ عنده.
--     • الشريك (Gold): لا هديّة — `gift_not_applicable`، والشكرُ وحده يُرسَل بنداءٍ بلا هديّة.
--     الصفُّ يُقفل (`for update`) فضغطتان معاً لا تمنحان مرّتين، والمشكورةُ لا تُشكر ثانيةً ولو أُعيد فتحها.
--  ٤) `partner_applications` يكسب المصدرَ (`x` أو `youtube`) ورمزَ التحقّق.
--  ٥) `apply_partner` («٣أ»): رابطُ الطلب يُبنى هنا من هويّة X في `auth.identities` — لا يُقرأ `p_channel` أبداً. كان من ينادي
--     الدالّةَ مباشرةً يرسل أيَّ رابط https. التوقيعُ كما هو فلا تنكسر النسخُ المنشورة.
--  ٦) `apply_partner_youtube(channel)` («٢ب»): رابطُ قناةٍ بصيغتَي يوتيوب الثابتتين وحدهما، ورمزٌ `LOOPZ-XXXXXX` يُعاد للعضو ليضعه
--     في وصف قناته. لا يُشترط توثيقُ X («إذا دخلت اليوتيوب يسقط شرط تويتر»). إعادةُ التقديم بالقناة نفسِها تُبقي الرمزَ نفسَه.
--  ٧) `admin_partner_applications` تعيد المصدرَ والرمز (حذفٌ وإنشاء، الأعمدةُ الأولى بترتيبها).
--
-- لا يُقرأ صفٌّ ولا يُعدَّل صفٌّ موجود: الأعمدةُ الجديدة فارغةٌ للقديم، ومصدرُ الطلبات القائمة `x`.
--
-- للرجوع: أعد `apply_partner` من 314 مع شرط `x_verified_at` (نسخةُ ٨ ديسمبر)، وأعد الدالّتين القارئتين بأعمدتهما القديمة،
--         واحذف `admin_feedback_thank` و`apply_partner_youtube`. الأعمدةُ الجديدة تبقى بلا ضرر.

set lock_timeout = '3s';
set statement_timeout = '60s';

begin;

-- ─── ١) أعمدةُ الشكر ─────────────────────────────────────────────────────────────
alter table public.feedback add column if not exists thanked_at timestamptz;
alter table public.feedback add column if not exists gift_until timestamptz;

-- ─── ٢) قائمةُ الإدارة بخطّة صاحب الملاحظة ──────────────────────────────────────
drop function if exists public.admin_feedback_queue(text, integer);
create function public.admin_feedback_queue(p_state text default 'open', lim integer default 200)
returns table(
  id uuid, kind text, body text, platform text, app_version text, device text, screen text,
  created_at timestamptz, done_at timestamptz, author uuid, username text, nickname text,
  plan text, plus_until timestamptz, thanked_at timestamptz, gift_until timestamptz
)
language sql
stable security definer
set search_path to 'public', 'pg_temp'
as $$
  select f.id, f.kind, f.body, f.platform, f.app_version, f.device, f.screen,
         f.created_at, f.done_at, f.user_id, p.username, p.nickname,
         p.plan, p.plus_until, f.thanked_at, f.gift_until
  from public.feedback f
  left join public.profiles p on p.id = f.user_id
  where public.am_admin()
    and case coalesce(p_state, 'open')
          when 'done' then f.done_at is not null
          when 'bug'  then f.done_at is null and f.kind = 'bug'
          when 'idea' then f.done_at is null and f.kind = 'idea'
          else f.done_at is null
        end
  order by case when coalesce(p_state, 'open') = 'done' then f.done_at else f.created_at end desc
  limit greatest(1, least(coalesce(lim, 200), 500));
$$;
revoke all on function public.admin_feedback_queue(text, integer) from public, anon;
grant execute on function public.admin_feedback_queue(text, integer) to authenticated;

-- ─── ٣) إغلاقٌ وشكرٌ وهديّةٌ اختياريّة ─────────────────────────────────────────────
create or replace function public.admin_feedback_thank(p_id uuid, p_gift boolean default false)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_author uuid;
  v_kind   text;
  v_done   timestamptz;
  v_thx    timestamptz;
  v_plan   text;
  v_until0 timestamptz;
  v_sys    boolean;
  v_susp   timestamptz;
  v_until  timestamptz;
  v_ext    boolean := false;
begin
  if not public.am_admin() then raise exception 'not_admin'; end if;

  select f.user_id, f.kind, f.done_at, f.thanked_at into v_author, v_kind, v_done, v_thx
    from public.feedback f where f.id = p_id for update;
  if not found then raise exception 'no_such_feedback'; end if;
  if v_done is not null then raise exception 'feedback_closed'; end if;
  /* ملاحظةٌ شُكرت ثمّ أُعيد فتحها لا تُشكر ثانيةً — وإلّا أُهدي صاحبُها مرّتين */
  if v_thx is not null then raise exception 'already_thanked'; end if;
  if v_author is null then raise exception 'no_author'; end if;

  if coalesce(p_gift, false) then
    select p.plan, p.plus_until, p.is_system, p.suspended_at into v_plan, v_until0, v_sys, v_susp
      from public.profiles p where p.id = v_author;
    if not found then raise exception 'no_such_user'; end if;
    if v_sys then raise exception 'system_account'; end if;
    if v_susp is not null then raise exception 'user_suspended'; end if;
    /* الشريكُ في Gold بلا نهاية — سبعةُ أيامٍ لا تعني له شيئاً */
    if coalesce(v_plan, 'free') not in ('free', 'plus') then raise exception 'gift_not_applicable'; end if;

    if v_plan = 'plus' and v_until0 is not null and v_until0 > now() then
      v_until := v_until0 + interval '7 days';
      v_ext := true;
    else
      v_until := (((now() at time zone 'Asia/Riyadh')::date + 8)::timestamp) at time zone 'Asia/Riyadh';
    end if;
    if v_until > now() + interval '2 years' then raise exception 'until_too_far'; end if;

    insert into public.subscriptions (user_id, provider, plan, status, current_period_end)
    values (v_author, 'manual', 'plus', 'active', v_until);
  end if;

  update public.feedback
     set done_at = now(), done_by = auth.uid(), thanked_at = now(), gift_until = v_until
   where id = p_id;

  perform public.log_admin('feedback_thank', v_author,
    jsonb_build_object('feedback', p_id, 'kind', v_kind, 'gift', coalesce(p_gift, false), 'until', v_until, 'extended', v_ext));

  return jsonb_build_object('author', v_author, 'kind', v_kind, 'until', v_until, 'extended', v_ext);
end $$;
revoke all on function public.admin_feedback_thank(uuid, boolean) from public, anon;
grant execute on function public.admin_feedback_thank(uuid, boolean) to authenticated;

-- ─── ٤) مصدرُ طلب الشراكة ورمزُ التحقّق ──────────────────────────────────────────
alter table public.partner_applications add column if not exists source text not null default 'x';
alter table public.partner_applications add column if not exists verify_code text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'partner_applications_source_check') then
    alter table public.partner_applications
      add constraint partner_applications_source_check check (source in ('x', 'youtube'));
  end if;
end $$;

-- ─── ٥) apply_partner — الرابطُ من هويّة X لا من النداء («٣أ») ────────────────────
create or replace function public.apply_partner(
  p_channel text, p_content text, p_platforms text, p_followers text,
  p_country text, p_language text, p_reason text
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  h text;
begin
  if auth.uid() is null then return; end if;
  if exists (select 1 from public.partners where user_id = auth.uid() and ended_at is null) then return; end if;
  if not exists (
    select 1 from public.profiles pr
     where pr.id = auth.uid()
       and pr.x_verified_at is not null
  ) then
    raise exception 'partner_requirements_not_met';
  end if;

  /* المعرّفُ من هويّة X (كما `sync_x_identity`) — `p_channel` لا يُقرأ: من نادى الدالّةَ مباشرةً كان يرسل أيَّ رابط */
  select coalesce(i.identity_data->>'user_name', i.identity_data->>'preferred_username', i.identity_data->>'screen_name')
    into h
    from auth.identities i
   where i.user_id = auth.uid() and i.provider = 'x'
   order by i.created_at
   limit 1;
  if h is null or h !~ '^[A-Za-z0-9_]{1,15}$' then
    raise exception 'partner_requirements_not_met';
  end if;

  insert into public.partner_applications
    (user_id, channel_url, content_type, platforms, followers_range, country, content_language, reason, source, verify_code)
  values (
    auth.uid(),
    'https://x.com/' || h,
    btrim(coalesce(p_content, '')),
    btrim(coalesce(p_platforms, '')),
    nullif(btrim(coalesce(p_followers, '')), ''),
    nullif(btrim(coalesce(p_country, '')), ''),
    nullif(btrim(coalesce(p_language, '')), ''),
    nullif(btrim(coalesce(p_reason, '')), ''),
    'x',
    null
  )
  on conflict (user_id) do update set
    channel_url      = excluded.channel_url,
    content_type     = excluded.content_type,
    platforms        = excluded.platforms,
    followers_range  = excluded.followers_range,
    country          = excluded.country,
    content_language = excluded.content_language,
    reason           = excluded.reason,
    source           = 'x',
    verify_code      = null,
    status           = 'pending',
    decided_at       = null,
    created_at       = case when public.partner_applications.status in ('rejected', 'ended')
                            then now() else public.partner_applications.created_at end
  where public.partner_applications.status <> 'approved';
end;
$$;

-- ─── ٦) apply_partner_youtube — قناةٌ ورمزٌ في وصفها («٢ب») ───────────────────────
create or replace function public.apply_partner_youtube(p_channel text)
returns text
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $$
declare
  v_url  text := btrim(coalesce(p_channel, ''));
  m      text[];
  v_norm text;
  v_old  record;
  v_code text;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  if exists (select 1 from public.partners where user_id = auth.uid() and ended_at is null) then
    raise exception 'already_partner';
  end if;

  /* روابطُ القناة وحدها (‎@handle‎ بأيّ لغة · ‎channel/UC…‎ · ‎c/‎ · ‎user/‎) — لا روابطَ فيديو ولا قوائم ولا مواقعَ أخرى */
  m := regexp_match(v_url, '^(?:https?://)?(?:www\.|m\.)?youtube\.com/(@[^/?#[:space:]]{3,100}|channel/UC[A-Za-z0-9_-]{22}|c/[^/?#[:space:]]{1,100}|user/[A-Za-z0-9_-]{1,100})/?(?:[?#].*)?$');
  if m is null then raise exception 'youtube_channel_invalid'; end if;
  v_norm := 'https://www.youtube.com/' || m[1];

  select a.channel_url, a.verify_code, a.status into v_old
    from public.partner_applications a where a.user_id = auth.uid();
  if found and v_old.status = 'approved' then raise exception 'already_partner'; end if;

  /* الرمزُ يبقى لمن أعاد التقديم بالقناة نفسِها — ربّما وضعه في وصفه فعلاً */
  if found and v_old.channel_url = v_norm and v_old.verify_code is not null then
    v_code := v_old.verify_code;
  else
    /* حروفٌ لا تلتبس (لا ‎0/O‎ ولا ‎1/I/L‎) — الرمزُ يُكتب في وصف القناة ويُقرأ بالعين */
    select 'LOOPZ-' || string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + floor(random() * 31)::int, 1), '')
      into v_code from generate_series(1, 6);
  end if;

  insert into public.partner_applications
    (user_id, channel_url, content_type, platforms, source, verify_code)
  values (auth.uid(), v_norm, '', 'youtube', 'youtube', v_code)
  on conflict (user_id) do update set
    channel_url      = excluded.channel_url,
    content_type     = '',
    platforms        = 'youtube',
    followers_range  = null,
    country          = null,
    content_language = null,
    reason           = null,
    source           = 'youtube',
    verify_code      = excluded.verify_code,
    status           = 'pending',
    decided_at       = null,
    created_at       = case when public.partner_applications.status in ('rejected', 'ended')
                            then now() else public.partner_applications.created_at end
  where public.partner_applications.status <> 'approved';

  return v_code;
end $$;
revoke all on function public.apply_partner_youtube(text) from public, anon;
grant execute on function public.apply_partner_youtube(text) to authenticated;

-- ─── ٧) قائمةُ الطلبات للإدارة بمصدرها ورمزها ────────────────────────────────────
drop function if exists public.admin_partner_applications();
create function public.admin_partner_applications()
returns table(
  user_id uuid, channel_url text, content_type text, platforms text, followers_range text, country text,
  content_language text, reason text, status text, created_at timestamptz, source text, verify_code text
)
language sql
stable security definer
set search_path to 'public'
as $$
  select a.user_id, a.channel_url, a.content_type, a.platforms,
         a.followers_range, a.country, a.content_language, a.reason,
         a.status, a.created_at, a.source, a.verify_code
  from public.partner_applications a
  where public.am_admin()
  order by (a.status = 'pending') desc, a.created_at desc
  limit 200;
$$;
revoke all on function public.admin_partner_applications() from public, anon;
grant execute on function public.admin_partner_applications() to authenticated;

commit;
