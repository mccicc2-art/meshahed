-- ============================================================
--  318 — T876: استيرادُ Serializd
--
--  يضيف `serializd` إلى مصدرَي الاستيراد المقبولين:
--  - `import_runs.source` — سطرُ «استيراداتك» (هجرة ٢٥٧).
--  - `ratings.imported_from` — الرأيُ المستورد لا يدخل نشاطَ الأصدقاء ولا «أفضل الأسبوع» (هجرة ٢٥٨).
--
--  ⚠️ **قبل نشر كود T876**: بلا هذه الهجرة يُرفض سطرُ «استيراداتك» وآراءُ Serializd.
--  لا يمسّ صفّاً قائماً — القيمُ القديمةُ كلُّها باقيةٌ في القائمة.
--
--  الرجوع: أعِد القيدين بقوائمهما في ٢٥٧ و٢٥٨ (بعد حذف صفوف `serializd` أو تفريغ `imported_from` منها).
-- ============================================================

begin;

alter table public.import_runs drop constraint if exists import_runs_source_check;
alter table public.import_runs
  add constraint import_runs_source_check
  check (source in ('imdb', 'mal', 'letterboxd', 'simkl', 'bingers', 'tvtime', 'trakt', 'plex', 'auto', 'serializd'));

alter table public.ratings drop constraint if exists ratings_imported_from_check;
alter table public.ratings
  add constraint ratings_imported_from_check
  check (imported_from is null or imported_from in ('letterboxd', 'trakt', 'auto', 'serializd'));

commit;
