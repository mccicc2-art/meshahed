-- MIGRATION 269b — 269b_unread_signals_hold_until_release — 📄 توثيقٌ لا تشغيل (A-87، محادثةُ عمل ١١ ديسمبر ٢٠٢٦، أحمد «نفذ كل الجاهز»).
-- شُغِّلت على الإنتاج في 2026-11-26 04:00:54 UTC وسطرُها في سجلّ الهجرات: الإصدار 20261126040054 باسم `269b_unread_signals_hold_until_release`.
-- لماذا الملفّ: كان السطرُ في السجلّ بلا ملفٍّ في المستودع، فلا يُراجَع ما شُغِّل ولا يُعاد بناءُ القاعدة منه.
-- ما تحت هذا الرأس منسوخٌ حرفاً من `statements` في سطر السجلّ (md5 `05bb4288c9b7ddfe0302c50addb841f5` = ما على الإنتاج).
-- عدّادُ «غير المقروء» يقرأ my_signals() القديمة إلى أن يُرفع كودُ 269؛ والهجرة 270 (`270_unread_signals_flat.sql`) استبدلت الجسمَ نفسَه بعدها.
-- ⚠️ لا تُعِد تشغيلَه: الإنتاجُ فيه هذا الجسمُ إلّا أنّ 270 استبدلته — الحيُّ اليومَ جسمُ 270.

create or replace function public.unread_signals()
returns integer
language sql
stable security definer
set search_path to 'public'
as $function$
  select count(*)::integer from public.my_signals() s where s.is_new;
$function$;
