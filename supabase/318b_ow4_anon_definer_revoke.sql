-- MIGRATION 318b — 318b_ow4_anon_definer_revoke — 📄 توثيقٌ لا تشغيل (A-91، محادثةُ عمل ١١ ديسمبر ٢٠٢٦، أحمد «نفذ كل الجاهز»).
-- شُغِّلت على الإنتاج في 2026-12-09 06:24:14 UTC وسطرُها في سجلّ الهجرات: الإصدار 20261209062414 باسم `ow4_anon_definer_revoke`.
-- لماذا الملفّ: كان السطرُ في السجلّ بلا ملفٍّ في المستودع، فلا يُراجَع ما شُغِّل ولا يُعاد بناءُ القاعدة منه.
-- ما تحت هذا الرأس منسوخٌ حرفاً من `statements` في سطر السجلّ (md5 `d6e4f9b0e4b3db245101dc0e7a31b276` = ما على الإنتاج).
-- OW-4 الجزء الأوّل (`claude/FIX-OW-4.sql`، موافقة خالد): سحبُ التنفيذ من الزائر لسبع دوالّ لا يناديها إلّا العضو — تضييقٌ لا توسيع.
-- ⚠️ لا تُعِد تشغيلَه: الإنتاجُ فيه هذا الجسمُ.

revoke execute on function public.my_favorites() from anon;
revoke execute on function public.unread_shares() from anon;
revoke execute on function public.unread_signals() from anon;
revoke execute on function public.title_community(integer, text, text, text) from anon;
revoke execute on function public.search_communities(text) from anon;
revoke execute on function public.featured_list_ids() from anon;
revoke execute on function public.episode_review_social_guard() from public, anon;
