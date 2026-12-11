-- ====== 322 — شرطُ الحساب الخاصّ عند الردّ والإعجاب على المراجعات (A-108، الجزء الثاني) ======
--
-- أحمد ١١ ديسمبر ٢٠٢٦: «نعم» (تشغيلُ الشرط بعد 321).
--
-- ✅ شُغِّلت: الإنتاج uvgmvrdrxzpudoldjxaa والمعاينة zzrbebfuzfimrrutefeg — ١١ ديسمبر ٢٠٢٦،
--    في سجلّ الهجرات باسم 322_review_social_private_check.
--
-- ما تفعله: تُحدِّث دالّة `review_social_write_check` وحدَها (مشغّلاتُ 320 الأربعةُ في مكانها) فتضيف إلى فحص الحظر:
-- إن كان الكاتبُ مسجّلاً ولا يحقّ له رؤيةُ ملفّ صاحب المراجعة (`can_view_profile`) يُرفض الإدخال (42501).
-- الكتابةُ بلا مستخدمٍ مسجّل (الخدمة · المهامّ المجدولة · دفعات المشرف) تتخطّى هذا الشرط عمداً، ويبقى عليها فحصُ الحظر.
-- شُغِّلت بعد 321، فالمراجعةُ التي يُرفض عليها الإعجابُ لم تعد تظهر لصاحبه أصلاً.
--
-- تحقُّقها بعد التشغيل (١١ ديسمبر على الإنتاج، داخل كتلةٍ تتراجع دائماً):
--   • إعجابُ أحد الأعضاء الثلاثة على مراجعة الحساب الخاصّ ⇒ «review social: not allowed» (42501).
--   • إعجابُ العضو نفسه على مراجعةِ حسابٍ عامّ ⇒ مسموح.
--   • الإعجاباتُ الموجودة لم تُمسّ (٤ من ذلك العضو على الحساب الخاصّ قبل الاختبار وبعده).
-- اختبار الحساب الخاصّ لا يصحّ من محرّر SQL في اللوحة (auth.uid() فارغ هناك فيُتخطّى الشرط) — من التطبيق بحسابَي اختبار.
--
-- للرجوع (يُبقي فحص الحظر): أعد الدالّة كما في 320_review_social_block_check.sql.

set lock_timeout = '3s';
set statement_timeout = '60s';

begin;

create or replace function public.review_social_write_check()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  -- likes carry the writer in liker_id, replies in user_id
  actor uuid := coalesce((to_jsonb(new) ->> 'liker_id')::uuid, (to_jsonb(new) ->> 'user_id')::uuid);
begin
  if actor is null or actor = new.review_user_id then
    return new;
  end if;
  if coalesce(public.is_blocked(actor, new.review_user_id), false) then
    raise exception 'review social: not allowed' using errcode = '42501';
  end if;
  if auth.uid() is not null and not coalesce(public.can_view_profile(new.review_user_id), false) then
    raise exception 'review social: not allowed' using errcode = '42501';
  end if;
  return new;
end;
$function$;

revoke all on function public.review_social_write_check() from public, anon, authenticated;

commit;
