-- ====== 290 — أخبارُ لوبز بصياغة كاتب (T683، أحمد ١ ديسمبر ٢٠٢٦ «نفذ») ======
--
-- أحمد: «طريقة أخبار لوبز سيئة ومملة ولا فيها صور … لازم يصاغ بطريقة كاتب محتوى يسعى لإمتاع المشاهد»، ثمّ «٢ أ»
-- (يكتبها الذكاءُ الاصطناعيّ بضوابط) و«١ ب و ج للأخبار الكبيرة» (لكلِّ خبرٍ شكلُه · والكبيرُ شرائح).
--
-- ما تضيفه:
--  ١) `news_posts.copy` — نصُّ المحرّر: `{"ar":{"h":عنوان,"k":مقدّمة},"en":{…},"big":bool,"facts":{…},"by":"ai"|"tpl"}`
--     أو `{"skip":true}` حين لم يُكتب (الخبرُ يبقى بسطره القديم). يُكتب مرّةً ولا يُعاد — كالخبر نفسِه (`on conflict do nothing`).
--  ٢) `news_posts.backdrop_path` — صورةُ الخلفية حين يكون للعمل واحدة: الخبرُ الذي يحتاج صورةً تكون معه.
--  ٣) `news_copy_queue` · `set_news_copy` — طابورُ الكاتب وكتابتُه، لعميل الخدمة وحدَه (كـ`set_news_posts` منذ D-898).
--  ٤) `news_copy_of(keys)` — قراءةُ النصّ للصفحة: دالّةٌ مستقلّة لا تغييرٌ في `loopz_news` (لها نسختان في الإنتاج، وتغييرُ ما تُرجعه
--     يتطلّب حذفَهما وإعادتَهما) — فالخادمُ الأقدم يعمل كما هو، والجديدُ يضمّ النصَّ إلى الخبر بمفتاحه.
--  ٥) نبذةُ حساب لوبز حين تكون فارغة.
--
-- ➕ إضافيّةٌ وحدَها: عمودان فارغان ودوالّ جديدة وسطرُ نبذة. لا سياسةَ تتغيّر ولا صلاحيّةَ تُسحب. الكودُ يتحمّل غيابها.
--
-- تحقُّقها بعد التشغيل:
--   select count(*) filter (where copy is null) as waiting, count(*) filter (where copy ? 'ar') as written from public.news_posts;
--   select has_function_privilege('anon', 'public.news_copy_of(text[])', 'execute');            -- true
--   select has_function_privilege('authenticated', 'public.set_news_copy(text, jsonb, text)', 'execute');  -- false
--
-- 🆕 بعد مراجعة الخادم: الطابورُ يحجز ما يأخذه (`for update skip locked` وطابعُ وقت) فدورتان متزامنتان لا تكتبان الخبرَ نفسَه، وثلاثُ
-- محاولاتٍ ثمّ يُترك؛ نصٌّ أكبر من حدّه يُحفظ `skip` بدل أن يعود كلَّ دورة؛ صورةُ الخلفية مسارُ TMDB وحدَه؛ وعددُ المتابعين لا يخرج للقراءة.

begin;

alter table public.news_posts add column if not exists copy jsonb;
alter table public.news_posts add column if not exists backdrop_path text;
alter table public.news_posts add column if not exists copy_tries smallint not null default 0;
alter table public.news_posts add column if not exists copy_claimed_at timestamptz;

-- عددُ متابعي العمل يُسأل لكلّ خبرٍ يُكتب — والمفتاحُ الفريدُ يبدأ بالمستخدم فلا يخدمه
create index if not exists follows_title_idx on public.follows (tmdb_id, media_type);

-- طابورُ الكاتب: أخبارُ آخر أربعة أيّام بلا نصّ، لم تُحجز في آخر عشر دقائق، وجُرّبت أقلَّ من ثلاث مرّات — ويحجز ما يُرجعه.
-- نشراتُ الحلقات خارجه (تبقى في غرف النقاش بقرار أحمد)
create or replace function public.news_copy_queue(p_limit integer default 3)
returns table (key text, kind text, tmdb_id integer, media_type text, title text, poster_path text, data jsonb, published_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
begin
  return query
  with picked as (
    select p.key
    from public.news_posts p
    where p.copy is null
      and p.kind <> 'episode'
      and p.published_at > now() - interval '4 days'
      and p.copy_tries < 3
      and (p.copy_claimed_at is null or p.copy_claimed_at < now() - interval '10 minutes')
    order by p.published_at desc
    limit least(greatest(coalesce(p_limit, 3), 1), 10)
    for update skip locked
  ),
  claimed as (
    update public.news_posts n
       set copy_claimed_at = now(), copy_tries = n.copy_tries + 1
      from picked
     where n.key = picked.key
    returning n.key, n.kind, n.tmdb_id, n.media_type, n.title, n.poster_path, n.data, n.published_at
  )
  select c.key, c.kind, c.tmdb_id, c.media_type, c.title, c.poster_path, c.data, c.published_at from claimed c;
end;
$$;

revoke all on function public.news_copy_queue(integer) from public, anon, authenticated;
grant execute on function public.news_copy_queue(integer) to service_role;

-- الكتابةُ مرّةً واحدة: نصٌّ موجودٌ لا يُكتب فوقه؛ والأكبرُ من حدّه يُحفظ `skip` (لا يعود إلى الطابور ويُدفع ثمنُه كلَّ دورة)؛
-- وصورةُ الخلفية مسارُ TMDB وحدَه (`/xxxx.jpg`)
create or replace function public.set_news_copy(p_key text, p_copy jsonb, p_backdrop text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_copy jsonb := coalesce(p_copy, '{"skip":true}'::jsonb);
  v_bd text := nullif(btrim(p_backdrop), '');
begin
  if length(v_copy::text) > 4000 then
    v_copy := '{"skip":true,"why":"too-large"}'::jsonb;
  end if;
  if v_bd is not null and (length(v_bd) > 120 or v_bd !~ '^/[A-Za-z0-9_.-]+$') then
    v_bd := null;
  end if;
  update public.news_posts
     set copy = v_copy,
         backdrop_path = coalesce(v_bd, backdrop_path)
   where key = p_key
     and copy is null;
  return found;
end;
$$;

revoke all on function public.set_news_copy(text, jsonb, text) from public, anon, authenticated;
grant execute on function public.set_news_copy(text, jsonb, text) to service_role;

-- القراءة: مئةُ مفتاحٍ على الأكثر، والمتروكُ (`skip`) لا يُرسل، وعددُ متابعي العمل يبقى في القاعدة
create or replace function public.news_copy_of(p_keys text[])
returns table (key text, copy jsonb, backdrop_path text)
language sql
stable
security definer
set search_path = public
as $$
  select p.key, p.copy #- '{facts,loopz_followers}', p.backdrop_path
  from public.news_posts p
  where p.key = any ((coalesce(p_keys, '{}'::text[]))[1:100])
    and p.copy is not null
    and not (p.copy ? 'skip');
$$;

revoke all on function public.news_copy_of(text[]) from public;
grant execute on function public.news_copy_of(text[]) to anon, authenticated;

-- نبذةُ حساب لوبز (أحمد: «ولا له بايو يشرح وش يعمل») — حين تكون فارغةً وحدَها، فلا تُكتب فوق نبذةٍ وضعها أحمد بيده
update public.profiles
   set bio = 'حساب لوبز الرسمي: تجديد المسلسلات وإلغاؤها، ومواعيد المواسم، وأفلام صالات السعودية — وقوائم نختارها لك.'
 where id = '100b2000-0000-4000-8000-000000000001'
   and coalesce(btrim(bio), '') = '';

commit;
