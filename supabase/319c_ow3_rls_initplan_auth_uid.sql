-- ====== 319c — أربعُ سياساتٍ تقرأ هويّة العضو مرّةً للطلب (OW-3) ======
--
-- أحمد ١١ ديسمبر ٢٠٢٦: «موافق، شغّل الأربعة».
--
-- ✅ شُغِّلت: الإنتاج uvgmvrdrxzpudoldjxaa — ١١ ديسمبر ٢٠٢٦، في سجلّ الهجرات باسم ow3_rls_initplan_auth_uid.
--
-- ما تفعله: `auth.uid()` → `(select auth.uid())` في السياسات الأربع الباقية بالصيغة القديمة (تنبيه المستشار
-- auth_rls_initplan)، فتُحسب مرّةً للطلب بدل كلّ صفّ. الشروطُ والأدوارُ كما هي (alter policy يُبقي الأدوار).
--
-- تحقُّقها:
--   select tablename, policyname, qual from pg_policies where schemaname = 'public'
--     and policyname in ('watch_positions_select_own','watch_positions_delete_own','own link adds (read)','read list members');
--   -- كلّها فيها ( SELECT auth.uid() AS uid)
--
-- للرجوع: الأسطرُ نفسها بـ`auth.uid()` بلا select.

alter policy watch_positions_select_own on public.watch_positions using (user_id = (select auth.uid()));
alter policy watch_positions_delete_own on public.watch_positions using (user_id = (select auth.uid()));
alter policy "own link adds (read)" on public.link_adds using (user_id = (select auth.uid()));
alter policy "read list members" on public.list_members using (
  (user_id = (select auth.uid()))
  or list_owned(list_id)
  or ((status = 'active'::text) and (exists (select 1 from user_lists l where l.id = list_members.list_id)))
);
