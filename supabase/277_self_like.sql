-- MIGRATION 277 — 277_self_like — 📄 توثيقٌ لا تشغيل (A-91، محادثةُ عمل ١١ ديسمبر ٢٠٢٦، أحمد «نفذ كل الجاهز»).
-- شُغِّلت على الإنتاج في 2026-11-28 10:53:54 UTC وسطرُها في سجلّ الهجرات: الإصدار 20261128105354 باسم `m277_self_like`.
-- لماذا الملفّ: كان السطرُ في السجلّ بلا ملفٍّ في المستودع، فلا يُراجَع ما شُغِّل ولا يُعاد بناءُ القاعدة منه.
-- ما تحت هذا الرأس منسوخٌ حرفاً من `statements` في سطر السجلّ (md5 `d77ae2ea7e2373a233e81fac2a7fa492` = ما على الإنتاج).
-- سياستا إدراج الإعجاب تقرآن `auth.uid()` مرّةً للعبارة (`select`)، وإشعارُ «أُعجب بمراجعتك» لا يعدّ إعجابَ صاحب المراجعة بنفسه.
-- ⚠️ لا تُعِد تشغيلَه: الإنتاجُ فيه هذا الجسمُ.

drop policy if exists "insert own review like" on public.review_likes;
create policy "insert own review like" on public.review_likes
  for insert to authenticated
  with check ((select auth.uid()) = liker_id);

drop policy if exists "insert own list review like" on public.list_review_likes;
create policy "insert own list review like" on public.list_review_likes
  for insert to authenticated
  with check ((select auth.uid()) = liker_id);

do $$
declare
  d text;
  needle constant text := E'where l.review_user_id = me.uid\n    and l.created_at >= now() - interval ''30 days''';
begin
  select pg_get_functiondef(p.oid) into d
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'my_signals_v4';
  if d is null then raise exception '277: my_signals_v4 missing'; end if;
  if position(E'where l.review_user_id = me.uid\n    and l.liker_id <> me.uid' in d) > 0 then return; end if;
  if (length(d) - length(replace(d, needle, ''))) / length(needle) <> 1 then
    raise exception '277: my_signals_v4 review_likes clause not found exactly once';
  end if;
  execute replace(d, needle, E'where l.review_user_id = me.uid\n    and l.liker_id <> me.uid\n    and l.created_at >= now() - interval ''30 days''');
end $$;
