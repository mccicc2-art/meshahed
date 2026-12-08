-- 315 — كرانشي رول المنصّةُ السابعة (المهمّة ٨٥٦ مع «أفلام أشاهدها»، خالد ٨ ديسمبر ٢٠٢٦: «١ إذا وصلت ٨٠% تسجل · ٢ يسألك التطبيق ·
-- ٣أ · ٤أ … نفذ وااذن لك بالهجرة»).
--
-- الطريقةُ نفسُها: الدخولُ والقراءةُ في متصفّح التطبيق على جهاز العضو، ولا شيءَ من كرانشي رول يُحفظ هنا. هنا القيودُ وحدَها تتّسع
-- لـ`crunchyroll` — في الربط، ووسمِ المصدر على المشاهدة، وسطرِ الجرس، وسؤالِ «شاهدتها؟». القوائمُ كما هي على الإنتاج اليوم (قُرئت
-- قبل الكتابة) وزيادةُ القيمة الجديدة. مواضعُ التوقّف (`watch_positions.source`) نصٌّ حرٌّ أصلاً فلا تُمسّ.
-- الرجوع: القيودُ نفسُها بلا `crunchyroll` (بعد حذف صفوفه إن وُجدت).

alter table public.platform_links drop constraint if exists platform_links_platform_check;
alter table public.platform_links add constraint platform_links_platform_check
  check (platform in ('netflix', 'osn', 'shahid', 'prime', 'appletv', 'disney', 'crunchyroll'));

alter table public.watched_episodes drop constraint if exists watched_episodes_source_check;
alter table public.watched_episodes add constraint watched_episodes_source_check
  check (source in ('stremio', 'nuvio', 'widget', 'import', 'auto', 'plex', 'jellyfin', 'emby', 'kodi', 'netflix', 'osn', 'shahid', 'prime', 'appletv', 'disney', 'crunchyroll'));

alter table public.watched_movies drop constraint if exists watched_movies_source_check;
alter table public.watched_movies add constraint watched_movies_source_check
  check (source in ('stremio', 'nuvio', 'widget', 'import', 'auto', 'plex', 'jellyfin', 'emby', 'kodi', 'netflix', 'osn', 'shahid', 'prime', 'appletv', 'disney', 'crunchyroll'));

alter table public.link_adds drop constraint if exists link_adds_source_check;
alter table public.link_adds add constraint link_adds_source_check
  check (source in ('netflix', 'osn', 'shahid', 'prime', 'appletv', 'disney', 'crunchyroll'));

alter table public.watch_signals drop constraint if exists watch_signals_source_check;
alter table public.watch_signals add constraint watch_signals_source_check
  check (source = any (array['stremio', 'nuvio', 'plex', 'jellyfin', 'emby', 'kodi', 'netflix', 'osn', 'shahid', 'prime', 'appletv', 'disney', 'crunchyroll']));
