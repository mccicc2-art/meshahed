-- ============================================================
-- 329 — أسماءُ الأشخاص البديلة للبحث (T929 · أحمد ١١ ديسمبر «٣أ»)
--
-- **الفجوة**: TMDB لا يبحث في الأشخاص إلّا بالاسم المسجَّل عنده — لاتينيّاً
-- غالباً — فـ«جوني ديب» في البحث لا يجد أحداً (قِيس على الخادم الحيّ: قائمةُ
-- الفنانين فارغة). والكتابةُ الصوتيّةُ عندنا للأعمال وحدَها (`title_aliases`).
--
-- **المصدر**: ويكي‑بيانات (CC0، بلا مفتاح، ومعرّفُ TMDB للشخص `P4985` حقلٌ
-- أصيلٌ عندها — ربطٌ مباشرٌ بلا مطابقةٍ بالاسم، كـD-171). قِيس قبل البناء:
-- ٩٨٪ من أشهر ٧٬٦٠٠ شخص لهم اسمٌ عربيّ. **ويُضاف إليها ما يرد في
-- `also_known_as` من TMDB حين تُفتح صفحةُ الشخص** (`source = 'tmdb'`).
-- وتُحفظ الأسماءُ الإنجليزيّةُ أيضاً: «johnny deep» خطأٌ بحرفٍ لا يجد له TMDB
-- شيئاً، والجدولُ يجده بالتقريب.
--
-- **لماذا جدولٌ لا نداءٌ لويكي‑بيانات عند البحث**: البحثُ يجري مع كلِّ حرف،
-- ونقطةُ SPARQL العامّة تتباطأ إلى ثوانٍ (D-894). سؤالُ الجدول بفهرسٍ ثلاثيّ
-- (`pg_trgm`) أجزاءٌ من الألف من الثانية، ويحتمل الخطأَ في الإملاء.
--
-- **`norm` تحسبه القاعدةُ نفسُها** (`person_norm`، عمودٌ مولَّد): الكاتبُ يرسل
-- الاسمَ وحدَه، والبحثُ يطبّع المكتوبَ بالدالّة نفسِها — صيغةٌ واحدةٌ في مكانٍ
-- واحد. نظيرُها في TS (`src/core/personNorm.ts`) للمقارنة في الخادم وحدَها.
--
-- **القراءةُ عامّة** (الزائرُ يبحث، D-627) **ولا كتابةَ لأحد**: RLS بلا سياسة
-- كتابة؛ الخادمُ يكتب بمفتاح الخدمة (`lib/supabase/service.ts`)، والتعبئةُ من
-- ويكي‑بيانات دالّةٌ للمالك وحدَه (`person_aliases_wikidata`، أسفل).
--
-- rollback: drop function if exists public.person_aliases_wikidata(text, integer, integer);
--           drop function if exists public.search_person_aliases(text, integer);
--           drop table if exists public.person_aliases;
--           drop function if exists public.person_norm(text);
-- ============================================================

create extension if not exists pg_trgm with schema extensions;

-- ------------------------------------------------------------
-- التطبيع: التشكيلُ والتطويلُ وعلاماتُ الحروف اللاتينيّة تسقط (NFKD يفصل
-- الهمزةَ والمدّةَ عن الألف فتسقطان معها)، والألفُ الوصليّة والمقصورةُ والياءُ
-- الفارسيّةُ والهمزةُ على الياء ياءٌ/ألف، والتاءُ المربوطة هاء، والكافُ
-- الفارسيّة كاف، وكلُّ ما ليس حرفاً أو رقماً فاصل.
-- ------------------------------------------------------------
create or replace function public.person_norm(t text)
returns text
language sql
immutable
parallel safe
set search_path = pg_catalog
as $$
  select btrim(regexp_replace(regexp_replace(
    translate(
      lower(regexp_replace(normalize(coalesce(t, ''), NFKD), '[̀-ًͯ-ٰٟـ]', '', 'g')),
      'ٱىیئؤةک', 'ايييوهك'),
    '[^[:alnum:]]+', ' ', 'g'), '\s+', ' ', 'g'))
$$;

-- البحثُ (`security invoker`) يناديها بدور القارئ؛ والدوالُّ الجديدةُ مغلقةٌ على anon افتراضاً منذ 319b — فالمنحُ صريح
grant execute on function public.person_norm(text) to anon, authenticated;

create table if not exists public.person_aliases (
  tmdb_id    integer     not null check (tmdb_id > 0),
  locale     text        not null check (locale in ('ar','en')),
  name       text        not null check (length(btrim(name)) between 1 and 200),
  norm       text        generated always as (public.person_norm(name)) stored,
  -- 'wikidata' | 'tmdb' (also_known_as)
  source     text        not null default 'wikidata' check (source in ('wikidata','tmdb')),
  -- الاسمُ الأساسيُّ للشخص بلغته (`rdfs:label`) لا اسمٌ مستعار — به يُكتب الاسمُ في الواجهة
  is_label   boolean     not null default false,
  -- شهرتُه للترتيب بين المتشابهين: عددُ صفحاته في ويكيبيديا (sitelinks)
  rank       integer     not null default 0,
  updated_at timestamptz not null default now(),
  constraint person_aliases_pkey primary key (tmdb_id, locale, norm)
);

-- البحثُ بالتشابه وبالبداية وبالاحتواء — فهرسٌ واحدٌ يخدمها الثلاثة
create index if not exists person_aliases_norm_trgm
  on public.person_aliases using gin (norm extensions.gin_trgm_ops);

-- الاسمُ العربيُّ لعشرين فناناً في نداءٍ واحد (صفُّ الفنانين في البحث)
create index if not exists person_aliases_label_idx
  on public.person_aliases (tmdb_id, locale) where is_label;

alter table public.person_aliases enable row level security;

drop policy if exists "read person aliases" on public.person_aliases;
create policy "read person aliases"
  on public.person_aliases
  for select
  to anon, authenticated
  using (true);

revoke insert, update, delete on public.person_aliases from anon, authenticated;

-- ------------------------------------------------------------
-- البحث: الأقربُ أوّلاً ثمّ الأشهر — شخصٌ واحدٌ بأفضل أسمائه
--   ٣ الاسمُ نفسُه · ٢ بدايتُه · ١٫٥ بدايةُ كلمةٍ فيه · وإلّا درجةُ التشابه (٠–١)
-- حرفان على الأقلّ؛ والتشابهُ وحده من الحرف الرابع (حرفان أو ثلاثةٌ تشبه
-- نصفَ الأسماء). ما دون ٠٫٤٥ تشابهاً لا يُعدّ (تجربةُ preview: «جوني دب» ⇠
-- «جوني ديب» ٠٫٥٥، «johnny deep» ⇠ «johnny depp» ٠٫٦).
-- ------------------------------------------------------------
create or replace function public.search_person_aliases(q text, lim integer default 8)
returns table (tmdb_id integer, name text, locale text, score real, rank integer)
language plpgsql
stable
security invoker
set search_path = public, extensions
as $$
-- plpgsql لا sql: المكتوبُ المطبَّعُ متغيّرٌ ثابتٌ في الاستعلام فيصل الفهرسَ الثلاثيّ (BitmapOr) —
-- بصيغة `with k as (...)` قِيس على الإنتاج ١٧٥ م.ث (مسحٌ كامل)، وبهذه ٧٠ م.ث أوّلَ مرّة
declare
  n text := public.person_norm(q);
begin
  if length(n) < 2 then
    return;
  end if;
  return query
  with c as (
    select a.tmdb_id, a.name, a.locale, a.rank, a.is_label,
      (case
        when a.norm = n then 3
        when a.norm like n || '%' then 2
        when a.norm like '% ' || n || '%' then 1.5
        else similarity(a.norm, n)
      end)::real as s
    from public.person_aliases a
    where a.norm like n || '%'
      or a.norm like '% ' || n || '%'
      or (length(n) >= 4 and a.norm % n)
  ), best as (
    select distinct on (c.tmdb_id) c.tmdb_id, c.name, c.locale, c.s, c.rank
    from c
    order by c.tmdb_id, c.s desc, c.is_label desc
  )
  select b.tmdb_id, b.name, b.locale, b.s, b.rank
  from best b
  where b.s >= 0.45
  order by b.s desc, b.rank desc
  limit least(greatest(lim, 1), 24);
end;
$$;

grant execute on function public.search_person_aliases(text, integer) to anon, authenticated;

-- ------------------------------------------------------------
-- التعبئةُ من ويكي‑بيانات — شريحةٌ بعدد صفحات ويكيبيديا (`sitelinks`) في كلِّ
-- نداء (ردُّ النقطة العامّة يُقطع فوق ٢ ميغابايت تقريباً، فتُطلب شرائحَ صغيرة).
--   kind: 'ar' الاسمُ العربيّ · 'ara' أسماؤه العربيّةُ الأخرى · 'en' الإنجليزيّ
-- تُعاد بلا ضرر (تحديثٌ لا تكرار) — والتحديثُ الدوريُّ نداؤها نفسُه.
-- للمالك وحدَه: تصل الشبكةَ (`http`)، فلا يناديها أحدٌ من التطبيق.
-- ------------------------------------------------------------
create extension if not exists http with schema extensions;

create or replace function public.person_aliases_wikidata(kind text, lo integer, hi integer)
returns integer
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  pred text;
  lang text;
  q text;
  resp extensions.http_response;
  n integer;
begin
  if kind = 'ar' then pred := 'rdfs:label'; lang := 'ar';
  elsif kind = 'ara' then pred := 'skos:altLabel'; lang := 'ar';
  elsif kind = 'en' then pred := 'rdfs:label'; lang := 'en';
  else raise exception 'kind must be ar, ara or en';
  end if;
  q := format('SELECT ?tmdb ?sl ?n WHERE { ?p wdt:P4985 ?tmdb ; wikibase:sitelinks ?sl . FILTER(?sl >= %s && ?sl < %s) ?p %s ?n FILTER(LANG(?n)="%s") }', lo, hi, pred, lang);
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT', '120');
  resp := extensions.http((
    'GET',
    'https://query.wikidata.org/sparql?format=json&query=' || extensions.urlencode(q),
    array[extensions.http_header('User-Agent', 'LoopzBot/1.0 (https://loopztv.com)')],
    null, null)::extensions.http_request);
  if resp.status <> 200 then
    raise exception 'wikidata % % %: status %', kind, lo, hi, resp.status;
  end if;

  with raw as (
    select (b->'tmdb'->>'value') as id, btrim(b->'n'->>'value') as nm, (b->'sl'->>'value')::integer as sl
    from jsonb_array_elements(resp.content::jsonb->'results'->'bindings') b
  ), ok as (
    select distinct on (id::integer, public.person_norm(nm))
      id::integer as tmdb_id, nm, sl
    from raw
    where id ~ '^[0-9]{1,9}$' and id::bigint between 1 and 2147483647
      and length(nm) between 1 and 200 and public.person_norm(nm) <> ''
    order by id::integer, public.person_norm(nm), sl desc
  )
  insert into public.person_aliases as a (tmdb_id, locale, name, source, is_label, rank, updated_at)
  select tmdb_id, lang, nm, 'wikidata', kind <> 'ara', sl, now() from ok
  on conflict (tmdb_id, locale, norm) do update
    set is_label = a.is_label or excluded.is_label,
        name = case when excluded.is_label and not a.is_label then excluded.name else a.name end,
        source = case when excluded.is_label and not a.is_label then 'wikidata' else a.source end,
        rank = greatest(a.rank, excluded.rank),
        updated_at = now();
  get diagnostics n = row_count;
  -- اسمٌ أساسيٌّ واحدٌ لكلِّ شخصٍ بكلِّ لغة: ما جاء من TMDB يتنحّى لاسم ويكي‑بيانات
  update public.person_aliases t set is_label = false
  where t.is_label and t.source = 'tmdb'
    and exists (select 1 from public.person_aliases w where w.tmdb_id = t.tmdb_id and w.locale = t.locale and w.is_label and w.source = 'wikidata');
  return n;
end;
$$;

revoke all on function public.person_aliases_wikidata(text, integer, integer) from public, anon, authenticated;
