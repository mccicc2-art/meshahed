-- ====== 325 — حلقاتُ صاحب الملفّ في رحلةٍ واحدة (قرصُ «الحلقة التالية» في الملفّ الشخصيّ) ======
--
-- أحمد ١١ ديسمبر ٢٠٢٦ (محادثة «الإدارة»): «١ب» — الانتقالُ إلى الملفّ الشخصيّ وخفضُ أبطأ فتحاته.
--
-- القياسُ قبلها (٩–١١ ديسمبر، من جوالات الأعضاء، `profile.net`): أبطأُ ١٠٪ من فتحات الملفّ بين ١٫٨ و٢٫٣ ثانية، و٨٧٪ من الفتحات
-- البطيئة (فوق ١٫٥ث) بطؤها في الخادم لا في الشبكة. أثقلُ مراحله «الترجمة و‹وين واصل›» (`names`): أبطأُ ١٠٪ منها ٠٫٦–٠٫٩ث.
-- «وين واصل» يقرأ حلقاتِ صاحب الملفّ من `profile_episode_keys` صفّاً لكلِّ حلقة، وPostgREST يردّ ألفاً في الطلب — فملفٌّ فيه
-- ٤٬٧ ألفُ حلقةٍ في مسلسلاته الجارية (العضوُ الحادي والعشرون في الترتيب) خمسُ رحلاتٍ متتالية، و٤٠ عضواً فوق ثلاثة آلاف.
--
-- ✅ شُغِّلت على الإنتاج uvgmvrdrxzpudoldjxaa — ١١ ديسمبر ٢٠٢٦ ٢٠:٢٥ بإذن أحمد («أذن لك بتشغيل الهجرتين»)، بعد المعاينة.
--
-- ما تفعله: دالّةٌ أختٌ تعيد الحلقاتِ نفسَها في صفٍّ واحد: ‎{ skip_mode, keys: { "<show>": ["s:e", …] } }‎ — الحارسُ نفسُه
-- (`can_view_profile`) وفلترُ الإعادة نفسُه وسقفُ الثمانين. الدالّةُ القديمة تبقى للنسخ المنشورة.
-- الكودُ يقرأ الأختَ ويعود إلى القديمة إن غابت (قبل التشغيل)، فلا ترتيبَ للنشر.
--
-- للرجوع: drop function public.profile_episode_keys_packed(uuid, integer[]);

set lock_timeout = '3s';
set statement_timeout = '60s';

begin;

create or replace function public.profile_episode_keys_packed(target uuid, p_shows integer[])
returns jsonb
language sql
stable security definer
set search_path to 'public'
as $$
  select jsonb_build_object(
    /* إعدادُ التخطّي يُقال لمن يحقّ له رؤيةُ الملفّ وحده — كالدالّة القديمة التي لا تعيد شيئاً لملفٍّ لا يُرى */
    'skip_mode', case when public.can_view_profile(target) then (select p.skip_mode from public.profiles p where p.id = target) end,
    'keys', coalesce((
      select jsonb_object_agg(k.show_tmdb_id::text, k.eps)
      from (
        select w.show_tmdb_id, jsonb_agg(w.season_number || ':' || w.episode_number) eps
        from public.watched_episodes w
        left join public.follows f
          on f.user_id = w.user_id and f.media_type = 'tv' and f.tmdb_id = w.show_tmdb_id
        where w.user_id = target
          and public.can_view_profile(target)
          and w.show_tmdb_id = any (p_shows[1:80])
          and (f.rewatch_started_at is null or w.watched_at >= f.rewatch_started_at)
        group by w.show_tmdb_id
      ) k
    ), '{}'::jsonb)
  );
$$;
revoke all on function public.profile_episode_keys_packed(uuid, integer[]) from public, anon;
grant execute on function public.profile_episode_keys_packed(uuid, integer[]) to authenticated, anon;

commit;
