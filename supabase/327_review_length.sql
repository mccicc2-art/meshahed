-- 🆕 T924 (أحمد ١١ ديسمبر «س٤٨ أ») — حدُّ مراجعة الحلقة ما يُرى لا الرموز.
-- التطبيقُ والخادم يحدّان المراجعةَ بـ٢٠٠٠ حرفٍ ظاهر (`clampReview`)، والرموزُ (** · * · || · > · -) تزيد الخامَّ حتى ٢٦٠٠.
-- قيدُ الجدول القديم يعدّ الخامّ (٢٠٠٠) فيردّ رأياً منسّقاً طويلاً — والكودُ يعيده بالحدّ القديم حتى تُشغَّل هذه.
alter table public.episode_ratings drop constraint if exists episode_ratings_review_check;
alter table public.episode_ratings add constraint episode_ratings_review_check check (review is null or length(review) <= 2600);
