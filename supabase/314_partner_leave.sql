-- 314 — T853 (أحمد ٨ ديسمبر «١ب ٢أ نفذ»): **إنهاءُ الشراكة** — للشريك نفسِه ولمشرف.
--
-- ⚠️ ما كان: لا طريقَ للخروج من Loopz Partners — لا زرَّ للعضو، ولوحةُ الإدارة توافق على الطلب أو ترفضه فقط، والشراكةُ سطرٌ في
--    `partners` يبقى إلى الأبد (وبلس المجّانيُّ معه، الهجرة ٣٠٦).
--
-- ١) **`partners.ended_at`** — الشراكةُ تنتهي ولا يُحذف سطرُها: **ما كسبه الشريكُ يبقى ويُصرف له** («٢أ»)، و`partner_balance`
--    و`request_payout` و`my_partner_earnings` تقرأ وجودَ السطر لا حالَه فتعمل كما هي. وما يتوقّف بالإنهاء:
--    · رابطُه لا ينسب مدعوّاً جديداً (`claim_referral`) ولا يُحتسب له مشتركٌ جديد (`pinOf` في `src/lib/billing.ts`).
--    · بلس المجّانيُّ يسقط (`recompute_plan`)، وتعود الخطّةُ إلى ما تقوله اشتراكاتُه الحقيقيّة.
--    · `my_partner_state` يقول «ended» ولا يعيد الكود.
-- ٢) **`leave_partner()`** للشريك و**`admin_end_partner(uuid)`** للمشرف — الفعلُ واحدٌ في `end_partner_internal`.
-- ٣) **العودةُ ممكنة**: طلبٌ جديد (`apply_partner` يقبل من انتهت شراكتُه) فموافقةٌ تعيد السطرَ نفسَه بكوده، أو انضمامُ Gold.
-- ٤) **`admin_partners()`** — قائمةُ الشركاء (القائمون ثمّ المنتهون) لقسم الإدارة؛ شركاءُ Gold بلا طلبٍ لا يظهرون في طابور الطلبات.
--
-- 📌 الدوالُّ المعدَّلة منسوخةٌ من تعريفها الحيّ في الإنتاج (٨ ديسمبر)، والفرقُ وحدَه موسوم «٣١٤».
-- ⚠️ الإنتاج: يُشغَّل بإذن أحمد (DDL) بعد تجربته على مشروع المعاينة.

-- ─── ١) العمودُ وحالةُ الطلب ─────────────────────────────────────────────────
alter table public.partners add column if not exists ended_at timestamptz;

alter table public.partner_applications drop constraint if exists partner_applications_status_check;
alter table public.partner_applications
  add constraint partner_applications_status_check check (status in ('pending', 'approved', 'rejected', 'ended'));

-- ─── ٢) الفعلُ الداخليّ — لا EXECUTE لأحد ──────────────────────────────────────
create or replace function public.end_partner_internal(p_user uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if p_user is null then return false; end if;
  update public.partners set ended_at = now() where user_id = p_user and ended_at is null;
  if not found then return false; end if;
  update public.partner_applications set status = 'ended', decided_at = now()
   where user_id = p_user and status = 'approved';
  -- خطّةُ «partner» لا تُعاد حسابُها وحدها (`recompute_plan` يُبقي ما ليس free بلا انتهاء)، فتُصفَّر ثمّ تُبنى من اشتراكاته
  update public.profiles set plan = 'free', plus_until = null where id = p_user and plan = 'partner';
  perform public.recompute_plan(p_user);
  return true;
end;
$$;
-- إعداداتُ Supabase الافتراضيّةُ تمنح anon وauthenticated حقَّ التنفيذ على كلِّ دالّةٍ جديدة — `public` وحدَها لا تكفي
revoke all on function public.end_partner_internal(uuid) from public, anon, authenticated;

create or replace function public.leave_partner()
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then
    raise exception 'not_signed_in';
  end if;
  return public.end_partner_internal(auth.uid());
end;
$$;
revoke all on function public.leave_partner() from public, anon;
grant execute on function public.leave_partner() to authenticated;

create or replace function public.admin_end_partner(p_user uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  done boolean;
begin
  if not public.am_admin() then
    raise exception 'forbidden';
  end if;
  done := public.end_partner_internal(p_user);
  if done then
    perform public.log_admin('end_partner', p_user, '{}'::jsonb);
  end if;
  return done;
end;
$$;
revoke all on function public.admin_end_partner(uuid) from public, anon;
grant execute on function public.admin_end_partner(uuid) to authenticated;

-- ─── ٣) قائمةُ الشركاء للإدارة ─────────────────────────────────────────────────
create or replace function public.admin_partners()
returns table (user_id uuid, username text, code text, approved_at timestamptz, ended_at timestamptz, joined integer)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p.user_id, pr.username, p.code, p.approved_at, p.ended_at,
         (select count(*)::int from public.referrals r where r.inviter_id = p.user_id and r.source = 'partner')
    from public.partners p
    left join public.profiles pr on pr.id = p.user_id
   where public.am_admin()
   order by (p.ended_at is null) desc, coalesce(p.ended_at, p.approved_at) desc
   limit 200;
$$;
revoke all on function public.admin_partners() from public, anon;
grant execute on function public.admin_partners() to authenticated;

-- ─── ٣ب) bump_partner_click — نقراتُ رابطٍ منتهٍ لا تُعدّ (٣١٤، مراجعةُ الوكيل) ─────────────
create or replace function public.bump_partner_click(p_code text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  p uuid;
begin
  select user_id into p from public.partners
   where code = upper(btrim(coalesce(p_code, ''))) and ended_at is null;
  if p is null then return; end if;
  insert into public.partner_clicks (partner_id, day, hits)
  values (p, current_date, 1)
  on conflict (partner_id, day) do update
    set hits = public.partner_clicks.hits + 1;
end;
$$;

-- ─── ٤) حالُ الشريك — «ended» ولا كود (٣١٤) ────────────────────────────────────
create or replace function public.my_partner_state()
returns table (app_status text, applied_at timestamptz, code text, clicks integer, joined integer)
language sql
stable
security definer
set search_path = public
as $$
  select
    -- ٣١٤: الشراكةُ المنتهيةُ «ended» — إلّا طلباً جديداً بعدها (قيد المراجعة أو مرفوضاً) فهو حالُه
    case when p.ended_at is not null and coalesce(a.status, 'ended') in ('approved', 'ended') then 'ended' else a.status end,
    a.created_at,
    case when p.ended_at is null then p.code end,
    coalesce((select sum(c.hits)::int from public.partner_clicks c
               where c.partner_id = auth.uid()), 0),
    (select count(*)::int from public.referrals r
      where r.inviter_id = auth.uid() and r.source = 'partner')
  from (select 1) x
  left join public.partner_applications a on a.user_id = auth.uid()
  left join public.partners p on p.user_id = auth.uid();
$$;
revoke all on function public.my_partner_state() from public;
grant execute on function public.my_partner_state() to authenticated;

-- ─── ٥) claim_referral — رابطُ الشراكة المنتهية لا ينسب (٣١٤) ────────────────────
create or replace function public.claim_referral(ref_code text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  owner uuid;
  src   text := 'friend';
  clean text := upper(btrim(coalesce(ref_code, '')));
  added integer := 0;
begin
  if auth.uid() is null or clean = '' then
    return false;
  end if;

  select user_id into owner from public.referral_codes where code = clean;
  if owner is null then
    -- ٣١٤: الشراكةُ القائمةُ وحدها
    select user_id into owner from public.partners where code = clean and ended_at is null;
    if owner is not null then src := 'partner'; end if;
  end if;

  if owner is null or owner = auth.uid() then
    return false;
  end if;
  -- ٢٤٦ — لا يدعو شخصيّةُ AI ولا الموقوف
  if exists (select 1 from public.profiles p where p.id = owner and p.suspended_at is not null)
     or exists (select 1 from public.personas pe where pe.id = owner) then
    return false;
  end if;
  -- ٢٤٧ — الحسابُ الرسميُّ يُنسب إليه بمصدر campaign وحدَه: يُعَدّ ولا يُكافأ
  if exists (select 1 from public.profiles p where p.id = owner and coalesce(p.is_system, false)) then
    src := 'campaign';
  end if;
  if exists (select 1 from public.referrals where invitee_id = auth.uid()) then
    return false;
  end if;
  if (select created_at from auth.users where id = auth.uid()) < now() - interval '48 hours' then
    return false;
  end if;
  if exists (select 1 from public.follows f where f.user_id = auth.uid()) then
    return false;
  end if;

  insert into public.referrals (invitee_id, inviter_id, source)
  values (auth.uid(), owner, src)
  on conflict (invitee_id) do nothing;
  get diagnostics added = row_count;

  insert into public.referral_events (kind, actor, subject, meta)
  values ('referral_attributed', auth.uid(), owner, jsonb_build_object('source', src));

  -- 🆕 ٣٠٦ — هديّةُ المدعوّ فوراً (صديقٌ أو شريك؛ الحملةُ تُعَدّ ولا تُكافأ)، مرّةً واحدة: النسبةُ كُتبت الآن لا قبلها
  if src in ('friend', 'partner') and added > 0 then
    update public.referrals set invitee_rewarded_at = now()
     where invitee_id = auth.uid() and invitee_rewarded_at is null;
    if found then
      perform public.grant_plus_days(auth.uid(), 7, 'invitee_gift', owner);
    end if;
  end if;

  return true;
end;
$$;

-- ─── ٦) apply_partner — من انتهت شراكتُه يقدّم من جديد (٣١٤) ─────────────────────
create or replace function public.apply_partner(
  p_channel text, p_content text, p_platforms text, p_followers text, p_country text, p_language text, p_reason text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then return; end if;
  -- ٣١٤: الشراكةُ القائمةُ وحدها تمنع طلباً جديداً
  if exists (select 1 from public.partners where user_id = auth.uid() and ended_at is null) then return; end if;
  -- D-855 · 🆕 ٣٠٦: لا طلبَ بلا توثيق X (سقط شرطُ بلس — الشراكةُ تعطيه)
  if not exists (
    select 1 from public.profiles pr
     where pr.id = auth.uid()
       and pr.x_verified_at is not null
  ) then
    raise exception 'partner_requirements_not_met';
  end if;
  insert into public.partner_applications
    (user_id, channel_url, content_type, platforms, followers_range, country, content_language, reason)
  values (
    auth.uid(),
    btrim(coalesce(p_channel, '')),
    btrim(coalesce(p_content, '')),
    btrim(coalesce(p_platforms, '')),
    nullif(btrim(coalesce(p_followers, '')), ''),
    nullif(btrim(coalesce(p_country, '')), ''),
    nullif(btrim(coalesce(p_language, '')), ''),
    nullif(btrim(coalesce(p_reason, '')), '')
  )
  on conflict (user_id) do update set
    channel_url      = excluded.channel_url,
    content_type     = excluded.content_type,
    platforms        = excluded.platforms,
    followers_range  = excluded.followers_range,
    country          = excluded.country,
    content_language = excluded.content_language,
    reason           = excluded.reason,
    status           = 'pending',
    decided_at       = null,
    -- ٣١٤: وطلبٌ بعد شراكةٍ منتهيةٍ طلبٌ جديدٌ بتاريخه
    created_at       = case when public.partner_applications.status in ('rejected', 'ended')
                            then now() else public.partner_applications.created_at end
  where public.partner_applications.status <> 'approved';
end;
$$;

-- ─── ٧) admin_decide_partner — الموافقةُ تعيد الشراكةَ المنتهيةَ بكودها (٣١٤) ─────────
create or replace function public.admin_decide_partner(p_user uuid, p_approve boolean)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  candidate text;
  v_code    text;
begin
  if not public.am_admin() then
    raise exception 'forbidden';
  end if;
  update public.partner_applications
     set status = case when p_approve then 'approved' else 'rejected' end,
         decided_at = now()
   where user_id = p_user and status = 'pending';
  if not found then return; end if;
  if p_approve then
    -- ٣١٤: شريكٌ سابقٌ يعود بسطره وكوده — رابطُه القديمُ يعمل من جديد
    update public.partners set ended_at = null, approved_at = now()
     where user_id = p_user and ended_at is not null
    returning code into v_code;
    if v_code is not null then
      update public.profiles set plan = 'partner', plus_until = null where id = p_user;
    else
      for i in 1..10 loop
        candidate := (
          select string_agg(
            substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789',
                   (floor(random() * 32) + 1)::int, 1), '')
          from generate_series(1, 8)
        );
        if not exists (select 1 from public.referral_codes where code = candidate)
           and not exists (select 1 from public.partners where code = candidate) then
          insert into public.partners (user_id, code) values (p_user, candidate)
          on conflict (user_id) do nothing;
          -- D-857: الشارةُ فور الموافقة · 🆕 ٣٠٦: وبلس بلا انتهاء ما دام شريكاً
          update public.profiles set plan = 'partner', plus_until = null where id = p_user;
          v_code := candidate;
          exit;
        end if;
      end loop;
      if v_code is null then
        raise exception 'could not allocate a partner code';
      end if;
    end if;
  end if;
  perform public.log_admin('decide_partner', p_user,
    jsonb_build_object('approve', coalesce(p_approve, false), 'code', v_code));
end;
$$;

-- ─── ٨) join_partner_gold — عضوُ Gold يعود بكوده (٣١٤) ───────────────────────────
create or replace function public.join_partner_gold()
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_code text;
  v_ended timestamptz;
  candidate text;
begin
  if auth.uid() is null then
    raise exception 'not_signed_in';
  end if;
  select code, ended_at into v_code, v_ended from public.partners where user_id = auth.uid();
  if v_code is not null and v_ended is null then
    return v_code;
  end if;
  if not exists (select 1 from public.profiles where id = auth.uid() and gold_until > now() and suspended_at is null)
     or not public.gold_real(auth.uid()) then
    raise exception 'partner_gold_required';
  end if;
  -- ٣١٤: شراكةٌ منتهيةٌ تعود بسطرها وكودها
  if v_code is not null then
    update public.partners set ended_at = null, approved_at = now() where user_id = auth.uid();
    update public.profiles set plan = 'partner', plus_until = null where id = auth.uid();
    update public.partner_applications set status = 'approved', decided_at = now()
     where user_id = auth.uid() and status in ('pending', 'ended');
    return v_code;
  end if;
  for i in 1..10 loop
    candidate := (
      select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', (floor(random() * 32) + 1)::int, 1), '')
        from generate_series(1, 8)
    );
    if not exists (select 1 from public.referral_codes where code = candidate)
       and not exists (select 1 from public.partners where code = candidate) then
      insert into public.partners (user_id, code) values (auth.uid(), candidate)
      on conflict (user_id) do nothing;
      select code into v_code from public.partners where user_id = auth.uid();
      update public.profiles set plan = 'partner', plus_until = null where id = auth.uid();
      update public.partner_applications set status = 'approved', decided_at = now()
       where user_id = auth.uid() and status = 'pending';
      return v_code;
    end if;
  end loop;
  raise exception 'could not allocate a partner code';
end;
$$;

-- ─── ٩) recompute_plan — بلس المجّانيُّ للشراكة القائمة وحدها (٣١٤) ─────────────────
create or replace function public.recompute_plan(p_user uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_end     timestamptz;
  v_gold    timestamptz;
  v_forever boolean;
  p         record;
  v_until   timestamptz;
  v_plan    text;
  v_base    timestamptz;
  v_extra   interval;
  v_store   boolean;
begin
  if p_user is null then return; end if;
  select max(s.current_period_end) filter (where s.current_period_end > now() and s.status <> 'expired'),
         max(s.current_period_end) filter (where s.current_period_end > now() and s.status <> 'expired' and s.plan = 'gold'),
         coalesce(bool_or(s.provider = 'manual' and s.status = 'active' and s.current_period_end is null), false)
    into v_end, v_gold, v_forever
    from public.subscriptions s
   where s.user_id = p_user;
  select plan, plus_until, store_until, plus_base_until into p from public.profiles where id = p_user for update;
  if not found then return; end if;
  v_plan := p.plan;
  v_until := p.plus_until;
  v_store := p.store_until is not null and p.plus_until is not null and p.plus_until >= p.store_until;
  if v_store then
    v_extra := p.plus_until - p.store_until;
    v_base := p.plus_base_until;
  else
    v_extra := greatest(interval '0', coalesce(p.plus_until - now(), interval '0'));
    v_base := p.plus_until;
  end if;
  if v_forever then
    v_plan := case when p.plan = 'free' then 'plus' else p.plan end;
    v_until := null;
  elsif not v_store and p.plan <> 'free' and p.plus_until is null then
    null;
  elsif v_end is not null then
    v_until := greatest(v_end + v_extra, v_base);
    v_plan := case when p.plan = 'free' then 'plus' else p.plan end;
  elsif v_store then
    v_until := greatest(least(p.store_until, now()) + v_extra, v_base);
  end if;
  -- 🆕 ٣٠٦ — الشريكُ بلس طوال شراكته · ٣١٤: القائمةُ وحدها
  if exists (select 1 from public.partners pa where pa.user_id = p_user and pa.ended_at is null) then
    v_plan := 'partner';
    v_until := null;
  end if;
  update public.profiles
     set plan = v_plan,
         plus_until = v_until,
         store_until = v_end,
         plus_base_until = v_base,
         gold_until = v_gold
   where id = p_user;
end;
$$;

-- تحقّقٌ بعد التشغيل:
-- select count(*) from information_schema.columns where table_name = 'partners' and column_name = 'ended_at';            -- 1
-- select pg_get_functiondef('public.recompute_plan(uuid)'::regprocedure) like '%pa.ended_at is null%';                    -- t
-- select pg_get_functiondef('public.claim_referral(text)'::regprocedure) like '%clean and ended_at is null%';              -- t
-- select count(*) from public.partners where ended_at is not null;                                                        -- 0
-- select pg_get_constraintdef(oid) from pg_constraint where conrelid = 'public.partner_applications'::regclass
--    and conname = 'partner_applications_status_check';                                       -- يذكر 'ended' (والاسمُ مقيسٌ في الإنتاج قبل التشغيل)
