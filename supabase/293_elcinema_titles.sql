-- ============================================================
--  ٢٩٣ — elcinema_titles · **تقييمُ السينما.كوم ومدّةُ الحلقة ومنصّةُ العرض
--  للأعمال العربيّة** (T695)
--
--  أحمد ٢ ديسمبر ٢٠٢٦ بلقطة «قسمة العدل» (6.9 في السينما.كوم ولا تقييمَ
--  في IMDb ولا في TMDB): «التقييم موجود في elcinma»، ثمّ «اعمل قاعدة بيانات
--  و عبي البيانات بنفسك لأي عمل عربي مستخدمين لوبز سجلوا أنهم شافوه او
--  بيشوفونه»، ثمّ «١ ج اعرض في التطبيق التقييم و مدة الحلقة و منصه البث» و«نفذ».
--
--  لماذا جدولٌ لا نداء: السينما.كوم بلا واجهةٍ برمجيّة، والأرقامُ تُجمع
--  مرّةً ثمّ تُحدَّث على مهل — **فصفحةُ العمل تقرأ صفّاً لا موقعاً.**
--  صفٌّ لكلِّ عملٍ في TMDB: رقمُه في السينما.كوم (`null` = فُحص ولم يُطابَق،
--  فلا يُعاد البحثُ عنه كلَّ مرّة)، وتقييمُه، ومدّةُ الحلقة (أو الفيلم)
--  بالدقائق، ومفاتيحُ منصّات العرض كما يسمّيها الموقع (`watchit` · `shahid`
--  · `netflix` · `osn_plus` …).
--
--  ⚠️ **وطلبُ الترخيص يُكتب إلى السينما.كوم في اليوم نفسِه** (copyright@elcinema.com):
--  العرضُ باسمهم ورابطٍ إلى صفحة العمل عندهم دائماً، ولو طلبوا الإيقافَ
--  فالجدولُ وحده يُفرَّغ والصفحةُ ترجع كما كانت.
--
--  **لا يقرؤه ولا يكتبه إلا الخادم** (نصُّ ٢٦٠): RLS مفعّلة بلا سياسة، ولا
--  منحَ لـ`anon` ولا لـ`authenticated` — عميلُ الخدمة يقرأ في `titleExtras`،
--  والتعبئةُ من لوحة القاعدة. **فلا سياسةَ مفتوحةً سادسة** (`open_policies=5`).
--
--  إضافيّةٌ كلُّها: جدولٌ جديدٌ لا يمسّ غيرَه، والكودُ يتحمّل غيابَه (الخانةُ
--  ترجع إلى IMDb ثمّ TMDB ثمّ الشرطة)، فترتيبُ النشر حرّ.
--
--  الرجوع: drop table if exists public.elcinema_titles;
-- ============================================================

create table if not exists public.elcinema_titles (
  media_type text not null check (media_type in ('movie', 'tv')),
  tmdb_id integer not null check (tmdb_id > 0),
  elcinema_id integer check (elcinema_id is null or elcinema_id > 0),
  rating numeric(3, 1) check (rating is null or (rating >= 0 and rating <= 10)),
  minutes integer check (minutes is null or (minutes > 0 and minutes <= 600)),
  platforms text[] not null default '{}' check (cardinality(platforms) <= 12),
  checked_at timestamptz not null default now(),
  primary key (media_type, tmdb_id)
);

comment on table public.elcinema_titles is
  'T695 — elCinema rating, episode/film length and streaming platforms for Arabic titles in Loopz libraries. elcinema_id null = checked, no match. Shown with elCinema''s name and a link to its page. Service role only.';

alter table public.elcinema_titles enable row level security;

revoke all on public.elcinema_titles from anon, authenticated;
