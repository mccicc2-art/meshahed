-- ============================================================
-- 328 — تفضيلاتُ المحتوى: البلد في «اعرض أكثر من» و«اعرض أقل من» · T928
-- (أحمد ١١ ديسمبر: «بالبداية اعرض أكثر من باللون الأخضر، وتحت اعرض أقل من، وحطّ فيهم الأنواع والبلد واللغة» — «س٥٦ أ»)
--
-- عمودان على `profiles` بجانب أخواتها من ١٢٦ — والسببُ سببُها: الملفُّ يُقرأ مرّةً مخبَّأةً لكلّ صفحة، فلا استعلامَ ثانٍ.
-- رموزُ ISO 3166-1 (حرفان كبيران)، والترتيبُ ترتيبُ الاختيار. وحارسُ التعارض يتّسع لهما: بلدٌ لا يكون مفضّلاً ومخفَّضاً معاً.
-- إضافةٌ محضة بقيمةٍ فارغة — لا شيءَ يتغيّر لمن لم يفتح الإعدادات.
--
-- rollback:
--   alter table public.profiles drop column if exists preferred_countries, drop column if exists excluded_countries;
--   (ثمّ يُعاد قيدُ ١٢٦ كما كان)
-- ============================================================

alter table public.profiles
  add column if not exists preferred_countries text[] not null default '{}',
  add column if not exists excluded_countries  text[] not null default '{}';

alter table public.profiles
  drop constraint if exists profiles_prefs_no_conflict;
alter table public.profiles
  add constraint profiles_prefs_no_conflict check (
    not (coalesce(favorite_genres, '{}') && coalesce(unwanted_genres, '{}'))
    and
    not (coalesce(preferred_languages, '{}') && coalesce(excluded_languages, '{}'))
    and
    not (coalesce(preferred_countries, '{}') && coalesce(excluded_countries, '{}'))
  );

-- صلاحيةُ الكتابة بالعمود (عرفُ ١٥٦): العضوُ يكتب صفَّه في هذين وحدهما مع أخواتهما
grant insert (preferred_countries, excluded_countries) on public.profiles to authenticated;
grant update (preferred_countries, excluded_countries) on public.profiles to authenticated;
