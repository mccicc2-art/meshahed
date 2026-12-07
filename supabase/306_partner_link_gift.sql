-- 306 — T818 (أحمد ٧ ديسمبر): هدايا الدعوة وبرنامجُ الشركاء
--
-- ١) **هديّةُ المدعوّ ٧ أيام فور التسجيل** — من صديقٍ («٢ب») أو من شريك («المدعو يحصل على ٧ أيام بلس»). داخل `claim_referral`
--    بعد أن تُكتب النسبة، فحرّاسُها كلُّهم قبلها: حسابٌ عمرُه ٤٨ ساعة فأقلّ، بلا متابعة، نسبةٌ واحدةٌ للعمر، لا يدعو نفسَه، ولا
--    داعٍ موقوف. تُختم بـ`invitee_rewarded_at` فلا تتكرّر. والنوعُ `invitee_gift` القائم (قيدُ `plus_rewards.kind` كما هو).
-- ٢) **`qualify_referral` لم يعد يهدي المدعوّ الجديد** (الهديّةُ صارت عند التسجيل)، ويوفي مدعوّي ما قبل ٣٠٦ ما وُعدوا به (١٤ يوماً
--    عند الاحتساب، لمن لم يُختم `invitee_rewarded_at` له — صفرٌ في الإنتاج يوم كُتبت). والداعي كما كان: ٧ أيام
--    لكلِّ صديقٍ ينشط، وشهرٌ عند كلِّ خمسة («١أ»: يبقى)، و١٤ يوماً حين يشترك (`billing_first_purchase`، بلا تغيير).
-- ٣) **التقديمُ للشراكة بحساب X موثّق وحده** («٢أ»): سقط شرطُ اشتراك بلس — الشراكةُ نفسُها تعطيه.
-- ٤) **الشريكُ بلس طوال شراكته** («١»): الموافقةُ والانضمامُ الذهبيّ يفتحان `plus_until` (فارغٌ = بلا انتهاء)، و`recompute_plan`
--    يُبقيه مفتوحاً لمن في `partners` ولو انتهى اشتراكُ متجرٍ له. والشريكان القائمان يُفتحان هنا.
-- ٥) **نسبةُ العمولة ٢٥ ← ٣٠ ← ٣٥٪** في الكود (`partnerShareFor` في `src/core/billing.ts`) — لا تعديلَ على الجداول.
--
-- ⚠️ الإنتاج: يُشغَّل بإذن أحمد (DDL) بعد تجربته على مشروع المعاينة. الدوالُّ منسوخةٌ من تعريفها الحيّ في الإنتاج (٧ ديسمبر).

-- ─── ١) claim_referral ─────────────────────────────────────────────────────────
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
    select user_id into owner from public.partners where code = clean;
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

revoke all on function public.claim_referral(text) from public, anon;
grant execute on function public.claim_referral(text) to authenticated;

-- ─── ٢) qualify_referral — الداعي (ومدعوّو ما قبل ٣٠٦) ───────────────────────
create or replace function public.qualify_referral()
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  me      uuid := auth.uid();
  inviter uuid;
  src     text;
  works   integer;
  days3   integer;
  created timestamptz;
  cnt     integer;
  got     integer;
  due     integer;
begin
  if me is null then return false; end if;

  select inviter_id, source into inviter, src from public.referrals
   where invitee_id = me and qualified_at is null and rejected_at is null;
  if inviter is null then return false; end if;

  select count(*) into works from public.follows f where f.user_id = me;
  if works < 5 then return false; end if;

  select created_at into created from auth.users where id = me;
  select count(*) into days3 from public.user_active_days d
   where d.user_id = me and d.day <= (created + interval '14 days')::date;
  if days3 < 3 then return false; end if;

  update public.referrals set qualified_at = now()
   where invitee_id = me and qualified_at is null;
  if not found then return false; end if;

  insert into public.referral_events (kind, actor, subject, meta)
  values ('referral_qualified', me, inviter, jsonb_build_object('source', src));

  if src = 'friend' then
    -- 🆕 ٣٠٦ — هديّةُ المدعوّ انتقلت إلى التسجيل (`claim_referral`). ومن سُجّل قبل ٣٠٦ ولم يُهدَ بعد (`invitee_rewarded_at`
    -- فارغ) يأخذ هنا ما وُعد به يوم سجّل (١٤ يوماً عند الاحتساب) — مراجعةُ الوكيل؛ ومن سُجّل بعدها مختومٌ فلا تتكرّر
    update public.referrals set invitee_rewarded_at = now()
     where invitee_id = me and invitee_rewarded_at is null;
    if found then
      perform public.grant_plus_days(me, 14, 'invitee_gift', inviter);
    end if;
    -- الداعي: ٧ أيامٍ لكلِّ تأهيل
    perform public.grant_plus_days(inviter, 7, 'invite_activation', me);
    -- وشهرٌ عند كلِّ خمسة (عدُّ الأصدقاء وحدَه)
    select count(*) into cnt from public.referrals
     where inviter_id = inviter and qualified_at is not null and source = 'friend';
    select ref_months_granted into got from public.profiles where id = inviter;
    due := cnt / 5;
    if due > coalesce(got, 0) then
      update public.profiles set ref_months_granted = due where id = inviter;
      perform public.grant_plus_days(inviter, (due - coalesce(got, 0)) * 30, 'invite_milestone', me);
    end if;
  end if;

  return true;
end;
$$;

revoke all on function public.qualify_referral() from public;
grant execute on function public.qualify_referral() to authenticated;

-- ─── ٣) apply_partner — توثيقُ X وحدَه ────────────────────────────────────────
create or replace function public.apply_partner(
  p_channel text, p_content text, p_platforms text, p_followers text,
  p_country text, p_language text, p_reason text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then return; end if;
  if exists (select 1 from public.partners where user_id = auth.uid()) then return; end if;
  -- D-855 · 🆕 ٣٠٦: لا طلبَ بلا توثيق X (سقط شرطُ بلس — الشراكةُ تعطيه) — والرفضُ برسالةٍ ثابتةٍ تترجمها طبقةُ الأكشن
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
    created_at       = case when public.partner_applications.status = 'rejected'
                            then now() else public.partner_applications.created_at end
  where public.partner_applications.status <> 'approved';
end;
$$;

-- ─── ٤) الشريكُ بلس طوال شراكته ──────────────────────────────────────────────
-- جسمُ ١٨٩ (سجلُّ الإدارة `log_admin` و`pg_temp` — مراجعةُ الوكيل: الحيُّ في الإنتاج يومها بلا سجلّ لأنّ ١٨٩ لم تُشغَّل) + بلس الشريك
create or replace function public.admin_decide_partner(p_user uuid, p_approve boolean)
returns void
language plpgsql security definer set search_path = public, pg_temp as $$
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
  perform public.log_admin('decide_partner', p_user,
    jsonb_build_object('approve', coalesce(p_approve, false), 'code', v_code));
end;
$$;

create or replace function public.join_partner_gold()
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_code text;
  candidate text;
begin
  if auth.uid() is null then
    raise exception 'not_signed_in';
  end if;
  select code into v_code from public.partners where user_id = auth.uid();
  if v_code is not null then
    return v_code;
  end if;
  if not exists (select 1 from public.profiles where id = auth.uid() and gold_until > now() and suspended_at is null)
     or not public.gold_real(auth.uid()) then
    raise exception 'partner_gold_required';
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
      -- 🆕 ٣٠٦: وبلس بلا انتهاء ما دام شريكاً
      update public.profiles set plan = 'partner', plus_until = null where id = auth.uid();
      update public.partner_applications set status = 'approved', decided_at = now()
       where user_id = auth.uid() and status = 'pending';
      return v_code;
    end if;
  end loop;
  raise exception 'could not allocate a partner code';
end;
$$;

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
  -- 🆕 ٣٠٦ — الشريكُ بلس طوال شراكته: لا يُقصّ اشتراكُ متجرٍ انتهى ما فتحته الشراكة
  if exists (select 1 from public.partners pa where pa.user_id = p_user) then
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

-- الشركاءُ القائمون: بلس بلا انتهاء (اثنان في الإنتاج يوم كُتبت)
update public.profiles pr
   set plan = 'partner', plus_until = null
 where exists (select 1 from public.partners pa where pa.user_id = pr.id)
   and (pr.plan <> 'partner' or pr.plus_until is not null);

-- فحصٌ بعد التشغيل (يُتوقَّع: ٠ ثمّ true ثلاثاً):
-- select count(*) from public.profiles pr where exists (select 1 from public.partners pa where pa.user_id = pr.id) and pr.plus_until is not null;
-- select pg_get_functiondef('public.claim_referral(text)'::regprocedure) like '%src in (''friend'', ''partner'')%';
-- select pg_get_functiondef('public.qualify_referral()'::regprocedure) like '%grant_plus_days(me, 14%';
-- select pg_get_functiondef('public.apply_partner(text,text,text,text,text,text,text)'::regprocedure) not like '%pr.plan in%';
