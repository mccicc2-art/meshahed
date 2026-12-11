-- ====== 319d — إخفاءُ الردّ على مراجعة الحلقة تلقائيّاً عند عشرة بلاغات (A-107، المرحلة الأولى) ======
--
-- أحمد ١١ ديسمبر ٢٠٢٦: «موافق، شغّل الأربعة».
--
-- ✅ شُغِّلت: الإنتاج uvgmvrdrxzpudoldjxaa — ١١ ديسمبر ٢٠٢٦، في سجلّ الهجرات باسم a107_episode_reply_reports_autohide.
--
-- لماذا: الإخفاءُ عند عشرة بلاغات يعمل على ستّة أنواع (مراجعات الأعمال · مراجعات القوائم · الردود على المراجعات ·
-- الردود على القوائم · الردود على الأخبار · منشورات صفحة العمل)، وكان جدولُ `episode_reply_reports` بلا مشغّل.
-- هذه تُلحقه بالنمط نفسه (`reply_reports_hide`). المرحلةُ الثانية (طابورُ البلاغات وبابُ البلاغ عن مراجعة الحلقة) منفصلة.
--
-- تحقُّقها:
--   select tgname, tgenabled from pg_trigger where tgrelid = 'public.episode_reply_reports'::regclass and not tgisinternal;
--   -- episode_reply_reports_hide_trg · O
--
-- للرجوع:
--   drop trigger episode_reply_reports_hide_trg on public.episode_reply_reports;
--   drop function public.episode_reply_reports_hide();

create or replace function public.episode_reply_reports_hide()
returns trigger language plpgsql security definer set search_path to 'public' as $function$
begin
  if (select count(*) from public.episode_reply_reports where reply_id = new.reply_id) >= 10 then
    update public.episode_review_replies set hidden = true
    where id = new.reply_id and hidden = false;
  end if;
  return new;
end;
$function$;

revoke execute on function public.episode_reply_reports_hide() from public, anon, authenticated;

drop trigger if exists episode_reply_reports_hide_trg on public.episode_reply_reports;
create trigger episode_reply_reports_hide_trg after insert on public.episode_reply_reports
for each row execute function public.episode_reply_reports_hide();
