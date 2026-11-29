-- ============================================================
--  ٢٨٢ — loopz_calendar · **تقويمُ لوبز: ما ينزل في كلِّ يوم، محسوبٌ مسبقاً ومحفوظٌ لا يُحذف** (T639)
--
--  أحمد ٢٩ نوفمبر ٢٠٢٦ (بعد أن فرغ «أسبوعك» والتقويم): «تحسب مسبقا و بنعمل تقويم للوبز و تحفظ فيه و كل
--  المستخدمين يسحب منه حسب اهتمامه و تقويم لوبز يتحدث يوميا و البيانات تبقى و لا نحذف و يستطيع الشخص يرى
--  شهره السابق و يرى شهره القادم».
--
--  **لماذا**: اقتراحاتُ «أسبوعك» والتقويم كانت تُحسب في الطلب نفسِه من TMDB ومن قائمة الصالات بميزانيّة
--  ٠٫٩ ثانية، وما لم يصل في وقته يرجع فارغاً بلا أثر. الآن يُبنى التقويمُ مرّةً في اليوم للجميع، ويقرأ كلُّ
--  عضوٍ منه بقراءةٍ واحدة ويصفّيه بذوقه ومكتبته.
--
--  - `loopz_calendar` — صفٌّ لكلِّ (يوم · نوع · عمل · وسم): `cinema` نزولُه في صالات السعوديّة · `release`
--    فيلمٌ يُعرض · `starts` مسلسلٌ يبدأ. الاسمُ والملصقُ باللغتين والأصل، وأنواعُه ولغتُه وشعبيّتُه للتصفية.
--    **لا يُحذف صفٌّ أبداً**: البناءُ يحدّث `last_seen`، والقارئُ يأخذ المستقبلَ ممّا رآه آخرُ بناءٍ وحدَه
--    (موعدٌ تغيّر لا يبقى في يومه القديم)، والماضي ممّا بقي معروفاً حتى يومه — فالشهرُ السابقُ يبقى كما كان.
--  - `loopz_calendar_runs` — يومُ كلِّ بناء: من بدأه ومتى انتهى وكم صفّاً كتب. الصفُّ الأوّلُ لليوم يحجز البناء
--    (مفتاحٌ أساسيّ)، فلا يبني طلبان معاً.
--
--  **لا يقرؤه ولا يكتبه إلّا الخادم**: RLS مفعّلةٌ بلا سياسة، ولا منحَ لـ`anon` ولا لـ`authenticated`
--  (نهجُ `cinema_titles`، ٢٦٠). عميلُ الخدمة وحدَه.
--
--  إضافيّةٌ كلُّها: جدولان جديدان لا يمسّان غيرَهما، والكودُ يتحمّل غيابَهما (اقتراحاتٌ فارغةٌ كما اليوم).
--
--  الرجوع: drop table if exists public.loopz_calendar; drop table if exists public.loopz_calendar_runs;
-- ============================================================

create table if not exists public.loopz_calendar (
  date date not null,
  kind text not null check (kind in ('movie', 'tv')),
  tmdb_id integer not null check (tmdb_id > 0),
  tag text not null check (tag in ('cinema', 'release', 'starts')),
  title_ar text check (title_ar is null or char_length(title_ar) <= 300),
  title_en text check (title_en is null or char_length(title_en) <= 300),
  title_orig text check (title_orig is null or char_length(title_orig) <= 300),
  poster_ar text check (poster_ar is null or char_length(poster_ar) <= 100),
  poster_en text check (poster_en is null or char_length(poster_en) <= 100),
  genre_ids integer[] not null default '{}' check (cardinality(genre_ids) <= 20),
  lang text check (lang is null or char_length(lang) <= 8),
  popularity real not null default 0,
  first_seen date not null default (now() at time zone 'Asia/Riyadh')::date,
  last_seen date not null default (now() at time zone 'Asia/Riyadh')::date,
  primary key (date, kind, tmdb_id, tag)
);

comment on table public.loopz_calendar is
  'T639 — Loopz calendar: upcoming and cinema releases per day, built once a day for everyone, filtered per member at read. Rows are never deleted. Service role only.';

create index if not exists loopz_calendar_last_seen_idx on public.loopz_calendar (last_seen desc);

alter table public.loopz_calendar enable row level security;
revoke all on public.loopz_calendar from anon, authenticated;

create table if not exists public.loopz_calendar_runs (
  day date primary key,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  rows integer
);

comment on table public.loopz_calendar_runs is
  'T639 — one row per daily Loopz calendar build; the first insert of a day claims the build. Service role only.';

alter table public.loopz_calendar_runs enable row level security;
revoke all on public.loopz_calendar_runs from anon, authenticated;
