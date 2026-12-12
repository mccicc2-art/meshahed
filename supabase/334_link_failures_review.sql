-- ====== 334 — تصحيحاتُ المراجعة المستقلّة على 333 (سجلُّ فشل الربط، المهمّة ٩٨٠) ======
--
-- أحمد ١٢ ديسمبر ٢٠٢٦: «نفذها كلها وحسّنها وخل وكيل يراجع معك، وأذن لك بتشغيل الهجرة». المراجِعُ المستقلّ وجد في 333:
--
--  ١) أوّلُ فشلين متزامنين لعضوٍ ومنصّةٍ (علامةُ الهاتف وتنبيهُ الخادم معاً) كلاهما لا يجد حالةً مفتوحة — `for update` لا يقفل
--     صفّاً غائباً — فيُدرج كلاهما، ويُرفض الثاني على الفهرس الفريد ويضيع صامتاً. الآن إدراجٌ واحدٌ بـ`on conflict … do update`.
--  ٢) حذفُ الثلاثين يوماً كان يمحو «نعمل على حلّها» أيضاً — وقد وُعد العضوُ «سنُبلغك فور حلّها»؛ فيضيع الوعدُ إن لم يعد يحاول.
--     الآن: «نعمل على حلّها» لا تُحذف حتى تُغلق.
--  ٣) ترتيبُ قائمة الإدارة كان يقرأ حقلاً من الصفّ المجمَّع (`r.sort`) فيفشل عند أوّل قراءة؛ وكانت أحدثَ ٣٠٠ صفّ، وعدُّ «بانتظار الحل» يعدّ الكلّ — فحالةٌ مفتوحةٌ قديمةٌ تُعدّ ولا تُرى. الآن المفتوحةُ أوّلاً.
--
-- ✅ شُغِّلت على المعاينة zzrbebfuzfimrrutefeg ثمّ الإنتاج uvgmvrdrxzpudoldjxaa — ١٢ ديسمبر ٢٠٢٦، ضمن إذن أحمد لهذه المهمّة.
--
-- للرجوع: أعد الدالّتين من 333.

begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';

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
  v_new boolean;
begin
  if p_user is null then raise exception 'no_user'; end if;
  /* ثلاثون يوماً بلا محاولة — إلّا «نعمل على حلّها»: وعدٌ للعضو يبقى حتى تُغلق */
  delete from public.link_failures where last_at < now() - interval '30 days' and status <> 'working';

  insert into public.link_failures as f (user_id, platform, kind, stage, reason, detail, ms, device, version, lang)
  values (p_user, p_platform, p_kind, coalesce(nullif(p_stage, ''), '-'), p_reason, nullif(p_detail, ''), p_ms, nullif(p_device, ''), nullif(p_version, ''), nullif(p_lang, ''))
  on conflict (user_id, platform) where status in ('open', 'working')
  do update set
    attempts = least(f.attempts + 1, 100000),
    kind     = excluded.kind,
    stage    = excluded.stage,
    /* العطلُ عندنا لا يُستبدل بإغلاقٍ لاحق: السببُ الأثقلُ يبقى ظاهراً للمدير */
    reason   = case when f.reason = 'ours' then f.reason else excluded.reason end,
    detail   = coalesce(excluded.detail, f.detail),
    ms       = coalesce(excluded.ms, f.ms),
    device   = coalesce(excluded.device, f.device),
    version  = coalesce(excluded.version, f.version),
    lang     = coalesce(excluded.lang, f.lang),
    last_at  = now()
  returning f.id, f.attempts, f.status, f.notice, (f.xmax = 0) into v_id, v_attempts, v_status, v_notice, v_new;

  return jsonb_build_object('id', v_id, 'attempts', v_attempts, 'status', v_status, 'notice', v_notice, 'new', v_new);
end $$;
revoke all on function public.record_link_failure(uuid, text, text, text, text, text, int, text, text, text) from public, anon, authenticated;
grant execute on function public.record_link_failure(uuid, text, text, text, text, text, int, text, text, text) to service_role;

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
      select jsonb_agg(x.r order by x.waits desc, x.sort desc)
        from (
          select jsonb_build_object(
                   'id', f.id, 'user', f.user_id, 'username', p.username, 'nickname', p.nickname, 'avatar', p.avatar_url,
                   'platform', f.platform, 'kind', f.kind, 'stage', f.stage, 'reason', f.reason, 'detail', f.detail,
                   'attempts', f.attempts, 'ms', f.ms, 'device', f.device, 'version', f.version, 'lang', f.lang,
                   'notice', f.notice, 'noticed_at', f.noticed_at, 'status', f.status,
                   'first_at', f.first_at, 'last_at', f.last_at, 'closed_at', f.closed_at
                 ) as r,
                 (f.status in ('open', 'working')) as waits,
                 f.last_at as sort
            from public.link_failures f
            left join public.profiles p on p.id = f.user_id
           /* المفتوحةُ كلُّها مهما قدمت، والمغلقةُ في المدّة */
           where f.status in ('open', 'working') or f.last_at >= v_since
           order by (f.status in ('open', 'working')) desc, f.last_at desc
           limit 300
        ) x
    ), '[]'::jsonb)
  );
end $$;
revoke all on function public.admin_link_failures(int) from public, anon;
grant execute on function public.admin_link_failures(int) to authenticated;

commit;
