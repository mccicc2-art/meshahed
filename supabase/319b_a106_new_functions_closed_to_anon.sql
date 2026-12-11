-- ====== 319b — كلُّ وظيفةٍ جديدة مغلقةٌ أمام الزائر افتراضاً (A-106) ======
--
-- أحمد ١١ ديسمبر ٢٠٢٦: «موافق، شغّل الأربعة».
--
-- ✅ شُغِّلت: الإنتاج uvgmvrdrxzpudoldjxaa — ١١ ديسمبر ٢٠٢٦، في سجلّ الهجرات باسم a106_new_functions_closed_to_anon.
--    (رقمُ الملفّ 319b لأنّها شُغِّلت بعد 319 وقبل 320، على نمط 318b/318c.)
--
-- ما تفعله:
--  ١) الصلاحيّاتُ الافتراضيّة لدوالّ public التي ينشئها postgres لا تمنح anon حقَّ التشغيل بعد اليوم.
--     الدوالُّ الموجودة لا تتغيّر؛ والدالّةُ الجديدة التي تحتاجها صفحةٌ عامّة تُمنح لـanon صراحةً في ملفّها
--     (`grant execute on function … to anon`).
--  ٢) `people_veteran_writers` (319) تُغلق أمام الزائر؛ تبقى للعضو المسجّل.
--
-- تحقُّقها:
--   select defaclacl from pg_default_acl where defaclobjtype = 'f'
--     and defaclnamespace = 'public'::regnamespace and defaclrole = 'postgres'::regrole;   -- بلا anon
--   select has_function_privilege('anon', 'public.people_veteran_writers(integer,integer)', 'execute');          -- false
--   select has_function_privilege('authenticated', 'public.people_veteran_writers(integer,integer)', 'execute'); -- true
--
-- للرجوع:
--   alter default privileges for role postgres in schema public grant execute on functions to anon;
--   grant execute on function public.people_veteran_writers(integer, integer) to anon;

alter default privileges for role postgres in schema public revoke execute on functions from anon;
revoke execute on function public.people_veteran_writers(integer, integer) from anon, public;
