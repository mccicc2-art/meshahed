-- ====== 320 — فحصُ الحظر عند الردّ والإعجاب على المراجعات (A-108، الجزء الأوّل) ======
--
-- المدقّق ١٠ ديسمبر ٢٠٢٦ · خالد «نعم، نمنعه» · أحمد ١١ ديسمبر «راجعها واختار افضل قرار ما يسبب ضرر».
--
-- ✅ شُغِّلت: الإنتاج uvgmvrdrxzpudoldjxaa والمعاينة zzrbebfuzfimrrutefeg — ١١ ديسمبر ٢٠٢٦ (≈ ١٣:٤٧ UTC)،
--    في سجلّ الهجرات باسم 320_review_social_block_check.
--
-- ما تفعله: مشغّلٌ واحدٌ قبل الإدخال على أربعة جداول (review_replies · review_likes · episode_review_replies ·
-- episode_review_likes). إن كان الكاتبُ غيرَ صاحب المراجعة، ويوجد حظرٌ بينهما في أيّ اتجاه، يُرفض الإدخال (42501).
-- الصفوفُ الموجودة لا تُمسّ.
--
-- لماذا الحظرُ وحدَه (والحسابُ الخاصّ مؤجَّل):
--   قبل التشغيل اختُبر الشرطان على كلّ الردود والإعجابات في الإنتاج (٦٥٢ صفّاً) بهويّة كاتب كلٍّ منها:
--   • الحظر: صفر صفوف كانت ستُرفض.
--   • الحساب الخاصّ (can_view_profile): ٦ إعجابات يوم ١٠ ديسمبر من ٣ أعضاء على مراجعات أعمالٍ لحسابٍ خاصّ لا يتابعونه.
--     أي أنّ القراءة ما زالت تُظهر مراجعات الحسابات الخاصّة لغير متابعيها، فرفضُ الكتابة كان سيُظهر خطأً لأعضاء حقيقيّين.
--   ⇒ يُضاف شرطُ الحساب الخاصّ لاحقاً بتحديث الدالّة وحدَها (المشغّلاتُ في مكانها)، بعد إغلاق ظهور تلك المراجعات في القراءة.
--
-- الشرطُ المؤجَّل (من ملفّ المدقّق claude/FIX-A-108.sql)، يُضاف بعد فحص الحظر في الدالّة:
--   if auth.uid() is not null and not coalesce(public.can_view_profile(new.review_user_id), false) then
--     raise exception 'review social: not allowed' using errcode = '42501';
--   end if;
--
-- تحقُّقها بعد التشغيل: ٤ صفوف، واحدٌ لكلّ جدول
--   select c.relname, t.tgname from pg_trigger t join pg_class c on c.oid = t.tgrelid
--   where t.tgname like '%_write_check' and not t.tgisinternal order by 1;
--
-- إعادة التشغيل تفشل لأنّ المشغّلات موجودة، ولا يتغيّر شيء.
-- للرجوع:
--   drop trigger review_replies_write_check on public.review_replies;
--   drop trigger review_likes_write_check on public.review_likes;
--   drop trigger episode_review_replies_write_check on public.episode_review_replies;
--   drop trigger episode_review_likes_write_check on public.episode_review_likes;
--   drop function public.review_social_write_check();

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
  return new;
end;
$function$;

revoke all on function public.review_social_write_check() from public;
revoke all on function public.review_social_write_check() from anon, authenticated;

create trigger review_replies_write_check
  before insert on public.review_replies
  for each row execute function public.review_social_write_check();

create trigger review_likes_write_check
  before insert on public.review_likes
  for each row execute function public.review_social_write_check();

create trigger episode_review_replies_write_check
  before insert on public.episode_review_replies
  for each row execute function public.review_social_write_check();

create trigger episode_review_likes_write_check
  before insert on public.episode_review_likes
  for each row execute function public.review_social_write_check();

commit;
