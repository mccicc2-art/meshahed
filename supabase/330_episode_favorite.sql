-- 330 — قلبُ الحلقة (T951، أحمد ١٢ ديسمبر: «القلب ج وطبقه في الأفلام والحلقات والمسلسل كامل»، وإذنُه «نفذ»)
-- العملُ (فيلمٌ أو مسلسلٌ كامل) قلبُه «المفضّلة» في القوائم كما هو؛ الحلقةُ لا قائمةَ لها، فقلبُها عمودٌ في صفّ تقييمها.
-- يُكتب مع حفظ ورقة التقييم (`saveRatingExtras`) ويُقرأ في `rate-extras` — صاحبُه وحدَه، بسياسات الجدول نفسِها.
alter table public.episode_ratings
  add column if not exists favorite boolean not null default false;

do $$
begin
  if not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'episode_ratings' and column_name = 'favorite'
  ) then
    raise exception '330: episode_ratings.favorite missing';
  end if;
end $$;
