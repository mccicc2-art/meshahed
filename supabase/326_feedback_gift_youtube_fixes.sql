-- ====== 326 — تصحيحاتُ المراجعة المستقلّة على 324 (هديّةُ المشترك · روابطُ يوتيوب · سجلُّ الشكر القديم) ======
--
-- أحمد ١١ ديسمبر ٢٠٢٦: «٦ب .. أذن لك بالتعديل» و«٢ب». المراجِعُ المستقلّ (قبل الطابور) وجد في 324 ما يلي، وهذه تصحّحه:
--
-- ✅ شُغِّلت على الإنتاج uvgmvrdrxzpudoldjxaa — ١١ ديسمبر ٢٠٢٦ ٢٠:٢٥ بإذن أحمد («أذن لك بتشغيل الهجرتين»)، بعد المعاينة.
--
--  ١) تمديدُ المشترك كان صفَّ اشتراكٍ يدويٍّ ينتهي بعد سبعةِ أيامٍ من نهايته — و`recompute_plan` يعدّ ما فوق نهاية المتجر أيامَ
--     مكافأةٍ تُكدَّس، فيصير التمديدُ أكثرَ من سبعة لمن عنده أيامُ مكافأة، ويضيع عند تجديد المتجر لمن يجدّد تلقائياً.
--     الآن: **يُرفع `plus_until` نفسُه سبعةَ أيام** كما تفعل `grant_plus_days` بأيام الدعوات — وهذا ما يحفظه `recompute_plan`
--     عبر التجديد. والمجّانيُّ كما كان (صفٌّ يدويٌّ إلى منتصف ليل اليوم الثامن).
--     وPlus بلا نهاية (`plus_until` فارغ) لا تنطبق عليه الهديّة — كان سيصله «أهديناك ٧ أيام» بلا أثر.
--  ٢) روابطُ القناة: تُقبل الحروفُ الكبيرة في اسم الموقع، وذيلُ تبويب القناة (‎/videos‎ ‎/shorts‎ ‎/featured‎ …) ويُحذف من الرابط
--     المحفوظ، واسمُ ‎@‎ العربيّ المرمَّز حتى ٢٥٥ حرفاً — أقصى ما يقبله محرّكُ التعابير في Postgres (كان ١٠٠ فيُرفض الاسمُ العربيّ الطويل).
--  ٣) الملاحظتان اللتان شُكرتا بالطريقة القديمة (T903) يُكتب لهما `thanked_at` و`gift_until` من سجلّ الإدارة — فلا تُقرآن
--     «أُغلقت دون إشعار» ولا تُهديان ثانيةً إن أُعيد فتحهما. المطابقةُ: صاحبُ الملاحظة نفسُه، ومشكلةٌ أُغلقت في الدقيقة نفسِها.
--
-- للرجوع: أعد الدالّتين من 324.

set lock_timeout = '3s';
set statement_timeout = '60s';

begin;

-- ─── ١) الهديّة ──────────────────────────────────────────────────────────────────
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
      from public.profiles p where p.id = v_author for update;
    if not found then raise exception 'no_such_user'; end if;
    if v_sys then raise exception 'system_account'; end if;
    if v_susp is not null then raise exception 'user_suspended'; end if;
    /* الشريكُ (Gold) وPlus بلا نهاية: سبعةُ أيامٍ لا تعني لهما شيئاً */
    if coalesce(v_plan, 'free') not in ('free', 'plus') then raise exception 'gift_not_applicable'; end if;
    if v_plan = 'plus' and v_until0 is null then raise exception 'gift_not_applicable'; end if;

    if v_plan = 'plus' and v_until0 > now() then
      /* «٦ب» — سبعةٌ فوق آخر يوم، على `plus_until` نفسِه كأيام الدعوات (`grant_plus_days`): يحفظها `recompute_plan` عند تجديد المتجر */
      v_until := v_until0 + interval '7 days';
      if v_until > now() + interval '2 years' then raise exception 'until_too_far'; end if;
      update public.profiles set plus_until = v_until where id = v_author;
      v_ext := true;
    else
      v_until := (((now() at time zone 'Asia/Riyadh')::date + 8)::timestamp) at time zone 'Asia/Riyadh';
      insert into public.subscriptions (user_id, provider, plan, status, current_period_end)
      values (v_author, 'manual', 'plus', 'active', v_until);
      select coalesce(p.plus_until, v_until) into v_until from public.profiles p where p.id = v_author;
    end if;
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

-- ─── ٢) روابطُ القناة ─────────────────────────────────────────────────────────────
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

  /* روابطُ القناة وحدها (‎@handle‎ بأيّ لغة · ‎channel/UC…‎ · ‎c/‎ · ‎user/‎) وذيلُ تبويبٍ يُحذف — لا روابطَ فيديو ولا قوائم */
  m := regexp_match(v_url, '^(?:https?://)?(?:www\.|m\.)?youtube\.com/(@[^/?#[:space:]]{3,255}|channel/UC[A-Za-z0-9_-]{22}|c/[^/?#[:space:]]{1,200}|user/[A-Za-z0-9_-]{1,100})(?:/[A-Za-z]+)?/?(?:[?#].*)?$', 'i');
  if m is null then raise exception 'youtube_channel_invalid'; end if;
  v_norm := 'https://www.youtube.com/' || m[1];

  select a.channel_url, a.verify_code, a.status into v_old
    from public.partner_applications a where a.user_id = auth.uid();
  if found and v_old.status = 'approved' then raise exception 'already_partner'; end if;

  /* الرمزُ يبقى لمن أعاد التقديم بالقناة نفسِها — ربّما وضعه في وصفه فعلاً */
  if found and lower(v_old.channel_url) = lower(v_norm) and v_old.verify_code is not null then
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

-- ─── ٣) سجلُّ الشكر القديم (T903) ─────────────────────────────────────────────────
update public.feedback f
   set thanked_at = a.at,
       gift_until = (a.detail->>'until')::timestamptz
  from public.admin_audit a
 where a.action = 'grant_plus'
   and a.detail->>'reason' like 'شكر على بلاغ%'
   and f.user_id = a.target
   and f.kind = 'bug'
   and f.thanked_at is null
   and f.done_at between a.at - interval '1 minute' and a.at + interval '1 minute';

commit;
